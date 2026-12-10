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
  if (msg.includes('404') || msg.includes('503') || msg.includes('unavailable') || msg.includes('not_found') || msg.includes('high demand')) {
    return 'MODEL_UNAVAILABLE';
  }
  return 'UNKNOWN';
}

/**
 * Extracts a clean, human-readable message from nested Gemini SDK JSON errors.
 */
export function formatReadableAIError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown AI error');
  const trimmed = raw
    .replace(/^All Gemini AI model tiers failed\.\s*Last error:\s*/i, '')
    .trim();

  const jsonStart = trimmed.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as Record<string, any>;
      const nested = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed;
      if (typeof nested?.message === 'string' && nested.message.trim()) {
        const prefix = nested?.code ? `HTTP ${nested.code}: ` : '';
        return `${prefix}${nested.message.trim()}`;
      }
    } catch {
      const match = trimmed.match(/"message"\s*:\s*"([^"]+)"/);
      if (match?.[1]) return match[1].trim();
    }
  }
  return trimmed || 'AI service encountered an unexpected error.';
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
// 1. IN-MEMORY LRU + TTL + STALE-FALLBACK CACHE & IN-FLIGHT COALESCING (<2ms)
// ============================================================================
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
}

const MAX_CACHE_ENTRIES = 1000;
const DEFAULT_STALE_WINDOW_MS = 24 * 60 * 60 * 1000; // 24h emergency stale window for 503 resilience
const aiResponseCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

let coalescedHitsCount = 0;
let staleFallbackHitsCount = 0;

function canonicalizeForKey(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.trim().replace(/\s+/g, ' ');
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeForKey);
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) sorted[k] = canonicalizeForKey(v);
    }
    return sorted;
  }
  return value;
}

function normalizeCacheKey(namespace: string, payload: unknown): string {
  try {
    const canonical = canonicalizeForKey(payload);
    const serialized = typeof canonical === 'string' ? canonical : JSON.stringify(canonical);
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
  const now = Date.now();
  if (now > entry.expiresAt) {
    if (now > entry.staleUntil) {
      aiResponseCache.delete(key);
    }
    return null;
  }
  // Refresh LRU order
  aiResponseCache.delete(key);
  aiResponseCache.set(key, entry);
  return entry.value as T;
}

export function getStaleCachedAIResponse<T>(namespace: string, payload: unknown): T | null {
  const key = normalizeCacheKey(namespace, payload);
  const entry = aiResponseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.staleUntil) {
    aiResponseCache.delete(key);
    return null;
  }
  staleFallbackHitsCount += 1;
  return entry.value as T;
}

export function setCachedAIResponse<T>(
  namespace: string,
  payload: unknown,
  value: T,
  ttlMs = 15 * 60 * 1000,
  staleWindowMs = DEFAULT_STALE_WINDOW_MS
): void {
  const key = normalizeCacheKey(namespace, payload);
  if (aiResponseCache.has(key)) {
    aiResponseCache.delete(key);
  } else if (aiResponseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = aiResponseCache.keys().next().value;
    if (oldestKey) aiResponseCache.delete(oldestKey);
  }
  const expiresAt = Date.now() + ttlMs;
  aiResponseCache.set(key, {
    value,
    expiresAt,
    staleUntil: expiresAt + Math.max(0, staleWindowMs),
  });
}

/**
 * Deduplicates simultaneous identical in-flight async calls so N concurrent
 * learners share 1 upstream AI call, preventing burst quota stampedes.
 */
export async function coalesceAIRequest<T>(
  namespace: string,
  payload: unknown,
  factory: () => Promise<T>
): Promise<T> {
  const key = normalizeCacheKey(namespace, payload);
  const existing = inFlightRequests.get(key);
  if (existing) {
    coalescedHitsCount += 1;
    return existing as Promise<T>;
  }
  const promise = (async () => {
    try {
      return await factory();
    } finally {
      inFlightRequests.delete(key);
    }
  })();
  inFlightRequests.set(key, promise);
  return promise;
}

/**
 * Unified smart-cache wrapper: checks fresh cache -> coalesces in-flight calls ->
 * caches fresh results -> serves emergency stale cache if upstream temporarily spikes (429/503/timeout).
 */
export async function withAISmartCache<T>(
  namespace: string,
  payload: unknown,
  factory: () => Promise<T>,
  ttlMs = 15 * 60 * 1000
): Promise<T> {
  const fresh = getCachedAIResponse<T>(namespace, payload);
  if (fresh !== null) return fresh;

  return coalesceAIRequest<T>(namespace, payload, async () => {
    const doubleCheck = getCachedAIResponse<T>(namespace, payload);
    if (doubleCheck !== null) return doubleCheck;

    try {
      const value = await factory();
      setCachedAIResponse(namespace, payload, value, ttlMs);
      return value;
    } catch (err) {
      const code = classifyAIError(err);
      if (code === 'MODEL_UNAVAILABLE' || code === 'RATE_LIMITED' || code === 'TIMEOUT') {
        const stale = getStaleCachedAIResponse<T>(namespace, payload);
        if (stale !== null) {
          return stale;
        }
      }
      throw err;
    }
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
// 2. BOUNDED PRIORITY CONCURRENCY SEMAPHORE & ADAPTIVE CIRCUIT BREAKER
// ============================================================================
export type AICallPriority = 'interactive' | 'standard' | 'background';

const MAX_CONCURRENT_UPSTREAM_AI = Math.max(
  4,
  Math.min(48, Number(process.env.AI_MAX_CONCURRENCY) || 16)
);
const MAX_AI_QUEUE_DEPTH = 140;

interface QueuedWaiter {
  priorityRank: number;
  resolve: () => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let activeUpstreamRequests = 0;
let peakConcurrentRequests = 0;
let totalQueuedServed = 0;
const concurrencyWaitQueue: QueuedWaiter[] = [];

function getPriorityRank(priority: AICallPriority): number {
  if (priority === 'interactive') return 0;
  if (priority === 'standard') return 1;
  return 2;
}

export function getAIConcurrencySnapshot() {
  return {
    activeRequests: activeUpstreamRequests,
    queuedRequests: concurrencyWaitQueue.length,
    maxConcurrency: MAX_CONCURRENT_UPSTREAM_AI,
    peakConcurrentRequests,
    totalQueuedServed,
    coalescedHits: coalescedHitsCount,
    staleFallbackHits: staleFallbackHitsCount,
    inFlightCoalescedCount: inFlightRequests.size,
  };
}

async function acquireConcurrencySlot(
  priority: AICallPriority = 'standard',
  queueTimeoutMs = 15_000
): Promise<() => void> {
  if (activeUpstreamRequests < MAX_CONCURRENT_UPSTREAM_AI) {
    activeUpstreamRequests += 1;
    if (activeUpstreamRequests > peakConcurrentRequests) {
      peakConcurrentRequests = activeUpstreamRequests;
    }
    return () => releaseConcurrencySlot();
  }

  if (concurrencyWaitQueue.length >= MAX_AI_QUEUE_DEPTH) {
    throw new AIServiceError(
      'AI engine is handling peak learner traffic right now. Please retry in a few seconds.',
      'MODEL_UNAVAILABLE'
    );
  }

  await new Promise<void>((resolve, reject) => {
    const priorityRank = getPriorityRank(priority);
    const waiter: QueuedWaiter = {
      priorityRank,
      resolve: () => {
        clearTimeout(waiter.timer);
        totalQueuedServed += 1;
        resolve();
      },
      reject: (err: Error) => {
        clearTimeout(waiter.timer);
        reject(err);
      },
      timer: setTimeout(() => {
        const idx = concurrencyWaitQueue.indexOf(waiter);
        if (idx >= 0) concurrencyWaitQueue.splice(idx, 1);
        reject(new AIServiceError('AI request queue timed out under heavy load.', 'TIMEOUT'));
      }, queueTimeoutMs),
    };

    // Insert keeping highest priority (lowest rank) ahead of lower-priority background tasks
    let insertIdx = concurrencyWaitQueue.length;
    for (let i = 0; i < concurrencyWaitQueue.length; i++) {
      if (concurrencyWaitQueue[i].priorityRank > priorityRank) {
        insertIdx = i;
        break;
      }
    }
    concurrencyWaitQueue.splice(insertIdx, 0, waiter);
  });

  activeUpstreamRequests += 1;
  if (activeUpstreamRequests > peakConcurrentRequests) {
    peakConcurrentRequests = activeUpstreamRequests;
  }
  return () => releaseConcurrencySlot();
}

function releaseConcurrencySlot(): void {
  activeUpstreamRequests = Math.max(0, activeUpstreamRequests - 1);
  if (activeUpstreamRequests < MAX_CONCURRENT_UPSTREAM_AI && concurrencyWaitQueue.length > 0) {
    const next = concurrencyWaitQueue.shift();
    if (next) next.resolve();
  }
}

const modelCooldowns = new Map<string, number>();
const modelFailureStreaks = new Map<string, number>();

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
  const nextStreak = (modelFailureStreaks.get(model) || 0) + 1;
  modelFailureStreaks.set(model, nextStreak);
  const multiplier = Math.min(4, Math.pow(2, Math.min(2, nextStreak - 1)));
  const scaledMs = Math.min(300_000, Math.max(ms, ms * multiplier));
  modelCooldowns.set(model, Date.now() + scaledMs);
}

export function clearModelFailureStreak(model: string): void {
  modelFailureStreaks.delete(model);
  modelCooldowns.delete(model);
}

export function clearAICacheAndCooldownsForTests(): void {
  aiResponseCache.clear();
  modelCooldowns.clear();
  modelFailureStreaks.clear();
  inFlightRequests.clear();
  aiMetricsBuffer.length = 0;
  coalescedHitsCount = 0;
  staleFallbackHitsCount = 0;
  totalQueuedServed = 0;
  peakConcurrentRequests = 0;
}

export function getAIHealthStatus(): {
  configured: boolean;
  primaryModel: string;
  fallbackModel: string;
  transcribeModel: string;
  cooldowns: Record<string, boolean>;
  status: 'healthy' | 'degraded' | 'unconfigured';
  concurrency: ReturnType<typeof getAIConcurrencySnapshot>;
  cache: { entries: number; maxEntries: number };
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
    concurrency: getAIConcurrencySnapshot(),
    cache: {
      entries: aiResponseCache.size,
      maxEntries: MAX_CACHE_ENTRIES,
    },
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
        { model: AI_MODELS.ULTRA_LITE, thinkingLevel: ThinkingLevel.HIGH },
      ];
    case 'deep':
      return [
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.HIGH },
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.MEDIUM },
        { model: AI_MODELS.ULTRA_LITE, thinkingLevel: ThinkingLevel.HIGH },
      ];
    case 'balanced':
      return [
        { model: AI_MODELS.PRIMARY_FAST, thinkingLevel: ThinkingLevel.MEDIUM },
        { model: AI_MODELS.ULTRA_LITE, thinkingLevel: ThinkingLevel.MEDIUM },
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
  priority?: AICallPriority;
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

  const releaseSlot = await acquireConcurrencySlot(params.priority || 'standard');
  try {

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
  const failedModelsThisCall = new Set<string>();

  for (let i = 0; i < orderedPlan.length; i++) {
    const { model, thinkingLevel } = orderedPlan[i];
    const hasRemainingAlternateModel = orderedPlan
      .slice(i + 1)
      .some((step) => step.model !== model && !failedModelsThisCall.has(step.model));

    if (failedModelsThisCall.has(model) && (hasRemainingAlternateModel || i < orderedPlan.length - 1)) {
      continue;
    }
    if (isModelInCooldown(model) && i < orderedPlan.length - 1) {
      continue;
    }

    const baseConfig: Record<string, unknown> = { ...(params.config || {}) };
    if (tools.length > 0) {
      baseConfig.tools = tools;
    }
    let safeConfig = buildSafeGeminiConfig(baseConfig, model, thinkingLevel);

    const profile = params.profile || 'fast';
    // Generous budgets for deep/genius XHIGH reasoning while ensuring fast failover on hangs
    const timeoutMs =
      profile === 'genius'
        ? 50_000
        : profile === 'deep'
          ? 36_000
          : profile === 'balanced'
            ? 24_000
            : profile === 'instant'
              ? 10_000
              : 18_000;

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
          clearModelFailureStreak(model);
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

        lastError = new Error(`Model ${model} returned an empty response.`);
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const lower = msg.toLowerCase();

        if (lower.includes('timed out') || lower.includes('timeout')) {
          setModelCooldown(model, 90_000);
          failedModelsThisCall.add(model);
          break; // Cool stalled tier down and immediately fail over
        }

        if (
          lower.includes('429') ||
          lower.includes('quota') ||
          lower.includes('resource_exhausted') ||
          lower.includes('rate')
        ) {
          setModelCooldown(model, 60_000);
          failedModelsThisCall.add(model);
          break; // Immediate failover without waiting
        }

        if (lower.includes('404') || lower.includes('not_found')) {
          setModelCooldown(model, 300_000);
          failedModelsThisCall.add(model);
          break; // Immediate failover
        }

        // If tools + structured JSON schema triggered a 400 invalid argument, retry cleanly without tools
        if (
          (lower.includes('400') || lower.includes('invalid_argument')) &&
          safeConfig.tools &&
          (safeConfig.responseSchema || safeConfig.responseMimeType) &&
          attempt === 0
        ) {
          const stripped = { ...safeConfig };
          delete stripped.tools;
          safeConfig = stripped;
          continue;
        }

        if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand') || lower.includes('502') || lower.includes('504')) {
          setModelCooldown(model, 20_000);
          failedModelsThisCall.add(model);
          if (!hasRemainingAlternateModel && attempt === 0) {
            const jitter = 300 + Math.floor(Math.random() * 200);
            await new Promise((r) => setTimeout(r, jitter));
            continue;
          }
          // Immediately jump to healthy alternate model (e.g. ULTRA_LITE) instead of retrying overloaded tier
          break;
        }

        failedModelsThisCall.add(model);
        break;
      }
    }
  }

  const finalErrMsg = formatReadableAIError(lastError);
  recordAIMetrics({
    operation: params.operationName || params.profile || 'fast',
    model: orderedPlan[0]?.model || AI_MODELS.PRIMARY_FAST,
    latencyMs: Date.now() - startedAt,
    cacheHit: false,
    success: false,
    errorCode: classifyAIError(lastError),
    errorMessage: finalErrMsg,
  });

  throw new Error(`All Gemini AI model tiers failed. Last error: ${finalErrMsg}`);
  } finally {
    releaseSlot();
  }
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
  priority?: AICallPriority;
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

  const releaseSlot = await acquireConcurrencySlot(params.priority || 'interactive');
  try {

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

      clearModelFailureStreak(model);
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
        setModelCooldown(model, 90_000);
      } else if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
        setModelCooldown(model, 60_000);
      } else if (lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
        setModelCooldown(model, 20_000);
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

  const finalErrMsg = formatReadableAIError(lastError);
  recordAIMetrics({
    operation: params.operationName || 'stream',
    model: orderedPlan[0]?.model || AI_MODELS.PRIMARY_FAST,
    latencyMs: Date.now() - startedAt,
    cacheHit: false,
    success: false,
    errorCode: classifyAIError(lastError),
    errorMessage: finalErrMsg,
  });

  throw new Error(finalErrMsg || 'Streaming failed across all model tiers.');
  } finally {
    releaseSlot();
  }
}
