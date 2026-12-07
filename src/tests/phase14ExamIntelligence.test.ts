import type { PastQuestionObservation } from '../types/examIntelligence';
import {
  NON_GUARANTEE_DISCLAIMER,
  classifyQuestionSection,
  collectPastQuestionObservations,
  compareExamPatterns,
  extractCommandWord,
  generateExamIntelligenceReport,
  getAvailableSubjectsForBoard,
  inferCognitiveDomain,
  inferDifficultyTier,
} from '../utils/examIntelligenceEngine';

export async function runPhase14ExamIntelligenceTests(): Promise<{
  passed: number;
  failed: number;
}> {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  [PASS] ${testName}`);
    } else {
      failed++;
      console.error(`  [FAIL] ${testName}`);
    }
  }

  console.log('\n--- Running Phase 14 Advanced Examination Intelligence Tests ---');

  // 1. Helper classification accuracy
  assert(
    classifyQuestionSection('Paper 1 · Objective MCQ') === 'Objective',
    'Section classifier recognizes Objective MCQ papers'
  );
  assert(
    classifyQuestionSection('Paper 2 · Structured Theory') === 'Structured Theory',
    'Section classifier recognizes Structured Theory papers'
  );
  assert(
    classifyQuestionSection('Alternative to Practical Lab') === 'Practical / Applied',
    'Section classifier recognizes Practical / Applied papers'
  );
  assert(
    extractCommandWord('Calculate the value of x and simplify the expression.') ===
      'Calculate / Evaluate',
    'Command word extractor identifies Calculate / Evaluate'
  );
  assert(
    inferCognitiveDomain('Prove that the angle at the center is twice the circumference angle.', 'Structured Theory', 8) ===
      'Analysis',
    'Cognitive domain classifier assigns Analysis to high-mark proof questions'
  );
  assert(
    inferDifficultyTier(2, 'Objective', 'Recall') === 'Foundation',
    'Difficulty classifier assigns Foundation to low-mark Objective recall items'
  );

  // 2. Catalog collection across multiple boards
  const waecSubjects = getAvailableSubjectsForBoard('waec');
  const satSubjects = getAvailableSubjectsForBoard('sat');
  assert(waecSubjects.includes('All') && waecSubjects.length >= 3, 'WAEC board returns multiple subjects');
  assert(satSubjects.includes('All') && satSubjects.length >= 2, 'SAT board returns subjects');

  const waecCollected = collectPastQuestionObservations({
    examFormat: 'waec',
    subject: 'All',
  });
  assert(
    waecCollected.observations.length >= 8 && waecCollected.matchingFolders.length >= 2,
    'Collects empirical past question observations from WAEC catalog'
  );

  // 3. Controlled historical trend & priority explainability test
  const controlledObservations: PastQuestionObservation[] = [
    // Algebra rising: 1 in 2022 -> 1 in 2023 -> 3 in 2024, high marks
    {
      id: 'c1',
      examFormat: 'waec',
      subject: 'Mathematics',
      curriculumLevel: 'Senior Secondary',
      year: 2022,
      sessionLabel: '2022',
      topic: 'Quadratic Equations',
      sectionType: 'Structured Theory',
      marks: 8,
      difficultyTier: 'Standard',
      cognitiveLevel: 'Application',
      commandWord: 'Solve',
      questionPreview: 'Solve the quadratic equation 2x^2 - 5x - 3 = 0.',
      sourceLabel: 'Test 2022',
    },
    {
      id: 'c2',
      examFormat: 'waec',
      subject: 'Mathematics',
      curriculumLevel: 'Senior Secondary',
      year: 2023,
      sessionLabel: '2023',
      topic: 'Quadratic Equations',
      sectionType: 'Structured Theory',
      marks: 10,
      difficultyTier: 'Advanced',
      cognitiveLevel: 'Analysis',
      commandWord: 'Prove / Derive',
      questionPreview: 'Derive the roots condition for equal roots.',
      sourceLabel: 'Test 2023',
    },
    {
      id: 'c3',
      examFormat: 'waec',
      subject: 'Mathematics',
      curriculumLevel: 'Senior Secondary',
      year: 2024,
      sessionLabel: '2024',
      topic: 'Quadratic Equations',
      sectionType: 'Structured Theory',
      marks: 8,
      difficultyTier: 'Standard',
      cognitiveLevel: 'Application',
      commandWord: 'Solve',
      questionPreview: 'Find the vertex of y = x^2 - 4x + 7.',
      sourceLabel: 'Test 2024',
    },
    {
      id: 'c4',
      examFormat: 'waec',
      subject: 'Mathematics',
      curriculumLevel: 'Senior Secondary',
      year: 2024,
      sessionLabel: '2024',
      topic: 'Quadratic Equations',
      sectionType: 'Objective',
      marks: 2,
      difficultyTier: 'Foundation',
      cognitiveLevel: 'Recall',
      commandWord: 'Calculate / Evaluate',
      questionPreview: 'Calculate sum of roots.',
      sourceLabel: 'Test 2024',
    },
    {
      id: 'c5',
      examFormat: 'waec',
      subject: 'Mathematics',
      curriculumLevel: 'Senior Secondary',
      year: 2024,
      sessionLabel: '2024',
      topic: 'Quadratic Equations',
      sectionType: 'Objective',
      marks: 2,
      difficultyTier: 'Foundation',
      cognitiveLevel: 'Recall',
      commandWord: 'Solve',
      questionPreview: 'Solve x^2 = 49.',
      sourceLabel: 'Test 2024',
    },
    // Mensuration declining: 2 in 2023 -> 0 in 2024
    {
      id: 'c6',
      examFormat: 'waec',
      subject: 'Mathematics',
      curriculumLevel: 'Senior Secondary',
      year: 2023,
      sessionLabel: '2023',
      topic: 'Mensuration',
      sectionType: 'Objective',
      marks: 2,
      difficultyTier: 'Foundation',
      cognitiveLevel: 'Recall',
      commandWord: 'Calculate / Evaluate',
      questionPreview: 'Calculate area of sector.',
      sourceLabel: 'Test 2023',
    },
    {
      id: 'c7',
      examFormat: 'waec',
      subject: 'Mathematics',
      curriculumLevel: 'Senior Secondary',
      year: 2023,
      sessionLabel: '2023',
      topic: 'Mensuration',
      sectionType: 'Objective',
      marks: 2,
      difficultyTier: 'Foundation',
      cognitiveLevel: 'Recall',
      commandWord: 'Calculate / Evaluate',
      questionPreview: 'Calculate volume of cone.',
      sourceLabel: 'Test 2023',
    },
  ];

  const futureDateIso = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const controlledReport = generateExamIntelligenceReport({
    examFormat: 'waec',
    subject: 'Mathematics',
    targetExamDateIso: futureDateIso,
    customObservations: controlledObservations,
    historyRecords: [
      {
        id: 'h1',
        quizTitle: 'WAEC Quadratic Equations Drill',
        date: '2026-10-01',
        score: 3,
        total: 10,
        percentage: 30,
        timeSpentSeconds: 950,
        difficulty: 'Intermediate',
        quizData: {
          subject: 'Mathematics',
          examFormat: 'waec',
          tags: ['Quadratic Equations'],
        },
      },
      {
        id: 'h2',
        quizTitle: 'WAEC Mensuration Quick Check',
        date: '2026-10-02',
        score: 9,
        total: 10,
        percentage: 90,
        timeSpentSeconds: 900,
        difficulty: 'Beginner',
        quizData: {
          subject: 'Mathematics',
          examFormat: 'waec',
          tags: ['Mensuration'],
        },
      },
    ],
    mistakes: [
      {
        subject: 'Mathematics',
        topic: 'Quadratic Equations',
        status: 'needs_review',
      },
    ],
  });

  assert(
    controlledReport.patternAnalysis.dataOrigin === 'observed_historical' &&
      controlledReport.trendAnalysis.dataOrigin === 'observed_historical' &&
      controlledReport.difficultyDistribution.dataOrigin === 'observed_historical',
    'Empirical pattern, trend, and difficulty sections explicitly tag dataOrigin as observed_historical'
  );
  assert(
    controlledReport.readinessAndForecast.dataOrigin === 'statistical_projection' &&
      controlledReport.readinessAndForecast.isGuaranteedPrediction === false,
    'Forecast section explicitly tags statistical_projection and isGuaranteedPrediction === false'
  );
  assert(
    controlledReport.datasetAudit.nonGuaranteeNotice === NON_GUARANTEE_DISCLAIMER,
    'Dataset audit exposes full non-guarantee disclaimer'
  );
  assert(
    controlledReport.trendAnalysis.hasMultiYearCoverage &&
      controlledReport.trendAnalysis.yearsObserved.join(',') === '2022,2023,2024',
    'Multi-year trend extraction sorts observed years accurately'
  );

  const quadRow = controlledReport.trendAnalysis.topicYearMatrix.find(
    (r) => r.topic === 'Quadratic Equations'
  );
  const mensRow = controlledReport.trendAnalysis.topicYearMatrix.find(
    (r) => r.topic === 'Mensuration'
  );
  assert(
    quadRow?.trendDirection === 'rising' && mensRow?.trendDirection === 'declining',
    'Trend matrix accurately distinguishes rising vs declining multi-year topics'
  );

  assert(
    controlledReport.topicPriorities[0]?.topic === 'Quadratic Equations' &&
      controlledReport.topicPriorities[0]?.rank === 1 &&
      controlledReport.topicPriorities[0]?.rankingRationale.length >= 3,
    'Priority ranking puts high-marks weak-accuracy rising topic #1 with explainable rationale'
  );
  assert(
    controlledReport.topicPriorities[0].rankingScoreBreakdown.frequencyWeight > 0 &&
      controlledReport.topicPriorities[0].rankingScoreBreakdown.learnerGapWeight >
        controlledReport.topicPriorities[1].rankingScoreBreakdown.learnerGapWeight,
    'Learner gap breakdown rewards remediation where learner accuracy is low & mistakes exist'
  );

  // Difficulty distribution check
  const foundationBucket = controlledReport.difficultyDistribution.byTier.find(
    (b) => b.tier === 'Foundation'
  );
  assert(
    foundationBucket?.observedCount === 4 &&
      controlledReport.difficultyDistribution.byTier.reduce((s, b) => s + b.observedCount, 0) === 7,
    'Difficulty distribution accounts for 100% of observed items cleanly'
  );

  // Readiness & Forecast calibration check
  assert(
    controlledReport.readinessAndForecast.status === 'ready' &&
      controlledReport.readinessAndForecast.readinessScorePct !== null &&
      controlledReport.readinessAndForecast.confidenceIntervalPct !== null &&
      controlledReport.readinessAndForecast.confidenceIntervalPct[0] <=
        (controlledReport.readinessAndForecast.projectedScorePct || 0) &&
      controlledReport.readinessAndForecast.confidenceIntervalPct[1] >=
        (controlledReport.readinessAndForecast.projectedScorePct || 0),
    'Confidence interval brackets projected score cleanly with valid bounds'
  );

  const traj = controlledReport.readinessAndForecast.trajectory;
  assert(
    traj.length === 5 &&
      (traj[4].withTargetedRevisionPct || 0) >= (traj[0].withTargetedRevisionPct || 0),
    '30-day forecast trajectory shows projected progression under targeted revision'
  );

  // Strategy & countdown check
  assert(
    controlledReport.personalStrategy.daysUntilExam !== null &&
      controlledReport.personalStrategy.daysUntilExam >= 9 &&
      controlledReport.personalStrategy.recommendedWeeklyHours === 10 &&
      controlledReport.personalStrategy.phases.reduce((s, p) => s + p.allocationPct, 0) === 100 &&
      controlledReport.personalStrategy.actionableRecommendations.length >= 1,
    'Personal strategy calculates exam countdown, 100% phase allocation, and actionable drills'
  );

  // 4. Time management analyzer checks (rushing vs slow vs optimal)
  const slowReport = generateExamIntelligenceReport({
    examFormat: 'jamb',
    subject: 'All',
    historyRecords: [
      {
        id: 'slow1',
        quizTitle: 'JAMB Slow Timing',
        date: '2026-10-01',
        score: 7,
        total: 10,
        percentage: 70,
        timeSpentSeconds: 2000, // 200s per question
      },
    ],
  });
  assert(
    slowReport.timeManagement.pacingStatus === 'too_slow' &&
      (slowReport.timeManagement.pacingDeltaSeconds || 0) > 0,
    'Time management analyzer flags too_slow when learner pace exceeds board target'
  );

  const rushReport = generateExamIntelligenceReport({
    examFormat: 'waec',
    subject: 'All',
    historyRecords: [
      {
        id: 'rush1',
        quizTitle: 'WAEC Rushed Attempt',
        date: '2026-10-01',
        score: 5,
        total: 10,
        percentage: 50,
        timeSpentSeconds: 80, // 8s per question
      },
    ],
  });
  assert(
    rushReport.timeManagement.pacingStatus === 'rushing_risk',
    'Time management analyzer flags rushing_risk when learner speed is far below safe review time'
  );

  // 5. Incomplete / sparse & empty datasets edge cases
  const emptyReport = generateExamIntelligenceReport({
    examFormat: 'sat',
    subject: 'Quantum Astrophysics Nonexistent',
    customObservations: [],
    historyRecords: [],
  });
  assert(
    emptyReport.datasetAudit.dataCompleteness === 'empty' &&
      emptyReport.datasetAudit.observedQuestionCount === 0 &&
      emptyReport.datasetAudit.limitations.length >= 1 &&
      emptyReport.topicPriorities.length === 0 &&
      emptyReport.readinessAndForecast.status === 'insufficient_data' &&
      emptyReport.readinessAndForecast.readinessScorePct === null &&
      !Number.isNaN(emptyReport.patternAnalysis.averageMarksPerQuestion) &&
      !Number.isNaN(emptyReport.timeManagement.recommendedSecondsPerQuestion),
    'Empty dataset + zero learner history degrades gracefully with explicit limitations and zero NaNs'
  );

  const sparseReport = generateExamIntelligenceReport({
    examFormat: 'igcse',
    subject: 'Physics',
    customObservations: [controlledObservations[0], controlledObservations[1]].map((o) => ({
      ...o,
      examFormat: 'igcse',
      subject: 'Physics',
      year: 2024,
    })),
    historyRecords: [],
  });
  assert(
    sparseReport.datasetAudit.dataCompleteness === 'sparse' &&
      sparseReport.datasetAudit.limitations.length >= 2 &&
      !sparseReport.trendAnalysis.hasMultiYearCoverage &&
      sparseReport.trendAnalysis.topicYearMatrix.every((r) => r.trendDirection === 'single_period'),
    'Sparse single-year dataset flags incomplete longitudinal coverage and caps trend classification to single_period'
  );

  // Confidence calibration: rich sample + more attempts should yield narrower interval than 1 attempt
  const fewAttemptsReport = generateExamIntelligenceReport({
    examFormat: 'waec',
    subject: 'All',
    historyRecords: [
      {
        id: 'f1',
        quizTitle: 'Single Attempt',
        date: '2026-10-01',
        score: 7,
        total: 10,
        percentage: 70,
        timeSpentSeconds: 300,
      },
    ],
  });
  const manyAttemptsReport = generateExamIntelligenceReport({
    examFormat: 'waec',
    subject: 'All',
    historyRecords: Array.from({ length: 7 }, (_, idx) => ({
      id: `m${idx}`,
      quizTitle: `WAEC Practice ${idx}`,
      date: '2026-10-01',
      score: 7,
      total: 10,
      percentage: 70,
      timeSpentSeconds: 300,
      quizData: { examFormat: 'waec' },
    })),
  });
  const fewWidth =
    (fewAttemptsReport.readinessAndForecast.confidenceIntervalPct?.[1] || 0) -
    (fewAttemptsReport.readinessAndForecast.confidenceIntervalPct?.[0] || 0);
  const manyWidth =
    (manyAttemptsReport.readinessAndForecast.confidenceIntervalPct?.[1] || 0) -
    (manyAttemptsReport.readinessAndForecast.confidenceIntervalPct?.[0] || 0);
  assert(
    manyWidth < fewWidth && manyAttemptsReport.readinessAndForecast.confidenceLevel === 'high',
    'More practice attempts meaningfully narrow forecast uncertainty interval and elevate confidence'
  );

  // 6. Multi-board & subject comparisons
  const boardCompare = compareExamPatterns({
    mode: 'boards',
    left: { examFormat: 'waec', subject: 'All' },
    right: { examFormat: 'jamb', subject: 'All' },
  });
  assert(
    boardCompare.mode === 'boards' &&
      boardCompare.leftSampleSize > 0 &&
      boardCompare.rightSampleSize > 0 &&
      boardCompare.rightObjectiveSharePct >= boardCompare.leftObjectiveSharePct &&
      boardCompare.keyDifferences.length >= 1,
    'Multi-board comparison accurately contrasts WAEC structured+objective mix vs JAMB CBT objective weight'
  );

  const subjectCompare = compareExamPatterns({
    mode: 'subjects',
    left: { examFormat: 'waec', subject: 'General Mathematics' },
    right: { examFormat: 'waec', subject: 'Physics' },
  });
  assert(
    subjectCompare.mode === 'subjects' &&
      subjectCompare.leftLabel.includes('General Mathematics') &&
      subjectCompare.rightLabel.includes('Physics') &&
      subjectCompare.leftSampleSize > 0 &&
      subjectCompare.rightSampleSize > 0,
    'Subject comparison contrasts two subjects cleanly within the same examination board'
  );

  console.log(`Phase 14 Examination Intelligence Tests completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
