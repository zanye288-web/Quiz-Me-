import React from 'react';
import { Check, LayoutTemplate, Type } from 'lucide-react';
import { DesignSystemMeta } from '../context/ThemeContext';
import { computeAccessibleAccentInk } from '../utils/themeEngine';

interface ThemeSystemPreviewCardProps {
  meta: DesignSystemMeta;
  isSelected: boolean;
  onSelect: () => void;
  compact?: boolean;
}

export const ThemeSystemPreviewCard: React.FC<ThemeSystemPreviewCardProps> = ({
  meta,
  isSelected,
  onSelect,
  compact = false,
}) => {
  const [canvasBg, cardBg, primaryTextOrAccent, accentColor] = meta.previewSwatches;

  const isLightSurface =
    meta.id === 'notion' || meta.id === 'stripe' || meta.id === 'editorial_luxury';

  const cardRadiusClass =
    meta.recommendedRadius === '3xl'
      ? 'rounded-2xl'
      : meta.recommendedRadius === '2xl'
      ? 'rounded-xl'
      : meta.recommendedRadius === 'xl'
      ? 'rounded-lg'
      : 'rounded-md';

  const headlineFontStyle: React.CSSProperties =
    meta.id === 'editorial_luxury'
      ? { fontFamily: "'Playfair Display', Georgia, serif" }
      : meta.id === 'notion'
      ? { fontFamily: "'Lora', Georgia, serif" }
      : meta.id === 'futuristic_cyber'
      ? { fontFamily: "'Space Grotesk', sans-serif" }
      : meta.id === 'framer' || meta.id === 'linear'
      ? { fontFamily: "'Sora', sans-serif" }
      : { fontFamily: "'Outfit', sans-serif" };

  const borderStyle = isLightSurface
    ? '1px solid rgba(15, 23, 42, 0.12)'
    : '1px solid rgba(255, 255, 255, 0.14)';

  const hasSidebarInPreview =
    meta.navMode === 'rail' ||
    meta.navMode === 'document' ||
    meta.navMode === 'structured_rail' ||
    meta.navMode === 'cyber_hud';

  const ctaBg = meta.id === 'vercel' ? '#0070F3' : accentColor;
  const ctaInk = computeAccessibleAccentInk(ctaBg);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative w-full h-full text-left flex flex-col justify-between overflow-hidden transition-all duration-200 cursor-pointer border ${
        compact ? 'p-2.5 rounded-xl gap-2' : 'p-3.5 rounded-2xl gap-3'
      } ${isSelected ? 'shadow-md' : 'hover:shadow-sm'}`}
      style={{
        backgroundColor: isSelected
          ? 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-card))'
          : 'var(--qm-card)',
        borderColor: isSelected ? 'var(--qm-primary)' : 'var(--qm-border)',
        borderWidth: isSelected ? '2px' : '1px',
        color: 'var(--qm-text)',
      }}
    >
      {/* Miniature Architectural Wireframe Canvas */}
      <div
        className={`w-full overflow-hidden relative flex flex-col ${cardRadiusClass} ${
          compact ? 'h-20' : 'h-28'
        }`}
        style={{
          backgroundColor: canvasBg,
          border: borderStyle,
        }}
      >
        {/* Mini Top Chrome */}
        <div
          className={`flex items-center justify-between px-2 py-1 shrink-0 ${
            meta.navMode === 'floating_pill' ? 'mx-2 mt-1.5 rounded-full' : ''
          }`}
          style={{
            backgroundColor: cardBg,
            borderBottom: meta.navMode === 'floating_pill' ? borderStyle : borderStyle,
            border: meta.navMode === 'floating_pill' ? borderStyle : undefined,
          }}
        >
          <div className="flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: accentColor }}
            />
            <span
              className="h-1.5 w-7 rounded-xs opacity-70"
              style={{
                backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC',
              }}
            />
          </div>
          <div className="flex items-center gap-1">
            {meta.navMode === 'topbar' || meta.navMode === 'floating_pill' || meta.navMode === 'editorial' ? (
              <>
                <span
                  className="h-1.5 w-4 rounded-xs opacity-45"
                  style={{ backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC' }}
                />
                <span
                  className="h-1.5 w-4 rounded-xs opacity-45"
                  style={{ backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC' }}
                />
              </>
            ) : null}
            <span
              className="h-2.5 w-5 rounded-xs"
              style={{ backgroundColor: accentColor }}
            />
          </div>
        </div>

        {/* Mini Workspace Body */}
        <div className="flex-1 flex min-h-0 p-1.5 gap-1.5">
          {hasSidebarInPreview && (
            <div
              className={`w-7 shrink-0 p-1 flex flex-col gap-1 ${cardRadiusClass}`}
              style={{
                backgroundColor: cardBg,
                border: borderStyle,
              }}
            >
              <span
                className="h-1.5 w-full rounded-xs"
                style={{ backgroundColor: accentColor }}
              />
              <span
                className="h-1.5 w-4/5 rounded-xs opacity-30"
                style={{ backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC' }}
              />
              <span
                className="h-1.5 w-3/4 rounded-xs opacity-20"
                style={{ backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC' }}
              />
            </div>
          )}

          {/* Mini Content Cards & Typography Specimen */}
          <div className="flex-1 flex flex-col justify-between gap-1 min-w-0">
            <div
              className={`px-2 py-1.5 flex items-center justify-between gap-1 ${cardRadiusClass}`}
              style={{
                backgroundColor: cardBg,
                border:
                  meta.id === 'futuristic_cyber'
                    ? '1px solid rgba(6, 182, 212, 0.45)'
                    : borderStyle,
                boxShadow:
                  meta.id === 'stripe'
                    ? '0 4px 10px -2px rgba(50, 50, 93, 0.14)'
                    : undefined,
              }}
            >
              <span
                className="text-[11px] font-bold leading-none truncate"
                style={{
                  ...headlineFontStyle,
                  color: isLightSurface ? '#0F172A' : '#F8FAFC',
                }}
              >
                {meta.id === 'editorial_luxury'
                  ? 'Aa Atelier'
                  : meta.id === 'futuristic_cyber'
                  ? 'HUD // 01'
                  : meta.id === 'vercel'
                  ? '▲ Deploy'
                  : 'Aa Specimen'}
              </span>
              <span
                className="px-1.5 py-0.5 text-[8px] font-bold leading-none shrink-0"
                style={{
                  backgroundColor: ctaBg,
                  color: ctaInk,
                  borderRadius: meta.recommendedRadius === 'md' ? '3px' : '999px',
                }}
              >
                CTA
              </span>
            </div>

            {!compact && (
              <div className="grid grid-cols-2 gap-1 flex-1 min-h-0">
                <div
                  className={`p-1.5 flex flex-col justify-between ${cardRadiusClass}`}
                  style={{ backgroundColor: cardBg, border: borderStyle }}
                >
                  <span
                    className="h-1.5 w-8 rounded-xs opacity-50"
                    style={{ backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC' }}
                  />
                  <span
                    className="h-1.5 w-11 rounded-xs opacity-25"
                    style={{ backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC' }}
                  />
                </div>
                <div
                  className={`p-1.5 flex flex-col justify-between ${cardRadiusClass}`}
                  style={{ backgroundColor: cardBg, border: borderStyle }}
                >
                  <span
                    className="h-1.5 w-6 rounded-xs"
                    style={{ backgroundColor: accentColor }}
                  />
                  <span
                    className="h-1.5 w-10 rounded-xs opacity-25"
                    style={{ backgroundColor: isLightSurface ? '#0F172A' : '#F8FAFC' }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Metadata & Swatches Footer */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-mono font-bold shrink-0" style={{ color: 'var(--qm-primary-text)' }}>
              {meta.code}
            </span>
            <span className="text-xs font-extrabold truncate" style={{ color: 'var(--qm-text)' }}>
              {meta.name}
            </span>
          </div>
          {isSelected ? (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold shrink-0"
              style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
            >
              <Check className="w-2.5 h-2.5" />
              Active
            </span>
          ) : (
            <span
              className="px-1.5 py-0.5 rounded-md text-[9px] font-semibold shrink-0 border"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text-secondary)',
              }}
            >
              {meta.badge}
            </span>
          )}
        </div>

        {!compact && (
          <>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
              {meta.tagline}
            </p>
            <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 truncate">
                <LayoutTemplate className="w-3 h-3 text-indigo-500 shrink-0" />
                <span className="truncate">{meta.navLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1 truncate shrink-0">
                <Type className="w-3 h-3 text-emerald-500 shrink-0" />
                <span className="truncate">{meta.typographyLabel.split('+')[0].trim()}</span>
              </span>
            </div>
          </>
        )}

        {/* Palette Swatches */}
        <div className="flex items-center gap-1 pt-0.5">
          {meta.previewSwatches.map((hex, i) => (
            <span
              key={i}
              className="w-3.5 h-1.5 rounded-full border border-slate-300/60 dark:border-slate-700/60"
              style={{ backgroundColor: hex }}
              title={hex}
            />
          ))}
        </div>
      </div>
    </button>
  );
};
