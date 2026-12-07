import type React from 'react';
import type {
  QuizAppearanceConfig,
  QuizAppearancePreset,
} from '../types/customizationExport';

export const QUIZ_APPEARANCE_STORAGE_KEY = 'quizme_quiz_appearance_v1';
export const QUIZ_APPEARANCE_PRESETS_KEY = 'quizme_quiz_appearance_presets_v1';

export interface ExtendedQuizAppearanceConfig extends QuizAppearanceConfig {
  useCustomColors?: boolean;
}

export const DEFAULT_QUIZ_APPEARANCE: ExtendedQuizAppearanceConfig = {
  id: 'clean_scholar',
  name: 'Clean Scholar',
  useCustomColors: false,
  questionColorHex: '#0f172a',
  answerColorHex: '#1e293b',
  surfaceBgHex: '#ffffff',
  accentHex: '#4f46e5',
  cardStyle: 'elevated',
  choiceLayout: 'grid',
  cornerStyle: 'rounded',
  borderStyle: 'hairline',
  shadowStyle: 'soft',
  backgroundPattern: 'none',
  backgroundImageDataUrl: '',
  dividerStyle: 'line',
  spacingDensity: 'comfortable',
  numberingStyle: 'numeric_dot',
  objectiveLayout: 'two_column',
  theoryLayout: 'boxed',
};

export const BUILT_IN_APPEARANCE_PRESETS: QuizAppearancePreset[] = [
  {
    id: 'clean_scholar',
    name: 'Clean Scholar',
    description: 'Balanced workspace surface with two-column choices and soft elevation.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: { ...DEFAULT_QUIZ_APPEARANCE },
  },
  {
    id: 'paper_exam_sheet',
    name: 'Paper Examination',
    description: 'Warm archival paper tone, sharp corners, stacked choices, and lined theory space.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      ...DEFAULT_QUIZ_APPEARANCE,
      id: 'paper_exam_sheet',
      name: 'Paper Examination',
      useCustomColors: true,
      questionColorHex: '#1c1917',
      answerColorHex: '#292524',
      surfaceBgHex: '#faf8f3',
      accentHex: '#1d4ed8',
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
  },
  {
    id: 'focus_midnight',
    name: 'Midnight Focus',
    description: 'Low-glare deep slate canvas engineered for evening study marathons.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      ...DEFAULT_QUIZ_APPEARANCE,
      id: 'focus_midnight',
      name: 'Midnight Focus',
      useCustomColors: true,
      questionColorHex: '#f8fafc',
      answerColorHex: '#cbd5e1',
      surfaceBgHex: '#0f172a',
      accentHex: '#38bdf8',
      cardStyle: 'elevated',
      choiceLayout: 'cards',
      cornerStyle: 'rounded',
      borderStyle: 'hairline',
      shadowStyle: 'deep',
      backgroundPattern: 'dots',
      dividerStyle: 'dashed',
      spacingDensity: 'comfortable',
      numberingStyle: 'numeric_dot',
      objectiveLayout: 'cards',
      theoryLayout: 'boxed',
    },
  },
  {
    id: 'compact_drill',
    name: 'Compact Rapid Drill',
    description: 'High-density layout for fast vocabulary and MCQ repetition sets.',
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    config: {
      ...DEFAULT_QUIZ_APPEARANCE,
      id: 'compact_drill',
      name: 'Compact Rapid Drill',
      useCustomColors: false,
      cardStyle: 'flat',
      choiceLayout: 'compact',
      cornerStyle: 'rounded',
      borderStyle: 'hairline',
      shadowStyle: 'none',
      backgroundPattern: 'grid',
      dividerStyle: 'none',
      spacingDensity: 'compact',
      numberingStyle: 'paren',
      objectiveLayout: 'two_column',
      theoryLayout: 'compact',
    },
  },
];

export function loadQuizAppearance(): ExtendedQuizAppearanceConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_QUIZ_APPEARANCE };
    }
    const raw = window.localStorage.getItem(QUIZ_APPEARANCE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_QUIZ_APPEARANCE };
    return { ...DEFAULT_QUIZ_APPEARANCE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_QUIZ_APPEARANCE };
  }
}

export function saveQuizAppearance(config: ExtendedQuizAppearanceConfig): void {
  try {
    const next = { ...config, updatedAt: new Date().toISOString() };
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(QUIZ_APPEARANCE_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('quizme:appearance-changed', { detail: next }));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadUserAppearancePresets(): QuizAppearancePreset[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(QUIZ_APPEARANCE_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserAppearancePresets(presets: QuizAppearancePreset[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(QUIZ_APPEARANCE_PRESETS_KEY, JSON.stringify(presets));
    }
  } catch {
    // ignore
  }
}

export function createAppearancePreset(
  name: string,
  description: string,
  config: QuizAppearanceConfig
): QuizAppearancePreset {
  const now = new Date().toISOString();
  const preset: QuizAppearancePreset = {
    id: `ap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 48) || 'Custom Appearance',
    description: description.trim().slice(0, 120) || 'Saved custom quiz appearance',
    isBuiltIn: false,
    config: { ...config, name: name.trim() || 'Custom Appearance' },
    createdAt: now,
    updatedAt: now,
  };
  const next = [preset, ...loadUserAppearancePresets()];
  saveUserAppearancePresets(next);
  return preset;
}

export function renameAppearancePreset(presetId: string, newName: string): QuizAppearancePreset[] {
  const trimmed = newName.trim().slice(0, 48);
  const next = loadUserAppearancePresets().map((p) =>
    p.id === presetId && trimmed
      ? { ...p, name: trimmed, updatedAt: new Date().toISOString() }
      : p
  );
  saveUserAppearancePresets(next);
  return next;
}

export function duplicateAppearancePreset(preset: QuizAppearancePreset): QuizAppearancePreset {
  return createAppearancePreset(`${preset.name} (Copy)`, preset.description, preset.config);
}

export function deleteAppearancePreset(presetId: string): QuizAppearancePreset[] {
  const next = loadUserAppearancePresets().filter((p) => p.id !== presetId);
  saveUserAppearancePresets(next);
  return next;
}

export function exportAppearancePresetJson(preset: QuizAppearancePreset): string {
  return JSON.stringify({ app: 'Quiz Me!', kind: 'quiz_appearance_preset', preset }, null, 2);
}

export function importAppearancePresetJson(rawJson: string): {
  ok: boolean;
  preset?: QuizAppearancePreset;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson);
    const candidate = parsed?.preset || parsed;
    if (!candidate || typeof candidate !== 'object' || !candidate.config) {
      return { ok: false, error: 'Invalid appearance preset JSON structure.' };
    }
    const created = createAppearancePreset(
      String(candidate.name || 'Imported Preset'),
      String(candidate.description || 'Imported appearance preset'),
      { ...DEFAULT_QUIZ_APPEARANCE, ...candidate.config }
    );
    return { ok: true, preset: created };
  } catch {
    return { ok: false, error: 'Malformed JSON file.' };
  }
}

// ============================================================================
// WCAG CONTRAST CHECKER + STYLE RESOLVERS
// ============================================================================
function hexToLuminance(hex: string): number {
  const cleaned = (hex || '#ffffff').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return 1;
  const num = parseInt(cleaned, 16);
  const channels = [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((c) => {
    const srgb = c / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = hexToLuminance(fgHex);
  const l2 = hexToLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function checkAppearanceContrast(config: QuizAppearanceConfig): {
  questionRatio: number;
  answerRatio: number;
  aaPass: boolean;
  warning?: string;
} {
  const qRatio = computeContrastRatio(config.questionColorHex, config.surfaceBgHex);
  const aRatio = computeContrastRatio(config.answerColorHex, config.surfaceBgHex);
  const minRatio = Math.min(qRatio, aRatio);
  return {
    questionRatio: qRatio,
    answerRatio: aRatio,
    aaPass: minRatio >= 4.5,
    warning:
      minRatio < 4.5
        ? `Contrast ratio (${minRatio}:1) is below WCAG AA 4.5:1. Consider increasing text/surface contrast.`
        : undefined,
  };
}

export function getBackgroundPatternCss(pattern: QuizAppearanceConfig['backgroundPattern']): string {
  switch (pattern) {
    case 'dots':
      return 'radial-gradient(rgba(100,116,139,0.16) 1px, transparent 1px)';
    case 'grid':
      return 'linear-gradient(to right, rgba(100,116,139,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.08) 1px, transparent 1px)';
    case 'paper':
      return 'repeating-linear-gradient(0deg, rgba(148,163,184,0.06) 0px, rgba(148,163,184,0.06) 1px, transparent 1px, transparent 28px)';
    case 'diagonal':
      return 'repeating-linear-gradient(45deg, rgba(148,163,184,0.06) 0px, rgba(148,163,184,0.06) 2px, transparent 2px, transparent 14px)';
    case 'none':
    default:
      return 'none';
  }
}

export function resolveAppearanceClasses(config: ExtendedQuizAppearanceConfig): {
  cardClass: string;
  cornerClass: string;
  choiceGridClass: string;
  spacingClass: string;
  dividerClass: string;
  cardInlineStyle: React.CSSProperties;
} {
  const cornerClass =
    config.cornerStyle === 'sharp'
      ? 'rounded-md'
      : config.cornerStyle === 'pill'
      ? 'rounded-[2rem]'
      : 'rounded-2xl';

  const borderClass =
    config.borderStyle === 'none'
      ? 'border-0'
      : config.borderStyle === 'solid'
      ? 'border-2 border-slate-300 dark:border-slate-700'
      : config.borderStyle === 'dashed'
      ? 'border-2 border-dashed border-slate-300 dark:border-slate-700'
      : 'border border-slate-200 dark:border-slate-800';

  const shadowClass =
    config.shadowStyle === 'none'
      ? 'shadow-none'
      : config.shadowStyle === 'crisp'
      ? 'shadow-[4px_4px_0px_rgba(15,23,42,0.12)] dark:shadow-[4px_4px_0px_rgba(0,0,0,0.4)]'
      : config.shadowStyle === 'deep'
      ? 'shadow-xl'
      : 'shadow-sm';

  const spacingClass =
    config.spacingDensity === 'compact'
      ? 'p-4 sm:p-5 space-y-3'
      : config.spacingDensity === 'relaxed'
      ? 'p-6 sm:p-8 space-y-7'
      : 'p-5 sm:p-7 space-y-5';

  const choiceGridClass =
    config.choiceLayout === 'list' || config.objectiveLayout === 'stacked'
      ? 'grid grid-cols-1 gap-2.5'
      : config.choiceLayout === 'compact'
      ? 'grid grid-cols-1 sm:grid-cols-2 gap-2'
      : 'grid grid-cols-1 sm:grid-cols-2 gap-3.5';

  const dividerClass =
    config.dividerStyle === 'none'
      ? 'border-b-0'
      : config.dividerStyle === 'dashed'
      ? 'border-b border-dashed border-slate-200 dark:border-slate-800'
      : config.dividerStyle === 'accent'
      ? 'border-b-2 border-indigo-500/50'
      : 'border-b border-slate-100 dark:border-slate-800';

  const cardSurfaceClass =
    config.cardStyle === 'glass'
      ? 'backdrop-blur-md bg-white/85 dark:bg-slate-900/85'
      : config.cardStyle === 'flat'
      ? 'bg-slate-50/80 dark:bg-slate-900'
      : 'bg-white dark:bg-slate-900';

  const cardInlineStyle: React.CSSProperties = {};
  if (config.useCustomColors) {
    cardInlineStyle.backgroundColor = config.surfaceBgHex;
  }
  const pat = getBackgroundPatternCss(config.backgroundPattern);
  if (config.backgroundImageDataUrl) {
    cardInlineStyle.backgroundImage = `url(${config.backgroundImageDataUrl})`;
    cardInlineStyle.backgroundSize = 'cover';
    cardInlineStyle.backgroundPosition = 'center';
  } else if (pat !== 'none') {
    cardInlineStyle.backgroundImage = pat;
    cardInlineStyle.backgroundSize = config.backgroundPattern === 'dots' ? '18px 18px' : '24px 24px';
  }

  return {
    cardClass: `${cardSurfaceClass} ${cornerClass} ${borderClass} ${shadowClass} ${spacingClass}`,
    cornerClass,
    choiceGridClass,
    spacingClass,
    dividerClass,
    cardInlineStyle,
  };
}
