import {
  CreatorQuestionFormat,
  MatchingPair,
  Question,
  QuestionType,
  RatingScaleConfig,
} from '../types/quiz';
import { QuestionStyle, QuestionSubPart } from '../types/academicProfile';
import { areMathAnswersEquivalent } from './academicCalibration';

export type FormatCategory = 'choice' | 'text' | 'interactive' | 'media';

export interface QuestionFormatMeta {
  id: CreatorQuestionFormat;
  label: string;
  shortLabel: string;
  category: FormatCategory;
  categoryLabel: string;
  description: string;
  legacyType: QuestionType;
  questionStyle: QuestionStyle;
}

export const CREATOR_QUESTION_FORMAT_CATALOG: QuestionFormatMeta[] = [
  // Choice & Selection
  {
    id: 'multiple_choice',
    label: 'Multiple Choice',
    shortLabel: 'Multiple Choice',
    category: 'choice',
    categoryLabel: 'Choice & Selection',
    description: 'Single correct choice from 2–6 options',
    legacyType: 'multiple_choice',
    questionStyle: 'multiple_choice',
  },
  {
    id: 'multi_select',
    label: 'Checkboxes (Multi-Select)',
    shortLabel: 'Checkboxes',
    category: 'choice',
    categoryLabel: 'Choice & Selection',
    description: 'Select all correct answers that apply',
    legacyType: 'multiple_choice',
    questionStyle: 'multiple_choice',
  },
  {
    id: 'true_false',
    label: 'True / False',
    shortLabel: 'True / False',
    category: 'choice',
    categoryLabel: 'Choice & Selection',
    description: 'Rapid binary true or false verification',
    legacyType: 'multiple_choice',
    questionStyle: 'true_false',
  },
  {
    id: 'dropdown',
    label: 'Dropdown Selection',
    shortLabel: 'Dropdown',
    category: 'choice',
    categoryLabel: 'Choice & Selection',
    description: 'Compact pull-down menu selection',
    legacyType: 'multiple_choice',
    questionStyle: 'multiple_choice',
  },

  // Text & Quantitative
  {
    id: 'short_answer',
    label: 'Short Answer',
    shortLabel: 'Short Answer',
    category: 'text',
    categoryLabel: 'Text & Quantitative',
    description: 'Concise typed phrase, term, or fact',
    legacyType: 'fill_in_blank',
    questionStyle: 'short_answer',
  },
  {
    id: 'fill_in_blank',
    label: 'Fill in the Blank (+ Word Bank)',
    shortLabel: 'Fill in Blank',
    category: 'text',
    categoryLabel: 'Text & Quantitative',
    description: 'Sentence completion with optional term bank',
    legacyType: 'fill_in_blank',
    questionStyle: 'fill_in_blank',
  },
  {
    id: 'long_answer',
    label: 'Paragraph / Essay (+ Rubric)',
    shortLabel: 'Essay / Rubric',
    category: 'text',
    categoryLabel: 'Text & Quantitative',
    description: 'Extended written explanation with rubric criteria',
    legacyType: 'open_explanation',
    questionStyle: 'long_answer',
  },
  {
    id: 'mathematical',
    label: 'Mathematical Problem',
    shortLabel: 'Math Problem',
    category: 'text',
    categoryLabel: 'Text & Quantitative',
    description: 'Numeric or algebraic equivalence auto-grading',
    legacyType: 'fill_in_blank',
    questionStyle: 'mathematical',
  },

  // Interactive & Applied
  {
    id: 'matching',
    label: 'Matching Pairs',
    shortLabel: 'Matching',
    category: 'interactive',
    categoryLabel: 'Interactive & Applied',
    description: 'Pair terms, concepts, or formulas accurately',
    legacyType: 'multiple_choice',
    questionStyle: 'application',
  },
  {
    id: 'ordering',
    label: 'Ordering / Sequence',
    shortLabel: 'Ordering',
    category: 'interactive',
    categoryLabel: 'Interactive & Applied',
    description: 'Arrange steps or events in exact order',
    legacyType: 'multiple_choice',
    questionStyle: 'application',
  },
  {
    id: 'structured',
    label: 'Structured Multi-Part (a, b, c)',
    shortLabel: 'Multi-Part',
    category: 'interactive',
    categoryLabel: 'Interactive & Applied',
    description: 'Exam-style multipart breakdown with sub-marks',
    legacyType: 'open_explanation',
    questionStyle: 'structured',
  },
  {
    id: 'rating_scale',
    label: 'Rating / Likert Scale',
    shortLabel: 'Rating Scale',
    category: 'interactive',
    categoryLabel: 'Interactive & Applied',
    description: 'Linear 1–5 or 1–10 confidence or evaluation scale',
    legacyType: 'multiple_choice',
    questionStyle: 'scenario',
  },

  // Media & Code
  {
    id: 'code_challenge',
    label: 'Code Challenge',
    shortLabel: 'Code Challenge',
    category: 'media',
    categoryLabel: 'Media & Code',
    description: 'Syntax-highlighted snippet with output or MCQ',
    legacyType: 'code_media_challenge',
    questionStyle: 'application',
  },
  {
    id: 'diagram_interpretation',
    label: 'Diagram / Image Analysis',
    shortLabel: 'Diagram / Image',
    category: 'media',
    categoryLabel: 'Media & Code',
    description: 'Visual diagram prompt with MCQ or written key',
    legacyType: 'code_media_challenge',
    questionStyle: 'diagram_interpretation',
  },
];

export function getFormatMeta(format: CreatorQuestionFormat): QuestionFormatMeta {
  return (
    CREATOR_QUESTION_FORMAT_CATALOG.find((f) => f.id === format) ||
    CREATOR_QUESTION_FORMAT_CATALOG[0]
  );
}

/**
 * Resolves the effective CreatorQuestionFormat for any Question object,
 * handling both newly authored questions and legacy imported quizzes.
 */
export function resolveQuestionFormat(q: Partial<Question> & {
  selectedCorrectOptions?: string[];
  ratingMin?: number;
  ratingMax?: number;
  imageUrl?: string;
  codeSnippet?: string;
}): CreatorQuestionFormat {
  if (q.authoring_format) {
    return q.authoring_format;
  }
  if (q.matching_pairs && q.matching_pairs.length > 0) {
    return 'matching';
  }
  if (q.sequence_items && q.sequence_items.length > 0) {
    return 'ordering';
  }
  if (q.rating_scale || (typeof q.ratingMin === 'number' && typeof q.ratingMax === 'number')) {
    return 'rating_scale';
  }
  if (
    (q.correct_answers && q.correct_answers.length > 0) ||
    (q.selectedCorrectOptions && q.selectedCorrectOptions.length > 0)
  ) {
    return 'multi_select';
  }
  if (q.sub_parts && q.sub_parts.length > 0) {
    return 'structured';
  }
  if (q.question_style === 'true_false') {
    return 'true_false';
  }
  if (
    q.type === 'multiple_choice' &&
    q.options &&
    q.options.length === 2 &&
    q.options[0]?.toLowerCase() === 'true' &&
    q.options[1]?.toLowerCase() === 'false'
  ) {
    return 'true_false';
  }
  if (q.question_style === 'mathematical') {
    return 'mathematical';
  }
  if (q.question_style === 'diagram_interpretation' || (q.type === 'code_media_challenge' && (q.image_url || q.imageUrl) && !(q.code_snippet || q.codeSnippet))) {
    return 'diagram_interpretation';
  }
  if (q.type === 'code_media_challenge' || Boolean(q.code_snippet || q.codeSnippet)) {
    return 'code_challenge';
  }
  if (q.type === 'fill_in_blank') {
    if (q.blank_context && (q.blank_context.prefix || q.blank_context.suffix || (q.blank_context.word_bank && q.blank_context.word_bank.length > 0))) {
      return 'fill_in_blank';
    }
    return q.question_style === 'fill_in_blank' ? 'fill_in_blank' : 'short_answer';
  }
  if (q.type === 'open_explanation') {
    return q.question_style === 'structured' ? 'structured' : 'long_answer';
  }
  return 'multiple_choice';
}

/**
 * Deterministic shuffle seeded by question id/title so items don't jitter on re-render.
 */
export function deterministicShuffle<T>(items: T[], seedInput: number | string): T[] {
  const list = [...items];
  if (list.length <= 1) return list;

  let seed = 0;
  const seedStr = String(seedInput || 'quizme');
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  if (seed === 0) seed = 42;

  for (let i = list.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }

  // Ensure ordering items don't accidentally stay in exact original order if >= 2 unique items
  const allSame = list.every((val, idx) => val === items[idx]);
  if (allSame && list.length >= 2) {
    const first = list.shift()!;
    list.push(first);
  }
  return list;
}

export function formatMatchingSummary(pairs: MatchingPair[]): string {
  return pairs
    .filter((p) => p.left.trim() || p.right.trim())
    .map((p) => `${p.left.trim()} → ${p.right.trim()}`)
    .join('; ');
}

export function formatOrderingSummary(items: string[]): string {
  return items
    .map((item, idx) => `${idx + 1}. ${item.trim()}`)
    .join(' → ');
}

export function formatStructuredSummary(parts: QuestionSubPart[]): string {
  return parts
    .map((p) => `${p.label} ${p.expectedAnswer || p.correct_answer || p.prompt}`)
    .join(' | ');
}

export function buildRatingScaleOptions(cfg?: RatingScaleConfig | null): number[] {
  const min = cfg?.min ?? 1;
  const max = cfg?.max ?? 5;
  const clampedMax = Math.min(10, Math.max(min + 1, max));
  const vals: number[] = [];
  for (let i = min; i <= clampedMax; i++) {
    vals.push(i);
  }
  return vals;
}

export interface DeterministicGradeInput {
  selectedOption?: string | null;
  multiSelectAnswers?: string[];
  textAnswer?: string;
  matchingAnswers?: Record<string, string>;
  sequenceOrder?: string[];
  structuredPartAnswers?: Record<string, string>;
  ratingValue?: number | null;
}

export function gradeExtendedQuestion(
  q: Question,
  input: DeterministicGradeInput
): { isCorrect: boolean; submittedText: string; needsAiEval: boolean } {
  const format = resolveQuestionFormat(q);

  if (format === 'multi_select') {
    const chosen = (input.multiSelectAnswers || []).map((s) => s.trim()).filter(Boolean);
    const expected = (
      q.correct_answers && q.correct_answers.length > 0
        ? q.correct_answers
        : q.correct_answer
        ? q.correct_answer.split(',').map((s) => s.trim()).filter(Boolean)
        : []
    );
    const normChosen = [...new Set(chosen.map((s) => s.toLowerCase()))].sort();
    const normExpected = [...new Set(expected.map((s) => s.toLowerCase()))].sort();
    const isCorrect =
      normExpected.length > 0 &&
      normChosen.length === normExpected.length &&
      normChosen.every((val, idx) => val === normExpected[idx]);
    return {
      isCorrect,
      submittedText: chosen.join(', '),
      needsAiEval: false,
    };
  }

  if (format === 'matching') {
    const pairs = q.matching_pairs || [];
    const answers = input.matchingAnswers || {};
    const isCorrect =
      pairs.length > 0 &&
      pairs.every(
        (pair) =>
          (answers[pair.id] || '').trim().toLowerCase() === pair.right.trim().toLowerCase()
      );
    const submittedText = pairs
      .map((p) => `${p.left} → ${answers[p.id] || '—'}`)
      .join('; ');
    return { isCorrect, submittedText, needsAiEval: false };
  }

  if (format === 'ordering') {
    const expected = q.sequence_items || [];
    const userSeq = input.sequenceOrder || [];
    const isCorrect =
      expected.length > 0 &&
      userSeq.length === expected.length &&
      expected.every(
        (item, idx) => (userSeq[idx] || '').trim().toLowerCase() === item.trim().toLowerCase()
      );
    return {
      isCorrect,
      submittedText: formatOrderingSummary(userSeq),
      needsAiEval: false,
    };
  }

  if (format === 'rating_scale') {
    const val = input.ratingValue;
    const target = q.rating_scale?.targetValue;
    const isCorrect =
      val !== null &&
      val !== undefined &&
      (typeof target === 'number' ? val === target : true);
    return {
      isCorrect,
      submittedText: val !== null && val !== undefined ? String(val) : '',
      needsAiEval: false,
    };
  }

  if (format === 'structured') {
    const parts = q.sub_parts || [];
    const partAnswers = input.structuredPartAnswers || {};
    const combined = parts
      .map((p) => `${p.label} ${partAnswers[p.label] || ''}`.trim())
      .filter(Boolean)
      .join(' | ');

    if (parts.length > 0 && parts.every((p) => Boolean((p.expectedAnswer || p.correct_answer)?.trim()))) {
      const matchedCount = parts.filter((p) => {
        const ans = (partAnswers[p.label] || '').trim();
        const key = (p.expectedAnswer || p.correct_answer || '').trim();
        if (!ans) return false;
        return (
          ans.toLowerCase() === key.toLowerCase() ||
          areMathAnswersEquivalent(ans, key) ||
          (key.length >= 4 && ans.toLowerCase().includes(key.toLowerCase()))
        );
      }).length;
      return {
        isCorrect: matchedCount === parts.length,
        submittedText: combined || input.textAnswer || '',
        needsAiEval: false,
      };
    }

    return {
      isCorrect: false,
      submittedText: combined || input.textAnswer || '',
      needsAiEval: true,
    };
  }

  if (format === 'mathematical') {
    const raw = (input.textAnswer || input.selectedOption || '').trim();
    const isCorrect =
      raw.toLowerCase() === q.correct_answer.trim().toLowerCase() ||
      areMathAnswersEquivalent(raw, q.correct_answer);
    return { isCorrect, submittedText: raw, needsAiEval: false };
  }

  if (format === 'long_answer') {
    const raw = (input.textAnswer || '').trim();
    const rubric = q.rubric || [];
    if (rubric.length > 0) {
      const lower = raw.toLowerCase();
      const hits = rubric.filter((r) => lower.includes(r.trim().toLowerCase())).length;
      const threshold = Math.max(1, Math.ceil(rubric.length * 0.5));
      return {
        isCorrect: hits >= threshold,
        submittedText: raw,
        needsAiEval: true,
      };
    }
    return {
      isCorrect: raw.toLowerCase() === q.correct_answer.trim().toLowerCase(),
      submittedText: raw,
      needsAiEval: true,
    };
  }

  if (
    format === 'code_challenge' ||
    format === 'diagram_interpretation'
  ) {
    if (q.options && q.options.length > 0) {
      const chosen = (input.selectedOption || '').trim();
      return {
        isCorrect: chosen.toLowerCase() === q.correct_answer.trim().toLowerCase(),
        submittedText: chosen,
        needsAiEval: false,
      };
    }
    const raw = (input.textAnswer || '').trim();
    return {
      isCorrect:
        raw.toLowerCase() === q.correct_answer.trim().toLowerCase() ||
        areMathAnswersEquivalent(raw, q.correct_answer),
      submittedText: raw,
      needsAiEval: false,
    };
  }

  if (format === 'fill_in_blank' || format === 'short_answer') {
    const raw = (input.textAnswer || '').trim();
    return {
      isCorrect:
        raw.toLowerCase() === q.correct_answer.trim().toLowerCase() ||
        areMathAnswersEquivalent(raw, q.correct_answer),
      submittedText: raw,
      needsAiEval: false,
    };
  }

  // multiple_choice, true_false, dropdown
  const chosen = (input.selectedOption || '').trim();
  const isCorrect =
    chosen.toLowerCase() === q.correct_answer.trim().toLowerCase() ||
    (q.question_style === 'mathematical' && areMathAnswersEquivalent(chosen, q.correct_answer));
  return {
    isCorrect,
    submittedText: chosen,
    needsAiEval: false,
  };
}
