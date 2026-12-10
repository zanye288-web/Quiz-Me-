import React, { useEffect, useMemo, useState } from 'react';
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
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Check,
  Lock,
} from 'lucide-react';
import type { UserStats, PersonaType } from '../types/quiz';
import { apiFetch, safeReadJsonResponse } from '../lib/apiClient';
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
import { AnimatePresence, motion } from 'motion/react';
import { useTheme } from '../context/ThemeContext';
import { MascotAvatar } from './MascotAvatar';
import { triggerStandardConfetti } from '../utils/confetti';
import { WorkspaceStateCard } from './WorkspaceStateCard';
import { getWorldHeroArtwork } from '../utils/worldArtwork';
import { QuizMeIcon } from './icons/QuizMeIcons';
import { LottieBadge } from './animations/LottieBadge';
import {
  HOME_WIDGET_CATALOG,
  HomeWidgetId,
  HomeWidgetLayoutConfig,
  createDefaultHomeWidgetLayout,
  loadHomeWidgetLayout,
  moveHomeWidget,
  saveHomeWidgetLayout,
  toggleHomeWidgetVisibility,
} from '../utils/dashboardWidgets';
import {
  getStaggerCardProps,
  getViewTransitionProps,
  getSpringTransition,
  useMotionConfig,
} from '../utils/motionPresets';
import {
  AnimatedCounter,
  TypingWaveIndicator,
  playSyncedSound,
} from './animations/MotionPrimitives';
import {
  computeDailyStreakProgress,
  consumeFirstQuizTodayCelebration,
} from '../utils/dailyStreakTracker';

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
  const {
    activeWorldMeta,
    resolvedTheme,
    effectivePalette,
    animationStyle,
  } = useTheme();
  const worldArtwork = getWorldHeroArtwork(activeWorldMeta.id);
  const motionCfg = useMotionConfig();
  const motionOpts = motionCfg;
  const canAnimate = motionCfg.canAnimate;
  const subTabViewProps = getViewTransitionProps(motionCfg);

  const [subTab, setSubTab] = useState<HubSubTab>('overview');
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const [mascotCheerCount, setMascotCheerCount] = useState(0);
  const [isMascotCheering, setIsMascotCheering] = useState(false);
  const [widgetLayout, setWidgetLayout] = useState<HomeWidgetLayoutConfig>(() => loadHomeWidgetLayout());
  const [isCustomizingWidgets, setIsCustomizingWidgets] = useState(false);

  const MASCOT_CHEER_QUOTES = [
    'High five! Every single question makes your recall sharper!',
    'Boom! Your study buddy is hyped — ready to crush a mission?',
    'Champion energy unlocked! Keep that streak burning bright!',
    'Brainpower surge! Pick a quiz or spin up a quick 5-question sprint!',
  ];

  const handleMascotHighFive = () => {
    const nextCount = mascotCheerCount + 1;
    setMascotCheerCount(nextCount);
    setIsMascotCheering(true);
    soundFx.playPop();
    triggerStandardConfetti();
    const quote = MASCOT_CHEER_QUOTES[(nextCount - 1) % MASCOT_CHEER_QUOTES.length];
    showNotice(`${quote} (High-Five #${nextCount})`);
    setTimeout(() => setIsMascotCheering(false), 1800);
  };

  const handleMoveWidget = (id: HomeWidgetId, dir: 'up' | 'down') => {
    soundFx.playSelect();
    setWidgetLayout((prev) => saveHomeWidgetLayout(moveHomeWidget(prev, id, dir)));
  };

  const handleToggleWidget = (id: HomeWidgetId) => {
    soundFx.playSelect();
    setWidgetLayout((prev) => saveHomeWidgetLayout(toggleHomeWidgetVisibility(prev, id)));
  };

  const handleResetWidgets = () => {
    soundFx.playSelect();
    setWidgetLayout(saveHomeWidgetLayout(createDefaultHomeWidgetLayout()));
    showNotice('Dashboard widget order & visibility restored to default.');
  };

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

  const dailyStreakSnapshot = useMemo(
    () =>
      computeDailyStreakProgress({
        retentionState,
        historyRecords,
      }),
    [retentionState, historyRecords]
  );

  const [justIgnitedStreakToday, setJustIgnitedStreakToday] = useState(false);

  useEffect(() => {
    if (!dailyStreakSnapshot.completedToday) return;
    const isFreshFirstQuizToday = consumeFirstQuizTodayCelebration(
      dailyStreakSnapshot.todayKey,
      dailyStreakSnapshot.completedToday
    );
    if (isFreshFirstQuizToday) {
      setJustIgnitedStreakToday(true);
      soundFx.playStreak();
      triggerStandardConfetti();
      setRewardBanner(
        `Daily Learning Streak updated! Day ${dailyStreakSnapshot.currentStreak} locked in after your first quiz today.`
      );
      const timer = window.setTimeout(() => setJustIgnitedStreakToday(false), 6000);
      return () => window.clearTimeout(timer);
    }
  }, [
    dailyStreakSnapshot.completedToday,
    dailyStreakSnapshot.todayKey,
    dailyStreakSnapshot.currentStreak,
  ]);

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
      const data = await safeReadJsonResponse<any>(res);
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
      const data = await safeReadJsonResponse<any>(res);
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

  return (
    <div className="qol-font-dashboard max-w-7xl mx-auto py-1 sm:py-2 space-y-6 sm:space-y-7 pb-12">
      {/* Illustrated Visual World Hero Banner */}
      <section className="qm-hero-banner qm-ambient-glow-border rounded-3xl text-white p-5 sm:p-7 space-y-4">
        <img
          src={worldArtwork.imageSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
          style={{ objectPosition: worldArtwork.objectPosition }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: resolvedTheme === 'dark' ? worldArtwork.scrimDark : worldArtwork.scrimLight,
          }}
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            <motion.button
              type="button"
              onClick={handleMascotHighFive}
              whileHover={canAnimate ? { scale: 1.06, rotate: -2 } : undefined}
              whileTap={canAnimate ? { scale: 0.94, rotate: 4 } : undefined}
              animate={
                isMascotCheering && canAnimate
                  ? { y: [0, -8, 0, -4, 0], rotate: [0, -5, 5, 0] }
                  : canAnimate
                  ? { y: [0, -4, 0] }
                  : undefined
              }
              transition={
                isMascotCheering
                  ? { duration: 0.45 }
                  : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
              }
              title="Tap your companion for a High-Five cheer!"
              aria-label="Tap your study mascot for a high-five cheer"
              className="relative group p-2.5 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 shadow-md shrink-0 cursor-pointer transition-colors flex flex-col items-center gap-1"
            >
              {isMascotCheering && (
                <span className="pointer-events-none absolute -top-3 -right-3 z-20" aria-hidden="true">
                  <LottieBadge name="confetti" size={44} loop={false} />
                </span>
              )}
              <MascotAvatar
                mood={isMascotCheering ? 'celebrate' : retentionState.streak.currentStreak >= 3 ? 'streak' : 'happy'}
                size="md"
              />
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200 whitespace-nowrap tabular-nums">
                <QuizMeIcon name="highFive" className="w-3 h-3 shrink-0" />
                <span>{mascotCheerCount > 0 ? `×${mascotCheerCount}` : 'Cheer'}</span>
              </span>
            </motion.button>
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-white/90">
                <span className="qm-lottie-medallion w-8 h-8 bg-white/15 border border-white/25 backdrop-blur-md shrink-0">
                  <LottieBadge
                    name={retentionState.streak.currentStreak >= 3 ? 'fire' : 'sparkles'}
                    size={28}
                    ariaLabel={activeWorldMeta.name}
                  />
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <Compass className="w-4 h-4 shrink-0" />
                  <span>{activeWorldMeta.name}</span>
                </span>
                <span aria-hidden="true" className="text-white/40">·</span>
                <button
                  type="button"
                  onClick={onOpenAcademicProfileModal}
                  className="text-left underline underline-offset-2 decoration-amber-300/70 hover:text-amber-200 cursor-pointer"
                >
                  {academicProfile?.isConfigured
                    ? `${academicProfile.subLevelLabel} · ${academicProfile.curriculum}`
                    : 'Set Academic Level & Curriculum'}
                </button>
              </div>
              <h1 className="qm-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
                Your Study Path, Mastery &amp; Daily Momentum
              </h1>
              <p className="text-xs sm:text-sm text-white/85 max-w-2xl leading-relaxed tabular-nums">
                Lv.{levelProg.level} {levelProg.rank.title} · {overallMasteryPercent}% overall mastery · {retentionState.streak.currentStreak}-day active streak
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <motion.button
              type="button"
              disabled={isGeneratingQuiz}
              whileHover={canAnimate ? { scale: 1.03, y: -1 } : undefined}
              whileTap={canAnimate ? { scale: 0.96 } : undefined}
              onClick={() =>
                onLaunchCalibratedQuiz({
                  subject: academicProfile?.preferredSubjects?.[0] || subjectProgressList[0]?.subject || 'Mathematics',
                  topic: areasNeedingAttention[0]?.record.topic || 'Core Concepts',
                  difficulty: 'Intermediate',
                  questionCount: 8,
                })
              }
              className="qm-tactile-btn qm-cta-shimmer h-10 px-4 text-xs sm:text-sm cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <LottieBadge
                name={isGeneratingQuiz ? 'rocket' : 'sparkles'}
                size={18}
                ariaLabel={isGeneratingQuiz ? 'Preparing quiz' : 'Smart practice'}
              />
              <span>{isGeneratingQuiz ? 'Preparing Quiz...' : 'Start Smart Practice'}</span>
            </motion.button>
            <motion.button
              type="button"
              whileHover={canAnimate ? { scale: 1.03, y: -1 } : undefined}
              whileTap={canAnimate ? { scale: 0.96 } : undefined}
              onClick={() => onNavigateTab('studio')}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-white/30 bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap transition-colors"
            >
              <span>Custom Quiz Maker</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </motion.button>
          </div>
        </div>

        <AnimatePresence>
          {rewardBanner && (
            <motion.div
              initial={canAnimate ? { opacity: 0, y: 10, scale: 0.97 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={getSpringTransition(animationStyle)}
              className="relative z-10 px-4 py-2.5 rounded-lg bg-emerald-950/80 border border-emerald-400/50 text-emerald-100 text-xs font-semibold flex items-center gap-2 backdrop-blur-md"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
              <span>{rewardBanner}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Editorial Underline Sub-Navigation + Unobtrusive Customize Action */}
      <nav
        aria-label="Learning Hub Sections"
        className="flex flex-wrap items-center justify-between gap-2.5 border-b"
        style={{ borderColor: 'var(--qm-border)' }}
      >
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none -mb-px">
          {(
            [
              ['overview', 'Overview & Missions', Target],
              ['mastery', '5-Stage Topic Mastery', Layers],
              ['companion', 'AI Companion', Brain],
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
                  playSyncedSound('ui.tab', { soundSyncEnabled: motionCfg.soundSyncEnabled });
                  setSubTab(id);
                  if (id === 'companion' && !companionBrief && !companionLoading) {
                    void handleLoadCompanionBrief();
                  }
                }}
                className="relative inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap hover:opacity-90"
                style={{
                  color: isActive ? 'var(--qm-primary-text)' : 'var(--qm-text-secondary)',
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                {isActive && (
                  <motion.span
                    layoutId={canAnimate ? 'hub-subtab-underline' : undefined}
                    transition={getSpringTransition(animationStyle)}
                    className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-t-sm"
                    style={{ backgroundColor: effectivePalette.primary }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {subTab === 'overview' && (
          <div className="flex items-center gap-2 ml-auto pb-2">
            {widgetLayout.hidden.length > 0 && (
              <button
                type="button"
                onClick={handleResetWidgets}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors hover:brightness-95"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text-secondary)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore ({widgetLayout.hidden.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setIsCustomizingWidgets((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap hover:brightness-95"
              style={
                isCustomizingWidgets
                  ? {
                      backgroundColor: 'var(--qm-button)',
                      borderColor: 'var(--qm-button)',
                      color: 'var(--qm-button-ink)',
                    }
                  : {
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text-secondary)',
                    }
              }
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isCustomizingWidgets ? 'Done' : 'Customize'}</span>
            </button>
          </div>
        )}
      </nav>

      {/* TAB CONTENT WITH SPRING ENTRANCE */}
      <AnimatePresence mode="wait">
      <motion.div key={subTab} {...subTabViewProps}>
      {/* TAB 1: OVERVIEW & MISSIONS */}
      {subTab === 'overview' && (
        <div className="space-y-6">

          {isCustomizingWidgets && (
            <div
              className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-4"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-primary)',
                color: 'var(--qm-text)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--qm-text)' }}>
                    Personalize Learning Hub Sections
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                    Reorder or toggle sections to highlight what matters most for your study routine. Saved automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetWidgets}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer hover:brightness-95"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default Order</span>
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {widgetLayout.order.map((wId, idx) => {
                  const meta = HOME_WIDGET_CATALOG.find((w) => w.id === wId);
                  if (!meta) return null;
                  const isHidden = widgetLayout.hidden.includes(wId);
                  return (
                    <div
                      key={wId}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 transition-opacity ${
                        isHidden ? 'opacity-65' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: isHidden ? 'var(--qm-border)' : 'var(--qm-primary)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ color: 'var(--qm-text)' }}>
                          {idx + 1}. {meta.label}
                        </div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--qm-text-muted)' }}>
                          {meta.description}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveWidget(wId, 'up')}
                          aria-label={`Move ${meta.label} up`}
                          className="p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer hover:brightness-95"
                          style={{
                            backgroundColor: 'var(--qm-card)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === widgetLayout.order.length - 1}
                          onClick={() => handleMoveWidget(wId, 'down')}
                          aria-label={`Move ${meta.label} down`}
                          className="p-1.5 rounded-lg border disabled:opacity-40 cursor-pointer hover:brightness-95"
                          style={{
                            backgroundColor: 'var(--qm-card)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleWidget(wId)}
                          aria-label={`${isHidden ? 'Show' : 'Hide'} ${meta.label}`}
                          className={`p-1.5 rounded-lg border cursor-pointer ${
                            isHidden
                              ? ''
                              : 'border-emerald-400/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                          style={
                            isHidden
                              ? {
                                  backgroundColor: 'var(--qm-card)',
                                  borderColor: 'var(--qm-border)',
                                  color: 'var(--qm-text-secondary)',
                                }
                              : undefined
                          }
                        >
                          {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {widgetLayout.order
            .filter((widgetId) => !widgetLayout.hidden.includes(widgetId))
            .map((widgetId) => {
              if (widgetId === 'kpi_strip') {
                return (
                  <div key={widgetId} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                    <motion.div
                      {...getStaggerCardProps(0, motionOpts)}
                      className="qm-flagship-card comic-panel rounded-2xl border overflow-hidden min-w-0"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="h-[3.5px] w-full bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-500" />
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>
                          <span>Level &amp; Scholar XP</span>
                          <span className="qm-lottie-medallion w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-600 dark:text-indigo-300 shrink-0">
                            <LottieBadge name="gem" size={30} ariaLabel="Scholar XP" />
                          </span>
                        </div>
                        <div className="text-xl sm:text-2xl font-extrabold tabular-nums">
                          Lv.{levelProg.level} · <AnimatedCounter value={stats.xp} /> XP
                        </div>
                        <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--qm-surface)' }}>
                          <motion.div
                            className="progress-sheen-bar h-full rounded-full"
                            initial={canAnimate ? { width: '0%' } : false}
                            animate={{ width: `${Math.min(100, Math.max(2, levelProg.progressPercent))}%` }}
                            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                            style={{
                              backgroundColor: 'var(--qm-primary)',
                            }}
                          />
                        </div>
                        <div className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                          {levelProg.rank.title} · {levelProg.xpToNextLevel} XP to Lv.{levelProg.level + 1}
                        </div>
                      </div>
                    </motion.div>

                    <motion.div
                      {...getStaggerCardProps(1, motionOpts)}
                      className="qm-flagship-card comic-panel rounded-2xl border overflow-hidden min-w-0"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="h-[3.5px] w-full bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500" />
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>
                          <span>Verified Topic Mastery</span>
                          <span className="qm-lottie-medallion w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/25 text-sky-600 dark:text-sky-300 shrink-0">
                            <LottieBadge name="brain" size={30} ariaLabel="Topic Mastery" />
                          </span>
                        </div>
                        <div className="text-xl sm:text-2xl font-extrabold tabular-nums">
                          <AnimatedCounter value={overallMasteryPercent} suffix="%" />
                        </div>
                        <div className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                          {topicRecords.length} topics tracked · {topicRecords.filter((t) => t.stage === 'mastered').length} Mastered
                        </div>
                      </div>
                    </motion.div>

                    <motion.div
                      {...getStaggerCardProps(2, motionOpts)}
                      className="qm-flagship-card comic-panel rounded-2xl border overflow-hidden min-w-0"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="h-[3.5px] w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500" />
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>
                          <span>Consistency Streak</span>
                          <span className="qm-lottie-medallion w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/25 text-amber-600 dark:text-amber-300 shrink-0">
                            {retentionState.streak.currentStreak > 0 ? (
                              <LottieBadge name="fire" size={30} ariaLabel="Consistency Streak" />
                            ) : (
                              <Flame className="w-5 h-5" />
                            )}
                          </span>
                        </div>
                        <div className="text-xl sm:text-2xl font-extrabold tabular-nums">
                          <AnimatedCounter value={retentionState.streak.currentStreak} /> day{retentionState.streak.currentStreak === 1 ? '' : 's'}
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-medium tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                          <span>
                            Week goal: {weeklyDaysActiveThisWeek}/{retentionState.streak.weeklyGoalDays}d
                          </span>
                          <select
                            aria-label="Weekly Consistency Goal Days"
                            value={retentionState.streak.weeklyGoalDays}
                            onChange={(e) => handleWeeklyGoalDaysChange(Number(e.target.value))}
                            className="rounded px-1.5 py-0.5 text-[11px] font-bold border"
                            style={{
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }}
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
                            className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-semibold hover:brightness-95 cursor-pointer"
                          >
                            Gentle Streak Recovery Available
                          </button>
                        )}
                      </div>
                    </motion.div>

                    <motion.div
                      {...getStaggerCardProps(3, motionOpts)}
                      className="qm-flagship-card comic-panel rounded-2xl border overflow-hidden min-w-0"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="h-[3.5px] w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-500" />
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>
                          <span>Last 7 Days Summary</span>
                          <span className="qm-lottie-medallion w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-300 shrink-0">
                            <LottieBadge
                              name={analyticsSummary.averageVerifiedAccuracyLast7Days >= 80 ? 'trophy' : 'target'}
                              size={30}
                              ariaLabel="Weekly summary"
                            />
                          </span>
                        </div>
                        <div className="text-xl sm:text-2xl font-extrabold tabular-nums">
                          +<AnimatedCounter value={weeklyXpTotal} /> XP
                        </div>
                        <div className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                          {analyticsSummary.totalStudyMinutesLast7Days}m active study ·{' '}
                          {analyticsSummary.averageVerifiedAccuracyLast7Days > 0
                            ? `${analyticsSummary.averageVerifiedAccuracyLast7Days}% avg accuracy`
                            : `${stats.quizzesCompleted} total quizzes`}
                        </div>
                      </div>
                    </motion.div>
                  </div>
                );
              }

              if (widgetId === 'daily_learning_streak') {
                const ringRadius = 38;
                const ringCircumference = 2 * Math.PI * ringRadius;
                const todayProgress = dailyStreakSnapshot.completedToday ? 100 : 0;
                const ringOffset =
                  ringCircumference - (todayProgress / 100) * ringCircumference;

                return (
                  <motion.section
                    key={widgetId}
                    {...getStaggerCardProps(1, motionOpts)}
                    aria-label="Daily Learning Streak Progress Tracker"
                    className="qm-flagship-card comic-panel rounded-2xl border p-4 sm:p-6 space-y-5 min-w-0"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: justIgnitedStreakToday
                        ? 'var(--qm-primary)'
                        : 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                        {/* Dynamic SVG Daily Completion Ring */}
                        <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                          <svg
                            className="w-full h-full -rotate-90"
                            viewBox="0 0 92 92"
                            aria-hidden="true"
                          >
                            <circle
                              cx="46"
                              cy="46"
                              r={ringRadius}
                              fill="transparent"
                              strokeWidth="8"
                              style={{ stroke: 'var(--qm-surface)' }}
                            />
                            <motion.circle
                              cx="46"
                              cy="46"
                              r={ringRadius}
                              fill="transparent"
                              strokeWidth="8"
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              initial={canAnimate ? { strokeDashoffset: ringCircumference } : false}
                              animate={{ strokeDashoffset: ringOffset }}
                              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                              style={{
                                stroke: dailyStreakSnapshot.completedToday
                                  ? '#10b981'
                                  : '#f59e0b',
                              }}
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <LottieBadge
                              name={dailyStreakSnapshot.completedToday ? 'fire' : 'target'}
                              size={32}
                              ariaLabel={dailyStreakSnapshot.completedToday ? 'Streak completed today' : 'First quiz goal today'}
                            />
                            <span
                              className="text-[11px] font-extrabold tabular-nums leading-none mt-0.5"
                              style={{ color: 'var(--qm-text)' }}
                            >
                              {dailyStreakSnapshot.completedToday ? '1/1' : '0/1'}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h2 className="text-base sm:text-lg font-extrabold tracking-tight" style={{ color: 'var(--qm-text)' }}>
                              Daily Learning Streak
                            </h2>
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                                dailyStreakSnapshot.completedToday
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {dailyStreakSnapshot.completedToday ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {justIgnitedStreakToday ? 'Streak Updated Today!' : 'Completed Today'}
                                  </span>
                                </>
                              ) : (
                                <span>First Quiz Pending Today</span>
                              )}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
                            <span className="text-2xl font-black" style={{ color: 'var(--qm-text)' }}>
                              {dailyStreakSnapshot.currentStreak} Day
                              {dailyStreakSnapshot.currentStreak === 1 ? '' : 's'}
                            </span>
                            <span className="text-xs font-medium" style={{ color: 'var(--qm-text-muted)' }}>
                              Best: {dailyStreakSnapshot.bestStreak}d ·{' '}
                              {dailyStreakSnapshot.todayQuizzesCount} quiz
                              {dailyStreakSnapshot.todayQuizzesCount === 1 ? '' : 'zes'} today
                            </span>
                          </div>

                          <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                            {dailyStreakSnapshot.completedToday
                              ? `Awesome consistency! Your Day ${dailyStreakSnapshot.currentStreak} streak is locked in for today.`
                              : dailyStreakSnapshot.currentStreak > 0
                              ? `Complete your first quiz today to extend your streak to Day ${dailyStreakSnapshot.currentStreak + 1}.`
                              : 'Complete your first quiz of the day to start your Daily Learning Streak!'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {!dailyStreakSnapshot.completedToday ? (
                          <button
                            type="button"
                            disabled={isGeneratingQuiz}
                            onClick={() =>
                              onLaunchCalibratedQuiz({
                                subject:
                                  academicProfile?.preferredSubjects?.[0] ||
                                  subjectProgressList[0]?.subject ||
                                  'Mathematics',
                                topic:
                                  areasNeedingAttention[0]?.record.topic || 'Daily Streak Warmup',
                                difficulty: 'Easy',
                                questionCount: 5,
                              })
                            }
                            className="qm-tactile-btn h-10 px-4 text-xs cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            <Flame className="w-4 h-4" />
                            <span>{isGeneratingQuiz ? 'Preparing...' : 'Complete 1st Quiz Today'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigateTab('studio')}
                            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap hover:brightness-95 transition-colors"
                            style={{
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                            <span>Keep Practicing</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 7-Day Visual Calendar Streak Track (Flattened Hairline Section) */}
                    <div
                      className="pt-4 border-t space-y-3"
                      style={{
                        borderColor: 'var(--qm-border)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold" style={{ color: 'var(--qm-text)' }}>
                          This Week’s Daily Progress
                        </span>
                        <span className="font-semibold tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                          {dailyStreakSnapshot.weeklyDaysCompleted} / {dailyStreakSnapshot.weeklyGoalDays} goal days ({dailyStreakSnapshot.weeklyProgressPercent}%)
                        </span>
                      </div>

                      <div className="relative pt-1">
                        <div
                          aria-hidden="true"
                          className="hidden sm:block absolute top-6 left-6 right-6 h-0.5"
                          style={{ backgroundColor: 'var(--qm-border)' }}
                        />
                        <div className="grid grid-cols-7 gap-1 sm:gap-2.5 relative">
                          {dailyStreakSnapshot.weekDays.map((day, dIdx) => (
                            <motion.div
                              key={day.dateKey}
                              {...getStaggerCardProps(dIdx, motionOpts, 0.04)}
                              whileHover={canAnimate ? { y: -3, scale: 1.03 } : undefined}
                              whileTap={canAnimate ? { scale: 0.97 } : undefined}
                              className={`flex flex-col items-center gap-1 sm:gap-1.5 p-1 sm:p-2 rounded-xl border transition-all min-w-0 ${
                                day.isToday && !day.isCompleted
                                  ? 'ring-2 ring-amber-400/70'
                                  : ''
                              }`}
                              style={
                                day.isCompleted
                                  ? {
                                      backgroundColor:
                                        'color-mix(in srgb, #10b981 12%, var(--qm-surface))',
                                      borderColor: 'rgba(16, 185, 129, 0.5)',
                                    }
                                  : day.isToday
                                  ? {
                                      backgroundColor:
                                        'color-mix(in srgb, #f59e0b 12%, var(--qm-surface))',
                                      borderColor: 'rgba(245, 158, 11, 0.6)',
                                    }
                                  : {
                                      backgroundColor: 'var(--qm-surface)',
                                      borderColor: 'var(--qm-border)',
                                    }
                              }
                            >
                              <span
                                className="text-[10px] sm:text-[11px] font-bold"
                                style={{
                                  color: day.isToday
                                    ? 'var(--qm-primary-text)'
                                    : 'var(--qm-text-muted)',
                                }}
                              >
                                {day.dayShort}
                              </span>
                              <div
                                className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center text-xs font-bold border ${
                                  day.isCompleted
                                    ? 'bg-emerald-600 text-white border-emerald-500'
                                    : day.isToday
                                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400'
                                    : day.isFuture
                                    ? 'border-dashed opacity-55'
                                    : 'opacity-70'
                                }`}
                                style={
                                  !day.isCompleted && !day.isToday
                                    ? {
                                        backgroundColor: 'var(--qm-card)',
                                        borderColor: 'var(--qm-border)',
                                        color: 'var(--qm-text-muted)',
                                      }
                                    : undefined
                                }
                                title={`${day.dayShort} ${day.dayNumber}: ${
                                  day.isCompleted
                                    ? 'Quiz Completed'
                                    : day.isToday
                                    ? 'Waiting for first quiz today'
                                    : day.isFuture
                                    ? 'Upcoming'
                                    : 'Missed'
                                }`}
                              >
                                {day.isCompleted ? (
                                  <Check className="w-4 h-4" />
                                ) : day.isToday ? (
                                  <Flame className="w-4 h-4" />
                                ) : (
                                  <span className="tabular-nums text-[11px]">{day.dayNumber}</span>
                                )}
                              </div>
                              <span
                                className="text-[10px] font-semibold truncate max-w-full"
                                style={{
                                  color: day.isCompleted
                                    ? '#059669'
                                    : day.isToday
                                    ? '#d97706'
                                    : 'var(--qm-text-muted)',
                                }}
                              >
                                {day.isCompleted
                                  ? 'Done'
                                  : day.isToday
                                  ? 'Today'
                                  : day.isFuture
                                  ? 'Soon'
                                  : 'Rest'}
                              </span>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Milestone Progress Bar */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>
                          Next Streak Milestone: {dailyStreakSnapshot.nextMilestoneDays}-Day Flame
                        </span>
                        <span className="font-bold" style={{ color: 'var(--qm-primary-text)' }}>
                          {dailyStreakSnapshot.currentStreak} / {dailyStreakSnapshot.nextMilestoneDays} days (
                          {dailyStreakSnapshot.daysRemainingToMilestone}d to go)
                        </span>
                      </div>
                      <div
                        className="w-full h-2.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--qm-surface)' }}
                      >
                        <motion.div
                          className="progress-sheen-bar h-full rounded-full"
                          initial={canAnimate ? { width: '0%' } : false}
                          animate={{
                            width: `${Math.max(
                              dailyStreakSnapshot.currentStreak > 0 ? 6 : 0,
                              dailyStreakSnapshot.milestoneProgressPercent
                            )}%`,
                          }}
                          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                          style={{
                            backgroundColor: dailyStreakSnapshot.completedToday
                              ? '#10b981'
                              : 'var(--qm-primary)',
                          }}
                        />
                      </div>
                    </div>
                  </motion.section>
                );
              }

              if (widgetId === 'learning_path_preview') {
                const masteredTopicsCount = topicRecords.filter((t) => t.stage === 'mastered').length;
                const completedQuizzesCount = stats.quizzesCompleted || historyRecords.length;
                const stages = [
                  {
                    id: 'discover',
                    title: 'Foundations',
                    metric: academicProfile?.isConfigured ? academicProfile.subLevelLabel : 'Ready',
                    done: true,
                    active: completedQuizzesCount === 0,
                  },
                  {
                    id: 'practice',
                    title: 'Active Recall',
                    metric: `${completedQuizzesCount} quiz${completedQuizzesCount === 1 ? '' : 'zes'}`,
                    done: completedQuizzesCount >= 1,
                    active: completedQuizzesCount >= 1 && topicRecords.length < 3,
                  },
                  {
                    id: 'branching',
                    title: 'Skill Branching',
                    metric: `${topicRecords.length} topics`,
                    done: topicRecords.length >= 3,
                    active: topicRecords.length >= 3 && masteredTopicsCount === 0,
                  },
                  {
                    id: 'mastery',
                    title: 'Topic Mastery',
                    metric: `${masteredTopicsCount} mastered`,
                    done: masteredTopicsCount >= 1,
                    active: masteredTopicsCount >= 1 && levelProg.level < 5,
                  },
                  {
                    id: 'peak',
                    title: 'Scholar Peak',
                    metric: `Lv.${levelProg.level}`,
                    done: levelProg.level >= 5,
                    active: levelProg.level >= 5,
                  },
                ];

                return (
                  <section
                    key={widgetId}
                    className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-5"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold" style={{ color: 'var(--qm-text)' }}>
                          Connected Learning Path Preview
                        </h2>
                        <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                          Follow your milestone trajectory from Core Foundations through Verified Topic Mastery
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setSubTab('mastery');
                          }}
                          className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer hover:brightness-95"
                          style={{
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }}
                        >
                          5-Stage Matrix
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onNavigateTab('dependency_graph');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer hover:brightness-110"
                          style={{
                            backgroundColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }}
                        >
                          <span>Full Skill Tree</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Connected Illustrated Node Track */}
                    <div className="relative pt-1">
                      <div
                        className="hidden sm:block absolute top-6 left-8 right-8 h-1 rounded-full"
                        style={{ backgroundColor: 'var(--qm-border)' }}
                        aria-hidden="true"
                      />
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5 relative">
                        {stages.map((st, idx) => (
                          <motion.div
                            key={st.id}
                            {...getStaggerCardProps(idx, motionOpts, 0.08)}
                            whileHover={canAnimate ? { y: -3, scale: 1.02 } : undefined}
                            className={`p-3.5 rounded-xl border text-left sm:text-center flex sm:flex-col items-center gap-2.5 sm:gap-1.5 transition-colors ${
                              st.done
                                ? 'border-emerald-400/60 bg-emerald-500/10'
                                : st.active
                                ? ''
                                : ''
                            }`}
                            style={
                              st.done
                                ? undefined
                                : st.active
                                ? {
                                    backgroundColor: 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-surface))',
                                    borderColor: 'var(--qm-primary)',
                                  }
                                : {
                                    backgroundColor: 'var(--qm-surface)',
                                    borderColor: 'var(--qm-border)',
                                  }
                            }
                          >
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 border-2 ${
                                st.done
                                  ? 'bg-emerald-600 border-emerald-200 dark:border-emerald-900 text-white'
                                  : st.active
                                  ? 'text-white border-white/30'
                                  : ''
                              }`}
                              style={
                                st.done
                                  ? undefined
                                  : st.active
                                  ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                                  : {
                                      backgroundColor: 'var(--qm-card)',
                                      borderColor: 'var(--qm-border)',
                                      color: 'var(--qm-text-secondary)',
                                    }
                              }
                            >
                              {st.done ? (
                                <Check className="w-4 h-4" />
                              ) : st.active ? (
                                <span className="tabular-nums">{idx + 1}</span>
                              ) : (
                                <Lock className="w-3.5 h-3.5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate" style={{ color: 'var(--qm-text)' }}>
                                {st.title}
                              </div>
                              <div className="text-[11px] font-medium tabular-nums truncate" style={{ color: 'var(--qm-text-muted)' }}>
                                {st.metric}
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  </section>
                );
              }

              if (widgetId === 'daily_missions') {
                return (
                  <div
                    key={widgetId}
                    className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-5"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold" style={{ color: 'var(--qm-text)' }}>
                          Today’s Adaptive Daily Missions
                        </h2>
                        <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                          Calibrated for your academic stage · Refreshes on your local calendar date ({retentionState.missionsDateKey})
                        </p>
                      </div>
                      <span className="text-xs font-semibold tabular-nums shrink-0" style={{ color: 'var(--qm-primary-text)' }}>
                        {retentionState.dailyMissions.filter((m) => m.status !== 'active').length}/
                        {retentionState.dailyMissions.length} done
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {retentionState.dailyMissions.map((mission, mIdx) => {
                        const pct = Math.min(100, Math.round((mission.currentCount / Math.max(1, mission.targetCount)) * 100));
                        return (
                          <motion.div
                            key={mission.id}
                            {...getStaggerCardProps(mIdx, motionOpts, 0.06)}
                            whileHover={canAnimate ? { y: -3 } : undefined}
                            className="p-4 rounded-xl border flex flex-col justify-between gap-3.5 transition-colors"
                            style={{
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                            }}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-sm font-bold leading-snug" style={{ color: 'var(--qm-text)' }}>
                                  {mission.title}
                                </div>
                                <div className="text-[11px] font-semibold tabular-nums text-amber-600 dark:text-amber-300 shrink-0">
                                  +{mission.xpReward} XP
                                </div>
                              </div>
                              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                                {mission.description}
                              </p>
                              <p className="text-[11px] font-medium" style={{ color: 'var(--qm-primary-text)' }}>
                                Why: {mission.whyRecommended}
                              </p>
                            </div>

                            <div className="space-y-2.5">
                              <div className="flex items-center gap-3">
                                <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--qm-card)' }}>
                                  <motion.div
                                    className={`progress-sheen-bar h-full rounded-full ${
                                      mission.status === 'claimed'
                                        ? 'bg-emerald-600'
                                        : mission.status === 'completed'
                                        ? 'bg-indigo-600'
                                        : 'bg-sky-600'
                                    }`}
                                    initial={canAnimate ? { width: '0%' } : false}
                                    animate={{ width: `${pct}%` }}
                                    transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                                  />
                                </div>
                                <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                                  {mission.currentCount}/{mission.targetCount}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {mission.status === 'active' && (
                                  <>
                                    <motion.button
                                      type="button"
                                      disabled={isGeneratingQuiz}
                                      whileHover={canAnimate ? { scale: 1.03 } : undefined}
                                      whileTap={canAnimate ? { scale: 0.95 } : undefined}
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
                                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer hover:brightness-110"
                                      style={{
                                        backgroundColor: 'var(--qm-button)',
                                        color: 'var(--qm-button-ink)',
                                      }}
                                    >
                                      Launch
                                    </motion.button>
                                    {mission.alternatives.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => handleSwapMission(mission.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer hover:brightness-95"
                                        style={{
                                          backgroundColor: 'var(--qm-card)',
                                          borderColor: 'var(--qm-border)',
                                          color: 'var(--qm-text-secondary)',
                                        }}
                                      >
                                        <RefreshCw className="w-3 h-3" />
                                        <span>Swap</span>
                                      </button>
                                    )}
                                  </>
                                )}
                                {mission.status === 'completed' && (
                                  <motion.button
                                    type="button"
                                    whileHover={canAnimate ? { scale: 1.04 } : undefined}
                                    whileTap={canAnimate ? { scale: 0.95 } : undefined}
                                    onClick={() => handleClaimMission(mission.id)}
                                    className="qm-cta-shimmer px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    Claim +{mission.xpReward} XP
                                  </motion.button>
                                )}
                                {mission.status === 'claimed' && (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Reward Claimed
                                  </span>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              if (widgetId === 'smart_recommendations') {
                return (
                  <div
                    key={widgetId}
                    className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-5"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold" style={{ color: 'var(--qm-text)' }}>
                          Recommended Next Activities
                        </h2>
                        <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                          Each suggestion explains why it fits your mastery history right now
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {recommendations.map((rec, rIdx) => (
                        <motion.div
                          key={rec.id}
                          {...getStaggerCardProps(rIdx, motionOpts, 0.08)}
                          whileHover={canAnimate ? { y: -3 } : undefined}
                          className="p-4 rounded-xl border flex flex-col justify-between gap-3.5 transition-colors"
                          style={{
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                          }}
                        >
                          <div className="space-y-1">
                            <div className="text-[11px] font-semibold" style={{ color: 'var(--qm-primary-text)' }}>
                              {rec.subject} · {rec.suggestedDifficulty} · ~{rec.estimatedMinutes} min
                            </div>
                            <div className="text-sm font-bold" style={{ color: 'var(--qm-text)' }}>
                              {rec.title}
                            </div>
                            <p className="text-xs leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
                              {rec.reason}
                            </p>
                          </div>
                          <motion.button
                            type="button"
                            disabled={isGeneratingQuiz}
                            whileHover={canAnimate ? { scale: 1.02 } : undefined}
                            whileTap={canAnimate ? { scale: 0.96 } : undefined}
                            onClick={() => handleLaunchAction(rec)}
                            className="qm-cta-shimmer inline-flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold transition-all hover:brightness-110 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--qm-button)',
                              color: 'var(--qm-button-ink)',
                            }}
                          >
                            <span>Start Now</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </motion.button>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                );
              }

              if (widgetId === 'sidebar_panels') {
                return (
                  <div key={widgetId} className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Subject Progress */}
                    <div
                      className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-3.5"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <h2 className="text-sm font-bold" style={{ color: 'var(--qm-text)' }}>
                        Subject Mastery Progress
                      </h2>
                      {subjectProgressList.length === 0 ? (
                        <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                          No quizzes recorded yet. Complete your first quiz to see verified subject percentages here.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {subjectProgressList.map((s) => (
                            <div key={s.subject} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold" style={{ color: 'var(--qm-text)' }}>{s.subject}</span>
                                <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                                  {s.avgMastery}% ({s.masteredCount}/{s.topicsCount} mastered)
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--qm-surface)' }}>
                                <motion.div
                                  className="progress-sheen-bar h-full bg-emerald-600 rounded-full"
                                  initial={canAnimate ? { width: '0%' } : false}
                                  animate={{ width: `${Math.max(4, s.avgMastery)}%` }}
                                  transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Areas Requiring Improvement */}
                    <div
                      className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-3.5"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--qm-text)' }}>
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Areas Requiring Attention</span>
                      </h2>
                      {areasNeedingAttention.length === 0 ? (
                        <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                          No overdue revision or low-mastery alerts right now.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {areasNeedingAttention.map(({ record, isDue }) => (
                            <div
                              key={record.key}
                              className="p-3 rounded-xl border flex items-center justify-between gap-2"
                              style={{
                                backgroundColor: 'var(--qm-surface)',
                                borderColor: 'var(--qm-border)',
                              }}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate" style={{ color: 'var(--qm-text)' }}>
                                  {record.topic}
                                </div>
                                <div className="text-[11px] tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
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
                                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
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
                      className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-3.5"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <h2 className="text-sm font-bold" style={{ color: 'var(--qm-text)' }}>
                        Current Learning Goals
                      </h2>
                      <form onSubmit={handleAddGoal} className="space-y-2.5">
                        <input
                          type="text"
                          value={goalTitle}
                          onChange={(e) => setGoalTitle(e.target.value)}
                          placeholder="e.g., Master Quadratic Equations before Friday"
                          className="w-full px-3 py-2 rounded-xl border text-xs"
                          style={{
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }}
                        />
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                          <input
                            type="text"
                            value={goalSubject}
                            onChange={(e) => setGoalSubject(e.target.value)}
                            placeholder="Subject"
                            className="min-w-0 flex-1 px-2.5 py-1.5 rounded-xl border text-xs"
                            style={{
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }}
                          />
                          <input
                            type="date"
                            value={goalTargetDate}
                            onChange={(e) => setGoalTargetDate(e.target.value)}
                            aria-label="Target Date"
                            className="min-w-0 max-w-full px-2 py-1.5 rounded-xl border text-xs"
                            style={{
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }}
                          />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 hover:brightness-110"
                            style={{
                              backgroundColor: 'var(--qm-button)',
                              color: 'var(--qm-button-ink)',
                            }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2 max-h-56 overflow-y-auto">
                        {retentionState.learningGoals.length === 0 ? (
                          <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                            Set an exam or topic goal so the AI Companion &amp; Daily Missions align with it.
                          </p>
                        ) : (
                          retentionState.learningGoals.map((goal) => (
                            <div
                              key={goal.id}
                              className="flex items-start justify-between gap-2 p-2.5 rounded-xl border"
                              style={{
                                backgroundColor: 'var(--qm-surface)',
                                borderColor: 'var(--qm-border)',
                              }}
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
                                    className={`text-xs font-semibold ${goal.completed ? 'line-through opacity-60' : ''}`}
                                    style={{ color: 'var(--qm-text)' }}
                                  >
                                    {goal.title}
                                  </div>
                                  <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
                                    {goal.subject}
                                    {goal.targetDate ? ` · Target ${goal.targetDate}` : ''}
                                  </div>
                                </div>
                              </label>
                              <button
                                type="button"
                                onClick={() => handleDeleteGoal(goal.id)}
                                className="hover:text-rose-600 p-1 cursor-pointer"
                                style={{ color: 'var(--qm-text-muted)' }}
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
                      className="comic-panel rounded-2xl border p-5 sm:p-6 space-y-3.5"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold" style={{ color: 'var(--qm-text)' }}>
                          Achievements &amp; Recent Activity
                        </h2>
                        <button
                          type="button"
                          onClick={() => onNavigateTab('achievements')}
                          className="text-xs font-semibold hover:underline cursor-pointer"
                          style={{ color: 'var(--qm-primary-text)' }}
                        >
                          Trophy Case ({stats.badges.length})
                        </button>
                      </div>
                      <div className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                        {stats.badges.length > 0 ? (
                          <div className="flex items-center gap-2">
                            <Award className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="truncate font-semibold">
                              {stats.badges.length} earned · Latest: {stats.badges[stats.badges.length - 1]}
                            </span>
                          </div>
                        ) : (
                          <span>Complete your first verified quiz to unlock your first scholar medal.</span>
                        )}
                      </div>
                      {historyRecords.length > 0 && (
                        <div className="pt-2.5 border-t space-y-1.5" style={{ borderColor: 'var(--qm-border)' }}>
                          <div className="text-[11px] font-semibold" style={{ color: 'var(--qm-text-muted)' }}>
                            Recently Completed Quizzes
                          </div>
                          {historyRecords.slice(0, 3).map((rec) => (
                            <div key={rec.id} className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate flex-1 min-w-0" style={{ color: 'var(--qm-text-secondary)' }}>
                                {rec.quizTitle}
                              </span>
                              <span className="tabular-nums font-semibold shrink-0" style={{ color: 'var(--qm-primary-text)' }}>
                                {rec.percentage}%
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              return null;
            })}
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
              <WorkspaceStateCard
                variant="empty"
                title="Your Topic Mastery Map Is Ready"
                description="Every question you solve updates your per-difficulty accuracy, repeated misconception counter, and SM-2 spaced revision interval."
                actionLabel="Take First Quiz"
                onAction={() => onNavigateTab('studio')}
                secondaryActionLabel="Browse Quiz Decks"
                onSecondaryAction={() => onNavigateTab('curricula')}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {topicRecords.map((rec, tIdx) => {
                  const stageMeta = getMasteryStageLabel(rec.stage);
                  const dueDays = Math.round((new Date(rec.nextRevisionDueAt).getTime() - Date.now()) / 86400000);
                  return (
                    <motion.div
                      key={rec.key}
                      {...getStaggerCardProps(tIdx, motionOpts, 0.04)}
                      whileHover={canAnimate ? { y: -2 } : undefined}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 transition-colors"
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
                          <motion.div
                            className="progress-sheen-bar h-full bg-indigo-600"
                            initial={canAnimate ? { width: '0%' } : false}
                            animate={{ width: `${Math.max(4, rec.masteryPercent)}%` }}
                            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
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
                    </motion.div>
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
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <QuizMeIcon name={rank.badgeEmoji} className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span className="truncate">{rank.title}</span>
                      </span>
                      <span className="tabular-nums text-[11px] text-slate-500 shrink-0">Lv.{rank.minLevel}+</span>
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

            {companionLoading && !companionBrief && (
              <WorkspaceStateCard
                variant="loading"
                compact
                title="Analyzing Verified Study History"
                description="Synthesizing your recent scores, topic mastery trends, and active goals."
              />
            )}

            {companionError && (
              <WorkspaceStateCard
                variant="error"
                compact
                title="Companion Brief Unavailable"
                description={companionError}
                actionLabel="Retry Brief"
                onAction={handleLoadCompanionBrief}
              />
            )}

            {!companionBrief && !companionLoading && !companionError && (
              <WorkspaceStateCard
                variant="empty"
                compact
                title="Ready to Build Your Study Brief"
                description="Generate a grounded study summary built strictly from your verified quiz history and active goals."
                actionLabel="Generate Study Brief"
                onAction={handleLoadCompanionBrief}
              />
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
                  <AnimatePresence initial={false}>
                    {chatMessages.map((msg) => (
                      <motion.div
                        key={msg.id}
                        initial={canAnimate ? { opacity: 0, y: 10, scale: 0.97 } : false}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={canAnimate ? { opacity: 0, scale: 0.97 } : undefined}
                        transition={getSpringTransition('snappy', 0, motionCfg.intensity)}
                        className={`p-3 rounded-xl text-xs whitespace-pre-wrap leading-relaxed ${
                          msg.sender === 'user'
                            ? 'ml-4 sm:ml-8 bg-indigo-600 text-white'
                            : 'mr-4 sm:mr-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div>{msg.text}</div>
                        <div className="text-[10px] opacity-70 mt-1">{msg.timestamp}</div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
                {chatSending && (
                  <TypingWaveIndicator label="Reviewing your verified learning history..." />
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
            {retentionState.weeklyChallenges.map((ch, cIdx) => {
              const pct = Math.min(100, Math.round((ch.currentCount / Math.max(1, ch.targetCount)) * 100));
              return (
                <motion.div
                  key={ch.id}
                  {...getStaggerCardProps(cIdx, motionOpts, 0.06)}
                  whileHover={canAnimate ? { y: -3 } : undefined}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 transition-colors"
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
                      <motion.div
                        className="progress-sheen-bar h-full bg-indigo-600"
                        initial={canAnimate ? { width: '0%' } : false}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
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
                </motion.div>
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
            ].map(([label, value], aIdx) => (
              <motion.div
                key={label}
                {...getStaggerCardProps(aIdx, motionOpts, 0.05)}
                whileHover={canAnimate ? { y: -2 } : undefined}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors"
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
                <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                  {value}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Effort vs Real Learning Outcomes Separation */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                STUDY EFFORT (INPUT METRICS)
              </div>
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                <AnimatedCounter value={analyticsSummary.totalStudyMinutesLast7Days} /> minutes (Last 7 Days)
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
                <AnimatedCounter value={analyticsSummary.averageVerifiedAccuracyLast7Days} suffix="%" /> 7d Avg Accuracy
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
      </AnimatePresence>
    </div>
  );
};
