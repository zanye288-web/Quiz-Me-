import type {
  AccuracyVerificationStatus,
  AmbiguityAnalysisResult,
  BatchQualityAuditContext,
  BatchQualitySummary,
  BloomsTaxonomyLevel,
  CurriculumAlignmentResult,
  DeepFactCheckAIItemResult,
  DifficultyValidationResult,
  DistractorAnalysisResult,
  DuplicateMeaningMatch,
  ExplanationQualityResult,
  OutdatedInfoResult,
  QualityDimensionBreakdown,
  QualityFinding,
  QuestionQualityAssessment,
  QuestionQualityAssessment as AssessmentType,
  QualityVerificationQuestionInput,
  SuggestedQuestionCorrection,
  VerificationHistoryEntry,
} from '../types/questionQuality';
import type { DifficultyTier } from '../types/academicProfile';
import { getSubLevelMeta } from '../data/academicCatalog';
import {
  areMathAnswersEquivalent,
  normalizeDifficultyTier,
  verifyEmbeddedSimpleMath,
} from './academicCalibration';
import {
  computeTokenSimilarity,
  normalizeQuestionText,
} from './questionBankEngine';

export const PHASE15_HISTORY_STORAGE_KEY = 'quizme_phase15_verification_history_v1';
export const PHASE15_CUSTOM_BANK_STORAGE_KEY = 'quizme_phase15_custom_audit_bank_v1';

const SYNONYM_CANONICAL_MAP: Record<string, string> = {
  produce: 'produce',
  produces: 'produce',
  producing: 'produce',
  produced: 'produce',
  generate: 'produce',
  generates: 'produce',
  generating: 'produce',
  generated: 'produce',
  synthesize: 'produce',
  synthesizes: 'produce',
  synthesizing: 'produce',
  synthesise: 'produce',
  synthesises: 'produce',
  create: 'produce',
  creates: 'produce',
  make: 'produce',
  makes: 'produce',
  organelle: 'organelle',
  organelles: 'organelle',
  structure: 'organelle',
  compartment: 'organelle',
  cellular: 'cell',
  cell: 'cell',
  cells: 'cell',
  mitochondrion: 'mitochondria',
  mitochondria: 'mitochondria',
  compute: 'calculate',
  calculate: 'calculate',
  calculates: 'calculate',
  evaluate: 'calculate',
  determine: 'calculate',
  solve: 'calculate',
  velocity: 'velocity',
  speed: 'velocity',
  primary: 'primary',
  primarily: 'primary',
  main: 'primary',
  mainly: 'primary',
  chief: 'primary',
  responsible: 'role',
  function: 'role',
  equation: 'equation',
  formula: 'equation',
  respiration: 'respiration',
  respire: 'respiration',
  aerobic: 'aerobic',
};

const SEMANTIC_STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'was',
  'were',
  'of',
  'in',
  'on',
  'to',
  'for',
  'via',
  'by',
  'through',
  'during',
  'using',
  'with',
  'from',
  'and',
  'or',
  'which',
  'what',
  'who',
  'where',
  'when',
  'why',
  'how',
  'that',
  'this',
  'these',
  'those',
  'does',
  'do',
  'following',
  'correctly',
  'most',
  'best',
  'about',
]);

function canonicalizeSemanticTokens(text: string): string[] {
  const words = normalizeQuestionText(text).split(' ').filter(Boolean);
  const tokens: string[] = [];
  for (const w of words) {
    if (w.length <= 1 || SEMANTIC_STOP_WORDS.has(w)) continue;
    const mapped = SYNONYM_CANONICAL_MAP[w] || (w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w);
    if (!SEMANTIC_STOP_WORDS.has(mapped)) {
      tokens.push(mapped);
    }
  }
  return tokens;
}

function arePercentageOrNumericEquivalent(aRaw: string, bRaw: string): boolean {
  const a = String(aRaw || '').trim();
  const b = String(bRaw || '').trim();
  if (!a || !b) return false;
  if (a.toLowerCase() === b.toLowerCase()) return true;
  if (areMathAnswersEquivalent(a, b)) return true;

  const parsePctOrNumber = (val: string): number | null => {
    const cleaned = val.replace(/,/g, '').trim();
    if (/^[+-]?\d+(?:\.\d+)?%$/.test(cleaned)) {
      return Number(cleaned.slice(0, -1)) / 100;
    }
    if (/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) {
      return Number(cleaned);
    }
    const frac = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)$/);
    if (frac && Math.abs(Number(frac[2])) > 1e-9) {
      return Number(frac[1]) / Number(frac[2]);
    }
    return null;
  };

  const na = parsePctOrNumber(a);
  const nb = parsePctOrNumber(b);
  if (na !== null && nb !== null) {
    return Math.abs(na - nb) < 1e-5;
  }
  return false;
}

/**
 * 1 & 2. Factual Verification & Answer Accuracy Check.
 * Epistemic Rule: Never claim an answer is verified unless established deterministically or via high-confidence AI grounding.
 */
export function analyzeFactualAndAnswerAccuracy(
  item: QualityVerificationQuestionInput
): {
  status: AccuracyVerificationStatus;
  confidencePct: number;
  summary: string;
  evidence: string[];
  findings: QualityFinding[];
  suggestedCorrectAnswer?: string;
} {
  const qText = String(item.question || '').trim();
  const ans = String(item.correctAnswer || '').trim();
  const exp = String(item.explanation || '').trim();
  const options = Array.isArray(item.options) ? item.options.map((o) => String(o).trim()).filter(Boolean) : [];
  const findings: QualityFinding[] = [];
  const evidence: string[] = [];

  if (!ans) {
    findings.push({
      id: `acc_missing_${item.id}`,
      category: 'answer_accuracy',
      severity: 'critical',
      title: 'Missing Reference Answer Key',
      detail: 'No stated correct answer was supplied, so correctness cannot be verified.',
      confidencePct: 98,
    });
    return {
      status: 'refuted',
      confidencePct: 98,
      summary: 'Rejected: reference correct answer is empty.',
      evidence,
      findings,
    };
  }

  // Deterministic math solver check
  const mathCheck = verifyEmbeddedSimpleMath(qText, ans);
  if (mathCheck.checked) {
    if (!mathCheck.valid) {
      findings.push({
        id: `acc_math_err_${item.id}`,
        category: 'answer_accuracy',
        severity: 'critical',
        title: 'Quantitative Answer Mismatch',
        detail:
          mathCheck.note ||
          `Symbolic evaluation yields "${mathCheck.expectedValue}", contradicting stated key "${ans}".`,
        evidence: mathCheck.note,
        confidencePct: 98,
      });
      return {
        status: 'refuted',
        confidencePct: 98,
        summary: mathCheck.note || `Stated key "${ans}" fails mathematical verification.`,
        evidence: mathCheck.note ? [mathCheck.note] : [],
        findings,
        suggestedCorrectAnswer: mathCheck.expectedValue,
      };
    }

    evidence.push(mathCheck.note || 'Verified by symbolic arithmetic/linear solver.');
  }

  // Option consistency for choice questions
  if (options.length > 0) {
    const exactOpt = options.find((o) => o.toLowerCase() === ans.toLowerCase());
    if (!exactOpt) {
      const equivOpt = options.find((o) => arePercentageOrNumericEquivalent(o, ans));
      if (equivOpt) {
        findings.push({
          id: `acc_opt_format_${item.id}`,
          category: 'answer_accuracy',
          severity: 'major',
          title: 'Answer Key Does Not Match Option Verbatim',
          detail: `Stated key "${ans}" matches "${equivOpt}" numerically/equivalently, but automated grading requires an exact option match.`,
          confidencePct: 92,
        });
        return {
          status: 'refuted',
          confidencePct: 92,
          summary: `Key formatting drift: "${ans}" should match option "${equivOpt}" verbatim.`,
          evidence,
          findings,
          suggestedCorrectAnswer: equivOpt,
        };
      }

      findings.push({
        id: `acc_opt_missing_${item.id}`,
        category: 'answer_accuracy',
        severity: 'critical',
        title: 'Correct Answer Absent from Options',
        detail: `Stated key "${ans}" does not appear in the provided options array.`,
        confidencePct: 96,
      });
      return {
        status: 'refuted',
        confidencePct: 96,
        summary: `Invalid MCQ key: "${ans}" is missing from options.`,
        evidence,
        findings,
      };
    }

    // Contradiction check against explanation (e.g., explanation explicitly names a distractor as correct)
    const expLower = exp.toLowerCase();
    for (const opt of options) {
      if (opt.toLowerCase() === ans.toLowerCase()) continue;
      if (opt.length >= 4) {
        const escaped = opt.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`correct answer is\\s+["']?${escaped}["']?`, 'i').test(expLower)) {
          findings.push({
            id: `acc_exp_contra_${item.id}`,
            category: 'answer_accuracy',
            severity: 'critical',
            title: 'Explanation Contradicts Answer Key',
            detail: `Explanation states the correct answer is "${opt}", conflicting with stated key "${ans}".`,
            confidencePct: 90,
          });
          return {
            status: 'refuted',
            confidencePct: 90,
            summary: `Contradiction detected between stated answer "${ans}" and explanation claiming "${opt}".`,
            evidence,
            findings,
            suggestedCorrectAnswer: opt,
          };
        }
      }
    }
  }

  if (mathCheck.checked && mathCheck.valid) {
    return {
      status: 'verified_deterministic',
      confidencePct: 96,
      summary: 'Verified deterministically by the symbolic math engine.',
      evidence,
      findings,
    };
  }

  // Strict epistemic honesty: if we cannot prove factual truth locally without AI grounding,
  // NEVER mark as verified.
  if (item.sourceCitation) {
    evidence.push(`Attributed citation: ${item.sourceCitation} (requires AI or human verification to establish).`);
  }
  findings.push({
    id: `fact_unestablished_${item.id}`,
    category: 'fact_check',
    severity: 'info',
    title: 'Factual Accuracy Not Yet Established',
    detail:
      'Local structural checks passed, but factual truth of non-numeric claims requires AI Grounded Fact-Check or human mark-scheme verification.',
    confidencePct: 35,
  });

  return {
    status: 'unestablished',
    confidencePct: 35,
    summary:
      'Accuracy unestablished locally — run AI Grounded Fact-Check or human review before marking verified.',
    evidence,
    findings,
  };
}

/**
 * 3. Ambiguous Question Detection.
 */
export function detectQuestionAmbiguity(
  item: QualityVerificationQuestionInput
): { result: AmbiguityAnalysisResult; findings: QualityFinding[] } {
  const qText = String(item.question || '').trim();
  const ans = String(item.correctAnswer || '').trim();
  const options = Array.isArray(item.options) ? item.options.map((o) => String(o).trim()).filter(Boolean) : [];
  const reasons: string[] = [];
  const findings: QualityFinding[] = [];

  let multipleCorrectCandidate = false;
  let hasDoubleNegative = false;
  let missingUnitOrConstraint = false;
  let vagueSubjectiveQualifier = false;

  // Check multiple options matching correctAnswer or numerically equivalent pairs
  if (options.length >= 2) {
    const matchingAns = options.filter((o) => arePercentageOrNumericEquivalent(o, ans));
    if (matchingAns.length > 1) {
      multipleCorrectCandidate = true;
      reasons.push(
        `Multiple options evaluate equivalently to the key (${matchingAns.join(' vs ')}).`
      );
      findings.push({
        id: `amb_multi_${item.id}`,
        category: 'ambiguity',
        severity: 'critical',
        title: 'Multiple Equivalent Correct Options',
        detail: `Options ${matchingAns.join(' and ')} are mathematically or textually equivalent, creating multiple defensible answers.`,
        confidencePct: 95,
      });
    } else {
      // Check if any two distinct options are numeric equivalents even if neither is the key
      for (let i = 0; i < options.length; i++) {
        for (let j = i + 1; j < options.length; j++) {
          if (arePercentageOrNumericEquivalent(options[i], options[j])) {
            multipleCorrectCandidate = true;
            reasons.push(
              `Ambiguous equivalent options detected: "${options[i]}" and "${options[j]}".`
            );
            findings.push({
              id: `amb_pair_${item.id}_${i}_${j}`,
              category: 'ambiguity',
              severity: 'major',
              title: 'Equivalent Choice Pair Detected',
              detail: `Choices "${options[i]}" and "${options[j]}" represent the same value.`,
              confidencePct: 92,
            });
          }
        }
      }
    }
  }

  // Double negative check
  if (
    /\b(not|never|no|cannot|isn't|aren't|doesn't|don't|without)\b[^.?!]{0,60}\b(not|never|except|least|false|incorrect|unable)\b/i.test(
      qText
    )
  ) {
    hasDoubleNegative = true;
    reasons.push('Double-negative phrasing increases cognitive confusion and reading misinterpretation.');
    findings.push({
      id: `amb_dneg_${item.id}`,
      category: 'ambiguity',
      severity: 'major',
      title: 'Double-Negative Phrasing',
      detail: 'Stem stacks multiple negation cues ("not / except / incorrect"). Rephrase positively for clarity.',
      confidencePct: 86,
    });
  }

  // Vague subjective qualifiers without explicit criterion
  if (
    qText.length < 75 &&
    /\b(best|better|good|bad|worst|usually|often|most important)\b/i.test(qText) &&
    !/\b(according to|in order to|primarily|defined by|recommended by|under standard)\b/i.test(qText)
  ) {
    vagueSubjectiveQualifier = true;
    reasons.push('Short stem relies on an unanchored subjective qualifier ("best / usually / most important") without an explicit evaluation criterion.');
    findings.push({
      id: `amb_vague_${item.id}`,
      category: 'ambiguity',
      severity: 'minor',
      title: 'Unanchored Subjective Qualifier',
      detail: 'Add an explicit criterion (e.g., "most energy-efficient", "according to standard definitions") so only one interpretation holds.',
      confidencePct: 74,
    });
  }

  // Unit ambiguity on open quantitative prompts or mixed unit options
  if (
    /\b(calculate|find|what is)\b.*\b(speed|velocity|force|mass|distance|area|volume|temperature|energy|power|voltage|current)\b/i.test(
      qText
    ) &&
    options.length === 0 &&
    !/\b(in\s+(m\/s|m|km|kg|g|n|j|w|v|a|°c|k|cm|s|seconds|minutes|hours|units))\b/i.test(qText) &&
    !/\d/.test(ans)
  ) {
    missingUnitOrConstraint = true;
    reasons.push('Quantitative prompt omits expected target unit or tolerance format for an open-ended answer.');
    findings.push({
      id: `amb_unit_${item.id}`,
      category: 'ambiguity',
      severity: 'minor',
      title: 'Missing Target Unit Specification',
      detail: 'Specify expected SI units (e.g., "in m/s" or "to 2 decimal places") to prevent unit ambiguity.',
      confidencePct: 78,
    });
  }

  let score = 100;
  if (multipleCorrectCandidate) score -= 45;
  if (hasDoubleNegative) score -= 24;
  if (vagueSubjectiveQualifier) score -= 16;
  if (missingUnitOrConstraint) score -= 12;
  score = Math.max(0, Math.min(100, score));

  return {
    result: {
      score,
      isAmbiguous: multipleCorrectCandidate || hasDoubleNegative || vagueSubjectiveQualifier || missingUnitOrConstraint,
      multipleCorrectCandidate,
      hasDoubleNegative,
      missingUnitOrConstraint,
      vagueSubjectiveQualifier,
      reasons,
    },
    findings,
  };
}

/**
 * 4. Duplicate Meaning Detection (semantic concept normalization + lexical overlap).
 */
export function computeMeaningSimilarity(
  a: Pick<QualityVerificationQuestionInput, 'question' | 'correctAnswer'>,
  b: Pick<QualityVerificationQuestionInput, 'question' | 'correctAnswer'>
): {
  meaningSimilarityPct: number;
  lexicalSimilarityPct: number;
  sameCorrectAnswer: boolean;
} {
  const lexical = computeTokenSimilarity(a.question, b.question);
  const tokA = canonicalizeSemanticTokens(a.question);
  const tokB = canonicalizeSemanticTokens(b.question);

  let semantic = 0;
  if (tokA.length > 0 && tokB.length > 0) {
    const setA = new Set(tokA);
    const setB = new Set(tokB);
    let overlap = 0;
    for (const t of setA) {
      if (setB.has(t)) overlap++;
    }
    const union = setA.size + setB.size - overlap;
    const dice = (2 * overlap) / (setA.size + setB.size);
    const jaccard = union > 0 ? overlap / union : 0;
    semantic = dice * 0.55 + jaccard * 0.45;
  }

  const sameCorrectAnswer =
    Boolean(a.correctAnswer && b.correctAnswer) &&
    (arePercentageOrNumericEquivalent(a.correctAnswer, b.correctAnswer) ||
      computeTokenSimilarity(a.correctAnswer, b.correctAnswer) >= 0.75);

  const combined = Math.min(
    1,
    semantic * 0.8 + lexical * 0.2 + (sameCorrectAnswer && semantic >= 0.48 ? 0.14 : 0)
  );

  return {
    meaningSimilarityPct: Math.round(combined * 100),
    lexicalSimilarityPct: Math.round(lexical * 100),
    sameCorrectAnswer,
  };
}

export function detectDuplicateMeanings(
  target: QualityVerificationQuestionInput,
  batch: QualityVerificationQuestionInput[]
): { matches: DuplicateMeaningMatch[]; findings: QualityFinding[] } {
  const matches: DuplicateMeaningMatch[] = [];
  const findings: QualityFinding[] = [];

  for (const other of batch) {
    if (other.id === target.id) continue;
    const { meaningSimilarityPct, lexicalSimilarityPct, sameCorrectAnswer } =
      computeMeaningSimilarity(target, other);

    const isParaphraseDuplicate =
      (meaningSimilarityPct >= 62 && sameCorrectAnswer) ||
      meaningSimilarityPct >= 75 ||
      lexicalSimilarityPct >= 78;

    if (isParaphraseDuplicate) {
      const reason =
        lexicalSimilarityPct >= 90
          ? 'Near-identical wording detected.'
          : sameCorrectAnswer
          ? 'Paraphrased stem testing the exact same concept and answer key.'
          : 'High conceptual stem overlap.';

      matches.push({
        otherQuestionId: other.id,
        otherQuestionPreview: other.question,
        meaningSimilarityPct,
        lexicalSimilarityPct,
        sameCorrectAnswer,
        reason,
      });

      findings.push({
        id: `dup_${target.id}_${other.id}`,
        category: 'duplicate_meaning',
        severity: meaningSimilarityPct >= 85 ? 'major' : 'minor',
        title: `Duplicate Meaning With Item "${other.id}"`,
        detail: `${meaningSimilarityPct}% semantic overlap (${lexicalSimilarityPct}% lexical). ${reason}`,
        evidence: other.question,
        confidencePct: Math.min(96, Math.max(70, meaningSimilarityPct)),
      });
    }
  }

  matches.sort((x, y) => y.meaningSimilarityPct - x.meaningSimilarityPct);
  return { matches: matches.slice(0, 5), findings: findings.slice(0, 3) };
}

/**
 * 5. Distractor Quality Analyzer.
 */
export function analyzeDistractorQuality(
  item: QualityVerificationQuestionInput
): { result: DistractorAnalysisResult; findings: QualityFinding[] } {
  const qType = (item.questionType || '').toLowerCase();
  const options = Array.isArray(item.options) ? item.options.map((o) => String(o).trim()).filter(Boolean) : [];
  const ans = String(item.correctAnswer || '').trim();
  const findings: QualityFinding[] = [];

  if (options.length === 0 || ['fill_in_blank', 'open_explanation', 'short_answer', 'long_answer'].includes(qType)) {
    return {
      result: {
        score: 88,
        optionCount: options.length,
        weakDistractors: [],
        hasLengthBiasClue: false,
        hasPrecisionBiasClue: false,
        hasLazyAllNoneOption: false,
        hasDuplicateOrEquivalentOptions: false,
        notes: ['Constructed-response item — distractor analysis skipped.'],
      },
      findings,
    };
  }

  const distractors = options.filter((o) => o.toLowerCase() !== ans.toLowerCase());
  const weakDistractors: string[] = [];
  const notes: string[] = [];
  let hasLengthBiasClue = false;
  let hasPrecisionBiasClue = false;
  let hasLazyAllNoneOption = false;
  let hasDuplicateOrEquivalentOptions = false;

  const isTrueFalse =
    qType === 'true_false' ||
    (options.length === 2 &&
      options.every((o) => /^(true|false)$/i.test(o)));

  if (!isTrueFalse && options.length < 3) {
    notes.push(`Only ${options.length} choices provided; standard MCQ assessment requires 3–4 plausible choices.`);
    findings.push({
      id: `dist_count_${item.id}`,
      category: 'distractor_quality',
      severity: 'major',
      title: 'Insufficient Distractor Count',
      detail: `Only ${options.length} options listed. Add plausible misconception-based distractors.`,
      confidencePct: 95,
    });
  }

  // Duplicate options check
  const seen = new Set<string>();
  for (const opt of options) {
    const lower = opt.toLowerCase();
    if (seen.has(lower)) {
      hasDuplicateOrEquivalentOptions = true;
      weakDistractors.push(opt);
    }
    seen.add(lower);
  }
  if (hasDuplicateOrEquivalentOptions) {
    notes.push('Duplicate answer choices detected.');
    findings.push({
      id: `dist_dup_${item.id}`,
      category: 'distractor_quality',
      severity: 'critical',
      title: 'Duplicate Distractor Option',
      detail: 'Two or more options contain identical text.',
      confidencePct: 98,
    });
  }

  // Lazy "All / None of the above" check
  for (const d of distractors) {
    if (/^(all|none)\s+of\s+the\s+above$/i.test(d) || /^both\s+[a-d]\s+and\s+[a-d]$/i.test(d)) {
      hasLazyAllNoneOption = true;
      weakDistractors.push(d);
    }
    if (/^(n\/a|none|idk|test|option\s*\d+|placeholder|dummy|lorem)$/i.test(d)) {
      weakDistractors.push(d);
    }
  }
  if (hasLazyAllNoneOption) {
    notes.push('Uses generic "All/None of the above" or combined-letter filler instead of domain distractors.');
    findings.push({
      id: `dist_lazy_${item.id}`,
      category: 'distractor_quality',
      severity: 'minor',
      title: 'Generic Catch-All Distractor',
      detail: 'Replace "All/None of the above" with specific misconception-based distractors for stronger diagnostic value.',
      confidencePct: 90,
    });
  }

  // Length-bias giveaway check (when key is > 2.3x average distractor length)
  if (!isTrueFalse && distractors.length >= 2 && ans.length >= 24) {
    const avgDistLen =
      distractors.reduce((sum, d) => sum + d.length, 0) / Math.max(1, distractors.length);
    if (avgDistLen > 0 && ans.length >= avgDistLen * 2.3) {
      hasLengthBiasClue = true;
      notes.push(
        `Length-bias clue: correct answer (${ans.length} chars) is over 2.3x longer than average distractors (${Math.round(avgDistLen)} chars).`
      );
      findings.push({
        id: `dist_len_${item.id}`,
        category: 'distractor_quality',
        severity: 'major',
        title: 'Answer Length Giveaway Bias',
        detail: `The correct answer (${ans.length} chars) is dramatically longer than distractors (~${Math.round(avgDistLen)} chars), allowing test-wise guessing.`,
        confidencePct: 84,
      });
    }
  }

  // Decimal precision giveaway check
  if (!isTrueFalse && distractors.length >= 2) {
    const hasDecimal = (s: string) => /^[+-]?\d+\.\d+/.test(s.trim());
    const isWhole = (s: string) => /^[+-]?\d+(\s*[a-zA-Z/%°]+)?$/.test(s.trim());
    const ansDec = hasDecimal(ans);
    const distDecCount = distractors.filter(hasDecimal).length;
    const distWholeCount = distractors.filter(isWhole).length;
    if (ansDec && distWholeCount === distractors.length && distDecCount === 0) {
      hasPrecisionBiasClue = true;
      notes.push('Precision clue: only the correct option contains decimal precision while all distractors are whole integers.');
      findings.push({
        id: `dist_prec_${item.id}`,
        category: 'distractor_quality',
        severity: 'major',
        title: 'Numeric Precision Giveaway',
        detail: 'Match decimal places and unit formatting across all options so precision does not reveal the answer.',
        confidencePct: 82,
      });
    }
  }

  if (weakDistractors.length > 0 && !hasLazyAllNoneOption && !hasDuplicateOrEquivalentOptions) {
    notes.push(`Weak/placeholder distractors detected: ${weakDistractors.join(', ')}`);
    findings.push({
      id: `dist_weak_${item.id}`,
      category: 'distractor_quality',
      severity: 'major',
      title: 'Weak or Placeholder Distractor',
      detail: `Distractor(s) ${weakDistractors.join(', ')} appear non-diagnostic or placeholder-like.`,
      confidencePct: 88,
    });
  }

  let score = 100;
  if (!isTrueFalse && options.length < 3) score -= 25;
  if (hasDuplicateOrEquivalentOptions) score -= 35;
  if (hasLazyAllNoneOption) score -= 18;
  if (hasLengthBiasClue) score -= 20;
  if (hasPrecisionBiasClue) score -= 18;
  if (weakDistractors.length > 0 && !hasLazyAllNoneOption && !hasDuplicateOrEquivalentOptions) {
    score -= 22;
  }
  score = Math.max(0, Math.min(100, score));

  if (notes.length === 0) {
    notes.push('All distractors have balanced length, formatting, and distinct plausibility.');
  }

  return {
    result: {
      score,
      optionCount: options.length,
      weakDistractors: Array.from(new Set(weakDistractors)),
      hasLengthBiasClue,
      hasPrecisionBiasClue,
      hasLazyAllNoneOption,
      hasDuplicateOrEquivalentOptions,
      notes,
    },
    findings,
  };
}

/**
 * 6. Curriculum Alignment Checker.
 */
export function checkCurriculumAlignment(
  item: QualityVerificationQuestionInput,
  ctx?: BatchQualityAuditContext
): { result: CurriculumAlignmentResult; findings: QualityFinding[] } {
  const targetBoard = String(ctx?.targetBoard || item.examBoard || 'General Curriculum');
  const stageFallbackSubLevel =
    ctx?.academicProfile?.stage === 'early_education'
      ? 'kindergarten'
      : ctx?.academicProfile?.stage === 'primary'
      ? 'primary_4'
      : ctx?.academicProfile?.stage === 'undergraduate'
      ? 'undergrad_year_1'
      : ctx?.academicProfile?.stage === 'postgraduate'
      ? 'masters_degree'
      : 'ss3';
  const subMeta = getSubLevelMeta(ctx?.academicProfile?.subLevel || stageFallbackSubLevel);
  const targetLevelLabel = item.curriculumLevel || subMeta.label;
  const objectives =
    (item.learningObjectives && item.learningObjectives.length > 0
      ? item.learningObjectives
      : ctx?.learningObjectives) || [];

  const combinedText = `${item.question} ${item.topic || ''} ${item.subject || ''} ${item.explanation || ''}`.toLowerCase();
  const findings: QualityFinding[] = [];
  const notes: string[] = [];

  // Objective matching
  const matchedObjectives: string[] = [];
  const unmatchedObjectives: string[] = [];
  for (const obj of objectives) {
    const objTokens = canonicalizeSemanticTokens(obj);
    const hitCount = objTokens.filter((tok) => combinedText.includes(tok)).length;
    if (objTokens.length > 0 && hitCount >= Math.min(2, objTokens.length)) {
      matchedObjectives.push(obj);
    } else {
      unmatchedObjectives.push(obj);
    }
  }

  // Vocabulary complexity ceiling guard
  const advancedTerms = [
    'eigenvalue',
    'lagrangian',
    'hamiltonian',
    'thermodynamic entropy',
    'differential equation',
    'stoichiometric',
    'quantum chromodynamics',
    'partial derivative',
    'laplace transform',
  ];
  const outOfBandTerms: string[] = [];
  if (subMeta.complexityRank <= 3.9) {
    for (const term of advancedTerms) {
      if (combinedText.includes(term)) {
        outOfBandTerms.push(term);
      }
    }
  }

  let score = 92;
  if (objectives.length > 0) {
    const matchRatio = matchedObjectives.length / objectives.length;
    if (matchedObjectives.length === 0) {
      score -= 38;
      notes.push('Question does not clearly address any of the selected curriculum learning objectives.');
      findings.push({
        id: `curr_obj_${item.id}`,
        category: 'curriculum_alignment',
        severity: 'major',
        title: 'Misaligned with Selected Learning Objectives',
        detail: `No keyword/concept overlap detected with target objectives (${objectives.slice(0, 2).join('; ')}).`,
        confidencePct: 78,
      });
    } else if (matchRatio < 0.5) {
      score -= 14;
      notes.push(`Matches ${matchedObjectives.length}/${objectives.length} selected objectives.`);
    } else {
      notes.push(`Strong match with ${matchedObjectives.length}/${objectives.length} selected learning objectives.`);
    }
  }

  if (outOfBandTerms.length > 0) {
    score -= 30;
    notes.push(`Contains terminology above ${targetLevelLabel} level: ${outOfBandTerms.join(', ')}.`);
    findings.push({
      id: `curr_level_${item.id}`,
      category: 'curriculum_alignment',
      severity: 'major',
      title: 'Vocabulary Above Target Curriculum Stage',
      detail: `Terms (${outOfBandTerms.join(', ')}) exceed expected vocabulary ceiling for ${targetLevelLabel}.`,
      confidencePct: 86,
    });
  }

  if (notes.length === 0) {
    notes.push(`Consistent with ${targetBoard} · ${targetLevelLabel} scope.`);
  }

  score = Math.max(0, Math.min(100, score));
  return {
    result: {
      score,
      aligned: score >= 68,
      targetBoard,
      targetLevelLabel,
      matchedObjectives,
      unmatchedObjectives,
      outOfBandTerms,
      notes,
    },
    findings,
  };
}

/**
 * 7. Question Difficulty & Cognitive Validator.
 */
export function validateQuestionDifficulty(
  item: QualityVerificationQuestionInput,
  ctx?: BatchQualityAuditContext
): { result: DifficultyValidationResult; findings: QualityFinding[] } {
  const qText = String(item.question || '').toLowerCase();
  const wordCount = qText.split(/\s+/).filter(Boolean).length;
  const declared = normalizeDifficultyTier(item.difficulty || ctx?.targetDifficulty || 'Intermediate');
  const findings: QualityFinding[] = [];

  let inferredBloomsLevel: BloomsTaxonomyLevel = 'understand';
  if (/\b(evaluate|critique|justify|assess|defend)\b/.test(qText)) {
    inferredBloomsLevel = 'evaluate';
  } else if (/\b(design|formulate|construct|synthesize)\b/.test(qText)) {
    inferredBloomsLevel = 'create';
  } else if (/\b(prove|derive|compare|contrast|deduce|analyze|differentiate)\b/.test(qText)) {
    inferredBloomsLevel = 'analyze';
  } else if (/\b(calculate|solve|compute|find the value|apply|simplify|determine)\b/.test(qText)) {
    inferredBloomsLevel = 'apply';
  } else if (/\b(explain|describe|why|interpret|summarize)\b/.test(qText)) {
    inferredBloomsLevel = 'understand';
  } else if (/\b(define|state|name|list|which of the following|what is the capital|who)\b/.test(qText)) {
    inferredBloomsLevel = 'remember';
  }

  const hasAdvancedTerminology =
    /\b(eigenvalue|lagrangian|hamiltonian|renormalization|tensor|feynman|entropy|partial derivative|laplace transform|stoichiometry|quantum)\b/i.test(
      qText
    );

  const hasMultiStepIndicators =
    (qText.match(/[+\-*/=^]/g)?.length || 0) >= 3 ||
    wordCount >= 42 ||
    hasAdvancedTerminology ||
    /\b(given that|assuming|simultaneous|hence|subsequently)\b/.test(qText);

  let inferredDifficulty: DifficultyTier = 'Intermediate';
  if (
    inferredBloomsLevel === 'evaluate' ||
    inferredBloomsLevel === 'create' ||
    hasAdvancedTerminology ||
    (inferredBloomsLevel === 'analyze' && hasMultiStepIndicators)
  ) {
    inferredDifficulty = 'Advanced';
  } else if (inferredBloomsLevel === 'remember' && !hasMultiStepIndicators && wordCount < 24) {
    inferredDifficulty = 'Beginner';
  } else if (inferredBloomsLevel === 'apply' && hasMultiStepIndicators) {
    inferredDifficulty = 'Advanced';
  } else if (inferredBloomsLevel === 'apply' || inferredBloomsLevel === 'understand') {
    inferredDifficulty = 'Intermediate';
  }

  const rankMap: Record<DifficultyTier, number> = {
    Beginner: 1,
    Easy: 1,
    Intermediate: 2,
    Advanced: 3,
    Expert: 4,
  };
  const declaredRank = rankMap[declared] || 2;
  const inferredRank = rankMap[inferredDifficulty] || 2;
  const gap = Math.abs(declaredRank - inferredRank);

  let score = 95;
  let aligned = true;
  let mismatchReason: string | undefined;

  if (gap >= 2) {
    aligned = false;
    score = 52;
    mismatchReason =
      declaredRank > inferredRank
        ? `Declared "${declared}" difficulty, but stem tests single-step "${inferredBloomsLevel}" recall (${inferredDifficulty}).`
        : `Declared "${declared}" difficulty, but stem requires complex "${inferredBloomsLevel}" synthesis (${inferredDifficulty}).`;

    findings.push({
      id: `diff_mismatch_${item.id}`,
      category: 'difficulty_validation',
      severity: 'major',
      title: 'Difficulty Calibration Mismatch',
      detail: mismatchReason,
      confidencePct: 80,
    });
  } else if (gap === 1) {
    score = 80;
  }

  return {
    result: {
      score,
      declaredDifficulty: item.difficulty || declared,
      inferredDifficulty,
      inferredBloomsLevel,
      aligned,
      mismatchReason,
    },
    findings,
  };
}

/**
 * 8. Explanation Quality Checker.
 */
export function checkExplanationQuality(
  item: QualityVerificationQuestionInput
): { result: ExplanationQualityResult; findings: QualityFinding[] } {
  const exp = String(item.explanation || '').trim();
  const ans = String(item.correctAnswer || '').trim();
  const qText = String(item.question || '').trim();
  const findings: QualityFinding[] = [];
  const notes: string[] = [];

  if (exp.length < 18) {
    findings.push({
      id: `exp_short_${item.id}`,
      category: 'explanation_quality',
      severity: 'major',
      title: 'Missing or Insufficient Explanation',
      detail: 'Explanation is empty or too short (< 18 chars) to clarify why the correct option works.',
      confidencePct: 96,
    });
    return {
      result: {
        score: 15,
        isSufficient: false,
        isCircularRestatement: false,
        hasCausalReasoning: false,
        referencesCorrectAnswer: false,
        notes: ['Explanation needs step-by-step rationale.'],
      },
      findings,
    };
  }

  const hasCausalReasoning =
    /\b(because|since|therefore|thus|so|due to|means|results in|formula|step|equals|whereas|unlike|while)\b|=|=>/i.test(
      exp
    );

  const normExp = normalizeQuestionText(exp);
  const normAns = normalizeQuestionText(ans);
  const referencesCorrectAnswer =
    Boolean(normAns) &&
    (normExp.includes(normAns) ||
      computeTokenSimilarity(exp, ans) >= 0.45 ||
      (ans.match(/\d+(?:\.\d+)?/)?.[0] ? normExp.includes(ans.match(/\d+(?:\.\d+)?/)![0]) : false));

  const stemOverlap = computeTokenSimilarity(exp, `${qText} ${ans}`);
  const isCircularRestatement =
    !hasCausalReasoning && (stemOverlap >= 0.72 || exp.length < 36);

  if (isCircularRestatement) {
    notes.push('Explanation largely restates the question/answer without explaining the underlying mechanism.');
    findings.push({
      id: `exp_circular_${item.id}`,
      category: 'explanation_quality',
      severity: 'minor',
      title: 'Circular or Shallow Explanation',
      detail: 'Add causal reasoning ("because...", formula substitution, or why distractors fail).',
      confidencePct: 82,
    });
  }

  if (!referencesCorrectAnswer && ans.length >= 2) {
    notes.push('Explanation does not explicitly connect back to the stated answer key.');
  }

  let score = 100;
  if (isCircularRestatement) score -= 35;
  if (!hasCausalReasoning) score -= 18;
  if (!referencesCorrectAnswer) score -= 12;
  if (exp.length < 40) score -= 12;
  score = Math.max(0, Math.min(100, score));

  if (notes.length === 0) {
    notes.push('Clear mechanistic explanation supporting the answer key.');
  }

  return {
    result: {
      score,
      isSufficient: score >= 65,
      isCircularRestatement,
      hasCausalReasoning,
      referencesCorrectAnswer,
      notes,
    },
    findings,
  };
}

/**
 * 9. Outdated Information Detection.
 */
export function detectOutdatedInformation(
  item: QualityVerificationQuestionInput
): { result: OutdatedInfoResult; findings: QualityFinding[] } {
  const full = `${item.question} ${item.correctAnswer} ${item.explanation || ''}`;
  const isHistoricallyAnchored =
    /\b(historically|formerly|in\s+(19\d{2}|20[0-2]\d)|prior\s+to|originally|whittaker|classical\s+model|legacy)\b/i.test(
      full
    );

  const flaggedSignals: OutdatedInfoResult['flaggedSignals'] = [];
  const findings: QualityFinding[] = [];

  const rules: Array<{
    pattern: RegExp;
    signal: string;
    reason: string;
    confidencePct: number;
    skipIfHistorical: boolean;
  }> = [
    {
      pattern: /\bpluto\b[^.?!]{0,40}\b(ninth|9th)\s+planet\b|\bthere\s+are\s+(nine|9)\s+planets\s+in\s+(our\s+|the\s+)?solar\s+system\b/i,
      signal: 'Pluto classified as 9th planet',
      reason: 'The IAU reclassified Pluto as a dwarf planet in 2006 (8 official planets).',
      confidencePct: 95,
      skipIfHistorical: true,
    },
    {
      pattern: /\b(five|5)\s+kingdoms\s+of\s+(life|living)\b/i,
      signal: 'Unqualified 5-kingdom taxonomy',
      reason: 'Modern biology prioritizes the 3-domain / 6-kingdom taxonomy unless explicitly referencing Whittaker (1969).',
      confidencePct: 76,
      skipIfHistorical: true,
    },
    {
      pattern: /\bkilogram\s+is\s+defined\s+by\s+[^.?!]*(cylinder|platinum|prototype|ipk)\b/i,
      signal: 'Superseded prototype kilogram definition',
      reason: 'SI redefined the kilogram in 2019 in terms of the Planck constant (h).',
      confidencePct: 92,
      skipIfHistorical: true,
    },
    {
      pattern: /\b(md5|sha-?1)\s+is\s+(still\s+)?(considered\s+)?(cryptographically\s+)?secure\b|\btls\s*1\.0\s+is\s+recommended\b/i,
      signal: 'Deprecated cryptographic recommendation',
      reason: 'MD5, SHA-1, and TLS 1.0 are deprecated due to practical collision/protocol vulnerabilities.',
      confidencePct: 94,
      skipIfHistorical: true,
    },
    {
      pattern: /\bpython\s*2\s+is\s+the\s+(current|standard|active)\b|\bhtml\s*4\s+is\s+the\s+latest\b/i,
      signal: 'End-of-life software standard',
      reason: 'Python 2 reached end-of-life in 2020 and HTML4 was superseded by HTML5.',
      confidencePct: 92,
      skipIfHistorical: true,
    },
    {
      pattern: /\b(who\s+is\s+the\s+(current|present)\s+(president|prime\s+minister|chancellor|monarch|ceo)|currently\s+(serving|leading|the\s+richest|most\s+populous)|as\s+of\s+today|right\s+now)\b/i,
      signal: 'Unanchored mutable current-affairs claim',
      reason: 'Questions asking about "current" leaders, rankings, or unanchored "today" stats go stale quickly unless pinned to a specific year.',
      confidencePct: 84,
      skipIfHistorical: false,
    },
  ];

  for (const r of rules) {
    if (r.skipIfHistorical && isHistoricallyAnchored) continue;
    if (r.pattern.test(full)) {
      flaggedSignals.push({
        signal: r.signal,
        reason: r.reason,
        confidencePct: r.confidencePct,
      });
      findings.push({
        id: `outdated_${item.id}_${flaggedSignals.length}`,
        category: 'outdated_information',
        severity: r.confidencePct >= 90 ? 'major' : 'minor',
        title: `Potentially Outdated Content: ${r.signal}`,
        detail: r.reason,
        confidencePct: r.confidencePct,
      });
    }
  }

  const riskScore =
    flaggedSignals.length === 0
      ? 0
      : Math.min(100, Math.max(...flaggedSignals.map((f) => f.confidencePct)));

  return {
    result: {
      isPotentiallyOutdated: flaggedSignals.length > 0,
      riskScore,
      flaggedSignals,
    },
    findings,
  };
}

/**
 * Builds a constructive, non-silent suggested fix when deterministic findings show actionable repairs.
 */
function buildSuggestedCorrection(
  item: QualityVerificationQuestionInput,
  accuracyRes: ReturnType<typeof analyzeFactualAndAnswerAccuracy>,
  distractorRes: DistractorAnalysisResult,
  explanationRes: ExplanationQualityResult,
  difficultyRes: DifficultyValidationResult,
  outdatedRes: OutdatedInfoResult
): SuggestedQuestionCorrection | null {
  const patch: SuggestedQuestionCorrection['patch'] = {};
  const reasons: string[] = [];
  let highestConf = 70;

  if (accuracyRes.suggestedCorrectAnswer) {
    patch.correctAnswer = accuracyRes.suggestedCorrectAnswer;
    reasons.push(`Update correct answer to "${accuracyRes.suggestedCorrectAnswer}"`);
    highestConf = Math.max(highestConf, accuracyRes.confidencePct);

    if (Array.isArray(item.options) && item.options.length >= 2) {
      const hasNew = item.options.some(
        (o) => o.trim().toLowerCase() === accuracyRes.suggestedCorrectAnswer!.trim().toLowerCase()
      );
      if (!hasNew) {
        const oldIdx = item.options.findIndex(
          (o) => o.trim().toLowerCase() === String(item.correctAnswer || '').trim().toLowerCase()
        );
        const updatedOpts = [...item.options];
        if (oldIdx >= 0) {
          updatedOpts[oldIdx] = accuracyRes.suggestedCorrectAnswer;
        } else {
          updatedOpts[0] = accuracyRes.suggestedCorrectAnswer;
        }
        patch.options = updatedOpts;
      }
    }
  }

  if (!explanationRes.isSufficient && (patch.correctAnswer || item.correctAnswer)) {
    const key = patch.correctAnswer || item.correctAnswer;
    patch.explanation = `The correct answer is ${key} because it satisfies the condition established in "${item.topic || item.subject || 'this concept'}". Review the key step before ruling out each distractor.`;
    reasons.push('Expand thin/circular explanation');
  }

  if (!difficultyRes.aligned) {
    patch.difficulty = difficultyRes.inferredDifficulty;
    reasons.push(`Recalibrate difficulty tag from ${difficultyRes.declaredDifficulty} to ${difficultyRes.inferredDifficulty}`);
  }

  if (outdatedRes.isPotentiallyOutdated) {
    const first = outdatedRes.flaggedSignals[0];
    reasons.push(`Verify / anchor temporal wording (${first.signal})`);
  }

  if (distractorRes.hasLazyAllNoneOption) {
    reasons.push('Replace generic "All/None of the above" option with a concept-specific distractor');
  }

  if (Object.keys(patch).length === 0 && reasons.length === 0) {
    return null;
  }

  return {
    id: `sug_${item.id}`,
    questionId: item.id,
    reason: reasons.join('; '),
    confidencePct: highestConf,
    sourceMethod: 'deterministic',
    patch,
  };
}

/**
 * 10. Assesses a single question across all Phase 15 dimensions without mutating the original input.
 */
export function assessQuestionQuality(
  item: QualityVerificationQuestionInput,
  batchPeers: QualityVerificationQuestionInput[] = [],
  context?: BatchQualityAuditContext
): QuestionQualityAssessment {
  const originalSnapshot: QualityVerificationQuestionInput = {
    ...item,
    options: item.options ? [...item.options] : undefined,
    learningObjectives: item.learningObjectives ? [...item.learningObjectives] : undefined,
  };

  const accuracyRes = analyzeFactualAndAnswerAccuracy(originalSnapshot);
  const { result: ambiguityAnalysis, findings: ambFindings } = detectQuestionAmbiguity(originalSnapshot);
  const { matches: duplicateMatches, findings: dupFindings } = detectDuplicateMeanings(
    originalSnapshot,
    batchPeers
  );
  const { result: distractorAnalysis, findings: distFindings } = analyzeDistractorQuality(originalSnapshot);
  const { result: curriculumAlignment, findings: currFindings } = checkCurriculumAlignment(
    originalSnapshot,
    context
  );
  const { result: difficultyValidation, findings: diffFindings } = validateQuestionDifficulty(
    originalSnapshot,
    context
  );
  const { result: explanationQuality, findings: expFindings } = checkExplanationQuality(originalSnapshot);
  const { result: outdatedInfo, findings: outFindings } = detectOutdatedInformation(originalSnapshot);

  // Dimension scoring (total = 100)
  const factualAndAnswerAccuracy =
    accuracyRes.status === 'refuted'
      ? 0
      : accuracyRes.status === 'verified_deterministic'
      ? 25
      : 16; // unestablished caps points below full verification credit!

  const clarityAndUnambiguity = Math.round((ambiguityAnalysis.score / 100) * 15);
  const distractorCraft = Math.round((distractorAnalysis.score / 100) * 15);
  const curriculumAndDifficultyFit = Math.round(
    (((curriculumAlignment.score + difficultyValidation.score) / 2) / 100) * 15
  );
  const explanationPedagogy = Math.round((explanationQuality.score / 100) * 15);

  const dupPenalty = duplicateMatches.length > 0 ? Math.min(10, duplicateMatches.length * 6) : 0;
  const outPenalty = outdatedInfo.isPotentiallyOutdated ? Math.round((outdatedInfo.riskScore / 100) * 10) : 0;
  const uniquenessAndTimeliness = Math.max(0, 15 - dupPenalty - outPenalty);

  const dimensionBreakdown: QualityDimensionBreakdown = {
    factualAndAnswerAccuracy,
    clarityAndUnambiguity,
    distractorCraft,
    curriculumAndDifficultyFit,
    explanationPedagogy,
    uniquenessAndTimeliness,
  };

  const overallScore = Math.max(
    0,
    Math.min(
      100,
      factualAndAnswerAccuracy +
        clarityAndUnambiguity +
        distractorCraft +
        curriculumAndDifficultyFit +
        explanationPedagogy +
        uniquenessAndTimeliness
    )
  );

  const qualityGrade: AssessmentType['qualityGrade'] =
    overallScore >= 88
      ? 'A'
      : overallScore >= 75
      ? 'B'
      : overallScore >= 60
      ? 'C'
      : overallScore >= 45
      ? 'D'
      : 'F';

  const findings = [
    ...accuracyRes.findings,
    ...ambFindings,
    ...dupFindings,
    ...distFindings,
    ...currFindings,
    ...diffFindings,
    ...expFindings,
    ...outFindings,
  ];

  const suggestedCorrection = buildSuggestedCorrection(
    originalSnapshot,
    accuracyRes,
    distractorAnalysis,
    explanationQuality,
    difficultyValidation,
    outdatedInfo
  );

  return {
    questionId: originalSnapshot.id,
    originalSnapshot,
    accuracyStatus: accuracyRes.status,
    accuracyConfidencePct: accuracyRes.confidencePct,
    accuracySummary: accuracyRes.summary,
    supportingEvidence: accuracyRes.evidence,
    overallScore,
    qualityGrade,
    dimensionBreakdown,
    findings,
    distractorAnalysis,
    ambiguityAnalysis,
    duplicateMatches,
    curriculumAlignment,
    difficultyValidation,
    explanationQuality,
    outdatedInfo,
    suggestedCorrection,
    reviewDecision: 'pending',
    aiAuditRan: false,
    assessedAt: new Date().toISOString(),
  };
}

/**
 * Assesses an entire batch (supports 100+ items cleanly in-memory).
 */
export function assessQuestionBatch(
  questions: QualityVerificationQuestionInput[],
  context?: BatchQualityAuditContext
): {
  assessments: QuestionQualityAssessment[];
  summary: BatchQualitySummary;
} {
  const list = Array.isArray(questions) ? questions : [];
  const assessments = list.map((q) => assessQuestionQuality(q, list, context));
  const summary = summarizeBatchQuality(assessments);
  return { assessments, summary };
}

export function summarizeBatchQuality(
  assessments: QuestionQualityAssessment[]
): BatchQualitySummary {
  const totalQuestions = assessments.length;
  if (totalQuestions === 0) {
    return {
      totalQuestions: 0,
      averageQualityScore: 0,
      verifiedCount: 0,
      refutedCount: 0,
      unestablishedCount: 0,
      ambiguousCount: 0,
      duplicatePairsCount: 0,
      weakDistractorCount: 0,
      outdatedRiskCount: 0,
      curriculumMisalignedCount: 0,
      pendingSuggestionsCount: 0,
    };
  }

  let scoreSum = 0;
  let verifiedCount = 0;
  let refutedCount = 0;
  let unestablishedCount = 0;
  let ambiguousCount = 0;
  let weakDistractorCount = 0;
  let outdatedRiskCount = 0;
  let curriculumMisalignedCount = 0;
  let pendingSuggestionsCount = 0;
  const dupPairsSeen = new Set<string>();

  for (const a of assessments) {
    scoreSum += a.overallScore;
    if (a.accuracyStatus === 'verified_deterministic' || a.accuracyStatus === 'verified_ai_grounded') {
      verifiedCount++;
    } else if (a.accuracyStatus === 'refuted') {
      refutedCount++;
    } else {
      unestablishedCount++;
    }
    if (a.ambiguityAnalysis.isAmbiguous) ambiguousCount++;
    if (a.distractorAnalysis.score < 80) weakDistractorCount++;
    if (a.outdatedInfo.isPotentiallyOutdated) outdatedRiskCount++;
    if (!a.curriculumAlignment.aligned) curriculumMisalignedCount++;
    if (a.suggestedCorrection && a.reviewDecision === 'pending') pendingSuggestionsCount++;

    for (const d of a.duplicateMatches) {
      const pairKey = [a.questionId, d.otherQuestionId].sort().join('::');
      dupPairsSeen.add(pairKey);
    }
  }

  return {
    totalQuestions,
    averageQualityScore: Math.round(scoreSum / totalQuestions),
    verifiedCount,
    refutedCount,
    unestablishedCount,
    ambiguousCount,
    duplicatePairsCount: dupPairsSeen.size,
    weakDistractorCount,
    outdatedRiskCount,
    curriculumMisalignedCount,
    pendingSuggestionsCount,
  };
}

/**
 * Merges server-side AI Grounded Fact-Check results into an assessment.
 * Strictly obeys: never mark verified if deterministic math refuted it OR AI verdict is inconclusive/low-confidence.
 */
export function mergeAiQualityAuditResult(
  base: QuestionQualityAssessment,
  aiItem: DeepFactCheckAIItemResult,
  modelName?: string
): QuestionQualityAssessment {
  const next = { ...base };
  next.aiAuditRan = true;
  next.aiModelUsed = modelName || 'gemini-4-hydrogen';

  const aiConfidence = Math.max(0, Math.min(100, Math.round(aiItem.confidencePct || 0)));

  // Deterministic math proof or refutation takes precedence if contradicted
  if (base.accuracyStatus !== 'refuted') {
    if (aiItem.verdict === 'refuted') {
      next.accuracyStatus = 'refuted';
      next.accuracyConfidencePct = Math.max(70, aiConfidence);
      next.accuracySummary = `AI Fact-Check identified a factual or key error: ${aiItem.evidenceSummary}`;
    } else if (
      aiItem.verdict === 'verified' &&
      aiConfidence >= 65 &&
      !aiItem.ambiguousMultipleAnswers
    ) {
      next.accuracyStatus =
        base.accuracyStatus === 'verified_deterministic'
          ? 'verified_deterministic'
          : 'verified_ai_grounded';
      next.accuracyConfidencePct = Math.max(base.accuracyConfidencePct, aiConfidence);
      next.accuracySummary = aiItem.evidenceSummary || 'Verified by AI Grounded Fact-Check.';
    } else {
      next.accuracyStatus = 'unestablished';
      next.accuracyConfidencePct = Math.min(60, aiConfidence);
      next.accuracySummary =
        'Accuracy remains unestablished (AI verification returned low confidence or inconclusive evidence).';
    }
  }

  const aiEvidence = [
    ...base.supportingEvidence,
    ...(aiItem.evidenceSummary ? [`AI Fact-Check: ${aiItem.evidenceSummary}`] : []),
    ...(aiItem.groundingSources || []).map((s) => `Source: ${s.title} (${s.url})`),
  ];
  next.supportingEvidence = Array.from(new Set(aiEvidence));

  const aiFindings: QualityFinding[] = (aiItem.findings || []).map((f, idx) => ({
    id: `ai_f_${base.questionId}_${idx}`,
    category: f.category,
    severity: f.severity,
    title: f.title,
    detail: f.detail,
    confidencePct: aiConfidence,
  }));

  // Replace generic unestablished info notice when AI verified cleanly
  const baseFindingsFiltered =
    next.accuracyStatus === 'verified_ai_grounded' || next.accuracyStatus === 'verified_deterministic'
      ? base.findings.filter((f) => !f.id.startsWith('fact_unestablished_'))
      : base.findings;

  next.findings = [...baseFindingsFiltered, ...aiFindings];

  if (aiItem.ambiguousMultipleAnswers) {
    next.ambiguityAnalysis = {
      ...base.ambiguityAnalysis,
      isAmbiguous: true,
      multipleCorrectCandidate: true,
      score: Math.min(base.ambiguityAnalysis.score, 45),
      reasons: Array.from(
        new Set([...base.ambiguityAnalysis.reasons, 'AI audit flagged multiple potentially defensible answers.'])
      ),
    };
  }

  if (aiItem.outdatedFactDetected) {
    next.outdatedInfo = {
      isPotentiallyOutdated: true,
      riskScore: Math.max(base.outdatedInfo.riskScore, 80),
      flaggedSignals: [
        ...base.outdatedInfo.flaggedSignals,
        {
          signal: 'AI temporal fact check',
          reason: aiItem.evidenceSummary || 'Information may be outdated or superseded.',
          confidencePct: Math.max(70, aiConfidence),
        },
      ],
    };
  }

  if (aiItem.suggestedFix) {
    next.suggestedCorrection = {
      id: `ai_sug_${base.questionId}`,
      questionId: base.questionId,
      reason: aiItem.suggestedFix.reason || 'AI Grounded Quality Improvement',
      confidencePct: Math.max(65, aiConfidence),
      sourceMethod: 'ai_grounded',
      patch: {
        ...(base.suggestedCorrection?.patch || {}),
        ...(aiItem.suggestedFix.question ? { question: aiItem.suggestedFix.question } : {}),
        ...(aiItem.suggestedFix.options ? { options: aiItem.suggestedFix.options } : {}),
        ...(aiItem.suggestedFix.correctAnswer
          ? { correctAnswer: aiItem.suggestedFix.correctAnswer }
          : {}),
        ...(aiItem.suggestedFix.explanation
          ? { explanation: aiItem.suggestedFix.explanation }
          : {}),
      },
    };
  }

  // Recompute composite score fairly
  const accPts =
    next.accuracyStatus === 'refuted'
      ? 0
      : next.accuracyStatus === 'verified_deterministic' || next.accuracyStatus === 'verified_ai_grounded'
      ? 25
      : 16;
  const clarPts = Math.round((next.ambiguityAnalysis.score / 100) * 15);
  const currPts = Math.round(
    ((((typeof aiItem.curriculumFitScore === 'number'
      ? aiItem.curriculumFitScore
      : next.curriculumAlignment.score) +
      next.difficultyValidation.score) /
      2) /
      100) *
      15
  );
  const uniqPts = Math.max(
    0,
    15 -
      (next.duplicateMatches.length > 0 ? 8 : 0) -
      (next.outdatedInfo.isPotentiallyOutdated ? 8 : 0)
  );

  next.dimensionBreakdown = {
    ...base.dimensionBreakdown,
    factualAndAnswerAccuracy: accPts,
    clarityAndUnambiguity: clarPts,
    curriculumAndDifficultyFit: currPts,
    uniquenessAndTimeliness: uniqPts,
  };

  next.overallScore = Math.max(
    0,
    Math.min(
      100,
      accPts +
        clarPts +
        next.dimensionBreakdown.distractorCraft +
        currPts +
        next.dimensionBreakdown.explanationPedagogy +
        uniqPts
    )
  );
  next.qualityGrade =
    next.overallScore >= 88
      ? 'A'
      : next.overallScore >= 75
      ? 'B'
      : next.overallScore >= 60
      ? 'C'
      : next.overallScore >= 45
      ? 'D'
      : 'F';

  return next;
}

/**
 * Non-silent review workflow: applies an approved or user-edited patch to a working copy of the question list,
 * leaving original snapshots intact inside verification history.
 */
export function applyApprovedReviewDecision(params: {
  questionList: QualityVerificationQuestionInput[];
  assessment: QuestionQualityAssessment;
  decision: 'approved' | 'edited_and_approved' | 'rejected';
  editedPatch?: SuggestedQuestionCorrection['patch'];
  reviewerNote?: string;
}): {
  updatedQuestions: QualityVerificationQuestionInput[];
  historyEntry: VerificationHistoryEntry;
} {
  const { questionList, assessment, decision, editedPatch, reviewerNote } = params;
  const targetOrig = assessment.originalSnapshot;

  let afterSnapshot: Partial<QualityVerificationQuestionInput> = {
    question: targetOrig.question,
    options: targetOrig.options,
    correctAnswer: targetOrig.correctAnswer,
    explanation: targetOrig.explanation,
    difficulty: targetOrig.difficulty,
  };

  let updatedQuestions = [...questionList];
  if (decision === 'approved' || decision === 'edited_and_approved') {
    const patch =
      decision === 'edited_and_approved' && editedPatch
        ? editedPatch
        : assessment.suggestedCorrection?.patch || {};

    updatedQuestions = questionList.map((q) => {
      if (q.id !== assessment.questionId) return q;
      const merged: QualityVerificationQuestionInput = {
        ...q,
        ...(patch.question ? { question: patch.question } : {}),
        ...(patch.options ? { options: [...patch.options] } : {}),
        ...(patch.correctAnswer ? { correctAnswer: patch.correctAnswer } : {}),
        ...(patch.explanation ? { explanation: patch.explanation } : {}),
        ...(patch.difficulty ? { difficulty: patch.difficulty } : {}),
      };
      afterSnapshot = {
        question: merged.question,
        options: merged.options,
        correctAnswer: merged.correctAnswer,
        explanation: merged.explanation,
        difficulty: merged.difficulty,
      };
      return merged;
    });
  }

  const historyEntry: VerificationHistoryEntry = {
    id: `vh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    questionId: assessment.questionId,
    questionPreview: targetOrig.question.slice(0, 120),
    decision,
    reviewerNote,
    previousAccuracyStatus: assessment.accuracyStatus,
    resultingScore: assessment.overallScore,
    beforeSnapshot: {
      question: targetOrig.question,
      options: targetOrig.options,
      correctAnswer: targetOrig.correctAnswer,
      explanation: targetOrig.explanation,
      difficulty: targetOrig.difficulty,
    },
    afterSnapshot: decision === 'rejected' ? undefined : afterSnapshot,
    sourceMethod:
      decision === 'edited_and_approved'
        ? 'manual_review'
        : assessment.suggestedCorrection?.sourceMethod || 'deterministic',
  };

  return { updatedQuestions, historyEntry };
}

export function loadVerificationHistory(): VerificationHistoryEntry[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PHASE15_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendVerificationHistory(
  entry: VerificationHistoryEntry
): VerificationHistoryEntry[] {
  const existing = loadVerificationHistory();
  const next = [entry, ...existing].slice(0, 200);
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(PHASE15_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function revertVerificationHistoryChange(params: {
  questionList: QualityVerificationQuestionInput[];
  entry: VerificationHistoryEntry;
}): {
  updatedQuestions: QualityVerificationQuestionInput[];
  revertEntry: VerificationHistoryEntry;
} {
  const { questionList, entry } = params;
  const before = entry.beforeSnapshot;
  const updatedQuestions = before
    ? questionList.map((q) => {
        if (q.id !== entry.questionId) return q;
        return {
          ...q,
          ...(before.question !== undefined ? { question: before.question } : {}),
          ...(before.options !== undefined ? { options: [...before.options] } : {}),
          ...(before.correctAnswer !== undefined ? { correctAnswer: before.correctAnswer } : {}),
          ...(before.explanation !== undefined ? { explanation: before.explanation } : {}),
          ...(before.difficulty !== undefined ? { difficulty: before.difficulty } : {}),
        };
      })
    : [...questionList];

  const revertEntry: VerificationHistoryEntry = {
    id: `vh_rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    questionId: entry.questionId,
    questionPreview: entry.questionPreview,
    decision: 'reverted',
    reviewerNote: `Reverted decision ${entry.id}`,
    previousAccuracyStatus: entry.previousAccuracyStatus,
    resultingScore: entry.resultingScore,
    beforeSnapshot: entry.afterSnapshot,
    afterSnapshot: entry.beforeSnapshot,
    sourceMethod: 'manual_review',
  };

  return { updatedQuestions, revertEntry };
}
