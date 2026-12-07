import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Edit3,
  FileCode,
  FileText,
  Layers,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { DifficultyType, PersonaType, Question, QuizResponse } from '../../types/quiz';
import type { BatchImportJob, ImportFormatId } from '../../types/customizationExport';
import {
  buildQuizResponseFromImport,
  deduplicateImportedQuestions,
  generateImportErrorReportText,
  parseQuizImportInput,
  validateImportedQuestions,
} from '../../utils/quizImporterCenter';
import { getSampleQuizJson } from '../../utils/quizUploader';
import { triggerUint8ArrayDownload } from '../../utils/quizExportCenter';
import { soundFx } from '../../utils/audio';

interface ManagedImportEntry {
  job: BatchImportJob;
  title: string;
  summary: string;
  difficulty: DifficultyType;
  questions: Question[];
  sourceByteSize: number;
  contentHash: string;
}

export interface QuizImportCenterProps {
  isOpen?: boolean;
  embedded?: boolean;
  onClose?: () => void;
  onQuizImported?: (quiz: QuizResponse) => void;
  onStartQuiz?: (quiz: QuizResponse) => void;
  onSaveToLibrary?: (quiz: QuizResponse) => Promise<void> | void;
  onEditInStudio?: (quiz: QuizResponse) => void;
  persona?: PersonaType;
}

const IMPORT_STORAGE_LOG_KEY = 'quizme_imported_sources_v1';

function recordImportedSourceMeta(entry: ManagedImportEntry) {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(IMPORT_STORAGE_LOG_KEY);
    const list: Array<Record<string, unknown>> = raw ? JSON.parse(raw) : [];
    const nextItem = {
      id: entry.job.id,
      name: entry.job.fileName,
      title: entry.title,
      format: entry.job.detectedFormat,
      sizeBytes: entry.sourceByteSize,
      contentHash: entry.contentHash,
      questionCount: entry.questions.length,
      importedAt: new Date().toISOString(),
    };
    const filtered = list.filter((i) => i.id !== nextItem.id);
    localStorage.setItem(IMPORT_STORAGE_LOG_KEY, JSON.stringify([nextItem, ...filtered].slice(0, 80)));
  } catch {
    // Non-fatal
  }
}

export const QuizImportCenterModal: React.FC<QuizImportCenterProps> = ({
  isOpen = true,
  embedded = false,
  onClose,
  onQuizImported,
  onStartQuiz,
  onSaveToLibrary,
  onEditInStudio,
  persona = 'Student',
}) => {
  const [inputMode, setInputMode] = useState<'files' | 'paste'>('files');
  const [isDragging, setIsDragging] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [pastedFilename, setPastedFilename] = useState('pasted_assessment.txt');
  const [entries, setEntries] = useState<ManagedImportEntry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [filterIssuesOnly, setFilterIssuesOnly] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeEntry = useMemo(
    () => entries.find((e) => e.job.id === activeId) || entries[0] || null,
    [entries, activeId]
  );

  const activeValidation = useMemo(
    () => (activeEntry ? validateImportedQuestions(activeEntry.questions) : null),
    [activeEntry]
  );

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    soundFx.playSelect();

    const placeholders: ManagedImportEntry[] = files.map((file, idx) => ({
      job: {
        id: `imp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        sizeBytes: file.size,
        detectedFormat: 'unknown',
        status: 'parsing',
        progressPct: 18,
        title: file.name,
        issues: [],
        detectedQuestionsCount: 0,
      },
      title: file.name.replace(/\.[^/.]+$/, ''),
      summary: '',
      difficulty: 'Intermediate',
      questions: [],
      sourceByteSize: file.size,
      contentHash: '',
    }));

    setEntries((prev) => [...placeholders, ...prev]);
    setActiveId(placeholders[0].job.id);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const jobId = placeholders[i].job.id;

      try {
        setEntries((prev) =>
          prev.map((e) =>
            e.job.id === jobId ? { ...e, job: { ...e.job, progressPct: 52 } } : e
          )
        );
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        const parsed = await parseQuizImportInput({
          fileName: file.name,
          bytes,
          persona,
        });

        setEntries((prev) =>
          prev.map((e) =>
            e.job.id === jobId
              ? {
                  job: {
                    ...e.job,
                    detectedFormat: parsed.detectedFormat,
                    status: parsed.success ? 'ready' : 'error',
                    progressPct: 100,
                    errorMessage: parsed.errorMessage,
                    title: parsed.title,
                    issues: parsed.validation.issues,
                    detectedQuestionsCount: parsed.questions.length,
                  },
                  title: parsed.title,
                  summary: parsed.summary,
                  difficulty: parsed.difficulty,
                  questions: parsed.questions,
                  sourceByteSize: parsed.sourceByteSize,
                  contentHash: parsed.contentHash,
                }
              : e
          )
        );
        if (parsed.success) {
          soundFx.playCorrect();
        } else {
          soundFx.playIncorrect();
        }
      } catch (err: any) {
        setEntries((prev) =>
          prev.map((e) =>
            e.job.id === jobId
              ? {
                  ...e,
                  job: {
                    ...e.job,
                    status: 'error',
                    progressPct: 100,
                    errorMessage: err?.message || 'Unable to read uploaded file.',
                  },
                }
              : e
          )
        );
      }
    }
  };

  const handleParsePaste = async () => {
    if (!pastedText.trim()) return;
    soundFx.playSelect();
    const parsed = await parseQuizImportInput({
      fileName: pastedFilename.trim() || 'pasted_quiz.txt',
      text: pastedText,
      persona,
    });
    const jobId = `imp_paste_${Date.now()}`;
    const entry: ManagedImportEntry = {
      job: {
        id: jobId,
        fileName: pastedFilename.trim() || 'pasted_quiz.txt',
        sizeBytes: parsed.sourceByteSize,
        detectedFormat: parsed.detectedFormat,
        status: parsed.success ? 'ready' : 'error',
        progressPct: 100,
        errorMessage: parsed.errorMessage,
        title: parsed.title,
        issues: parsed.validation.issues,
        detectedQuestionsCount: parsed.questions.length,
      },
      title: parsed.title,
      summary: parsed.summary,
      difficulty: parsed.difficulty,
      questions: parsed.questions,
      sourceByteSize: parsed.sourceByteSize,
      contentHash: parsed.contentHash,
    };
    setEntries((prev) => [entry, ...prev]);
    setActiveId(jobId);
  };

  const updateActiveEntry = (updater: (entry: ManagedImportEntry) => ManagedImportEntry) => {
    if (!activeEntry) return;
    setEntries((prev) =>
      prev.map((e) => (e.job.id === activeEntry.job.id ? updater(e) : e))
    );
  };

  const updateQuestionField = (qIdx: number, patch: Partial<Question>) => {
    updateActiveEntry((entry) => {
      const nextQuestions = entry.questions.map((q, idx) =>
        idx === qIdx ? { ...q, ...patch } : q
      );
      const val = validateImportedQuestions(nextQuestions);
      return {
        ...entry,
        questions: nextQuestions,
        job: {
          ...entry.job,
          issues: val.issues,
          detectedQuestionsCount: nextQuestions.length,
        },
      };
    });
  };

  const updateQuestionOption = (qIdx: number, optIdx: number, newValue: string) => {
    updateActiveEntry((entry) => {
      const nextQuestions = entry.questions.map((q, idx) => {
        if (idx !== qIdx) return q;
        const opts = [...(q.options || [])];
        const prevOpt = opts[optIdx];
        opts[optIdx] = newValue;
        const nextAnswer = q.correct_answer === prevOpt ? newValue : q.correct_answer;
        return { ...q, options: opts, correct_answer: nextAnswer };
      });
      const val = validateImportedQuestions(nextQuestions);
      return {
        ...entry,
        questions: nextQuestions,
        job: { ...entry.job, issues: val.issues },
      };
    });
  };

  const removeQuestion = (qIdx: number) => {
    updateActiveEntry((entry) => {
      const nextQuestions = entry.questions
        .filter((_, idx) => idx !== qIdx)
        .map((q, i) => ({ ...q, id: i + 1 }));
      const val = validateImportedQuestions(nextQuestions);
      return {
        ...entry,
        questions: nextQuestions,
        job: {
          ...entry.job,
          issues: val.issues,
          detectedQuestionsCount: nextQuestions.length,
        },
      };
    });
  };

  const handleDeduplicate = () => {
    if (!activeEntry) return;
    soundFx.playClick();
    updateActiveEntry((entry) => {
      const deduped = deduplicateImportedQuestions(entry.questions);
      const val = validateImportedQuestions(deduped);
      return {
        ...entry,
        questions: deduped,
        job: {
          ...entry.job,
          issues: val.issues,
          detectedQuestionsCount: deduped.length,
        },
      };
    });
  };

  const handleDownloadErrorReport = () => {
    if (!activeEntry || !activeValidation) return;
    const report = generateImportErrorReportText(activeEntry.job, activeValidation.issues);
    const bytes = new TextEncoder().encode(report);
    triggerUint8ArrayDownload(
      bytes,
      `${activeEntry.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_import_report.txt`,
      'text/plain;charset=utf-8'
    );
  };

  const handleDownloadSample = (sampleType: 'json' | 'gift' | 'aiken' | 'kahoot') => {
    soundFx.playClick();
    let content = '';
    let name = 'sample_quiz.json';
    let mime = 'application/json;charset=utf-8';

    if (sampleType === 'json') {
      content = getSampleQuizJson();
    } else if (sampleType === 'gift') {
      name = 'sample_moodle.gift';
      mime = 'text/plain;charset=utf-8';
      content = `::Newton Second Law:: What is Newton's second law formula? {=F \\= ma ~E \\= mc^2 ~V \\= IR #Force equals mass times acceleration.}\n\n::Water Boiling Point:: Water boils at 100°C at standard atmospheric pressure. {T}`;
    } else if (sampleType === 'aiken') {
      name = 'sample_aiken.txt';
      mime = 'text/plain;charset=utf-8';
      content = `Which organelle generates ATP via cellular respiration?\nA. Golgi apparatus\nB. Mitochondrion\nC. Lysosome\nD. Ribosome\nANSWER: B`;
    } else {
      name = 'sample_kahoot.csv';
      mime = 'text/csv;charset=utf-8';
      content = `Question - max 120 characters,Answer 1,Answer 2,Answer 3,Answer 4,Time limit,Correct answer(s)\n"What is the chemical symbol for Gold?",Ag,Au,Fe,Cu,20,2`;
    }

    triggerUint8ArrayDownload(new TextEncoder().encode(content), name, mime);
  };

  const commitActiveQuiz = async (action: 'save' | 'play' | 'studio') => {
    if (!activeEntry || !activeValidation || activeValidation.errorCount > 0 || activeEntry.questions.length === 0) {
      return;
    }

    const built = buildQuizResponseFromImport(
      {
        title: activeEntry.title,
        summary: activeEntry.summary,
        difficulty: activeEntry.difficulty,
        questions: activeEntry.questions,
        detectedFormat: activeEntry.job.detectedFormat,
      },
      persona
    );

    recordImportedSourceMeta(activeEntry);

    if (action === 'save') {
      setIsSaving(true);
      try {
        if (onSaveToLibrary) {
          await onSaveToLibrary(built);
        } else if (onQuizImported) {
          await onQuizImported(built);
        }
        setSaveBanner(`Saved "${built.quiz_title}" (${built.questions.length} questions) to your workspace.`);
        soundFx.playSuccess();
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (action === 'studio') {
      if (onEditInStudio) {
        onEditInStudio(built);
      } else if (onQuizImported) {
        onQuizImported(built);
      }
      onClose?.();
      return;
    }

    if (onStartQuiz) {
      onStartQuiz(built);
    } else if (onQuizImported) {
      onQuizImported(built);
    }
    onClose?.();
  };

  if (!embedded && !isOpen) return null;

  const content = (
    <div className="flex flex-col h-full text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/80 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
            <Upload className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
              Quiz Import &amp; Validation Center
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              PDF · DOCX · DOC · XLSX · CSV · TXT · JSON · Kahoot CSV · Quizlet TSV · Moodle GIFT · Aiken · QTI XML
            </p>
          </div>
        </div>
        {!embedded && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Import Center"
            className="p-2.5 min-h-[42px] min-w-[42px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Upload / Paste Switch + Samples */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setInputMode('files')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                inputMode === 'files'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Bulk File Import</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                inputMode === 'paste'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Paste Quiz Source</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Sample templates:</span>
            {(['json', 'kahoot', 'gift', 'aiken'] as const).map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => handleDownloadSample(tpl)}
                className="px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold uppercase cursor-pointer"
              >
                {tpl}
              </button>
            ))}
          </div>
        </div>

        {/* File Dropzone or Paste Editor */}
        {inputMode === 'files' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void processFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-2 ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
                : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 bg-slate-50/60 dark:bg-slate-800/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".json,.txt,.md,.csv,.tsv,.xlsx,.docx,.doc,.pdf,.gift,.aiken,.xml"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void processFiles(e.target.files);
                }
                e.target.value = '';
              }}
              className="hidden"
            />
            <FileCode className="w-8 h-8 text-indigo-600 dark:text-indigo-400" />
            <p className="text-sm font-semibold">
              Drop single or multiple quiz files here, or{' '}
              <span className="text-indigo-600 dark:text-indigo-400 underline">browse device</span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-detects questions, answer choices, verified keys, explanations, duplicates, and missing answers.
            </p>
          </div>
        ) : (
          <div className="space-y-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold flex items-center gap-2">
                <span>Format Hint Filename:</span>
                <input
                  type="text"
                  value={pastedFilename}
                  onChange={(e) => setPastedFilename(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </label>
            </div>
            <textarea
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              rows={7}
              placeholder="Paste QuizMe JSON, Moodle GIFT, Aiken, Kahoot CSV, Quizlet TSV, QTI XML, or numbered quiz text..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!pastedText.trim()}
                onClick={() => void handleParsePaste()}
                className="px-4 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Parse &amp; Validate Text
              </button>
            </div>
          </div>
        )}

        {/* Batch Queue List */}
        {entries.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">Import Queue ({entries.length} files)</span>
              <button
                type="button"
                onClick={() => {
                  setEntries([]);
                  setActiveId(null);
                }}
                className="text-slate-500 hover:text-rose-600 font-semibold cursor-pointer"
              >
                Clear Queue
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {entries.map((entry) => {
                const isSelected = activeEntry?.job.id === entry.job.id;
                const val = validateImportedQuestions(entry.questions);
                return (
                  <button
                    key={entry.job.id}
                    type="button"
                    onClick={() => setActiveId(entry.job.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">{entry.job.fileName}</span>
                      <span className="text-[11px] font-semibold uppercase text-slate-500 tabular-nums shrink-0">
                        {entry.job.detectedFormat} · {entry.questions.length} Qs
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          entry.job.status === 'error'
                            ? 'bg-rose-500'
                            : val.errorCount > 0
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${entry.job.progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {entry.job.status === 'parsing'
                          ? 'Parsing file...'
                          : entry.job.errorMessage
                          ? entry.job.errorMessage
                          : `${val.validCount} valid · ${val.errorCount} errors · ${val.warningCount} warnings`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Entry Validation + Inline Pre-Save Editor */}
        {activeEntry && activeValidation && (
          <div className="space-y-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {/* Metadata & Diagnostic Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  {activeValidation.errorCount === 0 && activeEntry.questions.length > 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                  )}
                  <span>
                    Pre-Save Review &amp; Validation ({activeValidation.validCount}/
                    {activeValidation.totalDetected} verified)
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {activeValidation.missingAnswerCount} missing answers ·{' '}
                  {activeValidation.duplicateCount} duplicates · {activeValidation.warningCount} warnings
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {activeValidation.duplicateCount > 0 && (
                  <button
                    type="button"
                    onClick={handleDeduplicate}
                    className="px-3 py-1.5 min-h-[36px] rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer"
                  >
                    Remove {activeValidation.duplicateCount} Duplicate
                    {activeValidation.duplicateCount === 1 ? '' : 's'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilterIssuesOnly((prev) => !prev)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg border font-semibold cursor-pointer ${
                    filterIssuesOnly
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {filterIssuesOnly ? 'Show All Items' : 'Show Issues Only'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadErrorReport}
                  className="px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Error Report</span>
                </button>
              </div>
            </div>

            {activeEntry.job.errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {activeEntry.job.errorMessage}
              </div>
            )}

            {activeValidation.errorCount > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                Resolve {activeValidation.errorCount} blocking issue(s) below (such as entering any missing correct answers) before saving or launching this quiz. Quiz Me! never fabricates missing answer keys.
              </div>
            )}

            {saveBanner && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{saveBanner}</span>
              </div>
            )}

            {/* Editable Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="sm:col-span-2 space-y-1">
                <span className="font-semibold block">Imported Quiz Title</span>
                <input
                  type="text"
                  value={activeEntry.title}
                  onChange={(e) =>
                    updateActiveEntry((entry) => ({ ...entry, title: e.target.value }))
                  }
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold block">Difficulty</span>
                <select
                  value={activeEntry.difficulty}
                  onChange={(e) =>
                    updateActiveEntry((entry) => ({
                      ...entry,
                      difficulty: e.target.value as DifficultyType,
                    }))
                  }
                  className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Master">Master</option>
                </select>
              </label>
            </div>

            {/* Inline Editable Question Rows */}
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {activeEntry.questions.map((q, qIdx) => {
                const qIssues = activeValidation.issues.filter((i) => i.questionIndex === qIdx);
                if (filterIssuesOnly && qIssues.length === 0) return null;

                return (
                  <div
                    key={`${q.id}-${qIdx}`}
                    className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                      qIssues.some((i) => i.severity === 'error')
                        ? 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-indigo-600 dark:text-indigo-400 shrink-0 pt-2 tabular-nums">
                        Q{qIdx + 1}
                      </span>
                      <input
                        type="text"
                        value={q.question}
                        onChange={(e) => updateQuestionField(qIdx, { question: e.target.value })}
                        placeholder="Question prompt..."
                        className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => removeQuestion(qIdx)}
                        aria-label={`Delete question ${qIdx + 1}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {q.options && q.options.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect =
                            q.correct_answer.trim().toLowerCase() === opt.trim().toLowerCase() &&
                            opt.trim().length > 0;
                          return (
                            <div key={oIdx} className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateQuestionField(qIdx, { correct_answer: opt })}
                                title="Set as verified correct answer"
                                className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                                  isCorrect
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:border-emerald-500'
                                }`}
                              >
                                {String.fromCharCode(65 + oIdx)}
                              </button>
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => updateQuestionOption(qIdx, oIdx, e.target.value)}
                                className="flex-1 min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                              />
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestionField(qIdx, {
                              options: [...(q.options || []), `Option ${(q.options?.length || 0) + 1}`],
                            })
                          }
                          className="text-left text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add option</span>
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold text-slate-500">
                          Verified Correct Answer {!q.correct_answer.trim() && '(Required)'}
                        </span>
                        <input
                          type="text"
                          value={q.correct_answer}
                          onChange={(e) =>
                            updateQuestionField(qIdx, { correct_answer: e.target.value })
                          }
                          placeholder="Enter exact verified answer..."
                          className={`w-full min-h-[34px] px-2.5 rounded-lg border bg-white dark:bg-slate-900 ${
                            !q.correct_answer.trim()
                              ? 'border-rose-400 dark:border-rose-700'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-semibold text-slate-500">
                          Explanation (Optional)
                        </span>
                        <input
                          type="text"
                          value={q.explanation}
                          onChange={(e) =>
                            updateQuestionField(qIdx, { explanation: e.target.value })
                          }
                          placeholder="Why this answer is correct..."
                          className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </label>
                    </div>

                    {qIssues.length > 0 && (
                      <div className="pl-6 space-y-0.5 text-[11px]">
                        {qIssues.map((iss, idx) => (
                          <div
                            key={idx}
                            className={
                              iss.severity === 'error'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {iss.severity === 'error' ? 'Error: ' : 'Notice: '}
                            {iss.message}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Action Bar */}
      <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
        {!embedded && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Supports batch inspection, duplicate cleanup, and non-destructive pre-save edits.
          </span>
        )}

        {activeEntry && activeValidation && (
          <div className="flex flex-wrap items-center gap-2">
            {onEditInStudio && (
              <button
                type="button"
                disabled={activeValidation.errorCount > 0 || activeEntry.questions.length === 0}
                onClick={() => void commitActiveQuiz('studio')}
                className="px-3.5 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit in Studio</span>
              </button>
            )}
            <button
              type="button"
              disabled={
                isSaving || activeValidation.errorCount > 0 || activeEntry.questions.length === 0
              }
              onClick={() => void commitActiveQuiz('save')}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save to Library'}</span>
            </button>
            <button
              type="button"
              disabled={activeValidation.errorCount > 0 || activeEntry.questions.length === 0}
              onClick={() => void commitActiveQuiz('play')}
              className="px-4 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Play Imported Quiz</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {content}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5">
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col">
        {content}
      </div>
    </div>
  );
};
