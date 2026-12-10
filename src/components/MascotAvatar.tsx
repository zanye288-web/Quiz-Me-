import React, { useId, useState, useEffect, useRef } from 'react';
import { useMotionConfig } from '../utils/motionPresets';
import { playSyncedSound } from './animations/MotionPrimitives';

export type MascotMood =
  | 'idle'
  | 'happy'
  | 'celebrate'
  | 'thinking'
  | 'confused'
  | 'encourage'
  | 'comforting'
  | 'streak'
  | 'teacher'
  | 'trophy'
  | 'sleepy';

/**
 * Computes clamped SVG eye-pupil offset for smooth desktop cursor tracking.
 */
export function computeClampedPupilOffset(
  dx: number,
  dy: number,
  maxRadius = 2.6
): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < 4) return { x: 0, y: 0 };
  // Ease into full gaze deflection across ~180px distance
  const strength = Math.min(1, dist / 180) * maxRadius;
  return {
    x: Number(((dx / dist) * strength).toFixed(2)),
    y: Number(((dy / dist) * strength).toFixed(2)),
  };
}

export type MascotCharacter =
  | 'quizzie'
  | 'foxy'
  | 'astro'
  | 'boba'
  | 'sparky'
  | 'pixel'
  | 'zeno'
  | 'nova'
  | 'atlas'
  | 'solaris';

export type MascotColorTheme =
  | 'indigo'
  | 'violet'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky';

export type MascotAccessory =
  | 'none'
  | 'scholar_glasses'
  | 'bow_tie'
  | 'party_hat'
  | 'headphones'
  | 'detective_monocle'
  | 'viking_helm'
  | 'pirate_tricorn'
  | 'wizard_hat'
  | 'angel_halo'
  | 'cyber_visor'
  | 'royal_crown'
  | 'explorer_goggles'
  | 'flower_crown'
  | 'laurel_wreath';

export type MascotAccessorySlot = 'none' | 'eyewear' | 'headwear' | 'neckwear' | 'aura';

export interface MascotAnchorPoint {
  x: number;
  y: number;
  scale: number;
  rotate?: number;
}

export interface MascotCharacterAnchors {
  headwear: MascotAnchorPoint;
  eyewear: MascotAnchorPoint;
  neckwear: MascotAnchorPoint;
  aura: MascotAnchorPoint;
}

export interface MascotCharacterMeta {
  id: MascotCharacter;
  name: string;
  title: string;
  category: string;
  species: string;
  tagline: string;
  greeting?: string;
  uniquePose: string;
  pairedWorldId: string;
  defaultTheme: MascotColorTheme;
  defaultAccessory?: MascotAccessory;
  costCoins: number;
  rarity: 'Starter' | 'Rare' | 'Epic' | 'Legendary';
}

export interface MascotAccessoryMeta {
  id: MascotAccessory;
  name: string;
  category: 'None' | 'Eyewear' | 'Headwear' | 'Flair' | 'Aura';
  description: string;
  costCoins: number;
  rarity: 'Starter' | 'Rare' | 'Epic' | 'Legendary';
  previewEmoji: string;
}

export const MASCOT_CATALOG: MascotCharacterMeta[] = [
  {
    id: 'quizzie',
    name: 'Quizzie',
    title: 'Quizzie the Owl',
    category: 'Owl Scholar',
    species: 'Mystical Arcane Owl',
    tagline: 'Wisdom & deep mastery',
    greeting: 'Hoo! Ready to sharpen your mind and master something new today?',
    uniquePose: 'Golden Feather Quill',
    pairedWorldId: 'royal_academia',
    defaultTheme: 'violet',
    defaultAccessory: 'scholar_glasses',
    costCoins: 0,
    rarity: 'Starter',
  },
  {
    id: 'foxy',
    name: 'Foxy',
    title: 'Foxy the Fox',
    category: 'Forest Fox',
    species: 'Woodland Kitsune Fox',
    tagline: 'Quick thinking & sharp logic',
    greeting: 'Hey there, quick thinker! Let’s outsmart the trickiest questions together.',
    uniquePose: 'Crossed Paws & Curled Tail',
    pairedWorldId: 'woodland_sanctuary',
    defaultTheme: 'sky',
    defaultAccessory: 'bow_tie',
    costCoins: 0,
    rarity: 'Starter',
  },
  {
    id: 'astro',
    name: 'Astro',
    title: 'Astro the Cat',
    category: 'Cosmic Cat',
    species: 'Cosmic Nebula Kitten',
    tagline: 'Curiosity & STEM discovery',
    greeting: 'Purr-fect launch conditions! Ready to explore STEM and stellar trivia?',
    uniquePose: 'Zero-G Star Reach',
    pairedWorldId: 'celestial_observatory',
    defaultTheme: 'indigo',
    defaultAccessory: 'headphones',
    costCoins: 0,
    rarity: 'Starter',
  },
  {
    id: 'boba',
    name: 'Boba',
    title: 'Boba the Bear',
    category: 'Gentle Bear',
    species: 'Zen Botanical Panda',
    tagline: 'Calm focus & steady memory',
    greeting: 'Take a deep breath—we will build rock-solid recall one calm step at a time.',
    uniquePose: 'Pearl Boba Tea Sip',
    pairedWorldId: 'sakura_serenity',
    defaultTheme: 'emerald',
    defaultAccessory: 'flower_crown',
    costCoins: 0,
    rarity: 'Starter',
  },
  {
    id: 'sparky',
    name: 'Sparky',
    title: 'Sparky the Dragon',
    category: 'Ember Dragon',
    species: 'Fiery Ember Drake',
    tagline: 'Fierce streaks & bold challenges',
    greeting: 'Fired up! Let’s ignite a winning study streak and conquer hard quizzes!',
    uniquePose: 'Spread Wings & Flame Puff',
    pairedWorldId: 'comic_chaos',
    defaultTheme: 'rose',
    defaultAccessory: 'viking_helm',
    costCoins: 0,
    rarity: 'Starter',
  },
  {
    id: 'pixel',
    name: 'Pixel',
    title: 'Pixel the Axolotl',
    category: 'Cyber Axolotl',
    species: 'Neon Cyber Axolotl',
    tagline: 'Regenerative memory & coding wizardry',
    greeting: 'Systems online! Let’s debug tricky concepts and level up fast.',
    uniquePose: 'Neon Gills & Peace Wave',
    pairedWorldId: 'neon_arcade',
    defaultTheme: 'sky',
    defaultAccessory: 'cyber_visor',
    costCoins: 25,
    rarity: 'Rare',
  },
  {
    id: 'zeno',
    name: 'Zeno',
    title: 'Zeno the Shiba',
    category: 'Loyal Shiba',
    species: 'Loyal Scholar Shiba Inu',
    tagline: 'Unbreakable daily streak guardian',
    greeting: 'Good to see you back! Consistency beats cramming every single day.',
    uniquePose: 'Heroic Scarf Salute',
    pairedWorldId: 'storybook_kingdom',
    defaultTheme: 'amber',
    defaultAccessory: 'detective_monocle',
    costCoins: 35,
    rarity: 'Rare',
  },
  {
    id: 'nova',
    name: 'Nova',
    title: 'Nova the Unicorn',
    category: 'Astral Unicorn',
    species: 'Starlight Astral Alicorn',
    tagline: 'Creative brilliance & imagination',
    greeting: 'Let’s connect big ideas across subjects with creative clarity!',
    uniquePose: 'Prancing Hooves & Alicorn Horn',
    pairedWorldId: 'aurora_dreams',
    defaultTheme: 'violet',
    defaultAccessory: 'wizard_hat',
    costCoins: 50,
    rarity: 'Epic',
  },
  {
    id: 'atlas',
    name: 'Atlas',
    title: 'Atlas the Penguin',
    category: 'Polar Navigator',
    species: 'Emperor Navigator Penguin',
    tagline: 'Cool-headed exam tactician',
    greeting: 'Stay cool under exam pressure—we will pace every mark cleanly.',
    uniquePose: "Explorer's Golden Compass",
    pairedWorldId: 'abyss_explorer',
    defaultTheme: 'sky',
    defaultAccessory: 'explorer_goggles',
    costCoins: 65,
    rarity: 'Epic',
  },
  {
    id: 'solaris',
    name: 'Solaris',
    title: 'Solaris the Phoenix',
    category: 'Mythic Phoenix',
    species: 'Mythic Golden Sunbird',
    tagline: 'Grandmaster perfection & eternal fire',
    greeting: 'Rise above yesterday’s best score—true mastery burns bright!',
    uniquePose: 'Radiant Sunburst Crest',
    pairedWorldId: 'tropical_paradise',
    defaultTheme: 'rose',
    defaultAccessory: 'royal_crown',
    costCoins: 100,
    rarity: 'Legendary',
  },
];

export const MASCOT_ANCHOR_MAPS: Record<MascotCharacter, MascotCharacterAnchors> = {
  quizzie: {
    headwear: { x: 0, y: -1, scale: 0.98, rotate: 0 },
    eyewear: { x: 0, y: -1, scale: 1, rotate: 0 },
    neckwear: { x: 0, y: -2, scale: 0.95, rotate: 0 },
    aura: { x: 0, y: -2, scale: 1, rotate: 0 },
  },
  foxy: {
    headwear: { x: 0, y: 1, scale: 0.9, rotate: 0 },
    eyewear: { x: 0, y: -1, scale: 1, rotate: 0 },
    neckwear: { x: 0, y: -2, scale: 0.92, rotate: 0 },
    aura: { x: 0, y: -3, scale: 1, rotate: 0 },
  },
  astro: {
    headwear: { x: 0, y: 0, scale: 0.92, rotate: -2 },
    eyewear: { x: 0, y: -1, scale: 0.98, rotate: 0 },
    neckwear: { x: 0, y: -2, scale: 0.94, rotate: 0 },
    aura: { x: 0, y: -3, scale: 1, rotate: -2 },
  },
  boba: {
    headwear: { x: 0, y: 0, scale: 0.94, rotate: 0 },
    eyewear: { x: 0, y: -1, scale: 1.01, rotate: 0 },
    neckwear: { x: 0, y: -8, scale: 0.82, rotate: 0 },
    aura: { x: 0, y: -3, scale: 1, rotate: 0 },
  },
  sparky: {
    headwear: { x: 0, y: 0, scale: 0.88, rotate: 0 },
    eyewear: { x: 0, y: 0, scale: 0.98, rotate: 0 },
    neckwear: { x: 0, y: -2, scale: 0.94, rotate: 0 },
    aura: { x: 0, y: -5, scale: 0.98, rotate: 0 },
  },
  pixel: {
    headwear: { x: 0, y: 2, scale: 0.94, rotate: 0 },
    eyewear: { x: 0, y: 0, scale: 0.98, rotate: 0 },
    neckwear: { x: 0, y: -2, scale: 0.94, rotate: 0 },
    aura: { x: 0, y: -2, scale: 1, rotate: 0 },
  },
  zeno: {
    headwear: { x: 0, y: 0, scale: 0.92, rotate: 0 },
    eyewear: { x: 0, y: -1, scale: 1, rotate: 0 },
    neckwear: { x: 0, y: -5, scale: 0.86, rotate: 0 },
    aura: { x: 0, y: -3, scale: 1, rotate: 0 },
  },
  nova: {
    headwear: { x: 0, y: -3, scale: 0.88, rotate: 0 },
    eyewear: { x: 0, y: 0, scale: 0.98, rotate: 0 },
    neckwear: { x: 0, y: -2, scale: 0.94, rotate: 0 },
    aura: { x: 0, y: -7, scale: 0.95, rotate: 0 },
  },
  atlas: {
    headwear: { x: 0, y: 0, scale: 0.96, rotate: 0 },
    eyewear: { x: 0, y: -1, scale: 1, rotate: 0 },
    neckwear: { x: 0, y: -3, scale: 0.95, rotate: 0 },
    aura: { x: 0, y: -2, scale: 1, rotate: 0 },
  },
  solaris: {
    headwear: { x: 0, y: -2, scale: 0.88, rotate: 0 },
    eyewear: { x: 0, y: 0, scale: 0.98, rotate: 0 },
    neckwear: { x: 0, y: -3, scale: 0.92, rotate: 0 },
    aura: { x: 0, y: -7, scale: 0.96, rotate: 0 },
  },
};

export function getAccessorySlot(accessory: MascotAccessory): MascotAccessorySlot {
  switch (accessory) {
    case 'none':
      return 'none';
    case 'scholar_glasses':
    case 'detective_monocle':
    case 'cyber_visor':
    case 'explorer_goggles':
      return 'eyewear';
    case 'bow_tie':
      return 'neckwear';
    case 'angel_halo':
    case 'laurel_wreath':
      return 'aura';
    case 'party_hat':
    case 'headphones':
    case 'viking_helm':
    case 'pirate_tricorn':
    case 'wizard_hat':
    case 'royal_crown':
    case 'flower_crown':
    default:
      return 'headwear';
  }
}

export function getAccessoryAnchorForCharacter(
  character: MascotCharacter,
  accessory: MascotAccessory
): MascotAnchorPoint {
  const slot = getAccessorySlot(accessory);
  if (slot === 'none') return { x: 0, y: 0, scale: 1, rotate: 0 };
  const charMap = MASCOT_ANCHOR_MAPS[character] || MASCOT_ANCHOR_MAPS.quizzie;
  return charMap[slot];
}

export function getSvgAnchorTransform(
  character: MascotCharacter,
  accessory: MascotAccessory
): string {
  const a = getAccessoryAnchorForCharacter(character, accessory);
  const slot = getAccessorySlot(accessory);
  const pivotX = 60;
  const pivotY = slot === 'eyewear' ? 62 : slot === 'neckwear' ? 86 : 34;
  const parts: string[] = [];
  if (a.x !== 0 || a.y !== 0) {
    parts.push(`translate(${a.x}, ${a.y})`);
  }
  if (a.rotate) {
    parts.push(`rotate(${a.rotate} ${pivotX} ${pivotY})`);
  }
  if (a.scale !== 1) {
    parts.push(`translate(${pivotX}, ${pivotY}) scale(${a.scale}) translate(${-pivotX}, ${-pivotY})`);
  }
  return parts.join(' ');
}

export function getRecommendedMascotForWorld(worldId: string): MascotCharacterMeta {
  const direct = MASCOT_CATALOG.find((m) => m.pairedWorldId === worldId);
  if (direct) return direct;
  if (worldId === 'modern_atelier') return MASCOT_CATALOG[0];
  return MASCOT_CATALOG[0];
}

export const MASCOT_ACCESSORY_CATALOG: MascotAccessoryMeta[] = [
  {
    id: 'none',
    name: 'No Accessory',
    category: 'None',
    description: 'Natural mascot look with their signature pose.',
    costCoins: 0,
    rarity: 'Starter',
    previewEmoji: 'sparkles',
  },
  {
    id: 'scholar_glasses',
    name: 'Gold Scholar Frames',
    category: 'Eyewear',
    description: 'Classic round golden frames fitted to every species eye socket.',
    costCoins: 12,
    rarity: 'Starter',
    previewEmoji: 'search',
  },
  {
    id: 'bow_tie',
    name: 'Crimson Silk Bowtie',
    category: 'Flair',
    description: 'Dapper professor bowtie worn neatly under the chin.',
    costCoins: 15,
    rarity: 'Starter',
    previewEmoji: 'gift',
  },
  {
    id: 'party_hat',
    name: 'Starlight Party Cone',
    category: 'Headwear',
    description: 'Festive striped celebration cone with a golden pom-pom.',
    costCoins: 18,
    rarity: 'Rare',
    previewEmoji: 'sparkles',
  },
  {
    id: 'headphones',
    name: 'Studio Beats Headset',
    category: 'Headwear',
    description: 'Over-ear study headphones for deep lo-fi focus.',
    costCoins: 22,
    rarity: 'Rare',
    previewEmoji: 'music',
  },
  {
    id: 'explorer_goggles',
    name: 'Aviator Study Goggles',
    category: 'Eyewear',
    description: 'Brass-rimmed expedition goggles perched cleanly on the brow.',
    costCoins: 24,
    rarity: 'Rare',
    previewEmoji: 'compass',
  },
  {
    id: 'flower_crown',
    name: 'Botanical Blossom Crown',
    category: 'Headwear',
    description: 'Woven spring petals & leaves seated naturally atop the head.',
    costCoins: 26,
    rarity: 'Rare',
    previewEmoji: 'seedling',
  },
  {
    id: 'detective_monocle',
    name: 'Sherlock Monocle',
    category: 'Eyewear',
    description: 'Polished brass monocle with a delicate gold chain.',
    costCoins: 28,
    rarity: 'Rare',
    previewEmoji: 'search',
  },
  {
    id: 'viking_helm',
    name: 'Valhalla Horned Helm',
    category: 'Headwear',
    description: 'Fierce Nordic iron helmet with curved ivory horns.',
    costCoins: 35,
    rarity: 'Epic',
    previewEmoji: 'sword',
  },
  {
    id: 'pirate_tricorn',
    name: "Captain's Tricorn Hat",
    category: 'Headwear',
    description: 'Swashbuckling captain hat with a golden emblem.',
    costCoins: 40,
    rarity: 'Epic',
    previewEmoji: 'compass',
  },
  {
    id: 'wizard_hat',
    name: 'Archmage Star Hat',
    category: 'Headwear',
    description: 'Mystic indigo pointed hat adorned with moons and stars.',
    costCoins: 45,
    rarity: 'Epic',
    previewEmoji: 'sparkles',
  },
  {
    id: 'laurel_wreath',
    name: 'Olympian Golden Laurel',
    category: 'Aura',
    description: 'Classical scholar victory wreath encircling the brow.',
    costCoins: 50,
    rarity: 'Epic',
    previewEmoji: 'seedling',
  },
  {
    id: 'angel_halo',
    name: 'Radiant Golden Halo',
    category: 'Aura',
    description: 'Floating luminous ring of pure golden light.',
    costCoins: 55,
    rarity: 'Epic',
    previewEmoji: 'sun',
  },
  {
    id: 'cyber_visor',
    name: 'Neon Cyber Visor',
    category: 'Eyewear',
    description: 'Holographic cyan-magenta HUD visor from 2099.',
    costCoins: 65,
    rarity: 'Legendary',
    previewEmoji: 'prism',
  },
  {
    id: 'royal_crown',
    name: 'Sovereign Gem Crown',
    category: 'Headwear',
    description: 'Solid gold grandmaster crown set with rubies and sapphires.',
    costCoins: 85,
    rarity: 'Legendary',
    previewEmoji: 'crown',
  },
];

export const MASCOT_THEME_CATALOG: Array<{
  id: MascotColorTheme;
  label: string;
  swatchClass: string;
  bgHex: string;
}> = [
  { id: 'indigo', label: 'Royal Indigo', swatchClass: 'bg-indigo-600', bgHex: '#312e81' },
  { id: 'violet', label: 'Cosmic Violet', swatchClass: 'bg-violet-600', bgHex: '#4c1d95' },
  { id: 'emerald', label: 'Sage Emerald', swatchClass: 'bg-emerald-600', bgHex: '#064e3b' },
  { id: 'amber', label: 'Solar Amber', swatchClass: 'bg-amber-500', bgHex: '#78350f' },
  { id: 'rose', label: 'Crimson Rose', swatchClass: 'bg-rose-600', bgHex: '#881337' },
  { id: 'sky', label: 'Glacier Sky', swatchClass: 'bg-sky-500', bgHex: '#0c4a6e' },
];

export const MASCOT_STORAGE_KEYS = {
  CHARACTER: 'quizme_mascot_character_v1',
  THEME: 'quizme_mascot_theme_v1',
  ACCESSORY: 'quizme_mascot_accessory_v1',
  COINS: 'quizme_mascot_coins_v1',
  UNLOCKED_MASCOTS: 'quizme_unlocked_mascots_v1',
  UNLOCKED_ACCESSORIES: 'quizme_unlocked_accessories_v1',
};

const DEFAULT_UNLOCKED_MASCOTS: MascotCharacter[] = [
  'quizzie',
  'foxy',
  'astro',
  'boba',
  'sparky',
];

const DEFAULT_UNLOCKED_ACCESSORIES: MascotAccessory[] = ['none'];

interface MascotPaletteSpec {
  bodyHighlight: string;
  bodyStart: string;
  bodyMid: string;
  bodyEnd: string;
  wingStart: string;
  wingEnd: string;
  earInner: string;
  bellyTop: string;
  bellyBottom: string;
  inkColor: string;
  accent: string;
  capTop: string;
  capBase: string;
  glowClass: string;
  bgHexStart: string;
  bgHexEnd: string;
}

const THEME_PALETTES: Record<MascotColorTheme, MascotPaletteSpec> = {
  indigo: {
    bodyHighlight: '#a5b4fc',
    bodyStart: '#818cf8',
    bodyMid: '#6366f1',
    bodyEnd: '#3730a3',
    wingStart: '#4f46e5',
    wingEnd: '#312e81',
    earInner: '#c7d2fe',
    bellyTop: '#ffffff',
    bellyBottom: '#e0e7ff',
    inkColor: '#1e1b4b',
    accent: '#f59e0b',
    capTop: '#1e1b4b',
    capBase: '#312e81',
    glowClass: 'from-indigo-500/35 via-purple-500/20 to-amber-400/20',
    bgHexStart: '#4338ca',
    bgHexEnd: '#1e1b4b',
  },
  violet: {
    bodyHighlight: '#d8b4fe',
    bodyStart: '#c084fc',
    bodyMid: '#9333ea',
    bodyEnd: '#581c87',
    wingStart: '#7e22ce',
    wingEnd: '#4c1d95',
    earInner: '#f3e8ff',
    bellyTop: '#ffffff',
    bellyBottom: '#f3e8ff',
    inkColor: '#2e1065',
    accent: '#fbbf24',
    capTop: '#2e1065',
    capBase: '#4c1d95',
    glowClass: 'from-violet-500/35 via-fuchsia-500/20 to-amber-400/20',
    bgHexStart: '#7e22ce',
    bgHexEnd: '#2e1065',
  },
  emerald: {
    bodyHighlight: '#6ee7b7',
    bodyStart: '#34d399',
    bodyMid: '#10b981',
    bodyEnd: '#065f46',
    wingStart: '#059669',
    wingEnd: '#064e3b',
    earInner: '#d1fae5',
    bellyTop: '#ffffff',
    bellyBottom: '#d1fae5',
    inkColor: '#022c22',
    accent: '#f59e0b',
    capTop: '#022c22',
    capBase: '#064e3b',
    glowClass: 'from-emerald-500/35 via-teal-500/20 to-amber-400/20',
    bgHexStart: '#059669',
    bgHexEnd: '#022c22',
  },
  amber: {
    bodyHighlight: '#fde68a',
    bodyStart: '#fbbf24',
    bodyMid: '#f59e0b',
    bodyEnd: '#92400e',
    wingStart: '#d97706',
    wingEnd: '#78350f',
    earInner: '#fef3c7',
    bellyTop: '#fffbeb',
    bellyBottom: '#fde68a',
    inkColor: '#451a03',
    accent: '#ef4444',
    capTop: '#451a03',
    capBase: '#78350f',
    glowClass: 'from-amber-500/35 via-orange-500/20 to-yellow-400/20',
    bgHexStart: '#d97706',
    bgHexEnd: '#451a03',
  },
  rose: {
    bodyHighlight: '#fda4af',
    bodyStart: '#fb7185',
    bodyMid: '#f43f5e',
    bodyEnd: '#9f1239',
    wingStart: '#e11d48',
    wingEnd: '#881337',
    earInner: '#ffe4e6',
    bellyTop: '#fff1f2',
    bellyBottom: '#fecdd3',
    inkColor: '#4c0519',
    accent: '#fbbf24',
    capTop: '#4c0519',
    capBase: '#881337',
    glowClass: 'from-rose-500/35 via-pink-500/20 to-amber-400/20',
    bgHexStart: '#e11d48',
    bgHexEnd: '#4c0519',
  },
  sky: {
    bodyHighlight: '#7dd3fc',
    bodyStart: '#38bdf8',
    bodyMid: '#0ea5e9',
    bodyEnd: '#075985',
    wingStart: '#0284c7',
    wingEnd: '#0c4a6e',
    earInner: '#e0f2fe',
    bellyTop: '#ffffff',
    bellyBottom: '#e0f2fe',
    inkColor: '#082f49',
    accent: '#f59e0b',
    capTop: '#082f49',
    capBase: '#0c4a6e',
    glowClass: 'from-sky-500/35 via-cyan-500/20 to-amber-400/20',
    bgHexStart: '#0284c7',
    bgHexEnd: '#082f49',
  },
};

function isBeakedCharacter(character: MascotCharacter): boolean {
  return character === 'quizzie' || character === 'atlas' || character === 'solaris';
}

export function calculateQuizMascotCoinsEarned(
  score: number,
  total: number,
  difficulty?: string,
  streak?: number
): { coins: number; breakdown: string[] } {
  if (total <= 0) return { coins: 0, breakdown: [] };
  const pct = Math.round((score / total) * 100);
  if (pct < 80) {
    return {
      coins: 0,
      breakdown: ['Score 80%+ on a quiz to earn Mascot Coins!'],
    };
  }

  let coins = 0;
  const breakdown: string[] = [];

  if (pct === 100 && total >= 3) {
    coins += 8;
    breakdown.push('Flawless 100% Score (+8 Coins)');
  } else if (pct >= 90) {
    coins += 4;
    breakdown.push('90%+ High Mastery (+4 Coins)');
  } else {
    coins += 2;
    breakdown.push('80%+ Solid Pass (+2 Coins)');
  }

  if (difficulty === 'Master' || difficulty === 'Hard') {
    coins += 3;
    breakdown.push('Master Difficulty Bonus (+3 Coins)');
  }

  if ((streak || 0) >= 5) {
    coins += 2;
    breakdown.push('5+ Day Streak Multiplier (+2 Coins)');
  }

  return { coins, breakdown };
}

/**
 * Generates a standalone SVG string representing the customized mascot
 * with species-accurate geometry, facial anatomy, theme palette, and accessory.
 */
export function generateMascotIconSvgString(
  character: MascotCharacter,
  theme: MascotColorTheme,
  accessory: MascotAccessory
): string {
  const palette = THEME_PALETTES[theme] || THEME_PALETTES.indigo;

  const renderCharacterIconLayer = () => {
    switch (character) {
      case 'foxy':
        return `
          <path d="M 80 86 C 108 72, 114 96, 94 106 C 78 112, 58 108, 46 100 Z" fill="${palette.bodyStart}" stroke="${palette.inkColor}" stroke-width="1.6" />
          <path d="M 97 84 C 110 82, 111 98, 97 104 C 90 100, 91 89, 97 84 Z" fill="#ffffff" />
          <path d="M 27 54 L 15 17 L 48 39 Z" fill="${palette.bodyEnd}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M 29 49 L 21 25 L 43 40 Z" fill="${palette.earInner}" />
          <path d="M 93 54 L 105 17 L 72 39 Z" fill="${palette.bodyEnd}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M 91 49 L 99 25 L 77 40 Z" fill="${palette.earInner}" />
          <path d="M 25 68 C 23 48, 39 36, 60 36 C 81 36, 97 48, 95 68 C 94 92, 79 106, 60 106 C 41 106, 26 92, 25 68 Z" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.8" />
          <path d="M 26 69 Q 42 86 60 79 Q 78 86 94 69 Q 89 104 60 104 Q 31 104 26 69 Z" fill="#ffffff" />
          <ellipse cx="49" cy="92" rx="11.5" ry="5.8" transform="rotate(14 49 92)" fill="${palette.wingStart}" stroke="#ffffff" stroke-width="1.5" />
          <ellipse cx="71" cy="92" rx="11.5" ry="5.8" transform="rotate(-14 71 92)" fill="${palette.wingStart}" stroke="#ffffff" stroke-width="1.5" />
        `;
      case 'astro':
        return `
          <path d="M 90 92 C 110 82, 111 56, 97 50" stroke="${palette.bodyEnd}" stroke-width="7" stroke-linecap="round" fill="none" />
          <polygon points="28,50 20,19 48,37" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <polygon points="31,46 25,25 44,38" fill="#fbcfe8" />
          <polygon points="92,50 100,19 72,37" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <polygon points="89,46 95,25 76,38" fill="#fbcfe8" />
          <ellipse cx="60" cy="73" rx="35" ry="31" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.8" />
          <ellipse cx="60" cy="84" rx="22" ry="18" fill="#ffffff" opacity="0.94" />
          <ellipse cx="60" cy="89" rx="26" ry="5.5" fill="none" stroke="#38bdf8" stroke-width="2.4" />
          <ellipse cx="23" cy="57" rx="7.5" ry="12" transform="rotate(-28 23 57)" fill="#ffffff" stroke="${palette.bodyEnd}" stroke-width="1.8" />
          <polygon points="17,34 19,39 25,39 20,42 22,47 17,44 12,47 14,42 9,39 15,39" fill="#fbbf24" />
        `;
      case 'boba':
        return `
          <circle cx="29" cy="34" r="12.5" fill="${palette.capTop}" stroke="${palette.inkColor}" stroke-width="1.5" />
          <circle cx="91" cy="34" r="12.5" fill="${palette.capTop}" stroke="${palette.inkColor}" stroke-width="1.5" />
          <ellipse cx="60" cy="74" rx="37" ry="33" fill="#ffffff" stroke="${palette.bodyEnd}" stroke-width="2.6" />
          <ellipse cx="44" cy="63" rx="13.5" ry="15" transform="rotate(-14 44 63)" fill="${palette.capTop}" />
          <ellipse cx="76" cy="63" rx="13.5" ry="15" transform="rotate(14 76 63)" fill="${palette.capTop}" />
          <rect x="49" y="81" width="22" height="24" rx="5" fill="#fde68a" stroke="#b45309" stroke-width="1.8" />
          <line x1="60" y1="72" x2="64" y2="82" stroke="#ec4899" stroke-width="3.2" stroke-linecap="round" />
          <circle cx="54" cy="99" r="2.2" fill="#451a03" />
          <circle cx="60" cy="100" r="2.2" fill="#451a03" />
          <circle cx="66" cy="99" r="2.2" fill="#451a03" />
          <ellipse cx="46" cy="91" rx="7" ry="5" fill="${palette.capTop}" />
          <ellipse cx="74" cy="91" rx="7" ry="5" fill="${palette.capTop}" />
        `;
      case 'sparky':
        return `
          <path d="M 27 68 L 5 42 L 14 70 L 7 84 L 29 82 Z" fill="${palette.wingStart}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M 93 68 L 115 42 L 106 70 L 113 84 L 91 82 Z" fill="${palette.wingStart}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M 38 42 C 29 21, 18 18, 21 32 C 22 40, 31 46, 38 46 Z" fill="#fbbf24" stroke="#92400e" stroke-width="1.4" />
          <path d="M 82 42 C 91 21, 102 18, 99 32 C 98 40, 89 46, 82 46 Z" fill="#fbbf24" stroke="#92400e" stroke-width="1.4" />
          <ellipse cx="60" cy="75" rx="34" ry="31" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.8" />
          <ellipse cx="60" cy="86" rx="22" ry="18" fill="#fef3c7" />
          <path d="M 80 73 C 90 66, 98 73, 91 81 C 86 84, 81 79, 80 73 Z" fill="#f97316" />
          <circle cx="88" cy="75" r="3" fill="#fde047" />
        `;
      case 'pixel':
        return `
          <path d="M 26 52 L 8 40 M 24 64 L 6 62 M 26 76 L 10 82" stroke="#f472b6" stroke-width="5.5" stroke-linecap="round" />
          <path d="M 94 52 L 112 40 M 96 64 L 114 62 M 94 76 L 110 82" stroke="#f472b6" stroke-width="5.5" stroke-linecap="round" />
          <ellipse cx="60" cy="74" rx="34" ry="30" fill="${palette.bodyStart}" stroke="${palette.inkColor}" stroke-width="1.8" />
          <ellipse cx="60" cy="85" rx="22" ry="17" fill="#ffffff" opacity="0.92" />
          <circle cx="22" cy="82" r="6.5" fill="${palette.bodyStart}" stroke="#ffffff" stroke-width="1.5" />
          <line x1="19" y1="76" x2="16" y2="68" stroke="${palette.bodyStart}" stroke-width="3.2" stroke-linecap="round" />
          <line x1="24" y1="76" x2="27" y2="68" stroke="${palette.bodyStart}" stroke-width="3.2" stroke-linecap="round" />
          <rect x="96" y="24" width="6" height="6" rx="1" fill="#38bdf8" />
        `;
      case 'zeno':
        return `
          <path d="M 88 86 C 106 78, 108 58, 94 56" stroke="${palette.bodyMid}" stroke-width="8" stroke-linecap="round" fill="none" />
          <polygon points="28,50 20,20 48,38" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <polygon points="31,46 25,26 44,39" fill="#fef3c7" />
          <polygon points="92,50 100,20 72,38" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.6" stroke-linejoin="round" />
          <polygon points="89,46 95,26 76,39" fill="#fef3c7" />
          <ellipse cx="60" cy="74" rx="35" ry="31" fill="${palette.bodyStart}" stroke="${palette.inkColor}" stroke-width="1.8" />
          <path d="M 27 74 Q 44 62 60 74 Q 76 62 93 74 Q 87 104 60 104 Q 33 104 27 74 Z" fill="#fffbeb" />
          <path d="M 32 91 Q 60 101 88 91 L 101 99 L 90 105 L 80 96 Z" fill="#e11d48" stroke="#881337" stroke-width="1" />
          <ellipse cx="25" cy="56" rx="9.5" ry="5.5" transform="rotate(-32 25 56)" fill="#fffbeb" stroke="${palette.inkColor}" stroke-width="1.5" />
        `;
      case 'nova':
        return `
          <path d="M 28 46 C 10 55, 9 78, 25 89" stroke="#f472b6" stroke-width="7.5" stroke-linecap="round" fill="none" />
          <polygon points="34,46 24,22 46,36" fill="#ffffff" stroke="${palette.bodyMid}" stroke-width="1.8" stroke-linejoin="round" />
          <polygon points="86,46 96,22 74,36" fill="#ffffff" stroke="${palette.bodyMid}" stroke-width="1.8" stroke-linejoin="round" />
          <polygon points="60,10 52,42 68,42" fill="#fbbf24" stroke="#b45309" stroke-width="1.5" />
          <ellipse cx="60" cy="75" rx="34" ry="30" fill="#ffffff" stroke="${palette.bodyMid}" stroke-width="2.2" />
          <ellipse cx="60" cy="85" rx="22" ry="17" fill="${palette.earInner}" opacity="0.65" />
          <ellipse cx="33" cy="89" rx="7.5" ry="5" transform="rotate(-18 33 89)" fill="#fbbf24" stroke="#92400e" stroke-width="1.2" />
          <ellipse cx="87" cy="83" rx="7.5" ry="5" transform="rotate(18 87 83)" fill="#fbbf24" stroke="#92400e" stroke-width="1.2" />
        `;
      case 'atlas':
        return `
          <ellipse cx="60" cy="74" rx="35" ry="33" fill="#0f172a" stroke="${palette.bodyStart}" stroke-width="2" />
          <ellipse cx="60" cy="81" rx="24" ry="24" fill="#ffffff" />
          <path d="M 40 73 Q 60 83 80 73 Q 60 78 40 73 Z" fill="#fbbf24" />
          <circle cx="91" cy="86" r="9.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.8" />
          <circle cx="91" cy="86" r="6" fill="#fffbeb" />
          <polygon points="91,80 93,86 91,92 89,86" fill="#ef4444" />
        `;
      case 'solaris':
        return `
          <polygon points="60,7 48,36 60,28 72,36" fill="#fbbf24" stroke="#b45309" stroke-width="1.2" />
          <path d="M 24 76 L 6 48 L 19 57 L 10 37 L 30 52 Z" fill="#f97316" stroke="#9a3412" stroke-width="1.3" />
          <path d="M 96 76 L 114 48 L 101 57 L 110 37 L 90 52 Z" fill="#f97316" stroke="#9a3412" stroke-width="1.3" />
          <ellipse cx="60" cy="76" rx="34" ry="30" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.8" />
          <ellipse cx="60" cy="86" rx="22" ry="18" fill="#fef3c7" />
        `;
      case 'quizzie':
      default:
        return `
          <path d="M 25 68 C 11 53, 14 37, 29 48 Z" fill="${palette.wingStart}" stroke="${palette.inkColor}" stroke-width="1.5" />
          <path d="M 16 48 C 9 30, 19 16, 28 21 C 28 33, 22 42, 16 48 Z" fill="#fbbf24" stroke="#92400e" stroke-width="1.1" />
          <path d="M 95 66 C 107 74, 105 91, 92 94 Z" fill="${palette.wingStart}" stroke="${palette.inkColor}" stroke-width="1.5" />
          <path d="M 30 48 L 20 29 L 43 41 Z" fill="${palette.wingStart}" stroke="${palette.inkColor}" stroke-width="1.4" />
          <path d="M 90 48 L 100 29 L 77 41 Z" fill="${palette.wingStart}" stroke="${palette.inkColor}" stroke-width="1.4" />
          <ellipse cx="60" cy="74" rx="35" ry="32" fill="${palette.bodyMid}" stroke="${palette.inkColor}" stroke-width="1.8" />
          <ellipse cx="60" cy="83" rx="24" ry="21" fill="#ffffff" opacity="0.94" />
        `;
    }
  };

  const renderFaceFeatureSvg = () => {
    const beaked = isBeakedCharacter(character);
    if (beaked) {
      return `<polygon points="54.5,68 65.5,68 60,76.5" fill="#f59e0b" stroke="${palette.inkColor}" stroke-width="1.2" stroke-linejoin="round" />`;
    }
    return `
      <ellipse cx="60" cy="69.5" rx="4.2" ry="3" fill="${palette.inkColor}" />
      <path d="M 55 74.5 Q 60 79 65 74.5" stroke="${palette.inkColor}" stroke-width="2.1" stroke-linecap="round" fill="none" />
    `;
  };

  const renderAccessoryIconLayer = () => {
    const anchorTransform = getSvgAnchorTransform(character, accessory);
    let inner = '';
    switch (accessory) {
      case 'scholar_glasses':
        inner = `
          <circle cx="44" cy="62" r="14" stroke="#fbbf24" stroke-width="3" fill="rgba(255,255,255,0.1)" />
          <circle cx="76" cy="62" r="14" stroke="#fbbf24" stroke-width="3" fill="rgba(255,255,255,0.1)" />
          <line x1="58" y1="62" x2="62" y2="62" stroke="#fbbf24" stroke-width="3" />
        `;
        break;
      case 'bow_tie':
        inner = `
          <polygon points="60,88 45,81 45,95" fill="#e11d48" />
          <polygon points="60,88 75,81 75,95" fill="#e11d48" />
          <circle cx="60" cy="88" r="4" fill="#fbbf24" />
        `;
        break;
      case 'party_hat':
        inner = `
          <polygon points="60,8 44,42 76,42" fill="#ec4899" stroke="#ffffff" stroke-width="1.5" />
          <circle cx="60" cy="8" r="5" fill="#fde047" />
        `;
        break;
      case 'headphones':
        inner = `
          <path d="M 24 62 A 36 36 0 0 1 96 62" stroke="#0f172a" stroke-width="6" fill="none" />
          <rect x="16" y="52" width="10" height="22" rx="5" fill="#38bdf8" stroke="#0f172a" stroke-width="2" />
          <rect x="94" y="52" width="10" height="22" rx="5" fill="#38bdf8" stroke="#0f172a" stroke-width="2" />
        `;
        break;
      case 'explorer_goggles':
        inner = `
          <rect x="28" y="34" width="64" height="7" rx="3.5" fill="#78350f" />
          <rect x="31" y="32" width="24" height="16" rx="7" fill="#38bdf8" fill-opacity="0.72" stroke="#d97706" stroke-width="2.5" />
          <rect x="65" y="32" width="24" height="16" rx="7" fill="#38bdf8" fill-opacity="0.72" stroke="#d97706" stroke-width="2.5" />
          <line x1="55" y1="39" x2="65" y2="39" stroke="#d97706" stroke-width="2.5" />
        `;
        break;
      case 'flower_crown':
        inner = `
          <path d="M 32 42 Q 60 32 88 42" stroke="#10b981" stroke-width="3.5" fill="none" stroke-linecap="round" />
          <circle cx="40" cy="39" r="5" fill="#f472b6" />
          <circle cx="40" cy="39" r="2" fill="#fde047" />
          <circle cx="60" cy="35" r="5.5" fill="#fb7185" />
          <circle cx="60" cy="35" r="2.2" fill="#fde047" />
          <circle cx="80" cy="39" r="5" fill="#c084fc" />
          <circle cx="80" cy="39" r="2" fill="#fde047" />
        `;
        break;
      case 'detective_monocle':
        inner = `
          <circle cx="76" cy="62" r="14" stroke="#fbbf24" stroke-width="3.5" fill="rgba(56,189,248,0.18)" />
          <path d="M 88 68 Q 94 84 84 96" stroke="#fbbf24" stroke-width="2" fill="none" stroke-dasharray="2 2" />
        `;
        break;
      case 'viking_helm':
        inner = `
          <path d="M 38 42 C 20 34, 16 16, 28 14 C 30 24, 34 32, 42 36 Z" fill="#fef3c7" stroke="#92400e" stroke-width="1.5" />
          <path d="M 82 42 C 100 34, 104 16, 92 14 C 90 24, 86 32, 78 36 Z" fill="#fef3c7" stroke="#92400e" stroke-width="1.5" />
          <path d="M 36 42 Q 60 22 84 42 Z" fill="#64748b" stroke="#334155" stroke-width="2" />
        `;
        break;
      case 'pirate_tricorn':
        inner = `
          <path d="M 22 42 Q 60 12 98 42 L 84 46 L 36 46 Z" fill="#1e293b" stroke="#fbbf24" stroke-width="2.5" />
          <circle cx="60" cy="34" r="4.5" fill="#fbbf24" />
        `;
        break;
      case 'wizard_hat':
        inner = `
          <ellipse cx="60" cy="40" rx="34" ry="7" fill="#312e81" stroke="#fbbf24" stroke-width="2" />
          <polygon points="64,4 40,40 80,40" fill="#4338ca" stroke="#fbbf24" stroke-width="1.5" />
          <polygon points="60,24 62,28 66,28 63,31 64,35 60,32 56,35 57,31 54,28 58,28" fill="#fde047" />
        `;
        break;
      case 'laurel_wreath':
        inner = `
          <path d="M 28 45 Q 24 26 42 20" stroke="#fbbf24" stroke-width="2.8" fill="none" stroke-linecap="round" />
          <path d="M 92 45 Q 96 26 78 20" stroke="#fbbf24" stroke-width="2.8" fill="none" stroke-linecap="round" />
          <ellipse cx="29" cy="34" rx="4" ry="2.2" transform="rotate(-35 29 34)" fill="#fde047" />
          <ellipse cx="36" cy="24" rx="4" ry="2.2" transform="rotate(-15 36 24)" fill="#fde047" />
          <ellipse cx="91" cy="34" rx="4" ry="2.2" transform="rotate(35 91 34)" fill="#fde047" />
          <ellipse cx="84" cy="24" rx="4" ry="2.2" transform="rotate(15 84 24)" fill="#fde047" />
        `;
        break;
      case 'angel_halo':
        inner = `
          <ellipse cx="60" cy="18" rx="24" ry="6" stroke="#fde047" stroke-width="4.5" fill="none" />
        `;
        break;
      case 'cyber_visor':
        inner = `
          <rect x="26" y="52" width="68" height="19" rx="9" fill="#06b6d4" fill-opacity="0.82" stroke="#f472b6" stroke-width="2.5" />
          <line x1="34" y1="58" x2="86" y2="58" stroke="#ffffff" stroke-width="2" stroke-opacity="0.8" />
        `;
        break;
      case 'royal_crown':
        inner = `
          <polygon points="34,42 30,18 48,30 60,12 72,30 90,18 86,42" fill="#fbbf24" stroke="#b45309" stroke-width="2" />
          <circle cx="60" cy="28" r="3.5" fill="#e11d48" />
          <circle cx="44" cy="33" r="2.5" fill="#3b82f6" />
          <circle cx="76" cy="33" r="2.5" fill="#3b82f6" />
        `;
        break;
      default:
        return '';
    }
    return anchorTransform ? `<g transform="${anchorTransform}">${inner}</g>` : inner;
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="512" height="512">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${palette.bgHexStart}" />
        <stop offset="100%" stop-color="${palette.bgHexEnd}" />
      </linearGradient>
    </defs>
    <rect x="4" y="4" width="112" height="112" rx="28" fill="url(#bgGrad)" stroke="${palette.accent}" stroke-width="3" />
    ${renderCharacterIconLayer()}
    <circle cx="44" cy="62" r="10.5" fill="#ffffff" stroke="${palette.inkColor}" stroke-width="1.2" />
    <circle cx="76" cy="62" r="10.5" fill="#ffffff" stroke="${palette.inkColor}" stroke-width="1.2" />
    <circle cx="44" cy="62" r="6" fill="${palette.inkColor}" />
    <circle cx="76" cy="62" r="6" fill="${palette.inkColor}" />
    <circle cx="41.8" cy="59.5" r="2.4" fill="#ffffff" />
    <circle cx="73.8" cy="59.5" r="2.4" fill="#ffffff" />
    ${renderFaceFeatureSvg()}
    ${renderAccessoryIconLayer()}
  </svg>`;
}

export function getMascotIconDataUrl(
  character: MascotCharacter,
  theme?: MascotColorTheme,
  accessory?: MascotAccessory
): string {
  const svg = generateMascotIconSvgString(character, theme || 'indigo', accessory || 'none');
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const MASCOT_APP_ICON_MAP: Record<MascotCharacter, string> = {
  quizzie: getMascotIconDataUrl('quizzie', 'violet', 'scholar_glasses'),
  foxy: getMascotIconDataUrl('foxy', 'sky', 'bow_tie'),
  astro: getMascotIconDataUrl('astro', 'indigo', 'headphones'),
  boba: getMascotIconDataUrl('boba', 'emerald', 'flower_crown'),
  sparky: getMascotIconDataUrl('sparky', 'rose', 'viking_helm'),
  pixel: getMascotIconDataUrl('pixel', 'sky', 'cyber_visor'),
  zeno: getMascotIconDataUrl('zeno', 'amber', 'detective_monocle'),
  nova: getMascotIconDataUrl('nova', 'violet', 'wizard_hat'),
  atlas: getMascotIconDataUrl('atlas', 'sky', 'explorer_goggles'),
  solaris: getMascotIconDataUrl('solaris', 'rose', 'royal_crown'),
};

let customManifestBlobUrl: string | null = null;

function drawCanvasStarBadge(ctx: CanvasRenderingContext2D, size: number, accentColor: string) {
  const badgeSize = Math.round(size * 0.22);
  const pad = Math.round(size * 0.05);
  const cx = pad + badgeSize / 2;
  const cy = pad + badgeSize / 2;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, badgeSize / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(2, Math.round(size * 0.012));
  ctx.stroke();

  const outerR = badgeSize * 0.28;
  const innerR = badgeSize * 0.13;
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function syncMascotFaviconAndDesktopIcon(
  character: MascotCharacter,
  theme: MascotColorTheme,
  accessory: MascotAccessory
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  try {
    const iconUrl = getMascotIconDataUrl(character, theme, accessory);
    const mascotMeta = MASCOT_CATALOG.find((m) => m.id === character) || MASCOT_CATALOG[0];

    let iconLink = document.querySelector("link[rel='icon']") as HTMLLinkElement | null;
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.type = 'image/svg+xml';
    iconLink.href = iconUrl;

    let shortcutLink = document.querySelector("link[rel='shortcut icon']") as HTMLLinkElement | null;
    if (!shortcutLink) {
      shortcutLink = document.createElement('link');
      shortcutLink.rel = 'shortcut icon';
      document.head.appendChild(shortcutLink);
    }
    shortcutLink.href = iconUrl;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const createPngUrl = (size: number) => {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const r = Math.round(size * 0.22);
            ctx.beginPath();
            ctx.moveTo(r, 0);
            ctx.lineTo(size - r, 0);
            ctx.quadraticCurveTo(size, 0, size, r);
            ctx.lineTo(size, size - r);
            ctx.quadraticCurveTo(size, size, size - r, size);
            ctx.lineTo(r, size);
            ctx.quadraticCurveTo(0, size, 0, size - r);
            ctx.lineTo(0, r);
            ctx.quadraticCurveTo(0, 0, r, 0);
            ctx.closePath();
            ctx.clip();

            ctx.drawImage(img, 0, 0, size, size);

            if (accessory !== 'none') {
              drawCanvasStarBadge(ctx, size, THEME_PALETTES[theme]?.accent || '#fbbf24');
            }

            return canvas.toDataURL('image/png');
          }
          return iconUrl;
        };

        const png64 = createPngUrl(64);
        const png192 = createPngUrl(192);
        const png512 = createPngUrl(512);

        if (iconLink) {
          iconLink.type = 'image/png';
          iconLink.href = png64;
        }
        if (shortcutLink) {
          shortcutLink.href = png64;
        }

        let appleLink = document.querySelector("link[rel='apple-touch-icon']") as HTMLLinkElement | null;
        if (!appleLink) {
          appleLink = document.createElement('link');
          appleLink.rel = 'apple-touch-icon';
          document.head.appendChild(appleLink);
        }
        appleLink.href = png192;

        const dynamicManifest = {
          name: `Quiz Me! — ${mascotMeta.title}`,
          short_name: 'Quiz Me!',
          description: 'Interactive Quiz Studio & Gamified Learning Companion',
          start_url: '/',
          display: 'standalone',
          background_color: '#0f172a',
          theme_color: THEME_PALETTES[theme]?.bgHexStart || '#4f46e5',
          icons: [
            {
              src: png192,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: png512,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        };

        if (customManifestBlobUrl) {
          URL.revokeObjectURL(customManifestBlobUrl);
        }
        const blob = new Blob([JSON.stringify(dynamicManifest)], {
          type: 'application/manifest+json',
        });
        customManifestBlobUrl = URL.createObjectURL(blob);

        let manifestLink = document.querySelector("link[rel='manifest']") as HTMLLinkElement | null;
        if (!manifestLink) {
          manifestLink = document.createElement('link');
          manifestLink.rel = 'manifest';
          document.head.appendChild(manifestLink);
        }
        manifestLink.href = customManifestBlobUrl;
      } catch {
        // non-fatal canvas fallback
      }
    };
    img.src = iconUrl;
  } catch (e) {
    console.warn('Could not update dynamic mascot favicon:', e);
  }
}

export function downloadCustomMascotDesktopIcon(
  character: MascotCharacter,
  theme: MascotColorTheme,
  accessory: MascotAccessory
): void {
  if (typeof window === 'undefined') return;
  const iconUrl = getMascotIconDataUrl(character, theme, accessory);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const r = Math.round(size * 0.22);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.clip();

    ctx.drawImage(img, 0, 0, size, size);

    if (accessory !== 'none') {
      drawCanvasStarBadge(ctx, size, THEME_PALETTES[theme]?.accent || '#fbbf24');
    }

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `quizme-${character}-${accessory}-app-icon.png`;
    a.click();
  };
  img.src = iconUrl;
}

export function getSavedMascotPreferences(): {
  character: MascotCharacter;
  theme: MascotColorTheme;
  accessory: MascotAccessory;
  coins: number;
  unlockedMascots: MascotCharacter[];
  unlockedAccessories: MascotAccessory[];
} {
  if (typeof window === 'undefined') {
    return {
      character: 'quizzie',
      theme: 'indigo',
      accessory: 'none',
      coins: 15,
      unlockedMascots: DEFAULT_UNLOCKED_MASCOTS,
      unlockedAccessories: DEFAULT_UNLOCKED_ACCESSORIES,
    };
  }
  const savedChar = localStorage.getItem(MASCOT_STORAGE_KEYS.CHARACTER) as MascotCharacter | null;
  const savedTheme = localStorage.getItem(MASCOT_STORAGE_KEYS.THEME) as MascotColorTheme | null;
  const savedAcc = localStorage.getItem(MASCOT_STORAGE_KEYS.ACCESSORY) as MascotAccessory | null;
  const savedCoinsRaw = localStorage.getItem(MASCOT_STORAGE_KEYS.COINS);
  const savedUnlockedMascotsRaw = localStorage.getItem(MASCOT_STORAGE_KEYS.UNLOCKED_MASCOTS);
  const savedUnlockedAccRaw = localStorage.getItem(MASCOT_STORAGE_KEYS.UNLOCKED_ACCESSORIES);

  const validChar = MASCOT_CATALOG.some((m) => m.id === savedChar) ? savedChar! : 'quizzie';
  const validTheme = MASCOT_THEME_CATALOG.some((t) => t.id === savedTheme)
    ? savedTheme!
    : 'indigo';
  const validAcc = MASCOT_ACCESSORY_CATALOG.some((a) => a.id === savedAcc)
    ? savedAcc!
    : 'none';

  let coins = 15;
  if (savedCoinsRaw !== null) {
    const parsed = parseInt(savedCoinsRaw, 10);
    if (!isNaN(parsed) && parsed >= 0) coins = parsed;
  }

  let unlockedMascots: MascotCharacter[] = [...DEFAULT_UNLOCKED_MASCOTS];
  if (savedUnlockedMascotsRaw) {
    try {
      const parsed = JSON.parse(savedUnlockedMascotsRaw);
      if (Array.isArray(parsed)) {
        unlockedMascots = Array.from(new Set([...DEFAULT_UNLOCKED_MASCOTS, ...parsed]));
      }
    } catch {
      // fallback
    }
  }

  let unlockedAccessories: MascotAccessory[] = [...DEFAULT_UNLOCKED_ACCESSORIES];
  if (savedUnlockedAccRaw) {
    try {
      const parsed = JSON.parse(savedUnlockedAccRaw);
      if (Array.isArray(parsed)) {
        unlockedAccessories = Array.from(new Set([...DEFAULT_UNLOCKED_ACCESSORIES, ...parsed]));
      }
    } catch {
      // fallback
    }
  }

  return {
    character: validChar,
    theme: validTheme,
    accessory: validAcc,
    coins,
    unlockedMascots,
    unlockedAccessories,
  };
}

export function saveMascotPreferences(
  character: MascotCharacter,
  theme: MascotColorTheme,
  accessory?: MascotAccessory,
  coins?: number,
  unlockedMascots?: MascotCharacter[],
  unlockedAccessories?: MascotAccessory[]
): void {
  if (typeof window === 'undefined') return;
  const current = getSavedMascotPreferences();
  const nextChar = character ?? current.character;
  const nextTheme = theme ?? current.theme;
  const nextAcc = accessory !== undefined ? accessory : current.accessory;
  const nextCoins = coins !== undefined ? coins : current.coins;
  const nextUnlockedMascots = unlockedMascots ?? current.unlockedMascots;
  const nextUnlockedAcc = unlockedAccessories ?? current.unlockedAccessories;

  try {
    localStorage.setItem(MASCOT_STORAGE_KEYS.CHARACTER, nextChar);
    localStorage.setItem(MASCOT_STORAGE_KEYS.THEME, nextTheme);
    localStorage.setItem(MASCOT_STORAGE_KEYS.ACCESSORY, nextAcc);
    localStorage.setItem(MASCOT_STORAGE_KEYS.COINS, String(nextCoins));
    localStorage.setItem(MASCOT_STORAGE_KEYS.UNLOCKED_MASCOTS, JSON.stringify(nextUnlockedMascots));
    localStorage.setItem(MASCOT_STORAGE_KEYS.UNLOCKED_ACCESSORIES, JSON.stringify(nextUnlockedAcc));
  } catch {
    // ignore storage quota errors
  }

  syncMascotFaviconAndDesktopIcon(nextChar, nextTheme, nextAcc);

  window.dispatchEvent(
    new CustomEvent('quizme-mascot-updated', {
      detail: {
        character: nextChar,
        theme: nextTheme,
        accessory: nextAcc,
        coins: nextCoins,
        unlockedMascots: nextUnlockedMascots,
        unlockedAccessories: nextUnlockedAcc,
      },
    })
  );
}

export function addMascotCoinsGlobal(deltaCoins: number): number {
  const current = getSavedMascotPreferences();
  const nextCoins = Math.max(0, current.coins + deltaCoins);
  saveMascotPreferences(
    current.character,
    current.theme,
    current.accessory,
    nextCoins,
    current.unlockedMascots,
    current.unlockedAccessories
  );
  return nextCoins;
}

export function useMascotPreferences() {
  const [prefs, setPrefs] = useState(getSavedMascotPreferences);

  useEffect(() => {
    syncMascotFaviconAndDesktopIcon(prefs.character, prefs.theme, prefs.accessory);

    const handleUpdate = () => {
      setPrefs(getSavedMascotPreferences());
    };
    window.addEventListener('quizme-mascot-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('quizme-mascot-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const setMascotCharacter = (character: MascotCharacter, syncDefaultTheme = false) => {
    const meta = MASCOT_CATALOG.find((m) => m.id === character);
    const nextTheme = syncDefaultTheme && meta ? meta.defaultTheme : prefs.theme;
    saveMascotPreferences(
      character,
      nextTheme,
      prefs.accessory,
      prefs.coins,
      prefs.unlockedMascots,
      prefs.unlockedAccessories
    );
  };

  const setMascotTheme = (theme: MascotColorTheme) => {
    saveMascotPreferences(
      prefs.character,
      theme,
      prefs.accessory,
      prefs.coins,
      prefs.unlockedMascots,
      prefs.unlockedAccessories
    );
  };

  const setMascotAccessory = (accessory: MascotAccessory) => {
    saveMascotPreferences(
      prefs.character,
      prefs.theme,
      accessory,
      prefs.coins,
      prefs.unlockedMascots,
      prefs.unlockedAccessories
    );
  };

  const addMascotCoins = (delta: number) => {
    return addMascotCoinsGlobal(delta);
  };

  const purchaseMascot = (characterId: MascotCharacter): { success: boolean; message: string } => {
    const meta = MASCOT_CATALOG.find((m) => m.id === characterId);
    if (!meta) return { success: false, message: 'Mascot not found.' };
    if (prefs.unlockedMascots.includes(characterId)) {
      setMascotCharacter(characterId, true);
      return { success: true, message: `${meta.title} equipped!` };
    }
    if (prefs.coins < meta.costCoins) {
      return {
        success: false,
        message: `Need ${meta.costCoins - prefs.coins} more Mascot Coins! Complete quizzes with 80%+ accuracy to earn Coins.`,
      };
    }
    const nextCoins = prefs.coins - meta.costCoins;
    const nextUnlocked = [...prefs.unlockedMascots, characterId];
    saveMascotPreferences(
      characterId,
      meta.defaultTheme,
      prefs.accessory,
      nextCoins,
      nextUnlocked,
      prefs.unlockedAccessories
    );
    return {
      success: true,
      message: `Unlocked ${meta.title}! Browser & desktop icon updated.`,
    };
  };

  const purchaseAccessory = (
    accessoryId: MascotAccessory
  ): { success: boolean; message: string } => {
    const meta = MASCOT_ACCESSORY_CATALOG.find((a) => a.id === accessoryId);
    if (!meta) return { success: false, message: 'Accessory not found.' };
    if (prefs.unlockedAccessories.includes(accessoryId)) {
      setMascotAccessory(accessoryId);
      return { success: true, message: `${meta.name} equipped!` };
    }
    if (prefs.coins < meta.costCoins) {
      return {
        success: false,
        message: `Need ${meta.costCoins - prefs.coins} more Mascot Coins! Score 80%+ on quizzes to earn Coins.`,
      };
    }
    const nextCoins = prefs.coins - meta.costCoins;
    const nextUnlocked = [...prefs.unlockedAccessories, accessoryId];
    saveMascotPreferences(
      prefs.character,
      prefs.theme,
      accessoryId,
      nextCoins,
      prefs.unlockedMascots,
      nextUnlocked
    );
    return {
      success: true,
      message: `Unlocked & equipped ${meta.name}!`,
    };
  };

  const currentMascotMeta =
    MASCOT_CATALOG.find((m) => m.id === prefs.character) || MASCOT_CATALOG[0];

  const currentAccessoryMeta =
    MASCOT_ACCESSORY_CATALOG.find((a) => a.id === prefs.accessory) || MASCOT_ACCESSORY_CATALOG[0];

  return {
    mascotCharacter: prefs.character,
    mascotTheme: prefs.theme,
    mascotAccessory: prefs.accessory,
    mascotCoins: prefs.coins,
    unlockedMascots: prefs.unlockedMascots,
    unlockedAccessories: prefs.unlockedAccessories,
    currentMascotMeta,
    currentAccessoryMeta,
    setMascotCharacter,
    setMascotTheme,
    setMascotAccessory,
    addMascotCoins,
    purchaseMascot,
    purchaseAccessory,
  };
}

interface MascotAvatarProps {
  mood?: MascotMood;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  interactive?: boolean;
  onClick?: () => void;
  showBadge?: boolean;
  character?: MascotCharacter;
  theme?: MascotColorTheme;
  accessory?: MascotAccessory;
  trackCursor?: boolean;
  animationsEnabled?: boolean;
  enableAutoSleep?: boolean;
  idleSleepTimeoutMs?: number;
}

const SIZE_MAP: Record<NonNullable<MascotAvatarProps['size']>, string> = {
  xs: 'w-8 h-8',
  sm: 'w-11 h-11',
  md: 'w-16 h-16',
  lg: 'w-24 h-24',
  xl: 'w-32 h-32',
};

export const MascotAvatar: React.FC<MascotAvatarProps> = ({
  mood = 'idle',
  size = 'md',
  className = '',
  interactive = true,
  onClick,
  character: propCharacter,
  theme: propTheme,
  accessory: propAccessory,
  trackCursor = true,
  animationsEnabled,
  enableAutoSleep,
  idleSleepTimeoutMs = 30000,
}) => {
  const uid = useId().replace(/:/g, '');
  const motionCfg = useMotionConfig();
  const canAnimateMascot =
    (animationsEnabled !== undefined ? animationsEnabled : motionCfg.mascotAnimationsEnabled) &&
    motionCfg.canAnimate;
  const shouldAutoSleep = enableAutoSleep !== undefined ? enableAutoSleep : interactive && size !== 'xs';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isHighFiving, setIsHighFiving] = useState(false);
  const [burstCounter, setBurstCounter] = useState(0);
  const [isAsleep, setIsAsleep] = useState(false);
  const [eyeOffset, setEyeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const bounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { mascotCharacter, mascotTheme, mascotAccessory } = useMascotPreferences();

  const activeCharacter = propCharacter || mascotCharacter;
  const activeTheme = propTheme || mascotTheme;
  const activeAccessory = propAccessory !== undefined ? propAccessory : mascotAccessory;
  const palette = THEME_PALETTES[activeTheme] || THEME_PALETTES.indigo;
  const effectiveMood: MascotMood = mood === 'idle' && isAsleep ? 'sleepy' : mood;

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current);
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, []);

  // Inactivity sleepy timer when idle (wakes immediately on pointer/key/mood activity)
  useEffect(() => {
    if (!shouldAutoSleep || !canAnimateMascot || mood !== 'idle') {
      setIsAsleep(false);
      return;
    }

    const resetSleepTimer = () => {
      setIsAsleep(false);
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = setTimeout(() => {
        setIsAsleep(true);
      }, idleSleepTimeoutMs);
    };

    resetSleepTimer();
    const wakeEvents: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll'];
    wakeEvents.forEach((evt) => window.addEventListener(evt, resetSleepTimer, { passive: true }));

    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
      wakeEvents.forEach((evt) => window.removeEventListener(evt, resetSleepTimer));
    };
  }, [shouldAutoSleep, canAnimateMascot, mood, idleSleepTimeoutMs]);

  // Desktop cursor-tracking pupils (guarded to fine-pointer desktop & awake eyes)
  useEffect(() => {
    if (
      !trackCursor ||
      !canAnimateMascot ||
      !motionCfg.isDesktopFinePointer ||
      effectiveMood === 'sleepy' ||
      effectiveMood === 'happy' ||
      effectiveMood === 'celebrate' ||
      effectiveMood === 'trophy'
    ) {
      setEyeOffset({ x: 0, y: 0 });
      return;
    }

    let rafId = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        setEyeOffset(computeClampedPupilOffset(e.clientX - cx, e.clientY - cy));
      });
    };

    const onWindowBlur = () => setEyeOffset({ x: 0, y: 0 });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('blur', onWindowBlur);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [trackCursor, canAnimateMascot, motionCfg.isDesktopFinePointer, effectiveMood]);

  const handleClick = () => {
    setIsAsleep(false);
    if (interactive) {
      playSyncedSound('ui.pop', { soundSyncEnabled: motionCfg.soundSyncEnabled });
      if (bounceTimerRef.current) {
        clearTimeout(bounceTimerRef.current);
      }
      setIsHighFiving(false);
      // Force clean CSS animation replay across rapid clicks
      requestAnimationFrame(() => {
        setIsHighFiving(true);
        setBurstCounter((c) => c + 1);
      });
      bounceTimerRef.current = setTimeout(() => {
        setIsHighFiving(false);
        bounceTimerRef.current = null;
      }, 650);
    }
    if (onClick) onClick();
  };

  const getRigClass = () => {
    if (!canAnimateMascot) return 'qm-mascot-rig';
    if (isHighFiving) return 'qm-mascot-rig qm-mascot-rig-highfive';
    switch (effectiveMood) {
      case 'celebrate':
      case 'trophy':
        return 'qm-mascot-rig qm-mascot-rig-celebrate';
      case 'happy':
      case 'streak':
        return 'qm-mascot-rig qm-mascot-rig-happy';
      case 'thinking':
        return 'qm-mascot-rig qm-mascot-rig-thinking';
      case 'confused':
        return 'qm-mascot-rig qm-mascot-rig-confused';
      case 'encourage':
      case 'comforting':
        return 'qm-mascot-rig qm-mascot-rig-encourage';
      case 'sleepy':
      case 'teacher':
      case 'idle':
      default:
        return 'qm-mascot-rig qm-mascot-rig-idle';
    }
  };

  const bodyGradId = `mascotBody_${uid}`;
  const bellyGradId = `mascotBelly_${uid}`;
  const wingGradId = `mascotWing_${uid}`;
  const goldGradId = `mascotGold_${uid}`;
  const glossGradId = `mascotGloss_${uid}`;
  const flameGradId = `mascotFlame_${uid}`;

  const renderUniqueCharacterPose = () => {
    switch (activeCharacter) {
      case 'foxy':
        return (
          <g>
            {/* Fluffy articulated tail wagging gently */}
            <g className="qm-mascot-tail">
              <path
                d="M 82 88 C 108 72, 118 92, 100 104 C 84 113, 64 109, 52 102 Z"
                fill={`url(#${bodyGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M 98 85 C 110 83, 112 97, 99 103 C 91 98, 92 89, 98 85 Z"
                fill="#ffffff"
              />
            </g>

            {/* Pointed Kitsune Ears with inner tufts */}
            <g className="qm-mascot-limb-l">
              <path
                d="M 27 54 L 14 16 L 48 39 Z"
                fill={`url(#${wingGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path d="M 29 49 L 20 24 L 43 40 Z" fill={palette.earInner} />
            </g>
            <g className="qm-mascot-limb-r">
              <path
                d="M 93 54 L 106 16 L 72 39 Z"
                fill={`url(#${wingGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path d="M 91 49 L 100 24 L 77 40 Z" fill={palette.earInner} />
            </g>

            {/* Sculpted Fox Cheek-Tapered Silhouette */}
            <path
              d="M 24 68 C 22 48, 38 35, 60 35 C 82 35, 98 48, 96 68 C 94 91, 80 106, 60 106 C 40 106, 26 91, 24 68 Z"
              fill={`url(#${bodyGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
            {/* Forehead highlight crescent */}
            <ellipse cx="60" cy="43" rx="22" ry="6.5" fill={`url(#${glossGradId})`} />

            {/* Crisp White Fox Cheek Mask */}
            <path
              d="M 25 69 Q 42 84 60 77 Q 78 84 95 69 C 91 94, 77 104, 60 104 C 43 104, 29 94, 25 69 Z"
              fill={`url(#${bellyGradId})`}
            />

            {/* Confident Crossed Paws */}
            <ellipse
              cx="49"
              cy="92"
              rx="11.5"
              ry="5.5"
              transform="rotate(14 49 92)"
              fill={`url(#${wingGradId})`}
              stroke="#ffffff"
              strokeWidth="1.4"
            />
            <ellipse
              cx="71"
              cy="92"
              rx="11.5"
              ry="5.5"
              transform="rotate(-14 71 92)"
              fill={`url(#${wingGradId})`}
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          </g>
        );

      case 'astro':
        return (
          <g>
            {/* Curled Cosmic Tail */}
            <path
              className="qm-mascot-tail"
              d="M 88 94 C 110 86, 114 57, 98 51 C 91 48, 89 58, 96 62"
              stroke={`url(#${wingGradId})`}
              strokeWidth="7"
              strokeLinecap="round"
              fill="none"
            />
            {/* Cosmic Cat Ears */}
            <g className="qm-mascot-limb-l">
              <polygon
                points="28,50 19,18 48,37"
                fill={`url(#${bodyGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <polygon points="31,46 24,25 44,38" fill="#fbcfe8" />
            </g>
            <g className="qm-mascot-limb-r">
              <polygon
                points="92,50 101,18 72,37"
                fill={`url(#${bodyGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <polygon points="89,46 96,25 76,38" fill="#fbcfe8" />
            </g>

            {/* Rounded Feline Body */}
            <ellipse
              cx="60"
              cy="73"
              rx="35"
              ry="32"
              fill={`url(#${bodyGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
            <ellipse cx="60" cy="46" rx="22" ry="6.5" fill={`url(#${glossGradId})`} />
            <ellipse cx="60" cy="84" rx="22" ry="18" fill={`url(#${bellyGradId})`} />

            {/* Spacesuit Collar Ring */}
            <ellipse
              cx="60"
              cy="90"
              rx="27"
              ry="5.8"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.4"
              opacity="0.9"
            />
            <circle cx="60" cy="95.5" r="2.8" fill="#fbbf24" stroke={palette.inkColor} strokeWidth="0.9" />

            {/* Raised Left Paw Reaching for Orbiting Star */}
            <g className="qm-mascot-limb-l">
              <ellipse
                cx="22"
                cy="57"
                rx="7.2"
                ry="12.5"
                transform="rotate(-28 22 57)"
                fill="#ffffff"
                stroke={palette.inkColor}
                strokeWidth="1.5"
              />
              <circle cx="21" cy="52" r="2.4" fill="#f9a8d4" />
            </g>
            <polygon
              className="qm-mascot-float"
              points="15,31 17.5,36.5 23.5,36.5 18.8,40 20.5,45.5 15,42.2 9.5,45.5 11.2,40 6.5,36.5 12.5,36.5"
              fill="#fde047"
              stroke="#d97706"
              strokeWidth="0.9"
            />

            {/* Crisp Cat Whiskers */}
            <line x1="17" y1="66" x2="29" y2="68" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="16" y1="72" x2="29" y2="72" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="103" y1="66" x2="91" y2="68" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="104" y1="72" x2="91" y2="72" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );

      case 'boba':
        return (
          <g>
            {/* Round Botanical Panda Ears */}
            <circle cx="29" cy="34" r="13" fill={palette.capTop} stroke={palette.inkColor} strokeWidth="1.4" />
            <circle cx="29" cy="34" r="6.5" fill={palette.earInner} opacity="0.65" />
            <circle cx="91" cy="34" r="13" fill={palette.capTop} stroke={palette.inkColor} strokeWidth="1.4" />
            <circle cx="91" cy="34" r="6.5" fill={palette.earInner} opacity="0.65" />

            {/* Plump Panda Head & Torso */}
            <ellipse
              cx="60"
              cy="74"
              rx="37"
              ry="33"
              fill="#ffffff"
              stroke={palette.bodyEnd}
              strokeWidth="2.4"
            />
            {/* Shoulder Band */}
            <path
              d="M 27 83 Q 60 95 93 83 C 89 96, 77 106, 60 106 C 43 106, 31 96, 27 83 Z"
              fill={palette.capTop}
              opacity="0.1"
            />
            <ellipse cx="60" cy="46" rx="22" ry="6" fill="rgba(255,255,255,0.75)" />

            {/* Signature Angled Panda Eye Patches */}
            <ellipse
              cx="44"
              cy="62"
              rx="14"
              ry="15.5"
              transform="rotate(-14 44 62)"
              fill={palette.capTop}
            />
            <ellipse
              cx="76"
              cy="62"
              rx="14"
              ry="15.5"
              transform="rotate(14 76 62)"
              fill={palette.capTop}
            />

            {/* Detailed Pearl Boba Tea Cup & Paws */}
            <g className="qm-mascot-float">
              <rect
                x="49"
                y="81"
                width="22"
                height="24"
                rx="5"
                fill="#fde68a"
                stroke="#b45309"
                strokeWidth="1.8"
              />
              <path d="M 50 92 Q 55 89 60 92 Q 65 95 70 92 L 70 103 Q 60 105 50 103 Z" fill="#d97706" opacity="0.35" />
              <rect x="47" y="79" width="26" height="4" rx="2" fill="#ffffff" stroke="#b45309" strokeWidth="1.4" />
              <line x1="60" y1="71" x2="64" y2="81" stroke="#ec4899" strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="54" cy="99" r="2.2" fill="#451a03" />
              <circle cx="60" cy="100" r="2.2" fill="#451a03" />
              <circle cx="66" cy="99" r="2.2" fill="#451a03" />
            </g>
            <ellipse cx="45.5" cy="91" rx="7.5" ry="5.5" fill={palette.capTop} stroke={palette.inkColor} strokeWidth="1.1" />
            <ellipse cx="74.5" cy="91" rx="7.5" ry="5.5" fill={palette.capTop} stroke={palette.inkColor} strokeWidth="1.1" />
          </g>
        );

      case 'sparky':
        return (
          <g>
            {/* Articulated Dragon Membrane Wings */}
            <g className="qm-mascot-limb-l">
              <path
                d="M 27 68 L 4 42 L 13 68 L 6 85 L 29 82 Z"
                fill={`url(#${wingGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <line x1="27" y1="71" x2="8" y2="48" stroke={palette.earInner} strokeWidth="1.4" opacity="0.7" />
              <line x1="27" y1="75" x2="11" y2="81" stroke={palette.earInner} strokeWidth="1.4" opacity="0.7" />
            </g>
            <g className="qm-mascot-limb-r">
              <path
                d="M 93 68 L 116 42 L 107 68 L 114 85 L 91 82 Z"
                fill={`url(#${wingGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <line x1="93" y1="71" x2="112" y2="48" stroke={palette.earInner} strokeWidth="1.4" opacity="0.7" />
              <line x1="93" y1="75" x2="109" y2="81" stroke={palette.earInner} strokeWidth="1.4" opacity="0.7" />
            </g>

            {/* Curved Ridged Golden Dragon Horns */}
            <path
              d="M 38 42 C 28 22, 18 18, 20 32 C 21 40, 30 46, 38 46 Z"
              fill={`url(#${goldGradId})`}
              stroke="#92400e"
              strokeWidth="1.3"
            />
            <path
              d="M 82 42 C 92 22, 102 18, 100 32 C 99 40, 90 46, 82 46 Z"
              fill={`url(#${goldGradId})`}
              stroke="#92400e"
              strokeWidth="1.3"
            />

            {/* Dragon Torso */}
            <ellipse
              cx="60"
              cy="75"
              rx="34"
              ry="31"
              fill={`url(#${bodyGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
            <ellipse cx="60" cy="48" rx="21" ry="6" fill={`url(#${glossGradId})`} />

            {/* Plated Scales Belly */}
            <ellipse cx="60" cy="86" rx="22" ry="18.5" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.2" />
            <path d="M 44 82 Q 60 86 76 82" stroke="#f59e0b" strokeWidth="1.5" fill="none" opacity="0.65" />
            <path d="M 42 89 Q 60 93 78 89" stroke="#f59e0b" strokeWidth="1.5" fill="none" opacity="0.65" />
            <path d="M 46 96 Q 60 99 74 96" stroke="#f59e0b" strokeWidth="1.5" fill="none" opacity="0.65" />

            {/* Animated Ember Flame Puff */}
            <g className="qm-mascot-flame">
              <path
                d="M 80 73 C 90 66, 99 72, 92 81 C 87 84, 81 80, 80 73 Z"
                fill={`url(#${flameGradId})`}
              />
              <circle cx="88" cy="75" r="3" fill="#fef08a" />
            </g>
          </g>
        );

      case 'pixel':
        return (
          <g>
            {/* Feathery Animated Neon Axolotl Gills */}
            <g className="qm-mascot-limb-l">
              <path
                d="M 27 52 L 8 40 M 24 63 L 5 61 M 27 75 L 9 82"
                stroke="#f472b6"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <circle cx="8" cy="40" r="2.2" fill="#fbcfe8" />
              <circle cx="5" cy="61" r="2.2" fill="#fbcfe8" />
              <circle cx="9" cy="82" r="2.2" fill="#fbcfe8" />
            </g>
            <g className="qm-mascot-limb-r">
              <path
                d="M 93 52 L 112 40 M 96 63 L 115 61 M 93 75 L 111 82"
                stroke="#f472b6"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <circle cx="112" cy="40" r="2.2" fill="#fbcfe8" />
              <circle cx="115" cy="61" r="2.2" fill="#fbcfe8" />
              <circle cx="111" cy="82" r="2.2" fill="#fbcfe8" />
            </g>

            {/* Axolotl Smooth Body */}
            <ellipse
              cx="60"
              cy="75"
              rx="34"
              ry="30"
              fill={`url(#${bodyGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
            <ellipse cx="60" cy="49" rx="22" ry="6" fill={`url(#${glossGradId})`} />
            <ellipse cx="60" cy="86" rx="23" ry="17" fill={`url(#${bellyGradId})`} />

            {/* Peace-Sign Wave Paw */}
            <g className="qm-mascot-limb-l">
              <circle cx="21" cy="82" r="6.5" fill={palette.bodyStart} stroke="#ffffff" strokeWidth="1.5" />
              <line x1="18.5" y1="76" x2="15.5" y2="68" stroke={palette.bodyStart} strokeWidth="3.4" strokeLinecap="round" />
              <line x1="23.5" y1="76" x2="26.5" y2="68" stroke={palette.bodyStart} strokeWidth="3.4" strokeLinecap="round" />
            </g>

            {/* Floating Holographic Pixel Cubes */}
            <g className="qm-mascot-float">
              <rect x="96" y="23" width="6.5" height="6.5" rx="1.2" fill="#38bdf8" stroke="#ffffff" strokeWidth="0.8" />
              <rect x="104" y="32" width="4.5" height="4.5" rx="1" fill="#f472b6" />
            </g>
          </g>
        );

      case 'zeno':
        return (
          <g>
            {/* Fluffy Curled Shiba Tail */}
            <path
              className="qm-mascot-tail"
              d="M 88 86 C 106 78, 109 58, 94 56 C 86 55, 86 68, 94 70"
              stroke={`url(#${bodyGradId})`}
              strokeWidth="8.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Perky Shiba Ears */}
            <g className="qm-mascot-limb-l">
              <polygon
                points="28,50 19,19 48,38"
                fill={`url(#${bodyGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <polygon points="31,46 24,25 44,39" fill="#fef3c7" />
            </g>
            <g className="qm-mascot-limb-r">
              <polygon
                points="92,50 101,19 72,38"
                fill={`url(#${bodyGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <polygon points="89,46 96,25 76,39" fill="#fef3c7" />
            </g>

            {/* Shiba Body & Urajiro Cream Facial Mask */}
            <ellipse
              cx="60"
              cy="74"
              rx="35"
              ry="31"
              fill={`url(#${bodyGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
            <ellipse cx="60" cy="47" rx="21" ry="6" fill={`url(#${glossGradId})`} />
            <path
              d="M 27 74 Q 44 62 60 74 Q 76 62 93 74 C 89 96, 77 104, 60 104 C 43 104, 31 96, 27 74 Z"
              fill="#fffbeb"
            />
            {/* Signature Shiba Cream Brow Pips */}
            <ellipse cx="47" cy="48" rx="3.5" ry="2.4" fill="#fffbeb" />
            <ellipse cx="73" cy="48" rx="3.5" ry="2.4" fill="#fffbeb" />

            {/* Flowing Crimson Scholar Scarf */}
            <path
              d="M 32 90 Q 60 100 88 90 L 103 98 L 91 106 L 80 95 Z"
              fill="#e11d48"
              stroke="#881337"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {/* Guardian Brow Salute Paw */}
            <ellipse
              className="qm-mascot-limb-l"
              cx="25"
              cy="55"
              rx="9.5"
              ry="5.5"
              transform="rotate(-30 25 55)"
              fill="#fffbeb"
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
          </g>
        );

      case 'nova':
        return (
          <g>
            {/* Flowing Astral Nebula Mane */}
            <g className="qm-mascot-tail">
              <path
                d="M 28 46 C 10 54, 8 76, 24 89"
                stroke="#f472b6"
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 26 54 C 12 64, 12 82, 26 92"
                stroke="#38bdf8"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
              />
            </g>

            {/* Graceful Unicorn Ears */}
            <polygon
              points="34,46 23,21 46,36"
              fill="#ffffff"
              stroke={palette.bodyMid}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <polygon
              points="86,46 97,21 74,36"
              fill="#ffffff"
              stroke={palette.bodyMid}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />

            {/* Spiraled Golden Alicorn Horn with Star Tip */}
            <g className="qm-mascot-float">
              <polygon
                points="60,10 52,42 68,42"
                fill={`url(#${goldGradId})`}
                stroke="#92400e"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <line x1="55" y1="32" x2="65" y2="28" stroke="#fef3c7" strokeWidth="1.5" />
              <line x1="57" y1="22" x2="63" y2="19" stroke="#fef3c7" strokeWidth="1.5" />
            </g>

            {/* Unicorn Body */}
            <ellipse
              cx="60"
              cy="75"
              rx="34"
              ry="30"
              fill="#ffffff"
              stroke={palette.bodyMid}
              strokeWidth="2.2"
            />
            <ellipse cx="60" cy="85" rx="22" ry="17" fill={palette.earInner} opacity="0.7" />

            {/* Prancing Golden Hooves */}
            <ellipse
              cx="32"
              cy="88"
              rx="8"
              ry="5.5"
              transform="rotate(-20 32 88)"
              fill={`url(#${goldGradId})`}
              stroke="#92400e"
              strokeWidth="1.4"
            />
            <ellipse
              cx="88"
              cy="82"
              rx="8"
              ry="5.5"
              transform="rotate(20 88 82)"
              fill={`url(#${goldGradId})`}
              stroke="#92400e"
              strokeWidth="1.4"
            />
          </g>
        );

      case 'atlas':
        return (
          <g>
            {/* Streamlined Emperor Penguin Body */}
            <ellipse
              cx="60"
              cy="74"
              rx="35"
              ry="33"
              fill="#0f172a"
              stroke={palette.bodyStart}
              strokeWidth="1.8"
            />
            <ellipse cx="60" cy="46" rx="20" ry="5.5" fill="rgba(255,255,255,0.16)" />
            <ellipse cx="60" cy="80" rx="24" ry="24" fill="#ffffff" />

            {/* Golden Emperor Neck Collar */}
            <path d="M 41 73 Q 60 83 79 73 Q 60 78 41 73 Z" fill="#fbbf24" opacity="0.9" />

            {/* Left Flipper on Hip */}
            <path
              className="qm-mascot-limb-l"
              d="M 25 66 C 14 74, 18 90, 32 88"
              fill="#0f172a"
              stroke={palette.bodyStart}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Right Flipper Holding Golden Navigator Compass */}
            <g className="qm-mascot-limb-r">
              <path
                d="M 95 66 C 106 74, 102 90, 88 88"
                fill="#0f172a"
                stroke={palette.bodyStart}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle cx="92" cy="86" r="9.5" fill={`url(#${goldGradId})`} stroke="#78350f" strokeWidth="1.8" />
              <circle cx="92" cy="86" r="6.2" fill="#fffbeb" />
              <polygon points="92,80 94,86 92,92 90,86" fill="#ef4444" />
            </g>
          </g>
        );

      case 'solaris':
        return (
          <g>
            {/* Radiant Sunburst Tail Crest */}
            <g className="qm-mascot-float">
              <polygon
                points="60,6 47,36 60,28 73,36"
                fill={`url(#${goldGradId})`}
                stroke="#92400e"
                strokeWidth="1.2"
              />
              <polygon points="34,14 38,42 48,34" fill="#f97316" />
              <polygon points="86,14 82,42 72,34" fill="#f97316" />
            </g>

            {/* Rising Sunbird Wings */}
            <g className="qm-mascot-limb-l">
              <path
                d="M 24 78 C 5 61, 6 35, 22 43 C 16 54, 20 64, 28 70 Z"
                fill={`url(#${goldGradId})`}
                stroke="#c2410c"
                strokeWidth="1.5"
              />
            </g>
            <g className="qm-mascot-limb-r">
              <path
                d="M 96 78 C 115 61, 114 35, 98 43 C 104 54, 100 64, 92 70 Z"
                fill={`url(#${goldGradId})`}
                stroke="#c2410c"
                strokeWidth="1.5"
              />
            </g>

            {/* Phoenix Body */}
            <ellipse
              cx="60"
              cy="76"
              rx="34"
              ry="30"
              fill={`url(#${bodyGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
            <ellipse cx="60" cy="49" rx="22" ry="6" fill={`url(#${glossGradId})`} />
            <ellipse cx="60" cy="86" rx="22" ry="18" fill="#fef3c7" />
            {/* Radiant Diamond Emblem */}
            <polygon points="60,79 65,86 60,94 55,86" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.2" />
          </g>
        );

      case 'quizzie':
      default:
        return (
          <g>
            {/* Raised Left Wing Holding Illuminated Golden Quill */}
            <g className="qm-mascot-limb-l">
              <path
                d="M 25 68 C 10 54, 12 36, 28 48 C 24 58, 24 64, 27 72 Z"
                fill={`url(#${wingGradId})`}
                stroke={palette.inkColor}
                strokeWidth="1.4"
              />
              <path
                d="M 16 48 C 8 30, 18 16, 28 20 C 28 32, 22 42, 16 48 Z"
                fill={`url(#${goldGradId})`}
                stroke="#fef3c7"
                strokeWidth="1.1"
              />
              <line x1="14" y1="52" x2="24" y2="24" stroke="#78350f" strokeWidth="1.5" strokeLinecap="round" />
            </g>

            {/* Right Wing */}
            <path
              className="qm-mascot-limb-r"
              d="M 95 66 C 107 74, 106 92, 92 95 C 95 85, 95 75, 93 66 Z"
              fill={`url(#${wingGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.4"
            />

            {/* Owl Ear Tufts */}
            <path
              d="M 30 48 L 19 28 L 43 41 Z"
              fill={`url(#${wingGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M 90 48 L 101 28 L 77 41 Z"
              fill={`url(#${wingGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />

            {/* Owl Body */}
            <ellipse
              cx="60"
              cy="74"
              rx="35"
              ry="32"
              fill={`url(#${bodyGradId})`}
              stroke={palette.inkColor}
              strokeWidth="1.6"
            />
            <ellipse cx="60" cy="46" rx="22" ry="6.5" fill={`url(#${glossGradId})`} />

            {/* Cream Chest Plumage + Feather Chevrons */}
            <ellipse cx="60" cy="83" rx="24" ry="21" fill={`url(#${bellyGradId})`} />
            <path
              d="M 52 84 Q 56 87 60 84 Q 64 87 68 84"
              stroke={palette.bodyMid}
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
              opacity="0.55"
            />
            <path
              d="M 48 92 Q 54 95 60 92 Q 66 95 72 92"
              stroke={palette.bodyMid}
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
              opacity="0.55"
            />
          </g>
        );
    }
  };

  const renderAccessoryLayer = () => {
    const anchorTransform = getSvgAnchorTransform(activeCharacter, activeAccessory);
    const wrapAnchor = (node: React.ReactNode) =>
      anchorTransform ? <g transform={anchorTransform}>{node}</g> : node;

    switch (activeAccessory) {
      case 'scholar_glasses':
        return wrapAnchor(
          <g>
            <circle cx="44" cy="62" r="14.5" stroke={`url(#${goldGradId})`} strokeWidth="2.8" fill="rgba(255,255,255,0.1)" />
            <circle cx="76" cy="62" r="14.5" stroke={`url(#${goldGradId})`} strokeWidth="2.8" fill="rgba(255,255,255,0.1)" />
            <path d="M 58.5 62 Q 60 59 61.5 62" stroke={`url(#${goldGradId})`} strokeWidth="2.8" fill="none" />
            <line x1="25" y1="58" x2="29.5" y2="60" stroke={`url(#${goldGradId})`} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="95" y1="58" x2="90.5" y2="60" stroke={`url(#${goldGradId})`} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );

      case 'bow_tie':
        return wrapAnchor(
          <g>
            <polygon points="60,86 45,79 45,93" fill="#e11d48" stroke="#ffffff" strokeWidth="1" />
            <polygon points="60,86 75,79 75,93" fill="#e11d48" stroke="#ffffff" strokeWidth="1" />
            <circle cx="60" cy="86" r="4" fill={`url(#${goldGradId})`} />
          </g>
        );

      case 'party_hat':
        return wrapAnchor(
          <g>
            <polygon points="60,8 44,41 76,41" fill="#ec4899" stroke="#ffffff" strokeWidth="1.5" />
            <line x1="49" y1="31" x2="71" y2="31" stroke="#fde047" strokeWidth="3" />
            <line x1="54" y1="21" x2="66" y2="21" stroke="#38bdf8" strokeWidth="3" />
            <circle cx="60" cy="8" r="5" fill="#fde047" />
          </g>
        );

      case 'headphones':
        return wrapAnchor(
          <g>
            <path
              d="M 22 62 A 38 38 0 0 1 98 62"
              stroke="#1e293b"
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
            />
            <rect x="14" y="50" width="11" height="24" rx="5.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="2" />
            <rect x="95" y="50" width="11" height="24" rx="5.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="2" />
          </g>
        );

      case 'explorer_goggles':
        return wrapAnchor(
          <g>
            <rect x="27" y="34" width="66" height="7" rx="3.5" fill="#78350f" />
            <rect x="30" y="31" width="25" height="17" rx="7" fill="rgba(56,189,248,0.68)" stroke="#d97706" strokeWidth="2.5" />
            <rect x="65" y="31" width="25" height="17" rx="7" fill="rgba(56,189,248,0.68)" stroke="#d97706" strokeWidth="2.5" />
            <line x1="55" y1="39" x2="65" y2="39" stroke="#d97706" strokeWidth="2.5" />
            <line x1="35" y1="36" x2="46" y2="36" stroke="#ffffff" strokeWidth="1.8" opacity="0.85" strokeLinecap="round" />
            <line x1="70" y1="36" x2="81" y2="36" stroke="#ffffff" strokeWidth="1.8" opacity="0.85" strokeLinecap="round" />
          </g>
        );

      case 'flower_crown':
        return wrapAnchor(
          <g>
            <path d="M 30 42 Q 60 31 90 42" stroke="#10b981" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <ellipse cx="48" cy="37" rx="4" ry="2.2" transform="rotate(-20 48 37)" fill="#34d399" />
            <ellipse cx="72" cy="37" rx="4" ry="2.2" transform="rotate(20 72 37)" fill="#34d399" />
            <circle cx="38" cy="39" r="5" fill="#f472b6" />
            <circle cx="38" cy="39" r="2" fill="#fde047" />
            <circle cx="60" cy="34" r="5.6" fill="#fb7185" />
            <circle cx="60" cy="34" r="2.2" fill="#fde047" />
            <circle cx="82" cy="39" r="5" fill="#c084fc" />
            <circle cx="82" cy="39" r="2" fill="#fde047" />
          </g>
        );

      case 'detective_monocle':
        return wrapAnchor(
          <g>
            <circle
              cx="76"
              cy="62"
              r="14.5"
              stroke={`url(#${goldGradId})`}
              strokeWidth="3.2"
              fill="rgba(56, 189, 248, 0.16)"
            />
            <path
              d="M 89 68 Q 96 84 84 98"
              stroke={`url(#${goldGradId})`}
              strokeWidth="2"
              strokeDasharray="2.5 2.5"
              fill="none"
            />
          </g>
        );

      case 'viking_helm':
        return wrapAnchor(
          <g>
            <path
              d="M 38 40 C 18 32, 14 14, 27 12 C 29 22, 33 30, 42 34 Z"
              fill="#fef3c7"
              stroke="#92400e"
              strokeWidth="1.5"
            />
            <path
              d="M 82 40 C 102 32, 106 14, 93 12 C 91 22, 87 30, 78 34 Z"
              fill="#fef3c7"
              stroke="#92400e"
              strokeWidth="1.5"
            />
            <path
              d="M 35 41 Q 60 20 85 41 Z"
              fill="#64748b"
              stroke="#1e293b"
              strokeWidth="2"
            />
            <rect x="57" y="28" width="6" height="15" rx="2" fill="#94a3b8" stroke="#1e293b" strokeWidth="1" />
          </g>
        );

      case 'pirate_tricorn':
        return wrapAnchor(
          <g>
            <path
              d="M 20 42 Q 60 10 100 42 L 85 46 L 35 46 Z"
              fill="#0f172a"
              stroke={`url(#${goldGradId})`}
              strokeWidth="2.5"
            />
            <circle cx="60" cy="33" r="4.5" fill="#fbbf24" />
          </g>
        );

      case 'wizard_hat':
        return wrapAnchor(
          <g>
            <ellipse cx="60" cy="40" rx="35" ry="7" fill="#312e81" stroke="#fbbf24" strokeWidth="2" />
            <polygon points="65,4 39,40 81,40" fill="#4338ca" stroke="#fbbf24" strokeWidth="1.5" />
            <polygon
              points="60,22 62,27 67,27 63,30 64.5,35 60,32 55.5,35 57,30 53,27 58,27"
              fill="#fde047"
            />
          </g>
        );

      case 'laurel_wreath':
        return wrapAnchor(
          <g>
            <path d="M 27 45 Q 23 25 43 19" stroke={`url(#${goldGradId})`} strokeWidth="2.8" fill="none" strokeLinecap="round" />
            <path d="M 93 45 Q 97 25 77 19" stroke={`url(#${goldGradId})`} strokeWidth="2.8" fill="none" strokeLinecap="round" />
            <ellipse cx="28" cy="34" rx="4.2" ry="2.2" transform="rotate(-35 28 34)" fill="#fde047" stroke="#b45309" strokeWidth="0.7" />
            <ellipse cx="36" cy="24" rx="4.2" ry="2.2" transform="rotate(-15 36 24)" fill="#fde047" stroke="#b45309" strokeWidth="0.7" />
            <ellipse cx="92" cy="34" rx="4.2" ry="2.2" transform="rotate(35 92 34)" fill="#fde047" stroke="#b45309" strokeWidth="0.7" />
            <ellipse cx="84" cy="24" rx="4.2" ry="2.2" transform="rotate(15 84 24)" fill="#fde047" stroke="#b45309" strokeWidth="0.7" />
          </g>
        );

      case 'angel_halo':
        return wrapAnchor(
          <g className="qm-mascot-float">
            <ellipse
              cx="60"
              cy="17"
              rx="25"
              ry="6.5"
              stroke="#fde047"
              strokeWidth="4.5"
              fill="none"
            />
            <ellipse
              cx="60"
              cy="17"
              rx="25"
              ry="6.5"
              stroke="#ffffff"
              strokeWidth="1.5"
              fill="none"
              opacity="0.8"
            />
          </g>
        );

      case 'cyber_visor':
        return wrapAnchor(
          <g>
            <rect
              x="25"
              y="52"
              width="70"
              height="19"
              rx="9.5"
              fill="#06b6d4"
              fillOpacity="0.82"
              stroke="#f472b6"
              strokeWidth="2.5"
            />
            <line x1="34" y1="58" x2="86" y2="58" stroke="#ffffff" strokeWidth="2" opacity="0.85" />
          </g>
        );

      case 'royal_crown':
        return wrapAnchor(
          <g>
            <polygon
              points="34,41 29,17 48,29 60,11 72,29 91,17 86,41"
              fill={`url(#${goldGradId})`}
              stroke="#b45309"
              strokeWidth="2"
            />
            <circle cx="60" cy="28" r="3.5" fill="#e11d48" />
            <circle cx="44" cy="33" r="2.5" fill="#3b82f6" />
            <circle cx="76" cy="33" r="2.5" fill="#3b82f6" />
          </g>
        );

      case 'none':
      default:
        if (mood === 'trophy') return null;
        return (
          <g transform={mood === 'celebrate' ? 'translate(0, -3) rotate(-3 60 25)' : ''}>
            <path d="M 42 35 L 42 43 Q 60 49 78 43 L 78 35 Z" fill={palette.capBase} />
            <polygon
              points="60,19 26,32 60,43 94,32"
              fill={palette.capTop}
              stroke={palette.bodyStart}
              strokeWidth="1.5"
            />
            <circle cx="60" cy="31" r="3" fill={`url(#${goldGradId})`} />
            <path
              d="M 60 31 Q 78 34 84 47"
              stroke={`url(#${goldGradId})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="84" cy="48" r="3.5" fill={`url(#${goldGradId})`} />
          </g>
        );
    }
  };

  const showHappyArcEyes =
    effectiveMood === 'happy' || effectiveMood === 'celebrate' || effectiveMood === 'trophy';
  const showSleepyEyes = effectiveMood === 'sleepy';
  const shadowJumping =
    canAnimateMascot && (isHighFiving || effectiveMood === 'celebrate' || effectiveMood === 'trophy');
  const pupilShiftTransform =
    eyeOffset.x !== 0 || eyeOffset.y !== 0
      ? `translate(${eyeOffset.x}, ${eyeOffset.y})`
      : undefined;

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      onMouseEnter={() => {
        if (isAsleep) setIsAsleep(false);
      }}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={(e) => {
        if (interactive && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
      title={
        interactive
          ? `Click to high-five ${MASCOT_CATALOG.find((m) => m.id === activeCharacter)?.title || 'Quizzie'}!`
          : undefined
      }
      className={`relative inline-flex items-center justify-center select-none transition-transform duration-200 ease-out ${
        SIZE_MAP[size]
      } ${interactive ? 'cursor-pointer hover:scale-[1.06] active:scale-[0.95]' : ''} ${className}`}
    >
      {/* Ambient Aura Glow */}
      <div
        className={`absolute inset-0 rounded-full bg-gradient-to-tr ${palette.glowClass} blur-md -z-10 transition-opacity duration-300 ${
          mood === 'celebrate' || mood === 'streak' || mood === 'trophy'
            ? 'opacity-100 scale-110'
            : 'opacity-70'
        }`}
      />

      {/* Interactive Crisp Vector High-Five Heart & Sparkle Burst (Zero Emoji) */}
      {burstCounter > 0 && (
        <div
          key={`burst-${burstCounter}`}
          className="pointer-events-none absolute -top-2.5 inset-x-0 flex items-center justify-center gap-1 animate-mascot-heart z-20"
          aria-hidden="true"
        >
          <svg className="w-3.5 h-3.5 text-rose-500 drop-shadow-xs" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </svg>
          <svg className="w-3 h-3 text-amber-400 drop-shadow-xs" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z" />
          </svg>
        </div>
      )}

      <svg
        viewBox="-6 -6 132 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-md overflow-visible"
      >
        <defs>
          <linearGradient id={bodyGradId} x1="20" y1="20" x2="100" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.bodyStart} />
            <stop offset="55%" stopColor={palette.bodyMid} />
            <stop offset="100%" stopColor={palette.bodyEnd} />
          </linearGradient>

          <linearGradient id={bellyGradId} x1="60" y1="55" x2="60" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.bellyTop} />
            <stop offset="100%" stopColor={palette.bellyBottom} />
          </linearGradient>

          <linearGradient id={wingGradId} x1="0" y1="50" x2="40" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.wingStart} />
            <stop offset="100%" stopColor={palette.wingEnd} />
          </linearGradient>

          <linearGradient id={goldGradId} x1="30" y1="10" x2="90" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>

          <linearGradient id={glossGradId} x1="60" y1="36" x2="60" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="rgba(255,255,255,0.48)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>

          <linearGradient id={flameGradId} x1="88" y1="65" x2="88" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
        </defs>

        {/* Grounded Contact Shadow (stays anchored beneath feet and breathes inversely) */}
        <ellipse
          cx="60"
          cy="112"
          rx="27"
          ry="4.8"
          fill="rgba(15, 23, 42, 0.22)"
          className={shadowJumping ? 'qm-mascot-shadow-jump' : 'qm-mascot-shadow'}
        />

        {/* Grounded Articulated Rig */}
        <g className={getRigClass()}>
          {/* Tactile Mascot Feet */}
          <path
            d="M 42 104 C 38 109, 44 111, 47 107 C 49 111, 54 109, 51 104 Z"
            fill={`url(#${goldGradId})`}
            stroke={palette.inkColor}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M 69 104 C 66 109, 71 111, 73 107 C 76 111, 82 109, 78 104 Z"
            fill={`url(#${goldGradId})`}
            stroke={palette.inkColor}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />

          {/* Unique Sculpted Character Silhouette + Pose */}
          {renderUniqueCharacterPose()}

          {/* Expressive Eye Sockets */}
          <circle
            cx="44"
            cy="62"
            r={activeCharacter === 'boba' ? 10.6 : 13.5}
            fill="#ffffff"
            stroke={palette.inkColor}
            strokeOpacity="0.24"
            strokeWidth="1.6"
          />
          <circle
            cx="76"
            cy="62"
            r={activeCharacter === 'boba' ? 10.6 : 13.5}
            fill="#ffffff"
            stroke={palette.inkColor}
            strokeOpacity="0.24"
            strokeWidth="1.6"
          />

          {/* Mood-Driven Eyebrows */}
          {effectiveMood === 'thinking' ? (
            <>
              <path d="M 34 46 Q 43 42 51 45" stroke={palette.inkColor} strokeWidth="2.3" strokeLinecap="round" fill="none" />
              <path d="M 69 48 Q 77 46 86 42" stroke={palette.inkColor} strokeWidth="2.3" strokeLinecap="round" fill="none" />
            </>
          ) : effectiveMood === 'confused' ? (
            <>
              <path d="M 34 44 Q 43 39 52 47" stroke={palette.inkColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
              <path d="M 69 49 Q 78 47 86 43" stroke={palette.inkColor} strokeWidth="2.4" strokeLinecap="round" fill="none" />
            </>
          ) : effectiveMood === 'encourage' || effectiveMood === 'comforting' || effectiveMood === 'sleepy' ? (
            <>
              <path d="M 35 48 Q 43 44 51 43" stroke={palette.inkColor} strokeWidth="2.3" strokeLinecap="round" fill="none" />
              <path d="M 69 43 Q 77 44 85 48" stroke={palette.inkColor} strokeWidth="2.3" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <>
              <path d="M 35 46 Q 43 41.5 51 45.5" stroke={palette.inkColor} strokeWidth="2.1" strokeLinecap="round" fill="none" opacity="0.82" />
              <path d="M 69 45.5 Q 77 41.5 85 46" stroke={palette.inkColor} strokeWidth="2.1" strokeLinecap="round" fill="none" opacity="0.82" />
            </>
          )}

          {/* Per-Eye Centered Blinking & Cursor-Tracking Pupils (No transform-origin bug!) */}
          {showHappyArcEyes ? (
            <g>
              <path
                d="M 36 63 Q 44 53 52 63"
                stroke={palette.inkColor}
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 68 63 Q 76 53 84 63"
                stroke={palette.inkColor}
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : showSleepyEyes ? (
            <g>
              <path
                d="M 36 62 Q 44 68 52 62"
                stroke={palette.inkColor}
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 68 62 Q 76 68 84 62"
                stroke={palette.inkColor}
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          ) : effectiveMood === 'confused' ? (
            <g transform={pupilShiftTransform}>
              <g className="qm-mascot-eye-blink">
                <circle cx="43" cy="60.5" r="8" fill={palette.inkColor} />
                <circle cx="40.5" cy="57.5" r="2.9" fill="#ffffff" />
                <circle cx="45.5" cy="63.5" r="1.3" fill="#ffffff" opacity="0.9" />
              </g>
              <g className="qm-mascot-eye-blink">
                <circle cx="77.5" cy="63" r="6" fill={palette.inkColor} />
                <circle cx="75.5" cy="60.8" r="2.2" fill="#ffffff" />
              </g>
            </g>
          ) : (
            <g transform={pupilShiftTransform}>
              <g className="qm-mascot-eye-blink">
                <circle
                  cx={effectiveMood === 'thinking' ? 46 : 44}
                  cy={effectiveMood === 'thinking' ? 59.5 : 62}
                  r="7.6"
                  fill={palette.inkColor}
                />
                <circle
                  cx={effectiveMood === 'thinking' ? 43.2 : 41.4}
                  cy={effectiveMood === 'thinking' ? 56.2 : 58.6}
                  r="2.9"
                  fill="#ffffff"
                />
                <circle
                  cx={effectiveMood === 'thinking' ? 48.2 : 46.5}
                  cy={effectiveMood === 'thinking' ? 62 : 64.5}
                  r="1.3"
                  fill="#ffffff"
                  opacity="0.9"
                />
              </g>
              <g className="qm-mascot-eye-blink">
                <circle
                  cx={effectiveMood === 'thinking' ? 78 : 76}
                  cy={effectiveMood === 'thinking' ? 59.5 : 62}
                  r="7.6"
                  fill={palette.inkColor}
                />
                <circle
                  cx={effectiveMood === 'thinking' ? 75.2 : 73.4}
                  cy={effectiveMood === 'thinking' ? 56.2 : 58.6}
                  r="2.9"
                  fill="#ffffff"
                />
                <circle
                  cx={effectiveMood === 'thinking' ? 80.2 : 78.5}
                  cy={effectiveMood === 'thinking' ? 62 : 64.5}
                  r="1.3"
                  fill="#ffffff"
                  opacity="0.9"
                />
              </g>
            </g>
          )}

          {/* Rosy Blushing Cheeks */}
          <ellipse cx="30" cy="71.5" rx="4.6" ry="2.6" fill="#fb7185" opacity="0.72" />
          <ellipse cx="90" cy="71.5" rx="4.6" ry="2.6" fill="#fb7185" opacity="0.72" />

          {/* Species Nose / Beak + Expressive Mouth */}
          {isBeakedCharacter(activeCharacter) ? (
            <>
              <polygon
                points="54.5,67.5 65.5,67.5 60,76"
                fill={`url(#${goldGradId})`}
                stroke={palette.inkColor}
                strokeOpacity="0.32"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              {mood === 'confused' && (
                <path
                  d="M 55 79.5 Q 58 77.5 60 79.5 Q 63 81.5 66 78.5"
                  stroke={palette.inkColor}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  fill="none"
                  opacity="0.78"
                />
              )}
            </>
          ) : (
            <>
              <ellipse cx="60" cy="68.5" rx="4.1" ry="2.9" fill={palette.inkColor} />
              <ellipse cx="58.7" cy="67.5" rx="1.2" ry="0.7" fill="#ffffff" opacity="0.6" />
              {mood === 'confused' ? (
                <path
                  d="M 54 74.5 Q 57 71.5 60 74.5 Q 63 77.5 66 73.5"
                  stroke={palette.inkColor}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  fill="none"
                />
              ) : (
                <path
                  d="M 55 73.5 Q 60 78 65 73.5"
                  stroke={palette.inkColor}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  fill="none"
                />
              )}
            </>
          )}

          {/* Equipped Accessory Layer */}
          {renderAccessoryLayer()}

          {/* Mood Overlays (Animated cleanly without clipping) */}
          {mood === 'streak' && (
            <g className="qm-mascot-flame" transform="translate(86, 6)">
              <path
                d="M 12 2 C 12 2, 22 10, 20 20 C 19 26, 13 29, 10 28 C 5 27, 2 21, 5 14 C 7 10, 12 2, 12 2 Z"
                fill="#f97316"
                stroke="#ffffff"
                strokeWidth="1"
              />
              <path
                d="M 12 10 C 12 10, 17 15, 16 21 C 15 24, 12 26, 10 25 C 8 24, 7 20, 9 16 C 10 13, 12 10, 12 10 Z"
                fill="#fde047"
              />
            </g>
          )}

          {mood === 'trophy' && (
            <g className="qm-mascot-float" transform="translate(84, 4)">
              <path
                d="M 6 4 H 20 V 10 C 20 15 16 18 13 18 C 10 18 6 15 6 10 Z"
                fill={`url(#${goldGradId})`}
                stroke="#92400e"
                strokeWidth="1.2"
              />
              <rect x="11" y="18" width="4" height="4" fill="#d97706" />
              <rect x="8" y="22" width="10" height="2.5" rx="1" fill="#92400e" />
            </g>
          )}

          {mood === 'teacher' && (
            <g className="qm-mascot-float" transform="translate(84, 8)">
              <rect x="2" y="4" width="18" height="14" rx="2.5" fill="#ffffff" stroke={palette.inkColor} strokeWidth="1.4" />
              <line x1="11" y1="5" x2="11" y2="17" stroke={palette.bodyMid} strokeWidth="1.2" />
              <line x1="5" y1="9" x2="9" y2="9" stroke={palette.inkColor} strokeWidth="1.2" strokeLinecap="round" />
              <line x1="13" y1="9" x2="17" y2="9" stroke={palette.inkColor} strokeWidth="1.2" strokeLinecap="round" />
            </g>
          )}

          {mood === 'thinking' && (
            <g>
              <circle className="qm-mascot-thought-1" cx="96" cy="36" r="2.8" fill="#a5b4fc" />
              <circle className="qm-mascot-thought-2" cx="103" cy="26" r="4.2" fill="#818cf8" />
              <circle className="qm-mascot-thought-3" cx="110" cy="14" r="6" fill={palette.bodyMid} stroke="#ffffff" strokeWidth="1" />
            </g>
          )}

          {mood === 'confused' && (
            <g className="qm-mascot-float" transform="translate(92, 8)">
              <circle cx="11" cy="11" r="10.5" fill="#fef3c7" stroke="#d97706" strokeWidth="1.8" />
              <path
                d="M 8.5 8.5 C 8.5 6.8, 13.5 6.8, 13.5 9 C 13.5 10.6, 11 11, 11 12.8"
                stroke="#92400e"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="11" cy="15.8" r="1.2" fill="#92400e" />
            </g>
          )}

          {(effectiveMood === 'celebrate' || effectiveMood === 'happy') && (
            <g>
              <path
                className="qm-mascot-sparkle-a"
                d="M 14 27 L 16 21 L 18 27 L 24 29 L 18 31 L 16 37 L 14 31 L 8 29 Z"
                fill="#fbbf24"
              />
              <path
                className="qm-mascot-sparkle-b"
                d="M 104 21 L 105.5 16 L 107 21 L 112 22.5 L 107 24 L 105.5 29 L 104 24 L 99 22.5 Z"
                fill="#ec4899"
              />
            </g>
          )}

          {effectiveMood === 'sleepy' && (
            <g aria-hidden="true">
              <path
                className="qm-mascot-z-1"
                d="M 90 22 H 98 L 90 31 H 98"
                stroke="#818cf8"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <path
                className="qm-mascot-z-2"
                d="M 102 10 H 112 L 102 21 H 112"
                stroke="#a5b4fc"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
};
