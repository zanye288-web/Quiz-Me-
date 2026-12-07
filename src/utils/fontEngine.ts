import type { FontCollection } from '../types/customizationExport';
import { idbDelete, idbGet, idbPut } from './idbStorage';

export type CustomFontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';

export interface CustomUploadedFont {
  id: string; // e.g. 'custom_1732...'
  name: string;
  familyName: string; // sanitized CSS font-family name
  detectedFamily?: string;
  format: CustomFontFormat;
  dataUrl: string;
  sizeBytes: number;
  uploadedAt: string;
  isFavourite?: boolean;
  collectionId?: string | null;
  lastUsedAt?: string | null;
}

export type TextAlignmentChoice = 'left' | 'justify' | 'center';

export interface TypographyRoleConfig {
  headingFont: string; // 'inherit' or font id (built-in or custom id)
  displayFont: string; // hero / large titles
  buttonFont: string; // action buttons & nav CTA controls
  questionFont: string;
  answerFont: string;
  notesFont?: string;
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
  notesFont: 'inherit',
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
  isCustom?: boolean;
  config: Partial<TypographyRoleConfig>;
}

export const RECOMMENDED_READABLE_FONT_IDS = [
  'atkinson',
  'lexend',
  'plus_jakarta',
  'lora',
  'merriweather',
  'manrope',
];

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
      notesFont: 'atkinson',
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
      notesFont: 'atkinson',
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
      notesFont: 'lora',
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
      notesFont: 'dm_sans',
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
export const FONT_COLLECTIONS_STORAGE_KEY = 'quizme_font_collections_v1';
export const USER_TYPOGRAPHY_PRESETS_KEY = 'quizme_user_typography_presets_v1';
export const RECENT_FONT_USAGE_KEY = 'quizme_recent_fonts_v1';
export const MAX_CUSTOM_FONT_BYTES = 5 * 1024 * 1024; // 5 MB supported via IndexedDB + localStorage fallback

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
 * Inspects SFNT (`name` table) inside TTF / OTF font binaries to detect the embedded
 * Font Family Name (Name ID 16 or Name ID 1), falling back cleanly to filename.
 */
export function detectFontFamilyNameFromBytes(
  bytes: Uint8Array,
  fallbackFileName: string
): string {
  const fallback = sanitizeFontFamilyIdentifier(fallbackFileName);
  try {
    if (bytes.length < 28) return fallback;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sfntVersion = view.getUint32(0, false);
    const isSfnt =
      sfntVersion === 0x00010000 ||
      sfntVersion === 0x4f54544f || // OTTO
      sfntVersion === 0x74727565; // true
    if (!isSfnt) return fallback;

    const numTables = view.getUint16(4, false);
    let nameOffset = 0;
    let nameLength = 0;
    for (let i = 0; i < numTables; i++) {
      const recOffset = 12 + i * 16;
      if (recOffset + 16 > bytes.length) break;
      const tag = String.fromCharCode(
        bytes[recOffset],
        bytes[recOffset + 1],
        bytes[recOffset + 2],
        bytes[recOffset + 3]
      );
      if (tag === 'name') {
        nameOffset = view.getUint32(recOffset + 8, false);
        nameLength = view.getUint32(recOffset + 12, false);
        break;
      }
    }
    if (!nameOffset || nameOffset + 6 > bytes.length) return fallback;

    const count = view.getUint16(nameOffset + 2, false);
    const stringOffset = nameOffset + view.getUint16(nameOffset + 4, false);

    let preferredFamily = '';
    let basicFamily = '';

    for (let i = 0; i < count; i++) {
      const nrOffset = nameOffset + 6 + i * 12;
      if (nrOffset + 12 > bytes.length || nrOffset > nameOffset + nameLength) break;
      const platformId = view.getUint16(nrOffset, false);
      const nameId = view.getUint16(nrOffset + 6, false);
      const strLen = view.getUint16(nrOffset + 8, false);
      const strOff = view.getUint16(nrOffset + 10, false);
      const start = stringOffset + strOff;
      if ((nameId !== 1 && nameId !== 16) || start + strLen > bytes.length || strLen === 0) {
        continue;
      }

      const slice = bytes.slice(start, start + strLen);
      let decoded = '';
      if (platformId === 3 || platformId === 0) {
        // UTF-16BE
        for (let j = 0; j + 1 < slice.length; j += 2) {
          decoded += String.fromCharCode((slice[j] << 8) | slice[j + 1]);
        }
      } else {
        decoded = new TextDecoder('latin1').decode(slice);
      }
      const cleaned = sanitizeFontFamilyIdentifier(decoded);
      if (!cleaned) continue;
      if (nameId === 16 && !preferredFamily) preferredFamily = cleaned;
      if (nameId === 1 && !basicFamily) basicFamily = cleaned;
    }

    return preferredFamily || basicFamily || fallback;
  } catch {
    return fallback;
  }
}

/**
 * Validates binary magic bytes of TTF / OTF / WOFF / WOFF2 font files so malformed
 * or disguised files are rejected safely before loading into CSS / storage.
 */
export function validateFontBinarySignature(
  bytes: Uint8Array,
  ext: CustomFontFormat
): { valid: boolean; reason?: string } {
  if (!bytes || bytes.length < 16) {
    return { valid: false, reason: 'Font file is empty or truncated.' };
  }
  if (bytes.length > MAX_CUSTOM_FONT_BYTES) {
    return { valid: false, reason: 'Font file exceeds the 5 MB custom font limit.' };
  }

  const b0 = bytes[0];
  const b1 = bytes[1];
  const b2 = bytes[2];
  const b3 = bytes[3];

  if (ext === 'woff') {
    const ok = b0 === 0x77 && b1 === 0x4f && b2 === 0x46 && b3 === 0x46;
    return ok ? { valid: true } : { valid: false, reason: 'Invalid WOFF header signature.' };
  }

  if (ext === 'woff2') {
    const ok = b0 === 0x77 && b1 === 0x4f && b2 === 0x46 && b3 === 0x32;
    return ok ? { valid: true } : { valid: false, reason: 'Invalid WOFF2 header signature.' };
  }

  if (ext === 'otf') {
    const isOtto = b0 === 0x4f && b1 === 0x54 && b2 === 0x54 && b3 === 0x4f;
    const isSfnt = b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00;
    return isOtto || isSfnt
      ? { valid: true }
      : { valid: false, reason: 'Invalid OTF OpenType header signature.' };
  }

  if (ext === 'ttf') {
    const isSfnt = b0 === 0x00 && b1 === 0x01 && b2 === 0x00 && b3 === 0x00;
    const isTrue = b0 === 0x74 && b1 === 0x72 && b2 === 0x75 && b3 === 0x65;
    const isTyp1 = b0 === 0x74 && b1 === 0x79 && b2 === 0x70 && b3 === 0x31;
    return isSfnt || isTrue || isTyp1
      ? { valid: true }
      : { valid: false, reason: 'Invalid TTF TrueType header signature.' };
  }

  return { valid: false, reason: 'Unsupported font file extension.' };
}

export async function saveFontBinaryToIdb(fontId: string, dataUrl: string): Promise<void> {
  await idbPut('fonts', fontId, dataUrl);
}

export async function hydrateCustomFontsFromIdb(
  fonts: CustomUploadedFont[]
): Promise<CustomUploadedFont[]> {
  return Promise.all(
    fonts.map(async (f) => {
      if (f.dataUrl && f.dataUrl.startsWith('data:')) return f;
      const fromIdb = await idbGet<string>('fonts', f.id);
      return fromIdb ? { ...f, dataUrl: fromIdb } : f;
    })
  );
}

export async function deleteFontBinaryFromIdb(fontId: string): Promise<void> {
  await idbDelete('fonts', fontId);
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
        Boolean(f) &&
        typeof f.id === 'string' &&
        typeof f.name === 'string' &&
        typeof f.familyName === 'string' &&
        (typeof f.dataUrl === 'string' || f.storedInIdb === true)
    );
  } catch {
    return [];
  }
}

export function saveCustomFontsList(fonts: CustomUploadedFont[]): { ok: boolean; error?: string } {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(CUSTOM_FONTS_STORAGE_KEY, JSON.stringify(fonts));
      } catch {
        // If dataUrls exceed localStorage quota, persist binary payloads in IDB and keep compact descriptors in localStorage
        const slim = fonts.map((f) => {
          if (f.dataUrl && f.dataUrl.length > 200_000) {
            void idbPut('fonts', f.id, f.dataUrl);
            return { ...f, dataUrl: '', storedInIdb: true };
          }
          return f;
        });
        window.localStorage.setItem(CUSTOM_FONTS_STORAGE_KEY, JSON.stringify(slim));
      }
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
    .filter((f) => typeof f.dataUrl === 'string' && f.dataUrl.startsWith('data:'))
    .map((f) => {
      const safeName = sanitizeFontFamilyIdentifier(f.familyName).replace(/'/g, '');
      const fmt = formatMap[f.format] || 'truetype';
      return `@font-face {\n  font-family: 'QOL-${safeName}';\n  src: url("${f.dataUrl}") format("${fmt}");\n  font-display: swap;\n}`;
    })
    .join('\n\n');

  styleEl.textContent = rules;
}

// ============================================================================
// FONT COLLECTIONS, RECENT USAGE & USER TYPOGRAPHY PRESETS
// ============================================================================
export function loadFontCollections(): FontCollection[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(FONT_COLLECTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFontCollections(collections: FontCollection[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FONT_COLLECTIONS_STORAGE_KEY, JSON.stringify(collections));
    }
  } catch {
    // ignore
  }
}

export function loadUserTypographyPresets(): TypographyReadabilityPreset[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(USER_TYPOGRAPHY_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserTypographyPresets(presets: TypographyReadabilityPreset[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USER_TYPOGRAPHY_PRESETS_KEY, JSON.stringify(presets));
    }
  } catch {
    // ignore
  }
}

export function recordRecentFontUse(fontId: string): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [fontId];
    const raw = window.localStorage.getItem(RECENT_FONT_USAGE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = [fontId, ...list.filter((id) => id !== fontId)].slice(0, 10);
    window.localStorage.setItem(RECENT_FONT_USAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [fontId];
  }
}

export function loadRecentFontIds(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(RECENT_FONT_USAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
