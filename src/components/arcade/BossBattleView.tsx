import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  HeartPulse,
  HelpCircle,
  RotateCw,
  Scissors,
  Shield,
  Sparkles,
  Sword,
  Zap,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundFx } from '../../utils/audio';
import { UserStats } from '../../types/quiz';
import {
  applyBossBattleAnswer,
  BossBattleState,
  BossProfile,
  createBossBattleState,
  EDUCATIONAL_BOSSES,
  useBossBattlePotion,
} from '../../utils/arcadeModesEngine';
import { QuizMeIcon } from '../icons/QuizMeIcons';

interface BossBattleViewProps {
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

export const BossBattleView: React.FC<BossBattleViewProps> = ({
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
  const [battle, setBattle] = useState<BossBattleState>(() =>
    createBossBattleState(EDUCATIONAL_BOSSES[0])
  );
  const [disabledOptions, setDisabledOptions] = useState<string[]>([]);
  const [activeHint, setActiveHint] = useState<string | null>(null);
  const rewardClaimedRef = useRef(false);

  const startBattle = (boss: BossProfile) => {
    soundFx.playBossWave(boss.name);
    rewardClaimedRef.current = false;
    setDisabledOptions([]);
    setActiveHint(null);
    setBattle(createBossBattleState(boss));
  };

  useEffect(() => {
    if (battle.status !== 'won' || rewardClaimedRef.current) return;
    rewardClaimedRef.current = true;
    soundFx.playVictory();
    confetti({ particleCount: 110, spread: 85, origin: { y: 0.5 } });
    const earnedXp = xpSurgeActive ? battle.boss.rewardXp * 2 : battle.boss.rewardXp;
    if (xpSurgeActive) onConsumeXpSurge();
    onUpdateStats({
      xp: userStats.xp + earnedXp,
      gems: userStats.gems + battle.boss.rewardGems,
      badges: Array.from(new Set([...userStats.badges, 'boss_slayer'])),
    });
  }, [battle.status, battle.boss, xpSurgeActive, onConsumeXpSurge, onUpdateStats, userStats.xp, userStats.gems, userStats.badges]);

  const handleAnswer = (opt: string) => {
    if (battle.status !== 'active') return;
    const { nextState, consumedGoldenShield } = applyBossBattleAnswer(
      battle,
      opt,
      arcadeShieldCount > 0
    );

    if (consumedGoldenShield) {
      onConsumeGoldenShield();
      soundFx.playPowerUp('Golden Shield Blocked Counterattack!');
    } else if (nextState.bossHp < battle.bossHp) {
      const isCrit = nextState.combo % 3 === 0 || battle.currentQuestion.arcadeSubject === battle.boss.weaknessSubject;
      soundFx.playBossHit(isCrit);
    } else if (nextState.status === 'lost') {
      soundFx.playBombExplode();
    } else {
      soundFx.playWrong();
    }

    setDisabledOptions([]);
    setActiveHint(null);
    setBattle(nextState);
  };

  const handlePotion = () => {
    if (battle.status !== 'active' || battle.potionsRemaining <= 0) return;
    soundFx.playPowerUp('Scholar Tonic');
    setBattle((prev) => useBossBattlePotion(prev));
  };

  const handleUse5050 = () => {
    const q = battle.currentQuestion;
    if (!q.options || zap5050Lifelines <= 0 || disabledOptions.length > 0) return;
    onConsume5050();
    soundFx.playPowerUp('50/50 Zap');
    const wrong = q.options.filter((o) => o !== q.correct_answer);
    setDisabledOptions([...wrong].sort(() => 0.5 - Math.random()).slice(0, 2));
  };

  const handleUseHint = () => {
    if (hintLifelines <= 0 || activeHint) return;
    onConsumeHint();
    soundFx.playHint();
    setActiveHint(battle.currentQuestion.gamified_feedback?.hint || battle.currentQuestion.explanation);
  };

  const isWeaknessQuestion = battle.currentQuestion.arcadeSubject === battle.boss.weaknessSubject;
  const comboCharge = battle.combo % 3;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
      {/* Boss Selector & Arena Header */}
      <div className={`rounded-2xl p-5 sm:p-6 bg-gradient-to-r ${battle.boss.gradient} text-white border border-slate-800 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-slate-950/70 rounded-xl flex items-center justify-center border border-white/20 shrink-0">
              <QuizMeIcon name={battle.boss.avatar} className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl sm:text-2xl font-bold text-white">{battle.boss.name}</h3>
                {battle.bossEnraged && battle.status === 'active' && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    Enraged (+8 ATK)
                  </span>
                )}
              </div>
              <p className="text-xs text-amber-300 font-medium">
                {battle.boss.title} · Weak to {battle.boss.weaknessSubject} · ATK {battle.boss.attackPower}
              </p>
            </div>
          </div>

          <div className="flex gap-1.5 flex-wrap">
            {EDUCATIONAL_BOSSES.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => startBattle(b)}
                className={`min-h-9 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  battle.boss.id === b.id
                    ? 'bg-amber-400 text-slate-950 border-amber-400'
                    : 'bg-slate-950/50 text-white border-white/20 hover:bg-slate-950/80'
                }`}
              >
                <QuizMeIcon name={b.avatar} className="w-3.5 h-3.5 shrink-0" />
                <span>{b.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Dual Health Bars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-rose-200">
              <span>Boss HP</span>
              <span>{battle.bossHp} / {battle.boss.maxHp} HP</span>
            </div>
            <div className="w-full h-3.5 bg-slate-950/70 rounded-full border border-white/15 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-500 to-rose-400 rounded-full transition-all duration-300"
                style={{ width: `${Math.max(0, (battle.bossHp / battle.boss.maxHp) * 100)}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <span className="inline-flex items-center gap-1.5">
                <span>Your HP</span>
                {battle.isGuarding && (
                  <span className="inline-flex items-center gap-1">
                    <span>·</span>
                    <QuizMeIcon name="shield" className="w-3.5 h-3.5 shrink-0" />
                    <span>Guarding</span>
                  </span>
                )}
              </span>
              <span>{battle.playerHp} / {battle.playerMaxHp} HP</span>
            </div>
            <div className="w-full h-3.5 bg-slate-950/70 rounded-full border border-emerald-400/25 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full transition-all duration-300"
                style={{ width: `${Math.max(0, (battle.playerHp / battle.playerMaxHp) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {battle.lastBanner && (
          <div className="px-3.5 py-2 rounded-xl bg-slate-950/60 border border-white/15 text-center font-bold text-xs sm:text-sm text-amber-200">
            {battle.lastBanner}
          </div>
        )}
      </div>

      {/* Active Combat Panel */}
      {battle.status === 'active' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Turn {battle.turn} · {battle.currentQuestion.arcadeSubject}
                </span>
                {isWeaknessQuestion && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[11px] font-bold">
                    <Zap className="w-3 h-3" /> Super Effective (+12 DMG)
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold tabular-nums">
                  <Flame className="w-3 h-3" /> Ultimate Charge: {comboCharge}/3
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePotion}
                  disabled={battle.potionsRemaining <= 0 || battle.playerHp >= battle.playerMaxHp}
                  className="min-h-8 px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1"
                  title="Restore +30 HP and brace Guard for next hit"
                >
                  <HeartPulse className="w-3.5 h-3.5" /> Tonic ({battle.potionsRemaining})
                </button>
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

            <h4 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
              {battle.currentQuestion.question}
            </h4>

            {activeHint && (
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 rounded-xl border border-indigo-200 dark:border-indigo-800 text-xs font-medium flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Hint: {activeHint}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {battle.currentQuestion.options?.map((opt, i) => {
                const isDisabled = disabledOptions.includes(opt);
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleAnswer(opt)}
                    className={`min-h-14 p-4 rounded-xl border font-semibold text-left text-sm transition-colors cursor-pointer flex items-center gap-3 ${
                      isDisabled
                        ? 'opacity-35 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 line-through cursor-not-allowed text-slate-400'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-rose-500 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 text-slate-900 dark:text-white'
                    }`}
                  >
                    <span className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {['A', 'B', 'C', 'D'][i]}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Combat Log */}
          <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sword className="w-3.5 h-3.5 text-rose-500" /> Combat Log
              </span>
              {arcadeShieldCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-pink-600 dark:text-pink-400">
                  <Shield className="w-3 h-3" /> {arcadeShieldCount} Shield
                </span>
              )}
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {battle.combatLog.map((entry) => (
                <div
                  key={entry.id}
                  className={`p-2.5 rounded-xl text-xs border ${
                    entry.actor === 'player'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                      : entry.actor === 'boss'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
                      : 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/60 text-indigo-900 dark:text-indigo-200'
                  }`}
                >
                  <span className="font-mono font-bold opacity-70 mr-1.5">T{entry.turn}</span>
                  <span>{entry.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : battle.status === 'won' ? (
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 flex items-center justify-center mx-auto">
            <QuizMeIcon name="crown" className="w-8 h-8 text-amber-500" />
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
            Victory! {battle.boss.name} Defeated
          </h3>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300 italic max-w-lg mx-auto">
            &ldquo;{battle.boss.defeatQuote}&rdquo;
          </p>
          <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/60 max-w-md mx-auto font-bold text-xs text-amber-900 dark:text-amber-200 tabular-nums">
            Reward: +{xpSurgeActive ? battle.boss.rewardXp * 2 : battle.boss.rewardXp} XP · +{battle.boss.rewardGems} Gems · &ldquo;Boss Slayer&rdquo; Badge
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {(() => {
              const currentIdx = EDUCATIONAL_BOSSES.findIndex((b) => b.id === battle.boss.id);
              const nextBoss = EDUCATIONAL_BOSSES[(currentIdx + 1) % EDUCATIONAL_BOSSES.length];
              return (
                <button
                  type="button"
                  onClick={() => startBattle(nextBoss)}
                  className="min-h-10 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm rounded-xl cursor-pointer transition-colors"
                >
                  Challenge {nextBoss.name}
                </button>
              );
            })()}
            <button
              type="button"
              onClick={onReturnLobby}
              className="min-h-10 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm cursor-pointer"
            >
              Arcade Lobby
            </button>
          </div>
        </div>
      ) : (
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 flex items-center justify-center mx-auto">
            <QuizMeIcon name="alert" className="w-8 h-8 text-rose-500" />
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-rose-600 dark:text-rose-400">
            Defeated by {battle.boss.name}
          </h3>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300 italic max-w-lg mx-auto">
            &ldquo;{battle.boss.taunt}&rdquo;
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => startBattle(battle.boss)}
              className="min-h-10 px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs sm:text-sm rounded-xl cursor-pointer flex items-center gap-2 transition-colors"
            >
              <RotateCw className="w-4 h-4" /> Rematch {battle.boss.name}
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
