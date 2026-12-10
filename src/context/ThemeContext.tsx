import React, { createContext, useContext, useEffect, useState } from 'react';
import { soundFx } from '../utils/audio';
import {
  startCardDecorationEngine,
  reshuffleCardDecorations,
} from '../utils/cardDecorationEngine';
import {
  RTX_GLOW_STORAGE_KEYS,
  computeNextGlowToggle,
  computeNextRtxToggle,
  loadInitialRtxGlowState,
  resolveEffectiveRtxGlowFlags,
} from '../utils/rtxGlowDefaults';
import {
  isPerformanceModeActive,
  setPerformanceModeActive,
} from '../utils/deviceOptimization';
import {
  computeAccessibleAccentInk,
  computeAccessibleAccentText,
  normalizeHexColor,
  resolveEffectiveThemePolarity,
  ThemeScheduleConfig,
} from '../utils/themeEngine';
import {
  CustomUploadedFont,
  DEFAULT_TYPOGRAPHY_CONFIG,
  deleteFontBinaryFromIdb,
  detectFontFamilyNameFromBytes,
  extractFontExtension,
  hydrateCustomFontsFromIdb,
  loadSavedCustomFonts,
  recordRecentFontUse,
  registerCustomFontsInDocument,
  sanitizeFontFamilyIdentifier,
  saveCustomFontsList,
  saveFontBinaryToIdb,
  TYPOGRAPHY_CONFIG_STORAGE_KEY,
  TYPOGRAPHY_READABILITY_PRESETS,
  TypographyRoleConfig,
  validateFontBinarySignature,
} from '../utils/fontEngine';

import {
  BackgroundPatternChoice,
  ButtonShapeChoice,
  ColorSlotKey,
  ComponentStudioConfig,
  CustomThemeProfile,
  DEFAULT_COMPONENT_STUDIO,
  DEFAULT_GRADIENT_CONFIG,
  GradientConfig,
  IconStyleChoice,
  MascotPlacementChoice,
  NavLayoutChoice,
  ShadowIntensityChoice,
  SurfaceElevationChoice,
  VISUAL_WORLDS,
  VisualWorldDefinition,
  VisualWorldId,
  WorldColorPalette,
  computeWorldCssVariables,
  resolveEffectivePalette,
  resolveVisualWorld,
  resolveWorldFromLegacy,
} from '../utils/visualWorlds';

export type {
  BackgroundPatternChoice,
  ButtonShapeChoice,
  ColorSlotKey,
  ComponentStudioConfig,
  CustomThemeProfile,
  GradientConfig,
  IconStyleChoice,
  MascotPlacementChoice,
  NavLayoutChoice,
  ShadowIntensityChoice,
  SurfaceElevationChoice,
  VisualWorldDefinition,
  VisualWorldId,
  WorldColorPalette,
};

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentColor =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'cyan'
  | 'violet'
  | 'slate'
  | 'ruby'
  | 'sapphire'
  | 'teal'
  | 'sunset'
  | 'midnight_gold';
export type BuiltInFontChoice =
  | 'sans'
  | 'inter'
  | 'plus_jakarta'
  | 'roboto'
  | 'poppins'
  | 'nunito'
  | 'manrope'
  | 'outfit'
  | 'montserrat'
  | 'open_sans'
  | 'lato'
  | 'source_sans'
  | 'dm_sans'
  | 'merriweather'
  | 'serif'
  | 'fraunces'
  | 'lora'
  | 'mono'
  | 'ibm_plex_mono'
  | 'rounded'
  | 'lexend'
  | 'space'
  | 'fredoka'
  | 'sora'
  | 'caveat'
  | 'atkinson';
export type FontFamilyChoice = BuiltInFontChoice | (string & {});
export type CardCornerRadius = '3xl' | '2xl' | 'xl' | 'md';
export type UiDensity = 'comfortable' | 'compact';
export type QuestionLayoutStyle = 'stacked' | 'split' | 'focus';
export type UiStyleMode =
  | 'default'
  | '3d'
  | 'modern'
  | 'legacy'
  | 'playful'
  | 'neobrutalism'
  | 'cyber_hud'
  | 'minimalist'
  | 'soft_clay';

export type DesignSystemThemeId =
  | 'linear'
  | 'notion'
  | 'vercel'
  | 'stripe'
  | 'framer'
  | 'editorial_luxury'
  | 'futuristic_cyber';

export type DesignSystemNavMode =
  | 'rail'
  | 'document'
  | 'topbar'
  | 'structured_rail'
  | 'floating_pill'
  | 'editorial'
  | 'cyber_hud';

export interface DesignSystemMeta {
  id: DesignSystemThemeId;
  code: string;
  name: string;
  inspiration: string;
  tagline: string;
  badge: string;
  navMode: DesignSystemNavMode;
  navLabel: string;
  typographyLabel: string;
  recommendedMode: 'light' | 'dark';
  recommendedAccent: AccentColor;
  recommendedFont: FontFamilyChoice;
  recommendedRadius: CardCornerRadius;
  recommendedStyle: UiStyleMode;
  recommendedMotion: AnimationStyle;
  previewSwatches: [string, string, string, string];
}

export const DESIGN_SYSTEM_THEMES: DesignSystemMeta[] = [
  {
    id: 'linear',
    code: 'THEME A',
    name: 'Linear Precision',
    inspiration: 'Linear-inspired product craft',
    tagline: 'Minimalist obsidian surfaces, 1px hairline borders, crisp precision sans & compact workspace rail.',
    badge: 'Precision Dark',
    navMode: 'rail',
    navLabel: 'Precision Left Rail',
    typographyLabel: 'Sora + JetBrains Mono',
    recommendedMode: 'dark',
    recommendedAccent: 'indigo',
    recommendedFont: 'sora',
    recommendedRadius: 'xl',
    recommendedStyle: 'minimalist',
    recommendedMotion: 'snappy',
    previewSwatches: ['#0B0D12', '#12151E', '#5E6AD2', '#E2E8F0'],
  },
  {
    id: 'notion',
    code: 'THEME B',
    name: 'Notion Document',
    inspiration: 'Notion-inspired calm workspace',
    tagline: 'Content-first paper canvas, calm warm dividers, readable Lora & sans rhythm with document outline.',
    badge: 'Content Workspace',
    navMode: 'document',
    navLabel: 'Document Outline Sidebar',
    typographyLabel: 'Lora + System Sans',
    recommendedMode: 'light',
    recommendedAccent: 'slate',
    recommendedFont: 'sans',
    recommendedRadius: 'xl',
    recommendedStyle: 'minimalist',
    recommendedMotion: 'smooth',
    previewSwatches: ['#FFFFFF', '#F7F6F3', '#37352F', '#2EAADC'],
  },
  {
    id: 'vercel',
    code: 'THEME C',
    name: 'Vercel Monochrome',
    inspiration: 'Vercel-inspired developer clarity',
    tagline: 'Stark monochromatic high contrast, sharp geometric cards, structural hairlines & clean topbar nav.',
    badge: 'Developer Sharp',
    navMode: 'topbar',
    navLabel: 'Full-Bleed Topbar',
    typographyLabel: 'Plus Jakarta + JetBrains Mono',
    recommendedMode: 'dark',
    recommendedAccent: 'slate',
    recommendedFont: 'sans',
    recommendedRadius: 'md',
    recommendedStyle: 'minimalist',
    recommendedMotion: 'snappy',
    previewSwatches: ['#000000', '#0A0A0A', '#FFFFFF', '#0070F3'],
  },
  {
    id: 'stripe',
    code: 'THEME D',
    name: 'Stripe SaaS Slate',
    inspiration: 'Stripe-inspired financial craft',
    tagline: 'Refined slate-ice surfaces, deep navy ink, signature multi-layered shadows & electric blurple CTAs.',
    badge: 'SaaS Standard',
    navMode: 'structured_rail',
    navLabel: 'Structured SaaS Rail',
    typographyLabel: 'Outfit + Tabular Sans',
    recommendedMode: 'light',
    recommendedAccent: 'indigo',
    recommendedFont: 'outfit',
    recommendedRadius: '2xl',
    recommendedStyle: 'modern',
    recommendedMotion: 'smooth',
    previewSwatches: ['#F6F9FC', '#FFFFFF', '#0A2540', '#635BFF'],
  },
  {
    id: 'framer',
    code: 'THEME E',
    name: 'Framer Kinetic',
    inspiration: 'Framer-inspired expressive studio',
    tagline: 'Bold display headings, vibrant cobalt-to-crimson accents, bouncy springs & floating pill navigation.',
    badge: 'Expressive Bold',
    navMode: 'floating_pill',
    navLabel: 'Floating Pill Header',
    typographyLabel: 'Sora Display Bold',
    recommendedMode: 'dark',
    recommendedAccent: 'cyan',
    recommendedFont: 'sora',
    recommendedRadius: '3xl',
    recommendedStyle: 'modern',
    recommendedMotion: 'bouncy',
    previewSwatches: ['#09090D', '#13131A', '#0055FF', '#FF3366'],
  },
  {
    id: 'editorial_luxury',
    code: 'THEME F',
    name: 'Editorial Luxury',
    inspiration: 'Bespoke print & gallery craft',
    tagline: 'Warm gallery ivory, Playfair & Fraunces editorial serif pairings, champagne hairlines & generous air.',
    badge: 'Luxury Print',
    navMode: 'editorial',
    navLabel: 'Gallery Editorial Header',
    typographyLabel: 'Playfair Display + Lora',
    recommendedMode: 'light',
    recommendedAccent: 'amber',
    recommendedFont: 'serif',
    recommendedRadius: 'md',
    recommendedStyle: 'legacy',
    recommendedMotion: 'smooth',
    previewSwatches: ['#FAF8F4', '#FFFFFF', '#1E1B18', '#9A7B4F'],
  },
  {
    id: 'futuristic_cyber',
    code: 'THEME G',
    name: 'Futuristic Cyber HUD',
    inspiration: 'Precision telemetry interface',
    tagline: 'Deep obsidian tactical HUD, controlled cyan & amber instruments, Space Grotesk & chamfered panels.',
    badge: 'Tactical HUD',
    navMode: 'cyber_hud',
    navLabel: 'Cyber Command Rail',
    typographyLabel: 'Space Grotesk + Mono',
    recommendedMode: 'dark',
    recommendedAccent: 'cyan',
    recommendedFont: 'space',
    recommendedRadius: 'md',
    recommendedStyle: 'cyber_hud',
    recommendedMotion: 'snappy',
    previewSwatches: ['#060913', '#0B1120', '#06B6D4', '#F59E0B'],
  },
];

export function resolveDesignSystemMeta(id: string | null | undefined): DesignSystemMeta {
  return DESIGN_SYSTEM_THEMES.find((t) => t.id === id) || DESIGN_SYSTEM_THEMES[3];
}

export type UiThemeId =
  | 'comic_pop'
  | 'sunset_manga'
  | 'cyber_arcade'
  | 'emerald_academy'
  | 'royal_amethyst'
  | 'paper_ink'
  | 'cyberpunk_neon'
  | 'nordic_frost'
  | 'solar_flare'
  | 'tokyo_midnight'
  | 'monochrome_minimal'
  | 'cosmic_nebula'
  | 'forest_moss'
  | 'dracula_dark';

export interface UiThemeCatalogItem {
  id: UiThemeId;
  name: string;
  tagline: string;
  emoji: string;
  badge: string;
  swatchGradient: string;
  recommendedMode: 'light' | 'dark';
  recommendedAccent: AccentColor;
}

export const UI_THEME_CATALOG: UiThemeCatalogItem[] = [
  {
    id: 'comic_pop',
    name: 'Comic Pop Studio',
    tagline: 'Royal Blue & Electric Indigo command deck with Ben-Day halftone dots & crisp ink borders.',
    emoji: '⚡',
    badge: 'Classic Pop',
    swatchGradient: 'from-blue-600 via-indigo-600 to-violet-600',
    recommendedMode: 'light',
    recommendedAccent: 'indigo',
  },
  {
    id: 'sunset_manga',
    name: 'Sunset Manga Action',
    tagline: 'Fiery Coral-Rose, Crimson & Amber Gold action panels with warm speed-stripe energy.',
    emoji: '🔥',
    badge: 'Action Pop',
    swatchGradient: 'from-rose-600 via-orange-500 to-amber-400',
    recommendedMode: 'light',
    recommendedAccent: 'rose',
  },
  {
    id: 'cyber_arcade',
    name: 'Cyber Neon Arcade',
    tagline: 'Electric Cyan & Neon Emerald championship arena with high-contrast midnight surfaces.',
    emoji: '🕹️',
    badge: 'Esports Neon',
    swatchGradient: 'from-cyan-500 via-sky-600 to-indigo-700',
    recommendedMode: 'dark',
    recommendedAccent: 'cyan',
  },
  {
    id: 'emerald_academy',
    name: 'Emerald Botanical Lab',
    tagline: 'Official Ivy-League Emerald & Teal scientific blueprint theme with crisp mint clarity.',
    emoji: '🌿',
    badge: 'STEM Official',
    swatchGradient: 'from-emerald-600 via-teal-600 to-cyan-600',
    recommendedMode: 'light',
    recommendedAccent: 'emerald',
  },
  {
    id: 'royal_amethyst',
    name: 'Royal Amethyst Velvet',
    tagline: 'Regal Purple, Fuchsia & Championship Gold tournament deck with diamond-weave textures.',
    emoji: '👑',
    badge: 'Prestige',
    swatchGradient: 'from-purple-600 via-fuchsia-600 to-pink-600',
    recommendedMode: 'dark',
    recommendedAccent: 'violet',
  },
  {
    id: 'paper_ink',
    name: 'Sunday Ink & Paper',
    tagline: 'Warm vintage editorial newsprint canvas with crisp black ink frames.',
    emoji: '📰',
    badge: 'Editorial Print',
    swatchGradient: 'from-amber-600 via-slate-700 to-slate-900',
    recommendedMode: 'light',
    recommendedAccent: 'amber',
  },
  {
    id: 'cyberpunk_neon',
    name: 'Cyberpunk 2077 Night',
    tagline: 'High-voltage electric amber, toxic yellow and hot cyan with midnight matrix gridlines.',
    emoji: '⚡',
    badge: 'High Voltage',
    swatchGradient: 'from-amber-400 via-yellow-500 to-cyan-400',
    recommendedMode: 'dark',
    recommendedAccent: 'amber',
  },
  {
    id: 'nordic_frost',
    name: 'Nordic Polar Frost',
    tagline: 'Glacial crystalline cyan, arctic starlight whites and deep fjord twilight surfaces.',
    emoji: '❄️',
    badge: 'Glacial Calm',
    swatchGradient: 'from-cyan-400 via-sky-500 to-blue-700',
    recommendedMode: 'light',
    recommendedAccent: 'cyan',
  },
  {
    id: 'solar_flare',
    name: 'Solar Flare Plasma',
    tagline: 'Blazing supernova orange, solar gold corona and molten obsidian core panels.',
    emoji: '☀️',
    badge: 'Supernova',
    swatchGradient: 'from-orange-500 via-amber-500 to-rose-600',
    recommendedMode: 'dark',
    recommendedAccent: 'amber',
  },
  {
    id: 'tokyo_midnight',
    name: 'Tokyo Midnight Neon',
    tagline: 'Shinjuku rain, glowing magenta-pink kanji neon, and deep midnight indigo shadows.',
    emoji: '🌸',
    badge: 'Synthwave',
    swatchGradient: 'from-pink-500 via-purple-600 to-indigo-800',
    recommendedMode: 'dark',
    recommendedAccent: 'violet',
  },
  {
    id: 'monochrome_minimal',
    name: 'Swiss Bauhaus Mono',
    tagline: 'High-precision stark black & pure white architectural drafting with slate crosshairs.',
    emoji: '📐',
    badge: 'Bauhaus Focus',
    swatchGradient: 'from-slate-900 via-slate-700 to-slate-400',
    recommendedMode: 'light',
    recommendedAccent: 'slate',
  },
  {
    id: 'cosmic_nebula',
    name: 'Cosmic Deep Nebula',
    tagline: 'Interstellar deep space purple, starlight cyan wisps and iridescent planetary halos.',
    emoji: '🌌',
    badge: 'Deep Space',
    swatchGradient: 'from-purple-700 via-indigo-700 to-cyan-500',
    recommendedMode: 'dark',
    recommendedAccent: 'violet',
  },
  {
    id: 'forest_moss',
    name: 'Earthy Forest Moss',
    tagline: 'Deep evergreen pine, moss lichen greens and warm autumnal gold bark accents.',
    emoji: '🌲',
    badge: 'Zen Nature',
    swatchGradient: 'from-emerald-700 via-green-600 to-lime-500',
    recommendedMode: 'light',
    recommendedAccent: 'emerald',
  },
  {
    id: 'dracula_dark',
    name: 'Gothic Dracula Velvet',
    tagline: 'Vampiric dark charcoal, rich orchid purple, and blood ruby highlight accents.',
    emoji: '🦇',
    badge: 'Gothic Luxury',
    swatchGradient: 'from-purple-900 via-slate-900 to-rose-700',
    recommendedMode: 'dark',
    recommendedAccent: 'rose',
  },
];

export interface UiStyleCatalogItem {
  id: UiStyleMode;
  name: string;
  tagline: string;
  badge: string;
}

export const UI_STYLE_CATALOG: UiStyleCatalogItem[] = [
  {
    id: 'default',
    name: 'Default',
    tagline: 'Balanced academic clarity with crisp borders and smooth responsive elevation.',
    badge: 'Standard',
  },
  {
    id: '3d',
    name: '3D Tactile',
    tagline: 'Deep isometric 3D bevels, physical push-button ledges, and layered spatial depth.',
    badge: '3D Depth',
  },
  {
    id: 'neobrutalism',
    name: 'Neo-Brutalism Pop',
    tagline: 'Bold 3px solid black ink borders, hard unblurred drop-shadows, and punchy pop geometry.',
    badge: 'Retro Pop',
  },
  {
    id: 'cyber_hud',
    name: 'Cyber Tactical HUD',
    tagline: 'Futuristic sci-fi terminal styling with cyan glowing borders, corner bracket markers & telemetry.',
    badge: 'Sci-Fi HUD',
  },
  {
    id: 'modern',
    name: 'Modern Glass',
    tagline: 'Sleek translucent glassmorphism, hairline specular edges, and ultra-clean hierarchy.',
    badge: 'Sleek Glass',
  },
  {
    id: 'soft_clay',
    name: 'Soft Claymorphism',
    tagline: 'Tactile pillowy clay cards with dual-depth soft ambient highlights and organic curves.',
    badge: 'Soft Clay',
  },
  {
    id: 'minimalist',
    name: 'Architectural Minimal',
    tagline: 'Pure distraction-free flat styling with hairline borders, zero bottom lips & airy whitespace.',
    badge: 'Pure Clean',
  },
  {
    id: 'legacy',
    name: 'Legacy Classic',
    tagline: 'Timeless scholarly textbook layout with structured square-edge panels and zero distractions.',
    badge: 'Classic',
  },
  {
    id: 'playful',
    name: 'Playful Arcade',
    tagline: 'Gamified bubbly geometry, bold tactile outlines, and energetic spring physics.',
    badge: 'Fun',
  },
];

export interface FontCatalogItem {
  id: BuiltInFontChoice;
  name: string;
  category: 'sans' | 'serif' | 'mono' | 'accessible' | 'display';
  style: string;
  sample: string;
  cssFamily: string;
  badge?: string;
}

export const FONT_CATALOG: FontCatalogItem[] = [
  {
    id: 'sans',
    name: 'Default System Font',
    category: 'sans',
    style: 'Standard Native Sans-Serif',
    sample: 'The quick brown fox jumps over the lazy dog',
    cssFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    badge: 'Default',
  },
  {
    id: 'inter',
    name: 'Inter',
    category: 'sans',
    style: 'Linear & Modern SaaS UI Sans',
    sample: 'Clean geometry, tall x-height & razor-sharp legibility',
    cssFamily: "'Inter', system-ui, sans-serif",
    badge: 'UI Standard',
  },
  {
    id: 'plus_jakarta',
    name: 'Plus Jakarta Sans',
    category: 'sans',
    style: 'Contemporary Studio & Editorial Sans',
    sample: 'Balanced geometric warmth built for crisp product interfaces',
    cssFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    badge: 'Atelier',
  },
  {
    id: 'atkinson',
    name: 'Atkinson Hyperlegible',
    category: 'accessible',
    style: 'Low-Vision & Dyslexia Accessibility',
    sample: 'Distinct letterforms: 0O, 1lI, 8B for zero ambiguity',
    cssFamily: "'Atkinson Hyperlegible', sans-serif",
    badge: 'Accessible',
  },
  {
    id: 'lexend',
    name: 'Lexend Reading',
    category: 'accessible',
    style: 'Dyslexia-Friendly & Reading Fluency',
    sample: 'Designed to reduce visual stress & boost reading speed',
    cssFamily: "'Lexend', sans-serif",
    badge: 'Reading Aid',
  },
  {
    id: 'dm_sans',
    name: 'DM Sans',
    category: 'sans',
    style: 'Balanced Geometric Product Sans',
    sample: 'Crisp analytical clarity for structured assessments',
    cssFamily: "'DM Sans', system-ui, sans-serif",
  },
  {
    id: 'manrope',
    name: 'Manrope',
    category: 'sans',
    style: 'Clean Modernist Semi-Condensed Sans',
    sample: 'Precision data readouts and study flashcards',
    cssFamily: "'Manrope', system-ui, sans-serif",
  },
  {
    id: 'roboto',
    name: 'Roboto',
    category: 'sans',
    style: 'Neutral Android & Web Clarity Sans',
    sample: 'Friendly mechanical rhythm with open curves',
    cssFamily: "'Roboto', system-ui, sans-serif",
  },
  {
    id: 'open_sans',
    name: 'Open Sans',
    category: 'sans',
    style: 'Humanist High-Legibility Sans',
    sample: 'Comfortable reading across paragraphs and exam prompts',
    cssFamily: "'Open Sans', system-ui, sans-serif",
  },
  {
    id: 'lato',
    name: 'Lato',
    category: 'sans',
    style: 'Warm Humanist Business & Study Sans',
    sample: 'Balanced warmth with serious academic structure',
    cssFamily: "'Lato', system-ui, sans-serif",
  },
  {
    id: 'source_sans',
    name: 'Source Sans 3',
    category: 'sans',
    style: 'Open Source Editorial UI Sans',
    sample: 'Engineered for long-form comprehension on screen',
    cssFamily: "'Source Sans 3', system-ui, sans-serif",
  },
  {
    id: 'poppins',
    name: 'Poppins',
    category: 'sans',
    style: 'Crisp Circular Geometric Sans',
    sample: 'Clean circles and bold contemporary headings',
    cssFamily: "'Poppins', system-ui, sans-serif",
  },
  {
    id: 'nunito',
    name: 'Nunito',
    category: 'sans',
    style: 'Soft Rounded Friendly Sans',
    sample: 'Gentle terminals designed for relaxed daily practice',
    cssFamily: "'Nunito', system-ui, sans-serif",
  },
  {
    id: 'montserrat',
    name: 'Montserrat',
    category: 'sans',
    style: 'Architectural Urban Geometric Sans',
    sample: 'Distinctive display headings and title banners',
    cssFamily: "'Montserrat', system-ui, sans-serif",
  },
  {
    id: 'outfit',
    name: 'Outfit Geometric',
    category: 'sans',
    style: 'Modern Display Geometric',
    sample: 'Crisp geometric proportions for modern screens',
    cssFamily: "'Outfit', sans-serif",
  },
  {
    id: 'sora',
    name: 'Sora Precision',
    category: 'sans',
    style: 'Contemporary UI & Sharp Clarity',
    sample: 'High-velocity active recall & conceptual mastery',
    cssFamily: "'Sora', sans-serif",
  },
  {
    id: 'space',
    name: 'Space Grotesk',
    category: 'sans',
    style: 'STEM & Technical Neo-Grotesk',
    sample: 'Quantum entanglement & algorithmic complexity',
    cssFamily: "'Space Grotesk', sans-serif",
    badge: 'STEM',
  },
  {
    id: 'merriweather',
    name: 'Merriweather',
    category: 'serif',
    style: 'On-Screen Academic & Exam Serif',
    sample: 'Engineered for effortless reading in essays & prose',
    cssFamily: "'Merriweather', Georgia, serif",
    badge: 'Book Serif',
  },
  {
    id: 'lora',
    name: 'Lora Textbook',
    category: 'serif',
    style: 'Classic Book & Essay Serif',
    sample: 'Long-form scholarly reading with warm brush curves',
    cssFamily: "'Lora', serif",
    badge: 'Bookish',
  },
  {
    id: 'serif',
    name: 'Playfair Display',
    category: 'serif',
    style: 'Academic Editorial Serif',
    sample: 'Classical inquiry, history & literary analysis',
    cssFamily: "'Playfair Display', serif",
  },
  {
    id: 'fraunces',
    name: 'Fraunces Display',
    category: 'serif',
    style: 'Expressive Storybook & Observatory Serif',
    sample: 'Warm sculpted optical serifs with soft organic charm',
    cssFamily: "'Fraunces', Georgia, serif",
    badge: 'Storybook',
  },
  {
    id: 'mono',
    name: 'JetBrains Mono',
    category: 'mono',
    style: 'Developer & Code Monospace',
    sample: 'const mastery = await evaluate(answer);',
    cssFamily: "'JetBrains Mono', monospace",
    badge: 'Code',
  },
  {
    id: 'ibm_plex_mono',
    name: 'IBM Plex Mono',
    category: 'mono',
    style: 'Technical & Mathematical Monospace',
    sample: 'f(x) = sum(w_i * x_i) + bias;',
    cssFamily: "'IBM Plex Mono', monospace",
    badge: 'STEM Code',
  },
  {
    id: 'fredoka',
    name: 'Fredoka Gamified',
    category: 'display',
    style: 'Bubbly Rounded Arcade Display',
    sample: 'Streak unlocked! +50 Bonus XP earned!',
    cssFamily: "'Fredoka', sans-serif",
    badge: 'Playful',
  },
  {
    id: 'rounded',
    name: 'Quicksand Rounded',
    category: 'display',
    style: 'Friendly & Soft Geometric',
    sample: 'Warm and welcoming typography for relaxed study',
    cssFamily: "'Quicksand', sans-serif",
  },
  {
    id: 'caveat',
    name: 'Patrick Hand',
    category: 'display',
    style: 'Handwritten Study Notebook',
    sample: 'Feels like your favorite handwritten study flashcards!',
    cssFamily: "'Patrick Hand', cursive",
    badge: 'Notebook',
  },
];

export function resolveFontCssFamily(
  fontId: string | null | undefined,
  customFonts: CustomUploadedFont[] = [],
  fallbackCss = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
): string {
  if (!fontId || fontId === 'inherit') return fallbackCss;
  if (fontId === 'stix') return "'STIX Two Text', 'Cambria Math', Georgia, serif";
  const builtIn = FONT_CATALOG.find((f) => f.id === fontId);
  if (builtIn) return builtIn.cssFamily;
  const custom = customFonts.find((cf) => cf.id === fontId);
  if (custom) {
    const safeName = sanitizeFontFamilyIdentifier(custom.familyName).replace(/'/g, '');
    return `'QOL-${safeName}', system-ui, sans-serif`;
  }
  return fallbackCss;
}

export interface AccentConfigItem {
  id: AccentColor;
  name: string;
  subtitle: string;
  primaryHex: string;
  gradient: string;
  badgeBg: string;
  badgeText: string;
  activeBtn: string;
  activeText: string;
  ring: string;
  lightBg: string;
  border: string;
  glow: string;
}

export const ACCENT_PALETTES: Record<AccentColor, AccentConfigItem> = {
  indigo: {
    id: 'indigo',
    name: 'Electric Indigo',
    subtitle: 'Modern Academic & Clean Logic',
    primaryHex: '#6366f1',
    gradient: 'from-indigo-600 to-violet-600',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-950/60',
    badgeText: 'text-indigo-600 dark:text-indigo-400',
    activeBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/20',
    activeText: 'text-indigo-600 dark:text-indigo-400',
    ring: 'focus:ring-indigo-500',
    lightBg: 'bg-indigo-50/70 dark:bg-indigo-950/30',
    border: 'border-indigo-200 dark:border-indigo-800',
    glow: 'rgba(99, 102, 241, 0.25)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Forest',
    subtitle: 'Growth, Focus & Vitality',
    primaryHex: '#10b981',
    gradient: 'from-emerald-600 to-teal-600',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    badgeText: 'text-emerald-600 dark:text-emerald-400',
    activeBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20',
    activeText: 'text-emerald-600 dark:text-emerald-400',
    ring: 'focus:ring-emerald-500',
    lightBg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    border: 'border-emerald-200 dark:border-emerald-800',
    glow: 'rgba(16, 185, 129, 0.25)',
  },
  amber: {
    id: 'amber',
    name: 'Amber Cyberpunk',
    subtitle: 'Warm Energy & High-Velocity',
    primaryHex: '#f59e0b',
    gradient: 'from-amber-500 to-orange-500',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/60',
    badgeText: 'text-amber-600 dark:text-amber-400',
    activeBtn: 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20',
    activeText: 'text-amber-600 dark:text-amber-400',
    ring: 'focus:ring-amber-500',
    lightBg: 'bg-amber-50/70 dark:bg-amber-950/30',
    border: 'border-amber-200 dark:border-amber-800',
    glow: 'rgba(245, 158, 11, 0.25)',
  },
  rose: {
    id: 'rose',
    name: 'Rose Bloom',
    subtitle: 'Vibrant, Warm & Creative',
    primaryHex: '#f43f5e',
    gradient: 'from-rose-500 to-pink-600',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/60',
    badgeText: 'text-rose-600 dark:text-rose-400',
    activeBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-500/20',
    activeText: 'text-rose-600 dark:text-rose-400',
    ring: 'focus:ring-rose-500',
    lightBg: 'bg-rose-50/70 dark:bg-rose-950/30',
    border: 'border-rose-200 dark:border-rose-800',
    glow: 'rgba(244, 63, 94, 0.25)',
  },
  cyan: {
    id: 'cyan',
    name: 'Cyan Deep Ocean',
    subtitle: 'Crisp Technology & Exploration',
    primaryHex: '#06b6d4',
    gradient: 'from-cyan-500 to-blue-600',
    badgeBg: 'bg-cyan-50 dark:bg-cyan-950/60',
    badgeText: 'text-cyan-600 dark:text-cyan-400',
    activeBtn: 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-cyan-500/20',
    activeText: 'text-cyan-600 dark:text-cyan-400',
    ring: 'focus:ring-cyan-500',
    lightBg: 'bg-cyan-50/70 dark:bg-cyan-950/30',
    border: 'border-cyan-200 dark:border-cyan-800',
    glow: 'rgba(6, 182, 212, 0.25)',
  },
  violet: {
    id: 'violet',
    name: 'Violet Nebula',
    subtitle: 'Deep Mystery & Intellectual Insight',
    primaryHex: '#8b5cf6',
    gradient: 'from-violet-600 to-purple-600',
    badgeBg: 'bg-violet-50 dark:bg-violet-950/60',
    badgeText: 'text-violet-600 dark:text-violet-400',
    activeBtn: 'bg-violet-600 hover:bg-violet-700 text-white shadow-violet-500/20',
    activeText: 'text-violet-600 dark:text-violet-400',
    ring: 'focus:ring-violet-500',
    lightBg: 'bg-violet-50/70 dark:bg-violet-950/30',
    border: 'border-violet-200 dark:border-violet-800',
    glow: 'rgba(139, 92, 246, 0.25)',
  },
  slate: {
    id: 'slate',
    name: 'Slate Minimalist',
    subtitle: 'Monochrome High-Precision Focus',
    primaryHex: '#475569',
    gradient: 'from-slate-700 to-slate-900',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-800 dark:text-slate-200',
    activeBtn: 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-slate-200 text-white dark:text-slate-900 shadow-slate-500/20',
    activeText: 'text-slate-900 dark:text-slate-100',
    ring: 'focus:ring-slate-500',
    lightBg: 'bg-slate-100/70 dark:bg-slate-800/40',
    border: 'border-slate-300 dark:border-slate-700',
    glow: 'rgba(71, 85, 105, 0.25)',
  },
  ruby: {
    id: 'ruby',
    name: 'Ruby Crimson',
    subtitle: 'High-Energy Passion & Bold Focus',
    primaryHex: '#e11d48',
    gradient: 'from-rose-600 to-red-600',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/60',
    badgeText: 'text-rose-600 dark:text-rose-400',
    activeBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-500/20',
    activeText: 'text-rose-600 dark:text-rose-400',
    ring: 'focus:ring-rose-500',
    lightBg: 'bg-rose-50/70 dark:bg-rose-950/30',
    border: 'border-rose-200 dark:border-rose-800',
    glow: 'rgba(225, 29, 72, 0.25)',
  },
  sapphire: {
    id: 'sapphire',
    name: 'Sapphire Royal',
    subtitle: 'Deep Scholarly Authority & Trust',
    primaryHex: '#2563eb',
    gradient: 'from-blue-600 to-indigo-700',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/60',
    badgeText: 'text-blue-600 dark:text-blue-400',
    activeBtn: 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20',
    activeText: 'text-blue-600 dark:text-blue-400',
    ring: 'focus:ring-blue-500',
    lightBg: 'bg-blue-50/70 dark:bg-blue-950/30',
    border: 'border-blue-200 dark:border-blue-800',
    glow: 'rgba(37, 99, 235, 0.25)',
  },
  teal: {
    id: 'teal',
    name: 'Teal Lagoon',
    subtitle: 'Balanced Serenity & Clarity',
    primaryHex: '#0d9488',
    gradient: 'from-teal-600 to-emerald-700',
    badgeBg: 'bg-teal-50 dark:bg-teal-950/60',
    badgeText: 'text-teal-600 dark:text-teal-400',
    activeBtn: 'bg-teal-600 hover:bg-teal-700 text-white shadow-teal-500/20',
    activeText: 'text-teal-600 dark:text-teal-400',
    ring: 'focus:ring-teal-500',
    lightBg: 'bg-teal-50/70 dark:bg-teal-950/30',
    border: 'border-teal-200 dark:border-teal-800',
    glow: 'rgba(13, 148, 136, 0.25)',
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset Coral',
    subtitle: 'Warm Creative Inspiration',
    primaryHex: '#f97316',
    gradient: 'from-orange-500 to-pink-600',
    badgeBg: 'bg-orange-50 dark:bg-orange-950/60',
    badgeText: 'text-orange-600 dark:text-orange-400',
    activeBtn: 'bg-orange-500 hover:bg-orange-600 text-white shadow-orange-500/20',
    activeText: 'text-orange-600 dark:text-orange-400',
    ring: 'focus:ring-orange-500',
    lightBg: 'bg-orange-50/70 dark:bg-orange-950/30',
    border: 'border-orange-200 dark:border-orange-800',
    glow: 'rgba(249, 115, 22, 0.25)',
  },
  midnight_gold: {
    id: 'midnight_gold',
    name: 'Midnight Gold Prestige',
    subtitle: 'Luxury Championship & Distinction',
    primaryHex: '#d97706',
    gradient: 'from-amber-600 to-yellow-600',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/60',
    badgeText: 'text-amber-600 dark:text-amber-400',
    activeBtn: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-500/20',
    activeText: 'text-amber-600 dark:text-amber-400',
    ring: 'focus:ring-amber-500',
    lightBg: 'bg-amber-50/70 dark:bg-amber-950/30',
    border: 'border-amber-200 dark:border-amber-800',
    glow: 'rgba(217, 119, 6, 0.25)',
  },
};

export interface ThemePreset {
  id: string;
  name: string;
  tagline: string;
  icon: string;
  theme: ThemeMode;
  accent: AccentColor;
  fontFamily: FontFamilyChoice;
  uiDensity: UiDensity;
  cardRadius: CardCornerRadius;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'preset_indigo_modern',
    name: 'Modern Studio',
    tagline: 'Crisp light layout with electric indigo accents and clean sans-serif typography.',
    icon: '⚡',
    theme: 'light',
    accent: 'indigo',
    fontFamily: 'sans',
    uiDensity: 'comfortable',
    cardRadius: '3xl',
  },
  {
    id: 'preset_emerald_academy',
    name: 'Emerald Academy',
    tagline: 'Scholarly atmosphere with emerald highlights and editorial serif headings.',
    icon: '🌿',
    theme: 'light',
    accent: 'emerald',
    fontFamily: 'serif',
    uiDensity: 'comfortable',
    cardRadius: '2xl',
  },
  {
    id: 'preset_midnight_cyber',
    name: 'Midnight Cyber',
    tagline: 'High-contrast dark mode, vibrant amber accents, and technical monospace code styling.',
    icon: '🕶️',
    theme: 'dark',
    accent: 'amber',
    fontFamily: 'mono',
    uiDensity: 'compact',
    cardRadius: 'md',
  },
  {
    id: 'preset_rose_bloom',
    name: 'Rose Playful',
    tagline: 'Warm rounded typography, friendly rose tones, and rounded card styling.',
    icon: '🌸',
    theme: 'light',
    accent: 'rose',
    fontFamily: 'rounded',
    uiDensity: 'comfortable',
    cardRadius: '3xl',
  },
  {
    id: 'preset_ocean_explorer',
    name: 'Ocean Scholar',
    tagline: 'Deep cyan ocean tones paired with modern Outfit geometry.',
    icon: '🌊',
    theme: 'light',
    accent: 'cyan',
    fontFamily: 'outfit',
    uiDensity: 'comfortable',
    cardRadius: '2xl',
  },
  {
    id: 'preset_violet_nebula',
    name: 'Nebula Pro',
    tagline: 'Deep dark twilight palette with glowing violet highlights.',
    icon: '🔮',
    theme: 'dark',
    accent: 'violet',
    fontFamily: 'sans',
    uiDensity: 'comfortable',
    cardRadius: '3xl',
  },
  {
    id: 'preset_monochrome_slate',
    name: 'Monochrome Strict',
    tagline: 'Distraction-free high-density monochromatic palette for pure focus.',
    icon: '♟️',
    theme: 'light',
    accent: 'slate',
    fontFamily: 'sans',
    uiDensity: 'compact',
    cardRadius: 'xl',
  },
];

export type AnimationStyle = 'bouncy' | 'smooth' | 'snappy' | 'minimal';
export type AnimationIntensity = 'subtle' | 'normal' | 'extra';
export type GraphicsQualityMode = 'simple' | 'medium' | 'performance' | 'ultra';
export type ParticlePresetType =
  | 'constellation'
  | 'fireflies'
  | 'bubbles'
  | 'scholar_sparks'
  | 'sakura'
  | 'snowfall';
export type ParticleDensityType = 'low' | 'medium' | 'high';
export type ParticleSpeedType = 'slow' | 'normal' | 'fast';

export interface GraphicsModeMeta {
  id: GraphicsQualityMode;
  name: string;
  shortName: string;
  tagline: string;
  badge: string;
  icon: string;
  specs: string[];
}

export const GRAPHICS_MODE_CATALOG: GraphicsModeMeta[] = [
  {
    id: 'simple',
    name: 'Simple Mode',
    shortName: 'Simple',
    tagline: 'Clean, distraction-free flat surfaces with zero particles or heavy blur for maximum battery life.',
    badge: 'Eco / Battery',
    icon: '🌿',
    specs: ['0 Particles', 'Flat Crisp Surfaces', 'Minimal GPU Load'],
  },
  {
    id: 'medium',
    name: 'Medium Balanced',
    shortName: 'Medium',
    tagline: 'Balanced frosted glass, smooth transitions, and medium ambient particles for everyday study.',
    badge: 'Balanced',
    icon: '⚖️',
    specs: ['Balanced Glass', 'Medium Particles', 'Smooth 60 FPS'],
  },
  {
    id: 'performance',
    name: 'Performance 120Hz',
    shortName: 'Performance',
    tagline: 'Esports-grade 120FPS responsiveness with hyper-snappy physics and low-latency GPU compositing.',
    badge: '120 FPS Speed',
    icon: '⚡',
    specs: ['Hyper-Snappy Physics', 'Zero Blur Latency', 'High-FPS Frame Pacing'],
  },
  {
    id: 'ultra',
    name: 'Ultra RTX Mode',
    shortName: 'Ultra RTX',
    tagline: 'Full ray-traced cursor illumination, specular glass reflections, volumetric bloom & rich particles.',
    badge: 'RTX ON',
    icon: '💎',
    specs: ['RTX Dynamic Lighting', 'Specular Glass & Bloom', 'High-Density Interactive FX'],
  },
];

function safeGetStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Ignore storage access errors in cross-origin iframes or private mode
  }
  return null;
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage write errors in cross-origin iframes or private mode
  }
}

export interface ParticlePresetMeta {
  id: ParticlePresetType;
  name: string;
  tagline: string;
  icon: string;
  badge: string;
}

export const PARTICLE_PRESET_CATALOG: ParticlePresetMeta[] = [
  {
    id: 'constellation',
    name: 'Cosmic Constellation',
    tagline: 'Starlight nodes linked by dynamic neural lines that react to your cursor.',
    icon: '✨',
    badge: 'Default FX',
  },
  {
    id: 'fireflies',
    name: 'Golden Fireflies',
    tagline: 'Warm, softly pulsing bioluminescent orbs drifting across your study space.',
    icon: '萤',
    badge: 'Cozy Glow',
  },
  {
    id: 'bubbles',
    name: 'Playful Bubbles',
    tagline: 'Iridescent floating bubbles that pop and scatter when clicked.',
    icon: '🫧',
    badge: 'All Ages Fun',
  },
  {
    id: 'scholar_sparks',
    name: 'Scholarly Runes & Sparks',
    tagline: 'Floating quiz glyphs (?, ★, ⚡, π, ∑, 💡) celebrating curiosity.',
    icon: '⚡',
    badge: 'Brain Gym',
  },
  {
    id: 'sakura',
    name: 'Sakura Blossom Drift',
    tagline: 'Gentle cherry blossom petals carried on a calm spring breeze.',
    icon: '🌸',
    badge: 'Zen Focus',
  },
  {
    id: 'snowfall',
    name: 'Aurora Crystal Snow',
    tagline: 'Crisp winter starflakes drifting softly through twilight air.',
    icon: '❄️',
    badge: 'Chill',
  },
];

export const ANIMATION_STYLE_CATALOG: {
  id: AnimationStyle;
  name: string;
  tagline: string;
  icon: string;
  badge: string;
}[] = [
  {
    id: 'bouncy',
    name: 'Playful Bouncy Spring',
    tagline: 'Elastic spring physics, tactile button squish & lively overshoot pops.',
    icon: '🏀',
    badge: 'Gamified Default',
  },
  {
    id: 'smooth',
    name: 'Silky Smooth & Fluid',
    tagline: 'Velvety quintic easing with graceful glides and zero overshoot.',
    icon: '🌊',
    badge: 'Editorial',
  },
  {
    id: 'snappy',
    name: 'Hyper-Snappy Arcade',
    tagline: 'Instant high-velocity micro-pops engineered for speed runners.',
    icon: '⚡',
    badge: 'Esports / Fast',
  },
  {
    id: 'minimal',
    name: 'Minimal / No Motion',
    tagline: 'Disables spring transitions and floating loops for pure stillness.',
    icon: '🧘',
    badge: 'Vestibular Safe',
  },
];

interface ThemeContextType {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  themeScheduleEnabled: boolean;
  setThemeScheduleEnabled: (val: boolean) => void;
  themeScheduleLightStart: string;
  setThemeScheduleLightStart: (hhmm: string) => void;
  themeScheduleDarkStart: string;
  setThemeScheduleDarkStart: (hhmm: string) => void;
  applyCloudThemeSettings: (savedSettings: Record<string, any> | null | undefined) => void;
  accent: AccentColor;
  setAccent: (accent: AccentColor) => void;
  fontFamily: FontFamilyChoice;
  setFontFamily: (font: FontFamilyChoice) => void;
  customFonts: CustomUploadedFont[];
  importCustomFont: (file: File) => Promise<{ ok: boolean; font?: CustomUploadedFont; error?: string }>;
  removeCustomFont: (fontId: string) => void;
  renameCustomFont: (fontId: string, newName: string) => void;
  toggleFavouriteCustomFont: (fontId: string) => void;
  assignCustomFontCollection: (fontId: string, collectionId: string | null) => void;
  typographyConfig: TypographyRoleConfig;
  updateTypographyConfig: (patch: Partial<TypographyRoleConfig>) => void;
  applyTypographyPreset: (presetId: string) => void;
  resetTypographyDefaults: () => void;
  uiStyle: UiStyleMode;
  setUiStyle: (style: UiStyleMode) => void;
  uiTheme: UiThemeId;
  setUiTheme: (themeId: UiThemeId) => void;
  designSystem: DesignSystemThemeId;
  setDesignSystem: (id: DesignSystemThemeId) => void;
  currentDesignSystemMeta: DesignSystemMeta;
  uiDensity: UiDensity;
  setUiDensity: (density: UiDensity) => void;
  cardRadius: CardCornerRadius;
  setCardRadius: (radius: CardCornerRadius) => void;
  highContrast: boolean;
  setHighContrast: (val: boolean) => void;
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
  animationStyle: AnimationStyle;
  setAnimationStyle: (style: AnimationStyle) => void;
  animationIntensity: AnimationIntensity;
  setAnimationIntensity: (intensity: AnimationIntensity) => void;
  buttonBounceEnabled: boolean;
  setButtonBounceEnabled: (val: boolean) => void;
  cardHoverLiftEnabled: boolean;
  setCardHoverLiftEnabled: (val: boolean) => void;
  cardDecorationsEnabled: boolean;
  setCardDecorationsEnabled: (val: boolean) => void;
  shuffleCardDecorations: () => void;
  mascotAnimationsEnabled: boolean;
  setMascotAnimationsEnabled: (val: boolean) => void;
  animatedBackgroundsEnabled: boolean;
  setAnimatedBackgroundsEnabled: (val: boolean) => void;
  decorativeEffectsEnabled: boolean;
  setDecorativeEffectsEnabled: (val: boolean) => void;
  soundSyncEnabled: boolean;
  setSoundSyncEnabled: (val: boolean) => void;
  respectOsReducedMotion: boolean;
  setRespectOsReducedMotion: (val: boolean) => void;
  confettiEnabled: boolean;
  setConfettiEnabled: (val: boolean) => void;
  particlesEnabled: boolean;
  setParticlesEnabled: (val: boolean) => void;
  particlePreset: ParticlePresetType;
  setParticlePreset: (preset: ParticlePresetType) => void;
  particleDensity: ParticleDensityType;
  setParticleDensity: (density: ParticleDensityType) => void;
  particleSpeed: ParticleSpeedType;
  setParticleSpeed: (speed: ParticleSpeedType) => void;
  particleInteractive: boolean;
  setParticleInteractive: (val: boolean) => void;
  glowEnabled: boolean;
  setGlowEnabled: (val: boolean) => void;
  ambientOrbsEnabled: boolean;
  setAmbientOrbsEnabled: (val: boolean) => void;
  eyeComfortWarmth: number;
  setEyeComfortWarmth: (val: number) => void;
  adaptiveDifficultyEnabled: boolean;
  setAdaptiveDifficultyEnabled: (val: boolean) => void;
  streakShieldAutoEnabled: boolean;
  setStreakShieldAutoEnabled: (val: boolean) => void;
  graphicsMode: GraphicsQualityMode;
  setGraphicsMode: (mode: GraphicsQualityMode) => void;
  rtxEnabled: boolean;
  setRtxEnabled: (val: boolean) => void;
  rtxGlobalIllumination: boolean;
  setRtxGlobalIllumination: (val: boolean) => void;
  rtxReflections: boolean;
  setRtxReflections: (val: boolean) => void;
  rtxVolumetricBloom: boolean;
  setRtxVolumetricBloom: (val: boolean) => void;
  fpsCounterEnabled: boolean;
  setFpsCounterEnabled: (val: boolean) => void;
  soundVolume: number;
  setSoundVolume: (vol: number) => void;
  questionLayout: QuestionLayoutStyle;
  setQuestionLayout: (layout: QuestionLayoutStyle) => void;
  autoReadQuestions: boolean;
  setAutoReadQuestions: (val: boolean) => void;
  currentAccentConfig: AccentConfigItem;
  customAccentHex: string;
  setCustomAccentHex: (hex: string) => void;
  applyPreset: (presetId: string) => void;
  resetAllSettings: () => void;

  // 11-World & Advanced Theme Studio Engine
  activeWorld: VisualWorldId;
  activeWorldMeta: VisualWorldDefinition;
  setActiveWorld: (
    worldId: VisualWorldId,
    options?: {
      animate?: boolean;
      applyWorldDefaults?: boolean;
      targetMode?: 'light' | 'dark' | 'keep';
    }
  ) => void;
  worldPreviewOverride: { worldId: VisualWorldId; polarity?: 'light' | 'dark' } | null;
  setWorldPreviewOverride: (
    preview: { worldId: VisualWorldId; polarity?: 'light' | 'dark' } | null
  ) => void;
  colorOverridesLight: Partial<WorldColorPalette>;
  colorOverridesDark: Partial<WorldColorPalette>;
  effectivePalette: WorldColorPalette;
  setWorldColorSlot: (polarity: 'light' | 'dark', slot: ColorSlotKey, hex: string) => void;
  resetWorldColorOverrides: (polarity?: 'light' | 'dark') => void;
  gradientConfig: GradientConfig;
  updateGradientConfig: (patch: Partial<GradientConfig>) => void;
  resetGradientConfig: () => void;
  componentStudio: ComponentStudioConfig;
  updateComponentStudio: (patch: Partial<ComponentStudioConfig>) => void;
  resetComponentStudio: () => void;
  customThemes: CustomThemeProfile[];
  activeCustomThemeId: string | null;
  saveCustomTheme: (name: string) => CustomThemeProfile;
  duplicateCustomTheme: (id: string) => CustomThemeProfile | null;
  renameCustomTheme: (id: string, name: string) => void;
  deleteCustomTheme: (id: string) => void;
  applyCustomTheme: (id: string) => void;
  canRestorePreviousTheme: boolean;
  restorePreviousThemeSettings: () => boolean;
  resetWorldToDefaults: () => void;
  themeTransition: {
    active: boolean;
    worldId: VisualWorldId;
    worldName: string;
    worldCode: string;
    primaryHex: string;
    secondaryHex: string;
  } | null;
  dismissThemeTransition: () => void;
  exportThemeCloudPayload: () => Record<string, any>;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_KEY = 'quizme_theme_mode_v3';
const ACTIVE_WORLD_KEY = 'quizme_active_world_v1';
const COLOR_OVERRIDES_LIGHT_KEY = 'quizme_world_colors_light_v1';
const COLOR_OVERRIDES_DARK_KEY = 'quizme_world_colors_dark_v1';
const GRADIENT_CONFIG_KEY = 'quizme_world_gradient_v1';
const COMPONENT_STUDIO_KEY = 'quizme_component_studio_v1';
const CUSTOM_THEMES_KEY = 'quizme_saved_custom_themes_v1';
const ACTIVE_CUSTOM_THEME_KEY = 'quizme_active_custom_theme_v1';
const DESIGN_SYSTEM_KEY = 'quizme_design_system_v1';
const UI_STYLE_KEY = 'quizme_ui_style_v1';
const UI_THEME_KEY = 'quizme_ui_theme_v1';
const ACCENT_KEY = 'quizme_accent_v3';
const DENSITY_KEY = 'quizme_density_v3';
const FONT_KEY = 'quizme_font_v1';
const RADIUS_KEY = 'quizme_card_radius_v1';
const CONTRAST_KEY = 'quizme_high_contrast_v1';
const MOTION_KEY = 'quizme_reduced_motion_v1';
const ANIM_STYLE_KEY = 'quizme_animation_style_v1';
const ANIM_INTENSITY_KEY = 'quizme_animation_intensity_v1';
const BTN_BOUNCE_KEY = 'quizme_btn_bounce_v1';
const CARD_LIFT_KEY = 'quizme_card_lift_v1';
const CARD_DECORATIONS_KEY = 'quizme_card_decorations_v1';
const MASCOT_ANIM_KEY = 'quizme_mascot_animations_v1';
const ANIMATED_BG_KEY = 'quizme_animated_bg_v1';
const DECORATIVE_FX_KEY = 'quizme_decorative_fx_v1';
const SOUND_SYNC_KEY = 'quizme_sound_sync_v1';
const RESPECT_OS_MOTION_KEY = 'quizme_respect_os_motion_v1';
const CONFETTI_KEY = 'quizme_confetti_enabled_v1';
const PARTICLES_ENABLED_KEY = 'quizme_particles_enabled_v1';
const PARTICLE_PRESET_KEY = 'quizme_particle_preset_v1';
const PARTICLE_DENSITY_KEY = 'quizme_particle_density_v1';
const PARTICLE_SPEED_KEY = 'quizme_particle_speed_v1';
const PARTICLE_INTERACTIVE_KEY = 'quizme_particle_interactive_v1';
const GLOW_ENABLED_KEY = RTX_GLOW_STORAGE_KEYS.glowEnabled;
const AMBIENT_ORBS_KEY = RTX_GLOW_STORAGE_KEYS.ambientOrbsEnabled;
const EYE_WARMTH_KEY = 'quizme_eye_warmth_v1';
const ADAPTIVE_DIFF_KEY = 'quizme_adaptive_diff_v1';
const STREAK_SHIELD_KEY = 'quizme_streak_shield_v1';
const GRAPHICS_MODE_KEY = RTX_GLOW_STORAGE_KEYS.graphicsMode;
const RTX_ENABLED_KEY = RTX_GLOW_STORAGE_KEYS.rtxEnabled;
const RTX_GI_KEY = RTX_GLOW_STORAGE_KEYS.rtxGlobalIllumination;
const RTX_REFLECTIONS_KEY = RTX_GLOW_STORAGE_KEYS.rtxReflections;
const RTX_BLOOM_KEY = RTX_GLOW_STORAGE_KEYS.rtxVolumetricBloom;
const FPS_COUNTER_KEY = 'quizme_fps_counter_v1';
const VOLUME_KEY = 'quizme_sound_volume';
const LAYOUT_KEY = 'quizme_question_layout_v1';
const AUTOREAD_KEY = 'quizme_auto_read_tts_v1';
const THEME_SCHED_ENABLED_KEY = 'quizme_theme_schedule_enabled_v1';
const THEME_SCHED_LIGHT_KEY = 'quizme_theme_schedule_light_v1';
const THEME_SCHED_DARK_KEY = 'quizme_theme_schedule_dark_v1';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = safeGetStorage(THEME_KEY) as ThemeMode;
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    return 'light';
  });

  const [themeScheduleEnabled, setThemeScheduleEnabledState] = useState<boolean>(() => {
    return safeGetStorage(THEME_SCHED_ENABLED_KEY) === 'true';
  });
  const [themeScheduleLightStart, setThemeScheduleLightStartState] = useState<string>(() => {
    return safeGetStorage(THEME_SCHED_LIGHT_KEY) || '07:00';
  });
  const [themeScheduleDarkStart, setThemeScheduleDarkStartState] = useState<string>(() => {
    return safeGetStorage(THEME_SCHED_DARK_KEY) || '19:00';
  });

  const [accent, setAccentState] = useState<AccentColor>(() => {
    const saved = safeGetStorage(ACCENT_KEY) as AccentColor;
    if (saved && ACCENT_PALETTES[saved]) return saved;
    return 'indigo';
  });

  const [customAccentHex, setCustomAccentHexState] = useState<string>(() => {
    return safeGetStorage('quizme_custom_accent_hex_v1') || '';
  });

  const setCustomAccentHex = (hex: string) => {
    setCustomAccentHexState(hex);
    safeSetStorage('quizme_custom_accent_hex_v1', hex);
  };

  const [customFonts, setCustomFontsState] = useState<CustomUploadedFont[]>(() =>
    loadSavedCustomFonts()
  );

  useEffect(() => {
    let active = true;
    if (customFonts.some((f) => !f.dataUrl)) {
      void hydrateCustomFontsFromIdb(customFonts).then((hydrated) => {
        if (!active) return;
        registerCustomFontsInDocument(hydrated);
        setCustomFontsState(hydrated);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const [fontFamily, setFontFamilyState] = useState<FontFamilyChoice>(() => {
    const saved = safeGetStorage(FONT_KEY);
    if (saved && (FONT_CATALOG.some((f) => f.id === saved) || saved.startsWith('custom_'))) {
      return saved;
    }
    return 'plus_jakarta';
  });

  const [typographyConfig, setTypographyConfigState] = useState<TypographyRoleConfig>(() => {
    const saved = safeGetStorage(TYPOGRAPHY_CONFIG_STORAGE_KEY);
    if (saved) {
      try {
        return { ...DEFAULT_TYPOGRAPHY_CONFIG, ...JSON.parse(saved) };
      } catch {
        // fallback
      }
    }
    return DEFAULT_TYPOGRAPHY_CONFIG;
  });

  const [uiStyle, setUiStyleState] = useState<UiStyleMode>(() => {
    const saved = safeGetStorage(UI_STYLE_KEY) as UiStyleMode;
    if (UI_STYLE_CATALOG.some((s) => s.id === saved)) return saved;
    return 'default';
  });

  const [uiTheme, setUiThemeState] = useState<UiThemeId>(() => {
    const saved = safeGetStorage(UI_THEME_KEY) as UiThemeId;
    if (UI_THEME_CATALOG.some((t) => t.id === saved)) return saved;
    return 'comic_pop';
  });

  const [designSystem, setDesignSystemState] = useState<DesignSystemThemeId>(() => {
    const saved = safeGetStorage(DESIGN_SYSTEM_KEY) as DesignSystemThemeId;
    if (DESIGN_SYSTEM_THEMES.some((d) => d.id === saved)) return saved;
    return 'stripe';
  });

  const [activeWorld, setActiveWorldState] = useState<VisualWorldId>(() => {
    const saved = safeGetStorage(ACTIVE_WORLD_KEY) as VisualWorldId;
    if (VISUAL_WORLDS.some((w) => w.id === saved)) return saved;
    const savedUi = safeGetStorage(UI_THEME_KEY);
    const savedDs = safeGetStorage(DESIGN_SYSTEM_KEY);
    return resolveWorldFromLegacy(savedUi, savedDs);
  });

  const [worldPreviewOverride, setWorldPreviewOverride] = useState<{
    worldId: VisualWorldId;
    polarity?: 'light' | 'dark';
  } | null>(null);

  const [colorOverridesLight, setColorOverridesLightState] = useState<Partial<WorldColorPalette>>(() => {
    try {
      const raw = safeGetStorage(COLOR_OVERRIDES_LIGHT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [colorOverridesDark, setColorOverridesDarkState] = useState<Partial<WorldColorPalette>>(() => {
    try {
      const raw = safeGetStorage(COLOR_OVERRIDES_DARK_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [gradientConfig, setGradientConfigState] = useState<GradientConfig>(() => {
    try {
      const raw = safeGetStorage(GRADIENT_CONFIG_KEY);
      if (raw) return { ...DEFAULT_GRADIENT_CONFIG, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_GRADIENT_CONFIG;
  });

  const [componentStudio, setComponentStudioState] = useState<ComponentStudioConfig>(() => {
    try {
      const raw = safeGetStorage(COMPONENT_STUDIO_KEY);
      if (raw) return { ...DEFAULT_COMPONENT_STUDIO, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_COMPONENT_STUDIO;
  });

  const [customThemes, setCustomThemesState] = useState<CustomThemeProfile[]>(() => {
    try {
      const raw = safeGetStorage(CUSTOM_THEMES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [activeCustomThemeId, setActiveCustomThemeIdState] = useState<string | null>(() => {
    return safeGetStorage(ACTIVE_CUSTOM_THEME_KEY) || null;
  });

  const [previousThemeSnapshot, setPreviousThemeSnapshot] = useState<{
    theme: ThemeMode;
    activeWorld: VisualWorldId;
    fontFamily: FontFamilyChoice;
    typographyConfig: TypographyRoleConfig;
    colorOverridesLight: Partial<WorldColorPalette>;
    colorOverridesDark: Partial<WorldColorPalette>;
    gradientConfig: GradientConfig;
    componentStudio: ComponentStudioConfig;
  } | null>(null);

  const [themeTransition, setThemeTransition] = useState<{
    active: boolean;
    worldId: VisualWorldId;
    worldName: string;
    worldCode: string;
    primaryHex: string;
    secondaryHex: string;
  } | null>(null);
  const transitionTimerRef = React.useRef<number | null>(null);

  const [uiDensity, setUiDensityState] = useState<UiDensity>(() => {
    const saved = safeGetStorage(DENSITY_KEY) as UiDensity;
    if (saved === 'compact' || saved === 'comfortable') return saved;
    return 'comfortable';
  });

  const [cardRadius, setCardRadiusState] = useState<CardCornerRadius>(() => {
    const saved = safeGetStorage(RADIUS_KEY) as CardCornerRadius;
    if (['3xl', '2xl', 'xl', 'md'].includes(saved)) return saved;
    return '3xl';
  });

  const [highContrast, setHighContrastState] = useState<boolean>(() => {
    return safeGetStorage(CONTRAST_KEY) === 'true';
  });

  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    return safeGetStorage(MOTION_KEY) === 'true';
  });

  const [animationStyle, setAnimationStyleState] = useState<AnimationStyle>(() => {
    const saved = safeGetStorage(ANIM_STYLE_KEY) as AnimationStyle;
    if (['bouncy', 'smooth', 'snappy', 'minimal'].includes(saved)) return saved;
    return 'bouncy';
  });

  const [animationIntensity, setAnimationIntensityState] = useState<AnimationIntensity>(() => {
    const saved = safeGetStorage(ANIM_INTENSITY_KEY) as AnimationIntensity;
    if (['subtle', 'normal', 'extra'].includes(saved)) return saved;
    return 'normal';
  });

  const [buttonBounceEnabled, setButtonBounceEnabledState] = useState<boolean>(() => {
    return safeGetStorage(BTN_BOUNCE_KEY) !== 'false';
  });

  const [cardHoverLiftEnabled, setCardHoverLiftEnabledState] = useState<boolean>(() => {
    return safeGetStorage(CARD_LIFT_KEY) !== 'false';
  });

  const [cardDecorationsEnabled, setCardDecorationsEnabledState] = useState<boolean>(() => {
    return safeGetStorage(CARD_DECORATIONS_KEY) !== 'false';
  });

  const [mascotAnimationsEnabled, setMascotAnimationsEnabledState] = useState<boolean>(() => {
    return safeGetStorage(MASCOT_ANIM_KEY) !== 'false';
  });

  const [animatedBackgroundsEnabled, setAnimatedBackgroundsEnabledState] = useState<boolean>(() => {
    return safeGetStorage(ANIMATED_BG_KEY) !== 'false';
  });

  const [decorativeEffectsEnabled, setDecorativeEffectsEnabledState] = useState<boolean>(() => {
    return safeGetStorage(DECORATIVE_FX_KEY) !== 'false';
  });

  const [soundSyncEnabled, setSoundSyncEnabledState] = useState<boolean>(() => {
    return safeGetStorage(SOUND_SYNC_KEY) !== 'false';
  });

  const [respectOsReducedMotion, setRespectOsReducedMotionState] = useState<boolean>(() => {
    return safeGetStorage(RESPECT_OS_MOTION_KEY) !== 'false';
  });

  const [confettiEnabled, setConfettiEnabledState] = useState<boolean>(() => {
    return safeGetStorage(CONFETTI_KEY) !== 'false';
  });

  const [particlesEnabled, setParticlesEnabledState] = useState<boolean>(() => {
    return safeGetStorage(PARTICLES_ENABLED_KEY) !== 'false';
  });

  const [particlePreset, setParticlePresetState] = useState<ParticlePresetType>(() => {
    const saved = safeGetStorage(PARTICLE_PRESET_KEY) as ParticlePresetType;
    if (PARTICLE_PRESET_CATALOG.some((p) => p.id === saved)) return saved;
    return 'constellation';
  });

  const [particleDensity, setParticleDensityState] = useState<ParticleDensityType>(() => {
    const saved = safeGetStorage(PARTICLE_DENSITY_KEY) as ParticleDensityType;
    if (['low', 'medium', 'high'].includes(saved)) return saved;
    return 'medium';
  });

  const [particleSpeed, setParticleSpeedState] = useState<ParticleSpeedType>(() => {
    const saved = safeGetStorage(PARTICLE_SPEED_KEY) as ParticleSpeedType;
    if (['slow', 'normal', 'fast'].includes(saved)) return saved;
    return 'normal';
  });

  const [particleInteractive, setParticleInteractiveState] = useState<boolean>(() => {
    return safeGetStorage(PARTICLE_INTERACTIVE_KEY) !== 'false';
  });

  const [glowEnabled, setGlowEnabledState] = useState<boolean>(() => {
    return loadInitialRtxGlowState(safeGetStorage).glowEnabled;
  });

  const [ambientOrbsEnabled, setAmbientOrbsEnabledState] = useState<boolean>(() => {
    return loadInitialRtxGlowState(safeGetStorage).ambientOrbsEnabled;
  });

  const [eyeComfortWarmth, setEyeComfortWarmthState] = useState<number>(() => {
    const saved = safeGetStorage(EYE_WARMTH_KEY);
    if (saved !== null) {
      const parsed = Number(saved);
      if (!isNaN(parsed) && parsed >= 0 && parsed <= 40) return parsed;
    }
    return 0;
  });

  const [adaptiveDifficultyEnabled, setAdaptiveDifficultyEnabledState] = useState<boolean>(() => {
    return safeGetStorage(ADAPTIVE_DIFF_KEY) !== 'false';
  });

  const [streakShieldAutoEnabled, setStreakShieldAutoEnabledState] = useState<boolean>(() => {
    return safeGetStorage(STREAK_SHIELD_KEY) !== 'false';
  });

  const [graphicsMode, setGraphicsModeState] = useState<GraphicsQualityMode>(() => {
    const saved = safeGetStorage(GRAPHICS_MODE_KEY) as GraphicsQualityMode;
    if (['simple', 'medium', 'performance', 'ultra'].includes(saved)) return saved;
    return 'performance';
  });

  const [rtxEnabled, setRtxEnabledState] = useState<boolean>(() => {
    return loadInitialRtxGlowState(safeGetStorage).rtxEnabled;
  });

  const [rtxGlobalIllumination, setRtxGlobalIlluminationState] = useState<boolean>(() => {
    return loadInitialRtxGlowState(safeGetStorage).rtxGlobalIllumination;
  });

  const [rtxReflections, setRtxReflectionsState] = useState<boolean>(() => {
    return loadInitialRtxGlowState(safeGetStorage).rtxReflections;
  });

  const [rtxVolumetricBloom, setRtxVolumetricBloomState] = useState<boolean>(() => {
    return loadInitialRtxGlowState(safeGetStorage).rtxVolumetricBloom;
  });

  const [fpsCounterEnabled, setFpsCounterEnabledState] = useState<boolean>(() => {
    return safeGetStorage(FPS_COUNTER_KEY) === 'true';
  });

  const [soundVolume, setSoundVolumeState] = useState<number>(() => {
    const saved = safeGetStorage(VOLUME_KEY);
    if (saved !== null) {
      const parsed = parseFloat(saved);
      if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) return parsed;
    }
    return 0.85;
  });

  const [questionLayout, setQuestionLayoutState] = useState<QuestionLayoutStyle>(() => {
    const saved = safeGetStorage(LAYOUT_KEY) as QuestionLayoutStyle;
    if (['stacked', 'split', 'focus'].includes(saved)) return saved;
    return 'stacked';
  });

  const [autoReadQuestions, setAutoReadQuestionsState] = useState<boolean>(() => {
    return safeGetStorage(AUTOREAD_KEY) === 'true';
  });

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() => {
    const sysDark =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return resolveEffectiveThemePolarity({
      theme,
      systemPrefersDark: sysDark,
      schedule: {
        enabled: themeScheduleEnabled,
        lightStart: themeScheduleLightStart,
        darkStart: themeScheduleDarkStart,
      },
    });
  });

  const applyThemeToDOM = (
    isDark: boolean,
    currentAccent: AccentColor,
    currentFont: FontFamilyChoice,
    currentDensity: UiDensity,
    currentRadius: CardCornerRadius,
    isHighContrast: boolean,
    isReducedMotion: boolean,
    currentAnimStyle: AnimationStyle = animationStyle,
    currentAnimIntensity: AnimationIntensity = animationIntensity,
    isBtnBounce: boolean = buttonBounceEnabled,
    isCardLift: boolean = cardHoverLiftEnabled,
    currentGfx: GraphicsQualityMode = graphicsMode,
    isRtx: boolean = rtxEnabled,
    isRtxGi: boolean = rtxGlobalIllumination,
    isRtxRefl: boolean = rtxReflections,
    isRtxBloom: boolean = rtxVolumetricBloom,
    isGlow: boolean = glowEnabled,
    isOrbs: boolean = ambientOrbsEnabled,
    currentDesignSystem: DesignSystemThemeId = designSystem,
    overrideHex?: string
  ) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const body = document.body;

    if (isDark) {
      root.classList.add('dark');
      body.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      body.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      root.style.colorScheme = 'light';
    }

    const effectiveStyle = isReducedMotion ? 'minimal' : currentAnimStyle;
    const effectiveRtxGlow = resolveEffectiveRtxGlowFlags(
      {
        rtxEnabled: isRtx,
        rtxGlobalIllumination: isRtxGi,
        rtxReflections: isRtxRefl,
        rtxVolumetricBloom: isRtxBloom,
        glowEnabled: isGlow,
        ambientOrbsEnabled: isOrbs,
      },
      currentGfx
    );

    const dsMeta = resolveDesignSystemMeta(currentDesignSystem);
    root.setAttribute('data-design-system', dsMeta.id);
    root.setAttribute('data-nav-mode', dsMeta.navMode);
    root.setAttribute('data-accent', currentAccent);
    root.setAttribute('data-ui-style', uiStyle);
    root.setAttribute('data-ui-theme', uiTheme);
    root.setAttribute('data-font', currentFont);
    root.setAttribute('data-density', currentDensity);
    root.setAttribute('data-radius', currentRadius);
    root.setAttribute('data-contrast', isHighContrast ? 'high' : 'standard');
    root.setAttribute('data-motion', effectiveStyle === 'minimal' ? 'reduced' : effectiveStyle);
    root.setAttribute('data-animation-style', effectiveStyle);
    root.setAttribute('data-animation-intensity', currentAnimIntensity);
    root.setAttribute('data-button-bounce', isBtnBounce && effectiveStyle !== 'minimal' ? 'true' : 'false');
    root.setAttribute('data-card-lift', isCardLift && effectiveStyle !== 'minimal' ? 'true' : 'false');
    root.setAttribute('data-card-decorations', cardDecorationsEnabled ? 'on' : 'off');
    root.setAttribute('data-mascot-motion', mascotAnimationsEnabled && effectiveStyle !== 'minimal' ? 'on' : 'off');
    root.setAttribute('data-animated-bg', animatedBackgroundsEnabled && effectiveStyle !== 'minimal' ? 'on' : 'off');
    root.setAttribute('data-decorative-fx', decorativeEffectsEnabled && effectiveStyle !== 'minimal' ? 'on' : 'off');
    root.setAttribute('data-sound-sync', soundSyncEnabled ? 'on' : 'off');
    root.setAttribute('data-respect-os-motion', respectOsReducedMotion ? 'true' : 'false');
    root.setAttribute('data-graphics-mode', currentGfx);
    root.setAttribute('data-rtx', effectiveRtxGlow.rtx ? 'true' : 'false');
    root.setAttribute('data-rtx-gi', effectiveRtxGlow.rtxGi ? 'true' : 'false');
    root.setAttribute('data-rtx-reflections', effectiveRtxGlow.rtxReflections ? 'true' : 'false');
    root.setAttribute('data-rtx-bloom', effectiveRtxGlow.rtxBloom ? 'true' : 'false');
    root.setAttribute('data-glow', effectiveRtxGlow.glow ? 'true' : 'false');

    const effectiveWorld = resolveVisualWorld(
      worldPreviewOverride ? worldPreviewOverride.worldId : activeWorld
    );
    const effectiveIsDark = worldPreviewOverride?.polarity
      ? worldPreviewOverride.polarity === 'dark'
      : isDark;
    const effectivePolarity: 'light' | 'dark' = effectiveIsDark ? 'dark' : 'light';

    if (effectiveIsDark) {
      root.classList.add('dark');
      body.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      body.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      root.style.colorScheme = 'light';
    }

    root.setAttribute('data-world', effectiveWorld.id);
    root.setAttribute('data-nav-layout', componentStudio.navLayout || 'sidebar');
    root.setAttribute('data-button-shape', componentStudio.buttonShape || 'rounded');
    root.setAttribute('data-shadow-intensity', componentStudio.shadowIntensity || 'soft');
    root.setAttribute('data-surface-elevation', componentStudio.surfaceElevation || 'lifted');
    root.setAttribute('data-bg-pattern', componentStudio.backgroundPattern || 'world_default');
    root.setAttribute('data-icon-style', componentStudio.iconStyle || 'outlined');
    root.setAttribute('data-mascot-placement', componentStudio.mascotPlacement || 'floating');
    root.setAttribute('data-world-deco', componentStudio.decorativeElements ? 'on' : 'off');

    const worldCssVars = computeWorldCssVariables({
      world: effectiveWorld,
      polarity: effectivePolarity,
      colorOverrides: effectiveIsDark ? colorOverridesDark : colorOverridesLight,
      gradientConfig,
      componentStudio,
    });
    Object.entries(worldCssVars).forEach(([varName, varVal]) => {
      root.style.setProperty(varName, varVal);
    });

    const effectivePaletteForVars = resolveEffectivePalette(
      effectiveWorld,
      effectivePolarity,
      effectiveIsDark ? colorOverridesDark : colorOverridesLight
    );

    const palette = ACCENT_PALETTES[currentAccent] || ACCENT_PALETTES.indigo;
    const rawHex = overrideHex !== undefined ? overrideHex : customAccentHex;
    const effectiveHex =
      normalizeHexColor(rawHex) ||
      effectivePaletteForVars.accent ||
      palette.primaryHex;
    root.style.setProperty('--accent-hex', effectiveHex);
    root.style.setProperty('--qol-accent', effectiveHex);
    root.style.setProperty('--qol-accent-ink', computeAccessibleAccentInk(effectiveHex));
    root.style.setProperty('--qol-accent-text', computeAccessibleAccentText(effectiveHex, effectiveIsDark));
    root.setAttribute('data-custom-accent', normalizeHexColor(rawHex) ? 'true' : 'false');

    // Typography CSS variables
    registerCustomFontsInDocument(customFonts);
    const appFontCss = resolveFontCssFamily(currentFont, customFonts);
    const headingFontCss =
      typographyConfig.headingFont === 'inherit'
        ? appFontCss
        : resolveFontCssFamily(typographyConfig.headingFont, customFonts, appFontCss);
    const displayFontCss =
      typographyConfig.displayFont === 'inherit'
        ? headingFontCss
        : resolveFontCssFamily(typographyConfig.displayFont, customFonts, headingFontCss);
    const buttonFontCss =
      typographyConfig.buttonFont === 'inherit'
        ? appFontCss
        : resolveFontCssFamily(typographyConfig.buttonFont, customFonts, appFontCss);
    const questionFontCss =
      typographyConfig.questionFont === 'inherit'
        ? appFontCss
        : resolveFontCssFamily(typographyConfig.questionFont, customFonts, appFontCss);
    const answerFontCss =
      typographyConfig.answerFont === 'inherit'
        ? appFontCss
        : resolveFontCssFamily(typographyConfig.answerFont, customFonts, appFontCss);
    const mathFontCss = resolveFontCssFamily(
      typographyConfig.mathFont,
      customFonts,
      "'STIX Two Text', 'Cambria Math', Georgia, serif"
    );
    const codeFontCss = resolveFontCssFamily(
      typographyConfig.codeFont,
      customFonts,
      "'JetBrains Mono', ui-monospace, monospace"
    );
    const notesFontCss =
      !typographyConfig.notesFont || typographyConfig.notesFont === 'inherit'
        ? appFontCss
        : resolveFontCssFamily(typographyConfig.notesFont, customFonts, appFontCss);
    const dashboardFontCss =
      typographyConfig.dashboardFont === 'inherit'
        ? appFontCss
        : resolveFontCssFamily(typographyConfig.dashboardFont, customFonts, appFontCss);
    const exportFontCss =
      typographyConfig.exportFont === 'inherit'
        ? appFontCss
        : resolveFontCssFamily(typographyConfig.exportFont, customFonts, appFontCss);

    root.style.setProperty('--qol-font-app', appFontCss);
    root.style.setProperty('--app-font-sans', appFontCss);
    root.style.setProperty('--qol-font-heading', headingFontCss);
    root.style.setProperty('--qol-font-display', displayFontCss);
    root.style.setProperty('--qol-font-button', buttonFontCss);
    root.setAttribute(
      'data-qol-heading-custom',
      typographyConfig.headingFont !== 'inherit' ? 'true' : 'false'
    );
    root.style.setProperty('--qol-font-question', questionFontCss);
    root.style.setProperty('--qol-font-answer', answerFontCss);
    root.style.setProperty('--qol-font-notes', notesFontCss);
    root.style.setProperty('--qol-font-math', mathFontCss);
    root.style.setProperty('--qol-font-code', codeFontCss);
    root.style.setProperty('--qol-font-dashboard', dashboardFontCss);
    root.style.setProperty('--qol-font-export', exportFontCss);
    const densityAdjustedSize =
      currentDensity === 'compact'
        ? Math.max(13, typographyConfig.fontSizePx - 1)
        : typographyConfig.fontSizePx;
    root.style.setProperty('--qol-font-size', `${densityAdjustedSize}px`);
    root.style.setProperty('--qol-font-weight', String(typographyConfig.fontWeight));
    root.style.setProperty('--qol-line-height', String(typographyConfig.lineHeight));
    root.style.setProperty('--qol-letter-spacing', `${typographyConfig.letterSpacingEm}em`);
    root.style.setProperty('--qol-text-align', typographyConfig.textAlign);
    root.style.setProperty('--qol-paragraph-spacing', `${typographyConfig.paragraphSpacingRem}rem`);
  };

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const schedule: ThemeScheduleConfig = {
      enabled: themeScheduleEnabled,
      lightStart: themeScheduleLightStart,
      darkStart: themeScheduleDarkStart,
    };

    const updateResolvedTheme = () => {
      const polarity = worldPreviewOverride?.polarity
        ? worldPreviewOverride.polarity
        : resolveEffectiveThemePolarity({
            theme,
            systemPrefersDark: mediaQuery.matches,
            schedule,
          });
      const isDark = polarity === 'dark';

      setResolvedTheme(polarity);
      applyThemeToDOM(
        isDark,
        accent,
        fontFamily,
        uiDensity,
        cardRadius,
        highContrast,
        reducedMotion,
        animationStyle,
        animationIntensity,
        buttonBounceEnabled,
        cardHoverLiftEnabled,
        graphicsMode,
        rtxEnabled,
        rtxGlobalIllumination,
        rtxReflections,
        rtxVolumetricBloom,
        glowEnabled,
        ambientOrbsEnabled,
        designSystem,
        customAccentHex
      );
    };

    updateResolvedTheme();

    const listener = () => {
      if (theme === 'system' && !themeScheduleEnabled) updateResolvedTheme();
    };

    mediaQuery.addEventListener('change', listener);
    const intervalId = themeScheduleEnabled
      ? window.setInterval(updateResolvedTheme, 60_000)
      : undefined;

    return () => {
      mediaQuery.removeEventListener('change', listener);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [
    theme,
    themeScheduleEnabled,
    themeScheduleLightStart,
    themeScheduleDarkStart,
    customAccentHex,
    designSystem,
    uiStyle,
    uiTheme,
    activeWorld,
    worldPreviewOverride,
    colorOverridesLight,
    colorOverridesDark,
    gradientConfig,
    componentStudio,
    accent,
    fontFamily,
    customFonts,
    typographyConfig,
    uiDensity,
    cardRadius,
    highContrast,
    reducedMotion,
    animationStyle,
    animationIntensity,
    buttonBounceEnabled,
    cardHoverLiftEnabled,
    cardDecorationsEnabled,
    mascotAnimationsEnabled,
    animatedBackgroundsEnabled,
    decorativeEffectsEnabled,
    soundSyncEnabled,
    respectOsReducedMotion,
    graphicsMode,
    rtxEnabled,
    rtxGlobalIllumination,
    rtxReflections,
    rtxVolumetricBloom,
    glowEnabled,
    ambientOrbsEnabled,
  ]);

  const didMountSettingsSignalRef = React.useRef(false);
  const suppressSettingsSignalRef = React.useRef(false);

  useEffect(() => {
    if (!didMountSettingsSignalRef.current) {
      didMountSettingsSignalRef.current = true;
      return;
    }
    if (suppressSettingsSignalRef.current) {
      suppressSettingsSignalRef.current = false;
      return;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('quizme-settings-mutated', { detail: { source: 'theme' } }));
    }
  }, [
    theme,
    themeScheduleEnabled,
    themeScheduleLightStart,
    themeScheduleDarkStart,
    accent,
    customAccentHex,
    designSystem,
    uiTheme,
    uiStyle,
    activeWorld,
    colorOverridesLight,
    colorOverridesDark,
    gradientConfig,
    componentStudio,
    customThemes,
    activeCustomThemeId,
    fontFamily,
    typographyConfig,
    uiDensity,
    cardRadius,
    highContrast,
    reducedMotion,
    animationStyle,
    animationIntensity,
    buttonBounceEnabled,
    cardHoverLiftEnabled,
    cardDecorationsEnabled,
    mascotAnimationsEnabled,
    animatedBackgroundsEnabled,
    decorativeEffectsEnabled,
    soundSyncEnabled,
    respectOsReducedMotion,
    confettiEnabled,
    particlesEnabled,
    particlePreset,
    particleDensity,
    particleSpeed,
    particleInteractive,
    glowEnabled,
    ambientOrbsEnabled,
    eyeComfortWarmth,
    adaptiveDifficultyEnabled,
    streakShieldAutoEnabled,
    graphicsMode,
    rtxEnabled,
    rtxGlobalIllumination,
    rtxReflections,
    rtxVolumetricBloom,
    fpsCounterEnabled,
    soundVolume,
    questionLayout,
    autoReadQuestions,
  ]);

  useEffect(() => {
    if (!cardDecorationsEnabled) return;
    const stopEngine = startCardDecorationEngine();
    return () => stopEngine();
  }, [cardDecorationsEnabled]);

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
    safeSetStorage(THEME_KEY, newTheme);
  };

  const setThemeScheduleEnabled = (val: boolean) => {
    setThemeScheduleEnabledState(val);
    safeSetStorage(THEME_SCHED_ENABLED_KEY, String(val));
  };

  const setThemeScheduleLightStart = (hhmm: string) => {
    setThemeScheduleLightStartState(hhmm);
    safeSetStorage(THEME_SCHED_LIGHT_KEY, hhmm);
  };

  const setThemeScheduleDarkStart = (hhmm: string) => {
    setThemeScheduleDarkStartState(hhmm);
    safeSetStorage(THEME_SCHED_DARK_KEY, hhmm);
  };

  const toggleTheme = () => {
    if (themeScheduleEnabled) {
      setThemeScheduleEnabled(false);
    }
    const nextTheme: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  const setAccent = (newAccent: AccentColor) => {
    setAccentState(newAccent);
    safeSetStorage(ACCENT_KEY, newAccent);
  };

  const setFontFamily = (newFont: FontFamilyChoice) => {
    setFontFamilyState(newFont);
    safeSetStorage(FONT_KEY, newFont);
    setTypographyConfigState((prev) => {
      const next: TypographyRoleConfig = {
        ...prev,
        displayFont: 'inherit',
        headingFont: 'inherit',
        buttonFont: 'inherit',
        questionFont: 'inherit',
        answerFont: 'inherit',
        dashboardFont: 'inherit',
        exportFont: 'inherit',
      };
      safeSetStorage(TYPOGRAPHY_CONFIG_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const updateTypographyConfig = (patch: Partial<TypographyRoleConfig>) => {
    setTypographyConfigState((prev) => {
      const next: TypographyRoleConfig = { ...prev, ...patch };
      safeSetStorage(TYPOGRAPHY_CONFIG_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const applyTypographyPreset = (presetId: string) => {
    const preset = TYPOGRAPHY_READABILITY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setFontFamily(preset.appFont);
    updateTypographyConfig(preset.config);
  };

  const resetTypographyDefaults = () => {
    setFontFamily('plus_jakarta');
    setTypographyConfigState(DEFAULT_TYPOGRAPHY_CONFIG);
    safeSetStorage(TYPOGRAPHY_CONFIG_STORAGE_KEY, JSON.stringify(DEFAULT_TYPOGRAPHY_CONFIG));
  };

  const importCustomFont = async (
    file: File
  ): Promise<{ ok: boolean; font?: CustomUploadedFont; error?: string }> => {
    const ext = extractFontExtension(file.name);
    if (!ext) {
      return { ok: false, error: 'Unsupported format. Please upload a .ttf, .otf, .woff, or .woff2 file.' };
    }
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const check = validateFontBinarySignature(bytes, ext);
      if (!check.valid) {
        return { ok: false, error: check.reason || 'Invalid font file.' };
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read font file.'));
        reader.readAsDataURL(file);
      });

      const detectedFamily = detectFontFamilyNameFromBytes(bytes, file.name);
      const baseName = detectedFamily || sanitizeFontFamilyIdentifier(file.name);
      const nowIso = new Date().toISOString();
      const newFont: CustomUploadedFont = {
        id: `custom_${Date.now()}`,
        name: baseName,
        familyName: `${baseName}-${Date.now().toString(36)}`,
        detectedFamily,
        format: ext,
        dataUrl,
        sizeBytes: bytes.length,
        uploadedAt: nowIso,
        lastUsedAt: nowIso,
        isFavourite: false,
        collectionId: null,
      };

      await saveFontBinaryToIdb(newFont.id, dataUrl);
      const nextList = [...customFonts, newFont];
      const saveRes = saveCustomFontsList(nextList);
      if (!saveRes.ok) {
        return { ok: false, error: saveRes.error };
      }

      registerCustomFontsInDocument(nextList);
      setCustomFontsState(nextList);
      recordRecentFontUse(newFont.id);
      setFontFamily(newFont.id);
      return { ok: true, font: newFont };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to load font file.' };
    }
  };

  const removeCustomFont = (fontId: string) => {
    const nextList = customFonts.filter((f) => f.id !== fontId);
    saveCustomFontsList(nextList);
    void deleteFontBinaryFromIdb(fontId);
    registerCustomFontsInDocument(nextList);
    setCustomFontsState(nextList);
    if (fontFamily === fontId) {
      setFontFamily('plus_jakarta');
    }
  };

  const renameCustomFont = (fontId: string, newName: string) => {
    const trimmed = newName.trim().slice(0, 48);
    if (!trimmed) return;
    const nextList = customFonts.map((f) =>
      f.id === fontId ? { ...f, name: trimmed } : f
    );
    saveCustomFontsList(nextList);
    setCustomFontsState(nextList);
  };

  const toggleFavouriteCustomFont = (fontId: string) => {
    const nextList = customFonts.map((f) =>
      f.id === fontId ? { ...f, isFavourite: !f.isFavourite } : f
    );
    saveCustomFontsList(nextList);
    setCustomFontsState(nextList);
  };

  const assignCustomFontCollection = (fontId: string, collectionId: string | null) => {
    const nextList = customFonts.map((f) =>
      f.id === fontId ? { ...f, collectionId } : f
    );
    saveCustomFontsList(nextList);
    setCustomFontsState(nextList);
  };

  const setUiStyle = (newStyle: UiStyleMode) => {
    setUiStyleState(newStyle);
    safeSetStorage(UI_STYLE_KEY, newStyle);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-ui-style', newStyle);
    }
    if (newStyle === 'playful') {
      setFontFamily('fredoka');
      setCardRadius('3xl');
      setAnimationStyle('bouncy');
    } else if (newStyle === 'neobrutalism') {
      setFontFamily('space');
      setCardRadius('md');
      setAnimationStyle('snappy');
    } else if (newStyle === 'cyber_hud') {
      setFontFamily('mono');
      setCardRadius('md');
      setAnimationStyle('snappy');
    } else if (newStyle === 'soft_clay') {
      setFontFamily('rounded');
      setCardRadius('3xl');
      setAnimationStyle('smooth');
    } else if (newStyle === 'minimalist') {
      setFontFamily('sans');
      setCardRadius('xl');
      setAnimationStyle('smooth');
    } else if (newStyle === 'legacy') {
      setFontFamily('lora');
      setCardRadius('md');
      setAnimationStyle('minimal');
    } else if (newStyle === 'modern') {
      setFontFamily('sora');
      setCardRadius('2xl');
      setAnimationStyle('smooth');
    } else if (newStyle === '3d') {
      setFontFamily('outfit');
      setCardRadius('2xl');
      setAnimationStyle('snappy');
    } else {
      setFontFamily('sans');
      setCardRadius('3xl');
      setAnimationStyle('smooth');
    }
  };

  const setUiTheme = (newUiTheme: UiThemeId) => {
    setUiThemeState(newUiTheme);
    safeSetStorage(UI_THEME_KEY, newUiTheme);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-ui-theme', newUiTheme);
    }
    const meta = UI_THEME_CATALOG.find((t) => t.id === newUiTheme);
    if (meta) {
      setAccent(meta.recommendedAccent);
    }
  };

  const setDesignSystem = (id: DesignSystemThemeId) => {
    const meta = resolveDesignSystemMeta(id);
    setDesignSystemState(meta.id);
    safeSetStorage(DESIGN_SYSTEM_KEY, meta.id);
    setThemeState(meta.recommendedMode);
    safeSetStorage(THEME_KEY, meta.recommendedMode);
    setAccentState(meta.recommendedAccent);
    safeSetStorage(ACCENT_KEY, meta.recommendedAccent);
    setFontFamilyState(meta.recommendedFont);
    safeSetStorage(FONT_KEY, meta.recommendedFont);
    setCardRadiusState(meta.recommendedRadius);
    safeSetStorage(RADIUS_KEY, meta.recommendedRadius);
    setUiStyleState(meta.recommendedStyle);
    safeSetStorage(UI_STYLE_KEY, meta.recommendedStyle);
    setAnimationStyleState(meta.recommendedMotion);
    safeSetStorage(ANIM_STYLE_KEY, meta.recommendedMotion);
    setReducedMotionState(false);
    safeSetStorage(MOTION_KEY, 'false');

    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-design-system', meta.id);
      document.documentElement.setAttribute('data-nav-mode', meta.navMode);
      document.documentElement.setAttribute('data-ui-style', meta.recommendedStyle);
    }
  };

  const setUiDensity = (newDensity: UiDensity) => {
    setUiDensityState(newDensity);
    safeSetStorage(DENSITY_KEY, newDensity);
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      newDensity,
      cardRadius,
      highContrast,
      reducedMotion,
      animationStyle,
      animationIntensity,
      buttonBounceEnabled,
      cardHoverLiftEnabled,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setCardRadius = (newRadius: CardCornerRadius) => {
    setCardRadiusState(newRadius);
    safeSetStorage(RADIUS_KEY, newRadius);
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      uiDensity,
      newRadius,
      highContrast,
      reducedMotion,
      animationStyle,
      animationIntensity,
      buttonBounceEnabled,
      cardHoverLiftEnabled,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setHighContrast = (val: boolean) => {
    setHighContrastState(val);
    safeSetStorage(CONTRAST_KEY, String(val));
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      uiDensity,
      cardRadius,
      val,
      reducedMotion,
      animationStyle,
      animationIntensity,
      buttonBounceEnabled,
      cardHoverLiftEnabled,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setReducedMotion = (val: boolean) => {
    setReducedMotionState(val);
    safeSetStorage(MOTION_KEY, String(val));
    if (val) {
      setAnimationStyleState('minimal');
      safeSetStorage(ANIM_STYLE_KEY, 'minimal');
    } else if (animationStyle === 'minimal') {
      setAnimationStyleState('bouncy');
      safeSetStorage(ANIM_STYLE_KEY, 'bouncy');
    }
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      uiDensity,
      cardRadius,
      highContrast,
      val,
      val ? 'minimal' : animationStyle === 'minimal' ? 'bouncy' : animationStyle,
      animationIntensity,
      buttonBounceEnabled,
      cardHoverLiftEnabled,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setAnimationStyle = (style: AnimationStyle) => {
    setAnimationStyleState(style);
    safeSetStorage(ANIM_STYLE_KEY, style);
    const isMin = style === 'minimal';
    setReducedMotionState(isMin);
    safeSetStorage(MOTION_KEY, String(isMin));
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      uiDensity,
      cardRadius,
      highContrast,
      isMin,
      style,
      animationIntensity,
      buttonBounceEnabled,
      cardHoverLiftEnabled,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setAnimationIntensity = (intensity: AnimationIntensity) => {
    setAnimationIntensityState(intensity);
    safeSetStorage(ANIM_INTENSITY_KEY, intensity);
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      uiDensity,
      cardRadius,
      highContrast,
      reducedMotion,
      animationStyle,
      intensity,
      buttonBounceEnabled,
      cardHoverLiftEnabled,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setButtonBounceEnabled = (val: boolean) => {
    setButtonBounceEnabledState(val);
    safeSetStorage(BTN_BOUNCE_KEY, String(val));
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      uiDensity,
      cardRadius,
      highContrast,
      reducedMotion,
      animationStyle,
      animationIntensity,
      val,
      cardHoverLiftEnabled,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setCardHoverLiftEnabled = (val: boolean) => {
    setCardHoverLiftEnabledState(val);
    safeSetStorage(CARD_LIFT_KEY, String(val));
    applyThemeToDOM(
      resolvedTheme === 'dark',
      accent,
      fontFamily,
      uiDensity,
      cardRadius,
      highContrast,
      reducedMotion,
      animationStyle,
      animationIntensity,
      buttonBounceEnabled,
      val,
      graphicsMode,
      rtxEnabled,
      rtxGlobalIllumination,
      rtxReflections,
      rtxVolumetricBloom,
      glowEnabled,
      ambientOrbsEnabled,
      designSystem,
      customAccentHex
    );
  };

  const setCardDecorationsEnabled = (val: boolean) => {
    setCardDecorationsEnabledState(val);
    safeSetStorage(CARD_DECORATIONS_KEY, String(val));
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-card-decorations', val ? 'on' : 'off');
    }
  };

  const shuffleCardDecorations = () => {
    reshuffleCardDecorations();
  };

  const setMascotAnimationsEnabled = (val: boolean) => {
    setMascotAnimationsEnabledState(val);
    safeSetStorage(MASCOT_ANIM_KEY, String(val));
  };

  const setAnimatedBackgroundsEnabled = (val: boolean) => {
    setAnimatedBackgroundsEnabledState(val);
    safeSetStorage(ANIMATED_BG_KEY, String(val));
  };

  const setDecorativeEffectsEnabled = (val: boolean) => {
    setDecorativeEffectsEnabledState(val);
    safeSetStorage(DECORATIVE_FX_KEY, String(val));
  };

  const setSoundSyncEnabled = (val: boolean) => {
    setSoundSyncEnabledState(val);
    safeSetStorage(SOUND_SYNC_KEY, String(val));
  };

  const setRespectOsReducedMotion = (val: boolean) => {
    setRespectOsReducedMotionState(val);
    safeSetStorage(RESPECT_OS_MOTION_KEY, String(val));
  };

  const setConfettiEnabled = (val: boolean) => {
    setConfettiEnabledState(val);
    safeSetStorage(CONFETTI_KEY, String(val));
  };

  const setParticlesEnabled = (val: boolean) => {
    setParticlesEnabledState(val);
    safeSetStorage(PARTICLES_ENABLED_KEY, String(val));
  };

  const setParticlePreset = (preset: ParticlePresetType) => {
    setParticlePresetState(preset);
    safeSetStorage(PARTICLE_PRESET_KEY, preset);
  };

  const setParticleDensity = (density: ParticleDensityType) => {
    setParticleDensityState(density);
    safeSetStorage(PARTICLE_DENSITY_KEY, density);
  };

  const setParticleSpeed = (speed: ParticleSpeedType) => {
    setParticleSpeedState(speed);
    safeSetStorage(PARTICLE_SPEED_KEY, speed);
  };

  const setParticleInteractive = (val: boolean) => {
    setParticleInteractiveState(val);
    safeSetStorage(PARTICLE_INTERACTIVE_KEY, String(val));
  };

  const setGlowEnabled = (val: boolean) => {
    const next = computeNextGlowToggle(val);
    setGlowEnabledState(next.glowEnabled);
    setAmbientOrbsEnabledState(next.ambientOrbsEnabled);
    safeSetStorage(GLOW_ENABLED_KEY, String(next.glowEnabled));
    safeSetStorage(AMBIENT_ORBS_KEY, String(next.ambientOrbsEnabled));
    if (val && isPerformanceModeActive()) {
      setPerformanceModeActive(false);
    }
  };

  const setAmbientOrbsEnabled = (val: boolean) => {
    setAmbientOrbsEnabledState(val);
    safeSetStorage(AMBIENT_ORBS_KEY, String(val));
    if (val && isPerformanceModeActive()) {
      setPerformanceModeActive(false);
    }
  };

  const setEyeComfortWarmth = (val: number) => {
    const clamped = Math.max(0, Math.min(40, Math.round(val)));
    setEyeComfortWarmthState(clamped);
    safeSetStorage(EYE_WARMTH_KEY, String(clamped));
  };

  const setAdaptiveDifficultyEnabled = (val: boolean) => {
    setAdaptiveDifficultyEnabledState(val);
    safeSetStorage(ADAPTIVE_DIFF_KEY, String(val));
  };

  const setStreakShieldAutoEnabled = (val: boolean) => {
    setStreakShieldAutoEnabledState(val);
    safeSetStorage(STREAK_SHIELD_KEY, String(val));
  };

  const setGraphicsMode = (mode: GraphicsQualityMode) => {
    setGraphicsModeState(mode);
    safeSetStorage(GRAPHICS_MODE_KEY, mode);

    if (mode === 'simple') {
      setParticlesEnabled(false);
      setGlowEnabled(false);
      setRtxEnabled(false);
      setAnimationStyle('smooth');
      setCardHoverLiftEnabled(false);
    } else if (mode === 'medium') {
      setParticlesEnabled(true);
      setParticleDensity('medium');
      setParticleSpeed('normal');
      setGlowEnabled(false);
      setRtxEnabled(false);
      setAnimationStyle('smooth');
      setCardHoverLiftEnabled(true);
    } else if (mode === 'performance') {
      setParticlesEnabled(true);
      setParticleDensity('low');
      setParticleSpeed('fast');
      setGlowEnabled(false);
      setRtxEnabled(false);
      setAnimationStyle('snappy');
      setAnimationIntensity('normal');
      setButtonBounceEnabled(true);
      setCardHoverLiftEnabled(true);
    } else if (mode === 'ultra') {
      if (isPerformanceModeActive()) {
        setPerformanceModeActive(false);
      }
      setParticlesEnabled(true);
      setParticleDensity('high');
      setParticleSpeed('normal');
      setParticleInteractive(true);
      setGlowEnabled(true);
      setRtxEnabledState(true);
      setRtxGlobalIlluminationState(true);
      setRtxReflectionsState(true);
      setRtxVolumetricBloomState(true);
      safeSetStorage(RTX_ENABLED_KEY, 'true');
      safeSetStorage(RTX_GI_KEY, 'true');
      safeSetStorage(RTX_REFLECTIONS_KEY, 'true');
      safeSetStorage(RTX_BLOOM_KEY, 'true');
      setAnimationStyle('bouncy');
      setAnimationIntensity('extra');
      setButtonBounceEnabled(true);
      setCardHoverLiftEnabled(true);
    }
  };

  const setRtxEnabled = (val: boolean) => {
    const next = computeNextRtxToggle(
      { rtxGlobalIllumination, rtxReflections, rtxVolumetricBloom },
      val
    );
    setRtxEnabledState(next.rtxEnabled);
    setRtxGlobalIlluminationState(next.rtxGlobalIllumination);
    setRtxReflectionsState(next.rtxReflections);
    setRtxVolumetricBloomState(next.rtxVolumetricBloom);
    safeSetStorage(RTX_ENABLED_KEY, String(next.rtxEnabled));
    safeSetStorage(RTX_GI_KEY, String(next.rtxGlobalIllumination));
    safeSetStorage(RTX_REFLECTIONS_KEY, String(next.rtxReflections));
    safeSetStorage(RTX_BLOOM_KEY, String(next.rtxVolumetricBloom));
    if (val && isPerformanceModeActive()) {
      setPerformanceModeActive(false);
    }
  };

  const setRtxGlobalIllumination = (val: boolean) => {
    setRtxGlobalIlluminationState(val);
    safeSetStorage(RTX_GI_KEY, String(val));
    if (val && isPerformanceModeActive()) {
      setPerformanceModeActive(false);
    }
  };

  const setRtxReflections = (val: boolean) => {
    setRtxReflectionsState(val);
    safeSetStorage(RTX_REFLECTIONS_KEY, String(val));
    if (val && isPerformanceModeActive()) {
      setPerformanceModeActive(false);
    }
  };

  const setRtxVolumetricBloom = (val: boolean) => {
    setRtxVolumetricBloomState(val);
    safeSetStorage(RTX_BLOOM_KEY, String(val));
    if (val && isPerformanceModeActive()) {
      setPerformanceModeActive(false);
    }
  };

  const setFpsCounterEnabled = (val: boolean) => {
    setFpsCounterEnabledState(val);
    safeSetStorage(FPS_COUNTER_KEY, String(val));
  };

  const setSoundVolume = (vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setSoundVolumeState(clamped);
    soundFx.setVolume(clamped);
    safeSetStorage(VOLUME_KEY, String(clamped));
  };

  const setQuestionLayout = (layout: QuestionLayoutStyle) => {
    setQuestionLayoutState(layout);
    safeSetStorage(LAYOUT_KEY, layout);
  };

  const setAutoReadQuestions = (val: boolean) => {
    setAutoReadQuestionsState(val);
    safeSetStorage(AUTOREAD_KEY, String(val));
  };

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    soundFx.playCorrect();

    setTheme(preset.theme);
    setAccent(preset.accent);
    setFontFamily(preset.fontFamily);
    setUiDensity(preset.uiDensity);
    setCardRadius(preset.cardRadius);
  };

  const capturePreviousSnapshot = () => {
    setPreviousThemeSnapshot({
      theme,
      activeWorld,
      fontFamily,
      typographyConfig,
      colorOverridesLight,
      colorOverridesDark,
      gradientConfig,
      componentStudio,
    });
  };

  const dismissThemeTransition = () => {
    if (transitionTimerRef.current) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setThemeTransition(null);
  };

  const setActiveWorld: ThemeContextType['setActiveWorld'] = (worldId, options = {}) => {
    const world = resolveVisualWorld(worldId);
    const { animate = true, applyWorldDefaults = true, targetMode = 'keep' } = options;
    capturePreviousSnapshot();

    setActiveWorldState(world.id);
    safeSetStorage(ACTIVE_WORLD_KEY, world.id);
    setActiveCustomThemeIdState(null);
    safeSetStorage(ACTIVE_CUSTOM_THEME_KEY, '');

    if (applyWorldDefaults) {
      setColorOverridesLightState({});
      setColorOverridesDarkState({});
      safeSetStorage(COLOR_OVERRIDES_LIGHT_KEY, '{}');
      safeSetStorage(COLOR_OVERRIDES_DARK_KEY, '{}');

      setComponentStudioState({ ...world.componentDefaults });
      safeSetStorage(COMPONENT_STUDIO_KEY, JSON.stringify(world.componentDefaults));

      setUiThemeState(world.legacyUiTheme as UiThemeId);
      safeSetStorage(UI_THEME_KEY, world.legacyUiTheme);
      setDesignSystemState(world.legacyDesignSystem as DesignSystemThemeId);
      safeSetStorage(DESIGN_SYSTEM_KEY, world.legacyDesignSystem);
      setUiStyleState(world.legacyUiStyle as UiStyleMode);
      safeSetStorage(UI_STYLE_KEY, world.legacyUiStyle);
      setAccentState(world.legacyAccent as AccentColor);
      safeSetStorage(ACCENT_KEY, world.legacyAccent);
      setCustomAccentHexState('');
      safeSetStorage('quizme_custom_accent_hex_v1', '');
      const particleMap: Record<string, ParticlePresetType> = {
        constellation: 'constellation',
        fireflies: 'fireflies',
        bubbles: 'bubbles',
        scholar_sparks: 'scholar_sparks',
        sakura: 'sakura',
        snowfall: 'snowfall',
        sakura_petals: 'sakura',
        confetti_sparks: 'scholar_sparks',
        neon_sparks: 'scholar_sparks',
        aurora_ribbons: 'constellation',
        starfield: 'constellation',
        subtle_dust: 'constellation',
      };
      const mappedParticle: ParticlePresetType =
        particleMap[world.pairedParticlePreset] || 'constellation';
      const mappedDensity: UiDensity =
        world.componentDefaults.density === 'compact' ? 'compact' : 'comfortable';
      const animMap: Record<'low' | 'medium' | 'high', AnimationIntensity> = {
        low: 'subtle',
        medium: 'normal',
        high: 'extra',
      };
      const mappedAnimIntensity: AnimationIntensity =
        animMap[world.componentDefaults.animationIntensity] || 'normal';

      setParticlePresetState(mappedParticle);
      safeSetStorage(PARTICLE_PRESET_KEY, mappedParticle);
      setFontFamilyState(world.typography.bodyFont);
      safeSetStorage(FONT_KEY, world.typography.bodyFont);
      setUiDensityState(mappedDensity);
      safeSetStorage(DENSITY_KEY, mappedDensity);
      setAnimationIntensityState(mappedAnimIntensity);
      safeSetStorage(ANIM_INTENSITY_KEY, mappedAnimIntensity);
      updateTypographyConfig({
        displayFont: world.typography.displayFont,
        headingFont: world.typography.headingFont,
        buttonFont: world.typography.buttonFont,
      });
    }

    if (targetMode === 'light' || targetMode === 'dark') {
      setTheme(targetMode);
    }

    if (animate && !reducedMotion && animationStyle !== 'minimal' && graphicsMode !== 'simple') {
      if (transitionTimerRef.current) window.clearTimeout(transitionTimerRef.current);
      const pal = resolvedTheme === 'dark' ? world.dark : world.light;
      setThemeTransition({
        active: true,
        worldId: world.id,
        worldName: world.name,
        worldCode: world.code,
        primaryHex: pal.primary,
        secondaryHex: pal.secondary,
      });
      soundFx.playThemeToggle();
      transitionTimerRef.current = window.setTimeout(() => {
        setThemeTransition(null);
      }, 920);
    } else {
      soundFx.playSelect();
    }
  };

  const setWorldColorSlot = (polarity: 'light' | 'dark', slot: ColorSlotKey, hex: string) => {
    const normalized = normalizeHexColor(hex);
    if (!normalized) return;
    if (polarity === 'dark') {
      setColorOverridesDarkState((prev) => {
        const next = { ...prev, [slot]: normalized };
        safeSetStorage(COLOR_OVERRIDES_DARK_KEY, JSON.stringify(next));
        return next;
      });
    } else {
      setColorOverridesLightState((prev) => {
        const next = { ...prev, [slot]: normalized };
        safeSetStorage(COLOR_OVERRIDES_LIGHT_KEY, JSON.stringify(next));
        return next;
      });
    }
  };

  const resetWorldColorOverrides = (polarity?: 'light' | 'dark') => {
    if (!polarity || polarity === 'light') {
      setColorOverridesLightState({});
      safeSetStorage(COLOR_OVERRIDES_LIGHT_KEY, '{}');
    }
    if (!polarity || polarity === 'dark') {
      setColorOverridesDarkState({});
      safeSetStorage(COLOR_OVERRIDES_DARK_KEY, '{}');
    }
  };

  const updateGradientConfig = (patch: Partial<GradientConfig>) => {
    setGradientConfigState((prev) => {
      const next: GradientConfig = {
        ...prev,
        ...patch,
        targets: patch.targets ? { ...prev.targets, ...patch.targets } : prev.targets,
      };
      safeSetStorage(GRADIENT_CONFIG_KEY, JSON.stringify(next));
      return next;
    });
  };

  const resetGradientConfig = () => {
    setGradientConfigState(DEFAULT_GRADIENT_CONFIG);
    safeSetStorage(GRADIENT_CONFIG_KEY, JSON.stringify(DEFAULT_GRADIENT_CONFIG));
  };

  const updateComponentStudio = (patch: Partial<ComponentStudioConfig>) => {
    setComponentStudioState((prev) => {
      const next: ComponentStudioConfig = { ...prev, ...patch };
      safeSetStorage(COMPONENT_STUDIO_KEY, JSON.stringify(next));
      return next;
    });
    if (patch.density) {
      const mappedDensity: UiDensity = patch.density === 'compact' ? 'compact' : 'comfortable';
      setUiDensityState(mappedDensity);
      safeSetStorage(DENSITY_KEY, mappedDensity);
    }
    if (patch.animationIntensity) {
      const animMap: Record<'low' | 'medium' | 'high', AnimationIntensity> = {
        low: 'subtle',
        medium: 'normal',
        high: 'extra',
      };
      const mappedIntensity = animMap[patch.animationIntensity] || 'normal';
      setAnimationIntensityState(mappedIntensity);
      safeSetStorage(ANIM_INTENSITY_KEY, mappedIntensity);
    }
  };

  const resetComponentStudio = () => {
    const world = resolveVisualWorld(activeWorld);
    setComponentStudioState({ ...world.componentDefaults });
    safeSetStorage(COMPONENT_STUDIO_KEY, JSON.stringify(world.componentDefaults));
  };

  const saveCustomTheme = (name: string): CustomThemeProfile => {
    const trimmed = name.trim().slice(0, 48) || `${resolveVisualWorld(activeWorld).name} Remix`;
    const now = new Date().toISOString();
    const profile: CustomThemeProfile = {
      id: `ctheme_${Date.now()}`,
      name: trimmed,
      baseWorldId: activeWorld,
      createdAt: now,
      updatedAt: now,
      colorsLight: { ...colorOverridesLight },
      colorsDark: { ...colorOverridesDark },
      gradient: { ...gradientConfig },
      typography: {
        appFont: fontFamily,
        headingFont: typographyConfig.headingFont,
        displayFont: typographyConfig.displayFont,
        buttonFont: typographyConfig.buttonFont,
        fontSizePx: typographyConfig.fontSizePx,
        fontWeight: typographyConfig.fontWeight,
        lineHeight: typographyConfig.lineHeight,
        letterSpacingEm: typographyConfig.letterSpacingEm,
      },
      components: { ...componentStudio },
    };
    setCustomThemesState((prev) => {
      const next = [profile, ...prev].slice(0, 20);
      safeSetStorage(CUSTOM_THEMES_KEY, JSON.stringify(next));
      return next;
    });
    setActiveCustomThemeIdState(profile.id);
    safeSetStorage(ACTIVE_CUSTOM_THEME_KEY, profile.id);
    return profile;
  };

  const duplicateCustomTheme = (id: string): CustomThemeProfile | null => {
    const src = customThemes.find((t) => t.id === id);
    if (!src) return null;
    const now = new Date().toISOString();
    const copy: CustomThemeProfile = {
      ...src,
      id: `ctheme_${Date.now()}`,
      name: `${src.name} (Copy)`.slice(0, 48),
      createdAt: now,
      updatedAt: now,
    };
    setCustomThemesState((prev) => {
      const next = [copy, ...prev].slice(0, 20);
      safeSetStorage(CUSTOM_THEMES_KEY, JSON.stringify(next));
      return next;
    });
    return copy;
  };

  const renameCustomTheme = (id: string, name: string) => {
    const trimmed = name.trim().slice(0, 48);
    if (!trimmed) return;
    setCustomThemesState((prev) => {
      const next = prev.map((t) =>
        t.id === id ? { ...t, name: trimmed, updatedAt: new Date().toISOString() } : t
      );
      safeSetStorage(CUSTOM_THEMES_KEY, JSON.stringify(next));
      return next;
    });
  };

  const deleteCustomTheme = (id: string) => {
    setCustomThemesState((prev) => {
      const next = prev.filter((t) => t.id !== id);
      safeSetStorage(CUSTOM_THEMES_KEY, JSON.stringify(next));
      return next;
    });
    if (activeCustomThemeId === id) {
      setActiveCustomThemeIdState(null);
      safeSetStorage(ACTIVE_CUSTOM_THEME_KEY, '');
    }
  };

  const applyCustomTheme = (id: string) => {
    const found = customThemes.find((t) => t.id === id);
    if (!found) return;
    capturePreviousSnapshot();
    setActiveWorld(found.baseWorldId, { animate: true, applyWorldDefaults: false });
    setColorOverridesLightState(found.colorsLight || {});
    setColorOverridesDarkState(found.colorsDark || {});
    safeSetStorage(COLOR_OVERRIDES_LIGHT_KEY, JSON.stringify(found.colorsLight || {}));
    safeSetStorage(COLOR_OVERRIDES_DARK_KEY, JSON.stringify(found.colorsDark || {}));
    if (found.gradient) {
      setGradientConfigState({ ...DEFAULT_GRADIENT_CONFIG, ...found.gradient });
      safeSetStorage(GRADIENT_CONFIG_KEY, JSON.stringify(found.gradient));
    }
    if (found.components) {
      const world = resolveVisualWorld(found.baseWorldId);
      const mergedComp = { ...world.componentDefaults, ...found.components };
      setComponentStudioState(mergedComp);
      safeSetStorage(COMPONENT_STUDIO_KEY, JSON.stringify(mergedComp));
    }
    if (found.typography) {
      if (found.typography.appFont) setFontFamily(found.typography.appFont);
      updateTypographyConfig({
        ...(found.typography.headingFont ? { headingFont: found.typography.headingFont } : {}),
        ...(found.typography.displayFont ? { displayFont: found.typography.displayFont } : {}),
        ...(found.typography.buttonFont ? { buttonFont: found.typography.buttonFont } : {}),
        ...(found.typography.fontSizePx ? { fontSizePx: found.typography.fontSizePx } : {}),
        ...(found.typography.fontWeight ? { fontWeight: found.typography.fontWeight } : {}),
        ...(found.typography.lineHeight ? { lineHeight: found.typography.lineHeight } : {}),
        ...(found.typography.letterSpacingEm !== undefined
          ? { letterSpacingEm: found.typography.letterSpacingEm }
          : {}),
      });
    }
    setActiveCustomThemeIdState(found.id);
    safeSetStorage(ACTIVE_CUSTOM_THEME_KEY, found.id);
  };

  const restorePreviousThemeSettings = (): boolean => {
    if (!previousThemeSnapshot) return false;
    const snap = previousThemeSnapshot;
    setTheme(snap.theme);
    setActiveWorldState(snap.activeWorld);
    safeSetStorage(ACTIVE_WORLD_KEY, snap.activeWorld);
    setFontFamily(snap.fontFamily);
    setTypographyConfigState(snap.typographyConfig);
    safeSetStorage(TYPOGRAPHY_CONFIG_STORAGE_KEY, JSON.stringify(snap.typographyConfig));
    setColorOverridesLightState(snap.colorOverridesLight);
    setColorOverridesDarkState(snap.colorOverridesDark);
    safeSetStorage(COLOR_OVERRIDES_LIGHT_KEY, JSON.stringify(snap.colorOverridesLight));
    safeSetStorage(COLOR_OVERRIDES_DARK_KEY, JSON.stringify(snap.colorOverridesDark));
    setGradientConfigState(snap.gradientConfig);
    safeSetStorage(GRADIENT_CONFIG_KEY, JSON.stringify(snap.gradientConfig));
    setComponentStudioState(snap.componentStudio);
    safeSetStorage(COMPONENT_STUDIO_KEY, JSON.stringify(snap.componentStudio));
    setPreviousThemeSnapshot(null);
    return true;
  };

  const resetWorldToDefaults = () => {
    capturePreviousSnapshot();
    const world = resolveVisualWorld(activeWorld);
    resetWorldColorOverrides();
    resetGradientConfig();
    setComponentStudioState({ ...world.componentDefaults });
    safeSetStorage(COMPONENT_STUDIO_KEY, JSON.stringify(world.componentDefaults));
    setFontFamily(world.typography.bodyFont);
    updateTypographyConfig({
      displayFont: world.typography.displayFont,
      headingFont: world.typography.headingFont,
      buttonFont: world.typography.buttonFont,
      fontSizePx: DEFAULT_TYPOGRAPHY_CONFIG.fontSizePx,
      fontWeight: DEFAULT_TYPOGRAPHY_CONFIG.fontWeight,
      lineHeight: DEFAULT_TYPOGRAPHY_CONFIG.lineHeight,
      letterSpacingEm: DEFAULT_TYPOGRAPHY_CONFIG.letterSpacingEm,
    });
    setCustomAccentHex('');
    setActiveCustomThemeIdState(null);
    safeSetStorage(ACTIVE_CUSTOM_THEME_KEY, '');
  };

  const exportThemeCloudPayload = (): Record<string, any> => ({
    theme,
    themeScheduleEnabled,
    themeScheduleLightStart,
    themeScheduleDarkStart,
    accent,
    customAccentHex,
    designSystem,
    uiTheme,
    uiStyle,
    activeWorld,
    colorOverridesLight,
    colorOverridesDark,
    gradientConfig,
    componentStudio,
    customThemes,
    activeCustomThemeId,
    fontFamily,
    typographyConfig,
    uiDensity,
    cardRadius,
    highContrast,
    reducedMotion,
    animationStyle,
    animationIntensity,
    buttonBounceEnabled,
    cardHoverLiftEnabled,
    cardDecorationsEnabled,
    mascotAnimationsEnabled,
    animatedBackgroundsEnabled,
    decorativeEffectsEnabled,
    soundSyncEnabled,
    respectOsReducedMotion,
    confettiEnabled,
    particlesEnabled,
    particlePreset,
    particleDensity,
    particleSpeed,
    particleInteractive,
    glowEnabled,
    ambientOrbsEnabled,
    eyeComfortWarmth,
    adaptiveDifficultyEnabled,
    streakShieldAutoEnabled,
    graphicsMode,
    rtxEnabled,
    rtxGlobalIllumination,
    rtxReflections,
    rtxVolumetricBloom,
    fpsCounterEnabled,
    soundVolume,
    questionLayout,
    autoReadQuestions,
  });

  const applyCloudThemeSettings = (savedSettings: Record<string, any> | null | undefined) => {
    if (!savedSettings || typeof savedSettings !== 'object') return;
    suppressSettingsSignalRef.current = true;
    if (savedSettings.theme === 'light' || savedSettings.theme === 'dark' || savedSettings.theme === 'system') {
      setThemeState(savedSettings.theme);
      safeSetStorage(THEME_KEY, savedSettings.theme);
    }
    if (typeof savedSettings.themeScheduleEnabled === 'boolean') {
      setThemeScheduleEnabledState(savedSettings.themeScheduleEnabled);
      safeSetStorage(THEME_SCHED_ENABLED_KEY, String(savedSettings.themeScheduleEnabled));
    }
    if (typeof savedSettings.themeScheduleLightStart === 'string') {
      setThemeScheduleLightStartState(savedSettings.themeScheduleLightStart);
      safeSetStorage(THEME_SCHED_LIGHT_KEY, savedSettings.themeScheduleLightStart);
    }
    if (typeof savedSettings.themeScheduleDarkStart === 'string') {
      setThemeScheduleDarkStartState(savedSettings.themeScheduleDarkStart);
      safeSetStorage(THEME_SCHED_DARK_KEY, savedSettings.themeScheduleDarkStart);
    }
    if (savedSettings.accent && ACCENT_PALETTES[savedSettings.accent as AccentColor]) {
      setAccentState(savedSettings.accent as AccentColor);
      safeSetStorage(ACCENT_KEY, savedSettings.accent);
    }
    if (typeof savedSettings.customAccentHex === 'string') {
      setCustomAccentHexState(savedSettings.customAccentHex);
      safeSetStorage('quizme_custom_accent_hex_v1', savedSettings.customAccentHex);
    }
    if (savedSettings.designSystem && DESIGN_SYSTEM_THEMES.some((d) => d.id === savedSettings.designSystem)) {
      setDesignSystemState(savedSettings.designSystem);
      safeSetStorage(DESIGN_SYSTEM_KEY, savedSettings.designSystem);
    }
    if (savedSettings.uiTheme && UI_THEME_CATALOG.some((t) => t.id === savedSettings.uiTheme)) {
      setUiThemeState(savedSettings.uiTheme);
      safeSetStorage(UI_THEME_KEY, savedSettings.uiTheme);
    }
    if (savedSettings.uiStyle && UI_STYLE_CATALOG.some((s) => s.id === savedSettings.uiStyle)) {
      setUiStyleState(savedSettings.uiStyle);
      safeSetStorage(UI_STYLE_KEY, savedSettings.uiStyle);
    }
    if (savedSettings.activeWorld && VISUAL_WORLDS.some((w) => w.id === savedSettings.activeWorld)) {
      setActiveWorldState(savedSettings.activeWorld);
      safeSetStorage(ACTIVE_WORLD_KEY, savedSettings.activeWorld);
    }
    if (savedSettings.colorOverridesLight && typeof savedSettings.colorOverridesLight === 'object') {
      setColorOverridesLightState(savedSettings.colorOverridesLight);
      safeSetStorage(COLOR_OVERRIDES_LIGHT_KEY, JSON.stringify(savedSettings.colorOverridesLight));
    }
    if (savedSettings.colorOverridesDark && typeof savedSettings.colorOverridesDark === 'object') {
      setColorOverridesDarkState(savedSettings.colorOverridesDark);
      safeSetStorage(COLOR_OVERRIDES_DARK_KEY, JSON.stringify(savedSettings.colorOverridesDark));
    }
    if (savedSettings.gradientConfig && typeof savedSettings.gradientConfig === 'object') {
      const mergedGrad = { ...DEFAULT_GRADIENT_CONFIG, ...savedSettings.gradientConfig };
      setGradientConfigState(mergedGrad);
      safeSetStorage(GRADIENT_CONFIG_KEY, JSON.stringify(mergedGrad));
    }
    if (savedSettings.componentStudio && typeof savedSettings.componentStudio === 'object') {
      const mergedComp = { ...DEFAULT_COMPONENT_STUDIO, ...savedSettings.componentStudio };
      setComponentStudioState(mergedComp);
      safeSetStorage(COMPONENT_STUDIO_KEY, JSON.stringify(mergedComp));
    }
    if (Array.isArray(savedSettings.customThemes)) {
      setCustomThemesState(savedSettings.customThemes);
      safeSetStorage(CUSTOM_THEMES_KEY, JSON.stringify(savedSettings.customThemes));
    }
    if (typeof savedSettings.activeCustomThemeId === 'string') {
      setActiveCustomThemeIdState(savedSettings.activeCustomThemeId);
      safeSetStorage(ACTIVE_CUSTOM_THEME_KEY, savedSettings.activeCustomThemeId);
    }
    if (savedSettings.fontFamily && (FONT_CATALOG.some((f) => f.id === savedSettings.fontFamily) || String(savedSettings.fontFamily).startsWith('custom_'))) {
      setFontFamilyState(savedSettings.fontFamily);
      safeSetStorage(FONT_KEY, savedSettings.fontFamily);
    }
    if (savedSettings.typographyConfig && typeof savedSettings.typographyConfig === 'object') {
      const merged = { ...DEFAULT_TYPOGRAPHY_CONFIG, ...savedSettings.typographyConfig };
      setTypographyConfigState(merged);
      safeSetStorage(TYPOGRAPHY_CONFIG_STORAGE_KEY, JSON.stringify(merged));
    }
    if (savedSettings.uiDensity === 'compact' || savedSettings.uiDensity === 'comfortable') {
      setUiDensityState(savedSettings.uiDensity);
      safeSetStorage(DENSITY_KEY, savedSettings.uiDensity);
    }
    if (['3xl', '2xl', 'xl', 'md'].includes(savedSettings.cardRadius)) {
      setCardRadiusState(savedSettings.cardRadius);
      safeSetStorage(RADIUS_KEY, savedSettings.cardRadius);
    }
    if (typeof savedSettings.highContrast === 'boolean') {
      setHighContrastState(savedSettings.highContrast);
      safeSetStorage(CONTRAST_KEY, String(savedSettings.highContrast));
    }
    if (typeof savedSettings.reducedMotion === 'boolean') {
      setReducedMotionState(savedSettings.reducedMotion);
      safeSetStorage(MOTION_KEY, String(savedSettings.reducedMotion));
    }
    if (['bouncy', 'smooth', 'snappy', 'minimal'].includes(savedSettings.animationStyle)) {
      setAnimationStyleState(savedSettings.animationStyle);
      safeSetStorage(ANIM_STYLE_KEY, savedSettings.animationStyle);
    }
    if (['subtle', 'normal', 'extra'].includes(savedSettings.animationIntensity)) {
      setAnimationIntensityState(savedSettings.animationIntensity);
      safeSetStorage(ANIM_INTENSITY_KEY, savedSettings.animationIntensity);
    }
    if (typeof savedSettings.buttonBounceEnabled === 'boolean') {
      setButtonBounceEnabledState(savedSettings.buttonBounceEnabled);
      safeSetStorage(BTN_BOUNCE_KEY, String(savedSettings.buttonBounceEnabled));
    }
    if (typeof savedSettings.cardHoverLiftEnabled === 'boolean') {
      setCardHoverLiftEnabledState(savedSettings.cardHoverLiftEnabled);
      safeSetStorage(CARD_LIFT_KEY, String(savedSettings.cardHoverLiftEnabled));
    }
    if (typeof savedSettings.cardDecorationsEnabled === 'boolean') {
      setCardDecorationsEnabledState(savedSettings.cardDecorationsEnabled);
      safeSetStorage(CARD_DECORATIONS_KEY, String(savedSettings.cardDecorationsEnabled));
    }
    if (typeof savedSettings.mascotAnimationsEnabled === 'boolean') {
      setMascotAnimationsEnabledState(savedSettings.mascotAnimationsEnabled);
      safeSetStorage(MASCOT_ANIM_KEY, String(savedSettings.mascotAnimationsEnabled));
    }
    if (typeof savedSettings.animatedBackgroundsEnabled === 'boolean') {
      setAnimatedBackgroundsEnabledState(savedSettings.animatedBackgroundsEnabled);
      safeSetStorage(ANIMATED_BG_KEY, String(savedSettings.animatedBackgroundsEnabled));
    }
    if (typeof savedSettings.decorativeEffectsEnabled === 'boolean') {
      setDecorativeEffectsEnabledState(savedSettings.decorativeEffectsEnabled);
      safeSetStorage(DECORATIVE_FX_KEY, String(savedSettings.decorativeEffectsEnabled));
    }
    if (typeof savedSettings.soundSyncEnabled === 'boolean') {
      setSoundSyncEnabledState(savedSettings.soundSyncEnabled);
      safeSetStorage(SOUND_SYNC_KEY, String(savedSettings.soundSyncEnabled));
    }
    if (typeof savedSettings.respectOsReducedMotion === 'boolean') {
      setRespectOsReducedMotionState(savedSettings.respectOsReducedMotion);
      safeSetStorage(RESPECT_OS_MOTION_KEY, String(savedSettings.respectOsReducedMotion));
    }
    if (typeof savedSettings.confettiEnabled === 'boolean') {
      setConfettiEnabledState(savedSettings.confettiEnabled);
      safeSetStorage(CONFETTI_KEY, String(savedSettings.confettiEnabled));
    }
    if (typeof savedSettings.particlesEnabled === 'boolean') {
      setParticlesEnabledState(savedSettings.particlesEnabled);
      safeSetStorage(PARTICLES_ENABLED_KEY, String(savedSettings.particlesEnabled));
    }
    if (savedSettings.particlePreset && PARTICLE_PRESET_CATALOG.some((p) => p.id === savedSettings.particlePreset)) {
      setParticlePresetState(savedSettings.particlePreset);
      safeSetStorage(PARTICLE_PRESET_KEY, savedSettings.particlePreset);
    }
    if (['low', 'medium', 'high'].includes(savedSettings.particleDensity)) {
      setParticleDensityState(savedSettings.particleDensity);
      safeSetStorage(PARTICLE_DENSITY_KEY, savedSettings.particleDensity);
    }
    if (['slow', 'normal', 'fast'].includes(savedSettings.particleSpeed)) {
      setParticleSpeedState(savedSettings.particleSpeed);
      safeSetStorage(PARTICLE_SPEED_KEY, savedSettings.particleSpeed);
    }
    if (typeof savedSettings.particleInteractive === 'boolean') {
      setParticleInteractiveState(savedSettings.particleInteractive);
      safeSetStorage(PARTICLE_INTERACTIVE_KEY, String(savedSettings.particleInteractive));
    }
    if (typeof savedSettings.glowEnabled === 'boolean') {
      setGlowEnabledState(savedSettings.glowEnabled);
      safeSetStorage(GLOW_ENABLED_KEY, String(savedSettings.glowEnabled));
    }
    if (typeof savedSettings.ambientOrbsEnabled === 'boolean') {
      setAmbientOrbsEnabledState(savedSettings.ambientOrbsEnabled);
      safeSetStorage(AMBIENT_ORBS_KEY, String(savedSettings.ambientOrbsEnabled));
    }
    if (typeof savedSettings.eyeComfortWarmth === 'number') {
      const clamped = Math.max(0, Math.min(40, savedSettings.eyeComfortWarmth));
      setEyeComfortWarmthState(clamped);
      safeSetStorage(EYE_WARMTH_KEY, String(clamped));
    }
    if (typeof savedSettings.adaptiveDifficultyEnabled === 'boolean') {
      setAdaptiveDifficultyEnabledState(savedSettings.adaptiveDifficultyEnabled);
      safeSetStorage(ADAPTIVE_DIFF_KEY, String(savedSettings.adaptiveDifficultyEnabled));
    }
    if (typeof savedSettings.streakShieldAutoEnabled === 'boolean') {
      setStreakShieldAutoEnabledState(savedSettings.streakShieldAutoEnabled);
      safeSetStorage(STREAK_SHIELD_KEY, String(savedSettings.streakShieldAutoEnabled));
    }
    if (['simple', 'medium', 'performance', 'ultra'].includes(savedSettings.graphicsMode)) {
      setGraphicsModeState(savedSettings.graphicsMode);
      safeSetStorage(GRAPHICS_MODE_KEY, savedSettings.graphicsMode);
    }
    if (typeof savedSettings.rtxEnabled === 'boolean') {
      setRtxEnabledState(savedSettings.rtxEnabled);
      safeSetStorage(RTX_ENABLED_KEY, String(savedSettings.rtxEnabled));
    }
    if (typeof savedSettings.rtxGlobalIllumination === 'boolean') {
      setRtxGlobalIlluminationState(savedSettings.rtxGlobalIllumination);
      safeSetStorage(RTX_GI_KEY, String(savedSettings.rtxGlobalIllumination));
    }
    if (typeof savedSettings.rtxReflections === 'boolean') {
      setRtxReflectionsState(savedSettings.rtxReflections);
      safeSetStorage(RTX_REFLECTIONS_KEY, String(savedSettings.rtxReflections));
    }
    if (typeof savedSettings.rtxVolumetricBloom === 'boolean') {
      setRtxVolumetricBloomState(savedSettings.rtxVolumetricBloom);
      safeSetStorage(RTX_BLOOM_KEY, String(savedSettings.rtxVolumetricBloom));
    }
    if (typeof savedSettings.fpsCounterEnabled === 'boolean') {
      setFpsCounterEnabledState(savedSettings.fpsCounterEnabled);
      safeSetStorage(FPS_COUNTER_KEY, String(savedSettings.fpsCounterEnabled));
    }
    if (typeof savedSettings.soundVolume === 'number') {
      const clampedVol = Math.max(0, Math.min(1, savedSettings.soundVolume));
      setSoundVolumeState(clampedVol);
      soundFx.setVolume(clampedVol);
      safeSetStorage(VOLUME_KEY, String(clampedVol));
    }
    if (['stacked', 'split', 'focus'].includes(savedSettings.questionLayout)) {
      setQuestionLayoutState(savedSettings.questionLayout);
      safeSetStorage(LAYOUT_KEY, savedSettings.questionLayout);
    }
    if (typeof savedSettings.autoReadQuestions === 'boolean') {
      setAutoReadQuestionsState(savedSettings.autoReadQuestions);
      safeSetStorage(AUTOREAD_KEY, String(savedSettings.autoReadQuestions));
    }
  };

  const resetAllSettings = () => {
    soundFx.playClick();
    setTheme('light');
    setThemeScheduleEnabled(false);
    setThemeScheduleLightStart('07:00');
    setThemeScheduleDarkStart('19:00');
    setCustomAccentHex('');
    setAccent('indigo');
    resetTypographyDefaults();
    setUiDensity('comfortable');
    setCardRadius('3xl');
    setHighContrast(false);
    setReducedMotion(false);
    setAnimationStyle('bouncy');
    setAnimationIntensity('normal');
    setButtonBounceEnabled(true);
    setCardHoverLiftEnabled(true);
    setCardDecorationsEnabled(true);
    setMascotAnimationsEnabled(true);
    setAnimatedBackgroundsEnabled(true);
    setDecorativeEffectsEnabled(true);
    setSoundSyncEnabled(true);
    setRespectOsReducedMotion(true);
    setConfettiEnabled(true);
    setParticlesEnabled(true);
    setParticlePreset('constellation');
    setParticleDensity('medium');
    setParticleSpeed('normal');
    setParticleInteractive(true);
    setGlowEnabled(false);
    setAmbientOrbsEnabled(false);
    setEyeComfortWarmth(0);
    setAdaptiveDifficultyEnabled(true);
    setStreakShieldAutoEnabled(true);
    setGraphicsMode('performance');
    setRtxEnabledState(false);
    setRtxGlobalIlluminationState(false);
    setRtxReflectionsState(false);
    setRtxVolumetricBloomState(false);
    safeSetStorage(RTX_ENABLED_KEY, 'false');
    safeSetStorage(RTX_GI_KEY, 'false');
    safeSetStorage(RTX_REFLECTIONS_KEY, 'false');
    safeSetStorage(RTX_BLOOM_KEY, 'false');
    setFpsCounterEnabled(false);
    setSoundVolume(0.85);
    setQuestionLayout('stacked');
    setAutoReadQuestions(false);
    setDesignSystem('stripe');
    setActiveWorld('modern_atelier', { animate: false, applyWorldDefaults: true });
    resetGradientConfig();
  };

  const currentAccentConfig = ACCENT_PALETTES[accent] || ACCENT_PALETTES.indigo;
  const currentDesignSystemMeta = resolveDesignSystemMeta(designSystem);
  const activeWorldMeta = resolveVisualWorld(
    worldPreviewOverride ? worldPreviewOverride.worldId : activeWorld
  );
  const effectivePolarityForContext: 'light' | 'dark' = worldPreviewOverride?.polarity
    ? worldPreviewOverride.polarity
    : resolvedTheme;
  const effectivePalette = resolveEffectivePalette(
    activeWorldMeta,
    effectivePolarityForContext,
    effectivePolarityForContext === 'dark' ? colorOverridesDark : colorOverridesLight
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        setTheme,
        toggleTheme,
        themeScheduleEnabled,
        setThemeScheduleEnabled,
        themeScheduleLightStart,
        setThemeScheduleLightStart,
        themeScheduleDarkStart,
        setThemeScheduleDarkStart,
        applyCloudThemeSettings,
        accent,
        setAccent,
        fontFamily,
        setFontFamily,
        customFonts,
        importCustomFont,
        removeCustomFont,
        renameCustomFont,
        toggleFavouriteCustomFont,
        assignCustomFontCollection,
        typographyConfig,
        updateTypographyConfig,
        applyTypographyPreset,
        resetTypographyDefaults,
        uiStyle,
        setUiStyle,
        uiTheme,
        setUiTheme,
        designSystem,
        setDesignSystem,
        currentDesignSystemMeta,
        uiDensity,
        setUiDensity,
        cardRadius,
        setCardRadius,
        highContrast,
        setHighContrast,
        reducedMotion,
        setReducedMotion,
        animationStyle,
        setAnimationStyle,
        animationIntensity,
        setAnimationIntensity,
        buttonBounceEnabled,
        setButtonBounceEnabled,
        cardHoverLiftEnabled,
        setCardHoverLiftEnabled,
        cardDecorationsEnabled,
        setCardDecorationsEnabled,
        shuffleCardDecorations,
        mascotAnimationsEnabled,
        setMascotAnimationsEnabled,
        animatedBackgroundsEnabled,
        setAnimatedBackgroundsEnabled,
        decorativeEffectsEnabled,
        setDecorativeEffectsEnabled,
        soundSyncEnabled,
        setSoundSyncEnabled,
        respectOsReducedMotion,
        setRespectOsReducedMotion,
        confettiEnabled,
        setConfettiEnabled,
        particlesEnabled,
        setParticlesEnabled,
        particlePreset,
        setParticlePreset,
        particleDensity,
        setParticleDensity,
        particleSpeed,
        setParticleSpeed,
        particleInteractive,
        setParticleInteractive,
        glowEnabled,
        setGlowEnabled,
        ambientOrbsEnabled,
        setAmbientOrbsEnabled,
        eyeComfortWarmth,
        setEyeComfortWarmth,
        adaptiveDifficultyEnabled,
        setAdaptiveDifficultyEnabled,
        streakShieldAutoEnabled,
        setStreakShieldAutoEnabled,
        graphicsMode,
        setGraphicsMode,
        rtxEnabled,
        setRtxEnabled,
        rtxGlobalIllumination,
        setRtxGlobalIllumination,
        rtxReflections,
        setRtxReflections,
        rtxVolumetricBloom,
        setRtxVolumetricBloom,
        fpsCounterEnabled,
        setFpsCounterEnabled,
        soundVolume,
        setSoundVolume,
        questionLayout,
        setQuestionLayout,
        autoReadQuestions,
        setAutoReadQuestions,
        currentAccentConfig,
        customAccentHex,
        setCustomAccentHex,
        applyPreset,
        resetAllSettings,
        activeWorld,
        activeWorldMeta,
        setActiveWorld,
        worldPreviewOverride,
        setWorldPreviewOverride,
        colorOverridesLight,
        colorOverridesDark,
        effectivePalette,
        setWorldColorSlot,
        resetWorldColorOverrides,
        gradientConfig,
        updateGradientConfig,
        resetGradientConfig,
        componentStudio,
        updateComponentStudio,
        resetComponentStudio,
        customThemes,
        activeCustomThemeId,
        saveCustomTheme,
        duplicateCustomTheme,
        renameCustomTheme,
        deleteCustomTheme,
        applyCustomTheme,
        canRestorePreviousTheme: previousThemeSnapshot !== null,
        restorePreviousThemeSettings,
        resetWorldToDefaults,
        themeTransition,
        dismissThemeTransition,
        exportThemeCloudPayload,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};


