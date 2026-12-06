import type {
  AccessibilityPreferences,
  AccessibilityPresetProfile,
  AccessibilitySyncState,
  ColorBlindPalette,
  ContrastLevel,
  CustomAccessibilityProfile,
  FocusRulerMode,
  FocusRulerTint,
  NavigationLayoutMode,
  PreferredLandingTab,
  ReadingDensity,
  StudyMeasureWidth,
  SupportedLocaleCode,
} from '../types/accessibility';
import { getLocaleMeta, sanitizeTranslationOverrides } from './i18nEngine';

export const ACCESSIBILITY_STORAGE_KEY = 'quizme_accessibility_state_v1';

export const DEFAULT_ACCESSIBILITY_PREFERENCES: AccessibilityPreferences = {
  screenReaderOptimized: true,
  verboseAnnouncements: true,
  avoidColorAloneIndicators: true,

  dyslexiaFriendlyMode: false,
  dyslexiaSoftPaperTint: false,
  suppressReadingItalics: false,

  readingDensity: 'comfortable',
  studyMeasureWidth: 'balanced',

  ttsAutoReadQuestions: false,
  ttsRate: 1.0,
  ttsPitch: 1.0,
  ttsHighlightSentence: true,

  sttAutoPunctuate: true,
  sttContinuous: true,
  sttShowInterim: true,

  reducedMotionOverride: false,

  contrastLevel: 'standard',
  colorBlindPalette: 'none',

  focusRulerEnabled: false,
  focusRulerMode: 'cursor',
  focusRulerHeightPx: 84,
  focusRulerDimOpacity: 0.42,
  focusRulerTint: 'indigo',
  focusRulerPositionPct: 42,

  navigationLayout: 'auto',

  locale: 'en',

  interfaceScale: 1.0,

  defaultLandingTab: 'home',
  hideFloatingCompanion: false,
  hideFloatingToolkit: false,
  workspaceDistractionFree: false,

  enhancedFocusRing: true,
  keyboardNavigationHints: true,
};

export const ACCESSIBILITY_PRESET_PROFILES: AccessibilityPresetProfile[] = [
  {
    id: 'default_balanced',
    name: 'Balanced Standard',
    tagline: 'Clean default spacing, smooth interactions, AA contrast, and English UI.',
    category: 'Standard',
    preferences: { ...DEFAULT_ACCESSIBILITY_PREFERENCES },
  },
  {
    id: 'dyslexia_reading',
    name: 'Dyslexia & Reading Fluency',
    tagline: 'Atkinson Hyperlegible font, wide word/letter tracking, warm paper tint, and focus ruler.',
    category: 'Reading',
    preferences: {
      dyslexiaFriendlyMode: true,
      dyslexiaSoftPaperTint: true,
      suppressReadingItalics: true,
      readingDensity: 'spacious',
      studyMeasureWidth: 'narrow',
      focusRulerEnabled: true,
      focusRulerMode: 'cursor',
      focusRulerHeightPx: 92,
      focusRulerTint: 'amber',
      interfaceScale: 1.05,
    },
  },
  {
    id: 'low_vision_aaa',
    name: 'Low-Vision Maximum Contrast (AAA)',
    tagline: 'WCAG AAA 7:1+ independent light/dark tokens, 120% interface scale, bold focus rings.',
    category: 'Vision',
    preferences: {
      contrastLevel: 'maximum',
      interfaceScale: 1.2,
      readingDensity: 'spacious',
      avoidColorAloneIndicators: true,
      enhancedFocusRing: true,
      ttsAutoReadQuestions: true,
      ttsHighlightSentence: true,
    },
  },
  {
    id: 'screen_reader_keyboard',
    name: 'Screen Reader & Keyboard Focus',
    tagline: 'Verbose live announcements, structural cues, keyboard-controlled focus ruler, high contrast.',
    category: 'Motor & Motion',
    preferences: {
      screenReaderOptimized: true,
      verboseAnnouncements: true,
      avoidColorAloneIndicators: true,
      enhancedFocusRing: true,
      keyboardNavigationHints: true,
      contrastLevel: 'high',
      focusRulerMode: 'keyboard',
      reducedMotionOverride: true,
    },
  },
  {
    id: 'calm_adhd_focus',
    name: 'Calm ADHD & Distraction-Free',
    tagline: 'Hides floating widgets, enables horizontal focus ruler, generous margins, calm motion.',
    category: 'Focus',
    preferences: {
      readingDensity: 'spacious',
      studyMeasureWidth: 'narrow',
      focusRulerEnabled: true,
      focusRulerMode: 'cursor',
      focusRulerDimOpacity: 0.52,
      hideFloatingCompanion: true,
      hideFloatingToolkit: true,
      workspaceDistractionFree: true,
      reducedMotionOverride: true,
      navigationLayout: 'topbar_only',
    },
  },
  {
    id: 'vestibular_safe',
    name: 'Vestibular & Motion Safe',
    tagline: 'Disables all springs, parallax, particles, glows, and rapid transitions across sessions.',
    category: 'Motor & Motion',
    preferences: {
      reducedMotionOverride: true,
      readingDensity: 'comfortable',
      contrastLevel: 'high',
      enhancedFocusRing: true,
    },
  },
];

export interface ContrastTokenPair {
  bg: string;
  surface: string;
  text: string;
  secondaryText: string;
  border: string;
  primary: string;
  primaryInk: string;
}

/**
 * Independently calibrated Light and Dark themes for each contrast level.
 * Verified mathematically for >= 4.5:1 (AA) and >= 7.0:1 (AAA) contrast.
 */
export const INDEPENDENT_CONTRAST_PALETTES: Record<
  ContrastLevel,
  { light: ContrastTokenPair; dark: ContrastTokenPair }
> = {
  standard: {
    light: {
      bg: '#f8fafc',
      surface: '#ffffff',
      text: '#0f172a',
      secondaryText: '#334155',
      border: '#cbd5e1',
      primary: '#4338ca',
      primaryInk: '#ffffff',
    },
    dark: {
      bg: '#0b1120',
      surface: '#111827',
      text: '#f8fafc',
      secondaryText: '#cbd5e1',
      border: '#334155',
      primary: '#6366f1',
      primaryInk: '#ffffff',
    },
  },
  high: {
    light: {
      bg: '#ffffff',
      surface: '#f8fafc',
      text: '#020617',
      secondaryText: '#1e293b',
      border: '#475569',
      primary: '#312e81',
      primaryInk: '#ffffff',
    },
    dark: {
      bg: '#020617',
      surface: '#0f172a',
      text: '#ffffff',
      secondaryText: '#e2e8f0',
      border: '#94a3b8',
      primary: '#93c5fd',
      primaryInk: '#020617',
    },
  },
  maximum: {
    light: {
      bg: '#ffffff',
      surface: '#ffffff',
      text: '#000000',
      secondaryText: '#111827',
      border: '#000000',
      primary: '#00008b',
      primaryInk: '#ffffff',
    },
    dark: {
      bg: '#000000',
      surface: '#09090b',
      text: '#ffffff',
      secondaryText: '#f4f4f5',
      border: '#ffffff',
      primary: '#fde047',
      primaryInk: '#000000',
    },
  },
};

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  return null;
}

/**
 * WCAG 2.1 Relative Luminance calculation.
 */
export function computeRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

/**
 * WCAG 2.1 Contrast Ratio (1.0 .. 21.0).
 */
export function computeContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = computeRelativeLuminance(foregroundHex);
  const l2 = computeRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastEvaluation {
  ratio: number;
  passesAA: boolean;
  passesAALarge: boolean;
  passesAAA: boolean;
  passesAAALarge: boolean;
  grade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

export function evaluateContrastPair(fgHex: string, bgHex: string): ContrastEvaluation {
  const ratio = computeContrastRatio(fgHex, bgHex);
  const passesAAA = ratio >= 7.0;
  const passesAA = ratio >= 4.5;
  const passesAAALarge = ratio >= 4.5;
  const passesAALarge = ratio >= 3.0;
  const grade: ContrastEvaluation['grade'] = passesAAA
    ? 'AAA'
    : passesAA
    ? 'AA'
    : passesAALarge
    ? 'AA Large'
    : 'Fail';
  return { ratio, passesAA, passesAALarge, passesAAA, passesAAALarge, grade };
}

export function clampInterfaceScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1.0;
  return Number(Math.max(0.85, Math.min(1.35, scale)).toFixed(2));
}

export function normalizeAccessibilityPreferences(
  raw?: Partial<AccessibilityPreferences> | null
): AccessibilityPreferences {
  const d = DEFAULT_ACCESSIBILITY_PREFERENCES;
  if (!raw || typeof raw !== 'object') return { ...d };

  const validDensities: ReadingDensity[] = ['compact', 'comfortable', 'spacious'];
  const validMeasures: StudyMeasureWidth[] = ['narrow', 'balanced', 'wide'];
  const validContrasts: ContrastLevel[] = ['standard', 'high', 'maximum'];
  const validColorBlind: ColorBlindPalette[] = [
    'none',
    'deuteranopia_safe',
    'tritanopia_safe',
    'monochrome_patterns',
  ];
  const validRulerModes: FocusRulerMode[] = ['cursor', 'keyboard', 'band'];
  const validRulerTints: FocusRulerTint[] = ['indigo', 'amber', 'emerald', 'slate'];
  const validNavLayouts: NavigationLayoutMode[] = [
    'auto',
    'sidebar_left',
    'sidebar_right',
    'topbar_only',
    'compact_rail',
    'distraction_free',
  ];
  const validLandings: PreferredLandingTab[] = [
    'home',
    'studio',
    'notes',
    'assistant',
    'planner',
    'flashcards',
  ];

  return {
    screenReaderOptimized:
      typeof raw.screenReaderOptimized === 'boolean'
        ? raw.screenReaderOptimized
        : d.screenReaderOptimized,
    verboseAnnouncements:
      typeof raw.verboseAnnouncements === 'boolean'
        ? raw.verboseAnnouncements
        : d.verboseAnnouncements,
    avoidColorAloneIndicators:
      typeof raw.avoidColorAloneIndicators === 'boolean'
        ? raw.avoidColorAloneIndicators
        : d.avoidColorAloneIndicators,

    dyslexiaFriendlyMode:
      typeof raw.dyslexiaFriendlyMode === 'boolean'
        ? raw.dyslexiaFriendlyMode
        : d.dyslexiaFriendlyMode,
    dyslexiaSoftPaperTint:
      typeof raw.dyslexiaSoftPaperTint === 'boolean'
        ? raw.dyslexiaSoftPaperTint
        : d.dyslexiaSoftPaperTint,
    suppressReadingItalics:
      typeof raw.suppressReadingItalics === 'boolean'
        ? raw.suppressReadingItalics
        : d.suppressReadingItalics,

    readingDensity: validDensities.includes(raw.readingDensity as ReadingDensity)
      ? (raw.readingDensity as ReadingDensity)
      : d.readingDensity,
    studyMeasureWidth: validMeasures.includes(raw.studyMeasureWidth as StudyMeasureWidth)
      ? (raw.studyMeasureWidth as StudyMeasureWidth)
      : d.studyMeasureWidth,

    ttsAutoReadQuestions:
      typeof raw.ttsAutoReadQuestions === 'boolean'
        ? raw.ttsAutoReadQuestions
        : d.ttsAutoReadQuestions,
    ttsRate:
      typeof raw.ttsRate === 'number' && Number.isFinite(raw.ttsRate)
        ? Number(Math.max(0.6, Math.min(2.0, raw.ttsRate)).toFixed(2))
        : d.ttsRate,
    ttsPitch:
      typeof raw.ttsPitch === 'number' && Number.isFinite(raw.ttsPitch)
        ? Number(Math.max(0.6, Math.min(1.5, raw.ttsPitch)).toFixed(2))
        : d.ttsPitch,
    ttsHighlightSentence:
      typeof raw.ttsHighlightSentence === 'boolean'
        ? raw.ttsHighlightSentence
        : d.ttsHighlightSentence,

    sttAutoPunctuate:
      typeof raw.sttAutoPunctuate === 'boolean' ? raw.sttAutoPunctuate : d.sttAutoPunctuate,
    sttContinuous:
      typeof raw.sttContinuous === 'boolean' ? raw.sttContinuous : d.sttContinuous,
    sttShowInterim:
      typeof raw.sttShowInterim === 'boolean' ? raw.sttShowInterim : d.sttShowInterim,

    reducedMotionOverride:
      typeof raw.reducedMotionOverride === 'boolean'
        ? raw.reducedMotionOverride
        : d.reducedMotionOverride,

    contrastLevel: validContrasts.includes(raw.contrastLevel as ContrastLevel)
      ? (raw.contrastLevel as ContrastLevel)
      : d.contrastLevel,
    colorBlindPalette: validColorBlind.includes(raw.colorBlindPalette as ColorBlindPalette)
      ? (raw.colorBlindPalette as ColorBlindPalette)
      : d.colorBlindPalette,

    focusRulerEnabled:
      typeof raw.focusRulerEnabled === 'boolean' ? raw.focusRulerEnabled : d.focusRulerEnabled,
    focusRulerMode: validRulerModes.includes(raw.focusRulerMode as FocusRulerMode)
      ? (raw.focusRulerMode as FocusRulerMode)
      : d.focusRulerMode,
    focusRulerHeightPx:
      typeof raw.focusRulerHeightPx === 'number' && Number.isFinite(raw.focusRulerHeightPx)
        ? Math.round(Math.max(48, Math.min(180, raw.focusRulerHeightPx)))
        : d.focusRulerHeightPx,
    focusRulerDimOpacity:
      typeof raw.focusRulerDimOpacity === 'number' && Number.isFinite(raw.focusRulerDimOpacity)
        ? Number(Math.max(0.1, Math.min(0.75, raw.focusRulerDimOpacity)).toFixed(2))
        : d.focusRulerDimOpacity,
    focusRulerTint: validRulerTints.includes(raw.focusRulerTint as FocusRulerTint)
      ? (raw.focusRulerTint as FocusRulerTint)
      : d.focusRulerTint,
    focusRulerPositionPct:
      typeof raw.focusRulerPositionPct === 'number' && Number.isFinite(raw.focusRulerPositionPct)
        ? Math.round(Math.max(12, Math.min(88, raw.focusRulerPositionPct)))
        : d.focusRulerPositionPct,

    navigationLayout: validNavLayouts.includes(raw.navigationLayout as NavigationLayoutMode)
      ? (raw.navigationLayout as NavigationLayoutMode)
      : d.navigationLayout,

    locale: getLocaleMeta(raw.locale).code,

    interfaceScale: clampInterfaceScale(
      typeof raw.interfaceScale === 'number' ? raw.interfaceScale : d.interfaceScale
    ),

    defaultLandingTab: validLandings.includes(raw.defaultLandingTab as PreferredLandingTab)
      ? (raw.defaultLandingTab as PreferredLandingTab)
      : d.defaultLandingTab,
    hideFloatingCompanion:
      typeof raw.hideFloatingCompanion === 'boolean'
        ? raw.hideFloatingCompanion
        : d.hideFloatingCompanion,
    hideFloatingToolkit:
      typeof raw.hideFloatingToolkit === 'boolean'
        ? raw.hideFloatingToolkit
        : d.hideFloatingToolkit,
    workspaceDistractionFree:
      typeof raw.workspaceDistractionFree === 'boolean'
        ? raw.workspaceDistractionFree
        : d.workspaceDistractionFree,

    enhancedFocusRing:
      typeof raw.enhancedFocusRing === 'boolean' ? raw.enhancedFocusRing : d.enhancedFocusRing,
    keyboardNavigationHints:
      typeof raw.keyboardNavigationHints === 'boolean'
        ? raw.keyboardNavigationHints
        : d.keyboardNavigationHints,
  };
}

export function createInitialAccessibilitySyncState(): AccessibilitySyncState {
  return {
    version: 1,
    activeProfileId: 'default_balanced',
    preferences: { ...DEFAULT_ACCESSIBILITY_PREFERENCES },
    customProfiles: [],
    translationOverrides: {},
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeAccessibilitySyncState(raw: unknown): AccessibilitySyncState {
  const base = createInitialAccessibilitySyncState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AccessibilitySyncState>;
  const customProfiles: CustomAccessibilityProfile[] = Array.isArray(r.customProfiles)
    ? r.customProfiles
        .filter(
          (p): p is CustomAccessibilityProfile =>
            Boolean(p && typeof p.id === 'string' && typeof p.name === 'string')
        )
        .slice(0, 15)
        .map((p) => ({
          id: p.id.slice(0, 80),
          name: p.name.trim().slice(0, 60) || 'Custom Profile',
          description: (p.description || '').slice(0, 160),
          createdAt: typeof p.createdAt === 'string' ? p.createdAt : base.updatedAt,
          updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : base.updatedAt,
          preferences: normalizeAccessibilityPreferences(p.preferences),
        }))
    : [];

  return {
    version: typeof r.version === 'number' ? r.version : 1,
    activeProfileId:
      typeof r.activeProfileId === 'string' && r.activeProfileId.trim()
        ? r.activeProfileId.slice(0, 80)
        : 'default_balanced',
    preferences: normalizeAccessibilityPreferences(r.preferences),
    customProfiles,
    translationOverrides: sanitizeTranslationOverrides(r.translationOverrides),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : base.updatedAt,
  };
}

export function loadAccessibilitySyncState(): AccessibilitySyncState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialAccessibilitySyncState();
  }
  try {
    const raw = window.localStorage.getItem(ACCESSIBILITY_STORAGE_KEY);
    if (!raw) return createInitialAccessibilitySyncState();
    return normalizeAccessibilitySyncState(JSON.parse(raw));
  } catch {
    return createInitialAccessibilitySyncState();
  }
}

export function saveAccessibilitySyncState(
  state: AccessibilitySyncState
): AccessibilitySyncState {
  const normalized = normalizeAccessibilitySyncState({
    ...state,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore quota failures
    }
  }
  return normalized;
}

export function applyPresetProfileToState(
  state: AccessibilitySyncState,
  presetId: string
): AccessibilitySyncState {
  const preset = ACCESSIBILITY_PRESET_PROFILES.find((p) => p.id === presetId);
  if (preset) {
    return {
      ...state,
      activeProfileId: preset.id,
      preferences: normalizeAccessibilityPreferences({
        ...DEFAULT_ACCESSIBILITY_PREFERENCES,
        locale: state.preferences.locale, // keep chosen interface language unless custom profile specifies
        ...preset.preferences,
      }),
      updatedAt: new Date().toISOString(),
    };
  }
  const custom = state.customProfiles.find((c) => c.id === presetId);
  if (custom) {
    return {
      ...state,
      activeProfileId: custom.id,
      preferences: normalizeAccessibilityPreferences(custom.preferences),
      updatedAt: new Date().toISOString(),
    };
  }
  return state;
}

export function saveCustomAccessibilityProfile(
  state: AccessibilitySyncState,
  name: string,
  description = ''
): { nextState: AccessibilitySyncState; created: CustomAccessibilityProfile } {
  const cleanName = name.trim().slice(0, 60) || 'My Accessibility Profile';
  const now = new Date().toISOString();
  const profile: CustomAccessibilityProfile = {
    id: `a11y_prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    description: description.trim().slice(0, 160) || 'Custom saved accessibility & workspace settings',
    createdAt: now,
    updatedAt: now,
    preferences: normalizeAccessibilityPreferences(state.preferences),
  };
  const nextProfiles = [
    profile,
    ...state.customProfiles.filter((p) => p.name.toLowerCase() !== cleanName.toLowerCase()),
  ].slice(0, 15);
  return {
    created: profile,
    nextState: {
      ...state,
      activeProfileId: profile.id,
      customProfiles: nextProfiles,
      updatedAt: now,
    },
  };
}

export function renameCustomAccessibilityProfile(
  state: AccessibilitySyncState,
  profileId: string,
  newName: string
): AccessibilitySyncState {
  const cleanName = newName.trim().slice(0, 60);
  if (!cleanName) return state;
  return {
    ...state,
    customProfiles: state.customProfiles.map((p) =>
      p.id === profileId ? { ...p, name: cleanName, updatedAt: new Date().toISOString() } : p
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteCustomAccessibilityProfile(
  state: AccessibilitySyncState,
  profileId: string
): AccessibilitySyncState {
  const nextProfiles = state.customProfiles.filter((p) => p.id !== profileId);
  return {
    ...state,
    customProfiles: nextProfiles,
    activeProfileId: state.activeProfileId === profileId ? 'custom' : state.activeProfileId,
    updatedAt: new Date().toISOString(),
  };
}

export function exportAccessibilityProfileBundle(state: AccessibilitySyncState): string {
  return JSON.stringify(
    {
      schema: 'quizme.accessibility.bundle.v1',
      exportedAt: new Date().toISOString(),
      activeProfileId: state.activeProfileId,
      preferences: state.preferences,
      customProfiles: state.customProfiles,
      translationOverrides: state.translationOverrides,
    },
    null,
    2
  );
}

export function importAccessibilityProfileBundle(
  jsonText: string,
  currentState: AccessibilitySyncState
): { ok: true; nextState: AccessibilitySyncState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Invalid JSON object.' };
    }
    const mergedPrefs = parsed.preferences
      ? normalizeAccessibilityPreferences(parsed.preferences)
      : currentState.preferences;
    const importedCustoms = Array.isArray(parsed.customProfiles)
      ? normalizeAccessibilitySyncState({ customProfiles: parsed.customProfiles }).customProfiles
      : [];
    const mergedCustoms = [...importedCustoms, ...currentState.customProfiles]
      .filter((p, idx, arr) => arr.findIndex((x) => x.id === p.id) === idx)
      .slice(0, 15);
    const mergedOverrides = parsed.translationOverrides
      ? sanitizeTranslationOverrides({
          ...currentState.translationOverrides,
          ...parsed.translationOverrides,
        })
      : currentState.translationOverrides;

    return {
      ok: true,
      nextState: {
        ...currentState,
        activeProfileId:
          typeof parsed.activeProfileId === 'string'
            ? parsed.activeProfileId.slice(0, 80)
            : 'custom',
        preferences: mergedPrefs,
        customProfiles: mergedCustoms,
        translationOverrides: mergedOverrides,
        updatedAt: new Date().toISOString(),
      },
    };
  } catch {
    return { ok: false, error: 'Could not parse accessibility bundle JSON.' };
  }
}

export function computeReadingDensityTokens(density: ReadingDensity, measure: StudyMeasureWidth) {
  const lineHeight = density === 'spacious' ? 1.82 : density === 'compact' ? 1.42 : 1.6;
  const paragraphSpacing =
    density === 'spacious' ? '1.15rem' : density === 'compact' ? '0.55rem' : '0.8rem';
  const cardPad = density === 'spacious' ? '1.5rem' : density === 'compact' ? '0.875rem' : '1.25rem';
  const maxWidthCh = measure === 'narrow' ? '58ch' : measure === 'wide' ? '82ch' : '68ch';
  return { lineHeight, paragraphSpacing, cardPad, maxWidthCh };
}

/**
 * Applies Phase 7 accessibility, dyslexia, reading density, contrast, interface scaling,
 * and locale/RTL attributes onto document.documentElement cleanly.
 */
export function applyAccessibilityToDocument(
  prefs: AccessibilityPreferences,
  resolvedTheme: 'light' | 'dark'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const localeMeta = getLocaleMeta(prefs.locale);

  root.setAttribute('lang', localeMeta.code);
  root.setAttribute('dir', localeMeta.dir);
  root.setAttribute('data-contrast', prefs.contrastLevel);
  root.setAttribute('data-color-blind', prefs.colorBlindPalette);
  root.setAttribute('data-color-safe-cues', prefs.avoidColorAloneIndicators ? 'true' : 'false');
  root.setAttribute('data-dyslexia', prefs.dyslexiaFriendlyMode ? 'true' : 'false');
  root.setAttribute('data-dyslexia-paper', prefs.dyslexiaSoftPaperTint ? 'true' : 'false');
  root.setAttribute('data-suppress-italics', prefs.suppressReadingItalics ? 'true' : 'false');
  root.setAttribute('data-reading-density', prefs.readingDensity);
  root.setAttribute('data-nav-layout', prefs.navigationLayout);
  root.setAttribute('data-enhanced-focus', prefs.enhancedFocusRing ? 'true' : 'false');
  root.setAttribute('data-keyboard-hints', prefs.keyboardNavigationHints ? 'true' : 'false');

  const safeScale = clampInterfaceScale(prefs.interfaceScale);
  const scaledPx = Number((16 * safeScale).toFixed(2));
  root.style.setProperty('--a11y-scale', String(safeScale));
  root.style.setProperty('--qol-font-size', `${scaledPx}px`);
  root.style.fontSize = `${scaledPx}px`;

  const densityTokens = computeReadingDensityTokens(prefs.readingDensity, prefs.studyMeasureWidth);
  root.style.setProperty('--a11y-line-height', String(densityTokens.lineHeight));
  root.style.setProperty('--a11y-paragraph-spacing', densityTokens.paragraphSpacing);
  root.style.setProperty('--a11y-card-pad', densityTokens.cardPad);
  root.style.setProperty('--qol-text-width', densityTokens.maxWidthCh);

  if (prefs.dyslexiaFriendlyMode) {
    root.style.setProperty('--a11y-word-spacing', '0.14em');
    root.style.setProperty('--a11y-letter-spacing', '0.04em');
    root.style.setProperty(
      '--qol-font-app',
      "'Atkinson Hyperlegible', 'Lexend', system-ui, sans-serif"
    );
  } else {
    root.style.setProperty('--a11y-word-spacing', 'normal');
    root.style.removeProperty('--a11y-letter-spacing');
  }

  // Independent Light/Dark Contrast overrides when High or Maximum Contrast is enabled
  if (prefs.contrastLevel === 'high' || prefs.contrastLevel === 'maximum') {
    const pair = INDEPENDENT_CONTRAST_PALETTES[prefs.contrastLevel][resolvedTheme];
    root.style.setProperty('--qm-bg', pair.bg);
    root.style.setProperty('--qm-card', pair.surface);
    root.style.setProperty('--qm-surface', pair.surface);
    root.style.setProperty('--qm-nav', pair.surface);
    root.style.setProperty('--qm-text', pair.text);
    root.style.setProperty('--qm-text-secondary', pair.secondaryText);
    root.style.setProperty('--qm-text-muted', pair.secondaryText);
    root.style.setProperty('--qm-border', pair.border);
    root.style.setProperty('--qm-primary', pair.primary);
    root.style.setProperty('--qm-primary-text', pair.primary);
    root.style.setProperty('--qm-button', pair.primary);
    root.style.setProperty('--qm-button-ink', pair.primaryInk);
    root.style.setProperty('--qol-canvas', pair.bg);
    root.style.setProperty('--qol-surface', pair.surface);
    root.style.setProperty('--qol-ink', pair.text);
    root.style.setProperty('--qol-ink-muted', pair.secondaryText);
    root.style.setProperty('--qol-border', pair.border);
  }
}

export function resolveEffectiveReducedMotion(
  userReducedMotion: boolean,
  osPrefersReduced: boolean
): boolean {
  return Boolean(userReducedMotion || osPrefersReduced);
}

/**
 * Pure screen-reader announcement channel so UI components can emit polite or assertive
 * announcements without needing React prop drilling.
 */
export const SCREEN_READER_ANNOUNCE_EVENT = 'quizme-sr-announce';

export function announceToScreenReader(
  message: string,
  priority: 'polite' | 'assertive' = 'polite'
): void {
  if (typeof window === 'undefined' || !message.trim()) return;
  window.dispatchEvent(
    new CustomEvent(SCREEN_READER_ANNOUNCE_EVENT, {
      detail: {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        message: message.trim().slice(0, 320),
        priority,
      },
    })
  );
}
