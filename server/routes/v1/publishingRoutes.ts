import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuthOrGuestPreview, type AuthRequest } from '../../../src/middleware/auth.ts';
import { hasRole, toAuthContextUser } from '../../infra/permissions';
import { searchRateLimiter } from '../../securityMiddleware';
import { asyncHandler, ValidationError } from '../../utils/errors';
import {
  publishingEngine,
  PublishingError,
  RESOURCE_LICENSES,
} from '../../services/publishingEngine';
import type { LicenseId, PublishableEntityType } from '../../../src/types/publishing';

export const publishingRoutes = Router();

function getActor(req: AuthRequest): { uid: string; name: string; isModerator: boolean } {
  const uid = req.user?.uid || 'guest_preview_session';
  const name =
    (typeof req.user?.name === 'string' && req.user.name) ||
    (typeof req.user?.email === 'string' && req.user.email.split('@')[0]) ||
    'Scholar Creator';
  const authUser = toAuthContextUser(req);
  const isModerator = Boolean(authUser && hasRole(authUser.role, 'moderator'));
  return { uid, name, isModerator };
}

function handleRoute(fn: (req: AuthRequest, res: Response) => Promise<void> | void) {
  return asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof PublishingError) {
        res.status(err.status).json({ success: false, error: err.message });
        return;
      }
      if (err instanceof Error && err.message.startsWith('Invalid publication transition')) {
        res.status(400).json({ success: false, error: err.message });
        return;
      }
      throw err;
    }
  });
}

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

const entityTypeEnum = z.enum([
  'course',
  'learning_path',
  'audio_lesson',
  'video_lesson',
  'collection',
]);

const attributionSchema = z.object({
  id: z.string().optional(),
  originalAuthor: z.string().min(1).max(120),
  originalTitle: z.string().min(1).max(160),
  sourceUrl: z.string().max(500).optional(),
  licenseId: licenseEnum.optional(),
  modifiedByCreator: z.boolean().optional(),
  notes: z.string().max(240).optional(),
});

// ============================================================================
// State, Licenses & Public Marketplace
// ============================================================================

publishingRoutes.get(
  '/publishing/licenses',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleRoute((_req, res) => {
    res.json({ success: true, licenses: Object.values(RESOURCE_LICENSES) });
  })
);

publishingRoutes.get(
  '/publishing/state',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleRoute((req, res) => {
    const actor = getActor(req);
    res.json({
      success: true,
      snapshot: publishingEngine.getWorkspaceSnapshot(actor.uid, actor.name),
      licenses: Object.values(RESOURCE_LICENSES),
    });
  })
);

publishingRoutes.get(
  '/publishing/marketplace',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleRoute((req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const entityType =
      typeof req.query.entityType === 'string'
        ? (req.query.entityType as PublishableEntityType | 'all')
        : 'all';
    const licenseId =
      typeof req.query.licenseId === 'string'
        ? (req.query.licenseId as LicenseId | 'all')
        : 'all';
    res.json({
      success: true,
      items: publishingEngine.listPublicMarketplace({ query: q, entityType, licenseId }),
    });
  })
);

// ============================================================================
// Creator Profiles
// ============================================================================

const creatorProfileSchema = z.object({
  displayName: z.string().min(2).max(80).optional(),
  headline: z.string().max(140).optional(),
  bio: z.string().max(600).optional(),
  credentials: z.string().max(120).optional(),
  subjects: z.array(z.string().max(40)).max(10).optional(),
  websiteUrl: z.string().max(500).optional(),
  defaultLicenseId: licenseEnum.optional(),
});

publishingRoutes.put(
  '/publishing/creator-profile',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const parsed = creatorProfileSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid creator profile data.');
    const actor = getActor(req);
    const profile = publishingEngine.upsertCreatorProfile(actor.uid, parsed.data);
    res.json({ success: true, profile });
  })
);

publishingRoutes.get(
  '/publishing/creators/:creatorUid',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const portfolio = publishingEngine.getCreatorPortfolio(req.params.creatorUid);
    res.json({ success: true, portfolio });
  })
);

publishingRoutes.post(
  '/publishing/creators/:creatorUid/follow',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const actor = getActor(req);
    const profile = publishingEngine.followCreator(actor.uid, req.params.creatorUid);
    res.json({ success: true, profile });
  })
);

// ============================================================================
// Courses, Lessons, Prerequisites & Enrollments
// ============================================================================

const createCourseSchema = z.object({
  title: z.string().min(3).max(160),
  subtitle: z.string().max(200).optional(),
  description: z.string().min(5).max(1500),
  subject: z.string().min(2).max(80),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']).optional(),
  estimatedHours: z.number().min(1).max(300).optional(),
  tags: z.array(z.string().max(40)).max(12).optional(),
  institutionId: z.string().max(128).optional(),
  visibility: z.enum(['public_marketplace', 'institution_only', 'unlisted']).optional(),
  licenseId: licenseEnum.optional(),
  attributions: z.array(attributionSchema).max(20).optional(),
  prerequisites: z
    .object({
      requiredCourseIds: z.array(z.string().max(128)).max(10).optional(),
      minPrerequisiteCompletionPct: z.number().min(0).max(100).optional(),
      requiredMinQuizScorePct: z.number().min(0).max(100).optional(),
      enforceStrictSequence: z.boolean().optional(),
    })
    .optional(),
  modules: z
    .array(
      z.object({
        title: z.string().min(2).max(120),
        description: z.string().max(300).optional(),
        lessons: z
          .array(
            z.object({
              title: z.string().min(2).max(140),
              lessonType: z.enum(['reading', 'audio', 'video', 'quiz_checkpoint']).optional(),
              summary: z.string().max(300).optional(),
              contentMarkdown: z.string().max(20000).optional(),
              estimatedMinutes: z.number().min(1).max(240).optional(),
              linkedQuizId: z.string().max(120).optional(),
              linkedQuizTitle: z.string().max(180).optional(),
              linkedMediaLessonId: z.string().max(120).optional(),
            })
          )
          .optional(),
      })
    )
    .optional(),
});

publishingRoutes.post(
  '/publishing/courses',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const parsed = createCourseSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid course payload.');
    const actor = getActor(req);
    const course = publishingEngine.createCourse(actor.uid, actor.name, parsed.data as any);
    res.status(201).json({ success: true, course });
  })
);

publishingRoutes.get(
  '/publishing/courses/:courseId',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const actor = getActor(req);
    const course = publishingEngine.getReadableCourse(req.params.courseId, actor.uid);
    res.json({ success: true, course });
  })
);

publishingRoutes.post(
  '/publishing/courses/:courseId/lessons',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      moduleId: z.string().max(128).optional(),
      title: z.string().min(2).max(140),
      lessonType: z.enum(['reading', 'audio', 'video', 'quiz_checkpoint']).optional(),
      summary: z.string().max(300).optional(),
      contentMarkdown: z.string().max(20000).optional(),
      estimatedMinutes: z.number().min(1).max(240).optional(),
      linkedQuizId: z.string().max(120).optional(),
      linkedQuizTitle: z.string().max(180).optional(),
      linkedMediaLessonId: z.string().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid lesson payload.');
    const actor = getActor(req);
    const course = publishingEngine.addLessonToCourse(
      req.params.courseId,
      actor.uid,
      parsed.data.moduleId,
      parsed.data
    );
    res.status(201).json({ success: true, course });
  })
);

publishingRoutes.post(
  '/publishing/courses/:courseId/enroll',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const actor = getActor(req);
    const enrollment = publishingEngine.enrollInCourse(
      req.params.courseId,
      actor.uid,
      actor.name
    );
    res.status(201).json({ success: true, enrollment });
  })
);

publishingRoutes.post(
  '/publishing/courses/:courseId/progress',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      lessonId: z.string().min(1).max(128),
      quizScorePct: z.number().min(0).max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid progress payload.');
    const actor = getActor(req);
    const enrollment = publishingEngine.completeLesson(
      req.params.courseId,
      actor.uid,
      parsed.data.lessonId,
      parsed.data.quizScorePct
    );
    res.json({ success: true, enrollment });
  })
);

publishingRoutes.get(
  '/publishing/courses/:courseId/roster',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const actor = getActor(req);
    const roster = publishingEngine.getCourseRoster(req.params.courseId, actor.uid);
    res.json({ success: true, roster });
  })
);

// ============================================================================
// Learning Paths, Audio/Video Lessons, Collections
// ============================================================================

publishingRoutes.post(
  '/publishing/learning-paths',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      title: z.string().min(3).max(160),
      description: z.string().min(5).max(1200),
      subject: z.string().min(2).max(80),
      targetOutcome: z.string().max(300),
      weeklyHoursRecommended: z.number().min(1).max(40).optional(),
      institutionId: z.string().max(128).optional(),
      visibility: z.enum(['public_marketplace', 'institution_only']).optional(),
      licenseId: licenseEnum.optional(),
      attributions: z.array(attributionSchema).max(20).optional(),
      steps: z
        .array(
          z.object({
            courseId: z.string().min(1).max(128),
            milestoneNote: z.string().max(200).optional(),
            requiredToAdvance: z.boolean().optional(),
          })
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid learning path payload.');
    const actor = getActor(req);
    const learningPath = publishingEngine.createLearningPath(
      actor.uid,
      actor.name,
      parsed.data as any
    );
    res.status(201).json({ success: true, learningPath });
  })
);

publishingRoutes.post(
  '/publishing/media-lessons',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      mediaKind: z.enum(['audio', 'video']),
      title: z.string().min(3).max(160),
      subject: z.string().min(2).max(80),
      description: z.string().min(3).max(1000),
      mediaUrl: z.string().max(500).optional(),
      durationSeconds: z.number().min(15).max(14400).optional(),
      transcript: z.string().min(5).max(30000),
      chapters: z
        .array(
          z.object({
            title: z.string().min(1).max(100),
            startSeconds: z.number().min(0),
            summary: z.string().max(200).optional(),
          })
        )
        .max(30)
        .optional(),
      linkedQuizId: z.string().max(120).optional(),
      linkedQuizTitle: z.string().max(180).optional(),
      institutionId: z.string().max(128).optional(),
      visibility: z.enum(['public_marketplace', 'institution_only']).optional(),
      licenseId: licenseEnum.optional(),
      attributions: z.array(attributionSchema).max(20).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid media lesson payload.');
    const actor = getActor(req);
    const mediaLesson = publishingEngine.createMediaLesson(
      actor.uid,
      actor.name,
      parsed.data as any
    );
    res.status(201).json({ success: true, mediaLesson });
  })
);

publishingRoutes.post(
  '/publishing/collections',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      title: z.string().min(3).max(160),
      description: z.string().min(3).max(1000),
      institutionId: z.string().max(128).optional(),
      visibility: z.enum(['public_marketplace', 'institution_only']).optional(),
      licenseId: licenseEnum.optional(),
      attributions: z.array(attributionSchema).max(20).optional(),
      items: z
        .array(
          z.object({
            itemType: z.enum([
              'course',
              'audio_lesson',
              'video_lesson',
              'existing_quiz',
              'study_note',
            ]),
            itemId: z.string().min(1).max(128),
            title: z.string().min(1).max(180),
            licenseId: licenseEnum,
            attributionAuthor: z.string().min(1).max(100),
          })
        )
        .min(1)
        .max(40),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid collection payload.');
    const actor = getActor(req);
    const collection = publishingEngine.createCollection(
      actor.uid,
      actor.name,
      parsed.data as any
    );
    res.status(201).json({ success: true, collection });
  })
);

// ============================================================================
// Publication Workflow, Forking/Licensing, Bookmarks & Moderation
// ============================================================================

publishingRoutes.post(
  '/publishing/workflow/:entityType/:entityId/transition',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const typeCheck = entityTypeEnum.safeParse(req.params.entityType);
    if (!typeCheck.success) throw new ValidationError('Invalid resource type.');
    const bodySchema = z.object({
      action: z.enum([
        'submit_review',
        'approve',
        'request_changes',
        'publish',
        'mark_updated',
        'unpublish',
        'reopen_draft',
      ]),
      note: z.string().max(250).optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid workflow transition payload.');
    const actor = getActor(req);
    const updated = publishingEngine.transitionPublicationStatus(
      typeCheck.data,
      req.params.entityId,
      actor.uid,
      actor.name,
      parsed.data.action,
      { note: parsed.data.note, actorIsModerator: actor.isModerator }
    );
    res.json({ success: true, resource: updated });
  })
);

publishingRoutes.post(
  '/publishing/courses/:courseId/fork',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      targetInstitutionId: z.string().max(128).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) throw new ValidationError('Invalid fork payload.');
    const actor = getActor(req);
    const forkedCourse = publishingEngine.forkCourseWithAttribution(
      req.params.courseId,
      actor.uid,
      actor.name,
      parsed.data.targetInstitutionId
    );
    res.status(201).json({ success: true, course: forkedCourse });
  })
);

publishingRoutes.post(
  '/publishing/bookmarks/:resourceId',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const actor = getActor(req);
    const bookmarkedResourceIds = publishingEngine.toggleBookmark(
      actor.uid,
      req.params.resourceId
    );
    res.json({ success: true, bookmarkedResourceIds });
  })
);

publishingRoutes.post(
  '/publishing/moderation/report',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      entityType: entityTypeEnum,
      entityId: z.string().min(1).max(128),
      reason: z.enum([
        'inaccurate_content',
        'plagiarism_attribution',
        'license_violation',
        'inappropriate',
        'broken_media',
      ]),
      details: z.string().min(5).max(600),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid moderation report payload.');
    const actor = getActor(req);
    const report = publishingEngine.submitModerationReport(actor.uid, parsed.data as any);
    res.status(201).json({ success: true, report });
  })
);

publishingRoutes.post(
  '/publishing/moderation/:reportId/resolve',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      decision: z.enum(['dismiss', 'request_changes', 'takedown']),
      resolutionNote: z.string().min(3).max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid moderation resolution payload.');
    const actor = getActor(req);
    const report = publishingEngine.resolveModerationReport(
      req.params.reportId,
      actor.uid,
      parsed.data.decision,
      parsed.data.resolutionNote,
      actor.isModerator
    );
    res.json({ success: true, report });
  })
);

// ============================================================================
// Institution Workspaces & Organization Branding (Strictly Isolated)
// ============================================================================

const brandingSchema = z.object({
  organizationName: z.string().min(2).max(100).optional(),
  tagline: z.string().max(140).optional(),
  monogram: z.string().min(1).max(4).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  headerNotice: z.string().max(200).optional(),
  certificateIssuerTitle: z.string().max(100).optional(),
});

publishingRoutes.post(
  '/publishing/institutions',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(100),
      slug: z.string().max(40).optional(),
      description: z.string().max(300).optional(),
      branding: brandingSchema.optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid institution workspace payload.');
    const actor = getActor(req);
    const institution = publishingEngine.createInstitutionWorkspace(
      actor.uid,
      actor.name,
      parsed.data
    );
    res.status(201).json({ success: true, institution });
  })
);

publishingRoutes.get(
  '/publishing/institutions/:institutionId',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const actor = getActor(req);
    const institution = publishingEngine.getInstitutionWorkspace(
      req.params.institutionId,
      actor.uid
    );
    res.json({ success: true, institution });
  })
);

publishingRoutes.post(
  '/publishing/institutions/:institutionId/members',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const schema = z.object({
      uid: z.string().min(1).max(128),
      displayName: z.string().min(1).max(80),
      role: z.enum(['institution_admin', 'reviewer', 'instructor', 'student']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid institution member payload.');
    const actor = getActor(req);
    const institution = publishingEngine.addInstitutionMember(
      req.params.institutionId,
      actor.uid,
      parsed.data as any
    );
    res.json({ success: true, institution });
  })
);

publishingRoutes.patch(
  '/publishing/institutions/:institutionId/branding',
  requireAuthOrGuestPreview,
  handleRoute((req, res) => {
    const parsed = brandingSchema.safeParse(req.body);
    if (!parsed.success) throw new ValidationError('Invalid branding payload.');
    const actor = getActor(req);
    const institution = publishingEngine.updateInstitutionBranding(
      req.params.institutionId,
      actor.uid,
      parsed.data
    );
    res.json({ success: true, institution });
  })
);
