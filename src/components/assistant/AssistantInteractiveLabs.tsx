import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Image as ImageIcon,
  Mic,
  MicOff,
  Play,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import type { StudyMaterialDocument } from '../../types/studyWorkspace';
import type {
  ApprovedMaterialSource,
  AssistantFeatureMode,
  ConversationMessage,
  DebateSessionState,
  DiagramInterpretationResult,
  LearningSimulationState,
  SafetyAndGroundingEnvelope,
  SafetyReportRecord,
} from '../../types/aiAssistant';
import {
  interpretStudyDiagram,
  sendVoiceCompanionTurn,
  stepLearningSimulation,
  submitDebatePracticeTurn,
} from '../../services/aiAssistantService';
import { apiFetch } from '../../lib/apiClient';
import { GroundingSafetyBanner } from './GroundingSafetyBanner';

interface SharedLabProps {
  modelProfileId: string;
  subject: string;
  academicLevel: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds: string[];
  workspaceMaterials: StudyMaterialDocument[];
  onReportSafety: (payload: {
    featureMode: AssistantFeatureMode;
    reportedClaim: string;
    correctionSuggestion: string;
    category: SafetyReportRecord['category'];
    providerUsed?: string;
  }) => Promise<void>;
}

// ============================================================================
// 1. Diagram Interpreter Panel (Image Upload + Study Workspace Diagram Link)
// ============================================================================
export const DiagramInterpreterPanel: React.FC<SharedLabProps> = ({
  modelProfileId,
  subject,
  approvedSources,
  explicitApprovedIds,
  workspaceMaterials,
  onReportSafety,
}) => {
  const [title, setTitle] = useState('Cellular Respiration Electron Transport Chain');
  const [learnerPrompt, setLearnerPrompt] = useState(
    'Break down the structural parts, causal sequence, and common diagram reading mistakes.'
  );
  const [diagramSummaryText, setDiagramSummaryText] = useState(
    'Nodes: NADH/FADH2 -> Complex I-IV -> Proton Gradient (H+ intermembrane space) -> ATP Synthase -> ATP output. Oxygen serves as final electron acceptor forming H2O.'
  );
  const [imageBase64, setImageBase64] = useState<string | undefined>();
  const [imageMimeType, setImageMimeType] = useState<string | undefined>();
  const [imageName, setImageName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DiagramInterpretationResult | null>(null);
  const [grounding, setGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const diagramMaterials = workspaceMaterials.filter(
    (m) =>
      m.type === 'diagram' ||
      m.type === 'concept_map' ||
      (m.diagramElements && m.diagramElements.length > 0) ||
      (m.conceptMap && m.conceptMap.nodes.length > 0)
  );

  const handleLoadWorkspaceDiagram = (mat: StudyMaterialDocument) => {
    setTitle(mat.title);
    if (mat.conceptMap?.nodes.length) {
      const nodesStr = mat.conceptMap.nodes.map((n) => `${n.label} (${n.category})`).join(', ');
      const edgesStr = mat.conceptMap.edges
        .map((e) => `${e.fromNodeId} -[${e.relationLabel}]-> ${e.toNodeId}`)
        .join('; ');
      setDiagramSummaryText(`Concept Map Nodes: ${nodesStr}. Connections: ${edgesStr}`);
    } else if (mat.diagramElements?.length) {
      const labels = mat.diagramElements
        .map((el) => (el.text ? `Text("${el.text}")` : el.tool))
        .join(', ');
      setDiagramSummaryText(`Diagram Canvas Elements (${mat.diagramElements.length}): ${labels}. ${mat.contentMarkdown}`);
    } else {
      setDiagramSummaryText(mat.contentMarkdown.slice(0, 2000));
    }
    setImageBase64(undefined);
    setImageName(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a PNG, JPEG, WEBP, or GIF diagram image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Diagram image must be under 6 MB.');
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageBase64(reader.result);
        setImageMimeType(file.type);
        setImageName(file.name);
        setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleInterpret = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await interpretStudyDiagram({
        title,
        learnerPrompt,
        diagramSummaryText,
        imageBase64,
        imageMimeType,
        modelProfileId,
        subject,
        approvedSources,
        explicitApprovedIds,
      });
      setResult(res.result);
      setGrounding(res.grounding);
    } catch (err: any) {
      setError(err?.message || 'Unable to interpret diagram.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              AI Diagram Interpreter
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Upload an educational diagram image or select a Study Workspace diagram/concept map for structured flow analysis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{imageName ? `Image: ${imageName}` : 'Upload Diagram Image'}</span>
            </button>
          </div>
        </div>

        {diagramMaterials.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Load from Study Workspace:
            </span>
            {diagramMaterials.slice(0, 5).map((dm) => (
              <button
                key={dm.id}
                type="button"
                onClick={() => handleLoadWorkspaceDiagram(dm)}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer"
              >
                {dm.title}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Diagram Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Focus Question
            </label>
            <input
              type="text"
              value={learnerPrompt}
              onChange={(e) => setLearnerPrompt(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Diagram Elements / Node Description (optional when image uploaded)
          </label>
          <textarea
            rows={2}
            value={diagramSummaryText}
            onChange={(e) => setDiagramSummaryText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>

        {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={handleInterpret}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Interpreting Diagram...' : 'Interpret Diagram'}</span>
          </button>
        </div>
      </div>

      {result && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white">{result.title}</h4>
            <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">{result.summary}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <h5 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                Identified Components
              </h5>
              <ul className="space-y-2">
                {result.components.map((c, idx) => (
                  <li key={idx} className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-bold text-slate-900 dark:text-white">{c.label}:</span>{' '}
                    {c.functionOrMeaning}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <h5 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                Causal Sequence &amp; Misreading Traps
              </h5>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 dark:text-slate-300">
                {result.processOrCausalFlow.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              {result.potentialMisinterpretations.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                  <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">Watch Out For:</p>
                  {result.potentialMisinterpretations.map((trap, i) => (
                    <p key={i} className="text-xs text-slate-600 dark:text-slate-400">
                      • {trap}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>

          <GroundingSafetyBanner
            grounding={grounding}
            featureMode="diagram_interpreter"
            onReportSubmit={onReportSafety}
          />
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. Voice Study Companion Panel (Mic Capture -> Transcribe -> Spoken AI Reply)
// ============================================================================
export const VoiceCompanionPanel: React.FC<SharedLabProps> = ({
  modelProfileId,
  subject,
  approvedSources,
  explicitApprovedIds,
  onReportSafety,
}) => {
  const [spokenInput, setSpokenInput] = useState('');
  const [history, setHistory] = useState<ConversationMessage[]>([]);
  const [recording, setRecording] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [grounding, setGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const speakBrowserFallback = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    }
  };

  const handleSendVoiceTurn = async (textOverride?: string) => {
    const query = (textOverride ?? spokenInput).trim();
    if (!query) return;
    setLoading(true);
    setStatusMsg(null);
    const userMsg: ConversationMessage = {
      id: `v_u_${Date.now()}`,
      sender: 'learner',
      text: query,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...history, userMsg];
    setHistory(nextHistory);
    if (!textOverride) setSpokenInput('');

    try {
      const res = await sendVoiceCompanionTurn({
        spokenTranscript: query,
        history: nextHistory,
        synthesizeAudio: autoSpeak,
        modelProfileId,
        subject,
        approvedSources,
        explicitApprovedIds,
      });

      const botMsg: ConversationMessage = {
        id: `v_a_${Date.now()}`,
        sender: 'assistant',
        text: res.reply,
        timestamp: new Date().toISOString(),
      };
      setHistory([...nextHistory, botMsg]);
      setGrounding(res.grounding);

      if (autoSpeak) {
        if (res.speechAudio?.audioBase64) {
          const audio = new Audio(
            `data:${res.speechAudio.mimeType || 'audio/wav'};base64,${res.speechAudio.audioBase64}`
          );
          void audio.play().catch(() => speakBrowserFallback(res.reply));
        } else {
          speakBrowserFallback(res.reply);
        }
      }
    } catch (err: any) {
      setStatusMsg(err?.message || 'Voice companion turn failed.');
    } finally {
      setLoading(false);
    }
  };

  const toggleRecording = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatusMsg('Microphone capture is unavailable in this browser; type your spoken prompt below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          if (typeof reader.result === 'string') {
            setStatusMsg('Transcribing audio...');
            try {
              const transcribeRes = await apiFetch('/api/gemini/transcribe', {
                method: 'POST',
                body: JSON.stringify({
                  audioBase64: reader.result,
                  mimeType: blob.type || 'audio/webm',
                  prompt: 'Transcribe spoken academic study question verbatim.',
                }),
              });
              const res = (await transcribeRes.json().catch(() => ({}))) as {
                transcript?: string;
                error?: string;
              };
              if (!transcribeRes.ok) {
                throw new Error(res.error || 'Transcription service unavailable.');
              }
              if (res.transcript) {
                setStatusMsg(null);
                await handleSendVoiceTurn(res.transcript);
              } else {
                setStatusMsg('Could not detect speech; please type or try again.');
              }
            } catch (err: any) {
              setStatusMsg(err?.message || 'Transcription service unavailable; enter text manually.');
            }
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setStatusMsg('Listening... Click Stop when finished.');
    } catch {
      setStatusMsg('Microphone permission denied; type your study dialogue below.');
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            AI Study Companion Voice
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Practice explaining ideas aloud, hear concise spoken coaching, and review grounded transcripts.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={(e) => setAutoSpeak(e.target.checked)}
            className="rounded border-slate-300"
          />
          Read replies aloud
        </label>
      </div>

      <div className="space-y-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
        {history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            Tap Speak to record or type what you want to talk through with your study companion.
          </p>
        ) : (
          history.map((m) => (
            <div
              key={m.id}
              className={`rounded-lg p-2.5 text-xs ${
                m.sender === 'learner'
                  ? 'bg-indigo-600 text-white ml-8'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 mr-8'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1 opacity-75 text-[10px] font-semibold uppercase">
                <span>{m.sender === 'learner' ? 'You (Spoken)' : 'Voice Companion'}</span>
                {m.sender === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => speakBrowserFallback(m.text)}
                    className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Replay
                  </button>
                )}
              </div>
              <p className="leading-relaxed">{m.text}</p>
            </div>
          ))
        )}
      </div>

      {statusMsg && (
        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{statusMsg}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={toggleRecording}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            recording
              ? 'bg-rose-600 text-white hover:bg-rose-700'
              : 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{recording ? 'Stop Recording' : 'Speak'}</span>
        </button>

        <input
          type="text"
          value={spokenInput}
          onChange={(e) => setSpokenInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleSendVoiceTurn();
          }}
          placeholder="Or type what you want to rehearse verbally..."
          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
        />

        <button
          type="button"
          disabled={loading || !spokenInput.trim()}
          onClick={() => void handleSendVoiceTurn()}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{loading ? 'Responding...' : 'Send Turn'}</span>
        </button>
      </div>

      <GroundingSafetyBanner
        grounding={grounding}
        featureMode="voice_companion"
        onReportSubmit={onReportSafety}
      />
    </div>
  );
};

// ============================================================================
// 3. Learning Simulation & Academic Debate Lab
// ============================================================================
export const SimulationAndDebatePanel: React.FC<SharedLabProps> = ({
  modelProfileId,
  subject,
  academicLevel,
  approvedSources,
  explicitApprovedIds,
  onReportSafety,
}) => {
  const [subTab, setSubTab] = useState<'simulation' | 'debate'>('simulation');

  // Simulation State
  const [scenarioTheme, setScenarioTheme] = useState('Enzyme Kinetics Temperature & pH Lab');
  const [customAction, setCustomAction] = useState('');
  const [simState, setSimState] = useState<LearningSimulationState | null>(null);
  const [simGrounding, setSimGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  // Debate State
  const [motion, setMotion] = useState('Nuclear energy is indispensable for reliable low-carbon grids.');
  const [learnerStance, setLearnerStance] = useState<'pro' | 'con'>('pro');
  const [argumentInput, setArgumentInput] = useState('');
  const [debateSession, setDebateSession] = useState<DebateSessionState | null>(null);
  const [debateGrounding, setDebateGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);
  const [debateLoading, setDebateLoading] = useState(false);

  const handleSimulationStep = async (chosenOptionId?: string) => {
    setSimLoading(true);
    try {
      const res = await stepLearningSimulation({
        scenarioTheme,
        chosenOptionId,
        customAction: customAction.trim() || undefined,
        currentState: chosenOptionId || customAction.trim() ? simState || undefined : undefined,
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
      });
      setSimState(res.result);
      setSimGrounding(res.grounding);
      setCustomAction('');
    } finally {
      setSimLoading(false);
    }
  };

  const handleDebateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!argumentInput.trim()) return;
    setDebateLoading(true);
    try {
      const res = await submitDebatePracticeTurn({
        motion,
        learnerStance,
        learnerArgument: argumentInput.trim(),
        currentSession: debateSession || undefined,
        modelProfileId,
        subject,
        approvedSources,
        explicitApprovedIds,
      });
      setDebateSession(res.result);
      setDebateGrounding(res.grounding);
      setArgumentInput('');
    } finally {
      setDebateLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('simulation')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subTab === 'simulation'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <FlaskConical className="w-4 h-4" />
          <span>Interactive Learning Simulation</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('debate')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subTab === 'debate'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>AI Debate Practice</span>
        </button>
      </div>

      {subTab === 'simulation' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
            <strong>Simulation Boundary:</strong> Controlled Computational Simulation — scenarios follow consistent rule-based constraints for inquiry practice and do not substitute for empirical laboratory testing.
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Simulation Theme
              </label>
              <input
                type="text"
                value={scenarioTheme}
                onChange={(e) => setScenarioTheme(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              disabled={simLoading}
              onClick={() => {
                setSimState(null);
                void handleSimulationStep();
              }}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {simLoading ? 'Initializing...' : simState ? 'Restart Simulation' : 'Start Simulation'}
            </button>
          </div>

          {simState && (
            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">{simState.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{simState.scenarioBrief}</p>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                  <span className="text-slate-600 dark:text-slate-300">
                    Turn {simState.turnNumber}/{simState.maxTurns}
                  </span>
                  <span className="text-indigo-600 dark:text-indigo-400">Score: {simState.score}</span>
                </div>
              </div>

              {simState.environmentMetrics.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {simState.environmentMetrics.map((m, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5"
                    >
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{m.label}</p>
                      <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {m.value}
                      </p>
                      <p className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                        Status: {m.status}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-800 dark:text-slate-200 space-y-1.5">
                <p className="leading-relaxed">{simState.narrativeOutcome}</p>
                {simState.feedbackOnLastDecision && (
                  <p className="font-semibold text-indigo-700 dark:text-indigo-300">
                    Coaching Note: {simState.feedbackOnLastDecision}
                  </p>
                )}
              </div>

              {simState.completed && simState.debriefSummary && (
                <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{simState.debriefSummary}</p>
                </div>
              )}

              {!simState.completed && (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Select Next Action:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {simState.availableChoices.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={simLoading}
                        onClick={() => void handleSimulationStep(ch.id)}
                        className="text-left rounded-lg border border-slate-300 dark:border-slate-700 p-3 hover:border-indigo-500 dark:hover:border-indigo-400 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{ch.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{ch.rationaleHint}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <GroundingSafetyBanner
                grounding={simGrounding}
                featureMode="learning_simulation"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Debate Motion
              </label>
              <input
                type="text"
                value={motion}
                onChange={(e) => {
                  setMotion(e.target.value);
                  setDebateSession(null);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Your Stance
              </label>
              <select
                value={learnerStance}
                onChange={(e) => {
                  setLearnerStance(e.target.value as 'pro' | 'con');
                  setDebateSession(null);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="pro">PRO (Supporting Motion)</option>
                <option value="con">CON (Opposing Motion)</option>
              </select>
            </div>
          </div>

          {debateSession && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                <span>
                  Round {debateSession.round}/{debateSession.maxRounds}
                </span>
                <span>
                  You: {debateSession.learnerStance.toUpperCase()} vs Opponent:{' '}
                  {debateSession.aiStance.toUpperCase()}
                </span>
              </div>

              <div className="space-y-2.5">
              {debateSession.turns.map((t, i) => (
                  <div
                    key={i}
                    className={`rounded-lg border p-3 text-xs space-y-2 ${
                      t.speaker === 'learner'
                        ? 'border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-slate-900 dark:text-white">
                      <span>
                        Round {t.round} · {t.speaker === 'learner' ? 'Your Argument' : 'AI Rebuttal'} (
                        {t.stance.toUpperCase()})
                      </span>
                      {typeof t.rhetoricalScore === 'number' && (
                        <span className="tabular-nums text-indigo-600 dark:text-indigo-400">
                          Composite: {t.rhetoricalScore}/100
                        </span>
                      )}
                    </div>
                    {t.speaker === 'learner' &&
                      (typeof t.factualAccuracyScore === 'number' ||
                        typeof t.logicalStructureScore === 'number' ||
                        typeof t.supportingEvidenceScore === 'number') && (
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <div className="p-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                            <div className="text-[10px] text-slate-500 uppercase">Factual Accuracy</div>
                            <div className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {t.factualAccuracyScore ?? t.rhetoricalScore}/100
                            </div>
                          </div>
                          <div className="p-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                            <div className="text-[10px] text-slate-500 uppercase">Logical Structure</div>
                            <div className="font-mono font-bold tabular-nums text-indigo-700 dark:text-indigo-400">
                              {t.logicalStructureScore ?? t.rhetoricalScore}/100
                            </div>
                          </div>
                          <div className="p-2 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                            <div className="text-[10px] text-slate-500 uppercase">Supporting Evidence</div>
                            <div className="font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400">
                              {t.supportingEvidenceScore ?? t.rhetoricalScore}/100
                            </div>
                          </div>
                        </div>
                      )}
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{t.argument}</p>
                    {t.logicalCritique && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Coach Critique: {t.logicalCritique}
                      </p>
                    )}
                    {t.fallacyFlags && t.fallacyFlags.length > 0 && (
                      <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Logical watchpoints: {t.fallacyFlags.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {debateSession.overallRubric && (
                <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 p-3 space-y-2 text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-bold">Final Separated Debate Rubric (Weighted 40% / 35% / 25%):</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 tabular-nums">
                    <div>
                      Factual Accuracy: <strong>{debateSession.overallRubric.factualAccuracy}/100</strong>
                    </div>
                    <div>
                      Logical Structure: <strong>{debateSession.overallRubric.logicalStructure}/100</strong>
                    </div>
                    <div>
                      Supporting Evidence: <strong>{debateSession.overallRubric.supportingEvidence}/100</strong>
                    </div>
                  </div>
                  <p>{debateSession.overallRubric.coachSummary}</p>
                </div>
              )}
            </div>
          )}

          {(!debateSession || !debateSession.completed) && (
            <form onSubmit={handleDebateSubmit} className="space-y-2">
              <textarea
                rows={3}
                value={argumentInput}
                onChange={(e) => setArgumentInput(e.target.value)}
                placeholder="Write your opening claim or rebuttal with concrete evidence..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={debateLoading || !argumentInput.trim()}
                  className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {debateLoading ? 'Evaluating Argument...' : 'Submit Debate Turn'}
                </button>
              </div>
            </form>
          )}

          <GroundingSafetyBanner
            grounding={debateGrounding}
            featureMode="debate_practice"
            onReportSubmit={onReportSafety}
          />
        </div>
      )}
    </div>
  );
};
