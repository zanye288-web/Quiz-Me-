import React, { useState } from 'react';
import { Check, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { resolveVisualWorld, VisualWorldId } from '../utils/visualWorlds';
import { computeAccessibleAccentInk } from '../utils/themeEngine';
import { soundFx } from '../utils/audio';

interface ThemeFullScreenPreviewModalProps {
  worldId: VisualWorldId | null;
  onClose: () => void;
  onApplied?: (worldName: string) => void;
}

export const ThemeFullScreenPreviewModal: React.FC<ThemeFullScreenPreviewModalProps> = ({
  worldId,
  onClose,
  onApplied,
}) => {
  const { resolvedTheme, setActiveWorld } = useTheme();
  const [previewPolarity, setPreviewPolarity] = useState<'light' | 'dark'>(resolvedTheme);

  if (!worldId) return null;

  const world = resolveVisualWorld(worldId);
  const pal = previewPolarity === 'dark' ? world.dark : world.light;
  const btnInk = computeAccessibleAccentInk(pal.button);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${world.name}`}
    >
      <div
        className="w-full max-w-2xl rounded-3xl border overflow-hidden shadow-2xl"
        style={{
          backgroundColor: pal.bg,
          borderColor: pal.border,
          color: pal.text,
        }}
      >
        <div
          className="p-6 text-white flex items-start justify-between gap-4"
          style={{
            background:
              previewPolarity === 'dark' ? world.heroGradientDark : world.heroGradientLight,
          }}
        >
          <div>
            <div className="text-xs font-mono font-bold opacity-85">
              {world.code} · {world.category}
            </div>
            <h2 className="text-2xl font-black mt-1">{world.name}</h2>
            <p className="text-xs sm:text-sm text-white/90 mt-1">{world.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Close preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold" style={{ color: pal.textSecondary }}>
              Live Polarity Preview
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewPolarity('light')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: world.light.card,
                  borderColor: previewPolarity === 'light' ? world.light.primary : world.light.border,
                  boxShadow: previewPolarity === 'light' ? `0 0 0 2px ${world.light.primary}40` : undefined,
                  color: world.light.text,
                }}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewPolarity('dark')}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: world.dark.card,
                  borderColor: previewPolarity === 'dark' ? world.dark.primary : world.dark.border,
                  boxShadow: previewPolarity === 'dark' ? `0 0 0 2px ${world.dark.primary}40` : undefined,
                  color: world.dark.text,
                }}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <div
            className="p-4 rounded-2xl border space-y-2"
            style={{
              backgroundColor: pal.card,
              borderColor: pal.border,
            }}
          >
            <div className="text-sm font-extrabold" style={{ color: pal.text }}>
              Sample Question Card Surface
            </div>
            <p className="text-xs" style={{ color: pal.textSecondary }}>
              All cards, borders, and typography adapt cleanly with verified foreground contrast.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span
                className="inline-flex items-center h-9 px-3.5 rounded-xl text-xs font-bold"
                style={{ backgroundColor: pal.button, color: btnInk }}
              >
                Primary Action
              </span>
              <span
                className="inline-flex items-center h-9 px-3.5 rounded-xl text-xs font-bold border"
                style={{
                  backgroundColor: pal.surface,
                  borderColor: pal.border,
                  color: pal.text,
                }}
              >
                Secondary Surface
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: pal.surface,
                borderColor: pal.border,
                color: pal.text,
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playThemeToggle();
                setActiveWorld(world.id, {
                  animate: true,
                  applyWorldDefaults: true,
                  targetMode: previewPolarity,
                });
                onApplied?.(world.name);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold cursor-pointer"
              style={{ backgroundColor: pal.button, color: btnInk }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply {world.name}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
