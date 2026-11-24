import { auth } from '../lib/firebase';
import { apiFetch } from '../lib/apiClient';
import { QuizHistoryRecord } from '../components/HistoryView';
import { SavedQuizDocument, UserProfileDocument } from './firestore';

// 1. User Profile Sync with PostgreSQL
export async function fetchRelationalProfile(): Promise<UserProfileDocument | null> {
  try {
    if (!auth.currentUser) return null;

    const res = await apiFetch('/api/db/profile');
    if (!res.ok) return null;
    const json = await res.json();
    return json.profile || null;
  } catch {
    return null;
  }
}

export async function updateRelationalProfile(updates: Partial<UserProfileDocument>): Promise<boolean> {
  try {
    if (!auth.currentUser) return false;

    const res = await apiFetch('/api/db/profile', {
      method: 'POST',
      body: JSON.stringify(updates),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// 2. Global Leaderboard from PostgreSQL
export async function fetchRelationalLeaderboard(): Promise<any[]> {
  try {
    const res = await apiFetch('/api/db/leaderboard');
    if (!res.ok) return [];
    const json = await res.json();
    return json.leaders || [];
  } catch {
    return [];
  }
}

// 3. Quizzes from PostgreSQL
export async function fetchRelationalQuizzes(): Promise<SavedQuizDocument[]> {
  try {
    const res = await apiFetch('/api/db/quizzes');
    if (!res.ok) return [];
    const json = await res.json();
    return json.quizzes || [];
  } catch {
    return [];
  }
}

export async function saveRelationalQuiz(quiz: SavedQuizDocument): Promise<boolean> {
  try {
    if (!auth.currentUser) return false;

    const res = await apiFetch('/api/db/quizzes', {
      method: 'POST',
      body: JSON.stringify(quiz),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// 4. Quiz History in PostgreSQL
export async function fetchRelationalHistory(): Promise<QuizHistoryRecord[]> {
  try {
    if (!auth.currentUser) return [];

    const res = await apiFetch('/api/db/history');
    if (!res.ok) return [];
    const json = await res.json();
    return json.history || [];
  } catch {
    return [];
  }
}

export async function saveRelationalHistory(record: QuizHistoryRecord): Promise<boolean> {
  try {
    if (!auth.currentUser) return false;

    const res = await apiFetch('/api/db/history', {
      method: 'POST',
      body: JSON.stringify(record),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteRelationalHistory(recordId: string): Promise<boolean> {
  try {
    if (!auth.currentUser || !recordId) return false;

    const res = await apiFetch(`/api/db/history/${encodeURIComponent(recordId)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function clearRelationalHistory(): Promise<boolean> {
  try {
    if (!auth.currentUser) return false;

    const res = await apiFetch('/api/db/history', {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

// 5. Worksheet Scanner API
export async function scanWorksheetFile(params: {
  imageBase64?: string;
  mimeType?: string;
  textSnippet?: string;
  fileName?: string;
}): Promise<any> {
  const res = await apiFetch('/api/scan-worksheet', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Failed to scan worksheet');
  }
  return res.json();
}
