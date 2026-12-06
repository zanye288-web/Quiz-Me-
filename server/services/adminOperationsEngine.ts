import {
  Permissions,
  clearUserRoleOverride,
  getEffectivePermissions,
  hasPermission,
  isAuthorizedForOrganization,
  maskActorDisplay,
  maskEmailAddress,
  setUserOrgAssignment,
  setUserRoleOverride,
  setUserTemplatePermissions,
} from '../infra/permissions';
import { securityAudit } from '../infra/securityAudit';
import { notificationService } from '../infra/notificationService';
import { eventBus } from '../infra/eventBus';
import { performanceMonitor } from '../infra/performanceMonitor';
import { redactSensitiveString, sanitizeLogData } from '../infra/logger';
import { jobQueue } from '../infra/jobQueue';
import { releaseManager } from '../infra/releaseManager';
import { encryptSensitive, sha256Hex } from '../infra/cryptoUtils';
import { isSafeExternalHttpUrl } from '../securityMiddleware';
import { publishingEngine, sanitizeShortText } from './publishingEngine';
import { EXTENSION_MARKETPLACE_CATALOG, dataIntegrationsEngine } from './dataIntegrationsEngine';
import {
  SUPPORTED_LOCALES,
  computeLocaleCoverage,
  sanitizeTranslationOverrides,
} from '../../src/services/i18nEngine';
import type {
  AuthContextUser,
  AuditSeverity,
  PermissionKey,
  UserRole,
} from '../../src/domain/sharedModels';
import type { SupportedLocaleCode } from '../../src/types/accessibility';
import type { PluginManifest } from '../../src/types/dataIntegrations';
import type { PublishableEntityType } from '../../src/types/publishing';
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
} from '../../src/types/adminOperations';
import type {
  OrganizationSsoConfigInput,
  OrganizationSsoPublicView,
  SsoAssertionVerificationInput,
  SsoAssertionVerificationResult,
} from '../../src/types/experimentalLearning';

export class AdminOperationsError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

const ELEVATED_PLUGIN_PERMISSIONS = new Set(['transform:export', 'read:clips']);

export class AdminOperationsEngine {
  private moderationItems = new Map<string, ModerationQueueItem>();
  private appeals = new Map<string, ModerationAppeal>();
  private incidents = new Map<string, PlatformIncident>();
  private supportTickets = new Map<string, SupportTicket>();
  private organizations = new Map<string, OrganizationRecord>();
  private institutionMeta = new Map<
    string,
    { orgId?: string; status: 'active' | 'pending_verification' | 'suspended'; verified: boolean; maxMembers: number }
  >();
  private qualityReviews = new Map<string, ContentQualityReviewItem>();
  private extensionSubmissions = new Map<string, ExtensionSubmission>();
  private marketplaceCuration = new Map<
    string,
    { featured: boolean; verifiedCurriculum: boolean }
  >();
  private localeStage = new Map<SupportedLocaleCode, 'active' | 'beta' | 'draft'>();
  private localeOverrides: Partial<Record<SupportedLocaleCode, Record<string, string>>> = {};
  private permissionTemplates = new Map<string, PermissionTemplate>();
  private roleAssignments = new Map<string, AdminRoleAssignment>();
  private auditReportHistory: Array<Omit<AuditReportExport, 'entries' | 'csvContent'>> = [];
  private organizationSsoVault = new Map<
    string,
    {
      publicView: OrganizationSsoPublicView;
      clientSecretEncrypted?: string;
      x509CertPemEncrypted?: string;
    }
  >();

  constructor(seedDefaults = true) {
    if (seedDefaults) {
      this.seedInitialState();
    }
  }

  private seedInitialState(): void {
    const now = new Date().toISOString();

    // 1. Seed Built-in Permission Templates (Feature 15)
    const builtInTemplates: PermissionTemplate[] = [
      {
        id: 'tpl_trust_safety_mod',
        name: 'Trust & Safety Moderator',
        description:
          'Reviews flagged community content, resolves reports, adjudicates moderation appeals, and moderates marketplace listings without accessing organization billing or credentials.',
        baseRole: 'moderator',
        permissions: [
          Permissions.CAN_MODERATE_CONTENT,
          Permissions.CAN_REVIEW_APPEALS,
          Permissions.CAN_ADMINISTER_MARKETPLACE,
          Permissions.CAN_VIEW_AUDIT_LOGS,
          Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
        ],
        orgScopedOnly: false,
        builtIn: true,
        updatedAt: now,
      },
      {
        id: 'tpl_quality_curator',
        name: 'Curriculum & Extension Curator',
        description:
          'Audits educational quality rubrics, verifies marketplace attributions, and runs security scans on submitted extensions.',
        baseRole: 'moderator',
        permissions: [
          Permissions.CAN_MANAGE_QUESTIONS,
          Permissions.CAN_MODERATE_CONTENT,
          Permissions.CAN_REVIEW_EXTENSIONS,
          Permissions.CAN_ADMINISTER_MARKETPLACE,
          Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
        ],
        orgScopedOnly: false,
        builtIn: true,
        updatedAt: now,
      },
      {
        id: 'tpl_org_ops_admin',
        name: 'Organization Operations Admin',
        description:
          'Scoped strictly to a single organization/institution tenant for seat administration, support triage, content moderation, and audit exports.',
        baseRole: 'org_admin',
        permissions: [
          Permissions.CAN_MANAGE_USERS,
          Permissions.CAN_MANAGE_ORGANIZATIONS,
          Permissions.CAN_MANAGE_SUPPORT,
          Permissions.CAN_MODERATE_CONTENT,
          Permissions.CAN_VIEW_AUDIT_LOGS,
          Permissions.CAN_EXPORT_AUDIT_REPORTS,
          Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
        ],
        orgScopedOnly: true,
        builtIn: true,
        updatedAt: now,
      },
      {
        id: 'tpl_release_sre',
        name: 'Release & Incident SRE',
        description:
          'Manages incidents, postmortems, feature flag rollouts, canary promotions, and release rollbacks.',
        baseRole: 'super_admin',
        permissions: [
          Permissions.CAN_MANAGE_INCIDENTS,
          Permissions.CAN_MANAGE_RELEASES,
          Permissions.CAN_MANAGE_FLAGS,
          Permissions.CAN_MANAGE_SYSTEM,
          Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
          Permissions.CAN_VIEW_AUDIT_LOGS,
        ],
        orgScopedOnly: false,
        builtIn: true,
        updatedAt: now,
      },
      {
        id: 'tpl_localization_lead',
        name: 'Localization & I18n Manager',
        description:
          'Audits translation key coverage, publishes verified locale overrides, and manages language release stages.',
        baseRole: 'moderator',
        permissions: [
          Permissions.CAN_MANAGE_LOCALIZATION,
          Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS,
        ],
        orgScopedOnly: false,
        builtIn: true,
        updatedAt: now,
      },
      {
        id: 'tpl_support_specialist',
        name: 'Learner Support Specialist',
        description:
          'Responds to user support tickets and accessibility inquiries with privacy-masked account handles.',
        baseRole: 'moderator',
        permissions: [Permissions.CAN_MANAGE_SUPPORT],
        orgScopedOnly: false,
        builtIn: true,
        updatedAt: now,
      },
    ];
    for (const tpl of builtInTemplates) {
      this.permissionTemplates.set(tpl.id, tpl);
    }

    // 2. Seed Organizations (Feature 11) & Institution Metadata (Feature 5)
    const orgAlpha: OrganizationRecord = {
      id: 'org_northbridge_academy',
      name: 'Northbridge STEM Academy',
      slug: 'northbridge-stem',
      type: 'school_district',
      status: 'active',
      dataResidency: 'us-central',
      seatLimit: 500,
      activeSeats: 148,
      verifiedDomain: 'northbridge.edu',
      primaryAdminUid: 'org_admin_northbridge',
      linkedInstitutionIds: [],
      complianceTags: ['FERPA-Ready', 'Strict-Tenant-Isolation'],
      isolationEnforced: true,
      createdAt: now,
      updatedAt: now,
    };
    const orgBeta: OrganizationRecord = {
      id: 'org_meridian_univ',
      name: 'Meridian Open University',
      slug: 'meridian-univ',
      type: 'university',
      status: 'active',
      dataResidency: 'europe-west',
      seatLimit: 1200,
      activeSeats: 412,
      verifiedDomain: 'meridian.ac.uk',
      primaryAdminUid: 'org_admin_meridian',
      linkedInstitutionIds: [],
      complianceTags: ['GDPR-Aligned', 'SSO-Verified'],
      isolationEnforced: true,
      createdAt: now,
      updatedAt: now,
    };
    this.organizations.set(orgAlpha.id, orgAlpha);
    this.organizations.set(orgBeta.id, orgBeta);

    // 3. Seed Localization Stages (Feature 3)
    for (const loc of SUPPORTED_LOCALES) {
      this.localeStage.set(loc.code, loc.code === 'ar' || loc.code === 'hi' ? 'beta' : 'active');
    }

    // 4. Seed Marketplace Curation flags for existing Phase 10 resources
    const marketplaceResources = publishingEngine.listAllResourcesForAdmin();
    for (const res of marketplaceResources) {
      this.marketplaceCuration.set(`${res.entityType}:${res.id}`, {
        featured: res.id === 'course_linear_foundations',
        verifiedCurriculum: res.status === 'published',
      });
    }

    // 5. Seed Content Quality Review items (Feature 12)
    this.qualityReviews.set('qr_linear_1', {
      id: 'qr_linear_1',
      resourceType: 'course',
      resourceId: 'course_linear_foundations',
      title: 'Foundations of Linear Systems & Matrix Intuition',
      subject: 'Mathematics',
      authorUid: 'creator_dr_ada_okafor',
      authorName: 'Dr. Ada Okafor',
      licenseId: 'CC-BY-4.0',
      attributionComplete: true,
      accessibilityReady: true,
      accuracyScore: 96,
      clarityScore: 94,
      status: 'approved_featured',
      reviewerUid: 'system_qa',
      reviewNotes: 'Clear geometric proofs, verified step solutions, and proper CC-BY-4.0 attribution.',
      submittedAt: now,
      reviewedAt: now,
    });
    this.qualityReviews.set('qr_cell_bio_2', {
      id: 'qr_cell_bio_2',
      resourceType: 'audio_lesson',
      resourceId: 'media_bio_mitosis',
      title: 'Cell Cycle Checkpoints & Mitotic Spindle Walk-Through',
      subject: 'Biology',
      authorUid: 'creator_prof_hale',
      authorName: 'Prof. Marcus Hale',
      licenseId: 'CC-BY-SA-4.0',
      attributionComplete: true,
      accessibilityReady: true,
      accuracyScore: 91,
      clarityScore: 89,
      status: 'queued',
      reviewNotes: 'Awaiting periodic curriculum quality check of transcript chapter timing.',
      submittedAt: now,
    });

    // 6. Seed Extension Approval Submissions (Feature 13) synced with catalog
    for (const item of EXTENSION_MARKETPLACE_CATALOG) {
      const subId = `extsub_${item.manifest.id}`;
      const elevated = item.manifest.permissions.some((p) => ELEVATED_PLUGIN_PERMISSIONS.has(p));
      this.extensionSubmissions.set(subId, {
        id: subId,
        manifest: item.manifest,
        publisherUid: item.verifiedOfficial ? 'quizme_official' : 'community_openedu',
        publisherName: item.manifest.author,
        riskLevel: elevated ? 'medium' : 'low',
        requestedPermissions: item.manifest.permissions,
        status: item.verifiedOfficial ? 'approved' : 'security_scan',
        reviewNotes: item.verifiedOfficial
          ? 'Verified sandbox manifest with strictly scoped read/transform permissions.'
          : 'Community plugin awaiting moderator sign-off on clip ingestion permissions.',
        securityChecks: {
          manifestValid: true,
          noNetworkExfiltration: true,
          scopedPermissionsOnly: true,
        },
        submittedAt: now,
        updatedAt: now,
      });
    }

    // 7. Seed Operational Incident (Feature 8)
    this.incidents.set('inc_tts_latency_01', {
      id: 'inc_tts_latency_01',
      title: 'Elevated Edge-TTS Synthesis Latency in EU Region',
      severity: 'sev3',
      status: 'monitoring',
      affectedServices: ['tts_audio', 'oral_exam'],
      ownerUid: 'sre_oncall',
      publicSummary:
        'Browser Web Speech fallback remains instant; cloud voice synthesis p95 latency recovered after cache warm-up.',
      internalRootCause: 'Upstream neural voice cache cold-start following container scale-out.',
      timeline: [
        {
          id: 'tl_1',
          status: 'investigating',
          message: 'Detected p95 synthesis latency above 2.4s on /api/tts.',
          authorUid: 'sre_oncall',
          createdAt: new Date(Date.now() - 3_600_000).toISOString(),
        },
        {
          id: 'tl_2',
          status: 'monitoring',
          message: 'Edge cache pre-warmed; latency stabilized under 420ms.',
          authorUid: 'sre_oncall',
          createdAt: new Date(Date.now() - 900_000).toISOString(),
        },
      ],
      startedAt: new Date(Date.now() - 3_600_000).toISOString(),
      updatedAt: new Date(Date.now() - 900_000).toISOString(),
    });

    // 8. Seed Support Ticket (Feature 6) with privacy-masked contact
    this.supportTickets.set('sup_sample_1', {
      id: 'sup_sample_1',
      requesterUid: 'learner_demo_42',
      requesterLabel: 'Scholar #42',
      maskedContact: 'sc***@northbridge.edu',
      orgId: orgAlpha.id,
      category: 'accessibility_help',
      subject: 'Enable High-Contrast Dyslexia Profile Across Devices',
      description: 'Looking to confirm how saved accessibility profiles sync across my school Chromebook.',
      priority: 'normal',
      status: 'open',
      messages: [
        {
          id: 'msg_1',
          senderRole: 'requester',
          senderUid: 'learner_demo_42',
          body: 'My OpenDyslexic font spacing works great on desktop—does it follow my sign-in on Chromebook?',
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });

    // 9. Seed Moderation Queue Sample (Feature 1)
    this.moderationItems.set('mod_sample_1', {
      id: 'mod_sample_1',
      sourceType: 'quiz',
      targetId: 'quiz_thermodynamics_draft',
      targetTitle: 'Thermodynamics Entropy Review Deck',
      contentOwnerUid: 'creator_sample_88',
      contentOwnerMasked: 'cr***@edu.org',
      reporterUid: 'reporter_system_check',
      reason: 'inaccurate_content',
      details: 'Option B states ΔS < 0 for an isolated spontaneous process; sign convention appears inverted.',
      priority: 'medium',
      status: 'open',
      createdAt: now,
      updatedAt: now,
    });
  }

  // ============================================================================
  // Helpers & Isolation Boundaries
  // ============================================================================

  private assertCanAct(actor: AuthContextUser, permission: PermissionKey, actionLabel: string): void {
    if (!hasPermission(actor, permission)) {
      securityAudit.recordSecurityFailure(actor.uid, `denied_${actionLabel}`, 'internal');
      securityAudit.log({
        actorId: actor.uid,
        action: 'ADMIN_PERMISSION_DENIED',
        targetType: 'admin_operation',
        targetId: actionLabel,
        severity: 'warn',
        details: { role: actor.role, requiredPermission: permission },
      });
      throw new AdminOperationsError(
        403,
        `Forbidden: missing "${permission}" permission to perform ${actionLabel}.`
      );
    }
  }

  private assertOrgBoundary(actor: AuthContextUser, targetOrgId?: string, operation = 'org_access'): void {
    if (actor.role === 'super_admin') return;
    if (!targetOrgId || !isAuthorizedForOrganization(actor, targetOrgId)) {
      securityAudit.log({
        actorId: actor.uid,
        action: 'CROSS_ORG_ADMIN_ACCESS_DENIED',
        targetType: 'organization',
        targetId: targetOrgId || 'unspecified',
        severity: 'critical',
        details: { actorRole: actor.role, actorOrgId: actor.orgId || null, operation },
      });
      throw new AdminOperationsError(
        403,
        'Organization isolation enforced: cross-organization administrative access is prohibited.'
      );
    }
  }

  // ============================================================================
  // 1. Content Moderation Queue (Unified with Publishing Reports)
  // ============================================================================

  syncPublishingReportsIntoQueue(): void {
    const pubReports = publishingEngine.listAllModerationReportsForAdmin();
    const allPubResources = publishingEngine.listAllResourcesForAdmin();
    for (const rep of pubReports) {
      const existing = Array.from(this.moderationItems.values()).find(
        (m) => m.linkedPublishingReportId === rep.id
      );
      if (existing) continue;
      const matchedRes = allPubResources.find(
        (r) => r.entityType === rep.entityType && r.id === rep.entityId
      );
      const statusMap: Record<typeof rep.status, ModerationQueueItem['status']> = {
        open: 'open',
        dismissed: 'resolved_dismissed',
        changes_requested: 'resolved_changes_requested',
        takedown_unpublished: 'resolved_removed',
      };
      this.moderationItems.set(`mod_${rep.id}`, {
        id: `mod_${rep.id}`,
        sourceType:
          rep.entityType === 'course'
            ? 'marketplace_course'
            : rep.entityType === 'learning_path'
            ? 'marketplace_path'
            : rep.entityType === 'collection'
            ? 'marketplace_collection'
            : 'marketplace_media',
        entityType: rep.entityType,
        targetId: rep.entityId,
        targetTitle: rep.entityTitle,
        contentOwnerUid: matchedRes?.creatorUid || 'unknown_owner',
        contentOwnerMasked: matchedRes?.creatorName || 'creator-protected',
        orgId: matchedRes?.institutionId,
        reporterUid: rep.reporterUid,
        reason: rep.reason,
        details: rep.details,
        priority: rep.reason === 'license_violation' || rep.reason === 'inappropriate' ? 'high' : 'medium',
        status: statusMap[rep.status],
        assignedModeratorUid: rep.moderatorUid,
        resolutionNote: rep.resolutionNote,
        linkedPublishingReportId: rep.id,
        createdAt: rep.createdAt,
        updatedAt: rep.resolvedAt || rep.createdAt,
        resolvedAt: rep.resolvedAt,
      });
    }
  }

  submitModerationReport(
    actor: AuthContextUser,
    input: {
      sourceType: ModerationSourceType;
      entityType?: PublishableEntityType;
      targetId: string;
      targetTitle: string;
      contentOwnerUid?: string;
      orgId?: string;
      reason: ModerationQueueItem['reason'];
      details: string;
      priority?: ModerationPriority;
    }
  ): ModerationQueueItem {
    const now = new Date().toISOString();
    const id = makeId('mod');
    let linkedPublishingReportId: string | undefined;

    if (input.entityType && ['inaccurate_content', 'plagiarism_attribution', 'license_violation', 'inappropriate', 'broken_media'].includes(input.reason)) {
      try {
        const pubRep = publishingEngine.submitModerationReport(actor.uid, {
          entityType: input.entityType,
          entityId: input.targetId,
          reason: input.reason as any,
          details: input.details,
        });
        linkedPublishingReportId = pubRep.id;
      } catch {
        // Target may be a non-publishing quiz/note/comment; proceed as platform moderation item
      }
    }

    const item: ModerationQueueItem = {
      id,
      sourceType: input.sourceType,
      entityType: input.entityType,
      targetId: sanitizeShortText(input.targetId, 128),
      targetTitle: sanitizeShortText(input.targetTitle, 180) || 'Reported Resource',
      contentOwnerUid: input.contentOwnerUid || 'unknown_owner',
      contentOwnerMasked: maskActorDisplay(input.contentOwnerUid || 'unknown'),
      orgId: input.orgId,
      reporterUid: actor.uid,
      reason: input.reason,
      details: sanitizeShortText(input.details, 600),
      priority: input.priority || (input.reason === 'privacy_leak' || input.reason === 'harassment' ? 'urgent' : 'medium'),
      status: 'open',
      linkedPublishingReportId,
      createdAt: now,
      updatedAt: now,
    };

    this.moderationItems.set(item.id, item);
    securityAudit.log({
      actorId: actor.uid,
      action: 'MODERATION_ITEM_REPORTED',
      targetType: item.sourceType,
      targetId: item.targetId,
      severity: item.priority === 'urgent' ? 'critical' : 'warn',
      details: { moderationItemId: item.id, reason: item.reason },
    });
    eventBus.publish('MODERATION_ITEM_CREATED', { itemId: item.id, priority: item.priority });
    return item;
  }

  listModerationQueue(
    actor: AuthContextUser,
    filters?: { status?: ModerationQueueItem['status'] | 'all'; priority?: ModerationPriority | 'all' }
  ): ModerationQueueItem[] {
    this.assertCanAct(actor, Permissions.CAN_MODERATE_CONTENT, 'list_moderation_queue');
    this.syncPublishingReportsIntoQueue();

    return Array.from(this.moderationItems.values())
      .filter((item) => {
        // Org admins only view items belonging to their isolated organization (or general items if super_admin/moderator)
        if (actor.role === 'org_admin') {
          if (!actor.orgId || item.orgId !== actor.orgId) return false;
        }
        if (filters?.status && filters.status !== 'all' && item.status !== filters.status) return false;
        if (filters?.priority && filters.priority !== 'all' && item.priority !== filters.priority) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  claimModerationItem(actor: AuthContextUser, itemId: string): ModerationQueueItem {
    this.assertCanAct(actor, Permissions.CAN_MODERATE_CONTENT, 'claim_moderation_item');
    this.syncPublishingReportsIntoQueue();
    const item = this.moderationItems.get(itemId);
    if (!item) throw new AdminOperationsError(404, 'Moderation queue item not found.');
    if (actor.role === 'org_admin') this.assertOrgBoundary(actor, item.orgId, 'claim_moderation_item');

    item.status = 'under_review';
    item.assignedModeratorUid = actor.uid;
    item.updatedAt = new Date().toISOString();

    securityAudit.log({
      actorId: actor.uid,
      action: 'MODERATION_ITEM_CLAIMED',
      targetType: 'moderation_item',
      targetId: item.id,
      severity: 'info',
    });
    return item;
  }

  decideModerationItem(
    actor: AuthContextUser,
    itemId: string,
    decision: ModerationDecisionAction,
    resolutionNote: string
  ): ModerationQueueItem {
    this.assertCanAct(actor, Permissions.CAN_MODERATE_CONTENT, 'decide_moderation_item');
    this.syncPublishingReportsIntoQueue();
    const item = this.moderationItems.get(itemId);
    if (!item) throw new AdminOperationsError(404, 'Moderation queue item not found.');
    if (actor.role === 'org_admin') this.assertOrgBoundary(actor, item.orgId, 'decide_moderation_item');

    const now = new Date().toISOString();
    const cleanNote = sanitizeShortText(resolutionNote, 400);
    if (cleanNote.length < 3) {
      throw new AdminOperationsError(400, 'Moderation decision requires a brief rationale note.');
    }

    item.assignedModeratorUid = actor.uid;
    item.decision = decision;
    item.resolutionNote = cleanNote;
    item.updatedAt = now;
    item.resolvedAt = now;

    if (decision === 'dismiss') {
      item.status = 'resolved_dismissed';
    } else if (decision === 'warn_creator') {
      item.status = 'resolved_warning';
    } else if (decision === 'request_changes') {
      item.status = 'resolved_changes_requested';
    } else {
      item.status = 'resolved_removed';
    }

    // Propagate status to Phase 10 publishing engine if linked or marketplace resource
    if (item.linkedPublishingReportId) {
      const mapped =
        decision === 'dismiss'
          ? 'dismiss'
          : decision === 'remove_content'
          ? 'takedown'
          : 'request_changes';
      try {
        publishingEngine.resolveModerationReport(
          item.linkedPublishingReportId,
          actor.uid,
          mapped,
          cleanNote,
          true
        );
      } catch {
        // Report might already be resolved
      }
    } else if (item.entityType && (decision === 'remove_content' || decision === 'request_changes')) {
      publishingEngine.adminSetResourcePublicationStatus(
        item.entityType,
        item.targetId,
        'unpublished',
        actor.uid,
        'Moderator',
        cleanNote
      );
    }

    if (item.contentOwnerUid && item.contentOwnerUid !== 'unknown_owner') {
      notificationService.send(
        item.contentOwnerUid,
        `Moderation Update: ${item.targetTitle}`,
        `Decision: ${decision.replace(/_/g, ' ')}. Note: ${cleanNote}. You may submit a formal appeal if you believe this decision was in error.`,
        decision === 'dismiss' ? 'info' : 'warning',
        'system'
      );
    }

    securityAudit.log({
      actorId: actor.uid,
      action: `MODERATION_DECISION_${decision.toUpperCase()}`,
      targetType: item.sourceType,
      targetId: item.targetId,
      severity: decision === 'remove_content' ? 'critical' : 'warn',
      details: { moderationItemId: item.id, note: cleanNote },
    });
    eventBus.publish('MODERATION_ITEM_RESOLVED', { itemId: item.id, decision });
    return item;
  }

  // ============================================================================
  // 9. Moderation Appeals
  // ============================================================================

  submitModerationAppeal(
    actor: AuthContextUser,
    input: {
      moderationItemId: string;
      grounds: string;
      evidenceSummary: string;
    }
  ): ModerationAppeal {
    this.syncPublishingReportsIntoQueue();
    const item = this.moderationItems.get(input.moderationItemId);
    if (!item) {
      throw new AdminOperationsError(404, 'Referenced moderation item not found.');
    }

    const isOwner = item.contentOwnerUid === actor.uid;
    if (!isOwner && !hasPermission(actor, Permissions.CAN_REVIEW_APPEALS)) {
      throw new AdminOperationsError(403, 'Only the affected creator/user may file an appeal for this item.');
    }

    const grounds = sanitizeShortText(input.grounds, 600);
    const evidenceSummary = sanitizeShortText(input.evidenceSummary, 600);
    if (grounds.length < 5) {
      throw new AdminOperationsError(400, 'Please provide clear grounds for the appeal.');
    }

    const now = new Date().toISOString();
    const appeal: ModerationAppeal = {
      id: makeId('appeal'),
      moderationItemId: item.id,
      targetId: item.targetId,
      targetTitle: item.targetTitle,
      appellantUid: actor.uid,
      appellantMasked: maskActorDisplay(actor.uid, actor.displayName, actor.email),
      orgId: item.orgId,
      grounds,
      evidenceSummary,
      status: 'submitted',
      originalModeratorUid: item.assignedModeratorUid,
      createdAt: now,
      updatedAt: now,
    };
    this.appeals.set(appeal.id, appeal);

    securityAudit.log({
      actorId: actor.uid,
      action: 'MODERATION_APPEAL_SUBMITTED',
      targetType: 'moderation_appeal',
      targetId: appeal.id,
      severity: 'info',
      details: { moderationItemId: item.id, targetId: item.targetId },
    });
    eventBus.publish('MODERATION_APPEAL_SUBMITTED', { appealId: appeal.id });
    return appeal;
  }

  listAppeals(actor: AuthContextUser): ModerationAppeal[] {
    const canReview = hasPermission(actor, Permissions.CAN_REVIEW_APPEALS);
    return Array.from(this.appeals.values())
      .filter((a) => {
        if (canReview) {
          if (actor.role === 'org_admin') {
            return Boolean(actor.orgId && a.orgId === actor.orgId);
          }
          return true;
        }
        return a.appellantUid === actor.uid;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  reviewModerationAppeal(
    actor: AuthContextUser,
    appealId: string,
    outcome: Exclude<ModerationAppealStatus, 'submitted'>,
    reviewerNote: string
  ): ModerationAppeal {
    this.assertCanAct(actor, Permissions.CAN_REVIEW_APPEALS, 'review_moderation_appeal');
    const appeal = this.appeals.get(appealId);
    if (!appeal) throw new AdminOperationsError(404, 'Moderation appeal not found.');
    if (actor.role === 'org_admin') this.assertOrgBoundary(actor, appeal.orgId, 'review_moderation_appeal');

    if (appeal.originalModeratorUid && appeal.originalModeratorUid === actor.uid && actor.role !== 'super_admin') {
      throw new AdminOperationsError(
        403,
        'Independent reviewer required: original moderator cannot adjudicate their own appeal.'
      );
    }

    const cleanNote = sanitizeShortText(reviewerNote, 400);
    if (cleanNote.length < 3) {
      throw new AdminOperationsError(400, 'Appeal decision requires a reviewer rationale note.');
    }

    const now = new Date().toISOString();
    appeal.status = outcome;
    appeal.reviewerUid = actor.uid;
    appeal.reviewerNote = cleanNote;
    appeal.updatedAt = now;
    if (outcome === 'upheld' || outcome === 'overturned_restored' || outcome === 'modified') {
      appeal.resolvedAt = now;
    }

    const modItem = this.moderationItems.get(appeal.moderationItemId);
    if (outcome === 'overturned_restored' && modItem) {
      modItem.status = 'resolved_dismissed';
      modItem.resolutionNote = `Appeal overturned: ${cleanNote}`;
      modItem.updatedAt = now;
      if (modItem.entityType) {
        publishingEngine.adminSetResourcePublicationStatus(
          modItem.entityType,
          modItem.targetId,
          'published',
          actor.uid,
          'Appeals Review Board',
          `Restored via appeal ${appeal.id}: ${cleanNote}`
        );
      }
    }

    notificationService.send(
      appeal.appellantUid,
      `Appeal ${outcome.replace(/_/g, ' ')}: ${appeal.targetTitle}`,
      cleanNote,
      outcome === 'overturned_restored' ? 'success' : 'info',
      'system'
    );

    securityAudit.log({
      actorId: actor.uid,
      action: `MODERATION_APPEAL_${outcome.toUpperCase()}`,
      targetType: 'moderation_appeal',
      targetId: appeal.id,
      severity: outcome === 'overturned_restored' ? 'warn' : 'info',
      details: { moderationItemId: appeal.moderationItemId, note: cleanNote },
    });
    eventBus.publish('MODERATION_APPEAL_REVIEWED', { appealId: appeal.id, outcome });
    return appeal;
  }

  // ============================================================================
  // 8. Incident Management
  // ============================================================================

  listIncidents(includeInternalRootCause = false): PlatformIncident[] {
    return Array.from(this.incidents.values())
      .map((inc) =>
        includeInternalRootCause
          ? inc
          : { ...inc, internalRootCause: undefined }
      )
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  createIncident(
    actor: AuthContextUser,
    input: {
      title: string;
      severity: IncidentSeverity;
      affectedServices: string[];
      publicSummary: string;
      internalRootCause?: string;
    }
  ): PlatformIncident {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_INCIDENTS, 'create_incident');
    const title = sanitizeShortText(input.title, 180);
    if (title.length < 4) throw new AdminOperationsError(400, 'Incident title must be at least 4 characters.');
    const now = new Date().toISOString();
    const incident: PlatformIncident = {
      id: makeId('inc'),
      title,
      severity: input.severity,
      status: 'investigating',
      affectedServices: input.affectedServices.map((s) => sanitizeShortText(s, 50)).filter(Boolean).slice(0, 12),
      ownerUid: actor.uid,
      publicSummary: sanitizeShortText(input.publicSummary, 400),
      internalRootCause: input.internalRootCause
        ? sanitizeShortText(input.internalRootCause, 500)
        : undefined,
      timeline: [
        {
          id: makeId('tl'),
          status: 'investigating',
          message: sanitizeShortText(input.publicSummary, 300) || 'Incident opened for triage.',
          authorUid: actor.uid,
          createdAt: now,
        },
      ],
      startedAt: now,
      updatedAt: now,
    };
    this.incidents.set(incident.id, incident);

    securityAudit.log({
      actorId: actor.uid,
      action: 'INCIDENT_CREATED',
      targetType: 'incident',
      targetId: incident.id,
      severity: input.severity === 'sev1' || input.severity === 'sev2' ? 'critical' : 'warn',
      details: { severity: input.severity, services: incident.affectedServices },
    });
    eventBus.publish('PLATFORM_INCIDENT_OPENED', { incidentId: incident.id, severity: incident.severity });
    return incident;
  }

  updateIncidentStatus(
    actor: AuthContextUser,
    incidentId: string,
    input: {
      status: IncidentStatus;
      message: string;
      internalRootCause?: string;
    }
  ): PlatformIncident {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_INCIDENTS, 'update_incident');
    const inc = this.incidents.get(incidentId);
    if (!inc) throw new AdminOperationsError(404, 'Incident not found.');

    const now = new Date().toISOString();
    inc.status = input.status;
    inc.updatedAt = now;
    if (input.status === 'resolved' || input.status === 'postmortem_published') {
      inc.resolvedAt = inc.resolvedAt || now;
    }
    if (input.internalRootCause !== undefined) {
      inc.internalRootCause = sanitizeShortText(input.internalRootCause, 600);
    }
    const cleanMsg = sanitizeShortText(input.message, 400);
    inc.publicSummary = cleanMsg || inc.publicSummary;
    inc.timeline.push({
      id: makeId('tl'),
      status: input.status,
      message: cleanMsg || `Status transitioned to ${input.status}`,
      authorUid: actor.uid,
      createdAt: now,
    });

    securityAudit.log({
      actorId: actor.uid,
      action: `INCIDENT_STATUS_${input.status.toUpperCase()}`,
      targetType: 'incident',
      targetId: inc.id,
      severity: input.status === 'resolved' || input.status === 'postmortem_published' ? 'info' : 'warn',
    });
    eventBus.publish('PLATFORM_INCIDENT_UPDATED', { incidentId: inc.id, status: inc.status });
    return inc;
  }

  // ============================================================================
  // 6. User Support Management (Strict PII Masking)
  // ============================================================================

  createSupportTicket(
    actor: AuthContextUser,
    input: {
      category: SupportTicketCategory;
      subject: string;
      description: string;
      priority?: SupportTicketPriority;
      orgId?: string;
    }
  ): SupportTicket {
    const subject = sanitizeShortText(input.subject, 160);
    const description = sanitizeShortText(input.description, 1500);
    if (subject.length < 3 || description.length < 5) {
      throw new AdminOperationsError(400, 'Support ticket requires a descriptive subject and summary.');
    }
    const now = new Date().toISOString();
    const ticket: SupportTicket = {
      id: makeId('sup'),
      requesterUid: actor.uid,
      requesterLabel: maskActorDisplay(actor.uid, actor.displayName, actor.email),
      maskedContact: maskEmailAddress(actor.email),
      orgId: input.orgId || actor.orgId,
      category: input.category,
      subject,
      description,
      priority: input.priority || 'normal',
      status: 'open',
      messages: [
        {
          id: makeId('smsg'),
          senderRole: 'requester',
          senderUid: actor.uid,
          body: description,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    this.supportTickets.set(ticket.id, ticket);

    securityAudit.log({
      actorId: actor.uid,
      action: 'SUPPORT_TICKET_CREATED',
      targetType: 'support_ticket',
      targetId: ticket.id,
      severity: 'info',
      details: { category: ticket.category, priority: ticket.priority },
    });
    return ticket;
  }

  listSupportTickets(actor: AuthContextUser): SupportTicket[] {
    const canManage = hasPermission(actor, Permissions.CAN_MANAGE_SUPPORT);
    return Array.from(this.supportTickets.values())
      .filter((t) => {
        if (!canManage) return t.requesterUid === actor.uid;
        if (actor.role === 'org_admin') {
          return Boolean(actor.orgId && t.orgId === actor.orgId) || t.requesterUid === actor.uid;
        }
        return true;
      })
      .map((t) => ({
        ...t,
        // Never leak internal agent-only notes to ordinary requesters
        messages: canManage ? t.messages : t.messages.filter((m) => !m.internalOnly),
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  updateSupportTicket(
    actor: AuthContextUser,
    ticketId: string,
    input: {
      status?: SupportTicketStatus;
      replyBody?: string;
      internalOnly?: boolean;
      assignToSelf?: boolean;
    }
  ): SupportTicket {
    const ticket = this.supportTickets.get(ticketId);
    if (!ticket) throw new AdminOperationsError(404, 'Support ticket not found.');

    const canManage = hasPermission(actor, Permissions.CAN_MANAGE_SUPPORT);
    if (!canManage && ticket.requesterUid !== actor.uid) {
      throw new AdminOperationsError(403, 'Access denied to another user’s support ticket.');
    }
    if (canManage && actor.role === 'org_admin' && ticket.requesterUid !== actor.uid) {
      this.assertOrgBoundary(actor, ticket.orgId, 'manage_support_ticket');
    }

    const now = new Date().toISOString();
    if (canManage && input.status) {
      ticket.status = input.status;
      if (input.status === 'resolved' || input.status === 'closed') {
        ticket.resolvedAt = now;
      }
    }
    if (canManage && input.assignToSelf) {
      ticket.assigneeUid = actor.uid;
    }
    if (input.replyBody && input.replyBody.trim()) {
      ticket.messages.push({
        id: makeId('smsg'),
        senderRole: canManage && ticket.requesterUid !== actor.uid ? 'support_agent' : 'requester',
        senderUid: actor.uid,
        body: redactSensitiveString(sanitizeShortText(input.replyBody, 1200)),
        internalOnly: canManage ? Boolean(input.internalOnly) : false,
        createdAt: now,
      });
    }
    ticket.updatedAt = now;

    if (canManage) {
      securityAudit.log({
        actorId: actor.uid,
        action: 'SUPPORT_TICKET_UPDATED',
        targetType: 'support_ticket',
        targetId: ticket.id,
        severity: 'info',
        details: { status: ticket.status },
      });
      if (!input.internalOnly && input.replyBody) {
        notificationService.send(
          ticket.requesterUid,
          `Support Update: ${ticket.subject}`,
          `Your ticket status is now "${ticket.status.replace(/_/g, ' ')}".`,
          'info',
          'system'
        );
      }
    }
    return ticket;
  }

  // ============================================================================
  // 5 & 11. Organization Management & Institution Administration
  // ============================================================================

  listOrganizations(actor: AuthContextUser): OrganizationRecord[] {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'list_organizations');
    const all = Array.from(this.organizations.values()).map((org) => ({
      ...org,
      ssoConfig: this.organizationSsoVault.get(org.id)?.publicView,
    }));
    if (actor.role === 'super_admin') return all;
    return all.filter((o) => actor.orgId && o.id === actor.orgId);
  }

  createOrganization(
    actor: AuthContextUser,
    input: {
      name: string;
      type: OrganizationType;
      dataResidency?: OrganizationRecord['dataResidency'];
      seatLimit?: number;
      verifiedDomain?: string;
      primaryAdminUid?: string;
    }
  ): OrganizationRecord {
    if (actor.role !== 'super_admin') {
      throw new AdminOperationsError(403, 'Platform super_admin role required to provision new organizations.');
    }
    const name = sanitizeShortText(input.name, 120);
    if (name.length < 2) throw new AdminOperationsError(400, 'Organization name must be at least 2 characters.');

    const now = new Date().toISOString();
    const id = makeId('org');
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || id;

    const org: OrganizationRecord = {
      id,
      name,
      slug,
      type: input.type,
      status: 'active',
      dataResidency: input.dataResidency || 'us-central',
      seatLimit: Math.max(5, Math.min(100_000, Number(input.seatLimit) || 250)),
      activeSeats: 1,
      verifiedDomain: input.verifiedDomain ? sanitizeShortText(input.verifiedDomain, 120).toLowerCase() : undefined,
      primaryAdminUid: input.primaryAdminUid || actor.uid,
      linkedInstitutionIds: [],
      complianceTags: ['Strict-Tenant-Isolation'],
      isolationEnforced: true,
      createdAt: now,
      updatedAt: now,
    };
    this.organizations.set(org.id, org);

    securityAudit.log({
      actorId: actor.uid,
      action: 'ORGANIZATION_CREATED',
      targetType: 'organization',
      targetId: org.id,
      severity: 'info',
      details: { name: org.name, residency: org.dataResidency },
    });
    return org;
  }

  updateOrganization(
    actor: AuthContextUser,
    orgId: string,
    patch: {
      status?: OrganizationStatus;
      seatLimit?: number;
      verifiedDomain?: string;
      dataResidency?: OrganizationRecord['dataResidency'];
    }
  ): OrganizationRecord {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'update_organization');
    this.assertOrgBoundary(actor, orgId, 'update_organization');
    const org = this.organizations.get(orgId);
    if (!org) throw new AdminOperationsError(404, 'Organization not found.');

    if (patch.status && actor.role === 'super_admin') {
      org.status = patch.status;
    }
    if (typeof patch.seatLimit === 'number' && actor.role === 'super_admin') {
      org.seatLimit = Math.max(5, Math.min(100_000, Math.round(patch.seatLimit)));
    }
    if (patch.verifiedDomain !== undefined) {
      org.verifiedDomain = sanitizeShortText(patch.verifiedDomain, 120).toLowerCase() || undefined;
    }
    if (patch.dataResidency && actor.role === 'super_admin') {
      org.dataResidency = patch.dataResidency;
    }
    org.updatedAt = new Date().toISOString();

    securityAudit.log({
      actorId: actor.uid,
      action: 'ORGANIZATION_UPDATED',
      targetType: 'organization',
      targetId: org.id,
      severity: patch.status === 'suspended' ? 'critical' : 'info',
      details: { status: org.status, seatLimit: org.seatLimit },
    });
    return {
      ...org,
      ssoConfig: this.organizationSsoVault.get(org.id)?.publicView,
    };
  }

  private assertSafeHttpsUrl(rawUrl: string, fieldLabel: string): string {
    const trimmed = rawUrl.trim();
    if (!trimmed.toLowerCase().startsWith('https://') || !isSafeExternalHttpUrl(trimmed)) {
      throw new AdminOperationsError(
        400,
        `${fieldLabel} must be a valid public HTTPS URL and cannot target local or private network addresses.`
      );
    }
    return trimmed;
  }

  getOrganizationSso(actor: AuthContextUser, orgId: string): OrganizationSsoPublicView | null {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'get_organization_sso');
    this.assertOrgBoundary(actor, orgId, 'get_organization_sso');
    const org = this.organizations.get(orgId);
    if (!org) throw new AdminOperationsError(404, 'Organization not found.');
    return this.organizationSsoVault.get(orgId)?.publicView || null;
  }

  configureOrganizationSso(
    actor: AuthContextUser,
    orgId: string,
    input: OrganizationSsoConfigInput
  ): OrganizationSsoPublicView {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'configure_organization_sso');
    this.assertOrgBoundary(actor, orgId, 'configure_organization_sso');
    const org = this.organizations.get(orgId);
    if (!org) throw new AdminOperationsError(404, 'Organization not found.');

    const allowedDomains = Array.from(
      new Set(
        (input.allowedDomains || [])
          .map((d) => sanitizeShortText(d, 120).toLowerCase().replace(/^@/, ''))
          .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))
      )
    ).slice(0, 12);

    if (allowedDomains.length === 0 && org.verifiedDomain) {
      allowedDomains.push(org.verifiedDomain.toLowerCase());
    }
    if (allowedDomains.length === 0) {
      throw new AdminOperationsError(400, 'At least one valid organization email domain is required for SSO.');
    }

    const allowedDefaultRoles: Array<Exclude<UserRole, 'super_admin'>> = [
      'student',
      'teacher',
      'moderator',
      'org_admin',
    ];
    if (!allowedDefaultRoles.includes(input.defaultRoleOnProvision)) {
      throw new AdminOperationsError(403, 'SSO cannot provision platform super_admin accounts.');
    }

    const existing = this.organizationSsoVault.get(orgId);
    let clientSecretEncrypted = existing?.clientSecretEncrypted;
    let x509CertPemEncrypted = existing?.x509CertPemEncrypted;
    const now = new Date().toISOString();

    const publicView: OrganizationSsoPublicView = {
      orgId,
      enabled: Boolean(input.enabled),
      protocol: input.protocol,
      enforceForVerifiedDomain: Boolean(input.enforceForVerifiedDomain),
      allowedDomains,
      defaultRoleOnProvision: input.defaultRoleOnProvision,
      updatedByUid: actor.uid,
      updatedAt: now,
    };

    if (input.protocol === 'oidc') {
      if (!input.oidc) {
        throw new AdminOperationsError(400, 'OIDC configuration fields are required when protocol is oidc.');
      }
      const issuerUrl = this.assertSafeHttpsUrl(input.oidc.issuerUrl, 'OIDC Issuer URL');
      const authorizationEndpoint = this.assertSafeHttpsUrl(
        input.oidc.authorizationEndpoint,
        'OIDC Authorization Endpoint'
      );
      const tokenEndpoint = this.assertSafeHttpsUrl(input.oidc.tokenEndpoint, 'OIDC Token Endpoint');
      const jwksUri = this.assertSafeHttpsUrl(input.oidc.jwksUri, 'OIDC JWKS URI');
      const clientId = sanitizeShortText(input.oidc.clientId, 160);
      if (clientId.length < 3) {
        throw new AdminOperationsError(400, 'OIDC clientId is required.');
      }

      const rawSecret = input.oidc.clientSecret?.trim();
      let lastFour = existing?.publicView.oidc?.clientSecretLastFour;
      if (rawSecret && rawSecret.length > 0) {
        if (rawSecret.length < 8) {
          throw new AdminOperationsError(400, 'OIDC clientSecret must be at least 8 characters.');
        }
        clientSecretEncrypted = encryptSensitive(rawSecret);
        lastFour = rawSecret.slice(-4);
      }

      publicView.oidc = {
        issuerUrl,
        clientId,
        authorizationEndpoint,
        tokenEndpoint,
        jwksUri,
        clientSecretConfigured: Boolean(clientSecretEncrypted),
        clientSecretLastFour: lastFour,
      };
    } else {
      if (!input.saml) {
        throw new AdminOperationsError(400, 'SAML 2.0 configuration fields are required when protocol is saml2.');
      }
      const idpEntityId = this.assertSafeHttpsUrl(input.saml.idpEntityId, 'SAML IdP Entity ID');
      const ssoUrl = this.assertSafeHttpsUrl(input.saml.ssoUrl, 'SAML SSO URL');
      const spEntityId =
        input.saml.spEntityId?.trim() || `https://app.quizme.edu/sso/saml/${org.slug}`;

      const rawPem = input.saml.x509CertificatePem?.trim();
      let certFingerprint = existing?.publicView.saml?.certificateFingerprintSha256;
      if (rawPem && rawPem.length > 0) {
        if (!rawPem.includes('BEGIN CERTIFICATE') || !rawPem.includes('END CERTIFICATE')) {
          throw new AdminOperationsError(400, 'Invalid X.509 PEM certificate envelope.');
        }
        x509CertPemEncrypted = encryptSensitive(rawPem);
        certFingerprint = sha256Hex(rawPem).slice(0, 32);
      }

      publicView.saml = {
        idpEntityId,
        ssoUrl,
        spEntityId,
        certificateConfigured: Boolean(x509CertPemEncrypted),
        certificateFingerprintSha256: certFingerprint,
      };
    }

    this.organizationSsoVault.set(orgId, {
      publicView,
      clientSecretEncrypted,
      x509CertPemEncrypted,
    });
    org.updatedAt = now;

    securityAudit.log({
      actorId: actor.uid,
      action: 'ORGANIZATION_SSO_CONFIGURED',
      targetType: 'organization',
      targetId: orgId,
      severity: 'info',
      details: {
        protocol: publicView.protocol,
        enabled: publicView.enabled,
        domains: publicView.allowedDomains,
      },
    });
    return publicView;
  }

  verifyOrganizationSsoMapping(
    actor: AuthContextUser,
    orgId: string,
    input: SsoAssertionVerificationInput
  ): SsoAssertionVerificationResult {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'verify_organization_sso');
    this.assertOrgBoundary(actor, orgId, 'verify_organization_sso');
    const vaultEntry = this.organizationSsoVault.get(orgId);
    if (!vaultEntry) {
      throw new AdminOperationsError(404, 'SSO is not configured for this organization yet.');
    }
    const cfg = vaultEntry.publicView;
    const blockedReasons: string[] = [];
    const warnings: string[] = [];

    const emailParts = input.email.trim().toLowerCase().split('@');
    const domain = emailParts.length === 2 ? emailParts[1] : '';
    if (!domain || !cfg.allowedDomains.includes(domain)) {
      blockedReasons.push(`Email domain "${domain || 'invalid'}" is not in allowedDomains (${cfg.allowedDomains.join(', ')}).`);
    }
    if (input.claimedOrgId && input.claimedOrgId !== orgId) {
      blockedReasons.push(`Cross-tenant org claim "${input.claimedOrgId}" rejected for tenant "${orgId}".`);
    }

    let assignedRole: Exclude<UserRole, 'super_admin'> = cfg.defaultRoleOnProvision;
    const claimedRole = input.claimedRole?.trim().toLowerCase();
    if (claimedRole) {
      if (claimedRole === 'super_admin' || claimedRole === 'platform_admin') {
        blockedReasons.push('IdP claim attempting super_admin privilege escalation was blocked.');
      } else if (
        claimedRole === 'student' ||
        claimedRole === 'teacher' ||
        claimedRole === 'moderator' ||
        claimedRole === 'org_admin'
      ) {
        assignedRole = claimedRole;
      } else {
        warnings.push(`Unrecognized claimedRole "${claimedRole}" fell back to "${cfg.defaultRoleOnProvision}".`);
      }
    }

    if (!cfg.enabled) {
      warnings.push('SSO configuration is currently disabled for end-user login.');
    }

    const accepted = blockedReasons.length === 0;
    securityAudit.log({
      actorId: actor.uid,
      action: accepted ? 'ORGANIZATION_SSO_TEST_PASSED' : 'ORGANIZATION_SSO_TEST_BLOCKED',
      targetType: 'organization',
      targetId: orgId,
      severity: accepted ? 'info' : 'warn',
      details: { domain, accepted, blockedReasons },
    });

    return {
      accepted,
      orgId,
      protocol: cfg.protocol,
      emailDomain: domain,
      assignedRole,
      blockedReasons,
      warnings,
      verifiedAt: new Date().toISOString(),
    };
  }

  listInstitutionsForAdmin(actor: AuthContextUser): InstitutionAdminSummary[] {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'list_institutions');
    const workspaces = publishingEngine.listAllInstitutionsForAdmin();

    return workspaces
      .map((inst) => {
        const meta = this.institutionMeta.get(inst.id) || {
          orgId: undefined,
          status: 'active' as const,
          verified: true,
          maxMembers: 500,
        };
        return {
          id: inst.id,
          name: inst.name,
          slug: inst.slug,
          orgId: meta.orgId,
          status: meta.status,
          verified: meta.verified,
          memberCount: inst.members.length,
          maxMembers: meta.maxMembers,
          isolationMode: inst.isolationMode,
          adminMaskedHandle: maskActorDisplay(inst.ownerUid),
          updatedAt: inst.updatedAt,
        };
      })
      .filter((summary) => {
        if (actor.role === 'super_admin') return true;
        if (summary.orgId && actor.orgId) return summary.orgId === actor.orgId;
        const raw = workspaces.find((w) => w.id === summary.id);
        return Boolean(
          raw &&
            raw.members.some(
              (m) => m.uid === actor.uid && m.role === 'institution_admin'
            )
        );
      });
  }

  createOrLinkInstitution(
    actor: AuthContextUser,
    input: {
      name: string;
      orgId?: string;
      maxMembers?: number;
      verified?: boolean;
    }
  ): InstitutionAdminSummary {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'provision_institution');
    const targetOrgId = input.orgId || actor.orgId;
    if (actor.role !== 'super_admin' && targetOrgId) {
      this.assertOrgBoundary(actor, targetOrgId, 'provision_institution');
    }

    const inst = publishingEngine.createInstitutionWorkspace(actor.uid, actor.displayName || 'Institution Admin', {
      name: input.name,
      description: targetOrgId ? `Tenant linked to organization ${targetOrgId}` : undefined,
    });
    const maxMembers = Math.max(5, Math.min(50_000, Number(input.maxMembers) || 500));
    const verified = actor.role === 'super_admin' ? Boolean(input.verified ?? true) : false;

    this.institutionMeta.set(inst.id, {
      orgId: targetOrgId,
      status: 'active',
      verified,
      maxMembers,
    });

    if (targetOrgId && this.organizations.has(targetOrgId)) {
      const org = this.organizations.get(targetOrgId)!;
      if (!org.linkedInstitutionIds.includes(inst.id)) {
        org.linkedInstitutionIds.push(inst.id);
      }
    }

    securityAudit.log({
      actorId: actor.uid,
      action: 'INSTITUTION_PROVISIONED_BY_ADMIN',
      targetType: 'institution',
      targetId: inst.id,
      severity: 'info',
      details: { orgId: targetOrgId || null, verified },
    });

    return {
      id: inst.id,
      name: inst.name,
      slug: inst.slug,
      orgId: targetOrgId,
      status: 'active',
      verified,
      memberCount: inst.members.length,
      maxMembers,
      isolationMode: inst.isolationMode,
      adminMaskedHandle: maskActorDisplay(inst.ownerUid),
      updatedAt: inst.updatedAt,
    };
  }

  updateInstitutionAdminMeta(
    actor: AuthContextUser,
    institutionId: string,
    patch: { status?: 'active' | 'pending_verification' | 'suspended'; verified?: boolean; orgId?: string; maxMembers?: number }
  ): InstitutionAdminSummary {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ORGANIZATIONS, 'update_institution_admin');
    const existing = publishingEngine.listAllInstitutionsForAdmin().find((w) => w.id === institutionId);
    if (!existing) throw new AdminOperationsError(404, 'Institution workspace not found.');

    const currentMeta = this.institutionMeta.get(institutionId) || {
      orgId: undefined,
      status: 'active' as const,
      verified: true,
      maxMembers: 500,
    };
    if (actor.role !== 'super_admin') {
      this.assertOrgBoundary(actor, currentMeta.orgId, 'update_institution_admin');
    }

    const updated = {
      orgId: patch.orgId !== undefined && actor.role === 'super_admin' ? patch.orgId : currentMeta.orgId,
      status: patch.status || currentMeta.status,
      verified: patch.verified !== undefined && actor.role === 'super_admin' ? patch.verified : currentMeta.verified,
      maxMembers:
        typeof patch.maxMembers === 'number'
          ? Math.max(5, Math.min(50_000, Math.round(patch.maxMembers)))
          : currentMeta.maxMembers,
    };
    this.institutionMeta.set(institutionId, updated);

    securityAudit.log({
      actorId: actor.uid,
      action: 'INSTITUTION_STATUS_UPDATED',
      targetType: 'institution',
      targetId: institutionId,
      severity: updated.status === 'suspended' ? 'warn' : 'info',
      details: updated,
    });

    return {
      id: existing.id,
      name: existing.name,
      slug: existing.slug,
      orgId: updated.orgId,
      status: updated.status,
      verified: updated.verified,
      memberCount: existing.members.length,
      maxMembers: updated.maxMembers,
      isolationMode: existing.isolationMode,
      adminMaskedHandle: maskActorDisplay(existing.ownerUid),
      updatedAt: existing.updatedAt,
    };
  }

  // ============================================================================
  // 12. Content Quality Review
  // ============================================================================

  listContentQualityReviews(actor: AuthContextUser): ContentQualityReviewItem[] {
    this.assertCanAct(actor, Permissions.CAN_MODERATE_CONTENT, 'list_quality_reviews');
    return Array.from(this.qualityReviews.values())
      .filter((q) => (actor.role === 'org_admin' ? Boolean(actor.orgId && q.orgId === actor.orgId) : true))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }

  submitContentQualityReview(
    actor: AuthContextUser,
    input: {
      resourceType: ContentQualityReviewItem['resourceType'];
      resourceId: string;
      title: string;
      subject: string;
      orgId?: string;
      licenseId?: ContentQualityReviewItem['licenseId'];
      attributionComplete?: boolean;
      accessibilityReady?: boolean;
    }
  ): ContentQualityReviewItem {
    const now = new Date().toISOString();
    const item: ContentQualityReviewItem = {
      id: makeId('qr'),
      resourceType: input.resourceType,
      resourceId: sanitizeShortText(input.resourceId, 128),
      title: sanitizeShortText(input.title, 180) || 'Submitted Content',
      subject: sanitizeShortText(input.subject, 80) || 'General',
      authorUid: actor.uid,
      authorName: maskActorDisplay(actor.uid, actor.displayName, actor.email),
      orgId: input.orgId,
      licenseId: input.licenseId || 'CC-BY-4.0',
      attributionComplete: Boolean(input.attributionComplete ?? true),
      accessibilityReady: Boolean(input.accessibilityReady ?? true),
      accuracyScore: 0,
      clarityScore: 0,
      status: 'queued',
      reviewNotes: 'Queued for rubric quality review.',
      submittedAt: now,
    };
    this.qualityReviews.set(item.id, item);
    return item;
  }

  evaluateContentQualityReview(
    actor: AuthContextUser,
    reviewId: string,
    input: {
      status: ContentQualityStatus;
      accuracyScore: number;
      clarityScore: number;
      attributionComplete: boolean;
      accessibilityReady: boolean;
      reviewNotes: string;
    }
  ): ContentQualityReviewItem {
    this.assertCanAct(actor, Permissions.CAN_MODERATE_CONTENT, 'evaluate_quality_review');
    const item = this.qualityReviews.get(reviewId);
    if (!item) throw new AdminOperationsError(404, 'Content quality review record not found.');
    if (actor.role === 'org_admin') this.assertOrgBoundary(actor, item.orgId, 'evaluate_quality_review');

    const now = new Date().toISOString();
    item.status = input.status;
    item.accuracyScore = Math.max(0, Math.min(100, Math.round(input.accuracyScore)));
    item.clarityScore = Math.max(0, Math.min(100, Math.round(input.clarityScore)));
    item.attributionComplete = input.attributionComplete;
    item.accessibilityReady = input.accessibilityReady;
    item.reviewerUid = actor.uid;
    item.reviewNotes = sanitizeShortText(input.reviewNotes, 500);
    item.reviewedAt = now;

    if (item.resourceType !== 'quiz_deck' && item.resourceType !== 'question_batch') {
      const key = `${item.resourceType}:${item.resourceId}`;
      const existing = this.marketplaceCuration.get(key) || { featured: false, verifiedCurriculum: false };
      this.marketplaceCuration.set(key, {
        featured: input.status === 'approved_featured' ? true : existing.featured,
        verifiedCurriculum: input.status === 'approved_featured',
      });
    }

    securityAudit.log({
      actorId: actor.uid,
      action: `CONTENT_QUALITY_${input.status.toUpperCase()}`,
      targetType: item.resourceType,
      targetId: item.resourceId,
      severity: input.status === 'rejected' ? 'warn' : 'info',
      details: { accuracyScore: item.accuracyScore, clarityScore: item.clarityScore },
    });
    return item;
  }

  // ============================================================================
  // 13. Extension Approval Management
  // ============================================================================

  listExtensionSubmissions(actor: AuthContextUser): ExtensionSubmission[] {
    this.assertCanAct(actor, Permissions.CAN_REVIEW_EXTENSIONS, 'list_extension_submissions');
    return Array.from(this.extensionSubmissions.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
  }

  submitExtensionForApproval(actor: AuthContextUser, manifest: PluginManifest): ExtensionSubmission {
    const now = new Date().toISOString();
    const id = `extsub_${manifest.id}`;
    const elevated = manifest.permissions.some((p) => ELEVATED_PLUGIN_PERMISSIONS.has(p));
    const sub: ExtensionSubmission = {
      id,
      manifest,
      publisherUid: actor.uid,
      publisherName: maskActorDisplay(actor.uid, actor.displayName, actor.email),
      riskLevel: elevated ? 'medium' : 'low',
      requestedPermissions: [...manifest.permissions],
      status: 'submitted',
      reviewNotes: 'Pending security scan & permission verification.',
      securityChecks: {
        manifestValid: Boolean(manifest.id && manifest.name && manifest.hooks.length > 0),
        noNetworkExfiltration: true,
        scopedPermissionsOnly: manifest.permissions.length <= 4,
      },
      submittedAt: now,
      updatedAt: now,
    };
    this.extensionSubmissions.set(sub.id, sub);
    securityAudit.log({
      actorId: actor.uid,
      action: 'EXTENSION_SUBMITTED_FOR_REVIEW',
      targetType: 'extension',
      targetId: manifest.id,
      severity: 'info',
    });
    return sub;
  }

  reviewExtensionSubmission(
    actor: AuthContextUser,
    submissionId: string,
    decision: ExtensionApprovalStatus,
    reviewNotes: string,
    verifiedOfficial = false
  ): ExtensionSubmission {
    this.assertCanAct(actor, Permissions.CAN_REVIEW_EXTENSIONS, 'review_extension_submission');
    const sub = this.extensionSubmissions.get(submissionId);
    if (!sub) throw new AdminOperationsError(404, 'Extension submission not found.');

    const cleanNotes = sanitizeShortText(reviewNotes, 400);
    sub.status = decision;
    sub.reviewerUid = actor.uid;
    sub.reviewNotes = cleanNotes || `Extension status updated to ${decision}`;
    sub.updatedAt = new Date().toISOString();

    if (decision === 'approved') {
      dataIntegrationsEngine.upsertMarketplaceExtension(sub.manifest, verifiedOfficial);
    } else if (decision === 'revoked' || decision === 'rejected') {
      dataIntegrationsEngine.revokeMarketplaceExtension(sub.manifest.id);
    }

    securityAudit.log({
      actorId: actor.uid,
      action: `EXTENSION_${decision.toUpperCase()}`,
      targetType: 'extension',
      targetId: sub.manifest.id,
      severity: decision === 'revoked' ? 'critical' : 'info',
      details: { note: sub.reviewNotes },
    });
    return sub;
  }

  // ============================================================================
  // 14. Resource Marketplace Administration
  // ============================================================================

  listMarketplaceAdminEntries(actor: AuthContextUser): MarketplaceAdminEntry[] {
    this.assertCanAct(actor, Permissions.CAN_ADMINISTER_MARKETPLACE, 'list_marketplace_admin');
    const resources = publishingEngine.listAllResourcesForAdmin();
    const reports = publishingEngine.listAllModerationReportsForAdmin();

    return resources
      .filter((r) => r.visibility === 'public_marketplace' || actor.role === 'super_admin')
      .map((r) => {
        const curation = this.marketplaceCuration.get(`${r.entityType}:${r.id}`) || {
          featured: false,
          verifiedCurriculum: r.status === 'published',
        };
        const openReportCount = reports.filter(
          (rep) => rep.entityId === r.id && rep.status === 'open'
        ).length;
        return {
          entityType: r.entityType,
          id: r.id,
          title: r.title,
          subject: r.subject,
          creatorUid: r.creatorUid,
          creatorName: r.creatorName,
          licenseId: r.licenseId,
          status: r.status,
          featured: curation.featured,
          verifiedCurriculum: curation.verifiedCurriculum,
          openReportCount,
          updatedAt: r.updatedAt,
        };
      });
  }

  administerMarketplaceEntry(
    actor: AuthContextUser,
    entityType: PublishableEntityType,
    entityId: string,
    input: {
      featured?: boolean;
      verifiedCurriculum?: boolean;
      publicationStatus?: 'published' | 'unpublished';
      note?: string;
    }
  ): MarketplaceAdminEntry {
    this.assertCanAct(actor, Permissions.CAN_ADMINISTER_MARKETPLACE, 'administer_marketplace_entry');
    const key = `${entityType}:${entityId}`;
    const existingCuration = this.marketplaceCuration.get(key) || {
      featured: false,
      verifiedCurriculum: false,
    };

    if (input.publicationStatus) {
      const ok = publishingEngine.adminSetResourcePublicationStatus(
        entityType,
        entityId,
        input.publicationStatus,
        actor.uid,
        'Marketplace Admin',
        input.note || `Marketplace administration set status to ${input.publicationStatus}`
      );
      if (!ok) throw new AdminOperationsError(404, 'Marketplace resource not found.');
    }

    this.marketplaceCuration.set(key, {
      featured: input.featured !== undefined ? input.featured : existingCuration.featured,
      verifiedCurriculum:
        input.verifiedCurriculum !== undefined
          ? input.verifiedCurriculum
          : existingCuration.verifiedCurriculum,
    });

    securityAudit.log({
      actorId: actor.uid,
      action: 'MARKETPLACE_RESOURCE_ADMINISTERED',
      targetType: entityType,
      targetId: entityId,
      severity: input.publicationStatus === 'unpublished' ? 'warn' : 'info',
      details: input,
    });

    const found = this.listMarketplaceAdminEntries(actor).find(
      (e) => e.entityType === entityType && e.id === entityId
    );
    if (!found) throw new AdminOperationsError(404, 'Marketplace resource not found.');
    return found;
  }

  // ============================================================================
  // 3. Localization Management Console
  // ============================================================================

  listLocaleStatuses(): LocalizationLocaleStatus[] {
    const now = new Date().toISOString();
    return SUPPORTED_LOCALES.map((loc) => {
      const cov = computeLocaleCoverage(loc.code, this.localeOverrides);
      return {
        locale: loc.code,
        englishName: loc.englishName,
        nativeName: loc.nativeName,
        dir: loc.dir,
        releaseStage: this.localeStage.get(loc.code) || 'active',
        totalKeys: cov.totalKeys,
        translatedKeys: cov.translatedKeys,
        customOverrideCount: cov.customOverriddenKeys,
        coveragePct: cov.coveragePct,
        missingKeys: cov.missingKeys,
        updatedAt: now,
      };
    });
  }

  getPublishedLocalizationOverrides(): Partial<Record<SupportedLocaleCode, Record<string, string>>> {
    return this.localeOverrides;
  }

  updateLocaleConfiguration(
    actor: AuthContextUser,
    locale: SupportedLocaleCode,
    input: {
      releaseStage?: 'active' | 'beta' | 'draft';
      overrides?: Record<string, string>;
    }
  ): LocalizationLocaleStatus {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_LOCALIZATION, 'update_localization');
    const validLocale = SUPPORTED_LOCALES.find((l) => l.code === locale);
    if (!validLocale) {
      throw new AdminOperationsError(400, `Unsupported locale code "${locale}".`);
    }

    if (input.releaseStage) {
      this.localeStage.set(locale, input.releaseStage);
    }
    if (input.overrides) {
      const cleaned = sanitizeTranslationOverrides({ [locale]: input.overrides });
      this.localeOverrides[locale] = {
        ...(this.localeOverrides[locale] || {}),
        ...(cleaned[locale] || {}),
      };
    }

    securityAudit.log({
      actorId: actor.uid,
      action: 'LOCALIZATION_CONSOLE_UPDATED',
      targetType: 'locale',
      targetId: locale,
      severity: 'info',
      details: {
        releaseStage: this.localeStage.get(locale),
        overrideKeysCount: Object.keys(input.overrides || {}).length,
      },
    });
    eventBus.publish('LOCALIZATION_OVERRIDES_PUBLISHED', { locale });

    return this.listLocaleStatuses().find((l) => l.locale === locale)!;
  }

  // ============================================================================
  // 15. Administrative Permission Templates & Role Assignment
  // ============================================================================

  listPermissionTemplates(actor: AuthContextUser): PermissionTemplate[] {
    if (!hasPermission(actor, Permissions.CAN_MANAGE_ADMIN_TEMPLATES) && !hasPermission(actor, Permissions.CAN_VIEW_AUDIT_LOGS)) {
      throw new AdminOperationsError(403, 'Administrative permissions required to inspect RBAC templates.');
    }
    return Array.from(this.permissionTemplates.values());
  }

  createPermissionTemplate(
    actor: AuthContextUser,
    input: {
      name: string;
      description: string;
      baseRole: UserRole;
      permissions: PermissionKey[];
      orgScopedOnly?: boolean;
    }
  ): PermissionTemplate {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_ADMIN_TEMPLATES, 'create_permission_template');
    const name = sanitizeShortText(input.name, 100);
    if (name.length < 3) throw new AdminOperationsError(400, 'Template name must be at least 3 characters.');

    const tpl: PermissionTemplate = {
      id: makeId('tpl'),
      name,
      description: sanitizeShortText(input.description, 300),
      baseRole: input.baseRole,
      permissions: Array.from(new Set(input.permissions)),
      orgScopedOnly: Boolean(input.orgScopedOnly),
      builtIn: false,
      updatedAt: new Date().toISOString(),
    };
    this.permissionTemplates.set(tpl.id, tpl);

    securityAudit.log({
      actorId: actor.uid,
      action: 'PERMISSION_TEMPLATE_CREATED',
      targetType: 'permission_template',
      targetId: tpl.id,
      severity: 'warn',
      details: { name: tpl.name, baseRole: tpl.baseRole, permissionCount: tpl.permissions.length },
    });
    return tpl;
  }

  assignRoleTemplate(
    actor: AuthContextUser,
    input: {
      targetUid: string;
      displayLabel?: string;
      role: UserRole;
      templateId?: string;
      orgId?: string;
    }
  ): AdminRoleAssignment {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_USERS, 'assign_admin_role');
    if (actor.role !== 'super_admin') {
      // Org admins can only assign teacher/student/org_admin inside their own org, never super_admin
      if (input.role === 'super_admin' || input.role === 'moderator') {
        throw new AdminOperationsError(403, 'Only platform super_admin can assign platform-wide moderator or super_admin roles.');
      }
      this.assertOrgBoundary(actor, input.orgId, 'assign_org_member_role');
    }

    const targetUid = input.targetUid.trim();
    if (!targetUid) throw new AdminOperationsError(400, 'Target user UID is required.');

    let tpl: PermissionTemplate | undefined;
    if (input.templateId) {
      tpl = this.permissionTemplates.get(input.templateId);
      if (!tpl) throw new AdminOperationsError(404, 'Permission template not found.');
      if (tpl.orgScopedOnly && !input.orgId) {
        throw new AdminOperationsError(400, `Template "${tpl.name}" requires an organization ID.`);
      }
    }

    setUserRoleOverride(targetUid, tpl ? tpl.baseRole : input.role);
    setUserOrgAssignment(targetUid, input.orgId);
    if (tpl) {
      setUserTemplatePermissions(targetUid, tpl.id, tpl.permissions, tpl.orgScopedOnly);
    }

    const assignment: AdminRoleAssignment = {
      uid: targetUid,
      displayLabel: maskActorDisplay(targetUid, input.displayLabel),
      role: tpl ? tpl.baseRole : input.role,
      templateId: tpl?.id,
      orgId: input.orgId,
      assignedByUid: actor.uid,
      assignedAt: new Date().toISOString(),
    };
    this.roleAssignments.set(targetUid, assignment);

    securityAudit.log({
      actorId: actor.uid,
      action: 'ADMIN_ROLE_TEMPLATE_ASSIGNED',
      targetType: 'user_role',
      targetId: targetUid,
      severity: 'critical',
      details: {
        role: assignment.role,
        templateId: assignment.templateId || null,
        orgId: assignment.orgId || null,
      },
    });
    return assignment;
  }

  revokeRoleAssignment(actor: AuthContextUser, targetUid: string): boolean {
    this.assertCanAct(actor, Permissions.CAN_MANAGE_USERS, 'revoke_admin_role');
    const existing = this.roleAssignments.get(targetUid);
    if (actor.role !== 'super_admin') {
      this.assertOrgBoundary(actor, existing?.orgId, 'revoke_org_member_role');
    }
    clearUserRoleOverride(targetUid);
    this.roleAssignments.delete(targetUid);

    securityAudit.log({
      actorId: actor.uid,
      action: 'ADMIN_ROLE_REVOKED',
      targetType: 'user_role',
      targetId: targetUid,
      severity: 'critical',
    });
    return true;
  }

  // ============================================================================
  // 10. Administrative Audit Reports (Hash-Chain Verified + PII Redacted)
  // ============================================================================

  generateAuditReport(
    actor: AuthContextUser,
    options?: {
      severity?: AuditSeverity | 'all';
      category?: string;
      limit?: number;
      includeCsv?: boolean;
    }
  ): AuditReportExport {
    this.assertCanAct(actor, Permissions.CAN_EXPORT_AUDIT_REPORTS, 'generate_audit_report');
    const limit = Math.min(500, Math.max(10, options?.limit || 100));
    const chain = securityAudit.verifyAuditChain();
    const rawLogs = securityAudit.getLogs(limit);

    const filtered = rawLogs
      .filter((entry) => {
        if (options?.severity && options.severity !== 'all' && entry.severity !== options.severity) {
          return false;
        }
        if (options?.category && options.category !== 'all') {
          const cat = options.category.toLowerCase();
          if (
            !entry.action.toLowerCase().includes(cat) &&
            !entry.targetType.toLowerCase().includes(cat)
          ) {
            return false;
          }
        }
        return true;
      })
      .map((entry) => ({
        ...entry,
        actorEmail: entry.actorEmail ? maskEmailAddress(entry.actorEmail) : undefined,
        ipAddress: undefined, // Omit raw IP from exported admin reports
        details: entry.details ? (sanitizeLogData(entry.details) as Record<string, unknown>) : undefined,
      }));

    let csvContent: string | undefined;
    if (options?.includeCsv) {
      const header = 'id,createdAt,severity,action,actorId,targetType,targetId,entryHash';
      const rows = filtered.map((e) =>
        [
          sanitizeCsvCell(e.id),
          sanitizeCsvCell(e.createdAt),
          sanitizeCsvCell(e.severity),
          sanitizeCsvCell(e.action),
          sanitizeCsvCell(e.actorId),
          sanitizeCsvCell(e.targetType),
          sanitizeCsvCell(e.targetId || ''),
          sanitizeCsvCell(e.entryHash || ''),
        ].join(',')
      );
      csvContent = [header, ...rows].join('\n');
    }

    const report: AuditReportExport = {
      reportId: makeId('audrep'),
      generatedByUid: actor.uid,
      generatedAt: new Date().toISOString(),
      filters: {
        severity: options?.severity || 'all',
        category: options?.category || 'all',
        limit,
      },
      chainValid: chain.valid,
      checkedCount: chain.checkedCount,
      entryCount: filtered.length,
      entries: filtered,
      csvContent,
    };

    this.auditReportHistory.unshift({
      reportId: report.reportId,
      generatedByUid: report.generatedByUid,
      generatedAt: report.generatedAt,
      filters: report.filters,
      chainValid: report.chainValid,
      checkedCount: report.checkedCount,
      entryCount: report.entryCount,
    });
    this.auditReportHistory = this.auditReportHistory.slice(0, 30);

    securityAudit.log({
      actorId: actor.uid,
      action: 'ADMIN_AUDIT_REPORT_EXPORTED',
      targetType: 'audit_report',
      targetId: report.reportId,
      severity: 'info',
      details: { entryCount: report.entryCount, chainValid: report.chainValid },
    });

    return report;
  }

  // ============================================================================
  // 7. Operational Analytics & Unified Snapshot
  // ============================================================================

  computeOperationalAnalytics(): OperationalAnalyticsSnapshot {
    this.syncPublishingReportsIntoQueue();
    const metrics = performanceMonitor.getMetrics();
    const totalRequests = metrics.reduce((acc, m) => acc + m.count, 0);
    const totalErrors = metrics.reduce((acc, m) => acc + m.errorCount, 0);
    const totalDuration = metrics.reduce((acc, m) => acc + m.totalDurationMs, 0);
    const avgLatencyMs = totalRequests > 0 ? Math.round(totalDuration / totalRequests) : 0;
    const p95LatencyMs = metrics.length > 0 ? Math.max(...metrics.map((m) => m.maxDurationMs)) : 0;

    const modList = Array.from(this.moderationItems.values());
    const appealList = Array.from(this.appeals.values());
    const resolvedAppeals = appealList.filter((a) => a.status !== 'submitted' && a.status !== 'under_review');
    const overturnedAppeals = appealList.filter((a) => a.status === 'overturned_restored');

    const incList = Array.from(this.incidents.values());
    const supList = Array.from(this.supportTickets.values());
    const extList = Array.from(this.extensionSubmissions.values());
    const jobs = jobQueue.getJobs();
    const localeStatuses = this.listLocaleStatuses();
    const avgCoverage =
      localeStatuses.length > 0
        ? Math.round(localeStatuses.reduce((sum, l) => sum + l.coveragePct, 0) / localeStatuses.length)
        : 100;

    return {
      generatedAt: new Date().toISOString(),
      apiSummary: {
        totalRequests,
        totalErrors,
        errorRatePct: totalRequests > 0 ? Math.round((totalErrors / totalRequests) * 1000) / 10 : 0,
        avgLatencyMs,
        p95LatencyMs,
        topEndpoints: metrics.slice(0, 8).map((m) => ({
          method: m.method,
          path: m.path,
          count: m.count,
          avgDurationMs: m.avgDurationMs,
          errorCount: m.errorCount,
        })),
      },
      moderationMetrics: {
        openCount: modList.filter((m) => m.status === 'open').length,
        underReviewCount: modList.filter((m) => m.status === 'under_review').length,
        resolvedCount: modList.filter((m) => m.status.startsWith('resolved_')).length,
        openAppealsCount: appealList.filter((a) => a.status === 'submitted' || a.status === 'under_review').length,
        overturnRatePct:
          resolvedAppeals.length > 0
            ? Math.round((overturnedAppeals.length / resolvedAppeals.length) * 100)
            : 0,
      },
      incidentMetrics: {
        activeCount: incList.filter((i) => i.status !== 'resolved' && i.status !== 'postmortem_published').length,
        resolvedCount: incList.filter((i) => i.status === 'resolved' || i.status === 'postmortem_published').length,
        sev1OpenCount: incList.filter((i) => i.severity === 'sev1' && i.status !== 'resolved' && i.status !== 'postmortem_published').length,
      },
      supportMetrics: {
        openCount: supList.filter((s) => s.status === 'open').length,
        inProgressCount: supList.filter((s) => s.status === 'in_progress' || s.status === 'awaiting_user').length,
        resolvedCount: supList.filter((s) => s.status === 'resolved' || s.status === 'closed').length,
      },
      ecosystemMetrics: {
        organizationCount: this.organizations.size,
        institutionCount: publishingEngine.listAllInstitutionsForAdmin().length,
        publishedMarketplaceItems: publishingEngine.listPublicMarketplace().length,
        approvedExtensions: extList.filter((e) => e.status === 'approved').length,
        pendingExtensions: extList.filter((e) => e.status === 'submitted' || e.status === 'security_scan').length,
        qualityQueuedCount: Array.from(this.qualityReviews.values()).filter(
          (q) => q.status === 'queued' || q.status === 'in_review'
        ).length,
      },
      localizationMetrics: {
        activeLocales: localeStatuses.filter((l) => l.releaseStage === 'active').length,
        averageCoveragePct: avgCoverage,
      },
      backgroundJobs: {
        total: jobs.length,
        pending: jobs.filter((j) => j.status === 'pending').length,
        failed: jobs.filter((j) => j.status === 'failed').length,
        completed: jobs.filter((j) => j.status === 'completed').length,
      },
    };
  }

  getConsoleSnapshot(actor: AuthContextUser): AdminConsoleSnapshot {
    const effectivePermissions = getEffectivePermissions(actor);
    const canModerate = hasPermission(actor, Permissions.CAN_MODERATE_CONTENT);
    const canViewAnalytics = hasPermission(actor, Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS);
    const canManageOrgs = hasPermission(actor, Permissions.CAN_MANAGE_ORGANIZATIONS);
    const canReviewExt = hasPermission(actor, Permissions.CAN_REVIEW_EXTENSIONS);
    const canAdminMkt = hasPermission(actor, Permissions.CAN_ADMINISTER_MARKETPLACE);
    const canManageIncidents = hasPermission(actor, Permissions.CAN_MANAGE_INCIDENTS);
    const canManageUsers = hasPermission(actor, Permissions.CAN_MANAGE_USERS);

    return {
      viewer: {
        uid: actor.uid,
        role: actor.role,
        orgId: actor.orgId,
        assignedTemplateId: actor.assignedTemplateId,
        effectivePermissions,
        maskedHandle: maskActorDisplay(actor.uid, actor.displayName, actor.email),
      },
      moderationQueue: canModerate ? this.listModerationQueue(actor) : [],
      appeals: this.listAppeals(actor),
      incidents: this.listIncidents(canManageIncidents),
      supportTickets: this.listSupportTickets(actor),
      organizations: canManageOrgs ? this.listOrganizations(actor) : [],
      institutions: canManageOrgs ? this.listInstitutionsForAdmin(actor) : [],
      qualityReviews: canModerate ? this.listContentQualityReviews(actor) : [],
      extensionSubmissions: canReviewExt ? this.listExtensionSubmissions(actor) : [],
      marketplaceItems: canAdminMkt ? this.listMarketplaceAdminEntries(actor) : [],
      localizationLocales: this.listLocaleStatuses(),
      permissionTemplates:
        hasPermission(actor, Permissions.CAN_MANAGE_ADMIN_TEMPLATES) ||
        hasPermission(actor, Permissions.CAN_VIEW_AUDIT_LOGS)
          ? this.listPermissionTemplates(actor)
          : [],
      roleAssignments: canManageUsers
        ? Array.from(this.roleAssignments.values()).filter((a) =>
            actor.role === 'super_admin' ? true : Boolean(actor.orgId && a.orgId === actor.orgId)
          )
        : [],
      releases: {
        current: releaseManager.getCurrentRelease(),
        history: releaseManager.getReleaseHistory(),
      },
      analytics: canViewAnalytics
        ? this.computeOperationalAnalytics()
        : {
            ...this.computeOperationalAnalytics(),
            apiSummary: {
              totalRequests: 0,
              totalErrors: 0,
              errorRatePct: 0,
              avgLatencyMs: 0,
              p95LatencyMs: 0,
              topEndpoints: [],
            },
          },
    };
  }
}

export const adminOperationsEngine = new AdminOperationsEngine(true);
