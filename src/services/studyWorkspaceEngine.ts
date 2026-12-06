import type { IntelligentNote } from '../types/learningSystem';
import type {
  CompareContrastMatrix,
  DocumentAnnotation,
  DocumentHighlight,
  MaterialBookmark,
  MaterialVersionSnapshot,
  ReadingProgressRecord,
  RichTextBlock,
  StudyCollection,
  StudyDraftRecoveryRecord,
  StudyMaterialDocument,
  StudyMaterialType,
  StudyNotebook,
  StudyWorkspaceState,
  VocabularyEntry,
} from '../types/studyWorkspace';
import {
  computeSimpleContentChecksum,
  extractWikiLinks,
  markdownToRichBlocks,
  richBlocksToMarkdown,
  validateAndSanitizeUploadedDocument,
} from '../utils/documentSanitizerAndParser';

export const STUDY_WORKSPACE_STORAGE_KEY = 'quizme_study_workspace_v1';
export const STUDY_WORKSPACE_DRAFTS_KEY = 'quizme_study_workspace_drafts_v1';
const LEGACY_INTELLIGENT_NOTES_KEY = 'quizme_intelligent_notes_library';

const MAX_VERSIONS_PER_MATERIAL = 30;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultStudyWorkspaceState(): StudyWorkspaceState {
  const now = new Date().toISOString();
  const defaultNotebook: StudyNotebook = {
    id: 'nb_general_study',
    title: 'General Study Notebook',
    subject: 'Core Academics',
    description: 'Primary organized notebook for lecture notes, documents, formulas, and visual maps.',
    accentColor: 'indigo',
    createdAt: now,
    updatedAt: now,
  };

  const welcomeMarkdown = [
    '# Welcome to Your Study Workspace',
    '',
    'Use this unified workspace to author **rich-text notes**, upload and annotate reading documents safely, build [[Concept Map Foundations|concept maps]] and formulas, and organize study collections.',
    '',
    '## Quick Study Workflow',
    '',
    '- [ ] Highlight key definitions and formulas while reading',
    '- [ ] Pin bookmarks to resume sections instantly',
    '- [ ] Link related materials using double brackets like [[Essential Physics Formula Sheet]]',
    '- [ ] Save milestone versions before major revisions',
    '',
    '> Reliable persistence: your edits autosave locally, recover after unexpected interruptions, and maintain reversible version snapshots.',
  ].join('\n');

  const parsedWelcome = markdownToRichBlocks(welcomeMarkdown);
  const starterNote: StudyMaterialDocument = {
    id: 'mat_welcome_guide',
    type: 'note',
    title: 'Study Workspace Quickstart & Methodology',
    subject: 'Study Skills',
    notebookId: defaultNotebook.id,
    tags: ['guide', 'active-recall'],
    summary: 'Overview of notebooks, rich notes, reading progress, highlights, bookmarks, and version recovery.',
    contentMarkdown: welcomeMarkdown,
    blocks: parsedWelcome.blocks,
    outline: parsedWelcome.outline,
    attribution: {
      sourceType: 'authored',
      sourceTitle: 'Study Workspace Quickstart & Methodology',
      author: 'Personal Study Notebook',
      citationText: 'Authored in Quiz Me! Study Workspace',
      contentChecksum: computeSimpleContentChecksum(welcomeMarkdown),
    },
    linkedMaterialIds: [],
    wikiLinkTargets: extractWikiLinks(welcomeMarkdown),
    isPinned: true,
    isFavorite: false,
    wordCount: parsedWelcome.wordCount,
    estimatedMinutes: parsedWelcome.estimatedMinutes,
    versionNumber: 1,
    createdAt: now,
    updatedAt: now,
  };

  const defaultFormulaCollection: StudyMaterialDocument = {
    id: 'mat_starter_formulas',
    type: 'formula_collection',
    title: 'Essential Physics Formula Sheet',
    subject: 'Physics',
    notebookId: defaultNotebook.id,
    tags: ['kinematics', 'mechanics', 'formulas'],
    summary: 'Core kinematics and dynamics relationships with variable definitions and SI units.',
    contentMarkdown: '# Essential Physics Formula Sheet\n\nCore mechanics equations for rapid revision.',
    blocks: markdownToRichBlocks('# Essential Physics Formula Sheet\n\nCore mechanics equations for rapid revision.').blocks,
    outline: [{ id: 'f_h1', level: 1, title: 'Essential Physics Formula Sheet', blockIndex: 0 }],
    attribution: {
      sourceType: 'authored',
      sourceTitle: 'Essential Physics Formula Sheet',
      author: 'Personal Formula Notebook',
    },
    linkedMaterialIds: ['mat_welcome_guide'],
    wikiLinkTargets: [],
    formulas: [
      {
        id: 'frm_newton2',
        name: "Newton's Second Law of Motion",
        expression: 'F = m * a',
        subject: 'Physics',
        description: 'Net resultant force equals mass multiplied by linear acceleration.',
        conditions: 'Valid when mass m remains constant.',
        variables: [
          { symbol: 'F', meaning: 'Net force', unit: 'N' },
          { symbol: 'm', meaning: 'Mass of object', unit: 'kg' },
          { symbol: 'a', meaning: 'Acceleration', unit: 'm/s^2' },
        ],
      },
      {
        id: 'frm_kinetic',
        name: 'Translational Kinetic Energy',
        expression: 'E_k = (1/2) * m * v^2',
        subject: 'Physics',
        description: 'Energy possessed by a moving body due to its velocity.',
        variables: [
          { symbol: 'E_k', meaning: 'Kinetic energy', unit: 'J' },
          { symbol: 'm', meaning: 'Mass', unit: 'kg' },
          { symbol: 'v', meaning: 'Speed', unit: 'm/s' },
        ],
      },
    ],
    isPinned: false,
    isFavorite: false,
    wordCount: 18,
    estimatedMinutes: 1,
    versionNumber: 1,
    createdAt: now,
    updatedAt: now,
  };

  const starterCollection: StudyCollection = {
    id: 'col_starter_pack',
    title: 'Starter Revision Pack',
    description: 'Core workspace study notes and essential reference sheets.',
    subject: 'Core Academics',
    materialIds: [starterNote.id, defaultFormulaCollection.id],
    targetExamOrGoal: 'Foundation Readiness',
    createdAt: now,
    updatedAt: now,
  };

  return {
    version: 1,
    notebooks: [defaultNotebook],
    materials: [starterNote, defaultFormulaCollection],
    collections: [starterCollection],
    versions: [
      {
        id: makeId('ver'),
        materialId: starterNote.id,
        versionNumber: 1,
        title: starterNote.title,
        summary: starterNote.summary,
        contentMarkdown: starterNote.contentMarkdown,
        blocks: starterNote.blocks,
        reason: 'import',
        changeNote: 'Initial workspace starter note',
        createdAt: now,
      },
    ],
    highlights: [],
    annotations: [],
    bookmarks: [],
    readingProgress: {},
    vocabulary: [
      {
        id: 'voc_metacognition',
        term: 'Metacognition',
        subject: 'Study Skills',
        partOfSpeech: 'noun',
        definition: 'Awareness and understanding of one’s own thought processes and recall accuracy.',
        exampleSentence: 'Checking calibration between confidence and test results strengthens metacognition.',
        masteryLevel: 'learning',
        reviewCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
    comparisons: [],
    activeDrafts: {},
    lastSavedAt: now,
  };
}

export function intelligentNoteToStudyMaterial(
  note: IntelligentNote,
  notebookId = 'nb_general_study'
): StudyMaterialDocument {
  const sections: string[] = [
    `# ${note.title}`,
    '',
    note.topicIntroduction,
    '',
    '## Key Concepts',
    ...note.keyConcepts.flatMap((kc) => [`### ${kc.title}`, kc.explanation, '']),
    '## Detailed Explanation',
    ...note.detailedExplanation.map((p, idx) => `${idx + 1}. ${p}`),
    '',
    '## Common Mistakes & Corrections',
    ...note.commonMistakes.map(
      (cm) => `- **Mistake:** ${cm.mistake} — *Correction:* ${cm.correction}`
    ),
    '',
    '## Quick Revision',
    ...note.quickRevision.map((qr) => `- ${qr}`),
  ];

  const markdown = sections.join('\n');
  const parsed = markdownToRichBlocks(markdown);

  return {
    id: `ai_${note.id}`,
    type: 'note',
    title: note.title,
    subject: note.subject || 'General Studies',
    notebookId,
    tags: Array.from(new Set([...(note.tags || []), note.topic].filter(Boolean))),
    summary: note.topicIntroduction,
    contentMarkdown: markdown,
    blocks: parsed.blocks,
    outline: parsed.outline,
    attribution: {
      sourceType: 'ai_generated',
      sourceTitle: note.title,
      author: 'AI Study Notes Synthesis',
      citationText: `Topic: ${note.topic} (${note.subject})`,
      contentChecksum: computeSimpleContentChecksum(markdown),
    },
    linkedMaterialIds: [],
    wikiLinkTargets: extractWikiLinks(markdown),
    isPinned: false,
    isFavorite: false,
    wordCount: parsed.wordCount,
    estimatedMinutes: parsed.estimatedMinutes,
    versionNumber: 1,
    createdAt: note.createdAt || new Date().toISOString(),
    updatedAt: note.updatedAt || new Date().toISOString(),
  };
}

function getDefaultStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

export function loadStudyWorkspaceState(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getDefaultStorage()
): StudyWorkspaceState {
  if (!storage) return createDefaultStudyWorkspaceState();

  let state: StudyWorkspaceState | null = null;
  try {
    const raw = storage.getItem(STUDY_WORKSPACE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudyWorkspaceState;
      if (parsed && Array.isArray(parsed.materials) && Array.isArray(parsed.notebooks)) {
        state = {
          ...createDefaultStudyWorkspaceState(),
          ...parsed,
          version: typeof parsed.version === 'number' ? parsed.version : 1,
        };
      }
    }
  } catch {
    state = null;
  }

  if (!state) {
    state = createDefaultStudyWorkspaceState();
  }

  // Merge crash-recovery draft buffer if newer/unflushed
  try {
    const draftRaw = storage.getItem(STUDY_WORKSPACE_DRAFTS_KEY);
    if (draftRaw) {
      const parsedDrafts = JSON.parse(draftRaw) as Record<string, StudyDraftRecoveryRecord>;
      if (parsedDrafts && typeof parsedDrafts === 'object') {
        state = {
          ...state,
          activeDrafts: { ...parsedDrafts, ...(state.activeDrafts || {}) },
        };
      }
    }
  } catch {
    // ignore malformed draft buffer
  }

  // Auto-sync any saved IntelligentNotes not yet mirrored into the unified Study Workspace
  try {
    const legacyNotesRaw = storage.getItem(LEGACY_INTELLIGENT_NOTES_KEY);
    if (legacyNotesRaw) {
      const legacyNotes = JSON.parse(legacyNotesRaw) as IntelligentNote[];
      if (Array.isArray(legacyNotes)) {
        const existingIds = new Set(state.materials.map((m) => m.id));
        const defaultNb = state.notebooks[0]?.id || 'nb_general_study';
        const imported: StudyMaterialDocument[] = [];
        for (const n of legacyNotes) {
          if (n && n.id && !n.id.startsWith('seed_note_') && !existingIds.has(`ai_${n.id}`)) {
            imported.push(intelligentNoteToStudyMaterial(n, defaultNb));
          }
        }
        if (imported.length > 0) {
          state = {
            ...state,
            materials: [...imported, ...state.materials],
          };
        }
      }
    }
  } catch {
    // ignore legacy notes read errors
  }

  return state;
}

export function saveStudyWorkspaceState(
  state: StudyWorkspaceState,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage()
): StudyWorkspaceState {
  const updated: StudyWorkspaceState = {
    ...state,
    version: typeof state.version === 'number' ? state.version : 1,
    lastSavedAt: new Date().toISOString(),
  };
  if (storage) {
    try {
      storage.setItem(STUDY_WORKSPACE_STORAGE_KEY, JSON.stringify(updated));
      storage.setItem(STUDY_WORKSPACE_DRAFTS_KEY, JSON.stringify(updated.activeDrafts || {}));
    } catch (err) {
      console.warn('[StudyWorkspace] Storage quota notice:', err);
    }
  }
  return updated;
}

export function createNotebook(
  state: StudyWorkspaceState,
  input: {
    title: string;
    subject: string;
    description?: string;
    accentColor?: StudyNotebook['accentColor'];
  }
): { state: StudyWorkspaceState; notebook: StudyNotebook } {
  const now = new Date().toISOString();
  const notebook: StudyNotebook = {
    id: makeId('nb'),
    title: input.title.trim() || 'Untitled Notebook',
    subject: input.subject.trim() || 'General Studies',
    description: input.description?.trim() || '',
    accentColor: input.accentColor || 'indigo',
    createdAt: now,
    updatedAt: now,
  };
  return {
    notebook,
    state: {
      ...state,
      notebooks: [...state.notebooks, notebook],
      lastSavedAt: now,
    },
  };
}

export function resolveLinkedIdsFromContent(
  materials: StudyMaterialDocument[],
  selfId: string,
  wikiTargets: string[],
  explicitIds: string[] = []
): string[] {
  const resolved = new Set<string>(explicitIds.filter((id) => id !== selfId));
  for (const target of wikiTargets) {
    const normalized = target.toLowerCase().trim();
    const matched = materials.find(
      (m) => m.id !== selfId && m.title.toLowerCase().trim() === normalized
    );
    if (matched) resolved.add(matched.id);
  }
  return Array.from(resolved);
}

export function createStudyMaterial(
  state: StudyWorkspaceState,
  input: {
    type: StudyMaterialType;
    title: string;
    subject?: string;
    notebookId?: string;
    summary?: string;
    contentMarkdown?: string;
    blocks?: RichTextBlock[];
    tags?: string[];
    attribution?: Partial<StudyMaterialDocument['attribution']>;
    formulas?: StudyMaterialDocument['formulas'];
    tableData?: StudyMaterialDocument['tableData'];
    conceptMap?: StudyMaterialDocument['conceptMap'];
    timelineEvents?: StudyMaterialDocument['timelineEvents'];
    diagramElements?: StudyMaterialDocument['diagramElements'];
    mathEquations?: StudyMaterialDocument['mathEquations'];
  }
): { state: StudyWorkspaceState; material: StudyMaterialDocument } {
  const now = new Date().toISOString();
  const id = makeId('mat');
  const title = input.title.trim() || 'Untitled Study Material';
  const markdown =
    input.contentMarkdown ??
    (input.blocks ? richBlocksToMarkdown(input.blocks) : `# ${title}\n\n`);
  const parsed = markdownToRichBlocks(markdown);
  const blocks = input.blocks && input.blocks.length > 0 ? input.blocks : parsed.blocks;
  const wikiLinkTargets = extractWikiLinks(markdown);
  const linkedMaterialIds = resolveLinkedIdsFromContent(state.materials, id, wikiLinkTargets);
  const notebookId =
    input.notebookId && state.notebooks.some((n) => n.id === input.notebookId)
      ? input.notebookId
      : state.notebooks[0]?.id || 'nb_general_study';

  const material: StudyMaterialDocument = {
    id,
    type: input.type,
    title,
    subject: input.subject?.trim() || 'Core Academics',
    notebookId,
    tags: input.tags || [],
    summary: input.summary?.trim() || `${input.type.replace('_', ' ')} study resource`,
    contentMarkdown: markdown,
    blocks,
    outline: parsed.outline,
    attribution: {
      sourceType: input.attribution?.sourceType || 'authored',
      sourceTitle: input.attribution?.sourceTitle || title,
      author: input.attribution?.author || 'Learner Workspace',
      sourceUrl: input.attribution?.sourceUrl,
      importedFilename: input.attribution?.importedFilename,
      importedMimeType: input.attribution?.importedMimeType,
      importedAt: input.attribution?.importedAt,
      citationText: input.attribution?.citationText,
      licenseOrOrigin: input.attribution?.licenseOrOrigin,
      contentChecksum: input.attribution?.contentChecksum || computeSimpleContentChecksum(markdown),
    },
    linkedMaterialIds,
    wikiLinkTargets,
    formulas: input.formulas,
    tableData: input.tableData,
    conceptMap: input.conceptMap,
    timelineEvents: input.timelineEvents,
    diagramElements: input.diagramElements,
    mathEquations: input.mathEquations,
    isPinned: false,
    isFavorite: false,
    wordCount: parsed.wordCount,
    estimatedMinutes: parsed.estimatedMinutes,
    versionNumber: 1,
    createdAt: now,
    updatedAt: now,
  };

  const initialSnapshot: MaterialVersionSnapshot = {
    id: makeId('ver'),
    materialId: material.id,
    versionNumber: 1,
    title: material.title,
    summary: material.summary,
    contentMarkdown: material.contentMarkdown,
    blocks: material.blocks,
    formulas: material.formulas,
    tableData: material.tableData,
    conceptMap: material.conceptMap,
    timelineEvents: material.timelineEvents,
    diagramElements: material.diagramElements,
    mathEquations: material.mathEquations,
    reason: 'import',
    changeNote: 'Initial material creation',
    createdAt: now,
  };

  return {
    material,
    state: {
      ...state,
      materials: [material, ...state.materials],
      versions: [initialSnapshot, ...state.versions],
      lastSavedAt: now,
    },
  };
}

export function importUploadedDocumentToWorkspace(
  state: StudyWorkspaceState,
  upload: {
    filename: string;
    mimeType?: string;
    rawContent: string;
    byteSize?: number;
    subject?: string;
    notebookId?: string;
    author?: string;
    sourceUrl?: string;
    citationText?: string;
    materialType?: 'document' | 'reading_material';
  }
): {
  ok: boolean;
  error?: string;
  warnings: string[];
  state: StudyWorkspaceState;
  material?: StudyMaterialDocument;
  extractedTablesCount: number;
} {
  const sanitized = validateAndSanitizeUploadedDocument({
    filename: upload.filename,
    mimeType: upload.mimeType,
    rawContent: upload.rawContent,
    byteSize: upload.byteSize,
    author: upload.author,
    sourceUrl: upload.sourceUrl,
    citationText: upload.citationText,
  });

  if (!sanitized.safe) {
    return {
      ok: false,
      error: sanitized.rejectedReason || 'Document validation failed.',
      warnings: sanitized.warnings,
      state,
      extractedTablesCount: 0,
    };
  }

  const created = createStudyMaterial(state, {
    type: upload.materialType || 'document',
    title: sanitized.attribution.sourceTitle,
    subject: upload.subject || 'Reading & Sources',
    notebookId: upload.notebookId,
    summary: `Imported from ${sanitized.attribution.importedFilename} · ${sanitized.wordCount} words`,
    contentMarkdown: sanitized.sanitizedMarkdown,
    blocks: sanitized.blocks,
    tags: ['imported', upload.materialType === 'reading_material' ? 'reading' : 'document'],
    attribution: sanitized.attribution,
    tableData: sanitized.extractedTables[0],
  });

  return {
    ok: true,
    warnings: sanitized.warnings,
    state: created.state,
    material: created.material,
    extractedTablesCount: sanitized.extractedTables.length,
  };
}

export function updateStudyMaterial(
  state: StudyWorkspaceState,
  materialId: string,
  patch: Partial<
    Pick<
      StudyMaterialDocument,
      | 'title'
      | 'subject'
      | 'notebookId'
      | 'tags'
      | 'summary'
      | 'contentMarkdown'
      | 'blocks'
      | 'linkedMaterialIds'
      | 'formulas'
      | 'tableData'
      | 'conceptMap'
      | 'timelineEvents'
      | 'diagramElements'
      | 'diagramPreviewDataUrl'
      | 'mathEquations'
      | 'isPinned'
      | 'isFavorite'
      | 'attribution'
    >
  >,
  options?: {
    createVersion?: boolean;
    versionReason?: MaterialVersionSnapshot['reason'];
    changeNote?: string;
  }
): StudyWorkspaceState {
  const existing = state.materials.find((m) => m.id === materialId);
  if (!existing) return state;

  const now = new Date().toISOString();
  const nextMarkdown =
    patch.contentMarkdown !== undefined
      ? patch.contentMarkdown
      : patch.blocks !== undefined
      ? richBlocksToMarkdown(patch.blocks)
      : existing.contentMarkdown;

  const parsed = markdownToRichBlocks(nextMarkdown);
  const nextBlocks =
    patch.blocks !== undefined
      ? patch.blocks
      : patch.contentMarkdown !== undefined
      ? parsed.blocks
      : existing.blocks;

  const wikiLinkTargets = extractWikiLinks(nextMarkdown);
  const linkedMaterialIds = resolveLinkedIdsFromContent(
    state.materials,
    materialId,
    wikiLinkTargets,
    patch.linkedMaterialIds ?? existing.linkedMaterialIds
  );

  const shouldCreateVersion = Boolean(options?.createVersion);
  const nextVersionNumber = shouldCreateVersion ? existing.versionNumber + 1 : existing.versionNumber;

  const updatedMaterial: StudyMaterialDocument = {
    ...existing,
    ...patch,
    contentMarkdown: nextMarkdown,
    blocks: nextBlocks,
    outline: parsed.outline,
    wikiLinkTargets,
    linkedMaterialIds,
    wordCount: parsed.wordCount,
    estimatedMinutes: parsed.estimatedMinutes,
    versionNumber: nextVersionNumber,
    updatedAt: now,
  };

  let nextVersions = state.versions;
  if (shouldCreateVersion) {
    const snapshot: MaterialVersionSnapshot = {
      id: makeId('ver'),
      materialId,
      versionNumber: nextVersionNumber,
      title: updatedMaterial.title,
      summary: updatedMaterial.summary,
      contentMarkdown: updatedMaterial.contentMarkdown,
      blocks: updatedMaterial.blocks,
      formulas: updatedMaterial.formulas,
      tableData: updatedMaterial.tableData,
      conceptMap: updatedMaterial.conceptMap,
      timelineEvents: updatedMaterial.timelineEvents,
      diagramElements: updatedMaterial.diagramElements,
      mathEquations: updatedMaterial.mathEquations,
      reason: options?.versionReason || 'manual',
      changeNote: options?.changeNote || 'Saved revision snapshot',
      createdAt: now,
    };
    const forMat = state.versions.filter((v) => v.materialId === materialId);
    const others = state.versions.filter((v) => v.materialId !== materialId);
    nextVersions = [snapshot, ...forMat.slice(0, MAX_VERSIONS_PER_MATERIAL - 1), ...others];
  }

  // Clear pending crash-recovery draft for this material on commit
  const nextDrafts = { ...state.activeDrafts };
  delete nextDrafts[materialId];

  return {
    ...state,
    materials: state.materials.map((m) => (m.id === materialId ? updatedMaterial : m)),
    versions: nextVersions,
    activeDrafts: nextDrafts,
    lastSavedAt: now,
  };
}

export function restoreMaterialVersion(
  state: StudyWorkspaceState,
  materialId: string,
  versionId: string
): { restored: boolean; state: StudyWorkspaceState; safetyBackupVersionId?: string } {
  const current = state.materials.find((m) => m.id === materialId);
  const targetVersion = state.versions.find(
    (v) => v.id === versionId && v.materialId === materialId
  );
  if (!current || !targetVersion) {
    return { restored: false, state };
  }

  const now = new Date().toISOString();
  // Safe restoration guarantee: ALWAYS snapshot current state BEFORE reverting to older version
  const preRestoreSafetySnapshot: MaterialVersionSnapshot = {
    id: makeId('ver_safety'),
    materialId,
    versionNumber: current.versionNumber,
    title: current.title,
    summary: current.summary,
    contentMarkdown: current.contentMarkdown,
    blocks: current.blocks,
    formulas: current.formulas,
    tableData: current.tableData,
    conceptMap: current.conceptMap,
    timelineEvents: current.timelineEvents,
    diagramElements: current.diagramElements,
    mathEquations: current.mathEquations,
    reason: 'pre_restore',
    changeNote: `Safety backup before restoring v${targetVersion.versionNumber}`,
    createdAt: now,
  };

  const restoredVersionNumber = current.versionNumber + 1;
  const restoredPostSnapshot: MaterialVersionSnapshot = {
    id: makeId('ver_restore'),
    materialId,
    versionNumber: restoredVersionNumber,
    title: targetVersion.title,
    summary: targetVersion.summary,
    contentMarkdown: targetVersion.contentMarkdown,
    blocks: targetVersion.blocks,
    formulas: targetVersion.formulas,
    tableData: targetVersion.tableData,
    conceptMap: targetVersion.conceptMap,
    timelineEvents: targetVersion.timelineEvents,
    diagramElements: targetVersion.diagramElements,
    mathEquations: targetVersion.mathEquations,
    reason: 'manual',
    changeNote: `Restored content from v${targetVersion.versionNumber}`,
    createdAt: now,
  };

  const parsed = markdownToRichBlocks(targetVersion.contentMarkdown);
  const wikiLinkTargets = extractWikiLinks(targetVersion.contentMarkdown);

  const restoredMaterial: StudyMaterialDocument = {
    ...current,
    title: targetVersion.title,
    summary: targetVersion.summary,
    contentMarkdown: targetVersion.contentMarkdown,
    blocks: targetVersion.blocks.length > 0 ? targetVersion.blocks : parsed.blocks,
    outline: parsed.outline,
    wikiLinkTargets,
    linkedMaterialIds: resolveLinkedIdsFromContent(state.materials, materialId, wikiLinkTargets, current.linkedMaterialIds),
    formulas: targetVersion.formulas ?? current.formulas,
    tableData: targetVersion.tableData ?? current.tableData,
    conceptMap: targetVersion.conceptMap ?? current.conceptMap,
    timelineEvents: targetVersion.timelineEvents ?? current.timelineEvents,
    diagramElements: targetVersion.diagramElements ?? current.diagramElements,
    mathEquations: targetVersion.mathEquations ?? current.mathEquations,
    wordCount: parsed.wordCount,
    estimatedMinutes: parsed.estimatedMinutes,
    versionNumber: restoredVersionNumber,
    updatedAt: now,
  };

  const nextDrafts = { ...state.activeDrafts };
  delete nextDrafts[materialId];

  const forMat = state.versions.filter((v) => v.materialId === materialId);
  const others = state.versions.filter((v) => v.materialId !== materialId);

  return {
    restored: true,
    safetyBackupVersionId: preRestoreSafetySnapshot.id,
    state: {
      ...state,
      materials: state.materials.map((m) => (m.id === materialId ? restoredMaterial : m)),
      versions: [
        restoredPostSnapshot,
        preRestoreSafetySnapshot,
        ...forMat.slice(0, MAX_VERSIONS_PER_MATERIAL - 2),
        ...others,
      ],
      activeDrafts: nextDrafts,
      lastSavedAt: now,
    },
  };
}

export function deleteStudyMaterial(
  state: StudyWorkspaceState,
  materialId: string
): StudyWorkspaceState {
  const now = new Date().toISOString();
  const nextDrafts = { ...state.activeDrafts };
  delete nextDrafts[materialId];
  const nextProgress = { ...state.readingProgress };
  delete nextProgress[materialId];

  return {
    ...state,
    materials: state.materials
      .filter((m) => m.id !== materialId)
      .map((m) => ({
        ...m,
        linkedMaterialIds: m.linkedMaterialIds.filter((id) => id !== materialId),
      })),
    collections: state.collections.map((c) => ({
      ...c,
      materialIds: c.materialIds.filter((id) => id !== materialId),
    })),
    highlights: state.highlights.filter((h) => h.materialId !== materialId),
    annotations: state.annotations.filter((a) => a.materialId !== materialId),
    bookmarks: state.bookmarks.filter((b) => b.materialId !== materialId),
    readingProgress: nextProgress,
    activeDrafts: nextDrafts,
    lastSavedAt: now,
  };
}

export function saveDraftRecoveryBuffer(
  state: StudyWorkspaceState,
  draft: Omit<StudyDraftRecoveryRecord, 'savedAt'>,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage()
): StudyWorkspaceState {
  const record: StudyDraftRecoveryRecord = {
    ...draft,
    savedAt: new Date().toISOString(),
  };
  const nextDrafts = {
    ...state.activeDrafts,
    [draft.materialId]: record,
  };
  if (storage) {
    try {
      storage.setItem(STUDY_WORKSPACE_DRAFTS_KEY, JSON.stringify(nextDrafts));
    } catch {
      // ignore quota warnings on draft buffer
    }
  }
  return {
    ...state,
    activeDrafts: nextDrafts,
  };
}

export function recoverDraftToMaterial(
  state: StudyWorkspaceState,
  materialId: string
): StudyWorkspaceState {
  const draft = state.activeDrafts[materialId];
  if (!draft) return state;
  return updateStudyMaterial(
    state,
    materialId,
    {
      title: draft.title,
      contentMarkdown: draft.contentMarkdown,
      blocks: draft.blocks,
    },
    {
      createVersion: true,
      versionReason: 'autosave',
      changeNote: 'Recovered unsaved draft after session interruption',
    }
  );
}

export function discardDraftRecovery(
  state: StudyWorkspaceState,
  materialId: string
): StudyWorkspaceState {
  const nextDrafts = { ...state.activeDrafts };
  delete nextDrafts[materialId];
  return { ...state, activeDrafts: nextDrafts };
}

export function addDocumentHighlight(
  state: StudyWorkspaceState,
  input: Omit<DocumentHighlight, 'id' | 'createdAt'>
): { state: StudyWorkspaceState; highlight: DocumentHighlight } {
  const highlight: DocumentHighlight = {
    ...input,
    id: makeId('hl'),
    createdAt: new Date().toISOString(),
  };
  return {
    highlight,
    state: {
      ...state,
      highlights: [highlight, ...state.highlights],
      lastSavedAt: highlight.createdAt,
    },
  };
}

export function removeDocumentHighlight(
  state: StudyWorkspaceState,
  highlightId: string
): StudyWorkspaceState {
  return {
    ...state,
    highlights: state.highlights.filter((h) => h.id !== highlightId),
    annotations: state.annotations.map((a) =>
      a.highlightId === highlightId ? { ...a, highlightId: undefined } : a
    ),
  };
}

export function addDocumentAnnotation(
  state: StudyWorkspaceState,
  input: Omit<DocumentAnnotation, 'id' | 'createdAt' | 'updatedAt' | 'resolved'>
): { state: StudyWorkspaceState; annotation: DocumentAnnotation } {
  const now = new Date().toISOString();
  const annotation: DocumentAnnotation = {
    ...input,
    id: makeId('ann'),
    resolved: false,
    createdAt: now,
    updatedAt: now,
  };
  return {
    annotation,
    state: {
      ...state,
      annotations: [annotation, ...state.annotations],
      lastSavedAt: now,
    },
  };
}

export function toggleAnnotationResolved(
  state: StudyWorkspaceState,
  annotationId: string
): StudyWorkspaceState {
  const now = new Date().toISOString();
  return {
    ...state,
    annotations: state.annotations.map((a) =>
      a.id === annotationId ? { ...a, resolved: !a.resolved, updatedAt: now } : a
    ),
  };
}

export function deleteDocumentAnnotation(
  state: StudyWorkspaceState,
  annotationId: string
): StudyWorkspaceState {
  return {
    ...state,
    annotations: state.annotations.filter((a) => a.id !== annotationId),
  };
}

export function addMaterialBookmark(
  state: StudyWorkspaceState,
  input: Omit<MaterialBookmark, 'id' | 'createdAt'>
): { state: StudyWorkspaceState; bookmark: MaterialBookmark } {
  const now = new Date().toISOString();
  const bookmark: MaterialBookmark = {
    ...input,
    scrollPercent: Math.max(0, Math.min(100, Math.round(input.scrollPercent))),
    id: makeId('bmk'),
    createdAt: now,
  };
  return {
    bookmark,
    state: {
      ...state,
      bookmarks: [bookmark, ...state.bookmarks],
      lastSavedAt: now,
    },
  };
}

export function removeMaterialBookmark(
  state: StudyWorkspaceState,
  bookmarkId: string
): StudyWorkspaceState {
  return {
    ...state,
    bookmarks: state.bookmarks.filter((b) => b.id !== bookmarkId),
  };
}

export function updateReadingProgress(
  state: StudyWorkspaceState,
  materialId: string,
  input: {
    progressPercent: number;
    scrollRatio?: number;
    currentSectionId?: string;
    currentSectionTitle?: string;
    markSectionCompleted?: string;
  }
): StudyWorkspaceState {
  const mat = state.materials.find((m) => m.id === materialId);
  const existing = state.readingProgress[materialId];
  const clampedPct = Math.max(0, Math.min(100, Math.round(input.progressPercent)));
  const prevPct = existing?.progressPercent ?? 0;
  const bestPct = Math.max(prevPct, clampedPct);
  const completedSections = new Set(existing?.completedSectionIds || []);
  if (input.markSectionCompleted) {
    completedSections.add(input.markSectionCompleted);
  }

  const record: ReadingProgressRecord = {
    materialId,
    progressPercent: clampedPct,
    scrollRatio: input.scrollRatio ?? clampedPct / 100,
    currentSectionId: input.currentSectionId ?? existing?.currentSectionId,
    currentSectionTitle: input.currentSectionTitle ?? existing?.currentSectionTitle,
    completedSectionIds: Array.from(completedSections),
    wordsReadEstimated: Math.round(((mat?.wordCount || 0) * bestPct) / 100),
    totalReadingMinutes: mat?.estimatedMinutes || 1,
    lastReadAt: new Date().toISOString(),
    isCompleted: bestPct >= 95 || existing?.isCompleted || false,
  };

  return {
    ...state,
    readingProgress: {
      ...state.readingProgress,
      [materialId]: record,
    },
  };
}

export function getBacklinksForMaterial(
  state: StudyWorkspaceState,
  materialId: string
): StudyMaterialDocument[] {
  const target = state.materials.find((m) => m.id === materialId);
  if (!target) return [];
  const targetTitleLower = target.title.toLowerCase().trim();
  return state.materials.filter(
    (m) =>
      m.id !== materialId &&
      (m.linkedMaterialIds.includes(materialId) ||
        m.wikiLinkTargets.some((wl) => wl.toLowerCase().trim() === targetTitleLower))
  );
}

export function createStudyCollection(
  state: StudyWorkspaceState,
  input: { title: string; description?: string; subject?: string; materialIds?: string[]; targetExamOrGoal?: string }
): { state: StudyWorkspaceState; collection: StudyCollection } {
  const now = new Date().toISOString();
  const collection: StudyCollection = {
    id: makeId('col'),
    title: input.title.trim() || 'New Study Collection',
    description: input.description?.trim() || '',
    subject: input.subject?.trim() || 'Mixed Subjects',
    materialIds: Array.from(new Set(input.materialIds || [])),
    targetExamOrGoal: input.targetExamOrGoal?.trim(),
    createdAt: now,
    updatedAt: now,
  };
  return {
    collection,
    state: {
      ...state,
      collections: [collection, ...state.collections],
      lastSavedAt: now,
    },
  };
}

export function toggleMaterialInCollection(
  state: StudyWorkspaceState,
  collectionId: string,
  materialId: string
): StudyWorkspaceState {
  const now = new Date().toISOString();
  return {
    ...state,
    collections: state.collections.map((c) => {
      if (c.id !== collectionId) return c;
      const exists = c.materialIds.includes(materialId);
      return {
        ...c,
        materialIds: exists
          ? c.materialIds.filter((id) => id !== materialId)
          : [...c.materialIds, materialId],
        updatedAt: now,
      };
    }),
    lastSavedAt: now,
  };
}

export function deleteStudyCollection(
  state: StudyWorkspaceState,
  collectionId: string
): StudyWorkspaceState {
  return {
    ...state,
    collections: state.collections.filter((c) => c.id !== collectionId),
  };
}

export function addVocabularyEntry(
  state: StudyWorkspaceState,
  input: Omit<VocabularyEntry, 'id' | 'createdAt' | 'updatedAt' | 'reviewCount' | 'masteryLevel'>
): { state: StudyWorkspaceState; entry: VocabularyEntry } {
  const now = new Date().toISOString();
  const entry: VocabularyEntry = {
    ...input,
    id: makeId('voc'),
    masteryLevel: 'learning',
    reviewCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  return {
    entry,
    state: {
      ...state,
      vocabulary: [entry, ...state.vocabulary],
      lastSavedAt: now,
    },
  };
}

export function updateVocabularyMastery(
  state: StudyWorkspaceState,
  entryId: string,
  masteryLevel: VocabularyEntry['masteryLevel']
): StudyWorkspaceState {
  const now = new Date().toISOString();
  return {
    ...state,
    vocabulary: state.vocabulary.map((v) =>
      v.id === entryId
        ? { ...v, masteryLevel, reviewCount: v.reviewCount + 1, updatedAt: now }
        : v
    ),
  };
}

export function saveCompareContrastMatrix(
  state: StudyWorkspaceState,
  matrix: Omit<CompareContrastMatrix, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): { state: StudyWorkspaceState; matrix: CompareContrastMatrix } {
  const now = new Date().toISOString();
  const existing = matrix.id ? state.comparisons.find((c) => c.id === matrix.id) : undefined;
  const saved: CompareContrastMatrix = {
    ...matrix,
    id: existing?.id || makeId('cmp'),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  const nextList = existing
    ? state.comparisons.map((c) => (c.id === existing.id ? saved : c))
    : [saved, ...state.comparisons];

  return {
    matrix: saved,
    state: {
      ...state,
      comparisons: nextList,
      lastSavedAt: now,
    },
  };
}

export function mergeStudyWorkspaceStates(
  local: StudyWorkspaceState,
  cloud: StudyWorkspaceState | null | undefined
): StudyWorkspaceState {
  if (!cloud || !Array.isArray(cloud.materials)) return local;

  const mergeByIdUpdated = <T extends { id: string; updatedAt?: string }>(a: T[], b: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of [...a, ...b]) {
      if (!item || !item.id) continue;
      const prev = map.get(item.id);
      if (!prev) {
        map.set(item.id, item);
      } else {
        const prevTime = prev.updatedAt || '';
        const itemTime = item.updatedAt || '';
        map.set(item.id, itemTime > prevTime ? item : prev);
      }
    }
    return Array.from(map.values());
  };

  const mergeById = <T extends { id: string }>(a: T[], b: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of [...a, ...b]) {
      if (item?.id) map.set(item.id, item);
    }
    return Array.from(map.values());
  };

  const mergedProgress: Record<string, ReadingProgressRecord> = {
    ...(cloud.readingProgress || {}),
    ...(local.readingProgress || {}),
  };
  for (const key of Object.keys(mergedProgress)) {
    const lRec = local.readingProgress?.[key];
    const cRec = cloud.readingProgress?.[key];
    if (lRec && cRec) {
      mergedProgress[key] =
        (lRec.lastReadAt || '') >= (cRec.lastReadAt || '') ? lRec : cRec;
    }
  }

  return {
    version: Math.max(local.version || 1, cloud.version || 1),
    notebooks: mergeByIdUpdated(local.notebooks || [], cloud.notebooks || []),
    materials: mergeByIdUpdated(local.materials || [], cloud.materials || []),
    collections: mergeByIdUpdated(local.collections || [], cloud.collections || []),
    versions: mergeById(local.versions || [], cloud.versions || []).slice(0, 120),
    highlights: mergeById(local.highlights || [], cloud.highlights || []),
    annotations: mergeByIdUpdated(local.annotations || [], cloud.annotations || []),
    bookmarks: mergeById(local.bookmarks || [], cloud.bookmarks || []),
    readingProgress: mergedProgress,
    vocabulary: mergeByIdUpdated(local.vocabulary || [], cloud.vocabulary || []),
    comparisons: mergeByIdUpdated(local.comparisons || [], cloud.comparisons || []),
    activeDrafts: { ...(cloud.activeDrafts || {}), ...(local.activeDrafts || {}) },
    lastSavedAt: new Date().toISOString(),
  };
}
