import { BADGE_CATALOG } from '../types/badges';
import type {
  AchievementShowcaseRoom,
  CommunityChallengeEvent,
  CosmeticCategory,
  CosmeticWorkshopItem,
  CustomChallengeRules,
  EngagementEvaluationOutcome,
  EngagementWorkspaceState,
  KnowledgeCardDefinition,
  LearningCompletionSignal,
  MilestoneAnimationStyle,
  MuseumArtifactExhibit,
  OwnedKnowledgeCard,
  PersonalChallenge,
  SeasonId,
  SeasonalCollectionSet,
  ShowcaseSlotItem,
  StudyEnvironmentUnlockSpec,
} from '../types/engagement';
import {
  fetchEngagementStateFromFirestore,
  saveEngagementStateToFirestore,
} from './firestore';

const STORAGE_PREFIX = 'quizme_phase9_engagement_v1_';

// ============================================================================
// Catalogs: Cards, Environments, Seasons, Community Calendar & Cosmetics
// ============================================================================

export const KNOWLEDGE_CARDS_CATALOG: KnowledgeCardDefinition[] = [
  {
    id: 'card_scientific_method',
    title: 'Empiricist Compass',
    subtitle: 'Foundations of Inquiry',
    domain: 'STEM',
    rarity: 'Common',
    unlockRequirementLabel: 'Complete any 5+ question quiz with ≥ 75% accuracy',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 75 },
    cosmeticTokenValue: 15,
    factSnippet: 'Controlled falsifiable hypotheses form the backbone of reproducible science.',
  },
  {
    id: 'card_euler_identity',
    title: "Euler's Identity",
    subtitle: 'Mathematical Elegance',
    domain: 'STEM',
    rarity: 'Rare',
    unlockRequirementLabel: 'Score ≥ 85% on a Math or STEM quiz (5+ questions)',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 85, subjectKeyword: 'math' },
    cosmeticTokenValue: 25,
    factSnippet: 'e^(iπ) + 1 = 0 unifies five fundamental constants in a single equation.',
  },
  {
    id: 'card_helix_codex',
    title: 'Double Helix Codex',
    subtitle: 'Molecular Biology',
    domain: 'STEM',
    rarity: 'Rare',
    unlockRequirementLabel: 'Score ≥ 85% on a Biology or Science quiz (5+ questions)',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 85, subjectKeyword: 'bio' },
    cosmeticTokenValue: 25,
    factSnippet: 'Complementary A-T and G-C hydrogen bonds allow faithful DNA replication.',
  },
  {
    id: 'card_socratic_lantern',
    title: 'Socratic Lantern',
    subtitle: 'Critical Dialectic',
    domain: 'Humanities',
    rarity: 'Rare',
    unlockRequirementLabel: 'Complete 3 verified quizzes and score ≥ 80%',
    criteria: { minQuizzesCompleted: 3, minQuestionsInAttempt: 5, minAccuracyPct: 80 },
    cosmeticTokenValue: 25,
    factSnippet: 'Socratic questioning exposes hidden assumptions through disciplined dialogue.',
  },
  {
    id: 'card_rosetta_tablet',
    title: 'Polyglot Lexicon',
    subtitle: 'Linguistic Bridges',
    domain: 'Languages',
    rarity: 'Epic',
    unlockRequirementLabel: 'Score ≥ 90% on a Language, Reading, or Literature quiz (5+ questions)',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 90, subjectKeyword: 'lit' },
    cosmeticTokenValue: 35,
    factSnippet: 'Spaced active recall accelerates vocabulary consolidation across semantic networks.',
  },
  {
    id: 'card_turing_loom',
    title: 'Universal Automaton',
    subtitle: 'Theory of Computation',
    domain: 'Analytical',
    rarity: 'Epic',
    unlockRequirementLabel: 'Score ≥ 90% on Computer Science, Coding, or Logic (5+ questions)',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 90, subjectKeyword: 'comp' },
    cosmeticTokenValue: 35,
    factSnippet: 'Any computable step-by-step algorithm can be simulated by a simple tape machine.',
  },
  {
    id: 'card_streak_astrolabe',
    title: 'Chronos Astrolabe',
    subtitle: 'Sustained Discipline',
    domain: 'Polymath',
    rarity: 'Epic',
    unlockRequirementLabel: 'Maintain a 7-day study streak & score ≥ 80% on 5+ questions',
    criteria: { minStreakDays: 7, minQuestionsInAttempt: 5, minAccuracyPct: 80 },
    cosmeticTokenValue: 40,
    factSnippet: 'Distributed daily retrieval outperforms massed cramming on retention curves.',
  },
  {
    id: 'card_polymath_prism',
    title: 'Renaissance Prism',
    subtitle: 'Cross-Disciplinary Mastery',
    domain: 'Polymath',
    rarity: 'Legendary',
    unlockRequirementLabel: 'Complete 10+ quizzes and score 100% on an 8+ question assessment',
    criteria: { minQuizzesCompleted: 10, minQuestionsInAttempt: 8, minAccuracyPct: 100 },
    cosmeticTokenValue: 60,
    factSnippet: 'Interleaving concepts across domains builds transferable mental models.',
  },
  // Seasonal Collection Cards (2 per season)
  {
    id: 'card_season_winter_frost',
    title: 'Solstice Observatory Chart',
    subtitle: 'Winter Archive Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'winter_archive',
    unlockRequirementLabel: 'Complete a 5+ question quiz with ≥ 80% during Winter Archive',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 80, seasonRequired: 'winter_archive' },
    cosmeticTokenValue: 30,
    factSnippet: 'Axial tilt of 23.4° creates the winter solstice and seasonal daylight shifts.',
  },
  {
    id: 'card_season_winter_aurora',
    title: 'Magnetosphere Aurora Foil',
    subtitle: 'Winter Archive Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'winter_archive',
    unlockRequirementLabel: 'Score ≥ 95% on 6+ questions during Winter Archive',
    criteria: { minQuestionsInAttempt: 6, minAccuracyPct: 95, seasonRequired: 'winter_archive' },
    cosmeticTokenValue: 45,
    factSnippet: 'Solar wind particles excite atmospheric oxygen and nitrogen to emit auroral light.',
  },
  {
    id: 'card_season_spring_botany',
    title: 'Phyllotaxis Fibonacci Folio',
    subtitle: 'Spring Bloom Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'spring_bloom',
    unlockRequirementLabel: 'Complete a 5+ question quiz with ≥ 80% during Spring Bloom',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 80, seasonRequired: 'spring_bloom' },
    cosmeticTokenValue: 30,
    factSnippet: 'Golden-angle leaf spirals (~137.5°) maximize sunlight capture across stems.',
  },
  {
    id: 'card_season_spring_vernal',
    title: 'Vernal Equinox Sundial',
    subtitle: 'Spring Bloom Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'spring_bloom',
    unlockRequirementLabel: 'Score ≥ 95% on 6+ questions during Spring Bloom',
    criteria: { minQuestionsInAttempt: 6, minAccuracyPct: 95, seasonRequired: 'spring_bloom' },
    cosmeticTokenValue: 45,
    factSnippet: 'At the vernal equinox, Earth’s terminator aligns almost pole-to-pole.',
  },
  {
    id: 'card_season_summer_solar',
    title: 'Heliocentric Corona Plate',
    subtitle: 'Summer Zenith Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'summer_zenith',
    unlockRequirementLabel: 'Complete a 5+ question quiz with ≥ 80% during Summer Zenith',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 80, seasonRequired: 'summer_zenith' },
    cosmeticTokenValue: 30,
    factSnippet: 'Nuclear fusion in the solar core converts ~600 million tons of hydrogen per second.',
  },
  {
    id: 'card_season_summer_spectrum',
    title: 'Fraunhofer Prism Plate',
    subtitle: 'Summer Zenith Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'summer_zenith',
    unlockRequirementLabel: 'Score ≥ 95% on 6+ questions during Summer Zenith',
    criteria: { minQuestionsInAttempt: 6, minAccuracyPct: 95, seasonRequired: 'summer_zenith' },
    cosmeticTokenValue: 45,
    factSnippet: 'Absorption lines reveal the exact chemical composition of distant stars.',
  },
  {
    id: 'card_season_autumn_library',
    title: 'Alexandrian Scroll Seal',
    subtitle: 'Autumn Harvest Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'autumn_harvest',
    unlockRequirementLabel: 'Complete a 5+ question quiz with ≥ 80% during Autumn Harvest',
    criteria: { minQuestionsInAttempt: 5, minAccuracyPct: 80, seasonRequired: 'autumn_harvest' },
    cosmeticTokenValue: 30,
    factSnippet: 'Systematic indexing turned ancient scroll collections into navigable libraries.',
  },
  {
    id: 'card_season_autumn_compass',
    title: 'Mercator Horizon Plate',
    subtitle: 'Autumn Harvest Collection',
    domain: 'Seasonal',
    rarity: 'Seasonal',
    seasonId: 'autumn_harvest',
    unlockRequirementLabel: 'Score ≥ 95% on 6+ questions during Autumn Harvest',
    criteria: { minQuestionsInAttempt: 6, minAccuracyPct: 95, seasonRequired: 'autumn_harvest' },
    cosmeticTokenValue: 45,
    factSnippet: 'Conformal map projections preserve local angles for reliable navigation.',
  },
];

export const SEASONAL_COLLECTION_SETS: SeasonalCollectionSet[] = [
  {
    seasonId: 'winter_archive',
    name: 'Winter Archive',
    tagline: 'Astronomy, Thermodynamics & Deep Archive Curios',
    months: [12, 1, 2],
    cardIds: ['card_season_winter_frost', 'card_season_winter_aurora'],
    completionTokenBonus: 50,
  },
  {
    seasonId: 'spring_bloom',
    name: 'Spring Bloom',
    tagline: 'Botany, Mathematical Patterns & Vernal Inquiry',
    months: [3, 4, 5],
    cardIds: ['card_season_spring_botany', 'card_season_spring_vernal'],
    completionTokenBonus: 50,
  },
  {
    seasonId: 'summer_zenith',
    name: 'Summer Zenith',
    tagline: 'Astrophysics, Spectroscopy & High-Energy Labs',
    months: [6, 7, 8],
    cardIds: ['card_season_summer_solar', 'card_season_summer_spectrum'],
    completionTokenBonus: 50,
  },
  {
    seasonId: 'autumn_harvest',
    name: 'Autumn Harvest',
    tagline: 'Classical Archives, Cartography & Deep Synthesis',
    months: [9, 10, 11],
    cardIds: ['card_season_autumn_library', 'card_season_autumn_compass'],
    completionTokenBonus: 50,
  },
];

export const UNLOCKABLE_STUDY_ENVIRONMENTS: StudyEnvironmentUnlockSpec[] = [
  {
    id: 'env_modern_atelier',
    worldId: 'modern_atelier',
    name: 'Modern Atelier Studio',
    description: 'Balanced studio environment unlocked for every learner from day one.',
    unlockMode: 'starter',
  },
  {
    id: 'env_woodland_sanctuary',
    worldId: 'woodland_sanctuary',
    name: 'Woodland Reading Sanctuary',
    description: 'Calm organic greens and warm timber surfaces for relaxed deep reading.',
    unlockMode: 'starter',
  },
  {
    id: 'env_celestial_observatory',
    worldId: 'celestial_observatory',
    name: 'Celestial Observatory Wing',
    description: 'Unlock via 3 completed assessments with at least 80% accuracy.',
    unlockMode: 'milestone',
    requiredQuizzes: 3,
    requiredMinAccuracyPct: 80,
  },
  {
    id: 'env_royal_academia',
    worldId: 'royal_academia',
    name: 'Royal Academia Reading Hall',
    description: 'Unlock via a 5-day streak or redeem 45 Curator Tokens.',
    unlockMode: 'milestone',
    requiredStreak: 5,
    tokenCost: 45,
  },
  {
    id: 'env_sakura_serenity',
    worldId: 'sakura_serenity',
    name: 'Sakura Study Pavilion',
    description: 'Cosmetic garden atmosphere unlockable in the Workshop for 35 Curator Tokens.',
    unlockMode: 'cosmetic_tokens',
    tokenCost: 35,
  },
  {
    id: 'env_aurora_dreams',
    worldId: 'aurora_dreams',
    name: 'Aurora Borealis Atrium',
    description: 'Cosmetic polar shimmer study world unlockable for 50 Curator Tokens.',
    unlockMode: 'cosmetic_tokens',
    tokenCost: 50,
  },
  {
    id: 'env_abyss_explorer',
    worldId: 'abyss_explorer',
    name: 'Deep Ocean Research Deck',
    description: 'Cosmetic bioluminescent deep-focus deck unlockable for 60 Curator Tokens.',
    unlockMode: 'cosmetic_tokens',
    tokenCost: 60,
  },
  {
    id: 'env_neon_arcade',
    worldId: 'neon_arcade',
    name: 'Synth Grid Dojo',
    description: 'High-contrast cyber grid atmosphere unlockable for 55 Curator Tokens.',
    unlockMode: 'cosmetic_tokens',
    tokenCost: 55,
  },
];

export const COSMETIC_WORKSHOP_CATALOG: CosmeticWorkshopItem[] = [
  {
    id: 'matte_slate',
    name: 'Archival Matte Slate',
    category: 'card_finish',
    description: 'Default museum card border with clean ink contrast.',
    tokenCost: 0,
    previewToken: '#475569',
  },
  {
    id: 'gilded_foil',
    name: 'Gilded Brass Foil',
    category: 'card_finish',
    description: 'Warm brushed-gold border finish for featured Knowledge Cards.',
    tokenCost: 30,
    previewToken: '#d97706',
  },
  {
    id: 'prismatic_holo',
    name: 'Prismatic Observatory Foil',
    category: 'card_finish',
    description: 'Cool spectral indigo-cyan border finish for rare cards.',
    tokenCost: 55,
    previewToken: '#4f46e5',
  },
  {
    id: 'museum_oak_frame',
    name: 'Gallery Oak Frame',
    category: 'museum_frame',
    description: 'Default warm hardwood framing for personal museum artifacts.',
    tokenCost: 0,
    previewToken: '#92400e',
  },
  {
    id: 'museum_obsidian_frame',
    name: 'Museum Obsidian Trim',
    category: 'museum_frame',
    description: 'Crisp dark museum framing with subtle bronze plaque engraving.',
    tokenCost: 25,
    previewToken: '#1e293b',
  },
  {
    id: 'museum_marble_frame',
    name: 'Carrara Stone Pedestal',
    category: 'museum_frame',
    description: 'Light architectural frame for curated milestones.',
    tokenCost: 45,
    previewToken: '#cbd5e1',
  },
  {
    id: 'light_daylight',
    name: 'Gallery Daylight',
    category: 'showcase_lighting',
    description: 'Balanced natural museum illumination.',
    tokenCost: 0,
    previewToken: '#f8fafc',
  },
  {
    id: 'light_amber_spot',
    name: 'Warm Exhibit Spotlight',
    category: 'showcase_lighting',
    description: 'Focused warm gallery wash over showcase plaques.',
    tokenCost: 25,
    previewToken: '#fef3c7',
  },
  {
    id: 'fx_classic_confetti',
    name: 'Classic Confetti Burst',
    category: 'milestone_fx',
    description: 'Standard celebratory milestone animation (respects reduced motion).',
    tokenCost: 0,
    previewToken: '#6366f1',
  },
  {
    id: 'fx_prismatic_ring',
    name: 'Prismatic Compass Ring',
    category: 'milestone_fx',
    description: 'Radial geometric crest reveal for milestone unlocks.',
    tokenCost: 35,
    previewToken: '#0ea5e9',
  },
];

export const COMMUNITY_CHALLENGE_CALENDAR: CommunityChallengeEvent[] = [
  {
    id: 'comm_precision_sprint',
    title: 'Zero-Guesswork Precision Run',
    theme: 'High-accuracy recall without hints',
    seasonId: 'winter_archive',
    weekLabel: 'Week 1 · Accuracy Focus',
    rules: {
      targetAccuracyPct: 90,
      minQuestions: 6,
      timeLimitMinutes: 15,
      allowHints: false,
      subjectFocus: 'Any Subject',
      targetCompletions: 1,
    },
    cosmeticTokenReward: 35,
  },
  {
    id: 'comm_stem_marathon',
    title: 'STEM Synthesis Challenge',
    theme: 'Sustained problem solving across math & sciences',
    seasonId: 'spring_bloom',
    weekLabel: 'Week 2 · STEM Deep Dive',
    rules: {
      targetAccuracyPct: 80,
      minQuestions: 8,
      timeLimitMinutes: 25,
      allowHints: true,
      subjectFocus: 'Science / Math',
      targetCompletions: 2,
    },
    cosmeticTokenReward: 45,
  },
  {
    id: 'comm_humanities_colloquium',
    title: 'Critical Reading & Humanities Week',
    theme: 'Conceptual precision in history, literature, or logic',
    seasonId: 'summer_zenith',
    weekLabel: 'Week 3 · Humanities',
    rules: {
      targetAccuracyPct: 85,
      minQuestions: 6,
      timeLimitMinutes: 0,
      allowHints: true,
      subjectFocus: 'Any Subject',
      targetCompletions: 2,
    },
    cosmeticTokenReward: 40,
  },
  {
    id: 'comm_polymath_triad',
    title: 'Autumn Polymath Triad',
    theme: 'Three disciplined sessions with 85%+ mastery',
    seasonId: 'autumn_harvest',
    weekLabel: 'Week 4 · Triad',
    rules: {
      targetAccuracyPct: 85,
      minQuestions: 5,
      timeLimitMinutes: 0,
      allowHints: true,
      subjectFocus: 'Any Subject',
      targetCompletions: 3,
    },
    cosmeticTokenReward: 55,
  },
];

// ============================================================================
// Season & State Initialization / Persistence Helpers
// ============================================================================

export function getSeasonForDate(date: Date = new Date()): SeasonId {
  const month = date.getUTCMonth() + 1; // 1..12
  const matched = SEASONAL_COLLECTION_SETS.find((s) => s.months.includes(month));
  return matched ? matched.seasonId : 'winter_archive';
}

export function transitionSeasonState(
  state: EngagementWorkspaceState,
  nowDate: Date = new Date()
): { updatedState: EngagementWorkspaceState; transitioned: boolean } {
  const targetSeason = getSeasonForDate(nowDate);
  if (state.activeSeasonId === targetSeason) {
    return { updatedState: state, transitioned: false };
  }
  // Owned cards, exhibits, environments, and Curator Tokens always persist across transitions
  return {
    transitioned: true,
    updatedState: {
      ...state,
      activeSeasonId: targetSeason,
      updatedAt: nowDate.toISOString(),
    },
  };
}

export function createDefaultEngagementState(
  nowDate: Date = new Date()
): EngagementWorkspaceState {
  const nowIso = nowDate.toISOString();
  const activeSeasonId = getSeasonForDate(nowDate);
  return {
    version: 1,
    cosmeticTokens: 20,
    lifetimeTokensEarned: 20,
    activeSeasonId,
    completedSeasonSetIds: [],
    ownedCards: [],
    showcaseRooms: [
      {
        id: 'room_hall_of_mastery',
        name: 'Hall of Precision & Mastery',
        themeStyle: 'gallery_classic',
        description: 'Curate your proudest unlocked badges and collectible Knowledge Cards.',
        featuredItems: [],
        updatedAt: nowIso,
      },
      {
        id: 'room_seasonal_rotunda',
        name: 'Seasonal & STEM Wing',
        themeStyle: 'observatory_night',
        description: 'Display seasonal relics and verified challenge trophies.',
        featuredItems: [],
        updatedAt: nowIso,
      },
    ],
    museumExhibits: [],
    unlockedEnvironmentIds: ['env_modern_atelier', 'env_woodland_sanctuary'],
    equippedEnvironmentId: 'env_modern_atelier',
    personalChallenges: [],
    joinedCommunityEventIds: [],
    ownedCosmeticIds: [
      'matte_slate',
      'museum_oak_frame',
      'light_daylight',
      'fx_classic_confetti',
    ],
    equippedCosmetics: {
      card_finish: 'matte_slate',
      museum_frame: 'museum_oak_frame',
      showcase_lighting: 'light_daylight',
      milestone_fx: 'fx_classic_confetti',
    },
    milestoneAnimation: {
      style: 'classic_confetti',
      intensity: 'gentle',
      soundCuesEnabled: true,
    },
    processedAttemptIds: [],
    updatedAt: nowIso,
  };
}

export function loadEngagementStateLocally(uid?: string): EngagementWorkspaceState {
  const fallback = createDefaultEngagementState();
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid || 'guest'}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<EngagementWorkspaceState>;
    const merged: EngagementWorkspaceState = {
      ...fallback,
      ...parsed,
      version: 1,
      equippedCosmetics: {
        ...fallback.equippedCosmetics,
        ...(parsed.equippedCosmetics || {}),
      },
      milestoneAnimation: {
        ...fallback.milestoneAnimation,
        ...(parsed.milestoneAnimation || {}),
      },
    };
    return transitionSeasonState(merged).updatedState;
  } catch {
    return fallback;
  }
}

export function saveEngagementStateLocally(
  state: EngagementWorkspaceState,
  uid?: string
): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${uid || 'guest'}`,
      JSON.stringify(state)
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function persistEngagementStateEverywhere(
  state: EngagementWorkspaceState,
  uid?: string
): Promise<void> {
  saveEngagementStateLocally(state, uid);
  if (uid) {
    await saveEngagementStateToFirestore(uid, state);
  }
}

export async function hydrateEngagementState(uid?: string): Promise<EngagementWorkspaceState> {
  const local = loadEngagementStateLocally(uid);
  if (!uid) return local;
  const remote = await fetchEngagementStateFromFirestore(uid);
  if (!remote) return local;
  const localTs = Date.parse(local.updatedAt || '0') || 0;
  const remoteTs = Date.parse(remote.updatedAt || '0') || 0;
  const chosen = remoteTs >= localTs ? remote : local;
  const transitioned = transitionSeasonState({
    ...createDefaultEngagementState(),
    ...chosen,
    version: 1,
  }).updatedState;
  saveEngagementStateLocally(transitioned, uid);
  return transitioned;
}

// ============================================================================
// Meaningful Effort Validation & Reward Unlock Engine (Anti-Exploit & Persistent)
// ============================================================================

export function isMeaningfulLearningAttempt(signal: LearningCompletionSignal): {
  valid: boolean;
  reason?: string;
} {
  if (!signal.attemptId || signal.attemptId.trim().length < 3) {
    return { valid: false, reason: 'Missing verifiable attempt identifier.' };
  }
  if (signal.total < 3) {
    return {
      valid: false,
      reason: 'Collectibles require at least 3 assessment questions to prevent low-value farming.',
    };
  }
  const minReasonableSeconds = Math.min(12, signal.total * 2);
  if (signal.timeSpentSeconds < minReasonableSeconds) {
    return {
      valid: false,
      reason: `Attempt completed too quickly (${signal.timeSpentSeconds}s) to verify genuine engagement.`,
    };
  }
  if (signal.accuracyPct < 55) {
    return {
      valid: false,
      reason: 'Score at least 55% accuracy to unlock cards or challenge progress.',
    };
  }
  return { valid: true };
}

function cardMatchesSignal(
  card: KnowledgeCardDefinition,
  signal: LearningCompletionSignal,
  activeSeasonId: SeasonId
): boolean {
  const c = card.criteria;
  if (c.seasonRequired && c.seasonRequired !== activeSeasonId) return false;
  if (c.minQuestionsInAttempt && signal.total < c.minQuestionsInAttempt) return false;
  if (c.minAccuracyPct && signal.accuracyPct < c.minAccuracyPct) return false;
  if (c.minQuizzesCompleted && signal.totalQuizzesCompleted < c.minQuizzesCompleted) return false;
  if (c.minStreakDays && signal.streakDays < c.minStreakDays) return false;
  if (c.subjectKeyword) {
    const haystack = `${signal.subject} ${signal.quizTitle}`.toLowerCase();
    if (!haystack.includes(c.subjectKeyword.toLowerCase())) return false;
  }
  return true;
}

function challengeRulesMatchSignal(
  rules: CustomChallengeRules,
  signal: LearningCompletionSignal
): boolean {
  if (signal.total < rules.minQuestions) return false;
  if (signal.accuracyPct < rules.targetAccuracyPct) return false;
  if (!rules.allowHints && (signal.usedHintsCount || 0) > 0) return false;
  if (rules.timeLimitMinutes > 0 && signal.timeSpentSeconds > rules.timeLimitMinutes * 60) {
    return false;
  }
  const subj = rules.subjectFocus.trim().toLowerCase();
  if (subj && subj !== 'any' && subj !== 'any subject') {
    const tokens = subj.split(/[/,\s]+/).filter((t) => t.length >= 3);
    const haystack = `${signal.subject} ${signal.quizTitle}`.toLowerCase();
    if (tokens.length > 0 && !tokens.some((tok) => haystack.includes(tok))) {
      return false;
    }
  }
  return true;
}

export function processLearningCompletionForEngagement(
  state: EngagementWorkspaceState,
  signal: LearningCompletionSignal
): { updatedState: EngagementWorkspaceState; outcome: EngagementEvaluationOutcome } {
  const nowDate = signal.nowIso ? new Date(signal.nowIso) : new Date();
  const nowIso = nowDate.toISOString();
  const baseState = transitionSeasonState(state, nowDate).updatedState;

  // Idempotency guard: prevent duplicate rewards for the same attemptId
  if (baseState.processedAttemptIds.includes(signal.attemptId)) {
    return {
      updatedState: baseState,
      outcome: {
        acceptedEffort: false,
        rejectionReason: 'This assessment attempt has already been evaluated for collectibles.',
        newlyUnlockedCards: [],
        newlyCreatedExhibits: [],
        newlyUnlockedEnvironments: [],
        advancedChallengeIds: [],
        completedChallengeIds: [],
        tokensAwarded: 0,
        completedSeasonSetIds: [],
      },
    };
  }

  const effortCheck = isMeaningfulLearningAttempt(signal);
  if (!effortCheck.valid) {
    return {
      updatedState: baseState,
      outcome: {
        acceptedEffort: false,
        rejectionReason: effortCheck.reason,
        newlyUnlockedCards: [],
        newlyCreatedExhibits: [],
        newlyUnlockedEnvironments: [],
        advancedChallengeIds: [],
        completedChallengeIds: [],
        tokensAwarded: 0,
        completedSeasonSetIds: [],
      },
    };
  }

  const ownedCardIds = new Set(baseState.ownedCards.map((c) => c.cardId));
  const newlyUnlockedCards: OwnedKnowledgeCard[] = [];
  let tokensAwarded = 0;

  for (const card of KNOWLEDGE_CARDS_CATALOG) {
    if (ownedCardIds.has(card.id)) continue;
    if (cardMatchesSignal(card, signal, baseState.activeSeasonId)) {
      const minted: OwnedKnowledgeCard = {
        cardId: card.id,
        unlockedAt: nowIso,
        attemptId: signal.attemptId,
        sourceQuizTitle: signal.quizTitle,
        accuracyAchieved: signal.accuracyPct,
        finishId: baseState.equippedCosmetics.card_finish || 'matte_slate',
        pinnedToMuseum: card.rarity === 'Legendary' || card.rarity === 'Seasonal',
      };
      newlyUnlockedCards.push(minted);
      ownedCardIds.add(card.id);
      tokensAwarded += card.cosmeticTokenValue;
    }
  }

  // Seasonal Set Completion check
  const completedSeasonSetIds: SeasonId[] = [];
  const nextCompletedSeasons = [...baseState.completedSeasonSetIds];
  for (const setDef of SEASONAL_COLLECTION_SETS) {
    if (nextCompletedSeasons.includes(setDef.seasonId)) continue;
    if (setDef.cardIds.every((cid) => ownedCardIds.has(cid))) {
      nextCompletedSeasons.push(setDef.seasonId);
      completedSeasonSetIds.push(setDef.seasonId);
      tokensAwarded += setDef.completionTokenBonus;
    }
  }

  // Personal Learning Museum exhibit creation for high achievement (>=80% on >=5 questions)
  const newlyCreatedExhibits: MuseumArtifactExhibit[] = [];
  if (signal.total >= 5 && signal.accuracyPct >= 80) {
    newlyCreatedExhibits.push({
      id: `exhibit_${signal.attemptId}`,
      title: signal.quizTitle,
      category: completedSeasonSetIds.length > 0 ? 'seasonal_relic' : 'quiz_triumph',
      subject: signal.subject || 'General Studies',
      earnedAt: nowIso,
      provenanceSummary: `Earned ${signal.accuracyPct}% mastery (${signal.score}/${signal.total}) in ${Math.max(
        1,
        Math.round(signal.timeSpentSeconds / 60)
      )} min`,
      scoreSummary: `${signal.score}/${signal.total} (${signal.accuracyPct}%)`,
      frameStyle: baseState.equippedCosmetics.museum_frame || 'museum_oak_frame',
    });
  }

  // Milestone Unlockable Study Environments
  const unlockedEnvSet = new Set(baseState.unlockedEnvironmentIds);
  const newlyUnlockedEnvironments: string[] = [];
  for (const env of UNLOCKABLE_STUDY_ENVIRONMENTS) {
    if (unlockedEnvSet.has(env.id) || env.unlockMode !== 'milestone') continue;
    const okQuizzes =
      !env.requiredQuizzes || signal.totalQuizzesCompleted >= env.requiredQuizzes;
    const okStreak = !env.requiredStreak || signal.streakDays >= env.requiredStreak;
    const okAcc =
      !env.requiredMinAccuracyPct || signal.accuracyPct >= env.requiredMinAccuracyPct;
    if (okQuizzes && okStreak && okAcc) {
      unlockedEnvSet.add(env.id);
      newlyUnlockedEnvironments.push(env.id);
    }
  }

  // Advance Personal & Community Challenges
  const advancedChallengeIds: string[] = [];
  const completedChallengeIds: string[] = [];
  const updatedChallenges: PersonalChallenge[] = baseState.personalChallenges.map((ch) => {
    if (ch.status !== 'active') return ch;
    if (!challengeRulesMatchSignal(ch.rules, signal)) return ch;
    const nextCount = ch.currentCompletions + 1;
    const isNowComplete = nextCount >= ch.rules.targetCompletions;
    advancedChallengeIds.push(ch.id);
    if (isNowComplete) {
      completedChallengeIds.push(ch.id);
      tokensAwarded += ch.cosmeticTokenReward;
    }
    return {
      ...ch,
      currentCompletions: nextCount,
      status: isNowComplete ? 'completed' : 'active',
      completedAt: isNowComplete ? nowIso : undefined,
      claimedReward: isNowComplete ? true : ch.claimedReward,
    };
  });

  // Modest base token stipend (once per verified 5+ question >=75% session)
  if (signal.total >= 5 && signal.accuracyPct >= 75 && newlyUnlockedCards.length === 0) {
    tokensAwarded += 5;
  }

  const updatedState: EngagementWorkspaceState = {
    ...baseState,
    cosmeticTokens: baseState.cosmeticTokens + tokensAwarded,
    lifetimeTokensEarned: baseState.lifetimeTokensEarned + tokensAwarded,
    completedSeasonSetIds: nextCompletedSeasons,
    ownedCards: [...newlyUnlockedCards, ...baseState.ownedCards],
    museumExhibits: [...newlyCreatedExhibits, ...baseState.museumExhibits].slice(0, 100),
    unlockedEnvironmentIds: Array.from(unlockedEnvSet),
    personalChallenges: updatedChallenges,
    processedAttemptIds: [...baseState.processedAttemptIds, signal.attemptId].slice(-150),
    updatedAt: nowIso,
  };

  return {
    updatedState,
    outcome: {
      acceptedEffort: true,
      newlyUnlockedCards,
      newlyCreatedExhibits,
      newlyUnlockedEnvironments,
      advancedChallengeIds,
      completedChallengeIds,
      tokensAwarded,
      completedSeasonSetIds,
    },
  };
}

// ============================================================================
// Challenge Rules Validation & Builder
// ============================================================================

export function validateChallengeRules(rules: CustomChallengeRules): {
  valid: boolean;
  error?: string;
} {
  if (!Number.isFinite(rules.targetAccuracyPct) || rules.targetAccuracyPct < 65 || rules.targetAccuracyPct > 100) {
    return { valid: false, error: 'Target accuracy must be between 65% and 100%.' };
  }
  if (!Number.isFinite(rules.minQuestions) || rules.minQuestions < 5 || rules.minQuestions > 50) {
    return { valid: false, error: 'Minimum questions must be between 5 and 50.' };
  }
  if (
    !Number.isFinite(rules.timeLimitMinutes) ||
    (rules.timeLimitMinutes !== 0 && (rules.timeLimitMinutes < 2 || rules.timeLimitMinutes > 90))
  ) {
    return { valid: false, error: 'Time limit must be 0 (untimed) or 2 to 90 minutes.' };
  }
  if (!Number.isFinite(rules.targetCompletions) || rules.targetCompletions < 1 || rules.targetCompletions > 10) {
    return { valid: false, error: 'Required completions must be between 1 and 10.' };
  }
  return { valid: true };
}

export function computeFairChallengeTokenReward(rules: CustomChallengeRules): number {
  const accuracyFactor = Math.max(1, Math.round((rules.targetAccuracyPct - 60) / 8));
  const lengthFactor = Math.round(rules.minQuestions * 1.5);
  const noHintBonus = rules.allowHints ? 0 : 12;
  const timedBonus = rules.timeLimitMinutes > 0 && rules.timeLimitMinutes <= 15 ? 10 : 0;
  return Math.min(120, Math.round((accuracyFactor * 4 + lengthFactor + noHintBonus + timedBonus) * Math.min(3, rules.targetCompletions * 0.6)));
}

export function createPersonalChallenge(
  state: EngagementWorkspaceState,
  input: {
    title: string;
    description: string;
    rules: CustomChallengeRules;
  }
): { updatedState: EngagementWorkspaceState; challenge: PersonalChallenge } {
  const check = validateChallengeRules(input.rules);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid challenge rules.');
  }

  const nowIso = new Date().toISOString();
  const challenge: PersonalChallenge = {
    id: `chal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim().slice(0, 80) || 'Custom Study Challenge',
    description:
      input.description.trim().slice(0, 240) ||
      `Reach ${input.rules.targetAccuracyPct}% accuracy across ${input.rules.minQuestions}+ questions.`,
    rules: { ...input.rules },
    source: 'personal',
    seasonId: state.activeSeasonId,
    currentCompletions: 0,
    status: 'active',
    createdAt: nowIso,
    cosmeticTokenReward: computeFairChallengeTokenReward(input.rules),
    claimedReward: false,
  };

  return {
    challenge,
    updatedState: {
      ...state,
      personalChallenges: [challenge, ...state.personalChallenges].slice(0, 30),
      updatedAt: nowIso,
    },
  };
}

export function joinCommunityChallengeEvent(
  state: EngagementWorkspaceState,
  eventId: string
): EngagementWorkspaceState {
  const ev = COMMUNITY_CHALLENGE_CALENDAR.find((c) => c.id === eventId);
  if (!ev) {
    throw new Error('Community challenge event not found.');
  }
  if (state.joinedCommunityEventIds.includes(eventId)) {
    return state;
  }

  const nowIso = new Date().toISOString();
  const challenge: PersonalChallenge = {
    id: `chal_comm_${ev.id}`,
    title: ev.title,
    description: ev.theme,
    rules: { ...ev.rules },
    source: 'community',
    seasonId: ev.seasonId,
    scheduledDateLabel: ev.weekLabel,
    currentCompletions: 0,
    status: 'active',
    createdAt: nowIso,
    cosmeticTokenReward: ev.cosmeticTokenReward,
    claimedReward: false,
  };

  return {
    ...state,
    joinedCommunityEventIds: [...state.joinedCommunityEventIds, eventId],
    personalChallenges: [challenge, ...state.personalChallenges],
    updatedAt: nowIso,
  };
}

// ============================================================================
// Showcase Room Curation, Cosmetic Workshop & Environment Unlocking
// ============================================================================

export function addItemToShowcaseRoom(
  state: EngagementWorkspaceState,
  roomId: string,
  item: Omit<ShowcaseSlotItem, 'slotIndex'>,
  unlockedBadgeIds?: Set<string>
): EngagementWorkspaceState {
  // Enforce authentic ownership: never allow placing locked cards or un-earned badges
  if (item.itemType === 'knowledge_card') {
    if (!state.ownedCards.some((c) => c.cardId === item.itemId)) {
      throw new Error('Cannot showcase a Knowledge Card you have not unlocked yet.');
    }
  } else if (item.itemType === 'museum_artifact') {
    if (!state.museumExhibits.some((e) => e.id === item.itemId)) {
      throw new Error('Cannot showcase a museum exhibit that does not exist.');
    }
  } else if (item.itemType === 'badge') {
    const validBadge = BADGE_CATALOG.some((b) => b.id === item.itemId);
    if (!validBadge) {
      throw new Error('Unknown achievement badge ID.');
    }
    if (unlockedBadgeIds && !unlockedBadgeIds.has(item.itemId)) {
      throw new Error('Cannot place a locked achievement badge into a Showcase Room.');
    }
  }

  const nowIso = new Date().toISOString();
  const rooms: AchievementShowcaseRoom[] = state.showcaseRooms.map((room) => {
    if (room.id !== roomId) return room;
    const deduped = room.featuredItems.filter(
      (s) => !(s.itemType === item.itemType && s.itemId === item.itemId)
    );
    const nextSlots: ShowcaseSlotItem[] = [
      ...deduped,
      { ...item, slotIndex: deduped.length },
    ]
      .slice(0, 6)
      .map((s, idx) => ({ ...s, slotIndex: idx }));
    return {
      ...room,
      featuredItems: nextSlots,
      updatedAt: nowIso,
    };
  });

  return {
    ...state,
    showcaseRooms: rooms,
    updatedAt: nowIso,
  };
}

export function createShowcaseRoom(
  state: EngagementWorkspaceState,
  name: string,
  themeStyle: AchievementShowcaseRoom['themeStyle'],
  description: string
): EngagementWorkspaceState {
  const nowIso = new Date().toISOString();
  const newRoom: AchievementShowcaseRoom = {
    id: `room_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: name.trim().slice(0, 60) || 'Personal Trophy Hall',
    themeStyle,
    description: description.trim().slice(0, 180) || 'Curated scholar achievements and cards.',
    featuredItems: [],
    updatedAt: nowIso,
  };
  return {
    ...state,
    showcaseRooms: [...state.showcaseRooms, newRoom].slice(0, 12),
    updatedAt: nowIso,
  };
}

export function purchaseOrEquipCosmetic(
  state: EngagementWorkspaceState,
  cosmeticId: string
): EngagementWorkspaceState {
  const item = COSMETIC_WORKSHOP_CATALOG.find((c) => c.id === cosmeticId);
  if (!item) {
    throw new Error('Cosmetic item not found in workshop catalog.');
  }

  const alreadyOwned = state.ownedCosmeticIds.includes(cosmeticId);
  if (!alreadyOwned && state.cosmeticTokens < item.tokenCost) {
    throw new Error(
      `Insufficient Curator Tokens (${state.cosmeticTokens}/${item.tokenCost} required).`
    );
  }

  const nextTokens = alreadyOwned ? state.cosmeticTokens : state.cosmeticTokens - item.tokenCost;
  const nextOwned = alreadyOwned ? state.ownedCosmeticIds : [...state.ownedCosmeticIds, cosmeticId];
  const nextEquipped: Record<CosmeticCategory, string> = {
    ...state.equippedCosmetics,
    [item.category]: cosmeticId,
  };

  const nextOwnedCards =
    item.category === 'card_finish'
      ? state.ownedCards.map((c) => ({ ...c, finishId: cosmeticId }))
      : state.ownedCards;

  const nextAnimation =
    item.category === 'milestone_fx'
      ? {
          ...state.milestoneAnimation,
          style: (cosmeticId === 'fx_prismatic_ring'
            ? 'prismatic_ring'
            : 'classic_confetti') as MilestoneAnimationStyle,
        }
      : state.milestoneAnimation;

  return {
    ...state,
    cosmeticTokens: nextTokens,
    ownedCosmeticIds: nextOwned,
    equippedCosmetics: nextEquipped,
    ownedCards: nextOwnedCards,
    milestoneAnimation: nextAnimation,
    updatedAt: new Date().toISOString(),
  };
}

export function unlockOrEquipStudyEnvironment(
  state: EngagementWorkspaceState,
  environmentId: string
): { updatedState: EngagementWorkspaceState; spec: StudyEnvironmentUnlockSpec } {
  const spec = UNLOCKABLE_STUDY_ENVIRONMENTS.find((e) => e.id === environmentId);
  if (!spec) {
    throw new Error('Study environment not found.');
  }

  const isUnlocked = state.unlockedEnvironmentIds.includes(environmentId);
  let nextTokens = state.cosmeticTokens;
  let nextUnlocked = state.unlockedEnvironmentIds;

  if (!isUnlocked) {
    if (spec.tokenCost !== undefined && spec.tokenCost > 0) {
      if (state.cosmeticTokens < spec.tokenCost) {
        throw new Error(
          `Requires ${spec.tokenCost} Curator Tokens (you have ${state.cosmeticTokens}).`
        );
      }
      nextTokens -= spec.tokenCost;
      nextUnlocked = [...nextUnlocked, environmentId];
    } else {
      throw new Error(
        `This environment unlocks through a learning milestone: ${spec.description}`
      );
    }
  }

  return {
    spec,
    updatedState: {
      ...state,
      cosmeticTokens: nextTokens,
      unlockedEnvironmentIds: nextUnlocked,
      equippedEnvironmentId: environmentId,
      updatedAt: new Date().toISOString(),
    },
  };
}

// ============================================================================
// Milestone Animation Accessibility Resolver (Reduced Motion Aware)
// ============================================================================

export function resolveMilestoneAnimationBehavior(
  settings: EngagementWorkspaceState['milestoneAnimation'],
  prefersReducedMotion: boolean
): {
  style: MilestoneAnimationStyle;
  particlesCount: number;
  durationMs: number;
  allowRotation: boolean;
  scaleFrom: number;
} {
  if (prefersReducedMotion || settings.style === 'minimal_fade') {
    return {
      style: 'minimal_fade',
      particlesCount: 0,
      durationMs: 140,
      allowRotation: false,
      scaleFrom: 1,
    };
  }
  if (settings.style === 'banner_slide') {
    return {
      style: 'banner_slide',
      particlesCount: settings.intensity === 'vibrant' ? 12 : 0,
      durationMs: 280,
      allowRotation: false,
      scaleFrom: 0.96,
    };
  }
  return {
    style: settings.style,
    particlesCount: settings.intensity === 'vibrant' ? 40 : 18,
    durationMs: settings.intensity === 'vibrant' ? 1100 : 650,
    allowRotation: true,
    scaleFrom: 0.85,
  };
}
