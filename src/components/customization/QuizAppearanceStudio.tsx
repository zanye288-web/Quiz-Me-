import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ExportNumberingStyle,
  QuizAppearanceConfig,
  QuizAppearancePreset,
} from '../../types/customizationExport';
import {
  BUILT_IN_APPEARANCE_PRESETS,
  checkAppearanceContrast,
  createAppearancePreset,
  DEFAULT_QUIZ_APPEARANCE,
  deleteAppearancePreset,
  duplicateAppearancePreset,
  exportAppearancePresetJson,
  importAppearancePresetJson,
  loadQuizAppearance,
  loadUserAppearancePresets,
  renameAppearancePreset,
  resolveAppearanceClasses,
  saveQuizAppearance,
  type ExtendedQuizAppearanceConfig,
} from '../../utils/quizAppearanceEngine';
import { formatQuestionNumber } from '../../utils/questionFormatting';
import { soundFx } from '../../utils/audio';

interface QuizAppearanceStudioProps {
  onStatusMessage?: (msg: string) => void;
}

export const QuizAppearanceStudio: React.FC<QuizAppearanceStudioProps> = ({
  onStatusMessage,
}) => {
  const [config, setConfig] = useState<ExtendedQuizAppearanceConfig>(() =>
    loadQuizAppearance()
  );
  const [userPresets, setUserPresets] = useState<QuizAppearancePreset[]>(() =>
    loadUserAppearancePresets()
  );
  const [newPresetName, setNewPresetName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [previewKind, setPreviewKind] = useState<'objective' | 'theory'>('objective');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setNotice(msg);
    onStatusMessage?.(msg);
    setTimeout(() => setNotice(null), 2200);
  };

  const update = <K extends keyof ExtendedQuizAppearanceConfig>(
    key: K,
    val: ExtendedQuizAppearanceConfig[K]
  ) => {
    const next = { ...config, [key]: val };
    if (
      key === 'questionColorHex' ||
      key === 'answerColorHex' ||
      key === 'surfaceBgHex' ||
      key === 'accentHex'
    ) {
      next.useCustomColors = true;
    }
    setConfig(next);
    saveQuizAppearance(next);
  };

  const contrast = useMemo(() => checkAppearanceContrast(config), [config]);
  const resolved = useMemo(() => resolveAppearanceClasses(config), [config]);

  const applyPreset = (preset: QuizAppearancePreset) => {
    soundFx.playSelect();
    const next: ExtendedQuizAppearanceConfig = {
      ...DEFAULT_QUIZ_APPEARANCE,
      ...preset.config,
    };
    setConfig(next);
    saveQuizAppearance(next);
    notify(`Applied "${preset.name}" appearance.`);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    createAppearancePreset(
      newPresetName,
      `${config.cardStyle} · ${config.choiceLayout} · ${config.spacingDensity}`,
      config
    );
    setUserPresets(loadUserAppearancePresets());
    setNewPresetName('');
    soundFx.playCorrect();
    notify('Saved custom appearance preset.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const res = importAppearancePresetJson(text);
      if (!res.ok || !res.preset) {
        setErrorMsg(res.error || 'Import failed.');
      } else {
        setUserPresets(loadUserAppearancePresets());
        applyPreset(res.preset);
      }
    } catch {
      setErrorMsg('Unable to read preset JSON file.');
    }
    e.target.value = '';
  };

  const handleExportPreset = (preset: QuizAppearancePreset) => {
    const json = exportAppearancePresetJson(preset);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_appearance.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  };

  const handleBgImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setErrorMsg('Background image must be smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      update('backgroundImageDataUrl', String(reader.result || ''));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const allPresets = [...userPresets, ...BUILT_IN_APPEARANCE_PRESETS];

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Header + Presets */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
              <Palette className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Quiz Appearance Customization</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize live quiz cards, choice layouts, patterns, borders, and objective vs theory presentation.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
              <input type="file" accept=".json" onChange={handleImportJson} className="sr-only" />
            </label>
            <button
              type="button"
              onClick={() => {
                setConfig({ ...DEFAULT_QUIZ_APPEARANCE });
                saveQuizAppearance({ ...DEFAULT_QUIZ_APPEARANCE });
                notify('Restored default quiz appearance.');
              }}
              className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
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

        {/* Preset Strip + Save Form */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap gap-2">
            {allPresets.map((preset) => (
              <div
                key={preset.id}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs ${
                  config.id === preset.id
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 font-semibold'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
                }`}
              >
                {renamingId === preset.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      className="px-2 py-0.5 rounded border border-indigo-400 bg-white dark:bg-slate-900 text-xs w-28"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setUserPresets(renameAppearancePreset(preset.id, renameText));
                        setRenamingId(null);
                      }}
                      className="text-indigo-600 font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    {preset.name}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    duplicateAppearancePreset(preset);
                    setUserPresets(loadUserAppearancePresets());
                    notify(`Duplicated "${preset.name}".`);
                  }}
                  aria-label={`Duplicate ${preset.name}`}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleExportPreset(preset)}
                  aria-label={`Export ${preset.name}`}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                </button>
                {!preset.isBuiltIn && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(preset.id);
                        setRenameText(preset.name);
                      }}
                      className="text-[11px] text-slate-500 hover:text-indigo-600 px-1 cursor-pointer"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserPresets(deleteAppearancePreset(preset.id));
                      }}
                      aria-label={`Delete ${preset.name}`}
                      className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleSavePreset} className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Save appearance preset..."
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <button
              type="submit"
              className="px-3.5 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </form>
        </div>
      </div>

      {/* Editor + Live Quiz Runner Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 text-xs">
          {/* Custom Colors + Contrast */}
          <div className="space-y-2.5">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                Override Colors Inside Live Quiz Runner
              </span>
              <input
                type="checkbox"
                checked={Boolean(config.useCustomColors)}
                onChange={(e) => update('useCustomColors', e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
            </label>

            <div className="grid grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 block">Surface</span>
                <input
                  type="color"
                  value={config.surfaceBgHex}
                  onChange={(e) => update('surfaceBgHex', e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 block">Question</span>
                <input
                  type="color"
                  value={config.questionColorHex}
                  onChange={(e) => update('questionColorHex', e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 block">Answer</span>
                <input
                  type="color"
                  value={config.answerColorHex}
                  onChange={(e) => update('answerColorHex', e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 cursor-pointer"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 block">Accent</span>
                <input
                  type="color"
                  value={config.accentHex}
                  onChange={(e) => update('accentHex', e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 cursor-pointer"
                />
              </label>
            </div>

            {config.useCustomColors && (
              <div
                className={`p-2 rounded-xl border text-[11px] flex items-center gap-2 tabular-nums ${
                  contrast.aaPass
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                }`}
              >
                {contrast.aaPass ? (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  Question Contrast {contrast.questionRatio}:1 · Answer Contrast {contrast.answerRatio}:1
                  {contrast.warning ? ` · ${contrast.warning}` : ' · WCAG AA Ready'}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Card Style</span>
              <select
                value={config.cardStyle}
                onChange={(e) => update('cardStyle', e.target.value as QuizAppearanceConfig['cardStyle'])}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="elevated">Elevated Card</option>
                <option value="flat">Flat Surface</option>
                <option value="glass">Frosted Glass</option>
                <option value="outlined">Outlined Border</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Choice Layout</span>
              <select
                value={config.choiceLayout}
                onChange={(e) => update('choiceLayout', e.target.value as QuizAppearanceConfig['choiceLayout'])}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="grid">2-Column Grid</option>
                <option value="list">Stacked List</option>
                <option value="compact">Compact Grid</option>
                <option value="cards">Feature Cards</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Corners</span>
              <select
                value={config.cornerStyle}
                onChange={(e) => update('cornerStyle', e.target.value as QuizAppearanceConfig['cornerStyle'])}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="rounded">Rounded</option>
                <option value="sharp">Sharp Academic</option>
                <option value="pill">Extra Soft</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Border Style</span>
              <select
                value={config.borderStyle}
                onChange={(e) => update('borderStyle', e.target.value as QuizAppearanceConfig['borderStyle'])}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="hairline">Hairline</option>
                <option value="solid">Strong Solid</option>
                <option value="dashed">Dashed</option>
                <option value="none">Borderless</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Shadow</span>
              <select
                value={config.shadowStyle}
                onChange={(e) => update('shadowStyle', e.target.value as QuizAppearanceConfig['shadowStyle'])}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="soft">Soft</option>
                <option value="none">None</option>
                <option value="crisp">Crisp Offset</option>
                <option value="deep">Deep Elevation</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Spacing Density</span>
              <select
                value={config.spacingDensity}
                onChange={(e) =>
                  update('spacingDensity', e.target.value as QuizAppearanceConfig['spacingDensity'])
                }
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="compact">Compact</option>
                <option value="comfortable">Comfortable</option>
                <option value="relaxed">Relaxed</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Divider Style</span>
              <select
                value={config.dividerStyle}
                onChange={(e) => update('dividerStyle', e.target.value as QuizAppearanceConfig['dividerStyle'])}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="line">Hairline Rule</option>
                <option value="dashed">Dashed Line</option>
                <option value="accent">Accent Bar</option>
                <option value="none">No Divider</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Question Numbering</span>
              <select
                value={config.numberingStyle}
                onChange={(e) => update('numberingStyle', e.target.value as ExportNumberingStyle)}
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="numeric_dot">1. 2. 3.</option>
                <option value="q_prefix">Q1 Q2 Q3</option>
                <option value="paren">1) 2) 3)</option>
                <option value="roman">I. II. III.</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Objective Layout</span>
              <select
                value={config.objectiveLayout}
                onChange={(e) =>
                  update('objectiveLayout', e.target.value as QuizAppearanceConfig['objectiveLayout'])
                }
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="two_column">Two-Column Tiles</option>
                <option value="stacked">Single Column Stack</option>
                <option value="cards">Split Choice Cards</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">Theory Layout</span>
              <select
                value={config.theoryLayout}
                onChange={(e) =>
                  update('theoryLayout', e.target.value as QuizAppearanceConfig['theoryLayout'])
                }
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="boxed">Boxed Response Frame</option>
                <option value="lined">Ruled Notebook Lines</option>
                <option value="compact">Compact Response</option>
              </select>
            </label>
          </div>

          {/* Background Pattern & Image */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-700 dark:text-slate-300 block">
                Background Pattern
              </span>
              <select
                value={config.backgroundPattern}
                onChange={(e) =>
                  update('backgroundPattern', e.target.value as QuizAppearanceConfig['backgroundPattern'])
                }
                className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="none">None</option>
                <option value="dots">Subtle Dots</option>
                <option value="grid">Coordinate Grid</option>
                <option value="paper">Ruled Paper</option>
                <option value="diagonal">Diagonal Hatch</option>
              </select>
            </label>

            <div className="flex items-center gap-2">
              <label className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1.5 cursor-pointer">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{config.backgroundImageDataUrl ? 'Change Bg Image' : 'Upload Bg Image'}</span>
                <input type="file" accept="image/*" onChange={handleBgImageUpload} className="sr-only" />
              </label>
              {config.backgroundImageDataUrl && (
                <button
                  type="button"
                  onClick={() => update('backgroundImageDataUrl', '')}
                  className="px-3 py-2 min-h-[38px] rounded-xl text-rose-600 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                >
                  Clear Image
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Quiz Runner Preview */}
        <div className="xl:col-span-7 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/60 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Live Quiz Runner Card Preview</span>
            </div>
            <div className="flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 gap-1 text-xs">
              <button
                type="button"
                onClick={() => setPreviewKind('objective')}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  previewKind === 'objective'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Objective MCQ
              </button>
              <button
                type="button"
                onClick={() => setPreviewKind('theory')}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  previewKind === 'theory'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Theory / Written
              </button>
            </div>
          </div>

          <div className={resolved.cardClass} style={resolved.cardInlineStyle}>
            <div className={`pb-3 flex items-center justify-between text-xs ${resolved.dividerClass}`}>
              <span
                className="font-mono font-bold tabular-nums"
                style={config.useCustomColors ? { color: config.accentHex } : undefined}
              >
                {formatQuestionNumber(0, config.numberingStyle)} · Thermodynamics · 2 pts
              </span>
              <span className="text-slate-500">Live Style Applied</span>
            </div>

            <h4
              className="qol-font-question text-base sm:text-lg font-bold leading-snug"
              style={config.useCustomColors ? { color: config.questionColorHex } : undefined}
            >
              {previewKind === 'objective'
                ? 'Which thermodynamic quantity remains constant during a reversible adiabatic expansion?'
                : 'Derive the relationship between pressure and volume for an ideal gas undergoing an adiabatic transformation.'}
            </h4>

            {previewKind === 'objective' ? (
              <div className={resolved.choiceGridClass}>
                {['Entropy (S)', 'Temperature (T)', 'Internal Energy (U)', 'Enthalpy (H)'].map(
                  (opt, idx) => (
                    <div
                      key={opt}
                      className={`p-3 ${resolved.cornerClass} border flex items-center gap-2.5 text-xs sm:text-sm ${
                        idx === 0
                          ? 'border-indigo-500 ring-1 ring-indigo-500/40 font-semibold'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                      style={
                        config.useCustomColors
                          ? {
                              color: config.answerColorHex,
                              borderColor: idx === 0 ? config.accentHex : undefined,
                            }
                          : undefined
                      }
                    >
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center font-mono text-xs font-bold text-white shrink-0"
                        style={{ backgroundColor: config.accentHex }}
                      >
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span>{opt}</span>
                    </div>
                  )
                )}
              </div>
            ) : (
              <div
                className={`p-4 ${resolved.cornerClass} border border-slate-300 dark:border-slate-700 ${
                  config.theoryLayout === 'lined'
                    ? 'bg-[repeating-linear-gradient(transparent,transparent_27px,rgba(148,163,184,0.3)_28px)] min-h-[140px]'
                    : config.theoryLayout === 'compact'
                    ? 'min-h-[84px]'
                    : 'min-h-[120px]'
                }`}
                style={config.useCustomColors ? { color: config.answerColorHex } : undefined}
              >
                <span className="text-xs opacity-65">
                  Candidate written derivation area ({config.theoryLayout} theory layout)...
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
