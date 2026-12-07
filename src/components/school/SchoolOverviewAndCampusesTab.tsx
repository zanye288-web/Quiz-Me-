import React, { useState } from 'react';
import { Building2, MapPin, Palette, Plus, TrendingUp } from 'lucide-react';
import type { ExamBoard } from '../../types/examinerIntelligence';
import type { OrganizationBrandingConfig } from '../../types/publishing';
import type {
  SchoolCampus,
  SchoolMemberRole,
  SchoolPerformanceDashboard,
  SchoolWorkspace,
} from '../../types/schoolSystem';

interface SchoolOverviewAndCampusesTabProps {
  schools: SchoolWorkspace[];
  selectedSchool: SchoolWorkspace | null;
  campuses: SchoolCampus[];
  dashboard: SchoolPerformanceDashboard | null;
  actorRole: SchoolMemberRole | null;
  onCreateSchool: (input: {
    name: string;
    academicYear: string;
    examBoard: ExamBoard;
    monogram: string;
    primaryColor: string;
    tagline: string;
  }) => void;
  onUpdateBranding: (
    schoolId: string,
    patch: Partial<OrganizationBrandingConfig> & { academicYear?: string; name?: string }
  ) => void;
  onAddCampus: (input: {
    schoolId: string;
    name: string;
    code: string;
    location: string;
    timezone: string;
    maxCapacity: number;
  }) => void;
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

export const SchoolOverviewAndCampusesTab: React.FC<SchoolOverviewAndCampusesTabProps> = ({
  selectedSchool,
  campuses,
  dashboard,
  actorRole,
  onCreateSchool,
  onUpdateBranding,
  onAddCampus,
}) => {
  // Provision school state
  const [schoolName, setSchoolName] = useState('');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [examBoard, setExamBoard] = useState<ExamBoard>('National_Standard');
  const [monogram, setMonogram] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#312e81');
  const [tagline, setTagline] = useState('Academic Excellence & Multi-Campus Learning');

  // Campus state
  const [campusName, setCampusName] = useState('');
  const [campusCode, setCampusCode] = useState('');
  const [campusLocation, setCampusLocation] = useState('');
  const [campusTimezone, setCampusTimezone] = useState('UTC');
  const [campusCapacity, setCampusCapacity] = useState(650);

  // Branding editor state
  const [editTagline, setEditTagline] = useState(selectedSchool?.branding.tagline || '');
  const [editColor, setEditColor] = useState(selectedSchool?.branding.primaryColor || '#312e81');
  const [editAccent, setEditAccent] = useState(selectedSchool?.branding.accentColor || '#0ea5e9');
  const [editMonogram, setEditMonogram] = useState(selectedSchool?.branding.monogram || '');
  const [editNotice, setEditNotice] = useState(selectedSchool?.branding.headerNotice || '');
  const [editIssuer, setEditIssuer] = useState(
    selectedSchool?.branding.certificateIssuerTitle || ''
  );

  React.useEffect(() => {
    if (!selectedSchool) return;
    setEditTagline(selectedSchool.branding.tagline || '');
    setEditColor(selectedSchool.branding.primaryColor || '#312e81');
    setEditAccent(selectedSchool.branding.accentColor || '#0ea5e9');
    setEditMonogram(selectedSchool.branding.monogram || '');
    setEditNotice(selectedSchool.branding.headerNotice || '');
    setEditIssuer(selectedSchool.branding.certificateIssuerTitle || '');
  }, [selectedSchool]);

  const isSchoolAdmin = actorRole === 'school_admin';

  const handleProvision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolName.trim()) return;
    onCreateSchool({
      name: schoolName.trim(),
      academicYear: academicYear.trim() || '2026/2027',
      examBoard,
      monogram: monogram.trim(),
      primaryColor,
      tagline: tagline.trim(),
    });
    setSchoolName('');
    setMonogram('');
  };

  const handleAddCampusSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchool || !campusName.trim()) return;
    onAddCampus({
      schoolId: selectedSchool.id,
      name: campusName.trim(),
      code: campusCode.trim(),
      location: campusLocation.trim() || 'Main Campus',
      timezone: campusTimezone.trim() || 'UTC',
      maxCapacity: Number(campusCapacity) || 600,
    });
    setCampusName('');
    setCampusCode('');
    setCampusLocation('');
  };

  const handleSaveBranding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchool) return;
    onUpdateBranding(selectedSchool.id, {
      tagline: editTagline.trim(),
      primaryColor: editColor,
      accentColor: editAccent,
      monogram: editMonogram.trim().toUpperCase(),
      headerNotice: editNotice.trim(),
      certificateIssuerTitle: editIssuer.trim(),
    });
  };

  return (
    <div className="space-y-6">
      {/* Performance Dashboard KPIs */}
      {selectedSchool && dashboard && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Campuses
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {dashboard.campusCount}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {dashboard.departmentCount} departments
              </div>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Enrolled Students &amp; Staff
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {dashboard.totalStudents}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {dashboard.totalTeachers} faculty &amp; leads
              </div>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                School-wide Mean Score
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {dashboard.schoolAverageScorePct}%
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {dashboard.totalResults} graded results
              </div>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pass Rate (&ge; 50%)
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {dashboard.schoolPassRatePct}%
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {dashboard.totalAllocations} class allocations
              </div>
            </div>
          </div>

          {/* Campus Performance Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Multi-Campus &amp; Department Performance Summary
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Isolated to {selectedSchool.schoolCode}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Campus</th>
                    <th className="px-4 py-2.5 font-semibold">Location</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Students</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Teachers</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Classes</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Mean Score</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Pass Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
                  {dashboard.campusBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-4 text-slate-500 dark:text-slate-400">
                        Add a campus below to begin tracking campus-level student cohorts and results.
                      </td>
                    </tr>
                  ) : (
                    dashboard.campusBreakdown.map((c) => (
                      <tr key={c.campusId}>
                        <td className="px-4 py-2.5 font-medium">{c.campusName}</td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{c.location}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{c.studentCount}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{c.teacherCount}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{c.classAllocationsCount}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{c.averageScorePct}%</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{c.passRatePct}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Multi-Campus Management & Provision School */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Provision Isolated School Workspace
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Creates a strictly tenant-isolated school workspace with separate campuses, departments,
            members, and institutional branding.
          </p>
          <form onSubmit={handleProvision} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                School / Institution Name
              </label>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="e.g. Oakridge Collegiate Academy"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Academic Year
                </label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary Exam Board
                </label>
                <select
                  value={examBoard}
                  onChange={(e) => setExamBoard(e.target.value as ExamBoard)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {EXAM_BOARDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Monogram
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={monogram}
                  onChange={(e) => setMonogram(e.target.value.toUpperCase())}
                  placeholder="OCA"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Brand Color
                </label>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-full h-9 p-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create School Workspace</span>
            </button>
          </form>
        </section>

        {/* Campus Registry */}
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Multiple Campus Management
              </h3>
            </div>
            {selectedSchool && (
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {campuses.length} campuses
              </span>
            )}
          </div>

          {!selectedSchool ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create or select a school workspace first to register campuses.
            </p>
          ) : (
            <>
              <form onSubmit={handleAddCampusSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    disabled={!isSchoolAdmin}
                    value={campusName}
                    onChange={(e) => setCampusName(e.target.value)}
                    placeholder="Campus name (e.g. North Wing)"
                    className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                  <input
                    type="text"
                    disabled={!isSchoolAdmin}
                    value={campusCode}
                    onChange={(e) => setCampusCode(e.target.value.toUpperCase())}
                    placeholder="Code (NRTH)"
                    maxLength={8}
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white uppercase disabled:opacity-60"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    disabled={!isSchoolAdmin}
                    value={campusLocation}
                    onChange={(e) => setCampusLocation(e.target.value)}
                    placeholder="City / Address"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                  <input
                    type="text"
                    disabled={!isSchoolAdmin}
                    value={campusTimezone}
                    onChange={(e) => setCampusTimezone(e.target.value)}
                    placeholder="Timezone (UTC)"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
                  />
                  <input
                    type="number"
                    min={10}
                    max={20000}
                    disabled={!isSchoolAdmin}
                    value={campusCapacity}
                    onChange={(e) => setCampusCapacity(Number(e.target.value))}
                    placeholder="Max Seats"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums disabled:opacity-60"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!isSchoolAdmin}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Campus</span>
                </button>
              </form>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
                {campuses.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {c.name}{' '}
                        <span className="font-mono text-slate-500 dark:text-slate-400">({c.code})</span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {c.location} · {c.timezone}
                      </div>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 font-medium tabular-nums whitespace-nowrap">
                      Cap {c.maxCapacity}
                    </div>
                  </div>
                ))}
                {campuses.length === 0 && (
                  <div className="py-3 text-xs text-slate-500 dark:text-slate-400">
                    No campuses registered for this school yet.
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Institutional Branding Customizer */}
      {selectedSchool && (
        <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Institutional Branding &amp; Portal Identity
              </h3>
            </div>
            {!isSchoolAdmin && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Read-only (School Admin required to edit)
              </span>
            )}
          </div>
          <form onSubmit={handleSaveBranding} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tagline
              </label>
              <input
                type="text"
                disabled={!isSchoolAdmin}
                value={editTagline}
                onChange={(e) => setEditTagline(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Certificate / Report Signer Title
              </label>
              <input
                type="text"
                disabled={!isSchoolAdmin}
                value={editIssuer}
                onChange={(e) => setEditIssuer(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Header Notice Banner
              </label>
              <input
                type="text"
                disabled={!isSchoolAdmin}
                value={editNotice}
                onChange={(e) => setEditNotice(e.target.value)}
                placeholder="e.g. Midterm window opens Monday 08:30"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
            <div className="flex items-center gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Monogram
                </label>
                <input
                  type="text"
                  maxLength={4}
                  disabled={!isSchoolAdmin}
                  value={editMonogram}
                  onChange={(e) => setEditMonogram(e.target.value.toUpperCase())}
                  className="w-20 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white uppercase disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary
                </label>
                <input
                  type="color"
                  disabled={!isSchoolAdmin}
                  value={editColor}
                  onChange={(e) => setEditColor(e.target.value)}
                  className="w-12 h-9 p-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 cursor-pointer disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Accent
                </label>
                <input
                  type="color"
                  disabled={!isSchoolAdmin}
                  value={editAccent}
                  onChange={(e) => setEditAccent(e.target.value)}
                  className="w-12 h-9 p-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 cursor-pointer disabled:opacity-60"
                />
              </div>
            </div>
            <div className="md:col-span-2 flex items-end justify-end">
              <button
                type="submit"
                disabled={!isSchoolAdmin}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
              >
                Save Institutional Branding
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
};
