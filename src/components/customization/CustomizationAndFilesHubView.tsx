import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Download,
  FileDown,
  FileUp,
  FolderArchive,
  Keyboard,
  Layers,
  Palette,
  Play,
  Printer,
  RotateCcw,
  Star,
  Type,
} from 'lucide-react';
import type { IntelligentNote } from '../../types/learningSystem';
import type { PersonaType, QuizResponse } from '../../types/quiz';
import type { ExportFormatId } from '../../types/customizationExport';
import { PRESET_TOPICS } from '../../data/presets';
import { soundFx } from '../../utils/audio';
import {
  loadCustomShortcuts,
  loadFavoriteQuizIds,
  loadRecentQuizzes,
  resetCustomShortcuts,
  saveCustomShortcut,
  toggleFavoriteQuizId,
  type RecentQuizEntry,
  type ShortcutBinding,
} from '../../utils/qolWorkspaceState';
import { QuizExportCenterModal } from './QuizExportCenterModal';
import { QuizImportCenterModal } from './QuizImportCenterModal';
import { DownloadManagerView } from './DownloadManagerView';
import { FileStorageManagerView } from './FileStorageManagerView';
import { QuizAppearanceStudio } from './QuizAppearanceStudio';
import { FontLibraryStudio } from './FontLibraryStudio';
import { QuizTemplatesHub } from './QuizTemplatesHub';
import { PrintAndAnswerSheetStudio } from './PrintAndAnswerSheetStudio';

export type CustomizationHubSectionId =
  | 'export'
  | 'import'
  | 'downloads'
  | 'files'
  | 'appearance'
  | 'fonts'
  | 'templates'
  | 'print'
  | 'shortcuts';

interface CustomizationAndFilesHubViewProps {
  activeQuiz: QuizResponse | null;
  customQuizzes: QuizResponse[];
  persona: PersonaType;
  initialSection?: CustomizationHubSectionId;
  onStartQuiz: (quiz: QuizResponse) => void;
  onSaveToLibrary?: (quiz: QuizResponse) => Promise<void> | void;
  onOpenInAuthoring?: (quiz: QuizResponse) => void;
}

const SECTIONS: Array<{
  id: CustomizationHubSectionId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'export', label: 'Export Center', icon: FileDown },
  { id: 'import', label: 'Import Center', icon: FileUp },
  { id: 'downloads', label: 'Offline Downloads', icon: Download },
  { id: 'files', label: 'Files & Storage', icon: FolderArchive },
  { id: 'appearance', label: 'Quiz Appearance', icon: Palette },
  { id: 'fonts', label: 'Font Library', icon: Type },
  { id: 'templates', label: 'Templates', icon: Layers },
  { id: 'print', label: 'Print & Answer Sheets', icon: Printer },
  { id: 'shortcuts', label: 'Shortcuts & Recent', icon: Keyboard },
];

export const CustomizationAndFilesHubView: React.FC<CustomizationAndFilesHubViewProps> = ({
  activeQuiz,
  customQuizzes,
  persona,
  initialSection = 'export',
  onStartQuiz,
  onSaveToLibrary,
  onOpenInAuthoring,
}) => {
  const [section, setSection] = useState<CustomizationHubSectionId>(initialSection);
  const [selectedExportQuizIndex, setSelectedExportQuizIndex] = useState(0);
  const [exportFormat, setExportFormat] = useState<ExportFormatId>('pdf');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [availableNotes, setAvailableNotes] = useState<IntelligentNote[]>([]);
  const [recentQuizzes, setRecentQuizzes] = useState<RecentQuizEntry[]>(() => loadRecentQuizzes());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteQuizIds());
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(() => loadCustomShortcuts());
  const [editingShortcutId, setEditingShortcutId] = useState<string | null>(null);
  const [shortcutDraft, setShortcutDraft] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('quizme_intelligent_notes_library');
      const parsed = raw ? JSON.parse(raw) : [];
      setAvailableNotes(Array.isArray(parsed) ? parsed : []);
    } catch {
      setAvailableNotes([]);
    }
  }, []);

  const availableQuizzes = useMemo(() => {
    const list: Array<{ id: string; quiz: QuizResponse }> = [];
    const seen = new Set<string>();
    const add = (id: string, quiz: QuizResponse) => {
      if (!quiz || !quiz.questions || quiz.questions.length === 0) return;
      if (seen.has(quiz.quiz_title)) return;
      seen.add(quiz.quiz_title);
      list.push({ id, quiz });
    };

    if (activeQuiz) add('active_session_quiz', activeQuiz);
    customQuizzes.forEach((q, idx) => add(`custom_${idx}_${q.quiz_title}`, q));
    PRESET_TOPICS.forEach((p) => {
      const q = persona === 'Teacher' ? p.prebuiltTeacherQuiz : p.prebuiltStudentQuiz;
      add(`preset_${p.id}`, q);
    });
    return list;
  }, [activeQuiz, customQuizzes, persona]);

  const selectedExportQuiz =
    availableQuizzes[selectedExportQuizIndex]?.quiz || availableQuizzes[0]?.quiz || null;

  const notify = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 2800);
  };

  const handleToggleFavorite = (quizId: string) => {
    soundFx.playSelect();
    setFavoriteIds(toggleFavoriteQuizId(quizId));
  };

  const handleSaveShortcut = (id: string) => {
    soundFx.playClick();
    setShortcuts(saveCustomShortcut(id, shortcutDraft));
    setEditingShortcutId(null);
    setShortcutDraft('');
    notify('Saved custom keyboard shortcut.');
  };

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-5 pb-12 text-slate-900 dark:text-slate-100">
      {/* Unified Header */}
      <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Quiz Customization, Export &amp; File Studio
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Export to 8 formats · Import banks · Save offline · Customize fonts, card styles, answer sheets &amp; shortcuts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setIsImportModalOpen(true);
            }}
            className="px-4 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Import Quiz</span>
          </button>
          <button
            type="button"
            disabled={!selectedExportQuiz}
            onClick={() => {
              soundFx.playClick();
              setIsExportModalOpen(true);
            }}
            className="px-4 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span>Open Export Wizard</span>
          </button>
        </div>
      </div>

      {/* Section Segmented Navigation */}
      <div
        role="tablist"
        aria-label="Customization Hub Sections"
        className="flex flex-wrap items-center gap-1.5 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        {SECTIONS.map(({ id, label, icon: Icon }) => {
          const isActive = section === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                soundFx.playClick();
                setSection(id);
                if (id === 'shortcuts') {
                  setRecentQuizzes(loadRecentQuizzes());
                  setFavoriteIds(loadFavoriteQuizIds());
                }
              }}
              className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {statusBanner && (
        <div className="px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {statusBanner}
        </div>
      )}

      {/* Section Panels */}
      {section === 'export' && (
        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold">Multi-Format Quiz Export Center</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose a quiz and target format to customize margins, typography, branding, watermarks, cover pages, and live page previews.
              </p>
            </div>
            <button
              type="button"
              disabled={!selectedExportQuiz}
              onClick={() => setIsExportModalOpen(true)}
              className="px-4 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4" />
              <span>Customize &amp; Export Selected</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <label className="font-bold block">Select Quiz to Export</label>
              <select
                value={selectedExportQuizIndex}
                onChange={(e) => setSelectedExportQuizIndex(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {availableQuizzes.map((item, idx) => (
                  <option key={item.id} value={idx}>
                    {item.quiz.quiz_title} ({item.quiz.questions.length} Qs)
                  </option>
                ))}
              </select>
              {selectedExportQuiz && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedExportQuiz.summary || `${selectedExportQuiz.questions.length} items ready for export`}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="font-bold block">Quick Format Target</label>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: 'pdf', label: 'PDF' },
                    { id: 'docx', label: 'DOCX' },
                    { id: 'pptx', label: 'PPTX' },
                    { id: 'xlsx', label: 'XLSX' },
                    { id: 'csv', label: 'CSV' },
                    { id: 'txt', label: 'TXT' },
                    { id: 'json', label: 'JSON' },
                    { id: 'html', label: 'HTML' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      setExportFormat(fmt.id);
                      setIsExportModalOpen(true);
                    }}
                    className={`py-2.5 min-h-[40px] rounded-xl border font-bold cursor-pointer transition-colors ${
                      exportFormat === fmt.id
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Favorites Strip for Export */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
            <span className="text-xs font-bold block">Quick-Pin Favorite Quizzes</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {availableQuizzes.slice(0, 6).map((item, idx) => {
                const isFav = favoriteIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExportQuizIndex(idx);
                        setIsExportModalOpen(true);
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span className="font-semibold block truncate">{item.quiz.quiz_title}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {item.quiz.questions.length} Qs · {item.quiz.difficulty || 'Intermediate'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(item.id)}
                      aria-label={isFav ? 'Unpin favorite quiz' : 'Pin favorite quiz'}
                      className={`p-2 rounded-lg cursor-pointer ${
                        isFav
                          ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                          : 'text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-amber-500' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {section === 'import' && (
        <QuizImportCenterModal
          embedded
          persona={persona}
          onStartQuiz={onStartQuiz}
          onSaveToLibrary={onSaveToLibrary}
          onEditInStudio={onOpenInAuthoring}
        />
      )}

      {section === 'downloads' && (
        <DownloadManagerView
          availableQuizzes={availableQuizzes}
          availableNotes={availableNotes}
          onPlayOfflineQuiz={onStartQuiz}
          onStatusMessage={notify}
        />
      )}

      {section === 'files' && <FileStorageManagerView onStatusMessage={notify} />}

      {section === 'appearance' && <QuizAppearanceStudio onStatusMessage={notify} />}

      {section === 'fonts' && <FontLibraryStudio onStatusMessage={notify} />}

      {section === 'templates' && <QuizTemplatesHub onStatusMessage={notify} />}

      {section === 'print' && (
        <PrintAndAnswerSheetStudio
          availableQuizzes={availableQuizzes.map((a) => a.quiz)}
          onStatusMessage={notify}
        />
      )}

      {section === 'shortcuts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {/* Custom Shortcuts Editor */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">Customizable Keyboard Shortcuts</h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Click Change and press a key combination (for example Alt+X or Ctrl+K).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShortcuts(resetCustomShortcuts());
                  notify('Restored default keyboard shortcuts.');
                }}
                className="px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {shortcuts.map((sc) => (
                <div key={sc.id} className="p-3 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold block">{sc.label}</span>
                    <span className="text-[11px] text-slate-500">Default: {sc.defaultKey}</span>
                  </div>
                  {editingShortcutId === sc.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={shortcutDraft}
                        onChange={(e) => setShortcutDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveShortcut(sc.id);
                          } else if (e.key === 'Escape') {
                            setEditingShortcutId(null);
                          }
                        }}
                        placeholder="e.g. Alt+Y"
                        className="w-28 min-h-[34px] px-2 rounded-lg border border-indigo-400 bg-slate-50 dark:bg-slate-800 font-mono"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveShortcut(sc.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <kbd className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-semibold">
                        {sc.customKey}
                      </kbd>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingShortcutId(sc.id);
                          setShortcutDraft(sc.customKey);
                        }}
                        className="px-2.5 py-1.5 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Recent & Favorite Quizzes */}
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-indigo-500" />
                <span>Recent &amp; Pinned Quizzes</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Quickly relaunch recently played, edited, or exported assessments.
              </p>
            </div>

            {recentQuizzes.length === 0 ? (
              <div className="py-10 text-center text-slate-500 dark:text-slate-400">
                Play or export any quiz to populate your recent activity shortcuts here.
              </div>
            ) : (
              <div className="space-y-2">
                {recentQuizzes.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-bold block truncate">{entry.title}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {entry.kind} · {entry.questionCount} Qs ·{' '}
                        {new Date(entry.lastTouchedAt).toLocaleDateString()}
                      </span>
                    </div>
                    {entry.quiz && (
                      <button
                        type="button"
                        onClick={() => onStartQuiz(entry.quiz!)}
                        className="px-3 py-1.5 min-h-[36px] rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Play</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Modals */}
      <QuizExportCenterModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        quiz={selectedExportQuiz}
        initialFormat={exportFormat}
      />

      {isImportModalOpen && (
        <QuizImportCenterModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          persona={persona}
          onStartQuiz={(q) => {
            setIsImportModalOpen(false);
            onStartQuiz(q);
          }}
          onSaveToLibrary={onSaveToLibrary}
          onEditInStudio={(q) => {
            setIsImportModalOpen(false);
            onOpenInAuthoring?.(q);
          }}
        />
      )}
    </div>
  );
};
