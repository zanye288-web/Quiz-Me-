export const STARTER_TUTORIAL_STORAGE_KEY = 'quizme_starter_tutorial_completed_v2';
export const STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY = 'quizme_starter_tutorial_show_on_startup_v1';
export const STARTER_BONUS_CLAIMED_KEY = 'quizme_starter_bonus_claimed_v1';

export type StorageReader = (key: string) => string | null;
export type StorageWriter = (key: string, value: string) => void;

export interface TutorialPreferencesState {
  completed: boolean;
  showOnStartup: boolean;
  bonusClaimed: boolean;
}

function defaultRead(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function defaultWrite(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // ignore storage errors
  }
}

export function dispatchTutorialPrefsUpdated(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('quizme-tutorial-prefs-updated'));
  }
}

export function getTutorialPreferences(
  read: StorageReader = defaultRead
): TutorialPreferencesState {
  const completed = read(STARTER_TUTORIAL_STORAGE_KEY) === 'true';
  const startupRaw = read(STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY);
  const showOnStartup = startupRaw !== null ? startupRaw === 'true' : !completed;
  const bonusClaimed = read(STARTER_BONUS_CLAIMED_KEY) === 'true';
  return { completed, showOnStartup, bonusClaimed };
}

export function shouldAutoShowTutorial(read: StorageReader = defaultRead): boolean {
  const startupRaw = read(STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY);
  if (startupRaw === 'true') return true;
  if (startupRaw === 'false') return false;
  return read(STARTER_TUTORIAL_STORAGE_KEY) !== 'true';
}

export function setShowTutorialOnStartup(
  showOnStartup: boolean,
  write: StorageWriter = defaultWrite
): void {
  write(STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY, showOnStartup ? 'true' : 'false');
  dispatchTutorialPrefsUpdated();
}

export function markTutorialCompleted(
  options: { claimBonus?: boolean; showOnStartup?: boolean } = {},
  write: StorageWriter = defaultWrite
): void {
  const { claimBonus = true, showOnStartup = false } = options;
  write(STARTER_TUTORIAL_STORAGE_KEY, 'true');
  write(STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY, showOnStartup ? 'true' : 'false');
  if (claimBonus) {
    write(STARTER_BONUS_CLAIMED_KEY, 'true');
  }
  dispatchTutorialPrefsUpdated();
}

export function resetTutorialAutoShow(write: StorageWriter = defaultWrite): void {
  write(STARTER_TUTORIAL_STORAGE_KEY, 'false');
  write(STARTER_TUTORIAL_SHOW_ON_STARTUP_KEY, 'true');
  dispatchTutorialPrefsUpdated();
}
