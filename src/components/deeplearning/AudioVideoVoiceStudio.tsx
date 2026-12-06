import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FileAudio,
  Film,
  ListMusic,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  Search,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AudioLessonItem,
  AudioLessonSegment,
  DeepLearningWorkspaceState,
} from '../../types/deepLearning';
import {
  PRONUNCIATION_PROMPTS,
  SAMPLE_VIDEO_CHAPTERS,
  SAMPLE_VIDEO_TRANSCRIPT,
  evaluatePronunciationAttempt,
  formatTimestampMmSs,
  getActiveChapterAtTime,
  searchTranscriptCues,
} from '../../services/deepLearningEngines';
import {
  saveDeepLearningState,
  saveDictatedOrResearchNoteToWorkspace,
} from '../../services/deepLearningPersistence';
import { loadStudyWorkspaceState } from '../../services/studyWorkspaceEngine';
import { speechEngine, type SpeechPlaybackSnapshot } from '../../utils/speech';
import { apiFetch } from '../../lib/apiClient';
import { soundFx } from '../../utils/audio';
import { useAccessibility } from '../../context/AccessibilityContext';
import {
  STT_PUNCTUATION_HINTS,
  diagnoseSpeechRecognitionError,
  processSpokenPunctuation,
} from '../../services/sttHelper';

type MediaVoiceSubtab = 'pronunciation' | 'tts_reader' | 'stt_notes' | 'audio_studio' | 'video_transcript';

interface AudioVideoVoiceStudioProps {
  deepState: DeepLearningWorkspaceState;
  onUpdateState: (next: DeepLearningWorkspaceState) => void;
}

export const AudioVideoVoiceStudio: React.FC<AudioVideoVoiceStudioProps> = ({
  deepState,
  onUpdateState,
}) => {
  const [subtab, setSubtab] = useState<MediaVoiceSubtab>('pronunciation');
  const { preferences, updatePreferences, localeMeta } = useAccessibility();

  // Shared speech playback subscription
  const [playbackSnap, setPlaybackSnap] = useState<SpeechPlaybackSnapshot>(() =>
    speechEngine.getPlaybackSnapshot()
  );
  useEffect(() => {
    return speechEngine.subscribePlayback(setPlaybackSnap);
  }, []);

  // ---------------- 1. Pronunciation Practice ----------------
  const [selectedPromptId, setSelectedPromptId] = useState<string>(PRONUNCIATION_PROMPTS[0].id);
  const [spokenAttempt, setSpokenAttempt] = useState<string>('');
  const [isListeningPron, setIsListeningPron] = useState<boolean>(false);
  const pronRecRef = useRef<any>(null);

  const activePronPrompt = useMemo(
    () => PRONUNCIATION_PROMPTS.find((p) => p.id === selectedPromptId) || PRONUNCIATION_PROMPTS[0],
    [selectedPromptId]
  );

  const pronEvaluation = useMemo(() => {
    if (!spokenAttempt.trim()) return null;
    return evaluatePronunciationAttempt(activePronPrompt.phrase, spokenAttempt);
  }, [activePronPrompt.phrase, spokenAttempt]);

  const startPronunciationMic = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpokenAttempt(activePronPrompt.phrase);
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = activePronPrompt.bcp47;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((r: any) => r[0]?.transcript || '')
          .join(' ')
          .trim();
        setSpokenAttempt(transcript);
      };
      rec.onend = () => setIsListeningPron(false);
      rec.onerror = () => setIsListeningPron(false);
      pronRecRef.current = rec;
      setIsListeningPron(true);
      rec.start();
    } catch {
      setIsListeningPron(false);
    }
  };

  const stopPronunciationMic = () => {
    try {
      pronRecRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListeningPron(false);
  };

  const handleSavePronunciationScore = () => {
    if (!pronEvaluation) return;
    soundFx.playClick();
    onUpdateState(
      saveDeepLearningState({
        ...deepState,
        pronunciationHistory: [
          {
            id: `ph_${Date.now()}`,
            promptId: activePronPrompt.id,
            phrase: activePronPrompt.phrase,
            scorePct: pronEvaluation.accuracyScorePct,
            recordedAt: new Date().toISOString(),
          },
          ...deepState.pronunciationHistory,
        ].slice(0, 40),
      })
    );
  };

  // ---------------- 2. Text-to-Speech Reader ----------------
  const [readerText, setReaderText] = useState<string>(
    'ATP synthase couples the proton electrochemical gradient across the inner mitochondrial membrane to phosphorylate ADP into ATP. Notice how F₀ rotates mechanically as H⁺ ions flow down the gradient, driving conformational changes in the catalytic F₁ headpiece.'
  );
  const [readerTitle, setReaderTitle] = useState<string>('Mitochondrial Oxidative Phosphorylation');
  const [mathSpeechEnabled, setMathSpeechEnabled] = useState<boolean>(true);
  const workspaceMaterials = useMemo(() => loadStudyWorkspaceState().materials.slice(0, 8), []);

  // ---------------- 3. Speech-to-Text Notes ----------------
  const [sttTitle, setSttTitle] = useState<string>('Dictated Study Summary');
  const [sttSubject, setSttSubject] = useState<string>('General Study');
  const [sttText, setSttText] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [isDictating, setIsDictating] = useState<boolean>(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState<boolean>(false);
  const [sttSaveBanner, setSttSaveBanner] = useState<string | null>(null);
  const sttRecRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const toggleLiveDictation = () => {
    if (isDictating) {
      try {
        sttRecRef.current?.stop();
      } catch {}
      setIsDictating(false);
      setInterimTranscript('');
      return;
    }
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSttSaveBanner(diagnoseSpeechRecognitionError('unsupported'));
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = localeMeta.bcp47;
      rec.continuous = preferences.sttContinuous;
      rec.interimResults = preferences.sttShowInterim;
      rec.onresult = (event: any) => {
        let finalTranscript = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalTranscript += piece + ' ';
          } else {
            interim += piece + ' ';
          }
        }
        setInterimTranscript(preferences.sttShowInterim ? interim.trim() : '');
        if (finalTranscript.trim()) {
          const processed = processSpokenPunctuation(
            finalTranscript,
            preferences.sttAutoPunctuate
          );
          if (processed) {
            setSttText((prev) => {
              if (!prev.trim()) return processed;
              if (processed.startsWith('\n')) return `${prev.trimEnd()}${processed}`;
              return `${prev.trimEnd()} ${processed}`;
            });
          }
        }
      };
      rec.onend = () => {
        setIsDictating(false);
        setInterimTranscript('');
      };
      rec.onerror = (err: any) => {
        setIsDictating(false);
        setInterimTranscript('');
        setSttSaveBanner(diagnoseSpeechRecognitionError(err?.error));
      };
      sttRecRef.current = rec;
      setIsDictating(true);
      setSttSaveBanner(null);
      rec.start();
    } catch {
      setIsDictating(false);
      setSttSaveBanner(diagnoseSpeechRecognitionError('unsupported'));
    }
  };

  const startOrStopAudioTranscribe = async () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setSttSaveBanner('Microphone recording API is unavailable in this environment.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setIsTranscribingAudio(true);
        try {
          const reader = new FileReader();
          const b64 = await new Promise<string>((resolve, reject) => {
            reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
            reader.onerror = () => reject(new Error('Failed to read audio'));
            reader.readAsDataURL(blob);
          });
          const res = await apiFetch('/api/gemini/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: b64, mimeType: blob.type || 'audio/webm' }),
          });
          if (res.ok) {
            const json = await res.json();
            if (json.text) {
              setSttText((prev) => (prev ? `${prev}\n\n${json.text}` : json.text));
              setSttSaveBanner('Audio clip transcribed into note draft.');
            }
          } else {
            setSttSaveBanner('Server transcription unavailable right now — live dictation or manual editing stays active.');
          }
        } catch {
          setSttSaveBanner('Could not reach transcription endpoint — live dictation remains available.');
        } finally {
          setIsTranscribingAudio(false);
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setSttSaveBanner('Recording audio clip... click Stop Clip when done.');
    } catch {
      setSttSaveBanner('Microphone permission was declined.');
    }
  };

  const handleSaveSttToWorkspace = () => {
    if (!sttText.trim()) return;
    soundFx.playClick();
    const formattedMd = `# ${sttTitle.trim() || 'Voice Study Note'}\n\n${sttText
      .split(/\n+/)
      .map((line) => (line.trim().startsWith('-') || line.trim().startsWith('#') ? line : `- ${line.trim()}`))
      .join('\n')}`;
    const saved = saveDictatedOrResearchNoteToWorkspace({
      title: sttTitle,
      subject: sttSubject,
      markdownBody: formattedMd,
      tags: ['speech-to-text', 'study-notes'],
    });
    onUpdateState(
      saveDeepLearningState({
        ...deepState,
        dictatedNotesCount: deepState.dictatedNotesCount + 1,
      })
    );
    setSttSaveBanner(`Saved "${saved.title}" directly to your Study Workspace.`);
  };

  // ---------------- 4. Audio Lesson Studio ----------------
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    deepState.audioLessons[0]?.id || ''
  );
  const [newSegSpeaker, setNewSegSpeaker] = useState<AudioLessonSegment['speaker']>('Host');
  const [newSegTitle, setNewSegTitle] = useState<string>('');
  const [newSegText, setNewSegText] = useState<string>('');

  const activeLesson: AudioLessonItem | undefined = useMemo(
    () => deepState.audioLessons.find((l) => l.id === selectedLessonId) || deepState.audioLessons[0],
    [deepState.audioLessons, selectedLessonId]
  );

  const handleAddLessonSegment = () => {
    if (!activeLesson || !newSegTitle.trim() || !newSegText.trim()) return;
    soundFx.playClick();
    const seg: AudioLessonSegment = {
      id: `seg_${Date.now()}`,
      speaker: newSegSpeaker,
      title: newSegTitle.trim(),
      text: newSegText.trim(),
      durationSec: Math.max(8, Math.round(newSegText.trim().split(/\s+/).length / 2.2)),
    };
    const updatedLessons = deepState.audioLessons.map((l) =>
      l.id === activeLesson.id ? { ...l, segments: [...l.segments, seg] } : l
    );
    onUpdateState(saveDeepLearningState({ ...deepState, audioLessons: updatedLessons }));
    setNewSegTitle('');
    setNewSegText('');
  };

  // ---------------- 5. Video Chapter Markers & Transcript Search ----------------
  const VIDEO_DURATION_SEC = 32;
  const [videoTimeSec, setVideoTimeSec] = useState<number>(0);
  const [videoPlaying, setVideoPlaying] = useState<boolean>(false);
  const [videoRate, setVideoRate] = useState<number>(1);
  const [transcriptQuery, setTranscriptQuery] = useState<string>('');
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const lectureCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    return () => {
      if (customVideoUrl) URL.revokeObjectURL(customVideoUrl);
    };
  }, [customVideoUrl]);

  useEffect(() => {
    if (!videoPlaying || customVideoUrl) return;
    const timer = window.setInterval(() => {
      setVideoTimeSec((prev) => {
        const next = prev + 0.25 * videoRate;
        if (next >= VIDEO_DURATION_SEC) {
          setVideoPlaying(false);
          return VIDEO_DURATION_SEC;
        }
        return Number(next.toFixed(2));
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [videoPlaying, videoRate, customVideoUrl]);

  // Paint animated/deterministic procedural educational lecture frame on canvas when playing built-in video
  useEffect(() => {
    if (customVideoUrl) return;
    const canvas = lectureCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Coordinate grid
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < w; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 20);
      ctx.lineTo(gx, h - 35);
      ctx.stroke();
    }

    // Plot animated titration progress synchronized with videoTimeSec
    const volMl = Math.min(50, (videoTimeSec / VIDEO_DURATION_SEC) * 50);
    ctx.strokeStyle = '#14b8a6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const px = 45 + (i / 50) * (w - 90);
      const pH =
        i < 24.5
          ? 1 + (i / 25) * 2.4
          : Math.abs(i - 25) < 0.8
            ? 7
            : 11 + ((i - 25) / 25) * 1.8;
      const py = h - 40 - (pH / 14) * (h - 80);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Active playhead marker on titration curve
    const curPH =
      volMl < 24.5
        ? 1 + (volMl / 25) * 2.4
        : Math.abs(volMl - 25) < 0.8
          ? 7
          : 11 + ((volMl - 25) / 25) * 1.8;
    const dotX = 45 + (volMl / 50) * (w - 90);
    const dotY = h - 40 - (curPH / 14) * (h - 80);
    ctx.fillStyle = curPH >= 8.2 ? '#ec4899' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(
      `Titration Lecture · NaOH: ${volMl.toFixed(1)} mL · pH: ${curPH.toFixed(2)}`,
      45,
      28
    );
  }, [videoTimeSec, customVideoUrl]);

  const seekVideoTo = (sec: number) => {
    const maxDur = customVideoUrl && videoElRef.current?.duration ? videoElRef.current.duration : VIDEO_DURATION_SEC;
    const clamped = Math.max(0, Math.min(maxDur, sec));
    setVideoTimeSec(clamped);
    if (customVideoUrl && videoElRef.current) {
      videoElRef.current.currentTime = clamped;
    }
  };

  const activeChapter = useMemo(
    () => getActiveChapterAtTime(SAMPLE_VIDEO_CHAPTERS, videoTimeSec),
    [videoTimeSec]
  );

  const transcriptMatches = useMemo(
    () => searchTranscriptCues(SAMPLE_VIDEO_TRANSCRIPT, transcriptQuery),
    [transcriptQuery]
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'pronunciation' as const, label: 'Pronunciation Practice', icon: Mic },
          { id: 'tts_reader' as const, label: 'Text-to-Speech Reader', icon: Volume2 },
          { id: 'stt_notes' as const, label: 'Speech-to-Text Notes', icon: FileAudio },
          { id: 'audio_studio' as const, label: 'Audio Lesson Studio', icon: ListMusic },
          { id: 'video_transcript' as const, label: 'Video Chapters & Transcript Search', icon: Film },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubtab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                subtab === item.id
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. PRONUNCIATION PRACTICE */}
      {subtab === 'pronunciation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Target Academic &amp; Language Drills
            </h3>
            <div className="space-y-2">
              {PRONUNCIATION_PROMPTS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedPromptId(p.id);
                    setSpokenAttempt('');
                  }}
                  className={`w-full text-left p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                    selectedPromptId === p.id
                      ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="font-semibold text-teal-600 dark:text-teal-400">{p.language}</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">{p.phrase}</div>
                  <div className="font-mono text-[11px] text-slate-500 mt-1">{p.ipa}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-teal-600 dark:text-teal-400 font-semibold">
                  {activePronPrompt.focusPhoneme}
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {activePronPrompt.phrase}
                </h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  speechEngine.speak(activePronPrompt.phrase, {
                    id: `pron_${activePronPrompt.id}`,
                    title: 'Pronunciation Model',
                    lang: activePronPrompt.bcp47,
                    showGlobalBar: false,
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Hear Model Audio</span>
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <div className="font-mono text-slate-700 dark:text-slate-200">{activePronPrompt.ipa}</div>
              <div className="text-slate-600 dark:text-slate-300">
                <strong>Syllables:</strong> {activePronPrompt.syllables.join(' · ')}
              </div>
              <div className="text-slate-600 dark:text-slate-300">{activePronPrompt.meaningOrTip}</div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={isListeningPron ? stopPronunciationMic : startPronunciationMic}
                className={`px-4 py-2.5 rounded-xl font-bold text-white cursor-pointer flex items-center gap-1.5 ${
                  isListeningPron ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-600 hover:bg-teal-700'
                }`}
              >
                {isListeningPron ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{isListeningPron ? 'Stop Capture' : 'Speak Into Microphone'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSpokenAttempt(activePronPrompt.phrase)}
                className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Insert Sample Attempt
              </button>
            </div>

            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Captured / Test Spoken Transcript
              </span>
              <input
                type="text"
                value={spokenAttempt}
                onChange={(e) => setSpokenAttempt(e.target.value)}
                placeholder="Speak via microphone or type spoken words to score..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </label>

            {pronEvaluation && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    Articulation Accuracy Score
                  </span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-teal-600">
                    {pronEvaluation.accuracyScorePct}%
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{pronEvaluation.feedback}</p>
                {pronEvaluation.missedWords.length > 0 && (
                  <p className="text-amber-700 dark:text-amber-300">
                    Needs focus: {pronEvaluation.missedWords.join(', ')}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleSavePronunciationScore}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                >
                  Save Practice Attempt
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. TEXT-TO-SPEECH READER */}
      {subtab === 'tts_reader' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-600" />
                <span>Accessible Study Reader (Math &amp; Acronym Aware)</span>
              </h3>
              <select
                value=""
                onChange={(e) => {
                  const found = workspaceMaterials.find((m) => m.id === e.target.value);
                  if (found) {
                    setReaderTitle(found.title);
                    setReaderText(found.contentMarkdown.slice(0, 6000));
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Import from Study Workspace...</option>
                {workspaceMaterials.map((m) => (
                  <option key={m.id} value={m.id}>{m.title}</option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={readerTitle}
              onChange={(e) => setReaderTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              aria-label="Reader document title"
            />

            <textarea
              rows={7}
              value={readerText}
              onChange={(e) => setReaderText(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 leading-relaxed"
              aria-label="Study text to read aloud"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  speechEngine.updateSettings({ autoMathSpeech: mathSpeechEnabled }, { silent: true });
                  speechEngine.speak(readerText, {
                    id: 'phase5_tts_reader',
                    title: readerTitle,
                    profile: 'study_notes',
                    showGlobalBar: false,
                  });
                }}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Read Aloud</span>
              </button>

              <button
                type="button"
                onClick={() => speechEngine.togglePauseResume()}
                disabled={playbackSnap.status === 'idle'}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-40"
              >
                {playbackSnap.status === 'paused' ? 'Resume' : 'Pause'}
              </button>

              <button
                type="button"
                onClick={() => speechEngine.stop()}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer flex items-center gap-1"
              >
                <Square className="w-3 h-3" />
                <span>Stop</span>
              </button>

              {[0.8, 1.0, 1.25, 1.5].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    speechEngine.setSpeed(spd);
                    updatePreferences({ ttsRate: spd });
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border font-mono tabular-nums cursor-pointer ${
                    Math.abs(playbackSnap.rate - spd) < 0.05
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {spd}x
                </button>
              ))}

              <label className="flex items-center gap-1.5 font-medium ml-auto cursor-pointer">
                <input
                  type="checkbox"
                  checked={mathSpeechEnabled}
                  onChange={(e) => setMathSpeechEnabled(e.target.checked)}
                  className="accent-teal-600"
                />
                <span>Verbalize Math/Symbols</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Synchronized Narration Segments
              </h3>
              <span className="font-mono tabular-nums text-slate-500">
                {playbackSnap.status} · {playbackSnap.progressPct}% · {localeMeta.bcp47}
              </span>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {playbackSnap.segments.length === 0 ? (
                <p className="text-slate-500">
                  Press Read Aloud to view synchronized sentence cues and click any segment to jump.
                </p>
              ) : (
                playbackSnap.segments.map((seg, idx) => {
                  const isActiveSeg = idx === playbackSnap.currentSegmentIndex;
                  return (
                    <button
                      key={seg.index}
                      type="button"
                      aria-current={isActiveSeg ? 'true' : undefined}
                      onClick={() => speechEngine.seekToSegment(idx)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                        isActiveSeg && preferences.ttsHighlightSentence
                          ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30 font-semibold'
                          : isActiveSeg
                          ? 'border-slate-400 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isActiveSeg && (
                        <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-teal-600 text-white">
                          Speaking
                        </span>
                      )}
                      {seg.displayText}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. SPEECH-TO-TEXT NOTES */}
      {subtab === 'stt_notes' && (
        <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Voice Dictation &amp; Study Workspace Note Capture
              </h3>
              <p className="text-slate-500 dark:text-slate-400">
                Dictate live ({localeMeta.nativeName} · {localeMeta.bcp47}) with spoken punctuation commands or record an audio clip, then save directly to Study Workspace.
              </p>
            </div>
            <span className="font-mono tabular-nums text-slate-500">
              Notes Saved: {deepState.dictatedNotesCount}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              aria-label="Dictated note title"
              value={sttTitle}
              onChange={(e) => setSttTitle(e.target.value)}
              placeholder="Note title..."
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
            />
            <input
              type="text"
              aria-label="Dictated note subject"
              value={sttSubject}
              onChange={(e) => setSttSubject(e.target.value)}
              placeholder="Subject (e.g. Organic Chemistry)"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLiveDictation}
              className={`px-4 py-2 rounded-xl font-bold text-white cursor-pointer flex items-center gap-1.5 ${
                isDictating ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isDictating ? 'Stop Live Dictation' : 'Start Live Dictation'}</span>
            </button>

            <button
              type="button"
              onClick={() => void startOrStopAudioTranscribe()}
              disabled={isTranscribingAudio}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-50"
            >
              {isTranscribingAudio
                ? 'Transcribing Clip...'
                : mediaRecorderRef.current?.state === 'recording'
                  ? 'Stop & Transcribe Clip'
                  : 'Record Audio Clip'}
            </button>

            <button
              type="button"
              onClick={() => setSttText((prev) => processSpokenPunctuation(prev, true))}
              disabled={!sttText.trim()}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-40"
              title="Convert spoken words like comma, period, bullet point, new paragraph into punctuation"
            >
              Format Punctuation
            </button>

            <button
              type="button"
              onClick={handleSaveSttToWorkspace}
              disabled={!sttText.trim()}
              className="ml-auto px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-40"
            >
              Save to Study Workspace
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70">
            <label className="flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.sttAutoPunctuate}
                onChange={(e) => updatePreferences({ sttAutoPunctuate: e.target.checked })}
                className="accent-teal-600"
              />
              <span>Auto-Punctuate Spoken Commands</span>
            </label>
            <label className="flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.sttContinuous}
                onChange={(e) => updatePreferences({ sttContinuous: e.target.checked })}
                className="accent-teal-600"
              />
              <span>Continuous Capture</span>
            </label>
            <label className="flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.sttShowInterim}
                onChange={(e) => updatePreferences({ sttShowInterim: e.target.checked })}
                className="accent-teal-600"
              />
              <span>Live Interim Preview</span>
            </label>
            <span className="text-[11px] text-slate-500 ml-auto">
              Say: {STT_PUNCTUATION_HINTS.slice(0, 5).map((h) => `"${h.spoken}"`).join(' · ')}
            </span>
          </div>

          {interimTranscript && (
            <div
              aria-live="polite"
              className="p-2.5 rounded-xl border border-dashed border-teal-400 bg-teal-50/50 dark:bg-teal-950/30 text-slate-700 dark:text-slate-200 italic"
            >
              Listening: {interimTranscript}
            </div>
          )}

          {sttSaveBanner && (
            <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 font-medium">
              {sttSaveBanner}
            </div>
          )}

          <textarea
            rows={7}
            aria-label="Dictated study notes"
            value={sttText}
            onChange={(e) => setSttText(e.target.value)}
            placeholder="Your dictated or transcribed study notes appear here... Say 'period', 'comma', 'question mark', 'bullet point', or 'new paragraph'."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 leading-relaxed"
          />
        </div>
      )}

      {/* 4. AUDIO LESSON STUDIO */}
      {subtab === 'audio_studio' && activeLesson && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-4 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Audio Lessons Library
            </h3>
            {deepState.audioLessons.map((lesson) => (
              <button
                key={lesson.id}
                type="button"
                onClick={() => setSelectedLessonId(lesson.id)}
                className={`w-full text-left p-3 rounded-xl border cursor-pointer ${
                  lesson.id === activeLesson.id
                    ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="font-semibold text-teal-600 dark:text-teal-400">{lesson.subject}</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5">{lesson.title}</div>
                <div className="text-slate-500 mt-1">
                  {lesson.segments.length} segments ·{' '}
                  {formatTimestampMmSs(lesson.segments.reduce((s, seg) => s + seg.durationSec, 0))}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {activeLesson.title}
                </h3>
                <p className="text-slate-500 dark:text-slate-400">{activeLesson.description}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  speechEngine.speak(
                    activeLesson.segments.map((s) => `${s.speaker}: ${s.text}`).join('\n\n'),
                    {
                      id: `lesson_${activeLesson.id}`,
                      title: activeLesson.title,
                      profile: 'podcast',
                      showGlobalBar: false,
                    }
                  )
                }
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Play Full Audio Lesson</span>
              </button>
            </div>

            <div className="space-y-2">
              {activeLesson.segments.map((seg, idx) => (
                <div
                  key={seg.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {idx + 1}. [{seg.speaker}] {seg.title}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{seg.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      speechEngine.speak(seg.text, {
                        id: `seg_${seg.id}`,
                        title: seg.title,
                        profile: 'podcast',
                        showGlobalBar: false,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span className="font-mono tabular-nums">{formatTimestampMmSs(seg.durationSec)}</span>
                  </button>
                </div>
              ))}
            </div>

            {/* Append Custom Cue */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-teal-600" />
                <span>Add Script Segment to Lesson</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={newSegSpeaker}
                  onChange={(e) => setNewSegSpeaker(e.target.value as AudioLessonSegment['speaker'])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="Host">Host</option>
                  <option value="Subject Expert">Subject Expert</option>
                  <option value="Recap Coach">Recap Coach</option>
                </select>
                <input
                  type="text"
                  value={newSegTitle}
                  onChange={(e) => setNewSegTitle(e.target.value)}
                  placeholder="Segment heading..."
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <textarea
                rows={2}
                value={newSegText}
                onChange={(e) => setNewSegText(e.target.value)}
                placeholder="Write narration script..."
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={handleAddLessonSegment}
                disabled={!newSegTitle.trim() || !newSegText.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-40"
              >
                Append Segment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. VIDEO CHAPTER MARKERS & TRANSCRIPT SEARCH */}
      {subtab === 'video_transcript' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Interactive Lecture Player &amp; Chapter Markers
              </h3>
              <label className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-teal-500 cursor-pointer flex items-center gap-1.5 font-semibold">
                <Upload className="w-3.5 h-3.5" />
                <span>Load Local Video</span>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      if (customVideoUrl) URL.revokeObjectURL(customVideoUrl);
                      setCustomVideoUrl(URL.createObjectURL(file));
                      setVideoTimeSec(0);
                      setVideoPlaying(false);
                    }
                  }}
                />
              </label>
            </div>

            {customVideoUrl ? (
              <video
                ref={videoElRef}
                src={customVideoUrl}
                controls
                onTimeUpdate={(e) => setVideoTimeSec(e.currentTarget.currentTime)}
                onPlay={() => setVideoPlaying(true)}
                onPause={() => setVideoPlaying(false)}
                className="w-full rounded-xl bg-black max-h-72"
              />
            ) : (
              <canvas
                ref={lectureCanvasRef}
                width={640}
                height={260}
                className="w-full h-auto rounded-xl border border-slate-800 block"
                aria-label="Synchronized lecture visual canvas"
              />
            )}

            {/* Accessible Playback & Chapter Bar */}
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (customVideoUrl && videoElRef.current) {
                      if (videoElRef.current.paused) void videoElRef.current.play();
                      else videoElRef.current.pause();
                    } else {
                      if (videoTimeSec >= VIDEO_DURATION_SEC) setVideoTimeSec(0);
                      setVideoPlaying((p) => !p);
                    }
                  }}
                  aria-label={videoPlaying ? 'Pause video lecture' : 'Play video lecture'}
                  className="px-3.5 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer flex items-center gap-1.5"
                >
                  {videoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{videoPlaying ? 'Pause' : 'Play'}</span>
                </button>

                <input
                  type="range"
                  min={0}
                  max={VIDEO_DURATION_SEC}
                  step={0.5}
                  value={Math.min(VIDEO_DURATION_SEC, videoTimeSec)}
                  onChange={(e) => seekVideoTo(Number(e.target.value))}
                  aria-label="Video timeline scrubber"
                  className="flex-1 accent-teal-600"
                />

                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {formatTimestampMmSs(videoTimeSec)} / {formatTimestampMmSs(VIDEO_DURATION_SEC)}
                </span>

                <select
                  value={videoRate}
                  onChange={(e) => {
                    const r = Number(e.target.value);
                    setVideoRate(r);
                    if (videoElRef.current) videoElRef.current.playbackRate = r;
                  }}
                  aria-label="Playback speed"
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                >
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>
              </div>

              {activeChapter && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <strong>Active Chapter:</strong> {activeChapter.title} — {activeChapter.summary}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {SAMPLE_VIDEO_CHAPTERS.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => seekVideoTo(ch.timeSec)}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      activeChapter?.id === ch.id
                        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-mono text-teal-600 dark:text-teal-400">
                      {formatTimestampMmSs(ch.timeSec)}
                    </div>
                    <div className="text-slate-900 dark:text-white mt-0.5">{ch.title}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Transcript Search Panel */}
          <div className="lg:col-span-5 rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-teal-600" />
              <span>Timestamped Transcript Search</span>
            </h3>
            <input
              type="search"
              value={transcriptQuery}
              onChange={(e) => setTranscriptQuery(e.target.value)}
              placeholder="Search transcript keywords (e.g. equivalence, pKa)..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {transcriptMatches.length === 0 ? (
                <p className="text-slate-500">No transcript cues matched "{transcriptQuery}".</p>
              ) : (
                transcriptMatches.map(({ cue, matchCount }) => (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => seekVideoTo(cue.startSec)}
                    className={`w-full text-left p-3 rounded-xl border cursor-pointer transition-colors ${
                      videoTimeSec >= cue.startSec && videoTimeSec <= cue.endSec
                        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-teal-600 dark:text-teal-400">
                      <span>{formatTimestampMmSs(cue.startSec)} – {formatTimestampMmSs(cue.endSec)}</span>
                      {matchCount > 0 && <span>{matchCount} match(es)</span>}
                    </div>
                    <div className="text-slate-700 dark:text-slate-200 mt-1 leading-relaxed">
                      {cue.text}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
