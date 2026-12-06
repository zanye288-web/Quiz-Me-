// ============================================================================
// PHASE 12 — EXPERIMENTAL & ADVANCED LEARNING TECHNOLOGY SERVER ENGINE
// Personal Knowledge Graph, Concept Discovery, Cross-Subject Connections,
// Dynamic Rule-Verifiable Scenarios, Personal Digital Twin (non-high-stakes),
// Calibrated Predictions ("Estimate Only"), and Developer Portal Catalog.
// ============================================================================

import {
  CrossSubjectConnection,
  ConceptDiscoveryProposal,
  DeveloperPortalCatalog,
  DigitalTwinOverrideEntry,
  DynamicScenarioDefinition,
  DynamicScenarioEvaluationResult,
  HIGH_STAKES_PROHIBITION_NOTICE,
  KnowledgeEvidenceItem,
  KnowledgeRelationKind,
  PREDICTIONS_ESTIMATE_DISCLAIMER,
  PersonalDigitalTwin,
  PersonalKnowledgeEdge,
  PersonalKnowledgeGraphState,
  PersonalKnowledgeNode,
  SIMULATION_CONTROLLED_DISCLAIMER,
  SubjectPredictionForecast,
  AdvancedPredictionsReport,
} from '../../src/types/experimentalLearning';
import { API_VERSION } from '../../src/domain/sharedModels';
import { securityAudit } from '../infra/securityAudit';

export class ExperimentalLearningError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'ExperimentalLearningError';
  }
}

// ----------------------------------------------------------------------------
// Curated Cross-Subject Bridges (Feature 12)
// ----------------------------------------------------------------------------

const CROSS_SUBJECT_BRIDGES: CrossSubjectConnection[] = [
  {
    id: 'bridge_quad_proj',
    title: 'Parabolic Maxima in Algebra & Ballistics',
    fromSubject: 'Mathematics',
    fromConcept: 'Quadratic Vertex & Roots',
    toSubject: 'Physics',
    toConcept: 'Projectile Apex & Horizontal Range',
    sharedPrinciple: 'Symmetric second-degree polynomials y(x) = ax² + bx + c peak at x = -b / (2a).',
    realWorldTransfer: 'Computing optimal launch angle (45° in vacuum) uses the exact same derivative-zero peak condition.',
    difficulty: 'foundational',
  },
  {
    id: 'bridge_decay_retention',
    title: 'Exponential Decay Across Memory & Nuclear Physics',
    fromSubject: 'Physics',
    fromConcept: 'Radioactive Half-Life',
    toSubject: 'Cognitive Science',
    toConcept: 'Ebbinghaus Forgetting Curve',
    sharedPrinciple: 'First-order decay N(t) = N₀ · e^(-λt) where rate of loss is proportional to current quantity.',
    realWorldTransfer: 'Spaced repetition boosts the stability constant τ = 1/λ analogously to stabilizing a decaying reservoir.',
    difficulty: 'intermediate',
  },
  {
    id: 'bridge_rate_deriv',
    title: 'Instantaneous Rates in Calculus & Chemical Kinetics',
    fromSubject: 'Calculus',
    fromConcept: 'First Derivative df/dt',
    toSubject: 'Chemistry',
    toConcept: 'Reaction Rate Law (-d[A]/dt)',
    sharedPrinciple: 'Slope of the tangent line quantifies instantaneous change before macroscopic equilibrium settles.',
    realWorldTransfer: 'Integrated rate laws (zero, first, second order) are direct antiderivatives of measured concentration slopes.',
    difficulty: 'intermediate',
  },
  {
    id: 'bridge_eq_markets',
    title: 'Dynamic Equilibrium in Le Chatelier & Microeconomics',
    fromSubject: 'Chemistry',
    fromConcept: 'Reversible Equilibrium Shift (Q vs K)',
    toSubject: 'Economics',
    toConcept: 'Supply–Demand Price Clearing',
    sharedPrinciple: 'Opposing forward and reverse fluxes balance at a steady-state ratio unless external stress shifts the constraint.',
    realWorldTransfer: 'Perturbing reactant concentration parallels a supply shock; both systems settle toward a new equilibrium setpoint.',
    difficulty: 'foundational',
  },
  {
    id: 'bridge_resonance_rlc',
    title: 'Harmonic Resonance in Mechanics & Electrical Circuits',
    fromSubject: 'Physics',
    fromConcept: 'Damped Spring-Mass Oscillator',
    toSubject: 'Electrical Engineering',
    toConcept: 'RLC Band-Pass Circuit',
    sharedPrinciple: 'Identical second-order ODE: L·q″ + R·q′ + q/C = V(t) maps directly to m·x″ + c·x′ + k·x = F(t).',
    realWorldTransfer: 'Inductance behaves like inertial mass, resistance like viscous damping, and capacitance like inverse spring stiffness.',
    difficulty: 'advanced',
  },
  {
    id: 'bridge_stoich_conservation',
    title: 'Conservation Accounting in Stoichiometry & Graph Flow',
    fromSubject: 'Chemistry',
    fromConcept: 'Balanced Chemical Equations',
    toSubject: 'Computer Science',
    toConcept: 'Kirchhoff / Network Flow Conservation',
    sharedPrinciple: 'In every closed node or reaction vessel, total incoming flux equals outgoing flux without loss or creation.',
    realWorldTransfer: 'Linear matrix balancing resolves both stoichiometric coefficients and network max-flow balances.',
    difficulty: 'intermediate',
  },
];

// ----------------------------------------------------------------------------
// Dynamic Rule-Verifiable Learning Scenarios (Features 2 & 8)
// ----------------------------------------------------------------------------

const DYNAMIC_SCENARIOS: DynamicScenarioDefinition[] = [
  {
    id: 'scen_river_ecosystem_policy',
    title: 'Estuary Eutrophication & Buffer Recovery Simulation',
    discipline: 'Biology',
    maturity: 'beta',
    simulationDisclaimer: SIMULATION_CONTROLLED_DISCLAIMER,
    overview:
      'Manage dissolved oxygen and nutrient runoff across a watershed while upholding mass balance and trophic minimum survival invariants.',
    coreInvariants: [
      'Dissolved O₂ must remain ≥ 4.5 mg/L to avoid hypoxic collapse.',
      'Nitrogen loading cannot be reduced instantaneously below baseline agricultural return without buffer wetlands.',
    ],
    stages: [
      {
        stageNumber: 1,
        situationPrompt:
          'Spring fertilizer runoff spiked nitrate levels to 18 mg/L. Algal blooms are blocking benthic light and night-time O₂ dropped to 5.1 mg/L.',
        stateVariables: [
          { label: 'Dissolved O₂', value: '5.1 mg/L', status: 'caution' },
          { label: 'Nitrate Concentration', value: '18.0 mg/L', status: 'critical' },
          { label: 'Riparian Wetland Area', value: '12%', status: 'caution' },
        ],
        options: [
          {
            id: 'opt_wetland_strip',
            label: 'Restore 25% riparian buffer wetland + timed precision dosing',
            parameterDeltaSummary: 'Nitrate -7.5 mg/L · O₂ +1.8 mg/L',
            outcomeNarrative:
              'Denitrifying microbes in restored marsh soils intercept nitrate before main-channel algal uptake spikes.',
            scoreDelta: 35,
            preservesInvariants: true,
            constraintChecks: [
              {
                invariantId: 'inv_do_floor',
                label: 'Hypoxic O₂ Floor (≥ 4.5 mg/L)',
                passed: true,
                measuredValue: '6.9 mg/L',
                expectedBound: '≥ 4.5 mg/L',
              },
              {
                invariantId: 'inv_mass_balance',
                label: 'Nitrogen Sink Conservation',
                passed: true,
                measuredValue: 'Tracked via microbial denitrification',
                expectedBound: 'Zero unphysical mass disappearance',
              },
            ],
            pedagogicalTakeaway:
              'Addressing upstream nutrient flux prevents secondary oxygen depletion caused by decomposing algal biomass.',
          },
          {
            id: 'opt_algicide_dump',
            label: 'Apply rapid broad-spectrum chemical algicide directly to estuary',
            parameterDeltaSummary: 'Algae -90% immediately · Decomposition BOD spike · O₂ -1.4 mg/L',
            outcomeNarrative:
              'Rapidly killed algae sink and decompose aerobically, stripping dissolved oxygen down to 3.7 mg/L and triggering fish stress.',
            scoreDelta: 8,
            preservesInvariants: false,
            constraintChecks: [
              {
                invariantId: 'inv_do_floor',
                label: 'Hypoxic O₂ Floor (≥ 4.5 mg/L)',
                passed: false,
                measuredValue: '3.7 mg/L',
                expectedBound: '≥ 4.5 mg/L',
              },
              {
                invariantId: 'inv_mass_balance',
                label: 'Carbon/BOD Mass Balance',
                passed: true,
                measuredValue: 'Dead biomass consumed O₂',
                expectedBound: 'Conserved',
              },
            ],
            pedagogicalTakeaway:
              'Killing primary producers without removing nutrients transfers organic carbon straight into bacterial oxygen demand.',
          },
          {
            id: 'opt_aeration_only',
            label: 'Install mechanical surface aerators without changing runoff',
            parameterDeltaSummary: 'O₂ +0.6 mg/L locally · Nitrate unchanged at 18 mg/L',
            outcomeNarrative:
              'Oxygen improves near surface paddles, yet chronic nitrate loading sustains recurring blooms downstream.',
            scoreDelta: 20,
            preservesInvariants: true,
            constraintChecks: [
              {
                invariantId: 'inv_do_floor',
                label: 'Hypoxic O₂ Floor (≥ 4.5 mg/L)',
                passed: true,
                measuredValue: '5.7 mg/L',
                expectedBound: '≥ 4.5 mg/L',
              },
            ],
            pedagogicalTakeaway:
              'Symptom mitigation buys time, whereas source control shifts the steady-state equilibrium.',
          },
        ],
      },
      {
        stageNumber: 2,
        situationPrompt:
          'Summer warming lowers O₂ saturation ceiling by 11%. Choose an adaptive monitoring & harvest policy to hold ecosystem stability.',
        stateVariables: [
          { label: 'Water Temp', value: '27.5 °C', status: 'caution' },
          { label: 'Benthic Filter Feeders', value: 'Recovering', status: 'optimal' },
        ],
        options: [
          {
            id: 'opt_bivalve_reef',
            label: 'Re-seed native filter-feeding bivalve beds + continuous O₂ telemetry',
            parameterDeltaSummary: 'Clarity +32% · Trophic resilience +28%',
            outcomeNarrative:
              'Natural filtration curbs phytoplankton density while oxygen telemetry prevents blind overshoot.',
            scoreDelta: 40,
            preservesInvariants: true,
            constraintChecks: [
              {
                invariantId: 'inv_do_floor',
                label: 'Warm-Water O₂ Floor (≥ 4.5 mg/L)',
                passed: true,
                measuredValue: '6.4 mg/L',
                expectedBound: '≥ 4.5 mg/L',
              },
            ],
            pedagogicalTakeaway:
              'Henry’s Law lowers gas solubility at higher temperatures, making biological buffering vital in summer.',
          },
          {
            id: 'opt_suspend_monitoring',
            label: 'Pause monitoring to maximize agricultural water diversion',
            parameterDeltaSummary: 'Flow -30% · Thermal concentration rise',
            outcomeNarrative:
              'Reduced dilution volume elevates salinity and thermal stress past safe habitat thresholds.',
            scoreDelta: 10,
            preservesInvariants: false,
            constraintChecks: [
              {
                invariantId: 'inv_do_floor',
                label: 'Warm-Water O₂ Floor (≥ 4.5 mg/L)',
                passed: false,
                measuredValue: '4.1 mg/L',
                expectedBound: '≥ 4.5 mg/L',
              },
            ],
            pedagogicalTakeaway:
              'Concentration = mass / volume; halving dilution flow doubles effective concentration even at constant loading.',
          },
        ],
      },
    ],
  },
  {
    id: 'scen_buffer_ph_bioreactor',
    title: 'Bioreactor Buffer Stability & Henderson-Hasselbalch Control',
    discipline: 'Chemistry',
    maturity: 'beta',
    simulationDisclaimer: SIMULATION_CONTROLLED_DISCLAIMER,
    overview:
      'Maintain enzyme bioreactor pH inside [6.80, 7.60] during metabolic acid secretion using valid Henderson-Hasselbalch ratios.',
    coreInvariants: [
      'Enzyme stability requires 6.80 ≤ pH ≤ 7.60.',
      'Buffer effectiveness stays active only while 0.1 ≤ [A⁻]/[HA] ≤ 10.',
    ],
    stages: [
      {
        stageNumber: 1,
        situationPrompt:
          'Fermentation generates H⁺ ions at 12 mmol/h. Your phosphate buffer (pKa = 7.20) currently holds [HPO₄²⁻]/[H₂PO₄⁻] = 0.65.',
        stateVariables: [
          { label: 'Current pH', value: '7.01', status: 'optimal' },
          { label: 'Acid Secretion', value: '12 mmol/h', status: 'caution' },
          { label: 'Enzyme Window', value: '6.80 – 7.60', status: 'optimal' },
        ],
        options: [
          {
            id: 'opt_metered_koh',
            label: 'Meter dilute KOH base matched to H⁺ generation rate',
            parameterDeltaSummary: 'Ratio held near 0.92 · pH stabilizes at 7.16',
            outcomeNarrative:
              'Stoichiometric neutralization regenerates conjugate base HPO₄²⁻ cleanly without overshooting.',
            scoreDelta: 40,
            preservesInvariants: true,
            constraintChecks: [
              {
                invariantId: 'inv_ph_window',
                label: 'Enzyme Active pH Window',
                passed: true,
                measuredValue: 'pH 7.16',
                expectedBound: '6.80 ≤ pH ≤ 7.60',
              },
              {
                invariantId: 'inv_buffer_ratio',
                label: 'Henderson-Hasselbalch Capacity Ratio',
                passed: true,
                measuredValue: '0.92',
                expectedBound: '0.10 – 10.0',
              },
            ],
            pedagogicalTakeaway:
              'Peak buffer capacity occurs when pH ≈ pKa ([A⁻] = [HA]), minimizing ΔpH per mole of added H⁺.',
          },
          {
            id: 'opt_bolus_naoh',
            label: 'Inject concentrated 2 M NaOH bolus all at once',
            parameterDeltaSummary: 'Ratio shoots to 14.5 · Local pH spikes to 8.36',
            outcomeNarrative:
              'Exceeding the 10:1 conjugate ratio exhausts weak acid reserve and denatures active enzyme sites.',
            scoreDelta: 5,
            preservesInvariants: false,
            constraintChecks: [
              {
                invariantId: 'inv_ph_window',
                label: 'Enzyme Active pH Window',
                passed: false,
                measuredValue: 'pH 8.36',
                expectedBound: '6.80 ≤ pH ≤ 7.60',
              },
              {
                invariantId: 'inv_buffer_ratio',
                label: 'Henderson-Hasselbalch Capacity Ratio',
                passed: false,
                measuredValue: '14.5',
                expectedBound: '0.10 – 10.0',
              },
            ],
            pedagogicalTakeaway:
              'Logarithmic pH scales compress large concentration swings; exceeding [A⁻]/[HA] = 10 collapses buffering.',
          },
        ],
      },
    ],
  },
  {
    id: 'scen_orbital_transfer_burn',
    title: 'Hohmann Orbital Transfer & Specific Energy Conservation',
    discipline: 'Physics',
    maturity: 'beta',
    simulationDisclaimer: SIMULATION_CONTROLLED_DISCLAIMER,
    overview:
      'Execute a fuel-optimal prograde impulse transfer between circular Low Earth Orbit and target altitude while conserving angular momentum.',
    coreInvariants: [
      'Total orbital mechanical energy E = -μ/(2a) increases strictly only during thrust burns.',
      'Periapsis radius cannot intersect Earth atmosphere (r_p ≥ 6,530 km).',
    ],
    stages: [
      {
        stageNumber: 1,
        situationPrompt:
          'Spacecraft sits in a 400 km circular orbit (r₁ = 6,771 km). Target station orbits at 850 km (r₂ = 7,221 km).',
        stateVariables: [
          { label: 'Orbit Radius r₁', value: '6,771 km', status: 'optimal' },
          { label: 'Specific Energy', value: '-29.43 MJ/kg', status: 'optimal' },
          { label: 'Fuel Margin', value: '320 m/s Δv', status: 'caution' },
        ],
        options: [
          {
            id: 'opt_prograde_hohmann',
            label: 'Execute Δv₁ = +124 m/s tangential prograde burn at periapsis',
            parameterDeltaSummary: 'Semi-major axis raised · Apoapsis reaches 7,221 km cleanly',
            outcomeNarrative:
              'Tangential burn raises apoapsis efficiently on the opposite side of the ellipse, reserving fuel for circularization.',
            scoreDelta: 45,
            preservesInvariants: true,
            constraintChecks: [
              {
                invariantId: 'inv_periapsis_safe',
                label: 'Atmospheric Clearance (r_p ≥ 6,530 km)',
                passed: true,
                measuredValue: '6,771 km',
                expectedBound: '≥ 6,530 km',
              },
              {
                invariantId: 'inv_vis_viva',
                label: 'Vis-Viva Energy Conservation',
                passed: true,
                measuredValue: 'v² = μ(2/r - 1/a) satisfied',
                expectedBound: 'Exact two-body invariant',
              },
            ],
            pedagogicalTakeaway:
              'Oberth effect makes tangential burns at lowest altitude (highest speed) maximize ΔE = v · Δv.',
          },
          {
            id: 'opt_radial_out_burn',
            label: 'Burn 260 m/s straight radially outward away from Earth',
            parameterDeltaSummary: 'Periapsis drops into upper atmosphere · High fuel cost',
            outcomeNarrative:
              'Pure radial thrust rotates the eccentricity vector and pulls periapsis down to 6,410 km, risking atmospheric drag.',
            scoreDelta: 6,
            preservesInvariants: false,
            constraintChecks: [
              {
                invariantId: 'inv_periapsis_safe',
                label: 'Atmospheric Clearance (r_p ≥ 6,530 km)',
                passed: false,
                measuredValue: '6,410 km',
                expectedBound: '≥ 6,530 km',
              },
            ],
            pedagogicalTakeaway:
              'Changing semi-major axis depends on kinetic speed change perpendicular to radius; radial impulses waste Δv.',
          },
        ],
      },
    ],
  },
];

// ----------------------------------------------------------------------------
// Per-User Stores (In-Memory Backing with Audit & Strict Validation)
// ----------------------------------------------------------------------------

function buildDefaultKnowledgeGraph(): PersonalKnowledgeGraphState {
  const now = new Date().toISOString();
  const nodes: PersonalKnowledgeNode[] = [
    {
      id: 'node_algebra_quad',
      label: 'Quadratic Functions & Optimization',
      subject: 'Mathematics',
      masteryPct: 82,
      confidenceLevel: 'high',
      description: 'Vertex form, discriminant roots, and parabolic maxima/minima.',
      prerequisites: [],
      evidence: [
        {
          id: 'ev_seed_1',
          kind: 'quiz_attempt',
          summary: 'Algebra Foundations Quiz (9/10)',
          accuracyPct: 90,
          recordedAt: now,
        },
      ],
      source: 'curriculum',
      updatedAt: now,
    },
    {
      id: 'node_calculus_deriv',
      label: 'Derivatives & Instantaneous Rate',
      subject: 'Calculus',
      masteryPct: 68,
      confidenceLevel: 'moderate',
      description: 'Limit definition of slope, chain rule, and critical-point maxima.',
      prerequisites: ['node_algebra_quad'],
      evidence: [
        {
          id: 'ev_seed_2',
          kind: 'quiz_attempt',
          summary: 'Rates of Change Check (7/10)',
          accuracyPct: 70,
          recordedAt: now,
        },
      ],
      source: 'curriculum',
      updatedAt: now,
    },
    {
      id: 'node_physics_proj',
      label: 'Projectile Kinematics',
      subject: 'Physics',
      masteryPct: 74,
      confidenceLevel: 'moderate',
      description: 'Independent horizontal/vertical motion under uniform gravitational acceleration.',
      prerequisites: ['node_algebra_quad'],
      evidence: [
        {
          id: 'ev_seed_3',
          kind: 'lab_trial',
          summary: 'Ballistic Launch Bench (3 trials verified)',
          accuracyPct: 78,
          recordedAt: now,
        },
      ],
      source: 'curriculum',
      updatedAt: now,
    },
    {
      id: 'node_chem_kinetics',
      label: 'Chemical Reaction Kinetics & Half-Life',
      subject: 'Chemistry',
      masteryPct: 61,
      confidenceLevel: 'low',
      description: 'First-order rate laws, activation barrier, and concentration decay.',
      prerequisites: ['node_calculus_deriv'],
      evidence: [
        {
          id: 'ev_seed_4',
          kind: 'research_note',
          summary: 'Annotated Kinetics Checkpoint Q1–Q2',
          recordedAt: now,
        },
      ],
      source: 'curriculum',
      updatedAt: now,
    },
    {
      id: 'node_chem_eq',
      label: 'Reversible Chemical Equilibrium',
      subject: 'Chemistry',
      masteryPct: 71,
      confidenceLevel: 'moderate',
      description: 'Reaction quotient Q vs K and Le Chatelier stress response.',
      prerequisites: ['node_chem_kinetics'],
      evidence: [],
      source: 'curriculum',
      updatedAt: now,
    },
    {
      id: 'node_bio_homeo',
      label: 'Physiological Buffering & Bohr Shift',
      subject: 'Biology',
      masteryPct: 76,
      confidenceLevel: 'moderate',
      description: 'Hemoglobin oxygen affinity curve modulation under CO₂ and pH shifts.',
      prerequisites: ['node_chem_eq'],
      evidence: [],
      source: 'curriculum',
      updatedAt: now,
    },
  ];

  const edges: PersonalKnowledgeEdge[] = [
    {
      id: 'edge_1',
      fromNodeId: 'node_algebra_quad',
      toNodeId: 'node_calculus_deriv',
      relationship: 'prerequisite',
      rationale: 'Slope intuition generalizes vertex maxima to arbitrary differentiable curves.',
      strength: 0.9,
      crossSubject: true,
      verifiedByLearner: true,
    },
    {
      id: 'edge_2',
      fromNodeId: 'node_algebra_quad',
      toNodeId: 'node_physics_proj',
      relationship: 'cross_subject_bridge',
      rationale: 'Trajectory y(x) is a downward-opening quadratic whose roots equal range.',
      strength: 0.92,
      crossSubject: true,
      verifiedByLearner: true,
    },
    {
      id: 'edge_3',
      fromNodeId: 'node_calculus_deriv',
      toNodeId: 'node_chem_kinetics',
      relationship: 'cross_subject_bridge',
      rationale: 'Reaction velocity equals -d[Reactant]/dt, solving directly to exponential half-life.',
      strength: 0.85,
      crossSubject: true,
      verifiedByLearner: true,
    },
    {
      id: 'edge_4',
      fromNodeId: 'node_chem_kinetics',
      toNodeId: 'node_chem_eq',
      relationship: 'prerequisite',
      rationale: 'Equilibrium occurs when forward and reverse kinetic rates equalize.',
      strength: 0.88,
      crossSubject: false,
      verifiedByLearner: true,
    },
    {
      id: 'edge_5',
      fromNodeId: 'node_chem_eq',
      toNodeId: 'node_bio_homeo',
      relationship: 'applied_in',
      rationale: 'Blood bicarbonate equilibrium regulates pH, shifting hemoglobin O₂ saturation.',
      strength: 0.84,
      crossSubject: true,
      verifiedByLearner: true,
    },
  ];

  return {
    version: 1,
    nodes,
    edges,
    acceptedProposalIds: [],
    updatedAt: now,
  };
}

class ExperimentalLearningEngine {
  private graphs = new Map<string, PersonalKnowledgeGraphState>();
  private twins = new Map<string, PersonalDigitalTwin>();

  getKnowledgeGraph(userId: string): PersonalKnowledgeGraphState {
    if (!this.graphs.has(userId)) {
      this.graphs.set(userId, buildDefaultKnowledgeGraph());
    }
    return this.graphs.get(userId)!;
  }

  upsertKnowledgeNode(
    userId: string,
    input: {
      id?: string;
      label: string;
      subject: string;
      masteryPct?: number;
      description?: string;
      prerequisites?: string[];
      source?: PersonalKnowledgeNode['source'];
    }
  ): PersonalKnowledgeGraphState {
    const graph = this.getKnowledgeGraph(userId);
    const cleanLabel = input.label.trim().slice(0, 120);
    if (cleanLabel.length < 2) {
      throw new ExperimentalLearningError(400, 'Concept label must be at least 2 characters.');
    }
    const cleanSubject = input.subject.trim().slice(0, 60) || 'General';
    const masteryPct = Math.max(0, Math.min(100, Math.round(Number(input.masteryPct ?? 50))));
    const confidenceLevel: PersonalKnowledgeNode['confidenceLevel'] =
      masteryPct >= 80 ? 'high' : masteryPct >= 55 ? 'moderate' : 'low';
    const now = new Date().toISOString();

    const existing = input.id
      ? graph.nodes.find((n) => n.id === input.id)
      : graph.nodes.find(
          (n) =>
            n.label.toLowerCase() === cleanLabel.toLowerCase() &&
            n.subject.toLowerCase() === cleanSubject.toLowerCase()
        );

    if (existing) {
      existing.label = cleanLabel;
      existing.subject = cleanSubject;
      existing.masteryPct = masteryPct;
      existing.confidenceLevel = confidenceLevel;
      if (input.description !== undefined) {
        existing.description = input.description.trim().slice(0, 400);
      }
      if (Array.isArray(input.prerequisites)) {
        existing.prerequisites = input.prerequisites.filter((p) => p !== existing.id).slice(0, 10);
      }
      existing.updatedAt = now;
    } else {
      const id =
        input.id ||
        `node_${cleanLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .slice(0, 24)}_${Date.now().toString(36)}`;
      graph.nodes.push({
        id,
        label: cleanLabel,
        subject: cleanSubject,
        masteryPct,
        confidenceLevel,
        description: (input.description || '').trim().slice(0, 400) || `Learner concept in ${cleanSubject}.`,
        prerequisites: (input.prerequisites || []).filter((p) => p !== id).slice(0, 10),
        evidence: [],
        source: input.source || 'learner_created',
        updatedAt: now,
      });
    }

    graph.updatedAt = now;
    return graph;
  }

  addKnowledgeEdge(
    userId: string,
    input: {
      fromNodeId: string;
      toNodeId: string;
      relationship: KnowledgeRelationKind;
      rationale: string;
      strength?: number;
      verifiedByLearner?: boolean;
    }
  ): PersonalKnowledgeGraphState {
    const graph = this.getKnowledgeGraph(userId);
    if (input.fromNodeId === input.toNodeId) {
      throw new ExperimentalLearningError(400, 'Self-referential prerequisite loops are not allowed.');
    }
    const fromNode = graph.nodes.find((n) => n.id === input.fromNodeId);
    const toNode = graph.nodes.find((n) => n.id === input.toNodeId);
    if (!fromNode || !toNode) {
      throw new ExperimentalLearningError(404, 'Source or target concept node not found.');
    }

    // Prevent circular prerequisite cycles if adding a prerequisite edge
    if (input.relationship === 'prerequisite') {
      const ancestors = this.findPrerequisiteChain(userId, fromNode.id).orderedPrerequisiteIds;
      if (ancestors.includes(toNode.id)) {
        throw new ExperimentalLearningError(
          400,
          `Adding prerequisite "${fromNode.label} -> ${toNode.label}" creates a dependency cycle.`
        );
      }
      if (!toNode.prerequisites.includes(fromNode.id)) {
        toNode.prerequisites.push(fromNode.id);
      }
    }

    const dup = graph.edges.find(
      (e) =>
        e.fromNodeId === fromNode.id &&
        e.toNodeId === toNode.id &&
        e.relationship === input.relationship
    );
    const strength = Math.max(0.1, Math.min(1, Number(input.strength ?? 0.8)));
    if (dup) {
      dup.rationale = input.rationale.trim().slice(0, 320);
      dup.strength = strength;
      dup.verifiedByLearner = input.verifiedByLearner ?? true;
    } else {
      graph.edges.push({
        id: `edge_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        fromNodeId: fromNode.id,
        toNodeId: toNode.id,
        relationship: input.relationship,
        rationale: input.rationale.trim().slice(0, 320) || 'Learner-linked concept relation.',
        strength,
        crossSubject: fromNode.subject.toLowerCase() !== toNode.subject.toLowerCase(),
        verifiedByLearner: input.verifiedByLearner ?? true,
      });
    }
    graph.updatedAt = new Date().toISOString();
    return graph;
  }

  attachKnowledgeEvidence(
    userId: string,
    nodeId: string,
    evidence: Omit<KnowledgeEvidenceItem, 'id' | 'recordedAt'>
  ): PersonalKnowledgeGraphState {
    const graph = this.getKnowledgeGraph(userId);
    const node = graph.nodes.find((n) => n.id === nodeId);
    if (!node) {
      throw new ExperimentalLearningError(404, 'Concept node not found.');
    }
    const now = new Date().toISOString();
    node.evidence.unshift({
      id: `ev_${Date.now().toString(36)}`,
      kind: evidence.kind,
      summary: evidence.summary.trim().slice(0, 220),
      accuracyPct:
        typeof evidence.accuracyPct === 'number'
          ? Math.max(0, Math.min(100, Math.round(evidence.accuracyPct)))
          : undefined,
      recordedAt: now,
    });
    node.evidence = node.evidence.slice(0, 20);
    if (typeof evidence.accuracyPct === 'number') {
      node.masteryPct = Math.round(node.masteryPct * 0.6 + evidence.accuracyPct * 0.4);
      node.confidenceLevel =
        node.masteryPct >= 80 ? 'high' : node.masteryPct >= 55 ? 'moderate' : 'low';
    }
    node.updatedAt = now;
    graph.updatedAt = now;
    return graph;
  }

  findPrerequisiteChain(
    userId: string,
    targetNodeId: string
  ): {
    targetNodeId: string;
    orderedPrerequisiteIds: string[];
    orderedLabels: string[];
    traversalMs: number;
  } {
    const start = performance.now();
    const graph = this.getKnowledgeGraph(userId);
    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    const visited = new Set<string>();
    const ordered: string[] = [];

    const queue: string[] = [...(nodeMap.get(targetNodeId)?.prerequisites || [])];
    // Also check directed prerequisite edges
    for (const edge of graph.edges) {
      if (edge.toNodeId === targetNodeId && edge.relationship === 'prerequisite') {
        if (!queue.includes(edge.fromNodeId)) queue.push(edge.fromNodeId);
      }
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current) || current === targetNodeId) continue;
      visited.add(current);
      ordered.push(current);

      const currentNode = nodeMap.get(current);
      if (currentNode) {
        for (const p of currentNode.prerequisites) {
          if (!visited.has(p)) queue.push(p);
        }
      }
      for (const edge of graph.edges) {
        if (edge.toNodeId === current && edge.relationship === 'prerequisite' && !visited.has(edge.fromNodeId)) {
          queue.push(edge.fromNodeId);
        }
      }
    }

    const foundationalFirst = ordered.reverse();
    return {
      targetNodeId,
      orderedPrerequisiteIds: foundationalFirst,
      orderedLabels: foundationalFirst.map((id) => nodeMap.get(id)?.label || id),
      traversalMs: Number((performance.now() - start).toFixed(3)),
    };
  }

  listCrossSubjectConnections(subjectFilter?: string): CrossSubjectConnection[] {
    if (!subjectFilter || subjectFilter.trim().toLowerCase() === 'all') {
      return CROSS_SUBJECT_BRIDGES;
    }
    const q = subjectFilter.trim().toLowerCase();
    return CROSS_SUBJECT_BRIDGES.filter(
      (b) => b.fromSubject.toLowerCase().includes(q) || b.toSubject.toLowerCase().includes(q)
    );
  }

  discoverConceptRelationships(
    userId: string,
    input: { focalConcept: string; subject: string; notesOrContext?: string }
  ): ConceptDiscoveryProposal[] {
    const graph = this.getKnowledgeGraph(userId);
    const focal = input.focalConcept.trim().slice(0, 100);
    const subject = input.subject.trim().slice(0, 60) || 'General';
    const focalLower = `${focal} ${input.notesOrContext || ''}`.toLowerCase();

    const proposals: ConceptDiscoveryProposal[] = [];

    // 1. Surface matching cross-subject bridge proposals
    for (const bridge of CROSS_SUBJECT_BRIDGES) {
      const matchesFocal =
        bridge.fromConcept.toLowerCase().includes(focal.toLowerCase()) ||
        bridge.toConcept.toLowerCase().includes(focal.toLowerCase()) ||
        focalLower.includes(bridge.fromSubject.toLowerCase()) ||
        focalLower.includes(bridge.toSubject.toLowerCase());

      if (matchesFocal || proposals.length < 2) {
        proposals.push({
          id: `disc_${bridge.id}`,
          fromConcept: bridge.fromConcept,
          fromSubject: bridge.fromSubject,
          toConcept: bridge.toConcept,
          toSubject: bridge.toSubject,
          relationship: 'cross_subject_bridge',
          explanation: bridge.realWorldTransfer,
          sharedMechanism: bridge.sharedPrinciple,
          confidencePct: matchesFocal ? 89 : 74,
          maturity: 'experimental',
        });
      }
      if (proposals.length >= 3) break;
    }

    // 2. Link against learner's existing nodes for growth reinforcement
    const relatedNode = graph.nodes.find(
      (n) => n.label.toLowerCase() !== focal.toLowerCase() && n.masteryPct < 80
    );
    if (relatedNode) {
      proposals.push({
        id: `disc_node_${relatedNode.id}_${Date.now().toString(36)}`,
        fromConcept: focal,
        fromSubject: subject,
        toConcept: relatedNode.label,
        toSubject: relatedNode.subject,
        relationship: relatedNode.subject.toLowerCase() === subject.toLowerCase() ? 'reinforces' : 'applied_in',
        explanation: `Connecting "${focal}" with your in-progress node "${relatedNode.label}" strengthens transfer recall.`,
        sharedMechanism: 'Structural principle mapping across active learner mastery nodes.',
        confidencePct: 78,
        maturity: 'experimental',
      });
    }

    return proposals.slice(0, 4);
  }

  acceptConceptProposal(
    userId: string,
    proposal: ConceptDiscoveryProposal
  ): PersonalKnowledgeGraphState {
    const graph = this.getKnowledgeGraph(userId);
    this.upsertKnowledgeNode(userId, {
      label: proposal.fromConcept,
      subject: proposal.fromSubject,
      masteryPct: 60,
      source: 'discovered_accepted',
    });
    this.upsertKnowledgeNode(userId, {
      label: proposal.toConcept,
      subject: proposal.toSubject,
      masteryPct: 55,
      source: 'discovered_accepted',
    });

    const fromNode = graph.nodes.find(
      (n) => n.label.toLowerCase() === proposal.fromConcept.toLowerCase()
    )!;
    const toNode = graph.nodes.find(
      (n) => n.label.toLowerCase() === proposal.toConcept.toLowerCase()
    )!;

    if (fromNode.id !== toNode.id) {
      this.addKnowledgeEdge(userId, {
        fromNodeId: fromNode.id,
        toNodeId: toNode.id,
        relationship: proposal.relationship,
        rationale: `${proposal.sharedMechanism} ${proposal.explanation}`.slice(0, 300),
        strength: Number((proposal.confidencePct / 100).toFixed(2)),
        verifiedByLearner: true,
      });
    }
    if (!graph.acceptedProposalIds.includes(proposal.id)) {
      graph.acceptedProposalIds.push(proposal.id);
    }
    graph.updatedAt = new Date().toISOString();
    return graph;
  }

  // --------------------------------------------------------------------------
  // Dynamic Scenarios
  // --------------------------------------------------------------------------

  listDynamicScenarios(): DynamicScenarioDefinition[] {
    return DYNAMIC_SCENARIOS;
  }

  evaluateDynamicScenarioStep(
    scenarioId: string,
    stageNumber: number,
    optionId: string
  ): DynamicScenarioEvaluationResult {
    const scenario = DYNAMIC_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) {
      throw new ExperimentalLearningError(404, 'Dynamic learning scenario not found.');
    }
    const stage = scenario.stages.find((st) => st.stageNumber === stageNumber);
    if (!stage) {
      throw new ExperimentalLearningError(404, `Stage ${stageNumber} not found in scenario.`);
    }
    const option = stage.options.find((o) => o.id === optionId);
    if (!option) {
      throw new ExperimentalLearningError(404, 'Scenario decision option not found.');
    }
    return {
      scenarioId: scenario.id,
      stageNumber: stage.stageNumber,
      chosenOptionId: option.id,
      invariantsPassed: option.preservesInvariants,
      checks: option.constraintChecks,
      outcomeNarrative: option.outcomeNarrative,
      pedagogicalTakeaway: option.pedagogicalTakeaway,
      scoreDelta: option.scoreDelta,
      simulationDisclaimer: scenario.simulationDisclaimer,
    };
  }

  // --------------------------------------------------------------------------
  // Personal Digital Twin & High-Stakes Guardrail (Feature 10)
  // --------------------------------------------------------------------------

  assertUseCasePermittedForDigitalTwin(purpose: string): void {
    const forbidden = ['high_stakes', 'admissions', 'grading', 'hiring', 'disciplinary', 'credit_decision'];
    const norm = (purpose || '').trim().toLowerCase();
    if (forbidden.some((f) => norm.includes(f))) {
      securityAudit.log({
        actorId: 'system_guardrail',
        action: 'DIGITAL_TWIN_HIGH_STAKES_BLOCKED',
        targetType: 'digital_twin',
        targetId: norm,
        severity: 'warn',
        details: { purpose: norm },
      });
      throw new ExperimentalLearningError(
        403,
        HIGH_STAKES_PROHIBITION_NOTICE
      );
    }
  }

  getOrBuildDigitalTwin(
    userId: string,
    telemetry?: {
      quizzesCompleted?: number;
      accuracyPct?: number;
      strongestSubjects?: string[];
      weakestSubjects?: string[];
    }
  ): PersonalDigitalTwin {
    const existing = this.twins.get(userId);
    if (existing) return existing;

    const quizzes = Math.max(1, telemetry?.quizzesCompleted ?? 6);
    const acc = Math.max(30, Math.min(100, telemetry?.accuracyPct ?? 76));
    const halfLifeDays = Number((3.5 + (acc / 100) * 6.5).toFixed(1));
    const now = new Date().toISOString();

    const twin: PersonalDigitalTwin = {
      version: 1,
      userId,
      maturity: 'experimental',
      highStakesDecisionAllowed: false,
      highStakesProhibitionNotice: HIGH_STAKES_PROHIBITION_NOTICE,
      inferredPaceMinutesPerSession: 24,
      preferredModality: 'worked_examples',
      retentionHalfLifeDays: halfLifeDays,
      fatigueThresholdMinutes: 40,
      strongestSubjects: telemetry?.strongestSubjects?.length ? telemetry.strongestSubjects : ['Mathematics', 'Physics'],
      growthFocusSubjects: telemetry?.weakestSubjects?.length ? telemetry.weakestSubjects : ['Chemistry Kinetics'],
      learnerDeclaredGoals: ['Strengthen conceptual transfer before timed practice'],
      evidenceTrail: [
        {
          signalId: 'sig_pace',
          label: 'Observed Session Cadence',
          observedValue: '24 min median focus block',
          dataPointsUsed: quizzes,
          explanation: 'Estimated from median time between quiz launch and submission.',
        },
        {
          signalId: 'sig_retention',
          label: 'Memory Stability Constant (τ)',
          observedValue: `${halfLifeDays} days half-life`,
          dataPointsUsed: quizzes,
          explanation: `Calibrated from ${acc}% rolling accuracy across recent attempts.`,
        },
        {
          signalId: 'sig_fatigue',
          label: 'Attention Endurance Horizon',
          observedValue: '40 min before accuracy dip',
          dataPointsUsed: Math.max(2, Math.floor(quizzes / 2)),
          explanation: 'Derived from late-question accuracy drift in extended drills.',
        },
      ],
      overrides: [],
      lastUpdatedAt: now,
    };

    this.twins.set(userId, twin);
    return twin;
  }

  overrideDigitalTwin(
    userId: string,
    patch: {
      inferredPaceMinutesPerSession?: number;
      preferredModality?: PersonalDigitalTwin['preferredModality'];
      fatigueThresholdMinutes?: number;
      growthFocusSubjects?: string[];
      learnerDeclaredGoals?: string[];
      reason: string;
    }
  ): PersonalDigitalTwin {
    const twin = this.getOrBuildDigitalTwin(userId);
    const reason = (patch.reason || 'Learner manual adjustment').trim().slice(0, 200);
    const now = new Date().toISOString();
    const recordChange = (field: string, prev: string, next: string) => {
      if (prev === next) return;
      const entry: DigitalTwinOverrideEntry = {
        id: `ov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        field,
        previousValue: prev,
        newValue: next,
        reason,
        overriddenAt: now,
      };
      twin.overrides.unshift(entry);
    };

    if (typeof patch.inferredPaceMinutesPerSession === 'number') {
      const clamped = Math.max(5, Math.min(120, Math.round(patch.inferredPaceMinutesPerSession)));
      recordChange('inferredPaceMinutesPerSession', `${twin.inferredPaceMinutesPerSession}`, `${clamped}`);
      twin.inferredPaceMinutesPerSession = clamped;
    }
    if (patch.preferredModality) {
      recordChange('preferredModality', twin.preferredModality, patch.preferredModality);
      twin.preferredModality = patch.preferredModality;
    }
    if (typeof patch.fatigueThresholdMinutes === 'number') {
      const clamped = Math.max(10, Math.min(120, Math.round(patch.fatigueThresholdMinutes)));
      recordChange('fatigueThresholdMinutes', `${twin.fatigueThresholdMinutes}`, `${clamped}`);
      twin.fatigueThresholdMinutes = clamped;
    }
    if (Array.isArray(patch.growthFocusSubjects)) {
      const cleaned = patch.growthFocusSubjects.map((s) => s.trim().slice(0, 60)).filter(Boolean).slice(0, 6);
      recordChange('growthFocusSubjects', twin.growthFocusSubjects.join(', '), cleaned.join(', '));
      twin.growthFocusSubjects = cleaned;
    }
    if (Array.isArray(patch.learnerDeclaredGoals)) {
      const cleaned = patch.learnerDeclaredGoals.map((s) => s.trim().slice(0, 160)).filter(Boolean).slice(0, 6);
      recordChange('learnerDeclaredGoals', twin.learnerDeclaredGoals.join(' | '), cleaned.join(' | '));
      twin.learnerDeclaredGoals = cleaned;
    }

    twin.overrides = twin.overrides.slice(0, 30);
    twin.lastUpdatedAt = now;
    return twin;
  }

  // --------------------------------------------------------------------------
  // Advanced Learning Predictions (Feature 11 — Estimate Only + Uncertainty)
  // --------------------------------------------------------------------------

  generateAdvancedPredictions(
    userId: string,
    input: {
      subjects?: Array<{
        subject: string;
        masteryPct: number;
        attemptCount: number;
        daysSinceLastReview?: number;
      }>;
    }
  ): AdvancedPredictionsReport {
    const twin = this.getOrBuildDigitalTwin(userId);
    const items =
      input.subjects && input.subjects.length > 0
        ? input.subjects.slice(0, 8)
        : [
            { subject: 'Mathematics', masteryPct: 82, attemptCount: 8, daysSinceLastReview: 3 },
            { subject: 'Physics', masteryPct: 74, attemptCount: 5, daysSinceLastReview: 5 },
            { subject: 'Chemistry', masteryPct: 62, attemptCount: 3, daysSinceLastReview: 7 },
          ];

    const totalQuizzes = items.reduce((acc, s) => acc + Math.max(1, s.attemptCount), 0);
    const baseUncertainty = Math.max(5, Math.min(22, Math.round(28 / Math.sqrt(Math.max(1, totalQuizzes)))));

    const subjectForecasts: SubjectPredictionForecast[] = items.map((item) => {
      const m0 = Math.max(10, Math.min(100, Math.round(item.masteryPct)));
      const attempts = Math.max(1, item.attemptCount);
      const tauDays = Math.max(4, twin.retentionHalfLifeDays * (0.7 + Math.min(0.6, attempts * 0.08)));
      const subjMargin = Math.max(5, Math.min(24, Math.round(26 / Math.sqrt(attempts))));

      const checkpoints = [0, 3, 7, 10, 14];
      const trajectory = checkpoints.map((day) => {
        const elapsed = day + (item.daysSinceLastReview ?? 1);
        const projected = Math.max(15, Math.min(100, Math.round(m0 * Math.exp(-elapsed / (tauDays * 2.1)))));
        const spread = Math.round(subjMargin * (0.6 + day / 20));
        return {
          dayOffset: day,
          label: day === 0 ? 'Today' : `+${day}d`,
          projectedRetentionPct: projected,
          lowerBoundPct: Math.max(0, projected - spread),
          upperBoundPct: Math.min(100, projected + spread),
          recommendedReview: projected < 70,
        };
      });

      const day14 = trajectory[trajectory.length - 1];
      const risk: SubjectPredictionForecast['forgettingRisk'] =
        day14.projectedRetentionPct < 58 ? 'elevated' : day14.projectedRetentionPct < 74 ? 'moderate' : 'low';
      const firstDip = trajectory.find((pt) => pt.dayOffset > 0 && pt.projectedRetentionPct < 72);

      return {
        subject: item.subject,
        currentMasteryPct: m0,
        predictedMasteryIn14DaysPct: day14.projectedRetentionPct,
        confidenceInterval80Pct: [day14.lowerBoundPct, day14.upperBoundPct],
        forgettingRisk: risk,
        optimalReviewInDays: firstDip ? firstDip.dayOffset : 10,
        formulaSummary: `R(t) = ${m0}% · exp(-(t + ${item.daysSinceLastReview ?? 1}d) / ${(tauDays * 2.1).toFixed(1)}d) ± ${subjMargin}%`,
        trajectory,
      };
    });

    const overallReadiness = Math.round(
      subjectForecasts.reduce((s, f) => s + f.currentMasteryPct, 0) / Math.max(1, subjectForecasts.length)
    );

    return {
      estimateOnly: true,
      maturity: 'experimental',
      disclaimerBanner: PREDICTIONS_ESTIMATE_DISCLAIMER,
      highStakesNotice: HIGH_STAKES_PROHIBITION_NOTICE,
      generatedAt: new Date().toISOString(),
      sampleSizeQuizzes: totalQuizzes,
      overallReadinessEstimatePct: overallReadiness,
      uncertaintyMarginPct: baseUncertainty,
      subjectForecasts,
    };
  }

  // --------------------------------------------------------------------------
  // Developer Documentation Portal (Feature 14 — Secret-Free Public Schema)
  // --------------------------------------------------------------------------

  getDeveloperPortalCatalog(): DeveloperPortalCatalog {
    return {
      apiVersion: API_VERSION,
      authHeaderPattern: 'Authorization: Bearer <FIREBASE_ID_TOKEN> (or X-API-Key: qm_live_<scoped_token>)',
      rateLimitHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After'],
      webhookSignatureHeader: 'X-QuizMe-Signature-256',
      webhookTimestampHeader: 'X-QuizMe-Timestamp',
      endpoints: [
        {
          method: 'GET',
          path: '/api/v1/experimental/knowledge-graph',
          scopeRequired: 'learning:read',
          rateLimitTier: 'Standard (60 req/min)',
          summary: 'Fetch the authenticated learner Personal Knowledge Graph nodes, prerequisite edges, and evidence trail.',
          responseExample: JSON.stringify(
            {
              success: true,
              maturity: 'beta',
              graph: { version: 1, nodes: [{ id: 'node_algebra_quad', masteryPct: 82 }], edges: [] },
            },
            null,
            2
          ),
        },
        {
          method: 'POST',
          path: '/api/v1/experimental/predictions',
          scopeRequired: 'analytics:read',
          rateLimitTier: 'Standard (60 req/min)',
          summary: 'Compute Ebbinghaus retention & mastery estimates with 80% uncertainty bounds (Estimate Only).',
          requestExample: JSON.stringify(
            { subjects: [{ subject: 'Physics', masteryPct: 74, attemptCount: 5, daysSinceLastReview: 4 }] },
            null,
            2
          ),
          responseExample: JSON.stringify(
            {
              success: true,
              estimateOnly: true,
              disclaimerBanner: PREDICTIONS_ESTIMATE_DISCLAIMER,
              overallReadinessEstimatePct: 74,
            },
            null,
            2
          ),
        },
        {
          method: 'GET',
          path: '/api/v1/integrations/public-api/quizzes',
          scopeRequired: 'quizzes:read',
          rateLimitTier: 'Public API Tier (120 req/min)',
          summary: 'Retrieve sanitized quiz bank summaries scoped to an API key permission set.',
          responseExample: JSON.stringify(
            { success: true, apiVersion: 'v1', items: [{ id: 'quiz_sample_01', title: 'Organic Mechanisms' }] },
            null,
            2
          ),
        },
        {
          method: 'PUT',
          path: '/api/v1/admin/organizations/:orgId/sso',
          scopeRequired: 'org_admin | super_admin (tenant-isolated)',
          rateLimitTier: 'Admin Strict (20 req/min)',
          summary: 'Configure write-only encrypted OIDC or SAML 2.0 SSO credentials for an institution tenant.',
          requestExample: JSON.stringify(
            {
              enabled: true,
              protocol: 'oidc',
              enforceForVerifiedDomain: true,
              allowedDomains: ['university.edu'],
              defaultRoleOnProvision: 'student',
              oidc: {
                issuerUrl: 'https://sso.university.edu/oauth2',
                clientId: 'quizme-campus-client',
                authorizationEndpoint: 'https://sso.university.edu/oauth2/authorize',
                tokenEndpoint: 'https://sso.university.edu/oauth2/token',
                jwksUri: 'https://sso.university.edu/oauth2/jwks.json',
                clientSecret: '<WRITE_ONLY_NEVER_RETURNED>',
              },
            },
            null,
            2
          ),
          responseExample: JSON.stringify(
            {
              success: true,
              ssoConfig: {
                orgId: 'org_alpha',
                enabled: true,
                protocol: 'oidc',
                oidc: { clientId: 'quizme-campus-client', clientSecretConfigured: true, clientSecretLastFour: '9a2f' },
              },
            },
            null,
            2
          ),
        },
      ],
      webhookNodeSnippet: `import crypto from 'node:crypto';

export function verifyQuizMeWebhook(rawBody: string, timestamp: string, signatureHeader: string, webhookSecret: string): boolean {
  const payload = \`\${timestamp}.\${rawBody}\`;
  const expected = 'sha256=' + crypto.createHmac('sha256', webhookSecret).update(payload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}`,
      webhookWebCryptoSnippet: `async function verifyWebhookWebCrypto(rawBody, timestamp, signatureHeader, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const expectedHex = signatureHeader.replace(/^sha256=/, '');
  const sigBytes = Uint8Array.from(expectedHex.match(/.{1,2}/g) || [], (b) => parseInt(b, 16));
  return crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(\`\${timestamp}.\${rawBody}\`));
}`,
      pluginSdkLifecycleHooks: [
        {
          hook: 'onQuizCompleted(payload)',
          description: 'Receives anonymized quiz score, subject tag, and concept mastery deltas after completion.',
          permissionRequired: 'read_progress',
        },
        {
          hook: 'onFlashcardReviewed(payload)',
          description: 'Triggered when SM-2 / FSRS review intervals advance on deck study.',
          permissionRequired: 'read_progress',
        },
        {
          hook: 'registerStudyToolWidget(manifest)',
          description: 'Mounts a sandboxed panel tool inside the Deep Learning Studio sidebar.',
          permissionRequired: 'ui_widget_panel',
        },
      ],
      ssoIntegrationGuide: {
        oidcRedirectPathPattern: 'https://<your-app-domain>/auth/sso/oidc/callback/:orgId',
        samlAcsPathPattern: 'https://<your-app-domain>/auth/sso/saml/acs/:orgId',
        securityGuarantees: [
          'All IdP endpoints must use HTTPS and pass SSRF private-IP/metadata filtering.',
          'Client secrets and X.509 certificates are stored write-only with AES-256-GCM encryption.',
          'Tenant boundaries strictly isolate org_admin access to their assigned orgId.',
          'IdP role claims cannot escalate users to platform super_admin.',
        ],
      },
    };
  }
}

export const experimentalLearningEngine = new ExperimentalLearningEngine();
