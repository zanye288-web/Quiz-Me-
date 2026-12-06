// ============================================================================
// PHASE 12 — ADVANCED & EXPERIMENTAL LEARNING TECHNOLOGY DOMAIN CONTRACTS
// Shared across client & server for knowledge graph, dynamic scenarios,
// digital twin, predictions, 3D/AR/educational worlds, developer docs, & SSO.
// ============================================================================

import type { UserRole } from '../domain/sharedModels';

export type ReleaseMaturityLevel = 'experimental' | 'beta' | 'stable';

export interface Phase12FeatureMaturity {
  id:
    | 'personal_knowledge_graph'
    | 'ai_learning_simulation'
    | 'virtual_laboratory'
    | 'ai_debate_practice'
    | 'interactive_3d_models'
    | 'ar_learning_experiences'
    | 'concept_relationship_discovery'
    | 'dynamic_learning_scenarios'
    | 'research_reading_workspace'
    | 'personal_digital_twin'
    | 'advanced_learning_predictions'
    | 'cross_subject_connections'
    | 'interactive_educational_worlds'
    | 'developer_documentation_portal'
    | 'institution_sso';
  label: string;
  maturity: ReleaseMaturityLevel;
  caveat: string;
}

export const SIMULATION_CONTROLLED_DISCLAIMER =
  'Controlled Computational Simulation — Mathematical models approximate idealized classroom conditions and do not replace empirical physical proof or certified lab instruments.';

export const HIGH_STAKES_PROHIBITION_NOTICE =
  'Decision Advisory Only — Personal Digital Twin states and learning forecasts are strictly prohibited from high-stakes admissions, grading, disciplinary, or hiring decisions.';

export const PREDICTIONS_ESTIMATE_DISCLAIMER =
  'Estimate Only — Retention and mastery trajectories are statistical estimates derived from your past quiz spacing and attempt variance, not deterministic guarantees.';

export const PHASE12_MATURITY_CATALOG: Phase12FeatureMaturity[] = [
  {
    id: 'personal_knowledge_graph',
    label: 'Personal Knowledge Graph',
    maturity: 'beta',
    caveat: 'Prerequisite and mastery edges combine deterministic curriculum links with learner-verified evidence.',
  },
  {
    id: 'ai_learning_simulation',
    label: 'AI Learning Simulation',
    maturity: 'beta',
    caveat: 'Bounded by explicit scientific/policy invariants and teacher-authored rule boundaries.',
  },
  {
    id: 'virtual_laboratory',
    label: 'Virtual Laboratory',
    maturity: 'stable',
    caveat: SIMULATION_CONTROLLED_DISCLAIMER,
  },
  {
    id: 'ai_debate_practice',
    label: 'AI Debate Practice (3-Pillar Rubric)',
    maturity: 'beta',
    caveat: 'Evaluates Factual Accuracy, Logical Structure, and Supporting Evidence independently.',
  },
  {
    id: 'interactive_3d_models',
    label: 'Interactive 3D Learning Models',
    maturity: 'stable',
    caveat: 'Auto-adapts to software WebGL and provides 2D SVG + accessible data-table fallbacks.',
  },
  {
    id: 'ar_learning_experiences',
    label: 'AR Learning Experiences',
    maturity: 'experimental',
    caveat: 'Uses WebXR/camera when permitted; automatically falls back to spatial WebGL/2D placement on unsupported devices.',
  },
  {
    id: 'concept_relationship_discovery',
    label: 'AI Concept Relationship Discovery',
    maturity: 'experimental',
    caveat: 'Proposed links require learner confirmation before entering your permanent Personal Knowledge Graph.',
  },
  {
    id: 'dynamic_learning_scenarios',
    label: 'Dynamic Learning Scenarios',
    maturity: 'beta',
    caveat: 'Verified against deterministic boundary conditions so scenarios remain scientifically coherent.',
  },
  {
    id: 'research_reading_workspace',
    label: 'Research Reading Workspace',
    maturity: 'stable',
    caveat: 'Split-screen evidence verification supports paragraph pinning and claim-to-citation tracking.',
  },
  {
    id: 'personal_digital_twin',
    label: 'Personal Learning Digital Twin',
    maturity: 'experimental',
    caveat: HIGH_STAKES_PROHIBITION_NOTICE,
  },
  {
    id: 'advanced_learning_predictions',
    label: 'Advanced Learning Predictions',
    maturity: 'experimental',
    caveat: PREDICTIONS_ESTIMATE_DISCLAIMER,
  },
  {
    id: 'cross_subject_connections',
    label: 'Intelligent Cross-Subject Connections',
    maturity: 'beta',
    caveat: 'Curated structural isomorphisms and bridges across STEM, humanities, and quantitative reasoning.',
  },
  {
    id: 'interactive_educational_worlds',
    label: 'Interactive Educational Worlds',
    maturity: 'experimental',
    caveat: 'Procedural Three.js micro-worlds with 2D reduced-motion schematic fallback for low-power hardware.',
  },
  {
    id: 'developer_documentation_portal',
    label: 'Developer Documentation Portal',
    maturity: 'stable',
    caveat: 'Documents public v1 endpoints, webhook HMAC verification, Plugin SDK hooks, and SSO specs without exposing secrets.',
  },
  {
    id: 'institution_sso',
    label: 'Institution Single Sign-On (OIDC / SAML 2.0)',
    maturity: 'beta',
    caveat: 'Enforces HTTPS, SSRF protections, AES-256-GCM encrypted write-only credentials, and strict tenant isolation.',
  },
];

// ----------------------------------------------------------------------------
// 1. Personal Knowledge Graph, Concept Discovery & Cross-Subject Connections
// ----------------------------------------------------------------------------

export type KnowledgeRelationKind =
  | 'prerequisite'
  | 'reinforces'
  | 'cross_subject_bridge'
  | 'misconception_risk'
  | 'applied_in';

export interface KnowledgeEvidenceItem {
  id: string;
  kind: 'quiz_attempt' | 'lab_trial' | 'research_note' | 'self_attestation';
  summary: string;
  accuracyPct?: number;
  recordedAt: string;
}

export interface PersonalKnowledgeNode {
  id: string;
  label: string;
  subject: string;
  masteryPct: number; // 0..100
  confidenceLevel: 'low' | 'moderate' | 'high';
  description: string;
  prerequisites: string[];
  evidence: KnowledgeEvidenceItem[];
  source: 'curriculum' | 'learner_created' | 'discovered_accepted';
  updatedAt: string;
}

export interface PersonalKnowledgeEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  relationship: KnowledgeRelationKind;
  rationale: string;
  strength: number; // 0..1
  crossSubject: boolean;
  verifiedByLearner: boolean;
}

export interface CrossSubjectConnection {
  id: string;
  title: string;
  fromSubject: string;
  fromConcept: string;
  toSubject: string;
  toConcept: string;
  sharedPrinciple: string;
  realWorldTransfer: string;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
}

export interface ConceptDiscoveryProposal {
  id: string;
  fromConcept: string;
  fromSubject: string;
  toConcept: string;
  toSubject: string;
  relationship: KnowledgeRelationKind;
  explanation: string;
  sharedMechanism: string;
  confidencePct: number;
  maturity: ReleaseMaturityLevel;
}

export interface PersonalKnowledgeGraphState {
  version: number;
  nodes: PersonalKnowledgeNode[];
  edges: PersonalKnowledgeEdge[];
  acceptedProposalIds: string[];
  updatedAt: string;
}

// ----------------------------------------------------------------------------
// 2. Dynamic Learning Scenarios & Simulation Invariant Verification
// ----------------------------------------------------------------------------

export interface DynamicScenarioConstraintCheck {
  invariantId: string;
  label: string;
  passed: boolean;
  measuredValue: string;
  expectedBound: string;
}

export interface DynamicScenarioOption {
  id: string;
  label: string;
  parameterDeltaSummary: string;
  outcomeNarrative: string;
  scoreDelta: number;
  preservesInvariants: boolean;
  constraintChecks: DynamicScenarioConstraintCheck[];
  pedagogicalTakeaway: string;
}

export interface DynamicScenarioStage {
  stageNumber: number;
  situationPrompt: string;
  stateVariables: Array<{ label: string; value: string; status: 'optimal' | 'caution' | 'critical' }>;
  options: DynamicScenarioOption[];
}

export interface DynamicScenarioDefinition {
  id: string;
  title: string;
  discipline: 'Chemistry' | 'Physics' | 'Biology' | 'Economics' | 'Systems';
  maturity: ReleaseMaturityLevel;
  simulationDisclaimer: string;
  overview: string;
  coreInvariants: string[];
  stages: DynamicScenarioStage[];
}

export interface DynamicScenarioEvaluationResult {
  scenarioId: string;
  stageNumber: number;
  chosenOptionId: string;
  invariantsPassed: boolean;
  checks: DynamicScenarioConstraintCheck[];
  outcomeNarrative: string;
  pedagogicalTakeaway: string;
  scoreDelta: number;
  simulationDisclaimer: string;
}

// ----------------------------------------------------------------------------
// 3. Personal Digital Twin & Advanced Learning Predictions
// ----------------------------------------------------------------------------

export interface DigitalTwinOverrideEntry {
  id: string;
  field: string;
  previousValue: string;
  newValue: string;
  reason: string;
  overriddenAt: string;
}

export interface DigitalTwinSignalEvidence {
  signalId: string;
  label: string;
  observedValue: string;
  dataPointsUsed: number;
  explanation: string;
}

export interface PersonalDigitalTwin {
  version: number;
  userId: string;
  maturity: ReleaseMaturityLevel;
  highStakesDecisionAllowed: false;
  highStakesProhibitionNotice: string;
  inferredPaceMinutesPerSession: number;
  preferredModality: 'visual' | 'Socratic' | 'worked_examples' | 'hands_on_lab';
  retentionHalfLifeDays: number;
  fatigueThresholdMinutes: number;
  strongestSubjects: string[];
  growthFocusSubjects: string[];
  learnerDeclaredGoals: string[];
  evidenceTrail: DigitalTwinSignalEvidence[];
  overrides: DigitalTwinOverrideEntry[];
  lastUpdatedAt: string;
}

export interface LearningPredictionPoint {
  dayOffset: number;
  label: string;
  projectedRetentionPct: number;
  lowerBoundPct: number;
  upperBoundPct: number;
  recommendedReview: boolean;
}

export interface SubjectPredictionForecast {
  subject: string;
  currentMasteryPct: number;
  predictedMasteryIn14DaysPct: number;
  confidenceInterval80Pct: [number, number];
  forgettingRisk: 'low' | 'moderate' | 'elevated';
  optimalReviewInDays: number;
  formulaSummary: string;
  trajectory: LearningPredictionPoint[];
}

export interface AdvancedPredictionsReport {
  estimateOnly: true;
  maturity: ReleaseMaturityLevel;
  disclaimerBanner: string;
  highStakesNotice: string;
  generatedAt: string;
  sampleSizeQuizzes: number;
  overallReadinessEstimatePct: number;
  uncertaintyMarginPct: number;
  subjectForecasts: SubjectPredictionForecast[];
}

// ----------------------------------------------------------------------------
// 4. AR Learning Experiences & Interactive Educational Worlds
// ----------------------------------------------------------------------------

export interface DeviceCapabilitiesProbe {
  webglSupported: boolean;
  isSoftwareWebGL: boolean;
  rendererLabel: string;
  webXrArSupported: boolean;
  cameraPermissionApiAvailable: boolean;
  prefersReducedMotion: boolean;
  hardwareConcurrency: number;
  recommendedMode: 'immersive_ar' | 'webgl_spatial_fallback' | 'accessible_2d_fallback';
  fallbackReason: string;
}

export interface ARExperiencePreset {
  id: string;
  title: string;
  discipline: string;
  maturity: ReleaseMaturityLevel;
  targetAnchorDescription: string;
  physicalScaleNote: string;
  keyObservations: string[];
  modelKind: 'atom_orbital' | 'dna_helix' | 'planetary_orrery';
}

export interface EducationalWorldLandmark {
  id: string;
  title: string;
  subject: string;
  position: [number, number, number];
  conceptSummary: string;
  inquiryPrompt: string;
  colorHex: string;
}

export interface EducationalWorldPreset {
  id: string;
  title: string;
  subtitle: string;
  maturity: ReleaseMaturityLevel;
  biomeTheme: 'observatory' | 'molecular_courtyard' | 'calculus_terrain';
  landmarks: EducationalWorldLandmark[];
}

// ----------------------------------------------------------------------------
// 5. Developer Documentation Portal
// ----------------------------------------------------------------------------

export interface DeveloperEndpointDoc {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  scopeRequired: string;
  rateLimitTier: string;
  summary: string;
  requestExample?: string;
  responseExample: string;
}

export interface DeveloperPortalCatalog {
  apiVersion: string;
  authHeaderPattern: string;
  rateLimitHeaders: string[];
  webhookSignatureHeader: string;
  webhookTimestampHeader: string;
  endpoints: DeveloperEndpointDoc[];
  webhookNodeSnippet: string;
  webhookWebCryptoSnippet: string;
  pluginSdkLifecycleHooks: Array<{ hook: string; description: string; permissionRequired: string }>;
  ssoIntegrationGuide: {
    oidcRedirectPathPattern: string;
    samlAcsPathPattern: string;
    securityGuarantees: string[];
  };
}

// ----------------------------------------------------------------------------
// 6. Institution Single Sign-On (OIDC / SAML 2.0)
// ----------------------------------------------------------------------------

export type OrganizationSsoProtocol = 'oidc' | 'saml2';

export interface OrganizationSsoPublicView {
  orgId: string;
  enabled: boolean;
  protocol: OrganizationSsoProtocol;
  enforceForVerifiedDomain: boolean;
  allowedDomains: string[];
  defaultRoleOnProvision: Exclude<UserRole, 'super_admin'>;
  oidc?: {
    issuerUrl: string;
    clientId: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    jwksUri: string;
    clientSecretConfigured: boolean;
    clientSecretLastFour?: string;
  };
  saml?: {
    idpEntityId: string;
    ssoUrl: string;
    spEntityId: string;
    certificateConfigured: boolean;
    certificateFingerprintSha256?: string;
  };
  updatedByUid: string;
  updatedAt: string;
}

export interface OrganizationSsoConfigInput {
  enabled: boolean;
  protocol: OrganizationSsoProtocol;
  enforceForVerifiedDomain: boolean;
  allowedDomains: string[];
  defaultRoleOnProvision: Exclude<UserRole, 'super_admin'>;
  oidc?: {
    issuerUrl: string;
    clientId: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    jwksUri: string;
    clientSecret?: string; // Write-only; never returned verbatim
  };
  saml?: {
    idpEntityId: string;
    ssoUrl: string;
    spEntityId?: string;
    x509CertificatePem?: string; // Write-only; stored encrypted & summarized as SHA-256 fingerprint
  };
}

export interface SsoAssertionVerificationInput {
  email: string;
  claimedRole?: string;
  claimedOrgId?: string;
}

export interface SsoAssertionVerificationResult {
  accepted: boolean;
  orgId: string;
  protocol: OrganizationSsoProtocol;
  emailDomain: string;
  assignedRole: Exclude<UserRole, 'super_admin'>;
  blockedReasons: string[];
  warnings: string[];
  verifiedAt: string;
}
