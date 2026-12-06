// ============================================================================
// PHASE 12 — CLIENT SERVICE & HARDWARE PROBE FOR EXPERIMENTAL LEARNING
// API wrappers (/api/v1/experimental/*), localStorage + Firestore persistence,
// and client-side WebGL/WebXR/Camera capability probing.
// ============================================================================

import { auth } from '../lib/firebase';
import {
  saveDigitalTwinToFirestore,
  saveKnowledgeGraphToFirestore,
} from './firestore';
import type {
  ARExperiencePreset,
  AdvancedPredictionsReport,
  ConceptDiscoveryProposal,
  CrossSubjectConnection,
  DeveloperPortalCatalog,
  DeviceCapabilitiesProbe,
  DynamicScenarioDefinition,
  DynamicScenarioEvaluationResult,
  EducationalWorldPreset,
  KnowledgeEvidenceItem,
  KnowledgeRelationKind,
  PersonalDigitalTwin,
  PersonalKnowledgeGraphState,
} from '../types/experimentalLearning';

const GRAPH_LOCAL_KEY = 'quizme_phase12_knowledge_graph_v1';
const TWIN_LOCAL_KEY = 'quizme_phase12_digital_twin_v1';

async function experimentalFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Guest preview fallback
    }
  }
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Experimental API failed with status ${res.status}`);
  }
  return data as T;
}

export function saveKnowledgeGraphLocally(graph: PersonalKnowledgeGraphState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GRAPH_LOCAL_KEY, JSON.stringify(graph));
    }
  } catch {
    // Ignore storage quota errors
  }
  if (auth.currentUser?.uid) {
    void saveKnowledgeGraphToFirestore(auth.currentUser.uid, graph);
  }
}

export function loadKnowledgeGraphLocally(): PersonalKnowledgeGraphState | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(GRAPH_LOCAL_KEY);
      if (raw) return JSON.parse(raw) as PersonalKnowledgeGraphState;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

export function saveDigitalTwinLocally(twin: PersonalDigitalTwin): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TWIN_LOCAL_KEY, JSON.stringify(twin));
    }
  } catch {
    // Ignore
  }
  if (auth.currentUser?.uid) {
    void saveDigitalTwinToFirestore(auth.currentUser.uid, twin);
  }
}

export function loadDigitalTwinLocally(): PersonalDigitalTwin | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(TWIN_LOCAL_KEY);
      if (raw) return JSON.parse(raw) as PersonalDigitalTwin;
    }
  } catch {
    // Ignore
  }
  return null;
}

export const experimentalLearningClient = {
  async getKnowledgeGraph(): Promise<PersonalKnowledgeGraphState> {
    const res = await experimentalFetch<{ success: boolean; graph: PersonalKnowledgeGraphState }>(
      '/experimental/knowledge-graph'
    );
    saveKnowledgeGraphLocally(res.graph);
    return res.graph;
  },

  async upsertKnowledgeNode(input: {
    id?: string;
    label: string;
    subject: string;
    masteryPct?: number;
    description?: string;
    prerequisites?: string[];
  }): Promise<PersonalKnowledgeGraphState> {
    const res = await experimentalFetch<{ success: boolean; graph: PersonalKnowledgeGraphState }>(
      '/experimental/knowledge-graph/nodes',
      { method: 'POST', body: JSON.stringify(input) }
    );
    saveKnowledgeGraphLocally(res.graph);
    return res.graph;
  },

  async addKnowledgeEdge(input: {
    fromNodeId: string;
    toNodeId: string;
    relationship: KnowledgeRelationKind;
    rationale: string;
    strength?: number;
  }): Promise<PersonalKnowledgeGraphState> {
    const res = await experimentalFetch<{ success: boolean; graph: PersonalKnowledgeGraphState }>(
      '/experimental/knowledge-graph/edges',
      { method: 'POST', body: JSON.stringify(input) }
    );
    saveKnowledgeGraphLocally(res.graph);
    return res.graph;
  },

  async attachEvidence(
    nodeId: string,
    evidence: Omit<KnowledgeEvidenceItem, 'id' | 'recordedAt'>
  ): Promise<PersonalKnowledgeGraphState> {
    const res = await experimentalFetch<{ success: boolean; graph: PersonalKnowledgeGraphState }>(
      `/experimental/knowledge-graph/nodes/${encodeURIComponent(nodeId)}/evidence`,
      { method: 'POST', body: JSON.stringify(evidence) }
    );
    saveKnowledgeGraphLocally(res.graph);
    return res.graph;
  },

  getPrerequisiteChain(nodeId: string) {
    return experimentalFetch<{
      success: boolean;
      targetNodeId: string;
      orderedPrerequisiteIds: string[];
      orderedLabels: string[];
      traversalMs: number;
    }>(`/experimental/knowledge-graph/prerequisites/${encodeURIComponent(nodeId)}`);
  },

  discoverConcepts(input: { focalConcept: string; subject: string; notesOrContext?: string }) {
    return experimentalFetch<{
      success: boolean;
      maturity: 'experimental';
      proposals: ConceptDiscoveryProposal[];
    }>('/experimental/knowledge-graph/discover', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async acceptConceptProposal(
    proposal: ConceptDiscoveryProposal
  ): Promise<PersonalKnowledgeGraphState> {
    const res = await experimentalFetch<{ success: boolean; graph: PersonalKnowledgeGraphState }>(
      '/experimental/knowledge-graph/discover/accept',
      { method: 'POST', body: JSON.stringify(proposal) }
    );
    saveKnowledgeGraphLocally(res.graph);
    return res.graph;
  },

  listCrossSubjectConnections(subject = 'all') {
    const q = new URLSearchParams({ subject });
    return experimentalFetch<{
      success: boolean;
      connections: CrossSubjectConnection[];
    }>(`/experimental/cross-subject-connections?${q.toString()}`);
  },

  listDynamicScenarios() {
    return experimentalFetch<{
      success: boolean;
      scenarios: DynamicScenarioDefinition[];
    }>('/experimental/dynamic-scenarios');
  },

  evaluateDynamicScenarioStep(scenarioId: string, stageNumber: number, optionId: string) {
    return experimentalFetch<{
      success: boolean;
      evaluation: DynamicScenarioEvaluationResult;
    }>(`/experimental/dynamic-scenarios/${encodeURIComponent(scenarioId)}/evaluate`, {
      method: 'POST',
      body: JSON.stringify({ stageNumber, optionId }),
    });
  },

  async getDigitalTwin(): Promise<PersonalDigitalTwin> {
    const res = await experimentalFetch<{ success: boolean; twin: PersonalDigitalTwin }>(
      '/experimental/digital-twin'
    );
    saveDigitalTwinLocally(res.twin);
    return res.twin;
  },

  async overrideDigitalTwin(patch: {
    inferredPaceMinutesPerSession?: number;
    preferredModality?: PersonalDigitalTwin['preferredModality'];
    fatigueThresholdMinutes?: number;
    growthFocusSubjects?: string[];
    learnerDeclaredGoals?: string[];
    reason: string;
  }): Promise<PersonalDigitalTwin> {
    const res = await experimentalFetch<{ success: boolean; twin: PersonalDigitalTwin }>(
      '/experimental/digital-twin',
      { method: 'PATCH', body: JSON.stringify(patch) }
    );
    saveDigitalTwinLocally(res.twin);
    return res.twin;
  },

  getPredictions(
    subjects: Array<{
      subject: string;
      masteryPct: number;
      attemptCount: number;
      daysSinceLastReview?: number;
    }>
  ) {
    return experimentalFetch<{ success: boolean; report: AdvancedPredictionsReport }>(
      '/experimental/predictions',
      { method: 'POST', body: JSON.stringify({ subjects }) }
    );
  },

  getDeveloperDocs() {
    return experimentalFetch<{ success: boolean; catalog: DeveloperPortalCatalog }>(
      '/experimental/developer-docs'
    );
  },
};

// ----------------------------------------------------------------------------
// Hardware / WebXR / WebGL / Reduced-Motion Probe (Features 5, 6, 13)
// ----------------------------------------------------------------------------

export function evaluateCapabilitiesSnapshot(input: {
  webglSupported: boolean;
  isSoftwareWebGL: boolean;
  rendererLabel: string;
  webXrArSupported: boolean;
  cameraPermissionApiAvailable: boolean;
  prefersReducedMotion: boolean;
  hardwareConcurrency?: number;
}): DeviceCapabilitiesProbe {
  const cores = input.hardwareConcurrency ?? 4;
  let recommendedMode: DeviceCapabilitiesProbe['recommendedMode'] = 'webgl_spatial_fallback';
  let fallbackReason = 'Spatial WebGL tabletop anchor mode active (no WebXR AR headset detected).';

  if (input.prefersReducedMotion || !input.webglSupported) {
    recommendedMode = 'accessible_2d_fallback';
    fallbackReason = !input.webglSupported
      ? 'WebGL context unavailable; switched to accessible 2D spatial diagram + table.'
      : 'Prefers-Reduced-Motion enabled; using calm 2D spatial placement mode.';
  } else if (input.webXrArSupported && !input.isSoftwareWebGL) {
    recommendedMode = 'immersive_ar';
    fallbackReason = 'WebXR immersive-ar session supported on this device.';
  } else if (input.isSoftwareWebGL) {
    recommendedMode = 'webgl_spatial_fallback';
    fallbackReason =
      'Software WebGL renderer detected; DPR capped and demand-driven rendering engaged.';
  }

  return {
    webglSupported: input.webglSupported,
    isSoftwareWebGL: input.isSoftwareWebGL,
    rendererLabel: input.rendererLabel,
    webXrArSupported: input.webXrArSupported,
    cameraPermissionApiAvailable: input.cameraPermissionApiAvailable,
    prefersReducedMotion: input.prefersReducedMotion,
    hardwareConcurrency: cores,
    recommendedMode,
    fallbackReason,
  };
}

export async function probeDeviceCapabilities(): Promise<DeviceCapabilitiesProbe> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return evaluateCapabilitiesSnapshot({
      webglSupported: false,
      isSoftwareWebGL: true,
      rendererLabel: 'ssr-headless',
      webXrArSupported: false,
      cameraPermissionApiAvailable: false,
      prefersReducedMotion: true,
      hardwareConcurrency: 2,
    });
  }

  const prefersReducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  );
  const cameraPermissionApiAvailable = Boolean(
    typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia
  );

  let webglSupported = false;
  let isSoftwareWebGL = false;
  let rendererLabel = 'unavailable';

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      webglSupported = true;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      rendererLabel = unmasked || String(gl.getParameter(gl.RENDERER) || 'webgl');
      isSoftwareWebGL = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(
        rendererLabel
      );
    }
  } catch {
    webglSupported = false;
  }

  let webXrArSupported = false;
  try {
    const navXr = (navigator as unknown as { xr?: { isSessionSupported?: (m: string) => Promise<boolean> } }).xr;
    if (navXr?.isSessionSupported) {
      webXrArSupported = await navXr.isSessionSupported('immersive-ar');
    }
  } catch {
    webXrArSupported = false;
  }

  return evaluateCapabilitiesSnapshot({
    webglSupported,
    isSoftwareWebGL,
    rendererLabel,
    webXrArSupported,
    cameraPermissionApiAvailable,
    prefersReducedMotion,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
  });
}

// ----------------------------------------------------------------------------
// Curated AR Presets (Feature 6) & Educational Worlds Presets (Feature 13)
// ----------------------------------------------------------------------------

export const AR_EXPERIENCE_PRESETS: ARExperiencePreset[] = [
  {
    id: 'ar_carbon_orbital',
    title: 'Carbon-12 Spatial Orbital Stage',
    discipline: 'Chemistry',
    maturity: 'experimental',
    targetAnchorDescription: 'Desk surface anchor (0.45 m tabletop scale)',
    physicalScaleNote: '1:10¹⁰ magnified schematic (nucleus enlarged for visibility; not to nuclear scale).',
    keyObservations: [
      'Inspect perpendicular valence shell rings in 3D space.',
      'Adjust spatial placement offset and inspect tetrahedral vs planar bonding angles.',
    ],
    modelKind: 'atom_orbital',
  },
  {
    id: 'ar_dna_duplex',
    title: 'DNA Double-Helix Tabletop Walkaround',
    discipline: 'Biology',
    maturity: 'experimental',
    targetAnchorDescription: 'Horizontal study plane anchor (0.60 m height)',
    physicalScaleNote: 'Major vs minor groove spacing scaled 10⁹× for spatial inspection.',
    keyObservations: [
      'Trace antiparallel sugar-phosphate backbones around the helical axis.',
      'Verify base-pair rung spacing across a full 360° helical turn.',
    ],
    modelKind: 'dna_helix',
  },
  {
    id: 'ar_kepler_orrery',
    title: 'Inner Solar Resonance Orrery',
    discipline: 'Astronomy',
    maturity: 'experimental',
    targetAnchorDescription: 'Room floor or wide desk anchor (0.80 m radius)',
    physicalScaleNote: 'Orbital radii compressed logarithmically; Kepler period ratios preserved.',
    keyObservations: [
      'Observe how inner planets sweep faster angular velocities per unit time.',
      'Test scale zoom with keyboard or pointer without losing orbital plane alignment.',
    ],
    modelKind: 'planetary_orrery',
  },
];

export const EDUCATIONAL_WORLD_PRESETS: EducationalWorldPreset[] = [
  {
    id: 'world_physics_observatory',
    title: 'Galileo Kinematics Observatory',
    subtitle: 'Explore three interconnected landmarks linking parabolic trajectories, harmonic pendulums, and orbital velocity.',
    maturity: 'experimental',
    biomeTheme: 'observatory',
    landmarks: [
      {
        id: 'lm_proj_arch',
        title: 'Parabolic Launch Arch',
        subject: 'Physics',
        position: [-3.2, 0.9, -1.8],
        conceptSummary: 'Horizontal velocity remains constant while gravity accelerates vertical velocity at -g.',
        inquiryPrompt: 'Why do complementary angles (30° and 60°) yield identical vacuum horizontal ranges?',
        colorHex: '#0d9488',
      },
      {
        id: 'lm_pendulum_tower',
        title: 'Isochronous Pendulum Tower',
        subject: 'Physics',
        position: [0, 1.3, -3.4],
        conceptSummary: 'Small-angle period T = 2π√(L/g) depends on length and gravity, independent of bob mass.',
        inquiryPrompt: 'How does quadrupling pendulum length affect oscillation frequency?',
        colorHex: '#6366f1',
      },
      {
        id: 'lm_kepler_dome',
        title: 'Kepler Orbital Dome',
        subject: 'Astronomy',
        position: [3.2, 1.1, -1.6],
        conceptSummary: 'Elliptical orbits sweep equal areas in equal times due to conservation of angular momentum.',
        inquiryPrompt: 'Where along an elliptical orbit is instantaneous kinetic energy highest?',
        colorHex: '#f59e0b',
      },
    ],
  },
  {
    id: 'world_molecular_courtyard',
    title: 'Molecular Synthesis Courtyard',
    subtitle: 'Navigate atomic bonding pavilions connecting covalent geometry, buffer equilibria, and enzymatic catalysis.',
    maturity: 'experimental',
    biomeTheme: 'molecular_courtyard',
    landmarks: [
      {
        id: 'lm_tetra_lattice',
        title: 'sp³ Tetrahedral Pavilion',
        subject: 'Chemistry',
        position: [-3.0, 0.9, -1.5],
        conceptSummary: 'Electron pair repulsion spaces four single bonds evenly at 109.5° in diamond networks.',
        inquiryPrompt: 'Why does diamond exhibit isotropic rigidity compared to layered graphite?',
        colorHex: '#0ea5e9',
      },
      {
        id: 'lm_buffer_fountain',
        title: 'Equilibrium Buffer Basin',
        subject: 'Chemistry',
        position: [0.2, 0.8, -3.2],
        conceptSummary: 'Conjugate acid-base pairs resist pH drift when [A⁻]/[HA] remains near unity.',
        inquiryPrompt: 'What happens to buffer capacity when strong base shifts pH more than 1 unit above pKa?',
        colorHex: '#10b981',
      },
      {
        id: 'lm_catalyst_arch',
        title: 'Activation Barrier Gate',
        subject: 'Biology',
        position: [3.1, 1.0, -1.5],
        conceptSummary: 'Catalysts lower transition-state activation energy without altering net ΔG.',
        inquiryPrompt: 'Why can enzymes accelerate equilibrium attainment without shifting final product yield?',
        colorHex: '#ec4899',
      },
    ],
  },
];
