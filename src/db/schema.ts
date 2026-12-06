import { pgTable, text, serial, integer, boolean, timestamp, jsonb, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// 1. Users table
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(), // Firebase Auth UID
    email: text('email'),
    displayName: text('display_name'),
    photoURL: text('photo_url'),
    role: text('role').default('Student'),
    headline: text('headline'),
    school: text('school'),
    region: text('region'),
    bio: text('bio'),
    streak: integer('streak').default(1),
    hearts: integer('hearts').default(5),
    maxHearts: integer('max_hearts').default(5),
    xp: integer('xp').default(0),
    gems: integer('gems').default(20),
    coins: integer('coins').default(0),
    level: integer('level').default(1),
    levelSystemVersion: text('level_system_version').default('v3'),
    quizzesCompleted: integer('quizzes_completed').default(0),
    totalCorrect: integer('total_correct').default(0),
    totalQuestions: integer('total_questions').default(0),
    quizMasteryScore: integer('quiz_mastery_score').default(0),
    avatarType: text('avatar_type'),
    avatarIcon: text('avatar_icon'),
    avatarBg: text('avatar_bg'),
    mascotCharacter: text('mascot_character'),
    mascotTheme: text('mascot_theme'),
    equippedAccessory: text('equipped_accessory'),
    unlockedMascots: jsonb('unlocked_mascots').$type<string[]>(),
    unlockedAccessories: jsonb('unlocked_accessories').$type<string[]>(),
    learningGoal: text('learning_goal'),
    hasCustomizedProfile: boolean('has_customized_profile').default(false),
    hasCompletedStarterTutorial: boolean('has_completed_starter_tutorial').default(false),
    badges: jsonb('badges').$type<string[]>(),
    assessmentConfig: jsonb('assessment_config'),
    academicProfile: jsonb('academic_profile'),
    savedSettings: jsonb('saved_settings'),
    lastActiveDate: text('last_active_date'),
    longestStreak: integer('longest_streak').default(1),
    totalLearningSeconds: integer('total_learning_seconds').default(0),
    bestAnswerStreak: integer('best_answer_streak').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [index('idx_users_xp_desc').on(table.xp)]
);

// 2. Quizzes table
export const quizzes = pgTable(
  'quizzes',
  {
    id: text('id').primaryKey(),
    creatorUid: text('creator_uid').notNull(),
    creatorName: text('creator_name').notNull(),
    creatorRole: text('creator_role'),
    creatorAvatar: text('creator_avatar'),
    creatorLevel: integer('creator_level').default(1),
    creatorAssessmentsCount: integer('creator_assessments_count').default(1),
    isTopCreator: boolean('is_top_creator').default(false),
    quizTitle: text('quiz_title').notNull(),
    summary: text('summary'),
    difficulty: text('difficulty').default('Intermediate'),
    persona: text('persona').default('Student'),
    targetAudience: text('target_audience'),
    questions: jsonb('questions').notNull(),
    studyGuide: jsonb('study_guide'),
    isPublic: boolean('is_public').default(true),
    calculatorEnabled: boolean('calculator_enabled').default(false),
    dictionaryEnabled: boolean('dictionary_enabled').default(false),
    aiVerified: boolean('ai_verified').default(true),
    aiVerificationScore: integer('ai_verification_score').default(94),
    aiVerificationSummary: text('ai_verification_summary'),
    tags: jsonb('tags').$type<string[]>(),
    pedagogicalTopic: text('pedagogical_topic'),
    pedagogicalSubtopic: text('pedagogical_subtopic'),
    sourceText: text('source_text'),
    likesCount: integer('likes_count').default(0),
    commentsCount: integer('comments_count').default(0),
    savesCount: integer('saves_count').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_quizzes_creator_uid').on(table.creatorUid),
    index('idx_quizzes_public_created').on(table.isPublic, table.createdAt),
  ]
);

// 3. Quiz History table
export const quizHistory = pgTable(
  'quiz_history',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    quizId: text('quiz_id'),
    quizTitle: text('quiz_title').notNull(),
    subject: text('subject'),
    topic: text('topic'),
    mode: text('mode').default('normal'),
    status: text('status').default('completed'),
    score: integer('score').notNull(),
    total: integer('total').notNull(),
    percentage: integer('percentage').notNull(),
    xpEarned: integer('xp_earned').notNull(),
    gemsEarned: integer('gems_earned').notNull(),
    timeSpentSeconds: integer('time_spent_seconds').notNull(),
    avgResponseTimeMs: integer('avg_response_time_ms'),
    maxConsecutiveCorrect: integer('max_consecutive_correct').default(0),
    difficulty: text('difficulty'),
    persona: text('persona'),
    questions: jsonb('questions'),
    answers: jsonb('answers'),
    flaggedQuestionIds: jsonb('flagged_question_ids').$type<number[]>(),
    completedAt: timestamp('completed_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('idx_quiz_history_user_created').on(table.userId, table.createdAt),
    index('idx_quiz_history_user_mode').on(table.userId, table.mode),
  ]
);

// 4. Quiz Likes table
export const quizLikes = pgTable(
  'quiz_likes',
  {
    id: serial('id').primaryKey(),
    quizId: text('quiz_id').notNull(),
    userId: text('user_id').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('uidx_quiz_likes_quiz_user').on(table.quizId, table.userId)]
);

// 5. Quiz Saves table
export const quizSaves = pgTable(
  'quiz_saves',
  {
    id: serial('id').primaryKey(),
    quizId: text('quiz_id').notNull(),
    userId: text('user_id').notNull(),
    quizTitle: text('quiz_title'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('uidx_quiz_saves_user_quiz').on(table.userId, table.quizId)]
);

// 6. Quiz Comments table
export const quizComments = pgTable(
  'quiz_comments',
  {
    id: text('id').primaryKey(),
    quizId: text('quiz_id').notNull(),
    authorId: text('author_id').notNull(),
    authorName: text('author_name').notNull(),
    authorPhotoURL: text('author_photo_url'),
    authorRole: text('author_role').default('Student'),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('idx_quiz_comments_quiz_created').on(table.quizId, table.createdAt)]
);

// 7. Favorites table
export const favorites = pgTable(
  'favorites',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id').notNull(),
    presetId: text('preset_id').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('uidx_favorites_user_preset').on(table.userId, table.presetId)]
);

// 8. Followed Creators table
export const followedCreators = pgTable(
  'followed_creators',
  {
    id: serial('id').primaryKey(),
    followerId: text('follower_id').notNull(),
    creatorId: text('creator_id').notNull(),
    creatorName: text('creator_name'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('uidx_followed_creators_pair').on(table.followerId, table.creatorId)]
);

// 9. Topic Mastery Records (Additive normalized learning intelligence store)
export const topicMasteryRecords = pgTable(
  'topic_mastery_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    subject: text('subject').notNull(),
    topic: text('topic').notNull(),
    stage: text('stage').default('learning').notNull(),
    masteryPercent: integer('mastery_percent').default(0).notNull(),
    confidenceScore: integer('confidence_score').default(0).notNull(),
    questionsAttempted: integer('questions_attempted').default(0).notNull(),
    correctAnswers: integer('correct_answers').default(0).notNull(),
    revisionIntervalDays: integer('revision_interval_days').default(1).notNull(),
    nextRevisionDueAt: timestamp('next_revision_due_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [index('idx_topic_mastery_user_subject').on(table.userId, table.subject)]
);

// 10. Study Notes table (Additive resource management entity)
export const studyNotes = pgTable(
  'study_notes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    title: text('title').notNull(),
    subject: text('subject').notNull(),
    topic: text('topic').notNull(),
    examFormat: text('exam_format'),
    contentMarkdown: text('content_markdown').notNull(),
    keyTakeaways: jsonb('key_takeaways').$type<string[]>(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [index('idx_study_notes_user_updated').on(table.userId, table.updatedAt)]
);

// 11. XP Transactions Ledger (Traceable anti-tamper progression audit trail)
export const xpTransactions = pgTable(
  'xp_transactions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    sourceType: text('source_type').notNull(),
    sourceId: text('source_id').notNull(),
    xpDelta: integer('xp_delta').default(0).notNull(),
    gemsDelta: integer('gems_delta').default(0).notNull(),
    verifiedEffort: boolean('verified_effort').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('idx_xp_transactions_user_created').on(table.userId, table.createdAt)]
);

// 12. Learning Sessions table
export const learningSessions = pgTable(
  'learning_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    activityType: text('activity_type').notNull(),
    subject: text('subject').notNull(),
    topic: text('topic').notNull(),
    durationSeconds: integer('duration_seconds').default(0).notNull(),
    interrupted: boolean('interrupted').default(false).notNull(),
    startedAt: timestamp('started_at').defaultNow(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('idx_learning_sessions_user_started').on(table.userId, table.startedAt)]
);

// 13. Centralized Question Bank Items (Original questions + AI/manual variations with parent-child ancestry)
export const questionBankItems = pgTable(
  'question_bank_items',
  {
    id: text('id').primaryKey(),
    fingerprintHash: text('fingerprint_hash').notNull(),
    parentQuestionId: text('parent_question_id'),
    rootQuestionId: text('root_question_id').notNull(),
    version: integer('version').default(1).notNull(),
    question: text('question').notNull(),
    questionType: text('question_type').default('multiple_choice').notNull(),
    options: jsonb('options').$type<string[] | null>(),
    correctAnswer: text('correct_answer').notNull(),
    incorrectOptions: jsonb('incorrect_options').$type<string[] | null>(),
    explanation: text('explanation').notNull(),
    optionExplanations: jsonb('option_explanations').$type<Record<string, string> | null>(),
    rubric: jsonb('rubric').$type<string[] | null>(),
    hint: text('hint'),
    successQuote: text('success_quote'),
    subject: text('subject').default('General').notNull(),
    topic: text('topic').default('Core Concepts').notNull(),
    subtopic: text('subtopic'),
    category: text('category').default('STEM').notNull(),
    collectionName: text('collection_name').default('Standard Curriculum').notNull(),
    difficulty: text('difficulty').default('Intermediate').notNull(),
    cognitiveLevel: text('cognitive_level').default('Understand').notNull(),
    variationType: text('variation_type').default('original').notNull(),
    learningObjectives: jsonb('learning_objectives').$type<string[]>().default([]).notNull(),
    conceptsTested: jsonb('concepts_tested').$type<string[]>().default([]).notNull(),
    sourceReference: text('source_reference').default('QuizMe Curated Repository').notNull(),
    curriculumReference: text('curriculum_reference'),
    status: text('status').default('pending_review').notNull(),
    validationStatus: text('validation_status').default('pending').notNull(),
    validationScore: integer('validation_score').default(0).notNull(),
    validationReport: jsonb('validation_report'),
    usageCount: integer('usage_count').default(0).notNull(),
    lastUsedAt: timestamp('last_used_at'),
    correctResponsesCount: integer('correct_responses_count').default(0).notNull(),
    totalResponsesCount: integer('total_responses_count').default(0).notNull(),
    createdBy: text('created_by').default('system').notNull(),
    isAiGenerated: boolean('is_ai_generated').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_qb_subject_topic_diff').on(table.subject, table.topic, table.difficulty),
    index('idx_qb_status').on(table.status),
    index('idx_qb_parent').on(table.parentQuestionId),
    index('idx_qb_root').on(table.rootQuestionId),
    index('idx_qb_fingerprint').on(table.fingerprintHash),
    index('idx_qb_usage').on(table.usageCount),
    index('idx_qb_last_used').on(table.lastUsedAt),
  ]
);

// 14. Question Bank Version History (Full audit & restore snapshots)
export const questionBankVersions = pgTable(
  'question_bank_versions',
  {
    id: text('id').primaryKey(),
    questionId: text('question_id').notNull(),
    versionNumber: integer('version_number').default(1).notNull(),
    changeType: text('change_type').notNull(),
    changedBy: text('changed_by').default('admin').notNull(),
    changeSummary: text('change_summary').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_qb_versions_question_created').on(table.questionId, table.createdAt)]
);

// 15. Learner Exposure & Spaced Repetition Rotation Tracker
export const questionExposureHistory = pgTable(
  'question_exposure_history',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    questionId: text('question_id').notNull(),
    quizId: text('quiz_id'),
    subject: text('subject').default('General').notNull(),
    topic: text('topic').default('Core Concepts').notNull(),
    seenCount: integer('seen_count').default(1).notNull(),
    correctCount: integer('correct_count').default(0).notNull(),
    incorrectCount: integer('incorrect_count').default(0).notNull(),
    consecutiveCorrect: integer('consecutive_correct').default(0).notNull(),
    lastResult: text('last_result').default('correct').notNull(),
    easeFactor: integer('ease_factor').default(250).notNull(),
    intervalDays: integer('interval_days').default(1).notNull(),
    nextReviewDueAt: timestamp('next_review_due_at').defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uidx_qb_exposure_user_question').on(table.userId, table.questionId),
    index('idx_qb_exposure_due').on(table.userId, table.nextReviewDueAt),
  ]
);

// 16. Background AI Question Generation & Validation Queue Jobs
export const questionBankJobs = pgTable(
  'question_bank_jobs',
  {
    id: text('id').primaryKey(),
    jobType: text('job_type').notNull(),
    status: text('status').default('queued').notNull(),
    subject: text('subject').default('General').notNull(),
    topic: text('topic').default('Core Concepts').notNull(),
    difficulty: text('difficulty').default('Intermediate').notNull(),
    requestedCount: integer('requested_count').default(5).notNull(),
    completedCount: integer('completed_count').default(0).notNull(),
    verifiedCount: integer('verified_count').default(0).notNull(),
    flaggedCount: integer('flagged_count').default(0).notNull(),
    errorMessage: text('error_message'),
    payload: jsonb('payload'),
    createdBy: text('created_by').default('admin').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_qb_jobs_status_created').on(table.status, table.createdAt)]
);

// 17. Global Question Bank Ecosystem Settings
export const questionBankSettings = pgTable('question_bank_settings', {
  id: text('id').primaryKey(),
  intelligentRotationEnabled: boolean('intelligent_rotation_enabled').default(true).notNull(),
  spacedRepetitionEnabled: boolean('spaced_repetition_enabled').default(true).notNull(),
  autoValidateNewQuestions: boolean('auto_validate_new_questions').default(true).notNull(),
  autoBackgroundGeneration: boolean('auto_background_generation').default(true).notNull(),
  requireAdminApprovalForAi: boolean('require_admin_approval_for_ai').default(true).notNull(),
  minValidationScoreToAutoApprove: integer('min_validation_score_to_auto_approve').default(88).notNull(),
  cooldownQuizzesBeforeRepeat: integer('cooldown_quizzes_before_repeat').default(2).notNull(),
  preferredGenerationModel: text('preferred_generation_model').default('gemini-2.5-flash').notNull(),
  updatedBy: text('updated_by').default('system').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 18. Per-Question Attempt Logs (Granular response-time, format & difficulty analytics)
export const questionAttemptLogs = pgTable(
  'question_attempt_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    historyId: text('history_id').notNull(),
    quizId: text('quiz_id'),
    mode: text('mode').default('normal').notNull(),
    subject: text('subject').default('General').notNull(),
    topic: text('topic').default('General').notNull(),
    questionType: text('question_type').default('multiple_choice').notNull(),
    difficulty: text('difficulty').default('Intermediate').notNull(),
    isCorrect: boolean('is_correct').notNull(),
    responseTimeMs: integer('response_time_ms'),
    answeredAt: timestamp('answered_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_q_attempt_logs_user_answered').on(table.userId, table.answeredAt),
    index('idx_q_attempt_logs_user_subject').on(table.userId, table.subject),
    index('idx_q_attempt_logs_user_format').on(table.userId, table.questionType),
    index('idx_q_attempt_logs_history').on(table.historyId),
  ]
);

// 19. User Personal Records (Persistent personal bests with achievement context & timestamps)
export const userPersonalRecords = pgTable(
  'user_personal_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    recordKey: text('record_key').notNull(),
    recordTitle: text('record_title').notNull(),
    numericValue: integer('numeric_value').notNull(),
    displayValue: text('display_value').notNull(),
    contextQuizTitle: text('context_quiz_title'),
    contextSubject: text('context_subject'),
    contextMode: text('context_mode'),
    contextDetail: text('context_detail'),
    achievedAt: timestamp('achieved_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_personal_records_user_key').on(table.userId, table.recordKey)]
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  quizzes: many(quizzes),
  history: many(quizHistory),
  likes: many(quizLikes),
  saves: many(quizSaves),
  comments: many(quizComments),
  favorites: many(favorites),
  topicMastery: many(topicMasteryRecords),
  studyNotes: many(studyNotes),
  xpTransactions: many(xpTransactions),
  learningSessions: many(learningSessions),
  questionAttemptLogs: many(questionAttemptLogs),
  personalRecords: many(userPersonalRecords),
}));

export const quizzesRelations = relations(quizzes, ({ many }) => ({
  likes: many(quizLikes),
  saves: many(quizSaves),
  comments: many(quizComments),
}));

export const questionBankRelations = relations(questionBankItems, ({ many }) => ({
  versions: many(questionBankVersions),
  exposures: many(questionExposureHistory),
}));


