import {
  addQuestionToTeacherLibrary,
  buildIndividualStudentReport,
  buildQuizFromLibraryItems,
  canStudentAccessAssignment,
  canTeacherAccessClass,
  canTeacherAccessStudentData,
  compareTeacherClassesPerformance,
  computeAssignmentScheduleState,
  computeClassAssessmentDashboard,
  createEmptyTeacherWorkspaceState,
  createScheduledAssessment,
  createTeacherClass,
  createTeacherLibrary,
  enrollStudentInClass,
  escapeCsvCell,
  escapeHtmlText,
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
} from '../utils/teacherWorkspaceEngine';
import type { QuizResponse } from '../types/quiz';

function createSampleQuiz(): QuizResponse {
  return {
    app_name: 'Quiz Me!',
    persona: 'Teacher',
    quiz_title: 'Kinematics & Forces Checkpoint',
    summary: 'Mixed objective and structured assessment.',
    subject: 'Physics',
    questions: [
      {
        id: 1,
        type: 'multiple_choice',
        authoring_format: 'multiple_choice',
        question: 'What is the SI unit of force?',
        options: ['Newton', 'Joule', 'Watt', 'Pascal'],
        correct_answer: 'Newton',
        explanation: 'Force is measured in Newtons (kg·m/s^2).',
        topic: 'Dynamics',
        points: 2,
        gamified_feedback: { success_quote: 'Great!', hint: 'Think of Isaac.' },
      },
      {
        id: 2,
        type: 'fill_in_blank',
        authoring_format: 'mathematical',
        question: 'Express 1/2 as a decimal.',
        correct_answer: '0.5',
        explanation: '1 divided by 2 equals 0.5.',
        topic: 'Numeracy',
        points: 2,
        gamified_feedback: { success_quote: 'Spot on!', hint: 'Half of 1.' },
      },
      {
        id: 3,
        type: 'multiple_choice',
        authoring_format: 'multi_select',
        question: 'Select all scalar quantities.',
        options: ['Mass', 'Temperature', 'Velocity', 'Acceleration'],
        correct_answer: 'Mass; Temperature',
        correct_answers: ['Mass', 'Temperature'],
        explanation: 'Mass and temperature have magnitude only.',
        topic: 'Vectors & Scalars',
        points: 2,
        gamified_feedback: { success_quote: 'Nice!', hint: 'No direction needed.' },
      },
      {
        id: 4,
        type: 'open_explanation',
        authoring_format: 'long_answer',
        question: 'Explain why seatbelts reduce injury during sudden braking.',
        correct_answer: 'Increases stopping time, reducing impulse force F = dp/dt.',
        explanation: 'By extending deceleration duration Δt for a fixed momentum change, average net force decreases.',
        topic: 'Momentum',
        points: 4,
        rubric: ['Mentions momentum/inertia', 'Links longer collision time to lower force'],
        gamified_feedback: { success_quote: 'Clear physics!', hint: 'Think impulse = F * dt.' },
      },
    ],
  };
}

export function runPhase16TeacherWorkspaceTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, label: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] Phase 16: ${label}`);
    }
  };

  console.log('\n--- Running Phase 16 Advanced Teacher Workspace Tests ---');

  // 1. Multi-class management & teacher authorization
  let ws = createEmptyTeacherWorkspaceState();
  const c1 = createTeacherClass(ws, {
    name: 'Grade 11 Physics A',
    subject: 'Physics',
    examBoard: 'WAEC',
    teacherId: 'teacher_1',
    teacherName: 'Dr. Newton',
    maxStudents: 30,
  });
  ws = c1.state;

  const c2 = createTeacherClass(ws, {
    name: 'Grade 12 Chemistry Honors',
    subject: 'Chemistry',
    examBoard: 'Cambridge_IGCSE',
    teacherId: 'teacher_1',
    teacherName: 'Dr. Newton',
    maxStudents: 25,
  });
  ws = c2.state;

  const cOther = createTeacherClass(ws, {
    name: 'Private Biology Cohort',
    subject: 'Biology',
    examBoard: 'SAT',
    teacherId: 'teacher_2',
    teacherName: 'Prof. Darwin',
  });
  ws = cOther.state;

  assert(c1.createdClass.code.startsWith('QM-PHY-'), 'Generates subject-prefixed invite code');
  assert(
    listAuthorizedClasses(ws, 'teacher_1', 'teacher').length === 2,
    'Teacher 1 only sees her 2 managed classes across subjects'
  );
  assert(
    !canTeacherAccessClass(cOther.createdClass, 'teacher_1'),
    'Teacher 1 cannot access Teacher 2 class'
  );

  let unauthorizedUpdateBlocked = false;
  try {
    updateTeacherClass(ws, 'teacher_1', cOther.createdClass.id, { name: 'Hijacked' });
  } catch {
    unauthorizedUpdateBlocked = true;
  }
  assert(unauthorizedUpdateBlocked, 'Blocks cross-teacher class modification');

  // 2. Student enrollment (direct add + invite code + roster isolation)
  const e1 = enrollStudentInClass(ws, {
    classId: c1.createdClass.id,
    studentId: 'stu_ada',
    studentName: 'Ada Lovelace',
    studentEmail: 'ada@school.edu',
    enrolledVia: 'teacher_added',
    actorTeacherId: 'teacher_1',
  });
  ws = e1.state;

  const e2 = joinClassByInviteCode(ws, {
    inviteCode: c1.createdClass.code,
    studentId: 'stu_alan',
    studentName: 'Alan Turing',
    studentEmail: 'alan@school.edu',
  });
  ws = e2.state;

  const eChem = enrollStudentInClass(ws, {
    classId: c2.createdClass.id,
    studentId: 'stu_ada',
    studentName: 'Ada Lovelace',
    enrolledVia: 'teacher_added',
    actorTeacherId: 'teacher_1',
  });
  ws = eChem.state;

  const eOther = enrollStudentInClass(ws, {
    classId: cOther.createdClass.id,
    studentId: 'stu_grace',
    studentName: 'Grace Hopper',
    enrolledVia: 'teacher_added',
    actorTeacherId: 'teacher_2',
  });
  ws = eOther.state;

  assert(
    listAuthorizedEnrollmentsForClass(ws, c1.createdClass.id, 'teacher_1', 'teacher').length === 2,
    'Teacher sees both enrolled students in Physics class'
  );
  assert(
    listAuthorizedEnrollmentsForClass(ws, c1.createdClass.id, 'stu_ada', 'student').length === 1 &&
      listAuthorizedEnrollmentsForClass(ws, c1.createdClass.id, 'stu_ada', 'student')[0].studentId === 'stu_ada',
    'Student Ada only sees her own enrollment record (peer roster PII isolated)'
  );
  assert(
    !canTeacherAccessStudentData(ws, 'teacher_1', 'stu_grace').allowed,
    'Teacher 1 strictly blocked from accessing Grace (enrolled only under Teacher 2)'
  );
  assert(
    canTeacherAccessStudentData(ws, 'teacher_1', 'stu_ada').allowed,
    'Teacher 1 allowed to access Ada across authorized classes'
  );

  // 3. Assignment distribution (Selected Students Only) & Scheduling windows
  const quiz = createSampleQuiz();
  const futureOpen = new Date(Date.now() + 3600_000).toISOString();
  const futureDue = new Date(Date.now() + 7200_000).toISOString();
  const scheduledAsgn = createScheduledAssessment(ws, {
    classId: c1.createdClass.id,
    teacherId: 'teacher_1',
    title: 'Targeted Extension Task (Ada Only)',
    quizSnapshot: quiz,
    targetScope: 'selected_students',
    assignedStudentIds: ['stu_ada'],
    openAt: futureOpen,
    dueAt: futureDue,
  });
  ws = scheduledAsgn.state;

  assert(
    computeAssignmentScheduleState(scheduledAsgn.assignment) === 'scheduled',
    'Assignment before openAt resolves to scheduled state'
  );
  assert(
    !canStudentAccessAssignment(ws, scheduledAsgn.assignment, 'stu_ada').allowed,
    'Student cannot start scheduled assignment prior to openAt'
  );
  assert(
    listAuthorizedAssignmentsForClass(ws, c1.createdClass.id, 'stu_alan', 'student').length === 0,
    'Alan cannot see assignment targeted exclusively to Ada'
  );
  assert(
    listAuthorizedAssignmentsForClass(ws, c1.createdClass.id, 'stu_ada', 'student').length === 1,
    'Ada sees targeted assignment distributed to selected students'
  );

  // Open assignment for Ada + Alan
  const openDue = new Date(Date.now() + 86400_000).toISOString();
  const openAsgn = createScheduledAssessment(ws, {
    classId: c1.createdClass.id,
    teacherId: 'teacher_1',
    title: 'Kinematics Full Checkpoint',
    quizSnapshot: quiz,
    targetScope: 'entire_class',
    openAt: new Date(Date.now() - 3600_000).toISOString(),
    dueAt: openDue,
    latePolicy: 'allow_with_penalty',
    latePenaltyPercent: 10,
    attemptLimit: 1,
    autoReleaseGrades: false,
  });
  ws = openAsgn.state;

  // 4. Student submission + Automatic Marking (including math equivalence 1/2 == 0.5 & multi-select)
  const adaSub = submitStudentAssessment(ws, {
    assignmentId: openAsgn.assignment.id,
    studentId: 'stu_ada',
    studentName: 'Ada Lovelace',
    answers: [
      { questionId: 1, userAnswer: 'Newton' },
      { questionId: 2, userAnswer: '1/2' }, // Math equivalence to '0.5'
      { questionId: 3, userAnswer: 'Temperature; Mass' }, // Reordered multi-select
      { questionId: 4, userAnswer: 'Seatbelts extend collision duration to lower net force.' },
    ],
    timeSpentSeconds: 320,
  });
  ws = adaSub.state;

  assert(
    adaSub.submission.autoGradedMarks === 6,
    'Auto-grading awards full 6/6 objective marks (MCQ + math equivalence 1/2==0.5 + reordered multi-select)'
  );
  assert(
    adaSub.submission.status === 'needs_manual_marking',
    'Submission containing open_explanation flags needs_manual_marking'
  );
  assert(
    sanitizeSubmissionForViewer(ws, adaSub.submission, 'stu_alan', 'student') === null,
    'Privacy guard blocks peer student Alan from viewing Ada submission'
  );
  assert(
    sanitizeSubmissionForViewer(ws, adaSub.submission, 'teacher_2', 'teacher') === null,
    'Privacy guard blocks unauthorized Teacher 2 from viewing Ada submission'
  );
  const adaHiddenView = sanitizeSubmissionForViewer(ws, adaSub.submission, 'stu_ada', 'student');
  assert(
    adaHiddenView !== null && adaHiddenView.questionMarks.every((q) => q.awardedMarks === 0),
    'Unpublished grades are withheld from student until teacher releases'
  );

  // 5. Attempt limit enforcement & late submission penalty
  let secondAttemptBlocked = false;
  try {
    submitStudentAssessment(ws, {
      assignmentId: openAsgn.assignment.id,
      studentId: 'stu_ada',
      studentName: 'Ada Lovelace',
      answers: [],
    });
  } catch {
    secondAttemptBlocked = true;
  }
  assert(secondAttemptBlocked, 'Enforces assignment attemptLimit = 1');

  const lateSub = submitStudentAssessment(ws, {
    assignmentId: openAsgn.assignment.id,
    studentId: 'stu_alan',
    studentName: 'Alan Turing',
    submittedAt: new Date(Date.now() + 2 * 86400_000).toISOString(), // past dueAt
    answers: [
      { questionId: 1, userAnswer: 'Newton' },
      { questionId: 2, userAnswer: '0.5' },
      { questionId: 3, userAnswer: 'Mass; Temperature' },
      { questionId: 4, userAnswer: 'Slows down gently.' },
    ],
    timeSpentSeconds: 410,
  });
  ws = lateSub.state;
  assert(lateSub.submission.isLate && lateSub.submission.latePenaltyAppliedPercent === 10, 'Flags late submission and applies 10% late penalty');

  // 6. Manual Marking Workspace + Bounds Validation + Teacher Feedback
  let invalidMarksBlocked = false;
  try {
    gradeSubmissionManually(ws, {
      teacherId: 'teacher_1',
      teacherName: 'Dr. Newton',
      submissionId: adaSub.submission.id,
      questionUpdates: [{ questionId: 4, awardedMarks: 99 }],
    });
  } catch {
    invalidMarksBlocked = true;
  }
  assert(invalidMarksBlocked, 'Rejects out-of-range manual marks exceeding maxMarks');

  const adaGraded = gradeSubmissionManually(ws, {
    teacherId: 'teacher_1',
    teacherName: 'Dr. Newton',
    submissionId: adaSub.submission.id,
    questionUpdates: [
      {
        questionId: 4,
        awardedMarks: 3.5,
        teacherComment: 'Strong impulse reasoning; explicitly write F = Δp/Δt.',
      },
    ],
    overallFeedback: 'Excellent analytical grasp across Kinematics.',
    releaseGrades: true,
  });
  ws = adaGraded.state;

  assert(
    adaGraded.submission.status === 'graded' &&
      adaGraded.submission.finalTotalMarks === 9.5 &&
      adaGraded.submission.percentage === 95,
    'Manual marking merges partial marks (6 auto + 3.5 manual = 9.5/10 = 95%)'
  );
  assert(
    sanitizeSubmissionForViewer(ws, adaGraded.submission, 'stu_ada', 'student')?.overallFeedback ===
      'Excellent analytical grasp across Kinematics.',
    'Released teacher feedback is visible to target student Ada'
  );

  // 7. Class Dashboard, Cross-Class Comparison & Individual Student Reports + Safe Exports
  const dash = computeClassAssessmentDashboard(ws, 'teacher_1', c1.createdClass.id);
  assert(
    dash.activeStudentCount === 2 && dash.pendingManualMarkingCount === 1 && dash.gradedCount === 1,
    'Class dashboard accurately aggregates roster, manual queue, and graded submissions'
  );

  const comparison = compareTeacherClassesPerformance(ws, 'teacher_1');
  assert(comparison.length === 2, 'Cross-class comparison compares both Teacher 1 classes only');

  const adaReport = buildIndividualStudentReport(ws, {
    actorId: 'teacher_1',
    actorRole: 'teacher',
    studentId: 'stu_ada',
  });
  assert(
    adaReport.summary.averageScorePct === 95 && adaReport.recentFeedback.length === 1,
    'Individual student report aggregates mastery and feedback across authorized classes'
  );

  assert(
    escapeCsvCell('=CMD("calc")') === `"'=CMD(""calc"")"`,
    'CSV export neutralizes formula injection prefixes'
  );
  assert(
    escapeHtmlText('<script>alert(1)</script>') === '&lt;script&gt;alert(1)&lt;/script&gt;',
    'HTML export escapes embedded script tags'
  );

  const csvOut = generateClassReportCsv(ws, 'teacher_1', c1.createdClass.id);
  const htmlClassOut = generateClassReportHtml(ws, 'teacher_1', c1.createdClass.id);
  const htmlStudentOut = generateStudentReportHtml(adaReport);
  assert(
    csvOut.includes('Ada Lovelace') &&
      htmlClassOut.includes('Grade 11 Physics A') &&
      htmlStudentOut.includes('Excellent analytical grasp'),
    'Generates downloadable CSV and HTML reports for class and student'
  );

  // 8. Question Moderation + Teacher Question Libraries + Quiz Assembly
  const modSub = submitQuestionForModeration(ws, {
    classId: c1.createdClass.id,
    subject: 'Physics',
    topic: 'Optics',
    submittedById: 'stu_ada',
    submittedByName: 'Ada Lovelace',
    sourceType: 'student_submission',
    question: {
      id: '901',
      question: 'Which phenomenon explains bending of light when entering glass from air?',
      questionType: 'multiple_choice',
      options: ['Refraction', 'Diffraction', 'Polarization', 'Dispersion'],
      correctAnswer: 'Refraction',
      explanation: 'Refraction occurs because light speed changes across media of different refractive indices.',
      difficulty: 'Intermediate',
    },
  });
  ws = modSub.state;
  assert(
    modSub.item.status === 'pending' && typeof modSub.item.qualityScore === 'number',
    'Moderation queue pre-scores questions with Phase 15 quality engine'
  );

  const modRev = reviewModerationItem(ws, {
    itemId: modSub.item.id,
    moderatorId: 'teacher_1',
    moderatorName: 'Dr. Newton',
    decision: 'approved',
    note: 'Clear stem and strong distractors.',
  });
  ws = modRev.state;
  assert(
    modRev.item.status === 'approved' && modRev.item.history.length === 2,
    'Moderation review records decision and preserves audit history'
  );

  const libCreate = createTeacherLibrary(ws, {
    ownerId: 'teacher_1',
    ownerName: 'Dr. Newton',
    name: 'WAEC Physics Core Bank',
    subject: 'Physics',
    examBoard: 'WAEC',
  });
  ws = libCreate.state;

  const libAdd = addQuestionToTeacherLibrary(ws, {
    teacherId: 'teacher_1',
    libraryId: libCreate.library.id,
    question: quiz.questions[0],
  });
  ws = libAdd.state;

  const assembledQuiz = buildQuizFromLibraryItems({
    title: 'Midterm Assembly',
    subject: 'Physics',
    libraryItems: ws.libraries[0].items,
    teacherName: 'Dr. Newton',
  });
  assert(assembledQuiz.questions.length === 1 && assembledQuiz.persona === 'Teacher', 'Assembles QuizResponse directly from Teacher Question Library');

  // 9. Enrollment suspension / removal removes student access cleanly
  ws = updateEnrollmentStatus(ws, 'teacher_1', c1.createdClass.id, 'stu_alan', 'removed');
  assert(
    !canStudentAccessAssignment(ws, openAsgn.assignment, 'stu_alan').allowed,
    'Removed student immediately loses assignment access'
  );

  console.log(`Phase 16 Results: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
