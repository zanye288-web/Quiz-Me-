import React, { useState } from 'react';
import {
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Lock,
  Play,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import type { QuizResponse } from '../../types/quiz';
import type {
  SchoolCampus,
  SchoolDepartment,
  SchoolMemberRole,
  SchoolResourceItem,
  SchoolResourceVisibility,
  SchoolSecurityAuditEvent,
  SchoolWorkspace,
} from '../../types/schoolSystem';

interface SchoolResourcesAndExportsTabProps {
  school: SchoolWorkspace;
  campuses: SchoolCampus[];
  departments: SchoolDepartment[];
  authorizedResources: SchoolResourceItem[];
  auditEvents: SchoolSecurityAuditEvent[];
  availableQuizzes: QuizResponse[];
  actorRole: SchoolMemberRole | null;
  onShareResource: (input: {
    schoolId: string;
    title: string;
    subject: string;
    topic: string;
    description: string;
    visibility: SchoolResourceVisibility;
    campusIds: string[];
    departmentIds: string[];
    quizPayload?: QuizResponse;
  }) => void;
  onStartQuiz?: (quiz: QuizResponse) => void;
  onDownloadCsvReport: (schoolId: string) => void;
  onDownloadHtmlReport: (schoolId: string) => void;
  onDownloadIsolatedJsonPackage: (schoolId: string) => void;
}

export const SchoolResourcesAndExportsTab: React.FC<
  SchoolResourcesAndExportsTabProps
> = ({
  school,
  campuses,
  departments,
  authorizedResources,
  auditEvents,
  availableQuizzes,
  actorRole,
  onShareResource,
  onStartQuiz,
  onDownloadCsvReport,
  onDownloadHtmlReport,
  onDownloadIsolatedJsonPackage,
}) => {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Mathematics');
  const [topic, setTopic] = useState('Curriculum Packet');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<SchoolResourceVisibility>('school_wide');
  const [scopedCampusId, setScopedCampusId] = useState('');
  const [scopedDeptId, setScopedDeptId] = useState('');
  const [attachQuizIdx, setAttachQuizIdx] = useState<string>('none');

  const isStaff =
    actorRole === 'school_admin' ||
    actorRole === 'campus_admin' ||
    actorRole === 'department_head' ||
    actorRole === 'teacher';
  const isSchoolAdmin = actorRole === 'school_admin';

  const handleShare = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const quizPayload =
      attachQuizIdx !== 'none' ? availableQuizzes[Number(attachQuizIdx)] : undefined;
    onShareResource({
      schoolId: school.id,
      title: title.trim(),
      subject: subject.trim() || 'General',
      topic: topic.trim() || 'Curriculum Resource',
      description: description.trim(),
      visibility,
      campusIds: visibility === 'campus_only' && scopedCampusId ? [scopedCampusId] : [],
      departmentIds: visibility === 'department_only' && scopedDeptId ? [scopedDeptId] : [],
      quizPayload,
    });
    setTitle('');
    setDescription('');
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Controlled School-Wide Resource Libraries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Share to School Resource Library
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Resources obey role and boundary visibility rules: teacher-only materials stay hidden
            from students, and campus/department packs are scoped strictly to authorized members.
          </p>

          <form onSubmit={handleShare} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                disabled={!isStaff}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Resource Title"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
              <input
                type="text"
                required
                disabled={!isStaff}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                disabled={!isStaff}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic / Unit"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
              <select
                disabled={!isStaff}
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as SchoolResourceVisibility)}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="school_wide">School-Wide (All Active Members)</option>
                <option value="campus_only">Campus Only (Scoped)</option>
                <option value="department_only">Department Only (Scoped)</option>
                <option value="teacher_only">Teacher &amp; Admin Only</option>
              </select>
            </div>

            {visibility === 'campus_only' && (
              <select
                disabled={!isStaff}
                value={scopedCampusId}
                onChange={(e) => setScopedCampusId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="">Select Target Campus</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            {visibility === 'department_only' && (
              <select
                disabled={!isStaff}
                value={scopedDeptId}
                onChange={(e) => setScopedDeptId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="">Select Target Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}

            <select
              disabled={!isStaff}
              value={attachQuizIdx}
              onChange={(e) => setAttachQuizIdx(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            >
              <option value="none">No attached quiz (Guide / Reference pack)</option>
              {availableQuizzes.map((q, idx) => (
                <option key={`${q.quiz_title}_${idx}`} value={String(idx)}>
                  Attach Quiz: {q.quiz_title} ({q.questions.length} Qs)
                </option>
              ))}
            </select>

            <textarea
              rows={2}
              disabled={!isStaff}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Learning objectives, syllabus notes, or examiner instructions"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!isStaff}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Publish Shared Resource</span>
            </button>
          </form>
        </section>

        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Authorized School Library ({authorizedResources.length})
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Filtered for role: {actorRole || 'member'}
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {authorizedResources.map((res) => (
              <div key={res.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{res.title}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {res.subject} · {res.topic} · By {res.sharedByName}
                  </div>
                  {res.description && (
                    <div className="mt-1 text-slate-600 dark:text-slate-300">{res.description}</div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                    {res.visibility}
                  </span>
                  {res.quizPayload && onStartQuiz && (
                    <button
                      type="button"
                      onClick={() => onStartQuiz(res.quizPayload!)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 dark:bg-slate-800 text-white whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      <span>Run</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
            {authorizedResources.length === 0 && (
              <div className="py-4 text-xs text-slate-500 dark:text-slate-400">
                No accessible resources available for your current school scope.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Institutional Reports & Isolated School Data Export */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Institutional Reports &amp; Isolated School Data Export
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            CSV reports apply formula-injection protection; HTML reports apply institutional branding
            and strict HTML escaping; JSON exports isolate exclusively this school&apos;s tenant
            records.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={!isStaff}
              onClick={() => onDownloadCsvReport(school.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-900 dark:text-white whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Institutional CSV</span>
            </button>
            <button
              type="button"
              disabled={!isStaff}
              onClick={() => onDownloadHtmlReport(school.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-900 dark:text-white whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600" />
              <span>Printable Branded HTML Report</span>
            </button>
            <button
              type="button"
              disabled={!isSchoolAdmin}
              onClick={() => onDownloadIsolatedJsonPackage(school.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 disabled:opacity-50 text-xs font-medium text-white whitespace-nowrap"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Full School Data Export (JSON)</span>
            </button>
          </div>
          {!isSchoolAdmin && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Full school archive JSON export requires <code className="font-mono">school_admin</code>.
            </p>
          )}
        </section>

        {/* Tenant Security Audit Log */}
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              School Isolation &amp; Governance Audit Log
            </h3>
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {auditEvents.slice(0, 15).map((evt) => (
              <div key={evt.id} className="py-2 flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{evt.action}</div>
                  <div className="text-slate-600 dark:text-slate-300">{evt.detail}</div>
                </div>
                <span className="text-slate-400 font-mono whitespace-nowrap">
                  {evt.timestamp.slice(11, 19)}
                </span>
              </div>
            ))}
            {auditEvents.length === 0 && (
              <div className="py-3 text-slate-500 dark:text-slate-400">
                No audit events recorded yet for this school.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
