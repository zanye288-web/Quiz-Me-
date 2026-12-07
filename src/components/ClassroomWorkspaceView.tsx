import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  GraduationCap,
  KeyRound,
  Play,
  Users,
} from 'lucide-react';
import type { PersonaType, QuizResponse } from '../types/quiz';
import type {
  ActiveClassroomAssignmentContext,
  EnrollmentStatus,
  ModerationStatus,
  ScheduledAssessment,
  TeacherWorkspaceState,
  WorkspaceActorRole,
} from '../types/teacherWorkspace';
import type { ExamBoard } from '../types/examinerIntelligence';
import { soundFx } from '../utils/audio';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { SUPABASE_CONFIG_CHANGED_EVENT } from '../lib/supabase';
import {
  ClassroomPresenceBar,
  CollaborativeCursorsOverlay,
} from './CollaborativeCursorsOverlay';
import {
  applyCursorBroadcast,
  DEFAULT_CURSOR_STALE_MS,
  normalizePointerToPercent,
  pickParticipantColor,
  pruneStaleCursors,
  removeCursorByParticipant,
  subscribeClassroomPresence,
  type ClassroomPresenceHandle,
  type ClassroomPresenceUser,
  type RealtimeConnectionStatus,
  type RemoteCursorPosition,
} from '../services/classroomPresenceService';
import {
  addQuestionToTeacherLibrary,
  buildIndividualStudentReport,
  compareTeacherClassesPerformance,
  computeAssignmentScheduleState,
  computeClassAssessmentDashboard,
  createScheduledAssessment,
  createTeacherClass,
  createTeacherLibrary,
  enrollStudentInClass,
  generateStudentReportHtml,
  gradeSubmissionManually,
  joinClassByInviteCode,
  listAuthorizedAssignmentsForClass,
  listAuthorizedClasses,
  listAuthorizedEnrollmentsForClass,
  loadTeacherWorkspaceStateLocally,
  reviewModerationItem,
  sanitizeSubmissionForViewer,
  saveTeacherWorkspaceStateLocally,
  submitQuestionForModeration,
  updateEnrollmentStatus,
  updateTeacherClass,
} from '../utils/teacherWorkspaceEngine';
import {
  joinClassByCodeFirestore,
  loadTeacherWorkspaceFromFirestore,
  syncAssessmentSubmissionToFirestore,
  syncClassEnrollmentToFirestore,
  syncModerationItemToFirestore,
  syncScheduledAssessmentToFirestore,
  syncTeacherClassToFirestore,
  syncTeacherLibraryToFirestore,
} from '../services/firestore';
import { ClassManagementAndRosterTab } from './classroom/ClassManagementAndRosterTab';
import { AssignmentsAndScheduleTab } from './classroom/AssignmentsAndScheduleTab';
import { MarkingAndReportsTab } from './classroom/MarkingAndReportsTab';
import { ModerationAndLibrariesTab } from './classroom/ModerationAndLibrariesTab';

export interface ClassroomWorkspaceViewProps {
  activeQuiz?: QuizResponse | null;
  savedQuizzes?: QuizResponse[];
  defaultRole?: PersonaType;
  onStartClassroomAssignment?: (
    quiz: QuizResponse,
    context: ActiveClassroomAssignmentContext
  ) => void;
  onLaunchAssignmentQuiz?: (quizTitle: string, subject: string) => void;
  onOpenQuizCreator?: () => void;
  onOpenQuestionBank?: () => void;
  onOpenQualityAudit?: () => void;
  onOpenSupabaseSetup?: () => void;
  onOpenSchoolWorkspace?: () => void;
}

type TeacherWorkspaceTabId = 'roster' | 'assignments' | 'marking' | 'moderation';

export const ClassroomWorkspaceView: React.FC<ClassroomWorkspaceViewProps> = ({
  activeQuiz = null,
  savedQuizzes = [],
  defaultRole = 'Teacher',
  onStartClassroomAssignment,
  onLaunchAssignmentQuiz,
  onOpenQuizCreator,
  onOpenQuestionBank,
  onOpenQualityAudit,
  onOpenSupabaseSetup,
  onOpenSchoolWorkspace,
}) => {
  const { user, userProfile } = useAuth();
  const { reducedMotion } = useTheme();
  const osReducedMotion = useReducedMotion();
  const disableMotion = Boolean(osReducedMotion || reducedMotion);

  const actorId = user?.uid || 'local_teacher';
  const actorName = userProfile?.displayName || user?.displayName || 'Educator';

  const [role, setRole] = useState<WorkspaceActorRole>(
    defaultRole === 'Student' ? 'student' : 'teacher'
  );
  const [teacherTab, setTeacherTab] = useState<TeacherWorkspaceTabId>('roster');

  const [workspaceState, setWorkspaceState] = useState<TeacherWorkspaceState>(() =>
    loadTeacherWorkspaceStateLocally(user?.uid)
  );
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [notice, setNotice] = useState<{ msg: string; tone: 'info' | 'error' } | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');

  // Supabase Collaborative Realtime Presence & Cursor State
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const presenceHandleRef = useRef<ClassroomPresenceHandle | null>(null);
  const tabInstanceIdRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  );
  const [connectionStatus, setConnectionStatus] = useState<RealtimeConnectionStatus>('offline');
  const [peers, setPeers] = useState<ClassroomPresenceUser[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<Record<string, RemoteCursorPosition>>({});
  const [showCursors, setShowCursors] = useState<boolean>(true);
  const [supabaseConfigTick, setSupabaseConfigTick] = useState<number>(0);

  const showToast = useCallback((msg: string, tone: 'info' | 'error' = 'info') => {
    setNotice({ msg, tone });
    setTimeout(() => {
      setNotice((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  }, []);

  // Load workspace state on user change and hydrate Firestore when authenticated
  useEffect(() => {
    const local = loadTeacherWorkspaceStateLocally(user?.uid);
    setWorkspaceState(local);

    if (user?.uid) {
      void loadTeacherWorkspaceFromFirestore(user.uid)
        .then((remote) => {
          if (!remote) return;
          setWorkspaceState((prev) => {
            const mergeById = <T extends { id: string }>(a: T[], b?: T[]): T[] => {
              if (!b || b.length === 0) return a;
              const map = new Map<string, T>();
              a.forEach((item) => map.set(item.id, item));
              b.forEach((item) => map.set(item.id, item));
              return Array.from(map.values());
            };
            const merged: TeacherWorkspaceState = {
              ...prev,
              classes: mergeById(prev.classes, remote.classes),
              enrollments: mergeById(prev.enrollments, remote.enrollments),
              assignments: mergeById(prev.assignments, remote.assignments),
              submissions: mergeById(prev.submissions, remote.submissions),
              moderationQueue: mergeById(prev.moderationQueue, remote.moderationQueue),
              libraries: mergeById(prev.libraries, remote.libraries),
              updatedAt: new Date().toISOString(),
            };
            saveTeacherWorkspaceStateLocally(merged, user.uid);
            return merged;
          });
        })
        .catch(() => {});
    }
  }, [user?.uid]);

  const commitWorkspace = useCallback(
    (next: TeacherWorkspaceState) => {
      setWorkspaceState(next);
      saveTeacherWorkspaceStateLocally(next, user?.uid);
    },
    [user?.uid]
  );

  const authorizedClasses = useMemo(
    () => listAuthorizedClasses(workspaceState, actorId, role),
    [workspaceState, actorId, role]
  );

  const activeClass = useMemo(
    () =>
      authorizedClasses.find((c) => c.id === selectedClassId) || authorizedClasses[0] || null,
    [authorizedClasses, selectedClassId]
  );

  useEffect(() => {
    if (activeClass && activeClass.id !== selectedClassId) {
      setSelectedClassId(activeClass.id);
    }
  }, [activeClass, selectedClassId]);

  const authorizedEnrollments = useMemo(() => {
    if (!activeClass) return [];
    return listAuthorizedEnrollmentsForClass(workspaceState, activeClass.id, actorId, role);
  }, [workspaceState, activeClass, actorId, role]);

  const authorizedAssignments = useMemo(() => {
    if (!activeClass) return [];
    return listAuthorizedAssignmentsForClass(workspaceState, activeClass.id, actorId, role);
  }, [workspaceState, activeClass, actorId, role]);

  const authorizedSubmissions = useMemo(() => {
    return workspaceState.submissions
      .map((s) => sanitizeSubmissionForViewer(workspaceState, s, actorId, role))
      .filter((s): s is NonNullable<typeof s> => s !== null);
  }, [workspaceState, actorId, role]);

  const activeDashboardMetrics = useMemo(() => {
    if (role !== 'teacher' || !activeClass) return null;
    try {
      return computeClassAssessmentDashboard(workspaceState, actorId, activeClass.id);
    } catch {
      return null;
    }
  }, [workspaceState, role, activeClass, actorId]);

  const classComparison = useMemo(() => {
    if (role !== 'teacher') return [];
    return compareTeacherClassesPerformance(workspaceState, actorId);
  }, [workspaceState, role, actorId]);

  const studentSelfReport = useMemo(() => {
    if (role !== 'student') return null;
    try {
      return buildIndividualStudentReport(workspaceState, {
        actorId,
        actorRole: 'student',
        studentId: actorId,
      });
    } catch {
      return null;
    }
  }, [workspaceState, role, actorId]);

  // Supabase Collaborative Presence Effects
  const activeRoomKey = activeClass?.code || 'LOBBY';

  const selfUser = useMemo<ClassroomPresenceUser>(() => {
    const uid = user?.uid || 'guest';
    const participantId = `${uid}_${tabInstanceIdRef.current}`;
    return {
      participantId,
      uid,
      displayName: actorName,
      role,
      color: pickParticipantColor(participantId),
      joinedAt: new Date().toISOString(),
      activeTarget: activeRoomKey,
    };
  }, [user?.uid, actorName, role, activeRoomKey]);

  const selfUserRef = useRef<ClassroomPresenceUser>(selfUser);
  selfUserRef.current = selfUser;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleConfigChange = () => setSupabaseConfigTick((t) => t + 1);
    window.addEventListener(SUPABASE_CONFIG_CHANGED_EVENT, handleConfigChange);
    return () => {
      window.removeEventListener(SUPABASE_CONFIG_CHANGED_EVENT, handleConfigChange);
    };
  }, []);

  useEffect(() => {
    setRemoteCursors({});
    setPeers([]);
    const currentSelf = selfUserRef.current;
    const handle = subscribeClassroomPresence({
      roomCodeOrId: activeRoomKey,
      selfUser: currentSelf,
      onStatusChange: (status) => setConnectionStatus(status),
      onPeersChange: (nextPeers) => setPeers(nextPeers),
      onCursorMove: (payload) => {
        setRemoteCursors((prev) =>
          applyCursorBroadcast(prev, payload, currentSelf.participantId, Date.now())
        );
      },
      onCursorLeave: (participantId) => {
        setRemoteCursors((prev) => removeCursorByParticipant(prev, participantId));
      },
    });
    presenceHandleRef.current = handle;
    return () => {
      handle.disconnect();
      if (presenceHandleRef.current === handle) {
        presenceHandleRef.current = null;
      }
    };
  }, [activeRoomKey, supabaseConfigTick, user?.uid]);

  useEffect(() => {
    presenceHandleRef.current?.updatePresenceMeta({
      role: selfUser.role,
      displayName: selfUser.displayName,
      activeTarget: activeRoomKey,
    });
  }, [selfUser.role, selfUser.displayName, activeRoomKey]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemoteCursors((prev) => {
        if (Object.keys(prev).length === 0) return prev;
        return pruneStaleCursors(prev, Date.now(), DEFAULT_CURSOR_STALE_MS);
      });
    }, 3000);
    return () => window.clearInterval(timer);
  }, []);

  const broadcastPointerEvent = useCallback(
    (clientX: number, clientY: number, isPressed = false) => {
      const container = workspaceRef.current;
      const handle = presenceHandleRef.current;
      if (!container || !handle) return;
      const coords = normalizePointerToPercent(
        clientX,
        clientY,
        container.getBoundingClientRect()
      );
      if (coords) handle.sendCursorMove(coords.xPct, coords.yPct, isPressed);
    },
    []
  );

  // Handlers
  const handleCreateClass = (input: {
    name: string;
    subject: string;
    examBoard: ExamBoard;
    academicLevel: string;
    description: string;
    maxStudents: number;
  }) => {
    try {
      const res = createTeacherClass(workspaceState, {
        ...input,
        teacherId: actorId,
        teacherName: actorName,
      });
      commitWorkspace(res.state);
      setSelectedClassId(res.createdClass.id);
      if (user?.uid) void syncTeacherClassToFirestore(res.createdClass);
      soundFx.playComplete();
      showToast(`Created class "${res.createdClass.name}" (Code: ${res.createdClass.code}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create class.', 'error');
    }
  };

  const handleToggleArchiveClass = (classId: string, archived: boolean) => {
    try {
      const next = updateTeacherClass(workspaceState, actorId, classId, { archived });
      commitWorkspace(next);
      const updated = next.classes.find((c) => c.id === classId);
      if (updated && user?.uid) void syncTeacherClassToFirestore(updated);
      showToast(archived ? 'Class archived.' : 'Class restored.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleEnrollStudent = (input: {
    classId: string;
    studentId: string;
    studentName: string;
    studentEmail?: string;
    enrolledVia: 'teacher_added' | 'csv_import';
  }) => {
    try {
      const res = enrollStudentInClass(workspaceState, {
        ...input,
        actorTeacherId: actorId,
      });
      commitWorkspace(res.state);
      if (user?.uid) void syncClassEnrollmentToFirestore(res.enrollment);
      soundFx.playCorrect();
      showToast(`Enrolled ${res.enrollment.studentName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Enrollment failed.', 'error');
    }
  };

  const handleBulkImportStudents = (classId: string, rawLines: string): number => {
    const lines = rawLines
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let currentState = workspaceState;
    let added = 0;
    for (const line of lines) {
      const parts = line.split(',').map((p) => p.trim());
      const studentName = parts[0];
      if (!studentName) continue;
      const studentId =
        parts[1] ||
        `stu_${studentName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Math.random().toString(36).slice(2, 6)}`;
      const studentEmail = parts[2] || undefined;
      try {
        const res = enrollStudentInClass(currentState, {
          classId,
          studentId,
          studentName,
          studentEmail,
          enrolledVia: 'csv_import',
          actorTeacherId: actorId,
        });
        currentState = res.state;
        added++;
        if (user?.uid) void syncClassEnrollmentToFirestore(res.enrollment);
      } catch {
        // skip individual invalid line
      }
    }
    if (added > 0) {
      commitWorkspace(currentState);
      showToast(`Imported ${added} student(s) to roster.`);
    } else {
      showToast('No valid student rows found in CSV text.', 'error');
    }
    return added;
  };

  const handleUpdateEnrollmentStatus = (
    classId: string,
    studentId: string,
    status: EnrollmentStatus
  ) => {
    try {
      const next = updateEnrollmentStatus(workspaceState, actorId, classId, studentId, status);
      commitWorkspace(next);
      const updated = next.enrollments.find(
        (e) => e.classId === classId && e.studentId === studentId
      );
      if (updated && user?.uid) void syncClassEnrollmentToFirestore(updated);
      showToast(`Updated student enrollment to "${status}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleCreateAssignment = (input: Parameters<typeof createScheduledAssessment>[1] extends infer _ ? any : never) => {
    try {
      const res = createScheduledAssessment(workspaceState, {
        ...input,
        teacherId: actorId,
      });
      commitWorkspace(res.state);
      if (user?.uid) void syncScheduledAssessmentToFirestore(res.assignment);
      soundFx.playComplete();
      showToast(`Scheduled assignment "${res.assignment.title}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment creation failed.', 'error');
    }
  };

  const handleLaunchAssignmentForQuiz = (assignment: ScheduledAssessment) => {
    if (onStartClassroomAssignment && activeClass) {
      const existingAttempts = workspaceState.submissions.filter(
        (s) => s.assignmentId === assignment.id && s.studentId === actorId
      ).length;
      onStartClassroomAssignment(assignment.quizSnapshot, {
        assignmentId: assignment.id,
        classId: activeClass.id,
        className: activeClass.name,
        assignmentTitle: assignment.title,
        subject: assignment.subject,
        studentId: actorId,
        studentName: actorName,
        attemptNumber: existingAttempts + 1,
        persona: role === 'student' ? 'Student' : 'Teacher',
      });
      return;
    }
    onLaunchAssignmentQuiz?.(assignment.title, assignment.subject);
  };

  const handleGradeSubmission = (params: {
    submissionId: string;
    questionUpdates: Array<{ questionId: number; awardedMarks: number; teacherComment?: string }>;
    overallFeedback: string;
    releaseGrades: boolean;
  }) => {
    try {
      const res = gradeSubmissionManually(workspaceState, {
        teacherId: actorId,
        teacherName: actorName,
        ...params,
      });
      commitWorkspace(res.state);
      if (user?.uid) void syncAssessmentSubmissionToFirestore(res.submission);
      soundFx.playCorrect();
      showToast(`Saved marks & feedback for ${res.submission.studentName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grading failed.', 'error');
    }
  };

  const handleSubmitForModeration = (params: {
    classId?: string;
    subject: string;
    topic: string;
    questionText: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    difficulty: 'Beginner' | 'Easy' | 'Intermediate' | 'Advanced' | 'Expert' | 'Master';
  }) => {
    const res = submitQuestionForModeration(workspaceState, {
      classId: params.classId,
      subject: params.subject,
      topic: params.topic,
      submittedById: actorId,
      submittedByName: actorName,
      sourceType: role === 'student' ? 'student_submission' : 'teacher_draft',
      question: {
        id: String(Date.now()),
        question: params.questionText,
        questionType: 'multiple_choice',
        options: params.options,
        correctAnswer: params.correctAnswer,
        explanation: params.explanation,
        difficulty: params.difficulty,
        subject: params.subject,
        topic: params.topic,
      },
    });
    commitWorkspace(res.state);
    if (user?.uid && res.item.classId) void syncModerationItemToFirestore(res.item);
    showToast(`Submitted question for moderation (${res.item.qualityScore}/100 audit).`);
  };

  const handleReviewModeration = (params: {
    itemId: string;
    decision: Exclude<ModerationStatus, 'pending'>;
    note: string;
  }) => {
    try {
      const res = reviewModerationItem(workspaceState, {
        ...params,
        moderatorId: actorId,
        moderatorName: actorName,
      });
      commitWorkspace(res.state);
      if (user?.uid && res.item.classId) void syncModerationItemToFirestore(res.item);
      showToast(`Question marked as "${params.decision}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Moderation failed.', 'error');
    }
  };

  const handleCreateLibrary = (params: {
    name: string;
    subject: string;
    examBoard: ExamBoard;
    description: string;
    visibility: 'private' | 'department' | 'class_shared';
  }) => {
    try {
      const res = createTeacherLibrary(workspaceState, {
        ownerId: actorId,
        ownerName: actorName,
        ...params,
      });
      commitWorkspace(res.state);
      if (user?.uid) void syncTeacherLibraryToFirestore(res.library);
      showToast(`Created question library "${res.library.name}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Library creation failed.', 'error');
    }
  };

  const handleAddQuestionsToLibrary = (
    libraryId: string,
    questions: QuizResponse['questions'],
    subject: string
  ) => {
    let curr = workspaceState;
    let count = 0;
    for (const q of questions.slice(0, 30)) {
      try {
        const res = addQuestionToTeacherLibrary(curr, {
          teacherId: actorId,
          libraryId,
          question: q,
          subject,
        });
        curr = res.state;
        count++;
      } catch {
        // skip
      }
    }
    if (count > 0) {
      commitWorkspace(curr);
      const updatedLib = curr.libraries.find((l) => l.id === libraryId);
      if (updatedLib && user?.uid) void syncTeacherLibraryToFirestore(updatedLib);
      showToast(`Added ${count} question(s) to Teacher Library.`);
    }
  };

  const handleStudentJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    try {
      const localFound = workspaceState.classes.find((c) => c.code.toUpperCase() === code);
      if (localFound) {
        const joined = joinClassByInviteCode(workspaceState, {
          inviteCode: code,
          studentId: actorId,
          studentName: actorName,
          studentEmail: user?.email || undefined,
        });
        commitWorkspace(joined.state);
        setSelectedClassId(joined.joinedClass.id);
        if (user?.uid) void syncClassEnrollmentToFirestore(joined.enrollment);
        soundFx.playComplete();
        showToast(`Enrolled in ${joined.joinedClass.name}!`);
        setJoinCodeInput('');
        return;
      }

      if (user?.uid) {
        const remoteJoin = await joinClassByCodeFirestore({
          inviteCode: code,
          studentName: actorName,
          studentEmail: user.email || undefined,
        });
        if (remoteJoin) {
          showToast(`Joined ${remoteJoin.classInfo.name} in cloud classroom!`);
          setJoinCodeInput('');
          return;
        }
      }
      showToast(`No active class found for code "${code}".`, 'error');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to join class.', 'error');
    }
  };

  const handleDownloadOwnReport = () => {
    if (!studentSelfReport) return;
    const html = generateStudentReportHtml(studentSelfReport);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${studentSelfReport.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_progress.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const remoteCursorList = Object.values(remoteCursors);

  return (
    <div
      ref={workspaceRef}
      onPointerMove={(e) => broadcastPointerEvent(e.clientX, e.clientY, (e.buttons & 1) === 1)}
      onPointerDown={(e) => broadcastPointerEvent(e.clientX, e.clientY, true)}
      onPointerLeave={() => presenceHandleRef.current?.sendCursorLeave()}
      className="relative max-w-7xl mx-auto py-2 space-y-6 pb-14"
    >
      <CollaborativeCursorsOverlay
        cursors={remoteCursorList}
        visible={showCursors && connectionStatus === 'connected'}
        disableMotion={disableMotion}
      />

      {/* Top Header & Workspace Role Switcher */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Teacher & Classroom Workspace
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Role-isolated classroom cohorts, targeted assignments, auto & manual rubric marking, moderation, and downloadable student reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenSchoolWorkspace && (
            <button
              type="button"
              onClick={onOpenSchoolWorkspace}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap"
            >
              <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>School &amp; District</span>
            </button>
          )}
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setRole('teacher')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                role === 'teacher'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Teacher Workspace
            </button>
            <button
              type="button"
              onClick={() => setRole('student')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap ${
                role === 'student'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Student Portal
            </button>
          </div>
        </div>
      </div>

      {/* Live Realtime Collaboration Presence Bar */}
      <ClassroomPresenceBar
        connectionStatus={connectionStatus}
        roomLabel={activeRoomKey}
        selfUser={selfUser}
        peers={peers}
        activeCursorsCount={remoteCursorList.length}
        showCursors={showCursors}
        onToggleCursors={() => setShowCursors((v) => !v)}
        onRetryConnection={() => setSupabaseConfigTick((t) => t + 1)}
        onOpenSupabaseSetup={onOpenSupabaseSetup}
      />

      {notice && (
        <div
          role="status"
          className={`border rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between ${
            notice.tone === 'error'
              ? 'border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
              : 'border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <span>{notice.msg}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {role === 'teacher' ? (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            {(
              [
                { id: 'roster', label: 'Classes & Roster' },
                { id: 'assignments', label: 'Assignments & Scheduling' },
                { id: 'marking', label: 'Dashboard, Marking & Reports' },
                { id: 'moderation', label: 'Moderation & Question Libraries' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTeacherTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  teacherTab === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {teacherTab === 'roster' && (
            <ClassManagementAndRosterTab
              classes={authorizedClasses}
              selectedClassId={activeClass?.id || ''}
              onSelectClass={setSelectedClassId}
              enrollments={authorizedEnrollments}
              onCreateClass={handleCreateClass}
              onToggleArchiveClass={handleToggleArchiveClass}
              onEnrollStudent={handleEnrollStudent}
              onBulkImportStudents={handleBulkImportStudents}
              onUpdateEnrollmentStatus={handleUpdateEnrollmentStatus}
              onNotice={showToast}
            />
          )}

          {teacherTab === 'assignments' && (
            <AssignmentsAndScheduleTab
              activeClass={activeClass}
              enrollments={authorizedEnrollments}
              assignments={authorizedAssignments}
              submissions={authorizedSubmissions}
              savedQuizzes={savedQuizzes}
              activeQuiz={activeQuiz}
              libraries={workspaceState.libraries}
              onCreateAssignment={handleCreateAssignment}
              onSimulateStudentLaunch={handleLaunchAssignmentForQuiz}
              onOpenQuizCreator={onOpenQuizCreator}
              onNotice={showToast}
            />
          )}

          {teacherTab === 'marking' && (
            <MarkingAndReportsTab
              workspaceState={workspaceState}
              teacherId={actorId}
              activeClass={activeClass}
              dashboardMetrics={activeDashboardMetrics}
              classComparison={classComparison}
              enrollments={authorizedEnrollments}
              submissions={authorizedSubmissions}
              onGradeSubmission={handleGradeSubmission}
              onNotice={showToast}
            />
          )}

          {teacherTab === 'moderation' && (
            <ModerationAndLibrariesTab
              activeClass={activeClass}
              moderationQueue={workspaceState.moderationQueue}
              libraries={workspaceState.libraries}
              savedQuizzes={savedQuizzes}
              activeQuiz={activeQuiz}
              onSubmitForModeration={handleSubmitForModeration}
              onReviewModerationItem={handleReviewModeration}
              onCreateLibrary={handleCreateLibrary}
              onAddQuestionsToLibrary={handleAddQuestionsToLibrary}
              onScheduleQuizFromLibrary={(quiz) => {
                if (!activeClass) {
                  showToast('Create or select a class first to schedule an assignment.', 'error');
                  return;
                }
                handleCreateAssignment({
                  classId: activeClass.id,
                  title: quiz.quiz_title,
                  subject: quiz.subject || activeClass.subject,
                  instructions: 'Complete all questions.',
                  quizSnapshot: quiz,
                  targetScope: 'entire_class',
                  assignedStudentIds: [],
                  dueAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
                  latePolicy: 'allow_with_flag',
                  latePenaltyPercent: 10,
                  attemptLimit: 1,
                  autoReleaseGrades: true,
                });
                setTeacherTab('assignments');
              }}
              onOpenQuestionBank={onOpenQuestionBank}
              onOpenQualityAudit={onOpenQualityAudit}
            />
          )}
        </>
      ) : (
        /* Student Portal (Strictly Scoped to Enrolled Classes & Own Submissions/Feedback) */
        <div className="space-y-6">
          <form
            onSubmit={handleStudentJoinByCode}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Join Classroom with Invite Code
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Enter your teacher&apos;s invite code to access assigned assessments and private feedback.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="e.g., QM-PHY-XXXXXX"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono uppercase"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                Join Class
              </button>
            </div>
          </form>

          {authorizedClasses.length === 0 ? (
            <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              You are not currently enrolled in any classroom. Join with a class invite code above or ask your teacher to enroll you.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <select
                      value={activeClass?.id || ''}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      aria-label="Select enrolled class"
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
                    >
                      {authorizedClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.subject}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-slate-500">
                      Instructor: {activeClass?.teacherName}
                    </span>
                  </div>
                  {studentSelfReport && (
                    <button
                      type="button"
                      onClick={handleDownloadOwnReport}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download My Report
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {authorizedAssignments.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No published assignments available for you in {activeClass?.name} yet.
                    </p>
                  ) : (
                    authorizedAssignments.map((asgn) => {
                      const scheduleState = computeAssignmentScheduleState(asgn);
                      const mySub = authorizedSubmissions.find((s) => s.assignmentId === asgn.id);
                      const canStart = scheduleState === 'open' || scheduleState === 'late_window';

                      return (
                        <div
                          key={asgn.id}
                          className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {asgn.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {asgn.subject} · {asgn.quizSnapshot.questions.length} Qs · Due{' '}
                              {asgn.dueAt.slice(0, 16).replace('T', ' ')} · Status:{' '}
                              <span className="capitalize font-medium">{scheduleState.replace('_', ' ')}</span>
                            </div>
                            {mySub?.overallFeedback && (
                              <p className="text-xs text-indigo-700 dark:text-indigo-300 mt-2">
                                Teacher Feedback: &ldquo;{mySub.overallFeedback}&rdquo;
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            {mySub ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-4 h-4" />
                                {mySub.gradesReleased
                                  ? `${mySub.percentage}% (${mySub.finalTotalMarks}/${mySub.maxTotalMarks})`
                                  : 'Submitted · Pending Release'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!canStart}
                                onClick={() => handleLaunchAssignmentForQuiz(asgn)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                              >
                                <Play className="w-3.5 h-3.5" />
                                {canStart ? 'Start Assessment' : scheduleState === 'scheduled' ? 'Not Open Yet' : 'Closed'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
