import React from 'react';
import { Check, Maximize2, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { VISUAL_WORLDS, VisualWorldId } from '../utils/visualWorlds';
import { computeAccessibleAccentInk } from '../utils/themeEngine';
import { soundFx } from '../utils/audio';

interface VisualWorldsGalleryProps {
  onOpenFullPreview?: (worldId: VisualWorldId) => void;
  onNotice?: (message: string) => void;
}

export const VisualWorldsGallery: React.FC<VisualWorldsGalleryProps> = ({
  onOpenFullPreview,
  onNotice,
}) => {
  const { activeWorld, setActiveWorld, resolvedTheme } = useTheme();

  return (
    <div
      className="p-5 rounded-3xl border space-y-4 shadow-2xs"
      style={{
        backgroundColor: 'var(--qm-card)',
        borderColor: 'var(--qm-border)',
        color: 'var(--qm-text)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span
            className="text-xs font-black uppercase tracking-wider"
            style={{ color: 'var(--qm-primary-text)' }}
          >
            11 Dual-Mode Visual Worlds
          </span>
          <h3 className="text-base font-black" style={{ color: 'var(--qm-text)' }}>
            Curated Study Environments (Light &amp; Dark Polarities)
          </h3>
          <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
            Every world recalibrates canvas atmosphere, surfaces, typography pairings, and WCAG AA ink contrast automatically.
          </p>
        </div>
        <span
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold shrink-0"
          style={{
            backgroundColor: 'var(--qm-surface)',
            borderColor: 'var(--qm-border)',
            color: 'var(--qm-primary-text)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{VISUAL_WORLDS.length} Worlds Available</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-stretch">
        {VISUAL_WORLDS.map((world) => {
          const isSelected = activeWorld === world.id;
          const pal = resolvedTheme === 'dark' ? world.dark : world.light;
          const btnInk = computeAccessibleAccentInk(pal.button);

          return (
            <div
              key={world.id}
              className="h-full rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all"
              style={{
                backgroundColor: pal.card,
                borderColor: isSelected ? pal.primary : pal.border,
                boxShadow: isSelected ? `0 0 0 2px color-mix(in srgb, ${pal.primary} 28%, transparent)` : undefined,
                color: pal.text,
              }}
            >
              <div className="space-y-2">
                <div
                  className="h-14 rounded-xl p-3 flex items-center justify-between text-white"
                  style={{
                    background:
                      resolvedTheme === 'dark'
                        ? world.heroGradientDark
                        : world.heroGradientLight,
                  }}
                >
                  <span className="text-[11px] font-mono font-bold opacity-95">
                    {world.code} · {world.category}
                  </span>
                  {isSelected && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-bold">
                      <Check className="w-3 h-3" />
                      Active
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-sm font-extrabold" style={{ color: pal.text }}>
                    {world.name}
                  </div>
                  <p className="text-xs mt-0.5 leading-snug" style={{ color: pal.textSecondary }}>
                    {world.tagline}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  {[pal.primary, pal.secondary, pal.tertiary, pal.bg, pal.card].map((hex, i) => (
                    <span
                      key={i}
                      className="w-4 h-4 rounded-full border border-black/20 dark:border-white/20"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: pal.border }}>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playThemeToggle();
                    setActiveWorld(world.id, { animate: true, applyWorldDefaults: true });
                    onNotice?.(`Applied ${world.name} Visual World`);
                  }}
                  className="flex-1 h-9 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  style={{
                    backgroundColor: pal.button,
                    color: btnInk,
                  }}
                >
                  {isSelected ? 'Applied' : 'Apply World'}
                </button>
                {onOpenFullPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onOpenFullPreview(world.id);
                    }}
                    className="w-9 h-9 flex items-center justify-center rounded-xl border text-xs font-bold cursor-pointer shrink-0"
                    style={{
                      backgroundColor: pal.surface,
                      borderColor: pal.border,
                      color: pal.text,
                    }}
                    title={`Preview ${world.name}`}
                    aria-label={`Preview ${world.name}`}
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
