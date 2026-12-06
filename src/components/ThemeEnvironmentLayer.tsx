import React from 'react';
import { useTheme } from '../context/ThemeContext';

export const ThemeEnvironmentLayer: React.FC = () => {
  const {
    effectivePalette,
    resolvedTheme,
    reducedMotion,
    graphicsMode,
    ambientOrbsEnabled,
  } = useTheme();

  if (graphicsMode === 'simple' || !ambientOrbsEnabled) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden -z-10"
    >
      <div
        className={`absolute -top-24 -left-20 w-[42vw] h-[42vw] rounded-full blur-3xl ${
          reducedMotion ? '' : 'animate-qm-ambient-drift'
        }`}
        style={{
          backgroundColor: effectivePalette.primary,
          opacity: resolvedTheme === 'dark' ? 0.14 : 0.08,
        }}
      />
      <div
        className={`absolute -bottom-28 -right-20 w-[38vw] h-[38vw] rounded-full blur-3xl ${
          reducedMotion ? '' : 'animate-qm-ambient-drift'
        }`}
        style={{
          backgroundColor: effectivePalette.secondary,
          opacity: resolvedTheme === 'dark' ? 0.12 : 0.07,
        }}
      />
    </div>
  );
};
