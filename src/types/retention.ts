import type { DifficultyTier } from './academicProfile';

export type TopicMasteryStage =
  | 'not_started'
  | 'learning'
  | 'developing'
  | 'proficient'
  | 'mastered';

export interface DifficultyPerformanceBucket {
  attempts: number;
  correct: number;
}

export interface TopicMasteryRecord {
  key: string; // `${subject.toLowerCase()}::${topic.toLowerCase()}`
  subject: string;
  topic: string;
  questionsAttempted: number;
  correctAnswers: number;
  incorrectAnswers: number;
  performanceByDifficulty: Record<DifficultyTier, DifficultyPerformanceBucket>;
  repeatedMistakesCount: number;
  sessionAccuracies: number[]; // chronologically ordered last 10 sessions (0..100)
  improvementDelta: number; // recent sessions avg minus earlier baseline
  firstLearnedAt: string;
  lastLearnedAt: string;
  lastRevisedAt: string | null;
  revisionIntervalDays: number;
  nextRevisionDueAt: string;
  confidenceScore: number; // 0..100 sample & difficulty breadth confidence
  masteryPercent: number; // 0..100 composite mastery
  stage: TopicMasteryStage;
}

export type DailyMissionType =
  | 'quiz'
  | 'mistake_review'
  | 'vocabulary_notes'
  | 'weak_subject_practice'
  | 'spaced_revision';

export interface DailyMissionOption {
  id: string;
  missionType: DailyMissionType;
  title: string;
  description: string;
  whyRecommended: string;
  subject: string;
  topic: string;
  targetCount: number;
  effortLevel: 'light' | 'moderate' | 'deep';
  difficulty: DifficultyTier;
  xpReward: number;
  gemsReward: number;
}

export interface AdaptiveDailyMission extends DailyMissionOption {
  localDateKey: string; // YYYY-MM-DD in student's local timezone
  currentCount: number;
  status: 'active' | 'completed' | 'claimed';
  completedAt?: string;
  claimedAt?: string;
  alternatives: DailyMissionOption[];
}

export interface FlexibleStreakState {
  currentStreak: number;
  bestStreak: number;
  weeklyGoalDays: number; // 3..7 flexible weekly commitment
  activeLocalDates: string[]; // deduplicated YYYY-MM-DD local dates
  lastActiveLocalDate: string | null;
  recoveryOpportunity: {
    missedLocalDate: string;
    expiresAtLocalDate: string;
    recovered: boolean;
  } | null;
  recoveriesUsedCount: number;
  milestonesUnlocked: number[]; // e.g. [3, 7, 14, 30]
}

export type WeeklyChallengeCategory =
  | 'subject'
  | 'mixed_topic'
  | 'personal_best'
  | 'revision_sprint';

export type CompetitionMode = 'private_personal_best' | 'opt_in_cohort';

export interface WeeklyChallenge {
  id: string;
  weekKey: string; // e.g. 2026-W47 (local week)
  category: WeeklyChallengeCategory;
  title: string;
  description: string;
  subject: string;
  academicLevelLabel: string;
  targetCount: number;
  currentCount: number;
  baselineMetric?: number; // Personal-best target accuracy/score
  xpReward: number;
  gemsReward: number;
  status: 'active' | 'completed' | 'claimed';
  claimedAt?: string;
}

export interface SmartRecommendationItem {
  id: string;
  actionType:
    | 'continue_topic'
    | 'step_up_difficulty'
    | 'review_mistakes'
    | 'read_notes'
    | 'weak_subject'
    | 'past_paper'
    | 'explore_related'
    | 'spaced_revision';
  title: string;
  subject: string;
  topic: string;
  suggestedDifficulty: DifficultyTier;
  reason: string; // Plain-language explainable reason
  estimatedMinutes: number;
  xpPotential: number;
}

export type NotificationFrequency = 'minimal' | 'balanced' | 'daily_digest';

export interface NotificationPreferences {
  enabled: boolean;
  frequency: NotificationFrequency;
  quietHoursStart: number; // 0-23 local hour
  quietHoursEnd: number; // 0-23 local hour
  childSafeguardMode: boolean; // Automatically recommended for Early / Primary stages
  categories: {
    missions: boolean;
    weeklyReport: boolean;
    milestones: boolean;
    spacedRevision: boolean;
    goals: boolean;
  };
}

export type SmartNotificationCategory =
  | 'mission_ready'
  | 'weekly_report'
  | 'milestone'
  | 'revision_due'
  | 'goal_completed';

export interface SmartNotification {
  id: string;
  dedupKey: string;
  category: SmartNotificationCategory;
  title: string;
  message: string;
  actionLabel?: string;
  actionTab?: string;
  createdAt: string;
  read: boolean;
}

export interface LearningGoalItem {
  id: string;
  title: string;
  subject: string;
  targetDate?: string;
  targetMasteryPercent: number;
  completed: boolean;
  completedAt?: string;
  createdAt: string;
}

export interface RetentionTelemetryEvent {
  id: string;
  type:
    | 'session_active'
    | 'quiz_started'
    | 'quiz_completed'
    | 'mission_completed'
    | 'companion_engaged'
    | 'goal_completed'
    | 'mastery_improved'
    | 'challenge_completed'
    | 'mistake_reviewed';
  localDateKey: string;
  timestamp: string;
  studySeconds?: number;
  accuracyPercent?: number;
  masteryDelta?: number;
  feature?: string;
}

export interface RetentionAnalyticsSummary {
  firstActiveLocalDate: string | null;
  dauToday: boolean;
  wauDaysCount: number; // unique active local days in last 7 days
  mauDaysCount: number; // unique active local days in last 30 days
  day1Retained: boolean;
  day7Retained: boolean;
  day30Retained: boolean;
  quizStartsCount: number;
  quizCompletionsCount: number;
  quizCompletionRate: number; // 0..100
  dailyMissionCompletionRate: number; // 0..100
  totalMissionsCompleted: number;
  companionInteractionsCount: number;
  learningGoalsCompletedCount: number;
  topicMasteryImprovementsCount: number;
  returningSessionsCount: number;
  totalStudyMinutesLast7Days: number;
  averageVerifiedAccuracyLast7Days: number;
  avgMasteryImprovementDelta: number;
  featureUsageCounts: Record<string, number>;
}

export interface StudentRetentionState {
  version: number;
  topicMastery: Record<string, TopicMasteryRecord>;
  missionsDateKey: string;
  dailyMissions: AdaptiveDailyMission[];
  totalMissionsCompleted: number;
  streak: FlexibleStreakState;
  weekKey: string;
  weeklyChallenges: WeeklyChallenge[];
  competitionMode: CompetitionMode;
  learningGoals: LearningGoalItem[];
  notificationPrefs: NotificationPreferences;
  notifications: SmartNotification[];
  telemetryEvents: RetentionTelemetryEvent[];
  weeklyStudyMinutes: Record<string, number>; // localDateKey -> verified study seconds
  weeklyXpByDate: Record<string, number>; // localDateKey -> verified XP earned
  claimedMilestones: Record<string, string>; // dedupKey -> ISO timestamp
  updatedAt: string;
}
