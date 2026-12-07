export type ExportFormatId =
  | 'pdf'
  | 'docx'
  | 'pptx'
  | 'xlsx'
  | 'csv'
  | 'txt'
  | 'json'
  | 'html';

export type ExportPageSize = 'a4' | 'a5' | 'letter' | 'legal';
export type ExportOrientation = 'portrait' | 'landscape';
export type ExportMarginPreset = 'narrow' | 'standard' | 'wide';
export type ExportSpacingPreset = 'compact' | 'comfortable' | 'relaxed';
export type ExportHeadingStyle = 'classic' | 'modern' | 'minimal' | 'academic';
export type ExportQuestionStyle = 'clean' | 'card' | 'bordered' | 'numbered';
export type ExportNumberingStyle = 'numeric_dot' | 'q_prefix' | 'paren' | 'roman';
export type ExportChoiceLabelStyle = 'A_paren' | 'paren_A' | 'A_dot' | 'a_paren';

export interface ExportCustomizationConfig {
  pageSize: ExportPageSize;
  orientation: ExportOrientation;
  margins: ExportMarginPreset;
  spacing: ExportSpacingPreset;
  fontFamily: string;
  fontSizePt: number;
  headingStyle: ExportHeadingStyle;
  questionStyle: ExportQuestionStyle;
  textColorHex: string;
  backgroundColorHex: string;
  accentColorHex: string;
  lineSpacing: number;
  numberingStyle: ExportNumberingStyle;
  choiceLabelStyle: ExportChoiceLabelStyle;
  headerText: string;
  footerText: string;
  showPageNumbers: boolean;
  includeCoverPage: boolean;
  coverSubtitle: string;
  institutionName: string;
  logoDataUrl?: string;
  watermarkText: string;
  watermarkOpacity: number;
  includeAnswers: boolean;
  includeExplanations: boolean;
  includeMarkingScheme: boolean;
  inkSavingMode: boolean;
  bwMode: boolean;
  pageBreakMode: 'auto' | 'keep_together' | 'one_per_page';
  selectedQuestionIds?: number[];
}

export interface ExportFileIntegrityResult {
  valid: boolean;
  format: ExportFormatId;
  byteLength: number;
  signature: string;
  details: string;
}

export interface ExportValidationReport {
  ready: boolean;
  errors: string[];
  warnings: string[];
  questionCount: number;
  mediaCount: number;
  missingAnswersCount: number;
  fileIntegrity?: ExportFileIntegrityResult;
}

export type CustomFontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';

export interface FontCollection {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface QuizAppearanceConfig {
  id?: string;
  name?: string;
  questionColorHex: string;
  answerColorHex: string;
  surfaceBgHex: string;
  accentHex: string;
  cardStyle: 'flat' | 'elevated' | 'glass' | 'outlined';
  choiceLayout: 'list' | 'grid' | 'compact' | 'cards';
  cornerStyle: 'sharp' | 'rounded' | 'pill';
  borderStyle: 'none' | 'hairline' | 'solid' | 'dashed';
  shadowStyle: 'none' | 'soft' | 'crisp' | 'deep';
  backgroundPattern: 'none' | 'dots' | 'grid' | 'paper' | 'diagonal';
  backgroundImageDataUrl?: string;
  dividerStyle: 'line' | 'dashed' | 'accent' | 'none';
  spacingDensity: 'compact' | 'comfortable' | 'relaxed';
  numberingStyle: ExportNumberingStyle;
  objectiveLayout: 'stacked' | 'two_column' | 'cards';
  theoryLayout: 'lined' | 'boxed' | 'compact';
  updatedAt?: string;
}

export interface QuizAppearancePreset {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  config: QuizAppearanceConfig;
  createdAt: string;
  updatedAt: string;
}

export interface AnswerSheetConfig {
  mode: 'mcq_bubble' | 'mcq_box' | 'theory_lined' | 'theory_boxed' | 'combined';
  pageSize: ExportPageSize;
  orientation: ExportOrientation;
  showStudentName: boolean;
  showStudentId: boolean;
  showClassField: boolean;
  showSubjectField: boolean;
  showDateField: boolean;
  instructionsText: string;
  orgName: string;
  orgLogoDataUrl?: string;
  includeSeparateMarkingGuide: boolean;
  theoryAnswerLines: number;
  bubbleColumns: 1 | 2 | 3;
  accentColorHex: string;
  inkSavingMode: boolean;
}

export type QuizTemplateCategory =
  | 'examination'
  | 'classroom'
  | 'revision'
  | 'practice'
  | 'custom';

export interface QuizTemplatePreset {
  id: string;
  name: string;
  category: QuizTemplateCategory;
  description: string;
  isBuiltIn: boolean;
  exportConfig: ExportCustomizationConfig;
  appearanceConfig: QuizAppearanceConfig;
  answerSheetConfig: AnswerSheetConfig;
  fontFamily?: string;
  createdAt: string;
  updatedAt: string;
}

export type DownloadPackageKind =
  | 'quiz'
  | 'collection'
  | 'question_bank'
  | 'study_material'
  | 'past_paper';

export type DownloadJobStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'error'
  | 'cancelled'
  | 'update_available';

export interface OfflineDownloadRecord {
  id: string;
  sourceId: string;
  kind: DownloadPackageKind;
  title: string;
  subtitle?: string;
  includeAnswers: boolean;
  includeExplanations: boolean;
  status: DownloadJobStatus;
  progressPct: number;
  totalBytes: number;
  downloadedBytes: number;
  contentHash: string;
  version: number;
  hasUpdateAvailable?: boolean;
  latestHash?: string;
  errorMessage?: string;
  folderId?: string;
  createdAt: string;
  updatedAt: string;
}

export type ManagedFileCategory =
  | 'download'
  | 'import'
  | 'font'
  | 'export'
  | 'template';

export interface ManagedFileFolder {
  id: string;
  name: string;
  color?: string;
  createdAt: string;
}

export interface ManagedFileRecord {
  id: string;
  name: string;
  category: ManagedFileCategory;
  mimeType: string;
  sizeBytes: number;
  contentHash: string;
  folderId: string | null;
  sourceRefId?: string;
  trashedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ImportFormatId =
  | 'json'
  | 'txt'
  | 'csv'
  | 'xlsx'
  | 'docx'
  | 'doc'
  | 'pdf'
  | 'kahoot_csv'
  | 'quizlet_tsv'
  | 'gift'
  | 'aiken'
  | 'qti_xml';

export interface ImportedQuestionIssue {
  questionIndex: number;
  severity: 'error' | 'warning';
  code: 'missing_answer' | 'missing_options' | 'duplicate_question' | 'formatting' | 'empty_prompt';
  message: string;
}

export interface ImportValidationSummary {
  totalDetected: number;
  validCount: number;
  warningCount: number;
  errorCount: number;
  duplicateCount: number;
  missingAnswerCount: number;
  issues: ImportedQuestionIssue[];
}

export interface BatchImportJob {
  id: string;
  fileName: string;
  sizeBytes: number;
  detectedFormat: ImportFormatId | 'unknown';
  status: 'pending' | 'parsing' | 'ready' | 'error';
  progressPct: number;
  errorMessage?: string;
  title: string;
  issues: ImportedQuestionIssue[];
  detectedQuestionsCount: number;
}
