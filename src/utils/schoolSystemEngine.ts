import type { OrganizationBrandingConfig } from '../types/publishing';
import type { ExamBoard } from '../types/examinerIntelligence';
import type { QuizResponse } from '../types/quiz';
import type {
  SchoolAssessmentResult,
  SchoolAssessmentSchedule,
  SchoolAssessmentType,
  SchoolCalendarCategory,
  SchoolCalendarEvent,
  SchoolCampus,
  SchoolDepartment,
  SchoolMember,
  SchoolMemberRole,
  SchoolPerformanceDashboard,
  SchoolResourceItem,
  SchoolResourceVisibility,
  SchoolSecurityAuditEvent,
  SchoolSubjectAllocation,
  SchoolSystemState,
  SchoolWorkspace,
} from '../types/schoolSystem';
import { escapeCsvCell, escapeHtmlText } from './teacherWorkspaceEngine';

export const SCHOOL_SYSTEM_STORAGE_KEY = 'quizme_phase17_school_system_v1';

const ROLE_LEVEL: Record<SchoolMemberRole, number> = {
  student: 1,
  teacher: 2,
  department_head: 3,
  campus_admin: 4,
  school_admin: 5,
};

function createSchoolId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

function toSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'school'
  );
}

function generateSchoolCode(name: string): string {
  const clean = name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'SCH';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SCH-${clean}-${suffix}`;
}

function appendAudit(
  state: SchoolSystemState,
  entry: Omit<SchoolSecurityAuditEvent, 'id' | 'timestamp'>
): SchoolSecurityAuditEvent[] {
  const next: SchoolSecurityAuditEvent = {
    ...entry,
    id: createSchoolId('saud'),
    timestamp: new Date().toISOString(),
  };
  return [next, ...state.auditLog].slice(0, 250);
}

export function createEmptySchoolSystemState(): SchoolSystemState {
  return {
    version: 1,
    schools: [],
    campuses: [],
    departments: [],
    members: [],
    allocations: [],
    assessments: [],
    results: [],
    calendarEvents: [],
    resources: [],
    auditLog: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadSchoolSystemStateLocally(uid?: string): SchoolSystemState {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return createEmptySchoolSystemState();
  }
  const key = uid ? `${SCHOOL_SYSTEM_STORAGE_KEY}_${uid}` : SCHOOL_SYSTEM_STORAGE_KEY;
  try {
    const raw = localStorage.getItem(key) || localStorage.getItem(SCHOOL_SYSTEM_STORAGE_KEY);
    if (!raw) return createEmptySchoolSystemState();
    const parsed = JSON.parse(raw) as Partial<SchoolSystemState>;
    return {
      ...createEmptySchoolSystemState(),
      ...parsed,
    };
  } catch {
    return createEmptySchoolSystemState();
  }
}

export function saveSchoolSystemStateLocally(state: SchoolSystemState, uid?: string): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  const key = uid ? `${SCHOOL_SYSTEM_STORAGE_KEY}_${uid}` : SCHOOL_SYSTEM_STORAGE_KEY;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // non-blocking quota safeguard
  }
}

// ============================================================================
// Multi-School Tenant Isolation & Role Permission Guards
// ============================================================================

export function getActiveSchoolMembership(
  state: SchoolSystemState,
  schoolId: string,
  uid: string
): SchoolMember | null {
  if (!schoolId || !uid) return null;
  return (
    state.members.find(
      (m) => m.schoolId === schoolId && m.uid === uid && m.status === 'active'
    ) || null
  );
}

export function hasSchoolMinRole(
  member: SchoolMember | null | undefined,
  minRole: SchoolMemberRole
): boolean {
  if (!member || member.status !== 'active') return false;
  return (ROLE_LEVEL[member.schoolRole] || 0) >= (ROLE_LEVEL[minRole] || 99);
}

export function listAuthorizedSchools(state: SchoolSystemState, uid: string): SchoolWorkspace[] {
  if (!uid) return [];
  const memberSchoolIds = new Set(
    state.members.filter((m) => m.uid === uid && m.status === 'active').map((m) => m.schoolId)
  );
  return state.schools.filter((s) => s.principalUid === uid || memberSchoolIds.has(s.id));
}

export function assertSchoolAccess(
  state: SchoolSystemState,
  schoolId: string,
  uid: string,
  minRole: SchoolMemberRole = 'student',
  action = 'access_school'
): SchoolMember {
  const school = state.schools.find((s) => s.id === schoolId);
  if (!school) {
    throw new Error('School workspace not found.');
  }
  const membership = getActiveSchoolMembership(state, schoolId, uid);
  if (!membership) {
    throw new Error(
      `Cross-school isolation block (${action}): user is not an active member of "${school.name}".`
    );
  }
  if (!hasSchoolMinRole(membership, minRole)) {
    throw new Error(
      `Insufficient school permissions for ${action}. Required role: ${minRole}.`
    );
  }
  return membership;
}

export function canAccessSchoolResource(
  state: SchoolSystemState,
  resource: SchoolResourceItem,
  uid: string
): boolean {
  const member = getActiveSchoolMembership(state, resource.schoolId, uid);
  if (!member) return false;
  if (member.schoolRole === 'school_admin') return true;

  if (resource.visibility === 'teacher_only') {
    return hasSchoolMinRole(member, 'teacher');
  }
  if (resource.visibility === 'campus_only') {
    if (resource.campusIds.length === 0) return true;
    return resource.campusIds.some((cid) => member.campusIds.includes(cid));
  }
  if (resource.visibility === 'department_only') {
    if (resource.departmentIds.length === 0) return true;
    return resource.departmentIds.some((did) => member.departmentIds.includes(did));
  }
  return true;
}

// ============================================================================
// 1. School Workspaces & Institutional Branding
// ============================================================================

export function createSchoolWorkspace(
  state: SchoolSystemState,
  input: {
    name: string;
    academicYear?: string;
    examBoard?: ExamBoard;
    orgId?: string;
    institutionWorkspaceId?: string;
    principalUid: string;
    principalName: string;
    principalEmail?: string;
    branding?: Partial<OrganizationBrandingConfig>;
  }
): { state: SchoolSystemState; school: SchoolWorkspace; initialMember: SchoolMember } {
  const name = input.name.trim();
  if (!name) throw new Error('School name is required.');
  if (!input.principalUid) throw new Error('Principal user ID is required.');

  const now = new Date().toISOString();
  const id = createSchoolId('sch');
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase() || 'SCH';

  const school: SchoolWorkspace = {
    id,
    name: name.slice(0, 120),
    slug: toSlug(name),
    schoolCode: generateSchoolCode(name),
    orgId: input.orgId,
    institutionWorkspaceId: input.institutionWorkspaceId,
    principalUid: input.principalUid,
    principalName: input.principalName.trim() || 'Principal Admin',
    academicYear: (input.academicYear || '2026/2027').slice(0, 32),
    examBoard: input.examBoard || 'National_Standard',
    status: 'active',
    isolationMode: 'strict_school',
    branding: {
      organizationName: name.slice(0, 120),
      tagline: input.branding?.tagline?.trim() || 'Institutional Learning & Assessment Portal',
      monogram: (input.branding?.monogram || initials).slice(0, 4).toUpperCase(),
      primaryColor: input.branding?.primaryColor || '#312e81',
      secondaryColor: input.branding?.secondaryColor || '#1e1b4b',
      accentColor: input.branding?.accentColor || '#0ea5e9',
      headerNotice: input.branding?.headerNotice?.trim() || '',
      certificateIssuerTitle:
        input.branding?.certificateIssuerTitle?.trim() || `Office of Academic Affairs · ${name}`,
    },
    createdAt: now,
    updatedAt: now,
  };

  const initialMember: SchoolMember = {
    id: createSchoolId('smem'),
    schoolId: school.id,
    uid: input.principalUid,
    displayName: school.principalName,
    email: input.principalEmail,
    schoolRole: 'school_admin',
    campusIds: [],
    departmentIds: [],
    status: 'active',
    enrolledVia: 'admin_added',
    joinedAt: now,
    updatedAt: now,
  };

  return {
    school,
    initialMember,
    state: {
      ...state,
      schools: [school, ...state.schools],
      members: [initialMember, ...state.members],
      auditLog: appendAudit(state, {
        schoolId: school.id,
        actorUid: input.principalUid,
        action: 'SCHOOL_WORKSPACE_CREATED',
        outcome: 'allowed',
        detail: `Provisioned isolated school workspace "${school.name}".`,
      }),
      updatedAt: now,
    },
  };
}

export function updateSchoolBranding(
  state: SchoolSystemState,
  schoolId: string,
  actorUid: string,
  brandingPatch: Partial<OrganizationBrandingConfig> & { academicYear?: string; name?: string }
): { state: SchoolSystemState; school: SchoolWorkspace } {
  assertSchoolAccess(state, schoolId, actorUid, 'school_admin', 'update_school_branding');
  const now = new Date().toISOString();
  let updatedSchool: SchoolWorkspace | null = null;

  const schools = state.schools.map((s) => {
    if (s.id !== schoolId) return s;
    const nextName = brandingPatch.name?.trim() ? brandingPatch.name.trim().slice(0, 120) : s.name;
    updatedSchool = {
      ...s,
      name: nextName,
      academicYear: brandingPatch.academicYear?.trim() || s.academicYear,
      branding: {
        ...s.branding,
        ...brandingPatch,
        organizationName: brandingPatch.organizationName?.trim() || nextName,
        monogram: (brandingPatch.monogram || s.branding.monogram).slice(0, 4).toUpperCase(),
      },
      updatedAt: now,
    };
    return updatedSchool;
  });

  if (!updatedSchool) throw new Error('School workspace not found.');
  return {
    school: updatedSchool,
    state: {
      ...state,
      schools,
      auditLog: appendAudit(state, {
        schoolId,
        actorUid,
        action: 'SCHOOL_BRANDING_UPDATED',
        outcome: 'allowed',
        detail: `Updated institutional branding for "${(updatedSchool as SchoolWorkspace).name}".`,
      }),
      updatedAt: now,
    },
  };
}

// ============================================================================
// 2. Multiple Campus Management & 3. Department Management
// ============================================================================

export function addSchoolCampus(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    actorUid: string;
    name: string;
    code?: string;
    location: string;
    timezone?: string;
    maxCapacity?: number;
    campusLeadUid?: string;
  }
): { state: SchoolSystemState; campus: SchoolCampus } {
  assertSchoolAccess(state, input.schoolId, input.actorUid, 'school_admin', 'create_campus');
  const name = input.name.trim();
  if (!name) throw new Error('Campus name is required.');
  const now = new Date().toISOString();

  const campus: SchoolCampus = {
    id: createSchoolId('cmp'),
    schoolId: input.schoolId,
    name: name.slice(0, 120),
    code:
      (input.code?.trim() || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5) || 'CMP').toUpperCase(),
    location: input.location.trim().slice(0, 160) || 'Main District',
    timezone: (input.timezone || 'UTC').slice(0, 60),
    campusLeadUid: input.campusLeadUid,
    status: 'active',
    maxCapacity: Math.max(10, Math.min(20_000, Math.round(input.maxCapacity || 600))),
    createdAt: now,
    updatedAt: now,
  };

  return {
    campus,
    state: {
      ...state,
      campuses: [...state.campuses, campus],
      auditLog: appendAudit(state, {
        schoolId: input.schoolId,
        actorUid: input.actorUid,
        action: 'CAMPUS_ADDED',
        outcome: 'allowed',
        detail: `Added campus "${campus.name}" (${campus.code}).`,
      }),
      updatedAt: now,
    },
  };
}

export function addSchoolDepartment(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    actorUid: string;
    campusId?: string;
    name: string;
    code?: string;
    headTeacherUid?: string;
    description?: string;
  }
): { state: SchoolSystemState; department: SchoolDepartment } {
  assertSchoolAccess(state, input.schoolId, input.actorUid, 'campus_admin', 'create_department');
  const name = input.name.trim();
  if (!name) throw new Error('Department name is required.');

  if (
    input.campusId &&
    !state.campuses.some((c) => c.id === input.campusId && c.schoolId === input.schoolId)
  ) {
    throw new Error('Campus does not belong to this school.');
  }

  const now = new Date().toISOString();
  const department: SchoolDepartment = {
    id: createSchoolId('dept'),
    schoolId: input.schoolId,
    campusId: input.campusId || undefined,
    name: name.slice(0, 120),
    code: (input.code?.trim() || name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5) || 'DEP').toUpperCase(),
    headTeacherUid: input.headTeacherUid,
    description: (input.description || '').trim().slice(0, 400),
    createdAt: now,
    updatedAt: now,
  };

  return {
    department,
    state: {
      ...state,
      departments: [...state.departments, department],
      auditLog: appendAudit(state, {
        schoolId: input.schoolId,
        actorUid: input.actorUid,
        action: 'DEPARTMENT_ADDED',
        outcome: 'allowed',
        detail: `Created department "${department.name}" (${department.code}).`,
      }),
      updatedAt: now,
    },
  };
}

// ============================================================================
// 7. Teacher & Student Role Management + 11. Bulk Student Enrollment
// ============================================================================

export function upsertSchoolMember(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    actorUid: string;
    uid: string;
    displayName: string;
    email?: string;
    schoolRole: SchoolMemberRole;
    campusIds?: string[];
    departmentIds?: string[];
    enrolledVia?: SchoolMember['enrolledVia'];
  }
): { state: SchoolSystemState; member: SchoolMember } {
  const actorMember = assertSchoolAccess(
    state,
    input.schoolId,
    input.actorUid,
    'campus_admin',
    'manage_school_members'
  );

  // Campus admins cannot promote users to school_admin
  if (input.schoolRole === 'school_admin' && actorMember.schoolRole !== 'school_admin') {
    throw new Error('Only a school_admin may assign the school_admin role.');
  }

  const validCampusIds = new Set(
    state.campuses.filter((c) => c.schoolId === input.schoolId).map((c) => c.id)
  );
  const validDeptIds = new Set(
    state.departments.filter((d) => d.schoolId === input.schoolId).map((d) => d.id)
  );

  const scopedCampuses = (input.campusIds || []).filter((cid) => validCampusIds.has(cid));
  const scopedDepts = (input.departmentIds || []).filter((did) => validDeptIds.has(did));

  const now = new Date().toISOString();
  const existing = state.members.find(
    (m) => m.schoolId === input.schoolId && m.uid === input.uid.trim()
  );

  // Prevent demoting the last active school_admin
  if (
    existing &&
    existing.schoolRole === 'school_admin' &&
    input.schoolRole !== 'school_admin'
  ) {
    const adminCount = state.members.filter(
      (m) =>
        m.schoolId === input.schoolId &&
        m.schoolRole === 'school_admin' &&
        m.status === 'active'
    ).length;
    if (adminCount <= 1) {
      throw new Error('Cannot demote the last active school administrator.');
    }
  }

  if (existing) {
    const updated: SchoolMember = {
      ...existing,
      displayName: input.displayName.trim() || existing.displayName,
      email: input.email !== undefined ? input.email.trim() || undefined : existing.email,
      schoolRole: input.schoolRole,
      campusIds: input.campusIds !== undefined ? scopedCampuses : existing.campusIds,
      departmentIds: input.departmentIds !== undefined ? scopedDepts : existing.departmentIds,
      status: 'active',
      updatedAt: now,
    };
    return {
      member: updated,
      state: {
        ...state,
        members: state.members.map((m) => (m.id === existing.id ? updated : m)),
        auditLog: appendAudit(state, {
          schoolId: input.schoolId,
          actorUid: input.actorUid,
          action: 'SCHOOL_MEMBER_UPDATED',
          outcome: 'allowed',
          detail: `Assigned ${updated.displayName} (${updated.schoolRole}).`,
        }),
        updatedAt: now,
      },
    };
  }

  const member: SchoolMember = {
    id: createSchoolId('smem'),
    schoolId: input.schoolId,
    uid: input.uid.trim(),
    displayName: input.displayName.trim() || 'School Member',
    email: input.email?.trim() || undefined,
    schoolRole: input.schoolRole,
    campusIds: scopedCampuses,
    departmentIds: scopedDepts,
    status: 'active',
    enrolledVia: input.enrolledVia || 'admin_added',
    joinedAt: now,
    updatedAt: now,
  };

  return {
    member,
    state: {
      ...state,
      members: [...state.members, member],
      auditLog: appendAudit(state, {
        schoolId: input.schoolId,
        actorUid: input.actorUid,
        action: 'SCHOOL_MEMBER_ENROLLED',
        outcome: 'allowed',
        detail: `Enrolled ${member.displayName} as ${member.schoolRole}.`,
      }),
      updatedAt: now,
    },
  };
}

export function bulkEnrollSchoolStudentsCsv(
  state: SchoolSystemState,
  params: {
    schoolId: string;
    actorUid: string;
    campusId?: string;
    departmentId?: string;
    defaultRole?: SchoolMemberRole;
    csvLines: string;
  }
): { state: SchoolSystemState; enrolledCount: number; skippedLines: number } {
  const actorMember = assertSchoolAccess(
    state,
    params.schoolId,
    params.actorUid,
    'campus_admin',
    'bulk_enroll'
  );
  const role: SchoolMemberRole = params.defaultRole || 'student';
  if (role === 'school_admin' && actorMember.schoolRole !== 'school_admin') {
    throw new Error('Campus admins cannot bulk-enroll school administrators.');
  }

  const lines = params.csvLines
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let curr = state;
  let enrolledCount = 0;
  let skippedLines = 0;

  for (const line of lines) {
    // Skip obvious CSV header row
    if (line.toLowerCase().startsWith('name,') || line.toLowerCase().startsWith('uid,')) {
      continue;
    }
    const parts = line.split(',').map((p) => p.trim());
    const displayName = parts[0];
    if (!displayName) {
      skippedLines++;
      continue;
    }
    const uid =
      parts[1] ||
      `stu_${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Math.random().toString(36).slice(2, 6)}`;
    const email = parts[2] || undefined;
    const rawLineRole = (parts[3] || '').toLowerCase();
    const rowRole: SchoolMemberRole =
      rawLineRole === 'teacher' || rawLineRole === 'department_head' || rawLineRole === 'campus_admin'
        ? (rawLineRole as SchoolMemberRole)
        : role;

    try {
      const res = upsertSchoolMember(curr, {
        schoolId: params.schoolId,
        actorUid: params.actorUid,
        uid,
        displayName,
        email,
        schoolRole: rowRole,
        campusIds: params.campusId ? [params.campusId] : [],
        departmentIds: params.departmentId ? [params.departmentId] : [],
        enrolledVia: 'bulk_csv',
      });
      curr = res.state;
      enrolledCount++;
    } catch {
      skippedLines++;
    }
  }

  return { state: curr, enrolledCount, skippedLines };
}

// ============================================================================
// 4. Subject & Class Allocation
// ============================================================================

export function allocateSubjectClass(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    actorUid: string;
    campusId: string;
    departmentId: string;
    subject: string;
    className: string;
    academicLevel?: string;
    leadTeacherUid: string;
    teacherClassId?: string;
    studentUids?: string[];
    maxSeats?: number;
  }
): { state: SchoolSystemState; allocation: SchoolSubjectAllocation } {
  assertSchoolAccess(
    state,
    input.schoolId,
    input.actorUid,
    'department_head',
    'allocate_subject_class'
  );

  const campus = state.campuses.find(
    (c) => c.id === input.campusId && c.schoolId === input.schoolId
  );
  if (!campus) throw new Error('Target campus does not belong to this school.');

  const dept = state.departments.find(
    (d) => d.id === input.departmentId && d.schoolId === input.schoolId
  );
  if (!dept) throw new Error('Target department does not belong to this school.');

  const teacherMember = getActiveSchoolMembership(state, input.schoolId, input.leadTeacherUid);
  if (!teacherMember || !hasSchoolMinRole(teacherMember, 'teacher')) {
    throw new Error('Lead teacher must be an active teacher or department lead in this school.');
  }

  const validStudentSet = new Set(
    state.members
      .filter((m) => m.schoolId === input.schoolId && m.status === 'active')
      .map((m) => m.uid)
  );
  const scopedStudents = Array.from(
    new Set((input.studentUids || []).filter((uid) => validStudentSet.has(uid)))
  );

  const now = new Date().toISOString();
  const allocation: SchoolSubjectAllocation = {
    id: createSchoolId('alloc'),
    schoolId: input.schoolId,
    campusId: campus.id,
    departmentId: dept.id,
    subject: input.subject.trim().slice(0, 80) || dept.name,
    className: input.className.trim().slice(0, 120),
    academicLevel: (input.academicLevel || 'Senior Secondary').trim().slice(0, 60),
    leadTeacherUid: teacherMember.uid,
    leadTeacherName: teacherMember.displayName,
    teacherClassId: input.teacherClassId,
    studentUids: scopedStudents,
    maxSeats: Math.max(1, Math.min(500, Math.round(input.maxSeats || 45))),
    createdAt: now,
    updatedAt: now,
  };

  if (!allocation.className) throw new Error('Class name is required for allocation.');

  return {
    allocation,
    state: {
      ...state,
      allocations: [allocation, ...state.allocations],
      auditLog: appendAudit(state, {
        schoolId: input.schoolId,
        actorUid: input.actorUid,
        action: 'SUBJECT_CLASS_ALLOCATED',
        outcome: 'allowed',
        detail: `Allocated ${allocation.className} (${allocation.subject}) at ${campus.name} -> ${teacherMember.displayName}.`,
      }),
      updatedAt: now,
    },
  };
}

// ============================================================================
// 5. School-wide Assessment Management & Results
// ============================================================================

export function createSchoolAssessment(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    actorUid: string;
    title: string;
    subject: string;
    assessmentType: SchoolAssessmentType;
    instructions?: string;
    quizSnapshot: QuizResponse;
    targetCampusIds?: string[];
    targetDepartmentIds?: string[];
    allocationId?: string;
    scheduledStartAt?: string;
    dueAt: string;
    status?: SchoolAssessmentSchedule['status'];
  }
): { state: SchoolSystemState; assessment: SchoolAssessmentSchedule } {
  assertSchoolAccess(
    state,
    input.schoolId,
    input.actorUid,
    'department_head',
    'create_school_assessment'
  );
  if (!input.title.trim()) throw new Error('Assessment title is required.');
  if (!input.quizSnapshot?.questions?.length) {
    throw new Error('School assessment must include at least one question.');
  }

  const validCampusIds = new Set(
    state.campuses.filter((c) => c.schoolId === input.schoolId).map((c) => c.id)
  );
  const validDeptIds = new Set(
    state.departments.filter((d) => d.schoolId === input.schoolId).map((d) => d.id)
  );

  const now = new Date().toISOString();
  const assessment: SchoolAssessmentSchedule = {
    id: createSchoolId('sasgn'),
    schoolId: input.schoolId,
    title: input.title.trim().slice(0, 180),
    subject: input.subject.trim().slice(0, 80) || 'General',
    assessmentType: input.assessmentType || 'benchmark',
    instructions: (input.instructions || '').trim().slice(0, 1200),
    quizSnapshot: input.quizSnapshot,
    targetCampusIds: (input.targetCampusIds || []).filter((id) => validCampusIds.has(id)),
    targetDepartmentIds: (input.targetDepartmentIds || []).filter((id) => validDeptIds.has(id)),
    allocationId: input.allocationId,
    scheduledStartAt: input.scheduledStartAt || now,
    dueAt: input.dueAt,
    status: input.status || 'open',
    createdByUid: input.actorUid,
    createdAt: now,
    updatedAt: now,
  };

  return {
    assessment,
    state: {
      ...state,
      assessments: [assessment, ...state.assessments],
      auditLog: appendAudit(state, {
        schoolId: input.schoolId,
        actorUid: input.actorUid,
        action: 'SCHOOL_ASSESSMENT_PUBLISHED',
        outcome: 'allowed',
        detail: `Scheduled "${assessment.title}" (${assessment.assessmentType}).`,
      }),
      updatedAt: now,
    },
  };
}

export function recordSchoolAssessmentResult(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    assessmentId: string;
    campusId: string;
    departmentId?: string;
    studentUid: string;
    studentName: string;
    scoreMarks: number;
    maxMarks: number;
  }
): { state: SchoolSystemState; result: SchoolAssessmentResult } {
  const studentMember = assertSchoolAccess(
    state,
    input.schoolId,
    input.studentUid,
    'student',
    'record_school_assessment_result'
  );
  const assessment = state.assessments.find(
    (a) => a.id === input.assessmentId && a.schoolId === input.schoolId
  );
  if (!assessment) throw new Error('Assessment not found inside this school.');
  if (assessment.status === 'draft' || assessment.status === 'closed') {
    throw new Error('Assessment is not accepting submissions.');
  }

  const campus = state.campuses.find(
    (c) => c.id === input.campusId && c.schoolId === input.schoolId
  );
  if (!campus) throw new Error('Campus does not belong to this school.');

  const maxMarks = Math.max(1, input.maxMarks);
  const scoreMarks = Math.max(0, Math.min(maxMarks, input.scoreMarks));
  const percentage = Math.round((scoreMarks / maxMarks) * 100);
  const now = new Date().toISOString();

  const result: SchoolAssessmentResult = {
    id: createSchoolId('sres'),
    schoolId: input.schoolId,
    assessmentId: assessment.id,
    campusId: campus.id,
    departmentId: input.departmentId,
    studentUid: studentMember.uid,
    studentName: studentMember.displayName || input.studentName,
    scoreMarks,
    maxMarks,
    percentage,
    submittedAt: now,
  };

  return {
    result,
    state: {
      ...state,
      results: [result, ...state.results],
      updatedAt: now,
    },
  };
}

// ============================================================================
// 6. School Performance Dashboard & 8. School Academic Calendar
// ============================================================================

export function computeSchoolPerformanceDashboard(
  state: SchoolSystemState,
  schoolId: string,
  actorUid: string
): SchoolPerformanceDashboard {
  assertSchoolAccess(state, schoolId, actorUid, 'teacher', 'view_school_dashboard');
  const school = state.schools.find((s) => s.id === schoolId)!;

  const campuses = state.campuses.filter((c) => c.schoolId === schoolId);
  const departments = state.departments.filter((d) => d.schoolId === schoolId);
  const members = state.members.filter((m) => m.schoolId === schoolId && m.status === 'active');
  const allocations = state.allocations.filter((a) => a.schoolId === schoolId);
  const assessments = state.assessments.filter((a) => a.schoolId === schoolId);
  const results = state.results.filter((r) => r.schoolId === schoolId);

  const totalStudents = members.filter((m) => m.schoolRole === 'student').length;
  const totalTeachers = members.filter((m) => hasSchoolMinRole(m, 'teacher')).length;
  const schoolAverageScorePct =
    results.length > 0
      ? Math.round(results.reduce((sum, r) => sum + r.percentage, 0) / results.length)
      : 0;
  const schoolPassRatePct =
    results.length > 0
      ? Math.round((results.filter((r) => r.percentage >= 50).length / results.length) * 100)
      : 0;

  const campusBreakdown = campuses.map((c) => {
    const cResults = results.filter((r) => r.campusId === c.id);
    const cAllocs = allocations.filter((a) => a.campusId === c.id);
    return {
      campusId: c.id,
      campusName: c.name,
      location: c.location,
      studentCount: members.filter(
        (m) => m.schoolRole === 'student' && m.campusIds.includes(c.id)
      ).length,
      teacherCount: members.filter(
        (m) => hasSchoolMinRole(m, 'teacher') && m.campusIds.includes(c.id)
      ).length,
      classAllocationsCount: cAllocs.length,
      submissionsCount: cResults.length,
      averageScorePct:
        cResults.length > 0
          ? Math.round(cResults.reduce((s, r) => s + r.percentage, 0) / cResults.length)
          : 0,
      passRatePct:
        cResults.length > 0
          ? Math.round((cResults.filter((r) => r.percentage >= 50).length / cResults.length) * 100)
          : 0,
    };
  });

  const departmentBreakdown = departments.map((d) => {
    const dAllocs = allocations.filter((a) => a.departmentId === d.id);
    const dResults = results.filter((r) => r.departmentId === d.id);
    return {
      departmentId: d.id,
      departmentName: d.name,
      classAllocationsCount: dAllocs.length,
      submissionsCount: dResults.length,
      averageScorePct:
        dResults.length > 0
          ? Math.round(dResults.reduce((s, r) => s + r.percentage, 0) / dResults.length)
          : 0,
      passRatePct:
        dResults.length > 0
          ? Math.round((dResults.filter((r) => r.percentage >= 50).length / dResults.length) * 100)
          : 0,
    };
  });

  return {
    schoolId: school.id,
    schoolName: school.name,
    academicYear: school.academicYear,
    campusCount: campuses.length,
    departmentCount: departments.length,
    totalStudents,
    totalTeachers,
    totalAllocations: allocations.length,
    totalAssessments: assessments.length,
    totalResults: results.length,
    schoolAverageScorePct,
    schoolPassRatePct,
    campusBreakdown,
    departmentBreakdown,
  };
}

export function addSchoolCalendarEvent(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    actorUid: string;
    campusId?: string;
    title: string;
    category: SchoolCalendarCategory;
    startDate: string;
    endDate: string;
    description?: string;
  }
): { state: SchoolSystemState; event: SchoolCalendarEvent } {
  assertSchoolAccess(state, input.schoolId, input.actorUid, 'campus_admin', 'add_calendar_event');
  if (!input.title.trim()) throw new Error('Calendar event title is required.');

  const now = new Date().toISOString();
  const event: SchoolCalendarEvent = {
    id: createSchoolId('scal'),
    schoolId: input.schoolId,
    campusId: input.campusId || undefined,
    title: input.title.trim().slice(0, 140),
    category: input.category,
    startDate: input.startDate,
    endDate: input.endDate || input.startDate,
    description: (input.description || '').trim().slice(0, 500),
    createdByUid: input.actorUid,
    createdAt: now,
  };

  return {
    event,
    state: {
      ...state,
      calendarEvents: [...state.calendarEvents, event].sort((a, b) =>
        a.startDate.localeCompare(b.startDate)
      ),
      updatedAt: now,
    },
  };
}

// ============================================================================
// 10. School-wide Resource Libraries (Controlled Sharing)
// ============================================================================

export function shareSchoolResource(
  state: SchoolSystemState,
  input: {
    schoolId: string;
    actorUid: string;
    title: string;
    subject: string;
    topic?: string;
    description?: string;
    visibility: SchoolResourceVisibility;
    campusIds?: string[];
    departmentIds?: string[];
    quizPayload?: QuizResponse;
  }
): { state: SchoolSystemState; resource: SchoolResourceItem } {
  const member = assertSchoolAccess(
    state,
    input.schoolId,
    input.actorUid,
    'teacher',
    'share_school_resource'
  );
  if (!input.title.trim()) throw new Error('Resource title is required.');

  const validCampusIds = new Set(
    state.campuses.filter((c) => c.schoolId === input.schoolId).map((c) => c.id)
  );
  const validDeptIds = new Set(
    state.departments.filter((d) => d.schoolId === input.schoolId).map((d) => d.id)
  );

  const now = new Date().toISOString();
  const resource: SchoolResourceItem = {
    id: createSchoolId('sreslib'),
    schoolId: input.schoolId,
    title: input.title.trim().slice(0, 160),
    subject: input.subject.trim().slice(0, 80) || 'General',
    topic: (input.topic || 'Curriculum Resource').trim().slice(0, 120),
    description: (input.description || '').trim().slice(0, 600),
    visibility: input.visibility,
    campusIds: (input.campusIds || []).filter((cid) => validCampusIds.has(cid)),
    departmentIds: (input.departmentIds || []).filter((did) => validDeptIds.has(did)),
    quizPayload: input.quizPayload,
    sharedByUid: member.uid,
    sharedByName: member.displayName,
    approvedByAdmin: hasSchoolMinRole(member, 'department_head'),
    createdAt: now,
    updatedAt: now,
  };

  return {
    resource,
    state: {
      ...state,
      resources: [resource, ...state.resources],
      updatedAt: now,
    },
  };
}

export function listAuthorizedSchoolResources(
  state: SchoolSystemState,
  schoolId: string,
  uid: string
): SchoolResourceItem[] {
  const member = getActiveSchoolMembership(state, schoolId, uid);
  if (!member) return [];
  return state.resources.filter(
    (r) => r.schoolId === schoolId && canAccessSchoolResource(state, r, uid)
  );
}

// ============================================================================
// 9. Institutional Reports & 12. School Data Export (Isolated Single-Tenant)
// ============================================================================

export function generateInstitutionalReportCsv(
  state: SchoolSystemState,
  schoolId: string,
  actorUid: string
): string {
  const dashboard = computeSchoolPerformanceDashboard(state, schoolId, actorUid);
  const school = state.schools.find((s) => s.id === schoolId)!;

  const header = [
    'School',
    'Academic Year',
    'Campus',
    'Location',
    'Students',
    'Teachers',
    'Class Allocations',
    'Assessment Results',
    'Average Score (%)',
    'Pass Rate (%)',
  ];

  const rows: string[][] = [
    header,
    ...dashboard.campusBreakdown.map((c) => [
      school.name,
      school.academicYear,
      c.campusName,
      c.location,
      String(c.studentCount),
      String(c.teacherCount),
      String(c.classAllocationsCount),
      String(c.submissionsCount),
      String(c.averageScorePct),
      String(c.passRatePct),
    ]),
  ];

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

export function generateInstitutionalReportHtml(
  state: SchoolSystemState,
  schoolId: string,
  actorUid: string
): string {
  const dashboard = computeSchoolPerformanceDashboard(state, schoolId, actorUid);
  const school = state.schools.find((s) => s.id === schoolId)!;

  const campusRows = dashboard.campusBreakdown
    .map(
      (c) => `<tr>
        <td>${escapeHtmlText(c.campusName)}</td>
        <td>${escapeHtmlText(c.location)}</td>
        <td>${c.studentCount}</td>
        <td>${c.teacherCount}</td>
        <td>${c.classAllocationsCount}</td>
        <td>${c.averageScorePct}%</td>
        <td>${c.passRatePct}%</td>
      </tr>`
    )
    .join('');

  const deptRows = dashboard.departmentBreakdown
    .map(
      (d) => `<tr>
        <td>${escapeHtmlText(d.departmentName)}</td>
        <td>${d.classAllocationsCount}</td>
        <td>${d.submissionsCount}</td>
        <td>${d.averageScorePct}%</td>
        <td>${d.passRatePct}%</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtmlText(school.name)} — Institutional Academic Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
  .banner { border-radius: 10px; padding: 20px; color: #ffffff; background: ${escapeHtmlText(school.branding.primaryColor)}; margin-bottom: 24px; }
  .banner h1 { margin: 0 0 4px; font-size: 22px; }
  .banner p { margin: 0; font-size: 13px; opacity: 0.92; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
  .kpi-label { font-size: 11px; text-transform: uppercase; color: #64748b; }
  .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 24px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; font-size: 13px; }
  th { background: #f8fafc; font-weight: 600; }
</style>
</head>
<body>
  <div class="banner">
    <h1>[${escapeHtmlText(school.branding.monogram)}] ${escapeHtmlText(school.name)}</h1>
    <p>${escapeHtmlText(school.branding.tagline)} · Year ${escapeHtmlText(school.academicYear)} · ${escapeHtmlText(school.branding.certificateIssuerTitle)}</p>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Campuses</div><div class="kpi-val">${dashboard.campusCount}</div></div>
    <div class="kpi"><div class="kpi-label">Active Students</div><div class="kpi-val">${dashboard.totalStudents}</div></div>
    <div class="kpi"><div class="kpi-label">School Mean</div><div class="kpi-val">${dashboard.schoolAverageScorePct}%</div></div>
    <div class="kpi"><div class="kpi-label">School Pass Rate</div><div class="kpi-val">${dashboard.schoolPassRatePct}%</div></div>
  </div>
  <h2>Campus Performance Summary</h2>
  <table>
    <thead><tr><th>Campus</th><th>Location</th><th>Students</th><th>Teachers</th><th>Classes</th><th>Mean</th><th>Pass Rate</th></tr></thead>
    <tbody>${campusRows || '<tr><td colspan="7">No campuses registered</td></tr>'}</tbody>
  </table>
  <h2>Department Breakdown</h2>
  <table>
    <thead><tr><th>Department</th><th>Allocations</th><th>Submissions</th><th>Mean</th><th>Pass Rate</th></tr></thead>
    <tbody>${deptRows || '<tr><td colspan="5">No departments registered</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export function exportSchoolDataPackageJson(
  state: SchoolSystemState,
  schoolId: string,
  actorUid: string
): {
  exportedAt: string;
  school: SchoolWorkspace;
  campuses: SchoolCampus[];
  departments: SchoolDepartment[];
  members: SchoolMember[];
  allocations: SchoolSubjectAllocation[];
  assessments: SchoolAssessmentSchedule[];
  results: SchoolAssessmentResult[];
  calendarEvents: SchoolCalendarEvent[];
  resources: SchoolResourceItem[];
} {
  assertSchoolAccess(state, schoolId, actorUid, 'school_admin', 'export_school_data');
  const school = state.schools.find((s) => s.id === schoolId)!;

  return {
    exportedAt: new Date().toISOString(),
    school,
    campuses: state.campuses.filter((c) => c.schoolId === schoolId),
    departments: state.departments.filter((d) => d.schoolId === schoolId),
    members: state.members.filter((m) => m.schoolId === schoolId && m.status !== 'removed'),
    allocations: state.allocations.filter((a) => a.schoolId === schoolId),
    assessments: state.assessments.filter((a) => a.schoolId === schoolId),
    results: state.results.filter((r) => r.schoolId === schoolId),
    calendarEvents: state.calendarEvents.filter((e) => e.schoolId === schoolId),
    resources: state.resources.filter((r) => r.schoolId === schoolId),
  };
}
