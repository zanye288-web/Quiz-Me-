import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuthOrGuestPreview, type AuthRequest } from '../../src/middleware/auth.ts';
import { sanitizeString, searchRateLimiter } from '../securityMiddleware';
import { asyncHandler } from '../utils/errors';
import {
  addSchoolCalendarEvent,
  addSchoolCampus,
  addSchoolDepartment,
  allocateSubjectClass,
  bulkEnrollSchoolStudentsCsv,
  computeSchoolPerformanceDashboard,
  createEmptySchoolSystemState,
  createSchoolAssessment,
  createSchoolWorkspace,
  exportSchoolDataPackageJson,
  generateInstitutionalReportCsv,
  generateInstitutionalReportHtml,
  getActiveSchoolMembership,
  hasSchoolMinRole,
  listAuthorizedSchoolResources,
  listAuthorizedSchools,
  recordSchoolAssessmentResult,
  shareSchoolResource,
  updateSchoolBranding,
  upsertSchoolMember,
} from '../../src/utils/schoolSystemEngine';
import type {
  SchoolAssessmentType,
  SchoolCalendarCategory,
  SchoolMemberRole,
  SchoolResourceVisibility,
  SchoolSystemState,
} from '../../src/types/schoolSystem';
import type { ExamBoard } from '../../src/types/examinerIntelligence';
import type { QuizResponse } from '../../src/types/quiz';

const STORE_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.join(STORE_DIR, 'school-system.json');

const SCHOOL_ROLES: readonly SchoolMemberRole[] = [
  'student',
  'teacher',
  'department_head',
  'campus_admin',
  'school_admin',
];

const ASSESSMENT_TYPES: readonly SchoolAssessmentType[] = [
  'benchmark',
  'midterm',
  'term_exam',
  'mock_exam',
  'diagnostic',
];

const CALENDAR_CATEGORIES: readonly SchoolCalendarCategory[] = [
  'term_start',
  'term_end',
  'exam_window',
  'holiday',
  'staff_training',
  'parent_conference',
];

const RESOURCE_VISIBILITIES: readonly SchoolResourceVisibility[] = [
  'school_wide',
  'campus_only',
  'department_only',
  'teacher_only',
];

function getActor(
  req: AuthRequest,
  allowPreviewActorHeader = false
): { uid: string; name: string; email?: string } {
  if (req.user?.uid) {
    return {
      uid: req.user.uid,
      name:
        (typeof req.user.name === 'string' && req.user.name) ||
        (typeof req.user.email === 'string' && req.user.email.split('@')[0]) ||
        'School Educator',
      email: typeof req.user.email === 'string' ? req.user.email : undefined,
    };
  }
  if (allowPreviewActorHeader) {
    const headerUid = sanitizeString(req.headers['x-quizme-actor-id'], 128);
    const headerName = sanitizeString(req.headers['x-quizme-actor-name'], 120);
    return {
      uid: headerUid || 'preview_principal',
      name: headerName || 'Preview Principal',
    };
  }
  return {
    uid: 'preview_principal',
    name: 'Preview Principal',
  };
}

function handleSchoolError(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : 'School system request failed.';
  const lower = message.toLowerCase();
  const status =
    lower.includes('isolation block') ||
    lower.includes('insufficient school permissions') ||
    lower.includes('only a school_admin') ||
    lower.includes('campus admins cannot') ||
    lower.includes('unauthorized') ||
    lower.includes('access denied')
      ? 403
      : lower.includes('not found')
      ? 404
      : 400;
  res.status(status).json({ success: false, error: message });
}

function buildScopedSchoolSnapshot(state: SchoolSystemState, actorUid: string) {
  const authorizedSchools = listAuthorizedSchools(state, actorUid);
  const authorizedIds = new Set(authorizedSchools.map((s) => s.id));

  const staffSchoolIds = new Set<string>();
  const adminSchoolIds = new Set<string>();

  for (const s of authorizedSchools) {
    const member = getActiveSchoolMembership(state, s.id, actorUid);
    if (hasSchoolMinRole(member, 'teacher')) {
      staffSchoolIds.add(s.id);
    }
    if (hasSchoolMinRole(member, 'campus_admin')) {
      adminSchoolIds.add(s.id);
    }
  }

  const campuses = state.campuses.filter((c) => authorizedIds.has(c.schoolId));
  const departments = state.departments.filter((d) => authorizedIds.has(d.schoolId));
  const members = state.members.filter((m) => {
    if (!authorizedIds.has(m.schoolId)) return false;
    if (staffSchoolIds.has(m.schoolId)) return true;
    return m.uid === actorUid;
  });
  const allocations = state.allocations.filter((a) => authorizedIds.has(a.schoolId));
  const assessments = state.assessments.filter((a) => authorizedIds.has(a.schoolId));
  const results = state.results.filter((r) => {
    if (!authorizedIds.has(r.schoolId)) return false;
    if (staffSchoolIds.has(r.schoolId)) return true;
    return r.studentUid === actorUid;
  });
  const calendarEvents = state.calendarEvents.filter((e) => authorizedIds.has(e.schoolId));
  const resources = authorizedSchools.flatMap((s) =>
    listAuthorizedSchoolResources(state, s.id, actorUid)
  );
  const auditLog = state.auditLog.filter((evt) => adminSchoolIds.has(evt.schoolId));

  return {
    schools: authorizedSchools,
    campuses,
    departments,
    members,
    allocations,
    assessments,
    results,
    calendarEvents,
    resources,
    auditLog,
  };
}

const createSchoolSchema = z.object({
  name: z.string().min(2).max(120),
  academicYear: z.string().max(32).optional(),
  examBoard: z.string().max(40).optional(),
  orgId: z.string().max(128).optional(),
  institutionWorkspaceId: z.string().max(128).optional(),
  branding: z
    .object({
      tagline: z.string().max(160).optional(),
      monogram: z.string().max(4).optional(),
      primaryColor: z.string().max(24).optional(),
      secondaryColor: z.string().max(24).optional(),
      accentColor: z.string().max(24).optional(),
      headerNotice: z.string().max(240).optional(),
      certificateIssuerTitle: z.string().max(140).optional(),
    })
    .optional(),
});

const brandingPatchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  academicYear: z.string().max(32).optional(),
  organizationName: z.string().max(120).optional(),
  tagline: z.string().max(160).optional(),
  monogram: z.string().max(4).optional(),
  primaryColor: z.string().max(24).optional(),
  secondaryColor: z.string().max(24).optional(),
  accentColor: z.string().max(24).optional(),
  headerNotice: z.string().max(240).optional(),
  certificateIssuerTitle: z.string().max(140).optional(),
});

const campusSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().max(16).optional(),
  location: z.string().min(1).max(160),
  timezone: z.string().max(60).optional(),
  maxCapacity: z.number().int().min(10).max(20000).optional(),
  campusLeadUid: z.string().max(128).optional(),
});

const departmentSchema = z.object({
  campusId: z.string().max(128).optional(),
  name: z.string().min(2).max(120),
  code: z.string().max(16).optional(),
  headTeacherUid: z.string().max(128).optional(),
  description: z.string().max(400).optional(),
});

const memberSchema = z.object({
  uid: z.string().min(1).max(128),
  displayName: z.string().min(1).max(120),
  email: z.string().max(160).optional(),
  schoolRole: z.enum(['student', 'teacher', 'department_head', 'campus_admin', 'school_admin']),
  campusIds: z.array(z.string().max(128)).optional(),
  departmentIds: z.array(z.string().max(128)).optional(),
});

const bulkEnrollSchema = z.object({
  campusId: z.string().max(128).optional(),
  departmentId: z.string().max(128).optional(),
  defaultRole: z.enum(['student', 'teacher', 'department_head', 'campus_admin', 'school_admin']).optional(),
  csvLines: z.string().min(1).max(100_000),
});

const allocationSchema = z.object({
  campusId: z.string().min(1).max(128),
  departmentId: z.string().min(1).max(128),
  subject: z.string().min(1).max(80),
  className: z.string().min(1).max(120),
  academicLevel: z.string().max(60).optional(),
  leadTeacherUid: z.string().min(1).max(128),
  teacherClassId: z.string().max(128).optional(),
  studentUids: z.array(z.string().max(128)).optional(),
  maxSeats: z.number().int().min(1).max(500).optional(),
});

const calendarSchema = z.object({
  campusId: z.string().max(128).optional(),
  title: z.string().min(2).max(140),
  category: z.enum([
    'term_start',
    'term_end',
    'exam_window',
    'holiday',
    'staff_training',
    'parent_conference',
  ]),
  startDate: z.string().min(4).max(32),
  endDate: z.string().max(32).optional(),
  description: z.string().max(500).optional(),
});

const resourceSchema = z.object({
  title: z.string().min(2).max(160),
  subject: z.string().min(1).max(80),
  topic: z.string().max(120).optional(),
  description: z.string().max(600).optional(),
  visibility: z.enum(['school_wide', 'campus_only', 'department_only', 'teacher_only']),
  campusIds: z.array(z.string().max(128)).optional(),
  departmentIds: z.array(z.string().max(128)).optional(),
  quizPayload: z.any().optional(),
});

export function createSchoolSystemRouter(options?: {
  initialState?: SchoolSystemState;
  persistToDisk?: boolean;
  allowPreviewActorHeader?: boolean;
}) {
  const router = Router();
  const persistToDisk = options?.persistToDisk ?? true;
  const allowPreviewActorHeader = Boolean(options?.allowPreviewActorHeader);
  let cachedState: SchoolSystemState | null = options?.initialState ?? null;
  const resolveActor = (req: AuthRequest) => getActor(req, allowPreviewActorHeader);

  function loadStore(): SchoolSystemState {
    if (cachedState) return cachedState;
    if (persistToDisk) {
      try {
        if (fs.existsSync(STORE_PATH)) {
          const raw = fs.readFileSync(STORE_PATH, 'utf8');
          const parsed = JSON.parse(raw) as Partial<SchoolSystemState>;
          cachedState = {
            ...createEmptySchoolSystemState(),
            ...parsed,
          };
          return cachedState;
        }
      } catch {
        // ignore corrupt or missing file
      }
    }
    cachedState = createEmptySchoolSystemState();
    return cachedState;
  }

  function saveStore(nextState: SchoolSystemState): void {
    cachedState = nextState;
    if (!persistToDisk) return;
    try {
      fs.mkdirSync(STORE_DIR, { recursive: true });
      fs.writeFileSync(STORE_PATH, JSON.stringify(nextState, null, 2), 'utf8');
    } catch {
      // non-blocking persistence fallback
    }
  }

  // 1. Authorized Multi-School Snapshot (strictly scoped by school membership & role)
  router.get(
    '/schools/workspace',
    requireAuthOrGuestPreview,
    searchRateLimiter,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const actor = resolveActor(req);
      const state = loadStore();
      res.json({
        success: true,
        actorId: actor.uid,
        workspace: buildScopedSchoolSnapshot(state, actor.uid),
      });
    })
  );

  // 2. Provision Isolated School Workspace
  router.post(
    '/schools',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = createSchoolSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid school payload.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const state = loadStore();
        const created = createSchoolWorkspace(state, {
          name: parsed.data.name,
          academicYear: parsed.data.academicYear,
          examBoard: (parsed.data.examBoard as ExamBoard) || 'National_Standard',
          orgId: parsed.data.orgId,
          institutionWorkspaceId: parsed.data.institutionWorkspaceId,
          principalUid: actor.uid,
          principalName: actor.name,
          principalEmail: actor.email,
          branding: parsed.data.branding,
        });
        saveStore(created.state);
        res.status(201).json({
          success: true,
          school: created.school,
          initialMember: created.initialMember,
        });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 3. Institutional Branding Update (school_admin only)
  router.patch(
    '/schools/:schoolId/branding',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = brandingPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ success: false, error: 'Invalid institutional branding payload.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const updated = updateSchoolBranding(state, schoolId, actor.uid, parsed.data);
        saveStore(updated.state);
        res.json({ success: true, school: updated.school });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 4. Multiple Campus Management (school_admin only)
  router.post(
    '/schools/:schoolId/campuses',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = campusSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid campus payload.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const created = addSchoolCampus(state, {
          schoolId,
          actorUid: actor.uid,
          ...parsed.data,
        });
        saveStore(created.state);
        res.status(201).json({ success: true, campus: created.campus });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 5. Department Management (campus_admin+)
  router.post(
    '/schools/:schoolId/departments',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = departmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid department payload.',
        });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const created = addSchoolDepartment(state, {
          schoolId,
          actorUid: actor.uid,
          ...parsed.data,
        });
        saveStore(created.state);
        res.status(201).json({ success: true, department: created.department });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 6. Teacher & Student Role Management (campus_admin+; blocks promoting school_admin unless school_admin)
  router.post(
    '/schools/:schoolId/members',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = memberSchema.safeParse(req.body);
      if (!parsed.success || !SCHOOL_ROLES.includes(parsed.data.schoolRole)) {
        res.status(400).json({ success: false, error: 'Invalid school member role payload.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const updated = upsertSchoolMember(state, {
          schoolId,
          actorUid: actor.uid,
          ...parsed.data,
        });
        saveStore(updated.state);
        res.status(201).json({ success: true, member: updated.member });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 7. Bulk Student Enrollment (CSV)
  router.post(
    '/schools/:schoolId/members/bulk',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = bulkEnrollSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ success: false, error: 'Invalid bulk enrollment CSV payload.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const enrolled = bulkEnrollSchoolStudentsCsv(state, {
          schoolId,
          actorUid: actor.uid,
          campusId: parsed.data.campusId,
          departmentId: parsed.data.departmentId,
          defaultRole: parsed.data.defaultRole,
          csvLines: parsed.data.csvLines,
        });
        saveStore(enrolled.state);
        res.status(201).json({
          success: true,
          enrolledCount: enrolled.enrolledCount,
          skippedLines: enrolled.skippedLines,
        });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 8. Subject & Class Allocation (department_head+)
  router.post(
    '/schools/:schoolId/allocations',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = allocationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message || 'Invalid class allocation payload.',
        });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const allocated = allocateSubjectClass(state, {
          schoolId,
          actorUid: actor.uid,
          ...parsed.data,
        });
        saveStore(allocated.state);
        res.status(201).json({ success: true, allocation: allocated.allocation });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 9. School-wide Assessments & Results
  router.post(
    '/schools/:schoolId/assessments',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const title = sanitizeString(req.body?.title, 180);
      const subject = sanitizeString(req.body?.subject, 80, 'General');
      const rawType = sanitizeString(req.body?.assessmentType, 40, 'benchmark') as SchoolAssessmentType;
      const assessmentType = ASSESSMENT_TYPES.includes(rawType) ? rawType : 'benchmark';
      const dueAt = sanitizeString(req.body?.dueAt, 64, new Date(Date.now() + 7 * 86400_000).toISOString());
      const quizSnapshot = req.body?.quizSnapshot as QuizResponse | undefined;
      if (!title || !quizSnapshot?.questions?.length) {
        res.status(400).json({ success: false, error: 'Assessment title and questions are required.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const created = createSchoolAssessment(state, {
          schoolId,
          actorUid: actor.uid,
          title,
          subject,
          assessmentType,
          instructions: sanitizeString(req.body?.instructions, 1200, ''),
          quizSnapshot,
          targetCampusIds: Array.isArray(req.body?.targetCampusIds) ? req.body.targetCampusIds : [],
          targetDepartmentIds: Array.isArray(req.body?.targetDepartmentIds)
            ? req.body.targetDepartmentIds
            : [],
          allocationId: req.body?.allocationId ? sanitizeString(req.body.allocationId, 128) : undefined,
          dueAt,
        });
        saveStore(created.state);
        res.status(201).json({ success: true, assessment: created.assessment });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  router.post(
    '/schools/:schoolId/assessments/:assessmentId/results',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const campusId = sanitizeString(req.body?.campusId, 128);
      const scoreMarks = Number(req.body?.scoreMarks ?? 0);
      const maxMarks = Number(req.body?.maxMarks ?? 1);
      if (!campusId || !Number.isFinite(scoreMarks) || !Number.isFinite(maxMarks)) {
        res.status(400).json({ success: false, error: 'Campus ID, scoreMarks, and maxMarks are required.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const assessmentId = sanitizeString(req.params.assessmentId, 128);
        const state = loadStore();
        const recorded = recordSchoolAssessmentResult(state, {
          schoolId,
          assessmentId,
          campusId,
          departmentId: req.body?.departmentId ? sanitizeString(req.body.departmentId, 128) : undefined,
          studentUid: actor.uid,
          studentName: actor.name,
          scoreMarks,
          maxMarks,
        });
        saveStore(recorded.state);
        res.status(201).json({ success: true, result: recorded.result });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 10. School Performance Dashboard (teacher+)
  router.get(
    '/schools/:schoolId/dashboard',
    requireAuthOrGuestPreview,
    searchRateLimiter,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const dashboard = computeSchoolPerformanceDashboard(state, schoolId, actor.uid);
        res.json({ success: true, dashboard });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 11. School Academic Calendar (campus_admin+)
  router.post(
    '/schools/:schoolId/calendar',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = calendarSchema.safeParse(req.body);
      if (!parsed.success || !CALENDAR_CATEGORIES.includes(parsed.data.category)) {
        res.status(400).json({ success: false, error: 'Invalid calendar event payload.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const added = addSchoolCalendarEvent(state, {
          schoolId,
          actorUid: actor.uid,
          campusId: parsed.data.campusId,
          title: parsed.data.title,
          category: parsed.data.category,
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate || parsed.data.startDate,
          description: parsed.data.description,
        });
        saveStore(added.state);
        res.status(201).json({ success: true, event: added.event });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 12. School-wide Resource Library (teacher+; respects visibility scoping on read)
  router.post(
    '/schools/:schoolId/resources',
    requireAuthOrGuestPreview,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      const parsed = resourceSchema.safeParse(req.body);
      if (!parsed.success || !RESOURCE_VISIBILITIES.includes(parsed.data.visibility)) {
        res.status(400).json({ success: false, error: 'Invalid school resource payload.' });
        return;
      }
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const state = loadStore();
        const shared = shareSchoolResource(state, {
          schoolId,
          actorUid: actor.uid,
          ...parsed.data,
        });
        saveStore(shared.state);
        res.status(201).json({ success: true, resource: shared.resource });
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  // 13. Institutional Reports & Isolated Single-School Data Export
  router.get(
    '/schools/:schoolId/reports/export',
    requireAuthOrGuestPreview,
    searchRateLimiter,
    asyncHandler(async (req: AuthRequest, res: Response) => {
      try {
        const actor = resolveActor(req);
        const schoolId = sanitizeString(req.params.schoolId, 128);
        const format = sanitizeString(req.query.format, 16, 'csv').toLowerCase();
        const state = loadStore();

        if (format === 'json') {
          const pkg = exportSchoolDataPackageJson(state, schoolId, actor.uid);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.json({ success: true, package: pkg });
          return;
        }

        if (format === 'html') {
          const html = generateInstitutionalReportHtml(state, schoolId, actor.uid);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.send(html);
          return;
        }

        const csv = generateInstitutionalReportCsv(state, schoolId, actor.uid);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.send(csv);
      } catch (err) {
        handleSchoolError(res, err);
      }
    })
  );

  return router;
}

export const schoolSystemRoutes = createSchoolSystemRouter();
