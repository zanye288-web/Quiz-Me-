// ============================================================================
// PROVIDER-INDEPENDENT AI ABSTRACTION LAYER & USAGE QUOTA GOVERNANCE
// Supports configurable model profiles, fallback chains, custom test adapters,
// and per-user/session token + call budgets without leaking credentials.
// ============================================================================

import { Type } from '@google/genai';
import {
  executeCentralGeminiCall,
  safeParseJsonResponse,
  AI_MODELS,
  type AILatencyProfile,
} from '../AIService';
import type {
  AIModelProfileConfig,
  AIProviderId,
  AIUsageQuotaStatus,
} from '../../../src/types/aiAssistant';

export interface AIProviderCompletionRequest {
  operationName: string;
  systemPrompt: string;
  userPrompt: string;
  responseMimeType?: 'application/json' | 'text/plain';
  profile?: AILatencyProfile;
  modelProfileId?: string;
  inlineMedia?: Array<{ mimeType: string; base64Data: string }>;
  jsonSchemaHint?: Record<string, unknown>;
}

export interface AIProviderCompletionResponse {
  text: string;
  providerId: AIProviderId;
  modelProfileId: string;
  modelDisplayName: string;
  latencyMs: number;
  estimatedTokens: number;
}

export interface AIProviderAdapter {
  readonly providerId: AIProviderId;
  readonly displayName: string;
  isAvailable(): boolean;
  complete(
    request: AIProviderCompletionRequest,
    profile: AIModelProfileConfig
  ): Promise<AIProviderCompletionResponse>;
}

export const DEFAULT_MODEL_PROFILES: AIModelProfileConfig[] = [
  {
    id: 'balanced_tutor',
    providerId: 'gemini',
    displayName: 'Academic Tutor — Balanced Reasoning',
    modelAlias: AI_MODELS.PRIMARY_FAST,
    latencyTier: 'fast',
    supportsMultimodal: true,
    maxContextChars: 48_000,
    dailyRequestCap: 250,
    dailyTokenCap: 450_000,
  },
  {
    id: 'deep_reasoning',
    providerId: 'gemini',
    displayName: 'Deep Conceptual Synthesis',
    modelAlias: AI_MODELS.PRIMARY_FAST,
    latencyTier: 'deep',
    supportsMultimodal: true,
    maxContextChars: 64_000,
    dailyRequestCap: 150,
    dailyTokenCap: 500_000,
  },
  {
    id: 'rapid_checks',
    providerId: 'gemini',
    displayName: 'Instant Comprehension Checks',
    modelAlias: AI_MODELS.ULTRA_LITE,
    latencyTier: 'instant',
    supportsMultimodal: true,
    maxContextChars: 24_000,
    dailyRequestCap: 400,
    dailyTokenCap: 350_000,
  },
];

// ============================================================================
// Per-User Daily Usage & Token Quota Tracker (Server-Authoritative)
// ============================================================================

interface DailyQuotaBucket {
  dayKey: string;
  requests: number;
  tokens: number;
}

export class UsageQuotaTracker {
  private readonly store = new Map<string, DailyQuotaBucket>();

  private getTodayKey(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private getResetIso(): string {
    const tomorrow = new Date();
    tomorrow.setUTCHours(24, 0, 0, 0);
    return tomorrow.toISOString();
  }

  private getOrCreateBucket(userKey: string): DailyQuotaBucket {
    const dayKey = this.getTodayKey();
    const existing = this.store.get(userKey);
    if (!existing || existing.dayKey !== dayKey) {
      const fresh: DailyQuotaBucket = { dayKey, requests: 0, tokens: 0 };
      this.store.set(userKey, fresh);
      return fresh;
    }
    return existing;
  }

  getStatus(
    userKey: string,
    limits: { dailyRequestCap: number; dailyTokenCap: number }
  ): AIUsageQuotaStatus {
    const bucket = this.getOrCreateBucket(userKey);
    const remainingRequests = Math.max(0, limits.dailyRequestCap - bucket.requests);
    const remainingTokens = Math.max(0, limits.dailyTokenCap - bucket.tokens);
    return {
      userKey,
      requestsUsedToday: bucket.requests,
      dailyRequestCap: limits.dailyRequestCap,
      tokensUsedToday: bucket.tokens,
      dailyTokenCap: limits.dailyTokenCap,
      remainingRequests,
      remainingTokens,
      resetAtIso: this.getResetIso(),
      isExceeded: remainingRequests <= 0 || remainingTokens <= 0,
    };
  }

  consume(
    userKey: string,
    estimatedTokens: number,
    limits: { dailyRequestCap: number; dailyTokenCap: number }
  ): AIUsageQuotaStatus {
    const status = this.getStatus(userKey, limits);
    if (status.isExceeded) {
      throw new Error(
        `Daily AI learning quota reached (${status.requestsUsedToday}/${status.dailyRequestCap} requests). Quota resets at ${status.resetAtIso}.`
      );
    }
    const bucket = this.getOrCreateBucket(userKey);
    bucket.requests += 1;
    bucket.tokens += Math.max(1, Math.round(estimatedTokens));
    return this.getStatus(userKey, limits);
  }

  resetForTests(): void {
    this.store.clear();
  }
}

export function estimateTokenCount(text: string): number {
  if (!text) return 1;
  return Math.max(1, Math.ceil(text.length / 4));
}

// ============================================================================
// Default Gemini Adapter (Delegates exclusively to server AIService)
// ============================================================================

export class GeminiProviderAdapter implements AIProviderAdapter {
  readonly providerId: AIProviderId = 'gemini';
  readonly displayName = 'Central Gemini Learning Engine';

  isAvailable(): boolean {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  }

  async complete(
    request: AIProviderCompletionRequest,
    profile: AIModelProfileConfig
  ): Promise<AIProviderCompletionResponse> {
    if (!this.isAvailable()) {
      throw new Error('GEMINI_API_KEY is not configured in server environment.');
    }

    const parts: Array<Record<string, unknown>> = [
      { text: `${request.systemPrompt}\n\n${request.userPrompt}` },
    ];
    if (Array.isArray(request.inlineMedia)) {
      for (const media of request.inlineMedia.slice(0, 4)) {
        parts.push({
          inlineData: {
            mimeType: media.mimeType,
            data: media.base64Data,
          },
        });
      }
    }

    const config: Record<string, unknown> = {
      systemInstruction: request.systemPrompt,
    };
    if (request.responseMimeType === 'application/json') {
      config.responseMimeType = 'application/json';
    }

    const res = await executeCentralGeminiCall({
      contents: [{ role: 'user', parts }],
      config,
      profile: request.profile || profile.latencyTier,
      preferredModels: [profile.modelAlias, AI_MODELS.PRIMARY_FAST, AI_MODELS.ULTRA_LITE],
      operationName: request.operationName,
    });

    const usageMeta = (res.response as { usageMetadata?: { totalTokenCount?: number } })
      ?.usageMetadata;
    const totalTokens =
      usageMeta?.totalTokenCount ||
      estimateTokenCount(request.systemPrompt + request.userPrompt + res.text);

    return {
      text: res.text,
      providerId: this.providerId,
      modelProfileId: profile.id,
      modelDisplayName: profile.displayName,
      latencyMs: res.latencyMs,
      estimatedTokens: totalTokens,
    };
  }
}

// ============================================================================
// Provider Registry with Configurable Routing, Failover & Test Isolation
// ============================================================================

export class AIProviderRegistry {
  private readonly adapters = new Map<AIProviderId, AIProviderAdapter>();
  private readonly profiles = new Map<string, AIModelProfileConfig>();
  readonly quotaTracker = new UsageQuotaTracker();

  constructor() {
    this.registerAdapter(new GeminiProviderAdapter());
    for (const p of DEFAULT_MODEL_PROFILES) {
      this.profiles.set(p.id, p);
    }
  }

  registerAdapter(adapter: AIProviderAdapter): void {
    this.adapters.set(adapter.providerId, adapter);
  }

  registerProfile(profile: AIModelProfileConfig): void {
    this.profiles.set(profile.id, profile);
  }

  listProfiles(): AIModelProfileConfig[] {
    return Array.from(this.profiles.values()).map((p) => ({ ...p }));
  }

  resolveProfile(profileId?: string): AIModelProfileConfig {
    if (profileId && this.profiles.has(profileId)) {
      return this.profiles.get(profileId)!;
    }
    return this.profiles.get('balanced_tutor') || DEFAULT_MODEL_PROFILES[0];
  }

  async completeWithQuota(params: {
    userKey: string;
    request: AIProviderCompletionRequest;
    fallbackHandler?: () => AIProviderCompletionResponse;
  }): Promise<{
    response: AIProviderCompletionResponse;
    quota: AIUsageQuotaStatus;
    usedFallback: boolean;
  }> {
    const profile = this.resolveProfile(params.request.modelProfileId);
    const quotaLimits = {
      dailyRequestCap: profile.dailyRequestCap,
      dailyTokenCap: profile.dailyTokenCap,
    };

    const preCheck = this.quotaTracker.getStatus(params.userKey, quotaLimits);
    if (preCheck.isExceeded) {
      throw new Error(
        `Daily AI usage quota reached (${preCheck.requestsUsedToday}/${preCheck.dailyRequestCap} requests). Try again after ${preCheck.resetAtIso}.`
      );
    }

    const adapter = this.adapters.get(profile.providerId);
    if (adapter && adapter.isAvailable()) {
      try {
        const res = await adapter.complete(params.request, profile);
        const quota = this.quotaTracker.consume(params.userKey, res.estimatedTokens, quotaLimits);
        return { response: res, quota, usedFallback: false };
      } catch (err) {
        if (!params.fallbackHandler) {
          throw err;
        }
      }
    }

    if (params.fallbackHandler) {
      const fb = params.fallbackHandler();
      const quota = this.quotaTracker.consume(params.userKey, fb.estimatedTokens, quotaLimits);
      return { response: fb, quota, usedFallback: true };
    }

    throw new Error(`Configured AI provider "${profile.providerId}" is currently unavailable.`);
  }

  async completeStructuredWithQuota<T>(params: {
    userKey: string;
    request: AIProviderCompletionRequest;
    validate: (parsed: unknown) => parsed is T;
    fallbackData: () => T;
  }): Promise<{
    data: T;
    providerId: AIProviderId;
    modelDisplayName: string;
    latencyMs: number;
    quota: AIUsageQuotaStatus;
    usedFallback: boolean;
  }> {
    const started = Date.now();
    const { response, quota, usedFallback } = await this.completeWithQuota({
      userKey: params.userKey,
      request: { ...params.request, responseMimeType: 'application/json' },
      fallbackHandler: () => {
        const fbData = params.fallbackData();
        const serialized = JSON.stringify(fbData);
        return {
          text: serialized,
          providerId: 'deterministic_fallback',
          modelProfileId: params.request.modelProfileId || 'balanced_tutor',
          modelDisplayName: 'Grounded Curriculum Reasoner (Offline-Safe Fallback)',
          latencyMs: Math.max(1, Date.now() - started),
          estimatedTokens: estimateTokenCount(serialized),
        };
      },
    });

    try {
      const parsed = safeParseJsonResponse<unknown>(response.text);
      if (params.validate(parsed)) {
        return {
          data: parsed,
          providerId: response.providerId,
          modelDisplayName: response.modelDisplayName,
          latencyMs: response.latencyMs,
          quota,
          usedFallback,
        };
      }
    } catch {
      // Fall through cleanly to deterministic fallback structure so learner never gets broken UI
    }

    const repairedFallback = params.fallbackData();
    return {
      data: repairedFallback,
      providerId: 'deterministic_fallback',
      modelDisplayName: 'Verified Structured Fallback',
      latencyMs: Math.max(1, Date.now() - started),
      quota,
      usedFallback: true,
    };
  }
}

export const aiProviderRegistry = new AIProviderRegistry();

// Export helper schema type reference to keep structured output checks consistent
export { Type as GeminiSchemaType };
