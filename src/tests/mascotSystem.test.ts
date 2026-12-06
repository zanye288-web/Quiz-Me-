import {
  MASCOT_CATALOG,
  MASCOT_ACCESSORY_CATALOG,
  MASCOT_ANCHOR_MAPS,
  MascotCharacter,
} from '../components/MascotAvatar';
import { calculateLevelFromXp, getRankForLevel } from '../utils/levelingSystem';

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

  for (const mascot of MASCOT_CATALOG) {
    const anchors = MASCOT_ANCHOR_MAPS[mascot.id as MascotCharacter];
    assert(
      Boolean(anchors && anchors.headwear && anchors.eyewear && anchors.neckwear && anchors.aura),
      `Mascot ${mascot.id} defines complete accessory anchor points`
    );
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
