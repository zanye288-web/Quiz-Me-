export const PERSONA_STORAGE_KEY = 'quizme_persona_v1';
export const FULL_SETTINGS_SNAPSHOT_KEY = 'quizme_full_settings_snapshot_v2';

export function buildFullSavedSettingsSnapshot(
  themePayload: Record<string, any> = {},
  extras: Record<string, any> = {}
): Record<string, any> {
  return {
    version: 2,
    themePayload,
    persona: extras.persona,
    assessmentConfig: extras.assessmentConfig,
    soundEnabled: extras.soundEnabled,
    updatedAt: new Date().toISOString(),
  };
}

export function applyFullSavedSettingsSnapshot(
  snapshot: Record<string, any> | null | undefined,
  onThemeLoaded?: (themePayload: Record<string, any>) => void,
  callbacks?: {
    onPersonaLoaded?: (p: any) => void;
    onAssessmentConfigLoaded?: (cfg: any) => void;
    onSoundEnabledLoaded?: (s: boolean) => void;
  }
): void {
  if (!snapshot || typeof snapshot !== 'object') return;
  if (snapshot.themePayload && onThemeLoaded) {
    onThemeLoaded(snapshot.themePayload);
  }
  if (snapshot.persona && callbacks?.onPersonaLoaded) {
    callbacks.onPersonaLoaded(snapshot.persona);
  }
  if (snapshot.assessmentConfig && callbacks?.onAssessmentConfigLoaded) {
    callbacks.onAssessmentConfigLoaded(snapshot.assessmentConfig);
  }
  if (typeof snapshot.soundEnabled === 'boolean' && callbacks?.onSoundEnabledLoaded) {
    callbacks.onSoundEnabledLoaded(snapshot.soundEnabled);
  }
}

export function emitSettingsMutated(..._args: any[]): void {}
export function saveLocalSettingsSnapshot(..._args: any[]): void {}
