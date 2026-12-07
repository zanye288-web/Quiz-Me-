import type { QuizResponse } from '../types/quiz';

const RECENT_QUIZZES_KEY = 'quizme_qol_recent_quizzes_v1';
const FAVORITE_QUIZZES_KEY = 'quizme_qol_favorite_quizzes_v1';
const CUSTOM_SHORTCUTS_KEY = 'quizme_qol_custom_shortcuts_v1';

export interface RecentQuizEntry {
  id: string;
  title: string;
  subject?: string;
  questionCount: number;
  lastTouchedAt: string;
  kind: 'played' | 'edited' | 'exported';
  quiz?: QuizResponse;
}

export function loadRecentQuizzes(): RecentQuizEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(RECENT_QUIZZES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordRecentQuiz(
  quiz: QuizResponse,
  kind: RecentQuizEntry['kind'] = 'played'
): RecentQuizEntry[] {
  const id = `${quiz.quiz_title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${quiz.questions.length}`;
  const entry: RecentQuizEntry = {
    id,
    title: quiz.quiz_title,
    subject: quiz.subject,
    questionCount: quiz.questions.length,
    lastTouchedAt: new Date().toISOString(),
    kind,
    quiz,
  };
  const next = [entry, ...loadRecentQuizzes().filter((r) => r.id !== id)].slice(0, 12);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(RECENT_QUIZZES_KEY, JSON.stringify(next));
    }
  } catch {
    // non-fatal
  }
  return next;
}

export function loadFavoriteQuizIds(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(FAVORITE_QUIZZES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteQuizId(quizId: string): string[] {
  const current = new Set(loadFavoriteQuizIds());
  if (current.has(quizId)) current.delete(quizId);
  else current.add(quizId);
  const next = Array.from(current);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FAVORITE_QUIZZES_KEY, JSON.stringify(next));
    }
  } catch {
    // non-fatal
  }
  return next;
}

export interface ShortcutBinding {
  id: string;
  label: string;
  defaultKey: string;
  customKey: string;
}

export const DEFAULT_CUSTOMIZABLE_SHORTCUTS: ShortcutBinding[] = [
  { id: 'command_palette', label: 'Open Command Palette', defaultKey: 'Ctrl+K', customKey: 'Ctrl+K' },
  { id: 'shortcuts_help', label: 'Keyboard Shortcuts Modal', defaultKey: '?', customKey: '?' },
  { id: 'toggle_sound', label: 'Toggle Sound Effects', defaultKey: 'm', customKey: 'm' },
  { id: 'toggle_tutor', label: 'Toggle AI Tutor Drawer', defaultKey: 't', customKey: 't' },
  { id: 'open_notes', label: 'Open Notes Workspace', defaultKey: 'n', customKey: 'n' },
  { id: 'open_customization', label: 'Open Customization & Files Hub', defaultKey: 'Alt+X', customKey: 'Alt+X' },
  { id: 'open_exam_intel', label: 'Open Examination Intelligence', defaultKey: 'Alt+I', customKey: 'Alt+I' },
];

export function loadCustomShortcuts(): ShortcutBinding[] {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_CUSTOMIZABLE_SHORTCUTS;
    const raw = localStorage.getItem(CUSTOM_SHORTCUTS_KEY);
    if (!raw) return DEFAULT_CUSTOMIZABLE_SHORTCUTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_CUSTOMIZABLE_SHORTCUTS;
    const byId = new Map<string, string>(
      parsed.map((item: { id: string; customKey: string }) => [item.id, item.customKey])
    );
    return DEFAULT_CUSTOMIZABLE_SHORTCUTS.map((def) => ({
      ...def,
      customKey: byId.get(def.id) || def.defaultKey,
    }));
  } catch {
    return DEFAULT_CUSTOMIZABLE_SHORTCUTS;
  }
}

export function saveCustomShortcut(id: string, keyCombo: string): ShortcutBinding[] {
  const clean = keyCombo.trim() || DEFAULT_CUSTOMIZABLE_SHORTCUTS.find((s) => s.id === id)?.defaultKey || '';
  const updated = loadCustomShortcuts().map((s) =>
    s.id === id ? { ...s, customKey: clean } : s
  );
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_SHORTCUTS_KEY, JSON.stringify(updated));
    }
  } catch {
    // non-fatal
  }
  return updated;
}

export function resetCustomShortcuts(): ShortcutBinding[] {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(CUSTOM_SHORTCUTS_KEY);
    }
  } catch {
    // non-fatal
  }
  return DEFAULT_CUSTOMIZABLE_SHORTCUTS;
}

export function matchesShortcutEvent(e: KeyboardEvent, bindingStr: string): boolean {
  const parts = bindingStr
    .toLowerCase()
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;
  const key = parts[parts.length - 1];
  const needsCtrl = parts.includes('ctrl') || parts.includes('cmd') || parts.includes('meta');
  const needsAlt = parts.includes('alt');
  const needsShift = parts.includes('shift');

  if (needsCtrl !== (e.ctrlKey || e.metaKey)) return false;
  if (needsAlt !== e.altKey) return false;
  if (needsShift && !e.shiftKey) return false;
  return e.key.toLowerCase() === key;
}

/**
 * Immutable bounded undo/redo stack helper for authoring studios & forms.
 */
export interface UndoRedoHistory<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createUndoRedoHistory<T>(initial: T): UndoRedoHistory<T> {
  return { past: [], present: initial, future: [] };
}

export function pushUndoRedoState<T>(
  history: UndoRedoHistory<T>,
  next: T,
  maxDepth = 30
): UndoRedoHistory<T> {
  return {
    past: [...history.past, history.present].slice(-maxDepth),
    present: next,
    future: [],
  };
}

export function undoState<T>(history: UndoRedoHistory<T>): UndoRedoHistory<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoState<T>(history: UndoRedoHistory<T>): UndoRedoHistory<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}
