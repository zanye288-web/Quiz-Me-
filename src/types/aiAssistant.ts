// ============================================================================
// PHASE 4 — ADVANCED AI LEARNING ASSISTANT CANONICAL DOMAIN MODELS
// Provider-independent interfaces, safety & grounding telemetry, and schemas
// covering all 15 pedagogical capabilities.
// ============================================================================

export type AIProviderId = 'gemini' | 'custom_adapter' | 'deterministic_fallback';

export type AssistantFeatureMode =
  | 'socratic_tutor'
  | 'concept_simplifier'
  | 'analogy_generator'
  | 'worked_examples'
  | 'misconception_library'
  | 'learning_conversation'
  | 'explain_my_answer'
  | 'reading_assistant'
  | 'diagram_interpreter'
  | 'voice_companion'
  | 'learning_simulation'
  | 'debate_practice'
  | 'concept_relationships'
  | 'dynamic_scenarios'
  | 'progress_recommendations';

export type SimplificationLevel = 'eli5' | 'foundation' | 'standard' | 'advanced' | 'research';

export interface AIModelProfileConfig {
  id: string;
  providerId: AIProviderId;
  displayName: string;
  modelAlias: string;
  latencyTier: 'instant' | 'fast' | 'balanced' | 'deep';
  supportsMultimodal: boolean;
  maxContextChars: number;
  dailyRequestCap: number;
  dailyTokenCap: number;
}

export interface AIUsageQuotaStatus {
  userKey: string;
  requestsUsedToday: number;
  dailyRequestCap: number;
  tokensUsedToday: number;
  dailyTokenCap: number;
  remainingRequests: number;
  remainingTokens: number;
  resetAtIso: string;
  isExceeded: boolean;
}

export interface ApprovedMaterialSource {
  id: string;
  title: string;
  subject: string;
  type: string;
  contentMarkdown: string;
  summary?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  ownerId?: string;
  isApprovedForAI: boolean;
  isPrivate: boolean;
  sections?: Array<{ id: string; title: string }>;
}

export interface GroundedCitation {
  materialId: string;
  sourceTitle: string;
  sourceUrl?: string;
  sectionId?: string;
  quotedSpan: string;
  verifiedAgainstSource: boolean;
  matchConfidence: number; // 0..100
}

export interface SeparatedClaimBlock {
  statement: string;
  origin: 'source_supported' | 'generated_explanation';
  citations: GroundedCitation[];
  confidenceLabel: 'verified_in_source' | 'supplemental_reasoning' | 'unverified_needs_review';
}

export interface PromptInjectionScanResult {
  detected: boolean;
  riskLevel: 'none' | 'low' | 'elevated' | 'high';
  patternsMatched: string[];
  sanitizedText: string;
}

export interface SafetyAndGroundingEnvelope {
  approvedSourcesCount: number;
  blockedPrivateSourcesCount: number;
  blockedUnapprovedSourcesCount: number;
  approvedSourceRefs: Array<{ id: string; title: string; sourceUrl?: string }>;
  promptInjectionScan: {
    detected: boolean;
    riskLevel: 'none' | 'low' | 'elevated' | 'high';
    matchedRules: string[];
  };
  citationValidation: {
    totalCitations: number;
    verifiedCount: number;
    unverifiedCount: number;
    citations: GroundedCitation[];
  };
  sourceSupportedClaims: SeparatedClaimBlock[];
  generatedExplanations: SeparatedClaimBlock[];
  unverifiedClaims: string[];
  authorityDisclaimer: string | null;
  providerUsed: string;
  modelDisplayName: string;
  latencyMs: number;
  usageQuota: AIUsageQuotaStatus;
}

export interface SocraticHintStep {
  hintLevel: number;
  guidingQuestion: string;
  nudge: string;
  revealedAnswer: boolean;
}

export interface SocraticTutorResult {
  mode: 'socratic_tutor';
  guidedPractice: boolean;
  answerWithheld: boolean;
  hintStage: number;
  maxHintStages: number;
  tutorPrompt: string;
  progressiveHints: SocraticHintStep[];
  checkForUnderstandingQuestion: string;
  finalSolution?: string;
}

export interface ConceptSimplifierResult {
  mode: 'concept_simplifier';
  concept: string;
  level: SimplificationLevel;
  plainExplanation: string;
  keyTakeaways: string[];
  factualInvariantsPreserved: string[];
  vocabularyBridges: Array<{ technicalTerm: string; accessibleMeaning: string }>;
}

export interface AnalogyGeneratorResult {
  mode: 'analogy_generator';
  concept: string;
  targetDomain: string;
  analogyTitle: string;
  storyExplanation: string;
  structuralMapping: Array<{ conceptComponent: string; analogyComponent: string; role: string }>;
  whereAnalogyBreaksDown: string[];
}

export interface WorkedExampleStep {
  stepNumber: number;
  title: string;
  reasoning: string;
  expression?: string;
  expectedValue?: string;
  verifiedByDeterministicMath: boolean | null;
  computedValue?: number;
  discrepancyNote?: string;
  unitCheck?: string;
}

export interface WorkedExampleResult {
  mode: 'worked_examples';
  problemStatement: string;
  subject: string;
  steps: WorkedExampleStep[];
  finalAnswer: string;
  numericalVerification: {
    checkedSteps: number;
    verifiedSteps: number;
    failedSteps: number;
    allVerified: boolean;
    warnings: string[];
  };
}

export interface MisconceptionEntry {
  id: string;
  concept: string;
  subject: string;
  misconception: string;
  whyLearnersThinkThis: string;
  correctMentalModel: string;
  diagnosticQuestion: string;
  correctionTip: string;
  occurrencesCount: number;
  sourceMaterialId?: string;
  sourceType: 'quiz_mistake' | 'ai_diagnosed' | 'learner_reported';
  createdAt: string;
  updatedAt: string;
}

export interface ExplainMyAnswerResult {
  mode: 'explain_my_answer';
  questionText: string;
  learnerAnswer: string;
  isCorrect: boolean;
  verdictLabel: 'correct' | 'partially_correct' | 'incorrect' | 'insufficient_evidence';
  divergenceStep: string;
  strengthsInReasoning: string[];
  specificGaps: string[];
  nextMicroExercise: string;
}

export interface ReadingAssistantResult {
  mode: 'reading_assistant';
  materialId: string;
  materialTitle: string;
  answerSummary: string;
  keyDefinitionsFromText: Array<{ term: string; definition: string; sectionRef?: string }>;
  followUpComprehensionQuestions: string[];
}

export interface DiagramInterpretationResult {
  mode: 'diagram_interpreter';
  title: string;
  summary: string;
  components: Array<{ label: string; functionOrMeaning: string; connections: string[] }>;
  processOrCausalFlow: string[];
  potentialMisinterpretations: string[];
  selfCheckQuestions: string[];
}

export interface LearningSimulationState {
  simulationId: string;
  title: string;
  subject: string;
  scenarioBrief: string;
  turnNumber: number;
  maxTurns: number;
  completed: boolean;
  score: number;
  environmentMetrics: Array<{ label: string; value: string; status: 'optimal' | 'caution' | 'critical' }>;
  narrativeOutcome: string;
  feedbackOnLastDecision?: string;
  availableChoices: Array<{ id: string; label: string; rationaleHint: string }>;
  debriefSummary?: string;
}

export interface DebateRoundTurn {
  round: number;
  speaker: 'learner' | 'ai_opponent';
  stance: 'pro' | 'con';
  argument: string;
  evidenceCited: string[];
  rhetoricalScore?: number;
  factualAccuracyScore?: number;
  logicalStructureScore?: number;
  supportingEvidenceScore?: number;
  logicalCritique?: string;
  fallacyFlags?: string[];
}

export interface DebateSessionState {
  debateId: string;
  motion: string;
  learnerStance: 'pro' | 'con';
  aiStance: 'pro' | 'con';
  round: number;
  maxRounds: number;
  completed: boolean;
  turns: DebateRoundTurn[];
  overallRubric?: {
    factualAccuracy: number;
    logicalStructure: number;
    supportingEvidence: number;
    evidenceQuality: number;
    logicalConsistency: number;
    rebuttalPrecision: number;
    coachSummary: string;
  };
}

export interface ConceptRelationshipEdge {
  fromConcept: string;
  toConcept: string;
  relationshipType: 'prerequisite' | 'causal' | 'contrast' | 'application' | 'analogy';
  explanation: string;
  linkedMaterialId?: string;
}

export interface ConceptRelationshipResult {
  mode: 'concept_relationships';
  focalConcept: string;
  edges: ConceptRelationshipEdge[];
  suggestedStudyOrder: string[];
}

export interface DynamicScenarioChallenge {
  mode: 'dynamic_scenarios';
  title: string;
  setting: string;
  academicLevel: string;
  challengePrompt: string;
  constraints: string[];
  decisionOptions: Array<{
    id: string;
    action: string;
    consequencePreview: string;
    isBestPractice: boolean;
    explanation: string;
  }>;
  transferPrinciple: string;
}

export interface LearningProgressRecommendationItem {
  id: string;
  priority: 'high' | 'medium' | 'maintenance';
  title: string;
  rationale: string;
  targetSubject: string;
  targetTopic: string;
  recommendedAction: 'socratic_practice' | 'review_material' | 'quiz_drill' | 'misconception_repair' | 'worked_example';
  linkedMaterialId?: string;
  estimatedMinutes: number;
}

export interface LearningProgressRecommendationResult {
  mode: 'progress_recommendations';
  readinessScore: number;
  focusTheme: string;
  recommendations: LearningProgressRecommendationItem[];
}

export interface ConversationMessage {
  id: string;
  sender: 'learner' | 'assistant';
  text: string;
  timestamp: string;
  groundingSummary?: {
    verifiedCitations: number;
    unverifiedClaims: number;
    providerUsed: string;
  };
}

export interface LearningConversationThread {
  id: string;
  title: string;
  subject: string;
  approvedMaterialIds: string[];
  messages: ConversationMessage[];
  updatedAt: string;
}

export interface SafetyReportRecord {
  id: string;
  featureMode: AssistantFeatureMode;
  reportedClaim: string;
  correctionSuggestion: string;
  category: 'factual_error' | 'citation_mismatch' | 'math_error' | 'scope_boundary' | 'safety_concern';
  providerUsed?: string;
  createdAt: string;
  status: 'logged' | 'applied_to_misconceptions';
}

export interface AIAssistantWorkspaceState {
  version: number; // Numeric version required for Firestore adaptive_state rules
  activeModelProfileId: string;
  approvedMaterialIds: string[];
  privateMaterialIds: string[];
  conversations: LearningConversationThread[];
  activeConversationId: string;
  misconceptions: MisconceptionEntry[];
  safetyReports: SafetyReportRecord[];
  lastUpdatedAt: string;
}
