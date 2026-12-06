import { apiFetch } from '../lib/apiClient';
import {
  fetchPublishingStateFromFirestore,
  savePublishingStateToFirestore,
} from './firestore';
import type {
  CollectionResourceItem,
  ContentAttributionEntry,
  CourseEnrollment,
  CourseLesson,
  CoursePrerequisiteRule,
  CourseRecord,
  CreatorProfile,
  EducationalCollectionRecord,
  InstitutionRole,
  InstitutionWorkspace,
  LearningPathRecord,
  LicenseId,
  MarketplaceFeedItem,
  MediaChapterMarker,
  ModerationReport,
  ModerationReportReason,
  OrganizationBrandingConfig,
  PublishableEntityType,
  PublishedMediaLesson,
  PublishingWorkspaceState,
  ResourceLicenseSpec,
  WorkflowAction,
} from '../types/publishing';

const LOCAL_STORAGE_PREFIX = 'quizme_phase10_publishing_v1_';

async function parseJson<T>(res: Response): Promise<T> {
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

export function savePublishingStateLocally(
  uid: string | undefined,
  state: PublishingWorkspaceState
): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        `${LOCAL_STORAGE_PREFIX}${uid || 'guest'}`,
        JSON.stringify(state)
      );
    }
  } catch {
    // ignore storage errors
  }
}

export function loadPublishingStateLocally(
  uid: string | undefined
): PublishingWorkspaceState | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${uid || 'guest'}`);
    return raw ? (JSON.parse(raw) as PublishingWorkspaceState) : null;
  } catch {
    return null;
  }
}

export async function persistPublishingStateEverywhere(
  uid: string | undefined,
  state: PublishingWorkspaceState
): Promise<void> {
  savePublishingStateLocally(uid, state);
  if (uid) {
    await savePublishingStateToFirestore(uid, state);
  }
}

export async function hydratePublishingStateFromCloud(
  uid: string
): Promise<PublishingWorkspaceState | null> {
  return fetchPublishingStateFromFirestore(uid);
}

export async function fetchPublishingStateApi(): Promise<{
  snapshot: PublishingWorkspaceState;
  licenses: ResourceLicenseSpec[];
}> {
  const res = await apiFetch('/api/v1/publishing/state');
  return parseJson(res);
}

export async function fetchMarketplaceFeedApi(params?: {
  q?: string;
  entityType?: PublishableEntityType | 'all';
  licenseId?: LicenseId | 'all';
}): Promise<MarketplaceFeedItem[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.entityType && params.entityType !== 'all') qs.set('entityType', params.entityType);
  if (params?.licenseId && params.licenseId !== 'all') qs.set('licenseId', params.licenseId);
  const res = await apiFetch(`/api/v1/publishing/marketplace?${qs.toString()}`);
  const data = await parseJson<{ items: MarketplaceFeedItem[] }>(res);
  return data.items;
}

export async function updateCreatorProfileApi(
  patch: Partial<CreatorProfile>
): Promise<CreatorProfile> {
  const res = await apiFetch('/api/v1/publishing/creator-profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ profile: CreatorProfile }>(res);
  return data.profile;
}

export async function createCourseApi(input: {
  title: string;
  subtitle?: string;
  description: string;
  subject: string;
  level?: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedHours?: number;
  tags?: string[];
  institutionId?: string;
  visibility?: 'public_marketplace' | 'institution_only' | 'unlisted';
  licenseId?: LicenseId;
  attributions?: Array<Partial<ContentAttributionEntry>>;
  prerequisites?: Partial<CoursePrerequisiteRule>;
  modules?: Array<{
    title: string;
    description?: string;
    lessons?: Array<Partial<CourseLesson>>;
  }>;
}): Promise<CourseRecord> {
  const res = await apiFetch('/api/v1/publishing/courses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ course: CourseRecord }>(res);
  return data.course;
}

export async function addLessonToCourseApi(
  courseId: string,
  lesson: Partial<CourseLesson> & { moduleId?: string; title: string }
): Promise<CourseRecord> {
  const res = await apiFetch(`/api/v1/publishing/courses/${encodeURIComponent(courseId)}/lessons`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lesson),
  });
  const data = await parseJson<{ course: CourseRecord }>(res);
  return data.course;
}

export async function createLearningPathApi(input: {
  title: string;
  description: string;
  subject: string;
  targetOutcome: string;
  weeklyHoursRecommended?: number;
  institutionId?: string;
  visibility?: 'public_marketplace' | 'institution_only';
  licenseId?: LicenseId;
  attributions?: Array<Partial<ContentAttributionEntry>>;
  steps: Array<{ courseId: string; milestoneNote?: string; requiredToAdvance?: boolean }>;
}): Promise<LearningPathRecord> {
  const res = await apiFetch('/api/v1/publishing/learning-paths', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ learningPath: LearningPathRecord }>(res);
  return data.learningPath;
}

export async function createMediaLessonApi(input: {
  mediaKind: 'audio' | 'video';
  title: string;
  subject: string;
  description: string;
  mediaUrl?: string;
  durationSeconds?: number;
  transcript: string;
  chapters?: Array<Partial<MediaChapterMarker>>;
  linkedQuizId?: string;
  linkedQuizTitle?: string;
  institutionId?: string;
  visibility?: 'public_marketplace' | 'institution_only';
  licenseId?: LicenseId;
  attributions?: Array<Partial<ContentAttributionEntry>>;
}): Promise<PublishedMediaLesson> {
  const res = await apiFetch('/api/v1/publishing/media-lessons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ mediaLesson: PublishedMediaLesson }>(res);
  return data.mediaLesson;
}

export async function createCollectionApi(input: {
  title: string;
  description: string;
  institutionId?: string;
  visibility?: 'public_marketplace' | 'institution_only';
  licenseId?: LicenseId;
  attributions?: Array<Partial<ContentAttributionEntry>>;
  items: CollectionResourceItem[];
}): Promise<EducationalCollectionRecord> {
  const res = await apiFetch('/api/v1/publishing/collections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ collection: EducationalCollectionRecord }>(res);
  return data.collection;
}

export async function transitionWorkflowApi(
  entityType: PublishableEntityType,
  entityId: string,
  action: WorkflowAction,
  note?: string
): Promise<CourseRecord | LearningPathRecord | PublishedMediaLesson | EducationalCollectionRecord> {
  const res = await apiFetch(
    `/api/v1/publishing/workflow/${encodeURIComponent(entityType)}/${encodeURIComponent(
      entityId
    )}/transition`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, note }),
    }
  );
  const data = await parseJson<{
    resource: CourseRecord | LearningPathRecord | PublishedMediaLesson | EducationalCollectionRecord;
  }>(res);
  return data.resource;
}

export async function forkCourseApi(
  courseId: string,
  targetInstitutionId?: string
): Promise<CourseRecord> {
  const res = await apiFetch(`/api/v1/publishing/courses/${encodeURIComponent(courseId)}/fork`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetInstitutionId }),
  });
  const data = await parseJson<{ course: CourseRecord }>(res);
  return data.course;
}

export async function enrollInCourseApi(courseId: string): Promise<CourseEnrollment> {
  const res = await apiFetch(`/api/v1/publishing/courses/${encodeURIComponent(courseId)}/enroll`, {
    method: 'POST',
  });
  const data = await parseJson<{ enrollment: CourseEnrollment }>(res);
  return data.enrollment;
}

export async function completeCourseLessonApi(
  courseId: string,
  lessonId: string,
  quizScorePct?: number
): Promise<CourseEnrollment> {
  const res = await apiFetch(
    `/api/v1/publishing/courses/${encodeURIComponent(courseId)}/progress`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonId, quizScorePct }),
    }
  );
  const data = await parseJson<{ enrollment: CourseEnrollment }>(res);
  return data.enrollment;
}

export async function toggleBookmarkApi(resourceId: string): Promise<string[]> {
  const res = await apiFetch(`/api/v1/publishing/bookmarks/${encodeURIComponent(resourceId)}`, {
    method: 'POST',
  });
  const data = await parseJson<{ bookmarkedResourceIds: string[] }>(res);
  return data.bookmarkedResourceIds;
}

export async function reportMarketplaceResourceApi(input: {
  entityType: PublishableEntityType;
  entityId: string;
  reason: ModerationReportReason;
  details: string;
}): Promise<ModerationReport> {
  const res = await apiFetch('/api/v1/publishing/moderation/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ report: ModerationReport }>(res);
  return data.report;
}

export async function resolveModerationReportApi(
  reportId: string,
  decision: 'dismiss' | 'request_changes' | 'takedown',
  resolutionNote: string
): Promise<ModerationReport> {
  const res = await apiFetch(
    `/api/v1/publishing/moderation/${encodeURIComponent(reportId)}/resolve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, resolutionNote }),
    }
  );
  const data = await parseJson<{ report: ModerationReport }>(res);
  return data.report;
}

export async function createInstitutionApi(input: {
  name: string;
  slug?: string;
  description?: string;
  branding?: Partial<OrganizationBrandingConfig>;
}): Promise<InstitutionWorkspace> {
  const res = await apiFetch('/api/v1/publishing/institutions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJson<{ institution: InstitutionWorkspace }>(res);
  return data.institution;
}

export async function addInstitutionMemberApi(
  institutionId: string,
  member: { uid: string; displayName: string; role: InstitutionRole }
): Promise<InstitutionWorkspace> {
  const res = await apiFetch(
    `/api/v1/publishing/institutions/${encodeURIComponent(institutionId)}/members`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(member),
    }
  );
  const data = await parseJson<{ institution: InstitutionWorkspace }>(res);
  return data.institution;
}

export async function updateInstitutionBrandingApi(
  institutionId: string,
  branding: Partial<OrganizationBrandingConfig>
): Promise<InstitutionWorkspace> {
  const res = await apiFetch(
    `/api/v1/publishing/institutions/${encodeURIComponent(institutionId)}/branding`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(branding),
    }
  );
  const data = await parseJson<{ institution: InstitutionWorkspace }>(res);
  return data.institution;
}
