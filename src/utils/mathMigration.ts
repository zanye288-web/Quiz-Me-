// ============================================================================
// QUIZ-ME! — NON-DESTRUCTIVE MATHEMATICAL & SCIENTIFIC CONTENT MIGRATION UTILITY
// Scans existing quizzes & question banks, formats safe expressions while
// flagging uncertain/ambiguous cases, preserves original raw snapshots,
// prevents double conversion, and supports full one-click rollback.
// ============================================================================

import { Question, QuizResponse, StudyGuide } from '../types/quiz';
import {
  formatMathToPlainUnicode,
  looksLikeLatexDelimiterOrCommand,
} from './mathNotation';

export interface MigrationFieldReviewItem {
  questionId: string | number;
  fieldPath: string;
  original: string;
  proposed: string;
  changed: boolean;
  uncertainReasons: string[];
}

export interface QuizMathMigrationReport {
  quizTitle: string;
  totalFieldsScanned: number;
  confidentChangeCount: number;
  uncertainCount: number;
  items: MigrationFieldReviewItem[];
  alreadyFormattedCount: number;
}

export interface QuizMathMigrationSnapshot {
  capturedAt: string;
  quizTitle: string;
  questions: Array<{
    id: string | number;
    question: string;
    options?: string[] | null;
    correct_answer: string;
    explanation?: string;
    hint?: string;
    pedagogy_note?: string | null;
    rubric?: string[] | null;
  }>;
  study_guide?: StudyGuide | string;
}

const ALREADY_FORMATTED_UNICODE_RE = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ₀₁₂₃₄₅₆₇₈₉πθασβγδΔλμωΩφ∞≠≤≥≈√∛→⇒⇔⇌∴∵∈∉∪∩∅½⅓⅔¼¾]/;

function detectUncertainMathPatterns(text: string): string[] {
  if (!text) return [];
  const reasons: string[] = [];

  // Unmatched braces or parentheses around math expressions
  const openParens = (text.match(/\(/g) || []).length;
  const closeParens = (text.match(/\)/g) || []).length;
  if (openParens !== closeParens) {
    reasons.push('Unbalanced parentheses detected');
  }

  const openBraces = (text.match(/\{/g) || []).length;
  const closeBraces = (text.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    reasons.push('Unbalanced curly braces detected');
  }

  // Borderline chemical-like identifiers with ambiguous meaning outside formulas
  if (/\b(?:H2|O2|N2|Fe2|Cu2)\b/.test(text) && /\b(?:heading|level|tier|section|grade|row|column)\b/i.test(text)) {
    reasons.push('Token resembles both heading/section code and chemical formula');
  }

  // Bare slash numbers that might be dates, ratios, or scores without clear fraction cue
  if (/\b\d{1,2}\/\d{1,2}\b/.test(text) && !/[=<>+\-*×÷]|fraction|half|quarter|third|probability/i.test(text)) {
    const slashNums = text.match(/\b\d{1,2}\/\d{1,2}\b/g) || [];
    if (slashNums.some((s) => !['1/2', '1/3', '2/3', '1/4', '3/4'].includes(s))) {
      reasons.push('Numeric slash expression could represent a ratio, date, or score');
    }
  }

  return Array.from(new Set(reasons));
}

export function analyzeTextMathMigration(text: string): {
  original: string;
  proposed: string;
  changed: boolean;
  alreadyFormatted: boolean;
  uncertainReasons: string[];
} {
  const original = typeof text === 'string' ? text : '';
  if (!original.trim()) {
    return {
      original,
      proposed: original,
      changed: false,
      alreadyFormatted: false,
      uncertainReasons: [],
    };
  }

  // Preserve explicit $LaTeX$ blocks intact without double-converting them
  if (looksLikeLatexDelimiterOrCommand(original)) {
    return {
      original,
      proposed: original,
      changed: false,
      alreadyFormatted: true,
      uncertainReasons: detectUncertainMathPatterns(original),
    };
  }

  const alreadyFormatted = ALREADY_FORMATTED_UNICODE_RE.test(original);
  const proposed = formatMathToPlainUnicode(original);
  const changed = proposed !== original;
  const uncertainReasons = detectUncertainMathPatterns(original);

  return {
    original,
    proposed,
    changed,
    alreadyFormatted,
    uncertainReasons,
  };
}

function cloneStudyGuide(sg?: StudyGuide | string): StudyGuide | string | undefined {
  if (!sg) return sg;
  if (typeof sg === 'string') return sg;
  return {
    key_takeaways: [...(sg.key_takeaways || [])],
    core_vocabulary: (sg.core_vocabulary || []).map((v) => ({ ...v })),
    recommended_review: sg.recommended_review,
  };
}

export function captureQuizMathSnapshot(quiz: QuizResponse): QuizMathMigrationSnapshot {
  return {
    capturedAt: new Date().toISOString(),
    quizTitle: quiz.quiz_title,
    study_guide: cloneStudyGuide(quiz.study_guide),
    questions: (quiz.questions || []).map((q) => ({
      id: q.id,
      question: q.question,
      options: q.options ? [...q.options] : undefined,
      correct_answer: q.correct_answer,
      explanation: q.explanation,
      hint: q.gamified_feedback?.hint,
      pedagogy_note: q.pedagogy_note,
      rubric: q.rubric ? [...q.rubric] : undefined,
    })),
  };
}

export function analyzeQuizMathMigration(quiz: QuizResponse): QuizMathMigrationReport {
  const items: MigrationFieldReviewItem[] = [];
  let totalFieldsScanned = 0;
  let confidentChangeCount = 0;
  let uncertainCount = 0;
  let alreadyFormattedCount = 0;

  const inspectField = (questionId: string | number, fieldPath: string, value?: string | null) => {
    if (typeof value !== 'string' || !value) return;
    totalFieldsScanned++;
    const res = analyzeTextMathMigration(value);
    if (res.alreadyFormatted && !res.changed) alreadyFormattedCount++;
    if (res.changed || res.uncertainReasons.length > 0) {
      if (res.uncertainReasons.length > 0) uncertainCount++;
      else if (res.changed) confidentChangeCount++;
      items.push({
        questionId,
        fieldPath,
        original: res.original,
        proposed: res.proposed,
        changed: res.changed,
        uncertainReasons: res.uncertainReasons,
      });
    }
  };

  if (typeof quiz.study_guide === 'string') {
    inspectField('quiz', 'study_guide', quiz.study_guide);
  } else if (quiz.study_guide) {
    (quiz.study_guide.key_takeaways || []).forEach((t, idx) =>
      inspectField('quiz', `study_guide.key_takeaways[${idx}]`, t)
    );
    (quiz.study_guide.core_vocabulary || []).forEach((v, idx) => {
      inspectField('quiz', `study_guide.core_vocabulary[${idx}].term`, v.term);
      inspectField('quiz', `study_guide.core_vocabulary[${idx}].definition`, v.definition);
    });
    inspectField('quiz', 'study_guide.recommended_review', quiz.study_guide.recommended_review);
  }

  for (const q of quiz.questions || []) {
    inspectField(q.id, 'question', q.question);
    inspectField(q.id, 'correct_answer', q.correct_answer);
    inspectField(q.id, 'explanation', q.explanation);
    inspectField(q.id, 'gamified_feedback.hint', q.gamified_feedback?.hint);
    inspectField(q.id, 'pedagogy_note', q.pedagogy_note);
    (q.options || []).forEach((opt, idx) => inspectField(q.id, `options[${idx}]`, opt));
    (q.rubric || []).forEach((crit, idx) => inspectField(q.id, `rubric[${idx}]`, crit));
  }

  return {
    quizTitle: quiz.quiz_title,
    totalFieldsScanned,
    confidentChangeCount,
    uncertainCount,
    items,
    alreadyFormattedCount,
  };
}

/**
 * Applies non-destructive Unicode formatting improvements across safe fields in a quiz
 * and returns both the migrated QuizResponse and a reversible snapshot.
 * Uncertain fields are skipped unless `includeUncertain` is explicitly set to `true`.
 */
export function applyQuizMathMigration(
  quiz: QuizResponse,
  options: { includeUncertain?: boolean } = {}
): { migratedQuiz: QuizResponse; snapshot: QuizMathMigrationSnapshot; report: QuizMathMigrationReport } {
  const { includeUncertain = false } = options;
  const snapshot = captureQuizMathSnapshot(quiz);
  const report = analyzeQuizMathMigration(quiz);

  const transformField = (val?: string | null): string | undefined => {
    if (typeof val !== 'string' || !val) return val ?? undefined;
    const analysis = analyzeTextMathMigration(val);
    if (!analysis.changed) return val;
    if (analysis.uncertainReasons.length > 0 && !includeUncertain) return val;
    return analysis.proposed;
  };

  const migratedQuestions: Question[] = (quiz.questions || []).map((q) => ({
    ...q,
    question: transformField(q.question) ?? q.question,
    options: q.options ? q.options.map((opt) => transformField(opt) ?? opt) : q.options,
    correct_answer: transformField(q.correct_answer) ?? q.correct_answer,
    explanation: transformField(q.explanation) ?? q.explanation,
    gamified_feedback: {
      ...q.gamified_feedback,
      hint: transformField(q.gamified_feedback?.hint) ?? q.gamified_feedback?.hint ?? '',
    },
    pedagogy_note: q.pedagogy_note === null ? null : transformField(q.pedagogy_note),
    rubric: q.rubric ? q.rubric.map((r) => transformField(r) ?? r) : q.rubric,
  }));

  let migratedStudyGuide = quiz.study_guide;
  if (typeof quiz.study_guide === 'string') {
    migratedStudyGuide = (transformField(quiz.study_guide) ?? quiz.study_guide) as unknown as StudyGuide;
  } else if (quiz.study_guide) {
    migratedStudyGuide = {
      key_takeaways: (quiz.study_guide.key_takeaways || []).map((t) => transformField(t) ?? t),
      core_vocabulary: (quiz.study_guide.core_vocabulary || []).map((v) => ({
        term: transformField(v.term) ?? v.term,
        definition: transformField(v.definition) ?? v.definition,
      })),
      recommended_review:
        transformField(quiz.study_guide.recommended_review) ?? quiz.study_guide.recommended_review,
    };
  }

  const migratedQuiz: QuizResponse = {
    ...quiz,
    study_guide: migratedStudyGuide,
    questions: migratedQuestions,
  };

  return { migratedQuiz, snapshot, report };
}

/**
 * Fully reverts a previously migrated QuizResponse back to its pre-migration raw snapshot.
 */
export function revertQuizMathMigration(
  migratedQuiz: QuizResponse,
  snapshot: QuizMathMigrationSnapshot
): QuizResponse {
  const byId = new Map(snapshot.questions.map((q) => [String(q.id), q]));
  return {
    ...migratedQuiz,
    study_guide: (cloneStudyGuide(snapshot.study_guide) as StudyGuide | undefined) ?? migratedQuiz.study_guide,
    questions: (migratedQuiz.questions || []).map((q) => {
      const orig = byId.get(String(q.id));
      if (!orig) return q;
      return {
        ...q,
        question: orig.question,
        options: orig.options ? [...orig.options] : q.options,
        correct_answer: orig.correct_answer,
        explanation: orig.explanation ?? q.explanation,
        gamified_feedback: {
          ...q.gamified_feedback,
          hint: orig.hint ?? q.gamified_feedback?.hint ?? '',
        },
        pedagogy_note: orig.pedagogy_note ?? q.pedagogy_note,
        rubric: orig.rubric ? [...orig.rubric] : q.rubric,
      };
    }),
  };
}
