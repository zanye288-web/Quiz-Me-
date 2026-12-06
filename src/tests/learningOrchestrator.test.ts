// ============================================================================
// QUIZ ME! 2.0 — UNIFIED LEARNING ORCHESTRATOR TEST SUITE
// Verifies the end-to-end learning data flow pipeline:
// STUDENT -> LEARNING ACTIVITY -> ASSESSMENT -> EVALUATION ->
// LEARNING PROFILE -> RECOMMENDATION -> NEXT ACTIVITY
// ============================================================================

import { domainEvents } from '../domain/events';
import {
  clearProcessedAttemptsForTests,
  completeAssessmentPipeline,
  completeMistakeReviewActivity,
  completeStudyNotesActivity,
  hasProcessedAttemptId,
} from '../services/learningOrchestrator';
import { loadRetentionState } from '../services/retentionEngine';
import { createFreshResetStats } from '../utils/levelingSystem';
import type { QuizResponse } from '../types/quiz';

function createSampleQuiz(subject = 'Physics', topic = 'Kinematics'): QuizResponse {
  return {
    app_name: 'Quiz Me!',
    persona: 'Student',
    quiz_title: `${topic} Checkpoint`,
    summary: `Core ${topic} problems`,
    difficulty: 'Intermediate',
    subject,
    tags: [subject],
    questions: [
      {
        id: 1,
        type: 'multiple_choice',
        question: 'Which quantity measures rate of change of velocity?',
        options: ['Speed', 'Acceleration', 'Displacement', 'Momentum'],
        correct_answer: 'Acceleration',
        explanation: 'Acceleration is dv/dt.',
        subject,
        topic,
        gamified_feedback: {
          success_quote: 'Spot on!',
          hint: 'Rate of change of velocity.',
        },
      },
      {
        id: 2,
        type: 'multiple_choice',
        question: 'What is the SI unit of acceleration?',
        options: ['m/s', 'm/s^2', 'N', 'J'],
        correct_answer: 'm/s^2',
        explanation: 'Meters per second squared.',
        subject,
        topic,
        gamified_feedback: {
          success_quote: 'Nice!',
          hint: 'Divide velocity unit by seconds.',
        },
      },
      {
        id: 3,
        type: 'multiple_choice',
        question: 'At constant velocity, what is net acceleration?',
        options: ['0 m/s^2', '9.8 m/s^2', '1 m/s^2', '-9.8 m/s^2'],
        correct_answer: '0 m/s^2',
        explanation: 'Constant velocity implies zero change in velocity.',
        subject,
        topic,
        gamified_feedback: {
          success_quote: 'Exact!',
          hint: 'Constant means no change.',
        },
      },
    ],
  };
}

export function runLearningOrchestratorTests(): {
  passed: number;
  failed: number;
  errors: string[];
} {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  ✓ ${testName}`);
    } else {
      failed++;
      errors.push(testName);
      console.error(`  ✗ ${testName}`);
    }
  }

  console.log('\n--- Running Unified Learning Orchestrator Tests ---');

  clearProcessedAttemptsForTests();
  domainEvents.clearForTests();

  const initialStats = createFreshResetStats();
  const initialRetention = loadRetentionState(null);
  const savedMistakes: Array<{ question: string; topic: string }> = [];

  // 1. High-accuracy assessment completion propagates across progression, mastery, recommendations & events
  const quiz = createSampleQuiz('Physics', 'Kinematics');
  const attempt1 = completeAssessmentPipeline({
    attemptId: 'attempt_flow_high_1',
    userId: 'student_01',
    persona: 'Student',
    quiz,
    answers: [
      { questionId: 1, isCorrect: true, userAnswer: 'Acceleration' },
      { questionId: 2, isCorrect: true, userAnswer: 'm/s^2' },
      { questionId: 3, isCorrect: true, userAnswer: '0 m/s^2' },
    ],
    score: 3,
    total: 3,
    xpEarned: 45,
    gemsEarned: 4,
    timeSpentSeconds: 95,
    currentStats: initialStats,
    currentRetentionState: initialRetention,
    academicProfile: null,
    currentMascotCoins: 0,
    onSaveMistake: (m) => savedMistakes.push({ question: m.question, topic: m.topic }),
    onAwardMascotCoins: (delta) => delta,
  });

  assert(!attempt1.duplicate, 'First quiz submission runs pipeline without duplicate block');
  assert(hasProcessedAttemptId('attempt_flow_high_1'), 'Processed attempt ID is tracked for idempotency');
  assert(attempt1.effectiveXpEarned > 0, 'Verified effort high-score quiz grants positive XP');
  assert(attempt1.updatedStats.xp === initialStats.xp + attempt1.effectiveXpEarned, 'User stats XP advances cleanly');
  assert(attempt1.updatedStats.quizzesCompleted === 1, 'Quizzes completed counter increments');
  assert(savedMistakes.length === 0, 'Perfect quiz triggers zero mistake notebook entries');
  assert(
    attempt1.recommendations.some((r) => r.actionType === 'advance_difficulty'),
    'High score triggers step-up advance_difficulty next activity recommendation'
  );

  const trace = domainEvents.getTraceHistory().map((t) => t.event);
  assert(trace.includes('assessment.completed'), 'Emits assessment.completed domain event');
  assert(trace.includes('profile.mastery_updated'), 'Emits profile.mastery_updated domain event');
  assert(trace.includes('progression.reward_granted'), 'Emits progression.reward_granted domain event');
  assert(trace.includes('recommendation.refreshed'), 'Emits recommendation.refreshed domain event');

  // 2. Duplicate submission prevention (same attemptId)
  const dupAttempt = completeAssessmentPipeline({
    attemptId: 'attempt_flow_high_1',
    userId: 'student_01',
    persona: 'Student',
    quiz,
    answers: [
      { questionId: 1, isCorrect: true, userAnswer: 'Acceleration' },
      { questionId: 2, isCorrect: true, userAnswer: 'm/s^2' },
      { questionId: 3, isCorrect: true, userAnswer: '0 m/s^2' },
    ],
    score: 3,
    total: 3,
    xpEarned: 45,
    gemsEarned: 4,
    timeSpentSeconds: 95,
    currentStats: attempt1.updatedStats,
    currentRetentionState: attempt1.nextRetentionState,
    academicProfile: null,
  });

  assert(dupAttempt.duplicate === true, 'Re-submitting same attemptId is safely blocked as duplicate');
  assert(dupAttempt.effectiveXpEarned === 0, 'Duplicate submission grants zero additional XP');

  // 3. Low-score assessment captures mistakes & recommends remediation + study notes
  const lowQuiz = createSampleQuiz('Biology', 'Cellular Respiration');
  const attemptLow = completeAssessmentPipeline({
    attemptId: 'attempt_flow_low_2',
    userId: 'student_01',
    persona: 'Student',
    quiz: lowQuiz,
    answers: [
      { questionId: 1, isCorrect: true, userAnswer: 'Acceleration' },
      { questionId: 2, isCorrect: false, userAnswer: 'Wrong A' },
      { questionId: 3, isCorrect: false, userAnswer: 'Wrong B' },
    ],
    score: 1,
    total: 3,
    xpEarned: 15,
    gemsEarned: 1,
    timeSpentSeconds: 70,
    currentStats: attempt1.updatedStats,
    currentRetentionState: attempt1.nextRetentionState,
    academicProfile: null,
    onSaveMistake: (m) => savedMistakes.push({ question: m.question, topic: m.topic }),
  });

  assert(savedMistakes.length === 2, 'Incorrect answers are forwarded to Mistake Notebook callback');
  assert(
    attemptLow.recommendations.some((r) => r.actionType === 'review_mistakes') &&
      attemptLow.recommendations.some((r) => r.actionType === 'study_notes'),
    'Low accuracy score recommends mistake review and study notes'
  );

  // 4. Secondary learning activities (mistake review & study notes) progress unified retention state & events
  const afterMistakeReview = completeMistakeReviewActivity({
    userId: 'student_01',
    currentRetentionState: attemptLow.nextRetentionState,
    academicProfile: null,
    subject: 'Biology',
    topic: 'Cellular Respiration',
  });
  const afterNotes = completeStudyNotesActivity({
    userId: 'student_01',
    currentRetentionState: afterMistakeReview,
    academicProfile: null,
    subject: 'Biology',
    topic: 'Cellular Respiration',
  });
  const postEvents = domainEvents.getTraceHistory().map((t) => t.event);
  assert(postEvents.includes('mistake.reviewed'), 'Mistake review activity emits mistake.reviewed event');
  assert(postEvents.includes('notes.studied'), 'Study notes activity emits notes.studied event');
  assert(
    Boolean(afterNotes.missionsDateKey) && afterNotes.telemetryEvents.length > 0,
    'Retention state remains synchronized after notes & mistake review'
  );

  clearProcessedAttemptsForTests();
  domainEvents.clearForTests();

  console.log(`\nLearning Orchestrator Results: ${passed} passed, ${failed} failed.\n`);
  return { passed, failed, errors };
}
