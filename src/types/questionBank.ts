import type { DifficultyType, PersonaType, Question, QuestionType, QuizResponse } from './quiz';

export type QuestionBankStatus =
  | 'verified'
  | 'pending_review'
  | 'flagged'
  | 'rejected'
  | 'archived';

export type QuestionValidationStatus =
  | 'passed'
  | 'failed'
  | 'pending'
  | 'needs_review';

export type QuestionBankFormatType =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_in_blank'
  | 'short_answer'
  | 'matching'
  | 'scenario'
  | 'reasoning'
  | 'open_explanation'
  | 'code_media_challenge';

export type QuestionVariationType =
  | 'original'
  | 'reworded'
  | 'format_transformed'
  | 'difficulty_adapted'
  | 'options_transformed'
  | 'ai_generated'
  | 'manual_variation';

export interface QuestionValidationReport {
  factualityOk: boolean;
  answerKeyVerified: boolean;
  clarityOk: boolean;
  sufficientInfo: boolean;
  singleCorrectAnswer: boolean;
  plausibleDistractors: boolean;
  difficultyAligned: boolean;
  duplicateCheckOk: boolean;
  objectivePreserved: boolean;
  explanationAccurate: boolean;
  overallScore: number;
  passed: boolean;
  issues: string[];
  repairSuggestions?: string[];
  verifierMethod: 'deterministic+independent_ai' | 'deterministic_only';
  verifierModel?: string;
  checkedAt: string;
}

export interface QuestionBankItem {
  id: string;
  fingerprintHash: string;
  parentQuestionId: string | null;
  rootQuestionId: string;
  version: number;
  question: string;
  questionType: QuestionBankFormatType;
  options: string[] | null;
  correctAnswer: string;
  incorrectOptions: string[] | null;
  explanation: string;
  optionExplanations: Record<string, string> | null;
  rubric: string[] | null;
  hint: string | null;
  successQuote: string | null;
  subject: string;
  topic: string;
  subtopic: string | null;
  category: string;
  collectionName: string;
  difficulty: DifficultyType;
  cognitiveLevel: string;
  variationType: QuestionVariationType;
  learningObjectives: string[];
  conceptsTested: string[];
  sourceReference: string;
  curriculumReference: string | null;
  status: QuestionBankStatus;
  validationStatus: QuestionValidationStatus;
  validationScore: number;
  validationReport: QuestionValidationReport | null;
  usageCount: number;
  lastUsedAt: string | null;
  correctResponsesCount: number;
  totalResponsesCount: number;
  createdBy: string;
  isAiGenerated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankVersion {
  id: string;
  questionId: string;
  versionNumber: number;
  changeType:
    | 'created'
    | 'edited'
    | 'variation_generated'
    | 'restored'
    | 'validated'
    | 'approved'
    | 'rejected'
    | 'archived';
  changedBy: string;
  changeSummary: string;
  snapshot: Partial<QuestionBankItem>;
  createdAt: string;
}

export interface QuestionExposureRecord {
  id: string;
  userId: string;
  questionId: string;
  quizId: string | null;
  subject: string;
  topic: string;
  seenCount: number;
  correctCount: number;
  incorrectCount: number;
  consecutiveCorrect: number;
  lastResult: 'correct' | 'incorrect';
  easeFactor: number; // x100, e.g., 250 = 2.50
  intervalDays: number;
  nextReviewDueAt: string;
  lastSeenAt: string;
}

export interface QuestionBankJob {
  id: string;
  jobType: 'batch_generate' | 'batch_validate' | 'fill_gaps' | 'variation_suite';
  status: 'queued' | 'running' | 'completed' | 'failed';
  subject: string;
  topic: string;
  difficulty: DifficultyType;
  requestedCount: number;
  completedCount: number;
  verifiedCount: number;
  flaggedCount: number;
  errorMessage: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankSettings {
  id: string;
  intelligentRotationEnabled: boolean;
  spacedRepetitionEnabled: boolean;
  autoValidateNewQuestions: boolean;
  autoBackgroundGeneration: boolean;
  requireAdminApprovalForAi: boolean;
  minValidationScoreToAutoApprove: number;
  cooldownQuizzesBeforeRepeat: number;
  preferredGenerationModel: string;
  updatedBy: string;
  updatedAt: string;
}

export interface DuplicateCandidatePair {
  questionAId: string;
  questionBId: string;
  questionAText: string;
  questionBText: string;
  subject: string;
  similarityScore: number;
  exactMatch: boolean;
}

export interface TopicCoverageGap {
  subject: string;
  topic: string;
  verifiedCount: number;
  pendingCount: number;
  recommendedTarget: number;
  deficit: number;
}

export interface QuestionBankAnalyticsSummary {
  totalQuestions: number;
  verifiedQuestions: number;
  pendingQuestions: number;
  flaggedQuestions: number;
  rejectedQuestions: number;
  archivedQuestions: number;
  aiGeneratedQuestions: number;
  approvedVariations: number;
  validationFailures: number;
  subjectsCount: number;
  subjects: string[];
  topics: string[];
  categories: string[];
  mostUsedQuestions: QuestionBankItem[];
  leastUsedQuestions: QuestionBankItem[];
  duplicatePairs: DuplicateCandidatePair[];
  topicCoverageGaps: TopicCoverageGap[];
  recentJobs: QuestionBankJob[];
  settings: QuestionBankSettings;
}

export interface QuestionVariationRequest {
  transformationCategory: 'rewording' | 'format' | 'difficulty' | 'options';
  targetFormat?: QuestionBankFormatType;
  targetDifficulty?: 'Beginner' | 'Intermediate' | 'Advanced' | 'Critical Thinking' | 'Application';
  rewordStyle?: 'structural' | 'scenario_shift' | 'vocabulary_clarity';
  customContext?: string;
}

export interface QuizAssemblyRequest {
  userId?: string;
  subject?: string;
  topic?: string;
  difficulty?: DifficultyType | 'Mixed';
  questionCount: number;
  preferredFormats?: QuestionBankFormatType[];
  persona?: PersonaType;
  progressDifficulty?: boolean;
  recentQuestionIds?: string[];
  allowAiTopUp?: boolean;
}

export interface QuizAssemblyResult {
  quiz: QuizResponse;
  bankSelectedIds: string[];
  reusedFromBankCount: number;
  aiTopUpCount: number;
  rotationMode: 'intelligent' | 'randomized';
  selectionNotes: string[];
}

export function mapBankFormatToQuizQuestionType(fmt: QuestionBankFormatType): QuestionType {
  switch (fmt) {
    case 'fill_in_blank':
      return 'fill_in_blank';
    case 'short_answer':
    case 'reasoning':
    case 'open_explanation':
      return 'open_explanation';
    case 'code_media_challenge':
      return 'code_media_challenge';
    case 'multiple_choice':
    case 'true_false':
    case 'matching':
    case 'scenario':
    default:
      return 'multiple_choice';
  }
}

export function bankItemToQuizQuestion(item: QuestionBankItem, numericIndex: number): Question {
  const mappedType = mapBankFormatToQuizQuestionType(item.questionType);
  return {
    id: numericIndex,
    type: mappedType,
    question_style:
      item.questionType === 'true_false'
        ? 'true_false'
        : item.questionType === 'scenario' || item.questionType === 'reasoning'
        ? 'critical_thinking'
        : item.questionType === 'fill_in_blank'
        ? 'fill_in_blank'
        : item.questionType === 'short_answer'
        ? 'short_answer'
        : 'multiple_choice',
    question: item.question,
    options:
      mappedType === 'multiple_choice'
        ? item.options && item.options.length >= 2
          ? item.options
          : item.questionType === 'true_false'
          ? ['True', 'False']
          : [item.correctAnswer, ...(item.incorrectOptions || [])].slice(0, 4)
        : undefined,
    correct_answer: item.correctAnswer,
    explanation: item.explanation,
    option_explanations: item.optionExplanations,
    difficulty: item.difficulty,
    topic: item.topic,
    subject: item.subject,
    rubric: item.rubric,
    bankQuestionId: item.id,
    gamified_feedback: {
      success_quote: item.successQuote || 'Sharp mastery! Concept reinforced.',
      hint: item.hint || `Focus on core principles of ${item.topic}.`,
    },
    verification: item.validationReport
      ? {
          verified: item.validationReport.passed,
          mathVerified: item.validationReport.answerKeyVerified,
          qaScore: item.validationReport.overallScore,
          checksPassed: [
            item.validationReport.factualityOk ? 'Factuality Verified' : '',
            item.validationReport.singleCorrectAnswer ? 'Single Answer Key' : '',
            item.validationReport.plausibleDistractors ? 'Plausible Distractors' : '',
          ].filter(Boolean),
          warnings: item.validationReport.issues,
        }
      : null,
  };
}
