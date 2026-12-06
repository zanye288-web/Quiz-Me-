export type SyncDomain =
  | 'profile_stats'
  | 'quiz_history'
  | 'study_workspace'
  | 'retention_state'
  | 'flashcards'
  | 'accessibility_prefs';

export type ConflictResolutionStrategy =
  | 'last_write_wins'
  | 'keep_local'
  | 'keep_remote'
  | 'smart_merge';

export interface DomainSyncState {
  domain: SyncDomain;
  enabled: boolean;
  revision: number;
  checksum: string;
  updatedAt: string;
  itemCount: number;
  status: 'synced' | 'pending' | 'conflict' | 'disabled';
}

export interface SyncConflictItem {
  id: string;
  domain: SyncDomain;
  detectedAt: string;
  localRevision: number;
  remoteRevision: number;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
  localSummary: string;
  remoteSummary: string;
  localData: Record<string, unknown>;
  remoteData: Record<string, unknown>;
  resolved: boolean;
  resolutionUsed?: ConflictResolutionStrategy;
}

export interface SelectiveSyncPreferences {
  autoSyncEnabled: boolean;
  conflictStrategy: ConflictResolutionStrategy;
  enabledDomains: Record<SyncDomain, boolean>;
  lastFullSyncAt: string | null;
}

export type PortabilityFormat =
  | 'quizme_bundle_json'
  | 'csv_history'
  | 'markdown_archive'
  | 'anki_tsv'
  | 'qti_xml';

export type ImportTargetEntity = 'quiz_questions' | 'flashcards' | 'study_notes' | 'quiz_history';

export interface ImportMappingRule {
  sourceColumn: string;
  targetField: string;
}

export interface ImportPreviewSummary {
  entity: ImportTargetEntity;
  totalRows: number;
  validRows: number;
  skippedRows: number;
  duplicateRows: number;
  warnings: string[];
  detectedColumns: string[];
  sampleMappedRows: Array<Record<string, unknown>>;
}

export interface ImportExecutionSummary extends ImportPreviewSummary {
  importedAt: string;
  importedIds: string[];
  rejectedReasons: Array<{ rowNumber: number; reason: string }>;
}

export interface ExportPackageResult {
  format: PortabilityFormat;
  filename: string;
  mimeType: string;
  content: string;
  byteSize: number;
  includedDomains: SyncDomain[];
  recordCounts: Record<string, number>;
  checksum: string;
  exportedAt: string;
}

export type IntegrationProviderId =
  | 'google_workspace'
  | 'google_calendar'
  | 'ics_calendar'
  | 'google_drive'
  | 'webdav_storage'
  | 'local_filesystem'
  | 'supabase_mirror'
  | 'notion_export'
  | 'anki_bridge';

export type IntegrationOperation =
  | 'read_files'
  | 'write_files'
  | 'create_events'
  | 'read_events'
  | 'export_ics'
  | 'bidirectional_sync'
  | 'webhook_events'
  | 'oauth_pkce'
  | 'token_revocation';

export interface IntegrationAdapterDescriptor {
  providerId: IntegrationProviderId;
  name: string;
  category: 'calendar' | 'storage' | 'workspace' | 'database' | 'portability';
  description: string;
  authMode: 'oauth2_client' | 'api_token' | 'local_file' | 'none_ics' | 'server_env';
  availableScopes: string[];
  supportedOperations: IntegrationOperation[];
  unsupportedNotes: string;
}

export interface ConnectedIntegrationAccount {
  id: string;
  providerId: IntegrationProviderId;
  providerName: string;
  accountLabel: string;
  grantedScopes: string[];
  supportedOperations: IntegrationOperation[];
  status: 'connected' | 'revoked' | 'requires_reauth';
  connectedAt: string;
  lastSyncedAt: string | null;
  revokedAt?: string;
}

export interface SavedWebClip {
  id: string;
  title: string;
  sourceUrl: string;
  excerpt: string;
  cleanContent: string;
  tags: string[];
  wordCount: number;
  readingMinutes: number;
  clippedAt: string;
  importedToWorkspace: boolean;
}

export type LearningApiScope =
  | 'read:profile'
  | 'read:quizzes'
  | 'write:quizzes'
  | 'read:history'
  | 'read:notes'
  | 'write:clips'
  | 'read:analytics';

export interface LearningApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: LearningApiScope[];
  rateLimitPerMinute: number;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  requestCount: number;
  revoked: boolean;
  revokedAt?: string;
}

export type WebhookEventType =
  | 'quiz.completed'
  | 'note.created'
  | 'clip.saved'
  | 'backup.created'
  | 'report.generated'
  | 'sync.conflict'
  | 'retention.purged';

export interface WebhookSubscription {
  id: string;
  name: string;
  targetUrl: string;
  events: WebhookEventType[];
  secretPreview: string;
  active: boolean;
  maxRetries: number;
  createdAt: string;
  lastDeliveryAt: string | null;
  consecutiveFailures: number;
}

export interface WebhookDeliveryLog {
  id: string;
  subscriptionId: string;
  event: WebhookEventType;
  targetUrl: string;
  attempt: number;
  maxAttempts: number;
  status: 'delivered' | 'retrying' | 'dead_letter';
  httpStatus?: number;
  signatureHeader: string;
  errorMessage?: string;
  nextRetryAt?: string;
  deliveredAt: string;
}

export interface BackupScheduleConfig {
  enabled: boolean;
  cadence: 'manual' | 'daily' | 'weekly';
  encryptSnapshots: boolean;
  includedDomains: SyncDomain[];
  maxSnapshotsRetained: number;
  lastRunAt: string | null;
  nextRunAt: string | null;
}

export interface DataRetentionDomainRule {
  domain:
    | 'quiz_history'
    | 'webhook_logs'
    | 'temp_clips'
    | 'backups'
    | 'study_reports'
    | 'audit_logs';
  label: string;
  retentionDays: number;
  autoPrune: boolean;
  lastPurgedAt: string | null;
  lastPurgedCount: number;
}

export interface ScheduledReportConfig {
  enabled: boolean;
  frequency: 'weekly' | 'biweekly' | 'monthly';
  format: 'markdown' | 'json' | 'csv';
  includeWeakTopics: boolean;
  includeStreakStats: boolean;
  deliverViaWebhook: boolean;
  lastGeneratedAt: string | null;
}

export interface GeneratedLearningReport {
  id: string;
  title: string;
  periodLabel: string;
  format: 'markdown' | 'json' | 'csv';
  summary: {
    quizzesCompleted: number;
    averageAccuracyPct: number;
    totalXp: number;
    streakDays: number;
    focusTopics: string[];
  };
  content: string;
  generatedAt: string;
}

export type AutomationTriggerType =
  | 'quiz.completed'
  | 'accuracy.below_threshold'
  | 'clip.saved'
  | 'streak.milestone'
  | 'backup.scheduled';

export type AutomationActionType =
  | 'send_webhook'
  | 'create_backup'
  | 'generate_report'
  | 'export_ics_reminder'
  | 'notify_user';

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTriggerType;
  conditionField?: 'accuracyPct' | 'xpEarned' | 'tag';
  conditionOperator?: 'lt' | 'gte' | 'contains';
  conditionValue?: string;
  action: AutomationActionType;
  actionTarget?: string;
  runCount: number;
  lastRunAt: string | null;
  createdAt: string;
}

export interface AutomationExecutionLog {
  id: string;
  ruleId: string;
  ruleName: string;
  trigger: AutomationTriggerType;
  action: AutomationActionType;
  matched: boolean;
  status: 'executed' | 'skipped' | 'failed';
  detail: string;
  executedAt: string;
}

export type PluginPermission =
  | 'read:quiz_summary'
  | 'read:clips'
  | 'transform:export'
  | 'emit:study_tip';

export type PluginHookName = 'onQuizComplete' | 'onClipIngest' | 'onTransformExport';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  category: 'export' | 'study_aid' | 'calendar' | 'analytics';
  permissions: PluginPermission[];
  hooks: PluginHookName[];
  configDefaults?: Record<string, string>;
}

export interface InstalledExtension {
  manifest: PluginManifest;
  enabled: boolean;
  verifiedOfficial: boolean;
  installedAt: string;
  lastExecutedAt: string | null;
  executionCount: number;
  settings: Record<string, string>;
}

export interface Phase8WorkspaceSnapshot {
  version: number;
  syncPrefs: SelectiveSyncPreferences;
  domainStates: Record<SyncDomain, DomainSyncState>;
  conflicts: SyncConflictItem[];
  connections: ConnectedIntegrationAccount[];
  clips: SavedWebClip[];
  apiKeys: LearningApiKeyRecord[];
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
