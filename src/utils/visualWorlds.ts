import {
  computeAccessibleAccentInk,
  computeContrastRatio,
  normalizeHexColor,
} from './themeEngine';

export type BackgroundPatternChoice =
  | 'world_default'
  | 'none'
  | 'dots'
  | 'grid'
  | 'halftone'
  | 'wood_grain'
  | 'waves'
  | 'stars'
  | 'sakura'
  | 'paper';

export type ButtonShapeChoice =
  | 'rounded'
  | 'pill'
  | 'sharp'
  | 'tactile3d'
  | 'comic'
  | 'chamfered';

export type ColorSlotKey =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'accent'
  | 'bg'
  | 'surface'
  | 'card'
  | 'nav'
  | 'border'
  | 'text'
  | 'button';

export type IconStyleChoice = 'outlined' | 'filled' | 'duotone' | 'rounded';
export type MascotPlacementChoice = 'floating' | 'docked' | 'header' | 'hidden';
export type NavLayoutChoice = 'sidebar' | 'topbar' | 'pill' | 'editorial';
export type ShadowIntensityChoice = 'none' | 'soft' | 'crisp' | 'deep';
export type SurfaceElevationChoice = 'flat' | 'lifted' | 'floating' | 'layered';

export type VisualWorldId =
  | 'modern_atelier'
  | 'woodland_sanctuary'
  | 'comic_chaos'
  | 'tropical_paradise'
  | 'aurora_dreams'
  | 'neon_arcade'
  | 'celestial_observatory'
  | 'sakura_serenity'
  | 'abyss_explorer'
  | 'royal_academia'
  | 'storybook_kingdom';

export interface ComponentStudioConfig {
  navLayout: NavLayoutChoice | string;
  buttonShape: ButtonShapeChoice | string;
  shadowIntensity: ShadowIntensityChoice | string;
  surfaceElevation: SurfaceElevationChoice | string;
  backgroundPattern: BackgroundPatternChoice | string;
  iconStyle: IconStyleChoice | string;
  mascotPlacement: MascotPlacementChoice | string;
  decorativeElements: boolean;
  density: 'compact' | 'comfortable' | 'spacious';
  animationIntensity: 'low' | 'medium' | 'high';
  [key: string]: unknown;
}

export interface GradientConfig {
  enabled: boolean;
  angle: number;
  stops?: string[];
  blendMode?: string;
  targets?: {
    bg?: boolean;
    card?: boolean;
    button?: boolean;
    nav?: boolean;
  };
  [key: string]: unknown;
}

export type CustomThemeProfile = Record<string, any>;

export interface WorldColorPalette {
  bg: string;
  surface: string;
  card: string;
  nav: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  secondary: string;
  tertiary: string;
  accent: string;
  button: string;
  heroBg?: string;
}

export interface WorldTypographyConfig {
  bodyFont: string;
  displayFont: string;
  headingFont: string;
  buttonFont: string;
}

export interface VisualWorldDefinition {
  id: VisualWorldId;
  code: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  recommendedMode: 'light' | 'dark';
  heroGradientLight: string;
  heroGradientDark: string;
  light: WorldColorPalette;
  dark: WorldColorPalette;
  legacyUiTheme: string;
  legacyDesignSystem: string;
  legacyUiStyle: string;
  legacyAccent: string;
  pairedParticlePreset: string;
  typography: WorldTypographyConfig;
  componentDefaults: ComponentStudioConfig;
}

export const DEFAULT_COMPONENT_STUDIO: ComponentStudioConfig = {
  navLayout: 'sidebar',
  buttonShape: 'rounded',
  shadowIntensity: 'soft',
  surfaceElevation: 'lifted',
  backgroundPattern: 'world_default',
  iconStyle: 'outlined',
  mascotPlacement: 'floating',
  decorativeElements: true,
  density: 'comfortable',
  animationIntensity: 'medium',
};

export const DEFAULT_GRADIENT_CONFIG: GradientConfig = {
  enabled: false,
  angle: 135,
  targets: {
    bg: false,
    card: false,
    button: false,
    nav: false,
  },
};

export const VISUAL_WORLDS: VisualWorldDefinition[] = [
  {
    id: 'modern_atelier',
    code: 'MA-01',
    name: 'Modern Atelier',
    tagline: 'Crisp Studio Architecture',
    description:
      'Balanced SaaS surfaces with cobalt-indigo hierarchy, muted teal clarity, and high-legibility ink across every density.',
    category: 'Atelier',
    recommendedMode: 'light',
    heroGradientLight: 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 55%, #0F766E 100%)',
    heroGradientDark: 'linear-gradient(135deg, #0F172A 0%, #312E81 55%, #115E59 100%)',
    light: {
      bg: '#F4F7FB',
      surface: '#EBF0F7',
      card: '#FFFFFF',
      nav: '#FFFFFF',
      border: '#D3DCE8',
      text: '#0F172A',
      textSecondary: '#334155',
      textMuted: '#475569',
      primary: '#4338CA',
      secondary: '#0F766E',
      tertiary: '#D97706',
      accent: '#4F46E5',
      button: '#4338CA',
      heroBg: 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 55%, #0F766E 100%)',
    },
    dark: {
      bg: '#090E1A',
      surface: '#131C2E',
      card: '#0F1625',
      nav: '#0B111E',
      border: '#25324B',
      text: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      primary: '#818CF8',
      secondary: '#2DD4BF',
      tertiary: '#FBBF24',
      accent: '#6366F1',
      button: '#4F46E5',
      heroBg: 'linear-gradient(135deg, #0F172A 0%, #312E81 55%, #115E59 100%)',
    },
    legacyUiTheme: 'comic_pop',
    legacyDesignSystem: 'stripe',
    legacyUiStyle: 'modern',
    legacyAccent: 'indigo',
    pairedParticlePreset: 'constellation',
    typography: {
      bodyFont: 'plus_jakarta',
      displayFont: 'outfit',
      headingFont: 'outfit',
      buttonFont: 'plus_jakarta',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'rounded',
      surfaceElevation: 'lifted',
      shadowIntensity: 'soft',
      backgroundPattern: 'world_default',
    },
  },
  {
    id: 'woodland_sanctuary',
    code: 'WS-02',
    name: 'Woodland Sanctuary',
    tagline: 'Sunlit Timber & Botanical Focus',
    description:
      'Warm oat-parchment reading decks paired with deep pine ink and amber-moss focus cues for relaxed marathon study.',
    category: 'Botanical',
    recommendedMode: 'light',
    heroGradientLight: 'linear-gradient(135deg, #14532D 0%, #166534 55%, #92400E 100%)',
    heroGradientDark: 'linear-gradient(135deg, #092616 0%, #14532D 55%, #78350F 100%)',
    light: {
      bg: '#F4F1EA',
      surface: '#EAE5D9',
      card: '#FCF9F2',
      nav: '#FAF7EF',
      border: '#D5CCB9',
      text: '#1B2A1F',
      textSecondary: '#35493A',
      textMuted: '#4C6252',
      primary: '#166534',
      secondary: '#B45309',
      tertiary: '#0F766E',
      accent: '#15803D',
      button: '#166534',
      heroBg: 'linear-gradient(135deg, #14532D 0%, #166534 55%, #92400E 100%)',
    },
    dark: {
      bg: '#0E1913',
      surface: '#182A20',
      card: '#13221A',
      nav: '#0F1C15',
      border: '#2A4334',
      text: '#ECFDF5',
      textSecondary: '#C6E7D5',
      textMuted: '#8DB89F',
      primary: '#4ADE80',
      secondary: '#FBBF24',
      tertiary: '#2DD4BF',
      accent: '#22C55E',
      button: '#15803D',
      heroBg: 'linear-gradient(135deg, #092616 0%, #14532D 55%, #78350F 100%)',
    },
    legacyUiTheme: 'forest_moss',
    legacyDesignSystem: 'notion',
    legacyUiStyle: 'soft_clay',
    legacyAccent: 'emerald',
    pairedParticlePreset: 'fireflies',
    typography: {
      bodyFont: 'nunito',
      displayFont: 'fraunces',
      headingFont: 'fraunces',
      buttonFont: 'nunito',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'tactile3d',
      surfaceElevation: 'layered',
      shadowIntensity: 'soft',
      backgroundPattern: 'wood_grain',
    },
  },
  {
    id: 'comic_chaos',
    code: 'CC-03',
    name: 'Comic Chaos',
    tagline: 'Bold Ink & High-Energy Recall',
    description:
      'Sunlit newsprint panels with crisp comic framing, crimson action CTAs, and cobalt highlights for high-tempo mastery.',
    category: 'Arcade',
    recommendedMode: 'light',
    heroGradientLight: 'linear-gradient(135deg, #881337 0%, #BE123C 52%, #1D4ED8 100%)',
    heroGradientDark: 'linear-gradient(135deg, #4C0519 0%, #9F1239 52%, #1E3A8A 100%)',
    light: {
      bg: '#FFFBEB',
      surface: '#FEF3C7',
      card: '#FFFFFF',
      nav: '#FFFDF5',
      border: '#1E293B',
      text: '#0F172A',
      textSecondary: '#1E293B',
      textMuted: '#475569',
      primary: '#BE123C',
      secondary: '#1D4ED8',
      tertiary: '#D97706',
      accent: '#E11D48',
      button: '#BE123C',
      heroBg: 'linear-gradient(135deg, #881337 0%, #BE123C 52%, #1D4ED8 100%)',
    },
    dark: {
      bg: '#12101F',
      surface: '#211D38',
      card: '#19162B',
      nav: '#141124',
      border: '#4C437A',
      text: '#FFFBEB',
      textSecondary: '#E2DCF5',
      textMuted: '#B3ABD4',
      primary: '#FB7185',
      secondary: '#60A5FA',
      tertiary: '#FACC15',
      accent: '#F43F5E',
      button: '#E11D48',
      heroBg: 'linear-gradient(135deg, #4C0519 0%, #9F1239 52%, #1E3A8A 100%)',
    },
    legacyUiTheme: 'sunset_manga',
    legacyDesignSystem: 'framer',
    legacyUiStyle: 'neobrutalism',
    legacyAccent: 'rose',
    pairedParticlePreset: 'confetti_sparks',
    typography: {
      bodyFont: 'space',
      displayFont: 'fredoka',
      headingFont: 'space',
      buttonFont: 'space',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'comic',
      surfaceElevation: 'layered',
      shadowIntensity: 'crisp',
      backgroundPattern: 'halftone',
    },
  },
  {
    id: 'tropical_paradise',
    code: 'TP-04',
    name: 'Tropical Paradise',
    tagline: 'Lagoon Clarity & Coral Energy',
    description:
      'Breezy turquoise-seafoam workspaces accented with crisp reef teal and vibrant hibiscus coral action cues.',
    category: 'Coastal',
    recommendedMode: 'light',
    heroGradientLight: 'linear-gradient(135deg, #0E7490 0%, #0891B2 55%, #BE123C 100%)',
    heroGradientDark: 'linear-gradient(135deg, #083344 0%, #155E75 55%, #9F1239 100%)',
    light: {
      bg: '#ECFEFF',
      surface: '#D8F6FA',
      card: '#FFFFFF',
      nav: '#F7FEFF',
      border: '#A5E3EC',
      text: '#083344',
      textSecondary: '#155E75',
      textMuted: '#2B6E82',
      primary: '#0E7490',
      secondary: '#BE123C',
      tertiary: '#D97706',
      accent: '#0891B2',
      button: '#0E7490',
      heroBg: 'linear-gradient(135deg, #0E7490 0%, #0891B2 55%, #BE123C 100%)',
    },
    dark: {
      bg: '#061B22',
      surface: '#0D2F3B',
      card: '#09242E',
      nav: '#071D25',
      border: '#1A4B5C',
      text: '#ECFEFF',
      textSecondary: '#BAE6FD',
      textMuted: '#7DD3FC',
      primary: '#22D3EE',
      secondary: '#FB7185',
      tertiary: '#FBBF24',
      accent: '#06B6D4',
      button: '#0891B2',
      heroBg: 'linear-gradient(135deg, #083344 0%, #155E75 55%, #9F1239 100%)',
    },
    legacyUiTheme: 'nordic_frost',
    legacyDesignSystem: 'stripe',
    legacyUiStyle: 'playful',
    legacyAccent: 'cyan',
    pairedParticlePreset: 'bubbles',
    typography: {
      bodyFont: 'poppins',
      displayFont: 'outfit',
      headingFont: 'outfit',
      buttonFont: 'poppins',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'pill',
      surfaceElevation: 'floating',
      shadowIntensity: 'soft',
      backgroundPattern: 'waves',
    },
  },
  {
    id: 'aurora_dreams',
    code: 'AD-05',
    name: 'Aurora Dreams',
    tagline: 'Polar Ribbons & Deep Work',
    description:
      'Arctic frost-teal canvas and nocturnal borealis twilight balanced with emerald-aqua and amethyst accents.',
    category: 'Atmospheric',
    recommendedMode: 'dark',
    heroGradientLight: 'linear-gradient(135deg, #115E59 0%, #0F766E 52%, #6D28D9 100%)',
    heroGradientDark: 'linear-gradient(135deg, #042F2E 0%, #0F766E 52%, #5B21B6 100%)',
    light: {
      bg: '#EEF6F7',
      surface: '#DFEEF0',
      card: '#FFFFFF',
      nav: '#F7FBFB',
      border: '#C4DFE2',
      text: '#0F292E',
      textSecondary: '#1F4B52',
      textMuted: '#3B656D',
      primary: '#0F766E',
      secondary: '#6D28D9',
      tertiary: '#0284C7',
      accent: '#0D9488',
      button: '#0F766E',
      heroBg: 'linear-gradient(135deg, #115E59 0%, #0F766E 52%, #6D28D9 100%)',
    },
    dark: {
      bg: '#070C17',
      surface: '#111A2E',
      card: '#0C1322',
      nav: '#090F1C',
      border: '#20324F',
      text: '#F0FDFA',
      textSecondary: '#CCFBF1',
      textMuted: '#99F6E4',
      primary: '#2DD4BF',
      secondary: '#C084FC',
      tertiary: '#38BDF8',
      accent: '#14B8A6',
      button: '#0D9488',
      heroBg: 'linear-gradient(135deg, #042F2E 0%, #0F766E 52%, #5B21B6 100%)',
    },
    legacyUiTheme: 'cosmic_nebula',
    legacyDesignSystem: 'linear',
    legacyUiStyle: 'modern',
    legacyAccent: 'teal',
    pairedParticlePreset: 'aurora_ribbons',
    typography: {
      bodyFont: 'manrope',
      displayFont: 'sora',
      headingFont: 'sora',
      buttonFont: 'manrope',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'rounded',
      surfaceElevation: 'floating',
      shadowIntensity: 'soft',
      backgroundPattern: 'world_default',
    },
  },
  {
    id: 'neon_arcade',
    code: 'NA-06',
    name: 'Neon Arcade',
    tagline: 'Competitive Synth Grid',
    description:
      'Precision synthwave grid with controlled violet-cyan contrast and razor-sharp dark-mode readability.',
    category: 'Arcade',
    recommendedMode: 'dark',
    heroGradientLight: 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 52%, #0E7490 100%)',
    heroGradientDark: 'linear-gradient(135deg, #1E1B4B 0%, #5B21B6 52%, #0891B2 100%)',
    light: {
      bg: '#F4F2FF',
      surface: '#E9E4FF',
      card: '#FFFFFF',
      nav: '#FAF9FF',
      border: '#CFC6F7',
      text: '#1E1B4B',
      textSecondary: '#312E81',
      textMuted: '#4C4794',
      primary: '#6D28D9',
      secondary: '#0E7490',
      tertiary: '#BE185D',
      accent: '#7C3AED',
      button: '#6D28D9',
      heroBg: 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 52%, #0E7490 100%)',
    },
    dark: {
      bg: '#090612',
      surface: '#16102B',
      card: '#110C21',
      nav: '#0C0818',
      border: '#2D2254',
      text: '#F5F3FF',
      textSecondary: '#DDD6FE',
      textMuted: '#A78BFA',
      primary: '#A78BFA',
      secondary: '#22D3EE',
      tertiary: '#F472B6',
      accent: '#8B5CF6',
      button: '#7C3AED',
      heroBg: 'linear-gradient(135deg, #1E1B4B 0%, #5B21B6 52%, #0891B2 100%)',
    },
    legacyUiTheme: 'cyber_arcade',
    legacyDesignSystem: 'futuristic_cyber',
    legacyUiStyle: 'cyber_hud',
    legacyAccent: 'violet',
    pairedParticlePreset: 'neon_sparks',
    typography: {
      bodyFont: 'space',
      displayFont: 'space',
      headingFont: 'space',
      buttonFont: 'space',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'chamfered',
      surfaceElevation: 'lifted',
      shadowIntensity: 'crisp',
      backgroundPattern: 'grid',
    },
  },
  {
    id: 'celestial_observatory',
    code: 'CO-07',
    name: 'Celestial Observatory',
    tagline: 'Star Charts & Brass Precision',
    description:
      'Astronomical parchment & deep zenith indigo paired with warm astrolabe brass accents for STEM & analytical mastery.',
    category: 'Cosmic',
    recommendedMode: 'dark',
    heroGradientLight: 'linear-gradient(135deg, #1E3A8A 0%, #1D4ED8 55%, #B45309 100%)',
    heroGradientDark: 'linear-gradient(135deg, #0B112B 0%, #1E3A8A 55%, #92400E 100%)',
    light: {
      bg: '#F8F5EC',
      surface: '#EFE9D8',
      card: '#FFFDF8',
      nav: '#FCF9F0',
      border: '#DCD2BA',
      text: '#172554',
      textSecondary: '#1E3A8A',
      textMuted: '#475569',
      primary: '#1E40AF',
      secondary: '#B45309',
      tertiary: '#0369A1',
      accent: '#1D4ED8',
      button: '#1E40AF',
      heroBg: 'linear-gradient(135deg, #1E3A8A 0%, #1D4ED8 55%, #B45309 100%)',
    },
    dark: {
      bg: '#060916',
      surface: '#111833',
      card: '#0C1226',
      nav: '#080D1D',
      border: '#253159',
      text: '#F8FAFC',
      textSecondary: '#DBEAFE',
      textMuted: '#93C5FD',
      primary: '#60A5FA',
      secondary: '#FBBF24',
      tertiary: '#38BDF8',
      accent: '#3B82F6',
      button: '#2563EB',
      heroBg: 'linear-gradient(135deg, #0B112B 0%, #1E3A8A 55%, #92400E 100%)',
    },
    legacyUiTheme: 'cosmic_nebula',
    legacyDesignSystem: 'linear',
    legacyUiStyle: 'modern',
    legacyAccent: 'sapphire',
    pairedParticlePreset: 'starfield',
    typography: {
      bodyFont: 'inter',
      displayFont: 'fraunces',
      headingFont: 'fraunces',
      buttonFont: 'inter',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'rounded',
      surfaceElevation: 'lifted',
      shadowIntensity: 'soft',
      backgroundPattern: 'stars',
    },
  },
  {
    id: 'sakura_serenity',
    code: 'SS-08',
    name: 'Sakura Serenity',
    tagline: 'Washi Calm & Spring Drift',
    description:
      'Soft rose-washi paper and plum ink calligraphy tones accented with blossom rose and warm gold.',
    category: 'Botanical',
    recommendedMode: 'light',
    heroGradientLight: 'linear-gradient(135deg, #831843 0%, #BE185D 55%, #B45309 100%)',
    heroGradientDark: 'linear-gradient(135deg, #500724 0%, #9D174D 55%, #92400E 100%)',
    light: {
      bg: '#FDF5F7',
      surface: '#F9E6EC',
      card: '#FFFFFF',
      nav: '#FFFAFB',
      border: '#EFCAD6',
      text: '#3B1024',
      textSecondary: '#611C3D',
      textMuted: '#7E3556',
      primary: '#BE185D',
      secondary: '#B45309',
      tertiary: '#7E22CE',
      accent: '#DB2777',
      button: '#BE185D',
      heroBg: 'linear-gradient(135deg, #831843 0%, #BE185D 55%, #B45309 100%)',
    },
    dark: {
      bg: '#170E15',
      surface: '#291926',
      card: '#21131E',
      nav: '#1A0F18',
      border: '#47283F',
      text: '#FDF2F8',
      textSecondary: '#FBCFE8',
      textMuted: '#F472B6',
      primary: '#F472B6',
      secondary: '#FBBF24',
      tertiary: '#C084FC',
      accent: '#EC4899',
      button: '#DB2777',
      heroBg: 'linear-gradient(135deg, #500724 0%, #9D174D 55%, #92400E 100%)',
    },
    legacyUiTheme: 'tokyo_midnight',
    legacyDesignSystem: 'editorial_luxury',
    legacyUiStyle: 'soft_clay',
    legacyAccent: 'rose',
    pairedParticlePreset: 'sakura_petals',
    typography: {
      bodyFont: 'lora',
      displayFont: 'fraunces',
      headingFont: 'fraunces',
      buttonFont: 'plus_jakarta',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'pill',
      surfaceElevation: 'lifted',
      shadowIntensity: 'soft',
      backgroundPattern: 'sakura',
    },
  },
  {
    id: 'abyss_explorer',
    code: 'AE-09',
    name: 'Abyss Explorer',
    tagline: 'Oceanic Caustics & Discovery',
    description:
      'Glacial sea-mist and deep ocean trench surfaces illuminated by bioluminescent cerulean and calm aqua.',
    category: 'Aquatic',
    recommendedMode: 'dark',
    heroGradientLight: 'linear-gradient(135deg, #075985 0%, #0284C7 52%, #0F766E 100%)',
    heroGradientDark: 'linear-gradient(135deg, #082F49 0%, #0369A1 52%, #115E59 100%)',
    light: {
      bg: '#EEF6FB',
      surface: '#DEEEF8',
      card: '#FFFFFF',
      nav: '#F7FBFE',
      border: '#C1DDF0',
      text: '#0C2D48',
      textSecondary: '#164E63',
      textMuted: '#36687E',
      primary: '#0369A1',
      secondary: '#0F766E',
      tertiary: '#2563EB',
      accent: '#0284C7',
      button: '#0369A1',
      heroBg: 'linear-gradient(135deg, #075985 0%, #0284C7 52%, #0F766E 100%)',
    },
    dark: {
      bg: '#030B14',
      surface: '#0B1E33',
      card: '#071524',
      nav: '#050F1A',
      border: '#173654',
      text: '#F0F9FF',
      textSecondary: '#BAE6FD',
      textMuted: '#7DD3FC',
      primary: '#38BDF8',
      secondary: '#2DD4BF',
      tertiary: '#818CF8',
      accent: '#0EA5E9',
      button: '#0284C7',
      heroBg: 'linear-gradient(135deg, #082F49 0%, #0369A1 52%, #115E59 100%)',
    },
    legacyUiTheme: 'nordic_frost',
    legacyDesignSystem: 'vercel',
    legacyUiStyle: 'modern',
    legacyAccent: 'sapphire',
    pairedParticlePreset: 'bubbles',
    typography: {
      bodyFont: 'dm_sans',
      displayFont: 'outfit',
      headingFont: 'outfit',
      buttonFont: 'dm_sans',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'rounded',
      surfaceElevation: 'lifted',
      shadowIntensity: 'soft',
      backgroundPattern: 'waves',
    },
  },
  {
    id: 'royal_academia',
    code: 'RA-10',
    name: 'Royal Academia',
    tagline: 'Mahogany Folio & Exam Craft',
    description:
      'Archival vellum & mahogany study halls paired with scholarly burgundy and burnished gold accents for exam focus.',
    category: 'Academic',
    recommendedMode: 'light',
    heroGradientLight: 'linear-gradient(135deg, #450A0A 0%, #991B1B 55%, #B45309 100%)',
    heroGradientDark: 'linear-gradient(135deg, #2E0909 0%, #7F1D1D 55%, #92400E 100%)',
    light: {
      bg: '#FAF5EE',
      surface: '#F1E8DA',
      card: '#FFFDF9',
      nav: '#FCF8F2',
      border: '#DFD1BC',
      text: '#261714',
      textSecondary: '#4A2E28',
      textMuted: '#6D4B43',
      primary: '#991B1B',
      secondary: '#B45309',
      tertiary: '#1E3A8A',
      accent: '#B91C1C',
      button: '#991B1B',
      heroBg: 'linear-gradient(135deg, #450A0A 0%, #991B1B 55%, #B45309 100%)',
    },
    dark: {
      bg: '#140C0C',
      surface: '#261818',
      card: '#1D1212',
      nav: '#170E0E',
      border: '#442A2A',
      text: '#FEF7EE',
      textSecondary: '#F3DFC8',
      textMuted: '#C9AE93',
      primary: '#F87171',
      secondary: '#FBBF24',
      tertiary: '#93C5FD',
      accent: '#EF4444',
      button: '#B91C1C',
      heroBg: 'linear-gradient(135deg, #2E0909 0%, #7F1D1D 55%, #92400E 100%)',
    },
    legacyUiTheme: 'paper_ink',
    legacyDesignSystem: 'editorial_luxury',
    legacyUiStyle: 'legacy',
    legacyAccent: 'ruby',
    pairedParticlePreset: 'subtle_dust',
    typography: {
      bodyFont: 'merriweather',
      displayFont: 'serif',
      headingFont: 'serif',
      buttonFont: 'plus_jakarta',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'sharp',
      surfaceElevation: 'lifted',
      shadowIntensity: 'soft',
      backgroundPattern: 'paper',
    },
  },
  {
    id: 'storybook_kingdom',
    code: 'SK-11',
    name: 'Storybook Kingdom',
    tagline: 'Playful Isles & Quest Wonder',
    description:
      'Airy sky-mint surfaces with playful coral banners, joyful tactile buttons, and clear kid-friendly legibility.',
    category: 'Playful',
    recommendedMode: 'light',
    heroGradientLight: 'linear-gradient(135deg, #0F766E 0%, #0D9488 50%, #E11D48 100%)',
    heroGradientDark: 'linear-gradient(135deg, #134E4A 0%, #0F766E 50%, #BE123C 100%)',
    light: {
      bg: '#EDFBFC',
      surface: '#DAF3F6',
      card: '#FFFFFF',
      nav: '#F7FEFF',
      border: '#B8E4EA',
      text: '#0F2E38',
      textSecondary: '#1C4E5C',
      textMuted: '#3B6D7C',
      primary: '#0F766E',
      secondary: '#E11D48',
      tertiary: '#D97706',
      accent: '#0D9488',
      button: '#0F766E',
      heroBg: 'linear-gradient(135deg, #0F766E 0%, #0D9488 50%, #E11D48 100%)',
    },
    dark: {
      bg: '#0B1624',
      surface: '#15273D',
      card: '#101F32',
      nav: '#0C1828',
      border: '#244061',
      text: '#F0FDFA',
      textSecondary: '#CCFBF1',
      textMuted: '#99F6E4',
      primary: '#2DD4BF',
      secondary: '#FB7185',
      tertiary: '#FBBF24',
      accent: '#14B8A6',
      button: '#0D9488',
      heroBg: 'linear-gradient(135deg, #134E4A 0%, #0F766E 50%, #BE123C 100%)',
    },
    legacyUiTheme: 'emerald_academy',
    legacyDesignSystem: 'framer',
    legacyUiStyle: 'playful',
    legacyAccent: 'emerald',
    pairedParticlePreset: 'confetti_sparks',
    typography: {
      bodyFont: 'rounded',
      displayFont: 'fredoka',
      headingFont: 'fredoka',
      buttonFont: 'rounded',
    },
    componentDefaults: {
      ...DEFAULT_COMPONENT_STUDIO,
      buttonShape: 'tactile3d',
      surfaceElevation: 'floating',
      shadowIntensity: 'soft',
      backgroundPattern: 'dots',
    },
  },
];

export function resolveVisualWorld(worldId?: string | null): VisualWorldDefinition {
  if (!worldId) return VISUAL_WORLDS[0];
  const found = VISUAL_WORLDS.find((w) => w.id === worldId);
  return found || VISUAL_WORLDS[0];
}

export function resolveWorldFromLegacy(
  uiTheme?: string | null,
  designSystem?: string | null,
  _uiStyle?: string | null,
  _accent?: string | null
): VisualWorldId {
  const themeMap: Record<string, VisualWorldId> = {
    comic_pop: 'modern_atelier',
    sunset_manga: 'comic_chaos',
    cyber_arcade: 'neon_arcade',
    emerald_academy: 'storybook_kingdom',
    royal_amethyst: 'aurora_dreams',
    paper_ink: 'royal_academia',
    cyberpunk_neon: 'neon_arcade',
    nordic_frost: 'abyss_explorer',
    solar_flare: 'comic_chaos',
    tokyo_midnight: 'sakura_serenity',
    monochrome_minimal: 'modern_atelier',
    cosmic_nebula: 'celestial_observatory',
    forest_moss: 'woodland_sanctuary',
    dracula_dark: 'royal_academia',
  };

  if (uiTheme && themeMap[uiTheme]) {
    return themeMap[uiTheme];
  }

  const dsMap: Record<string, VisualWorldId> = {
    linear: 'celestial_observatory',
    notion: 'woodland_sanctuary',
    vercel: 'abyss_explorer',
    stripe: 'modern_atelier',
    framer: 'storybook_kingdom',
    editorial_luxury: 'royal_academia',
    futuristic_cyber: 'neon_arcade',
  };

  if (designSystem && dsMap[designSystem]) {
    return dsMap[designSystem];
  }

  return 'modern_atelier';
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (normalizeHexColor(hex) || '#4338ca').replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Guarantees >= 4.5:1 WCAG AA contrast against the specific surface background hex
 * by darkening in light mode or brightening in dark mode until contrast target is met.
 */
export function ensureContrastAgainstBg(
  fgHex: string,
  bgHex: string,
  polarity: 'light' | 'dark',
  minRatio = 4.55
): string {
  const fg = normalizeHexColor(fgHex) || (polarity === 'dark' ? '#f8fafc' : '#0f172a');
  const bg = normalizeHexColor(bgHex) || (polarity === 'dark' ? '#0f1625' : '#ffffff');
  if (computeContrastRatio(fg, bg) >= minRatio) {
    return fg;
  }
  const [r, g, b] = hexToRgbTuple(fg);
  const target = polarity === 'dark' ? 255 : 15;
  let best = fg;
  for (let step = 1; step <= 24; step++) {
    const t = step / 24;
    const candidate = rgbTupleToHex(
      r + (target - r) * t,
      g + (target - g) * t,
      b + (target - b) * t
    );
    best = candidate;
    if (computeContrastRatio(candidate, bg) >= minRatio) {
      return candidate;
    }
  }
  return best;
}

export function resolveEffectivePalette(
  world: VisualWorldDefinition,
  polarity: 'light' | 'dark' = 'light',
  overrides: Partial<Record<ColorSlotKey, string>> = {}
): WorldColorPalette {
  const base = polarity === 'dark' ? world.dark : world.light;
  const pick = (slot: ColorSlotKey, fallback: string) =>
    normalizeHexColor(overrides?.[slot]) || fallback;

  const bg = pick('bg', base.bg);
  const surface = pick('surface', base.surface);
  const card = pick('card', base.card);
  const nav = pick('nav', base.nav);
  const border = pick('border', base.border);
  const rawText = pick('text', base.text);
  const text = ensureContrastAgainstBg(rawText, card, polarity, 7.0);
  const textSecondary = ensureContrastAgainstBg(base.textSecondary, card, polarity, 4.6);
  const textMuted = ensureContrastAgainstBg(base.textMuted, card, polarity, 4.5);
  const primary = pick('primary', base.primary);
  const secondary = pick('secondary', base.secondary);
  const tertiary = pick('tertiary', base.tertiary);
  const accent = pick('accent', base.accent);
  const button = pick('button', base.button || primary);

  return {
    bg,
    surface,
    card,
    nav,
    border,
    text,
    textSecondary,
    textMuted,
    primary,
    secondary,
    tertiary,
    accent,
    button,
    heroBg:
      base.heroBg ||
      (polarity === 'dark' ? world.heroGradientDark : world.heroGradientLight),
  };
}

export function computeWorldCssVariables(input: {
  world: VisualWorldDefinition;
  polarity?: 'light' | 'dark';
  colorOverrides?: Partial<Record<ColorSlotKey, string>>;
  gradientConfig?: GradientConfig;
  componentStudio?: ComponentStudioConfig;
}): Record<string, string> {
  const world = input?.world || VISUAL_WORLDS[0];
  const polarity: 'light' | 'dark' = input?.polarity === 'dark' ? 'dark' : 'light';
  const palette = resolveEffectivePalette(
    world,
    polarity,
    input?.colorOverrides || {}
  );
  const studio = input?.componentStudio || world.componentDefaults || DEFAULT_COMPONENT_STUDIO;
  const grad = input?.gradientConfig || DEFAULT_GRADIENT_CONFIG;

  const [pr, pg, pb] = hexToRgbTuple(palette.primary);
  const [sr, sg, sb] = hexToRgbTuple(palette.secondary);
  const [br, bgRgb, bb] = hexToRgbTuple(palette.border);

  const primaryText = ensureContrastAgainstBg(palette.primary, palette.card, polarity, 4.6);
  const buttonInk = computeAccessibleAccentInk(palette.button);
  const accentInk = computeAccessibleAccentInk(palette.accent);

  const shadowMap: Record<string, string> = {
    none: 'none',
    soft:
      polarity === 'dark'
        ? '0 8px 24px -6px rgba(0, 0, 0, 0.45)'
        : '0 4px 14px -4px rgba(15, 23, 42, 0.08)',
    crisp:
      polarity === 'dark'
        ? '0 4px 0 0 rgba(0, 0, 0, 0.55)'
        : `3px 3px 0 0 ${palette.border}`,
    deep:
      polarity === 'dark'
        ? '0 18px 42px -12px rgba(0, 0, 0, 0.7)'
        : '0 14px 30px -10px rgba(15, 23, 42, 0.16)',
  };

  const btnRadiusMap: Record<string, string> = {
    rounded: '12px',
    pill: '9999px',
    sharp: '6px',
    tactile3d: '14px',
    comic: '10px',
    chamfered: '4px',
  };

  const radius =
    studio.buttonShape === 'sharp' || studio.buttonShape === 'chamfered'
      ? '10px'
      : studio.buttonShape === 'pill'
      ? '22px'
      : '18px';

  const borderWidth = studio.buttonShape === 'comic' ? '2px' : '1px';
  const btnRadius = btnRadiusMap[String(studio.buttonShape)] || '12px';
  const shadow = shadowMap[String(studio.shadowIntensity)] || shadowMap.soft;

  const angle = typeof grad?.angle === 'number' ? grad.angle : 135;
  const stops =
    Array.isArray(grad?.stops) && grad.stops.length >= 2
      ? grad.stops
      : [palette.primary, palette.secondary];
  const customGradientCss = `linear-gradient(${angle}deg, ${stops.join(', ')})`;
  const targets = grad?.targets || {};

  const surfaceHover =
    polarity === 'dark'
      ? `color-mix(in srgb, ${palette.text} 8%, ${palette.surface})`
      : `color-mix(in srgb, ${palette.primary} 6%, ${palette.surface})`;

  return {
    '--qm-primary': palette.primary,
    '--qm-primary-rgb': `${pr}, ${pg}, ${pb}`,
    '--qm-primary-text': primaryText,
    '--qm-secondary': palette.secondary,
    '--qm-secondary-rgb': `${sr}, ${sg}, ${sb}`,
    '--qm-tertiary': palette.tertiary,
    '--qm-accent': palette.accent,
    '--qm-accent-ink': accentInk,
    '--qm-bg': palette.bg,
    '--qm-surface': palette.surface,
    '--qm-card': palette.card,
    '--qm-nav': palette.nav,
    '--qm-button': palette.button,
    '--qm-button-ink': buttonInk,
    '--qm-text': palette.text,
    '--qm-text-secondary': palette.textSecondary,
    '--qm-text-muted': palette.textMuted,
    '--qm-border': palette.border,
    '--qm-border-rgb': `${br}, ${bgRgb}, ${bb}`,
    '--qm-success': polarity === 'dark' ? '#34D399' : '#15803D',
    '--qm-warning': polarity === 'dark' ? '#FBBF24' : '#B45309',
    '--qm-error': polarity === 'dark' ? '#F87171' : '#B91C1C',
    '--qm-radius': radius,
    '--qm-btn-radius': btnRadius,
    '--qm-border-w': borderWidth,
    '--qm-shadow': shadow,
    '--qm-hero-bg':
      palette.heroBg ||
      (polarity === 'dark' ? world.heroGradientDark : world.heroGradientLight),
    '--qm-custom-gradient-bg': grad?.enabled && targets.bg ? customGradientCss : 'none',
    '--qm-custom-gradient-card': grad?.enabled && targets.card ? customGradientCss : 'none',
    '--qm-custom-gradient-btn': grad?.enabled && targets.button ? customGradientCss : 'none',
    '--qm-custom-gradient-nav': grad?.enabled && targets.nav ? customGradientCss : 'none',
    '--qm-gradient-blend': typeof grad?.blendMode === 'string' ? grad.blendMode : 'normal',

    /* Synchronized Phase 1/2 QOL Semantic Tokens so every surface & chart aligns equally */
    '--qol-canvas': palette.bg,
    '--qol-surface': palette.card,
    '--qol-surface-subtle': palette.surface,
    '--qol-surface-hover': surfaceHover,
    '--qol-border': palette.border,
    '--qol-border-subtle': palette.border,
    '--qol-ink': palette.text,
    '--qol-ink-secondary': palette.textSecondary,
    '--qol-ink-muted': palette.textMuted,
  };
}
