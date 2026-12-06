import { Router, type Response } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth, type AuthRequest } from '../../../src/middleware/auth.ts';
import { Permissions, hasPermission, toAuthContextUser } from '../../infra/permissions';
import {
  AdminOperationsError,
  adminOperationsEngine,
} from '../../services/adminOperationsEngine';
import { asyncHandler, ForbiddenError, ValidationError } from '../../utils/errors';
import {
  type AuthContextUser,
  type PermissionKey,
} from '../../../src/domain/sharedModels';
import type { SupportedLocaleCode } from '../../../src/types/accessibility';
import type { PluginManifest } from '../../../src/types/dataIntegrations';
import type { PublishableEntityType } from '../../../src/types/publishing';

export const adminOperationsRoutes = Router();

function getActorOrThrow(req: AuthRequest): AuthContextUser {
  const ctx = toAuthContextUser(req);
  if (!ctx) {
    throw new ForbiddenError('Authentication required.');
  }
  return ctx;
}

function handleAdminRoute(
  fn: (req: AuthRequest, res: Response) => Promise<void> | void
) {
  return asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof AdminOperationsError) {
        res.status(err.status).json({ success: false, error: err.message });
        return;
      }
      throw err;
    }
  });
}

const publishableEntityEnum = z.enum([
  'course',
  'learning_path',
  'audio_lesson',
  'video_lesson',
  'collection',
]);

const licenseEnum = z.enum([
  'CC-BY-4.0',
  'CC-BY-SA-4.0',
  'CC-BY-NC-4.0',
  'CC-BY-ND-4.0',
  'CC0-1.0',
  'MIT-EDU',
  'ALL-RIGHTS-RESERVED',
  'INSTITUTION-INTERNAL',
]);

const permissionSet = new Set<string>(Object.values(Permissions));

// ============================================================================
// Unified Snapshot
// ============================================================================
adminOperationsRoutes.get(
  '/admin/snapshot',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const snapshot = adminOperationsEngine.getConsoleSnapshot(actor);
    res.json({ success: true, snapshot });
  })
);

// ============================================================================
// 1. Content Moderation Queue
// ============================================================================
adminOperationsRoutes.get(
  '/admin/moderation',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const priority = typeof req.query.priority === 'string' ? req.query.priority : 'all';
    const items = adminOperationsEngine.listModerationQueue(actor, {
      status: status as any,
      priority: priority as any,
    });
    res.json({ success: true, items });
  })
);

adminOperationsRoutes.post(
  '/admin/moderation/report',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      sourceType: z.enum([
        'marketplace_course',
        'marketplace_path',
        'marketplace_media',
        'marketplace_collection',
        'quiz',
        'study_note',
        'community_comment',
        'user_behavior',
      ]),
      entityType: publishableEntityEnum.optional(),
      targetId: z.string().min(1).max(128),
      targetTitle: z.string().min(1).max(180),
      contentOwnerUid: z.string().max(128).optional(),
      orgId: z.string().max(128).optional(),
      reason: z.enum([
        'inaccurate_content',
        'plagiarism_attribution',
        'license_violation',
        'inappropriate',
        'broken_media',
        'spam_abuse',
        'harassment',
        'academic_dishonesty',
        'privacy_leak',
      ]),
      details: z.string().min(3).max(600),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid moderation report payload.', {
        issues: parsed.error.issues,
      });
    }
    const item = adminOperationsEngine.submitModerationReport(actor, parsed.data);
    res.status(201).json({ success: true, item });
  })
);

adminOperationsRoutes.post(
  '/admin/moderation/:itemId/claim',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const item = adminOperationsEngine.claimModerationItem(actor, req.params.itemId);
    res.json({ success: true, item });
  })
);

adminOperationsRoutes.post(
  '/admin/moderation/:itemId/decide',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      decision: z.enum(['dismiss', 'warn_creator', 'request_changes', 'remove_content']),
      resolutionNote: z.string().min(3).max(400),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid moderation decision payload.');
    }
    const item = adminOperationsEngine.decideModerationItem(
      actor,
      req.params.itemId,
      parsed.data.decision,
      parsed.data.resolutionNote
    );
    res.json({ success: true, item });
  })
);

// ============================================================================
// 9. Moderation Appeals
// ============================================================================
adminOperationsRoutes.get(
  '/admin/appeals',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const appeals = adminOperationsEngine.listAppeals(actor);
    res.json({ success: true, appeals });
  })
);

adminOperationsRoutes.post(
  '/admin/appeals',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      moderationItemId: z.string().min(1).max(128),
      grounds: z.string().min(5).max(600),
      evidenceSummary: z.string().max(600).default(''),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid moderation appeal payload.');
    }
    const appeal = adminOperationsEngine.submitModerationAppeal(actor, parsed.data);
    res.status(201).json({ success: true, appeal });
  })
);

adminOperationsRoutes.post(
  '/admin/appeals/:appealId/review',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      outcome: z.enum(['under_review', 'upheld', 'overturned_restored', 'modified']),
      reviewerNote: z.string().min(3).max(400),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid appeal review payload.');
    }
    const appeal = adminOperationsEngine.reviewModerationAppeal(
      actor,
      req.params.appealId,
      parsed.data.outcome,
      parsed.data.reviewerNote
    );
    res.json({ success: true, appeal });
  })
);

// ============================================================================
// 8. Incident Management
// ============================================================================
adminOperationsRoutes.get(
  '/admin/incidents',
  optionalAuth,
  handleAdminRoute((req, res) => {
    const actor = toAuthContextUser(req);
    const includeInternal = Boolean(
      actor && hasPermission(actor, Permissions.CAN_MANAGE_INCIDENTS)
    );
    const incidents = adminOperationsEngine.listIncidents(includeInternal);
    res.json({ success: true, incidents });
  })
);

adminOperationsRoutes.post(
  '/admin/incidents',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      title: z.string().min(4).max(180),
      severity: z.enum(['sev1', 'sev2', 'sev3', 'sev4']),
      affectedServices: z.array(z.string().max(50)).min(1).max(12),
      publicSummary: z.string().min(4).max(400),
      internalRootCause: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid incident payload.');
    }
    const incident = adminOperationsEngine.createIncident(actor, parsed.data);
    res.status(201).json({ success: true, incident });
  })
);

adminOperationsRoutes.patch(
  '/admin/incidents/:incidentId',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      status: z.enum(['investigating', 'identified', 'monitoring', 'resolved', 'postmortem_published']),
      message: z.string().min(3).max(400),
      internalRootCause: z.string().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid incident status update payload.');
    }
    const incident = adminOperationsEngine.updateIncidentStatus(
      actor,
      req.params.incidentId,
      parsed.data
    );
    res.json({ success: true, incident });
  })
);

// ============================================================================
// 6. User Support Management
// ============================================================================
adminOperationsRoutes.get(
  '/admin/support',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const tickets = adminOperationsEngine.listSupportTickets(actor);
    res.json({ success: true, tickets });
  })
);

adminOperationsRoutes.post(
  '/admin/support',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      category: z.enum([
        'account_recovery',
        'quota_billing',
        'bug_report',
        'content_dispute',
        'accessibility_help',
        'institution_onboarding',
      ]),
      subject: z.string().min(3).max(160),
      description: z.string().min(5).max(1500),
      priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
      orgId: z.string().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid support ticket payload.');
    }
    const ticket = adminOperationsEngine.createSupportTicket(actor, parsed.data);
    res.status(201).json({ success: true, ticket });
  })
);

adminOperationsRoutes.patch(
  '/admin/support/:ticketId',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      status: z.enum(['open', 'in_progress', 'awaiting_user', 'resolved', 'closed']).optional(),
      replyBody: z.string().max(1200).optional(),
      internalOnly: z.boolean().optional(),
      assignToSelf: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid support ticket update payload.');
    }
    const ticket = adminOperationsEngine.updateSupportTicket(
      actor,
      req.params.ticketId,
      parsed.data
    );
    res.json({ success: true, ticket });
  })
);

// ============================================================================
// 5 & 11. Organizations & Institution Administration
// ============================================================================
adminOperationsRoutes.get(
  '/admin/organizations',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const organizations = adminOperationsEngine.listOrganizations(actor);
    res.json({ success: true, organizations });
  })
);

adminOperationsRoutes.post(
  '/admin/organizations',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      name: z.string().min(2).max(120),
      type: z.enum([
        'university',
        'school_district',
        'nonprofit',
        'enterprise_team',
        'curriculum_publisher',
      ]),
      dataResidency: z.enum(['us-central', 'europe-west', 'asia-south', 'global']).optional(),
      seatLimit: z.number().min(5).max(100_000).optional(),
      verifiedDomain: z.string().max(120).optional(),
      primaryAdminUid: z.string().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid organization payload.');
    }
    const organization = adminOperationsEngine.createOrganization(actor, parsed.data);
    res.status(201).json({ success: true, organization });
  })
);

adminOperationsRoutes.patch(
  '/admin/organizations/:orgId',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      status: z.enum(['active', 'trial', 'suspended']).optional(),
      seatLimit: z.number().min(5).max(100_000).optional(),
      verifiedDomain: z.string().max(120).optional(),
      dataResidency: z.enum(['us-central', 'europe-west', 'asia-south', 'global']).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid organization update payload.');
    }
    const organization = adminOperationsEngine.updateOrganization(
      actor,
      req.params.orgId,
      parsed.data
    );
    res.json({ success: true, organization });
  })
);

adminOperationsRoutes.get(
  '/admin/organizations/:orgId/sso',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const ssoConfig = adminOperationsEngine.getOrganizationSso(actor, req.params.orgId);
    res.json({ success: true, ssoConfig });
  })
);

adminOperationsRoutes.put(
  '/admin/organizations/:orgId/sso',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      enabled: z.boolean(),
      protocol: z.enum(['oidc', 'saml2']),
      enforceForVerifiedDomain: z.boolean(),
      allowedDomains: z.array(z.string().max(120)).max(12),
      defaultRoleOnProvision: z.enum(['student', 'teacher', 'moderator', 'org_admin']),
      oidc: z
        .object({
          issuerUrl: z.string().url().max(300),
          clientId: z.string().min(3).max(160),
          authorizationEndpoint: z.string().url().max(300),
          tokenEndpoint: z.string().url().max(300),
          jwksUri: z.string().url().max(300),
          clientSecret: z.string().max(500).optional(),
        })
        .optional(),
      saml: z
        .object({
          idpEntityId: z.string().url().max(300),
          ssoUrl: z.string().url().max(300),
          spEntityId: z.string().max(300).optional(),
          x509CertificatePem: z.string().max(8000).optional(),
        })
        .optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid SSO configuration payload.');
    }
    const ssoConfig = adminOperationsEngine.configureOrganizationSso(
      actor,
      req.params.orgId,
      parsed.data
    );
    res.json({ success: true, ssoConfig });
  })
);

adminOperationsRoutes.post(
  '/admin/organizations/:orgId/sso/verify',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      email: z.string().email().max(160),
      claimedRole: z.string().max(40).optional(),
      claimedOrgId: z.string().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid SSO assertion verification payload.');
    }
    const result = adminOperationsEngine.verifyOrganizationSsoMapping(
      actor,
      req.params.orgId,
      parsed.data
    );
    res.json({ success: true, result });
  })
);

adminOperationsRoutes.get(
  '/admin/institutions',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const institutions = adminOperationsEngine.listInstitutionsForAdmin(actor);
    res.json({ success: true, institutions });
  })
);

adminOperationsRoutes.post(
  '/admin/institutions',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      name: z.string().min(2).max(120),
      orgId: z.string().max(128).optional(),
      maxMembers: z.number().min(5).max(50_000).optional(),
      verified: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid institution provisioning payload.');
    }
    const institution = adminOperationsEngine.createOrLinkInstitution(actor, parsed.data);
    res.status(201).json({ success: true, institution });
  })
);

adminOperationsRoutes.patch(
  '/admin/institutions/:institutionId',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      status: z.enum(['active', 'pending_verification', 'suspended']).optional(),
      verified: z.boolean().optional(),
      orgId: z.string().max(128).optional(),
      maxMembers: z.number().min(5).max(50_000).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid institution update payload.');
    }
    const institution = adminOperationsEngine.updateInstitutionAdminMeta(
      actor,
      req.params.institutionId,
      parsed.data
    );
    res.json({ success: true, institution });
  })
);

// ============================================================================
// 12. Content Quality Review
// ============================================================================
adminOperationsRoutes.get(
  '/admin/quality-reviews',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const reviews = adminOperationsEngine.listContentQualityReviews(actor);
    res.json({ success: true, reviews });
  })
);

adminOperationsRoutes.post(
  '/admin/quality-reviews',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      resourceType: z.enum([
        'course',
        'learning_path',
        'audio_lesson',
        'video_lesson',
        'collection',
        'quiz_deck',
        'question_batch',
      ]),
      resourceId: z.string().min(1).max(128),
      title: z.string().min(2).max(180),
      subject: z.string().min(1).max(80),
      orgId: z.string().max(128).optional(),
      licenseId: licenseEnum.optional(),
      attributionComplete: z.boolean().optional(),
      accessibilityReady: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid quality review submission.');
    }
    const review = adminOperationsEngine.submitContentQualityReview(actor, parsed.data);
    res.status(201).json({ success: true, review });
  })
);

adminOperationsRoutes.post(
  '/admin/quality-reviews/:reviewId/evaluate',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      status: z.enum(['queued', 'in_review', 'approved_featured', 'needs_revision', 'rejected']),
      accuracyScore: z.number().min(0).max(100),
      clarityScore: z.number().min(0).max(100),
      attributionComplete: z.boolean(),
      accessibilityReady: z.boolean(),
      reviewNotes: z.string().min(3).max(500),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid quality evaluation payload.');
    }
    const review = adminOperationsEngine.evaluateContentQualityReview(
      actor,
      req.params.reviewId,
      parsed.data
    );
    res.json({ success: true, review });
  })
);

// ============================================================================
// 13. Extension Approval Management
// ============================================================================
adminOperationsRoutes.get(
  '/admin/extensions',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const submissions = adminOperationsEngine.listExtensionSubmissions(actor);
    res.json({ success: true, submissions });
  })
);

adminOperationsRoutes.post(
  '/admin/extensions/submit',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      id: z.string().min(2).max(80),
      name: z.string().min(2).max(120),
      version: z.string().min(1).max(32),
      author: z.string().min(2).max(100),
      description: z.string().min(4).max(300),
      category: z.enum(['export', 'study_aid', 'calendar', 'analytics']).optional(),
      permissions: z
        .array(
          z.enum(['read:quiz_summary', 'read:clips', 'transform:export', 'emit:study_tip'])
        )
        .min(1)
        .max(4),
      hooks: z
        .array(z.enum(['onQuizComplete', 'onClipIngest', 'onTransformExport']))
        .min(1)
        .max(5),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid extension manifest submission.');
    }
    const submission = adminOperationsEngine.submitExtensionForApproval(actor, {
      ...parsed.data,
      category: parsed.data.category || 'study_aid',
    } as PluginManifest);
    res.status(201).json({ success: true, submission });
  })
);

adminOperationsRoutes.post(
  '/admin/extensions/:submissionId/review',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      decision: z.enum([
        'submitted',
        'security_scan',
        'approved',
        'changes_requested',
        'rejected',
        'revoked',
      ]),
      reviewNotes: z.string().min(3).max(400),
      verifiedOfficial: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid extension review payload.');
    }
    const submission = adminOperationsEngine.reviewExtensionSubmission(
      actor,
      req.params.submissionId,
      parsed.data.decision,
      parsed.data.reviewNotes,
      parsed.data.verifiedOfficial
    );
    res.json({ success: true, submission });
  })
);

// ============================================================================
// 14. Resource Marketplace Administration
// ============================================================================
adminOperationsRoutes.get(
  '/admin/marketplace',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const entries = adminOperationsEngine.listMarketplaceAdminEntries(actor);
    res.json({ success: true, entries });
  })
);

adminOperationsRoutes.patch(
  '/admin/marketplace/:entityType/:entityId',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const entityParsed = publishableEntityEnum.safeParse(req.params.entityType);
    if (!entityParsed.success) {
      throw new ValidationError('Unsupported marketplace entity type.');
    }
    const schema = z.object({
      featured: z.boolean().optional(),
      verifiedCurriculum: z.boolean().optional(),
      publicationStatus: z.enum(['published', 'unpublished']).optional(),
      note: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid marketplace administration payload.');
    }
    const entry = adminOperationsEngine.administerMarketplaceEntry(
      actor,
      entityParsed.data as PublishableEntityType,
      req.params.entityId,
      parsed.data
    );
    res.json({ success: true, entry });
  })
);

// ============================================================================
// 3. Localization Management Console
// ============================================================================
adminOperationsRoutes.get(
  '/admin/localization/published',
  optionalAuth,
  handleAdminRoute((_req, res) => {
    res.json({
      success: true,
      locales: adminOperationsEngine.listLocaleStatuses(),
      overrides: adminOperationsEngine.getPublishedLocalizationOverrides(),
    });
  })
);

adminOperationsRoutes.get(
  '/admin/localization',
  requireAuth,
  handleAdminRoute((req, res) => {
    getActorOrThrow(req);
    res.json({
      success: true,
      locales: adminOperationsEngine.listLocaleStatuses(),
      overrides: adminOperationsEngine.getPublishedLocalizationOverrides(),
    });
  })
);

adminOperationsRoutes.put(
  '/admin/localization/:locale',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      releaseStage: z.enum(['active', 'beta', 'draft']).optional(),
      overrides: z.record(z.string(), z.string().max(240)).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid localization update payload.');
    }
    const localeStatus = adminOperationsEngine.updateLocaleConfiguration(
      actor,
      req.params.locale as SupportedLocaleCode,
      parsed.data
    );
    res.json({
      success: true,
      localeStatus,
      overrides: adminOperationsEngine.getPublishedLocalizationOverrides(),
    });
  })
);

// ============================================================================
// 15. Administrative Permission Templates & Role Assignment
// ============================================================================
adminOperationsRoutes.get(
  '/admin/rbac/templates',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const templates = adminOperationsEngine.listPermissionTemplates(actor);
    res.json({ success: true, templates });
  })
);

adminOperationsRoutes.post(
  '/admin/rbac/templates',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      name: z.string().min(3).max(100),
      description: z.string().min(3).max(300),
      baseRole: z.enum(['student', 'teacher', 'moderator', 'org_admin', 'super_admin']),
      permissions: z.array(z.string()).min(1).max(30),
      orgScopedOnly: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid permission template payload.');
    }
    const validPermissions = parsed.data.permissions.filter((p): p is PermissionKey =>
      permissionSet.has(p)
    );
    if (validPermissions.length === 0) {
      throw new ValidationError('At least one recognized permission key is required.');
    }
    const template = adminOperationsEngine.createPermissionTemplate(actor, {
      ...parsed.data,
      permissions: validPermissions,
    });
    res.status(201).json({ success: true, template });
  })
);

adminOperationsRoutes.post(
  '/admin/rbac/assign',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      targetUid: z.string().min(2).max(128),
      displayLabel: z.string().max(80).optional(),
      role: z.enum(['student', 'teacher', 'moderator', 'org_admin', 'super_admin']),
      templateId: z.string().max(128).optional(),
      orgId: z.string().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid role assignment payload.');
    }
    const assignment = adminOperationsEngine.assignRoleTemplate(actor, parsed.data);
    res.json({ success: true, assignment });
  })
);

adminOperationsRoutes.delete(
  '/admin/rbac/assign/:targetUid',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const revoked = adminOperationsEngine.revokeRoleAssignment(actor, req.params.targetUid);
    res.json({ success: revoked });
  })
);

// ============================================================================
// 7 & 10. Operational Analytics & Administrative Audit Reports
// ============================================================================
adminOperationsRoutes.get(
  '/admin/analytics',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    if (!hasPermission(actor, Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS)) {
      throw new ForbiddenError('Operational analytics permission required.');
    }
    const analytics = adminOperationsEngine.computeOperationalAnalytics();
    res.json({ success: true, analytics });
  })
);

adminOperationsRoutes.post(
  '/admin/audit-reports',
  requireAuth,
  handleAdminRoute((req, res) => {
    const actor = getActorOrThrow(req);
    const schema = z.object({
      severity: z.enum(['all', 'info', 'warn', 'critical']).optional(),
      category: z.string().max(60).optional(),
      limit: z.number().min(10).max(500).optional(),
      includeCsv: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      throw new ValidationError('Invalid audit report request.');
    }
    const report = adminOperationsEngine.generateAuditReport(actor, parsed.data);
    res.json({ success: true, report });
  })
);
