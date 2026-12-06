import type {
  AcademicProfile,
  QuestionStyle,
  QuestionSubPart,
  QuestionVerificationReport,
  StructuredImageMetadata,
} from './academicProfile';

export type QuestionType = 'multiple_choice' | 'fill_in_blank' | 'open_explanation' | 'code_media_challenge';
export type CreatorQuestionFormat =
  | 'multiple_choice'
  | 'multi_select'
  | 'true_false'
  | 'dropdown'
  | 'short_answer'
  | 'fill_in_blank'
  | 'long_answer'
  | 'mathematical'
  | 'code_challenge'
  | 'diagram_interpretation'
  | 'matching'
  | 'ordering'
  | 'rating_scale'
  | 'structured';

export interface MatchingPair {
  id: string;
  left: string;
  right: string;
}

export interface RatingScaleConfig {
  min: number;
  max: number;
  lowLabel?: string;
  highLabel?: string;
  targetValue?: number;
}

export type PersonaType = 'Teacher' | 'Student';
export type DifficultyType = 'Beginner' | 'Easy' | 'Intermediate' | 'Advanced' | 'Expert' | 'Master';
export type CognitiveDomain = 'Foundations' | 'Applied Logic' | 'Syntax & Execution' | 'Analytical Reasoning' | 'Edge Cases';
export type AssessmentMode = 'practice' | 'exam' | 'taxonomy';
export type ExamFormatId =
  | 'checkpoint'
  | 'waec'
  | 'jamb'
  | 'neco'
  | 'nabteb'
  | 'bece'
  | 'nbais'
  | 'igcse'
  | 'edexcel_igcse'
  | 'sat'
  | 'ap_ib'
  | 'ged'
  | 'gcse_uk'
  | 'alevel_uk'
  | 'kcse_kenya'
  | 'uneb_uganda'
  | 'zimsec'
  | 'nsc_matric_sa'
  | 'gaokao_china'
  | 'jee_neet_india'
  | 'atar_australia'
  | 'abitur_germany'
  | 'bac_france'
  | 'enem_brazil'
  | 'ielts_toefl'
  | 'standard_exam';

export interface GamifiedFeedback {
  success_quote: string;
  hint: string;
}

export interface Question {
  id: number;
  type: QuestionType;
  authoring_format?: CreatorQuestionFormat;
  question_style?: QuestionStyle;
  question: string;
  options?: string[] | null;
  correct_answer: string;
  correct_answers?: string[] | null;
  explanation: string;
  option_explanations?: Record<string, string> | null;
  difficulty?: DifficultyType;
  topic?: string;
  subject?: string;
  image_url?: string | null;
  image_caption?: string | null;
  image_layout?: 'top' | 'left' | 'split' | 'background' | 'none';
  image_search_query?: string | null;
  image_source?: string | null;
  image_source_url?: string | null;
  image_attribution?: string | null;
  image_metadata?: StructuredImageMetadata | null;
  media_timestamp?: string | null;
  code_snippet?: string | null;
  language?: string | null;
  blank_context?: {
    prefix?: string;
    suffix?: string;
    word_bank?: string[];
  };
  sub_parts?: QuestionSubPart[] | null;
  matching_pairs?: MatchingPair[] | null;
  sequence_items?: string[] | null;
  rating_scale?: RatingScaleConfig | null;
  verification?: QuestionVerificationReport | null;
  gamified_feedback: GamifiedFeedback;
  pedagogy_note?: string | null;
  rubric?: string[] | null;
  domain?: CognitiveDomain;
  points?: number;
  bloom_level?: 'Remember' | 'Understand' | 'Apply' | 'Analyze';
  academic_level_label?: string;
  bankQuestionId?: string;
}

export interface StudyGuide {
  key_takeaways: string[];
  core_vocabulary: Array<{ term: string; definition: string }>;
  recommended_review: string;
}

export type DeckTheme = 'gamma-dark' | 'gamma-emerald' | 'gamma-ocean' | 'gamma-sunset' | 'gamma-minimal';

export interface QuizResponse {
  app_name: 'Quiz Me!';
  persona: PersonaType;
  quiz_title: string;
  summary: string;
  questions: Question[];
  difficulty?: DifficultyType;
  study_guide?: StudyGuide;
  key_takeaways?: TrackKeyTakeaways;
  created_at?: string;
  tags?: string[];
  pedagogical_topic?: 'STEM' | 'History' | 'Social Sciences' | 'Humanities & Literature' | 'Arts & Culture' | 'Business & Finance' | string;
  pedagogical_subtopic?: string;
  language?: string; // Language code, e.g. 'en-US', 'es-ES', 'fr-FR', 'ja-JP'
  language_name?: string; // e.g. 'Spanish (Español)'
  cover_image?: string | null;
  deck_theme?: DeckTheme;
  target_audience?: string;
  calculatorEnabled?: boolean;
  dictionaryEnabled?: boolean;
  aiVerified?: boolean;
  aiVerificationScore?: number;
  aiVerificationSummary?: string;
  academicProfile?: AcademicProfile | null;
  subject?: string;
  examFormat?: ExamFormatId;
  timedMode?: boolean;
  timerType?: 'total' | 'per_question';
  timeLimitMinutes?: number;
  perQuestionSeconds?: number;
  autoSubmitOnExpiry?: boolean;
}

export type TimerRangePresetId = 'untimed' | 'blitz_1_3' | 'standard_3_10' | 'exam_10_25' | 'custom_range';

export interface AssessmentConfig {
  mode: AssessmentMode;
  examFormat?: ExamFormatId;
  feedbackTiming: 'instant' | 'deferred'; // instant feedback vs review at end (exam)
  timeLimitMinutes: number; // 0 = untimed (max cutoff)
  minTimeMinutes?: number; // Minimum time in range (e.g. 2 min)
  maxTimeMinutes?: number; // Maximum time in range (e.g. 10 min)
  timerRangeEnabled?: boolean; // Whether a Min-Max time range window is active
  timerRangePreset?: TimerRangePresetId;
  passingScorePercent: number; // e.g. 70
  shuffleQuestions: boolean;
  allowHints: boolean;
  calculatorEnabled?: boolean;
  dictionaryEnabled?: boolean;
  challengeMode?: boolean; // Optional separate Speed Round mode that doesn't affect mastery levels
  challengeTimerSeconds?: number; // Per-question time limit, e.g. 15, 20, 30
  interleavedMode?: boolean; // Mixes questions from different topics instead of grouping by topic
  adaptiveDifficulty?: boolean; // Adjusts difficulty automatically aiming for 70-80% accuracy
  speedRoundMode?: boolean; // Separate optional timer mode that doesn't affect mastery
}

export interface QuizRecommendation {
  id: string;
  title: string;
  topic: string;
  description: string;
  difficulty: DifficultyType;
  targetDomain: string;
  reasonCategory: 'Remediation' | 'Progression' | 'Reinforcement' | 'Mastery';
  matchReason: string;
  suggestedQuestionCount: number;
  suggestedTypes: QuestionType[];
  estimatedMinutes: number;
  xpReward: number;
  icon?: string;
  samplePrompt: string;
  prebuiltQuiz?: QuizResponse;
}

export interface UserStats {
  streak: number;
  hearts: number;
  maxHearts: number;
  xp: number;
  gems: number;
  coins?: number;
  unlockedMascots?: string[];
  unlockedAccessories?: string[];
  equippedAccessory?: string;
  level: number;
  quizzesCompleted: number;
  totalCorrect: number;
  totalQuestions: number;
  badges: string[];
  totalTimeSpentSeconds?: number;
  masteryByDomain?: Record<string, { correct: number; total: number }>;
  fixedMistakesCount?: number;
  masteredTopics?: string[];
  takeawaysSavedCount?: number;
  equippedTitle?: string;
  equippedAvatarCosmetic?: string;
}

export interface RecommendedVideo {
  id: string;
  title: string;
  channel: string;
  url: string;
  embedUrl?: string;
  durationMinutes: number;
  topic: string;
  targetType: 'failed' | 'passed';
  reason: string;
  thumbnailUrl?: string;
  difficulty?: DifficultyType;
}

export interface RecommendedWebsite {
  id: string;
  title: string;
  domain: string;
  url: string;
  description: string;
  topic: string;
  targetType: 'failed' | 'passed';
  reason: string;
  interactive?: boolean;
}

export interface RecommendedDocument {
  id: string;
  title: string;
  docType: 'guide' | 'cheatsheet' | 'textbook' | 'summary' | 'article';
  summary: string;
  topic: string;
  keyTakeaways: string[];
  url?: string;
  targetType: 'failed' | 'passed';
  reason: string;
}

export interface TutorSessionPlan {
  headline: string;
  diagnosticSummary: string;
  primaryFailedConcept?: string;
  recommendedStartingPrompt: string;
  quickPrompts: string[];
}

export interface StudyRecommendationsData {
  videos: RecommendedVideo[];
  websites: RecommendedWebsite[];
  documents: RecommendedDocument[];
  tutorPlan: TutorSessionPlan;
  failedTopicsSummary: string[];
  passedTopicsSummary: string[];
  overallMasteryPercent: number;
}

export interface IngestFileInput {
  name: string;
  size: number;
  mimeType: string;
  base64Data?: string;
  previewUrl?: string;
}

export interface TrackKeyTakeaways {
  executiveSummary: string;
  keyTakeaways: string[];
  coreConcepts: Array<{ term: string; explanation: string }>;
  prepTip: string;
  sourceSnippet?: string;
  estimatedReadMinutes?: number;
}



