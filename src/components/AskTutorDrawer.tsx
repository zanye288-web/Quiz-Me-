import React, { useState, useEffect } from 'react';
import { X, Send, Bot, User, RefreshCw, Sparkles, BookOpen, GraduationCap, AlertTriangle, Volume2, VolumeX } from 'lucide-react';
import { Question, PersonaType } from '../types/quiz';
import type { AcademicProfile, TutorExplanationMode } from '../types/academicProfile';
import { TUTOR_EXPLANATION_MODES } from '../data/academicCatalog';
import { buildCompactLearningContextForAI } from '../utils/personalLearningIntelligence';
import { soundFx } from '../utils/audioEngine';
import { speechEngine } from '../utils/speech';
import { MascotAvatar } from './MascotAvatar';
import { consumeAiSseStream } from '../utils/aiStream';
import { apiFetch } from '../lib/apiClient';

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

  if (!isOpen) return null;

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
    } catch {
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
        const msg = err instanceof Error ? err.message : 'Unable to reach AI Tutor right now.';
        soundFx.playIncorrect();
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.sender === 'tutor') {
            next[next.length - 1] = {
              ...last,
              isError: true,
              text: `AI Tutor request failed: ${msg}. Please verify your connection and retry.`,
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
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-950/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200">
      <div className="w-full max-w-md sm:max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col justify-between border-l border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-300 transition-colors">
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
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    setExplanationMode(mode.id);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap border transition-all cursor-pointer flex items-center gap-1 ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                  title={mode.description}
                >
                  <span>{mode.icon}</span>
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

          {messages.map((msg, i) => (
            <div
              key={i}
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
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-slate-400 italic">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>AI Tutor is calibrating response...</span>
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
    </div>
  );
};
