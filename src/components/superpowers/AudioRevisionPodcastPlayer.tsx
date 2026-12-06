import React, { useState, useEffect } from 'react';
import {
  X,
  Play,
  Pause,
  Sparkles,
  Headphones,
  CheckCircle2,
  AudioWaveform,
  RefreshCw,
} from 'lucide-react';
import { soundFx } from '../../utils/audio';
import { speechEngine, SpeechSettings } from '../../utils/speech';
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

function extractKeyTakeaways(topic: string, text: string): string[] {
  const lines = text
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 24 && l.length <= 160);

  if (lines.length >= 2) {
    return lines.slice(0, 4);
  }

  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28 && s.length <= 155);

  if (sentences.length >= 2) {
    return sentences.slice(0, 4);
  }

  return [
    `Core framework and definitions for ${topic}`,
    'High-yield examiner traps and common misconceptions to avoid',
  ];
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
  const [playbackProgressPct, setPlaybackProgressPct] = useState<number>(0);
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>(() =>
    speechEngine.getSettings()
  );

  // Custom Topic Generator
  const [customTopicInput, setCustomTopicInput] = useState(initialTopic || '');
  const [isGeneratingCustom, setIsGeneratingCustom] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setCustomTopicInput(initialTopic);
    }
  }, [initialTopic]);

  useEffect(() => {
    const unsubState = speechEngine.subscribeState((speaking, id) => {
      const playingThis = speaking && Boolean(id?.startsWith('podcast_ep_'));
      setIsPlaying(playingThis);
      if (!playingThis) {
        setPlaybackProgressPct((prev) => (prev >= 95 ? 100 : prev));
      }
    });
    const unsubSettings = speechEngine.subscribeSettings((s) => {
      setSpeechSettings(s);
    });
    return () => {
      unsubState();
      unsubSettings();
      speechEngine.stop();
    };
  }, []);

  // Estimated real-time progress bar scaled by word count & playback speed
  useEffect(() => {
    if (!isPlaying || !selectedEpisode) return;
    const words = Math.max(20, selectedEpisode.transcript.split(/\s+/).length);
    const estDurationSec = Math.max(8, (words / (2.5 * playbackSpeed)));
    const tickMs = 250;
    const stepPct = (100 / estDurationSec) * (tickMs / 1000);

    const interval = window.setInterval(() => {
      setPlaybackProgressPct((prev) => Math.min(98, Number((prev + stepPct).toFixed(1))));
    }, tickMs);

    return () => window.clearInterval(interval);
  }, [isPlaying, selectedEpisode, playbackSpeed]);

  const handleStopSpeech = () => {
    speechEngine.stop();
    setIsPlaying(false);
    setPlaybackProgressPct(0);
  };

  const handleTogglePlay = (overrideSpeed?: number) => {
    if (!selectedEpisode) return;

    if (isPlaying && overrideSpeed === undefined) {
      handleStopSpeech();
      return;
    }

    soundFx.playClick();
    setPlaybackProgressPct(2);
    const rateToUse = overrideSpeed ?? playbackSpeed;
    speechEngine.speak(selectedEpisode.transcript, {
      id: `podcast_ep_${selectedEpisode.id}`,
      rate: rateToUse,
      onEnd: () => {
        setPlaybackProgressPct(100);
        soundFx.playComplete();
      },
    });
  };

  const handleSpeedChange = (spd: number) => {
    soundFx.playClick();
    setPlaybackSpeed(spd);
    if (isPlaying) {
      handleStopSpeech();
      setTimeout(() => handleTogglePlay(spd), 80);
    }
  };

  const handleLoadOfflineStudyScript = () => {
    const topic = customTopicInput.trim() || 'Core Exam Revision';
    soundFx.playClick();
    setGenerationError(null);
    const offlineScript = `Welcome to your Offline Study Script for ${topic}. Step 1: Anchor the primary definition and governing principle of ${topic} in your own words before solving numerical or essay problems. Step 2: Watch out for common examiner traps—check SI units, boundary conditions, and command verbs like Compare versus Evaluate. Step 3: Recall two real-world or syllabus examples illustrating ${topic} under timed exam conditions.`;
    const offlineEp: PodcastEpisode = {
      id: `offline-pod-${Date.now()}`,
      title: `${topic} (Offline Study Script)`,
      subject: 'Offline Study Script',
      durationLabel: 'Offline · ~45s Script',
      transcript: offlineScript,
      keyTakeaways: [
        `Anchor primary definitions and laws for ${topic}`,
        'Check SI units, edge conditions, and exam command verbs',
        'Practice two concrete examples without notes',
      ],
    };
    setEpisodes((prev) => [offlineEp, ...prev]);
    setSelectedEpisode(offlineEp);
    handleStopSpeech();
  };

  const handleGenerateCustomPodcast = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const topic = customTopicInput.trim();
    if (!topic || isGeneratingCustom) return;
    setIsGeneratingCustom(true);
    setGenerationError(null);
    soundFx.playClick();

    try {
      const resp = await apiFetch('/api/ask-tutor', {
        method: 'POST',
        body: JSON.stringify({
          userQuery: `Generate a high-yield, engaging, 2-minute examination audio podcast briefing for the topic: "${topic}". Include core formulas, step-by-step logic, and 3 concise bullet takeaways at the end.`,
          persona: 'Teacher',
        }),
      });

      if (!resp.ok) {
        const errJson = await resp.json().catch(() => ({}));
        throw new Error(errJson?.error || 'Could not reach the AI audio briefing service.');
      }

      const json = await resp.json();
      const text = (json.reply || json.explanation || '').trim();
      if (!text) {
        throw new Error('The AI service returned an empty briefing script. Please refine your topic and retry.');
      }

      const words = text.split(/\s+/).length;
      const mins = Math.max(1, Math.round(words / 150));

      const newEp: PodcastEpisode = {
        id: `custom-pod-${Date.now()}`,
        title: `${topic} (AI Audio Briefing)`,
        subject: 'Study Briefing',
        durationLabel: `~${mins} min · AI Synthesized`,
        transcript: text,
        keyTakeaways: extractKeyTakeaways(topic, text),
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
          <form
            onSubmit={handleGenerateCustomPodcast}
            className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800"
          >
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
                type="submit"
                disabled={isGeneratingCustom || !customTopicInput.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                {isGeneratingCustom ? 'Synthesizing...' : 'Build Audio'}
              </button>
            </div>
            {generationError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>{generationError}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleGenerateCustomPodcast()}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry AI
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadOfflineStudyScript}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold text-[11px] cursor-pointer"
                  >
                    Offline Study Script
                  </button>
                </div>
              </div>
            )}
          </form>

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
            <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-3">
              <Headphones className="w-8 h-8 text-indigo-500 mx-auto" />
              <div className="text-sm font-bold text-slate-900 dark:text-white">No Audio Briefing Generated Yet</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Type a topic or exam area above and press Enter or &ldquo;Build Audio&rdquo; to generate a live spoken revision briefing.
              </p>
              <button
                type="button"
                onClick={handleLoadOfflineStudyScript}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Load Offline Study Script
              </button>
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
                    onClick={() => handleTogglePlay()}
                    className="w-14 h-14 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center transition-colors cursor-pointer shadow-sm shrink-0"
                  >
                    {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 fill-white ml-0.5" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <span>
                        {isPlaying
                          ? `Playing Audio Podcast (${Math.round(playbackProgressPct)}%)...`
                          : playbackProgressPct >= 100
                          ? 'Completed Playback'
                          : 'Click to start voice revision'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 font-semibold text-[11px]">
                        <AudioWaveform className="w-3 h-3" />
                        <span>
                          {speechSettings.ttsProvider === 'gemini_ai'
                            ? `Gemini ${speechSettings.geminiVoice}`
                            : speechSettings.ttsProvider === 'free_human'
                            ? `Human · ${speechSettings.humanVoice}`
                            : speechSettings.ttsProvider === 'google_cloud'
                            ? 'Cloud Neural2'
                            : 'Device Voice'}
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 mt-2 overflow-hidden">
                      <div
                        className="h-full bg-indigo-500 rounded-full transition-all duration-200"
                        style={{ width: `${playbackProgressPct}%` }}
                      />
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
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed qol-prose max-h-48 overflow-y-auto whitespace-pre-wrap select-text">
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
