import { apiFetch } from '../lib/apiClient';
import {
  fetchDataIntegrationsStateFromFirestore,
  saveDataIntegrationsStateToFirestore,
} from './firestore';
import type {
  AutomationExecutionLog,
  AutomationRule,
  AutomationTriggerType,
  BackupScheduleConfig,
  ConflictResolutionStrategy,
  ConnectedIntegrationAccount,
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
  IntegrationProviderId,
  LearningApiKeyRecord,
  LearningApiScope,
  Phase8WorkspaceSnapshot,
  PluginHookName,
  PluginManifest,
  PortabilityFormat,
  SavedWebClip,
  ScheduledReportConfig,
  SelectiveSyncPreferences,
  SyncConflictItem,
  SyncDomain,
  WebhookDeliveryLog,
  WebhookEventType,
  WebhookSubscription,
} from '../types/dataIntegrations';

const LOCAL_STORAGE_KEY_PREFIX = 'quizme_phase8_integrations_v1_';

export interface MarketplaceCatalogItem {
  manifest: PluginManifest;
  verifiedOfficial: boolean;
}

export interface LearningApiDocsResponse {
  openapi: string;
  title: string;
  version: string;
  authHeader: string;
  rateLimiting: string;
  endpoints: Array<{
    method: string;
    path: string;
    scope: LearningApiScope;
    description: string;
  }>;
}

async function parseApiJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & {
    success?: boolean;
    error?: string;
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed with HTTP ${res.status}`);
  }
  return data;
}

export function savePhase8SnapshotLocally(uid: string, snapshot: Phase8WorkspaceSnapshot): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        `${LOCAL_STORAGE_KEY_PREFIX}${uid || 'guest'}`,
        JSON.stringify(snapshot)
      );
    }
  } catch {
    // ignore storage quota failures
  }
}

export function loadPhase8SnapshotLocally(uid: string): Phase8WorkspaceSnapshot | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(`${LOCAL_STORAGE_KEY_PREFIX}${uid || 'guest'}`);
    return raw ? (JSON.parse(raw) as Phase8WorkspaceSnapshot) : null;
  } catch {
    return null;
  }
}

export async function persistPhase8SnapshotEverywhere(
  uid: string | undefined,
  snapshot: Phase8WorkspaceSnapshot
): Promise<void> {
  savePhase8SnapshotLocally(uid || 'guest', snapshot);
  if (uid) {
    await saveDataIntegrationsStateToFirestore(uid, snapshot);
  }
}

export async function hydratePhase8SnapshotFromCloud(
  uid: string
): Promise<Phase8WorkspaceSnapshot | null> {
  return fetchDataIntegrationsStateFromFirestore(uid);
}

export async function fetchAdaptersAndDocs(): Promise<{
  adapters: IntegrationAdapterDescriptor[];
  marketplace: MarketplaceCatalogItem[];
  apiDocs: LearningApiDocsResponse;
}> {
  const res = await apiFetch('/api/v1/integrations/adapters');
  return parseApiJson(res);
}

export async function fetchIntegrationWorkspaceState(): Promise<Phase8WorkspaceSnapshot> {
  const res = await apiFetch('/api/v1/integrations/state');
  const data = await parseApiJson<{ snapshot: Phase8WorkspaceSnapshot }>(res);
  return data.snapshot;
}

export async function updateSelectiveSyncPrefs(
  prefs: Partial<SelectiveSyncPreferences>
): Promise<SelectiveSyncPreferences> {
  const res = await apiFetch('/api/v1/integrations/sync/preferences', {
    method: 'PUT',
    body: JSON.stringify(prefs),
  });
  const data = await parseApiJson<{ syncPrefs: SelectiveSyncPreferences }>(res);
  return data.syncPrefs;
}

export async function reconcileSyncDomains(payload: {
  domains: Array<{
    domain: SyncDomain;
    baseRevision: number;
    updatedAt: string;
    itemCount: number;
    summary: string;
    payload: Record<string, unknown>;
  }>;
  strategyOverride?: ConflictResolutionStrategy;
}): Promise<{
  syncedDomains: SyncDomain[];
  skippedDisabledDomains: SyncDomain[];
  conflictsCreated: SyncConflictItem[];
  mergedPayloads: Partial<Record<SyncDomain, Record<string, unknown>>>;
  domainStates: Record<SyncDomain, DomainSyncState>;
}> {
  const res = await apiFetch('/api/v1/integrations/sync/reconcile', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseApiJson(res);
}

export async function resolveSyncConflictApi(
  conflictId: string,
  strategy: ConflictResolutionStrategy
): Promise<{
  conflict: SyncConflictItem;
  resolvedPayload: Record<string, unknown>;
}> {
  const res = await apiFetch(`/api/v1/integrations/sync/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ strategy }),
  });
  return parseApiJson(res);
}

export async function buildPortableExportPackage(params: {
  format: PortabilityFormat;
  domains?: SyncDomain[];
  applyExtensions?: boolean;
  bundleData?: {
    profileStats?: Record<string, unknown>;
    history?: Array<Record<string, unknown>>;
    flashcards?: Array<Record<string, unknown>>;
    notes?: Array<Record<string, unknown>>;
    questions?: Array<Record<string, unknown>>;
  };
}): Promise<ExportPackageResult> {
  const res = await apiFetch('/api/v1/integrations/export', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const data = await parseApiJson<{ exportPackage: ExportPackageResult }>(res);
  return data.exportPackage;
}

export async function previewMappedImportApi(params: {
  entity: ImportTargetEntity;
  rawInput: string;
  inputFormat?: 'auto' | 'csv' | 'tsv' | 'json';
  mappings: ImportMappingRule[];
}): Promise<ImportPreviewSummary> {
  const res = await apiFetch('/api/v1/integrations/import/preview', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const data = await parseApiJson<{ preview: ImportPreviewSummary }>(res);
  return data.preview;
}

export async function executeMappedImportApi(params: {
  entity: ImportTargetEntity;
  rawInput: string;
  inputFormat?: 'auto' | 'csv' | 'tsv' | 'json';
  mappings: ImportMappingRule[];
}): Promise<{ execution: ImportExecutionSummary; records: Array<Record<string, unknown>> }> {
  const res = await apiFetch('/api/v1/integrations/import/execute', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return parseApiJson(res);
}

export async function connectExternalIntegration(params: {
  providerId: IntegrationProviderId;
  accountLabel: string;
  grantedScopes: string[];
  endpointUrl?: string;
}): Promise<ConnectedIntegrationAccount> {
  const res = await apiFetch('/api/v1/integrations/connections', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const data = await parseApiJson<{ connection: ConnectedIntegrationAccount }>(res);
  return data.connection;
}

export async function revokeExternalIntegration(
  connectionId: string
): Promise<ConnectedIntegrationAccount> {
  const res = await apiFetch(`/api/v1/integrations/connections/${encodeURIComponent(connectionId)}/revoke`, {
    method: 'POST',
  });
  const data = await parseApiJson<{ connection: ConnectedIntegrationAccount }>(res);
  return data.connection;
}

export async function generateCalendarIcs(
  events: Array<{
    id?: string;
    title: string;
    description?: string;
    startIso: string;
    durationMinutes?: number;
  }>
): Promise<{ icsContent: string; filename: string }> {
  const res = await apiFetch('/api/v1/integrations/calendar/ics', {
    method: 'POST',
    body: JSON.stringify({ events }),
  });
  return parseApiJson(res);
}

export async function saveBrowserClipApi(payload: {
  title: string;
  sourceUrl: string;
  rawContent: string;
  tags?: string[];
}): Promise<{ clip: SavedWebClip; pluginInsights: string[] }> {
  const res = await apiFetch('/api/v1/integrations/clips', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseApiJson(res);
}

export async function markClipImportedApi(clipId: string): Promise<SavedWebClip> {
  const res = await apiFetch(`/api/v1/integrations/clips/${encodeURIComponent(clipId)}/mark-imported`, {
    method: 'POST',
  });
  const data = await parseApiJson<{ clip: SavedWebClip }>(res);
  return data.clip;
}

export async function createLearningApiKey(params: {
  name: string;
  scopes: LearningApiScope[];
  rateLimitPerMinute?: number;
  expiresInDays?: number | null;
}): Promise<{ apiKeyRecord: LearningApiKeyRecord; plaintextKey: string }> {
  const res = await apiFetch('/api/v1/integrations/api-keys', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return parseApiJson(res);
}

export async function revokeLearningApiKey(keyId: string): Promise<LearningApiKeyRecord> {
  const res = await apiFetch(`/api/v1/integrations/api-keys/${encodeURIComponent(keyId)}/revoke`, {
    method: 'POST',
  });
  const data = await parseApiJson<{ apiKeyRecord: LearningApiKeyRecord }>(res);
  return data.apiKeyRecord;
}

export async function createWebhookSubscriptionApi(params: {
  name: string;
  targetUrl: string;
  events: WebhookEventType[];
  maxRetries?: number;
}): Promise<{ subscription: WebhookSubscription; signingSecret: string }> {
  const res = await apiFetch('/api/v1/integrations/webhooks', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return parseApiJson(res);
}

export async function revokeWebhookSubscriptionApi(
  webhookId: string
): Promise<WebhookSubscription> {
  const res = await apiFetch(`/api/v1/integrations/webhooks/${encodeURIComponent(webhookId)}/revoke`, {
    method: 'POST',
  });
  const data = await parseApiJson<{ subscription: WebhookSubscription }>(res);
  return data.subscription;
}

export async function testWebhookSubscriptionApi(
  webhookId: string
): Promise<WebhookDeliveryLog[]> {
  const res = await apiFetch(`/api/v1/integrations/webhooks/${encodeURIComponent(webhookId)}/test`, {
    method: 'POST',
  });
  const data = await parseApiJson<{ logs: WebhookDeliveryLog[] }>(res);
  return data.logs;
}

export async function updateBackupScheduleApi(
  patch: Partial<BackupScheduleConfig>
): Promise<BackupScheduleConfig> {
  const res = await apiFetch('/api/v1/integrations/backups/schedule', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  const data = await parseApiJson<{ backupSchedule: BackupScheduleConfig }>(res);
  return data.backupSchedule;
}

export async function runScheduledBackupApi(clientData: Record<string, unknown>): Promise<{
  id: string;
  timestamp: string;
  checksum: string;
  encrypted: boolean;
}> {
  const res = await apiFetch('/api/v1/integrations/backups/run', {
    method: 'POST',
    body: JSON.stringify({ clientData }),
  });
  const data = await parseApiJson<{
    backupMeta: { id: string; timestamp: string; checksum: string; encrypted: boolean };
  }>(res);
  return data.backupMeta;
}

export async function updateRetentionRuleApi(
  domain: DataRetentionDomainRule['domain'],
  patch: { retentionDays?: number; autoPrune?: boolean }
): Promise<DataRetentionDomainRule[]> {
  const res = await apiFetch(`/api/v1/integrations/retention/${encodeURIComponent(domain)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  const data = await parseApiJson<{ retentionRules: DataRetentionDomainRule[] }>(res);
  return data.retentionRules;
}

export async function applyRetentionPoliciesApi(dryRun = false): Promise<{
  dryRun: boolean;
  results: Array<{ domain: string; eligibleCount: number; purgedCount: number }>;
  totalPurged: number;
}> {
  const res = await apiFetch('/api/v1/integrations/retention/apply', {
    method: 'POST',
    body: JSON.stringify({ dryRun }),
  });
  return parseApiJson(res);
}

export async function updateReportConfigApi(
  patch: Partial<ScheduledReportConfig>
): Promise<ScheduledReportConfig> {
  const res = await apiFetch('/api/v1/integrations/reports/config', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  const data = await parseApiJson<{ reportConfig: ScheduledReportConfig }>(res);
  return data.reportConfig;
}

export async function generateLearningReportApi(summary: {
  quizzesCompleted: number;
  averageAccuracyPct: number;
  totalXp: number;
  streakDays: number;
  focusTopics: string[];
  format?: 'markdown' | 'json' | 'csv';
}): Promise<GeneratedLearningReport> {
  const res = await apiFetch('/api/v1/integrations/reports/generate', {
    method: 'POST',
    body: JSON.stringify(summary),
  });
  const data = await parseApiJson<{ report: GeneratedLearningReport }>(res);
  return data.report;
}

export async function createAutomationRuleApi(params: {
  name: string;
  trigger: AutomationTriggerType;
  conditionField?: 'accuracyPct' | 'xpEarned' | 'tag';
  conditionOperator?: 'lt' | 'gte' | 'contains';
  conditionValue?: string;
  action: AutomationRule['action'];
  actionTarget?: string;
}): Promise<AutomationRule> {
  const res = await apiFetch('/api/v1/integrations/automations', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const data = await parseApiJson<{ rule: AutomationRule }>(res);
  return data.rule;
}

export async function toggleAutomationRuleApi(
  ruleId: string,
  enabled: boolean
): Promise<AutomationRule> {
  const res = await apiFetch(`/api/v1/integrations/automations/${encodeURIComponent(ruleId)}/toggle`, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  });
  const data = await parseApiJson<{ rule: AutomationRule }>(res);
  return data.rule;
}

export async function deleteAutomationRuleApi(ruleId: string): Promise<void> {
  const res = await apiFetch(`/api/v1/integrations/automations/${encodeURIComponent(ruleId)}`, {
    method: 'DELETE',
  });
  await parseApiJson(res);
}

export async function testAutomationTriggerApi(
  trigger: AutomationTriggerType,
  context: Record<string, unknown>
): Promise<AutomationExecutionLog[]> {
  const res = await apiFetch('/api/v1/integrations/automations/test-trigger', {
    method: 'POST',
    body: JSON.stringify({ trigger, context }),
  });
  const data = await parseApiJson<{ logs: AutomationExecutionLog[] }>(res);
  return data.logs;
}

export async function installExtensionApi(params: {
  catalogId?: string;
  manifest?: PluginManifest;
}): Promise<InstalledExtension> {
  const res = await apiFetch('/api/v1/integrations/extensions/install', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const data = await parseApiJson<{ extension: InstalledExtension }>(res);
  return data.extension;
}

export async function toggleExtensionApi(
  extensionId: string,
  enabled: boolean
): Promise<InstalledExtension> {
  const res = await apiFetch(`/api/v1/integrations/extensions/${encodeURIComponent(extensionId)}/toggle`, {
    method: 'POST',
    body: JSON.stringify({ enabled }),
  });
  const data = await parseApiJson<{ extension: InstalledExtension }>(res);
  return data.extension;
}

export async function uninstallExtensionApi(extensionId: string): Promise<void> {
  const res = await apiFetch(`/api/v1/integrations/extensions/${encodeURIComponent(extensionId)}`, {
    method: 'DELETE',
  });
  await parseApiJson(res);
}

export async function runExtensionHookApi(
  extensionId: string,
  hook: PluginHookName,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; output: Record<string, unknown>; tip?: string }> {
  const res = await apiFetch(`/api/v1/integrations/extensions/${encodeURIComponent(extensionId)}/run-hook`, {
    method: 'POST',
    body: JSON.stringify({ hook, payload }),
  });
  return parseApiJson(res);
}

export function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
