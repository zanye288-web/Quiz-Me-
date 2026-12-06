import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, optionalAuth, type AuthRequest } from '../../../src/middleware/auth.ts';
import {
  Permissions,
  hasRole,
  requirePermissionMiddleware,
  requireRoleMiddleware,
  toAuthContextUser,
} from '../../infra/permissions';
import { featureFlagService } from '../../infra/featureFlags';
import { jobQueue } from '../../infra/jobQueue';
import { eventBus } from '../../infra/eventBus';
import { releaseManager } from '../../infra/releaseManager';
import { securityAudit } from '../../infra/securityAudit';
import { sessionManager } from '../../infra/sessionManager';
import { dbReliability } from '../../infra/dbReliability';
import { migrationManager } from '../../infra/migrationManager';
import { fileStorage } from '../../infra/fileStorage';
import { performanceMonitor } from '../../infra/performanceMonitor';
import { notificationService } from '../../infra/notificationService';
import { errorReporter } from '../../infra/logger';
import { checkDatabaseHealth } from '../../../src/db/index.ts';
import { getAIHealthStatus } from '../../services/AIService';
import { getFirebaseAdminStatus } from '../../../src/lib/firebase-admin.ts';
import { asyncHandler, ForbiddenError, ValidationError } from '../../utils/errors';
import {
  API_VERSION,
  BackupSchema,
  FeatureFlagUpdateSchema,
} from '../../../src/domain/sharedModels';

export const infrastructureRouter = Router();

function assertSelfOrAdmin(req: AuthRequest, targetUserId: string) {
  const ctx = toAuthContextUser(req);
  if (!ctx) {
    throw new ForbiddenError('Authentication required.');
  }
  if (ctx.uid !== targetUserId && !hasRole(ctx.role, 'org_admin')) {
    securityAudit.recordSecurityFailure(ctx.uid, 'cross_user_access_attempt', req.ip || '127.0.0.1');
    throw new ForbiddenError('You are not authorized to access or modify another user account.');
  }
  return ctx;
}

// ============================================================================
// D. Operational Status & Health Endpoints
// ============================================================================
infrastructureRouter.get(
  '/health',
  asyncHandler(async (_req, res: Response) => {
    const [database, ai] = await Promise.all([
      checkDatabaseHealth(),
      Promise.resolve(getAIHealthStatus()),
    ]);
    res.json({
      success: true,
      apiVersion: API_VERSION,
      status: 'healthy',
      version: releaseManager.getCurrentRelease().version,
      telemetry: performanceMonitor.getSystemTelemetry(),
      services: {
        database,
        ai,
        firebaseAdmin: getFirebaseAdminStatus(),
        eventBus: eventBus.getDeliveryStats(),
      },
      timestamp: new Date().toISOString(),
    });
  })
);

infrastructureRouter.get(
  '/status/overview',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const ctx = toAuthContextUser(req)!;
    const [database, migrations, integrity] = await Promise.all([
      checkDatabaseHealth(),
      migrationManager.getStatus(),
      dbReliability.validateDataIntegrity(),
    ]);
    const isAdmin = hasRole(ctx.role, 'org_admin');

    res.json({
      success: true,
      apiVersion: API_VERSION,
      viewerRole: ctx.role,
      release: releaseManager.getCurrentRelease(),
      telemetry: performanceMonitor.getSystemTelemetry(),
      services: {
        database,
        ai: getAIHealthStatus(),
        firebaseAdmin: getFirebaseAdminStatus(),
        eventBus: eventBus.getDeliveryStats(),
      },
      integrity,
      migrationsCount: migrations.migrations.length,
      flags: featureFlagService.getAllFlags(),
      jobsSummary: {
        total: jobQueue.getJobs().length,
        pending: jobQueue.getJobs().filter((j) => j.status === 'pending').length,
        failed: jobQueue.getJobs().filter((j) => j.status === 'failed').length,
        completed: jobQueue.getJobs().filter((j) => j.status === 'completed').length,
      },
      ...(isAdmin
        ? {
            metrics: performanceMonitor.getMetrics().slice(0, 20),
            recentErrors: errorReporter.getRecentErrors(20),
            recentEvents: eventBus.getRecentEvents(20),
            openAlerts: securityAudit.getAlerts().filter((a) => !a.resolved),
          }
        : {}),
    });
  })
);

// ============================================================================
// A. Architecture, Feature Flags, Jobs, Events, Releases & Metrics
// ============================================================================
infrastructureRouter.get('/feature-flags', optionalAuth, (_req, res: Response) => {
  res.json({ success: true, flags: featureFlagService.getAllFlags() });
});

infrastructureRouter.get('/feature-flags/evaluate/:key', optionalAuth, (req: AuthRequest, res: Response) => {
  const ctx = toAuthContextUser(req);
  const enabled = featureFlagService.evaluate(req.params.key, ctx?.uid, ctx?.role);
  res.json({ success: true, key: req.params.key, enabled });
});

infrastructureRouter.post(
  '/feature-flags/:key',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_MANAGE_FLAGS),
  (req: AuthRequest, res: Response) => {
    const parsed = FeatureFlagUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid feature flag payload.', { issues: parsed.error.issues });
    }
    const updated = featureFlagService.setFlag(req.params.key, parsed.data);
    securityAudit.log({
      actorId: req.user!.uid,
      action: 'FEATURE_FLAG_UPDATED',
      targetType: 'feature_flag',
      targetId: req.params.key,
      severity: 'info',
    });
    res.json({ success: true, flag: updated });
  }
);

infrastructureRouter.get(
  '/jobs',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (_req, res: Response) => {
    res.json({ success: true, jobs: jobQueue.getJobs() });
  }
);

infrastructureRouter.post(
  '/jobs/enqueue',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (req: AuthRequest, res: Response) => {
    const schema = z.object({
      name: z.string().min(1).max(80),
      payload: z.record(z.string(), z.unknown()).optional(),
      idempotencyKey: z.string().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid job enqueue payload.');
    }
    const job = jobQueue.enqueue(
      parsed.data.name,
      { ...(parsed.data.payload || {}), actorId: req.user!.uid },
      parsed.data.idempotencyKey
    );
    res.json({ success: true, job });
  }
);

infrastructureRouter.post(
  '/jobs/:jobId/retry',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (req, res: Response) => {
    const retried = jobQueue.retryJob(req.params.jobId);
    if (!retried) throw new ValidationError('Job cannot be retried or was not found.');
    res.json({ success: true, job: retried });
  }
);

infrastructureRouter.post(
  '/jobs/:jobId/cancel',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (req, res: Response) => {
    const cancelled = jobQueue.cancelJob(req.params.jobId);
    res.json({ success: cancelled });
  }
);

infrastructureRouter.get(
  '/events',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (_req, res: Response) => {
    res.json({
      success: true,
      stats: eventBus.getDeliveryStats(),
      events: eventBus.getRecentEvents(50),
    });
  }
);

infrastructureRouter.get('/releases', (_req, res: Response) => {
  res.json({
    success: true,
    current: releaseManager.getCurrentRelease(),
    history: releaseManager.getReleaseHistory(),
  });
});

infrastructureRouter.post(
  '/releases',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_MANAGE_RELEASES),
  (req: AuthRequest, res: Response) => {
    const schema = z.object({
      version: z.string().min(1).max(64),
      changelog: z.array(z.string().max(300)).min(1).max(30),
      channel: z.enum(['production', 'staging', 'canary']).optional(),
      rolloutPercentage: z.number().min(1).max(100).optional(),
      preflightPassed: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) throw new ValidationError('Invalid release payload.');
    const created = releaseManager.registerRelease(parsed.data.version, parsed.data.changelog, {
      channel: parsed.data.channel,
      rolloutPercentage: parsed.data.rolloutPercentage,
      preflightPassed: parsed.data.preflightPassed,
    });
    securityAudit.log({
      actorId: req.user!.uid,
      action: 'RELEASE_REGISTERED',
      targetType: 'release',
      targetId: created.version,
      severity: 'info',
      details: { channel: created.channel, rolloutPercentage: created.rolloutPercentage },
    });
    res.json({ success: true, release: created });
  }
);

infrastructureRouter.post(
  '/releases/promote',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_MANAGE_RELEASES),
  (req: AuthRequest, res: Response) => {
    const schema = z.object({
      version: z.string().min(1).max(64),
      channel: z.enum(['staging', 'production']),
      rolloutPercentage: z.number().min(1).max(100).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) throw new ValidationError('Invalid release promotion payload.');
    const promoted = releaseManager.promoteRelease(
      parsed.data.version,
      parsed.data.channel,
      parsed.data.rolloutPercentage ?? 100
    );
    securityAudit.log({
      actorId: req.user!.uid,
      action: 'RELEASE_PROMOTED',
      targetType: 'release',
      targetId: promoted.version,
      severity: 'warn',
      details: { channel: promoted.channel, rolloutPercentage: promoted.rolloutPercentage },
    });
    res.json({ success: true, current: promoted });
  }
);

infrastructureRouter.post(
  '/releases/pause',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_MANAGE_RELEASES),
  (req: AuthRequest, res: Response) => {
    const schema = z.object({
      version: z.string().min(1).max(64),
      paused: z.boolean(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) throw new ValidationError('Invalid release pause payload.');
    const updated = releaseManager.togglePauseRelease(parsed.data.version, parsed.data.paused);
    securityAudit.log({
      actorId: req.user!.uid,
      action: parsed.data.paused ? 'RELEASE_PAUSED' : 'RELEASE_RESUMED',
      targetType: 'release',
      targetId: updated.version,
      severity: 'warn',
    });
    res.json({ success: true, release: updated });
  }
);

infrastructureRouter.post(
  '/releases/rollback',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_MANAGE_RELEASES),
  (req: AuthRequest, res: Response) => {
    const version = String(req.body?.version || '').trim();
    if (!version) throw new ValidationError('Target release version is required.');
    const rolledBack = releaseManager.rollbackTo(version);
    securityAudit.log({
      actorId: req.user!.uid,
      action: 'RELEASE_ROLLBACK_TRIGGERED',
      targetType: 'release',
      targetId: version,
      severity: 'warn',
    });
    res.json({ success: true, current: rolledBack });
  }
);

infrastructureRouter.get(
  '/errors',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (_req, res: Response) => {
    res.json({ success: true, errors: errorReporter.getRecentErrors(50) });
  }
);

infrastructureRouter.get(
  '/performance-metrics',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (_req, res: Response) => {
    res.json({
      success: true,
      telemetry: performanceMonitor.getSystemTelemetry(),
      metrics: performanceMonitor.getMetrics(),
    });
  }
);

// ============================================================================
// B. Account & Security Infrastructure (Self-Owned or Admin)
// ============================================================================
infrastructureRouter.get(
  '/audit-logs',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_VIEW_AUDIT_LOGS),
  (req, res: Response) => {
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit || '100'), 10) || 100));
    res.json({
      success: true,
      chainStatus: securityAudit.verifyAuditChain(),
      logs: securityAudit.getLogs(limit),
    });
  }
);

infrastructureRouter.get('/security/my-audit-logs', requireAuth, (req: AuthRequest, res: Response) => {
  res.json({
    success: true,
    logs: securityAudit.getLogs(50, req.user!.uid),
    alerts: securityAudit.getAlerts(req.user!.uid),
  });
});

infrastructureRouter.get(
  '/security/alerts',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (_req, res: Response) => {
    res.json({ success: true, alerts: securityAudit.getAlerts() });
  }
);

infrastructureRouter.post(
  '/security/alerts/:alertId/resolve',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (req, res: Response) => {
    const resolved = securityAudit.resolveAlert(req.params.alertId);
    res.json({ success: resolved });
  }
);

// Sessions & Trusted Devices
infrastructureRouter.post('/sessions', requireAuth, (req: AuthRequest, res: Response) => {
  const deviceInfo = String(req.body?.deviceInfo || req.headers['user-agent'] || 'Web Browser').slice(0, 200);
  const deviceId = req.body?.deviceId ? String(req.body.deviceId).slice(0, 80) : undefined;
  const session = sessionManager.createSession(
    req.user!.uid,
    deviceInfo,
    req.ip || req.socket.remoteAddress || '127.0.0.1',
    deviceId
  );
  res.json({ success: true, session });
});

infrastructureRouter.get('/sessions/:userId', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  res.json({ success: true, sessions: sessionManager.getUserSessions(req.params.userId) });
});

infrastructureRouter.delete('/sessions/:sessionId', requireAuth, (req: AuthRequest, res: Response) => {
  const ctx = toAuthContextUser(req)!;
  const success = sessionManager.revokeSession(req.params.sessionId, ctx.uid, hasRole(ctx.role, 'org_admin'));
  res.json({ success });
});

infrastructureRouter.post('/sessions/:userId/revoke-others', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  const revokedCount = sessionManager.revokeAllOtherSessions(
    req.params.userId,
    typeof req.body?.keepSessionId === 'string' ? req.body.keepSessionId : undefined
  );
  res.json({ success: true, revokedCount });
});

infrastructureRouter.get('/devices/:userId', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  res.json({ success: true, devices: sessionManager.getUserTrustedDevices(req.params.userId) });
});

infrastructureRouter.post('/devices/trust', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const deviceId = String(req.body?.deviceId || `dev_${Date.now()}`).slice(0, 80);
  const deviceName = String(req.body?.deviceName || 'Trusted Browser').slice(0, 120);
  const device = sessionManager.trustDevice(
    userId,
    deviceId,
    deviceName,
    String(req.headers['user-agent'] || 'Unknown')
  );
  res.json({ success: true, device });
});

infrastructureRouter.delete('/devices/:userId/:deviceId', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  const removed = sessionManager.revokeTrustedDevice(req.params.userId, req.params.deviceId);
  res.json({ success: removed });
});

// Passkeys (WebAuthn)
infrastructureRouter.get('/auth/passkey/challenge', requireAuth, (req: AuthRequest, res: Response) => {
  const type = req.query.type === 'authentication' ? 'authentication' : 'registration';
  const result = sessionManager.issuePasskeyChallenge(req.user!.uid, type);
  res.json({ success: true, ...result });
});

infrastructureRouter.get('/auth/passkey/:userId', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  res.json({ success: true, passkeys: sessionManager.getUserPasskeys(req.params.userId) });
});

infrastructureRouter.post('/auth/passkey/register', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const schema = z.object({
    credentialId: z.string().min(4).max(512),
    publicKeyPemOrSpki: z.string().min(4).max(4096),
    deviceName: z.string().min(1).max(120).optional(),
    transports: z.array(z.string()).optional(),
    challenge: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) throw new ValidationError('Invalid passkey credential payload.');
  const credential = sessionManager.registerPasskey(userId, {
    ...parsed.data,
    deviceName: parsed.data.deviceName || 'Platform Passkey',
  });
  res.json({ success: true, credential });
});

infrastructureRouter.post('/auth/passkey/verify', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const verified = sessionManager.verifyPasskeyAssertion(
    userId,
    String(req.body?.credentialId || ''),
    String(req.body?.challenge || '')
  );
  res.json({ success: verified });
});

infrastructureRouter.delete('/auth/passkey/:userId/:passkeyId', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  const revoked = sessionManager.revokePasskey(req.params.userId, req.params.passkeyId);
  res.json({ success: revoked });
});

// MFA (RFC 6238 TOTP) & Account Recovery Center
infrastructureRouter.get('/auth/mfa/status/:userId', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  res.json({ success: true, status: sessionManager.getMfaStatus(req.params.userId) });
});

infrastructureRouter.post('/auth/mfa/setup', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const result = sessionManager.setupMfa(userId, req.user?.email || userId);
  res.json({ success: true, ...result });
});

infrastructureRouter.post('/auth/mfa/verify', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const code = String(req.body?.code || '');
  const result = sessionManager.verifyMfa(userId, code, req.ip || '127.0.0.1');
  res.json({ success: result.verified, ...result });
});

infrastructureRouter.post('/auth/mfa/disable', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  sessionManager.disableMfa(userId);
  res.json({ success: true });
});

infrastructureRouter.post('/auth/recovery/email', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const email = z.string().email().max(254).safeParse(req.body?.recoveryEmail);
  if (!email.success) throw new ValidationError('Valid recovery email is required.');
  const status = sessionManager.configureRecoveryEmail(userId, email.data);
  res.json({ success: true, status });
});

infrastructureRouter.post('/auth/recovery/regenerate-codes', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const recoveryCodes = sessionManager.regenerateRecoveryCodes(userId);
  res.json({ success: true, recoveryCodes });
});

infrastructureRouter.post('/auth/recovery/execute', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const code = String(req.body?.recoveryCode || '');
  const outcome = sessionManager.executeAccountRecovery(userId, code, req.ip || '127.0.0.1');
  res.json({ success: outcome.recovered, ...outcome });
});

// ============================================================================
// C. Data Reliability: Migrations, Backups, Maintenance, Integrity, Retention, Storage
// ============================================================================
infrastructureRouter.get(
  '/migrations/status',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  asyncHandler(async (_req, res: Response) => {
    const status = await migrationManager.getStatus();
    res.json({ success: true, ...status });
  })
);

infrastructureRouter.post(
  '/migrations/run',
  requireAuth,
  requireRoleMiddleware('super_admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const dryRun = Boolean(req.body?.dryRun);
    const result = await migrationManager.runPendingMigrations(req.user!.uid, dryRun);
    res.json({ success: true, ...result });
  })
);

infrastructureRouter.post(
  '/migrations/:id/rollback',
  requireAuth,
  requireRoleMiddleware('super_admin'),
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const rolled = await migrationManager.rollbackMigration(req.params.id, req.user!.uid);
    res.json({ success: true, migration: rolled });
  })
);

infrastructureRouter.get(
  '/database/backups',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_EXECUTE_BACKUPS),
  (_req, res: Response) => {
    res.json({ success: true, backups: dbReliability.listBackups() });
  }
);

infrastructureRouter.post(
  '/database/backup',
  requireAuth,
  requirePermissionMiddleware(Permissions.CAN_EXECUTE_BACKUPS),
  (req: AuthRequest, res: Response) => {
    const backup = dbReliability.createBackup(
      (req.body?.data as Record<string, unknown>) || {},
      req.user!.uid,
      req.body?.encrypt !== false
    );
    res.json({ success: true, backup });
  }
);

infrastructureRouter.post(
  '/database/restore',
  requireAuth,
  requireRoleMiddleware('super_admin'),
  (req: AuthRequest, res: Response) => {
    const parsed = BackupSchema.safeParse(req.body?.backup);
    if (!parsed.success) {
      throw new ValidationError('Invalid backup payload or missing SHA-256 checksum.');
    }
    const outcome = dbReliability.restoreBackup(parsed.data, req.user!.uid);
    if (!outcome.restored) {
      return res.status(400).json({ success: false, error: outcome.reason });
    }
    res.json({ success: true, ...outcome });
  }
);

infrastructureRouter.post(
  '/database/maintenance',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  asyncHandler(async (_req, res: Response) => {
    const result = await dbReliability.runMaintenanceTasks();
    res.json({ success: true, ...result });
  })
);

infrastructureRouter.get(
  '/database/integrity',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  asyncHandler(async (_req, res: Response) => {
    const report = await dbReliability.validateDataIntegrity();
    res.json({ success: true, report });
  })
);

infrastructureRouter.get(
  '/retention/policies',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (_req, res: Response) => {
    res.json({ success: true, policies: dbReliability.getRetentionPolicies() });
  }
);

infrastructureRouter.put(
  '/retention/policies',
  requireAuth,
  requireRoleMiddleware('super_admin'),
  (req: AuthRequest, res: Response) => {
    const schema = z.object({
      domain: z.enum(['audit_logs', 'sessions', 'failed_jobs', 'temp_files', 'notifications', 'backups']),
      retentionDays: z.number().min(1).max(3650),
      autoPrune: z.boolean(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) throw new ValidationError('Invalid retention policy update.');
    const updated = dbReliability.updateRetentionPolicy(
      parsed.data.domain,
      parsed.data.retentionDays,
      parsed.data.autoPrune,
      req.user!.uid
    );
    res.json({ success: true, policy: updated });
  }
);

infrastructureRouter.post(
  '/retention/enforce',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (req: AuthRequest, res: Response) => {
    const purged = dbReliability.enforceRetentionPolicies(req.user!.uid);
    res.json({ success: true, purged });
  }
);

// Secure File Storage
infrastructureRouter.get('/storage/files', requireAuth, (req: AuthRequest, res: Response) => {
  const ctx = toAuthContextUser(req)!;
  const files = hasRole(ctx.role, 'org_admin') ? fileStorage.listFiles() : fileStorage.listFiles(ctx.uid);
  res.json({ success: true, files });
});

infrastructureRouter.post('/storage/upload', requireAuth, (req: AuthRequest, res: Response) => {
  const schema = z.object({
    originalName: z.string().min(1).max(200),
    mimeType: z.string().min(3).max(120),
    base64Data: z.string().min(1),
    encrypt: z.boolean().optional(),
    ttlDays: z.number().min(1).max(365).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) throw new ValidationError('Invalid file upload payload.');
  const buffer = Buffer.from(parsed.data.base64Data, 'base64');
  const metadata = fileStorage.storeFile({
    ownerId: req.user!.uid,
    originalName: parsed.data.originalName,
    mimeType: parsed.data.mimeType,
    buffer,
    encrypt: parsed.data.encrypt,
    ttlDays: parsed.data.ttlDays,
  });
  res.json({ success: true, file: metadata });
});

infrastructureRouter.get('/storage/:fileId/token', requireAuth, (req: AuthRequest, res: Response) => {
  const ctx = toAuthContextUser(req)!;
  const token = fileStorage.createDownloadToken(req.params.fileId, ctx.uid, hasRole(ctx.role, 'org_admin'));
  res.json({ success: true, token });
});

infrastructureRouter.delete('/storage/:fileId', requireAuth, (req: AuthRequest, res: Response) => {
  const ctx = toAuthContextUser(req)!;
  const deleted = fileStorage.deleteFile(req.params.fileId, ctx.uid, hasRole(ctx.role, 'org_admin'));
  res.json({ success: deleted });
});

// Notifications
infrastructureRouter.get('/notifications/:userId', requireAuth, (req: AuthRequest, res: Response) => {
  assertSelfOrAdmin(req, req.params.userId);
  res.json({ success: true, notifications: notificationService.getUserNotifications(req.params.userId) });
});

infrastructureRouter.post(
  '/notifications/send',
  requireAuth,
  requireRoleMiddleware('org_admin'),
  (req: AuthRequest, res: Response) => {
    const schema = z.object({
      userId: z.string().min(1).max(128),
      title: z.string().min(1).max(160),
      message: z.string().min(1).max(1000),
      type: z.enum(['info', 'success', 'warning', 'alert']).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) throw new ValidationError('Invalid notification payload.');
    const notification = notificationService.send(
      parsed.data.userId,
      parsed.data.title,
      parsed.data.message,
      parsed.data.type || 'info',
      'system'
    );
    res.json({ success: true, notification });
  }
);

infrastructureRouter.post('/notifications/read', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = String(req.body?.userId || req.user!.uid);
  assertSelfOrAdmin(req, userId);
  const notificationId = String(req.body?.notificationId || '');
  const success = notificationService.markAsRead(userId, notificationId);
  res.json({ success });
});
