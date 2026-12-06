import {
  VISUAL_WORLDS,
  DEFAULT_COMPONENT_STUDIO,
  DEFAULT_GRADIENT_CONFIG,
  resolveVisualWorld,
  resolveWorldFromLegacy,
  resolveEffectivePalette,
  computeWorldCssVariables,
} from '../utils/visualWorlds';

export function runVisualWorldsTests(): { passed: number; failed: number } {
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

  console.log('\nRunning Visual Worlds Tests...');

  assert(VISUAL_WORLDS.length === 11, `VISUAL_WORLDS contains all 11 worlds (found ${VISUAL_WORLDS.length})`);

  const fallbackFromNull = resolveVisualWorld(null);
  assert(
    Boolean(fallbackFromNull && fallbackFromNull.id === 'modern_atelier'),
    'resolveVisualWorld(null) safely falls back to modern_atelier'
  );

  const fallbackFromUnknown = resolveVisualWorld('nonexistent_world_xyz');
  assert(
    Boolean(fallbackFromUnknown && fallbackFromUnknown.id === 'modern_atelier'),
    'resolveVisualWorld(unknown) never returns null'
  );

  for (const world of VISUAL_WORLDS) {
    const resolved = resolveVisualWorld(world.id);
    assert(resolved.id === world.id, `Resolves world ${world.id}`);
    assert(
      Boolean(world.light.bg && world.light.text && world.dark.bg && world.dark.text),
      `World ${world.id} defines complete light and dark palettes`
    );
  }

  const legacyWorld = resolveWorldFromLegacy('neon_arcade', 'stripe');
  assert(typeof legacyWorld === 'string' && legacyWorld.length > 0, 'resolveWorldFromLegacy returns a valid world ID');

  const sakura = resolveVisualWorld('sakura_serenity');
  const mergedLight = resolveEffectivePalette(sakura, 'light', {
    primary: '#123456',
    accent: 'not-a-hex' as string,
  });
  assert(mergedLight.primary === '#123456', 'resolveEffectivePalette applies valid hex override');
  assert(mergedLight.accent === sakura.light.accent, 'resolveEffectivePalette ignores invalid hex override');

  const cssVars = computeWorldCssVariables({
    world: sakura,
    polarity: 'dark',
    colorOverrides: { primary: '#6366f1' },
    gradientConfig: DEFAULT_GRADIENT_CONFIG,
    componentStudio: DEFAULT_COMPONENT_STUDIO,
  });
  assert(cssVars['--qm-primary'] === '#6366f1', 'computeWorldCssVariables sets overridden --qm-primary');
  assert(Boolean(cssVars['--qm-card'] && cssVars['--qm-text'] && cssVars['--qm-hero-bg']), 'computeWorldCssVariables outputs card, text, and hero CSS variables');

  console.log(`  Visual Worlds Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
