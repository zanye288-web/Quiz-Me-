import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Flag,
  GitBranch,
  Globe,
  Headphones,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Square,
  UserCheck,
  Video,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { QuizResponse } from '../../types/quiz';
import type {
  CollectionResourceItem,
  InstitutionRole,
  LicenseId,
  ModerationReportReason,
  PublicationStatus,
  PublishableEntityType,
  PublishingWorkspaceState,
  ResourceLicenseSpec,
  WorkflowAction,
} from '../../types/publishing';
import {
  addInstitutionMemberApi,
  addLessonToCourseApi,
  completeCourseLessonApi,
  createCollectionApi,
  createCourseApi,
  createInstitutionApi,
  createLearningPathApi,
  createMediaLessonApi,
  enrollInCourseApi,
  fetchPublishingStateApi,
  forkCourseApi,
  hydratePublishingStateFromCloud,
  loadPublishingStateLocally,
  persistPublishingStateEverywhere,
  reportMarketplaceResourceApi,
  resolveModerationReportApi,
  toggleBookmarkApi,
  transitionWorkflowApi,
  updateCreatorProfileApi,
  updateInstitutionBrandingApi,
} from '../../services/publishingClient';

type PublishingSubTab =
  | 'marketplace'
  | 'courses'
  | 'paths_collections'
  | 'media'
  | 'institutions'
  | 'creator';

interface CreatorPublishingHubViewProps {
  customQuizzes?: QuizResponse[];
  onOpenQuizCreator?: () => void;
  onStartLinkedQuiz?: (quiz: QuizResponse) => void;
}

function getAvailableWorkflowActions(status: PublicationStatus): Array<{
  action: WorkflowAction;
  label: string;
}> {
  switch (status) {
    case 'draft':
      return [{ action: 'submit_review', label: 'Submit for Review' }];
    case 'review':
      return [
        { action: 'approve', label: 'Approve' },
        { action: 'request_changes', label: 'Request Changes' },
      ];
    case 'approved':
      return [
        { action: 'publish', label: 'Publish Live' },
        { action: 'reopen_draft', label: 'Return to Draft' },
      ];
    case 'published':
      return [
        { action: 'mark_updated', label: 'Mark Updated' },
        { action: 'unpublish', label: 'Unpublish' },
      ];
    case 'updated':
      return [
        { action: 'submit_review', label: 'Re-Submit Review' },
        { action: 'unpublish', label: 'Unpublish' },
      ];
    case 'unpublished':
      return [
        { action: 'reopen_draft', label: 'Reopen Draft' },
        { action: 'submit_review', label: 'Submit for Review' },
      ];
  }
}

export const CreatorPublishingHubView: React.FC<CreatorPublishingHubViewProps> = ({
  customQuizzes = [],
  onOpenQuizCreator,
  onStartLinkedQuiz,
}) => {
  const { user, userProfile } = useAuth();
  const uid = user?.uid;

  const [subTab, setSubTab] = useState<PublishingSubTab>('marketplace');
  const [snapshot, setSnapshot] = useState<PublishingWorkspaceState | null>(() =>
    loadPublishingStateLocally(uid)
  );
  const [licenses, setLicenses] = useState<ResourceLicenseSpec[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Marketplace Filters & Reporting
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<PublishableEntityType | 'all'>('all');
  const [licenseFilter, setLicenseFilter] = useState<LicenseId | 'all'>('all');
  const [reportTarget, setReportTarget] = useState<{
    entityType: PublishableEntityType;
    entityId: string;
    title: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState<ModerationReportReason>('inaccurate_content');
  const [reportDetails, setReportDetails] = useState('');

  // Course Builder & Lesson Editor state
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseSubtitle, setCourseSubtitle] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseSubject, setCourseSubject] = useState('Mathematics');
  const [courseLevel, setCourseLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    'Intermediate'
  );
  const [courseLicense, setCourseLicense] = useState<LicenseId>('CC-BY-4.0');
  const [courseInstitutionId, setCourseInstitutionId] = useState<string>('');
  const [coursePrereqId, setCoursePrereqId] = useState<string>('');
  const [coursePrereqMinPct, setCoursePrereqMinPct] = useState<number>(100);
  const [courseAttrAuthor, setCourseAttrAuthor] = useState('');
  const [courseAttrUrl, setCourseAttrUrl] = useState('');

  // Lesson Editor inputs
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState<'reading' | 'audio' | 'video' | 'quiz_checkpoint'>(
    'reading'
  );
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonMarkdown, setLessonMarkdown] = useState('');
  const [lessonLinkedQuizTitle, setLessonLinkedQuizTitle] = useState('');

  // Learning Path & Collection Builder state
  const [pathTitle, setPathTitle] = useState('');
  const [pathDesc, setPathDesc] = useState('');
  const [pathSubject, setPathSubject] = useState('STEM');
  const [pathOutcome, setPathOutcome] = useState('');
  const [pathSelectedCourses, setPathSelectedCourses] = useState<string[]>([]);
  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colLicense, setColLicense] = useState<LicenseId>('CC-BY-4.0');
  const [colSelectedIds, setColSelectedIds] = useState<string[]>([]);

  // Audio & Video Media Lesson Publisher state
  const [mediaKind, setMediaKind] = useState<'audio' | 'video'>('audio');
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaSubject, setMediaSubject] = useState('Physics');
  const [mediaDesc, setMediaDesc] = useState('');
  const [mediaUrl, setMediaUrl] = useState('procedural://tts-narration');
  const [mediaTranscript, setMediaTranscript] = useState('');
  const [mediaChapterTitle, setMediaChapterTitle] = useState('Introduction & Core Principles');
  const [mediaLicense, setMediaLicense] = useState<LicenseId>('CC-BY-4.0');
  const [playingMediaId, setPlayingMediaId] = useState<string | null>(null);

  // Institution Workspaces & Branding state
  const [instName, setInstName] = useState('');
  const [instDesc, setInstDesc] = useState('');
  const [selectedInstId, setSelectedInstId] = useState('');
  const [memberUid, setMemberUid] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<InstitutionRole>('instructor');
  const [brandOrgName, setBrandOrgName] = useState('');
  const [brandTagline, setBrandTagline] = useState('');
  const [brandPrimary, setBrandPrimary] = useState('#1d4ed8');
  const [brandAccent, setBrandAccent] = useState('#0284c7');
  const [brandNotice, setBrandNotice] = useState('');

  // Creator Profile state
  const [creatorName, setCreatorName] = useState(userProfile?.displayName || '');
  const [creatorHeadline, setCreatorHeadline] = useState('');
  const [creatorCredentials, setCreatorCredentials] = useState('');
  const [creatorSubjects, setCreatorSubjects] = useState('');
  const [creatorBio, setCreatorBio] = useState('');
  const [creatorWebsite, setCreatorWebsite] = useState('');
  const [creatorLicense, setCreatorLicense] = useState<LicenseId>('CC-BY-4.0');

  const refreshFromServer = async (notice?: string) => {
    try {
      const data = await fetchPublishingStateApi();
      setSnapshot(data.snapshot);
      setLicenses(data.licenses);
      await persistPublishingStateEverywhere(uid, data.snapshot);
      if (notice) setBanner({ kind: 'ok', text: notice });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to sync publishing workspace.',
      });
    }
  };

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void (async () => {
      try {
        const serverData = await fetchPublishingStateApi();
        if (!cancelled) {
          setSnapshot(serverData.snapshot);
          setLicenses(serverData.licenses);
          setCreatorName(serverData.snapshot.creatorProfile.displayName);
          setCreatorHeadline(serverData.snapshot.creatorProfile.headline);
          setCreatorCredentials(serverData.snapshot.creatorProfile.credentials);
          setCreatorSubjects(serverData.snapshot.creatorProfile.subjects.join(', '));
          setCreatorBio(serverData.snapshot.creatorProfile.bio);
          setCreatorWebsite(serverData.snapshot.creatorProfile.websiteUrl || '');
          setCreatorLicense(serverData.snapshot.creatorProfile.defaultLicenseId);
          if (serverData.snapshot.institutions[0]) {
            setSelectedInstId(serverData.snapshot.institutions[0].id);
          }
          await persistPublishingStateEverywhere(uid, serverData.snapshot);
        }
      } catch {
        if (uid) {
          const cloud = await hydratePublishingStateFromCloud(uid);
          if (cloud && !cancelled) setSnapshot(cloud);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [uid]);

  const activeInst = useMemo(
    () =>
      snapshot?.institutions.find((i) => i.id === selectedInstId) ||
      snapshot?.institutions[0] ||
      null,
    [snapshot?.institutions, selectedInstId]
  );

  useEffect(() => {
    if (activeInst) {
      setBrandOrgName(activeInst.branding.organizationName);
      setBrandTagline(activeInst.branding.tagline);
      setBrandPrimary(activeInst.branding.primaryColor);
      setBrandAccent(activeInst.branding.accentColor);
      setBrandNotice(activeInst.branding.headerNotice);
    }
  }, [activeInst?.id]);

  const filteredMarketplace = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.marketplace.filter((item) => {
      if (typeFilter !== 'all' && item.entityType !== typeFilter) return false;
      if (licenseFilter !== 'all' && item.licenseId !== licenseFilter) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.subject.toLowerCase().includes(q) ||
          item.creatorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [snapshot, searchQuery, typeFilter, licenseFilter]);

  const selectedCourse = useMemo(
    () =>
      snapshot?.courses.find((c) => c.id === selectedCourseId) || snapshot?.courses[0] || null,
    [snapshot?.courses, selectedCourseId]
  );

  const toggleMediaNarration = (id: string, transcript: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setBanner({ kind: 'err', text: 'Speech playback is unavailable in this browser.' });
      return;
    }
    window.speechSynthesis.cancel();
    if (playingMediaId === id) {
      setPlayingMediaId(null);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(transcript.slice(0, 1200));
    utterance.onend = () => setPlayingMediaId(null);
    utterance.onerror = () => setPlayingMediaId(null);
    setPlayingMediaId(id);
    window.speechSynthesis.speak(utterance);
  };

  const tabs: Array<{
    id: PublishingSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'marketplace', label: 'Public Marketplace', icon: Globe },
    { id: 'courses', label: 'Course & Lesson Studio', icon: BookOpen },
    { id: 'paths_collections', label: 'Paths & Collections', icon: GitBranch },
    { id: 'media', label: 'Audio & Video Publishing', icon: Headphones },
    { id: 'institutions', label: 'Institutions & Branding', icon: Building2 },
    { id: 'creator', label: 'Creator Profile & Licenses', icon: UserCheck },
  ];

  const handleWorkflowAction = async (
    entityType: PublishableEntityType,
    entityId: string,
    action: WorkflowAction
  ) => {
    try {
      await transitionWorkflowApi(entityType, entityId, action);
      await refreshFromServer(`Updated workflow state (${action.replace(/_/g, ' ')}).`);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Workflow transition blocked.',
      });
    }
  };

  if (isLoading && !snapshot) {
    return (
      <div className="max-w-6xl mx-auto py-16 text-center text-sm">
        Loading Creator &amp; Publishing Ecosystem...
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <header
        className="p-6 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <div className="space-y-1.5">
          <div
            className="flex items-center gap-2 text-xs font-medium"
            style={{ color: 'var(--qm-text-secondary)' }}
          >
            <span>Educator Studio</span>
            <span aria-hidden="true">·</span>
            <span>Structured Publishing Workflow</span>
            <span aria-hidden="true">·</span>
            <span>Isolated Institutions</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Creator, Course &amp; Publishing Ecosystem
          </h1>
          <p className="text-sm max-w-2xl" style={{ color: 'var(--qm-text-secondary)' }}>
            Author multi-module courses, learning paths, audio/video lessons, and curated resource
            collections with verifiable licensing, prerequisite rules, and isolated institutional
            workspaces. Link quizzes directly from Quiz Creator without duplication.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenQuizCreator && (
            <button
              type="button"
              onClick={onOpenQuizCreator}
              className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              Open Quiz Creator
            </button>
          )}
        </div>
      </header>

      {banner && (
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
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs opacity-75 hover:opacity-100 cursor-pointer whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Publishing ecosystem sections"
        className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl border"
        style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(t.id)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={
                active
                  ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                  : { color: 'var(--qm-text-secondary)' }
              }
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PUBLIC RESOURCE MARKETPLACE */}
      {subTab === 'marketplace' && snapshot && (
        <div className="space-y-6">
          <div
            className="p-4 rounded-2xl border flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center gap-2 flex-1 px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
              <Search className="w-4 h-4 opacity-60 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search published courses, paths, audio/video lessons, creators..."
                className="w-full bg-transparent text-xs focus:outline-none"
                style={{ color: 'var(--qm-text)' }}
              />
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as PublishableEntityType | 'all')}
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="all">All Resource Types</option>
                <option value="course">Courses</option>
                <option value="learning_path">Learning Paths</option>
                <option value="audio_lesson">Audio Lessons</option>
                <option value="video_lesson">Video Lessons</option>
                <option value="collection">Collections</option>
              </select>

              <select
                value={licenseFilter}
                onChange={(e) => setLicenseFilter(e.target.value as LicenseId | 'all')}
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="all">All Licenses</option>
                {licenses.map((lic) => (
                  <option key={lic.id} value={lic.id}>
                    {lic.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMarketplace.map((item) => {
              const isBookmarked = snapshot.bookmarkedResourceIds.includes(item.id);
              const enrollment =
                item.entityType === 'course'
                  ? snapshot.enrollments.find((e) => e.courseId === item.id)
                  : undefined;

              return (
                <article
                  key={`${item.entityType}_${item.id}`}
                  className="p-5 rounded-2xl border flex flex-col justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <div className="space-y-2">
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: 'var(--qm-text-secondary)' }}
                    >
                      <span>{item.entityType.replace(/_/g, ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">v{item.version}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.licenseId}</span>
                    </div>

                    <h2 className="text-base font-extrabold leading-snug">{item.title}</h2>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
                      {item.summary}
                    </p>

                    <div
                      className="text-xs space-y-1 pt-1"
                      style={{ color: 'var(--qm-text-secondary)' }}
                    >
                      <div>
                        By {item.creatorName} · {item.itemCountLabel}
                      </div>
                      {item.attributions.length > 0 && (
                        <div>
                          Attribution:{' '}
                          {item.attributions
                            .map((a) => `${a.originalAuthor} (${a.licenseId})`)
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    className="pt-3 border-t flex flex-wrap items-center gap-2 text-xs"
                    style={{ borderColor: 'var(--qm-border)' }}
                  >
                    {item.entityType === 'course' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await enrollInCourseApi(item.id);
                            await refreshFromServer(`Enrolled in "${item.title}".`);
                            setSelectedCourseId(item.id);
                            setSubTab('courses');
                          } catch (err) {
                            setBanner({
                              kind: 'err',
                              text: err instanceof Error ? err.message : 'Unable to enroll.',
                            });
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-xl font-bold cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--qm-button)',
                          color: 'var(--qm-button-ink)',
                        }}
                      >
                        {enrollment ? `Enrolled (${enrollment.progressPct}%)` : 'Enroll & Study'}
                      </button>
                    )}

                    {item.entityType === 'course' && item.allowsDerivatives && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const forked = await forkCourseApi(item.id);
                            await refreshFromServer(
                              `Adapted "${item.title}" as "${forked.title}" preserving original attribution.`
                            );
                            setSelectedCourseId(forked.id);
                            setSubTab('courses');
                          } catch (err) {
                            setBanner({
                              kind: 'err',
                              text: err instanceof Error ? err.message : 'Unable to adapt resource.',
                            });
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl border font-semibold cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--qm-surface)',
                          borderColor: 'var(--qm-border)',
                        }}
                      >
                        Adapt Copy
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={async () => {
                        const updatedBookmarks = await toggleBookmarkApi(item.id);
                        setSnapshot((prev) =>
                          prev ? { ...prev, bookmarkedResourceIds: updatedBookmarks } : prev
                        );
                      }}
                      className="px-3 py-1.5 rounded-xl border font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                      }}
                    >
                      {isBookmarked ? 'Bookmarked' : 'Bookmark'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setReportTarget({
                          entityType: item.entityType,
                          entityId: item.id,
                          title: item.title,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border font-medium cursor-pointer ml-auto"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text-secondary)',
                      }}
                    >
                      <Flag className="w-3 h-3" />
                      <span>Report</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {reportTarget && (
            <div
              className="p-5 rounded-2xl border space-y-3 text-xs"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <div className="font-bold text-sm">
                Report Content Issue: {reportTarget.title}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as ModerationReportReason)}
                  className="px-3 py-2 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="inaccurate_content">Factual / Educational Inaccuracy</option>
                  <option value="plagiarism_attribution">Missing Creator Attribution</option>
                  <option value="license_violation">License Terms Violation</option>
                  <option value="broken_media">Broken Audio / Video Resource</option>
                  <option value="inappropriate">Inappropriate Content</option>
                </select>
                <input
                  type="text"
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe the issue clearly for moderators..."
                  className="px-3 py-2 rounded-xl border"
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
                  onClick={async () => {
                    try {
                      await reportMarketplaceResourceApi({
                        entityType: reportTarget.entityType,
                        entityId: reportTarget.entityId,
                        reason: reportReason,
                        details: reportDetails,
                      });
                      setReportTarget(null);
                      setReportDetails('');
                      await refreshFromServer('Moderation report submitted for review.');
                    } catch (err) {
                      setBanner({
                        kind: 'err',
                        text: err instanceof Error ? err.message : 'Unable to submit report.',
                      });
                    }
                  }}
                  className="px-4 py-2 rounded-xl font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                >
                  Submit Report
                </button>
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="px-4 py-2 rounded-xl border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COURSE BUILDER, LESSON EDITOR, PREREQUISITES & WORKFLOW */}
      {subTab === 'courses' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Create New Course Form */}
          <div
            className="p-5 rounded-2xl border space-y-3 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Course Builder</h2>
            <p style={{ color: 'var(--qm-text-secondary)' }}>
              Build structured modules with prerequisite sequencing, licensing, and attribution.
            </p>

            <input
              type="text"
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              placeholder="Course Title"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={courseSubtitle}
              onChange={(e) => setCourseSubtitle(e.target.value)}
              placeholder="Course Subtitle"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <textarea
              rows={3}
              value={courseDescription}
              onChange={(e) => setCourseDescription(e.target.value)}
              placeholder="Course learning outcomes and overview..."
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={courseSubject}
                onChange={(e) => setCourseSubject(e.target.value)}
                placeholder="Subject"
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <select
                value={courseLevel}
                onChange={(e) =>
                  setCourseLevel(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')
                }
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>

            <select
              value={courseLicense}
              onChange={(e) => setCourseLicense(e.target.value as LicenseId)}
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              {licenses.map((l) => (
                <option key={l.id} value={l.id}>
                  License: {l.id} — {l.name}
                </option>
              ))}
            </select>

            <select
              value={courseInstitutionId}
              onChange={(e) => setCourseInstitutionId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <option value="">Public Marketplace (Independent Creator)</option>
              {snapshot.institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  Institution Only: {inst.name}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={coursePrereqId}
                onChange={(e) => setCoursePrereqId(e.target.value)}
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="">No Prerequisite Course</option>
                {snapshot.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    Prereq: {c.title}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                max={100}
                value={coursePrereqMinPct}
                onChange={(e) => setCoursePrereqMinPct(Number(e.target.value))}
                placeholder="Min % Complete"
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={courseAttrAuthor}
                onChange={(e) => setCourseAttrAuthor(e.target.value)}
                placeholder="Attribution Author"
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <input
                type="url"
                value={courseAttrUrl}
                onChange={(e) => setCourseAttrUrl(e.target.value)}
                placeholder="Source URL (https://...)"
                className="px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  const created = await createCourseApi({
                    title: courseTitle,
                    subtitle: courseSubtitle,
                    description: courseDescription,
                    subject: courseSubject,
                    level: courseLevel,
                    licenseId: courseLicense,
                    institutionId: courseInstitutionId || undefined,
                    visibility: courseInstitutionId ? 'institution_only' : 'public_marketplace',
                    prerequisites: {
                      requiredCourseIds: coursePrereqId ? [coursePrereqId] : [],
                      minPrerequisiteCompletionPct: coursePrereqMinPct,
                      enforceStrictSequence: Boolean(coursePrereqId),
                    },
                    attributions: courseAttrAuthor
                      ? [
                          {
                            originalAuthor: courseAttrAuthor,
                            originalTitle: courseTitle || 'Source Material',
                            sourceUrl: courseAttrUrl || undefined,
                            licenseId: courseLicense,
                          },
                        ]
                      : undefined,
                  });
                  setCourseTitle('');
                  setCourseSubtitle('');
                  setCourseDescription('');
                  setSelectedCourseId(created.id);
                  await refreshFromServer(`Created course "${created.title}" in Draft state.`);
                } catch (err) {
                  setBanner({
                    kind: 'err',
                    text: err instanceof Error ? err.message : 'Unable to create course.',
                  });
                }
              }}
              className="w-full py-2.5 rounded-xl font-bold cursor-pointer flex items-center justify-center gap-1.5"
              style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
            >
              <Plus className="w-4 h-4" />
              <span>Create Draft Course</span>
            </button>
          </div>

          {/* Course List + Lesson Editor + Workflow + Enrollment */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap gap-2">
              {snapshot.courses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCourseId(c.id)}
                  className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      selectedCourse?.id === c.id ? 'var(--qm-button)' : 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                    color: selectedCourse?.id === c.id ? 'var(--qm-button-ink)' : 'var(--qm-text)',
                  }}
                >
                  {c.title} ({c.status})
                </button>
              ))}
            </div>

            {selectedCourse && (
              <div
                className="p-5 rounded-2xl border space-y-5"
                style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div
                      className="text-xs flex flex-wrap gap-2"
                      style={{ color: 'var(--qm-text-secondary)' }}
                    >
                      <span>Status: {selectedCourse.status.toUpperCase()}</span>
                      <span>·</span>
                      <span>v{selectedCourse.version}</span>
                      <span>·</span>
                      <span>{selectedCourse.licenseId}</span>
                      <span>·</span>
                      <span>
                        {selectedCourse.institutionId
                          ? 'Institution Workspace Only'
                          : 'Public Marketplace'}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold">{selectedCourse.title}</h3>
                    <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                      {selectedCourse.description}
                    </p>
                  </div>

                  {/* Workflow State Machine Controls */}
                  <div className="flex flex-wrap gap-2">
                    {getAvailableWorkflowActions(selectedCourse.status).map((wf) => (
                      <button
                        key={wf.action}
                        type="button"
                        onClick={() =>
                          void handleWorkflowAction('course', selectedCourse.id, wf.action)
                        }
                        className="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--qm-button)',
                          color: 'var(--qm-button-ink)',
                          borderColor: 'var(--qm-border)',
                        }}
                      >
                        {wf.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Course Lessons & Enrollment Progress */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>
                      Modules &amp; Lessons (
                      {selectedCourse.modules.reduce((acc, m) => acc + m.lessons.length, 0)} total)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await enrollInCourseApi(selectedCourse.id);
                          await refreshFromServer(`Enrolled in "${selectedCourse.title}".`);
                        } catch (err) {
                          setBanner({
                            kind: 'err',
                            text: err instanceof Error ? err.message : 'Enrollment blocked.',
                          });
                        }
                      }}
                      className="px-3 py-1 rounded-lg border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                      }}
                    >
                      Enroll / Check Progress
                    </button>
                  </div>

                  {selectedCourse.modules.map((mod) => (
                    <div
                      key={mod.id}
                      className="p-3.5 rounded-xl border space-y-2 text-xs"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                      }}
                    >
                      <div className="font-bold">{mod.title}</div>
                      {mod.lessons.length === 0 ? (
                        <div style={{ color: 'var(--qm-text-secondary)' }}>
                          No lessons added yet. Use the Lesson Editor below.
                        </div>
                      ) : (
                        mod.lessons.map((les) => {
                          const enrollment = snapshot.enrollments.find(
                            (e) => e.courseId === selectedCourse.id
                          );
                          const completed = enrollment?.completedLessonIds.includes(les.id);
                          const matchedQuiz = customQuizzes.find(
                            (q) => q.quiz_title === les.linkedQuizTitle
                          );
                          return (
                            <div
                              key={les.id}
                              className="p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2"
                              style={{
                                backgroundColor: 'var(--qm-card)',
                                borderColor: 'var(--qm-border)',
                              }}
                            >
                              <div>
                                <div className="font-semibold">
                                  {les.title} · {les.lessonType} ({les.estimatedMinutes} min)
                                </div>
                                {les.linkedQuizTitle && (
                                  <div style={{ color: 'var(--qm-text-secondary)' }}>
                                    Linked Quiz: {les.linkedQuizTitle}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {matchedQuiz && onStartLinkedQuiz && (
                                  <button
                                    type="button"
                                    onClick={() => onStartLinkedQuiz(matchedQuiz)}
                                    className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                                    style={{
                                      backgroundColor: 'var(--qm-surface)',
                                      borderColor: 'var(--qm-border)',
                                    }}
                                  >
                                    Play Linked Quiz
                                  </button>
                                )}
                                {enrollment && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await completeCourseLessonApi(
                                        selectedCourse.id,
                                        les.id,
                                        90
                                      );
                                      await refreshFromServer('Updated lesson completion progress.');
                                    }}
                                    className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                                    style={{
                                      backgroundColor: completed
                                        ? 'var(--qm-button)'
                                        : 'var(--qm-surface)',
                                      color: completed
                                        ? 'var(--qm-button-ink)'
                                        : 'var(--qm-text)',
                                      borderColor: 'var(--qm-border)',
                                    }}
                                  >
                                    {completed ? 'Completed' : 'Mark Complete'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  ))}
                </div>

                {/* Lesson Editor */}
                <div
                  className="p-4 rounded-xl border space-y-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  <div className="font-bold">Lesson Editor (Add Lesson to Course)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={lessonTitle}
                      onChange={(e) => setLessonTitle(e.target.value)}
                      placeholder="Lesson Title"
                      className="px-3 py-2 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    />
                    <select
                      value={lessonType}
                      onChange={(e) =>
                        setLessonType(
                          e.target.value as 'reading' | 'audio' | 'video' | 'quiz_checkpoint'
                        )
                      }
                      className="px-3 py-2 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <option value="reading">Reading Lesson</option>
                      <option value="audio">Audio Lesson</option>
                      <option value="video">Video Lesson</option>
                      <option value="quiz_checkpoint">Linked Quiz Checkpoint</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={lessonSummary}
                    onChange={(e) => setLessonSummary(e.target.value)}
                    placeholder="Lesson summary"
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                  <textarea
                    rows={2}
                    value={lessonMarkdown}
                    onChange={(e) => setLessonMarkdown(e.target.value)}
                    placeholder="Lesson content (Markdown / explanations)"
                    className="w-full px-3 py-2 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={lessonLinkedQuizTitle}
                      onChange={(e) => setLessonLinkedQuizTitle(e.target.value)}
                      placeholder="Optional existing Quiz title to link"
                      className="flex-1 px-3 py-2 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await addLessonToCourseApi(selectedCourse.id, {
                            title: lessonTitle,
                            lessonType,
                            summary: lessonSummary,
                            contentMarkdown: lessonMarkdown,
                            linkedQuizTitle: lessonLinkedQuizTitle || undefined,
                          });
                          setLessonTitle('');
                          setLessonSummary('');
                          setLessonMarkdown('');
                          setLessonLinkedQuizTitle('');
                          await refreshFromServer('Added lesson to course.');
                        } catch (err) {
                          setBanner({
                            kind: 'err',
                            text: err instanceof Error ? err.message : 'Unable to add lesson.',
                          });
                        }
                      }}
                      className="px-4 py-2 rounded-xl font-bold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--qm-button)',
                        color: 'var(--qm-button-ink)',
                      }}
                    >
                      Save Lesson
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LEARNING PATHS & RESOURCE COLLECTIONS */}
      {subTab === 'paths_collections' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Learning Path Publisher */}
          <div
            className="p-5 rounded-2xl border space-y-4 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Learning Path Publishing</h2>
              <p style={{ color: 'var(--qm-text-secondary)' }}>
                Sequence multiple courses into an ordered mastery pathway.
              </p>
            </div>

            <input
              type="text"
              value={pathTitle}
              onChange={(e) => setPathTitle(e.target.value)}
              placeholder="Learning Path Title"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={pathSubject}
                onChange={(e) => setPathSubject(e.target.value)}
                placeholder="Path Subject (e.g. STEM)"
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <input
                type="text"
                value={pathOutcome}
                onChange={(e) => setPathOutcome(e.target.value)}
                placeholder="Target competency outcome"
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
            </div>
            <textarea
              rows={2}
              value={pathDesc}
              onChange={(e) => setPathDesc(e.target.value)}
              placeholder="Path description..."
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />

            <div className="space-y-1.5">
              <div className="font-semibold">Select Courses in Sequence:</div>
              {snapshot.courses.map((c) => {
                const checked = pathSelectedCourses.includes(c.id);
                return (
                  <label key={c.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPathSelectedCourses((prev) =>
                          checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                    />
                    <span>{c.title}</span>
                  </label>
                );
              })}
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  await createLearningPathApi({
                    title: pathTitle,
                    description: pathDesc,
                    subject: pathSubject,
                    targetOutcome: pathOutcome || 'Complete sequenced mastery path',
                    steps: pathSelectedCourses.map((cid, idx) => ({
                      courseId: cid,
                      milestoneNote: `Milestone ${idx + 1}`,
                      requiredToAdvance: true,
                    })),
                  });
                  setPathTitle('');
                  setPathDesc('');
                  setPathSelectedCourses([]);
                  await refreshFromServer('Created Learning Path in Draft state.');
                } catch (err) {
                  setBanner({
                    kind: 'err',
                    text: err instanceof Error ? err.message : 'Unable to create Learning Path.',
                  });
                }
              }}
              className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
            >
              Create Learning Path
            </button>

            <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--qm-border)' }}>
              {snapshot.learningPaths.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border space-y-2"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  <div className="font-bold">
                    {p.title} · {p.status} ({p.steps.length} steps)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {getAvailableWorkflowActions(p.status).map((wf) => (
                      <button
                        key={wf.action}
                        type="button"
                        onClick={() =>
                          void handleWorkflowAction('learning_path', p.id, wf.action)
                        }
                        className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--qm-card)',
                          borderColor: 'var(--qm-border)',
                        }}
                      >
                        {wf.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Educational Resource Collections */}
          <div
            className="p-5 rounded-2xl border space-y-4 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Educational Resource Collections</h2>
              <p style={{ color: 'var(--qm-text-secondary)' }}>
                Bundle courses, audio/video lessons, and existing quizzes with collective
                attribution.
              </p>
            </div>

            <input
              type="text"
              value={colTitle}
              onChange={(e) => setColTitle(e.target.value)}
              placeholder="Collection Title"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <textarea
              rows={2}
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              placeholder="Collection summary and curriculum fit..."
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <select
              value={colLicense}
              onChange={(e) => setColLicense(e.target.value as LicenseId)}
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              {licenses.map((l) => (
                <option key={l.id} value={l.id}>
                  Collection License: {l.id}
                </option>
              ))}
            </select>

            <div className="space-y-1.5">
              <div className="font-semibold">Include Published Resources:</div>
              {snapshot.marketplace.map((m) => {
                const checked = colSelectedIds.includes(m.id);
                return (
                  <label key={m.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setColSelectedIds((prev) =>
                          checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                        )
                      }
                    />
                    <span>
                      {m.title} ({m.licenseId})
                    </span>
                  </label>
                );
              })}
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  const items: CollectionResourceItem[] = colSelectedIds
                    .map((id) => snapshot.marketplace.find((m) => m.id === id))
                    .filter((m): m is NonNullable<typeof m> => Boolean(m))
                    .map((m) => ({
                      itemType:
                        m.entityType === 'audio_lesson'
                          ? 'audio_lesson'
                          : m.entityType === 'video_lesson'
                          ? 'video_lesson'
                          : 'course',
                      itemId: m.id,
                      title: m.title,
                      licenseId: m.licenseId,
                      attributionAuthor: m.creatorName,
                    }));
                  await createCollectionApi({
                    title: colTitle,
                    description: colDesc,
                    licenseId: colLicense,
                    items,
                  });
                  setColTitle('');
                  setColDesc('');
                  setColSelectedIds([]);
                  await refreshFromServer('Created Resource Collection in Draft state.');
                } catch (err) {
                  setBanner({
                    kind: 'err',
                    text: err instanceof Error ? err.message : 'Unable to create collection.',
                  });
                }
              }}
              className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
            >
              Create Resource Collection
            </button>

            <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--qm-border)' }}>
              {snapshot.collections.map((col) => (
                <div
                  key={col.id}
                  className="p-3 rounded-xl border space-y-2"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  <div className="font-bold">
                    {col.title} · {col.status} ({col.items.length} items)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {getAvailableWorkflowActions(col.status).map((wf) => (
                      <button
                        key={wf.action}
                        type="button"
                        onClick={() =>
                          void handleWorkflowAction('collection', col.id, wf.action)
                        }
                        className="px-2.5 py-1 rounded-lg border font-semibold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--qm-card)',
                          borderColor: 'var(--qm-border)',
                        }}
                      >
                        {wf.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AUDIO & VIDEO LESSON PUBLISHING */}
      {subTab === 'media' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div
            className="p-5 rounded-2xl border space-y-3 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Publish Audio or Video Lesson</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMediaKind('audio')}
                className="flex-1 py-2 rounded-xl border font-bold cursor-pointer"
                style={
                  mediaKind === 'audio'
                    ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                    : { backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }
                }
              >
                Audio Lesson
              </button>
              <button
                type="button"
                onClick={() => setMediaKind('video')}
                className="flex-1 py-2 rounded-xl border font-bold cursor-pointer"
                style={
                  mediaKind === 'video'
                    ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                    : { backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }
                }
              >
                Video Lesson
              </button>
            </div>

            <input
              type="text"
              value={mediaTitle}
              onChange={(e) => setMediaTitle(e.target.value)}
              placeholder="Lesson Title"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={mediaSubject}
              onChange={(e) => setMediaSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={mediaDesc}
              onChange={(e) => setMediaDesc(e.target.value)}
              placeholder="Short lesson description"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="Media URL (https://... or procedural://tts-narration)"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={mediaChapterTitle}
              onChange={(e) => setMediaChapterTitle(e.target.value)}
              placeholder="Primary Chapter Marker Title"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <textarea
              rows={3}
              value={mediaTranscript}
              onChange={(e) => setMediaTranscript(e.target.value)}
              placeholder="Transcript / narrated script & captions..."
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <select
              value={mediaLicense}
              onChange={(e) => setMediaLicense(e.target.value as LicenseId)}
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              {licenses.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={async () => {
                try {
                  await createMediaLessonApi({
                    mediaKind,
                    title: mediaTitle,
                    subject: mediaSubject,
                    description: mediaDesc || `${mediaKind} lesson covering ${mediaSubject}`,
                    mediaUrl,
                    transcript: mediaTranscript,
                    chapters: [{ title: mediaChapterTitle, startSeconds: 0 }],
                    licenseId: mediaLicense,
                  });
                  setMediaTitle('');
                  setMediaTranscript('');
                  await refreshFromServer(`Created ${mediaKind} lesson draft.`);
                } catch (err) {
                  setBanner({
                    kind: 'err',
                    text: err instanceof Error ? err.message : 'Unable to create media lesson.',
                  });
                }
              }}
              className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
            >
              Create Media Lesson Draft
            </button>
          </div>

          <div className="lg:col-span-2 space-y-3">
            {snapshot.mediaLessons.map((m) => {
              const entityType: PublishableEntityType =
                m.mediaKind === 'audio' ? 'audio_lesson' : 'video_lesson';
              const isPlaying = playingMediaId === m.id;
              return (
                <div
                  key={m.id}
                  className="p-4 rounded-2xl border space-y-2.5 text-xs"
                  style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      {m.mediaKind === 'audio' ? (
                        <Headphones className="w-4 h-4" />
                      ) : (
                        <Video className="w-4 h-4" />
                      )}
                      <span>{m.title}</span>
                    </div>
                    <span className="font-mono">
                      {m.status.toUpperCase()} · {m.licenseId}
                    </span>
                  </div>
                  <p style={{ color: 'var(--qm-text-secondary)' }}>{m.transcript}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleMediaNarration(m.id, m.transcript)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                      }}
                    >
                      {isPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      <span>{isPlaying ? 'Stop Preview' : 'Play Narration Preview'}</span>
                    </button>
                    {getAvailableWorkflowActions(m.status).map((wf) => (
                      <button
                        key={wf.action}
                        type="button"
                        onClick={() => void handleWorkflowAction(entityType, m.id, wf.action)}
                        className="px-3 py-1.5 rounded-xl font-bold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--qm-button)',
                          color: 'var(--qm-button-ink)',
                        }}
                      >
                        {wf.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: INSTITUTION WORKSPACES, BRANDING & MODERATION */}
      {subTab === 'institutions' && snapshot && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create Institution Workspace */}
            <div
              className="p-5 rounded-2xl border space-y-3 text-xs"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <h2 className="text-base font-bold">Isolated Institution Workspaces</h2>
              <p style={{ color: 'var(--qm-text-secondary)' }}>
                Each institution operates in a strictly isolated tenant boundary. Members of one
                institution cannot view or enroll in another institution&apos;s private content.
              </p>

              <input
                type="text"
                value={instName}
                onChange={(e) => setInstName(e.target.value)}
                placeholder="Institution Name (e.g. Horizon Prep Academy)"
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <textarea
                rows={2}
                value={instDesc}
                onChange={(e) => setInstDesc(e.target.value)}
                placeholder="Department or campus scope..."
                className="w-full px-3 py-2 rounded-xl border"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const inst = await createInstitutionApi({
                      name: instName,
                      description: instDesc,
                    });
                    setInstName('');
                    setInstDesc('');
                    setSelectedInstId(inst.id);
                    await refreshFromServer(
                      `Created isolated institution workspace "${inst.name}".`
                    );
                  } catch (err) {
                    setBanner({
                      kind: 'err',
                      text: err instanceof Error ? err.message : 'Unable to create workspace.',
                    });
                  }
                }}
                className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
              >
                Create Institution Workspace
              </button>

              {snapshot.institutions.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="font-semibold">Accessible Workspaces:</div>
                  {snapshot.institutions.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => setSelectedInstId(i.id)}
                      className="w-full px-3 py-2 rounded-xl border text-left font-semibold cursor-pointer"
                      style={
                        activeInst?.id === i.id
                          ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                          : { backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }
                      }
                    >
                      {i.name} ({i.members.length} members)
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Organization Branding & Membership */}
            <div
              className="lg:col-span-2 p-5 rounded-2xl border space-y-4 text-xs"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              {!activeInst ? (
                <div className="py-10 text-center" style={{ color: 'var(--qm-text-secondary)' }}>
                  Create an Institution Workspace to configure isolated organization branding and
                  department roles.
                </div>
              ) : (
                <>
                  {/* Live Branded Portal Header Preview */}
                  <div
                    className="p-4 rounded-xl border flex items-center justify-between gap-4 text-white"
                    style={{
                      backgroundColor: brandPrimary,
                      borderColor: brandAccent,
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center font-extrabold text-sm"
                        style={{ backgroundColor: brandAccent }}
                      >
                        {activeInst.branding.monogram}
                      </div>
                      <div>
                        <div className="font-extrabold text-sm">
                          {brandOrgName || activeInst.name}
                        </div>
                        <div className="text-xs opacity-90">{brandTagline}</div>
                        {brandNotice && <div className="text-[11px] opacity-85 mt-0.5">{brandNotice}</div>}
                      </div>
                    </div>
                    <span className="font-mono text-[11px]">Isolated Tenant</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={brandOrgName}
                      onChange={(e) => setBrandOrgName(e.target.value)}
                      placeholder="Organization Display Name"
                      className="px-3 py-2 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    />
                    <input
                      type="text"
                      value={brandTagline}
                      onChange={(e) => setBrandTagline(e.target.value)}
                      placeholder="Organization Tagline"
                      className="px-3 py-2 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    />
                    <label className="flex items-center gap-2">
                      <span>Primary Color</span>
                      <input
                        type="color"
                        value={brandPrimary}
                        onChange={(e) => setBrandPrimary(e.target.value)}
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      <span>Accent Color</span>
                      <input
                        type="color"
                        value={brandAccent}
                        onChange={(e) => setBrandAccent(e.target.value)}
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await updateInstitutionBrandingApi(activeInst.id, {
                          organizationName: brandOrgName,
                          tagline: brandTagline,
                          primaryColor: brandPrimary,
                          accentColor: brandAccent,
                          headerNotice: brandNotice,
                        });
                        await refreshFromServer('Saved Organization Branding settings.');
                      } catch (err) {
                        setBanner({
                          kind: 'err',
                          text: err instanceof Error ? err.message : 'Unable to update branding.',
                        });
                      }
                    }}
                    className="px-4 py-2 rounded-xl font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                  >
                    Save Organization Branding
                  </button>

                  {/* Member Roster Management */}
                  <div
                    className="pt-4 border-t space-y-2.5"
                    style={{ borderColor: 'var(--qm-border)' }}
                  >
                    <div className="font-bold">Institution Members &amp; Permissions</div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={memberUid}
                        onChange={(e) => setMemberUid(e.target.value)}
                        placeholder="Member User ID"
                        className="px-3 py-2 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--qm-surface)',
                          borderColor: 'var(--qm-border)',
                          color: 'var(--qm-text)',
                        }}
                      />
                      <input
                        type="text"
                        value={memberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        placeholder="Display Name"
                        className="px-3 py-2 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--qm-surface)',
                          borderColor: 'var(--qm-border)',
                          color: 'var(--qm-text)',
                        }}
                      />
                      <select
                        value={memberRole}
                        onChange={(e) => setMemberRole(e.target.value as InstitutionRole)}
                        className="px-3 py-2 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--qm-surface)',
                          borderColor: 'var(--qm-border)',
                          color: 'var(--qm-text)',
                        }}
                      >
                        <option value="instructor">Instructor</option>
                        <option value="reviewer">Reviewer</option>
                        <option value="student">Student</option>
                        <option value="institution_admin">Institution Admin</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await addInstitutionMemberApi(activeInst.id, {
                              uid: memberUid,
                              displayName: memberName || memberUid,
                              role: memberRole,
                            });
                            setMemberUid('');
                            setMemberName('');
                            await refreshFromServer('Added member to institution workspace.');
                          } catch (err) {
                            setBanner({
                              kind: 'err',
                              text: err instanceof Error ? err.message : 'Unable to add member.',
                            });
                          }
                        }}
                        className="px-3 py-2 rounded-xl font-bold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--qm-button)',
                          color: 'var(--qm-button-ink)',
                        }}
                      >
                        Add Member
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Moderation Queue */}
          {snapshot.moderationReports.length > 0 && (
            <div
              className="p-5 rounded-2xl border space-y-3 text-xs"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <h3 className="text-sm font-bold">Content Moderation &amp; Safety Reports</h3>
              {snapshot.moderationReports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  <div>
                    <div className="font-bold">
                      {rep.entityTitle} · {rep.reason.replace(/_/g, ' ')} · {rep.status}
                    </div>
                    <div style={{ color: 'var(--qm-text-secondary)' }}>{rep.details}</div>
                  </div>
                  {rep.status === 'open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await resolveModerationReportApi(
                              rep.id,
                              'takedown',
                              'Unpublished pending attribution/accuracy review'
                            );
                            await refreshFromServer('Moderation takedown executed.');
                          } catch (err) {
                            setBanner({
                              kind: 'err',
                              text: err instanceof Error ? err.message : 'Requires moderator role.',
                            });
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border font-semibold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--qm-card)',
                          borderColor: 'var(--qm-border)',
                        }}
                      >
                        Unpublish Takedown
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: CREATOR PROFILE & LICENSING MATRIX */}
      {subTab === 'creator' && snapshot && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div
            className="p-5 rounded-2xl border space-y-3 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Public Creator Profile</h2>
            <input
              type="text"
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="Educator Display Name"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={creatorHeadline}
              onChange={(e) => setCreatorHeadline(e.target.value)}
              placeholder="Academic Headline"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={creatorCredentials}
              onChange={(e) => setCreatorCredentials(e.target.value)}
              placeholder="Credentials / Department"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="text"
              value={creatorSubjects}
              onChange={(e) => setCreatorSubjects(e.target.value)}
              placeholder="Subjects (comma-separated)"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <input
              type="url"
              value={creatorWebsite}
              onChange={(e) => setCreatorWebsite(e.target.value)}
              placeholder="Website URL (https://...)"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <textarea
              rows={3}
              value={creatorBio}
              onChange={(e) => setCreatorBio(e.target.value)}
              placeholder="Creator bio & teaching approach..."
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            />
            <select
              value={creatorLicense}
              onChange={(e) => setCreatorLicense(e.target.value as LicenseId)}
              aria-label="Default Creator License"
              className="w-full px-3 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              {licenses.map((l) => (
                <option key={l.id} value={l.id}>
                  Default License: {l.id}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={async () => {
                try {
                  await updateCreatorProfileApi({
                    displayName: creatorName,
                    headline: creatorHeadline,
                    credentials: creatorCredentials,
                    subjects: creatorSubjects
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                    websiteUrl: creatorWebsite,
                    bio: creatorBio,
                    defaultLicenseId: creatorLicense,
                  });
                  await refreshFromServer('Updated Creator Profile.');
                } catch (err) {
                  setBanner({
                    kind: 'err',
                    text: err instanceof Error ? err.message : 'Unable to save profile.',
                  });
                }
              }}
              className="w-full py-2.5 rounded-xl font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
            >
              Save Creator Profile
            </button>
          </div>

          <div
            className="p-5 rounded-2xl border space-y-3 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h2 className="text-base font-bold">Resource Licensing &amp; Attribution Matrix</h2>
            <div className="space-y-2">
              {licenses.map((lic) => (
                <div
                  key={lic.id}
                  className="p-3 rounded-xl border space-y-1"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  <div className="font-bold">
                    {lic.id} — {lic.name}
                  </div>
                  <p style={{ color: 'var(--qm-text-secondary)' }}>{lic.shortSummary}</p>
                  <div className="font-mono text-[11px]">
                    Derivatives: {lic.allowsDerivatives ? 'Allowed' : 'Blocked'} · Attribution:{' '}
                    {lic.requiresAttribution ? 'Required' : 'Optional'} · Marketplace:{' '}
                    {lic.publicMarketplaceAllowed ? 'Allowed' : 'Institution Restricted'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
