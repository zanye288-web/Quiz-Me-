// ============================================================================
// QUIZ ME! 2.0 — UNIFIED AI SERVICE LAYER TEST SUITE
// Tests model config safety, JSON repair/parsing, cache LRU/TTL, error
// classification, cooldown failover readiness, and metrics snapshot accounting.
// ============================================================================

import { ThinkingLevel } from '@google/genai';
import {
  AI_MODELS,
  buildSafeGeminiConfig,
  classifyAIError,
  clearAICacheAndCooldownsForTests,
  formatReadableAIError,
  getAIHealthStatus,
  getAIMetricsSnapshot,
  getCachedAIResponse,
  isModelInCooldown,
  recordAIMetrics,
  resolveModelPlan,
  safeParseJsonResponse,
  setCachedAIResponse,
  setModelCooldown,
} from '../../server/services/AIService';

export function runAiServiceLayerTests(): {
  passed: number;
  failed: number;
  errors: string[];
} {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  ✓ ${testName}`);
    } else {
      failed++;
      errors.push(testName);
      console.error(`  ✗ ${testName}`);
    }
  }

  console.log('\n--- Running AI Service Layer Tests ---');
  clearAICacheAndCooldownsForTests();

  // 1. Safe JSON Parsing & Repair
  const fencedJson = 'Here is the result:\n```json\n{"quiz_title": "Calculus", "score": 10,}\n```\nEnjoy!';
  const parsed = safeParseJsonResponse<{ quiz_title: string; score: number }>(fencedJson);
  assert(parsed.quiz_title === 'Calculus' && parsed.score === 10, 'safeParseJsonResponse strips fences, prose, and trailing commas');

  const fallbackVal = safeParseJsonResponse('completely invalid non-json payload', { recovered: true });
  assert(fallbackVal.recovered === true, 'safeParseJsonResponse returns explicit fallback when payload is unparseable');

  // 2. Gemini 4 & 3.1 Safe Config Sanitization
  const sanitizedG4 = buildSafeGeminiConfig(
    {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      candidateCount: 2,
      thinkingBudget: 1024,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
    },
    AI_MODELS.PRIMARY_FAST,
    ThinkingLevel.MINIMAL
  );
  assert(
    !('temperature' in sanitizedG4) &&
      !('topP' in sanitizedG4) &&
      !('topK' in sanitizedG4) &&
      !('thinkingBudget' in sanitizedG4),
    'buildSafeGeminiConfig strips deprecated sampling parameters and thinkingBudget'
  );
  assert(
    (sanitizedG4.thinkingConfig as { thinkingLevel: ThinkingLevel }).thinkingLevel === ThinkingLevel.LOW,
    'buildSafeGeminiConfig clamps MINIMAL -> LOW on Gemini 4 primary model'
  );

  // Google Maps tool strips JSON mime/schema incompatibilities
  const mapsSanitized = buildSafeGeminiConfig(
    {
      tools: [{ googleMaps: {} }],
      responseMimeType: 'application/json',
      responseSchema: { type: 'object' },
    },
    AI_MODELS.PRIMARY_FAST,
    ThinkingLevel.LOW
  );
  assert(
    !('responseMimeType' in mapsSanitized) && !('responseSchema' in mapsSanitized),
    'buildSafeGeminiConfig removes JSON mime/schema when googleMaps tool is present'
  );

  // 3. Cache LRU & TTL Hit/Miss
  setCachedAIResponse('test-ns', { topic: 'Thermodynamics' }, { answer: 42 }, 60_000);
  const hit = getCachedAIResponse<{ answer: number }>('test-ns', { topic: 'Thermodynamics' });
  const miss = getCachedAIResponse('test-ns', { topic: 'Optics' });
  assert(hit?.answer === 42 && miss === null, 'AI cache stores and retrieves hashed structured payloads accurately');

  // 4. Cooldown & Model Plan Resolution
  setModelCooldown(AI_MODELS.PRIMARY_FAST, 10_000);
  assert(isModelInCooldown(AI_MODELS.PRIMARY_FAST) === true, 'setModelCooldown marks model as cooling down');
  const healthDuringCooldown = getAIHealthStatus();
  assert(
    healthDuringCooldown.cooldowns[AI_MODELS.PRIMARY_FAST] === true,
    'getAIHealthStatus exposes active primary model cooldown'
  );
  const instantPlan = resolveModelPlan('instant', false);
  assert(instantPlan[0].model === AI_MODELS.ULTRA_LITE, 'Instant latency profile prioritizes ultra-lite model');

  // 5. Error Classification & Metrics Aggregation
  assert(classifyAIError(new Error('429 RESOURCE_EXHAUSTED quota exceeded')) === 'RATE_LIMITED', 'Classifies 429 errors as RATE_LIMITED');
  assert(classifyAIError(new Error('AI request timed out after 8500ms')) === 'TIMEOUT', 'Classifies timeouts as TIMEOUT');
  assert(classifyAIError(new Error('Malformed JSON schema output')) === 'MALFORMED_OUTPUT', 'Classifies JSON errors as MALFORMED_OUTPUT');
  const readableErr = formatReadableAIError(
    'All Gemini AI model tiers failed. Last error: {"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
  );
  assert(
    readableErr === 'HTTP 503: This model is currently experiencing high demand.',
    'formatReadableAIError extracts clean status + message from wrapped SDK JSON errors'
  );

  recordAIMetrics({
    operation: 'quiz_generation',
    capability: 'question_generation',
    model: AI_MODELS.PRIMARY_FAST,
    latencyMs: 420,
    cacheHit: false,
    success: true,
    totalTokens: 150,
  });
  recordAIMetrics({
    operation: 'answer_marking',
    capability: 'answer_marking',
    model: AI_MODELS.ULTRA_LITE,
    latencyMs: 180,
    cacheHit: false,
    success: false,
    malformedOutput: true,
    errorCode: 'MALFORMED_OUTPUT',
  });
  const snapshot = getAIMetricsSnapshot();
  assert(snapshot.totalCalls === 2, 'getAIMetricsSnapshot counts total calls');
  assert(snapshot.malformedOutputsCount === 1, 'getAIMetricsSnapshot tracks malformed outputs count');
  assert(snapshot.totalTokensConsumed === 150, 'getAIMetricsSnapshot aggregates token usage');
  assert(snapshot.byOperation['quiz_generation']?.calls === 1, 'getAIMetricsSnapshot groups metrics by operation');

  clearAICacheAndCooldownsForTests();
  console.log(`\nAI Service Layer Results: ${passed} passed, ${failed} failed.\n`);
  return { passed, failed, errors };
}
