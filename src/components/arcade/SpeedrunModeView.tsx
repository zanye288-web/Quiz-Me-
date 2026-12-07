import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Gauge,
  Keyboard,
  Play,
  RotateCw,
  Timer,
  Trophy,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundFx } from '../../utils/audio';
import { UserStats } from '../../types/quiz';
import {
  applySpeedrunAnswer,
  createSpeedrunState,
  formatSpeedrunMs,
  loadSpeedrunLeaderboard,
  recordSpeedrunEntry,
  SPEEDRUN_MISTAKE_PENALTY_MS,
  SpeedrunCategory,
  SpeedrunLeaderboardEntry,
  SpeedrunLength,
  SpeedrunRunState,
} from '../../utils/arcadeModesEngine';
import { QuizMeIcon } from '../icons/QuizMeIcons';

interface SpeedrunModeViewProps {
  userStats: UserStats;
  onUpdateStats: (newStats: Partial<UserStats>) => void;
  defaultPlayerName?: string;
  xpSurgeActive: boolean;
  onConsumeXpSurge: () => void;
  onReturnLobby: () => void;
}

export const SpeedrunModeView: React.FC<SpeedrunModeViewProps> = ({
  userStats,
  onUpdateStats,
  defaultPlayerName = 'You',
  xpSurgeActive,
  onConsumeXpSurge,
  onReturnLobby,
}) => {
  const [runnerName, setRunnerName] = useState(defaultPlayerName);
  const [category, setCategory] = useState<SpeedrunCategory>('all');
  const [length, setLength] = useState<SpeedrunLength>(5);
  const [run, setRun] = useState<SpeedrunRunState>(() => ({
    ...createSpeedrunState('all', 5),
    phase: 'setup',
  }));
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);
  const [leaderboard, setLeaderboard] = useState<SpeedrunLeaderboardEntry[]>(() =>
    loadSpeedrunLeaderboard(5, 'all_tracks')
  );
  const [lastSubmission, setLastSubmission] = useState<{
    rank: number;
    isNewPersonalBest: boolean;
    finalTimeMs: number;
  } | null>(null);
  const recordedRef = useRef(false);
  const runRef = useRef(run);
  runRef.current = run;

  const refreshBoard = (len: SpeedrunLength, cat: SpeedrunCategory | 'all_tracks' = 'all_tracks') => {
    setLeaderboard(loadSpeedrunLeaderboard(len, cat));
  };

  useEffect(() => {
    refreshBoard(length, 'all_tracks');
  }, [length]);

  const startSpeedrun = () => {
    soundFx.play('click');
    recordedRef.current = false;
    setLastSubmission(null);
    const nowMs = Date.now();
    setLiveElapsedMs(0);
    setRun(createSpeedrunState(category, length, nowMs));
  };

  // High-frequency stopwatch display during active Speedrun
  useEffect(() => {
    if (run.phase !== 'running') return;
    const timer = window.setInterval(() => {
      setLiveElapsedMs(Date.now() - run.startedAtMs);
    }, 50);
    return () => window.clearInterval(timer);
  }, [run.phase, run.startedAtMs]);

  const handleAnswer = (opt: string) => {
    if (runRef.current.phase !== 'running') return;
    const nowMs = Date.now();
    const nextRun = applySpeedrunAnswer(runRef.current, opt, nowMs);
    const lastSplit = nextRun.splits[nextRun.splits.length - 1];

    if (lastSplit?.isCorrect) {
      soundFx.playSpeedBonus();
    } else {
      soundFx.playIncorrect(0);
    }

    if (nextRun.phase === 'finished' && !recordedRef.current) {
      recordedRef.current = true;
      setLiveElapsedMs(nextRun.rawElapsedMs);
      const res = recordSpeedrunEntry(nextRun, runnerName);
      setLastSubmission({
        rank: res.rank,
        isNewPersonalBest: res.isNewPersonalBest,
        finalTimeMs: res.entry.finalTimeMs,
      });
      setLeaderboard(loadSpeedrunLeaderboard(nextRun.length, 'all_tracks'));

      soundFx.playVictory();
      if (res.rank <= 3 || res.isNewPersonalBest) {
        confetti({ particleCount: 95, spread: 75, origin: { y: 0.55 } });
      }

      const baseXp = Math.max(30, nextRun.correctCount * 15 + (res.rank <= 3 ? 60 : 15));
      const finalXp = xpSurgeActive ? baseXp * 2 : baseXp;
      if (xpSurgeActive) onConsumeXpSurge();
      onUpdateStats({
        xp: userStats.xp + finalXp,
        totalCorrect: userStats.totalCorrect + nextRun.correctCount,
        quizzesCompleted: userStats.quizzesCompleted + 1,
      });
    }

    setRun(nextRun);
  };

  // Keyboard 1-4 shortcuts for ultra-fast Speedrun inputs
  useEffect(() => {
    if (run.phase !== 'running') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const map: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
      if (e.key in map) {
        const q = runRef.current.questions[runRef.current.currentIndex];
        const opt = q?.options?.[map[e.key]];
        if (opt) {
          e.preventDefault();
          handleAnswer(opt);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const targetRecordMs = useMemo(() => {
    const filtered = loadSpeedrunLeaderboard(length, category);
    return filtered[0]?.finalTimeMs ?? null;
  }, [length, category, leaderboard]);

  if (run.phase === 'setup') {
    return (
      <div className="space-y-5">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-cyan-100 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800/70 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
                  <Timer className="w-5 h-5" />
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  Speedrun Time Trial
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Finish a fixed quiz sprint as fast as possible! Use keys <strong className="font-mono">1–4</strong> or tap options. Each miss adds a <strong className="tabular-nums">+{(SPEEDRUN_MISTAKE_PENALTY_MS / 1000).toFixed(1)}s</strong> penalty.
              </p>
            </div>
            <button
              type="button"
              onClick={startSpeedrun}
              className="min-h-11 px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Time Trial</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <label className="space-y-1.5 block">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Runner Tag (Leaderboard Name)
              </span>
              <input
                type="text"
                maxLength={22}
                value={runnerName}
                onChange={(e) => setRunnerName(e.target.value)}
                placeholder="Your Name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Sprint Length
              </span>
              <div className="flex flex-wrap gap-2">
                {([5, 8, 10] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setLength(cnt);
                    }}
                    className={`min-h-10 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer tabular-nums transition-colors ${
                      length === cnt
                        ? 'bg-cyan-600 text-white border-cyan-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {cnt} Qs
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Track Category
              </span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['all', 'All'],
                    ['stem', 'STEM'],
                    ['humanities', 'Humanities'],
                  ] as Array<[SpeedrunCategory, string]>
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setCategory(cat);
                    }}
                    className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      category === cat
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Speedrun Leaderboard Table */}
        <SpeedrunLeaderboardCard entries={leaderboard} length={length} />
      </div>
    );
  }

  if (run.phase === 'running') {
    const q = run.questions[run.currentIndex];
    const currentTotalMs = liveElapsedMs + run.penaltyMs;
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        {/* Precision Stopwatch HUD */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 tabular-nums">
          <div className="flex items-center gap-3">
            <div className="px-4 py-2.5 rounded-xl bg-slate-950 text-cyan-300 border border-cyan-500/40 font-mono text-2xl font-black flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-cyan-400" />
              <span>{formatSpeedrunMs(currentTotalMs)}</span>
            </div>
            {run.penaltyMs > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold">
                +{(run.penaltyMs / 1000).toFixed(0)}s Penalty
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold">
            {targetRecordMs !== null && (
              <div className="text-right">
                <div className="text-slate-500 dark:text-slate-400">Record to Beat</div>
                <div className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  {formatSpeedrunMs(targetRecordMs)}
                </div>
              </div>
            )}
            <div className="text-right">
              <div className="text-slate-500 dark:text-slate-400">Progress</div>
              <div className="font-bold text-slate-900 dark:text-white">
                {run.currentIndex + 1} / {run.questions.length}
              </div>
            </div>
          </div>
        </div>

        {/* Live Splits Progress Bar */}
        <div className="flex items-center gap-1.5">
          {run.questions.map((item, idx) => {
            const split = run.splits[idx];
            const isCurrent = idx === run.currentIndex;
            return (
              <div
                key={item.id}
                className={`h-2.5 flex-1 rounded-full transition-colors ${
                  split
                    ? split.isCorrect
                      ? 'bg-emerald-500'
                      : 'bg-rose-500'
                    : isCurrent
                    ? 'bg-cyan-500'
                    : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            );
          })}
        </div>

        {q && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs font-semibold text-cyan-700 dark:text-cyan-400">
              <span>
                {q.arcadeSubject} · Question {run.currentIndex + 1}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-500 dark:text-slate-400">
                <Keyboard className="w-3.5 h-3.5" /> Press 1–4 for fastest input
              </span>
            </div>

            <h4 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
              {q.question}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {q.options?.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAnswer(opt)}
                  className="min-h-14 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-cyan-500 hover:bg-cyan-50/70 dark:hover:bg-cyan-950/40 text-left text-sm sm:text-base font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer flex items-center gap-3"
                >
                  <span className="w-7 h-7 rounded-lg bg-cyan-600 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span>{opt}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // FINISHED VIEW + FULL LEADERBOARD COMPARISON
  const finalMs = run.rawElapsedMs + run.penaltyMs;
  const accuracy = Math.round((run.correctCount / Math.max(1, run.questions.length)) * 100);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        <div className="text-center space-y-2 tabular-nums">
          <div className="w-14 h-14 rounded-2xl bg-cyan-100 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 flex items-center justify-center mx-auto">
            <QuizMeIcon name={lastSubmission && lastSubmission.rank <= 3 ? 'trophy' : 'timer'} className="w-7 h-7" />
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Speedrun Complete · {formatSpeedrunMs(finalMs)}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Ranked <strong className="text-cyan-600 dark:text-cyan-400">#{lastSubmission?.rank ?? 1}</strong> on the {run.length}-Question Leaderboard
            {lastSubmission?.isNewPersonalBest ? ' · New Personal Best!' : ''}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center tabular-nums">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Raw Time</div>
            <div className="text-lg font-black text-slate-900 dark:text-white font-mono">
              {formatSpeedrunMs(run.rawElapsedMs)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Time Penalty</div>
            <div className="text-lg font-black text-rose-600 dark:text-rose-400 font-mono">
              +{formatSpeedrunMs(run.penaltyMs)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Final Time</div>
            <div className="text-lg font-black text-cyan-600 dark:text-cyan-400 font-mono">
              {formatSpeedrunMs(finalMs)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Accuracy</div>
            <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
              {run.correctCount}/{run.questions.length} ({accuracy}%)
            </div>
          </div>
        </div>

        {/* Question Splits */}
        <div className="space-y-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-cyan-500" /> Split Timestamps
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 tabular-nums">
            {run.splits.map((s) => (
              <div
                key={s.questionIndex}
                className={`p-2.5 rounded-xl border text-xs ${
                  s.isCorrect
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="font-bold">
                  Q{s.questionIndex} {s.isCorrect ? '✓' : '✗ +3s'}
                </div>
                <div className="font-mono text-[11px] opacity-85">
                  Split {(s.responseMs / 1000).toFixed(2)}s
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={startSpeedrun}
            className="min-h-10 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCw className="w-4 h-4" /> Run Again
          </button>
          <button
            type="button"
            onClick={() => setRun((prev) => ({ ...prev, phase: 'setup' }))}
            className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer"
          >
            Change Track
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

      <SpeedrunLeaderboardCard entries={leaderboard} length={run.length} />
    </div>
  );
};

const SpeedrunLeaderboardCard: React.FC<{
  entries: SpeedrunLeaderboardEntry[];
  length: SpeedrunLength;
}> = ({ entries, length }) => (
  <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Trophy className="w-4 h-4 text-amber-500" />
        <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
          Speedrun Leaderboard · {length}-Question Sprints
        </h4>
      </div>
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
        Ranked by Final Time (Raw + Penalties)
      </span>
    </div>

    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
      <table className="w-full text-left text-xs tabular-nums">
        <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
          <tr>
            <th className="px-3.5 py-2.5 font-semibold">Rank</th>
            <th className="px-3.5 py-2.5 font-semibold">Scholar</th>
            <th className="px-3.5 py-2.5 font-semibold">Track</th>
            <th className="px-3.5 py-2.5 font-semibold">Raw</th>
            <th className="px-3.5 py-2.5 font-semibold">Penalty</th>
            <th className="px-3.5 py-2.5 font-semibold">Final Time</th>
            <th className="px-3.5 py-2.5 font-semibold">Accuracy</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {entries.slice(0, 10).map((entry, idx) => (
            <tr
              key={entry.id}
              className={
                entry.isCurrentUser
                  ? 'bg-cyan-50/70 dark:bg-cyan-950/30 font-semibold text-slate-900 dark:text-white'
                  : 'text-slate-700 dark:text-slate-200'
              }
            >
              <td className="px-3.5 py-2.5 font-mono font-bold">
                {idx === 0 ? (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <Crown className="w-3.5 h-3.5" /> #1
                  </span>
                ) : (
                  `#${idx + 1}`
                )}
              </td>
              <td className="px-3.5 py-2.5">
                <span className="font-bold">{entry.playerName}</span>
                {entry.isCurrentUser && (
                  <span className="ml-1.5 text-[10px] font-extrabold uppercase text-cyan-700 dark:text-cyan-300">
                    (You)
                  </span>
                )}
                {entry.badge && (
                  <span className="ml-1.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    · {entry.badge}
                  </span>
                )}
              </td>
              <td className="px-3.5 py-2.5 uppercase text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {entry.category}
              </td>
              <td className="px-3.5 py-2.5 font-mono">{formatSpeedrunMs(entry.rawTimeMs)}</td>
              <td className="px-3.5 py-2.5 font-mono text-rose-600 dark:text-rose-400">
                {entry.penaltyMs > 0 ? `+${(entry.penaltyMs / 1000).toFixed(0)}s` : '—'}
              </td>
              <td className="px-3.5 py-2.5 font-mono font-extrabold text-cyan-700 dark:text-cyan-300">
                {formatSpeedrunMs(entry.finalTimeMs)}
              </td>
              <td className="px-3.5 py-2.5 font-semibold">{entry.accuracyPercent}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);
