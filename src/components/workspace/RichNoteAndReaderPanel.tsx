import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Heading1,
  Heading2,
  List,
  ListChecks,
  Quote,
  Code,
  Link2,
  Save,
  RotateCcw,
  Bookmark,
  Highlighter,
  MessageSquarePlus,
  Eye,
  Edit3,
  Ruler,
  Table2,
  ExternalLink,
  CheckCircle2,
  Trash2,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import type {
  HighlightColor,
  StudyMaterialDocument,
  StudyWorkspaceState,
} from '../../types/studyWorkspace';
import {
  addDocumentAnnotation,
  addDocumentHighlight,
  addMaterialBookmark,
  deleteDocumentAnnotation,
  discardDraftRecovery,
  getBacklinksForMaterial,
  recoverDraftToMaterial,
  removeDocumentHighlight,
  removeMaterialBookmark,
  restoreMaterialVersion,
  saveDraftRecoveryBuffer,
  toggleAnnotationResolved,
  updateReadingProgress,
  updateStudyMaterial,
} from '../../services/studyWorkspaceEngine';
import {
  extractTablesFromContent,
  isValidPublicAttributionUrl,
  markdownToRichBlocks,
} from '../../utils/documentSanitizerAndParser';
import { HIGHLIGHT_COLOR_CLASSES, SafeRichBlocksRenderer } from './SafeRichTextContent';
import { soundFx } from '../../utils/audio';

interface RichNoteAndReaderPanelProps {
  workspace: StudyWorkspaceState;
  material: StudyMaterialDocument;
  onUpdateWorkspace: (next: StudyWorkspaceState) => void;
  onOpenMaterial: (materialId: string) => void;
  onExtractTablesToMaterial?: (material: StudyMaterialDocument) => void;
}

export const RichNoteAndReaderPanel: React.FC<RichNoteAndReaderPanelProps> = ({
  workspace,
  material,
  onUpdateWorkspace,
  onOpenMaterial,
  onExtractTablesToMaterial,
}) => {
  const [mode, setMode] = useState<'read' | 'edit'>(
    material.type === 'note' ? 'edit' : 'read'
  );
  const [sidePanel, setSidePanel] = useState<
    'outline' | 'annotations' | 'bookmarks' | 'links' | 'versions'
  >('outline');

  // Editor state + crash-recovery draft sync
  const [draftTitle, setDraftTitle] = useState(material.title);
  const [draftMarkdown, setDraftMarkdown] = useState(material.contentMarkdown);
  const [draftSubject, setDraftSubject] = useState(material.subject);
  const [autosaveStatus, setAutosaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [showWikiPicker, setShowWikiPicker] = useState(false);

  // Document Reader state
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [focusRulerEnabled, setFocusRulerEnabled] = useState(false);
  const [focusBandY, setFocusBandY] = useState(220);
  const [focusBandHeight, setFocusBandHeight] = useState(84);
  const [selectedHighlightColor, setSelectedHighlightColor] = useState<HighlightColor>('amber');
  const [highlightExcerpt, setHighlightExcerpt] = useState('');
  const [annotationText, setAnnotationText] = useState('');
  const [annotationCategory, setAnnotationCategory] = useState<
    'insight' | 'question' | 'exam_tip' | 'critique'
  >('insight');
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);

  const editorRef = useRef<HTMLTextAreaElement>(null);
  const readerScrollRef = useRef<HTMLDivElement>(null);

  // Sync local editor values when switching selected material
  useEffect(() => {
    setDraftTitle(material.title);
    setDraftMarkdown(material.contentMarkdown);
    setDraftSubject(material.subject);
    setAutosaveStatus('saved');
    setMode(material.type === 'note' ? 'edit' : 'read');
    setRestoreNotice(null);
  }, [material.id]);

  // Restore scroll position when opening a document in Reader mode
  useEffect(() => {
    if (mode !== 'read') return;
    const prog = workspace.readingProgress[material.id];
    const el = readerScrollRef.current;
    if (el && prog && prog.scrollRatio > 0.02) {
      requestAnimationFrame(() => {
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (maxScroll > 0) {
          el.scrollTop = Math.round(maxScroll * prog.scrollRatio);
        }
      });
    }
  }, [material.id, mode]);

  // Crash-recovery draft check
  const pendingDraft = workspace.activeDrafts[material.id];
  const hasNewerPendingDraft =
    Boolean(pendingDraft) &&
    (pendingDraft.contentMarkdown !== material.contentMarkdown || pendingDraft.title !== material.title);

  // Debounced autosave + crash-recovery buffer write on edits
  useEffect(() => {
    if (
      draftTitle === material.title &&
      draftMarkdown === material.contentMarkdown &&
      draftSubject === material.subject
    ) {
      return;
    }

    setAutosaveStatus('dirty');
    // Immediately write crash-recovery buffer on edit
    const withBuffer = saveDraftRecoveryBuffer(workspace, {
      materialId: material.id,
      title: draftTitle,
      contentMarkdown: draftMarkdown,
      blocks: markdownToRichBlocks(draftMarkdown).blocks,
      baseVersionNumber: material.versionNumber,
    });
    onUpdateWorkspace(withBuffer);

    const timer = setTimeout(() => {
      setAutosaveStatus('saving');
      const committed = updateStudyMaterial(
        withBuffer,
        material.id,
        {
          title: draftTitle.trim() || material.title,
          subject: draftSubject.trim() || material.subject,
          contentMarkdown: draftMarkdown,
        },
        { createVersion: false }
      );
      onUpdateWorkspace(committed);
      setAutosaveStatus('saved');
    }, 900);

    return () => clearTimeout(timer);
  }, [draftTitle, draftMarkdown, draftSubject]);

  const materialHighlights = useMemo(
    () => workspace.highlights.filter((h) => h.materialId === material.id),
    [workspace.highlights, material.id]
  );
  const materialAnnotations = useMemo(
    () => workspace.annotations.filter((a) => a.materialId === material.id),
    [workspace.annotations, material.id]
  );
  const materialBookmarks = useMemo(
    () => workspace.bookmarks.filter((b) => b.materialId === material.id),
    [workspace.bookmarks, material.id]
  );
  const materialVersions = useMemo(
    () => workspace.versions.filter((v) => v.materialId === material.id),
    [workspace.versions, material.id]
  );
  const backlinks = useMemo(
    () => getBacklinksForMaterial(workspace, material.id),
    [workspace, material.id]
  );
  const linkedTargets = useMemo(
    () =>
      workspace.materials.filter(
        (m) => m.id !== material.id && material.linkedMaterialIds.includes(m.id)
      ),
    [workspace.materials, material.id, material.linkedMaterialIds]
  );

  const detectedTablesCount = useMemo(
    () => extractTablesFromContent(draftMarkdown || material.contentMarkdown, 'auto').length,
    [draftMarkdown, material.contentMarkdown]
  );

  const readingProg = workspace.readingProgress[material.id];

  const insertFormatting = (prefix: string, suffix = '', placeholder = 'text') => {
    const el = editorRef.current;
    if (!el) {
      setDraftMarkdown((prev) => `${prev}\n${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? draftMarkdown.length;
    const end = el.selectionEnd ?? draftMarkdown.length;
    const selected = draftMarkdown.slice(start, end) || placeholder;
    const updated =
      draftMarkdown.slice(0, start) + prefix + selected + suffix + draftMarkdown.slice(end);
    setDraftMarkdown(updated);
    soundFx.playSelect();
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  };

  const handleSaveSnapshot = () => {
    soundFx.playSuccess();
    const next = updateStudyMaterial(
      workspace,
      material.id,
      {
        title: draftTitle.trim() || material.title,
        subject: draftSubject.trim() || material.subject,
        contentMarkdown: draftMarkdown,
      },
      {
        createVersion: true,
        versionReason: 'manual',
        changeNote: `Saved snapshot (${markdownToRichBlocks(draftMarkdown).wordCount} words)`,
      }
    );
    onUpdateWorkspace(next);
    setAutosaveStatus('saved');
    setRestoreNotice('Milestone version snapshot saved cleanly.');
    setTimeout(() => setRestoreNotice(null), 2600);
  };

  const handleRestoreVersion = (versionId: string) => {
    soundFx.playClick();
    const res = restoreMaterialVersion(workspace, material.id, versionId);
    if (res.restored) {
      const updatedMat = res.state.materials.find((m) => m.id === material.id);
      if (updatedMat) {
        setDraftTitle(updatedMat.title);
        setDraftMarkdown(updatedMat.contentMarkdown);
      }
      onUpdateWorkspace(res.state);
      setRestoreNotice(
        'Restored selected version safely. A pre-restore safety snapshot of your prior edits was preserved.'
      );
    }
  };

  const handleReaderScroll = () => {
    const el = readerScrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const ratio = Math.min(1, Math.max(0, el.scrollTop / maxScroll));
    const pct = el.scrollHeight <= el.clientHeight ? 100 : Math.round(ratio * 100);
    const next = updateReadingProgress(workspace, material.id, {
      progressPercent: pct,
      scrollRatio: ratio,
    });
    onUpdateWorkspace(next);
  };

  const handleCaptureSelectionOrAddHighlight = () => {
    let textToHighlight = highlightExcerpt.trim();
    if (!textToHighlight && typeof window !== 'undefined') {
      const sel = window.getSelection()?.toString().trim();
      if (sel) textToHighlight = sel;
    }
    if (!textToHighlight) return;
    soundFx.playSelect();
    const res = addDocumentHighlight(workspace, {
      materialId: material.id,
      blockId: activeBlockId || undefined,
      excerpt: textToHighlight.slice(0, 220),
      startOffset: 0,
      endOffset: Math.min(220, textToHighlight.length),
      color: selectedHighlightColor,
      label: HIGHLIGHT_COLOR_CLASSES[selectedHighlightColor].label,
    });
    onUpdateWorkspace(res.state);
    setHighlightExcerpt('');
  };

  const handleAddAnnotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annotationText.trim()) return;
    soundFx.playSuccess();
    const anchor =
      highlightExcerpt.trim() ||
      (activeBlockId
        ? material.blocks.find((b) => b.id === activeBlockId)?.text.slice(0, 90)
        : '') ||
      material.title;
    const res = addDocumentAnnotation(workspace, {
      materialId: material.id,
      anchorText: anchor,
      comment: annotationText.trim(),
      category: annotationCategory,
    });
    onUpdateWorkspace(res.state);
    setAnnotationText('');
  };

  const handleAddBookmark = () => {
    const el = readerScrollRef.current;
    const maxScroll = el ? Math.max(1, el.scrollHeight - el.clientHeight) : 1;
    const pct = el ? Math.round((el.scrollTop / maxScroll) * 100) : readingProg?.progressPercent || 0;
    const activeBlock = activeBlockId
      ? material.blocks.find((b) => b.id === activeBlockId)
      : material.blocks[0];
    soundFx.playSuccess();
    const res = addMaterialBookmark(workspace, {
      materialId: material.id,
      label: bookmarkLabel.trim() || `${activeBlock?.text.slice(0, 32) || 'Bookmark'} (${pct}%)`,
      sectionId: activeBlock?.id,
      sectionTitle: activeBlock?.text.slice(0, 60),
      scrollPercent: pct,
      excerpt: activeBlock?.text.slice(0, 120),
    });
    onUpdateWorkspace(res.state);
    setBookmarkLabel('');
  };

  const handleJumpBookmark = (scrollPercent: number, sectionId?: string) => {
    soundFx.playClick();
    setMode('read');
    requestAnimationFrame(() => {
      if (sectionId) {
        const secEl = document.getElementById(`sec_${sectionId}`);
        if (secEl) {
          secEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setActiveBlockId(sectionId);
          return;
        }
      }
      const el = readerScrollRef.current;
      if (el) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTop = Math.round((maxScroll * scrollPercent) / 100);
      }
    });
  };

  const handleNavigateWikiLink = (targetTitle: string) => {
    const match = workspace.materials.find(
      (m) => m.title.toLowerCase().trim() === targetTitle.toLowerCase().trim()
    );
    if (match) {
      soundFx.playClick();
      onOpenMaterial(match.id);
    }
  };

  const handleToggleChecklistBlock = (blockId: string) => {
    const updatedBlocks = material.blocks.map((b) =>
      b.id === blockId ? { ...b, checked: !b.checked } : b
    );
    const next = updateStudyMaterial(workspace, material.id, { blocks: updatedBlocks });
    const updated = next.materials.find((m) => m.id === material.id);
    if (updated) setDraftMarkdown(updated.contentMarkdown);
    onUpdateWorkspace(next);
  };

  return (
    <div className="space-y-4">
      {/* Uncommitted Crash-Recovery Banner */}
      {hasNewerPendingDraft && pendingDraft && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Unsaved draft checkpoint found from{' '}
              {new Date(pendingDraft.savedAt).toLocaleTimeString()} before interruption.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const recovered = recoverDraftToMaterial(workspace, material.id);
                const m = recovered.materials.find((item) => item.id === material.id);
                if (m) {
                  setDraftTitle(m.title);
                  setDraftMarkdown(m.contentMarkdown);
                }
                onUpdateWorkspace(recovered);
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              Recover Draft
            </button>
            <button
              type="button"
              onClick={() => onUpdateWorkspace(discardDraftRecovery(workspace, material.id))}
              className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 font-semibold cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {restoreNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{restoreNotice}</span>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-1">
            {mode === 'edit' ? (
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                aria-label="Material Title"
                className="w-full text-lg sm:text-xl font-bold text-slate-900 dark:text-white bg-transparent border-b border-dashed border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:outline-none pb-0.5"
              />
            ) : (
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                {material.title}
              </h2>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">{material.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{material.wordCount} words (~{material.estimatedMinutes} min read)</span>
              <span aria-hidden="true">·</span>
              <span>v{material.versionNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                {autosaveStatus === 'saved'
                  ? 'Autosaved'
                  : autosaveStatus === 'saving'
                  ? 'Saving...'
                  : 'Buffering draft...'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setMode('read')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  mode === 'read'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Reader</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  mode === 'edit'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Rich Editor</span>
              </button>
            </div>

            {onExtractTablesToMaterial && detectedTablesCount > 0 && (
              <button
                type="button"
                onClick={() => onExtractTablesToMaterial(material)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-indigo-400 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
              >
                <Table2 className="w-3.5 h-3.5 text-indigo-500" />
                <span>Extract {detectedTablesCount} Table{detectedTablesCount > 1 ? 's' : ''}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Version</span>
            </button>
          </div>
        </div>

        {/* Source Attribution & Reference Strip */}
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold">Attribution:</span>
            <span>{material.attribution.author || 'Personal Workspace'}</span>
            {material.attribution.importedFilename && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px]">{material.attribution.importedFilename}</span>
              </>
            )}
            {material.attribution.citationText && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500 dark:text-slate-400">{material.attribution.citationText}</span>
              </>
            )}
          </div>
          {material.attribution.sourceUrl && isValidPublicAttributionUrl(material.attribution.sourceUrl) && (
            <a
              href={material.attribution.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
            >
              <span>Original Source</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Document/Editor (8 cols) + Inspector Sidebar (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Content Pane */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          {mode === 'edit' ? (
            <>
              {/* Rich Formatting Toolbar */}
              <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => insertFormatting('\n# ', '', 'Section Heading')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Heading 1"
                >
                  <Heading1 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('\n## ', '', 'Subheading')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Heading 2"
                >
                  <Heading2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('**', '**', 'bold concept')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Bold"
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('*', '*', 'emphasis')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Italic"
                >
                  <Italic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('\n- ', '', 'Key bullet point')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Bullet List"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('\n- [ ] ', '', 'Study objective task')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Checklist"
                >
                  <ListChecks className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('\n> ', '', 'Important definition or quote')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Blockquote"
                >
                  <Quote className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => insertFormatting('`', '`', 'formula_or_code')}
                  className="p-2 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Inline Code / Formula"
                >
                  <Code className="w-4 h-4" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowWikiPicker((p) => !p)}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Link Note [[...]]</span>
                  </button>
                  {showWikiPicker && (
                    <div className="absolute left-0 top-full mt-1 w-64 max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg z-20 p-1.5 space-y-1">
                      {workspace.materials
                        .filter((m) => m.id !== material.id)
                        .map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              insertFormatting('[[', ']]', m.title);
                              setShowWikiPicker(false);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-800 dark:text-slate-200 truncate cursor-pointer"
                          >
                            {m.title}
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  placeholder="Subject..."
                  aria-label="Material Subject"
                  className="ml-auto px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 w-36"
                />
              </div>

              <textarea
                ref={editorRef}
                value={draftMarkdown}
                onChange={(e) => setDraftMarkdown(e.target.value)}
                rows={18}
                placeholder="Write structured notes using headings (#), lists (-), checklists (- [ ]), formulas (`E = mc^2`), and note links ([[Another Note]])..."
                className="w-full flex-1 p-5 sm:p-6 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 leading-relaxed focus:outline-none resize-y min-h-[420px] font-sans"
              />
            </>
          ) : (
            <>
              {/* Document Reader Controls Bar */}
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Reading Progress Bar */}
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      Read: {readingProg?.progressPercent ?? 0}%
                    </span>
                    <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${Math.max(4, readingProg?.progressPercent ?? 0)}%` }}
                      />
                    </div>
                  </div>

                  {/* Font Scale */}
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px]">
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setFontScale(sz)}
                        className={`px-2 py-1 rounded-md font-semibold uppercase cursor-pointer ${
                          fontScale === sz
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reading Focus Ruler Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusRulerEnabled((p) => !p)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      focusRulerEnabled
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>Focus Ruler {focusRulerEnabled ? 'On' : 'Off'}</span>
                  </button>

                  {focusRulerEnabled && (
                    <div className="flex items-center gap-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setFocusBandY((y) => Math.max(40, y - 36))}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                        title="Move Focus Ruler Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFocusBandY((y) => Math.min(480, y + 36))}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                        title="Move Focus Ruler Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <select
                        aria-label="Ruler Height"
                        value={focusBandHeight}
                        onChange={(e) => setFocusBandHeight(Number(e.target.value))}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                      >
                        <option value={56}>Narrow</option>
                        <option value={84}>Medium</option>
                        <option value={128}>Wide</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Scrollable Formatted Document Reader Canvas + Optional Focus Ruler */}
              <div
                ref={readerScrollRef}
                tabIndex={focusRulerEnabled ? 0 : undefined}
                aria-label={focusRulerEnabled ? 'Document reader with focus ruler (use Up/Down arrows to move ruler)' : 'Document reader'}
                onScroll={handleReaderScroll}
                onPointerMove={(e) => {
                  if (!focusRulerEnabled || !readerScrollRef.current) return;
                  const rect = readerScrollRef.current.getBoundingClientRect();
                  const relY = e.clientY - rect.top;
                  setFocusBandY(Math.max(20, Math.min(rect.height - focusBandHeight, relY - focusBandHeight / 2)));
                }}
                onKeyDown={(e) => {
                  if (!focusRulerEnabled) return;
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setFocusBandY((y) => Math.max(20, y - 32));
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setFocusBandY((y) => Math.min(480, y + 32));
                  }
                }}
                className="relative p-6 sm:p-8 max-h-[540px] overflow-y-auto bg-white dark:bg-slate-900 focus:outline-none"
              >
                {/* Interactive Reading Focus Ruler Overlay */}
                {focusRulerEnabled && (
                  <div className="pointer-events-none sticky top-0 left-0 right-0 h-0 z-10">
                    <div
                      className="absolute left-0 right-0 bg-slate-950/35 dark:bg-slate-950/60 transition-all duration-75"
                      style={{ top: 0, height: `${focusBandY}px` }}
                    />
                    <div
                      className="absolute left-0 right-0 border-y-2 border-indigo-500/70 bg-transparent"
                      style={{ top: `${focusBandY}px`, height: `${focusBandHeight}px` }}
                    />
                    <div
                      className="absolute left-0 right-0 bg-slate-950/35 dark:bg-slate-950/60 transition-all duration-75"
                      style={{ top: `${focusBandY + focusBandHeight}px`, height: '420px' }}
                    />
                  </div>
                )}

                <SafeRichBlocksRenderer
                  blocks={material.blocks}
                  highlights={materialHighlights}
                  activeBlockId={activeBlockId}
                  fontSizeClass={
                    fontScale === 'sm' ? 'text-xs sm:text-sm' : fontScale === 'lg' ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                  }
                  onNavigateWikiLink={handleNavigateWikiLink}
                  onToggleChecklistBlock={handleToggleChecklistBlock}
                  onSelectBlockForHighlight={(block) => {
                    setActiveBlockId(block.id);
                    const sel = typeof window !== 'undefined' ? window.getSelection()?.toString().trim() : '';
                    setHighlightExcerpt((sel || block.text).slice(0, 180));
                  }}
                />
              </div>

              {/* Quick Highlight + Bookmark Capture Strip */}
              <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                <div className="flex items-center gap-1 shrink-0">
                  {(['amber', 'emerald', 'sky', 'rose', 'violet'] as HighlightColor[]).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setSelectedHighlightColor(col)}
                      className={`w-5 h-5 rounded-full ${HIGHLIGHT_COLOR_CLASSES[col].chip} cursor-pointer ${
                        selectedHighlightColor === col ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : 'opacity-75'
                      }`}
                      title={HIGHLIGHT_COLOR_CLASSES[col].label}
                    />
                  ))}
                </div>
                <input
                  type="text"
                  value={highlightExcerpt}
                  onChange={(e) => setHighlightExcerpt(e.target.value)}
                  placeholder="Select passage or click paragraph to highlight..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="button"
                  onClick={handleCaptureSelectionOrAddHighlight}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span>Highlight</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddBookmark}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bookmark className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Bookmark Position</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Right Study Inspector (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto bg-slate-50 dark:bg-slate-800/50">
            {[
              { id: 'outline', label: 'Outline' },
              { id: 'annotations', label: `Notes (${materialHighlights.length + materialAnnotations.length})` },
              { id: 'bookmarks', label: `Marks (${materialBookmarks.length})` },
              { id: 'links', label: `Links (${linkedTargets.length + backlinks.length})` },
              { id: 'versions', label: `History (${materialVersions.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSidePanel(tab.id as any)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  sidePanel === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4 overflow-y-auto max-h-[540px] flex-1 text-xs">
            {/* Outline TOC & Reading Progress */}
            {sidePanel === 'outline' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                  <span>Document Outline</span>
                  <span className="tabular-nums">{material.outline.length} sections</span>
                </div>
                {material.outline.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">
                    Add `# Heading` or `## Subheading` lines to populate navigation sections.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {material.outline.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          setMode('read');
                          setActiveBlockId(sec.id);
                          requestAnimationFrame(() => {
                            document
                              .getElementById(`sec_${sec.id}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          });
                        }}
                        style={{ paddingLeft: `${(sec.level - 1) * 12 + 10}px` }}
                        className="w-full text-left py-1.5 pr-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium truncate cursor-pointer"
                      >
                        {sec.title}
                      </button>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Reading Progress Tracker
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1.5 tabular-nums">
                    <div className="flex justify-between">
                      <span>Completion</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {readingProg?.progressPercent ?? 0}%
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>Words Read Est.</span>
                      <span>
                        {readingProg?.wordsReadEstimated ?? 0} / {material.wordCount}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateWorkspace(
                          updateReadingProgress(workspace, material.id, { progressPercent: 100 })
                        )
                      }
                      className="w-full mt-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      Mark Finished
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Highlights & Margin Annotations */}
            {sidePanel === 'annotations' && (
              <div className="space-y-4">
                <form onSubmit={handleAddAnnotation} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Add Margin Annotation
                    </span>
                    <select
                      value={annotationCategory}
                      onChange={(e) => setAnnotationCategory(e.target.value as any)}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                    >
                      <option value="insight">Insight</option>
                      <option value="question">Question</option>
                      <option value="exam_tip">Exam Tip</option>
                      <option value="critique">Critique</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={annotationText}
                    onChange={(e) => setAnnotationText(e.target.value)}
                    placeholder="Write commentary or self-explanation anchored to this passage..."
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>Save Annotation</span>
                  </button>
                </form>

                {materialHighlights.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="font-semibold uppercase tracking-wider text-[11px] text-slate-500">
                      Highlights ({materialHighlights.length})
                    </div>
                    {materialHighlights.map((hl) => (
                      <div
                        key={hl.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-start justify-between gap-2"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${HIGHLIGHT_COLOR_CLASSES[hl.color].chip}`}
                            />
                            <span className="font-semibold text-[11px] text-slate-500">
                              {hl.label || HIGHLIGHT_COLOR_CLASSES[hl.color].label}
                            </span>
                          </div>
                          <p className="text-slate-800 dark:text-slate-200 line-clamp-3">
                            “{hl.excerpt}”
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdateWorkspace(removeDocumentHighlight(workspace, hl.id))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                          title="Remove highlight"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {materialAnnotations.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="font-semibold uppercase tracking-wider text-[11px] text-slate-500">
                      Margin Notes ({materialAnnotations.length})
                    </div>
                    {materialAnnotations.map((ann) => (
                      <div
                        key={ann.id}
                        className={`p-2.5 rounded-xl border space-y-1.5 ${
                          ann.resolved
                            ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 opacity-75'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="uppercase font-semibold">{ann.category.replace('_', ' ')}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onUpdateWorkspace(toggleAnnotationResolved(workspace, ann.id))}
                              className="text-emerald-600 dark:text-emerald-400 font-semibold cursor-pointer"
                            >
                              {ann.resolved ? 'Reopen' : 'Resolve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateWorkspace(deleteDocumentAnnotation(workspace, ann.id))}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <p className="text-slate-800 dark:text-slate-100 font-medium">{ann.comment}</p>
                        <p className="text-[11px] text-slate-400 truncate">Re: {ann.anchorText}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Bookmarks */}
            {sidePanel === 'bookmarks' && (
              <div className="space-y-3">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={bookmarkLabel}
                    onChange={(e) => setBookmarkLabel(e.target.value)}
                    placeholder="Bookmark label..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddBookmark}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Pin
                  </button>
                </div>

                {materialBookmarks.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">
                    No bookmarks pinned yet. Save exact sections or scroll positions to resume later.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {materialBookmarks.map((bmk) => (
                      <div
                        key={bmk.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => handleJumpBookmark(bmk.scrollPercent, bmk.sectionId)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                            {bmk.label}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {bmk.scrollPercent}% depth · {new Date(bmk.createdAt).toLocaleDateString()}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateWorkspace(removeMaterialBookmark(workspace, bmk.id))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Bidirectional Note Linking */}
            {sidePanel === 'links' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="font-semibold uppercase tracking-wider text-[11px] text-slate-500">
                    Outgoing Links ({linkedTargets.length})
                  </div>
                  {linkedTargets.length === 0 ? (
                    <p className="text-slate-500">
                      Link another study item by typing <code>[[Material Title]]</code> in the editor.
                    </p>
                  ) : (
                    linkedTargets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onOpenMaterial(t.id)}
                        className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {t.title}
                        </span>
                        <span className="text-[11px] text-indigo-600 dark:text-indigo-400 uppercase shrink-0">
                          {t.type}
                        </span>
                      </button>
                    ))
                  )}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="font-semibold uppercase tracking-wider text-[11px] text-slate-500">
                    Incoming Backlinks ({backlinks.length})
                  </div>
                  {backlinks.length === 0 ? (
                    <p className="text-slate-500">No other notes link here yet.</p>
                  ) : (
                    backlinks.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onOpenMaterial(b.id)}
                        className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {b.title}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">Open</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Version History & Safe Restoration */}
            {sidePanel === 'versions' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold uppercase tracking-wider">
                  <span>Revision Snapshots</span>
                  <span>Pre-Restore Safe</span>
                </div>
                {materialVersions.length === 0 ? (
                  <p className="text-slate-500">Click "Save Version" to record a restore checkpoint.</p>
                ) : (
                  materialVersions.map((ver) => (
                    <div
                      key={ver.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                    >
                      <div className="flex items-center justify-between tabular-nums">
                        <span className="font-bold text-slate-900 dark:text-white">
                          v{ver.versionNumber} · {ver.reason.replace('_', ' ')}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(ver.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">{ver.changeNote}</p>
                      <button
                        type="button"
                        onClick={() => handleRestoreVersion(ver.id)}
                        className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 font-semibold inline-flex items-center gap-1 hover:bg-indigo-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Safe Restore</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
