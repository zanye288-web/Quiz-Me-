import type {
  ManagedFileCategory,
  ManagedFileFolder,
  ManagedFileRecord,
} from '../types/customizationExport';
import { computeSimpleContentChecksum } from './documentSanitizerAndParser';
import { loadOfflineDownloads } from './downloadManager';
import { loadSavedCustomFonts } from './fontEngine';
import { loadUserAppearancePresets } from './quizAppearanceEngine';
import { loadAllQuizTemplates } from './quizTemplateStore';

const FILES_INDEX_KEY = 'quizme_managed_files_v1';
const FOLDERS_INDEX_KEY = 'quizme_managed_folders_v1';
const STORAGE_CHANGED_EVENT = 'quizme:storage-changed';

function notifyStorageChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORAGE_CHANGED_EVENT));
  }
}

export function loadManagedFolders(): ManagedFileFolder[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(FOLDERS_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveManagedFolders(folders: ManagedFileFolder[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FOLDERS_INDEX_KEY, JSON.stringify(folders));
      notifyStorageChanged();
    }
  } catch {
    // non-fatal
  }
}

export function createManagedFolder(name: string, color = '#4f46e5'): ManagedFileFolder {
  const clean = name.trim().slice(0, 48) || 'Study Folder';
  const folder: ManagedFileFolder = {
    id: `fld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    color,
    createdAt: new Date().toISOString(),
  };
  saveManagedFolders([...loadManagedFolders(), folder]);
  return folder;
}

export function renameManagedFolder(folderId: string, newName: string): ManagedFileFolder | null {
  const clean = newName.trim().slice(0, 48);
  if (!clean) return null;
  const folders = loadManagedFolders();
  let updated: ManagedFileFolder | null = null;
  const next = folders.map((f) => {
    if (f.id === folderId) {
      updated = { ...f, name: clean };
      return updated;
    }
    return f;
  });
  if (updated) saveManagedFolders(next);
  return updated;
}

export function deleteManagedFolder(folderId: string): void {
  saveManagedFolders(loadManagedFolders().filter((f) => f.id !== folderId));
  // Safely move contained files back to Root instead of deleting user content
  const files = loadManagedFiles().map((file) =>
    file.folderId === folderId
      ? { ...file, folderId: null, updatedAt: new Date().toISOString() }
      : file
  );
  saveManagedFiles(files);
}

export function loadManagedFiles(): ManagedFileRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(FILES_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveManagedFiles(records: ManagedFileRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FILES_INDEX_KEY, JSON.stringify(records));
      notifyStorageChanged();
    }
  } catch {
    // non-fatal
  }
}

export function registerManagedFile(input: {
  id?: string;
  name: string;
  category: ManagedFileCategory;
  mimeType: string;
  sizeBytes: number;
  contentHash?: string;
  folderId?: string | null;
  sourceRefId?: string;
}): ManagedFileRecord {
  const now = new Date().toISOString();
  const list = loadManagedFiles();
  const contentHash =
    input.contentHash ||
    computeSimpleContentChecksum(`${input.category}:${input.name}:${input.sizeBytes}`);

  const record: ManagedFileRecord = {
    id: input.id || `file_${input.category}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim() || 'Untitled File',
    category: input.category,
    mimeType: input.mimeType || 'application/octet-stream',
    sizeBytes: Math.max(0, Math.round(input.sizeBytes)),
    contentHash,
    folderId: input.folderId ?? null,
    sourceRefId: input.sourceRefId,
    trashedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const filtered = list.filter((f) => f.id !== record.id);
  saveManagedFiles([record, ...filtered]);
  return record;
}

export function renameManagedFile(fileId: string, newName: string): ManagedFileRecord | null {
  const clean = newName.trim().slice(0, 120);
  if (!clean) return null;
  const list = loadManagedFiles();
  let updated: ManagedFileRecord | null = null;
  const next = list.map((f) => {
    if (f.id === fileId) {
      updated = { ...f, name: clean, updatedAt: new Date().toISOString() };
      return updated;
    }
    return f;
  });
  if (updated) saveManagedFiles(next);
  return updated;
}

export function moveManagedFileToFolder(
  fileId: string,
  folderId: string | null
): ManagedFileRecord | null {
  const list = loadManagedFiles();
  let updated: ManagedFileRecord | null = null;
  const next = list.map((f) => {
    if (f.id === fileId) {
      updated = { ...f, folderId, updatedAt: new Date().toISOString() };
      return updated;
    }
    return f;
  });
  if (updated) saveManagedFiles(next);
  return updated;
}

export function softDeleteManagedFile(fileId: string): ManagedFileRecord | null {
  const list = loadManagedFiles();
  let updated: ManagedFileRecord | null = null;
  const now = new Date().toISOString();
  const next = list.map((f) => {
    if (f.id === fileId) {
      updated = { ...f, trashedAt: now, updatedAt: now };
      return updated;
    }
    return f;
  });
  if (updated) saveManagedFiles(next);
  return updated;
}

export function restoreManagedFile(fileId: string): ManagedFileRecord | null {
  const list = loadManagedFiles();
  let updated: ManagedFileRecord | null = null;
  const next = list.map((f) => {
    if (f.id === fileId) {
      updated = { ...f, trashedAt: null, updatedAt: new Date().toISOString() };
      return updated;
    }
    return f;
  });
  if (updated) saveManagedFiles(next);
  return updated;
}

export function permanentlyDeleteManagedFile(fileId: string): void {
  saveManagedFiles(loadManagedFiles().filter((f) => f.id !== fileId));
}

export function emptyTrash(): number {
  const all = loadManagedFiles();
  const active = all.filter((f) => !f.trashedAt);
  const removed = all.length - active.length;
  saveManagedFiles(active);
  return removed;
}

export function syncManagedFilesFromWorkspaceStores(): ManagedFileRecord[] {
  const existing = loadManagedFiles();
  const bySourceRef = new Map<string, ManagedFileRecord>();
  for (const item of existing) {
    if (item.sourceRefId) bySourceRef.set(`${item.category}:${item.sourceRefId}`, item);
  }

  const next = [...existing];
  const now = new Date().toISOString();
  const ensure = (
    sourceRefId: string,
    category: ManagedFileCategory,
    name: string,
    mimeType: string,
    sizeBytes: number,
    contentHash: string,
    folderId?: string | null
  ) => {
    const key = `${category}:${sourceRefId}`;
    if (!bySourceRef.has(key)) {
      const rec: ManagedFileRecord = {
        id: `file_${category}_${sourceRefId}`,
        name,
        category,
        mimeType,
        sizeBytes: Math.max(0, sizeBytes),
        contentHash,
        folderId: folderId ?? null,
        sourceRefId,
        trashedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      next.unshift(rec);
      bySourceRef.set(key, rec);
    }
  };

  for (const dl of loadOfflineDownloads()) {
    ensure(
      dl.id,
      'download',
      `${dl.title} (${dl.kind.replace('_', ' ')})`,
      'application/json',
      dl.totalBytes,
      dl.contentHash,
      dl.folderId ?? null
    );
  }

  for (const font of loadSavedCustomFonts()) {
    ensure(
      font.id,
      'font',
      `${font.name} (${font.format.toUpperCase()})`,
      `font/${font.format}`,
      font.sizeBytes || 42000,
      computeSimpleContentChecksum(`font:${font.id}:${font.name}`)
    );
  }

  for (const tpl of loadAllQuizTemplates().filter((t) => !t.isBuiltIn)) {
    ensure(
      tpl.id,
      'template',
      `${tpl.name} (Template)`,
      'application/json',
      1800,
      computeSimpleContentChecksum(JSON.stringify(tpl))
    );
  }

  saveManagedFiles(next);
  return next;
}

export interface DuplicateFileGroup {
  contentHash: string;
  files: ManagedFileRecord[];
  reclaimableBytes: number;
}

export function scanDuplicateManagedFiles(): DuplicateFileGroup[] {
  const active = loadManagedFiles().filter((f) => !f.trashedAt);
  const groups = new Map<string, ManagedFileRecord[]>();
  for (const file of active) {
    const arr = groups.get(file.contentHash) || [];
    arr.push(file);
    groups.set(file.contentHash, arr);
  }

  const duplicates: DuplicateFileGroup[] = [];
  for (const [contentHash, files] of groups.entries()) {
    if (files.length > 1) {
      const sorted = [...files].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const reclaimableBytes = sorted.slice(1).reduce((sum, f) => sum + f.sizeBytes, 0);
      duplicates.push({ contentHash, files: sorted, reclaimableBytes });
    }
  }
  return duplicates;
}

export function deduplicateManagedFilesToTrash(): {
  movedCount: number;
  reclaimedBytes: number;
} {
  const groups = scanDuplicateManagedFiles();
  let movedCount = 0;
  let reclaimedBytes = 0;
  for (const grp of groups) {
    // Keep index 0 (most recently updated), soft-delete remaining duplicates
    for (const dup of grp.files.slice(1)) {
      softDeleteManagedFile(dup.id);
      movedCount += 1;
      reclaimedBytes += dup.sizeBytes;
    }
  }
  return { movedCount, reclaimedBytes };
}

export type FileSortField = 'name' | 'date' | 'size' | 'type';

export function queryManagedFiles(options: {
  search?: string;
  category?: ManagedFileCategory | 'all';
  folderId?: string | 'all' | 'root';
  includeTrashed?: boolean;
  sortBy?: FileSortField;
  sortOrder?: 'asc' | 'desc';
}): ManagedFileRecord[] {
  const q = (options.search || '').trim().toLowerCase();
  const sortBy = options.sortBy || 'date';
  const dir = options.sortOrder === 'asc' ? 1 : -1;

  return loadManagedFiles()
    .filter((f) => {
      const isTrashed = Boolean(f.trashedAt);
      if (options.includeTrashed) {
        if (!isTrashed) return false;
      } else if (isTrashed) {
        return false;
      }
      if (options.category && options.category !== 'all' && f.category !== options.category) {
        return false;
      }
      if (options.folderId === 'root' && f.folderId !== null) {
        return false;
      }
      if (
        options.folderId &&
        options.folderId !== 'all' &&
        options.folderId !== 'root' &&
        f.folderId !== options.folderId
      ) {
        return false;
      }
      if (q && !f.name.toLowerCase().includes(q) && !f.category.includes(q)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
      if (sortBy === 'size') return (a.sizeBytes - b.sizeBytes) * dir;
      if (sortBy === 'type') return a.category.localeCompare(b.category) * dir;
      return a.updatedAt.localeCompare(b.updatedAt) * dir;
    });
}

export interface StorageBreakdownReport {
  totalTrackedBytes: number;
  trashedBytes: number;
  activeCount: number;
  trashedCount: number;
  byCategory: Record<ManagedFileCategory, { count: number; bytes: number }>;
  browserQuotaBytes: number | null;
  browserUsageBytes: number | null;
}

export async function getStorageBreakdownReport(): Promise<StorageBreakdownReport> {
  const files = loadManagedFiles();
  const byCategory: Record<ManagedFileCategory, { count: number; bytes: number }> = {
    download: { count: 0, bytes: 0 },
    import: { count: 0, bytes: 0 },
    font: { count: 0, bytes: 0 },
    export: { count: 0, bytes: 0 },
    template: { count: 0, bytes: 0 },
  };

  let totalTrackedBytes = 0;
  let trashedBytes = 0;
  let activeCount = 0;
  let trashedCount = 0;

  for (const f of files) {
    if (f.trashedAt) {
      trashedBytes += f.sizeBytes;
      trashedCount += 1;
    } else {
      activeCount += 1;
      totalTrackedBytes += f.sizeBytes;
      byCategory[f.category].count += 1;
      byCategory[f.category].bytes += f.sizeBytes;
    }
  }

  let browserQuotaBytes: number | null = null;
  let browserUsageBytes: number | null = null;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      browserQuotaBytes = typeof est.quota === 'number' ? est.quota : null;
      browserUsageBytes = typeof est.usage === 'number' ? est.usage : null;
    }
  } catch {
    // unsupported in headless node test
  }

  return {
    totalTrackedBytes,
    trashedBytes,
    activeCount,
    trashedCount,
    byCategory,
    browserQuotaBytes,
    browserUsageBytes,
  };
}

export function buildPersonalWorkspaceExportBundle(): string {
  const bundle = {
    app: 'Quiz Me!',
    bundleVersion: 1,
    exportedAt: new Date().toISOString(),
    folders: loadManagedFolders(),
    files: loadManagedFiles(),
    offlineDownloads: loadOfflineDownloads(),
    customTemplates: loadAllQuizTemplates().filter((t) => !t.isBuiltIn),
    appearancePresets: loadUserAppearancePresets(),
    customFontsMeta: loadSavedCustomFonts().map((f) => ({
      id: f.id,
      name: f.name,
      format: f.format,
      collectionId: f.collectionId,
      sizeBytes: f.sizeBytes,
    })),
  };
  return JSON.stringify(bundle, null, 2);
}

export function subscribeStorageIndex(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(STORAGE_CHANGED_EVENT, callback);
  return () => window.removeEventListener(STORAGE_CHANGED_EVENT, callback);
}
