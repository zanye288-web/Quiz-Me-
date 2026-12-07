import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Sparkles,
  Volume2,
  VolumeX,
  Keyboard,
  BookOpen,
  Bot,
  ChevronDown,
  X,
  Palette,
  Compass,
  Headphones,
  Coins,
  Lock,
  UserCheck,
  Download,
  Monitor,
  Trophy,
  Lightbulb,
  Zap,
  MessageSquare,
  RefreshCw,
  Gauge,
} from 'lucide-react';
import {
  MascotAvatar,
  MascotMood,
  MASCOT_CATALOG,
  MASCOT_ACCESSORY_CATALOG,
  MASCOT_THEME_CATALOG,
  useMascotPreferences,
  getMascotIconDataUrl,
  downloadCustomMascotDesktopIcon,
  getRecommendedMascotForWorld,
} from './MascotAvatar';
import { soundFx, AmbientSoundscapeMode } from '../utils/audio';
import { UserStats as UserStatsType, PersonaType, QuizResponse, DifficultyType } from '../types/quiz';
import { useAuth } from '../context/AuthContext';
import { getLevelProgress } from '../utils/levelingSystem';
import {
  useTheme,
  UI_THEME_CATALOG,
  DESIGN_SYSTEM_THEMES,
  resolveDesignSystemMeta,
} from '../context/ThemeContext';
import { getPopoverSpringProps, shouldAnimateUI } from '../utils/motionPresets';
import { QuizMeIcon } from './icons/QuizMeIcons';

interface QuizzieCompanionWidgetProps {
  stats: UserStatsType;
  persona: PersonaType;
  soundEnabled: boolean;
  isQuizRunning?: boolean;
  activeQuiz?: QuizResponse | null;
  onToggleSound: () => void;
  onOpenShortcuts: () => void;
  onOpenTutor: () => void;
  onNavigateToNotes?: () => void;
  onNavigateToStudio?: () => void;
  onOpenStarterTutorial?: () => void;
}

interface TutorComicHint {
  badge: string;
  title: string;
  text: string;
  ctaLabel?: string;
}

const TUTOR_STUDY_HINTS: TutorComicHint[] = [
  {
    badge: 'Strategy',
    title: 'First-Principles Elimination',
    text: 'Stuck on a multiple-choice question? Eliminate choices that contradict core definitions first.',
    ctaLabel: 'Ask Tutor',
  },
  {
    badge: 'Memory',
    title: 'Active Recall > Rereading',
    text: 'Testing yourself before you feel ready strengthens retention significantly faster than passive reading.',
    ctaLabel: 'Open Tutor',
  },
  {
    badge: 'Exam Tip',
    title: 'Spot Qualifier Words',
    text: 'Watch for absolutes like "always" or "never" in distractors — scientific rules usually specify conditions.',
    ctaLabel: 'Ask Tutor',
  },
  {
    badge: 'Rewards',
    title: 'Earn Bonus Coins',
    text: 'Score 80%+ on any verified quiz for +2 Coins, 90%+ for +4 Coins, or 100% for +8 Coins.',
  },
  {
    badge: 'Technique',
    title: 'Explain Out Loud',
    text: 'If you can explain why a wrong answer fails in one concise sentence, you understand the core concept.',
    ctaLabel: 'Practice with Tutor',
  },
];

const LEVEL_MILESTONE_TITLES: Record<number, { rank: string; perk: string }> = {
  1: { rank: 'Novice Cadet', perk: 'Unlock Starter Mascots & Daily Streak Shield' },
  2: { rank: 'Rising Scholar', perk: 'Unlock Speed Bonus Multipliers in Challenge Mode' },
  3: { rank: 'Concept Vanguard', perk: 'Unlock Advanced Bloom Taxonomy Synthesis' },
  5: { rank: 'Arena Contender', perk: 'Unlock Boss Rush Hard Mode & Rare Accessories' },
  10: { rank: 'Grandmaster Sage', perk: 'Unlock Prestige Gold Aura & Championship Title' },
};

function getNextMilestoneInfo(level: number) {
  const milestones = [2, 3, 5, 10, 15, 20, 25, 50];
  const nextTarget = milestones.find((m) => m > level) || level + 5;
  const currentMeta =
    LEVEL_MILESTONE_TITLES[level] ||
    (level >= 10
      ? { rank: `Grandmaster Tier ${level}`, perk: 'Maximum Mastery Prestige Active' }
      : { rank: `Scholar Rank ${level}`, perk: 'Keep solving verified quizzes to rank up' });
  return {
    nextTarget,
    rank: currentMeta.rank,
    perk: currentMeta.perk,
  };
}

export interface DifficultyRatingMeta {
  difficulty: DifficultyType;
  comicTag: string;
  ratingPercent: number;
  needleAngle: number; // -72 deg (left) to +72 deg (right)
  xpMultiplier: string;
  cognitiveDesc: string;
  hexColor: string;
  badgeBgClass: string;
  pillClass: string;
  surfaceClass: string;
  segmentIndex: 0 | 1 | 2 | 3;
}

const DIFFICULTY_TIERS_ORDER: DifficultyType[] = [
  'Beginner',
  'Intermediate',
  'Master',
];

function getQuizDifficultyRatingMeta(
  quiz: QuizResponse | null | undefined,
  fallbackDifficulty: DifficultyType = 'Intermediate'
): DifficultyRatingMeta {
  const rawDiff: string = quiz?.difficulty || fallbackDifficulty;

  const qCount = quiz?.questions?.length || 0;
  const openOrCodeCount =
    quiz?.questions?.filter((q) => q.type === 'open_explanation' || Boolean(q.code_snippet)).length || 0;
  const complexityNudge = Math.min(6, Math.round(openOrCodeCount * 1.5 + (qCount >= 20 ? 3 : 0)));

  switch (rawDiff) {
    case 'Beginner':
    case 'Foundational': {
      const ratingPercent = Math.min(34, 24 + complexityNudge);
      return {
        difficulty: 'Beginner',
        comicTag: 'Foundational',
        ratingPercent,
        needleAngle: -64 + complexityNudge,
        xpMultiplier: '1.0x XP',
        cognitiveDesc: 'Core definitions, terminology & foundational recall',
        hexColor: '#10b981',
        badgeBgClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
        pillClass: 'bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-emerald-300 dark:border-emerald-800',
        surfaceClass: 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800',
        segmentIndex: 0,
      };
    }
    case 'Intermediate': {
      const ratingPercent = Math.min(62, 52 + complexityNudge);
      return {
        difficulty: 'Intermediate',
        comicTag: 'Standard',
        ratingPercent,
        needleAngle: -16 + complexityNudge,
        xpMultiplier: '1.25x XP',
        cognitiveDesc: 'Multi-step concept application & analytical linking',
        hexColor: '#06b6d4',
        badgeBgClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
        pillClass: 'bg-white hover:bg-sky-50 text-sky-700 border-sky-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-sky-300 dark:border-sky-800',
        surfaceClass: 'bg-sky-50/60 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800',
        segmentIndex: 1,
      };
    }
    case 'Advanced':
    case 'Master':
    case 'Expert':
    default: {
      const ratingPercent = Math.min(99, 93 + Math.min(6, complexityNudge));
      return {
        difficulty: 'Master',
        comicTag: 'Mastery',
        ratingPercent,
        needleAngle: 66 + Math.min(6, complexityNudge),
        xpMultiplier: '2.0x XP',
        cognitiveDesc: 'Olympiad-grade mastery & first-principles deduction',
        hexColor: '#f43f5e',
        badgeBgClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
        pillClass: 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-rose-300 dark:border-rose-800',
        surfaceClass: 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800',
        segmentIndex: 3,
      };
    }
  }
}

export const QuizzieCompanionWidget: React.FC<QuizzieCompanionWidgetProps> = ({
  stats,
  persona,
  soundEnabled,
  isQuizRunning = false,
  activeQuiz = null,
  onToggleSound,
  onOpenShortcuts,
  onOpenTutor,
  onNavigateToNotes,
  onOpenStarterTutorial,
}) => {
  const { userProfile, updateUserProfileInCloud } = useAuth();
  const {
    uiTheme,
    setUiTheme,
    designSystem,
    setDesignSystem,
    activeWorld,
    reducedMotion,
    animationStyle,
    graphicsMode,
  } = useTheme();
  const osReducedMotion = useReducedMotion();
  const motionOpts = { reducedMotion, animationStyle, graphicsMode, osReducedMotion };
  const animateUI = shouldAnimateUI(motionOpts);
  const popoverProps = getPopoverSpringProps(motionOpts);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [tipIndex, setTipIndex] = useState<number>(0);
  const [activeSubTab, setActiveSubTab] = useState<'mascots' | 'accessories' | 'tools'>('mascots');
  const [accessoryFilter, setAccessoryFilter] = useState<'All' | 'Headwear' | 'Eyewear' | 'Flair' | 'Aura'>('All');
  const [previewMoodOverride, setPreviewMoodOverride] = useState<MascotMood | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [isAmbientPlaying, setIsAmbientPlaying] = useState<boolean>(soundFx.isFocusHumming);
  const [ambientMode, setAmbientMode] = useState<AmbientSoundscapeMode>(soundFx.ambientMode);

  // Speech Bubble State ('hint' | 'milestone' | 'difficulty')
  const [showSpeechBubble, setShowSpeechBubble] = useState<boolean>(false);
  const [bubbleMode, setBubbleMode] = useState<'hint' | 'milestone' | 'difficulty'>('hint');
  const [bubbleAnimKey, setBubbleAnimKey] = useState<number>(0);
  const [milestoneBannerText, setMilestoneBannerText] = useState<string | null>(null);
  const [previewDifficulty, setPreviewDifficulty] = useState<DifficultyType>('Intermediate');

  // Track latest quiz title without forcing speech bubble open uninvited
  const prevQuizTitleRef = useRef<string | null>(activeQuiz?.quiz_title || null);
  useEffect(() => {
    if (activeQuiz && activeQuiz.quiz_title !== prevQuizTitleRef.current) {
      prevQuizTitleRef.current = activeQuiz.quiz_title;
      setBubbleMode('difficulty');
    }
  }, [activeQuiz]);

  // Track previous level/xp/streak to update milestone popover
  const prevLevelRef = useRef<number>(stats.level);
  const prevXpRef = useRef<number>(stats.xp);
  const prevStreakRef = useRef<number>(stats.streak);

  useEffect(() => {
    if (stats.level > prevLevelRef.current) {
      setBubbleMode('milestone');
      setShowSpeechBubble(true);
      setBubbleAnimKey((k) => k + 1);
      setMilestoneBannerText(`Level ${stats.level} Unlocked`);
      soundFx.playLevelUp?.();
    } else if (stats.streak > prevStreakRef.current && stats.streak >= 3) {
      setBubbleMode('milestone');
      setShowSpeechBubble(true);
      setBubbleAnimKey((k) => k + 1);
      setMilestoneBannerText(`${stats.streak}-Day Streak`);
    } else if (stats.xp > prevXpRef.current) {
      const gained = stats.xp - prevXpRef.current;
      setBubbleMode('milestone');
      setShowSpeechBubble(true);
      setBubbleAnimKey((k) => k + 1);
      setMilestoneBannerText(`+${gained} Verified XP`);
    }
    prevLevelRef.current = stats.level;
    prevXpRef.current = stats.xp;
    prevStreakRef.current = stats.streak;
  }, [stats.level, stats.xp, stats.streak]);

  const {
    mascotCharacter,
    mascotTheme,
    mascotAccessory,
    mascotCoins,
    unlockedMascots,
    unlockedAccessories,
    currentMascotMeta,
    currentAccessoryMeta,
    setMascotTheme,
    purchaseMascot,
    purchaseAccessory,
  } = useMascotPreferences();

  const showToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 3200);
  };

  const handleNextTip = () => {
    soundFx.playClick?.();
    setBubbleMode('hint');
    setTipIndex((prev) => (prev + 1) % TUTOR_STUDY_HINTS.length);
    setBubbleAnimKey((k) => k + 1);
  };

  const handleTriggerMilestoneBubble = () => {
    soundFx.playPop?.();
    setBubbleMode('milestone');
    setShowSpeechBubble(true);
    setBubbleAnimKey((k) => k + 1);
  };

  const handlePetMascot = () => {
    soundFx.playPop();
    setShowSpeechBubble(true);
    setBubbleAnimKey((k) => k + 1);
  };

  const handleSetAsProfilePicture = async () => {
    soundFx.playComplete();
    await updateUserProfileInCloud({
      avatarType: 'mascot',
      mascotCharacter,
      mascotTheme,
      equippedAccessory: mascotAccessory,
    });
    showToast(`${currentMascotMeta.title} is now your profile picture!`);
  };

  const baseMascotMood: MascotMood =
    bubbleMode === 'milestone' || stats.streak > 3
      ? 'streak'
      : persona === 'Teacher'
      ? 'teacher'
      : 'idle';
  const mascotMood: MascotMood = previewMoodOverride || baseMascotMood;
  const recommendedWorldMascot = getRecommendedMascotForWorld(activeWorld);

  const isMascotProfileActive = userProfile?.avatarType === 'mascot';

  const levelProgress = getLevelProgress(stats.xp, stats.streak);
  const xpProgress = {
    currentLevelXp: levelProgress.currentLevelXp,
    xpNeededForNextLevel: levelProgress.xpRequiredForNextLevel,
    progressPercent: levelProgress.progressPercent,
  };
  const milestoneMeta = {
    nextTarget: levelProgress.nextMilestone?.level || stats.level + 5,
    rank: levelProgress.rank.title,
    perk: levelProgress.rank.perkDescription,
  };

  const difficultyMeta = getQuizDifficultyRatingMeta(activeQuiz, previewDifficulty);

  const renderDifficultyGaugeCard = (compact = false) => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {activeQuiz ? activeQuiz.quiz_title : 'Difficulty Preview'}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5 text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              {difficultyMeta.difficulty}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${difficultyMeta.badgeBgClass}`}>
              {difficultyMeta.comicTag}
            </span>
            <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {difficultyMeta.xpMultiplier}
            </span>
          </div>
        </div>

        {/* Semi-Circular SVG Gauge */}
        <div className="relative w-20 h-12 shrink-0 flex flex-col items-center justify-end">
          <svg viewBox="0 0 100 58" className="w-full h-full overflow-visible">
            <path
              d="M 10 50 A 40 40 0 0 1 90 50"
              fill="none"
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-700"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path d="M 10 50 A 40 40 0 0 1 23 21" fill="none" stroke="#10b981" strokeWidth="8" strokeLinecap="butt" />
            <path d="M 25 19 A 40 40 0 0 1 50 10" fill="none" stroke="#06b6d4" strokeWidth="8" strokeLinecap="butt" />
            <path d="M 50 10 A 40 40 0 0 1 75 19" fill="none" stroke="#f59e0b" strokeWidth="8" strokeLinecap="butt" />
            <path d="M 77 21 A 40 40 0 0 1 90 50" fill="none" stroke="#f43f5e" strokeWidth="8" strokeLinecap="butt" />
            <g
              transform={`translate(50, 50) rotate(${difficultyMeta.needleAngle})`}
              style={{ transition: 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
            >
              <polygon points="-2.4,0 0,-34 2.4,0" fill="#0f172a" />
              <polygon points="-1.2,0 0,-32 1.2,0" fill={difficultyMeta.hexColor} />
              <circle cx="0" cy="0" r="5" fill="#0f172a" />
              <circle cx="0" cy="0" r="2.2" fill="#f8fafc" />
            </g>
          </svg>
          <span className="text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 -mt-1 tabular-nums">
            {difficultyMeta.ratingPercent}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1 pt-0.5">
        {DIFFICULTY_TIERS_ORDER.map((tier, idx) => {
          const isCurrentTier = difficultyMeta.segmentIndex === idx;
          const isFilled = idx <= difficultyMeta.segmentIndex;
          const segColors = [
            'bg-emerald-500 border-emerald-600',
            'bg-sky-500 border-sky-600',
            'bg-amber-500 border-amber-600',
            'bg-rose-500 border-rose-600',
          ];
          return (
            <button
              key={tier}
              type="button"
              onClick={() => {
                if (!activeQuiz) {
                  soundFx.playSelect?.();
                  setPreviewDifficulty(tier);
                  setBubbleAnimKey((k) => k + 1);
                }
              }}
              className={`h-2 rounded-full border transition-colors ${
                isFilled ? segColors[idx] : 'bg-slate-200 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              } ${isCurrentTier ? 'ring-2 ring-indigo-500/40' : ''} ${
                !activeQuiz ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
              }`}
              title={`${tier} Tier`}
            />
          );
        })}
      </div>

      {!compact && (
        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
          <span className="truncate">{difficultyMeta.cognitiveDesc}</span>
          {activeQuiz && (
            <span className="font-mono font-semibold text-slate-900 dark:text-white shrink-0 ml-2 tabular-nums">
              {activeQuiz.questions?.length || 0} Qs
            </span>
          )}
        </div>
      )}
    </div>
  );

  const activeHint: TutorComicHint =
    isQuizRunning && activeQuiz && tipIndex % 2 === 0
      ? {
          badge: 'Live Hint',
          title: activeQuiz.quiz_title,
          text: `Focus on ${activeQuiz.difficulty} concepts. Break each question stem into keywords before answering.`,
          ctaLabel: 'Open Tutor',
        }
      : TUTOR_STUDY_HINTS[tipIndex % TUTOR_STUDY_HINTS.length];

  const positionClasses = isQuizRunning
    ? 'fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-2.5 sm:left-3 md:bottom-24 md:left-5 z-30 pointer-events-none'
    : 'fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom))] left-2.5 sm:left-3 md:bottom-5 md:left-5 z-30 pointer-events-none';

  if (isMinimized) {
    return (
      <motion.div
        {...popoverProps}
        className={positionClasses}
      >
        <motion.button
          type="button"
          whileHover={animateUI ? { scale: 1.05, y: -2 } : undefined}
          whileTap={animateUI ? { scale: 0.95 } : undefined}
          onClick={() => {
            soundFx.playClick?.();
            setIsMinimized(false);
            setShowSpeechBubble(true);
          }}
          className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 min-h-[40px] max-w-[calc(48vw-1rem)] sm:max-w-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full shadow-md transition-colors hover:border-indigo-400 dark:hover:border-indigo-600 cursor-pointer whitespace-nowrap"
          title={`Open ${currentMascotMeta.title}`}
        >
          <MascotAvatar mood={mascotMood} size="xs" interactive={false} />
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {currentMascotMeta.name}
          </span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            {mascotCoins}
          </span>
        </motion.button>
      </motion.div>
    );
  }

  return (
    <div className={`${positionClasses} flex flex-col items-start`}>
      {/* FLOATING SPEECH POPOVER */}
      <AnimatePresence mode="wait">
      {!isOpen && showSpeechBubble && (
        <motion.div
          key={`${bubbleMode}-${bubbleAnimKey}`}
          {...popoverProps}
          className="ds-speech-bubble relative pointer-events-auto mb-3 w-[calc(100vw-1.5rem)] max-w-80 sm:max-w-[21rem] max-h-[calc(100dvh-10rem)] overflow-y-auto rounded-2xl p-4 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 shadow-xl"
        >
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -bottom-2 left-6 w-3.5 h-3.5 rotate-45 bg-white dark:bg-slate-900 border-r-2 border-b-2 border-slate-200 dark:border-slate-700"
          />
          <div className="flex items-center justify-between gap-2 mb-2.5">
            {bubbleMode === 'milestone' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                <Trophy className="w-3 h-3" />
                <span>{milestoneBannerText || `Level ${stats.level}`}</span>
              </span>
            ) : bubbleMode === 'difficulty' ? (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${difficultyMeta.badgeBgClass}`}
              >
                <Gauge className="w-3 h-3" />
                <span>Difficulty · {difficultyMeta.ratingPercent}%</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold">
                <Lightbulb className="w-3 h-3" />
                <span>{activeHint.badge}</span>
              </span>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick?.();
                  setBubbleMode((prev) =>
                    prev === 'hint' ? 'difficulty' : prev === 'difficulty' ? 'milestone' : 'hint'
                  );
                  setBubbleAnimKey((k) => k + 1);
                }}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                title="Cycle Hint, Difficulty & Rank"
              >
                {bubbleMode === 'hint' ? 'Gauge' : bubbleMode === 'difficulty' ? 'Rank' : 'Hint'}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick?.();
                  setShowSpeechBubble(false);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {bubbleMode === 'difficulty' ? (
            renderDifficultyGaugeCard(false)
          ) : bubbleMode === 'milestone' ? (
            <div className="space-y-2.5">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>{milestoneMeta.rank}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">Lv. {stats.level}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                  {milestoneMeta.perk}
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-500" />
                    Next: Lv. {stats.level + 1}
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                    {xpProgress.currentLevelXp}/{xpProgress.xpNeededForNextLevel} ({xpProgress.progressPercent}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(8, xpProgress.progressPercent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Target: Lv. {milestoneMeta.nextTarget}</span>
                  <span>{stats.streak}d Streak</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {currentMascotMeta.name}: &ldquo;{activeHint.title}&rdquo;
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeHint.text}
              </p>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick?.();
                  setBubbleMode('difficulty');
                  setBubbleAnimKey((k) => k + 1);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-indigo-400 transition-colors"
                title="View Difficulty Gauge"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Gauge className="w-3.5 h-3.5 shrink-0" style={{ color: difficultyMeta.hexColor }} />
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {difficultyMeta.difficulty}
                  </span>
                </div>
                <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                  {difficultyMeta.ratingPercent}% · {difficultyMeta.xpMultiplier}
                </span>
              </button>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleNextTip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                  <span>Next Hint</span>
                </button>

                {activeHint.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick?.();
                      onOpenTutor();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>{activeHint.ctaLabel}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      {/* EXPANDED COMPANION DRAWER */}
      <AnimatePresence>
      {isOpen && (
        <motion.div
          key="companion-drawer"
          {...popoverProps}
          className="pointer-events-auto mb-3 w-[calc(100vw-1.5rem)] max-w-[410px] max-h-[calc(100dvh-7.5rem)] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
        >
          {/* Card Top Header */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <MascotAvatar mood={mascotMood} size="sm" onClick={handlePetMascot} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                    {currentMascotMeta.title}
                  </h3>
                  <span className="text-slate-300 dark:text-slate-600">·</span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 shrink-0 tabular-nums">
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    {mascotCoins}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {currentMascotMeta.uniquePose} · {currentAccessoryMeta.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick?.();
                  setIsMinimized(true);
                  setIsOpen(false);
                }}
                className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors cursor-pointer"
                title="Minimize"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick?.();
                  setIsOpen(false);
                }}
                className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="grid grid-cols-3 p-1.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setActiveSubTab('mascots');
              }}
              className={`py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'mascots'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Mascots (10)
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setActiveSubTab('accessories');
              }}
              className={`py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'accessories'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Accessories
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setActiveSubTab('tools');
              }}
              className={`py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'tools'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Coach
            </button>
          </div>

          {/* Card Body */}
          <div className="p-4 space-y-3 flex-1 min-h-0 overflow-y-auto">
            {statusToast && (
              <div className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span>{statusToast}</span>
              </div>
            )}

            {/* Profile Picture + App Icon Sync Banner */}
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={getMascotIconDataUrl(mascotCharacter, mascotTheme, mascotAccessory)}
                  alt="Custom App Icon"
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                    <Monitor className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>App &amp; Tab Icon</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Synced live to your browser tab
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleSetAsProfilePicture}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                    isMascotProfileActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                  title="Use customized mascot as profile picture"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{isMascotProfileActive ? 'Active' : 'Use Avatar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    downloadCustomMascotDesktopIcon(mascotCharacter, mascotTheme, mascotAccessory);
                  }}
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                  title="Download 512x512 icon"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeSubTab === 'mascots' && (
              <>
                <div className="flex items-center justify-between gap-2 pb-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {currentMascotMeta.category} · {currentMascotMeta.rarity}
                  </span>
                  {recommendedWorldMascot.id !== mascotCharacter && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = purchaseMascot(recommendedWorldMascot.id);
                        soundFx.playSelect?.();
                        showToast(res.message);
                      }}
                      className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold hover:bg-indigo-100 transition-colors cursor-pointer shrink-0"
                    >
                      Pair {recommendedWorldMascot.name} to World
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                  {MASCOT_CATALOG.map((m) => {
                    const isSelected = mascotCharacter === m.id;
                    const isUnlocked = unlockedMascots.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          const res = purchaseMascot(m.id);
                          if (res.success) {
                            soundFx.playPop();
                          } else {
                            soundFx.playClick();
                          }
                          showToast(res.message);
                        }}
                        className={`flex flex-col items-center p-1.5 rounded-xl border transition-colors cursor-pointer relative ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60'
                            : isUnlocked
                            ? 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            : 'border-amber-200 dark:border-amber-800/80 bg-amber-50/40 dark:bg-slate-900/40'
                        }`}
                        title={`${m.title} (${m.category}) — ${m.uniquePose}`}
                      >
                        <MascotAvatar
                          character={m.id}
                          theme={isSelected ? mascotTheme : m.defaultTheme}
                          accessory={isSelected ? mascotAccessory : m.defaultAccessory || 'none'}
                          mood={isSelected ? mascotMood : 'idle'}
                          size="xs"
                          interactive={false}
                        />
                        <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 mt-1 truncate max-w-full">
                          {m.name}
                        </span>
                        {!isUnlocked ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            <Lock className="w-2.5 h-2.5" />
                            {m.costCoins}
                          </span>
                        ) : (
                          <span className="text-[9px] font-medium text-emerald-600 dark:text-emerald-400">
                            {isSelected ? 'Active' : 'Owned'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Live Expression Tester */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    <span>Expression Preview</span>
                    <button
                      type="button"
                      onClick={() => setPreviewMoodOverride(null)}
                      className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                    >
                      Auto ({baseMascotMood})
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(['idle', 'happy', 'confused', 'thinking', 'celebrate', 'streak'] as MascotMood[]).map((mMood) => (
                      <button
                        key={mMood}
                        type="button"
                        onClick={() => {
                          soundFx.playClick?.();
                          setPreviewMoodOverride(mMood);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold capitalize transition-colors cursor-pointer ${
                          mascotMood === mMood
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {mMood}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                    <span className="flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Color Aura
                    </span>
                    <span className="capitalize text-slate-900 dark:text-white font-semibold">
                      {mascotTheme}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    {MASCOT_THEME_CATALOG.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick?.();
                          setMascotTheme(t.id);
                        }}
                        className={`flex-1 h-6 rounded-lg border border-slate-200 dark:border-slate-700 ${t.swatchClass} transition-opacity cursor-pointer ${
                          mascotTheme === t.id
                            ? 'ring-2 ring-offset-2 ring-indigo-600 dark:ring-offset-slate-900'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                        title={t.label}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeSubTab === 'accessories' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Fitted Accessories ({MASCOT_ACCESSORY_CATALOG.length - 1})</span>
                  <span className="text-amber-700 dark:text-amber-400 font-semibold tabular-nums">
                    {mascotCoins} Coins
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(['All', 'Headwear', 'Eyewear', 'Flair', 'Aura'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        soundFx.playClick?.();
                        setAccessoryFilter(cat);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                        accessoryFilter === cat
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MASCOT_ACCESSORY_CATALOG.filter(
                    (acc) => accessoryFilter === 'All' || acc.category === accessoryFilter || acc.id === 'none'
                  ).map((acc) => {
                    const isUnlocked = unlockedAccessories.includes(acc.id);
                    const isSelected = mascotAccessory === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          const res = purchaseAccessory(acc.id);
                          if (res.success) {
                            soundFx.playPop();
                          } else {
                            soundFx.playClick();
                          }
                          showToast(res.message);
                        }}
                        className={`flex flex-col items-start p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60'
                            : isUnlocked
                            ? 'border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 hover:border-amber-400'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <QuizMeIcon name={acc.previewEmoji} className="w-4 h-4 shrink-0" />
                          {!isUnlocked ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                              <Coins className="w-2.5 h-2.5" />
                              {acc.costCoins}
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              {isSelected ? 'On' : 'Owned'}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 mt-1 truncate max-w-full">
                          {acc.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                  Score 80%+ on a quiz (+2 Coins), 90%+ (+4 Coins), or 100% (+8 Coins).
                </p>
              </div>
            )}

            {activeSubTab === 'tools' && (
              <>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                  {renderDifficultyGaugeCard(false)}
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Design System</span>
                    </span>
                    <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                      {resolveDesignSystemMeta(designSystem).name}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DESIGN_SYSTEM_THEMES.map((sys) => {
                      const active = designSystem === sys.id;
                      return (
                        <button
                          key={sys.id}
                          type="button"
                          onClick={() => {
                            soundFx.playPop?.();
                            setDesignSystem(sys.id);
                            showToast(`Design System: ${sys.name}`);
                          }}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-between gap-1 transition-colors cursor-pointer truncate ${
                            active
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                          }`}
                          title={`${sys.name} · ${sys.navLabel}`}
                        >
                          <span className="truncate">{sys.name}</span>
                          <span className="flex items-center gap-0.5 shrink-0">
                            {sys.previewSwatches.slice(0, 2).map((hex, i) => (
                              <span
                                key={i}
                                className="w-2 h-2 rounded-full border border-black/15"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Theme Style</span>
                    </span>
                    <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                      {UI_THEME_CATALOG.find((t) => t.id === uiTheme)?.name}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {UI_THEME_CATALOG.map((th) => {
                      const active = uiTheme === th.id;
                      return (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => {
                            soundFx.playPop?.();
                            setUiTheme(th.id);
                            showToast(`Theme: ${th.name}`);
                          }}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer truncate ${
                            active
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                          }`}
                          title={th.tagline}
                        >
                          <QuizMeIcon name={th.emoji} className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{th.name.split(' ')[0]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  key={`drawer-bubble-${bubbleMode}-${bubbleAnimKey}`}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                      {bubbleMode === 'milestone' ? `Level ${stats.level} Milestone` : activeHint.badge}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick?.();
                          setBubbleMode('hint');
                          setBubbleAnimKey((k) => k + 1);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                          bubbleMode === 'hint'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Hint
                      </button>
                      <button
                        type="button"
                        onClick={handleTriggerMilestoneBubble}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer tabular-nums ${
                          bubbleMode === 'milestone'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Lv. {stats.level}
                      </button>
                    </div>
                  </div>

                  {bubbleMode === 'milestone' ? (
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {milestoneMeta.rank} · Lv. {stats.level}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {milestoneMeta.perk}
                      </p>
                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${Math.max(8, xpProgress.progressPercent)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{xpProgress.currentLevelXp} / {xpProgress.xpNeededForNextLevel} XP</span>
                        <span>Target: Lv. {milestoneMeta.nextTarget}</span>
                      </div>
                    </div>
                  ) : (
                    <div onClick={handleNextTip} className="cursor-pointer group space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                        <span>&ldquo;{activeHint.title}&rdquo;</span>
                        <span className="text-[11px] text-indigo-600 dark:text-indigo-400 group-hover:underline">
                          Next
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {activeHint.text}
                      </p>
                    </div>
                  )}
                </div>

                {/* Ambient Study Soundscape Quick-Mixer */}
                <div className="pt-1">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Headphones className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      Study Soundscape
                    </span>
                    <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                      {isAmbientPlaying ? 'Playing' : 'Off'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'alpha432' as AmbientSoundscapeMode, label: '432Hz Focus' },
                        { id: 'rain' as AmbientSoundscapeMode, label: 'Study Rain' },
                        { id: 'pinknoise' as AmbientSoundscapeMode, label: 'Pink Noise' },
                      ]
                    ).map((sc) => {
                      const active = isAmbientPlaying && ambientMode === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => {
                            if (active) {
                              soundFx.stopFocusHum();
                              setIsAmbientPlaying(false);
                            } else {
                              setAmbientMode(sc.id);
                              soundFx.startFocusHum(sc.id);
                              setIsAmbientPlaying(true);
                            }
                          }}
                          className={`py-2 px-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-sky-400'
                          }`}
                        >
                          {sc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Action Buttons */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {onOpenStarterTutorial && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick?.();
                        onOpenStarterTutorial();
                        setIsOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 text-amber-800 dark:text-amber-200 text-xs font-semibold transition-colors cursor-pointer border border-amber-200 dark:border-amber-800"
                    >
                      <span className="flex items-center gap-2">
                        <Compass className="w-4 h-4" />
                        Interactive Starter Guide
                      </span>
                      <span className="text-[11px] opacity-75">Guide</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick?.();
                      onOpenTutor();
                      setIsOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Bot className="w-4 h-4" />
                      Chat with 1-on-1 Tutor
                    </span>
                    <span className="text-[11px] bg-indigo-700 px-1.5 py-0.5 rounded font-mono">T</span>
                  </button>

                  {onNavigateToNotes && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick?.();
                        onNavigateToNotes();
                        setIsOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-semibold transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                    >
                      <span className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Open Study Guides
                      </span>
                      <span className="text-[11px] bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded font-mono border border-slate-200 dark:border-slate-600">N</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onToggleSound}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                      title="Toggle Sound Effects"
                    >
                      {soundEnabled ? (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Sound On</span>
                        </>
                      ) : (
                        <>
                          <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                          <span>Muted</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick?.();
                        onOpenShortcuts();
                      }}
                      className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                      title="Keyboard Shortcuts [?]"
                    >
                      <Keyboard className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Keys</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* FLOATING COMPANION TRIGGER BAR (Single calm trigger pill; hidden on narrow phones during live quiz) */}
      <div
        data-hud="companion-widget"
        className={`pointer-events-auto flex items-center gap-1.5 ${isQuizRunning ? 'hidden sm:flex' : 'flex'}`}
      >
        <motion.button
          type="button"
          whileHover={animateUI ? { scale: 1.03, y: -1 } : undefined}
          whileTap={animateUI ? { scale: 0.96 } : undefined}
          onClick={() => {
            soundFx.playClick();
            setIsOpen((prev) => !prev);
          }}
          className="flex items-center gap-1.5 sm:gap-2 pl-1.5 sm:pl-2 pr-2.5 sm:pr-3.5 py-1.5 min-h-[40px] max-w-[calc(50vw-1rem)] sm:max-w-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full shadow-md transition-colors hover:border-indigo-400 dark:hover:border-indigo-600 group cursor-pointer whitespace-nowrap"
          title={`${currentMascotMeta.title} Companion`}
        >
          <div className="relative shrink-0">
            <MascotAvatar mood={mascotMood} size="xs" interactive={false} />
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 text-xs min-w-0">
            <span className="font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
              {currentMascotMeta.name}
            </span>
            <span className="text-slate-300 dark:text-slate-700 shrink-0">·</span>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 tabular-nums shrink-0">
              <Coins className="w-3 h-3 text-amber-500" />
              {mascotCoins}
            </span>
          </div>
        </motion.button>
      </div>
    </div>
  );
};

