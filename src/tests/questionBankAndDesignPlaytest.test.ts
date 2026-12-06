import {
  computeNextExposureSchedule,
  computeQuestionFingerprint,
  detectDuplicateCandidates,
  isFormatTransformationCompatible,
  runDeterministicQuestionAudit,
  selectQuestionsWithIntelligentRotation,
} from '../utils/questionBankEngine';
import {
  bankItemToQuizQuestion,
  type QuestionBankItem,
  type QuestionExposureRecord,
} from '../types/questionBank';
import { DESIGN_SYSTEM_THEMES, resolveDesignSystemMeta } from '../context/ThemeContext';
import { getDefaultRtxGlowState } from '../utils/rtxGlowDefaults';

function makeBankItem(overrides: Partial<QuestionBankItem> & { id: string }): QuestionBankItem {
  const q = overrides.question || `Sample question ${overrides.id} in Biology?`;
  const ans = overrides.correctAnswer || 'ATP';
  return {
    id: overrides.id,
    fingerprintHash: overrides.fingerprintHash || computeQuestionFingerprint(q, ans),
    parentQuestionId: overrides.parentQuestionId ?? null,
    rootQuestionId: overrides.rootQuestionId ?? overrides.id,
    version: overrides.version ?? 1,
    question: q,
    questionType: overrides.questionType || 'multiple_choice',
    options:
      overrides.options !== undefined
        ? overrides.options
        : ['ATP', 'NADH', 'Glucose', 'Pyruvate'],
    correctAnswer: ans,
    incorrectOptions: overrides.incorrectOptions ?? ['NADH', 'Glucose', 'Pyruvate'],
    explanation:
      overrides.explanation ||
      'Adenosine triphosphate (ATP) is the primary energy currency transferred in cellular reactions.',
    optionExplanations: null,
    rubric: null,
    hint: 'Think of cellular energy currency.',
    successQuote: 'Great recall!',
    subject: overrides.subject || 'Biology',
    topic: overrides.topic || 'Cellular Energetics',
    subtopic: null,
    category: 'STEM',
    collectionName: 'Standard Curriculum',
    difficulty: overrides.difficulty || 'Intermediate',
    cognitiveLevel: 'Understand',
    variationType: overrides.variationType || 'original',
    learningObjectives: ['Explain cellular energy carriers'],
    conceptsTested: ['ATP'],
    sourceReference: 'Curated Unit 1',
    curriculumReference: null,
    status: overrides.status || 'verified',
    validationStatus: 'passed',
    validationScore: 95,
    validationReport: null,
    usageCount: overrides.usageCount ?? 0,
    lastUsedAt: null,
    correctResponsesCount: 0,
    totalResponsesCount: 0,
    createdBy: 'test_suite',
    isAiGenerated: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

export function runQuestionBankAndDesignPlaytestTests(): { passed: number; failed: number } {
  console.log('\n--- Running Question Bank & Design System Playtests ---');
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

  // 1. Canonical fingerprint consistency & duplicate detection
  const fp1 = computeQuestionFingerprint('What is 6 * 7?', '42');
  const fp2 = computeQuestionFingerprint('  what   is 6 * 7?! ', '42');
  const fp3 = computeQuestionFingerprint('What is 8 * 7?', '56');
  assert(fp1 === fp2, 'Fingerprint normalizes punctuation, casing, and extra whitespace');
  assert(fp1 !== fp3, 'Distinct stems produce distinct canonical fingerprints');

  const itemA = makeBankItem({
    id: 'qb_a',
    question: 'Which cellular organelle synthesizes ATP through oxidative phosphorylation?',
    correctAnswer: 'Mitochondrion',
    options: ['Mitochondrion', 'Ribosome', 'Golgi apparatus', 'Lysosome'],
  });
  const itemB = makeBankItem({
    id: 'qb_b',
    question: 'Which cellular organelle synthesizes ATP through oxidative phosphorylation?',
    correctAnswer: 'Mitochondrion',
    options: ['Mitochondrion', 'Ribosome', 'Golgi apparatus', 'Lysosome'],
  });
  const itemChild = makeBankItem({
    id: 'qb_child',
    parentQuestionId: 'qb_a',
    rootQuestionId: 'qb_a',
    question: 'In eukaryotic cells, which membrane-bound powerhouse generates ATP via the electron transport chain?',
    correctAnswer: 'Mitochondrion',
    options: ['Mitochondrion', 'Ribosome', 'Golgi apparatus', 'Lysosome'],
  });

  const dups = detectDuplicateCandidates([itemA, itemB, itemChild]);
  assert(
    dups.length === 1 && dups[0].questionAId === 'qb_a' && dups[0].questionBId === 'qb_b',
    'detectDuplicateCandidates catches cross-root duplicates while skipping intentional family links'
  );

  // 2. Format transformation compatibility checks
  const longOpen = {
    questionType: 'open_explanation' as const,
    options: null,
    correctAnswer:
      'Explain in three detailed paragraphs how tectonic subduction triggers volcanic island arcs and deep ocean trenches along convergent plate boundaries with historical examples.',
  };
  assert(
    !isFormatTransformationCompatible(longOpen, 'true_false').compatible,
    'Rejects incompatible long open explanation -> true_false conversion'
  );
  assert(
    !isFormatTransformationCompatible(longOpen, 'fill_in_blank').compatible,
    'Rejects multi-sentence response -> single fill_in_blank conversion'
  );
  assert(
    !isFormatTransformationCompatible(
      { questionType: 'true_false', options: ['True', 'False'], correctAnswer: 'True' },
      'matching'
    ).compatible,
    'Rejects binary true_false -> matching conversion'
  );
  assert(
    isFormatTransformationCompatible(itemA, 'scenario').compatible,
    'Allows compatible multiple_choice -> scenario transformation'
  );

  // 3. Deterministic validation audit catches errors cleanly
  const badMathAudit = runDeterministicQuestionAudit({
    question: 'Calculate 15 + 27.',
    questionType: 'multiple_choice',
    options: ['40', '41', '43', '44'],
    correctAnswer: '43',
    explanation: 'Simple integer arithmetic addition.',
  });
  assert(
    !badMathAudit.passed && !badMathAudit.answerKeyVerified,
    'Deterministic audit catches arithmetic answer key mismatch (15 + 27 != 43)'
  );

  const dupOptionAudit = runDeterministicQuestionAudit({
    question: 'Which element has atomic number 6 in the periodic table?',
    questionType: 'multiple_choice',
    options: ['Carbon', 'Carbon', 'Nitrogen', 'Oxygen'],
    correctAnswer: 'Carbon',
    explanation: 'Carbon atoms always contain six protons in their nucleus.',
  });
  assert(
    !dupOptionAudit.passed && !dupOptionAudit.singleCorrectAnswer,
    'Deterministic audit catches duplicate multiple-choice options'
  );

  const placeholderAudit = runDeterministicQuestionAudit({
    question: 'TODO insert here',
    questionType: 'short_answer',
    correctAnswer: 'Carbon',
    explanation: 'Short',
  });
  assert(
    !placeholderAudit.passed && !placeholderAudit.clarityOk,
    'Deterministic audit catches placeholder stems and missing explanations'
  );

  // 4. SM-2 Spaced Repetition Scheduler
  const now = new Date('2026-11-01T12:00:00.000Z');
  const firstCorrect = computeNextExposureSchedule(null, true, now);
  const secondCorrect = computeNextExposureSchedule(firstCorrect, true, now);
  const thirdCorrect = computeNextExposureSchedule(secondCorrect, true, now);
  const afterMiss = computeNextExposureSchedule(thirdCorrect, false, now);

  assert(
    firstCorrect.intervalDays === 1 &&
      secondCorrect.intervalDays === 4 &&
      thirdCorrect.intervalDays > 4,
    'SM-2 expands review intervals smoothly on consecutive correct answers'
  );
  assert(
    afterMiss.intervalDays === 1 &&
      afterMiss.consecutiveCorrect === 0 &&
      afterMiss.easeFactor < thirdCorrect.easeFactor,
    'SM-2 resets interval to 1 day and lowers ease factor when a question is missed'
  );

  // 5. Intelligent Rotation Engine vs Randomized Mode
  const qMissed = makeBankItem({
    id: 'q_missed',
    topic: 'Glycolysis',
    difficulty: 'Intermediate',
    usageCount: 3,
  });
  const qMasteredHighUse = makeBankItem({
    id: 'q_mastered',
    topic: 'Krebs Cycle',
    difficulty: 'Master',
    usageCount: 18,
  });
  const qFreshBeginner = makeBankItem({
    id: 'q_fresh_low',
    topic: 'Photosynthesis',
    difficulty: 'Beginner',
    usageCount: 0,
  });
  const qRecentCooldown = makeBankItem({
    id: 'q_cooldown',
    topic: 'Enzymes',
    difficulty: 'Intermediate',
    usageCount: 4,
  });

  const exposureMap = new Map<string, QuestionExposureRecord>([
    [
      'q_missed',
      {
        id: 'exp_1',
        userId: 'u1',
        questionId: 'q_missed',
        quizId: null,
        subject: 'Biology',
        topic: 'Glycolysis',
        seenCount: 2,
        correctCount: 0,
        incorrectCount: 2,
        consecutiveCorrect: 0,
        lastResult: 'incorrect',
        easeFactor: 200,
        intervalDays: 1,
        nextReviewDueAt: '2026-10-20T00:00:00.000Z',
        lastSeenAt: '2026-10-19T00:00:00.000Z',
      },
    ],
    [
      'q_mastered',
      {
        id: 'exp_2',
        userId: 'u1',
        questionId: 'q_mastered',
        quizId: null,
        subject: 'Biology',
        topic: 'Krebs Cycle',
        seenCount: 6,
        correctCount: 6,
        incorrectCount: 0,
        consecutiveCorrect: 6,
        lastResult: 'correct',
        easeFactor: 300,
        intervalDays: 45,
        nextReviewDueAt: '2026-12-25T00:00:00.000Z',
        lastSeenAt: '2026-10-31T00:00:00.000Z',
      },
    ],
  ]);

  const rotationResult = selectQuestionsWithIntelligentRotation(
    [qMasteredHighUse, qRecentCooldown, qMissed, qFreshBeginner],
    exposureMap,
    {
      questionCount: 2,
      subject: 'Biology',
      difficulty: 'Intermediate',
      recentQuestionIds: ['q_cooldown'],
      progressDifficulty: true,
    },
    {
      intelligentRotationEnabled: true,
      spacedRepetitionEnabled: true,
      cooldownQuizzesBeforeRepeat: 2,
    },
    now
  );

  const selectedIds = rotationResult.selected.map((q) => q.id);
  assert(
    rotationResult.rotationMode === 'intelligent' &&
      selectedIds.includes('q_missed') &&
      selectedIds.includes('q_fresh_low') &&
      !selectedIds.includes('q_cooldown') &&
      !selectedIds.includes('q_mastered'),
    'Intelligent rotation prioritizes missed overdue & unused items while suppressing cooldown & repeatedly mastered items'
  );
  assert(
    rotationResult.selected[0].id === 'q_fresh_low' && rotationResult.selected[1].id === 'q_missed',
    'Difficulty progression orders selected items from Beginner -> Intermediate'
  );

  const randomResult = selectQuestionsWithIntelligentRotation(
    [qMasteredHighUse, qRecentCooldown, qMissed, qFreshBeginner],
    exposureMap,
    { questionCount: 2, subject: 'Biology' },
    {
      intelligentRotationEnabled: false,
      spacedRepetitionEnabled: false,
      cooldownQuizzesBeforeRepeat: 2,
    },
    now
  );
  assert(
    randomResult.rotationMode === 'randomized' && randomResult.selected.length === 2,
    'Admin toggle cleanly switches rotation engine to pure randomized sampling'
  );

  const quizQ = bankItemToQuizQuestion(qMissed, 1);
  assert(
    quizQ.bankQuestionId === 'q_missed' && quizQ.correct_answer === 'ATP',
    'bankItemToQuizQuestion attaches bankQuestionId for post-quiz exposure tracking'
  );

  // 6. 7 Distinct Design Systems Architecture + RTX/Glow Default Verification
  const navModes = new Set(DESIGN_SYSTEM_THEMES.map((t) => t.navMode));
  const ids = new Set(DESIGN_SYSTEM_THEMES.map((t) => t.id));
  assert(
    DESIGN_SYSTEM_THEMES.length === 7 && ids.size === 7 && navModes.size === 7,
    'All 7 design systems have unique IDs and distinct desktop/workspace navModes'
  );
  assert(
    DESIGN_SYSTEM_THEMES.every((t) => t.previewSwatches.length === 4 && Boolean(t.typographyLabel)),
    'Every design system specifies 4 preview swatches and intentional typography pairing'
  );
  assert(
    resolveDesignSystemMeta('unknown_theme').id === 'stripe' &&
      resolveDesignSystemMeta('linear').navMode === 'rail',
    'resolveDesignSystemMeta handles fallback and exact system lookup cleanly'
  );
  const rtxDefaults = getDefaultRtxGlowState();
  assert(
    rtxDefaults.rtxEnabled === false && rtxDefaults.glowEnabled === false,
    'RTX lighting and Glow remain OFF (false) by default'
  );

  return { passed, failed };
}
