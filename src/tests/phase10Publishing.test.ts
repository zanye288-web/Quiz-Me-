import type { Request, Response } from 'express';
import {
  PublishingEngine,
  PublishingError,
  resolveWorkflowTransition,
  sanitizeSafeHttpUrl,
} from '../../server/services/publishingEngine';
import { publishingRoutes } from '../../server/routes/v1/publishingRoutes';

function callRouter(
  router: any,
  method: string,
  url: string,
  headers: Record<string, string>,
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
      ip: '198.51.100.88',
      socket: { remoteAddress: '198.51.100.88' },
    } as unknown as Request;

    let statusCode = 200;
    let respBody: any = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        respBody = payload;
        resolve({ statusCode, body: respBody });
        return this;
      },
      setHeader() {},
    } as unknown as Response;

    router.handle(req, res, () => resolve({ statusCode, body: respBody }));
  });
}

export async function runPhase10PublishingTests(): Promise<{
  passed: number;
  failed: number;
}> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, label: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${label}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${label}`);
    }
  }

  console.log('\n--- Running Phase 10 Creator, Course & Publishing Ecosystem Tests ---');

  const engine = new PublishingEngine(true);

  // 1. Structured Publication Workflow State Machine
  // Draft -> Review -> Approved -> Published -> Updated -> Review -> Approved -> Published -> Unpublished
  const draftState = resolveWorkflowTransition('draft', 'submit_review');
  const approvedState = resolveWorkflowTransition(draftState, 'approve');
  const publishedState = resolveWorkflowTransition(approvedState, 'publish');
  const updatedState = resolveWorkflowTransition(publishedState, 'mark_updated');
  const reReviewState = resolveWorkflowTransition(updatedState, 'submit_review');
  const reApprovedState = resolveWorkflowTransition(reReviewState, 'approve');
  const republishedState = resolveWorkflowTransition(reApprovedState, 'publish');
  const unpublishedState = resolveWorkflowTransition(republishedState, 'unpublish');
  assert(
    draftState === 'review' &&
      approvedState === 'approved' &&
      publishedState === 'published' &&
      updatedState === 'updated' &&
      unpublishedState === 'unpublished',
    'Publication workflow transitions cleanly across Draft -> Review -> Approved -> Published -> Updated -> Unpublished'
  );

  let directPublishBlocked = false;
  try {
    resolveWorkflowTransition('draft', 'publish');
  } catch {
    directPublishBlocked = true;
  }
  let unpublishedDirectPublishBlocked = false;
  try {
    resolveWorkflowTransition('unpublished', 'publish');
  } catch {
    unpublishedDirectPublishBlocked = true;
  }
  assert(
    directPublishBlocked && unpublishedDirectPublishBlocked,
    'Publication workflow blocks skipping Review/Approval from Draft or Unpublished states'
  );

  // 2. Creator Profiles, Ownership & Non-Owner Mutation Guard
  const creatorA = 'creator_uid_a';
  const creatorB = 'creator_uid_b';
  const learnerU = 'learner_uid_u';

  const profileA = engine.upsertCreatorProfile(creatorA, {
    displayName: 'Prof. Elena Vance',
    headline: 'Physics & Differential Equations Educator',
    subjects: ['Physics', 'Calculus'],
    websiteUrl: 'https://opencourse.example.edu/vance',
    defaultLicenseId: 'CC-BY-4.0',
  });
  engine.followCreator(learnerU, creatorA);
  assert(
    profileA.displayName === 'Prof. Elena Vance' &&
      engine.getOrCreateCreatorProfile(creatorA).followerUids.includes(learnerU),
    'Creator Profile stores credentials/default license and tracks followers'
  );

  let unsafeUrlBlocked = false;
  try {
    sanitizeSafeHttpUrl('javascript:alert(1)');
  } catch {
    unsafeUrlBlocked = true;
  }
  assert(unsafeUrlBlocked, 'URL sanitizer rejects javascript: scheme');

  const prereqCourse = engine.createCourse(creatorA, 'Prof. Elena Vance', {
    title: 'Foundations of Vector Calculus',
    subtitle: 'Gradients, divergence, and curl',
    description: 'Introductory vector analysis paired with Quiz-Me quiz checkpoints.',
    subject: 'Mathematics',
    level: 'Beginner',
    licenseId: 'CC-BY-4.0',
    modules: [
      {
        title: 'Module 1: Partial Derivatives',
        lessons: [
          {
            title: 'Gradient Fields & Directional Derivatives',
            lessonType: 'reading',
            summary: 'Geometric intuition for nabla f',
            contentMarkdown: '# Gradient Fields\nCompute directional change along unit vectors.',
            linkedQuizId: 'quiz_existing_vec_1',
            linkedQuizTitle: 'Vector Calculus Checkpoint',
          },
        ],
      },
    ],
  });

  let nonOwnerEditBlocked = false;
  try {
    engine.updateCourse(prereqCourse.id, creatorB, { title: 'Hijacked Course Title' });
  } catch (err) {
    nonOwnerEditBlocked = err instanceof PublishingError && err.status === 403;
  }
  let nonOwnerPublishBlocked = false;
  try {
    engine.transitionPublicationStatus('course', prereqCourse.id, creatorB, 'Other User', 'submit_review');
  } catch (err) {
    nonOwnerPublishBlocked = err instanceof PublishingError && err.status === 403;
  }
  assert(
    nonOwnerEditBlocked && nonOwnerPublishBlocked,
    'Non-owner receives 403 when attempting to modify or transition another creator course'
  );

  // Add second lesson via Lesson Editor referencing existing quiz without duplicating quiz creation
  const withSecondLesson = engine.addLessonToCourse(prereqCourse.id, creatorA, undefined, {
    title: 'Divergence Theorem Applied',
    lessonType: 'quiz_checkpoint',
    summary: 'Apply flux integral checkpoint',
    linkedQuizTitle: 'Existing Calculus Quiz Deck',
    estimatedMinutes: 20,
  });
  assert(
    withSecondLesson.modules[0].lessons.length === 2 &&
      withSecondLesson.modules[0].lessons[1].linkedQuizTitle === 'Existing Calculus Quiz Deck',
    'Lesson Editor appends linked quiz checkpoints cleanly'
  );

  // Advance prereqCourse through full workflow -> Published
  engine.transitionPublicationStatus('course', prereqCourse.id, creatorA, 'Prof. Elena Vance', 'submit_review');
  engine.transitionPublicationStatus('course', prereqCourse.id, creatorA, 'Prof. Elena Vance', 'approve');
  const publishedPrereq = engine.transitionPublicationStatus(
    'course',
    prereqCourse.id,
    creatorA,
    'Prof. Elena Vance',
    'publish'
  );
  assert(publishedPrereq.status === 'published', 'Course reaches Published status after approval');

  // 3. Course Prerequisites (Cycle Prevention + Sequence Enforcement) & Enrollment Tracking
  let cycleBlocked = false;
  try {
    const c1 = engine.createCourse(creatorA, 'Prof. Elena Vance', {
      title: 'Cycle Node A',
      description: 'Tests acyclic guard',
      subject: 'Logic',
    });
    const c2 = engine.createCourse(creatorA, 'Prof. Elena Vance', {
      title: 'Cycle Node B',
      description: 'Depends on Node A',
      subject: 'Logic',
      prerequisites: { requiredCourseIds: [c1.id] },
    });
    engine.updateCourse(c1.id, creatorA, {
      prerequisites: { requiredCourseIds: [c2.id] },
    });
  } catch (err) {
    cycleBlocked = err instanceof PublishingError && err.status === 400;
  }
  assert(cycleBlocked, 'Circular prerequisite graph (A -> B -> A) is rejected with 400');

  const advancedCourse = engine.createCourse(creatorA, 'Prof. Elena Vance', {
    title: 'Electrodynamics & Maxwell Equations',
    description: 'Requires 100% completion and >=80% quiz average in Vector Calculus.',
    subject: 'Physics',
    level: 'Advanced',
    licenseId: 'CC-BY-SA-4.0',
    prerequisites: {
      requiredCourseIds: [prereqCourse.id],
      minPrerequisiteCompletionPct: 100,
      requiredMinQuizScorePct: 80,
      enforceStrictSequence: true,
    },
  });
  engine.transitionPublicationStatus('course', advancedCourse.id, creatorA, 'Prof. Elena Vance', 'submit_review');
  engine.transitionPublicationStatus('course', advancedCourse.id, creatorA, 'Prof. Elena Vance', 'approve');
  engine.transitionPublicationStatus('course', advancedCourse.id, creatorA, 'Prof. Elena Vance', 'publish');

  let unmetPrereqBlocked = false;
  try {
    engine.enrollInCourse(advancedCourse.id, learnerU, 'Learner U');
  } catch (err) {
    unmetPrereqBlocked = err instanceof PublishingError && err.status === 403;
  }
  assert(
    unmetPrereqBlocked,
    'Enrolling in advanced course before prerequisite completion is blocked (403)'
  );

  // Enroll and complete all lessons in prereqCourse with >= 80% score
  const prereqEnrollment = engine.enrollInCourse(prereqCourse.id, learnerU, 'Learner U');
  assert(prereqEnrollment.progressPct === 0 && prereqEnrollment.status === 'active', 'Initial course enrollment starts at 0% active');

  const lessons = withSecondLesson.modules[0].lessons;
  engine.completeLesson(prereqCourse.id, learnerU, lessons[0].id, 85);
  const completedPrereqEnrollment = engine.completeLesson(prereqCourse.id, learnerU, lessons[1].id, 95);
  assert(
    completedPrereqEnrollment.progressPct === 100 && completedPrereqEnrollment.status === 'completed',
    'Completing all course lessons advances progressPct to 100% and marks enrollment completed'
  );

  const advEnrollment = engine.enrollInCourse(advancedCourse.id, learnerU, 'Learner U');
  assert(
    advEnrollment.courseId === advancedCourse.id && advEnrollment.status === 'active',
    'Learner unlocks advanced course enrollment once prerequisites and score threshold are met'
  );

  // 4. Resource Licensing Rules & Attribution Preservation on Fork
  const ndCourse = engine.createCourse(creatorA, 'Prof. Elena Vance', {
    title: 'Proprietary Monographic Treatise',
    description: 'No derivatives allowed under CC-BY-ND-4.0',
    subject: 'Physics',
    licenseId: 'CC-BY-ND-4.0',
  });
  engine.transitionPublicationStatus('course', ndCourse.id, creatorA, 'Prof. Elena Vance', 'submit_review');
  engine.transitionPublicationStatus('course', ndCourse.id, creatorA, 'Prof. Elena Vance', 'approve');
  engine.transitionPublicationStatus('course', ndCourse.id, creatorA, 'Prof. Elena Vance', 'publish');

  let ndForkBlocked = false;
  try {
    engine.forkCourseWithAttribution(ndCourse.id, creatorB, 'Creator B');
  } catch (err) {
    ndForkBlocked = err instanceof PublishingError && err.status === 403;
  }
  assert(ndForkBlocked, 'NoDerivs license (CC-BY-ND-4.0) blocks remix/forking with 403');

  const forkedCourse = engine.forkCourseWithAttribution(advancedCourse.id, creatorB, 'Creator B');
  assert(
    forkedCourse.licenseId === 'CC-BY-SA-4.0' &&
      forkedCourse.attributions.some((a) => a.originalAuthor === 'Prof. Elena Vance'),
    'ShareAlike remix preserves CC-BY-SA-4.0 license and immutable creator attribution chain'
  );

  let internalMarketplaceBlocked = false;
  try {
    engine.createCourse(creatorA, 'Prof. Elena Vance', {
      title: 'Misconfigured Internal Public Course',
      description: 'Should be blocked from public marketplace',
      subject: 'Biology',
      licenseId: 'INSTITUTION-INTERNAL',
      visibility: 'public_marketplace',
    });
  } catch (err) {
    internalMarketplaceBlocked = err instanceof PublishingError && err.status === 400;
  }
  assert(
    internalMarketplaceBlocked,
    'INSTITUTION-INTERNAL license cannot be marked for public marketplace visibility'
  );

  // 5. Audio Lessons, Video Lessons, Learning Paths & Collections Publishing
  const audioDraft = engine.createMediaLesson(creatorA, 'Prof. Elena Vance', {
    mediaKind: 'audio',
    title: 'Gauss Law Rapid Audio Brief',
    subject: 'Physics',
    description: 'Concise audio summary of Gaussian surfaces',
    mediaUrl: 'procedural://tts-narration',
    durationSeconds: 180,
    transcript: 'Flux equals enclosed charge divided by vacuum permittivity.',
    chapters: [{ title: 'Symmetry Rules', startSeconds: 0 }],
    licenseId: 'CC-BY-4.0',
  });
  engine.transitionPublicationStatus('audio_lesson', audioDraft.id, creatorA, 'Prof. Elena Vance', 'submit_review');
  engine.transitionPublicationStatus('audio_lesson', audioDraft.id, creatorA, 'Prof. Elena Vance', 'approve');
  engine.transitionPublicationStatus('audio_lesson', audioDraft.id, creatorA, 'Prof. Elena Vance', 'publish');

  const videoDraft = engine.createMediaLesson(creatorA, 'Prof. Elena Vance', {
    mediaKind: 'video',
    title: 'Curl & Stokes Theorem Visualized',
    subject: 'Mathematics',
    description: 'Animated line integral circulation walkthrough',
    mediaUrl: 'https://media.example.edu/stokes.mp4',
    durationSeconds: 420,
    transcript: '[00:00] Orientation rule and boundary curves.',
    chapters: [
      { title: 'Boundary Orientation', startSeconds: 0 },
      { title: 'Surface Patch Proof', startSeconds: 150 },
    ],
    licenseId: 'CC-BY-4.0',
  });
  engine.transitionPublicationStatus('video_lesson', videoDraft.id, creatorA, 'Prof. Elena Vance', 'submit_review');
  engine.transitionPublicationStatus('video_lesson', videoDraft.id, creatorA, 'Prof. Elena Vance', 'approve');
  engine.transitionPublicationStatus('video_lesson', videoDraft.id, creatorA, 'Prof. Elena Vance', 'publish');

  const pathDraft = engine.createLearningPath(creatorA, 'Prof. Elena Vance', {
    title: 'Complete Field Theory Sequence',
    description: 'From vector calculus foundations to Maxwell Equations',
    subject: 'Physics & Math',
    targetOutcome: 'Derive electromagnetic waves from first principles',
    steps: [
      { courseId: prereqCourse.id, milestoneNote: 'Step 1: Vectors' },
      { courseId: advancedCourse.id, milestoneNote: 'Step 2: Maxwell' },
    ],
  });
  engine.transitionPublicationStatus('learning_path', pathDraft.id, creatorA, 'Prof. Elena Vance', 'submit_review');
  engine.transitionPublicationStatus('learning_path', pathDraft.id, creatorA, 'Prof. Elena Vance', 'approve');
  engine.transitionPublicationStatus('learning_path', pathDraft.id, creatorA, 'Prof. Elena Vance', 'publish');

  const collectionDraft = engine.createCollection(creatorA, 'Prof. Elena Vance', {
    title: 'Physics Exam Preparation Bundle',
    description: 'Multi-format reading, audio, and video curriculum bundle',
    items: [
      {
        itemType: 'course',
        itemId: prereqCourse.id,
        title: prereqCourse.title,
        licenseId: 'CC-BY-4.0',
        attributionAuthor: 'Prof. Elena Vance',
      },
      {
        itemType: 'video_lesson',
        itemId: videoDraft.id,
        title: videoDraft.title,
        licenseId: 'CC-BY-4.0',
        attributionAuthor: 'Prof. Elena Vance',
      },
    ],
  });
  engine.transitionPublicationStatus('collection', collectionDraft.id, creatorA, 'Prof. Elena Vance', 'submit_review');
  engine.transitionPublicationStatus('collection', collectionDraft.id, creatorA, 'Prof. Elena Vance', 'approve');
  engine.transitionPublicationStatus('collection', collectionDraft.id, creatorA, 'Prof. Elena Vance', 'publish');

  const mktAudio = engine.listPublicMarketplace({ entityType: 'audio_lesson' });
  const mktVideo = engine.listPublicMarketplace({ entityType: 'video_lesson' });
  const mktPath = engine.listPublicMarketplace({ entityType: 'learning_path' });
  const mktCol = engine.listPublicMarketplace({ entityType: 'collection' });
  assert(
    mktAudio.some((m) => m.id === audioDraft.id) &&
      mktVideo.some((m) => m.id === videoDraft.id) &&
      mktPath.some((m) => m.id === pathDraft.id) &&
      mktCol.some((m) => m.id === collectionDraft.id),
    'Published audio, video, learning path, and resource collection appear in Public Resource Marketplace'
  );

  // 6. Strict Multi-Tenant Institution Workspace Isolation & Organization Branding
  const instAAdmin = 'inst_a_admin_uid';
  const instAInstructor = 'inst_a_inst_uid';
  const instAStudent = 'inst_a_stud_uid';
  const instBAdmin = 'inst_b_admin_uid';

  const instA = engine.createInstitutionWorkspace(instAAdmin, 'Dean A', {
    name: 'Northbridge Science Institute',
    branding: {
      organizationName: 'Northbridge Academy',
      tagline: 'Isolated STEM Honors Portal',
      primaryColor: '#1e3a8a',
      accentColor: '#0ea5e9',
    },
  });
  const instB = engine.createInstitutionWorkspace(instBAdmin, 'Dean B', {
    name: 'Southside Polytechnic',
  });
  engine.addInstitutionMember(instA.id, instAAdmin, {
    uid: instAInstructor,
    displayName: 'Instructor A',
    role: 'instructor',
  });
  engine.addInstitutionMember(instA.id, instAAdmin, {
    uid: instAStudent,
    displayName: 'Student A',
    role: 'student',
  });

  const updatedInstA = engine.updateInstitutionBranding(instA.id, instAAdmin, {
    tagline: 'Updated Isolated Branding Tagline',
    primaryColor: '#0f766e',
  });
  assert(
    updatedInstA.branding.primaryColor === '#0f766e' &&
      updatedInstA.branding.tagline === 'Updated Isolated Branding Tagline',
    'Institution admin can customize Organization Branding with validated hex colors'
  );

  const instAPrivateCourse = engine.createCourse(instAInstructor, 'Instructor A', {
    title: 'Northbridge Confidential Exam Prep',
    description: 'Internal syllabus restricted strictly to Northbridge members.',
    subject: 'Chemistry',
    institutionId: instA.id,
    visibility: 'institution_only',
    licenseId: 'INSTITUTION-INTERNAL',
  });

  // Instructor cannot approve their own institution submission; instAAdmin can
  engine.transitionPublicationStatus('course', instAPrivateCourse.id, instAInstructor, 'Instructor A', 'submit_review');
  let selfApproveBlocked = false;
  try {
    engine.transitionPublicationStatus('course', instAPrivateCourse.id, instAInstructor, 'Instructor A', 'approve');
  } catch (err) {
    selfApproveBlocked = err instanceof PublishingError && err.status === 403;
  }
  engine.transitionPublicationStatus('course', instAPrivateCourse.id, instAAdmin, 'Dean A', 'approve');
  engine.transitionPublicationStatus('course', instAPrivateCourse.id, instAAdmin, 'Dean A', 'publish');

  assert(
    selfApproveBlocked && instAPrivateCourse.status === 'published',
    'Institution workflow requires reviewer/admin approval and prohibits instructor self-approval'
  );

  // Verify Institution A private course is NEVER in Public Marketplace
  assert(
    !engine.listPublicMarketplace().some((item) => item.id === instAPrivateCourse.id),
    'Institution-only course never leaks into Public Resource Marketplace'
  );

  // Verify Student in Inst A CAN enroll, while Admin in Inst B is completely blocked from Inst A data
  const instAStudentEnroll = engine.enrollInCourse(instAPrivateCourse.id, instAStudent, 'Student A');
  assert(instAStudentEnroll.institutionId === instA.id, 'Member student can enroll in private institution course');

  let crossTenantReadInstBlocked = false;
  try {
    engine.getInstitutionWorkspace(instA.id, instBAdmin);
  } catch (err) {
    crossTenantReadInstBlocked = err instanceof PublishingError && err.status === 403;
  }

  let crossTenantReadCourseBlocked = false;
  try {
    engine.getReadableCourse(instAPrivateCourse.id, instBAdmin);
  } catch (err) {
    crossTenantReadCourseBlocked = err instanceof PublishingError;
  }

  let crossTenantEnrollBlocked = false;
  try {
    engine.enrollInCourse(instAPrivateCourse.id, instBAdmin, 'Dean B');
  } catch (err) {
    crossTenantEnrollBlocked = err instanceof PublishingError && err.status === 403;
  }

  let crossTenantBrandingBlocked = false;
  try {
    engine.updateInstitutionBranding(instA.id, instBAdmin, { tagline: 'Tampered' });
  } catch (err) {
    crossTenantBrandingBlocked = err instanceof PublishingError && err.status === 403;
  }

  const instBSnapshot = engine.getWorkspaceSnapshot(instBAdmin, 'Dean B');
  assert(
    crossTenantReadInstBlocked &&
      crossTenantReadCourseBlocked &&
      crossTenantEnrollBlocked &&
      crossTenantBrandingBlocked &&
      !instBSnapshot.institutions.some((i) => i.id === instA.id) &&
      !instBSnapshot.courses.some((c) => c.id === instAPrivateCourse.id) &&
      instB.id !== instA.id,
    'Strict institution isolation blocks cross-tenant reads, enrollments, branding edits, and snapshot leaks'
  );

  // 7. Moderation Reporting & Takedown Workflow
  const rep = engine.submitModerationReport(learnerU, {
    entityType: 'course',
    entityId: advancedCourse.id,
    reason: 'plagiarism_attribution',
    details: 'Verify textbook figure credit note.',
  });

  let unauthorizedResolveBlocked = false;
  try {
    engine.resolveModerationReport(rep.id, learnerU, 'takedown', 'Unauthorized', false);
  } catch (err) {
    unauthorizedResolveBlocked = err instanceof PublishingError && err.status === 403;
  }

  const resolvedRep = engine.resolveModerationReport(
    rep.id,
    'platform_mod_1',
    'takedown',
    'Unpublished pending verified citation',
    true
  );
  assert(
    unauthorizedResolveBlocked &&
      resolvedRep.status === 'takedown_unpublished' &&
      advancedCourse.status === 'unpublished' &&
      !engine.listPublicMarketplace().some((m) => m.id === advancedCourse.id),
    'Moderation takedown unpublishes flagged item, removes from marketplace, and blocks unprivileged callers'
  );

  // 8. HTTP Router Smoke Tests (REST /publishing/*)
  const unauthRes = await callRouter(publishingRoutes, 'GET', '/publishing/state', {});
  const guestHeaders = { 'x-quizme-preview': 'guest' };
  const stateRes = await callRouter(publishingRoutes, 'GET', '/publishing/state', guestHeaders);
  const createHttpCourseRes = await callRouter(
    publishingRoutes,
    'POST',
    '/publishing/courses',
    guestHeaders,
    {
      title: 'HTTP Route Verified Course',
      description: 'Created over Express router with Zod validation.',
      subject: 'Computer Science',
      licenseId: 'MIT-EDU',
    }
  );
  assert(
    unauthRes.statusCode === 401 &&
      stateRes.statusCode === 200 &&
      stateRes.body?.snapshot?.version === 1 &&
      createHttpCourseRes.statusCode === 201 &&
      createHttpCourseRes.body?.course?.status === 'draft',
    'Express publishing router enforces auth guard (401) and executes GET state (200) & POST course (201)'
  );

  console.log(`Phase 10 Publishing Results: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
