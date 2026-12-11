import http from 'node:http';
import express from 'express';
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
  listAuthorizedSchoolResources,
  listAuthorizedSchools,
  recordSchoolAssessmentResult,
  shareSchoolResource,
  updateSchoolBranding,
  upsertSchoolMember,
} from '../utils/schoolSystemEngine';
import { createSchoolSystemRouter } from '../../server/routes/schoolSystemRoutes';
import type { QuizResponse } from '../types/quiz';

function createSampleQuiz(title = 'School Benchmark Quiz'): QuizResponse {
  return {
    app_name: 'Quiz Me!',
    persona: 'Teacher',
    quiz_title: title,
    summary: 'Institutional assessment checkpoint.',
    subject: 'Physics',
    questions: [
      {
        id: 1,
        type: 'multiple_choice',
        question: 'What is the SI unit of energy?',
        options: ['Newton', 'Joule', 'Watt', 'Pascal'],
        correct_answer: 'Joule',
        explanation: 'Work and energy are measured in Joules.',
        topic: 'Mechanics',
        gamified_feedback: { success_quote: 'Correct!', hint: 'Named after James Joule.' },
      },
    ],
  };
}

export async function runPhase17SchoolSystemTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  const assert = (name: string, cond: boolean, detail?: string) => {
    if (cond) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] Phase17: ${name}${detail ? ` — ${detail}` : ''}`);
    }
  };

  const assertThrows = (name: string, fn: () => unknown) => {
    try {
      fn();
      failed++;
      console.error(`  [FAIL] Phase17: ${name} — Expected error to be thrown`);
    } catch {
      passed++;
    }
  };

  console.log('\n--- Running Phase 17: School & Institutional Learning System Tests ---');

  // 1. Multi-School Provisioning & Strict Isolation
  let state = createEmptySchoolSystemState();
  const sA = createSchoolWorkspace(state, {
    name: 'Oakridge Academy',
    academicYear: '2026/2027',
    examBoard: 'Cambridge_IGCSE',
    principalUid: 'principal_a',
    principalName: 'Dr. Alice Principal',
    branding: {
      monogram: 'OKA',
      primaryColor: '#1e3a8a',
      tagline: 'Precision & Inquiry',
    },
  });
  state = sA.state;

  const sB = createSchoolWorkspace(state, {
    name: 'Crestview High',
    academicYear: '2026/2027',
    examBoard: 'WAEC',
    principalUid: 'principal_b',
    principalName: 'Mr. Bob Principal',
    branding: {
      monogram: 'CVH',
      primaryColor: '#065f46',
    },
  });
  state = sB.state;

  assert(
    'Principal A sees only Oakridge Academy',
    listAuthorizedSchools(state, 'principal_a').length === 1 &&
      listAuthorizedSchools(state, 'principal_a')[0].id === sA.school.id
  );
  assert(
    'Principal B sees only Crestview High',
    listAuthorizedSchools(state, 'principal_b').length === 1 &&
      listAuthorizedSchools(state, 'principal_b')[0].id === sB.school.id
  );

  // Cross-school attacks must be blocked
  assertThrows('Cross-school branding mutation blocked', () =>
    updateSchoolBranding(state, sA.school.id, 'principal_b', { tagline: 'Hacked' })
  );
  assertThrows('Cross-school campus creation blocked', () =>
    addSchoolCampus(state, {
      schoolId: sA.school.id,
      actorUid: 'principal_b',
      name: 'Rogue Campus',
      location: 'Nowhere',
    })
  );
  assertThrows('Cross-school dashboard access blocked', () =>
    computeSchoolPerformanceDashboard(state, sA.school.id, 'principal_b')
  );
  assertThrows('Cross-school data export blocked', () =>
    exportSchoolDataPackageJson(state, sA.school.id, 'principal_b')
  );

  // 2. Multi-Campus & Department Hierarchy
  const cNorth = addSchoolCampus(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    name: 'North Campus',
    code: 'NRTH',
    location: 'London North',
    maxCapacity: 800,
  });
  state = cNorth.state;

  const cSouth = addSchoolCampus(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    name: 'South Campus',
    code: 'STH',
    location: 'London South',
    maxCapacity: 500,
  });
  state = cSouth.state;

  const cOtherSchool = addSchoolCampus(state, {
    schoolId: sB.school.id,
    actorUid: 'principal_b',
    name: 'Crestview Main',
    code: 'CVM',
    location: 'Abuja',
  });
  state = cOtherSchool.state;

  assertThrows('Cannot attach rival school campus to School A department', () =>
    addSchoolDepartment(state, {
      schoolId: sA.school.id,
      actorUid: 'principal_a',
      campusId: cOtherSchool.campus.id,
      name: 'Cross-tenant Dept',
    })
  );

  const deptSci = addSchoolDepartment(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    campusId: cNorth.campus.id,
    name: 'Physical Sciences',
    code: 'SCI',
  });
  state = deptSci.state;

  const deptMath = addSchoolDepartment(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    name: 'Mathematics',
    code: 'MTH',
  });
  state = deptMath.state;

  // 3. Role Hierarchy, Privilege Escalation Guard & Bulk CSV Enrollment
  const camAdminRes = upsertSchoolMember(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    uid: 'cam_admin_a',
    displayName: 'Clara CampusAdmin',
    schoolRole: 'campus_admin',
    campusIds: [cNorth.campus.id],
  });
  state = camAdminRes.state;

  assertThrows('campus_admin cannot escalate another user to school_admin', () =>
    upsertSchoolMember(state, {
      schoolId: sA.school.id,
      actorUid: 'cam_admin_a',
      uid: 'attacker_u',
      displayName: 'Escalator',
      schoolRole: 'school_admin',
    })
  );

  assertThrows('Cannot demote the last active school_admin', () =>
    upsertSchoolMember(state, {
      schoolId: sA.school.id,
      actorUid: 'principal_a',
      uid: 'principal_a',
      displayName: 'Dr. Alice Principal',
      schoolRole: 'teacher',
    })
  );

  const bulkRes = bulkEnrollSchoolStudentsCsv(state, {
    schoolId: sA.school.id,
    actorUid: 'cam_admin_a',
    campusId: cNorth.campus.id,
    departmentId: deptSci.department.id,
    defaultRole: 'student',
    csvLines: [
      'name,uid,email,role',
      'Ada Lovelace,stu_ada,ada@oak.edu,student',
      'Isaac Newton,stu_isaac,isaac@oak.edu,student',
      'Prof. Curie,tchr_curie,curie@oak.edu,teacher',
      ',invalid_empty,,student',
    ].join('\n'),
  });
  state = bulkRes.state;

  assert(
    'Bulk CSV enrolls 3 valid members and skips header + 1 invalid line',
    bulkRes.enrolledCount === 3 && bulkRes.skippedLines === 1
  );

  // Student enrolled in South Campus only for isolation test
  const southStu = upsertSchoolMember(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    uid: 'stu_south',
    displayName: 'South Student',
    schoolRole: 'student',
    campusIds: [cSouth.campus.id],
    departmentIds: [deptMath.department.id],
  });
  state = southStu.state;

  // 4. Subject & Class Allocation
  const allocRes = allocateSubjectClass(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    campusId: cNorth.campus.id,
    departmentId: deptSci.department.id,
    subject: 'Physics',
    className: 'IGCSE-10A',
    leadTeacherUid: 'tchr_curie',
    studentUids: ['stu_ada', 'stu_isaac', 'nonexistent_rival_uid'],
    maxSeats: 35,
  });
  state = allocRes.state;

  assert(
    'Subject allocation excludes non-school members from cohort',
    allocRes.allocation.studentUids.length === 2 &&
      !allocRes.allocation.studentUids.includes('nonexistent_rival_uid')
  );

  // 5. School-wide Assessments, Results & Performance Dashboard
  const asgnRes = createSchoolAssessment(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    title: 'Autumn Term Physics Benchmark',
    subject: 'Physics',
    assessmentType: 'benchmark',
    quizSnapshot: createSampleQuiz('Autumn Term Physics Benchmark'),
    targetCampusIds: [cNorth.campus.id],
    targetDepartmentIds: [deptSci.department.id],
    dueAt: '2027-01-15T23:59:59.000Z',
  });
  state = asgnRes.state;

  state = recordSchoolAssessmentResult(state, {
    schoolId: sA.school.id,
    assessmentId: asgnRes.assessment.id,
    campusId: cNorth.campus.id,
    departmentId: deptSci.department.id,
    studentUid: 'stu_ada',
    studentName: 'Ada Lovelace',
    scoreMarks: 9,
    maxMarks: 10,
  }).state;

  state = recordSchoolAssessmentResult(state, {
    schoolId: sA.school.id,
    assessmentId: asgnRes.assessment.id,
    campusId: cSouth.campus.id,
    departmentId: deptSci.department.id,
    studentUid: 'stu_south',
    studentName: 'South Student',
    scoreMarks: 4,
    maxMarks: 10,
  }).state;

  assertThrows('Student in School B cannot submit result to School A assessment', () =>
    recordSchoolAssessmentResult(state, {
      schoolId: sA.school.id,
      assessmentId: asgnRes.assessment.id,
      campusId: cNorth.campus.id,
      studentUid: 'principal_b',
      studentName: 'Intruder',
      scoreMarks: 10,
      maxMarks: 10,
    })
  );

  const dashA = computeSchoolPerformanceDashboard(state, sA.school.id, 'tchr_curie');
  assert(
    'School dashboard aggregates campus counts and mean/pass metrics accurately',
    dashA.campusCount === 2 &&
      dashA.schoolAverageScorePct === 65 &&
      dashA.schoolPassRatePct === 50
  );

  // 6. Academic Calendar Chronological Ordering
  state = addSchoolCalendarEvent(state, {
    schoolId: sA.school.id,
    actorUid: 'cam_admin_a',
    title: 'Final Exam Window',
    category: 'exam_window',
    startDate: '2027-05-10',
    endDate: '2027-05-24',
  }).state;
  state = addSchoolCalendarEvent(state, {
    schoolId: sA.school.id,
    actorUid: 'cam_admin_a',
    title: 'Term 1 Opening Convocation',
    category: 'term_start',
    startDate: '2026-09-01',
    endDate: '2026-09-01',
  }).state;
  const schoolACal = state.calendarEvents.filter((e) => e.schoolId === sA.school.id);
  assert(
    'Calendar events sort chronologically by startDate',
    schoolACal.length === 2 && schoolACal[0].startDate === '2026-09-01'
  );

  // 7. Controlled Resource Libraries (Visibility & Role Boundaries)
  state = shareSchoolResource(state, {
    schoolId: sA.school.id,
    actorUid: 'tchr_curie',
    title: 'Confidential Marking Guide',
    subject: 'Physics',
    visibility: 'teacher_only',
  }).state;
  state = shareSchoolResource(state, {
    schoolId: sA.school.id,
    actorUid: 'tchr_curie',
    title: 'North Lab Safety Manual',
    subject: 'Physics',
    visibility: 'campus_only',
    campusIds: [cNorth.campus.id],
  }).state;
  state = shareSchoolResource(state, {
    schoolId: sA.school.id,
    actorUid: 'tchr_curie',
    title: 'Student Revision Guide',
    subject: 'Physics',
    visibility: 'school_wide',
  }).state;

  const adaResources = listAuthorizedSchoolResources(state, sA.school.id, 'stu_ada');
  const southResources = listAuthorizedSchoolResources(state, sA.school.id, 'stu_south');
  const teacherResources = listAuthorizedSchoolResources(state, sA.school.id, 'tchr_curie');
  const rivalResources = listAuthorizedSchoolResources(state, sA.school.id, 'principal_b');

  assert(
    'North student sees school_wide + North campus_only, excludes teacher_only',
    adaResources.length === 2 &&
      !adaResources.some((r) => r.visibility === 'teacher_only')
  );
  assert(
    'South student sees school_wide only, excluded from North campus_only and teacher_only',
    southResources.length === 1 && southResources[0].visibility === 'school_wide'
  );
  assert(
    'Teacher sees school_wide + teacher_only + own campus resources',
    teacherResources.length === 3
  );
  assert('Rival school user sees zero School A resources', rivalResources.length === 0);

  // 8. Safe Exports (CSV formula neutralization, HTML XSS escaping, Isolated JSON Bundle)
  state = addSchoolCampus(state, {
    schoolId: sA.school.id,
    actorUid: 'principal_a',
    name: '=CMD("calc") Campus',
    location: '<script>alert(1)</script>',
  }).state;

  const csvOut = generateInstitutionalReportCsv(state, sA.school.id, 'tchr_curie');
  const htmlOut = generateInstitutionalReportHtml(state, sA.school.id, 'tchr_curie');
  const pkgOut = exportSchoolDataPackageJson(state, sA.school.id, 'principal_a');

  assert('CSV neutralizes formula injection prefix', csvOut.includes("'=CMD"));
  assert(
    'HTML report escapes script injection cleanly & embeds institutional branding',
    !htmlOut.includes('<script>alert(1)</script>') &&
      htmlOut.includes('&lt;script&gt;alert(1)&lt;/script&gt;') &&
      htmlOut.includes(sA.school.branding.primaryColor)
  );
  assert(
    'Isolated JSON export contains ONLY School A records (zero Crestview High leakage)',
    pkgOut.school.id === sA.school.id &&
      pkgOut.campuses.every((c) => c.schoolId === sA.school.id) &&
      !pkgOut.campuses.some((c) => c.id === cOtherSchool.campus.id)
  );

  // 9. Express Router Live Isolation & HTTP 401/403 Check
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createSchoolSystemRouter({
      initialState: state,
      persistToDisk: false,
      allowPreviewActorHeader: true,
    })
  );

  await new Promise<void>((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', async () => {
      try {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        const base = `http://127.0.0.1:${port}/api`;

        // Unauthenticated without preview header -> 401
        const unauthRes = await fetch(`${base}/schools/workspace`);
        assert('Unauthenticated /api/schools/workspace rejected with 401', unauthRes.status === 401);

        // Principal B attempting to export School A data -> 403
        const crossRes = await fetch(`${base}/schools/${sA.school.id}/reports/export?format=json`, {
          headers: {
            'X-QuizMe-Preview': 'guest',
            'X-QuizMe-Actor-Id': 'principal_b',
          },
        });
        assert('Cross-school JSON export HTTP blocked with 403', crossRes.status === 403);

        // Student attempting full admin export -> 403
        const stuExportRes = await fetch(
          `${base}/schools/${sA.school.id}/reports/export?format=json`,
          {
            headers: {
              'X-QuizMe-Preview': 'guest',
              'X-QuizMe-Actor-Id': 'stu_ada',
            },
          }
        );
        assert('Student JSON school export blocked with 403', stuExportRes.status === 403);

        // Principal A workspace snapshot -> returns only School A (200)
        const okRes = await fetch(`${base}/schools/workspace`, {
          headers: {
            'X-QuizMe-Preview': 'guest',
            'X-QuizMe-Actor-Id': 'principal_a',
          },
        });
        const okJson = (await okRes.json()) as {
          success: boolean;
          workspace: { schools: Array<{ id: string }> };
        };
        assert(
          'Principal A API snapshot succeeds and contains only School A',
          okRes.status === 200 &&
            okJson.success &&
            okJson.workspace.schools.length === 1 &&
            okJson.workspace.schools[0].id === sA.school.id
        );
      } catch (err) {
        failed++;
        console.error('  [FAIL] Phase17 HTTP router smoke check error:', err);
      } finally {
        server.close(() => resolve());
      }
    });
  });

  console.log(`Phase 17 School System Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
