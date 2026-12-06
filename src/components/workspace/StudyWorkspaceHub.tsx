import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderKanban,
  FileText,
  FileUp,
  Search,
  Sigma,
  Table2,
  GitFork,
  CalendarClock,
  PenTool,
  Calculator,
  Trash2,
  ArrowLeft,
  Bot,
} from 'lucide-react';
import type {
  StudyMaterialDocument,
  StudyMaterialType,
  StudyWorkspaceState,
} from '../../types/studyWorkspace';
import {
  createNotebook,
  createStudyCollection,
  createStudyMaterial,
  deleteStudyCollection,
  deleteStudyMaterial,
  importUploadedDocumentToWorkspace,
  loadStudyWorkspaceState,
  mergeStudyWorkspaceStates,
  saveStudyWorkspaceState,
  toggleMaterialInCollection,
} from '../../services/studyWorkspaceEngine';
import { extractTablesFromContent } from '../../utils/documentSanitizerAndParser';
import { useAuth } from '../../context/AuthContext';
import {
  fetchStudyWorkspaceFromFirestore,
  saveStudyWorkspaceToFirestore,
} from '../../services/firestore';
import { apiFetch } from '../../lib/apiClient';
import { RichNoteAndReaderPanel } from './RichNoteAndReaderPanel';
import { DiagramAndMathBoard } from './DiagramAndMathBoard';
import { FormulaAndTableStudio } from './FormulaAndTableStudio';
import { ConceptMapAndTimelineStudio } from './ConceptMapAndTimelineStudio';
import { SourceCompareAndVocabView } from './SourceCompareAndVocabView';
import { soundFx } from '../../utils/audio';

interface StudyWorkspaceHubProps {
  onWorkspaceMaterialCountChange?: (count: number) => void;
  onOpenAIAssistant?: () => void;
  initialMaterialId?: string | null;
  syncVersion?: number;
}

const TYPE_META: Record<StudyMaterialType, { label: string; short: string }> = {
  note: { label: 'Rich Note', short: 'Note' },
  document: { label: 'Document', short: 'Doc' },
  reading_material: { label: 'Reading Material', short: 'Reading' },
  diagram: { label: 'Diagram Board', short: 'Diagram' },
  table: { label: 'Extracted Table', short: 'Table' },
  formula_collection: { label: 'Formula Sheet', short: 'Formulas' },
  concept_map: { label: 'Concept Map', short: 'Concept Map' },
  timeline: { label: 'Timeline', short: 'Timeline' },
};

export const StudyWorkspaceHub: React.FC<StudyWorkspaceHubProps> = ({
  onWorkspaceMaterialCountChange,
  onOpenAIAssistant,
  initialMaterialId = null,
  syncVersion = 0,
}) => {
  const { user } = useAuth();
  const [workspace, setWorkspace] = useState<StudyWorkspaceState>(() =>
    loadStudyWorkspaceState()
  );
  const [activeSurface, setActiveSurface] = useState<
    'library' | 'item' | 'source_compare' | 'compare_contrast' | 'vocabulary'
  >(initialMaterialId ? 'item' : 'library');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(initialMaterialId);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string>('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mathBoardPreferred, setMathBoardPreferred] = useState<boolean>(false);

  // Create Notebook / Collection / Material Modals or Forms
  const [newNotebookTitle, setNewNotebookTitle] = useState('');
  const [newCollectionTitle, setNewCollectionTitle] = useState('');
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [uploadFilename, setUploadFilename] = useState('');
  const [uploadAuthor, setUploadAuthor] = useState('');
  const [uploadSourceUrl, setUploadSourceUrl] = useState('');
  const [uploadContent, setUploadContent] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Persist locally & sync to Firestore / backend cleanly
  const commitWorkspace = (next: StudyWorkspaceState) => {
    const saved = saveStudyWorkspaceState(next);
    setWorkspace(saved);
    onWorkspaceMaterialCountChange?.(saved.materials.length);

    if (user?.uid) {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = setTimeout(() => {
        saveStudyWorkspaceToFirestore(user.uid, saved).catch(() => {});
        apiFetch('/api/v1/study-workspace/state', {
          method: 'PUT',
          body: JSON.stringify({ state: saved }),
        }).catch(() => {});
      }, 1000);
    }
  };

  // Sync external workspace additions (e.g. newly synthesized AI study notes)
  useEffect(() => {
    if (syncVersion > 0) {
      setWorkspace(loadStudyWorkspaceState());
    }
    if (initialMaterialId) {
      setSelectedMaterialId(initialMaterialId);
      setActiveSurface('item');
    }
  }, [syncVersion, initialMaterialId]);

  // Merge cloud workspace state on sign-in
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    (async () => {
      const cloud = await fetchStudyWorkspaceFromFirestore(user.uid);
      if (cancelled || !cloud) return;
      const merged = mergeStudyWorkspaceStates(loadStudyWorkspaceState(), cloud);
      const saved = saveStudyWorkspaceState(merged);
      setWorkspace(saved);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const activeMaterial = useMemo(
    () => workspace.materials.find((m) => m.id === selectedMaterialId) || null,
    [workspace.materials, selectedMaterialId]
  );

  const filteredMaterials = useMemo(() => {
    const activeCol =
      selectedCollectionId !== 'ALL'
        ? workspace.collections.find((c) => c.id === selectedCollectionId)
        : null;
    const q = searchQuery.toLowerCase().trim();

    return workspace.materials.filter((m) => {
      if (selectedNotebookId !== 'ALL' && m.notebookId !== selectedNotebookId) return false;
      if (selectedTypeFilter !== 'ALL' && m.type !== selectedTypeFilter) return false;
      if (activeCol && !activeCol.materialIds.includes(m.id)) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [
    workspace.materials,
    workspace.collections,
    selectedNotebookId,
    selectedTypeFilter,
    selectedCollectionId,
    searchQuery,
  ]);

  const openMaterial = (id: string, preferMath = false) => {
    soundFx.playClick();
    setMathBoardPreferred(preferMath);
    setSelectedMaterialId(id);
    setActiveSurface('item');
  };

  const handleQuickCreateMaterial = (type: StudyMaterialType, asMathWhiteboard = false) => {
    soundFx.playSuccess();
    const labelMap: Record<StudyMaterialType, string> = {
      note: 'Untitled Study Note',
      document: 'Reference Document',
      reading_material: 'Guided Reading Passage',
      diagram: asMathWhiteboard ? 'Mathematical Whiteboard' : 'Diagram Drawing Board',
      table: 'Extracted Data Table',
      formula_collection: 'Formula Collection',
      concept_map: 'Concept Dependency Map',
      timeline: 'Study Timeline',
    };
    const res = createStudyMaterial(workspace, {
      type,
      title: `${labelMap[type]} (${workspace.materials.length + 1})`,
      subject:
        workspace.notebooks.find((n) => n.id === selectedNotebookId)?.subject || 'Core Academics',
      notebookId: selectedNotebookId !== 'ALL' ? selectedNotebookId : undefined,
      tags: asMathWhiteboard ? ['math-whiteboard'] : [type],
    });
    commitWorkspace(res.state);
    openMaterial(res.material.id, asMathWhiteboard);
  };

  const handleFileSelected = (file: File) => {
    setUploadError(null);
    setUploadWarnings([]);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = typeof e.target?.result === 'string' ? e.target.result : '';
      setUploadFilename(file.name);
      setUploadContent(text);
    };
    reader.onerror = () => {
      setUploadError('Could not read the selected file from disk.');
    };
    reader.readAsText(file);
  };

  const handleSubmitSafeUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadWarnings([]);

    const filename = uploadFilename.trim() || 'pasted_reading.md';
    const res = importUploadedDocumentToWorkspace(workspace, {
      filename,
      rawContent: uploadContent,
      byteSize: new Blob([uploadContent]).size,
      author: uploadAuthor.trim() || undefined,
      sourceUrl: uploadSourceUrl.trim() || undefined,
      notebookId: selectedNotebookId !== 'ALL' ? selectedNotebookId : undefined,
      materialType: 'reading_material',
    });

    if (!res.ok || !res.material) {
      soundFx.playIncorrect();
      setUploadError(res.error || 'Document failed validation.');
      return;
    }

    soundFx.playComplete();
    setUploadWarnings(res.warnings);
    commitWorkspace(res.state);
    setShowUploadPanel(false);
    setUploadFilename('');
    setUploadContent('');
    setUploadAuthor('');
    setUploadSourceUrl('');
    openMaterial(res.material.id);
  };

  const handleExtractTablesFromMaterial = (sourceMat: StudyMaterialDocument) => {
    const tables = extractTablesFromContent(sourceMat.contentMarkdown, 'auto');
    if (tables.length === 0) return;
    soundFx.playSuccess();
    const res = createStudyMaterial(workspace, {
      type: 'table',
      title: `${sourceMat.title} — Extracted Table`,
      subject: sourceMat.subject,
      notebookId: sourceMat.notebookId,
      tableData: { ...tables[0], sourceMaterialId: sourceMat.id },
      attribution: {
        ...sourceMat.attribution,
        sourceTitle: `${sourceMat.title} (Extracted Table)`,
      },
    });
    commitWorkspace(res.state);
    openMaterial(res.material.id);
  };

  return (
    <div className="space-y-5">
      {/* Unified Study Workspace Command Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <FolderKanban className="w-4 h-4" />
              <span>Unified Study Material Workspace</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="tabular-nums text-slate-600 dark:text-slate-300">
                {workspace.materials.length} Materials · {workspace.collections.length} Collections
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Notebooks, Document Reader, Whiteboards &amp; Study Collections
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'library', label: 'Materials & Collections' },
              { id: 'source_compare', label: 'Source Comparison' },
              { id: 'compare_contrast', label: 'Compare & Contrast' },
              { id: 'vocabulary', label: `Vocabulary (${workspace.vocabulary.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSurface(tab.id as any)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  activeSurface === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowUploadPanel((p) => !p)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Import Document</span>
            </button>
            {onOpenAIAssistant && (
              <button
                type="button"
                onClick={onOpenAIAssistant}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>AI Assistant</span>
              </button>
            )}
          </div>
        </div>

        {/* 1-Click Creation Bar for All 8 Content Types + Math Whiteboard */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
            Create:
          </span>
          <button
            type="button"
            onClick={() => handleQuickCreateMaterial('note')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-500" />
            <span>Rich Note</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickCreateMaterial('formula_collection')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Sigma className="w-3.5 h-3.5 text-emerald-500" />
            <span>Formula Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickCreateMaterial('diagram', false)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <PenTool className="w-3.5 h-3.5 text-sky-500" />
            <span>Diagram Board</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickCreateMaterial('diagram', true)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Calculator className="w-3.5 h-3.5 text-violet-500" />
            <span>Math Whiteboard</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickCreateMaterial('table')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Table2 className="w-3.5 h-3.5 text-amber-500" />
            <span>Table / Extractor</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickCreateMaterial('concept_map')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <GitFork className="w-3.5 h-3.5 text-indigo-500" />
            <span>Concept Map</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickCreateMaterial('timeline')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5 text-rose-500" />
            <span>Timeline</span>
          </button>
        </div>
      </div>

      {/* Safe Document Importer Drawer */}
      {showUploadPanel && (
        <form
          onSubmit={handleSubmitSafeUpload}
          className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Safe Document Reader Import (.txt, .md, .csv, .tsv, .json, sanitized .html)
              </h3>
              <p className="text-slate-500 dark:text-slate-400">
                Files are sanitized automatically, executable payloads are rejected, and original references &amp; tables are preserved.
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.markdown,.csv,.tsv,.json,.html,.htm"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelected(f);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Choose Local File
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={uploadFilename}
              onChange={(e) => setUploadFilename(e.target.value)}
              placeholder="Filename (e.g., cell_biology.md)"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              value={uploadAuthor}
              onChange={(e) => setUploadAuthor(e.target.value)}
              placeholder="Author / Textbook Attribution (optional)"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="url"
              value={uploadSourceUrl}
              onChange={(e) => setUploadSourceUrl(e.target.value)}
              placeholder="Reference URL https://... (optional)"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <textarea
            rows={5}
            value={uploadContent}
            onChange={(e) => setUploadContent(e.target.value)}
            placeholder="Or paste raw Markdown, CSV, plain text, or HTML article content..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            required
          />

          {uploadError && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
              {uploadError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowUploadPanel(false)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              Validate &amp; Open in Reader
            </button>
          </div>
        </form>
      )}

      {uploadWarnings.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          Safety sanitizer notes: {uploadWarnings.join(' · ')}
        </div>
      )}

      {/* Active Surface Router */}
      {activeSurface === 'item' && activeMaterial ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveSurface('library')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Study Library</span>
            </button>

            {/* Quick assign to Collection */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Collections:</span>
              {workspace.collections.map((col) => {
                const inCol = col.materialIds.includes(activeMaterial.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() =>
                      commitWorkspace(toggleMaterialInCollection(workspace, col.id, activeMaterial.id))
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      inCol
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {inCol ? '✓ ' : '+ '}
                    {col.title}
                  </button>
                );
              })}
            </div>
          </div>

          {(activeMaterial.type === 'note' ||
            activeMaterial.type === 'document' ||
            activeMaterial.type === 'reading_material') && (
            <RichNoteAndReaderPanel
              workspace={workspace}
              material={activeMaterial}
              onUpdateWorkspace={commitWorkspace}
              onOpenMaterial={(id) => openMaterial(id)}
              onExtractTablesToMaterial={handleExtractTablesFromMaterial}
            />
          )}

          {activeMaterial.type === 'diagram' && (
            <DiagramAndMathBoard
              workspace={workspace}
              material={activeMaterial}
              onUpdateWorkspace={commitWorkspace}
              initialBoardMode={
                mathBoardPreferred || activeMaterial.tags.includes('math-whiteboard')
                  ? 'math_whiteboard'
                  : 'diagram'
              }
            />
          )}

          {(activeMaterial.type === 'formula_collection' || activeMaterial.type === 'table') && (
            <FormulaAndTableStudio
              workspace={workspace}
              material={activeMaterial}
              onUpdateWorkspace={commitWorkspace}
              onOpenMaterial={(id) => openMaterial(id)}
            />
          )}

          {(activeMaterial.type === 'concept_map' || activeMaterial.type === 'timeline') && (
            <ConceptMapAndTimelineStudio
              workspace={workspace}
              material={activeMaterial}
              onUpdateWorkspace={commitWorkspace}
              onOpenMaterial={(id) => openMaterial(id)}
            />
          )}
        </div>
      ) : activeSurface === 'source_compare' ||
        activeSurface === 'compare_contrast' ||
        activeSurface === 'vocabulary' ? (
        <SourceCompareAndVocabView
          workspace={workspace}
          mode={activeSurface}
          onUpdateWorkspace={commitWorkspace}
        />
      ) : (
        /* Library, Notebooks & Collections View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Rail: Notebooks & Study Collections */}
          <div className="lg:col-span-4 space-y-4">
            {/* Notebooks Organizer */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
              <div className="font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Notebooks</span>
                <span className="tabular-nums">{workspace.notebooks.length}</span>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedNotebookId('ALL')}
                  className={`w-full text-left px-3 py-2 rounded-xl font-semibold flex justify-between cursor-pointer ${
                    selectedNotebookId === 'ALL'
                      ? 'bg-indigo-600 text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>All Notebooks</span>
                  <span className="tabular-nums">{workspace.materials.length}</span>
                </button>
                {workspace.notebooks.map((nb) => {
                  const count = workspace.materials.filter((m) => m.notebookId === nb.id).length;
                  return (
                    <button
                      key={nb.id}
                      type="button"
                      onClick={() => setSelectedNotebookId(nb.id)}
                      className={`w-full text-left px-3 py-2 rounded-xl font-semibold flex justify-between cursor-pointer ${
                        selectedNotebookId === nb.id
                          ? 'bg-indigo-600 text-white'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span className="truncate">{nb.title}</span>
                      <span className="tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  type="text"
                  value={newNotebookTitle}
                  onChange={(e) => setNewNotebookTitle(e.target.value)}
                  placeholder="New notebook title..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newNotebookTitle.trim()) return;
                    const res = createNotebook(workspace, {
                      title: newNotebookTitle,
                      subject: 'Core Academics',
                    });
                    commitWorkspace(res.state);
                    setNewNotebookTitle('');
                    setSelectedNotebookId(res.notebook.id);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Study Material Collections */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
              <div className="font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Study Collections</span>
                <span className="tabular-nums">{workspace.collections.length}</span>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId('ALL')}
                  className={`w-full text-left px-3 py-2 rounded-xl font-semibold cursor-pointer ${
                    selectedCollectionId === 'ALL'
                      ? 'bg-emerald-600 text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  All Material Collections
                </button>
                {workspace.collections.map((col) => (
                  <div
                    key={col.id}
                    className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2 ${
                      selectedCollectionId === col.id
                        ? 'bg-emerald-600 text-white'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCollectionId(col.id)}
                      className="flex-1 text-left font-semibold truncate cursor-pointer"
                    >
                      {col.title} ({col.materialIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedCollectionId === col.id) setSelectedCollectionId('ALL');
                        commitWorkspace(deleteStudyCollection(workspace, col.id));
                      }}
                      className="opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  type="text"
                  value={newCollectionTitle}
                  onChange={(e) => setNewCollectionTitle(e.target.value)}
                  placeholder="New study collection..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCollectionTitle.trim()) return;
                    const res = createStudyCollection(workspace, {
                      title: newCollectionTitle,
                      materialIds: workspace.materials.slice(0, 1).map((m) => m.id),
                    });
                    commitWorkspace(res.state);
                    setNewCollectionTitle('');
                    setSelectedCollectionId(res.collection.id);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </div>
          </div>

          {/* Right Pane: Filter + Unified Materials Grid */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search study notes, documents, formulas, maps..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <select
                value={selectedTypeFilter}
                onChange={(e) => setSelectedTypeFilter(e.target.value)}
                aria-label="Filter by material type"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="ALL">All Material Types</option>
                {Object.entries(TYPE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMaterials.map((mat) => {
                const prog = workspace.readingProgress[mat.id];
                const bmkCount = workspace.bookmarks.filter((b) => b.materialId === mat.id).length;
                const hasDraft = Boolean(workspace.activeDrafts[mat.id]);
                return (
                  <div
                    key={mat.id}
                    onClick={() => openMaterial(mat.id)}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] tabular-nums">
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                          {TYPE_META[mat.type]?.label || mat.type} · {mat.subject}
                        </span>
                        <span className="text-slate-400">v{mat.versionNumber}</span>
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">
                        {mat.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {mat.summary}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <div className="flex items-center gap-2">
                        <span>{mat.wordCount} words</span>
                        {prog && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              {prog.progressPercent}% read
                            </span>
                          </>
                        )}
                        {bmkCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{bmkCount} bookmark{bmkCount > 1 ? 's' : ''}</span>
                          </>
                        )}
                        {hasDraft && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-600 font-semibold">Draft saved</span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          commitWorkspace(deleteStudyMaterial(workspace, mat.id));
                        }}
                        className="p-1 rounded hover:text-rose-600 cursor-pointer"
                        title="Delete Material"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
