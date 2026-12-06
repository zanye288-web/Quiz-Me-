import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  Keyboard,
  Layout,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useTheme } from '../../context/ThemeContext';
import {
  ACCESSIBILITY_PRESET_PROFILES,
  INDEPENDENT_CONTRAST_PALETTES,
  clampInterfaceScale,
  computeReadingDensityTokens,
  evaluateContrastPair,
} from '../../services/accessibilityEngine';
import {
  SUPPORTED_LOCALES,
  clearRecordedFallbackKeys,
  computeLocaleCoverage,
  getCanonicalTranslationKeys,
  getRecordedFallbackKeys,
  translate,
} from '../../services/i18nEngine';
import { STT_PUNCTUATION_HINTS } from '../../services/sttHelper';
import type {
  ColorBlindPalette,
  ContrastLevel,
  FocusRulerMode,
  FocusRulerTint,
  NavigationLayoutMode,
  PreferredLandingTab,
  ReadingDensity,
  StudyMeasureWidth,
  SupportedLocaleCode,
} from '../../types/accessibility';
import { speechEngine } from '../../utils/speech';
import { soundFx } from '../../utils/audioEngine';
import {
  HOME_WIDGET_CATALOG,
  createDefaultHomeWidgetLayout,
  loadHomeWidgetLayout,
  moveHomeWidget,
  saveHomeWidgetLayout,
  toggleHomeWidgetVisibility,
  type HomeWidgetLayoutConfig,
} from '../../utils/dashboardWidgets';

type A11yCenterTab =
  | 'profiles'
  | 'contrast'
  | 'reading'
  | 'speech'
  | 'layout'
  | 'localization';

interface AccessibilityAndLocalizationCenterProps {
  onNotice?: (msg: string) => void;
}

export const AccessibilityAndLocalizationCenter: React.FC<
  AccessibilityAndLocalizationCenterProps
> = ({ onNotice }) => {
  const {
    state,
    preferences,
    activeProfileId,
    customProfiles,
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
    announce,
  } = useAccessibility();

  const { resolvedTheme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<A11yCenterTab>('profiles');

  // Custom Profile state
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileDesc, setNewProfileDesc] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [importJsonText, setImportJsonText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const bundleFileRef = useRef<HTMLInputElement | null>(null);

  // Home Widget Layout state (Phase 7 Customizable Workspace integration)
  const [widgetLayout, setWidgetLayout] = useState<HomeWidgetLayoutConfig>(() =>
    loadHomeWidgetLayout()
  );

  // Localization Management state
  const [overrideLocale, setOverrideLocale] = useState<SupportedLocaleCode>(preferences.locale);
  const canonicalKeys = useMemo(() => getCanonicalTranslationKeys(), []);
  const [selectedOverrideKey, setSelectedOverrideKey] = useState<string>(canonicalKeys[0] || 'nav.home');
  const [overrideInput, setOverrideInput] = useState<string>('');
  const [fallbackKeys, setFallbackKeys] = useState<string[]>(() => getRecordedFallbackKeys());

  const notify = (msg: string) => {
    announce(msg, 'polite');
    onNotice?.(msg);
  };

  // Independent Light & Dark Contrast Evaluation
  const lightPalette = INDEPENDENT_CONTRAST_PALETTES[preferences.contrastLevel].light;
  const darkPalette = INDEPENDENT_CONTRAST_PALETTES[preferences.contrastLevel].dark;
  const lightTextEval = useMemo(
    () => evaluateContrastPair(lightPalette.text, lightPalette.bg),
    [lightPalette]
  );
  const lightPrimaryEval = useMemo(
    () => evaluateContrastPair(lightPalette.primary, lightPalette.bg),
    [lightPalette]
  );
  const darkTextEval = useMemo(
    () => evaluateContrastPair(darkPalette.text, darkPalette.bg),
    [darkPalette]
  );
  const darkPrimaryEval = useMemo(
    () => evaluateContrastPair(darkPalette.primary, darkPalette.bg),
    [darkPalette]
  );

  const densityTokens = useMemo(
    () => computeReadingDensityTokens(preferences.readingDensity, preferences.studyMeasureWidth),
    [preferences.readingDensity, preferences.studyMeasureWidth]
  );

  const osReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const localeCoverageReports = useMemo(
    () => SUPPORTED_LOCALES.map((loc) => computeLocaleCoverage(loc.code, state.translationOverrides)),
    [state.translationOverrides]
  );

  const handleDownloadBundle = () => {
    const json = exportBundleJson();
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quizme-accessibility-bundle-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Exported accessibility & localization bundle JSON.');
    } catch {
      setImportJsonText(json);
      notify('Prepared accessibility bundle JSON below.');
    }
  };

  const handleImportBundle = (rawText: string) => {
    const res = importBundleJson(rawText);
    if (res.ok) {
      soundFx.playCorrect();
      setImportStatus('Bundle imported and applied cleanly.');
      notify('Imported custom accessibility profile bundle.');
    } else {
      soundFx.playIncorrect();
      setImportStatus(res.error || 'Could not import JSON bundle.');
    }
  };

  const handleSpeakSummary = () => {
    const activePresetName =
      ACCESSIBILITY_PRESET_PROFILES.find((p) => p.id === activeProfileId)?.name ||
      customProfiles.find((c) => c.id === activeProfileId)?.name ||
      'Custom configuration';
    const summary = `Accessibility summary. Active profile: ${activePresetName}. Language: ${localeMeta.englishName}. Contrast level: ${preferences.contrastLevel}. Interface scale: ${Math.round(
      preferences.interfaceScale * 100
    )} percent. Reading density: ${preferences.readingDensity}. Focus ruler is ${
      preferences.focusRulerEnabled ? 'enabled' : 'off'
    }. Reduced motion is ${preferences.reducedMotionOverride ? 'on' : 'automatic'}.`;
    speechEngine.speak(summary);
    announce('Reading accessibility summary aloud.', 'polite');
  };

  const updateWidgets = (next: HomeWidgetLayoutConfig) => {
    setWidgetLayout(saveHomeWidgetLayout(next));
    notify('Updated Learning Hub widget workspace layout.');
  };

  const tabItems: Array<{ id: A11yCenterTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'profiles', label: t('a11y.profiles'), icon: Sparkles },
    { id: 'contrast', label: t('a11y.contrast'), icon: Eye },
    { id: 'reading', label: t('a11y.reading'), icon: Sliders },
    { id: 'speech', label: t('a11y.speech'), icon: Headphones },
    { id: 'layout', label: t('a11y.layout'), icon: Layout },
    { id: 'localization', label: t('a11y.localization'), icon: Globe },
  ];

  return (
    <div className="space-y-5">
      {/* Overview Header Card */}
      <section
        aria-labelledby="a11y-studio-heading"
        className="p-5 rounded-3xl border shadow-2xs space-y-4"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 id="a11y-studio-heading" className="text-base sm:text-lg font-extrabold tracking-tight">
              {t('a11y.title')}
            </h2>
            <p className="text-xs max-w-3xl" style={{ color: 'var(--qm-text-secondary)' }}>
              {t('a11y.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSpeakSummary}
              className="h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{t('a11y.readAloudSummary')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                toggleFocusRuler();
              }}
              className="h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              style={
                preferences.focusRulerEnabled
                  ? {
                      backgroundColor: 'var(--qm-button)',
                      borderColor: 'var(--qm-button)',
                      color: 'var(--qm-button-ink)',
                    }
                  : {
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }
              }
            >
              <Eye className="w-3.5 h-3.5" />
              <span>
                {t('a11y.focusRuler')}: {preferences.focusRulerEnabled ? t('common.on') : t('common.off')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                resetAccessibilityDefaults();
                notify('Restored balanced accessibility defaults.');
              }}
              className="h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('a11y.resetDefaults')}</span>
            </button>
          </div>
        </div>

        {/* Live Status KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div
            className="p-3 rounded-2xl border"
            style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          >
            <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
              Theme Contrast ({resolvedTheme})
            </div>
            <div className="font-mono font-bold tabular-nums mt-0.5">
              {resolvedTheme === 'dark'
                ? `${darkTextEval.ratio}:1 (${darkTextEval.grade})`
                : `${lightTextEval.ratio}:1 (${lightTextEval.grade})`}
            </div>
          </div>

          <div
            className="p-3 rounded-2xl border"
            style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          >
            <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
              {t('a11y.interfaceScale')}
            </div>
            <div className="font-mono font-bold tabular-nums mt-0.5">
              {Math.round(preferences.interfaceScale * 100)}% · {preferences.readingDensity}
            </div>
          </div>

          <div
            className="p-3 rounded-2xl border"
            style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          >
            <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
              Language &amp; Direction
            </div>
            <div className="font-semibold mt-0.5">
              {localeMeta.nativeName} ({localeMeta.dir.toUpperCase()})
            </div>
          </div>

          <div
            className="p-3 rounded-2xl border"
            style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
          >
            <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
              Navigation Layout
            </div>
            <div className="font-semibold mt-0.5 capitalize">
              {preferences.navigationLayout.replace('_', ' ')}
            </div>
          </div>
        </div>

        {/* Sub-Navigation */}
        <div
          role="tablist"
          aria-label="Accessibility Studio Sections"
          className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t"
          style={{ borderColor: 'var(--qm-border)' }}
        >
          {tabItems.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  soundFx.playClick();
                  setActiveTab(tab.id);
                }}
                className="flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--qm-button)',
                        borderColor: 'var(--qm-button)',
                        color: 'var(--qm-button-ink)',
                      }
                    : {
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: CUSTOM ACCESSIBILITY PROFILES */}
      {activeTab === 'profiles' && (
        <div className="space-y-5">
          <div
            className="p-5 rounded-3xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">Curated Accessibility Profiles</h3>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Apply research-informed combinations of contrast, typography, focus guides, and motion safety in one click.
                </p>
              </div>
              <span className="text-xs font-mono" style={{ color: 'var(--qm-text-muted)' }}>
                6 Presets
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {ACCESSIBILITY_PRESET_PROFILES.map((preset) => {
                const isActive = activeProfileId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className="p-4 rounded-2xl border flex flex-col justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: isActive ? 'var(--qm-primary)' : 'var(--qm-border)',
                      borderWidth: isActive ? '2px' : '1px',
                    }}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--qm-primary-text)' }}>
                          {preset.category}
                        </span>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                            <Check className="w-3.5 h-3.5" />
                            <span>{t('common.active')}</span>
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-extrabold">{preset.name}</h4>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
                        {preset.tagline}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        applyProfile(preset.id);
                        notify(`Applied profile: ${preset.name}`);
                      }}
                      className="w-full h-9 rounded-xl text-xs font-bold border cursor-pointer transition-colors"
                      style={
                        isActive
                          ? {
                              backgroundColor: 'var(--qm-button)',
                              borderColor: 'var(--qm-button)',
                              color: 'var(--qm-button-ink)',
                            }
                          : {
                              backgroundColor: 'var(--qm-card)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }
                      }
                    >
                      {isActive ? t('common.active') : t('a11y.applyProfile')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* User Custom Profiles Manager + JSON Export/Import */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div
              className="lg:col-span-7 p-5 rounded-3xl border space-y-4"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <div>
                <h3 className="text-sm font-extrabold">Your Saved Custom Profiles</h3>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Save your current configuration as a reusable named profile across sessions and devices.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  aria-label="New custom profile name"
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  placeholder="Profile name (e.g. Late Night Exam)"
                  className="sm:col-span-5 h-9 px-3 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
                <input
                  type="text"
                  aria-label="New custom profile description"
                  value={newProfileDesc}
                  onChange={(e) => setNewProfileDesc(e.target.value)}
                  placeholder="Short note (optional)"
                  className="sm:col-span-4 h-9 px-3 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newProfileName.trim()) return;
                    const created = saveAsCustomProfile(newProfileName, newProfileDesc);
                    setNewProfileName('');
                    setNewProfileDesc('');
                    notify(`Saved custom profile "${created.name}".`);
                  }}
                  disabled={!newProfileName.trim()}
                  className="sm:col-span-3 h-9 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--qm-button)',
                    color: 'var(--qm-button-ink)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('a11y.saveProfile')}</span>
                </button>
              </div>

              {customProfiles.length === 0 ? (
                <div
                  className="p-4 rounded-2xl border border-dashed text-xs text-center"
                  style={{ borderColor: 'var(--qm-border)', color: 'var(--qm-text-muted)' }}
                >
                  No custom saved profiles yet. Tune your settings and save a preset above.
                </div>
              ) : (
                <div className="space-y-2">
                  {customProfiles.map((cp) => {
                    const isSelected = activeProfileId === cp.id;
                    return (
                      <div
                        key={cp.id}
                        className="p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs"
                        style={{
                          backgroundColor: 'var(--qm-surface)',
                          borderColor: isSelected ? 'var(--qm-primary)' : 'var(--qm-border)',
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          {renamingId === cp.id ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={renameText}
                                onChange={(e) => setRenameText(e.target.value)}
                                className="h-8 px-2.5 rounded-lg border text-xs"
                                style={{
                                  backgroundColor: 'var(--qm-card)',
                                  borderColor: 'var(--qm-border)',
                                  color: 'var(--qm-text)',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  renameCustomProfile(cp.id, renameText);
                                  setRenamingId(null);
                                }}
                                className="h-8 px-2.5 rounded-lg text-xs font-bold cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--qm-button)',
                                  color: 'var(--qm-button-ink)',
                                }}
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="font-bold truncate">
                                {cp.name} {isSelected ? `(${t('common.active')})` : ''}
                              </div>
                              <div className="text-[11px] truncate" style={{ color: 'var(--qm-text-muted)' }}>
                                {cp.description}
                              </div>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              applyProfile(cp.id);
                              notify(`Applied custom profile: ${cp.name}`);
                            }}
                            className="h-8 px-2.5 rounded-lg border font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--qm-card)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }}
                          >
                            Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(cp.id);
                              setRenameText(cp.name);
                            }}
                            className="h-8 px-2.5 rounded-lg border font-semibold cursor-pointer"
                            style={{
                              backgroundColor: 'var(--qm-card)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }}
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete custom profile ${cp.name}`}
                            onClick={() => deleteCustomProfile(cp.id)}
                            className="h-8 w-8 rounded-lg border flex items-center justify-center text-rose-600 cursor-pointer"
                            style={{
                              backgroundColor: 'var(--qm-card)',
                              borderColor: 'var(--qm-border)',
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              className="lg:col-span-5 p-5 rounded-3xl border space-y-3"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <h3 className="text-sm font-extrabold">Portable Accessibility &amp; Locale Bundle</h3>
              <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                Export or import your full accessibility settings, saved custom profiles, and custom translation dictionary as JSON.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBundle}
                  className="h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--qm-button)',
                    color: 'var(--qm-button-ink)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('common.export')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => bundleFileRef.current?.click()}
                  className="h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load File</span>
                </button>
                <input
                  ref={bundleFileRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    f.text().then((txt) => {
                      setImportJsonText(txt);
                      handleImportBundle(txt);
                    });
                    e.target.value = '';
                  }}
                />
              </div>

              <textarea
                rows={4}
                aria-label="Paste accessibility bundle JSON"
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder="Or paste exported bundle JSON here..."
                className="w-full p-2.5 rounded-xl border text-[11px] font-mono"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              />
              <button
                type="button"
                disabled={!importJsonText.trim()}
                onClick={() => handleImportBundle(importJsonText)}
                className="w-full h-9 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                {t('common.import')}
              </button>
              {importStatus && (
                <p className="text-xs font-semibold" style={{ color: 'var(--qm-primary-text)' }}>
                  {importStatus}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WCAG CONTRAST, COLOR SAFETY, SCALE & MOTION */}
      {activeTab === 'contrast' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div
            className="lg:col-span-7 p-5 rounded-3xl border space-y-5"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">Color Contrast &amp; Theme Independence</h3>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Light and dark palettes are calibrated independently so both exceed WCAG contrast standards.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="h-8 px-3 rounded-lg border text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                Preview {resolvedTheme === 'dark' ? 'Light' : 'Dark'} Theme
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'standard', title: 'Standard (AA)', desc: 'Balanced daylight & slate tokens' },
                  { id: 'high', title: 'High Contrast', desc: 'Sharper borders & elevated ink' },
                  { id: 'maximum', title: 'Maximum (AAA)', desc: 'Pure #000/#FFF light & dark tokens' },
                ] as Array<{ id: ContrastLevel; title: string; desc: string }>
              ).map((opt) => {
                const isSelected = preferences.contrastLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updatePreferences({ contrastLevel: opt.id }, `Contrast set to ${opt.title}`)}
                    className="p-3 rounded-2xl border text-left cursor-pointer transition-colors"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--qm-button)',
                            borderColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }
                        : {
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }
                    }
                  >
                    <div className="text-xs font-extrabold">{opt.title}</div>
                    <div className="text-[11px] opacity-85 mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* Independent Light vs Dark Measured WCAG 2.1 Calculator */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div
                className="p-3.5 rounded-2xl border space-y-2"
                style={{
                  backgroundColor: lightPalette.bg,
                  borderColor: lightPalette.border,
                  color: lightPalette.text,
                }}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>Independent Light Theme</span>
                  <span className="font-mono tabular-nums">
                    {lightTextEval.ratio}:1 · {lightTextEval.grade}
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: lightPalette.secondaryText }}>
                  Primary action contrast: {lightPrimaryEval.ratio}:1 ({lightPrimaryEval.grade})
                </div>
                <div
                  className="inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold"
                  style={{ backgroundColor: lightPalette.primary, color: lightPalette.primaryInk }}
                >
                  Sample Primary Control
                </div>
              </div>

              <div
                className="p-3.5 rounded-2xl border space-y-2"
                style={{
                  backgroundColor: darkPalette.bg,
                  borderColor: darkPalette.border,
                  color: darkPalette.text,
                }}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>Independent Dark Theme</span>
                  <span className="font-mono tabular-nums">
                    {darkTextEval.ratio}:1 · {darkTextEval.grade}
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: darkPalette.secondaryText }}>
                  Primary action contrast: {darkPrimaryEval.ratio}:1 ({darkPrimaryEval.grade})
                </div>
                <div
                  className="inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold"
                  style={{ backgroundColor: darkPalette.primary, color: darkPalette.primaryInk }}
                >
                  Sample Primary Control
                </div>
              </div>
            </div>

            {/* Color-Blind Safe & Non-Color Indicators */}
            <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="text-xs font-extrabold">Color-Vision Deficiency &amp; Non-Color Cues</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'none', label: 'Default Palette' },
                    { id: 'deuteranopia_safe', label: 'Deuteranopia Safe' },
                    { id: 'tritanopia_safe', label: 'Tritanopia Safe' },
                    { id: 'monochrome_patterns', label: 'Monochrome Safe' },
                  ] as Array<{ id: ColorBlindPalette; label: string }>
                ).map((pal) => {
                  const isSelected = preferences.colorBlindPalette === pal.id;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => updatePreferences({ colorBlindPalette: pal.id })}
                      className="h-9 px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--qm-button)',
                              borderColor: 'var(--qm-button)',
                              color: 'var(--qm-button-ink)',
                            }
                          : {
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }
                      }
                    >
                      {pal.label}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center justify-between gap-3 pt-1 text-xs cursor-pointer">
                <span>
                  <strong>Never rely on color alone:</strong> display underlines, icons, and text badges alongside active/status states
                </span>
                <input
                  type="checkbox"
                  checked={preferences.avoidColorAloneIndicators}
                  onChange={(e) => updatePreferences({ avoidColorAloneIndicators: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            </div>
          </div>

          {/* Interface Scaling & Reduced Motion */}
          <div
            className="lg:col-span-5 p-5 rounded-3xl border space-y-5"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{t('a11y.interfaceScale')}</h3>
                <span className="font-mono text-xs font-bold tabular-nums">
                  {Math.round(preferences.interfaceScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.35}
                step={0.05}
                aria-label="Interface Scale Percentage"
                value={preferences.interfaceScale}
                onChange={(e) =>
                  updatePreferences({ interfaceScale: clampInterfaceScale(Number(e.target.value)) })
                }
                className="w-full accent-indigo-600 cursor-pointer"
              />
              <div className="grid grid-cols-5 gap-1.5">
                {[0.85, 1.0, 1.1, 1.2, 1.35].map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => updatePreferences({ interfaceScale: sc })}
                    className="h-8 rounded-lg border text-[11px] font-mono font-bold cursor-pointer"
                    style={
                      Math.abs(preferences.interfaceScale - sc) < 0.02
                        ? {
                            backgroundColor: 'var(--qm-button)',
                            borderColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }
                        : {
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }
                    }
                  >
                    {Math.round(sc * 100)}%
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{t('a11y.reducedMotion')}</h3>
                <span className="text-[11px] font-mono" style={{ color: 'var(--qm-text-muted)' }}>
                  OS Setting: {osReducedMotion ? 'Reduce' : 'Standard'}
                </span>
              </div>
              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl border text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
                <span>
                  Force Reduced Motion across page transitions, particles, glows, and 3D views
                </span>
                <input
                  type="checkbox"
                  checked={preferences.reducedMotionOverride}
                  onChange={(e) =>
                    updatePreferences(
                      { reducedMotionOverride: e.target.checked },
                      e.target.checked ? 'Reduced motion enabled' : 'Reduced motion automatic'
                    )
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DYSLEXIA READING, DENSITY & FOCUS RULER */}
      {activeTab === 'reading' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div
            className="lg:col-span-6 p-5 rounded-3xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h3 className="text-sm font-extrabold">Dyslexia-Friendly Reading &amp; Density</h3>

            <div className="space-y-2.5 text-xs">
              <label
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>
                  <strong>Dyslexia-Friendly Mode:</strong> switches to Atkinson Hyperlegible / Lexend with expanded word &amp; letter spacing and left-aligned paragraphs
                </span>
                <input
                  type="checkbox"
                  checked={preferences.dyslexiaFriendlyMode}
                  onChange={(e) =>
                    updatePreferences(
                      { dyslexiaFriendlyMode: e.target.checked },
                      e.target.checked ? 'Dyslexia reading mode enabled' : 'Standard reading typography restored'
                    )
                  }
                  className="w-4 h-4 accent-indigo-600 shrink-0"
                />
              </label>

              <label
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>
                  <strong>Warm Paper Glare Reduction:</strong> applies an independent warm parchment surface tint in light mode (and warm charcoal in dark mode)
                </span>
                <input
                  type="checkbox"
                  checked={preferences.dyslexiaSoftPaperTint}
                  onChange={(e) => updatePreferences({ dyslexiaSoftPaperTint: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600 shrink-0"
                />
              </label>

              <label
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>
                  <strong>Suppress Reading Italics:</strong> renders italicized words upright with bold emphasis for clearer letter boundaries
                </span>
                <input
                  type="checkbox"
                  checked={preferences.suppressReadingItalics}
                  onChange={(e) => updatePreferences({ suppressReadingItalics: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600 shrink-0"
                />
              </label>
            </div>

            <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--qm-border)' }}>
              <div className="text-xs font-extrabold">Adjustable Reading Density</div>
              <div className="grid grid-cols-3 gap-2">
                {(['compact', 'comfortable', 'spacious'] as ReadingDensity[]).map((dens) => (
                  <button
                    key={dens}
                    type="button"
                    onClick={() => updatePreferences({ readingDensity: dens })}
                    className="h-9 rounded-xl border text-xs font-bold capitalize cursor-pointer"
                    style={
                      preferences.readingDensity === dens
                        ? {
                            backgroundColor: 'var(--qm-button)',
                            borderColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }
                        : {
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }
                    }
                  >
                    {t(`a11y.density.${dens}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-extrabold">Reading Column Width ({densityTokens.maxWidthCh})</div>
              <div className="grid grid-cols-3 gap-2">
                {(['narrow', 'balanced', 'wide'] as StudyMeasureWidth[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => updatePreferences({ studyMeasureWidth: w })}
                    className="h-9 rounded-xl border text-xs font-bold capitalize cursor-pointer"
                    style={
                      preferences.studyMeasureWidth === w
                        ? {
                            backgroundColor: 'var(--qm-button)',
                            borderColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }
                        : {
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }
                    }
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Typography Preview */}
            <div
              className="p-4 rounded-2xl border space-y-1.5"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                lineHeight: densityTokens.lineHeight,
                maxWidth: densityTokens.maxWidthCh,
              }}
            >
              <div className="text-xs font-extrabold">Live Reading Comfort Sample</div>
              <p className="text-xs">
                Mitochondrial <em>oxidative</em> phosphorylation couples electron transport to ATP synthesis, turning nutrient energy into cellular fuel with structured clarity.
              </p>
            </div>
          </div>

          {/* Global Reading Focus Ruler Controls */}
          <div
            className="lg:col-span-6 p-5 rounded-3xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">Global Reading Focus Ruler (Alt + R)</h3>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Follows your mouse pointer or locks to keyboard Up/Down steps across every quiz, note, and workspace view.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleFocusRuler}
                className="h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                style={
                  preferences.focusRulerEnabled
                    ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                    : {
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                        borderWidth: '1px',
                        color: 'var(--qm-text)',
                      }
                }
              >
                {preferences.focusRulerEnabled ? 'Turn Off' : 'Enable Ruler'}
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold">Tracking Mode</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'cursor', label: 'Pointer Follow' },
                    { id: 'keyboard', label: 'Keyboard Pinned' },
                    { id: 'band', label: 'Wide Reading Band' },
                  ] as Array<{ id: FocusRulerMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updatePreferences({ focusRulerMode: m.id })}
                    className="h-9 rounded-xl border text-xs font-bold cursor-pointer"
                    style={
                      preferences.focusRulerMode === m.id
                        ? {
                            backgroundColor: 'var(--qm-button)',
                            borderColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }
                        : {
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1.5">
                <div className="flex items-center justify-between font-semibold">
                  <span>Aperture Height</span>
                  <span className="font-mono tabular-nums">{preferences.focusRulerHeightPx}px</span>
                </div>
                <input
                  type="range"
                  min={48}
                  max={180}
                  step={4}
                  value={preferences.focusRulerHeightPx}
                  onChange={(e) => updatePreferences({ focusRulerHeightPx: Number(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex items-center justify-between font-semibold">
                  <span>Surround Dim Opacity</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(preferences.focusRulerDimOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.75}
                  step={0.05}
                  value={preferences.focusRulerDimOpacity}
                  onChange={(e) => updatePreferences({ focusRulerDimOpacity: Number(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold">Guide Strip Tint</div>
              <div className="grid grid-cols-4 gap-2">
                {(['indigo', 'amber', 'emerald', 'slate'] as FocusRulerTint[]).map((tint) => (
                  <button
                    key={tint}
                    type="button"
                    onClick={() => updatePreferences({ focusRulerTint: tint })}
                    className="h-9 rounded-xl border text-xs font-bold capitalize cursor-pointer"
                    style={
                      preferences.focusRulerTint === tint
                        ? {
                            backgroundColor: 'var(--qm-button)',
                            borderColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }
                        : {
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }
                    }
                  >
                    {tint}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: 'var(--qm-border)' }}>
              <span>Pinned Vertical Position ({preferences.focusRulerPositionPct}%)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => moveFocusRulerBy(-6)}
                  className="h-8 px-2.5 rounded-lg border font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  Move Up (Alt+Up)
                </button>
                <button
                  type="button"
                  onClick={() => moveFocusRulerBy(6)}
                  className="h-8 px-2.5 rounded-lg border font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                >
                  Move Down (Alt+Down)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SCREEN READER, KEYBOARD & SPEECH (TTS/STT) */}
      {activeTab === 'speech' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div
            className="lg:col-span-6 p-5 rounded-3xl border space-y-4 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <Keyboard className="w-4 h-4" />
                <span>Screen Reader &amp; Keyboard Optimization</span>
              </h3>
              <button
                type="button"
                onClick={() =>
                  announce('Screen reader live announcement test successful.', 'polite')
                }
                className="h-8 px-2.5 rounded-lg border font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                Test SR Announcer
              </button>
            </div>

            <label
              className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
              style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
            >
              <span>Semantic screen-reader live regions &amp; landmarks</span>
              <input
                type="checkbox"
                checked={preferences.screenReaderOptimized}
                onChange={(e) => updatePreferences({ screenReaderOptimized: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>

            <label
              className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
              style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
            >
              <span>Verbose spoken confirmations on setting &amp; navigation switches</span>
              <input
                type="checkbox"
                checked={preferences.verboseAnnouncements}
                onChange={(e) => updatePreferences({ verboseAnnouncements: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>

            <label
              className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
              style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
            >
              <span>High-visibility keyboard focus outlines across interactive controls</span>
              <input
                type="checkbox"
                checked={preferences.enhancedFocusRing}
                onChange={(e) => updatePreferences({ enhancedFocusRing: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>

            <label
              className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
              style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
            >
              <span>Show keyboard shortcut badges &amp; focus-ruler step hints</span>
              <input
                type="checkbox"
                checked={preferences.keyboardNavigationHints}
                onChange={(e) => updatePreferences({ keyboardNavigationHints: e.target.checked })}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>
          </div>

          <div
            className="lg:col-span-6 p-5 rounded-3xl border space-y-4 text-xs"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <h3 className="text-sm font-extrabold">TTS Reader &amp; STT Dictation Calibration</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <div className="flex justify-between font-semibold">
                  <span>TTS Reading Speed</span>
                  <span className="font-mono tabular-nums">{preferences.ttsRate}x</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={2.0}
                  step={0.05}
                  value={preferences.ttsRate}
                  onChange={(e) => updatePreferences({ ttsRate: Number(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex justify-between font-semibold">
                  <span>TTS Voice Pitch</span>
                  <span className="font-mono tabular-nums">{preferences.ttsPitch}</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.05}
                  value={preferences.ttsPitch}
                  onChange={(e) => updatePreferences({ ttsPitch: Number(e.target.value) })}
                  className="w-full accent-indigo-600 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className="flex items-center justify-between gap-2 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>Auto-read quiz questions</span>
                <input
                  type="checkbox"
                  checked={preferences.ttsAutoReadQuestions}
                  onChange={(e) => updatePreferences({ ttsAutoReadQuestions: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label
                className="flex items-center justify-between gap-2 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>Live sentence highlighting</span>
                <input
                  type="checkbox"
                  checked={preferences.ttsHighlightSentence}
                  onChange={(e) => updatePreferences({ ttsHighlightSentence: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label
                className="flex items-center justify-between gap-2 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>STT Auto-Punctuate commands</span>
                <input
                  type="checkbox"
                  checked={preferences.sttAutoPunctuate}
                  onChange={(e) => updatePreferences({ sttAutoPunctuate: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label
                className="flex items-center justify-between gap-2 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>STT Live interim preview</span>
                <input
                  type="checkbox"
                  checked={preferences.sttShowInterim}
                  onChange={(e) => updatePreferences({ sttShowInterim: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            </div>

            <div className="p-3 rounded-2xl border space-y-1.5" style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}>
              <div className="font-bold">Supported Spoken Dictation Commands</div>
              <div className="flex flex-wrap gap-1.5">
                {STT_PUNCTUATION_HINTS.map((h) => (
                  <span
                    key={h.spoken}
                    className="px-2 py-0.5 rounded-lg border text-[11px] font-mono"
                    style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                  >
                    &ldquo;{h.spoken}&rdquo; → {h.output.replace(/\n/g, '↵')}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: NAVIGATION & CUSTOMIZABLE LEARNING WORKSPACE */}
      {activeTab === 'layout' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div
            className="lg:col-span-6 p-5 rounded-3xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div>
              <h3 className="text-sm font-extrabold">Flexible Navigation Layout</h3>
              <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                Switch between left rail, right-handed sidebar, compact icon rail, top-bar only, or distraction-free workspace.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: 'Theme Auto' },
                  { id: 'sidebar_left', label: 'Left Sidebar' },
                  { id: 'sidebar_right', label: 'Right Sidebar' },
                  { id: 'compact_rail', label: 'Compact Icon Rail' },
                  { id: 'topbar_only', label: 'Top Bar Only' },
                  { id: 'distraction_free', label: 'Distraction-Free' },
                ] as Array<{ id: NavigationLayoutMode; label: string }>
              ).map((navOpt) => (
                <button
                  key={navOpt.id}
                  type="button"
                  onClick={() =>
                    updatePreferences(
                      { navigationLayout: navOpt.id },
                      `Navigation layout switched to ${navOpt.label}`
                    )
                  }
                  className="h-10 px-3 rounded-xl border font-bold cursor-pointer"
                  style={
                    preferences.navigationLayout === navOpt.id
                      ? {
                          backgroundColor: 'var(--qm-button)',
                          borderColor: 'var(--qm-button)',
                          color: 'var(--qm-button-ink)',
                        }
                      : {
                          backgroundColor: 'var(--qm-surface)',
                          borderColor: 'var(--qm-border)',
                          color: 'var(--qm-text)',
                        }
                  }
                >
                  {navOpt.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--qm-border)' }}>
              <label className="font-bold block">Default Landing Workspace</label>
              <select
                value={preferences.defaultLandingTab}
                onChange={(e) =>
                  updatePreferences({ defaultLandingTab: e.target.value as PreferredLandingTab })
                }
                className="w-full h-9 px-3 rounded-xl border font-semibold"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="home">Learning Hub (Home)</option>
                <option value="studio">Quiz Studio</option>
                <option value="notes">Study Workspace &amp; Notes</option>
                <option value="assistant">AI Learning Assistant</option>
                <option value="planner">Adaptive Study Planner</option>
                <option value="flashcards">Flashcard Drill</option>
              </select>
            </div>

            <div className="space-y-2">
              <label
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>Hide Floating Quizzie Companion Widget</span>
                <input
                  type="checkbox"
                  checked={preferences.hideFloatingCompanion}
                  onChange={(e) => updatePreferences({ hideFloatingCompanion: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <span>Hide Floating Exam Toolkit Dock</span>
                <input
                  type="checkbox"
                  checked={preferences.hideFloatingToolkit}
                  onChange={(e) => updatePreferences({ hideFloatingToolkit: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            </div>
          </div>

          {/* Home Widget Order & Visibility Integrator */}
          <div
            className="lg:col-span-6 p-5 rounded-3xl border space-y-4"
            style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold">Customize Learning Hub Widgets</h3>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Reorder or hide panels on your Learning Hub home dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateWidgets(createDefaultHomeWidgetLayout())}
                className="h-8 px-2.5 rounded-lg border font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                Reset Widgets
              </button>
            </div>

            <div className="space-y-2">
              {widgetLayout.order.map((wid, idx) => {
                const meta = HOME_WIDGET_CATALOG.find((w) => w.id === wid);
                if (!meta) return null;
                const isHidden = widgetLayout.hidden.includes(wid);
                return (
                  <div
                    key={wid}
                    className="p-3 rounded-2xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      opacity: isHidden ? 0.6 : 1,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{meta.label}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--qm-text-muted)' }}>
                        {meta.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={`Move ${meta.label} up`}
                        onClick={() => updateWidgets(moveHomeWidget(widgetLayout, wid, 'up'))}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-35"
                        style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === widgetLayout.order.length - 1}
                        aria-label={`Move ${meta.label} down`}
                        onClick={() => updateWidgets(moveHomeWidget(widgetLayout, wid, 'down'))}
                        className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-35"
                        style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={isHidden ? `Show ${meta.label}` : `Hide ${meta.label}`}
                        onClick={() => updateWidgets(toggleHomeWidgetVisibility(widgetLayout, wid))}
                        className="h-7 px-2 rounded-lg border font-semibold flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
                      >
                        {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{isHidden ? 'Hidden' : 'Shown'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: MULTI-LANGUAGE INTERFACE & LOCALIZATION MANAGEMENT */}
      {activeTab === 'localization' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div
              className="lg:col-span-6 p-5 rounded-3xl border space-y-4"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <div>
                <h3 className="text-sm font-extrabold">Multi-Language Interface &amp; RTL Support</h3>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Changes document language, reading direction (LTR / RTL), speech recognition locale, and number/date formatting immediately with English fallback safety.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUPPORTED_LOCALES.map((loc) => {
                  const isSelected = preferences.locale === loc.code;
                  return (
                    <button
                      key={loc.code}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        setLocale(loc.code);
                        setOverrideLocale(loc.code);
                        notify(`Language switched to ${loc.englishName}`);
                      }}
                      className="p-3 rounded-2xl border text-left cursor-pointer transition-colors"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--qm-button)',
                              borderColor: 'var(--qm-button)',
                              color: 'var(--qm-button-ink)',
                            }
                          : {
                              backgroundColor: 'var(--qm-surface)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text)',
                            }
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-sm">{loc.nativeName}</span>
                        <span className="font-mono text-[10px] uppercase">
                          {loc.bcp47} · {loc.dir}
                        </span>
                      </div>
                      <div className="text-[11px] opacity-85 mt-0.5 truncate">{loc.sampleGreeting}</div>
                    </button>
                  );
                })}
              </div>

              <div
                className="p-3.5 rounded-2xl border grid grid-cols-2 gap-3"
                style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
              >
                <div>
                  <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
                    Locale Number Format
                  </div>
                  <div className="font-mono font-bold tabular-nums mt-0.5">
                    {formatNumber(12450.75)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
                    Locale Date Format
                  </div>
                  <div className="font-semibold mt-0.5">{formatDate(new Date())}</div>
                </div>
              </div>
            </div>

            {/* Translation Coverage & Custom Glossary Overrides */}
            <div
              className="lg:col-span-6 p-5 rounded-3xl border space-y-4"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)' }}
            >
              <div>
                <h3 className="text-sm font-extrabold">Localization Coverage &amp; Custom Overrides</h3>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Audit translation coverage per locale or customize any interface label for your classroom or institution.
                </p>
              </div>

              <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--qm-border)' }}>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--qm-surface)' }}>
                      <th className="p-2.5 font-bold">Locale</th>
                      <th className="p-2.5 font-bold">Translated</th>
                      <th className="p-2.5 font-bold">Overrides</th>
                      <th className="p-2.5 font-bold">Coverage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {localeCoverageReports.map((rep) => (
                      <tr key={rep.locale} className="border-t" style={{ borderColor: 'var(--qm-border)' }}>
                        <td className="p-2.5 font-mono font-bold uppercase">{rep.locale}</td>
                        <td className="p-2.5 font-mono tabular-nums">
                          {rep.translatedKeys}/{rep.totalKeys}
                        </td>
                        <td className="p-2.5 font-mono tabular-nums">{rep.customOverriddenKeys}</td>
                        <td className="p-2.5 font-mono font-bold tabular-nums">{rep.coveragePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Custom String Override Editor */}
              <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--qm-border)' }}>
                <div className="font-bold">Custom Translation Override Editor</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Target locale for override"
                    value={overrideLocale}
                    onChange={(e) => setOverrideLocale(e.target.value as SupportedLocaleCode)}
                    className="h-9 px-2.5 rounded-xl border font-semibold"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    {SUPPORTED_LOCALES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.englishName} ({l.nativeName})
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Translation key"
                    value={selectedOverrideKey}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      setSelectedOverrideKey(nextKey);
                      setOverrideInput(
                        state.translationOverrides[overrideLocale]?.[nextKey] || ''
                      );
                    }}
                    className="h-9 px-2.5 rounded-xl border font-mono text-[11px]"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    {canonicalKeys.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
                  Active value:{' '}
                  <strong>
                    {translate(overrideLocale, selectedOverrideKey, undefined, state.translationOverrides)}
                  </strong>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="Custom translation value"
                    value={overrideInput}
                    onChange={(e) => setOverrideInput(e.target.value)}
                    placeholder="Enter custom label text..."
                    className="flex-1 h-9 px-3 rounded-xl border text-xs"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setTranslationOverride(overrideLocale, selectedOverrideKey, overrideInput);
                      notify(`Updated "${selectedOverrideKey}" for ${overrideLocale}.`);
                    }}
                    className="h-9 px-3 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearTranslationOverride(overrideLocale, selectedOverrideKey);
                      setOverrideInput('');
                      notify(`Cleared custom override for "${selectedOverrideKey}".`);
                    }}
                    className="h-9 px-3 rounded-xl border font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    Clear
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2 text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
                  <span>Fallback Audit Warnings: {fallbackKeys.length}</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecordedFallbackKeys();
                      setFallbackKeys([]);
                    }}
                    className="underline cursor-pointer"
                  >
                    Refresh / Clear Log
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
