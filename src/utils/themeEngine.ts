export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeScheduleConfig {
  enabled: boolean;
  lightStart: string; // HH:MM (24h), e.g. '07:00'
  darkStart: string;  // HH:MM (24h), e.g. '19:00'
}

export interface ThemeTokenPalette {
  canvas: string;
  surface: string;
  surfaceSubtle: string;
  surfaceHover: string;
  border: string;
  borderSubtle: string;
  borderStrong: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  success: string;
  warning: string;
  danger: string;
}

/**
 * Independently balanced Light Mode and Dark Mode semantic palettes.
 * Light Mode is bright, crisp, and visibility-first (no pure-white flattening).
 * Dark Mode avoids harsh pure black (#000) and blinding neon glow.
 */
export const QOL_THEME_PALETTES: Record<'light' | 'dark', ThemeTokenPalette> = {
  light: {
    canvas: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceSubtle: '#F1F5F9',
    surfaceHover: '#E2E8F0',
    border: '#CBD5E1',
    borderSubtle: '#E2E8F0',
    borderStrong: '#64748B',
    ink: '#0F172A',
    inkSecondary: '#334155',
    inkMuted: '#475569',
    accent: '#2563EB',
    accentHover: '#1D4ED8',
    accentInk: '#FFFFFF',
    success: '#15803D',
    warning: '#B45309',
    danger: '#B91C1C',
  },
  dark: {
    canvas: '#0B1120',
    surface: '#111827',
    surfaceSubtle: '#1E293B',
    surfaceHover: '#293548',
    border: '#293548',
    borderSubtle: '#1E293B',
    borderStrong: '#64748B',
    ink: '#F8FAFC',
    inkSecondary: '#CBD5E1',
    inkMuted: '#94A3B8',
    accent: '#6366F1',
    accentHover: '#818CF8',
    accentInk: '#FFFFFF',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#F87171',
  },
};

export function parseClockMinutes(hhmm: string | null | undefined, fallbackMinutes: number): number {
  if (!hhmm || typeof hhmm !== 'string') return fallbackMinutes;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return fallbackMinutes;
  }
  return hours * 60 + minutes;
}

/**
 * Resolves whether the current view polarity is 'light' or 'dark'.
 * When scheduled switching is active, schedule takes precedence over static preference
 * while allowing clean wrap-around windows (e.g. Light 07:00 -> Dark 19:00).
 */
export function resolveEffectiveThemePolarity(params: {
  theme: ThemeMode;
  systemPrefersDark: boolean;
  schedule?: ThemeScheduleConfig;
  now?: Date;
}): 'light' | 'dark' {
  const { theme, systemPrefersDark, schedule, now = new Date() } = params;

  if (schedule?.enabled) {
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const lightStartMins = parseClockMinutes(schedule.lightStart, 7 * 60);
    const darkStartMins = parseClockMinutes(schedule.darkStart, 19 * 60);

    if (lightStartMins < darkStartMins) {
      // Standard daytime light window (e.g., 07:00 .. 18:59 -> light; 19:00 .. 06:59 -> dark)
      return currentMins >= lightStartMins && currentMins < darkStartMins ? 'light' : 'dark';
    }
    if (lightStartMins > darkStartMins) {
      // Inverted window (e.g., Dark 08:00 .. 17:59 -> dark; Light 18:00 .. 07:59 -> light)
      return currentMins >= darkStartMins && currentMins < lightStartMins ? 'dark' : 'light';
    }
  }

  if (theme === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return theme === 'dark' ? 'dark' : 'light';
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function computeRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = computeRelativeLuminance(foregroundHex);
  const l2 = computeRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function normalizeHexColor(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function computeAccessibleAccentInk(accentHex: string): '#FFFFFF' | '#0F172A' {
  const normalized = normalizeHexColor(accentHex);
  if (!normalized) return '#FFFFFF';
  const whiteContrast = computeContrastRatio('#FFFFFF', normalized);
  const slateContrast = computeContrastRatio('#0F172A', normalized);
  return slateContrast > whiteContrast ? '#0F172A' : '#FFFFFF';
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  ).toLowerCase();
}

/**
 * Adjusts a custom accent color when used as text foreground so it meets >= 4.5:1
 * WCAG AA contrast against the active theme surface (#FFFFFF in light mode, #111827 in dark mode).
 */
export function computeAccessibleAccentText(accentHex: string, isDark: boolean): string {
  const normalized = normalizeHexColor(accentHex);
  if (!normalized) return isDark ? '#818CF8' : '#4338CA';
  const bg = isDark ? '#111827' : '#FFFFFF';
  if (computeContrastRatio(normalized, bg) >= 4.5) {
    return normalized;
  }

  const [r, g, b] = hexToRgb(normalized);
  const target = isDark ? 255 : 0;
  let best = normalized;
  for (let step = 1; step <= 20; step++) {
    const t = step / 20;
    const candidate = rgbToHex(
      r + (target - r) * t,
      g + (target - g) * t,
      b + (target - b) * t
    );
    best = candidate;
    if (computeContrastRatio(candidate, bg) >= 4.55) {
      return candidate;
    }
  }
  return best;
}

