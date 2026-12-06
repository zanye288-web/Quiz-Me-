import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  X,
  Mic,
  Volume2,
  VolumeX,
  Type,
  Layers,
  Award,
  Scissors,
  EyeOff,
  GraduationCap,
  Play,
  Palette,
  Sun,
  Moon,
  Monitor,
  Sliders,
  Compass,
  Calculator,
  BookOpen,
  RotateCcw,
  Coins,
} from 'lucide-react';
import {
  MascotAvatar,
  MASCOT_CATALOG,
  MASCOT_THEME_CATALOG,
  MASCOT_ACCESSORY_CATALOG,
  useMascotPreferences,
} from './MascotAvatar';
import { AssessmentConfig, PersonaType, UserStats } from '../types/quiz';
import {
  useTheme,
  FONT_CATALOG,
  UI_THEME_CATALOG,
  UI_STYLE_CATALOG,
  ACCENT_PALETTES,
  PARTICLE_PRESET_CATALOG,
  ANIMATION_STYLE_CATALOG,
  AccentColor,
} from '../context/ThemeContext';
import { VISUAL_WORLDS } from '../utils/visualWorlds';
import { soundFx } from '../utils/audio';
import {
  speechEngine,
  GEMINI_AI_VOICES,
  getGeminiVoiceById,
  FREE_HUMAN_VOICES,
  getFreeHumanVoiceById,
} from '../utils/speech';
import {
  STARTER_TUTORIAL_STORAGE_KEY,
  STARTER_BONUS_CLAIMED_KEY,
  getTutorialPreferences,
  markTutorialCompleted,
  setShowTutorialOnStartup,
} from '../utils/tutorialPrefs';

export { STARTER_TUTORIAL_STORAGE_KEY, STARTER_BONUS_CLAIMED_KEY };

interface StarterTutorialModalProps {
  isOpen: boolean;
  onClose: () => void;
  persona: PersonaType;
  onPersonaChange: (p: PersonaType) => void;
  stats: UserStats;
  onUpdateStats: (updater: (prev: UserStats) => UserStats) => void;
  onNavigateToTab?: (tab: any) => void;
  assessmentConfig?: AssessmentConfig;
  onUpdateAssessmentConfig?: (cfg: Partial<AssessmentConfig>) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onOpenAcademicProfileModal?: () => void;
  onOpenSettings?: () => void;
}

const STEP_LABELS = [
  { id: 0, short: '1. Companion', title: 'Companion, Accessory & Role' },
  { id: 1, short: '2. Theme', title: 'Theme, Surface Style & Typography' },
  { id: 2, short: '3. FX', title: 'Motion, Particles, Lighting & Comfort' },
  { id: 3, short: '4. Voice', title: 'AI Voice Studio & Quiz Superpowers' },
  { id: 4, short: '5. Ready', title: 'Quiz Defaults & Startup Preferences' },
] as const;

export const StarterTutorialModal: React.FC<StarterTutorialModalProps> = ({
  isOpen,
  onClose,
  persona,
  onPersonaChange,
  onUpdateStats,
  onNavigateToTab,
  assessmentConfig,
  onUpdateAssessmentConfig,
  soundEnabled = true,
  onToggleSound,
  onOpenAcademicProfileModal,
  onOpenSettings,
}) => {
  const [step, setStep] = useState<number>(0);
  const [miniQuizPick, setMiniQuizPick] = useState<string | null>(null);
  const [miniQuizNarrowed, setMiniQuizNarrowed] = useState<boolean>(false);
  const [bonusClaimed, setBonusClaimed] = useState<boolean>(() => getTutorialPreferences().bonusClaimed);
  const [showOnStartup, setShowOnStartup] = useState<boolean>(() => getTutorialPreferences().showOnStartup);
  const [unlockNotice, setUnlockNotice] = useState<string | null>(null);
  const [speechSettings, setSpeechSettings] = useState(() => speechEngine.getSettings());
  const [auditionVoiceId, setAuditionVoiceId] = useState<string | null>(null);
  const [customVoicePhrase, setCustomVoicePhrase] = useState<string>(
    'Welcome to QuizMe! Let us master your next topic together.'
  );
  const [isTouringVoices, setIsTouringVoices] = useState<boolean>(false);
  const voiceTourActiveRef = React.useRef<boolean>(false);

  const {
    mascotCharacter,
    mascotTheme,
    mascotAccessory,
    mascotCoins,
    unlockedMascots,
    unlockedAccessories,
    currentMascotMeta,
    setMascotCharacter,
    setMascotTheme,
    setMascotAccessory,
    purchaseMascot,
    purchaseAccessory,
  } = useMascotPreferences();

  const {
    theme,
    setTheme,
    accent,
    setAccent,
    fontFamily,
    setFontFamily,
    uiTheme,
    setUiTheme,
    uiStyle,
    setUiStyle,
    uiDensity,
    setUiDensity,
    cardRadius,
    setCardRadius,
    animationStyle,
    setAnimationStyle,
    particlesEnabled,
    setParticlesEnabled,
    particlePreset,
    setParticlePreset,
    rtxEnabled,
    setRtxEnabled,
    glowEnabled,
    setGlowEnabled,
    eyeComfortWarmth,
    setEyeComfortWarmth,
    soundVolume,
    setSoundVolume,
    questionLayout,
    setQuestionLayout,
    autoReadQuestions,
    setAutoReadQuestions,
    adaptiveDifficultyEnabled,
    setAdaptiveDifficultyEnabled,
    resetAllSettings,
    activeWorld,
    setActiveWorld,
  } = useTheme();

  useEffect(() => {
    if (!isOpen) return;
    const prefs = getTutorialPreferences();
    setBonusClaimed(prefs.bonusClaimed);
    setShowOnStartup(prefs.showOnStartup);
    setSpeechSettings(speechEngine.getSettings());
    const unsubSettings = speechEngine.subscribeSettings((next) => setSpeechSettings(next));
    const unsubState = speechEngine.subscribeState((speaking, reqId) => {
      if (!speaking) {
        setAuditionVoiceId(null);
      } else if (reqId && reqId.startsWith('tutorial_voice_')) {
        setAuditionVoiceId(reqId.replace('tutorial_voice_', ''));
      }
    });
    return () => {
      voiceTourActiveRef.current = false;
      setIsTouringVoices(false);
      unsubSettings();
      unsubState();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || step !== 3) {
      voiceTourActiveRef.current = false;
      setIsTouringVoices(false);
    }
  }, [isOpen, step]);

  if (!isOpen) return null;

  const totalSteps = STEP_LABELS.length;
  const activeFontMeta = FONT_CATALOG.find((f) => f.id === fontFamily) || FONT_CATALOG[0];

  const handlePauseForNow = () => {
    // Pause for this session without suppressing future tutorial occurrences
    soundFx.playClick();
    onClose();
  };

  const handleCompleteTutorial = (claimReward = true) => {
    markTutorialCompleted({
      claimBonus: claimReward,
      showOnStartup,
    });
    if (claimReward && !bonusClaimed) {
      setBonusClaimed(true);
      soundFx.playBadgeUnlock();
      onUpdateStats((prev) => ({
        ...prev,
        xp: prev.xp + 50,
        gems: prev.gems + 15,
      }));
    } else {
      soundFx.playClick();
    }
    onClose();
  };

  const handleSelectMascot = (id: (typeof MASCOT_CATALOG)[number]['id']) => {
    if (unlockedMascots.includes(id)) {
      soundFx.playPop();
      setMascotCharacter(id, true);
      setUnlockNotice(null);
      return;
    }
    const res = purchaseMascot(id);
    if (res.success) {
      soundFx.playBadgeUnlock();
      setUnlockNotice(res.message);
    } else {
      soundFx.playClick();
      setUnlockNotice(res.message);
    }
  };

  const handleSelectAccessory = (id: (typeof MASCOT_ACCESSORY_CATALOG)[number]['id']) => {
    if (unlockedAccessories.includes(id)) {
      soundFx.playPop();
      setMascotAccessory(id);
      setUnlockNotice(null);
      return;
    }
    const res = purchaseAccessory(id);
    if (res.success) {
      soundFx.playBadgeUnlock();
      setUnlockNotice(res.message);
    } else {
      soundFx.playClick();
      setUnlockNotice(res.message);
    }
  };

  const handleAuditionVoice = (voice: (typeof GEMINI_AI_VOICES)[number], overrideText?: string) => {
    soundFx.playClick();
    voiceTourActiveRef.current = false;
    setIsTouringVoices(false);
    if (auditionVoiceId === voice.id && !overrideText) {
      speechEngine.stop();
      setAuditionVoiceId(null);
      return;
    }
    speechEngine.updateSettings({
      ttsProvider: 'gemini_ai',
      geminiVoice: voice.id,
      activeCustomProfileId: null,
    });
    setAuditionVoiceId(voice.id);
    speechEngine.speak(overrideText?.trim() || voice.sampleLine, {
      id: `tutorial_voice_${voice.id}`,
      preferredEngine: 'gemini_ai',
      geminiVoice: voice.id,
      stylePrompt: voice.stylePrompt,
      onEnd: () => setAuditionVoiceId(null),
      onError: () => setAuditionVoiceId(null),
    });
  };

  const handleAuditionHumanVoice = (
    voice: (typeof FREE_HUMAN_VOICES)[number],
    overrideText?: string
  ) => {
    soundFx.playClick();
    voiceTourActiveRef.current = false;
    setIsTouringVoices(false);
    if (auditionVoiceId === `human_${voice.id}` && !overrideText) {
      speechEngine.stop();
      setAuditionVoiceId(null);
      return;
    }
    speechEngine.updateSettings({
      ttsProvider: 'free_human',
      humanVoice: voice.id,
      activeCustomProfileId: null,
    });
    setAuditionVoiceId(`human_${voice.id}`);
    speechEngine.speak(overrideText?.trim() || voice.sampleLine, {
      id: `tutorial_voice_human_${voice.id}`,
      preferredEngine: 'free_human',
      humanVoice: voice.id,
      voiceName: voice.id,
      onEnd: () => setAuditionVoiceId(null),
      onError: () => setAuditionVoiceId(null),
    });
  };

  const handleTestCustomVoice = () => {
    if (speechSettings.ttsProvider === 'free_human') {
      const activeHuman = getFreeHumanVoiceById(speechSettings.humanVoice);
      handleAuditionHumanVoice(activeHuman, customVoicePhrase.trim() || activeHuman.sampleLine);
      return;
    }
    const active = getGeminiVoiceById(speechSettings.geminiVoice);
    handleAuditionVoice(active, customVoicePhrase.trim() || active.sampleLine);
  };

  const handleAuditionNextVoice = () => {
    soundFx.playClick();
    voiceTourActiveRef.current = false;
    setIsTouringVoices(false);

    if (speechSettings.ttsProvider === 'free_human') {
      const idx = FREE_HUMAN_VOICES.findIndex((v) => v.id === speechSettings.humanVoice);
      const nextHuman = FREE_HUMAN_VOICES[(idx + 1) % FREE_HUMAN_VOICES.length];
      speechEngine.updateSettings({
        ttsProvider: 'free_human',
        humanVoice: nextHuman.id,
        activeCustomProfileId: null,
      });
      setAuditionVoiceId(`human_${nextHuman.id}`);
      speechEngine.speak(customVoicePhrase.trim() || nextHuman.sampleLine, {
        id: `tutorial_voice_human_${nextHuman.id}`,
        preferredEngine: 'free_human',
        humanVoice: nextHuman.id,
        voiceName: nextHuman.id,
        onEnd: () => setAuditionVoiceId(null),
        onError: () => setAuditionVoiceId(null),
      });
      return;
    }

    const idx = GEMINI_AI_VOICES.findIndex((v) => v.id === speechSettings.geminiVoice);
    const nextVoice = GEMINI_AI_VOICES[(idx + 1) % GEMINI_AI_VOICES.length];
    speechEngine.updateSettings({
      ttsProvider: 'gemini_ai',
      geminiVoice: nextVoice.id,
      activeCustomProfileId: null,
    });
    setAuditionVoiceId(nextVoice.id);
    speechEngine.speak(customVoicePhrase.trim() || nextVoice.sampleLine, {
      id: `tutorial_voice_${nextVoice.id}`,
      preferredEngine: 'gemini_ai',
      geminiVoice: nextVoice.id,
      stylePrompt: nextVoice.stylePrompt,
      onEnd: () => setAuditionVoiceId(null),
      onError: () => setAuditionVoiceId(null),
    });
  };

  const handleToggleVoiceTour = () => {
    soundFx.playClick();
    if (isTouringVoices) {
      voiceTourActiveRef.current = false;
      setIsTouringVoices(false);
      speechEngine.stop();
      setAuditionVoiceId(null);
      return;
    }
    voiceTourActiveRef.current = true;
    setIsTouringVoices(true);

    if (speechSettings.ttsProvider === 'free_human') {
      const runHumanAt = (index: number) => {
        if (!voiceTourActiveRef.current || index >= FREE_HUMAN_VOICES.length) {
          voiceTourActiveRef.current = false;
          setIsTouringVoices(false);
          setAuditionVoiceId(null);
          return;
        }
        const voice = FREE_HUMAN_VOICES[index];
        speechEngine.updateSettings({
          ttsProvider: 'free_human',
          humanVoice: voice.id,
          activeCustomProfileId: null,
        });
        setAuditionVoiceId(`human_${voice.id}`);
        const text = customVoicePhrase.trim()
          ? `${voice.name}: ${customVoicePhrase.trim()}`
          : `Hi, I am ${voice.name}, ${voice.styleTag}.`;
        speechEngine.speak(text, {
          id: `tutorial_voice_human_${voice.id}`,
          preferredEngine: 'free_human',
          humanVoice: voice.id,
          voiceName: voice.id,
          onEnd: () => {
            if (voiceTourActiveRef.current) runHumanAt(index + 1);
          },
          onError: () => {
            if (voiceTourActiveRef.current) runHumanAt(index + 1);
          },
        });
      };
      runHumanAt(0);
      return;
    }

    const runAt = (index: number) => {
      if (!voiceTourActiveRef.current || index >= GEMINI_AI_VOICES.length) {
        voiceTourActiveRef.current = false;
        setIsTouringVoices(false);
        setAuditionVoiceId(null);
        return;
      }
      const voice = GEMINI_AI_VOICES[index];
      speechEngine.updateSettings({
        ttsProvider: 'gemini_ai',
        geminiVoice: voice.id,
        activeCustomProfileId: null,
      });
      setAuditionVoiceId(voice.id);
      const text = customVoicePhrase.trim()
        ? `${voice.name}: ${customVoicePhrase.trim()}`
        : `Hi, I am ${voice.name}. ${voice.tagline}.`;
      speechEngine.speak(text, {
        id: `tutorial_voice_${voice.id}`,
        preferredEngine: 'gemini_ai',
        geminiVoice: voice.id,
        stylePrompt: voice.stylePrompt,
        onEnd: () => {
          if (voiceTourActiveRef.current) runAt(index + 1);
        },
        onError: () => {
          if (voiceTourActiveRef.current) runAt(index + 1);
        },
      });
    };
    runAt(0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Tutorial and Live Customizer"
    >
      <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Top Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="shrink-0">
              <MascotAvatar
                mood={step === 4 ? 'streak' : step === 3 ? 'thinking' : 'happy'}
                size="sm"
                interactive={false}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                <span>Interactive Guide &amp; Customizer</span>
                <span aria-hidden="true">·</span>
                <span>
                  Step {step + 1} of {totalSteps}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate">
                {STEP_LABELS[step]?.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePauseForNow}
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 flex items-center gap-1 text-xs font-semibold"
            title="Close for this session (tutorial will still appear next time until finished)"
            aria-label="Close for now"
          >
            <span className="hidden sm:inline">Pause</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clickable Step Navigation Strip */}
        <div className="px-3 sm:px-6 py-2 bg-slate-100/70 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
          {STEP_LABELS.map((item) => {
            const isActive = step === item.id;
            const isPast = step > item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setStep(item.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isPast
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isPast && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{item.short}</span>
              </button>
            );
          })}
        </div>

        {/* Step Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* STEP 0: Companion, Accessory, Aura & Learning Mode */}
          {step === 0 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="shrink-0">
                    <MascotAvatar mood="happy" size="md" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      &ldquo;{currentMascotMeta.greeting || 'Ready to explore and master new concepts together!'}&rdquo;
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Equipped: <strong>{currentMascotMeta.title}</strong> · {currentMascotMeta.tagline}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-700 dark:text-amber-300 shrink-0 self-start sm:self-center tabular-nums">
                  <Coins className="w-3.5 h-3.5" />
                  <span>{mascotCoins} Coins</span>
                </div>
              </div>

              {unlockNotice && (
                <div className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300 flex items-center justify-between">
                  <span>{unlockNotice}</span>
                  <button
                    type="button"
                    onClick={() => setUnlockNotice(null)}
                    className="text-indigo-500 hover:text-indigo-700 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Companion Character Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    1. Choose Your Companion Character
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {unlockedMascots.length} / {MASCOT_CATALOG.length} unlocked
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {MASCOT_CATALOG.map((m) => {
                    const isSelected = mascotCharacter === m.id;
                    const isUnlocked = unlockedMascots.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectMascot(m.id)}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-colors cursor-pointer min-w-0 ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                            : isUnlocked
                            ? 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            : 'border-slate-200/70 dark:border-slate-800/70 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <MascotAvatar
                          character={m.id}
                          theme={isSelected ? mascotTheme : m.defaultTheme}
                          accessory={isSelected ? mascotAccessory : m.defaultAccessory}
                          size="xs"
                          interactive={false}
                        />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-full">
                          {m.name}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {isUnlocked ? m.rarity : `${m.costCoins} coins`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Aura & Accessories */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    2. Companion Color Aura
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
                    {MASCOT_THEME_CATALOG.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setMascotTheme(t.id);
                        }}
                        className={`w-8 h-8 rounded-full ${t.swatchClass} transition-opacity cursor-pointer ${
                          mascotTheme === t.id ? 'ring-2 ring-offset-2 ring-indigo-500' : 'opacity-75 hover:opacity-100'
                        }`}
                        title={t.label}
                        aria-label={`Select ${t.label} aura`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    3. Companion Accessory
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MASCOT_ACCESSORY_CATALOG.slice(0, 6).map((acc) => {
                      const isEquipped = mascotAccessory === acc.id;
                      const isUnlocked = unlockedAccessories.includes(acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => handleSelectAccessory(acc.id)}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold truncate transition-colors cursor-pointer min-h-[36px] ${
                            isEquipped
                              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                          }`}
                          title={isUnlocked ? acc.name : `${acc.name} (${acc.costCoins} coins)`}
                        >
                          {acc.name.split(' ').slice(-1)[0]}
                          {!isUnlocked ? ` (${acc.costCoins})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Learning Mode & Academic Calibration */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    4. Learning Perspective
                  </label>
                  {onOpenAcademicProfileModal && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onOpenAcademicProfileModal();
                      }}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Set Grade Level &amp; Exam Board</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['Student', 'Teacher'] as PersonaType[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        onPersonaChange(p);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        persona === p
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {p} Mode
                        </span>
                        {persona === p && <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {p === 'Student'
                          ? 'Gamified XP, streaks, friendly hints & step-by-step tutoring.'
                          : 'Bloom taxonomy alignment, grading rubrics & printable worksheets.'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: Live Appearance, UI Theme, Surface Style & Fonts */}
          {step === 1 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Color Mode & Accent */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Color Mode
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    {(
                      [
                        { id: 'light', label: 'Light', Icon: Sun },
                        { id: 'dark', label: 'Dark', Icon: Moon },
                        { id: 'system', label: 'System', Icon: Monitor },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setTheme(id);
                        }}
                        className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-h-[38px] ${
                          theme === id
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Accent Color
                  </label>
                  <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
                    {(Object.keys(ACCENT_PALETTES) as AccentColor[]).map((key) => {
                      const pal = ACCENT_PALETTES[key];
                      const active = accent === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            soundFx.playSelect();
                            setAccent(key);
                          }}
                          className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                            active ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: pal.primaryHex }}
                          title={pal.name}
                          aria-label={`Set accent color to ${pal.name}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 11 Curated Dual-Mode Visual Worlds Quick-Pick */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Choose Your Visual World (11 Dual-Mode Worlds)</span>
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Transforms Light &amp; Dark atmosphere
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                  {VISUAL_WORLDS.map((w) => {
                    const isSelected = activeWorld === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setActiveWorld(w.id, { animate: true, applyWorldDefaults: true });
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/75 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {w.name}
                          </span>
                          <span
                            className="w-6 h-2 rounded-full shrink-0"
                            style={{ background: w.heroGradientLight }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {w.category} · {w.recommendedMode === 'dark' ? 'Dark' : 'Light'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Signature Visual Theme Catalog */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Visual Theme Palette ({UI_THEME_CATALOG.length} Themes)</span>
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Updates live across app
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                  {UI_THEME_CATALOG.map((item) => {
                    const isSelected = uiTheme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          soundFx.playPop();
                          setUiTheme(item.id);
                          setTheme(item.recommendedMode);
                          setAccent(item.recommendedAccent);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </span>
                          <span className={`w-6 h-2 rounded-full shrink-0 bg-gradient-to-r ${item.swatchGradient}`} />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.badge} · {item.recommendedMode === 'dark' ? 'Dark' : 'Light'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Surface Geometry Style */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Card &amp; Surface Geometry Style
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {UI_STYLE_CATALOG.slice(0, 8).map((st) => {
                    const isSelected = uiStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          setUiStyle(st.id);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{st.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{st.badge}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Typography Switcher */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Reading Font (12 Curated Typefaces)</span>
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Active: {activeFontMeta.name}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {FONT_CATALOG.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        setFontFamily(f.id);
                      }}
                      className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        fontFamily === f.id
                          ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold truncate" style={{ fontFamily: f.cssFamily }}>
                        {f.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{f.badge || f.style}</div>
                    </button>
                  ))}
                </div>
                <div
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
                  style={{ fontFamily: activeFontMeta.cssFamily }}
                >
                  Specimen Preview: {activeFontMeta.sample}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Motion, Visual Effects, RTX Lighting & Eye Comfort */}
          {step === 2 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Animation Style */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Motion &amp; Animation Feel
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ANIMATION_STYLE_CATALOG.map((anim) => {
                    const active = animationStyle === anim.id;
                    return (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          setAnimationStyle(anim.id);
                        }}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                          <span>{anim.name}</span>
                          <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                            {anim.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {anim.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Particles & Preset */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Interactive Background Particles
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Choose a particle field effect or disable for zero distraction
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setParticlesEnabled(!particlesEnabled);
                    }}
                    className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 ${
                      particlesEnabled ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                    }`}
                    aria-label="Toggle Background Particles"
                  >
                    <div className="bg-white w-4 h-4 rounded-full shadow-xs" />
                  </button>
                </div>

                {particlesEnabled && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {PARTICLE_PRESET_CATALOG.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setParticlePreset(preset.id);
                        }}
                        className={`p-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                          particlePreset === preset.id
                            ? 'border-indigo-500 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 font-bold'
                            : 'border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="truncate font-semibold">{preset.name}</div>
                        <div className="text-[10px] text-slate-500 truncate">{preset.badge}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* RTX Lighting & Ambient Glow (OFF by default) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      RTX Dynamic Lighting
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ray-traced cursor illumination &amp; reflections (OFF by default)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setRtxEnabled(!rtxEnabled);
                    }}
                    className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 ${
                      rtxEnabled ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                    }`}
                    aria-label="Toggle RTX Lighting"
                  >
                    <div className="bg-white w-4 h-4 rounded-full shadow-xs" />
                  </button>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Ambient Glow &amp; Aurora Orbs
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Soft ambient surface glow (OFF by default)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setGlowEnabled(!glowEnabled);
                    }}
                    className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 ${
                      glowEnabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                    }`}
                    aria-label="Toggle Ambient Glow"
                  >
                    <div className="bg-white w-4 h-4 rounded-full shadow-xs" />
                  </button>
                </div>
              </div>

              {/* Eye Comfort Warmth & Density */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                    <label htmlFor="tutorial-eye-warmth">Eye-Comfort Warmth Filter</label>
                    <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                      {eyeComfortWarmth}%
                    </span>
                  </div>
                  <input
                    id="tutorial-eye-warmth"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={eyeComfortWarmth}
                    onChange={(e) => setEyeComfortWarmth(Number(e.target.value))}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Spacing &amp; Corner Style
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(['comfortable', 'compact'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setUiDensity(d);
                        }}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                          uiDensity === d
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                    <span className="text-slate-300 dark:text-slate-700">|</span>
                    {(['3xl', 'xl', 'md'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setCardRadius(r);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono cursor-pointer ${
                          cardRadius === r
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: AI Voice Studio, Sound FX & Interactive Sandbox */}
          {step === 3 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Gemini AI Voice Persona Picker */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Volume2 className="w-4 h-4 text-indigo-500" />
                        <span>Customize AI Tutor &amp; Question Voice ({GEMINI_AI_VOICES.length} Voices)</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Each voice uses a distinct tone, pitch register, and delivery style—hit Preview to compare
                      </div>
                    </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          speechEngine.updateSettings({ ttsProvider: 'gemini_ai' });
                        }}
                        className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                          speechSettings.ttsProvider !== 'free_human'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Studio Personas ({GEMINI_AI_VOICES.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          speechEngine.updateSettings({ ttsProvider: 'free_human' });
                        }}
                        className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                          speechSettings.ttsProvider === 'free_human'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Human Web Voices ({FREE_HUMAN_VOICES.length})
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setAutoReadQuestions(!autoReadQuestions);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        autoReadQuestions
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Auto-Read: {autoReadQuestions ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                {speechSettings.ttsProvider === 'free_human' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
                    {FREE_HUMAN_VOICES.map((voice) => {
                      const isSelected = speechSettings.humanVoice === voice.id;
                      const isPlaying = auditionVoiceId === `human_${voice.id}`;
                      return (
                        <div
                          key={voice.id}
                          className={`p-2.5 rounded-xl border flex flex-col justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-2xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playSelect();
                              speechEngine.updateSettings({
                                ttsProvider: 'free_human',
                                humanVoice: voice.id,
                                activeCustomProfileId: null,
                              });
                            }}
                            className="text-left cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded bg-gradient-to-br ${voice.accentColor} text-white text-[9px] font-black flex items-center justify-center shrink-0`}
                              >
                                {voice.name[0]}
                              </span>
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {voice.name}
                              </span>
                            </div>
                            <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 leading-tight truncate">
                              {voice.accent}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                              {voice.styleTag}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAuditionHumanVoice(voice)}
                            className={`w-full py-1 px-2 rounded-lg text-[11px] font-semibold cursor-pointer flex items-center justify-center gap-1 transition-colors ${
                              isPlaying
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'
                            }`}
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>{isPlaying ? 'Stop' : 'Preview'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {GEMINI_AI_VOICES.map((voice) => {
                      const isSelected = speechSettings.geminiVoice === voice.id;
                      const isPlaying = auditionVoiceId === voice.id;
                      return (
                        <div
                          key={voice.id}
                          className={`p-2.5 rounded-xl border flex flex-col justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-2xs'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playSelect();
                              speechEngine.updateSettings({
                                ttsProvider: 'gemini_ai',
                                geminiVoice: voice.id,
                                activeCustomProfileId: null,
                              });
                            }}
                            className="text-left cursor-pointer space-y-0.5"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded bg-gradient-to-br ${voice.accentColor} text-white text-[9px] font-black flex items-center justify-center shrink-0`}
                              >
                                {voice.name[0]}
                              </span>
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {voice.name}
                              </span>
                            </div>
                            <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 leading-tight">
                              {voice.vocalProfile}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                              {voice.tagline}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAuditionVoice(voice)}
                            className={`w-full py-1 px-2 rounded-lg text-[11px] font-semibold cursor-pointer flex items-center justify-center gap-1 transition-colors ${
                              isPlaying
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'
                            }`}
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>{isPlaying ? 'Stop' : 'Preview'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Interactive Voice Test Phrase Playground */}
                <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-900/60 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      Test Any Voice With Your Own Phrase
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        {
                          label: 'Biology',
                          text: 'Mitochondria generate cellular energy through oxidative phosphorylation.',
                        },
                        {
                          label: 'Math',
                          text: 'To solve x squared minus five x plus six equals zero, factor into two binomials.',
                        },
                        {
                          label: 'Quiz Intro',
                          text: 'Ready for a quick five-question sprint? Let us lock in your streak!',
                        },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setCustomVoicePhrase(chip.text);
                          }}
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={customVoicePhrase}
                      onChange={(e) => setCustomVoicePhrase(e.target.value)}
                      placeholder="Type anything for the AI voice to read aloud..."
                      className="min-w-[180px] flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleTestCustomVoice}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                        ((speechSettings.ttsProvider === 'free_human' &&
                          auditionVoiceId === `human_${speechSettings.humanVoice}`) ||
                          (speechSettings.ttsProvider !== 'free_human' &&
                            auditionVoiceId === speechSettings.geminiVoice)) &&
                        !isTouringVoices
                          ? 'bg-rose-600 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>
                        {((speechSettings.ttsProvider === 'free_human' &&
                          auditionVoiceId === `human_${speechSettings.humanVoice}`) ||
                          (speechSettings.ttsProvider !== 'free_human' &&
                            auditionVoiceId === speechSettings.geminiVoice)) &&
                        !isTouringVoices
                          ? 'Stop'
                          : `Test ${
                              speechSettings.ttsProvider === 'free_human'
                                ? getFreeHumanVoiceById(speechSettings.humanVoice).name
                                : speechSettings.geminiVoice
                            }`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAuditionNextVoice}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer transition-colors"
                    >
                      Next Voice →
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleVoiceTour}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        isTouringVoices
                          ? 'border-rose-500 bg-rose-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                      }`}
                    >
                      {isTouringVoices
                        ? 'Stop Tour'
                        : speechSettings.ttsProvider === 'free_human'
                        ? `Tour All ${FREE_HUMAN_VOICES.length}`
                        : `Tour All ${GEMINI_AI_VOICES.length}`}
                    </button>
                  </div>
                </div>

                {/* Speech Speed, Pitch & Sound Effects Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <label htmlFor="tutorial-voice-rate">Speaking Speed</label>
                      <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                        {speechSettings.rate.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      id="tutorial-voice-rate"
                      type="range"
                      min={0.75}
                      max={1.5}
                      step={0.05}
                      value={speechSettings.rate}
                      onChange={(e) => speechEngine.updateSettings({ rate: Number(e.target.value) })}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <label htmlFor="tutorial-voice-pitch">Voice Pitch</label>
                      <span className="font-mono tabular-nums text-violet-600 dark:text-violet-400">
                        {speechSettings.pitch.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      id="tutorial-voice-pitch"
                      type="range"
                      min={0.65}
                      max={1.4}
                      step={0.05}
                      value={speechSettings.pitch}
                      onChange={(e) => speechEngine.updateSettings({ pitch: Number(e.target.value) })}
                      className="w-full accent-violet-600 cursor-pointer"
                    />
                  </div>

                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <label htmlFor="tutorial-sfx-volume">Sound FX Volume</label>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          {Math.round(soundVolume * 100)}%
                        </span>
                        {onToggleSound && (
                          <button
                            type="button"
                            onClick={onToggleSound}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer"
                            title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                          >
                            {soundEnabled ? (
                              <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      id="tutorial-sfx-volume"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={soundVolume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSoundVolume(v);
                        soundFx.setVolume(v);
                      }}
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Interactive Quiz Superpowers Sandbox */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    Interactive Quiz Sandbox (Try 50/50 &amp; Feedback)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playHint();
                      setMiniQuizNarrowed(true);
                    }}
                    disabled={miniQuizNarrowed}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    <span>{miniQuizNarrowed ? '50/50 Applied!' : 'Try 50/50 Narrow'}</span>
                  </button>
                </div>

                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Which organelle is known as the powerhouse of the eukaryotic cell?
                </h4>

                <div className="grid grid-cols-2 gap-2">
                  {['Golgi Apparatus', 'Mitochondria', 'Ribosome', 'Lysosome'].map((opt) => {
                    const isEliminated =
                      miniQuizNarrowed && (opt === 'Golgi Apparatus' || opt === 'Lysosome');
                    const isPicked = miniQuizPick === opt;
                    const isCorrect = opt === 'Mitochondria';
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={isEliminated}
                        onClick={() => {
                          setMiniQuizPick(opt);
                          if (isCorrect) soundFx.playCorrect();
                          else soundFx.playIncorrect();
                        }}
                        className={`p-2.5 rounded-xl border text-left text-xs font-semibold transition-colors cursor-pointer ${
                          isEliminated
                            ? 'opacity-35 line-through border-slate-200 dark:border-slate-800'
                            : isPicked
                            ? isCorrect
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                              : 'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-indigo-400'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {miniQuizPick && (
                  <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {miniQuizPick === 'Mitochondria'
                      ? 'Spot on — Mitochondria generate ATP energy for the cell.'
                      : 'Try selecting Mitochondria or clicking 50/50 Narrow above.'}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>[M] Speak Answer Aloud</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <span>Spoiler-Shielded Visuals</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>[V] Read Aloud · [T] AI Tutor</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Quiz Workspace Defaults, Startup Behavior & Starter Pack */}
          {step === 4 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Default Quiz Workspace & Tools */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Default Quiz Workspace &amp; Built-In Tools</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      resetAllSettings();
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Visual Defaults</span>
                  </button>
                </div>

                {/* Question Layout */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'stacked', label: 'Stacked Cards', desc: 'Classic vertical layout' },
                      { id: 'split', label: 'Split Media', desc: 'Media beside choices' },
                      { id: 'focus', label: 'Focus Zen', desc: 'Distraction-free single view' },
                    ] as const
                  ).map((lay) => (
                    <button
                      key={lay.id}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        setQuestionLayout(lay.id);
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        questionLayout === lay.id
                          ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{lay.label}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{lay.desc}</div>
                    </button>
                  ))}
                </div>

                {/* Built-in Study Tool & Feedback Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {onUpdateAssessmentConfig && assessmentConfig && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onUpdateAssessmentConfig({
                            calculatorEnabled: !(assessmentConfig.calculatorEnabled ?? true),
                          });
                        }}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          <Calculator className="w-4 h-4 text-indigo-500" />
                          <span>Scientific &amp; Graphing Calc</span>
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            (assessmentConfig.calculatorEnabled ?? true)
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {(assessmentConfig.calculatorEnabled ?? true) ? 'Enabled' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onUpdateAssessmentConfig({
                            dictionaryEnabled: !(assessmentConfig.dictionaryEnabled ?? true),
                          });
                        }}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          <BookOpen className="w-4 h-4 text-emerald-500" />
                          <span>Academic Dictionary</span>
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            (assessmentConfig.dictionaryEnabled ?? true)
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {(assessmentConfig.dictionaryEnabled ?? true) ? 'Enabled' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onUpdateAssessmentConfig({
                            feedbackTiming:
                              assessmentConfig.feedbackTiming === 'instant' ? 'deferred' : 'instant',
                          });
                        }}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          <Layers className="w-4 h-4 text-amber-500" />
                          <span>Answer Feedback Timing</span>
                        </span>
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {assessmentConfig.feedbackTiming === 'deferred' ? 'End Review' : 'Instant'}
                        </span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setAdaptiveDifficultyEnabled(!adaptiveDifficultyEnabled);
                    }}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <Sparkles className="w-4 h-4 text-violet-500" />
                      <span>Smart Adaptive Difficulty</span>
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        adaptiveDifficultyEnabled
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {adaptiveDifficultyEnabled ? 'Enabled' : 'Off'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Tutorial Occurrence Toggle */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/30 gap-4">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Show this Tutorial &amp; Customizer automatically on startup</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    Turn ON to launch this guide when you open the app, or turn OFF and reopen anytime from Settings or your profile menu.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showOnStartup;
                    soundFx.playClick();
                    setShowOnStartup(next);
                    setShowTutorialOnStartup(next);
                  }}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 ${
                    showOnStartup ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                  }`}
                  aria-label="Toggle show tutorial automatically on startup"
                >
                  <div className="bg-white w-4 h-4 rounded-full shadow-xs" />
                </button>
              </div>

              {/* Starter Scholar Pack Summary */}
              <div className="text-center py-2 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Your Study Space Is Customized &amp; Ready
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                    {bonusClaimed
                      ? 'Your live visual, voice, and quiz preferences are saved. Dive back into the Studio or fine-tune everything in Settings.'
                      : 'Claim your Starter Scholar Pack (+50 XP & +15 Gems) and start your first session.'}
                  </p>
                </div>

                <div className="inline-flex items-center gap-4 px-5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-bold text-xs tabular-nums">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>+50 Starter XP</span>
                  <span aria-hidden="true">·</span>
                  <span>+15 Scholar Gems</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="p-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setStep((prev) => prev - 1);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer min-h-[40px]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            ) : (
              onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    handlePauseForNow();
                    onOpenSettings();
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer min-h-[40px]"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Full Settings</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePauseForNow}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer min-h-[40px]"
            >
              Pause for Now
            </button>

            {step < totalSteps - 1 ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setStep((prev) => prev + 1);
                }}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm cursor-pointer min-h-[40px]"
              >
                <span>Next Step</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  handleCompleteTutorial(true);
                  if (onNavigateToTab) onNavigateToTab('studio');
                }}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white text-xs font-bold shadow-sm cursor-pointer min-h-[40px]"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{bonusClaimed ? 'Save & Open Studio' : 'Claim +50 XP & Start'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
