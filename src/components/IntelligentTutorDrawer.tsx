import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Sparkles,
  BookOpen,
  Search,
  MapPin,
  Mic,
  Volume2,
  VolumeX,
  Compass,
  CheckCircle2,
  Code,
  GraduationCap,
  HelpCircle,
  ExternalLink,
  Zap,
  Globe,
  SlidersHorizontal,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Question, PersonaType } from '../types/quiz';
import type { AcademicProfile, TutorExplanationMode } from '../types/academicProfile';
import { TUTOR_EXPLANATION_MODES } from '../data/academicCatalog';
import { buildCompactLearningContextForAI, getSavedAcademicProfile } from '../utils/personalLearningIntelligence';
import { TutorChatMessage } from '../types/learningSystem';
import { audioEngine, soundFx } from '../utils/audioEngine';
import { speechEngine } from '../utils/speech';
import { MascotAvatar } from './MascotAvatar';
import { consumeAiSseStream } from '../utils/aiStream';
import { apiFetch } from '../lib/apiClient';
import { QuizMeIcon } from './icons/QuizMeIcons';
import { formatFriendlyErrorMessage } from '../utils/friendlyErrors';
import {
  MotionAccordion,
  MotionDrawerShell,
  TypingWaveIndicator,
  VoiceWaveformPulse,
} from './animations/MotionPrimitives';
import { getSpringTransition, useMotionConfig } from '../utils/motionPresets';

interface GroundingSource {
  title: string;
  url: string;
}

interface EnrichedTutorMessage extends TutorChatMessage {
  groundingSources?: GroundingSource[];
  webQueries?: string[];
  urlsAnalyzed?: string[];
  modelUsed?: string;
  latencyMs?: number;
}

interface IntelligentTutorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  persona: PersonaType;
  academicProfile?: AcademicProfile | null;
  subject?: string;
  currentQuizTitle?: string;
  question?: Question | null;
  initialQuery?: string;
  learnerContext?: {
    accuracy?: number;
    weakTopics?: string[];
    strongTopics?: string[];
    recentMistakes?: string[];
    activeGoals?: string[];
    currentLevel?: number;
  };
  onGenerateNotes?: (topic: string, subject?: string) => void;
  onStartPracticeQuiz?: (topic: string) => void;
}

type RolePreset = 'socratic' | 'step_by_step' | 'code_math' | 'exam_cram' | 'eli5';

export const IntelligentTutorDrawer: React.FC<IntelligentTutorDrawerProps> = ({
  isOpen,
  onClose,
  persona,
  academicProfile: propAcademicProfile,
  subject,
  currentQuizTitle,
  question,
  initialQuery,
  learnerContext,
  onGenerateNotes,
  onStartPracticeQuiz,
}) => {
  const effectiveProfile = propAcademicProfile || getSavedAcademicProfile();
  const [messages, setMessages] = useState<EnrichedTutorMessage[]>([
    {
      id: 'welcome_1',
      sender: 'tutor',
      text: `Hello! I'm Quizzie, your adaptive AI Tutor calibrated for ${effectiveProfile?.subLevelLabel || 'your academic level'}. Switch any Explanation Mode below or ask about a concept—I'll check prerequisites, adapt vocabulary to your level, and verify your understanding.`,
      timestamp: new Date().toISOString(),
      suggestedActions: [
        { label: 'Explain Step-by-Step', action: 'explain_concept' },
        { label: 'Create Study Notes', action: 'generate_notes' },
      ],
    },
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [rolePreset, setRolePreset] = useState<RolePreset>('socratic');
  const [explanationMode, setExplanationMode] = useState<TutorExplanationMode>('step_by_step');
  const [enableSearch, setEnableSearch] = useState(false);
  const [enableMaps, setEnableMaps] = useState(false);
  const [researchDepth, setResearchDepth] = useState<'off' | 'rapid' | 'deep'>('off');
  const [modelTier, setModelTier] = useState<'flash' | 'lite'>('flash');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const motionCfg = useMotionConfig();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // Auto-scroll on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Initial query trigger if drawer opens with prompt
  useEffect(() => {
    if (isOpen && initialQuery && initialQuery.trim()) {
      handleSendMessage(initialQuery);
    }
  }, [isOpen, initialQuery]);

  const handleSendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    soundFx.playEvent('tutor.thinking');
    setInputQuery('');

    const userMsg: EnrichedTutorMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const newHistory = [...messages, userMsg];
    const tutorMsgId = `tutor_${Date.now()}`;
    const hasUrlInText = /https?:\/\/[^\s]+/i.test(trimmed);

    setMessages([
      ...newHistory,
      {
        id: tutorMsgId,
        sender: 'tutor',
        text: '',
        timestamp: new Date().toISOString(),
        suggestedActions: [
          { label: 'Create Study Notes', action: 'generate_notes' },
          { label: 'Next Question', action: 'start_quiz' },
        ],
      },
    ]);
    setIsLoading(true);

    try {
      const endpoint =
        researchDepth !== 'off' ? '/api/gemini/research/stream' : '/api/gemini/chatbot/stream';
      const personalCtx = buildCompactLearningContextForAI();
      const payload =
        researchDepth !== 'off'
          ? {
              query: trimmed,
              context: currentQuizTitle,
              depth: researchDepth,
            }
          : {
              message: trimmed,
              history: newHistory.slice(-8).map((m) => ({
                role: m.sender === 'user' ? 'user' : 'model',
                text: m.text,
              })),
              rolePreset,
              explanationMode,
              academicProfile: effectiveProfile || undefined,
              subject: subject || question?.subject || question?.topic || 'General',
              personalLearningContext: personalCtx,
              enableSearch: enableSearch || hasUrlInText,
              enableMaps: hasUrlInText ? false : enableMaps,
              enableUrlContext: hasUrlInText,
              modelTier,
              currentQuizTitle,
            };

      const streamed = await consumeAiSseStream(endpoint, payload, {
        onDelta: (accumulatedText, _delta, modelUsed) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tutorMsgId
                ? { ...m, text: accumulatedText, modelUsed: modelUsed || m.modelUsed }
                : m
            )
          );
        },
        onComplete: (meta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tutorMsgId
                ? {
                    ...m,
                    text: meta.text || m.text,
                    groundingSources: meta.grounding?.sources,
                    webQueries: meta.grounding?.webSearchQueries,
                    urlsAnalyzed: meta.grounding?.urlsAnalyzed,
                    modelUsed: meta.modelUsed || m.modelUsed,
                    latencyMs: meta.latencyMs,
                  }
                : m
            )
          );
        },
      });

      if (!streamed.text) {
        throw new Error('Empty stream response');
      }
      soundFx.playEvent('tutor.response_ready');
    } catch (streamErr: unknown) {
      const status = (streamErr as { status?: number })?.status;
      if (status && [400, 401, 403, 429].includes(status)) {
        soundFx.playIncorrect();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tutorMsgId
              ? {
                  ...m,
                  text: formatFriendlyErrorMessage(streamErr, 'AI Tutor'),
                }
              : m
          )
        );
        return;
      }

      try {
        const personalCtx = buildCompactLearningContextForAI();
        const response = await apiFetch('/api/gemini/chatbot', {
          method: 'POST',
          body: JSON.stringify({
            message: trimmed,
            history: newHistory.slice(-8).map((m) => ({
              role: m.sender === 'user' ? 'user' : 'model',
              text: m.text,
            })),
            rolePreset,
            explanationMode,
            academicProfile: effectiveProfile || undefined,
            subject: subject || question?.subject || question?.topic || 'General',
            personalLearningContext: personalCtx,
            enableSearch: enableSearch || hasUrlInText,
            enableMaps: hasUrlInText ? false : enableMaps,
            enableUrlContext: hasUrlInText,
            modelTier,
            currentQuizTitle,
          }),
        });

        const data = await response.json();
        if (!response.ok || !data.success || !data.reply) {
          throw new Error(data.error || 'Gemini response error');
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === tutorMsgId
              ? {
                  ...m,
                  text: data.reply,
                  groundingSources: data.grounding?.sources,
                  webQueries: data.grounding?.webSearchQueries,
                  urlsAnalyzed: data.grounding?.urlsAnalyzed,
                  modelUsed: data.modelUsed,
                  latencyMs: data.latencyMs,
                }
              : m
          )
        );
        soundFx.playEvent('tutor.response_ready');
      } catch (err: unknown) {
        soundFx.playIncorrect();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tutorMsgId
              ? {
                  ...m,
                  text: formatFriendlyErrorMessage(err, 'AI Tutor'),
                }
              : m
          )
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Microphone Audio Recording
  const handleToggleVoiceRecord = async () => {
    setMicError(null);
    if (isRecording && mediaRecorderRef.current) {
      soundFx.playEvent('tutor.mic_stop');
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const audioChunks: BlobPart[] = [];
      mediaRecorderRef.current = recorder;

      soundFx.playEvent('tutor.mic_start');

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(audioChunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();

        reader.onloadend = async () => {
          const base64Data = reader.result as string;
          setIsTranscribing(true);

          try {
            soundFx.playPop();
            const res = await apiFetch('/api/gemini/transcribe', {
              method: 'POST',
              body: JSON.stringify({
                audioBase64: base64Data,
                mimeType: recorder.mimeType || 'audio/webm',
                prompt: 'Transcribe the spoken academic question accurately.',
              }),
            });
            const data = await res.json();
            if (data.success && data.transcript) {
              setInputQuery(data.transcript);
              soundFx.playEvent('tutor.response_ready');
            }
          } catch {
            soundFx.playIncorrect();
          } finally {
            setIsTranscribing(false);
          }
        };

        reader.readAsDataURL(blob);
      };

      recorder.start();
      setIsRecording(true);
      soundFx.playPop();
    } catch {
      setMicError('Microphone access is required to transcribe spoken questions.');
    }
  };

  useEffect(() => {
    const unsub = speechEngine.subscribeState((speaking, currentId) => {
      if (speaking && currentId?.startsWith('tutor_msg_')) {
        setSpeakingMsgId(currentId.slice('tutor_msg_'.length));
      } else {
        setSpeakingMsgId(null);
      }
    });
    return () => {
      unsub();
      speechEngine.stop();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      speechEngine.stop();
    }
  }, [isOpen]);

  // Text-To-Speech Read Aloud via unified voice engine
  const handleToggleSpeech = (msgId: string, text: string) => {
    speechEngine.speak(text, {
      id: `tutor_msg_${msgId}`,
      onStart: () => setSpeakingMsgId(msgId),
      onEnd: () => setSpeakingMsgId(null),
      onError: () => setSpeakingMsgId(null),
    });
  };

  const handleActionClick = (action: string, label: string) => {
    soundFx.playClick();
    if (action === 'generate_notes' && onGenerateNotes) {
      onGenerateNotes(currentQuizTitle || 'Study Subject');
    } else if (action === 'start_quiz' && onStartPracticeQuiz) {
      onStartPracticeQuiz(currentQuizTitle || 'Practice');
    } else {
      handleSendMessage(`Can you explain: ${label}?`);
    }
  };

  return (
    <MotionDrawerShell
      side="right"
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Intelligent Academic Tutor"
      backdropClassName="bg-slate-950/65 backdrop-blur-xs"
      panelClassName="w-full max-w-md sm:max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between border-l border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="flex flex-col justify-between h-full">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-indigo-50/80 via-sky-50/40 to-white dark:from-slate-900 dark:via-indigo-950/30 dark:to-slate-900">
          <div className="flex items-center gap-3">
            <MascotAvatar
              mood={persona === 'Teacher' ? 'teacher' : 'thinking'}
              size="sm"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-500" />
                  <span>Academic Tutor</span>
                </h3>
                {effectiveProfile?.isConfigured && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {effectiveProfile.subLevelLabel}
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {currentQuizTitle ? `Mastering "${currentQuizTitle}"` : 'Adaptive 6-Mode Tutor & Research'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setShowSettings(!showSettings);
              }}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                showSettings
                  ? 'bg-indigo-100 dark:bg-indigo-900 text-indigo-600 dark:text-indigo-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Tutor Mode & Grounding Settings"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {onGenerateNotes && (
              <button
                type="button"
                onClick={() => onGenerateNotes(currentQuizTitle || 'Core Subject')}
                className="p-2 rounded-xl text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                title="Create Notes on this Topic"
              >
                <BookOpen className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.playEvent('ui.drawer_close');
                onClose();
              }}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 6 Explanation Modes Selector (keeps Academic Level fixed) */}
        <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
          {TUTOR_EXPLANATION_MODES.map((m) => {
            const active = explanationMode === m.id;
            const iconKey = m.id === 'step_by_step' ? 'sliders' : m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setExplanationMode(m.id);
                }}
                className={`relative px-2.5 py-1 rounded-xl text-[11px] font-bold border whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 z-0 ${
                  active
                    ? 'text-white border-indigo-700'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}
                title={m.description}
              >
                {active && (
                  <motion.span
                    layoutId="intel-tutor-mode-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-indigo-600 shadow-2xs -z-10"
                  />
                )}
                <QuizMeIcon name={iconKey} className="w-3.5 h-3.5 shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Collapsible Intelligence & Grounding Controls Panel */}
        <MotionAccordion isOpen={showSettings} className="border-b border-slate-200 dark:border-slate-800">
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/70 space-y-3">
            {/* Pedagogical Role Preset */}
            <div>
              <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Teaching Persona &amp; System Instruction
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {[
                  { id: 'socratic' as const, label: 'Socratic Guide', icon: HelpCircle },
                  { id: 'step_by_step' as const, label: 'Step-by-Step', icon: CheckCircle2 },
                  { id: 'code_math' as const, label: 'Code & Math', icon: Code },
                  { id: 'exam_cram' as const, label: 'High-Yield Exam', icon: GraduationCap },
                  { id: 'eli5' as const, label: 'ELI5 Simple', icon: Sparkles },
                ].map((preset) => {
                  const Icon = preset.icon;
                  const isPicked = rolePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setRolePreset(preset.id);
                      }}
                      className={`p-2 rounded-xl border text-left flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
                        isPicked
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Data Grounding, Research Depth & Model Toggles */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-700/80">
              {/* Research Mode Switcher */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const next = researchDepth === 'off' ? 'rapid' : researchDepth === 'rapid' ? 'deep' : 'off';
                  setResearchDepth(next);
                  if (next !== 'off') {
                    setEnableMaps(false);
                    setEnableSearch(true);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  researchDepth !== 'off'
                    ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 shadow-2xs'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Research: {researchDepth === 'off' ? 'OFF' : researchDepth === 'rapid' ? 'Rapid' : 'Deep'}</span>
              </button>

              {/* Google Search Grounding Toggle */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const next = !enableSearch;
                  setEnableSearch(next);
                  if (next) setEnableMaps(false);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  enableSearch
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Web Search: {enableSearch ? 'ON' : 'OFF'}</span>
              </button>

              {/* Google Maps Grounding Toggle */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  const next = !enableMaps;
                  setEnableMaps(next);
                  if (next) {
                    setEnableSearch(false);
                    setResearchDepth('off');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  enableMaps
                    ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 shadow-2xs'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Maps: {enableMaps ? 'ON' : 'OFF'}</span>
              </button>

              {/* Response Speed Mode */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setModelTier(modelTier === 'flash' ? 'lite' : 'flash');
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 cursor-pointer hover:border-indigo-400"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Depth: {modelTier === 'flash' ? 'Balanced' : 'Fast'}</span>
              </button>
            </div>
          </div>
        </MotionAccordion>

        {/* Question Context Banner */}
        {question && (
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs space-y-1">
            <span className="font-extrabold uppercase tracking-wider text-[10px] text-indigo-500 dark:text-indigo-400">
              Active Question Context:
            </span>
            <p className="font-bold text-slate-800 dark:text-slate-200 line-clamp-2 leading-relaxed">
              {question.question}
            </p>
          </div>
        )}

        {/* Quick Question Prompts */}
        <div className="p-2.5 bg-slate-100/60 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto text-xs">
          <button
            type="button"
            onClick={() => handleSendMessage('Can you guide me Socratically to solve this? Give me the first clue.')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 whitespace-nowrap font-semibold transition-colors cursor-pointer"
          >
            Give me a Socratic hint
          </button>
          <button
            type="button"
            onClick={() => handleSendMessage('Explain the causal mechanism in step-by-step sequential order.')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 whitespace-nowrap font-semibold transition-colors cursor-pointer"
          >
            Step-by-step mechanism
          </button>
          <button
            type="button"
            onClick={() => handleSendMessage('Provide a vivid real-world analogy to make this unforgettable.')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 whitespace-nowrap font-semibold transition-colors cursor-pointer"
          >
            Vivid analogy
          </button>
          <button
            type="button"
            onClick={() => handleSendMessage('Search the web for recent experimental studies and papers on this topic.')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 whitespace-nowrap font-semibold transition-colors cursor-pointer"
          >
            Verified web sources
          </button>
        </div>

        {/* Chat History */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4">
          <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={motionCfg.canAnimate ? { opacity: 0, y: 10, scale: 0.98 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={getSpringTransition(motionCfg.animationStyle, 0, motionCfg.intensity)}
              className={`flex items-start gap-2.5 ${
                msg.sender === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.sender === 'tutor' && (
                <div className="shrink-0 -mt-1">
                  <MascotAvatar
                    mood={persona === 'Teacher' ? 'teacher' : 'happy'}
                    size="sm"
                  />
                </div>
              )}

              <div className="max-w-[85%] space-y-2">
                <div
                  className={`p-3.5 sm:p-4 rounded-2xl text-xs sm:text-[13px] leading-relaxed whitespace-pre-line relative ${
                    msg.sender === 'user'
                      ? 'bg-indigo-600 text-white rounded-br-xs font-medium shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-xs border border-slate-200/60 dark:border-slate-700'
                  }`}
                >
                  {msg.text || (msg.sender === 'tutor' && isLoading ? 'Thinking...' : '')}

                  {msg.sender === 'tutor' && (typeof msg.latencyMs === 'number' || (msg.urlsAnalyzed && msg.urlsAnalyzed.length > 0)) && (
                    <div className="mt-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center gap-2 text-[10px] font-semibold text-slate-400 pr-6 tabular-nums">
                      {typeof msg.latencyMs === 'number' && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {(msg.latencyMs / 1000).toFixed(2)}s
                        </span>
                      )}
                      {msg.urlsAnalyzed && msg.urlsAnalyzed.length > 0 && (
                        <span className="text-indigo-500">
                          {msg.urlsAnalyzed.length} URL{msg.urlsAnalyzed.length > 1 ? 's' : ''} read
                        </span>
                      )}
                    </div>
                  )}

                  {/* Read Aloud Icon Button */}
                  {msg.sender === 'tutor' && (
                    <button
                      type="button"
                      onClick={() => handleToggleSpeech(msg.id, msg.text)}
                      className="absolute bottom-2 right-2 p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      title={speakingMsgId === msg.id ? 'Stop reading' : 'Read aloud with speech synthesis'}
                    >
                      {speakingMsgId === msg.id ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Grounding Citations Chips */}
                {msg.groundingSources && msg.groundingSources.length > 0 && (
                  <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      <Globe className="w-3 h-3" />
                      <span>Grounded Web Sources:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.groundingSources.map((src, i) => (
                        <a
                          key={i}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-400 transition-colors truncate max-w-[200px]"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Suggested Action Pills */}
                {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    {msg.suggestedActions.map((act, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleActionClick(act.action, act.label)}
                        className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900 transition-colors cursor-pointer"
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
          </AnimatePresence>

          {isLoading && (
            <div className="pt-1">
              <TypingWaveIndicator label="Preparing explanation..." />
            </div>
          )}

          {isTranscribing && (
            <div className="flex items-center gap-2 text-xs text-amber-500 pt-1">
              <VoiceWaveformPulse active />
              <span>Transcribing your spoken voice query...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Form with Audio Microphone */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          {micError && (
            <div className="text-xs text-rose-600 dark:text-rose-400 font-medium">
              {micError}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage(inputQuery);
            }}
            className="flex items-center gap-2"
          >
            {/* Audio Microphone Input Button */}
            <button
              type="button"
              onClick={handleToggleVoiceRecord}
              disabled={isTranscribing}
              className={`p-3 rounded-2xl border transition-colors cursor-pointer shrink-0 flex items-center justify-center ${
                isRecording
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
              }`}
              title={isRecording ? 'Stop recording & transcribe' : 'Record question with microphone'}
            >
              {isRecording ? <VoiceWaveformPulse active /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder={isRecording ? 'Listening to your voice...' : 'Ask Quizzie anything (Socratic, Code, Web Grounding)...'}
              className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />

            <button
              type="submit"
              disabled={!inputQuery.trim() || isLoading}
              className="p-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </MotionDrawerShell>
  );
};
