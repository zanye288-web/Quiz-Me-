import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Layers,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  QuizTemplateCategory,
  QuizTemplatePreset,
} from '../../types/customizationExport';
import {
  applyQuizTemplate,
  BUILT_IN_QUIZ_TEMPLATES,
  createCustomQuizTemplate,
  decodeTemplateShareCode,
  deleteCustomQuizTemplate,
  duplicateQuizTemplate,
  encodeTemplateShareCode,
  loadSavedAnswerSheetConfig,
  loadUserQuizTemplates,
  restoreAllTemplateDefaults,
} from '../../utils/quizTemplateStore';
import { loadSavedExportConfig } from '../../utils/quizExportCenter';
import { loadQuizAppearance } from '../../utils/quizAppearanceEngine';
import { useTheme } from '../../context/ThemeContext';
import { soundFx } from '../../utils/audio';

interface QuizTemplatesHubProps {
  onStatusMessage?: (msg: string) => void;
}

export const QuizTemplatesHub: React.FC<QuizTemplatesHubProps> = ({
  onStatusMessage,
}) => {
  const { fontFamily, setFontFamily } = useTheme();
  const [userTemplates, setUserTemplates] = useState<QuizTemplatePreset[]>(() =>
    loadUserQuizTemplates()
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | QuizTemplateCategory>('all');
  const [activeAppliedId, setActiveAppliedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<QuizTemplateCategory>('custom');
  const [newDesc, setNewDesc] = useState('');
  const [shareInput, setShareInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setNotice(msg);
    onStatusMessage?.(msg);
    setTimeout(() => setNotice(null), 2400);
  };

  const allTemplates = [...userTemplates, ...BUILT_IN_QUIZ_TEMPLATES].filter(
    (t) => categoryFilter === 'all' || t.category === categoryFilter
  );

  const handleSaveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createCustomQuizTemplate(
      newName,
      newCategory,
      newDesc || 'Bundled export, quiz appearance, and answer sheet preset',
      {
        exportConfig: loadSavedExportConfig(),
        appearanceConfig: loadQuizAppearance(),
        answerSheetConfig: loadSavedAnswerSheetConfig(),
        fontFamily,
      }
    );
    setUserTemplates(loadUserQuizTemplates());
    setNewName('');
    setNewDesc('');
    soundFx.playCorrect();
    notify('Saved current workspace setup as a reusable template.');
  };

  const handleApply = (tpl: QuizTemplatePreset) => {
    soundFx.playSelect();
    applyQuizTemplate(tpl, setFontFamily);
    setActiveAppliedId(tpl.id);
    notify(`Applied template "${tpl.name}" across Export Center, Appearance & Answer Sheets.`);
  };

  const handleCopyShareCode = async (tpl: QuizTemplatePreset) => {
    const code = encodeTemplateShareCode(tpl);
    try {
      await navigator.clipboard.writeText(code);
      soundFx.playCorrect();
      notify(`Copied share code for "${tpl.name}".`);
    } catch {
      setShareInput(code);
    }
  };

  const handleImportShareCode = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = decodeTemplateShareCode(shareInput);
    if (!res.ok || !res.template) {
      setErrorMsg(res.error || 'Could not import share code.');
      return;
    }
    setUserTemplates(loadUserQuizTemplates());
    setShareInput('');
    notify(`Imported template "${res.template.name}".`);
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const text = await file.text();
    const res = decodeTemplateShareCode(text);
    if (!res.ok || !res.template) {
      setErrorMsg(res.error || 'Invalid template JSON.');
    } else {
      setUserTemplates(loadUserQuizTemplates());
      notify(`Imported "${res.template.name}".`);
    }
    e.target.value = '';
  };

  const handleExportJson = (tpl: QuizTemplatePreset) => {
    const blob = new Blob([JSON.stringify({ app: 'Quiz Me!', template: tpl }, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_template.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  };

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Header & Actions */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Quiz Templates &amp; Configuration Bundles</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              One-click bundles syncing Export Layout, Live Quiz Appearance, Typography, and Printable Answer Sheets.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import File</span>
              <input type="file" accept=".json,.txt" onChange={handleImportJsonFile} className="sr-only" />
            </label>
            <button
              type="button"
              onClick={() => {
                restoreAllTemplateDefaults(setFontFamily);
                setActiveAppliedId(null);
                notify('Restored all default export, appearance, and answer sheet settings.');
              }}
              className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Defaults</span>
            </button>
          </div>
        </div>

        {notice && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {errorMsg && (
          <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'all', label: 'All Templates' },
              { id: 'examination', label: 'Examination' },
              { id: 'classroom', label: 'Classroom Test' },
              { id: 'revision', label: 'Revision Exercise' },
              { id: 'practice', label: 'Practice Quiz' },
              { id: 'custom', label: 'Custom Saved' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCategoryFilter(f.id)}
              className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer ${
                categoryFilter === f.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {allTemplates.map((tpl) => {
          const isApplied = activeAppliedId === tpl.id;
          return (
            <div
              key={tpl.id}
              className={`p-5 rounded-2xl border bg-white dark:bg-slate-900 flex flex-col justify-between gap-4 ${
                isApplied
                  ? 'border-indigo-500 ring-1 ring-indigo-500/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <h4 className="text-sm font-bold">{tpl.name}</h4>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                    {tpl.isBuiltIn ? 'Built-in' : 'Custom'} · {tpl.category}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tpl.description}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
                  {tpl.exportConfig.pageSize.toUpperCase()} {tpl.exportConfig.orientation} ·{' '}
                  {tpl.appearanceConfig.cardStyle} card ·{' '}
                  {tpl.answerSheetConfig.mode.replace('_', ' ')} ·{' '}
                  {tpl.exportConfig.includeAnswers ? 'With Answers' : 'Exam Mode (No Key)'}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleApply(tpl)}
                  className="px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {isApplied ? 'Applied' : 'Apply Template'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    duplicateQuizTemplate(tpl);
                    setUserTemplates(loadUserQuizTemplates());
                    notify(`Duplicated "${tpl.name}".`);
                  }}
                  className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyShareCode(tpl)}
                  className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportJson(tpl)}
                  aria-label={`Export JSON for ${tpl.name}`}
                  className="p-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                {!tpl.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => setUserTemplates(deleteCustomQuizTemplate(tpl.id))}
                    aria-label={`Delete ${tpl.name}`}
                    className="p-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create New Template + Import Share Code */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleSaveCurrent}
          className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
        >
          <h4 className="font-bold text-sm">Save Current Configuration as Template</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Template name (e.g., Biology Midterm)"
              className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              required
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as QuizTemplateCategory)}
              className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="custom">Custom</option>
              <option value="examination">Examination</option>
              <option value="classroom">Classroom Test</option>
              <option value="revision">Revision Exercise</option>
              <option value="practice">Practice Quiz</option>
            </select>
          </div>
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Optional description..."
            className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="px-4 py-2.5 min-h-[40px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Template</span>
          </button>
        </form>

        <form
          onSubmit={handleImportShareCode}
          className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 text-xs"
        >
          <h4 className="font-bold text-sm">Import Template by Share Code (QMT1) or JSON</h4>
          <textarea
            value={shareInput}
            onChange={(e) => setShareInput(e.target.value)}
            placeholder="Paste QMT1:... share code or template JSON here"
            rows={3}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-[11px]"
          />
          <button
            type="submit"
            disabled={!shareInput.trim()}
            className="px-4 py-2.5 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Import Share Code</span>
          </button>
        </form>
      </div>
    </div>
  );
};
