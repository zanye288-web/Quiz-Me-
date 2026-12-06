// ============================================================================
// PHASE 5 — DEEP LEARNING & INTERACTIVE CONTENT DOMAIN TYPES
// Canonical contracts shared across virtual labs, scientific simulations,
// 3D models, formula plotting, pronunciation/audio/video tools, research
// reading checkpoints, and citation/bibliography management.
// ============================================================================

export type DeepLearningTab =
  | 'models_3d'
  | 'virtual_lab'
  | 'simulations'
  | 'experiments'
  | 'formulas'
  | 'media_voice'
  | 'research_citations'
  | 'ar_experiences'
  | 'educational_worlds';

export type Model3DId = 'carbon_atom' | 'dna_helix' | 'solar_orrery' | 'diamond_lattice';

export type Model3DLightingPreset = 'studio_clean' | 'dark_observatory' | 'high_contrast';

export interface Model3DPartInfo {
  id: string;
  label: string;
  role: string;
  detail: string;
  colorHex: string;
}

export interface Model3DCatalogItem {
  id: Model3DId;
  title: string;
  discipline: 'Chemistry' | 'Biology' | 'Astronomy' | 'Materials Science';
  subtitle: string;
  keyPrinciple: string;
  recommendedFallbackSummary: string;
  parts: Model3DPartInfo[];
}

export interface DeviceCompatibilitySpec {
  id: string;
  featureLabel: string;
  desktopSupport: 'Full' | 'Adaptive';
  tabletSupport: 'Full' | 'Adaptive';
  mobileSupport: 'Full' | 'Adaptive';
  lowPowerModeFallback: string;
  requiresWebGL: boolean;
  requiresMicrophone: boolean;
}

// ---------- Scientific Experiments & Simulations ----------

export interface ExperimentHypothesisOption {
  id: string;
  label: string;
  isScientificallyAccurate: boolean;
  explanation: string;
}

export interface ExperimentTrialRecord {
  id: string;
  experimentId: string;
  inputs: Record<string, number | string>;
  outputs: Record<string, number | string>;
  recordedAt: string;
}

export interface GuidedExperimentDefinition {
  id: string;
  title: string;
  discipline: 'Physics' | 'Chemistry' | 'Biology';
  question: string;
  lawSummary: string;
  hypotheses: ExperimentHypothesisOption[];
  targetConditionDescription: string;
  minTrialsRequired: number;
}

export interface TitrationResult {
  pH: number;
  pOH: number;
  equivalenceVolumeMl: number;
  region: 'acidic_excess' | 'equivalence' | 'basic_excess' | 'buffer';
  indicatorColorHex: string;
  indicatorStateLabel: string;
  molesAcidRemaining: number;
  molesBaseExcess: number;
}

export interface CircuitSolveResult {
  totalResistanceOhm: number;
  totalCurrentAmp: number;
  branchCurrentsAmp: [number, number];
  voltageDropsVolt: [number, number];
  totalPowerWatt: number;
  overloadWarning: boolean;
  validationError?: string;
}

export interface IdealGasResult {
  pressureKpa: number;
  volumeL: number;
  moles: number;
  temperatureK: number;
  rmsRelativeSpeed: number;
  validationError?: string;
}

export interface ProjectileResult {
  timeOfFlightSec: number;
  maxHeightM: number;
  rangeM: number;
  impactSpeedMs: number;
  points: Array<{ t: number; x: number; y: number; vx: number; vy: number }>;
}

export interface BohrCurveResult {
  p50MmHg: number;
  saturationAt40MmHgPct: number;
  saturationAt100MmHgPct: number;
  oxygenUnloadedPct: number;
  shiftDirection: 'left_higher_affinity' | 'normal' | 'right_enhanced_unloading';
  curve: Array<{ pO2: number; saturationPct: number; normalPct: number }>;
}

export interface PlantVascularResult {
  transpirationRateRel: number;
  xylemTensionMpa: number;
  phloemSucroseFluxRel: number;
  stomatalConductancePct: number;
  wiltingRisk: boolean;
  statusSummary: string;
}

export interface LotkaVolterraState {
  step: number;
  time: number;
  prey: number;
  predator: number;
}

export interface WaveInterferenceResult {
  wavelengthNm: number;
  slitSeparationMm: number;
  screenDistanceM: number;
  fringeSpacingMm: number;
  profile: Array<{ positionMm: number; intensity: number }>;
}

// ---------- Formula Visualization ----------

export interface FormulaPlotSeriesPoint {
  x: number;
  y: number | null;
  dyDx: number | null;
  gY: number | null;
}

export interface FormulaAnalysisResult {
  ok: boolean;
  error?: string;
  points: FormulaPlotSeriesPoint[];
  integralApprox: number | null;
  minY: number | null;
  maxY: number | null;
  approximateRoots: number[];
}

// ---------- Pronunciation, Audio Lesson, Video & Transcript Search ----------

export interface PronunciationPrompt {
  id: string;
  language: string;
  bcp47: string;
  phrase: string;
  ipa: string;
  syllables: string[];
  meaningOrTip: string;
  focusPhoneme: string;
}

export interface PronunciationEvaluationResult {
  targetPhrase: string;
  spokenTranscript: string;
  accuracyScorePct: number;
  wordMatchRatio: number;
  matchedWords: string[];
  missedWords: string[];
  extraWords: string[];
  verdict: 'excellent' | 'good' | 'needs_practice';
  feedback: string;
}

export interface AudioLessonSegment {
  id: string;
  speaker: 'Host' | 'Subject Expert' | 'Recap Coach';
  title: string;
  text: string;
  durationSec: number;
}

export interface AudioLessonItem {
  id: string;
  title: string;
  subject: string;
  description: string;
  segments: AudioLessonSegment[];
  createdAt: string;
}

export interface VideoChapterMarker {
  id: string;
  timeSec: number;
  title: string;
  summary: string;
}

export interface TranscriptCue {
  id: string;
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
}

export interface TranscriptSearchMatch {
  cue: TranscriptCue;
  matchCount: number;
  excerpt: string;
}

// ---------- Citations, Bibliography & Research Reading ----------

export type CitationStyle = 'APA7' | 'MLA9' | 'Chicago' | 'Harvard' | 'IEEE';

export type CitationSourceKind = 'journal' | 'book' | 'website' | 'conference' | 'dataset';

export interface BibliographyEntry {
  id: string;
  kind: CitationSourceKind;
  authors: string[]; // e.g. ["Marie Curie", "Pierre Curie"]
  title: string;
  year: string;
  containerOrPublisher: string; // journal name, publisher, or site name
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  accessedDate?: string;
  tags: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FormattedCitationOutput {
  style: CitationStyle;
  inText: string;
  reference: string;
  warnings: string[];
}

export interface ReadingCheckpointQuestion {
  id: string;
  sectionIndex: number;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  evidenceQuote: string;
}

export interface ResearchArticle {
  id: string;
  title: string;
  discipline: string;
  authorsLabel: string;
  year: string;
  sourceRefIds: string[];
  sections: Array<{
    heading: string;
    body: string;
    citationKeys: string[];
  }>;
  checkpoints: ReadingCheckpointQuestion[];
}

export interface DeepLearningWorkspaceState {
  version: number;
  experimentHypotheses: Record<string, string>;
  experimentTrials: ExperimentTrialRecord[];
  bibliography: BibliographyEntry[];
  audioLessons: AudioLessonItem[];
  pronunciationHistory: Array<{
    id: string;
    promptId: string;
    phrase: string;
    scorePct: number;
    recordedAt: string;
  }>;
  completedCheckpoints: Record<string, { selectedIndex: number; isCorrect: boolean; answeredAt: string }>;
  savedResearchNotes: Array<{
    id: string;
    articleId: string;
    quote: string;
    commentary: string;
    citationIds: string[];
    createdAt: string;
  }>;
  pinnedParagraphKeys?: string[];
  readSectionKeys?: string[];
  dictatedNotesCount: number;
  updatedAt: string;
}
