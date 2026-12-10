import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Flame,
  Gift,
  Crown,
  CheckCircle2,
  Lock,
  Sparkles,
  Coins,
  TrendingUp,
  Calendar,
  ShieldCheck,
} from 'lucide-react';
import { UserStats } from '../types/quiz';
import {
  getLevelProgress,
  PRESTIGE_RANKS,
  LEVEL_MILESTONE_REWARDS,
  DAILY_CHECKIN_REWARDS,
  getDailyRetentionCheckIn,
  claimDailyRetentionCheckIn,
  getClaimedLevelMilestones,
  markLevelMilestoneClaimed,
  getCumulativeXpForLevel,
  getXpRequiredForLevelStep,
} from '../utils/levelingSystem';
import { getDailyEffortVerificationStatus } from '../utils/xpIntegrity';
import { addMascotCoinsGlobal } from './MascotAvatar';
import { soundFx } from '../utils/audio';
import { QuizMeIcon } from './icons/QuizMeIcons';
import { useMotionConfig, getSpringTransition } from '../utils/motionPresets';
import {
  AnimatedCounter,
  AnimatedProgressBar,
  MotionButton,
  MotionInteractiveCard,
  MotionModalShell,
  playSyncedSound,
} from './animations/MotionPrimitives';

interface LevelRoadmapModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: UserStats;
  onUpdateStats: (delta: Partial<UserStats>) => void;
}

export const LevelRoadmapModal: React.FC<LevelRoadmapModalProps> = ({
  isOpen,
  onClose,
  stats,
  onUpdateStats,
}) => {
  const [checkInState, setCheckInState] = useState(() => getDailyRetentionCheckIn());
  const [claimedMilestones, setClaimedMilestones] = useState<number[]>(() =>
    getClaimedLevelMilestones()
  );
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'roadmap' | 'daily' | 'milestones'>('roadmap');
  const motionCfg = useMotionConfig();

  const progress = getLevelProgress(stats.xp || 0, stats.streak || 1);
  const dailyEffortStatus = getDailyEffortVerificationStatus();

  const showToast = (msg: string) => {
    setRewardToast(msg);
    setTimeout(() => setRewardToast(null), 3500);
  };

  const handleClaimDailyCheckIn = () => {
    if (!dailyEffortStatus.unlocked) {
      soundFx.playIncorrect();
      showToast(
        `Effort Verification Required: Answer at least ${dailyEffortStatus.requiredQuestions} questions or complete 1 quiz today (${dailyEffortStatus.verifiedQuestionsToday}/${dailyEffortStatus.requiredQuestions}) to unlock your Daily Check-In!`
      );
      return;
    }
    const res = claimDailyRetentionCheckIn();
    if (!res) return;
    soundFx.playBadgeUnlock();
    setCheckInState(res.newState);
    const newCoins = addMascotCoinsGlobal(res.reward.coins);
    onUpdateStats({
      xp: (stats.xp || 0) + res.reward.xp,
      gems: (stats.gems || 0) + res.reward.gems,
      coins: newCoins,
      streak: Math.max(1, (stats.streak || 1) + (res.newState.totalCheckIns > 1 ? 1 : 0)),
    });
    showToast(
      `Claimed ${res.reward.label}: +${res.reward.xp} XP, +${res.reward.gems} Gems & +${res.reward.coins} Mascot Coins!`
    );
  };

  const handleClaimMilestoneChest = (milestone: (typeof LEVEL_MILESTONE_REWARDS)[0]) => {
    if (progress.level < milestone.level || claimedMilestones.includes(milestone.level)) return;
    soundFx.playBadgeUnlock();
    const updated = markLevelMilestoneClaimed(milestone.level);
    setClaimedMilestones(updated);
    const newCoins = addMascotCoinsGlobal(milestone.coins);
    onUpdateStats({
      xp: (stats.xp || 0) + milestone.xpBonus,
      gems: (stats.gems || 0) + milestone.gems,
      coins: newCoins,
    });
    showToast(
      `Opened ${milestone.title}: +${milestone.xpBonus} XP, +${milestone.gems} Gems & +${milestone.coins} Coins!`
    );
  };

  return (
    <MotionModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      backdropClassName="bg-slate-950/70 backdrop-blur-xs"
      panelClassName="max-h-[90dvh] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
      ariaLabel="Prestige Rank Ladder and Level Roadmap"
    >
      {/* Top Hero Header */}
      <div className="p-5 sm:p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border-b border-slate-200 dark:border-indigo-500/30 shrink-0">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex flex-col items-center justify-center shadow-lg border border-indigo-300 dark:border-white/20 shrink-0">
              <QuizMeIcon name={progress.rank.badgeEmoji} className="w-6 h-6" />
              <span className="text-[10px] font-black uppercase tracking-wider mt-1 tabular-nums">
                Lv.{progress.level}
              </span>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  {progress.rank.title}
                </h2>
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  · {progress.rank.tierName} Tier
                </span>
                <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-200">
                  · Season 3 Progression
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-indigo-200/90 mt-0.5">{progress.rank.perkDescription}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playSyncedSound('ui.click', { soundSyncEnabled: motionCfg.soundSyncEnabled });
              onClose();
            }}
            className="p-2 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-700 dark:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Level XP Bar */}
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
            <div className="flex items-center gap-2 font-bold">
              <span className="text-indigo-700 dark:text-indigo-200">
                Level {progress.level} Progress:
              </span>
              <span className="text-slate-900 dark:text-white font-black tabular-nums">
                <AnimatedCounter value={progress.currentLevelXp} /> /{' '}
                {progress.xpRequiredForNextLevel.toLocaleString()} XP (<AnimatedCounter value={progress.progressPercent} suffix="%" />)
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="text-amber-700 dark:text-amber-300 font-bold flex items-center gap-1 tabular-nums">
                <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
                {stats.streak}d Streak (+{progress.streakMultiplierPercent}% XP Boost)
              </span>
              <span className="text-emerald-700 dark:text-emerald-300 font-bold tabular-nums">
                <AnimatedCounter value={progress.xpToNextLevel} /> XP to Level {progress.level + 1}
              </span>
            </div>
          </div>
          <AnimatedProgressBar
            percent={Math.max(4, progress.progressPercent)}
            heightClassName="h-3"
            trackClassName="bg-slate-200 dark:bg-slate-800/90 p-0.5 border border-slate-300 dark:border-white/10"
            fillClassName="bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-400"
          />
        </div>
      </div>

      {/* Reward Toast */}
      <AnimatePresence>
        {rewardToast && (
          <motion.div
            initial={motionCfg.canAnimate ? { opacity: 0, y: -8, scale: 0.97 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={getSpringTransition(motionCfg.animationStyle, 0, motionCfg.intensity)}
            className="mx-5 mt-3 px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-2 shadow-md shrink-0"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{rewardToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation Tabs */}
      <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0 overflow-x-auto scrollbar-none">
        {[
          { id: 'roadmap', label: 'Prestige Rank Ladder', icon: Crown },
          {
            id: 'daily',
            label: '7-Day Retention Check-In',
            icon: Calendar,
            badge: !checkInState.claimedToday ? 'Claim!' : undefined,
          },
          {
            id: 'milestones',
            label: 'Level Milestone Chests',
            icon: Gift,
            badge:
              LEVEL_MILESTONE_REWARDS.filter(
                (m) => progress.level >= m.level && !claimedMilestones.includes(m.level)
              ).length || undefined,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playSyncedSound('ui.tab', { soundSyncEnabled: motionCfg.soundSyncEnabled });
                setActiveTab(tab.id as any);
              }}
              className={`relative flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-t-2xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-black">
                  {tab.badge}
                </span>
              )}
              {active && (
                <motion.span
                  layoutId={motionCfg.canAnimate ? 'roadmap-tab-pill' : undefined}
                  transition={getSpringTransition(motionCfg.animationStyle, 0, motionCfg.intensity)}
                  className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={motionCfg.canAnimate ? { opacity: 0, y: 10 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={motionCfg.canAnimate ? { opacity: 0, y: -6 } : { opacity: 0 }}
            transition={{ duration: motionCfg.canAnimate ? 0.18 : 0.05 }}
          >
            {activeTab === 'roadmap' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-indigo-500" />
                      <span>How the Revamped Progression Curve Works</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Each level requires progressively more XP (`300 × Level^1.45`). Scoring 80%+ accuracy, completing your daily first quiz (+75 XP), and maintaining your daily streak (+5% XP per day up to +50%) accelerate your climb!
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PRESTIGE_RANKS.map((r, rIdx) => {
                    const isUnlocked = progress.level >= r.minLevel;
                    const isCurrent = progress.rank.id === r.id;
                    const reqTotalXp = getCumulativeXpForLevel(r.minLevel);
                    const stepXp = getXpRequiredForLevelStep(r.minLevel);

                    return (
                      <MotionInteractiveCard
                        key={r.id}
                        staggerIndex={rIdx % 8}
                        tilt3d={false}
                        className={`p-4 rounded-2xl border transition-all flex items-start gap-3.5 ${
                          isCurrent
                            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20'
                            : isUnlocked
                            ? 'border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-75'
                        }`}
                      >
                        <div
                          className={`w-11 h-11 rounded-xl bg-gradient-to-br ${r.gradientClass} text-white flex items-center justify-center shadow-xs shrink-0`}
                        >
                          <QuizMeIcon name={r.badgeEmoji} className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {r.title}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                              Lv.{r.minLevel}
                              {r.maxLevel < 100 ? `–${r.maxLevel}` : '+'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            {r.perkDescription}
                          </p>
                          <div className="flex items-center gap-2 mt-2 text-[10px] text-slate-400 tabular-nums">
                            <span>Starts at {reqTotalXp.toLocaleString()} Total XP</span>
                            <span>·</span>
                            <span>{stepXp.toLocaleString()} XP/lvl step</span>
                            {isCurrent && (
                              <span className="ml-auto text-indigo-600 dark:text-indigo-400 font-black">
                                Current Rank
                              </span>
                            )}
                            {!isCurrent && isUnlocked && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 ml-auto" />
                            )}
                            {!isUnlocked && <Lock className="w-3.5 h-3.5 text-slate-400 ml-auto" />}
                          </div>
                        </div>
                      </MotionInteractiveCard>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'daily' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-indigo-500/10 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Flame className="w-4 h-4 text-orange-500 shrink-0" />
                      <span>7-Day Scholar Retention Check-In</span>
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Complete at least 1 quiz or 3 verified questions today to unlock your daily reward chest! Missing a day resets the 7-day cycle back to Day 1.
                    </p>
                    <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-[11px] font-extrabold">
                      <ShieldCheck
                        className={`w-3.5 h-3.5 ${
                          dailyEffortStatus.unlocked ? 'text-emerald-500' : 'text-amber-500'
                        }`}
                      />
                      <span>
                        Today&apos;s Verified Study Effort:{' '}
                        <strong className={dailyEffortStatus.unlocked ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                          {dailyEffortStatus.unlocked
                            ? 'Effort Verified (Unlocked)'
                            : `${dailyEffortStatus.verifiedQuestionsToday} / ${dailyEffortStatus.requiredQuestions} Correct Answers Required`}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <MotionButton
                    type="button"
                    shimmer={!checkInState.claimedToday && dailyEffortStatus.unlocked}
                    disabled={checkInState.claimedToday}
                    onClick={handleClaimDailyCheckIn}
                    className={`px-5 py-2.5 rounded-xl text-xs font-extrabold transition-all shrink-0 cursor-pointer ${
                      checkInState.claimedToday
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                        : dailyEffortStatus.unlocked
                        ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-md shadow-amber-500/20'
                        : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {checkInState.claimedToday ? (
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Claimed Today — Come Back Tomorrow!</span>
                      </span>
                    ) : dailyEffortStatus.unlocked ? (
                      `Claim Day ${checkInState.dayIndex} Reward`
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Solve {Math.max(1, dailyEffortStatus.requiredQuestions - dailyEffortStatus.verifiedQuestionsToday)} More Qs to Claim</span>
                      </span>
                    )}
                  </MotionButton>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {DAILY_CHECKIN_REWARDS.map((item, idx) => {
                    const isToday = item.day === checkInState.dayIndex;
                    const isPast =
                      item.day < checkInState.dayIndex ||
                      (isToday && checkInState.claimedToday);

                    return (
                      <MotionInteractiveCard
                        key={item.day}
                        staggerIndex={idx}
                        tilt3d={false}
                        className={`p-3 rounded-2xl border text-center flex flex-col items-center justify-between gap-2 transition-all ${
                          isToday && !checkInState.claimedToday
                            ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-2 ring-amber-500/20'
                            : isPast
                            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 opacity-75'
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                          Day {item.day}
                        </span>
                        <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                          <QuizMeIcon name={item.icon} className="w-5 h-5" />
                        </div>
                        <div className="space-y-0.5 tabular-nums">
                          <div className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                            +{item.xp} XP
                          </div>
                          <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            +{item.coins} Coins · +{item.gems} Gems
                          </div>
                        </div>
                        {isPast ? (
                          <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                            <CheckCircle2 className="w-3 h-3" /> Claimed
                          </span>
                        ) : isToday ? (
                          <span className="text-[10px] font-black text-amber-600 dark:text-amber-400">
                            Available Now
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">Locked</span>
                        )}
                      </MotionInteractiveCard>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'milestones' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {LEVEL_MILESTONE_REWARDS.map((m, idx) => {
                  const unlocked = progress.level >= m.level;
                  const claimed = claimedMilestones.includes(m.level);

                  return (
                    <MotionInteractiveCard
                      key={m.level}
                      staggerIndex={idx % 8}
                      tilt3d={false}
                      className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
                        unlocked && !claimed
                          ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/30 ring-2 ring-amber-500/20'
                          : claimed
                          ? 'border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-slate-900'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-amber-300 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-center shrink-0">
                          <QuizMeIcon name={m.icon} className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-slate-900 dark:text-white">
                              {m.title}
                            </span>
                            <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                              · Level {m.level}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {m.description}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5 text-[10px] font-bold tabular-nums">
                            <span className="text-indigo-600 dark:text-indigo-400">
                              +{m.xpBonus} XP
                            </span>
                            <span>·</span>
                            <span className="text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                              <Coins className="w-3 h-3" /> +{m.coins} Coins
                            </span>
                            <span>·</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              +{m.gems} Gems
                            </span>
                          </div>
                        </div>
                      </div>

                      <MotionButton
                        type="button"
                        shimmer={unlocked && !claimed}
                        disabled={!unlocked || claimed}
                        onClick={() => handleClaimMilestoneChest(m)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition-all cursor-pointer whitespace-nowrap ${
                          claimed
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 cursor-default'
                            : unlocked
                            ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {claimed ? 'Claimed' : unlocked ? 'Open Chest' : `Lv.${m.level}`}
                      </MotionButton>
                    </MotionInteractiveCard>
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </MotionModalShell>
  );
};
