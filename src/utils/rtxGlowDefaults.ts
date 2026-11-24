export type RtxGraphicsMode = 'simple' | 'medium' | 'performance' | 'ultra';

export const RTX_GLOW_STORAGE_KEYS = {
  graphicsMode: 'quizme_graphics_mode_v1',
  rtxEnabled: 'quizme_rtx_enabled_v1',
  rtxGlobalIllumination: 'quizme_rtx_gi_v1',
  rtxReflections: 'quizme_rtx_reflections_v1',
  rtxVolumetricBloom: 'quizme_rtx_bloom_v1',
  glowEnabled: 'quizme_glow_enabled_v1',
  ambientOrbsEnabled: 'quizme_ambient_orbs_v1',
} as const;

export interface RtxGlowState {
  rtxEnabled: boolean;
  rtxGlobalIllumination: boolean;
  rtxReflections: boolean;
  rtxVolumetricBloom: boolean;
  glowEnabled: boolean;
  ambientOrbsEnabled: boolean;
}

export interface EffectiveRtxGlowFlags {
  rtx: boolean;
  rtxGi: boolean;
  rtxReflections: boolean;
  rtxBloom: boolean;
  glow: boolean;
  ambientOrbs: boolean;
}

/**
 * Default visual lighting state: both RTX and Glow are turned OFF by default
 * until the user enables them in Settings.
 */
export function getDefaultRtxGlowState(): RtxGlowState {
  return {
    rtxEnabled: false,
    rtxGlobalIllumination: false,
    rtxReflections: false,
    rtxVolumetricBloom: false,
    glowEnabled: false,
    ambientOrbsEnabled: false,
  };
}

/**
 * Loads persisted RTX and Glow flags strictly via `=== 'true'` so missing keys
 * always default to OFF (`false`).
 */
export function loadInitialRtxGlowState(
  readStorage: (key: string) => string | null
): RtxGlowState {
  const glowSaved = readStorage(RTX_GLOW_STORAGE_KEYS.glowEnabled);
  const orbsSaved = readStorage(RTX_GLOW_STORAGE_KEYS.ambientOrbsEnabled);
  const glowEnabled = glowSaved === 'true';
  const ambientOrbsEnabled = orbsSaved !== null ? orbsSaved === 'true' : glowEnabled;

  return {
    rtxEnabled: readStorage(RTX_GLOW_STORAGE_KEYS.rtxEnabled) === 'true',
    rtxGlobalIllumination: readStorage(RTX_GLOW_STORAGE_KEYS.rtxGlobalIllumination) === 'true',
    rtxReflections: readStorage(RTX_GLOW_STORAGE_KEYS.rtxReflections) === 'true',
    rtxVolumetricBloom: readStorage(RTX_GLOW_STORAGE_KEYS.rtxVolumetricBloom) === 'true',
    glowEnabled,
    ambientOrbsEnabled,
  };
}

/**
 * Resolves DOM/render flags for RTX and Glow while honoring Simple Graphics mode.
 */
export function resolveEffectiveRtxGlowFlags(
  state: RtxGlowState,
  graphicsMode: RtxGraphicsMode
): EffectiveRtxGlowFlags {
  if (graphicsMode === 'simple') {
    return {
      rtx: false,
      rtxGi: false,
      rtxReflections: false,
      rtxBloom: false,
      glow: false,
      ambientOrbs: false,
    };
  }

  return {
    rtx: state.rtxEnabled,
    rtxGi: state.rtxEnabled && state.rtxGlobalIllumination,
    rtxReflections: state.rtxEnabled && state.rtxReflections,
    rtxBloom: state.rtxEnabled && state.rtxVolumetricBloom,
    glow: state.glowEnabled,
    ambientOrbs: state.ambientOrbsEnabled,
  };
}

/**
 * Computes next RTX sub-feature flags when toggling the master RTX switch.
 * If turning RTX ON when all three sub-features are OFF, enables all three
 * so the user gets full RTX lighting immediately.
 */
export function computeNextRtxToggle(
  current: Pick<RtxGlowState, 'rtxGlobalIllumination' | 'rtxReflections' | 'rtxVolumetricBloom'>,
  nextEnabled: boolean
): Pick<RtxGlowState, 'rtxEnabled' | 'rtxGlobalIllumination' | 'rtxReflections' | 'rtxVolumetricBloom'> {
  if (!nextEnabled) {
    return {
      rtxEnabled: false,
      rtxGlobalIllumination: current.rtxGlobalIllumination,
      rtxReflections: current.rtxReflections,
      rtxVolumetricBloom: current.rtxVolumetricBloom,
    };
  }

  const anySubEnabled =
    current.rtxGlobalIllumination || current.rtxReflections || current.rtxVolumetricBloom;

  return {
    rtxEnabled: true,
    rtxGlobalIllumination: anySubEnabled ? current.rtxGlobalIllumination : true,
    rtxReflections: anySubEnabled ? current.rtxReflections : true,
    rtxVolumetricBloom: anySubEnabled ? current.rtxVolumetricBloom : true,
  };
}

/**
 * Computes unified Glow + Ambient Aura state when toggling Glow.
 */
export function computeNextGlowToggle(nextEnabled: boolean): {
  glowEnabled: boolean;
  ambientOrbsEnabled: boolean;
} {
  return {
    glowEnabled: nextEnabled,
    ambientOrbsEnabled: nextEnabled,
  };
}
