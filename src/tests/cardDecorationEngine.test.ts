import {
  CARD_DECORATION_PATTERNS,
  CARD_DECORATION_TINTS,
  decorateComicPanels,
  getCardDecorationPreset,
  isEligibleCardElement,
  pickRandomCardPattern,
  pickRandomCardTint,
  reshuffleCardDecorations,
} from '../utils/cardDecorationEngine';

export function runCardDecorationEngineTests(): { passed: number; failed: number } {
  console.log('\n--- Running Card Decoration Engine Tests ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // 1. Pattern catalog covers all three requested families & animation metadata
  const categories = new Set(CARD_DECORATION_PATTERNS.map((p) => p.category));
  assert(categories.has('halftone'), 'Includes halftone pattern presets');
  assert(categories.has('geometric'), 'Includes geometric line pattern presets');
  assert(categories.has('gradient'), 'Includes soft gradient pattern presets');
  assert(CARD_DECORATION_PATTERNS.length >= 9, 'Has 9+ distinct decorative patterns');
  assert(CARD_DECORATION_TINTS.length >= 6, 'Has 6+ accent tint palettes');
  assert(
    CARD_DECORATION_PATTERNS.every(
      (p) => typeof p.motionLabel === 'string' && p.motionLabel.trim().length > 0 && p.animationDurationSec > 0
    ),
    'Every card decoration preset defines non-empty animation metadata'
  );
  assert(
    getCardDecorationPreset('geo-rings')?.id === 'geo-rings' &&
      getCardDecorationPreset('unknown') === undefined,
    'getCardDecorationPreset resolves valid IDs and returns undefined for unknown IDs'
  );

  // 2. Anti-repeat selection avoids back-to-back duplicates
  let repeatedPattern = false;
  let prevP = pickRandomCardPattern(null, () => 0.1);
  for (let i = 0; i < 20; i++) {
    const nextP = pickRandomCardPattern(prevP, () => (i * 0.37) % 1);
    if (nextP === prevP) repeatedPattern = true;
    prevP = nextP;
  }
  assert(!repeatedPattern, 'pickRandomCardPattern avoids repeating previous adjacent pattern');

  let repeatedTint = false;
  let prevT = pickRandomCardTint(null, () => 0.1);
  for (let i = 0; i < 20; i++) {
    const nextT = pickRandomCardTint(prevT, () => (i * 0.43) % 1);
    if (nextT === prevT) repeatedTint = true;
    prevT = nextT;
  }
  assert(!repeatedTint, 'pickRandomCardTint avoids repeating previous adjacent tint');

  // 3. Lightweight mock DOM node check for SSR/Node verification
  type MockElement = {
    tagName: string;
    classSet: Set<string>;
    attrs: Map<string, string>;
    parentElement: MockElement | null;
    classList: {
      contains: (c: string) => boolean;
      add: (c: string) => void;
      [Symbol.iterator]: () => IterableIterator<string>;
    };
    hasAttribute: (k: string) => boolean;
    getAttribute: (k: string) => string | null;
    setAttribute: (k: string, v: string) => void;
    closest: (selector: string) => MockElement | null;
  };

  function makeMockEl(
    tagName: string,
    classes: string[],
    opts: { parentElement?: MockElement | null; noDecoration?: boolean } = {}
  ): MockElement {
    const classSet = new Set(classes);
    const attrs = new Map<string, string>();
    if (opts.noDecoration) attrs.set('data-no-decoration', 'true');
    const el: MockElement = {
      tagName,
      classSet,
      attrs,
      parentElement: opts.parentElement || null,
      classList: {
        contains: (c: string) => classSet.has(c),
        add: (c: string) => {
          classSet.add(c);
        },
        [Symbol.iterator]: () => classSet.values(),
      },
      hasAttribute: (k: string) => attrs.has(k),
      getAttribute: (k: string) => attrs.get(k) ?? null,
      setAttribute: (k: string, v: string) => {
        attrs.set(k, v);
      },
      closest: (selector: string) => {
        if (selector !== '.comic-panel') return null;
        let cur: MockElement | null = el;
        while (cur) {
          if (cur.classSet.has('comic-panel')) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
    };
    return el;
  }

  const panelA = makeMockEl('DIV', ['comic-panel', 'rounded-3xl', 'border']);
  const panelB = makeMockEl('DIV', ['rounded-3xl', 'border', 'bg-white']);
  const panelC = makeMockEl('SECTION', ['rounded-2xl', 'border', 'bg-white', 'p-5']);
  const smallRow = makeMockEl('DIV', ['rounded-2xl', 'border', 'bg-white', 'p-2']);
  const nestedCard = makeMockEl('DIV', ['rounded-3xl', 'border', 'bg-white'], {
    parentElement: panelA,
  });
  const buttonCard = makeMockEl('BUTTON', ['rounded-3xl', 'border', 'bg-white']);
  const optedOut = makeMockEl('DIV', ['comic-panel', 'rounded-3xl'], { noDecoration: true });

  assert(
    isEligibleCardElement(panelA as unknown as Element),
    'Explicit .comic-panel div is eligible'
  );
  assert(
    isEligibleCardElement(panelB as unknown as Element),
    'Top-level rounded-3xl bordered card div is auto-eligible'
  );
  assert(
    isEligibleCardElement(panelC as unknown as Element),
    'Top-level rounded-2xl padded card section is auto-eligible'
  );
  assert(
    !isEligibleCardElement(smallRow as unknown as Element),
    'Compact rounded-2xl row without card padding is skipped'
  );
  assert(
    !isEligibleCardElement(nestedCard as unknown as Element),
    'Nested rounded-3xl inside .comic-panel is excluded from double decoration'
  );
  assert(
    !isEligibleCardElement(buttonCard as unknown as Element),
    'Interactive <button> is never decorated as a panel'
  );
  assert(
    !isEligibleCardElement(optedOut as unknown as Element),
    'Element with data-no-decoration is respected and skipped'
  );

  const mockRoot = {
    querySelectorAll: (selector: string) => {
      if (selector === '.comic-panel') return [panelA] as unknown as NodeListOf<Element>;
      if (selector.includes('.rounded-3xl')) {
        return [panelA, panelB, panelC, smallRow, nestedCard, buttonCard] as unknown as NodeListOf<Element>;
      }
      return [] as unknown as NodeListOf<Element>;
    },
  } as unknown as ParentNode;

  const decoratedCount = decorateComicPanels(mockRoot, { rng: () => 0.25 });
  assert(decoratedCount === 3, `decorateComicPanels stamped all 3 eligible cards (got ${decoratedCount})`);
  assert(
    panelB.classList.contains('comic-panel') && panelC.classList.contains('comic-panel'),
    'Auto-discovered cards received .comic-panel class cleanly'
  );
  assert(
    panelA.getAttribute('data-card-pattern') !== panelB.getAttribute('data-card-pattern'),
    'Adjacent panels received distinct patterns'
  );

  // Reshuffle assigns fresh attributes without crashing
  const beforePattern = panelA.getAttribute('data-card-pattern');
  const reshuffledCount = reshuffleCardDecorations(mockRoot);
  assert(reshuffledCount === 3, 'reshuffleCardDecorations updates all eligible panels');
  assert(
    Boolean(panelA.getAttribute('data-card-pattern')) &&
      Boolean(panelA.getAttribute('data-card-tint')),
    `Panel retains valid pattern & tint after reshuffle (was ${beforePattern})`
  );

  return { passed, failed };
}
