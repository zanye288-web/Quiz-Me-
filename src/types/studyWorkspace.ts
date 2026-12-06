export type StudyMaterialType =
  | 'note'
  | 'document'
  | 'diagram'
  | 'table'
  | 'formula_collection'
  | 'reading_material'
  | 'concept_map'
  | 'timeline';

export type RichBlockType =
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'paragraph'
  | 'bullet_list'
  | 'numbered_list'
  | 'checklist'
  | 'blockquote'
  | 'code'
  | 'divider';

export interface RichTextBlock {
  id: string;
  type: RichBlockType;
  text: string;
  checked?: boolean; // used when type === 'checklist'
  language?: string; // used when type === 'code'
}

export type HighlightColor = 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';

export interface DocumentHighlight {
  id: string;
  materialId: string;
  sectionId?: string;
  blockId?: string;
  excerpt: string;
  startOffset: number;
  endOffset: number;
  color: HighlightColor;
  label?: string;
  createdAt: string;
}

export interface DocumentAnnotation {
  id: string;
  materialId: string;
  highlightId?: string;
  sectionId?: string;
  anchorText: string;
  comment: string;
  category: 'insight' | 'question' | 'exam_tip' | 'critique';
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialBookmark {
  id: string;
  materialId: string;
  label: string;
  sectionId?: string;
  sectionTitle?: string;
  scrollPercent: number; // 0-100
  blockIndex?: number;
  excerpt?: string;
  createdAt: string;
}

export interface ReadingProgressRecord {
  materialId: string;
  progressPercent: number; // 0-100
  scrollRatio: number; // 0..1
  currentSectionId?: string;
  currentSectionTitle?: string;
  completedSectionIds: string[];
  wordsReadEstimated: number;
  totalReadingMinutes: number;
  lastReadAt: string;
  isCompleted: boolean;
}

export interface DocumentReferenceAttribution {
  sourceType: 'authored' | 'uploaded_file' | 'web_reference' | 'ai_generated' | 'quiz_export';
  sourceTitle: string;
  author?: string;
  sourceUrl?: string;
  importedFilename?: string;
  importedMimeType?: string;
  importedAt?: string;
  citationText?: string;
  licenseOrOrigin?: string;
  contentChecksum?: string;
}

export interface FormulaVariable {
  symbol: string;
  meaning: string;
  unit?: string;
}

export interface FormulaItem {
  id: string;
  name: string;
  expression: string;
  subject: string;
  description: string;
  conditions?: string;
  variables: FormulaVariable[];
}

export interface ExtractedTableData {
  id: string;
  title: string;
  headers: string[];
  rows: string[][];
  sourceFormat: 'markdown' | 'csv' | 'tsv' | 'html' | 'aligned_text' | 'manual';
  sourceMaterialId?: string;
  sourceSection?: string;
  confidence: number; // 0-100
  createdAt: string;
}

export interface ConceptMapNode {
  id: string;
  label: string;
  category: 'core' | 'supporting' | 'example' | 'formula';
  summary?: string;
  x: number; // 0-900 logical canvas
  y: number; // 0-520 logical canvas
  linkedMaterialId?: string;
}

export interface ConceptMapEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  relationLabel: string;
}

export interface TimelineEventItem {
  id: string;
  dateLabel: string; // e.g., "1789", "Stage 2", "1945-09-02"
  sortOrder: number;
  title: string;
  eraOrCategory: string;
  description: string;
  significance?: string;
  linkedMaterialId?: string;
}

export type DiagramToolType = 'pen' | 'highlighter' | 'rect' | 'circle' | 'arrow' | 'text';

export interface DiagramElement {
  id: string;
  tool: DiagramToolType;
  color: string;
  strokeWidth: number;
  points?: Array<{ x: number; y: number }>; // pen / highlighter
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  text?: string;
}

export interface MathWhiteboardEquation {
  id: string;
  expression: string;
  evaluatedResult?: string;
  note?: string;
  createdAt: string;
}

export interface StudyMaterialDocument {
  id: string;
  type: StudyMaterialType;
  title: string;
  subject: string;
  notebookId: string;
  tags: string[];
  summary: string;
  // Canonical textual/markdown body (safe plain text / markdown subset; never unescaped raw HTML)
  contentMarkdown: string;
  // Structured rich blocks (used by rich-text notes and structured document rendering)
  blocks: RichTextBlock[];
  // Parsed outline sections for document navigation
  outline: Array<{ id: string; level: 1 | 2 | 3; title: string; blockIndex: number }>;
  attribution: DocumentReferenceAttribution;
  // Cross-note links (`[[Title]]` and explicit IDs)
  linkedMaterialIds: string[];
  wikiLinkTargets: string[];
  // Type-specific structured payloads
  formulas?: FormulaItem[];
  tableData?: ExtractedTableData;
  conceptMap?: {
    nodes: ConceptMapNode[];
    edges: ConceptMapEdge[];
  };
  timelineEvents?: TimelineEventItem[];
  diagramElements?: DiagramElement[];
  diagramPreviewDataUrl?: string;
  mathEquations?: MathWhiteboardEquation[];
  isPinned: boolean;
  isFavorite: boolean;
  wordCount: number;
  estimatedMinutes: number;
  versionNumber: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudyNotebook {
  id: string;
  title: string;
  subject: string;
  description: string;
  accentColor: 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';
  createdAt: string;
  updatedAt: string;
}

export interface StudyCollection {
  id: string;
  title: string;
  description: string;
  subject: string;
  materialIds: string[];
  targetExamOrGoal?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialVersionSnapshot {
  id: string;
  materialId: string;
  versionNumber: number;
  title: string;
  summary: string;
  contentMarkdown: string;
  blocks: RichTextBlock[];
  formulas?: FormulaItem[];
  tableData?: ExtractedTableData;
  conceptMap?: { nodes: ConceptMapNode[]; edges: ConceptMapEdge[] };
  timelineEvents?: TimelineEventItem[];
  diagramElements?: DiagramElement[];
  mathEquations?: MathWhiteboardEquation[];
  reason: 'manual' | 'autosave' | 'pre_restore' | 'import';
  changeNote: string;
  createdAt: string;
}

export interface VocabularyEntry {
  id: string;
  term: string;
  subject: string;
  partOfSpeech: string;
  pronunciation?: string;
  definition: string;
  exampleSentence: string;
  sourceMaterialId?: string;
  masteryLevel: 'learning' | 'familiar' | 'mastered';
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompareContrastRow {
  id: string;
  criterion: string;
  valueA: string;
  valueB: string;
}

export interface CompareContrastMatrix {
  id: string;
  title: string;
  subject: string;
  conceptA: string;
  conceptB: string;
  sourceMaterialAId?: string;
  sourceMaterialBId?: string;
  similarities: string[];
  differencesA: string[];
  differencesB: string[];
  rows: CompareContrastRow[];
  synthesisConclusion: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyDraftRecoveryRecord {
  materialId: string;
  title: string;
  contentMarkdown: string;
  blocks: RichTextBlock[];
  savedAt: string;
  baseVersionNumber: number;
}

export interface StudyWorkspaceState {
  version: number; // Required numeric version for Firestore adaptive_state rules
  notebooks: StudyNotebook[];
  materials: StudyMaterialDocument[];
  collections: StudyCollection[];
  versions: MaterialVersionSnapshot[];
  highlights: DocumentHighlight[];
  annotations: DocumentAnnotation[];
  bookmarks: MaterialBookmark[];
  readingProgress: Record<string, ReadingProgressRecord>;
  vocabulary: VocabularyEntry[];
  comparisons: CompareContrastMatrix[];
  activeDrafts: Record<string, StudyDraftRecoveryRecord>;
  lastSavedAt: string;
}
