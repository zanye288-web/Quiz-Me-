import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  History,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { soundFx } from '../utils/audio';
import { triggerStandardConfetti } from '../utils/confetti';
import { QuizMeIcon } from './icons/QuizMeIcons';
import type { AcademicProfile } from '../types/academicProfile';
import type { DifficultyType } from '../types/quiz';
import {
  ROULETTE_ARCHETYPES,
  ROULETTE_FILTER_OPTIONS,
  RouletteSlice,
  RouletteWheelFilter,
  SpinHistoryEntry,
  clearSpinHistory,
  generateDynamicWheelSlices,
  loadSpinHistory,
  markSpinPlayedInHistory,
  normalizeSpinFingerprint,
  pickNonRepeatingSliceIndex,
  recordSpinToHistory,
  removeSpinFromHistory,
  sliceToSpinHistoryEntry,
} from '../utils/rouletteEngine';

export interface RouletteLaunchPayload {
  spinEntry: SpinHistoryEntry;
  avoidTopics: string[];
  varietySeed: string;
}

interface QuizRouletteModalProps {
  isOpen: boolean;
  isGeneratingQuiz: boolean;
  academicProfile?: AcademicProfile | null;
  onClose: () => void;
  onLaunchQuizFromSpin: (payload: RouletteLaunchPayload) => void;
  onCustomizeSpinInBuilder: (spinEntry: SpinHistoryEntry) => void;
}

const SLICE_COUNT = 10;
const SLICE_DEG = 360 / SLICE_COUNT;

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export const QuizRouletteModal: React.FC<QuizRouletteModalProps> = ({
  isOpen,
  isGeneratingQuiz,
  academicProfile,
  onClose,
  onLaunchQuizFromSpin,
  onCustomizeSpinInBuilder,
}) => {
  const [wheelFilter, setWheelFilter] = useState<RouletteWheelFilter>('all');
  const [customAnchor, setCustomAnchor] = useState('');
  const [difficultyBias, setDifficultyBias] = useState<DifficultyType | 'random'>('random');
  const [spinHistory, setSpinHistory] = useState<SpinHistoryEntry[]>(() => loadSpinHistory());
  const [slices, setSlices] = useState<RouletteSlice[]>(() =>
    generateDynamicWheelSlices(SLICE_COUNT, { filter: 'all', spinHistory: loadSpinHistory() })
  );
  const [wheelRotation, setWheelRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [activeWinner, setActiveWinner] = useState<SpinHistoryEntry | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'wheel' | 'history'>('wheel');
  const [historySearch, setHistorySearch] = useState('');

  const spinTimerRef = useRef<number | null>(null);
  const tickTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (isOpen) {
      const freshHistory = loadSpinHistory();
      setSpinHistory(freshHistory);
      setSlices(
        generateDynamicWheelSlices(SLICE_COUNT, {
          filter: wheelFilter,
          customAnchor,
          difficultyBias,
          spinHistory: freshHistory,
        })
      );
    }
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      tickTimersRef.current.forEach((t) => window.clearTimeout(t));
      tickTimersRef.current = [];
    };
  }, [isOpen]);

  const handleRegenerateWheel = (
    nextFilter: RouletteWheelFilter = wheelFilter,
    nextAnchor: string = customAnchor,
    nextDiff: DifficultyType | 'random' = difficultyBias,
    historySource: SpinHistoryEntry[] = spinHistory
  ) => {
    if (isSpinning) return;
    soundFx.playClick();
    setSlices(
      generateDynamicWheelSlices(SLICE_COUNT, {
        filter: nextFilter,
        customAnchor: nextAnchor,
        difficultyBias: nextDiff,
        spinHistory: historySource,
      })
    );
  };

  const handleFilterChange = (nextFilter: RouletteWheelFilter) => {
    if (isSpinning) return;
    setWheelFilter(nextFilter);
    handleRegenerateWheel(nextFilter, customAnchor, difficultyBias, spinHistory);
  };

  const handleSpin = async () => {
    if (isSpinning || isGeneratingQuiz) return;
    setIsSpinning(true);
    setActiveWinner(null);
    soundFx.playPop();

    // Always start with freshly mutated wheel slices excluding spinHistory so every wheel feels alive
    const currentHistory = loadSpinHistory();
    const freshWheelSlices = generateDynamicWheelSlices(SLICE_COUNT, {
      filter: wheelFilter,
      customAnchor,
      difficultyBias,
      spinHistory: currentHistory,
    });
    setSlices(freshWheelSlices);

    const targetIndex = pickNonRepeatingSliceIndex(freshWheelSlices, currentHistory);
    const sliceCenterAngle = targetIndex * SLICE_DEG + (8 + Math.random() * (SLICE_DEG - 16));
    const desiredMod = (360 - sliceCenterAngle + 360) % 360;
    const currentMod = ((wheelRotation % 360) + 360) % 360;
    const delta = ((desiredMod - currentMod + 360) % 360) + 6 * 360;
    setWheelRotation((prev) => prev + delta);

    tickTimersRef.current.forEach((t) => window.clearTimeout(t));
    tickTimersRef.current = [100, 240, 410, 620, 880, 1190, 1560, 1980, 2450].map((ms) =>
      window.setTimeout(() => soundFx.playSelect(), ms)
    );

    // Fetch live AI infinite synthesis in parallel with the 2.9s wheel animation
    const nonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const aiPromise: Promise<RouletteSlice | null> = Promise.race([
      (async () => {
        try {
          const resp = await apiFetch('/api/roulette/spin-idea', {
            method: 'POST',
            body: JSON.stringify({
              wheelFilter,
              customAnchor: customAnchor.trim() || undefined,
              difficultyBias,
              recentSpins: currentHistory.slice(0, 20).map((h) => ({
                topic: h.topic,
                archetypeId: h.archetypeId,
                twist: h.twist,
              })),
              academicProfile: academicProfile || null,
              nonce,
            }),
          });
          if (!resp.ok) return null;
          const data = await resp.json();
          if (!data?.success || !data?.slice?.topic) return null;
          const raw = data.slice as RouletteSlice;
          const matchedArch =
            ROULETTE_ARCHETYPES.find((a) => a.id === raw.archetype?.id) ||
            freshWheelSlices[targetIndex].archetype;
          const fp = normalizeSpinFingerprint(raw.topic, matchedArch.id, raw.twist);
          const alreadyRecent = currentHistory
            .slice(0, 25)
            .some(
              (h) =>
                h.fingerprint === fp ||
                h.topic.trim().toLowerCase() === raw.topic.trim().toLowerCase()
            );
          if (alreadyRecent) return null;
          return {
            ...raw,
            archetype: matchedArch,
            color: freshWheelSlices[targetIndex].color,
            fingerprint: fp,
          };
        } catch {
          return null;
        }
      })(),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2750)),
    ]);

    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(async () => {
      const aiWinner = await aiPromise;
      const winningSlice: RouletteSlice = aiWinner || freshWheelSlices[targetIndex];

      if (aiWinner) {
        setSlices((prev) => prev.map((s, idx) => (idx === targetIndex ? aiWinner : s)));
      }

      const historyEntry = sliceToSpinHistoryEntry(winningSlice, {
        wheelFilter,
        customAnchor,
        wasPlayed: false,
      });

      const updatedHistory = recordSpinToHistory(historyEntry, currentHistory);
      setSpinHistory(updatedHistory);
      setActiveWinner(historyEntry);
      setIsSpinning(false);
      soundFx.playComplete();
      triggerStandardConfetti();
    }, 2950);
  };

  const handlePlayEntry = (entry: SpinHistoryEntry) => {
    if (isGeneratingQuiz) return;
    soundFx.playClick();
    const updated = markSpinPlayedInHistory(entry.id);
    setSpinHistory(updated);
    if (activeWinner?.id === entry.id) {
      setActiveWinner({ ...entry, wasPlayed: true });
    }
    const avoidTopics = updated
      .filter((h) => h.id !== entry.id)
      .slice(0, 15)
      .map((h) => h.topic);

    onLaunchQuizFromSpin({
      spinEntry: entry,
      avoidTopics,
      varietySeed: `${entry.id}_${Date.now().toString(36)}`,
    });
  };

  const handleRemixEntry = (entry: SpinHistoryEntry) => {
    if (isSpinning) return;
    soundFx.playPop();
    setCustomAnchor(entry.domain);
    setMobilePanel('wheel');
    handleRegenerateWheel(wheelFilter, entry.domain, difficultyBias, spinHistory);
  };

  const handleDeleteEntry = (spinId: string) => {
    soundFx.playClick();
    const updated = removeSpinFromHistory(spinId);
    setSpinHistory(updated);
    if (activeWinner?.id === spinId) {
      setActiveWinner(null);
    }
  };

  const handleClearAllHistory = () => {
    soundFx.playClick();
    setSpinHistory(clearSpinHistory());
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return spinHistory;
    return spinHistory.filter(
      (item) =>
        item.topic.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q) ||
        item.archetypeLabel.toLowerCase().includes(q) ||
        item.difficulty.toLowerCase().includes(q)
    );
  }, [spinHistory, historySearch]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="infinite-roulette-title"
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        {/* Top Modal Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-4 shrink-0"
          style={{ borderColor: 'var(--qm-border)', backgroundColor: 'var(--qm-surface)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--qm-primary-text)' }}>
              <QuizMeIcon name="infinity" className="w-3.5 h-3.5 shrink-0" />
              <span>Infinite Variety Generator · Zero-Repeat Engine</span>
            </div>
            <h2
              id="infinite-roulette-title"
              className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2 mt-0.5"
              style={{ color: 'var(--qm-text)' }}
            >
              <QuizMeIcon name="roulette" className="w-5 h-5 text-amber-500 shrink-0" />
              <span>Infinite Quiz Roulette</span>
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile view switch */}
            <div
              className="lg:hidden inline-flex rounded-lg border p-0.5"
              style={{ borderColor: 'var(--qm-border)', backgroundColor: 'var(--qm-card)' }}
            >
              <button
                type="button"
                onClick={() => setMobilePanel('wheel')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap ${
                  mobilePanel === 'wheel' ? 'bg-indigo-600 text-white' : ''
                }`}
              >
                Spinner
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel('history')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap tabular-nums ${
                  mobilePanel === 'history' ? 'bg-indigo-600 text-white' : ''
                }`}
              >
                History ({spinHistory.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => !isSpinning && onClose()}
              disabled={isSpinning}
              className="p-2 rounded-lg border cursor-pointer hover:brightness-95 disabled:opacity-50"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text-secondary)',
              }}
              aria-label="Close Infinite Quiz Roulette"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Two-Zone Body */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT ZONE: Wheel, Filters, Anchor & Result */}
          <div
            className={`lg:col-span-7 p-5 sm:p-6 space-y-5 lg:border-r ${
              mobilePanel === 'history' ? 'hidden lg:block' : 'block'
            }`}
            style={{ borderColor: 'var(--qm-border)' }}
          >
            {/* Domain / Quiz Universe Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--qm-text-muted)' }}>
                  Quiz Universe & Style Filter
                </span>
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => handleRegenerateWheel()}
                  className="text-xs font-bold inline-flex items-center gap-1.5 hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  style={{ color: 'var(--qm-primary-text)' }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Mutate Wheel</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ROULETTE_FILTER_OPTIONS.map((opt) => {
                  const active = wheelFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => handleFilterChange(opt.id)}
                      title={opt.description}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        active ? 'shadow-xs' : 'hover:brightness-95'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--qm-button)',
                              borderColor: 'var(--qm-button)',
                              color: 'var(--qm-button-ink)',
                            }
                          : {
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text-secondary)',
                            }
                      }
                    >
                      <QuizMeIcon name={opt.icon} className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Custom Topic Anchor + Difficulty Bias */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-8">
                <label className="sr-only" htmlFor="roulette-custom-anchor">
                  Optional focus topic or theme
                </label>
                <div className="relative">
                  <Sparkles
                    className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--qm-text-muted)' }}
                  />
                  <input
                    id="roulette-custom-anchor"
                    type="text"
                    value={customAnchor}
                    disabled={isSpinning}
                    onChange={(e) => setCustomAnchor(e.target.value)}
                    placeholder="Optional anchor (e.g. Calculus, Jazz, Virology) or leave blank"
                    className="w-full pl-8 pr-8 py-2 rounded-lg border text-xs font-medium outline-none focus:ring-2 focus:ring-indigo-500/30"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                  {customAnchor && !isSpinning && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomAnchor('');
                        handleRegenerateWheel(wheelFilter, '', difficultyBias, spinHistory);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer"
                      aria-label="Clear custom anchor"
                      style={{ color: 'var(--qm-text-muted)' }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="sr-only" htmlFor="roulette-difficulty-select">
                  Target difficulty
                </label>
                <select
                  id="roulette-difficulty-select"
                  value={difficultyBias}
                  disabled={isSpinning}
                  onChange={(e) => {
                    const nextDiff = e.target.value as DifficultyType | 'random';
                    setDifficultyBias(nextDiff);
                    handleRegenerateWheel(wheelFilter, customAnchor, nextDiff, spinHistory);
                  }}
                  className="w-full px-3 py-2 rounded-lg border text-xs font-bold outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <option value="random">Any Difficulty</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Easy">Easy</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                  <option value="Expert">Expert</option>
                </select>
              </div>
            </div>

            {/* Interactive 10-Slice Wheel */}
            <div className="relative mx-auto w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center my-1">
              <div
                aria-hidden="true"
                className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-md"
              />

              <div
                className="w-full h-full rounded-full border-4 border-white dark:border-slate-800 shadow-xl relative overflow-hidden"
                style={{
                  transform: `rotate(${wheelRotation}deg)`,
                  transition: 'transform 2.95s cubic-bezier(0.12, 0.88, 0.18, 1)',
                  background: `conic-gradient(${slices
                    .map((s, i) => `${s.color} ${i * SLICE_DEG}deg ${(i + 1) * SLICE_DEG}deg`)
                    .join(', ')})`,
                }}
              >
                {slices.map((slice, idx) => {
                  const midAngle = idx * SLICE_DEG + SLICE_DEG / 2;
                  return (
                    <div
                      key={`${slice.id}_${idx}`}
                      className="absolute inset-0 flex justify-center pointer-events-none"
                      style={{ transform: `rotate(${midAngle}deg)` }}
                    >
                      <div className="pt-3.5 sm:pt-4 flex flex-col items-center gap-0.5 text-white drop-shadow-sm">
                        <QuizMeIcon name={slice.icon} className="w-4 h-4 shrink-0" />
                        <span className="text-[9px] font-black tracking-tight max-w-[50px] text-center leading-tight line-clamp-2">
                          {slice.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={isSpinning || isGeneratingQuiz}
                onClick={handleSpin}
                className="absolute z-10 w-16 h-16 rounded-full bg-white dark:bg-slate-900 border-4 border-amber-400 shadow-xl flex items-center justify-center text-xs font-black text-slate-900 dark:text-white cursor-pointer hover:scale-105 active:scale-95 transition-transform disabled:opacity-70"
              >
                {isSpinning ? (
                  <RotateCw className="w-5 h-5 animate-spin text-amber-500" />
                ) : (
                  'SPIN'
                )}
              </button>
            </div>

            {/* Landed Result OR Spin CTA */}
            {activeWinner ? (
              <div
                className="p-4 rounded-xl border space-y-3 animate-in fade-in duration-200"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-primary)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs"
                      style={{ backgroundColor: activeWinner.color }}
                    >
                      <QuizMeIcon name={activeWinner.icon} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--qm-primary-text)' }}>
                        <span>{activeWinner.archetypeLabel}</span>
                        <span>·</span>
                        <span>{activeWinner.difficulty}</span>
                        <span>·</span>
                        <span>{activeWinner.source === 'ai_synthesized' ? 'AI Synthesized' : 'Matrix Unique'}</span>
                      </div>
                      <h3 className="text-base font-black leading-snug mt-0.5" style={{ color: 'var(--qm-text)' }}>
                        {activeWinner.topic}
                      </h3>
                      <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
                        {activeWinner.twist}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="text-[11px] font-medium flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 border-t"
                  style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text-muted)' }}
                >
                  <span className="font-bold" style={{ color: 'var(--qm-text-secondary)' }}>
                    {activeWinner.domain}
                  </span>
                  <span>·</span>
                  <span className="tabular-nums">{activeWinner.recommendedCount} Questions</span>
                  <span>·</span>
                  <span>Formats: {activeWinner.questionStyles.slice(0, 3).map((s) => s.replace(/_/g, ' ')).join(', ')}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isGeneratingQuiz || isSpinning}
                    onClick={() => handlePlayEntry(activeWinner)}
                    className="flex-1 min-w-[160px] py-2.5 px-4 rounded-lg font-extrabold text-xs sm:text-sm cursor-pointer hover:brightness-110 flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--qm-button)',
                      color: 'var(--qm-button-ink)',
                    }}
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span>{isGeneratingQuiz ? 'Generating Quiz...' : 'Generate & Play Quiz'}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    disabled={isSpinning || isGeneratingQuiz}
                    onClick={handleSpin}
                    className="py-2.5 px-3.5 rounded-lg border text-xs font-bold cursor-pointer hover:brightness-95 inline-flex items-center gap-1.5 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Spin Again</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSpinning || isGeneratingQuiz}
                    onClick={() => {
                      soundFx.playClick();
                      onCustomizeSpinInBuilder(activeWinner);
                    }}
                    className="py-2.5 px-3 rounded-lg border text-xs font-bold cursor-pointer hover:brightness-95 inline-flex items-center gap-1.5 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text-secondary)',
                    }}
                    title="Send this blueprint to Quiz Studio Builder for custom edits"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Customize</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSpinning || isGeneratingQuiz}
                  onClick={handleSpin}
                  className="px-6 py-3 rounded-xl font-extrabold text-sm cursor-pointer hover:brightness-110 shadow-md disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--qm-button)',
                    color: 'var(--qm-button-ink)',
                  }}
                >
                  <QuizMeIcon name="roulette" className="w-4 h-4 shrink-0" />
                  <span>{isSpinning ? 'Synthesizing Unique Quiz...' : 'Spin for Any Quiz'}</span>
                </button>
                <p className="text-[11px] text-center" style={{ color: 'var(--qm-text-muted)' }}>
                  Combines Gemini 4 AI + combinatorial domains & 14 quiz formats. Never repeats recent spins.
                </p>
              </div>
            )}
          </div>

          {/* RIGHT ZONE: Persistent Spin History */}
          <div
            className={`lg:col-span-5 p-5 sm:p-6 flex flex-col min-h-[340px] lg:max-h-[76vh] ${
              mobilePanel === 'wheel' ? 'hidden lg:flex' : 'flex'
            }`}
            style={{ backgroundColor: 'var(--qm-surface)' }}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b shrink-0" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="flex items-center gap-2">
                <History className="w-4 h-4" style={{ color: 'var(--qm-primary-text)' }} />
                <h3 className="text-sm font-black tracking-tight" style={{ color: 'var(--qm-text)' }}>
                  Spin History
                </h3>
                <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                  ({spinHistory.length})
                </span>
              </div>

              {spinHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllHistory}
                  className="text-[11px] font-bold inline-flex items-center gap-1 hover:underline cursor-pointer whitespace-nowrap"
                  style={{ color: 'var(--qm-text-muted)' }}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear All</span>
                </button>
              )}
            </div>

            {spinHistory.length > 4 && (
              <div className="relative my-3 shrink-0">
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--qm-text-muted)' }}
                />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search past spins..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2.5 pt-3 pr-1">
              {filteredHistory.length === 0 ? (
                <div
                  className="rounded-xl border p-6 text-center space-y-2 mt-4"
                  style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                >
                  <QuizMeIcon name="roulette" className="w-7 h-7 mx-auto opacity-60" />
                  <div className="text-xs font-bold" style={{ color: 'var(--qm-text)' }}>
                    {spinHistory.length === 0 ? 'No spins recorded yet' : 'No matching spins found'}
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--qm-text-muted)' }}>
                    {spinHistory.length === 0
                      ? 'Every spin is logged here with its quiz type, analytical twist, and one-click replay.'
                      : 'Try clearing your search query to view all logged spins.'}
                  </p>
                </div>
              ) : (
                filteredHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border p-3 space-y-2 transition-colors"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: activeWinner?.id === entry.id ? 'var(--qm-primary)' : 'var(--qm-border)',
                    }}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 mt-0.5"
                        style={{ backgroundColor: entry.color }}
                      >
                        <QuizMeIcon name={entry.icon} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-black uppercase tracking-wider truncate"
                            style={{ color: 'var(--qm-primary-text)' }}
                          >
                            {entry.archetypeLabel} · {entry.difficulty}
                          </span>
                          <span
                            className="text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 tabular-nums"
                            style={{ color: 'var(--qm-text-muted)' }}
                          >
                            <Clock className="w-3 h-3" />
                            <span>{formatRelativeTime(entry.spunAt)}</span>
                          </span>
                        </div>
                        <div className="text-xs font-extrabold leading-snug mt-0.5 line-clamp-2" style={{ color: 'var(--qm-text)' }}>
                          {entry.topic}
                        </div>
                        <div className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--qm-text-muted)' }}>
                          {entry.domain}
                          {entry.wasPlayed && (
                            <span className="inline-flex items-center gap-1 ml-2 text-emerald-600 dark:text-emerald-400 font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Played</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t" style={{ borderColor: 'var(--qm-border)' }}>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isGeneratingQuiz || isSpinning}
                          onClick={() => handlePlayEntry(entry)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }}
                        >
                          <Play className="w-3 h-3" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSpinning}
                          onClick={() => handleRemixEntry(entry)}
                          className="px-2.5 py-1 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:brightness-95 whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text-secondary)',
                          }}
                          title="Lock this domain as anchor and spin a fresh variation"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Remix</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(entry.id)}
                        className="p-1 rounded-md hover:bg-rose-500/10 text-slate-400 hover:text-rose-500 cursor-pointer"
                        aria-label={`Remove ${entry.topic} from spin history`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
