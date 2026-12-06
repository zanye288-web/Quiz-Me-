import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { computeAccessibleAccentInk } from '../utils/themeEngine';

export const ThemeTransitionOverlay: React.FC = () => {
  const { themeTransition, dismissThemeTransition, reducedMotion } = useTheme();

  if (!themeTransition?.active || reducedMotion) return null;
  const fgInk = computeAccessibleAccentInk(themeTransition.primaryHex);

  return (
    <div
      onClick={dismissThemeTransition}
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[90] pointer-events-none flex items-center justify-center p-4"
    >
      <div
        className="animate-qm-world-sweep px-6 py-4 rounded-2xl border border-white/30 shadow-2xl backdrop-blur-md flex items-center gap-4"
        style={{
          background: `linear-gradient(135deg, ${themeTransition.primaryHex}f2, ${themeTransition.secondaryHex}f2)`,
          color: fgInk,
        }}
      >
        <div className="text-xs font-mono font-bold opacity-85">
          {themeTransition.worldCode}
        </div>
        <div className="text-sm sm:text-base font-extrabold tracking-tight">
          {themeTransition.worldName}
        </div>
      </div>
    </div>
  );
};
