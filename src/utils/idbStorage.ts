export type IdbStoreName = 'fonts' | 'offline_packs' | 'managed_files' | 'kv';

const DB_NAME = 'quizme_phase13_store_v1';
const DB_VERSION = 1;
const STORES: IdbStoreName[] = ['fonts', 'offline_packs', 'managed_files', 'kv'];

const memoryFallback = new Map<string, unknown>();

function makeFallbackKey(store: IdbStoreName, key: string): string {
  return `${store}::${key}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && typeof window !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          db.createObjectStore(s);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function idbPut<T = unknown>(
  store: IdbStoreName,
  key: string,
  value: T
): Promise<void> {
  memoryFallback.set(makeFallbackKey(store, key), value);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    });
  } catch {
    // Keep memoryFallback when IDB unavailable or blocked
  }
}

export async function idbGet<T = unknown>(
  store: IdbStoreName,
  key: string
): Promise<T | null> {
  const memKey = makeFallbackKey(store, key);
  if (!hasIndexedDb()) {
    return (memoryFallback.get(memKey) as T | undefined) ?? null;
  }
  try {
    const db = await openDb();
    const res = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
    });
    if (res !== null) {
      memoryFallback.set(memKey, res);
      return res;
    }
    return (memoryFallback.get(memKey) as T | undefined) ?? null;
  } catch {
    return (memoryFallback.get(memKey) as T | undefined) ?? null;
  }
}

export async function idbDelete(store: IdbStoreName, key: string): Promise<void> {
  memoryFallback.delete(makeFallbackKey(store, key));
  if (!hasIndexedDb()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB delete failed'));
    });
  } catch {
    // ignore
  }
}

export async function idbKeys(store: IdbStoreName): Promise<string[]> {
  if (!hasIndexedDb()) {
    const prefix = `${store}::`;
    return Array.from(memoryFallback.keys())
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length));
  }
  try {
    const db = await openDb();
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAllKeys();
      req.onsuccess = () => resolve((req.result || []).map(String));
      req.onerror = () => reject(req.error || new Error('IndexedDB keys failed'));
    });
  } catch {
    return [];
  }
}

export async function estimateBrowserStorageQuota(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  estimated: boolean;
}> {
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: est.usage || 0,
        quotaBytes: est.quota || 50 * 1024 * 1024,
        estimated: true,
      };
    } catch {
      // fall through
    }
  }
  return {
    usageBytes: 0,
    quotaBytes: 50 * 1024 * 1024,
    estimated: false,
  };
}
