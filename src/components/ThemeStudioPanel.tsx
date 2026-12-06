import React, { useState } from 'react';
import { Palette, RotateCcw, Save, Sliders, Trash2, Undo2 } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  ButtonShapeChoice,
  ColorSlotKey,
  ShadowIntensityChoice,
  SurfaceElevationChoice,
} from '../utils/visualWorlds';
import { soundFx } from '../utils/audio';

interface ThemeStudioPanelProps {
  onNotice?: (message: string) => void;
}

const EDITABLE_SLOTS: Array<{ key: ColorSlotKey; label: string }> = [
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'accent', label: 'Accent' },
  { key: 'bg', label: 'Canvas' },
  { key: 'card', label: 'Card' },
  { key: 'button', label: 'Button' },
  { key: 'text', label: 'Ink Text' },
  { key: 'border', label: 'Border' },
];

export const ThemeStudioPanel: React.FC<ThemeStudioPanelProps> = ({ onNotice }) => {
  const {
    resolvedTheme,
    effectivePalette,
    setWorldColorSlot,
    resetWorldColorOverrides,
    componentStudio,
    updateComponentStudio,
    customThemes,
    activeCustomThemeId,
    saveCustomTheme,
    applyCustomTheme,
    deleteCustomTheme,
    canRestorePreviousTheme,
    restorePreviousThemeSettings,
    resetWorldToDefaults,
  } = useTheme();

  const [remixName, setRemixName] = useState('');

  const handleSaveRemix = (e: React.FormEvent) => {
    e.preventDefault();
    soundFx.playComplete();
    const created = saveCustomTheme(remixName);
    setRemixName('');
    onNotice?.(`Saved custom theme "${created.name}"`);
  };

  return (
    <div
      className="p-5 rounded-3xl border space-y-5 shadow-2xs"
      style={{
        backgroundColor: 'var(--qm-card)',
        borderColor: 'var(--qm-border)',
        color: 'var(--qm-text)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span
            className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
            style={{ color: 'var(--qm-primary-text)' }}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Theme Studio Controls</span>
          </span>
          <h3 className="text-base font-black" style={{ color: 'var(--qm-text)' }}>
            Surface Chemistry, Palette Tokens &amp; Saved Remixes
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canRestorePreviousTheme && (
            <button
              type="button"
              onClick={() => {
                if (restorePreviousThemeSettings()) {
                  soundFx.playClick();
                  onNotice?.('Restored previous theme settings.');
                }
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo Change</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              resetWorldToDefaults();
              onNotice?.('Reset current world tokens to defaults.');
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset World</span>
          </button>
        </div>
      </div>

      {/* Live Color Slot Overrides */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--qm-text-secondary)' }}>
            <Palette className="w-3.5 h-3.5" style={{ color: 'var(--qm-primary)' }} />
            <span>{resolvedTheme === 'dark' ? 'Dark Mode' : 'Light Mode'} Color Slots</span>
          </span>
          <button
            type="button"
            onClick={() => {
              resetWorldColorOverrides(resolvedTheme);
              onNotice?.(`Cleared custom ${resolvedTheme} color overrides.`);
            }}
            className="text-xs font-semibold hover:underline cursor-pointer"
            style={{ color: 'var(--qm-primary-text)' }}
          >
            Reset colors
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {EDITABLE_SLOTS.map(({ key, label }) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
              }}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold truncate" style={{ color: 'var(--qm-text)' }}>
                  {label}
                </div>
                <div className="text-[10px] font-mono uppercase" style={{ color: 'var(--qm-text-muted)' }}>
                  {effectivePalette[key]}
                </div>
              </div>
              <input
                type="color"
                value={effectivePalette[key]}
                onChange={(e) => setWorldColorSlot(resolvedTheme, key, e.target.value)}
                className="w-7 h-7 rounded-lg border cursor-pointer bg-transparent p-0 shrink-0"
                style={{ borderColor: 'var(--qm-border)' }}
                aria-label={`${label} color`}
              />
            </label>
          ))}
        </div>
      </div>

      {/* Component Studio Dials */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 text-xs">
          <span className="font-bold block" style={{ color: 'var(--qm-text-secondary)' }}>Button Shape</span>
          <select
            value={componentStudio.buttonShape}
            onChange={(e) =>
              updateComponentStudio({ buttonShape: e.target.value as ButtonShapeChoice })
            }
            className="w-full h-9 px-3 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <option value="rounded">Rounded</option>
            <option value="pill">Pill</option>
            <option value="sharp">Sharp</option>
            <option value="tactile3d">Tactile 3D</option>
            <option value="comic">Comic Ink</option>
            <option value="chamfered">Chamfered</option>
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-bold block" style={{ color: 'var(--qm-text-secondary)' }}>Surface Elevation</span>
          <select
            value={componentStudio.surfaceElevation}
            onChange={(e) =>
              updateComponentStudio({ surfaceElevation: e.target.value as SurfaceElevationChoice })
            }
            className="w-full h-9 px-3 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <option value="flat">Flat</option>
            <option value="lifted">Lifted</option>
            <option value="floating">Floating</option>
            <option value="layered">Layered</option>
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-bold block" style={{ color: 'var(--qm-text-secondary)' }}>Shadow Depth</span>
          <select
            value={componentStudio.shadowIntensity}
            onChange={(e) =>
              updateComponentStudio({ shadowIntensity: e.target.value as ShadowIntensityChoice })
            }
            className="w-full h-9 px-3 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <option value="none">None</option>
            <option value="soft">Soft</option>
            <option value="crisp">Crisp</option>
            <option value="deep">Deep</option>
          </select>
        </label>
      </div>

      {/* Save & Load Custom Themes */}
      <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--qm-border)' }}>
        <form onSubmit={handleSaveRemix} className="flex flex-wrap sm:flex-nowrap gap-2">
          <input
            type="text"
            value={remixName}
            onChange={(e) => setRemixName(e.target.value)}
            placeholder="Name your custom theme remix..."
            className="flex-1 min-w-0 h-9 px-3 rounded-xl border text-xs"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--qm-button)',
              color: 'var(--qm-button-ink)',
            }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Remix</span>
          </button>
        </form>

        {customThemes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {customThemes.map((ct) => (
              <div
                key={ct.id}
                className="inline-flex items-center gap-2 h-8 px-3 rounded-xl border text-xs font-semibold"
                style={
                  activeCustomThemeId === ct.id
                    ? {
                        borderColor: 'var(--qm-primary)',
                        backgroundColor: 'color-mix(in srgb, var(--qm-primary) 14%, var(--qm-card))',
                        color: 'var(--qm-primary-text)',
                      }
                    : {
                        borderColor: 'var(--qm-border)',
                        backgroundColor: 'var(--qm-surface)',
                        color: 'var(--qm-text)',
                      }
                }
              >
                <button
                  type="button"
                  onClick={() => {
                    applyCustomTheme(ct.id);
                    onNotice?.(`Applied custom theme "${ct.name}"`);
                  }}
                  className="hover:underline cursor-pointer"
                >
                  {ct.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteCustomTheme(ct.id)}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                  aria-label={`Delete ${ct.name}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
