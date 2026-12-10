import { resolveVisualWorld, VisualWorldId } from './visualWorlds';

export interface WorldHeroArtwork {
  imageSrc: string;
  objectPosition: string;
  scrimDark: string;
  scrimLight: string;
  worldTagline: string;
}

const WORLD_TAGLINES: Record<VisualWorldId, string> = {
  woodland_sanctuary: 'Sunlit Timber & Botanical Focus',
  comic_chaos: 'Bold Ink & High-Energy Recall',
  modern_atelier: 'Crisp Studio Architecture',
  tropical_paradise: 'Lagoon Clarity & Coral Energy',
  aurora_dreams: 'Polar Ribbons & Deep Work',
  neon_arcade: 'Competitive Synth Grid',
  celestial_observatory: 'Star Charts & Brass Precision',
  sakura_serenity: 'Washi Calm & Spring Drift',
  abyss_explorer: 'Oceanic Caustics & Discovery',
  royal_academia: 'Mahogany Folio & Exam Craft',
  storybook_kingdom: 'Playful Isles & Quest Wonder',
};

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildWorldPatternLayer(worldId: VisualWorldId, p: string, s: string, t: string): string {
  switch (worldId) {
    case 'celestial_observatory':
      return `
        <g opacity="0.24" stroke="${t}" fill="none" stroke-width="1.4">
          <circle cx="940" cy="145" r="165"/>
          <circle cx="940" cy="145" r="122" stroke-dasharray="5 7"/>
          <circle cx="940" cy="145" r="72" stroke-width="1"/>
          <ellipse cx="940" cy="145" rx="220" ry="64" transform="rotate(-18 940 145)" opacity="0.7"/>
          <line x1="720" y1="145" x2="1160" y2="145" opacity="0.45"/>
          <line x1="940" y1="-20" x2="940" y2="330" opacity="0.45"/>
        </g>
        <g opacity="0.32" stroke="#ffffff" fill="none" stroke-width="1">
          <path d="M120 90 L215 62 L298 115 L388 74 L465 130"/>
          <circle cx="120" cy="90" r="3" fill="#ffffff"/>
          <circle cx="215" cy="62" r="2.5" fill="${t}"/>
          <circle cx="298" cy="115" r="3.5" fill="#ffffff"/>
          <circle cx="388" cy="74" r="2.5" fill="${t}"/>
          <circle cx="465" cy="130" r="3" fill="#ffffff"/>
          <circle cx="670" cy="58" r="2" fill="#ffffff"/>
          <circle cx="1095" cy="64" r="2.5" fill="${t}"/>
          <circle cx="1145" cy="250" r="2" fill="#ffffff"/>
        </g>`;

    case 'woodland_sanctuary':
      return `
        <g opacity="0.22" fill="${p}">
          <path d="M0 420 L0 310 Q140 250 280 305 T580 285 T920 300 T1200 260 L1200 420 Z"/>
        </g>
        <g opacity="0.26" fill="${s}">
          <path d="M0 420 L0 355 Q190 300 410 345 T840 330 T1200 340 L1200 420 Z"/>
        </g>
        <g opacity="0.18" stroke="#ffffff" fill="none" stroke-width="1.3">
          <path d="M980 420 C980 290 1020 205 1110 120"/>
          <path d="M1012 290 C1055 268 1095 270 1138 242"/>
          <path d="M998 245 C955 224 915 225 875 198"/>
          <circle cx="1030" cy="120" r="105" stroke-dasharray="4 8"/>
        </g>`;

    case 'comic_chaos':
      return `
        <defs>
          <pattern id="ccDots" width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="4" cy="4" r="2" fill="#ffffff" opacity="0.14"/>
          </pattern>
        </defs>
        <rect width="1200" height="420" fill="url(#ccDots)"/>
        <g opacity="0.22" stroke="${t}" stroke-width="2" fill="none">
          <path d="M1020 210 L1220 40"/>
          <path d="M1020 210 L1240 165"/>
          <path d="M1020 210 L1210 340"/>
          <path d="M1020 210 L860 10"/>
          <path d="M1020 210 L880 410"/>
          <polygon points="945,75 975,130 1035,115 995,168 1035,215 972,208 948,265 922,208 860,220 895,165 858,118 918,130" stroke="#ffffff" stroke-width="1.6"/>
        </g>`;

    case 'modern_atelier':
      return `
        <defs>
          <pattern id="maGrid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#ffffff" stroke-width="0.8" opacity="0.1"/>
          </pattern>
        </defs>
        <rect width="1200" height="420" fill="url(#maGrid)"/>
        <g opacity="0.22" stroke="#ffffff" stroke-width="1.4" fill="none">
          <polygon points="940,65 1060,132 940,198 820,132"/>
          <polygon points="820,132 940,198 940,328 820,262"/>
          <polygon points="1060,132 940,198 940,328 1060,262"/>
          <line x1="720" y1="360" x2="1150" y2="90" stroke="${t}" stroke-dasharray="6 6"/>
        </g>`;

    case 'tropical_paradise':
      return `
        <g opacity="0.22" fill="${s}">
          <path d="M0 320 Q 180 265 360 315 T 740 305 T 1100 320 L 1200 310 L 1200 420 L 0 420 Z"/>
        </g>
        <g opacity="0.18" stroke="#ffffff" stroke-width="1.6" fill="none">
          <path d="M0 345 Q 200 295 400 340 T 800 335 T 1200 345"/>
          <path d="M0 378 Q 220 335 440 375 T 880 370 T 1200 378"/>
          <circle cx="1010" cy="105" r="78" fill="${t}" fill-opacity="0.16" stroke="none"/>
          <path d="M1070 420 C1060 280 1105 180 1175 110"/>
          <path d="M1115 215 C1065 185 1015 190 970 218"/>
          <path d="M1125 205 C1090 155 1045 140 995 145"/>
        </g>`;

    case 'aurora_dreams':
      return `
        <g opacity="0.34" fill="none">
          <path d="M-40 240 C 180 95 430 285 690 140 C 890 30 1050 185 1240 85" stroke="${t}" stroke-width="34" stroke-linecap="round" opacity="0.3"/>
          <path d="M-40 285 C 210 150 470 310 735 170 C 930 70 1080 220 1240 130" stroke="${s}" stroke-width="24" stroke-linecap="round" opacity="0.32"/>
          <path d="M0 340 L190 275 L340 330 L520 260 L740 335 L950 250 L1200 325 L1200 420 L0 420 Z" fill="#000000" opacity="0.22"/>
        </g>
        <g opacity="0.3" fill="#ffffff">
          <circle cx="240" cy="70" r="2"/>
          <circle cx="465" cy="95" r="1.8"/>
          <circle cx="810" cy="58" r="2.2"/>
          <circle cx="1020" cy="118" r="2"/>
        </g>`;

    case 'neon_arcade':
      return `
        <g opacity="0.24" stroke="${t}" fill="none" stroke-width="1.2">
          <line x1="0" y1="285" x2="1200" y2="285"/>
          <line x1="0" y1="312" x2="1200" y2="312"/>
          <line x1="0" y1="348" x2="1200" y2="348"/>
          <line x1="0" y1="392" x2="1200" y2="392"/>
          <line x1="600" y1="220" x2="80" y2="420"/>
          <line x1="600" y1="220" x2="290" y2="420"/>
          <line x1="600" y1="220" x2="500" y2="420"/>
          <line x1="600" y1="220" x2="700" y2="420"/>
          <line x1="600" y1="220" x2="910" y2="420"/>
          <line x1="600" y1="220" x2="1120" y2="420"/>
          <polygon points="990,85 1065,160 990,235 915,160" stroke="#ffffff" stroke-width="1.6"/>
          <polygon points="990,112 1038,160 990,208 942,160" stroke="${s}" stroke-width="1.4"/>
        </g>`;

    case 'sakura_serenity':
      return `
        <g opacity="0.22" fill="none" stroke="#ffffff">
          <circle cx="965" cy="135" r="88" fill="${t}" fill-opacity="0.16" stroke="#ffffff" stroke-width="1.2"/>
          <path d="M1200 110 C 1080 140 970 125 835 190" stroke-width="2.4"/>
          <path d="M1045 145 C 1015 195 975 215 925 235" stroke-width="1.4"/>
          <path d="M935 152 C 910 110 865 92 815 88" stroke-width="1.4"/>
        </g>
        <g opacity="0.28" fill="${t}">
          <ellipse cx="860" cy="175" rx="8" ry="4" transform="rotate(-25 860 175)"/>
          <ellipse cx="910" cy="118" rx="7" ry="3.5" transform="rotate(20 910 118)"/>
          <ellipse cx="760" cy="240" rx="6" ry="3" transform="rotate(42 760 240)"/>
          <ellipse cx="640" cy="140" rx="6" ry="3" transform="rotate(-15 640 140)"/>
          <ellipse cx="1095" cy="255" rx="7" ry="3.5" transform="rotate(30 1095 255)"/>
        </g>`;

    case 'abyss_explorer':
      return `
        <g opacity="0.22" stroke="${t}" fill="none" stroke-width="1.4">
          <circle cx="970" cy="185" r="56"/>
          <circle cx="970" cy="185" r="108" stroke-dasharray="8 6"/>
          <circle cx="970" cy="185" r="165" stroke-dasharray="3 9"/>
          <path d="M0 300 C 260 255 480 345 780 290 C 980 255 1080 300 1200 280"/>
          <path d="M0 345 C 290 305 520 385 820 335 C 1000 305 1100 340 1200 328" opacity="0.65"/>
        </g>
        <g opacity="0.25" fill="#ffffff">
          <circle cx="885" cy="135" r="3"/>
          <circle cx="1020" cy="240" r="2.5"/>
          <circle cx="780" cy="220" r="2"/>
        </g>`;

    case 'royal_academia':
      return `
        <g opacity="0.2" stroke="${t}" fill="none" stroke-width="1.5">
          <path d="M810 420 L810 185 A70 70 0 0 1 950 185 L950 420"/>
          <path d="M975 420 L975 185 A70 70 0 0 1 1115 185 L1115 420"/>
          <path d="M830 420 L830 185 A50 50 0 0 1 930 185 L930 420" opacity="0.55"/>
          <path d="M995 420 L995 185 A50 50 0 0 1 1095 185 L1095 420" opacity="0.55"/>
          <line x1="760" y1="95" x2="1165" y2="95" stroke="#ffffff" opacity="0.5"/>
          <polygon points="962,48 982,70 962,92 942,70" fill="${t}" fill-opacity="0.25"/>
        </g>`;

    case 'storybook_kingdom':
    default:
      return `
        <g opacity="0.22" fill="${p}">
          <path d="M0 420 L0 325 Q 240 255 490 320 T 980 295 L 1200 315 L 1200 420 Z"/>
        </g>
        <g opacity="0.2" stroke="#ffffff" fill="none" stroke-width="1.5">
          <path d="M895 310 L895 170 L925 130 L955 170 L955 310"/>
          <path d="M955 310 L955 198 L1015 198 L1015 310"/>
          <path d="M1015 310 L1015 155 L1045 112 L1075 155 L1075 310"/>
          <circle cx="810" cy="95" r="24"/>
          <circle cx="1115" cy="82" r="3" fill="${t}" stroke="none"/>
          <circle cx="745" cy="145" r="2.5" fill="#ffffff" stroke="none"/>
        </g>`;
  }
}

export function getWorldArtUrl(worldId: VisualWorldId | string): string {
  const world = resolveVisualWorld(worldId);
  const p = world.dark.primary;
  const s = world.dark.secondary;
  const t = world.dark.tertiary;
  const bg = world.dark.bg;
  const patternMarkup = buildWorldPatternLayer(world.id, p, s, t);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="52%" stop-color="${p}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="${s}" stop-opacity="0.42"/>
    </linearGradient>
    <radialGradient id="orb1" cx="0.84" cy="0.2" r="0.58">
      <stop offset="0%" stop-color="${t}" stop-opacity="0.44"/>
      <stop offset="100%" stop-color="${t}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="orb2" cx="0.16" cy="0.86" r="0.62">
      <stop offset="0%" stop-color="${s}" stop-opacity="0.36"/>
      <stop offset="100%" stop-color="${s}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="420" fill="url(#g)"/>
  <rect width="1200" height="420" fill="url(#orb1)"/>
  <rect width="1200" height="420" fill="url(#orb2)"/>
  ${patternMarkup}
</svg>`;

  return encodeSvgDataUri(svg);
}

export function getWorldHeroArtwork(worldId: VisualWorldId | string): WorldHeroArtwork {
  const world = resolveVisualWorld(worldId);
  return {
    imageSrc: getWorldArtUrl(world.id),
    objectPosition: 'center center',
    scrimDark: 'linear-gradient(118deg, rgba(6, 10, 24, 0.80) 0%, rgba(15, 23, 42, 0.56) 54%, rgba(6, 10, 24, 0.72) 100%)',
    scrimLight: 'linear-gradient(118deg, rgba(15, 23, 42, 0.76) 0%, rgba(30, 41, 59, 0.52) 54%, rgba(15, 23, 42, 0.68) 100%)',
    worldTagline: WORLD_TAGLINES[world.id] || world.tagline,
  };
}
