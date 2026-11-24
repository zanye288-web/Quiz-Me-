import React, { useMemo, useState } from 'react';
import {
  Compass,
  Target,
  Flame,
  Sparkles,
  Brain,
  Trophy,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Plus,
  Trash2,
  ShieldCheck,
  BarChart3,
  Calendar,
  Send,
  RotateCcw,
  Layers,
  Award,
} from 'lucide-react';
import type { UserStats, PersonaType } from '../types/quiz';
import { apiFetch } from '../lib/apiClient';
import type { AcademicProfile, DifficultyTier } from '../types/academicProfile';
import type { StudentRetentionState, SmartRecommendationItem, CompetitionMode, TopicMasteryRecord } from '../types/retention';
import type { QuizHistoryRecord } from './HistoryView';
import type { DashboardTab } from './DashboardSidebar';
import {
  getMasteryStageLabel,
  getSpacedRevisionDueTopics,
  generateSmartRecommendations,
  swapMissionWithAlternative,
  claimDailyMissionReward,
  claimWeeklyChallengeReward,
  completeStreakRecovery,
  addLearningGoal,
  toggleLearningGoalCompleted,
  logRetentionEvent,
  computeRetentionAnalyticsSummary,
  getCurrentWeekLocalDates,
  createInitialRetentionState,
  saveRetentionState,
} from '../services/retentionEngine';
import { getLevelProgress, PRESTIGE_RANKS } from '../utils/levelingSystem';
import { loadSavedMistakes } from './MistakeNotebookView';
import { soundFx } from '../utils/audioEngine';
import { motion, useReducedMotion } from 'motion/react';
import { useTheme } from '../context/ThemeContext';
import { MascotAvatar } from './MascotAvatar';
import {
  getStaggerCardProps,
  getViewTransitionProps,
  getInteractiveTileProps,
  getSpringTransition,
  shouldAnimateUI,
} from '../utils/motionPresets';

type HubSubTab = 'overview' | 'mastery' | 'companion' | 'challenges' | 'analytics';

interface CompanionBriefResponse {
  summaryHeadline: string;
  greeting: string;
  attentionTopics: Array<{
    topic: string;
    subject: string;
    whyAttention: string;
    recommendedAction: string;
  }>;
  recommendedNextActivity: {
    title: string;
    actionType: 'quiz' | 'notes' | 'mistakes' | 'revision';
    subject: string;
    topic: string;
    rationale: string;
  };
  examReadinessNote: string;
  honestMemoryScope: string;
  modelUsed: string;
}

interface CompanionChatMessage {
  id: string;
  sender: 'user' | 'companion';
  text: string;
  timestamp: string;
}

interface LearningHomeDashboardProps {
  stats: UserStats;
  persona: PersonaType;
  academicProfile: AcademicProfile | null;
  historyRecords: QuizHistoryRecord[];
  retentionState: StudentRetentionState;
  onUpdateRetentionState: (next: StudentRetentionState) => void;
  onGrantRewards: (xp: number, gems: number, label?: string) => void;
  onNavigateTab: (tab: DashboardTab, topic?: string) => void;
  onLaunchCalibratedQuiz: (params: {
    subject: string;
    topic: string;
    difficulty: DifficultyTier;
    questionCount?: number;
  }) => void;
  onOpenAcademicProfileModal: () => void;
  isGeneratingQuiz?: boolean;
}

export const LearningHomeDashboard: React.FC<LearningHomeDashboardProps> = ({
  stats,
  persona,
  academicProfile,
  historyRecords,
  retentionState,
  onUpdateRetentionState,
  onGrantRewards,
  onNavigateTab,
  onLaunchCalibratedQuiz,
  onOpenAcademicProfileModal,
  isGeneratingQuiz = false,
}) => {
  const { reducedMotion, animationStyle, graphicsMode } = useTheme();
  const osReducedMotion = useReducedMotion();
  const motionOpts = { reducedMotion, animationStyle, graphicsMode, osReducedMotion };
  const canAnimate = shouldAnimateUI(motionOpts);
  const subTabViewProps = getViewTransitionProps(motionOpts);
  const tileInteractiveProps = getInteractiveTileProps(motionOpts);

  const [subTab, setSubTab] = useState<HubSubTab>('overview');
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  // Goal creation form state
  const [goalTitle, setGoalTitle] = useState('');
  const [goalSubject, setGoalSubject] = useState(
    academicProfile?.preferredSubjects?.[0] || 'Mathematics'
  );
  const [goalTargetDate, setGoalTargetDate] = useState('');

  // AI Learning Companion state
  const [companionBrief, setCompanionBrief] = useState<CompanionBriefResponse | null>(null);
  const [companionLoading, setCompanionLoading] = useState(false);
  const [companionError, setCompanionError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<CompanionChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const levelProg = useMemo(
    () => getLevelProgress(stats.xp || 0, retentionState.streak.currentStreak || stats.streak || 0),
    [stats.xp, retentionState.streak.currentStreak, stats.streak]
  );

  const topicRecords = useMemo<TopicMasteryRecord[]>(
    () =>
      (Object.values(retentionState.topicMastery || {}) as TopicMasteryRecord[]).sort((a, b) =>
        b.lastLearnedAt.localeCompare(a.lastLearnedAt)
      ),
    [retentionState.topicMastery]
  );

  const overallMasteryPercent = useMemo(() => {
    if (topicRecords.length === 0) return 0;
    const sum = topicRecords.reduce((acc, r) => acc + r.masteryPercent, 0);
    return Math.round(sum / topicRecords.length);
  }, [topicRecords]);

  const subjectProgressList = useMemo(() => {
    const bySubj: Record<string, { attempts: number; masterySum: number; count: number; mastered: number }> = {};
    for (const r of topicRecords) {
      if (!bySubj[r.subject]) {
        bySubj[r.subject] = { attempts: 0, masterySum: 0, count: 0, mastered: 0 };
      }
      bySubj[r.subject].attempts += r.questionsAttempted;
      bySubj[r.subject].masterySum += r.masteryPercent;
      bySubj[r.subject].count += 1;
      if (r.stage === 'mastered') bySubj[r.subject].mastered += 1;
    }
    return Object.entries(bySubj)
      .map(([subject, data]) => ({
        subject,
        avgMastery: Math.round(data.masterySum / data.count),
        topicsCount: data.count,
        masteredCount: data.mastered,
        attempts: data.attempts,
      }))
      .sort((a, b) => b.avgMastery - a.avgMastery);
  }, [topicRecords]);

  const areasNeedingAttention = useMemo(() => {
    return getSpacedRevisionDueTopics(retentionState)
      .filter((item) => item.record.masteryPercent < 70 || item.isDue)
      .slice(0, 4);
  }, [retentionState]);

  const recommendations: SmartRecommendationItem[] = useMemo(
    () => generateSmartRecommendations(retentionState, academicProfile),
    [retentionState, academicProfile]
  );

  const analyticsSummary = useMemo(
    () => computeRetentionAnalyticsSummary(retentionState),
    [retentionState]
  );

  const weekDates = useMemo(() => getCurrentWeekLocalDates(), []);
  const weeklyDaysActiveThisWeek = useMemo(
    () =>
      weekDates.filter((d) => retentionState.streak.activeLocalDates.includes(d)).length,
    [weekDates, retentionState.streak.activeLocalDates]
  );

  const weeklyXpTotal = useMemo(
    () =>
      weekDates.reduce((acc, d) => acc + (retentionState.weeklyXpByDate[d] || 0), 0),
    [weekDates, retentionState.weeklyXpByDate]
  );

  const showNotice = (msg: string) => {
    setRewardBanner(msg);
    setTimeout(() => {
      setRewardBanner((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  // Build authoritative telemetry snapshot for AI Learning Companion
  const buildCompanionSnapshot = () => {
    const unresolvedMistakes = loadSavedMistakes()
      .filter((m) => m.status !== 'mastered')
      .slice(0, 8)
      .map((m) => ({
        subject: m.subject,
        topic: m.topic,
        misconceptionReason: m.misconceptionReason || m.question.slice(0, 100),
      }));

    const nowMs = Date.now();
    return {
      totalQuizzesCompleted: stats.quizzesCompleted || historyRecords.length,
      overallAccuracyPercent:
        stats.totalQuestions > 0 ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100) : 0,
      currentStreakDays: retentionState.streak.currentStreak,
      weeklyStudyMinutes: analyticsSummary.totalStudyMinutesLast7Days,
      topicMastery: topicRecords.slice(0, 14).map((t) => ({
        subject: t.subject,
        topic: t.topic,
        stage: t.stage,
        masteryPercent: t.masteryPercent,
        questionsAttempted: t.questionsAttempted,
        repeatedMistakesCount: t.repeatedMistakesCount,
        improvementDelta: t.improvementDelta,
        daysUntilRevisionDue: Math.round((new Date(t.nextRevisionDueAt).getTime() - nowMs) / 86400000),
      })),
      unresolvedMistakes,
      activeDailyMissions: retentionState.dailyMissions.map((m) => ({
        title: m.title,
        subject: m.subject,
        topic: m.topic,
        status: m.status,
        whyRecommended: m.whyRecommended,
      })),
      learningGoals: retentionState.learningGoals.map((g) => ({
        title: g.title,
        subject: g.subject,
        targetDate: g.targetDate,
        completed: g.completed,
      })),
      recentQuizTitles: historyRecords.slice(0, 6).map((h) => ({
        quizTitle: h.quizTitle,
        percentage: h.percentage,
        date: h.date,
      })),
    };
  };

  const handleLoadCompanionBrief = async () => {
    setCompanionLoading(true);
    setCompanionError(null);
    try {
      const res = await apiFetch('/api/companion/brief', {
        method: 'POST',
        body: JSON.stringify({
          academicProfile,
          retentionSnapshot: buildCompanionSnapshot(),
          persona,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not reach AI Learning Companion.');
      }
      setCompanionBrief(data);
      const next = logRetentionEvent(retentionState, {
        type: 'companion_engaged',
        feature: 'companion_brief',
      });
      onUpdateRetentionState(next);
    } catch (err: any) {
      setCompanionError(err?.message || 'Unable to generate briefing right now.');
    } finally {
      setCompanionLoading(false);
    }
  };

  const handleSendCompanionChat = async (promptText?: string) => {
    const text = (promptText ?? chatInput).trim();
    if (!text || chatSending) return;

    soundFx.playClick();
    setChatError(null);
    const userMsg: CompanionChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    if (!promptText) setChatInput('');
    setChatSending(true);

    try {
      const res = await apiFetch('/api/companion/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          history: chatMessages.map((m) => ({ sender: m.sender, text: m.text })),
          academicProfile,
          retentionSnapshot: buildCompanionSnapshot(),
          persona,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Companion response unavailable.');
      }
      const replyMsg: CompanionChatMessage = {
        id: `c_${Date.now()}`,
        sender: 'companion',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setChatMessages([...nextHistory, replyMsg]);
      const nextState = logRetentionEvent(retentionState, {
        type: 'companion_engaged',
        feature: 'companion_chat',
      });
      onUpdateRetentionState(nextState);
    } catch (err: any) {
      setChatError(err?.message || 'Failed to contact learning companion.');
    } finally {
      setChatSending(false);
    }
  };

  const handleSwapMission = (missionId: string) => {
    soundFx.playClick();
    const next = swapMissionWithAlternative(retentionState, missionId);
    onUpdateRetentionState(next);
  };

  const handleClaimMission = (missionId: string) => {
    const { updatedState, xpAwarded, gemsAwarded } = claimDailyMissionReward(retentionState, missionId);
    if (xpAwarded > 0) {
      soundFx.playComplete();
      onUpdateRetentionState(updatedState);
      onGrantRewards(xpAwarded, gemsAwarded, 'Daily Mission Claimed');
      showNotice(`Mission reward claimed: +${xpAwarded} XP and +${gemsAwarded} Gems`);
    }
  };

  const handleClaimChallenge = (challengeId: string) => {
    const { updatedState, xpAwarded, gemsAwarded } = claimWeeklyChallengeReward(retentionState, challengeId);
    if (xpAwarded > 0) {
      soundFx.playComplete();
      onUpdateRetentionState(updatedState);
      onGrantRewards(xpAwarded, gemsAwarded, 'Weekly Challenge Claimed');
      showNotice(`Weekly Challenge reward claimed: +${xpAwarded} XP and +${gemsAwarded} Gems`);
    }
  };

  const handleRecoverStreak = () => {
    const { updatedState, recovered } = completeStreakRecovery(retentionState);
    if (recovered) {
      soundFx.playComplete();
      onUpdateRetentionState(updatedState);
      showNotice('Streak continuity gently restored for your missed day.');
    }
  };

  const handleWeeklyGoalDaysChange = (days: number) => {
    soundFx.playSelect();
    onUpdateRetentionState({
      ...retentionState,
      streak: {
        ...retentionState.streak,
        weeklyGoalDays: days,
      },
    });
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    soundFx.playClick();
    const next = addLearningGoal(retentionState, {
      title: goalTitle,
      subject: goalSubject || 'General',
      targetDate: goalTargetDate || undefined,
    });
    onUpdateRetentionState(next);
    setGoalTitle('');
    setGoalTargetDate('');
  };

  const handleToggleGoal = (goalId: string) => {
    soundFx.playSelect();
    const { updatedState, justCompletedGoal } = toggleLearningGoalCompleted(retentionState, goalId);
    onUpdateRetentionState(updatedState);
    if (justCompletedGoal) {
      onGrantRewards(60, 8, `Goal Completed: ${justCompletedGoal.title}`);
      showNotice(`Goal completed: "${justCompletedGoal.title}" (+60 XP)`);
    }
  };

  const handleDeleteGoal = (goalId: string) => {
    onUpdateRetentionState({
      ...retentionState,
      learningGoals: retentionState.learningGoals.filter((g) => g.id !== goalId),
    });
  };

  const handleLaunchAction = (rec: SmartRecommendationItem) => {
    soundFx.playClick();
    if (rec.actionType === 'review_mistakes') {
      onNavigateTab('mistakes');
    } else if (rec.actionType === 'read_notes') {
      onNavigateTab('notes', rec.topic);
    } else if (rec.actionType === 'past_paper') {
      onNavigateTab('past_papers');
    } else {
      onLaunchCalibratedQuiz({
        subject: rec.subject,
        topic: rec.topic,
        difficulty: rec.suggestedDifficulty,
        questionCount: 8,
      });
    }
  };

  const cycleStages = [
    {
      step: '1. Learn',
      tab: 'notes' as DashboardTab,
      desc: 'Calibrated guides',
      tone: 'from-sky-50/90 to-white dark:from-sky-950/50 dark:to-slate-900 border-sky-200/80 dark:border-sky-800/60 hover:border-sky-400 text-sky-700 dark:text-sky-300',
      dot: 'bg-sky-500',
    },
    {
      step: '2. Practise',
      tab: 'studio' as DashboardTab,
      desc: 'Adaptive quizzes',
      tone: 'from-indigo-50/90 to-white dark:from-indigo-950/50 dark:to-slate-900 border-indigo-200/80 dark:border-indigo-800/60 hover:border-indigo-400 text-indigo-700 dark:text-indigo-300',
      dot: 'bg-indigo-500',
    },
    {
      step: '3. Improve',
      tab: 'mistakes' as DashboardTab,
      desc: 'Fix misconceptions',
      tone: 'from-amber-50/90 to-white dark:from-amber-950/50 dark:to-slate-900 border-amber-200/80 dark:border-amber-800/60 hover:border-amber-400 text-amber-700 dark:text-amber-300',
      dot: 'bg-amber-500',
    },
    {
      step: '4. Master',
      tab: 'home' as DashboardTab,
      desc: `${topicRecords.filter((t) => t.stage === 'mastered').length} mastered`,
      onClick: () => setSubTab('mastery'),
      tone: 'from-emerald-50/90 to-white dark:from-emerald-950/50 dark:to-slate-900 border-emerald-200/80 dark:border-emerald-800/60 hover:border-emerald-400 text-emerald-700 dark:text-emerald-300',
      dot: 'bg-emerald-500',
    },
    {
      step: '5. Progress',
      tab: 'home' as DashboardTab,
      desc: `Lv.${levelProg.level} · ${levelProg.rank.title}`,
      onClick: () => setSubTab('analytics'),
      tone: 'from-violet-50/90 to-white dark:from-violet-950/50 dark:to-slate-900 border-violet-200/80 dark:border-violet-800/60 hover:border-violet-400 text-violet-700 dark:text-violet-300',
      dot: 'bg-violet-500',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-14">
      {/* Header & Unified Learning Cycle Strip */}
      <section
        data-card-tint="indigo"
        className="comic-panel rounded-3xl bg-gradient-to-br from-indigo-50/90 via-white to-cyan-50/75 dark:from-indigo-950/60 dark:via-slate-900 dark:to-cyan-950/40 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <MascotAvatar
              mood={retentionState.streak.currentStreak >= 3 ? 'streak' : 'happy'}
              size="sm"
              className="shrink-0"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <Compass className="w-4 h-4 shrink-0 animate-sparkle-twinkle" />
                  <span>Personalized Learning Hub</span>
                </span>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenAcademicProfileModal}
                  className="text-left underline underline-offset-2 decoration-indigo-400 dark:decoration-indigo-600 hover:text-violet-700 dark:hover:text-violet-300 cursor-pointer"
                >
                  {academicProfile?.isConfigured
                    ? `${academicProfile.subLevelLabel} · ${academicProfile.curriculum} (${academicProfile.country})`
                    : 'Configure Academic Level & Curriculum'}
                </button>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Your Study Path, Mastery &amp; Daily Momentum
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isGeneratingQuiz}
              onClick={() =>
                onLaunchCalibratedQuiz({
                  subject: academicProfile?.preferredSubjects?.[0] || subjectProgressList[0]?.subject || 'Mathematics',
                  topic: areasNeedingAttention[0]?.record.topic || 'Core Concepts',
                  difficulty: 'Intermediate',
                  questionCount: 8,
                })
              }
              className="glint-hover arcade-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:brightness-110 disabled:opacity-60 text-white text-xs font-bold border-b-2 border-indigo-900 shadow-md shadow-indigo-500/25 transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 animate-sparkle-twinkle" />
              <span>{isGeneratingQuiz ? 'Preparing Quiz...' : 'Start Smart Practice'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('studio')}
              className="arcade-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white/90 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 text-xs font-bold hover:border-indigo-400 cursor-pointer shadow-xs"
            >
              <span>Custom Quiz Maker</span>
              <ArrowRight className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            </button>
          </div>
        </div>

        {/* Unified Learning Cycle Navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 border-t border-indigo-200/50 dark:border-indigo-900/50">
          {cycleStages.map((stage, idx) => (
            <motion.button
              key={stage.step}
              type="button"
              {...getStaggerCardProps(idx, motionOpts)}
              {...tileInteractiveProps}
              onClick={() => {
                soundFx.playClick();
                if (stage.onClick) stage.onClick();
                else onNavigateTab(stage.tab);
              }}
              className={`text-left p-3 rounded-xl border bg-gradient-to-br transition-colors cursor-pointer shadow-xs group ${stage.tone}`}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span className={`w-2 h-2 rounded-full shrink-0 transition-transform duration-200 group-hover:scale-125 ${stage.dot}`} />
                <span>{stage.step}</span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5 font-medium">{stage.desc}</div>
            </motion.button>
          ))}
        </div>

        {rewardBanner && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2 animate-24fps-pop">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{rewardBanner}</span>
          </div>
        )}
      </section>

      {/* Sub-Navigation */}
      <nav aria-label="Learning Hub Sections" className="flex flex-wrap gap-2 border-b border-indigo-200/50 dark:border-indigo-900/40 pb-2.5">
        {(
          [
            ['overview', 'Overview & Missions', Target],
            ['mastery', '5-Stage Topic Mastery', Layers],
            ['companion', 'AI Learning Companion', Brain],
            ['challenges', 'Weekly Challenges', Trophy],
            ['analytics', 'Retention & Outcomes', BarChart3],
          ] as Array<[HubSubTab, string, React.ComponentType<{ className?: string }>]>
        ).map(([id, label, Icon]) => {
          const isActive = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.playEvent('ui.tab');
                setSubTab(id);
                if (id === 'companion' && !companionBrief && !companionLoading) {
                  void handleLoadCompanionBrief();
                }
              }}
              className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer z-0 ${
                isActive
                  ? 'text-white'
                  : 'bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-indigo-400'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={canAnimate ? 'hub-subtab-pill' : undefined}
                  transition={getSpringTransition(animationStyle)}
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 shadow-md shadow-indigo-500/20 -z-10"
                />
              )}
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB CONTENT WITH SPRING ENTRANCE */}
      <motion.div key={subTab} {...subTabViewProps}>
      {/* TAB 1: OVERVIEW & MISSIONS */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {/* 4-Card KPI Strip (Real Numbers Only) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <motion.div
              {...getStaggerCardProps(0, motionOpts)}
              data-card-tint="indigo"
              className="comic-panel arcade-card rounded-2xl bg-gradient-to-br from-indigo-50/75 via-white to-white dark:from-indigo-950/45 dark:via-slate-900 dark:to-slate-900 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs text-indigo-700 dark:text-indigo-300 font-bold">
                <span>Level &amp; Scholar XP</span>
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center text-sm shadow-xs animate-24fps-float">
                  {levelProg.rank.badgeEmoji}
                </span>
              </div>
              <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                Lv.{levelProg.level} · {stats.xp.toLocaleString()} XP
              </div>
              <div className="w-full h-2.5 rounded-full bg-indigo-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 progress-sheen-bar rounded-full transition-all"
                  style={{ width: `${Math.min(100, Math.max(2, levelProg.progressPercent))}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                {levelProg.rank.title} · {levelProg.xpRemainingToNext} XP to Lv.{levelProg.level + 1}
              </div>
            </motion.div>

            <motion.div
              {...getStaggerCardProps(1, motionOpts)}
              data-card-tint="cyan"
              className="comic-panel arcade-card rounded-2xl bg-gradient-to-br from-cyan-50/75 via-white to-white dark:from-cyan-950/40 dark:via-slate-900 dark:to-slate-900 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs text-cyan-700 dark:text-cyan-300 font-bold">
                <span>Verified Topic Mastery</span>
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center shadow-xs">
                  <Layers className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {overallMasteryPercent}%
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                {topicRecords.length} topics tracked · {topicRecords.filter((t) => t.stage === 'mastered').length} Stage 5 Mastered
              </div>
            </motion.div>

            <motion.div
              {...getStaggerCardProps(2, motionOpts)}
              data-card-tint="amber"
              className="comic-panel arcade-card rounded-2xl bg-gradient-to-br from-amber-50/75 via-white to-white dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-300 font-bold">
                <span>Flexible Consistency Streak</span>
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-xs">
                  <Flame className={`w-4 h-4 ${retentionState.streak.currentStreak > 0 ? 'animate-streak-flame' : ''}`} />
                </span>
              </div>
              <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {retentionState.streak.currentStreak} day{retentionState.streak.currentStreak === 1 ? '' : 's'}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                <span>
                  Week goal: {weeklyDaysActiveThisWeek}/{retentionState.streak.weeklyGoalDays}d
                </span>
                <select
                  aria-label="Weekly Consistency Goal Days"
                  value={retentionState.streak.weeklyGoalDays}
                  onChange={(e) => handleWeeklyGoalDaysChange(Number(e.target.value))}
                  className="bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-800 rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                >
                  {[3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {d}d/wk
                    </option>
                  ))}
                </select>
              </div>
              {retentionState.streak.recoveryOpportunity && !retentionState.streak.recoveryOpportunity.recovered && (
                <button
                  type="button"
                  onClick={handleRecoverStreak}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-semibold hover:bg-amber-100 cursor-pointer"
                >
                  Gentle Streak Recovery Available
                </button>
              )}
            </motion.div>

            <motion.div
              {...getStaggerCardProps(3, motionOpts)}
              data-card-tint="emerald"
              className="comic-panel arcade-card rounded-2xl bg-gradient-to-br from-emerald-50/75 via-white to-white dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900 p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300 font-bold">
                <span>Last 7 Days Summary</span>
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-xs">
                  <Calendar className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                +{weeklyXpTotal} XP
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                {analyticsSummary.totalStudyMinutesLast7Days}m active study ·{' '}
                {analyticsSummary.averageVerifiedAccuracyLast7Days > 0
                  ? `${analyticsSummary.averageVerifiedAccuracyLast7Days}% avg accuracy`
                  : `${stats.quizzesCompleted} total quizzes`}
              </div>
            </motion.div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left 2 Columns: Adaptive Daily Missions + Recommended Next Activities */}
            <div className="lg:col-span-2 space-y-5">
              {/* Adaptive Daily Missions */}
              <div
                data-card-tint="violet"
                className="comic-panel rounded-2xl bg-white/95 dark:bg-slate-900/95 p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Today’s Adaptive Daily Missions
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Calibrated for your academic stage · Refreshes on your local calendar date ({retentionState.missionsDateKey})
                    </p>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-violet-700 dark:text-violet-300">
                    {retentionState.dailyMissions.filter((m) => m.status !== 'active').length}/
                    {retentionState.dailyMissions.length} done
                  </span>
                </div>

                <div className="space-y-3">
                  {retentionState.dailyMissions.map((mission) => {
                    const pct = Math.min(100, Math.round((mission.currentCount / Math.max(1, mission.targetCount)) * 100));
                    return (
                      <div
                        key={mission.id}
                        className="p-4 rounded-xl border border-violet-200/70 dark:border-slate-800 bg-gradient-to-br from-violet-50/50 via-white to-slate-50/70 dark:from-violet-950/25 dark:via-slate-950/60 dark:to-slate-950/40 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {mission.title}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {mission.description}
                            </p>
                            <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                              Why: {mission.whyRecommended}
                            </p>
                          </div>
                          <div className="text-xs font-bold tabular-nums text-amber-600 dark:text-amber-300 shrink-0">
                            +{mission.xpReward} XP · +{mission.gemsReward} Gems
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full progress-sheen-bar rounded-full transition-all ${
                                mission.status === 'claimed'
                                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                                  : mission.status === 'completed'
                                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600'
                                  : 'bg-gradient-to-r from-sky-500 to-indigo-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {mission.currentCount}/{mission.targetCount}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {mission.status === 'active' && (
                            <>
                              <button
                                type="button"
                                disabled={isGeneratingQuiz}
                                onClick={() => {
                                  if (mission.missionType === 'mistake_review') onNavigateTab('mistakes');
                                  else if (mission.missionType === 'vocabulary_notes') onNavigateTab('notes', mission.topic);
                                  else {
                                    onLaunchCalibratedQuiz({
                                      subject: mission.subject,
                                      topic: mission.topic,
                                      difficulty: mission.difficulty,
                                      questionCount: 8,
                                    });
                                  }
                                }}
                                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-110 text-white text-xs font-bold shadow-xs cursor-pointer"
                              >
                                Launch Activity
                              </button>
                              {mission.alternatives.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleSwapMission(mission.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Swap Alternative</span>
                                </button>
                              )}
                            </>
                          )}
                          {mission.status === 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleClaimMission(mission.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white text-xs font-bold cursor-pointer"
                            >
                              Claim +{mission.xpReward} XP
                            </button>
                          )}
                          {mission.status === 'claimed' && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Reward Claimed
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Explainable Smart Recommendations */}
              <div
                data-card-tint="cyan"
                className="comic-panel rounded-2xl bg-white/95 dark:bg-slate-900/95 p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                      Recommended Next Activities
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Each suggestion explains why it fits your mastery history right now
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-4 rounded-xl border border-cyan-200/70 dark:border-slate-800 bg-gradient-to-br from-cyan-50/50 via-white to-slate-50/50 dark:from-cyan-950/20 dark:via-slate-950/50 dark:to-slate-900 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                          {rec.subject} · {rec.suggestedDifficulty} · ~{rec.estimatedMinutes} min
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {rec.title}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {rec.reason}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isGeneratingQuiz}
                        onClick={() => handleLaunchAction(rec)}
                        className="inline-flex items-center justify-between px-3.5 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:brightness-110 text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
                      >
                        <span>Start Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Subject Progress, Areas Needing Attention, Goals, Recent & Badges */}
            <div className="space-y-5">
              {/* Subject Progress */}
              <div
                data-card-tint="emerald"
                className="comic-panel rounded-2xl bg-gradient-to-br from-emerald-50/55 via-white to-white dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Subject Mastery Progress</span>
                </h2>
                {subjectProgressList.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No quizzes recorded yet. Complete your first quiz to see verified subject percentages here.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {subjectProgressList.map((s) => (
                      <div key={s.subject} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800 dark:text-slate-200">{s.subject}</span>
                          <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                            {s.avgMastery}% ({s.masteredCount}/{s.topicsCount} mastered)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-emerald-100/80 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-500 to-teal-500"
                            style={{ width: `${Math.max(4, s.avgMastery)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Areas Requiring Improvement */}
              <div
                data-card-tint="amber"
                className="comic-panel rounded-2xl bg-gradient-to-br from-amber-50/55 via-white to-white dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900 p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  <span>Areas Requiring Attention</span>
                </h2>
                {areasNeedingAttention.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No overdue revision or low-mastery alerts right now.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {areasNeedingAttention.map(({ record, isDue }) => (
                      <div
                        key={record.key}
                        className="p-2.5 rounded-xl border border-amber-200/70 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {record.topic}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {record.subject} · {record.masteryPercent}%
                            {isDue ? ' · Revision due' : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchCalibratedQuiz({
                              subject: record.subject,
                              topic: record.topic,
                              difficulty: 'Easy',
                              questionCount: 6,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[11px] font-bold shrink-0 cursor-pointer shadow-xs"
                        >
                          Practice
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Learning Goals */}
              <div
                data-card-tint="indigo"
                className="comic-panel rounded-2xl bg-gradient-to-br from-indigo-50/55 via-white to-white dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 p-5 space-y-3"
              >
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  <span>Current Learning Goals</span>
                </h2>
                <form onSubmit={handleAddGoal} className="space-y-2">
                  <input
                    type="text"
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                    placeholder="e.g., Master Quadratic Equations before Friday"
                    className="w-full px-3 py-2 rounded-xl border border-indigo-200/80 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                  />
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      value={goalSubject}
                      onChange={(e) => setGoalSubject(e.target.value)}
                      placeholder="Subject"
                      className="min-w-0 flex-1 px-2.5 py-1.5 rounded-xl border border-indigo-200/80 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="date"
                      value={goalTargetDate}
                      onChange={(e) => setGoalTargetDate(e.target.value)}
                      aria-label="Target Date"
                      className="min-w-0 max-w-full px-2 py-1.5 rounded-xl border border-indigo-200/80 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold cursor-pointer shadow-xs shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </form>

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {retentionState.learningGoals.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Set an exam or topic goal so the AI Companion &amp; Daily Missions align with it.
                    </p>
                  ) : (
                    retentionState.learningGoals.map((goal) => (
                      <div
                        key={goal.id}
                        className="flex items-start justify-between gap-2 p-2.5 rounded-xl border border-indigo-200/60 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60"
                      >
                        <label className="flex items-start gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={goal.completed}
                            onChange={() => handleToggleGoal(goal.id)}
                            className="mt-0.5 accent-indigo-600"
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-semibold ${
                                goal.completed
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {goal.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {goal.subject}
                              {goal.targetDate ? ` · Target ${goal.targetDate}` : ''}
                            </div>
                          </div>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(goal.id)}
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                          aria-label="Delete Goal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Recent Studied Topics + Achievements Earned */}
              <div
                data-card-tint="rose"
                className="comic-panel rounded-2xl bg-gradient-to-br from-rose-50/55 via-white to-white dark:from-rose-950/30 dark:via-slate-900 dark:to-slate-900 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Achievements &amp; Recent Activity</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('achievements')}
                    className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Trophy Case ({stats.badges.length})
                  </button>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {stats.badges.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="truncate font-semibold">
                        {stats.badges.length} earned · Latest: {stats.badges[stats.badges.length - 1]}
                      </span>
                    </div>
                  ) : (
                    <span>Complete your first verified quiz to unlock your first scholar medal.</span>
                  )}
                </div>
                {historyRecords.length > 0 && (
                  <div className="pt-2 border-t border-rose-200/50 dark:border-slate-800 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      Recently Completed Quizzes
                    </div>
                    {historyRecords.slice(0, 3).map((rec) => (
                      <div key={rec.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-slate-700 dark:text-slate-300 flex-1 min-w-0">
                          {rec.quizTitle}
                        </span>
                        <span className="tabular-nums font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                          {rec.percentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 5-STAGE TOPIC MASTERY MATRIX */}
      {subTab === 'mastery' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  5-Stage Topic Mastery Matrix
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Stages advance from Not Started → Learning → Developing → Proficient → Mastered. A single Easy quiz cannot grant Mastered status.
                </p>
              </div>
              <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                {topicRecords.length} topics tracked
              </span>
            </div>

            {topicRecords.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Your Topic Mastery map is clean and ready
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Every question you solve updates your per-difficulty accuracy, repeated misconception counter, and SM-2 spaced revision interval.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('studio')}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Take First Quiz
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {topicRecords.map((rec) => {
                  const stageMeta = getMasteryStageLabel(rec.stage);
                  const dueDays = Math.round((new Date(rec.nextRevisionDueAt).getTime() - Date.now()) / 86400000);
                  return (
                    <div
                      key={rec.key}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {rec.subject}
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {rec.topic}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${stageMeta.toneClass}`}>
                          {stageMeta.badgeText}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-indigo-600"
                            style={{ width: `${Math.max(4, rec.masteryPercent)}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                          {rec.masteryPercent}%
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        <div>Attempted: {rec.questionsAttempted}</div>
                        <div>Trend: {rec.improvementDelta >= 0 ? `+${rec.improvementDelta}%` : `${rec.improvementDelta}%`}</div>
                        <div>Confidence: {rec.confidenceScore}%</div>
                        <div>{dueDays <= 0 ? 'Revision due' : `Revise in ${dueDays}d`}</div>
                      </div>

                      {/* Difficulty breakdown */}
                      <div className="flex flex-wrap gap-2 text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                        {(['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert'] as DifficultyTier[]).map((tier) => {
                          const b = rec.performanceByDifficulty[tier];
                          if (!b || b.attempts === 0) return null;
                          return (
                            <span key={tier}>
                              {tier}: {b.correct}/{b.attempts}
                            </span>
                          );
                        })}
                        {rec.repeatedMistakesCount > 0 && (
                          <span className="text-rose-600 dark:text-rose-400">
                            · {rec.repeatedMistakesCount} error{rec.repeatedMistakesCount === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={isGeneratingQuiz}
                          onClick={() =>
                            onLaunchCalibratedQuiz({
                              subject: rec.subject,
                              topic: rec.topic,
                              difficulty: rec.masteryPercent >= 75 ? 'Advanced' : 'Intermediate',
                              questionCount: 8,
                            })
                          }
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Practise {rec.topic} →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Prestige Rank Ladder */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Unlockable Academic Ranks &amp; Progression Perks
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PRESTIGE_RANKS.map((rank) => {
                const unlocked = levelProg.level >= rank.minLevel;
                return (
                  <div
                    key={rank.id}
                    className={`p-3 rounded-xl border ${
                      unlocked
                        ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                      <span>
                        {rank.badgeEmoji} {rank.title}
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-500">Lv.{rank.minLevel}+</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                      {rank.perkDescription}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INTELLIGENT AI LEARNING COMPANION */}
      {subTab === 'companion' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Left 2 Columns: Grounded Study Brief */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Brain className="w-5 h-5 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Personalized Study Brief
                </h2>
              </div>
              <button
                type="button"
                disabled={companionLoading}
                onClick={handleLoadCompanionBrief}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${companionLoading ? 'animate-spin' : ''}`} />
                <span>{companionLoading ? 'Analyzing...' : 'Refresh'}</span>
              </button>
            </div>

            {companionError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs space-y-1">
                <div className="font-semibold">Companion Brief Unavailable</div>
                <p>{companionError}</p>
              </div>
            )}

            {!companionBrief && !companionLoading && !companionError && (
              <button
                type="button"
                onClick={handleLoadCompanionBrief}
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                Generate History-Grounded Study Brief
              </button>
            )}

            {companionBrief && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {companionBrief.summaryHeadline}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {companionBrief.greeting}
                  </p>
                </div>

                {companionBrief.attentionTopics.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Why These Topics Need Attention
                    </div>
                    {companionBrief.attentionTopics.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-1"
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {item.subject} · {item.topic}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {item.whyAttention}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchCalibratedQuiz({
                              subject: item.subject,
                              topic: item.topic,
                              difficulty: 'Intermediate',
                              questionCount: 8,
                            })
                          }
                          className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          {item.recommendedAction} →
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {companionBrief.examReadinessNote && (
                  <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-slate-700 dark:text-slate-200">
                    <span className="font-semibold">Assessment Readiness: </span>
                    {companionBrief.examReadinessNote}
                  </div>
                )}

                <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{companionBrief.honestMemoryScope}</span>
                </div>
              </div>
            )}
          </div>

          {/* Right 3 Columns: Interactive Personal Tutor Chat */}
          <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col justify-between min-h-[340px] sm:min-h-[420px] space-y-4">
            <div className="space-y-3 flex-1 flex flex-col">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Ask Your Learning Companion
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Understands your studied topics, recurring mistakes, mastery scores &amp; upcoming goals without fabricating history
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'What should I revise next and why?',
                  'Explain my recurring mistakes pattern',
                  'Help me prepare for my active learning goal',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={chatSending}
                    onClick={() => void handleSendCompanionChat(prompt)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-400 cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <div className="flex-1 max-h-80 overflow-y-auto space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                {chatMessages.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ask a question about your weak topics, upcoming assessment preparation, or what improved across your recent sessions.
                  </p>
                ) : (
                  chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-xl text-xs whitespace-pre-wrap leading-relaxed ${
                        msg.sender === 'user'
                          ? 'ml-4 sm:ml-8 bg-indigo-600 text-white'
                          : 'mr-4 sm:mr-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div>{msg.text}</div>
                      <div className="text-[10px] opacity-70 mt-1">{msg.timestamp}</div>
                    </div>
                  ))
                )}
                {chatSending && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 italic">
                    Reviewing your verified learning history...
                  </div>
                )}
              </div>

              {chatError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs">
                  {chatError}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendCompanionChat();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about a topic, mistake, or exam plan..."
                className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={chatSending || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: WEEKLY CHALLENGES & OPTIONAL COMPETITIONS */}
      {subTab === 'challenges' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Weekly Challenges ({retentionState.weekKey})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scaled to your academic level and personal rolling baseline — never mandatory or punitive
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Mode:</span>
              {(['private_personal_best', 'opt_in_cohort'] as CompetitionMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    onUpdateRetentionState({ ...retentionState, competitionMode: mode });
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                    retentionState.competitionMode === mode
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {mode === 'private_personal_best' ? 'Private Personal Best' : 'Peer Cohort (Opt-In)'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {retentionState.weeklyChallenges.map((ch) => {
              const pct = Math.min(100, Math.round((ch.currentCount / Math.max(1, ch.targetCount)) * 100));
              return (
                <div
                  key={ch.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                        {ch.subject} · {ch.academicLevelLabel}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{ch.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {ch.description}
                      </p>
                    </div>
                    <div className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                      +{ch.xpReward} XP
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {ch.currentCount}/{ch.targetCount}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    {ch.status === 'completed' ? (
                      <button
                        type="button"
                        onClick={() => handleClaimChallenge(ch.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Claim +{ch.xpReward} XP &amp; +{ch.gemsReward} Gems
                      </button>
                    ) : ch.status === 'claimed' ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Completed &amp; Claimed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (ch.category === 'revision_sprint') onNavigateTab('mistakes');
                          else {
                            onLaunchCalibratedQuiz({
                              subject: ch.subject === 'Any Subject' || ch.subject === 'Multi-Subject'
                                ? academicProfile?.preferredSubjects?.[0] || 'Mathematics'
                                : ch.subject,
                              topic: `${ch.title}`,
                              difficulty: 'Intermediate',
                              questionCount: 8,
                            });
                          }
                        }}
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Work toward challenge →
                      </button>
                    )}

                    {retentionState.competitionMode === 'opt_in_cohort' && (
                      <button
                        type="button"
                        onClick={() => onNavigateTab('leaderboard')}
                        className="text-xs text-slate-500 hover:text-indigo-600 cursor-pointer"
                      >
                        View Scholars Board
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: RETENTION ANALYTICS & OUTCOMES */}
      {subTab === 'analytics' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              ['DAU Today', analyticsSummary.dauToday ? 'Active' : 'Not Yet'],
              ['WAU (7d Days)', `${analyticsSummary.wauDaysCount} / 7`],
              ['MAU (30d Days)', `${analyticsSummary.mauDaysCount} / 30`],
              ['Quiz Completion', `${analyticsSummary.quizCompletionRate}%`],
              ['Mission Rate', `${analyticsSummary.dailyMissionCompletionRate}%`],
              ['Companion Chats', String(analyticsSummary.companionInteractionsCount)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
                <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                  {value}
                </div>
              </div>
            ))}
          </div>

          {/* Effort vs Real Learning Outcomes Separation */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                STUDY EFFORT (INPUT METRICS)
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {analyticsSummary.totalStudyMinutesLast7Days} minutes (Last 7 Days)
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {analyticsSummary.quizStartsCount} quiz starts · {analyticsSummary.quizCompletionsCount} completions ·{' '}
                {analyticsSummary.totalMissionsCompleted} missions completed · {analyticsSummary.learningGoalsCompletedCount} goals achieved
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                VERIFIED MASTERY GAINS (OUTCOME METRICS)
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {analyticsSummary.averageVerifiedAccuracyLast7Days}% 7d Avg Accuracy
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                Avg Topic Improvement Delta: {analyticsSummary.avgMasteryImprovementDelta >= 0 ? `+${analyticsSummary.avgMasteryImprovementDelta}%` : `${analyticsSummary.avgMasteryImprovementDelta}%`} ·{' '}
                {analyticsSummary.topicMasteryImprovementsCount} recorded mastery gains
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums space-y-1">
              <div>
                Retention Checkpoints: Day 1 ({analyticsSummary.day1Retained ? 'Retained' : 'Pending'}) · Day 7 ({analyticsSummary.day7Retained ? 'Retained' : 'Pending'}) · Day 30 ({analyticsSummary.day30Retained ? 'Retained' : 'Pending'})
              </div>
              <div className="text-[11px] text-slate-500">
                First Recorded Activity: {analyticsSummary.firstActiveLocalDate || 'Today'} · Returning Days: {analyticsSummary.returningSessionsCount}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const fresh = saveRetentionState(createInitialRetentionState(academicProfile));
                onUpdateRetentionState(fresh);
                showNotice('Retention telemetry & topic mastery reset to clean initial state.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-600 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Hub Data</span>
            </button>
          </div>
        </div>
      )}
      </motion.div>
    </div>
  );
};
