/**
 * Offline-First Data Synchronization Engine
 * Bridges localStorage, CacheStorage, and Service Worker message channels
 * to guarantee that the Mistake Notebook and Past Quiz History are 100% accessible offline.
 */

import { SavedMistakeItem } from '../components/MistakeNotebookView';
import { QuizHistoryRecord } from '../components/HistoryView';

export const DATA_CACHE_NAME = 'quizme-data-v5';
export const MISTAKES_LOCAL_KEY = 'quizme_mistake_notebook_records_v1';
export const HISTORY_LOCAL_KEY = 'quizme_assessment_history_v1';

/**
 * Sync Mistake Notebook records into both localStorage and Service Worker CacheStorage
 */
export async function syncMistakesToOffline(mistakes: SavedMistakeItem[]): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    // 1. Synchronous localStorage fallback
    localStorage.setItem(MISTAKES_LOCAL_KEY, JSON.stringify(mistakes));

    // 2. Direct CacheStorage persistence
    if ('caches' in window) {
      const cache = await caches.open(DATA_CACHE_NAME);
      const req = new Request('/offline-data/mistakes.json');
      const res = new Response(JSON.stringify(mistakes), {
        headers: {
          'Content-Type': 'application/json',
          'X-Offline-Synced': new Date().toISOString(),
        },
      });
      await cache.put(req, res);
    }

    // 3. Post message to active Service Worker controller
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CACHE_MISTAKES_DATA',
        payload: mistakes,
      });
    }
  } catch (err) {
    console.warn('[OfflineSync] Notice syncing mistakes to offline cache:', err);
  }
}

/**
 * Sync Quiz History records into both localStorage and Service Worker CacheStorage
 */
export async function syncHistoryToOffline(records: QuizHistoryRecord[]): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    // 1. Synchronous localStorage fallback
    localStorage.setItem(HISTORY_LOCAL_KEY, JSON.stringify(records));

    // 2. Direct CacheStorage persistence
    if ('caches' in window) {
      const cache = await caches.open(DATA_CACHE_NAME);
      const req = new Request('/offline-data/history.json');
      const res = new Response(JSON.stringify(records), {
        headers: {
          'Content-Type': 'application/json',
          'X-Offline-Synced': new Date().toISOString(),
        },
      });
      await cache.put(req, res);
    }

    // 3. Post message to active Service Worker controller
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CACHE_HISTORY_DATA',
        payload: records,
      });
    }
  } catch (err) {
    console.warn('[OfflineSync] Notice syncing history to offline cache:', err);
  }
}

/**
 * Hydrate Mistake Notebook records from CacheStorage or localStorage
 */
export async function getOfflineMistakes(): Promise<SavedMistakeItem[]> {
  if (typeof window === 'undefined') return [];

  // Try localStorage first
  try {
    const raw = localStorage.getItem(MISTAKES_LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Continue to CacheStorage fallback
  }

  // Fallback to CacheStorage
  try {
    if ('caches' in window) {
      const cache = await caches.open(DATA_CACHE_NAME);
      const response = await cache.match('/offline-data/mistakes.json');
      if (response) {
        const data = await response.json();
        if (Array.isArray(data)) {
          // Re-populate localStorage for fast sync
          localStorage.setItem(MISTAKES_LOCAL_KEY, JSON.stringify(data));
          return data;
        }
      }
    }
  } catch (err) {
    console.warn('[OfflineSync] Could not read mistakes from CacheStorage:', err);
  }

  return [];
}

/**
 * Hydrate Quiz History records from CacheStorage or localStorage
 */
export async function getOfflineHistory(): Promise<QuizHistoryRecord[]> {
  if (typeof window === 'undefined') return [];

  // Try localStorage first
  try {
    const raw = localStorage.getItem(HISTORY_LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Continue to CacheStorage fallback
  }

  // Fallback to CacheStorage
  try {
    if ('caches' in window) {
      const cache = await caches.open(DATA_CACHE_NAME);
      const response = await cache.match('/offline-data/history.json');
      if (response) {
        const data = await response.json();
        if (Array.isArray(data)) {
          localStorage.setItem(HISTORY_LOCAL_KEY, JSON.stringify(data));
          return data;
        }
      }
    }
  } catch (err) {
    console.warn('[OfflineSync] Could not read history from CacheStorage:', err);
  }

  return [];
}

/**
 * Run a full initial sync of all current data into the Service Worker cache
 */
export async function runFullOfflineSync(): Promise<{ mistakesCount: number; historyCount: number }> {
  const mistakes = await getOfflineMistakes();
  const history = await getOfflineHistory();

  await syncMistakesToOffline(mistakes);
  await syncHistoryToOffline(history);

  return {
    mistakesCount: mistakes.length,
    historyCount: history.length,
  };
}

/**
 * React hook or helper to listen for online/offline connectivity transitions
 */
export function subscribeConnectivity(onChange: (isOnline: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}
