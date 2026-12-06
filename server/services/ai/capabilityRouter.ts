// ============================================================================
// QUIZ ME! 2.0 — UNIFIED AI CAPABILITY REGISTRY & ROUTER
// Organizes all AI operations across the 8 required pedagogical capabilities.
// ============================================================================

import {
  AICapability,
  AILatencyProfile,
  AI_MODELS,
  executeCentralGeminiCall,
  getCachedAIResponse,
  recordAIMetrics,
  safeParseJsonResponse,
  setCachedAIResponse,
} from '../AIService';

export interface CapabilityDescriptor {
  capability: AICapability;
  defaultProfile: AILatencyProfile;
  preferredModel: string;
  supportsStreaming: boolean;
  cacheTtlMs: number;
  description: string;
}

export const AI_CAPABILITY_REGISTRY: Record<AICapability, CapabilityDescriptor> = {
  tutoring: {
    capability: 'tutoring',
    defaultProfile: 'fast',
    preferredModel: AI_MODELS.PRIMARY_FAST,
    supportsStreaming: true,
    cacheTtlMs: 0,
    description: 'Socratic & calibrated personal academic tutoring across 6 explanation modes.',
  },
  question_generation: {
    capability: 'question_generation',
    defaultProfile: 'fast',
    preferredModel: AI_MODELS.PRIMARY_FAST,
    supportsStreaming: false,
    cacheTtlMs: 10 * 60 * 1000,
    description: 'Curriculum-calibrated multi-format question generation with source/URL grounding.',
  },
  question_verification: {
    capability: 'question_verification',
    defaultProfile: 'instant',
    preferredModel: AI_MODELS.ULTRA_LITE,
    supportsStreaming: false,
    cacheTtlMs: 30 * 60 * 1000,
    description: 'Zero-fabrication factual & answer-key consistency verification.',
  },
  answer_marking: {
    capability: 'answer_marking',
    defaultProfile: 'instant',
    preferredModel: AI_MODELS.ULTRA_LITE,
    supportsStreaming: false,
    cacheTtlMs: 15 * 60 * 1000,
    description: 'Rubric & mathematical equivalence grading for typed and handwritten responses.',
  },
  explanations: {
    capability: 'explanations',
    defaultProfile: 'fast',
    preferredModel: AI_MODELS.PRIMARY_FAST,
    supportsStreaming: true,
    cacheTtlMs: 30 * 60 * 1000,
    description: 'Step-by-step rationale & misconception diagnosis explanations.',
  },
  note_generation: {
    capability: 'note_generation',
    defaultProfile: 'balanced',
    preferredModel: AI_MODELS.PRIMARY_FAST,
    supportsStreaming: false,
    cacheTtlMs: 20 * 60 * 1000,
    description: 'Structured study notes, executive summaries, and exam cram sheets.',
  },
  learning_recommendations: {
    capability: 'learning_recommendations',
    defaultProfile: 'fast',
    preferredModel: AI_MODELS.PRIMARY_FAST,
    supportsStreaming: false,
    cacheTtlMs: 15 * 60 * 1000,
    description: 'Targeted next-activity recommendations driven by student topic mastery gaps.',
  },
  image_assisted_learning: {
    capability: 'image_assisted_learning',
    defaultProfile: 'balanced',
    preferredModel: AI_MODELS.PRIMARY_FAST,
    supportsStreaming: false,
    cacheTtlMs: 15 * 60 * 1000,
    description: 'Worksheet OCR scanning, diagram interpretation, and verified educational imagery.',
  },
};

export interface StructuredCapabilityParams<T> {
  capability: AICapability;
  operationName: string;
  contents: unknown;
  config?: Record<string, unknown>;
  cacheKeyPayload?: unknown;
  validate: (parsed: unknown) => parsed is T;
  repairPrompt?: string;
}

/**
 * Executes a schema-validated structured JSON AI capability call with optional caching
 * and automatic 1-shot structural repair if the primary model returns malformed JSON.
 */
export async function executeStructuredCapability<T>(
  params: StructuredCapabilityParams<T>
): Promise<{ data: T; modelUsed: string; cacheHit: boolean }> {
  const descriptor = AI_CAPABILITY_REGISTRY[params.capability];

  if (params.cacheKeyPayload !== undefined && descriptor.cacheTtlMs > 0) {
    const cached = getCachedAIResponse<T>(params.operationName, params.cacheKeyPayload);
    if (cached && params.validate(cached)) {
      recordAIMetrics({
        operation: params.operationName,
        capability: params.capability,
        model: descriptor.preferredModel,
        latencyMs: 1,
        cacheHit: true,
        success: true,
      });
      return { data: cached, modelUsed: 'cache', cacheHit: true };
    }
  }

  const firstRun = await executeCentralGeminiCall({
    contents: params.contents,
    config: params.config,
    profile: descriptor.defaultProfile,
    operationName: params.operationName,
  });

  try {
    const parsed = safeParseJsonResponse<unknown>(firstRun.text);
    if (params.validate(parsed)) {
      if (params.cacheKeyPayload !== undefined && descriptor.cacheTtlMs > 0) {
        setCachedAIResponse(params.operationName, params.cacheKeyPayload, parsed, descriptor.cacheTtlMs);
      }
      return { data: parsed, modelUsed: firstRun.modelUsed, cacheHit: false };
    }
  } catch {
    // Fall through to 1-shot repair attempt
  }

  recordAIMetrics({
    operation: `${params.operationName}:repair`,
    capability: params.capability,
    model: firstRun.modelUsed,
    latencyMs: firstRun.latencyMs,
    cacheHit: false,
    success: false,
    malformedOutput: true,
    errorCode: 'MALFORMED_OUTPUT',
    errorMessage: 'Primary output failed runtime schema validation; attempting structured repair.',
  });

  const repairRun = await executeCentralGeminiCall({
    contents: `${params.repairPrompt || 'Repair the following output into strictly valid raw JSON matching the required schema. Do not include markdown prose.'}\n\nRAW OUTPUT:\n${firstRun.text.slice(0, 12_000)}`,
    config: { ...(params.config || {}), responseMimeType: 'application/json' },
    profile: 'instant',
    operationName: `${params.operationName}:repair`,
  });

  const repairedParsed = safeParseJsonResponse<unknown>(repairRun.text);
  if (!params.validate(repairedParsed)) {
    throw new Error(`Structured AI output for ${params.operationName} failed schema validation after repair.`);
  }

  if (params.cacheKeyPayload !== undefined && descriptor.cacheTtlMs > 0) {
    setCachedAIResponse(params.operationName, params.cacheKeyPayload, repairedParsed, descriptor.cacheTtlMs);
  }
  return { data: repairedParsed, modelUsed: repairRun.modelUsed, cacheHit: false };
}
