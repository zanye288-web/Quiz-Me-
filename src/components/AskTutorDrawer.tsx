import React, { useState, useEffect } from 'react';
import { X, Send, Bot, User, Sparkles, BookOpen, GraduationCap, AlertTriangle, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Question, PersonaType } from '../types/quiz';
import type { AcademicProfile, TutorExplanationMode } from '../types/academicProfile';
import { TUTOR_EXPLANATION_MODES } from '../data/academicCatalog';
import { buildCompactLearningContextForAI } from '../utils/personalLearningIntelligence';
import { soundFx } from '../utils/audioEngine';
import { speechEngine } from '../utils/speech';
import { MascotAvatar } from './MascotAvatar';
import { consumeAiSseStream } from '../utils/aiStream';
import { apiFetch } from '../lib/apiClient';
import { formatFriendlyErrorMessage } from '../utils/friendlyErrors';
import { QuizMeIcon } from './icons/QuizMeIcons';
import { MotionDrawerShell, TypingWaveIndicator } from './animations/MotionPrimitives';
import { getSpringTransition, useMotionConfig } from '../utils/motionPresets';

interface AskTutorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  question: Question | null;
  persona: PersonaType;
  academicProfile?: AcademicProfile | null;
  subject?: string;
  onGenerateNotes?: (topic: string) => void;
}

interface ChatMessage {
  sender: 'user' | 'tutor';
  text: string;
  isError?: boolean;
}

export const AskTutorDrawer: React.FC<AskTutorDrawerProps> = ({
  isOpen,
  onClose,
  question,
  persona,
  academicProfile,
  subject,
  onGenerateNotes,
}) => {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [explanationMode, setExplanationMode] = useState<TutorExplanationMode>('step_by_step');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = speechEngine.subscribeState((speaking, currentId) => {
      if (speaking && currentId?.startsWith('ask_tutor_')) {
        setSpeakingMsgId(currentId);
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

  const handleToggleSpeakMsg = (reqId: string, text: string) => {
    if (!text.trim()) return;
    soundFx.playClick();
    speechEngine.speak(text, {
      id: reqId,
      onStart: () => setSpeakingMsgId(reqId),
      onEnd: () => setSpeakingMsgId(null),
      onError: () => setSpeakingMsgId(null),
    });
  };

  const motionCfg = useMotionConfig();

  const activePrompt = question?.question || 'General Study & Assessment Help';
  const activeExplanation = question?.explanation || '';
  const activeCorrectAnswer = question?.correct_answer || '';
  const activeSubject = subject || question?.subject || question?.topic || 'General';

  const handleSendPrompt = async (
    promptText: string,
    overrideMode?: TutorExplanationMode
  ) => {
    if (!promptText.trim() || isLoading) return;
    const activeMode = overrideMode || explanationMode;
    setQuery('');
    soundFx.playClick();

    setMessages((prev) => [
      ...prev,
      { sender: 'user', text: promptText },
      { sender: 'tutor', text: '' },
    ]);
    setIsLoading(true);

    const payload = {
      question: activePrompt,
      userQuery: promptText,
      persona,
      correctAnswer: activeCorrectAnswer,
      explanation: activeExplanation,
      explanationMode: activeMode,
      academicProfile: academicProfile || undefined,
      subject: activeSubject,
      history: messages.slice(-6).map((m) => ({
        sender: m.sender,
        text: m.text,
      })),
      personalLearningContext: buildCompactLearningContextForAI(),
    };

    try {
      const streamed = await consumeAiSseStream('/api/ask-tutor/stream', payload, {
        onDelta: (accumulatedText) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.sender === 'tutor') {
              next[next.length - 1] = { ...last, text: accumulatedText };
            }
            return next;
          });
        },
      });

      if (!streamed.text) {
        throw new Error('AI Tutor returned an empty response.');
      }
      soundFx.playEvent('tutor.response_ready');
    } catch (streamErr: unknown) {
      const status = (streamErr as { status?: number })?.status;
      if (status && [400, 401, 403, 429].includes(status)) {
        soundFx.playIncorrect();
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.sender === 'tutor') {
            next[next.length - 1] = {
              ...last,
              isError: true,
              text: formatFriendlyErrorMessage(streamErr, 'AI Tutor'),
            };
          }
          return next;
        });
        return;
      }

      try {
        const response = await apiFetch('/api/ask-tutor', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        const data = await response.json();
        if (!response.ok || !data.success || !data.reply) {
          throw new Error(data.error || 'Failed to query AI tutor');
        }

        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.sender === 'tutor') {
            next[next.length - 1] = { ...last, text: data.reply };
          }
          return next;
        });
        soundFx.playEvent('tutor.response_ready');
      } catch (err: unknown) {
        soundFx.playIncorrect();
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.sender === 'tutor') {
            next[next.length - 1] = {
              ...last,
              isError: true,
              text: formatFriendlyErrorMessage(err, 'AI Tutor'),
            };
          }
          return next;
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <MotionDrawerShell
      side="right"
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="AI Academic Tutor"
      backdropClassName="bg-slate-950/60 backdrop-blur-xs"
      panelClassName="w-full max-w-md sm:max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between border-l border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="flex flex-col justify-between h-full">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/90 dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <MascotAvatar
              mood={persona === 'Teacher' ? 'teacher' : 'thinking'}
              size="sm"
            />
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>AI Academic Tutor</span>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  · {persona}
                </span>
                {academicProfile?.isConfigured && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <GraduationCap className="w-3 h-3 text-indigo-500" />
                    <span>{academicProfile.subLevelLabel}</span>
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Calibrated to {academicProfile?.subLevelLabel || 'your level'} · {activeSubject}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onClose();
            }}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 6 Explanation Modes Bar (keeps Academic Level Fixed!) */}
        <div className="px-3.5 py-2.5 bg-indigo-50/70 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Explanation Mode (Level Fixed: {academicProfile?.subLevelLabel || 'Standard'})</span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {TUTOR_EXPLANATION_MODES.map((mode) => {
              const isSelected = explanationMode === mode.id;
              const iconKey = mode.id === 'step_by_step' ? 'sliders' : mode.icon;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    setExplanationMode(mode.id);
                  }}
                  className={`relative px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer flex items-center gap-1.5 z-0 ${
                    isSelected
                      ? 'text-white border-indigo-700'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                  title={mode.description}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="ask-tutor-mode-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-indigo-600 shadow-2xs -z-10"
                    />
                  )}
                  <QuizMeIcon name={iconKey} className="w-3.5 h-3.5 shrink-0" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Question Context */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs space-y-1">
          <span className="font-extrabold uppercase tracking-wider text-[10px] text-slate-400">
            {question ? 'Current Question:' : 'Study Session:'}
          </span>
          <p className="font-bold text-slate-800 dark:text-slate-200 line-clamp-2 leading-relaxed">
            {activePrompt}
          </p>
        </div>

        {/* Quick Query Suggestions */}
        <div className="p-3 bg-slate-100/60 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto text-xs">
          <button
            type="button"
            onClick={() => handleSendPrompt('Break down the learning goal, check prerequisite ideas, and explain this concept clearly.')}
            className="min-h-9 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 hover:bg-amber-300 whitespace-nowrap font-semibold transition-colors cursor-pointer flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3" />
            <span>Explain Concept</span>
          </button>
          <button
            type="button"
            onClick={() => handleSendPrompt('Why is this answer correct, and why are the alternatives wrong?')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 whitespace-nowrap font-bold transition-colors cursor-pointer"
          >
            Why is it right?
          </button>
          <button
            type="button"
            onClick={() => handleSendPrompt('Give me a vivid real-world example appropriate for my level.', 'real_world')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 whitespace-nowrap font-bold transition-colors cursor-pointer"
          >
            Real-world example
          </button>
          <button
            type="button"
            onClick={() => handleSendPrompt('Check if I have any prerequisite gap here and quiz me with one follow-up check.')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 whitespace-nowrap font-bold transition-colors cursor-pointer"
          >
            Check prerequisites
          </button>
          {onGenerateNotes && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onGenerateNotes(question?.domain || activePrompt || 'Core Concept');
              }}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 whitespace-nowrap font-bold transition-colors cursor-pointer flex items-center gap-1"
            >
              <BookOpen className="w-3 h-3" />
              <span>Study Notes</span>
            </button>
          )}
        </div>

        {/* Chat History */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3">
          {/* Welcome intro */}
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-xs shrink-0 border border-indigo-200 dark:border-indigo-800">
              <Bot className="w-4 h-4" />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs leading-relaxed max-w-[85%] space-y-1">
              <p className="font-bold text-slate-900 dark:text-white">
                Hi! I&apos;m tuned for {academicProfile?.subLevelLabel || 'your level'}.
              </p>
              <p>
                Switch any Explanation Mode above (Simple, Detailed, Step-by-Step, Real-World, Exam-Focused, or Advanced Academic) and ask away.
              </p>
            </div>
          </div>

          <AnimatePresence initial={false}>
          {messages.map((msg, i) => (
            <motion.div
              key={i}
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
              <div
                className={`p-3.5 rounded-2xl text-xs leading-relaxed max-w-[85%] whitespace-pre-line ${
                  msg.sender === 'user'
                    ? 'bg-indigo-600 text-white rounded-br-xs font-medium'
                    : msg.isError
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 rounded-bl-xs border border-rose-200 dark:border-rose-800 flex items-start gap-2'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-xs border border-slate-200/60 dark:border-slate-700'
                }`}
              >
                {msg.isError && <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />}
                <span>{msg.text || (msg.sender === 'tutor' && isLoading ? 'Thinking...' : '')}</span>
                {msg.sender === 'tutor' && !msg.isError && msg.text.trim().length > 0 && (
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleToggleSpeakMsg(`ask_tutor_${i}`, msg.text)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                        speakingMsgId === `ask_tutor_${i}`
                          ? 'bg-indigo-600 text-white border-indigo-700'
                          : 'bg-white/80 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                      title={speakingMsgId === `ask_tutor_${i}` ? 'Stop reading' : 'Read aloud'}
                    >
                      {speakingMsgId === `ask_tutor_${i}` ? (
                        <>
                          <VolumeX className="w-3 h-3" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3 h-3 text-indigo-500" />
                          <span>Read</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
              {msg.sender === 'user' && (
                <div className="w-7 h-7 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-xs shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </motion.div>
          ))}
          </AnimatePresence>

          {isLoading && (
            <div className="pt-1">
              <TypingWaveIndicator label="AI Tutor is calibrating response..." />
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendPrompt(query);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask a question..."
              className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={!query.trim() || isLoading}
              className="p-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 transition-all shrink-0 cursor-pointer shadow-xs"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </MotionDrawerShell>
  );
};
