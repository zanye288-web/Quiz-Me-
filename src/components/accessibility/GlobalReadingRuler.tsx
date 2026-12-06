import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, MousePointer, Keyboard as KeyboardIcon, X } from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import type { FocusRulerTint } from '../../types/accessibility';

const TINT_BORDER_MAP: Record<FocusRulerTint, string> = {
  indigo: 'rgba(99, 102, 241, 0.85)',
  amber: 'rgba(217, 119, 6, 0.85)',
  emerald: 'rgba(16, 185, 129, 0.85)',
  slate: 'rgba(100, 116, 139, 0.9)',
};

const TINT_GLOW_MAP: Record<FocusRulerTint, string> = {
  indigo: 'rgba(99, 102, 241, 0.08)',
  amber: 'rgba(251, 191, 36, 0.12)',
  emerald: 'rgba(16, 185, 129, 0.08)',
  slate: 'rgba(148, 163, 184, 0.08)',
};

export const GlobalReadingRuler: React.FC = () => {
  const { preferences, updatePreferences, moveFocusRulerBy, toggleFocusRuler } = useAccessibility();
  const [cursorY, setCursorY] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.42) : 280
  );

  useEffect(() => {
    if (!preferences.focusRulerEnabled || preferences.focusRulerMode !== 'cursor') return;
    const handlePointerMove = (e: PointerEvent) => {
      setCursorY(e.clientY);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [preferences.focusRulerEnabled, preferences.focusRulerMode]);

  // Support Alt+ArrowUp / Alt+ArrowDown to move focus ruler from anywhere
  useEffect(() => {
    if (!preferences.focusRulerEnabled) return;
    const handleKeys = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        moveFocusRulerBy(-5);
      } else if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault();
        moveFocusRulerBy(5);
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [preferences.focusRulerEnabled, moveFocusRulerBy]);

  if (!preferences.focusRulerEnabled) return null;

  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const bandHeight = preferences.focusRulerHeightPx;
  const rawTop =
    preferences.focusRulerMode === 'cursor'
      ? cursorY - bandHeight / 2
      : (viewportH * preferences.focusRulerPositionPct) / 100 - bandHeight / 2;

  const clampedTop = Math.max(0, Math.min(viewportH - bandHeight, rawTop));
  const dimAlpha = preferences.focusRulerDimOpacity;
  const edgeColor = TINT_BORDER_MAP[preferences.focusRulerTint];
  const fillTint = TINT_GLOW_MAP[preferences.focusRulerTint];

  return (
    <>
      {/* Non-blocking dimmed reading guide bands */}
      <div
        className="fixed inset-0 pointer-events-none z-[42]"
        aria-hidden="true"
      >
        <div
          className="absolute top-0 left-0 right-0"
          style={{
            height: `${clampedTop}px`,
            backgroundColor: `rgba(2, 6, 23, ${dimAlpha})`,
          }}
        />
        <div
          className="absolute left-0 right-0"
          style={{
            top: `${clampedTop}px`,
            height: `${bandHeight}px`,
            borderTop: `2px solid ${edgeColor}`,
            borderBottom: `2px solid ${edgeColor}`,
            backgroundColor: fillTint,
          }}
        />
        <div
          className="absolute left-0 right-0 bottom-0"
          style={{
            top: `${clampedTop + bandHeight}px`,
            backgroundColor: `rgba(2, 6, 23, ${dimAlpha})`,
          }}
        />
      </div>

      {/* Accessible floating micro-toolbar for Keyboard & Touch users */}
      <div
        role="region"
        aria-label="Reading Focus Ruler Controls"
        className="fixed bottom-20 md:bottom-4 left-1/2 -translate-x-1/2 z-[45] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-lg text-xs font-semibold"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <span className="text-[11px] font-bold px-1 whitespace-nowrap">Focus Ruler</span>
        <button
          type="button"
          onClick={() =>
            updatePreferences({
              focusRulerMode: preferences.focusRulerMode === 'cursor' ? 'keyboard' : 'cursor',
            })
          }
          className="h-7 px-2 rounded-lg border flex items-center gap-1 cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--qm-surface)',
            borderColor: 'var(--qm-border)',
          }}
          title="Switch between Mouse Follow and Keyboard Pinned Mode"
          aria-label={`Ruler mode: ${preferences.focusRulerMode}. Click to switch.`}
        >
          {preferences.focusRulerMode === 'cursor' ? (
            <>
              <MousePointer className="w-3.5 h-3.5" />
              <span>Follow</span>
            </>
          ) : (
            <>
              <KeyboardIcon className="w-3.5 h-3.5" />
              <span>Keys</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => moveFocusRulerBy(-5)}
          className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
          style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          aria-label="Move reading ruler up"
          title="Move up (Alt+Up)"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => moveFocusRulerBy(5)}
          className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
          style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          aria-label="Move reading ruler down"
          title="Move down (Alt+Down)"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={toggleFocusRuler}
          className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer"
          style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          aria-label="Turn off reading focus ruler"
          title="Close Focus Ruler (Alt+R)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </>
  );
};
