import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  AccessibilityPreferences,
  AccessibilitySyncState,
  CustomAccessibilityProfile,
  SupportedLocaleCode,
} from '../types/accessibility';
import {
  ACCESSIBILITY_PRESET_PROFILES,
  announceToScreenReader,
  applyAccessibilityToDocument,
  applyPresetProfileToState,
  createInitialAccessibilitySyncState,
  deleteCustomAccessibilityProfile,
  exportAccessibilityProfileBundle,
  importAccessibilityProfileBundle,
  loadAccessibilitySyncState,
  normalizeAccessibilityPreferences,
  normalizeAccessibilitySyncState,
  renameCustomAccessibilityProfile,
  saveAccessibilitySyncState,
  saveCustomAccessibilityProfile,
} from '../services/accessibilityEngine';
import {
  formatLocaleDate,
  formatLocaleNumber,
  getLocaleMeta,
  LocaleMetadata,
  sanitizeTranslationOverrides,
  translate,
  TranslationKey,
} from '../services/i18nEngine';
import { useTheme } from './ThemeContext';
import { useAuth } from './AuthContext';
import { speechEngine } from '../utils/speech';
import {
  fetchAccessibilityStateFromFirestore,
  saveAccessibilityStateToFirestore,
} from '../services/firestore';

interface AccessibilityContextValue {
  state: AccessibilitySyncState;
  preferences: AccessibilityPreferences;
  activeProfileId: string;
  customProfiles: CustomAccessibilityProfile[];
  localeMeta: LocaleMetadata;
  t: (key: TranslationKey | string, params?: Record<string, string | number>) => string;
  formatNumber: (n: number) => string;
  formatDate: (d: Date | string | number, opts?: Intl.DateTimeFormatOptions) => string;
  updatePreferences: (patch: Partial<AccessibilityPreferences>, announceMsg?: string) => void;
  setLocale: (locale: SupportedLocaleCode) => void;
  applyProfile: (profileId: string) => void;
  saveAsCustomProfile: (name: string, description?: string) => CustomAccessibilityProfile;
  renameCustomProfile: (id: string, name: string) => void;
  deleteCustomProfile: (id: string) => void;
  setTranslationOverride: (
    locale: SupportedLocaleCode,
    key: string,
    value: string
  ) => void;
  clearTranslationOverride: (locale: SupportedLocaleCode, key: string) => void;
  exportBundleJson: () => string;
  importBundleJson: (jsonText: string) => { ok: boolean; error?: string };
  resetAccessibilityDefaults: () => void;
  toggleFocusRuler: () => void;
  moveFocusRulerBy: (deltaPct: number) => void;
  announce: (msg: string, priority?: 'polite' | 'assertive') => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | undefined>(undefined);

export const AccessibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    resolvedTheme,
    setHighContrast,
    setReducedMotion,
    setAnimationStyle,
    setParticlesEnabled,
    setGlowEnabled,
    setAmbientOrbsEnabled,
    setFontFamily,
    updateTypographyConfig,
    setUiDensity,
    setAutoReadQuestions,
  } = useTheme();
  const { user } = useAuth();

  const [state, setState] = useState<AccessibilitySyncState>(() => loadAccessibilitySyncState());
  const cloudLoadedForUidRef = useRef<string | null>(null);
  const cloudSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistState = useCallback(
    (updater: (prev: AccessibilitySyncState) => AccessibilitySyncState) => {
      setState((prev) => {
        const next = saveAccessibilitySyncState(updater(prev));
        if (user?.uid && typeof navigator !== 'undefined' && navigator.onLine) {
          if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
          cloudSaveTimerRef.current = setTimeout(() => {
            saveAccessibilityStateToFirestore(user.uid, next).catch(() => {});
          }, 550);
        }
        return next;
      });
    },
    [user?.uid]
  );

  // Sync from Firestore on sign-in
  useEffect(() => {
    if (!user?.uid) {
      cloudLoadedForUidRef.current = null;
      return;
    }
    if (cloudLoadedForUidRef.current === user.uid) return;
    cloudLoadedForUidRef.current = user.uid;

    void fetchAccessibilityStateFromFirestore(user.uid).then((remote) => {
      if (!remote) return;
      const remoteNorm = normalizeAccessibilitySyncState(remote);
      setState((local) => {
        const localTime = Date.parse(local.updatedAt || '') || 0;
        const remoteTime = Date.parse(remoteNorm.updatedAt || '') || 0;
        if (remoteTime > localTime) {
          return saveAccessibilitySyncState(remoteNorm);
        }
        return local;
      });
    });
  }, [user?.uid]);

  // Hydrate server-published localization overrides non-blockingly
  useEffect(() => {
    let active = true;
    fetch('/api/v1/admin/localization/published')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.overrides || typeof data.overrides !== 'object') return;
        const cleaned = sanitizeTranslationOverrides(data.overrides);
        if (Object.keys(cleaned).length === 0) return;
        setState((prev) => {
          const merged = { ...prev.translationOverrides };
          for (const [loc, map] of Object.entries(cleaned)) {
            const code = loc as SupportedLocaleCode;
            merged[code] = { ...(map || {}), ...(merged[code] || {}) };
          }
          return { ...prev, translationOverrides: merged };
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Apply DOM styles/attributes whenever preferences or resolved light/dark theme change
  useEffect(() => {
    applyAccessibilityToDocument(state.preferences, resolvedTheme);
  }, [state.preferences, resolvedTheme]);

  // Bridge SpeechEngine calibration seamlessly
  useEffect(() => {
    const meta = getLocaleMeta(state.preferences.locale);
    speechEngine.updateSettings(
      {
        rate: state.preferences.ttsRate,
        pitch: state.preferences.ttsPitch,
        currentLanguage: meta.bcp47,
        showLiveCaptions: state.preferences.ttsHighlightSentence,
      },
      { silent: true }
    );
  }, [
    state.preferences.ttsRate,
    state.preferences.ttsPitch,
    state.preferences.locale,
    state.preferences.ttsHighlightSentence,
  ]);

  const syncBridgedThemeFields = useCallback(
    (prefs: AccessibilityPreferences, prevPrefs?: AccessibilityPreferences) => {
      if (!prevPrefs || prefs.contrastLevel !== prevPrefs.contrastLevel) {
        setHighContrast(prefs.contrastLevel !== 'standard');
      }
      if (!prevPrefs || prefs.reducedMotionOverride !== prevPrefs.reducedMotionOverride) {
        setReducedMotion(prefs.reducedMotionOverride);
        if (prefs.reducedMotionOverride) {
          setAnimationStyle('minimal');
          setParticlesEnabled(false);
          setGlowEnabled(false);
          setAmbientOrbsEnabled(false);
        }
      }
      if (!prevPrefs || prefs.dyslexiaFriendlyMode !== prevPrefs.dyslexiaFriendlyMode) {
        if (prefs.dyslexiaFriendlyMode) {
          setFontFamily('atkinson');
          updateTypographyConfig({
            letterSpacingEm: 0.035,
            lineHeight: 1.78,
            paragraphSpacingRem: 1.0,
            textAlign: 'left',
          });
        }
      }
      if (!prevPrefs || prefs.readingDensity !== prevPrefs.readingDensity) {
        setUiDensity(prefs.readingDensity === 'compact' ? 'compact' : 'comfortable');
      }
      if (!prevPrefs || prefs.ttsAutoReadQuestions !== prevPrefs.ttsAutoReadQuestions) {
        setAutoReadQuestions(prefs.ttsAutoReadQuestions);
      }
    },
    [
      setHighContrast,
      setReducedMotion,
      setAnimationStyle,
      setParticlesEnabled,
      setGlowEnabled,
      setAmbientOrbsEnabled,
      setFontFamily,
      updateTypographyConfig,
      setUiDensity,
      setAutoReadQuestions,
    ]
  );

  const updatePreferences = useCallback(
    (patch: Partial<AccessibilityPreferences>, announceMsg?: string) => {
      let nextPrefsSnapshot: AccessibilityPreferences | null = null;
      let prevPrefsSnapshot: AccessibilityPreferences | undefined;
      persistState((prev) => {
        prevPrefsSnapshot = prev.preferences;
        const merged = normalizeAccessibilityPreferences({ ...prev.preferences, ...patch });
        nextPrefsSnapshot = merged;
        return {
          ...prev,
          activeProfileId: 'custom',
          preferences: merged,
        };
      });
      if (nextPrefsSnapshot) {
        syncBridgedThemeFields(nextPrefsSnapshot, prevPrefsSnapshot);
      }
      if (announceMsg) {
        announceToScreenReader(announceMsg, 'polite');
      }
    },
    [persistState, syncBridgedThemeFields]
  );

  const setLocale = useCallback(
    (locale: SupportedLocaleCode) => {
      const meta = getLocaleMeta(locale);
      persistState((prev) => ({
        ...prev,
        preferences: normalizeAccessibilityPreferences({
          ...prev.preferences,
          locale: meta.code,
        }),
      }));
      announceToScreenReader(`Interface language switched to ${meta.englishName}`, 'polite');
    },
    [persistState]
  );

  const applyProfile = useCallback(
    (profileId: string) => {
      let nextPrefs: AccessibilityPreferences | null = null;
      persistState((prev) => {
        const next = applyPresetProfileToState(prev, profileId);
        nextPrefs = next.preferences;
        return next;
      });
      if (nextPrefs) {
        syncBridgedThemeFields(nextPrefs);
      }
      const preset = ACCESSIBILITY_PRESET_PROFILES.find((p) => p.id === profileId);
      announceToScreenReader(
        `Applied accessibility profile: ${preset?.name || profileId}`,
        'polite'
      );
    },
    [persistState, syncBridgedThemeFields]
  );

  const saveAsCustomProfile = useCallback(
    (name: string, description?: string): CustomAccessibilityProfile => {
      let createdProfile!: CustomAccessibilityProfile;
      persistState((prev) => {
        const res = saveCustomAccessibilityProfile(prev, name, description);
        createdProfile = res.created;
        return res.nextState;
      });
      announceToScreenReader(`Saved custom accessibility profile ${name}`, 'polite');
      return createdProfile;
    },
    [persistState]
  );

  const renameCustomProfile = useCallback(
    (id: string, name: string) => {
      persistState((prev) => renameCustomAccessibilityProfile(prev, id, name));
    },
    [persistState]
  );

  const deleteCustomProfile = useCallback(
    (id: string) => {
      persistState((prev) => deleteCustomAccessibilityProfile(prev, id));
      announceToScreenReader('Deleted custom accessibility profile', 'polite');
    },
    [persistState]
  );

  const setTranslationOverride = useCallback(
    (locale: SupportedLocaleCode, key: string, value: string) => {
      const trimmed = value.trim();
      persistState((prev) => {
        const currentLocaleMap = { ...(prev.translationOverrides[locale] || {}) };
        if (trimmed) {
          currentLocaleMap[key] = trimmed.slice(0, 240);
        } else {
          delete currentLocaleMap[key];
        }
        return {
          ...prev,
          translationOverrides: sanitizeTranslationOverrides({
            ...prev.translationOverrides,
            [locale]: currentLocaleMap,
          }),
        };
      });
    },
    [persistState]
  );

  const clearTranslationOverride = useCallback(
    (locale: SupportedLocaleCode, key: string) => {
      setTranslationOverride(locale, key, '');
    },
    [setTranslationOverride]
  );

  const exportBundleJson = useCallback(() => {
    return exportAccessibilityProfileBundle(state);
  }, [state]);

  const importBundleJson = useCallback(
    (jsonText: string) => {
      let outcome: { ok: boolean; error?: string } = { ok: false, error: 'Import failed.' };
      let nextPrefs: AccessibilityPreferences | null = null;
      persistState((prev) => {
        const res = importAccessibilityProfileBundle(jsonText, prev);
        if (res.ok) {
          outcome = { ok: true };
          nextPrefs = res.nextState.preferences;
          return res.nextState;
        } else {
          outcome = { ok: false, error: (res as any).error };
        }
        return prev;
      });
      if (nextPrefs) {
        syncBridgedThemeFields(nextPrefs);
        announceToScreenReader('Imported accessibility and localization bundle', 'polite');
      }
      return outcome;
    },
    [persistState, syncBridgedThemeFields]
  );

  const resetAccessibilityDefaults = useCallback(() => {
    const fresh = createInitialAccessibilitySyncState();
    persistState(() => fresh);
    syncBridgedThemeFields(fresh.preferences);
    announceToScreenReader('Accessibility settings reset to balanced defaults', 'polite');
  }, [persistState, syncBridgedThemeFields]);

  const toggleFocusRuler = useCallback(() => {
    persistState((prev) => {
      const nextEnabled = !prev.preferences.focusRulerEnabled;
      announceToScreenReader(
        nextEnabled ? 'Reading focus ruler enabled' : 'Reading focus ruler turned off',
        'polite'
      );
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          focusRulerEnabled: nextEnabled,
        },
      };
    });
  }, [persistState]);

  const moveFocusRulerBy = useCallback(
    (deltaPct: number) => {
      persistState((prev) => {
        const nextPct = Math.round(
          Math.max(12, Math.min(88, prev.preferences.focusRulerPositionPct + deltaPct))
        );
        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            focusRulerMode:
              prev.preferences.focusRulerMode === 'cursor'
                ? 'keyboard'
                : prev.preferences.focusRulerMode,
            focusRulerPositionPct: nextPct,
          },
        };
      });
    },
    [persistState]
  );

  const t = useCallback(
    (key: TranslationKey | string, params?: Record<string, string | number>) =>
      translate(state.preferences.locale, key, params, state.translationOverrides),
    [state.preferences.locale, state.translationOverrides]
  );

  const formatNumber = useCallback(
    (n: number) => formatLocaleNumber(n, state.preferences.locale),
    [state.preferences.locale]
  );

  const formatDate = useCallback(
    (d: Date | string | number, opts?: Intl.DateTimeFormatOptions) =>
      formatLocaleDate(d, state.preferences.locale, opts),
    [state.preferences.locale]
  );

  const localeMeta = getLocaleMeta(state.preferences.locale);

  return (
    <AccessibilityContext.Provider
      value={{
        state,
        preferences: state.preferences,
        activeProfileId: state.activeProfileId,
        customProfiles: state.customProfiles,
        localeMeta,
        t,
        formatNumber,
        formatDate,
        updatePreferences,
        setLocale,
        applyProfile,
        saveAsCustomProfile,
        renameCustomProfile,
        deleteCustomProfile,
        setTranslationOverride,
        clearTranslationOverride,
        exportBundleJson,
        importBundleJson,
        resetAccessibilityDefaults,
        toggleFocusRuler,
        moveFocusRulerBy,
        announce: announceToScreenReader,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
};

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within an AccessibilityProvider');
  }
  return ctx;
}
