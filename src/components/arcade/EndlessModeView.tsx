import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Heart,
  HelpCircle,
  Infinity as InfinityIcon,
  Play,
  RotateCw,
  Scissors,
  Shield,
  Skull,
  Sparkles,
  Trophy,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundFx } from '../../utils/audio';
import { UserStats } from '../../types/quiz';
import { ArcadeSubject } from '../../utils/arcadeQuestionBank';
import {
  applyEndlessAnswer,
  createEndlessRun,
  EndlessPersonalBest,
  EndlessRunState,
  loadEndlessPersonalBest,
  recordEndlessPersonalBest,
} from '../../utils/arcadeModesEngine';
import { QuizMeIcon } from '../icons/QuizMeIcons';

interface EndlessModeViewProps {
  userStats: UserStats;
  onUpdateStats: (newStats: Partial<UserStats>) => void;
  arcadeShieldCount: number;
  onConsumeGoldenShield: () => void;
  zap5050Lifelines: number;
  onConsume5050: () => void;
  hintLifelines: number;
  onConsumeHint: () => void;
  xpSurgeActive: boolean;
  onConsumeXpSurge: () => void;
  onReturnLobby: () => void;
}

const SUBJECT_FILTERS: Array<ArcadeSubject | 'All'> = [
  'All',
  'Science',
  'Mathematics',
  'Computing',
  'History',
  'Literature',
];

const TIER_STYLES: Record<string, string> = {
  Beginner: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  Easy: 'bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800',
  Intermediate: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  Advanced: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  Expert: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

export const EndlessModeView: React.FC<EndlessModeViewProps> = ({
  userStats,
  onUpdateStats,
  arcadeShieldCount,
  onConsumeGoldenShield,
  zap5050Lifelines,
  onConsume5050,
  hintLifelines,
  onConsumeHint,
  xpSurgeActive,
  onConsumeXpSurge,
  onReturnLobby,
}) => {
  const [suddenDeath, setSuddenDeath] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState<ArcadeSubject | 'All'>('All');
  const [runState, setRunState] = useState<EndlessRunState>(() => ({
    ...createEndlessRun(true, 'All'),
    phase: 'setup',
  }));
  const [personalBest, setPersonalBest] = useState<EndlessPersonalBest>(() =>
    loadEndlessPersonalBest()
  );
  const [disabledOptions, setDisabledOptions] = useState<string[]>([]);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const xpAwardedRef = useRef(false);

  const startNewRun = () => {
    soundFx.play('click');
    xpAwardedRef.current = false;
    setDisabledOptions([]);
    setActiveHint(null);
    setRunState(createEndlessRun(suddenDeath, subjectFilter));
  };

  useEffect(() => {
    if (runState.phase !== 'gameover' || xpAwardedRef.current) return;
    xpAwardedRef.current = true;
    const updatedBest = recordEndlessPersonalBest(runState);
    setPersonalBest(updatedBest);

    const baseXp = Math.max(20, Math.round(runState.score / 8) + (runState.floor - 1) * 10);
    const earnedXp = xpSurgeActive ? baseXp * 2 : baseXp;
    if (xpSurgeActive) onConsumeXpSurge();

    if (runState.floor >= 10) {
      confetti({ particleCount: 90, spread: 75, origin: { y: 0.55 } });
    }

    onUpdateStats({
      xp: userStats.xp + earnedXp,
      totalCorrect: userStats.totalCorrect + Math.max(0, runState.floor - 1),
      quizzesCompleted: userStats.quizzesCompleted + 1,
    });
  }, [runState, xpSurgeActive, onConsumeXpSurge, onUpdateStats, userStats.xp, userStats.totalCorrect, userStats.quizzesCompleted]);

  const handleSelectOption = (option: string) => {
    if (runState.phase !== 'playing') return;
    const { nextState, consumedGoldenShield } = applyEndlessAnswer(
      runState,
      option,
      arcadeShieldCount > 0,
      subjectFilter
    );

    if (consumedGoldenShield) {
      onConsumeGoldenShield();
      soundFx.playPowerUp('Golden Shield Saved Run!');
    } else if (nextState.lastOutcome?.wasCorrect) {
      soundFx.playCorrect(nextState.streak);
      if (nextState.floor % 5 === 0) {
        soundFx.playStreak(nextState.streak);
      }
    } else if (nextState.phase === 'gameover') {
      soundFx.playBombExplode();
    } else {
      soundFx.playIncorrect(runState.streak);
    }

    setDisabledOptions([]);
    setActiveHint(null);
    setRunState(nextState);
  };

  const handleUse5050 = () => {
    const q = runState.currentQuestion;
    if (!q?.options || zap5050Lifelines <= 0 || disabledOptions.length > 0) return;
    onConsume5050();
    soundFx.playPowerUp('50/50 Zap');
    const wrong = q.options.filter((o) => o !== q.correct_answer);
    setDisabledOptions([...wrong].sort(() => 0.5 - Math.random()).slice(0, 2));
  };

  const handleUseHint = () => {
    const q = runState.currentQuestion;
    if (!q || hintLifelines <= 0 || activeHint) return;
    onConsumeHint();
    soundFx.playHint();
    setActiveHint(q.gamified_feedback?.hint || q.explanation);
  };

  const multiplier = Math.min(3.5, 1 + Math.floor(runState.streak / 3) * 0.5).toFixed(1);

  if (runState.phase === 'setup') {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <InfinityIcon className="w-5 h-5" />
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Endless Survival Tower
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Climb through 5 escalating difficulty tiers (Beginner → Expert). Every correct answer pushes you deeper; one mistake can end your run!
            </p>
          </div>
          <button
            type="button"
            onClick={startNewRun}
            className="min-h-11 px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Endless Run</span>
          </button>
        </div>

        {/* Personal Records Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Best Floor
            </div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {personalBest.bestFloor > 0 ? `Floor ${personalBest.bestFloor}` : '—'}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              High Score
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {personalBest.bestScore.toLocaleString()}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Highest Tier
            </div>
            <div className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
              {personalBest.highestTier}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Total Runs
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {personalBest.totalRuns}
            </div>
          </div>
        </div>

        {/* Rule & Subject Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
              Risk Rule
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setSuddenDeath(true);
                }}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                  suddenDeath
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-200'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs">
                  <Skull className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>Sudden Death (1 Mistake)</span>
                </div>
                <p className="text-[11px] opacity-80 mt-1">
                  One wrong answer immediately ends your climb. Maximum thrill!
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setSuddenDeath(false);
                }}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                  !suddenDeath
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs">
                  <Heart className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Expedition (2 Lives)</span>
                </div>
                <p className="text-[11px] opacity-80 mt-1">
                  Survive one slip-up; second mistake ends the run.
                </p>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
              Subject Domain
            </span>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_FILTERS.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    setSubjectFilter(subj);
                  }}
                  className={`min-h-9 px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    subjectFilter === subj
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {subj === 'All' ? 'All Subjects' : subj}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (runState.phase === 'gameover') {
    const floorsCleared = Math.max(0, runState.floor - 1);
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center mx-auto">
            <QuizMeIcon name={floorsCleared >= 10 ? 'trophy' : 'bolt'} className="w-8 h-8" />
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Endless Run Ended at Floor {runState.floor}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
            You cleared <strong className="text-slate-900 dark:text-white">{floorsCleared}</strong> floors and scored{' '}
            <strong className="text-amber-600 dark:text-amber-400">{runState.score.toLocaleString()} pts</strong> ({runState.currentTier} Tier).
          </p>
        </div>

        {runState.lastOutcome && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 space-y-1.5 max-w-2xl mx-auto">
            <div className="text-xs font-bold text-rose-800 dark:text-rose-200">
              Final Question Missed: &ldquo;{runState.currentQuestion?.question}&rdquo;
            </div>
            <div className="text-xs text-slate-700 dark:text-slate-300">
              Your answer: <span className="line-through text-rose-600 dark:text-rose-400">{runState.lastOutcome.selected}</span> · Correct answer:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">{runState.lastOutcome.correctAnswer}</strong>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
              {runState.lastOutcome.explanation}
            </p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto text-center tabular-nums">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">Best Streak</div>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400">{runState.bestStreakInRun}x</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">Record Floor</div>
            <div className="text-xl font-black text-indigo-600 dark:text-indigo-400">Floor {personalBest.bestFloor}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">High Score</div>
            <div className="text-xl font-black text-slate-900 dark:text-white">{personalBest.bestScore.toLocaleString()}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={startNewRun}
            className="min-h-10 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCw className="w-4 h-4" /> Climb Again
          </button>
          <button
            type="button"
            onClick={() => setRunState((prev) => ({ ...prev, phase: 'setup' }))}
            className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer"
          >
            Change Rules
          </button>
          <button
            type="button"
            onClick={onReturnLobby}
            className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer"
          >
            Arcade Lobby
          </button>
        </div>
      </div>
    );
  }

  const q = runState.currentQuestion;
  const tierColors = TIER_STYLES[runState.currentTier] || TIER_STYLES.Beginner;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
      {/* Top Endless HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 tabular-nums">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-extrabold text-sm flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Floor {runState.floor}</span>
          </div>
          <div className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${tierColors}`}>
            Tier {runState.currentTierLevel}: {runState.currentTier}
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200">
            {Array.from({ length: runState.maxLives }).map((_, i) => (
              <Heart
                key={i}
                className={`w-4 h-4 ${
                  i < runState.livesRemaining
                    ? 'text-rose-500 fill-rose-500'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            ))}
            <span>{runState.suddenDeath ? 'Sudden Death' : `${runState.livesRemaining} Left`}</span>
          </div>
          {arcadeShieldCount > 0 && (
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-pink-50 dark:bg-pink-950/50 border border-pink-200 dark:border-pink-800 text-xs font-bold text-pink-700 dark:text-pink-300">
              <Shield className="w-3.5 h-3.5" />
              <span>{arcadeShieldCount} Shield Ready</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Multiplier · {runState.streak} Streak
            </div>
            <div className="text-sm font-extrabold text-amber-600 dark:text-amber-400 flex items-center justify-end gap-1">
              <Flame className="w-3.5 h-3.5 fill-current" />
              <span>{multiplier}x</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Score</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {runState.score.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Previous Floor Feedback Banner */}
      {runState.lastOutcome && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            runState.lastOutcome.shieldBlocked
              ? 'bg-pink-50 dark:bg-pink-950/40 border-pink-200 dark:border-pink-800 text-pink-900 dark:text-pink-200'
              : runState.lastOutcome.wasCorrect
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {runState.lastOutcome.shieldBlocked ? (
              <>
                <QuizMeIcon name="shield" className="w-4 h-4 shrink-0" />
                <span>Golden Shield saved your run! Answer was &ldquo;{runState.lastOutcome.correctAnswer}&rdquo;.</span>
              </>
            ) : runState.lastOutcome.wasCorrect ? (
              <span>✓ Clean climb! +{runState.lastOutcome.pointsEarned} pts · {runState.lastOutcome.explanation}</span>
            ) : (
              <>
                <QuizMeIcon name="alert" className="w-4 h-4 shrink-0" />
                <span>Missed! 1 life lost. Correct answer was &ldquo;{runState.lastOutcome.correctAnswer}&rdquo;.</span>
              </>
            )}
          </span>
        </div>
      )}

      {/* Question Card */}
      {q && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              {q.arcadeSubject} · Floor {runState.floor} Challenge
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUse5050}
                disabled={zap5050Lifelines <= 0 || disabledOptions.length > 0}
                className="min-h-8 px-3 py-1 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1"
              >
                <Scissors className="w-3.5 h-3.5" /> 50/50 ({zap5050Lifelines})
              </button>
              <button
                type="button"
                onClick={handleUseHint}
                disabled={hintLifelines <= 0 || Boolean(activeHint)}
                className="min-h-8 px-3 py-1 rounded-lg text-xs font-semibold bg-purple-50 dark:bg-purple-950/60 text-purple-900 dark:text-purple-300 border border-purple-200 dark:border-purple-800 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1"
              >
                <HelpCircle className="w-3.5 h-3.5" /> Hint ({hintLifelines})
              </button>
            </div>
          </div>

          <h4 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
            {q.question}
          </h4>

          {activeHint && (
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-medium text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Hint: {activeHint}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {q.options?.map((opt, idx) => {
              const isDisabled = disabledOptions.includes(opt);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => handleSelectOption(opt)}
                  className={`min-h-14 p-4 rounded-xl border text-left text-sm sm:text-base font-semibold transition-colors cursor-pointer flex items-center gap-3 ${
                    isDisabled
                      ? 'opacity-35 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 line-through cursor-not-allowed text-slate-400'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-amber-500 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 text-slate-900 dark:text-white'
                  }`}
                >
                  <span className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {['A', 'B', 'C', 'D'][idx]}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
