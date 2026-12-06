import React, { useState } from 'react';
import { BarChart3, KeyRound, FileSpreadsheet, Download, CheckCircle2, ShieldAlert } from 'lucide-react';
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
} from '../../ui';
import { adminOperationsClient } from '../../../services/adminOperationsClient';
import {
  Permissions,
  type AuditSeverity,
  type PermissionKey,
  type UserRole,
} from '../../../domain/sharedModels';
import type {
  AdminRoleAssignment,
  AuditReportExport,
  OperationalAnalyticsSnapshot,
  PermissionTemplate,
} from '../../../types/adminOperations';

interface GovernanceAndAnalyticsPanelProps {
  analytics: OperationalAnalyticsSnapshot;
  permissionTemplates: PermissionTemplate[];
  roleAssignments: AdminRoleAssignment[];
  canViewAnalytics: boolean;
  canManageTemplates: boolean;
  canManageUsers: boolean;
  canExportAudit: boolean;
  viewerRole: UserRole;
  viewerOrgId?: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const SELECTABLE_ADMIN_PERMISSIONS: Array<{ key: PermissionKey; label: string }> = [
  { key: Permissions.CAN_MODERATE_CONTENT, label: 'Moderate Content' },
  { key: Permissions.CAN_REVIEW_APPEALS, label: 'Review Appeals' },
  { key: Permissions.CAN_MANAGE_INCIDENTS, label: 'Manage Incidents' },
  { key: Permissions.CAN_MANAGE_LOCALIZATION, label: 'Manage Localization' },
  { key: Permissions.CAN_MANAGE_SUPPORT, label: 'Manage Support' },
  { key: Permissions.CAN_REVIEW_EXTENSIONS, label: 'Review Extensions' },
  { key: Permissions.CAN_ADMINISTER_MARKETPLACE, label: 'Administer Marketplace' },
  { key: Permissions.CAN_EXPORT_AUDIT_REPORTS, label: 'Export Audit Reports' },
  { key: Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS, label: 'View Operational Analytics' },
];

export const GovernanceAndAnalyticsPanel: React.FC<GovernanceAndAnalyticsPanelProps> = ({
  analytics,
  permissionTemplates,
  roleAssignments,
  canViewAnalytics,
  canManageTemplates,
  canManageUsers,
  canExportAudit,
  viewerRole,
  viewerOrgId,
  onNotice,
  onError,
  onRefresh,
}) => {
  // Custom template builder
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplRole, setTplRole] = useState<UserRole>('moderator');
  const [tplOrgScoped, setTplOrgScoped] = useState(false);
  const [tplPerms, setTplPerms] = useState<PermissionKey[]>([
    Permissions.CAN_MODERATE_CONTENT,
    Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
  ]);
  const [creatingTpl, setCreatingTpl] = useState(false);

  // Role assignment form
  const [assignUid, setAssignUid] = useState('');
  const [assignLabel, setAssignLabel] = useState('');
  const [assignRole, setAssignRole] = useState<UserRole>(
    viewerRole === 'super_admin' ? 'moderator' : 'teacher'
  );
  const [assignTemplateId, setAssignTemplateId] = useState('');
  const [assignOrgId, setAssignOrgId] = useState(viewerOrgId || '');
  const [assigning, setAssigning] = useState(false);

  // Audit report form
  const [reportSeverity, setReportSeverity] = useState<AuditSeverity | 'all'>('all');
  const [reportCategory, setReportCategory] = useState('');
  const [reportLimit, setReportLimit] = useState(100);
  const [generatedReport, setGeneratedReport] = useState<AuditReportExport | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  const toggleTplPerm = (key: PermissionKey) => {
    setTplPerms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || tplPerms.length === 0) return;
    setCreatingTpl(true);
    try {
      await adminOperationsClient.createPermissionTemplate({
        name: tplName.trim(),
        description: tplDesc.trim() || 'Custom scoped administrative template.',
        baseRole: tplRole,
        permissions: tplPerms,
        orgScopedOnly: tplOrgScoped,
      });
      setTplName('');
      setTplDesc('');
      onNotice('Custom administrative permission template created.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create permission template.');
    } finally {
      setCreatingTpl(false);
    }
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignUid.trim()) return;
    setAssigning(true);
    try {
      await adminOperationsClient.assignRoleTemplate({
        targetUid: assignUid.trim(),
        displayLabel: assignLabel.trim() || undefined,
        role: assignRole,
        templateId: assignTemplateId || undefined,
        orgId: assignOrgId.trim() || undefined,
      });
      setAssignUid('');
      setAssignLabel('');
      onNotice('Role and permission template assignment updated cleanly.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to assign administrative role.');
    } finally {
      setAssigning(false);
    }
  };

  const handleRevokeAssignment = async (uid: string) => {
    try {
      await adminOperationsClient.revokeRoleAssignment(uid);
      onNotice(`Revoked elevated role assignment for ${uid}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to revoke role assignment.');
    }
  };

  const handleGenerateAuditReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneratingReport(true);
    try {
      const res = await adminOperationsClient.generateAuditReport({
        severity: reportSeverity,
        category: reportCategory.trim() || 'all',
        limit: reportLimit,
        includeCsv: true,
      });
      setGeneratedReport(res.report);
      onNotice(
        `Generated audit report ${res.report.reportId} (${res.report.entryCount} entries verified).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to generate audit report.');
    } finally {
      setGeneratingReport(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 7. Operational Analytics */}
      {canViewAnalytics && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Operational Analytics</span>
            </CardTitle>
            <CardDescription>
              Live request latency, error rates, moderation turnaround, incident load, and ecosystem health metrics.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-xs text-slate-600 dark:text-slate-400">API Traffic & Error Rate</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {analytics.apiSummary.totalRequests} reqs · {analytics.apiSummary.errorRatePct}% err
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  Avg {analytics.apiSummary.avgLatencyMs}ms · Max {analytics.apiSummary.p95LatencyMs}ms
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-xs text-slate-600 dark:text-slate-400">Moderation & Appeals</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {analytics.moderationMetrics.openCount + analytics.moderationMetrics.underReviewCount} active
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {analytics.moderationMetrics.openAppealsCount} open appeals · {analytics.moderationMetrics.overturnRatePct}% overturn
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-xs text-slate-600 dark:text-slate-400">Incidents & Support</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {analytics.incidentMetrics.activeCount} inc · {analytics.supportMetrics.openCount} tickets
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  Sev-1 open: {analytics.incidentMetrics.sev1OpenCount} · Resolved: {analytics.supportMetrics.resolvedCount}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-xs text-slate-600 dark:text-slate-400">Ecosystem & Locales</div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {analytics.ecosystemMetrics.organizationCount} orgs · {analytics.ecosystemMetrics.publishedMarketplaceItems} listed
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {analytics.localizationMetrics.activeLocales} active locales · {analytics.localizationMetrics.averageCoveragePct}% avg
                </div>
              </div>
            </div>

            {analytics.apiSummary.topEndpoints.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-semibold">Endpoint</th>
                      <th className="py-2 px-3 font-semibold">Requests</th>
                      <th className="py-2 px-3 font-semibold">Avg Latency</th>
                      <th className="py-2 px-3 font-semibold">Errors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {analytics.apiSummary.topEndpoints.map((ep) => (
                      <tr key={`${ep.method}:${ep.path}`} className="text-slate-800 dark:text-slate-200">
                        <td className="py-2 pr-3 font-mono">
                          {ep.method} {ep.path}
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums">{ep.count}</td>
                        <td className="py-2 px-3 font-mono tabular-nums">{ep.avgDurationMs}ms</td>
                        <td className="py-2 px-3 font-mono tabular-nums">{ep.errorCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 15. Administrative Permission Templates & Role Assignment */}
      {(canManageTemplates || canManageUsers) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Administrative Permission Templates & Role Assignment</span>
            </CardTitle>
            <CardDescription>
              Least-privilege RBAC templates isolating moderation, curriculum curation, localization, and organization administration.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {permissionTemplates.map((tpl) => (
                <div key={tpl.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5 max-w-2xl">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tpl.name}{' '}
                      <span className="text-xs font-mono font-normal text-slate-500 dark:text-slate-400">
                        ({tpl.baseRole}{tpl.orgScopedOnly ? ' · Org-Scoped' : ''})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{tpl.description}</p>
                  </div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                    {tpl.permissions.length} permissions
                  </div>
                </div>
              ))}
            </div>

            {canManageTemplates && (
              <form
                onSubmit={handleCreateTemplate}
                className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Create Custom Permission Template
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Template Name"
                    placeholder="e.g. Regional Curriculum Reviewer"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    required
                  />
                  <Input
                    label="Description"
                    placeholder="Least-privilege role scope description"
                    value={tplDesc}
                    onChange={(e) => setTplDesc(e.target.value)}
                  />
                  <Select
                    label="Base Role"
                    value={tplRole}
                    onChange={(e) => setTplRole(e.target.value as UserRole)}
                    options={[
                      { value: 'moderator', label: 'Moderator' },
                      { value: 'org_admin', label: 'Organization Admin' },
                      { value: 'teacher', label: 'Creator / Teacher' },
                      { value: 'super_admin', label: 'Platform Super Admin' },
                    ]}
                  />
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  {SELECTABLE_ADMIN_PERMISSIONS.map((perm) => (
                    <label
                      key={perm.key}
                      className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300"
                    >
                      <input
                        type="checkbox"
                        checked={tplPerms.includes(perm.key)}
                        onChange={() => toggleTplPerm(perm.key)}
                        className="rounded border-slate-300 dark:border-slate-700"
                      />
                      <span>{perm.label}</span>
                    </label>
                  ))}
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-indigo-700 dark:text-indigo-400 font-medium">
                    <input
                      type="checkbox"
                      checked={tplOrgScoped}
                      onChange={(e) => setTplOrgScoped(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-700"
                    />
                    <span>Strict Org Scope Only</span>
                  </label>
                </div>
                <Button type="submit" size="sm" isLoading={creatingTpl}>
                  Create Permission Template
                </Button>
              </form>
            )}

            {canManageUsers && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <form onSubmit={handleAssignRole} className="space-y-3">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Assign Role / Template to Staff Account
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                    <Input
                      label="User UID"
                      placeholder="Firebase UID"
                      value={assignUid}
                      onChange={(e) => setAssignUid(e.target.value)}
                      required
                    />
                    <Select
                      label="Template (Optional)"
                      value={assignTemplateId}
                      onChange={(e) => setAssignTemplateId(e.target.value)}
                      options={[
                        { value: '', label: 'Direct Role Only' },
                        ...permissionTemplates.map((t) => ({ value: t.id, label: t.name })),
                      ]}
                    />
                    <Select
                      label="Role"
                      value={assignRole}
                      onChange={(e) => setAssignRole(e.target.value as UserRole)}
                      options={
                        viewerRole === 'super_admin'
                          ? [
                              { value: 'student', label: 'Learner' },
                              { value: 'teacher', label: 'Creator / Teacher' },
                              { value: 'moderator', label: 'Moderator' },
                              { value: 'org_admin', label: 'Organization Admin' },
                              { value: 'super_admin', label: 'Super Admin' },
                            ]
                          : [
                              { value: 'student', label: 'Learner' },
                              { value: 'teacher', label: 'Creator / Teacher' },
                              { value: 'org_admin', label: 'Organization Admin' },
                            ]
                      }
                    />
                    <Input
                      label="Organization Scope ID"
                      placeholder={viewerOrgId || 'org_northbridge_academy'}
                      value={assignOrgId}
                      onChange={(e) => setAssignOrgId(e.target.value)}
                      disabled={viewerRole !== 'super_admin' && Boolean(viewerOrgId)}
                    />
                    <Button type="submit" isLoading={assigning}>
                      Assign Role
                    </Button>
                  </div>
                </form>

                {roleAssignments.length > 0 && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {roleAssignments.map((a) => (
                      <div key={a.uid} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {a.displayLabel}
                          </span>{' '}
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            ({a.uid}) · Role: {a.role}
                            {a.templateId ? ` · Template: ${a.templateId}` : ''}
                            {a.orgId ? ` · Org: ${a.orgId}` : ''}
                          </span>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => void handleRevokeAssignment(a.uid)}>
                          Revoke
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 10. Administrative Audit Reports */}
      {canExportAudit && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Administrative Audit Reports</span>
            </CardTitle>
            <CardDescription>
              Generate tamper-evident, PII-redacted compliance reports with verified SHA-256 chain integrity and CSV export.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleGenerateAuditReport} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <Select
                label="Severity Filter"
                value={reportSeverity}
                onChange={(e) => setReportSeverity(e.target.value as AuditSeverity | 'all')}
                options={[
                  { value: 'all', label: 'All Severities' },
                  { value: 'info', label: 'Info' },
                  { value: 'warn', label: 'Warning' },
                  { value: 'critical', label: 'Critical' },
                ]}
              />
              <Input
                label="Action / Category Filter"
                placeholder="e.g. MODERATION, RELEASE, ORG"
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value)}
              />
              <Input
                label="Entry Limit"
                type="number"
                min={10}
                max={500}
                value={reportLimit}
                onChange={(e) => setReportLimit(Number(e.target.value))}
              />
              <Button type="submit" isLoading={generatingReport}>
                Generate Audit Report
              </Button>
            </form>

            {generatedReport ? (
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-medium tabular-nums">
                    {generatedReport.chainValid ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                    )}
                    <span className="text-slate-900 dark:text-white">
                      Chain Integrity: {generatedReport.chainValid ? 'Verified' : 'Mismatch Detected'} ({generatedReport.checkedCount} hashed records) · {generatedReport.entryCount} matching entries
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                      onClick={() =>
                        triggerDownload(
                          `${generatedReport.reportId}.json`,
                          JSON.stringify(generatedReport.entries, null, 2),
                          'application/json'
                        )
                      }
                    >
                      Download JSON
                    </Button>
                    {generatedReport.csvContent && (
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                        onClick={() =>
                          triggerDownload(
                            `${generatedReport.reportId}.csv`,
                            generatedReport.csvContent!,
                            'text/csv'
                          )
                        }
                      >
                        Download CSV
                      </Button>
                    )}
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                  {generatedReport.entries.slice(0, 20).map((entry) => (
                    <div key={entry.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {entry.action}
                        </span>{' '}
                        <span className="text-slate-500 dark:text-slate-400">
                          · {entry.targetType}
                          {entry.targetId ? ` (${entry.targetId})` : ''}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {entry.severity} · {new Date(entry.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<FileSpreadsheet className="w-6 h-6" />}
                title="No report generated yet"
                description="Choose optional severity and action filters above to compile a hash-chain verified audit export."
              />
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
