import React, { useState } from 'react';
import { Calendar, CheckCircle2, ClipboardCheck, Play, Plus } from 'lucide-react';
import type { QuizResponse } from '../../types/quiz';
import type {
  SchoolAssessmentResult,
  SchoolAssessmentSchedule,
  SchoolAssessmentType,
  SchoolCalendarCategory,
  SchoolCalendarEvent,
  SchoolCampus,
  SchoolDepartment,
  SchoolMemberRole,
  SchoolWorkspace,
} from '../../types/schoolSystem';

interface SchoolAssessmentsAndCalendarTabProps {
  school: SchoolWorkspace;
  campuses: SchoolCampus[];
  departments: SchoolDepartment[];
  assessments: SchoolAssessmentSchedule[];
  results: SchoolAssessmentResult[];
  calendarEvents: SchoolCalendarEvent[];
  availableQuizzes: QuizResponse[];
  actorRole: SchoolMemberRole | null;
  onCreateAssessment: (input: {
    schoolId: string;
    title: string;
    subject: string;
    assessmentType: SchoolAssessmentType;
    instructions: string;
    quizSnapshot: QuizResponse;
    targetCampusIds: string[];
    targetDepartmentIds: string[];
    dueAt: string;
  }) => void;
  onRecordSampleResult: (input: {
    schoolId: string;
    assessmentId: string;
    campusId: string;
    departmentId?: string;
    scoreMarks: number;
    maxMarks: number;
  }) => void;
  onStartQuiz?: (quiz: QuizResponse) => void;
  onAddCalendarEvent: (input: {
    schoolId: string;
    campusId?: string;
    title: string;
    category: SchoolCalendarCategory;
    startDate: string;
    endDate: string;
    description: string;
  }) => void;
}

const STARTER_BENCHMARK_QUIZ: QuizResponse = {
  app_name: 'Quiz Me!',
  persona: 'Teacher',
  quiz_title: 'Institutional Core Readiness Benchmark',
  summary: 'Baseline multi-campus institutional quantitative and scientific readiness check.',
  subject: 'Quantitative & Analytical Reasoning',
  questions: [
    {
      id: 1,
      type: 'multiple_choice',
      question: 'If a campus expands capacity by 25% from 400 seats, what is the new capacity?',
      options: ['450 seats', '480 seats', '500 seats', '525 seats'],
      correct_answer: '500 seats',
      explanation: '25% of 400 is 100, giving 400 + 100 = 500 seats.',
      topic: 'Proportion & Capacity Planning',
      gamified_feedback: {
        success_quote: 'Accurate computation.',
        hint: 'Compute 25% of 400 and add it.',
      },
    },
    {
      id: 2,
      type: 'multiple_choice',
      question: 'Which laboratory practice best ensures reproducible experimental measurements?',
      options: [
        'Changing multiple variables simultaneously',
        'Recording calibrated baseline controls before trials',
        'Rounding readings before data logging',
        'Skipping outlier inspection',
      ],
      correct_answer: 'Recording calibrated baseline controls before trials',
      explanation: 'Calibrated baseline controls establish reliable reference points across trials.',
      topic: 'Experimental Design',
      gamified_feedback: {
        success_quote: 'Strong scientific control reasoning.',
        hint: 'Think about controlled comparison.',
      },
    },
  ],
};

export const SchoolAssessmentsAndCalendarTab: React.FC<
  SchoolAssessmentsAndCalendarTabProps
> = ({
  school,
  campuses,
  departments,
  assessments,
  results,
  calendarEvents,
  availableQuizzes,
  actorRole,
  onCreateAssessment,
  onRecordSampleResult,
  onStartQuiz,
  onAddCalendarEvent,
}) => {
  const quizzesToPick = availableQuizzes.length > 0 ? availableQuizzes : [STARTER_BENCHMARK_QUIZ];
  const [selectedQuizIdx, setSelectedQuizIdx] = useState(0);
  const [title, setTitle] = useState('Term 1 School-wide Benchmark');
  const [subject, setSubject] = useState('Core Studies');
  const [assessmentType, setAssessmentType] = useState<SchoolAssessmentType>('benchmark');
  const [targetCampusId, setTargetCampusId] = useState('');
  const [targetDeptId, setTargetDeptId] = useState('');
  const [dueDate, setDueDate] = useState(() =>
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  );
  const [instructions, setInstructions] = useState(
    'Complete within the scheduled examination window under institutional integrity rules.'
  );

  // Quick submission logger
  const [scoreCampusId, setScoreCampusId] = useState(campuses[0]?.id || '');
  const [scoreMarks, setScoreMarks] = useState(8);
  const [maxMarks, setMaxMarks] = useState(10);

  // Calendar event state
  const [calTitle, setCalTitle] = useState('');
  const [calCategory, setCalCategory] = useState<SchoolCalendarCategory>('exam_window');
  const [calCampusId, setCalCampusId] = useState('');
  const [calStart, setCalStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [calEnd, setCalEnd] = useState(() =>
    new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10)
  );
  const [calDesc, setCalDesc] = useState('');

  React.useEffect(() => {
    if (!scoreCampusId && campuses[0]?.id) setScoreCampusId(campuses[0].id);
  }, [campuses, scoreCampusId]);

  const canPublishAssessments =
    actorRole === 'school_admin' ||
    actorRole === 'campus_admin' ||
    actorRole === 'department_head';
  const canEditCalendar =
    actorRole === 'school_admin' || actorRole === 'campus_admin';

  const handlePublishAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    const quiz = quizzesToPick[selectedQuizIdx] || STARTER_BENCHMARK_QUIZ;
    if (!title.trim()) return;
    onCreateAssessment({
      schoolId: school.id,
      title: title.trim(),
      subject: subject.trim() || quiz.subject || 'General',
      assessmentType,
      instructions: instructions.trim(),
      quizSnapshot: quiz,
      targetCampusIds: targetCampusId ? [targetCampusId] : [],
      targetDepartmentIds: targetDeptId ? [targetDeptId] : [],
      dueAt: `${dueDate}T23:59:59.000Z`,
    });
    setTitle('');
  };

  const handleAddCalEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim()) return;
    onAddCalendarEvent({
      schoolId: school.id,
      campusId: calCampusId || undefined,
      title: calTitle.trim(),
      category: calCategory,
      startDate: calStart,
      endDate: calEnd || calStart,
      description: calDesc.trim(),
    });
    setCalTitle('');
    setCalDesc('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* School-wide Assessment Management */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              School-wide Assessment Management
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {assessments.length} published
          </span>
        </div>

        <form onSubmit={handlePublishAssessment} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              disabled={!canPublishAssessments}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Assessment Title"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            />
            <input
              type="text"
              required
              disabled={!canPublishAssessments}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              disabled={!canPublishAssessments}
              value={assessmentType}
              onChange={(e) => setAssessmentType(e.target.value as SchoolAssessmentType)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="benchmark">Benchmark</option>
              <option value="midterm">Midterm</option>
              <option value="term_exam">Term Exam</option>
              <option value="mock_exam">Mock Exam</option>
              <option value="diagnostic">Diagnostic</option>
            </select>
            <select
              disabled={!canPublishAssessments}
              value={targetCampusId}
              onChange={(e) => setTargetCampusId(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="">All Campuses</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              disabled={!canPublishAssessments}
              value={targetDeptId}
              onChange={(e) => setTargetDeptId(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="">All Depts</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              disabled={!canPublishAssessments}
              value={selectedQuizIdx}
              onChange={(e) => setSelectedQuizIdx(Number(e.target.value))}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            >
              {quizzesToPick.map((q, idx) => (
                <option key={`${q.quiz_title}_${idx}`} value={idx}>
                  {q.quiz_title} ({q.questions.length} Qs)
                </option>
              ))}
            </select>
            <input
              type="date"
              disabled={!canPublishAssessments}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
          <textarea
            rows={2}
            disabled={!canPublishAssessments}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canPublishAssessments}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Schedule School Assessment</span>
          </button>
        </form>

        {/* Assessment list + score recording */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
          {assessments.map((a) => {
            const aResults = results.filter((r) => r.assessmentId === a.id);
            const avg =
              aResults.length > 0
                ? Math.round(aResults.reduce((s, r) => s + r.percentage, 0) / aResults.length)
                : null;
            return (
              <div key={a.id} className="py-3 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {a.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {a.subject} · {a.assessmentType} · {a.quizSnapshot.questions.length} questions · Due{' '}
                      {a.dueAt.slice(0, 10)}
                    </div>
                  </div>
                  {onStartQuiz && (
                    <button
                      type="button"
                      onClick={() => onStartQuiz(a.quizSnapshot)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white font-medium whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      <span>Run Quiz</span>
                    </button>
                  )}
                </div>
                {campuses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={scoreCampusId}
                      onChange={(e) => setScoreCampusId(e.target.value)}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                    >
                      {campuses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={scoreMarks}
                      onChange={(e) => setScoreMarks(Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 tabular-nums"
                    />
                    <span className="text-slate-500">/</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={maxMarks}
                      onChange={(e) => setMaxMarks(Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onRecordSampleResult({
                          schoolId: school.id,
                          assessmentId: a.id,
                          campusId: scoreCampusId || campuses[0].id,
                          departmentId: a.targetDepartmentIds[0],
                          scoreMarks,
                          maxMarks,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-medium whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Record Result</span>
                    </button>
                    <span className="ml-auto text-slate-600 dark:text-slate-400 tabular-nums">
                      {aResults.length} results{avg !== null ? ` · Mean ${avg}%` : ''}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
          {assessments.length === 0 && (
            <div className="py-3 text-xs text-slate-500 dark:text-slate-400">
              No school-wide assessments scheduled yet.
            </div>
          )}
        </div>
      </section>

      {/* School Academic Calendar */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              School Academic Calendar
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {calendarEvents.length} milestones
          </span>
        </div>

        <form onSubmit={handleAddCalEvent} className="space-y-3">
          <input
            type="text"
            required
            disabled={!canEditCalendar}
            value={calTitle}
            onChange={(e) => setCalTitle(e.target.value)}
            placeholder="Event Title (e.g. Term 2 Final Examination Window)"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              disabled={!canEditCalendar}
              value={calCategory}
              onChange={(e) => setCalCategory(e.target.value as SchoolCalendarCategory)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="term_start">Term Start</option>
              <option value="term_end">Term End</option>
              <option value="exam_window">Exam Window</option>
              <option value="holiday">Holiday</option>
              <option value="staff_training">Staff Training</option>
              <option value="parent_conference">Parent Conference</option>
            </select>
            <select
              disabled={!canEditCalendar}
              value={calCampusId}
              onChange={(e) => setCalCampusId(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="">All Campuses</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                disabled={!canEditCalendar}
                value={calStart}
                onChange={(e) => setCalStart(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                End Date
              </label>
              <input
                type="date"
                required
                disabled={!canEditCalendar}
                value={calEnd}
                onChange={(e) => setCalEnd(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
          </div>
          <input
            type="text"
            disabled={!canEditCalendar}
            value={calDesc}
            onChange={(e) => setCalDesc(e.target.value)}
            placeholder="Operational notes or exam halls involved"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canEditCalendar}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Academic Milestone</span>
          </button>
        </form>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
          {calendarEvents.map((ev) => {
            const cName = ev.campusId
              ? campuses.find((c) => c.id === ev.campusId)?.name || 'Campus'
              : 'All Campuses';
            return (
              <div key={ev.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{ev.title}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {ev.startDate} to {ev.endDate} · {cName}
                  </div>
                  {ev.description && (
                    <div className="mt-0.5 text-slate-600 dark:text-slate-300">{ev.description}</div>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                  {ev.category}
                </span>
              </div>
            );
          })}
          {calendarEvents.length === 0 && (
            <div className="py-3 text-xs text-slate-500 dark:text-slate-400">
              No academic calendar events recorded yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
