import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Compass,
  Gem,
  KeyRound,
  Lock,
  MapPin,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { soundFx } from '../../utils/audio';
import { UserStats } from '../../types/quiz';
import { ArcadeQuestion } from '../../utils/arcadeQuestionBank';
import {
  createInitialTreasureProgress,
  isTreasureNodeAccessible,
  loadTreasureHuntProgress,
  pickTreasureQuestionForNode,
  resolveTreasureNodeAttempt,
  saveTreasureHuntProgress,
  TREASURE_HUNT_MAPS,
  TreasureArtifact,
  TreasureHuntMap,
  TreasureHuntProgress,
  TreasureKeyTier,
  TreasureMapNode,
} from '../../utils/arcadeModesEngine';
import { QuizMeIcon } from '../icons/QuizMeIcons';

interface TreasureHuntViewProps {
  userStats: UserStats;
  onUpdateStats: (newStats: Partial<UserStats>) => void;
  xpSurgeActive: boolean;
  onConsumeXpSurge: () => void;
  onReturnLobby: () => void;
}

const KEY_BADGE_STYLES: Record<TreasureKeyTier, string> = {
  bronze: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  silver: 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-200 border-slate-300 dark:border-slate-600',
  gold: 'bg-yellow-100 dark:bg-yellow-950/60 text-yellow-900 dark:text-yellow-300 border-yellow-300 dark:border-yellow-700',
};

export const TreasureHuntView: React.FC<TreasureHuntViewProps> = ({
  userStats,
  onUpdateStats,
  xpSurgeActive,
  onConsumeXpSurge,
  onReturnLobby,
}) => {
  const [progress, setProgress] = useState<TreasureHuntProgress>(() =>
    loadTreasureHuntProgress()
  );
  const [activeNode, setActiveNode] = useState<TreasureMapNode | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<ArcadeQuestion | null>(null);
  const [askedIds, setAskedIds] = useState<number[]>([]);
  const [discoveryBanner, setDiscoveryBanner] = useState<{
    type: 'success' | 'retry';
    title: string;
    detail: string;
    artifact?: TreasureArtifact | null;
  } | null>(null);

  const currentMap: TreasureHuntMap = useMemo(
    () =>
      TREASURE_HUNT_MAPS.find((m) => m.id === progress.activeMapId) ||
      TREASURE_HUNT_MAPS[0],
    [progress.activeMapId]
  );

  const selectMap = (mapId: string) => {
    soundFx.playSelect();
    setActiveNode(null);
    setActiveQuestion(null);
    setDiscoveryBanner(null);
    const updated: TreasureHuntProgress = { ...progress, activeMapId: mapId };
    saveTreasureHuntProgress(updated);
    setProgress(updated);
  };

  const openNodeChallenge = (node: TreasureMapNode, index: number) => {
    const check = isTreasureNodeAccessible(currentMap, index, progress);
    if (!check.accessible) {
      soundFx.playBuzzer();
      setDiscoveryBanner({
        type: 'retry',
        title: 'Location Locked',
        detail: check.reason || 'Complete earlier checkpoints first.',
      });
      return;
    }
    soundFx.play('click');
    const q = pickTreasureQuestionForNode(node, askedIds);
    setAskedIds((prev) => [...prev, q.id]);
    setActiveNode(node);
    setActiveQuestion(q);
    setDiscoveryBanner(null);
  };

  const handleNodeAnswer = (option: string) => {
    if (!activeNode || !activeQuestion) return;
    const isCorrect = option === activeQuestion.correct_answer;
    const result = resolveTreasureNodeAttempt(progress, activeNode, isCorrect);

    if (!isCorrect) {
      soundFx.playIncorrect(0);
      setDiscoveryBanner({
        type: 'retry',
        title: 'Chest Lock Held Firm!',
        detail: `Incorrect ("${activeQuestion.correct_answer}" was right). Try a fresh riddle to unlock ${activeNode.title}!`,
      });
      const retryQ = pickTreasureQuestionForNode(activeNode, askedIds);
      setAskedIds((prev) => [...prev, retryQ.id]);
      setActiveQuestion(retryQ);
      return;
    }

    setProgress(result.nextProgress);
    setActiveNode(null);
    setActiveQuestion(null);

    if (result.discoveredTreasure) {
      soundFx.playBadgeUnlock();
      confetti({ particleCount: 95, spread: 75, origin: { y: 0.55 } });
    } else if (result.grantedKey) {
      soundFx.playPowerUp(`${result.grantedKey} Key`);
    } else {
      soundFx.playRoundClear();
    }

    const earnedXp = xpSurgeActive ? result.xpEarned * 2 : result.xpEarned;
    if (xpSurgeActive) onConsumeXpSurge();
    onUpdateStats({
      xp: userStats.xp + earnedXp,
      totalCorrect: userStats.totalCorrect + 1,
      gems: userStats.gems + (result.discoveredTreasure ? 10 : 2),
    });

    const parts: string[] = [`+${earnedXp} XP`, `+${result.coinsGained} Map Coins`];
    if (result.grantedKey) {
      parts.push(`Obtained ${result.grantedKey.toUpperCase()} Key!`);
    }
    if (result.discoveredTreasure) {
      parts.push(`Discovered ${result.discoveredTreasure.name}!`);
    }

    setDiscoveryBanner({
      type: 'success',
      title: `${activeNode.title} Cleared`,
      detail: parts.join(' · '),
      artifact: result.discoveredTreasure,
    });
  };

  const resetExpedition = () => {
    soundFx.play('click');
    const fresh = createInitialTreasureProgress();
    saveTreasureHuntProgress(fresh);
    setProgress(fresh);
    setActiveNode(null);
    setActiveQuestion(null);
    setDiscoveryBanner(null);
  };

  const completedInMap = currentMap.nodes.filter((n) =>
    progress.completedNodeIds.includes(n.id)
  ).length;

  return (
    <div className="space-y-5">
      {/* Expedition Header & Key/Treasure Inventory */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Educational Treasure Hunt
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Solve subject riddles along educational maps to forge Bronze, Silver, and Gold Keys, unlock chests, and collect rare artifacts.
            </p>
          </div>

          {/* Key Ring & Coins Dock */}
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            {(['bronze', 'silver', 'gold'] as TreasureKeyTier[]).map((tier) => (
              <div
                key={tier}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${KEY_BADGE_STYLES[tier]}`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span className="capitalize">{tier}: {progress.keys[tier]}</span>
              </div>
            ))}
            <div className="px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" />
              <span>{progress.coinsEarned} Coins</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5">
              <Gem className="w-3.5 h-3.5" />
              <span>{progress.unlockedTreasures.length}/9 Relics</span>
            </div>
          </div>
        </div>

        {/* Map Switcher Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {TREASURE_HUNT_MAPS.map((map) => {
            const doneCount = map.nodes.filter((n) =>
              progress.completedNodeIds.includes(n.id)
            ).length;
            const isSelected = currentMap.id === map.id;
            return (
              <button
                key={map.id}
                type="button"
                onClick={() => selectMap(map.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl shrink-0">{map.biomeEmoji}</span>
                  <div className="min-w-0">
                    <div className="font-bold text-xs sm:text-sm truncate">{map.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {map.subtitle}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0 tabular-nums">
                  {doneCount}/{map.nodes.length}
                </span>
              </button>
            );
          })}
        </div>

        {/* Discovery Banner */}
        {discoveryBanner && (
          <div
            className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
              discoveryBanner.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-current/15 flex items-center justify-center shrink-0">
                <QuizMeIcon
                  name={discoveryBanner.artifact ? discoveryBanner.artifact.icon : discoveryBanner.type === 'success' ? 'key' : 'lock'}
                  className="w-5 h-5"
                />
              </div>
              <div>
                <div className="text-sm font-extrabold">{discoveryBanner.title}</div>
                <div className="text-xs opacity-90">{discoveryBanner.detail}</div>
              </div>
            </div>
          </div>
        )}

        {/* Active Node Challenge Modal / Inline Panel */}
        {activeNode && activeQuestion && (
          <div className="p-5 sm:p-6 rounded-2xl border-2 border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-slate-950/70 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold uppercase">
                  Node {activeNode.step}: {activeNode.title}
                </span>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {activeNode.subject} Challenge
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveNode(null);
                  setActiveQuestion(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                Close Riddle
              </button>
            </div>

            <h4 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
              {activeQuestion.question}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeQuestion.options?.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleNodeAnswer(opt)}
                  className="min-h-12 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left text-sm font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer flex items-center gap-3"
                >
                  <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {['A', 'B', 'C', 'D'][idx]}
                  </span>
                  <span>{opt}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Visual Educational Map Trail */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
            <span>
              {currentMap.biomeEmoji} {currentMap.title} Expedition Trail ({completedInMap}/{currentMap.nodes.length} Cleared)
            </span>
            <button
              type="button"
              onClick={resetExpedition}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" /> Reset Expedition
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {currentMap.nodes.map((node, idx) => {
              const isCompleted = progress.completedNodeIds.includes(node.id);
              const access = isTreasureNodeAccessible(currentMap, idx, progress);
              const isCurrentStep = !isCompleted && access.accessible;

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => openNodeChallenge(node, idx)}
                  className={`p-4 rounded-2xl border text-left transition-colors flex flex-col justify-between space-y-3 cursor-pointer ${
                    isCompleted
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-slate-900 dark:text-white'
                      : isCurrentStep
                      ? 'bg-indigo-50 dark:bg-indigo-950/40 border-2 border-indigo-500 text-slate-900 dark:text-white shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-extrabold uppercase tracking-wider">
                      Step {node.step}
                    </span>
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Cleared
                      </span>
                    ) : access.accessible ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        <MapPin className="w-3.5 h-3.5" /> Open
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <Lock className="w-3.5 h-3.5" /> Locked
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <QuizMeIcon
                        name={
                          node.kind === 'key_shrine'
                            ? 'key'
                            : node.kind === 'locked_chest'
                            ? 'gift'
                            : node.kind === 'boss_vault'
                            ? 'institution'
                            : 'compass'
                        }
                        className="w-4 h-4 shrink-0"
                      />
                      <span>{node.title}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {node.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold uppercase">
                    <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {node.subject}
                    </span>
                    {node.grantsKey && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                        +{node.grantsKey} Key
                      </span>
                    )}
                    {node.requiredKey && !isCompleted && (
                      <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300">
                        Needs {node.requiredKey} Key
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Artifact Treasure Codex */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              Discovered Treasure Codex ({progress.unlockedTreasures.length} / 9)
            </h4>
          </div>
          <button
            type="button"
            onClick={onReturnLobby}
            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Back to Lobby
          </button>
        </div>

        {progress.unlockedTreasures.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unlock key shrines and open chests on the map trail above to add rare educational relics to your collection!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {progress.unlockedTreasures.map((artifact) => (
              <div
                key={artifact.id}
                className="p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
                  <QuizMeIcon name={artifact.icon} className="w-5 h-5" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                      {artifact.name}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                      {artifact.rarity}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {artifact.lore}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
