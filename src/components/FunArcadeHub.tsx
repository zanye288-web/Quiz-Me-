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
  Users,
  Gauge,
  Keyboard,
  Infinity as InfinityIcon,
  Timer,
  Compass,
  Crown,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundFx } from '../utils/audio';
import { QuizResponse, Question, UserStats } from '../types/quiz';
import {
  applyVersusAnswer,
  buildVersusDeck,
  computeVersusLiveComparison,
  createVersusPlayerState,
  determineVersusWinner,
  VersusDeckCategory,
  VersusPlayerId,
  VersusPlayerState,
} from '../utils/versusEngine';
import { EndlessModeView } from './arcade/EndlessModeView';
import { BossBattleView } from './arcade/BossBattleView';
import { SpeedrunModeView } from './arcade/SpeedrunModeView';
import { TreasureHuntView } from './arcade/TreasureHuntView';
import { LastStudentStandingView } from './arcade/LastStudentStandingView';
import { QuizMeIcon } from './icons/QuizMeIcons';

interface FunArcadeHubProps {
  userStats: UserStats;
  onUpdateStats: (newStats: Partial<UserStats>) => void;
  onLaunchFullQuiz: (quiz: QuizResponse) => void;
}

type ArcadeMode =
  | 'hub'
  | 'endless'
  | 'boss'
  | 'speedrun'
  | 'treasure_hunt'
  | 'last_standing'
  | 'versus'
  | 'blitz'
  | 'flashcards'
  | 'wheel';

// Expanded curated instant questions for Blitz, Boss Battle, and Swipe Dojo
export const SAMPLE_BLITZ_QUESTIONS: Question[] = [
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
  {
    id: 106,
    type: 'multiple_choice',
    question: 'Which blood cells are primarily responsible for transporting oxygen from the lungs?',
    options: ['Erythrocytes (Red Blood Cells)', 'Leukocytes', 'Platelets', 'Neurons'],
    correct_answer: 'Erythrocytes (Red Blood Cells)',
    explanation: 'Red blood cells contain hemoglobin, which binds reversibly to oxygen.',
    points: 10,
    gamified_feedback: { success_quote: 'Hematology hero!', hint: 'Contains hemoglobin' },
  },
  {
    id: 107,
    type: 'multiple_choice',
    question: 'What is the derivative of f(x) = 3x² with respect to x?',
    options: ['6x', '3x', '6x²', 'x³'],
    correct_answer: '6x',
    explanation: 'By the power rule d/dx(axⁿ) = n·axⁿ⁻¹, so 2 × 3x¹ = 6x.',
    points: 10,
    gamified_feedback: { success_quote: 'Calculus sharp!', hint: 'Bring down the exponent 2' },
  },
  {
    id: 108,
    type: 'multiple_choice',
    question: 'Which planet in our solar system rotates on its side at an axial tilt near 98°?',
    options: ['Uranus', 'Neptune', 'Saturn', 'Mars'],
    correct_answer: 'Uranus',
    explanation: 'Uranus has an extreme axial tilt of roughly 98 degrees, causing sideways seasons.',
    points: 10,
    gamified_feedback: { success_quote: 'Orbit navigator!', hint: 'Ice giant right before Neptune' },
  },
  {
    id: 109,
    type: 'multiple_choice',
    question: 'In economics, what occurs when quantity demanded exceeds quantity supplied at a given price?',
    options: ['Shortage (Excess Demand)', 'Market Surplus', 'Price Floor', 'Equilibrium'],
    correct_answer: 'Shortage (Excess Demand)',
    explanation: 'When buyers want more units than sellers supply at that price, a shortage arises.',
    points: 10,
    gamified_feedback: { success_quote: 'Market strategist!', hint: 'Too many buyers for limited stock' },
  },
  {
    id: 110,
    type: 'multiple_choice',
    question: 'What is the SI unit of electrical resistance?',
    options: ['Ohm (Ω)', 'Volt (V)', 'Ampere (A)', 'Watt (W)'],
    correct_answer: 'Ohm (Ω)',
    explanation: 'Electrical resistance is measured in Ohms, named after Georg Simon Ohm.',
    points: 10,
    gamified_feedback: { success_quote: 'Circuit commander!', hint: 'Ohm’s Law: V = IR' },
  },
  {
    id: 111,
    type: 'multiple_choice',
    question: 'Which literary device attributes human emotions or traits to non-human objects?',
    options: ['Personification', 'Alliteration', 'Oxymoron', 'Onomatopoeia'],
    correct_answer: 'Personification',
    explanation: 'Personification gives human qualities to animals, ideas, or inanimate objects.',
    points: 10,
    gamified_feedback: { success_quote: 'Literary virtuoso!', hint: 'Think "person"' },
  },
  {
    id: 112,
    type: 'multiple_choice',
    question: 'Which process moves water molecules across a semipermeable membrane from low to high solute concentration?',
    options: ['Osmosis', 'Endocytosis', 'Transpiration', 'Fermentation'],
    correct_answer: 'Osmosis',
    explanation: 'Osmosis is passive solvent movement across a selectively permeable membrane.',
    points: 10,
    gamified_feedback: { success_quote: 'Membrane master!', hint: 'Passive diffusion of water' },
  },
  {
    id: 113,
    type: 'multiple_choice',
    question: 'What is the time complexity of binary search on a sorted array of N items?',
    options: ['O(log N)', 'O(N²)', 'O(N)', 'O(1)'],
    correct_answer: 'O(log N)',
    explanation: 'Binary search halves the remaining search space on every comparison.',
    points: 10,
    gamified_feedback: { success_quote: 'Algorithm ace!', hint: 'Halving each step' },
  },
  {
    id: 114,
    type: 'multiple_choice',
    question: 'Which treaty formally ended World War I in 1919?',
    options: ['Treaty of Versailles', 'Peace of Westphalia', 'Treaty of Ghent', 'Magna Carta'],
    correct_answer: 'Treaty of Versailles',
    explanation: 'Signed at the Palace of Versailles in June 1919, it formally concluded WWI.',
    points: 10,
    gamified_feedback: { success_quote: 'History scholar!', hint: 'French royal palace' },
  },
  {
    id: 115,
    type: 'multiple_choice',
    question: 'What is the pH of pure neutral water at 25 °C?',
    options: ['7.0', '1.0', '5.5', '14.0'],
    correct_answer: '7.0',
    explanation: 'At 25 °C, pure water has equal H⁺ and OH⁻ concentrations of 10⁻⁷ M, giving pH 7.0.',
    points: 10,
    gamified_feedback: { success_quote: 'Acid-base pro!', hint: 'Dead center of the 0–14 scale' },
  },
  {
    id: 116,
    type: 'multiple_choice',
    question: 'If two angles in a Euclidean triangle measure 45° and 75°, what is the third angle?',
    options: ['60°', '50°', '70°', '80°'],
    correct_answer: '60°',
    explanation: 'Interior angles of a Euclidean triangle sum to 180°: 180 - (45 + 75) = 60°.',
    points: 10,
    gamified_feedback: { success_quote: 'Geometry wizard!', hint: 'Sum to 180°' },
  },
];

export const FORTUNE_WHEEL_PRIZES = [
  { label: '+100 XP', full: '+100 Bonus XP & Level Boost', color: '#f59e0b' },
  { label: '+2 Freeze', full: '+2 Freeze Time Clocks', color: '#3b82f6' },
  { label: '+2 50/50', full: '+2 50/50 Zap Lifelines', color: '#10b981' },
  { label: '+25 Gems', full: '+25 Mascot Gems', color: '#8b5cf6' },
  { label: '+1 Shield', full: '+1 Golden Streak Shield', color: '#ec4899' },
  { label: '2x Surge', full: '2x XP Surge Multiplier', color: '#ef4444' },
];

export function resolveFortuneWheelPrizeIndex(totalRotationDeg: number): number {
  const normalized = ((totalRotationDeg % 360) + 360) % 360;
  // Pointer is at the top (0 deg), conic slices run clockwise 0-60, 60-120, ...
  const pointerOffset = (360 - normalized) % 360;
  return Math.floor(pointerOffset / 60) % FORTUNE_WHEEL_PRIZES.length;
}

export const FunArcadeHub: React.FC<FunArcadeHubProps> = ({
  userStats,
  onUpdateStats,
  onLaunchFullQuiz,
}) => {
  const [currentMode, setCurrentMode] = useState<ArcadeMode>('hub');

  // Lifelines Inventory & Fortune Wheel Buffs
  const [freezeLifelines, setFreezeLifelines] = useState(3);
  const [zap5050Lifelines, setZap5050Lifelines] = useState(3);
  const [hintLifelines, setHintLifelines] = useState(3);
  const [arcadeShieldCount, setArcadeShieldCount] = useState(0);
  const [xpSurgeActive, setXpSurgeActive] = useState(false);

  // Sound toggle
  const [soundOn, setSoundOn] = useState(() => soundFx.enabled);

  // ----------------------------------------------------
  // 1-MINUTE BLITZ STATE
  // ----------------------------------------------------
  const [blitzQuestions, setBlitzQuestions] = useState<Question[]>(() => SAMPLE_BLITZ_QUESTIONS.slice(0, 10));
  const [blitzIndex, setBlitzIndex] = useState(0);
  const [blitzTimeLeft, setBlitzTimeLeft] = useState(60);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzCorrectCount, setBlitzCorrectCount] = useState(0);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzIsActive, setBlitzIsActive] = useState(false);
  const [blitzFinished, setBlitzFinished] = useState(false);
  const [disabledOptions, setDisabledOptions] = useState<string[]>([]);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const [isTimeFrozen, setIsTimeFrozen] = useState(false);

  const spinTimeoutRef = useRef<number | null>(null);
  const freezeTimeoutRef = useRef<number | null>(null);
  const critTimeoutRef = useRef<number | null>(null);
  const blitzStatsRef = useRef({ score: 0, correct: 0, total: 0 });
  const userStatsRef = useRef(userStats);
  userStatsRef.current = userStats;
  const xpSurgeRef = useRef(xpSurgeActive);
  xpSurgeRef.current = xpSurgeActive;

  // ----------------------------------------------------
  // SIMULTANEOUS SPLIT-SCREEN VERSUS MODE STATE
  // ----------------------------------------------------
  const [versusPhase, setVersusPhase] = useState<'setup' | 'playing' | 'finished'>('setup');
  const [versusP1Name, setVersusP1Name] = useState('Player 1');
  const [versusP2Name, setVersusP2Name] = useState('Player 2');
  const [versusDeckCategory, setVersusDeckCategory] = useState<VersusDeckCategory>('all');
  const [versusQuestionCount, setVersusQuestionCount] = useState<5 | 8 | 10>(8);
  const [versusQuestions, setVersusQuestions] = useState<Question[]>(() =>
    SAMPLE_BLITZ_QUESTIONS.slice(0, 8)
  );
  const [versusP1, setVersusP1] = useState<VersusPlayerState>(() =>
    createVersusPlayerState('p1', 'Player 1', Date.now())
  );
  const [versusP2, setVersusP2] = useState<VersusPlayerState>(() =>
    createVersusPlayerState('p2', 'Player 2', Date.now())
  );
  const [versusMatchStartMs, setVersusMatchStartMs] = useState<number>(() => Date.now());
  const [versusElapsedMs, setVersusElapsedMs] = useState<number>(0);
  const versusXpAwardedRef = useRef(false);

  const versusQuestionsRef = useRef(versusQuestions);
  versusQuestionsRef.current = versusQuestions;

  useEffect(() => {
    return () => {
      if (spinTimeoutRef.current) window.clearTimeout(spinTimeoutRef.current);
      if (freezeTimeoutRef.current) window.clearTimeout(freezeTimeoutRef.current);
      if (critTimeoutRef.current) window.clearTimeout(critTimeoutRef.current);
    };
  }, []);

  // Timer loop for blitz
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (blitzIsActive && blitzTimeLeft > 0 && !isTimeFrozen) {
      timer = setInterval(() => {
        setBlitzTimeLeft((prev) => {
          if (prev <= 1) {
            return 0;
          }
          if (prev <= 10) {
            soundFx.playFuseTick(1 - prev / 10);
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [blitzIsActive, blitzTimeLeft, isTimeFrozen]);

  // Finalize Blitz cleanly if the countdown hits 0
  useEffect(() => {
    if (!blitzIsActive || blitzTimeLeft > 0) return;
    setBlitzIsActive(false);
    setBlitzFinished(true);
    soundFx.playBombExplode();
    const { score, correct } = blitzStatsRef.current;
    if (score > 0 || correct > 0) {
      const earnedXp = xpSurgeRef.current ? score * 2 : score;
      if (xpSurgeRef.current) setXpSurgeActive(false);
      onUpdateStats({
        xp: userStatsRef.current.xp + earnedXp,
        totalCorrect: userStatsRef.current.totalCorrect + correct,
        quizzesCompleted: userStatsRef.current.quizzesCompleted + 1,
      });
    }
  }, [blitzIsActive, blitzTimeLeft, onUpdateStats]);

  const startBlitz = () => {
    soundFx.play('click');
    const shuffled = [...SAMPLE_BLITZ_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 10);
    setBlitzQuestions(shuffled);
    setBlitzIndex(0);
    setBlitzTimeLeft(60);
    setBlitzScore(0);
    setBlitzCorrectCount(0);
    blitzStatsRef.current = { score: 0, correct: 0, total: shuffled.length };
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
    if (!q || !blitzIsActive) return;

    const isRight = selected === q.correct_answer;
    let nextScore = blitzScore;
    let nextCorrect = blitzCorrectCount;

    if (isRight) {
      const nextCombo = blitzCombo + 1;
      setBlitzCombo(nextCombo);
      soundFx.playCorrect(nextCombo);
      const points = 20 + nextCombo * 5;
      nextScore = blitzScore + points;
      nextCorrect = blitzCorrectCount + 1;
      setBlitzScore(nextScore);
      setBlitzCorrectCount(nextCorrect);
    } else {
      soundFx.playIncorrect(blitzCombo);
      setBlitzCombo(0);
    }

    blitzStatsRef.current = { score: nextScore, correct: nextCorrect, total: blitzQuestions.length };
    setDisabledOptions([]);
    setActiveHint(null);

    if (blitzIndex + 1 < blitzQuestions.length) {
      setBlitzIndex((prev) => prev + 1);
    } else {
      setBlitzIsActive(false);
      setBlitzFinished(true);
      soundFx.playVictory();
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
      const completionBonus = nextCorrect > 0 ? 50 : 0;
      const baseXp = nextScore + completionBonus;
      const finalXp = xpSurgeActive ? baseXp * 2 : baseXp;
      if (xpSurgeActive) setXpSurgeActive(false);
      onUpdateStats({
        xp: userStats.xp + finalXp,
        totalCorrect: userStats.totalCorrect + nextCorrect,
        quizzesCompleted: userStats.quizzesCompleted + 1,
      });
    }
  };

  // ----------------------------------------------------
  // VERSUS MODE HANDLERS & SIMULTANEOUS LOOP
  // ----------------------------------------------------
  const startVersusMatch = () => {
    soundFx.play('click');
    const deck = buildVersusDeck(SAMPLE_BLITZ_QUESTIONS, versusDeckCategory, versusQuestionCount);
    const nowMs = Date.now();
    versusXpAwardedRef.current = false;
    setVersusQuestions(deck);
    setVersusP1(createVersusPlayerState('p1', versusP1Name, nowMs));
    setVersusP2(createVersusPlayerState('p2', versusP2Name, nowMs));
    setVersusMatchStartMs(nowMs);
    setVersusElapsedMs(0);
    setVersusPhase('playing');
    setCurrentMode('versus');
  };

  const handleVersusAnswer = (playerId: VersusPlayerId, selectedOption: string) => {
    if (versusPhase !== 'playing') return;
    const nowMs = Date.now();
    const deck = versusQuestionsRef.current;

    if (playerId === 'p1') {
      setVersusP1((prev) => {
        const q = deck[prev.currentIndex];
        if (!q || prev.finishedAtMs !== null) return prev;
        const next = applyVersusAnswer(prev, q, selectedOption, deck.length, nowMs);
        if (next.lastFeedback?.isCorrect) soundFx.playCorrect(next.combo);
        else soundFx.playIncorrect(prev.combo);
        return next;
      });
    } else {
      setVersusP2((prev) => {
        const q = deck[prev.currentIndex];
        if (!q || prev.finishedAtMs !== null) return prev;
        const next = applyVersusAnswer(prev, q, selectedOption, deck.length, nowMs);
        if (next.lastFeedback?.isCorrect) soundFx.playCorrect(next.combo);
        else soundFx.playIncorrect(prev.combo);
        return next;
      });
    }
  };

  // Live stopwatch ticking during active Versus match
  useEffect(() => {
    if (currentMode !== 'versus' || versusPhase !== 'playing') return;
    const timer = window.setInterval(() => {
      setVersusElapsedMs(Date.now() - versusMatchStartMs);
    }, 100);
    return () => window.clearInterval(timer);
  }, [currentMode, versusPhase, versusMatchStartMs]);

  // Complete Versus match automatically when both players finish all questions
  useEffect(() => {
    if (currentMode !== 'versus' || versusPhase !== 'playing') return;
    if (versusP1.finishedAtMs !== null && versusP2.finishedAtMs !== null) {
      setVersusElapsedMs(
        Math.max(versusP1.finishedAtMs, versusP2.finishedAtMs) - versusMatchStartMs
      );
      setVersusPhase('finished');
      soundFx.playVictory();
      confetti({ particleCount: 95, spread: 80, origin: { y: 0.55 } });

      if (!versusXpAwardedRef.current) {
        versusXpAwardedRef.current = true;
        const baseXp = Math.max(40, Math.round((versusP1.score + versusP2.score) / 25));
        const earnedXp = xpSurgeRef.current ? baseXp * 2 : baseXp;
        if (xpSurgeRef.current) setXpSurgeActive(false);
        onUpdateStats({
          xp: userStatsRef.current.xp + earnedXp,
          totalCorrect:
            userStatsRef.current.totalCorrect + versusP1.correctCount + versusP2.correctCount,
          quizzesCompleted: userStatsRef.current.quizzesCompleted + 1,
        });
      }
    }
  }, [
    currentMode,
    versusPhase,
    versusP1.finishedAtMs,
    versusP2.finishedAtMs,
    versusP1.score,
    versusP2.score,
    versusP1.correctCount,
    versusP2.correctCount,
    versusMatchStartMs,
    onUpdateStats,
  ]);

  // Simultaneous dual-keyboard bindings: P1 (1-4 / Q-W-E-R), P2 (7-0 / U-I-O-P)
  const versusStateRef = useRef({ p1: versusP1, p2: versusP2 });
  versusStateRef.current = { p1: versusP1, p2: versusP2 };

  useEffect(() => {
    if (currentMode !== 'versus' || versusPhase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const p1Map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3, q: 0, w: 1, e: 2, r: 3 };
      const p2Map: Record<string, number> = { '7': 0, '8': 1, '9': 2, '0': 3, u: 0, i: 1, o: 2, p: 3 };

      if (key in p1Map) {
        const idx = p1Map[key];
        const q = versusQuestionsRef.current[versusStateRef.current.p1.currentIndex];
        const opt = q?.options?.[idx];
        if (opt) {
          e.preventDefault();
          handleVersusAnswer('p1', opt);
        }
      } else if (key in p2Map) {
        const idx = p2Map[key];
        const q = versusQuestionsRef.current[versusStateRef.current.p2.currentIndex];
        const opt = q?.options?.[idx];
        if (opt) {
          e.preventDefault();
          handleVersusAnswer('p2', opt);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentMode, versusPhase]);

  // Boss Battle state is self-contained inside BossBattleView

  // ----------------------------------------------------
  // SWIPE FLASHCARD DOJO STATE
  // ----------------------------------------------------
  const [fcIndex, setFcIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [masteredCards, setMasteredCards] = useState<number[]>([]);
  const dojoDeck = SAMPLE_BLITZ_QUESTIONS;
  const allDojoMastered = masteredCards.length >= dojoDeck.length;

  const handleFlipCard = () => {
    soundFx.playCardFlip();
    setIsFlipped(!isFlipped);
  };

  const handleCardMastered = () => {
    soundFx.playWordAccepted(6, masteredCards.length + 1);
    setMasteredCards((prev) => (prev.includes(fcIndex) ? prev : [...prev, fcIndex]));
    setIsFlipped(false);
    if (fcIndex + 1 < dojoDeck.length) {
      setFcIndex((prev) => prev + 1);
    } else {
      confetti({ particleCount: 70, spread: 60 });
    }
  };

  const handleCardReviewLater = () => {
    soundFx.play('click');
    setIsFlipped(false);
    if (fcIndex + 1 < dojoDeck.length) {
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
    const nextRotation = wheelRotation + randomAngle;
    setWheelRotation(nextRotation);

    if (spinTimeoutRef.current) window.clearTimeout(spinTimeoutRef.current);
    spinTimeoutRef.current = window.setTimeout(() => {
      setIsSpinning(false);
      const prizeIdx = resolveFortuneWheelPrizeIndex(nextRotation);
      const won = FORTUNE_WHEEL_PRIZES[prizeIdx] || FORTUNE_WHEEL_PRIZES[0];
      setWheelPrize(won.full);
      soundFx.playLevelUp();
      confetti({ particleCount: 90, spread: 80 });

      // Apply all 6 fortune wheel prizes genuinely
      if (won.full.includes('+100 Bonus XP')) {
        onUpdateStats({ xp: userStatsRef.current.xp + 100 });
      } else if (won.full.includes('Freeze')) {
        setFreezeLifelines((p) => p + 2);
      } else if (won.full.includes('50/50')) {
        setZap5050Lifelines((p) => p + 2);
      } else if (won.full.includes('Gems')) {
        onUpdateStats({ gems: userStatsRef.current.gems + 25 });
      } else if (won.full.includes('Shield')) {
        setArcadeShieldCount((p) => p + 1);
      } else if (won.full.includes('Surge')) {
        setXpSurgeActive(true);
      }
    }, 3200);
  };

  // ----------------------------------------------------
  // LIFELINE HANDLERS
  // ----------------------------------------------------
  const canUseFreeze = currentMode === 'blitz' && blitzIsActive;
  const canUseQuestionLifelines = currentMode === 'blitz' && blitzIsActive;

  const triggerFreezeTime = () => {
    if (!canUseFreeze || freezeLifelines <= 0 || isTimeFrozen) return;
    setFreezeLifelines((p) => p - 1);
    setIsTimeFrozen(true);
    soundFx.playPowerUp('Time Freeze');
    if (freezeTimeoutRef.current) window.clearTimeout(freezeTimeoutRef.current);
    freezeTimeoutRef.current = window.setTimeout(() => {
      setIsTimeFrozen(false);
    }, 15000);
  };

  const trigger5050 = (currentQ: Question) => {
    if (!canUseQuestionLifelines || zap5050Lifelines <= 0 || !currentQ.options || disabledOptions.length > 0) return;
    setZap5050Lifelines((p) => p - 1);
    soundFx.playPowerUp('50/50 Zap');

    const wrong = currentQ.options.filter((opt) => opt !== currentQ.correct_answer);
    const toEliminate = [...wrong].sort(() => 0.5 - Math.random()).slice(0, 2);
    setDisabledOptions(toEliminate);
  };

  const triggerHint = (currentQ: Question) => {
    if (!canUseQuestionLifelines || hintLifelines <= 0 || activeHint) return;
    setHintLifelines((p) => p - 1);
    soundFx.playHint();
    setActiveHint(currentQ.gamified_feedback?.hint || currentQ.explanation?.slice(0, 75) || 'Review the core syllabus definitions!');
  };

  const toggleSoundMute = () => {
    const next = soundFx.toggleSound();
    setSoundOn(next);
  };

  return (
    <div className="w-full max-w-7xl mx-auto py-1 sm:py-2 space-y-6 pb-12">
      {/* Top Arcade Navigation & Lifelines Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs text-slate-900 dark:text-white">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 bg-amber-400 text-slate-950 rounded-xl flex items-center justify-center shadow-xs shrink-0">
            <QuizMeIcon name="gamepad" className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">Quiz Arcade Dojo</h2>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                · Rapid Drills &amp; Boss Battles
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Timed practice sprints, challenge bosses, and quick recall flashcards.
            </p>
          </div>
        </div>

        {/* Lifelines Dock */}
        <div className="flex items-center flex-wrap gap-2 bg-slate-100 dark:bg-slate-950/70 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white tabular-nums">
          {arcadeShieldCount > 0 && (
            <span className="min-h-9 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-pink-50 dark:bg-pink-950/80 text-pink-800 dark:text-pink-300 border border-pink-200 dark:border-pink-700/60">
              <Shield className="w-3.5 h-3.5" />
              <span>Shields: {arcadeShieldCount}</span>
            </span>
          )}
          {xpSurgeActive && (
            <span className="min-h-9 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 text-slate-950">
              <Zap className="w-3.5 h-3.5" />
              <span>2x XP Ready</span>
            </span>
          )}

          <button
            type="button"
            onClick={triggerFreezeTime}
            disabled={!canUseFreeze || freezeLifelines <= 0 || isTimeFrozen}
            className={`min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isTimeFrozen
                ? 'bg-cyan-500 text-slate-950 border-cyan-600'
                : 'bg-cyan-50 dark:bg-cyan-950/80 text-cyan-900 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800 hover:bg-cyan-100 dark:hover:bg-cyan-900'
            }`}
            title={canUseFreeze ? 'Freeze Blitz Clock for 15s' : 'Available during active 1-Min Blitz'}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Freeze: {freezeLifelines}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const q = currentMode === 'blitz' ? blitzQuestions[blitzIndex] : undefined;
              if (q) trigger5050(q);
            }}
            disabled={!canUseQuestionLifelines || zap5050Lifelines <= 0 || disabledOptions.length > 0}
            className="min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/80 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            title={canUseQuestionLifelines ? 'Remove 2 Incorrect Options' : 'Available during active 1-Min Blitz (or inside Endless & Boss Arena)'}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>50/50: {zap5050Lifelines}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const q = currentMode === 'blitz' ? blitzQuestions[blitzIndex] : undefined;
              if (q) triggerHint(q);
            }}
            disabled={!canUseQuestionLifelines || hintLifelines <= 0 || Boolean(activeHint)}
            className="min-h-9 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-50 dark:bg-purple-950/80 text-purple-900 dark:text-purple-300 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            title={canUseQuestionLifelines ? 'Get a Clue' : 'Available during active 1-Min Blitz (or inside Endless & Boss Arena)'}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Hint: {hintLifelines}</span>
          </button>

          <button
            type="button"
            onClick={toggleSoundMute}
            className="min-h-9 min-w-9 p-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-800 dark:text-white border border-slate-200 dark:border-white/15 transition-colors cursor-pointer flex items-center justify-center"
            title={soundOn ? 'Sound On' : 'Muted'}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300" /> : <VolumeX className="w-4 h-4 text-rose-600 dark:text-rose-300" />}
          </button>
        </div>
      </div>

      {/* Mode Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'hub' as ArcadeMode, label: 'Arcade Lobby', icon: Sparkles, color: 'text-amber-500' },
          { id: 'endless' as ArcadeMode, label: 'Endless Mode', icon: InfinityIcon, color: 'text-amber-500' },
          { id: 'boss' as ArcadeMode, label: 'Boss Battle', icon: Sword, color: 'text-rose-500' },
          { id: 'speedrun' as ArcadeMode, label: 'Speedrun', icon: Timer, color: 'text-cyan-500' },
          { id: 'treasure_hunt' as ArcadeMode, label: 'Treasure Hunt', icon: Compass, color: 'text-emerald-500' },
          { id: 'last_standing' as ArcadeMode, label: 'Last Standing', icon: Crown, color: 'text-rose-500' },
          { id: 'versus' as ArcadeMode, label: 'Versus 1v1', icon: Users, color: 'text-indigo-500' },
          { id: 'blitz' as ArcadeMode, label: '1-Min Blitz', icon: Zap, color: 'text-amber-500' },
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
              className={`min-h-10 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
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

      {/* 1. ARCADE LOBBY VIEW (Balanced 3x3 Grid) */}
      {currentMode === 'hub' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Card 1: Endless Mode */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center border border-amber-200 dark:border-amber-800/60">
                <QuizMeIcon name="infinity" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Endless Mode</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Answer increasingly difficult questions from Beginner to Expert. Every right answer takes you higher — one mistake can end your run!
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode('endless');
              }}
              className="w-full min-h-10 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <InfinityIcon className="w-4 h-4" /> Enter Endless Tower
            </button>
          </div>

          {/* Card 2: Boss Battle */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-xl flex items-center justify-center border border-rose-200 dark:border-rose-800/60">
                <QuizMeIcon name="sword" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Boss Battle</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Fight 5 educational bosses! Exploit subject weaknesses and 3x combos for massive damage — misses invite devastating counterattacks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode('boss');
              }}
              className="w-full min-h-10 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sword className="w-4 h-4" /> Enter Boss Arena
            </button>
          </div>

          {/* Card 3: Speedrun Mode */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-cyan-100 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 rounded-xl flex items-center justify-center border border-cyan-200 dark:border-cyan-800/60">
                <QuizMeIcon name="timer" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Speedrun Mode</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Complete sprints as quickly as possible with live split timers and compare your final adjusted times on the Speedrun Leaderboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode('speedrun');
              }}
              className="w-full min-h-10 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Timer className="w-4 h-4" /> Race the Clock
            </button>
          </div>

          {/* Card 4: Treasure Hunt */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center border border-emerald-200 dark:border-emerald-800/60">
                <QuizMeIcon name="compass" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Treasure Hunt</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Solve questions to unlock Bronze, Silver &amp; Gold keys, open locked chests, discover rare relics, and explore 3 educational maps.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode('treasure_hunt');
              }}
              className="w-full min-h-10 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4" /> Explore Maps
            </button>
          </div>

          {/* Card 5: Last Student Standing */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-xl flex items-center justify-center border border-rose-200 dark:border-rose-800/60">
                <QuizMeIcon name="crown" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Last Student Standing</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Up to 12 players compete round by round. Wrong answers eliminate contenders immediately until only one survivor remains!
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setCurrentMode('last_standing');
              }}
              className="w-full min-h-10 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crown className="w-4 h-4" /> Join Royale Lobby
            </button>
          </div>

          {/* Card 6: Split-Screen Versus Mode */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center border border-indigo-200 dark:border-indigo-800/60">
                <QuizMeIcon name="bolt" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Split-Screen Versus</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Two players race the same quiz simultaneously side-by-side with live progress, speed, and combo tracking.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setVersusPhase('setup');
                setCurrentMode('versus');
              }}
              className="w-full min-h-10 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4" /> Enter Versus Arena
            </button>
          </div>

          {/* Card 7: 1-Minute Blitz */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center border border-amber-200 dark:border-amber-800/60">
                <QuizMeIcon name="bolt" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">1-Minute Blitz</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Rapid-fire questions in 60 seconds. Build combo multipliers and sharpen fast recall.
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

          {/* Card 8: Swipe Flashcard Dojo */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl flex items-center justify-center border border-indigo-200 dark:border-indigo-800/60">
                <QuizMeIcon name="cards" className="w-5 h-5" />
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

          {/* Card 9: Daily Fortune Wheel */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="w-11 h-11 bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-xl flex items-center justify-center border border-purple-200 dark:border-purple-800/60">
                <QuizMeIcon name="roulette" className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Fortune Wheel</h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Spin the prize wheel to earn Freeze Clocks, 50/50 Zaps, Golden Shields, Gems, and 2x XP Surges!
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
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center border border-amber-200 dark:border-amber-800/60 mx-auto">
                <QuizMeIcon name="trophy" className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">Blitz Complete</h3>
                <p className="text-slate-600 dark:text-slate-300 text-sm tabular-nums">
                  You scored <span className="text-amber-600 dark:text-amber-400 font-bold text-lg">{blitzScore} points</span> ({blitzCorrectCount} / {blitzQuestions.length} accurate)!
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

      {/* 3. UPGRADED BOSS BATTLE VIEW */}
      {currentMode === 'boss' && (
        <BossBattleView
          userStats={userStats}
          onUpdateStats={onUpdateStats}
          arcadeShieldCount={arcadeShieldCount}
          onConsumeGoldenShield={() => setArcadeShieldCount((c) => Math.max(0, c - 1))}
          zap5050Lifelines={zap5050Lifelines}
          onConsume5050={() => setZap5050Lifelines((p) => Math.max(0, p - 1))}
          hintLifelines={hintLifelines}
          onConsumeHint={() => setHintLifelines((p) => Math.max(0, p - 1))}
          xpSurgeActive={xpSurgeActive}
          onConsumeXpSurge={() => setXpSurgeActive(false)}
          onReturnLobby={() => setCurrentMode('hub')}
        />
      )}

      {/* 3B. ENDLESS MODE VIEW */}
      {currentMode === 'endless' && (
        <EndlessModeView
          userStats={userStats}
          onUpdateStats={onUpdateStats}
          arcadeShieldCount={arcadeShieldCount}
          onConsumeGoldenShield={() => setArcadeShieldCount((c) => Math.max(0, c - 1))}
          zap5050Lifelines={zap5050Lifelines}
          onConsume5050={() => setZap5050Lifelines((p) => Math.max(0, p - 1))}
          hintLifelines={hintLifelines}
          onConsumeHint={() => setHintLifelines((p) => Math.max(0, p - 1))}
          xpSurgeActive={xpSurgeActive}
          onConsumeXpSurge={() => setXpSurgeActive(false)}
          onReturnLobby={() => setCurrentMode('hub')}
        />
      )}

      {/* 3C. SPEEDRUN MODE VIEW */}
      {currentMode === 'speedrun' && (
        <SpeedrunModeView
          userStats={userStats}
          onUpdateStats={onUpdateStats}
          xpSurgeActive={xpSurgeActive}
          onConsumeXpSurge={() => setXpSurgeActive(false)}
          onReturnLobby={() => setCurrentMode('hub')}
        />
      )}

      {/* 3D. TREASURE HUNT VIEW */}
      {currentMode === 'treasure_hunt' && (
        <TreasureHuntView
          userStats={userStats}
          onUpdateStats={onUpdateStats}
          xpSurgeActive={xpSurgeActive}
          onConsumeXpSurge={() => setXpSurgeActive(false)}
          onReturnLobby={() => setCurrentMode('hub')}
        />
      )}

      {/* 3E. LAST STUDENT STANDING VIEW */}
      {currentMode === 'last_standing' && (
        <LastStudentStandingView
          userStats={userStats}
          onUpdateStats={onUpdateStats}
          xpSurgeActive={xpSurgeActive}
          onConsumeXpSurge={() => setXpSurgeActive(false)}
          onReturnLobby={() => setCurrentMode('hub')}
        />
      )}

      {/* 4. SWIPE FLASHCARD DOJO VIEW */}
      {currentMode === 'flashcards' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 text-center">
          <div className="flex items-center justify-between tabular-nums">
            <span className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Card {fcIndex + 1} of {dojoDeck.length}
            </span>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Mastered: {masteredCards.length} / {dojoDeck.length}
            </span>
          </div>

          {allDojoMastered && (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5">
                <QuizMeIcon name="trophy" className="w-4 h-4 shrink-0" />
                <span>Deck Complete! You mastered all {dojoDeck.length} flashcards.</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setMasteredCards([]);
                  setFcIndex(0);
                  setIsFlipped(false);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Reset Deck
              </button>
            </div>
          )}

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
                  {dojoDeck[fcIndex]?.question}
                </h4>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                    Correct Answer
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-white">
                    {dojoDeck[fcIndex]?.correct_answer}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {dojoDeck[fcIndex]?.explanation}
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
              Spin to unlock lifelines, streak shields, 2x XP surges, and bonus XP!
            </p>
          </div>

          {/* Visual Rotating Wheel Graphic */}
          <div className="relative w-72 h-72 mx-auto flex items-center justify-center">
            <div className="absolute -top-3.5 z-20 text-2xl text-rose-600 drop-shadow">
              ▼
            </div>

            <div
              className="relative w-full h-full rounded-full border-4 border-slate-900 dark:border-slate-700 shadow-lg transition-transform duration-[3200ms] ease-out flex items-center justify-center overflow-hidden"
              style={{
                transform: `rotate(${wheelRotation}deg)`,
                background:
                  'conic-gradient(#f59e0b 0deg 60deg, #3b82f6 60deg 120deg, #10b981 120deg 180deg, #8b5cf6 180deg 240deg, #ec4899 240deg 300deg, #ef4444 300deg 360deg)',
              }}
            >
              {FORTUNE_WHEEL_PRIZES.map((wedge, idx) => (
                <div
                  key={wedge.label}
                  className="absolute inset-0 flex justify-center pt-5 pointer-events-none"
                  style={{ transform: `rotate(${idx * 60 + 30}deg)` }}
                >
                  <span className="text-[11px] font-black text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] uppercase tracking-tight">
                    {wedge.label}
                  </span>
                </div>
              ))}
              <div className="relative z-10 w-16 h-16 rounded-full bg-slate-950 text-amber-300 flex items-center justify-center font-bold text-xs border-2 border-white/80 shadow-inner">
                SPIN
              </div>
            </div>
          </div>

          {wheelPrize && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/60 max-w-sm mx-auto font-semibold text-sm text-amber-900 dark:text-amber-200 inline-flex items-center justify-center gap-2">
              <QuizMeIcon name="gift" className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Won: {wheelPrize}</span>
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

      {/* 6. SIMULTANEOUS SPLIT-SCREEN VERSUS MODE */}
      {currentMode === 'versus' && (
        <div className="space-y-5">
          {/* A. VERSUS MATCH SETUP */}
          {versusPhase === 'setup' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
                <div className="space-y-1">
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Simultaneous Split-Screen Versus
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    Both players receive the exact same questions and race independently in real time. Faster accurate answers earn up to +50 speed bonus points!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startVersusMatch}
                  className="min-h-11 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Versus Match</span>
                </button>
              </div>

              {/* Player Names & Dual Control Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Left Screen · Contender 1
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                      <Keyboard className="w-3.5 h-3.5" />
                      Keys 1–4 or Q–R
                    </span>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Player 1 Name
                    </span>
                    <input
                      type="text"
                      maxLength={20}
                      value={versusP1Name}
                      onChange={(e) => setVersusP1Name(e.target.value)}
                      placeholder="Player 1"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white"
                    />
                  </label>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Tap/click options directly or use left-hand keys <strong className="font-mono">1 2 3 4</strong> / <strong className="font-mono">Q W E R</strong>.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/50 dark:bg-rose-950/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                      Right Screen · Contender 2
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-rose-700 dark:text-rose-300">
                      <Keyboard className="w-3.5 h-3.5" />
                      Keys 7–0 or U–P
                    </span>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Player 2 Name
                    </span>
                    <input
                      type="text"
                      maxLength={20}
                      value={versusP2Name}
                      onChange={(e) => setVersusP2Name(e.target.value)}
                      placeholder="Player 2"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-700 bg-white dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white"
                    />
                  </label>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Tap/click options directly or use right-hand keys <strong className="font-mono">7 8 9 0</strong> / <strong className="font-mono">U I O P</strong>.
                  </p>
                </div>
              </div>

              {/* Deck & Length Configuration */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    Shared Quiz Topic Mix
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['all', 'All Subjects Mix'],
                        ['stem', 'STEM & Math'],
                        ['humanities', 'Humanities & Tech'],
                      ] as Array<[VersusDeckCategory, string]>
                    ).map(([catId, label]) => (
                      <button
                        key={catId}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          setVersusDeckCategory(catId);
                        }}
                        className={`min-h-9 px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                          versusDeckCategory === catId
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                    Match Length
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {([5, 8, 10] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          setVersusQuestionCount(cnt);
                        }}
                        className={`min-h-9 px-4 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer tabular-nums transition-colors ${
                          versusQuestionCount === cnt
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {cnt} Questions
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* B. LIVE SPLIT-SCREEN VERSUS ARENA */}
          {versusPhase === 'playing' && (() => {
            const cmp = computeVersusLiveComparison(
              versusP1,
              versusP2,
              versusQuestions.length,
              versusElapsedMs
            );
            const p1Q = versusQuestions[versusP1.currentIndex];
            const p2Q = versusQuestions[versusP2.currentIndex];
            const p1Keys = ['1', '2', '3', '4'];
            const p2Keys = ['7', '8', '9', '0'];

            return (
              <div className="space-y-4">
                {/* Live Head-to-Head Progress & Speed Comparison Banner */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white">
                        <Clock className="w-3.5 h-3.5 text-indigo-500" />
                        <span>{(versusElapsedMs / 1000).toFixed(1)}s</span>
                      </span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {versusQuestions.length} Questions · Live Split-Screen Race
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {cmp.scoreLeader === 'tie'
                          ? 'Score Tied'
                          : `${cmp.scoreLeader === 'p1' ? versusP1.name : versusP2.name} leads +${cmp.scoreDiff} pts`}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        <Gauge className="w-3.5 h-3.5" />
                        <span>
                          {cmp.speedLeader === 'tie'
                            ? 'Equal Pace'
                            : `${cmp.speedLeader === 'p1' ? versusP1.name : versusP2.name} Faster`}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={startVersusMatch}
                        className="ml-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Restart
                      </button>
                      <button
                        type="button"
                        onClick={() => setVersusPhase('setup')}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Setup
                      </button>
                    </div>
                  </div>

                  {/* Dual Live Race Progress Bars */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-indigo-700 dark:text-indigo-300">
                          {versusP1.name} · {versusP1.answers.length}/{versusQuestions.length} ({cmp.p1ProgressPercent}%)
                        </span>
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {versusP1.score} pts · {cmp.p1AvgSpeedSec > 0 ? `${cmp.p1AvgSpeedSec}s/q` : 'Ready'}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(3, cmp.p1ProgressPercent)}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-rose-700 dark:text-rose-300">
                          {versusP2.name} · {versusP2.answers.length}/{versusQuestions.length} ({cmp.p2ProgressPercent}%)
                        </span>
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {versusP2.score} pts · {cmp.p2AvgSpeedSec > 0 ? `${cmp.p2AvgSpeedSec}s/q` : 'Ready'}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-rose-600 rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(3, cmp.p2ProgressPercent)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Split-Screen Simultaneous Player Panes */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5">
                  {/* LEFT PANE: PLAYER 1 */}
                  <section
                    aria-label={`${versusP1.name} Split-Screen Arena`}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border-2 border-indigo-300 dark:border-indigo-700/80 shadow-xs flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                            Contender 1 · Keys 1–4
                          </div>
                          <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                            {versusP1.name}
                          </h4>
                        </div>
                        <div className="flex items-center gap-3 text-right tabular-nums">
                          <div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">Avg Speed</div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {cmp.p1AvgSpeedSec > 0 ? `${cmp.p1AvgSpeedSec}s` : '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">Score</div>
                            <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                              {versusP1.score}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Step Progress Segments */}
                      <div className="flex items-center gap-1.5">
                        {versusQuestions.map((q, idx) => {
                          const ans = versusP1.answers[idx];
                          const isCurrent = idx === versusP1.currentIndex && versusP1.finishedAtMs === null;
                          return (
                            <div
                              key={q.id}
                              className={`h-2 flex-1 rounded-full transition-colors ${
                                ans
                                  ? ans.isCorrect
                                    ? 'bg-emerald-500'
                                    : 'bg-rose-500'
                                  : isCurrent
                                  ? 'bg-indigo-500'
                                  : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                          );
                        })}
                      </div>

                      {/* Non-blocking Instant Feedback Strip */}
                      {versusP1.lastFeedback && (
                        <div
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between tabular-nums ${
                            versusP1.lastFeedback.isCorrect
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          <span>
                            Q{versusP1.lastFeedback.questionNumber}:{' '}
                            {versusP1.lastFeedback.isCorrect
                              ? `Correct (+${versusP1.lastFeedback.pointsEarned} pts)`
                              : 'Incorrect (+0 pts)'}
                          </span>
                          <span>{(versusP1.lastFeedback.responseMs / 1000).toFixed(2)}s</span>
                        </div>
                      )}
                    </div>

                    {versusP1.finishedAtMs === null && p1Q ? (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          <span>
                            Question {versusP1.currentIndex + 1} of {versusQuestions.length}
                          </span>
                          {versusP1.combo >= 2 && (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                              <Flame className="w-3.5 h-3.5 fill-current" /> {versusP1.combo}x Combo
                            </span>
                          )}
                        </div>
                        <h5 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug min-h-[3.5rem]">
                          {p1Q.question}
                        </h5>
                        <div className="grid grid-cols-1 gap-2.5">
                          {p1Q.options?.map((opt, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleVersusAnswer('p1', opt)}
                              className="w-full min-h-11 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-left text-sm font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer flex items-center gap-3"
                            >
                              <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                                {p1Keys[idx]}
                              </span>
                              <span className="flex-1">{opt}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="py-10 text-center space-y-2 tabular-nums">
                        <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                        <h5 className="text-lg font-bold text-slate-900 dark:text-white">
                          {versusP1.name} Finished!
                        </h5>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {versusP1.score} pts · {versusP1.correctCount}/{versusQuestions.length} correct ·{' '}
                          {cmp.p1AvgSpeedSec}s avg speed. Waiting for {versusP2.name}...
                        </p>
                      </div>
                    )}
                  </section>

                  {/* RIGHT PANE: PLAYER 2 */}
                  <section
                    aria-label={`${versusP2.name} Split-Screen Arena`}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border-2 border-rose-300 dark:border-rose-700/80 shadow-xs flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                            Contender 2 · Keys 7–0
                          </div>
                          <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                            {versusP2.name}
                          </h4>
                        </div>
                        <div className="flex items-center gap-3 text-right tabular-nums">
                          <div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">Avg Speed</div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {cmp.p2AvgSpeedSec > 0 ? `${cmp.p2AvgSpeedSec}s` : '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">Score</div>
                            <div className="text-lg font-black text-rose-600 dark:text-rose-400">
                              {versusP2.score}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Step Progress Segments */}
                      <div className="flex items-center gap-1.5">
                        {versusQuestions.map((q, idx) => {
                          const ans = versusP2.answers[idx];
                          const isCurrent = idx === versusP2.currentIndex && versusP2.finishedAtMs === null;
                          return (
                            <div
                              key={q.id}
                              className={`h-2 flex-1 rounded-full transition-colors ${
                                ans
                                  ? ans.isCorrect
                                    ? 'bg-emerald-500'
                                    : 'bg-rose-500'
                                  : isCurrent
                                  ? 'bg-rose-500'
                                  : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                          );
                        })}
                      </div>

                      {/* Non-blocking Instant Feedback Strip */}
                      {versusP2.lastFeedback && (
                        <div
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between tabular-nums ${
                            versusP2.lastFeedback.isCorrect
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          <span>
                            Q{versusP2.lastFeedback.questionNumber}:{' '}
                            {versusP2.lastFeedback.isCorrect
                              ? `Correct (+${versusP2.lastFeedback.pointsEarned} pts)`
                              : 'Incorrect (+0 pts)'}
                          </span>
                          <span>{(versusP2.lastFeedback.responseMs / 1000).toFixed(2)}s</span>
                        </div>
                      )}
                    </div>

                    {versusP2.finishedAtMs === null && p2Q ? (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                          <span>
                            Question {versusP2.currentIndex + 1} of {versusQuestions.length}
                          </span>
                          {versusP2.combo >= 2 && (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                              <Flame className="w-3.5 h-3.5 fill-current" /> {versusP2.combo}x Combo
                            </span>
                          )}
                        </div>
                        <h5 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug min-h-[3.5rem]">
                          {p2Q.question}
                        </h5>
                        <div className="grid grid-cols-1 gap-2.5">
                          {p2Q.options?.map((opt, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleVersusAnswer('p2', opt)}
                              className="w-full min-h-11 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left text-sm font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer flex items-center gap-3"
                            >
                              <span className="w-7 h-7 rounded-lg bg-rose-600 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                                {p2Keys[idx]}
                              </span>
                              <span className="flex-1">{opt}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="py-10 text-center space-y-2 tabular-nums">
                        <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                        <h5 className="text-lg font-bold text-slate-900 dark:text-white">
                          {versusP2.name} Finished!
                        </h5>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {versusP2.score} pts · {versusP2.correctCount}/{versusQuestions.length} correct ·{' '}
                          {cmp.p2AvgSpeedSec}s avg speed. Waiting for {versusP1.name}...
                        </p>
                      </div>
                    )}
                  </section>
                </div>
              </div>
            );
          })()}

          {/* C. POST-MATCH VERSUS PODIUM & SPEED BREAKDOWN */}
          {versusPhase === 'finished' && (() => {
            const verdict = determineVersusWinner(versusP1, versusP2);
            const cmp = computeVersusLiveComparison(
              versusP1,
              versusP2,
              versusQuestions.length,
              versusElapsedMs
            );

            return (
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
                <div className="text-center space-y-2">
                  <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto">
                    <QuizMeIcon name={verdict.winner === 'tie' ? 'shield' : 'trophy'} className="w-7 h-7" />
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                    {verdict.winner === 'tie'
                      ? 'Dead Heat Tie!'
                      : `${verdict.winner === 'p1' ? versusP1.name : versusP2.name} Wins!`}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
                    {verdict.reason}
                  </p>
                </div>

                {/* Split Comparison Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
                  {[
                    {
                      player: versusP1,
                      avgSec: cmp.p1AvgSpeedSec,
                      acc: cmp.p1AccuracyPercent,
                      pace: cmp.p1PaceQpm,
                      isWinner: verdict.winner === 'p1',
                      accent: 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/30',
                    },
                    {
                      player: versusP2,
                      avgSec: cmp.p2AvgSpeedSec,
                      acc: cmp.p2AccuracyPercent,
                      pace: cmp.p2PaceQpm,
                      isWinner: verdict.winner === 'p2',
                      accent: 'border-rose-300 dark:border-rose-700 bg-rose-50/50 dark:bg-rose-950/30',
                    },
                  ].map(({ player, avgSec, acc, pace, isWinner, accent }) => (
                    <div
                      key={player.id}
                      className={`p-5 rounded-2xl border space-y-3 ${accent}`}
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-lg font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                          <span>{player.name}</span>
                          {isWinner && <QuizMeIcon name="crown" className="w-4 h-4 text-amber-500 shrink-0" />}
                        </h4>
                        <span className="text-xl font-black text-slate-900 dark:text-white">
                          {player.score} pts
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Accuracy</div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {player.correctCount}/{versusQuestions.length} ({acc}%)
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Avg Speed</div>
                          <div className="font-bold text-slate-900 dark:text-white">{avgSec}s / q</div>
                        </div>
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Fastest</div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {player.fastestResponseMs
                              ? `${(player.fastestResponseMs / 1000).toFixed(2)}s`
                              : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Total Time</div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {(player.totalResponseMs / 1000).toFixed(1)}s ({pace} q/m)
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Question-by-Question Speed & Accuracy Comparison */}
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Question-by-Question Progress &amp; Speed Breakdown
                  </h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">#</th>
                          <th className="px-3.5 py-2.5 font-semibold">Question</th>
                          <th className="px-3.5 py-2.5 font-semibold">{versusP1.name}</th>
                          <th className="px-3.5 py-2.5 font-semibold">{versusP2.name}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {versusQuestions.map((q, idx) => {
                          const a1 = versusP1.answers[idx];
                          const a2 = versusP2.answers[idx];
                          return (
                            <tr key={q.id} className="text-slate-800 dark:text-slate-200">
                              <td className="px-3.5 py-2.5 font-mono font-bold">{idx + 1}</td>
                              <td className="px-3.5 py-2.5 max-w-xs truncate">{q.question}</td>
                              <td className="px-3.5 py-2.5">
                                {a1 ? (
                                  <span
                                    className={
                                      a1.isCorrect
                                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                        : 'text-rose-700 dark:text-rose-400 font-semibold'
                                    }
                                  >
                                    {a1.isCorrect ? '✓' : '✗'} {(a1.responseMs / 1000).toFixed(2)}s (+{a1.pointsEarned})
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="px-3.5 py-2.5">
                                {a2 ? (
                                  <span
                                    className={
                                      a2.isCorrect
                                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                        : 'text-rose-700 dark:text-rose-400 font-semibold'
                                    }
                                  >
                                    {a2.isCorrect ? '✓' : '✗'} {(a2.responseMs / 1000).toFixed(2)}s (+{a2.pointsEarned})
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={startVersusMatch}
                    className="min-h-10 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <RotateCw className="w-4 h-4" /> Rematch (New Questions)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVersusPhase('setup')}
                    className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer transition-colors"
                  >
                    Match Setup
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentMode('hub')}
                    className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer transition-colors"
                  >
                    Arcade Lobby
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
