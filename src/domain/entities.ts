// ============================================================================
// QUIZ-ME! — CENTRAL DOMAIN DATA FOUNDATION (ENTITIES)
// Canonical, persistence-agnostic domain models spanning all 8 platform systems:
// Identity, Academic Intelligence, AI Services, Assessment, Learning Intelligence,
// Progression, Resource Management, and Analytics.
// ============================================================================

export type DomainSubject =
  | 'Mathematics'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'English Language'
  | 'Literature'
  | 'Economics'
  | 'Government'
  | 'General Academic';

export type DomainDifficulty = 'Beginner' | 'Intermediate' | 'Advanced' | 'Mastery';

export type SystemSubsystemId =
  | 'user_identity'
  | 'academic_intelligence'
  | 'ai_services'
  | 'assessment'
  | 'learning_intelligence'
  | 'progression'
  | 'resource_management'
  | 'analytics';

// --- A. User & Identity System ---
export interface DomainUser {
  id: string;
  email: string | null;
  displayName: string;
  photoUrl: string | null;
  xp: number;
  level: number;
  streakDays: number;
  role: 'student' | 'teacher' | 'scholar';
  createdAt: string;
  updatedAt: string;
}

export interface DomainStudentProfile {
  userId: string;
  academicLevelId: string;
  curriculumId: string;
  countryCode?: string;
  preferredSubjects: string[];
  learningGoal?: string;
  soundEnabled: boolean;
  accessibilityReducedMotion: boolean;
  updatedAt: string;
}

// --- B. Academic Intelligence System ---
export interface DomainAcademicLevel {
  id: string;
  stage: 'early_education' | 'primary' | 'secondary' | 'high_school' | 'university' | 'postgraduate' | 'professional';
  label: string;
  complexityRank: number;
}

export interface DomainCurriculum {
  id: string;
  name: string;
  region: string;
  examBoard?: string;
  supportedLevels: string[];
}

export interface DomainSubjectEntity {
  id: string;
  name: string;
  category: 'stem' | 'humanities' | 'languages' | 'commerce' | 'general';
  prerequisites: string[];
}

export interface DomainTopicEntity {
  id: string;
  subjectId: string;
  name: string;
  subtopics: string[];
  difficultyBand: DomainDifficulty;
  prerequisiteTopicIds: string[];
}

export interface DomainLearningObjective {
  id: string;
  topicId: string;
  statement: string;
  bloomTaxonomyLevel: 'remember' | 'understand' | 'apply' | 'analyze' | 'evaluate' | 'create';
}

// --- C & D. Assessment & Question Foundation ---
export interface DomainQuestionOption {
  id: string;
  label: string;
  isCorrect: boolean;
  misconceptionNote?: string;
}

export interface DomainQuestion {
  id: string | number;
  type: 'multiple_choice' | 'true_false' | 'fill_blank' | 'open_ended';
  prompt: string;
  options?: string[];
  structuredOptions?: DomainQuestionOption[];
  correctAnswer: string;
  explanation: string;
  subject: string;
  topic: string;
  difficulty: DomainDifficulty;
  weightMarks?: number;
  examinerTrap?: string;
  prerequisiteAxiom?: string;
}

export interface DomainAssessment {
  id: string;
  title: string;
  summary: string;
  creatorId: string;
  subject: string;
  difficulty: DomainDifficulty;
  academicLevelId?: string;
  curriculumId?: string;
  questionCount: number;
  isPublic: boolean;
  aiVerified: boolean;
  aiVerificationScore?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DomainStudentAnswer {
  attemptId: string;
  questionId: string | number;
  submittedAnswer: string;
  isCorrect: boolean;
  confidenceScore?: number;
  timeSpentSeconds?: number;
  errorClassification?: 'temporary_slip' | 'conceptual_gap' | null;
}

export interface DomainExplanation {
  questionId: string | number;
  summary: string;
  stepByStep?: string[];
  mode: 'simple' | 'detailed' | 'step_by_step' | 'real_world' | 'exam_prep' | 'advanced_academic';
  verified: boolean;
}

export interface DomainAssessmentAttempt {
  id: string;
  userId: string;
  assessmentId: string;
  assessmentTitle: string;
  subject: string;
  topic: string;
  score: number;
  maxScore: number;
  accuracyPercentage: number;
  timeSpentSeconds: number;
  xpEarned: number;
  mistakesCount: number;
  completedAt: string;
}

// --- E. Learning Intelligence & Sessions ---
export interface DomainLearningSession {
  id: string;
  userId: string;
  activityType: 'quiz' | 'study_notes' | 'flashcards' | 'mistake_review' | 'oral_exam' | 'written_exam' | 'stem_lab';
  subject: string;
  topic: string;
  durationSeconds: number;
  startedAt: string;
  completedAt?: string;
  interrupted: boolean;
}

export interface DomainMasterySignal {
  subject: string;
  topic: string;
  totalAttempts: number;
  correctAttempts: number;
  averageAccuracy: number;
  lastAttemptedAt: string;
  estimatedMastery: number; // 0 - 100
  confidenceTier: 'low' | 'moderate' | 'high';
  isPrerequisiteWeak: boolean;
}

export interface DomainTopicMasteryRecord {
  id: string;
  userId: string;
  subject: string;
  topic: string;
  stage: 'not_started' | 'learning' | 'developing' | 'proficient' | 'mastered';
  masteryPercent: number;
  confidenceScore: number;
  questionsAttempted: number;
  correctAnswers: number;
  revisionIntervalDays: number;
  nextRevisionDueAt: string;
  updatedAt: string;
}

export interface DomainLearningGoal {
  id: string;
  userId: string;
  title: string;
  subject: string;
  targetDate?: string;
  readinessPercent: number;
  completed: boolean;
  createdAt: string;
}

export interface DomainMistakeRecord {
  id: string;
  userId?: string;
  questionPrompt: string;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
  diagnosedMisconception: string;
  subject: string;
  topic: string;
  status: 'needs_review' | 'practicing' | 'mastered';
  retriesCount: number;
  savedAt: string;
}

export interface DomainStudyRecommendation {
  id: string;
  actionType: 'review_mistakes' | 'study_notes' | 'practice_quiz' | 'advance_difficulty';
  title: string;
  reason: string;
  subject: string;
  topic: string;
  priority: 'high' | 'medium' | 'low';
  estimatedMinutes: number;
}

// --- F. Progression System ---
export interface DomainXPTransaction {
  id: string;
  userId: string;
  sourceType: 'quiz_completed' | 'mission_claimed' | 'challenge_claimed' | 'flashcard' | 'streak_recovery';
  sourceId: string;
  xpDelta: number;
  gemsDelta: number;
  verifiedEffort: boolean;
  createdAt: string;
}

export interface DomainAchievement {
  id: string;
  title: string;
  description: string;
  unlockedAt?: string;
  xpBonus: number;
}

export interface DomainMission {
  id: string;
  userId: string;
  missionType: 'quiz' | 'weak_subject_practice' | 'mistake_review' | 'spaced_revision' | 'vocabulary_notes';
  subject: string;
  topic: string;
  targetCount: number;
  currentCount: number;
  xpReward: number;
  gemsReward: number;
  status: 'active' | 'completed' | 'claimed';
  localDateKey: string;
}

export interface DomainNotification {
  id: string;
  userId: string;
  category: 'missions' | 'weeklyReport' | 'milestones' | 'spacedRevision' | 'goals';
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

// --- G. Resource Management System ---
export interface DomainStudyNote {
  id: string;
  userId: string;
  title: string;
  subject: string;
  topic: string;
  examFormat?: string;
  contentMarkdown: string;
  keyTakeaways: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DomainEducationalResource {
  id: string;
  title: string;
  resourceType: 'study_note' | 'past_paper' | 'oer_textbook' | 'diagram' | 'worksheet_scan';
  subject: string;
  topic: string;
  url?: string;
  attribution?: string;
  verified: boolean;
  createdAt: string;
}

// --- H. AI Services & Analytics System ---
export interface DomainAIInteractionRecord {
  id: string;
  userId: string;
  capability:
    | 'tutoring'
    | 'question_generation'
    | 'question_verification'
    | 'answer_marking'
    | 'explanation'
    | 'note_generation'
    | 'learning_recommendation'
    | 'image_assisted_learning';
  modelUsed: string;
  latencyMs: number;
  cacheHit: boolean;
  success: boolean;
  promptTokens?: number;
  totalTokens?: number;
  errorCode?: string;
  createdAt: string;
}
