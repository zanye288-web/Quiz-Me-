import React, { useState, useEffect } from 'react';
import {
  Zap,
  AlertCircle,
  Sun,
  Moon,
  ArrowRight,
  ShieldCheck,
  Compass,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
  XCircle,
  BookOpen,
  Trophy,
  Users,
  Sparkles,
  Play,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { soundFx } from '../utils/audio';
import { AppLogo } from './AppLogo';
import {
  MascotAvatar,
  MASCOT_CATALOG,
  MascotMood,
  useMascotPreferences,
} from './MascotAvatar';

interface WarmupQuestion {
  id: string;
  subject: string;
  difficulty: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

const WARMUP_QUESTIONS: WarmupQuestion[] = [
  {
    id: 'astro-venus',
    subject: 'Astrophysics',
    difficulty: 'Intermediate',
    prompt: 'Which planet in our solar system rotates clockwise on its axis (retrograde rotation)?',
    options: ['Mars', 'Venus', 'Jupiter', 'Saturn'],
    correctAnswer: 'Venus',
    explanation: 'Venus spins backwards once every 243 Earth days, so the Sun rises in the west.',
  },
  {
    id: 'chem-water',
    subject: 'Chemistry',
    difficulty: 'Intermediate',
    prompt: 'Why does ice float on liquid water instead of sinking?',
    options: [
      'Covalent bonds break when frozen',
      'Hydrogen bonds form a spacious hexagonal lattice',
      'Atmospheric nitrogen gets trapped inside',
      'Ice has higher surface tension',
    ],
    correctAnswer: 'Hydrogen bonds form a spacious hexagonal lattice',
    explanation: 'The open crystalline lattice lowers the density of solid ice below liquid water.',
  },
  {
    id: 'math-euler',
    subject: 'Calculus & Logic',
    difficulty: 'Advanced',
    prompt: 'What is the derivative of f(x) = eˣ evaluated at x = 0?',
    options: ['0', '1', 'e', 'Undefined'],
    correctAnswer: '1',
    explanation: 'The exponential function eˣ is its own derivative, and e⁰ = 1.',
  },
  {
    id: 'hist-printing',
    subject: 'World History',
    difficulty: 'Intermediate',
    prompt: 'Which 15th-century invention accelerated literacy across Europe with movable metal type?',
    options: [
      'Jacquard Mechanical Loom',
      'Gutenberg Printing Press',
      'Voltaic Electric Pile',
      'Mariner Magnetic Astrolabe',
    ],
    correctAnswer: 'Gutenberg Printing Press',
    explanation: 'Johannes Gutenberg combined oil-based ink and cast metal type around 1440.',
  },
];

const EXAM_BOARD_HIGHLIGHTS = [
  { id: 'waec', name: 'WAEC', region: 'West Africa', scale: 'A1–F9 Credit & Distinction Scale' },
  { id: 'jamb', name: 'JAMB UTME', region: 'Nigeria', scale: '400-Point Unified Tertiary Score' },
  { id: 'sat', name: 'SAT', region: 'United States', scale: '400–1600 Evidence-Based & Math' },
  { id: 'igcse', name: 'Cambridge IGCSE', region: 'International', scale: 'Grades 9–1 / A*–G Extended' },
  { id: 'alevel', name: 'UK A-Level', region: 'United Kingdom', scale: 'A*–E UCAS Tariff Mastery' },
  { id: 'ap_ib', name: 'AP & IB Diploma', region: 'Global', scale: 'AP 1–5 · IB 1–7 Higher & Standard' },
  { id: 'jee_neet', name: 'JEE & NEET', region: 'India', scale: '300-pt JEE · 720-pt NEET Scoring' },
  { id: 'gaokao', name: 'Gaokao', region: 'China', scale: '750-Point National University Scale' },
  { id: 'ielts', name: 'IELTS & TOEFL', region: 'Global English', scale: 'Band 0–9.0 · 0–120 Academic' },
];

type PreviewTrackId = 'exams' | 'daily' | 'multiplayer';

const PREVIEW_TRACKS: Record<
  PreviewTrackId,
  {
    label: string;
    headline: string;
    points: string[];
  }
> = {
  exams: {
    label: 'Exam Prep',
    headline: 'Practice tuned to real mark schemes and grade boundaries.',
    points: [
      '01. Select from 26 national and international curriculum boards',
      '02. Generate multi-modal questions from PDFs, notes, or topics',
      '03. Verify every math and science step with automated QA checks',
    ],
  },
  daily: {
    label: 'Daily Habit',
    headline: 'Build lasting recall without burnout or cramming.',
    points: [
      '01. Three adaptive daily missions matched to weak topics',
      '02. Spaced-repetition review schedule powered by SM-2 intervals',
      '03. Gentle streak recovery when life interrupts your study week',
    ],
  },
  multiplayer: {
    label: 'Live Arena',
    headline: 'Challenge classmates and friends in real-time quiz battles.',
    points: [
      '01. Launch a 6-character room PIN for instant multiplayer runs',
      '02. Compete in Word-Chain, Math Bee, and timed lightning rounds',
      '03. Track server-verified scores, combos, and podium finishes',
    ],
  },
};

const STARTER_MASCOTS = MASCOT_CATALOG.filter((m) => m.rarity === 'Starter');

export const LoginGate: React.FC = () => {
  const { signInWithGoogle, enterGuestMode, isAuthLoading, isSwitchingAccount } = useAuth();
  const { resolvedTheme, toggleTheme, cardDecorationsEnabled, shuffleCardDecorations } = useTheme();
  const { mascotCharacter, setMascotCharacter } = useMascotPreferences();

  // Interactive Companion State
  const initialMascotIdx = Math.max(
    0,
    STARTER_MASCOTS.findIndex((m) => m.id === mascotCharacter)
  );
  const [selectedMascotIdx, setSelectedMascotIdx] = useState<number>(initialMascotIdx);

  // Interactive Warmup Mini-Quiz State
  const [questionIdx, setQuestionIdx] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [warmupScore, setWarmupScore] = useState<number>(0);
  const [warmupStreak, setWarmupStreak] = useState<number>(0);
  const [answeredCount, setAnsweredCount] = useState<number>(0);

  // Capability Preview State
  const [activeTrack, setActiveTrack] = useState<PreviewTrackId>('exams');
  const [selectedBoardId, setSelectedBoardId] = useState<string>(EXAM_BOARD_HIGHLIGHTS[0].id);

  // Auth UI State
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPopupOrNetworkRestricted, setIsPopupOrNetworkRestricted] = useState(false);

  const activeMascot = STARTER_MASCOTS[selectedMascotIdx] || STARTER_MASCOTS[0];
  const currentQuestion = WARMUP_QUESTIONS[questionIdx];
  const isFinishedWarmup = answeredCount >= WARMUP_QUESTIONS.length && selectedOption !== null && questionIdx === WARMUP_QUESTIONS.length - 1;
  const isAnyLoading = isAuthLoading || isGoogleSigningIn;

  // Sync mascot mood dynamically with user interaction in the warmup arena
  const [mascotMood, setMascotMood] = useState<MascotMood>('happy');
  useEffect(() => {
    if (!selectedOption) {
      setMascotMood('happy');
      return;
    }
    if (selectedOption === currentQuestion.correctAnswer) {
      setMascotMood(warmupStreak >= 2 ? 'streak' : 'celebrate');
    } else {
      setMascotMood('encourage');
    }
  }, [selectedOption, currentQuestion.correctAnswer, warmupStreak]);

  const handleSelectOption = (option: string) => {
    if (selectedOption !== null) return;
    setSelectedOption(option);
    setAnsweredCount((prev) => prev + 1);
    if (option === currentQuestion.correctAnswer) {
      setWarmupScore((prev) => prev + 1);
      setWarmupStreak((prev) => prev + 1);
      soundFx.playCorrect();
    } else {
      setWarmupStreak(0);
      soundFx.playIncorrect();
    }
  };

  const handleNextQuestion = () => {
    soundFx.playClick();
    if (questionIdx < WARMUP_QUESTIONS.length - 1) {
      setQuestionIdx((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      setQuestionIdx(0);
      setSelectedOption(null);
      setWarmupScore(0);
      setWarmupStreak(0);
      setAnsweredCount(0);
    }
  };

  const getFriendlyGoogleErrorMessage = (err: any): string => {
    const code = err?.code || '';
    if (
      code === 'auth/network-request-failed' ||
      code === 'auth/popup-blocked' ||
      err?.message?.includes('network-request-failed')
    ) {
      setIsPopupOrNetworkRestricted(true);
      return code === 'auth/popup-blocked'
        ? 'The sign-in popup was blocked by your browser or preview frame. Allow popups or open Quiz Me! in a new tab.'
        : 'Google sign-in was blocked by embedded iframe cookie restrictions. Open Quiz Me! in a new browser tab to sign in.';
    }
    if (code === 'auth/unauthorized-domain') {
      setIsPopupOrNetworkRestricted(true);
      return 'This preview host is not authorized for Google Sign-In. Open the primary app URL in a new tab to continue.';
    }
    if (code === 'auth/admin-restricted-operation' || code === 'auth/operation-not-allowed') {
      return 'That sign-in method is disabled on this project. Continue with your Google account below.';
    }
    return err?.message || 'Could not complete Google sign-in. Please try again.';
  };

  const handleGoogleSignIn = async () => {
    try {
      setErrorMessage(null);
      setIsPopupOrNetworkRestricted(false);
      setIsGoogleSigningIn(true);
      soundFx.playClick();
      await signInWithGoogle();
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return;
      }
      setErrorMessage(getFriendlyGoogleErrorMessage(err));
      soundFx.playIncorrect();
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const selectedBoard =
    EXAM_BOARD_HIGHLIGHTS.find((b) => b.id === selectedBoardId) || EXAM_BOARD_HIGHLIGHTS[0];
  const activeTrackContent = PREVIEW_TRACKS[activeTrack];

  const tileShapes = ['◆', '●', '▲', '■'];
  const tileBaseColors = [
    'bg-gradient-to-br from-rose-500 to-rose-600 hover:from-rose-400 hover:to-rose-500 border-rose-800 text-white shadow-md shadow-rose-950/30',
    'bg-gradient-to-br from-blue-500 to-indigo-600 hover:from-blue-400 hover:to-indigo-500 border-indigo-900 text-white shadow-md shadow-indigo-950/30',
    'bg-gradient-to-br from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 border-amber-700 text-slate-950 shadow-md shadow-amber-950/25',
    'bg-gradient-to-br from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 border-emerald-800 text-white shadow-md shadow-emerald-950/30',
  ];

  const mascotSpotlightClasses: Record<string, string> = {
    sunset: 'from-amber-400/30 via-orange-400/20 to-rose-400/20 border-amber-300/60 dark:border-amber-700/50',
    ocean: 'from-cyan-400/30 via-sky-400/20 to-indigo-400/20 border-cyan-300/60 dark:border-cyan-700/50',
    emerald: 'from-emerald-400/30 via-teal-400/20 to-cyan-400/20 border-emerald-300/60 dark:border-emerald-700/50',
    violet: 'from-violet-400/30 via-fuchsia-400/20 to-indigo-400/20 border-violet-300/60 dark:border-violet-700/50',
    crimson: 'from-rose-400/30 via-pink-400/20 to-orange-400/20 border-rose-300/60 dark:border-rose-700/50',
    indigo: 'from-indigo-400/30 via-violet-400/20 to-sky-400/20 border-indigo-300/60 dark:border-indigo-700/50',
  };

  const activeSpotlight =
    mascotSpotlightClasses[activeMascot.defaultTheme] || mascotSpotlightClasses.indigo;

  return (
    <div
      className="relative min-h-dvh w-full flex flex-col justify-between atelier-canvas-bg transition-colors selection:bg-indigo-600 selection:text-white overflow-x-hidden"
      style={{
        backgroundColor: 'var(--qm-bg)',
        color: 'var(--qm-text)',
      }}
    >
      {/* Expressive Atmospheric Multi-Hue Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute -top-[16%] -left-[6%] w-[54vw] h-[54vw] rounded-full bg-indigo-500/18 dark:bg-indigo-500/24 blur-3xl" />
        <div className="absolute top-[12%] -right-[10%] w-[44vw] h-[44vw] rounded-full bg-fuchsia-500/12 dark:bg-fuchsia-500/16 blur-3xl" />
        <div className="absolute -bottom-[14%] left-[25%] w-[48vw] h-[48vw] rounded-full bg-cyan-500/14 dark:bg-cyan-500/16 blur-3xl" />
      </div>

      {/* Frosted Chromatic Header — exact height & padding match with DashboardTopbar */}
      <header
        className="sticky top-0 z-20 w-full backdrop-blur-xl border-b shadow-xs"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--qm-nav) 92%, transparent)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          <div className="shrink-0">
            <AppLogo size="sm" mood={mascotMood} showSubtitle subtitleText="Study Studio & Arena" />
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-bold" style={{ color: 'var(--qm-text-secondary)' }}>
            <a
              href="#warmup-arena"
              className="hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
            >
              Warmup Arena
            </a>
            <a
              href="#companion-roster"
              className="hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
            >
              Companions
            </a>
            <a
              href="#study-modes"
              className="hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
            >
              Study Studio
            </a>
            <a
              href="#exam-boards"
              className="hover:opacity-100 opacity-85 transition-opacity whitespace-nowrap shrink-0"
            >
              Exam Boards
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                toggleTheme();
              }}
              className="flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer shrink-0 shadow-xs hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title="Toggle Light and Dark Mode"
              aria-label="Toggle Light and Dark Mode"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" style={{ color: 'var(--qm-primary-text)' }} />
              )}
            </button>

            <button
              type="button"
              id="header-guest-preview-btn"
              onClick={() => {
                soundFx.playClick();
                enterGuestMode();
              }}
              disabled={isAnyLoading}
              className="h-9 px-3 sm:px-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              Try as Guest
            </button>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isAnyLoading}
              className="h-9 px-4 rounded-xl hover:brightness-110 text-xs font-bold shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--qm-button)',
                color: 'var(--qm-button-ink)',
              }}
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8 sm:space-y-10">
        {/* Primary 2-Column Interactive Stage & Google Portal */}
        <section
          id="warmup-arena"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch"
        >
          {/* Left Column (7 Cols): Playable 4-Round Interactive Warmup Arena */}
          <div
            data-card-tint="indigo"
            className="lg:col-span-7 flex flex-col justify-between rounded-3xl p-6 sm:p-8 relative overflow-hidden bg-white/95 dark:bg-gradient-to-br dark:from-[#140e3f] dark:via-[#261a70] dark:to-[#0f2447] text-slate-900 dark:text-white border border-indigo-200 dark:border-indigo-400/35 shadow-xl shadow-indigo-950/10 dark:shadow-2xl dark:shadow-indigo-950/25"
          >
            {/* Internal Nebula Color Glows */}
            <div className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-fuchsia-400/15 dark:bg-fuchsia-500/25 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-cyan-400/15 dark:bg-cyan-400/20 blur-3xl" />

            <div className="relative space-y-3">
              {/* Quiet Editorial Metadata */}
              <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-600 dark:text-indigo-200 flex-wrap">
                <div className="flex items-center gap-2 text-indigo-700 dark:text-cyan-200">
                  <span>Quiz Studio</span>
                  <span aria-hidden="true">·</span>
                  <span>Live Multiplayer</span>
                  <span aria-hidden="true">·</span>
                  <span>26 Exam Boards</span>
                </div>
                <div className="font-mono tabular-nums text-amber-700 dark:text-amber-300 font-bold">
                  Warmup Score {warmupScore}/{WARMUP_QUESTIONS.length}
                  {warmupStreak > 1 ? ` · ${warmupStreak} Streak` : ''}
                </div>
              </div>

              <h1 className="text-2xl sm:text-4xl xl:text-[2.75rem] font-extrabold tracking-tight leading-[1.08] text-balance max-w-2xl text-slate-950 dark:text-white">
                Turn every study session into a{' '}
                <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 dark:from-amber-300 dark:via-pink-300 dark:to-cyan-300 bg-clip-text text-transparent">
                  sharp, winnable challenge.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-700 dark:text-indigo-100/90 leading-relaxed max-w-xl">
                Convert notes, PDFs, or syllabus topics into adaptive quizzes, spaced flashcards, and live multiplayer matches calibrated to your curriculum.
              </p>
            </div>

            {/* Interactive Playable Arena Deck */}
            <div className="relative mt-4 p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/75 backdrop-blur-md border border-slate-200 dark:border-indigo-300/25 shadow-md dark:shadow-xl space-y-3.5">
              {/* 4-Round Luminous Progress Gauge */}
              <div className="flex items-center gap-1.5">
                {WARMUP_QUESTIONS.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                      idx < questionIdx
                        ? 'bg-emerald-500 dark:bg-emerald-400'
                        : idx === questionIdx
                        ? 'bg-gradient-to-r from-indigo-600 via-violet-500 to-fuchsia-500 dark:from-amber-300 dark:via-pink-400 dark:to-cyan-300'
                        : 'bg-slate-200 dark:bg-white/15'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-600 dark:text-indigo-200">
                <div className="flex items-center gap-2">
                  <span className="text-amber-700 dark:text-amber-300 font-bold">{currentQuestion.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-teal-700 dark:text-cyan-200">{currentQuestion.difficulty}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-700 dark:text-white/90">
                  Round {questionIdx + 1} of {WARMUP_QUESTIONS.length}
                </span>
              </div>

              <p className="text-base sm:text-lg font-bold text-slate-950 dark:text-white leading-snug">
                {currentQuestion.prompt}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((option, idx) => {
                  const isCorrect = option === currentQuestion.correctAnswer;
                  const isChosen = selectedOption === option;
                  const hasAnswered = selectedOption !== null;

                  let tileClass = tileBaseColors[idx % tileBaseColors.length];
                  if (hasAnswered) {
                    if (isCorrect) {
                      tileClass =
                        'bg-gradient-to-br from-emerald-400 to-emerald-500 border-emerald-700 text-slate-950 font-bold shadow-lg shadow-emerald-950/20';
                    } else if (isChosen) {
                      tileClass = 'bg-gradient-to-br from-rose-500 to-rose-700 border-rose-900 text-white';
                    } else {
                      tileClass = 'bg-slate-100 dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-500 dark:text-white/40';
                    }
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={hasAnswered}
                      onClick={() => handleSelectOption(option)}
                      className={`min-h-[54px] px-4 py-3 rounded-xl border border-b-4 active:border-b active:translate-y-0.5 text-left text-xs sm:text-sm font-bold flex items-center gap-3 transition-all cursor-pointer disabled:cursor-default disabled:active:translate-y-0 disabled:active:border-b-4 ${tileClass}`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 ${
                          hasAnswered && !isCorrect && !isChosen
                            ? 'bg-slate-200 dark:bg-white/10'
                            : 'bg-black/15 dark:bg-black/20'
                        }`}
                        aria-hidden="true"
                      >
                        {tileShapes[idx]}
                      </span>
                      <span className="flex-1 leading-snug">{option}</span>
                      {hasAnswered && isCorrect && (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-slate-950" />
                      )}
                      {hasAnswered && isChosen && !isCorrect && (
                        <XCircle className="w-4 h-4 shrink-0 text-white" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOption ? (
                <div className="pt-3 border-t border-slate-200 dark:border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs font-medium text-slate-700 dark:text-indigo-100 leading-relaxed">
                    {selectedOption === currentQuestion.correctAnswer
                      ? `Correct — ${currentQuestion.explanation}`
                      : `Answer: ${currentQuestion.correctAnswer}. ${currentQuestion.explanation}`}
                  </p>
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 hover:brightness-105 text-slate-950 font-extrabold text-xs border-b-2 border-amber-700 shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isFinishedWarmup ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Play Again</span>
                      </>
                    ) : (
                      <>
                        <span>Next Round</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="pt-1 flex items-center justify-between text-xs text-slate-600 dark:text-indigo-200/80">
                  <span>Pick a tile above to test the live quiz engine</span>
                  <span className="font-mono font-bold tabular-nums text-amber-700 dark:text-amber-300">+50 XP preview</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column (5 Cols): Interactive Companion + Google Sign-In Portal */}
          <div
            data-card-tint="violet"
            className="lg:col-span-5 comic-panel flex flex-col justify-between rounded-3xl border backdrop-blur-md p-6 sm:p-8 shadow-xl"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className="space-y-4">
              {/* Switch Account Notice */}
              {isSwitchingAccount && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 flex items-start gap-3">
                  <Compass className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5">
                    <p className="font-extrabold text-amber-950 dark:text-amber-200">
                      Switching Account
                    </p>
                    <p className="font-semibold text-amber-900 dark:text-amber-300">
                      Choose the Google profile you want to load below.
                    </p>
                  </div>
                </div>
              )}

              {/* Interactive Companion Stage with Dynamic Glow Pedestal */}
              <div
                className={`p-4 rounded-2xl bg-gradient-to-br border flex items-center gap-4 transition-all ${activeSpotlight}`}
              >
                <div className="shrink-0 relative flex items-center justify-center p-2 rounded-2xl bg-white dark:bg-slate-950/70 shadow-md border border-slate-200 dark:border-slate-800">
                  <MascotAvatar
                    character={activeMascot.id}
                    theme={activeMascot.defaultTheme}
                    accessory={activeMascot.defaultAccessory || 'none'}
                    mood={mascotMood}
                    size="lg"
                    interactive
                    onClick={() => {
                      soundFx.playClick();
                      setSelectedMascotIdx((prev) => (prev + 1) % STARTER_MASCOTS.length);
                    }}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                    {activeMascot.title} · {activeMascot.tagline}
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    “
                    {selectedOption
                      ? selectedOption === currentQuestion.correctAnswer
                        ? 'Sharp answer! Sign in with Google to save your XP and build a study streak.'
                        : 'Good attempt! Review the explanation and save your progress with Google.'
                      : activeMascot.greeting}
                    ”
                  </p>
                </div>
              </div>

              {/* Starter Companion Switcher */}
              <div id="companion-roster" className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-extrabold text-slate-900 dark:text-slate-200">
                    Choose your starter companion
                  </span>
                  <span className="tabular-nums font-bold text-indigo-700 dark:text-indigo-400">
                    {selectedMascotIdx + 1} of {STARTER_MASCOTS.length}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {STARTER_MASCOTS.map((m, idx) => {
                    const isActive = idx === selectedMascotIdx;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setSelectedMascotIdx(idx);
                          setMascotCharacter(m.id, true);
                        }}
                        className={`py-2 px-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                          isActive
                            ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 font-extrabold shadow-sm -translate-y-0.5'
                            : 'border-slate-300 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/50 text-slate-800 dark:text-slate-400 hover:border-indigo-400'
                        }`}
                        title={m.title}
                      >
                        <MascotAvatar
                          character={m.id}
                          theme={m.defaultTheme}
                          accessory={m.defaultAccessory || 'none'}
                          mood={isActive ? mascotMood : 'idle'}
                          size="xs"
                          interactive={false}
                        />
                        <span className="text-[11px] font-bold truncate max-w-full">
                          {m.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

            {/* Segmented Feature Focus Preview */}
              <div className="space-y-3">
                <div
                  className="grid grid-cols-3 gap-1 p-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  {(Object.keys(PREVIEW_TRACKS) as PreviewTrackId[]).map((trackKey) => {
                    const isSelected = activeTrack === trackKey;
                    return (
                      <button
                        key={trackKey}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setActiveTrack(trackKey);
                        }}
                        className="py-2 px-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap truncate"
                        style={
                          isSelected
                            ? {
                                backgroundColor: 'var(--qm-button)',
                                color: 'var(--qm-button-ink)',
                              }
                            : {
                                color: 'var(--qm-text-secondary)',
                              }
                        }
                      >
                        {PREVIEW_TRACKS[trackKey].label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2 pt-1">
                  <p className="text-sm font-extrabold" style={{ color: 'var(--qm-text)' }}>
                    {activeTrackContent.headline}
                  </p>
                  <ul className="space-y-1.5 text-xs font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>
                    {activeTrackContent.points.map((point) => (
                      <li key={point} className="leading-relaxed">
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Bottom Sign-In Action Block */}
            <div className="pt-5 mt-5 border-t space-y-3.5" style={{ borderColor: 'var(--qm-border)' }}>
              {errorMessage && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 space-y-2.5 text-rose-700 dark:text-rose-300 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <div className="flex-1 font-medium leading-relaxed">{errorMessage}</div>
                  </div>
                  {isPopupOrNetworkRestricted && (
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 hover:bg-rose-100/60 text-rose-800 dark:text-rose-200 font-bold text-xs transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in New Tab</span>
                    </a>
                  )}
                </div>
              )}

              <button
                type="button"
                id="google-login-btn"
                onClick={handleGoogleSignIn}
                disabled={isAnyLoading}
                className="w-full min-h-[54px] flex items-center justify-center gap-3 px-5 py-3.5 rounded-2xl hover:brightness-110 font-extrabold text-sm shadow-lg transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed group"
                style={{
                  backgroundColor: 'var(--qm-button)',
                  color: 'var(--qm-button-ink)',
                }}
              >
                {isAnyLoading ? (
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>Connecting to Google...</span>
                  </div>
                ) : (
                  <>
                    <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                        />
                      </svg>
                    </span>
                    <span>Continue with Google</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform ml-auto" />
                  </>
                )}
              </button>

              <button
                type="button"
                id="guest-preview-btn"
                onClick={() => {
                  soundFx.playClick();
                  enterGuestMode();
                }}
                disabled={isAnyLoading}
                className="w-full min-h-[46px] flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-2xl border-2 font-bold text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-60 hover:brightness-95"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-card))',
                  borderColor: 'color-mix(in srgb, var(--qm-primary) 35%, var(--qm-border))',
                  color: 'var(--qm-primary-text)',
                }}
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Try Without Signing In (Guest Preview)</span>
                <ArrowRight className="w-4 h-4 ml-auto opacity-80" />
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-center" style={{ color: 'var(--qm-text-muted)' }}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Sign in to sync across devices via Firebase, or test immediately with local storage</span>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Chromatic Bento Showcase: Capabilities & Live Exam Board Explorer */}
        <section id="study-modes" className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          {/* 01. Multi-Modal Quiz Studio */}
          <div
            data-card-tint="indigo"
            className="md:col-span-5 comic-panel h-full rounded-3xl border p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-sm"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-extrabold" style={{ color: 'var(--qm-primary-text)' }}>
                <span>01. Multi-Modal Quiz Studio</span>
                <span
                  className="w-8 h-8 rounded-xl flex items-center justify-center shadow-sm"
                  style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                >
                  <Zap className="w-4 h-4" />
                </span>
              </div>
              <h2 className="text-xl font-extrabold" style={{ color: 'var(--qm-text)' }}>
                Generate calibrated practice from any material
              </h2>
              <p className="text-sm font-medium leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
                Upload PDFs, lecture notes, images, or voice recordings to create 14 question types matched to Early Years through Postgraduate seminar standards.
              </p>
            </div>
            <div className="pt-3 border-t flex items-center gap-3 text-xs font-extrabold" style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-primary-text)' }}>
              <span>MCQ &amp; Written</span>
              <span aria-hidden="true">·</span>
              <span>Math Key QA</span>
              <span aria-hidden="true">·</span>
              <span>3D Flashcards</span>
            </div>
          </div>

          {/* 02. Interactive Exam Board Explorer */}
          <div
            id="exam-boards"
            data-card-tint="cyan"
            className="md:col-span-7 comic-panel rounded-3xl border p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-sm"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold text-cyan-700 dark:text-cyan-300">
                <span>02. 26 Global Exam &amp; Grading Ecosystems</span>
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center shadow-sm">
                  <BookOpen className="w-4 h-4" />
                </span>
              </div>
              <h2 className="text-xl font-extrabold" style={{ color: 'var(--qm-text)' }}>
                Explore authentic scoring rubrics across major boards
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {EXAM_BOARD_HIGHLIGHTS.map((board) => {
                const isSelected = board.id === selectedBoard.id;
                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setSelectedBoardId(board.id);
                    }}
                    className="h-8 px-3.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--qm-button)',
                            borderColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }
                        : {
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }
                    }
                  >
                    {board.name}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="font-extrabold" style={{ color: 'var(--qm-text)' }}>
                {selectedBoard.name} · {selectedBoard.region}
              </div>
              <div className="font-mono font-bold tabular-nums" style={{ color: 'var(--qm-primary-text)' }}>
                {selectedBoard.scale}
              </div>
            </div>
          </div>

          {/* 03. Progression & Mastery */}
          <div
            data-card-tint="amber"
            className="md:col-span-4 comic-panel h-full rounded-3xl border p-5 space-y-2.5 shadow-sm"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className="flex items-center justify-between text-xs font-extrabold text-amber-700 dark:text-amber-300">
              <span>03. Verified Mastery Progression</span>
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-sm">
                <Trophy className="w-4 h-4" />
              </span>
            </div>
            <p className="text-sm font-extrabold" style={{ color: 'var(--qm-text)' }}>
              Five mastery tiers from Exposed to Mastered
            </p>
            <p className="text-xs font-medium leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
              Demonstrate accuracy across Beginner through Expert questions before earning topic mastery and SM-2 spaced review intervals.
            </p>
          </div>

          {/* 04. Multiplayer */}
          <div
            data-card-tint="emerald"
            className="md:col-span-4 comic-panel h-full rounded-3xl border p-5 space-y-2.5 shadow-sm"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className="flex items-center justify-between text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
              <span>04. Real-Time Study Battles</span>
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
                <Users className="w-4 h-4" />
              </span>
            </div>
            <p className="text-sm font-extrabold" style={{ color: 'var(--qm-text)' }}>
              Live classrooms, Word-Chain &amp; Math Bee
            </p>
            <p className="text-xs font-medium leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
              Join friends via room PIN with server-calculated answer scoring, streak multipliers, and clean shared leaderboards.
            </p>
          </div>

          {/* 05. Personal Tutor */}
          <div
            data-card-tint="rose"
            className="md:col-span-4 comic-panel h-full rounded-3xl border p-5 space-y-2.5 shadow-sm"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className="flex items-center justify-between text-xs font-extrabold text-rose-700 dark:text-rose-300">
              <span>05. Adaptive AI Tutor</span>
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-fuchsia-600 text-white flex items-center justify-center shadow-sm">
                <Sparkles className="w-4 h-4" />
              </span>
            </div>
            <p className="text-sm font-extrabold" style={{ color: 'var(--qm-text)' }}>
              Six explanation styles that fit how you learn
            </p>
            <p className="text-xs font-medium leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
              Switch between Step-by-Step, Socratic hints, visual analogies, or Exam Mark Scheme breakdowns backed by your study history.
            </p>
          </div>
        </section>
      </main>

      {/* Chromatic Footer */}
      <footer
        className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs border-t"
        style={{
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text-muted)',
        }}
      >
        <span>Quiz Me! &copy; {new Date().getFullYear()} · Interactive Learning &amp; Assessment Platform</span>
        {cardDecorationsEnabled && (
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              shuffleCardDecorations();
            }}
            className="text-xs font-bold hover:underline cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--qm-primary-text)' }}
          >
            Remix Card Patterns
          </button>
        )}
      </footer>
    </div>
  );
};
