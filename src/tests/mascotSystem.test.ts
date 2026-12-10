import {
  MASCOT_CATALOG,
  MASCOT_ACCESSORY_CATALOG,
  MASCOT_THEME_CATALOG,
  MASCOT_ANCHOR_MAPS,
  MascotCharacter,
  generateMascotIconSvgString,
  getMascotIconDataUrl,
} from '../components/MascotAvatar';
import { calculateLevelFromXp, getRankForLevel } from '../utils/levelingSystem';

const BEAKED_CHARACTERS = new Set<MascotCharacter>(['quizzie', 'atlas', 'solaris']);
const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

export function runMascotSystemTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] ${message}`);
    }
  };

  console.log('\nRunning Mascot System Tests...');

  assert(MASCOT_CATALOG.length === 10, `MASCOT_CATALOG has 10 companions (found ${MASCOT_CATALOG.length})`);

  const starters = MASCOT_CATALOG.filter((m) => m.rarity === 'Starter');
  assert(starters.length === 5, `5 starter mascots are free (found ${starters.length})`);
  assert(starters.every((m) => m.costCoins === 0), 'All starter mascots have 0 coin cost');

  assert(MASCOT_THEME_CATALOG.length >= 6, `MASCOT_THEME_CATALOG defines at least 6 color themes (found ${MASCOT_THEME_CATALOG.length})`);

  for (const mascot of MASCOT_CATALOG) {
    const id = mascot.id as MascotCharacter;
    const anchors = MASCOT_ANCHOR_MAPS[id];
    assert(
      Boolean(anchors && anchors.headwear && anchors.eyewear && anchors.neckwear && anchors.aura),
      `Mascot ${mascot.id} defines complete accessory anchor points`
    );

    const svg = generateMascotIconSvgString(id, mascot.defaultTheme, mascot.defaultAccessory || 'none');
    assert(svg.startsWith('<svg') && svg.includes('</svg>'), `Mascot ${mascot.id} generates valid SVG icon markup`);
    assert(!EMOJI_REGEX.test(svg), `Mascot ${mascot.id} SVG icon contains zero Unicode emojis`);

    const hasBeak = svg.includes('points="54.5,68 65.5,68 60,76.5"');
    if (BEAKED_CHARACTERS.has(id)) {
      assert(hasBeak, `Beaked avian mascot ${mascot.id} renders beak in exported icon`);
    } else {
      assert(!hasBeak, `Non-bird mascot ${mascot.id} does not render an avian beak in exported icon`);
    }

    const dataUrl = getMascotIconDataUrl(id, mascot.defaultTheme, mascot.defaultAccessory);
    assert(dataUrl.startsWith('data:image/svg+xml;utf8,'), `Mascot ${mascot.id} produces valid SVG data URI`);
  }

  for (const theme of MASCOT_THEME_CATALOG) {
    const themedSvg = generateMascotIconSvgString('quizzie', theme.id, 'royal_crown');
    assert(themedSvg.includes('<linearGradient'), `Theme ${theme.id} renders complete themed SVG gradient`);
  }

  assert(
    MASCOT_ACCESSORY_CATALOG.length >= 10 && MASCOT_ACCESSORY_CATALOG[0].id === 'none',
    'MASCOT_ACCESSORY_CATALOG includes default none and accessories'
  );

  assert(calculateLevelFromXp(0) === 1, '0 XP corresponds to Level 1');
  assert(calculateLevelFromXp(300) === 2, '300 XP crosses Level 2 threshold');
  assert(getRankForLevel(2).minLevel <= 2, 'getRankForLevel returns valid rank tier for Level 2');

  console.log(`  Mascot System Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
