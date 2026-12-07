import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Calendar,
  FolderOpen,
  Layers,
  Users,
} from 'lucide-react';
import type { QuizResponse } from '../types/quiz';
import type { ExamBoard } from '../types/examinerIntelligence';
import type { OrganizationBrandingConfig } from '../types/publishing';
import type {
  SchoolAssessmentType,
  SchoolCalendarCategory,
  SchoolMemberRole,
  SchoolResourceVisibility,
  SchoolSystemState,
} from '../types/schoolSystem';
import { useAuth } from '../context/AuthContext';
import {
  addSchoolCalendarEvent,
  addSchoolCampus,
  addSchoolDepartment,
  allocateSubjectClass,
  bulkEnrollSchoolStudentsCsv,
  computeSchoolPerformanceDashboard,
  createSchoolAssessment,
  createSchoolWorkspace,
  exportSchoolDataPackageJson,
  generateInstitutionalReportCsv,
  generateInstitutionalReportHtml,
  getActiveSchoolMembership,
  hasSchoolMinRole,
  listAuthorizedSchoolResources,
  listAuthorizedSchools,
  loadSchoolSystemStateLocally,
  recordSchoolAssessmentResult,
  saveSchoolSystemStateLocally,
  shareSchoolResource,
  updateSchoolBranding,
  upsertSchoolMember,
} from '../utils/schoolSystemEngine';
import {
  loadSchoolsFromFirestore,
  syncSchoolSubdocToFirestore,
  syncSchoolWorkspaceToFirestore,
} from '../services/firestore';
import { SchoolOverviewAndCampusesTab } from './school/SchoolOverviewAndCampusesTab';
import { DepartmentsAllocationsAndRolesTab } from './school/DepartmentsAllocationsAndRolesTab';
import { SchoolAssessmentsAndCalendarTab } from './school/SchoolAssessmentsAndCalendarTab';
import { SchoolResourcesAndExportsTab } from './school/SchoolResourcesAndExportsTab';

export interface SchoolWorkspaceViewProps {
  activeQuiz?: QuizResponse | null;
  savedQuizzes?: QuizResponse[];
  onStartQuiz?: (quiz: QuizResponse) => void;
  onOpenTeacherWorkspace?: () => void;
  onOpenAdminOps?: () => void;
}

type SchoolSubTab = 'overview' | 'structure' | 'assessments' | 'resources';

function triggerBlobDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SchoolWorkspaceView: React.FC<SchoolWorkspaceViewProps> = ({
  activeQuiz = null,
  savedQuizzes = [],
  onStartQuiz,
  onOpenTeacherWorkspace,
  onOpenAdminOps,
}) => {
  const { user, userProfile } = useAuth();
  const actorUid = user?.uid || 'local_principal';
  const actorName = userProfile?.displayName || user?.displayName || 'Principal Educator';
  const actorEmail = user?.email || undefined;

  const [state, setState] = useState<SchoolSystemState>(() =>
    loadSchoolSystemStateLocally(actorUid)
  );
  const [activeTab, setActiveTab] = useState<SchoolSubTab>('overview');
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  const showNotice = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setNotice({ text, tone });
  }, []);

  // Re-hydrate local state & Firestore whenever signed-in user changes
  useEffect(() => {
    setState(loadSchoolSystemStateLocally(actorUid));
    if (!user?.uid) return;
    let cancelled = false;
    void loadSchoolsFromFirestore(user.uid).then((remote) => {
      if (cancelled || !remote) return;
      setState((prev) => {
        const mergeById = <T extends { id: string }>(localArr: T[], remoteArr?: T[]) => {
          const map = new Map<string, T>();
          localArr.forEach((item) => map.set(item.id, item));
          (remoteArr || []).forEach((item) => map.set(item.id, item));
          return Array.from(map.values());
        };
        const merged: SchoolSystemState = {
          ...prev,
          schools: mergeById(prev.schools, remote.schools),
          campuses: mergeById(prev.campuses, remote.campuses),
          departments: mergeById(prev.departments, remote.departments),
          members: mergeById(prev.members, remote.members),
          allocations: mergeById(prev.allocations, remote.allocations),
          assessments: mergeById(prev.assessments, remote.assessments),
          results: mergeById(prev.results, remote.results),
          calendarEvents: mergeById(prev.calendarEvents, remote.calendarEvents),
          resources: mergeById(prev.resources, remote.resources),
        };
        saveSchoolSystemStateLocally(merged, actorUid);
        return merged;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [actorUid, user?.uid]);

  const commitState = useCallback(
    (nextState: SchoolSystemState) => {
      setState(nextState);
      saveSchoolSystemStateLocally(nextState, actorUid);
    },
    [actorUid]
  );

  // Strictly isolated list of schools the current actor belongs to
  const authorizedSchools = useMemo(
    () => listAuthorizedSchools(state, actorUid),
    [state, actorUid]
  );

  useEffect(() => {
    if (!authorizedSchools.length) {
      if (selectedSchoolId) setSelectedSchoolId('');
      return;
    }
    if (!authorizedSchools.some((s) => s.id === selectedSchoolId)) {
      setSelectedSchoolId(authorizedSchools[0].id);
    }
  }, [authorizedSchools, selectedSchoolId]);

  const selectedSchool = useMemo(
    () => authorizedSchools.find((s) => s.id === selectedSchoolId) || null,
    [authorizedSchools, selectedSchoolId]
  );

  const actorMembership = useMemo(
    () => (selectedSchool ? getActiveSchoolMembership(state, selectedSchool.id, actorUid) : null),
    [selectedSchool, state, actorUid]
  );
  const actorRole: SchoolMemberRole | null = actorMembership?.schoolRole || null;
  const isStaff = hasSchoolMinRole(actorMembership, 'teacher');

  // Strict single-school scoped slices (prevents any cross-school data rendering)
  const schoolCampuses = useMemo(
    () => (selectedSchool ? state.campuses.filter((c) => c.schoolId === selectedSchool.id) : []),
    [state.campuses, selectedSchool]
  );
  const schoolDepartments = useMemo(
    () => (selectedSchool ? state.departments.filter((d) => d.schoolId === selectedSchool.id) : []),
    [state.departments, selectedSchool]
  );
  const schoolMembers = useMemo(() => {
    if (!selectedSchool) return [];
    const list = state.members.filter((m) => m.schoolId === selectedSchool.id);
    return isStaff ? list : list.filter((m) => m.uid === actorUid);
  }, [state.members, selectedSchool, isStaff, actorUid]);
  const schoolAllocations = useMemo(
    () => (selectedSchool ? state.allocations.filter((a) => a.schoolId === selectedSchool.id) : []),
    [state.allocations, selectedSchool]
  );
  const schoolAssessments = useMemo(
    () => (selectedSchool ? state.assessments.filter((a) => a.schoolId === selectedSchool.id) : []),
    [state.assessments, selectedSchool]
  );
  const schoolResults = useMemo(() => {
    if (!selectedSchool) return [];
    const list = state.results.filter((r) => r.schoolId === selectedSchool.id);
    return isStaff ? list : list.filter((r) => r.studentUid === actorUid);
  }, [state.results, selectedSchool, isStaff, actorUid]);
  const schoolCalendarEvents = useMemo(
    () =>
      selectedSchool ? state.calendarEvents.filter((e) => e.schoolId === selectedSchool.id) : [],
    [state.calendarEvents, selectedSchool]
  );
  const authorizedResources = useMemo(
    () =>
      selectedSchool ? listAuthorizedSchoolResources(state, selectedSchool.id, actorUid) : [],
    [state, selectedSchool, actorUid]
  );
  const schoolAuditEvents = useMemo(() => {
    if (!selectedSchool || !hasSchoolMinRole(actorMembership, 'campus_admin')) return [];
    return state.auditLog.filter((evt) => evt.schoolId === selectedSchool.id);
  }, [state.auditLog, selectedSchool, actorMembership]);

  const dashboard = useMemo(() => {
    if (!selectedSchool || !isStaff) return null;
    try {
      return computeSchoolPerformanceDashboard(state, selectedSchool.id, actorUid);
    } catch {
      return null;
    }
  }, [state, selectedSchool, actorUid, isStaff]);

  const availableQuizzes = useMemo(() => {
    const map = new Map<string, QuizResponse>();
    if (activeQuiz) map.set(activeQuiz.quiz_title, activeQuiz);
    savedQuizzes.forEach((q) => {
      if (!map.has(q.quiz_title)) map.set(q.quiz_title, q);
    });
    return Array.from(map.values());
  }, [activeQuiz, savedQuizzes]);

  // Handlers
  const handleCreateSchool = (input: {
    name: string;
    academicYear: string;
    examBoard: ExamBoard;
    monogram: string;
    primaryColor: string;
    tagline: string;
  }) => {
    try {
      const res = createSchoolWorkspace(state, {
        name: input.name,
        academicYear: input.academicYear,
        examBoard: input.examBoard,
        principalUid: actorUid,
        principalName: actorName,
        principalEmail: actorEmail,
        branding: {
          monogram: input.monogram || undefined,
          primaryColor: input.primaryColor,
          tagline: input.tagline,
        },
      });
      commitState(res.state);
      setSelectedSchoolId(res.school.id);
      if (user) {
        void syncSchoolWorkspaceToFirestore(res.school).then((ok) => {
          if (ok) {
            void syncSchoolSubdocToFirestore(
              res.school.id,
              'members',
              res.initialMember.uid,
              res.initialMember
            );
          }
        });
      }
      showNotice(`Created isolated school workspace "${res.school.name}" (${res.school.schoolCode}).`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to create school workspace.', 'error');
    }
  };

  const handleUpdateBranding = (
    schoolId: string,
    patch: Partial<OrganizationBrandingConfig> & { academicYear?: string; name?: string }
  ) => {
    try {
      const res = updateSchoolBranding(state, schoolId, actorUid, patch);
      commitState(res.state);
      if (user) void syncSchoolWorkspaceToFirestore(res.school);
      showNotice(`Updated institutional branding for "${res.school.name}".`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to update branding.', 'error');
    }
  };

  const handleAddCampus = (input: {
    schoolId: string;
    name: string;
    code: string;
    location: string;
    timezone: string;
    maxCapacity: number;
  }) => {
    try {
      const res = addSchoolCampus(state, { ...input, actorUid });
      commitState(res.state);
      if (user) void syncSchoolSubdocToFirestore(input.schoolId, 'campuses', res.campus.id, res.campus);
      showNotice(`Added campus "${res.campus.name}" (${res.campus.code}).`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to add campus.', 'error');
    }
  };

  const handleAddDepartment = (input: {
    schoolId: string;
    campusId?: string;
    name: string;
    code: string;
    description: string;
  }) => {
    try {
      const res = addSchoolDepartment(state, { ...input, actorUid });
      commitState(res.state);
      if (user) {
        void syncSchoolSubdocToFirestore(
          input.schoolId,
          'departments',
          res.department.id,
          res.department
        );
      }
      showNotice(`Created department "${res.department.name}".`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to create department.', 'error');
    }
  };

  const handleAllocateSubjectClass = (input: {
    schoolId: string;
    campusId: string;
    departmentId: string;
    subject: string;
    className: string;
    academicLevel: string;
    leadTeacherUid: string;
    maxSeats: number;
  }) => {
    try {
      const res = allocateSubjectClass(state, { ...input, actorUid });
      commitState(res.state);
      if (user) {
        void syncSchoolSubdocToFirestore(
          input.schoolId,
          'allocations',
          res.allocation.id,
          res.allocation
        );
      }
      showNotice(`Allocated ${res.allocation.className} (${res.allocation.subject}).`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to allocate class.', 'error');
    }
  };

  const handleUpsertMember = (input: {
    schoolId: string;
    uid: string;
    displayName: string;
    email?: string;
    schoolRole: SchoolMemberRole;
    campusIds: string[];
    departmentIds: string[];
  }) => {
    try {
      const res = upsertSchoolMember(state, { ...input, actorUid });
      commitState(res.state);
      if (user) {
        void syncSchoolSubdocToFirestore(input.schoolId, 'members', res.member.uid, res.member);
      }
      showNotice(`Assigned ${res.member.displayName} as ${res.member.schoolRole}.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to assign member role.', 'error');
    }
  };

  const handleBulkEnrollCsv = (input: {
    schoolId: string;
    campusId?: string;
    departmentId?: string;
    defaultRole: SchoolMemberRole;
    csvLines: string;
  }) => {
    try {
      const res = bulkEnrollSchoolStudentsCsv(state, { ...input, actorUid });
      commitState(res.state);
      if (user) {
        const newlyUpdated = res.state.members.filter((m) => m.schoolId === input.schoolId);
        newlyUpdated.forEach((m) => {
          void syncSchoolSubdocToFirestore(input.schoolId, 'members', m.uid, m);
        });
      }
      showNotice(
        `Bulk enrollment complete: ${res.enrolledCount} member(s) enrolled/updated (${res.skippedLines} skipped).`
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Bulk enrollment failed.', 'error');
    }
  };

  const handleCreateAssessment = (input: {
    schoolId: string;
    title: string;
    subject: string;
    assessmentType: SchoolAssessmentType;
    instructions: string;
    quizSnapshot: QuizResponse;
    targetCampusIds: string[];
    targetDepartmentIds: string[];
    dueAt: string;
  }) => {
    try {
      const res = createSchoolAssessment(state, { ...input, actorUid });
      commitState(res.state);
      if (user) {
        void syncSchoolSubdocToFirestore(
          input.schoolId,
          'assessments',
          res.assessment.id,
          res.assessment
        );
      }
      showNotice(`Published school-wide assessment "${res.assessment.title}".`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to schedule assessment.', 'error');
    }
  };

  const handleRecordSampleResult = (input: {
    schoolId: string;
    assessmentId: string;
    campusId: string;
    departmentId?: string;
    scoreMarks: number;
    maxMarks: number;
  }) => {
    try {
      const res = recordSchoolAssessmentResult(state, {
        ...input,
        studentUid: actorUid,
        studentName: actorName,
      });
      commitState(res.state);
      if (user) {
        void syncSchoolSubdocToFirestore(input.schoolId, 'results', res.result.id, res.result);
      }
      showNotice(`Recorded result (${res.result.percentage}%) for ${res.result.studentName}.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to record result.', 'error');
    }
  };

  const handleAddCalendarEvent = (input: {
    schoolId: string;
    campusId?: string;
    title: string;
    category: SchoolCalendarCategory;
    startDate: string;
    endDate: string;
    description: string;
  }) => {
    try {
      const res = addSchoolCalendarEvent(state, { ...input, actorUid });
      commitState(res.state);
      if (user) {
        void syncSchoolSubdocToFirestore(
          input.schoolId,
          'calendar_events',
          res.event.id,
          res.event
        );
      }
      showNotice(`Added calendar milestone "${res.event.title}".`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to add calendar event.', 'error');
    }
  };

  const handleShareResource = (input: {
    schoolId: string;
    title: string;
    subject: string;
    topic: string;
    description: string;
    visibility: SchoolResourceVisibility;
    campusIds: string[];
    departmentIds: string[];
    quizPayload?: QuizResponse;
  }) => {
    try {
      const res = shareSchoolResource(state, { ...input, actorUid });
      commitState(res.state);
      if (user) {
        void syncSchoolSubdocToFirestore(
          input.schoolId,
          'resources',
          res.resource.id,
          res.resource
        );
      }
      showNotice(`Published "${res.resource.title}" (${res.resource.visibility}).`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to share resource.', 'error');
    }
  };

  const handleDownloadCsvReport = (schoolId: string) => {
    try {
      const csv = generateInstitutionalReportCsv(state, schoolId, actorUid);
      triggerBlobDownload(`${selectedSchool?.slug || 'school'}-institutional-report.csv`, csv, 'text/csv;charset=utf-8');
      showNotice('Exported institutional CSV performance report.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'CSV export blocked.', 'error');
    }
  };

  const handleDownloadHtmlReport = (schoolId: string) => {
    try {
      const html = generateInstitutionalReportHtml(state, schoolId, actorUid);
      triggerBlobDownload(
        `${selectedSchool?.slug || 'school'}-institutional-report.html`,
        html,
        'text/html;charset=utf-8'
      );
      showNotice('Downloaded branded institutional HTML report.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'HTML report export blocked.', 'error');
    }
  };

  const handleDownloadIsolatedJsonPackage = (schoolId: string) => {
    try {
      const pkg = exportSchoolDataPackageJson(state, schoolId, actorUid);
      triggerBlobDownload(
        `${selectedSchool?.slug || 'school'}-isolated-archive.json`,
        JSON.stringify(pkg, null, 2),
        'application/json;charset=utf-8'
      );
      showNotice('Exported isolated single-school data package.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Full school export blocked.', 'error');
    }
  };

  const navTabs: { id: SchoolSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Campuses & Overview', icon: Building2 },
    { id: 'structure', label: 'Departments, Classes & Roles', icon: Layers },
    { id: 'assessments', label: 'Assessments & Calendar', icon: Calendar },
    { id: 'resources', label: 'Resources & Exports', icon: FolderOpen },
  ];

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-5 pb-12">
      {/* Institutional Branded Header */}
      <header
        className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900"
      >
        <div
          className="px-6 py-5 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4"
          style={{
            backgroundColor: selectedSchool?.branding.primaryColor || '#312e81',
          }}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center font-bold text-sm tracking-wider shrink-0">
              {selectedSchool?.branding.monogram || 'SCH'}
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">
                {selectedSchool ? selectedSchool.name : 'School & Institutional Learning System'}
              </h1>
              <p className="text-xs text-white/85 mt-0.5">
                {selectedSchool
                  ? `${selectedSchool.branding.tagline} · Year ${selectedSchool.academicYear} · Code ${selectedSchool.schoolCode}`
                  : 'Multi-campus institutional workspaces, strict school isolation, department allocation & governance.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {authorizedSchools.length > 0 && (
              <select
                aria-label="Active School Workspace"
                value={selectedSchoolId}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-white text-xs font-medium"
              >
                {authorizedSchools.map((s) => (
                  <option key={s.id} value={s.id} className="text-slate-900">
                    {s.name} ({s.schoolCode})
                  </option>
                ))}
              </select>
            )}
            {onOpenTeacherWorkspace && (
              <button
                type="button"
                onClick={onOpenTeacherWorkspace}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-medium whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Teacher Workspace</span>
              </button>
            )}
            {onOpenAdminOps && (
              <button
                type="button"
                onClick={onOpenAdminOps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-medium whitespace-nowrap"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>System Ops</span>
              </button>
            )}
          </div>
        </div>

        {selectedSchool?.branding.headerNotice && (
          <div className="px-6 py-2 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200">
            <strong className="font-semibold">Institutional Notice:</strong>{' '}
            {selectedSchool.branding.headerNotice}
          </div>
        )}

        {/* Sub-navigation bar */}
        <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const disabled = tab.id !== 'overview' && !selectedSchool;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={disabled}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Non-blocking status notice */}
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.tone === 'error'
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
              : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline font-medium shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Sub-View */}
      {activeTab === 'overview' && (
        <SchoolOverviewAndCampusesTab
          schools={authorizedSchools}
          selectedSchool={selectedSchool}
          campuses={schoolCampuses}
          dashboard={dashboard}
          actorRole={actorRole}
          onCreateSchool={handleCreateSchool}
          onUpdateBranding={handleUpdateBranding}
          onAddCampus={handleAddCampus}
        />
      )}

      {activeTab === 'structure' && selectedSchool && (
        <DepartmentsAllocationsAndRolesTab
          school={selectedSchool}
          campuses={schoolCampuses}
          departments={schoolDepartments}
          members={schoolMembers}
          allocations={schoolAllocations}
          actorRole={actorRole}
          onAddDepartment={handleAddDepartment}
          onAllocateSubjectClass={handleAllocateSubjectClass}
          onUpsertMember={handleUpsertMember}
          onBulkEnrollCsv={handleBulkEnrollCsv}
        />
      )}

      {activeTab === 'assessments' && selectedSchool && (
        <SchoolAssessmentsAndCalendarTab
          school={selectedSchool}
          campuses={schoolCampuses}
          departments={schoolDepartments}
          assessments={schoolAssessments}
          results={schoolResults}
          calendarEvents={schoolCalendarEvents}
          availableQuizzes={availableQuizzes}
          actorRole={actorRole}
          onCreateAssessment={handleCreateAssessment}
          onRecordSampleResult={handleRecordSampleResult}
          onStartQuiz={onStartQuiz}
          onAddCalendarEvent={handleAddCalendarEvent}
        />
      )}

      {activeTab === 'resources' && selectedSchool && (
        <SchoolResourcesAndExportsTab
          school={selectedSchool}
          campuses={schoolCampuses}
          departments={schoolDepartments}
          authorizedResources={authorizedResources}
          auditEvents={schoolAuditEvents}
          availableQuizzes={availableQuizzes}
          actorRole={actorRole}
          onShareResource={handleShareResource}
          onStartQuiz={onStartQuiz}
          onDownloadCsvReport={handleDownloadCsvReport}
          onDownloadHtmlReport={handleDownloadHtmlReport}
          onDownloadIsolatedJsonPackage={handleDownloadIsolatedJsonPackage}
        />
      )}
    </div>
  );
};
