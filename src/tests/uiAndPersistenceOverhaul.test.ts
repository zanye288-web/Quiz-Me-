import {
  buildFullSavedSettingsSnapshot,
  applyFullSavedSettingsSnapshot,
  PERSONA_STORAGE_KEY,
  FULL_SETTINGS_SNAPSHOT_KEY,
} from '../utils/settingsSync';
import { loadUserActivities, logUserActivity } from '../utils/activityLog';

export function runUiAndPersistenceOverhaulTests(): { passed: number; failed: number } {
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

  console.log('\nRunning UI & Persistence Overhaul Tests...');

  assert(
    PERSONA_STORAGE_KEY.length > 0 && FULL_SETTINGS_SNAPSHOT_KEY.length > 0,
    'Storage keys for persona and settings snapshot are defined'
  );

  const snapshot = buildFullSavedSettingsSnapshot(
    { activeWorld: 'celestial_observatory', themeMode: 'dark' },
    {
      persona: 'Teacher',
      assessmentConfig: { mode: 'exam' },
      soundEnabled: true,
    }
  );
  assert(
    snapshot.version === 2 &&
      snapshot.themePayload.activeWorld === 'celestial_observatory' &&
      snapshot.persona === 'Teacher',
    'buildFullSavedSettingsSnapshot packages theme payload and extras'
  );

  let appliedTheme: Record<string, any> | null | undefined = null;
  let loadedPersona: string | null = null;
  let loadedSound: boolean | null = null;

  applyFullSavedSettingsSnapshot(
    snapshot,
    (themePayload) => {
      appliedTheme = themePayload;
    },
    {
      onPersonaLoaded: (p) => {
        loadedPersona = p;
      },
      onSoundEnabledLoaded: (s) => {
        loadedSound = s;
      },
    }
  );

  assert(
    appliedTheme?.activeWorld === 'celestial_observatory' &&
      loadedPersona === 'Teacher' &&
      loadedSound === true,
    'applyFullSavedSettingsSnapshot dispatches cloud theme, persona, and sound settings'
  );

  const initialActivities = loadUserActivities();
  assert(Array.isArray(initialActivities), 'loadUserActivities returns array safely without window');

  const activity = logUserActivity({
    activityType: 'quiz_completed',
    title: 'Quadratic Equations Drill',
    summary: 'Scored 9/10 in practice mode',
    subject: 'Mathematics',
    topic: 'Quadratic Equations',
    deepLinkTab: 'history',
  });
  assert(
    Boolean(activity.id && activity.timestamp && activity.title === 'Quadratic Equations Drill'),
    'logUserActivity creates structured LearningTimelineEvent'
  );

  console.log(`  UI & Persistence Overhaul Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
