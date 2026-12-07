import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CloudOff,
  Download,
  FolderArchive,
  Layers,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type { IntelligentNote } from '../../types/learningSystem';
import type { QuizResponse } from '../../types/quiz';
import type {
  DownloadPackageKind,
  OfflineDownloadRecord,
} from '../../types/customizationExport';
import {
  checkOfflineContentUpdates,
  computePackageContentHash,
  deleteOfflineDownload,
  refreshOfflineDownload,
  resolveOfflineQuizForPlay,
  startOfflineDownload,
  subscribeOfflineDownloads,
  updateDownloadStatus,
} from '../../utils/downloadManager';
import { soundFx } from '../../utils/audio';

interface DownloadManagerViewProps {
  availableQuizzes: Array<{ id: string; quiz: QuizResponse }>;
  availableNotes?: IntelligentNote[];
  onPlayOfflineQuiz: (quiz: QuizResponse) => void;
  onStatusMessage?: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DownloadManagerView: React.FC<DownloadManagerViewProps> = ({
  availableQuizzes,
  availableNotes = [],
  onPlayOfflineQuiz,
  onStatusMessage,
}) => {
  const [records, setRecords] = useState<OfflineDownloadRecord[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | DownloadPackageKind>('all');
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [includeExplanations, setIncludeExplanations] = useState(true);
  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    availableQuizzes[0]?.id || ''
  );
  const [collectionName, setCollectionName] = useState('Weekend Revision Pack');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeOfflineDownloads(setRecords);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // Run hash update check against live available quizzes & notes
    const liveSources = [
      ...availableQuizzes.map((item) => ({
        sourceId: item.id,
        kind: 'quiz' as const,
        latestHash: computePackageContentHash({ quiz: item.quiz }),
      })),
      ...availableNotes.map((n) => ({
        sourceId: n.id,
        kind: 'study_material' as const,
        latestHash: computePackageContentHash({ studyNote: n }),
      })),
    ];
    if (liveSources.length > 0) {
      checkOfflineContentUpdates(liveSources);
    }

    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [availableQuizzes, availableNotes]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    onStatusMessage?.(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  const totalStoredBytes = useMemo(
    () =>
      records
        .filter((r) => r.status === 'completed' || r.status === 'update_available')
        .reduce((acc, r) => acc + (r.totalBytes || 0), 0),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (kindFilter !== 'all' && r.kind !== kindFilter) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.kind.includes(q)) return false;
      return true;
    });
  }, [records, kindFilter, searchQuery]);

  const handleSaveSelectedQuiz = async () => {
    const item =
      availableQuizzes.find((q) => q.id === selectedSourceId) || availableQuizzes[0];
    if (!item) return;
    soundFx.playClick();
    const res = await startOfflineDownload({
      sourceId: item.id,
      kind: 'quiz',
      title: item.quiz.quiz_title,
      subtitle: `${item.quiz.questions.length} questions · ${item.quiz.difficulty || 'Intermediate'}`,
      includeAnswers,
      includeExplanations,
      quiz: item.quiz,
    });
    if (res.duplicate) {
      showNotice(`"${item.quiz.quiz_title}" is already cached offline with these settings.`);
    } else {
      showNotice(`Saved "${item.quiz.quiz_title}" for offline study (${formatBytes(res.record.totalBytes)}).`);
      soundFx.playCorrect();
    }
  };

  const handleSaveCollectionPack = async () => {
    if (availableQuizzes.length === 0) return;
    soundFx.playClick();
    const bundle = availableQuizzes.slice(0, 6).map((q) => q.quiz);
    const title = collectionName.trim() || 'Offline Quiz Collection';
    const res = await startOfflineDownload({
      sourceId: `col_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      kind: 'collection',
      title,
      subtitle: `${bundle.length} quizzes bundled`,
      includeAnswers,
      includeExplanations,
      quizzes: bundle,
    });
    showNotice(
      res.duplicate
        ? `Collection "${title}" is already up to date offline.`
        : `Downloaded collection "${title}" (${bundle.length} quizzes).`
    );
  };

  const handleSaveStudyMaterial = async (note: IntelligentNote) => {
    soundFx.playClick();
    const res = await startOfflineDownload({
      sourceId: note.id,
      kind: 'study_material',
      title: note.topic,
      subtitle: `${note.subject || 'Study Guide'} · ${(note.keyConcepts?.length || note.detailedExplanation?.length || 0)} key concepts`,
      includeAnswers: true,
      includeExplanations: true,
      studyNote: note,
    });
    showNotice(
      res.duplicate
        ? `Study note "${note.topic}" is already stored offline.`
        : `Saved study note "${note.topic}" offline.`
    );
  };

  const handleRefreshRecord = async (rec: OfflineDownloadRecord) => {
    soundFx.playClick();
    if (rec.kind === 'quiz') {
      const live = availableQuizzes.find((q) => q.id === rec.sourceId);
      if (live) {
        await refreshOfflineDownload(rec.id, {
          title: live.quiz.quiz_title,
          quiz: live.quiz,
        });
        showNotice(`Refreshed "${rec.title}" to latest version.`);
        soundFx.playSuccess();
      }
    } else if (rec.kind === 'study_material') {
      const liveNote = availableNotes.find((n) => n.id === rec.sourceId);
      if (liveNote) {
        await refreshOfflineDownload(rec.id, {
          title: liveNote.topic,
          studyNote: liveNote,
        });
        showNotice(`Refreshed study material "${rec.title}".`);
      }
    }
  };

  const handlePlayOffline = async (rec: OfflineDownloadRecord) => {
    soundFx.playSelect();
    const quiz = await resolveOfflineQuizForPlay(rec.id);
    if (quiz) {
      onPlayOfflineQuiz(quiz);
    } else {
      showNotice(`"${rec.title}" is a study material or paused download; resume or open in Notes.`);
    }
  };

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Header & Network Status */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Offline Download Manager</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {records.length} offline item{records.length === 1 ? '' : 's'} · {formatBytes(totalStoredBytes)} stored locally in IndexedDB
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold">
          {isOnline ? (
            <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <Wifi className="w-4 h-4" />
              <span>Online · Sync &amp; Updates Ready</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
              <WifiOff className="w-4 h-4" />
              <span>Offline Mode · Playing from Device Storage</span>
            </span>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Package Downloader Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <span className="font-bold block">Save Quiz for Offline Play</span>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={selectedSourceId}
              onChange={(e) => setSelectedSourceId(e.target.value)}
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {availableQuizzes.length === 0 ? (
                <option value="">No active/saved quizzes available</option>
              ) : (
                availableQuizzes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.quiz.quiz_title} ({item.quiz.questions.length} Qs)
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              disabled={availableQuizzes.length === 0}
              onClick={() => void handleSaveSelectedQuiz()}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save Offline</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnswers}
                onChange={(e) => setIncludeAnswers(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              <span>Include Answer Keys</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExplanations}
                onChange={(e) => setIncludeExplanations(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              <span>Include Explanations</span>
            </label>
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <span className="font-bold block">Save Multi-Quiz Collection Pack</span>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={collectionName}
              onChange={(e) => setCollectionName(e.target.value)}
              placeholder="Collection pack title..."
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="button"
              disabled={availableQuizzes.length === 0}
              onClick={() => void handleSaveCollectionPack()}
              className="px-4 py-2 min-h-[40px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 dark:text-indigo-300 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Bundle Pack</span>
            </button>
          </div>
          {availableNotes.length > 0 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-500">
                Latest Study Material: <strong className="text-slate-800 dark:text-slate-200">{availableNotes[0].topic}</strong>
              </span>
              <button
                type="button"
                onClick={() => void handleSaveStudyMaterial(availableNotes[0])}
                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
              >
                Cache Note Offline
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filter & Queue List */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search offline quizzes and study packs..."
              className="w-full min-h-[38px] pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'quiz', label: 'Quizzes' },
                { id: 'past_paper', label: 'Past Papers' },
                { id: 'collection', label: 'Collections' },
                { id: 'question_bank', label: 'Banks' },
                { id: 'study_material', label: 'Notes' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`px-3 py-1.5 min-h-[34px] rounded-lg font-semibold cursor-pointer ${
                  kindFilter === f.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="py-12 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <CloudOff className="w-8 h-8 mx-auto text-slate-400" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">
              No offline packages saved yet
            </p>
            <p>
              Save quizzes, collections, question banks, or study notes above to use Quiz Me! completely offline.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 text-xs">
            {filteredRecords.map((rec) => (
              <div
                key={rec.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm truncate">{rec.title}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {rec.kind.replace('_', ' ')} · v{rec.version} · {formatBytes(rec.totalBytes)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {rec.subtitle || 'Saved package'} ·{' '}
                    {rec.includeAnswers ? 'With answers' : 'Student mode (no keys)'} ·{' '}
                    {rec.includeExplanations ? 'With explanations' : 'Compact'}
                  </p>
                  <div className="w-full max-w-md h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        rec.status === 'error'
                          ? 'bg-rose-500'
                          : rec.status === 'paused'
                          ? 'bg-amber-500'
                          : rec.status === 'cancelled'
                          ? 'bg-slate-400'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${rec.progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {rec.hasUpdateAvailable && (
                    <button
                      type="button"
                      onClick={() => void handleRefreshRecord(rec)}
                      className="px-3 py-2 min-h-[38px] rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Update Available</span>
                    </button>
                  )}

                  {(rec.status === 'completed' || rec.status === 'update_available') &&
                    rec.kind !== 'study_material' && (
                      <button
                        type="button"
                        onClick={() => void handlePlayOffline(rec)}
                        className="px-3.5 py-2 min-h-[38px] rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Play Offline</span>
                      </button>
                    )}

                  {rec.status === 'downloading' && (
                    <button
                      type="button"
                      onClick={() => void updateDownloadStatus(rec.id, 'pause')}
                      className="px-3 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}

                  {rec.status === 'paused' && (
                    <button
                      type="button"
                      onClick={() => void updateDownloadStatus(rec.id, 'resume')}
                      className="px-3 py-2 min-h-[38px] rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  )}

                  {(rec.status === 'error' || rec.status === 'cancelled') && (
                    <button
                      type="button"
                      onClick={() => void updateDownloadStatus(rec.id, 'retry')}
                      className="px-3 py-2 min-h-[38px] rounded-lg border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  )}

                  {rec.status === 'paused' && (
                    <button
                      type="button"
                      onClick={() => void updateDownloadStatus(rec.id, 'cancel')}
                      className="px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}

                  {pendingDeleteId === rec.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void deleteOfflineDownload(rec.id);
                          setPendingDeleteId(null);
                        }}
                        className="px-2.5 py-2 min-h-[38px] rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        className="px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(rec.id)}
                      aria-label={`Delete ${rec.title} offline copy`}
                      className="p-2 min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
