import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  History,
  Keyboard,
  Lock,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { soundFx } from '../utils/audio';
import { triggerStandardConfetti } from '../utils/confetti';
import { QuizMeIcon } from './icons/QuizMeIcons';
import { useTheme } from '../context/ThemeContext';
import { getSpringTransition, shouldAnimateUI } from '../utils/motionPresets';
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
  getSpinHistoryStats,
  loadSpinHistory,
  markSpinPlayedInHistory,
  normalizeSpinFingerprint,
  pickNonRepeatingSliceIndex,
  recordSpinToHistory,
  removeSpinFromHistory,
  sliceToSpinHistoryEntry,
  togglePinSpinInHistory,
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

type SpinLockMode = 'free' | 'domain' | 'archetype';
type HistoryFilterTab = 'all' | 'pinned' | 'played';

const SLICE_COUNT = 10;
const SLICE_DEG = 360 / SLICE_COUNT;
const WHEEL_CX = 220;
const WHEEL_CY = 220;
const INNER_R = 56;
const OUTER_R = 190;
const QUESTION_COUNT_PRESETS = [5, 8, 12, 15];

function polarToCartesian(cx: number, cy: number, r: number, clockDeg: number): { x: number; y: number } {
  const rad = ((clockDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildAnnularSectorPath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startClockDeg: number,
  endClockDeg: number
): string {
  const outerStart = polarToCartesian(cx, cy, outerR, startClockDeg);
  const outerEnd = polarToCartesian(cx, cy, outerR, endClockDeg);
  const innerEnd = polarToCartesian(cx, cy, innerR, endClockDeg);
  const innerStart = polarToCartesian(cx, cy, innerR, startClockDeg);
  const largeArcFlag = endClockDeg - startClockDeg > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArcFlag} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArcFlag} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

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

function splitLabelLines(label: string): [string, string?] {
  const clean = label.trim();
  if (clean.length <= 8) return [clean];
  const parts = clean.split(/[\s×]+/).filter(Boolean);
  if (parts.length >= 2) {
    return [parts[0].slice(0, 9), parts.slice(1).join(' ').slice(0, 9)];
  }
  return [clean.slice(0, 8), clean.slice(8, 15)];
}

export const QuizRouletteModal: React.FC<QuizRouletteModalProps> = ({
  isOpen,
  isGeneratingQuiz,
  academicProfile,
  onClose,
  onLaunchQuizFromSpin,
  onCustomizeSpinInBuilder,
}) => {
  const { reducedMotion, animationStyle, graphicsMode } = useTheme();
  const motionOpts = { reducedMotion, animationStyle, graphicsMode, osReducedMotion: false };
  const canAnimate = shouldAnimateUI(motionOpts);
  const [wheelFilter, setWheelFilter] = useState<RouletteWheelFilter>('all');
  const [customAnchor, setCustomAnchor] = useState('');
  const [difficultyBias, setDifficultyBias] = useState<DifficultyType | 'random'>('random');
  const [spinLockMode, setSpinLockMode] = useState<SpinLockMode>('free');
  const [lockedDomainValue, setLockedDomainValue] = useState<string>('');
  const [lockedArchetypeValue, setLockedArchetypeValue] = useState<string>('');
  const [spinHistory, setSpinHistory] = useState<SpinHistoryEntry[]>(() => loadSpinHistory());
  const [slices, setSlices] = useState<RouletteSlice[]>(() =>
    generateDynamicWheelSlices(SLICE_COUNT, { filter: 'all', spinHistory: loadSpinHistory() })
  );
  const [wheelRotation, setWheelRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [tickPulseKey, setTickPulseKey] = useState(0);
  const [activeWinner, setActiveWinner] = useState<SpinHistoryEntry | null>(null);
  const [selectedQuestionCount, setSelectedQuestionCount] = useState<number>(6);
  const [hoveredSliceIdx, setHoveredSliceIdx] = useState<number | null>(null);
  const [previewedSliceIdx, setPreviewedSliceIdx] = useState<number | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'wheel' | 'history'>('wheel');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilterTab>('all');
  const [historySearch, setHistorySearch] = useState('');

  const spinTimerRef = useRef<number | null>(null);
  const tickTimersRef = useRef<number[]>([]);

  const resolveLockOptions = useCallback(
    (
      lockMode: SpinLockMode = spinLockMode,
      domainVal: string = lockedDomainValue,
      archVal: string = lockedArchetypeValue
    ) => ({
      lockedDomain: lockMode === 'domain' ? domainVal || activeWinner?.domain || customAnchor.trim() : undefined,
      lockedArchetypeId: lockMode === 'archetype' ? archVal || activeWinner?.archetypeId : undefined,
    }),
    [spinLockMode, lockedDomainValue, lockedArchetypeValue, activeWinner, customAnchor]
  );

  useEffect(() => {
    if (isOpen) {
      const freshHistory = loadSpinHistory();
      setSpinHistory(freshHistory);
      const locks = resolveLockOptions();
      setSlices(
        generateDynamicWheelSlices(SLICE_COUNT, {
          filter: wheelFilter,
          customAnchor,
          difficultyBias,
          lockedDomain: locks.lockedDomain,
          lockedArchetypeId: locks.lockedArchetypeId,
          spinHistory: freshHistory,
        })
      );
      setHoveredSliceIdx(null);
      setPreviewedSliceIdx(null);
    }
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      tickTimersRef.current.forEach((t) => window.clearTimeout(t));
      tickTimersRef.current = [];
    };
  }, [isOpen]);

  useEffect(() => {
    if (activeWinner) {
      setSelectedQuestionCount(activeWinner.recommendedCount || 6);
    }
  }, [activeWinner?.id]);

  const handleRegenerateWheel = useCallback(
    (
      nextFilter: RouletteWheelFilter = wheelFilter,
      nextAnchor: string = customAnchor,
      nextDiff: DifficultyType | 'random' = difficultyBias,
      historySource: SpinHistoryEntry[] = spinHistory,
      lockMode: SpinLockMode = spinLockMode,
      domainVal: string = lockedDomainValue,
      archVal: string = lockedArchetypeValue
    ) => {
      if (isSpinning) return;
      soundFx.playClick();
      const locks = resolveLockOptions(lockMode, domainVal, archVal);
      setSlices(
        generateDynamicWheelSlices(SLICE_COUNT, {
          filter: nextFilter,
          customAnchor: nextAnchor,
          difficultyBias: nextDiff,
          lockedDomain: locks.lockedDomain,
          lockedArchetypeId: locks.lockedArchetypeId,
          spinHistory: historySource,
        })
      );
      setPreviewedSliceIdx(null);
    },
    [
      isSpinning,
      wheelFilter,
      customAnchor,
      difficultyBias,
      spinHistory,
      spinLockMode,
      lockedDomainValue,
      lockedArchetypeValue,
      resolveLockOptions,
    ]
  );

  const handleFilterChange = (nextFilter: RouletteWheelFilter) => {
    if (isSpinning) return;
    setWheelFilter(nextFilter);
    handleRegenerateWheel(nextFilter, customAnchor, difficultyBias, spinHistory);
  };

  const handleToggleLockMode = (mode: SpinLockMode) => {
    if (isSpinning) return;
    soundFx.playClick();
    if (spinLockMode === mode) {
      setSpinLockMode('free');
      handleRegenerateWheel(wheelFilter, customAnchor, difficultyBias, spinHistory, 'free', '', '');
      return;
    }

    const fallbackSlice =
      slices[previewedSliceIdx ?? hoveredSliceIdx ?? 0] || slices[0];
    const domainTarget =
      activeWinner?.domain || customAnchor.trim() || fallbackSlice?.domain || '';
    const archTarget =
      activeWinner?.archetypeId || fallbackSlice?.archetype.id || '';

    setSpinLockMode(mode);
    if (mode === 'domain') {
      setLockedDomainValue(domainTarget);
      handleRegenerateWheel(wheelFilter, customAnchor, difficultyBias, spinHistory, 'domain', domainTarget, '');
    } else if (mode === 'archetype') {
      setLockedArchetypeValue(archTarget);
      handleRegenerateWheel(wheelFilter, customAnchor, difficultyBias, spinHistory, 'archetype', '', archTarget);
    }
  };

  const handleSpin = useCallback(async () => {
    if (isSpinning || isGeneratingQuiz) return;
    setIsSpinning(true);
    setActiveWinner(null);
    setHoveredSliceIdx(null);
    setPreviewedSliceIdx(null);
    soundFx.playPop();

    const currentHistory = loadSpinHistory();
    const locks = resolveLockOptions();
    const freshWheelSlices = generateDynamicWheelSlices(SLICE_COUNT, {
      filter: wheelFilter,
      customAnchor,
      difficultyBias,
      lockedDomain: locks.lockedDomain,
      lockedArchetypeId: locks.lockedArchetypeId,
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
    tickTimersRef.current = [100, 230, 390, 580, 810, 1080, 1400, 1780, 2220, 2650].map((ms) =>
      window.setTimeout(() => {
        soundFx.playSelect();
        setTickPulseKey((k) => k + 1);
      }, ms)
    );

    const effectiveApiAnchor =
      customAnchor.trim() || (spinLockMode === 'domain' ? locks.lockedDomain : undefined);

    const nonce = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const aiPromise: Promise<RouletteSlice | null> = Promise.race([
      (async () => {
        try {
          const resp = await apiFetch('/api/roulette/spin-idea', {
            method: 'POST',
            body: JSON.stringify({
              wheelFilter,
              customAnchor: effectiveApiAnchor || undefined,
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
            (spinLockMode === 'archetype' && locks.lockedArchetypeId
              ? ROULETTE_ARCHETYPES.find((a) => a.id === locks.lockedArchetypeId)
              : ROULETTE_ARCHETYPES.find((a) => a.id === raw.archetype?.id)) ||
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
  }, [
    isSpinning,
    isGeneratingQuiz,
    resolveLockOptions,
    wheelFilter,
    customAnchor,
    difficultyBias,
    wheelRotation,
    spinLockMode,
    academicProfile,
  ]);

  const handlePlayEntry = useCallback(
    (entry: SpinHistoryEntry, overrideCount?: number) => {
      if (isGeneratingQuiz) return;
      soundFx.playClick();
      const updated = markSpinPlayedInHistory(entry.id);
      setSpinHistory(updated);
      const launchEntry: SpinHistoryEntry = {
        ...entry,
        recommendedCount: overrideCount ?? entry.recommendedCount,
        wasPlayed: true,
      };
      if (activeWinner?.id === entry.id) {
        setActiveWinner(launchEntry);
      }
      const avoidTopics = updated
        .filter((h) => h.id !== entry.id)
        .slice(0, 15)
        .map((h) => h.topic);

      onLaunchQuizFromSpin({
        spinEntry: launchEntry,
        avoidTopics,
        varietySeed: `${entry.id}_${Date.now().toString(36)}`,
      });
    },
    [isGeneratingQuiz, activeWinner, onLaunchQuizFromSpin]
  );

  // Keyboard shortcuts: Space (spin), Enter (launch winner), Escape (close)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isEditingInput = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (e.key === 'Escape' && !isSpinning) {
        e.preventDefault();
        onClose();
        return;
      }
      if (isEditingInput) return;
      if (e.code === 'Space' && !isSpinning && !isGeneratingQuiz) {
        e.preventDefault();
        handleSpin();
      } else if (e.key === 'Enter' && activeWinner && !isSpinning && !isGeneratingQuiz && tag !== 'button') {
        e.preventDefault();
        handlePlayEntry(activeWinner, selectedQuestionCount);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSpinning, isGeneratingQuiz, activeWinner, selectedQuestionCount, onClose, handleSpin, handlePlayEntry]);

  const handleTogglePin = (spinId: string) => {
    soundFx.playClick();
    const updated = togglePinSpinInHistory(spinId);
    setSpinHistory(updated);
    if (activeWinner?.id === spinId) {
      setActiveWinner((prev) => (prev ? { ...prev, isPinned: !prev.isPinned } : null));
    }
  };

  const handleRemixEntry = (entry: SpinHistoryEntry) => {
    if (isSpinning) return;
    soundFx.playPop();
    setCustomAnchor(entry.domain);
    setSpinLockMode('domain');
    setLockedDomainValue(entry.domain);
    setMobilePanel('wheel');
    handleRegenerateWheel(wheelFilter, entry.domain, difficultyBias, spinHistory, 'domain', entry.domain, '');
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

  const historyStats = useMemo(() => getSpinHistoryStats(spinHistory), [spinHistory]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return spinHistory.filter((item) => {
      if (historyFilter === 'pinned' && !item.isPinned) return false;
      if (historyFilter === 'played' && !item.wasPlayed) return false;
      if (!q) return true;
      return (
        item.topic.toLowerCase().includes(q) ||
        item.domain.toLowerCase().includes(q) ||
        item.archetypeLabel.toLowerCase().includes(q) ||
        item.difficulty.toLowerCase().includes(q)
      );
    });
  }, [spinHistory, historyFilter, historySearch]);

  const inspectedSliceIndex = hoveredSliceIdx ?? previewedSliceIdx;
  const inspectedSlice = inspectedSliceIndex !== null ? slices[inspectedSliceIndex] : null;
  const locksSummary = resolveLockOptions();
  const lockedArchetypeObj = locksSummary.lockedArchetypeId
    ? ROULETTE_ARCHETYPES.find((a) => a.id === locksSummary.lockedArchetypeId)
    : undefined;

  if (!isOpen) return null;

  return (
    <motion.div
      initial={canAnimate ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="infinite-roulette-title"
    >
      <motion.div
        initial={canAnimate ? { opacity: 0, scale: 0.94, y: 16 } : false}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={getSpringTransition(animationStyle)}
        className="w-full max-w-6xl max-h-[94vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        {/* Top Modal Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-4 shrink-0"
          style={{ borderColor: 'var(--qm-border)', backgroundColor: 'var(--qm-surface)' }}
        >
          <div className="min-w-0">
            <div
              className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider"
              style={{ color: 'var(--qm-primary-text)' }}
            >
              <QuizMeIcon name="infinity" className="w-3.5 h-3.5 shrink-0" />
              <span>Infinite Variety Generator · Precision Wheel</span>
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

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md border"
              style={{
                borderColor: 'var(--qm-border)',
                backgroundColor: 'var(--qm-card)',
                color: 'var(--qm-text-muted)',
              }}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>Space: Spin · Esc: Close</span>
            </div>

            {/* Mobile view switch */}
            <div
              className="lg:hidden inline-flex rounded-lg border p-0.5"
              style={{ borderColor: 'var(--qm-border)', backgroundColor: 'var(--qm-card)' }}
            >
              <button
                type="button"
                onClick={() => setMobilePanel('wheel')}
                className="px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap"
                style={
                  mobilePanel === 'wheel'
                    ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                    : { color: 'var(--qm-text-secondary)' }
                }
              >
                Wheel
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel('history')}
                className="px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap tabular-nums"
                style={
                  mobilePanel === 'history'
                    ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                    : { color: 'var(--qm-text-secondary)' }
                }
              >
                History ({spinHistory.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => !isSpinning && onClose()}
              disabled={isSpinning}
              className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:brightness-95 disabled:opacity-50"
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
          {/* LEFT ZONE: Precision SVG Wheel, Locks, Filters & Winner */}
          <div
            className={`lg:col-span-7 p-5 sm:p-6 space-y-4 lg:border-r ${
              mobilePanel === 'history' ? 'hidden lg:block' : 'block'
            }`}
            style={{ borderColor: 'var(--qm-border)' }}
          >
            {/* Domain / Quiz Universe Selector */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-[11px] font-black uppercase tracking-wider"
                  style={{ color: 'var(--qm-text-muted)' }}
                >
                  Quiz Universe &amp; Style Filter
                </span>

                <div className="flex items-center gap-3">
                  {/* Lock toggles */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isSpinning}
                      onClick={() => handleToggleLockMode('domain')}
                      title="Lock the active domain across wheel spins"
                      className="px-2 py-1 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                      style={
                        spinLockMode === 'domain'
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
                      {spinLockMode === 'domain' ? (
                        <Lock className="w-3 h-3 shrink-0" />
                      ) : (
                        <Unlock className="w-3 h-3 shrink-0" />
                      )}
                      <span>Lock Domain</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSpinning}
                      onClick={() => handleToggleLockMode('archetype')}
                      title="Lock the quiz archetype format across wheel spins"
                      className="px-2 py-1 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                      style={
                        spinLockMode === 'archetype'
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
                      {spinLockMode === 'archetype' ? (
                        <Lock className="w-3 h-3 shrink-0" />
                      ) : (
                        <Unlock className="w-3 h-3 shrink-0" />
                      )}
                      <span>Lock Format</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isSpinning}
                    onClick={() => handleRegenerateWheel()}
                    className="text-xs font-bold inline-flex items-center gap-1 hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    style={{ color: 'var(--qm-primary-text)' }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Mutate Wheel</span>
                  </button>
                </div>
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

              {spinLockMode !== 'free' && (
                <div
                  className="text-[11px] font-semibold flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text-secondary)',
                  }}
                >
                  <span className="truncate">
                    {spinLockMode === 'domain'
                      ? `Domain Locked: ${locksSummary.lockedDomain || 'Active Focus'}`
                      : `Format Locked: ${lockedArchetypeObj?.label || 'Active Format'}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleLockMode(spinLockMode)}
                    className="font-bold hover:underline cursor-pointer shrink-0"
                    style={{ color: 'var(--qm-primary-text)' }}
                  >
                    Unlock
                  </button>
                </div>
              )}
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

            {/* Precision Interactive SVG Roulette Wheel */}
            <div className="relative mx-auto w-[284px] h-[284px] sm:w-[324px] sm:h-[324px] flex items-center justify-center my-1 select-none">
              {/* Sprung 12-o'clock Clacker Needle */}
              <div
                key={tickPulseKey}
                aria-hidden="true"
                className={`absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none ${
                  tickPulseKey > 0 ? 'animate-qm-clacker-tick' : ''
                }`}
                style={{ transformOrigin: '50% 6px' }}
              >
                <svg width="32" height="36" viewBox="0 0 32 36" fill="none">
                  <circle cx="16" cy="7" r="6" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
                  <path
                    d="M16 34 L7.5 11.5 L24.5 11.5 Z"
                    fill="#f59e0b"
                    stroke="#0f172a"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <circle cx="16" cy="7" r="2" fill="#fef3c7" />
                </svg>
              </div>

              {/* Rotating Precision SVG Wheel */}
              <svg
                viewBox="0 0 440 440"
                className="w-full h-full drop-shadow-xl"
                style={{
                  transform: `rotate(${wheelRotation}deg)`,
                  transition: 'transform 2.95s cubic-bezier(0.12, 0.88, 0.18, 1)',
                }}
              >
                <defs>
                  <radialGradient id="wheelBezelGrad" cx="50%" cy="35%" r="65%">
                    <stop offset="0%" stopColor="#334155" />
                    <stop offset="100%" stopColor="#0f172a" />
                  </radialGradient>
                  <radialGradient id="wheelSpecGloss" cx="50%" cy="28%" r="70%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.20" />
                    <stop offset="55%" stopColor="#ffffff" stopOpacity="0.03" />
                    <stop offset="100%" stopColor="#000000" stopOpacity="0.16" />
                  </radialGradient>
                </defs>

                {/* Outer Metallic Dark Bezel */}
                <circle
                  cx={WHEEL_CX}
                  cy={WHEEL_CY}
                  r={212}
                  fill="url(#wheelBezelGrad)"
                  stroke="#f59e0b"
                  strokeOpacity="0.55"
                  strokeWidth="3"
                />
                <circle
                  cx={WHEEL_CX}
                  cy={WHEEL_CY}
                  r={194}
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.14"
                  strokeWidth="1.5"
                />

                {/* 10 Annular Precision Sectors */}
                {slices.map((slice, idx) => {
                  const startDeg = idx * SLICE_DEG;
                  const endDeg = (idx + 1) * SLICE_DEG;
                  const midDeg = startDeg + SLICE_DEG / 2;
                  const path = buildAnnularSectorPath(
                    WHEEL_CX,
                    WHEEL_CY,
                    INNER_R,
                    OUTER_R,
                    startDeg,
                    endDeg
                  );
                  const isHighlighted = !isSpinning && inspectedSliceIndex === idx;
                  const labelCenter = polarToCartesian(WHEEL_CX, WHEEL_CY, 134, midDeg);
                  const dotPos = polarToCartesian(WHEEL_CX, WHEEL_CY, 174, midDeg);
                  const [line1, line2] = splitLabelLines(slice.label);

                  return (
                    <g
                      key={`${slice.id}_${idx}`}
                      className={!isSpinning ? 'cursor-pointer' : ''}
                      onMouseEnter={() => !isSpinning && setHoveredSliceIdx(idx)}
                      onMouseLeave={() => setHoveredSliceIdx(null)}
                      onClick={() => !isSpinning && setPreviewedSliceIdx(idx === previewedSliceIdx ? null : idx)}
                    >
                      <path
                        d={path}
                        fill={slice.color}
                        fillOpacity={
                          !isSpinning && inspectedSliceIndex !== null && !isHighlighted ? 0.72 : 1
                        }
                        stroke="#0f172a"
                        strokeOpacity="0.45"
                        strokeWidth={isHighlighted ? '2.5' : '1.4'}
                      />
                      <circle cx={dotPos.x} cy={dotPos.y} r="3" fill="#ffffff" fillOpacity="0.85" />
                      <g transform={`translate(${labelCenter.x.toFixed(2)}, ${labelCenter.y.toFixed(2)}) rotate(${midDeg})`}>
                        <text
                          x="0"
                          y={line2 ? '-3' : '3'}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="11.5"
                          fontWeight="800"
                          letterSpacing="-0.02em"
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.48)' }}
                        >
                          {line1}
                        </text>
                        {line2 && (
                          <text
                            x="0"
                            y="10"
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize="10.5"
                            fontWeight="800"
                            letterSpacing="-0.02em"
                            style={{ textShadow: '0 1px 3px rgba(0,0,0,0.48)' }}
                          >
                            {line2}
                          </text>
                        )}
                      </g>
                    </g>
                  );
                })}

                {/* Specular Wheel Overlay */}
                <circle
                  cx={WHEEL_CX}
                  cy={WHEEL_CY}
                  r={OUTER_R}
                  fill="url(#wheelSpecGloss)"
                  pointerEvents="none"
                />

                {/* Inner Hub Trim */}
                <circle
                  cx={WHEEL_CX}
                  cy={WHEEL_CY}
                  r={INNER_R}
                  fill="#0f172a"
                  stroke="#fbbf24"
                  strokeWidth="3.5"
                  pointerEvents="none"
                />

                {/* 20 Perimeter Metallic Pegs */}
                {Array.from({ length: 20 }).map((_, pegIdx) => {
                  const pos = polarToCartesian(WHEEL_CX, WHEEL_CY, 198, pegIdx * 18);
                  return (
                    <circle
                      key={pegIdx}
                      cx={pos.x}
                      cy={pos.y}
                      r={pegIdx % 2 === 0 ? 3.2 : 2.3}
                      fill={pegIdx % 2 === 0 ? '#fde68a' : '#e2e8f0'}
                      stroke="#0f172a"
                      strokeWidth="0.9"
                      pointerEvents="none"
                    />
                  );
                })}
              </svg>

              {/* Center Interactive Medallion Spin Button */}
              <motion.button
                type="button"
                disabled={isSpinning || isGeneratingQuiz}
                onClick={handleSpin}
                whileHover={canAnimate && !isSpinning ? { scale: 1.08 } : undefined}
                whileTap={canAnimate && !isSpinning ? { scale: 0.92 } : undefined}
                aria-label="Spin Roulette Wheel"
                className="absolute z-20 w-[74px] h-[74px] sm:w-[82px] sm:h-[82px] rounded-full border-4 border-amber-400 shadow-2xl flex flex-col items-center justify-center cursor-pointer transition-colors disabled:opacity-75"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  color: 'var(--qm-text)',
                }}
              >
                {isSpinning ? (
                  <RotateCw className="w-6 h-6 animate-spin text-amber-500" />
                ) : (
                  <>
                    <span className="text-xs font-black tracking-widest">SPIN</span>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-amber-500">
                      GO
                    </span>
                  </>
                )}
              </motion.button>
            </div>

            {/* Live Idle Slice Inspector Readout */}
            {!isSpinning && !activeWinner && (
              <div
                className="px-3.5 py-2.5 rounded-xl border text-xs transition-colors"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: inspectedSlice ? 'var(--qm-primary)' : 'var(--qm-border)',
                }}
              >
                {inspectedSlice ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className="text-[10px] font-black uppercase tracking-wider truncate"
                        style={{ color: 'var(--qm-primary-text)' }}
                      >
                        {inspectedSlice.archetype.label} · {inspectedSlice.difficulty} · {inspectedSlice.domain}
                      </div>
                      <div className="font-extrabold truncate mt-0.5" style={{ color: 'var(--qm-text)' }}>
                        {inspectedSlice.topic}
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-bold tabular-nums shrink-0"
                      style={{ color: 'var(--qm-text-muted)' }}
                    >
                      {inspectedSlice.recommendedCount} Qs
                    </span>
                  </div>
                ) : (
                  <div
                    className="text-[11px] font-medium text-center"
                    style={{ color: 'var(--qm-text-muted)' }}
                  >
                    Hover or tap any wheel wedge to inspect its topic &amp; angle before spinning.
                  </div>
                )}
              </div>
            )}

            {/* Landed Result OR Primary Spin CTA */}
            <AnimatePresence mode="wait">
            {activeWinner ? (
              <motion.div
                key={activeWinner.id}
                initial={canAnimate ? { opacity: 0, y: 12, scale: 0.97 } : false}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={getSpringTransition(animationStyle)}
                className="p-4 rounded-xl border space-y-3"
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
                      <div
                        className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-black uppercase tracking-wider"
                        style={{ color: 'var(--qm-primary-text)' }}
                      >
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

                  <button
                    type="button"
                    onClick={() => handleTogglePin(activeWinner.id)}
                    aria-label={activeWinner.isPinned ? 'Unpin winning spin' : 'Pin winning spin'}
                    className="p-1.5 rounded-lg border cursor-pointer hover:brightness-95 shrink-0"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: activeWinner.isPinned ? '#f59e0b' : 'var(--qm-text-muted)',
                    }}
                  >
                    <Star className={`w-4 h-4 ${activeWinner.isPinned ? 'fill-amber-400 text-amber-500' : ''}`} />
                  </button>
                </div>

                {/* Metadata + Quick Question Count Override */}
                <div
                  className="text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
                  style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text-muted)' }}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    <span className="font-bold" style={{ color: 'var(--qm-text-secondary)' }}>
                      {activeWinner.domain}
                    </span>
                    <span>·</span>
                    <span>Formats: {activeWinner.questionStyles.slice(0, 3).map((s) => s.replace(/_/g, ' ')).join(', ')}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider mr-1">Length:</span>
                    {QUESTION_COUNT_PRESETS.map((count) => {
                      const active = selectedQuestionCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setSelectedQuestionCount(count);
                          }}
                          className="px-2 py-0.5 rounded-md border text-[11px] font-bold tabular-nums cursor-pointer transition-colors"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--qm-button)',
                                  borderColor: 'var(--qm-button)',
                                  color: 'var(--qm-button-ink)',
                                }
                              : {
                                  backgroundColor: 'var(--qm-card)',
                                  borderColor: 'var(--qm-border)',
                                  color: 'var(--qm-text-secondary)',
                                }
                          }
                        >
                          {count} Qs
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <motion.button
                    type="button"
                    disabled={isGeneratingQuiz || isSpinning}
                    whileHover={canAnimate ? { scale: 1.02 } : undefined}
                    whileTap={canAnimate ? { scale: 0.96 } : undefined}
                    onClick={() => handlePlayEntry(activeWinner, selectedQuestionCount)}
                    className="qm-cta-shimmer flex-1 min-w-[160px] py-2.5 px-4 rounded-lg font-extrabold text-xs sm:text-sm cursor-pointer hover:brightness-110 flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--qm-button)',
                      color: 'var(--qm-button-ink)',
                    }}
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span>{isGeneratingQuiz ? 'Generating Quiz...' : `Generate & Play (${selectedQuestionCount} Qs)`}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </motion.button>

                  <motion.button
                    type="button"
                    disabled={isSpinning || isGeneratingQuiz}
                    whileHover={canAnimate ? { scale: 1.03 } : undefined}
                    whileTap={canAnimate ? { scale: 0.95 } : undefined}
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
                  </motion.button>

                  <button
                    type="button"
                    disabled={isSpinning || isGeneratingQuiz}
                    onClick={() => {
                      soundFx.playClick();
                      onCustomizeSpinInBuilder({
                        ...activeWinner,
                        recommendedCount: selectedQuestionCount,
                      });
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
              </motion.div>
            ) : (
              <motion.div
                key="roulette-idle-cta"
                initial={canAnimate ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center gap-2 pt-1"
              >
                <motion.button
                  type="button"
                  disabled={isSpinning || isGeneratingQuiz}
                  whileHover={canAnimate ? { scale: 1.04, y: -1 } : undefined}
                  whileTap={canAnimate ? { scale: 0.95 } : undefined}
                  onClick={handleSpin}
                  className="qm-cta-shimmer px-6 py-3 rounded-xl font-extrabold text-sm cursor-pointer hover:brightness-110 shadow-md disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--qm-button)',
                    color: 'var(--qm-button-ink)',
                  }}
                >
                  <QuizMeIcon name="roulette" className="w-4 h-4 shrink-0" />
                  <span>{isSpinning ? 'Synthesizing Unique Quiz...' : 'Spin for Any Quiz'}</span>
                </motion.button>
                <p className="text-[11px] text-center" style={{ color: 'var(--qm-text-muted)' }}>
                  Combines smart synthesis + combinatorial domains &amp; 14 quiz formats. Never repeats recent spins.
                </p>
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          {/* RIGHT ZONE: Flattened Persistent Spin History */}
          <div
            className={`lg:col-span-5 flex flex-col min-h-[360px] lg:max-h-[78vh] ${
              mobilePanel === 'wheel' ? 'hidden lg:flex' : 'flex'
            }`}
            style={{ backgroundColor: 'var(--qm-surface)' }}
          >
            {/* Header + Stats Strip */}
            <div className="px-5 pt-5 pb-3 border-b space-y-3 shrink-0" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4" style={{ color: 'var(--qm-primary-text)' }} />
                  <h3 className="text-sm font-black tracking-tight" style={{ color: 'var(--qm-text)' }}>
                    Spin History
                  </h3>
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

              {/* Compact 4-Metric Hairline Strip */}
              <div
                className="grid grid-cols-4 divide-x rounded-lg border text-center py-1.5"
                style={{
                  borderColor: 'var(--qm-border)',
                  backgroundColor: 'var(--qm-card)',
                }}
              >
                <div className="px-1">
                  <div className="text-xs font-black tabular-nums" style={{ color: 'var(--qm-text)' }}>
                    {historyStats.totalSpins}
                  </div>
                  <div className="text-[10px] font-semibold" style={{ color: 'var(--qm-text-muted)' }}>
                    Spins
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-xs font-black tabular-nums" style={{ color: 'var(--qm-text)' }}>
                    {historyStats.playedCount}
                  </div>
                  <div className="text-[10px] font-semibold" style={{ color: 'var(--qm-text-muted)' }}>
                    Played
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-xs font-black tabular-nums" style={{ color: 'var(--qm-text)' }}>
                    {historyStats.pinnedCount}
                  </div>
                  <div className="text-[10px] font-semibold" style={{ color: 'var(--qm-text-muted)' }}>
                    Pinned
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-xs font-black tabular-nums" style={{ color: 'var(--qm-text)' }}>
                    {historyStats.uniqueDomains}
                  </div>
                  <div className="text-[10px] font-semibold" style={{ color: 'var(--qm-text-muted)' }}>
                    Domains
                  </div>
                </div>
              </div>

              {/* Segmented Filter Bar + Search */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex rounded-lg border p-0.5 shrink-0"
                  style={{ borderColor: 'var(--qm-border)', backgroundColor: 'var(--qm-card)' }}
                >
                  {(['all', 'pinned', 'played'] as HistoryFilterTab[]).map((tab) => {
                    const active = historyFilter === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setHistoryFilter(tab)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-bold capitalize cursor-pointer transition-colors"
                        style={
                          active
                            ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                            : { color: 'var(--qm-text-secondary)' }
                        }
                      >
                        {tab}
                      </button>
                    );
                  })}
                </div>

                {spinHistory.length > 3 && (
                  <div className="relative flex-1 min-w-[130px]">
                    <Search
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--qm-text-muted)' }}
                    />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Filter spins..."
                      className="w-full pl-8 pr-2.5 py-1 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Flattened Divide-Y Spin History Rows */}
            <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--qm-border)' }}>
              {filteredHistory.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <QuizMeIcon name="roulette" className="w-7 h-7 mx-auto opacity-50" />
                  <div className="text-xs font-bold" style={{ color: 'var(--qm-text)' }}>
                    {spinHistory.length === 0 ? 'No spins recorded yet' : 'No matching spins found'}
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--qm-text-muted)' }}>
                    {spinHistory.length === 0
                      ? 'Every spin is logged here with its quiz type, analytical twist, and one-click replay.'
                      : 'Try switching filter tabs or clearing your search query.'}
                  </p>
                </div>
              ) : (
                filteredHistory.map((entry) => {
                  const isActiveWinner = activeWinner?.id === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className="px-5 py-3.5 space-y-2 transition-colors"
                      style={{
                        backgroundColor: isActiveWinner ? 'var(--qm-card)' : 'transparent',
                        borderColor: 'var(--qm-border)',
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
                          <div
                            className="text-xs font-extrabold leading-snug mt-0.5 line-clamp-2"
                            style={{ color: 'var(--qm-text)' }}
                          >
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

                      <div className="flex items-center justify-between gap-2 pt-1">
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
                              backgroundColor: 'var(--qm-card)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text-secondary)',
                            }}
                            title="Lock this domain as anchor and spin a fresh variation"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Remix</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleTogglePin(entry.id)}
                            className="p-1 rounded-md cursor-pointer hover:brightness-95"
                            style={{
                              color: entry.isPinned ? '#f59e0b' : 'var(--qm-text-muted)',
                            }}
                            aria-label={entry.isPinned ? `Unpin ${entry.topic}` : `Pin ${entry.topic}`}
                            title={entry.isPinned ? 'Unpin spin' : 'Pin spin'}
                          >
                            <Star className={`w-3.5 h-3.5 ${entry.isPinned ? 'fill-amber-400 text-amber-500' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(entry.id)}
                            className="p-1 rounded-md hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                            style={{ color: 'var(--qm-text-muted)' }}
                            aria-label={`Remove ${entry.topic} from spin history`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
