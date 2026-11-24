import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Volume2,
  Play,
  Pause,
  RotateCcw,
  FastForward,
  Rewind,
  Sparkles,
  BookOpen,
  Headphones,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { soundFx } from '../../utils/audio';
import { apiFetch } from '../../lib/apiClient';

interface AudioRevisionPodcastPlayerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTopic?: string;
}

interface PodcastEpisode {
  id: string;
  title: string;
  subject: string;
  durationLabel: string;
  transcript: string;
  keyTakeaways: string[];
}

export const AudioRevisionPodcastPlayer: React.FC<AudioRevisionPodcastPlayerProps> = ({
  isOpen,
  onClose,
  initialTopic,
}) => {
  const [episodes, setEpisodes] = useState<PodcastEpisode[]>([]);
  const [selectedEpisode, setSelectedEpisode] = useState<PodcastEpisode | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [synthVoice, setSynthVoice] = useState<SpeechSynthesisVoice | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Custom Topic Generator
  const [customTopicInput, setCustomTopicInput] = useState(initialTopic || '');
  const [isGeneratingCustom, setIsGeneratingCustom] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const updateVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') || v.lang.startsWith('en')) ||
          voices[0];
        setSynthVoice(preferred || null);
      };
      updateVoices();
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }
  }, []);

  const handleStopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
  };

  const handleTogglePlay = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !selectedEpisode) return;

    if (isPlaying) {
      handleStopSpeech();
      return;
    }

    soundFx.playClick();
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(selectedEpisode.transcript);
    if (synthVoice) utterance.voice = synthVoice;
    utterance.rate = playbackSpeed;
    utterance.pitch = 1.0;

    utterance.onend = () => {
      setIsPlaying(false);
      soundFx.playComplete();
    };

    utterance.onerror = () => {
      setIsPlaying(false);
    };

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
    setIsPlaying(true);
  };

  const handleSpeedChange = (spd: number) => {
    soundFx.playClick();
    setPlaybackSpeed(spd);
    if (isPlaying) {
      handleStopSpeech();
      setTimeout(handleTogglePlay, 100);
    }
  };

  const handleGenerateCustomPodcast = async () => {
    if (!customTopicInput.trim()) return;
    setIsGeneratingCustom(true);
    setGenerationError(null);
    soundFx.playClick();

    try {
      const resp = await apiFetch('/api/ask-tutor', {
        method: 'POST',
        body: JSON.stringify({
          question: `Generate a high-yield, engaging, 2-minute examination audio podcast briefing for the topic: "${customTopicInput}". Include core formulas, step-by-step logic, and common examiner traps.`,
          persona: 'Teacher',
        }),
      });

      if (!resp.ok) {
        throw new Error('Could not reach the AI audio briefing service.');
      }

      const json = await resp.json();
      const text = (json.reply || json.explanation || '').trim();
      if (!text) {
        throw new Error('The AI service returned an empty briefing script. Please refine your topic and retry.');
      }

      const newEp: PodcastEpisode = {
        id: `custom-pod-${Date.now()}`,
        title: `${customTopicInput} (AI Audio Briefing)`,
        subject: 'Study Briefing',
        durationLabel: '2 mins · AI Synthesized',
        transcript: text,
        keyTakeaways: [
          `Focus topic: ${customTopicInput}`,
          'Generated directly from live AI tutor analysis',
        ],
      };

      setEpisodes((prev) => [newEp, ...prev]);
      setSelectedEpisode(newEp);
      handleStopSpeech();
    } catch (err: any) {
      setGenerationError(err?.message || 'Unable to generate audio briefing right now.');
    } finally {
      setIsGeneratingCustom(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                Audio Revision Podcasts &amp; Voice Study Engine
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Synthesize custom exam revision audio briefings from your own study topics.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              handleStopSpeech();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Custom Topic Generator */}
          <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              <span>Generate Audio Podcast on Any Custom Syllabus Topic:</span>
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                value={customTopicInput}
                onChange={(e) => setCustomTopicInput(e.target.value)}
                placeholder="e.g., Photosynthesis light reactions, Electromagnetism Lenz Law, Calculus derivatives..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={isGeneratingCustom || !customTopicInput.trim()}
                onClick={handleGenerateCustomPodcast}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                {isGeneratingCustom ? 'Synthesizing...' : 'Build Audio'}
              </button>
            </div>
            {generationError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                {generationError}
              </div>
            )}
          </div>

          {/* Generated Episodes Switcher */}
          {episodes.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              {episodes.map((ep) => {
                const isSelected = selectedEpisode?.id === ep.id;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      handleStopSpeech();
                      setSelectedEpisode(ep);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {ep.title.slice(0, 36)}
                  </button>
                );
              })}
            </div>
          )}

          {!selectedEpisode ? (
            <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2">
              <Headphones className="w-8 h-8 text-indigo-500 mx-auto" />
              <div className="text-sm font-bold text-slate-900 dark:text-white">No Audio Briefing Generated Yet</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Type a topic or exam area above and click &ldquo;Build Audio&rdquo; to generate a live spoken revision briefing.
              </p>
            </div>
          ) : (
            <>
              {/* Active Episode Audio Card */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-4 shadow-lg border border-slate-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                      {selectedEpisode.subject} · {selectedEpisode.durationLabel}
                    </span>
                    <h4 className="text-base sm:text-lg font-bold text-white mt-0.5">
                      {selectedEpisode.title}
                    </h4>
                  </div>

                  {/* Speed Buttons */}
                  <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl text-xs">
                    {[0.75, 1.0, 1.25, 1.5, 2.0].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => handleSpeedChange(spd)}
                        className={`px-2 py-0.5 rounded-lg font-semibold cursor-pointer ${
                          playbackSpeed === spd ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Play Button & Controls */}
                <div className="flex items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="w-14 h-14 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center transition-colors cursor-pointer shadow-sm shrink-0"
                  >
                    {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 fill-white ml-0.5" />}
                  </button>

                  <div className="flex-1">
                    <div className="text-xs text-slate-400">
                      {isPlaying ? 'Playing Audio Podcast with Synthesized Natural Voice...' : 'Click to start voice revision'}
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 mt-2 overflow-hidden">
                      <div className={`h-full bg-indigo-500 rounded-full transition-all duration-300 ${isPlaying ? 'w-full' : 'w-0'}`} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Key Takeaways */}
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  High-Yield Revision Takeaways
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {selectedEpisode.keyTakeaways.map((t, i) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span className="text-slate-700 dark:text-slate-300 font-medium">{t}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Transcript Box */}
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Audio Script &amp; Verbatim Transcript
                </span>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-serif max-h-48 overflow-y-auto whitespace-pre-wrap select-text">
                  {selectedEpisode.transcript}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
