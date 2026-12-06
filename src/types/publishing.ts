export type PublicationStatus =
  | 'draft'
  | 'review'
  | 'approved'
  | 'published'
  | 'updated'
  | 'unpublished';

export type WorkflowAction =
  | 'submit_review'
  | 'approve'
  | 'request_changes'
  | 'publish'
  | 'mark_updated'
  | 'unpublish'
  | 'reopen_draft';

export type PublishableEntityType =
  | 'course'
  | 'learning_path'
  | 'audio_lesson'
  | 'video_lesson'
  | 'collection';

export type LicenseId =
  | 'CC-BY-4.0'
  | 'CC-BY-SA-4.0'
  | 'CC-BY-NC-4.0'
  | 'CC-BY-ND-4.0'
  | 'CC0-1.0'
  | 'MIT-EDU'
  | 'ALL-RIGHTS-RESERVED'
  | 'INSTITUTION-INTERNAL';

export interface ResourceLicenseSpec {
  id: LicenseId;
  name: string;
  shortSummary: string;
  allowsDerivatives: boolean;
  allowsCommercialUse: boolean;
  requiresAttribution: boolean;
  requiresShareAlike: boolean;
  publicMarketplaceAllowed: boolean;
}

export interface ContentAttributionEntry {
  id: string;
  originalAuthor: string;
  originalTitle: string;
  sourceUrl?: string;
  licenseId: LicenseId;
  modifiedByCreator: boolean;
  notes?: string;
  addedAt: string;
}

export interface LessonResourceAttachment {
  id: string;
  label: string;
  kind: 'link' | 'quiz_reference' | 'study_note' | 'dataset';
  urlOrRefId: string;
}

export interface CourseLesson {
  id: string;
  title: string;
  orderIndex: number;
  lessonType: 'reading' | 'audio' | 'video' | 'quiz_checkpoint';
  summary: string;
  contentMarkdown: string;
  estimatedMinutes: number;
  /** References an existing Quiz-Me! quiz by ID or title instead of duplicating quiz creation */
  linkedQuizId?: string;
  linkedQuizTitle?: string;
  linkedMediaLessonId?: string;
  attachments: LessonResourceAttachment[];
}

export interface CourseModule {
  id: string;
  title: string;
  orderIndex: number;
  description: string;
  lessons: CourseLesson[];
}

export interface CoursePrerequisiteRule {
  requiredCourseIds: string[];
  minPrerequisiteCompletionPct: number; // e.g., 80 or 100
  requiredMinQuizScorePct: number; // 0..100
  enforceStrictSequence: boolean;
}

export interface WorkflowHistoryEntry {
  fromStatus: PublicationStatus | 'none';
  toStatus: PublicationStatus;
  action: WorkflowAction | 'created';
  actorUid: string;
  actorName: string;
  note?: string;
  timestamp: string;
}

export interface CourseRecord {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  subject: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedHours: number;
  tags: string[];
  creatorUid: string;
  creatorName: string;
  institutionId?: string;
  visibility: 'public_marketplace' | 'institution_only' | 'unlisted';
  status: PublicationStatus;
  version: number;
  licenseId: LicenseId;
  attributions: ContentAttributionEntry[];
  prerequisites: CoursePrerequisiteRule;
  modules: CourseModule[];
  enrolledCount: number;
  bookmarkCount: number;
  workflowHistory: WorkflowHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface LearningPathStep {
  orderIndex: number;
  courseId: string;
  courseTitle: string;
  milestoneNote: string;
  requiredToAdvance: boolean;
}

export interface LearningPathRecord {
  id: string;
  title: string;
  description: string;
  subject: string;
  targetOutcome: string;
  weeklyHoursRecommended: number;
  creatorUid: string;
  creatorName: string;
  institutionId?: string;
  visibility: 'public_marketplace' | 'institution_only';
  status: PublicationStatus;
  version: number;
  licenseId: LicenseId;
  attributions: ContentAttributionEntry[];
  steps: LearningPathStep[];
  workflowHistory: WorkflowHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface MediaChapterMarker {
  id: string;
  title: string;
  startSeconds: number;
  summary: string;
}

export interface PublishedMediaLesson {
  id: string;
  mediaKind: 'audio' | 'video';
  title: string;
  subject: string;
  description: string;
  mediaUrl: string; // Optional external https URL or 'procedural://tts-narration'
  durationSeconds: number;
  transcript: string;
  chapters: MediaChapterMarker[];
  linkedQuizId?: string;
  linkedQuizTitle?: string;
  creatorUid: string;
  creatorName: string;
  institutionId?: string;
  visibility: 'public_marketplace' | 'institution_only';
  status: PublicationStatus;
  version: number;
  licenseId: LicenseId;
  attributions: ContentAttributionEntry[];
  workflowHistory: WorkflowHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface CollectionResourceItem {
  itemType: 'course' | 'audio_lesson' | 'video_lesson' | 'existing_quiz' | 'study_note';
  itemId: string;
  title: string;
  licenseId: LicenseId;
  attributionAuthor: string;
}

export interface EducationalCollectionRecord {
  id: string;
  title: string;
  description: string;
  curatorUid: string;
  curatorName: string;
  institutionId?: string;
  visibility: 'public_marketplace' | 'institution_only';
  status: PublicationStatus;
  version: number;
  licenseId: LicenseId;
  attributions: ContentAttributionEntry[];
  items: CollectionResourceItem[];
  workflowHistory: WorkflowHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface CreatorProfile {
  uid: string;
  displayName: string;
  headline: string;
  bio: string;
  credentials: string;
  subjects: string[];
  websiteUrl?: string;
  verifiedEducator: boolean;
  defaultLicenseId: LicenseId;
  followerUids: string[];
  updatedAt: string;
}

export interface CourseEnrollment {
  id: string;
  courseId: string;
  learnerUid: string;
  learnerName: string;
  institutionId?: string;
  status: 'active' | 'completed' | 'withdrawn';
  completedLessonIds: string[];
  progressPct: number;
  quizScoresByLesson: Record<string, number>;
  enrolledAt: string;
  completedAt?: string;
}

export type InstitutionRole = 'institution_admin' | 'reviewer' | 'instructor' | 'student';

export interface InstitutionMember {
  uid: string;
  displayName: string;
  role: InstitutionRole;
  joinedAt: string;
}

export interface OrganizationBrandingConfig {
  organizationName: string;
  tagline: string;
  monogram: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  headerNotice: string;
  certificateIssuerTitle: string;
}

export interface InstitutionWorkspace {
  id: string;
  slug: string;
  name: string;
  description: string;
  ownerUid: string;
  isolationMode: 'strict_tenant';
  members: InstitutionMember[];
  branding: OrganizationBrandingConfig;
  createdAt: string;
  updatedAt: string;
}

export type ModerationReportReason =
  | 'inaccurate_content'
  | 'plagiarism_attribution'
  | 'license_violation'
  | 'inappropriate'
  | 'broken_media';

export interface ModerationReport {
  id: string;
  entityType: PublishableEntityType;
  entityId: string;
  entityTitle: string;
  reporterUid: string;
  reason: ModerationReportReason;
  details: string;
  status: 'open' | 'dismissed' | 'changes_requested' | 'takedown_unpublished';
  moderatorUid?: string;
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface MarketplaceFeedItem {
  entityType: PublishableEntityType;
  id: string;
  title: string;
  summary: string;
  subject: string;
  creatorUid: string;
  creatorName: string;
  licenseId: LicenseId;
  allowsDerivatives: boolean;
  attributions: ContentAttributionEntry[];
  publishedAt: string;
  version: number;
  itemCountLabel: string;
}

export interface PublishingWorkspaceState {
  version: number; // numeric schema version for Firestore adaptive_state rules
  creatorProfile: CreatorProfile;
  courses: CourseRecord[];
  learningPaths: LearningPathRecord[];
  mediaLessons: PublishedMediaLesson[];
  collections: EducationalCollectionRecord[];
  enrollments: CourseEnrollment[];
  institutions: InstitutionWorkspace[];
  marketplace: MarketplaceFeedItem[];
  bookmarkedResourceIds: string[];
  moderationReports: ModerationReport[];
  updatedAt: string;
}
