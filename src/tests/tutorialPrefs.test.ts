import assert from 'node:assert';
import {
  getTutorialPreferences,
  shouldAutoShowTutorial,
  setShowTutorialOnStartup,
  markTutorialCompleted,
  resetTutorialAutoShow,
  STARTER_TUTORIAL_STORAGE_KEY,
  STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY,
  STARTER_BONUS_CLAIMED_KEY,
} from '../utils/tutorialPrefs';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    read: (key: string): string | null => (store.has(key) ? store.get(key)! : null),
    write: (key: string, value: string): void => {
      store.set(key, value);
    },
    raw: store,
  };
}

export function runTutorialPrefsTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const test = (name: string, fn: () => void) => {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`  [FAIL] ${name}:`, err);
      failed += 1;
    }
  };

  console.log('\nRunning Tutorial Preferences & Auto-Show Tests...');

  test('shouldAutoShowTutorial returns true for fresh storage', () => {
    const mem = createMemoryStorage();
    assert.strictEqual(shouldAutoShowTutorial(mem.read), true);
    const prefs = getTutorialPreferences(mem.read);
    assert.strictEqual(prefs.completed, false);
    assert.strictEqual(prefs.showOnStartup, true);
    assert.strictEqual(prefs.bonusClaimed, false);
  });

  test('leaving completion unset (Pause for Now) keeps shouldAutoShowTutorial true', () => {
    const mem = createMemoryStorage();
    assert.strictEqual(mem.read(STARTER_TUTORIAL_STORAGE_KEY), null);
    assert.strictEqual(mem.read(STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY), null);
    assert.strictEqual(shouldAutoShowTutorial(mem.read), true);
  });

  test('markTutorialCompleted with showOnStartup=true keeps auto-show active and claims bonus', () => {
    const mem = createMemoryStorage();
    markTutorialCompleted({ claimBonus: true, showOnStartup: true }, mem.write);
    assert.strictEqual(shouldAutoShowTutorial(mem.read), true);
    const prefs = getTutorialPreferences(mem.read);
    assert.strictEqual(prefs.completed, true);
    assert.strictEqual(prefs.showOnStartup, true);
    assert.strictEqual(prefs.bonusClaimed, true);
  });

  test('markTutorialCompleted with showOnStartup=false stops auto-show while preserving bonusClaimed', () => {
    const mem = createMemoryStorage();
    markTutorialCompleted({ claimBonus: true, showOnStartup: false }, mem.write);
    assert.strictEqual(shouldAutoShowTutorial(mem.read), false);
    const prefs = getTutorialPreferences(mem.read);
    assert.strictEqual(prefs.completed, true);
    assert.strictEqual(prefs.showOnStartup, false);
    assert.strictEqual(prefs.bonusClaimed, true);
  });

  test('setShowTutorialOnStartup(true) re-enables auto-show even when previously completed', () => {
    const mem = createMemoryStorage({
      [STARTER_TUTORIAL_STORAGE_KEY]: 'true',
      [STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY]: 'false',
      [STARTER_BONUS_CLAIMED_KEY]: 'true',
    });
    assert.strictEqual(shouldAutoShowTutorial(mem.read), false);
    setShowTutorialOnStartup(true, mem.write);
    assert.strictEqual(shouldAutoShowTutorial(mem.read), true);
    assert.strictEqual(getTutorialPreferences(mem.read).bonusClaimed, true);
  });

  test('setShowTutorialOnStartup(false) respects explicit disable even before completion', () => {
    const mem = createMemoryStorage();
    setShowTutorialOnStartup(false, mem.write);
    assert.strictEqual(shouldAutoShowTutorial(mem.read), false);
  });

  test('resetTutorialAutoShow resets completion and enables startup auto-show', () => {
    const mem = createMemoryStorage({
      [STARTER_TUTORIAL_STORAGE_KEY]: 'true',
      [STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY]: 'false',
      [STARTER_BONUS_CLAIMED_KEY]: 'true',
    });
    resetTutorialAutoShow(mem.write);
    const prefs = getTutorialPreferences(mem.read);
    assert.strictEqual(prefs.completed, false);
    assert.strictEqual(prefs.showOnStartup, true);
    assert.strictEqual(prefs.bonusClaimed, true);
    assert.strictEqual(shouldAutoShowTutorial(mem.read), true);
  });

  return { passed, failed };
}
