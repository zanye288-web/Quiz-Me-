import type { ExamFormatId } from './quiz';
import type { DifficultyTier } from './academicProfile';

export type DataCompletenessTier = 'rich' | 'moderate' | 'sparse' | 'empty';

export type QuestionSectionCategory =
  | 'Objective'
  | 'Structured Theory'
  | 'Practical / Applied'
  | 'Essay / Extended'
  | 'Other';

export type DifficultyTierLabel = 'Foundation' | 'Standard' | 'Advanced';
export type CognitiveDomainLabel = 'Recall' | 'Application' | 'Analysis';

export interface PastQuestionObservation {
  id: string;
  examFormat: ExamFormatId;
  subject: string;
  curriculumLevel: string;
  year: number | null;
  sessionLabel: string;
  topic: string;
  sectionType: QuestionSectionCategory;
  marks: number;
  difficultyTier: DifficultyTierLabel;
  cognitiveLevel: CognitiveDomainLabel;
  commandWord: string;
  questionPreview: string;
  sourceLabel: string;
}

export interface ExamDatasetAudit {
  examFormat: ExamFormatId;
  examBoardName: string;
  subject: string;
  curriculumLevel: string;
  observedQuestionCount: number;
  observedPackCount: number;
  yearsObserved: number[];
  dataCompleteness: DataCompletenessTier;
  limitations: string[];
  nonGuaranteeNotice: string;
}

export interface SectionPatternStat {
  section: QuestionSectionCategory;
  questionCount: number;
  questionSharePct: number;
  totalMarks: number;
  marksSharePct: number;
}

export interface CommandWordStat {
  commandWord: string;
  count: number;
  sharePct: number;
}

export interface ExaminationPatternAnalysis {
  dataOrigin: 'observed_historical';
  paperBlueprints: Array<{
    paperNumber: string;
    paperTitle: string;
    durationMinutes: number;
    totalMarks: number;
  }>;
  sectionBreakdown: SectionPatternStat[];
  commandWordBreakdown: CommandWordStat[];
  examinerInsights: string[];
  averageMarksPerQuestion: number;
}

export interface YearlyTrendPoint {
  year: number;
  questionCount: number;
  totalMarks: number;
  topTopic: string;
  advancedSharePct: number;
}

export interface TopicTrendRow {
  topic: string;
  totalObservedCount: number;
  countsByYear: Record<number, number>;
  trendDirection: 'rising' | 'stable' | 'declining' | 'single_period';
}

export interface PastQuestionTrendAnalysis {
  dataOrigin: 'observed_historical';
  yearsObserved: number[];
  yearlySeries: YearlyTrendPoint[];
  topicYearMatrix: TopicTrendRow[];
  hasMultiYearCoverage: boolean;
}

export interface TopicPriorityItem {
  rank: number;
  topic: string;
  subject: string;
  isFrequentlyTested: boolean;
  observedFrequencyCount: number;
  observedFrequencyPct: number;
  observedMarksSharePct: number;
  observedYearsCount: number;
  learnerAccuracyPct: number | null;
  learnerAttemptsCount: number;
  learnerMistakesCount: number;
  priorityScore: number;
  priorityTier: 'Critical Priority' | 'High Priority' | 'Moderate Priority' | 'Maintenance';
  rankingScoreBreakdown: {
    frequencyWeight: number;
    marksWeight: number;
    recencyWeight: number;
    learnerGapWeight: number;
  };
  rankingRationale: string[];
}

export interface DifficultyBucketStat {
  tier: DifficultyTierLabel;
  observedCount: number;
  observedPct: number;
  marksSharePct: number;
  learnerAccuracyPct: number | null;
  learnerAttemptCount: number;
}

export interface CognitiveBucketStat {
  level: CognitiveDomainLabel;
  observedCount: number;
  observedPct: number;
}

export interface QuestionDifficultyDistribution {
  dataOrigin: 'observed_historical';
  byTier: DifficultyBucketStat[];
  byCognitive: CognitiveBucketStat[];
  meanMarksPerQuestion: number;
}

export interface ForecastTrajectoryPoint {
  horizonLabel: string;
  dayOffset: number;
  baselineProjectedPct: number | null;
  withTargetedRevisionPct: number | null;
  lowerBoundPct: number | null;
  upperBoundPct: number | null;
}

export interface ExamReadinessAndForecast {
  dataOrigin: 'statistical_projection';
  isGuaranteedPrediction: false;
  status: 'ready' | 'insufficient_data';
  confidenceLevel: 'low' | 'moderate' | 'high';
  readinessScorePct: number | null;
  readinessLabel:
    | 'Exam-Ready'
    | 'On Track'
    | 'Needs Targeted Revision'
    | 'Insufficient Practice Data';
  projectedScorePct: number | null;
  confidenceIntervalPct: [number, number] | null;
  projectedBoardGrade: {
    gradeBadge: string;
    scaledScoreText: string;
    verdict: string;
  } | null;
  relevantAttemptsCount: number;
  topicCoveragePct: number;
  trajectory: ForecastTrajectoryPoint[];
  projectionDisclaimer: string;
}

export interface SectionTimeAllocation {
  section: QuestionSectionCategory;
  marksSharePct: number;
  recommendedMinutes: number;
  reviewBufferMinutes: number;
}

export interface ExamTimeManagementAnalysis {
  boardTotalDurationMinutes: number;
  boardTotalMarks: number;
  estimatedTotalQuestions: number;
  recommendedMinutesPerMark: number;
  recommendedSecondsPerQuestion: number;
  learnerAvgSecondsPerQuestion: number | null;
  pacingDeltaSeconds: number | null;
  pacingStatus: 'no_timing_data' | 'optimal' | 'rushing_risk' | 'too_slow';
  sectionAllocations: SectionTimeAllocation[];
  pacingRecommendations: string[];
}

export interface StrategyActionItem {
  id: string;
  priority: 'critical' | 'high' | 'medium';
  title: string;
  reason: string;
  subject: string;
  topic: string;
  recommendedQuestionCount: number;
  recommendedDifficulty: DifficultyTier;
  actionType: 'targeted_quiz' | 'study_notes' | 'timed_mock';
}

export interface PersonalExamStrategy {
  overallFocusSummary: string;
  daysUntilExam: number | null;
  recommendedWeeklyHours: number;
  phases: Array<{
    phaseTitle: string;
    allocationPct: number;
    focusTopics: string[];
    guidance: string;
  }>;
  actionableRecommendations: StrategyActionItem[];
  examHallChecklist: string[];
}

export interface ExamIntelligenceReport {
  generatedAt: string;
  datasetAudit: ExamDatasetAudit;
  patternAnalysis: ExaminationPatternAnalysis;
  trendAnalysis: PastQuestionTrendAnalysis;
  frequentlyTestedTopics: TopicPriorityItem[];
  topicPriorities: TopicPriorityItem[];
  difficultyDistribution: QuestionDifficultyDistribution;
  readinessAndForecast: ExamReadinessAndForecast;
  timeManagement: ExamTimeManagementAnalysis;
  personalStrategy: PersonalExamStrategy;
}

export interface QuestionPatternComparisonResult {
  mode: 'boards' | 'subjects';
  leftLabel: string;
  rightLabel: string;
  leftSampleSize: number;
  rightSampleSize: number;
  leftDurationMinutes: number;
  rightDurationMinutes: number;
  leftSecondsPerQuestion: number;
  rightSecondsPerQuestion: number;
  leftObjectiveSharePct: number;
  rightObjectiveSharePct: number;
  leftTheorySharePct: number;
  rightTheorySharePct: number;
  leftTopTopics: Array<{ topic: string; pct: number }>;
  rightTopTopics: Array<{ topic: string; pct: number }>;
  overlappingTopics: string[];
  leftOnlyTopics: string[];
  rightOnlyTopics: string[];
  keyDifferences: string[];
  comparisonLimitationNotice: string;
}

export interface ExamIntelligenceQuery {
  examFormat: ExamFormatId;
  subject: string;
  curriculumLevel?: string;
  targetExamDateIso?: string;
  historyRecords: Array<{
    id: string;
    quizTitle: string;
    date: string;
    score: number;
    total: number;
    percentage: number;
    timeSpentSeconds: number;
    difficulty?: string;
    quizData?: {
      subject?: string;
      examFormat?: ExamFormatId;
      tags?: string[];
      questions?: Array<{
        id: number;
        topic?: string;
        subject?: string;
        question: string;
      }>;
    };
    answers?: Array<{
      questionId: number;
      userAnswer: string;
      isCorrect: boolean;
    }>;
  }>;
  mistakes?: Array<{
    subject: string;
    topic: string;
    status: 'needs_review' | 'practicing' | 'mastered';
  }>;
  customObservations?: PastQuestionObservation[];
}
