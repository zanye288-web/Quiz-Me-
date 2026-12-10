import { PRESET_TOPICS } from '../data/presets';
import { QuizResponse } from '../types/quiz';

const OFFLINE_QUIZZES_KEY = 'quizme_offline_cached_quizzes_v1';

/**
 * Register Service Worker if supported by the browser
 */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  // Never intercept Vite dev ESM modules with a caching Service Worker;
  // also unregister any previously installed SW and clear old shell caches in dev mode.
  const isDevMode = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDevMode) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
      if ('caches' in window) {
        const cacheKeys = await caches.keys();
        await Promise.all(
          cacheKeys
            .filter((key) => key.startsWith('quizme-shell-'))
            .map((key) => caches.delete(key))
        );
      }
    } catch {
      // ignore dev cleanup errors
    }
    return null;
  }

  // Avoid registering service worker in local preview iframe if origin issues arise
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });

    if (registration.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }

    registration.addEventListener('updatefound', () => {
      const installingWorker = registration.installing;
      if (installingWorker) {
        installingWorker.addEventListener('statechange', () => {
          if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
            installingWorker.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      }
    });

    void registration.update().catch(() => {});

    return registration;
  } catch (err) {
    console.warn('[PWA] Service Worker registration failed (normal in cross-origin sandbox):', err);
    return null;
  }
}

/**
 * Ensure all core curriculum & starter quizzes are cached locally so students can study offline
 */
export function cacheCoreQuizDataOffline(): number {
  if (typeof window === 'undefined') return 0;

  try {
    const cachedMap: Record<string, QuizResponse> = {};

    PRESET_TOPICS.forEach((topic) => {
      if (topic.prebuiltStudentQuiz) {
        cachedMap[`preset_${topic.id}_student`] = topic.prebuiltStudentQuiz;
      }
      if (topic.prebuiltTeacherQuiz) {
        cachedMap[`preset_${topic.id}_teacher`] = topic.prebuiltTeacherQuiz;
      }

      // Also send message to Service Worker if active
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'CACHE_QUIZ_DATA',
          key: topic.id,
          payload: topic.prebuiltStudentQuiz,
        });
      }
    });

    localStorage.setItem(OFFLINE_QUIZZES_KEY, JSON.stringify(cachedMap));
    return Object.keys(cachedMap).length;
  } catch (err) {
    console.warn('Could not cache quizzes in local storage:', err);
    return 0;
  }
}

/**
 * Retrieve list of all cached offline quizzes
 */
export function getOfflineCachedQuizzes(): Array<{ id: string; quiz: QuizResponse }> {
  if (typeof window === 'undefined') return [];

  try {
    const raw = localStorage.getItem(OFFLINE_QUIZZES_KEY);
    if (!raw) {
      cacheCoreQuizDataOffline();
      const updated = localStorage.getItem(OFFLINE_QUIZZES_KEY);
      if (!updated) return [];
      const map = JSON.parse(updated);
      return Object.entries(map).map(([id, quiz]) => ({ id, quiz: quiz as QuizResponse }));
    }
    const map = JSON.parse(raw);
    return Object.entries(map).map(([id, quiz]) => ({ id, quiz: quiz as QuizResponse }));
  } catch {
    return [];
  }
}

/**
 * Cache an arbitrary user-created or imported quiz for offline play
 */
export function cacheQuizForOffline(id: string, quiz: QuizResponse): void {
  if (typeof window === 'undefined') return;

  try {
    const raw = localStorage.getItem(OFFLINE_QUIZZES_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[id] = quiz;
    localStorage.setItem(OFFLINE_QUIZZES_KEY, JSON.stringify(map));

    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CACHE_QUIZ_DATA',
        key: id,
        payload: quiz,
      });
    }
  } catch (err) {
    console.warn('Error caching individual quiz offline:', err);
  }
}

/**
 * Register a Service Worker Background Sync tag when supported by the browser.
 * Falls back silently to client-side online-event flushing when unsupported.
 */
export async function requestBackgroundSync(tag = 'quizme-sync-outbox'): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const syncManager = (registration as ServiceWorkerRegistration & {
      sync?: { register: (syncTag: string) => Promise<void> };
    }).sync;

    if (syncManager && typeof syncManager.register === 'function') {
      await syncManager.register(tag);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

