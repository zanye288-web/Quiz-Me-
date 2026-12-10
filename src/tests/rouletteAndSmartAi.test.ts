import { ThinkingLevel } from '@google/genai';
import { AI_MODELS, resolveModelPlan } from '../../server/services/AIService';
import { synthesizeInfiniteRouletteSpinAI } from '../../server/geminiService';
import {
  ROULETTE_ARCHETYPES,
  ROULETTE_DOMAIN_SEEDS,
  ROULETTE_FILTER_OPTIONS,
  ROULETTE_LENS_TWISTS,
  SpinHistoryEntry,
  clearSpinHistory,
  createCombinatorialRouletteSlice,
  generateDynamicWheelSlices,
  getSpinHistoryStats,
  loadSpinHistory,
  markSpinPlayedInHistory,
  normalizeSpinFingerprint,
  pickNonRepeatingSliceIndex,
  recordSpinToHistory,
  removeSpinFromHistory,
  sliceToSpinHistoryEntry,
  togglePinSpinInHistory,
} from '../utils/rouletteEngine';

export async function runRouletteAndSmartAiTests(): Promise<{
  passed: number;
  failed: number;
}> {
  console.log('\n--- Running Smart AI & Infinite Quiz Roulette Test Suite ---');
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

  // 1. Smart AI 'genius' ThinkingLevel.XHIGH profile tests
  const geniusPlan = resolveModelPlan('genius', false);
  assert(
    geniusPlan[0].model === AI_MODELS.PRIMARY_FAST && geniusPlan[0].thinkingLevel === ThinkingLevel.XHIGH,
    'Genius profile routes to gemini-4-hydrogen with XHIGH thinking level'
  );
  assert(
    geniusPlan[1].model === AI_MODELS.PRIMARY_FAST && geniusPlan[1].thinkingLevel === ThinkingLevel.HIGH,
    'Genius profile falls back cleanly to gemini-4-hydrogen HIGH thinking'
  );
  const geniusToolPlan = resolveModelPlan('genius', true);
  assert(
    geniusToolPlan[0].model === AI_MODELS.PRIMARY_FAST && geniusToolPlan[0].thinkingLevel === ThinkingLevel.XHIGH,
    'Genius profile preserves XHIGH thinking when Google Search / URL Context tools are enabled'
  );

  // 2. Massive Combinatorial Variety Matrix
  assert(ROULETTE_ARCHETYPES.length >= 12, `Supports wide variety of quiz archetypes (${ROULETTE_ARCHETYPES.length})`);
  assert(ROULETTE_DOMAIN_SEEDS.length >= 50, `Contains rich domain pool (${ROULETTE_DOMAIN_SEEDS.length} domains)`);
  assert(ROULETTE_LENS_TWISTS.length >= 12, `Contains diverse analytical lens twists (${ROULETTE_LENS_TWISTS.length})`);
  assert(ROULETTE_FILTER_OPTIONS.length === 7, 'Exposes all 7 universe/category filters');

  // 3. Zero-repeat dynamic wheel generation & consecutive spin guarantee
  clearSpinHistory();
  let history: SpinHistoryEntry[] = [];
  const seenFingerprints = new Set<string>();
  const seenTopics = new Set<string>();
  let consecutiveRepeats = 0;

  for (let i = 0; i < 20; i++) {
    const wheel = generateDynamicWheelSlices(10, {
      filter: i % 2 === 0 ? 'all' : 'crossover',
      spinHistory: history,
    });
    assert(wheel.length === 10, `Spin ${i + 1} generates 10 dynamic wheel slices`);

    const winnerIdx = pickNonRepeatingSliceIndex(wheel, history);
    const winnerSlice = wheel[winnerIdx];
    const prevTopic = history[0]?.topic.trim().toLowerCase();
    if (prevTopic && winnerSlice.topic.trim().toLowerCase() === prevTopic) {
      consecutiveRepeats++;
    }
    seenFingerprints.add(winnerSlice.fingerprint);
    seenTopics.add(winnerSlice.topic.trim().toLowerCase());

    const entry = sliceToSpinHistoryEntry(winnerSlice, {
      wheelFilter: i % 2 === 0 ? 'all' : 'crossover',
    });
    history = recordSpinToHistory(entry, history);
  }

  assert(consecutiveRepeats === 0, '20 consecutive spins produced ZERO back-to-back topic repeats');
  assert(seenFingerprints.size >= 18, `20 spins produced high uniqueness (${seenFingerprints.size}/20 distinct fingerprints)`);
  assert(seenTopics.size >= 18, `20 spins produced high topic variety (${seenTopics.size}/20 distinct topics)`);

  // 4. Custom Anchor Synthesis produces varied quizzes anchored on user subject
  const anchoredSliceA = createCombinatorialRouletteSlice({
    filter: 'all',
    customAnchor: 'Organic Chemistry',
    excludeArchetypeIds: [],
  });
  const anchoredSliceB = createCombinatorialRouletteSlice({
    filter: 'all',
    customAnchor: 'Organic Chemistry',
    excludeTopics: new Set([anchoredSliceA.topic.toLowerCase()]),
    excludeFingerprints: new Set([anchoredSliceA.fingerprint]),
    excludeArchetypeIds: [anchoredSliceA.archetype.id],
  });
  assert(
    anchoredSliceA.topic.includes('Organic Chemistry') &&
      anchoredSliceB.topic.includes('Organic Chemistry') &&
      anchoredSliceA.fingerprint !== anchoredSliceB.fingerprint,
    'Custom anchor spawns non-repeating varied quiz blueprints focused on the anchor'
  );

  // 5. Spin History Persistence Operations (record, markPlayed, remove, clear)
  const loaded = loadSpinHistory();
  assert(loaded.length === 20, 'loadSpinHistory persists all 20 logged spins');

  const firstId = loaded[0].id;
  const afterPlayed = markSpinPlayedInHistory(firstId, 'Quantum Paradox Quiz');
  assert(
    afterPlayed[0].wasPlayed === true && afterPlayed[0].generatedQuizTitle === 'Quantum Paradox Quiz',
    'markSpinPlayedInHistory marks spin as played and stores generated quiz title'
  );

  const afterPinned = togglePinSpinInHistory(firstId);
  assert(afterPinned[0].isPinned === true, 'togglePinSpinInHistory pins target spin');
  const statsSummary = getSpinHistoryStats(afterPinned);
  assert(
    statsSummary.totalSpins === 20 && statsSummary.playedCount === 1 && statsSummary.pinnedCount === 1,
    'getSpinHistoryStats computes accurate totals, played, and pinned counts'
  );
  const afterUnpinned = togglePinSpinInHistory(firstId);
  assert(afterUnpinned[0].isPinned === false, 'togglePinSpinInHistory unpins target spin on second toggle');

  const lockedWheel = generateDynamicWheelSlices(6, {
    lockedDomain: 'Astrophysics',
    lockedArchetypeId: 'paradox_thought_experiment',
  });
  assert(
    lockedWheel.every(
      (s) => s.domain.includes('Astrophysics') && s.archetype.id === 'paradox_thought_experiment'
    ),
    'generateDynamicWheelSlices respects lockedDomain and lockedArchetypeId constraints'
  );

  const afterDelete = removeSpinFromHistory(firstId);
  assert(
    afterDelete.length === 19 && !afterDelete.some((e) => e.id === firstId),
    'removeSpinFromHistory removes only the targeted spin'
  );

  const afterClear = clearSpinHistory();
  assert(afterClear.length === 0 && loadSpinHistory().length === 0, 'clearSpinHistory wipes history cleanly');

  // 6. Server synthesizer non-repeat fallback when API key absent
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const recentTopic = 'Quantum Entanglement & Bell Inequalities';
    const synth = await synthesizeInfiniteRouletteSpinAI({
      wheelFilter: 'stem',
      recentSpins: [{ topic: recentTopic, archetypeId: 'misconception_buster' }],
      nonce: 'test_nonce_1',
    });
    assert(
      Boolean(synth.topic) &&
        synth.topic.toLowerCase() !== recentTopic.toLowerCase() &&
        typeof synth.prompt === 'string' &&
        synth.prompt.length > 20,
      'synthesizeInfiniteRouletteSpinAI avoids recent spin topics and generates complete quiz blueprint'
    );
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
  }

  // 7. Fingerprint normalization consistency
  assert(
    normalizeSpinFingerprint('  Bayes Theorem! ', 'Paradox', 'Flip assumptions') ===
      normalizeSpinFingerprint('bayes theorem', 'paradox', 'flip assumptions'),
    'normalizeSpinFingerprint canonicalizes casing and punctuation cleanly'
  );

  return { passed, failed };
}
