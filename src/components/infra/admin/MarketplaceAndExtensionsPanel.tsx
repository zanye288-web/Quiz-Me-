import React, { useState } from 'react';
import { Store, Puzzle, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
} from '../../ui';
import { adminOperationsClient } from '../../../services/adminOperationsClient';
import type {
  ExtensionApprovalStatus,
  ExtensionSubmission,
  MarketplaceAdminEntry,
} from '../../../types/adminOperations';

interface MarketplaceAndExtensionsPanelProps {
  marketplaceItems: MarketplaceAdminEntry[];
  extensionSubmissions: ExtensionSubmission[];
  canAdminMarketplace: boolean;
  canReviewExtensions: boolean;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export const MarketplaceAndExtensionsPanel: React.FC<MarketplaceAndExtensionsPanelProps> = ({
  marketplaceItems,
  extensionSubmissions,
  canAdminMarketplace,
  canReviewExtensions,
  onNotice,
  onError,
  onRefresh,
}) => {
  const [extNotes, setExtNotes] = useState<Record<string, string>>({});
  const [newPluginName, setNewPluginName] = useState('');
  const [newPluginAuthor, setNewPluginAuthor] = useState('');
  const [newPluginDesc, setNewPluginDesc] = useState('');
  const [submittingExt, setSubmittingExt] = useState(false);

  const handleMarketplaceUpdate = async (
    entry: MarketplaceAdminEntry,
    patch: {
      featured?: boolean;
      verifiedCurriculum?: boolean;
      publicationStatus?: 'published' | 'unpublished';
    }
  ) => {
    try {
      await adminOperationsClient.administerMarketplaceEntry(entry.entityType, entry.id, patch);
      onNotice(`Marketplace listing "${entry.title}" updated.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to update marketplace listing.');
    }
  };

  const handleReviewExtension = async (
    submission: ExtensionSubmission,
    decision: ExtensionApprovalStatus
  ) => {
    const notes =
      (extNotes[submission.id] || '').trim() ||
      `Security & permission audit result: ${decision.replace(/_/g, ' ')}.`;
    try {
      await adminOperationsClient.reviewExtension(submission.id, decision, notes, decision === 'approved');
      onNotice(`Extension "${submission.manifest.name}" marked as ${decision.replace(/_/g, ' ')}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to evaluate extension submission.');
    }
  };

  const handleSubmitExtension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPluginName.trim() || !newPluginAuthor.trim() || !newPluginDesc.trim()) return;
    setSubmittingExt(true);
    try {
      const slug = newPluginName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await adminOperationsClient.submitExtension({
        id: `${slug || 'plugin'}-${Date.now().toString(36)}`,
        name: newPluginName.trim(),
        version: '1.0.0',
        author: newPluginAuthor.trim(),
        description: newPluginDesc.trim(),
        category: 'study_aid',
        permissions: ['read:quiz_summary', 'emit:study_tip'],
        hooks: ['onQuizComplete'],
      });
      setNewPluginName('');
      setNewPluginAuthor('');
      setNewPluginDesc('');
      onNotice('Extension manifest submitted for security review.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to submit extension.');
    } finally {
      setSubmittingExt(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Resource Marketplace Administration */}
      {canAdminMarketplace && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Resource Marketplace Administration</span>
            </CardTitle>
            <CardDescription>
              Feature vetted educational curricula, monitor open reports, and manage public marketplace visibility.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {marketplaceItems.length === 0 ? (
              <EmptyState
                icon={<Store className="w-6 h-6" />}
                title="No marketplace listings found"
                description="Published courses, learning paths, and lessons appear here for curation."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {marketplaceItems.map((entry) => (
                  <div
                    key={`${entry.entityType}:${entry.id}`}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {entry.title}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        {entry.entityType.replace(/_/g, ' ')} · {entry.subject} · {entry.creatorName} · {entry.licenseId} · Open reports: {entry.openReportCount}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
                        {entry.status}
                      </span>
                      <Button
                        size="sm"
                        variant={entry.featured ? 'primary' : 'outline'}
                        onClick={() => void handleMarketplaceUpdate(entry, { featured: !entry.featured })}
                      >
                        {entry.featured ? 'Featured' : 'Feature'}
                      </Button>
                      <Button
                        size="sm"
                        variant={entry.verifiedCurriculum ? 'secondary' : 'outline'}
                        onClick={() =>
                          void handleMarketplaceUpdate(entry, {
                            verifiedCurriculum: !entry.verifiedCurriculum,
                          })
                        }
                      >
                        {entry.verifiedCurriculum ? 'Verified' : 'Verify'}
                      </Button>
                      <Button
                        size="sm"
                        variant={entry.status === 'published' ? 'danger' : 'primary'}
                        onClick={() =>
                          void handleMarketplaceUpdate(entry, {
                            publicationStatus:
                              entry.status === 'published' ? 'unpublished' : 'published',
                          })
                        }
                      >
                        {entry.status === 'published' ? 'Unpublish' : 'Republish'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Extension Approval Management */}
      {canReviewExtensions && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Puzzle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Extension Approval Management</span>
            </CardTitle>
            <CardDescription>
              Audit plugin manifest scopes, run security checks, and approve or revoke marketplace extensions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {extensionSubmissions.length === 0 ? (
              <EmptyState
                icon={<Puzzle className="w-6 h-6" />}
                title="No plugin submissions"
                description="Submitted plugins awaiting security verification appear here."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {extensionSubmissions.map((sub) => (
                  <div key={sub.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {sub.manifest.name}{' '}
                          <span className="text-xs font-mono font-normal text-slate-500 dark:text-slate-400">
                            v{sub.manifest.version} · {sub.publisherName}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {sub.manifest.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          <span>
                            Risk:{' '}
                            <strong className="text-slate-800 dark:text-slate-200">{sub.riskLevel}</strong>
                          </span>
                          <span>Scopes: {sub.requestedPermissions.join(', ')}</span>
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            {sub.securityChecks.manifestValid && sub.securityChecks.noNetworkExfiltration ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                            )}
                            Sandbox Checks Passed
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                        {sub.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        placeholder="Reviewer security & permission audit notes..."
                        value={extNotes[sub.id] ?? ''}
                        onChange={(e) =>
                          setExtNotes((prev) => ({ ...prev, [sub.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[200px]"
                      />
                      {sub.status !== 'approved' && (
                        <Button
                          size="sm"
                          variant="primary"
                          leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
                          onClick={() => void handleReviewExtension(sub, 'approved')}
                        >
                          Approve
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleReviewExtension(sub, 'changes_requested')}
                      >
                        Request Changes
                      </Button>
                      {sub.status === 'approved' ? (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => void handleReviewExtension(sub, 'revoked')}
                        >
                          Revoke
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleReviewExtension(sub, 'rejected')}
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleSubmitExtension}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Submit Extension Manifest for Sandbox Review
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <Input
                  label="Plugin Name"
                  placeholder="e.g. Pomodoro Telemetry Sync"
                  value={newPluginName}
                  onChange={(e) => setNewPluginName(e.target.value)}
                  required
                />
                <Input
                  label="Author / Publisher"
                  placeholder="e.g. OpenStudy Labs"
                  value={newPluginAuthor}
                  onChange={(e) => setNewPluginAuthor(e.target.value)}
                  required
                />
                <Input
                  label="Capability Summary"
                  placeholder="Adds spaced repetition reminders to study cards"
                  value={newPluginDesc}
                  onChange={(e) => setNewPluginDesc(e.target.value)}
                  required
                />
                <Button type="submit" isLoading={submittingExt}>
                  Submit Plugin
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
