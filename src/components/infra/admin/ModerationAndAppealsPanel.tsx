import React, { useState } from 'react';
import { Scale, ShieldAlert, ClipboardCheck, Flag, CheckCircle2, Gavel } from 'lucide-react';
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
import type {
  ContentQualityReviewItem,
  ContentQualityStatus,
  ModerationAppeal,
  ModerationAppealStatus,
  ModerationDecisionAction,
  ModerationPriority,
  ModerationQueueItem,
  ModerationSourceType,
} from '../../../types/adminOperations';

interface ModerationAndAppealsPanelProps {
  moderationQueue: ModerationQueueItem[];
  appeals: ModerationAppeal[];
  qualityReviews: ContentQualityReviewItem[];
  canModerate: boolean;
  canReviewAppeals: boolean;
  viewerUid: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onRefresh: () => Promise<void>;
}

export const ModerationAndAppealsPanel: React.FC<ModerationAndAppealsPanelProps> = ({
  moderationQueue,
  appeals,
  qualityReviews,
  canModerate,
  canReviewAppeals,
  viewerUid,
  onNotice,
  onError,
  onRefresh,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});

  // Report form
  const [reportTitle, setReportTitle] = useState('');
  const [reportTargetId, setReportTargetId] = useState('');
  const [reportSource, setReportSource] = useState<ModerationSourceType>('quiz');
  const [reportReason, setReportReason] = useState<ModerationQueueItem['reason']>('inaccurate_content');
  const [reportPriority, setReportPriority] = useState<ModerationPriority>('medium');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Appeal filing form
  const [appealModId, setAppealModId] = useState('');
  const [appealGrounds, setAppealGrounds] = useState('');
  const [appealEvidence, setAppealEvidence] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);

  // Quality evaluation state
  const [qaDrafts, setQaDrafts] = useState<
    Record<string, { accuracyScore: number; clarityScore: number; notes: string }>
  >({});

  const filteredQueue = moderationQueue.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
    return true;
  });

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !reportDetails.trim()) return;
    setSubmittingReport(true);
    try {
      await adminOperationsClient.submitModerationReport({
        sourceType: reportSource,
        targetId: reportTargetId.trim() || `target_${Date.now()}`,
        targetTitle: reportTitle.trim(),
        reason: reportReason,
        details: reportDetails.trim(),
        priority: reportPriority,
      });
      setReportTitle('');
      setReportTargetId('');
      setReportDetails('');
      onNotice('Moderation report submitted into the review queue.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to submit moderation report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleClaim = async (itemId: string) => {
    try {
      await adminOperationsClient.claimModerationItem(itemId);
      onNotice('Moderation case claimed for active review.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to claim moderation item.');
    }
  };

  const handleDecide = async (itemId: string, decision: ModerationDecisionAction) => {
    const note = (decisionNotes[itemId] || '').trim() || `Moderator applied decision: ${decision.replace(/_/g, ' ')}`;
    try {
      await adminOperationsClient.decideModerationItem(itemId, decision, note);
      onNotice(`Moderation decision recorded (${decision.replace(/_/g, ' ')}).`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to record moderation decision.');
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetModId = appealModId.trim() || moderationQueue[0]?.id || '';
    if (!targetModId || !appealGrounds.trim()) {
      onError('Please provide a moderation case ID and grounds for appeal.');
      return;
    }
    setSubmittingAppeal(true);
    try {
      await adminOperationsClient.submitAppeal({
        moderationItemId: targetModId,
        grounds: appealGrounds.trim(),
        evidenceSummary: appealEvidence.trim(),
      });
      setAppealModId('');
      setAppealGrounds('');
      setAppealEvidence('');
      onNotice('Moderation appeal submitted for independent review.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to submit appeal.');
    } finally {
      setSubmittingAppeal(false);
    }
  };

  const handleReviewAppeal = async (
    appealId: string,
    outcome: Exclude<ModerationAppealStatus, 'submitted'>
  ) => {
    const note = (appealNotes[appealId] || '').trim() || `Appeal decision: ${outcome.replace(/_/g, ' ')}`;
    try {
      await adminOperationsClient.reviewAppeal(appealId, outcome, note);
      onNotice(`Appeal updated (${outcome.replace(/_/g, ' ')}).`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to review appeal.');
    }
  };

  const handleEvaluateQa = async (item: ContentQualityReviewItem, status: ContentQualityStatus) => {
    const draft = qaDrafts[item.id] || {
      accuracyScore: item.accuracyScore || 92,
      clarityScore: item.clarityScore || 90,
      notes: item.reviewNotes || 'Verified educational accuracy, citation clarity, and formatting.',
    };
    try {
      await adminOperationsClient.evaluateQualityReview(item.id, {
        status,
        accuracyScore: draft.accuracyScore,
        clarityScore: draft.clarityScore,
        attributionComplete: item.attributionComplete,
        accessibilityReady: item.accessibilityReady,
        reviewNotes: draft.notes,
      });
      onNotice(`Quality rubric recorded for "${item.title}".`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save quality evaluation.');
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Content Moderation Queue */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Content Moderation Queue</span>
            </CardTitle>
            <CardDescription>
              Structured triage for flagged quizzes, marketplace courses, notes, and user safety reports.
            </CardDescription>
          </div>
          {canModerate && (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="Filter moderation status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-40"
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'open', label: 'Open' },
                  { value: 'under_review', label: 'Under Review' },
                  { value: 'resolved_changes_requested', label: 'Changes Requested' },
                  { value: 'resolved_removed', label: 'Removed' },
                  { value: 'resolved_dismissed', label: 'Dismissed' },
                ]}
              />
              <Select
                aria-label="Filter moderation priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-36"
                options={[
                  { value: 'all', label: 'All priorities' },
                  { value: 'urgent', label: 'Urgent' },
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ]}
              />
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-5">
          {canModerate ? (
            filteredQueue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-6 h-6" />}
                title="Moderation queue is clear"
                description="No flagged resources match the selected status or priority filter."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredQueue.map((item) => (
                  <div key={item.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {item.sourceType}
                          </span>
                          <span className="font-mono text-[11px] uppercase font-semibold text-amber-700 dark:text-amber-400">
                            {item.priority}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            Case {item.id} · Owner: {item.contentOwnerMasked}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.targetTitle}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {item.reason.replace(/_/g, ' ')}:
                          </span>{' '}
                          {item.details}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {item.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    {item.resolutionNote && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800">
                        Resolution note: {item.resolutionNote}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Input
                        placeholder="Decision rationale note (audited)"
                        value={decisionNotes[item.id] ?? ''}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[200px]"
                      />
                      {item.status === 'open' && (
                        <Button size="sm" variant="secondary" onClick={() => void handleClaim(item.id)}>
                          Claim Case
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => void handleDecide(item.id, 'dismiss')}>
                        Dismiss
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => void handleDecide(item.id, 'request_changes')}>
                        Request Changes
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void handleDecide(item.id, 'remove_content')}>
                        Remove Content
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Moderation review queue is restricted to Trust & Safety moderators and organization administrators. You can still submit a safety or accuracy report below.
            </p>
          )}

          {/* Submit Flag Report */}
          <form
            onSubmit={handleSubmitReport}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-slate-500" />
              <span>Flag Content for Moderator Review</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input
                label="Resource Title"
                placeholder="e.g. Calculus Midterm Deck"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                required
              />
              <Input
                label="Target ID"
                placeholder="Optional resource ID"
                value={reportTargetId}
                onChange={(e) => setReportTargetId(e.target.value)}
              />
              <Select
                label="Content Type"
                value={reportSource}
                onChange={(e) => setReportSource(e.target.value as ModerationSourceType)}
                options={[
                  { value: 'quiz', label: 'Quiz' },
                  { value: 'marketplace_course', label: 'Marketplace Course' },
                  { value: 'study_note', label: 'Study Note' },
                  { value: 'community_comment', label: 'Community Comment' },
                ]}
              />
              <Select
                label="Reason"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ModerationQueueItem['reason'])}
                options={[
                  { value: 'inaccurate_content', label: 'Inaccurate Content' },
                  { value: 'plagiarism_attribution', label: 'Missing Attribution' },
                  { value: 'license_violation', label: 'License Violation' },
                  { value: 'privacy_leak', label: 'Privacy Leak' },
                  { value: 'spam_abuse', label: 'Spam / Abuse' },
                ]}
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <Input
                  label="Evidence / Context"
                  placeholder="Describe the specific issue or factual error..."
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  required
                />
              </div>
              <Select
                label="Priority"
                value={reportPriority}
                onChange={(e) => setReportPriority(e.target.value as ModerationPriority)}
                className="sm:w-36"
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
              />
              <Button type="submit" size="md" isLoading={submittingReport}>
                Submit Report
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 2. Moderation Appeals */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Moderation Appeals</span>
          </CardTitle>
          <CardDescription>
            Structured independent review workflow with conflict-of-interest checks for overturned or modified decisions.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {appeals.length === 0 ? (
            <EmptyState
              icon={<Gavel className="w-6 h-6" />}
              title="No active appeals"
              description="Appeals submitted by creators or learners appear here for independent adjudication."
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {appeals.map((appeal) => {
                const isSelfDecision =
                  Boolean(appeal.originalModeratorUid) && appeal.originalModeratorUid === viewerUid;
                return (
                  <div key={appeal.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {appeal.targetTitle}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Appeal {appeal.id} · Case {appeal.moderationItemId} · Appellant: {appeal.appellantMasked}
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                        {appeal.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      <span className="font-semibold">Grounds:</span> {appeal.grounds}
                      {appeal.evidenceSummary ? ` — Evidence: ${appeal.evidenceSummary}` : ''}
                    </p>
                    {appeal.reviewerNote && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Reviewer rationale: {appeal.reviewerNote}
                      </p>
                    )}
                    {canReviewAppeals && (appeal.status === 'submitted' || appeal.status === 'under_review') && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Input
                          placeholder="Independent reviewer note..."
                          value={appealNotes[appeal.id] ?? ''}
                          onChange={(e) =>
                            setAppealNotes((prev) => ({ ...prev, [appeal.id]: e.target.value }))
                          }
                          className="flex-1 min-w-[200px]"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isSelfDecision}
                          onClick={() => void handleReviewAppeal(appeal.id, 'upheld')}
                        >
                          Uphold
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={isSelfDecision}
                          onClick={() => void handleReviewAppeal(appeal.id, 'overturned_restored')}
                        >
                          Overturn & Restore
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isSelfDecision}
                          onClick={() => void handleReviewAppeal(appeal.id, 'modified')}
                        >
                          Modify Penalty
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={handleSubmitAppeal}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              File a Moderation Appeal
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Moderation Case ID"
                placeholder={moderationQueue[0]?.id || 'mod_...'}
                value={appealModId}
                onChange={(e) => setAppealModId(e.target.value)}
                required
              />
              <Input
                label="Appeal Grounds"
                placeholder="Explain why the action should be reconsidered"
                value={appealGrounds}
                onChange={(e) => setAppealGrounds(e.target.value)}
                required
              />
              <Input
                label="Correction / Attribution Evidence"
                placeholder="Updated citation or corrected question notes"
                value={appealEvidence}
                onChange={(e) => setAppealEvidence(e.target.value)}
              />
            </div>
            <Button type="submit" size="sm" isLoading={submittingAppeal}>
              Submit Appeal
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 3. Content Quality Review */}
      {canModerate && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Content Quality Review Rubric</span>
            </CardTitle>
            <CardDescription>
              Audit factual accuracy, instructional clarity, attribution completeness, and accessibility readiness.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {qualityReviews.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="w-6 h-6" />}
                title="No quality audits queued"
                description="Submitted courses and curriculum batches will appear here for rubric evaluation."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {qualityReviews.map((qr) => {
                  const draft = qaDrafts[qr.id] || {
                    accuracyScore: qr.accuracyScore || 92,
                    clarityScore: qr.clarityScore || 90,
                    notes: qr.reviewNotes,
                  };
                  return (
                    <div key={qr.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {qr.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {qr.subject} · {qr.resourceType} · Author: {qr.authorName} · License: {qr.licenseId}
                          </div>
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          Accuracy {qr.accuracyScore}% · Clarity {qr.clarityScore}% · {qr.status.replace(/_/g, ' ')}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                        <Input
                          label="Accuracy (0–100)"
                          type="number"
                          min={0}
                          max={100}
                          value={draft.accuracyScore}
                          onChange={(e) =>
                            setQaDrafts((prev) => ({
                              ...prev,
                              [qr.id]: { ...draft, accuracyScore: Number(e.target.value) },
                            }))
                          }
                        />
                        <Input
                          label="Clarity (0–100)"
                          type="number"
                          min={0}
                          max={100}
                          value={draft.clarityScore}
                          onChange={(e) =>
                            setQaDrafts((prev) => ({
                              ...prev,
                              [qr.id]: { ...draft, clarityScore: Number(e.target.value) },
                            }))
                          }
                        />
                        <div className="sm:col-span-2">
                          <Input
                            label="Rubric Notes"
                            value={draft.notes}
                            onChange={(e) =>
                              setQaDrafts((prev) => ({
                                ...prev,
                                [qr.id]: { ...draft, notes: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="primary" onClick={() => void handleEvaluateQa(qr, 'approved_featured')}>
                          Approve & Feature
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => void handleEvaluateQa(qr, 'needs_revision')}>
                          Needs Revision
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void handleEvaluateQa(qr, 'rejected')}>
                          Reject
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
