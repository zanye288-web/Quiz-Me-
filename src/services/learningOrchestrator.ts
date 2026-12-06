// ============================================================================
// QUIZ ME! 2.0 — UNIFIED LEARNING ORCHESTRATOR
// Enforces the single source-of-truth learning pipeline:
// STUDENT -> LEARNING ACTIVITY -> ASSESSMENT -> EVALUATION ->
// LEARNING PROFILE -> RECOMMENDATION -> NEXT ACTIVITY
// ============================================================================

import { BADGE_CATALOG, BadgeDefinition } from '../types/badges';
import type { AcademicProfile, DifficultyTier } from '../types/academicProfile';
import type { PersonaType, QuizResponse, UserStats } from '../types/quiz';
import type { StudentRetentionState } from '../types/retention';
import type { DomainStudyRecommendation } from '../domain/entities';
import { domainEvents } from '../domain/events';
import { calculateLevelFromXp } from '../utils/levelingSystem';
import { recordQuizOutcomesToPersonalProfile } from '../utils/personalLearningIntelligence';
import { verifyAndCalculateQuizRewards } from '../utils/xpIntegrity';
import { recordProgressionEvent } from './ascensionEngine';
import {
  ensureTodayMissions,
  ensureWeeklyChallenges,
  evaluateSmartNotifications,
  getLocalDateKey,
  logRetentionEvent,
  progressDailyMissions,
  progressWeeklyChallenges,
  pushMilestoneOrGoalNotification,
  recordFlexibleStreakActivity,
  TopicOutcomeInput,
  updateTopicMasteryFromSession,
} from './retentionEngine';

export interface QuizAnswerSubmission {
  questionId: number;
  isCorrect: boolean;
  userAnswer: string;
}

export interface QuizCompletionPipelineInput {
  attemptId?: string;
  userId: string;
  persona: PersonaType;
  quiz: QuizResponse;
  answers: QuizAnswerSubmission[];
  score: number;
  total: number;
  xpEarned: number;
  gemsEarned: number;
  timeSpentSeconds: number;
  flaggedIds?: number[];
  currentStats: UserStats;
  currentRetentionState: StudentRetentionState;
  academicProfile: AcademicProfile | null;
  currentMascotCoins?: number;
  onSaveMistake?: (mistake: {
    quizTitle: string;
    subject: string;
    topic: string;
    question: string;
    userAnswer: string;
    correctAnswer: string;
    explanation: string;
    misconceptionReason: string;
    options?: string[];
  }) => void;
  onAwardMascotCoins?: (coinsDelta: number) => number;
}

export interface AssessmentHistorySnapshot {
  id: string;
  quizTitle: string;
  date: string;
  score: number;
  total: number;
  percentage: number;
  timeSpentSeconds: number;
  xpEarned: number;
  difficulty: QuizResponse['difficulty'];
  persona: PersonaType;
  quizData: QuizResponse;
  flaggedCount: number;
  answers: QuizAnswerSubmission[];
}

export interface QuizCompletionPipelineResult {
  duplicate: boolean;
  attemptId: string;
  percentage: number;
  historyRecord?: AssessmentHistorySnapshot;
  updatedStats: UserStats;
  effectiveXpEarned: number;
  effectiveGemsEarned: number;
  summaryTags: string[];
  integrityNotice?: string;
  newlyUnlockedBadge: BadgeDefinition | null;
  leveledUp: boolean;
  nextRetentionState: StudentRetentionState;
  updatedAscensionProfile?: ReturnType<typeof recordProgressionEvent>['updatedProfile'];
  recommendations: DomainStudyRecommendation[];
}

const processedAttemptIds = new Set<string>();
const MAX_TRACKED_ATTEMPTS = 250;

export function hasProcessedAttemptId(attemptId: string): boolean {
  return processedAttemptIds.has(attemptId);
}

export function clearProcessedAttemptsForTests(): void {
  processedAttemptIds.clear();
}

function trackAttemptId(attemptId: string): void {
  if (processedAttemptIds.size >= MAX_TRACKED_ATTEMPTS) {
    const oldest = processedAttemptIds.values().next().value;
    if (oldest) processedAttemptIds.delete(oldest);
  }
  processedAttemptIds.add(attemptId);
}

export function computeQuizMascotCoins(
  score: number,
  total: number,
  difficulty?: string,
  streak?: number
): number {
  if (total <= 0) return 0;
  const pct = Math.round((score / total) * 100);
  if (pct < 80) return 0;

  let coins = pct === 100 && total >= 3 ? 8 : pct >= 90 ? 4 : 2;
  if (difficulty === 'Master' || difficulty === 'Hard') coins += 3;
  if ((streak || 0) >= 5) coins += 2;
  return coins;
}

export function generateNextActivityRecommendations(params: {
  userId: string;
  subject: string;
  topic: string;
  accuracyPercent: number;
  retentionState: StudentRetentionState;
}): DomainStudyRecommendation[] {
  const { subject, topic, accuracyPercent, retentionState } = params;
  const recs: DomainStudyRecommendation[] = [];
  const masteryValues = Object.values(retentionState.topicMastery || {});

  const weakestTopic = masteryValues
    .filter((m) => m.questionsAttempted > 0)
    .sort((a, b) => a.masteryPercent - b.masteryPercent)[0];

  if (accuracyPercent < 70) {
    recs.push({
      id: `rec_mistakes_${Date.now()}`,
      actionType: 'review_mistakes',
      title: `Review missed concepts in ${topic}`,
      reason: `Recent score (${accuracyPercent}%) shows targeted knowledge gaps worth reinforcing before advancing.`,
      subject,
      topic,
      priority: 'high',
      estimatedMinutes: 8,
    });
    recs.push({
      id: `rec_notes_${Date.now()}`,
      actionType: 'study_notes',
      title: `Generate structured study notes on ${topic}`,
      reason: 'Consolidate foundational definitions and worked examples before your next quiz attempt.',
      subject,
      topic,
      priority: 'high',
      estimatedMinutes: 10,
    });
  } else if (accuracyPercent < 85 && weakestTopic) {
    recs.push({
      id: `rec_targeted_${Date.now()}`,
      actionType: 'practice_quiz',
      title: `Targeted drill: ${weakestTopic.topic}`,
      reason: `Mastery on ${weakestTopic.topic} is at ${weakestTopic.masteryPercent}% — a short drill boosts retention.`,
      subject: weakestTopic.subject,
      topic: weakestTopic.topic,
      priority: 'medium',
      estimatedMinutes: 8,
    });
  } else {
    recs.push({
      id: `rec_advance_${Date.now()}`,
      actionType: 'advance_difficulty',
      title: `Step up difficulty in ${subject}`,
      reason: `Strong ${accuracyPercent}% mastery achieved — ready for harder application and past-paper questions.`,
      subject,
      topic,
      priority: 'medium',
      estimatedMinutes: 12,
    });
  }

  return recs;
}

export function completeAssessmentPipeline(
  input: QuizCompletionPipelineInput
): QuizCompletionPipelineResult {
  const attemptId =
    input.attemptId ||
    `attempt_${input.quiz.quiz_title.slice(0, 24)}_${input.score}_${input.total}_${input.timeSpentSeconds}`;

  // Idempotency guard against duplicate submissions
  if (processedAttemptIds.has(attemptId)) {
    return {
      duplicate: true,
      attemptId,
      percentage: input.total > 0 ? Math.round((input.score / input.total) * 100) : 0,
      updatedStats: input.currentStats,
      effectiveXpEarned: 0,
      effectiveGemsEarned: 0,
      summaryTags: [],
      newlyUnlockedBadge: null,
      leveledUp: false,
      nextRetentionState: input.currentRetentionState,
      recommendations: [],
    };
  }
  trackAttemptId(attemptId);

  const percent = input.total > 0 ? Math.round((input.score / input.total) * 100) : 0;
  const primarySubject = input.quiz.subject || input.quiz.tags?.[0] || 'General Studies';
  const primaryTopic = input.quiz.questions?.[0]?.topic || input.quiz.quiz_title;

  // 1. Update Personal Learning Profile
  try {
    const outcomes = input.answers.map((ans) => {
      const q = input.quiz.questions?.find((item) => item.id === ans.questionId);
      return {
        topic: q?.topic || input.quiz.quiz_title,
        subject: q?.subject || primarySubject,
        question: q?.question || `Question ${ans.questionId}`,
        userAnswer: ans.userAnswer || '',
        correctAnswer: q?.correct_answer || '',
        isCorrect: ans.isCorrect,
      };
    });
    recordQuizOutcomesToPersonalProfile(outcomes);
  } catch (e) {
    console.warn('[LearningOrchestrator] Notice updating personal learning profile:', e);
  }

  // 2. Capture mistakes for remediation
  if (input.onSaveMistake) {
    try {
      input.answers.forEach((ans) => {
        if (!ans.isCorrect && ans.userAnswer && ans.userAnswer !== '(Time Expired)') {
          const matchedQ = input.quiz.questions?.find((q) => q.id === ans.questionId);
          if (matchedQ) {
            input.onSaveMistake?.({
              quizTitle: input.quiz.quiz_title,
              subject: matchedQ.subject || primarySubject,
              topic: matchedQ.topic || input.quiz.quiz_title,
              question: matchedQ.question,
              userAnswer: ans.userAnswer,
              correctAnswer: matchedQ.correct_answer,
              explanation: matchedQ.explanation || 'Verified conceptual answer rationale.',
              misconceptionReason: `Selected "${ans.userAnswer}" instead of "${matchedQ.correct_answer}".`,
              options: matchedQ.options,
            });
          }
        }
      });
    } catch (e) {
      console.warn('[LearningOrchestrator] Notice capturing mistakes:', e);
    }
  }

  // 3. Evaluate verified rewards & integrity
  const preUnlockedIds = new Set(
    BADGE_CATALOG.filter((b) => b.checkUnlocked(input.currentStats)).map((b) => b.id)
  );
  const answeredCount = input.answers.filter(
    (a) => a.userAnswer && a.userAnswer.trim().length > 0 && a.userAnswer !== '(Time Expired)'
  ).length;

  const retentionRewards = verifyAndCalculateQuizRewards({
    quiz: input.quiz,
    score: input.score,
    total: input.total,
    answeredCount,
    timeSpentSeconds: input.timeSpentSeconds,
    difficulty: input.quiz.difficulty,
    streak: input.currentStats.streak,
    level: input.currentStats.level,
    speedBonusXp: Math.max(0, input.xpEarned - input.score * 15),
  });

  const effectiveXpEarned = retentionRewards.totalXpEarned;
  const effectiveGemsEarned = retentionRewards.gemsEarned;
  const coinsEarned = retentionRewards.isVerifiedEffort
    ? computeQuizMascotCoins(input.score, input.total, input.quiz.difficulty, input.currentStats.streak)
    : 0;
  const updatedCoins =
    coinsEarned > 0 && input.onAwardMascotCoins
      ? input.onAwardMascotCoins(coinsEarned)
      : (input.currentMascotCoins ?? input.currentStats.coins ?? 0) + coinsEarned;

  const newTotalXp = input.currentStats.xp + effectiveXpEarned;
  const newLevel = calculateLevelFromXp(newTotalXp);

  let updatedStats: UserStats = {
    ...input.currentStats,
    totalCorrect: input.currentStats.totalCorrect + retentionRewards.newlyCreditedCorrect,
    totalQuestions:
      input.currentStats.totalQuestions + (retentionRewards.isVerifiedEffort ? input.total : 0),
    quizzesCompleted:
      input.currentStats.quizzesCompleted +
      (retentionRewards.isVerifiedEffort && input.score > 0 ? 1 : 0),
    xp: newTotalXp,
    gems: input.currentStats.gems + effectiveGemsEarned,
    coins: updatedCoins,
    level: newLevel,
  };

  const newlyUnlockedBadge =
    BADGE_CATALOG.find((b) => !preUnlockedIds.has(b.id) && b.checkUnlocked(updatedStats)) || null;
  const leveledUp = newLevel > input.currentStats.level;

  // 4. Ascension Progression
  let updatedAscensionProfile: ReturnType<typeof recordProgressionEvent>['updatedProfile'] | undefined;
  try {
    const progressionResult = recordProgressionEvent({
      type: 'quiz_completed',
      quizTitle: input.quiz.quiz_title,
      subject: primarySubject,
      topic: primaryTopic,
      score: input.score,
      total: input.total,
      accuracy: percent,
      timeSpentSeconds: input.timeSpentSeconds,
      difficulty: input.quiz.difficulty || 'Intermediate',
      answeredCount,
    });
    updatedAscensionProfile = progressionResult.updatedProfile;
  } catch (e) {
    console.warn('[LearningOrchestrator] Notice updating Ascension engine:', e);
  }

  // 5. Retention Mastery, Streaks, Missions, Challenges & Notifications
  let nextRetentionState = input.currentRetentionState;
  let improvedTopics: string[] = [];
  let newlyMasteredTopics: string[] = [];
  try {
    const topicOutcomes: TopicOutcomeInput[] = input.answers.map((ans) => {
      const matchedQ = input.quiz.questions?.find((item) => item.id === ans.questionId);
      return {
        subject: matchedQ?.subject || primarySubject,
        topic: matchedQ?.topic || input.quiz.quiz_title,
        difficulty: (input.quiz.difficulty as DifficultyTier) || 'Intermediate',
        isCorrect: ans.isCorrect,
      };
    });

    const masteryRes = updateTopicMasteryFromSession(
      ensureWeeklyChallenges(
        ensureTodayMissions(input.currentRetentionState, input.academicProfile),
        input.academicProfile
      ),
      topicOutcomes
    );
    improvedTopics = masteryRes.improvedTopics;
    newlyMasteredTopics = masteryRes.newlyMasteredTopics;

    const streakRes = recordFlexibleStreakActivity(masteryRes.updatedState);
    const missionsRes = progressDailyMissions(streakRes.updatedState, {
      actionType: 'quiz',
      subject: primarySubject,
      topic: primaryTopic,
      accuracyPercent: percent,
      questionsCount: input.total,
      verifiedEffort: retentionRewards.isVerifiedEffort,
    });
    const challengeRes = progressWeeklyChallenges(missionsRes.updatedState, {
      actionType: 'quiz',
      subject: primarySubject,
      accuracyPercent: percent,
      verifiedEffort: retentionRewards.isVerifiedEffort,
    });

    const todayKey = getLocalDateKey();
    nextRetentionState = challengeRes.updatedState;
    if (effectiveXpEarned > 0) {
      nextRetentionState = {
        ...nextRetentionState,
        weeklyXpByDate: {
          ...nextRetentionState.weeklyXpByDate,
          [todayKey]: (nextRetentionState.weeklyXpByDate[todayKey] || 0) + effectiveXpEarned,
        },
      };
    }

    nextRetentionState = logRetentionEvent(nextRetentionState, {
      type: 'quiz_completed',
      feature: 'quiz_runner',
      studySeconds: input.timeSpentSeconds,
      accuracyPercent: percent,
    });

    for (const imp of improvedTopics) {
      nextRetentionState = logRetentionEvent(nextRetentionState, {
        type: 'mastery_improved',
        feature: 'topic_mastery',
        masteryDelta: 1,
      });
      if (newlyMasteredTopics.includes(imp)) {
        nextRetentionState = pushMilestoneOrGoalNotification(nextRetentionState, {
          dedupKey: `mastered::${imp}`,
          category: 'milestone',
          title: 'Stage 5 Topic Mastered!',
          message: `You achieved Mastered status on ${imp}.`,
        });
      }
    }

    if (streakRes.newMilestone) {
      nextRetentionState = pushMilestoneOrGoalNotification(nextRetentionState, {
        dedupKey: `streak_milestone::${streakRes.newMilestone}`,
        category: 'milestone',
        title: `${streakRes.newMilestone}-Day Consistency Milestone`,
        message: `You reached a ${streakRes.newMilestone}-day active study milestone.`,
      });
    }

    nextRetentionState = evaluateSmartNotifications(nextRetentionState);
    if (nextRetentionState.streak.currentStreak > updatedStats.streak) {
      updatedStats = { ...updatedStats, streak: nextRetentionState.streak.currentStreak };
    }
  } catch (e) {
    console.warn('[LearningOrchestrator] Notice updating retention state:', e);
  }

  // 6. Generate Next-Activity Recommendations
  const recommendations = generateNextActivityRecommendations({
    userId: input.userId,
    subject: primarySubject,
    topic: primaryTopic,
    accuracyPercent: percent,
    retentionState: nextRetentionState,
  });

  // 7. Build History Snapshot & Emit Domain Events
  const historyRecord: AssessmentHistorySnapshot = {
    id: `record_${Date.now()}`,
    quizTitle: input.quiz.quiz_title,
    date: new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    score: input.score,
    total: input.total,
    percentage: percent,
    timeSpentSeconds: input.timeSpentSeconds,
    xpEarned: effectiveXpEarned,
    difficulty: input.quiz.difficulty,
    persona: input.persona,
    quizData: input.quiz,
    flaggedCount: input.flaggedIds ? input.flaggedIds.length : 0,
    answers: input.answers,
  };

  const nowIso = new Date().toISOString();
  domainEvents.emit('assessment.completed', {
    attemptId,
    userId: input.userId,
    quizTitle: input.quiz.quiz_title,
    subject: primarySubject,
    topic: primaryTopic,
    score: input.score,
    total: input.total,
    accuracyPercent: percent,
    xpEarned: effectiveXpEarned,
    gemsEarned: effectiveGemsEarned,
    verifiedEffort: retentionRewards.isVerifiedEffort,
    improvedTopics,
    newlyMasteredTopics,
    timestamp: nowIso,
  });

  const updatedMastery = Object.values(nextRetentionState.topicMastery || {}).find(
    (m) => m.topic === primaryTopic
  );
  if (updatedMastery) {
    domainEvents.emit('profile.mastery_updated', {
      userId: input.userId,
      subject: updatedMastery.subject,
      topic: updatedMastery.topic,
      masteryPercent: updatedMastery.masteryPercent,
      stage: updatedMastery.stage,
      timestamp: nowIso,
    });
  }

  if (effectiveXpEarned > 0 || effectiveGemsEarned > 0) {
    domainEvents.emit('progression.reward_granted', {
      userId: input.userId,
      sourceType: 'quiz_attempt',
      xpDelta: effectiveXpEarned,
      gemsDelta: effectiveGemsEarned,
      newLevel: updatedStats.level,
      timestamp: nowIso,
    });
  }

  domainEvents.emit('recommendation.refreshed', {
    userId: input.userId,
    topRecommendedTopic: recommendations[0]?.topic,
    topActionType: recommendations[0]?.actionType,
    timestamp: nowIso,
  });

  return {
    duplicate: false,
    attemptId,
    percentage: percent,
    historyRecord,
    updatedStats,
    effectiveXpEarned,
    effectiveGemsEarned,
    summaryTags: retentionRewards.summaryTags,
    integrityNotice: retentionRewards.integrityNotice,
    newlyUnlockedBadge,
    leveledUp,
    nextRetentionState,
    updatedAscensionProfile,
    recommendations,
  };
}

export function completeMistakeReviewActivity(params: {
  userId: string;
  currentRetentionState: StudentRetentionState;
  academicProfile: AcademicProfile | null;
  subject?: string;
  topic?: string;
  resolved?: boolean;
}): StudentRetentionState {
  const base = ensureWeeklyChallenges(
    ensureTodayMissions(params.currentRetentionState, params.academicProfile),
    params.academicProfile
  );
  const mRes = progressDailyMissions(base, {
    actionType: 'mistake_review',
    subject: params.subject,
    topic: params.topic,
    verifiedEffort: true,
  });
  const wcRes = progressWeeklyChallenges(mRes.updatedState, {
    actionType: 'mistake_review',
    subject: params.subject,
    verifiedEffort: true,
  });
  const logged = logRetentionEvent(wcRes.updatedState, {
    type: 'mistake_reviewed',
    feature: 'mistake_notebook',
  });
  domainEvents.emit('mistake.reviewed', {
    userId: params.userId,
    subject: params.subject || 'General',
    topic: params.topic || 'Concept Review',
    resolved: Boolean(params.resolved ?? true),
    timestamp: new Date().toISOString(),
  });
  return logged;
}

export function completeStudyNotesActivity(params: {
  userId: string;
  currentRetentionState: StudentRetentionState;
  academicProfile: AcademicProfile | null;
  subject?: string;
  topic?: string;
}): StudentRetentionState {
  const base = ensureWeeklyChallenges(
    ensureTodayMissions(params.currentRetentionState, params.academicProfile),
    params.academicProfile
  );
  const mRes = progressDailyMissions(base, {
    actionType: 'notes',
    subject: params.subject,
    topic: params.topic,
    verifiedEffort: true,
  });
  const wcRes = progressWeeklyChallenges(mRes.updatedState, {
    actionType: 'notes',
    subject: params.subject,
    verifiedEffort: true,
  });
  const logged = logRetentionEvent(wcRes.updatedState, {
    type: 'session_active',
    feature: 'intelligent_notes',
  });
  domainEvents.emit('notes.studied', {
    userId: params.userId,
    subject: params.subject || 'General',
    topic: params.topic || 'Study Notes',
    timestamp: new Date().toISOString(),
  });
  return logged;
}
