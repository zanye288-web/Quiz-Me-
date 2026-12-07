import {
  AcademicCalibrationProfile,
  AcademicProfile,
  DifficultyTier,
  QuestionVerificationReport,
} from '../types/academicProfile';
import {
  DIFFICULTY_TIER_CATALOG,
  getSubLevelMeta,
  getSubjectSpecialization,
} from '../data/academicCatalog';
import { DifficultyType, Question } from '../types/quiz';

export function normalizeDifficultyTier(raw?: string | null): DifficultyTier {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'beginner') return 'Beginner';
  if (val === 'easy') return 'Easy';
  if (val === 'intermediate' || val === 'medium') return 'Intermediate';
  if (val === 'advanced' || val === 'hard') return 'Advanced';
  if (val === 'expert' || val === 'master') return 'Expert';
  return 'Intermediate';
}

export function createDefaultAcademicProfile(): AcademicProfile {
  const sub = getSubLevelMeta('ss3');
  return {
    stage: sub.stage,
    subLevel: sub.id,
    subLevelLabel: sub.label,
    country: 'International / Global',
    curriculum: 'General International Academic Standard',
    examSystem: 'General Classroom / Continuous Assessment',
    preferredSubjects: ['Mathematics', 'Biology', 'Physics'],
    isConfigured: false,
  };
}

/**
 * Dynamically calibrates vocabulary, sentence complexity, explanation depth,
 * mathematical rigor, terminology, analogies, prior knowledge, assessment standards,
 * and teaching pace based on Academic Profile + Relative Difficulty + Subject.
 */
export function buildAcademicCalibrationProfile(
  academicProfile?: Partial<AcademicProfile> | null,
  difficulty?: DifficultyTier | DifficultyType | string,
  subject?: string
): AcademicCalibrationProfile {
  const subMeta = getSubLevelMeta(academicProfile?.subLevel || 'ss3');
  const stage = academicProfile?.stage || subMeta.stage;
  const relDiff = normalizeDifficultyTier(difficulty);
  const spec = getSubjectSpecialization(subject);
  const rank = subMeta.complexityRank; // 1 .. 10

  let vocabularyTier = 'Clear standard academic vocabulary with brief definitions for technical terms';
  let sentenceComplexity = 'Balanced compound sentences (12–20 words)';
  let explanationDepth = 'Conceptual mechanism plus concrete step-by-step rationale';
  let mathematicalRigor = 'Multi-step algebra, ratios, and standard formulas';
  let scientificTerminology = 'Standard syllabus terminology with brief contextual cues';
  let questionComplexity = '2-step analytical and application reasoning';
  let analogyStyle = 'Everyday real-world analogies and relatable student scenarios';
  let expectedPriorKnowledge = 'Foundational literacy and preceding-grade numeracy';
  let assessmentStandard = 'Standard school/examination rubric with clear marking steps';
  let teachingPace = 'Steady scaffolded pacing with quick checks';

  if (rank <= 1.8) {
    // Early Education
    vocabularyTier = 'Simple concrete everyday words (max 1 new word introduced carefully with a picture/example)';
    sentenceComplexity = 'Very short, joyful 5–10 word sentences';
    explanationDepth = 'Direct visual and sensory discovery ("Look, count, compare") without abstract theory';
    mathematicalRigor = 'Counting 1–20, comparing sizes/shapes, simple single-digit addition';
    scientificTerminology = 'Everyday nature words (sunlight, leaf, water, push, pull) — no dense Latin or chemical formulas';
    questionComplexity = `Immediate single-idea recognition calibrated to ${relDiff} Early Years readiness`;
    analogyStyle = 'Toys, animals, family snacks, playground play, and story characters';
    expectedPriorKnowledge = 'Basic spoken language and object recognition only';
    assessmentStandard = 'Gentle encouragement, celebratory feedback, zero intimidating jargon';
    teachingPace = 'Slow, playful, one tiny idea per prompt';
  } else if (rank <= 3.9) {
    // Primary Education
    vocabularyTier = 'Accessible primary-school English; define every subject keyword on first use';
    sentenceComplexity = 'Clear direct sentences (8–15 words), avoiding nested subordinate clauses';
    explanationDepth = 'Concrete cause-and-effect ("What happens and why") with guided steps';
    mathematicalRigor = 'Whole numbers, fractions, decimals, percentages, and basic area/perimeter — NO formal calculus or abstract proofs';
    scientificTerminology = 'Core primary science terms (e.g., chlorophyll, evaporation, habitat, magnet) without university biochemistry';
    questionComplexity = `Primary-appropriate ${relDiff} challenge (even Expert means clever primary puzzle, never secondary/university syllabus)`;
    analogyStyle = 'Schoolyard examples, kitchen experiments, bicycles, plants, and coins';
    expectedPriorKnowledge = `Prior primary numeracy and reading comprehension (${subMeta.shortLabel})`;
    assessmentStandard = 'Clear comprehension checks, unit labels, and supportive error correction';
    teachingPace = 'Structured micro-steps with immediate positive reinforcement';
  } else if (rank <= 5.2) {
    // Junior Secondary / Middle School
    vocabularyTier = 'Intermediate academic vocabulary with explicit definitions for newly introduced discipline terms';
    sentenceComplexity = 'Structured multi-clause analytical sentences (12–20 words)';
    explanationDepth = 'Process mechanisms, introductory symbolic models, and worked examples';
    mathematicalRigor = 'Signed integers, linear equations, basic geometry/ratios, introductory variables';
    scientificTerminology = 'Core secondary terminology (e.g., organelle, covalent bond preview, velocity vs speed, word equations)';
    questionComplexity = `Junior Secondary ${relDiff}: multi-step logic & application without Senior/Uni formalism`;
    analogyStyle = 'Everyday technology, sports physics, city maps, and balanced scales';
    expectedPriorKnowledge = 'Complete Primary arithmetic and foundational general science';
    assessmentStandard = 'Checkpoint / BECE / Middle-school rubric precision (state rule, show working, unit check)';
    teachingPace = 'Moderate pace linking concrete intuition to symbolic rules';
  } else if (rank <= 7.3) {
    // Senior Secondary / IGCSE / GCSE / WAEC / A-Level
    vocabularyTier = 'Formal examination-grade academic terminology and board command words (State, Explain, Derive, Evaluate)';
    sentenceComplexity = 'Precise formal academic prose capable of distinguishing nuanced causes & conditions';
    explanationDepth = 'Full mechanism, governing equations, assumptions, limitations, and marking-scheme keywords';
    mathematicalRigor =
      rank >= 7.0
        ? 'A-Level quantitative rigor: differential/integral calculus, logs, vectors, mechanics, statistical tests'
        : 'Quadratic/simultaneous equations, trigonometry, logarithms, stoichiometry, kinematics formulas';
    scientificTerminology = 'Full syllabus IUPAC/SI/biological nomenclature expected by examiners';
    questionComplexity = `${subMeta.shortLabel} ${relDiff}: multi-step quantitative/analytical synthesis & misconception traps`;
    analogyStyle = 'Laboratory apparatus, industrial processes, engineering systems, historical primary sources';
    expectedPriorKnowledge = 'Junior Secondary algebra, atomic structure, cellular foundations, analytical reading';
    assessmentStandard = `Official ${academicProfile?.examSystem || 'Senior Secondary'} marking scheme (M1 method, A1 accuracy, evaluation marks)`;
    teachingPace = 'Focused exam-ready rigor with targeted misconception diagnostics';
  } else if (rank <= 9.1) {
    // Undergraduate
    vocabularyTier = 'Discipline-specific university scholarly terminology without oversimplifying core constructs';
    sentenceComplexity = 'Dense, precise academic syntax suited for undergraduate lectures and textbooks';
    explanationDepth = 'First-principles derivations, formal models, boundary conditions, and empirical evidence';
    mathematicalRigor = 'Multivariable calculus, linear algebra, differential equations, statistical inference, formal proofs';
    scientificTerminology = 'Full university technical nomenclature, biochemical/thermodynamic/computational formalism';
    questionComplexity = `Undergraduate (${subMeta.shortLabel}) ${relDiff}: system synthesis, edge cases, formal reasoning`;
    analogyStyle = 'Research instrumentation, computational models, mathematical invariants, clinical/engineering cases';
    expectedPriorKnowledge = 'Completed High School / A-Level prerequisites in mathematics and core discipline';
    assessmentStandard = 'University honours examination standards requiring rigorous justification and boundary analysis';
    teachingPace = 'Concise, intellectually demanding, assuming independent analytical maturity';
  } else {
    // Postgraduate
    vocabularyTier = 'Expert research-level academic register, epistemological precision, and frontier terminology';
    sentenceComplexity = 'Journal-grade scholarly discourse handling nuanced caveats and competing frameworks';
    explanationDepth = 'Formal proofs, methodological critique, current literature debates, and open constraints';
    mathematicalRigor = 'Advanced stochastic, tensor, optimization, or domain-native formal mathematical frameworks';
    scientificTerminology = 'Specialist peer-reviewed terminology without hand-holding on undergraduate basics';
    questionComplexity = `Postgraduate (${subMeta.shortLabel}) ${relDiff}: critical synthesis, experimental design, frontier ambiguity`;
    analogyStyle = 'Cross-domain theoretical isomorphism and empirical research paradigms';
    expectedPriorKnowledge = 'Full undergraduate major/degree mastery in the subject';
    assessmentStandard = 'Doctoral seminar / peer-review evaluation standard';
    teachingPace = 'Direct, dense, peer-scholarly rigor';
  }

  return {
    stage,
    subLevel: subMeta.id,
    subLevelLabel: academicProfile?.subLevelLabel || subMeta.label,
    country: academicProfile?.country || 'International / Global',
    curriculum: academicProfile?.curriculum || 'General International Academic Standard',
    examSystem: academicProfile?.examSystem || 'General Classroom / Continuous Assessment',
    relativeDifficulty: relDiff,
    subject: spec.label,
    typicalAgeRange: subMeta.ageRange,
    vocabularyTier,
    sentenceComplexity,
    explanationDepth,
    mathematicalRigor,
    scientificTerminology,
    questionComplexity,
    analogyStyle,
    expectedPriorKnowledge,
    assessmentStandard,
    teachingPace,
  };
}

/**
 * Compact, reusable prompt directive injected into Quiz Generator, AI Tutor, QA Auditor, and Examiner.
 */
export function buildLevelSubjectInstructionBlock(
  academicProfile?: Partial<AcademicProfile> | null,
  difficulty?: DifficultyTier | DifficultyType | string,
  subject?: string
): string {
  const cal = buildAcademicCalibrationProfile(academicProfile, difficulty, subject);
  const spec = getSubjectSpecialization(subject);
  const diffMeta = DIFFICULTY_TIER_CATALOG.find((d) => d.id === cal.relativeDifficulty);

  return `[ACADEMIC INTELLIGENCE CALIBRATION]
- Student Stage & Level: ${cal.subLevelLabel} (${cal.typicalAgeRange})
- Country / Curriculum / Exam System: ${cal.country} | ${cal.curriculum} | ${cal.examSystem}
- Relative Difficulty: ${cal.relativeDifficulty} (${diffMeta?.calibrationNote || ''})
- Subject Focus: ${cal.subject}
- Vocabulary & Sentence Style: ${cal.vocabularyTier}. ${cal.sentenceComplexity}.
- Depth & Math Rigor: ${cal.explanationDepth}. Math: ${cal.mathematicalRigor}.
- Scientific/Academic Terminology: ${cal.scientificTerminology}.
- Analogies & Prior Knowledge: ${cal.analogyStyle}. Expected prior knowledge: ${cal.expectedPriorKnowledge}.
- Subject Pedagogy Rules (${spec.label}): ${spec.pedagogyRules} Notation: ${spec.notationAndTerminology}.
- CRITICAL BOUNDARY: Relative difficulty "${cal.relativeDifficulty}" MUST stay strictly inside the ${cal.subLevelLabel} cognitive boundary. Never jump to university depth for Primary/JSS, and never oversimplify for Undergraduate/Postgraduate.`;
}

/**
 * Safe deterministic recursive-descent mathematical expression evaluator (no eval / Function).
 * Supports +, -, *, /, ^, parentheses, percentages, and common math helpers.
 */
export function evaluateSafeMathExpression(exprRaw: string): number | null {
  try {
    let expr = String(exprRaw || '')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/\*\*/g, '^')
      .replace(/,/g, '')
      .replace(/\s+/g, '');

    if (!expr || !/^[0-9+\-*/^().%]+$/.test(expr)) {
      return null;
    }

    // Replace trailing % on numbers e.g. 25% -> (25/100)
    expr = expr.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');

    let pos = 0;
    const peek = () => expr[pos];
    const consume = () => expr[pos++];

    const parseExpression = (): number => {
      let val = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = consume();
        const right = parseTerm();
        val = op === '+' ? val + right : val - right;
      }
      return val;
    };

    const parseTerm = (): number => {
      let val = parsePower();
      while (peek() === '*' || peek() === '/') {
        const op = consume();
        const right = parsePower();
        if (op === '/') {
          if (Math.abs(right) < 1e-12) throw new Error('Division by zero');
          val /= right;
        } else {
          val *= right;
        }
      }
      return val;
    };

    const parsePower = (): number => {
      let base = parseUnary();
      if (peek() === '^') {
        consume();
        const exp = parsePower();
        base = Math.pow(base, exp);
      }
      return base;
    };

    const parseUnary = (): number => {
      if (peek() === '-') {
        consume();
        return -parseUnary();
      }
      if (peek() === '+') {
        consume();
        return parseUnary();
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
      if (peek() === '(') {
        consume();
        const val = parseExpression();
        if (peek() !== ')') throw new Error('Unmatched paren');
        consume();
        return val;
      }
      const start = pos;
      let dotCount = 0;
      while (pos < expr.length && (/[0-9]/.test(expr[pos]) || expr[pos] === '.')) {
        if (expr[pos] === '.') dotCount++;
        if (dotCount > 1) throw new Error('Invalid float');
        pos++;
      }
      if (start === pos) throw new Error('Unexpected token');
      return Number(expr.slice(start, pos));
    };

    const result = parseExpression();
    if (pos !== expr.length || !Number.isFinite(result)) return null;
    return Math.round(result * 1e9) / 1e9;
  } catch {
    return null;
  }
}

/**
 * Checks if two student/answer-key numerical representations are mathematically equivalent
 * (e.g. "0.5" vs "1/2" vs "50%" or "x = 4" vs "4").
 */
export function areMathAnswersEquivalent(studentRaw: string, keyRaw: string, tolerance = 1e-3): boolean {
  const clean = (s: string) =>
    String(s || '')
      .trim()
      .toLowerCase()
      .replace(/^[a-z]\s*=\s*/i, '') // x = 5 -> 5
      .replace(/\s*(cm|m|km|kg|g|s|ms|n|j|w|v|a|hz|%|degrees?|deg|°)\s*$/i, '')
      .trim();

  const aStr = clean(studentRaw);
  const bStr = clean(keyRaw);
  if (!aStr || !bStr) return false;
  if (aStr === bStr) return true;

  const aVal = evaluateSafeMathExpression(aStr);
  const bVal = evaluateSafeMathExpression(bStr);
  if (aVal !== null && bVal !== null) {
    return Math.abs(aVal - bVal) <= tolerance * Math.max(1, Math.abs(bVal));
  }
  return false;
}

/**
 * Deterministic verification for simple linear/arithmetic equations embedded in question stems
 * (e.g., "Solve for x: 2x + 5 = 13" or "What is (3 * 8) + 4?").
 */
export function verifyEmbeddedSimpleMath(
  questionText: string,
  correctAnswer: string
): { checked: boolean; valid: boolean; expectedValue?: string; note?: string } {
  const text = String(questionText || '');

  // Pattern 1: Solve linear equation "ax + b = c" or "ax - b = c"
  const linearMatch = text.match(/([+-]?\d+(?:\.\d+)?)\s*([a-z])\s*([+-])\s*(\d+(?:\.\d+)?)\s*=\s*([+-]?\d+(?:\.\d+)?)/i);
  if (linearMatch) {
    const a = Number(linearMatch[1]);
    const op = linearMatch[3];
    const b = Number(linearMatch[4]) * (op === '-' ? -1 : 1);
    const c = Number(linearMatch[5]);
    if (Number.isFinite(a) && Math.abs(a) > 1e-9 && Number.isFinite(b) && Number.isFinite(c)) {
      const expected = Math.round(((c - b) / a) * 1e6) / 1e6;
      const keyMatches = areMathAnswersEquivalent(correctAnswer, String(expected));
      return {
        checked: true,
        valid: keyMatches,
        expectedValue: String(expected),
        note: keyMatches
          ? `Linear equation solution ${linearMatch[2]} = ${expected} verified.`
          : `Mismatch: linear equation ${linearMatch[0]} solves to ${expected}, not "${correctAnswer}".`,
      };
    }
  }

  // Pattern 1b: Solve unit-coefficient linear equations "x + b = c", "b + x = c", or "ax = c"
  const unitVarLeftMatch = text.match(/(?:^|[\s:])([a-z])\s*([+-])\s*(\d+(?:\.\d+)?)\s*=\s*([+-]?\d+(?:\.\d+)?)/i);
  if (unitVarLeftMatch) {
    const varName = unitVarLeftMatch[1];
    const b = Number(unitVarLeftMatch[3]) * (unitVarLeftMatch[2] === '-' ? -1 : 1);
    const c = Number(unitVarLeftMatch[4]);
    if (Number.isFinite(b) && Number.isFinite(c)) {
      const expected = Math.round((c - b) * 1e6) / 1e6;
      const keyMatches = areMathAnswersEquivalent(correctAnswer, String(expected));
      return {
        checked: true,
        valid: keyMatches,
        expectedValue: String(expected),
        note: keyMatches
          ? `Linear equation solution ${varName} = ${expected} verified.`
          : `Mismatch: ${unitVarLeftMatch[0].trim()} solves to ${expected}, not "${correctAnswer}".`,
      };
    }
  }

  const numPlusVarMatch = text.match(/(\d+(?:\.\d+)?)\s*([+-])\s*([a-z])\s*=\s*([+-]?\d+(?:\.\d+)?)/i);
  if (numPlusVarMatch) {
    const b = Number(numPlusVarMatch[1]);
    const sign = numPlusVarMatch[2] === '-' ? -1 : 1;
    const varName = numPlusVarMatch[3];
    const c = Number(numPlusVarMatch[4]);
    if (Number.isFinite(b) && Number.isFinite(c)) {
      const expected = Math.round(((c - b) / sign) * 1e6) / 1e6;
      const keyMatches = areMathAnswersEquivalent(correctAnswer, String(expected));
      return {
        checked: true,
        valid: keyMatches,
        expectedValue: String(expected),
        note: keyMatches
          ? `Linear equation solution ${varName} = ${expected} verified.`
          : `Mismatch: ${numPlusVarMatch[0]} solves to ${expected}, not "${correctAnswer}".`,
      };
    }
  }

  const simpleCoeffMatch = text.match(/(?:^|[\s:])([+-]?\d+(?:\.\d+)?)\s*([a-z])\s*=\s*([+-]?\d+(?:\.\d+)?)(?:[.?,\s]|$)/i);
  if (simpleCoeffMatch) {
    const a = Number(simpleCoeffMatch[1]);
    const varName = simpleCoeffMatch[2];
    const c = Number(simpleCoeffMatch[3]);
    if (Number.isFinite(a) && Math.abs(a) > 1e-9 && Number.isFinite(c)) {
      const expected = Math.round((c / a) * 1e6) / 1e6;
      const keyMatches = areMathAnswersEquivalent(correctAnswer, String(expected));
      return {
        checked: true,
        valid: keyMatches,
        expectedValue: String(expected),
        note: keyMatches
          ? `Linear equation solution ${varName} = ${expected} verified.`
          : `Mismatch: ${simpleCoeffMatch[0].trim()} solves to ${expected}, not "${correctAnswer}".`,
      };
    }
  }

  // Pattern 2: Direct arithmetic expression inside question, e.g. "Calculate 15 * 4 + 8"
  const exprMatch = text.match(/(?:what is|calculate|evaluate|simplify|find the value of)\s+([0-9+\-*/^().%\s×÷−]{3,35})/i);
  if (exprMatch) {
    const candidateExpr = exprMatch[1].replace(/[?.,;:]+$/, '').trim();
    const val = evaluateSafeMathExpression(candidateExpr);
    if (val !== null) {
      const keyMatches = areMathAnswersEquivalent(correctAnswer, String(val));
      return {
        checked: true,
        valid: keyMatches,
        expectedValue: String(val),
        note: keyMatches
          ? `Expression ${candidateExpr} = ${val} verified.`
          : `Mismatch: ${candidateExpr} evaluates to ${val}, not "${correctAnswer}".`,
      };
    }
  }

  return { checked: false, valid: true };
}

/**
 * Local structural & sanity verification pass over generated questions before displaying to students.
 */
export function runLocalQuestionSanityChecks(
  question: Question,
  allQuestions: Question[] = [],
  academicProfile?: Partial<AcademicProfile> | null
): QuestionVerificationReport {
  const warnings: string[] = [];
  const checksPassed: string[] = [];

  const qText = String(question.question || '').trim();
  const ans = String(question.correct_answer || '').trim();
  const exp = String(question.explanation || '').trim();

  if (qText.length < 8) {
    warnings.push('Question stem is too short or incomplete.');
  } else {
    checksPassed.push('Clear non-empty question stem');
  }

  if (!ans) {
    warnings.push('Missing verified answer key.');
  } else {
    checksPassed.push('Answer key present');
  }

  if (exp.length < 15) {
    warnings.push('Explanation is missing or too thin.');
  } else {
    checksPassed.push('Explanation supports rationale');
  }

  // Duplicate check across batch
  const normStem = qText.toLowerCase().replace(/[^a-z0-9]/g, '');
  const dupCount = allQuestions.filter(
    (other) => other.id !== question.id && String(other.question || '').toLowerCase().replace(/[^a-z0-9]/g, '') === normStem
  ).length;
  if (dupCount > 0) {
    warnings.push('Duplicate or near-duplicate question stem detected in batch.');
  } else {
    checksPassed.push('Distinct from sibling questions');
  }

  // Option checks for MCQ & True/False
  const style = question.question_style || question.type;
  if (style === 'multiple_choice' || style === 'true_false' || (Array.isArray(question.options) && question.options.length > 0)) {
    const opts = Array.isArray(question.options) ? question.options.map((o) => String(o).trim()).filter(Boolean) : [];
    if (opts.length < 2) {
      warnings.push('Choice question has fewer than 2 valid options.');
    } else {
      const uniqueOpts = new Set(opts.map((o) => o.toLowerCase()));
      if (uniqueOpts.size !== opts.length) {
        warnings.push('Duplicate options detected.');
      } else {
        checksPassed.push('All options are unique');
      }
      const exactMatchCount = opts.filter((o) => o.toLowerCase() === ans.toLowerCase()).length;
      if (exactMatchCount === 0) {
        warnings.push('Correct answer does not match any listed option.');
      } else if (exactMatchCount > 1) {
        warnings.push('Multiple options match correct_answer.');
      } else {
        checksPassed.push('Single unambiguous correct option');
      }
    }
  }

  // Deterministic math verification
  const mathCheck = verifyEmbeddedSimpleMath(qText, ans);
  let mathVerified = false;
  if (mathCheck.checked) {
    if (!mathCheck.valid) {
      warnings.push(mathCheck.note || 'Mathematical verification mismatch.');
    } else {
      mathVerified = true;
      checksPassed.push(mathCheck.note || 'Deterministic math check passed');
    }
  }

  // Academic level sanity heuristic: avoid graduate formalism leaking into early/primary tiers
  const sub = getSubLevelMeta(academicProfile?.subLevel);
  if (sub.complexityRank <= 3.9 && /\b(eigenvalue|lagrangian|hamiltonian|stoichiometry|thermodynamic entropy|differential equation)\b/i.test(qText)) {
    warnings.push(`Vocabulary exceeds ${sub.label} calibration boundary.`);
  }

  const score = Math.max(0, Math.min(100, 100 - warnings.length * 25));

  return {
    verified: warnings.length === 0,
    mathVerified,
    qaScore: score,
    checksPassed,
    warnings,
  };
}
