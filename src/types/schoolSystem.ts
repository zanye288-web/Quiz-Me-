import type { QuizResponse } from './quiz';
import type { OrganizationBrandingConfig } from './publishing';
import type { ExamBoard } from './examinerIntelligence';

export type SchoolMemberRole =
  | 'school_admin'
  | 'campus_admin'
  | 'department_head'
  | 'teacher'
  | 'student';

export type SchoolResourceVisibility =
  | 'school_wide'
  | 'campus_only'
  | 'department_only'
  | 'teacher_only';

export type SchoolAssessmentType =
  | 'term_exam'
  | 'midterm'
  | 'benchmark'
  | 'mock_exam'
  | 'diagnostic';

export type SchoolCalendarCategory =
  | 'term_start'
  | 'term_end'
  | 'exam_window'
  | 'holiday'
  | 'staff_training'
  | 'parent_conference';

export interface SchoolWorkspace {
  id: string;
  name: string;
  slug: string;
  schoolCode: string;
  orgId?: string;
  institutionWorkspaceId?: string;
  principalUid: string;
  principalName: string;
  academicYear: string;
  examBoard: ExamBoard;
  status: 'active' | 'suspended';
  isolationMode: 'strict_school';
  branding: OrganizationBrandingConfig;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolCampus {
  id: string;
  schoolId: string;
  name: string;
  code: string;
  location: string;
  timezone: string;
  campusLeadUid?: string;
  status: 'active' | 'inactive';
  maxCapacity: number;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolDepartment {
  id: string;
  schoolId: string;
  campusId?: string;
  name: string;
  code: string;
  headTeacherUid?: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolMember {
  id: string;
  schoolId: string;
  uid: string;
  displayName: string;
  email?: string;
  schoolRole: SchoolMemberRole;
  campusIds: string[];
  departmentIds: string[];
  status: 'active' | 'suspended' | 'removed';
  enrolledVia: 'admin_added' | 'bulk_csv' | 'invite_code' | 'sso';
  joinedAt: string;
  updatedAt: string;
}

export interface SchoolSubjectAllocation {
  id: string;
  schoolId: string;
  campusId: string;
  departmentId: string;
  subject: string;
  className: string;
  academicLevel: string;
  leadTeacherUid: string;
  leadTeacherName: string;
  teacherClassId?: string;
  studentUids: string[];
  maxSeats: number;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolAssessmentSchedule {
  id: string;
  schoolId: string;
  title: string;
  subject: string;
  assessmentType: SchoolAssessmentType;
  instructions: string;
  quizSnapshot: QuizResponse;
  targetCampusIds: string[];
  targetDepartmentIds: string[];
  allocationId?: string;
  scheduledStartAt: string;
  dueAt: string;
  status: 'draft' | 'scheduled' | 'open' | 'closed';
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolAssessmentResult {
  id: string;
  schoolId: string;
  assessmentId: string;
  campusId: string;
  departmentId?: string;
  studentUid: string;
  studentName: string;
  scoreMarks: number;
  maxMarks: number;
  percentage: number;
  submittedAt: string;
}

export interface SchoolCalendarEvent {
  id: string;
  schoolId: string;
  campusId?: string;
  title: string;
  category: SchoolCalendarCategory;
  startDate: string;
  endDate: string;
  description: string;
  createdByUid: string;
  createdAt: string;
}

export interface SchoolResourceItem {
  id: string;
  schoolId: string;
  title: string;
  subject: string;
  topic: string;
  description: string;
  visibility: SchoolResourceVisibility;
  campusIds: string[];
  departmentIds: string[];
  quizPayload?: QuizResponse;
  sharedByUid: string;
  sharedByName: string;
  approvedByAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolSecurityAuditEvent {
  id: string;
  schoolId?: string;
  actorUid: string;
  action: string;
  outcome: 'allowed' | 'denied_cross_school' | 'denied_role';
  detail: string;
  timestamp: string;
}

export interface SchoolCampusMetrics {
  campusId: string;
  campusName: string;
  location: string;
  studentCount: number;
  teacherCount: number;
  classAllocationsCount: number;
  submissionsCount: number;
  averageScorePct: number;
  passRatePct: number;
}

export interface SchoolDepartmentMetrics {
  departmentId: string;
  departmentName: string;
  classAllocationsCount: number;
  submissionsCount: number;
  averageScorePct: number;
  passRatePct: number;
}

export interface SchoolPerformanceDashboard {
  schoolId: string;
  schoolName: string;
  academicYear: string;
  campusCount: number;
  departmentCount: number;
  totalStudents: number;
  totalTeachers: number;
  totalAllocations: number;
  totalAssessments: number;
  totalResults: number;
  schoolAverageScorePct: number;
  schoolPassRatePct: number;
  campusBreakdown: SchoolCampusMetrics[];
  departmentBreakdown: SchoolDepartmentMetrics[];
}

export interface SchoolSystemState {
  version: number;
  schools: SchoolWorkspace[];
  campuses: SchoolCampus[];
  departments: SchoolDepartment[];
  members: SchoolMember[];
  allocations: SchoolSubjectAllocation[];
  assessments: SchoolAssessmentSchedule[];
  results: SchoolAssessmentResult[];
  calendarEvents: SchoolCalendarEvent[];
  resources: SchoolResourceItem[];
  auditLog: SchoolSecurityAuditEvent[];
  updatedAt: string;
}
