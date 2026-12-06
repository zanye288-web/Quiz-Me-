import {
  QOL_THEME_PALETTES,
  computeAccessibleAccentInk,
  computeAccessibleAccentText,
  computeContrastRatio,
  normalizeHexColor,
  parseClockMinutes,
  resolveEffectiveThemePolarity,
} from '../utils/themeEngine';
import {
  DEFAULT_TYPOGRAPHY_CONFIG,
  TYPOGRAPHY_READABILITY_PRESETS,
  extractFontExtension,
  sanitizeFontFamilyIdentifier,
  validateFontBinarySignature,
} from '../utils/fontEngine';
import {
  formatIndicesUnicode,
  normalizeSuperscriptsToCaret,
  parseMathSegments,
} from '../utils/mathNotation';
import { evaluateMathExpression } from '../utils/mathEvaluator';

export function runThemeAndTypographyTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] ${message}`);
    }
  };

  console.log('\nRunning Phase 2 & Phase 3 Theme, Typography & Math Notation Tests...');

  // 1. Light & Dark Palettes WCAG AA Contrast
  const lightCanvas = QOL_THEME_PALETTES.light.surface;
  const darkCanvas = QOL_THEME_PALETTES.dark.surface;
  assert(
    computeContrastRatio(QOL_THEME_PALETTES.light.ink, lightCanvas) >= 4.5,
    'Light mode primary ink meets WCAG AA (>= 4.5:1) against surface'
  );
  assert(
    computeContrastRatio(QOL_THEME_PALETTES.light.inkSecondary, lightCanvas) >= 4.5,
    'Light mode secondary ink meets WCAG AA (>= 4.5:1) against surface'
  );
  assert(
    computeContrastRatio(QOL_THEME_PALETTES.light.inkMuted, lightCanvas) >= 4.5,
    'Light mode muted ink meets WCAG AA (>= 4.5:1) against surface'
  );
  assert(
    computeContrastRatio(QOL_THEME_PALETTES.light.accentInk, QOL_THEME_PALETTES.light.accent) >= 4.5,
    'Light mode accent button label meets WCAG AA (>= 4.5:1)'
  );
  assert(
    computeContrastRatio(QOL_THEME_PALETTES.dark.ink, darkCanvas) >= 4.5,
    'Dark mode primary ink meets WCAG AA (>= 4.5:1) against surface'
  );
  assert(
    computeContrastRatio(QOL_THEME_PALETTES.dark.inkSecondary, darkCanvas) >= 4.5,
    'Dark mode secondary ink meets WCAG AA (>= 4.5:1) against surface'
  );
  assert(
    computeContrastRatio(QOL_THEME_PALETTES.dark.inkMuted, darkCanvas) >= 4.5,
    'Dark mode muted ink meets WCAG AA (>= 4.5:1) against surface'
  );

  // 2. Theme Polarity Scheduling & System Fallback
  assert(
    resolveEffectiveThemePolarity({ theme: 'system', systemPrefersDark: true }) === 'dark',
    'System mode resolves dark when OS prefers dark'
  );
  assert(
    resolveEffectiveThemePolarity({ theme: 'system', systemPrefersDark: false }) === 'light',
    'System mode resolves light when OS prefers light'
  );
  assert(
    parseClockMinutes('07:30', 420) === 450 && parseClockMinutes('bad', 420) === 420,
    'parseClockMinutes parses valid HH:MM and safely falls back on invalid input'
  );
  assert(
    resolveEffectiveThemePolarity({
      theme: 'light',
      systemPrefersDark: false,
      schedule: { enabled: true, lightStart: '07:00', darkStart: '19:00' },
      now: new Date(2026, 0, 1, 21, 15),
    }) === 'dark',
    'Scheduled switching resolves dark at 21:15 when schedule is 07:00..19:00'
  );
  assert(
    resolveEffectiveThemePolarity({
      theme: 'dark',
      systemPrefersDark: true,
      schedule: { enabled: true, lightStart: '07:00', darkStart: '19:00' },
      now: new Date(2026, 0, 1, 12, 0),
    }) === 'light',
    'Scheduled switching resolves light at 12:00 when schedule is 07:00..19:00'
  );

  // 3. Custom Accent Hex Normalization & Accessible Ink/Text
  assert(normalizeHexColor('#38f') === '#3388ff', 'Normalizes 3-digit hex color');
  assert(normalizeHexColor('invalid') === null, 'Rejects invalid hex color');
  assert(
    computeAccessibleAccentInk('#facc15') === '#0F172A',
    'Light yellow accent selects dark ink for high contrast'
  );
  assert(
    computeAccessibleAccentInk('#1e3a8a') === '#FFFFFF',
    'Deep navy accent selects white ink for high contrast'
  );
  const safeYellowTextLight = computeAccessibleAccentText('#facc15', false);
  assert(
    computeContrastRatio(safeYellowTextLight, '#FFFFFF') >= 4.5,
    'computeAccessibleAccentText darkens light accents to >= 4.5:1 on white backgrounds'
  );
  const safeNavyTextDark = computeAccessibleAccentText('#1e3a8a', true);
  assert(
    computeContrastRatio(safeNavyTextDark, '#111827') >= 4.5,
    'computeAccessibleAccentText brightens dark accents to >= 4.5:1 on dark backgrounds'
  );

  // 4. Font Engine Validation & Presets
  assert(extractFontExtension('MyFont-Bold.ttf') === 'ttf', 'Detects .ttf extension');
  assert(extractFontExtension('Atkinson.WOFF2') === 'woff2', 'Detects uppercase .WOFF2 extension');
  assert(extractFontExtension('malicious.exe') === null, 'Rejects unsupported executable file');
  assert(
    sanitizeFontFamilyIdentifier('Atkinson_Hyperlegible_v2.ttf') === 'Atkinson Hyperlegible v2',
    'Sanitizes uploaded font filename into safe CSS family name'
  );

  // Magic byte checks (must be >= 16 bytes)
  const validTtf = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  const validOtf = new Uint8Array([0x4f, 0x54, 0x54, 0x4f, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  const validWoff = new Uint8Array([0x77, 0x4f, 0x46, 0x46, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  const validWoff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  const badExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  const truncated = new Uint8Array([0x00, 0x01, 0x00, 0x00, 1, 2]);

  assert(validateFontBinarySignature(validTtf, 'ttf').valid, 'Accepts valid TTF magic bytes');
  assert(validateFontBinarySignature(validOtf, 'otf').valid, 'Accepts valid OTF (OTTO) magic bytes');
  assert(validateFontBinarySignature(validWoff, 'woff').valid, 'Accepts valid WOFF magic bytes');
  assert(validateFontBinarySignature(validWoff2, 'woff2').valid, 'Accepts valid WOFF2 magic bytes');
  assert(!validateFontBinarySignature(badExe, 'ttf').valid, 'Rejects PE executable disguised as TTF');
  assert(!validateFontBinarySignature(truncated, 'ttf').valid, 'Rejects truncated font file');
  assert(TYPOGRAPHY_READABILITY_PRESETS.length >= 4 && DEFAULT_TYPOGRAPHY_CONFIG.fontSizePx === 16, 'Typography presets & defaults are initialized');

  // 5. Mathematical Indices & Superscripts ("indices 5 the sign not ^5")
  assert(formatIndicesUnicode('x^5 + 2^3 = y^2') === 'x⁵ + 2³ = y²', 'Converts x^5, 2^3, y^2 to raised superscript signs');
  assert(formatIndicesUnicode('4 m/s^2 and 1.25 × 10^(-1)') === '4 m/s² and 1.25 × 10⁻¹', 'Converts m/s^2 and 10^(-1) to superscript signs');
  assert(formatIndicesUnicode('a^m · a^n = a^(m+n)') === 'aᵐ · aⁿ = aᵐ⁺ⁿ', 'Converts algebraic powers a^m, a^n, a^(m+n)');
  assert(formatIndicesUnicode('log_2(8) = 3 and H_2O') === 'log₂(8) = 3 and H₂O', 'Converts math/chemical subscripts without touching normal text');
  assert(
    formatIndicesUnicode('Check `const a_b = x^2` or https://example.com/a^5_b') ===
      'Check `const a_b = x^2` or https://example.com/a^5_b',
    'Preserves inline code spans and URLs intact'
  );

  const parsedComplex = parseMathSegments('(8/27)^(-2/3) + x^5');
  assert(
    parsedComplex.some((s) => s.type === 'sup' && s.content === '-2/3') &&
      parsedComplex.some((s) => s.type === 'sup' && s.content === '5'),
    'parseMathSegments extracts complex fractional and integer exponents for HTML <sup> rendering'
  );

  assert(
    normalizeSuperscriptsToCaret('2⁵ + 10⁻¹') === '2^5 + 10^(-1)',
    'normalizeSuperscriptsToCaret converts Unicode indices back to evaluable math'
  );
  const evalSuperscript = evaluateMathExpression('2⁵ + 3²');
  assert(evalSuperscript.ok && evalSuperscript.value === 41, 'mathEvaluator evaluates 2⁵ + 3² = 41');

  console.log(`  Theme, Typography & Math Notation: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
