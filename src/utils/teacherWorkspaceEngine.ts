import type { DifficultyType, Question, QuizResponse } from '../types/quiz';
import type { ExamBoard } from '../types/examinerIntelligence';
import type { QualityVerificationQuestionInput } from '../types/questionQuality';
import type {
  AssessmentSubmission,
  AssessmentSubmissionStatus,
  AssignmentScheduleState,
  AssignmentTargetScope,
  ClassDashboardMetrics,
  ClassEnrollment,
  ClassPerformanceComparisonRow,
  EnrollmentStatus,
  IndividualStudentReport,
  LateSubmissionPolicy,
  ModerationQueueItem,
  ModerationStatus,
  PermissionCheckResult,
  QuestionMarkRecord,
  ScheduledAssessment,
  TeacherClass,
  TeacherLibraryQuestionItem,
  TeacherQuestionLibrary,
  TeacherWorkspaceState,
  WorkspaceActorRole,
} from '../types/teacherWorkspace';
import { areMathAnswersEquivalent } from './academicCalibration';
import { assessQuestionQuality } from './questionQualityEngine';

export const TEACHER_WORKSPACE_STORAGE_KEY = 'quizme_phase16_teacher_workspace_v1';

// ============================================================================
// ID & Code Helpers
// ============================================================================

export function createWorkspaceId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function generateClassInviteCode(subject = 'CLS'): string {
  const prefix = subject.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'CLS';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `QM-${prefix}-${suffix}`;
}

export function createEmptyTeacherWorkspaceState(): TeacherWorkspaceState {
  return {
    version: 1,
    classes: [],
    enrollments: [],
    assignments: [],
    submissions: [],
    moderationQueue: [],
    libraries: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadTeacherWorkspaceStateLocally(uid?: string): TeacherWorkspaceState {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return createEmptyTeacherWorkspaceState();
  }
  const key = uid ? `${TEACHER_WORKSPACE_STORAGE_KEY}_${uid}` : TEACHER_WORKSPACE_STORAGE_KEY;
  try {
    const raw = localStorage.getItem(key) || localStorage.getItem(TEACHER_WORKSPACE_STORAGE_KEY);
    if (!raw) return createEmptyTeacherWorkspaceState();
    const parsed = JSON.parse(raw) as Partial<TeacherWorkspaceState>;
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      classes: Array.isArray(parsed.classes) ? parsed.classes : [],
      enrollments: Array.isArray(parsed.enrollments) ? parsed.enrollments : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      moderationQueue: Array.isArray(parsed.moderationQueue) ? parsed.moderationQueue : [],
      libraries: Array.isArray(parsed.libraries) ? parsed.libraries : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createEmptyTeacherWorkspaceState();
  }
}

export function saveTeacherWorkspaceStateLocally(
  state: TeacherWorkspaceState,
  uid?: string
): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  const key = uid ? `${TEACHER_WORKSPACE_STORAGE_KEY}_${uid}` : TEACHER_WORKSPACE_STORAGE_KEY;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // non-blocking storage quota protection
  }
}

// ============================================================================
// Role, Ownership & Student Data Privacy Guards
// ============================================================================

export function canTeacherAccessClass(
  cls: TeacherClass | undefined | null,
  teacherId: string
): boolean {
  if (!cls || !teacherId) return false;
  return cls.teacherId === teacherId || (cls.coTeacherIds || []).includes(teacherId);
}

export function canTeacherAccessStudentData(
  state: TeacherWorkspaceState,
  teacherId: string,
  studentId: string,
  optionalClassId?: string
): PermissionCheckResult {
  if (!teacherId || !studentId) {
    return { allowed: false, reason: 'Teacher and student identifiers are required.' };
  }

  const ownedClasses = state.classes.filter((c) => {
    if (optionalClassId && c.id !== optionalClassId) return false;
    return canTeacherAccessClass(c, teacherId);
  });

  if (optionalClassId && ownedClasses.length === 0) {
    return {
      allowed: false,
      reason: 'Access denied: you are not the authorized teacher for this class.',
      authorizedClassIds: [],
    };
  }

  const ownedClassIds = new Set(ownedClasses.map((c) => c.id));
  const enrolledAuthorizedClasses = state.enrollments
    .filter(
      (e) =>
        e.studentId === studentId &&
        ownedClassIds.has(e.classId) &&
        (e.status === 'active' || e.status === 'invited' || e.status === 'suspended')
    )
    .map((e) => e.classId);

  if (enrolledAuthorizedClasses.length === 0) {
    return {
      allowed: false,
      reason:
        'Privacy boundary: student is not enrolled in any class managed by this teacher.',
      authorizedClassIds: [],
    };
  }

  return {
    allowed: true,
    authorizedClassIds: Array.from(new Set(enrolledAuthorizedClasses)),
  };
}

export function isStudentActivelyEnrolled(
  state: TeacherWorkspaceState,
  classId: string,
  studentId: string
): boolean {
  return state.enrollments.some(
    (e) => e.classId === classId && e.studentId === studentId && e.status === 'active'
  );
}

export function computeAssignmentScheduleState(
  assignment: Pick<ScheduledAssessment, 'openAt' | 'dueAt' | 'closeAt' | 'latePolicy' | 'statusOverride'>,
  nowInput: Date | string | number = Date.now()
): AssignmentScheduleState {
  if (assignment.statusOverride === 'draft') return 'draft';
  if (assignment.statusOverride === 'cancelled') return 'cancelled';

  const nowMs = nowInput instanceof Date ? nowInput.getTime() : new Date(nowInput).getTime();
  const openMs = assignment.openAt ? new Date(assignment.openAt).getTime() : 0;
  const dueMs = assignment.dueAt ? new Date(assignment.dueAt).getTime() : Number.POSITIVE_INFINITY;
  const closeMs = assignment.closeAt ? new Date(assignment.closeAt).getTime() : Number.POSITIVE_INFINITY;

  if (!Number.isNaN(openMs) && openMs > 0 && nowMs < openMs) {
    return 'scheduled';
  }
  if (!Number.isNaN(closeMs) && nowMs > closeMs) {
    return 'closed';
  }
  if (!Number.isNaN(dueMs) && nowMs > dueMs) {
    return assignment.latePolicy === 'reject' ? 'closed' : 'late_window';
  }
  return 'open';
}

export function canStudentAccessAssignment(
  state: TeacherWorkspaceState,
  assignment: ScheduledAssessment | undefined | null,
  studentId: string,
  nowInput: Date | string | number = Date.now()
): PermissionCheckResult {
  if (!assignment || !studentId) {
    return { allowed: false, reason: 'Assignment or student identifier missing.' };
  }
  if (assignment.statusOverride === 'draft' || assignment.statusOverride === 'cancelled') {
    return { allowed: false, reason: 'Assignment is not published to students.' };
  }
  if (!isStudentActivelyEnrolled(state, assignment.classId, studentId)) {
    return { allowed: false, reason: 'You are not actively enrolled in this class.' };
  }
  if (
    assignment.targetScope === 'selected_students' &&
    !(assignment.assignedStudentIds || []).includes(studentId)
  ) {
    return {
      allowed: false,
      reason: 'This targeted assignment is scoped to a selected student group.',
    };
  }

  const scheduleState = computeAssignmentScheduleState(assignment, nowInput);
  if (scheduleState === 'scheduled') {
    return {
      allowed: false,
      reason: `Assignment opens at ${assignment.openAt}.`,
    };
  }
  if (scheduleState === 'closed') {
    return { allowed: false, reason: 'Assignment submission window is closed.' };
  }

  const previousAttempts = state.submissions.filter(
    (s) => s.assignmentId === assignment.id && s.studentId === studentId
  ).length;
  if (assignment.attemptLimit > 0 && previousAttempts >= assignment.attemptLimit) {
    return {
      allowed: false,
      reason: `Maximum attempt limit (${assignment.attemptLimit}) reached.`,
    };
  }

  return { allowed: true };
}

export function sanitizeSubmissionForViewer(
  state: TeacherWorkspaceState,
  submission: AssessmentSubmission,
  viewerId: string,
  viewerRole: WorkspaceActorRole
): AssessmentSubmission | null {
  if (!viewerId) return null;
  const cls = state.classes.find((c) => c.id === submission.classId);

  if (viewerRole === 'teacher') {
    if (!canTeacherAccessClass(cls, viewerId)) return null;
    return submission;
  }

  // Student viewer: strictly own submission only (never peer submissions)
  if (submission.studentId !== viewerId) return null;
  if (!isStudentActivelyEnrolled(state, submission.classId, viewerId)) return null;

  if (!submission.gradesReleased) {
    return {
      ...submission,
      status: submission.isLate ? 'late' : 'submitted',
      overallFeedback: undefined,
      questionMarks: submission.questionMarks.map((qm) => ({
        ...qm,
        awardedMarks: 0,
        teacherComment: undefined,
      })),
    };
  }
  return submission;
}

export function listAuthorizedClasses(
  state: TeacherWorkspaceState,
  actorId: string,
  role: WorkspaceActorRole
): TeacherClass[] {
  if (!actorId) return [];
  if (role === 'teacher') {
    return state.classes.filter((c) => canTeacherAccessClass(c, actorId));
  }
  const enrolledClassIds = new Set(
    state.enrollments
      .filter((e) => e.studentId === actorId && e.status === 'active')
      .map((e) => e.classId)
  );
  return state.classes.filter((c) => enrolledClassIds.has(c.id) && !c.archived);
}

export function listAuthorizedEnrollmentsForClass(
  state: TeacherWorkspaceState,
  classId: string,
  actorId: string,
  role: WorkspaceActorRole
): ClassEnrollment[] {
  const cls = state.classes.find((c) => c.id === classId);
  if (!cls || !actorId) return [];
  if (role === 'teacher') {
    if (!canTeacherAccessClass(cls, actorId)) return [];
    return state.enrollments.filter((e) => e.classId === classId && e.status !== 'removed');
  }
  // Students only see their own enrollment record (protect classmate roster PII)
  return state.enrollments.filter(
    (e) => e.classId === classId && e.studentId === actorId && e.status === 'active'
  );
}

export function listAuthorizedAssignmentsForClass(
  state: TeacherWorkspaceState,
  classId: string,
  actorId: string,
  role: WorkspaceActorRole
): ScheduledAssessment[] {
  const cls = state.classes.find((c) => c.id === classId);
  if (!cls || !actorId) return [];
  if (role === 'teacher') {
    if (!canTeacherAccessClass(cls, actorId)) return [];
    return state.assignments.filter((a) => a.classId === classId);
  }
  if (!isStudentActivelyEnrolled(state, classId, actorId)) return [];
  return state.assignments.filter((a) => {
    if (a.classId !== classId) return false;
    if (a.statusOverride === 'draft' || a.statusOverride === 'cancelled') return false;
    if (a.targetScope === 'selected_students') {
      return (a.assignedStudentIds || []).includes(actorId);
    }
    return true;
  });
}

// ============================================================================
// 1. Class Management & 2. Student Enrollment
// ============================================================================

export function createTeacherClass(
  state: TeacherWorkspaceState,
  input: {
    name: string;
    subject: string;
    examBoard?: ExamBoard;
    academicLevel?: string;
    description?: string;
    teacherId: string;
    teacherName: string;
    maxStudents?: number;
  }
): { state: TeacherWorkspaceState; createdClass: TeacherClass } {
  const name = input.name.trim();
  const subject = input.subject.trim() || 'General Studies';
  if (!name) throw new Error('Class name is required.');
  if (!input.teacherId) throw new Error('Authorized teacher ID is required.');

  const now = new Date().toISOString();
  let code = generateClassInviteCode(subject);
  const existingCodes = new Set(state.classes.map((c) => c.code));
  while (existingCodes.has(code)) {
    code = generateClassInviteCode(subject);
  }

  const createdClass: TeacherClass = {
    id: createWorkspaceId('cls'),
    name: name.slice(0, 120),
    subject: subject.slice(0, 80),
    examBoard: input.examBoard || 'National_Standard',
    academicLevel: (input.academicLevel || 'Senior Secondary').slice(0, 80),
    description: input.description?.trim().slice(0, 500),
    code,
    teacherId: input.teacherId,
    teacherName: input.teacherName.trim() || 'Teacher',
    coTeacherIds: [],
    archived: false,
    maxStudents: Math.max(1, Math.min(500, Math.round(input.maxStudents || 60))),
    createdAt: now,
    updatedAt: now,
  };

  return {
    createdClass,
    state: {
      ...state,
      classes: [createdClass, ...state.classes],
      updatedAt: now,
    },
  };
}

export function updateTeacherClass(
  state: TeacherWorkspaceState,
  teacherId: string,
  classId: string,
  patch: Partial<Pick<TeacherClass, 'name' | 'subject' | 'examBoard' | 'academicLevel' | 'description' | 'archived' | 'maxStudents'>>
): TeacherWorkspaceState {
  const target = state.classes.find((c) => c.id === classId);
  if (!canTeacherAccessClass(target, teacherId)) {
    throw new Error('Unauthorized: only the owning teacher can modify this class.');
  }
  const now = new Date().toISOString();
  return {
    ...state,
    classes: state.classes.map((c) =>
      c.id === classId
        ? {
            ...c,
            ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 120) || c.name } : {}),
            ...(patch.subject !== undefined
              ? { subject: patch.subject.trim().slice(0, 80) || c.subject }
              : {}),
            ...(patch.examBoard !== undefined ? { examBoard: patch.examBoard } : {}),
            ...(patch.academicLevel !== undefined ? { academicLevel: patch.academicLevel } : {}),
            ...(patch.description !== undefined ? { description: patch.description.slice(0, 500) } : {}),
            ...(patch.archived !== undefined ? { archived: patch.archived } : {}),
            ...(patch.maxStudents !== undefined
              ? { maxStudents: Math.max(1, Math.min(500, patch.maxStudents)) }
              : {}),
            updatedAt: now,
          }
        : c
    ),
    updatedAt: now,
  };
}

export function enrollStudentInClass(
  state: TeacherWorkspaceState,
  params: {
    classId: string;
    studentId: string;
    studentName: string;
    studentEmail?: string;
    enrolledVia: 'invite_code' | 'teacher_added' | 'csv_import';
    actorTeacherId?: string;
  }
): { state: TeacherWorkspaceState; enrollment: ClassEnrollment } {
  const cls = state.classes.find((c) => c.id === params.classId);
  if (!cls) throw new Error('Class not found.');
  if (cls.archived) throw new Error('Cannot enroll students into an archived class.');

  if (params.enrolledVia !== 'invite_code') {
    if (!params.actorTeacherId || !canTeacherAccessClass(cls, params.actorTeacherId)) {
      throw new Error('Unauthorized: only the class teacher can directly add students.');
    }
  }

  const activeCount = state.enrollments.filter(
    (e) => e.classId === cls.id && e.status === 'active'
  ).length;
  const existing = state.enrollments.find(
    (e) => e.classId === cls.id && e.studentId === params.studentId
  );

  if (existing && existing.status === 'active') {
    return { state, enrollment: existing };
  }
  if (!existing && activeCount >= cls.maxStudents) {
    throw new Error(`Class capacity reached (${cls.maxStudents} students).`);
  }

  const now = new Date().toISOString();
  if (existing) {
    const updated: ClassEnrollment = {
      ...existing,
      studentName: params.studentName.trim() || existing.studentName,
      studentEmail: params.studentEmail?.trim() || existing.studentEmail,
      status: 'active',
      enrolledVia: params.enrolledVia,
      updatedAt: now,
    };
    return {
      enrollment: updated,
      state: {
        ...state,
        enrollments: state.enrollments.map((e) => (e.id === existing.id ? updated : e)),
        updatedAt: now,
      },
    };
  }

  const enrollment: ClassEnrollment = {
    id: createWorkspaceId('enr'),
    classId: cls.id,
    studentId: params.studentId.trim(),
    studentName: params.studentName.trim() || 'Scholar',
    studentEmail: params.studentEmail?.trim(),
    status: 'active',
    enrolledVia: params.enrolledVia,
    enrolledAt: now,
    updatedAt: now,
  };

  return {
    enrollment,
    state: {
      ...state,
      enrollments: [...state.enrollments, enrollment],
      updatedAt: now,
    },
  };
}

export function joinClassByInviteCode(
  state: TeacherWorkspaceState,
  params: {
    inviteCode: string;
    studentId: string;
    studentName: string;
    studentEmail?: string;
  }
): { state: TeacherWorkspaceState; joinedClass: TeacherClass; enrollment: ClassEnrollment } {
  const normalized = params.inviteCode.trim().toUpperCase();
  const cls = state.classes.find((c) => c.code.toUpperCase() === normalized);
  if (!cls) {
    throw new Error('Invalid class invite code. Please check with your teacher.');
  }
  if (cls.archived) {
    throw new Error('This class has been archived and is no longer accepting enrollments.');
  }
  const res = enrollStudentInClass(state, {
    classId: cls.id,
    studentId: params.studentId,
    studentName: params.studentName,
    studentEmail: params.studentEmail,
    enrolledVia: 'invite_code',
  });
  return { state: res.state, joinedClass: cls, enrollment: res.enrollment };
}

export function updateEnrollmentStatus(
  state: TeacherWorkspaceState,
  teacherId: string,
  classId: string,
  studentId: string,
  nextStatus: EnrollmentStatus
): TeacherWorkspaceState {
  const cls = state.classes.find((c) => c.id === classId);
  if (!canTeacherAccessClass(cls, teacherId)) {
    throw new Error('Unauthorized: only the class teacher can modify roster status.');
  }
  const now = new Date().toISOString();
  return {
    ...state,
    enrollments: state.enrollments.map((e) =>
      e.classId === classId && e.studentId === studentId
        ? { ...e, status: nextStatus, updatedAt: now }
        : e
    ),
    updatedAt: now,
  };
}

// ============================================================================
// 4. Assignment Distribution & 10. Assessment Scheduling
// ============================================================================

export function createScheduledAssessment(
  state: TeacherWorkspaceState,
  input: {
    classId: string;
    teacherId: string;
    title: string;
    subject?: string;
    instructions?: string;
    quizId?: string;
    quizSnapshot: QuizResponse;
    targetScope?: AssignmentTargetScope;
    assignedStudentIds?: string[];
    openAt?: string;
    dueAt: string;
    closeAt?: string;
    latePolicy?: LateSubmissionPolicy;
    latePenaltyPercent?: number;
    timeLimitMinutes?: number;
    attemptLimit?: number;
    autoReleaseGrades?: boolean;
    statusOverride?: 'draft' | 'cancelled';
  }
): { state: TeacherWorkspaceState; assignment: ScheduledAssessment } {
  const cls = state.classes.find((c) => c.id === input.classId);
  if (!canTeacherAccessClass(cls, input.teacherId)) {
    throw new Error('Unauthorized: only the class teacher can schedule assignments.');
  }
  if (!input.title.trim()) throw new Error('Assignment title is required.');
  if (!input.quizSnapshot?.questions?.length) {
    throw new Error('Assignment must include at least 1 question.');
  }

  const targetScope: AssignmentTargetScope = input.targetScope || 'entire_class';
  const activeRosterIds = new Set(
    state.enrollments
      .filter((e) => e.classId === cls!.id && e.status === 'active')
      .map((e) => e.studentId)
  );
  const filteredStudentIds =
    targetScope === 'selected_students'
      ? Array.from(new Set((input.assignedStudentIds || []).filter((id) => activeRosterIds.has(id))))
      : [];

  if (targetScope === 'selected_students' && filteredStudentIds.length === 0) {
    throw new Error('Select at least one enrolled student for targeted assignment distribution.');
  }

  const openMs = input.openAt ? new Date(input.openAt).getTime() : NaN;
  const dueMs = new Date(input.dueAt).getTime();
  if (!Number.isNaN(openMs) && !Number.isNaN(dueMs) && openMs > dueMs) {
    throw new Error('Scheduled open date cannot be later than due date.');
  }

  const manualReviewRequired = input.quizSnapshot.questions.some((q) =>
    isOpenEndedQuestion(q)
  );
  const now = new Date().toISOString();

  const assignment: ScheduledAssessment = {
    id: createWorkspaceId('asgn'),
    classId: cls!.id,
    teacherId: input.teacherId,
    title: input.title.trim().slice(0, 200),
    subject: (input.subject || cls!.subject).trim().slice(0, 80),
    instructions: (input.instructions || '').trim().slice(0, 1500),
    quizId: input.quizId,
    quizTitle: input.quizSnapshot.quiz_title || input.title.trim(),
    quizSnapshot: input.quizSnapshot,
    targetScope,
    assignedStudentIds: filteredStudentIds,
    openAt: input.openAt || undefined,
    dueAt: input.dueAt,
    closeAt: input.closeAt || undefined,
    latePolicy: input.latePolicy || 'allow_with_flag',
    latePenaltyPercent: Math.max(0, Math.min(100, Math.round(input.latePenaltyPercent ?? 10))),
    timeLimitMinutes:
      typeof input.timeLimitMinutes === 'number' && input.timeLimitMinutes > 0
        ? Math.min(360, Math.round(input.timeLimitMinutes))
        : input.quizSnapshot.timeLimitMinutes,
    attemptLimit: Math.max(1, Math.min(20, Math.round(input.attemptLimit ?? 1))),
    autoReleaseGrades:
      input.autoReleaseGrades !== undefined ? input.autoReleaseGrades : !manualReviewRequired,
    manualReviewRequired,
    statusOverride: input.statusOverride,
    createdAt: now,
    updatedAt: now,
  };

  return {
    assignment,
    state: {
      ...state,
      assignments: [assignment, ...state.assignments],
      updatedAt: now,
    },
  };
}

// ============================================================================
// 5. Automatic Marking + 6. Manual Marking + 7. Teacher Feedback
// ============================================================================

export function isOpenEndedQuestion(q: Question): boolean {
  const fmt = q.authoring_format;
  if (fmt === 'long_answer' || fmt === 'short_answer' || fmt === 'structured' || fmt === 'code_challenge') {
    // Only consider short_answer auto-gradable if explicit exact short key and no rubric, else manual
    if (fmt === 'short_answer' && q.correct_answer && q.correct_answer.length <= 40 && !(q.rubric && q.rubric.length > 0)) {
      return false;
    }
    return true;
  }
  return q.type === 'open_explanation' || q.type === 'code_media_challenge';
}

function normalizeObjectiveText(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeMultiSelectAnswers(value: string): string[] {
  return String(value || '')
    .split(/[|;,]+/)
    .map((v) => normalizeObjectiveText(v))
    .filter(Boolean)
    .sort();
}

export function evaluateObjectiveQuestionAnswer(
  q: Question,
  studentAnswerRaw: string
): { isCorrect: boolean; autoSupported: boolean } {
  if (isOpenEndedQuestion(q)) {
    return { isCorrect: false, autoSupported: false };
  }

  const studentTrim = String(studentAnswerRaw || '').trim();
  if (!studentTrim) {
    return { isCorrect: false, autoSupported: true };
  }

  // Multi-select
  if (q.authoring_format === 'multi_select' || (q.correct_answers && q.correct_answers.length > 1)) {
    const expected = (q.correct_answers && q.correct_answers.length > 0
      ? q.correct_answers
      : [q.correct_answer]
    )
      .map(normalizeObjectiveText)
      .filter(Boolean)
      .sort();
    const given = normalizeMultiSelectAnswers(studentTrim);
    const match =
      expected.length > 0 &&
      expected.length === given.length &&
      expected.every((val, idx) => val === given[idx]);
    return { isCorrect: match, autoSupported: true };
  }

  const keyTrim = String(q.correct_answer || '').trim();
  const normStudent = normalizeObjectiveText(studentTrim);
  const normKey = normalizeObjectiveText(keyTrim);

  if (normStudent === normKey) {
    return { isCorrect: true, autoSupported: true };
  }

  // Also check accepted multiple alternatives if provided in correct_answers
  if (q.correct_answers && q.correct_answers.some((alt) => normalizeObjectiveText(alt) === normStudent)) {
    return { isCorrect: true, autoSupported: true };
  }

  // Mathematical equivalence check (e.g., 1/2 == 0.5 == 50%, 3.0 == 3)
  if (areMathAnswersEquivalent(studentTrim, keyTrim)) {
    return { isCorrect: true, autoSupported: true };
  }

  return { isCorrect: false, autoSupported: true };
}

export function autoGradeSubmissionQuestions(params: {
  questions: Question[];
  answers: Array<{ questionId: number; userAnswer: string; isCorrect?: boolean }>;
}): {
  questionMarks: QuestionMarkRecord[];
  autoGradedMarks: number;
  maxTotalMarks: number;
  needsManualMarking: boolean;
} {
  const answerMap = new Map<number, { userAnswer: string; isCorrect?: boolean }>();
  for (const a of params.answers) {
    answerMap.set(a.questionId, a);
  }

  let autoGradedMarks = 0;
  let maxTotalMarks = 0;
  let needsManualMarking = false;

  const questionMarks: QuestionMarkRecord[] = params.questions.map((q) => {
    const maxMarks = typeof q.points === 'number' && q.points > 0 ? q.points : 1;
    maxTotalMarks += maxMarks;
    const ansEntry = answerMap.get(q.id);
    const studentAnswer = ansEntry?.userAnswer ?? '';
    const evalRes = evaluateObjectiveQuestionAnswer(q, studentAnswer);

    if (!evalRes.autoSupported) {
      needsManualMarking = true;
      return {
        questionId: q.id,
        questionStem: q.question,
        questionType: q.authoring_format || q.type,
        studentAnswer,
        correctAnswer: q.correct_answer,
        maxMarks,
        autoAwardedMarks: 0,
        awardedMarks: 0,
        markingMode: 'pending_manual',
        isCorrect: false,
        rubricCriterion: q.rubric?.[0],
      };
    }

    const awarded = evalRes.isCorrect ? maxMarks : 0;
    autoGradedMarks += awarded;
    return {
      questionId: q.id,
      questionStem: q.question,
      questionType: q.authoring_format || q.type,
      studentAnswer,
      correctAnswer: q.correct_answer,
      maxMarks,
      autoAwardedMarks: awarded,
      awardedMarks: awarded,
      markingMode: 'auto',
      isCorrect: evalRes.isCorrect,
    };
  });

  return {
    questionMarks,
    autoGradedMarks,
    maxTotalMarks,
    needsManualMarking,
  };
}

function recalculateSubmissionTotals(
  questionMarks: QuestionMarkRecord[],
  isLate: boolean,
  latePolicy: LateSubmissionPolicy,
  latePenaltyPercent: number
): {
  rawTotalMarks: number;
  maxTotalMarks: number;
  finalTotalMarks: number;
  percentage: number;
  autoGradedMarks: number;
  manualGradedMarks: number;
  hasPendingManual: boolean;
  latePenaltyAppliedPercent: number;
} {
  let rawTotalMarks = 0;
  let maxTotalMarks = 0;
  let autoGradedMarks = 0;
  let manualGradedMarks = 0;
  let hasPendingManual = false;

  for (const qm of questionMarks) {
    maxTotalMarks += qm.maxMarks;
    rawTotalMarks += qm.awardedMarks;
    if (qm.markingMode === 'auto') {
      autoGradedMarks += qm.awardedMarks;
    } else if (qm.markingMode === 'manual_override') {
      manualGradedMarks += qm.awardedMarks;
    } else if (qm.markingMode === 'pending_manual') {
      hasPendingManual = true;
    }
  }

  const penaltyPct =
    isLate && latePolicy === 'allow_with_penalty'
      ? Math.max(0, Math.min(100, latePenaltyPercent))
      : 0;
  const multiplier = 1 - penaltyPct / 100;
  const finalTotalMarks = Number((rawTotalMarks * multiplier).toFixed(2));
  const percentage =
    maxTotalMarks > 0
      ? Math.max(0, Math.min(100, Math.round((finalTotalMarks / maxTotalMarks) * 100)))
      : 0;

  return {
    rawTotalMarks: Number(rawTotalMarks.toFixed(2)),
    maxTotalMarks: Number(maxTotalMarks.toFixed(2)),
    finalTotalMarks,
    percentage,
    autoGradedMarks: Number(autoGradedMarks.toFixed(2)),
    manualGradedMarks: Number(manualGradedMarks.toFixed(2)),
    hasPendingManual,
    latePenaltyAppliedPercent: penaltyPct,
  };
}

export function submitStudentAssessment(
  state: TeacherWorkspaceState,
  params: {
    assignmentId: string;
    studentId: string;
    studentName: string;
    answers: Array<{ questionId: number; userAnswer: string; isCorrect?: boolean }>;
    timeSpentSeconds?: number;
    submittedAt?: string;
    overallNote?: string;
  }
): { state: TeacherWorkspaceState; submission: AssessmentSubmission } {
  const assignment = state.assignments.find((a) => a.id === params.assignmentId);
  if (!assignment) throw new Error('Assignment not found.');

  const nowIso = params.submittedAt || new Date().toISOString();
  const accessCheck = canStudentAccessAssignment(state, assignment, params.studentId, nowIso);
  if (!accessCheck.allowed) {
    throw new Error(accessCheck.reason || 'Unauthorized submission attempt.');
  }

  const scheduleState = computeAssignmentScheduleState(assignment, nowIso);
  const isLate = scheduleState === 'late_window';

  const existingAttempts = state.submissions.filter(
    (s) => s.assignmentId === assignment.id && s.studentId === params.studentId
  );
  const attemptNumber = existingAttempts.length + 1;

  const autoRes = autoGradeSubmissionQuestions({
    questions: assignment.quizSnapshot.questions,
    answers: params.answers,
  });

  const totals = recalculateSubmissionTotals(
    autoRes.questionMarks,
    isLate,
    assignment.latePolicy,
    assignment.latePenaltyPercent
  );

  const status: AssessmentSubmissionStatus = autoRes.needsManualMarking
    ? 'needs_manual_marking'
    : 'auto_graded';

  const gradesReleased = assignment.autoReleaseGrades && !autoRes.needsManualMarking;

  const submission: AssessmentSubmission = {
    id: createWorkspaceId('sub'),
    assignmentId: assignment.id,
    classId: assignment.classId,
    studentId: params.studentId,
    studentName: params.studentName.trim() || 'Scholar',
    attemptNumber,
    status,
    submittedAt: nowIso,
    isLate,
    latePenaltyAppliedPercent: totals.latePenaltyAppliedPercent,
    rawTotalMarks: totals.rawTotalMarks,
    maxTotalMarks: totals.maxTotalMarks,
    finalTotalMarks: totals.finalTotalMarks,
    percentage: totals.percentage,
    autoGradedMarks: totals.autoGradedMarks,
    manualGradedMarks: totals.manualGradedMarks,
    questionMarks: autoRes.questionMarks,
    overallFeedback: params.overallNote,
    gradesReleased,
    timeSpentSeconds: Math.max(0, Math.round(params.timeSpentSeconds || 0)),
    updatedAt: nowIso,
  };

  return {
    submission,
    state: {
      ...state,
      submissions: [submission, ...state.submissions],
      updatedAt: nowIso,
    },
  };
}

export function gradeSubmissionManually(
  state: TeacherWorkspaceState,
  params: {
    teacherId: string;
    teacherName: string;
    submissionId: string;
    questionUpdates?: Array<{
      questionId: number;
      awardedMarks: number;
      teacherComment?: string;
    }>;
    overallFeedback?: string;
    releaseGrades?: boolean;
  }
): { state: TeacherWorkspaceState; submission: AssessmentSubmission } {
  const existing = state.submissions.find((s) => s.id === params.submissionId);
  if (!existing) throw new Error('Submission not found.');

  const cls = state.classes.find((c) => c.id === existing.classId);
  if (!canTeacherAccessClass(cls, params.teacherId)) {
    throw new Error('Unauthorized: only the owning class teacher can mark this submission.');
  }

  const assignment = state.assignments.find((a) => a.id === existing.assignmentId);
  const updateMap = new Map((params.questionUpdates || []).map((u) => [u.questionId, u]));

  const nextQuestionMarks: QuestionMarkRecord[] = existing.questionMarks.map((qm) => {
    const upd = updateMap.get(qm.questionId);
    if (!upd) return qm;
    if (upd.awardedMarks < 0 || upd.awardedMarks > qm.maxMarks) {
      throw new Error(
        `Invalid marks (${upd.awardedMarks}) for question #${qm.questionId}. Must be between 0 and ${qm.maxMarks}.`
      );
    }
    return {
      ...qm,
      awardedMarks: Number(upd.awardedMarks.toFixed(2)),
      markingMode: 'manual_override',
      isCorrect: upd.awardedMarks >= qm.maxMarks * 0.6,
      teacherComment:
        upd.teacherComment !== undefined
          ? upd.teacherComment.trim().slice(0, 800)
          : qm.teacherComment,
    };
  });

  const totals = recalculateSubmissionTotals(
    nextQuestionMarks,
    existing.isLate,
    assignment?.latePolicy || 'allow_with_flag',
    assignment?.latePenaltyPercent ?? existing.latePenaltyAppliedPercent
  );

  const now = new Date().toISOString();
  const nextStatus: AssessmentSubmissionStatus = totals.hasPendingManual
    ? 'needs_manual_marking'
    : 'graded';

  const updated: AssessmentSubmission = {
    ...existing,
    status: nextStatus,
    questionMarks: nextQuestionMarks,
    rawTotalMarks: totals.rawTotalMarks,
    maxTotalMarks: totals.maxTotalMarks,
    finalTotalMarks: totals.finalTotalMarks,
    percentage: totals.percentage,
    autoGradedMarks: totals.autoGradedMarks,
    manualGradedMarks: totals.manualGradedMarks,
    overallFeedback:
      params.overallFeedback !== undefined
        ? params.overallFeedback.trim().slice(0, 2000)
        : existing.overallFeedback,
    gradedByTeacherId: params.teacherId,
    gradedByTeacherName: params.teacherName.trim() || 'Teacher',
    gradedAt: now,
    gradesReleased:
      params.releaseGrades !== undefined ? params.releaseGrades : !totals.hasPendingManual,
    updatedAt: now,
  };

  return {
    submission: updated,
    state: {
      ...state,
      submissions: state.submissions.map((s) => (s.id === updated.id ? updated : s)),
      updatedAt: now,
    },
  };
}

// ============================================================================
// 3. Class Assessment Dashboard & 8. Class Performance Comparison
// ============================================================================

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return Math.round(sorted[mid]);
}

export function computeClassAssessmentDashboard(
  state: TeacherWorkspaceState,
  teacherId: string,
  classId: string,
  nowInput: Date | string | number = Date.now()
): ClassDashboardMetrics {
  const cls = state.classes.find((c) => c.id === classId);
  if (!canTeacherAccessClass(cls, teacherId)) {
    throw new Error('Unauthorized: cannot access dashboard for this class.');
  }

  const activeEnrollments = state.enrollments.filter(
    (e) => e.classId === classId && e.status === 'active'
  );
  const classAssignments = state.assignments.filter((a) => a.classId === classId);
  const classSubmissions = state.submissions.filter((s) => s.classId === classId);

  let openAssignmentCount = 0;
  let scheduledAssignmentCount = 0;
  let closedAssignmentCount = 0;
  let expectedStudentSlots = 0;
  let completedStudentSlots = 0;
  let overdueStudentAssignments = 0;

  for (const a of classAssignments) {
    const st = computeAssignmentScheduleState(a, nowInput);
    if (st === 'open' || st === 'late_window') openAssignmentCount++;
    else if (st === 'scheduled') scheduledAssignmentCount++;
    else if (st === 'closed') closedAssignmentCount++;

    if (st !== 'draft' && st !== 'cancelled') {
      const targetIds =
        a.targetScope === 'selected_students'
          ? a.assignedStudentIds
          : activeEnrollments.map((e) => e.studentId);
      expectedStudentSlots += targetIds.length;
      const submittedStudents = new Set(
        classSubmissions.filter((s) => s.assignmentId === a.id).map((s) => s.studentId)
      );
      for (const sid of targetIds) {
        if (submittedStudents.has(sid)) {
          completedStudentSlots++;
        } else if (st === 'late_window' || st === 'closed') {
          overdueStudentAssignments++;
        }
      }
    }
  }

  const pendingManualMarkingCount = classSubmissions.filter(
    (s) => s.status === 'needs_manual_marking'
  ).length;
  const gradedList = classSubmissions.filter(
    (s) => s.status === 'graded' || s.status === 'auto_graded' || s.status === 'needs_manual_marking'
  );
  const percentages = gradedList.map((s) => s.percentage);
  const averageScorePct =
    percentages.length > 0
      ? Math.round(percentages.reduce((sum, p) => sum + p, 0) / percentages.length)
      : 0;
  const medianScorePct = computeMedian(percentages);
  const passCount = percentages.filter((p) => p >= 50).length;
  const passRatePct =
    percentages.length > 0 ? Math.round((passCount / percentages.length) * 100) : 0;
  const completionRatePct =
    expectedStudentSlots > 0
      ? Math.round((completedStudentSlots / expectedStudentSlots) * 100)
      : 0;

  const scoreBands = {
    distinction: percentages.filter((p) => p >= 80).length,
    merit: percentages.filter((p) => p >= 65 && p < 80).length,
    pass: percentages.filter((p) => p >= 50 && p < 65).length,
    needsSupport: percentages.filter((p) => p < 50).length,
  };

  return {
    classId: cls!.id,
    className: cls!.name,
    subject: cls!.subject,
    activeStudentCount: activeEnrollments.length,
    assignmentCount: classAssignments.length,
    openAssignmentCount,
    scheduledAssignmentCount,
    closedAssignmentCount,
    totalSubmissions: classSubmissions.length,
    pendingManualMarkingCount,
    gradedCount: classSubmissions.filter((s) => s.status === 'graded' || s.status === 'auto_graded').length,
    averageScorePct,
    medianScorePct,
    passRatePct,
    completionRatePct,
    overdueStudentAssignments,
    scoreBands,
  };
}

export function compareTeacherClassesPerformance(
  state: TeacherWorkspaceState,
  teacherId: string
): ClassPerformanceComparisonRow[] {
  const ownedClasses = state.classes.filter((c) => canTeacherAccessClass(c, teacherId));

  return ownedClasses.map((cls) => {
    const metrics = computeClassAssessmentDashboard(state, teacherId, cls.id);
    const subs = state.submissions.filter((s) => s.classId === cls.id);
    const avgTimeSpentSeconds =
      subs.length > 0
        ? Math.round(subs.reduce((sum, s) => sum + (s.timeSpentSeconds || 0), 0) / subs.length)
        : 0;

    // Topic breakdown from assignment questions
    const topicStats = new Map<string, { earned: number; max: number }>();
    for (const sub of subs) {
      const asgn = state.assignments.find((a) => a.id === sub.assignmentId);
      const qMap = new Map((asgn?.quizSnapshot.questions || []).map((q) => [q.id, q]));
      for (const qm of sub.questionMarks) {
        const q = qMap.get(qm.questionId);
        const topic = q?.topic || asgn?.title || cls.subject;
        const curr = topicStats.get(topic) || { earned: 0, max: 0 };
        curr.earned += qm.awardedMarks;
        curr.max += qm.maxMarks;
        topicStats.set(topic, curr);
      }
    }

    const topicRanks = Array.from(topicStats.entries())
      .map(([topic, stat]) => ({
        topic,
        pct: stat.max > 0 ? Math.round((stat.earned / stat.max) * 100) : 0,
      }))
      .sort((a, b) => a.pct - b.pct);

    return {
      classId: cls.id,
      className: cls.name,
      subject: cls.subject,
      examBoard: cls.examBoard,
      activeStudents: metrics.activeStudentCount,
      submissionsCount: metrics.totalSubmissions,
      completionRatePct: metrics.completionRatePct,
      meanScorePct: metrics.averageScorePct,
      medianScorePct: metrics.medianScorePct,
      passRatePct: metrics.passRatePct,
      avgTimeSpentSeconds,
      weakestTopic: topicRanks[0]?.topic || null,
      strongestTopic: topicRanks[topicRanks.length - 1]?.topic || null,
    };
  });
}

// ============================================================================
// 9. Individual Student Reports (Strictly Scoped to Authorized Classes)
// ============================================================================

export function buildIndividualStudentReport(
  state: TeacherWorkspaceState,
  params: {
    actorId: string;
    actorRole: WorkspaceActorRole;
    studentId: string;
    classId?: string;
    nowInput?: Date | string | number;
  }
): IndividualStudentReport {
  const { actorId, actorRole, studentId, classId } = params;
  const nowInput = params.nowInput ?? Date.now();

  let authorizedClassIds: string[] = [];
  if (actorRole === 'teacher') {
    const check = canTeacherAccessStudentData(state, actorId, studentId, classId);
    if (!check.allowed || !check.authorizedClassIds) {
      throw new Error(check.reason || 'Unauthorized student report access.');
    }
    authorizedClassIds = check.authorizedClassIds;
  } else {
    if (actorId !== studentId) {
      throw new Error('Privacy boundary: students can only view their own report.');
    }
    authorizedClassIds = state.enrollments
      .filter((e) => e.studentId === studentId && e.status === 'active' && (!classId || e.classId === classId))
      .map((e) => e.classId);
    if (authorizedClassIds.length === 0) {
      throw new Error('No active enrollments found for this student.');
    }
  }

  const classIdSet = new Set(authorizedClassIds);
  const authorizedEnrollments = state.enrollments.filter(
    (e) => e.studentId === studentId && classIdSet.has(e.classId)
  );
  const firstEnrollment = authorizedEnrollments[0];

  const authorizedClasses = authorizedEnrollments
    .map((enr) => {
      const cls = state.classes.find((c) => c.id === enr.classId);
      if (!cls) return null;
      return {
        classId: cls.id,
        className: cls.name,
        subject: cls.subject,
        examBoard: cls.examBoard,
        status: enr.status,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const visibleAssignments = state.assignments.filter((a) => {
    if (!classIdSet.has(a.classId)) return false;
    if (a.statusOverride === 'draft' || a.statusOverride === 'cancelled') return false;
    if (a.targetScope === 'selected_students') {
      return (a.assignedStudentIds || []).includes(studentId);
    }
    return true;
  });

  const topicMap = new Map<string, { earned: number; max: number; attempts: number }>();
  const rows: IndividualStudentReport['assignments'] = [];
  const recentFeedback: IndividualStudentReport['recentFeedback'] = [];

  let completedCount = 0;
  let pendingMarkingCount = 0;
  let missingOrOverdueCount = 0;
  let totalStudySeconds = 0;
  const completedScores: number[] = [];

  for (const asgn of visibleAssignments) {
    const cls = state.classes.find((c) => c.id === asgn.classId);
    const matchingSubs = state.submissions
      .filter((s) => s.assignmentId === asgn.id && s.studentId === studentId)
      .sort((a, b) => b.attemptNumber - a.attemptNumber);

    const latestSub = matchingSubs[0];
    const scheduleState = computeAssignmentScheduleState(asgn, nowInput);

    if (!latestSub) {
      const isOverdue = scheduleState === 'late_window' || scheduleState === 'closed';
      if (isOverdue) missingOrOverdueCount++;
      rows.push({
        assignmentId: asgn.id,
        assignmentTitle: asgn.title,
        classId: asgn.classId,
        className: cls?.name || 'Class',
        subject: asgn.subject,
        dueAt: asgn.dueAt,
        status: 'not_started',
        attemptNumber: 0,
        scoreMarks: 0,
        maxMarks: asgn.quizSnapshot.questions.reduce((acc, q) => acc + (q.points || 1), 0),
        percentage: null,
        isLate: isOverdue,
      });
      continue;
    }

    const visibleSub = sanitizeSubmissionForViewer(state, latestSub, actorId, actorRole);
    completedCount++;
    totalStudySeconds += latestSub.timeSpentSeconds || 0;
    if (latestSub.status === 'needs_manual_marking') pendingMarkingCount++;

    const includeScore = actorRole === 'teacher' || latestSub.gradesReleased;
    if (includeScore) {
      completedScores.push(latestSub.percentage);
      const qMap = new Map(asgn.quizSnapshot.questions.map((q) => [q.id, q]));
      for (const qm of latestSub.questionMarks) {
        const topic = qMap.get(qm.questionId)?.topic || asgn.subject;
        const curr = topicMap.get(topic) || { earned: 0, max: 0, attempts: 0 };
        curr.earned += qm.awardedMarks;
        curr.max += qm.maxMarks;
        curr.attempts += 1;
        topicMap.set(topic, curr);
      }
    }

    if (visibleSub?.overallFeedback) {
      recentFeedback.push({
        assignmentTitle: asgn.title,
        subject: asgn.subject,
        feedback: visibleSub.overallFeedback,
        gradedAt: visibleSub.gradedAt,
      });
    }

    rows.push({
      assignmentId: asgn.id,
      assignmentTitle: asgn.title,
      classId: asgn.classId,
      className: cls?.name || 'Class',
      subject: asgn.subject,
      dueAt: asgn.dueAt,
      status: visibleSub?.status || latestSub.status,
      attemptNumber: latestSub.attemptNumber,
      scoreMarks: includeScore ? latestSub.finalTotalMarks : 0,
      maxMarks: latestSub.maxTotalMarks,
      percentage: includeScore ? latestSub.percentage : null,
      isLate: latestSub.isLate,
      teacherFeedback: visibleSub?.overallFeedback,
      submittedAt: latestSub.submittedAt,
      gradedAt: visibleSub?.gradedAt,
    });
  }

  const assignedCount = visibleAssignments.length;
  const completionRatePct =
    assignedCount > 0 ? Math.round((completedCount / assignedCount) * 100) : 0;
  const averageScorePct =
    completedScores.length > 0
      ? Math.round(completedScores.reduce((sum, s) => sum + s, 0) / completedScores.length)
      : 0;

  return {
    generatedAt: new Date().toISOString(),
    studentId,
    studentName: firstEnrollment?.studentName || 'Scholar',
    studentEmail: actorRole === 'teacher' ? firstEnrollment?.studentEmail : undefined,
    authorizedClasses,
    summary: {
      assignedCount,
      completedCount,
      pendingMarkingCount,
      missingOrOverdueCount,
      completionRatePct,
      averageScorePct,
      highestScorePct: completedScores.length > 0 ? Math.max(...completedScores) : 0,
      lowestScorePct: completedScores.length > 0 ? Math.min(...completedScores) : 0,
      totalStudyMinutes: Math.round(totalStudySeconds / 60),
    },
    topicMastery: Array.from(topicMap.entries())
      .map(([topic, stat]) => ({
        topic,
        attempts: stat.attempts,
        accuracyPct: stat.max > 0 ? Math.round((stat.earned / stat.max) * 100) : 0,
      }))
      .sort((a, b) => a.accuracyPct - b.accuracyPct),
    assignments: rows,
    recentFeedback: recentFeedback.slice(0, 12),
  };
}

// ============================================================================
// Downloadable Reports (CSV Formula-Safe + Escaped Printable HTML)
// ============================================================================

export function escapeCsvCell(raw: unknown): string {
  let str = String(raw ?? '');
  // Guard against spreadsheet CSV formula injection (=, +, -, @, tab, cr)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function escapeHtmlText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateClassReportCsv(
  state: TeacherWorkspaceState,
  teacherId: string,
  classId: string
): string {
  const cls = state.classes.find((c) => c.id === classId);
  if (!canTeacherAccessClass(cls, teacherId)) {
    throw new Error('Unauthorized: cannot export class report.');
  }

  const enrollments = state.enrollments.filter(
    (e) => e.classId === classId && e.status !== 'removed'
  );
  const assignments = state.assignments.filter((a) => a.classId === classId);
  const submissions = state.submissions.filter((s) => s.classId === classId);

  const header = [
    'Class Name',
    'Subject',
    'Student ID',
    'Student Name',
    'Enrollment Status',
    'Assignment Title',
    'Due Date',
    'Submission Status',
    'Late',
    'Score Marks',
    'Max Marks',
    'Percentage (%)',
    'Teacher Feedback',
  ];

  const rows: string[][] = [header];

  for (const enr of enrollments) {
    const targetedAssignments = assignments.filter(
      (a) => a.targetScope !== 'selected_students' || a.assignedStudentIds.includes(enr.studentId)
    );
    if (targetedAssignments.length === 0) {
      rows.push([
        cls!.name,
        cls!.subject,
        enr.studentId,
        enr.studentName,
        enr.status,
        'No assignments distributed',
        '',
        'not_started',
        'No',
        '0',
        '0',
        '0',
        '',
      ]);
      continue;
    }

    for (const asgn of targetedAssignments) {
      const sub = submissions
        .filter((s) => s.assignmentId === asgn.id && s.studentId === enr.studentId)
        .sort((a, b) => b.attemptNumber - a.attemptNumber)[0];

      rows.push([
        cls!.name,
        cls!.subject,
        enr.studentId,
        enr.studentName,
        enr.status,
        asgn.title,
        asgn.dueAt,
        sub ? sub.status : 'not_started',
        sub?.isLate ? 'Yes' : 'No',
        sub ? String(sub.finalTotalMarks) : '0',
        sub ? String(sub.maxTotalMarks) : String(asgn.quizSnapshot.questions.length),
        sub ? String(sub.percentage) : '0',
        sub?.overallFeedback || '',
      ]);
    }
  }

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

export function generateClassReportHtml(
  state: TeacherWorkspaceState,
  teacherId: string,
  classId: string
): string {
  const cls = state.classes.find((c) => c.id === classId);
  if (!canTeacherAccessClass(cls, teacherId)) {
    throw new Error('Unauthorized: cannot export class HTML report.');
  }
  const metrics = computeClassAssessmentDashboard(state, teacherId, classId);
  const enrollments = state.enrollments.filter(
    (e) => e.classId === classId && e.status === 'active'
  );
  const submissions = state.submissions.filter((s) => s.classId === classId);

  const studentRowsHtml = enrollments
    .map((enr) => {
      const studentSubs = submissions.filter((s) => s.studentId === enr.studentId);
      const avgPct =
        studentSubs.length > 0
          ? Math.round(studentSubs.reduce((sum, s) => sum + s.percentage, 0) / studentSubs.length)
          : 0;
      const latestNote = studentSubs.find((s) => s.overallFeedback)?.overallFeedback || '—';
      return `<tr>
        <td>${escapeHtmlText(enr.studentName)}</td>
        <td>${studentSubs.length}</td>
        <td>${avgPct}%</td>
        <td>${escapeHtmlText(latestNote)}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtmlText(cls!.name)} — Class Assessment Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
  .kpi-label { font-size: 11px; text-transform: uppercase; color: #64748b; }
  .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; font-size: 13px; }
  th { background: #f8fafc; font-weight: 600; }
</style>
</head>
<body>
  <h1>${escapeHtmlText(cls!.name)} (${escapeHtmlText(cls!.subject)})</h1>
  <div class="meta">Teacher: ${escapeHtmlText(cls!.teacherName)} · Board: ${escapeHtmlText(cls!.examBoard)} · Generated: ${escapeHtmlText(new Date().toISOString())}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Active Students</div><div class="kpi-val">${metrics.activeStudentCount}</div></div>
    <div class="kpi"><div class="kpi-label">Class Mean</div><div class="kpi-val">${metrics.averageScorePct}%</div></div>
    <div class="kpi"><div class="kpi-label">Completion Rate</div><div class="kpi-val">${metrics.completionRatePct}%</div></div>
    <div class="kpi"><div class="kpi-label">Pass Rate</div><div class="kpi-val">${metrics.passRatePct}%</div></div>
  </div>
  <h2>Student Mastery Summary</h2>
  <table>
    <thead><tr><th>Student</th><th>Submissions</th><th>Mean Score</th><th>Latest Teacher Feedback</th></tr></thead>
    <tbody>${studentRowsHtml || '<tr><td colspan="4">No active enrollments</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export function generateStudentReportHtml(report: IndividualStudentReport): string {
  const rowsHtml = report.assignments
    .map(
      (a) => `<tr>
        <td>${escapeHtmlText(a.assignmentTitle)}</td>
        <td>${escapeHtmlText(a.className)}</td>
        <td>${escapeHtmlText(a.status)}</td>
        <td>${a.percentage !== null ? `${a.percentage}% (${a.scoreMarks}/${a.maxMarks})` : 'Pending'}</td>
        <td>${escapeHtmlText(a.teacherFeedback || '—')}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtmlText(report.studentName)} — Individual Student Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
  .kpi-label { font-size: 11px; text-transform: uppercase; color: #64748b; }
  .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; font-size: 13px; }
  th { background: #f8fafc; font-weight: 600; }
</style>
</head>
<body>
  <h1>Individual Student Report: ${escapeHtmlText(report.studentName)}</h1>
  <div class="meta">Classes: ${escapeHtmlText(report.authorizedClasses.map((c) => c.className).join(', '))} · Generated: ${escapeHtmlText(report.generatedAt)}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Assignments Completed</div><div class="kpi-val">${report.summary.completedCount}/${report.summary.assignedCount}</div></div>
    <div class="kpi"><div class="kpi-label">Average Score</div><div class="kpi-val">${report.summary.averageScorePct}%</div></div>
    <div class="kpi"><div class="kpi-label">Completion Rate</div><div class="kpi-val">${report.summary.completionRatePct}%</div></div>
    <div class="kpi"><div class="kpi-label">Overdue / Missing</div><div class="kpi-val">${report.summary.missingOrOverdueCount}</div></div>
  </div>
  <h2>Assessment History & Teacher Feedback</h2>
  <table>
    <thead><tr><th>Assessment</th><th>Class</th><th>Status</th><th>Score</th><th>Feedback</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="5">No assignments recorded</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

// ============================================================================
// 11. Question Moderation (Integrated with Phase 15 Quality Intelligence)
// ============================================================================

export function submitQuestionForModeration(
  state: TeacherWorkspaceState,
  params: {
    classId?: string;
    libraryId?: string;
    subject: string;
    topic: string;
    submittedById: string;
    submittedByName: string;
    sourceType: ModerationQueueItem['sourceType'];
    question: QualityVerificationQuestionInput;
  }
): { state: TeacherWorkspaceState; item: ModerationQueueItem } {
  const now = new Date().toISOString();
  const audit = assessQuestionQuality(params.question, [], {
    targetDifficulty: params.question.difficulty,
  });

  const item: ModerationQueueItem = {
    id: createWorkspaceId('mod'),
    classId: params.classId,
    libraryId: params.libraryId,
    subject: params.subject.trim() || 'General',
    topic: params.topic.trim() || 'Core Concepts',
    submittedById: params.submittedById,
    submittedByName: params.submittedByName.trim() || 'Contributor',
    sourceType: params.sourceType,
    question: params.question,
    status: 'pending',
    qualityScore: audit.overallScore,
    qualityGrade: audit.qualityGrade,
    qualitySummary:
      audit.findings[0]?.title || `Quality Score ${audit.overallScore}/100 (${audit.qualityGrade})`,
    history: [
      {
        id: createWorkspaceId('modh'),
        action: 'submitted',
        actorId: params.submittedById,
        actorName: params.submittedByName.trim() || 'Contributor',
        note: `Submitted for moderation (${audit.overallScore}/100 quality audit).`,
        timestamp: now,
        qualityScoreSnapshot: audit.overallScore,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  return {
    item,
    state: {
      ...state,
      moderationQueue: [item, ...state.moderationQueue],
      updatedAt: now,
    },
  };
}

export function reviewModerationItem(
  state: TeacherWorkspaceState,
  params: {
    itemId: string;
    moderatorId: string;
    moderatorName: string;
    decision: Exclude<ModerationStatus, 'pending'>;
    note: string;
    editedQuestion?: Partial<QualityVerificationQuestionInput>;
  }
): { state: TeacherWorkspaceState; item: ModerationQueueItem } {
  const existing = state.moderationQueue.find((m) => m.id === params.itemId);
  if (!existing) throw new Error('Moderation item not found.');

  if (existing.classId) {
    const cls = state.classes.find((c) => c.id === existing.classId);
    if (cls && !canTeacherAccessClass(cls, params.moderatorId)) {
      throw new Error('Unauthorized: only an owning class teacher can moderate this item.');
    }
  }

  const now = new Date().toISOString();
  const nextQuestion: QualityVerificationQuestionInput = params.editedQuestion
    ? {
        ...existing.question,
        ...params.editedQuestion,
      }
    : existing.question;

  const audit = assessQuestionQuality(nextQuestion, [], {
    targetDifficulty: nextQuestion.difficulty,
  });

  const updated: ModerationQueueItem = {
    ...existing,
    question: nextQuestion,
    status: params.decision,
    qualityScore: audit.overallScore,
    qualityGrade: audit.qualityGrade,
    moderatorNote: params.note.trim().slice(0, 1000),
    history: [
      {
        id: createWorkspaceId('modh'),
        action: params.decision,
        actorId: params.moderatorId,
        actorName: params.moderatorName.trim() || 'Teacher Moderator',
        note: params.note.trim() || `Marked as ${params.decision}.`,
        timestamp: now,
        qualityScoreSnapshot: audit.overallScore,
      },
      ...existing.history,
    ],
    updatedAt: now,
  };

  return {
    item: updated,
    state: {
      ...state,
      moderationQueue: state.moderationQueue.map((m) => (m.id === updated.id ? updated : m)),
      updatedAt: now,
    },
  };
}

// ============================================================================
// 12. Teacher Question Libraries
// ============================================================================

export function createTeacherLibrary(
  state: TeacherWorkspaceState,
  params: {
    ownerId: string;
    ownerName: string;
    name: string;
    subject: string;
    examBoard?: ExamBoard;
    description?: string;
    visibility?: TeacherQuestionLibrary['visibility'];
    sharedClassIds?: string[];
  }
): { state: TeacherWorkspaceState; library: TeacherQuestionLibrary } {
  if (!params.name.trim()) throw new Error('Library name is required.');
  const now = new Date().toISOString();
  const library: TeacherQuestionLibrary = {
    id: createWorkspaceId('lib'),
    ownerId: params.ownerId,
    ownerName: params.ownerName.trim() || 'Teacher',
    name: params.name.trim().slice(0, 120),
    subject: params.subject.trim() || 'General',
    examBoard: params.examBoard || 'National_Standard',
    description: (params.description || '').trim().slice(0, 500),
    visibility: params.visibility || 'private',
    sharedClassIds: params.sharedClassIds || [],
    items: [],
    createdAt: now,
    updatedAt: now,
  };

  return {
    library,
    state: {
      ...state,
      libraries: [library, ...state.libraries],
      updatedAt: now,
    },
  };
}

export function addQuestionToTeacherLibrary(
  state: TeacherWorkspaceState,
  params: {
    teacherId: string;
    libraryId: string;
    question: Question;
    subject?: string;
    topic?: string;
    difficulty?: DifficultyType;
    approvedForExam?: boolean;
  }
): { state: TeacherWorkspaceState; item: TeacherLibraryQuestionItem } {
  const lib = state.libraries.find((l) => l.id === params.libraryId);
  if (!lib) throw new Error('Question library not found.');
  if (lib.ownerId !== params.teacherId) {
    throw new Error('Unauthorized: only the library owner can add questions.');
  }

  const audit = assessQuestionQuality(
    {
      id: String(params.question.id),
      question: params.question.question,
      questionType: params.question.type,
      options: params.question.options || undefined,
      correctAnswer: params.question.correct_answer,
      explanation: params.question.explanation,
      difficulty: params.difficulty || params.question.difficulty,
      subject: params.subject || params.question.subject || lib.subject,
      topic: params.topic || params.question.topic,
    },
    [],
    { targetBoard: lib.examBoard, targetDifficulty: params.difficulty || params.question.difficulty }
  );

  const now = new Date().toISOString();
  const item: TeacherLibraryQuestionItem = {
    id: createWorkspaceId('lqi'),
    question: params.question,
    subject: params.subject || params.question.subject || lib.subject,
    topic: params.topic || params.question.topic || 'Core Topic',
    difficulty: params.difficulty || params.question.difficulty || 'Intermediate',
    approvedForExam: params.approvedForExam ?? audit.overallScore >= 70,
    usageCount: 0,
    lastQualityScore: audit.overallScore,
    addedAt: now,
  };

  return {
    item,
    state: {
      ...state,
      libraries: state.libraries.map((l) =>
        l.id === lib.id ? { ...l, items: [item, ...l.items], updatedAt: now } : l
      ),
      updatedAt: now,
    },
  };
}

export function buildQuizFromLibraryItems(params: {
  title: string;
  subject: string;
  libraryItems: TeacherLibraryQuestionItem[];
  teacherName: string;
}): QuizResponse {
  return {
    app_name: 'Quiz Me!',
    persona: 'Teacher',
    quiz_title: params.title.trim() || `${params.subject} Classroom Assessment`,
    summary: `Curated by ${params.teacherName} from Teacher Question Library (${params.libraryItems.length} questions).`,
    subject: params.subject,
    questions: params.libraryItems.map((item, idx) => ({
      ...item.question,
      id: idx + 1,
    })),
  };
}
