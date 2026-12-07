import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  Image as ImageIcon,
  Printer,
} from 'lucide-react';
import type { QuizResponse } from '../../types/quiz';
import type { AnswerSheetConfig } from '../../types/customizationExport';
import {
  generateAnswerSheetDocxBytes,
  generateAnswerSheetHtml,
  generateAnswerSheetPdfBytes,
  generateBatchQuizPrintHtml,
  printHtmlViaIframe,
  type PrintScopeMode,
} from '../../utils/answerSheetExporter';
import {
  isValidLogoDataUrl,
  loadSavedExportConfig,
  triggerUint8ArrayDownload,
} from '../../utils/quizExportCenter';
import {
  DEFAULT_ANSWER_SHEET_CONFIG,
  loadSavedAnswerSheetConfig,
  saveAnswerSheetConfig,
} from '../../utils/quizTemplateStore';
import { soundFx } from '../../utils/audio';

interface PrintAndAnswerSheetStudioProps {
  availableQuizzes: QuizResponse[];
  onStatusMessage?: (msg: string) => void;
}

export const PrintAndAnswerSheetStudio: React.FC<PrintAndAnswerSheetStudioProps> = ({
  availableQuizzes,
  onStatusMessage,
}) => {
  const [selectedQuizIndices, setSelectedQuizIndices] = useState<number[]>(() =>
    availableQuizzes.length > 0 ? [0] : []
  );
  const [printScope, setPrintScope] = useState<PrintScopeMode>('separate_answer_sheet');
  const [inkSavingMode, setInkSavingMode] = useState(true);
  const [bwMode, setBwMode] = useState(false);
  const [pageBreakMode, setPageBreakMode] = useState<'auto' | 'keep_together' | 'one_per_page'>('keep_together');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);
  const [sheetConfig, setSheetConfig] = useState<AnswerSheetConfig>(() =>
    loadSavedAnswerSheetConfig()
  );
  const [notice, setNotice] = useState<string | null>(null);

  const selectedQuizzes = useMemo(
    () =>
      selectedQuizIndices
        .map((idx) => availableQuizzes[idx])
        .filter((q): q is QuizResponse => Boolean(q)),
    [availableQuizzes, selectedQuizIndices]
  );

  const primaryQuiz = selectedQuizzes[0] || availableQuizzes[0] || null;

  const updateSheet = <K extends keyof AnswerSheetConfig>(key: K, val: AnswerSheetConfig[K]) => {
    const next = { ...sheetConfig, [key]: val };
    setSheetConfig(next);
    saveAnswerSheetConfig(next);
  };

  const toggleQuizIndex = (idx: number) => {
    setSelectedQuizIndices((prev) =>
      prev.includes(idx)
        ? prev.length > 1
          ? prev.filter((i) => i !== idx)
          : prev
        : [...prev, idx]
    );
  };

  const toggleQuestionId = (qId: number) => {
    setSelectedQuestionIds((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId]
    );
  };

  const previewHtml = useMemo(() => {
    if (selectedQuizzes.length === 0) {
      return '<!DOCTYPE html><html><body style="font-family:sans-serif;padding:32px;color:#64748b;">Create or select a quiz first to preview printable pages and answer sheets.</body></html>';
    }
    const baseExport = {
      ...loadSavedExportConfig(),
      inkSavingMode,
      bwMode,
      pageBreakMode,
      selectedQuestionIds:
        printScope === 'selected_questions' && selectedQuestionIds.length > 0
          ? selectedQuestionIds
          : undefined,
    };
    return generateBatchQuizPrintHtml(selectedQuizzes, baseExport, { ...sheetConfig, inkSavingMode }, printScope);
  }, [
    selectedQuizzes,
    printScope,
    inkSavingMode,
    bwMode,
    pageBreakMode,
    selectedQuestionIds,
    sheetConfig,
  ]);

  const handlePrint = () => {
    soundFx.playClick();
    printHtmlViaIframe(previewHtml);
  };

  const handleDownloadAnswerPdf = () => {
    if (!primaryQuiz) return;
    soundFx.playClick();
    const bytes = generateAnswerSheetPdfBytes(primaryQuiz, { ...sheetConfig, inkSavingMode });
    triggerUint8ArrayDownload(
      bytes,
      `${primaryQuiz.quiz_title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_answer_sheet.pdf`,
      'application/pdf'
    );
    const msg = 'Downloaded customizable Answer Sheet PDF.';
    setNotice(msg);
    onStatusMessage?.(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const handleDownloadAnswerDocx = async () => {
    if (!primaryQuiz) return;
    soundFx.playClick();
    const bytes = await generateAnswerSheetDocxBytes(primaryQuiz, { ...sheetConfig, inkSavingMode });
    triggerUint8ArrayDownload(
      bytes,
      `${primaryQuiz.quiz_title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_answer_sheet.docx`,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    const msg = 'Downloaded customizable Answer Sheet DOCX.';
    setNotice(msg);
    onStatusMessage?.(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const handleDownloadHtml = () => {
    if (!primaryQuiz) return;
    const html =
      printScope === 'separate_answer_sheet'
        ? generateAnswerSheetHtml(primaryQuiz, { ...sheetConfig, inkSavingMode })
        : previewHtml;
    const bytes = new TextEncoder().encode(html);
    triggerUint8ArrayDownload(
      bytes,
      `${primaryQuiz.quiz_title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_printable.html`,
      'text/html;charset=utf-8'
    );
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (isValidLogoDataUrl(url)) updateSheet('orgLogoDataUrl', url);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
            <Printer className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Printing, Print Preview &amp; Answer Sheet Studio</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Print single or batch quizzes, selected questions, or customizable MCQ/theory answer sheets with ink-saving and monochrome modes.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={!primaryQuiz}
            onClick={handlePrint}
            className="px-4 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Previewed Pages</span>
          </button>
          <button
            type="button"
            disabled={!primaryQuiz}
            onClick={handleDownloadAnswerPdf}
            className="px-3.5 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Answer Sheet PDF</span>
          </button>
          <button
            type="button"
            disabled={!primaryQuiz}
            onClick={() => void handleDownloadAnswerDocx()}
            className="px-3.5 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Answer Sheet DOCX</span>
          </button>
          <button
            type="button"
            disabled={!primaryQuiz}
            onClick={handleDownloadHtml}
            className="px-3 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold cursor-pointer"
          >
            HTML
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Configuration */}
        <div className="xl:col-span-5 space-y-4 text-xs">
          {/* Batch Quiz Selector */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold">Quizzes to Print ({selectedQuizzes.length} selected)</span>
              {availableQuizzes.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedQuizIndices(availableQuizzes.map((_, i) => i))}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  Select All
                </button>
              )}
            </div>
            {availableQuizzes.length === 0 ? (
              <p className="text-slate-500">No saved or active quizzes yet.</p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {availableQuizzes.map((q, idx) => (
                  <label
                    key={`${q.quiz_title}-${idx}`}
                    className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedQuizIndices.includes(idx)}
                      onChange={() => toggleQuizIndex(idx)}
                      className="w-4 h-4 accent-indigo-600 rounded shrink-0"
                    />
                    <span className="truncate font-medium flex-1">{q.quiz_title}</span>
                    <span className="text-slate-400 tabular-nums shrink-0">{q.questions.length} Qs</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Print Scope & Mode */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <label className="space-y-1 block">
              <span className="font-bold block">Print Mode</span>
              <select
                value={printScope}
                onChange={(e) => setPrintScope(e.target.value as PrintScopeMode)}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="separate_answer_sheet">Customizable Separate Answer Sheet</option>
                <option value="entire_quiz">Entire Quiz + Answer Key</option>
                <option value="questions_only">Student Questions Only (No Answers)</option>
                <option value="selected_questions">Selected Questions Only</option>
                <option value="marking_scheme">Marking Scheme &amp; Keys</option>
                <option value="explanations_only">Full Explanations Study Packet</option>
              </select>
            </label>

            {printScope === 'selected_questions' && primaryQuiz && (
              <div className="max-h-32 overflow-y-auto space-y-1 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                {primaryQuiz.questions.map((q, idx) => (
                  <label key={q.id} className="flex items-center gap-2 cursor-pointer py-0.5">
                    <input
                      type="checkbox"
                      checked={selectedQuestionIds.includes(q.id)}
                      onChange={() => toggleQuestionId(q.id)}
                      className="w-3.5 h-3.5 accent-indigo-600"
                    />
                    <span className="truncate">{idx + 1}. {q.question}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold block">Page Breaks</span>
                <select
                  value={pageBreakMode}
                  onChange={(e) => setPageBreakMode(e.target.value as any)}
                  className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="keep_together">Keep Together</option>
                  <option value="auto">Compact Flow</option>
                  <option value="one_per_page">1 Per Page</option>
                </select>
              </label>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inkSavingMode}
                    onChange={(e) => setInkSavingMode(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Ink-Saving Mode</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bwMode}
                    onChange={(e) => setBwMode(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>B&amp;W Mode</span>
                </label>
              </div>
            </div>
          </div>

          {/* Customizable Answer Sheet Settings */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold">Answer Sheet Designer</span>
              <button
                type="button"
                onClick={() => {
                  setSheetConfig({ ...DEFAULT_ANSWER_SHEET_CONFIG });
                  saveAnswerSheetConfig({ ...DEFAULT_ANSWER_SHEET_CONFIG });
                }}
                className="text-slate-500 hover:text-indigo-600 font-semibold cursor-pointer"
              >
                Reset Sheet
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold block">Sheet Layout</span>
                <select
                  value={sheetConfig.mode}
                  onChange={(e) => updateSheet('mode', e.target.value as AnswerSheetConfig['mode'])}
                  className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="mcq_bubble">MCQ Bubble OMR</option>
                  <option value="mcq_box">MCQ Box Grid</option>
                  <option value="theory_lined">Theory Lined</option>
                  <option value="theory_boxed">Theory Boxed</option>
                  <option value="combined">Combined MCQ + Theory</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold block">Columns / Lines</span>
                <div className="flex gap-2">
                  <select
                    value={sheetConfig.bubbleColumns}
                    onChange={(e) => updateSheet('bubbleColumns', Number(e.target.value) as 1 | 2 | 3)}
                    aria-label="Bubble columns"
                    className="w-1/2 min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value={1}>1 col</option>
                    <option value={2}>2 col</option>
                    <option value={3}>3 col</option>
                  </select>
                  <input
                    type="number"
                    min={2}
                    max={12}
                    value={sheetConfig.theoryAnswerLines}
                    onChange={(e) => updateSheet('theoryAnswerLines', Number(e.target.value))}
                    aria-label="Theory answer lines"
                    className="w-1/2 min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                  />
                </div>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { key: 'showStudentName', label: 'Name' },
                  { key: 'showStudentId', label: 'Student ID' },
                  { key: 'showClassField', label: 'Class' },
                  { key: 'showSubjectField', label: 'Subject' },
                  { key: 'showDateField', label: 'Date' },
                  { key: 'includeSeparateMarkingGuide', label: 'Marking Guide' },
                ] as const
              ).map((f) => (
                <label key={f.key} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(sheetConfig[f.key])}
                    onChange={(e) => updateSheet(f.key, e.target.checked)}
                    className="w-3.5 h-3.5 accent-indigo-600"
                  />
                  <span>{f.label}</span>
                </label>
              ))}
            </div>

            <input
              type="text"
              value={sheetConfig.orgName}
              onChange={(e) => updateSheet('orgName', e.target.value)}
              placeholder="School / Institution Name"
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <textarea
              value={sheetConfig.instructionsText}
              onChange={(e) => updateSheet('instructionsText', e.target.value)}
              rows={2}
              placeholder="Candidate instructions..."
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1.5 cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{sheetConfig.orgLogoDataUrl ? 'Replace Org Logo' : 'Add Org Logo'}</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="sr-only" />
              </label>
              {sheetConfig.orgLogoDataUrl && (
                <button
                  type="button"
                  onClick={() => updateSheet('orgLogoDataUrl', '')}
                  className="text-rose-600 font-semibold cursor-pointer"
                >
                  Clear Logo
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Live Print Preview */}
        <div className="xl:col-span-7 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 flex flex-col min-h-[520px]">
          <div className="flex items-center justify-between pb-3 text-xs">
            <span className="font-bold">Clean Paginated Print Preview</span>
            <span className="text-slate-500 tabular-nums">
              {selectedQuizzes.length} quiz{selectedQuizzes.length === 1 ? '' : 'zes'} · {sheetConfig.pageSize.toUpperCase()} {sheetConfig.orientation}
            </span>
          </div>
          <iframe
            title="Printable Answer Sheet Preview"
            srcDoc={previewHtml}
            className="flex-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white min-h-[460px]"
          />
        </div>
      </div>
    </div>
  );
};
