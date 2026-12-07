import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Lock,
  Flame,
  Award,
  Compass,
  ShieldCheck,
  Palette,
  Crown,
  BookOpen,
  RefreshCw,
  Swords,
  Calendar,
  GitCompare,
  Zap,
} from 'lucide-react';
import {
  MASTERY_PROGRESS_PATH_NODES,
  MasteryLearningProfile,
  loadMasteryProfile,
  saveMasteryProfile,
  loadDailyChallengeState,
  generateLiveDailyChallengeQuiz,
  DailyChallengeState,
  loadTopicBossProgressMap,
  generateLiveTopicBossChallengeQuiz,
  TopicBossProgress,
  getDetectedConfusionPatterns,
  generateLiveConceptComparisonDrillQuiz,
  ConfusedConceptPair,
  getOverdueSpacedRepetitionItems,
} from '../utils/adaptiveLearningEngine';
import { QuizResponse, PersonaType } from '../types/quiz';
import { useTheme, UI_THEME_CATALOG } from '../context/ThemeContext';
import { soundFx } from '../utils/audio';
import { QuizMeIcon } from './icons/QuizMeIcons';

interface MasteryProgressPathProps {
  streakDays?: number;
  persona?: PersonaType;
  onLaunchInterleavedQuiz?: () => void;
  onLaunchCustomQuiz?: (quiz: QuizResponse) => void;
  onOpenMyNotes?: () => void;
  compact?: boolean;
}

export const MasteryProgressPath: React.FC<MasteryProgressPathProps> = ({
  streakDays,
  persona = 'Student',
  onLaunchInterleavedQuiz,
  onLaunchCustomQuiz,
  onOpenMyNotes,
  compact = false,
}) => {
  const [profile, setProfile] = useState<MasteryLearningProfile>(() => loadMasteryProfile());
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallengeState>(() =>
    loadDailyChallengeState()
  );
  const [bossMap, setBossMap] = useState<Record<string, TopicBossProgress>>(() =>
    loadTopicBossProgressMap()
  );
  const [confusionPairs, setConfusionPairs] = useState<ConfusedConceptPair[]>(() =>
    getDetectedConfusionPatterns()
  );
  const [overdueCount, setOverdueCount] = useState<number>(
    () => getOverdueSpacedRepetitionItems().length
  );
  const [equipToast, setEquipToast] = useState<string | null>(null);
  const [loadingActionKey, setLoadingActionKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { setUiTheme } = useTheme();

  useEffect(() => {
    const handleUpdate = () => {
      setProfile(loadMasteryProfile());
      setDailyChallenge(loadDailyChallengeState());
      setBossMap(loadTopicBossProgressMap());
      setConfusionPairs(getDetectedConfusionPatterns());
      setOverdueCount(getOverdueSpacedRepetitionItems().length);
    };
    window.addEventListener('mastery-profile-updated', handleUpdate);
    window.addEventListener('daily-challenge-updated', handleUpdate);
    window.addEventListener('boss-progress-updated', handleUpdate);
    window.addEventListener('mistake-patterns-updated', handleUpdate);
    window.addEventListener('spaced-repetition-updated', handleUpdate);
    return () => {
      window.removeEventListener('mastery-profile-updated', handleUpdate);
      window.removeEventListener('daily-challenge-updated', handleUpdate);
      window.removeEventListener('boss-progress-updated', handleUpdate);
      window.removeEventListener('mistake-patterns-updated', handleUpdate);
      window.removeEventListener('spaced-repetition-updated', handleUpdate);
    };
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isDailyChallengeCompletedToday = dailyChallenge.lastCompletedDate === todayStr;

  const handleStartDailyChallenge = async () => {
    soundFx.playSelect();
    setActionError(null);
    if (onLaunchCustomQuiz) {
      setLoadingActionKey('daily');
      try {
        const quiz = await generateLiveDailyChallengeQuiz(persona as PersonaType);
        onLaunchCustomQuiz(quiz);
      } catch (err: any) {
        soundFx.playIncorrect();
        setActionError(err?.message || 'Could not generate Daily Challenge right now. Please try again.');
      } finally {
        setLoadingActionKey(null);
      }
    } else if (onLaunchInterleavedQuiz) {
      onLaunchInterleavedQuiz();
    }
  };

  const handleStartBossChallenge = async (topic: string) => {
    soundFx.playSelect();
    setActionError(null);
    if (onLaunchCustomQuiz) {
      setLoadingActionKey(`boss:${topic}`);
      try {
        const quiz = await generateLiveTopicBossChallengeQuiz(topic, persona as PersonaType);
        onLaunchCustomQuiz(quiz);
      } catch (err: any) {
        soundFx.playIncorrect();
        setActionError(err?.message || `Could not generate Boss Challenge for "${topic}". Please try again.`);
      } finally {
        setLoadingActionKey(null);
      }
    } else if (onLaunchInterleavedQuiz) {
      onLaunchInterleavedQuiz();
    }
  };

  const handleStartComparisonDrill = async (pair: ConfusedConceptPair) => {
    soundFx.playSelect();
    setActionError(null);
    if (onLaunchCustomQuiz) {
      setLoadingActionKey(`drill:${pair.id}`);
      try {
        const quiz = await generateLiveConceptComparisonDrillQuiz(pair, persona as PersonaType);
        onLaunchCustomQuiz(quiz);
      } catch (err: any) {
        soundFx.playIncorrect();
        setActionError(err?.message || 'Could not generate Concept Comparison Drill right now. Please try again.');
      } finally {
        setLoadingActionKey(null);
      }
    } else if (onLaunchInterleavedQuiz) {
      onLaunchInterleavedQuiz();
    }
  };

  // Sync streak days if higher in stats
  const effectiveProfile: MasteryLearningProfile = {
    ...profile,
    consistentPracticeStreakDays: Math.max(
      profile.consistentPracticeStreakDays,
      streakDays || 0
    ),
  };

  const handleEquipCosmetic = (
    type: 'title' | 'avatar' | 'theme',
    preview: string,
    name: string
  ) => {
    soundFx.playBadgeUnlock();
    const updated: MasteryLearningProfile = {
      ...effectiveProfile,
      equippedTitle: type === 'title' ? preview : effectiveProfile.equippedTitle,
      equippedAvatarId: type === 'avatar' ? preview : effectiveProfile.equippedAvatarId,
      equippedThemeBadge: type === 'theme' ? name : effectiveProfile.equippedThemeBadge,
    };
    if (type === 'theme' && UI_THEME_CATALOG.length > 0) {
      const goldPreset = UI_THEME_CATALOG.find((p) => p.id === 'sunset_manga' || p.id === 'paper_ink') || UI_THEME_CATALOG[0];
      if (goldPreset) {
        setUiTheme(goldPreset.id);
      }
    }
    setProfile(updated);
    saveMasteryProfile(updated);
    setEquipToast(`Equipped ${type.toUpperCase()}: ${preview}`);
    setTimeout(() => setEquipToast(null), 2800);
  };

  const unlockedCount = MASTERY_PROGRESS_PATH_NODES.filter(
    (n) => n.getProgress(effectiveProfile).unlocked
  ).length;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 space-y-6 shadow-xs transition-colors">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5">
          <div className="flex items-center flex-wrap gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Mastery Path &amp; Cosmetics
            </span>
            <span aria-hidden="true">·</span>
            <span>Earned via accuracy &amp; consistency</span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Learning Progress Map &amp; Unlockable Cosmetics
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            Advance along the path by fixing past mistakes, maintaining daily practice streaks, mastering topics at 75%+ accuracy, and saving reflective takeaways.
          </p>
        </div>

        {/* Equipped Loadout Card */}
        <div className="flex items-center gap-3.5 px-4 py-3 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 shrink-0">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shadow-2xs shrink-0">
            <QuizMeIcon name={effectiveProfile.equippedAvatarId || 'owl'} className="w-6 h-6" />
          </div>
          <div className="space-y-0.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Active Mastery Loadout
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
              {effectiveProfile.equippedTitle || 'Mistake Alchemist'}
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2 tabular-nums">
              <span>Theme: {effectiveProfile.equippedThemeBadge}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {unlockedCount}/{MASTERY_PROGRESS_PATH_NODES.length} Nodes
              </span>
            </div>
          </div>
        </div>
      </div>

      {equipToast && (
        <div className="p-3 rounded-2xl bg-emerald-600 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md animate-in fade-in duration-200">
          <Sparkles className="w-4 h-4 text-amber-300" />
          <span>{equipToast}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-bold text-center">
          {actionError}
        </div>
      )}

      {/* Key Learning Pillar Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/60 dark:bg-amber-950/20 text-center space-y-0.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            Consistent Streak
          </div>
          <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white flex items-center justify-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-500 fill-amber-500" />
            <span>{effectiveProfile.consistentPracticeStreakDays} Days</span>
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Goal: 5 Days in a Row</div>
        </div>

        <div className="p-3.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/60 dark:bg-emerald-950/20 text-center space-y-0.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Past Mistakes Fixed
          </div>
          <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {effectiveProfile.fixedMistakesCount} Fixed
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Via Follow-Up &amp; Review</div>
        </div>

        <div className="p-3.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/50 bg-indigo-50/60 dark:bg-indigo-950/20 text-center space-y-0.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
            Topics Mastered
          </div>
          <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {effectiveProfile.masteredTopics.length} Topics
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Untimed 75%+ Accuracy</div>
        </div>

        <div className="p-3.5 rounded-xl border border-purple-200/80 dark:border-purple-800/50 bg-purple-50/60 dark:bg-purple-950/20 text-center space-y-0.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-300">
            Reflections Saved
          </div>
          <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {effectiveProfile.takeawaysSavedCount + effectiveProfile.ownWordsReflectionsCount} Notes
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Takeaways &amp; Own Words</div>
        </div>
      </div>

      {/* Connected Visual Step Track Trail */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/50 p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Progression Trail
          </span>
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
            {unlockedCount} of {MASTERY_PROGRESS_PATH_NODES.length} Milestones Unlocked
          </span>
        </div>
        <div className="relative flex items-center justify-between gap-1 overflow-x-auto pb-1">
          {MASTERY_PROGRESS_PATH_NODES.map((node, index) => {
            const prog = node.getProgress(effectiveProfile);
            const isLast = index === MASTERY_PROGRESS_PATH_NODES.length - 1;
            return (
              <React.Fragment key={node.id}>
                <div className="flex flex-col items-center gap-1 min-w-[74px] shrink-0">
                  <div
                    className={`w-9 h-9 rounded-full border-2 flex items-center justify-center text-sm transition-colors ${
                      prog.unlocked
                        ? 'bg-emerald-600 border-emerald-200 dark:border-emerald-900 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                    title={`${node.title}: ${prog.current}/${prog.target}`}
                  >
                    {prog.unlocked ? <CheckCircle2 className="w-4 h-4" /> : <span>{node.iconEmoji}</span>}
                  </div>
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 text-center truncate max-w-[72px] tabular-nums">
                    Step {node.stepNumber}
                  </span>
                </div>
                {!isLast && (
                  <div
                    className={`h-1 flex-1 min-w-[16px] rounded-full ${
                      prog.unlocked
                        ? 'bg-emerald-500 dark:bg-emerald-600'
                        : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Connected Progress Path Nodes */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {MASTERY_PROGRESS_PATH_NODES.map((node) => {
          const prog = node.getProgress(effectiveProfile);
          const pct = Math.min(100, Math.round((prog.current / Math.max(1, prog.target)) * 100));
          const isEquipped =
            effectiveProfile.equippedTitle === node.cosmeticReward.preview ||
            effectiveProfile.equippedAvatarId === node.cosmeticReward.preview ||
            effectiveProfile.equippedThemeBadge === node.cosmeticReward.name;

          return (
            <div
              key={node.id}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                prog.unlocked
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-gradient-to-br from-emerald-50/60 via-white to-slate-50 dark:from-emerald-950/25 dark:via-slate-900 dark:to-slate-900'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-10 h-10 rounded-lg border flex items-center justify-center text-lg font-bold shrink-0 ${
                        prog.unlocked
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {node.iconEmoji}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-medium">
                        <span className="font-mono font-semibold uppercase text-slate-500 dark:text-slate-400 tabular-nums">
                          Step {node.stepNumber}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        {prog.unlocked ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Unlocked
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Lock className="w-3 h-3" /> In Progress
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                        {node.title}
                      </h4>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {node.requirementText}
                </p>

                {/* Progress Bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">
                      Mastery Progress: {prog.current} / {prog.target}
                    </span>
                    <span className="text-indigo-600 dark:text-indigo-400">{pct}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        prog.unlocked
                          ? 'bg-emerald-500'
                          : 'bg-indigo-600'
                      }`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Cosmetic Reward Box */}
              <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">
                    Cosmetic {node.cosmeticReward.type}
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate block">
                    {node.cosmeticReward.preview}
                  </span>
                </div>

                {prog.unlocked ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleEquipCosmetic(
                        node.cosmeticReward.type,
                        node.cosmeticReward.preview,
                        node.cosmeticReward.name
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      isEquipped
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-indigo-600 hover:bg-indigo-500 border-indigo-600 text-white'
                    }`}
                  >
                    {isEquipped ? '✓ Equipped' : 'Equip Reward'}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[11px] font-medium shrink-0">
                    Locked
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. DAILY CHALLENGE */}
      <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 p-4 sm:p-5 bg-gradient-to-r from-amber-50/50 via-white to-indigo-50/60 dark:from-amber-950/20 dark:via-slate-900 dark:to-indigo-950/30 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center flex-wrap gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 text-[11px]">
                <Calendar className="w-3.5 h-3.5" />
                <span>Daily 5-Question Challenge</span>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1 text-orange-700 dark:text-orange-300 font-semibold tabular-nums">
                <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                <span>{dailyChallenge.dailyStreak}-Day Challenge Streak</span>
              </span>
              {isDailyChallengeCompletedToday && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                    ✓ Completed Today ({dailyChallenge.todayScore ?? 5}/{dailyChallenge.todayTotal ?? 5})
                  </span>
                </>
              )}
            </div>
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Today’s Personalized 5-Question Weakest Topic &amp; Overdue Review Set
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Automatically pulls <strong className="font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">{overdueCount} overdue Spaced Repetition review items</strong> plus questions from your lowest-accuracy topics.
            </p>
          </div>

          <button
            type="button"
            disabled={loadingActionKey !== null}
            onClick={handleStartDailyChallenge}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold text-xs transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 whitespace-nowrap"
          >
            {loadingActionKey === 'daily' ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
            <span>
              {loadingActionKey === 'daily'
                ? 'Generating Daily Challenge...'
                : isDailyChallengeCompletedToday
                ? 'Replay 5-Q Challenge'
                : 'Start 5-Q Daily Challenge'}
            </span>
          </button>
        </div>
      </div>

      {/* 3. BOSS LEVELS */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 bg-slate-50/70 dark:bg-slate-800/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <div className="flex items-center flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400 text-[11px]">
                <Swords className="w-3.5 h-3.5" />
                <span>Topic Boss Levels</span>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                Reach 4/4 solid questions in a topic to unlock its Mixed Boss Challenge
              </span>
            </div>
            <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
              Curriculum Topic Boss Map
            </h4>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(Object.values(bossMap) as TopicBossProgress[]).map((tb, idx) => {
            const isMastered = tb.status === 'Mastered';
            const isSolid = tb.status === 'Solid';
            const pct = Math.min(100, Math.round((tb.solidQuestionsCount / Math.max(1, tb.targetSolidQuestions)) * 100));

            return (
              <div
                key={tb.topic}
                className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                  isMastered
                    ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                    : isSolid
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="font-mono uppercase text-slate-500 dark:text-slate-400 tabular-nums">
                      Area {idx + 1}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                        isMastered
                          ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                          : isSolid
                          ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isMastered ? 'Mastered' : isSolid ? 'Boss Ready' : 'Developing'}
                    </span>
                  </div>
                  <h5 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug">
                    {tb.topic}
                  </h5>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>Solid Questions: {tb.solidQuestionsCount}/{tb.targetSolidQuestions}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isMastered ? 'bg-emerald-500' : isSolid ? 'bg-amber-500' : 'bg-indigo-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                  {isSolid || isMastered ? (
                    <button
                      type="button"
                      disabled={loadingActionKey !== null}
                      onClick={() => handleStartBossChallenge(tb.topic)}
                      className={`w-full py-2 px-3 rounded-lg text-[11px] font-semibold disabled:opacity-60 transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        isMastered
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-rose-600 hover:bg-rose-500 text-white'
                      }`}
                    >
                      {loadingActionKey === `boss:${tb.topic}` ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Swords className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {loadingActionKey === `boss:${tb.topic}`
                          ? 'Generating Boss...'
                          : isMastered
                          ? 'Replay Boss Challenge'
                          : 'Start Boss Challenge'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingActionKey !== null}
                      onClick={() => handleStartBossChallenge(tb.topic)}
                      className="w-full py-2 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 disabled:opacity-60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold cursor-pointer tabular-nums"
                    >
                      {loadingActionKey === `boss:${tb.topic}`
                        ? 'Generating Practice...'
                        : `Practice (${tb.solidQuestionsCount}/${tb.targetSolidQuestions})`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. MISTAKE PATTERN DETECTION */}
      {confusionPairs.length > 0 && (
        <div className="rounded-xl border border-purple-200 dark:border-purple-800/60 p-4 sm:p-5 bg-purple-50/40 dark:bg-purple-950/20 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-purple-200/70 dark:border-purple-800/50 pb-2.5">
            <div>
              <div className="flex items-center flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-400 text-[11px]">
                  <GitCompare className="w-3.5 h-3.5" />
                  <span>Mistake Pattern Detector</span>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="text-slate-600 dark:text-slate-300">
                  Tracks frequently chosen wrong answers for side-by-side drills
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
                Detected Concept Confusions &amp; Comparison Drills
              </h4>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {confusionPairs.slice(0, 4).map((pair) => (
              <div
                key={pair.id}
                className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800/70 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                      {pair.topic}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10px] font-semibold tabular-nums">
                      Confused {pair.confusionCount}x
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 text-xs pt-0.5">
                    <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
                      <span className="text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300 block">
                        Target Concept
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {pair.conceptA}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                      <span className="text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300 block">
                        Frequently Chosen Distractor
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {pair.conceptB}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loadingActionKey !== null}
                  onClick={() => handleStartComparisonDrill(pair)}
                  className="w-full py-2 px-3 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {loadingActionKey === `drill:${pair.id}` ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <GitCompare className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {loadingActionKey === `drill:${pair.id}`
                      ? 'Generating Comparison Drill...'
                      : 'Start 3-Q Comparison Drill'}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Action Bar */}
      {!compact && (onLaunchInterleavedQuiz || onOpenMyNotes) && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            <strong className="font-semibold text-slate-700 dark:text-slate-200">Note:</strong> Speed Round timers are optional and never penalize or inflate your topic mastery levels.
          </div>
          <div className="flex items-center gap-2.5">
            {onOpenMyNotes && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenMyNotes();
                }}
                className="min-h-[38px] px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
                <span>View My Notes &amp; Takeaways</span>
              </button>
            )}
            {onLaunchInterleavedQuiz && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  onLaunchInterleavedQuiz();
                }}
                className="min-h-[38px] px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Play Interleaved Multi-Topic Mix</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
