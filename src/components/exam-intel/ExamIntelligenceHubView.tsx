import React, { useMemo, useState, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  FileText,
  GitCompare,
  GraduationCap,
  HelpCircle,
  Layers,
  Play,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ExamFormatId } from '../../types/quiz';
import type { AcademicProfile, DifficultyTier } from '../../types/academicProfile';
import type { QuizHistoryRecord } from '../HistoryView';
import { loadSavedMistakes } from '../MistakeNotebookView';
import { EXAM_FORMAT_CATALOG } from '../../utils/examFormats';
import {
  CURRICULUM_LEVEL_OPTIONS,
  compareExamPatterns,
  generateExamIntelligenceReport,
  getAvailableSubjectsForBoard,
  getSupportedComparisonBoards,
} from '../../utils/examIntelligenceEngine';
import type { TopicPriorityItem } from '../../types/examIntelligence';

export type ExamIntelTabId =
  | 'overview'
  | 'trends'
  | 'readiness'
  | 'comparison'
  | 'strategy';

export interface ExamIntelligenceHubViewProps {
  initialExamFormat?: ExamFormatId;
  academicProfile?: AcademicProfile | null;
  historyRecords: QuizHistoryRecord[];
  onLaunchTargetedPractice: (params: {
    subject: string;
    topic: string;
    difficulty: DifficultyTier;
    questionCount: number;
  }) => void;
  onOpenNotesForTopic: (topic: string, examFormat?: ExamFormatId) => void;
  onOpenPastPapers: (examFormat: ExamFormatId) => void;
  onOpenExamSimulator: () => void;
}

const COMPARE_BOARDS = getSupportedComparisonBoards();

export const ExamIntelligenceHubView: React.FC<ExamIntelligenceHubViewProps> = ({
  initialExamFormat = 'waec',
  academicProfile,
  historyRecords,
  onLaunchTargetedPractice,
  onOpenNotesForTopic,
  onOpenPastPapers,
  onOpenExamSimulator,
}) => {
  const [selectedBoard, setSelectedBoard] = useState<ExamFormatId>(initialExamFormat);
  const availableSubjects = useMemo(
    () => getAvailableSubjectsForBoard(selectedBoard),
    [selectedBoard]
  );

  const [selectedSubject, setSelectedSubject] = useState<string>(() => {
    const preferred = academicProfile?.preferredSubjects?.[0];
    if (preferred && getAvailableSubjectsForBoard(initialExamFormat).includes(preferred)) {
      return preferred;
    }
    return 'All';
  });

  useEffect(() => {
    if (!availableSubjects.includes(selectedSubject)) {
      setSelectedSubject('All');
    }
  }, [availableSubjects, selectedSubject]);

  const [curriculumLevel, setCurriculumLevel] = useState<string>(
    CURRICULUM_LEVEL_OPTIONS[0]
  );
  const [targetExamDateIso, setTargetExamDateIso] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<ExamIntelTabId>('overview');

  // Topic priority view toggles
  const [showOnlyFrequentTopics, setShowOnlyFrequentTopics] = useState<boolean>(false);
  const [expandedTopicName, setExpandedTopicName] = useState<string | null>(null);

  // Comparison state
  const [comparisonMode, setComparisonMode] = useState<'boards' | 'subjects'>('boards');
  const [compareLeftBoard, setCompareLeftBoard] = useState<ExamFormatId>(initialExamFormat);
  const [compareRightBoard, setCompareRightBoard] = useState<ExamFormatId>(
    initialExamFormat === 'waec' ? 'jamb' : 'waec'
  );
  const [compareLeftSubject, setCompareLeftSubject] = useState<string>('All');
  const [compareRightSubject, setCompareRightSubject] = useState<string>('All');

  useEffect(() => {
    const leftSubs = getAvailableSubjectsForBoard(compareLeftBoard);
    if (!leftSubs.includes(compareLeftSubject)) {
      setCompareLeftSubject('All');
    }
  }, [compareLeftBoard, compareLeftSubject]);

  useEffect(() => {
    const rightSubs = getAvailableSubjectsForBoard(compareRightBoard);
    if (!rightSubs.includes(compareRightSubject)) {
      setCompareRightSubject('All');
    }
  }, [compareRightBoard, compareRightSubject]);

  const savedMistakes = useMemo(() => {
    try {
      return loadSavedMistakes().map((m) => ({
        subject: m.subject,
        topic: m.topic,
        status: m.status,
      }));
    } catch {
      return [];
    }
  }, [historyRecords.length]);

  const report = useMemo(() => {
    return generateExamIntelligenceReport({
      examFormat: selectedBoard,
      subject: selectedSubject,
      curriculumLevel,
      targetExamDateIso: targetExamDateIso || undefined,
      historyRecords: historyRecords.map((rec) => ({
        id: rec.id,
        quizTitle: rec.quizTitle,
        date: rec.date,
        score: rec.score,
        total: rec.total,
        percentage: rec.percentage,
        timeSpentSeconds: rec.timeSpentSeconds,
        difficulty: rec.difficulty,
        quizData: rec.quizData
          ? {
              subject: rec.quizData.subject,
              examFormat: rec.quizData.examFormat,
              tags: rec.quizData.tags,
              questions: (rec.quizData.questions || []).map((q) => ({
                id: q.id,
                topic: q.topic,
                subject: q.subject,
                question: q.question,
              })),
            }
          : undefined,
      })),
      mistakes: savedMistakes,
    });
  }, [
    selectedBoard,
    selectedSubject,
    curriculumLevel,
    targetExamDateIso,
    historyRecords,
    savedMistakes,
  ]);

  const comparisonResult = useMemo(() => {
    if (comparisonMode === 'subjects') {
      const subs = getAvailableSubjectsForBoard(selectedBoard).filter((s) => s !== 'All');
      const leftS =
        compareLeftSubject !== 'All' ? compareLeftSubject : subs[0] || 'General Mathematics';
      const rightS =
        compareRightSubject !== 'All' && compareRightSubject !== leftS
          ? compareRightSubject
          : subs.find((s) => s !== leftS) || subs[0] || 'Physics';

      return compareExamPatterns({
        mode: 'subjects',
        left: { examFormat: selectedBoard, subject: leftS },
        right: { examFormat: selectedBoard, subject: rightS },
      });
    }

    return compareExamPatterns({
      mode: 'boards',
      left: { examFormat: compareLeftBoard, subject: compareLeftSubject },
      right: { examFormat: compareRightBoard, subject: compareRightSubject },
    });
  }, [
    comparisonMode,
    selectedBoard,
    compareLeftBoard,
    compareRightBoard,
    compareLeftSubject,
    compareRightSubject,
  ]);

  const displayedTopics: TopicPriorityItem[] = useMemo(() => {
    if (showOnlyFrequentTopics) {
      return report.frequentlyTestedTopics;
    }
    return report.topicPriorities;
  }, [report.frequentlyTestedTopics, report.topicPriorities, showOnlyFrequentTopics]);

  const subjectForAction =
    selectedSubject !== 'All'
      ? selectedSubject
      : report.topicPriorities[0]?.subject || 'General Studies';

  const completenessMeta: Record<
    typeof report.datasetAudit.dataCompleteness,
    { label: string; toneClass: string }
  > = {
    rich: {
      label: 'Rich Historical Sample',
      toneClass: 'text-emerald-700 dark:text-emerald-400',
    },
    moderate: {
      label: 'Moderate Sample',
      toneClass: 'text-indigo-700 dark:text-indigo-400',
    },
    sparse: {
      label: 'Sparse Sample (High Uncertainty)',
      toneClass: 'text-amber-700 dark:text-amber-400',
    },
    empty: {
      label: 'No Archived Items Matched',
      toneClass: 'text-rose-700 dark:text-rose-400',
    },
  };

  const completenessInfo = completenessMeta[report.datasetAudit.dataCompleteness];

  const tabs: Array<{ id: ExamIntelTabId; label: string; icon: React.ReactNode }> = [
    {
      id: 'overview',
      label: 'Patterns & Blueprints',
      icon: <Layers className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'trends',
      label: 'Trends & Priority Topics',
      icon: <TrendingUp className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'readiness',
      label: 'Readiness, Forecast & Pacing',
      icon: <Clock className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'comparison',
      label: 'Board & Subject Compare',
      icon: <GitCompare className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'strategy',
      label: 'Personal Exam Strategy',
      icon: <Compass className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto py-1 sm:py-2 space-y-5 pb-12 overflow-x-hidden">
      {/* Header & Syllabus Selectors */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Examination Intelligence & Strategy Engine</span>
              <span aria-hidden="true">·</span>
              <span>{report.datasetAudit.examBoardName}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Past-Paper Pattern & Readiness Analytics
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
              Inspect observed historical question patterns, topic mark weights, timing targets, and
              calibrated statistical readiness forecasts built from your practice record.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPastPapers(selectedBoard)}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Browse Past Papers</span>
            </button>
            <button
              type="button"
              onClick={onOpenExamSimulator}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4 shrink-0" />
              <span>Exam Simulator</span>
            </button>
          </div>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <label
              htmlFor="exam-intel-board"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Examination Board
            </label>
            <select
              id="exam-intel-board"
              value={selectedBoard}
              onChange={(e) => setSelectedBoard(e.target.value as ExamFormatId)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-medium"
            >
              {EXAM_FORMAT_CATALOG.map((fmt) => (
                <option key={fmt.id} value={fmt.id}>
                  {fmt.shortName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="exam-intel-subject"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Subject Focus
            </label>
            <select
              id="exam-intel-subject"
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-medium"
            >
              {availableSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj === 'All' ? 'All Board Subjects' : subj}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="exam-intel-curriculum"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Curriculum Level
            </label>
            <select
              id="exam-intel-curriculum"
              value={curriculumLevel}
              onChange={(e) => setCurriculumLevel(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-medium"
            >
              {CURRICULUM_LEVEL_OPTIONS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="exam-intel-date"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Target Exam Date (Optional)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="exam-intel-date"
                type="date"
                value={targetExamDateIso}
                onChange={(e) => setTargetExamDateIso(e.target.value)}
                className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-medium"
              />
              {targetExamDateIso && (
                <button
                  type="button"
                  onClick={() => setTargetExamDateIso('')}
                  className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Empirical vs Statistical Transparency & Limitations Notice */}
      <section
        aria-label="Data Completeness and Statistical Boundaries"
        className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 p-4 space-y-2"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Empirical Scope & Statistical Boundaries</span>
          </div>
          <div className="text-xs font-semibold tabular-nums flex flex-wrap items-center gap-2">
            <span className={completenessInfo.toneClass}>{completenessInfo.label}</span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              {report.datasetAudit.observedQuestionCount} archived items
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              {report.datasetAudit.yearsObserved.length > 0
                ? report.datasetAudit.yearsObserved.join(', ')
                : 'No year tags'}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {report.datasetAudit.nonGuaranteeNotice}
        </p>

        {report.datasetAudit.limitations.length > 0 && (
          <ul className="space-y-1 pt-1 text-xs text-amber-900 dark:text-amber-200/90 list-disc pl-5">
            {report.datasetAudit.limitations.map((lim, i) => (
              <li key={i}>{lim}</li>
            ))}
          </ul>
        )}
      </section>

      {/* 4-Card KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Observed Past Items</span>
            <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {report.datasetAudit.observedQuestionCount}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Observed historical · {report.datasetAudit.observedPackCount} archive source(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Topics Ranked</span>
            <Target className="w-4 h-4 text-emerald-500 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {report.topicPriorities.length}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {report.frequentlyTestedTopics.length} frequently recurring in sample
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Readiness Estimate</span>
            <Activity className="w-4 h-4 text-violet-500 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {report.readinessAndForecast.readinessScorePct !== null
              ? `${report.readinessAndForecast.readinessScorePct}%`
              : 'Needs Data'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Statistical estimate · {report.readinessAndForecast.readinessLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Target Exam Pacing</span>
            <Clock className="w-4 h-4 text-sky-500 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {report.timeManagement.recommendedSecondsPerQuestion}s
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400"> /q</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {report.timeManagement.recommendedMinutesPerMark} min/mark ·{' '}
            {report.timeManagement.learnerAvgSecondsPerQuestion !== null
              ? `Your avg ${report.timeManagement.learnerAvgSecondsPerQuestion}s/q`
              : 'No timed quiz logs yet'}
          </p>
        </div>
      </section>

      {/* Primary Accessible Tab Bar */}
      <div
        role="tablist"
        aria-label="Examination Intelligence Sections"
        className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3"
      >
        {tabs.map((tab) => {
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXAMINATION PATTERNS & DIFFICULTY DISTRIBUTION */}
      {activeSubTab === 'overview' && (
        <div role="tabpanel" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span>DATA ORIGIN: OBSERVED HISTORICAL QUESTIONS & BOARD SPECIFICATIONS</span>
            <span className="tabular-nums">
              Mean marks/item: {report.patternAnalysis.averageMarksPerQuestion}
            </span>
          </div>

          {report.datasetAudit.observedQuestionCount === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No Past-Paper Items Found for This Filter
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Switch Subject Focus to “All Board Subjects” or launch a calibrated baseline quiz to
                start accumulating personal evidence for {report.datasetAudit.examBoardName}.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() =>
                    onLaunchTargetedPractice({
                      subject: subjectForAction,
                      topic: `${report.datasetAudit.examBoardName} Core Diagnostic`,
                      difficulty: 'Intermediate',
                      questionCount: 8,
                    })
                  }
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 shrink-0" />
                  <span>Start Baseline Quiz</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Paper Blueprints */}
              {report.patternAnalysis.paperBlueprints.length > 0 && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Official Examination Paper Structure
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {report.patternAnalysis.paperBlueprints.map((bp, idx) => (
                      <div
                        key={`${bp.paperNumber}_${idx}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-1"
                      >
                        <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {bp.paperNumber}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {bp.paperTitle}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {bp.durationMinutes} mins · {bp.totalMarks} marks
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Section Share Chart & Command Word Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Section Format Distribution
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Observed question count share vs marks weight across archived items
                    </p>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.patternAnalysis.sectionBreakdown}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="section" tick={{ fontSize: 11 }} />
                        <YAxis unit="%" tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          dataKey="questionSharePct"
                          name="Question Share %"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="marksSharePct"
                          name="Marks Share %"
                          fill="#10b981"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Recurring Examiner Command Words
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Action verbs appearing most frequently across observed prompts
                    </p>
                  </div>
                  <div className="space-y-2.5 pt-1">
                    {report.patternAnalysis.commandWordBreakdown.slice(0, 7).map((cw) => (
                      <div key={cw.commandWord} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {cw.commandWord}
                          </span>
                          <span className="text-slate-600 dark:text-slate-400 tabular-nums">
                            {cw.count} items ({cw.sharePct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-full"
                            style={{ width: `${Math.max(4, cw.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Difficulty & Cognitive Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Question Difficulty Distribution vs Your Accuracy
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Observed difficulty tiers compared with your logged practice accuracy
                    </p>
                  </div>
                  <div className="space-y-3">
                    {report.difficultyDistribution.byTier.map((bucket) => (
                      <div
                        key={bucket.tier}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-900 dark:text-white">{bucket.tier}</span>
                          <span className="text-slate-600 dark:text-slate-400 tabular-nums">
                            {bucket.observedCount} items ({bucket.observedPct}% questions ·{' '}
                            {bucket.marksSharePct}% marks)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-sky-500 rounded-full"
                            style={{ width: `${Math.max(3, bucket.observedPct)}%` }}
                          />
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {bucket.learnerAccuracyPct !== null
                            ? `Your recorded ${bucket.tier} accuracy: ${bucket.learnerAccuracyPct}% across ${bucket.learnerAttemptCount} questions`
                            : `No recorded ${bucket.tier} practice attempts yet`}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Cognitive Demand & Examiner Insights
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Bloom-style cognitive demand split and Chief Examiner pitfalls
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {report.difficultyDistribution.byCognitive.map((cog) => (
                      <div
                        key={cog.level}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-center"
                      >
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {cog.level}
                        </div>
                        <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                          {cog.observedPct}%
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {cog.observedCount} items
                        </div>
                      </div>
                    ))}
                  </div>

                  {report.patternAnalysis.examinerInsights.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Observed Chief Examiner Notes
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                        {report.patternAnalysis.examinerInsights.map((ins, i) => (
                          <li key={i}>{ins}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: PAST QUESTION TRENDS, FREQUENTLY TESTED TOPICS & EXPLAINABLE TOPIC RANKING */}
      {activeSubTab === 'trends' && (
        <div role="tabpanel" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
            <span>DATA ORIGIN: OBSERVED HISTORICAL ARCHIVE + YOUR PRACTICE RECORD</span>
            <span className="tabular-nums">
              {report.trendAnalysis.hasMultiYearCoverage
                ? `Multi-year coverage (${report.trendAnalysis.yearsObserved.length} distinct years)`
                : 'Single-period snapshot'}
            </span>
          </div>

          {report.datasetAudit.observedQuestionCount === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No historical items matched the current board/subject filter.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose “All Board Subjects” or another board above to inspect longitudinal topic trends.
              </p>
            </div>
          ) : (
            <>
              {/* Yearly Series Chart */}
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Past Question Volume & Marks Over Observed Years
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Actual archived sample counts by year (not future predictions)
                    </p>
                  </div>
                  {!report.trendAnalysis.hasMultiYearCoverage && (
                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Incomplete multi-year span (&lt; 2 years)
                    </span>
                  )}
                </div>

                {report.trendAnalysis.yearlySeries.length > 0 ? (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={report.trendAnalysis.yearlySeries}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="right" orientation="right" unit="%" tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          yAxisId="left"
                          dataKey="questionCount"
                          name="Observed Questions"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          yAxisId="left"
                          dataKey="totalMarks"
                          name="Observed Total Marks"
                          fill="#0ea5e9"
                          radius={[6, 6, 0, 0]}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="advancedSharePct"
                          name="Advanced Tier %"
                          stroke="#f59e0b"
                          strokeWidth={2}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                    Items in this slice lack year labels.
                  </p>
                )}
              </section>

              {/* Topic × Year Matrix Table */}
              {report.trendAnalysis.topicYearMatrix.length > 0 && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Topic Recurrence Matrix Across Exam Sessions
                  </h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-4 font-semibold">Topic</th>
                          {report.trendAnalysis.yearsObserved.map((yr) => (
                            <th key={yr} className="py-2 px-2 font-semibold text-right tabular-nums">
                              {yr}
                            </th>
                          ))}
                          <th className="py-2 px-2 font-semibold text-right tabular-nums">Total</th>
                          <th className="py-2 pl-3 font-semibold text-right">Observed Trend</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {report.trendAnalysis.topicYearMatrix.slice(0, 12).map((row) => (
                          <tr key={row.topic}>
                            <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                              {row.topic}
                            </td>
                            {report.trendAnalysis.yearsObserved.map((yr) => (
                              <td
                                key={yr}
                                className="py-2.5 px-2 text-right tabular-nums text-slate-600 dark:text-slate-400"
                              >
                                {row.countsByYear[yr] || 0}
                              </td>
                            ))}
                            <td className="py-2.5 px-2 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                              {row.totalObservedCount}
                            </td>
                            <td className="py-2.5 pl-3 text-right font-semibold whitespace-nowrap">
                              {row.trendDirection === 'rising' && (
                                <span className="text-emerald-600 dark:text-emerald-400">Rising</span>
                              )}
                              {row.trendDirection === 'declining' && (
                                <span className="text-rose-600 dark:text-rose-400">Declining</span>
                              )}
                              {row.trendDirection === 'stable' && (
                                <span className="text-slate-600 dark:text-slate-400">Stable</span>
                              )}
                              {row.trendDirection === 'single_period' && (
                                <span className="text-amber-600 dark:text-amber-400">Single Period</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Explainable Topic Importance Ranking */}
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Topic Importance Ranking & Priority Reasoning
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Composite score (0–100) = Historical Frequency (35) + Marks Weight (30) + Recency
                      (15) + Your Practice Gap (20).
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowOnlyFrequentTopics(false)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        !showOnlyFrequentTopics
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      All Ranked ({report.topicPriorities.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOnlyFrequentTopics(true)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        showOnlyFrequentTopics
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Frequently Tested ({report.frequentlyTestedTopics.length})
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {displayedTopics.map((item) => {
                    const isExpanded = expandedTopicName === item.topic || item.rank <= 3;
                    return (
                      <div
                        key={`${item.subject}_${item.topic}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-3"
                      >
                        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                Rank #{item.rank}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white text-sm">
                                {item.topic}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={`font-semibold ${
                                  item.priorityTier === 'Critical Priority'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : item.priorityTier === 'High Priority'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {item.priorityTier}
                              </span>
                              {item.isFrequentlyTested && (
                                <>
                                  <span className="text-slate-400" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                                    Frequently Tested
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums flex flex-wrap gap-x-3 gap-y-1">
                              <span>
                                Observed: {item.observedFrequencyCount} items ({item.observedFrequencyPct}%)
                              </span>
                              <span>Marks Share: {item.observedMarksSharePct}%</span>
                              <span>
                                Learner Accuracy:{' '}
                                {item.learnerAccuracyPct !== null
                                  ? `${item.learnerAccuracyPct}%`
                                  : 'Not yet practiced'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <div className="text-right pr-2 tabular-nums">
                              <div className="text-xs text-slate-500 dark:text-slate-400">Priority</div>
                              <div className="text-base font-bold text-slate-900 dark:text-white">
                                {item.priorityScore}/100
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onLaunchTargetedPractice({
                                  subject: item.subject,
                                  topic: item.topic,
                                  difficulty:
                                    item.learnerAccuracyPct !== null && item.learnerAccuracyPct < 55
                                      ? 'Beginner'
                                      : 'Intermediate',
                                  questionCount: 8,
                                })
                              }
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5 shrink-0" />
                              <span>Practice</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenNotesForTopic(item.topic, selectedBoard)}
                              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>Notes</span>
                            </button>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedTopicName(isExpanded ? '__none__' : item.topic)
                              }
                              className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                            >
                              <span>Why</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                <span className="text-slate-500 dark:text-slate-400">Frequency: </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {item.rankingScoreBreakdown.frequencyWeight}/35
                                </span>
                              </div>
                              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                <span className="text-slate-500 dark:text-slate-400">Marks: </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {item.rankingScoreBreakdown.marksWeight}/30
                                </span>
                              </div>
                              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                <span className="text-slate-500 dark:text-slate-400">Recency: </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {item.rankingScoreBreakdown.recencyWeight}/15
                                </span>
                              </div>
                              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                <span className="text-slate-500 dark:text-slate-400">Learner Gap: </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {item.rankingScoreBreakdown.learnerGapWeight}/20
                                </span>
                              </div>
                            </div>
                            <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                              {item.rankingRationale.map((reason, idx) => (
                                <li key={idx}>{reason}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 3: READINESS PREDICTOR, PERFORMANCE FORECASTING & TIME MANAGEMENT */}
      {activeSubTab === 'readiness' && (
        <div role="tabpanel" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
            <span>
              DATA ORIGIN: STATISTICAL PROJECTION · NOT GUARANTEED EXAMINATION SCORES OR TOPICS
            </span>
            <span className="tabular-nums">
              Confidence: {report.readinessAndForecast.confidenceLevel.toUpperCase()}
            </span>
          </div>

          {/* Readiness & Forecasting */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Exam Readiness & Statistical Performance Forecast
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {report.readinessAndForecast.projectionDisclaimer}
              </p>
            </div>

            {report.readinessAndForecast.status === 'insufficient_data' ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-6 text-center space-y-3">
                <HelpCircle className="w-8 h-8 text-indigo-500 mx-auto" />
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Insufficient Practice Data for Statistical Forecasting
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                  We refuse to invent a readiness score without real practice evidence. Complete a
                  quick 8-question calibrated assessment to generate your initial statistical band.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onLaunchTargetedPractice({
                      subject: subjectForAction,
                      topic:
                        report.topicPriorities[0]?.topic ||
                        `${report.datasetAudit.examBoardName} Diagnostic`,
                      difficulty: 'Intermediate',
                      questionCount: 8,
                    })
                  }
                  className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 shrink-0" />
                  <span>Run Calibrated Baseline Quiz</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Readiness Index
                    </div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {report.readinessAndForecast.readinessScorePct}%
                    </div>
                    <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                      {report.readinessAndForecast.readinessLabel}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Projected Score (Range)
                    </div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {report.readinessAndForecast.projectedScorePct}%
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums mt-0.5">
                      90% Band: {report.readinessAndForecast.confidenceIntervalPct?.[0]}% –{' '}
                      {report.readinessAndForecast.confidenceIntervalPct?.[1]}%
                    </div>
                  </div>

                  {report.readinessAndForecast.projectedBoardGrade && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Estimated Board Equivalence
                      </div>
                      <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {report.readinessAndForecast.projectedBoardGrade.gradeBadge}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {report.readinessAndForecast.projectedBoardGrade.scaledScoreText}
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Evidence Base
                    </div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {report.readinessAndForecast.relevantAttemptsCount} quizzes
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums mt-0.5">
                      Syllabus topic coverage: {report.readinessAndForecast.topicCoveragePct}%
                    </div>
                  </div>
                </div>

                {/* Forecast Trajectory Chart */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    30-Day Statistical Trajectory (Baseline vs Targeted Revision)
                  </h3>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={report.readinessAndForecast.trajectory}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="horizonLabel" tick={{ fontSize: 12 }} />
                        <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Area
                          type="monotone"
                          dataKey="upperBoundPct"
                          name="Upper Uncertainty Bound %"
                          fill="#6366f1"
                          fillOpacity={0.12}
                          stroke="none"
                        />
                        <Area
                          type="monotone"
                          dataKey="lowerBoundPct"
                          name="Lower Uncertainty Bound %"
                          fill="#ffffff"
                          fillOpacity={0.05}
                          stroke="none"
                        />
                        <Line
                          type="monotone"
                          dataKey="baselineProjectedPct"
                          name="Baseline Pace %"
                          stroke="#64748b"
                          strokeWidth={2}
                          strokeDasharray="4 4"
                        />
                        <Line
                          type="monotone"
                          dataKey="withTargetedRevisionPct"
                          name="With Priority Revision %"
                          stroke="#10b981"
                          strokeWidth={2.5}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Time Management Analyzer */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Examination Time Management & Section Pacing
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {report.timeManagement.boardTotalDurationMinutes} total mins ·{' '}
                  {report.timeManagement.boardTotalMarks} marks ·{' '}
                  {report.timeManagement.recommendedMinutesPerMark} min/mark
                </p>
              </div>
              <div className="text-xs font-semibold tabular-nums">
                {report.timeManagement.pacingStatus === 'optimal' && (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Pacing Optimal ({report.timeManagement.learnerAvgSecondsPerQuestion}s/q)
                  </span>
                )}
                {report.timeManagement.pacingStatus === 'too_slow' && (
                  <span className="text-rose-600 dark:text-rose-400">
                    Over Time Target (+{report.timeManagement.pacingDeltaSeconds}s/q)
                  </span>
                )}
                {report.timeManagement.pacingStatus === 'rushing_risk' && (
                  <span className="text-amber-600 dark:text-amber-400">
                    Rushing Risk ({report.timeManagement.learnerAvgSecondsPerQuestion}s/q)
                  </span>
                )}
                {report.timeManagement.pacingStatus === 'no_timing_data' && (
                  <span className="text-slate-500 dark:text-slate-400">
                    No Timed Quiz Logs Recorded Yet
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {report.timeManagement.sectionAllocations.map((alloc) => (
                <div
                  key={alloc.section}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-1"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {alloc.section}
                  </div>
                  <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {alloc.recommendedMinutes} mins active
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    +{alloc.reviewBufferMinutes} mins checking buffer ({alloc.marksSharePct}% marks)
                  </div>
                </div>
              ))}
            </div>

            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
              {report.timeManagement.pacingRecommendations.map((rec, idx) => (
                <li key={idx}>{rec}</li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* TAB 4: QUESTION PATTERN COMPARISON */}
      {activeSubTab === 'comparison' && (
        <div role="tabpanel" className="space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Side-by-Side Question Pattern Comparison
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {comparisonResult.comparisonLimitationNotice}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setComparisonMode('boards')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    comparisonMode === 'boards'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Compare Exam Boards
                </button>
                <button
                  type="button"
                  onClick={() => setComparisonMode('subjects')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    comparisonMode === 'subjects'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Compare Subjects ({report.datasetAudit.examBoardName})
                </button>
              </div>
            </div>

            {comparisonMode === 'boards' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label
                    htmlFor="cmp-left-board"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Left Examination Board
                  </label>
                  <select
                    id="cmp-left-board"
                    value={compareLeftBoard}
                    onChange={(e) => setCompareLeftBoard(e.target.value as ExamFormatId)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {COMPARE_BOARDS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.shortName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cmp-right-board"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Right Examination Board
                  </label>
                  <select
                    id="cmp-right-board"
                    value={compareRightBoard}
                    onChange={(e) => setCompareRightBoard(e.target.value as ExamFormatId)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {COMPARE_BOARDS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label
                    htmlFor="cmp-left-subject"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Left Subject
                  </label>
                  <select
                    id="cmp-left-subject"
                    value={compareLeftSubject}
                    onChange={(e) => setCompareLeftSubject(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {availableSubjects.map((s) => (
                      <option key={s} value={s}>
                        {s === 'All' ? 'Default First Subject' : s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="cmp-right-subject"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Right Subject
                  </label>
                  <select
                    id="cmp-right-subject"
                    value={compareRightSubject}
                    onChange={(e) => setCompareRightSubject(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {availableSubjects.map((s) => (
                      <option key={s} value={s}>
                        {s === 'All' ? 'Default Second Subject' : s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Side-by-Side Comparison Metrics Table */}
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-semibold">Metric</th>
                    <th className="py-2 px-3 font-semibold text-indigo-600 dark:text-indigo-400">
                      {comparisonResult.leftLabel}
                    </th>
                    <th className="py-2 pl-3 font-semibold text-emerald-600 dark:text-emerald-400">
                      {comparisonResult.rightLabel}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-slate-700 dark:text-slate-300">
                      Observed Sample Size
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.leftSampleSize} items
                    </td>
                    <td className="py-2.5 pl-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.rightSampleSize} items
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-slate-700 dark:text-slate-300">
                      Combined Paper Duration
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.leftDurationMinutes} mins
                    </td>
                    <td className="py-2.5 pl-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.rightDurationMinutes} mins
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-slate-700 dark:text-slate-300">
                      Target Question Pacing
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.leftSecondsPerQuestion}s / question
                    </td>
                    <td className="py-2.5 pl-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.rightSecondsPerQuestion}s / question
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-slate-700 dark:text-slate-300">
                      Objective Marks Share
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.leftObjectiveSharePct}%
                    </td>
                    <td className="py-2.5 pl-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.rightObjectiveSharePct}%
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-slate-700 dark:text-slate-300">
                      Structured Theory & Essay Share
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.leftTheorySharePct}%
                    </td>
                    <td className="py-2.5 pl-3 font-bold text-slate-900 dark:text-white">
                      {comparisonResult.rightTheorySharePct}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Top Topics · {comparisonResult.leftLabel}
                </div>
                {comparisonResult.leftTopTopics.length > 0 ? (
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {comparisonResult.leftTopTopics.map((t) => (
                      <li key={t.topic} className="flex justify-between gap-2 tabular-nums">
                        <span className="truncate">{t.topic}</span>
                        <span className="font-semibold">{t.pct}%</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">No items archived</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Overlapping Syllabus Topics
                </div>
                {comparisonResult.overlappingTopics.length > 0 ? (
                  <ul className="space-y-1 text-xs text-emerald-700 dark:text-emerald-400">
                    {comparisonResult.overlappingTopics.slice(0, 5).map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Distinct topic sets in observed sample
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Top Topics · {comparisonResult.rightLabel}
                </div>
                {comparisonResult.rightTopTopics.length > 0 ? (
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {comparisonResult.rightTopTopics.map((t) => (
                      <li key={t.topic} className="flex justify-between gap-2 tabular-nums">
                        <span className="truncate">{t.topic}</span>
                        <span className="font-semibold">{t.pct}%</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">No items archived</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5 space-y-1.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Key Structural Differences
              </div>
              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                {comparisonResult.keyDifferences.map((diff, i) => (
                  <li key={i}>{diff}</li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: PERSONAL EXAM STRATEGY GENERATOR */}
      {activeSubTab === 'strategy' && (
        <div role="tabpanel" className="space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Personal Examination Preparation Strategy
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {report.personalStrategy.overallFocusSummary}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums shrink-0">
                <span className="text-indigo-600 dark:text-indigo-400">
                  Target: {report.personalStrategy.recommendedWeeklyHours} hrs/week
                </span>
                {report.personalStrategy.daysUntilExam !== null && (
                  <>
                    <span className="text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {report.personalStrategy.daysUntilExam} days left
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* 3 Study Phases */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {report.personalStrategy.phases.map((phase) => (
                <div
                  key={phase.phaseTitle}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {phase.phaseTitle}
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {phase.allocationPct}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {phase.guidance}
                  </p>
                  {phase.focusTopics.length > 0 && (
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200 pt-1">
                      Focus: {phase.focusTopics.join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Actionable Drills */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recommended Action Steps
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {report.personalStrategy.actionableRecommendations.map((act) => (
                <div
                  key={act.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {act.title}
                      </span>
                      <span
                        className={`text-xs font-semibold uppercase ${
                          act.priority === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {act.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{act.reason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchTargetedPractice({
                          subject: act.subject,
                          topic: act.topic,
                          difficulty: act.recommendedDifficulty,
                          questionCount: act.recommendedQuestionCount,
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Launch {act.recommendedQuestionCount}Q Practice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenNotesForTopic(act.topic, selectedBoard)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>Open Revision Notes</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Exam Hall Checklist */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Exam-Hall Execution Checklist</span>
              </h2>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-5">
                {report.personalStrategy.examHallChecklist.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={onOpenExamSimulator}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
            >
              <span>Run Full Timed Exam Simulator</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </section>
        </div>
      )}
    </div>
  );
};
