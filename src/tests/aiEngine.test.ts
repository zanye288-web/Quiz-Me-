import { ThinkingLevel } from '@google/genai';
import {
  AI_MODELS,
  resolveModelPlan,
  buildSafeGeminiConfig,
  extractUrlsFromText,
  setCachedAIResponse,
  getCachedAIResponse,
  safeParseJsonResponse,
  withTimeout,
} from '../../server/services/AIService';
import {
  generateQuizFromAI,
  askTutorStreamAI,
  geminiChatbotStreamAI,
  researchTopicAI,
  researchTopicStreamAI,
} from '../../server/geminiService';
import { parseFriendlyError, formatFriendlyErrorMessage } from '../utils/friendlyErrors';

export async function runAiEngineTests(): Promise<{ passed: number; failed: number }> {
  console.log('\n--- Running Gemini 4 Central AI Engine Test Suite ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // 1. Model constants check
  assert(AI_MODELS.PRIMARY_FAST === 'gemini-4-hydrogen', 'Primary fast model is gemini-4-hydrogen');
  assert(AI_MODELS.ULTRA_LITE === 'gemini-3.1-flash-lite', 'Ultra-lite model is gemini-3.1-flash-lite');
  assert(AI_MODELS.TRANSCRIBE === 'gemini-3.5-transcribe', 'Transcribe model is gemini-3.5-transcribe');

  // 2. ThinkingLevel routing plan
  const instantPlan = resolveModelPlan('instant', false);
  assert(
    instantPlan[0].model === AI_MODELS.ULTRA_LITE && instantPlan[0].thinkingLevel === ThinkingLevel.MINIMAL,
    'Instant profile routes to gemini-3.1-flash-lite with MINIMAL thinking'
  );

  const fastPlan = resolveModelPlan('fast', false);
  assert(
    fastPlan[0].model === AI_MODELS.PRIMARY_FAST && fastPlan[0].thinkingLevel === ThinkingLevel.LOW,
    'Fast profile routes to gemini-4-hydrogen with LOW thinking'
  );

  const balancedPlan = resolveModelPlan('balanced', false);
  assert(
    balancedPlan[0].model === AI_MODELS.PRIMARY_FAST && balancedPlan[0].thinkingLevel === ThinkingLevel.MEDIUM,
    'Balanced profile routes to gemini-4-hydrogen with MEDIUM thinking'
  );

  const deepPlan = resolveModelPlan('deep', false);
  assert(
    deepPlan[0].model === AI_MODELS.PRIMARY_FAST &&
      deepPlan[0].thinkingLevel === ThinkingLevel.HIGH &&
      deepPlan.some((step) => step.model === AI_MODELS.ULTRA_LITE),
    'Deep research profile routes to gemini-4-hydrogen HIGH with ULTRA_LITE cross-model fallback'
  );

  const geniusPlan = resolveModelPlan('genius', false);
  assert(
    geniusPlan[0].model === AI_MODELS.PRIMARY_FAST &&
      geniusPlan[0].thinkingLevel === ThinkingLevel.XHIGH &&
      geniusPlan[1].model === AI_MODELS.PRIMARY_FAST &&
      geniusPlan[1].thinkingLevel === ThinkingLevel.HIGH &&
      geniusPlan[2]?.model === AI_MODELS.ULTRA_LITE,
    'Genius profile keeps XHIGH/HIGH on PRIMARY_FAST and includes ULTRA_LITE cross-model backup'
  );

  const toolPlan = resolveModelPlan('instant', true);
  assert(
    toolPlan[0].model === AI_MODELS.PRIMARY_FAST,
    'Tool-enabled queries promote to gemini-4-hydrogen for Search/URL Context reliability'
  );

  // 3. Safe config sanitization (Gemini 4 SDK rules)
  const sanitizedConfig = buildSafeGeminiConfig(
    {
      temperature: 0.7,
      topP: 0.9,
      topK: 40,
      candidateCount: 1,
      thinkingBudget: 1024,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
    },
    AI_MODELS.PRIMARY_FAST,
    ThinkingLevel.MINIMAL
  );
  assert(sanitizedConfig.temperature === undefined, 'Strips deprecated temperature parameter');
  assert(sanitizedConfig.topP === undefined, 'Strips deprecated topP parameter');
  assert(sanitizedConfig.topK === undefined, 'Strips deprecated topK parameter');
  assert(sanitizedConfig.candidateCount === undefined, 'Strips candidateCount parameter');
  assert(sanitizedConfig.thinkingBudget === undefined, 'Strips legacy thinkingBudget parameter');
  assert(sanitizedConfig.maxOutputTokens === undefined, 'Avoids restrictive maxOutputTokens');
  assert(
    (sanitizedConfig.thinkingConfig as { thinkingLevel: ThinkingLevel }).thinkingLevel === ThinkingLevel.LOW,
    'Clamps MINIMAL -> LOW on gemini-4-hydrogen'
  );
  assert(sanitizedConfig.responseMimeType === 'application/json', 'Preserves JSON responseMimeType when maps not used');

  const mapsConfig = buildSafeGeminiConfig(
    {
      tools: [{ googleMaps: {} }],
      responseMimeType: 'application/json',
      responseSchema: { type: 'object' },
    },
    AI_MODELS.PRIMARY_FAST,
    ThinkingLevel.LOW
  );
  assert(
    mapsConfig.responseMimeType === undefined && mapsConfig.responseSchema === undefined,
    'Strips responseMimeType/responseSchema when googleMaps tool is active'
  );

  // 4. URL extraction for automatic URL Context grounding
  const extractedUrls = extractUrlsFromText(
    'Compare https://en.wikipedia.org/wiki/Photosynthesis, and http://example.org/docs. Repeat https://en.wikipedia.org/wiki/Photosynthesis.'
  );
  assert(extractedUrls.length === 2, 'Extracts deduplicated valid HTTP/HTTPS URLs and strips trailing punctuation');
  assert(
    extractedUrls[0] === 'https://en.wikipedia.org/wiki/Photosynthesis',
    'Preserves clean canonical Wikipedia URL'
  );

  // 5. LRU + TTL in-memory response caching
  setCachedAIResponse('testNs', { q: 'hello' }, { answer: 'world' }, 5000);
  const hit = getCachedAIResponse<{ answer: string }>('testNs', { q: 'hello' });
  assert(hit?.answer === 'world', 'LRU+TTL cache returns stored response immediately');

  setCachedAIResponse('testNs', { q: 'expired' }, { answer: 'stale' }, -10);
  const expiredHit = getCachedAIResponse('testNs', { q: 'expired' });
  assert(expiredHit === null, 'Expired TTL cache entry returns null cleanly');

  // 6. Exported streaming & research functions verification
  assert(typeof generateQuizFromAI === 'function', 'generateQuizFromAI is exported');
  assert(typeof askTutorStreamAI === 'function', 'askTutorStreamAI async generator is exported');
  assert(typeof geminiChatbotStreamAI === 'function', 'geminiChatbotStreamAI async generator is exported');
  assert(typeof researchTopicAI === 'function', 'researchTopicAI is exported');
  assert(typeof researchTopicStreamAI === 'function', 'researchTopicStreamAI async generator is exported');

  // Offline / no-key research check
  const offlineOrLiveCheck = extractUrlsFromText('No urls here');
  assert(offlineOrLiveCheck.length === 0, 'Empty text yields 0 URLs');

  // 7. safeParseJsonResponse resilience tests
  const fencedJson = safeParseJsonResponse<{ ok: boolean; count: number }>(
    'Here is your result:\n```json\n{"ok": true, "count": 4,}\n```\nHope this helps!'
  );
  assert(fencedJson.ok === true && fencedJson.count === 4, 'Parses markdown-fenced JSON with prose & trailing commas cleanly');

  const arrayJson = safeParseJsonResponse<number[]>('Result: [1, 2, 3,] done');
  assert(Array.isArray(arrayJson) && arrayJson.length === 3 && arrayJson[2] === 3, 'Extracts balanced JSON array with trailing comma cleanly');

  const fallbackParsed = safeParseJsonResponse<{ safe: boolean }>('not json at all', { safe: true });
  assert(fallbackParsed.safe === true, 'Returns fallback object gracefully on unparseable text');

  // 8. withTimeout resolves fast & rejects cleanly on slow promise
  const fastResult = await withTimeout(Promise.resolve('fast_ok'), 500, 'timeout');
  assert(fastResult === 'fast_ok', 'withTimeout resolves fast promise immediately');

  let timedOut = false;
  try {
    await withTimeout(new Promise(() => {}), 25, 'Expected fast timeout');
  } catch (err) {
    timedOut = (err as Error).message === 'Expected fast timeout';
  }
  assert(timedOut, 'withTimeout rejects with clean timeout message on hung promise');

  // 9. Friendly error unwrapping for raw 503 JSON, 429, network, and timeout payloads
  const raw503 =
    'AI quiz generation failed: All Gemini AI model tiers failed. Last error: {"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}';
  const parsed503 = parseFriendlyError(raw503, 'Quiz generation');
  assert(
    parsed503.code === 'SERVICE_BUSY' &&
      parsed503.retryable === true &&
      !parsed503.title.includes('{') &&
      !parsed503.summary.includes('{') &&
      !parsed503.summary.includes('UNAVAILABLE'),
    'parseFriendlyError translates raw 503 JSON error into clean human-friendly copy'
  );
  assert(
    !formatFriendlyErrorMessage(raw503).includes('{"error"'),
    'formatFriendlyErrorMessage strips raw JSON payloads for tutor chat bubbles'
  );
  assert(
    parseFriendlyError('Failed to fetch').code === 'OFFLINE',
    'parseFriendlyError classifies Failed to fetch as OFFLINE'
  );
  assert(
    parseFriendlyError('429 RESOURCE_EXHAUSTED quota').code === 'RATE_LIMITED',
    'parseFriendlyError classifies quota errors as RATE_LIMITED'
  );

  return { passed, failed };
}
