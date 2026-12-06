import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireAuthOrGuestPreview,
  type AuthRequest,
} from '../../../src/middleware/auth.ts';
import { searchRateLimiter } from '../../securityMiddleware';
import { asyncHandler, ValidationError } from '../../utils/errors';
import { dataIntegrationsEngine } from '../../services/dataIntegrationsEngine';
import type { LearningApiScope } from '../../../src/types/dataIntegrations';

export const dataIntegrationsRoutes = Router();

function getActorUid(req: AuthRequest): string {
  return req.user?.uid || 'guest_preview_session';
}

function apiKeyScopeMiddleware(requiredScope: LearningApiScope) {
  return (req: Request, res: Response, next: NextFunction) => {
    const headerKey =
      (req.headers['x-api-key'] as string | undefined) ||
      (req.headers.authorization?.startsWith('Bearer qm_live_')
        ? req.headers.authorization.slice('Bearer '.length)
        : '');

    const result = dataIntegrationsEngine.authenticateApiKey(headerKey, requiredScope);
    if (!('uid' in result)) {
      return res.status(result.status).json({
        success: false,
        error: result.error,
      });
    }

    res.setHeader('X-RateLimit-Limit', String(result.limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    (req as Request & { apiKeyUid?: string }).apiKeyUid = result.uid;
    next();
  };
}

// ============================================================================
// Workspace State & Integration Adapter Catalog
// ============================================================================
dataIntegrationsRoutes.get(
  '/integrations/adapters',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    res.json({
      success: true,
      adapters: dataIntegrationsEngine.getAdapterCatalog(),
      marketplace: dataIntegrationsEngine.getMarketplaceCatalog(),
      apiDocs: dataIntegrationsEngine.getPublicLearningApiDocs(),
    });
  })
);

dataIntegrationsRoutes.get(
  '/integrations/state',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    res.json({
      success: true,
      snapshot: dataIntegrationsEngine.getWorkspaceSnapshot(uid),
    });
  })
);

// ============================================================================
// 1 & 2. Cloud Sync, Selective Sync & Conflict Resolution
// ============================================================================
const selectiveSyncSchema = z.object({
  autoSyncEnabled: z.boolean().optional(),
  conflictStrategy: z
    .enum(['last_write_wins', 'keep_local', 'keep_remote', 'smart_merge'])
    .optional(),
  enabledDomains: z
    .record(
      z.enum([
        'profile_stats',
        'quiz_history',
        'study_workspace',
        'retention_state',
        'flashcards',
        'accessibility_prefs',
      ]),
      z.boolean()
    )
    .optional(),
});

dataIntegrationsRoutes.put(
  '/integrations/sync/preferences',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = selectiveSyncSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid selective sync settings.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const syncPrefs = dataIntegrationsEngine.updateSelectiveSyncPreferences(uid, parsed.data);
    res.json({ success: true, syncPrefs });
  })
);

const syncPushSchema = z.object({
  domains: z
    .array(
      z.object({
        domain: z.enum([
          'profile_stats',
          'quiz_history',
          'study_workspace',
          'retention_state',
          'flashcards',
          'accessibility_prefs',
        ]),
        baseRevision: z.number().int().min(0),
        updatedAt: z.string(),
        itemCount: z.number().int().min(0),
        summary: z.string().max(300),
        payload: z.record(z.string(), z.unknown()),
      })
    )
    .min(1)
    .max(6),
  strategyOverride: z
    .enum(['last_write_wins', 'keep_local', 'keep_remote', 'smart_merge'])
    .optional(),
});

dataIntegrationsRoutes.post(
  '/integrations/sync/reconcile',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = syncPushSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid sync reconciliation payload.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const result = dataIntegrationsEngine.syncDomains(uid, parsed.data);
    res.json({ success: true, ...result });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/sync/conflicts/:conflictId/resolve',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      strategy: z.enum(['last_write_wins', 'keep_local', 'keep_remote', 'smart_merge']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid conflict resolution strategy.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const result = dataIntegrationsEngine.resolveSyncConflict(
      uid,
      req.params.conflictId,
      parsed.data.strategy
    );
    res.json({ success: true, ...result });
  })
);

// ============================================================================
// 3 & 4. Data Portability Export & Import Mapping Wizard
// ============================================================================
const exportSchema = z.object({
  format: z.enum([
    'quizme_bundle_json',
    'csv_history',
    'markdown_archive',
    'anki_tsv',
    'qti_xml',
  ]),
  domains: z
    .array(
      z.enum([
        'profile_stats',
        'quiz_history',
        'study_workspace',
        'retention_state',
        'flashcards',
        'accessibility_prefs',
      ])
    )
    .optional()
    .default([]),
  applyExtensions: z.boolean().optional().default(true),
  bundleData: z
    .object({
      profileStats: z.record(z.string(), z.unknown()).optional(),
      history: z.array(z.record(z.string(), z.unknown())).optional(),
      flashcards: z.array(z.record(z.string(), z.unknown())).optional(),
      notes: z.array(z.record(z.string(), z.unknown())).optional(),
      questions: z.array(z.record(z.string(), z.unknown())).optional(),
    })
    .default({}),
});

dataIntegrationsRoutes.post(
  '/integrations/export',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = exportSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid export request.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const pkg = dataIntegrationsEngine.buildPortableExport(uid, parsed.data);
    res.json({ success: true, exportPackage: pkg });
  })
);

const importSchema = z.object({
  entity: z.enum(['quiz_questions', 'flashcards', 'study_notes', 'quiz_history']),
  rawInput: z.string().min(1).max(1_500_000),
  inputFormat: z.enum(['auto', 'csv', 'tsv', 'json']).optional().default('auto'),
  mappings: z
    .array(z.object({ sourceColumn: z.string(), targetField: z.string() }))
    .max(30)
    .default([]),
});

dataIntegrationsRoutes.post(
  '/integrations/import/preview',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid import preview payload.', parsed.error.flatten());
    }
    const summary = dataIntegrationsEngine.previewMappedImport(parsed.data);
    res.json({ success: true, preview: summary });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/import/execute',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid import execution payload.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const result = dataIntegrationsEngine.executeMappedImport(uid, parsed.data);
    res.json({ success: true, ...result });
  })
);

// ============================================================================
// 5 & 6. Connected External Services & Calendar ICS Generator
// ============================================================================
dataIntegrationsRoutes.post(
  '/integrations/connections',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      providerId: z.enum([
        'google_workspace',
        'google_calendar',
        'ics_calendar',
        'google_drive',
        'webdav_storage',
        'local_filesystem',
        'supabase_mirror',
        'notion_export',
        'anki_bridge',
      ]),
      accountLabel: z.string().min(1).max(120),
      grantedScopes: z.array(z.string().max(120)).max(25).default([]),
      endpointUrl: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid integration connection payload.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const connection = dataIntegrationsEngine.connectIntegration(uid, parsed.data);
    res.json({ success: true, connection });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/connections/:connectionId/revoke',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    const connection = dataIntegrationsEngine.revokeIntegration(uid, req.params.connectionId);
    res.json({ success: true, connection });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/calendar/ics',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      events: z
        .array(
          z.object({
            id: z.string().max(120).optional(),
            title: z.string().min(1).max(200),
            description: z.string().max(600).optional(),
            startIso: z.string().min(4).max(60),
            durationMinutes: z.number().int().min(5).max(480).optional(),
          })
        )
        .min(1)
        .max(50),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid calendar events payload.', parsed.error.flatten());
    }
    const icsContent = dataIntegrationsEngine.generateStudyScheduleIcs(parsed.data.events);
    res.json({ success: true, icsContent, filename: 'quizme-study-schedule.ics' });
  })
);

// ============================================================================
// 7. Browser Clipper
// ============================================================================
dataIntegrationsRoutes.post(
  '/integrations/clips',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      title: z.string().min(1).max(200),
      sourceUrl: z.string().min(8).max(1000),
      rawContent: z.string().min(1).max(100_000),
      tags: z.array(z.string().max(40)).max(10).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid web clip payload.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const result = await dataIntegrationsEngine.processBrowserClip(uid, parsed.data);
    res.json({ success: true, ...result });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/clips/:clipId/mark-imported',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    const clip = dataIntegrationsEngine.markClipImported(uid, req.params.clipId);
    res.json({ success: true, clip });
  })
);

// ============================================================================
// 8. Learning API Key Management (Authenticated Users Only)
// ============================================================================
dataIntegrationsRoutes.post(
  '/integrations/api-keys',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      name: z.string().min(1).max(80),
      scopes: z
        .array(
          z.enum([
            'read:profile',
            'read:quizzes',
            'write:quizzes',
            'read:history',
            'read:notes',
            'write:clips',
            'read:analytics',
          ])
        )
        .min(1),
      rateLimitPerMinute: z.number().int().min(5).max(600).optional(),
      expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid API key parameters.', parsed.error.flatten());
    }
    const result = dataIntegrationsEngine.createApiKey(req.user!.uid, parsed.data);
    res.json({ success: true, ...result });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/api-keys/:keyId/revoke',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const record = dataIntegrationsEngine.revokeApiKey(req.user!.uid, req.params.keyId);
    res.json({ success: true, apiKeyRecord: record });
  })
);

// ============================================================================
// 8b. Public Learning API Surface (Authenticated by Scoped X-API-Key / Bearer)
// ============================================================================
dataIntegrationsRoutes.get(
  '/public/learning/summary',
  apiKeyScopeMiddleware('read:analytics'),
  asyncHandler(async (req: Request, res: Response) => {
    const uid = (req as Request & { apiKeyUid: string }).apiKeyUid;
    const snap = dataIntegrationsEngine.getWorkspaceSnapshot(uid);
    res.json({
      success: true,
      syncedDomains: Object.values(snap.domainStates).filter((d) => d.enabled).length,
      clipsCount: snap.clips.length,
      reportsCount: snap.reports.length,
      retentionRulesCount: snap.retentionRules.length,
      updatedAt: snap.updatedAt,
    });
  })
);

dataIntegrationsRoutes.get(
  '/public/learning/clips',
  apiKeyScopeMiddleware('read:notes'),
  asyncHandler(async (req: Request, res: Response) => {
    const uid = (req as Request & { apiKeyUid: string }).apiKeyUid;
    const snap = dataIntegrationsEngine.getWorkspaceSnapshot(uid);
    res.json({ success: true, clips: snap.clips });
  })
);

dataIntegrationsRoutes.post(
  '/public/learning/clips',
  apiKeyScopeMiddleware('write:clips'),
  asyncHandler(async (req: Request, res: Response) => {
    const schema = z.object({
      title: z.string().min(1).max(200),
      sourceUrl: z.string().min(8).max(1000),
      rawContent: z.string().min(1).max(100_000),
      tags: z.array(z.string().max(40)).max(10).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid clip body.', parsed.error.flatten());
    }
    const uid = (req as Request & { apiKeyUid: string }).apiKeyUid;
    const result = await dataIntegrationsEngine.processBrowserClip(uid, parsed.data);
    res.json({ success: true, ...result });
  })
);

dataIntegrationsRoutes.get(
  '/public/learning/reports',
  apiKeyScopeMiddleware('read:history'),
  asyncHandler(async (req: Request, res: Response) => {
    const uid = (req as Request & { apiKeyUid: string }).apiKeyUid;
    const snap = dataIntegrationsEngine.getWorkspaceSnapshot(uid);
    res.json({ success: true, reports: snap.reports });
  })
);

// ============================================================================
// 9. Webhook System
// ============================================================================
dataIntegrationsRoutes.post(
  '/integrations/webhooks',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      name: z.string().min(1).max(80),
      targetUrl: z.string().min(8).max(500),
      events: z
        .array(
          z.enum([
            'quiz.completed',
            'note.created',
            'clip.saved',
            'backup.created',
            'report.generated',
            'sync.conflict',
            'retention.purged',
          ])
        )
        .min(1),
      maxRetries: z.number().int().min(1).max(5).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid webhook subscription payload.', parsed.error.flatten());
    }
    const result = dataIntegrationsEngine.createWebhookSubscription(req.user!.uid, parsed.data);
    res.json({ success: true, ...result });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/webhooks/:webhookId/revoke',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const subscription = dataIntegrationsEngine.revokeWebhookSubscription(
      req.user!.uid,
      req.params.webhookId
    );
    res.json({ success: true, subscription });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/webhooks/:webhookId/test',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const logs = await dataIntegrationsEngine.dispatchWebhookEvent(
      req.user!.uid,
      'quiz.completed',
      { testPing: true, triggeredBy: req.user!.uid },
      { subscriptionIdFilter: req.params.webhookId }
    );
    res.json({ success: true, logs });
  })
);

// ============================================================================
// 10, 11 & 12. Backup Scheduler, Retention Policies & Scheduled Reports
// ============================================================================
dataIntegrationsRoutes.put(
  '/integrations/backups/schedule',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      enabled: z.boolean().optional(),
      cadence: z.enum(['manual', 'daily', 'weekly']).optional(),
      encryptSnapshots: z.boolean().optional(),
      maxSnapshotsRetained: z.number().int().min(1).max(50).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid backup schedule.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const schedule = dataIntegrationsEngine.updateBackupSchedule(uid, parsed.data);
    res.json({ success: true, backupSchedule: schedule });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/backups/run',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    const backup = dataIntegrationsEngine.runScheduledBackup(
      uid,
      (req.body?.clientData as Record<string, unknown>) || {}
    );
    res.json({
      success: true,
      backupMeta: {
        id: backup.id,
        timestamp: backup.timestamp,
        checksum: backup.checksum,
        encrypted: backup.encrypted,
      },
    });
  })
);

dataIntegrationsRoutes.put(
  '/integrations/retention/:domain',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      retentionDays: z.number().int().min(1).max(3650).optional(),
      autoPrune: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid retention policy update.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const retentionRules = dataIntegrationsEngine.updateRetentionRule(
      uid,
      req.params.domain as any,
      parsed.data
    );
    res.json({ success: true, retentionRules });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/retention/apply',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    const result = dataIntegrationsEngine.applyRetentionPolicies(uid, {
      dryRun: Boolean(req.body?.dryRun),
    });
    res.json({ success: true, ...result });
  })
);

dataIntegrationsRoutes.put(
  '/integrations/reports/config',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      enabled: z.boolean().optional(),
      frequency: z.enum(['weekly', 'biweekly', 'monthly']).optional(),
      format: z.enum(['markdown', 'json', 'csv']).optional(),
      includeWeakTopics: z.boolean().optional(),
      includeStreakStats: z.boolean().optional(),
      deliverViaWebhook: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid report settings.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const reportConfig = dataIntegrationsEngine.updateReportConfig(uid, parsed.data);
    res.json({ success: true, reportConfig });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/reports/generate',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      quizzesCompleted: z.number().int().min(0).default(0),
      averageAccuracyPct: z.number().min(0).max(100).default(0),
      totalXp: z.number().int().min(0).default(0),
      streakDays: z.number().int().min(0).default(0),
      focusTopics: z.array(z.string().max(80)).max(15).default([]),
      format: z.enum(['markdown', 'json', 'csv']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid report metrics payload.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const report = dataIntegrationsEngine.generateLearningReport(
      uid,
      parsed.data,
      parsed.data.format
    );
    res.json({ success: true, report });
  })
);

// ============================================================================
// 13. Custom Automation Builder
// ============================================================================
dataIntegrationsRoutes.post(
  '/integrations/automations',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      name: z.string().min(1).max(100),
      trigger: z.enum([
        'quiz.completed',
        'accuracy.below_threshold',
        'clip.saved',
        'streak.milestone',
        'backup.scheduled',
      ]),
      conditionField: z.enum(['accuracyPct', 'xpEarned', 'tag']).optional(),
      conditionOperator: z.enum(['lt', 'gte', 'contains']).optional(),
      conditionValue: z.string().max(80).optional(),
      action: z.enum([
        'send_webhook',
        'create_backup',
        'generate_report',
        'export_ics_reminder',
        'notify_user',
      ]),
      actionTarget: z.string().max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid automation rule.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const rule = dataIntegrationsEngine.createAutomationRule(uid, parsed.data);
    res.json({ success: true, rule });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/automations/:ruleId/toggle',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    const rule = dataIntegrationsEngine.toggleAutomationRule(
      uid,
      req.params.ruleId,
      Boolean(req.body?.enabled)
    );
    res.json({ success: true, rule });
  })
);

dataIntegrationsRoutes.delete(
  '/integrations/automations/:ruleId',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    dataIntegrationsEngine.deleteAutomationRule(uid, req.params.ruleId);
    res.json({ success: true });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/automations/test-trigger',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      trigger: z.enum([
        'quiz.completed',
        'accuracy.below_threshold',
        'clip.saved',
        'streak.milestone',
        'backup.scheduled',
      ]),
      context: z.record(z.string(), z.unknown()).default({}),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid automation trigger test.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const logs = await dataIntegrationsEngine.evaluateAutomationRules(
      uid,
      parsed.data.trigger,
      parsed.data.context
    );
    res.json({ success: true, logs });
  })
);

// ============================================================================
// 14 & 15. Sandboxed Plugin SDK & Extension Marketplace
// ============================================================================
dataIntegrationsRoutes.post(
  '/integrations/extensions/install',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    const catalogHit = dataIntegrationsEngine
      .getMarketplaceCatalog()
      .find((item) => item.manifest.id === req.body?.catalogId);

    const manifest = catalogHit ? catalogHit.manifest : req.body?.manifest;
    const extension = dataIntegrationsEngine.installExtension(
      uid,
      manifest,
      Boolean(catalogHit?.verifiedOfficial)
    );
    res.json({ success: true, extension });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/extensions/:extensionId/toggle',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    const extension = dataIntegrationsEngine.toggleExtension(
      uid,
      req.params.extensionId,
      Boolean(req.body?.enabled)
    );
    res.json({ success: true, extension });
  })
);

dataIntegrationsRoutes.delete(
  '/integrations/extensions/:extensionId',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = getActorUid(req);
    dataIntegrationsEngine.uninstallExtension(uid, req.params.extensionId);
    res.json({ success: true });
  })
);

dataIntegrationsRoutes.post(
  '/integrations/extensions/:extensionId/run-hook',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      hook: z.enum(['onQuizComplete', 'onClipIngest', 'onTransformExport']),
      payload: z.record(z.string(), z.unknown()).default({}),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid plugin hook execution payload.', parsed.error.flatten());
    }
    const uid = getActorUid(req);
    const result = dataIntegrationsEngine.executeSandboxedPluginHook(
      uid,
      req.params.extensionId,
      parsed.data.hook,
      parsed.data.payload
    );
    res.json({ success: true, ...result });
  })
);
