export type ReadingDensity = 'compact' | 'comfortable' | 'spacious';

export type ContrastLevel = 'standard' | 'high' | 'maximum';

export type ColorBlindPalette =
  | 'none'
  | 'deuteranopia_safe'
  | 'tritanopia_safe'
  | 'monochrome_patterns';

export type NavigationLayoutMode =
  | 'auto'
  | 'sidebar_left'
  | 'sidebar_right'
  | 'topbar_only'
  | 'compact_rail'
  | 'distraction_free';

export type FocusRulerMode = 'cursor' | 'keyboard' | 'band';

export type FocusRulerTint = 'indigo' | 'amber' | 'emerald' | 'slate';

export type SupportedLocaleCode = 'en' | 'es' | 'fr' | 'de' | 'hi' | 'ar';

export type PreferredLandingTab =
  | 'home'
  | 'studio'
  | 'notes'
  | 'assistant'
  | 'planner'
  | 'flashcards';

export type StudyMeasureWidth = 'narrow' | 'balanced' | 'wide';

export interface AccessibilityPreferences {
  // 1. Screen reader & non-color semantics
  screenReaderOptimized: boolean;
  verboseAnnouncements: boolean;
  avoidColorAloneIndicators: boolean;

  // 2. Dyslexia-friendly reading
  dyslexiaFriendlyMode: boolean;
  dyslexiaSoftPaperTint: boolean;
  suppressReadingItalics: boolean;

  // 3. Adjustable reading density & measure
  readingDensity: ReadingDensity;
  studyMeasureWidth: StudyMeasureWidth;

  // 4. Text-to-Speech improvements
  ttsAutoReadQuestions: boolean;
  ttsRate: number; // 0.6 .. 2.0
  ttsPitch: number; // 0.6 .. 1.5
  ttsHighlightSentence: boolean;

  // 5. Speech-to-Text notes improvements
  sttAutoPunctuate: boolean;
  sttContinuous: boolean;
  sttShowInterim: boolean;

  // 6. Reduced motion mode
  reducedMotionOverride: boolean;

  // 7. Color contrast & color-blind safe tokens
  contrastLevel: ContrastLevel;
  colorBlindPalette: ColorBlindPalette;

  // 8. Global Reading Focus Ruler
  focusRulerEnabled: boolean;
  focusRulerMode: FocusRulerMode;
  focusRulerHeightPx: number; // 48 .. 180
  focusRulerDimOpacity: number; // 0.1 .. 0.75
  focusRulerTint: FocusRulerTint;
  focusRulerPositionPct: number; // 15 .. 85

  // 9. Flexible navigation layout
  navigationLayout: NavigationLayoutMode;

  // 10 & 15. Localization & Multi-language UI
  locale: SupportedLocaleCode;

  // 11. Adjustable interface scaling
  interfaceScale: number; // 0.85 .. 1.35

  // 12. Customizable learning workspace
  defaultLandingTab: PreferredLandingTab;
  hideFloatingCompanion: boolean;
  hideFloatingToolkit: boolean;
  workspaceDistractionFree: boolean;

  // 13. Keyboard navigation enhancements
  enhancedFocusRing: boolean;
  keyboardNavigationHints: boolean;
}

export interface CustomAccessibilityProfile {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  preferences: AccessibilityPreferences;
}

export interface AccessibilityPresetProfile {
  id: string;
  name: string;
  tagline: string;
  category: 'Standard' | 'Reading' | 'Vision' | 'Focus' | 'Motor & Motion';
  preferences: Partial<AccessibilityPreferences>;
}

export interface AccessibilitySyncState {
  version: number;
  activeProfileId: string;
  preferences: AccessibilityPreferences;
  customProfiles: CustomAccessibilityProfile[];
  translationOverrides: Partial<Record<SupportedLocaleCode, Record<string, string>>>;
  updatedAt: string;
}
