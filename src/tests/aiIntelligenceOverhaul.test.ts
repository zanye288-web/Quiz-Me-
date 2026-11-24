import {
  ACADEMIC_STAGE_CATALOG,
  ALL_SUBLEVELS,
  COUNTRY_OPTIONS,
  CURRICULUM_OPTIONS,
  DIFFICULTY_TIER_CATALOG,
  EXAM_SYSTEM_OPTIONS,
  QUESTION_STYLE_CATALOG,
  SUBJECT_SPECIALIZATIONS,
  TUTOR_EXPLANATION_MODES,
  getSubjectSpecialization,
} from '../data/academicCatalog';
import {
  areMathAnswersEquivalent,
  buildAcademicCalibrationProfile,
  buildLevelSubjectInstructionBlock,
  createDefaultAcademicProfile,
  evaluateSafeMathExpression,
  normalizeDifficultyTier,
  runLocalQuestionSanityChecks,
  verifyEmbeddedSimpleMath,
} from '../utils/academicCalibration';
import {
  classifyErrorPattern,
  createEmptyPersonalLearningProfile,
  recordQuizOutcomesToPersonalProfile,
} from '../utils/personalLearningIntelligence';
import { qaAndVerifyQuizQuestions } from '../../server/services/QuestionQualityService';
import {
  classifyEducationalImageCategory,
  isUnacceptableOrWatermarkedImage,
  resolveDirectQuestionImage,
} from '../../server/imageService';
import { askTutorAI, generateQuizFromAI } from '../../server/geminiService';
import { AcademicProfile } from '../types/academicProfile';
import { Question } from '../types/quiz';

export async function runAiIntelligenceOverhaulTests(): Promise<{
  passed: number;
  failed: number;
}> {
  console.log('\n--- Running Master AI Intelligence Overhaul Test Suite ---');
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

  // ------------------------------------------------------------------
  // 1. Academic Level Catalog & 5 Stages + Independent Country/Curriculum/Exam
  // ------------------------------------------------------------------
  assert(ACADEMIC_STAGE_CATALOG.length === 5, 'Covers all 5 required academic stages (Early, Primary, Secondary, Undergrad, Postgrad)');
  assert(ALL_SUBLEVELS.length >= 30, `Supports comprehensive granular sub-levels (${ALL_SUBLEVELS.length} sub-levels)`);
  assert(COUNTRY_OPTIONS.includes('Nigeria') && COUNTRY_OPTIONS.includes('United Kingdom') && COUNTRY_OPTIONS.includes('United States'), 'Supports multi-country selection independently');
  assert(CURRICULUM_OPTIONS.some((c) => c.id === 'NERDC') && CURRICULUM_OPTIONS.some((c) => c.id === 'CAMBRIDGE_INTL'), 'Supports NERDC, UK, Cambridge, IB, US Common Core curricula');
  assert(EXAM_SYSTEM_OPTIONS.includes('WAEC (WASSCE)') && EXAM_SYSTEM_OPTIONS.includes('Cambridge IGCSE') && EXAM_SYSTEM_OPTIONS.includes('A-Level (AS / A2)'), 'Supports independent examination systems');

  const defaultProfile = createDefaultAcademicProfile();
  assert(defaultProfile.isConfigured === false, 'Default academic profile starts unconfigured to trigger onboarding modal');

  // ------------------------------------------------------------------
  // 2. Dynamic Academic Calibration Across Levels & Relative Difficulty Bounds
  // ------------------------------------------------------------------
  const preschoolCal = buildAcademicCalibrationProfile(
    {
      stage: 'early_education',
      subLevel: 'preschool',
      subLevelLabel: 'Preschool',
      country: 'Nigeria',
      curriculum: 'Nigeria — NERDC National Curriculum',
      examSystem: 'General Classroom / Continuous Assessment',
    },
    'Expert',
    'Biology'
  );

  const primary5Cal = buildAcademicCalibrationProfile(
    {
      stage: 'primary',
      subLevel: 'primary_5',
      subLevelLabel: 'Primary 5',
      country: 'United Kingdom',
      curriculum: 'United Kingdom — National Curriculum',
      examSystem: 'General Classroom / Continuous Assessment',
    },
    'Expert',
    'Biology'
  );

  const jss2Cal = buildAcademicCalibrationProfile(
    {
      stage: 'secondary',
      subLevel: 'jss2',
      subLevelLabel: 'Junior Secondary School 2 (JSS2)',
      country: 'Nigeria',
      curriculum: 'Nigeria — NERDC National Curriculum',
      examSystem: 'BECE (Junior WAEC)',
    },
    'Intermediate',
    'Biology'
  );

  const ss3Cal = buildAcademicCalibrationProfile(
    {
      stage: 'secondary',
      subLevel: 'ss3',
      subLevelLabel: 'Senior Secondary School 3 (SS3 / WAEC / NECO / JAMB)',
      country: 'Nigeria',
      curriculum: 'West African Senior School Curriculum (WAEC/NECO)',
      examSystem: 'WAEC (WASSCE)',
    },
    'Advanced',
    'Biology'
  );

  const uniYear2Cal = buildAcademicCalibrationProfile(
    {
      stage: 'undergraduate',
      subLevel: 'undergrad_year_2',
      subLevelLabel: 'University Year 2 (200 Level)',
      country: 'United States',
      curriculum: 'University / Tertiary Academic Standard',
      examSystem: 'University Semester / Honours Exam',
    },
    'Intermediate',
    'Biology'
  );

  const phdCal = buildAcademicCalibrationProfile(
    {
      stage: 'postgraduate',
      subLevel: 'doctorate_phd',
      subLevelLabel: 'Doctorate (PhD / DPhil)',
      country: 'United Kingdom',
      curriculum: 'University / Tertiary Academic Standard',
      examSystem: 'Graduate Qualifying / PhD Seminar',
    },
    'Expert',
    'Biology'
  );

  assert(preschoolCal.vocabularyTier !== primary5Cal.vocabularyTier, 'Preschool vs Primary 5 produce distinct vocabulary tiers');
  assert(primary5Cal.explanationDepth !== jss2Cal.explanationDepth, 'Primary 5 vs JSS2 calibrate distinct explanation depths');
  assert(jss2Cal.scientificTerminology !== ss3Cal.scientificTerminology, 'JSS2 vs SS3 adapt scientific terminology precision');
  assert(ss3Cal.mathematicalRigor !== uniYear2Cal.mathematicalRigor, 'SS3 vs Undergraduate Year 2 scale mathematical rigor cleanly');
  assert(uniYear2Cal.assessmentStandard !== phdCal.assessmentStandard, 'Undergraduate vs PhD seminar adjust assessment standards');
  assert(
    primary5Cal.questionComplexity.includes('never secondary/university syllabus'),
    'Primary 5 Expert difficulty explicitly stays bounded within primary cognition'
  );

  const primary5Instruction = buildLevelSubjectInstructionBlock(
    { stage: 'primary', subLevel: 'primary_5', subLevelLabel: 'Primary 5', country: 'Nigeria', curriculum: 'NERDC' },
    'Expert',
    'Mathematics'
  );
  assert(
    primary5Instruction.includes('Primary 5') &&
      primary5Instruction.includes('CRITICAL BOUNDARY') &&
      primary5Instruction.includes('Mathematics'),
    'Calibration prompt block encodes level, boundary guard, and subject pedagogy'
  );

  // ------------------------------------------------------------------
  // 3. Relative Difficulty Normalization, 12 Question Styles, 6 Tutor Modes, 17 Subjects
  // ------------------------------------------------------------------
  assert(DIFFICULTY_TIER_CATALOG.length === 5, 'Supports exact 5 relative difficulty tiers (Beginner..Expert)');
  assert(normalizeDifficultyTier('Medium') === 'Intermediate', 'Maps legacy Medium difficulty cleanly to Intermediate');
  assert(normalizeDifficultyTier('Hard') === 'Advanced', 'Maps legacy Hard difficulty cleanly to Advanced');
  assert(normalizeDifficultyTier('Master') === 'Expert', 'Maps legacy Master difficulty cleanly to Expert');
  assert(QUESTION_STYLE_CATALOG.length === 12, 'Supports all 12 rich question styles');
  assert(TUTOR_EXPLANATION_MODES.length === 6, 'Supports all 6 switchable AI Tutor explanation modes');
  assert(SUBJECT_SPECIALIZATIONS.length === 17, 'Includes all 17 subject specializations & prerequisite maps');
  assert(
    getSubjectSpecialization('Physics').prerequisiteMap['kinematics']?.includes('Vectors & scalars'),
    'Physics specialization exposes prerequisite concept chains'
  );

  // ------------------------------------------------------------------
  // 4. Deterministic Safe Math Verification & Equivalent Answer Grading
  // ------------------------------------------------------------------
  assert(evaluateSafeMathExpression('3 * (4 + 6) / 2') === 15, 'Safe math evaluator computes arithmetic expressions accurately');
  assert(evaluateSafeMathExpression('2^5 + 25%') === 32.25, 'Safe math evaluator handles exponents and percentages without eval');
  assert(evaluateSafeMathExpression('process.exit(1)') === null, 'Safe math evaluator rejects arbitrary non-math expressions');
  assert(areMathAnswersEquivalent('0.5', '1/2'), 'Treats decimal 0.5 and fraction 1/2 as mathematically equivalent');
  assert(areMathAnswersEquivalent('x = 4', '4.0 cm'), 'Normalizes variable prefix and units during equivalence checks');

  const linearCheckGood = verifyEmbeddedSimpleMath('Solve for x: 2x + 5 = 13', 'x = 4');
  assert(linearCheckGood.checked && linearCheckGood.valid, 'Detects valid linear equation solution (2x+5=13 -> 4)');

  const linearCheckBad = verifyEmbeddedSimpleMath('Solve for x: 3x - 6 = 12', '4');
  assert(
    linearCheckBad.checked && !linearCheckBad.valid && linearCheckBad.expectedValue === '6',
    'Catches wrong math answer key and computes true expected value (6)'
  );

  // ------------------------------------------------------------------
  // 5. Question Quality Assurance Service (Auto-Repair & Filtering)
  // ------------------------------------------------------------------
  const sampleQuestions: Question[] = [
    {
      id: 1,
      type: 'open_explanation',
      question_style: 'mathematical',
      topic: 'Linear Algebra',
      question: 'Solve for x: 3x - 6 = 12',
      correct_answer: '4', // Deliberately wrong! Should be auto-repaired to 6
      explanation: 'Add 6 to both sides to get 3x = 18, then divide by 3.',
      gamified_feedback: { success_quote: 'Nice!', hint: 'Isolate 3x first.' },
    },
    {
      id: 2,
      type: 'multiple_choice',
      question_style: 'true_false',
      topic: 'Cell Biology',
      question: 'Chloroplasts are the primary organelles responsible for photosynthesis in green plant leaves.',
      correct_answer: 'true',
      explanation: 'Chloroplasts contain chlorophyll pigments that capture light energy for sugar synthesis.',
      gamified_feedback: { success_quote: 'Spot on!', hint: 'Think of green pigment.' },
    },
    {
      id: 3,
      type: 'multiple_choice',
      question_style: 'multiple_choice',
      topic: 'Bad Item',
      question: 'Short?', // Too short + broken duplicate options + missing answer match -> rejected
      options: ['A', 'A'],
      correct_answer: 'Z',
      explanation: 'No',
      gamified_feedback: { success_quote: 'Done', hint: '' },
    },
  ];

  const primaryContext: AcademicProfile = {
    stage: 'secondary',
    subLevel: 'jss2',
    subLevelLabel: 'JSS2',
    country: 'Nigeria',
    curriculum: 'NERDC',
    examSystem: 'BECE',
    isConfigured: true,
  };

  const leakWarningReport = runLocalQuestionSanityChecks(
    {
      id: 99,
      type: 'open_explanation',
      question: 'Derive the Hamiltonian eigenvalue spectrum for a coupled oscillator.',
      correct_answer: 'H|psi>=E|psi>',
      explanation: 'Using Hilbert space operators.',
      gamified_feedback: { success_quote: 'Done', hint: 'Check operators' },
    },
    [],
    { stage: 'primary', subLevel: 'primary_5', subLevelLabel: 'Primary 5' }
  );
  assert(
    leakWarningReport.warnings.some((w) => w.includes('calibration boundary')),
    'Detects university/PhD vocabulary leaking into Primary 5 questions'
  );

  const qaResult = await qaAndVerifyQuizQuestions({
    questions: sampleQuestions,
    academicProfile: primaryContext,
    difficulty: 'Intermediate',
    subject: 'Mathematics',
    enableDeepAudit: false,
  });

  assert(qaResult.summary.repairedCount >= 2, 'QA service auto-repairs bad math key and normalizes True/False options');
  assert(qaResult.questions[0].correct_answer === '6', 'Repaired question 1 correct_answer becomes "6"');
  assert(
    Array.isArray(qaResult.questions[1].options) &&
      qaResult.questions[1].options[0] === 'True' &&
      qaResult.questions[1].options[1] === 'False',
    'True/False question options normalized to ["True", "False"]'
  );
  assert(qaResult.summary.rejectedCount === 1 && qaResult.questions.length === 2, 'Rejects fatally broken question while keeping verified ones');

  // ------------------------------------------------------------------
  // 6. Educational Image Engine Filtering & Categorization
  // ------------------------------------------------------------------
  assert(
    isUnacceptableOrWatermarkedImage('https://www.shutterstock.com/preview/heart.jpg', 'Heart diagram'),
    'Rejects watermarked Shutterstock stock images'
  );
  assert(
    isUnacceptableOrWatermarkedImage('https://images.unsplash.com/photo-1234', 'Random classroom'),
    'Rejects generic Unsplash stock photography clutter'
  );
  assert(
    !isUnacceptableOrWatermarkedImage(
      'https://upload.wikimedia.org/wikipedia/commons/e/e5/Diagram_of_human_heart.svg',
      'Human Heart Anatomy Diagram'
    ),
    'Accepts clean Wikimedia Commons educational diagram URLs'
  );
  assert(
    classifyEducationalImageCategory('Cross section of a plant chloroplast with thylakoid stacks', 'Biology') ===
      'biological_illustration',
    'Categorizes chloroplast structure as biological_illustration'
  );
  assert(
    classifyEducationalImageCategory('Map of tectonic plate boundaries along the Pacific Ring of Fire', 'Geography') ===
      'geographical_map',
    'Categorizes tectonic plates query as geographical_map'
  );

  const honestNullImg = await resolveDirectQuestionImage(
    'algebra equation',
    'Solve for x: 2x + 3 = 11',
    'Linear Equations Quiz'
  );
  assert(
    honestNullImg === null,
    'Honest Null Policy: skips/returns null for abstract equations rather than injecting stock clutter'
  );

  // ------------------------------------------------------------------
  // 7. Personal Learning Intelligence: Temporary Slip vs Conceptual Gap
  // ------------------------------------------------------------------
  let lp = createEmptyPersonalLearningProfile(primaryContext);
  // Simulate 4 accurate answers building high mastery on "Linear Equations"
  lp = recordQuizOutcomesToPersonalProfile(
    [
      { topic: 'Linear Equations', subject: 'Mathematics', question: 'Solve 2x=6', userAnswer: '3', correctAnswer: '3', isCorrect: true },
      { topic: 'Linear Equations', subject: 'Mathematics', question: 'Solve x+4=9', userAnswer: '5', correctAnswer: '5', isCorrect: true },
      { topic: 'Linear Equations', subject: 'Mathematics', question: 'Solve 3x=12', userAnswer: '4', correctAnswer: '4', isCorrect: true },
      { topic: 'Linear Equations', subject: 'Mathematics', question: 'Solve x-2=7', userAnswer: '9', correctAnswer: '9', isCorrect: true },
    ],
    lp
  );

  const keyLin = 'mathematics::linear equations';
  assert(lp.topicStates[keyLin].masteryStatus === 'mastered', 'Reaches mastered status after consistent accurate Linear Equations attempts');

  // Now simulate ONE isolated miss on Linear Equations -> must classify as temporary_slip!
  const nextErrClass = classifyErrorPattern(lp.topicStates[keyLin], false);
  assert(nextErrClass === 'temporary_slip', 'Classifies isolated miss on well-mastered topic as temporary_slip');

  lp = recordQuizOutcomesToPersonalProfile(
    [
      { topic: 'Linear Equations', subject: 'Mathematics', question: 'Solve 5x=25', userAnswer: '6', correctAnswer: '5', isCorrect: false },
      { topic: 'Electrolysis', subject: 'Chemistry', question: 'Cathode reaction?', userAnswer: 'Oxidation', correctAnswer: 'Reduction', isCorrect: false },
      { topic: 'Electrolysis', subject: 'Chemistry', question: 'Anode ion migration?', userAnswer: 'Cations', correctAnswer: 'Anions', isCorrect: false },
    ],
    lp
  );

  assert(!lp.areasOfDifficulty.includes('Linear Equations'), 'Does NOT label Linear Equations an area of difficulty after 1 isolated slip');
  assert(lp.areasOfDifficulty.includes('Electrolysis'), 'Correctly identifies repeated misses in Electrolysis as persistent conceptual difficulty');
  assert(
    lp.previousMistakes.some((m) => m.topic === 'Linear Equations' && m.classification === 'temporary_slip'),
    'Logs isolated slip classification metadata in mistake history'
  );

  // ------------------------------------------------------------------
  // 8. Honest Error Guarantee (Zero Fabricated Quizzes or Tutor Replies without API key)
  // ------------------------------------------------------------------
  const prevApiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    let quizThrew = false;
    try {
      await generateQuizFromAI({
        inputText: 'Photosynthesis',
        persona: 'Student',
        questionTypes: ['multiple_choice'],
        difficulty: 'Intermediate',
        questionCount: 3,
      });
    } catch (err) {
      quizThrew = /GEMINI_API_KEY/i.test((err as Error).message);
    }
    assert(quizThrew, 'generateQuizFromAI throws honest configuration error instead of returning fabricated quiz when GEMINI_API_KEY is absent');

    let tutorThrew = false;
    try {
      await askTutorAI({ userQuery: 'Explain mitosis', persona: 'Student' });
    } catch (err) {
      tutorThrew = /GEMINI_API_KEY/i.test((err as Error).message);
    }
    assert(tutorThrew, 'askTutorAI throws honest configuration error instead of returning mock tutor reply when GEMINI_API_KEY is absent');
  } finally {
    if (prevApiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevApiKey;
    }
  }

  return { passed, failed };
}
