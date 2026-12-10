import React from 'react';

export type QuizMeIconName =
  | 'bolt'
  | 'compass'
  | 'target'
  | 'shield'
  | 'crown'
  | 'flame'
  | 'trophy'
  | 'globe'
  | 'graduation'
  | 'brain'
  | 'rocket'
  | 'dice'
  | 'roulette'
  | 'sword'
  | 'infinity'
  | 'timer'
  | 'book'
  | 'document'
  | 'checklist'
  | 'bulb'
  | 'code'
  | 'dna'
  | 'atom'
  | 'puzzle'
  | 'gamepad'
  | 'mic'
  | 'video'
  | 'gem'
  | 'seedling'
  | 'prism'
  | 'heart'
  | 'heartBroken'
  | 'speaker'
  | 'chart'
  | 'cards'
  | 'sliders'
  | 'check'
  | 'alert'
  | 'close'
  | 'highFive'
  | 'owl'
  | 'institution'
  | 'gift'
  | 'lock'
  | 'key'
  | 'music'
  | 'sun'
  | 'sparkles'
  | 'wrench'
  | 'folder'
  | 'search';

const KEY_ALIASES: Record<string, QuizMeIconName> = {
  // Clean keys
  bolt: 'bolt',
  lightning: 'bolt',
  zap: 'bolt',
  compass: 'compass',
  map: 'compass',
  target: 'target',
  shield: 'shield',
  crown: 'crown',
  flame: 'flame',
  streak: 'flame',
  trophy: 'trophy',
  globe: 'globe',
  world: 'globe',
  graduation: 'graduation',
  exam: 'graduation',
  brain: 'brain',
  rocket: 'rocket',
  dice: 'dice',
  roulette: 'roulette',
  sword: 'sword',
  infinity: 'infinity',
  timer: 'timer',
  book: 'book',
  document: 'document',
  checklist: 'checklist',
  bulb: 'bulb',
  code: 'code',
  dna: 'dna',
  atom: 'atom',
  puzzle: 'puzzle',
  gamepad: 'gamepad',
  mic: 'mic',
  video: 'video',
  gem: 'gem',
  seedling: 'seedling',
  prism: 'prism',
  heart: 'heart',
  heartBroken: 'heartBroken',
  speaker: 'speaker',
  chart: 'chart',
  cards: 'cards',
  sliders: 'sliders',
  check: 'check',
  alert: 'alert',
  close: 'close',
  highFive: 'highFive',
  owl: 'owl',
  institution: 'institution',
  gift: 'gift',
  lock: 'lock',
  key: 'key',
  music: 'music',
  sun: 'sun',
  sparkles: 'sparkles',
  wrench: 'wrench',
  folder: 'folder',
  search: 'search',

  // Legacy emoji keys normalized transparently to custom SVGs
  '⚡': 'bolt',
  '🧭': 'compass',
  '🗺️': 'compass',
  '🗺': 'compass',
  '🎯': 'target',
  '🛡️': 'shield',
  '🛡': 'shield',
  '👑': 'crown',
  '🔥': 'flame',
  '🏆': 'trophy',
  '🌍': 'globe',
  '🌐': 'globe',
  '🎓': 'graduation',
  '🧠': 'brain',
  '🚀': 'rocket',
  '🎲': 'dice',
  '🎡': 'roulette',
  '⚔️': 'sword',
  '⚔': 'sword',
  '♾️': 'infinity',
  '♾': 'infinity',
  '⏱️': 'timer',
  '⏱': 'timer',
  '⏰': 'timer',
  '⏳': 'timer',
  '📚': 'book',
  '📘': 'book',
  '📖': 'book',
  '📜': 'document',
  '📝': 'document',
  '📄': 'document',
  '📋': 'checklist',
  '💡': 'bulb',
  '💻': 'code',
  '🧬': 'dna',
  '🧪': 'atom',
  '⚗️': 'atom',
  '⚗': 'atom',
  '⚛️': 'atom',
  '⚛': 'atom',
  '🔬': 'atom',
  '🧩': 'puzzle',
  '🎮': 'gamepad',
  '🕹️': 'gamepad',
  '🕹': 'gamepad',
  '🎙️': 'mic',
  '🎙': 'mic',
  '🎬': 'video',
  '💎': 'gem',
  '🪙': 'gem',
  '🌱': 'seedling',
  '🌿': 'seedling',
  '🔮': 'prism',
  '🌌': 'sparkles',
  '✨': 'sparkles',
  '🌟': 'sparkles',
  '❤️': 'heart',
  '❤': 'heart',
  '💔': 'heartBroken',
  '🔊': 'speaker',
  '📊': 'chart',
  '📈': 'chart',
  '🃏': 'cards',
  '🎛️': 'sliders',
  '🎛': 'sliders',
  '✅': 'check',
  '⚠️': 'alert',
  '⚠': 'alert',
  '❌': 'close',
  '✋': 'highFive',
  '🦉': 'owl',
  '🏛️': 'institution',
  '🏛': 'institution',
  '🕌': 'institution',
  '🎁': 'gift',
  '🔒': 'lock',
  '🗝️': 'key',
  '🗝': 'key',
  '🎵': 'music',
  '☀️': 'sun',
  '☀': 'sun',
  '🛠️': 'wrench',
  '🛠': 'wrench',
  '📂': 'folder',
  '🗂️': 'folder',
  '🗂': 'folder',
  '🔍': 'search',
  '📐': 'sliders',
  '🩺': 'atom',
  '🧒': 'sparkles',
  '🎒': 'book',
  '🐙': 'dna',
  '🐬': 'globe',
  '🦖': 'flame',
  '😎': 'sparkles',
  '🤖': 'brain',
  '🐝': 'bolt',
  '💥': 'bolt',
  '🎉': 'trophy',
  '🎊': 'trophy',
  '🔴': 'target',
  '🖼️': 'cards',
  '🖼': 'cards',
  '🔤': 'document',
  '✂️': 'wrench',
  '✂': 'wrench',
  '❄️': 'prism',
  '❄': 'prism',
  '🧘': 'sun',
  '💀': 'alert',
  '🚪': 'folder',
  '🧰': 'wrench',
  '🪶': 'document',
  '🏺': 'institution',
  '🎧': 'speaker',
  '👓': 'search',
  '🎀': 'gift',
  '🥽': 'atom',
  '🎨': 'prism',
  '🐉': 'flame',
  '🦊': 'compass',
  '🧑‍🚀': 'rocket',
  '🧙': 'sparkles',
  '🧐': 'search',
  '🏴‍☠️': 'shield',
  '🏴☠': 'shield',
  '😇': 'sun',
  '🖤': 'heartBroken',
  '💣': 'alert',
  '🧨': 'bolt',
  '♥': 'heart',
  '👥': 'highFive',
  '⭐': 'sparkles',
  '🔗': 'compass',
  '📰': 'document',
  '🪜': 'chart',
  '🔢': 'sliders',
  '🧮': 'sliders',
  '✍️': 'document',
  '✍': 'document',
  '🗽': 'globe',
  '🎭': 'sparkles',
  '🌾': 'seedling',
  '🖥️': 'code',
  '🖥': 'code',
  '📓': 'book',
  '🔭': 'search',
  '🏝️': 'compass',
  '🏝': 'compass',
  '🦁': 'crown',
  '🐼': 'owl',
  '🦋': 'sparkles',
  '🐯': 'flame',
  '🐺': 'shield',
  '🦄': 'sparkles',
  '🦅': 'rocket',
  '📑': 'document',
  '🌸': 'sparkles',
};

export function resolveQuizMeIconName(input?: string | null): QuizMeIconName {
  if (!input) return 'bolt';
  const trimmed = input.trim();
  if (KEY_ALIASES[trimmed]) return KEY_ALIASES[trimmed];
  const lower = trimmed.toLowerCase();
  if (KEY_ALIASES[lower]) return KEY_ALIASES[lower];
  return 'sparkles';
}

export type QuizMeIconAnimation =
  | 'auto'
  | 'none'
  | 'alive'
  | 'twinkle'
  | 'flame'
  | 'rocket'
  | 'float'
  | 'spin';

interface QuizMeIconProps {
  name?: string | null;
  className?: string;
  animate?: QuizMeIconAnimation;
}

const AUTO_ANIMATE_MAP: Partial<Record<QuizMeIconName, Exclude<QuizMeIconAnimation, 'auto' | 'none'>>> = {
  sparkles: 'twinkle',
  flame: 'flame',
  rocket: 'rocket',
  bolt: 'alive',
  gem: 'float',
  trophy: 'float',
  crown: 'float',
  roulette: 'spin',
  atom: 'spin',
  bulb: 'alive',
  target: 'alive',
  brain: 'alive',
  confetti: 'alive',
} as Partial<Record<QuizMeIconName, Exclude<QuizMeIconAnimation, 'auto' | 'none'>>>;

const ICON_ANIM_CLASS: Record<Exclude<QuizMeIconAnimation, 'auto' | 'none'>, string> = {
  alive: 'qm-icon-alive',
  twinkle: 'qm-icon-twinkle',
  flame: 'qm-icon-flame',
  rocket: 'qm-icon-rocket',
  float: 'qm-float-gentle',
  spin: 'qm-icon-spin-slow',
};

/**
 * Bespoke geometric SVG icon library crafted specifically for the QuizMe UI,
 * matching the AppLogo lightning emblem visual language (no system emojis).
 */
export const QuizMeIcon: React.FC<QuizMeIconProps> = ({
  name,
  className = 'w-4 h-4',
  animate = 'auto',
}) => {
  const icon = resolveQuizMeIconName(name);
  const resolvedAnim = animate === 'auto' ? AUTO_ANIMATE_MAP[icon] || 'none' : animate;
  const animClass = resolvedAnim !== 'none' ? ICON_ANIM_CLASS[resolvedAnim] : '';
  const mergedClassName = animClass ? `${className} ${animClass}`.trim() : className;

  const renderSvg = (svgClass: string) => {
    switch (icon) {
      case 'bolt':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M13.8 2.5L5.5 13.2H11.8L10.2 21.5L18.5 10.8H12.2L13.8 2.5Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="5.5" r="1.4" fill="currentColor" />
        </svg>
      );

    case 'compass':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M15.6 8.4L13.5 13.5L8.4 15.6L10.5 10.5L15.6 8.4Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="1.1" fill="currentColor" />
        </svg>
      );

    case 'target':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </svg>
      );

    case 'shield':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2.8L4.5 5.9V11.6C4.5 16.4 7.7 20.5 12 21.8C16.3 20.5 19.5 16.4 19.5 11.6V5.9L12 2.8Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M9.2 12.1L11.1 14L15 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'crown':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3.5 8.5L7.5 12.2L12 5.5L16.5 12.2L20.5 8.5L19 18.5H5L3.5 8.5Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M6 20.5H18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'flame':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12.3 2.5C12.3 2.5 17.8 6.8 17.8 12.5C17.8 16.4 15.2 19.8 12 20.8C8.8 19.8 6.2 16.4 6.2 12.5C6.2 9.4 7.9 6.9 9.5 5.6C9.5 7.4 10.6 8.4 10.6 8.4C10.6 8.4 11.2 5.2 12.3 2.5Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M12 12.5C13.4 13.7 14 15 14 16.2C14 17.5 13.1 18.5 12 18.8C10.9 18.5 10 17.5 10 16.2C10 15 10.7 13.7 12 12.5Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'trophy':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M7 6H4.5C4.5 9 5.3 10.8 7 11.2M17 6H19.5C19.5 9 18.7 10.8 17 11.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M12 15V19M8.5 19.5H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'globe':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <ellipse cx="12" cy="12" rx="4" ry="9" stroke="currentColor" strokeWidth="1.5" />
          <path d="M3.5 9.5H20.5M3.5 14.5H20.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'graduation':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M2.8 9.5L12 5L21.2 9.5L12 14L2.8 9.5Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M6.5 11.5V16.2C6.5 17.8 9 19 12 19C15 19 17.5 17.8 17.5 16.2V11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M20 10.5V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'brain':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M9.5 4.5C7.3 4.5 5.5 6.2 5.5 8.4C4.4 9.1 3.8 10.3 3.8 11.7C3.8 13.4 4.9 14.8 6.4 15.3C6.6 17.4 8.4 19 10.6 19H12V4.5H9.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M14.5 4.5C16.7 4.5 18.5 6.2 18.5 8.4C19.6 9.1 20.2 10.3 20.2 11.7C20.2 13.4 19.1 14.8 17.6 15.3C17.4 17.4 15.6 19 13.4 19H12V4.5H14.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="9" cy="10.5" r="1" fill="currentColor" />
          <circle cx="15" cy="10.5" r="1" fill="currentColor" />
        </svg>
      );

    case 'rocket':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M14.5 3.8C17.5 3.8 19.8 5.2 20.2 8.2C18.4 12.2 15.3 15.2 11.4 17L7 12.6C8.8 8.7 11.8 5.6 14.5 3.8Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="14.5" cy="9.5" r="1.4" fill="currentColor" />
          <path d="M7.5 16.5L4.5 19.5M10 18L8 20.5M6 14L3.5 16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'dice':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3.5" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" />
          <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" />
          <circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" />
          <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" />
        </svg>
      );

    case 'roulette':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 3V21M3 12H21M5.6 5.6L18.4 18.4M18.4 5.6L5.6 18.4" stroke="currentColor" strokeWidth="1.35" strokeOpacity="0.6" />
          <circle cx="12" cy="12" r="2.6" fill="currentColor" />
        </svg>
      );

    case 'sword':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M14.5 4L20 4.5L19.5 10L10.5 19L5 13.5L14.5 4Z" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M4.5 19.5L8 16M6.5 12L12 17.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'infinity':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M18.2 8.5C16.2 8.5 14.5 10.1 12 12C9.5 13.9 7.8 15.5 5.8 15.5C3.9 15.5 2.5 14 2.5 12C2.5 10 3.9 8.5 5.8 8.5C7.8 8.5 9.5 10.1 12 12C14.5 13.9 16.2 15.5 18.2 15.5C20.1 15.5 21.5 14 21.5 12C21.5 10 20.1 8.5 18.2 8.5Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'timer':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="13" r="8" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9.5 3H14.5M12 3V5M12 13L15.2 10.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'book':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 5.5C4 4.7 4.7 4 5.5 4H12V19.5H5.5C4.7 19.5 4 18.8 4 18V5.5Z" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.8" />
          <path d="M20 5.5C20 4.7 19.3 4 18.5 4H12V19.5H18.5C19.3 19.5 20 18.8 20 18V5.5Z" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );

    case 'document':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6 3.5H14.5L18.5 7.5V20.5H6V3.5Z" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9.5 11.5H15M9.5 15.5H13.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'checklist':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="4" width="14" height="16.5" rx="2.5" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8.5 9.5L10 11L12.5 8.5M8.5 15L10 16.5L12.5 14M14.5 10H16M14.5 15.5H16" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'bulb':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M9 17.5H15M9.8 20.2H14.2M12 3.5C8.7 3.5 6.2 6 6.2 9.2C6.2 11.4 7.4 13.1 9 14.2C9.3 14.4 9.5 14.8 9.5 15.2V16H14.5V15.2C14.5 14.8 14.7 14.4 15 14.2C16.6 13.1 17.8 11.4 17.8 9.2C17.8 6 15.3 3.5 12 3.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'code':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M8.5 7.5L4 12L8.5 16.5M15.5 7.5L20 12L15.5 16.5M13.2 5.5L10.8 18.5" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'dna':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M7 3.5C7 8 17 9 17 12C17 15 7 16 7 20.5M17 3.5C17 8 7 9 7 12C7 15 17 16 17 20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M8.5 6.5H15.5M8.5 17.5H15.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'atom':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(35 12 12)" stroke="currentColor" strokeWidth="1.55" />
          <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-35 12 12)" stroke="currentColor" strokeWidth="1.55" />
        </svg>
      );

    case 'puzzle':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M10 4.5C10 3.7 10.7 3 11.5 3C12.3 3 13 3.7 13 4.5H17.5V9C18.3 9 19 9.7 19 10.5C19 11.3 18.3 12 17.5 12V17.5H13C13 18.3 12.3 19 11.5 19C10.7 19 10 18.3 10 17.5H5.5V12C4.7 12 4 11.3 4 10.5C4 9.7 4.7 9 5.5 9V4.5H10Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'gamepad':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3" y="7" width="18" height="10" rx="5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8 10.5V13.5M6.5 12H9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="15.5" cy="11" r="1" fill="currentColor" />
          <circle cx="17.5" cy="13" r="1" fill="currentColor" />
        </svg>
      );

    case 'mic':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="9" y="3.5" width="6" height="10" rx="3" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5.5 11.5C5.5 15 8.4 17.5 12 17.5C15.6 17.5 18.5 15 18.5 11.5M12 17.5V20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'video':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.8" />
          <path d="M10.2 9.2L15.4 12L10.2 14.8V9.2Z" fill="currentColor" />
        </svg>
      );

    case 'gem':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M6.5 4.5H17.5L21 9.5L12 20L3 9.5L6.5 4.5Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M3.5 9.5H20.5M8.5 4.5L12 20L15.5 4.5" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.7" />
        </svg>
      );

    case 'seedling':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 20V11M12 11C12 7 15.2 4.5 19.5 4.5C19.5 8.8 17 12 12 12M12 13.5C12 10 9.2 7.5 5 7.5C5 11.2 7.5 13.8 12 13.8" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'prism':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3L19.5 10.5L12 21L4.5 10.5L12 3Z" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M12 3V21M4.5 10.5H19.5" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.65" />
        </svg>
      );

    case 'heart':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 20C12 20 4 14.8 4 8.8C4 6.2 6 4.2 8.5 4.2C10.1 4.2 11.4 5 12 6.2C12.6 5 13.9 4.2 15.5 4.2C18 4.2 20 6.2 20 8.8C20 14.8 12 20 12 20Z"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'heartBroken':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 20C12 20 4 14.8 4 8.8C4 6.2 6 4.2 8.5 4.2C10.1 4.2 11.4 5 12 6.2C12.6 5 13.9 4.2 15.5 4.2C18 4.2 20 6.2 20 8.8C20 14.8 12 20 12 20Z"
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M12.5 6.5L10.5 10.8L13.5 12.8L11.5 17.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'speaker':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 9.5H8.5L13.5 5.5V18.5L8.5 14.5H5V9.5Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16.5 9.2C17.5 10.1 18 11 18 12C18 13 17.5 13.9 16.5 14.8M18.8 7C20.4 8.4 21 10.1 21 12C21 13.9 20.4 15.6 18.8 17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'chart':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 19.5H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="6" y="12" width="3" height="5.5" rx="0.8" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.5" />
          <rect x="10.8" y="7.5" width="3" height="10" rx="0.8" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.5" />
          <rect x="15.5" y="5" width="3" height="12.5" rx="0.8" fill="currentColor" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );

    case 'cards':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="6" width="12" height="14" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9 4H17.5C18.6 4 19.5 4.9 19.5 6V16.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'sliders':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="9" cy="7" r="2" fill="currentColor" />
          <circle cx="15" cy="12" r="2" fill="currentColor" />
          <circle cx="10" cy="17" r="2" fill="currentColor" />
        </svg>
      );

    case 'check':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8.5 12.2L10.8 14.5L15.8 9.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'alert':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 3.8L21 19.5H3L12 3.8Z" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M12 9.5V13.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="12" cy="16.5" r="1" fill="currentColor" />
        </svg>
      );

    case 'close':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9 9L15 15M15 9L9 15" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'highFive':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.5 13V6.5C8.5 5.7 9.2 5 10 5C10.8 5 11.5 5.7 11.5 6.5V11M11.5 10.5V5.2C11.5 4.4 12.2 3.7 13 3.7C13.8 3.7 14.5 4.4 14.5 5.2V11M14.5 11V6.8C14.5 6 15.2 5.3 16 5.3C16.8 5.3 17.5 6 17.5 6.8V14C17.5 17.5 15.1 20 11.8 20C9 20 7.2 18.4 6.2 15.8L5.3 13.4C5 12.6 5.4 11.7 6.2 11.4C7 11.1 7.8 11.5 8.2 12.2L8.5 13Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'owl':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6.5 6.5L5 4L8.5 5.2C9.6 4.7 10.8 4.5 12 4.5C13.2 4.5 14.4 4.7 15.5 5.2L19 4L17.5 6.5C18.5 8 19 9.8 19 12C19 16.5 16 20 12 20C8 20 5 16.5 5 12C5 9.8 5.5 8 6.5 6.5Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="9.2" cy="11" r="1.7" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="14.8" cy="11" r="1.7" stroke="currentColor" strokeWidth="1.4" />
          <path d="M12 12.5L10.9 14.5H13.1L12 12.5Z" fill="currentColor" />
        </svg>
      );

    case 'institution':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3.5 9L12 4L20.5 9H3.5Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M6 9.5V18M10 9.5V18M14 9.5V18M18 9.5V18M3.5 19.5H20.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );

    case 'gift':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="8" width="16" height="12" rx="2" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 8V20M4 12H20M12 8C10.5 8 9 7.2 9 5.8C9 4.8 9.8 4 10.8 4C11.7 4 12 5 12 8ZM12 8C13.5 8 15 7.2 15 5.8C15 4.8 14.2 4 13.2 4C12.3 4 12 5 12 8Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'lock':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8.5 10.5V7.5C8.5 5.6 10.1 4 12 4C13.9 4 15.5 5.6 15.5 7.5V10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'key':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="8" cy="12" r="4" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 12H20.5M17.5 12V15M20 12V14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'music':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M9 17.5V6.5L19 4.5V15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7" cy="17.5" r="2.2" fill="currentColor" />
          <circle cx="17" cy="15.5" r="2.2" fill="currentColor" />
        </svg>
      );

    case 'sun':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 3V5M12 19V21M3 12H5M19 12H21M5.6 5.6L7.1 7.1M16.9 16.9L18.4 18.4M18.4 5.6L16.9 7.1M7.1 16.9L5.6 18.4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );

    case 'wrench':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M14.5 6.5C15.8 5.2 17.8 4.8 19.5 5.5L17 8L19 10L21.5 7.5C22.2 9.2 21.8 11.2 20.5 12.5C19 14 16.6 14.3 14.8 13.4L7.5 20.5C6.8 21.2 5.6 21.2 4.9 20.5C4.2 19.8 4.2 18.6 4.9 17.9L12 10.7C11.1 8.9 11.4 6.5 12.9 5Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
        </svg>
      );

    case 'folder':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3.5 6.5C3.5 5.4 4.4 4.5 5.5 4.5H9.5L11.5 6.5H18.5C19.6 6.5 20.5 7.4 20.5 8.5V17.5C20.5 18.6 19.6 19.5 18.5 19.5H5.5C4.4 19.5 3.5 18.6 3.5 17.5V6.5Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );

    case 'search':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.85" />
          <path d="M16 16L20 20" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" />
        </svg>
      );

    case 'sparkles':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M12 3L13.9 8.6L19.5 10.5L13.9 12.4L12 18L10.1 12.4L4.5 10.5L10.1 8.6L12 3Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="5.5" r="1.2" fill="currentColor" />
          <circle cx="5.5" cy="18" r="1" fill="currentColor" />
        </svg>
      );
    }
  };

  return renderSvg(mergedClassName);
};

export default QuizMeIcon;
