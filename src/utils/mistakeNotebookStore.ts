export interface SavedMistakeItem {
  id: string;
  quizTitle: string;
  subject: string;
  topic: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
  misconceptionReason: string;
  options?: string[];
  dateSaved: string;
  status: 'needs_review' | 'practicing' | 'mastered';
  practiceAttempts: number;
}

export const MISTAKES_STORAGE_KEY = 'quizme_mistake_notebook_records_v1';

export function loadSavedMistakes(): SavedMistakeItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MISTAKES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveMistakeToNotebook(
  mistake: Omit<SavedMistakeItem, 'id' | 'dateSaved' | 'status' | 'practiceAttempts'>
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadSavedMistakes();
    // Prevent duplicate entries for same question
    if (existing.some((m) => m.question === mistake.question)) return;

    const newItem: SavedMistakeItem = {
      ...mistake,
      id: `mistake_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      dateSaved: new Date().toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      status: 'needs_review',
      practiceAttempts: 0,
    };
    existing.unshift(newItem);
    localStorage.setItem(MISTAKES_STORAGE_KEY, JSON.stringify(existing.slice(0, 150)));
  } catch {
    // Storage quota or parsing error
  }
}
