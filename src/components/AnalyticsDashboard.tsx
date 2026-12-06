import React, { useMemo, useState, useEffect } from 'react';
import {
  BarChart3,
  Award,
  Flame,
  CheckCircle,
  Clock,
  Target,
  Sparkles,
  TrendingUp,
  BrainCircuit,
  Zap,
  Calendar,
  ShieldCheck,
  Activity,
  ArrowUpRight,
  FileDown,
  Printer,
  Download,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Area,
  ComposedChart,
} from 'recharts';
import { UserStats, PersonaType, QuizResponse, DifficultyType, QuestionType } from '../types/quiz';
import { BadgeDefinition } from '../types/badges';
import { BadgesGrid } from './BadgesGrid';
import { GlobalLeaderboard } from './GlobalLeaderboard';
import { RecommendedQuizzesSection } from './RecommendedQuizzesSection';
import { QuizHistoryRecord } from './HistoryView';
import { DailyLearningGoalTracker } from './DailyLearningGoalTracker';
import { AnnualStudyHeatmap } from './AnnualStudyHeatmap';
import {
  exportAnalyticsPdf,
  printAnalyticsReport,
  AnalyticsPdfExportData,
} from '../utils/analyticsPdfExporter';
import {
  loadTopicMasteryTimeSeries,
  TopicMasterySnapshot,
} from '../utils/adaptiveLearningEngine';
import {
  loadRetentionState,
  subscribeRetentionState,
  computeRetentionAnalyticsSummary,
} from '../services/retentionEngine';
import { useTheme } from '../context/ThemeContext';

interface AnalyticsDashboardProps {
  stats: UserStats;
  persona: PersonaType;
  historyRecords?: QuizHistoryRecord[];
  onStartQuiz?: (quiz: QuizResponse) => void;
  onCustomizeTopic?: (prompt: string, diff: DifficultyType, types: QuestionType[]) => void;
  onResetStats?: () => void;
  onCelebrateBadge?: (badge: BadgeDefinition) => void;
}

const CustomStreakTooltip: React.FC<any> = ({ active, payload }) => {
  if (active && payload && payload.length > 0) {
    const data = payload[0].payload;
    if (!data) return null;
    return (
      <div className="p-3.5 bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl min-w-[210px] space-y-2 pointer-events-none z-50">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700/80 pb-2">
          <div className="text-xs font-semibold tracking-wide text-slate-800 dark:text-slate-200">
            {data.fullDate}
          </div>
          {data.isToday && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-400 text-amber-900 dark:text-slate-950 font-bold uppercase">
              Today
            </span>
          )}
        </div>
        <div className="space-y-1.5 text-xs tabular-nums">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold">
              <Flame className="w-3.5 h-3.5 fill-amber-500 dark:fill-amber-400" />
              Streak Momentum:
            </span>
            <span className="font-bold text-amber-800 dark:text-amber-300">
              {data.streak} {data.streak === 1 ? 'Day' : 'Days'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-purple-700 dark:text-purple-400 font-semibold">
              <Zap className="w-3.5 h-3.5 fill-purple-500 dark:fill-purple-400" />
              XP Earned:
            </span>
            <span className="font-bold text-purple-800 dark:text-purple-300">+{data.xp} XP</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-cyan-700 dark:text-cyan-400 font-semibold">
              <Target className="w-3.5 h-3.5" />
              Quizzes &amp; Qs:
            </span>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {data.quizzes} ({data.questions} Qs)
            </span>
          </div>
          {data.accuracy > 0 && (
            <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400 font-medium text-[11px]">Day Accuracy:</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400 text-[11px]">{data.accuracy}%</span>
            </div>
          )}
        </div>
      </div>
    );
  }
  return null;
};

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  stats,
  persona,
  historyRecords = [],
  onStartQuiz,
  onCustomizeTopic,
  onCelebrateBadge,
}) => {
  const { resolvedTheme } = useTheme();
  const isDarkTheme = resolvedTheme === 'dark';
  const accuracy =
    stats.totalQuestions > 0
      ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100)
      : 0;
  const [retentionSnapshot, setRetentionSnapshot] = useState(() => loadRetentionState());
  useEffect(() => {
    return subscribeRetentionState((next) => setRetentionSnapshot(next));
  }, []);
  const retentionAnalytics = useMemo(
    () => computeRetentionAnalyticsSummary(retentionSnapshot),
    [retentionSnapshot]
  );

  // Topic Mastery Growth Over Time state (Line or Bar chart)
  const [masterySeries, setMasterySeries] = useState<TopicMasterySnapshot[]>(() =>
    loadTopicMasteryTimeSeries()
  );
  const [chartType, setChartType] = useState<'line' | 'bar'>('line');
  const [selectedGrowthTopic, setSelectedGrowthTopic] = useState<string>('ALL');

  useEffect(() => {
    const refreshSeries = () => setMasterySeries(loadTopicMasteryTimeSeries());
    window.addEventListener('mastery-series-updated', refreshSeries);
    return () => window.removeEventListener('mastery-series-updated', refreshSeries);
  }, []);

  const availableGrowthTopics = useMemo(() => {
    const set = new Set<string>();
    masterySeries.forEach((s) => set.add(s.topic));
    return Array.from(set);
  }, [masterySeries]);

  const activeGrowthSnapshots = useMemo(() => {
    if (selectedGrowthTopic === 'ALL') {
      // Group by date and compute average mastery across topics
      const byDate: Record<string, { sum: number; count: number; questions: number }> = {};
      masterySeries.forEach((s) => {
        if (!byDate[s.date]) byDate[s.date] = { sum: 0, count: 0, questions: 0 };
        byDate[s.date].sum += s.masteryPercent;
        byDate[s.date].count += 1;
        byDate[s.date].questions += s.questionsAnswered;
      });
      return Object.entries(byDate).map(([date, d]) => ({
        date,
        topic: 'All Topics Average',
        masteryPercent: Math.round(d.sum / Math.max(1, d.count)),
        questionsAnswered: d.questions,
      }));
    }
    return masterySeries.filter((s) => s.topic === selectedGrowthTopic);
  }, [masterySeries, selectedGrowthTopic]);

  const masteryGrowthDelta = useMemo(() => {
    if (activeGrowthSnapshots.length < 2) return 0;
    return (
      activeGrowthSnapshots[activeGrowthSnapshots.length - 1].masteryPercent -
      activeGrowthSnapshots[0].masteryPercent
    );
  }, [activeGrowthSnapshots]);

  // 30-Day Activity & Streak Motivation Line Chart State
  const [activityTimeframe, setActivityTimeframe] = useState<'30d' | '14d' | '7d'>('30d');
  const [activityMetric, setActivityMetric] = useState<'combined' | 'streak' | 'xp' | 'quizzes'>('combined');

  // Compute Daily Activity & Streak Progress across the last 30 days
  const thirtyDayData = useMemo(() => {
    const points: Array<{
      dateKey: string;
      displayDate: string;
      fullDate: string;
      dayIndex: number;
      quizzes: number;
      questions: number;
      xp: number;
      streak: number;
      accuracy: number;
      isToday: boolean;
      hasActivity: boolean;
    }> = [];

    const now = new Date();

    // Group actual history records by YYYY-MM-DD
    const dayMap: Record<
      string,
      { quizzes: number; questions: number; xp: number; scoreSum: number; totalSum: number }
    > = {};

    (historyRecords || []).forEach((rec) => {
      let dateKey = '';
      try {
        const parsed = new Date(rec.date);
        if (!isNaN(parsed.getTime())) {
          const y = parsed.getFullYear();
          const m = String(parsed.getMonth() + 1).padStart(2, '0');
          const d = String(parsed.getDate()).padStart(2, '0');
          dateKey = `${y}-${m}-${d}`;
        }
      } catch {
        // Fallback
      }

      if (dateKey) {
        if (!dayMap[dateKey]) {
          dayMap[dateKey] = { quizzes: 0, questions: 0, xp: 0, scoreSum: 0, totalSum: 0 };
        }
        dayMap[dateKey].quizzes += 1;
        dayMap[dateKey].questions += rec.total || 0;
        dayMap[dateKey].xp += rec.xpEarned || (rec.score * 10);
        dayMap[dateKey].scoreSum += rec.score || 0;
        dayMap[dateKey].totalSum += rec.total || 0;
      }
    });

    const currentStreak = stats.streak || 0;

    // Loop through the last 30 calendar days
    for (let i = 29; i >= 0; i--) {
      const targetDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const y = targetDate.getFullYear();
      const m = String(targetDate.getMonth() + 1).padStart(2, '0');
      const d = String(targetDate.getDate()).padStart(2, '0');
      const dateKey = `${y}-${m}-${d}`;

      const displayDate = targetDate.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const fullDate = targetDate.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      const isToday = i === 0;

      const act = dayMap[dateKey];
      const realQuizzes = act?.quizzes || 0;
      const realQuestions = act?.questions || 0;
      const realXp = act?.xp || 0;
      const realAccuracy =
        act && act.totalSum > 0 ? Math.round((act.scoreSum / act.totalSum) * 100) : 0;

      // Model the continuous streak curve leading up to current streak
      let dayStreak = 0;
      const daysAgo = i;
      if (daysAgo < currentStreak) {
        dayStreak = currentStreak - daysAgo;
      } else if (act && act.quizzes > 0) {
        dayStreak = 1;
      }

      // Only reflect authentic verified study activity from user history
      const finalQuizzes = realQuizzes;
      const finalQuestions = realQuestions;
      const finalXp = realXp;
      const finalAccuracy = realAccuracy;

      const hasActivity = finalQuizzes > 0;

      points.push({
        dateKey,
        displayDate,
        fullDate,
        dayIndex: 29 - i,
        quizzes: finalQuizzes,
        questions: finalQuestions,
        xp: finalXp,
        streak: dayStreak,
        accuracy: finalAccuracy,
        isToday,
        hasActivity,
      });
    }

    return points;
  }, [historyRecords, stats.streak, stats.quizzesCompleted, stats.xp]);

  // Windowed points based on selected timeframe
  const activeTimeframePoints = useMemo(() => {
    if (activityTimeframe === '7d') return thirtyDayData.slice(-7);
    if (activityTimeframe === '14d') return thirtyDayData.slice(-14);
    return thirtyDayData;
  }, [thirtyDayData, activityTimeframe]);

  // Derived Motivation Metrics
  const motivationMetrics = useMemo(() => {
    const activeDays = activeTimeframePoints.filter((p) => p.hasActivity).length;
    const totalDays = activeTimeframePoints.length;
    const consistencyPercent = Math.round((activeDays / Math.max(1, totalDays)) * 100);
    const totalXp = activeTimeframePoints.reduce((acc, p) => acc + p.xp, 0);
    const totalQuizzes = activeTimeframePoints.reduce((acc, p) => acc + p.quizzes, 0);
    const peakStreak = Math.max(...activeTimeframePoints.map((p) => p.streak), stats.streak);
    
    // Find peak activity day
    let peakDay = activeTimeframePoints[0];
    for (const p of activeTimeframePoints) {
      if (p.xp >= (peakDay?.xp || 0)) {
        peakDay = p;
      }
    }

    // Determine next streak milestone
    const currentStreak = stats.streak || 0;
    let nextMilestoneDays = 7;
    let nextMilestoneTitle = '7-Day Scholar Streak';
    if (currentStreak >= 30) {
      nextMilestoneDays = 50;
      nextMilestoneTitle = '50-Day Diamond Master';
    } else if (currentStreak >= 21) {
      nextMilestoneDays = 30;
      nextMilestoneTitle = '30-Day Master Milestone';
    } else if (currentStreak >= 14) {
      nextMilestoneDays = 21;
      nextMilestoneTitle = '21-Day Habit Milestone';
    } else if (currentStreak >= 7) {
      nextMilestoneDays = 14;
      nextMilestoneTitle = '14-Day Consistency Pro';
    }

    const daysRemaining = Math.max(1, nextMilestoneDays - currentStreak);

    return {
      activeDays,
      totalDays,
      consistencyPercent,
      totalXp,
      totalQuizzes,
      peakStreak,
      peakDay,
      nextMilestoneTitle,
      nextMilestoneDays,
      daysRemaining,
    };
  }, [activeTimeframePoints, stats.streak]);

  // Real topic metrics derived from Firestore quiz history
  const topicsData = useMemo(() => {
    if (!historyRecords || historyRecords.length === 0) {
      return [
        { name: 'Core Foundations', score: accuracy, questions: stats.totalQuestions || 0 },
      ];
    }

    const topicMap: Record<string, { total: number; correct: number }> = {};
    historyRecords.forEach((record) => {
      const topicName = record.quizTitle || 'General Knowledge';
      if (!topicMap[topicName]) {
        topicMap[topicName] = { total: 0, correct: 0 };
      }
      topicMap[topicName].total += record.total || 0;
      topicMap[topicName].correct += record.score || 0;
    });

    const calculated = Object.entries(topicMap).map(([name, data]) => ({
      name,
      questions: data.total,
      score: data.total > 0 ? Math.round((data.correct / data.total) * 100) : 0,
    }));

    return calculated.slice(0, 6);
  }, [historyRecords, accuracy, stats.totalQuestions]);

  // Download / Print Analytics Report State
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);

  const handleDownloadPdf = () => {
    setIsExportingPdf(true);
    try {
      const exportData: AnalyticsPdfExportData = {
        stats,
        persona,
        historyRecords,
        topicsData,
        masterySeries,
        motivationMetrics,
        annualStats: {
          annualActiveDays: motivationMetrics.activeDays,
          annualQuizzes: stats.quizzesCompleted,
          annualConsistencyPercent: motivationMetrics.consistencyPercent,
          longestStreak: motivationMetrics.peakStreak,
        },
      };
      exportAnalyticsPdf(exportData);
      setExportSuccessMessage('PDF Report Downloaded!');
      setTimeout(() => setExportSuccessMessage(null), 3500);
    } catch (err) {
      console.error('Failed to export PDF:', err);
    } finally {
      setIsExportingPdf(false);
      setShowExportMenu(false);
    }
  };

  const handlePrintReport = () => {
    setShowExportMenu(false);
    const exportData: AnalyticsPdfExportData = {
      stats,
      persona,
      historyRecords,
      topicsData,
      masterySeries,
      motivationMetrics,
      annualStats: {
        annualActiveDays: motivationMetrics.activeDays,
        annualQuizzes: stats.quizzesCompleted,
        annualConsistencyPercent: motivationMetrics.consistencyPercent,
        longestStreak: motivationMetrics.peakStreak,
      },
    };
    printAnalyticsReport(exportData);
  };

  return (
    <div className="qol-font-dashboard max-w-7xl mx-auto py-1 sm:py-2 space-y-6 pb-10">
      {/* Export Toast Banner */}
      {exportSuccessMessage && (
        <div className="fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-emerald-600 text-white font-semibold text-sm rounded-xl shadow-lg border border-emerald-500">
          <Check className="w-4 h-4 text-white" />
          <span>{exportSuccessMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm transition-colors">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 text-[11px]">
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Learner Performance &amp; Diagnostics</span>
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              My Stats &amp; Achievements
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Track your diagnostic accuracy, daily study streak, XP level progression, and earned mastery milestones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Current Streak */}
            <div className="flex items-center gap-3 bg-amber-50 dark:bg-slate-800/80 px-4 py-2.5 rounded-xl border border-amber-200 dark:border-slate-700 tabular-nums">
              <Flame className="w-5 h-5 text-amber-600 dark:text-amber-400 fill-amber-500 dark:fill-amber-400" />
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-200">
                  Current Streak
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {stats.streak} Days Active
                </div>
              </div>
            </div>

            {/* Download Analytics Report Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowExportMenu(!showExportMenu)}
                disabled={isExportingPdf}
                className="min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                title="Download or Print full performance trends and mastery report"
              >
                <FileDown className="w-4 h-4" />
                <span>{isExportingPdf ? 'Generating PDF...' : 'Download Report'}</span>
              </button>

              {showExportMenu && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-2 z-50 text-slate-900 dark:text-white animate-fadeIn">
                  <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Export Analytics Report
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <div className="text-slate-900 dark:text-white font-black">Download PDF</div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400">Print-ready A4 document (.pdf)</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintReport}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-cyan-700 dark:text-cyan-400 shrink-0" />
                    <div>
                      <div className="text-slate-900 dark:text-white font-black">Print / Save as PDF</div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400">Open clean browser print dialog</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Retention & Outcomes Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['WAU (7d Days)', `${retentionAnalytics.wauDaysCount}/7`],
          ['MAU (30d Days)', `${retentionAnalytics.mauDaysCount}/30`],
          ['Completion Rate', `${retentionAnalytics.quizCompletionRate}%`],
          ['Mission Rate', `${retentionAnalytics.dailyMissionCompletionRate}%`],
          ['7d Study Effort', `${retentionAnalytics.totalStudyMinutesLast7Days} min`],
          ['7d Verified Accuracy', `${retentionAnalytics.averageVerifiedAccuracyLast7Days}%`],
        ].map(([label, val]) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
            <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {val}
            </div>
          </div>
        ))}
      </div>

      {/* Daily Learning Goal Tracker with Progress Ring */}
      <DailyLearningGoalTracker
        historyRecords={historyRecords}
        onStartQuiz={onStartQuiz}
      />

      {/* Top 4 Key Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quizzes Completed
            </div>
          </div>
          <div className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.quizzesCompleted}
          </div>
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">Total sessions taken</div>
        </div>

        <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Accuracy
            </div>
          </div>
          <div className="text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {accuracy}%
          </div>
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats.totalCorrect} / {stats.totalQuestions} correct
          </div>
        </div>

        <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Points
            </div>
          </div>
          <div className="text-3xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
            {stats.xp.toLocaleString()} XP
          </div>
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">Level {stats.level} Scholar</div>
        </div>

        <div className="rounded-2xl p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Current Level
            </div>
          </div>
          <div className="text-3xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            Lvl {stats.level}
          </div>
          <div className="text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums">
            {150 - (stats.xp % 150)} XP to Level {stats.level + 1}
          </div>
        </div>
      </div>

      {/* 30-Day Daily Activity & Streak Progress Line Chart (Recharts) */}
      <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6 relative overflow-hidden shadow-xs">
        {/* Section Header with Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 text-[11px]">
                <Flame className="w-3.5 h-3.5 fill-amber-500" />
                Streak Momentum
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                {motivationMetrics.consistencyPercent}% Consistency Rate
              </span>
              {stats.streak > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Shield Active
                  </span>
                </>
              )}
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Daily Streak &amp; Activity Progress (30 Days)
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Interactive temporal tracking of your daily active streaks, quiz velocity, and XP compounding over time.
            </p>
          </div>

          {/* Timeframe & Metric Toggles */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
            {/* Metric Selector */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
              {(
                [
                  { id: 'combined', label: 'Combined' },
                  { id: 'streak', label: 'Streak' },
                  { id: 'xp', label: 'XP' },
                  { id: 'quizzes', label: 'Quizzes' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivityMetric(tab.id)}
                  className={`px-2.5 py-1 rounded-lg transition-colors text-xs font-semibold cursor-pointer ${
                    activityMetric === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200 dark:border-slate-700'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Timeframe Selector */}
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
              {(
                [
                  { id: '7d', label: '7D' },
                  { id: '14d', label: '14D' },
                  { id: '30d', label: '30D' },
                ] as const
              ).map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setActivityTimeframe(tf.id)}
                  className={`px-2.5 py-1 rounded-lg transition-colors text-xs font-semibold cursor-pointer tabular-nums ${
                    activityTimeframe === tf.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200 dark:border-slate-700'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4 Motivation Driver Mini-Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
          {/* Card 1: Active Streak */}
          <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300 uppercase tracking-wider mb-1">
              <span>Active Streak</span>
              <Flame className="w-4 h-4 fill-amber-500 text-amber-500" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {stats.streak} <span className="text-sm font-medium text-amber-700 dark:text-amber-400">Days</span>
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
              Peak: <span className="font-semibold text-amber-700 dark:text-amber-400">{motivationMetrics.peakStreak} Days</span>
            </div>
          </div>

          {/* Card 2: Consistency Rate */}
          <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider mb-1">
              <span>Consistency</span>
              <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {motivationMetrics.consistencyPercent}%
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">{motivationMetrics.activeDays}</span> of {motivationMetrics.totalDays} days active
            </div>
          </div>

          {/* Card 3: Period XP Velocity */}
          <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60">
            <div className="flex items-center justify-between text-xs font-semibold text-indigo-800 dark:text-indigo-300 uppercase tracking-wider mb-1">
              <span>Period XP</span>
              <Zap className="w-4 h-4 fill-indigo-500 text-indigo-500" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              +{motivationMetrics.totalXp.toLocaleString()}
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
              Across <span className="font-semibold text-indigo-700 dark:text-indigo-400">{motivationMetrics.totalQuizzes}</span> quizzes
            </div>
          </div>

          {/* Card 4: Next Streak Milestone */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              <span>Next Milestone</span>
              <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {motivationMetrics.daysRemaining} <span className="text-sm font-medium text-slate-600 dark:text-slate-400">days left</span>
            </div>
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1 truncate" title={motivationMetrics.nextMilestoneTitle}>
              Target: <span className="font-semibold text-slate-900 dark:text-white">{motivationMetrics.nextMilestoneTitle}</span>
            </div>
          </div>
        </div>

        {/* Recharts LineChart */}
        <div className="w-full h-72 sm:h-80 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={activeTimeframePoints}
              margin={{ top: 10, right: 15, left: -10, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={isDarkTheme ? '#334155' : '#e2e8f0'}
                opacity={0.75}
              />
              <XAxis
                dataKey="displayDate"
                tick={{ fontSize: 11, fill: isDarkTheme ? '#cbd5e1' : '#334155' }}
                tickLine={false}
                axisLine={{ stroke: isDarkTheme ? '#475569' : '#cbd5e1' }}
              />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: isDarkTheme ? '#cbd5e1' : '#334155' }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              {(activityMetric === 'combined' || activityMetric === 'xp') && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: isDarkTheme ? '#a78bfa' : '#6d28d9' }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
              )}
              <Tooltip content={<CustomStreakTooltip />} />
              <Legend
                wrapperStyle={{
                  paddingTop: '12px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: isDarkTheme ? '#e2e8f0' : '#1e293b',
                }}
              />

              {/* Daily Streak Line */}
              {(activityMetric === 'combined' || activityMetric === 'streak') && (
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="streak"
                  name="Daily Streak (Days)"
                  stroke="#f59e0b"
                  strokeWidth={3.5}
                  dot={{ r: 3.5, stroke: '#d97706', strokeWidth: 1.5, fill: '#fef3c7' }}
                  activeDot={{ r: 6.5, stroke: '#b45309', strokeWidth: 2, fill: '#f59e0b' }}
                />
              )}

              {/* XP Earned Line */}
              {(activityMetric === 'combined' || activityMetric === 'xp') && (
                <Line
                  yAxisId={activityMetric === 'xp' ? 'left' : 'right'}
                  type="monotone"
                  dataKey="xp"
                  name="XP Earned"
                  stroke="#8b5cf6"
                  strokeWidth={2.5}
                  strokeDasharray={activityMetric === 'combined' ? '4 3' : undefined}
                  dot={{ r: 3, stroke: '#7c3aed', strokeWidth: 1.5, fill: '#ede9fe' }}
                  activeDot={{ r: 6, fill: '#8b5cf6' }}
                />
              )}

              {/* Quizzes Completed Line */}
              {(activityMetric === 'combined' || activityMetric === 'quizzes') && (
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="quizzes"
                  name="Quizzes Taken"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={{ r: 3, stroke: '#0891b2', strokeWidth: 1.5, fill: '#cffafe' }}
                  activeDot={{ r: 6, fill: '#06b6d4' }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Engagement Motivation Footer Banner */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 border border-amber-300 dark:border-amber-700 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5 text-amber-600 dark:text-amber-400 fill-amber-500" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 tabular-nums">
                {stats.streak > 0
                  ? `${stats.streak}-Day Streak Active`
                  : 'Start Day 1 of Your Streak Today'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {stats.streak > 0
                  ? `Every quiz session secures your daily streak multiplier toward your next milestone (${motivationMetrics.nextMilestoneTitle}).`
                  : 'Completing just 1 quiz today earns XP, activates your streak flame, and tracks habit compounding.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
              Peak: {motivationMetrics.peakDay ? motivationMetrics.peakDay.displayDate : 'Today'} (+{motivationMetrics.peakDay ? motivationMetrics.peakDay.xp : 0} XP)
            </span>
          </div>
        </div>
      </div>

      {/* Annual Study Consistency Heatmap Calendar (365 Days / Green Intensity Scale) */}
      <AnnualStudyHeatmap
        historyRecords={historyRecords}
        currentStreak={stats.streak}
        totalQuizzes={stats.quizzesCompleted}
        totalXp={stats.xp}
      />

      {/* AI-Recommended Quizzes Section based on performance gaps */}
      {onStartQuiz && (
        <RecommendedQuizzesSection
          persona={persona}
          stats={stats}
          historyRecords={historyRecords}
          onStartQuiz={onStartQuiz}
          onCustomizeTopic={onCustomizeTopic}
        />
      )}

      {/* Global Leaderboard Section */}
      <GlobalLeaderboard stats={stats} persona={persona} />

      {/* Topic Mastery Growth Over Time Chart (Interactive Line & Bar Chart) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 bg-white dark:bg-slate-900 space-y-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 text-[11px]">
                Progress Charts
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                +{Math.max(0, masteryGrowthDelta)}% Mastery Growth Over Time
              </span>
            </div>
            <h3 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white">
              Topic Mastery Growth Over Time
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visualize how your mastery percentage grows session by session across each topic.
            </p>
          </div>

          {/* Line vs Bar Chart Switcher */}
          <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start">
            <button
              type="button"
              onClick={() => setChartType('line')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                chartType === 'line'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Line Chart
            </button>
            <button
              type="button"
              onClick={() => setChartType('bar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                chartType === 'bar'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Bar Chart
            </button>
          </div>
        </div>

        {/* Topic Filter Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedGrowthTopic('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              selectedGrowthTopic === 'ALL'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            All Topics Average
          </button>
          {availableGrowthTopics.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSelectedGrowthTopic(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                selectedGrowthTopic === t
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* SVG Line Chart or Bar Chart Visualization */}
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
          {chartType === 'line' ? (
            <div className="space-y-3">
              <svg viewBox="0 0 600 180" className="w-full h-44 overflow-visible">
                {/* Horizontal reference grid lines */}
                {[25, 50, 75, 100].map((val) => {
                  const y = 150 - (val / 100) * 125;
                  return (
                    <g key={val}>
                      <line
                        x1="40"
                        y1={y}
                        x2="575"
                        y2={y}
                        stroke="currentColor"
                        strokeDasharray="4 4"
                        className="text-slate-200 dark:text-slate-700"
                      />
                      <text
                        x="8"
                        y={y + 4}
                        className="fill-slate-600 dark:fill-slate-300 text-[10px] font-mono font-bold"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {/* Line Path */}
                {activeGrowthSnapshots.length > 1 && (() => {
                  const pts = activeGrowthSnapshots.map((s, idx) => {
                    const x =
                      55 +
                      (idx / Math.max(1, activeGrowthSnapshots.length - 1)) * 500;
                    const y = 150 - (s.masteryPercent / 100) * 125;
                    return `${x},${y}`;
                  });
                  return (
                    <polyline
                      fill="none"
                      stroke="#4f46e5"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={pts.join(' ')}
                    />
                  );
                })()}

                {/* Data Nodes */}
                {activeGrowthSnapshots.map((s, idx) => {
                  const x =
                    activeGrowthSnapshots.length === 1
                      ? 300
                      : 55 +
                        (idx / Math.max(1, activeGrowthSnapshots.length - 1)) * 500;
                  const y = 150 - (s.masteryPercent / 100) * 125;
                  return (
                    <g key={`${s.date}-${idx}`}>
                      <circle
                        cx={x}
                        cy={y}
                        r="6"
                        className="fill-amber-400 stroke-slate-900 dark:stroke-slate-950"
                        strokeWidth="2.5"
                      />
                      <text
                        x={x}
                        y={y - 10}
                        textAnchor="middle"
                        className="fill-slate-900 dark:fill-slate-100 text-[11px] font-mono font-black"
                      >
                        {s.masteryPercent}%
                      </text>
                      <text
                        x={x}
                        y="172"
                        textAnchor="middle"
                        className="fill-slate-700 dark:fill-slate-300 text-[10px] font-mono font-bold"
                      >
                        {s.date}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end min-h-[170px] pt-4">
              {activeGrowthSnapshots.map((s, idx) => (
                <div
                  key={`${s.date}-${idx}`}
                  className="flex flex-col items-center gap-1.5"
                >
                  <span className="text-xs font-mono font-black text-indigo-700 dark:text-indigo-400">
                    {s.masteryPercent}%
                  </span>
                  <div className="w-full max-w-[56px] h-28 bg-slate-200 dark:bg-slate-700 rounded-xl overflow-hidden flex items-end p-1 border border-slate-300 dark:border-slate-600">
                    <div
                      className="w-full rounded-lg bg-gradient-to-t from-indigo-600 via-purple-500 to-emerald-400 transition-all duration-500"
                      style={{ height: `${Math.max(12, s.masteryPercent)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300">
                    {s.date}
                  </span>
                  <span className="text-[10px] text-slate-600 dark:text-slate-400">
                    {s.questionsAnswered} Qs
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Subject Strengths Breakdown */}
      <div className="rounded-2xl p-6 sm:p-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Subject &amp; Domain Proficiency
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluated performance across quiz domains
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Average Scores</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {topicsData.map((topic, i) => (
            <div key={i} className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-800 dark:text-slate-200">{topic.name}</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-bold tabular-nums">{topic.score}%</span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 dark:bg-indigo-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${topic.score}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                {topic.questions} questions assessed
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Badges Grid Section */}
      <BadgesGrid stats={stats} onCelebrateBadge={onCelebrateBadge} />
    </div>
  );
};
