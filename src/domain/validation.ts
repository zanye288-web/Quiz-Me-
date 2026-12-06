// ============================================================================
// QUIZ-ME! — DOMAIN VALIDATION ENGINE
// Validates educational entities, IDs, assessment records, notes, and boundaries.
// ============================================================================

import { DomainQuestion, DomainStudyNote, DomainLearningGoal } from './entities';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_.\-]{1,128}$/;

export function isValidEntityId(id: unknown): id is string {
  if (typeof id !== 'string') return false;
  if (!VALID_ID_REGEX.test(id)) return false;
  if (id.includes('..') || id === '.') return false;
  return true;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function validateQuestion(q: unknown): ValidationResult {
  const errors: string[] = [];

  if (!q || typeof q !== 'object') {
    return { isValid: false, errors: ['Question must be a non-null object'] };
  }

  const question = q as Partial<DomainQuestion>;

  if (!question.prompt || typeof question.prompt !== 'string' || question.prompt.trim().length < 5) {
    errors.push('Question prompt must be at least 5 characters long');
  }

  if (!question.correctAnswer || typeof question.correctAnswer !== 'string' || !question.correctAnswer.trim()) {
    errors.push('Question must specify a valid correct answer');
  }

  if (question.type === 'multiple_choice') {
    if (!Array.isArray(question.options) || question.options.length < 2) {
      errors.push('Multiple-choice questions must have at least 2 distinct options');
    } else {
      const trimmedOptions = question.options.map((o) => String(o).trim().toLowerCase());
      const uniqueCount = new Set(trimmedOptions).size;
      if (uniqueCount !== question.options.length) {
        errors.push('Multiple-choice options must be unique');
      }

      const hasCorrect = question.options.some(
        (opt) => String(opt).trim().toLowerCase() === String(question.correctAnswer).trim().toLowerCase()
      );
      if (!hasCorrect) {
        errors.push('Correct answer must match one of the provided options');
      }
    }
  }

  if (question.explanation && typeof question.explanation !== 'string') {
    errors.push('Explanation must be a string');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function validateAssessmentSubmission(submission: {
  userId?: string;
  answers: Record<string, string>;
  totalQuestions: number;
}): ValidationResult {
  const errors: string[] = [];

  if (!submission.answers || typeof submission.answers !== 'object') {
    errors.push('Answers must be provided as key-value pairs');
  }

  if (!Number.isFinite(submission.totalQuestions) || submission.totalQuestions <= 0) {
    errors.push('Assessment must contain at least 1 question');
  }

  if (submission.userId !== undefined && !isValidEntityId(submission.userId)) {
    errors.push('Invalid userId format');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function validateStudyNote(note: Partial<DomainStudyNote>): ValidationResult {
  const errors: string[] = [];

  if (!note.title || typeof note.title !== 'string' || note.title.trim().length < 2 || note.title.length > 250) {
    errors.push('Study note title must be between 2 and 250 characters');
  }
  if (!note.subject || typeof note.subject !== 'string' || note.subject.trim().length < 2) {
    errors.push('Study note must include a valid subject');
  }
  if (!note.contentMarkdown || typeof note.contentMarkdown !== 'string' || note.contentMarkdown.trim().length < 10) {
    errors.push('Study note content must be at least 10 characters');
  }
  if (note.keyTakeaways && (!Array.isArray(note.keyTakeaways) || note.keyTakeaways.length > 30)) {
    errors.push('Key takeaways must be a list of at most 30 items');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function validateLearningGoal(goal: Partial<DomainLearningGoal>): ValidationResult {
  const errors: string[] = [];

  if (!goal.title || typeof goal.title !== 'string' || goal.title.trim().length < 3 || goal.title.length > 200) {
    errors.push('Learning goal title must be between 3 and 200 characters');
  }
  if (!goal.subject || typeof goal.subject !== 'string' || goal.subject.trim().length < 2) {
    errors.push('Learning goal must specify a subject');
  }
  if (
    goal.readinessPercent !== undefined &&
    (typeof goal.readinessPercent !== 'number' || goal.readinessPercent < 0 || goal.readinessPercent > 100)
  ) {
    errors.push('Readiness percent must be between 0 and 100');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}
