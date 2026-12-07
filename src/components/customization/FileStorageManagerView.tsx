import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CopyCheck,
  Download,
  FileArchive,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  MoreVertical,
  Pencil,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ManagedFileCategory,
  ManagedFileFolder,
  ManagedFileRecord,
} from '../../types/customizationExport';
import {
  buildPersonalWorkspaceExportBundle,
  createManagedFolder,
  deduplicateManagedFilesToTrash,
  deleteManagedFolder,
  emptyTrash,
  getStorageBreakdownReport,
  loadManagedFolders,
  moveManagedFileToFolder,
  permanentlyDeleteManagedFile,
  queryManagedFiles,
  renameManagedFile,
  renameManagedFolder,
  restoreManagedFile,
  scanDuplicateManagedFiles,
  softDeleteManagedFile,
  subscribeStorageIndex,
  syncManagedFilesFromWorkspaceStores,
  type DuplicateFileGroup,
  type FileSortField,
  type StorageBreakdownReport,
} from '../../utils/fileStorageManager';
import { ContextMenu, type ContextMenuItem } from '../ui/ContextMenu';
import { soundFx } from '../../utils/audio';

interface FileStorageManagerViewProps {
  onStatusMessage?: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function categoryLabel(cat: ManagedFileCategory): string {
  switch (cat) {
    case 'download':
      return 'Offline Pack';
    case 'font':
      return 'Custom Font';
    case 'template':
      return 'Template';
    case 'export':
      return 'Export';
    case 'import':
      return 'Import';
  }
}

export const FileStorageManagerView: React.FC<FileStorageManagerViewProps> = ({
  onStatusMessage,
}) => {
  const [folders, setFolders] = useState<ManagedFileFolder[]>([]);
  const [files, setFiles] = useState<ManagedFileRecord[]>([]);
  const [report, setReport] = useState<StorageBreakdownReport | null>(null);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateFileGroup[]>([]);

  const [selectedFolderView, setSelectedFolderView] = useState<string | 'all' | 'root' | 'trash'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ManagedFileCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<FileSortField>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderText, setRenameFolderText] = useState('');
  const [pendingDeleteFolderId, setPendingDeleteFolderId] = useState<string | null>(null);

  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameFileText, setRenameFileText] = useState('');
  const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(new Set());
  const [bulkTargetFolderId, setBulkTargetFolderId] = useState<string>('');
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  const [contextMenuState, setContextMenuState] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    file: ManagedFileRecord | null;
  }>({ isOpen: false, x: 0, y: 0, file: null });

  const [notice, setNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setNotice(msg);
    onStatusMessage?.(msg);
    setTimeout(() => setNotice(null), 2800);
  };

  const refreshAll = async (syncStores = false) => {
    if (syncStores) {
      syncManagedFilesFromWorkspaceStores();
    }
    setFolders(loadManagedFolders());
    const queried = queryManagedFiles({
      search: searchQuery,
      category: categoryFilter,
      folderId: selectedFolderView === 'trash' ? 'all' : selectedFolderView,
      includeTrashed: selectedFolderView === 'trash',
      sortBy,
      sortOrder,
    });
    setFiles(queried);
    setDuplicateGroups(scanDuplicateManagedFiles());
    const stats = await getStorageBreakdownReport();
    setReport(stats);
  };

  useEffect(() => {
    void refreshAll(true);
    const unsub = subscribeStorageIndex(() => {
      void refreshAll(false);
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void refreshAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFolderView, categoryFilter, searchQuery, sortBy, sortOrder]);

  const folderNameMap = useMemo(() => {
    const map = new Map<string, string>();
    folders.forEach((f) => map.set(f.id, f.name));
    return map;
  }, [folders]);

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    soundFx.playClick();
    const created = createManagedFolder(newFolderName);
    setNewFolderName('');
    setSelectedFolderView(created.id);
    notify(`Created folder "${created.name}".`);
  };

  const handleCommitFolderRename = (folderId: string) => {
    if (!renameFolderText.trim()) {
      setRenamingFolderId(null);
      return;
    }
    renameManagedFolder(folderId, renameFolderText);
    setRenamingFolderId(null);
    notify('Folder renamed.');
  };

  const handleCommitFileRename = (fileId: string) => {
    if (!renameFileText.trim()) {
      setRenamingFileId(null);
      return;
    }
    renameManagedFile(fileId, renameFileText);
    setRenamingFileId(null);
    notify('File renamed.');
  };

  const handleToggleSelectFile = (fileId: string) => {
    setSelectedFileIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  const handleBulkMove = () => {
    if (selectedFileIds.size === 0) return;
    const targetId = bulkTargetFolderId === '' ? null : bulkTargetFolderId;
    selectedFileIds.forEach((id) => moveManagedFileToFolder(id, targetId));
    notify(`Moved ${selectedFileIds.size} item(s).`);
    setSelectedFileIds(new Set());
  };

  const handleBulkTrash = () => {
    if (selectedFileIds.size === 0) return;
    selectedFileIds.forEach((id) => softDeleteManagedFile(id));
    notify(`Moved ${selectedFileIds.size} item(s) to Trash.`);
    setSelectedFileIds(new Set());
  };

  const handleDeduplicate = () => {
    soundFx.playClick();
    const res = deduplicateManagedFilesToTrash();
    if (res.movedCount === 0) {
      notify('No duplicate files detected.');
    } else {
      soundFx.playCorrect();
      notify(`Moved ${res.movedCount} duplicate(s) to Trash (${formatBytes(res.reclaimedBytes)} reclaimable).`);
    }
  };

  const handleExportBackup = () => {
    soundFx.playClick();
    const json = buildPersonalWorkspaceExportBundle();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quizme_workspace_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Exported personal workspace archive (.json).');
  };

  const openContextMenu = (e: React.MouseEvent, file: ManagedFileRecord) => {
    e.preventDefault();
    setContextMenuState({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
      file,
    });
  };

  const contextMenuItems: ContextMenuItem[] = useMemo(() => {
    const file = contextMenuState.file;
    if (!file) return [];
    const items: ContextMenuItem[] = [
      {
        id: 'rename',
        label: 'Rename File',
        icon: <Pencil className="w-3.5 h-3.5" />,
        onSelect: () => {
          setRenamingFileId(file.id);
          setRenameFileText(file.name);
        },
      },
    ];
    if (file.trashedAt) {
      items.push(
        {
          id: 'restore',
          label: 'Restore from Trash',
          icon: <RotateCcw className="w-3.5 h-3.5" />,
          onSelect: () => {
            restoreManagedFile(file.id);
            notify(`Restored "${file.name}".`);
          },
        },
        {
          id: 'perm_delete',
          label: 'Delete Permanently',
          danger: true,
          icon: <Trash2 className="w-3.5 h-3.5" />,
          onSelect: () => {
            permanentlyDeleteManagedFile(file.id);
            notify(`Deleted "${file.name}" permanently.`);
          },
        }
      );
    } else {
      items.push({
        id: 'move_root',
        label: 'Move to Root',
        icon: <FolderOpen className="w-3.5 h-3.5" />,
        disabled: file.folderId === null,
        onSelect: () => {
          moveManagedFileToFolder(file.id, null);
          notify(`Moved "${file.name}" to Root.`);
        },
      });
      folders.slice(0, 5).forEach((fld) => {
        if (fld.id !== file.folderId) {
          items.push({
            id: `move_${fld.id}`,
            label: `Move to ${fld.name}`,
            icon: <Folder className="w-3.5 h-3.5" />,
            onSelect: () => {
              moveManagedFileToFolder(file.id, fld.id);
              notify(`Moved "${file.name}" to ${fld.name}.`);
            },
          });
        }
      });
      items.push({
        id: 'trash',
        label: 'Move to Trash',
        danger: true,
        icon: <Trash2 className="w-3.5 h-3.5" />,
        onSelect: () => {
          softDeleteManagedFile(file.id);
          notify(`Moved "${file.name}" to Trash.`);
        },
      });
    }
    return items;
  }, [contextMenuState.file, folders]);

  const totalDuplicateBytes = duplicateGroups.reduce((acc, g) => acc + g.reclaimableBytes, 0);
  const quotaPct =
    report && report.browserQuotaBytes && report.browserQuotaBytes > 0 && report.browserUsageBytes !== null
      ? Math.min(100, Math.round((report.browserUsageBytes / report.browserQuotaBytes) * 100))
      : null;

  return (
    <div className="space-y-5 text-slate-900 dark:text-slate-100">
      {/* Storage Summary & Workspace Backup */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Personal File &amp; Storage Manager</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {report ? (
              <>
                {report.activeCount} active file{report.activeCount === 1 ? '' : 's'} ·{' '}
                {formatBytes(report.totalTrackedBytes)} indexed · {report.trashedCount} in Trash (
                {formatBytes(report.trashedBytes)})
                {report.browserQuotaBytes !== null && report.browserUsageBytes !== null
                  ? ` · Browser storage ${formatBytes(report.browserUsageBytes)} / ${formatBytes(
                      report.browserQuotaBytes
                    )}${quotaPct !== null ? ` (${quotaPct}%)` : ''}`
                  : ''}
              </>
            ) : (
              'Calculating storage footprint...'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshAll(true)}
            className="px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Re-scan Workspace</span>
          </button>
          <button
            type="button"
            onClick={handleExportBackup}
            className="px-4 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Workspace Archive</span>
          </button>
        </div>
      </div>

      {/* Category Footprint Strip */}
      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          {(['download', 'font', 'template', 'export', 'import'] as ManagedFileCategory[]).map((cat) => (
            <div
              key={cat}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                {categoryLabel(cat)}
              </span>
              <span className="text-sm font-bold tabular-nums mt-0.5 block">
                {formatBytes(report.byCategory[cat].bytes)}
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {report.byCategory[cat].count} item{report.byCategory[cat].count === 1 ? '' : 's'}
              </span>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Duplicate Scanner Banner */}
      {duplicateGroups.length > 0 && (
        <div className="p-4 rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <CopyCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-900 dark:text-amber-200 block">
                {duplicateGroups.length} duplicate group{duplicateGroups.length === 1 ? '' : 's'} detected
              </span>
              <span className="text-amber-800 dark:text-amber-300 tabular-nums">
                Keep the newest file in each group and move older copies to Trash to free {formatBytes(totalDuplicateBytes)}.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDeduplicate}
            className="px-3.5 py-2 min-h-[38px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Clean Duplicates to Trash</span>
          </button>
        </div>
      )}

      {/* Main Split: Folders Rail + File Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Folders Column */}
        <div className="lg:col-span-4 xl:col-span-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 h-fit">
          <div className="space-y-1.5 text-xs">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1 block">
              Locations
            </span>
            {(
              [
                { id: 'all', label: 'All Active Files', icon: FileArchive },
                { id: 'root', label: 'Unfiled (Root)', icon: FolderOpen },
                { id: 'trash', label: `Trash (${report?.trashedCount ?? 0})`, icon: Trash2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSelectedFileIds(new Set());
                  setSelectedFolderView(id);
                }}
                className={`w-full px-3 py-2.5 min-h-[40px] rounded-xl flex items-center gap-2 font-semibold text-left cursor-pointer transition-colors ${
                  selectedFolderView === id
                    ? 'bg-indigo-600 text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2 text-xs">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1 block">
              Folders ({folders.length})
            </span>

            {folders.map((fld) => (
              <div key={fld.id} className="space-y-1">
                {renamingFolderId === fld.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={renameFolderText}
                      onChange={(e) => setRenameFolderText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCommitFolderRename(fld.id);
                        if (e.key === 'Escape') setRenamingFolderId(null);
                      }}
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-indigo-400 bg-slate-50 dark:bg-slate-800 text-xs"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleCommitFolderRename(fld.id)}
                      className="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div
                    className={`rounded-xl flex items-center justify-between gap-1 px-2.5 py-1.5 min-h-[40px] transition-colors ${
                      selectedFolderView === fld.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFileIds(new Set());
                        setSelectedFolderView(fld.id);
                      }}
                      className="flex-1 flex items-center gap-2 text-left font-semibold truncate cursor-pointer"
                    >
                      <Folder className="w-4 h-4 shrink-0 text-indigo-500" />
                      <span className="truncate">{fld.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingFolderId(fld.id);
                        setRenameFolderText(fld.name);
                      }}
                      aria-label={`Rename folder ${fld.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteFolderId(fld.id)}
                      aria-label={`Delete folder ${fld.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {pendingDeleteFolderId === fld.id && (
                  <div className="p-2 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-[11px] flex items-center justify-between gap-2">
                    <span className="text-rose-800 dark:text-rose-300">
                      Remove folder? Files move safely to Root.
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          deleteManagedFolder(fld.id);
                          setPendingDeleteFolderId(null);
                          if (selectedFolderView === fld.id) setSelectedFolderView('all');
                          notify(`Removed folder "${fld.name}"; files moved to Root.`);
                        }}
                        className="px-2 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteFolderId(null)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            <form onSubmit={handleCreateFolder} className="pt-2 flex gap-1.5">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name..."
                className="flex-1 min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                type="submit"
                aria-label="Create Folder"
                className="px-3 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* File List Column */}
        <div className="lg:col-span-8 xl:col-span-9 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search saved quizzes, fonts, templates..."
                className="w-full min-h-[40px] pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as ManagedFileCategory | 'all')}
                aria-label="Filter by file category"
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
              >
                <option value="all">All Categories</option>
                <option value="download">Offline Packs</option>
                <option value="font">Custom Fonts</option>
                <option value="template">Templates</option>
                <option value="export">Exports</option>
                <option value="import">Imports</option>
              </select>

              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [field, ord] = e.target.value.split(':') as [FileSortField, 'asc' | 'desc'];
                  setSortBy(field);
                  setSortOrder(ord);
                }}
                aria-label="Sort files"
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
              >
                <option value="date:desc">Newest First</option>
                <option value="date:asc">Oldest First</option>
                <option value="name:asc">Name (A–Z)</option>
                <option value="name:desc">Name (Z–A)</option>
                <option value="size:desc">Largest Size</option>
                <option value="type:asc">Category</option>
              </select>
            </div>
          </div>

          {/* Bulk / Trash Toolbar */}
          {selectedFolderView === 'trash' && files.length > 0 && (
            <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-rose-800 dark:text-rose-200">
                Items in Trash can be restored or removed permanently.
              </span>
              {confirmEmptyTrash ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const count = emptyTrash();
                      setConfirmEmptyTrash(false);
                      notify(`Permanently emptied ${count} item(s) from Trash.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Confirm Empty Trash
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyTrash(true)}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                >
                  Empty Trash
                </button>
              )}
            </div>
          )}

          {selectedFileIds.size > 0 && selectedFolderView !== 'trash' && (
            <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-indigo-800 dark:text-indigo-200 tabular-nums">
                {selectedFileIds.size} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkTargetFolderId}
                  onChange={(e) => setBulkTargetFolderId(e.target.value)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">Move to Root</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleBulkMove}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                >
                  Move
                </button>
                <button
                  type="button"
                  onClick={handleBulkTrash}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg border border-rose-300 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                >
                  Trash Selected
                </button>
              </div>
            </div>
          )}

          {/* File Rows */}
          {files.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
              <FolderOpen className="w-8 h-8 mx-auto text-slate-400" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">
                {selectedFolderView === 'trash'
                  ? 'Trash is empty'
                  : 'No matching files in this view'}
              </p>
              <p>
                Save quizzes offline, upload custom fonts, or save custom templates to index and organize them here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
              {files.map((file) => {
                const isSelected = selectedFileIds.has(file.id);
                const folderTitle = file.folderId ? folderNameMap.get(file.folderId) || 'Folder' : 'Root';

                return (
                  <div
                    key={file.id}
                    onContextMenu={(e) => openContextMenu(e, file)}
                    className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectFile(file.id)}
                        aria-label={`Select ${file.name}`}
                        className="w-4 h-4 mt-1 accent-indigo-600 cursor-pointer shrink-0"
                      />

                      <div className="min-w-0 flex-1 space-y-0.5">
                        {renamingFileId === file.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameFileText}
                              onChange={(e) => setRenameFileText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCommitFileRename(file.id);
                                if (e.key === 'Escape') setRenamingFileId(null);
                              }}
                              className="flex-1 max-w-sm min-h-[34px] px-2.5 rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitFileRename(file.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <span className="font-bold text-sm block truncate">{file.name}</span>
                        )}

                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {categoryLabel(file.category)} · {folderTitle} · {formatBytes(file.sizeBytes)} ·{' '}
                          {new Date(file.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {!file.trashedAt ? (
                        <>
                          <select
                            value={file.folderId || ''}
                            onChange={(e) => {
                              moveManagedFileToFolder(file.id, e.target.value || null);
                              notify(`Moved "${file.name}".`);
                            }}
                            aria-label={`Folder for ${file.name}`}
                            className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                          >
                            <option value="">Root</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => openContextMenu({
                              preventDefault: () => {},
                              clientX: window.innerWidth - 260,
                              clientY: 240,
                            } as unknown as React.MouseEvent, file)}
                            aria-label={`Actions for ${file.name}`}
                            className="p-2 min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              restoreManagedFile(file.id);
                              notify(`Restored "${file.name}".`);
                            }}
                            className="px-3 py-1.5 min-h-[34px] rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              permanentlyDeleteManagedFile(file.id);
                              notify(`Deleted "${file.name}" permanently.`);
                            }}
                            className="px-3 py-1.5 min-h-[34px] rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ContextMenu
        isOpen={contextMenuState.isOpen}
        x={contextMenuState.x}
        y={contextMenuState.y}
        items={contextMenuItems}
        onClose={() => setContextMenuState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
