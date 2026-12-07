import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Keyboard,
  Play,
  RotateCw,
  Skull,
  Users,
  XCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundFx } from '../../utils/audio';
import { UserStats } from '../../types/quiz';
import {
  advanceLastStandingNextRound,
  createLastStandingMatch,
  evaluateLastStandingRound,
  LastStandingState,
} from '../../utils/arcadeModesEngine';
import { QuizMeIcon } from '../icons/QuizMeIcons';

interface LastStudentStandingViewProps {
  userStats: UserStats;
  onUpdateStats: (newStats: Partial<UserStats>) => void;
  defaultPlayerName?: string;
  xpSurgeActive: boolean;
  onConsumeXpSurge: () => void;
  onReturnLobby: () => void;
}

const ROUND_TIME_SECONDS = 12;

export const LastStudentStandingView: React.FC<LastStudentStandingViewProps> = ({
  userStats,
  onUpdateStats,
  defaultPlayerName = 'You',
  xpSurgeActive,
  onConsumeXpSurge,
  onReturnLobby,
}) => {
  const [playerCount, setPlayerCount] = useState<number>(8);
  const [humanCount, setHumanCount] = useState<1 | 2>(1);
  const [p1Name, setP1Name] = useState(defaultPlayerName);
  const [p2Name, setP2Name] = useState('Player 2');
  const [match, setMatch] = useState<LastStandingState>(() => ({
    ...createLastStandingMatch({ playerCount: 8, humanCount: 1, p1Name: defaultPlayerName }),
    phase: 'setup',
  }));
  const [secondsLeft, setSecondsLeft] = useState<number>(ROUND_TIME_SECONDS);
  const xpAwardedRef = useRef(false);
  const matchRef = useRef(match);
  matchRef.current = match;

  const startMatch = () => {
    soundFx.play('click');
    xpAwardedRef.current = false;
    setSecondsLeft(ROUND_TIME_SECONDS);
    setMatch(
      createLastStandingMatch({
        playerCount,
        humanCount,
        p1Name,
        p2Name,
      })
    );
  };

  const resolveCurrentRound = () => {
    const current = matchRef.current;
    if (current.phase !== 'playing') return;
    const resolved = evaluateLastStandingRound(current);
    const summary = resolved.lastRoundSummary;

    if (resolved.phase === 'champion') {
      soundFx.playVictory();
      confetti({ particleCount: 110, spread: 85, origin: { y: 0.5 } });
    } else if (summary && summary.eliminatedNames.length > 0) {
      soundFx.playEliminated(summary.eliminatedNames[0]);
    } else {
      soundFx.playRoundClear();
    }
    setMatch(resolved);
  };

  // Round countdown timer
  useEffect(() => {
    if (match.phase !== 'playing') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        if (prev <= 4) {
          soundFx.playUrgentTick(prev - 1);
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [match.phase, match.round]);

  // Auto-resolve round when timer hits 0
  useEffect(() => {
    if (match.phase === 'playing' && secondsLeft <= 0) {
      resolveCurrentRound();
    }
  }, [match.phase, secondsLeft]);

  // Auto-resolve immediately once all alive human seats have answered
  useEffect(() => {
    if (match.phase !== 'playing') return;
    const aliveHumans = match.competitors.filter((c) => c.alive && c.isHuman);
    if (aliveHumans.length === 0) return;
    const allHumansLocked = aliveHumans.every((h) => Boolean(match.humanAnswers[h.id]));
    if (allHumansLocked) {
      const t = window.setTimeout(() => {
        resolveCurrentRound();
      }, 280);
      return () => window.clearTimeout(t);
    }
  }, [match.phase, match.humanAnswers, match.competitors]);

  // Award XP when champion emerges
  useEffect(() => {
    if (match.phase !== 'champion' || xpAwardedRef.current) return;
    xpAwardedRef.current = true;
    const p1 = match.competitors.find((c) => c.id === 'human_p1');
    const p2 = match.competitors.find((c) => c.id === 'human_p2');
    const humanWon = Boolean(match.winner?.isHuman);
    const totalHumanCorrect = (p1?.correctCount ?? 0) + (p2?.correctCount ?? 0);
    const baseXp = Math.max(30, totalHumanCorrect * 20 + (humanWon ? 120 : 25));
    const finalXp = xpSurgeActive ? baseXp * 2 : baseXp;
    if (xpSurgeActive) onConsumeXpSurge();

    onUpdateStats({
      xp: userStats.xp + finalXp,
      totalCorrect: userStats.totalCorrect + totalHumanCorrect,
      quizzesCompleted: userStats.quizzesCompleted + 1,
    });
  }, [match.phase, match.winner, match.competitors, xpSurgeActive, onConsumeXpSurge, onUpdateStats, userStats.xp, userStats.totalCorrect, userStats.quizzesCompleted]);

  const submitHumanAnswer = (competitorId: string, option: string) => {
    setMatch((prev) => {
      if (prev.phase !== 'playing') return prev;
      const comp = prev.competitors.find((c) => c.id === competitorId);
      if (!comp || !comp.alive || prev.humanAnswers[competitorId]) return prev;
      soundFx.playSelect();
      return {
        ...prev,
        humanAnswers: {
          ...prev.humanAnswers,
          [competitorId]: option,
        },
      };
    });
  };

  // Keyboard shortcuts: P1 uses 1-4; in 2-Human mode P2 uses 7-0
  useEffect(() => {
    if (match.phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const p1Keys: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
      const p2Keys: Record<string, number> = { '7': 0, '8': 1, '9': 2, '0': 3 };
      const q = matchRef.current.currentQuestion;
      if (e.key in p1Keys) {
        const opt = q.options?.[p1Keys[e.key]];
        if (opt) {
          e.preventDefault();
          submitHumanAnswer('human_p1', opt);
        }
      } else if (humanCount === 2 && e.key in p2Keys) {
        const opt = q.options?.[p2Keys[e.key]];
        if (opt) {
          e.preventDefault();
          submitHumanAnswer('human_p2', opt);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [match.phase, humanCount]);

  const handleNextRound = () => {
    soundFx.play('click');
    setSecondsLeft(ROUND_TIME_SECONDS);
    setMatch((prev) => advanceLastStandingNextRound(prev));
  };

  if (match.phase === 'setup') {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Last Student Standing
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Multiple contenders answer the same question each round. Wrong answers eliminate players immediately until only one survivor remains!
            </p>
          </div>
          <button
            type="button"
            onClick={startMatch}
            className="min-h-11 px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Enter Elimination Arena</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
              Lobby Mode
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setHumanCount(1);
                }}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                  humanCount === 1
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-indigo-900 dark:text-indigo-200'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-bold text-xs">1 Player vs Classmates</div>
                <p className="text-[11px] opacity-80 mt-1">
                  Outlast AI scholar bots across escalating elimination rounds.
                </p>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setHumanCount(2);
                }}
                className={`p-3.5 rounded-xl border text-left cursor-pointer transition-colors ${
                  humanCount === 2
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-indigo-900 dark:text-indigo-200'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="font-bold text-xs">2 Local Players + Bots</div>
                <p className="text-[11px] opacity-80 mt-1">
                  P1 uses Keys 1–4; P2 uses Keys 7–0 in the same elimination lobby!
                </p>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
              Total Competitors in Lobby
            </span>
            <div className="flex flex-wrap gap-2">
              {[4, 6, 8, 10, 12].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    setPlayerCount(cnt);
                  }}
                  className={`min-h-10 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer tabular-nums transition-colors ${
                    playerCount === cnt
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {cnt} Students
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Player 1 Name (Keys 1–4)
            </span>
            <input
              type="text"
              maxLength={18}
              value={p1Name}
              onChange={(e) => setP1Name(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white"
            />
          </label>
          {humanCount === 2 && (
            <label className="space-y-1 block">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Player 2 Name (Keys 7–0)
              </span>
              <input
                type="text"
                maxLength={18}
                value={p2Name}
                onChange={(e) => setP2Name(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white"
              />
            </label>
          )}
        </div>
      </div>
    );
  }

  const aliveList = match.competitors.filter((c) => c.alive);
  const aliveHumans = aliveList.filter((c) => c.isHuman);
  const p1 = match.competitors.find((c) => c.id === 'human_p1');
  const p2 = match.competitors.find((c) => c.id === 'human_p2');

  return (
    <div className="space-y-5">
      {/* Top Elimination Status Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 tabular-nums">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold uppercase tracking-wider">
              Round {match.round}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white">
              {aliveList.length} / {match.competitors.length} Students Standing
            </span>
            {match.phase === 'playing' && (
              <span
                className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 ${
                  secondsLeft <= 4
                    ? 'bg-rose-600 text-white border-rose-500'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                }`}
              >
                <Clock className="w-3.5 h-3.5" /> {secondsLeft}s
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMatch((prev) => ({ ...prev, phase: 'setup' }))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            New Lobby
          </button>
        </div>

        {/* Live Competitor Roster Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {match.competitors.map((comp) => (
            <div
              key={comp.id}
              className={`p-3 rounded-xl border text-left transition-all ${
                comp.alive
                  ? comp.isHuman
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 dark:border-indigo-700 text-slate-900 dark:text-white'
                    : 'bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/70 text-slate-900 dark:text-white'
                  : 'bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-65'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <QuizMeIcon name={comp.avatar} className="w-5 h-5 shrink-0" />
                {comp.alive ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-500" />
                )}
              </div>
              <div className={`text-xs font-bold truncate mt-1 ${!comp.alive ? 'line-through' : ''}`}>
                {comp.name}
              </div>
              <div className="text-[10px] font-semibold">
                {comp.alive
                  ? match.phase === 'playing' && comp.isHuman && match.humanAnswers[comp.id]
                    ? 'Locked In'
                    : 'Alive'
                  : `Out R${comp.eliminatedRound}`}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* PLAYING ROUND VIEW */}
      {match.phase === 'playing' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              Elimination Question · {match.currentQuestion.arcadeSubject} ({match.currentQuestion.tier})
            </span>
            {humanCount === 2 && (
              <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                <Keyboard className="w-3.5 h-3.5" /> P1 Keys 1–4 · P2 Keys 7–0
              </span>
            )}
          </div>

          <h4 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
            {match.currentQuestion.question}
          </h4>

          {/* If all humans were eliminated, offer spectator advance */}
          {aliveHumans.length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-center space-y-3">
              <div className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1.5">
                <Skull className="w-4 h-4" /> You were eliminated — {aliveList.length} contenders remain!
              </div>
              <button
                type="button"
                onClick={resolveCurrentRound}
                className="min-h-10 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl cursor-pointer"
              >
                Simulate This Round
              </button>
            </div>
          ) : humanCount === 1 && p1?.alive ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {match.currentQuestion.options?.map((opt, idx) => {
                const locked = match.humanAnswers.human_p1 === opt;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(match.humanAnswers.human_p1)}
                    onClick={() => submitHumanAnswer('human_p1', opt)}
                    className={`min-h-14 p-4 rounded-xl border text-left text-sm sm:text-base font-semibold transition-colors cursor-pointer flex items-center gap-3 ${
                      locked
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-rose-500 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 text-slate-900 dark:text-white disabled:opacity-60'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { player: p1, keys: ['1', '2', '3', '4'], accent: 'border-indigo-300 dark:border-indigo-700' },
                { player: p2, keys: ['7', '8', '9', '0'], accent: 'border-rose-300 dark:border-rose-700' },
              ].map(({ player, keys, accent }) =>
                player ? (
                  <div key={player.id} className={`p-4 rounded-2xl border-2 ${accent} space-y-2.5`}>
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span className="text-slate-900 dark:text-white">{player.name}</span>
                      <span className={player.alive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                        {!player.alive
                          ? `Eliminated R${player.eliminatedRound}`
                          : match.humanAnswers[player.id]
                          ? 'Answer Locked ✓'
                          : `Keys ${keys[0]}–${keys[3]}`}
                      </span>
                    </div>
                    {player.alive && (
                      <div className="grid grid-cols-1 gap-2">
                        {match.currentQuestion.options?.map((opt, idx) => {
                          const locked = match.humanAnswers[player.id] === opt;
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={Boolean(match.humanAnswers[player.id])}
                              onClick={() => submitHumanAnswer(player.id, opt)}
                              className={`min-h-11 p-3 rounded-xl border text-left text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2.5 ${
                                locked
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white disabled:opacity-60'
                              }`}
                            >
                              <span className="w-6 h-6 rounded bg-slate-900 text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                                {keys[idx]}
                              </span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : null
              )}
            </div>
          )}
        </div>
      )}

      {/* ROUND RESULT FEED */}
      {match.phase === 'round_result' && match.lastRoundSummary && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5 text-center">
          <div className="space-y-1.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Round {match.lastRoundSummary.round} Resolution
            </div>
            <h4 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white inline-flex items-center justify-center gap-2">
              <QuizMeIcon
                name={
                  match.lastRoundSummary.suddenSaveTriggered
                    ? 'bolt'
                    : match.lastRoundSummary.eliminatedNames.length > 0
                    ? 'alert'
                    : 'shield'
                }
                className="w-5 h-5 shrink-0"
              />
              <span>
                {match.lastRoundSummary.suddenSaveTriggered
                  ? 'Sudden Save! Everyone Missed — All Survivors Advance!'
                  : match.lastRoundSummary.eliminatedNames.length > 0
                  ? `${match.lastRoundSummary.eliminatedNames.length} Eliminated!`
                  : 'Clean Round! Nobody Eliminated'}
              </span>
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Correct answer: <strong className="text-emerald-600 dark:text-emerald-400">{match.lastRoundSummary.correctAnswer}</strong>
            </p>
          </div>

          {match.lastRoundSummary.eliminatedNames.length > 0 && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-800 dark:text-rose-200 max-w-lg mx-auto">
              Eliminated this round: {match.lastRoundSummary.eliminatedNames.join(', ')}
            </div>
          )}

          <button
            type="button"
            onClick={handleNextRound}
            className="min-h-11 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl cursor-pointer transition-colors"
          >
            Start Round {match.round + 1} ({aliveList.length} Remaining)
          </button>
        </div>
      )}

      {/* CHAMPION PODIUM */}
      {match.phase === 'champion' && match.winner && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 text-center">
          <div className="space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto">
              <QuizMeIcon name={match.winner.avatar} className="w-8 h-8" />
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <Crown className="w-4 h-4" /> Last Student Standing Champion
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {match.winner.name} Outlasted All {match.competitors.length} Contenders!
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 tabular-nums">
              Survived {match.round} elimination rounds · {match.winner.correctCount} accurate strikes
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={startMatch}
              className="min-h-10 px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCw className="w-4 h-4" /> Play Another Royale
            </button>
            <button
              type="button"
              onClick={() => setMatch((prev) => ({ ...prev, phase: 'setup' }))}
              className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer"
            >
              Lobby Settings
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
      )}
    </div>
  );
};
