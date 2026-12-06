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

export function getWorldArtUrl(worldId: VisualWorldId | string): string {
  const world = resolveVisualWorld(worldId);
  const p = world.dark.primary;
  const s = world.dark.secondary;
  const t = world.dark.tertiary;
  const bg = world.dark.bg;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="55%" stop-color="${p}" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="${s}" stop-opacity="0.4"/>
    </linearGradient>
    <radialGradient id="orb1" cx="0.82" cy="0.22" r="0.55">
      <stop offset="0%" stop-color="${t}" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="${t}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="orb2" cx="0.18" cy="0.82" r="0.6">
      <stop offset="0%" stop-color="${s}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="${s}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="420" fill="url(#g)"/>
  <rect width="1200" height="420" fill="url(#orb1)"/>
  <rect width="1200" height="420" fill="url(#orb2)"/>
  <g opacity="0.18" stroke="#ffffff" fill="none" stroke-width="1.5">
    <circle cx="960" cy="110" r="140"/>
    <circle cx="960" cy="110" r="210" stroke-dasharray="6 8"/>
    <path d="M0 330 Q 320 250 640 315 T 1200 280"/>
    <path d="M0 370 Q 380 300 740 355 T 1200 325" opacity="0.6"/>
  </g>
</svg>`;

  return encodeSvgDataUri(svg);
}

export function getWorldHeroArtwork(worldId: VisualWorldId | string): WorldHeroArtwork {
  const world = resolveVisualWorld(worldId);
  return {
    imageSrc: getWorldArtUrl(world.id),
    objectPosition: 'center center',
    scrimDark: 'linear-gradient(120deg, rgba(6, 10, 24, 0.78) 0%, rgba(15, 23, 42, 0.56) 55%, rgba(6, 10, 24, 0.72) 100%)',
    scrimLight: 'linear-gradient(120deg, rgba(15, 23, 42, 0.76) 0%, rgba(30, 41, 59, 0.52) 55%, rgba(15, 23, 42, 0.7) 100%)',
    worldTagline: WORLD_TAGLINES[world.id] || world.tagline,
  };
}
