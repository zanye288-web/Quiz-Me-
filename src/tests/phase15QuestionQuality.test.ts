import {
  analyzeDistractorQuality,
  analyzeFactualAndAnswerAccuracy,
  applyApprovedReviewDecision,
  assessQuestionBatch,
  assessQuestionQuality,
  checkCurriculumAlignment,
  checkExplanationQuality,
  detectDuplicateMeanings,
  detectOutdatedInformation,
  detectQuestionAmbiguity,
  mergeAiQualityAuditResult,
  revertVerificationHistoryChange,
  summarizeBatchQuality,
  validateQuestionDifficulty,
} from '../utils/questionQualityEngine';
import type {
  DeepFactCheckAIItemResult,
  QualityVerificationQuestionInput,
} from '../types/questionQuality';

export function runPhase15QuestionQualityTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, name: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] Phase 15 Question Quality: ${name}`);
    }
  };

  console.log('\n--- Running Phase 15 AI Question Quality & Verification Tests ---');

  // 1. Factual math error refutation & deterministic proof
  {
    const wrongMath: QualityVerificationQuestionInput = {
      id: 'm_wrong',
      question: 'Solve for x: 2x + 5 = 13.',
      options: ['3', '4', '7', '9'],
      correctAnswer: '7',
      explanation: 'x = 7.',
      subject: 'Mathematics',
      difficulty: 'Beginner',
    };
    const rightMath: QualityVerificationQuestionInput = {
      id: 'm_right',
      question: 'Solve for x: 2x + 5 = 13.',
      options: ['3', '4', '7', '9'],
      correctAnswer: '4',
      explanation: 'Subtract 5 from both sides to get 2x = 8, therefore x = 4.',
      subject: 'Mathematics',
      difficulty: 'Beginner',
    };

    const wrongAcc = analyzeFactualAndAnswerAccuracy(wrongMath);
    const rightAcc = analyzeFactualAndAnswerAccuracy(rightMath);

    assert(wrongAcc.status === 'refuted', 'Refutes wrong linear equation answer key (7 instead of 4)');
    assert(wrongAcc.suggestedCorrectAnswer === '4', 'Suggests corrected mathematical value 4');
    assert(rightAcc.status === 'verified_deterministic', 'Deterministically verifies valid mathematical key 4');
  }

  // 2. Epistemic Honesty: never claim verified without proof or high-confidence grounded AI
  {
    const openTrivia: QualityVerificationQuestionInput = {
      id: 'trivia_unverified',
      question: 'In the 1974 Ward 4 archive, what was the stated quorum threshold?',
      options: ['5', '7', '9', '12'],
      correctAnswer: '7',
      explanation: 'Standing order section 3 sets 7 members because of council bylaws.',
      subject: 'Civics',
      difficulty: 'Intermediate',
    };

    const baseAssess = assessQuestionQuality(openTrivia, [openTrivia]);
    assert(
      baseAssess.accuracyStatus === 'unestablished',
      'Keeps unverifiable open-domain trivia strictly unestablished locally'
    );

    const lowConfAi: DeepFactCheckAIItemResult = {
      questionId: 'trivia_unverified',
      verdict: 'verified',
      confidencePct: 48,
      explanationAccurate: true,
      ambiguousMultipleAnswers: false,
      outdatedFactDetected: false,
      curriculumFitScore: 80,
      evidenceSummary: 'Insufficient public primary archive found.',
      findings: [],
    };
    const mergedLow = mergeAiQualityAuditResult(baseAssess, lowConfAi);
    assert(
      mergedLow.accuracyStatus === 'unestablished',
      'Refuses to mark verified when AI confidence is below 65%'
    );

    const ambiguousAi: DeepFactCheckAIItemResult = {
      ...lowConfAi,
      confidencePct: 90,
      ambiguousMultipleAnswers: true,
    };
    const mergedAmb = mergeAiQualityAuditResult(baseAssess, ambiguousAi);
    assert(
      mergedAmb.accuracyStatus === 'unestablished',
      'Refuses to mark verified when AI flags multiple defensible answers'
    );

    const groundedAi: DeepFactCheckAIItemResult = {
      ...lowConfAi,
      verdict: 'verified',
      confidencePct: 91,
      ambiguousMultipleAnswers: false,
      evidenceSummary: 'Confirmed via official syllabus record.',
    };
    const mergedHigh = mergeAiQualityAuditResult(baseAssess, groundedAi);
    assert(
      mergedHigh.accuracyStatus === 'verified_ai_grounded',
      'Promotes to verified_ai_grounded only on high confidence unambiguous AI verdict'
    );
  }

  // 3. Ambiguous Question Detection & False-Positive Negative Guard
  {
    const equivOptionsQ: QualityVerificationQuestionInput = {
      id: 'amb_equiv',
      question: 'What is the probability of getting heads on a fair coin toss?',
      options: ['0.5', '1/2', '0.25', '0.75'],
      correctAnswer: '0.5',
      explanation: 'Half of the outcomes are heads, so probability equals 0.5.',
    };
    const doubleNegQ: QualityVerificationQuestionInput = {
      id: 'amb_neg',
      question: 'Which statement is NOT false and should never be excluded from cellular theory?',
      options: ['Cells arise from pre-existing cells', 'Cells have no mass', 'DNA is inorganic', 'All cells are square'],
      correctAnswer: 'Cells arise from pre-existing cells',
    };
    const cleanQ: QualityVerificationQuestionInput = {
      id: 'amb_clean',
      question: 'Which gas is absorbed by green plants during photosynthesis?',
      options: ['Carbon dioxide', 'Nitrogen', 'Argon', 'Neon'],
      correctAnswer: 'Carbon dioxide',
      explanation: 'Green plants fix carbon dioxide inside chloroplasts during the Calvin cycle.',
    };

    const { result: resEquiv } = detectQuestionAmbiguity(equivOptionsQ);
    const { result: resNeg } = detectQuestionAmbiguity(doubleNegQ);
    const { result: resClean } = detectQuestionAmbiguity(cleanQ);

    assert(resEquiv.isAmbiguous && resEquiv.multipleCorrectCandidate, 'Flags mathematically equivalent options 0.5 and 1/2');
    assert(resNeg.isAmbiguous && resNeg.hasDoubleNegative, 'Flags confusing double negative wording');
    assert(!resClean.isAmbiguous && resClean.score >= 90, 'Does not false-positive flag a clear unambiguous question');
  }

  // 4. Duplicate Meaning Detection (paraphrase recall vs distinct precision)
  {
    const bioA: QualityVerificationQuestionInput = {
      id: 'dup_1',
      question: 'Which cellular organelle produces ATP molecules during aerobic respiration?',
      options: ['Mitochondrion', 'Ribosome', 'Lysosome', 'Golgi'],
      correctAnswer: 'Mitochondrion',
    };
    const bioB: QualityVerificationQuestionInput = {
      id: 'dup_2',
      question: 'What cell structure generates ATP energy through aerobic respiration?',
      options: ['Mitochondrion', 'Centriole', 'Vacuole', 'Nucleolus'],
      correctAnswer: 'Mitochondrion',
    };
    const plantQ: QualityVerificationQuestionInput = {
      id: 'distinct_3',
      question: 'Which pigment captures light energy inside chloroplasts during photosynthesis?',
      options: ['Chlorophyll', 'Hemoglobin', 'Melanin', 'Keratin'],
      correctAnswer: 'Chlorophyll',
    };

    const { matches: dupsForA } = detectDuplicateMeanings(bioA, [bioA, bioB, plantQ]);
    assert(
      dupsForA.some((d) => d.otherQuestionId === 'dup_2'),
      'Detects paraphrased duplicate question with synonymous wording'
    );
    assert(
      !dupsForA.some((d) => d.otherQuestionId === 'distinct_3'),
      'Does not flag distinct biology topic (chlorophyll photosynthesis) as duplicate'
    );
  }

  // 5. Distractor Quality Analyzer (length giveaway, lazy all/none, duplicate options, clean balance)
  {
    const flawedDistractors: QualityVerificationQuestionInput = {
      id: 'dist_flaw',
      question: 'Why do root hair cells have elongated projections?',
      options: [
        'Short tail',
        'Thick bark',
        'To maximize surface area across the plasma membrane for rapid osmosis and active transport of mineral ions',
        'All of the above',
      ],
      correctAnswer:
        'To maximize surface area across the plasma membrane for rapid osmosis and active transport of mineral ions',
    };
    const cleanDistractors: QualityVerificationQuestionInput = {
      id: 'dist_clean',
      question: 'Which blood vessel carries oxygenated blood from the lungs to the left atrium?',
      options: ['Pulmonary vein', 'Pulmonary artery', 'Superior vena cava', 'Coronary sinus'],
      correctAnswer: 'Pulmonary vein',
    };

    const flawRes = analyzeDistractorQuality(flawedDistractors);
    const cleanRes = analyzeDistractorQuality(cleanDistractors);

    assert(flawRes.result.hasLengthBiasClue, 'Flags extreme length giveaway on correct option');
    assert(flawRes.result.hasLazyAllNoneOption, 'Flags lazy "All of the above" filler');
    assert(flawRes.result.score < 65, 'Penalizes distractor score significantly for multiple giveaways');
    assert(cleanRes.result.score >= 95, 'Scores balanced, plausible distractors highly');
  }

  // 6. Curriculum Alignment & Difficulty Validator
  {
    const primaryMismatch: QualityVerificationQuestionInput = {
      id: 'curr_1',
      question: 'Apply Feynman path integral renormalization using Lagrangian eigenvalue tensors.',
      options: ['A', 'B', 'C', 'D'],
      correctAnswer: 'A',
      difficulty: 'Beginner',
      subject: 'Physics',
    };
    const objMatch: QualityVerificationQuestionInput = {
      id: 'curr_2',
      question: 'Solve for x in 3x + 2 = 14 and explain each algebraic step.',
      options: ['2', '4', '6', '8'],
      correctAnswer: '4',
      difficulty: 'Intermediate',
      subject: 'Mathematics',
    };

    const currResFail = checkCurriculumAlignment(primaryMismatch, {
      targetBoard: 'National_Standard',
      academicProfile: { stage: 'primary', gradeLevel: 'Grade 4' } as any,
      learningObjectives: ['Add and subtract fractions'],
    });
    const currResPass = checkCurriculumAlignment(objMatch, {
      targetBoard: 'WAEC',
      learningObjectives: ['Solve linear equations with algebraic steps'],
    });
    const diffFail = validateQuestionDifficulty(primaryMismatch);

    assert(!currResFail.result.aligned && currResFail.result.outOfBandTerms.length > 0, 'Detects out-of-band graduate terminology for Primary stage');
    assert(currResPass.result.aligned && currResPass.result.matchedObjectives.length === 1, 'Matches question against target learning objectives');
    assert(!diffFail.result.aligned, 'Detects Beginner difficulty label mismatch against high-complexity stem');
  }

  // 7. Explanation Quality & Outdated Information Detection (with historical guard)
  {
    const thinExpQ: QualityVerificationQuestionInput = {
      id: 'exp_1',
      question: 'Which enzyme digests starch in saliva?',
      correctAnswer: 'Amylase',
      explanation: 'Amylase.',
    };
    const plutoOutdated: QualityVerificationQuestionInput = {
      id: 'out_1',
      question: 'Which celestial body is the ninth planet in our solar system?',
      options: ['Pluto', 'Neptune', 'Mars', 'Uranus'],
      correctAnswer: 'Pluto',
      explanation: 'Pluto is considered the ninth planet orbiting the Sun.',
    };
    const historicalContextQ: QualityVerificationQuestionInput = {
      id: 'out_hist_guard',
      question: 'Prior to the 2006 IAU redefinition, which body was commonly taught as the ninth planet?',
      options: ['Pluto', 'Ceres', 'Eris', 'Makemake'],
      correctAnswer: 'Pluto',
      explanation: 'Historically prior to 2006, Pluto was classified as the ninth planet before dwarf planet status.',
    };
    const mutableCurrentQ: QualityVerificationQuestionInput = {
      id: 'out_cur',
      question: 'Who is the current Prime Minister of Canada?',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctAnswer: 'Option A',
      explanation: 'Current office holder.',
    };

    const expCheck = checkExplanationQuality(thinExpQ);
    const outPluto = detectOutdatedInformation(plutoOutdated);
    const outHist = detectOutdatedInformation(historicalContextQ);
    const outMut = detectOutdatedInformation(mutableCurrentQ);

    assert(!expCheck.result.isSufficient, 'Flags missing/short explanation (< 18 chars)');
    assert(outPluto.result.isPotentiallyOutdated, 'Flags outdated Pluto 9th-planet taxonomy');
    assert(!outHist.result.isPotentiallyOutdated, 'Does not false-positive flag historically anchored Pluto question');
    assert(outMut.result.isPotentiallyOutdated, 'Flags unanchored mutable "current leader" claim');
  }

  // 8. Large Batch Processing (120 items) + Scoring System + Summary
  {
    const batch120: QualityVerificationQuestionInput[] = Array.from({ length: 120 }, (_, i) => ({
      id: `batch_q_${i + 1}`,
      question: `Calculate x when ${i + 1} + x = ${i + 10}.`,
      options: ['7', '8', '9', '10'],
      correctAnswer: i === 5 ? '8' : '9',
      explanation: `Subtract ${i + 1} from ${i + 10} because inverse addition yields 9.`,
      subject: 'Mathematics',
      topic: 'Arithmetic Batch',
      difficulty: 'Beginner',
    }));

    const t0 = Date.now();
    const { assessments: results120, summary: summary120 } = assessQuestionBatch(batch120, { targetBoard: 'WAEC' });
    const elapsedMs = Date.now() - t0;

    assert(results120.length === 120, 'Processes 120-question batch completely');
    assert(elapsedMs < 3000, `Completes 120-item semantic QA batch rapidly (${elapsedMs}ms)`);
    assert(summary120.refutedCount >= 1, 'Catches seeded error inside 120-question batch');
    assert(summary120.averageQualityScore > 0 && summary120.averageQualityScore <= 100, 'Computes valid 0-100 batch average quality score');
  }

  // 9. Non-Silent Review Workflow: Suggest -> Approve / Edit / Reject -> Revert History
  {
    const flawedItem: QualityVerificationQuestionInput = {
      id: 'rev_q1',
      question: 'Solve for x: 4x = 20.',
      options: ['3', '4', '5', '6'],
      correctAnswer: '4',
      explanation: 'x = 4.',
      difficulty: 'Beginner',
    };
    const originalCopy = { ...flawedItem };
    const assessed = assessQuestionQuality(flawedItem, [flawedItem]);

    assert(
      assessed.accuracyStatus === 'refuted' &&
        assessed.suggestedCorrection?.patch.correctAnswer === '5',
      'Produces non-silent suggested correction (5) without mutating input object'
    );
    assert(flawedItem.correctAnswer === originalCopy.correctAnswer, 'Input original question remains unmodified after assessment');

    const approved = applyApprovedReviewDecision({
      questionList: [flawedItem],
      assessment: assessed,
      decision: 'approved',
      reviewerNote: 'Verified algebra fix',
    });
    assert(
      approved.updatedQuestions[0].correctAnswer === '5' &&
        approved.historyEntry.decision === 'approved' &&
        approved.historyEntry.beforeSnapshot?.correctAnswer === '4',
      'Approve applies patch to working copy and records before/after history snapshot'
    );

    const reverted = revertVerificationHistoryChange({
      questionList: approved.updatedQuestions,
      entry: approved.historyEntry,
    });
    assert(
      reverted.updatedQuestions[0].correctAnswer === '4' &&
        reverted.revertEntry.decision === 'reverted',
      'Revert restores exact beforeSnapshot key (4) and logs revert entry'
    );

    const rejected = applyApprovedReviewDecision({
      questionList: [flawedItem],
      assessment: assessed,
      decision: 'rejected',
      reviewerNote: 'Keeping draft as-is',
    });
    assert(
      rejected.updatedQuestions[0].correctAnswer === '4' &&
        rejected.historyEntry.decision === 'rejected',
      'Reject leaves working copy untouched and logs rejection'
    );
  }

  console.log(`Phase 15 Question Quality Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
