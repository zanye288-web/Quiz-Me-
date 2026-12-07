import React, { useMemo, useState } from 'react';
import { CalendarClock, Play, PlusCircle, Send } from 'lucide-react';
import type { QuizResponse } from '../../types/quiz';
import type {
  AssessmentSubmission,
  AssignmentTargetScope,
  ClassEnrollment,
  LateSubmissionPolicy,
  ScheduledAssessment,
  TeacherClass,
  TeacherQuestionLibrary,
} from '../../types/teacherWorkspace';
import {
  buildQuizFromLibraryItems,
  computeAssignmentScheduleState,
} from '../../utils/teacherWorkspaceEngine';

interface AssignmentsAndScheduleTabProps {
  activeClass: TeacherClass | null;
  enrollments: ClassEnrollment[];
  assignments: ScheduledAssessment[];
  submissions: AssessmentSubmission[];
  savedQuizzes: QuizResponse[];
  activeQuiz: QuizResponse | null;
  libraries: TeacherQuestionLibrary[];
  onCreateAssignment: (input: {
    classId: string;
    title: string;
    subject: string;
    instructions: string;
    quizId?: string;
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
    statusOverride?: 'draft';
  }) => void;
  onSimulateStudentLaunch?: (assignment: ScheduledAssessment) => void;
  onOpenQuizCreator?: () => void;
  onNotice: (msg: string, tone?: 'info' | 'error') => void;
}

export const AssignmentsAndScheduleTab: React.FC<AssignmentsAndScheduleTabProps> = ({
  activeClass,
  enrollments,
  assignments,
  submissions,
  savedQuizzes,
  activeQuiz,
  libraries,
  onCreateAssignment,
  onSimulateStudentLaunch,
  onOpenQuizCreator,
  onNotice,
}) => {
  const activeRoster = useMemo(
    () => enrollments.filter((e) => e.classId === activeClass?.id && e.status === 'active'),
    [enrollments, activeClass?.id]
  );

  const classAssignments = useMemo(
    () => assignments.filter((a) => a.classId === activeClass?.id),
    [assignments, activeClass?.id]
  );

  const quizChoices = useMemo(() => {
    const list: Array<{ id: string; label: string; quiz: QuizResponse }> = [];
    if (activeQuiz && activeQuiz.questions.length > 0) {
      list.push({
        id: 'active_quiz',
        label: `Active Quiz: ${activeQuiz.quiz_title} (${activeQuiz.questions.length} Qs)`,
        quiz: activeQuiz,
      });
    }
    savedQuizzes.forEach((q, idx) => {
      if (q.questions?.length) {
        list.push({
          id: `saved_${idx}_${q.quiz_title}`,
          label: `Saved: ${q.quiz_title} (${q.questions.length} Qs)`,
          quiz: q,
        });
      }
    });
    libraries.forEach((lib) => {
      if (lib.items.length > 0) {
        list.push({
          id: `lib_${lib.id}`,
          label: `Library: ${lib.name} (${lib.items.length} Qs)`,
          quiz: buildQuizFromLibraryItems({
            title: `${lib.name} Assessment`,
            subject: lib.subject,
            libraryItems: lib.items,
            teacherName: lib.ownerName,
          }),
        });
      }
    });
    return list;
  }, [activeQuiz, savedQuizzes, libraries]);

  const [showBuilder, setShowBuilder] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [targetScope, setTargetScope] = useState<AssignmentTargetScope>('entire_class');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  const defaultDueIso = useMemo(() => {
    const d = new Date(Date.now() + 7 * 86400_000);
    return d.toISOString().slice(0, 16);
  }, []);

  const [openAt, setOpenAt] = useState('');
  const [dueAt, setDueAt] = useState(defaultDueIso);
  const [closeAt, setCloseAt] = useState('');
  const [latePolicy, setLatePolicy] = useState<LateSubmissionPolicy>('allow_with_flag');
  const [latePenaltyPercent, setLatePenaltyPercent] = useState(10);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(20);
  const [attemptLimit, setAttemptLimit] = useState<number>(1);
  const [autoReleaseGrades, setAutoReleaseGrades] = useState<boolean>(true);
  const [saveAsDraft, setSaveAsDraft] = useState<boolean>(false);

  const toggleStudentTarget = (sid: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
    );
  };

  const handlePublishAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;

    const chosen = quizChoices.find((c) => c.id === selectedSourceId) || quizChoices[0];
    if (!chosen) {
      onNotice(
        'No quiz available yet. Generate or author a quiz first, or add questions to a Teacher Library.',
        'error'
      );
      return;
    }

    if (targetScope === 'selected_students' && selectedStudentIds.length === 0) {
      onNotice('Select at least one student for targeted distribution.', 'error');
      return;
    }

    onCreateAssignment({
      classId: activeClass.id,
      title: title.trim() || chosen.quiz.quiz_title,
      subject: activeClass.subject,
      instructions,
      quizId: chosen.id,
      quizSnapshot: chosen.quiz,
      targetScope,
      assignedStudentIds: targetScope === 'selected_students' ? selectedStudentIds : [],
      openAt: openAt ? new Date(openAt).toISOString() : undefined,
      dueAt: dueAt ? new Date(dueAt).toISOString() : new Date(Date.now() + 7 * 86400_000).toISOString(),
      closeAt: closeAt ? new Date(closeAt).toISOString() : undefined,
      latePolicy,
      latePenaltyPercent,
      timeLimitMinutes,
      attemptLimit,
      autoReleaseGrades,
      statusOverride: saveAsDraft ? 'draft' : undefined,
    });

    setTitle('');
    setInstructions('');
    setSelectedStudentIds([]);
    setShowBuilder(false);
  };

  if (!activeClass) {
    return (
      <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Select or create a class in the Roster tab to schedule and distribute assignments.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Assignment Distribution & Scheduling
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Distribute to the entire cohort or selected students with timed windows and late policies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenQuizCreator && (
            <button
              type="button"
              onClick={onOpenQuizCreator}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Open Quiz Creator
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowBuilder((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Schedule Assignment
          </button>
        </div>
      </div>

      {showBuilder && (
        <form
          onSubmit={handlePublishAssignment}
          className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Quiz Source (Library / Saved / Active)
              </label>
              <select
                value={selectedSourceId || quizChoices[0]?.id || ''}
                onChange={(e) => setSelectedSourceId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {quizChoices.length === 0 ? (
                  <option value="">No quizzes available — create or load a quiz first</option>
                ) : (
                  quizChoices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Assignment Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Defaults to selected quiz title"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Student Instructions
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Show working clearly for open-response questions. Formula sheet allowed."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-lg p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Recipient Scope
              </span>
              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={targetScope === 'entire_class'}
                    onChange={() => setTargetScope('entire_class')}
                  />
                  <span>Entire Class ({activeRoster.length})</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={targetScope === 'selected_students'}
                    onChange={() => setTargetScope('selected_students')}
                  />
                  <span>Selected Students Only</span>
                </label>
              </div>
            </div>

            {targetScope === 'selected_students' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                {activeRoster.length === 0 ? (
                  <p className="text-xs text-slate-500 col-span-full">
                    Enroll students first to target specific learners.
                  </p>
                ) : (
                  activeRoster.map((enr) => (
                    <label
                      key={enr.studentId}
                      className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(enr.studentId)}
                        onChange={() => toggleStudentTarget(enr.studentId)}
                      />
                      <span className="truncate">{enr.studentName}</span>
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Scheduled Open (Optional)
              </label>
              <input
                type="datetime-local"
                value={openAt}
                onChange={(e) => setOpenAt(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Due Date
              </label>
              <input
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                required
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Hard Close (Optional)
              </label>
              <input
                type="datetime-local"
                value={closeAt}
                onChange={(e) => setCloseAt(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Late Submission Policy
              </label>
              <select
                value={latePolicy}
                onChange={(e) => setLatePolicy(e.target.value as LateSubmissionPolicy)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="allow_with_flag">Allow late (flagged)</option>
                <option value="allow_with_penalty">Allow late with penalty</option>
                <option value="reject">Reject after due date</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Time Limit (mins)
              </label>
              <input
                type="number"
                min={0}
                max={360}
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(Number(e.target.value) || 0)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Attempt Limit
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={attemptLimit}
                onChange={(e) => setAttemptLimit(Number(e.target.value) || 1)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums text-slate-900 dark:text-slate-100"
              />
            </div>
            {latePolicy === 'allow_with_penalty' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Late Penalty (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={latePenaltyPercent}
                  onChange={(e) => setLatePenaltyPercent(Number(e.target.value) || 0)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
            )}
            <div className="space-y-1.5 pt-3">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoReleaseGrades}
                  onChange={(e) => setAutoReleaseGrades(e.target.checked)}
                />
                <span>Auto-release objective marks</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsDraft}
                  onChange={(e) => setSaveAsDraft(e.target.checked)}
                />
                <span>Save as unpublished draft</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="px-3 py-2 text-xs text-slate-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={quizChoices.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              {saveAsDraft ? 'Save Draft' : 'Distribute Assignment'}
            </button>
          </div>
        </form>
      )}

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">Assessment</th>
                <th className="py-2.5 pr-4 font-semibold">Audience</th>
                <th className="py-2.5 pr-4 font-semibold">Schedule State</th>
                <th className="py-2.5 pr-4 font-semibold">Due Window</th>
                <th className="py-2.5 pr-4 font-semibold tabular-nums">Submissions</th>
                <th className="py-2.5 text-right font-semibold">Preview Run</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {classAssignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No assignments distributed to {activeClass.name} yet.
                  </td>
                </tr>
              ) : (
                classAssignments.map((asgn) => {
                  const scheduleState = computeAssignmentScheduleState(asgn);
                  const targetCount =
                    asgn.targetScope === 'selected_students'
                      ? asgn.assignedStudentIds.length
                      : activeRoster.length;
                  const subCount = new Set(
                    submissions.filter((s) => s.assignmentId === asgn.id).map((s) => s.studentId)
                  ).size;

                  return (
                    <tr key={asgn.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {asgn.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {asgn.quizSnapshot.questions.length} Qs · {asgn.attemptLimit} attempt(s)
                          {asgn.manualReviewRequired ? ' · Includes manual rubric items' : ' · Full auto-mark'}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-300">
                        {asgn.targetScope === 'selected_students'
                          ? `${asgn.assignedStudentIds.length} selected`
                          : 'Entire class'}
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium capitalize text-slate-800 dark:text-slate-200">
                        {scheduleState.replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono text-slate-600 dark:text-slate-400">
                        {asgn.dueAt.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {subCount} / {targetCount}
                      </td>
                      <td className="py-3 text-right">
                        {onSimulateStudentLaunch && (
                          <button
                            type="button"
                            onClick={() => onSimulateStudentLaunch(asgn)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                          >
                            <Play className="w-3 h-3" />
                            Test Run
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
