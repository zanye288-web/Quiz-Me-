import React, { useState } from 'react';
import { BookOpen, Layers, Plus, ShieldCheck, Upload, UserCheck } from 'lucide-react';
import type {
  SchoolCampus,
  SchoolDepartment,
  SchoolMember,
  SchoolMemberRole,
  SchoolSubjectAllocation,
  SchoolWorkspace,
} from '../../types/schoolSystem';

interface DepartmentsAllocationsAndRolesTabProps {
  school: SchoolWorkspace;
  campuses: SchoolCampus[];
  departments: SchoolDepartment[];
  members: SchoolMember[];
  allocations: SchoolSubjectAllocation[];
  actorRole: SchoolMemberRole | null;
  onAddDepartment: (input: {
    schoolId: string;
    campusId?: string;
    name: string;
    code: string;
    description: string;
  }) => void;
  onAllocateSubjectClass: (input: {
    schoolId: string;
    campusId: string;
    departmentId: string;
    subject: string;
    className: string;
    academicLevel: string;
    leadTeacherUid: string;
    maxSeats: number;
  }) => void;
  onUpsertMember: (input: {
    schoolId: string;
    uid: string;
    displayName: string;
    email?: string;
    schoolRole: SchoolMemberRole;
    campusIds: string[];
    departmentIds: string[];
  }) => void;
  onBulkEnrollCsv: (input: {
    schoolId: string;
    campusId?: string;
    departmentId?: string;
    defaultRole: SchoolMemberRole;
    csvLines: string;
  }) => void;
}

const ROLE_OPTIONS: { value: SchoolMemberRole; label: string }[] = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'department_head', label: 'Department Head' },
  { value: 'campus_admin', label: 'Campus Admin' },
  { value: 'school_admin', label: 'School Admin' },
];

export const DepartmentsAllocationsAndRolesTab: React.FC<
  DepartmentsAllocationsAndRolesTabProps
> = ({
  school,
  campuses,
  departments,
  members,
  allocations,
  actorRole,
  onAddDepartment,
  onAllocateSubjectClass,
  onUpsertMember,
  onBulkEnrollCsv,
}) => {
  // Department state
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptCampusId, setDeptCampusId] = useState('');
  const [deptDesc, setDeptDesc] = useState('');

  // Allocation state
  const [allocCampusId, setAllocCampusId] = useState(campuses[0]?.id || '');
  const [allocDeptId, setAllocDeptId] = useState(departments[0]?.id || '');
  const [allocSubject, setAllocSubject] = useState('');
  const [allocClassName, setAllocClassName] = useState('');
  const [allocLevel, setAllocLevel] = useState('Senior Secondary');
  const [allocTeacherUid, setAllocTeacherUid] = useState(
    members.find((m) => m.schoolRole !== 'student')?.uid || ''
  );
  const [allocMaxSeats, setAllocMaxSeats] = useState(40);

  // Single member role state
  const [memberUid, setMemberUid] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<SchoolMemberRole>('teacher');
  const [memberCampusId, setMemberCampusId] = useState('');
  const [memberDeptId, setMemberDeptId] = useState('');

  // Bulk CSV state
  const [bulkCampusId, setBulkCampusId] = useState('');
  const [bulkDeptId, setBulkDeptId] = useState('');
  const [bulkDefaultRole, setBulkDefaultRole] = useState<SchoolMemberRole>('student');
  const [bulkCsvText, setBulkCsvText] = useState(
    'Amara Okafor, stu_amara, amara@school.edu, student\nDaniel Mensah, stu_daniel, daniel@school.edu, student\nDr. Evelyn Cole, tchr_cole, ecole@school.edu, teacher'
  );

  React.useEffect(() => {
    if (!allocCampusId && campuses[0]?.id) setAllocCampusId(campuses[0].id);
  }, [campuses, allocCampusId]);

  React.useEffect(() => {
    if (!allocDeptId && departments[0]?.id) setAllocDeptId(departments[0].id);
  }, [departments, allocDeptId]);

  React.useEffect(() => {
    if (!allocTeacherUid) {
      const faculty = members.find((m) => m.schoolRole !== 'student');
      if (faculty) setAllocTeacherUid(faculty.uid);
    }
  }, [members, allocTeacherUid]);

  const canManageDeptsAndRoles =
    actorRole === 'school_admin' || actorRole === 'campus_admin';
  const canAllocateClasses =
    canManageDeptsAndRoles || actorRole === 'department_head';

  const facultyMembers = members.filter(
    (m) => m.schoolRole !== 'student' && m.status === 'active'
  );

  const handleCreateDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    onAddDepartment({
      schoolId: school.id,
      campusId: deptCampusId || undefined,
      name: deptName.trim(),
      code: deptCode.trim(),
      description: deptDesc.trim(),
    });
    setDeptName('');
    setDeptCode('');
    setDeptDesc('');
  };

  const handleCreateAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocCampusId || !allocDeptId || !allocSubject.trim() || !allocClassName.trim() || !allocTeacherUid) {
      return;
    }
    onAllocateSubjectClass({
      schoolId: school.id,
      campusId: allocCampusId,
      departmentId: allocDeptId,
      subject: allocSubject.trim(),
      className: allocClassName.trim(),
      academicLevel: allocLevel.trim() || 'Senior Secondary',
      leadTeacherUid: allocTeacherUid,
      maxSeats: Number(allocMaxSeats) || 40,
    });
    setAllocSubject('');
    setAllocClassName('');
  };

  const handleUpsertMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberUid.trim() || !memberName.trim()) return;
    onUpsertMember({
      schoolId: school.id,
      uid: memberUid.trim(),
      displayName: memberName.trim(),
      email: memberEmail.trim() || undefined,
      schoolRole: memberRole,
      campusIds: memberCampusId ? [memberCampusId] : [],
      departmentIds: memberDeptId ? [memberDeptId] : [],
    });
    setMemberUid('');
    setMemberName('');
    setMemberEmail('');
  };

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkCsvText.trim()) return;
    onBulkEnrollCsv({
      schoolId: school.id,
      campusId: bulkCampusId || undefined,
      departmentId: bulkDeptId || undefined,
      defaultRole: bulkDefaultRole,
      csvLines: bulkCsvText,
    });
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Department Management & Subject/Class Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Department Management
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {departments.length} active
            </span>
          </div>

          <form onSubmit={handleCreateDept} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                disabled={!canManageDeptsAndRoles}
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Department (e.g. Sciences)"
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
              <input
                type="text"
                disabled={!canManageDeptsAndRoles}
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
                placeholder="Code (SCI)"
                maxLength={8}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white uppercase disabled:opacity-60"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                disabled={!canManageDeptsAndRoles}
                value={deptCampusId}
                onChange={(e) => setDeptCampusId(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">All Campuses (School-wide)</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
              <input
                type="text"
                disabled={!canManageDeptsAndRoles}
                value={deptDesc}
                onChange={(e) => setDeptDesc(e.target.value)}
                placeholder="Mandate / Curriculum focus"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <button
              type="submit"
              disabled={!canManageDeptsAndRoles}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Department</span>
            </button>
          </form>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
            {departments.map((d) => {
              const campusName = d.campusId
                ? campuses.find((c) => c.id === d.campusId)?.name || 'Campus'
                : 'School-wide';
              return (
                <div key={d.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {d.name}{' '}
                      <span className="font-mono text-slate-500 dark:text-slate-400">({d.code})</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Scope: {campusName}
                      {d.description ? ` · ${d.description}` : ''}
                    </div>
                  </div>
                </div>
              );
            })}
            {departments.length === 0 && (
              <div className="py-3 text-xs text-slate-500 dark:text-slate-400">
                No departments configured yet.
              </div>
            )}
          </div>
        </section>

        {/* Subject & Class Allocation */}
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Subject &amp; Class Allocation
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {allocations.length} classes
            </span>
          </div>

          <form onSubmit={handleCreateAllocation} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <select
                required
                disabled={!canAllocateClasses}
                value={allocCampusId}
                onChange={(e) => setAllocCampusId(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">Select Campus</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                required
                disabled={!canAllocateClasses}
                value={allocDeptId}
                onChange={(e) => setAllocDeptId(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                disabled={!canAllocateClasses}
                value={allocSubject}
                onChange={(e) => setAllocSubject(e.target.value)}
                placeholder="Subject (e.g. Physics)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
              <input
                type="text"
                required
                disabled={!canAllocateClasses}
                value={allocClassName}
                onChange={(e) => setAllocClassName(e.target.value)}
                placeholder="Class Section (e.g. SS3-A)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                required
                disabled={!canAllocateClasses}
                value={allocTeacherUid}
                onChange={(e) => setAllocTeacherUid(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">Assign Lead Teacher</option>
                {facultyMembers.map((f) => (
                  <option key={f.id} value={f.uid}>
                    {f.displayName} ({f.schoolRole})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={500}
                disabled={!canAllocateClasses}
                value={allocMaxSeats}
                onChange={(e) => setAllocMaxSeats(Number(e.target.value))}
                placeholder="Seats"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums disabled:opacity-60"
              />
            </div>
            <input
              type="text"
              disabled={!canAllocateClasses}
              value={allocLevel}
              onChange={(e) => setAllocLevel(e.target.value)}
              placeholder="Academic Level (e.g. Grade 12 / Senior Secondary)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!canAllocateClasses || campuses.length === 0 || departments.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Allocate Class Section</span>
            </button>
          </form>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
            {allocations.map((a) => {
              const campusName = campuses.find((c) => c.id === a.campusId)?.code || 'CMP';
              const deptName = departments.find((d) => d.id === a.departmentId)?.name || 'Dept';
              return (
                <div key={a.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {a.className} · {a.subject}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {campusName} · {deptName} · Lead: {a.leadTeacherName}
                    </div>
                  </div>
                  <span className="text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {a.studentUids.length}/{a.maxSeats} seats
                  </span>
                </div>
              );
            })}
            {allocations.length === 0 && (
              <div className="py-3 text-xs text-slate-500 dark:text-slate-400">
                Add at least one campus and department to allocate classes.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Role Management & Bulk Student Enrollment */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Teacher &amp; Student Role Management
            </h3>
          </div>
          <form onSubmit={handleUpsertMemberSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                disabled={!canManageDeptsAndRoles}
                value={memberUid}
                onChange={(e) => setMemberUid(e.target.value)}
                placeholder="User ID (e.g. tchr_ade)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
              <input
                type="text"
                required
                disabled={!canManageDeptsAndRoles}
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Full Name"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                disabled={!canManageDeptsAndRoles}
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="Email (optional)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
              <select
                disabled={!canManageDeptsAndRoles}
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as SchoolMemberRole)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option
                    key={r.value}
                    value={r.value}
                    disabled={r.value === 'school_admin' && actorRole !== 'school_admin'}
                  >
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                disabled={!canManageDeptsAndRoles}
                value={memberCampusId}
                onChange={(e) => setMemberCampusId(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">Any / All Campuses</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                disabled={!canManageDeptsAndRoles}
                value={memberDeptId}
                onChange={(e) => setMemberDeptId(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">Any / All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={!canManageDeptsAndRoles}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Assign Member Role</span>
            </button>
          </form>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
            {members.map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {m.displayName}{' '}
                    <span className="font-mono text-slate-500 dark:text-slate-400">({m.uid})</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {m.email || 'No email'} · via {m.enrolledVia}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                  {m.schoolRole}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Bulk Student Enrollment */}
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Bulk Student &amp; Faculty CSV Enrollment
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Paste lines formatted as <code className="font-mono">Full Name, UID, Email, Role</code>.
            Existing school members update idempotently without leaking across schools.
          </p>
          <form onSubmit={handleBulkSubmit} className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <select
                disabled={!canManageDeptsAndRoles}
                value={bulkCampusId}
                onChange={(e) => setBulkCampusId(e.target.value)}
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
                disabled={!canManageDeptsAndRoles}
                value={bulkDeptId}
                onChange={(e) => setBulkDeptId(e.target.value)}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">All Depts</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                disabled={!canManageDeptsAndRoles}
                value={bulkDefaultRole}
                onChange={(e) => setBulkDefaultRole(e.target.value as SchoolMemberRole)}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="student">Default: Student</option>
                <option value="teacher">Default: Teacher</option>
                <option value="department_head">Default: Dept Head</option>
              </select>
            </div>
            <textarea
              rows={6}
              disabled={!canManageDeptsAndRoles}
              value={bulkCsvText}
              onChange={(e) => setBulkCsvText(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!canManageDeptsAndRoles}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Run Bulk School Enrollment</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
