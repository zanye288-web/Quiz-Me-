import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileCode,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Palette,
  Presentation,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { QuizResponse } from '../../types/quiz';
import type {
  ExportChoiceLabelStyle,
  ExportCustomizationConfig,
  ExportFileIntegrityResult,
  ExportFormatId,
  ExportHeadingStyle,
  ExportMarginPreset,
  ExportNumberingStyle,
  ExportOrientation,
  ExportPageSize,
  ExportQuestionStyle,
  ExportSpacingPreset,
} from '../../types/customizationExport';
import {
  DEFAULT_EXPORT_CONFIG,
  generateCsvExport,
  generateJsonExport,
  generatePrintableHtmlExport,
  generateQuizExportArtifact,
  generateTxtExport,
  isValidLogoDataUrl,
  loadSavedExportConfig,
  saveExportConfig,
  triggerUint8ArrayDownload,
  validateQuizForExport,
} from '../../utils/quizExportCenter';
import { FONT_CATALOG, useTheme } from '../../context/ThemeContext';
import { soundFx } from '../../utils/audio';
import { loadAllQuizTemplates } from '../../utils/quizTemplateStore';

interface QuizExportCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  quiz: QuizResponse | null;
  initialFormat?: ExportFormatId;
  initialConfigOverride?: Partial<ExportCustomizationConfig>;
  onExportSuccess?: (meta: {
    format: ExportFormatId;
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
  }) => void;
}

const FORMAT_OPTIONS: Array<{
  id: ExportFormatId;
  label: string;
  ext: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'pdf', label: 'PDF Document', ext: '.pdf', description: 'Vectorized print & study packet', icon: FileText },
  { id: 'docx', label: 'Microsoft Word', ext: '.docx', description: 'Editable OOXML Word document', icon: FileText },
  { id: 'pptx', label: 'PowerPoint Slides', ext: '.pptx', description: 'Classroom quiz slide deck', icon: Presentation },
  { id: 'xlsx', label: 'Excel Workbook', ext: '.xlsx', description: 'Structured multi-sheet workbook', icon: FileSpreadsheet },
  { id: 'csv', label: 'CSV Spreadsheet', ext: '.csv', description: 'Comma-separated item bank', icon: FileSpreadsheet },
  { id: 'txt', label: 'Plain Text', ext: '.txt', description: 'Universal clean Unicode text', icon: FileText },
  { id: 'json', label: 'Quiz JSON', ext: '.json', description: 'Structured schema v3 re-import', icon: FileCode },
  { id: 'html', label: 'Printable HTML', ext: '.html', description: 'Standalone formatted web sheet', icon: Eye },
];

type SettingsSectionId = 'layout' | 'typography' | 'colors' | 'branding' | 'questions';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const QuizExportCenterModal: React.FC<QuizExportCenterModalProps> = ({
  isOpen,
  onClose,
  quiz,
  initialFormat = 'pdf',
  initialConfigOverride,
  onExportSuccess,
}) => {
  const { customFonts } = useTheme();
  const [activeFormat, setActiveFormat] = useState<ExportFormatId>(initialFormat);
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('layout');
  const [config, setConfig] = useState<ExportCustomizationConfig>(() => ({
    ...loadSavedExportConfig(),
    ...(initialConfigOverride || {}),
  }));
  const [isGenerating, setIsGenerating] = useState(false);
  const [lastIntegrity, setLastIntegrity] = useState<ExportFileIntegrityResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveFormat(initialFormat);
      if (initialConfigOverride) {
        setConfig((prev) => ({ ...prev, ...initialConfigOverride }));
      }
      setLastIntegrity(null);
      setExportError(null);
    }
  }, [isOpen, initialFormat, initialConfigOverride]);

  const validation = useMemo(() => validateQuizForExport(quiz, config), [quiz, config]);

  const textPreview = useMemo(() => {
    if (!quiz) return '';
    if (activeFormat === 'csv') return generateCsvExport(quiz, config);
    if (activeFormat === 'txt') return generateTxtExport(quiz, config);
    if (activeFormat === 'json') return generateJsonExport(quiz, config);
    return '';
  }, [quiz, config, activeFormat]);

  const htmlPreview = useMemo(() => {
    if (!quiz) return '';
    if (activeFormat === 'csv' || activeFormat === 'txt' || activeFormat === 'json') {
      return '';
    }
    return generatePrintableHtmlExport(quiz, config, { includeToolbar: false });
  }, [quiz, config, activeFormat]);

  if (!isOpen || !quiz) return null;

  const updateConfig = <K extends keyof ExportCustomizationConfig>(
    key: K,
    value: ExportCustomizationConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveDefaults = () => {
    soundFx.playClick();
    saveExportConfig(config);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleResetDefaults = () => {
    soundFx.playClick();
    setConfig({ ...DEFAULT_EXPORT_CONFIG });
    setLastIntegrity(null);
    setExportError(null);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);
    if (file.size > 1024 * 1024) {
      setLogoError('Logo image must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!isValidLogoDataUrl(result)) {
        setLogoError('Please choose a valid PNG, JPEG, WebP, or SVG image.');
        return;
      }
      updateConfig('logoDataUrl', result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleQuestionId = (qId: number) => {
    const allIds = quiz.questions.map((q) => q.id);
    const current =
      config.selectedQuestionIds && config.selectedQuestionIds.length > 0
        ? config.selectedQuestionIds
        : allIds;
    const exists = current.includes(qId);
    const next = exists ? current.filter((id) => id !== qId) : [...current, qId];
    updateConfig('selectedQuestionIds', next.length === allIds.length ? undefined : next);
  };

  const handleDownload = async () => {
    if (!validation.ready) {
      setExportError(validation.errors[0] || 'Please fix validation errors before exporting.');
      return;
    }
    soundFx.playClick();
    setIsGenerating(true);
    setExportError(null);
    try {
      const artifact = await generateQuizExportArtifact(quiz, activeFormat, config);
      if (artifact.validation.fileIntegrity) {
        setLastIntegrity(artifact.validation.fileIntegrity);
      }
      if (!artifact.validation.ready) {
        setExportError(artifact.validation.errors.join(' '));
        return;
      }
      triggerUint8ArrayDownload(artifact.bytes, artifact.fileName, artifact.mimeType);
      soundFx.playCorrect();
      onExportSuccess?.({
        format: artifact.format,
        fileName: artifact.fileName,
        mimeType: artifact.mimeType,
        bytes: artifact.bytes,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrintPreview = () => {
    if (!quiz) return;
    soundFx.playClick();
    const html = generatePrintableHtmlExport(quiz, config, { includeToolbar: false });
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1200);
      }, 250);
    }
  };

  const handleCopyPreviewText = async () => {
    const content =
      textPreview || generateTxtExport(quiz, config);
    try {
      await navigator.clipboard.writeText(content);
      soundFx.playCorrect();
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1800);
    } catch {
      setExportError('Clipboard access unavailable in this browser context.');
    }
  };

  const fontChoices: Array<{ label: string; value: string }> = [
    ...FONT_CATALOG.map((f) => ({ label: f.name, value: f.cssFamily })),
    ...customFonts.map((cf) => ({
      label: `${cf.name} (Uploaded)`,
      value: `'QOL-${cf.familyName}', system-ui, sans-serif`,
    })),
  ];

  const selectedIdsSet = new Set(
    config.selectedQuestionIds && config.selectedQuestionIds.length > 0
      ? config.selectedQuestionIds
      : quiz.questions.map((q) => q.id)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Quiz Export Center"
    >
      <div className="w-full max-w-6xl h-[92dvh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Top Bar */}
        <header className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-slate-950/50 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
              Quiz Export Center
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {quiz.quiz_title} · {validation.questionCount} selected questions · {validation.mediaCount} embedded assets
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <select
              aria-label="Apply Export Template"
              defaultValue=""
              onChange={(e) => {
                const tpl = loadAllQuizTemplates().find((t) => t.id === e.target.value);
                if (tpl) {
                  setConfig({ ...tpl.exportConfig, selectedQuestionIds: config.selectedQuestionIds });
                }
              }}
              className="min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold max-w-[180px]"
            >
              <option value="" disabled>
                Apply Template...
              </option>
              {loadAllQuizTemplates().map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleSaveDefaults}
              className="px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {savedNotice ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savedNotice ? 'Saved' : 'Save Preset'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Export Center"
              className="p-2 min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Format Strip */}
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1.5 min-w-max" role="tablist" aria-label="Export Format">
            {FORMAT_OPTIONS.map((fmt) => {
              const Icon = fmt.icon;
              const active = activeFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    soundFx.playClick();
                    setActiveFormat(fmt.id);
                    setLastIntegrity(null);
                  }}
                  className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{fmt.label}</span>
                  <span className={`text-[11px] font-mono ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                    {fmt.ext}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Workspace Split */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Controls Rail */}
          <aside className="w-full lg:w-[370px] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/40 dark:bg-slate-950/30 min-h-0 max-h-[42vh] lg:max-h-none">
            <nav className="flex items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto shrink-0">
              {(
                [
                  { id: 'layout', label: 'Page', icon: Sliders },
                  { id: 'typography', label: 'Style', icon: Type },
                  { id: 'colors', label: 'Colors', icon: Palette },
                  { id: 'branding', label: 'Content', icon: Layers },
                  { id: 'questions', label: 'Items', icon: CheckCircle2 },
                ] as const
              ).map((tab) => {
                const TabIcon = tab.icon;
                const active = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSection(tab.id)}
                    className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {activeSection === 'layout' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Page Size</span>
                      <select
                        value={config.pageSize}
                        onChange={(e) => updateConfig('pageSize', e.target.value as ExportPageSize)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="a4">A4 (210 × 297 mm)</option>
                        <option value="a5">A5 (148 × 210 mm)</option>
                        <option value="letter">Letter (8.5 × 11 in)</option>
                        <option value="legal">Legal (8.5 × 14 in)</option>
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Orientation</span>
                      <select
                        value={config.orientation}
                        onChange={(e) => updateConfig('orientation', e.target.value as ExportOrientation)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Margins</span>
                      <select
                        value={config.margins}
                        onChange={(e) => updateConfig('margins', e.target.value as ExportMarginPreset)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="narrow">Narrow</option>
                        <option value="standard">Standard</option>
                        <option value="wide">Wide</option>
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Item Spacing</span>
                      <select
                        value={config.spacing}
                        onChange={(e) => updateConfig('spacing', e.target.value as ExportSpacingPreset)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="compact">Compact</option>
                        <option value="comfortable">Comfortable</option>
                        <option value="relaxed">Relaxed</option>
                      </select>
                    </label>
                  </div>

                  <label className="space-y-1.5 block">
                    <span className="font-semibold text-slate-700 dark:text-slate-300 block">Page Break Behavior</span>
                    <select
                      value={config.pageBreakMode}
                      onChange={(e) =>
                        updateConfig('pageBreakMode', e.target.value as ExportCustomizationConfig['pageBreakMode'])
                      }
                      className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    >
                      <option value="keep_together">Keep Each Question Together</option>
                      <option value="auto">Automatic Flow</option>
                      <option value="one_per_page">One Question Per Page</option>
                    </select>
                  </label>

                  <label className="flex items-center justify-between min-h-[40px] py-1 cursor-pointer">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Show Page Numbers</span>
                    <input
                      type="checkbox"
                      checked={config.showPageNumbers}
                      onChange={(e) => updateConfig('showPageNumbers', e.target.checked)}
                      className="w-4 h-4 accent-indigo-600 rounded"
                    />
                  </label>
                </>
              )}

              {activeSection === 'typography' && (
                <>
                  <label className="space-y-1.5 block">
                    <span className="font-semibold text-slate-700 dark:text-slate-300 block">Font Family</span>
                    <select
                      value={config.fontFamily}
                      onChange={(e) => updateConfig('fontFamily', e.target.value)}
                      className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                    >
                      {fontChoices.map((fc) => (
                        <option key={fc.label} value={fc.value}>
                          {fc.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 flex justify-between tabular-nums">
                        <span>Font Size</span>
                        <span>{config.fontSizePt}pt</span>
                      </span>
                      <input
                        type="range"
                        min={8}
                        max={20}
                        step={0.5}
                        value={config.fontSizePt}
                        onChange={(e) => updateConfig('fontSizePt', Number(e.target.value))}
                        className="w-full accent-indigo-600"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 flex justify-between tabular-nums">
                        <span>Line Height</span>
                        <span>{config.lineSpacing.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={1.1}
                        max={2.2}
                        step={0.05}
                        value={config.lineSpacing}
                        onChange={(e) => updateConfig('lineSpacing', Number(e.target.value))}
                        className="w-full accent-indigo-600"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Heading Style</span>
                      <select
                        value={config.headingStyle}
                        onChange={(e) => updateConfig('headingStyle', e.target.value as ExportHeadingStyle)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="academic">Academic</option>
                        <option value="classic">Classic</option>
                        <option value="modern">Modern</option>
                        <option value="minimal">Minimal</option>
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Question Style</span>
                      <select
                        value={config.questionStyle}
                        onChange={(e) => updateConfig('questionStyle', e.target.value as ExportQuestionStyle)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="clean">Clean List</option>
                        <option value="card">Framed Cards</option>
                        <option value="bordered">Ruled Dividers</option>
                        <option value="numbered">Numbered Block</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Numbering</span>
                      <select
                        value={config.numberingStyle}
                        onChange={(e) => updateConfig('numberingStyle', e.target.value as ExportNumberingStyle)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="numeric_dot">1. 2. 3.</option>
                        <option value="q_prefix">Q1 Q2 Q3</option>
                        <option value="paren">1) 2) 3)</option>
                        <option value="roman">I. II. III.</option>
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Choice Format</span>
                      <select
                        value={config.choiceLabelStyle}
                        onChange={(e) => updateConfig('choiceLabelStyle', e.target.value as ExportChoiceLabelStyle)}
                        className="w-full min-h-[40px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="A_paren">A) B) C) D)</option>
                        <option value="paren_A">(A) (B) (C) (D)</option>
                        <option value="A_dot">A. B. C. D.</option>
                        <option value="a_paren">a) b) c) d)</option>
                      </select>
                    </label>
                  </div>
                </>
              )}

              {activeSection === 'colors' && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Text</span>
                      <input
                        type="color"
                        value={config.textColorHex}
                        onChange={(e) => updateConfig('textColorHex', e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-white dark:bg-slate-800 p-0.5"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Page Bg</span>
                      <input
                        type="color"
                        value={config.backgroundColorHex}
                        onChange={(e) => updateConfig('backgroundColorHex', e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-white dark:bg-slate-800 p-0.5"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Accent</span>
                      <input
                        type="color"
                        value={config.accentColorHex}
                        onChange={(e) => updateConfig('accentColorHex', e.target.value)}
                        className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-white dark:bg-slate-800 p-0.5"
                      />
                    </label>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="flex items-center justify-between min-h-[40px] cursor-pointer">
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block">Ink-Saving Print Mode</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Removes filled backgrounds and softens accent ink usage
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={config.inkSavingMode}
                        onChange={(e) => updateConfig('inkSavingMode', e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>

                    <label className="flex items-center justify-between min-h-[40px] cursor-pointer">
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block">Black &amp; White Monochrome</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Converts all document colors to crisp grayscale
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={config.bwMode}
                        onChange={(e) => updateConfig('bwMode', e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                  </div>
                </>
              )}

              {activeSection === 'branding' && (
                <>
                  <label className="space-y-1.5 block">
                    <span className="font-semibold text-slate-700 dark:text-slate-300 block">Institution / Organization</span>
                    <input
                      type="text"
                      value={config.institutionName}
                      onChange={(e) => updateConfig('institutionName', e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-3">
                    <label className="space-y-1.5 block">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Header Text</span>
                      <input
                        type="text"
                        value={config.headerText}
                        onChange={(e) => updateConfig('headerText', e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Footer Text</span>
                      <input
                        type="text"
                        value={config.footerText}
                        onChange={(e) => updateConfig('footerText', e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </label>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <label className="flex items-center justify-between min-h-[38px] cursor-pointer">
                      <span className="font-medium">Include Cover Page</span>
                      <input
                        type="checkbox"
                        checked={config.includeCoverPage}
                        onChange={(e) => updateConfig('includeCoverPage', e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                    {config.includeCoverPage && (
                      <input
                        type="text"
                        value={config.coverSubtitle}
                        onChange={(e) => updateConfig('coverSubtitle', e.target.value)}
                        placeholder="Cover subtitle"
                        className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    )}
                    <label className="flex items-center justify-between min-h-[38px] cursor-pointer">
                      <span className="font-medium">Include Answers</span>
                      <input
                        type="checkbox"
                        checked={config.includeAnswers}
                        onChange={(e) => updateConfig('includeAnswers', e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between min-h-[38px] cursor-pointer">
                      <span className="font-medium">Include Explanations</span>
                      <input
                        type="checkbox"
                        checked={config.includeExplanations}
                        onChange={(e) => updateConfig('includeExplanations', e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between min-h-[38px] cursor-pointer">
                      <span className="font-medium">Include Marking Scheme</span>
                      <input
                        type="checkbox"
                        checked={config.includeMarkingScheme}
                        onChange={(e) => updateConfig('includeMarkingScheme', e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="space-y-1.5 block">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Watermark Text</span>
                      <input
                        type="text"
                        value={config.watermarkText}
                        onChange={(e) => updateConfig('watermarkText', e.target.value)}
                        placeholder="Optional watermark (e.g., DRAFT, CONFIDENTIAL)"
                        className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </label>
                    {config.watermarkText && (
                      <label className="space-y-1 block">
                        <span className="text-[11px] text-slate-500 flex justify-between tabular-nums">
                          <span>Watermark Opacity</span>
                          <span>{Math.round(config.watermarkOpacity * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0.04}
                          max={0.35}
                          step={0.02}
                          value={config.watermarkOpacity}
                          onChange={(e) => updateConfig('watermarkOpacity', Number(e.target.value))}
                          className="w-full accent-indigo-600"
                        />
                      </label>
                    )}

                    <div className="space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300 block">Institution Logo</span>
                      <div className="flex items-center gap-2">
                        <label className="px-3 py-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer">
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>{config.logoDataUrl ? 'Replace Logo' : 'Upload Logo'}</span>
                          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={handleLogoUpload} className="sr-only" />
                        </label>
                        {config.logoDataUrl && (
                          <button
                            type="button"
                            onClick={() => updateConfig('logoDataUrl', '')}
                            className="p-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            aria-label="Remove Logo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {logoError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{logoError}</p>}
                    </div>
                  </div>
                </>
              )}

              {activeSection === 'questions' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="font-semibold tabular-nums">
                      Selected: {selectedIdsSet.size} / {quiz.questions.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateConfig('selectedQuestionIds', undefined)}
                      className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {quiz.questions.map((q, idx) => (
                      <label
                        key={q.id}
                        className="flex items-start gap-2.5 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700"
                      >
                        <input
                          type="checkbox"
                          checked={selectedIdsSet.has(q.id)}
                          onChange={() => toggleQuestionId(q.id)}
                          className="mt-0.5 w-4 h-4 accent-indigo-600 rounded shrink-0"
                        />
                        <span className="text-xs leading-snug line-clamp-2">
                          <strong className="tabular-nums">{idx + 1}.</strong> {q.question}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>

          {/* Right Preview + Validation Canvas */}
          <section className="flex-1 min-w-0 flex flex-col bg-slate-100 dark:bg-slate-950 overflow-hidden">
            {/* Validation + Integrity Strip */}
            <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {validation.ready ? (
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Pre-export checks passed</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{validation.errors[0]}</span>
                  </span>
                )}
                {validation.warnings.length > 0 && (
                  <span className="text-amber-700 dark:text-amber-400 truncate">
                    · {validation.warnings.length} notice{validation.warnings.length > 1 ? 's' : ''}: {validation.warnings[0]}
                  </span>
                )}
              </div>

              {lastIntegrity && (
                <div className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-medium tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lastIntegrity.signature} · {formatBytes(lastIntegrity.byteLength)} · {lastIntegrity.details}
                  </span>
                </div>
              )}
            </div>

            {exportError && (
              <div className="px-5 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{exportError}</span>
              </div>
            )}

            {/* Live Preview Container */}
            <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-auto flex flex-col">
              {(activeFormat === 'pptx' || activeFormat === 'xlsx') && (
                <div className="mb-3 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-3 shrink-0">
                  <span>
                    {activeFormat === 'pptx'
                      ? `PowerPoint export builds a ${validation.questionCount + (config.includeAnswers ? 2 : 1)}-slide presentation with speaker notes.`
                      : `Excel workbook exports Overview, Questions (${validation.questionCount} rows), and Answer Key sheets.`}
                  </span>
                  <span className="text-slate-400 tabular-nums shrink-0">Live document layout preview below</span>
                </div>
              )}

              {activeFormat === 'csv' || activeFormat === 'txt' || activeFormat === 'json' ? (
                <pre className="flex-1 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono leading-relaxed overflow-auto whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                  {textPreview}
                </pre>
              ) : (
                <iframe
                  title="Live Document Preview"
                  srcDoc={htmlPreview}
                  className="flex-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white shadow-sm min-h-[340px]"
                />
              )}
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <footer className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {FORMAT_OPTIONS.find((f) => f.id === activeFormat)?.description} · Automatic binary integrity verification enabled
          </p>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleCopyPreviewText}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {copiedText ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copiedText ? 'Copied' : 'Copy Text'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPreview}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>

            <button
              type="button"
              disabled={isGenerating || !validation.ready}
              onClick={handleDownload}
              className="px-5 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>
                {isGenerating
                  ? 'Generating...'
                  : `Download ${FORMAT_OPTIONS.find((f) => f.id === activeFormat)?.ext || ''}`}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
