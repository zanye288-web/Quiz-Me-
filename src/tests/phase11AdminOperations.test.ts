import type { Request, Response } from 'express';
import {
  Permissions,
  clearUserRoleOverride,
  getEffectivePermissions,
  hasPermission,
} from '../../server/infra/permissions';
import { securityAudit } from '../../server/infra/securityAudit';
import { releaseManager } from '../../server/infra/releaseManager';
import { notificationService } from '../../server/infra/notificationService';
import { EXTENSION_MARKETPLACE_CATALOG } from '../../server/services/dataIntegrationsEngine';
import { publishingEngine } from '../../server/services/publishingEngine';
import {
  AdminOperationsEngine,
  AdminOperationsError,
} from '../../server/services/adminOperationsEngine';
import { adminOperationsRoutes } from '../../server/routes/v1/adminOperationsRoutes';
import type { AuthContextUser } from '../domain/sharedModels';

function runRouterCheck(
  router: any,
  method: string,
  url: string,
  headers: Record<string, string> = {},
  body: Record<string, unknown> = {}
) {
  return new Promise<{ statusCode: number; body: any }>((resolve) => {
    const req = {
      method: method.toUpperCase(),
      url,
      originalUrl: url,
      path: url,
      headers,
      query: {},
      body,
      ip: '198.51.100.55',
      socket: { remoteAddress: '198.51.100.55' },
    } as unknown as Request;

    let statusCode = 200;
    let payloadBody: any = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        payloadBody = payload;
        resolve({ statusCode, body: payloadBody });
        return this;
      },
      setHeader() {},
    } as unknown as Response;

    router.handle(req, res, () => resolve({ statusCode, body: payloadBody }));
  });
}

export async function runPhase11AdminOperationsTests(): Promise<{
  passed: number;
  failed: number;
}> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${testName}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${testName}`);
    }
  }

  console.log('\n--- Running Phase 11 Administration, Moderation & Platform Operations Tests ---');

  const engine = new AdminOperationsEngine(true);

  const student: AuthContextUser = {
    uid: 'p11_student_1',
    role: 'student',
    email: 'learner.alice@university.edu',
    displayName: 'Alice',
  };
  const creator: AuthContextUser = {
    uid: 'p11_creator_1',
    role: 'teacher',
    email: 'creator.bob@university.edu',
    displayName: 'Prof Bob',
  };
  const moderatorA: AuthContextUser = {
    uid: 'p11_mod_a',
    role: 'moderator',
    email: 'mod.a@quizme.app',
    displayName: 'Moderator A',
  };
  const moderatorB: AuthContextUser = {
    uid: 'p11_mod_b',
    role: 'moderator',
    email: 'mod.b@quizme.app',
    displayName: 'Moderator B',
  };
  const orgAdminAlpha: AuthContextUser = {
    uid: 'p11_orgadmin_alpha',
    role: 'org_admin',
    orgId: 'org_northbridge_academy',
    email: 'admin@northbridge.edu',
    displayName: 'Northbridge Admin',
  };
  const orgAdminBeta: AuthContextUser = {
    uid: 'p11_orgadmin_beta',
    role: 'org_admin',
    orgId: 'org_meridian_univ',
    email: 'admin@meridian.ac.uk',
    displayName: 'Meridian Admin',
  };
  const superAdmin: AuthContextUser = {
    uid: 'p11_superadmin',
    role: 'super_admin',
    email: 'ops.lead@quizme.app',
    displayName: 'Platform Ops Lead',
  };

  // 1. Role Separation & HTTP Router Auth Boundaries
  assert(
    !hasPermission(student, Permissions.CAN_MODERATE_CONTENT) &&
      !hasPermission(creator, Permissions.CAN_MODERATE_CONTENT) &&
      hasPermission(moderatorA, Permissions.CAN_MODERATE_CONTENT) &&
      !hasPermission(moderatorA, Permissions.CAN_MANAGE_ORGANIZATIONS) &&
      hasPermission(orgAdminAlpha, Permissions.CAN_MANAGE_ORGANIZATIONS) &&
      !hasPermission(orgAdminAlpha, Permissions.CAN_REVIEW_EXTENSIONS) &&
      hasPermission(superAdmin, Permissions.CAN_MANAGE_ADMIN_TEMPLATES),
    'RBAC separation distinguishes student, teacher/creator, moderator, org_admin, and super_admin'
  );

  const unauthMod = await runRouterCheck(adminOperationsRoutes, 'GET', '/admin/moderation');
  assert(
    unauthMod.statusCode === 401,
    'Admin router rejects unauthenticated /admin/moderation with HTTP 401'
  );

  const publicIncRes = await runRouterCheck(adminOperationsRoutes, 'GET', '/admin/incidents');
  assert(
    publicIncRes.statusCode === 200 &&
      Array.isArray(publicIncRes.body?.incidents) &&
      publicIncRes.body.incidents.every((i: any) => i.internalRootCause === undefined),
    'Public /admin/incidents strips internalRootCause when unauthenticated'
  );

  // 2. Permission Templates & Scoped Role Assignment
  const customTpl = engine.createPermissionTemplate(superAdmin, {
    name: 'Regional QA Specialist',
    description: 'Scoped curriculum review without incident or release powers',
    baseRole: 'moderator',
    permissions: [Permissions.CAN_MODERATE_CONTENT, Permissions.CAN_VIEW_OPERATIONAL_ANALYTICS],
    orgScopedOnly: true,
  });
  const assignedStaff = engine.assignRoleTemplate(superAdmin, {
    targetUid: 'p11_scoped_staff',
    role: 'moderator',
    templateId: customTpl.id,
    orgId: 'org_northbridge_academy',
  });
  const scopedStaffCtx: AuthContextUser = {
    uid: 'p11_scoped_staff',
    role: assignedStaff.role,
    orgId: assignedStaff.orgId,
    assignedTemplateId: assignedStaff.templateId,
  };
  const scopedPerms = getEffectivePermissions(scopedStaffCtx);
  assert(
    scopedPerms.includes(Permissions.CAN_MODERATE_CONTENT) &&
      !scopedPerms.includes(Permissions.CAN_MANAGE_INCIDENTS),
    'Custom Permission Template enforces least-privilege scope cleanly'
  );
  engine.revokeRoleAssignment(superAdmin, 'p11_scoped_staff');
  clearUserRoleOverride('p11_scoped_staff');

  // 3. Organization Isolation & Institution Administration
  const alphaInst = engine.createOrLinkInstitution(orgAdminAlpha, {
    name: 'Northbridge STEM Honors Campus',
    orgId: 'org_northbridge_academy',
    maxMembers: 300,
  });
  const alphaOrgs = engine.listOrganizations(orgAdminAlpha);
  assert(
    alphaOrgs.length === 1 && alphaOrgs[0].id === 'org_northbridge_academy',
    'org_admin only sees their own isolated organization record'
  );

  let crossOrgBlocked = false;
  try {
    engine.updateOrganization(orgAdminBeta, 'org_northbridge_academy', {
      verifiedDomain: 'hijack.invalid',
    });
  } catch (err) {
    if (err instanceof AdminOperationsError && err.status === 403) {
      crossOrgBlocked = true;
    }
  }
  assert(
    crossOrgBlocked &&
      securityAudit.getLogs(15).some((l) => l.action === 'CROSS_ORG_ADMIN_ACCESS_DENIED'),
    'Cross-organization admin access throws 403 and logs critical CROSS_ORG_ADMIN_ACCESS_DENIED audit event'
  );

  let crossInstBlocked = false;
  try {
    engine.updateInstitutionAdminMeta(orgAdminBeta, alphaInst.id, { status: 'suspended' });
  } catch (err) {
    if (err instanceof AdminOperationsError && err.status === 403) {
      crossInstBlocked = true;
    }
  }
  assert(
    crossInstBlocked,
    'Cross-organization institution mutation is strictly blocked for rival org_admin'
  );

  // 4. Content Moderation Queue + Notification + Marketplace Sync
  const tempCourse = publishingEngine.createCourse(creator.uid, creator.displayName || 'Prof Bob', {
    title: 'Phase 11 Test Quantum Computing Seminar',
    subtitle: 'Introductory spin states',
    description: 'Verification course for moderation and appeal flow.',
    subject: 'Physics',
    level: 'Advanced',
    licenseId: 'CC-BY-4.0',
  });
  publishingEngine.transitionPublicationStatus(
    'course',
    tempCourse.id,
    creator.uid,
    creator.displayName || 'Prof Bob',
    'submit_review',
    { note: 'Ready for review' }
  );
  publishingEngine.transitionPublicationStatus(
    'course',
    tempCourse.id,
    moderatorA.uid,
    moderatorA.displayName || 'Moderator A',
    'approve',
    { note: 'Approved', actorIsModerator: true }
  );
  publishingEngine.transitionPublicationStatus(
    'course',
    tempCourse.id,
    creator.uid,
    creator.displayName || 'Prof Bob',
    'publish',
    { note: 'Published for learners' }
  );

  const reportedItem = engine.submitModerationReport(student, {
    sourceType: 'marketplace_course',
    entityType: 'course',
    targetId: tempCourse.id,
    targetTitle: tempCourse.title,
    contentOwnerUid: creator.uid,
    reason: 'inaccurate_content',
    details: 'Bell state normalization constant omits factor 1/sqrt(2) in unit 2.',
    priority: 'high',
  });
  engine.claimModerationItem(moderatorA, reportedItem.id);
  const removedItem = engine.decideModerationItem(
    moderatorA,
    reportedItem.id,
    'remove_content',
    'Temporarily unpublished pending sign-convention correction.'
  );
  const creatorNotifs = notificationService.getUserNotifications(creator.uid);
  const pubRecordAfterTakedown = publishingEngine
    .listAllResourcesForAdmin()
    .find((r) => r.id === tempCourse.id);
  assert(
    removedItem.status === 'resolved_removed' &&
      pubRecordAfterTakedown?.status === 'unpublished' &&
      creatorNotifs.some((n) => n.title.includes(tempCourse.title)),
    'Moderation removal updates queue status, unpublishes marketplace course, and notifies creator'
  );

  // 5. Moderation Appeals & Impartial Reviewer Enforcement
  let unauthorizedAppealBlocked = false;
  try {
    engine.submitModerationAppeal(student, {
      moderationItemId: reportedItem.id,
      grounds: 'I want to file an appeal on behalf of someone else.',
      evidenceSummary: 'None',
    });
  } catch (err) {
    if (err instanceof AdminOperationsError && err.status === 403) {
      unauthorizedAppealBlocked = true;
    }
  }
  const appeal = engine.submitModerationAppeal(creator, {
    moderationItemId: reportedItem.id,
    grounds: 'Normalization factor 1/sqrt(2) added to lesson 2 step 3.',
    evidenceSummary: 'Diff verified against peer curriculum.',
  });

  let selfAdjudicationBlocked = false;
  try {
    engine.reviewModerationAppeal(
      moderatorA,
      appeal.id,
      'upheld',
      'Trying to uphold my own removal'
    );
  } catch (err) {
    if (err instanceof AdminOperationsError && err.status === 403) {
      selfAdjudicationBlocked = true;
    }
  }

  const overturnedAppeal = engine.reviewModerationAppeal(
    moderatorB,
    appeal.id,
    'overturned_restored',
    'Independent moderator verified fix; resource restored.'
  );
  const pubRecordAfterRestore = publishingEngine
    .listAllResourcesForAdmin()
    .find((r) => r.id === tempCourse.id);
  assert(
    unauthorizedAppealBlocked &&
      selfAdjudicationBlocked &&
      overturnedAppeal.status === 'overturned_restored' &&
      pubRecordAfterRestore?.status === 'published',
    'Appeals block self-adjudication and unrelated users, and automatically restore course when overturned'
  );

  // 6. Support Ticket PII Masking & Internal Note Isolation
  const ticket = engine.createSupportTicket(student, {
    category: 'accessibility_help',
    subject: 'Focus ruler keyboard step size question',
    description: 'Can I configure smaller focus ruler steps in settings?',
    orgId: 'org_northbridge_academy',
  });
  engine.updateSupportTicket(orgAdminAlpha, ticket.id, {
    replyBody: 'Internal check: verified student profile config for Northbridge tenant.',
    internalOnly: true,
    assignToSelf: true,
  });
  const studentTicketsView = engine.listSupportTickets(student).find((t) => t.id === ticket.id);
  const adminTicketsView = engine.listSupportTickets(orgAdminAlpha).find((t) => t.id === ticket.id);
  assert(
    Boolean(
      studentTicketsView &&
        !studentTicketsView.maskedContact.includes('learner.alice@university.edu') &&
        studentTicketsView.maskedContact.includes('***@university.edu') &&
        studentTicketsView.messages.every((m) => !m.internalOnly) &&
        adminTicketsView?.messages.some((m) => m.internalOnly)
    ),
    'Support tickets mask requester email and withhold internal agent notes from requester view'
  );

  // 7. Incident Management Lifecycle
  const inc = engine.createIncident(superAdmin, {
    title: 'Web Speech Fallback Delay on Mobile Safari',
    severity: 'sev2',
    affectedServices: ['tts_audio', 'oral_exam'],
    publicSummary: 'Browser audio synthesis switched to local fallback cleanly.',
    internalRootCause: 'Connection pool exhaustion on EU worker shard #4',
  });
  engine.updateIncidentStatus(superAdmin, inc.id, {
    status: 'resolved',
    message: 'Worker shard scaled and latency normalized under 180ms.',
  });
  const publicIncList = engine.listIncidents(false);
  const matchedPubInc = publicIncList.find((i) => i.id === inc.id);
  assert(
    matchedPubInc?.status === 'resolved' &&
      matchedPubInc.timeline.length === 2 &&
      matchedPubInc.internalRootCause === undefined,
    'Incident lifecycle tracks status timeline and withholds internal root cause from non-admins'
  );

  // 8. Content Quality Review & Marketplace Administration
  const qa = engine.submitContentQualityReview(creator, {
    resourceType: 'course',
    resourceId: tempCourse.id,
    title: tempCourse.title,
    subject: 'Physics',
    attributionComplete: true,
    accessibilityReady: true,
  });
  const qaResult = engine.evaluateContentQualityReview(moderatorA, qa.id, {
    status: 'approved_featured',
    accuracyScore: 95,
    clarityScore: 92,
    attributionComplete: true,
    accessibilityReady: true,
    reviewNotes: 'Rigorous proofs and WCAG-ready headings.',
  });
  const mktUpdated = engine.administerMarketplaceEntry(moderatorA, 'course', tempCourse.id, {
    featured: true,
    verifiedCurriculum: true,
  });
  assert(
    qaResult.status === 'approved_featured' && mktUpdated.featured && mktUpdated.verifiedCurriculum,
    'Content quality rubric approval promotes verified curriculum curation on marketplace'
  );

  // 9. Extension Approval Management Synced with Plugin Marketplace
  const pluginSub = engine.submitExtensionForApproval(creator, {
    id: 'phase11-citation-checker',
    name: 'Phase 11 Citation Verifier',
    version: '1.0.0',
    author: 'OpenEdu Labs',
    description: 'Validates DOI/ISBN formatting on study notes.',
    category: 'study_aid',
    permissions: ['read:quiz_summary', 'emit:study_tip'],
    hooks: ['onQuizComplete'],
  });
  engine.reviewExtensionSubmission(
    superAdmin,
    pluginSub.id,
    'approved',
    'Verified read-only note permissions.',
    true
  );
  const addedToCatalog = EXTENSION_MARKETPLACE_CATALOG.some(
    (e) => e.manifest.id === 'phase11-citation-checker'
  );
  engine.reviewExtensionSubmission(
    superAdmin,
    pluginSub.id,
    'revoked',
    'Revoking test extension cleanly after check.'
  );
  const removedFromCatalog = !EXTENSION_MARKETPLACE_CATALOG.some(
    (e) => e.manifest.id === 'phase11-citation-checker'
  );
  assert(
    addedToCatalog && removedFromCatalog,
    'Extension approval publishes plugin to marketplace catalog and revocation removes it cleanly'
  );

  // 10. Localization Console & Sanitized Overrides
  const locUpdated = engine.updateLocaleConfiguration(superAdmin, 'es', {
    releaseStage: 'active',
    overrides: { 'nav.operations': 'Operaciones del Sistema' },
  });
  const publishedLoc = engine.getPublishedLocalizationOverrides();
  assert(
    locUpdated.coveragePct > 0 &&
      publishedLoc.es?.['nav.operations'] === 'Operaciones del Sistema',
    'Localization console tracks key coverage and publishes sanitized locale overrides'
  );

  // 11. Release Management Channels & Administrative Audit Report Export (PII + CSV safe)
  const canaryRel = releaseManager.registerRelease('1.11.5-canary', ['Canary telemetry test'], {
    channel: 'canary',
    rolloutPercentage: 15,
    preflightPassed: true,
  });
  const promotedRel = releaseManager.promoteRelease(canaryRel.version, 'production', 100);
  const restoredCurrent = releaseManager.rollbackTo('1.11.0-phase11');

  securityAudit.log({
    actorId: '=HYPERLINK("https://evil.test","click")',
    actorEmail: 'sensitive.admin@quizme.app',
    action: 'TEST_CSV_INJECTION_GUARD',
    targetType: 'audit_export_test',
    targetId: '+CMD_TEST',
    severity: 'warn',
    ipAddress: '203.0.113.99',
  });
  const report = engine.generateAuditReport(superAdmin, {
    severity: 'all',
    limit: 50,
    includeCsv: true,
  });
  const snapshot = engine.computeOperationalAnalytics();
  assert(
    promotedRel.channel === 'production' &&
      restoredCurrent.version === '1.11.0-phase11' &&
      report.chainValid &&
      report.entries.every((e) => e.ipAddress === undefined) &&
      report.entries.every((e) => !e.actorEmail || e.actorEmail.includes('***@')) &&
      Boolean(report.csvContent?.includes(`"'=HYPERLINK`)) &&
      snapshot.ecosystemMetrics.organizationCount >= 2,
    'Release promotion/rollback, hash-chain audit export (PII stripped + CSV formula neutralized), and operational analytics pass'
  );

  console.log(`Phase 11 Results: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
