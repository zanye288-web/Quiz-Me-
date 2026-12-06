import {
  QOL_THEME_PALETTES,
  resolveEffectiveThemePolarity,
  parseClockMinutes,
  computeRelativeLuminance,
  computeContrastRatio,
  normalizeHexColor,
  computeAccessibleAccentInk,
} from '../utils/themeEngine';

export function runPhase2ThemeContrastTests(): { passed: number; failed: number } {
  console.log('\n--- Running Phase 2: Light Mode & Dark Mode Contrast Tests ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // 1. Clock parsing
  assert(parseClockMinutes('07:30', 0) === 450, 'parseClockMinutes parses 07:30 accurately');
  assert(parseClockMinutes('23:59', 0) === 1439, 'parseClockMinutes parses 23:59 accurately');
  assert(parseClockMinutes('invalid', 420) === 420, 'parseClockMinutes falls back cleanly on invalid strings');
  assert(parseClockMinutes('25:00', 420) === 420, 'parseClockMinutes rejects out-of-range hour');

  // 2. Manual & system polarity resolution
  assert(
    resolveEffectiveThemePolarity({
      theme: 'light',
      systemPrefersDark: true,
      schedule: { enabled: false, lightStart: '07:00', darkStart: '19:00' },
    }) === 'light',
    'Manual light mode overrides dark system preference'
  );
  assert(
    resolveEffectiveThemePolarity({
      theme: 'dark',
      systemPrefersDark: false,
      schedule: { enabled: false, lightStart: '07:00', darkStart: '19:00' },
    }) === 'dark',
    'Manual dark mode overrides light system preference'
  );
  assert(
    resolveEffectiveThemePolarity({
      theme: 'system',
      systemPrefersDark: true,
    }) === 'dark',
    'System mode resolves dark when OS prefers dark'
  );
  assert(
    resolveEffectiveThemePolarity({
      theme: 'system',
      systemPrefersDark: false,
    }) === 'light',
    'System mode resolves light when OS prefers light'
  );

  // 3. Scheduled Light/Dark switching (standard & wrap-around)
  const noon = new Date(2026, 10, 27, 12, 0);
  const midnight = new Date(2026, 10, 27, 0, 30);
  assert(
    resolveEffectiveThemePolarity({
      theme: 'dark',
      systemPrefersDark: true,
      schedule: { enabled: true, lightStart: '07:00', darkStart: '19:00' },
      now: noon,
    }) === 'light',
    'Scheduled switching resolves light during daytime window'
  );
  assert(
    resolveEffectiveThemePolarity({
      theme: 'light',
      systemPrefersDark: false,
      schedule: { enabled: true, lightStart: '07:00', darkStart: '19:00' },
      now: midnight,
    }) === 'dark',
    'Scheduled switching resolves dark outside daytime window'
  );

  const nightStudy = new Date(2026, 10, 27, 22, 15);
  const midDayDark = new Date(2026, 10, 27, 11, 0);
  assert(
    resolveEffectiveThemePolarity({
      theme: 'system',
      systemPrefersDark: false,
      schedule: { enabled: true, lightStart: '18:00', darkStart: '06:00' },
      now: nightStudy,
    }) === 'light',
    'Overnight schedule window resolves light after evening threshold'
  );
  assert(
    resolveEffectiveThemePolarity({
      theme: 'system',
      systemPrefersDark: false,
      schedule: { enabled: true, lightStart: '18:00', darkStart: '06:00' },
      now: midDayDark,
    }) === 'dark',
    'Overnight schedule window resolves dark during daytime dark window'
  );

  // 4. Relative luminance, normalization & accessible accent foreground
  assert(Math.abs(computeRelativeLuminance('#ffffff') - 1) < 0.001, 'White luminance is ~1.0');
  assert(Math.abs(computeRelativeLuminance('#000000') - 0) < 0.001, 'Black luminance is ~0.0');
  assert(computeContrastRatio('#000000', '#ffffff') >= 20.9, 'Black on white yields ~21:1 contrast');
  assert(normalizeHexColor('#ABC') === '#aabbcc', 'normalizeHexColor expands 3-digit hex cleanly');
  assert(computeAccessibleAccentInk('#facc15') === '#0F172A', 'Bright yellow accent selects dark ink for contrast');
  assert(computeAccessibleAccentInk('#2563eb') === '#FFFFFF', 'Blue accent selects white ink for contrast');

  // 5. WCAG 2.2 AA contrast validation on Light Mode palette
  const light = QOL_THEME_PALETTES.light;
  const lightSurfaces = [light.canvas, light.surface, light.surfaceSubtle];
  for (const bg of lightSurfaces) {
    assert(computeContrastRatio(light.ink, bg) >= 7, `Light primary ink vs ${bg} meets >= 7:1 AAA`);
    assert(computeContrastRatio(light.inkSecondary, bg) >= 4.5, `Light secondary ink vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(light.inkMuted, bg) >= 4.5, `Light muted ink vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(light.accent, bg) >= 4.5, `Light accent vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(light.success, bg) >= 4.5, `Light success vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(light.warning, bg) >= 4.5, `Light warning vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(light.danger, bg) >= 4.5, `Light danger vs ${bg} meets >= 4.5:1 AA`);
  }
  assert(computeContrastRatio(light.accentInk, light.accent) >= 4.5, 'Light accent button text meets >= 4.5:1 AA');

  // 6. WCAG 2.2 AA contrast validation on Dark Mode palette
  const dark = QOL_THEME_PALETTES.dark;
  const darkSurfaces = [dark.canvas, dark.surface, dark.surfaceSubtle];
  for (const bg of darkSurfaces) {
    assert(computeContrastRatio(dark.ink, bg) >= 7, `Dark primary ink vs ${bg} meets >= 7:1 AAA`);
    assert(computeContrastRatio(dark.inkSecondary, bg) >= 4.5, `Dark secondary ink vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(dark.inkMuted, bg) >= 4.5, `Dark muted ink vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(dark.accent, bg) >= 3.0, `Dark accent vs ${bg} meets >= 3:1 UI contrast`);
    assert(computeContrastRatio(dark.success, bg) >= 4.5, `Dark success vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(dark.warning, bg) >= 4.5, `Dark warning vs ${bg} meets >= 4.5:1 AA`);
    assert(computeContrastRatio(dark.danger, bg) >= 4.5, `Dark danger vs ${bg} meets >= 4.5:1 AA`);
  }

  return { passed, failed };
}
