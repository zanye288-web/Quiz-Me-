import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuthOrGuestPreview, type AuthRequest } from '../../src/middleware/auth.ts';
import { sanitizeString, searchRateLimiter } from '../securityMiddleware';
import { asyncHandler } from '../utils/errors';
import {
  addQuestionToTeacherLibrary,
  buildIndividualStudentReport,
  canTeacherAccessClass,
  canTeacherAccessStudentData,
  compareTeacherClassesPerformance,
  computeClassAssessmentDashboard,
  createEmptyTeacherWorkspaceState,
  createScheduledAssessment,
  createTeacherClass,
  createTeacherLibrary,
  enrollStudentInClass,
  generateClassReportCsv,
  generateClassReportHtml,
  generateStudentReportHtml,
  gradeSubmissionManually,
  joinClassByInviteCode,
  listAuthorizedAssignmentsForClass,
  listAuthorizedClasses,
  listAuthorizedEnrollmentsForClass,
  reviewModerationItem,
  sanitizeSubmissionForViewer,
  submitQuestionForModeration,
  submitStudentAssessment,
  updateEnrollmentStatus,
  updateTeacherClass,
} from '../../src/utils/teacherWorkspaceEngine';
import type {
  AssessmentSubmission,
  ClassEnrollment,
  ModerationStatus,
  ScheduledAssessment,
  TeacherClass,
  TeacherWorkspaceState,
  WorkspaceActorRole,
} from '../../src/types/teacherWorkspace';
import type { ExamBoard } from '../../src/types/examinerIntelligence';

export const teacherWorkspaceRoutes = Router();

const STORE_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.join(STORE_DIR, 'teacher-workspace.json');

let cachedState: TeacherWorkspaceState | null = null;

function loadStore(): TeacherWorkspaceState {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<TeacherWorkspaceState>;
      cachedState = {
        ...createEmptyTeacherWorkspaceState(),
        ...parsed,
      };
      return cachedState;
    }
  } catch {
    // ignore corrupt/non-existent store and start fresh
  }
  cachedState = createEmptyTeacherWorkspaceState();
  return cachedState;
}

function saveStore(nextState: TeacherWorkspaceState): void {
  cachedState = nextState;
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(nextState, null, 2), 'utf8');
  } catch {
    // non-blocking filesystem write fallback
  }
}

function getActor(req: AuthRequest): { uid: string; name: string; email?: string } {
  if (req.user?.uid) {
    return {
      uid: req.user.uid,
      name:
        (typeof req.user.name === 'string' && req.user.name) ||
        (typeof req.user.email === 'string' && req.user.email.split('@')[0]) ||
        'Educator',
      email: typeof req.user.email === 'string' ? req.user.email : undefined,
    };
  }
  // Preview session only: allow explicit demo actor header for teacher/student RBAC testing
  const headerUid = sanitizeString(req.headers['x-quizme-actor-id'], 128);
  const headerName = sanitizeString(req.headers['x-quizme-actor-name'], 120);
  return {
    uid: headerUid || 'preview_teacher',
    name: headerName || 'Preview Educator',
  };
}

function resolveRole(raw: unknown): WorkspaceActorRole {
  return String(raw || '').toLowerCase() === 'student' ? 'student' : 'teacher';
}

function buildScopedSnapshot(
  state: TeacherWorkspaceState,
  actorId: string,
  role: WorkspaceActorRole
) {
  const classes: TeacherClass[] = listAuthorizedClasses(state, actorId, role);
  const enrollments: ClassEnrollment[] = [];
  const assignments: ScheduledAssessment[] = [];

  for (const cls of classes) {
    enrollments.push(...listAuthorizedEnrollmentsForClass(state, cls.id, actorId, role));
    assignments.push(...listAuthorizedAssignmentsForClass(state, cls.id, actorId, role));
  }

  const submissions: AssessmentSubmission[] = state.submissions
    .map((sub) => sanitizeSubmissionForViewer(state, sub, actorId, role))
    .filter((sub): sub is AssessmentSubmission => sub !== null);

  const classIdSet = new Set(classes.map((c) => c.id));
  const moderationQueue = state.moderationQueue.filter((item) => {
    if (role === 'teacher') {
      if (item.classId) return classIdSet.has(item.classId);
      return item.submittedById === actorId;
    }
    return item.submittedById === actorId;
  });

  const libraries = state.libraries.filter((lib) => {
    if (lib.ownerId === actorId || lib.visibility === 'department') return true;
    return lib.visibility === 'class_shared' && lib.sharedClassIds.some((cid) => classIdSet.has(cid));
  });

  return {
    classes,
    enrollments,
    assignments,
    submissions,
    moderationQueue,
    libraries,
  };
}

function handleWorkspaceError(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : 'Teacher Workspace request failed.';
  const lower = message.toLowerCase();
  const status =
    lower.includes('unauthorized') || lower.includes('privacy boundary') || lower.includes('access denied')
      ? 403
      : lower.includes('not found')
      ? 404
      : 400;
  res.status(status).json({ success: false, error: message });
}

const createClassSchema = z.object({
  name: z.string().min(1).max(120),
  subject: z.string().min(1).max(80),
  examBoard: z.string().max(40).optional(),
  academicLevel: z.string().max(80).optional(),
  description: z.string().max(500).optional(),
  maxStudents: z.number().int().min(1).max(500).optional(),
});

// 1. Scoped Workspace Snapshot (strictly filters unauthorized peer/class data)
teacherWorkspaceRoutes.get(
  '/teacher/workspace',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const actor = getActor(req);
    const role = resolveRole(req.query.role);
    const state = loadStore();
    res.json({
      success: true,
      actorId: actor.uid,
      role,
      workspace: buildScopedSnapshot(state, actor.uid, role),
    });
  })
);

// 2. Class Management
teacherWorkspaceRoutes.post(
  '/teacher/classes',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = createClassSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid class payload.' });
      return;
    }
    try {
      const actor = getActor(req);
      const state = loadStore();
      const result = createTeacherClass(state, {
        ...parsed.data,
        examBoard: (parsed.data.examBoard as ExamBoard) || 'National_Standard',
        teacherId: actor.uid,
        teacherName: actor.name,
      });
      saveStore(result.state);
      res.status(201).json({ success: true, createdClass: result.createdClass });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.patch(
  '/teacher/classes/:classId',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const classId = sanitizeString(req.params.classId, 128);
      const state = loadStore();
      const next = updateTeacherClass(state, actor.uid, classId, {
        ...(req.body?.name !== undefined ? { name: sanitizeString(req.body.name, 120) } : {}),
        ...(req.body?.subject !== undefined ? { subject: sanitizeString(req.body.subject, 80) } : {}),
        ...(req.body?.description !== undefined ? { description: sanitizeString(req.body.description, 500) } : {}),
        ...(typeof req.body?.archived === 'boolean' ? { archived: req.body.archived } : {}),
      });
      saveStore(next);
      res.json({ success: true, updatedClass: next.classes.find((c) => c.id === classId) });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

// 3. Student Enrollment (Direct Teacher Add & Invite Code Join)
teacherWorkspaceRoutes.post(
  '/teacher/classes/:classId/enroll',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const classId = sanitizeString(req.params.classId, 128);
      const studentId = sanitizeString(req.body?.studentId, 128);
      const studentName = sanitizeString(req.body?.studentName, 120);
      const studentEmail = req.body?.studentEmail ? sanitizeString(req.body.studentEmail, 254) : undefined;
      const enrolledVia = req.body?.enrolledVia === 'csv_import' ? 'csv_import' : 'teacher_added';
      if (!studentId || !studentName) {
        res.status(400).json({ success: false, error: 'studentId and studentName are required.' });
        return;
      }
      const state = loadStore();
      const resEnr = enrollStudentInClass(state, {
        classId,
        studentId,
        studentName,
        studentEmail,
        enrolledVia,
        actorTeacherId: actor.uid,
      });
      saveStore(resEnr.state);
      res.status(201).json({ success: true, enrollment: resEnr.enrollment });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.post(
  '/teacher/classes/join',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const inviteCode = sanitizeString(req.body?.inviteCode, 32);
      if (!inviteCode) {
        res.status(400).json({ success: false, error: 'Invite code is required.' });
        return;
      }
      const state = loadStore();
      const joined = joinClassByInviteCode(state, {
        inviteCode,
        studentId: actor.uid,
        studentName: sanitizeString(req.body?.studentName, 120, actor.name),
        studentEmail: actor.email,
      });
      saveStore(joined.state);
      res.json({ success: true, joinedClass: joined.joinedClass, enrollment: joined.enrollment });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.patch(
  '/teacher/classes/:classId/enrollments/:studentId',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const classId = sanitizeString(req.params.classId, 128);
      const studentId = sanitizeString(req.params.studentId, 128);
      const status = sanitizeString(req.body?.status, 30) as ClassEnrollment['status'];
      if (!['active', 'invited', 'suspended', 'removed'].includes(status)) {
        res.status(400).json({ success: false, error: 'Invalid enrollment status.' });
        return;
      }
      const state = loadStore();
      const next = updateEnrollmentStatus(state, actor.uid, classId, studentId, status);
      saveStore(next);
      res.json({ success: true });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

// 4. Scheduled Assignment Distribution
teacherWorkspaceRoutes.post(
  '/teacher/classes/:classId/assignments',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const classId = sanitizeString(req.params.classId, 128);
      const state = loadStore();
      const created = createScheduledAssessment(state, {
        classId,
        teacherId: actor.uid,
        title: sanitizeString(req.body?.title, 200),
        subject: req.body?.subject ? sanitizeString(req.body.subject, 80) : undefined,
        instructions: req.body?.instructions ? sanitizeString(req.body.instructions, 1500) : '',
        quizId: req.body?.quizId ? sanitizeString(req.body.quizId, 128) : undefined,
        quizSnapshot: req.body?.quizSnapshot,
        targetScope: req.body?.targetScope === 'selected_students' ? 'selected_students' : 'entire_class',
        assignedStudentIds: Array.isArray(req.body?.assignedStudentIds)
          ? req.body.assignedStudentIds.map((id: unknown) => sanitizeString(id, 128)).filter(Boolean)
          : [],
        openAt: req.body?.openAt ? sanitizeString(req.body.openAt, 64) : undefined,
        dueAt: sanitizeString(req.body?.dueAt, 64, new Date(Date.now() + 7 * 86400_000).toISOString()),
        closeAt: req.body?.closeAt ? sanitizeString(req.body.closeAt, 64) : undefined,
        latePolicy: ['allow_with_flag', 'allow_with_penalty', 'reject'].includes(String(req.body?.latePolicy))
          ? req.body.latePolicy
          : 'allow_with_flag',
        latePenaltyPercent: typeof req.body?.latePenaltyPercent === 'number' ? req.body.latePenaltyPercent : 10,
        timeLimitMinutes: typeof req.body?.timeLimitMinutes === 'number' ? req.body.timeLimitMinutes : undefined,
        attemptLimit: typeof req.body?.attemptLimit === 'number' ? req.body.attemptLimit : 1,
        autoReleaseGrades: typeof req.body?.autoReleaseGrades === 'boolean' ? req.body.autoReleaseGrades : undefined,
        statusOverride: req.body?.statusOverride === 'draft' ? 'draft' : undefined,
      });
      saveStore(created.state);
      res.status(201).json({ success: true, assignment: created.assignment });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

// 5. Student Assessment Submission + Auto-Marking
teacherWorkspaceRoutes.post(
  '/teacher/assignments/:assignmentId/submit',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const assignmentId = sanitizeString(req.params.assignmentId, 128);
      const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
      const state = loadStore();
      const submitted = submitStudentAssessment(state, {
        assignmentId,
        studentId: actor.uid,
        studentName: sanitizeString(req.body?.studentName, 120, actor.name),
        answers,
        timeSpentSeconds: typeof req.body?.timeSpentSeconds === 'number' ? req.body.timeSpentSeconds : 0,
      });
      saveStore(submitted.state);
      res.status(201).json({
        success: true,
        submission: sanitizeSubmissionForViewer(submitted.state, submitted.submission, actor.uid, 'student'),
      });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

// 6. Manual Marking & 7. Teacher Feedback
teacherWorkspaceRoutes.post(
  '/teacher/submissions/:submissionId/grade',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const submissionId = sanitizeString(req.params.submissionId, 128);
      const state = loadStore();
      const graded = gradeSubmissionManually(state, {
        teacherId: actor.uid,
        teacherName: actor.name,
        submissionId,
        questionUpdates: Array.isArray(req.body?.questionUpdates) ? req.body.questionUpdates : [],
        overallFeedback:
          req.body?.overallFeedback !== undefined
            ? sanitizeString(req.body.overallFeedback, 2000)
            : undefined,
        releaseGrades:
          typeof req.body?.releaseGrades === 'boolean' ? req.body.releaseGrades : undefined,
      });
      saveStore(graded.state);
      res.json({ success: true, submission: graded.submission });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

// 8. Class Assessment Dashboard & Class Performance Comparison
teacherWorkspaceRoutes.get(
  '/teacher/classes/:classId/dashboard',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const classId = sanitizeString(req.params.classId, 128);
      const state = loadStore();
      const dashboard = computeClassAssessmentDashboard(state, actor.uid, classId);
      res.json({ success: true, dashboard });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.get(
  '/teacher/comparison',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const actor = getActor(req);
    const state = loadStore();
    const rows = compareTeacherClassesPerformance(state, actor.uid);
    res.json({ success: true, comparison: rows });
  })
);

// 9. Individual Student Reports & Downloadable Class/Student Exports (Strict Privacy Scoped)
teacherWorkspaceRoutes.get(
  '/teacher/reports/student/:studentId',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const role = resolveRole(req.query.role);
      const studentId = sanitizeString(req.params.studentId, 128);
      const classId = req.query.classId ? sanitizeString(req.query.classId, 128) : undefined;
      const state = loadStore();
      const report = buildIndividualStudentReport(state, {
        actorId: actor.uid,
        actorRole: role,
        studentId,
        classId,
      });
      res.json({ success: true, report });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.get(
  '/teacher/reports/class/:classId/export',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const classId = sanitizeString(req.params.classId, 128);
      const format = String(req.query.format || 'csv').toLowerCase();
      const state = loadStore();
      if (!canTeacherAccessClass(state.classes.find((c) => c.id === classId), actor.uid)) {
        res.status(403).json({ success: false, error: 'Unauthorized class export request.' });
        return;
      }
      if (format === 'html') {
        const html = generateClassReportHtml(state, actor.uid, classId);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
        return;
      }
      const csv = generateClassReportCsv(state, actor.uid, classId);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send(csv);
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.get(
  '/teacher/reports/student/:studentId/export',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const role = resolveRole(req.query.role);
      const studentId = sanitizeString(req.params.studentId, 128);
      const state = loadStore();
      if (role === 'teacher') {
        const check = canTeacherAccessStudentData(state, actor.uid, studentId);
        if (!check.allowed) {
          res.status(403).json({ success: false, error: check.reason || 'Access denied.' });
          return;
        }
      }
      const report = buildIndividualStudentReport(state, {
        actorId: actor.uid,
        actorRole: role,
        studentId,
      });
      const html = generateStudentReportHtml(report);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(html);
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

// 11. Question Moderation
teacherWorkspaceRoutes.post(
  '/teacher/moderation',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const state = loadStore();
      const submitted = submitQuestionForModeration(state, {
        classId: req.body?.classId ? sanitizeString(req.body.classId, 128) : undefined,
        libraryId: req.body?.libraryId ? sanitizeString(req.body.libraryId, 128) : undefined,
        subject: sanitizeString(req.body?.subject, 80, 'General'),
        topic: sanitizeString(req.body?.topic, 120, 'Core Concepts'),
        submittedById: actor.uid,
        submittedByName: actor.name,
        sourceType: req.body?.sourceType || 'teacher_draft',
        question: req.body?.question,
      });
      saveStore(submitted.state);
      res.status(201).json({ success: true, item: submitted.item });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.post(
  '/teacher/moderation/:itemId/review',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const itemId = sanitizeString(req.params.itemId, 128);
      const decision = sanitizeString(req.body?.decision, 40) as Exclude<ModerationStatus, 'pending'>;
      if (!['approved', 'revision_requested', 'rejected'].includes(decision)) {
        res.status(400).json({ success: false, error: 'Invalid moderation decision.' });
        return;
      }
      const state = loadStore();
      const reviewed = reviewModerationItem(state, {
        itemId,
        moderatorId: actor.uid,
        moderatorName: actor.name,
        decision,
        note: sanitizeString(req.body?.note, 1000, ''),
        editedQuestion: req.body?.editedQuestion,
      });
      saveStore(reviewed.state);
      res.json({ success: true, item: reviewed.item });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

// 12. Teacher Question Libraries
teacherWorkspaceRoutes.post(
  '/teacher/libraries',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const state = loadStore();
      const created = createTeacherLibrary(state, {
        ownerId: actor.uid,
        ownerName: actor.name,
        name: sanitizeString(req.body?.name, 120),
        subject: sanitizeString(req.body?.subject, 80, 'General'),
        examBoard: (sanitizeString(req.body?.examBoard, 40, 'National_Standard') as ExamBoard),
        description: sanitizeString(req.body?.description, 500, ''),
        visibility: ['private', 'department', 'class_shared'].includes(String(req.body?.visibility))
          ? req.body.visibility
          : 'private',
        sharedClassIds: Array.isArray(req.body?.sharedClassIds) ? req.body.sharedClassIds : [],
      });
      saveStore(created.state);
      res.status(201).json({ success: true, library: created.library });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);

teacherWorkspaceRoutes.post(
  '/teacher/libraries/:libraryId/items',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    try {
      const actor = getActor(req);
      const libraryId = sanitizeString(req.params.libraryId, 128);
      const state = loadStore();
      const added = addQuestionToTeacherLibrary(state, {
        teacherId: actor.uid,
        libraryId,
        question: req.body?.question,
        subject: req.body?.subject ? sanitizeString(req.body.subject, 80) : undefined,
        topic: req.body?.topic ? sanitizeString(req.body.topic, 120) : undefined,
        difficulty: req.body?.difficulty,
        approvedForExam: typeof req.body?.approvedForExam === 'boolean' ? req.body.approvedForExam : undefined,
      });
      saveStore(added.state);
      res.status(201).json({ success: true, item: added.item });
    } catch (err) {
      handleWorkspaceError(res, err);
    }
  })
);
