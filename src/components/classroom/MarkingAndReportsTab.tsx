import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MessageSquare,
} from 'lucide-react';
import type {
  AssessmentSubmission,
  ClassDashboardMetrics,
  ClassEnrollment,
  ClassPerformanceComparisonRow,
  IndividualStudentReport,
  TeacherClass,
  TeacherWorkspaceState,
} from '../../types/teacherWorkspace';
import {
  buildIndividualStudentReport,
  generateClassReportCsv,
  generateClassReportHtml,
  generateStudentReportHtml,
} from '../../utils/teacherWorkspaceEngine';

interface MarkingAndReportsTabProps {
  workspaceState: TeacherWorkspaceState;
  teacherId: string;
  activeClass: TeacherClass | null;
  dashboardMetrics: ClassDashboardMetrics | null;
  classComparison: ClassPerformanceComparisonRow[];
  enrollments: ClassEnrollment[];
  submissions: AssessmentSubmission[];
  onGradeSubmission: (params: {
    submissionId: string;
    questionUpdates: Array<{ questionId: number; awardedMarks: number; teacherComment?: string }>;
    overallFeedback: string;
    releaseGrades: boolean;
  }) => void;
  onNotice: (msg: string, tone?: 'info' | 'error') => void;
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const MarkingAndReportsTab: React.FC<MarkingAndReportsTabProps> = ({
  workspaceState,
  teacherId,
  activeClass,
  dashboardMetrics,
  classComparison,
  enrollments,
  submissions,
  onGradeSubmission,
  onNotice,
}) => {
  const classSubmissions = useMemo(
    () => submissions.filter((s) => !activeClass || s.classId === activeClass.id),
    [submissions, activeClass]
  );

  const [filterMode, setFilterMode] = useState<'all' | 'needs_manual_marking' | 'graded'>('all');
  const filteredSubmissions = useMemo(() => {
    if (filterMode === 'needs_manual_marking') {
      return classSubmissions.filter((s) => s.status === 'needs_manual_marking');
    }
    if (filterMode === 'graded') {
      return classSubmissions.filter((s) => s.status === 'graded' || s.status === 'auto_graded');
    }
    return classSubmissions;
  }, [classSubmissions, filterMode]);

  const [selectedSubId, setSelectedSubId] = useState<string>(filteredSubmissions[0]?.id || '');
  const activeSubmission =
    filteredSubmissions.find((s) => s.id === selectedSubId) || filteredSubmissions[0] || null;

  const [draftMarks, setDraftMarks] = useState<Record<number, number>>({});
  const [draftComments, setDraftComments] = useState<Record<number, string>>({});
  const [overallFeedback, setOverallFeedback] = useState<string>('');
  const [releaseGrades, setReleaseGrades] = useState<boolean>(true);

  const activeRoster = useMemo(
    () => enrollments.filter((e) => e.classId === activeClass?.id && e.status !== 'removed'),
    [enrollments, activeClass?.id]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    activeRoster[0]?.studentId || ''
  );

  const selectedStudentReport: IndividualStudentReport | null = useMemo(() => {
    const targetSid =
      activeRoster.find((r) => r.studentId === selectedStudentId)?.studentId ||
      activeRoster[0]?.studentId;
    if (!targetSid) return null;
    try {
      return buildIndividualStudentReport(workspaceState, {
        actorId: teacherId,
        actorRole: 'teacher',
        studentId: targetSid,
      });
    } catch {
      return null;
    }
  }, [workspaceState, teacherId, selectedStudentId, activeRoster]);

  const handleSelectSubmission = (sub: AssessmentSubmission) => {
    setSelectedSubId(sub.id);
    const marksMap: Record<number, number> = {};
    const commMap: Record<number, string> = {};
    sub.questionMarks.forEach((qm) => {
      marksMap[qm.questionId] = qm.awardedMarks;
      commMap[qm.questionId] = qm.teacherComment || '';
    });
    setDraftMarks(marksMap);
    setDraftComments(commMap);
    setOverallFeedback(sub.overallFeedback || '');
    setReleaseGrades(sub.gradesReleased);
  };

  const handleSaveManualMarks = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubmission) return;
    const updates = activeSubmission.questionMarks.map((qm) => ({
      questionId: qm.questionId,
      awardedMarks:
        draftMarks[qm.questionId] !== undefined ? draftMarks[qm.questionId] : qm.awardedMarks,
      teacherComment:
        draftComments[qm.questionId] !== undefined
          ? draftComments[qm.questionId]
          : qm.teacherComment,
    }));
    onGradeSubmission({
      submissionId: activeSubmission.id,
      questionUpdates: updates,
      overallFeedback: overallFeedback || activeSubmission.overallFeedback || '',
      releaseGrades,
    });
  };

  const handleDownloadClassCsv = () => {
    if (!activeClass) return;
    try {
      const csv = generateClassReportCsv(workspaceState, teacherId, activeClass.id);
      triggerFileDownload(
        `${activeClass.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_report.csv`,
        csv,
        'text/csv;charset=utf-8'
      );
      onNotice('Downloaded class CSV assessment report.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const handleDownloadClassHtml = () => {
    if (!activeClass) return;
    try {
      const html = generateClassReportHtml(workspaceState, teacherId, activeClass.id);
      triggerFileDownload(
        `${activeClass.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_report.html`,
        html,
        'text/html;charset=utf-8'
      );
      onNotice('Downloaded printable HTML class report.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const handleDownloadStudentHtml = () => {
    if (!selectedStudentReport) return;
    const html = generateStudentReportHtml(selectedStudentReport);
    triggerFileDownload(
      `${selectedStudentReport.studentName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_report.html`,
      html,
      'text/html;charset=utf-8'
    );
    onNotice(`Downloaded individual report for ${selectedStudentReport.studentName}.`);
  };

  return (
    <div className="space-y-6">
      {/* Class Assessment Dashboard */}
      {dashboardMetrics && activeClass && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Class Assessment Dashboard · {activeClass.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {dashboardMetrics.openAssignmentCount} open · {dashboardMetrics.scheduledAssignmentCount} scheduled · {dashboardMetrics.closedAssignmentCount} closed
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadClassCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadClassHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-indigo-700 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Printable Report
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400">Students</p>
              <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {dashboardMetrics.activeStudentCount}
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400">Mean Score</p>
              <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {dashboardMetrics.averageScorePct}%
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400">Median</p>
              <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {dashboardMetrics.medianScorePct}%
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400">Completion</p>
              <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {dashboardMetrics.completionRatePct}%
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400">Manual Queue</p>
              <p className="text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                {dashboardMetrics.pendingManualMarkingCount}
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500 dark:text-slate-400">Overdue Slots</p>
              <p className="text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                {dashboardMetrics.overdueStudentAssignments}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Manual Marking & Teacher Feedback Workspace */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Marking & Teacher Feedback Workspace
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Objective items are auto-marked; review open-ended items, adjust marks, and deliver private feedback.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(['all', 'needs_manual_marking', 'graded'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                  filterMode === mode
                    ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {mode === 'all' ? 'All' : mode === 'needs_manual_marking' ? 'Needs Manual' : 'Graded'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filteredSubmissions.length === 0 ? (
              <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-4 text-xs text-slate-500 text-center">
                No submissions match this filter.
              </div>
            ) : (
              filteredSubmissions.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSelectSubmission(sub)}
                  className={`w-full text-left p-3 rounded-lg border transition ${
                    activeSubmission?.id === sub.id
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {sub.studentName}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200">
                      {sub.percentage}%
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
                    <span className="capitalize">{sub.status.replace(/_/g, ' ')}</span>
                    <span className="tabular-nums">
                      {sub.finalTotalMarks}/{sub.maxTotalMarks}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-2">
            {activeSubmission ? (
              <form onSubmit={handleSaveManualMarks} className="space-y-3 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {activeSubmission.studentName} · Attempt #{activeSubmission.attemptNumber}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Auto: {activeSubmission.autoGradedMarks} · Manual: {activeSubmission.manualGradedMarks} · Total: {activeSubmission.finalTotalMarks}/{activeSubmission.maxTotalMarks} ({activeSubmission.percentage}%)
                      {activeSubmission.isLate ? ` · Late (-${activeSubmission.latePenaltyAppliedPercent}%)` : ''}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {activeSubmission.questionMarks.map((qm) => (
                    <div
                      key={qm.questionId}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2 bg-slate-50/60 dark:bg-slate-950/60"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          Q{qm.questionId}. {qm.questionStem}
                        </p>
                        <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                          {qm.markingMode.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-500">Student Answer: </span>
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {qm.studentAnswer || '(blank)'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Marking Key: </span>
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            {qm.correctAnswer}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <label className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <span>Marks (max {qm.maxMarks}):</span>
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={qm.maxMarks}
                            value={draftMarks[qm.questionId] ?? qm.awardedMarks}
                            onChange={(e) =>
                              setDraftMarks((prev) => ({
                                ...prev,
                                [qm.questionId]: Number(e.target.value),
                              }))
                            }
                            className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                          />
                        </label>
                        <input
                          type="text"
                          value={draftComments[qm.questionId] ?? qm.teacherComment ?? ''}
                          onChange={(e) =>
                            setDraftComments((prev) => ({
                              ...prev,
                              [qm.questionId]: e.target.value,
                            }))
                          }
                          placeholder="Question-level teacher note..."
                          className="flex-1 min-w-[200px] px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Overall Teacher Feedback (Private to Student)
                  </label>
                  <textarea
                    rows={2}
                    value={overallFeedback || activeSubmission.overallFeedback || ''}
                    onChange={(e) => setOverallFeedback(e.target.value)}
                    placeholder="Commend strengths and pinpoint next revision focus..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={releaseGrades}
                      onChange={(e) => setReleaseGrades(e.target.checked)}
                    />
                    <span>Release marks & feedback to student</span>
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Save Marks & Feedback
                  </button>
                </div>
              </form>
            ) : (
              <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-xs text-slate-500">
                Select a student submission on the left to review auto-grades, apply manual marks, and write feedback.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cross-Class Performance Comparison */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Cross-Class Performance Comparison
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 uppercase text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4">Class · Subject</th>
                <th className="py-2 pr-4 tabular-nums">Students</th>
                <th className="py-2 pr-4 tabular-nums">Completion</th>
                <th className="py-2 pr-4 tabular-nums">Mean</th>
                <th className="py-2 pr-4 tabular-nums">Median</th>
                <th className="py-2 pr-4 tabular-nums">Pass Rate</th>
                <th className="py-2 pr-4">Weakest Topic</th>
                <th className="py-2">Strongest Topic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {classComparison.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-slate-500">
                    No classes to compare yet.
                  </td>
                </tr>
              ) : (
                classComparison.map((row) => (
                  <tr key={row.classId}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {row.className} · {row.subject}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{row.activeStudents}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{row.completionRatePct}%</td>
                    <td className="py-2.5 pr-4 tabular-nums font-semibold">{row.meanScorePct}%</td>
                    <td className="py-2.5 pr-4 tabular-nums">{row.medianScorePct}%</td>
                    <td className="py-2.5 pr-4 tabular-nums">{row.passRatePct}%</td>
                    <td className="py-2.5 pr-4 text-rose-600 dark:text-rose-400">
                      {row.weakestTopic || '—'}
                    </td>
                    <td className="py-2.5 text-emerald-600 dark:text-emerald-400">
                      {row.strongestTopic || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Student Reports (Scoped strictly to teacher's enrolled students) */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Individual Student Report
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Strictly scoped to students enrolled in your authorized classes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={selectedStudentId || activeRoster[0]?.studentId || ''}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              disabled={activeRoster.length === 0}
              aria-label="Select enrolled student for report"
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
            >
              {activeRoster.length === 0 ? (
                <option value="">No enrolled students</option>
              ) : (
                activeRoster.map((enr) => (
                  <option key={enr.studentId} value={enr.studentId}>
                    {enr.studentName}
                  </option>
                ))
              )}
            </select>
            {selectedStudentReport && (
              <button
                type="button"
                onClick={handleDownloadStudentHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Student Report
              </button>
            )}
          </div>
        </div>

        {selectedStudentReport ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500">Completed</p>
              <p className="text-base font-bold tabular-nums mt-0.5">
                {selectedStudentReport.summary.completedCount}/{selectedStudentReport.summary.assignedCount}
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500">Average Score</p>
              <p className="text-base font-bold tabular-nums mt-0.5">
                {selectedStudentReport.summary.averageScorePct}%
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500">Pending Review</p>
              <p className="text-base font-bold tabular-nums mt-0.5">
                {selectedStudentReport.summary.pendingMarkingCount}
              </p>
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <p className="text-[11px] uppercase text-slate-500">Missing / Overdue</p>
              <p className="text-base font-bold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                {selectedStudentReport.summary.missingOrOverdueCount}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Enroll a student to inspect individual longitudinal reports.</p>
        )}
      </div>
    </div>
  );
};
