// ============================================================================
// QUIZ-ME! — CENTRAL AI SPEED, UNDERSTANDING & RESEARCH ENGINE
// High-velocity @google/genai v3+ architecture powered by Gemini 4 Hydrogen
// & Gemini 3.1 Flash-Lite, with ThinkingLevel routing, URL Context reading,
// Google Search grounding, SSE streaming, and LRU+TTL sub-5ms caching.
// ============================================================================

import { GoogleGenAI, ThinkingLevel, GenerateContentResponse } from '@google/genai';
import crypto from 'crypto';

export type AILatencyProfile = 'instant' | 'fast' | 'balanced' | 'deep' | 'genius';

export type AICapability =
  | 'tutoring'
  | 'question_generation'
  | 'question_verification'
  | 'answer_marking'
  | 'explanations'
  | 'note_generation'
  | 'learning_recommendations'
  | 'image_assisted_learning';

export type AIErrorCode =
  | 'MISSING_KEY'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'MALFORMED_OUTPUT'
  | 'MODEL_UNAVAILABLE'
  | 'UNKNOWN';

export class AIServiceError extends Error {
  public readonly code: AIErrorCode;
  public readonly capability?: AICapability;
  public readonly modelUsed?: string;

  constructor(
    message: string,
    code: AIErrorCode = 'UNKNOWN',
    options?: { capability?: AICapability; modelUsed?: string }
  ) {
    super(message);
    this.name = 'AIServiceError';
    this.code = code;
    this.capability = options?.capability;
    this.modelUsed = options?.modelUsed;
  }
}

export function classifyAIError(err: unknown): AIErrorCode {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  if (msg.includes('gemini_api_key')) return 'MISSING_KEY';
  if (msg.includes('timed out') || msg.includes('timeout')) return 'TIMEOUT';
  if (msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted') || msg.includes('rate')) {
    return 'RATE_LIMITED';
  }
  if (msg.includes('json') || msg.includes('schema') || msg.includes('malformed')) {
    return 'MALFORMED_OUTPUT';
  }
  if (msg.includes('404') || msg.includes('503') || msg.includes('unavailable') || msg.includes('not_found')) {
    return 'MODEL_UNAVAILABLE';
  }
  return 'UNKNOWN';
}

export interface GroundingSourceItem {
  title: string;
  url: string;
  snippet?: string;
}

export interface GroundingMetadataResult {
  webSearchQueries?: string[];
  sources?: GroundingSourceItem[];
  urlsAnalyzed?: string[];
  mapsPlaces?: Array<{
    name: string;
    address?: string;
    placeId?: string;
  }>;
}

export const AI_MODELS = {
  PRIMARY_FAST: 'gemini-4-hydrogen',
  ULTRA_LITE: 'gemini-3.1-flash-lite',
  TRANSCRIBE: 'gemini-3.5-transcribe',
} as const;

let aiClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function getCentralGenAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!aiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// ============================================================================
// 1. IN-MEMORY LRU + TTL CACHE FOR INSTANT REPEAT RESPONSES (<2ms)
// ============================================================================
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 350;
const aiResponseCache = new Map<string, CacheEntry<unknown>>();

function normalizeCacheKey(namespace: string, payload: unknown): string {
  try {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const digest = crypto.createHash('sha256').update(serialized).digest('hex');
    return `${namespace}::${digest}`;
  } catch {
    const digest = crypto.createHash('sha256').update(String(payload)).digest('hex');
    return `${namespace}::${digest}`;
  }
}

export function getCachedAIResponse<T>(namespace: string, payload: unknown): T | null {
  const key = normalizeCacheKey(namespace, payload);
  const entry = aiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    aiResponseCache.delete(key);
    return null;
  }
  // Refresh LRU order
  aiResponseCache.delete(key);
  aiResponseCache.set(key, entry);
  return entry.value as T;
}

export function setCachedAIResponse<T>(
  namespace: string,
  payload: unknown,
  value: T,
  ttlMs = 15 * 60 * 1000
): void {
  const key = normalizeCacheKey(namespace, payload);
  if (aiResponseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = aiResponseCache.keys().next().value;
    if (oldestKey) aiResponseCache.delete(oldestKey);
  }
  aiResponseCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

// ============================================================================
// 1B. INTERNAL AI LATENCY, QUALITY & RELIABILITY TELEMETRY (MONITORING ONLY)
// ============================================================================
export interface AIMetricEntry {
  operation: string;
  capability?: AICapability;
  model: string;
  latencyMs: number;
  cacheHit: boolean;
  success: boolean;
  malformedOutput?: boolean;
  promptTokens?: number;
  candidatesTokens?: number;
  totalTokens?: number;
  errorCode?: AIErrorCode;
  errorMessage?: string;
  timestamp: string;
}

const MAX_METRICS_HISTORY = 120;
const aiMetricsBuffer: AIMetricEntry[] = [];

export function recordAIMetrics(entry: Omit<AIMetricEntry, 'timestamp'>): void {
  if (aiMetricsBuffer.length >= MAX_METRICS_HISTORY) {
    aiMetricsBuffer.shift();
  }
  aiMetricsBuffer.push({
    ...entry,
    timestamp: new Date().toISOString(),
  });
}

export function getAIMetricsSnapshot(): {
  totalCalls: number;
  successRate: number;
  averageLatencyMs: number;
  cacheHitRate: number;
  malformedOutputsCount: number;
  totalTokensConsumed: number;
  cacheEntriesCount: number;
  byOperation: Record<string, { calls: number; failures: number; avgLatencyMs: number }>;
  recentEntries: AIMetricEntry[];
} {
  const total = aiMetricsBuffer.length;
  if (total === 0) {
    return {
      totalCalls: 0,
      successRate: 100,
      averageLatencyMs: 0,
      cacheHitRate: 0,
      malformedOutputsCount: 0,
      totalTokensConsumed: 0,
      cacheEntriesCount: aiResponseCache.size,
      byOperation: {},
      recentEntries: [],
    };
  }
  const successes = aiMetricsBuffer.filter((e) => e.success).length;
  const cacheHits = aiMetricsBuffer.filter((e) => e.cacheHit).length;
  const malformedOutputsCount = aiMetricsBuffer.filter((e) => e.malformedOutput).length;
  const avgLatency = Math.round(
    aiMetricsBuffer.reduce((sum, e) => sum + e.latencyMs, 0) / total
  );
  const totalTokensConsumed = aiMetricsBuffer.reduce(
    (sum, e) => sum + (e.totalTokens || 0),
    0
  );
  const byOperation: Record<string, { calls: number; failures: number; avgLatencyMs: number }> = {};
  for (const entry of aiMetricsBuffer) {
    const bucket = byOperation[entry.operation] || { calls: 0, failures: 0, avgLatencyMs: 0 };
    const nextCalls = bucket.calls + 1;
    bucket.avgLatencyMs = Math.round(
      (bucket.avgLatencyMs * bucket.calls + entry.latencyMs) / nextCalls
    );
    bucket.calls = nextCalls;
    if (!entry.success) bucket.failures += 1;
    byOperation[entry.operation] = bucket;
  }

  return {
    totalCalls: total,
    successRate: Math.round((successes / total) * 100),
    averageLatencyMs: avgLatency,
    cacheHitRate: Math.round((cacheHits / total) * 100),
    malformedOutputsCount,
    totalTokensConsumed,
    cacheEntriesCount: aiResponseCache.size,
    byOperation,
    recentEntries: aiMetricsBuffer.slice(-15),
  };
}

// ============================================================================
// 2. COOLDOWN & MODEL TIER ROUTING
// ============================================================================
const modelCooldowns = new Map<string, number>();

export function isModelInCooldown(model: string): boolean {
  const expiry = modelCooldowns.get(model);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    modelCooldowns.delete(model);
    return false;
  }
  return true;
}

export function setModelCooldown(model: string, ms = 45_000) {
  modelCooldowns.set(model, Date.now() + ms);
}

export function clearAICacheAndCooldownsForTests(): void {
  aiResponseCache.clear();
  modelCooldowns.clear();
  aiMetricsBuffer.length = 0;
}

export function getAIHealthStatus(): {
  configured: boolean;
  primaryModel: string;
  fallbackModel: string;
  transcribeModel: string;
  cooldowns: Record<string, boolean>;
  status: 'healthy' | 'degraded' | 'unconfigured';
} {
  const configured = Boolean(process.env.GEMINI_API_KEY);
  const primaryCool = isModelInCooldown(AI_MODELS.PRIMARY_FAST);
  const liteCool = isModelInCooldown(AI_MODELS.ULTRA_LITE);
  const transcribeCool = isModelInCooldown(AI_MODELS.TRANSCRIBE);

  let status: 'healthy' | 'degraded' | 'unconfigured' = 'healthy';
  if (!configured) status = 'unconfigured';
  else if (primaryCool && liteCool) status = 'degraded';

  return {
    configured,
    primaryModel: AI_MODELS.PRIMARY_FAST,
    fallbackModel: AI_MODELS.ULTRA_LITE,
    transcribeModel: AI_MODELS.TRANSCRIBE,
    cooldowns: {
      [AI_MODELS.PRIMARY_FAST]: primaryCool,
      [AI_MODELS.ULTRA_LITE]: liteCool,
      [AI_MODELS.TRANSCRIBE]: transcribeCool,
    },
    status,
  };
}

/**
 * Extracts up to 20 valid public URLs from text so Gemini's built-in `urlContext`
 * tool can read and comprehend live webpages, docs, and articles directly.
 */
export function extractUrlsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
  const unique = new Set<string>();
  for (const raw of matches) {
    try {
      const cleaned = raw.replace(/[.,;!?]+$/, '');
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        unique.add(parsed.toString());
        if (unique.size >= 20) break;
      }
    } catch {
      // ignore malformed URLs
    }
  }
  return Array.from(unique);
}

/**
 * Maps semantic latency profiles to optimal model + ThinkingLevel pairs.
 * - instant: gemini-3.1-flash-lite + MINIMAL (sub-second for quick checks/moderation)
 * - fast: gemini-4-hydrogen + LOW (minimal latency rapid checks)
 * - balanced: gemini-4-hydrogen + MEDIUM (tutoring, grading, concept synthesis)
 * - deep: gemini-4-hydrogen + HIGH (quiz generation, diagnostic audit, research)
 * - genius: gemini-4-hydrogen + XHIGH (advanced/expert quizzes, Olympiad & multi-step reasoning)
 */
export function resolveModelPlan(
  profile: AILatencyProfile = 'fast',
  hasTools = false
): Array<{ model: string; thinkingLevel: ThinkingLevel }> {
  // Built-in Google Search & URL Context work best on gemini-4-hydrogen
  if (hasTools) {
    const level =
      profile === 'genius'
        ? ThinkingLevel.XHIGH
        : profile === 'deep'
          ? ThinkingLevel.HIGH
          : profile === 'balanced'
            ? ThinkingLevel.MEDIUM
            : ThinkingLevel.LOW;
    return [
      { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: level },
      { model: AI_MODELS.ULTRA_LITE, thinkingLevel: ThinkingLevel.LOW },
    ];
  }

  switch (profile) {
    case 'instant':
      return [
        { model: AI_MODELS.ULTRA_LITE, thinkingLevel: ThinkingLevel.MINIMAL },
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.LOW },
      ];
    case 'genius':
      return [
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.XHIGH },
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.HIGH },
      ];
    case 'deep':
      return [
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.HIGH },
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.MEDIUM },
      ];
    case 'balanced':
      return [
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.MEDIUM },
        { model: AI_MODELS.ULTRA_LITE, thinkingLevel: ThinkingLevel.LOW },
      ];
    case 'fast':
    default:
      return [
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.LOW },
        { model: AI_MODELS.ULTRA_LITE, thinkingLevel: ThinkingLevel.MINIMAL },
      ];
  }
}

/**
 * Sanitizes model config for Gemini 4 & Gemini 3.1 compatibility:
 * Strips deprecated sampling fields (`temperature`, `topP`, `topK`, `candidateCount`,
 * `thinkingBudget`) and applies the proper `ThinkingLevel`.
 */
export function buildSafeGeminiConfig(
  rawConfig: Record<string, unknown> | undefined,
  model: string,
  thinkingLevel: ThinkingLevel
): Record<string, unknown> {
  const clean: Record<string, unknown> = { ...(rawConfig || {}) };

  // Never pass deprecated sampling params or thinkingBudget to Gemini 4 series
  delete clean.temperature;
  delete clean.topP;
  delete clean.topK;
  delete clean.candidateCount;
  delete clean.thinkingBudget;

  // Avoid overly restrictive maxOutputTokens truncating thinking+output tokens
  if (clean.maxOutputTokens !== undefined) {
    delete clean.maxOutputTokens;
  }

  // Note: responseMimeType / responseSchema cannot be combined with googleMaps
  const toolsArr = Array.isArray(clean.tools) ? clean.tools : [];
  const usesMaps = toolsArr.some((t: any) => t && 'googleMaps' in t);
  if (usesMaps) {
    delete clean.responseMimeType;
    delete clean.responseSchema;
  }

  // Apply explicit thinkingConfig (only if caller didn't override)
  if (!clean.thinkingConfig) {
    // Gemini 4 models don't support MINIMAL; clamp MINIMAL -> LOW on Gemini 4
    const safeLevel =
      model === AI_MODELS.PRIMARY_FAST && thinkingLevel === ThinkingLevel.MINIMAL
        ? ThinkingLevel.LOW
        : thinkingLevel;
    clean.thinkingConfig = { thinkingLevel: safeLevel };
  }

  return clean;
}

/**
 * Extracts structured Google Search & URL Context citations from a Gemini response.
 */
export function extractGroundingMetadata(
  response: GenerateContentResponse | undefined
): GroundingMetadataResult | undefined {
  const candidate = response?.candidates?.[0] as any;
  const rawGrounding = candidate?.groundingMetadata;
  const rawUrlMeta = candidate?.urlContextMetadata;

  const sources: GroundingSourceItem[] = [];
  const seenUrls = new Set<string>();
  const webSearchQueries: string[] = Array.isArray(rawGrounding?.webSearchQueries)
    ? rawGrounding.webSearchQueries
    : [];
  const urlsAnalyzed: string[] = [];

  if (Array.isArray(rawGrounding?.groundingChunks)) {
    for (const chunk of rawGrounding.groundingChunks) {
      if (chunk?.web?.uri && !seenUrls.has(chunk.web.uri)) {
        seenUrls.add(chunk.web.uri);
        let fallbackTitle = 'Verified Source';
        try {
          fallbackTitle = new URL(chunk.web.uri).hostname.replace(/^www\./, '');
        } catch {}
        sources.push({
          title: chunk.web.title || fallbackTitle,
          url: chunk.web.uri,
        });
      }
    }
  }

  if (Array.isArray(rawUrlMeta?.urlMetadata)) {
    for (const meta of rawUrlMeta.urlMetadata) {
      if (meta?.retrievedUrl) {
        urlsAnalyzed.push(meta.retrievedUrl);
        if (!seenUrls.has(meta.retrievedUrl)) {
          seenUrls.add(meta.retrievedUrl);
          sources.push({
            title: meta.retrievedUrl,
            url: meta.retrievedUrl,
          });
        }
      }
    }
  }

  if (sources.length === 0 && webSearchQueries.length === 0 && urlsAnalyzed.length === 0) {
    return undefined;
  }

  return {
    webSearchQueries: webSearchQueries.length > 0 ? webSearchQueries : undefined,
    sources: sources.length > 0 ? sources : undefined,
    urlsAnalyzed: urlsAnalyzed.length > 0 ? urlsAnalyzed : undefined,
  };
}

/**
 * Safely parses JSON from Gemini model responses, stripping markdown code fences
 * or surrounding prose and fixing trailing commas before returning parsed data.
 */
export function safeParseJsonResponse<T = any>(
  rawText: string | undefined | null,
  fallback?: T
): T {
  const input = String(rawText || '').trim();
  if (!input) {
    if (fallback !== undefined) return fallback;
    throw new Error('Empty JSON response from AI model.');
  }

  // Fast path: raw valid JSON
  try {
    return JSON.parse(input) as T;
  } catch {
    // Strip markdown code fences ```json ... ```
    let cleaned = input
      .replace(/^```(?:json|JSON)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    try {
      return JSON.parse(cleaned) as T;
    } catch {
      // Extract outermost balanced JSON object or array
      const firstObj = cleaned.indexOf('{');
      const firstArr = cleaned.indexOf('[');
      let startIdx = -1;
      let openChar = '{';
      let closeChar = '}';

      if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
        startIdx = firstObj;
        openChar = '{';
        closeChar = '}';
      } else if (firstArr !== -1) {
        startIdx = firstArr;
        openChar = '[';
        closeChar = ']';
      }

      if (startIdx >= 0) {
        let depth = 0;
        let inString = false;
        let escaped = false;
        let endIdx = -1;
        for (let i = startIdx; i < cleaned.length; i++) {
          const ch = cleaned[i];
          if (escaped) {
            escaped = false;
            continue;
          }
          if (ch === '\\') {
            escaped = true;
            continue;
          }
          if (ch === '"') {
            inString = !inString;
            continue;
          }
          if (inString) continue;
          if (ch === openChar) depth++;
          else if (ch === closeChar) {
            depth--;
            if (depth === 0) {
              endIdx = i;
              break;
            }
          }
        }
        if (endIdx > startIdx) {
          cleaned = cleaned.slice(startIdx, endIdx + 1);
        }
      }

      // Repair common trailing commas before } or ]
      const repaired = cleaned.replace(/,\s*([}\]])/g, '$1');
      try {
        return JSON.parse(repaired) as T;
      } catch (finalErr) {
        if (fallback !== undefined) return fallback;
        throw finalErr;
      }
    }
  }
}

/**
 * Wraps any promise with a clean timeout that always clears its timer upon completion.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage = `Operation timed out after ${timeoutMs}ms`
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * High-speed central Gemini caller with ThinkingLevel routing, fast failover,
 * leak-free timeouts, and automatic tool-aware configuration.
 */
export async function executeCentralGeminiCall(params: {
  contents: unknown;
  config?: Record<string, unknown>;
  profile?: AILatencyProfile;
  preferredModels?: string[];
  enableSearch?: boolean;
  enableUrlContext?: boolean;
  operationName?: string;
}): Promise<{
  modelUsed: string;
  text: string;
  response: GenerateContentResponse;
  grounding?: GroundingMetadataResult;
  latencyMs: number;
}> {
  const ai = getCentralGenAI();
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const tools: Array<Record<string, unknown>> = Array.isArray(params.config?.tools)
    ? [...(params.config!.tools as Array<Record<string, unknown>>)]
    : [];

  if (params.enableSearch && !tools.some((t) => 'googleSearch' in t)) {
    tools.push({ googleSearch: {} });
  }
  if (params.enableUrlContext && !tools.some((t) => 'urlContext' in t)) {
    tools.push({ urlContext: {} });
  }

  const hasTools = tools.length > 0;
  const plan = params.preferredModels && params.preferredModels.length > 0
    ? params.preferredModels.map((m) => ({
        model: m,
        thinkingLevel:
          m === AI_MODELS.ULTRA_LITE
            ? ThinkingLevel.LOW
            : params.profile === 'genius'
              ? ThinkingLevel.XHIGH
              : params.profile === 'deep'
                ? ThinkingLevel.HIGH
                : ThinkingLevel.MEDIUM,
      }))
    : resolveModelPlan(params.profile || 'fast', hasTools);

  // Sort active (non-cooling-down) models first
  const orderedPlan = [...plan].sort((a, b) => {
    const aCool = isModelInCooldown(a.model) ? 1 : 0;
    const bCool = isModelInCooldown(b.model) ? 1 : 0;
    return aCool - bCool;
  });

  let lastError: unknown = null;
  const startedAt = Date.now();

  for (let i = 0; i < orderedPlan.length; i++) {
    const { model, thinkingLevel } = orderedPlan[i];
    if (isModelInCooldown(model) && i < orderedPlan.length - 1) {
      continue;
    }

    const baseConfig: Record<string, unknown> = { ...(params.config || {}) };
    if (tools.length > 0) {
      baseConfig.tools = tools;
    }
    const safeConfig = buildSafeGeminiConfig(baseConfig, model, thinkingLevel);

    const profile = params.profile || 'fast';
    // Generous budgets for deep/genius XHIGH reasoning while ensuring fast failover on hangs
    const timeoutMs =
      profile === 'genius'
        ? 55_000
        : profile === 'deep'
          ? 40_000
          : profile === 'balanced'
            ? 28_000
            : profile === 'instant'
              ? 12_000
              : 20_000;
    for (let attempt = 0; attempt <= 1; attempt++) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: params.contents as any,
            config: safeConfig as any,
          }),
          timeoutMs,
          `AI request timed out after ${timeoutMs}ms`
        );

        const text = response?.text ?? '';
        if (text) {
          const latencyMs = Date.now() - startedAt;
          const usage = (response as any)?.usageMetadata;
          recordAIMetrics({
            operation: params.operationName || profile,
            model,
            latencyMs,
            cacheHit: false,
            success: true,
            promptTokens: usage?.promptTokenCount,
            candidatesTokens: usage?.candidatesTokenCount,
            totalTokens: usage?.totalTokenCount,
          });
          return {
            modelUsed: model,
            text,
            response,
            grounding: extractGroundingMetadata(response),
            latencyMs,
          };
        }
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const lower = msg.toLowerCase();

        if (lower.includes('timed out') || lower.includes('timeout')) {
          setModelCooldown(model, 120_000);
          break; // Cool stalled tier down and immediately fail over
        }

        if (
          lower.includes('429') ||
          lower.includes('quota') ||
          lower.includes('resource_exhausted') ||
          lower.includes('rate')
        ) {
          setModelCooldown(model, 60_000);
          break; // Immediate failover without waiting
        }

        if (lower.includes('404') || lower.includes('not_found')) {
          setModelCooldown(model, 300_000);
          break; // Immediate failover
        }

        if ((lower.includes('503') || lower.includes('unavailable')) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 200));
          continue;
        }

        break;
      }
    }
  }

  const finalErrMsg = lastError instanceof Error ? lastError.message : String(lastError);
  recordAIMetrics({
    operation: params.operationName || params.profile || 'fast',
    model: orderedPlan[0]?.model || AI_MODELS.PRIMARY_FAST,
    latencyMs: Date.now() - startedAt,
    cacheHit: false,
    success: false,
    errorMessage: finalErrMsg,
  });

  throw new Error(`All Gemini AI model tiers failed. Last error: ${finalErrMsg}`);
}

/**
 * True Token-by-Token SSE Streamer using `ai.models.generateContentStream`.
 * Tracks deltas so partial output is never spliced with a fallback model.
 */
export async function* streamCentralGeminiCall(params: {
  contents: unknown;
  config?: Record<string, unknown>;
  profile?: AILatencyProfile;
  enableSearch?: boolean;
  enableUrlContext?: boolean;
  operationName?: string;
}): AsyncGenerator<{
  deltaText?: string;
  done?: boolean;
  modelUsed: string;
  grounding?: GroundingMetadataResult;
}> {
  const ai = getCentralGenAI();
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }

  const tools: Array<Record<string, unknown>> = Array.isArray(params.config?.tools)
    ? [...(params.config!.tools as Array<Record<string, unknown>>)]
    : [];
  if (params.enableSearch && !tools.some((t) => 'googleSearch' in t)) {
    tools.push({ googleSearch: {} });
  }
  if (params.enableUrlContext && !tools.some((t) => 'urlContext' in t)) {
    tools.push({ urlContext: {} });
  }

  const plan = resolveModelPlan(params.profile || 'fast', tools.length > 0);
  const orderedPlan = [...plan].sort((a, b) => {
    return (isModelInCooldown(a.model) ? 1 : 0) - (isModelInCooldown(b.model) ? 1 : 0);
  });

  let lastError: unknown = null;
  const startedAt = Date.now();

  for (let i = 0; i < orderedPlan.length; i++) {
    const { model, thinkingLevel } = orderedPlan[i];
    if (isModelInCooldown(model) && i < orderedPlan.length - 1) {
      continue;
    }
    let yieldedAnyDelta = false;
    try {
      const baseConfig: Record<string, unknown> = { ...(params.config || {}) };
      if (tools.length > 0) baseConfig.tools = tools;
      const safeConfig = buildSafeGeminiConfig(baseConfig, model, thinkingLevel);

      const stream = await withTimeout(
        ai.models.generateContentStream({
          model,
          contents: params.contents as any,
          config: safeConfig as any,
        }),
        8_500,
        'AI stream handshake timed out'
      );

      let finalGrounding: GroundingMetadataResult | undefined = undefined;
      for await (const chunk of stream) {
        const g = extractGroundingMetadata(chunk);
        if (g) {
          finalGrounding = {
            webSearchQueries: g.webSearchQueries || finalGrounding?.webSearchQueries,
            sources: g.sources || finalGrounding?.sources,
            urlsAnalyzed: g.urlsAnalyzed || finalGrounding?.urlsAnalyzed,
          };
        }
        if (chunk.text) {
          yieldedAnyDelta = true;
          yield {
            deltaText: chunk.text,
            modelUsed: model,
          };
        }
      }

      recordAIMetrics({
        operation: params.operationName || 'stream',
        model,
        latencyMs: Date.now() - startedAt,
        cacheHit: false,
        success: true,
      });

      yield {
        done: true,
        modelUsed: model,
        grounding: finalGrounding,
      };
      return;
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();
      if (lower.includes('timed out') || lower.includes('timeout')) {
        setModelCooldown(model, 120_000);
      } else if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
        setModelCooldown(model, 60_000);
      } else if (lower.includes('404') || lower.includes('not_found')) {
        setModelCooldown(model, 300_000);
      }
      if (yieldedAnyDelta) {
        // Never splice another model's prose after text already streamed to the UI
        break;
      }
      console.warn(`[AIService Stream] Model ${model} failed before first chunk, trying fallback:`, msg);
    }
  }

  const finalErrMsg = lastError instanceof Error ? lastError.message : String(lastError);
  recordAIMetrics({
    operation: params.operationName || 'stream',
    model: orderedPlan[0]?.model || AI_MODELS.PRIMARY_FAST,
    latencyMs: Date.now() - startedAt,
    cacheHit: false,
    success: false,
    errorMessage: finalErrMsg,
  });

  throw lastError || new Error('Streaming failed across all model tiers.');
}
