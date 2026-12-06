import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Calendar,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  GitMerge,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Link2,
  Lock,
  Play,
  Plug,
  Puzzle,
  RefreshCw,
  Scissors,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  Webhook,
  Workflow,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { UserStats } from '../../types/quiz';
import type { QuizHistoryRecord } from '../HistoryView';
import type {
  AutomationExecutionLog,
  AutomationRule,
  AutomationTriggerType,
  ConflictResolutionStrategy,
  ConnectedIntegrationAccount,
  DataRetentionDomainRule,
  ExportPackageResult,
  GeneratedLearningReport,
  ImportExecutionSummary,
  ImportMappingRule,
  ImportPreviewSummary,
  ImportTargetEntity,
  IntegrationAdapterDescriptor,
  LearningApiScope,
  Phase8WorkspaceSnapshot,
  PluginHookName,
  PluginManifest,
  PortabilityFormat,
  SyncConflictItem,
  SyncDomain,
  WebhookEventType,
} from '../../types/dataIntegrations';
import {
  applyRetentionPoliciesApi,
  buildPortableExportPackage,
  connectExternalIntegration,
  createAutomationRuleApi,
  createLearningApiKey,
  createWebhookSubscriptionApi,
  deleteAutomationRuleApi,
  executeMappedImportApi,
  fetchAdaptersAndDocs,
  fetchIntegrationWorkspaceState,
  generateCalendarIcs,
  generateLearningReportApi,
  hydratePhase8SnapshotFromCloud,
  installExtensionApi,
  loadPhase8SnapshotLocally,
  markClipImportedApi,
  persistPhase8SnapshotEverywhere,
  previewMappedImportApi,
  reconcileSyncDomains,
  resolveSyncConflictApi,
  revokeExternalIntegration,
  revokeLearningApiKey,
  revokeWebhookSubscriptionApi,
  runExtensionHookApi,
  runScheduledBackupApi,
  saveBrowserClipApi,
  testAutomationTriggerApi,
  testWebhookSubscriptionApi,
  toggleAutomationRuleApi,
  toggleExtensionApi,
  triggerBrowserDownload,
  uninstallExtensionApi,
  updateBackupScheduleApi,
  updateReportConfigApi,
  updateRetentionRuleApi,
  updateSelectiveSyncPrefs,
  type LearningApiDocsResponse,
  type MarketplaceCatalogItem,
} from '../../services/dataIntegrationsClient';
import { DeveloperDocumentationPortal } from './DeveloperDocumentationPortal';

type IntegrationsTab =
  | 'sync'
  | 'portability'
  | 'connectors'
  | 'api_webhooks'
  | 'backups_reports'
  | 'automations_plugins'
  | 'developer_portal';

interface DataAndIntegrationsHubViewProps {
  stats: UserStats;
  historyRecords: QuizHistoryRecord[];
  onOpenGoogleWorkspace?: () => void;
  onOpenSupabaseSync?: () => void;
  onNavigateToNotes?: (initialTopic?: string) => void;
}

const DOMAIN_LABELS: Record<SyncDomain, string> = {
  profile_stats: 'Profile XP & Streaks',
  quiz_history: 'Assessment History',
  study_workspace: 'Study Notes & Workspace',
  retention_state: 'Spaced Repetition State',
  flashcards: 'Flashcard Decks',
  accessibility_prefs: 'Accessibility & Language',
};

const TARGET_FIELDS_BY_ENTITY: Record<ImportTargetEntity, string[]> = {
  flashcards: ['front', 'back', 'tag'],
  quiz_questions: ['question', 'answer', 'topic'],
  study_notes: ['title', 'content', 'subject'],
  quiz_history: ['quizTitle', 'score', 'total', 'date'],
};

const ALL_API_SCOPES: LearningApiScope[] = [
  'read:profile',
  'read:quizzes',
  'write:quizzes',
  'read:history',
  'read:notes',
  'write:clips',
  'read:analytics',
];

const ALL_WEBHOOK_EVENTS: WebhookEventType[] = [
  'quiz.completed',
  'note.created',
  'clip.saved',
  'backup.created',
  'report.generated',
  'sync.conflict',
  'retention.purged',
];

export const DataAndIntegrationsHubView: React.FC<DataAndIntegrationsHubViewProps> = ({
  stats,
  historyRecords,
  onOpenGoogleWorkspace,
  onOpenSupabaseSync,
  onNavigateToNotes,
}) => {
  const { user, isGuestMode } = useAuth();
  const uid = user?.uid;

  const [activeSubTab, setActiveSubTab] = useState<IntegrationsTab>('sync');
  const [snapshot, setSnapshot] = useState<Phase8WorkspaceSnapshot | null>(() =>
    loadPhase8SnapshotLocally(uid || 'guest')
  );
  const [adapters, setAdapters] = useState<IntegrationAdapterDescriptor[]>([]);
  const [marketplace, setMarketplace] = useState<MarketplaceCatalogItem[]>([]);
  const [apiDocs, setApiDocs] = useState<LearningApiDocsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Portability & Import Wizard state
  const [exportFormat, setExportFormat] = useState<PortabilityFormat>('quizme_bundle_json');
  const [exportDomains, setExportDomains] = useState<SyncDomain[]>([
    'profile_stats',
    'quiz_history',
    'flashcards',
    'study_workspace',
  ]);
  const [applyExportPlugins, setApplyExportPlugins] = useState<boolean>(true);
  const [lastExport, setLastExport] = useState<ExportPackageResult | null>(null);

  const [importEntity, setImportEntity] = useState<ImportTargetEntity>('flashcards');
  const [importFormat, setImportFormat] = useState<'auto' | 'csv' | 'tsv' | 'json'>('auto');
  const [importRawInput, setImportRawInput] = useState<string>(
    'prompt,solution,deck\n"What is ATP?","Adenosine triphosphate, the primary energy carrier in cells","Biology"\n"Define osmosis","Net movement of water across a semipermeable membrane","Biology"'
  );
  const [importMappings, setImportMappings] = useState<ImportMappingRule[]>([]);
  const [importPreview, setImportPreview] = useState<ImportPreviewSummary | null>(null);
  const [importExecution, setImportExecution] = useState<ImportExecutionSummary | null>(null);

  // Connectors & Calendar & Clipper state
  const [selectedAdapterId, setSelectedAdapterId] = useState<string>('ics_calendar');
  const [connectAccountLabel, setConnectAccountLabel] = useState<string>('');
  const [connectEndpointUrl, setConnectEndpointUrl] = useState<string>('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>([]);
  const [calTitle, setCalTitle] = useState<string>('Spaced Revision Session');
  const [calDuration, setCalDuration] = useState<number>(30);
  const [calStartLocal, setCalStartLocal] = useState<string>(() => {
    const d = new Date(Date.now() + 3600_000);
    return d.toISOString().slice(0, 16);
  });

  const [clipTitle, setClipTitle] = useState<string>('');
  const [clipUrl, setClipUrl] = useState<string>('https://en.wikipedia.org/wiki/Spaced_repetition');
  const [clipContent, setClipContent] = useState<string>('');
  const [clipTags, setClipTags] = useState<string>('memory, study-skills');
  const [clipInsights, setClipInsights] = useState<string[]>([]);

  // API keys & Webhooks state
  const [apiKeyName, setApiKeyName] = useState<string>('Desktop Study Companion');
  const [apiKeyScopes, setApiKeyScopes] = useState<LearningApiScope[]>([
    'read:analytics',
    'read:notes',
    'write:clips',
  ]);
  const [apiKeyRateLimit, setApiKeyRateLimit] = useState<number>(60);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);

  const [webhookName, setWebhookName] = useState<string>('Study Progress Listener');
  const [webhookUrl, setWebhookUrl] = useState<string>('https://example.com/webhooks/quizme');
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventType[]>([
    'quiz.completed',
    'report.generated',
  ]);
  const [newlyCreatedWebhookSecret, setNewlyCreatedWebhookSecret] = useState<string | null>(null);

  // Reports & Backups & Retention state
  const [lastBackupMeta, setLastBackupMeta] = useState<{
    id: string;
    timestamp: string;
    checksum: string;
    encrypted: boolean;
  } | null>(null);
  const [retentionPreview, setRetentionPreview] = useState<string | null>(null);

  // Automations & Plugins state
  const [autoName, setAutoName] = useState<string>('Weekly Review Backup');
  const [autoTrigger, setAutoTrigger] = useState<AutomationTriggerType>('quiz.completed');
  const [autoCondField, setAutoCondField] = useState<'none' | 'accuracyPct' | 'xpEarned' | 'tag'>('accuracyPct');
  const [autoCondOp, setAutoCondOp] = useState<'lt' | 'gte' | 'contains'>('lt');
  const [autoCondVal, setAutoCondVal] = useState<string>('70');
  const [autoAction, setAutoAction] = useState<AutomationRule['action']>('generate_report');
  const [autoTarget, setAutoTarget] = useState<string>('Focused Revision Digest');
  const [customManifestJson, setCustomManifestJson] = useState<string>(
    JSON.stringify(
      {
        id: 'ext_custom_study_badge',
        name: 'Custom Mastery Cue',
        version: '1.0.0',
        author: 'Scholar Lab',
        description: 'Adds a reflective summary prompt after each completed quiz.',
        category: 'study_aid',
        permissions: ['read:quiz_summary', 'emit:study_tip'],
        hooks: ['onQuizComplete'],
        configDefaults: { thresholdPct: '80' },
      } satisfies PluginManifest,
      null,
      2
    )
  );
  const [pluginTestOutput, setPluginTestOutput] = useState<string | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setStatusMessage({ type, text });
  };

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [meta, serverSnap, cloudSnap] = await Promise.all([
        fetchAdaptersAndDocs(),
        fetchIntegrationWorkspaceState(),
        uid ? hydratePhase8SnapshotFromCloud(uid) : Promise.resolve(null),
      ]);
      setAdapters(meta.adapters);
      setMarketplace(meta.marketplace);
      setApiDocs(meta.apiDocs);

      // Prefer server snapshot synced with local & cloud timestamp awareness
      const merged =
        cloudSnap &&
        Date.parse(cloudSnap.updatedAt || '0') > Date.parse(serverSnap.updatedAt || '0')
          ? {
              ...serverSnap,
              syncPrefs: cloudSnap.syncPrefs || serverSnap.syncPrefs,
              clips: cloudSnap.clips?.length ? cloudSnap.clips : serverSnap.clips,
              reports: cloudSnap.reports?.length ? cloudSnap.reports : serverSnap.reports,
              retentionRules: cloudSnap.retentionRules?.length
                ? cloudSnap.retentionRules
                : serverSnap.retentionRules,
            }
          : serverSnap;

      setSnapshot(merged);
      await persistPhase8SnapshotEverywhere(uid, merged);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to load integrations hub.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const persistSnapshot = async (next: Phase8WorkspaceSnapshot) => {
    setSnapshot(next);
    await persistPhase8SnapshotEverywhere(uid, next);
  };

  const refreshServerSnapshotOnly = async () => {
    const fresh = await fetchIntegrationWorkspaceState();
    await persistSnapshot(fresh);
  };

  // Helper to read local study data for sync/export
  const gatherClientBundleData = () => {
    let flashcards: Array<Record<string, unknown>> = [];
    let notes: Array<Record<string, unknown>> = [];
    try {
      const rawCards = localStorage.getItem('quizme_imported_flashcards_v1');
      if (rawCards) flashcards = JSON.parse(rawCards);
    } catch {
      flashcards = [];
    }
    try {
      const rawNotes = localStorage.getItem('quizme_study_workspace_notes_v1');
      if (rawNotes) notes = JSON.parse(rawNotes);
    } catch {
      notes = [];
    }
    return {
      profileStats: {
        level: stats.level,
        xp: stats.xp,
        streak: stats.streak,
        quizzesCompleted: stats.quizzesCompleted,
        totalCorrect: stats.totalCorrect,
        totalQuestions: stats.totalQuestions,
      },
      history: historyRecords.map((h) => ({
        id: h.id,
        quizTitle: h.quizTitle || h.quizData?.quiz_title || 'Quiz',
        subject: h.quizData?.subject || h.quizData?.pedagogical_topic || 'General',
        score: h.score,
        total: h.total,
        percentage: h.percentage,
        date: h.date,
      })),
      flashcards,
      notes,
    };
  };

  const handleRunSelectiveSync = async (simulateConflict = false) => {
    if (!snapshot) return;
    setBusyAction('sync');
    try {
      const bundle = gatherClientBundleData();
      const baseRevisionProfile = snapshot.domainStates.profile_stats.revision;
      const res = await reconcileSyncDomains({
        domains: [
          {
            domain: 'profile_stats',
            baseRevision: simulateConflict ? Math.max(0, baseRevisionProfile - 1) : baseRevisionProfile,
            updatedAt: new Date().toISOString(),
            itemCount: 1,
            summary: `Level ${stats.level} · ${stats.xp} XP · ${stats.streak}d streak`,
            payload: bundle.profileStats,
          },
          {
            domain: 'quiz_history',
            baseRevision: snapshot.domainStates.quiz_history.revision,
            updatedAt: new Date().toISOString(),
            itemCount: historyRecords.length,
            summary: `${historyRecords.length} completed assessment records`,
            payload: { count: historyRecords.length },
          },
          {
            domain: 'flashcards',
            baseRevision: snapshot.domainStates.flashcards.revision,
            updatedAt: new Date().toISOString(),
            itemCount: bundle.flashcards.length,
            summary: `${bundle.flashcards.length} flashcard entries`,
            payload: { count: bundle.flashcards.length },
          },
        ],
      });
      await refreshServerSnapshotOnly();
      notify(
        'ok',
        res.conflictsCreated.some((c) => !c.resolved)
          ? 'Sync completed with conflicts queued for your review.'
          : 'Selected learning domains synchronized cleanly.'
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleDomain = async (domain: SyncDomain) => {
    if (!snapshot) return;
    const nextEnabled = {
      ...snapshot.syncPrefs.enabledDomains,
      [domain]: !snapshot.syncPrefs.enabledDomains[domain],
    };
    const updated = await updateSelectiveSyncPrefs({ enabledDomains: nextEnabled });
    await refreshServerSnapshotOnly();
    notify('ok', `Updated sync preference (${updated.enabledDomains[domain] ? 'enabled' : 'paused'}).`);
  };

  const handleConflictStrategyChange = async (strategy: ConflictResolutionStrategy) => {
    await updateSelectiveSyncPrefs({ conflictStrategy: strategy });
    await refreshServerSnapshotOnly();
    notify('ok', `Conflict strategy set to ${strategy.replace(/_/g, ' ')}.`);
  };

  const handleResolveConflict = async (
    conflict: SyncConflictItem,
    strategy: ConflictResolutionStrategy
  ) => {
    setBusyAction(`conflict_${conflict.id}`);
    try {
      await resolveSyncConflictApi(conflict.id, strategy);
      await refreshServerSnapshotOnly();
      notify('ok', `Resolved ${DOMAIN_LABELS[conflict.domain]} conflict using ${strategy}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not resolve conflict.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateExport = async () => {
    setBusyAction('export');
    try {
      const pkg = await buildPortableExportPackage({
        format: exportFormat,
        domains: exportDomains,
        applyExtensions: applyExportPlugins,
        bundleData: gatherClientBundleData(),
      });
      setLastExport(pkg);
      await refreshServerSnapshotOnly();
      notify('ok', `Built ${pkg.filename} (${pkg.byteSize.toLocaleString()} bytes).`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePreviewImport = async () => {
    setBusyAction('import_preview');
    try {
      const preview = await previewMappedImportApi({
        entity: importEntity,
        rawInput: importRawInput,
        inputFormat: importFormat,
        mappings: importMappings,
      });
      setImportPreview(preview);
      setImportExecution(null);

      // Initialize default column mapping suggestions if empty
      if (importMappings.length === 0 && preview.detectedColumns.length > 0) {
        const targets = TARGET_FIELDS_BY_ENTITY[importEntity];
        const suggested: ImportMappingRule[] = preview.detectedColumns.map((col, idx) => ({
          sourceColumn: col,
          targetField: targets[idx] || targets[0],
        }));
        setImportMappings(suggested);
      }
      notify('ok', `Preview ready: ${preview.validRows} valid, ${preview.skippedRows} skipped.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Import preview failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecuteImport = async () => {
    setBusyAction('import_exec');
    try {
      const result = await executeMappedImportApi({
        entity: importEntity,
        rawInput: importRawInput,
        inputFormat: importFormat,
        mappings: importMappings,
      });
      setImportExecution(result.execution);

      // Persist valid imported items into local domain stores
      if (result.records.length > 0 && typeof window !== 'undefined') {
        const key =
          importEntity === 'flashcards'
            ? 'quizme_imported_flashcards_v1'
            : importEntity === 'study_notes'
            ? 'quizme_imported_notes_v1'
            : importEntity === 'quiz_questions'
            ? 'quizme_imported_questions_v1'
            : 'quizme_imported_history_v1';
        try {
          const existing = JSON.parse(localStorage.getItem(key) || '[]');
          const combined = [...result.records, ...(Array.isArray(existing) ? existing : [])].slice(
            0,
            500
          );
          localStorage.setItem(key, JSON.stringify(combined));
        } catch {
          // ignore storage cap
        }
      }

      notify(
        'ok',
        `Imported ${result.execution.validRows} ${importEntity.replace(/_/g, ' ')} record(s).`
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Import execution failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const selectedAdapter = useMemo(
    () => adapters.find((a) => a.providerId === selectedAdapterId) || adapters[0] || null,
    [adapters, selectedAdapterId]
  );

  useEffect(() => {
    if (selectedAdapter) {
      setSelectedScopes(selectedAdapter.availableScopes.slice(0, 2));
    }
  }, [selectedAdapter?.providerId]);

  const handleConnectAdapter = async () => {
    if (!selectedAdapter) return;
    setBusyAction('connect_adapter');
    try {
      await connectExternalIntegration({
        providerId: selectedAdapter.providerId,
        accountLabel: connectAccountLabel.trim() || `${selectedAdapter.name} Account`,
        grantedScopes: selectedScopes,
        endpointUrl: connectEndpointUrl.trim() || undefined,
      });
      await refreshServerSnapshotOnly();
      setConnectAccountLabel('');
      setConnectEndpointUrl('');
      notify('ok', `Connected ${selectedAdapter.name} with least-privilege scopes.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeConnection = async (conn: ConnectedIntegrationAccount) => {
    setBusyAction(`revoke_${conn.id}`);
    try {
      await revokeExternalIntegration(conn.id);
      await refreshServerSnapshotOnly();
      notify('ok', `Revoked access for ${conn.providerName}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Revocation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadStudyIcs = async () => {
    setBusyAction('ics');
    try {
      const startIso = new Date(calStartLocal).toISOString();
      const { icsContent, filename } = await generateCalendarIcs([
        {
          title: calTitle.trim() || 'Quiz-Me! Study Session',
          description: `Active study block · Current level ${stats.level}`,
          startIso,
          durationMinutes: calDuration,
        },
      ]);
      triggerBrowserDownload(filename, icsContent, 'text/calendar;charset=utf-8');
      notify('ok', `Downloaded ${filename} for Apple, Outlook, or Google Calendar.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not build calendar file.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveClip = async () => {
    setBusyAction('save_clip');
    try {
      const res = await saveBrowserClipApi({
        title: clipTitle.trim() || 'Clipped Study Reading',
        sourceUrl: clipUrl.trim(),
        rawContent: clipContent.trim(),
        tags: clipTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setClipInsights(res.pluginInsights);
      setClipTitle('');
      setClipContent('');
      await refreshServerSnapshotOnly();
      notify('ok', `Saved web clip (${res.clip.wordCount} words, ~${res.clip.readingMinutes} min read).`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save clip.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateApiKey = async () => {
    setBusyAction('create_api_key');
    try {
      const res = await createLearningApiKey({
        name: apiKeyName.trim() || 'Learning API Key',
        scopes: apiKeyScopes,
        rateLimitPerMinute: apiKeyRateLimit,
        expiresInDays: 90,
      });
      setNewlyCreatedKey(res.plaintextKey);
      await refreshServerSnapshotOnly();
      notify('ok', 'Generated new scoped Learning API key. Copy it now — it is shown once.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create API key.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateWebhook = async () => {
    setBusyAction('create_webhook');
    try {
      const res = await createWebhookSubscriptionApi({
        name: webhookName.trim() || 'Learning Webhook',
        targetUrl: webhookUrl.trim(),
        events: webhookEvents,
        maxRetries: 3,
      });
      setNewlyCreatedWebhookSecret(res.signingSecret);
      await refreshServerSnapshotOnly();
      notify('ok', 'Created HMAC-signed webhook subscription.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Webhook creation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunBackup = async () => {
    setBusyAction('run_backup');
    try {
      const meta = await runScheduledBackupApi(gatherClientBundleData());
      setLastBackupMeta(meta);
      await refreshServerSnapshotOnly();
      notify('ok', `Encrypted snapshot ${meta.id} saved (SHA-256 verified).`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetentionCheck = async (dryRun: boolean) => {
    setBusyAction(dryRun ? 'ret_dry' : 'ret_apply');
    try {
      const res = await applyRetentionPoliciesApi(dryRun);
      const summary = res.results
        .map((r) => `${r.domain}: ${dryRun ? r.eligibleCount : r.purgedCount}`)
        .join(' · ');
      setRetentionPreview(
        `${dryRun ? 'Dry-run eligible' : 'Purged'}: ${summary}`
      );
      await refreshServerSnapshotOnly();
      notify('ok', dryRun ? 'Retention dry run complete.' : `Purged ${res.totalPurged} expired item(s).`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Retention check failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateReport = async () => {
    setBusyAction('gen_report');
    try {
      const avgPct =
        historyRecords.length > 0
          ? Math.round(
              historyRecords.reduce((acc, r) => acc + r.percentage, 0) / historyRecords.length
            )
          : stats.totalQuestions > 0
          ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100)
          : 0;
      const focusTopics: string[] = Array.from(
        new Set<string>(
          historyRecords
            .filter((r) => r.percentage < 75)
            .map((r) => String(r.quizData?.subject || r.quizData?.pedagogical_topic || r.quizTitle || 'Review Topic'))
        )
      ).slice(0, 4);

      const rep = await generateLearningReportApi({
        quizzesCompleted: stats.quizzesCompleted,
        averageAccuracyPct: avgPct,
        totalXp: stats.xp,
        streakDays: stats.streak,
        focusTopics,
      });
      await refreshServerSnapshotOnly();
      notify('ok', `Generated ${rep.title}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Report generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateAutomation = async () => {
    setBusyAction('create_auto');
    try {
      await createAutomationRuleApi({
        name: autoName.trim() || 'Study Automation',
        trigger: autoTrigger,
        ...(autoCondField !== 'none'
          ? {
              conditionField: autoCondField,
              conditionOperator: autoCondOp,
              conditionValue: autoCondVal,
            }
          : {}),
        action: autoAction,
        actionTarget: autoTarget.trim() || undefined,
      });
      await refreshServerSnapshotOnly();
      notify('ok', 'Added automation rule.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create automation.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleInstallCustomManifest = async () => {
    setBusyAction('install_custom_plugin');
    try {
      const manifest = JSON.parse(customManifestJson) as PluginManifest;
      await installExtensionApi({ manifest });
      await refreshServerSnapshotOnly();
      notify('ok', `Installed sandboxed extension "${manifest.name}".`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Invalid plugin manifest.');
    } finally {
      setBusyAction(null);
    }
  };

  const bookmarkletSnippet = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://quizme.app';
    return `javascript:(function(){var t=document.title;var u=location.href;var s=(window.getSelection&&window.getSelection().toString())||document.body.innerText.slice(0,4000);navigator.clipboard&&navigator.clipboard.writeText(JSON.stringify({title:t,sourceUrl:u,rawContent:s}));alert('Copied clean clip for Quiz-Me! Paste inside Data & Integrations > Browser Clipper on '+${JSON.stringify(origin)});})();`;
  }, []);

  const navTabs: Array<{ id: IntegrationsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'sync', label: 'Sync & Conflicts', icon: RefreshCw },
    { id: 'portability', label: 'Export & Import Wizard', icon: FileSpreadsheet },
    { id: 'connectors', label: 'Services, Calendar & Clipper', icon: Link2 },
    { id: 'api_webhooks', label: 'Learning API & Webhooks', icon: Webhook },
    { id: 'backups_reports', label: 'Backups, Retention & Reports', icon: Archive },
    { id: 'automations_plugins', label: 'Automations & Extensions', icon: Puzzle },
    { id: 'developer_portal', label: 'Developer Docs Portal', icon: Code2 },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <header
        className="p-6 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider opacity-75">
            <Database className="w-4 h-4" />
            <span>Data Portability, Sync &amp; Integrations</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Data &amp; External Integrations Center
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--qm-text-secondary)' }}>
            Manage selective domain sync, portable exports and column-mapped imports, calendar feeds,
            scoped API keys, signed webhooks, automated backups, and sandboxed study plugins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer hover:brightness-95"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh State</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunSelectiveSync(false)}
            disabled={busyAction === 'sync'}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer shadow-xs hover:brightness-105"
            style={{
              backgroundColor: 'var(--qm-button)',
              color: 'var(--qm-button-ink)',
            }}
          >
            <GitMerge className="w-3.5 h-3.5" />
            <span>{busyAction === 'sync' ? 'Syncing…' : 'Sync Selected Domains'}</span>
          </button>
        </div>
      </header>

      {/* Status Notification Bar */}
      {statusMessage && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-xs font-medium"
          style={{
            backgroundColor: 'var(--qm-surface)',
            borderColor: 'var(--qm-border)',
            color: 'var(--qm-text)',
          }}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'ok' ? (
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Integrations sections"
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl border"
        style={{
          backgroundColor: 'var(--qm-surface)',
          borderColor: 'var(--qm-border)',
        }}
      >
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all"
              style={
                active
                  ? {
                      backgroundColor: 'var(--qm-button)',
                      color: 'var(--qm-button-ink)',
                    }
                  : {
                      color: 'var(--qm-text-secondary)',
                    }
              }
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 1: Cloud Sync & Conflict Resolution */}
      {activeSubTab === 'sync' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div
            className="lg:col-span-2 p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold">Selective Domain Synchronization</h2>
                <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                  Choose exactly which learning domains sync across devices and cloud storage.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={snapshot.syncPrefs.autoSyncEnabled}
                  onChange={async (e) => {
                    await updateSelectiveSyncPrefs({ autoSyncEnabled: e.target.checked });
                    await refreshServerSnapshotOnly();
                  }}
                />
                <span>Auto-sync enabled</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(Object.keys(DOMAIN_LABELS) as SyncDomain[]).map((domain) => {
                const state = snapshot.domainStates[domain];
                const enabled = snapshot.syncPrefs.enabledDomains[domain];
                return (
                  <div
                    key={domain}
                    className="p-3.5 rounded-xl border flex items-start justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                    }}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-bold truncate">{DOMAIN_LABELS[domain]}</div>
                      <div
                        className="text-[11px] font-mono"
                        style={{ color: 'var(--qm-text-secondary)' }}
                      >
                        rev {state.revision} · {state.status} · {state.itemCount} items
                      </div>
                      <div
                        className="text-[11px] font-mono truncate"
                        style={{ color: 'var(--qm-text-secondary)' }}
                      >
                        checksum {state.checksum.slice(0, 12)}…
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      aria-label={`Sync ${DOMAIN_LABELS[domain]}`}
                      checked={enabled}
                      onChange={() => void handleToggleDomain(domain)}
                      className="mt-1 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Conflict Resolution</h2>
            <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
              When two devices modify the same domain offline, decide how Quiz-Me! reconciles revisions.
            </p>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold">Default Resolution Strategy</span>
              <select
                value={snapshot.syncPrefs.conflictStrategy}
                onChange={(e) =>
                  void handleConflictStrategyChange(e.target.value as ConflictResolutionStrategy)
                }
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="smart_merge">Smart Merge (combine non-conflicting fields)</option>
                <option value="last_write_wins">Last Write Wins (newest timestamp)</option>
                <option value="keep_local">Keep Local Device Version</option>
                <option value="keep_remote">Keep Cloud Remote Version</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => void handleRunSelectiveSync(true)}
              className="w-full px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
              }}
            >
              Simulate Stale Revision Conflict
            </button>

            <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="text-xs font-bold">
                Pending &amp; Recent Conflicts ({snapshot.conflicts.filter((c) => !c.resolved).length} open)
              </div>
              {snapshot.conflicts.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                  No synchronization conflicts detected.
                </p>
              ) : (
                snapshot.conflicts.slice(0, 5).map((conflict) => (
                  <div
                    key={conflict.id}
                    className="p-3 rounded-xl border space-y-2 text-xs"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{DOMAIN_LABELS[conflict.domain]}</span>
                      <span className="font-mono text-[11px]">
                        {conflict.resolved ? `resolved (${conflict.resolutionUsed})` : 'needs review'}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      Local rev {conflict.localRevision}: {conflict.localSummary}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      Remote rev {conflict.remoteRevision}: {conflict.remoteSummary}
                    </div>
                    {!conflict.resolved && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(['smart_merge', 'keep_local', 'keep_remote'] as const).map((strat) => (
                          <button
                            key={strat}
                            type="button"
                            onClick={() => void handleResolveConflict(conflict, strat)}
                            className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--qm-card)',
                              borderColor: 'var(--qm-border)',
                            }}
                          >
                            {strat.replace(/_/g, ' ')}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Data Portability Center & Import Mapping Wizard */}
      {activeSubTab === 'portability' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Export Center */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Data Portability Export Center</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Export verified bundles with SHA-256 checksums, CSV spreadsheet protection, Anki TSV,
                Markdown archives, or IMS QTI 2.1 XML.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Export Format</span>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as PortabilityFormat)}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="quizme_bundle_json">Complete Quiz-Me! Portable Bundle (.json)</option>
                  <option value="csv_history">Assessment History Spreadsheet (.csv)</option>
                  <option value="markdown_archive">Study Notes &amp; History Archive (.md)</option>
                  <option value="anki_tsv">Anki Flashcards Deck (.tsv)</option>
                  <option value="qti_xml">IMS QTI 2.1 Question Bank (.xml)</option>
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold">Included Domains</span>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(DOMAIN_LABELS) as SyncDomain[]).map((d) => {
                    const checked = exportDomains.includes(d);
                    return (
                      <label key={d} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setExportDomains((prev) =>
                              prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                            )
                          }
                        />
                        <span className="truncate">{DOMAIN_LABELS[d]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyExportPlugins}
                  onChange={(e) => setApplyExportPlugins(e.target.checked)}
                />
                <span>Apply enabled export formatter plugins (e.g., Anki or Obsidian)</span>
              </label>

              <button
                type="button"
                onClick={() => void handleGenerateExport()}
                disabled={busyAction === 'export'}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--qm-button)',
                  color: 'var(--qm-button-ink)',
                }}
              >
                <Download className="w-4 h-4" />
                <span>{busyAction === 'export' ? 'Building Package…' : 'Build Export Package'}</span>
              </button>
            </div>

            {lastExport && (
              <div
                className="p-4 rounded-xl border space-y-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold truncate">{lastExport.filename}</span>
                  <span className="font-mono text-[11px]">
                    {lastExport.byteSize.toLocaleString()} bytes
                  </span>
                </div>
                <div className="text-[11px] font-mono" style={{ color: 'var(--qm-text-secondary)' }}>
                  SHA-256: {lastExport.checksum.slice(0, 24)}…
                </div>
                <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                  Counts:{' '}
                  {Object.entries(lastExport.recordCounts)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(' · ')}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerBrowserDownload(lastExport.filename, lastExport.content, lastExport.mimeType)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download File</span>
                </button>
              </div>
            )}
          </div>

          {/* Import Mapping Wizard */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Import Mapping Wizard</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Map CSV, TSV, or JSON columns into Quiz-Me! entities with validation, sanitization,
                deduplication, and dry-run previews before committing.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold">Target Entity</span>
                <select
                  value={importEntity}
                  onChange={(e) => {
                    setImportEntity(e.target.value as ImportTargetEntity);
                    setImportMappings([]);
                    setImportPreview(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="flashcards">Flashcards</option>
                  <option value="quiz_questions">Quiz Questions</option>
                  <option value="study_notes">Study Notes</option>
                  <option value="quiz_history">Quiz History</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold">Input Format</span>
                <select
                  value={importFormat}
                  onChange={(e) =>
                    setImportFormat(e.target.value as 'auto' | 'csv' | 'tsv' | 'json')
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="auto">Auto-detect (CSV / TSV / JSON)</option>
                  <option value="csv">CSV</option>
                  <option value="tsv">TSV (Anki / Spreadsheet)</option>
                  <option value="json">JSON</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Source Data or File Upload</span>
                <label className="text-xs font-semibold cursor-pointer underline">
                  <input
                    type="file"
                    accept=".csv,.tsv,.txt,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const txt = await file.text();
                      setImportRawInput(txt);
                      setImportMappings([]);
                    }}
                  />
                  Load Local File
                </label>
              </div>
              <textarea
                rows={4}
                value={importRawInput}
                onChange={(e) => setImportRawInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border font-mono text-xs"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
            </div>

            {importMappings.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold">Column Field Mappings</div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {importMappings.map((rule, idx) => (
                    <div key={`${rule.sourceColumn}_${idx}`} className="flex items-center gap-2 text-xs">
                      <span className="w-1/2 truncate font-mono">{rule.sourceColumn}</span>
                      <span>→</span>
                      <select
                        value={rule.targetField}
                        onChange={(e) =>
                          setImportMappings((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, targetField: e.target.value } : m))
                          )
                        }
                        className="w-1/2 px-2 py-1 rounded-lg border text-xs"
                        style={{
                          backgroundColor: 'var(--qm-surface)',
                          borderColor: 'var(--qm-border)',
                          color: 'var(--qm-text)',
                        }}
                      >
                        {TARGET_FIELDS_BY_ENTITY[importEntity].map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handlePreviewImport()}
                className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                Dry-Run Preview &amp; Detect Columns
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteImport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Validate &amp; Import</span>
              </button>
            </div>

            {(importPreview || importExecution) && (
              <div
                className="p-3.5 rounded-xl border space-y-1.5 text-xs"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                {(() => {
                  const s = importExecution || importPreview!;
                  return (
                    <>
                      <div className="font-bold">
                        {importExecution ? 'Import Complete' : 'Dry-Run Summary'}: {s.validRows} valid ·{' '}
                        {s.skippedRows} skipped · {s.duplicateRows} duplicates
                      </div>
                      {s.warnings.map((w, i) => (
                        <div key={i} className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                          {w}
                        </div>
                      ))}
                      {s.sampleMappedRows.length > 0 && (
                        <pre className="text-[11px] font-mono overflow-x-auto pt-1">
                          {JSON.stringify(s.sampleMappedRows[0], null, 2)}
                        </pre>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: External Connectors, Calendar & Browser Clipper */}
      {activeSubTab === 'connectors' && snapshot && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Adapter Directory */}
            <div
              className="lg:col-span-2 p-5 rounded-2xl border space-y-4"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Reusable Integration Adapters</h2>
                  <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                    Explicit capability contracts ensure we never assume identical support across services.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {onOpenGoogleWorkspace && (
                    <button
                      type="button"
                      onClick={onOpenGoogleWorkspace}
                      className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                    >
                      Open Google Workspace
                    </button>
                  )}
                  {onOpenSupabaseSync && (
                    <button
                      type="button"
                      onClick={onOpenSupabaseSync}
                      className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                    >
                      Supabase Mirror
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {adapters.map((adapter) => {
                  const selected = selectedAdapter?.providerId === adapter.providerId;
                  return (
                    <button
                      key={adapter.providerId}
                      type="button"
                      onClick={() => setSelectedAdapterId(adapter.providerId)}
                      className="p-3.5 rounded-xl border text-left space-y-1.5 cursor-pointer transition-all"
                      style={
                        selected
                          ? {
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-primary)',
                            }
                          : {
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                            }
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{adapter.name}</span>
                        <span className="text-[11px] font-mono opacity-75">{adapter.authMode}</span>
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                        {adapter.description}
                      </p>
                      <div className="text-[11px] font-mono">
                        Ops: {adapter.supportedOperations.join(', ')}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                        Limit: {adapter.unsupportedNotes}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Connect / Revoke Panel */}
            <div
              className="p-5 rounded-2xl border space-y-4"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <h2 className="text-base font-bold">Connection &amp; Scopes</h2>
              {selectedAdapter && (
                <div className="space-y-3 text-xs">
                  <div className="font-semibold">{selectedAdapter.name}</div>
                  <input
                    type="text"
                    value={connectAccountLabel}
                    onChange={(e) => setConnectAccountLabel(e.target.value)}
                    placeholder="Account / Vault Label (e.g. Study Drive)"
                    className="w-full px-3 py-2 rounded-xl border text-xs"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                  {selectedAdapter.providerId === 'webdav_storage' && (
                    <input
                      type="url"
                      value={connectEndpointUrl}
                      onChange={(e) => setConnectEndpointUrl(e.target.value)}
                      placeholder="https://cloud.example.org/remote.php/dav"
                      className="w-full px-3 py-2 rounded-xl border text-xs"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    />
                  )}
                  <div className="space-y-1">
                    <div className="font-semibold">Permission Scopes</div>
                    {selectedAdapter.availableScopes.map((scope) => (
                      <label key={scope} className="flex items-center gap-2 text-[11px] font-mono cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedScopes.includes(scope)}
                          onChange={() =>
                            setSelectedScopes((prev) =>
                              prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
                            )
                          }
                        />
                        <span className="truncate">{scope}</span>
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleConnectAdapter()}
                    className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                  >
                    Authorize &amp; Connect
                  </button>
                </div>
              )}

              <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--qm-border)' }}>
                <div className="text-xs font-bold">Active &amp; Revoked Connections</div>
                {snapshot.connections.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                    No external connections registered yet.
                  </p>
                ) : (
                  snapshot.connections.map((conn) => (
                    <div
                      key={conn.id}
                      className="p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{conn.accountLabel}</div>
                        <div className="text-[11px] font-mono opacity-75">
                          {conn.providerId} · {conn.status}
                        </div>
                      </div>
                      {conn.status === 'connected' &&
                        conn.supportedOperations.includes('token_revocation') && (
                          <button
                            type="button"
                            onClick={() => void handleRevokeConnection(conn)}
                            className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold text-rose-600 cursor-pointer shrink-0"
                            style={{ borderColor: 'var(--qm-border)' }}
                          >
                            Revoke
                          </button>
                        )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Calendar & Browser Clipper */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <h2 className="text-base font-bold">Calendar Study Block Scheduler (.ics)</h2>
              </div>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Export standards-compliant RFC 5545 calendar invitations for Apple Calendar, Outlook,
                or Google Calendar without requiring third-party write permissions.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={calTitle}
                  onChange={(e) => setCalTitle(e.target.value)}
                  placeholder="Session title"
                  className="sm:col-span-2 px-3 py-2 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={calDuration}
                  onChange={(e) => setCalDuration(Number(e.target.value) || 30)}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
              </div>
              <input
                type="datetime-local"
                value={calStartLocal}
                onChange={(e) => setCalStartLocal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <button
                type="button"
                onClick={() => void handleDownloadStudyIcs()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Download Study Block (.ics)</span>
              </button>
            </div>

            <div
              className="p-5 rounded-2xl border space-y-3"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scissors className="w-4 h-4" />
                  <h2 className="text-base font-bold">Browser Web Clipper</h2>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(bookmarkletSnippet);
                      notify('ok', 'Copied browser clipper bookmarklet snippet.');
                    } catch {
                      notify('err', 'Clipboard access unavailable.');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Bookmarklet</span>
                </button>
              </div>
              <input
                type="text"
                value={clipTitle}
                onChange={(e) => setClipTitle(e.target.value)}
                placeholder="Article title (e.g. Spaced Repetition Spacing Effect)"
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <input
                type="url"
                value={clipUrl}
                onChange={(e) => setClipUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <textarea
                rows={3}
                value={clipContent}
                onChange={(e) => setClipContent(e.target.value)}
                placeholder="Paste article excerpt or highlighted study notes..."
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={clipTags}
                  onChange={(e) => setClipTags(e.target.value)}
                  placeholder="Tags (comma separated)"
                  className="flex-1 px-3 py-2 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleSaveClip()}
                  className="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                >
                  Save Clean Clip
                </button>
              </div>
              {clipInsights.length > 0 && (
                <div className="text-[11px] font-mono p-2.5 rounded-xl border" style={{ borderColor: 'var(--qm-border)' }}>
                  {clipInsights.join(' | ')}
                </div>
              )}
              {snapshot.clips.length > 0 && (
                <div className="space-y-2 pt-2 border-t max-h-40 overflow-y-auto" style={{ borderColor: 'var(--qm-border)' }}>
                  {snapshot.clips.slice(0, 5).map((clip) => (
                    <div
                      key={clip.id}
                      className="p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2"
                      style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{clip.title}</div>
                        <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                          {clip.wordCount} words · {clip.readingMinutes}m read
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await markClipImportedApi(clip.id);
                          await refreshServerSnapshotOnly();
                          if (onNavigateToNotes) onNavigateToNotes(clip.title);
                        }}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0"
                        style={{ borderColor: 'var(--qm-border)' }}
                      >
                        {clip.importedToWorkspace ? 'Open in Notes' : 'Send to Notes'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Public Learning API & Signed Webhooks */}
      {activeSubTab === 'api_webhooks' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* API Keys & Docs */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Public Learning API &amp; Scoped Keys</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Issue least-privilege, rate-limited API keys stored securely as SHA-256 hashes.
              </p>
            </div>

            {!uid && isGuestMode ? (
              <div
                className="p-4 rounded-xl border text-xs space-y-1"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <div className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Sign in required for API keys and live webhooks</span>
                </div>
                <p style={{ color: 'var(--qm-text-secondary)' }}>
                  Personal Learning API credentials and outbound webhooks require a signed-in account.
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={apiKeyName}
                    onChange={(e) => setApiKeyName(e.target.value)}
                    placeholder="Token name"
                    className="col-span-2 px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                  <input
                    type="number"
                    min={5}
                    max={600}
                    value={apiKeyRateLimit}
                    onChange={(e) => setApiKeyRateLimit(Number(e.target.value) || 60)}
                    title="Rate limit per minute"
                    className="px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-3">
                  {ALL_API_SCOPES.map((sc) => (
                    <label key={sc} className="flex items-center gap-1.5 font-mono text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={apiKeyScopes.includes(sc)}
                        onChange={() =>
                          setApiKeyScopes((prev) =>
                            prev.includes(sc) ? prev.filter((x) => x !== sc) : [...prev, sc]
                          )
                        }
                      />
                      <span>{sc}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCreateApiKey()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Create Scoped API Key</span>
                </button>
              </div>
            )}

            {newlyCreatedKey && (
              <div className="p-3 rounded-xl border text-xs space-y-1.5" style={{ borderColor: 'var(--qm-primary)' }}>
                <div className="font-bold">Copy your API Key now (shown once):</div>
                <div className="font-mono break-all select-all">{newlyCreatedKey}</div>
              </div>
            )}

            {snapshot.apiKeys.length > 0 && (
              <div className="space-y-2">
                {snapshot.apiKeys.map((k) => (
                  <div
                    key={k.id}
                    className="p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{k.name}</div>
                      <div className="font-mono text-[11px] opacity-75">
                        {k.keyPrefix} · {k.rateLimitPerMinute}/min · {k.revoked ? 'revoked' : 'active'}
                      </div>
                    </div>
                    {!k.revoked && (
                      <button
                        type="button"
                        onClick={async () => {
                          await revokeLearningApiKey(k.id);
                          await refreshServerSnapshotOnly();
                        }}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold text-rose-600 cursor-pointer"
                        style={{ borderColor: 'var(--qm-border)' }}
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {apiDocs && (
              <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--qm-border)' }}>
                <div className="text-xs font-bold">
                  {apiDocs.title} (OpenAPI {apiDocs.openapi})
                </div>
                <div className="text-[11px] font-mono" style={{ color: 'var(--qm-text-secondary)' }}>
                  {apiDocs.authHeader}
                </div>
                <div className="space-y-1.5">
                  {apiDocs.endpoints.map((ep) => (
                    <div
                      key={`${ep.method}_${ep.path}`}
                      className="p-2 rounded-lg border text-[11px]"
                      style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                    >
                      <div className="font-mono font-bold">
                        {ep.method} {ep.path} · scope: {ep.scope}
                      </div>
                      <div style={{ color: 'var(--qm-text-secondary)' }}>{ep.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Webhook System */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Signed Webhook Subscriptions &amp; Retries</h2>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Deliver HMAC-SHA256 signed event notifications to public HTTPS endpoints with SSRF
                protection and automatic retry backoff.
              </p>
            </div>

            {!uid && isGuestMode ? (
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Sign in with an account to register webhook URLs and view delivery signatures.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <input
                  type="text"
                  value={webhookName}
                  onChange={(e) => setWebhookName(e.target.value)}
                  placeholder="Subscription name"
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-server.example.com/webhooks/quizme"
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
                <div className="flex flex-wrap gap-2.5">
                  {ALL_WEBHOOK_EVENTS.map((ev) => (
                    <label key={ev} className="flex items-center gap-1.5 font-mono text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={webhookEvents.includes(ev)}
                        onChange={() =>
                          setWebhookEvents((prev) =>
                            prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
                          )
                        }
                      />
                      <span>{ev}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCreateWebhook()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Register Webhook</span>
                </button>
              </div>
            )}

            {newlyCreatedWebhookSecret && (
              <div className="p-3 rounded-xl border text-xs space-y-1" style={{ borderColor: 'var(--qm-primary)' }}>
                <div className="font-bold">Webhook HMAC Signing Secret (copy now):</div>
                <div className="font-mono break-all select-all">{newlyCreatedWebhookSecret}</div>
              </div>
            )}

            <div className="space-y-2">
              {snapshot.webhooks.map((wh) => (
                <div
                  key={wh.id}
                  className="p-3 rounded-xl border text-xs space-y-1.5"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{wh.name}</span>
                    <span className="font-mono text-[11px]">{wh.active ? 'active' : 'revoked'}</span>
                  </div>
                  <div className="font-mono text-[11px] truncate" style={{ color: 'var(--qm-text-secondary)' }}>
                    {wh.targetUrl} · {wh.events.join(', ')}
                  </div>
                  {wh.active && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await testWebhookSubscriptionApi(wh.id);
                          await refreshServerSnapshotOnly();
                          notify('ok', 'Dispatched test webhook event.');
                        }}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--qm-border)' }}
                      >
                        Send Test Ping
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await revokeWebhookSubscriptionApi(wh.id);
                          await refreshServerSnapshotOnly();
                        }}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold text-rose-600 cursor-pointer"
                        style={{ borderColor: 'var(--qm-border)' }}
                      >
                        Disable
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {snapshot.webhookLogs.length > 0 && (
              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--qm-border)' }}>
                <div className="text-xs font-bold">Recent Delivery Attempts</div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {snapshot.webhookLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="text-[11px] font-mono flex items-center justify-between gap-2">
                      <span className="truncate">
                        {log.event} (attempt {log.attempt}/{log.maxAttempts})
                      </span>
                      <span>{log.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 5: Backup Scheduler, Data Retention Policies & Scheduled Reports */}
      {activeSubTab === 'backups_reports' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Backup Scheduler */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Backup Scheduler</h2>
            <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
              Schedule AES-256-GCM encrypted snapshots verified with SHA-256 integrity hashes.
            </p>
            <div className="space-y-3 text-xs">
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={snapshot.backupSchedule.enabled}
                  onChange={async (e) => {
                    await updateBackupScheduleApi({ enabled: e.target.checked });
                    await refreshServerSnapshotOnly();
                  }}
                />
                <span>Scheduled backups active</span>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold">Cadence</span>
                <select
                  value={snapshot.backupSchedule.cadence}
                  onChange={async (e) => {
                    await updateBackupScheduleApi({
                      cadence: e.target.value as 'manual' | 'daily' | 'weekly',
                    });
                    await refreshServerSnapshotOnly();
                  }}
                  className="w-full px-3 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="manual">Manual Only</option>
                  <option value="daily">Daily Automated Snapshot</option>
                  <option value="weekly">Weekly Automated Snapshot</option>
                </select>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={snapshot.backupSchedule.encryptSnapshots}
                  onChange={async (e) => {
                    await updateBackupScheduleApi({ encryptSnapshots: e.target.checked });
                    await refreshServerSnapshotOnly();
                  }}
                />
                <span>Encrypt snapshots with AES-256-GCM</span>
              </label>

              <button
                type="button"
                onClick={() => void handleRunBackup()}
                className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                Run Snapshot Backup Now
              </button>

              {lastBackupMeta && (
                <div
                  className="p-3 rounded-xl border font-mono text-[11px] space-y-1"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  <div>ID: {lastBackupMeta.id}</div>
                  <div>Encrypted: {lastBackupMeta.encrypted ? 'Yes (AES-256-GCM)' : 'No'}</div>
                  <div className="truncate">SHA-256: {lastBackupMeta.checksum}</div>
                </div>
              )}
            </div>
          </div>

          {/* Data Retention Policies */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Data Retention Policies</h2>
            <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
              Control retention lifespans per category and preview expired records before pruning.
            </p>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {snapshot.retentionRules.map((rule: DataRetentionDomainRule) => (
                <div
                  key={rule.domain}
                  className="p-3 rounded-xl border text-xs space-y-2"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{rule.label}</span>
                    <input
                      type="checkbox"
                      aria-label={`Auto prune ${rule.label}`}
                      checked={rule.autoPrune}
                      onChange={async (e) => {
                        await updateRetentionRuleApi(rule.domain, { autoPrune: e.target.checked });
                        await refreshServerSnapshotOnly();
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--qm-text-secondary)' }}>Keep for (days):</span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={rule.retentionDays}
                      onChange={async (e) => {
                        const days = Math.max(1, Number(e.target.value) || 30);
                        await updateRetentionRuleApi(rule.domain, { retentionDays: days });
                        await refreshServerSnapshotOnly();
                      }}
                      className="w-20 px-2 py-1 rounded-lg border text-xs font-mono"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleRetentionCheck(true)}
                className="flex-1 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                Dry Run
              </button>
              <button
                type="button"
                onClick={() => void handleRetentionCheck(false)}
                className="flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                Prune Expired
              </button>
            </div>
            {retentionPreview && (
              <div className="text-[11px] font-mono" style={{ color: 'var(--qm-text-secondary)' }}>
                {retentionPreview}
              </div>
            )}
          </div>

          {/* Scheduled Reports */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Scheduled Learning Reports</h2>
            <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
              Compile progress digests with accuracy metrics and priority revision topics.
            </p>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={snapshot.reportConfig.frequency}
                  onChange={async (e) => {
                    await updateReportConfigApi({
                      frequency: e.target.value as 'weekly' | 'biweekly' | 'monthly',
                    });
                    await refreshServerSnapshotOnly();
                  }}
                  className="px-2.5 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                </select>
                <select
                  value={snapshot.reportConfig.format}
                  onChange={async (e) => {
                    await updateReportConfigApi({
                      format: e.target.value as 'markdown' | 'json' | 'csv',
                    });
                    await refreshServerSnapshotOnly();
                  }}
                  className="px-2.5 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="markdown">Markdown</option>
                  <option value="csv">CSV</option>
                  <option value="json">JSON</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => void handleGenerateReport()}
                className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                Generate Progress Report Now
              </button>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {snapshot.reports.slice(0, 4).map((rep: GeneratedLearningReport) => (
                <div
                  key={rep.id}
                  className="p-3 rounded-xl border text-xs space-y-1.5"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{rep.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        triggerBrowserDownload(
                          `${rep.id}.${rep.format === 'markdown' ? 'md' : rep.format}`,
                          rep.content,
                          'text/plain;charset=utf-8'
                        )
                      }
                      className="text-[11px] font-semibold underline cursor-pointer shrink-0"
                    >
                      Download
                    </button>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                    {rep.summary.quizzesCompleted} quizzes · {rep.summary.averageAccuracyPct}% avg ·{' '}
                    {rep.summary.totalXp} XP
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 6: Custom Automation Builder & Extension Marketplace */}
      {activeSubTab === 'automations_plugins' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Custom Automation Builder */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">Custom Automation Builder</h2>
                <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                  Declarative trigger-condition-action workflows evaluated safely with zero arbitrary
                  code execution.
                </p>
              </div>
              <Workflow className="w-5 h-5 shrink-0" />
            </div>

            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                value={autoName}
                onChange={(e) => setAutoName(e.target.value)}
                placeholder="Rule name"
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={autoTrigger}
                  onChange={(e) => setAutoTrigger(e.target.value as AutomationTriggerType)}
                  className="px-2.5 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="quiz.completed">When Quiz Completed</option>
                  <option value="accuracy.below_threshold">When Accuracy Below Threshold</option>
                  <option value="clip.saved">When Web Clip Saved</option>
                  <option value="streak.milestone">When Streak Milestone Reached</option>
                  <option value="backup.scheduled">When Backup Scheduled</option>
                </select>
                <select
                  value={autoAction}
                  onChange={(e) => setAutoAction(e.target.value as AutomationRule['action'])}
                  className="px-2.5 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="generate_report">Generate Progress Report</option>
                  <option value="create_backup">Create Encrypted Backup</option>
                  <option value="send_webhook">Send Webhook Notification</option>
                  <option value="export_ics_reminder">Prepare Calendar Reminder</option>
                  <option value="notify_user">Log Study Notification</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={autoCondField}
                  onChange={(e) =>
                    setAutoCondField(e.target.value as 'none' | 'accuracyPct' | 'xpEarned' | 'tag')
                  }
                  className="px-2.5 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="none">Always Run</option>
                  <option value="accuracyPct">Accuracy %</option>
                  <option value="xpEarned">XP Earned</option>
                  <option value="tag">Tag</option>
                </select>
                <select
                  value={autoCondOp}
                  onChange={(e) => setAutoCondOp(e.target.value as 'lt' | 'gte' | 'contains')}
                  disabled={autoCondField === 'none'}
                  className="px-2.5 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="lt">less than</option>
                  <option value="gte">at least</option>
                  <option value="contains">contains</option>
                </select>
                <input
                  type="text"
                  value={autoCondVal}
                  onChange={(e) => setAutoCondVal(e.target.value)}
                  disabled={autoCondField === 'none'}
                  placeholder="Value"
                  className="px-2.5 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCreateAutomation()}
                  className="flex-1 py-2 rounded-xl font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                >
                  Add Automation Rule
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const logs: AutomationExecutionLog[] = await testAutomationTriggerApi(
                      autoTrigger,
                      {
                        accuracyPct: 62,
                        xpEarned: 80,
                        tag: 'biology',
                        quizzesCompleted: stats.quizzesCompleted || 1,
                        totalXp: stats.xp || 100,
                        streakDays: stats.streak || 1,
                      }
                    );
                    await refreshServerSnapshotOnly();
                    notify('ok', `Evaluated ${logs.length} rule(s) against sample event.`);
                  }}
                  className="px-4 py-2 rounded-xl border font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  Simulate Event
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {snapshot.automations.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3 rounded-xl border text-xs flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{rule.name}</div>
                    <div className="font-mono text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      {rule.trigger} → {rule.action} · runs: {rule.runCount}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="checkbox"
                      aria-label={`Enable rule ${rule.name}`}
                      checked={rule.enabled}
                      onChange={async (e) => {
                        await toggleAutomationRuleApi(rule.id, e.target.checked);
                        await refreshServerSnapshotOnly();
                      }}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAutomationRuleApi(rule.id);
                        await refreshServerSnapshotOnly();
                      }}
                      className="text-rose-600 cursor-pointer"
                      aria-label={`Delete ${rule.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Extension Marketplace & Sandboxed Plugin SDK */}
          <div
            className="p-5 rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">Extension Marketplace &amp; Plugin SDK</h2>
                <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                  Permission-scoped extensions run inside declarative sandboxed hooks.
                </p>
              </div>
              <Code2 className="w-5 h-5 shrink-0" />
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {marketplace.map(({ manifest, verifiedOfficial }) => {
                const installed = snapshot.extensions.find((e) => e.manifest.id === manifest.id);
                return (
                  <div
                    key={manifest.id}
                    className="p-3 rounded-xl border text-xs space-y-1.5"
                    style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{manifest.name}</span>
                      <span className="font-mono text-[11px] opacity-75">
                        v{manifest.version} · {verifiedOfficial ? 'official' : 'community'}
                      </span>
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                      {manifest.description}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-[10px]">
                        Perms: {manifest.permissions.join(', ')}
                      </span>
                      {installed ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const hook = manifest.hooks[0];
                              const res = await runExtensionHookApi(manifest.id, hook, {
                                accuracyPct: 68,
                                topic: 'Organic Chemistry',
                                title: 'Sample Study Clip',
                                cleanContent: 'Spaced repetition boosts long-term recall.',
                                content: '# Sample\nFront\tBack',
                                format: 'markdown_archive',
                              });
                              setPluginTestOutput(res.tip || JSON.stringify(res.output));
                              await refreshServerSnapshotOnly();
                            }}
                            className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                            style={{ borderColor: 'var(--qm-border)' }}
                          >
                            Test Hook
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await toggleExtensionApi(manifest.id, !installed.enabled);
                              await refreshServerSnapshotOnly();
                            }}
                            className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                            style={{ borderColor: 'var(--qm-border)' }}
                          >
                            {installed.enabled ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await uninstallExtensionApi(manifest.id);
                              await refreshServerSnapshotOnly();
                            }}
                            className="px-2 py-1 rounded-lg border text-[11px] font-semibold text-rose-600 cursor-pointer"
                            style={{ borderColor: 'var(--qm-border)' }}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await installExtensionApi({ catalogId: manifest.id });
                            await refreshServerSnapshotOnly();
                            notify('ok', `Installed ${manifest.name}.`);
                          }}
                          className="px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                          style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                        >
                          Install
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {pluginTestOutput && (
              <div
                className="p-2.5 rounded-xl border text-[11px] font-mono"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                Plugin Output: {pluginTestOutput}
              </div>
            )}

            <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="text-xs font-bold">Install Custom Plugin SDK Manifest (JSON)</div>
              <textarea
                rows={4}
                value={customManifestJson}
                onChange={(e) => setCustomManifestJson(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border font-mono text-[11px]"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <button
                type="button"
                onClick={() => void handleInstallCustomManifest()}
                className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                Validate &amp; Install Custom Manifest
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 7: Developer Documentation Portal */}
      {activeSubTab === 'developer_portal' && <DeveloperDocumentationPortal />}
    </div>
  );
};
