/**
 * QUIZ-ME! — BACKGROUND SYNC SERVICE (Offline Outbox & Reconnect Engine)
 *
 * Detects device connectivity transitions (online/offline, window focus, visibility,
 * and Service Worker Background Sync events) and reliably pushes pending quiz
 * completion logs and XP updates to both Firestore and Supabase.
 */

import { QuizHistoryRecord } from '../components/HistoryView';
import { UserStats } from '../types/quiz';
import { AscensionProfile } from '../types/ascension';
import { calculateLevelFromXp } from '../utils/levelingSystem';
import { requestBackgroundSync } from '../utils/offline';
import {
  pushQuizHistoryRecordStrict,
  pushXpUpdateToFirestoreStrict,
} from './firestore';
import { saveUserQuizAttempt } from './supabaseRepository';
import { syncUserProgression } from './supabaseService';
import { getAscensionProfile } from './ascensionEngine';
import { isSupabaseConfigured } from '../lib/supabase';

export const SYNC_OUTBOX_LOCAL_KEY = 'quizme_pending_sync_outbox_v1';
export const SYNC_DB_NAME = 'quizme_background_sync_db';
export const SYNC_STORE_NAME = 'outbox';
export const SW_SYNC_TAG = 'quizme-sync-outbox';
const MAX_AUTO_RETRIES = 6;

export interface QuizAttemptSyncPayload {
  id?: string;
  userId?: string;
  quizId: string;
  quizTitle: string;
  score: number;
  totalQuestions: number;
  accuracy: number;
  timeSpentSeconds: number;
  xpEarned: number;
  mistakesCount: number;
}

export interface QuizCompletionSyncItem {
  id: string;
  type: 'quiz_completion';
  userId: string;
  record: QuizHistoryRecord;
  attemptPayload: QuizAttemptSyncPayload;
  createdAt: string;
  retryCount: number;
  lastAttemptAt?: string;
  lastError?: string;
  firestoreSynced: boolean;
  supabaseSynced: boolean;
}

export interface XpUpdateSyncItem {
  id: string;
  type: 'xp_update';
  userId: string;
  xpDelta: number;
  newTotalXp: number;
  newLevel: number;
  statsSnapshot: Partial<UserStats>;
  ascensionProfile?: AscensionProfile;
  createdAt: string;
  retryCount: number;
  lastAttemptAt?: string;
  lastError?: string;
  firestoreSynced: boolean;
  supabaseSynced: boolean;
}

export type PendingSyncItem = QuizCompletionSyncItem | XpUpdateSyncItem;

export interface BackgroundSyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  pendingQuizLogsCount: number;
  pendingXpUpdatesCount: number;
  lastSyncedAt: string | null;
  lastSyncedCount: number;
  lastError: string | null;
}

export interface FlushSyncResult {
  online: boolean;
  processed: number;
  synced: number;
  failed: number;
  remaining: number;
}

export interface BackgroundSyncAdapters {
  checkOnline: () => boolean;
  pushQuizToFirestore: (userId: string, record: QuizHistoryRecord) => Promise<void>;
  pushXpToFirestore: (
    userId: string,
    payload: {
      eventId: string;
      xpDelta: number;
      newTotalXp: number;
      newLevel: number;
      statsSnapshot?: Partial<UserStats>;
    }
  ) => Promise<unknown>;
  pushQuizToSupabase: (attempt: QuizAttemptSyncPayload) => Promise<boolean>;
  pushXpToSupabase: (
    userId: string,
    profile: AscensionProfile
  ) => Promise<{ success: boolean; error?: string }>;
  requestSwSync: () => Promise<boolean>;
}

const defaultAdapters: BackgroundSyncAdapters = {
  checkOnline: () =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  pushQuizToFirestore: pushQuizHistoryRecordStrict,
  pushXpToFirestore: pushXpUpdateToFirestoreStrict,
  pushQuizToSupabase: saveUserQuizAttempt,
  pushXpToSupabase: syncUserProgression,
  requestSwSync: () => requestBackgroundSync(SW_SYNC_TAG),
};

let adapters: BackgroundSyncAdapters = { ...defaultAdapters };

// In-memory store mirrored to IndexedDB and localStorage
let outboxItems: PendingSyncItem[] = [];
let hasLoadedLocal = false;
let hasStarted = false;
let isSyncingNow = false;
let rerunRequested = false;
let activeFlushPromise: Promise<FlushSyncResult> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let lastSyncedAt: string | null = null;
let lastSyncedCount = 0;
let lastError: string | null = null;

type StatusListener = (status: BackgroundSyncStatus) => void;
const statusListeners = new Set<StatusListener>();
const cleanupFns: Array<() => void> = [];

// ---------------------------------------------------------------------------
// Storage Persistence Helpers (IndexedDB + localStorage Fallback)
// ---------------------------------------------------------------------------

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function canUseIndexedDB(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

function readFromLocalStorage(): PendingSyncItem[] {
  if (!canUseLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(SYNC_OUTBOX_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeToLocalStorage(items: PendingSyncItem[]): void {
  if (!canUseLocalStorage()) return;
  try {
    window.localStorage.setItem(SYNC_OUTBOX_LOCAL_KEY, JSON.stringify(items));
  } catch {
    // Fallback if storage quota is tight: store trimmed quizData records in localStorage
    try {
      const compact = items.map((item) => {
        if (item.type === 'quiz_completion') {
          return {
            ...item,
            record: {
              ...item.record,
              quizData: {
                ...item.record.quizData,
                questions: [],
              },
            },
          };
        }
        return item;
      });
      window.localStorage.setItem(SYNC_OUTBOX_LOCAL_KEY, JSON.stringify(compact));
    } catch {
      // Ignore quota errors; IndexedDB & memory still retain the full payload
    }
  }
}

function openSyncDb(): Promise<IDBDatabase | null> {
  if (!canUseIndexedDB()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(SYNC_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SYNC_STORE_NAME)) {
          db.createObjectStore(SYNC_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readAllFromIndexedDB(): Promise<PendingSyncItem[]> {
  const db = await openSyncDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SYNC_STORE_NAME, 'readonly');
      const store = tx.objectStore(SYNC_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        resolve(Array.isArray(req.result) ? req.result : []);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve([]);
    }
  });
}

async function putItemToIndexedDB(item: PendingSyncItem): Promise<void> {
  const db = await openSyncDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SYNC_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SYNC_STORE_NAME);
      store.put(item);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

async function deleteItemFromIndexedDB(id: string): Promise<void> {
  const db = await openSyncDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SYNC_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SYNC_STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

async function clearIndexedDBStore(): Promise<void> {
  const db = await openSyncDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SYNC_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SYNC_STORE_NAME);
      store.clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

function ensureLoadedSync(): void {
  if (hasLoadedLocal) return;
  hasLoadedLocal = true;
  const fromLocal = readFromLocalStorage();
  if (fromLocal.length > 0) {
    outboxItems = fromLocal;
  }
}

async function hydrateFromIndexedDB(): Promise<void> {
  ensureLoadedSync();
  const idbItems = await readAllFromIndexedDB();
  if (idbItems.length === 0) return;

  const byId = new Map<string, PendingSyncItem>();
  for (const item of outboxItems) {
    byId.set(item.id, item);
  }
  for (const idbItem of idbItems) {
    const existing = byId.get(idbItem.id);
    if (!existing) {
      byId.set(idbItem.id, idbItem);
    } else {
      byId.set(idbItem.id, {
        ...idbItem,
        ...existing,
        firestoreSynced: existing.firestoreSynced || idbItem.firestoreSynced,
        supabaseSynced: existing.supabaseSynced || idbItem.supabaseSynced,
      } as PendingSyncItem);
    }
  }

  outboxItems = Array.from(byId.values()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
  writeToLocalStorage(outboxItems);
  emitStatus();
}

// ---------------------------------------------------------------------------
// Reactive Status Emission
// ---------------------------------------------------------------------------

export function getBackgroundSyncStatus(): BackgroundSyncStatus {
  ensureLoadedSync();
  const pendingQuizLogsCount = outboxItems.filter((i) => i.type === 'quiz_completion').length;
  const pendingXpUpdatesCount = outboxItems.filter((i) => i.type === 'xp_update').length;
  return {
    isOnline: adapters.checkOnline(),
    isSyncing: isSyncingNow,
    pendingCount: outboxItems.length,
    pendingQuizLogsCount,
    pendingXpUpdatesCount,
    lastSyncedAt,
    lastSyncedCount,
    lastError,
  };
}

function emitStatus(): void {
  const snapshot = getBackgroundSyncStatus();
  statusListeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // ignore subscriber error
    }
  });
}

export function subscribeBackgroundSync(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(getBackgroundSyncStatus());
  return () => {
    statusListeners.delete(listener);
  };
}

export function getPendingSyncItems(): PendingSyncItem[] {
  ensureLoadedSync();
  return [...outboxItems];
}

/**
 * Purges queued quiz completion outbox entries for a user (either a specific recordId
 * or all pending quiz completions) so cleared history records never resurrect on sync.
 */
export function removePendingQuizHistorySync(userId: string, recordId?: string): number {
  ensureLoadedSync();
  if (!userId) return 0;

  const targetItemId = recordId ? `quiz_${recordId}` : null;
  const removedIds: string[] = [];

  outboxItems = outboxItems.filter((item) => {
    const isMatch =
      item.type === 'quiz_completion' &&
      item.userId === userId &&
      (!targetItemId || item.id === targetItemId || item.record.id === recordId);

    if (isMatch) {
      removedIds.push(item.id);
      return false;
    }
    return true;
  });

  if (removedIds.length > 0) {
    writeToLocalStorage(outboxItems);
    removedIds.forEach((id) => {
      void deleteItemFromIndexedDB(id);
    });
    emitStatus();
  }

  return removedIds.length;
}

// ---------------------------------------------------------------------------
// Enqueue APIs (Idempotent Outbox)
// ---------------------------------------------------------------------------

export function enqueueQuizCompletionSync(params: {
  userId: string;
  record: QuizHistoryRecord;
  attemptPayload?: Partial<QuizAttemptSyncPayload>;
  autoFlush?: boolean;
}): QuizCompletionSyncItem {
  ensureLoadedSync();

  const itemId = `quiz_${params.record.id}`;
  const mistakesCount = (params.record.answers || []).filter((a) => !a.isCorrect).length;

  const attemptPayload: QuizAttemptSyncPayload = {
    id: params.record.id,
    userId: params.userId,
    quizId: params.attemptPayload?.quizId || params.record.id,
    quizTitle: params.record.quizTitle,
    score: params.record.score,
    totalQuestions: params.record.total,
    accuracy: params.record.percentage,
    timeSpentSeconds: params.record.timeSpentSeconds,
    xpEarned: params.record.xpEarned,
    mistakesCount: params.attemptPayload?.mistakesCount ?? mistakesCount,
  };

  const existingIndex = outboxItems.findIndex((i) => i.id === itemId);
  let savedItem: QuizCompletionSyncItem;

  if (existingIndex >= 0 && outboxItems[existingIndex].type === 'quiz_completion') {
    const existing = outboxItems[existingIndex] as QuizCompletionSyncItem;
    savedItem = {
      ...existing,
      userId: params.userId,
      record: params.record,
      attemptPayload,
    };
    outboxItems[existingIndex] = savedItem;
  } else {
    savedItem = {
      id: itemId,
      type: 'quiz_completion',
      userId: params.userId,
      record: params.record,
      attemptPayload,
      createdAt: new Date().toISOString(),
      retryCount: 0,
      firestoreSynced: false,
      supabaseSynced: false,
    };
    outboxItems.push(savedItem);
  }

  writeToLocalStorage(outboxItems);
  void putItemToIndexedDB(savedItem);
  emitStatus();

  if (adapters.checkOnline()) {
    if (params.autoFlush !== false) {
      void flushPendingSync({ reason: 'enqueue_quiz' });
    }
  } else {
    void adapters.requestSwSync();
  }

  return savedItem;
}

export function enqueueXpUpdateSync(params: {
  userId: string;
  xpDelta: number;
  newTotalXp: number;
  newLevel?: number;
  statsSnapshot?: Partial<UserStats>;
  ascensionProfile?: AscensionProfile;
  autoFlush?: boolean;
}): XpUpdateSyncItem {
  ensureLoadedSync();

  const resolvedLevel = Math.max(
    1,
    params.newLevel ?? calculateLevelFromXp(params.newTotalXp)
  );
  const delta = Math.max(0, Number(params.xpDelta || 0));

  // Coalesce with an existing completely-unsynced xp_update for the same user
  const existingIdx = outboxItems.findIndex(
    (item): item is XpUpdateSyncItem =>
      item.type === 'xp_update' &&
      item.userId === params.userId &&
      !item.firestoreSynced &&
      !item.supabaseSynced
  );

  let savedItem: XpUpdateSyncItem;

  if (existingIdx >= 0) {
    const existing = outboxItems[existingIdx] as XpUpdateSyncItem;
    savedItem = {
      ...existing,
      xpDelta: existing.xpDelta + delta,
      newTotalXp: Math.max(existing.newTotalXp, params.newTotalXp),
      newLevel: Math.max(existing.newLevel, resolvedLevel),
      statsSnapshot: {
        ...existing.statsSnapshot,
        ...params.statsSnapshot,
        xp: Math.max(existing.newTotalXp, params.newTotalXp),
        level: Math.max(existing.newLevel, resolvedLevel),
      },
      ascensionProfile: params.ascensionProfile || existing.ascensionProfile,
    };
    outboxItems[existingIdx] = savedItem;
  } else {
    savedItem = {
      id: `xp_${params.userId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: 'xp_update',
      userId: params.userId,
      xpDelta: delta,
      newTotalXp: Math.max(0, params.newTotalXp),
      newLevel: resolvedLevel,
      statsSnapshot: {
        ...params.statsSnapshot,
        xp: Math.max(0, params.newTotalXp),
        level: resolvedLevel,
      },
      ascensionProfile: params.ascensionProfile,
      createdAt: new Date().toISOString(),
      retryCount: 0,
      firestoreSynced: false,
      supabaseSynced: false,
    };
    outboxItems.push(savedItem);
  }

  writeToLocalStorage(outboxItems);
  void putItemToIndexedDB(savedItem);
  emitStatus();

  if (adapters.checkOnline()) {
    if (params.autoFlush !== false) {
      void flushPendingSync({ reason: 'enqueue_xp' });
    }
  } else {
    void adapters.requestSwSync();
  }

  return savedItem;
}

// ---------------------------------------------------------------------------
// Flush Engine (Per-Destination Partial Delivery + Retry Backoff)
// ---------------------------------------------------------------------------

function buildAscensionSnapshot(item: XpUpdateSyncItem): AscensionProfile {
  if (item.ascensionProfile) {
    return {
      ...item.ascensionProfile,
      cumulativeXp: Math.max(item.ascensionProfile.cumulativeXp, item.newTotalXp),
      level: Math.max(item.ascensionProfile.level, item.newLevel),
    };
  }

  const base = getAscensionProfile({
    xp: item.newTotalXp,
    level: item.newLevel,
    streak: item.statsSnapshot.streak ?? 1,
    hearts: item.statsSnapshot.hearts ?? 5,
    maxHearts: item.statsSnapshot.maxHearts ?? 5,
    gems: item.statsSnapshot.gems ?? 0,
    quizzesCompleted: item.statsSnapshot.quizzesCompleted ?? 0,
    totalCorrect: item.statsSnapshot.totalCorrect ?? 0,
    totalQuestions: item.statsSnapshot.totalQuestions ?? 0,
    badges: item.statsSnapshot.badges ?? [],
  });

  return {
    ...base,
    cumulativeXp: Math.max(base.cumulativeXp, item.newTotalXp),
    level: Math.max(base.level, item.newLevel),
  };
}

function scheduleRetry(delayMs: number): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (adapters.checkOnline() && outboxItems.length > 0) {
      void flushPendingSync({ reason: 'retry_backoff' });
    }
  }, delayMs);
}

export async function flushPendingSync(
  options: { force?: boolean; reason?: string } = {}
): Promise<FlushSyncResult> {
  ensureLoadedSync();

  if (activeFlushPromise) {
    rerunRequested = true;
    return activeFlushPromise;
  }

  if (!adapters.checkOnline()) {
    emitStatus();
    return {
      online: false,
      processed: 0,
      synced: 0,
      failed: 0,
      remaining: outboxItems.length,
    };
  }

  if (outboxItems.length === 0) {
    emitStatus();
    return {
      online: true,
      processed: 0,
      synced: 0,
      failed: 0,
      remaining: 0,
    };
  }

  isSyncingNow = true;
  emitStatus();

  activeFlushPromise = (async (): Promise<FlushSyncResult> => {
    let processed = 0;
    let synced = 0;
    let failed = 0;

    try {
      // Process chronologically so XP & history state evolve in order
      const snapshot = [...outboxItems].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt)
      );

      for (const item of snapshot) {
        if (!adapters.checkOnline()) {
          break;
        }
        if (!options.force && item.retryCount >= MAX_AUTO_RETRIES) {
          continue;
        }

        processed++;
        let itemError: string | undefined;

        // 1. Push to Firestore if not yet synced
        if (!item.firestoreSynced) {
          try {
            if (item.type === 'quiz_completion') {
              await adapters.pushQuizToFirestore(item.userId, item.record);
            } else {
              await adapters.pushXpToFirestore(item.userId, {
                eventId: item.id,
                xpDelta: item.xpDelta,
                newTotalXp: item.newTotalXp,
                newLevel: item.newLevel,
                statsSnapshot: item.statsSnapshot,
              });
            }
            item.firestoreSynced = true;
            // Persist partial progress immediately
            writeToLocalStorage(outboxItems);
            void putItemToIndexedDB(item);
          } catch (err: any) {
            itemError = err?.message || 'Firestore sync failed';
          }
        }

        // 2. Push to Supabase if not yet synced (or skip gracefully when Supabase is unconfigured unless custom test adapter is injected)
        if (!item.supabaseSynced) {
          const usingDefaultSupabase =
            item.type === 'quiz_completion'
              ? adapters.pushQuizToSupabase === defaultAdapters.pushQuizToSupabase
              : adapters.pushXpToSupabase === defaultAdapters.pushXpToSupabase;
          if (usingDefaultSupabase && !isSupabaseConfigured()) {
            item.supabaseSynced = true;
            writeToLocalStorage(outboxItems);
            void putItemToIndexedDB(item);
          } else {
            try {
              if (item.type === 'quiz_completion') {
                const ok = await adapters.pushQuizToSupabase({
                  ...item.attemptPayload,
                  id: item.record.id,
                  userId: item.userId,
                });
                if (!ok) {
                  throw new Error('Supabase quiz completion sync returned false');
                }
              } else {
                const profilePayload = buildAscensionSnapshot(item);
                const res = await adapters.pushXpToSupabase(item.userId, profilePayload);
                if (!res.success) {
                  throw new Error(res.error || 'Supabase XP sync failed');
                }
              }
              item.supabaseSynced = true;
              writeToLocalStorage(outboxItems);
              void putItemToIndexedDB(item);
            } catch (err: any) {
              const supaErr = err?.message || 'Supabase sync failed';
              itemError = itemError ? `${itemError}; ${supaErr}` : supaErr;
            }
          }
        }

        // 3. Finalize item: remove if both destinations succeeded, otherwise mark retry
        if (item.firestoreSynced && item.supabaseSynced) {
          outboxItems = outboxItems.filter((x) => x.id !== item.id);
          writeToLocalStorage(outboxItems);
          void deleteItemFromIndexedDB(item.id);
          synced++;
        } else {
          item.retryCount = (item.retryCount || 0) + 1;
          item.lastAttemptAt = new Date().toISOString();
          item.lastError = itemError;
          lastError = itemError || 'Sync incomplete';
          writeToLocalStorage(outboxItems);
          void putItemToIndexedDB(item);
          failed++;
        }
      }

      if (synced > 0) {
        lastSyncedAt = new Date().toISOString();
        lastSyncedCount = synced;
        if (outboxItems.length === 0) {
          lastError = null;
        }
      }

      return {
        online: adapters.checkOnline(),
        processed,
        synced,
        failed,
        remaining: outboxItems.length,
      };
    } finally {
      isSyncingNow = false;
      activeFlushPromise = null;
      emitStatus();

      if (rerunRequested && adapters.checkOnline() && outboxItems.length > 0) {
        rerunRequested = false;
        void flushPendingSync({ reason: 'rerun_after_enqueue' });
      } else {
        rerunRequested = false;
        const retryable = outboxItems.filter((i) => i.retryCount < MAX_AUTO_RETRIES);
        if (retryable.length > 0 && adapters.checkOnline()) {
          const minRetry = Math.min(...retryable.map((i) => i.retryCount));
          const delayMs = Math.min(60000, 3000 * Math.pow(2, minRetry));
          scheduleRetry(delayMs);
        }
      }
    }
  })();

  return activeFlushPromise;
}

// ---------------------------------------------------------------------------
// Lifecycle Management (Online/Offline/Visibility/ServiceWorker Listeners)
// ---------------------------------------------------------------------------

export function startBackgroundSyncService(): void {
  ensureLoadedSync();
  void hydrateFromIndexedDB();

  if (hasStarted) return;
  hasStarted = true;

  if (typeof window === 'undefined') return;

  const handleOnline = () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    // Reset retry caps when network reconnects so previously blocked items flush right away
    outboxItems = outboxItems.map((item) => ({ ...item, retryCount: 0 }));
    writeToLocalStorage(outboxItems);
    emitStatus();
    void flushPendingSync({ force: true, reason: 'window_online' });
  };

  const handleOffline = () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    emitStatus();
    if (outboxItems.length > 0) {
      void adapters.requestSwSync();
    }
  };

  const handleFocusOrVisible = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (adapters.checkOnline() && outboxItems.length > 0) {
      void flushPendingSync({ reason: 'app_active' });
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('focus', handleFocusOrVisible);
  cleanupFns.push(() => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('focus', handleFocusOrVisible);
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    cleanupFns.push(() => {
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    });
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'TRIGGER_BACKGROUND_SYNC') {
        void flushPendingSync({ force: true, reason: 'service_worker_sync' });
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    cleanupFns.push(() => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    });
  }

  if (adapters.checkOnline() && outboxItems.length > 0) {
    void flushPendingSync({ reason: 'startup' });
  }
}

export function stopBackgroundSyncService(): void {
  hasStarted = false;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  while (cleanupFns.length > 0) {
    const fn = cleanupFns.pop();
    try {
      fn?.();
    } catch {
      // ignore cleanup error
    }
  }
}

/**
 * Notify the sync service that cloud authentication is ready (e.g. Firebase Auth hydrated)
 * so any pending items queued earlier can flush immediately while online.
 */
export function notifyAuthReadyForSync(): void {
  if (adapters.checkOnline() && outboxItems.length > 0) {
    void flushPendingSync({ force: true, reason: 'auth_ready' });
  }
}

// ---------------------------------------------------------------------------
// Test Configuration & Reset Hooks
// ---------------------------------------------------------------------------

export function configureSyncAdapters(partial: Partial<BackgroundSyncAdapters>): void {
  adapters = { ...adapters, ...partial };
}

export function resetSyncAdapters(): void {
  adapters = { ...defaultAdapters };
}

export async function resetOutboxForTests(): Promise<void> {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  outboxItems = [];
  hasLoadedLocal = true;
  isSyncingNow = false;
  rerunRequested = false;
  activeFlushPromise = null;
  lastSyncedAt = null;
  lastSyncedCount = 0;
  lastError = null;
  if (canUseLocalStorage()) {
    window.localStorage.removeItem(SYNC_OUTBOX_LOCAL_KEY);
  }
  await clearIndexedDBStore();
  emitStatus();
}
