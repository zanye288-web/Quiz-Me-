import type { AuditLogEntry, AuditSeverity, PermissionKey, ReleaseVersion, UserRole } from '../domain/sharedModels';
import type { SupportedLocaleCode } from './accessibility';
import type { PluginManifest, PluginPermission } from './dataIntegrations';
import type { LicenseId, ModerationReportReason, PublicationStatus, PublishableEntityType } from './publishing';

export type ModerationSourceType =
  | 'marketplace_course'
  | 'marketplace_path'
  | 'marketplace_media'
  | 'marketplace_collection'
  | 'quiz'
  | 'study_note'
  | 'community_comment'
  | 'user_behavior';

export type ModerationPriority = 'low' | 'medium' | 'high' | 'urgent';

export type ModerationItemStatus =
  | 'open'
  | 'under_review'
  | 'resolved_dismissed'
  | 'resolved_changes_requested'
  | 'resolved_removed'
  | 'resolved_warning';

export type ModerationDecisionAction =
  | 'dismiss'
  | 'warn_creator'
  | 'request_changes'
  | 'remove_content';

export interface ModerationQueueItem {
  id: string;
  sourceType: ModerationSourceType;
  entityType?: PublishableEntityType;
  targetId: string;
  targetTitle: string;
  contentOwnerUid: string;
  contentOwnerMasked: string;
  orgId?: string;
  reporterUid: string;
  reason: ModerationReportReason | 'spam_abuse' | 'harassment' | 'academic_dishonesty' | 'privacy_leak';
  details: string;
  priority: ModerationPriority;
  status: ModerationItemStatus;
  assignedModeratorUid?: string;
  resolutionNote?: string;
  decision?: ModerationDecisionAction;
  linkedPublishingReportId?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export type ModerationAppealStatus =
  | 'submitted'
  | 'under_review'
  | 'upheld'
  | 'overturned_restored'
  | 'modified';

export interface ModerationAppeal {
  id: string;
  moderationItemId: string;
  targetId: string;
  targetTitle: string;
  appellantUid: string;
  appellantMasked: string;
  orgId?: string;
  grounds: string;
  evidenceSummary: string;
  status: ModerationAppealStatus;
  originalModeratorUid?: string;
  reviewerUid?: string;
  reviewerNote?: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export type IncidentSeverity = 'sev1' | 'sev2' | 'sev3' | 'sev4';
export type IncidentStatus =
  | 'investigating'
  | 'identified'
  | 'monitoring'
  | 'resolved'
  | 'postmortem_published';

export interface IncidentTimelineUpdate {
  id: string;
  status: IncidentStatus;
  message: string;
  authorUid: string;
  createdAt: string;
}

export interface PlatformIncident {
  id: string;
  title: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  affectedServices: string[];
  ownerUid: string;
  publicSummary: string;
  internalRootCause?: string;
  timeline: IncidentTimelineUpdate[];
  startedAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export type SupportTicketCategory =
  | 'account_recovery'
  | 'quota_billing'
  | 'bug_report'
  | 'content_dispute'
  | 'accessibility_help'
  | 'institution_onboarding';

export type SupportTicketPriority = 'low' | 'normal' | 'high' | 'urgent';
export type SupportTicketStatus = 'open' | 'in_progress' | 'awaiting_user' | 'resolved' | 'closed';

export interface SupportTicketMessage {
  id: string;
  senderRole: 'requester' | 'support_agent';
  senderUid: string;
  body: string;
  internalOnly?: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  requesterUid: string;
  requesterLabel: string;
  maskedContact: string;
  orgId?: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  assigneeUid?: string;
  messages: SupportTicketMessage[];
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export type OrganizationType =
  | 'university'
  | 'school_district'
  | 'nonprofit'
  | 'enterprise_team'
  | 'curriculum_publisher';

export type OrganizationStatus = 'active' | 'trial' | 'suspended';

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  status: OrganizationStatus;
  dataResidency: 'us-central' | 'europe-west' | 'asia-south' | 'global';
  seatLimit: number;
  activeSeats: number;
  verifiedDomain?: string;
  primaryAdminUid: string;
  linkedInstitutionIds: string[];
  complianceTags: string[];
  isolationEnforced: true;
  ssoConfig?: import('./experimentalLearning').OrganizationSsoPublicView;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionAdminSummary {
  id: string;
  name: string;
  slug: string;
  orgId?: string;
  status: 'active' | 'pending_verification' | 'suspended';
  verified: boolean;
  memberCount: number;
  maxMembers: number;
  isolationMode: 'strict_tenant';
  adminMaskedHandle: string;
  updatedAt: string;
}

export type ContentQualityStatus =
  | 'queued'
  | 'in_review'
  | 'approved_featured'
  | 'needs_revision'
  | 'rejected';

export interface ContentQualityReviewItem {
  id: string;
  resourceType: PublishableEntityType | 'quiz_deck' | 'question_batch';
  resourceId: string;
  title: string;
  subject: string;
  authorUid: string;
  authorName: string;
  orgId?: string;
  licenseId: LicenseId;
  attributionComplete: boolean;
  accessibilityReady: boolean;
  accuracyScore: number; // 0..100
  clarityScore: number; // 0..100
  status: ContentQualityStatus;
  reviewerUid?: string;
  reviewNotes: string;
  submittedAt: string;
  reviewedAt?: string;
}

export type ExtensionApprovalStatus =
  | 'submitted'
  | 'security_scan'
  | 'approved'
  | 'changes_requested'
  | 'rejected'
  | 'revoked';

export interface ExtensionSubmission {
  id: string;
  manifest: PluginManifest;
  publisherUid: string;
  publisherName: string;
  riskLevel: 'low' | 'medium' | 'elevated';
  requestedPermissions: PluginPermission[];
  status: ExtensionApprovalStatus;
  reviewerUid?: string;
  reviewNotes: string;
  securityChecks: {
    manifestValid: boolean;
    noNetworkExfiltration: boolean;
    scopedPermissionsOnly: boolean;
  };
  submittedAt: string;
  updatedAt: string;
}

export interface MarketplaceAdminEntry {
  entityType: PublishableEntityType;
  id: string;
  title: string;
  subject: string;
  creatorUid: string;
  creatorName: string;
  licenseId: LicenseId;
  status: PublicationStatus;
  featured: boolean;
  verifiedCurriculum: boolean;
  openReportCount: number;
  updatedAt: string;
}

export interface LocalizationLocaleStatus {
  locale: SupportedLocaleCode;
  englishName: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  releaseStage: 'active' | 'beta' | 'draft';
  totalKeys: number;
  translatedKeys: number;
  customOverrideCount: number;
  coveragePct: number;
  missingKeys: string[];
  updatedAt: string;
}

export interface LocalizationOverrideEntry {
  locale: SupportedLocaleCode;
  key: string;
  value: string;
  updatedByUid: string;
  updatedAt: string;
}

export interface PermissionTemplate {
  id: string;
  name: string;
  description: string;
  baseRole: UserRole;
  permissions: PermissionKey[];
  orgScopedOnly: boolean;
  builtIn: boolean;
  updatedAt: string;
}

export interface AdminRoleAssignment {
  uid: string;
  displayLabel: string;
  role: UserRole;
  templateId?: string;
  orgId?: string;
  assignedByUid: string;
  assignedAt: string;
}

export interface AuditReportExport {
  reportId: string;
  generatedByUid: string;
  generatedAt: string;
  filters: {
    severity?: AuditSeverity | 'all';
    category?: string;
    limit: number;
  };
  chainValid: boolean;
  checkedCount: number;
  entryCount: number;
  entries: AuditLogEntry[];
  csvContent?: string;
}

export interface OperationalAnalyticsSnapshot {
  generatedAt: string;
  apiSummary: {
    totalRequests: number;
    totalErrors: number;
    errorRatePct: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    topEndpoints: Array<{
      method: string;
      path: string;
      count: number;
      avgDurationMs: number;
      errorCount: number;
    }>;
  };
  moderationMetrics: {
    openCount: number;
    underReviewCount: number;
    resolvedCount: number;
    openAppealsCount: number;
    overturnRatePct: number;
  };
  incidentMetrics: {
    activeCount: number;
    resolvedCount: number;
    sev1OpenCount: number;
  };
  supportMetrics: {
    openCount: number;
    inProgressCount: number;
    resolvedCount: number;
  };
  ecosystemMetrics: {
    organizationCount: number;
    institutionCount: number;
    publishedMarketplaceItems: number;
    approvedExtensions: number;
    pendingExtensions: number;
    qualityQueuedCount: number;
  };
  localizationMetrics: {
    activeLocales: number;
    averageCoveragePct: number;
  };
  backgroundJobs: {
    total: number;
    pending: number;
    failed: number;
    completed: number;
  };
}

export interface AdminConsoleSnapshot {
  viewer: {
    uid: string;
    role: UserRole;
    orgId?: string;
    assignedTemplateId?: string;
    effectivePermissions: PermissionKey[];
    maskedHandle: string;
  };
  moderationQueue: ModerationQueueItem[];
  appeals: ModerationAppeal[];
  incidents: PlatformIncident[];
  supportTickets: SupportTicket[];
  organizations: OrganizationRecord[];
  institutions: InstitutionAdminSummary[];
  qualityReviews: ContentQualityReviewItem[];
  extensionSubmissions: ExtensionSubmission[];
  marketplaceItems: MarketplaceAdminEntry[];
  localizationLocales: LocalizationLocaleStatus[];
  permissionTemplates: PermissionTemplate[];
  roleAssignments: AdminRoleAssignment[];
  releases: {
    current: ReleaseVersion;
    history: ReleaseVersion[];
  };
  analytics: OperationalAnalyticsSnapshot;
}
