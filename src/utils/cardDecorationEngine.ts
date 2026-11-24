export type CardDecorationCategory = 'halftone' | 'geometric' | 'gradient';

export interface CardDecorationPreset {
  id:
    | 'halftone-dots'
    | 'halftone-drift'
    | 'geo-grid'
    | 'geo-diagonal'
    | 'geo-rings'
    | 'geo-lattice'
    | 'soft-aurora'
    | 'soft-prism'
    | 'soft-glow';
  name: string;
  category: CardDecorationCategory;
  description: string;
  motionLabel: string;
  animationDurationSec: number;
}

export type CardDecorationTint = 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'violet';

export const CARD_DECORATION_PATTERNS: readonly CardDecorationPreset[] = [
  {
    id: 'halftone-dots',
    name: 'Corner Halftone',
    category: 'halftone',
    description: 'Subtle Ben-Day dot matrix fading gently across the upper-right corner.',
    motionLabel: 'Diagonal Ben-Day dot drift & corner halo breathe',
    animationDurationSec: 14,
  },
  {
    id: 'halftone-drift',
    name: 'Stipple Drift',
    category: 'halftone',
    description: 'Fine comic stipple halftone anchored cleanly to the lower edge.',
    motionLabel: 'Reverse stipple glide with sweeping wash',
    animationDurationSec: 16,
  },
  {
    id: 'geo-grid',
    name: 'Studio Grid',
    category: 'geometric',
    description: 'Architectural drafting coordinate grid fading softly into the card canvas.',
    motionLabel: 'Continuous blueprint coordinate pan',
    animationDurationSec: 18,
  },
  {
    id: 'geo-diagonal',
    name: 'Kinetic Stripes',
    category: 'geometric',
    description: 'Fine 45-degree geometric hairlines adding quiet directional motion.',
    motionLabel: 'Seamless 45-degree hairline conveyor flow',
    animationDurationSec: 12,
  },
  {
    id: 'geo-rings',
    name: 'Orbital Arcs',
    category: 'geometric',
    description: 'Concentric geometric quarter-arcs radiating softly from the corner.',
    motionLabel: 'Breathing concentric orbital pulse',
    animationDurationSec: 9,
  },
  {
    id: 'geo-lattice',
    name: 'Diamond Weave',
    category: 'geometric',
    description: 'Crisp micro-diamond isometric lattice tucked along the lower-left perimeter.',
    motionLabel: 'Dual-layer isometric parallax weave',
    animationDurationSec: 15,
  },
  {
    id: 'soft-aurora',
    name: 'Dual Aurora Wash',
    category: 'gradient',
    description: 'Gentle dual-corner gradient wash tuned to complementary palette hues.',
    motionLabel: 'Gliding top ribbon & counter-drifting aurora pools',
    animationDurationSec: 14,
  },
  {
    id: 'soft-prism',
    name: 'Prism Sweep',
    category: 'gradient',
    description: 'Soft diagonal prism sheen lifting flat monochrome card surfaces.',
    motionLabel: 'Iridescent diagonal prism sheen sweep',
    animationDurationSec: 11,
  },
  {
    id: 'soft-glow',
    name: 'Corner Spotlight',
    category: 'gradient',
    description: 'Warm ambient radial gradient bloom anchored cleanly at the card edge.',
    motionLabel: 'Ambient dual-corner spotlight breathe',
    animationDurationSec: 10,
  },
] as const;

export type CardDecorationPatternId = (typeof CARD_DECORATION_PATTERNS)[number]['id'];

export function getCardDecorationPreset(
  patternId: string | null | undefined
): CardDecorationPreset | undefined {
  if (!patternId) return undefined;
  return CARD_DECORATION_PATTERNS.find((preset) => preset.id === patternId);
}

export const CARD_DECORATION_TINTS: readonly CardDecorationTint[] = [
  'indigo',
  'emerald',
  'amber',
  'rose',
  'cyan',
  'violet',
] as const;

const PATTERN_IDS = CARD_DECORATION_PATTERNS.map((p) => p.id);

export function pickRandomCardPattern(
  excludePattern?: string | null,
  rng: () => number = Math.random
): CardDecorationPatternId {
  const pool = excludePattern
    ? PATTERN_IDS.filter((id) => id !== excludePattern)
    : PATTERN_IDS;
  const candidates = pool.length > 0 ? pool : PATTERN_IDS;
  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));
  return candidates[idx];
}

export function pickRandomCardTint(
  excludeTint?: string | null,
  rng: () => number = Math.random
): CardDecorationTint {
  const pool = excludeTint
    ? CARD_DECORATION_TINTS.filter((t) => t !== excludeTint)
    : CARD_DECORATION_TINTS;
  const candidates = pool.length > 0 ? pool : CARD_DECORATION_TINTS;
  const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rng() * candidates.length)));
  return candidates[idx];
}

const EXCLUDED_TAG_NAMES = new Set([
  'BUTTON',
  'A',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'LABEL',
  'FORM',
  'SVG',
  'CANVAS',
  'IMG',
]);

export function isEligibleCardElement(el: Element): el is HTMLElement {
  if (typeof HTMLElement !== 'undefined' && !(el instanceof HTMLElement)) {
    return false;
  }
  const tag = (el.tagName || '').toUpperCase();
  if (EXCLUDED_TAG_NAMES.has(tag)) return false;
  if (el.hasAttribute('data-no-decoration')) return false;

  if (el.classList.contains('comic-panel')) {
    return true;
  }

  const hasCardCorner =
    el.classList.contains('rounded-3xl') || el.classList.contains('rounded-2xl');

  // Promote top-level card panels across every page automatically
  const isCardShell =
    (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE' || tag === 'ASIDE') &&
    hasCardCorner &&
    !el.classList.contains('fixed') &&
    !el.classList.contains('inset-0') &&
    !el.classList.contains('animate-spin') &&
    !el.classList.contains('animate-pulse');

  if (!isCardShell) return false;

  const classList = Array.from(el.classList);
  const hasSurfaceBoundary = classList.some(
    (cls) =>
      cls === 'border' ||
      cls === 'border-2' ||
      cls === 'border-3' ||
      cls.startsWith('bg-white') ||
      cls.startsWith('bg-slate-') ||
      cls.startsWith('bg-gradient-')
  );
  if (!hasSurfaceBoundary) return false;

  // For compact .rounded-2xl blocks, require card-scale padding so small chips/alerts stay clean
  if (el.classList.contains('rounded-2xl') && !el.classList.contains('rounded-3xl')) {
    const hasCardPadding = classList.some(
      (cls) =>
        cls === 'p-4' ||
        cls === 'p-5' ||
        cls === 'p-6' ||
        cls === 'p-7' ||
        cls === 'p-8' ||
        cls === 'sm:p-5' ||
        cls === 'sm:p-6' ||
        cls === 'sm:p-8'
    );
    if (!hasCardPadding) return false;
  }

  // Avoid noisy nested card-within-card decorations
  const parentComicPanel = el.parentElement?.closest('.comic-panel');
  if (parentComicPanel) return false;

  return true;
}

export interface DecoratePanelsOptions {
  forceReshuffle?: boolean;
  rng?: () => number;
}

/**
 * Scans the DOM (or provided root) and randomly assigns non-repeating
 * halftone, geometric line, and soft gradient patterns to `.comic-panel` cards.
 */
export function decorateComicPanels(
  root?: ParentNode | null,
  options: DecoratePanelsOptions = {}
): number {
  const targetRoot =
    root || (typeof document !== 'undefined' ? document : null);
  if (!targetRoot) return 0;

  const { forceReshuffle = false, rng = Math.random } = options;

  const candidateSet = new Set<HTMLElement>();

  // 1. Always collect explicit .comic-panel elements first
  targetRoot.querySelectorAll('.comic-panel').forEach((node) => {
    if (isEligibleCardElement(node)) {
      candidateSet.add(node);
    }
  });

  // 2. Also discover top-level rounded-3xl & rounded-2xl card surfaces across every tab
  targetRoot.querySelectorAll('.rounded-3xl, .rounded-2xl').forEach((node) => {
    if (isEligibleCardElement(node)) {
      if (!node.classList.contains('comic-panel')) {
        node.classList.add('comic-panel');
      }
      candidateSet.add(node);
    }
  });

  let updatedCount = 0;
  let lastPattern: string | null = null;
  let lastTint: string | null = null;

  candidateSet.forEach((panel) => {
    const existingPattern = panel.getAttribute('data-card-pattern');
    const existingTint = panel.getAttribute('data-card-tint');

    if (existingPattern && existingTint && !forceReshuffle) {
      lastPattern = existingPattern;
      lastTint = existingTint;
      return;
    }

    const nextPattern = pickRandomCardPattern(lastPattern, rng);
    const nextTint = pickRandomCardTint(lastTint, rng);

    panel.setAttribute('data-card-pattern', nextPattern);
    panel.setAttribute('data-card-tint', nextTint);
    lastPattern = nextPattern;
    lastTint = nextTint;
    updatedCount += 1;
  });

  return updatedCount;
}

export function reshuffleCardDecorations(root?: ParentNode | null): number {
  return decorateComicPanels(root, { forceReshuffle: true });
}

let activeObserver: MutationObserver | null = null;
let pendingFrameId: number | null = null;

/**
 * Starts the automatic Card Decoration Engine across all routes and lazy views.
 * Safe to invoke multiple times; returns a cleanup stop function.
 */
export function startCardDecorationEngine(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  // Run immediate pass on existing panels
  decorateComicPanels(document);

  if (activeObserver) {
    return () => stopCardDecorationEngine();
  }

  const schedulePass = () => {
    if (pendingFrameId !== null) return;
    pendingFrameId = window.requestAnimationFrame(() => {
      pendingFrameId = null;
      decorateComicPanels(document);
    });
  };

  activeObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'childList' && m.addedNodes.length > 0) {
        schedulePass();
        break;
      }
    }
  });

  if (document.body) {
    activeObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  return () => stopCardDecorationEngine();
}

export function stopCardDecorationEngine(): void {
  if (pendingFrameId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(pendingFrameId);
    pendingFrameId = null;
  }
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }
}
