import { getLanguageByCode, SupportedLanguage } from '../data/languages';
import { apiFetch } from '../lib/apiClient';
import {
  CustomPronunciationRule,
  EducationalSpeechProfile,
  prepareSpeechScript,
  SpeechSegment,
} from './speechPreprocessor';

export type { CustomPronunciationRule, EducationalSpeechProfile, SpeechSegment };

export type GeminiVoiceName =
  | 'Kore'
  | 'Puck'
  | 'Charon'
  | 'Fenrir'
  | 'Zephyr'
  | 'Aoede'
  | 'Leda'
  | 'Orus'
  | 'Callirrhoe'
  | 'Sulafat';

export type TtsProviderEngine = 'gemini_ai' | 'free_human' | 'google_cloud' | 'browser';

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'buffering'
  | 'playing'
  | 'paused'
  | 'error';

export interface GeminiVoiceOption {
  id: GeminiVoiceName;
  name: string;
  tagline: string;
  vocalProfile: string;
  description: string;
  badge: string;
  accentColor: string;
  sampleLine: string;
  gender: 'FEMALE' | 'MALE' | 'NEUTRAL';
  defaultPitch: number;
  defaultRate: number;
  stylePrompt: string;
  browserVoiceHints: string[];
  voiceSlotIndex: number;
}

export interface FreeHumanVoiceOption {
  id: string;
  name: string;
  accent: string;
  styleTag: string;
  description: string;
  sourceCollection: string;
  sampleLine: string;
  gender: 'FEMALE' | 'MALE';
  accentColor: string;
}

export const FREE_HUMAN_VOICES: FreeHumanVoiceOption[] = [
  {
    id: 'Joanna',
    name: 'Joanna',
    accent: 'US English',
    styleTag: 'Clear Studio Narrator',
    description: 'Warm, articulate American studio voice widely used across educational readers.',
    sourceCollection: 'Polly Web',
    sampleLine: 'Welcome back! Let us walk through each concept clearly and build real mastery.',
    gender: 'FEMALE',
    accentColor: 'from-indigo-500 to-blue-600',
  },
  {
    id: 'Matthew',
    name: 'Matthew',
    accent: 'US English',
    styleTag: 'Warm Baritone Lecturer',
    description: 'Natural deep American male voice ideal for science, math, and long explanations.',
    sourceCollection: 'Polly Web',
    sampleLine: 'Notice how the core principle connects directly to the experimental evidence.',
    gender: 'MALE',
    accentColor: 'from-slate-700 to-indigo-800',
  },
  {
    id: 'Ezinne',
    name: 'Ezinne',
    accent: 'Nigerian English',
    styleTag: 'Lagos Academic Mentor',
    description: 'Warm, clear Nigerian English educator voice ideal for WAEC, NECO, JAMB & global study.',
    sourceCollection: 'Regional Neural',
    sampleLine: 'Good morning! Today we are breaking down the key concepts for your WAEC and UTME prep.',
    gender: 'FEMALE',
    accentColor: 'from-emerald-600 to-green-700',
  },
  {
    id: 'Abeo',
    name: 'Abeo',
    accent: 'Nigerian English',
    styleTag: 'Confident STEM Proctor',
    description: 'Steady, articulate Nigerian English narrator tuned for formulas, physics, and oral defense.',
    sourceCollection: 'Regional Neural',
    sampleLine: 'Check your S I units carefully before substituting values into the final equation.',
    gender: 'MALE',
    accentColor: 'from-teal-700 to-emerald-900',
  },
  {
    id: 'Brian',
    name: 'Brian',
    accent: 'UK English',
    styleTag: 'British Documentary',
    description: 'Classic British narrator cadence prized in study podcasts and historical essays.',
    sourceCollection: 'Polly UK',
    sampleLine: 'Observe carefully how this historical turning point reshaped modern scientific thought.',
    gender: 'MALE',
    accentColor: 'from-emerald-600 to-teal-700',
  },
  {
    id: 'Amy',
    name: 'Amy',
    accent: 'UK English',
    styleTag: 'Oxford British Tutor',
    description: 'Crisp, poised British academic female voice great for literature and exam prep.',
    sourceCollection: 'Polly UK',
    sampleLine: 'Let us examine both clauses in this passage before selecting the strongest answer.',
    gender: 'FEMALE',
    accentColor: 'from-purple-500 to-fuchsia-600',
  },
  {
    id: 'Emma',
    name: 'Emma',
    accent: 'UK English',
    styleTag: 'Calm Revision Guide',
    description: 'Soft, reassuring British delivery built for stress-free late-night review sessions.',
    sourceCollection: 'Polly UK',
    sampleLine: 'Take a steady breath, read every option carefully, and trust your preparation.',
    gender: 'FEMALE',
    accentColor: 'from-teal-500 to-cyan-600',
  },
  {
    id: 'Joey',
    name: 'Joey',
    accent: 'US English',
    styleTag: 'Upbeat Quiz Coach',
    description: 'Friendly, energetic American male voice suited for rapid recall drills and streaks.',
    sourceCollection: 'Polly Web',
    sampleLine: 'Awesome momentum! Let us keep your streak rolling into the next question.',
    gender: 'MALE',
    accentColor: 'from-amber-500 to-orange-600',
  },
  {
    id: 'Salli',
    name: 'Salli',
    accent: 'US English',
    styleTag: 'Bright Flashcards',
    description: 'Crisp, upbeat American female speaker tuned for quick definitions and vocabulary.',
    sourceCollection: 'Polly Web',
    sampleLine: 'Quick check: what distinguishes mitosis from meiosis during cell division?',
    gender: 'FEMALE',
    accentColor: 'from-sky-500 to-indigo-600',
  },
  {
    id: 'Kendra',
    name: 'Kendra',
    accent: 'US English',
    styleTag: 'Measured Alto',
    description: 'Balanced, calm, low-fatigue American female narrator for dense study notes.',
    sourceCollection: 'Polly Web',
    sampleLine: 'Here is the concise three-step summary you should remember for the exam.',
    gender: 'FEMALE',
    accentColor: 'from-violet-600 to-rose-600',
  },
  {
    id: 'Russell',
    name: 'Russell',
    accent: 'Australian',
    styleTag: 'Steady STEM Mentor',
    description: 'Clear, grounded Australian male voice ideal for equations and physics proofs.',
    sourceCollection: 'Polly AU',
    sampleLine: 'First isolate the unknown variable, then double check your units on both sides.',
    gender: 'MALE',
    accentColor: 'from-blue-600 to-cyan-700',
  },
  {
    id: 'Nicole',
    name: 'Nicole',
    accent: 'Australian',
    styleTag: 'Friendly Peer Tutor',
    description: 'Warm conversational Australian female voice that feels encouraging and relaxed.',
    sourceCollection: 'Polly AU',
    sampleLine: 'You are really close on this problem—let us break down the hint together.',
    gender: 'FEMALE',
    accentColor: 'from-lime-600 to-emerald-600',
  },
  {
    id: 'Raveena',
    name: 'Raveena',
    accent: 'Indian English',
    styleTag: 'Expressive Scholar',
    description: 'Warm, articulate Indian English voice suited for STEM, coding, and global exams.',
    sourceCollection: 'Polly IN',
    sampleLine: 'Let us trace the algorithm step by step to verify its time complexity.',
    gender: 'FEMALE',
    accentColor: 'from-orange-500 to-rose-600',
  },
  {
    id: 'en_male_narration',
    name: 'Storyteller Pro',
    accent: 'US Neural',
    styleTag: 'Expressive Narrator',
    description: 'Modern neural storytelling voice collected from popular short-form narration apps.',
    sourceCollection: 'Web Neural',
    sampleLine: 'Every equation tells a story once you see how the forces balance in nature.',
    gender: 'MALE',
    accentColor: 'from-rose-600 to-pink-600',
  },
  {
    id: 'en_female_emotional',
    name: 'Aria Expressive',
    accent: 'US Neural',
    styleTag: 'Natural Companion',
    description: 'Warm, expressive neural female voice with natural human cadence and emphasis.',
    sourceCollection: 'Web Neural',
    sampleLine: 'I am right here with you—let us unpack this tricky concept step by step.',
    gender: 'FEMALE',
    accentColor: 'from-fuchsia-500 to-violet-600',
  },
  {
    id: 'en_uk_003',
    name: 'London Lecturer',
    accent: 'UK Neural',
    styleTag: 'Polished UK Male',
    description: 'Modern British neural voice ideal for formal essays, viva prep, and oral exams.',
    sourceCollection: 'Web Neural',
    sampleLine: 'Present your thesis clearly, then support it with two concrete examples.',
    gender: 'MALE',
    accentColor: 'from-indigo-600 to-slate-800',
  },
];

export function getFreeHumanVoiceById(id?: string | null): FreeHumanVoiceOption {
  return FREE_HUMAN_VOICES.find((v) => v.id === id) || FREE_HUMAN_VOICES[0];
}

export const GEMINI_AI_VOICES: GeminiVoiceOption[] = [
  {
    id: 'Kore',
    name: 'Kore',
    tagline: 'Firm & Crystal Clear',
    vocalProfile: 'Alto · Balanced',
    description: 'Articulate, studio-clear academic narrator ideal for step-by-step explanations and formulas.',
    badge: 'Quiz-Me! Default',
    accentColor: 'from-indigo-500 to-violet-600',
    sampleLine: 'Let us break this concept down step by step so every formula clicks.',
    gender: 'FEMALE',
    defaultPitch: 1.02,
    defaultRate: 1.0,
    stylePrompt: 'Firm, crystal-clear, articulate academic narrator with balanced studio diction.',
    browserVoiceHints: ['google us english', 'samantha', 'aria', 'zira', 'jenny', 'female'],
    voiceSlotIndex: 0,
  },
  {
    id: 'Puck',
    name: 'Puck',
    tagline: 'Upbeat & Energetic',
    vocalProfile: 'Tenor · Lively',
    description: 'High-energy, encouraging quiz coach built for fast drills, streaks, and active recall.',
    badge: 'Energetic',
    accentColor: 'from-amber-500 to-orange-600',
    sampleLine: 'Nice momentum! Keep your focus sharp and tackle the next challenge.',
    gender: 'MALE',
    defaultPitch: 1.14,
    defaultRate: 1.12,
    stylePrompt: 'Upbeat, lively, enthusiastic male quiz coach speaking with bright energetic inflection.',
    browserVoiceHints: ['guy', 'alex', 'aaron', 'google uk english male', 'mark', 'male'],
    voiceSlotIndex: 1,
  },
  {
    id: 'Charon',
    name: 'Charon',
    tagline: 'Deep & Authoritative',
    vocalProfile: 'Baritone · Deep',
    description: 'Low, commanding lecture cadence crafted for formal exam briefings and deep scientific dives.',
    badge: 'Lecturer',
    accentColor: 'from-slate-700 to-indigo-900',
    sampleLine: 'Examine the underlying principle carefully before selecting your final response.',
    gender: 'MALE',
    defaultPitch: 0.74,
    defaultRate: 0.9,
    stylePrompt: 'Deep resonant baritone professor speaking with calm authority and deliberate pauses.',
    browserVoiceHints: ['daniel', 'david', 'rishi', 'fred', 'google uk english male', 'male'],
    voiceSlotIndex: 2,
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    tagline: 'Bold & Expressive',
    vocalProfile: 'Baritone · Dynamic',
    description: 'Rich, theatrical storytelling voice great for history narratives, literature, and podcasts.',
    badge: 'Storyteller',
    accentColor: 'from-rose-500 to-pink-600',
    sampleLine: 'Notice how each turning point shifts the meaning of the entire passage.',
    gender: 'MALE',
    defaultPitch: 0.88,
    defaultRate: 1.05,
    stylePrompt: 'Passionate, dramatic male storyteller with expressive warmth and natural dynamic emphasis.',
    browserVoiceHints: ['mark', 'arthur', 'oliver', 'thomas', 'reed', 'male'],
    voiceSlotIndex: 3,
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    tagline: 'Bright & Calm',
    vocalProfile: 'Mezzo · Soothing',
    description: 'Airy, gentle, reassuring delivery designed to reduce exam anxiety during long revision.',
    badge: 'Calm Focus',
    accentColor: 'from-emerald-500 to-teal-600',
    sampleLine: 'Take a steady breath, read the prompt calmly, and trust your preparation.',
    gender: 'FEMALE',
    defaultPitch: 1.18,
    defaultRate: 0.91,
    stylePrompt: 'Soft, airy, soothing female study companion speaking gently and unhurriedly.',
    browserVoiceHints: ['google uk english female', 'karen', 'moira', 'serena', 'victoria', 'female'],
    voiceSlotIndex: 4,
  },
  {
    id: 'Aoede',
    name: 'Aoede',
    tagline: 'Melodic & Breezy',
    vocalProfile: 'Soprano · Lyrical',
    description: 'Flowing, expressive literary voice with crisp phrasing for essays, languages, and humanities.',
    badge: 'Humanities',
    accentColor: 'from-fuchsia-500 to-purple-600',
    sampleLine: 'Listen to the cadence of the argument as each piece of evidence connects.',
    gender: 'FEMALE',
    defaultPitch: 1.12,
    defaultRate: 0.97,
    stylePrompt: 'Breezy, melodic, natural female voice with conversational grace and clear phrasing.',
    browserVoiceHints: ['fiona', 'tessa', 'kate', 'sonia', 'hazel', 'female'],
    voiceSlotIndex: 5,
  },
  {
    id: 'Leda',
    name: 'Leda',
    tagline: 'Crisp & Youthful',
    vocalProfile: 'Soprano · Brisk',
    description: 'Bright, agile, high-clarity speaker tuned for flashcards, definitions, and quick recaps.',
    badge: 'Flashcards',
    accentColor: 'from-cyan-500 to-blue-600',
    sampleLine: 'Quick check: define osmosis and name the membrane it crosses.',
    gender: 'FEMALE',
    defaultPitch: 1.28,
    defaultRate: 1.1,
    stylePrompt: 'Youthful, bright, energetic female voice with rapid clarity and crisp consonant precision.',
    browserVoiceHints: ['jenny', 'ava', 'allison', 'susan', 'libby', 'female'],
    voiceSlotIndex: 6,
  },
  {
    id: 'Orus',
    name: 'Orus',
    tagline: 'Steady & Grounded',
    vocalProfile: 'Tenor · Analytical',
    description: 'Measured, precise STEM problem-solver with clear enunciation for math proofs and physics.',
    badge: 'STEM Rigor',
    accentColor: 'from-blue-600 to-slate-800',
    sampleLine: 'First isolate the variable, then verify the units on both sides of the equation.',
    gender: 'MALE',
    defaultPitch: 0.82,
    defaultRate: 0.94,
    stylePrompt: 'Calm, firm, analytical lower-tenor male mentor with crisp, methodical diction.',
    browserVoiceHints: ['ryan', 'george', 'lee', 'jorge', 'evan', 'male'],
    voiceSlotIndex: 7,
  },
  {
    id: 'Callirrhoe',
    name: 'Callirrhoe',
    tagline: 'Warm & Friendly',
    vocalProfile: 'Mezzo · Peer',
    description: 'Approachable peer-tutor tone that makes tricky concepts feel collaborative and encouraging.',
    badge: 'Peer Buddy',
    accentColor: 'from-teal-500 to-lime-600',
    sampleLine: 'You are really close on this one—let us walk through the clue together.',
    gender: 'FEMALE',
    defaultPitch: 1.07,
    defaultRate: 1.04,
    stylePrompt: 'Friendly, easy-going, encouraging female peer tutor with warm conversational tone.',
    browserVoiceHints: ['emma', 'natasha', 'catherine', 'nicky', 'michelle', 'female'],
    voiceSlotIndex: 8,
  },
  {
    id: 'Sulafat',
    name: 'Sulafat',
    tagline: 'Velvet & Reflective',
    vocalProfile: 'Alto · Late-Night',
    description: 'Warm, resonant, low-fatigue narrator crafted for evening reading and deep memorization.',
    badge: 'Late-Night',
    accentColor: 'from-violet-600 to-rose-700',
    sampleLine: 'Settle in for tonight’s summary as we lock in the key takeaways.',
    gender: 'FEMALE',
    defaultPitch: 0.92,
    defaultRate: 0.87,
    stylePrompt: 'Warm, velvety, unhurried alto voice with relaxed resonance for late-night study.',
    browserVoiceHints: ['veena', 'lekha', 'stephanie', 'claire', 'martha', 'female'],
    voiceSlotIndex: 9,
  },
];

export function getGeminiVoiceById(id?: string | null): GeminiVoiceOption {
  return GEMINI_AI_VOICES.find((v) => v.id === id) || GEMINI_AI_VOICES[0];
}

export interface VoiceStylePreset {
  id: string;
  label: string;
  prompt: string;
}

export const AI_VOICE_STYLE_PRESETS: VoiceStylePreset[] = [
  {
    id: 'socratic',
    label: 'Socratic Mentor',
    prompt: 'Warm, patient Socratic tutor speaking clearly with thoughtful pauses between logical steps.',
  },
  {
    id: 'examiner',
    label: 'Crisp Exam Proctor',
    prompt: 'Formal, composed examination announcer with crisp enunciation and steady pacing.',
  },
  {
    id: 'coach',
    label: 'Hype Quiz Coach',
    prompt: 'Upbeat, motivating quiz host with lively inflection and crisp clarity.',
  },
  {
    id: 'calm_study',
    label: 'Midnight Lo-Fi Study',
    prompt: 'Soft, soothing late-night study companion speaking gently and unhurriedly.',
  },
  {
    id: 'podcast',
    label: 'Science Documentary',
    prompt: 'Engaging documentary narrator bringing scientific concepts to life with natural emphasis.',
  },
];

export interface CustomVoiceProfile {
  id: string;
  name: string;
  ttsProvider: TtsProviderEngine;
  geminiVoice: GeminiVoiceName;
  humanVoice?: string;
  googleCloudVoice: string | null;
  voiceURI: string | null;
  voiceStylePrompt: string;
  useVoiceDesignStudio: boolean;
  rate: number;
  pitch: number;
  volume: number;
  currentLanguage: string;
  preset: SpeechSettings['preset'];
  createdAt: string;
}

export interface SpeechSettings {
  voiceURI: string | null;
  rate: number; // 0.5 to 2.0 (default 1.0)
  pitch: number; // 0.5 to 1.8 (default 1.0)
  volume: number; // 0.0 to 1.0 (default 1.0)
  readOptions: boolean;
  readCodeSnippet: boolean;
  preset: 'default' | 'tutor' | 'professor' | 'fast' | 'calm' | 'custom';
  currentLanguage: string;
  ttsProvider: TtsProviderEngine;
  humanVoice: string;
  googleCloudVoice: string | null;
  geminiVoice: GeminiVoiceName;
  voiceStylePrompt: string;
  useVoiceDesignStudio: boolean;
  customVoiceProfiles: CustomVoiceProfile[];
  activeCustomProfileId: string | null;
  // Project Voice educational intelligence & accessibility controls
  defaultProfile: EducationalSpeechProfile;
  autoMathSpeech: boolean;
  autoExpandAcronyms: boolean;
  showLiveCaptions: boolean;
  customPronunciations: CustomPronunciationRule[];
}

export interface SynthesisMetadata {
  engineUsed:
    | 'gemini_ai'
    | 'gemini_tts'
    | 'gemini_voice_design'
    | 'free_human_tts'
    | 'edge_neural_tts'
    | 'google_cloud'
    | 'google_cloud_tts'
    | 'browser'
    | null;
  voiceUsed?: string;
  modelUsed?: string;
  errorNote?: string;
  cacheHit?: boolean;
  updatedAt?: number;
}

export interface SpeechPlaybackSnapshot {
  status: PlaybackStatus;
  currentId: string | null;
  title: string;
  profile: EducationalSpeechProfile;
  segments: SpeechSegment[];
  currentSegmentIndex: number;
  totalSegments: number;
  activeSegmentText: string;
  currentTimeSec: number;
  durationSec: number;
  progressPct: number;
  rate: number;
  engineUsed: SynthesisMetadata['engineUsed'];
  voiceUsed: string | null;
  errorMessage: string | null;
  canRetry: boolean;
  showBar: boolean;
}

export interface SpeakOptions {
  id?: string;
  title?: string;
  profile?: EducationalSpeechProfile;
  lang?: string;
  voiceName?: string;
  geminiVoice?: GeminiVoiceName;
  humanVoice?: string;
  stylePrompt?: string;
  voiceDesignMode?: boolean;
  preferredEngine?: TtsProviderEngine;
  rate?: number;
  showGlobalBar?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: unknown) => void;
}

export interface VoicePreset {
  id: 'default' | 'tutor' | 'professor' | 'fast' | 'calm';
  name: string;
  description: string;
  icon: string;
  settings: Partial<SpeechSettings>;
}

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'default',
    name: 'Natural Standard',
    description: 'Balanced pace and natural clarity for everyday learning',
    icon: '✨',
    settings: { rate: 1.0, pitch: 1.0, volume: 1.0, preset: 'default' },
  },
  {
    id: 'tutor',
    name: 'Warm & Upbeat Tutor',
    description: 'Encouraging Socratic rhythm for guided explanations',
    icon: '🎓',
    settings: { rate: 1.03, pitch: 1.05, volume: 1.0, preset: 'tutor' },
  },
  {
    id: 'professor',
    name: 'Academic Professor',
    description: 'Measured, articulate cadence for dense STEM study',
    icon: '📜',
    settings: { rate: 0.92, pitch: 0.96, volume: 1.0, preset: 'professor' },
  },
  {
    id: 'fast',
    name: 'Speed Study',
    description: '1.25x brisk delivery for rapid recall drills',
    icon: '⚡',
    settings: { rate: 1.25, pitch: 1.0, volume: 1.0, preset: 'fast' },
  },
  {
    id: 'calm',
    name: 'Calm & Steady',
    description: 'Unhurried soothing delivery to reduce exam anxiety',
    icon: '🌿',
    settings: { rate: 0.88, pitch: 0.95, volume: 1.0, preset: 'calm' },
  },
];

const STORAGE_KEY = 'quizme_tts_voice_settings_v2';
const SILENT_WAV_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  voiceURI: null,
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0,
  readOptions: true,
  readCodeSnippet: false,
  preset: 'default',
  currentLanguage: 'en-US',
  ttsProvider: 'gemini_ai',
  humanVoice: 'Joanna',
  googleCloudVoice: 'en-US-Journey-F',
  geminiVoice: 'Kore',
  voiceStylePrompt: '',
  useVoiceDesignStudio: false,
  customVoiceProfiles: [],
  activeCustomProfileId: null,
  defaultProfile: 'general',
  autoMathSpeech: true,
  autoExpandAcronyms: true,
  showLiveCaptions: true,
  customPronunciations: [],
};

type SpeechStateListener = (isSpeaking: boolean, currentId: string | null) => void;
type SettingsListener = (settings: SpeechSettings) => void;
type MetaListener = (meta: SynthesisMetadata) => void;
type PlaybackListener = (snapshot: SpeechPlaybackSnapshot) => void;

interface BufferedSegmentAudio {
  index: number;
  blobUrl: string;
  contentType: string;
  engineUsed: SynthesisMetadata['engineUsed'];
  voiceUsed: string;
  modelUsed?: string;
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const byteChars = atob(base64);
  const bytes = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    bytes[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/mpeg' });
  return URL.createObjectURL(blob);
}

class SpeechEngine {
  private settings: SpeechSettings = { ...DEFAULT_SPEECH_SETTINGS };
  private isSpeaking: boolean = false;
  private currentId: string | null = null;
  private lastSynthesisMeta: SynthesisMetadata = { engineUsed: null };

  private stateListeners: Set<SpeechStateListener> = new Set();
  private settingsListeners: Set<SettingsListener> = new Set();
  private metaListeners: Set<MetaListener> = new Set();
  private playbackListeners: Set<PlaybackListener> = new Set();

  private cachedVoices: SpeechSynthesisVoice[] = [];
  private sharedAudio: HTMLAudioElement | null = null;
  private activeBlobUrls: Set<string> = new Set();
  private segmentBuffers: Map<number, BufferedSegmentAudio> = new Map();
  private audioUnlocked: boolean = false;
  private abortController: AbortController | null = null;
  private browserSpeakTimer: ReturnType<typeof setTimeout> | null = null;
  private browserKeepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private playbackToken: number = 0;

  // Rich playback state for multi-segment queue, pause/resume, captions, seek
  private lastRequest: { text: string; options?: SpeakOptions } | null = null;
  private activeOptions: SpeakOptions | undefined = undefined;
  private activeSegments: SpeechSegment[] = [];
  private currentSegmentIndex: number = 0;
  private playbackStatus: PlaybackStatus = 'idle';
  private activeTitle: string = 'Quiz-Me! Voice';
  private activeProfile: EducationalSpeechProfile = 'general';
  private activeRate: number = 1.0;
  private activeShowBar: boolean = false;
  private activeErrorMessage: string | null = null;
  private segmentAudioElapsedSec: number = 0;
  private segmentAudioDurationSec: number = 0;
  private streamComplete: boolean = false;
  private activeMode: 'server_stream' | 'browser' = 'server_stream';

  constructor() {
    if (typeof window !== 'undefined') {
      this.loadSettings();

      if (typeof Audio !== 'undefined') {
        try {
          this.sharedAudio = new Audio();
          this.sharedAudio.preload = 'auto';
        } catch {
          this.sharedAudio = null;
        }
      }

      const handleFirstGesture = () => {
        this.unlockAudio();
      };
      window.addEventListener('pointerdown', handleFirstGesture, { passive: true, once: true });
      window.addEventListener('keydown', handleFirstGesture, { passive: true, once: true });

      if ('speechSynthesis' in window) {
        this.updateVoices();
        const handleVoicesChanged = () => {
          this.updateVoices();
        };
        if (typeof window.speechSynthesis.addEventListener === 'function') {
          window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
        } else {
          window.speechSynthesis.onvoiceschanged = handleVoicesChanged;
        }
      }
    }
  }

  private unlockAudio() {
    if (this.audioUnlocked || !this.sharedAudio || this.isSpeaking) return;
    try {
      const el = this.sharedAudio;
      el.muted = true;
      el.volume = 0;
      el.src = SILENT_WAV_URI;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!this.isSpeaking) {
              el.pause();
              el.currentTime = 0;
            }
            el.muted = false;
            this.audioUnlocked = true;
          })
          .catch(() => {
            el.muted = false;
          });
      }
    } catch {
      if (this.sharedAudio) this.sharedAudio.muted = false;
    }
  }

  private normalizeLoadedSettings(raw: Partial<SpeechSettings>): SpeechSettings {
    const validGeminiVoice = GEMINI_AI_VOICES.some((v) => v.id === raw.geminiVoice)
      ? (raw.geminiVoice as GeminiVoiceName)
      : DEFAULT_SPEECH_SETTINGS.geminiVoice;

    const validHumanVoice = FREE_HUMAN_VOICES.some((v) => v.id === raw.humanVoice)
      ? (raw.humanVoice as string)
      : DEFAULT_SPEECH_SETTINGS.humanVoice;

    const validProvider: TtsProviderEngine =
      raw.ttsProvider === 'gemini_ai' ||
      raw.ttsProvider === 'free_human' ||
      raw.ttsProvider === 'google_cloud' ||
      raw.ttsProvider === 'browser'
        ? raw.ttsProvider
        : DEFAULT_SPEECH_SETTINGS.ttsProvider;

    const validPronunciations: CustomPronunciationRule[] = Array.isArray(raw.customPronunciations)
      ? raw.customPronunciations
          .filter(
            (r): r is CustomPronunciationRule =>
              Boolean(r && typeof r.term === 'string' && typeof r.spokenAs === 'string')
          )
          .slice(0, 50)
      : [];

    return {
      ...DEFAULT_SPEECH_SETTINGS,
      ...raw,
      ttsProvider: validProvider,
      geminiVoice: validGeminiVoice,
      humanVoice: validHumanVoice,
      voiceStylePrompt: typeof raw.voiceStylePrompt === 'string' ? raw.voiceStylePrompt : '',
      useVoiceDesignStudio: Boolean(raw.useVoiceDesignStudio),
      customVoiceProfiles: Array.isArray(raw.customVoiceProfiles) ? raw.customVoiceProfiles : [],
      activeCustomProfileId: typeof raw.activeCustomProfileId === 'string' ? raw.activeCustomProfileId : null,
      rate: typeof raw.rate === 'number' ? Math.max(0.5, Math.min(2.0, raw.rate)) : 1.0,
      pitch: typeof raw.pitch === 'number' ? Math.max(0.5, Math.min(1.8, raw.pitch)) : 1.0,
      volume: typeof raw.volume === 'number' ? Math.max(0, Math.min(1.0, raw.volume)) : 1.0,
      autoMathSpeech: raw.autoMathSpeech !== false,
      autoExpandAcronyms: raw.autoExpandAcronyms !== false,
      showLiveCaptions: raw.showLiveCaptions !== false,
      customPronunciations: validPronunciations,
    };
  }

  private loadSettings() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        this.settings = this.normalizeLoadedSettings(JSON.parse(saved));
      }
    } catch {
      this.settings = { ...DEFAULT_SPEECH_SETTINGS };
    }
  }

  private saveSettings() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // ignore storage quota errors
    }
    const copy = this.getSettings();
    this.settingsListeners.forEach((fn) => fn(copy));
  }

  public getSettings(): SpeechSettings {
    return {
      ...this.settings,
      customVoiceProfiles: [...this.settings.customVoiceProfiles],
      customPronunciations: [...this.settings.customPronunciations],
    };
  }

  public getLastSynthesisMeta(): SynthesisMetadata {
    return { ...this.lastSynthesisMeta };
  }

  public getPlaybackSnapshot(): SpeechPlaybackSnapshot {
    const totalSegments = this.activeSegments.length;
    const clampedIdx = Math.max(0, Math.min(this.currentSegmentIndex, Math.max(0, totalSegments - 1)));
    const activeSeg = this.activeSegments[clampedIdx];

    const estCompletedSec = this.activeSegments
      .slice(0, clampedIdx)
      .reduce((acc, s) => acc + s.estimatedDurationSec / Math.max(0.5, this.activeRate), 0);
    const totalEstSec = this.activeSegments.reduce(
      (acc, s) => acc + s.estimatedDurationSec / Math.max(0.5, this.activeRate),
      0
    );

    const activeSegDur =
      this.segmentAudioDurationSec > 0
        ? this.segmentAudioDurationSec / Math.max(0.5, this.activeRate)
        : (activeSeg?.estimatedDurationSec || 0) / Math.max(0.5, this.activeRate);

    const currentTimeSec = Number(
      (estCompletedSec + Math.min(activeSegDur, this.segmentAudioElapsedSec)).toFixed(1)
    );
    const durationSec = Number(
      Math.max(currentTimeSec, totalEstSec > 0 ? totalEstSec : activeSegDur).toFixed(1)
    );

    let progressPct = 0;
    if (this.playbackStatus === 'idle' && totalSegments === 0) {
      progressPct = 0;
    } else if (durationSec > 0) {
      progressPct = Math.min(100, Math.max(0, Math.round((currentTimeSec / durationSec) * 100)));
    } else if (totalSegments > 0) {
      progressPct = Math.round(((clampedIdx + 1) / totalSegments) * 100);
    }

    return {
      status: this.playbackStatus,
      currentId: this.currentId,
      title: this.activeTitle,
      profile: this.activeProfile,
      segments: this.activeSegments,
      currentSegmentIndex: clampedIdx,
      totalSegments,
      activeSegmentText: activeSeg?.displayText || '',
      currentTimeSec,
      durationSec,
      progressPct,
      rate: this.activeRate,
      engineUsed: this.lastSynthesisMeta.engineUsed,
      voiceUsed: this.lastSynthesisMeta.voiceUsed || null,
      errorMessage: this.activeErrorMessage,
      canRetry: Boolean(this.lastRequest),
      showBar:
        this.activeShowBar &&
        this.playbackStatus !== 'idle' &&
        this.activeSegments.length > 0,
    };
  }

  private notifyPlayback() {
    const snap = this.getPlaybackSnapshot();
    this.playbackListeners.forEach((fn) => fn(snap));
  }

  private notifyMeta(meta: SynthesisMetadata) {
    this.lastSynthesisMeta = { ...meta, updatedAt: Date.now() };
    const snapshot = this.getLastSynthesisMeta();
    this.metaListeners.forEach((fn) => fn(snapshot));
    this.notifyPlayback();
  }

  public subscribeMeta(fn: MetaListener): () => void {
    this.metaListeners.add(fn);
    fn(this.getLastSynthesisMeta());
    return () => {
      this.metaListeners.delete(fn);
    };
  }

  public subscribePlayback(fn: PlaybackListener): () => void {
    this.playbackListeners.add(fn);
    fn(this.getPlaybackSnapshot());
    return () => {
      this.playbackListeners.delete(fn);
    };
  }

  public updateSettings(newSettings: Partial<SpeechSettings>, options?: { silent?: boolean }) {
    this.settings = this.normalizeLoadedSettings({
      ...this.settings,
      ...newSettings,
    });
    this.saveSettings();
    if (typeof newSettings.volume === 'number' && this.sharedAudio) {
      this.sharedAudio.volume = Math.max(0, Math.min(1.0, this.settings.volume));
    }
    if (!options?.silent && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('quizme-settings-mutated', { detail: { source: 'speech' } })
      );
    }
  }

  public addCustomPronunciation(term: string, spokenAs: string): CustomPronunciationRule | null {
    const cleanTerm = term.trim().slice(0, 60);
    const cleanSpoken = spokenAs.trim().slice(0, 120);
    if (!cleanTerm || !cleanSpoken) return null;
    const newRule: CustomPronunciationRule = {
      id: `pron_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      term: cleanTerm,
      spokenAs: cleanSpoken,
      wholeWord: true,
      caseSensitive: false,
      enabled: true,
    };
    const next = [
      newRule,
      ...this.settings.customPronunciations.filter(
        (r) => r.term.toLowerCase() !== cleanTerm.toLowerCase()
      ),
    ].slice(0, 40);
    this.updateSettings({ customPronunciations: next });
    return newRule;
  }

  public toggleCustomPronunciation(id: string) {
    this.updateSettings({
      customPronunciations: this.settings.customPronunciations.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    });
  }

  public removeCustomPronunciation(id: string) {
    this.updateSettings({
      customPronunciations: this.settings.customPronunciations.filter((r) => r.id !== id),
    });
  }

  public resetDefaults() {
    this.stop();
    const preservedProfiles = [...this.settings.customVoiceProfiles];
    const preservedPronunciations = [...this.settings.customPronunciations];
    this.settings = {
      ...DEFAULT_SPEECH_SETTINGS,
      customVoiceProfiles: preservedProfiles,
      customPronunciations: preservedPronunciations,
      activeCustomProfileId: null,
    };
    this.saveSettings();
  }

  public setLanguage(langCode: string) {
    const lang = getLanguageByCode(langCode);
    if (lang.bcp47 === this.settings.currentLanguage) {
      return;
    }
    const defaultVoice = lang.googleCloudVoices[0]?.id || null;
    this.updateSettings({
      currentLanguage: lang.bcp47,
      googleCloudVoice: defaultVoice,
      voiceURI: null,
    });
  }

  public applyPreset(presetId: VoicePreset['id']) {
    const found = VOICE_PRESETS.find((p) => p.id === presetId);
    if (found) {
      this.updateSettings({
        ...found.settings,
        preset: presetId,
        activeCustomProfileId: null,
      });
    }
  }

  public saveCustomProfile(name: string): CustomVoiceProfile | null {
    const cleanName = name.trim().slice(0, 48);
    if (!cleanName) return null;

    const newProfile: CustomVoiceProfile = {
      id: `vp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      ttsProvider: this.settings.ttsProvider,
      geminiVoice: this.settings.geminiVoice,
      humanVoice: this.settings.humanVoice,
      googleCloudVoice: this.settings.googleCloudVoice,
      voiceURI: this.settings.voiceURI,
      voiceStylePrompt: this.settings.voiceStylePrompt,
      useVoiceDesignStudio: this.settings.useVoiceDesignStudio,
      rate: this.settings.rate,
      pitch: this.settings.pitch,
      volume: this.settings.volume,
      currentLanguage: this.settings.currentLanguage,
      preset: this.settings.preset,
      createdAt: new Date().toISOString(),
    };

    const nextProfiles = [
      newProfile,
      ...this.settings.customVoiceProfiles.filter(
        (p) => p.name.toLowerCase() !== cleanName.toLowerCase()
      ),
    ].slice(0, 12);

    this.updateSettings({
      customVoiceProfiles: nextProfiles,
      activeCustomProfileId: newProfile.id,
    });
    return newProfile;
  }

  public applyCustomProfile(profileId: string): boolean {
    const found = this.settings.customVoiceProfiles.find((p) => p.id === profileId);
    if (!found) return false;
    this.updateSettings({
      ttsProvider: found.ttsProvider,
      geminiVoice: found.geminiVoice,
      humanVoice: found.humanVoice || DEFAULT_SPEECH_SETTINGS.humanVoice,
      googleCloudVoice: found.googleCloudVoice,
      voiceURI: found.voiceURI,
      voiceStylePrompt: found.voiceStylePrompt,
      useVoiceDesignStudio: found.useVoiceDesignStudio,
      rate: found.rate,
      pitch: found.pitch,
      volume: found.volume,
      currentLanguage: found.currentLanguage,
      preset: found.preset,
      activeCustomProfileId: found.id,
    });
    return true;
  }

  public deleteCustomProfile(profileId: string) {
    this.updateSettings({
      customVoiceProfiles: this.settings.customVoiceProfiles.filter((p) => p.id !== profileId),
      activeCustomProfileId:
        this.settings.activeCustomProfileId === profileId ? null : this.settings.activeCustomProfileId,
    });
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    if (this.cachedVoices.length === 0) {
      this.updateVoices();
    }
    return this.cachedVoices;
  }

  public getVoicesForLanguage(langCodeOrBcp47?: string): SpeechSynthesisVoice[] {
    const all = this.getVoices();
    if (!langCodeOrBcp47) return all;
    const lang = getLanguageByCode(langCodeOrBcp47);
    const prefix = lang.code.toLowerCase().split('-')[0];
    const bcpPrefix = lang.bcp47.toLowerCase().split('-')[0];

    return all.filter((v) => {
      const vLang = v.lang.toLowerCase();
      return (
        vLang === lang.bcp47.toLowerCase() ||
        vLang.startsWith(prefix) ||
        vLang.startsWith(bcpPrefix)
      );
    });
  }

  private updateVoices() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        this.cachedVoices = voices;
      }
    }
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined';
  }

  public subscribeState(fn: SpeechStateListener): () => void {
    this.stateListeners.add(fn);
    fn(this.isSpeaking, this.currentId);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  public subscribeSettings(fn: SettingsListener): () => void {
    this.settingsListeners.add(fn);
    fn(this.getSettings());
    return () => {
      this.settingsListeners.delete(fn);
    };
  }

  private notifyState(speaking: boolean, id: string | null) {
    this.isSpeaking = speaking;
    this.currentId = id;
    this.stateListeners.forEach((fn) => fn(speaking, id));
    this.notifyPlayback();
  }

  private cleanupAudioElement(revokeAllBuffers = false) {
    if (this.sharedAudio) {
      this.sharedAudio.onended = null;
      this.sharedAudio.onerror = null;
      this.sharedAudio.ontimeupdate = null;
      this.sharedAudio.onloadedmetadata = null;
      try {
        this.sharedAudio.pause();
        this.sharedAudio.currentTime = 0;
      } catch {
        // ignore audio reset error
      }
    }
    if (revokeAllBuffers) {
      this.activeBlobUrls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      this.activeBlobUrls.clear();
      this.segmentBuffers.clear();
    }
  }

  private clearBrowserTimers() {
    if (this.browserSpeakTimer) {
      clearTimeout(this.browserSpeakTimer);
      this.browserSpeakTimer = null;
    }
    if (this.browserKeepAliveTimer) {
      clearInterval(this.browserKeepAliveTimer);
      this.browserKeepAliveTimer = null;
    }
  }

  public stop() {
    this.playbackToken += 1;
    this.clearBrowserTimers();

    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    this.cleanupAudioElement(true);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    this.playbackStatus = 'idle';
    this.activeSegments = [];
    this.currentSegmentIndex = 0;
    this.segmentAudioElapsedSec = 0;
    this.segmentAudioDurationSec = 0;
    this.activeErrorMessage = null;
    this.activeShowBar = false;
    this.streamComplete = false;
    this.notifyState(false, null);
  }

  public pause() {
    if (this.playbackStatus !== 'playing' && this.playbackStatus !== 'buffering') return;
    if (this.activeMode === 'browser' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
    } else if (this.sharedAudio) {
      this.sharedAudio.pause();
    }
    this.playbackStatus = 'paused';
    this.notifyState(false, this.currentId);
  }

  public resume() {
    if (this.playbackStatus !== 'paused') return;
    if (this.activeMode === 'browser' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.resume();
      this.playbackStatus = 'playing';
      this.notifyState(true, this.currentId);
    } else if (this.sharedAudio && this.sharedAudio.src) {
      this.playbackStatus = 'playing';
      this.notifyState(true, this.currentId);
      void this.sharedAudio.play().catch(() => {
        this.playbackStatus = 'paused';
        this.notifyState(false, this.currentId);
      });
    } else if (this.activeSegments.length > 0) {
      void this.playBufferedOrWaitSegment(this.currentSegmentIndex, this.playbackToken);
    }
  }

  public togglePauseResume() {
    if (this.playbackStatus === 'paused') {
      this.resume();
    } else if (this.playbackStatus === 'playing' || this.playbackStatus === 'buffering') {
      this.pause();
    } else if (this.lastRequest) {
      this.replay();
    }
  }

  public setSpeed(rate: number) {
    const safeRate = Math.max(0.6, Math.min(2.0, rate));
    this.activeRate = safeRate;
    this.updateSettings({ rate: safeRate });
    if (this.sharedAudio && this.activeMode === 'server_stream') {
      this.sharedAudio.playbackRate = Math.max(0.65, Math.min(2.0, safeRate));
    }
    this.notifyPlayback();
  }

  public seekToSegment(index: number) {
    if (this.activeSegments.length === 0) return;
    const clamped = Math.max(0, Math.min(this.activeSegments.length - 1, index));
    this.currentSegmentIndex = clamped;
    this.segmentAudioElapsedSec = 0;
    this.segmentAudioDurationSec = 0;

    if (this.activeMode === 'browser') {
      const targetLang = getLanguageByCode(this.activeOptions?.lang || this.settings.currentLanguage);
      this.playbackToken += 1;
      this.playBrowserSegmentChain(clamped, targetLang, this.currentId || 'general', this.playbackToken);
      return;
    }

    this.cleanupAudioElement(false);
    this.playbackStatus = 'buffering';
    this.notifyState(true, this.currentId);
    void this.playBufferedOrWaitSegment(clamped, this.playbackToken);
  }

  public nextSegment() {
    if (this.currentSegmentIndex + 1 < this.activeSegments.length) {
      this.seekToSegment(this.currentSegmentIndex + 1);
    }
  }

  public prevSegment() {
    if (this.segmentAudioElapsedSec > 2.5) {
      this.seekToSegment(this.currentSegmentIndex);
    } else if (this.currentSegmentIndex > 0) {
      this.seekToSegment(this.currentSegmentIndex - 1);
    }
  }

  public seekToRatio(ratio: number) {
    if (this.activeSegments.length === 0) return;
    const clampedRatio = Math.max(0, Math.min(1, ratio));
    const idx = Math.min(
      this.activeSegments.length - 1,
      Math.floor(clampedRatio * this.activeSegments.length)
    );
    this.seekToSegment(idx);
  }

  public replay() {
    if (!this.lastRequest) return;
    const { text, options } = this.lastRequest;
    this.stop();
    this.speak(text, options);
  }

  public retry() {
    this.replay();
  }

  public speak(text: string, options?: SpeakOptions) {
    if (
      (this.playbackStatus === 'playing' || this.playbackStatus === 'loading' || this.playbackStatus === 'buffering') &&
      options?.id &&
      this.currentId === options.id
    ) {
      this.stop();
      return;
    }

    this.stop();
    this.unlockAudio();

    const targetLang = getLanguageByCode(options?.lang || this.settings.currentLanguage);
    const prepared = prepareSpeechScript(text, {
      profile: options?.profile || this.settings.defaultProfile,
      languageCode: targetLang.bcp47,
      readCodeSnippet: this.settings.readCodeSnippet,
      autoMathSpeech: this.settings.autoMathSpeech,
      autoExpandAcronyms: this.settings.autoExpandAcronyms,
      customPronunciations: this.settings.customPronunciations,
      maxSegmentChars: 340,
    });

    if (prepared.segments.length === 0) return;

    this.lastRequest = { text, options };
    this.activeOptions = options;
    this.activeSegments = prepared.segments;
    this.currentSegmentIndex = 0;
    this.segmentAudioElapsedSec = 0;
    this.segmentAudioDurationSec = 0;
    this.activeTitle = options?.title || 'Quiz-Me! Narration';
    this.activeProfile = prepared.detectedProfile;
    this.activeRate =
      typeof options?.rate === 'number'
        ? Math.max(0.5, Math.min(2.0, options.rate))
        : this.settings.rate;
    this.activeErrorMessage = null;
    this.streamComplete = false;

    const isPreview = Boolean(options?.id?.includes('preview'));
    this.activeShowBar =
      options?.showGlobalBar !== undefined
        ? options.showGlobalBar
        : !isPreview &&
          (prepared.segments.length > 1 ||
            ['podcast', 'study_notes', 'tutor', 'past_papers'].includes(prepared.detectedProfile));

    const myToken = this.playbackToken;
    const currentReqId = options?.id || 'general';
    const provider = options?.preferredEngine || this.settings.ttsProvider;

    if (provider === 'gemini_ai' || provider === 'free_human' || provider === 'google_cloud') {
      this.activeMode = 'server_stream';
      void this.speakServerStream(
        text,
        prepared.segments,
        targetLang,
        currentReqId,
        provider,
        myToken,
        options
      );
    } else {
      this.activeMode = 'browser';
      this.playBrowserSegmentChain(0, targetLang, currentReqId, myToken);
    }
  }

  private async playBufferedOrWaitSegment(index: number, myToken: number) {
    if (myToken !== this.playbackToken) return;

    const buffered = this.segmentBuffers.get(index);
    if (!buffered) {
      if (this.streamComplete) {
        // Reached end of available stream cleanly
        this.finishPlayback(myToken);
        return;
      }
      this.playbackStatus = 'buffering';
      this.notifyPlayback();
      return;
    }

    if (this.playbackStatus === 'paused') return;

    const audio = this.sharedAudio || new Audio();
    this.sharedAudio = audio;

    audio.onended = null;
    audio.onerror = null;
    audio.ontimeupdate = null;
    audio.onloadedmetadata = null;

    audio.muted = false;
    audio.src = buffered.blobUrl;
    audio.volume = Math.max(0, Math.min(1.0, this.settings.volume));
    audio.playbackRate = Math.max(0.65, Math.min(2.0, this.activeRate));

    audio.onloadedmetadata = () => {
      if (myToken !== this.playbackToken) return;
      this.segmentAudioDurationSec = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.notifyPlayback();
    };

    audio.ontimeupdate = () => {
      if (myToken !== this.playbackToken) return;
      this.segmentAudioElapsedSec = audio.currentTime || 0;
      this.notifyPlayback();
    };

    audio.onended = () => {
      if (myToken !== this.playbackToken) return;
      const nextIdx = index + 1;
      if (nextIdx < this.activeSegments.length) {
        this.currentSegmentIndex = nextIdx;
        this.segmentAudioElapsedSec = 0;
        this.segmentAudioDurationSec = 0;
        void this.playBufferedOrWaitSegment(nextIdx, myToken);
      } else {
        this.finishPlayback(myToken);
      }
    };

    audio.onerror = () => {
      if (myToken !== this.playbackToken) return;
      this.fallbackActiveSegmentToBrowser(index, myToken);
    };

    this.notifyMeta({
      engineUsed: buffered.engineUsed,
      voiceUsed: buffered.voiceUsed,
      modelUsed: buffered.modelUsed,
    });

    this.playbackStatus = 'playing';
    this.notifyState(true, this.currentId);

    try {
      await audio.play();
    } catch {
      if (myToken !== this.playbackToken) return;
      this.fallbackActiveSegmentToBrowser(index, myToken);
    }
  }

  private finishPlayback(myToken: number) {
    if (myToken !== this.playbackToken) return;
    const endCb = this.activeOptions?.onEnd;
    this.cleanupAudioElement(true);
    this.playbackStatus = 'idle';
    this.currentSegmentIndex = 0;
    this.segmentAudioElapsedSec = 0;
    this.segmentAudioDurationSec = 0;
    this.activeShowBar = false;
    this.notifyState(false, null);
    endCb?.();
  }

  private fallbackActiveSegmentToBrowser(startIdx: number, myToken: number) {
    if (myToken !== this.playbackToken) return;
    this.cleanupAudioElement(true);
    this.activeMode = 'browser';
    const targetLang = getLanguageByCode(this.activeOptions?.lang || this.settings.currentLanguage);
    this.playBrowserSegmentChain(startIdx, targetLang, this.currentId || 'general', myToken);
  }

  private async speakServerStream(
    rawText: string,
    segments: SpeechSegment[],
    targetLang: SupportedLanguage,
    currentReqId: string,
    provider: 'gemini_ai' | 'free_human' | 'google_cloud',
    myToken: number,
    options?: SpeakOptions
  ) {
    this.abortController = new AbortController();

    const chosenHumanVoice =
      options?.humanVoice ||
      (provider === 'free_human' ? options?.voiceName : undefined) ||
      this.settings.humanVoice ||
      'Joanna';

    const chosenCloudVoice =
      options?.voiceName ||
      this.settings.googleCloudVoice ||
      targetLang.googleCloudVoices[0]?.id;

    const chosenGeminiVoice = options?.geminiVoice || this.settings.geminiVoice || 'Kore';
    const voiceMeta = getGeminiVoiceById(chosenGeminiVoice);
    const humanMeta = getFreeHumanVoiceById(chosenHumanVoice);

    const chosenStylePrompt =
      options?.stylePrompt !== undefined
        ? options.stylePrompt
        : this.settings.useVoiceDesignStudio && this.settings.voiceStylePrompt.trim()
        ? this.settings.voiceStylePrompt
        : voiceMeta.stylePrompt;

    const isVoiceDesign =
      options?.voiceDesignMode !== undefined
        ? options.voiceDesignMode
        : this.settings.useVoiceDesignStudio && this.settings.voiceStylePrompt.trim().length >= 12;

    // Preserve natural voice timbre unless user explicitly shifts pitch slider
    const semitonePitch =
      Math.abs(this.settings.pitch - 1.0) >= 0.05
        ? (this.settings.pitch - 1.0) * 10.0
        : 0.0;

    this.playbackStatus = 'loading';
    this.notifyState(true, currentReqId);
    options?.onStart?.();

    const requestBody = {
      text: rawText,
      languageCode: targetLang.bcp47,
      voiceName: provider === 'free_human' ? chosenHumanVoice : chosenCloudVoice,
      geminiVoice: chosenGeminiVoice,
      stylePrompt: chosenStylePrompt,
      voiceDesignMode: isVoiceDesign,
      preferredEngine: provider,
      gender: provider === 'free_human' ? humanMeta.gender : voiceMeta.gender,
      speakingRate: this.activeRate,
      pitch: semitonePitch,
      profile: this.activeProfile,
      autoMathSpeech: this.settings.autoMathSpeech,
      autoExpandAcronyms: this.settings.autoExpandAcronyms,
      readCodeSnippet: this.settings.readCodeSnippet,
      customPronunciations: this.settings.customPronunciations,
    };

    try {
      // Single short segment -> unary /api/tts for maximum cache speed
      if (segments.length <= 1) {
        const response = await apiFetch('/api/tts', {
          method: 'POST',
          signal: this.abortController.signal,
          body: JSON.stringify(requestBody),
        });

        if (myToken !== this.playbackToken) return;
        if (!response.ok) throw new Error(`Server returned status ${response.status}`);

        const result = await response.json();
        if (myToken !== this.playbackToken) return;

        if (result.success && result.audioBase64) {
          const mime = result.contentType || 'audio/mpeg';
          const blobUrl = base64ToBlobUrl(result.audioBase64, mime);
          this.activeBlobUrls.add(blobUrl);
          this.segmentBuffers.set(0, {
            index: 0,
            blobUrl,
            contentType: mime,
            engineUsed: result.engineUsed || provider,
            voiceUsed:
              result.voiceUsed ||
              (provider === 'free_human' ? humanMeta.name : chosenGeminiVoice),
            modelUsed: result.modelUsed,
          });
          this.streamComplete = true;
          await this.playBufferedOrWaitSegment(0, myToken);
          return;
        }
        throw new Error(result.error || 'Server TTS unavailable');
      }

      // Multi-segment -> Progressive NDJSON Streaming (/api/tts/stream)
      const streamRes = await apiFetch('/api/tts/stream', {
        method: 'POST',
        signal: this.abortController.signal,
        body: JSON.stringify(requestBody),
      });

      if (myToken !== this.playbackToken) return;
      if (!streamRes.ok || !streamRes.body) {
        throw new Error(`Streaming TTS status ${streamRes.status}`);
      }

      const reader = streamRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (myToken !== this.playbackToken) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          return;
        }
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let ev: any;
          try {
            ev = JSON.parse(trimmed);
          } catch {
            continue;
          }

          if (ev.type === 'segment' && ev.segment?.audioBase64) {
            const seg = ev.segment;
            const mime = seg.contentType || 'audio/mpeg';
            const blobUrl = base64ToBlobUrl(seg.audioBase64, mime);
            this.activeBlobUrls.add(blobUrl);
            this.segmentBuffers.set(seg.index, {
              index: seg.index,
              blobUrl,
              contentType: mime,
              engineUsed: seg.engineUsed || provider,
              voiceUsed:
                seg.voiceUsed ||
                (provider === 'free_human' ? humanMeta.name : chosenGeminiVoice),
              modelUsed: seg.modelUsed,
            });

            // Start playback immediately on arrival of segment 0, or resume if waiting/buffering for this index
            const waitingForThisSegment =
              seg.index === this.currentSegmentIndex &&
              (this.playbackStatus === 'loading' || this.playbackStatus === 'buffering');
            if (waitingForThisSegment) {
              void this.playBufferedOrWaitSegment(seg.index, myToken);
            }
          } else if (ev.type === 'error' && ev.fallbackToBrowser) {
            throw new Error(ev.error || 'Routing to device voice');
          } else if (ev.type === 'done') {
            this.streamComplete = true;
          }
        }
      }

      this.streamComplete = true;
      if (
        myToken === this.playbackToken &&
        (this.playbackStatus === 'loading' || this.playbackStatus === 'buffering')
      ) {
        if (this.segmentBuffers.has(this.currentSegmentIndex)) {
          await this.playBufferedOrWaitSegment(this.currentSegmentIndex, myToken);
        } else {
          this.fallbackActiveSegmentToBrowser(this.currentSegmentIndex, myToken);
        }
      }
    } catch (err: unknown) {
      if ((err as Error)?.name === 'AbortError' || myToken !== this.playbackToken) {
        return;
      }
      this.notifyMeta({
        engineUsed: 'browser',
        voiceUsed: `${voiceMeta.name} (Device Voice)`,
        errorNote: (err as Error)?.message || 'Using tuned device fallback voice',
      });
      this.fallbackActiveSegmentToBrowser(this.currentSegmentIndex, myToken);
    }
  }

  private pickDistinctBrowserVoice(
    voicesForLang: SpeechSynthesisVoice[],
    allVoices: SpeechSynthesisVoice[],
    voiceMeta: GeminiVoiceOption,
    useExplicitUri: boolean
  ): SpeechSynthesisVoice | null {
    const pool = voicesForLang.length > 0 ? voicesForLang : allVoices;
    if (pool.length === 0) return null;

    if (useExplicitUri && this.settings.voiceURI) {
      const explicit = allVoices.find((v) => v.voiceURI === this.settings.voiceURI);
      if (explicit) return explicit;
    }

    // Strongly prefer Neural / Natural / Google voices first on browser
    const sortedPool = [...pool].sort((a, b) => {
      const aScore = /natural|neural|google|premium/i.test(a.name) ? 1 : 0;
      const bScore = /natural|neural|google|premium/i.test(b.name) ? 1 : 0;
      return bScore - aScore;
    });

    for (const hint of voiceMeta.browserVoiceHints) {
      const matched = sortedPool.find((v) => v.name.toLowerCase().includes(hint));
      if (matched) return matched;
    }

    return sortedPool[voiceMeta.voiceSlotIndex % sortedPool.length];
  }

  private playBrowserSegmentChain(
    segIndex: number,
    targetLang: SupportedLanguage,
    currentReqId: string,
    myToken: number
  ) {
    if (myToken !== this.playbackToken) return;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.playbackStatus = 'error';
      this.activeErrorMessage = 'Speech synthesis is unavailable in this browser.';
      this.notifyState(false, null);
      this.activeOptions?.onError?.(new Error('SpeechSynthesis not supported'));
      return;
    }

    if (segIndex >= this.activeSegments.length) {
      this.finishPlayback(myToken);
      return;
    }

    const segment = this.activeSegments[segIndex];
    this.currentSegmentIndex = segIndex;
    this.segmentAudioElapsedSec = 0;
    this.segmentAudioDurationSec = segment.estimatedDurationSec;

    const synth = window.speechSynthesis;
    const wasBusy = synth.speaking || synth.pending;
    if (wasBusy) {
      synth.cancel();
    }
    this.clearBrowserTimers();
    this.updateVoices();

    const voiceMeta = getGeminiVoiceById(this.activeOptions?.geminiVoice || this.settings.geminiVoice);
    const utterance = new SpeechSynthesisUtterance(segment.spokenText);
    utterance.rate = Math.max(0.6, Math.min(1.9, this.activeRate));
    // Gentle natural pitch range (avoid chipmunk/monster voices)
    utterance.pitch = Math.max(0.85, Math.min(1.15, this.settings.pitch));
    utterance.volume = Math.max(0.0, Math.min(1.0, this.settings.volume));
    utterance.lang = targetLang.bcp47;

    const allVoices = this.getVoices();
    const langVoices = this.getVoicesForLanguage(targetLang.bcp47);
    const chosenVoice = this.pickDistinctBrowserVoice(
      langVoices,
      allVoices,
      voiceMeta,
      this.settings.ttsProvider === 'browser'
    );
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }

    this.notifyMeta({
      engineUsed: 'browser',
      voiceUsed: chosenVoice?.name || `Device Voice (${targetLang.bcp47})`,
      modelUsed: 'Web Speech API',
    });

    utterance.onstart = () => {
      if (myToken !== this.playbackToken) return;
      this.playbackStatus = 'playing';
      this.notifyState(true, currentReqId);
      if (segIndex === 0) {
        this.activeOptions?.onStart?.();
      }
    };

    utterance.onend = () => {
      this.clearBrowserTimers();
      if (myToken !== this.playbackToken) return;
      if (segIndex + 1 < this.activeSegments.length) {
        this.playBrowserSegmentChain(segIndex + 1, targetLang, currentReqId, myToken);
      } else {
        this.finishPlayback(myToken);
      }
    };

    utterance.onerror = (e) => {
      this.clearBrowserTimers();
      if (myToken !== this.playbackToken) return;
      this.playbackStatus = 'error';
      this.activeErrorMessage = 'Device speech engine interrupted.';
      this.notifyState(false, null);
      this.activeOptions?.onError?.(e);
    };

    const dispatchBrowserSpeak = () => {
      if (myToken !== this.playbackToken) return;
      try {
        if (synth.paused && typeof synth.resume === 'function') {
          synth.resume();
        }
        synth.speak(utterance);
        this.browserKeepAliveTimer = setInterval(() => {
          if (myToken !== this.playbackToken || this.playbackStatus === 'paused' || !synth.speaking) {
            return;
          }
          if (typeof synth.resume === 'function') {
            synth.resume();
          }
        }, 9_000);
      } catch (e) {
        this.clearBrowserTimers();
        this.playbackStatus = 'error';
        this.activeErrorMessage = 'Could not start speech synthesis.';
        this.notifyState(false, null);
        this.activeOptions?.onError?.(e);
      }
    };

    if (wasBusy) {
      this.browserSpeakTimer = setTimeout(() => {
        this.browserSpeakTimer = null;
        dispatchBrowserSpeak();
      }, 25);
    } else {
      dispatchBrowserSpeak();
    }
  }

  public testVoice(sampleText?: string, langCode?: string) {
    const lang = getLanguageByCode(langCode || this.settings.currentLanguage);
    const voiceMeta = getGeminiVoiceById(this.settings.geminiVoice);
    const humanMeta = getFreeHumanVoiceById(this.settings.humanVoice);
    const textToSpeak =
      sampleText ||
      (this.settings.ttsProvider === 'free_human' ? humanMeta.sampleLine : voiceMeta.sampleLine) ||
      lang.sampleSentence ||
      'Welcome to Quiz Me!';

    this.speak(textToSpeak, {
      id: 'voice_preview',
      title: 'Voice Audition',
      lang: lang.bcp47,
      preferredEngine: this.settings.ttsProvider,
      geminiVoice: this.settings.geminiVoice,
      humanVoice: this.settings.humanVoice,
      voiceName:
        this.settings.ttsProvider === 'free_human'
          ? this.settings.humanVoice
          : this.settings.googleCloudVoice || undefined,
      stylePrompt:
        this.settings.useVoiceDesignStudio && this.settings.voiceStylePrompt.trim()
          ? this.settings.voiceStylePrompt
          : voiceMeta.stylePrompt,
    });
  }
}

export const speechEngine = new SpeechEngine();
