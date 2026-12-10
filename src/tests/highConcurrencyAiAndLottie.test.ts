import fs from 'fs';
import path from 'path';
import {
  AI_MODELS,
  clearAICacheAndCooldownsForTests,
  clearModelFailureStreak,
  coalesceAIRequest,
  getAIConcurrencySnapshot,
  getAIHealthStatus,
  isModelInCooldown,
  setCachedAIResponse,
  setModelCooldown,
  withAISmartCache,
} from '../../server/services/AIService';
import {
  LOTTIE_ANIMATION_MANIFEST,
  LottieAssetName,
  getLottieAssetInfo,
} from '../components/animations/LottieBadge';

export async function runHighConcurrencyAiAndLottieTests(): Promise<{
  passed: number;
  failed: number;
}> {
  console.log('\n--- Running High-Concurrency AI & Lottie Animation Integrity Tests ---');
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

  clearAICacheAndCooldownsForTests();

  // 1. Canonicalized smart cache hit across key ordering & extra whitespace
  let smartCallCount = 0;
  const firstResult = await withAISmartCache(
    'smart-cache-unit',
    { b: 2, a: '  Organic   Chemistry  ' },
    async () => {
      smartCallCount++;
      return { ok: true, id: smartCallCount };
    },
    30_000
  );
  const secondResult = await withAISmartCache(
    'smart-cache-unit',
    { a: 'Organic Chemistry', b: 2 },
    async () => {
      smartCallCount++;
      return { ok: true, id: smartCallCount };
    },
    30_000
  );
  assert(
    smartCallCount === 1 && firstResult.id === 1 && secondResult.id === 1,
    'withAISmartCache canonicalizes key order and whitespace for sub-ms cache hits'
  );

  // 2. Concurrent in-flight request coalescing (N identical callers -> 1 factory execution)
  let coalesceExecutions = 0;
  const concurrentResults = await Promise.all(
    Array.from({ length: 5 }, () =>
      coalesceAIRequest('coalesce-unit', { topic: 'Electrochemistry' }, async () => {
        coalesceExecutions++;
        await new Promise((r) => setTimeout(r, 15));
        return { shared: true, run: coalesceExecutions };
      })
    )
  );
  const afterCoalesceSnap = getAIConcurrencySnapshot();
  assert(
    coalesceExecutions === 1 &&
      concurrentResults.every((r) => r.shared && r.run === 1) &&
      afterCoalesceSnap.coalescedHits >= 4,
    'coalesceAIRequest deduplicates simultaneous identical requests into a single execution'
  );

  // 3. Emergency stale-cache fallback on transient 503 UNAVAILABLE errors
  setCachedAIResponse(
    'stale-fallback-unit',
    { prompt: 'Explain entropy' },
    { summary: 'Disorder measure', staleRecovered: true },
    5,
    60_000
  );
  await new Promise((r) => setTimeout(r, 20));
  const fallbackResult = await withAISmartCache<{ summary: string; staleRecovered: boolean }>(
    'stale-fallback-unit',
    { prompt: 'Explain entropy' },
    async () => {
      throw new Error('HTTP 503 UNAVAILABLE: high demand');
    },
    60_000
  );
  const afterStaleSnap = getAIConcurrencySnapshot();
  assert(
    fallbackResult.staleRecovered === true && afterStaleSnap.staleFallbackHits >= 1,
    'withAISmartCache serves emergency stale cache when upstream hits transient 503 high demand'
  );

  // 4. Adaptive cooldown streak + health telemetry structure + clean reset
  setModelCooldown(AI_MODELS.PRIMARY_FAST, 10_000);
  setModelCooldown(AI_MODELS.PRIMARY_FAST, 10_000);
  const coolingDown = isModelInCooldown(AI_MODELS.PRIMARY_FAST);
  const healthSnap = getAIHealthStatus();
  clearModelFailureStreak(AI_MODELS.PRIMARY_FAST);
  const clearedCooldown = !isModelInCooldown(AI_MODELS.PRIMARY_FAST);

  assert(
    coolingDown &&
      clearedCooldown &&
      typeof healthSnap.concurrency?.maxConcurrency === 'number' &&
      healthSnap.concurrency.maxConcurrency >= 4 &&
      healthSnap.cache?.maxEntries === 1000,
    'Adaptive model cooldowns and concurrency/cache health snapshots behave accurately'
  );

  clearAICacheAndCooldownsForTests();
  const resetHealth = getAIHealthStatus();
  assert(
    resetHealth.cache.entries === 0 &&
      resetHealth.concurrency.coalescedHits === 0 &&
      resetHealth.concurrency.staleFallbackHits === 0,
    'clearAICacheAndCooldownsForTests resets cache entries and concurrency counters'
  );

  // 5. Lottie JSON animation asset manifest & disk integrity
  const manifestEntries = Object.entries(LOTTIE_ANIMATION_MANIFEST) as Array<
    [LottieAssetName, { path: string; fallbackIcon: string; label: string }]
  >;
  assert(manifestEntries.length === 10, 'LOTTIE_ANIMATION_MANIFEST registers all 10 vector animations');

  let allLottieFilesValid = true;
  for (const [assetName, meta] of manifestEntries) {
    const info = getLottieAssetInfo(assetName);
    const relativeAsset = meta.path.replace(/^\/+/, '');
    const fullPath = path.resolve(process.cwd(), 'public', relativeAsset);
    if (!info || !meta.fallbackIcon || !meta.label || !fs.existsSync(fullPath)) {
      allLottieFilesValid = false;
      break;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as { layers?: unknown[] };
      if (!parsed || !Array.isArray(parsed.layers) || parsed.layers.length === 0) {
        allLottieFilesValid = false;
        break;
      }
    } catch {
      allLottieFilesValid = false;
      break;
    }
  }
  assert(
    allLottieFilesValid,
    'All bundled Lottie animation JSON files exist under public/animations and contain valid vector layers'
  );

  return { passed, failed };
}
