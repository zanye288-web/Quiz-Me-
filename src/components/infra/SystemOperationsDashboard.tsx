import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  Database,
  Flag,
  GitBranch,
  Globe,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Rocket,
  Scale,
  Server,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { infrastructureService, type SystemOverviewResponse } from '../../services/infrastructureService';
import { adminOperationsClient } from '../../services/adminOperationsClient';
import { Permissions, type PermissionKey } from '../../domain/sharedModels';
import type {
  AuditLogEntry,
  BackgroundJob,
  BackupData,
  MigrationRecord,
  NotificationMessage,
  ReleaseVersion,
  RetentionPolicy,
} from '../../domain/sharedModels';
import type {
  AdminConsoleSnapshot,
  IncidentSeverity,
  IncidentStatus,
  PlatformIncident,
} from '../../types/adminOperations';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  Tabs,
  type TabItem,
} from '../ui';
import { ModerationAndAppealsPanel } from './admin/ModerationAndAppealsPanel';
import { OrganizationsAndInstitutionsPanel } from './admin/OrganizationsAndInstitutionsPanel';
import { MarketplaceAndExtensionsPanel } from './admin/MarketplaceAndExtensionsPanel';
import { LocalizationAndSupportPanel } from './admin/LocalizationAndSupportPanel';
import { GovernanceAndAnalyticsPanel } from './admin/GovernanceAndAnalyticsPanel';

type OpsTabId =
  | 'status'
  | 'moderation'
  | 'orgs'
  | 'marketplace'
  | 'localization_support'
  | 'analytics_rbac';

export const SystemOperationsDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<OpsTabId>('status');
  const [overview, setOverview] = useState<SystemOverviewResponse | null>(null);
  const [adminSnapshot, setAdminSnapshot] = useState<AdminConsoleSnapshot | null>(null);
  const [publicIncidents, setPublicIncidents] = useState<PlatformIncident[]>([]);
  const [jobs, setJobs] = useState<BackgroundJob[]>([]);
  const [migrations, setMigrations] = useState<MigrationRecord[]>([]);
  const [backups, setBackups] = useState<Array<Omit<BackupData, 'data'>>>([]);
  const [retention, setRetention] = useState<RetentionPolicy[]>([]);
  const [releases, setReleases] = useState<{ current: ReleaseVersion; history: ReleaseVersion[] } | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Release registration form
  const [newReleaseVer, setNewReleaseVer] = useState('');
  const [newReleaseNotes, setNewReleaseNotes] = useState('');
  const [newReleaseChannel, setNewReleaseChannel] = useState<'production' | 'staging' | 'canary'>('canary');
  const [newReleaseRollout, setNewReleaseRollout] = useState(25);
  const [registeringRelease, setRegisteringRelease] = useState(false);

  // Incident creation & update state
  const [incTitle, setIncTitle] = useState('');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('sev3');
  const [incServices, setIncServices] = useState('api_v1, quiz_engine');
  const [incSummary, setIncSummary] = useState('');
  const [incInternalRoot, setIncInternalRoot] = useState('');
  const [creatingInc, setCreatingInc] = useState(false);
  const [incStatusDraft, setIncStatusDraft] = useState<Record<string, { status: IncidentStatus; message: string }>>({});

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [relRes, incRes] = await Promise.all([
        infrastructureService.getReleases(),
        adminOperationsClient.listIncidents().catch(() => ({ incidents: [] })),
      ]);
      setReleases(relRes);
      setPublicIncidents(incRes.incidents);

      const ovRes = await infrastructureService.getStatusOverview();
      setOverview(ovRes);

      const snapRes = await adminOperationsClient.getConsoleSnapshot().catch(() => null);
      if (snapRes?.snapshot) {
        setAdminSnapshot(snapRes.snapshot);
      }

      if (user?.uid) {
        const notifRes = await infrastructureService.getNotifications(user.uid).catch(() => ({ notifications: [] }));
        setNotifications(notifRes.notifications);
      }

      if (ovRes.viewerRole === 'org_admin' || ovRes.viewerRole === 'super_admin') {
        const [jobRes, migRes, bakRes, retRes, audRes] = await Promise.all([
          infrastructureService.getJobs().catch(() => ({ jobs: [] })),
          infrastructureService.getMigrationsStatus().catch(() => ({ migrations: [] })),
          infrastructureService.listBackups().catch(() => ({ backups: [] })),
          infrastructureService.getRetentionPolicies().catch(() => ({ policies: [] })),
          infrastructureService.getAuditLogs(30).catch(() => ({ logs: [] })),
        ]);
        setJobs(jobRes.jobs);
        setMigrations(migRes.migrations);
        setBackups(bakRes.backups);
        setRetention(retRes.policies);
        setAuditLogs(audRes.logs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in to inspect system status & operational health.');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const effectivePerms = new Set<PermissionKey>(adminSnapshot?.viewer.effectivePermissions || []);
  const hasPerm = (perm: PermissionKey) => effectivePerms.has(perm);
  const isAdmin = overview?.viewerRole === 'org_admin' || overview?.viewerRole === 'super_admin';

  const canManageFlags = hasPerm(Permissions.CAN_MANAGE_FLAGS) || overview?.viewerRole === 'super_admin';
  const canManageReleases = hasPerm(Permissions.CAN_MANAGE_RELEASES) || overview?.viewerRole === 'super_admin';
  const canManageIncidents = hasPerm(Permissions.CAN_MANAGE_INCIDENTS);
  const canModerate = hasPerm(Permissions.CAN_MODERATE_CONTENT);
  const canReviewAppeals = hasPerm(Permissions.CAN_REVIEW_APPEALS);
  const canManageOrgs = hasPerm(Permissions.CAN_MANAGE_ORGANIZATIONS);
  const canReviewExt = hasPerm(Permissions.CAN_REVIEW_EXTENSIONS);
  const canAdminMkt = hasPerm(Permissions.CAN_ADMINISTER_MARKETPLACE);
  const canManageLocalization = hasPerm(Permissions.CAN_MANAGE_LOCALIZATION);
  const canManageSupport = hasPerm(Permissions.CAN_MANAGE_SUPPORT);
  const canViewAnalytics = hasPerm(Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS);
  const canManageTemplates = hasPerm(Permissions.CAN_MANAGE_ADMIN_TEMPLATES);
  const canManageUsers = hasPerm(Permissions.CAN_MANAGE_USERS);
  const canExportAudit = hasPerm(Permissions.CAN_EXPORT_AUDIT_REPORTS);

  const incidents = adminSnapshot?.incidents || publicIncidents;
  const openIncidentsCount = incidents.filter(
    (i) => i.status !== 'resolved' && i.status !== 'postmortem_published'
  ).length;
  const openModCount = adminSnapshot?.moderationQueue.filter(
    (m) => m.status === 'open' || m.status === 'under_review'
  ).length ?? 0;

  const tabs: Array<TabItem<OpsTabId>> = [
    {
      id: 'status',
      label: 'Status & Releases',
      icon: <Server className="w-3.5 h-3.5" />,
      badge: openIncidentsCount > 0 ? `${openIncidentsCount} inc` : undefined,
    },
    {
      id: 'moderation',
      label: 'Moderation & Quality',
      icon: <Scale className="w-3.5 h-3.5" />,
      badge: openModCount > 0 ? openModCount : undefined,
    },
    ...(canManageOrgs
      ? [
          {
            id: 'orgs' as OpsTabId,
            label: 'Orgs & Institutions',
            icon: <Building2 className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    ...(canAdminMkt || canReviewExt
      ? [
          {
            id: 'marketplace' as OpsTabId,
            label: 'Marketplace & Extensions',
            icon: <Store className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    {
      id: 'localization_support',
      label: 'Localization & Support',
      icon: <Globe className="w-3.5 h-3.5" />,
    },
    ...(canViewAnalytics || canManageTemplates || canManageUsers || canExportAudit
      ? [
          {
            id: 'analytics_rbac' as OpsTabId,
            label: 'Analytics, RBAC & Audits',
            icon: <BarChart3 className="w-3.5 h-3.5" />,
          },
        ]
      : []),
  ];

  const handleRegisterRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReleaseVer.trim() || !newReleaseNotes.trim()) return;
    setRegisteringRelease(true);
    try {
      await infrastructureService.registerRelease(
        newReleaseVer.trim(),
        newReleaseNotes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        {
          channel: newReleaseChannel,
          rolloutPercentage: newReleaseRollout,
          preflightPassed: true,
        }
      );
      setNewReleaseVer('');
      setNewReleaseNotes('');
      setNotice(`Registered release ${newReleaseVer.trim()} (${newReleaseChannel}).`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register release.');
    } finally {
      setRegisteringRelease(false);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incTitle.trim() || !incSummary.trim()) return;
    setCreatingInc(true);
    try {
      await adminOperationsClient.createIncident({
        title: incTitle.trim(),
        severity: incSeverity,
        affectedServices: incServices
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        publicSummary: incSummary.trim(),
        internalRootCause: incInternalRoot.trim() || undefined,
      });
      setIncTitle('');
      setIncSummary('');
      setIncInternalRoot('');
      setNotice('Operational incident logged and published to status timeline.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create incident.');
    } finally {
      setCreatingInc(false);
    }
  };

  const handleUpdateIncident = async (inc: PlatformIncident) => {
    const draft = incStatusDraft[inc.id] || {
      status: inc.status === 'resolved' ? 'postmortem_published' : 'resolved',
      message: 'Mitigation confirmed and telemetry nominal.',
    };
    try {
      await adminOperationsClient.updateIncidentStatus(inc.id, draft);
      setNotice(`Updated incident "${inc.title}" to ${draft.status.replace(/_/g, ' ')}.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update incident status.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2 text-slate-900 dark:text-white tracking-tight">
            <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>Platform Operations & Administration</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {adminSnapshot
              ? `Signed in as ${adminSnapshot.viewer.maskedHandle} · Role: ${adminSnapshot.viewer.role}${
                  adminSnapshot.viewer.orgId ? ` · Tenant: ${adminSnapshot.viewer.orgId}` : ''
                }`
              : 'Service telemetry, releases, incident status, moderation workflows & platform governance.'}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadDashboard()}
          isLoading={loading}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh Telemetry
        </Button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/35 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <Tabs<OpsTabId>
        items={tabs}
        value={activeTab}
        onChange={(next) => setActiveTab(next)}
        variant="underline"
        ariaLabel="Operations & Administration Sections"
      />

      {/* TAB 1: Status, Incidents, Releases & Infrastructure */}
      {activeTab === 'status' && (
        <div className="space-y-5">
          {overview && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Card>
                <CardContent className="p-4 space-y-1">
                  <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5" /> API & Release
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {overview.release.version}
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                    API v{overview.apiVersion} · Uptime {overview.telemetry.uptimeSeconds}s
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 space-y-1">
                  <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" /> Relational DB
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {overview.services.database.connected
                      ? 'Connected'
                      : overview.services.database.configured
                      ? 'Degraded'
                      : 'Firestore Only'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {overview.migrationsCount} tracked migrations
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 space-y-1">
                  <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5" /> Integrity & Heap
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {overview.integrity.passed ? 'All Checks Passed' : 'Attention Required'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Heap {overview.telemetry.heapUsedMb}/{overview.telemetry.heapTotalMb} MB
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 space-y-1">
                  <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5" /> Events & Jobs
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {overview.jobsSummary.completed}/{overview.jobsSummary.total} Jobs
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {overview.services.eventBus.totalDelivered} events delivered
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Feature 8: Incident Management & Public Service Status */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Incident Management & Status Timeline</span>
              </CardTitle>
              <CardDescription>
                Real-time incident tracking with sanitized public summaries and restricted SRE root-cause diagnostics.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {incidents.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="w-6 h-6" />}
                  title="All systems operational"
                  description="No active or recent platform incidents reported."
                />
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {incidents.map((inc) => {
                    const draft = incStatusDraft[inc.id] || {
                      status: inc.status === 'resolved' ? ('postmortem_published' as IncidentStatus) : ('resolved' as IncidentStatus),
                      message: '',
                    };
                    return (
                      <div key={inc.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              {inc.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {inc.severity.toUpperCase()} · Services: {inc.affectedServices.join(', ')} · Updated{' '}
                              {new Date(inc.updatedAt).toLocaleString()}
                            </div>
                          </div>
                          <span className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400">
                            {inc.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300">{inc.publicSummary}</p>
                        {inc.internalRootCause && (
                          <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800">
                            Internal root cause: {inc.internalRootCause}
                          </div>
                        )}
                        {inc.timeline.length > 0 && (
                          <div className="space-y-1 pl-3 border-l border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                            {inc.timeline.map((step) => (
                              <div key={step.id}>
                                <strong className="text-slate-800 dark:text-slate-200">
                                  [{step.status.replace(/_/g, ' ')}]
                                </strong>{' '}
                                {step.message} ({new Date(step.createdAt).toLocaleTimeString()})
                              </div>
                            ))}
                          </div>
                        )}
                        {canManageIncidents && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Select
                              aria-label={`Next status for ${inc.title}`}
                              value={draft.status}
                              onChange={(e) =>
                                setIncStatusDraft((prev) => ({
                                  ...prev,
                                  [inc.id]: { ...draft, status: e.target.value as IncidentStatus },
                                }))
                              }
                              className="w-44"
                              options={[
                                { value: 'investigating', label: 'Investigating' },
                                { value: 'identified', label: 'Identified' },
                                { value: 'monitoring', label: 'Monitoring' },
                                { value: 'resolved', label: 'Resolved' },
                                { value: 'postmortem_published', label: 'Postmortem Published' },
                              ]}
                            />
                            <Input
                              placeholder="Timeline update message..."
                              value={draft.message}
                              onChange={(e) =>
                                setIncStatusDraft((prev) => ({
                                  ...prev,
                                  [inc.id]: { ...draft, message: e.target.value },
                                }))
                              }
                              className="flex-1 min-w-[200px]"
                            />
                            <Button size="sm" variant="secondary" onClick={() => void handleUpdateIncident(inc)}>
                              Post Update
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {canManageIncidents && (
                <form
                  onSubmit={handleCreateIncident}
                  className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Declare Platform Incident
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Input
                      label="Incident Title"
                      placeholder="e.g. Elevated AI Quiz Generation Latency"
                      value={incTitle}
                      onChange={(e) => setIncTitle(e.target.value)}
                      required
                    />
                    <Select
                      label="Severity"
                      value={incSeverity}
                      onChange={(e) => setIncSeverity(e.target.value as IncidentSeverity)}
                      options={[
                        { value: 'sev1', label: 'SEV-1 Critical' },
                        { value: 'sev2', label: 'SEV-2 Major' },
                        { value: 'sev3', label: 'SEV-3 Minor' },
                        { value: 'sev4', label: 'SEV-4 Advisory' },
                      ]}
                    />
                    <Input
                      label="Affected Services (comma separated)"
                      value={incServices}
                      onChange={(e) => setIncServices(e.target.value)}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Public Status Summary"
                      placeholder="User-facing summary with safe fallback details"
                      value={incSummary}
                      onChange={(e) => setIncSummary(e.target.value)}
                      required
                    />
                    <Input
                      label="Internal Root Cause (Admin/SRE Only)"
                      placeholder="Restricted diagnostic notes (hidden from ordinary learners)"
                      value={incInternalRoot}
                      onChange={(e) => setIncInternalRoot(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm" isLoading={creatingInc}>
                    Open Incident
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Feature Flags & Release Management Center */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {overview && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Flag className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Feature Flags ({overview.flags.length})</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
                  {overview.flags.map((f) => (
                    <div key={f.key} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-slate-900 dark:text-white">{f.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {f.description} ({f.rolloutPercentage}%)
                        </div>
                      </div>
                      {canManageFlags ? (
                        <Button
                          size="sm"
                          variant={f.enabled ? 'primary' : 'outline'}
                          onClick={() =>
                            void infrastructureService
                              .updateFeatureFlag(f.key, {
                                enabled: !f.enabled,
                                rolloutPercentage: !f.enabled ? 100 : 0,
                              })
                              .then(() => {
                                setNotice(`Updated flag "${f.key}".`);
                                return loadDashboard();
                              })
                          }
                        >
                          {f.enabled ? 'Enabled' : 'Disabled'}
                        </Button>
                      ) : (
                        <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {f.enabled ? 'ON' : 'OFF'}
                        </span>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <GitBranch className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Release Management Center</span>
                </CardTitle>
                <CardDescription>
                  Track deployment channels, promote canary builds, pause rollouts, or trigger safe rollback.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-60 overflow-y-auto">
                  {releases?.history.map((rel) => (
                    <div key={rel.version} className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white tabular-nums">
                          {rel.version}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            ({rel.status} · {rel.channel || 'production'} · {rel.rolloutPercentage ?? 100}%
                            {rel.paused ? ' · PAUSED' : ''})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                          {rel.changelog[0]}
                        </div>
                      </div>
                      {canManageReleases && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {rel.status === 'active' && (
                            <Button
                              size="sm"
                              variant="outline"
                              leftIcon={rel.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                              onClick={() =>
                                void infrastructureService.pauseRelease(rel.version, !rel.paused).then(() => {
                                  setNotice(`${rel.paused ? 'Resumed' : 'Paused'} rollout for ${rel.version}`);
                                  return loadDashboard();
                                })
                              }
                            >
                              {rel.paused ? 'Resume' : 'Pause'}
                            </Button>
                          )}
                          {rel.channel !== 'production' && (
                            <Button
                              size="sm"
                              variant="primary"
                              leftIcon={<Rocket className="w-3 h-3" />}
                              onClick={() =>
                                void infrastructureService.promoteRelease(rel.version, 'production', 100).then(() => {
                                  setNotice(`Promoted ${rel.version} to production (100%).`);
                                  return loadDashboard();
                                })
                              }
                            >
                              Promote
                            </Button>
                          )}
                          {rel.status !== 'active' && (
                            <Button
                              size="sm"
                              variant="outline"
                              leftIcon={<RotateCcw className="w-3 h-3" />}
                              onClick={() =>
                                void infrastructureService.rollbackRelease(rel.version).then(() => {
                                  setNotice(`Rolled back release pointer & feature flags to ${rel.version}`);
                                  return loadDashboard();
                                })
                              }
                            >
                              Rollback
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {canManageReleases && (
                  <form
                    onSubmit={handleRegisterRelease}
                    className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Register Canary / Staged Release
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <Input
                        placeholder="Version (e.g. 1.11.1-rc1)"
                        value={newReleaseVer}
                        onChange={(e) => setNewReleaseVer(e.target.value)}
                        required
                      />
                      <Select
                        value={newReleaseChannel}
                        onChange={(e) =>
                          setNewReleaseChannel(e.target.value as 'production' | 'staging' | 'canary')
                        }
                        options={[
                          { value: 'canary', label: 'Canary' },
                          { value: 'staging', label: 'Staging' },
                          { value: 'production', label: 'Production' },
                        ]}
                      />
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={newReleaseRollout}
                        onChange={(e) => setNewReleaseRollout(Number(e.target.value))}
                        placeholder="Rollout %"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Changelog summary..."
                        value={newReleaseNotes}
                        onChange={(e) => setNewReleaseNotes(e.target.value)}
                        required
                      />
                      <Button type="submit" size="sm" isLoading={registeringRelease}>
                        Register
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Admin Infrastructure Controls (Jobs, Backups, Migrations, Retention, Audit Trail) */}
          {isAdmin && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base">Background Job Queue ({jobs.length})</CardTitle>
                  <Button
                    size="sm"
                    leftIcon={<Play className="w-3 h-3" />}
                    onClick={() =>
                      void infrastructureService
                        .enqueueJob('database_maintenance', {}, `maint_${Date.now()}`)
                        .then(() => {
                          setNotice('Database maintenance job enqueued.');
                          return loadDashboard();
                        })
                    }
                  >
                    Run Maintenance
                  </Button>
                </CardHeader>
                <CardContent className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {jobs.length === 0 ? (
                    <p className="text-slate-500 dark:text-slate-400">No background jobs in queue yet.</p>
                  ) : (
                    jobs.slice(0, 12).map((j) => (
                      <div key={j.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between">
                        <div>
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">{j.name}</span> ·{' '}
                          <span className="text-slate-500 dark:text-slate-400">{j.status}</span>
                        </div>
                        {j.status === 'failed' && (
                          <Button size="sm" variant="outline" onClick={() => void infrastructureService.retryJob(j.id).then(loadDashboard)}>
                            Retry
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base">Data Reliability & Backups ({backups.length})</CardTitle>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      onClick={() =>
                        void infrastructureService.createBackup({}).then(() => {
                          setNotice('Encrypted backup snapshot created.');
                          return loadDashboard();
                        })
                      }
                    >
                      Snapshot Backup
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void infrastructureService.enforceRetention().then(() => {
                          setNotice('Retention policies enforced cleanly.');
                          return loadDashboard();
                        })
                      }
                    >
                      Enforce Retention
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="text-xs space-y-2">
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {migrations.map((m) => (
                      <div key={m.id} className="py-1.5 flex justify-between">
                        <span className="font-mono text-slate-800 dark:text-slate-200">{m.id}</span>
                        <span className="text-slate-500 dark:text-slate-400">{m.status}</span>
                      </div>
                    ))}
                  </div>
                  {retention.length > 0 && (
                    <div className="pt-2 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      Active Retention Policies:{' '}
                      {retention.map((r) => `${r.domain} (${r.retentionDays}d)`).join(' · ')}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldAlert className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Security Audit Trail ({auditLogs.length})</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {auditLogs.map((l) => (
                    <div key={l.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">{l.action}</span> ·{' '}
                        <span className="text-slate-500 dark:text-slate-400">{l.targetType}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(l.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          )}

          {/* User Notifications */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>System & Security Notifications ({notifications.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All caught up—no pending system or security alerts.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {notifications.map((n) => (
                    <div key={n.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                        <div className="text-slate-600 dark:text-slate-400">{n.message}</div>
                      </div>
                      {!n.read && user?.uid && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void infrastructureService.markNotificationRead(user.uid, n.id).then(loadDashboard)}
                        >
                          Mark Read
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: Moderation Queue, Appeals & Quality Review */}
      {activeTab === 'moderation' && (
        <ModerationAndAppealsPanel
          moderationQueue={adminSnapshot?.moderationQueue || []}
          appeals={adminSnapshot?.appeals || []}
          qualityReviews={adminSnapshot?.qualityReviews || []}
          canModerate={canModerate}
          canReviewAppeals={canReviewAppeals}
          viewerUid={user?.uid || ''}
          onNotice={setNotice}
          onError={setError}
          onRefresh={loadDashboard}
        />
      )}

      {/* TAB 3: Organizations & Institutions */}
      {activeTab === 'orgs' && canManageOrgs && adminSnapshot && (
        <OrganizationsAndInstitutionsPanel
          organizations={adminSnapshot.organizations}
          institutions={adminSnapshot.institutions}
          viewerRole={adminSnapshot.viewer.role}
          viewerOrgId={adminSnapshot.viewer.orgId}
          onNotice={setNotice}
          onError={setError}
          onRefresh={loadDashboard}
        />
      )}

      {/* TAB 4: Marketplace & Extension Approvals */}
      {activeTab === 'marketplace' && (canAdminMkt || canReviewExt) && adminSnapshot && (
        <MarketplaceAndExtensionsPanel
          marketplaceItems={adminSnapshot.marketplaceItems}
          extensionSubmissions={adminSnapshot.extensionSubmissions}
          canAdminMarketplace={canAdminMkt}
          canReviewExtensions={canReviewExt}
          onNotice={setNotice}
          onError={setError}
          onRefresh={loadDashboard}
        />
      )}

      {/* TAB 5: Localization Console & Support Triage */}
      {activeTab === 'localization_support' && (
        <LocalizationAndSupportPanel
          locales={adminSnapshot?.localizationLocales || []}
          supportTickets={adminSnapshot?.supportTickets || []}
          canManageLocalization={canManageLocalization}
          canManageSupport={canManageSupport}
          onNotice={setNotice}
          onError={setError}
          onRefresh={loadDashboard}
        />
      )}

      {/* TAB 6: Operational Analytics, RBAC Templates & Audit Reports */}
      {activeTab === 'analytics_rbac' && adminSnapshot && (
        <GovernanceAndAnalyticsPanel
          analytics={adminSnapshot.analytics}
          permissionTemplates={adminSnapshot.permissionTemplates}
          roleAssignments={adminSnapshot.roleAssignments}
          canViewAnalytics={canViewAnalytics}
          canManageTemplates={canManageTemplates}
          canManageUsers={canManageUsers}
          canExportAudit={canExportAudit}
          viewerRole={adminSnapshot.viewer.role}
          viewerOrgId={adminSnapshot.viewer.orgId}
          onNotice={setNotice}
          onError={setError}
          onRefresh={loadDashboard}
        />
      )}
    </div>
  );
};
