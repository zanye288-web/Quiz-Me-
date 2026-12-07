import type { DifficultyType, PersonaType, Question, QuizResponse } from './quiz';
import type { ExamBoard } from './examinerIntelligence';
import type { QualityVerificationQuestionInput } from './questionQuality';

export type WorkspaceActorRole = 'teacher' | 'student';

export type EnrollmentStatus = 'active' | 'invited' | 'suspended' | 'removed';

export type AssignmentTargetScope = 'entire_class' | 'selected_students';

export type LateSubmissionPolicy = 'allow_with_flag' | 'allow_with_penalty' | 'reject';

export type AssignmentScheduleState = 'draft' | 'scheduled' | 'open' | 'late_window' | 'closed' | 'cancelled';

export type AssessmentSubmissionStatus =
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'auto_graded'
  | 'needs_manual_marking'
  | 'graded'
  | 'late';

export type ModerationStatus = 'pending' | 'approved' | 'revision_requested' | 'rejected';

export interface TeacherClass {
  id: string;
  name: string;
  subject: string;
  examBoard: ExamBoard;
  academicLevel: string;
  description?: string;
  code: string;
  teacherId: string;
  teacherName: string;
  coTeacherIds: string[];
  archived: boolean;
  maxStudents: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClassEnrollment {
  id: string;
  classId: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  status: EnrollmentStatus;
  enrolledVia: 'invite_code' | 'teacher_added' | 'csv_import';
  enrolledAt: string;
  updatedAt: string;
}

export interface ScheduledAssessment {
  id: string;
  classId: string;
  teacherId: string;
  title: string;
  subject: string;
  instructions: string;
  quizId?: string;
  quizTitle: string;
  quizSnapshot: QuizResponse;
  targetScope: AssignmentTargetScope;
  assignedStudentIds: string[];
  openAt?: string;
  dueAt: string;
  closeAt?: string;
  latePolicy: LateSubmissionPolicy;
  latePenaltyPercent: number;
  timeLimitMinutes?: number;
  attemptLimit: number;
  autoReleaseGrades: boolean;
  manualReviewRequired: boolean;
  statusOverride?: 'draft' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface QuestionMarkRecord {
  questionId: number;
  questionStem: string;
  questionType: string;
  studentAnswer: string;
  correctAnswer: string;
  maxMarks: number;
  autoAwardedMarks: number;
  awardedMarks: number;
  markingMode: 'auto' | 'manual_override' | 'pending_manual';
  isCorrect: boolean;
  teacherComment?: string;
  rubricCriterion?: string;
}

export interface AssessmentSubmission {
  id: string;
  assignmentId: string;
  classId: string;
  studentId: string;
  studentName: string;
  attemptNumber: number;
  status: AssessmentSubmissionStatus;
  startedAt?: string;
  submittedAt: string;
  isLate: boolean;
  latePenaltyAppliedPercent: number;
  rawTotalMarks: number;
  maxTotalMarks: number;
  finalTotalMarks: number;
  percentage: number;
  autoGradedMarks: number;
  manualGradedMarks: number;
  questionMarks: QuestionMarkRecord[];
  overallFeedback?: string;
  gradedByTeacherId?: string;
  gradedByTeacherName?: string;
  gradedAt?: string;
  gradesReleased: boolean;
  timeSpentSeconds: number;
  updatedAt: string;
}

export interface ModerationAuditEntry {
  id: string;
  action: ModerationStatus | 'submitted' | 'edited';
  actorId: string;
  actorName: string;
  note: string;
  timestamp: string;
  qualityScoreSnapshot?: number;
}

export interface ModerationQueueItem {
  id: string;
  classId?: string;
  libraryId?: string;
  subject: string;
  topic: string;
  submittedById: string;
  submittedByName: string;
  sourceType: 'student_submission' | 'teacher_draft' | 'ai_generated' | 'question_bank';
  question: QualityVerificationQuestionInput;
  status: ModerationStatus;
  qualityScore?: number;
  qualityGrade?: 'A' | 'B' | 'C' | 'D' | 'F';
  qualitySummary?: string;
  moderatorNote?: string;
  assignedModeratorId?: string;
  history: ModerationAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface TeacherLibraryQuestionItem {
  id: string;
  question: Question;
  subject: string;
  topic: string;
  difficulty: DifficultyType;
  approvedForExam: boolean;
  usageCount: number;
  lastQualityScore?: number;
  addedAt: string;
}

export interface TeacherQuestionLibrary {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  subject: string;
  examBoard: ExamBoard;
  description: string;
  visibility: 'private' | 'department' | 'class_shared';
  sharedClassIds: string[];
  items: TeacherLibraryQuestionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface TeacherWorkspaceState {
  version: number;
  classes: TeacherClass[];
  enrollments: ClassEnrollment[];
  assignments: ScheduledAssessment[];
  submissions: AssessmentSubmission[];
  moderationQueue: ModerationQueueItem[];
  libraries: TeacherQuestionLibrary[];
  updatedAt: string;
}

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
  authorizedClassIds?: string[];
}

export interface ClassDashboardMetrics {
  classId: string;
  className: string;
  subject: string;
  activeStudentCount: number;
  assignmentCount: number;
  openAssignmentCount: number;
  scheduledAssignmentCount: number;
  closedAssignmentCount: number;
  totalSubmissions: number;
  pendingManualMarkingCount: number;
  gradedCount: number;
  averageScorePct: number;
  medianScorePct: number;
  passRatePct: number;
  completionRatePct: number;
  overdueStudentAssignments: number;
  scoreBands: {
    distinction: number; // >= 80
    merit: number; // 65 - 79
    pass: number; // 50 - 64
    needsSupport: number; // < 50
  };
}

export interface ClassPerformanceComparisonRow {
  classId: string;
  className: string;
  subject: string;
  examBoard: ExamBoard;
  activeStudents: number;
  submissionsCount: number;
  completionRatePct: number;
  meanScorePct: number;
  medianScorePct: number;
  passRatePct: number;
  avgTimeSpentSeconds: number;
  weakestTopic: string | null;
  strongestTopic: string | null;
}

export interface StudentAssignmentPerformanceRow {
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  className: string;
  subject: string;
  dueAt: string;
  status: AssessmentSubmissionStatus;
  attemptNumber: number;
  scoreMarks: number;
  maxMarks: number;
  percentage: number | null;
  isLate: boolean;
  teacherFeedback?: string;
  submittedAt?: string;
  gradedAt?: string;
}

export interface IndividualStudentReport {
  generatedAt: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  authorizedClasses: Array<{
    classId: string;
    className: string;
    subject: string;
    examBoard: ExamBoard;
    status: EnrollmentStatus;
  }>;
  summary: {
    assignedCount: number;
    completedCount: number;
    pendingMarkingCount: number;
    missingOrOverdueCount: number;
    completionRatePct: number;
    averageScorePct: number;
    highestScorePct: number;
    lowestScorePct: number;
    totalStudyMinutes: number;
  };
  topicMastery: Array<{
    topic: string;
    attempts: number;
    accuracyPct: number;
  }>;
  assignments: StudentAssignmentPerformanceRow[];
  recentFeedback: Array<{
    assignmentTitle: string;
    subject: string;
    feedback: string;
    gradedAt?: string;
  }>;
}

export interface ActiveClassroomAssignmentContext {
  assignmentId: string;
  classId: string;
  className: string;
  assignmentTitle: string;
  subject: string;
  studentId: string;
  studentName: string;
  attemptNumber: number;
  persona: PersonaType;
}
