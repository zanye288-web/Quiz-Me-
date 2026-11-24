import {
  RTX_GLOW_STORAGE_KEYS,
  computeNextGlowToggle,
  computeNextRtxToggle,
  getDefaultRtxGlowState,
  loadInitialRtxGlowState,
  resolveEffectiveRtxGlowFlags,
} from '../utils/rtxGlowDefaults';

export function runRtxGlowDefaultsTests(): { passed: number; failed: number } {
  console.log('\n--- Running RTX & Glow Settings Tests ---');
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

  // 1. Fresh load defaults to OFF for both RTX and Glow
  const emptyStorage = () => null;
  const freshState = loadInitialRtxGlowState(emptyStorage);
  assert(freshState.rtxEnabled === false, 'rtxEnabled defaults to false (OFF) when storage is empty');
  assert(
    freshState.rtxGlobalIllumination === false,
    'rtxGlobalIllumination defaults to false (OFF) when storage is empty'
  );
  assert(
    freshState.rtxReflections === false,
    'rtxReflections defaults to false (OFF) when storage is empty'
  );
  assert(
    freshState.rtxVolumetricBloom === false,
    'rtxVolumetricBloom defaults to false (OFF) when storage is empty'
  );
  assert(freshState.glowEnabled === false, 'glowEnabled defaults to false (OFF) when storage is empty');
  assert(
    freshState.ambientOrbsEnabled === false,
    'ambientOrbsEnabled defaults to false (OFF) when storage is empty'
  );

  // 2. getDefaultRtxGlowState (used by Reset Defaults) has all flags OFF
  const resetDefaults = getDefaultRtxGlowState();
  assert(
    Object.values(resetDefaults).every((v) => v === false),
    'getDefaultRtxGlowState sets every RTX and Glow flag to false'
  );

  // 3. Explicit stored "true" values restore ON; "false" stays OFF
  const storeMap: Record<string, string> = {
    [RTX_GLOW_STORAGE_KEYS.rtxEnabled]: 'true',
    [RTX_GLOW_STORAGE_KEYS.rtxGlobalIllumination]: 'true',
    [RTX_GLOW_STORAGE_KEYS.rtxReflections]: 'false',
    [RTX_GLOW_STORAGE_KEYS.rtxVolumetricBloom]: 'true',
    [RTX_GLOW_STORAGE_KEYS.glowEnabled]: 'true',
  };
  const restored = loadInitialRtxGlowState((k) => storeMap[k] ?? null);
  assert(restored.rtxEnabled === true, 'Persisted "true" restores rtxEnabled ON');
  assert(restored.rtxReflections === false, 'Persisted "false" keeps rtxReflections OFF');
  assert(restored.glowEnabled === true, 'Persisted "true" restores glowEnabled ON');
  assert(
    restored.ambientOrbsEnabled === true,
    'ambientOrbsEnabled inherits glowEnabled ON when orbs key is unset'
  );

  // 4. Toggling master RTX ON from default OFF enables sub-features cleanly
  const rtxOnFromOff = computeNextRtxToggle(
    { rtxGlobalIllumination: false, rtxReflections: false, rtxVolumetricBloom: false },
    true
  );
  assert(
    rtxOnFromOff.rtxEnabled === true &&
      rtxOnFromOff.rtxGlobalIllumination === true &&
      rtxOnFromOff.rtxReflections === true &&
      rtxOnFromOff.rtxVolumetricBloom === true,
    'Turning RTX ON from all-OFF state activates cursor light, reflections, and bloom together'
  );

  // Toggling master RTX OFF preserves sub-preferences while turning master off
  const rtxOff = computeNextRtxToggle(
    { rtxGlobalIllumination: true, rtxReflections: false, rtxVolumetricBloom: true },
    false
  );
  assert(
    rtxOff.rtxEnabled === false &&
      rtxOff.rtxGlobalIllumination === true &&
      rtxOff.rtxReflections === false,
    'Turning RTX OFF disables master RTX without erasing sub-toggles'
  );

  // 5. computeNextGlowToggle toggles both glowEnabled and ambientOrbsEnabled
  const glowOn = computeNextGlowToggle(true);
  const glowOff = computeNextGlowToggle(false);
  assert(
    glowOn.glowEnabled === true && glowOn.ambientOrbsEnabled === true,
    'computeNextGlowToggle(true) enables both glowEnabled and ambientOrbsEnabled'
  );
  assert(
    glowOff.glowEnabled === false && glowOff.ambientOrbsEnabled === false,
    'computeNextGlowToggle(false) disables both glowEnabled and ambientOrbsEnabled'
  );

  // 6. Simple graphics mode overrides effective DOM flags to false
  const simpleEffective = resolveEffectiveRtxGlowFlags(
    {
      rtxEnabled: true,
      rtxGlobalIllumination: true,
      rtxReflections: true,
      rtxVolumetricBloom: true,
      glowEnabled: true,
      ambientOrbsEnabled: true,
    },
    'simple'
  );
  assert(
    Object.values(simpleEffective).every((v) => v === false),
    'Simple graphics mode suppresses all effective RTX & Glow flags'
  );

  const perfEffective = resolveEffectiveRtxGlowFlags(
    {
      rtxEnabled: true,
      rtxGlobalIllumination: true,
      rtxReflections: false,
      rtxVolumetricBloom: true,
      glowEnabled: true,
      ambientOrbsEnabled: true,
    },
    'performance'
  );
  assert(
    perfEffective.rtx === true &&
      perfEffective.rtxGi === true &&
      perfEffective.rtxReflections === false &&
      perfEffective.rtxBloom === true &&
      perfEffective.glow === true &&
      perfEffective.ambientOrbs === true,
    'Performance graphics mode allows user-enabled RTX & Glow toggles to take effect'
  );

  return { passed, failed };
}
