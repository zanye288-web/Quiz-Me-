// ============================================================================
// PHASE 7 — PERSONALIZATION & ACCESSIBILITY TEST SUITE
// Covers WCAG 2.1 contrast math (independent light/dark), scaling & density,
// reduced motion, dyslexia & focus ruler prefs, custom accessibility profiles,
// JSON export/import round-trip, 6-locale i18n + RTL + custom overrides,
// spoken punctuation STT helpers, and widget workspace customization.
// ============================================================================

import {
  ACCESSIBILITY_PRESET_PROFILES,
  INDEPENDENT_CONTRAST_PALETTES,
  applyPresetProfileToState,
  clampInterfaceScale,
  computeContrastRatio,
  computeReadingDensityTokens,
  createInitialAccessibilitySyncState,
  deleteCustomAccessibilityProfile,
  evaluateContrastPair,
  exportAccessibilityProfileBundle,
  importAccessibilityProfileBundle,
  normalizeAccessibilityPreferences,
  normalizeAccessibilitySyncState,
  renameCustomAccessibilityProfile,
  resolveEffectiveReducedMotion,
  saveCustomAccessibilityProfile,
} from '../services/accessibilityEngine';
import {
  SUPPORTED_LOCALES,
  clearRecordedFallbackKeys,
  computeLocaleCoverage,
  formatLocaleDate,
  formatLocaleNumber,
  getLocaleMeta,
  getRecordedFallbackKeys,
  sanitizeTranslationOverrides,
  translate,
  translateWithMeta,
} from '../services/i18nEngine';
import {
  STT_PUNCTUATION_HINTS,
  diagnoseSpeechRecognitionError,
  processSpokenPunctuation,
} from '../services/sttHelper';
import { shouldAnimateUI } from '../utils/motionPresets';
import {
  createDefaultHomeWidgetLayout,
  moveHomeWidget,
  toggleHomeWidgetVisibility,
} from '../utils/dashboardWidgets';

export function runPhase7AccessibilityTests(): {
  passed: number;
  failed: number;
  errors: string[];
} {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
      console.log(`  ✓ ${testName}`);
    } else {
      failed++;
      errors.push(testName);
      console.error(`  ✗ ${testName}`);
    }
  }

  console.log('\n--- Running Phase 7 Personalization & Accessibility Tests ---');

  // 1. WCAG 2.1 Contrast Math & Independent Light/Dark Calibration
  const bwRatio = computeContrastRatio('#000000', '#ffffff');
  assert(bwRatio === 21, `Black-on-white contrast ratio equals 21:1 (got ${bwRatio})`);

  const lightStd = evaluateContrastPair(
    INDEPENDENT_CONTRAST_PALETTES.standard.light.text,
    INDEPENDENT_CONTRAST_PALETTES.standard.light.bg
  );
  const darkStd = evaluateContrastPair(
    INDEPENDENT_CONTRAST_PALETTES.standard.dark.text,
    INDEPENDENT_CONTRAST_PALETTES.standard.dark.bg
  );
  assert(lightStd.passesAAA && darkStd.passesAAA, 'Standard Light & Dark palettes both pass WCAG AAA text contrast');

  const lightMax = evaluateContrastPair(
    INDEPENDENT_CONTRAST_PALETTES.maximum.light.text,
    INDEPENDENT_CONTRAST_PALETTES.maximum.light.bg
  );
  const darkMax = evaluateContrastPair(
    INDEPENDENT_CONTRAST_PALETTES.maximum.dark.text,
    INDEPENDENT_CONTRAST_PALETTES.maximum.dark.bg
  );
  const lightMaxPrimary = evaluateContrastPair(
    INDEPENDENT_CONTRAST_PALETTES.maximum.light.primary,
    INDEPENDENT_CONTRAST_PALETTES.maximum.light.bg
  );
  const darkMaxPrimary = evaluateContrastPair(
    INDEPENDENT_CONTRAST_PALETTES.maximum.dark.primary,
    INDEPENDENT_CONTRAST_PALETTES.maximum.dark.bg
  );
  assert(
    lightMax.ratio === 21 && darkMax.ratio === 21,
    'Maximum contrast uses true 21:1 ink/paper in both Light & Dark independently'
  );
  assert(
    lightMaxPrimary.passesAAA && darkMaxPrimary.passesAAA,
    'Maximum contrast primary action colors pass WCAG AAA independently in Light & Dark'
  );

  // 2. Scaling & Preference Sanitization
  assert(clampInterfaceScale(0.3) === 0.85, 'Interface scale clamps below minimum to 0.85');
  assert(clampInterfaceScale(2.4) === 1.35, 'Interface scale clamps above maximum to 1.35');
  assert(clampInterfaceScale(NaN) === 1.0, 'Interface scale defaults NaN safely to 1.0');

  const sanitizedPrefs = normalizeAccessibilityPreferences({
    interfaceScale: 99,
    ttsRate: 10,
    ttsPitch: 0.1,
    focusRulerHeightPx: 999,
    contrastLevel: 'invalid' as any,
    locale: 'ar-EG' as any,
  });
  assert(sanitizedPrefs.interfaceScale === 1.35, 'normalizeAccessibilityPreferences clamps interfaceScale');
  assert(sanitizedPrefs.ttsRate === 2.0, 'normalizeAccessibilityPreferences clamps ttsRate <= 2.0');
  assert(sanitizedPrefs.ttsPitch === 0.6, 'normalizeAccessibilityPreferences clamps ttsPitch >= 0.6');
  assert(sanitizedPrefs.focusRulerHeightPx === 180, 'normalizeAccessibilityPreferences clamps focus ruler height <= 180px');
  assert(sanitizedPrefs.contrastLevel === 'standard', 'normalizeAccessibilityPreferences falls back invalid contrastLevel');
  assert(sanitizedPrefs.locale === 'ar', 'normalizeAccessibilityPreferences normalizes regional locale code ar-EG -> ar');

  // 3. Curated Presets, Custom Profile CRUD & JSON Bundle Round-Trip
  assert(ACCESSIBILITY_PRESET_PROFILES.length === 6, 'Ships 6 curated accessibility profiles');

  let syncState = createInitialAccessibilitySyncState();
  assert(syncState.version === 1, 'Initial sync state carries numeric version=1 matching Firestore adaptive_state rules');

  syncState = applyPresetProfileToState(syncState, 'dyslexia_reading');
  assert(
    syncState.activeProfileId === 'dyslexia_reading' &&
      syncState.preferences.dyslexiaFriendlyMode &&
      syncState.preferences.focusRulerEnabled &&
      syncState.preferences.readingDensity === 'spacious',
    'Dyslexia preset enables Atkinson mode, spacious density, and focus ruler'
  );

  const savedProfRes = saveCustomAccessibilityProfile(syncState, 'Exam Focus Custom', 'High contrast + ruler');
  syncState = savedProfRes.nextState;
  assert(syncState.customProfiles.length === 1 && syncState.activeProfileId === savedProfRes.created.id, 'Creates custom accessibility profile');

  syncState = renameCustomAccessibilityProfile(syncState, savedProfRes.created.id, 'Exam Focus Renamed');
  assert(syncState.customProfiles[0].name === 'Exam Focus Renamed', 'Renames custom accessibility profile cleanly');

  const bundleJson = exportAccessibilityProfileBundle({
    ...syncState,
    translationOverrides: { es: { 'nav.home': 'Mi Centro' } },
  });
  const importedRes = importAccessibilityProfileBundle(bundleJson, createInitialAccessibilitySyncState());
  assert(importedRes.ok === true, 'Exports & imports accessibility + localization JSON bundle');
  if (importedRes.ok) {
    assert(
      importedRes.nextState.customProfiles.length === 1 &&
        importedRes.nextState.translationOverrides.es?.['nav.home'] === 'Mi Centro',
      'Imported bundle restores custom profiles and translation overrides intact'
    );
  }

  syncState = deleteCustomAccessibilityProfile(syncState, savedProfRes.created.id);
  assert(syncState.customProfiles.length === 0, 'Deletes custom accessibility profile');

  // 4. Reduced Motion & Reading Density Tokens
  assert(resolveEffectiveReducedMotion(false, true) === true, 'OS reduced-motion preference resolves to reduced');
  assert(resolveEffectiveReducedMotion(true, false) === true, 'User override resolves to reduced');
  assert(
    shouldAnimateUI({
      reducedMotion: true,
      animationStyle: 'smooth',
      graphicsMode: 'medium',
      osReducedMotion: false,
    }) === false,
    'shouldAnimateUI blocks animations when reduced motion is enabled'
  );

  const spaciousTokens = computeReadingDensityTokens('spacious', 'narrow');
  const compactTokens = computeReadingDensityTokens('compact', 'wide');
  assert(
    spaciousTokens.lineHeight > compactTokens.lineHeight &&
      spaciousTokens.maxWidthCh === '58ch' &&
      compactTokens.maxWidthCh === '82ch',
    'Reading density & measure tokens differentiate spacious/narrow vs compact/wide'
  );

  // 5. Multi-Language Interface, RTL, Fallbacks & Localization Management
  assert(SUPPORTED_LOCALES.length === 6, 'Supports 6 interface languages (en, es, fr, de, hi, ar)');
  assert(getLocaleMeta('ar').dir === 'rtl' && getLocaleMeta('en').dir === 'ltr', 'Arabic sets RTL direction and English sets LTR');

  const allFullCoverage = SUPPORTED_LOCALES.every(
    (loc) => computeLocaleCoverage(loc.code).coveragePct === 100
  );
  assert(allFullCoverage, 'All 6 locales achieve 100% coverage across canonical UI keys');

  clearRecordedFallbackKeys();
  const unknownMeta = translateWithMeta('fr', 'study.custom_module_name');
  assert(
    unknownMeta.usedFallback && unknownMeta.text === 'Custom Module Name',
    'Missing keys humanize cleanly instead of leaking raw dot-key syntax'
  );
  assert(getRecordedFallbackKeys().includes('fr:study.custom_module_name'), 'Logs fallback lookup for Localization Diagnostics');

  const customOverrideMap = sanitizeTranslationOverrides({
    de: { 'nav.home': 'Lern-Dashboard', 'bad key!': 'ignored' },
  });
  assert(
    translate('de', 'nav.home', undefined, customOverrideMap) === 'Lern-Dashboard' &&
      !customOverrideMap.de?.['bad key!'],
    'Custom translation overrides apply cleanly and sanitize malformed keys'
  );

  assert(typeof formatLocaleNumber(12450.5, 'de') === 'string', 'formatLocaleNumber formats safely across locales');
  assert(typeof formatLocaleDate('2026-12-01T10:00:00Z', 'ar') === 'string', 'formatLocaleDate formats safely across locales');

  // 6. Speech-to-Text Spoken Punctuation & Error Diagnosis
  assert(STT_PUNCTUATION_HINTS.length >= 8, 'Exposes spoken punctuation hints');
  const punctuated = processSpokenPunctuation(
    'mitochondria produce ATP comma and drive cellular work period new paragraph what powers ATP synthase question mark'
  );
  assert(
    punctuated.includes('ATP, and drive cellular work.') &&
      punctuated.includes('\n\nWhat powers ATP synthase?'),
    'processSpokenPunctuation converts comma, period, new paragraph, and question mark with sentence capitalization'
  );
  assert(
    diagnoseSpeechRecognitionError('not-allowed').toLowerCase().includes('microphone'),
    'diagnoseSpeechRecognitionError returns actionable guidance for blocked mic'
  );

  // 7. Customizable Learning Workspace Widget Reordering & Visibility
  const baseWidgets = createDefaultHomeWidgetLayout();
  const reordered = moveHomeWidget(baseWidgets, 'daily_missions', 'up');
  const toggled = toggleHomeWidgetVisibility(reordered, 'learning_path_preview');
  assert(
    reordered.order.indexOf('daily_missions') < baseWidgets.order.indexOf('daily_missions') &&
      toggled.hidden.includes('learning_path_preview'),
    'Customizable workspace supports widget reordering and visibility toggles'
  );

  console.log(`Phase 7 Tests Complete: ${passed} passed, ${failed} failed.`);
  return { passed, failed, errors };
}
