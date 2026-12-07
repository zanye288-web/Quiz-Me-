import type { ExamBoard } from './examinerIntelligence';
import type { AcademicProfile, DifficultyTier } from './academicProfile';

export type BloomsTaxonomyLevel =
  | 'remember'
  | 'understand'
  | 'apply'
  | 'analyze'
  | 'evaluate'
  | 'create';

export type AccuracyVerificationStatus =
  | 'verified_deterministic'
  | 'verified_ai_grounded'
  | 'refuted'
  | 'unestablished';

export type IssueSeverity = 'critical' | 'major' | 'minor' | 'info';

export type QualityCheckCategory =
  | 'fact_check'
  | 'answer_accuracy'
  | 'ambiguity'
  | 'duplicate_meaning'
  | 'distractor_quality'
  | 'curriculum_alignment'
  | 'difficulty_validation'
  | 'explanation_quality'
  | 'outdated_information';

export interface QualityFinding {
  id: string;
  category: QualityCheckCategory;
  severity: IssueSeverity;
  title: string;
  detail: string;
  evidence?: string;
  confidencePct: number;
}

export interface QualityVerificationQuestionInput {
  id: string;
  question: string;
  questionType?: string;
  options?: string[];
  correctAnswer: string;
  explanation?: string;
  subject?: string;
  topic?: string;
  difficulty?: string;
  declaredBloomsLevel?: BloomsTaxonomyLevel;
  examBoard?: ExamBoard | string;
  curriculumLevel?: string;
  learningObjectives?: string[];
  sourceCitation?: string;
  yearTag?: string;
}

export interface DistractorAnalysisResult {
  score: number; // 0 - 100
  optionCount: number;
  weakDistractors: string[];
  hasLengthBiasClue: boolean;
  hasPrecisionBiasClue: boolean;
  hasLazyAllNoneOption: boolean;
  hasDuplicateOrEquivalentOptions: boolean;
  notes: string[];
}

export interface AmbiguityAnalysisResult {
  score: number; // 0 - 100 (100 = unambiguous)
  isAmbiguous: boolean;
  multipleCorrectCandidate: boolean;
  hasDoubleNegative: boolean;
  missingUnitOrConstraint: boolean;
  vagueSubjectiveQualifier: boolean;
  reasons: string[];
}

export interface DuplicateMeaningMatch {
  otherQuestionId: string;
  otherQuestionPreview: string;
  meaningSimilarityPct: number;
  lexicalSimilarityPct: number;
  sameCorrectAnswer: boolean;
  reason: string;
}

export interface CurriculumAlignmentResult {
  score: number; // 0 - 100
  aligned: boolean;
  targetBoard: string;
  targetLevelLabel: string;
  matchedObjectives: string[];
  unmatchedObjectives: string[];
  outOfBandTerms: string[];
  notes: string[];
}

export interface DifficultyValidationResult {
  score: number; // 0 - 100
  declaredDifficulty: DifficultyTier | string;
  inferredDifficulty: DifficultyTier;
  inferredBloomsLevel: BloomsTaxonomyLevel;
  aligned: boolean;
  mismatchReason?: string;
}

export interface ExplanationQualityResult {
  score: number; // 0 - 100
  isSufficient: boolean;
  isCircularRestatement: boolean;
  hasCausalReasoning: boolean;
  referencesCorrectAnswer: boolean;
  notes: string[];
}

export interface OutdatedInfoResult {
  isPotentiallyOutdated: boolean;
  riskScore: number; // 0 = timeless, 100 = high outdated risk
  flaggedSignals: Array<{
    signal: string;
    reason: string;
    confidencePct: number;
  }>;
}

export interface QualityDimensionBreakdown {
  factualAndAnswerAccuracy: number; // max 25
  clarityAndUnambiguity: number; // max 15
  distractorCraft: number; // max 15
  curriculumAndDifficultyFit: number; // max 15
  explanationPedagogy: number; // max 15
  uniquenessAndTimeliness: number; // max 15
}

export interface SuggestedQuestionCorrection {
  id: string;
  questionId: string;
  reason: string;
  confidencePct: number;
  sourceMethod: 'deterministic' | 'ai_grounded';
  patch: {
    question?: string;
    options?: string[];
    correctAnswer?: string;
    explanation?: string;
    difficulty?: DifficultyTier;
  };
}

export type QualityReviewDecision =
  | 'pending'
  | 'approved'
  | 'edited_and_approved'
  | 'rejected';

export interface QuestionQualityAssessment {
  questionId: string;
  originalSnapshot: QualityVerificationQuestionInput;
  accuracyStatus: AccuracyVerificationStatus;
  accuracyConfidencePct: number;
  accuracySummary: string;
  supportingEvidence: string[];
  overallScore: number; // 0 - 100
  qualityGrade: 'A' | 'B' | 'C' | 'D' | 'F';
  dimensionBreakdown: QualityDimensionBreakdown;
  findings: QualityFinding[];
  distractorAnalysis: DistractorAnalysisResult;
  ambiguityAnalysis: AmbiguityAnalysisResult;
  duplicateMatches: DuplicateMeaningMatch[];
  curriculumAlignment: CurriculumAlignmentResult;
  difficultyValidation: DifficultyValidationResult;
  explanationQuality: ExplanationQualityResult;
  outdatedInfo: OutdatedInfoResult;
  suggestedCorrection: SuggestedQuestionCorrection | null;
  reviewDecision: QualityReviewDecision;
  aiAuditRan: boolean;
  aiModelUsed?: string;
  aiErrorNotice?: string;
  assessedAt: string;
}

export interface BatchQualitySummary {
  totalQuestions: number;
  averageQualityScore: number;
  verifiedCount: number;
  refutedCount: number;
  unestablishedCount: number;
  ambiguousCount: number;
  duplicatePairsCount: number;
  weakDistractorCount: number;
  outdatedRiskCount: number;
  curriculumMisalignedCount: number;
  pendingSuggestionsCount: number;
}

export interface VerificationHistoryEntry {
  id: string;
  timestamp: string;
  questionId: string;
  questionPreview: string;
  decision: 'audited' | 'approved' | 'edited_and_approved' | 'rejected' | 'reverted';
  reviewerNote?: string;
  previousAccuracyStatus: AccuracyVerificationStatus;
  resultingScore: number;
  beforeSnapshot?: Partial<QualityVerificationQuestionInput>;
  afterSnapshot?: Partial<QualityVerificationQuestionInput>;
  sourceMethod: 'deterministic' | 'ai_grounded' | 'manual_review';
}

export interface DeepFactCheckAIItemResult {
  questionId: string;
  verdict: 'verified' | 'refuted' | 'inconclusive';
  confidencePct: number; // 0 - 100
  explanationAccurate: boolean;
  ambiguousMultipleAnswers: boolean;
  outdatedFactDetected: boolean;
  curriculumFitScore: number;
  evidenceSummary: string;
  findings: Array<{
    category: QualityCheckCategory;
    severity: IssueSeverity;
    title: string;
    detail: string;
  }>;
  suggestedFix?: {
    question?: string;
    options?: string[];
    correctAnswer?: string;
    explanation?: string;
    reason: string;
  };
  groundingSources?: Array<{ title: string; url: string }>;
}

export interface BatchQualityAuditContext {
  academicProfile?: Partial<AcademicProfile> | null;
  targetBoard?: string;
  targetDifficulty?: DifficultyTier | string;
  learningObjectives?: string[];
}
