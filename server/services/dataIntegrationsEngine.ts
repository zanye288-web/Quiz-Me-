import crypto from 'crypto';
import { z } from 'zod';
import type {
  AutomationExecutionLog,
  AutomationRule,
  AutomationTriggerType,
  BackupScheduleConfig,
  ConnectedIntegrationAccount,
  ConflictResolutionStrategy,
  DataRetentionDomainRule,
  DomainSyncState,
  ExportPackageResult,
  GeneratedLearningReport,
  ImportExecutionSummary,
  ImportMappingRule,
  ImportPreviewSummary,
  ImportTargetEntity,
  InstalledExtension,
  IntegrationAdapterDescriptor,
  IntegrationOperation,
  IntegrationProviderId,
  LearningApiKeyRecord,
  LearningApiScope,
  Phase8WorkspaceSnapshot,
  PluginHookName,
  PluginManifest,
  PluginPermission,
  PortabilityFormat,
  SavedWebClip,
  ScheduledReportConfig,
  SelectiveSyncPreferences,
  SyncConflictItem,
  SyncDomain,
  WebhookDeliveryLog,
  WebhookEventType,
  WebhookSubscription,
} from '../../src/types/dataIntegrations';
import { dbReliability } from '../infra/dbReliability';
import { eventBus } from '../infra/eventBus';
import { securityAudit } from '../infra/securityAudit';
import { sha256Hex } from '../infra/cryptoUtils';
import { escapeXml, isSafeExternalHttpUrl } from '../securityMiddleware';
import { ValidationError } from '../utils/errors';

const ALL_SYNC_DOMAINS: SyncDomain[] = [
  'profile_stats',
  'quiz_history',
  'study_workspace',
  'retention_state',
  'flashcards',
  'accessibility_prefs',
];

export const INTEGRATION_ADAPTERS: IntegrationAdapterDescriptor[] = [
  {
    providerId: 'google_workspace',
    name: 'Google Workspace (Docs, Slides, Forms, Classroom)',
    category: 'workspace',
    description:
      'Client-side OAuth integration for exporting quizzes to Docs/Slides/Forms and syncing Classroom courses.',
    authMode: 'oauth2_client',
    availableScopes: [
      'https://www.googleapis.com/auth/documents',
      'https://www.googleapis.com/auth/presentations',
      'https://www.googleapis.com/auth/forms.body',
      'https://www.googleapis.com/auth/classroom.courses.readonly',
    ],
    supportedOperations: ['read_files', 'write_files', 'oauth_pkce', 'token_revocation'],
    unsupportedNotes:
      'Does not support server-side background polling without an active user OAuth session.',
  },
  {
    providerId: 'google_calendar',
    name: 'Google Calendar',
    category: 'calendar',
    description:
      'Creates study session blocks and spaced-repetition revision reminders in your primary Google Calendar.',
    authMode: 'oauth2_client',
    availableScopes: ['https://www.googleapis.com/auth/calendar.events'],
    supportedOperations: ['create_events', 'read_events', 'oauth_pkce', 'token_revocation'],
    unsupportedNotes:
      'Calendar write scopes do not support binary file storage or automated webhook push channels in preview mode.',
  },
  {
    providerId: 'ics_calendar',
    name: 'Universal ICS / iCal Feed & Download',
    category: 'calendar',
    description:
      'Standards-compliant RFC 5545 .ics generator compatible with Apple Calendar, Outlook, and Google Calendar.',
    authMode: 'none_ics',
    availableScopes: ['calendar:export_ics'],
    supportedOperations: ['export_ics'],
    unsupportedNotes:
      'One-way export only; does not read existing external calendar events or push updates back automatically.',
  },
  {
    providerId: 'google_drive',
    name: 'Google Drive App Folder',
    category: 'storage',
    description:
      'Stores encrypted Quiz-Me! backup bundles and PDF/Markdown study exports in Drive.',
    authMode: 'oauth2_client',
    availableScopes: [
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/drive.readonly',
    ],
    supportedOperations: ['read_files', 'write_files', 'oauth_pkce', 'token_revocation'],
    unsupportedNotes: 'Does not support calendar event scheduling or real-time CRDT streaming.',
  },
  {
    providerId: 'webdav_storage',
    name: 'WebDAV / Nextcloud Storage',
    category: 'storage',
    description:
      'Push portable JSON/Markdown archives to self-hosted Nextcloud, ownCloud, or WebDAV servers.',
    authMode: 'api_token',
    availableScopes: ['storage:read', 'storage:write'],
    supportedOperations: ['read_files', 'write_files', 'token_revocation'],
    unsupportedNotes: 'Requires HTTPS endpoint outside private/loopback networks; no calendar ops.',
  },
  {
    providerId: 'local_filesystem',
    name: 'Local Device Archive (JSON / CSV / Markdown / QTI)',
    category: 'portability',
    description:
      'Direct browser download and verified local file restoration with SHA-256 checksum validation.',
    authMode: 'local_file',
    availableScopes: ['local:export', 'local:import'],
    supportedOperations: ['read_files', 'write_files'],
    unsupportedNotes: 'Manual user-initiated transfer; no unattended background cloud scheduling.',
  },
  {
    providerId: 'supabase_mirror',
    name: 'Supabase PostgreSQL Mirror',
    category: 'database',
    description:
      'Analytical relational mirror syncing quiz attempts and topic mastery rows when configured.',
    authMode: 'server_env',
    availableScopes: ['db:sync_attempts', 'db:read_analytics'],
    supportedOperations: ['bidirectional_sync', 'token_revocation'],
    unsupportedNotes: 'Requires active Supabase project credentials; does not handle calendar or media files.',
  },
  {
    providerId: 'notion_export',
    name: 'Notion Study Notes Formatter',
    category: 'workspace',
    description:
      'Exports structured Markdown study guides, callouts, and flashcard toggles ready for Notion import.',
    authMode: 'api_token',
    availableScopes: ['notes:export', 'clips:sync'],
    supportedOperations: ['write_files', 'token_revocation'],
    unsupportedNotes: 'Structured export & API-token integration; QTI quiz imports are not supported.',
  },
  {
    providerId: 'anki_bridge',
    name: 'Anki / Quizlet / QTI Portability Bridge',
    category: 'portability',
    description:
      'Bidirectional TSV flashcard deck & IMS QTI 2.1 XML question bank exchange.',
    authMode: 'local_file',
    availableScopes: ['decks:import', 'decks:export'],
    supportedOperations: ['read_files', 'write_files'],
    unsupportedNotes: 'Operates on flashcards and question banks only; excludes user profile/XP stats.',
  },
];

export const EXTENSION_MARKETPLACE_CATALOG: Array<{
  manifest: PluginManifest;
  verifiedOfficial: boolean;
}> = [
  {
    verifiedOfficial: true,
    manifest: {
      id: 'ext_anki_cloze_pro',
      name: 'Anki Cloze & Spaced-Deck Exporter',
      version: '1.2.0',
      author: 'Quiz-Me! Learning Lab',
      description:
        'Formats exported flashcards with cloze deletions and difficulty tags optimized for Anki 2.1+.',
      category: 'export',
      permissions: ['transform:export'],
      hooks: ['onTransformExport'],
      configDefaults: { deckPrefix: 'QuizMe', includeTags: 'true' },
    },
  },
  {
    verifiedOfficial: true,
    manifest: {
      id: 'ext_cornell_clipper',
      name: 'Cornell Notes Web-Clip Distiller',
      version: '1.1.0',
      author: 'Quiz-Me! Learning Lab',
      description:
        'Automatically extracts cue questions and a 2-sentence summary whenever a web article is clipped.',
      category: 'study_aid',
      permissions: ['read:clips', 'emit:study_tip'],
      hooks: ['onClipIngest'],
      configDefaults: { maxCues: '4' },
    },
  },
  {
    verifiedOfficial: true,
    manifest: {
      id: 'ext_mastery_digest_coach',
      name: 'Post-Quiz Mastery Reflection Coach',
      version: '1.0.4',
      author: 'Quiz-Me! Pedagogy Team',
      description:
        'Generates a targeted 24-hour review recommendation whenever quiz accuracy dips below your goal.',
      category: 'analytics',
      permissions: ['read:quiz_summary', 'emit:study_tip'],
      hooks: ['onQuizComplete'],
      configDefaults: { thresholdPct: '75' },
    },
  },
  {
    verifiedOfficial: true,
    manifest: {
      id: 'ext_obsidian_wikilinks',
      name: 'Obsidian Wiki-Link Markdown Packager',
      version: '1.3.1',
      author: 'Community Verified',
      description:
        'Rewrites topic tags into [[WikiLinks]] and YAML frontmatter during Markdown archive exports.',
      category: 'export',
      permissions: ['transform:export'],
      hooks: ['onTransformExport'],
      configDefaults: { frontmatter: 'true' },
    },
  },
  {
    verifiedOfficial: true,
    manifest: {
      id: 'ext_spaced_ics_planner',
      name: 'SM-2 Calendar Block Recommender',
      version: '1.0.2',
      author: 'Quiz-Me! Learning Lab',
      description:
        'Suggests 1-day, 3-day, and 7-day calendar review blocks right after finishing an assessment.',
      category: 'calendar',
      permissions: ['read:quiz_summary', 'emit:study_tip'],
      hooks: ['onQuizComplete'],
      configDefaults: { defaultMinutes: '25' },
    },
  },
  {
    verifiedOfficial: false,
    manifest: {
      id: 'ext_citation_footnote_helper',
      name: 'Web Clip Academic Citation Formatter',
      version: '0.9.5',
      author: 'OpenEdu Plugins',
      description:
        'Appends an APA-style access timestamp and source domain header to saved web clips.',
      category: 'study_aid',
      permissions: ['read:clips', 'emit:study_tip'],
      hooks: ['onClipIngest'],
      configDefaults: { style: 'APA7' },
    },
  },
];

interface InternalApiKeyEntry {
  uid: string;
  keyHash: string;
  record: LearningApiKeyRecord;
  rateTimestamps: number[];
}

interface InternalWebhookEntry {
  uid: string;
  secret: string;
  subscription: WebhookSubscription;
}

interface UserPhase8State {
  syncPrefs: SelectiveSyncPreferences;
  domainStates: Record<SyncDomain, DomainSyncState>;
  domainPayloads: Partial<Record<SyncDomain, Record<string, unknown>>>;
  conflicts: SyncConflictItem[];
  connections: ConnectedIntegrationAccount[];
  clips: SavedWebClip[];
  webhooks: WebhookSubscription[];
  webhookLogs: WebhookDeliveryLog[];
  backupSchedule: BackupScheduleConfig;
  retentionRules: DataRetentionDomainRule[];
  reportConfig: ScheduledReportConfig;
  reports: GeneratedLearningReport[];
  automations: AutomationRule[];
  automationLogs: AutomationExecutionLog[];
  extensions: InstalledExtension[];
  updatedAt: string;
}

export type WebhookHttpTransport = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string }
) => Promise<{ ok: boolean; status: number; statusText?: string }>;

const HOOK_REQUIRED_PERMISSION: Record<PluginHookName, PluginPermission> = {
  onQuizComplete: 'read:quiz_summary',
  onClipIngest: 'read:clips',
  onTransformExport: 'transform:export',
};

export const pluginManifestSchema = z.object({
  id: z
    .string()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9_.-]+$/i, 'Plugin id must be alphanumeric/underscore/dash'),
  name: z.string().min(2).max(80),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Version must follow semver (e.g. 1.0.0)'),
  author: z.string().min(2).max(80),
  description: z.string().min(4).max(400),
  category: z.enum(['export', 'study_aid', 'calendar', 'analytics']),
  permissions: z
    .array(z.enum(['read:quiz_summary', 'read:clips', 'transform:export', 'emit:study_tip']))
    .min(1)
    .max(4),
  hooks: z
    .array(z.enum(['onQuizComplete', 'onClipIngest', 'onTransformExport']))
    .min(1)
    .max(3),
  configDefaults: z.record(z.string(), z.string().max(120)).optional(),
});

function createDefaultUserState(): UserPhase8State {
  const now = new Date().toISOString();
  const domainStates = {} as Record<SyncDomain, DomainSyncState>;
  const enabledDomains = {} as Record<SyncDomain, boolean>;

  for (const domain of ALL_SYNC_DOMAINS) {
    enabledDomains[domain] = true;
    domainStates[domain] = {
      domain,
      enabled: true,
      revision: 1,
      checksum: sha256Hex(`${domain}:init`),
      updatedAt: now,
      itemCount: 0,
      status: 'synced',
    };
  }

  return {
    syncPrefs: {
      autoSyncEnabled: true,
      conflictStrategy: 'smart_merge',
      enabledDomains,
      lastFullSyncAt: null,
    },
    domainStates,
    domainPayloads: {},
    conflicts: [],
    connections: [
      {
        id: 'conn_local_archive',
        providerId: 'local_filesystem',
        providerName: 'Local Device Archive',
        accountLabel: 'Browser Download & JSON/CSV/QTI Restore',
        grantedScopes: ['local:export', 'local:import'],
        supportedOperations: ['read_files', 'write_files'],
        status: 'connected',
        connectedAt: now,
        lastSyncedAt: null,
      },
      {
        id: 'conn_ics_universal',
        providerId: 'ics_calendar',
        providerName: 'Universal ICS Calendar',
        accountLabel: 'RFC 5545 Study Schedule Feed',
        grantedScopes: ['calendar:export_ics'],
        supportedOperations: ['export_ics'],
        status: 'connected',
        connectedAt: now,
        lastSyncedAt: null,
      },
    ],
    clips: [],
    webhooks: [],
    webhookLogs: [],
    backupSchedule: {
      enabled: true,
      cadence: 'weekly',
      encryptSnapshots: true,
      includedDomains: [...ALL_SYNC_DOMAINS],
      maxSnapshotsRetained: 10,
      lastRunAt: null,
      nextRunAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    },
    retentionRules: [
      {
        domain: 'quiz_history',
        label: 'Quiz Attempt History',
        retentionDays: 365,
        autoPrune: false,
        lastPurgedAt: null,
        lastPurgedCount: 0,
      },
      {
        domain: 'webhook_logs',
        label: 'Webhook Delivery Logs',
        retentionDays: 30,
        autoPrune: true,
        lastPurgedAt: null,
        lastPurgedCount: 0,
      },
      {
        domain: 'temp_clips',
        label: 'Unimported Web Clips',
        retentionDays: 60,
        autoPrune: true,
        lastPurgedAt: null,
        lastPurgedCount: 0,
      },
      {
        domain: 'backups',
        label: 'Scheduled Backup Archives',
        retentionDays: 90,
        autoPrune: false,
        lastPurgedAt: null,
        lastPurgedCount: 0,
      },
      {
        domain: 'study_reports',
        label: 'Generated Progress Digests',
        retentionDays: 180,
        autoPrune: false,
        lastPurgedAt: null,
        lastPurgedCount: 0,
      },
      {
        domain: 'audit_logs',
        label: 'Security & Sync Audit Trail',
        retentionDays: 365,
        autoPrune: false,
        lastPurgedAt: null,
        lastPurgedCount: 0,
      },
    ],
    reportConfig: {
      enabled: true,
      frequency: 'weekly',
      format: 'markdown',
      includeWeakTopics: true,
      includeStreakStats: true,
      deliverViaWebhook: false,
      lastGeneratedAt: null,
    },
    reports: [],
    automations: [
      {
        id: 'auto_low_score_review',
        name: 'Create Study Reminder on Accuracy < 70%',
        enabled: true,
        trigger: 'accuracy.below_threshold',
        conditionField: 'accuracyPct',
        conditionOperator: 'lt',
        conditionValue: '70',
        action: 'notify_user',
        actionTarget: 'Schedule 20-min spaced review session',
        runCount: 0,
        lastRunAt: null,
        createdAt: now,
      },
    ],
    automationLogs: [],
    extensions: [
      {
        manifest: EXTENSION_MARKETPLACE_CATALOG[0].manifest,
        enabled: true,
        verifiedOfficial: true,
        installedAt: now,
        lastExecutedAt: null,
        executionCount: 0,
        settings: { ...(EXTENSION_MARKETPLACE_CATALOG[0].manifest.configDefaults || {}) },
      },
    ],
    updatedAt: now,
  };
}

function stripDangerousHtml(raw: string): string {
  return String(raw || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function parseCsvRows(rawText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function smartMergeDomainPayloads(
  localData: Record<string, unknown>,
  remoteData: Record<string, unknown>
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...remoteData, ...localData };
  for (const key of Object.keys({ ...remoteData, ...localData })) {
    const localVal = localData[key];
    const remoteVal = remoteData[key];
    if (Array.isArray(localVal) && Array.isArray(remoteVal)) {
      const seen = new Set<string>();
      const combined: unknown[] = [];
      for (const item of [...localVal, ...remoteVal]) {
        const id =
          item && typeof item === 'object' && 'id' in item
            ? String((item as Record<string, unknown>).id)
            : JSON.stringify(item);
        if (!seen.has(id)) {
          seen.add(id);
          combined.push(item);
        }
      }
      merged[key] = combined;
    }
  }
  return merged;
}

function defaultWebhookTransport(): WebhookHttpTransport {
  return async (url, init) => {
    if (!isSafeExternalHttpUrl(url)) {
      throw new Error('Blocked unsafe webhook URL.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(url, {
        method: init.method,
        headers: init.headers,
        body: init.body,
        redirect: 'error',
        signal: controller.signal,
      });
      return { ok: resp.ok, status: resp.status, statusText: resp.statusText };
    } finally {
      clearTimeout(timer);
    }
  };
}

class DataIntegrationsEngine {
  private userStates = new Map<string, UserPhase8State>();
  private apiKeysById = new Map<string, InternalApiKeyEntry>();
  private apiKeysByHash = new Map<string, InternalApiKeyEntry>();
  private webhookSecrets = new Map<string, InternalWebhookEntry>();

  private getOrCreateState(uid: string): UserPhase8State {
    let state = this.userStates.get(uid);
    if (!state) {
      state = createDefaultUserState();
      this.userStates.set(uid, state);
    }
    return state;
  }

  getAdapterCatalog(): IntegrationAdapterDescriptor[] {
    return INTEGRATION_ADAPTERS;
  }

  getAdapter(providerId: IntegrationProviderId): IntegrationAdapterDescriptor | undefined {
    return INTEGRATION_ADAPTERS.find((a) => a.providerId === providerId);
  }

  assertAdapterSupports(providerId: IntegrationProviderId, op: IntegrationOperation): void {
    const adapter = this.getAdapter(providerId);
    if (!adapter) {
      throw new ValidationError(`Unknown integration provider: ${providerId}`);
    }
    if (!adapter.supportedOperations.includes(op)) {
      throw new ValidationError(
        `Provider "${adapter.name}" does not support operation "${op}". ${adapter.unsupportedNotes}`
      );
    }
  }

  getWorkspaceSnapshot(uid: string): Phase8WorkspaceSnapshot {
    const state = this.getOrCreateState(uid);
    const apiKeys = Array.from(this.apiKeysById.values())
      .filter((k) => k.uid === uid)
      .map((k) => k.record)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      version: 1,
      syncPrefs: state.syncPrefs,
      domainStates: state.domainStates,
      conflicts: state.conflicts,
      connections: state.connections,
      clips: state.clips,
      apiKeys,
      webhooks: state.webhooks,
      webhookLogs: state.webhookLogs,
      backupSchedule: state.backupSchedule,
      retentionRules: state.retentionRules,
      reportConfig: state.reportConfig,
      reports: state.reports,
      automations: state.automations,
      automationLogs: state.automationLogs,
      extensions: state.extensions,
      updatedAt: state.updatedAt,
    };
  }

  // ============================================================================
  // 1 & 2. Cloud Sync, Selective Sync & Conflict Resolution
  // ============================================================================
  updateSelectiveSyncPreferences(
    uid: string,
    patch: Partial<SelectiveSyncPreferences>
  ): SelectiveSyncPreferences {
    const state = this.getOrCreateState(uid);
    const nextDomains = { ...state.syncPrefs.enabledDomains, ...(patch.enabledDomains || {}) };
    state.syncPrefs = {
      ...state.syncPrefs,
      ...patch,
      enabledDomains: nextDomains,
    };

    for (const domain of ALL_SYNC_DOMAINS) {
      const isEnabled = Boolean(nextDomains[domain]);
      state.domainStates[domain].enabled = isEnabled;
      if (!isEnabled) {
        state.domainStates[domain].status = 'disabled';
      } else if (state.domainStates[domain].status === 'disabled') {
        state.domainStates[domain].status = 'synced';
      }
    }
    state.updatedAt = new Date().toISOString();
    return state.syncPrefs;
  }

  syncDomains(
    uid: string,
    input: {
      domains: Array<{
        domain: SyncDomain;
        baseRevision: number;
        updatedAt: string;
        itemCount: number;
        summary: string;
        payload: Record<string, unknown>;
      }>;
      strategyOverride?: ConflictResolutionStrategy;
    }
  ): {
    syncedDomains: SyncDomain[];
    skippedDisabledDomains: SyncDomain[];
    conflictsCreated: SyncConflictItem[];
    mergedPayloads: Partial<Record<SyncDomain, Record<string, unknown>>>;
    domainStates: Record<SyncDomain, DomainSyncState>;
  } {
    const state = this.getOrCreateState(uid);
    const strategy = input.strategyOverride || state.syncPrefs.conflictStrategy;
    const syncedDomains: SyncDomain[] = [];
    const skippedDisabledDomains: SyncDomain[] = [];
    const conflictsCreated: SyncConflictItem[] = [];
    const mergedPayloads: Partial<Record<SyncDomain, Record<string, unknown>>> = {};

    for (const entry of input.domains) {
      if (!state.syncPrefs.enabledDomains[entry.domain]) {
        skippedDisabledDomains.push(entry.domain);
        state.domainStates[entry.domain].status = 'disabled';
        continue;
      }

      const currentMeta = state.domainStates[entry.domain];
      const remotePayload = state.domainPayloads[entry.domain] || {};
      const incomingChecksum = sha256Hex(JSON.stringify(entry.payload));
      const hasRemoteMovedAhead =
        Object.keys(remotePayload).length > 0 &&
        currentMeta.revision > entry.baseRevision &&
        currentMeta.checksum !== incomingChecksum;

      if (hasRemoteMovedAhead) {
        if (strategy === 'smart_merge') {
          const merged = smartMergeDomainPayloads(entry.payload, remotePayload);
          state.domainPayloads[entry.domain] = merged;
          currentMeta.revision += 1;
          currentMeta.checksum = sha256Hex(JSON.stringify(merged));
          currentMeta.updatedAt = new Date().toISOString();
          currentMeta.itemCount = entry.itemCount;
          currentMeta.status = 'synced';
          mergedPayloads[entry.domain] = merged;
          syncedDomains.push(entry.domain);
        } else if (strategy === 'keep_local') {
          state.domainPayloads[entry.domain] = entry.payload;
          currentMeta.revision += 1;
          currentMeta.checksum = incomingChecksum;
          currentMeta.updatedAt = new Date().toISOString();
          currentMeta.itemCount = entry.itemCount;
          currentMeta.status = 'synced';
          mergedPayloads[entry.domain] = entry.payload;
          syncedDomains.push(entry.domain);
        } else if (strategy === 'keep_remote') {
          currentMeta.status = 'synced';
          mergedPayloads[entry.domain] = remotePayload;
          syncedDomains.push(entry.domain);
        } else {
          // last_write_wins — compare timestamps; if close or ambiguous, record conflict item too
          const localTime = Date.parse(entry.updatedAt) || 0;
          const remoteTime = Date.parse(currentMeta.updatedAt) || 0;
          const conflict: SyncConflictItem = {
            id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            domain: entry.domain,
            detectedAt: new Date().toISOString(),
            localRevision: entry.baseRevision,
            remoteRevision: currentMeta.revision,
            localUpdatedAt: entry.updatedAt,
            remoteUpdatedAt: currentMeta.updatedAt,
            localSummary: entry.summary,
            remoteSummary: `Cloud rev ${currentMeta.revision} (${currentMeta.itemCount} items)`,
            localData: entry.payload,
            remoteData: remotePayload,
            resolved: localTime !== remoteTime,
            resolutionUsed: localTime !== remoteTime ? 'last_write_wins' : undefined,
          };

          if (localTime > remoteTime) {
            state.domainPayloads[entry.domain] = entry.payload;
            currentMeta.revision += 1;
            currentMeta.checksum = incomingChecksum;
            currentMeta.updatedAt = new Date().toISOString();
            currentMeta.itemCount = entry.itemCount;
            currentMeta.status = 'synced';
            mergedPayloads[entry.domain] = entry.payload;
            syncedDomains.push(entry.domain);
          } else {
            currentMeta.status = conflict.resolved ? 'synced' : 'conflict';
            mergedPayloads[entry.domain] = remotePayload;
          }
          state.conflicts.unshift(conflict);
          conflictsCreated.push(conflict);
          void this.dispatchWebhookEvent(uid, 'sync.conflict', {
            conflictId: conflict.id,
            domain: entry.domain,
          });
        }
      } else {
        state.domainPayloads[entry.domain] = entry.payload;
        currentMeta.revision += 1;
        currentMeta.checksum = incomingChecksum;
        currentMeta.updatedAt = new Date().toISOString();
        currentMeta.itemCount = entry.itemCount;
        currentMeta.status = 'synced';
        mergedPayloads[entry.domain] = entry.payload;
        syncedDomains.push(entry.domain);
      }
    }

    const now = new Date().toISOString();
    state.syncPrefs.lastFullSyncAt = now;
    state.updatedAt = now;
    eventBus.publish('CLOUD_SYNC_COMPLETED', {
      uid,
      syncedCount: syncedDomains.length,
      conflictCount: conflictsCreated.length,
    });

    return {
      syncedDomains,
      skippedDisabledDomains,
      conflictsCreated,
      mergedPayloads,
      domainStates: state.domainStates,
    };
  }

  /**
   * Simulates or records a true divergence conflict when an external device writes ahead of baseRevision.
   */
  recordRemoteConflictForResolution(
    uid: string,
    params: {
      domain: SyncDomain;
      localData: Record<string, unknown>;
      remoteData: Record<string, unknown>;
      localSummary: string;
      remoteSummary: string;
    }
  ): SyncConflictItem {
    const state = this.getOrCreateState(uid);
    const now = new Date().toISOString();
    const conflict: SyncConflictItem = {
      id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      domain: params.domain,
      detectedAt: now,
      localRevision: state.domainStates[params.domain].revision,
      remoteRevision: state.domainStates[params.domain].revision + 1,
      localUpdatedAt: now,
      remoteUpdatedAt: now,
      localSummary: params.localSummary,
      remoteSummary: params.remoteSummary,
      localData: params.localData,
      remoteData: params.remoteData,
      resolved: false,
    };
    state.domainPayloads[params.domain] = params.remoteData;
    state.domainStates[params.domain].revision += 1;
    state.domainStates[params.domain].status = 'conflict';
    state.conflicts.unshift(conflict);
    state.updatedAt = now;
    return conflict;
  }

  resolveSyncConflict(
    uid: string,
    conflictId: string,
    strategy: ConflictResolutionStrategy
  ): { conflict: SyncConflictItem; resolvedPayload: Record<string, unknown> } {
    const state = this.getOrCreateState(uid);
    const conflict = state.conflicts.find((c) => c.id === conflictId);
    if (!conflict) {
      throw new ValidationError('Sync conflict not found.');
    }

    let resolvedPayload: Record<string, unknown>;
    if (strategy === 'keep_local') {
      resolvedPayload = conflict.localData;
    } else if (strategy === 'keep_remote') {
      resolvedPayload = conflict.remoteData;
    } else if (strategy === 'smart_merge') {
      resolvedPayload = smartMergeDomainPayloads(conflict.localData, conflict.remoteData);
    } else {
      const localTs = Date.parse(conflict.localUpdatedAt) || 0;
      const remoteTs = Date.parse(conflict.remoteUpdatedAt) || 0;
      resolvedPayload = localTs >= remoteTs ? conflict.localData : conflict.remoteData;
    }

    state.domainPayloads[conflict.domain] = resolvedPayload;
    state.domainStates[conflict.domain].revision += 1;
    state.domainStates[conflict.domain].checksum = sha256Hex(JSON.stringify(resolvedPayload));
    state.domainStates[conflict.domain].status = 'synced';
    state.domainStates[conflict.domain].updatedAt = new Date().toISOString();
    conflict.resolved = true;
    conflict.resolutionUsed = strategy;
    state.updatedAt = new Date().toISOString();

    return { conflict, resolvedPayload };
  }

  // ============================================================================
  // 3 & 4. Data Portability Center & Import Mapping Wizard
  // ============================================================================
  buildPortableExport(
    uid: string,
    params: {
      format: PortabilityFormat;
      domains: SyncDomain[];
      bundleData: {
        profileStats?: Record<string, unknown>;
        history?: Array<Record<string, unknown>>;
        flashcards?: Array<Record<string, unknown>>;
        notes?: Array<Record<string, unknown>>;
        questions?: Array<Record<string, unknown>>;
      };
      applyExtensions?: boolean;
    }
  ): ExportPackageResult {
    const state = this.getOrCreateState(uid);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const includedDomains = params.domains.length > 0 ? params.domains : [...ALL_SYNC_DOMAINS];
    const history = params.bundleData.history || [];
    const flashcards = params.bundleData.flashcards || [];
    const notes = params.bundleData.notes || [];
    const questions = params.bundleData.questions || [];

    const recordCounts: Record<string, number> = {
      history: history.length,
      flashcards: flashcards.length,
      notes: notes.length,
      questions: questions.length,
    };

    let content = '';
    let filename = `quizme-export-${dateStamp}.json`;
    let mimeType = 'application/json';

    if (params.format === 'quizme_bundle_json') {
      content = JSON.stringify(
        {
          app: 'Quiz Me!',
          schemaVersion: 'phase8-v1',
          exportedAt: new Date().toISOString(),
          includedDomains,
          data: params.bundleData,
        },
        null,
        2
      );
      filename = `quizme-portable-bundle-${dateStamp}.json`;
      mimeType = 'application/json';
    } else if (params.format === 'csv_history') {
      const headers = ['id', 'quizTitle', 'date', 'score', 'total', 'percentage', 'difficulty', 'xpEarned'];
      const rows = history.map((h) => headers.map((col) => sanitizeCsvCell(h[col])).join(','));
      content = [headers.join(','), ...rows].join('\n');
      filename = `quizme-history-${dateStamp}.csv`;
      mimeType = 'text/csv;charset=utf-8';
    } else if (params.format === 'markdown_archive') {
      const noteSections = notes.map(
        (n) =>
          `## ${String(n.title || 'Untitled Note')}\n` +
          `Subject: ${String(n.subject || 'General')} · Updated: ${String(n.updatedAt || dateStamp)}\n\n` +
          `${String(n.contentMarkdown || n.content || '')}\n`
      );
      content = `# Quiz-Me! Study Archive (${dateStamp})\n\n${noteSections.join('\n---\n\n')}`;
      filename = `quizme-notes-archive-${dateStamp}.md`;
      mimeType = 'text/markdown;charset=utf-8';
    } else if (params.format === 'anki_tsv') {
      const rows = flashcards.map((c) => {
        const front = String(c.front || c.question || '').replace(/[\t\r\n]+/g, ' ').trim();
        const back = String(c.back || c.answer || '').replace(/[\t\r\n]+/g, ' ').trim();
        const tags = Array.isArray(c.tags) ? c.tags.join(' ') : String(c.tag || 'quizme');
        return `${front}\t${back}\t${tags}`;
      });
      content = rows.join('\n');
      filename = `quizme-anki-deck-${dateStamp}.tsv`;
      mimeType = 'text/tab-separated-values;charset=utf-8';
    } else if (params.format === 'qti_xml') {
      const itemsXml = questions
        .map((q, idx) => {
          const ident = escapeXml(q.id || `q_${idx + 1}`);
          const prompt = escapeXml(q.question || q.prompt || 'Question');
          const answer = escapeXml(q.correctAnswer || q.answer || '');
          const options = Array.isArray(q.options) ? q.options : [];
          const choicesXml = options
            .map(
              (opt, oIdx) =>
                `<simpleChoice identifier="choice_${oIdx}">${escapeXml(opt)}</simpleChoice>`
            )
            .join('');
          return (
            `  <assessmentItem identifier="${ident}" title="Item ${idx + 1}" adaptive="false" timeDependent="false">\n` +
            `    <responseDeclaration identifier="RESPONSE" cardinality="single" baseType="identifier">\n` +
            `      <correctResponse><value>${answer}</value></correctResponse>\n` +
            `    </responseDeclaration>\n` +
            `    <itemBody>\n` +
            `      <p>${prompt}</p>\n` +
            (choicesXml ? `      <choiceInteraction responseIdentifier="RESPONSE" maxChoices="1">${choicesXml}</choiceInteraction>\n` : '') +
            `    </itemBody>\n` +
            `  </assessmentItem>`
          );
        })
        .join('\n');
      content =
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<assessmentTest xmlns="http://www.imsglobal.org/xsd/imsqti_v2p1" identifier="quizme_export_${dateStamp}" title="Quiz-Me Export">\n` +
        `${itemsXml}\n` +
        `</assessmentTest>`;
      filename = `quizme-qti-items-${dateStamp}.xml`;
      mimeType = 'application/xml;charset=utf-8';
    }

    if (params.applyExtensions) {
      for (const ext of state.extensions) {
        if (
          ext.enabled &&
          ext.manifest.hooks.includes('onTransformExport') &&
          ext.manifest.permissions.includes('transform:export')
        ) {
          const transformed = this.runExportExtensionTransform(ext, params.format, content);
          content = transformed;
          ext.executionCount += 1;
          ext.lastExecutedAt = new Date().toISOString();
        }
      }
    }

    return {
      format: params.format,
      filename,
      mimeType,
      content,
      byteSize: Buffer.byteLength(content, 'utf8'),
      includedDomains,
      recordCounts,
      checksum: sha256Hex(content),
      exportedAt: new Date().toISOString(),
    };
  }

  private parseImportSourceRecords(
    rawInput: string,
    inputFormat: 'auto' | 'csv' | 'tsv' | 'json'
  ): { columns: string[]; rawRows: Array<Record<string, unknown>> } {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      throw new ValidationError('Import content is empty.');
    }
    if (trimmed.length > 1_500_000) {
      throw new ValidationError('Import payload exceeds 1.5 MB safety limit.');
    }

    const resolvedFormat =
      inputFormat === 'auto'
        ? trimmed.startsWith('{') || trimmed.startsWith('[')
          ? 'json'
          : trimmed.includes('\t') && !trimmed.includes(',')
          ? 'tsv'
          : 'csv'
        : inputFormat;

    if (resolvedFormat === 'json') {
      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        throw new ValidationError('Malformed JSON import file.');
      }
      const rows = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).items)
        ? ((parsed as Record<string, unknown>).items as unknown[])
        : null;
      if (!rows) {
        throw new ValidationError('JSON import must be an array of records or an object with an "items" array.');
      }
      const objectRows = rows
        .slice(0, 2000)
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object' && !Array.isArray(r)));
      const cols = Array.from(new Set(objectRows.flatMap((r) => Object.keys(r))));
      return { columns: cols, rawRows: objectRows };
    }

    if (resolvedFormat === 'tsv') {
      const lines = trimmed
        .replace(/\r\n/g, '\n')
        .split('\n')
        .filter((l) => l.trim().length > 0)
        .slice(0, 2001);
      if (lines.length === 0) return { columns: [], rawRows: [] };
      const firstCells = lines[0].split('\t').map((c) => c.trim());
      const looksLikeHeader = firstCells.some((c) =>
        /^(front|back|question|answer|prompt|title|content|tags?)$/i.test(c)
      );
      const headers = looksLikeHeader
        ? firstCells
        : firstCells.map((_, idx) => (idx === 0 ? 'col_1' : idx === 1 ? 'col_2' : `col_${idx + 1}`));
      const dataLines = looksLikeHeader ? lines.slice(1) : lines;
      const rawRows = dataLines.map((line) => {
        const vals = line.split('\t');
        const obj: Record<string, unknown> = {};
        headers.forEach((h, idx) => {
          obj[h] = (vals[idx] ?? '').trim();
        });
        return obj;
      });
      return { columns: headers, rawRows };
    }

    // CSV
    const parsedRows = parseCsvRows(trimmed).slice(0, 2001);
    if (parsedRows.length < 2) {
      throw new ValidationError('CSV import must contain a header row and at least one data row.');
    }
    const headers = parsedRows[0].map((h) => h.trim()).filter(Boolean);
    const rawRows = parsedRows.slice(1).map((cells) => {
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = cells[idx] ?? '';
      });
      return obj;
    });
    return { columns: headers, rawRows };
  }

  private mapAndValidateImportRows(params: {
    entity: ImportTargetEntity;
    rawInput: string;
    inputFormat?: 'auto' | 'csv' | 'tsv' | 'json';
    mappings: ImportMappingRule[];
  }): {
    summary: ImportPreviewSummary;
    validRecords: Array<Record<string, unknown>>;
    rejectedReasons: Array<{ rowNumber: number; reason: string }>;
  } {
    const { columns, rawRows } = this.parseImportSourceRecords(
      params.rawInput,
      params.inputFormat || 'auto'
    );
    const warnings: string[] = [];
    const rejectedReasons: Array<{ rowNumber: number; reason: string }> = [];
    const validRecords: Array<Record<string, unknown>> = [];
    const dedupeKeys = new Set<string>();
    let duplicateRows = 0;

    rawRows.forEach((row, index) => {
      const rowNum = index + 1;
      const mapped: Record<string, unknown> = {};
      for (const rule of params.mappings) {
        if (!rule.sourceColumn || !rule.targetField) continue;
        const rawVal = row[rule.sourceColumn];
        mapped[rule.targetField] =
          typeof rawVal === 'string' ? stripDangerousHtml(rawVal) : rawVal;
      }

      // If no mappings supplied, copy clean keys directly
      if (params.mappings.length === 0) {
        for (const [k, v] of Object.entries(row)) {
          mapped[k] = typeof v === 'string' ? stripDangerousHtml(v) : v;
        }
      }

      let errorReason: string | null = null;
      let dedupeKey = '';

      if (params.entity === 'flashcards') {
        const front = String(mapped.front || '').trim();
        const back = String(mapped.back || '').trim();
        if (!front || !back) {
          errorReason = 'Flashcard requires non-empty "front" and "back" fields.';
        } else {
          mapped.front = front.slice(0, 600);
          mapped.back = back.slice(0, 1200);
          mapped.tag = String(mapped.tag || 'Imported').slice(0, 60);
          dedupeKey = `${front.toLowerCase()}::${back.toLowerCase()}`;
        }
      } else if (params.entity === 'quiz_questions') {
        const question = String(mapped.question || '').trim();
        const answer = String(mapped.answer || '').trim();
        if (!question || !answer) {
          errorReason = 'Question requires non-empty "question" and "answer" fields.';
        } else {
          mapped.question = question.slice(0, 1000);
          mapped.answer = answer.slice(0, 400);
          mapped.topic = String(mapped.topic || 'General').slice(0, 80);
          dedupeKey = question.toLowerCase();
        }
      } else if (params.entity === 'study_notes') {
        const title = String(mapped.title || '').trim();
        const content = String(mapped.content || '').trim();
        if (!title || !content) {
          errorReason = 'Study note requires non-empty "title" and "content" fields.';
        } else {
          mapped.title = title.slice(0, 200);
          mapped.content = content.slice(0, 30000);
          mapped.subject = String(mapped.subject || 'General').slice(0, 80);
          dedupeKey = `${title.toLowerCase()}::${content.slice(0, 80).toLowerCase()}`;
        }
      } else if (params.entity === 'quiz_history') {
        const quizTitle = String(mapped.quizTitle || '').trim();
        const score = Number(mapped.score);
        const total = Number(mapped.total);
        if (!quizTitle || !Number.isFinite(score) || !Number.isFinite(total) || total < 1 || score < 0) {
          errorReason = 'History record requires valid "quizTitle", numeric "score" >= 0, and "total" >= 1.';
        } else {
          const clampedScore = Math.min(score, total);
          mapped.quizTitle = quizTitle.slice(0, 240);
          mapped.score = clampedScore;
          mapped.total = total;
          mapped.percentage = Math.round((clampedScore / total) * 100);
          dedupeKey = `${quizTitle.toLowerCase()}::${clampedScore}::${total}::${String(mapped.date || rowNum)}`;
        }
      }

      if (errorReason) {
        rejectedReasons.push({ rowNumber: rowNum, reason: errorReason });
        return;
      }

      if (dedupeKeys.has(dedupeKey)) {
        duplicateRows += 1;
        rejectedReasons.push({ rowNumber: rowNum, reason: 'Duplicate entry skipped.' });
        return;
      }
      dedupeKeys.add(dedupeKey);
      mapped.id = `imp_${params.entity}_${Date.now()}_${rowNum}`;
      validRecords.push(mapped);
    });

    if (rejectedReasons.length > 0) {
      warnings.push(`${rejectedReasons.length} row(s) skipped due to missing required fields or duplicates.`);
    }

    return {
      summary: {
        entity: params.entity,
        totalRows: rawRows.length,
        validRows: validRecords.length,
        skippedRows: rejectedReasons.length,
        duplicateRows,
        warnings,
        detectedColumns: columns,
        sampleMappedRows: validRecords.slice(0, 5),
      },
      validRecords,
      rejectedReasons,
    };
  }

  previewMappedImport(params: {
    entity: ImportTargetEntity;
    rawInput: string;
    inputFormat?: 'auto' | 'csv' | 'tsv' | 'json';
    mappings: ImportMappingRule[];
  }): ImportPreviewSummary {
    return this.mapAndValidateImportRows(params).summary;
  }

  executeMappedImport(
    uid: string,
    params: {
      entity: ImportTargetEntity;
      rawInput: string;
      inputFormat?: 'auto' | 'csv' | 'tsv' | 'json';
      mappings: ImportMappingRule[];
    }
  ): { execution: ImportExecutionSummary; records: Array<Record<string, unknown>> } {
    const { summary, validRecords, rejectedReasons } = this.mapAndValidateImportRows(params);
    const now = new Date().toISOString();
    const execution: ImportExecutionSummary = {
      ...summary,
      importedAt: now,
      importedIds: validRecords.map((r) => String(r.id)),
      rejectedReasons,
    };

    securityAudit.log({
      actorId: uid,
      action: 'DATA_IMPORT_EXECUTED',
      targetType: params.entity,
      severity: 'info',
      details: { validRows: execution.validRows, skippedRows: execution.skippedRows },
    });

    return { execution, records: validRecords };
  }

  // ============================================================================
  // 5 & 6. External Integration Connections, Revocation & Universal ICS Calendar
  // ============================================================================
  connectIntegration(
    uid: string,
    params: {
      providerId: IntegrationProviderId;
      accountLabel: string;
      grantedScopes: string[];
      endpointUrl?: string;
    }
  ): ConnectedIntegrationAccount {
    const adapter = this.getAdapter(params.providerId);
    if (!adapter) {
      throw new ValidationError(`Unsupported integration provider: ${params.providerId}`);
    }
    if (params.providerId === 'webdav_storage' && params.endpointUrl) {
      if (!isSafeExternalHttpUrl(params.endpointUrl)) {
        throw new ValidationError(
          'WebDAV endpoint must be a public HTTP/HTTPS URL (private or loopback addresses are blocked).'
        );
      }
    }

    const state = this.getOrCreateState(uid);
    const now = new Date().toISOString();
    const sanitizedScopes = params.grantedScopes
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .slice(0, 25);

    const existing = state.connections.find(
      (c) => c.providerId === params.providerId && c.status === 'connected'
    );
    if (existing) {
      existing.accountLabel = params.accountLabel.trim().slice(0, 120) || adapter.name;
      existing.grantedScopes = sanitizedScopes;
      existing.lastSyncedAt = now;
      state.updatedAt = now;
      return existing;
    }

    const account: ConnectedIntegrationAccount = {
      id: `conn_${params.providerId}_${Date.now()}`,
      providerId: params.providerId,
      providerName: adapter.name,
      accountLabel: params.accountLabel.trim().slice(0, 120) || adapter.name,
      grantedScopes: sanitizedScopes,
      supportedOperations: adapter.supportedOperations,
      status: 'connected',
      connectedAt: now,
      lastSyncedAt: null,
    };
    state.connections.unshift(account);
    state.updatedAt = now;
    securityAudit.log({
      actorId: uid,
      action: 'INTEGRATION_CONNECTED',
      targetType: params.providerId,
      targetId: account.id,
      severity: 'info',
      details: { scopesCount: sanitizedScopes.length },
    });
    return account;
  }

  revokeIntegration(uid: string, connectionId: string): ConnectedIntegrationAccount {
    const state = this.getOrCreateState(uid);
    const conn = state.connections.find((c) => c.id === connectionId);
    if (!conn) {
      throw new ValidationError('Connected integration not found.');
    }
    this.assertAdapterSupports(conn.providerId, 'token_revocation');
    const now = new Date().toISOString();
    conn.status = 'revoked';
    conn.grantedScopes = [];
    conn.revokedAt = now;
    state.updatedAt = now;
    securityAudit.log({
      actorId: uid,
      action: 'INTEGRATION_REVOKED',
      targetType: conn.providerId,
      targetId: conn.id,
      severity: 'warn',
    });
    return conn;
  }

  generateStudyScheduleIcs(
    events: Array<{
      id?: string;
      title: string;
      description?: string;
      startIso: string;
      durationMinutes?: number;
    }>
  ): string {
    const formatIcsUtc = (iso: string) => {
      const d = new Date(iso);
      const safe = Number.isNaN(d.getTime()) ? new Date() : d;
      return safe.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    };
    const escapeIcsText = (s: string) =>
      String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');

    const nowStamp = formatIcsUtc(new Date().toISOString());
    const vevents = events.slice(0, 50).map((ev, idx) => {
      const startDate = new Date(ev.startIso);
      const validStart = Number.isNaN(startDate.getTime()) ? new Date() : startDate;
      const mins = Math.max(5, Math.min(480, ev.durationMinutes || 30));
      const endDate = new Date(validStart.getTime() + mins * 60_000);
      return [
        'BEGIN:VEVENT',
        `UID:${escapeIcsText(ev.id || `quizme_ev_${Date.now()}_${idx}`)}@quizme.app`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${formatIcsUtc(validStart.toISOString())}`,
        `DTEND:${formatIcsUtc(endDate.toISOString())}`,
        `SUMMARY:${escapeIcsText(ev.title)}`,
        `DESCRIPTION:${escapeIcsText(ev.description || 'Quiz-Me! Scheduled Study Session')}`,
        'END:VEVENT',
      ].join('\r\n');
    });

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//QuizMe//Phase8 Study Scheduler//EN',
      'CALSCALE:GREGORIAN',
      ...vevents,
      'END:VCALENDAR',
    ].join('\r\n');
  }

  // ============================================================================
  // 7. Browser Clipper
  // ============================================================================
  async processBrowserClip(
    uid: string,
    payload: {
      title: string;
      sourceUrl: string;
      rawContent: string;
      tags?: string[];
    }
  ): Promise<{ clip: SavedWebClip; pluginInsights: string[] }> {
    if (!isSafeExternalHttpUrl(payload.sourceUrl)) {
      throw new ValidationError(
        'Clipped source URL must be a valid public HTTP/HTTPS address.'
      );
    }
    const state = this.getOrCreateState(uid);
    const cleanContent = stripDangerousHtml(payload.rawContent).slice(0, 25_000);
    if (!cleanContent) {
      throw new ValidationError('Clipped article content cannot be empty after sanitization.');
    }

    const words = cleanContent.split(/\s+/).filter(Boolean);
    const clip: SavedWebClip = {
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: stripDangerousHtml(payload.title).slice(0, 200) || 'Web Study Clip',
      sourceUrl: payload.sourceUrl.trim(),
      excerpt: cleanContent.slice(0, 240) + (cleanContent.length > 240 ? '…' : ''),
      cleanContent,
      tags: (payload.tags || []).map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 10),
      wordCount: words.length,
      readingMinutes: Math.max(1, Math.ceil(words.length / 200)),
      clippedAt: new Date().toISOString(),
      importedToWorkspace: false,
    };

    state.clips.unshift(clip);
    state.clips = state.clips.slice(0, 100);
    state.updatedAt = new Date().toISOString();

    const pluginInsights: string[] = [];
    for (const ext of state.extensions) {
      if (
        ext.enabled &&
        ext.manifest.hooks.includes('onClipIngest') &&
        ext.manifest.permissions.includes('read:clips')
      ) {
        const res = this.executeSandboxedPluginHook(uid, ext.manifest.id, 'onClipIngest', {
          title: clip.title,
          sourceUrl: clip.sourceUrl,
          cleanContent: clip.cleanContent,
        });
        if (res.tip) pluginInsights.push(res.tip);
      }
    }

    await this.evaluateAutomationRules(uid, 'clip.saved', {
      title: clip.title,
      tag: clip.tags.join(','),
    });
    await this.dispatchWebhookEvent(uid, 'clip.saved', {
      clipId: clip.id,
      title: clip.title,
      sourceUrl: clip.sourceUrl,
      wordCount: clip.wordCount,
    });

    return { clip, pluginInsights };
  }

  markClipImported(uid: string, clipId: string): SavedWebClip {
    const state = this.getOrCreateState(uid);
    const clip = state.clips.find((c) => c.id === clipId);
    if (!clip) {
      throw new ValidationError('Web clip not found.');
    }
    clip.importedToWorkspace = true;
    state.updatedAt = new Date().toISOString();
    return clip;
  }

  // ============================================================================
  // 8. Public Learning API Keys & Authorization
  // ============================================================================
  createApiKey(
    uid: string,
    params: {
      name: string;
      scopes: LearningApiScope[];
      rateLimitPerMinute?: number;
      expiresInDays?: number | null;
    }
  ): { apiKeyRecord: LearningApiKeyRecord; plaintextKey: string } {
    const prefixSecret = crypto.randomBytes(4).toString('hex');
    const bodySecret = crypto.randomBytes(20).toString('hex');
    const plaintextKey = `qm_live_${prefixSecret}_${bodySecret}`;
    const keyHash = sha256Hex(plaintextKey);
    const now = new Date().toISOString();
    const expiresAt =
      params.expiresInDays && params.expiresInDays > 0
        ? new Date(Date.now() + params.expiresInDays * 86_400_000).toISOString()
        : null;

    const record: LearningApiKeyRecord = {
      id: `key_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: params.name.trim().slice(0, 80) || 'Learning API Token',
      keyPrefix: `qm_live_${prefixSecret}_…`,
      scopes: Array.from(new Set(params.scopes)).slice(0, 10),
      rateLimitPerMinute: Math.max(5, Math.min(600, params.rateLimitPerMinute || 60)),
      createdAt: now,
      expiresAt,
      lastUsedAt: null,
      requestCount: 0,
      revoked: false,
    };

    const entry: InternalApiKeyEntry = {
      uid,
      keyHash,
      record,
      rateTimestamps: [],
    };
    this.apiKeysById.set(record.id, entry);
    this.apiKeysByHash.set(keyHash, entry);

    securityAudit.log({
      actorId: uid,
      action: 'LEARNING_API_KEY_CREATED',
      targetType: 'api_key',
      targetId: record.id,
      severity: 'info',
      details: { scopes: record.scopes },
    });

    return { apiKeyRecord: record, plaintextKey };
  }

  authenticateApiKey(
    rawKey: string,
    requiredScope: LearningApiScope
  ):
    | { ok: true; uid: string; record: LearningApiKeyRecord; remaining: number; limit: number }
    | { ok: false; status: 401 | 403 | 429; error: string } {
    const trimmed = String(rawKey || '').trim();
    if (!trimmed.startsWith('qm_live_')) {
      return { ok: false, status: 401, error: 'Missing or malformed Learning API key.' };
    }
    const candidateHash = sha256Hex(trimmed);
    const entry = this.apiKeysByHash.get(candidateHash);
    if (!entry) {
      return { ok: false, status: 401, error: 'Invalid Learning API key.' };
    }
    if (entry.record.revoked) {
      return { ok: false, status: 401, error: 'This Learning API key has been revoked.' };
    }
    if (entry.record.expiresAt && Date.parse(entry.record.expiresAt) < Date.now()) {
      return { ok: false, status: 401, error: 'This Learning API key has expired.' };
    }
    if (!entry.record.scopes.includes(requiredScope)) {
      return {
        ok: false,
        status: 403,
        error: `Insufficient API key scope. Required scope: ${requiredScope}.`,
      };
    }

    const nowMs = Date.now();
    entry.rateTimestamps = entry.rateTimestamps.filter((t) => nowMs - t < 60_000);
    if (entry.rateTimestamps.length >= entry.record.rateLimitPerMinute) {
      return {
        ok: false,
        status: 429,
        error: `API key rate limit (${entry.record.rateLimitPerMinute}/min) exceeded.`,
      };
    }
    entry.rateTimestamps.push(nowMs);
    entry.record.lastUsedAt = new Date().toISOString();
    entry.record.requestCount += 1;

    return {
      ok: true,
      uid: entry.uid,
      record: entry.record,
      remaining: Math.max(0, entry.record.rateLimitPerMinute - entry.rateTimestamps.length),
      limit: entry.record.rateLimitPerMinute,
    };
  }

  revokeApiKey(uid: string, keyId: string): LearningApiKeyRecord {
    const entry = this.apiKeysById.get(keyId);
    if (!entry || entry.uid !== uid) {
      throw new ValidationError('API key not found.');
    }
    entry.record.revoked = true;
    entry.record.revokedAt = new Date().toISOString();
    securityAudit.log({
      actorId: uid,
      action: 'LEARNING_API_KEY_REVOKED',
      targetType: 'api_key',
      targetId: keyId,
      severity: 'warn',
    });
    return entry.record;
  }

  getPublicLearningApiDocs() {
    return {
      openapi: '3.1.0',
      title: 'Quiz-Me! Learning Ecosystem API',
      version: '1.0.0',
      authHeader: 'X-API-Key: qm_live_<prefix>_<secret> (or Authorization: Bearer qm_live_...)',
      rateLimiting:
        'Sliding-window per-key limits (default 60 req/min). Emits X-RateLimit-Limit and X-RateLimit-Remaining headers.',
      endpoints: [
        {
          method: 'GET',
          path: '/api/v1/public/learning/summary',
          scope: 'read:analytics',
          description: 'Returns study sync status, clips count, reports summary, and retention rules.',
        },
        {
          method: 'GET',
          path: '/api/v1/public/learning/clips',
          scope: 'read:notes',
          description: 'Lists sanitized web clips saved via the Browser Clipper or API.',
        },
        {
          method: 'POST',
          path: '/api/v1/public/learning/clips',
          scope: 'write:clips',
          description: 'Ingests a clean web clip directly from an external browser extension or script.',
        },
        {
          method: 'GET',
          path: '/api/v1/public/learning/reports',
          scope: 'read:history',
          description: 'Retrieves generated scheduled learning progress reports.',
        },
      ],
    };
  }

  // ============================================================================
  // 9. Webhook System with SSRF Validation, HMAC Signing & Retries
  // ============================================================================
  createWebhookSubscription(
    uid: string,
    params: {
      name: string;
      targetUrl: string;
      events: WebhookEventType[];
      maxRetries?: number;
    }
  ): { subscription: WebhookSubscription; signingSecret: string } {
    if (!isSafeExternalHttpUrl(params.targetUrl)) {
      throw new ValidationError(
        'Webhook target URL must be a valid public HTTP/HTTPS URL (localhost, loopback, and private network addresses are blocked).'
      );
    }

    const state = this.getOrCreateState(uid);
    const signingSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const sub: WebhookSubscription = {
      id: `wh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: params.name.trim().slice(0, 80) || 'Learning Webhook',
      targetUrl: params.targetUrl.trim(),
      events: Array.from(new Set(params.events)).slice(0, 10),
      secretPreview: `${signingSecret.slice(0, 12)}…`,
      active: true,
      maxRetries: Math.max(1, Math.min(5, params.maxRetries || 3)),
      createdAt: new Date().toISOString(),
      lastDeliveryAt: null,
      consecutiveFailures: 0,
    };

    state.webhooks.unshift(sub);
    this.webhookSecrets.set(sub.id, { uid, secret: signingSecret, subscription: sub });
    state.updatedAt = new Date().toISOString();

    securityAudit.log({
      actorId: uid,
      action: 'WEBHOOK_CREATED',
      targetType: 'webhook',
      targetId: sub.id,
      severity: 'info',
      details: { events: sub.events },
    });

    return { subscription: sub, signingSecret };
  }

  revokeWebhookSubscription(uid: string, webhookId: string): WebhookSubscription {
    const state = this.getOrCreateState(uid);
    const sub = state.webhooks.find((w) => w.id === webhookId);
    if (!sub) {
      throw new ValidationError('Webhook subscription not found.');
    }
    sub.active = false;
    state.updatedAt = new Date().toISOString();
    return sub;
  }

  async dispatchWebhookEvent(
    uid: string,
    event: WebhookEventType,
    payload: Record<string, unknown>,
    options?: {
      transport?: WebhookHttpTransport;
      retryDelaysMs?: number[];
      subscriptionIdFilter?: string;
    }
  ): Promise<WebhookDeliveryLog[]> {
    const state = this.getOrCreateState(uid);
    const transport = options?.transport || defaultWebhookTransport();
    const retryDelaysMs = options?.retryDelaysMs || [0, 50, 150];
    const matchingSubs = state.webhooks.filter(
      (w) =>
        w.active &&
        w.events.includes(event) &&
        (!options?.subscriptionIdFilter || w.id === options.subscriptionIdFilter)
    );

    const logs: WebhookDeliveryLog[] = [];
    for (const sub of matchingSubs) {
      const secretEntry = this.webhookSecrets.get(sub.id);
      const secret = secretEntry?.secret || 'whsec_fallback';
      const bodyStr = JSON.stringify({
        event,
        timestamp: new Date().toISOString(),
        data: payload,
      });
      const sig = `sha256=${crypto.createHmac('sha256', secret).update(bodyStr).digest('hex')}`;

      let delivered = false;
      const maxAttempts = sub.maxRetries;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (attempt > 1) {
          const delay = retryDelaysMs[Math.min(attempt - 1, retryDelaysMs.length - 1)] || 0;
          if (delay > 0) await new Promise((r) => setTimeout(r, delay));
        }

        let httpStatus: number | undefined;
        let errorMessage: string | undefined;
        try {
          const resp = await transport(sub.targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-QuizMe-Event': event,
              'X-QuizMe-Signature': sig,
              'X-QuizMe-Delivery-Attempt': String(attempt),
            },
            body: bodyStr,
          });
          httpStatus = resp.status;
          if (resp.ok) {
            delivered = true;
            sub.lastDeliveryAt = new Date().toISOString();
            sub.consecutiveFailures = 0;
            const okLog: WebhookDeliveryLog = {
              id: `whlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              subscriptionId: sub.id,
              event,
              targetUrl: sub.targetUrl,
              attempt,
              maxAttempts,
              status: 'delivered',
              httpStatus,
              signatureHeader: sig,
              deliveredAt: new Date().toISOString(),
            };
            state.webhookLogs.unshift(okLog);
            logs.push(okLog);
            break;
          }
          errorMessage = `HTTP ${resp.status}${resp.statusText ? ` ${resp.statusText}` : ''}`;
        } catch (err) {
          errorMessage = err instanceof Error ? err.message : 'Network error';
        }

        const isLast = attempt === maxAttempts;
        if (isLast) {
          sub.consecutiveFailures += 1;
        }
        const failLog: WebhookDeliveryLog = {
          id: `whlog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          subscriptionId: sub.id,
          event,
          targetUrl: sub.targetUrl,
          attempt,
          maxAttempts,
          status: isLast ? 'dead_letter' : 'retrying',
          httpStatus,
          signatureHeader: sig,
          errorMessage,
          nextRetryAt: isLast ? undefined : new Date(Date.now() + attempt * 5000).toISOString(),
          deliveredAt: new Date().toISOString(),
        };
        state.webhookLogs.unshift(failLog);
        logs.push(failLog);

        if (delivered) break;
      }
    }

    state.webhookLogs = state.webhookLogs.slice(0, 150);
    state.updatedAt = new Date().toISOString();
    return logs;
  }

  // ============================================================================
  // 10 & 11. Backup Scheduler & Data Retention Policies
  // ============================================================================
  updateBackupSchedule(uid: string, patch: Partial<BackupScheduleConfig>): BackupScheduleConfig {
    const state = this.getOrCreateState(uid);
    state.backupSchedule = { ...state.backupSchedule, ...patch };
    state.updatedAt = new Date().toISOString();
    return state.backupSchedule;
  }

  runScheduledBackup(
    uid: string,
    payloadData: Record<string, unknown>
  ) {
    const state = this.getOrCreateState(uid);
    const snapshotPayload = {
      uid,
      domains: [...state.backupSchedule.includedDomains],
      capturedAt: new Date().toISOString(),
      workspaceSnapshot: JSON.parse(JSON.stringify(this.getWorkspaceSnapshot(uid))),
      clientData: payloadData,
    };
    const backup = dbReliability.createBackup(
      snapshotPayload,
      uid,
      state.backupSchedule.encryptSnapshots
    );
    const now = new Date().toISOString();
    state.backupSchedule.lastRunAt = now;
    const days = state.backupSchedule.cadence === 'daily' ? 1 : 7;
    state.backupSchedule.nextRunAt = new Date(Date.now() + days * 86_400_000).toISOString();
    state.updatedAt = now;
    void this.dispatchWebhookEvent(uid, 'backup.created', {
      backupId: backup.id,
      checksum: backup.checksum,
      encrypted: backup.encrypted,
    });
    return backup;
  }

  restoreScheduledBackup(uid: string, backupIdOrObj: string | Parameters<typeof dbReliability.restoreBackup>[0]) {
    const target =
      typeof backupIdOrObj === 'string'
        ? dbReliability.decryptStoredBackup(backupIdOrObj)
        : backupIdOrObj;
    if (!target) {
      throw new ValidationError('Backup snapshot not found.');
    }
    return dbReliability.restoreBackup(target, uid);
  }

  updateRetentionRule(
    uid: string,
    domain: DataRetentionDomainRule['domain'],
    patch: { retentionDays?: number; autoPrune?: boolean }
  ): DataRetentionDomainRule[] {
    const state = this.getOrCreateState(uid);
    const rule = state.retentionRules.find((r) => r.domain === domain);
    if (!rule) {
      throw new ValidationError(`Unknown retention domain: ${domain}`);
    }
    if (patch.retentionDays !== undefined) {
      rule.retentionDays = Math.max(1, Math.min(3650, Math.round(patch.retentionDays)));
    }
    if (patch.autoPrune !== undefined) {
      rule.autoPrune = Boolean(patch.autoPrune);
    }
    state.updatedAt = new Date().toISOString();
    return state.retentionRules;
  }

  applyRetentionPolicies(
    uid: string,
    options?: { dryRun?: boolean; nowMs?: number }
  ): {
    dryRun: boolean;
    results: Array<{ domain: string; eligibleCount: number; purgedCount: number }>;
    totalPurged: number;
  } {
    const state = this.getOrCreateState(uid);
    const nowMs = options?.nowMs ?? Date.now();
    const dryRun = Boolean(options?.dryRun);
    const results: Array<{ domain: string; eligibleCount: number; purgedCount: number }> = [];
    let totalPurged = 0;

    for (const rule of state.retentionRules) {
      if (!rule.autoPrune) {
        results.push({ domain: rule.domain, eligibleCount: 0, purgedCount: 0 });
        continue;
      }
      const cutoffMs = nowMs - rule.retentionDays * 86_400_000;
      let eligible = 0;
      let purged = 0;

      if (rule.domain === 'webhook_logs') {
        eligible = state.webhookLogs.filter((l) => Date.parse(l.deliveredAt) < cutoffMs).length;
        if (!dryRun && eligible > 0) {
          state.webhookLogs = state.webhookLogs.filter((l) => Date.parse(l.deliveredAt) >= cutoffMs);
          purged = eligible;
        }
      } else if (rule.domain === 'temp_clips') {
        eligible = state.clips.filter(
          (c) => !c.importedToWorkspace && Date.parse(c.clippedAt) < cutoffMs
        ).length;
        if (!dryRun && eligible > 0) {
          state.clips = state.clips.filter(
            (c) => c.importedToWorkspace || Date.parse(c.clippedAt) >= cutoffMs
          );
          purged = eligible;
        }
      } else if (rule.domain === 'study_reports') {
        eligible = state.reports.filter((r) => Date.parse(r.generatedAt) < cutoffMs).length;
        if (!dryRun && eligible > 0) {
          state.reports = state.reports.filter((r) => Date.parse(r.generatedAt) >= cutoffMs);
          purged = eligible;
        }
      }

      if (!dryRun && purged > 0) {
        rule.lastPurgedAt = new Date(nowMs).toISOString();
        rule.lastPurgedCount += purged;
      }
      totalPurged += purged;
      results.push({ domain: rule.domain, eligibleCount: eligible, purgedCount: purged });
    }

    if (!dryRun && totalPurged > 0) {
      void this.dispatchWebhookEvent(uid, 'retention.purged', { totalPurged, results });
    }
    return { dryRun, results, totalPurged };
  }

  // ============================================================================
  // 12. Scheduled Learning Reports
  // ============================================================================
  updateReportConfig(uid: string, patch: Partial<ScheduledReportConfig>): ScheduledReportConfig {
    const state = this.getOrCreateState(uid);
    state.reportConfig = { ...state.reportConfig, ...patch };
    state.updatedAt = new Date().toISOString();
    return state.reportConfig;
  }

  generateLearningReport(
    uid: string,
    summary: {
      quizzesCompleted: number;
      averageAccuracyPct: number;
      totalXp: number;
      streakDays: number;
      focusTopics: string[];
    },
    formatOverride?: 'markdown' | 'json' | 'csv'
  ): GeneratedLearningReport {
    const state = this.getOrCreateState(uid);
    const fmt = formatOverride || state.reportConfig.format;
    const now = new Date().toISOString();
    const periodLabel = `${state.reportConfig.frequency.toUpperCase()} · ${now.slice(0, 10)}`;

    let content = '';
    if (fmt === 'json') {
      content = JSON.stringify({ periodLabel, generatedAt: now, summary }, null, 2);
    } else if (fmt === 'csv') {
      content =
        'period,quizzesCompleted,averageAccuracyPct,totalXp,streakDays,focusTopics\n' +
        [
          sanitizeCsvCell(periodLabel),
          summary.quizzesCompleted,
          summary.averageAccuracyPct,
          summary.totalXp,
          summary.streakDays,
          sanitizeCsvCell(summary.focusTopics.join('; ')),
        ].join(',');
    } else {
      content =
        `# Quiz-Me! Learning Progress Report (${periodLabel})\n\n` +
        `- **Quizzes Completed:** ${summary.quizzesCompleted}\n` +
        `- **Average Accuracy:** ${summary.averageAccuracyPct}%\n` +
        `- **Total XP:** ${summary.totalXp}\n` +
        `- **Active Streak:** ${summary.streakDays} days\n` +
        `- **Priority Focus Topics:** ${
          summary.focusTopics.length > 0 ? summary.focusTopics.join(', ') : 'All caught up'
        }\n`;
    }

    const report: GeneratedLearningReport = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `Learning Progress Digest (${now.slice(0, 10)})`,
      periodLabel,
      format: fmt,
      summary,
      content,
      generatedAt: now,
    };

    state.reports.unshift(report);
    state.reports = state.reports.slice(0, 40);
    state.reportConfig.lastGeneratedAt = now;
    state.updatedAt = now;

    if (state.reportConfig.deliverViaWebhook) {
      void this.dispatchWebhookEvent(uid, 'report.generated', {
        reportId: report.id,
        summary: report.summary,
      });
    }
    return report;
  }

  // ============================================================================
  // 13. Custom Automation Builder (Safe Declarative Evaluator)
  // ============================================================================
  createAutomationRule(
    uid: string,
    params: {
      name: string;
      trigger: AutomationTriggerType;
      conditionField?: 'accuracyPct' | 'xpEarned' | 'tag';
      conditionOperator?: 'lt' | 'gte' | 'contains';
      conditionValue?: string;
      action: AutomationRule['action'];
      actionTarget?: string;
    }
  ): AutomationRule {
    const state = this.getOrCreateState(uid);
    const rule: AutomationRule = {
      id: `auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: params.name.trim().slice(0, 100) || 'Custom Study Rule',
      enabled: true,
      trigger: params.trigger,
      conditionField: params.conditionField,
      conditionOperator: params.conditionOperator,
      conditionValue: params.conditionValue?.slice(0, 80),
      action: params.action,
      actionTarget: params.actionTarget?.slice(0, 200),
      runCount: 0,
      lastRunAt: null,
      createdAt: new Date().toISOString(),
    };
    state.automations.unshift(rule);
    state.updatedAt = new Date().toISOString();
    return rule;
  }

  toggleAutomationRule(uid: string, ruleId: string, enabled: boolean): AutomationRule {
    const state = this.getOrCreateState(uid);
    const rule = state.automations.find((r) => r.id === ruleId);
    if (!rule) throw new ValidationError('Automation rule not found.');
    rule.enabled = enabled;
    state.updatedAt = new Date().toISOString();
    return rule;
  }

  deleteAutomationRule(uid: string, ruleId: string): void {
    const state = this.getOrCreateState(uid);
    state.automations = state.automations.filter((r) => r.id !== ruleId);
    state.updatedAt = new Date().toISOString();
  }

  async evaluateAutomationRules(
    uid: string,
    trigger: AutomationTriggerType,
    context: Record<string, unknown>
  ): Promise<AutomationExecutionLog[]> {
    const state = this.getOrCreateState(uid);
    const logs: AutomationExecutionLog[] = [];

    for (const rule of state.automations) {
      if (!rule.enabled || rule.trigger !== trigger) continue;

      let matched = true;
      if (rule.conditionField && rule.conditionOperator && rule.conditionValue !== undefined) {
        const actual = context[rule.conditionField];
        if (rule.conditionOperator === 'lt') {
          matched = Number(actual) < Number(rule.conditionValue);
        } else if (rule.conditionOperator === 'gte') {
          matched = Number(actual) >= Number(rule.conditionValue);
        } else if (rule.conditionOperator === 'contains') {
          matched = String(actual || '')
            .toLowerCase()
            .includes(String(rule.conditionValue).toLowerCase());
        }
      }

      const now = new Date().toISOString();
      if (!matched) {
        const skippedLog: AutomationExecutionLog = {
          id: `alog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ruleId: rule.id,
          ruleName: rule.name,
          trigger,
          action: rule.action,
          matched: false,
          status: 'skipped',
          detail: 'Condition did not match event payload.',
          executedAt: now,
        };
        state.automationLogs.unshift(skippedLog);
        logs.push(skippedLog);
        continue;
      }

      let detail = '';
      if (rule.action === 'create_backup') {
        const b = this.runScheduledBackup(uid, { trigger, context });
        detail = `Created encrypted backup snapshot ${b.id}`;
      } else if (rule.action === 'generate_report') {
        const r = this.generateLearningReport(uid, {
          quizzesCompleted: Number(context.quizzesCompleted || 1),
          averageAccuracyPct: Number(context.accuracyPct || 80),
          totalXp: Number(context.totalXp || 100),
          streakDays: Number(context.streakDays || 1),
          focusTopics: Array.isArray(context.focusTopics)
            ? (context.focusTopics as string[])
            : [],
        });
        detail = `Generated report ${r.id}`;
      } else if (rule.action === 'send_webhook') {
        const deliveries = await this.dispatchWebhookEvent(uid, 'quiz.completed', {
          automationRuleId: rule.id,
          ...context,
        });
        detail = `Dispatched ${deliveries.length} webhook delivery attempt(s)`;
      } else if (rule.action === 'export_ics_reminder') {
        detail = `Prepared 25-min calendar reminder: ${rule.actionTarget || 'Targeted Review'}`;
      } else {
        detail = rule.actionTarget || `Triggered notification for ${trigger}`;
      }

      rule.runCount += 1;
      rule.lastRunAt = now;
      const execLog: AutomationExecutionLog = {
        id: `alog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ruleId: rule.id,
        ruleName: rule.name,
        trigger,
        action: rule.action,
        matched: true,
        status: 'executed',
        detail,
        executedAt: now,
      };
      state.automationLogs.unshift(execLog);
      logs.push(execLog);
    }

    state.automationLogs = state.automationLogs.slice(0, 100);
    state.updatedAt = new Date().toISOString();
    return logs;
  }

  // ============================================================================
  // 14 & 15. Sandboxed Plugin SDK & Extension Marketplace
  // ============================================================================
  getMarketplaceCatalog() {
    return EXTENSION_MARKETPLACE_CATALOG;
  }

  installExtension(uid: string, rawManifest: unknown, verifiedOfficial = false): InstalledExtension {
    const parsed = pluginManifestSchema.safeParse(rawManifest);
    if (!parsed.success) {
      throw new ValidationError('Invalid plugin manifest.', parsed.error.flatten());
    }
    const manifest = parsed.data;
    const state = this.getOrCreateState(uid);
    const existing = state.extensions.find((e) => e.manifest.id === manifest.id);
    const now = new Date().toISOString();

    if (existing) {
      existing.manifest = manifest;
      existing.enabled = true;
      state.updatedAt = now;
      return existing;
    }

    const installed: InstalledExtension = {
      manifest,
      enabled: true,
      verifiedOfficial,
      installedAt: now,
      lastExecutedAt: null,
      executionCount: 0,
      settings: { ...(manifest.configDefaults || {}) },
    };
    state.extensions.unshift(installed);
    state.updatedAt = now;
    return installed;
  }

  toggleExtension(uid: string, extensionId: string, enabled: boolean): InstalledExtension {
    const state = this.getOrCreateState(uid);
    const ext = state.extensions.find((e) => e.manifest.id === extensionId);
    if (!ext) throw new ValidationError('Extension not found.');
    ext.enabled = enabled;
    state.updatedAt = new Date().toISOString();
    return ext;
  }

  uninstallExtension(uid: string, extensionId: string): void {
    const state = this.getOrCreateState(uid);
    state.extensions = state.extensions.filter((e) => e.manifest.id !== extensionId);
    state.updatedAt = new Date().toISOString();
  }

  executeSandboxedPluginHook(
    uid: string,
    extensionId: string,
    hook: PluginHookName,
    payload: Record<string, unknown>
  ): { ok: boolean; output: Record<string, unknown>; tip?: string } {
    const state = this.getOrCreateState(uid);
    const ext = state.extensions.find((e) => e.manifest.id === extensionId);
    if (!ext) throw new ValidationError('Extension is not installed.');
    if (!ext.enabled) throw new ValidationError('Extension is currently disabled.');
    if (!ext.manifest.hooks.includes(hook)) {
      throw new ValidationError(`Extension does not register hook "${hook}".`);
    }

    const reqPerm = HOOK_REQUIRED_PERMISSION[hook];
    if (!ext.manifest.permissions.includes(reqPerm)) {
      throw new ValidationError(
        `Permission denied: extension lacks "${reqPerm}" permission for "${hook}".`
      );
    }

    ext.executionCount += 1;
    ext.lastExecutedAt = new Date().toISOString();

    if (hook === 'onTransformExport') {
      const content = String(payload.content || '');
      const format = String(payload.format || 'markdown_archive');
      const transformed = this.runExportExtensionTransform(ext, format, content);
      return { ok: true, output: { content: transformed } };
    }

    if (hook === 'onClipIngest') {
      const title = String(payload.title || 'Clip');
      const clean = String(payload.cleanContent || '');
      const firstSentence = clean.split(/[.!?]\s+/)[0] || clean.slice(0, 140);
      const tip =
        ext.manifest.id === 'ext_cornell_clipper'
          ? `Cornell Cue: What key principle explains "${title}"? Summary: ${firstSentence}`
          : `[${ext.manifest.name}] Source: ${String(payload.sourceUrl || 'Web')}`;
      return { ok: true, output: { cueSummary: firstSentence }, tip };
    }

    // onQuizComplete
    const accuracy = Number(payload.accuracyPct ?? 100);
    const threshold = Number(ext.settings.thresholdPct || 75);
    const tip =
      accuracy < threshold
        ? `[${ext.manifest.name}] Accuracy (${accuracy}%) is below ${threshold}%. Recommended 24h spaced review on ${String(payload.topic || 'weak concepts')}.`
        : `[${ext.manifest.name}] Strong mastery (${accuracy}%) — next review scheduled in 3 days.`;

    return { ok: true, output: { accuracy, threshold }, tip };
  }

  private runExportExtensionTransform(
    ext: InstalledExtension,
    format: string,
    content: string
  ): string {
    if (ext.manifest.id === 'ext_anki_cloze_pro' && format === 'anki_tsv') {
      const prefix = ext.settings.deckPrefix || 'QuizMe';
      return `#deck:${prefix}\n${content}`;
    }
    if (ext.manifest.id === 'ext_obsidian_wikilinks' && format === 'markdown_archive') {
      return `---\nsource: QuizMe\nexported: ${new Date().toISOString().slice(0, 10)}\n---\n\n${content}`;
    }
    return `${content}\n\n<!-- Transformed by ${ext.manifest.name} v${ext.manifest.version} -->`;
  }

  upsertMarketplaceExtension(manifest: PluginManifest, verifiedOfficial = false): void {
    const idx = EXTENSION_MARKETPLACE_CATALOG.findIndex((e) => e.manifest.id === manifest.id);
    if (idx >= 0) {
      EXTENSION_MARKETPLACE_CATALOG[idx] = { manifest, verifiedOfficial };
    } else {
      EXTENSION_MARKETPLACE_CATALOG.push({ manifest, verifiedOfficial });
    }
  }

  revokeMarketplaceExtension(extensionId: string): boolean {
    const idx = EXTENSION_MARKETPLACE_CATALOG.findIndex((e) => e.manifest.id === extensionId);
    if (idx >= 0) {
      EXTENSION_MARKETPLACE_CATALOG.splice(idx, 1);
      // Disable installed instances across active user workspaces
      for (const state of this.userStates.values()) {
        const installed = state.extensions.find((e) => e.manifest.id === extensionId);
        if (installed) {
          installed.enabled = false;
        }
      }
      return true;
    }
    return false;
  }
}

export const dataIntegrationsEngine = new DataIntegrationsEngine();
