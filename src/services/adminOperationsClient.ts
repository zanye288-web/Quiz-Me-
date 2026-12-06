import { auth } from '../lib/firebase';
import type { AuditSeverity, PermissionKey, UserRole } from '../domain/sharedModels';
import type { SupportedLocaleCode } from '../types/accessibility';
import type { PluginManifest } from '../types/dataIntegrations';
import type { PublishableEntityType } from '../types/publishing';
import type {
  AdminConsoleSnapshot,
  AdminRoleAssignment,
  AuditReportExport,
  ContentQualityReviewItem,
  ContentQualityStatus,
  ExtensionApprovalStatus,
  ExtensionSubmission,
  IncidentSeverity,
  IncidentStatus,
  InstitutionAdminSummary,
  LocalizationLocaleStatus,
  MarketplaceAdminEntry,
  ModerationAppeal,
  ModerationAppealStatus,
  ModerationDecisionAction,
  ModerationPriority,
  ModerationQueueItem,
  ModerationSourceType,
  OperationalAnalyticsSnapshot,
  OrganizationRecord,
  OrganizationStatus,
  OrganizationType,
  PermissionTemplate,
  PlatformIncident,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '../types/adminOperations';

async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Proceed without token
    }
  }
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Admin request failed with status ${res.status}`);
  }
  return data as T;
}

export const adminOperationsClient = {
  getConsoleSnapshot() {
    return adminFetch<{ success: boolean; snapshot: AdminConsoleSnapshot }>('/admin/snapshot');
  },

  // 1. Moderation Queue
  listModerationQueue(status = 'all', priority = 'all') {
    const q = new URLSearchParams({ status, priority });
    return adminFetch<{ success: boolean; items: ModerationQueueItem[] }>(`/admin/moderation?${q.toString()}`);
  },
  submitModerationReport(input: {
    sourceType: ModerationSourceType;
    entityType?: PublishableEntityType;
    targetId: string;
    targetTitle: string;
    contentOwnerUid?: string;
    orgId?: string;
    reason: ModerationQueueItem['reason'];
    details: string;
    priority?: ModerationPriority;
  }) {
    return adminFetch<{ success: boolean; item: ModerationQueueItem }>('/admin/moderation/report', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  claimModerationItem(itemId: string) {
    return adminFetch<{ success: boolean; item: ModerationQueueItem }>(
      `/admin/moderation/${encodeURIComponent(itemId)}/claim`,
      { method: 'POST' }
    );
  },
  decideModerationItem(
    itemId: string,
    decision: ModerationDecisionAction,
    resolutionNote: string
  ) {
    return adminFetch<{ success: boolean; item: ModerationQueueItem }>(
      `/admin/moderation/${encodeURIComponent(itemId)}/decide`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, resolutionNote }),
      }
    );
  },

  // 9. Moderation Appeals
  listAppeals() {
    return adminFetch<{ success: boolean; appeals: ModerationAppeal[] }>('/admin/appeals');
  },
  submitAppeal(input: { moderationItemId: string; grounds: string; evidenceSummary: string }) {
    return adminFetch<{ success: boolean; appeal: ModerationAppeal }>('/admin/appeals', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  reviewAppeal(
    appealId: string,
    outcome: Exclude<ModerationAppealStatus, 'submitted'>,
    reviewerNote: string
  ) {
    return adminFetch<{ success: boolean; appeal: ModerationAppeal }>(
      `/admin/appeals/${encodeURIComponent(appealId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ outcome, reviewerNote }),
      }
    );
  },

  // 8. Incidents
  listIncidents() {
    return adminFetch<{ success: boolean; incidents: PlatformIncident[] }>('/admin/incidents');
  },
  createIncident(input: {
    title: string;
    severity: IncidentSeverity;
    affectedServices: string[];
    publicSummary: string;
    internalRootCause?: string;
  }) {
    return adminFetch<{ success: boolean; incident: PlatformIncident }>('/admin/incidents', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateIncidentStatus(
    incidentId: string,
    input: { status: IncidentStatus; message: string; internalRootCause?: string }
  ) {
    return adminFetch<{ success: boolean; incident: PlatformIncident }>(
      `/admin/incidents/${encodeURIComponent(incidentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  // 6. Support Tickets
  listSupportTickets() {
    return adminFetch<{ success: boolean; tickets: SupportTicket[] }>('/admin/support');
  },
  createSupportTicket(input: {
    category: SupportTicketCategory;
    subject: string;
    description: string;
    priority?: SupportTicketPriority;
    orgId?: string;
  }) {
    return adminFetch<{ success: boolean; ticket: SupportTicket }>('/admin/support', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateSupportTicket(
    ticketId: string,
    input: {
      status?: SupportTicketStatus;
      replyBody?: string;
      internalOnly?: boolean;
      assignToSelf?: boolean;
    }
  ) {
    return adminFetch<{ success: boolean; ticket: SupportTicket }>(
      `/admin/support/${encodeURIComponent(ticketId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  // 5 & 11. Organizations & Institutions
  listOrganizations() {
    return adminFetch<{ success: boolean; organizations: OrganizationRecord[] }>('/admin/organizations');
  },
  createOrganization(input: {
    name: string;
    type: OrganizationType;
    dataResidency?: OrganizationRecord['dataResidency'];
    seatLimit?: number;
    verifiedDomain?: string;
    primaryAdminUid?: string;
  }) {
    return adminFetch<{ success: boolean; organization: OrganizationRecord }>('/admin/organizations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateOrganization(
    orgId: string,
    patch: {
      status?: OrganizationStatus;
      seatLimit?: number;
      verifiedDomain?: string;
      dataResidency?: OrganizationRecord['dataResidency'];
    }
  ) {
    return adminFetch<{ success: boolean; organization: OrganizationRecord }>(
      `/admin/organizations/${encodeURIComponent(orgId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    );
  },
  getOrganizationSso(orgId: string) {
    return adminFetch<{
      success: boolean;
      ssoConfig: import('../types/experimentalLearning').OrganizationSsoPublicView | null;
    }>(`/admin/organizations/${encodeURIComponent(orgId)}/sso`);
  },
  configureOrganizationSso(
    orgId: string,
    input: import('../types/experimentalLearning').OrganizationSsoConfigInput
  ) {
    return adminFetch<{
      success: boolean;
      ssoConfig: import('../types/experimentalLearning').OrganizationSsoPublicView;
    }>(`/admin/organizations/${encodeURIComponent(orgId)}/sso`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  verifyOrganizationSso(
    orgId: string,
    input: import('../types/experimentalLearning').SsoAssertionVerificationInput
  ) {
    return adminFetch<{
      success: boolean;
      result: import('../types/experimentalLearning').SsoAssertionVerificationResult;
    }>(`/admin/organizations/${encodeURIComponent(orgId)}/sso/verify`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  listInstitutions() {
    return adminFetch<{ success: boolean; institutions: InstitutionAdminSummary[] }>('/admin/institutions');
  },
  createInstitution(input: {
    name: string;
    orgId?: string;
    maxMembers?: number;
    verified?: boolean;
  }) {
    return adminFetch<{ success: boolean; institution: InstitutionAdminSummary }>('/admin/institutions', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateInstitution(
    institutionId: string,
    patch: {
      status?: 'active' | 'pending_verification' | 'suspended';
      verified?: boolean;
      orgId?: string;
      maxMembers?: number;
    }
  ) {
    return adminFetch<{ success: boolean; institution: InstitutionAdminSummary }>(
      `/admin/institutions/${encodeURIComponent(institutionId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    );
  },

  // 12. Quality Reviews
  submitQualityReview(input: {
    resourceType: ContentQualityReviewItem['resourceType'];
    resourceId: string;
    title: string;
    subject: string;
    orgId?: string;
    attributionComplete?: boolean;
    accessibilityReady?: boolean;
  }) {
    return adminFetch<{ success: boolean; review: ContentQualityReviewItem }>('/admin/quality-reviews', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  evaluateQualityReview(
    reviewId: string,
    input: {
      status: ContentQualityStatus;
      accuracyScore: number;
      clarityScore: number;
      attributionComplete: boolean;
      accessibilityReady: boolean;
      reviewNotes: string;
    }
  ) {
    return adminFetch<{ success: boolean; review: ContentQualityReviewItem }>(
      `/admin/quality-reviews/${encodeURIComponent(reviewId)}/evaluate`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  // 13. Extensions
  submitExtension(manifest: PluginManifest) {
    return adminFetch<{ success: boolean; submission: ExtensionSubmission }>('/admin/extensions/submit', {
      method: 'POST',
      body: JSON.stringify(manifest),
    });
  },
  reviewExtension(
    submissionId: string,
    decision: ExtensionApprovalStatus,
    reviewNotes: string,
    verifiedOfficial = false
  ) {
    return adminFetch<{ success: boolean; submission: ExtensionSubmission }>(
      `/admin/extensions/${encodeURIComponent(submissionId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNotes, verifiedOfficial }),
      }
    );
  },

  // 14. Marketplace Administration
  administerMarketplaceEntry(
    entityType: PublishableEntityType,
    entityId: string,
    input: {
      featured?: boolean;
      verifiedCurriculum?: boolean;
      publicationStatus?: 'published' | 'unpublished';
      note?: string;
    }
  ) {
    return adminFetch<{ success: boolean; entry: MarketplaceAdminEntry }>(
      `/admin/marketplace/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  // 3. Localization Console
  getPublishedLocalization() {
    return adminFetch<{
      success: boolean;
      locales: LocalizationLocaleStatus[];
      overrides: Partial<Record<SupportedLocaleCode, Record<string, string>>>;
    }>('/admin/localization/published');
  },
  updateLocalization(
    locale: SupportedLocaleCode,
    input: {
      releaseStage?: 'active' | 'beta' | 'draft';
      overrides?: Record<string, string>;
    }
  ) {
    return adminFetch<{
      success: boolean;
      localeStatus: LocalizationLocaleStatus;
      overrides: Partial<Record<SupportedLocaleCode, Record<string, string>>>;
    }>(`/admin/localization/${encodeURIComponent(locale)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  // 15. RBAC Permission Templates
  createPermissionTemplate(input: {
    name: string;
    description: string;
    baseRole: UserRole;
    permissions: PermissionKey[];
    orgScopedOnly?: boolean;
  }) {
    return adminFetch<{ success: boolean; template: PermissionTemplate }>('/admin/rbac/templates', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  assignRoleTemplate(input: {
    targetUid: string;
    displayLabel?: string;
    role: UserRole;
    templateId?: string;
    orgId?: string;
  }) {
    return adminFetch<{ success: boolean; assignment: AdminRoleAssignment }>('/admin/rbac/assign', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  revokeRoleAssignment(targetUid: string) {
    return adminFetch<{ success: boolean }>(`/admin/rbac/assign/${encodeURIComponent(targetUid)}`, {
      method: 'DELETE',
    });
  },

  // 7 & 10. Operational Analytics & Audit Reports
  getOperationalAnalytics() {
    return adminFetch<{ success: boolean; analytics: OperationalAnalyticsSnapshot }>('/admin/analytics');
  },
  generateAuditReport(options: {
    severity?: AuditSeverity | 'all';
    category?: string;
    limit?: number;
    includeCsv?: boolean;
  }) {
    return adminFetch<{ success: boolean; report: AuditReportExport }>('/admin/audit-reports', {
      method: 'POST',
      body: JSON.stringify(options),
    });
  },
};
