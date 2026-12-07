import React, { useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Plus,
  UserPlus,
  Users,
  Upload,
} from 'lucide-react';
import type { ExamBoard } from '../../types/examinerIntelligence';
import type {
  ClassEnrollment,
  EnrollmentStatus,
  TeacherClass,
} from '../../types/teacherWorkspace';

interface ClassManagementAndRosterTabProps {
  classes: TeacherClass[];
  selectedClassId: string;
  onSelectClass: (classId: string) => void;
  enrollments: ClassEnrollment[];
  onCreateClass: (input: {
    name: string;
    subject: string;
    examBoard: ExamBoard;
    academicLevel: string;
    description: string;
    maxStudents: number;
  }) => void;
  onToggleArchiveClass: (classId: string, archived: boolean) => void;
  onEnrollStudent: (input: {
    classId: string;
    studentId: string;
    studentName: string;
    studentEmail?: string;
    enrolledVia: 'teacher_added' | 'csv_import';
  }) => void;
  onBulkImportStudents: (classId: string, rawLines: string) => number;
  onUpdateEnrollmentStatus: (
    classId: string,
    studentId: string,
    status: EnrollmentStatus
  ) => void;
  onNotice: (msg: string, tone?: 'info' | 'error') => void;
}

const EXAM_BOARDS: ExamBoard[] = [
  'National_Standard',
  'WAEC',
  'JAMB',
  'NECO',
  'Cambridge_IGCSE',
  'Cambridge_ALevel',
  'SAT',
  'AP_IB',
];

export const ClassManagementAndRosterTab: React.FC<ClassManagementAndRosterTabProps> = ({
  classes,
  selectedClassId,
  onSelectClass,
  enrollments,
  onCreateClass,
  onToggleArchiveClass,
  onEnrollStudent,
  onBulkImportStudents,
  onUpdateEnrollmentStatus,
  onNotice,
}) => {
  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0] || null;
  const classEnrollments = enrollments.filter(
    (e) => e.classId === activeClass?.id && e.status !== 'removed'
  );

  const [showCreateForm, setShowCreateForm] = useState(classes.length === 0);
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('Physics');
  const [examBoard, setExamBoard] = useState<ExamBoard>('National_Standard');
  const [academicLevel, setAcademicLevel] = useState('Senior Secondary');
  const [description, setDescription] = useState('');
  const [maxStudents, setMaxStudents] = useState(40);

  const [studentIdInput, setStudentIdInput] = useState('');
  const [studentNameInput, setStudentNameInput] = useState('');
  const [studentEmailInput, setStudentEmailInput] = useState('');
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotice('Enter a class name before creating.', 'error');
      return;
    }
    onCreateClass({
      name: name.trim(),
      subject: subject.trim() || 'General',
      examBoard,
      academicLevel,
      description,
      maxStudents,
    });
    setName('');
    setDescription('');
    setShowCreateForm(false);
  };

  const handleAddStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    const cleanName = studentNameInput.trim();
    if (!cleanName) {
      onNotice('Enter a student name.', 'error');
      return;
    }
    const resolvedId =
      studentIdInput.trim() ||
      `stu_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Math.random().toString(36).slice(2, 6)}`;
    onEnrollStudent({
      classId: activeClass.id,
      studentId: resolvedId,
      studentName: cleanName,
      studentEmail: studentEmailInput.trim() || undefined,
      enrolledVia: 'teacher_added',
    });
    setStudentIdInput('');
    setStudentNameInput('');
    setStudentEmailInput('');
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onNotice(`Class invite code: ${code}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Class
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              <select
                value={activeClass?.id || ''}
                onChange={(e) => onSelectClass(e.target.value)}
                disabled={classes.length === 0}
                aria-label="Select managed class"
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                {classes.length === 0 ? (
                  <option value="">No classes created</option>
                ) : (
                  classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.subject}
                      {c.archived ? ' (Archived)' : ''}
                    </option>
                  ))
                )}
              </select>
              {activeClass && (
                <button
                  type="button"
                  onClick={() => handleCopyCode(activeClass.code)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {activeClass.code}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeClass && (
            <button
              type="button"
              onClick={() => onToggleArchiveClass(activeClass.id, !activeClass.archived)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              {activeClass.archived ? 'Restore Class' : 'Archive Class'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Class
          </button>
        </div>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Create New Class
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Class Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Grade 11 Physics Honors"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Physics"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Exam Board
              </label>
              <select
                value={examBoard}
                onChange={(e) => setExamBoard(e.target.value as ExamBoard)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {EXAM_BOARDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Academic Level
              </label>
              <input
                type="text"
                value={academicLevel}
                onChange={(e) => setAcademicLevel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Roster Capacity
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={maxStudents}
                onChange={(e) => setMaxStudents(Number(e.target.value) || 40)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Term 2 syllabus cohort"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              Create Class & Generate Invite Code
            </button>
          </div>
        </form>
      )}

      {activeClass ? (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Student Enrollment & Roster
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {classEnrollments.filter((e) => e.status === 'active').length} / {activeClass.maxStudents} active seats · {activeClass.examBoard} · {activeClass.academicLevel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBulkImport((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Bulk CSV Import
            </button>
          </div>

          <form onSubmit={handleAddStudentSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={studentNameInput}
              onChange={(e) => setStudentNameInput(e.target.value)}
              placeholder="Student full name *"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={studentIdInput}
              onChange={(e) => setStudentIdInput(e.target.value)}
              placeholder="Student ID (optional auto)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
            <input
              type="email"
              value={studentEmailInput}
              onChange={(e) => setStudentEmailInput(e.target.value)}
              placeholder="Student email (optional)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={activeClass.archived}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Enroll Student
            </button>
          </form>

          {showBulkImport && (
            <div className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 rounded-lg p-3 space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Paste one student per line: <code className="font-mono">Name, StudentID, Email</code> (ID and Email optional).
              </p>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'Ada Lovelace, stu_ada, ada@school.edu\nAlan Turing, stu_alan, alan@school.edu'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkImport(false)}
                  className="px-3 py-1.5 text-xs text-slate-500"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const count = onBulkImportStudents(activeClass.id, bulkText);
                    if (count > 0) {
                      setBulkText('');
                      setShowBulkImport(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
                >
                  Import Roster
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-semibold">Student</th>
                  <th className="py-2.5 pr-4 font-semibold">Student ID</th>
                  <th className="py-2.5 pr-4 font-semibold">Method</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 text-right font-semibold">Access Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {classEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No students enrolled yet. Share invite code <span className="font-mono font-semibold">{activeClass.code}</span> or enroll students above.
                    </td>
                  </tr>
                ) : (
                  classEnrollments.map((enr) => (
                    <tr key={enr.id}>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {enr.studentName}
                        </div>
                        {enr.studentEmail && (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {enr.studentEmail}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {enr.studentId}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600 dark:text-slate-400">
                        {enr.enrolledVia.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-4 text-xs font-medium capitalize text-slate-700 dark:text-slate-300">
                        {enr.status}
                      </td>
                      <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                        {enr.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEnrollmentStatus(activeClass.id, enr.studentId, 'suspended')
                            }
                            className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEnrollmentStatus(activeClass.id, enr.studentId, 'active')
                            }
                            className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            Restore
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateEnrollmentStatus(activeClass.id, enr.studentId, 'removed')
                          }
                          className="text-xs text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Create your first class to manage rosters, invite codes, and subject assessments.
        </div>
      )}
    </div>
  );
};
