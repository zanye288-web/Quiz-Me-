import type { IntelligentNote } from '../types/learningSystem';
import type { Question, QuizResponse } from '../types/quiz';
import type {
  DownloadJobStatus,
  DownloadPackageKind,
  OfflineDownloadRecord,
} from '../types/customizationExport';
import { computeSimpleContentChecksum } from './documentSanitizerAndParser';
import { idbDelete, idbGet, idbPut } from './idbStorage';
import { cacheQuizForOffline } from './offline';

const DOWNLOAD_INDEX_KEY = 'quizme_offline_downloads_v1';
const EVENTS_NAME = 'quizme:downloads-changed';

export interface OfflinePackPayload {
  kind: DownloadPackageKind;
  title: string;
  quiz?: QuizResponse;
  quizzes?: QuizResponse[];
  studyNote?: IntelligentNote;
  questionBankItems?: Question[];
  downloadedAt: string;
  includeAnswers: boolean;
  includeExplanations: boolean;
}

export function computePackageContentHash(payload: {
  quiz?: QuizResponse;
  quizzes?: QuizResponse[];
  studyNote?: IntelligentNote;
  questionBankItems?: Question[];
}): string {
  const canonical = JSON.stringify({
    quiz: payload.quiz
      ? { title: payload.quiz.quiz_title, q: payload.quiz.questions }
      : undefined,
    quizzes: payload.quizzes?.map((qz) => ({
      title: qz.quiz_title,
      q: qz.questions,
    })),
    studyNote: payload.studyNote
      ? {
          title: payload.studyNote.topic,
          keyConcepts: payload.studyNote.keyConcepts,
          detailedExplanation: payload.studyNote.detailedExplanation,
        }
      : undefined,
    questionBankItems: payload.questionBankItems,
  });
  return computeSimpleContentChecksum(canonical);
}

function sanitizeQuizForOfflineStorage(
  quiz: QuizResponse,
  includeAnswers: boolean,
  includeExplanations: boolean
): QuizResponse {
  return {
    ...quiz,
    questions: (quiz.questions || []).map((q) => ({
      ...q,
      correct_answer: includeAnswers ? q.correct_answer : '',
      explanation: includeExplanations ? q.explanation : '',
    })),
  };
}

function notifyDownloadsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENTS_NAME));
  }
}

export function loadOfflineDownloads(): OfflineDownloadRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(DOWNLOAD_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineDownloads(records: OfflineDownloadRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DOWNLOAD_INDEX_KEY, JSON.stringify(records));
      notifyDownloadsChanged();
    }
  } catch {
    // non-fatal
  }
}

export function findDuplicateDownload(
  sourceId: string,
  kind: DownloadPackageKind,
  includeAnswers: boolean,
  includeExplanations: boolean
): OfflineDownloadRecord | null {
  const list = loadOfflineDownloads();
  return (
    list.find(
      (r) =>
        r.sourceId === sourceId &&
        r.kind === kind &&
        r.includeAnswers === includeAnswers &&
        r.includeExplanations === includeExplanations &&
        r.status !== 'cancelled' &&
        r.status !== 'error'
    ) || null
  );
}

export async function startOfflineDownload(input: {
  sourceId: string;
  kind: DownloadPackageKind;
  title: string;
  subtitle?: string;
  includeAnswers: boolean;
  includeExplanations: boolean;
  quiz?: QuizResponse;
  quizzes?: QuizResponse[];
  studyNote?: IntelligentNote;
  questionBankItems?: Question[];
  folderId?: string;
  startPaused?: boolean;
}): Promise<{
  record: OfflineDownloadRecord;
  duplicate: boolean;
}> {
  const existing = findDuplicateDownload(
    input.sourceId,
    input.kind,
    input.includeAnswers,
    input.includeExplanations
  );
  if (existing && existing.status === 'completed') {
    return { record: existing, duplicate: true };
  }

  const contentHash = computePackageContentHash(input);
  const now = new Date().toISOString();

  const sanitizedQuiz = input.quiz
    ? sanitizeQuizForOfflineStorage(
        input.quiz,
        input.includeAnswers,
        input.includeExplanations
      )
    : undefined;

  const sanitizedQuizzes = input.quizzes?.map((q) =>
    sanitizeQuizForOfflineStorage(q, input.includeAnswers, input.includeExplanations)
  );

  const sanitizedBank = input.questionBankItems?.map((q) => ({
    ...q,
    correct_answer: input.includeAnswers ? q.correct_answer : '',
    explanation: input.includeExplanations ? q.explanation : '',
  }));

  const payload: OfflinePackPayload = {
    kind: input.kind,
    title: input.title,
    quiz: sanitizedQuiz,
    quizzes: sanitizedQuizzes,
    studyNote: input.studyNote,
    questionBankItems: sanitizedBank,
    downloadedAt: now,
    includeAnswers: input.includeAnswers,
    includeExplanations: input.includeExplanations,
  };

  const jsonStr = JSON.stringify(payload);
  const totalBytes = new TextEncoder().encode(jsonStr).byteLength;
  const recordId =
    existing?.id || `dl_${input.kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  // Persist payload in IndexedDB immediately so pause/resume works reliably without data loss
  await idbPut('offline_packs', recordId, payload);

  if (!input.startPaused && sanitizedQuiz) {
    cacheQuizForOffline(recordId, sanitizedQuiz);
  }

  const nextRecord: OfflineDownloadRecord = {
    id: recordId,
    sourceId: input.sourceId,
    kind: input.kind,
    title: input.title,
    subtitle: input.subtitle,
    includeAnswers: input.includeAnswers,
    includeExplanations: input.includeExplanations,
    status: input.startPaused ? 'paused' : 'completed',
    progressPct: input.startPaused ? 40 : 100,
    totalBytes,
    downloadedBytes: input.startPaused ? Math.round(totalBytes * 0.4) : totalBytes,
    contentHash,
    version: (existing?.version || 0) + 1,
    hasUpdateAvailable: false,
    folderId: input.folderId,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const current = loadOfflineDownloads().filter((r) => r.id !== recordId);
  saveOfflineDownloads([nextRecord, ...current]);
  return { record: nextRecord, duplicate: false };
}

export async function updateDownloadStatus(
  recordId: string,
  action: 'pause' | 'resume' | 'retry' | 'cancel' | 'fail',
  errorMessage?: string
): Promise<OfflineDownloadRecord | null> {
  const list = loadOfflineDownloads();
  const idx = list.findIndex((r) => r.id === recordId);
  if (idx === -1) return null;

  const target = list[idx];
  let nextStatus: DownloadJobStatus = target.status;
  let nextPct = target.progressPct;
  let nextDownloaded = target.downloadedBytes;

  if (action === 'pause') {
    nextStatus = 'paused';
    nextPct = Math.min(90, Math.max(25, target.progressPct));
    nextDownloaded = Math.round((target.totalBytes * nextPct) / 100);
  } else if (action === 'resume' || action === 'retry') {
    nextStatus = 'completed';
    nextPct = 100;
    nextDownloaded = target.totalBytes;
    const payload = await idbGet<OfflinePackPayload>('offline_packs', recordId);
    if (payload?.quiz) {
      cacheQuizForOffline(recordId, payload.quiz);
    }
  } else if (action === 'cancel') {
    nextStatus = 'cancelled';
    nextPct = 0;
    nextDownloaded = 0;
  } else if (action === 'fail') {
    nextStatus = 'error';
  }

  const updated: OfflineDownloadRecord = {
    ...target,
    status: nextStatus,
    progressPct: nextPct,
    downloadedBytes: nextDownloaded,
    errorMessage: action === 'fail' ? errorMessage || 'Download interrupted' : undefined,
    updatedAt: new Date().toISOString(),
  };
  const nextList = [...list];
  nextList[idx] = updated;
  saveOfflineDownloads(nextList);
  return updated;
}

export async function deleteOfflineDownload(recordId: string): Promise<void> {
  await idbDelete('offline_packs', recordId);
  const next = loadOfflineDownloads().filter((r) => r.id !== recordId);
  saveOfflineDownloads(next);
}

export function checkOfflineContentUpdates(
  liveSources: Array<{
    sourceId: string;
    kind: DownloadPackageKind;
    latestHash: string;
  }>
): OfflineDownloadRecord[] {
  const sourceMap = new Map(
    liveSources.map((s) => [`${s.kind}:${s.sourceId}`, s.latestHash])
  );
  let changed = false;
  const updated = loadOfflineDownloads().map((rec) => {
    const liveHash = sourceMap.get(`${rec.kind}:${rec.sourceId}`);
    if (liveHash && liveHash !== rec.contentHash) {
      changed = true;
      return {
        ...rec,
        hasUpdateAvailable: true,
        latestHash: liveHash,
        status: rec.status === 'completed' ? ('update_available' as const) : rec.status,
      };
    }
    return rec;
  });

  if (changed) {
    saveOfflineDownloads(updated);
  }
  return updated;
}

export async function refreshOfflineDownload(
  recordId: string,
  newPayload: {
    title?: string;
    quiz?: QuizResponse;
    quizzes?: QuizResponse[];
    studyNote?: IntelligentNote;
    questionBankItems?: Question[];
  }
): Promise<OfflineDownloadRecord | null> {
  const list = loadOfflineDownloads();
  const existing = list.find((r) => r.id === recordId);
  if (!existing) return null;

  const refreshed = await startOfflineDownload({
    sourceId: existing.sourceId,
    kind: existing.kind,
    title: newPayload.title || existing.title,
    subtitle: existing.subtitle,
    includeAnswers: existing.includeAnswers,
    includeExplanations: existing.includeExplanations,
    quiz: newPayload.quiz,
    quizzes: newPayload.quizzes,
    studyNote: newPayload.studyNote,
    questionBankItems: newPayload.questionBankItems,
    folderId: existing.folderId,
  });

  // Preserve & increment version cleanly
  const nextList = loadOfflineDownloads().map((r) =>
    r.id === refreshed.record.id
      ? {
          ...r,
          version: existing.version + 1,
          hasUpdateAvailable: false,
          status: 'completed' as const,
        }
      : r
  );
  saveOfflineDownloads(nextList);
  return nextList.find((r) => r.id === refreshed.record.id) || refreshed.record;
}

export async function loadOfflinePackPayload(
  recordId: string
): Promise<OfflinePackPayload | null> {
  return idbGet<OfflinePackPayload>('offline_packs', recordId);
}

export async function resolveOfflineQuizForPlay(
  recordId: string,
  collectionQuizIndex = 0
): Promise<QuizResponse | null> {
  const payload = await loadOfflinePackPayload(recordId);
  if (!payload) return null;

  if (payload.quiz) {
    return payload.quiz;
  }
  if (payload.quizzes && payload.quizzes.length > 0) {
    return payload.quizzes[collectionQuizIndex] || payload.quizzes[0];
  }
  if (payload.questionBankItems && payload.questionBankItems.length > 0) {
    return {
      app_name: 'Quiz Me!',
      persona: 'Student',
      quiz_title: `${payload.title} (Offline Bank)`,
      summary: `Offline question bank (${payload.questionBankItems.length} items)`,
      difficulty: 'Intermediate',
      questions: payload.questionBankItems,
      tags: ['offline', 'question-bank'],
      created_at: payload.downloadedAt,
    };
  }
  return null;
}

export function subscribeOfflineDownloads(
  callback: (records: OfflineDownloadRecord[]) => void
): () => void {
  callback(loadOfflineDownloads());
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback(loadOfflineDownloads());
  window.addEventListener(EVENTS_NAME, handler);
  return () => window.removeEventListener(EVENTS_NAME, handler);
}
