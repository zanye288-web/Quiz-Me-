export type AcademicStage =
  | 'early_education'
  | 'primary'
  | 'secondary'
  | 'undergraduate'
  | 'postgraduate';

export type AcademicSubLevelId =
  // Early Education
  | 'preschool'
  | 'kindergarten'
  | 'nursery'
  | 'early_childhood_education'
  // Primary Education
  | 'primary_1'
  | 'primary_2'
  | 'primary_3'
  | 'primary_4'
  | 'primary_5'
  | 'primary_6'
  | 'grade_1'
  | 'grade_2'
  | 'grade_3'
  | 'grade_4'
  | 'grade_5'
  | 'grade_6'
  | 'international_primary'
  // Secondary Education
  | 'jss1'
  | 'jss2'
  | 'jss3'
  | 'ss1'
  | 'ss2'
  | 'ss3'
  | 'cambridge_lower_secondary'
  | 'igcse'
  | 'gcse'
  | 'o_level'
  | 'a_level'
  | 'us_middle_school'
  | 'us_high_school'
  // Undergraduate Education
  | 'undergrad_year_1'
  | 'undergrad_year_2'
  | 'undergrad_year_3'
  | 'undergrad_year_4'
  | 'undergrad_year_5'
  | 'undergrad_year_6'
  | 'associate_degree'
  | 'bachelors_degree'
  // Postgraduate Education
  | 'postgraduate_diploma'
  | 'masters_degree'
  | 'doctorate_phd'
  | 'postdoctoral_research';

export type DifficultyTier = 'Beginner' | 'Easy' | 'Intermediate' | 'Advanced' | 'Expert';

export type QuestionStyle =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_in_blank'
  | 'short_answer'
  | 'long_answer'
  | 'structured'
  | 'mathematical'
  | 'application'
  | 'critical_thinking'
  | 'scenario'
  | 'diagram_interpretation'
  | 'past_paper';

export type TutorExplanationMode =
  | 'simple'
  | 'detailed'
  | 'step_by_step'
  | 'real_world'
  | 'exam_prep'
  | 'advanced_academic';

export type EducationalImageCategory =
  | 'scientific_diagram'
  | 'biological_illustration'
  | 'anatomical_diagram'
  | 'historical_photograph'
  | 'geographical_map'
  | 'mathematical_graph'
  | 'physics_diagram'
  | 'chemistry_structure'
  | 'engineering_diagram'
  | 'real_world_photograph'
  | 'educational_illustration'
  | 'labelled_model';

export interface StructuredImageMetadata {
  url: string;
  thumbnail?: string;
  title: string;
  description: string;
  source: string;
  sourceUrl?: string;
  attribution: string;
  license?: string;
  imageType: EducationalImageCategory | string;
  labels: string[];
  whatToObserve: string;
  academicSuitability: string;
  relevanceScore: number;
  verified: boolean;
}

export interface AcademicProfile {
  stage: AcademicStage;
  subLevel: AcademicSubLevelId;
  subLevelLabel: string;
  country: string;
  curriculum: string;
  examSystem: string;
  preferredSubjects?: string[];
  isConfigured: boolean;
  updatedAt?: string;
}

export interface AcademicCalibrationProfile {
  stage: AcademicStage;
  subLevel: AcademicSubLevelId;
  subLevelLabel: string;
  country: string;
  curriculum: string;
  examSystem: string;
  relativeDifficulty: DifficultyTier;
  subject: string;
  typicalAgeRange: string;
  vocabularyTier: string;
  sentenceComplexity: string;
  explanationDepth: string;
  mathematicalRigor: string;
  scientificTerminology: string;
  questionComplexity: string;
  analogyStyle: string;
  expectedPriorKnowledge: string;
  assessmentStandard: string;
  teachingPace: string;
}

export interface QuestionSubPart {
  label: string; // e.g. "(a)", "(b)(i)"
  prompt: string;
  marks: number;
  correct_answer?: string;
  explanation?: string;
  expectedAnswer?: string;
}

export interface QuestionVerificationReport {
  verified: boolean;
  mathVerified?: boolean;
  qaScore: number; // 0-100
  checksPassed: string[];
  warnings: string[];
}

export interface LearningTopicState {
  topic: string;
  subject: string;
  attempts: number;
  correct: number;
  ewmaAccuracy: number; // 0-100
  recentResults: boolean[]; // last 8 outcomes
  recentSlipCount: number;
  persistentGapCount: number;
  masteryStatus: 'new' | 'learning' | 'slip_recovered' | 'needs_remediation' | 'solid' | 'mastered';
  detectedPrerequisites: string[];
  lastPracticedAt: string;
}

export interface PersonalMistakeRecord {
  id: string;
  topic: string;
  subject: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  classification: 'temporary_slip' | 'conceptual_gap';
  timestamp: string;
}

export interface PersonalLearningProfile {
  academicProfile: AcademicProfile | null;
  subjects: string[];
  studiedTopics: string[];
  topicStates: Record<string, LearningTopicState>;
  learningObjectives: string[];
  areasOfDifficulty: string[];
  previousMistakes: PersonalMistakeRecord[];
  overallAccuracy: number;
  totalQuizzesLogged: number;
  updatedAt: string;
}
