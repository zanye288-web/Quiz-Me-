# Phase 17 — School & Institutional Learning System

## Architecture Overview
Phase 17 expands the institutional foundation into a tenant-isolated multi-school, multi-campus learning management workspace across:
- **Domain Types**: `src/types/schoolSystem.ts`
- **Deterministic Engine**: `src/utils/schoolSystemEngine.ts`
- **Cloud Schema & Rules**: `firebase-blueprint.json` + `firestore.rules` (`/schools/{schoolId}` and subcollections `campuses`, `departments`, `members`, `allocations`, `assessments`, `results`, `calendar_events`, `resources`) + `src/services/firestore.ts`
- **REST API Router**: `server/routes/schoolSystemRoutes.ts` mounted under `/api/v1/schools/*` and `/api/schools/*`
- **UI Workspace**: `src/components/SchoolWorkspaceView.tsx` (`DashboardTab = 'school'`) and modular panels in `src/components/school/`

## Security & Multi-School Isolation Verification
All institutional boundaries are verified across three layers (deterministic state engine, Express API routes, and Firestore security rules):
1. **Strict School Tenant Isolation (`assertSchoolAccess` & `listAuthorizedSchools`)**:
   - Users only view schools where they are the principal owner or hold an active `SchoolMember` record inside that specific `schoolId`.
   - Cross-school writes (branding edits, campus additions, department creation, member updates, assessment submissions) and cross-school reads (dashboards, calendars, isolated JSON exports) throw `Cross-school isolation block` errors and return HTTP `403`.
   - Firestore rules scope all reads and writes on `/schools/{schoolId}/...` using membership documents stored inside `/schools/{schoolId}/members/$(request.auth.uid)`.
2. **Hierarchical Role Permissions & Escalation Guards**:
   - Supported roles: `school_admin` > `campus_admin` > `department_head` > `teacher` > `student`.
   - `campus_admin` users are blocked from promoting themselves or any member to `school_admin`.
   - Demoting the last active `school_admin` is blocked to prevent administrative lockout.
   - Bulk CSV enrollment skips invalid rows cleanly and applies the same escalation checks.
3. **Cross-School Resource & Cohort Boundary Checks**:
   - `addSchoolDepartment` and `allocateSubjectClass` verify that referenced `campusId`, `departmentId`, lead teacher, and student UIDs belong strictly to the target `schoolId`.
   - Controlled resource visibility (`school_wide`, `campus_only`, `department_only`, `teacher_only`) hides `teacher_only` files from students and filters `campus_only` / `department_only` items strictly by member scope.
   - Student API snapshots sanitize peer rosters and peer grades (students see only their own membership and own results).
4. **Safe Export Sanitization & Zero-Leakage Archives**:
   - Institutional CSV reports neutralize spreadsheet formula triggers (`=`, `+`, `-`, `@`) via `escapeCsvCell`.
   - Printable institutional HTML reports escape untrusted strings via `escapeHtmlText` and embed the school's configured `OrganizationBrandingConfig`.
   - Full school JSON exports require `school_admin` and strictly filter all subcollections by `schoolId`.
