import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  FolderPlus,
  Heart,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  FONT_CATALOG,
  resolveFontCssFamily,
  useTheme,
} from '../../context/ThemeContext';
import {
  loadFontCollections,
  loadRecentFontIds,
  loadUserTypographyPresets,
  RECOMMENDED_READABLE_FONT_IDS,
  recordRecentFontUse,
  saveFontCollections,
  saveUserTypographyPresets,
  TYPOGRAPHY_READABILITY_PRESETS,
  type TypographyReadabilityPreset,
  type TypographyRoleConfig,
} from '../../utils/fontEngine';
import type { FontCollection } from '../../types/customizationExport';
import { soundFx } from '../../utils/audio';
import { MathText } from '../ui/MathText';

interface FontLibraryStudioProps {
  onStatusMessage?: (msg: string) => void;
}

type FontFilterTab =
  | 'all'
  | 'uploaded'
  | 'favourites'
  | 'recent'
  | 'recommended'
  | string; // collectionId

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FontLibraryStudio: React.FC<FontLibraryStudioProps> = ({
  onStatusMessage,
}) => {
  const {
    fontFamily,
    setFontFamily,
    customFonts,
    importCustomFont,
    removeCustomFont,
    renameCustomFont,
    toggleFavouriteCustomFont,
    assignCustomFontCollection,
    typographyConfig,
    updateTypographyConfig,
    applyTypographyPreset,
    resetTypographyDefaults,
  } = useTheme();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filterTab, setFilterTab] = useState<FontFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const [collections, setCollections] = useState<FontCollection[]>(() =>
    loadFontCollections()
  );
  const [newCollectionName, setNewCollectionName] = useState('');
  const [builtInFavs, setBuiltInFavs] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('quizme_builtin_fav_fonts_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [recentFontIds, setRecentFontIds] = useState<string[]>(() =>
    loadRecentFontIds()
  );
  const [userPresets, setUserPresets] = useState<TypographyReadabilityPreset[]>(() =>
    loadUserTypographyPresets()
  );
  const [newPresetName, setNewPresetName] = useState('');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewTargetId, setPreviewTargetId] = useState<string>(fontFamily);

  const notify = (msg: string) => {
    setUploadNotice(msg);
    onStatusMessage?.(msg);
    setTimeout(() => setUploadNotice(null), 2500);
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    for (const file of Array.from(files)) {
      const res = await importCustomFont(file);
      if (!res.ok) {
        setUploadError(res.error || `Failed to import "${file.name}".`);
      } else if (res.font) {
        setRecentFontIds(recordRecentFontUse(res.font.id));
        setPreviewTargetId(res.font.id);
        notify(`Imported "${res.font.name}" (${res.font.format.toUpperCase()})`);
      }
    }
  };

  const toggleBuiltInFavourite = (id: string) => {
    const next = builtInFavs.includes(id)
      ? builtInFavs.filter((f) => f !== id)
      : [...builtInFavs, id];
    setBuiltInFavs(next);
    try {
      localStorage.setItem('quizme_builtin_fav_fonts_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    const item: FontCollection = {
      id: `fcol_${Date.now()}`,
      name: trimmed.slice(0, 36),
      createdAt: new Date().toISOString(),
    };
    const next = [...collections, item];
    setCollections(next);
    saveFontCollections(next);
    setNewCollectionName('');
    soundFx.playClick();
  };

  const handleDeleteCollection = (colId: string) => {
    const next = collections.filter((c) => c.id !== colId);
    setCollections(next);
    saveFontCollections(next);
    customFonts.forEach((f) => {
      if (f.collectionId === colId) assignCustomFontCollection(f.id, null);
    });
    if (filterTab === colId) setFilterTab('all');
  };

  const handleApplyToRole = (
    fontId: string,
    role: 'app' | 'headingFont' | 'questionFont' | 'answerFont' | 'notesFont' | 'exportFont'
  ) => {
    soundFx.playSelect();
    setRecentFontIds(recordRecentFontUse(fontId));
    setPreviewTargetId(fontId);
    if (role === 'app') {
      setFontFamily(fontId);
      notify('Applied as default application font.');
    } else {
      updateTypographyConfig({ [role]: fontId } as Partial<TypographyRoleConfig>);
      notify(`Applied font to ${role.replace('Font', '')}.`);
    }
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPresetName.trim();
    if (!name) return;
    const preset: TypographyReadabilityPreset = {
      id: `utp_${Date.now()}`,
      name: name.slice(0, 40),
      description: `${typographyConfig.fontSizePx}px · ${typographyConfig.lineHeight} leading`,
      appFont: fontFamily,
      isCustom: true,
      config: { ...typographyConfig },
    };
    const next = [preset, ...userPresets];
    setUserPresets(next);
    saveUserTypographyPresets(next);
    setNewPresetName('');
    notify(`Saved preset "${preset.name}".`);
  };

  const handleDeleteUserPreset = (presetId: string) => {
    const next = userPresets.filter((p) => p.id !== presetId);
    setUserPresets(next);
    saveUserTypographyPresets(next);
  };

  const unifiedFontCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const customEntries = customFonts.map((cf) => ({
      id: cf.id,
      name: cf.name,
      subtitle: `${cf.format.toUpperCase()} · ${formatBytes(cf.sizeBytes)}${
        cf.detectedFamily && cf.detectedFamily !== cf.name
          ? ` · Detected: ${cf.detectedFamily}`
          : ''
      }`,
      isCustom: true,
      isFavourite: Boolean(cf.isFavourite),
      collectionId: cf.collectionId || null,
      isRecommended: false,
      cssFamily: resolveFontCssFamily(cf.id, customFonts),
    }));

    const builtInEntries = FONT_CATALOG.map((bf) => ({
      id: bf.id,
      name: bf.name,
      subtitle: `${bf.category} · ${bf.style}`,
      isCustom: false,
      isFavourite: builtInFavs.includes(bf.id),
      collectionId: null as string | null,
      isRecommended: RECOMMENDED_READABLE_FONT_IDS.includes(bf.id),
      cssFamily: bf.cssFamily,
    }));

    const combined = [...customEntries, ...builtInEntries];
    return combined.filter((item) => {
      if (q && !item.name.toLowerCase().includes(q) && !item.subtitle.toLowerCase().includes(q)) {
        return false;
      }
      if (filterTab === 'uploaded') return item.isCustom;
      if (filterTab === 'favourites') return item.isFavourite;
      if (filterTab === 'recommended') return item.isRecommended;
      if (filterTab === 'recent') return recentFontIds.includes(item.id);
      if (filterTab !== 'all') return item.collectionId === filterTab;
      return true;
    });
  }, [customFonts, builtInFavs, searchQuery, filterTab, recentFontIds]);

  const describeFontLabel = (id?: string) => {
    if (!id || id === 'inherit') return 'Inherited from Default App Font';
    if (id === 'stix') return 'STIX Two Text (Math)';
    const builtIn = FONT_CATALOG.find((f) => f.id === id);
    if (builtIn) return builtIn.name;
    const custom = customFonts.find((cf) => cf.id === id);
    return custom ? `${custom.name} (Uploaded)` : id;
  };

  const activePreviewCss = resolveFontCssFamily(previewTargetId, customFonts);

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* Header & Importer Dropzone */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`lg:col-span-2 p-5 rounded-2xl border-2 border-dashed transition-colors flex flex-col justify-between gap-4 ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold tracking-tight flex items-center gap-2">
                <Type className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Custom Font Importer &amp; Library</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Upload TTF, OTF, WOFF, or WOFF2 font files. Embedded font family names are detected automatically and stored offline for quizzes, notes, and exports.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              multiple
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 min-h-[42px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Font File</span>
            </button>
          </div>

          {uploadError && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
          {uploadNotice && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{uploadNotice}</span>
            </div>
          )}

          {/* Usage Summary */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Default App</span>
              <span className="font-semibold truncate block">{describeFontLabel(fontFamily)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Questions</span>
              <span className="font-semibold truncate block">{describeFontLabel(typographyConfig.questionFont)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Answers</span>
              <span className="font-semibold truncate block">{describeFontLabel(typographyConfig.answerFont)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Study Notes</span>
              <span className="font-semibold truncate block">{describeFontLabel(typographyConfig.notesFont)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Exports</span>
              <span className="font-semibold truncate block">{describeFontLabel(typographyConfig.exportFont)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Scale &amp; Leading</span>
              <span className="font-semibold tabular-nums">
                {typographyConfig.fontSizePx}px · {typographyConfig.lineHeight}
              </span>
            </div>
          </div>
        </div>

        {/* Collections & Tuning Panel */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Typography Tuning
              </span>
              <button
                type="button"
                onClick={() => {
                  resetTypographyDefaults();
                  notify('Typography restored to defaults.');
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="flex justify-between text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>Size</span>
                  <span>{typographyConfig.fontSizePx}px</span>
                </span>
                <input
                  type="range"
                  min={13}
                  max={22}
                  step={1}
                  value={typographyConfig.fontSizePx}
                  onChange={(e) => updateTypographyConfig({ fontSizePx: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                />
              </label>
              <label className="space-y-1">
                <span className="flex justify-between text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>Line Height</span>
                  <span>{typographyConfig.lineHeight.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={1.3}
                  max={2.0}
                  step={0.05}
                  value={typographyConfig.lineHeight}
                  onChange={(e) => updateTypographyConfig({ lineHeight: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                />
              </label>
              <label className="space-y-1">
                <span className="flex justify-between text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>Weight</span>
                  <span>{typographyConfig.fontWeight}</span>
                </span>
                <input
                  type="range"
                  min={300}
                  max={700}
                  step={50}
                  value={typographyConfig.fontWeight}
                  onChange={(e) => updateTypographyConfig({ fontWeight: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                />
              </label>
              <label className="space-y-1">
                <span className="flex justify-between text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>Spacing</span>
                  <span>{typographyConfig.letterSpacingEm.toFixed(2)}em</span>
                </span>
                <input
                  type="range"
                  min={-0.02}
                  max={0.08}
                  step={0.005}
                  value={typographyConfig.letterSpacingEm}
                  onChange={(e) => updateTypographyConfig({ letterSpacingEm: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                />
              </label>
            </div>
          </div>

          {/* Collections creator */}
          <form onSubmit={handleCreateCollection} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              New Font Collection
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="e.g., STEM Papers, Dyslexia Safe"
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 min-h-[38px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Presets Strip */}
      <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Typography Presets</span>
          </div>
          <form onSubmit={handleSavePreset} className="flex items-center gap-2">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Save current setup as preset..."
              className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Preset</span>
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {[...userPresets, ...TYPOGRAPHY_READABILITY_PRESETS].map((preset) => (
            <div
              key={preset.id}
              className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  if (preset.isCustom) {
                    setFontFamily(preset.appFont);
                    updateTypographyConfig(preset.config);
                  } else {
                    applyTypographyPreset(preset.id);
                  }
                  notify(`Applied "${preset.name}" typography preset.`);
                }}
                className="text-xs font-semibold text-left hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
              >
                {preset.name}
              </button>
              {preset.isCustom && (
                <button
                  type="button"
                  onClick={() => handleDeleteUserPreset(preset.id)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Filter & Search + Font Library List + Multi-Context Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `All (${FONT_CATALOG.length + customFonts.length})` },
                { id: 'uploaded', label: `Uploaded (${customFonts.length})` },
                { id: 'favourites', label: 'Favourites' },
                { id: 'recent', label: 'Recently Used' },
                { id: 'recommended', label: 'Readable Picks' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer ${
                    filterTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              {collections.map((col) => (
                <div key={col.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFilterTab(col.id)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-semibold cursor-pointer ${
                      filterTab === col.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {col.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCollection(col.id)}
                    aria-label={`Delete collection ${col.name}`}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search fonts..."
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>

          {unifiedFontCards.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No fonts match the selected filter. Upload a font file or switch filters to view built-in fonts.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[480px] overflow-y-auto pr-1">
              {unifiedFontCards.map((card) => {
                const isDefault = fontFamily === card.id;
                const isPreviewing = previewTargetId === card.id;
                return (
                  <div
                    key={card.id}
                    className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                      isDefault || isPreviewing
                        ? 'border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewTargetId(card.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        {renamingId === card.id ? (
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="px-2 py-1 rounded border border-indigo-400 bg-white dark:bg-slate-800 text-xs w-full"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                renameCustomFont(card.id, renameDraft);
                                setRenamingId(null);
                              }}
                              className="px-2 py-1 rounded bg-indigo-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="text-sm font-bold truncate" style={{ fontFamily: card.cssFamily }}>
                              {card.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {card.subtitle}
                              {isDefault ? ' · Default App' : ''}
                            </div>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            card.isCustom
                              ? toggleFavouriteCustomFont(card.id)
                              : toggleBuiltInFavourite(card.id)
                          }
                          aria-label={card.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            card.isFavourite
                              ? 'text-rose-500'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${card.isFavourite ? 'fill-current' : ''}`} />
                        </button>
                        {card.isCustom && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(card.id);
                                setRenameDraft(card.name);
                              }}
                              aria-label="Rename font"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === card.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  removeCustomFont(card.id);
                                  setConfirmDeleteId(null);
                                  notify(`Deleted "${card.name}".`);
                                }}
                                className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(card.id)}
                                aria-label="Delete uploaded font"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      className="text-xs text-slate-700 dark:text-slate-300 truncate"
                      style={{ fontFamily: card.cssFamily }}
                    >
                      The quick quadratic x² + H₂O = 0123456789
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleApplyToRole(card.id, 'app')}
                        className="px-2 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold cursor-pointer"
                      >
                        Set Default
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyToRole(card.id, 'questionFont')}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Questions
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyToRole(card.id, 'answerFont')}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Answers
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyToRole(card.id, 'notesFont')}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyToRole(card.id, 'exportFont')}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Exports
                      </button>

                      {card.isCustom && collections.length > 0 && (
                        <select
                          value={card.collectionId || ''}
                          onChange={(e) =>
                            assignCustomFontCollection(card.id, e.target.value || null)
                          }
                          aria-label="Assign font to collection"
                          className="ml-auto px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px]"
                        >
                          <option value="">No collection</option>
                          {collections.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Multi-Context Font Preview */}
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Live Multi-Context Preview
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Previewing: {describeFontLabel(previewTargetId)}
            </p>
          </div>

          <div
            style={{
              fontFamily: activePreviewCss,
              fontSize: `${typographyConfig.fontSizePx}px`,
              fontWeight: typographyConfig.fontWeight,
              lineHeight: typographyConfig.lineHeight,
              letterSpacing: `${typographyConfig.letterSpacingEm}em`,
            }}
            className="space-y-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50"
          >
            <div>
              <div className="text-[11px] font-sans uppercase tracking-wider text-slate-400 mb-1">
                Quiz Question &amp; Equations
              </div>
              <p className="font-semibold">
                <MathText text="1. Calculate equilibrium [H+] when CO2 + H2O <-> H2CO3 and Ka = 4.3 * 10^-7." />
              </p>
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                A) 2.1 * 10⁻⁴ mol/L
              </div>
              <div className="px-3 py-2 rounded-lg border border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30 font-semibold">
                B) Dependent on partial pressure p(CO₂)
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-sans uppercase tracking-wider text-slate-400 mb-1">
                Study Notes &amp; Export Body
              </div>
              <p className="text-xs opacity-90">
                Le Chatelier's principle shifts equilibrium toward dissolved carbonic acid as atmospheric CO₂ pressure rises.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
