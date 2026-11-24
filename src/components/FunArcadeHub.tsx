import React, { useState, useEffect, useRef } from 'react';
import {
  Zap,
  Sword,
  Layers,
  Sparkles,
  Trophy,
  RotateCw,
  Clock,
  Flame,
  Award,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Volume2,
  VolumeX,
  Shield,
  Scissors,
  ArrowRight,
  ArrowLeft,
  Play,
  Heart,
  Star,
  RefreshCw,
  Smile,
  ChevronRight,
  Gift,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundFx } from '../utils/audio';
import { QuizResponse, Question, UserStats } from '../types/quiz';

interface FunArcadeHubProps {
  userStats: UserStats;
  onUpdateStats: (newStats: Partial<UserStats>) => void;
  onLaunchFullQuiz: (quiz: QuizResponse) => void;
}

type ArcadeMode = 'hub' | 'blitz' | 'boss' | 'flashcards' | 'wheel';

interface BossProfile {
  id: string;
  name: string;
  title: string;
  avatar: string;
  maxHp: number;
  taunt: string;
  defeatQuote: string;
  subject: string;
  color: string;
}

const ARCADE_BOSSES: BossProfile[] = [
  {
    id: 'dr_distractor',
    name: 'Dr. Distractor',
    title: 'Master of Tricky Options',
    avatar: '🧪',
    maxHp: 100,
    taunt: 'Think you can tell real science from clever decoys?! Ha!',
    defeatQuote: 'Impossible! Your conceptual clarity was too sharp!',
    subject: 'General Science & Biology',
    color: 'from-purple-600 to-indigo-800',
  },
  {
    id: 'chronos',
    name: 'Chronos the Clock Tyrant',
    title: 'Keeper of Vanishing Seconds',
    avatar: '⏳',
    maxHp: 120,
    taunt: 'Tick tock! Hesitate for a second and your knowledge will slip away!',
    defeatQuote: 'Your speed... it transcends the ticking clock!',
    subject: 'History & Mathematics',
    color: 'from-amber-600 to-red-800',
  },
  {
    id: 'baron_forget',
    name: 'Baron Von Forgetful',
    title: 'The Great Mind Thief',
    avatar: '🧠',
    maxHp: 140,
    taunt: 'Spaced repetition cannot save you from the forgetting curve!',
    defeatQuote: 'Curse your active recall and neural persistence!',
    subject: 'Literature & Computing',
    color: 'from-emerald-600 to-teal-800',
  },
];

// Sample instant questions for micro-learning
const SAMPLE_BLITZ_QUESTIONS: Question[] = [
  {
    id: 101,
    type: 'multiple_choice',
    question: 'Which organelle is universally referred to as the powerhouse of eukaryotic cells?',
    options: ['Mitochondria', 'Endoplasmic Reticulum', 'Ribosome', 'Lysosome'],
    correct_answer: 'Mitochondria',
    explanation: 'Mitochondria produce the majority of cellular energy in the form of ATP.',
    points: 10,
    gamified_feedback: { success_quote: 'Powerhouse master!', hint: 'Think ATP synthesis' },
  },
  {
    id: 102,
    type: 'multiple_choice',
    question: 'What is the value of 7 × 8 + 4?',
    options: ['60', '56', '62', '64'],
    correct_answer: '60',
    explanation: '7 × 8 = 56, and 56 + 4 = 60.',
    points: 10,
    gamified_feedback: { success_quote: 'Mental math lightning!', hint: 'Multiply first, then add 4' },
  },
  {
    id: 103,
    type: 'multiple_choice',
    question: 'Which gas is most abundant in Earth’s atmosphere?',
    options: ['Nitrogen (~78%)', 'Oxygen (~21%)', 'Carbon Dioxide', 'Argon'],
    correct_answer: 'Nitrogen (~78%)',
    explanation: 'Nitrogen gas accounts for approximately 78% of Earth’s atmosphere.',
    points: 10,
    gamified_feedback: { success_quote: 'Atmospheric ace!', hint: 'Nearly 4 out of 5 molecules' },
  },
  {
    id: 104,
    type: 'multiple_choice',
    question: 'In computing, what does "CPU" stand for?',
    options: [
      'Central Processing Unit',
      'Computer Power Utility',
      'Central Programming User',
      'Core Process Unifier',
    ],
    correct_answer: 'Central Processing Unit',
    explanation: 'The CPU is the central electronic circuitry that executes machine code instructions.',
    points: 10,
    gamified_feedback: { success_quote: 'Hardware maestro!', hint: 'The computer brain' },
  },
  {
    id: 105,
    type: 'multiple_choice',
    question: 'What is the chemical symbol for Gold on the periodic table?',
    options: ['Au', 'Ag', 'Fe', 'Gd'],
    correct_answer: 'Au',
    explanation: 'Au comes from the Latin word "Aurum", meaning shining dawn or gold.',
    points: 10,
    gamified_feedback: { success_quote: 'Golden genius!', hint: 'Latin "Aurum"' },
  },
];

export const FunArcadeHub: React.FC<FunArcadeHubProps> = ({
  userStats,
  onUpdateStats,
  onLaunchFullQuiz,
}) => {
  const [currentMode, setCurrentMode] = useState<ArcadeMode>('hub');

  // Lifelines Inventory
  const [freezeLifelines, setFreezeLifelines] = useState(3);
  const [zap5050Lifelines, setZap5050Lifelines] = useState(3);
  const [hintLifelines, setHintLifelines] = useState(3);

  // Sound toggle
  const [soundOn, setSoundOn] = useState(() => soundFx.enabled);

  // ----------------------------------------------------
  // 1-MINUTE BLITZ STATE
  // ----------------------------------------------------
  const [blitzQuestions] = useState<Question[]>(SAMPLE_BLITZ_QUESTIONS);
  const [blitzIndex, setBlitzIndex] = useState(0);
  const [blitzTimeLeft, setBlitzTimeLeft] = useState(60);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzIsActive, setBlitzIsActive] = useState(false);
  const [blitzFinished, setBlitzFinished] = useState(false);
  const [disabledOptions, setDisabledOptions] = useState<string[]>([]);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [isTimeFrozen, setIsTimeFrozen] = useState(false);

  // Timer loop for blitz
  useEffect(() => {
    let timer: any;
    if (blitzIsActive && blitzTimeLeft > 0 && !isTimeFrozen) {
      timer = setInterval(() => {
        setBlitzTimeLeft((prev) => {
          if (prev <= 1) {
            setBlitzIsActive(false);
            setBlitzFinished(true);
            soundFx.playBombExplode();
            return 0;
          }
          if (prev <= 10) {
            soundFx.playFuseTick(1 - prev / 10);
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [blitzIsActive, blitzTimeLeft, isTimeFrozen]);

  const startBlitz = () => {
    soundFx.play('click');
    setBlitzIndex(0);
    setBlitzTimeLeft(60);
    setBlitzScore(0);
    setBlitzCombo(0);
    setBlitzFinished(false);
    setDisabledOptions([]);
    setActiveHint(null);
    setIsTimeFrozen(false);
    setBlitzIsActive(true);
    setCurrentMode('blitz');
  };

  const handleBlitzAnswer = (selected: string) => {
    const q = blitzQuestions[blitzIndex];
    if (!q) return;

    if (selected === q.correct_answer) {
      const nextCombo = blitzCombo + 1;
      setBlitzCombo(nextCombo);
      soundFx.playCorrect(nextCombo);
      const points = 20 + nextCombo * 5;
      setBlitzScore((prev) => prev + points);
    } else {
      soundFx.playIncorrect(blitzCombo);
      setBlitzCombo(0);
    }

    setDisabledOptions([]);
    setActiveHint(null);

    if (blitzIndex + 1 < blitzQuestions.length) {
      setBlitzIndex((prev) => prev + 1);
    } else {
      setBlitzIsActive(false);
      setBlitzFinished(true);
      soundFx.playVictory();
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
      onUpdateStats({
        xp: userStats.xp + blitzScore + 50,
        totalCorrect: userStats.totalCorrect + blitzQuestions.length,
        quizzesCompleted: userStats.quizzesCompleted + 1,
      });
    }
  };

  // ----------------------------------------------------
  // BOSS BATTLE ARENA STATE
  // ----------------------------------------------------
  const [selectedBoss, setSelectedBoss] = useState<BossProfile>(ARCADE_BOSSES[0]);
  const [bossHp, setBossHp] = useState(ARCADE_BOSSES[0].maxHp);
  const [playerHp, setPlayerHp] = useState(100);
  const [bossQIndex, setBossQIndex] = useState(0);
  const [bossBattleWon, setBossBattleWon] = useState(false);
  const [bossBattleLost, setBossBattleLost] = useState(false);
  const [critDamageMsg, setCritDamageMsg] = useState<string | null>(null);

  const startBossBattle = (boss: BossProfile) => {
    soundFx.playBossWave(boss.name);
    setSelectedBoss(boss);
    setBossHp(boss.maxHp);
    setPlayerHp(100);
    setBossQIndex(0);
    setBossBattleWon(false);
    setBossBattleLost(false);
    setCritDamageMsg(null);
    setDisabledOptions([]);
    setActiveHint(null);
    setCurrentMode('boss');
  };

  const handleBossAnswer = (selected: string) => {
    const q = blitzQuestions[bossQIndex % blitzQuestions.length];
    if (selected === q.correct_answer) {
      // 25 Base Dmg + 10 Crit Chance
      const isCrit = Math.random() > 0.4;
      const dmg = isCrit ? 35 : 25;
      soundFx.playBossHit(isCrit);
      setCritDamageMsg(isCrit ? `⚡ CRITICAL HIT! -${dmg} HP!` : `⚔️ HIT! -${dmg} HP`);
      setTimeout(() => setCritDamageMsg(null), 1200);

      const nextHp = Math.max(0, bossHp - dmg);
      setBossHp(nextHp);

      if (nextHp <= 0) {
        setBossBattleWon(true);
        soundFx.playVictory();
        confetti({ particleCount: 120, spread: 90, origin: { y: 0.5 } });
        onUpdateStats({
          xp: userStats.xp + 250,
          gems: userStats.gems + 25,
          badges: Array.from(new Set([...userStats.badges, 'boss_slayer'])),
        });
        return;
      }
    } else {
      soundFx.playWrong();
      setCritDamageMsg(`💥 ${selectedBoss.name} COUNTERATTACKED! -25 HP`);
      setTimeout(() => setCritDamageMsg(null), 1200);
      const nextPlayerHp = Math.max(0, playerHp - 25);
      setPlayerHp(nextPlayerHp);

      if (nextPlayerHp <= 0) {
        setBossBattleLost(true);
        soundFx.playBombExplode();
        return;
      }
    }

    setDisabledOptions([]);
    setActiveHint(null);
    setBossQIndex((prev) => prev + 1);
  };

  // ----------------------------------------------------
  // SWIPE FLASHCARD DOJO STATE
  // ----------------------------------------------------
  const [fcIndex, setFcIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [masteredCards, setMasteredCards] = useState<number[]>([]);

  const handleFlipCard = () => {
    soundFx.playCardFlip();
    setIsFlipped(!isFlipped);
  };

  const handleCardMastered = () => {
    soundFx.playWordAccepted(6, masteredCards.length + 1);
    setMasteredCards((prev) => [...prev, fcIndex]);
    setIsFlipped(false);
    if (fcIndex + 1 < blitzQuestions.length) {
      setFcIndex((prev) => prev + 1);
    } else {
      confetti({ particleCount: 70, spread: 60 });
    }
  };

  const handleCardReviewLater = () => {
    soundFx.play('click');
    setIsFlipped(false);
    if (fcIndex + 1 < blitzQuestions.length) {
      setFcIndex((prev) => prev + 1);
    } else {
      setFcIndex(0);
    }
  };

  // ----------------------------------------------------
  // DAILY FORTUNE WHEEL STATE
  // ----------------------------------------------------
  const [wheelRotation, setWheelRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelPrize, setWheelPrize] = useState<string | null>(null);

  const spinWheel = () => {
    if (isSpinning) return;
    setIsSpinning(true);
    setWheelPrize(null);
    soundFx.playPowerUp('Wheel');

    const randomAngle = 1440 + Math.floor(Math.random() * 360);
    setWheelRotation((prev) => prev + randomAngle);

    setTimeout(() => {
      setIsSpinning(false);
      const prizes = [
        '+100 Bonus XP & Level Boost',
        '+2 Freeze Time Clocks',
        '+2 50/50 Zap Lifelines',
        '+25 Mascot Gems',
        '+1 Golden Streak Shield',
        '2x XP Surge Multiplier',
      ];
      const win = prizes[Math.floor(Math.random() * prizes.length)];
      setWheelPrize(win);
      soundFx.playLevelUp();
      confetti({ particleCount: 90, spread: 80 });

      // Apply prize
      if (win.includes('XP')) onUpdateStats({ xp: userStats.xp + 100 });
      if (win.includes('Freeze')) setFreezeLifelines((p) => p + 2);
      if (win.includes('50/50')) setZap5050Lifelines((p) => p + 2);
      if (win.includes('Gems')) onUpdateStats({ gems: userStats.gems + 25 });
    }, 3200);
  };

  // ----------------------------------------------------
  // LIFELINE HANDLERS
  // ----------------------------------------------------
  const triggerFreezeTime = () => {
    if (freezeLifelines <= 0 || isTimeFrozen) return;
    setFreezeLifelines((p) => p - 1);
    setIsTimeFrozen(true);
    soundFx.playPowerUp('Time Freeze');
    setTimeout(() => {
      setIsTimeFrozen(false);
    }, 15000);
  };

  const trigger5050 = (currentQ: Question) => {
    if (zap5050Lifelines <= 0 || !currentQ.options || disabledOptions.length > 0) return;
    setZap5050Lifelines((p) => p - 1);
    soundFx.playPowerUp('50/50 Zap');

    const wrong = currentQ.options.filter((opt) => opt !== currentQ.correct_answer);
    // Eliminate 2 random wrong options
    const toEliminate = wrong.sort(() => 0.5 - Math.random()).slice(0, 2);
    setDisabledOptions(toEliminate);
  };

  const triggerHint = (currentQ: Question) => {
    if (hintLifelines <= 0 || activeHint) return;
    setHintLifelines((p) => p - 1);
    soundFx.playHint();
    setActiveHint(currentQ.gamified_feedback?.hint || currentQ.explanation?.slice(0, 75) || 'Review the core syllabus definitions!');
  };

  const toggleSoundMute = () => {
    const next = soundFx.toggleSound();
    setSoundOn(next);
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12">
      {/* Top Arcade Navigation & Lifelines Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl border border-slate-800 shadow-xs text-white">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 bg-amber-400 text-slate-950 rounded-xl flex items-center justify-center font-bold text-xl shadow-xs shrink-0">
            🎮
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white tracking-tight">Quiz Arcade Dojo</h2>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                · Rapid Drills &amp; Boss Battles
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Timed practice sprints, challenge bosses, and quick recall flashcards.
            </p>
          </div>
        </div>

        {/* Lifelines Dock */}
        <div className="flex items-center flex-wrap gap-2 bg-slate-950/70 p-1.5 rounded-xl border border-slate-800 text-white tabular-nums">
          <button
            type="button"
            onClick={triggerFreezeTime}
            disabled={freezeLifelines <= 0 || isTimeFrozen}
            className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              isTimeFrozen ? 'bg-cyan-500 text-slate-950' : 'bg-cyan-950/80 text-cyan-300 hover:bg-cyan-900'
            }`}
            title="Freeze Clock for 15s"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Freeze: {freezeLifelines}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const q = currentMode === 'blitz' ? blitzQuestions[blitzIndex] : blitzQuestions[bossQIndex % blitzQuestions.length];
              if (q) trigger5050(q);
            }}
            disabled={zap5050Lifelines <= 0}
            className="min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-950/80 text-amber-300 hover:bg-amber-900 transition-colors cursor-pointer"
            title="Remove 2 Incorrect Options"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>50/50: {zap5050Lifelines}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const q = currentMode === 'blitz' ? blitzQuestions[blitzIndex] : blitzQuestions[bossQIndex % blitzQuestions.length];
              if (q) triggerHint(q);
            }}
            disabled={hintLifelines <= 0}
            className="min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-950/80 text-purple-300 hover:bg-purple-900 transition-colors cursor-pointer"
            title="Get a Clue"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Hint: {hintLifelines}</span>
          </button>

          <button
            type="button"
            onClick={toggleSoundMute}
            className="min-h-9 min-w-9 p-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer flex items-center justify-center"
            title={soundOn ? 'Sound On' : 'Muted'}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 text-rose-300" />}
          </button>
        </div>
      </div>

      {/* Mode Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'hub' as ArcadeMode, label: 'Arcade Lobby', icon: Sparkles, color: 'text-amber-500' },
          { id: 'blitz' as ArcadeMode, label: '1-Min Blitz', icon: Zap, color: 'text-amber-500' },
          { id: 'boss' as ArcadeMode, label: 'Boss Battle', icon: Sword, color: 'text-rose-500' },
          { id: 'flashcards' as ArcadeMode, label: 'Swipe Dojo', icon: Layers, color: 'text-indigo-500' },
          { id: 'wheel' as ArcadeMode, label: 'Fortune Wheel', icon: RotateCw, color: 'text-purple-500' },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = currentMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode(tab.id);
              }}
              className={`min-h-10 flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                isActive
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-white' : tab.color}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. ARCADE LOBBY VIEW */}
      {currentMode === 'hub' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: 1-Minute Blitz */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center text-xl border border-amber-200 dark:border-amber-800/60">
                ⚡
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">1-Minute Blitz</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                5 rapid-fire questions in 60 seconds. Build combo multipliers and sharpen fast recall.
              </p>
            </div>
            <button
              type="button"
              onClick={startBlitz}
              className="w-full min-h-10 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" /> Play Blitz Now
            </button>
          </div>

          {/* Card 2: Boss Arena */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-xl flex items-center justify-center text-xl border border-rose-200 dark:border-rose-800/60">
                ⚔️
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Boss Battle Arena</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Challenge Dr. Distractor &amp; Chronos. Deplete boss HP with accurate answers to earn rewards.
              </p>
            </div>
            <button
              type="button"
              onClick={() => startBossBattle(ARCADE_BOSSES[0])}
              className="w-full min-h-10 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sword className="w-4 h-4" /> Battle Dr. Distractor
            </button>
          </div>

          {/* Card 3: Swipe Flashcard Dojo */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center text-xl border border-indigo-200 dark:border-indigo-800/60">
                🃏
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Swipe Dojo</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Flip tactile flashcards with one click. Mark mastered concepts or queue items for review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode('flashcards');
              }}
              className="w-full min-h-10 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4" /> Open Swipe Dojo
            </button>
          </div>

          {/* Card 4: Daily Fortune Wheel */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-xl flex items-center justify-center text-xl border border-purple-200 dark:border-purple-800/60">
                🎡
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Fortune Wheel</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Spin the prize wheel to earn Freeze Clocks, 50/50 Zaps, Bonus Gems, and XP!
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode('wheel');
              }}
              className="w-full min-h-10 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-4 h-4" /> Spin the Wheel
            </button>
          </div>
        </div>
      )}

      {/* 2. 1-MINUTE BLITZ GAMEPLAY VIEW */}
      {currentMode === 'blitz' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          {!blitzFinished ? (
            <div className="space-y-6">
              {/* Top HUD */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div
                    className={`px-4 py-2 rounded-xl font-bold text-lg border flex items-center gap-2 tabular-nums ${
                      blitzTimeLeft <= 10
                        ? 'bg-rose-600 text-white border-rose-500'
                        : isTimeFrozen
                        ? 'bg-cyan-500 text-slate-950 border-cyan-600'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>{blitzTimeLeft}s</span>
                    {isTimeFrozen && <span className="text-[11px] uppercase font-bold">Frozen</span>}
                  </div>

                  {blitzCombo >= 2 && (
                    <div className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 text-slate-950 rounded-xl text-xs font-bold tabular-nums">
                      <Flame className="w-4 h-4 fill-current" />
                      <span>{blitzCombo}x Combo</span>
                    </div>
                  )}
                </div>

                <div className="text-right tabular-nums">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Score</div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white">{blitzScore} PTS</div>
                </div>
              </div>

              {/* Question Card */}
              {blitzQuestions[blitzIndex] && (
                <div className="space-y-4">
                  <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider tabular-nums">
                    Question {blitzIndex + 1} of {blitzQuestions.length}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                    {blitzQuestions[blitzIndex].question}
                  </h3>

                  {activeHint && (
                    <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 rounded-xl border border-indigo-200 dark:border-indigo-800 text-xs font-medium flex items-center gap-2 animate-in fade-in">
                      <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>Hint: {activeHint}</span>
                    </div>
                  )}

                  {/* Options Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    {blitzQuestions[blitzIndex].options?.map((opt, i) => {
                      const isDisabled = disabledOptions.includes(opt);
                      return (
                        <button
                          key={i}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleBlitzAnswer(opt)}
                          className={`p-4 rounded-xl border font-semibold text-left text-sm sm:text-base transition-colors cursor-pointer ${
                            isDisabled
                              ? 'opacity-35 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 line-through cursor-not-allowed text-slate-400'
                              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 text-slate-900 dark:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {['A', 'B', 'C', 'D'][i]}
                            </span>
                            <span>{opt}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Blitz Finished Celebration */
            <div className="text-center py-8 space-y-6">
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/60 rounded-2xl flex items-center justify-center text-3xl border border-amber-200 dark:border-amber-800/60 mx-auto">
                🏆
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">Blitz Complete</h3>
                <p className="text-slate-600 dark:text-slate-300 text-sm tabular-nums">
                  You scored <span className="text-amber-600 dark:text-amber-400 font-bold text-lg">{blitzScore} points</span> in 60 seconds!
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={startBlitz}
                  className="min-h-10 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <RotateCw className="w-4 h-4" /> Play Again
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentMode('hub')}
                  className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer transition-colors"
                >
                  Return to Arcade Lobby
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. BOSS BATTLE VIEW */}
      {currentMode === 'boss' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          {/* Boss Header & HP Bars */}
          <div className="rounded-2xl p-6 bg-gradient-to-r from-slate-900 via-rose-950 to-indigo-950 text-white border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-slate-950/70 rounded-xl flex items-center justify-center text-3xl border border-white/20">
                  {selectedBoss.avatar}
                </div>
                <div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white">{selectedBoss.name}</h3>
                  <p className="text-xs text-amber-300 font-medium">{selectedBoss.title}</p>
                </div>
              </div>

              {/* Boss Select Switcher */}
              <div className="flex gap-1.5 flex-wrap">
                {ARCADE_BOSSES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => startBossBattle(b)}
                    className={`min-h-9 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedBoss.id === b.id
                        ? 'bg-amber-400 text-slate-950 border-amber-400'
                        : 'bg-slate-950/50 text-white border-white/20 hover:bg-slate-950/80'
                    }`}
                  >
                    {b.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Boss HP Bar */}
            <div className="space-y-1 tabular-nums">
              <div className="flex justify-between text-xs font-semibold uppercase tracking-wider">
                <span>Boss Health</span>
                <span>{bossHp} / {selectedBoss.maxHp} HP</span>
              </div>
              <div className="w-full h-3.5 bg-slate-950/70 rounded-full border border-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-rose-400 rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(0, (bossHp / selectedBoss.maxHp) * 100)}%` }}
                />
              </div>
            </div>

            {/* Player HP Bar */}
            <div className="space-y-1 tabular-nums">
              <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <span>Your Health</span>
                <span>{playerHp} / 100 HP</span>
              </div>
              <div className="w-full h-3 bg-slate-950/70 rounded-full border border-emerald-400/25 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(0, playerHp)}%` }}
                />
              </div>
            </div>

            {critDamageMsg && (
              <div className="text-center font-bold text-sm sm:text-base text-amber-300 tracking-wide">
                {critDamageMsg}
              </div>
            )}
          </div>

          {/* Battle Logic */}
          {!bossBattleWon && !bossBattleLost ? (
            <div className="space-y-4">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Answer accurately to deal damage
              </div>

              {blitzQuestions[bossQIndex % blitzQuestions.length] && (
                <div className="space-y-4">
                  <h4 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    {blitzQuestions[bossQIndex % blitzQuestions.length].question}
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {blitzQuestions[bossQIndex % blitzQuestions.length].options?.map((opt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleBossAnswer(opt)}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-indigo-500 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 font-semibold text-left text-sm text-slate-900 dark:text-white transition-colors cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : bossBattleWon ? (
            <div className="text-center py-8 space-y-4">
              <div className="text-4xl">👑</div>
              <h3 className="text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">Victory! Boss Defeated</h3>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 italic">
                &ldquo;{selectedBoss.defeatQuote}&rdquo;
              </p>
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/60 max-w-sm mx-auto font-semibold text-xs text-amber-900 dark:text-amber-200 tabular-nums">
                Reward: 250 XP · 25 Gems · &ldquo;Boss Slayer&rdquo; Badge
              </div>
              <button
                type="button"
                onClick={() => startBossBattle(selectedBoss)}
                className="min-h-10 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm rounded-xl cursor-pointer transition-colors"
              >
                Fight Another Boss
              </button>
            </div>
          ) : (
            <div className="text-center py-8 space-y-4">
              <div className="text-4xl">💀</div>
              <h3 className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400">Defeated by {selectedBoss.name}</h3>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 italic">
                &ldquo;{selectedBoss.taunt}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => startBossBattle(selectedBoss)}
                className="min-h-10 px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs sm:text-sm rounded-xl cursor-pointer transition-colors"
              >
                Retry Battle
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4. SWIPE FLASHCARD DOJO VIEW */}
      {currentMode === 'flashcards' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 text-center">
          <div className="flex items-center justify-between tabular-nums">
            <span className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Card {fcIndex + 1} of {blitzQuestions.length}
            </span>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Mastered: {masteredCards.length}
            </span>
          </div>

          {/* 3D Flip Card */}
          <div
            onClick={handleFlipCard}
            className="w-full max-w-md mx-auto min-h-64 p-8 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs flex flex-col justify-between cursor-pointer transition-colors"
          >
            <div className="text-right text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isFlipped ? 'Revealed Answer' : 'Click to Flip'}
            </div>

            <div className="my-auto space-y-3">
              {!isFlipped ? (
                <h4 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                  {blitzQuestions[fcIndex]?.question}
                </h4>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                    Correct Answer
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-white">
                    {blitzQuestions[fcIndex]?.correct_answer}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {blitzQuestions[fcIndex]?.explanation}
                  </p>
                </div>
              )}
            </div>

            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
              <RotateCw className="w-3.5 h-3.5" /> Tap card to flip
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleCardReviewLater}
              className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-2 cursor-pointer transition-colors text-xs sm:text-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Review Again
            </button>
            <button
              type="button"
              onClick={handleCardMastered}
              className="min-h-10 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-colors text-xs sm:text-sm"
            >
              <CheckCircle2 className="w-4 h-4" /> Got It · Mastered <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 5. DAILY FORTUNE WHEEL VIEW */}
      {currentMode === 'wheel' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs text-center space-y-6">
          <div className="space-y-1">
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Daily Fortune Wheel</h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spin once daily to unlock lifelines, boosts, and bonus XP!
            </p>
          </div>

          {/* Visual Rotating Wheel Graphic */}
          <div className="relative w-64 h-64 mx-auto flex items-center justify-center">
            <div className="absolute -top-3 z-20 text-2xl text-rose-600">
              ▼
            </div>

            <div
              className="w-full h-full rounded-full border-4 border-slate-900 dark:border-slate-700 shadow-lg transition-transform duration-3000 ease-out flex items-center justify-center overflow-hidden"
              style={{
                transform: `rotate(${wheelRotation}deg)`,
                background:
                  'conic-gradient(#f59e0b 0deg 60deg, #3b82f6 60deg 120deg, #10b981 120deg 180deg, #8b5cf6 180deg 240deg, #ec4899 240deg 300deg, #ef4444 300deg 360deg)',
              }}
            >
              <div className="w-16 h-16 rounded-full bg-slate-950 text-amber-300 flex items-center justify-center font-bold text-xs border-2 border-white/80 shadow-inner">
                SPIN
              </div>
            </div>
          </div>

          {wheelPrize && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/60 max-w-sm mx-auto font-semibold text-sm text-amber-900 dark:text-amber-200">
              🎉 Won: {wheelPrize}
            </div>
          )}

          <button
            type="button"
            onClick={spinWheel}
            disabled={isSpinning}
            className="min-h-11 px-7 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSpinning ? 'Spinning...' : 'Spin the Wheel'}
          </button>
        </div>
      )}
    </div>
  );
};
