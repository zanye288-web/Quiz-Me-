import {
  createInitialRetentionState,
  getLocalDateKey,
  recordFlexibleStreakActivity,
} from '../services/retentionEngine';
import { computeDailyStreakProgress } from '../utils/dailyStreakTracker';
import {
  HOME_WIDGET_CATALOG,
  saveHomeWidgetLayout,
  createDefaultHomeWidgetLayout,
} from '../utils/dashboardWidgets';
import {
  applyVersusAnswer,
  buildVersusDeck,
  calculateVersusSpeedPoints,
  computeVersusLiveComparison,
  createVersusPlayerState,
  determineVersusWinner,
} from '../utils/versusEngine';
import type { Question } from '../types/quiz';

const MOCK_VERSUS_QUESTIONS: Question[] = [
  {
    id: 101,
    type: 'multiple_choice',
    question: 'Powerhouse of eukaryotic cells?',
    options: ['Mitochondria', 'Ribosome', 'Lysosome', 'Golgi'],
    correct_answer: 'Mitochondria',
    explanation: 'Mitochondria generate ATP.',
    points: 10,
    gamified_feedback: { success_quote: 'Nice!', hint: 'Think ATP' },
  },
  {
    id: 102,
    type: 'multiple_choice',
    question: '7 * 8 + 4 = ?',
    options: ['60', '56', '62', '64'],
    correct_answer: '60',
    explanation: '56 + 4 = 60.',
    points: 10,
    gamified_feedback: { success_quote: 'Sharp!', hint: 'Multiply first' },
  },
  {
    id: 111,
    type: 'multiple_choice',
    question: 'Giving human traits to non-human objects?',
    options: ['Personification', 'Alliteration', 'Oxymoron', 'Simile'],
    correct_answer: 'Personification',
    explanation: 'Personification attributes human qualities.',
    points: 10,
    gamified_feedback: { success_quote: 'Spot on!', hint: 'Think person' },
  },
];

export function runDailyStreakAndVersusTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] ${message}`);
    }
  };

  console.log('\nRunning Daily Learning Streak & Split-Screen Versus Tests...');

  // 1. Daily Learning Streak Tracker tests
  const fixedNow = new Date(2026, 10, 30, 10, 30, 0); // Mon Nov 30, 2026
  const todayKey = getLocalDateKey(fixedNow);
  const initialRetention = createInitialRetentionState(null);

  const beforeQuiz = computeDailyStreakProgress({
    retentionState: initialRetention,
    historyRecords: [],
    now: fixedNow,
  });

  assert(!beforeQuiz.completedToday, 'Before first quiz today, completedToday is false');
  assert(beforeQuiz.currentStreak === 0, 'Fresh user streak starts at 0');
  assert(beforeQuiz.todayQuizzesCount === 0, 'Fresh user todayQuizzesCount is 0');
  assert(beforeQuiz.weekDays.length === 7, 'Weekly visual strip includes all 7 days');
  const todayNodeBefore = beforeQuiz.weekDays.find((d) => d.dateKey === todayKey);
  assert(
    Boolean(todayNodeBefore && todayNodeBefore.isToday && !todayNodeBefore.isCompleted),
    'Today node is highlighted as pending before first quiz'
  );

  // Complete first quiz of the day via retention engine
  const afterStreakRes = recordFlexibleStreakActivity(initialRetention, fixedNow);
  const afterFirstQuiz = computeDailyStreakProgress({
    retentionState: afterStreakRes.updatedState,
    historyRecords: [
      {
        date: fixedNow.toISOString(),
      },
    ],
    now: fixedNow,
  });

  assert(afterFirstQuiz.completedToday, 'Completing first quiz marks completedToday true');
  assert(afterFirstQuiz.currentStreak === 1, 'Completing first quiz increments streak to 1');
  assert(afterFirstQuiz.todayQuizzesCount >= 1, 'todayQuizzesCount reflects completed quiz');
  assert(afterFirstQuiz.nextMilestoneDays === 3, 'Next milestone after Day 1 is 3-day milestone');
  assert(afterFirstQuiz.daysRemainingToMilestone === 2, '2 days remaining to 3-day milestone');
  const todayNodeAfter = afterFirstQuiz.weekDays.find((d) => d.dateKey === todayKey);
  assert(
    Boolean(todayNodeAfter && todayNodeAfter.isToday && todayNodeAfter.isCompleted),
    'Today node updates to completed after first quiz'
  );

  // History-only fallback when user completes first quiz of the day
  const fromHistoryOnly = computeDailyStreakProgress({
    retentionState: initialRetention,
    historyRecords: [{ date: fixedNow.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }],
    now: fixedNow,
  });
  assert(fromHistoryOnly.completedToday && fromHistoryOnly.currentStreak >= 1, 'History record for today dynamically updates daily streak');

  // Dashboard widget catalog check
  assert(
    HOME_WIDGET_CATALOG.some((w) => w.id === 'daily_learning_streak'),
    'HOME_WIDGET_CATALOG registers daily_learning_streak widget'
  );
  const savedLayout = saveHomeWidgetLayout(createDefaultHomeWidgetLayout());
  assert(
    Array.isArray(savedLayout?.order) && savedLayout.order.includes('daily_learning_streak'),
    'saveHomeWidgetLayout returns persisted layout containing daily_learning_streak'
  );

  // 2. Versus Mode Engine tests
  const t0 = 1000000;
  let p1 = createVersusPlayerState('p1', 'Alice', t0);
  let p2 = createVersusPlayerState('p2', 'Bob', t0);

  // P1 answers Q1 quickly & accurately (1200ms), P2 answers Q1 slower & accurately (3500ms)
  p1 = applyVersusAnswer(p1, MOCK_VERSUS_QUESTIONS[0], 'Mitochondria', 3, t0 + 1200);
  p2 = applyVersusAnswer(p2, MOCK_VERSUS_QUESTIONS[0], 'Mitochondria', 3, t0 + 3500);

  assert(p1.score > p2.score, 'Faster accurate answer awards higher speed bonus points');
  assert(p1.currentIndex === 1 && p2.currentIndex === 1, 'Both players advance independently');

  // P1 races ahead to Q2 while P2 is still on Q1 -> simultaneous asynchronous progress
  p1 = applyVersusAnswer(p1, MOCK_VERSUS_QUESTIONS[1], '60', 3, t0 + 2600);
  const midCmp = computeVersusLiveComparison(p1, p2, 3, 2600);
  assert(midCmp.progressLeader === 'p1', 'Live comparison detects P1 leading in progress');
  assert(midCmp.speedLeader === 'p1', 'Live comparison detects P1 faster average speed');
  assert(!midCmp.bothFinished, 'Match stays live until both players finish');

  // Both finish remaining questions
  p1 = applyVersusAnswer(p1, MOCK_VERSUS_QUESTIONS[2], 'Personification', 3, t0 + 4000);
  p2 = applyVersusAnswer(p2, MOCK_VERSUS_QUESTIONS[1], '56', 3, t0 + 6000); // wrong
  p2 = applyVersusAnswer(p2, MOCK_VERSUS_QUESTIONS[2], 'Personification', 3, t0 + 8200);

  const endCmp = computeVersusLiveComparison(p1, p2, 3, 8200);
  assert(endCmp.bothFinished, 'bothFinished becomes true once both players complete all questions');
  assert(endCmp.p1AccuracyPercent === 100 && endCmp.p2AccuracyPercent === 67, 'Accuracy percentages computed accurately');

  const verdict = determineVersusWinner(p1, p2);
  assert(verdict.winner === 'p1', 'Winner resolved accurately by score');

  // Tiebreaker test: identical score & accuracy, faster time wins
  const fastP1 = { ...createVersusPlayerState('p1', 'Fast', t0), score: 250, correctCount: 2, totalResponseMs: 3000 };
  const slowP2 = { ...createVersusPlayerState('p2', 'Slow', t0), score: 250, correctCount: 2, totalResponseMs: 5500 };
  const speedTieVerdict = determineVersusWinner(fastP1, slowP2);
  assert(speedTieVerdict.winner === 'p1', 'Speed tiebreaker awards win to faster responder');

  // Deck builder & speed scoring sanity
  assert(calculateVersusSpeedPoints(false, 1000, 0) === 0, 'Incorrect answer scores 0 points');
  assert(calculateVersusSpeedPoints(true, 1500, 2) === 160, 'Fast combo answer computes 100 + 50 + 10 = 160 pts');
  const deck = buildVersusDeck(MOCK_VERSUS_QUESTIONS, 'all', 2);
  assert(deck.length === 2, 'buildVersusDeck slices to requested question count');

  console.log(`  Daily Streak & Versus Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
