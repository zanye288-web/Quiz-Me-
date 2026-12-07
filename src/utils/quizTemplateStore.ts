import type {
  AnswerSheetConfig,
  ExportCustomizationConfig,
  QuizAppearanceConfig,
  QuizTemplateCategory,
  QuizTemplatePreset,
} from '../types/customizationExport';
import { DEFAULT_EXPORT_CONFIG, saveExportConfig } from './quizExportCenter';
import {
  DEFAULT_QUIZ_APPEARANCE,
  saveQuizAppearance,
} from './quizAppearanceEngine';

export const QUIZ_TEMPLATES_STORAGE_KEY = 'quizme_quiz_templates_v1';
export const ANSWER_SHEET_CONFIG_STORAGE_KEY = 'quizme_answer_sheet_config_v1';

export const DEFAULT_ANSWER_SHEET_CONFIG: AnswerSheetConfig = {
  mode: 'mcq_bubble',
  pageSize: 'a4',
  orientation: 'portrait',
  showStudentName: true,
  showStudentId: true,
  showClassField: true,
  showSubjectField: true,
  showDateField: true,
  instructionsText: 'Shade one circle clearly per question using dark ink or HB pencil.',
  orgName: 'Quiz Me! Assessment Center',
  orgLogoDataUrl: '',
  includeSeparateMarkingGuide: true,
  theoryAnswerLines: 5,
  bubbleColumns: 2,
  accentColorHex: '#1e293b',
  inkSavingMode: true,
};

export function loadSavedAnswerSheetConfig(): AnswerSheetConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_ANSWER_SHEET_CONFIG };
    }
    const raw = window.localStorage.getItem(ANSWER_SHEET_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ANSWER_SHEET_CONFIG };
    return { ...DEFAULT_ANSWER_SHEET_CONFIG, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_ANSWER_SHEET_CONFIG };
  }
}

export function saveAnswerSheetConfig(config: AnswerSheetConfig): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(ANSWER_SHEET_CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore
  }
}

export const BUILT_IN_QUIZ_TEMPLATES: QuizTemplatePreset[] = [
  {
    id: 'tpl_official_exam',
    name: 'Official Examination Paper',
    category: 'examination',
    description:
      'Formal board-style exam packet with cover page, Q-numbering, strict candidate details, separate bubble OMR sheet, and examiner marking guide.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    fontFamily: 'lora',
    exportConfig: {
      ...DEFAULT_EXPORT_CONFIG,
      headingStyle: 'academic',
      questionStyle: 'clean',
      numberingStyle: 'q_prefix',
      choiceLabelStyle: 'A_dot',
      includeCoverPage: true,
      includeAnswers: false,
      includeExplanations: false,
      includeMarkingScheme: true,
      bwMode: true,
      inkSavingMode: true,
      pageBreakMode: 'keep_together',
      headerText: 'OFFICIAL EXAMINATION PAPER · DO NOT OPEN UNTIL INSTRUCTED',
    },
    appearanceConfig: {
      ...DEFAULT_QUIZ_APPEARANCE,
      id: 'paper_exam_sheet',
      name: 'Paper Examination',
      questionColorHex: '#111827',
      answerColorHex: '#1f2937',
      surfaceBgHex: '#faf8f3',
      accentHex: '#1e293b',
      cardStyle: 'outlined',
      choiceLayout: 'list',
      cornerStyle: 'sharp',
      borderStyle: 'solid',
      shadowStyle: 'none',
      backgroundPattern: 'paper',
      dividerStyle: 'accent',
      spacingDensity: 'relaxed',
      numberingStyle: 'q_prefix',
      objectiveLayout: 'stacked',
      theoryLayout: 'lined',
    },
    answerSheetConfig: {
      ...DEFAULT_ANSWER_SHEET_CONFIG,
      mode: 'combined',
      includeSeparateMarkingGuide: true,
      theoryAnswerLines: 6,
      bubbleColumns: 2,
    },
  },
  {
    id: 'tpl_classroom_test',
    name: 'Classroom Quick Test',
    category: 'classroom',
    description:
      'Efficient ink-saving 1–2 page classroom quiz without cover page, compact spacing, and crisp MCQ box sheet.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    fontFamily: 'plus_jakarta',
    exportConfig: {
      ...DEFAULT_EXPORT_CONFIG,
      margins: 'narrow',
      spacing: 'compact',
      headingStyle: 'modern',
      questionStyle: 'bordered',
      includeCoverPage: false,
      includeAnswers: true,
      includeExplanations: false,
      includeMarkingScheme: false,
      inkSavingMode: true,
    },
    appearanceConfig: {
      ...DEFAULT_QUIZ_APPEARANCE,
      cardStyle: 'flat',
      choiceLayout: 'compact',
      spacingDensity: 'compact',
      numberingStyle: 'numeric_dot',
    },
    answerSheetConfig: {
      ...DEFAULT_ANSWER_SHEET_CONFIG,
      mode: 'mcq_box',
      bubbleColumns: 3,
      includeSeparateMarkingGuide: false,
    },
  },
  {
    id: 'tpl_revision_exercise',
    name: 'Guided Revision Exercise',
    category: 'revision',
    description:
      'Study workbook with framed questions, full solutions, worked explanations, and lined theory workspace.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    fontFamily: 'manrope',
    exportConfig: {
      ...DEFAULT_EXPORT_CONFIG,
      spacing: 'comfortable',
      questionStyle: 'card',
      includeCoverPage: true,
      coverSubtitle: 'Independent Study & Guided Revision Workbook',
      includeAnswers: true,
      includeExplanations: true,
      includeMarkingScheme: true,
      inkSavingMode: false,
    },
    appearanceConfig: {
      ...DEFAULT_QUIZ_APPEARANCE,
      cardStyle: 'elevated',
      choiceLayout: 'grid',
      spacingDensity: 'comfortable',
      theoryLayout: 'boxed',
    },
    answerSheetConfig: {
      ...DEFAULT_ANSWER_SHEET_CONFIG,
      mode: 'theory_lined',
      theoryAnswerLines: 5,
      includeSeparateMarkingGuide: true,
    },
  },
  {
    id: 'tpl_practice_quiz',
    name: 'Interactive Practice Quiz',
    category: 'practice',
    description:
      'Clean low-friction practice layout optimized for onscreen self-testing and downloadable review PDFs.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    fontFamily: 'plus_jakarta',
    exportConfig: {
      ...DEFAULT_EXPORT_CONFIG,
      headingStyle: 'minimal',
      questionStyle: 'clean',
      includeCoverPage: false,
      includeAnswers: true,
      includeExplanations: true,
      includeMarkingScheme: false,
    },
    appearanceConfig: {
      ...DEFAULT_QUIZ_APPEARANCE,
      cardStyle: 'elevated',
      choiceLayout: 'cards',
      cornerStyle: 'rounded',
      objectiveLayout: 'two_column',
    },
    answerSheetConfig: {
      ...DEFAULT_ANSWER_SHEET_CONFIG,
      mode: 'mcq_bubble',
      bubbleColumns: 2,
    },
  },
];

export function loadUserQuizTemplates(): QuizTemplatePreset[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(QUIZ_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserQuizTemplates(templates: QuizTemplatePreset[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(QUIZ_TEMPLATES_STORAGE_KEY, JSON.stringify(templates));
    }
  } catch {
    // ignore
  }
}

export function loadAllQuizTemplates(): QuizTemplatePreset[] {
  return [...loadUserQuizTemplates(), ...BUILT_IN_QUIZ_TEMPLATES];
}

export function createCustomQuizTemplate(
  name: string,
  category: QuizTemplateCategory,
  description: string,
  bundle: {
    exportConfig: ExportCustomizationConfig;
    appearanceConfig: QuizAppearanceConfig;
    answerSheetConfig: AnswerSheetConfig;
    fontFamily?: string;
  }
): QuizTemplatePreset {
  const now = new Date().toISOString();
  const tpl: QuizTemplatePreset = {
    id: `tpl_user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 56) || 'Custom Template',
    category,
    description: description.trim().slice(0, 160) || 'Saved custom quiz configuration bundle',
    isBuiltIn: false,
    exportConfig: { ...bundle.exportConfig },
    appearanceConfig: { ...bundle.appearanceConfig },
    answerSheetConfig: { ...bundle.answerSheetConfig },
    fontFamily: bundle.fontFamily,
    createdAt: now,
    updatedAt: now,
  };
  const next = [tpl, ...loadUserQuizTemplates()];
  saveUserQuizTemplates(next);
  return tpl;
}

export function duplicateQuizTemplate(tpl: QuizTemplatePreset): QuizTemplatePreset {
  return createCustomQuizTemplate(`${tpl.name} (Copy)`, 'custom', tpl.description, {
    exportConfig: tpl.exportConfig,
    appearanceConfig: tpl.appearanceConfig,
    answerSheetConfig: tpl.answerSheetConfig,
    fontFamily: tpl.fontFamily,
  });
}

export function deleteCustomQuizTemplate(id: string): QuizTemplatePreset[] {
  const next = loadUserQuizTemplates().filter((t) => t.id !== id);
  saveUserQuizTemplates(next);
  return next;
}

export function applyQuizTemplate(
  tpl: QuizTemplatePreset,
  onFontChange?: (fontId: string) => void
): void {
  saveExportConfig(tpl.exportConfig);
  saveQuizAppearance({
    ...tpl.appearanceConfig,
    useCustomColors: tpl.id === 'tpl_official_exam',
  });
  saveAnswerSheetConfig(tpl.answerSheetConfig);
  if (tpl.fontFamily && onFontChange) {
    onFontChange(tpl.fontFamily);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('quizme:template-applied', { detail: tpl }));
  }
}

export function restoreAllTemplateDefaults(onFontChange?: (fontId: string) => void): void {
  saveExportConfig({ ...DEFAULT_EXPORT_CONFIG });
  saveQuizAppearance({ ...DEFAULT_QUIZ_APPEARANCE });
  saveAnswerSheetConfig({ ...DEFAULT_ANSWER_SHEET_CONFIG });
  if (onFontChange) onFontChange('plus_jakarta');
}

export function encodeTemplateShareCode(tpl: QuizTemplatePreset): string {
  const json = JSON.stringify({
    v: 1,
    name: tpl.name,
    category: tpl.category,
    description: tpl.description,
    fontFamily: tpl.fontFamily,
    exportConfig: tpl.exportConfig,
    appearanceConfig: tpl.appearanceConfig,
    answerSheetConfig: tpl.answerSheetConfig,
  });
  const utf8 = encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, p1) =>
    String.fromCharCode(parseInt(p1, 16))
  );
  const b64 =
    typeof btoa === 'function'
      ? btoa(utf8)
      : Buffer.from(json, 'utf8').toString('base64');
  return `QMT1:${b64}`;
}

export function decodeTemplateShareCode(raw: string): {
  ok: boolean;
  template?: QuizTemplatePreset;
  error?: string;
} {
  try {
    const trimmed = raw.trim();
    let jsonStr = trimmed;
    if (trimmed.startsWith('QMT1:')) {
      const b64 = trimmed.slice(5);
      jsonStr =
        typeof atob === 'function'
          ? decodeURIComponent(
              Array.from(atob(b64))
                .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
                .join('')
            )
          : Buffer.from(b64, 'base64').toString('utf8');
    }
    const parsed = JSON.parse(jsonStr);
    const candidate = parsed?.template || parsed;
    if (!candidate?.exportConfig || !candidate?.appearanceConfig || !candidate?.answerSheetConfig) {
      return { ok: false, error: 'Share code or JSON does not contain a valid Quiz Me! template.' };
    }
    const saved = createCustomQuizTemplate(
      String(candidate.name || 'Shared Template'),
      (candidate.category as QuizTemplateCategory) || 'custom',
      String(candidate.description || 'Imported template bundle'),
      {
        exportConfig: { ...DEFAULT_EXPORT_CONFIG, ...candidate.exportConfig },
        appearanceConfig: { ...DEFAULT_QUIZ_APPEARANCE, ...candidate.appearanceConfig },
        answerSheetConfig: { ...DEFAULT_ANSWER_SHEET_CONFIG, ...candidate.answerSheetConfig },
        fontFamily: candidate.fontFamily,
      }
    );
    return { ok: true, template: saved };
  } catch {
    return { ok: false, error: 'Could not decode template share code or JSON.' };
  }
}
