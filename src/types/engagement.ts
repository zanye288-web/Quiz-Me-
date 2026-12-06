import type { VisualWorldId } from '../utils/visualWorlds';

export type CardRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Seasonal';

export type KnowledgeCardDomain =
  | 'STEM'
  | 'Humanities'
  | 'Languages'
  | 'Analytical'
  | 'Polymath'
  | 'Seasonal';

export type SeasonId = 'winter_archive' | 'spring_bloom' | 'summer_zenith' | 'autumn_harvest';

export type MilestoneAnimationStyle =
  | 'classic_confetti'
  | 'prismatic_ring'
  | 'banner_slide'
  | 'minimal_fade';

export interface KnowledgeCardDefinition {
  id: string;
  title: string;
  subtitle: string;
  domain: KnowledgeCardDomain;
  rarity: CardRarity;
  seasonId?: SeasonId;
  unlockRequirementLabel: string;
  /** Minimum meaningful effort criteria */
  criteria: {
    minQuizzesCompleted?: number;
    minAccuracyPct?: number;
    minQuestionsInAttempt?: number;
    minStreakDays?: number;
    subjectKeyword?: string;
    seasonRequired?: SeasonId;
  };
  cosmeticTokenValue: number;
  factSnippet: string;
}

export interface OwnedKnowledgeCard {
  cardId: string;
  unlockedAt: string;
  attemptId?: string;
  sourceQuizTitle?: string;
  accuracyAchieved?: number;
  finishId: string; // e.g., 'matte_slate', 'gilded_foil', 'prismatic_holo'
  pinnedToMuseum: boolean;
}

export interface ShowcaseSlotItem {
  slotIndex: number;
  itemType: 'badge' | 'knowledge_card' | 'museum_artifact';
  itemId: string;
  caption?: string;
}

export interface AchievementShowcaseRoom {
  id: string;
  name: string;
  themeStyle: 'gallery_classic' | 'observatory_night' | 'atelier_warm' | 'botanical_wing';
  description: string;
  featuredItems: ShowcaseSlotItem[];
  updatedAt: string;
}

export interface MuseumArtifactExhibit {
  id: string;
  title: string;
  category: 'quiz_triumph' | 'streak_chronicle' | 'seasonal_relic' | 'challenge_trophy';
  subject: string;
  earnedAt: string;
  provenanceSummary: string;
  scoreSummary?: string;
  frameStyle: string;
}

export interface StudyEnvironmentUnlockSpec {
  id: string;
  worldId: VisualWorldId;
  name: string;
  description: string;
  unlockMode: 'starter' | 'milestone' | 'cosmetic_tokens';
  requiredQuizzes?: number;
  requiredStreak?: number;
  requiredMinAccuracyPct?: number;
  tokenCost?: number;
}

export interface CustomChallengeRules {
  targetAccuracyPct: number; // 65..100
  minQuestions: number; // 5..50
  timeLimitMinutes: number; // 0 (untimed) or 2..90
  allowHints: boolean;
  subjectFocus: string;
  targetCompletions: number; // 1..10
}

export interface PersonalChallenge {
  id: string;
  title: string;
  description: string;
  rules: CustomChallengeRules;
  source: 'personal' | 'community';
  seasonId?: SeasonId;
  scheduledDateLabel?: string;
  currentCompletions: number;
  status: 'active' | 'completed';
  completedAt?: string;
  createdAt: string;
  cosmeticTokenReward: number;
  claimedReward: boolean;
}

export interface CommunityChallengeEvent {
  id: string;
  title: string;
  theme: string;
  seasonId: SeasonId;
  weekLabel: string;
  rules: CustomChallengeRules;
  cosmeticTokenReward: number;
  cardRewardId?: string;
}

export interface SeasonalCollectionSet {
  seasonId: SeasonId;
  name: string;
  tagline: string;
  months: number[]; // 1-based calendar months belonging to this season
  cardIds: string[];
  completionTokenBonus: number;
}

export type CosmeticCategory = 'card_finish' | 'museum_frame' | 'showcase_lighting' | 'milestone_fx';

export interface CosmeticWorkshopItem {
  id: string;
  name: string;
  category: CosmeticCategory;
  description: string;
  tokenCost: number;
  previewToken: string;
}

export interface MilestoneAnimationSettings {
  style: MilestoneAnimationStyle;
  intensity: 'gentle' | 'vibrant';
  soundCuesEnabled: boolean;
}

export interface LearningCompletionSignal {
  attemptId: string;
  quizTitle: string;
  subject: string;
  score: number;
  total: number;
  accuracyPct: number;
  timeSpentSeconds: number;
  usedHintsCount?: number;
  streakDays: number;
  totalQuizzesCompleted: number;
  nowIso?: string;
}

export interface EngagementEvaluationOutcome {
  acceptedEffort: boolean;
  rejectionReason?: string;
  newlyUnlockedCards: OwnedKnowledgeCard[];
  newlyCreatedExhibits: MuseumArtifactExhibit[];
  newlyUnlockedEnvironments: string[];
  advancedChallengeIds: string[];
  completedChallengeIds: string[];
  tokensAwarded: number;
  completedSeasonSetIds: SeasonId[];
}

export interface EngagementWorkspaceState {
  version: number; // Required numeric version for Firestore adaptive_state rules
  cosmeticTokens: number;
  lifetimeTokensEarned: number;
  activeSeasonId: SeasonId;
  completedSeasonSetIds: SeasonId[];
  ownedCards: OwnedKnowledgeCard[];
  showcaseRooms: AchievementShowcaseRoom[];
  museumExhibits: MuseumArtifactExhibit[];
  unlockedEnvironmentIds: string[];
  equippedEnvironmentId: string;
  personalChallenges: PersonalChallenge[];
  joinedCommunityEventIds: string[];
  ownedCosmeticIds: string[];
  equippedCosmetics: Record<CosmeticCategory, string>;
  milestoneAnimation: MilestoneAnimationSettings;
  processedAttemptIds: string[];
  lastDailyCardGrantDate?: string;
  updatedAt: string;
}
