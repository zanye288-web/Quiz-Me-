import {
  createInitialRetentionState,
  updateTopicMasteryFromSession,
  recordFlexibleStreakActivity,
  completeStreakRecovery,
  ensureTodayMissions,
  swapMissionWithAlternative,
  progressDailyMissions,
  claimDailyMissionReward,
  ensureWeeklyChallenges,
  progressWeeklyChallenges,
  claimWeeklyChallengeReward,
  isInQuietHours,
  evaluateSmartNotifications,
  addLearningGoal,
  toggleLearningGoalCompleted,
  logRetentionEvent,
  computeRetentionAnalyticsSummary,
  getLocalDateKey,
  addDaysToLocalKey,
} from '../services/retentionEngine';
import { verifyAndCalculateQuizRewards } from '../utils/xpIntegrity';
import { generateLearningCompanionBriefAI } from '../../server/geminiService';
import type { AcademicProfile } from '../types/academicProfile';
import type { QuizResponse } from '../types/quiz';

export async function runRetentionSystemTests(): Promise<{
  passed: number;
  failed: number;
}> {
  console.log('\n--- Running Retention & Student Engagement System Tests ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  const secondaryProfile: Partial<AcademicProfile> = {
    stage: 'secondary',
    subLevel: 'ss2',
    subLevelLabel: 'Senior Secondary 2 (SS2)',
    country: 'Nigeria',
    curriculum: 'NERDC',
    examSystem: 'WAEC',
    preferredSubjects: ['Mathematics', 'Physics'],
    isConfigured: true,
  };

  const primaryProfile: Partial<AcademicProfile> = {
    stage: 'primary',
    subLevel: 'primary_4',
    subLevelLabel: 'Primary 4',
    country: 'United Kingdom',
    curriculum: 'National Curriculum',
    examSystem: 'SATs',
    preferredSubjects: ['Mathematics', 'Science'],
    isConfigured: true,
  };

  // 1. 5-Stage Topic Mastery strict gating
  {
    let state = createInitialRetentionState(secondaryProfile);
    const singleEasyQuiz = Array.from({ length: 5 }, () => ({
      subject: 'Mathematics',
      topic: 'Quadratic Equations',
      difficulty: 'Easy',
      isCorrect: true,
    }));
    const afterSingleEasy = updateTopicMasteryFromSession(state, singleEasyQuiz, new Date('2026-11-01T10:00:00Z'));
    const recAfterEasy = afterSingleEasy.updatedState.topicMastery['mathematics::quadratic equations'];
    assert(!!recAfterEasy, 'Topic Mastery record created after first quiz');
    assert(recAfterEasy.stage !== 'mastered', 'Single Easy quiz cannot award Stage 5 Mastered status');

    // Second session at Advanced difficulty with imperfect initial baseline -> verify improvementDelta & mastered unlock
    const harderQuiz = Array.from({ length: 5 }, () => ({
      subject: 'Mathematics',
      topic: 'Quadratic Equations',
      difficulty: 'Advanced',
      isCorrect: true,
    }));
    const afterAdvanced = updateTopicMasteryFromSession(
      afterSingleEasy.updatedState,
      harderQuiz,
      new Date('2026-11-03T10:00:00Z')
    );
    const recAfterAdv = afterAdvanced.updatedState.topicMastery['mathematics::quadratic equations'];
    assert(recAfterAdv.questionsAttempted === 10, 'Cumulative questionsAttempted accurately tracked across sessions');
    assert(recAfterAdv.stage === 'mastered', 'Multi-session + multi-difficulty high accuracy unlocks Stage 5 Mastered');
    assert(recAfterAdv.revisionIntervalDays >= 3, 'SM-2 spaced revision interval advances after mastery progression');
  }

  // 2. Adaptive Daily Missions: local-date rollover, swap with alternative, single-claim guard
  {
    const day1 = new Date(2026, 10, 10, 9, 0, 0);
    let state = ensureTodayMissions(createInitialRetentionState(secondaryProfile), secondaryProfile, day1);
    assert(state.dailyMissions.length === 3, 'Generates 3 adaptive daily missions for today');
    const firstMission = state.dailyMissions[0];
    const originalTitle = firstMission.title;

    const swapped = swapMissionWithAlternative(state, firstMission.id);
    assert(swapped.dailyMissions[0].title !== originalTitle, 'Swap replaces active mission with its alternative option');

    // Rollover to next local calendar day regenerates missions cleanly
    const day2 = new Date(2026, 10, 11, 8, 30, 0);
    const nextDayState = ensureTodayMissions(swapped, secondaryProfile, day2);
    assert(nextDayState.missionsDateKey === getLocalDateKey(day2), 'Missions refresh on new local calendar date');

    // Progress and test single-claim guard
    const targetMission = nextDayState.dailyMissions[0];
    const progressed = progressDailyMissions(
      nextDayState,
      {
        actionType: targetMission.missionType === 'vocabulary_notes' ? 'notes' : 'quiz',
        subject: targetMission.subject,
        topic: targetMission.topic,
        accuracyPercent: 85,
        verifiedEffort: true,
      },
      day2
    );
    const doneMission = progressed.updatedState.dailyMissions.find((m) => m.id === targetMission.id)!;
    assert(doneMission.status === 'completed', 'Verified effort completes matching daily mission');

    const firstClaim = claimDailyMissionReward(progressed.updatedState, targetMission.id, day2);
    assert(firstClaim.xpAwarded === targetMission.xpReward && firstClaim.xpAwarded > 0, 'First mission claim awards XP');

    const secondClaim = claimDailyMissionReward(firstClaim.updatedState, targetMission.id, day2);
    assert(secondClaim.xpAwarded === 0 && secondClaim.gemsAwarded === 0, 'Duplicate mission claim is blocked (0 XP)');
  }

  // 3. Flexible Streak System: non-punitive recovery for gap === 2 & gentle restart for gap > 2
  {
    let state = createInitialRetentionState(secondaryProfile);
    const d1 = new Date(2026, 10, 1, 12, 0, 0);
    const d2 = new Date(2026, 10, 2, 12, 0, 0);
    const d4 = new Date(2026, 10, 4, 12, 0, 0); // Missed Nov 3 (gap === 2)
    const d10 = new Date(2026, 10, 10, 12, 0, 0); // Extended break (gap > 2)

    state = recordFlexibleStreakActivity(state, d1).updatedState;
    state = recordFlexibleStreakActivity(state, d2).updatedState;
    assert(state.streak.currentStreak === 2, 'Consecutive days increment streak to 2');

    state = recordFlexibleStreakActivity(state, d4).updatedState;
    assert(
      state.streak.recoveryOpportunity !== null && !state.streak.recoveryOpportunity.recovered,
      'Missing 1 day offers a non-punitive streak recovery opportunity'
    );
    assert(state.streak.currentStreak >= 2, 'Streak is held gently rather than wiped immediately on 1 missed day');

    const recRes = completeStreakRecovery(state, d4);
    assert(recRes.recovered && recRes.updatedState.streak.currentStreak === 3, 'Completing streak recovery restores continuity cleanly');

    const afterLongBreak = recordFlexibleStreakActivity(recRes.updatedState, d10).updatedState;
    assert(afterLongBreak.streak.currentStreak === 1 && afterLongBreak.streak.recoveryOpportunity === null, 'Returning after extended break starts cleanly at day 1');
  }

  // 4. Weekly Challenges progress, personal-best baseline scaling & single-claim guard
  {
    const mon = new Date(2026, 10, 9, 10, 0, 0);
    let state = createInitialRetentionState(secondaryProfile);
    state = updateTopicMasteryFromSession(
      state,
      Array.from({ length: 5 }, (_, idx) => ({
        subject: 'Physics',
        topic: 'Kinematics',
        difficulty: 'Intermediate',
        isCorrect: idx < 4, // 80% rolling accuracy
      })),
      mon
    ).updatedState;

    state = ensureWeeklyChallenges(state, secondaryProfile, mon);
    const pbChallenge = state.weeklyChallenges.find((c) => c.category === 'personal_best')!;
    assert((pbChallenge.baselineMetric || 0) === 85, `Personal Best challenge scales target from student rolling baseline (expected 85%, got ${pbChallenge.baselineMetric}%)`);

    const progressed = progressWeeklyChallenges(state, {
      actionType: 'quiz',
      subject: 'Physics',
      accuracyPercent: 90,
      verifiedEffort: true,
    });
    const completedPb = progressed.updatedState.weeklyChallenges.find((c) => c.id === pbChallenge.id)!;
    assert(completedPb.status === 'completed', 'Beating personal-best accuracy completes Personal Best weekly challenge');

    const claim1 = claimWeeklyChallengeReward(progressed.updatedState, pbChallenge.id, mon);
    const claim2 = claimWeeklyChallengeReward(claim1.updatedState, pbChallenge.id, mon);
    assert(claim1.xpAwarded > 0 && claim2.xpAwarded === 0, 'Weekly challenge reward allows single claim only');
  }

  // 5. Smart Notifications: Quiet hours wrap, Child Safeguard cap, and deduplication
  {
    const youngState = ensureTodayMissions(createInitialRetentionState(primaryProfile), primaryProfile, new Date(2026, 10, 12, 10, 0, 0));
    assert(youngState.notificationPrefs.childSafeguardMode === true, 'Primary/Early academic stage auto-enables Child Safeguard Mode');

    assert(
      isInQuietHours(youngState.notificationPrefs, new Date(2026, 10, 12, 22, 30, 0)) === true,
      'Midnight-wrapping quiet hours (21:00–07:00) blocks 22:30'
    );
    assert(
      isInQuietHours(youngState.notificationPrefs, new Date(2026, 10, 12, 6, 15, 0)) === true,
      'Midnight-wrapping quiet hours blocks 06:15'
    );
    assert(
      isInQuietHours(youngState.notificationPrefs, new Date(2026, 10, 12, 14, 0, 0)) === false,
      'Daytime 14:00 is outside quiet hours'
    );

    const dayMorning = new Date(2026, 10, 12, 14, 0, 0);
    const withNotif1 = evaluateSmartNotifications(youngState, dayMorning);
    const withNotif2 = evaluateSmartNotifications(withNotif1, dayMorning);
    assert(withNotif1.notifications.length >= 1, 'Creates deduplicated mission-ready notification during active hours');
    assert(withNotif2.notifications.length === withNotif1.notifications.length, 'Notification deduplication prevents duplicate same-day alerts');

    const suppressedQuiet = evaluateSmartNotifications(youngState, new Date(2026, 10, 12, 23, 0, 0));
    assert(suppressedQuiet.notifications.length === 0, 'Notifications are never pushed during quiet hours');
  }

  // 6. Retention Analytics: Clean empty baseline vs DAU/WAU/MAU + D1/D7/D30 + Effort vs Mastery separation
  {
    const fresh = createInitialRetentionState(secondaryProfile);
    const emptySummary = computeRetentionAnalyticsSummary(fresh);
    assert(
      emptySummary.quizCompletionRate === 0 &&
        emptySummary.totalStudyMinutesLast7Days === 0 &&
        emptySummary.averageVerifiedAccuracyLast7Days === 0,
      'Empty profile shows honest 0% retention & 0 study minutes (no fabricated progress)'
    );

    const anchor = new Date(2026, 10, 1, 10, 0, 0);
    const day1 = new Date(2026, 10, 2, 10, 0, 0);
    const day7 = new Date(2026, 10, 8, 10, 0, 0);
    const day29 = new Date(2026, 10, 30, 10, 0, 0);

    let activeState = fresh;
    activeState = recordFlexibleStreakActivity(activeState, anchor).updatedState;
    activeState = recordFlexibleStreakActivity(activeState, day1).updatedState;
    activeState = recordFlexibleStreakActivity(activeState, day7).updatedState;
    activeState = recordFlexibleStreakActivity(activeState, day29).updatedState;
    activeState = logRetentionEvent(activeState, { type: 'quiz_started', feature: 'quiz_runner' }, day29);
    activeState = logRetentionEvent(
      activeState,
      { type: 'quiz_completed', feature: 'quiz_runner', studySeconds: 420, accuracyPercent: 88 },
      day29
    );
    activeState = logRetentionEvent(activeState, { type: 'companion_engaged', feature: 'companion_chat' }, day29);
    activeState = addLearningGoal(activeState, { title: 'WAEC Math Mastery', subject: 'Mathematics' });
    activeState = toggleLearningGoalCompleted(activeState, activeState.learningGoals[0].id, day29).updatedState;

    const summary = computeRetentionAnalyticsSummary(activeState, day29);
    assert(summary.dauToday && summary.day1Retained && summary.day7Retained && summary.day30Retained, 'Detects DAU plus Day 1, Day 7, and Day 30 retention cohorts');
    assert(summary.quizCompletionRate === 100 && summary.totalStudyMinutesLast7Days === 7, 'Computes quiz completion rate & separates 7-day study minutes from accuracy');
    assert(summary.averageVerifiedAccuracyLast7Days === 88 && summary.companionInteractionsCount === 1 && summary.learningGoalsCompletedCount === 1, 'Tracks verified accuracy, companion interactions, and completed goals');
  }

  // 7. 5-tier XP Integrity check: handles Beginner..Expert & blocks zero-score / rapid-guess farming
  {
    const sampleQuiz: QuizResponse = {
      app_name: 'Quiz Me!',
      quiz_title: `Integrity Check ${Date.now()}`,
      summary: 'Anti-farm verification',
      difficulty: 'Expert',
      persona: 'Student',
      questions: [
        { id: 1, type: 'multiple_choice', question: 'Q1', options: ['A', 'B'], correct_answer: 'A', explanation: 'E1', gamified_feedback: { success_quote: 'ok', hint: 'h' } },
        { id: 2, type: 'multiple_choice', question: 'Q2', options: ['A', 'B'], correct_answer: 'A', explanation: 'E2', gamified_feedback: { success_quote: 'ok', hint: 'h' } },
        { id: 3, type: 'multiple_choice', question: 'Q3', options: ['A', 'B'], correct_answer: 'A', explanation: 'E3', gamified_feedback: { success_quote: 'ok', hint: 'h' } },
      ],
    };

    const zeroRes = verifyAndCalculateQuizRewards({
      quiz: sampleQuiz,
      score: 0,
      total: 3,
      answeredCount: 3,
      timeSpentSeconds: 30,
      difficulty: 'Expert',
      streak: 1,
      level: 1,
      speedBonusXp: 0,
    });
    assert(zeroRes.totalXpEarned === 0 && !zeroRes.isVerifiedEffort, 'Blocks 0-score XP farming');

    const expertRes = verifyAndCalculateQuizRewards({
      quiz: sampleQuiz,
      score: 3,
      total: 3,
      answeredCount: 3,
      timeSpentSeconds: 45,
      difficulty: 'Expert',
      streak: 2,
      level: 1,
      speedBonusXp: 10,
    });
    const beginnerRes = verifyAndCalculateQuizRewards({
      quiz: { ...sampleQuiz, quiz_title: `Beginner Check ${Date.now()}`, difficulty: 'Beginner' },
      score: 3,
      total: 3,
      answeredCount: 3,
      timeSpentSeconds: 45,
      difficulty: 'Beginner',
      streak: 2,
      level: 1,
      speedBonusXp: 10,
    });
    assert(expertRes.totalXpEarned > beginnerRes.totalXpEarned, 'Higher relative difficulty (Expert > Beginner) yields higher verified difficulty XP');
  }

  // 8. Honest AI Learning Companion behavior when GEMINI_API_KEY is missing
  {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    let threwExplicitly = false;
    try {
      await generateLearningCompanionBriefAI({
        academicProfile: secondaryProfile,
        retentionSnapshot: null,
      });
    } catch (err: any) {
      threwExplicitly = String(err?.message || '').includes('GEMINI_API_KEY');
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
    assert(threwExplicitly, 'AI Learning Companion fails honestly with explicit error rather than fabricating memory when GEMINI_API_KEY is absent');
  }

  // Suppress unused import warning on addDaysToLocalKey if needed
  assert(addDaysToLocalKey('2026-11-10', 1) === '2026-11-11', 'Local date arithmetic helper handles day shifts deterministically');

  return { passed, failed };
}
