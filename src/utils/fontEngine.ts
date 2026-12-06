export type CustomFontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';

export interface CustomUploadedFont {
  id: string; // e.g. 'custom_1732...'
  name: string;
  familyName: string; // sanitized CSS font-family name
  format: CustomFontFormat;
  dataUrl: string;
  sizeBytes: number;
  uploadedAt: string;
}

export type TextAlignmentChoice = 'left' | 'justify' | 'center';

export interface TypographyRoleConfig {
  headingFont: string; // 'inherit' or font id (built-in or custom id)
  displayFont: string; // hero / large titles
  buttonFont: string; // action buttons & nav CTA controls
  questionFont: string;
  answerFont: string;
  mathFont: string;
  codeFont: string;
  dashboardFont: string;
  exportFont: string;
  fontSizePx: number; // 14 .. 20
  fontWeight: number; // 400 | 500 | 600 | 700
  lineHeight: number; // 1.35 .. 1.9
  letterSpacingEm: number; // -0.02 .. 0.08
  textAlign: TextAlignmentChoice;
  paragraphSpacingRem: number; // 0.5 .. 1.25
}

export const DEFAULT_TYPOGRAPHY_CONFIG: TypographyRoleConfig = {
  headingFont: 'inherit',
  displayFont: 'inherit',
  buttonFont: 'inherit',
  questionFont: 'inherit',
  answerFont: 'inherit',
  mathFont: 'stix',
  codeFont: 'mono',
  dashboardFont: 'inherit',
  exportFont: 'inherit',
  fontSizePx: 16,
  fontWeight: 450,
  lineHeight: 1.55,
  letterSpacingEm: 0,
  textAlign: 'left',
  paragraphSpacingRem: 0.75,
};

export interface TypographyReadabilityPreset {
  id: string;
  name: string;
  description: string;
  appFont: string;
  config: Partial<TypographyRoleConfig>;
}

export const TYPOGRAPHY_READABILITY_PRESETS: TypographyReadabilityPreset[] = [
  {
    id: 'balanced_default',
    name: 'Balanced Default',
    description: 'Clean Inter sans-serif with 16px size and comfortable 1.55 line height.',
    appFont: 'inter',
    config: { ...DEFAULT_TYPOGRAPHY_CONFIG },
  },
  {
    id: 'dyslexia_comfort',
    name: 'Dyslexia Reading Aid',
    description: 'Atkinson Hyperlegible, generous 17px size, wider tracking and airy spacing.',
    appFont: 'atkinson',
    config: {
      headingFont: 'lexend',
      questionFont: 'atkinson',
      answerFont: 'atkinson',
      fontSizePx: 17,
      fontWeight: 450,
      lineHeight: 1.75,
      letterSpacingEm: 0.03,
      paragraphSpacingRem: 1.0,
      textAlign: 'left',
    },
  },
  {
    id: 'low_vision_high_clarity',
    name: 'Low-Vision Clarity',
    description: '19px crisp Atkinson typography, stronger medium weight, open leading.',
    appFont: 'atkinson',
    config: {
      headingFont: 'atkinson',
      questionFont: 'atkinson',
      answerFont: 'atkinson',
      fontSizePx: 19,
      fontWeight: 500,
      lineHeight: 1.8,
      letterSpacingEm: 0.025,
      paragraphSpacingRem: 1.05,
      textAlign: 'left',
    },
  },
  {
    id: 'editorial_scholar',
    name: 'Editorial & Textbook',
    description: 'Merriweather serif questions with Manrope UI controls for deep long-form study.',
    appFont: 'manrope',
    config: {
      headingFont: 'lora',
      questionFont: 'merriweather',
      answerFont: 'manrope',
      fontSizePx: 16,
      fontWeight: 400,
      lineHeight: 1.65,
      letterSpacingEm: 0,
      paragraphSpacingRem: 0.9,
      textAlign: 'left',
    },
  },
  {
    id: 'compact_technical',
    name: 'Compact Technical',
    description: 'Space Grotesk + IBM Plex Mono engineered for STEM & dense review tables.',
    appFont: 'dm_sans',
    config: {
      headingFont: 'space',
      questionFont: 'dm_sans',
      answerFont: 'dm_sans',
      codeFont: 'ibm_plex_mono',
      fontSizePx: 15,
      fontWeight: 450,
      lineHeight: 1.48,
      letterSpacingEm: -0.005,
      paragraphSpacingRem: 0.65,
      textAlign: 'left',
    },
  },
];

export const CUSTOM_FONTS_STORAGE_KEY = 'quizme_custom_fonts_v1';
export const TYPOGRAPHY_CONFIG_STORAGE_KEY = 'quizme_typography_config_v1';
export const MAX_CUSTOM_FONT_BYTES = 2.5 * 1024 * 1024; // 2.5 MB limit to protect localStorage

export function sanitizeFontFamilyIdentifier(raw: string): string {
  const cleaned = raw
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9 _-]/g, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return cleaned || 'CustomUploadedFont';
}

export function extractFontExtension(fileName: string): CustomFontFormat | null {
  const match = fileName.trim().toLowerCase().match(/\.(ttf|otf|woff|woff2)$/);
  if (!match) return null;
  return match[1] as CustomFontFormat;
}

/**
 * Validates binary magic bytes of TTF / OTF / WOFF / WOFF2 font files so malformed
 * or disguised files are rejected safely before loading into CSS / localStorage.
 */
export function validateFontBinarySignature(
  bytes: Uint8Array,
  ext: CustomFontFormat
): { valid: boolean; reason?: string } {
  if (!bytes || bytes.length < 16) {
    return { valid: false, reason: 'Font file is empty or truncated.' };
  }
  if (bytes.length > MAX_CUSTOM_FONT_BYTES) {
    return { valid: false, reason: 'Font file exceeds the 2.5 MB browser storage limit.' };
  }

  const b0 = bytes[0];
  const b1 = bytes[1];
  const b2 = bytes[2];
  const b3 = bytes[3];

  if (ext === 'woff') {
    // 'wOFF' = 0x77 0x4F 0x46 0x46
    const ok = b0 === 0x77 && b1 === 0x4f && b2 === 0x46 && b3 === 0x46;
    return ok ? { valid: true } : { valid: false, reason: 'Invalid WOFF header signature.' };
  }

  if (ext === 'woff2') {
    // 'wOF2' = 0x77 0x4F 0x46 0x32
    const ok = b0 === 0x77 && b1 === 0x4f && b2 === 0x46 && b3 === 0x32;
    return ok ? { valid: true } : { valid: false, reason: 'Invalid WOFF2 header signature.' };
  }

  if (ext === 'otf') {
    // 'OTTO' = 0x4F 0x54 0x54 0x4F or TrueType sfnt (0x00 0x01 0x00 0x00)
    const isOtto = b0 === 0x4f && b1 === 0x54 && b2 === 0x54 && b3 === 0x4f;
    const isSfnt = b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00;
    return isOtto || isSfnt
      ? { valid: true }
      : { valid: false, reason: 'Invalid OTF OpenType header signature.' };
  }

  if (ext === 'ttf') {
    // 0x00 0x01 0x00 0x00 or 'true' (0x74 0x72 0x75 0x65) or 'typ1' (0x74 0x79 0x70 0x31)
    const isSfnt = b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00;
    const isTrue = b0 === 0x74 && b1 === 0x72 && b2 === 0x75 && b3 === 0x65;
    const isTyp1 = b0 === 0x74 && b1 === 0x79 && b2 === 0x70 && b3 === 0x31;
    return isSfnt || isTrue || isTyp1
      ? { valid: true }
      : { valid: false, reason: 'Invalid TTF TrueType header signature.' };
  }

  return { valid: false, reason: 'Unsupported font file extension.' };
}

export function loadSavedCustomFonts(): CustomUploadedFont[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(CUSTOM_FONTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is CustomUploadedFont =>
        f &&
        typeof f.id === 'string' &&
        typeof f.name === 'string' &&
        typeof f.familyName === 'string' &&
        typeof f.dataUrl === 'string' &&
        f.dataUrl.startsWith('data:')
    );
  } catch {
    return [];
  }
}

export function saveCustomFontsList(fonts: CustomUploadedFont[]): { ok: boolean; error?: string } {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CUSTOM_FONTS_STORAGE_KEY, JSON.stringify(fonts));
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Browser storage is full. Remove an older uploaded font or upload a smaller WOFF2 file.',
    };
  }
}

export function registerCustomFontsInDocument(fonts: CustomUploadedFont[]): void {
  if (typeof document === 'undefined') return;
  const styleId = 'qol-custom-uploaded-fonts-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  const formatMap: Record<CustomFontFormat, string> = {
    ttf: 'truetype',
    otf: 'opentype',
    woff: 'woff',
    woff2: 'woff2',
  };

  const rules = fonts
    .filter((f) => f.dataUrl.startsWith('data:'))
    .map((f) => {
      const safeName = sanitizeFontFamilyIdentifier(f.familyName).replace(/'/g, '');
      const fmt = formatMap[f.format] || 'truetype';
      return `@font-face {\n  font-family: 'QOL-${safeName}';\n  src: url("${f.dataUrl}") format("${fmt}");\n  font-display: swap;\n}`;
    })
    .join('\n\n');

  styleEl.textContent = rules;
}
