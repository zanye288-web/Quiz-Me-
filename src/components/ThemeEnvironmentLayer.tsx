import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { useMotionConfig } from '../utils/motionPresets';

export const ThemeEnvironmentLayer: React.FC = () => {
  const {
    effectivePalette,
    resolvedTheme,
    graphicsMode,
    ambientOrbsEnabled,
    animatedBackgroundsEnabled,
    decorativeEffectsEnabled,
  } = useTheme();
  const motionCfg = useMotionConfig();

  if (graphicsMode === 'simple' || !decorativeEffectsEnabled) {
    return null;
  }

  const disableMotion = !motionCfg.canAnimate || !animatedBackgroundsEnabled;
  const boost = ambientOrbsEnabled ? 1.45 : 1;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden -z-10"
    >
      <div
        className={`absolute -top-24 -left-20 w-[44vw] h-[44vw] rounded-full blur-3xl ${
          disableMotion ? '' : 'qm-ambient-orb-a'
        }`}
        style={{
          backgroundColor: effectivePalette.primary,
          opacity: (resolvedTheme === 'dark' ? 0.12 : 0.075) * boost,
        }}
      />
      <div
        className={`absolute -bottom-28 -right-20 w-[40vw] h-[40vw] rounded-full blur-3xl ${
          disableMotion ? '' : 'qm-ambient-orb-b'
        }`}
        style={{
          backgroundColor: effectivePalette.secondary,
          opacity: (resolvedTheme === 'dark' ? 0.11 : 0.065) * boost,
        }}
      />
    </div>
  );
};
