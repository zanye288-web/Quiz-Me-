import { BADGE_CATALOG } from '../types/badges';
import {
  addItemToShowcaseRoom,
  createDefaultEngagementState,
  createPersonalChallenge,
  createShowcaseRoom,
  getSeasonForDate,
  isMeaningfulLearningAttempt,
  joinCommunityChallengeEvent,
  loadEngagementStateLocally,
  processLearningCompletionForEngagement,
  purchaseOrEquipCosmetic,
  resolveMilestoneAnimationBehavior,
  saveEngagementStateLocally,
  transitionSeasonState,
  unlockOrEquipStudyEnvironment,
  validateChallengeRules,
} from '../services/engagementEngine';

export function runPhase9EngagementTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, label: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${label}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${label}`);
    }
  }

  console.log('\n[Phase 9 Tests] Gamification & Learning Engagement Engine');

  // 1. Anti-grind / Meaningful effort validation
  const tooShort = isMeaningfulLearningAttempt({
    attemptId: 'att_short',
    quizTitle: 'Quick Drill',
    subject: 'Math',
    score: 2,
    total: 2,
    accuracyPct: 100,
    timeSpentSeconds: 30,
    streakDays: 1,
    totalQuizzesCompleted: 1,
  });
  assert(tooShort.valid === false, 'Rejects attempts with fewer than 3 questions');

  const tooFast = isMeaningfulLearningAttempt({
    attemptId: 'att_fast',
    quizTitle: 'Instant Click',
    subject: 'Math',
    score: 6,
    total: 6,
    accuracyPct: 100,
    timeSpentSeconds: 1,
    streakDays: 1,
    totalQuizzesCompleted: 1,
  });
  assert(tooFast.valid === false, 'Rejects unrealistically fast spam completions');

  const tooLowAccuracy = isMeaningfulLearningAttempt({
    attemptId: 'att_low',
    quizTitle: 'Struggle Quiz',
    subject: 'Math',
    score: 2,
    total: 6,
    accuracyPct: 33,
    timeSpentSeconds: 120,
    streakDays: 1,
    totalQuizzesCompleted: 1,
  });
  assert(tooLowAccuracy.valid === false, 'Rejects attempts below 55% accuracy threshold');

  // 2. Card unlocking, museum provenance & idempotency
  const decDate = new Date('2026-12-10T10:00:00.000Z');
  let state = createDefaultEngagementState(decDate);
  const initialTokens = state.cosmeticTokens;

  const mathRes = processLearningCompletionForEngagement(state, {
    attemptId: 'att_math_001',
    quizTitle: 'Calculus Limits & Continuity',
    subject: 'Mathematics',
    score: 7,
    total: 8,
    accuracyPct: 88,
    timeSpentSeconds: 240,
    streakDays: 3,
    totalQuizzesCompleted: 3,
    nowIso: decDate.toISOString(),
  });
  state = mathRes.updatedState;

  assert(mathRes.outcome.acceptedEffort === true, 'Accepts genuine 8-question assessment');
  assert(
    state.ownedCards.some((c) => c.cardId === 'card_scientific_method') &&
      state.ownedCards.some((c) => c.cardId === 'card_euler_identity') &&
      state.ownedCards.some((c) => c.cardId === 'card_socratic_lantern') &&
      state.ownedCards.some((c) => c.cardId === 'card_season_winter_frost'),
    'Unlocks eligible domain, streak/quiz-count, and active seasonal Knowledge Cards'
  );
  assert(
    mathRes.outcome.newlyCreatedExhibits.length === 1 &&
      state.museumExhibits[0].scoreSummary === '7/8 (88%)',
    'Creates verifiable Personal Learning Museum exhibit for >=80% on 5+ questions'
  );
  assert(
    state.unlockedEnvironmentIds.includes('env_celestial_observatory'),
    'Unlocks milestone study environment upon reaching 3 quizzes at >=80% accuracy'
  );
  assert(
    state.cosmeticTokens > initialTokens,
    'Awards Curator Tokens strictly for cosmetics upon verified milestone unlocks'
  );

  // Duplicate attemptId idempotency check
  const dupRes = processLearningCompletionForEngagement(state, {
    attemptId: 'att_math_001',
    quizTitle: 'Calculus Limits & Continuity',
    subject: 'Mathematics',
    score: 7,
    total: 8,
    accuracyPct: 88,
    timeSpentSeconds: 240,
    streakDays: 3,
    totalQuizzesCompleted: 3,
    nowIso: decDate.toISOString(),
  });
  assert(
    dupRes.outcome.acceptedEffort === false &&
      dupRes.outcome.tokensAwarded === 0 &&
      dupRes.outcome.newlyUnlockedCards.length === 0,
    'Idempotency prevents duplicate cards, exhibits, or tokens for same attemptId'
  );

  // 3. Lower accuracy (<80%) should NOT create museum exhibit
  const midRes = processLearningCompletionForEngagement(state, {
    attemptId: 'att_mid_002',
    quizTitle: 'History Warmup',
    subject: 'History',
    score: 4,
    total: 6,
    accuracyPct: 67,
    timeSpentSeconds: 180,
    streakDays: 3,
    totalQuizzesCompleted: 4,
    nowIso: decDate.toISOString(),
  });
  state = midRes.updatedState;
  assert(
    midRes.outcome.newlyCreatedExhibits.length === 0,
    'Does not mint museum triumph exhibit when accuracy is below 80%'
  );

  // 4. Showcase Room ownership validation
  let blockedLockedCard = false;
  try {
    addItemToShowcaseRoom(state, 'room_hall_of_mastery', {
      itemType: 'knowledge_card',
      itemId: 'card_polymath_prism',
    });
  } catch {
    blockedLockedCard = true;
  }
  assert(blockedLockedCard, 'Showcase Room blocks placing locked Knowledge Cards');

  let blockedLockedBadge = false;
  try {
    const firstBadge = BADGE_CATALOG[0];
    addItemToShowcaseRoom(
      state,
      'room_hall_of_mastery',
      { itemType: 'badge', itemId: firstBadge.id },
      new Set<string>() // user has 0 unlocked badges
    );
  } catch {
    blockedLockedBadge = true;
  }
  assert(blockedLockedBadge, 'Showcase Room blocks placing un-earned achievement badges');

  state = createShowcaseRoom(state, 'STEM Sanctuary', 'observatory_night', 'Top science relics');
  const createdRoomId = state.showcaseRooms[state.showcaseRooms.length - 1].id;
  state = addItemToShowcaseRoom(state, createdRoomId, {
    itemType: 'knowledge_card',
    itemId: 'card_euler_identity',
  });
  const firstBadgeId = BADGE_CATALOG[0].id;
  state = addItemToShowcaseRoom(
    state,
    createdRoomId,
    { itemType: 'badge', itemId: firstBadgeId },
    new Set<string>([firstBadgeId])
  );
  const customRoom = state.showcaseRooms.find((r) => r.id === createdRoomId);
  assert(
    Boolean(customRoom && customRoom.featuredItems.length === 2 && customRoom.featuredItems[1].slotIndex === 1),
    'Showcase Room persists curated owned cards and unlocked badges with sequential slots'
  );

  // 5. Custom Challenge rules & fair enforcement
  const invalidRules = validateChallengeRules({
    targetAccuracyPct: 40,
    minQuestions: 2,
    timeLimitMinutes: 0,
    allowHints: true,
    subjectFocus: 'Any',
    targetCompletions: 1,
  });
  assert(invalidRules.valid === false, 'Rejects trivial custom challenge rules (<65% or <5 questions)');

  const createdChal = createPersonalChallenge(state, {
    title: 'No-Hint Physics Mastery',
    description: 'Prove recall without hints',
    rules: {
      targetAccuracyPct: 80,
      minQuestions: 5,
      timeLimitMinutes: 20,
      allowHints: false,
      subjectFocus: 'Physics',
      targetCompletions: 1,
    },
  });
  state = createdChal.updatedState;
  const chalId = createdChal.challenge.id;

  // Attempt WITH hints should NOT advance no-hint challenge
  const hintedRun = processLearningCompletionForEngagement(state, {
    attemptId: 'att_phys_hinted',
    quizTitle: 'Physics Mechanics',
    subject: 'Physics',
    score: 5,
    total: 5,
    accuracyPct: 100,
    timeSpentSeconds: 180,
    usedHintsCount: 1,
    streakDays: 3,
    totalQuizzesCompleted: 5,
    nowIso: decDate.toISOString(),
  });
  state = hintedRun.updatedState;
  assert(
    !hintedRun.outcome.advancedChallengeIds.includes(chalId),
    'Enforces allowHints=false rule on custom personal challenges'
  );

  // Clean Physics run without hints SHOULD complete it
  const cleanRun = processLearningCompletionForEngagement(state, {
    attemptId: 'att_phys_clean',
    quizTitle: 'Physics Kinematics Sprint',
    subject: 'Physics',
    score: 5,
    total: 5,
    accuracyPct: 100,
    timeSpentSeconds: 200,
    usedHintsCount: 0,
    streakDays: 3,
    totalQuizzesCompleted: 6,
    nowIso: decDate.toISOString(),
  });
  state = cleanRun.updatedState;
  const completedChal = state.personalChallenges.find((c) => c.id === chalId);
  assert(
    cleanRun.outcome.completedChallengeIds.includes(chalId) &&
      completedChal?.status === 'completed',
    'Completes personal challenge and grants reward only when all constraints are satisfied'
  );

  // 6. Community Challenge Calendar opt-in idempotency
  state = joinCommunityChallengeEvent(state, 'comm_precision_sprint');
  const countBeforeDupJoin = state.personalChallenges.length;
  state = joinCommunityChallengeEvent(state, 'comm_precision_sprint');
  assert(
    state.joinedCommunityEventIds.includes('comm_precision_sprint') &&
      state.personalChallenges.length === countBeforeDupJoin,
    'Community Challenge Calendar join is idempotent'
  );

  // 7. Seasonal Collection Set completion + Season transition persistence
  assert(
    getSeasonForDate(new Date('2026-12-15T00:00:00Z')) === 'winter_archive' &&
      getSeasonForDate(new Date('2026-04-15T00:00:00Z')) === 'spring_bloom' &&
      getSeasonForDate(new Date('2026-07-15T00:00:00Z')) === 'summer_zenith' &&
      getSeasonForDate(new Date('2026-10-15T00:00:00Z')) === 'autumn_harvest',
    'Season calendar maps quarters accurately across the year'
  );

  const winterFinishRes = processLearningCompletionForEngagement(state, {
    attemptId: 'att_winter_apex',
    quizTitle: 'Winter Astrophysics Capstone',
    subject: 'Astronomy',
    score: 6,
    total: 6,
    accuracyPct: 100,
    timeSpentSeconds: 210,
    usedHintsCount: 0,
    streakDays: 4,
    totalQuizzesCompleted: 7,
    nowIso: decDate.toISOString(),
  });
  state = winterFinishRes.updatedState;
  assert(
    winterFinishRes.outcome.completedSeasonSetIds.includes('winter_archive') &&
      state.completedSeasonSetIds.includes('winter_archive'),
    'Completing all seasonal cards awards seasonal set completion & bonus tokens'
  );

  const springTransition = transitionSeasonState(state, new Date('2026-04-10T10:00:00.000Z'));
  assert(
    springTransition.transitioned === true &&
      springTransition.updatedState.activeSeasonId === 'spring_bloom' &&
      springTransition.updatedState.ownedCards.length === state.ownedCards.length &&
      springTransition.updatedState.cosmeticTokens === state.cosmeticTokens,
    'Season transition rotates active season while preserving owned collectibles & tokens'
  );

  // 8. Study Environment unlocking & Cosmetic Workshop purchase/equip
  const tokensBeforeEnv = state.cosmeticTokens;
  const sakuraEnv = unlockOrEquipStudyEnvironment(state, 'env_sakura_serenity');
  state = sakuraEnv.updatedState;
  assert(
    state.unlockedEnvironmentIds.includes('env_sakura_serenity') &&
      state.equippedEnvironmentId === 'env_sakura_serenity' &&
      state.cosmeticTokens === tokensBeforeEnv - 35,
    'Study Environment unlocks & equips using Curator Tokens'
  );

  const tokensBeforeCosmetic = state.cosmeticTokens;
  state = purchaseOrEquipCosmetic(state, 'gilded_foil');
  const tokensAfterBuy = state.cosmeticTokens;
  state = purchaseOrEquipCosmetic(state, 'gilded_foil');
  assert(
    tokensAfterBuy === tokensBeforeCosmetic - 30 &&
      state.cosmeticTokens === tokensAfterBuy &&
      state.equippedCosmetics.card_finish === 'gilded_foil' &&
      state.ownedCards.every((c) => c.finishId === 'gilded_foil'),
    'Cosmetic Workshop deducts tokens once on unlock, equips finish on cards, and never double-charges'
  );

  // 9. Reduced-motion milestone animation accessibility
  const reducedFx = resolveMilestoneAnimationBehavior(
    { style: 'classic_confetti', intensity: 'vibrant', soundCuesEnabled: true },
    true
  );
  const fullFx = resolveMilestoneAnimationBehavior(
    { style: 'classic_confetti', intensity: 'vibrant', soundCuesEnabled: true },
    false
  );
  assert(
    reducedFx.style === 'minimal_fade' &&
      reducedFx.particlesCount === 0 &&
      reducedFx.allowRotation === false &&
      fullFx.particlesCount > 0,
    'Milestone animation honors reduced motion by eliminating particles and rotation'
  );

  // 10. Local persistence round-trip simulation
  const memStore = new Map<string, string>();
  const prevWin = (globalThis as any).window;
  (globalThis as any).window = {
    localStorage: {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, v);
      },
      removeItem: (k: string) => {
        memStore.delete(k);
      },
    },
  };
  saveEngagementStateLocally(state, 'test_scholar_uid');
  const reloaded = loadEngagementStateLocally('test_scholar_uid');
  if (prevWin === undefined) {
    delete (globalThis as any).window;
  } else {
    (globalThis as any).window = prevWin;
  }
  assert(
    reloaded.version === 1 &&
      reloaded.ownedCards.length === state.ownedCards.length &&
      reloaded.museumExhibits.length === state.museumExhibits.length,
    'Engagement state serializes and hydrates losslessly with numeric schema version'
  );

  console.log(`[Phase 9 Results] ${passed} passed, ${failed} failed.\n`);
  return { passed, failed };
}
