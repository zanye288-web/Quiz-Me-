import React, { useState, useEffect, useMemo } from 'react';
import {
  Volume2,
  VolumeX,
  Sparkles,
  Play,
  Square,
  RotateCcw,
  Check,
  Globe,
  Cloud,
  Laptop,
  Search,
  ChevronDown,
  Wand2,
  BookmarkPlus,
  Trash2,
  AudioWaveform,
} from 'lucide-react';
import {
  speechEngine,
  SpeechSettings,
  VOICE_PRESETS,
  VoicePreset,
  GEMINI_AI_VOICES,
  getGeminiVoiceById,
  GeminiVoiceOption,
  FREE_HUMAN_VOICES,
  getFreeHumanVoiceById,
  FreeHumanVoiceOption,
  AI_VOICE_STYLE_PRESETS,
  SynthesisMetadata,
  TtsProviderEngine,
} from '../utils/speech';
import { soundFx } from '../utils/audio';
import { SUPPORTED_LANGUAGES, getLanguageByCode, SupportedLanguage } from '../data/languages';
import { QuizMeIcon } from './icons/QuizMeIcons';

interface VoiceCustomizerPanelProps {
  compact?: boolean;
  initialLanguage?: string;
  autoReadQuestions?: boolean;
  onToggleAutoReadQuestions?: () => void;
}

export const VoiceCustomizerPanel: React.FC<VoiceCustomizerPanelProps> = ({
  compact = false,
  initialLanguage,
  autoReadQuestions,
  onToggleAutoReadQuestions,
}) => {
  const [settings, setSettings] = useState<SpeechSettings>(() => speechEngine.getSettings());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => speechEngine.getVoices());
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [synthMeta, setSynthMeta] = useState<SynthesisMetadata>(() => speechEngine.getLastSynthesisMeta());
  const [langSearch, setLangSearch] = useState<string>('');
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState<boolean>(false);
  const [sampleText, setSampleText] = useState<string>(
    () => getLanguageByCode(speechEngine.getSettings().currentLanguage).sampleSentence
  );
  const [newProfileName, setNewProfileName] = useState<string>('');
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [isTouringVoices, setIsTouringVoices] = useState<boolean>(false);
  const tourActiveRef = React.useRef<boolean>(false);

  const currentLangObj = useMemo(
    () => getLanguageByCode(settings.currentLanguage),
    [settings.currentLanguage]
  );

  useEffect(() => {
    if (initialLanguage) {
      const matched = getLanguageByCode(initialLanguage);
      speechEngine.setLanguage(matched.bcp47);
      setSampleText(matched.sampleSentence);
    }
  }, [initialLanguage]);

  useEffect(() => {
    setVoices(speechEngine.getVoices());
    const unsubSettings = speechEngine.subscribeSettings((newS) => {
      setSettings(newS);
    });
    const unsubState = speechEngine.subscribeState((speaking, id) => {
      setIsSpeaking(speaking);
      setSpeakingId(id);
    });
    const unsubMeta = speechEngine.subscribeMeta((meta) => {
      setSynthMeta(meta);
    });

    const handleVoicesChanged = () => {
      setVoices(speechEngine.getVoices());
    };
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof window.speechSynthesis.addEventListener === 'function'
    ) {
      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
    }

    return () => {
      tourActiveRef.current = false;
      unsubSettings();
      unsubState();
      unsubMeta();
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof window.speechSynthesis.removeEventListener === 'function'
      ) {
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
      }
    };
  }, []);

  const handleUpdate = (partial: Partial<SpeechSettings>) => {
    soundFx.playClick();
    speechEngine.updateSettings({
      ...partial,
      activeCustomProfileId: null,
    });
  };

  const handleSelectLanguage = (lang: SupportedLanguage) => {
    soundFx.playClick();
    speechEngine.setLanguage(lang.bcp47);
    setSampleText(lang.sampleSentence);
    setIsLangDropdownOpen(false);
    setLangSearch('');
  };

  const handleSelectPreset = (preset: VoicePreset) => {
    soundFx.playClick();
    speechEngine.applyPreset(preset.id);
  };

  const handlePreviewGeminiVoice = (voice: GeminiVoiceOption) => {
    soundFx.playClick();
    const previewId = `gemini_preview_${voice.id}`;
    if (isSpeaking && speakingId === previewId) {
      speechEngine.stop();
      return;
    }
    speechEngine.updateSettings({
      ttsProvider: 'gemini_ai',
      geminiVoice: voice.id,
      activeCustomProfileId: null,
    });
    speechEngine.speak(voice.sampleLine, {
      id: previewId,
      lang: currentLangObj.bcp47,
      preferredEngine: 'gemini_ai',
      geminiVoice: voice.id,
      stylePrompt:
        settings.useVoiceDesignStudio && settings.voiceStylePrompt.trim()
          ? settings.voiceStylePrompt
          : voice.stylePrompt,
      voiceDesignMode:
        settings.useVoiceDesignStudio && settings.voiceStylePrompt.trim().length >= 12,
    });
  };

  const handlePreviewHumanVoice = (voice: FreeHumanVoiceOption) => {
    soundFx.playClick();
    tourActiveRef.current = false;
    setIsTouringVoices(false);
    const previewId = `human_preview_${voice.id}`;
    if (isSpeaking && speakingId === previewId) {
      speechEngine.stop();
      return;
    }
    speechEngine.updateSettings({
      ttsProvider: 'free_human',
      humanVoice: voice.id,
      activeCustomProfileId: null,
    });
    speechEngine.speak(voice.sampleLine, {
      id: previewId,
      lang: currentLangObj.bcp47,
      preferredEngine: 'free_human',
      humanVoice: voice.id,
      voiceName: voice.id,
    });
  };

  const handleTestVoice = () => {
    soundFx.playClick();
    tourActiveRef.current = false;
    setIsTouringVoices(false);
    if (isSpeaking && speakingId === 'voice_preview') {
      speechEngine.stop();
      return;
    }
    const activeVoice = getGeminiVoiceById(settings.geminiVoice);
    const activeHuman = getFreeHumanVoiceById(settings.humanVoice);
    const defaultLine =
      settings.ttsProvider === 'free_human' ? activeHuman.sampleLine : activeVoice.sampleLine;
    speechEngine.speak(sampleText || defaultLine || currentLangObj.sampleSentence, {
      id: 'voice_preview',
      lang: currentLangObj.bcp47,
      preferredEngine: settings.ttsProvider,
      geminiVoice: settings.geminiVoice,
      humanVoice: settings.humanVoice,
      voiceName:
        settings.ttsProvider === 'free_human'
          ? settings.humanVoice
          : settings.googleCloudVoice || undefined,
      stylePrompt:
        settings.useVoiceDesignStudio && settings.voiceStylePrompt.trim()
          ? settings.voiceStylePrompt
          : activeVoice.stylePrompt,
      voiceDesignMode:
        settings.useVoiceDesignStudio && settings.voiceStylePrompt.trim().length >= 12,
    });
  };

  const handleTestNextVoice = () => {
    soundFx.playClick();
    tourActiveRef.current = false;
    setIsTouringVoices(false);

    if (settings.ttsProvider === 'free_human') {
      const idx = FREE_HUMAN_VOICES.findIndex((v) => v.id === settings.humanVoice);
      const nextHuman = FREE_HUMAN_VOICES[(idx + 1) % FREE_HUMAN_VOICES.length];
      speechEngine.updateSettings({
        ttsProvider: 'free_human',
        humanVoice: nextHuman.id,
        activeCustomProfileId: null,
      });
      speechEngine.speak(sampleText.trim() || nextHuman.sampleLine, {
        id: `human_preview_${nextHuman.id}`,
        lang: currentLangObj.bcp47,
        preferredEngine: 'free_human',
        humanVoice: nextHuman.id,
        voiceName: nextHuman.id,
      });
      return;
    }

    const currentIndex = GEMINI_AI_VOICES.findIndex((v) => v.id === settings.geminiVoice);
    const nextVoice = GEMINI_AI_VOICES[(currentIndex + 1) % GEMINI_AI_VOICES.length];
    speechEngine.updateSettings({
      ttsProvider: 'gemini_ai',
      geminiVoice: nextVoice.id,
      activeCustomProfileId: null,
    });
    speechEngine.speak(sampleText.trim() || nextVoice.sampleLine, {
      id: `gemini_preview_${nextVoice.id}`,
      lang: currentLangObj.bcp47,
      preferredEngine: 'gemini_ai',
      geminiVoice: nextVoice.id,
      stylePrompt:
        settings.useVoiceDesignStudio && settings.voiceStylePrompt.trim()
          ? settings.voiceStylePrompt
          : nextVoice.stylePrompt,
      voiceDesignMode:
        settings.useVoiceDesignStudio && settings.voiceStylePrompt.trim().length >= 12,
    });
  };

  const handleToggleVoiceTour = () => {
    soundFx.playClick();
    if (isTouringVoices) {
      tourActiveRef.current = false;
      setIsTouringVoices(false);
      speechEngine.stop();
      return;
    }
    tourActiveRef.current = true;
    setIsTouringVoices(true);

    if (settings.ttsProvider === 'free_human') {
      const playHumanAt = (idx: number) => {
        if (!tourActiveRef.current || idx >= FREE_HUMAN_VOICES.length) {
          tourActiveRef.current = false;
          setIsTouringVoices(false);
          return;
        }
        const voice = FREE_HUMAN_VOICES[idx];
        speechEngine.updateSettings({
          ttsProvider: 'free_human',
          humanVoice: voice.id,
          activeCustomProfileId: null,
        });
        const phrase = sampleText.trim()
          ? `${voice.name}: ${sampleText.trim()}`
          : `Hi, I am ${voice.name}, ${voice.styleTag}.`;
        speechEngine.speak(phrase, {
          id: `human_preview_${voice.id}`,
          lang: currentLangObj.bcp47,
          preferredEngine: 'free_human',
          humanVoice: voice.id,
          voiceName: voice.id,
          onEnd: () => {
            if (tourActiveRef.current) playHumanAt(idx + 1);
          },
          onError: () => {
            if (tourActiveRef.current) playHumanAt(idx + 1);
          },
        });
      };
      playHumanAt(0);
      return;
    }

    const playAt = (idx: number) => {
      if (!tourActiveRef.current || idx >= GEMINI_AI_VOICES.length) {
        tourActiveRef.current = false;
        setIsTouringVoices(false);
        return;
      }
      const voice = GEMINI_AI_VOICES[idx];
      speechEngine.updateSettings({
        ttsProvider: 'gemini_ai',
        geminiVoice: voice.id,
        activeCustomProfileId: null,
      });
      const phrase = sampleText.trim()
        ? `${voice.name}: ${sampleText.trim()}`
        : `Hi, I am ${voice.name}. ${voice.tagline}.`;
      speechEngine.speak(phrase, {
        id: `gemini_preview_${voice.id}`,
        lang: currentLangObj.bcp47,
        preferredEngine: 'gemini_ai',
        geminiVoice: voice.id,
        stylePrompt: voice.stylePrompt,
        onEnd: () => {
          if (tourActiveRef.current) playAt(idx + 1);
        },
        onError: () => {
          if (tourActiveRef.current) playAt(idx + 1);
        },
      });
    };
    playAt(0);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    soundFx.playCorrect();
    const saved = speechEngine.saveCustomProfile(newProfileName);
    if (saved) {
      setNewProfileName('');
      setProfileNotice(`Saved voice profile "${saved.name}"`);
      setTimeout(() => setProfileNotice(null), 2600);
    }
  };

  const handleReset = () => {
    soundFx.playClick();
    speechEngine.resetDefaults();
    setSampleText(getLanguageByCode('en-US').sampleSentence);
    setProfileNotice('Reset voice preferences to defaults');
    setTimeout(() => setProfileNotice(null), 2600);
  };

  const filteredLanguages = SUPPORTED_LANGUAGES.filter((l) => {
    const q = langSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      l.name.toLowerCase().includes(q) ||
      l.nativeName.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q) ||
      l.bcp47.toLowerCase().includes(q)
    );
  });

  const browserVoicesForLang = useMemo(() => {
    void voices;
    return speechEngine.getVoicesForLanguage(currentLangObj.bcp47);
  }, [voices, currentLangObj.bcp47]);

  const googleBrowserVoices = browserVoicesForLang.filter((v) =>
    v.name.toLowerCase().includes('google')
  );
  const otherBrowserVoices = browserVoicesForLang.filter(
    (v) => !v.name.toLowerCase().includes('google')
  );

  const isPlayingMainPreview = isSpeaking && speakingId === 'voice_preview';

  const engineCards: Array<{
    id: TtsProviderEngine;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'gemini_ai',
      title: 'Studio AI Personas',
      subtitle: `${GEMINI_AI_VOICES.length} human-backed study personas + Voice Design`,
      badge: 'Default',
      icon: <AudioWaveform className="w-4 h-4" />,
    },
    {
      id: 'free_human',
      title: 'Human Web Voices',
      subtitle: `${FREE_HUMAN_VOICES.length} natural human speakers (US, UK, AU, IN)`,
      badge: 'Human',
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: 'google_cloud',
      title: 'Cloud Neural2',
      subtitle: '50+ native regional accents & Journey speakers',
      badge: 'Regional',
      icon: <Cloud className="w-4 h-4" />,
    },
    {
      id: 'browser',
      title: 'Device Speech',
      subtitle: 'Offline instant browser voices',
      badge: 'Offline',
      icon: <Laptop className="w-4 h-4" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Saved Custom Voice Profiles */}
      <div className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookmarkPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Custom AI Voice Profiles
            </span>
          </div>
          {profileNotice && (
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              {profileNotice}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveProfile} className="flex flex-wrap sm:flex-nowrap gap-2">
          <input
            type="text"
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            placeholder="Name current setup (e.g., Physics Mentor, Late-Night Calm)..."
            maxLength={48}
            className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={!newProfileName.trim()}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Save Profile
          </button>
        </form>

        {settings.customVoiceProfiles.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {settings.customVoiceProfiles.map((prof) => {
              const active = settings.activeCustomProfileId === prof.id;
              return (
                <div
                  key={prof.id}
                  className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl border text-xs transition-all ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-bold'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      speechEngine.applyCustomProfile(prof.id);
                    }}
                    className="flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="font-bold">{prof.name}</span>
                    <span className="text-[10px] opacity-70 font-mono">
                      ({prof.ttsProvider === 'gemini_ai' ? prof.geminiVoice : prof.ttsProvider} · {prof.rate.toFixed(1)}x)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      speechEngine.deleteCustomProfile(prof.id);
                    }}
                    title={`Delete profile ${prof.name}`}
                    className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Customize a Gemini AI voice, style directive, speed, and language below, then save it here for instant switching.
          </p>
        )}
      </div>

      {/* 2. Engine Selector */}
      <div className="space-y-2">
        <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <AudioWaveform className="w-3.5 h-3.5 text-indigo-500" />
          <span>Speech Synthesis Engine</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {engineCards.map((eng) => {
            const active = settings.ttsProvider === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => handleUpdate({ ttsProvider: eng.id })}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                  active
                    ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/75 dark:bg-indigo-950/45 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {eng.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                    <span>{eng.title}</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                      {eng.badge}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                    {eng.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Engine-Specific Voice Selection + AI Voice Design Studio */}
      {settings.ttsProvider === 'gemini_ai' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Choose Gemini AI Voice Character
              </label>
              <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                {GEMINI_AI_VOICES.length} Expressive AI Voices
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {GEMINI_AI_VOICES.map((voice) => {
                const isSelected = settings.geminiVoice === voice.id;
                const isThisPlaying = isSpeaking && speakingId === `gemini_preview_${voice.id}`;
                return (
                  <div
                    key={voice.id}
                    className={`p-3 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/75 dark:bg-indigo-950/45 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-indigo-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleUpdate({ geminiVoice: voice.id })}
                      className="text-left space-y-1 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg bg-gradient-to-br ${voice.accentColor} text-white text-[11px] font-black flex items-center justify-center shrink-0`}
                          >
                            {voice.name[0]}
                          </span>
                          <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {voice.name}
                          </span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                          {voice.badge}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                          {voice.tagline}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          {voice.vocalProfile}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                        {voice.description}
                      </p>
                    </button>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => handlePreviewGeminiVoice(voice)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                          isThisPlaying
                            ? 'bg-rose-600 text-white'
                            : 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-900'
                        }`}
                      >
                        {isThisPlaying ? (
                          <>
                            <Square className="w-2.5 h-2.5 fill-current" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-2.5 h-2.5 fill-current" />
                            <span>Preview</span>
                          </>
                        )}
                      </button>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400">
                          <Check className="w-3 h-3" /> Active
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* AI Voice Design Studio */}
          <div className="p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50/60 via-white to-purple-50/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-purple-950/20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-indigo-600 text-white">
                  <Wand2 className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white">
                    AI Voice Design Studio (Custom Tone &amp; Persona)
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Direct the AI speaker’s delivery style, warmth, pacing, and classroom persona
                  </div>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={settings.useVoiceDesignStudio}
                onClick={() =>
                  handleUpdate({ useVoiceDesignStudio: !settings.useVoiceDesignStudio })
                }
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-colors cursor-pointer ${
                  settings.useVoiceDesignStudio
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {settings.useVoiceDesignStudio ? 'Style Prompt: ON' : 'Style Prompt: OFF'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AI_VOICE_STYLE_PRESETS.map((stylePreset) => {
                const isUsed = settings.voiceStylePrompt.trim() === stylePreset.prompt;
                return (
                  <button
                    key={stylePreset.id}
                    type="button"
                    onClick={() =>
                      handleUpdate({
                        useVoiceDesignStudio: true,
                        voiceStylePrompt: stylePreset.prompt,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                      isUsed
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                    }`}
                  >
                    {stylePreset.label}
                  </button>
                );
              })}
            </div>

            <textarea
              value={settings.voiceStylePrompt}
              onChange={(e) =>
                handleUpdate({
                  voiceStylePrompt: e.target.value,
                  useVoiceDesignStudio: e.target.value.trim().length > 0 ? true : settings.useVoiceDesignStudio,
                })
              }
              rows={2}
              maxLength={240}
              placeholder="Describe how your AI tutor should sound (e.g., Warm encouraging biology tutor with clear pauses before key terms)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>
        </div>
      )}

      {settings.ttsProvider === 'free_human' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Natural Human Voices (Web &amp; App Collection)
            </label>
            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
              {FREE_HUMAN_VOICES.length} Human Speakers
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {FREE_HUMAN_VOICES.map((voice) => {
              const isSelected = settings.humanVoice === voice.id;
              const isThisPlaying = isSpeaking && speakingId === `human_preview_${voice.id}`;
              return (
                <div
                  key={voice.id}
                  className={`p-3 rounded-2xl border transition-all flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/75 dark:bg-indigo-950/45 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-indigo-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleUpdate({ humanVoice: voice.id, ttsProvider: 'free_human' })}
                    className="text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg bg-gradient-to-br ${voice.accentColor} text-white text-[11px] font-black flex items-center justify-center shrink-0`}
                        >
                          {voice.name[0]}
                        </span>
                        <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {voice.name}
                        </span>
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                        {voice.accent}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        {voice.styleTag}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {voice.sourceCollection}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      {voice.description}
                    </p>
                  </button>

                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => handlePreviewHumanVoice(voice)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                        isThisPlaying
                          ? 'bg-rose-600 text-white'
                          : 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-900'
                      }`}
                    >
                      {isThisPlaying ? (
                        <>
                          <Square className="w-2.5 h-2.5 fill-current" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>Preview</span>
                        </>
                      )}
                    </button>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400">
                        <Check className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {settings.ttsProvider === 'google_cloud' && (
        <div className="space-y-2">
          <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Cloud Voice Persona ({currentLangObj.name})</span>
            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
              {currentLangObj.googleCloudVoices.length} Models
            </span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
            {currentLangObj.googleCloudVoices.map((voice) => {
              const isSelected =
                settings.googleCloudVoice === voice.id ||
                (!settings.googleCloudVoice && voice === currentLangObj.googleCloudVoices[0]);
              return (
                <button
                  key={voice.id}
                  type="button"
                  onClick={() => handleUpdate({ googleCloudVoice: voice.id, preset: 'custom' })}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between text-xs ${
                    isSelected
                      ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/60 font-bold'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div>
                    <div className="text-slate-900 dark:text-white font-bold">{voice.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {voice.gender} · {voice.type}
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {settings.ttsProvider === 'browser' && (
        <div className="space-y-2">
          <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Browser Voice ({currentLangObj.name})</span>
            <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
              {browserVoicesForLang.length} Found
            </span>
          </label>
          <select
            id="browser-voice-selection-dropdown"
            value={settings.voiceURI || ''}
            onChange={(e) => handleUpdate({ voiceURI: e.target.value || null, preset: 'custom' })}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="">Auto-select optimal voice for {currentLangObj.name}</option>
            {googleBrowserVoices.length > 0 && (
              <optgroup label="Google High-Fidelity Voices">
                {googleBrowserVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
            {otherBrowserVoices.length > 0 && (
              <optgroup label="Other Installed Voices">
                {otherBrowserVoices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
      )}

      {/* 4. Language Selector (50+ Languages) */}
      <div className="space-y-2">
        <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-indigo-500" />
            <span>Active Voice Language</span>
          </span>
          <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-bold">
            {SUPPORTED_LANGUAGES.length} Languages
          </span>
        </label>

        <div className="relative">
          <button
            type="button"
            onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
            className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 flex items-center justify-between text-left hover:border-indigo-400 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/70 flex items-center justify-center text-xs font-mono font-black uppercase text-indigo-700 dark:text-indigo-300 shrink-0">
                {currentLangObj.code.slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 truncate">
                  <span>{currentLangObj.name}</span>
                  <span className="text-xs text-slate-400 font-normal truncate">
                    ({currentLangObj.nativeName})
                  </span>
                </div>
                <div className="text-[11px] text-indigo-600 dark:text-indigo-400 font-mono truncate">
                  {currentLangObj.bcp47} · {currentLangObj.googleCloudVoices.length} Regional Voices
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                isLangDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isLangDropdownOpen && (
            <div className="mt-2 p-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl max-h-60 flex flex-col">
              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search from 50+ languages..."
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border-0 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div className="overflow-y-auto space-y-1 pr-1">
                {filteredLanguages.map((lang) => {
                  const isSelected = lang.bcp47 === currentLangObj.bcp47;
                  return (
                    <button
                      key={lang.bcp47}
                      type="button"
                      onClick={() => handleSelectLanguage(lang)}
                      className={`w-full p-2.5 rounded-xl flex items-center justify-between text-left transition-colors cursor-pointer text-xs ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-extrabold uppercase text-slate-600 dark:text-slate-300 shrink-0">
                          {lang.code.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="truncate">
                          <span className="font-bold">{lang.name}</span>
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            {lang.nativeName}
                          </span>
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 5. Tone & Pace Presets */}
      <div className="space-y-2">
        <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
          <span>Tone &amp; Pace Presets</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5">
          {VOICE_PRESETS.map((preset) => {
            const isSelected = settings.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  isSelected
                    ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <QuizMeIcon name={preset.icon} className="w-4 h-4 shrink-0" />
                <span className="text-[11px] font-black text-slate-900 dark:text-white truncate w-full">
                  {preset.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6. Speed, Pitch, Volume Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-slate-700 dark:text-slate-300">Speed</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md text-[11px]">
              {settings.rate.toFixed(2)}x
            </span>
          </div>
          <input
            id="voice-rate-slider"
            type="range"
            min="0.6"
            max="1.75"
            step="0.05"
            value={settings.rate}
            onChange={(e) => handleUpdate({ rate: parseFloat(e.target.value), preset: 'custom' })}
            className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-slate-700 dark:text-slate-300">Pitch</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md text-[11px]">
              {settings.pitch.toFixed(2)}
            </span>
          </div>
          <input
            id="voice-pitch-slider"
            type="range"
            min="0.6"
            max="1.5"
            step="0.05"
            value={settings.pitch}
            onChange={(e) => handleUpdate({ pitch: parseFloat(e.target.value), preset: 'custom' })}
            className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-slate-700 dark:text-slate-300">Volume</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md text-[11px]">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
          <input
            id="voice-volume-slider"
            type="range"
            min="0.1"
            max="1.0"
            step="0.05"
            value={settings.volume}
            onChange={(e) => handleUpdate({ volume: parseFloat(e.target.value) })}
            className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
          />
        </div>
      </div>

      {/* 7. Quiz Narration Behaviour Toggles */}
      <div className="pt-1 flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={settings.readOptions}
            onChange={(e) => handleUpdate({ readOptions: e.target.checked })}
            className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer accent-indigo-600"
          />
          <span className="font-bold">Read options (A, B, C, D)</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={settings.readCodeSnippet}
            onChange={(e) => handleUpdate({ readCodeSnippet: e.target.checked })}
            className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer accent-indigo-600"
          />
          <span className="font-bold">Announce code snippet presence</span>
        </label>

        {typeof autoReadQuestions === 'boolean' && onToggleAutoReadQuestions && (
          <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={autoReadQuestions}
              onChange={onToggleAutoReadQuestions}
              className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 cursor-pointer accent-indigo-600"
            />
            <span className="font-bold">Auto-read questions on load</span>
          </label>
        )}
      </div>

      {/* 8. Live Audition Bar */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50/75 to-purple-50/55 dark:from-indigo-950/35 dark:to-purple-950/20 border border-indigo-200/80 dark:border-indigo-900/60 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>
              Live Audition ({currentLangObj.code.slice(0, 2).toUpperCase()} · {currentLangObj.name})
            </span>
          </span>

          <div className="flex items-center gap-3">
            {synthMeta.engineUsed && (
              <span className="text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                Active: {synthMeta.voiceUsed || synthMeta.engineUsed}
              </span>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Defaults</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            placeholder="Type any sentence to test out the voices..."
            dir={currentLangObj.direction}
            className="min-w-[180px] flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={handleTestVoice}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              isPlayingMainPreview
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            {isPlayingMainPreview ? (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Test Voice</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleTestNextVoice}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Switch to the next AI voice and speak this phrase"
          >
            Next Voice →
          </button>
          <button
            type="button"
            onClick={handleToggleVoiceTour}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isTouringVoices
                ? 'border-rose-500 bg-rose-600 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
            }`}
            title="Audition all 10 AI voices one after another"
          >
            {isTouringVoices
              ? 'Stop Tour'
              : settings.ttsProvider === 'free_human'
              ? `Tour All ${FREE_HUMAN_VOICES.length}`
              : `Tour All ${GEMINI_AI_VOICES.length}`}
          </button>
        </div>
      </div>
    </div>
  );
};
