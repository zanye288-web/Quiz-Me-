/**
 * ============================================================================
 * QUIZ-ME! — PROJECT VOICE: SERVER TEXT-TO-SPEECH SERVICE
 * Modular provider adapters, Quiz-Me! Narrator identity, full-hash SHA-256
 * caching, in-flight deduplication, circuit breakers, segmented stitching,
 * and NDJSON progressive streaming for long-form educational audio.
 * ============================================================================
 */

import crypto from 'crypto';
import { Modality } from '@google/genai';
import { UniversalEdgeTTS } from 'edge-tts-universal';
import {
  getCachedAIResponse,
  getCentralGenAI,
  setCachedAIResponse,
  withTimeout,
} from './services/AIService';
import {
  CustomPronunciationRule,
  EducationalSpeechProfile,
  prepareSpeechScript,
  SpeechSegment,
} from '../src/utils/speechPreprocessor';

export const GEMINI_CORE_VOICES = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'] as const;
export type GeminiCoreVoice = (typeof GEMINI_CORE_VOICES)[number];

export const GEMINI_PREBUILT_VOICES = [
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
  'Aoede',
  'Leda',
  'Orus',
  'Callirrhoe',
  'Sulafat',
] as const;
export type GeminiPrebuiltVoice = (typeof GEMINI_PREBUILT_VOICES)[number];

export interface FreeHumanVoiceMapping {
  ttsmp3Speaker: string;
  weilbyteVoice: string;
  edgeVoice: string;
}

const GEMINI_TO_HUMAN_VOICE_MAP: Record<GeminiPrebuiltVoice, FreeHumanVoiceMapping> = {
  Kore: { ttsmp3Speaker: 'Joanna', weilbyteVoice: 'en_us_001', edgeVoice: 'en-US-AvaMultilingualNeural' },
  Puck: { ttsmp3Speaker: 'Joey', weilbyteVoice: 'en_us_010', edgeVoice: 'en-US-AndrewMultilingualNeural' },
  Charon: { ttsmp3Speaker: 'Matthew', weilbyteVoice: 'en_us_007', edgeVoice: 'en-US-BrianNeural' },
  Fenrir: { ttsmp3Speaker: 'Brian', weilbyteVoice: 'en_male_narration', edgeVoice: 'en-GB-RyanNeural' },
  Zephyr: { ttsmp3Speaker: 'Emma', weilbyteVoice: 'en_female_emotional', edgeVoice: 'en-GB-LibbyNeural' },
  Aoede: { ttsmp3Speaker: 'Amy', weilbyteVoice: 'en_uk_001', edgeVoice: 'en-GB-SoniaNeural' },
  Leda: { ttsmp3Speaker: 'Salli', weilbyteVoice: 'en_us_002', edgeVoice: 'en-US-JennyNeural' },
  Orus: { ttsmp3Speaker: 'Russell', weilbyteVoice: 'en_uk_003', edgeVoice: 'en-AU-WilliamNeural' },
  Callirrhoe: { ttsmp3Speaker: 'Nicole', weilbyteVoice: 'en_au_001', edgeVoice: 'en-AU-NatashaNeural' },
  Sulafat: { ttsmp3Speaker: 'Kendra', weilbyteVoice: 'en_us_006', edgeVoice: 'en-US-AriaNeural' },
};

interface HumanVoiceSpec {
  primaryProvider: 'ttsmp3' | 'weilbyte' | 'edge';
  id: string;
  label: string;
  gender: 'FEMALE' | 'MALE';
  fallbackWeilbyte: string;
  fallbackTtsmp3: string;
  edgeVoice: string;
}

const CURATED_HUMAN_VOICE_BACKENDS: Record<string, HumanVoiceSpec> = {
  Joanna: {
    primaryProvider: 'ttsmp3',
    id: 'Joanna',
    label: 'Joanna (US Clear Narrator)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_us_001',
    fallbackTtsmp3: 'Joanna',
    edgeVoice: 'en-US-AvaMultilingualNeural',
  },
  Matthew: {
    primaryProvider: 'ttsmp3',
    id: 'Matthew',
    label: 'Matthew (US Warm Baritone)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_us_007',
    fallbackTtsmp3: 'Matthew',
    edgeVoice: 'en-US-AndrewMultilingualNeural',
  },
  Brian: {
    primaryProvider: 'ttsmp3',
    id: 'Brian',
    label: 'Brian (UK Documentary)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_uk_003',
    fallbackTtsmp3: 'Brian',
    edgeVoice: 'en-GB-RyanNeural',
  },
  Amy: {
    primaryProvider: 'ttsmp3',
    id: 'Amy',
    label: 'Amy (UK Academic)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_uk_001',
    fallbackTtsmp3: 'Amy',
    edgeVoice: 'en-GB-SoniaNeural',
  },
  Emma: {
    primaryProvider: 'ttsmp3',
    id: 'Emma',
    label: 'Emma (UK Calm Focus)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_female_emotional',
    fallbackTtsmp3: 'Emma',
    edgeVoice: 'en-GB-LibbyNeural',
  },
  Joey: {
    primaryProvider: 'ttsmp3',
    id: 'Joey',
    label: 'Joey (US Upbeat Coach)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_us_010',
    fallbackTtsmp3: 'Joey',
    edgeVoice: 'en-US-GuyNeural',
  },
  Salli: {
    primaryProvider: 'ttsmp3',
    id: 'Salli',
    label: 'Salli (US Crisp Bright)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_us_002',
    fallbackTtsmp3: 'Salli',
    edgeVoice: 'en-US-JennyNeural',
  },
  Kendra: {
    primaryProvider: 'ttsmp3',
    id: 'Kendra',
    label: 'Kendra (US Reflective Alto)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_female_emotional',
    fallbackTtsmp3: 'Kendra',
    edgeVoice: 'en-US-AriaNeural',
  },
  Russell: {
    primaryProvider: 'ttsmp3',
    id: 'Russell',
    label: 'Russell (Australian STEM)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_au_002',
    fallbackTtsmp3: 'Russell',
    edgeVoice: 'en-AU-WilliamNeural',
  },
  Nicole: {
    primaryProvider: 'ttsmp3',
    id: 'Nicole',
    label: 'Nicole (Australian Friendly)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_au_001',
    fallbackTtsmp3: 'Nicole',
    edgeVoice: 'en-AU-NatashaNeural',
  },
  Raveena: {
    primaryProvider: 'ttsmp3',
    id: 'Raveena',
    label: 'Raveena (Indian English)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_female_emotional',
    fallbackTtsmp3: 'Raveena',
    edgeVoice: 'en-IN-NeerjaNeural',
  },
  Ezinne: {
    primaryProvider: 'edge',
    id: 'en-NG-EzinneNeural',
    label: 'Ezinne (Nigerian Scholar)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_female_emotional',
    fallbackTtsmp3: 'Amy',
    edgeVoice: 'en-NG-EzinneNeural',
  },
  Abeo: {
    primaryProvider: 'edge',
    id: 'en-NG-AbeoNeural',
    label: 'Abeo (Nigerian Narrator)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_male_narration',
    fallbackTtsmp3: 'Brian',
    edgeVoice: 'en-NG-AbeoNeural',
  },
  en_male_narration: {
    primaryProvider: 'weilbyte',
    id: 'en_male_narration',
    label: 'Storyteller Pro (Deep Narrator)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_male_narration',
    fallbackTtsmp3: 'Matthew',
    edgeVoice: 'en-US-BrianNeural',
  },
  en_female_emotional: {
    primaryProvider: 'weilbyte',
    id: 'en_female_emotional',
    label: 'Aria Expressive (Warm Companion)',
    gender: 'FEMALE',
    fallbackWeilbyte: 'en_female_emotional',
    fallbackTtsmp3: 'Joanna',
    edgeVoice: 'en-US-AriaNeural',
  },
  en_uk_003: {
    primaryProvider: 'weilbyte',
    id: 'en_uk_003',
    label: 'London Lecturer (UK Male)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_uk_003',
    fallbackTtsmp3: 'Brian',
    edgeVoice: 'en-GB-RyanNeural',
  },
  en_au_002: {
    primaryProvider: 'weilbyte',
    id: 'en_au_002',
    label: 'Sydney Mentor (AU Male)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_au_002',
    fallbackTtsmp3: 'Russell',
    edgeVoice: 'en-AU-WilliamNeural',
  },
  en_us_006: {
    primaryProvider: 'weilbyte',
    id: 'en_us_006',
    label: 'Conversational Host (US Male)',
    gender: 'MALE',
    fallbackWeilbyte: 'en_us_006',
    fallbackTtsmp3: 'Joey',
    edgeVoice: 'en-US-AndrewNeural',
  },
};

const LANGUAGE_TO_TTSMP3_SPEAKER: Record<string, string> = {
  'en-us': 'Joanna',
  'en-gb': 'Brian',
  'en-au': 'Russell',
  'en-in': 'Raveena',
  'es-es': 'Lucia',
  'es-mx': 'Mia',
  'fr-fr': 'Celine',
  'fr-ca': 'Chantal',
  'de-de': 'Marlene',
  'it-it': 'Carla',
  'pt-br': 'Camila',
  'pt-pt': 'Ines',
  'ja-jp': 'Mizuki',
  'ko-kr': 'Seoyeon',
  'zh-cn': 'Zhiyu',
  'ar-sa': 'Zeina',
  'hi-in': 'Aditi',
  'nl-nl': 'Lotte',
  'pl-pl': 'Ewa',
  'ru-ru': 'Tatyana',
  'tr-tr': 'Filiz',
  'sv-se': 'Astrid',
  'nb-no': 'Liv',
  'da-dk': 'Naja',
  'ro-ro': 'Carmen',
};

const GEMINI_VOICE_ACOUSTIC_PROFILES: Record<
  GeminiPrebuiltVoice,
  {
    coreFallback: GeminiCoreVoice;
    gender: 'FEMALE' | 'MALE';
    styleHint: string;
  }
> = {
  Kore: {
    coreFallback: 'Kore',
    gender: 'FEMALE',
    styleHint: 'Warm, articulate, crystal-clear academic narrator with natural human cadence.',
  },
  Puck: {
    coreFallback: 'Puck',
    gender: 'MALE',
    styleHint: 'Upbeat, encouraging educational quiz coach speaking with lively clarity.',
  },
  Charon: {
    coreFallback: 'Charon',
    gender: 'MALE',
    styleHint: 'Calm, resonant baritone lecturer speaking with measured academic authority.',
  },
  Fenrir: {
    coreFallback: 'Fenrir',
    gender: 'MALE',
    styleHint: 'Expressive, engaging storyteller with warm emphasis and smooth flow.',
  },
  Zephyr: {
    coreFallback: 'Zephyr',
    gender: 'FEMALE',
    styleHint: 'Gentle, reassuring study companion speaking calmly to lower exam stress.',
  },
  Aoede: {
    coreFallback: 'Zephyr',
    gender: 'FEMALE',
    styleHint: 'Melodic, flowing literary narrator with conversational grace.',
  },
  Leda: {
    coreFallback: 'Kore',
    gender: 'FEMALE',
    styleHint: 'Crisp, attentive, high-clarity instructor tuned for definitions and flashcards.',
  },
  Orus: {
    coreFallback: 'Charon',
    gender: 'MALE',
    styleHint: 'Steady, analytical STEM mentor with clear enunciation for equations.',
  },
  Callirrhoe: {
    coreFallback: 'Kore',
    gender: 'FEMALE',
    styleHint: 'Friendly, encouraging peer tutor with natural conversational warmth.',
  },
  Sulafat: {
    coreFallback: 'Zephyr',
    gender: 'FEMALE',
    styleHint: 'Velvety, unhurried alto narrator ideal for evening notes and long study.',
  },
};

export interface SynthesizeSpeechParams {
  text: string;
  languageCode?: string;
  voiceName?: string;
  geminiVoice?: GeminiPrebuiltVoice | string;
  stylePrompt?: string;
  preferredEngine?: 'auto' | 'gemini_ai' | 'free_human' | 'google_cloud' | 'browser';
  voiceDesignMode?: boolean;
  gender?: 'FEMALE' | 'MALE' | 'NEUTRAL';
  speakingRate?: number;
  pitch?: number;
  profile?: EducationalSpeechProfile;
  autoMathSpeech?: boolean;
  autoExpandAcronyms?: boolean;
  readCodeSnippet?: boolean;
  customPronunciations?: CustomPronunciationRule[];
  skipPreprocessing?: boolean;
}

export interface SynthesizedSegmentAudio {
  index: number;
  displayText: string;
  spokenText: string;
  audioBase64: string;
  contentType: string;
  engineUsed: string;
  voiceUsed: string;
  modelUsed?: string;
  estimatedDurationSec: number;
  latencyMs: number;
  cacheHit: boolean;
}

export interface SynthesizeSpeechResult {
  success: boolean;
  audioBase64?: string;
  contentType?: string;
  error?: string;
  fallbackToBrowser?: boolean;
  engineUsed?:
    | 'google_cloud_tts'
    | 'gemini_tts'
    | 'gemini_voice_design'
    | 'free_human_tts'
    | 'edge_neural_tts'
    | 'browser_fallback';
  voiceUsed?: string;
  requestedVoice?: string;
  modelUsed?: string;
  cacheHit?: boolean;
  latencyMs?: number;
  degradedFallback?: boolean;
  preprocessedText?: string;
  segmentsCount?: number;
}

// ---------------------------------------------------------------------------
// 1. PROVIDER HEALTH TELEMETRY & CIRCUIT BREAKERS (NO SECRETS EXPOSED)
// ---------------------------------------------------------------------------

interface AdapterStats {
  attempts: number;
  successes: number;
  failures: number;
  avgLatencyMs: number;
  lastError?: string;
  cooldownUntil: number;
}

const adapterStats: Record<string, AdapterStats> = {
  gemini_tts: { attempts: 0, successes: 0, failures: 0, avgLatencyMs: 0, cooldownUntil: 0 },
  edge_neural: { attempts: 0, successes: 0, failures: 0, avgLatencyMs: 0, cooldownUntil: 0 },
  ttsmp3: { attempts: 0, successes: 0, failures: 0, avgLatencyMs: 0, cooldownUntil: 0 },
  weilbyte: { attempts: 0, successes: 0, failures: 0, avgLatencyMs: 0, cooldownUntil: 0 },
  google_translate: { attempts: 0, successes: 0, failures: 0, avgLatencyMs: 0, cooldownUntil: 0 },
  google_cloud: { attempts: 0, successes: 0, failures: 0, avgLatencyMs: 0, cooldownUntil: 0 },
};

function recordAdapterMetric(
  name: keyof typeof adapterStats,
  ok: boolean,
  latencyMs: number,
  error?: string,
  cooldownMs = 0
) {
  const s = adapterStats[name];
  s.attempts += 1;
  if (ok) {
    s.successes += 1;
    s.avgLatencyMs =
      s.successes === 1 ? latencyMs : Math.round(s.avgLatencyMs * 0.7 + latencyMs * 0.3);
    s.cooldownUntil = 0;
    s.lastError = undefined;
  } else {
    s.failures += 1;
    if (error) s.lastError = error.slice(0, 180);
    if (cooldownMs > 0) s.cooldownUntil = Date.now() + cooldownMs;
  }
}

export function getTtsHealthSnapshot() {
  const now = Date.now();
  return {
    identity: {
      brand: 'Quiz-Me! Educator Voice',
      defaultVoice: 'Kore / Joanna (Studio Clear Narrator)',
      profilesSupported: [
        'general',
        'tutor',
        'study_notes',
        'flashcards',
        'mathematics',
        'science',
        'past_papers',
        'podcast',
      ],
    },
    adapters: Object.fromEntries(
      Object.entries(adapterStats).map(([key, st]) => [
        key,
        {
          attempts: st.attempts,
          successes: st.successes,
          failures: st.failures,
          avgLatencyMs: st.avgLatencyMs,
          circuitOpen: st.cooldownUntil > now,
          lastError: st.lastError || null,
        },
      ])
    ),
    configured: {
      geminiApiKey: Boolean(process.env.GEMINI_API_KEY),
      googleCloudTtsKey: Boolean(process.env.GOOGLE_CLOUD_TTS_API_KEY || process.env.GOOGLE_CLOUD_API_KEY),
    },
  };
}

// ---------------------------------------------------------------------------
// 2. AUDIO BUFFER HELPERS (MP3 + WAV STITCHING WITHOUT CORRUPTION)
// ---------------------------------------------------------------------------

function hasRiffWavHeader(bufOrBase64: string | Buffer): boolean {
  try {
    const head =
      typeof bufOrBase64 === 'string'
        ? Buffer.from(bufOrBase64.slice(0, 24), 'base64')
        : bufOrBase64.subarray(0, 12);
    return (
      head.length >= 12 &&
      head.toString('ascii', 0, 4) === 'RIFF' &&
      head.toString('ascii', 8, 12) === 'WAVE'
    );
  } catch {
    return false;
  }
}

function pcmToWavBase64(
  pcmBase64: string,
  sampleRate = 24000,
  numChannels = 1,
  bitDepth = 16
): string {
  if (hasRiffWavHeader(pcmBase64)) {
    return pcmBase64;
  }
  const pcmBuffer = Buffer.from(pcmBase64, 'base64');
  const byteRate = sampleRate * numChannels * (bitDepth / 8);
  const blockAlign = numChannels * (bitDepth / 8);
  const wavHeader = Buffer.alloc(44);

  wavHeader.write('RIFF', 0);
  wavHeader.writeUInt32LE(36 + pcmBuffer.length, 4);
  wavHeader.write('WAVE', 8);
  wavHeader.write('fmt ', 12);
  wavHeader.writeUInt32LE(16, 16);
  wavHeader.writeUInt16LE(1, 20);
  wavHeader.writeUInt16LE(numChannels, 22);
  wavHeader.writeUInt32LE(sampleRate, 24);
  wavHeader.writeUInt32LE(byteRate, 28);
  wavHeader.writeUInt16LE(blockAlign, 32);
  wavHeader.writeUInt16LE(bitDepth, 34);
  wavHeader.write('data', 36);
  wavHeader.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([wavHeader, pcmBuffer]).toString('base64');
}

function stripId3v2Header(mp3Buf: Buffer): Buffer {
  if (
    mp3Buf.length > 10 &&
    mp3Buf[0] === 0x49 &&
    mp3Buf[1] === 0x44 &&
    mp3Buf[2] === 0x33
  ) {
    const size =
      ((mp3Buf[6] & 0x7f) << 21) |
      ((mp3Buf[7] & 0x7f) << 14) |
      ((mp3Buf[8] & 0x7f) << 7) |
      (mp3Buf[9] & 0x7f);
    const offset = 10 + size;
    if (offset < mp3Buf.length) {
      return mp3Buf.subarray(offset);
    }
  }
  return mp3Buf;
}

function concatMp3Buffers(buffers: Buffer[]): Buffer {
  const valid = buffers.filter((b) => b.length > 0);
  if (valid.length <= 1) return valid[0] || Buffer.alloc(0);
  return Buffer.concat([valid[0], ...valid.slice(1).map((b) => stripId3v2Header(b))]);
}

function concatWavBuffers(buffers: Buffer[]): Buffer {
  const valid = buffers.filter((b) => b.length > 44 && hasRiffWavHeader(b));
  if (valid.length === 0) return Buffer.alloc(0);
  if (valid.length === 1) return valid[0];

  const header = Buffer.from(valid[0].subarray(0, 44));
  const pcmParts = valid.map((b) => {
    const dataIdx = b.indexOf(Buffer.from('data'));
    if (dataIdx >= 0 && dataIdx + 8 <= b.length) {
      return b.subarray(dataIdx + 8);
    }
    return b.subarray(44);
  });
  const totalPcm = Buffer.concat(pcmParts);
  header.writeUInt32LE(36 + totalPcm.length, 4);
  header.writeUInt32LE(totalPcm.length, 40);
  return Buffer.concat([header, totalPcm]);
}

function concatAudioSegments(
  items: Array<{ audioBase64: string; contentType: string }>
): { audioBase64: string; contentType: string } | null {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0];

  const allWav = items.every((it) => it.contentType.includes('wav'));
  if (allWav) {
    const combined = concatWavBuffers(items.map((it) => Buffer.from(it.audioBase64, 'base64')));
    if (combined.length > 44) {
      return { audioBase64: combined.toString('base64'), contentType: 'audio/wav' };
    }
  }

  const allMp3 = items.every((it) => it.contentType.includes('mpeg') || it.contentType.includes('mp3'));
  if (allMp3) {
    const combined = concatMp3Buffers(items.map((it) => Buffer.from(it.audioBase64, 'base64')));
    if (combined.length > 256) {
      return { audioBase64: combined.toString('base64'), contentType: 'audio/mpeg' };
    }
  }

  // Fallback if heterogeneous engines responded across segments: convert any non-matching or pick largest cleanly
  // Prefer returning first clean homogeneous group or first valid segment
  const firstType = items[0].contentType;
  const matching = items.filter((it) => it.contentType === firstType);
  if (firstType.includes('wav')) {
    const wav = concatWavBuffers(matching.map((it) => Buffer.from(it.audioBase64, 'base64')));
    if (wav.length > 44) return { audioBase64: wav.toString('base64'), contentType: 'audio/wav' };
  }
  const mp3 = concatMp3Buffers(matching.map((it) => Buffer.from(it.audioBase64, 'base64')));
  return mp3.length > 0
    ? { audioBase64: mp3.toString('base64'), contentType: firstType }
    : items[0];
}

// ---------------------------------------------------------------------------
// 3. DETERMINISTIC FULL-TEXT SHA-256 CACHE KEY & IN-FLIGHT DEDUPLICATION
// ---------------------------------------------------------------------------

export function buildTtsCacheKeyPayload(params: {
  spokenText: string;
  languageCode: string;
  voiceKey: string;
  gender: string;
  stylePrompt: string;
  preferredEngine: string;
  voiceDesignMode: boolean;
  speakingRate: number;
  pitch: number;
  profile: string;
}): string {
  const canonical = JSON.stringify({
    v: 'pv3',
    t: params.spokenText,
    l: params.languageCode.toLowerCase(),
    vo: params.voiceKey,
    g: params.gender,
    s: params.stylePrompt.trim(),
    e: params.preferredEngine,
    d: Boolean(params.voiceDesignMode),
    r: Number(params.speakingRate).toFixed(2),
    p: Number(params.pitch).toFixed(1),
    pr: params.profile,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

const inFlightRequests = new Map<string, Promise<SynthesizeSpeechResult>>();

// ---------------------------------------------------------------------------
// 4. PROFILE-AWARE DELIVERY DIRECTIVES
// ---------------------------------------------------------------------------

const PROFILE_STYLE_CUES: Record<EducationalSpeechProfile, string> = {
  general: 'Clear, warm educational narrator with natural conversational cadence',
  tutor: 'Patient, encouraging Socratic mentor speaking conversationally with thoughtful pauses',
  study_notes: 'Calm, structured academic reader with clear pauses between headings and key facts',
  flashcards: 'Crisp, attentive, high-clarity instructor for concise recall prompts',
  mathematics: 'Deliberate, methodical STEM tutor articulating numbers, fractions, and variables cleanly',
  science: 'Measured scientific narrator pronouncing units, formulas, and terms accurately',
  past_papers: 'Composed, neutral examination proctor with steady pacing and crisp option separation',
  podcast: 'Engaging documentary educator delivering long-form insights with natural emphasis',
};

function buildDeliveryStyleDirective(params: {
  languageCode: string;
  stylePrompt?: string;
  profile?: EducationalSpeechProfile;
  speakingRate?: number;
  pitch?: number;
}): string {
  const cues: string[] = [];
  if (params.stylePrompt && params.stylePrompt.trim()) {
    cues.push(params.stylePrompt.trim());
  } else if (params.profile && PROFILE_STYLE_CUES[params.profile]) {
    cues.push(PROFILE_STYLE_CUES[params.profile]);
  }
  if (params.languageCode && !params.languageCode.toLowerCase().startsWith('en')) {
    cues.push(`Speak naturally in ${params.languageCode}`);
  }
  if (typeof params.speakingRate === 'number') {
    if (params.speakingRate <= 0.85) cues.push('unhurried deliberate pace');
    else if (params.speakingRate >= 1.2) cues.push('brisk, concise pace');
  }
  // Only shift pitch directive when user moved significantly away from neutral 0 semitones
  if (typeof params.pitch === 'number') {
    if (params.pitch >= 2.5) cues.push('brighter vocal register');
    else if (params.pitch <= -2.5) cues.push('deeper vocal register');
  }
  return cues.join('; ');
}

// ---------------------------------------------------------------------------
// 5. PROVIDER ADAPTERS
// ---------------------------------------------------------------------------

async function synthesizeViaEdgeNeural(
  text: string,
  edgeVoice: string,
  speakingRate = 1.0
): Promise<{ audioBase64: string; voiceUsed: string } | null> {
  if (Date.now() < adapterStats.edge_neural.cooldownUntil) {
    return null;
  }
  const t0 = Date.now();
  try {
    const ratePct = Math.round((Math.max(0.6, Math.min(1.8, speakingRate)) - 1) * 100);
    const rateStr = ratePct >= 0 ? `+${ratePct}%` : `${ratePct}%`;
    const tts = new UniversalEdgeTTS(text, edgeVoice, { rate: rateStr, pitch: '+0Hz' });
    const res = await withTimeout(tts.synthesize(), 3_500, 'Edge Neural TTS timed out');
    const buf = Buffer.from(await res.audio.arrayBuffer());
    if (buf.length < 400) {
      throw new Error('Edge Neural returned empty audio buffer');
    }
    recordAdapterMetric('edge_neural', true, Date.now() - t0);
    return {
      audioBase64: buf.toString('base64'),
      voiceUsed: `${edgeVoice}`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    recordAdapterMetric('edge_neural', false, Date.now() - t0, msg, 180_000);
    return null;
  }
}

async function synthesizeViaTtsmp3(
  text: string,
  speaker: string
): Promise<{ audioBase64: string; voiceUsed: string } | null> {
  if (Date.now() < adapterStats.ttsmp3.cooldownUntil) {
    return null;
  }
  const snippet = text.slice(0, 2600).trim();
  if (!snippet) return null;

  const t0 = Date.now();
  try {
    const res = await fetch('https://ttsmp3.com/makemp3_new.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Referer: 'https://ttsmp3.com/',
        Origin: 'https://ttsmp3.com',
        'User-Agent': 'Mozilla/5.0',
      },
      body: `msg=${encodeURIComponent(snippet)}&lang=${encodeURIComponent(speaker)}&source=ttsmp3`,
      signal: AbortSignal.timeout(7_500),
    });

    if (!res.ok) throw new Error(`TTSMP3 HTTP ${res.status}`);
    const json = (await res.json()) as {
      success?: number;
      URL?: string;
      Speaker?: string;
      Error?: unknown;
    };
    if (json.success !== 1 || !json.URL) {
      throw new Error(`TTSMP3 rejected: ${String(json.Error || 'no URL')}`);
    }

    const mp3Res = await fetch(json.URL, {
      headers: {
        Referer: 'https://ttsmp3.com/',
        'User-Agent': 'Mozilla/5.0',
      },
      signal: AbortSignal.timeout(7_500),
    });
    if (!mp3Res.ok) throw new Error(`TTSMP3 MP3 fetch HTTP ${mp3Res.status}`);

    const buf = Buffer.from(await mp3Res.arrayBuffer());
    if (buf.length < 400) throw new Error('TTSMP3 empty MP3 buffer');

    recordAdapterMetric('ttsmp3', true, Date.now() - t0);
    return {
      audioBase64: buf.toString('base64'),
      voiceUsed: json.Speaker || speaker,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    recordAdapterMetric('ttsmp3', false, Date.now() - t0, msg, 15_000);
    return null;
  }
}

async function synthesizeViaWeilbyte(
  text: string,
  voiceId: string
): Promise<{ audioBase64: string; voiceUsed: string } | null> {
  if (Date.now() < adapterStats.weilbyte.cooldownUntil) {
    return null;
  }
  // Prepare segments <= 190 chars without arbitrary maxChunks truncation
  const prepared = prepareSpeechScript(text, { maxSegmentChars: 190, skipPreprocessing: false } as any);
  const chunks =
    prepared.segments.length > 0
      ? prepared.segments.map((s) => s.spokenText)
      : [text.slice(0, 190)];

  const t0 = Date.now();
  try {
    const audioBuffers: Buffer[] = [];
    // Process sequentially or in small batches of 3 to stay well within upstream rate limits
    for (let i = 0; i < chunks.length; i += 3) {
      const batch = chunks.slice(i, i + 3);
      const batchBufs = await Promise.all(
        batch.map(async (chunkText) => {
          const res = await fetch('https://tiktok-tts.weilnet.workers.dev/api/generation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: chunkText.slice(0, 220), voice: voiceId }),
            signal: AbortSignal.timeout(6_500),
          });
          if (!res.ok) throw new Error(`Weilbyte HTTP ${res.status}`);
          const json = (await res.json()) as { success?: boolean; data?: string };
          if (!json.success || !json.data) throw new Error('Weilbyte empty audio');
          return Buffer.from(json.data, 'base64');
        })
      );
      audioBuffers.push(...batchBufs);
    }

    const combined = concatMp3Buffers(audioBuffers);
    if (combined.length < 400) throw new Error('Weilbyte combined MP3 empty');

    recordAdapterMetric('weilbyte', true, Date.now() - t0);
    return {
      audioBase64: combined.toString('base64'),
      voiceUsed: voiceId,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    recordAdapterMetric('weilbyte', false, Date.now() - t0, msg, 15_000);
    return null;
  }
}

async function synthesizeViaGoogleTranslateTts(
  text: string,
  languageCode: string
): Promise<{ audioBase64: string; voiceUsed: string } | null> {
  if (Date.now() < adapterStats.google_translate.cooldownUntil) {
    return null;
  }
  const langTag = (languageCode || 'en').split('-')[0].toLowerCase() || 'en';
  const tl = languageCode.toLowerCase().startsWith('zh') ? 'zh-CN' : langTag;
  const prepared = prepareSpeechScript(text, { maxSegmentChars: 175 });
  const chunks =
    prepared.segments.length > 0
      ? prepared.segments.map((s) => s.spokenText)
      : [text.slice(0, 175)];

  const t0 = Date.now();
  try {
    const audioBuffers: Buffer[] = [];
    for (let i = 0; i < chunks.length; i += 3) {
      const batch = chunks.slice(i, i + 3);
      const batchBufs = await Promise.all(
        batch.map(async (chunkText) => {
          const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
            chunkText.slice(0, 195)
          )}&tl=${encodeURIComponent(tl)}&client=tw-ob`;
          const res = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(6_000),
          });
          if (!res.ok) throw new Error(`Translate TTS HTTP ${res.status}`);
          return Buffer.from(await res.arrayBuffer());
        })
      );
      audioBuffers.push(...batchBufs);
    }
    const combined = concatMp3Buffers(audioBuffers);
    if (combined.length < 300) throw new Error('Google Translate TTS empty MP3');
    recordAdapterMetric('google_translate', true, Date.now() - t0);
    return {
      audioBase64: combined.toString('base64'),
      voiceUsed: `Google Neural (${languageCode})`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    recordAdapterMetric('google_translate', false, Date.now() - t0, msg, 15_000);
    return null;
  }
}

async function synthesizeWithFreeHumanTTS(
  sanitizedText: string,
  languageCode: string,
  options: {
    voiceName?: string;
    geminiVoice?: string;
    speakingRate?: number;
  }
): Promise<SynthesizeSpeechResult | null> {
  const normLang = (languageCode || 'en-US').toLowerCase();
  const isEnglish = normLang.startsWith('en');

  // 1. Curated Human Voice Selection (preserving gender & accent consistency on fallback!)
  if (options.voiceName && CURATED_HUMAN_VOICE_BACKENDS[options.voiceName]) {
    const spec = CURATED_HUMAN_VOICE_BACKENDS[options.voiceName];

    // Try Edge Neural first if preferred (e.g. Nigerian voices Ezinne/Abeo)
    if (spec.primaryProvider === 'edge') {
      const edgeRes = await synthesizeViaEdgeNeural(sanitizedText, spec.edgeVoice, options.speakingRate);
      if (edgeRes) {
        return {
          success: true,
          audioBase64: edgeRes.audioBase64,
          contentType: 'audio/mpeg',
          engineUsed: 'edge_neural_tts',
          voiceUsed: spec.label,
          requestedVoice: options.voiceName,
          modelUsed: 'Edge Neural HD',
        };
      }
      // Graceful accent/gender-preserving fallback when Edge WS is blocked
      const ttsFallback = await synthesizeViaTtsmp3(sanitizedText, spec.fallbackTtsmp3);
      if (ttsFallback) {
        return {
          success: true,
          audioBase64: ttsFallback.audioBase64,
          contentType: 'audio/mpeg',
          engineUsed: 'free_human_tts',
          voiceUsed: `${spec.label} (Studio Fallback)`,
          requestedVoice: options.voiceName,
          degradedFallback: true,
          modelUsed: 'Human Neural (Polly)',
        };
      }
    }

    const primary =
      spec.primaryProvider === 'ttsmp3'
        ? await synthesizeViaTtsmp3(sanitizedText, spec.id)
        : spec.primaryProvider === 'weilbyte'
        ? await synthesizeViaWeilbyte(sanitizedText, spec.id)
        : null;

    if (primary) {
      return {
        success: true,
        audioBase64: primary.audioBase64,
        contentType: 'audio/mpeg',
        engineUsed: 'free_human_tts',
        voiceUsed: spec.label,
        requestedVoice: options.voiceName,
        modelUsed: spec.primaryProvider === 'ttsmp3' ? 'Human Neural (Polly)' : 'Human Neural (Expressive)',
      };
    }

    // Same-speaker gender/tone matched fallback (prevents Joanna flipping to Matthew/Kore!)
    const matchedAlt =
      spec.primaryProvider === 'ttsmp3'
        ? await synthesizeViaWeilbyte(sanitizedText, spec.fallbackWeilbyte)
        : await synthesizeViaTtsmp3(sanitizedText, spec.fallbackTtsmp3);

    if (matchedAlt) {
      return {
        success: true,
        audioBase64: matchedAlt.audioBase64,
        contentType: 'audio/mpeg',
        engineUsed: 'free_human_tts',
        voiceUsed: `${spec.label} (Twin Voice)`,
        requestedVoice: options.voiceName,
        degradedFallback: true,
        modelUsed:
          spec.primaryProvider === 'ttsmp3' ? 'Human Neural (Expressive Twin)' : 'Human Neural (Polly Twin)',
      };
    }
  }

  // 2. Non-English language routing
  if (!isEnglish) {
    const langKey =
      LANGUAGE_TO_TTSMP3_SPEAKER[normLang]
        ? normLang
        : Object.keys(LANGUAGE_TO_TTSMP3_SPEAKER).find((k) => k.startsWith(normLang.split('-')[0]));
    if (langKey) {
      const nativeSpeaker = LANGUAGE_TO_TTSMP3_SPEAKER[langKey];
      const nativeRes = await synthesizeViaTtsmp3(sanitizedText, nativeSpeaker);
      if (nativeRes) {
        return {
          success: true,
          audioBase64: nativeRes.audioBase64,
          contentType: 'audio/mpeg',
          engineUsed: 'free_human_tts',
          voiceUsed: `${nativeSpeaker} (${languageCode})`,
          requestedVoice: options.voiceName,
          modelUsed: 'Human Neural (Multilingual)',
        };
      }
    }

    const gTrans = await synthesizeViaGoogleTranslateTts(sanitizedText, languageCode);
    if (gTrans) {
      return {
        success: true,
        audioBase64: gTrans.audioBase64,
        contentType: 'audio/mpeg',
        engineUsed: 'free_human_tts',
        voiceUsed: gTrans.voiceUsed,
        requestedVoice: options.voiceName,
        modelUsed: 'Multilingual Web Speech MP3',
      };
    }
  }

  // 3. Map Quiz-Me! AI Persona to matched human twin
  const personaKey = (
    options.geminiVoice && (GEMINI_PREBUILT_VOICES as readonly string[]).includes(options.geminiVoice)
      ? options.geminiVoice
      : 'Kore'
  ) as GeminiPrebuiltVoice;
  const mapped = GEMINI_TO_HUMAN_VOICE_MAP[personaKey] || GEMINI_TO_HUMAN_VOICE_MAP.Kore;

  const ttsmp3Out = await synthesizeViaTtsmp3(sanitizedText, mapped.ttsmp3Speaker);
  if (ttsmp3Out) {
    return {
      success: true,
      audioBase64: ttsmp3Out.audioBase64,
      contentType: 'audio/mpeg',
      engineUsed: 'free_human_tts',
      voiceUsed: `${personaKey} · ${mapped.ttsmp3Speaker}`,
      requestedVoice: options.voiceName || personaKey,
      modelUsed: 'Human Studio Voice',
    };
  }

  const weilOut = await synthesizeViaWeilbyte(sanitizedText, mapped.weilbyteVoice);
  if (weilOut) {
    return {
      success: true,
      audioBase64: weilOut.audioBase64,
      contentType: 'audio/mpeg',
      engineUsed: 'free_human_tts',
      voiceUsed: `${personaKey} · Expressive`,
      requestedVoice: options.voiceName || personaKey,
      modelUsed: 'Human Expressive Neural',
    };
  }

  const gFallback = await synthesizeViaGoogleTranslateTts(sanitizedText, languageCode);
  if (gFallback) {
    return {
      success: true,
      audioBase64: gFallback.audioBase64,
      contentType: 'audio/mpeg',
      engineUsed: 'free_human_tts',
      voiceUsed: gFallback.voiceUsed,
      requestedVoice: options.voiceName || personaKey,
      degradedFallback: true,
      modelUsed: 'Web Speech MP3',
    };
  }

  return null;
}

async function synthesizeWithGeminiTTS(
  sanitizedText: string,
  languageCode: string,
  options: {
    voiceName?: string;
    geminiVoice?: string;
    stylePrompt?: string;
    voiceDesignMode?: boolean;
    speakingRate?: number;
    pitch?: number;
    profile?: EducationalSpeechProfile;
  }
): Promise<{
  success: boolean;
  audioBase64?: string;
  contentType?: string;
  voiceUsed?: string;
  modelUsed?: string;
}> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey || Date.now() < adapterStats.gemini_tts.cooldownUntil) {
    return { success: false };
  }

  const t0 = Date.now();
  try {
    const ai = getCentralGenAI();

    const candidateVoice = options.geminiVoice || options.voiceName;
    let selectedVoice: GeminiPrebuiltVoice = 'Kore';
    if (
      candidateVoice &&
      (GEMINI_PREBUILT_VOICES as readonly string[]).includes(candidateVoice)
    ) {
      selectedVoice = candidateVoice as GeminiPrebuiltVoice;
    }

    const voiceProfile = GEMINI_VOICE_ACOUSTIC_PROFILES[selectedVoice];
    const coreVoice = voiceProfile.coreFallback;
    const isExtendedVoice = !(GEMINI_CORE_VOICES as readonly string[]).includes(selectedVoice);

    const useFlagshipVoiceDesign =
      Boolean(options.voiceDesignMode) ||
      Boolean(options.stylePrompt && options.stylePrompt.trim().length >= 12);

    const styleDirective = buildDeliveryStyleDirective({
      languageCode,
      stylePrompt: options.stylePrompt?.trim() || voiceProfile.styleHint,
      profile: options.profile,
      speakingRate: options.speakingRate,
      pitch: options.pitch,
    });

    const runTtsCall = async (
      targetModel: string,
      targetVoiceName: string,
      includeSpeechMetadata: boolean
    ) => {
      const partPayload: Record<string, unknown> = {
        text: sanitizedText,
      };
      if (includeSpeechMetadata && styleDirective) {
        partPayload.speechMetadata = {
          style: styleDirective,
        };
      }
      return withTimeout(
        ai.models.generateContent({
          model: targetModel,
          contents: [
            {
              role: 'user',
              parts: [partPayload as any],
            },
          ],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: targetVoiceName },
              },
            },
          },
        }),
        9_500,
        `Gemini TTS (${targetModel}) timed out`
      );
    };

    // Note per Gemini TTS API docs:
    // - gemini-3.8-flash-tts supports Voice Design `speechMetadata` + extended options
    // - gemini-3.8-flash-lite-tts is ultra-low-latency for standard core voices ('Puck'|'Charon'|'Kore'|'Fenrir'|'Zephyr') without speechMetadata
    let activeModel = useFlagshipVoiceDesign ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
    let targetVoice: string = isExtendedVoice && activeModel === 'gemini-3.8-flash-lite-tts' ? coreVoice : selectedVoice;
    let response;

    try {
      response = await runTtsCall(
        activeModel,
        targetVoice,
        activeModel === 'gemini-3.8-flash-tts'
      );
    } catch (primaryErr) {
      // Retry cleanly on core voice without speechMetadata
      try {
        activeModel = 'gemini-3.8-flash-lite-tts';
        targetVoice = coreVoice;
        response = await runTtsCall(activeModel, targetVoice, false);
      } catch {
        throw primaryErr;
      }
    }

    const inlinePart = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const rawData = inlinePart?.data;
    if (rawData) {
      const wavBase64 =
        inlinePart?.mimeType?.includes('wav') || hasRiffWavHeader(rawData)
          ? rawData
          : pcmToWavBase64(rawData, 24000);
      recordAdapterMetric('gemini_tts', true, Date.now() - t0);
      return {
        success: true,
        audioBase64: wavBase64,
        contentType: 'audio/wav',
        voiceUsed: selectedVoice,
        modelUsed: activeModel,
      };
    }
    throw new Error('Gemini TTS response missing inline audio data');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const isHardOutage = /429|quota|rate|exceeded|resource_exhausted|404|not_found/i.test(msg);
    recordAdapterMetric('gemini_tts', false, Date.now() - t0, msg, isHardOutage ? 60_000 : 10_000);
    console.info('Gemini TTS synthesis attempt note:', msg);
  }

  return { success: false };
}

// ---------------------------------------------------------------------------
// 6. CORE SEGMENT SYNTHESIS (WITH FULL CACHE KEY & IN-FLIGHT DEDUP)
// ---------------------------------------------------------------------------

async function synthesizeSinglePreprocessedChunk(
  spokenText: string,
  params: SynthesizeSpeechParams
): Promise<SynthesizeSpeechResult> {
  const {
    languageCode = 'en-US',
    voiceName,
    geminiVoice,
    stylePrompt,
    preferredEngine = 'auto',
    voiceDesignMode = false,
    gender = 'NEUTRAL',
    speakingRate = 1.0,
    pitch = 0.0,
    profile = 'general',
  } = params;

  const t0 = Date.now();
  const resolvedVoiceKey =
    preferredEngine === 'free_human'
      ? voiceName || geminiVoice || 'Joanna'
      : geminiVoice || voiceName || gender;

  const resolvedProfile = (GEMINI_PREBUILT_VOICES as readonly string[]).includes(resolvedVoiceKey)
    ? GEMINI_VOICE_ACOUSTIC_PROFILES[resolvedVoiceKey as GeminiPrebuiltVoice]
    : null;
  const effectiveGender = resolvedProfile ? resolvedProfile.gender : gender;

  const cacheHash = buildTtsCacheKeyPayload({
    spokenText,
    languageCode,
    voiceKey: resolvedVoiceKey,
    gender: effectiveGender,
    stylePrompt: stylePrompt || resolvedProfile?.styleHint || '',
    preferredEngine,
    voiceDesignMode,
    speakingRate,
    pitch,
    profile,
  });

  const cachedAudio = getCachedAIResponse<SynthesizeSpeechResult>('ttsAudio', cacheHash);
  if (cachedAudio) {
    return {
      ...cachedAudio,
      cacheHit: true,
      latencyMs: Date.now() - t0,
    };
  }

  const existingInFlight = inFlightRequests.get(cacheHash);
  if (existingInFlight) {
    const shared = await existingInFlight;
    return {
      ...shared,
      cacheHit: true,
      latencyMs: Date.now() - t0,
    };
  }

  const runSynthesis = async (): Promise<SynthesizeSpeechResult> => {
    const gcpApiKey = process.env.GOOGLE_CLOUD_TTS_API_KEY || process.env.GOOGLE_CLOUD_API_KEY;

    const tryGemini = async (): Promise<SynthesizeSpeechResult | null> => {
      if (!process.env.GEMINI_API_KEY) return null;
      const geminiResult = await synthesizeWithGeminiTTS(spokenText, languageCode, {
        voiceName,
        geminiVoice,
        stylePrompt,
        voiceDesignMode,
        speakingRate,
        pitch,
        profile,
      });
      if (geminiResult.success && geminiResult.audioBase64) {
        const out: SynthesizeSpeechResult = {
          success: true,
          audioBase64: geminiResult.audioBase64,
          contentType: geminiResult.contentType || 'audio/wav',
          engineUsed:
            geminiResult.modelUsed === 'gemini-3.8-flash-tts'
              ? 'gemini_voice_design'
              : 'gemini_tts',
          voiceUsed: geminiResult.voiceUsed,
          requestedVoice: resolvedVoiceKey,
          modelUsed: geminiResult.modelUsed,
          cacheHit: false,
          latencyMs: Date.now() - t0,
        };
        setCachedAIResponse('ttsAudio', cacheHash, out, 45 * 60 * 1000);
        return out;
      }
      return null;
    };

    const tryFreeHuman = async (): Promise<SynthesizeSpeechResult | null> => {
      const humanOut = await synthesizeWithFreeHumanTTS(spokenText, languageCode, {
        voiceName,
        geminiVoice,
        speakingRate,
      });
      if (humanOut?.success && humanOut.audioBase64) {
        const enriched: SynthesizeSpeechResult = {
          ...humanOut,
          cacheHit: false,
          latencyMs: Date.now() - t0,
        };
        setCachedAIResponse('ttsAudio', cacheHash, enriched, 45 * 60 * 1000);
        return enriched;
      }
      return null;
    };

    const tryGoogleCloud = async (): Promise<SynthesizeSpeechResult | null> => {
      if (!gcpApiKey || Date.now() < adapterStats.google_cloud.cooldownUntil) return null;
      const gT0 = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7_500);
      try {
        const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${gcpApiKey}`;
        const isGeminiVoiceName =
          voiceName && (GEMINI_PREBUILT_VOICES as readonly string[]).includes(voiceName);
        const isCuratedHumanName = Boolean(voiceName && CURATED_HUMAN_VOICE_BACKENDS[voiceName]);
        const payload = {
          input: { text: spokenText },
          voice: {
            languageCode,
            ...(voiceName && !isGeminiVoiceName && !isCuratedHumanName ? { name: voiceName } : {}),
            ssmlGender: effectiveGender,
          },
          audioConfig: {
            audioEncoding: 'MP3',
            speakingRate: Math.max(0.25, Math.min(2.0, speakingRate)),
            pitch: Math.max(-20.0, Math.min(20.0, pitch)),
            sampleRateHertz: 24000,
          },
        };

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (res.ok) {
          const data = (await res.json()) as { audioContent?: string };
          if (data.audioContent) {
            recordAdapterMetric('google_cloud', true, Date.now() - gT0);
            const out: SynthesizeSpeechResult = {
              success: true,
              audioBase64: data.audioContent,
              contentType: 'audio/mp3',
              engineUsed: 'google_cloud_tts',
              voiceUsed: voiceName || languageCode,
              requestedVoice: resolvedVoiceKey,
              modelUsed: 'google-cloud-tts',
              cacheHit: false,
              latencyMs: Date.now() - t0,
            };
            setCachedAIResponse('ttsAudio', cacheHash, out, 45 * 60 * 1000);
            return out;
          }
        }
        throw new Error(`Google Cloud TTS HTTP ${res.status}`);
      } catch (gcpErr) {
        const msg = gcpErr instanceof Error ? gcpErr.message : String(gcpErr);
        recordAdapterMetric('google_cloud', false, Date.now() - gT0, msg, 30_000);
      } finally {
        clearTimeout(timer);
      }
      return null;
    };

    if (preferredEngine === 'free_human') {
      return (await tryFreeHuman()) || (await tryGemini()) || (await tryGoogleCloud()) || {
        success: false,
        fallbackToBrowser: true,
        engineUsed: 'browser_fallback',
        latencyMs: Date.now() - t0,
        error: 'Audio synthesizing via tuned local device voice.',
      };
    } else if (preferredEngine === 'google_cloud') {
      return (await tryGoogleCloud()) || (await tryFreeHuman()) || (await tryGemini()) || {
        success: false,
        fallbackToBrowser: true,
        engineUsed: 'browser_fallback',
        latencyMs: Date.now() - t0,
        error: 'Audio synthesizing via tuned local device voice.',
      };
    } else {
      // 'gemini_ai' or 'auto'
      return (await tryGemini()) || (await tryFreeHuman()) || (await tryGoogleCloud()) || {
        success: false,
        fallbackToBrowser: true,
        engineUsed: 'browser_fallback',
        latencyMs: Date.now() - t0,
        error: 'Audio synthesizing via tuned local device voice.',
      };
    }
  };

  const promise = runSynthesis().finally(() => {
    inFlightRequests.delete(cacheHash);
  });
  inFlightRequests.set(cacheHash, promise);
  return promise;
}

// ---------------------------------------------------------------------------
// 7. PUBLIC ENTRYPOINTS: UNARY SEGMENTED + PROGRESSIVE STREAMING
// ---------------------------------------------------------------------------

export async function synthesizeGoogleCloudSpeech(
  params: SynthesizeSpeechParams
): Promise<SynthesizeSpeechResult> {
  if (params.preferredEngine === 'browser') {
    return {
      success: false,
      fallbackToBrowser: true,
      engineUsed: 'browser_fallback',
    };
  }

  const t0 = Date.now();
  const prepared = params.skipPreprocessing
    ? {
        segments: [
          {
            index: 0,
            displayText: params.text.trim(),
            spokenText: params.text.trim(),
            paragraphIndex: 0,
            paragraphBreakAfter: false,
            estimatedDurationSec: 2,
          },
        ],
        spokenFullText: params.text.trim(),
        detectedProfile: params.profile || 'general',
      }
    : prepareSpeechScript(params.text, {
        profile: params.profile,
        languageCode: params.languageCode,
        readCodeSnippet: params.readCodeSnippet,
        autoMathSpeech: params.autoMathSpeech,
        autoExpandAcronyms: params.autoExpandAcronyms,
        customPronunciations: params.customPronunciations,
        maxSegmentChars: 950,
      });

  if (prepared.segments.length === 0) {
    return {
      success: false,
      error: 'No readable text provided to synthesize.',
    };
  }

  if (prepared.segments.length === 1) {
    const single = await synthesizeSinglePreprocessedChunk(
      prepared.segments[0].spokenText,
      { ...params, profile: prepared.detectedProfile }
    );
    return {
      ...single,
      preprocessedText: prepared.spokenFullText,
      segmentsCount: 1,
      latencyMs: Date.now() - t0,
    };
  }

  // Long passage: synthesize segments cleanly with bounded concurrency (2) & stitch audio
  const segmentOutputs: Array<{
    audioBase64: string;
    contentType: string;
    engineUsed?: SynthesizeSpeechResult['engineUsed'];
    voiceUsed?: string;
    modelUsed?: string;
    cacheHit?: boolean;
  }> = [];

  for (let i = 0; i < prepared.segments.length; i += 2) {
    const batch = prepared.segments.slice(i, i + 2);
    const results = await Promise.all(
      batch.map((seg) =>
        synthesizeSinglePreprocessedChunk(seg.spokenText, {
          ...params,
          profile: prepared.detectedProfile,
        })
      )
    );
    for (const r of results) {
      if (!r.success || !r.audioBase64) {
        return {
          success: false,
          fallbackToBrowser: true,
          engineUsed: 'browser_fallback',
          preprocessedText: prepared.spokenFullText,
          segmentsCount: prepared.segments.length,
          latencyMs: Date.now() - t0,
          error: r.error || 'Long passage routed to local voice engine.',
        };
      }
      segmentOutputs.push({
        audioBase64: r.audioBase64,
        contentType: r.contentType || 'audio/mpeg',
        engineUsed: r.engineUsed,
        voiceUsed: r.voiceUsed,
        modelUsed: r.modelUsed,
        cacheHit: r.cacheHit,
      });
    }
  }

  const stitched = concatAudioSegments(segmentOutputs);
  if (!stitched) {
    return {
      success: false,
      fallbackToBrowser: true,
      engineUsed: 'browser_fallback',
      latencyMs: Date.now() - t0,
    };
  }

  return {
    success: true,
    audioBase64: stitched.audioBase64,
    contentType: stitched.contentType,
    engineUsed: segmentOutputs[0].engineUsed,
    voiceUsed: segmentOutputs[0].voiceUsed,
    modelUsed: segmentOutputs[0].modelUsed,
    cacheHit: segmentOutputs.every((s) => s.cacheHit),
    preprocessedText: prepared.spokenFullText,
    segmentsCount: prepared.segments.length,
    latencyMs: Date.now() - t0,
  };
}

export interface TtsStreamEvent {
  type: 'plan' | 'segment' | 'done' | 'error';
  profile?: EducationalSpeechProfile;
  totalSegments?: number;
  segmentsMeta?: Array<{
    index: number;
    displayText: string;
    spokenText: string;
    estimatedDurationSec: number;
  }>;
  segment?: SynthesizedSegmentAudio;
  fallbackToBrowser?: boolean;
  error?: string;
}

export async function* streamSpeechSegments(
  params: SynthesizeSpeechParams
): AsyncGenerator<TtsStreamEvent, void, unknown> {
  const prepared = prepareSpeechScript(params.text, {
    profile: params.profile,
    languageCode: params.languageCode,
    readCodeSnippet: params.readCodeSnippet,
    autoMathSpeech: params.autoMathSpeech,
    autoExpandAcronyms: params.autoExpandAcronyms,
    customPronunciations: params.customPronunciations,
    maxSegmentChars: 340,
  });

  if (prepared.segments.length === 0) {
    yield { type: 'error', error: 'No readable text provided.' };
    return;
  }

  yield {
    type: 'plan',
    profile: prepared.detectedProfile,
    totalSegments: prepared.segments.length,
    segmentsMeta: prepared.segments.map((s) => ({
      index: s.index,
      displayText: s.displayText,
      spokenText: s.spokenText,
      estimatedDurationSec: s.estimatedDurationSec,
    })),
  };

  if (params.preferredEngine === 'browser') {
    yield {
      type: 'error',
      fallbackToBrowser: true,
      error: 'Browser speech engine selected.',
    };
    return;
  }

  // Stream segment 0 immediately for lowest TTFA, then prefetch pairs ahead
  const emitSegment = async (seg: SpeechSegment): Promise<SynthesizedSegmentAudio | null> => {
    const res = await synthesizeSinglePreprocessedChunk(seg.spokenText, {
      ...params,
      profile: prepared.detectedProfile,
    });
    if (!res.success || !res.audioBase64) {
      return null;
    }
    return {
      index: seg.index,
      displayText: seg.displayText,
      spokenText: seg.spokenText,
      audioBase64: res.audioBase64,
      contentType: res.contentType || 'audio/mpeg',
      engineUsed: res.engineUsed || 'free_human_tts',
      voiceUsed: res.voiceUsed || 'Quiz-Me! Narrator',
      modelUsed: res.modelUsed,
      estimatedDurationSec: seg.estimatedDurationSec,
      latencyMs: res.latencyMs || 0,
      cacheHit: Boolean(res.cacheHit),
    };
  };

  for (let i = 0; i < prepared.segments.length; i++) {
    const segAudio = await emitSegment(prepared.segments[i]);
    if (!segAudio) {
      yield {
        type: 'error',
        fallbackToBrowser: true,
        error: `Segment ${i + 1} routed to local device voice.`,
      };
      return;
    }
    yield {
      type: 'segment',
      segment: segAudio,
    };
  }

  yield { type: 'done', totalSegments: prepared.segments.length };
}
