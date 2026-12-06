// ============================================================================
// PHASE 5 — DETERMINISTIC SCIENTIFIC, MATHEMATICAL, CITATION & MEDIA ENGINES
// Pure, testable, verifiable rules with boundary validation, zero eval/Function,
// and hardware/device fallback metadata.
// ============================================================================

import type {
  AudioLessonItem,
  BibliographyEntry,
  BohrCurveResult,
  CircuitSolveResult,
  CitationStyle,
  DeviceCompatibilitySpec,
  FormattedCitationOutput,
  FormulaAnalysisResult,
  FormulaPlotSeriesPoint,
  GuidedExperimentDefinition,
  IdealGasResult,
  LotkaVolterraState,
  Model3DCatalogItem,
  PlantVascularResult,
  ProjectileResult,
  PronunciationEvaluationResult,
  PronunciationPrompt,
  ResearchArticle,
  TitrationResult,
  TranscriptCue,
  TranscriptSearchMatch,
  VideoChapterMarker,
  WaveInterferenceResult,
} from '../types/deepLearning';
import { isValidPublicAttributionUrl } from '../utils/documentSanitizerAndParser';

// ----------------------------------------------------------------------------
// 1. Device Compatibility & Software-WebGL Safeguards
// ----------------------------------------------------------------------------

export const DEEP_LEARNING_DEVICE_MATRIX: DeviceCompatibilitySpec[] = [
  {
    id: 'models_3d',
    featureLabel: 'Interactive 3D Learning Models',
    desktopSupport: 'Full',
    tabletSupport: 'Full',
    mobileSupport: 'Adaptive',
    lowPowerModeFallback: '2D SVG interactive schematic & software-WebGL clamped DPR',
    requiresWebGL: true,
    requiresMicrophone: false,
  },
  {
    id: 'virtual_lab',
    featureLabel: 'Virtual Laboratory & Guided Experiments',
    desktopSupport: 'Full',
    tabletSupport: 'Full',
    mobileSupport: 'Full',
    lowPowerModeFallback: 'Lightweight 2D canvas + numeric observation table',
    requiresWebGL: false,
    requiresMicrophone: false,
  },
  {
    id: 'simulations',
    featureLabel: 'Interactive Educational Simulations',
    desktopSupport: 'Full',
    tabletSupport: 'Full',
    mobileSupport: 'Full',
    lowPowerModeFallback: 'Step-by-step deterministic progression without continuous animation',
    requiresWebGL: false,
    requiresMicrophone: false,
  },
  {
    id: 'formulas',
    featureLabel: 'Formula Visualization Studio',
    desktopSupport: 'Full',
    tabletSupport: 'Full',
    mobileSupport: 'Full',
    lowPowerModeFallback: 'Vector plot & tabular sample evaluation',
    requiresWebGL: false,
    requiresMicrophone: false,
  },
  {
    id: 'media_voice',
    featureLabel: 'Pronunciation, TTS Reader, STT Notes, Audio & Video Studio',
    desktopSupport: 'Full',
    tabletSupport: 'Full',
    mobileSupport: 'Adaptive',
    lowPowerModeFallback: 'Browser SpeechSynthesis + manual transcript / Canvas lecture player',
    requiresWebGL: false,
    requiresMicrophone: true,
  },
  {
    id: 'research_citations',
    featureLabel: 'Research Reading, Checkpoints, Citations & Bibliography',
    desktopSupport: 'Full',
    tabletSupport: 'Full',
    mobileSupport: 'Full',
    lowPowerModeFallback: 'Zero GPU requirement; local + cloud persistence',
    requiresWebGL: false,
    requiresMicrophone: false,
  },
  {
    id: 'ar_experiences',
    featureLabel: 'AR Learning Experiences (Experimental)',
    desktopSupport: 'Adaptive',
    tabletSupport: 'Adaptive',
    mobileSupport: 'Adaptive',
    lowPowerModeFallback: 'Spatial WebGL tabletop anchor or 2D interactive diagram',
    requiresWebGL: true,
    requiresMicrophone: false,
  },
  {
    id: 'educational_worlds',
    featureLabel: 'Interactive Educational Worlds (Experimental)',
    desktopSupport: 'Full',
    tabletSupport: 'Adaptive',
    mobileSupport: 'Adaptive',
    lowPowerModeFallback: '2D Reduced-Motion Landmark Map & Inquiry Cards',
    requiresWebGL: true,
    requiresMicrophone: false,
  },
];

export function detectSoftwareWebGLRenderer(rendererString?: string | null): boolean {
  if (!rendererString) return false;
  return /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i.test(rendererString);
}

// ----------------------------------------------------------------------------
// 2. Interactive 3D Models Catalog
// ----------------------------------------------------------------------------

export const MODEL_3D_CATALOG: Model3DCatalogItem[] = [
  {
    id: 'carbon_atom',
    title: 'Carbon-12 Bohr Atomic Model',
    discipline: 'Chemistry',
    subtitle: '6 protons, 6 neutrons, 2 inner shell + 4 valence electrons',
    keyPrinciple:
      'Carbon sits in Group 14 with 4 valence electrons (1s² 2s² 2p²), allowing 4 stable covalent bonds including tetrahedral diamond sp³ networks and organic chains.',
    recommendedFallbackSummary:
      'Concentric atomic diagram showing the 12-nucleon nucleus surrounded by n=1 (2e⁻) and n=2 (4e⁻) shells.',
    parts: [
      {
        id: 'nucleus_protons',
        label: 'Protons (+1e, 6 nucleons)',
        role: 'Atomic Number Z = 6',
        detail: 'Positively charged baryons defining Carbon identity and attracting orbital electrons.',
        colorHex: '#ef4444',
      },
      {
        id: 'nucleus_neutrons',
        label: 'Neutrons (0e, 6 nucleons)',
        role: 'Nuclear Stability (N = 6)',
        detail: 'Neutral nucleons supplying strong nuclear binding force against proton-proton repulsion.',
        colorHex: '#64748b',
      },
      {
        id: 'shell_k',
        label: 'K-Shell (n = 1, 2 electrons)',
        role: 'Inner Core Shell',
        detail: 'Filled 1s² core shell closest to the nucleus at the lowest principal energy level.',
        colorHex: '#38bdf8',
      },
      {
        id: 'shell_l',
        label: 'L-Shell (n = 2, 4 valence electrons)',
        role: 'Covalent Bonding Shell',
        detail: 'Four valence electrons available for single, double, triple, or tetrahedral covalent bonding.',
        colorHex: '#10b981',
      },
    ],
  },
  {
    id: 'dna_helix',
    title: 'B-DNA Double Helix Segment',
    discipline: 'Biology',
    subtitle: 'Antiparallel sugar-phosphate backbones & complementary A–T / G–C base pairs',
    keyPrinciple:
      'Adenine pairs with Thymine via 2 hydrogen bonds while Guanine pairs with Cytosine via 3 hydrogen bonds, maintaining uniform 2.0 nm helix diameter.',
    recommendedFallbackSummary:
      'Twisted ladder diagram showing 5′→3′ and 3′→5′ antiparallel strands joined by A–T and G–C complementary rungs.',
    parts: [
      {
        id: 'backbone_primary',
        label: "Sugar-Phosphate Strand (5' -> 3')",
        role: 'Structural Backbone',
        detail: 'Alternating deoxyribose sugars and negatively charged phosphodiester linkages.',
        colorHex: '#6366f1',
      },
      {
        id: 'backbone_secondary',
        label: "Antiparallel Strand (3' -> 5')",
        role: 'Complementary Backbone',
        detail: 'Runs in opposite orientation so base-pair geometry remains planar inside the helix core.',
        colorHex: '#0ea5e9',
      },
      {
        id: 'basepair_at',
        label: 'Adenine – Thymine (A=T) Rungs',
        role: '2 Hydrogen Bonds',
        detail: 'Purine (A) paired with pyrimidine (T), yielding slightly lower thermal melting stability than G–C.',
        colorHex: '#f59e0b',
      },
      {
        id: 'basepair_gc',
        label: 'Guanine ≡ Cytosine (G≡C) Rungs',
        role: '3 Hydrogen Bonds',
        detail: 'Purine (G) paired with pyrimidine (C), conferring higher structural rigidity and melting temperature.',
        colorHex: '#10b981',
      },
    ],
  },
  {
    id: 'solar_orrery',
    title: 'Heliocentric Planetary Orrery',
    discipline: 'Astronomy',
    subtitle: 'Keplerian orbital mechanics across inner terrestrial & ringed gas giant worlds',
    keyPrinciple:
      "Kepler's Third Law (T² ∝ a³) predicts that outer planets orbit dramatically slower than inner rocky planets due to weaker solar gravitational flux.",
    recommendedFallbackSummary:
      'Top-down orbital rings showing Mercury, Venus, Earth+Moon, Mars, and Saturn around the central Sun.',
    parts: [
      {
        id: 'sun_core',
        label: 'Solar Photosphere Core',
        role: 'G2V Main-Sequence Star',
        detail: 'Contains 99.86% of Solar System mass; gravitational anchor radiating ~3.83 × 10²⁶ W.',
        colorHex: '#f59e0b',
      },
      {
        id: 'earth_system',
        label: 'Earth & Lunar Orbit',
        role: '1.00 AU Habitable Zone',
        detail: 'Completes one sidereal orbit in 365.25 days while stabilized by a 23.4° axial tilt and Moon.',
        colorHex: '#3b82f6',
      },
      {
        id: 'mars_orbit',
        label: 'Mars (1.52 AU)',
        role: 'Outer Terrestrial Planet',
        detail: 'Iron-oxide surface with thin CO₂ atmosphere and 687-Earth-day orbital period.',
        colorHex: '#ef4444',
      },
      {
        id: 'saturn_rings',
        label: 'Saturn & Ice-Dust Ring Plane',
        role: 'Jovian Ring System',
        detail: 'Gas giant surrounded by concentric water-ice ring particles orbiting inside the Roche limit.',
        colorHex: '#eab308',
      },
    ],
  },
  {
    id: 'diamond_lattice',
    title: 'sp³ Tetrahedral Diamond Lattice',
    discipline: 'Materials Science',
    subtitle: '109.5° tetrahedral covalent unit cell conferring extreme Mohs 10 hardness',
    keyPrinciple:
      'Each carbon atom bonds covalently to four neighbors at 109.5° bond angles, forming a continuous three-dimensional rigid network with no slip planes.',
    recommendedFallbackSummary:
      'Cubic unit cell schematic displaying central carbon node linked to four equidistant tetrahedral neighbors.',
    parts: [
      {
        id: 'core_carbon',
        label: 'Central sp³ Carbon Node',
        role: '4-Coordinate Hub',
        detail: 'Hybridized sp³ orbitals maximize electron-pair separation at exact 109.47° bond angles.',
        colorHex: '#0f172a',
      },
      {
        id: 'neighbor_carbons',
        label: 'Tetrahedral Vertex Carbons',
        role: 'Nearest-Neighbor Atoms (1.54 Å)',
        detail: 'C–C single covalent bond length is 0.154 nm across every lattice direction.',
        colorHex: '#38bdf8',
      },
      {
        id: 'covalent_struts',
        label: 'Sigma (σ) Covalent Bonds',
        role: '347 kJ/mol Bond Energy',
        detail: 'Directional electron sharing explains diamond electrical insulation and extreme thermal conductivity.',
        colorHex: '#94a3b8',
      },
    ],
  },
];

// ----------------------------------------------------------------------------
// 3. Scientific Virtual Laboratory & Guided Experiments
// ----------------------------------------------------------------------------

export const GUIDED_EXPERIMENTS: GuidedExperimentDefinition[] = [
  {
    id: 'pendulum_period',
    title: 'Simple Pendulum Period vs. String Length & Mass',
    discipline: 'Physics',
    question:
      'If you quadruple the string length L while doubling bob mass m at small swing angles, how does the oscillation period T change?',
    lawSummary: 'T = 2π √(L / g) — Period depends on length L and gravity g, independent of bob mass m.',
    targetConditionDescription: 'Record at least 2 lengths (e.g., 0.5 m and 2.0 m) to verify T ∝ √L.',
    minTrialsRequired: 2,
    hypotheses: [
      {
        id: 'h_quad_double',
        label: 'Period T doubles (2×) because T ∝ √L, and changing mass has zero effect.',
        isScientificallyAccurate: true,
        explanation:
          'Exact! Since √4 = 2 and mass cancels out in m·g·sin(θ) = m·L·α, T doubles regardless of bob mass.',
      },
      {
        id: 'h_quad_4x',
        label: 'Period T increases 4× linearly with length and slows further when mass doubles.',
        isScientificallyAccurate: false,
        explanation:
          'Not quite: period scales with the square root of length (√L), and gravitational acceleration pulls heavier and lighter masses equally.',
      },
      {
        id: 'h_unchanged',
        label: 'Period T stays constant because gravitational acceleration g did not change.',
        isScientificallyAccurate: false,
        explanation:
          'Length changes the arc distance the bob travels for a given angular restoring acceleration, increasing period as √L.',
      },
    ],
  },
  {
    id: 'titration_stoich',
    title: 'Acid–Base Neutralization Equivalence Stoichiometry',
    discipline: 'Chemistry',
    question:
      'A 25.0 mL sample of 0.15 M HCl is titrated with 0.10 M NaOH. At what added NaOH volume does pH reach 7.00?',
    lawSummary: 'At equivalence, M₁V₁ = M₂V₂ ⇒ V_NaOH = (0.15 × 25.0) / 0.10 = 37.50 mL.',
    targetConditionDescription: 'Locate the 37.5 mL equivalence endpoint via burette additions.',
    minTrialsRequired: 2,
    hypotheses: [
      {
        id: 'h_37_5',
        label: '37.5 mL NaOH is required because HCl is 1.5× more concentrated than NaOH.',
        isScientificallyAccurate: true,
        explanation:
          'Correct! Moles H⁺ = 0.025 L × 0.15 M = 0.00375 mol, which requires 0.00375 mol / 0.10 M = 37.5 mL of NaOH.',
      },
      {
        id: 'h_25_0',
        label: '25.0 mL NaOH is always needed whenever volumes match 1:1.',
        isScientificallyAccurate: false,
        explanation:
          'Equal volumes neutralize only when molarities are identical. Here HCl is 0.15 M while NaOH is 0.10 M.',
      },
      {
        id: 'h_16_7',
        label: '16.7 mL NaOH is needed because base is stronger than acid.',
        isScientificallyAccurate: false,
        explanation:
          'Both HCl and NaOH are 1:1 monoprotic strong electrolytes; stoichiometry depends strictly on moles (M × V).',
      },
    ],
  },
];

export function evaluatePendulumTrial(
  lengthMeters: number,
  massKg: number,
  gravityMs2 = 9.81
): { periodSec: number; frequencyHz: number; angularFreqRadS: number; valid: boolean; error?: string } {
  if (!Number.isFinite(lengthMeters) || lengthMeters <= 0 || lengthMeters > 25) {
    return { periodSec: 0, frequencyHz: 0, angularFreqRadS: 0, valid: false, error: 'Length L must be between 0.05 m and 25 m.' };
  }
  if (!Number.isFinite(massKg) || massKg <= 0 || massKg > 50) {
    return { periodSec: 0, frequencyHz: 0, angularFreqRadS: 0, valid: false, error: 'Mass must be positive (<= 50 kg).' };
  }
  if (!Number.isFinite(gravityMs2) || gravityMs2 <= 0) {
    return { periodSec: 0, frequencyHz: 0, angularFreqRadS: 0, valid: false, error: 'Gravity g must be positive.' };
  }
  const periodSec = 2 * Math.PI * Math.sqrt(lengthMeters / gravityMs2);
  const frequencyHz = 1 / periodSec;
  const angularFreqRadS = 2 * Math.PI * frequencyHz;
  return {
    periodSec: Number(periodSec.toFixed(4)),
    frequencyHz: Number(frequencyHz.toFixed(4)),
    angularFreqRadS: Number(angularFreqRadS.toFixed(4)),
    valid: true,
  };
}

export function evaluateTitrationState(params: {
  acidVolumeMl: number;
  acidMolarity: number;
  baseVolumeMl: number;
  baseMolarity: number;
  acidMode?: 'strong_hcl' | 'weak_acetic';
}): TitrationResult {
  const vAcidL = Math.max(0.001, params.acidVolumeMl) / 1000;
  const cAcid = Math.max(0.001, params.acidMolarity);
  const vBaseL = Math.max(0, params.baseVolumeMl) / 1000;
  const cBase = Math.max(0.001, params.baseMolarity);
  const molesAcidInitial = vAcidL * cAcid;
  const molesBaseAdded = vBaseL * cBase;
  const totalVolL = vAcidL + vBaseL;
  const equivalenceVolumeMl = Number((((molesAcidInitial / cBase) * 1000)).toFixed(2));
  const mode = params.acidMode || 'strong_hcl';

  let pH = 7.0;
  let region: TitrationResult['region'] = 'equivalence';

  if (mode === 'strong_hcl') {
    const diff = molesAcidInitial - molesBaseAdded;
    if (Math.abs(diff) < 1e-7) {
      pH = 7.0;
      region = 'equivalence';
    } else if (diff > 0) {
      const concH = diff / totalVolL;
      pH = Math.max(0.2, Math.min(6.99, -Math.log10(concH)));
      region = 'acidic_excess';
    } else {
      const concOH = -diff / totalVolL;
      const pOHVal = -Math.log10(concOH);
      pH = Math.max(7.01, Math.min(13.8, 14 - pOHVal));
      region = 'basic_excess';
    }
  } else {
    // Weak acetic acid Ka = 1.75e-5 (pKa = 4.76)
    const Ka = 1.75e-5;
    const Kw = 1e-14;
    const diff = molesAcidInitial - molesBaseAdded;
    if (molesBaseAdded === 0) {
      const concH = Math.sqrt(Ka * cAcid);
      pH = -Math.log10(concH);
      region = 'acidic_excess';
    } else if (diff > 1e-7) {
      // Henderson-Hasselbalch buffer region
      pH = 4.757 + Math.log10(molesBaseAdded / diff);
      region = 'buffer';
    } else if (Math.abs(diff) <= 1e-7) {
      // Equivalence hydrolysis of acetate ion: Kb = Kw / Ka
      const concA = molesAcidInitial / totalVolL;
      const Kb = Kw / Ka;
      const concOH = Math.sqrt(Kb * concA);
      pH = 14 + Math.log10(concOH);
      region = 'equivalence';
    } else {
      const concOH = -diff / totalVolL;
      pH = 14 + Math.log10(concOH);
      region = 'basic_excess';
    }
  }

  pH = Number(Math.max(0, Math.min(14, pH)).toFixed(2));
  const pOH = Number((14 - pH).toFixed(2));

  let indicatorColorHex = '#e2e8f0';
  let indicatorStateLabel = 'Phenolphthalein: Colorless (Acidic / Neutral)';
  if (pH >= 8.2 && pH < 9.5) {
    indicatorColorHex = '#f9a8d4';
    indicatorStateLabel = 'Phenolphthalein: Faint Endpoint Pink (pH 8.2–9.5)';
  } else if (pH >= 9.5) {
    indicatorColorHex = '#ec4899';
    indicatorStateLabel = 'Phenolphthalein: Deep Magenta (Basic Excess)';
  } else if (Math.abs(pH - 7.0) <= 0.15 && mode === 'strong_hcl') {
    indicatorColorHex = '#a7f3d0';
    indicatorStateLabel = 'Equivalence Point Reached (Stoichiometric Neutralization)';
  }

  return {
    pH,
    pOH,
    equivalenceVolumeMl,
    region,
    indicatorColorHex,
    indicatorStateLabel,
    molesAcidRemaining: Number(Math.max(0, molesAcidInitial - molesBaseAdded).toFixed(6)),
    molesBaseExcess: Number(Math.max(0, molesBaseAdded - molesAcidInitial).toFixed(6)),
  };
}

export function evaluateCircuitNetwork(params: {
  voltageVolt: number;
  r1Ohm: number;
  r2Ohm: number;
  topology: 'series' | 'parallel';
}): CircuitSolveResult {
  const { voltageVolt, r1Ohm, r2Ohm, topology } = params;
  if (!Number.isFinite(voltageVolt) || voltageVolt < 0 || voltageVolt > 240) {
    return {
      totalResistanceOhm: 0,
      totalCurrentAmp: 0,
      branchCurrentsAmp: [0, 0],
      voltageDropsVolt: [0, 0],
      totalPowerWatt: 0,
      overloadWarning: false,
      validationError: 'Source voltage must stay within 0 V to 240 V.',
    };
  }
  if (!Number.isFinite(r1Ohm) || r1Ohm <= 0 || !Number.isFinite(r2Ohm) || r2Ohm <= 0) {
    return {
      totalResistanceOhm: 0,
      totalCurrentAmp: 0,
      branchCurrentsAmp: [0, 0],
      voltageDropsVolt: [0, 0],
      totalPowerWatt: 0,
      overloadWarning: false,
      validationError: 'Resistors must be strictly > 0 Ω to prevent a short-circuit.',
    };
  }

  if (topology === 'series') {
    const req = r1Ohm + r2Ohm;
    const iTotal = voltageVolt / req;
    const v1 = iTotal * r1Ohm;
    const v2 = iTotal * r2Ohm;
    const pTotal = voltageVolt * iTotal;
    return {
      totalResistanceOhm: Number(req.toFixed(3)),
      totalCurrentAmp: Number(iTotal.toFixed(4)),
      branchCurrentsAmp: [Number(iTotal.toFixed(4)), Number(iTotal.toFixed(4))],
      voltageDropsVolt: [Number(v1.toFixed(3)), Number(v2.toFixed(3))],
      totalPowerWatt: Number(pTotal.toFixed(3)),
      overloadWarning: pTotal > 50,
    };
  }

  const req = (r1Ohm * r2Ohm) / (r1Ohm + r2Ohm);
  const i1 = voltageVolt / r1Ohm;
  const i2 = voltageVolt / r2Ohm;
  const iTotal = i1 + i2;
  const pTotal = voltageVolt * iTotal;
  return {
    totalResistanceOhm: Number(req.toFixed(3)),
    totalCurrentAmp: Number(iTotal.toFixed(4)),
    branchCurrentsAmp: [Number(i1.toFixed(4)), Number(i2.toFixed(4))],
    voltageDropsVolt: [Number(voltageVolt.toFixed(3)), Number(voltageVolt.toFixed(3))],
    totalPowerWatt: Number(pTotal.toFixed(3)),
    overloadWarning: pTotal > 50,
  };
}

export function evaluateIdealGasLaw(params: {
  moles: number;
  temperatureK: number;
  volumeL: number;
}): IdealGasResult {
  const R = 8.3144626; // L * kPa / (mol * K)
  const { moles, temperatureK, volumeL } = params;
  if (moles <= 0 || temperatureK <= 0 || volumeL <= 0) {
    return {
      pressureKpa: 0,
      volumeL,
      moles,
      temperatureK,
      rmsRelativeSpeed: 0,
      validationError: 'Moles n, absolute temperature T (K), and volume V (L) must be positive.',
    };
  }
  const pressureKpa = (moles * R * temperatureK) / volumeL;
  const rmsRelativeSpeed = Math.sqrt(temperatureK / 298.15);
  return {
    pressureKpa: Number(pressureKpa.toFixed(2)),
    volumeL: Number(volumeL.toFixed(2)),
    moles: Number(moles.toFixed(2)),
    temperatureK: Number(temperatureK.toFixed(1)),
    rmsRelativeSpeed: Number(rmsRelativeSpeed.toFixed(3)),
  };
}

export function evaluateProjectileMotion(params: {
  angleDeg: number;
  velocityMs: number;
  gravityMs2: number;
  enableAirDrag?: boolean;
  dragCoefficient?: number;
}): ProjectileResult {
  const angleClamped = Math.max(5, Math.min(89, params.angleDeg));
  const v0 = Math.max(1, Math.min(120, params.velocityMs));
  const g = Math.max(0.5, Math.min(40, params.gravityMs2));
  const rad = (angleClamped * Math.PI) / 180;
  let vx = v0 * Math.cos(rad);
  let vy = v0 * Math.sin(rad);

  if (!params.enableAirDrag) {
    const totalT = (2 * vy) / g;
    const rangeM = vx * totalT;
    const maxHeightM = (vy * vy) / (2 * g);
    const points: ProjectileResult['points'] = [];
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const t = (totalT * i) / steps;
      points.push({
        t: Number(t.toFixed(3)),
        x: Number((vx * t).toFixed(3)),
        y: Number(Math.max(0, vy * t - 0.5 * g * t * t).toFixed(3)),
        vx: Number(vx.toFixed(3)),
        vy: Number((vy - g * t).toFixed(3)),
      });
    }
    return {
      timeOfFlightSec: Number(totalT.toFixed(2)),
      maxHeightM: Number(maxHeightM.toFixed(2)),
      rangeM: Number(rangeM.toFixed(2)),
      impactSpeedMs: Number(v0.toFixed(2)),
      points,
    };
  }

  // Numerical integration with quadratic air resistance: a_drag = -k * |v| * v
  const k = Math.max(0.001, Math.min(0.08, params.dragCoefficient ?? 0.015));
  const dt = 0.02;
  let x = 0;
  let y = 0;
  let t = 0;
  let maxH = 0;
  const points: ProjectileResult['points'] = [{ t: 0, x: 0, y: 0, vx, vy }];

  for (let iter = 0; iter < 3000; iter++) {
    const speed = Math.hypot(vx, vy);
    const ax = -k * speed * vx;
    const ay = -g - k * speed * vy;
    vx += ax * dt;
    vy += ay * dt;
    const nextX = x + vx * dt;
    const nextY = y + vy * dt;
    t += dt;
    if (nextY > maxH) maxH = nextY;
    if (nextY <= 0 && iter > 0) {
      // Linearly interpolate exact ground impact
      const frac = y / Math.max(1e-6, y - nextY);
      x = x + (nextX - x) * frac;
      y = 0;
      points.push({ t: Number(t.toFixed(3)), x: Number(x.toFixed(3)), y: 0, vx, vy });
      break;
    }
    x = nextX;
    y = nextY;
    if (iter % 2 === 0) {
      points.push({
        t: Number(t.toFixed(3)),
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        vx: Number(vx.toFixed(3)),
        vy: Number(vy.toFixed(3)),
      });
    }
  }

  return {
    timeOfFlightSec: Number(t.toFixed(2)),
    maxHeightM: Number(maxH.toFixed(2)),
    rangeM: Number(x.toFixed(2)),
    impactSpeedMs: Number(Math.hypot(vx, vy).toFixed(2)),
    points,
  };
}

// ----------------------------------------------------------------------------
// 4. Interactive Educational Simulations (Biology / Ecology / Waves)
// ----------------------------------------------------------------------------

export function evaluateBohrDissociation(params: {
  bloodPh: number;
  pCo2MmHg: number;
  temperatureC: number;
}): BohrCurveResult {
  const ph = Math.max(6.8, Math.min(7.8, params.bloodPh));
  const pco2 = Math.max(15, Math.min(90, params.pCo2MmHg));
  const temp = Math.max(30, Math.min(42, params.temperatureC));

  // Standard Kelman/Severinghaus physiologically grounded Bohr shift:
  // Baseline P50 = 26.8 mmHg at pH 7.40, pCO2 40 mmHg, T 37 C
  const p50Raw =
    26.8 *
    Math.pow(10, 0.48 * (7.4 - ph)) *
    Math.pow(pco2 / 40, 0.06) *
    Math.pow(10, 0.024 * (temp - 37));
  const p50 = Number(Math.max(10, Math.min(65, p50Raw)).toFixed(2));
  const hillN = 2.7;

  const hillSat = (pO2: number, p50Val: number) =>
    pO2 <= 0 ? 0 : (Math.pow(pO2, hillN) / (Math.pow(pO2, hillN) + Math.pow(p50Val, hillN))) * 100;

  const curve: BohrCurveResult['curve'] = [];
  for (let pO2 = 0; pO2 <= 120; pO2 += 5) {
    curve.push({
      pO2,
      saturationPct: Number(hillSat(pO2, p50).toFixed(1)),
      normalPct: Number(hillSat(pO2, 26.8).toFixed(1)),
    });
  }

  const sat40 = Number(hillSat(40, p50).toFixed(1));
  const sat100 = Number(hillSat(100, p50).toFixed(1));
  const unloaded = Number(Math.max(0, sat100 - sat40).toFixed(1));

  let shiftDirection: BohrCurveResult['shiftDirection'] = 'normal';
  if (p50 > 28.2) shiftDirection = 'right_enhanced_unloading';
  else if (p50 < 25.4) shiftDirection = 'left_higher_affinity';

  return {
    p50MmHg: p50,
    saturationAt40MmHgPct: sat40,
    saturationAt100MmHgPct: sat100,
    oxygenUnloadedPct: unloaded,
    shiftDirection,
    curve,
  };
}

export function evaluatePlantVascularFlow(params: {
  lightIntensityPct: number;
  airHumidityPct: number;
  soilWaterPct: number;
}): PlantVascularResult {
  const light = Math.max(0, Math.min(100, params.lightIntensityPct));
  const humidity = Math.max(5, Math.min(100, params.airHumidityPct));
  const soilWater = Math.max(0, Math.min(100, params.soilWaterPct));

  // Stomata open with light, close defensively when soil water drops below 22% (ABA hormone response)
  const droughtClamp = soilWater < 22 ? soilWater / 22 : 1;
  const stomatalConductancePct = Number(
    Math.min(100, (12 + 0.88 * light) * droughtClamp).toFixed(1)
  );
  // Vapor pressure deficit increases as air humidity drops
  const vpdFactor = Math.max(0.05, (100 - humidity) / 100);
  const transpirationRateRel = Number(
    Math.min(100, stomatalConductancePct * vpdFactor * 1.35).toFixed(1)
  );
  const xylemTensionMpa = Number(
    (-0.2 - (transpirationRateRel / 100) * 1.4 - ((100 - soilWater) / 100) * 0.9).toFixed(2)
  );
  const photosynthesisDrive = (light / 100) * (stomatalConductancePct / 100);
  const phloemSucroseFluxRel = Number((photosynthesisDrive * 100).toFixed(1));
  const wiltingRisk = soilWater < 18 && transpirationRateRel > 28;

  const statusSummary = wiltingRisk
    ? 'Water deficit: stomatal closure triggered while leaf tension exceeds root uptake.'
    : transpirationRateRel > 60
      ? 'Strong cohesion-tension transpiration stream lifting xylem sap & driving active source-to-sink phloem transport.'
      : 'Steady vascular equilibrium with low transpiration water loss.';

  return {
    transpirationRateRel,
    xylemTensionMpa,
    phloemSucroseFluxRel,
    stomatalConductancePct,
    wiltingRisk,
    statusSummary,
  };
}

export function stepLotkaVolterra(
  state: LotkaVolterraState,
  params: { alpha: number; beta: number; delta: number; gamma: number; dt?: number }
): LotkaVolterraState {
  const dt = params.dt ?? 0.08;
  const { alpha, beta, delta, gamma } = params;
  const deriv = (x: number, y: number): [number, number] => [
    alpha * x - beta * x * y,
    delta * x * y - gamma * y,
  ];

  // RK4 integration for energy/orbit preservation
  const x0 = Math.max(0.1, state.prey);
  const y0 = Math.max(0.1, state.predator);
  const [k1x, k1y] = deriv(x0, y0);
  const [k2x, k2y] = deriv(x0 + 0.5 * dt * k1x, y0 + 0.5 * dt * k1y);
  const [k3x, k3y] = deriv(x0 + 0.5 * dt * k2x, y0 + 0.5 * dt * k2y);
  const [k4x, k4y] = deriv(x0 + dt * k3x, y0 + dt * k3y);

  const nextPrey = Math.max(0.5, x0 + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x));
  const nextPred = Math.max(0.5, y0 + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y));

  return {
    step: state.step + 1,
    time: Number((state.time + dt).toFixed(2)),
    prey: Number(nextPrey.toFixed(2)),
    predator: Number(nextPred.toFixed(2)),
  };
}

export function evaluateWaveInterference(params: {
  wavelengthNm: number;
  slitSeparationMm: number;
  screenDistanceM: number;
}): WaveInterferenceResult {
  const lambdaNm = Math.max(380, Math.min(750, params.wavelengthNm));
  const dMm = Math.max(0.05, Math.min(1.0, params.slitSeparationMm));
  const lM = Math.max(0.4, Math.min(4.0, params.screenDistanceM));

  const lambdaM = lambdaNm * 1e-9;
  const dM = dMm * 1e-3;
  const slitWidthM = dM * 0.22; // finite single-slit envelope width a
  const fringeSpacingMm = Number((((lambdaM * lM) / dM) * 1000).toFixed(3));

  const profile: WaveInterferenceResult['profile'] = [];
  for (let posMm = -20; posMm <= 20; posMm += 0.5) {
    const sinTheta = (posMm * 1e-3) / Math.hypot(lM, posMm * 1e-3);
    const beta = (Math.PI * slitWidthM * sinTheta) / lambdaM;
    const delta = (Math.PI * dM * sinTheta) / lambdaM;
    const envelope = Math.abs(beta) < 1e-7 ? 1 : Math.pow(Math.sin(beta) / beta, 2);
    const interference = Math.pow(Math.cos(delta), 2);
    profile.push({
      positionMm: posMm,
      intensity: Number((envelope * interference).toFixed(4)),
    });
  }

  return {
    wavelengthNm: lambdaNm,
    slitSeparationMm: dMm,
    screenDistanceM: lM,
    fringeSpacingMm,
    profile,
  };
}

// ----------------------------------------------------------------------------
// 5. Safe Formula Visualization Engine (Zero eval / Zero Function)
// ----------------------------------------------------------------------------

type FormulaToken =
  | { kind: 'num'; value: number }
  | { kind: 'ident'; value: string }
  | { kind: 'op'; value: string }
  | { kind: 'paren'; value: '(' | ')' };

function tokenizeFormula(rawExpr: string): FormulaToken[] {
  const input = (rawExpr || '').trim().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  if (!input || input.length > 160) {
    throw new Error('Expression must be 1–160 characters.');
  }
  const tokens: FormulaToken[] = [];
  let idx = 0;
  while (idx < input.length) {
    const ch = input[idx];
    if (/\s/.test(ch)) {
      idx++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (idx < input.length && /[0-9.]/.test(input[idx])) {
        numStr += input[idx++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error(`Invalid number "${numStr}".`);
      tokens.push({ kind: 'num', value: val });
      continue;
    }
    if (/[a-zA-Zπ]/.test(ch)) {
      let ident = '';
      while (idx < input.length && /[a-zA-Z0-9_π]/.test(input[idx])) {
        ident += input[idx++];
      }
      tokens.push({ kind: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch });
      idx++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ kind: 'paren', value: ch });
      idx++;
      continue;
    }
    throw new Error(`Unsupported symbol "${ch}".`);
  }
  return tokens;
}

export function evaluateFormulaAtX(
  rawExpr: string,
  x: number,
  params: { a?: number; b?: number; c?: number } = {}
): number | null {
  const tokens = tokenizeFormula(rawExpr);
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek()?.kind === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume()!.value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek()?.kind === 'op' && (peek()!.value === '*' || peek()!.value === '/')) {
      const op = consume()!.value;
      const right = parsePower();
      if (op === '/') {
        if (Math.abs(right) < 1e-12) return NaN;
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.kind === 'op' && peek()!.value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.kind === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume()!.value;
      const v = parseUnary();
      return op === '-' ? -v : v;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression.');
    if (tok.kind === 'num') {
      consume();
      return tok.value;
    }
    if (tok.kind === 'ident') {
      consume();
      if (tok.value === 'x' || tok.value === 't') return x;
      if (tok.value === 'a') return params.a ?? 1;
      if (tok.value === 'b') return params.b ?? 0;
      if (tok.value === 'c') return params.c ?? 0;
      if (tok.value === 'pi' || tok.value === 'π') return Math.PI;
      if (tok.value === 'e') return Math.E;

      if (peek()?.kind === 'paren' && peek()!.value === '(') {
        consume();
        const arg = parseExpression();
        if (peek()?.kind !== 'paren' || peek()!.value !== ')') {
          throw new Error(`Missing closing ")" for ${tok.value}(...)`);
        }
        consume();
        switch (tok.value) {
          case 'sin':
            return Math.sin(arg);
          case 'cos':
            return Math.cos(arg);
          case 'tan':
            return Math.abs(Math.cos(arg)) < 1e-5 ? NaN : Math.tan(arg);
          case 'sqrt':
            return arg < 0 ? NaN : Math.sqrt(arg);
          case 'abs':
            return Math.abs(arg);
          case 'exp':
            return Math.exp(arg);
          case 'ln':
            return arg <= 0 ? NaN : Math.log(arg);
          case 'log':
            return arg <= 0 ? NaN : Math.log10(arg);
          default:
            throw new Error(`Unsupported function "${tok.value}"`);
        }
      }
      throw new Error(`Unknown variable or identifier "${tok.value}"`);
    }
    if (tok.kind === 'paren' && tok.value === '(') {
      consume();
      const val = parseExpression();
      if (peek()?.kind !== 'paren' || peek()!.value !== ')') {
        throw new Error('Mismatched parentheses');
      }
      consume();
      return val;
    }
    throw new Error('Syntax error');
  };

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error('Unexpected trailing token (use explicit * multiplication like a*x).');
  }
  return Number.isFinite(result) && Math.abs(result) < 1e6 ? result : null;
}

export function analyzeAndSampleFormula(params: {
  expr: string;
  compareExpr?: string;
  xMin: number;
  xMax: number;
  integralFrom: number;
  integralTo: number;
  a?: number;
  b?: number;
  c?: number;
  samples?: number;
}): FormulaAnalysisResult {
  const xMin = Math.min(params.xMin, params.xMax - 0.5);
  const xMax = Math.max(params.xMax, xMin + 0.5);
  const steps = Math.max(40, Math.min(240, params.samples ?? 160));
  const paramMap = { a: params.a ?? 1, b: params.b ?? 0, c: params.c ?? 0 };
  const h = 1e-4;

  try {
    // Validate expression once up front so syntax errors fail predictably
    evaluateFormulaAtX(params.expr, 0.5, paramMap);
    if (params.compareExpr && params.compareExpr.trim()) {
      evaluateFormulaAtX(params.compareExpr, 0.5, paramMap);
    }

    const points: FormulaPlotSeriesPoint[] = [];
    let minY: number | null = null;
    let maxY: number | null = null;
    const roots: number[] = [];

    for (let i = 0; i <= steps; i++) {
      const x = xMin + ((xMax - xMin) * i) / steps;
      const y = evaluateFormulaAtX(params.expr, x, paramMap);
      const yPlus = evaluateFormulaAtX(params.expr, x + h, paramMap);
      const yMinus = evaluateFormulaAtX(params.expr, x - h, paramMap);
      const dyDx =
        yPlus !== null && yMinus !== null && Math.abs(yPlus - yMinus) < 100
          ? Number(((yPlus - yMinus) / (2 * h)).toFixed(4))
          : null;
      const gY =
        params.compareExpr && params.compareExpr.trim()
          ? evaluateFormulaAtX(params.compareExpr, x, paramMap)
          : null;

      if (y !== null) {
        if (minY === null || y < minY) minY = Number(y.toFixed(3));
        if (maxY === null || y > maxY) maxY = Number(y.toFixed(3));
      }

      if (i > 0) {
        const prev = points[i - 1];
        if (prev.y !== null && y !== null) {
          if (Math.abs(y) < 1e-3 && roots.length < 6) {
            roots.push(Number(x.toFixed(2)));
          } else if (prev.y * y < 0 && Math.abs(prev.y - y) < 25 && roots.length < 6) {
            // Bisect root quickly
            let lo = prev.x;
            let hi = x;
            let fLo = prev.y;
            for (let bIdx = 0; bIdx < 12; bIdx++) {
              const mid = 0.5 * (lo + hi);
              const fMid = evaluateFormulaAtX(params.expr, mid, paramMap);
              if (fMid === null) break;
              if (fLo * fMid <= 0) {
                hi = mid;
              } else {
                lo = mid;
                fLo = fMid;
              }
            }
            roots.push(Number((0.5 * (lo + hi)).toFixed(2)));
          }
        }
      }

      points.push({
        x: Number(x.toFixed(3)),
        y: y !== null ? Number(y.toFixed(4)) : null,
        dyDx,
        gY: gY !== null ? Number(gY.toFixed(4)) : null,
      });
    }

    // Trapezoidal numerical definite integral on [integralFrom, integralTo]
    const intA = Math.min(params.integralFrom, params.integralTo);
    const intB = Math.max(params.integralFrom, params.integralTo);
    const intSteps = 120;
    const dx = (intB - intA) / intSteps;
    let integralSum = 0;
    let integralValid = dx > 0;
    for (let i = 0; i <= intSteps; i++) {
      const xi = intA + i * dx;
      const yi = evaluateFormulaAtX(params.expr, xi, paramMap);
      if (yi === null) {
        integralValid = false;
        break;
      }
      integralSum += (i === 0 || i === intSteps ? 0.5 : 1) * yi;
    }

    return {
      ok: true,
      points,
      integralApprox: integralValid ? Number((integralSum * dx).toFixed(4)) : null,
      minY,
      maxY,
      approximateRoots: Array.from(new Set(roots)),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to evaluate formula.',
      points: [],
      integralApprox: null,
      minY: null,
      maxY: null,
      approximateRoots: [],
    };
  }
}

// ----------------------------------------------------------------------------
// 6. Pronunciation Practice, Audio Lessons & Video Transcript Search Engines
// ----------------------------------------------------------------------------

export const PRONUNCIATION_PROMPTS: PronunciationPrompt[] = [
  {
    id: 'pron_photosynthesis',
    language: 'English (Biology)',
    bcp47: 'en-US',
    phrase: 'Photosynthesis converts light energy into chemical glucose',
    ipa: '/ˌfoʊtoʊˈsɪnθəsɪs kənˈvɜːrts laɪt ˈɛnərdʒi ˈɪntuː ˈkɛmɪkəl ˈɡluːkoʊs/',
    syllables: ['Pho', 'to', 'SYN', 'the', 'sis'],
    meaningOrTip: 'Stress the 3rd syllable ("SYN") and keep the voiceless /θ/ in "-thesis".',
    focusPhoneme: '/θ/ voiceless dental fricative',
  },
  {
    id: 'pron_thermodynamics',
    language: 'English (Physics)',
    bcp47: 'en-US',
    phrase: 'Entropy in an isolated thermodynamic system never decreases',
    ipa: '/ˈɛntrəpi ɪn ən ˈaɪsəleɪtɪd ˌθɜːrmoʊdaɪˈnæmɪk ˈsɪstəm ˈnɛvər dɪˈkriːsɪz/',
    syllables: ['Ther', 'mo', 'dy', 'NAM', 'ics'],
    meaningOrTip: 'Primary stress lands on "NAM"; distinguish noun EN-tro-py from verb de-CREAS-es.',
    focusPhoneme: 'Secondary vs primary lexical stress',
  },
  {
    id: 'pron_spanish_science',
    language: 'Spanish',
    bcp47: 'es-ES',
    phrase: 'La conservación de la energía es fundamental en física',
    ipa: '/la kon.seɾ.βaˈsjon de la e.neɾˈxi.a es fun.da.menˈtal en ˈfi.si.ka/',
    syllables: ['con', 'ser', 'va', 'CIÓN', 'e', 'ner', 'GÍ', 'a'],
    meaningOrTip: 'Keep vowels pure and crisp; pronounce "j/g" in energía softly (/x/).',
    focusPhoneme: 'Pure 5-vowel Spanish inventory & tapped /ɾ/',
  },
  {
    id: 'pron_french_research',
    language: 'French',
    bcp47: 'fr-FR',
    phrase: 'La méthode scientifique repose sur des preuves vérifiables',
    ipa: '/la me.tɔd sjɑ̃.ti.fik ʁə.poz syʁ de pʁœv ve.ʁi.fjabl/',
    syllables: ['mé', 'thode', 'scien', 'ti', 'fique'],
    meaningOrTip: 'Keep final silent "-s" off "preuves", and round the vowel in "sur" (/y/).',
    focusPhoneme: 'Front rounded vowel /y/ & nasal /ɑ̃/',
  },
];

function levenshteinDistance(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export function evaluatePronunciationAttempt(
  targetPhrase: string,
  spokenTranscript: string
): PronunciationEvaluationResult {
  const normalizeWords = (s: string) =>
    (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const targetWords = normalizeWords(targetPhrase);
  const spokenWords = normalizeWords(spokenTranscript);

  if (targetWords.length === 0 || spokenWords.length === 0) {
    return {
      targetPhrase,
      spokenTranscript,
      accuracyScorePct: 0,
      wordMatchRatio: 0,
      matchedWords: [],
      missedWords: targetWords,
      extraWords: spokenWords,
      verdict: 'needs_practice',
      feedback: 'No audible words captured yet. Speak clearly into your microphone or type an articulation test.',
    };
  }

  const remainingSpoken = [...spokenWords];
  const matchedWords: string[] = [];
  const missedWords: string[] = [];

  for (const tw of targetWords) {
    const exactIdx = remainingSpoken.indexOf(tw);
    if (exactIdx !== -1) {
      matchedWords.push(tw);
      remainingSpoken.splice(exactIdx, 1);
      continue;
    }
    // Check close phonetic similarity via normalized edit distance <= 1 for words >= 4 chars
    const nearIdx = remainingSpoken.findIndex(
      (sw) => tw.length >= 4 && levenshteinDistance(tw, sw) <= 1
    );
    if (nearIdx !== -1) {
      matchedWords.push(tw);
      remainingSpoken.splice(nearIdx, 1);
    } else {
      missedWords.push(tw);
    }
  }

  const charSimilarity =
    1 -
    levenshteinDistance(targetWords.join(' '), spokenWords.join(' ')) /
      Math.max(1, targetWords.join(' ').length, spokenWords.join(' ').length);
  const wordMatchRatio = matchedWords.length / targetWords.length;
  const rawScore = Math.round((wordMatchRatio * 0.65 + Math.max(0, charSimilarity) * 0.35) * 100);
  const accuracyScorePct = Math.max(0, Math.min(100, rawScore));

  const verdict: PronunciationEvaluationResult['verdict'] =
    accuracyScorePct >= 85 ? 'excellent' : accuracyScorePct >= 60 ? 'good' : 'needs_practice';

  const feedback =
    verdict === 'excellent'
      ? 'Clear articulation and accurate word stress across all key syllables.'
      : missedWords.length > 0
        ? `Strong effort — focus on articulating: ${missedWords.slice(0, 4).join(', ')}.`
        : 'Close match! Slow down slightly between multi-syllable technical terms.';

  return {
    targetPhrase,
    spokenTranscript,
    accuracyScorePct,
    wordMatchRatio: Number(wordMatchRatio.toFixed(2)),
    matchedWords,
    missedWords,
    extraWords: remainingSpoken,
    verdict,
    feedback,
  };
}

export const STARTER_AUDIO_LESSONS: AudioLessonItem[] = [
  {
    id: 'lesson_bohr_respiration',
    title: 'Oxygen Transport & the Bohr Effect',
    subject: 'Human Physiology',
    description: 'Three-stage guided audio walkthrough of hemoglobin cooperativity and tissue O₂ unloading.',
    createdAt: '2026-01-15T10:00:00Z',
    segments: [
      {
        id: 'seg_bohr_1',
        speaker: 'Host',
        title: 'Opening Hook: Why Tissues Need Dynamic Unloading',
        text: 'Welcome to today’s micro-lesson. Imagine sprinting up three flights of stairs: your working muscles burn glucose, generate carbon dioxide and lactic acid, and instantly need more oxygen without your heart having to double lung pressure.',
        durationSec: 18,
      },
      {
        id: 'seg_bohr_2',
        speaker: 'Subject Expert',
        title: 'The Molecular Switch: Right-Shift on the Dissociation Curve',
        text: 'Inside red blood cells, elevated carbon dioxide forms carbonic acid, dropping local blood pH from 7.4 down toward 7.2. Hydrogen ions bind deoxyhemoglobin, stabilizing its tense state and shifting the P50 oxygen dissociation curve rightward so hemoglobin releases extra oxygen exactly where metabolism peaks.',
        durationSec: 22,
      },
      {
        id: 'seg_bohr_3',
        speaker: 'Recap Coach',
        title: 'Active Recall Check',
        text: 'Key takeaway to lock in: lower pH, higher partial pressure of CO2, and warmer active muscle tissue all shift the curve right, increasing P50 and boosting oxygen delivery.',
        durationSec: 14,
      },
    ],
  },
  {
    id: 'lesson_thermodynamics',
    title: 'First & Second Laws of Thermodynamics',
    subject: 'Physics & Chemistry',
    description: 'Distinguishing energy conservation from entropy increase in real engines.',
    createdAt: '2026-01-18T12:00:00Z',
    segments: [
      {
        id: 'seg_thermo_1',
        speaker: 'Host',
        title: 'Conservation vs. Directionality',
        text: 'Energy cannot be created or destroyed, yet a cup of hot tea always cools to room temperature rather than warming itself from the air around it. That asymmetry is explained by entropy.',
        durationSec: 15,
      },
      {
        id: 'seg_thermo_2',
        speaker: 'Subject Expert',
        title: 'Microstates & Efficiency Limits',
        text: 'Under the Second Law, total entropy of an isolated system increases during spontaneous processes because energy disperses across vastly more accessible microstates. Even an ideal Carnot engine is capped by 1 minus T_cold over T_hot in Kelvin.',
        durationSec: 20,
      },
    ],
  },
];

export const SAMPLE_VIDEO_CHAPTERS: VideoChapterMarker[] = [
  {
    id: 'chap_intro',
    timeSec: 0,
    title: '1. Stoichiometry & Equilibrium Setup',
    summary: 'Defining molarity, limiting reactants, and burette calibration.',
  },
  {
    id: 'chap_buffer',
    timeSec: 8,
    title: '2. Buffer Slope & Half-Equivalence',
    summary: 'How weak acid conjugate pairs resist sudden pH changes near pKa.',
  },
  {
    id: 'chap_equiv',
    timeSec: 16,
    title: '3. Steep Equivalence Inflection',
    summary: 'Why a single 0.05 mL drop flips phenolphthalein from colorless to pink.',
  },
  {
    id: 'chap_verify',
    timeSec: 24,
    title: '4. Post-Endpoint Verification',
    summary: 'Computing excess hydroxide ion concentration above pH 10.',
  },
];

export const SAMPLE_VIDEO_TRANSCRIPT: TranscriptCue[] = [
  {
    id: 'cue_1',
    startSec: 0,
    endSec: 7.9,
    speaker: 'Dr. Elena Vance',
    text: 'Before opening the burette stopcock, measure 25 milliliters of hydrochloric acid and record its exact initial molarity.',
  },
  {
    id: 'cue_2',
    startSec: 8,
    endSec: 15.9,
    speaker: 'Dr. Elena Vance',
    text: 'In weak-acid titrations, the half-equivalence buffer zone holds pH close to pKa because conjugate base neutralizes added hydroxide.',
  },
  {
    id: 'cue_3',
    startSec: 16,
    endSec: 23.9,
    speaker: 'Dr. Elena Vance',
    text: 'Watch the steep inflection at 25 milliliters: moles of sodium hydroxide now equal moles of acid, reaching exact equivalence.',
  },
  {
    id: 'cue_4',
    startSec: 24,
    endSec: 32,
    speaker: 'Dr. Elena Vance',
    text: 'Beyond equivalence, unneutralized hydroxide ions dominate, driving pH upward toward 12 and deepening the phenolphthalein endpoint pink.',
  },
];

export function formatTimestampMmSs(seconds: number): string {
  const safeSec = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getActiveChapterAtTime(
  chapters: VideoChapterMarker[],
  currentTimeSec: number
): VideoChapterMarker | null {
  if (!chapters.length) return null;
  const sorted = [...chapters].sort((a, b) => a.timeSec - b.timeSec);
  let active = sorted[0];
  for (const ch of sorted) {
    if (currentTimeSec >= ch.timeSec - 0.1) active = ch;
    else break;
  }
  return active;
}

export function searchTranscriptCues(
  cues: TranscriptCue[],
  rawQuery: string
): TranscriptSearchMatch[] {
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) {
    return cues.map((cue) => ({ cue, matchCount: 0, excerpt: cue.text }));
  }
  const terms = q.split(/\s+/).filter(Boolean);
  const matches: TranscriptSearchMatch[] = [];

  for (const cue of cues) {
    const haystack = `${cue.speaker} ${cue.text}`.toLowerCase();
    let count = 0;
    for (const term of terms) {
      let idx = haystack.indexOf(term);
      while (idx !== -1) {
        count++;
        idx = haystack.indexOf(term, idx + term.length);
      }
    }
    if (count > 0) {
      matches.push({ cue, matchCount: count, excerpt: cue.text });
    }
  }

  return matches.sort((a, b) => b.matchCount - a.matchCount || a.cue.startSec - b.cue.startSec);
}

// ----------------------------------------------------------------------------
// 7. Citation Generator, Bibliography Manager & Research Reading Checkpoints
// ----------------------------------------------------------------------------

function splitAuthorName(fullName: string): { first: string; last: string; initials: string } {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return { first: '', last: 'Unknown', initials: 'U.' };
  if (trimmed.includes(',')) {
    const [last, rest = ''] = trimmed.split(',').map((s) => s.trim());
    const initials = rest
      .split(/\s+/)
      .filter(Boolean)
      .map((p) => `${p[0].toUpperCase()}.`)
      .join(' ');
    return { first: rest, last: last || 'Unknown', initials };
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return { first: '', last: parts[0], initials: '' };
  const last = parts[parts.length - 1];
  const firstParts = parts.slice(0, -1);
  const initials = firstParts.map((p) => `${p[0].toUpperCase()}.`).join(' ');
  return { first: firstParts.join(' '), last, initials };
}

export function formatSafeDoiOrUrl(entry: Pick<BibliographyEntry, 'doi' | 'url'>): {
  doiUrl: string | null;
  safeWebUrl: string | null;
  warnings: string[];
} {
  const warnings: string[] = [];
  let doiUrl: string | null = null;
  if (entry.doi && entry.doi.trim()) {
    const cleanDoi = entry.doi.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
    if (/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(cleanDoi)) {
      doiUrl = `https://doi.org/${cleanDoi}`;
    } else {
      warnings.push('DOI format did not match standard 10.xxxx/... syntax.');
    }
  }

  let safeWebUrl: string | null = null;
  if (entry.url && entry.url.trim()) {
    if (isValidPublicAttributionUrl(entry.url.trim())) {
      safeWebUrl = entry.url.trim();
    } else {
      warnings.push('Unsafe or non-public URL excluded from formatted reference.');
    }
  }
  return { doiUrl, safeWebUrl, warnings };
}

export function formatCitation(
  entry: BibliographyEntry,
  style: CitationStyle
): FormattedCitationOutput {
  const authors = entry.authors.length ? entry.authors : ['Anonymous Scholar'];
  const parsed = authors.map(splitAuthorName);
  const year = (entry.year || 'n.d.').trim();
  const title = (entry.title || 'Untitled Work').trim();
  const container = (entry.containerOrPublisher || '').trim();
  const { doiUrl, safeWebUrl, warnings } = formatSafeDoiOrUrl(entry);
  const loc = doiUrl || safeWebUrl || '';

  const firstLast = parsed[0]?.last || 'Author';
  const secondLast = parsed[1]?.last;

  if (style === 'APA7') {
    const authorStr = parsed
      .map((a) => (a.initials ? `${a.last}, ${a.initials}` : a.last))
      .join(parsed.length === 2 ? ', & ' : ', ');
    const inText =
      parsed.length === 1
        ? `(${firstLast}, ${year})`
        : parsed.length === 2
          ? `(${firstLast} & ${secondLast}, ${year})`
          : `(${firstLast} et al., ${year})`;
    const volIssue = entry.volume
      ? `${entry.volume}${entry.issue ? `(${entry.issue})` : ''}`
      : '';
    const pages = entry.pages ? `, ${entry.pages}` : '';
    const sourceSegment = [container, volIssue].filter(Boolean).join(', ') + pages;
    const reference = [
      `${authorStr} (${year}).`,
      `${title}.`,
      sourceSegment ? `${sourceSegment}.` : '',
      loc,
    ]
      .filter(Boolean)
      .join(' ');
    return { style, inText, reference, warnings };
  }

  if (style === 'MLA9') {
    const first = parsed[0];
    const mlaAuthors =
      parsed.length === 1
        ? `${first.last}${first.first ? `, ${first.first}` : ''}`
        : parsed.length === 2
          ? `${first.last}, ${first.first}, and ${parsed[1].first} ${parsed[1].last}`
          : `${first.last}, ${first.first}, et al.`;
    const inText =
      parsed.length <= 2
        ? `(${parsed.map((p) => p.last).join(' and ')}${entry.pages ? ` ${entry.pages}` : ''})`
        : `(${firstLast} et al.${entry.pages ? ` ${entry.pages}` : ''})`;
    const metaParts = [
      container,
      entry.volume ? `vol. ${entry.volume}` : '',
      entry.issue ? `no. ${entry.issue}` : '',
      year,
      entry.pages ? `pp. ${entry.pages}` : '',
      loc,
    ].filter(Boolean);
    const reference = `${mlaAuthors}. "${title}." ${metaParts.join(', ')}.`;
    return { style, inText, reference, warnings };
  }

  if (style === 'Chicago') {
    const first = parsed[0];
    const auth = `${first.last}${first.first ? `, ${first.first}` : ''}${parsed.length > 1 ? `, and ${parsed.slice(1).map((p) => `${p.first} ${p.last}`.trim()).join(', ')}` : ''}`;
    const inText = `(${firstLast}${parsed.length > 2 ? ' et al.' : ''} ${year}${entry.pages ? `, ${entry.pages}` : ''})`;
    const reference = `${auth}. ${year}. "${title}." ${container}${entry.volume ? ` ${entry.volume}` : ''}${entry.issue ? `, no. ${entry.issue}` : ''}${entry.pages ? `: ${entry.pages}` : ''}.${loc ? ` ${loc}.` : ''}`;
    return { style, inText, reference, warnings };
  }

  if (style === 'Harvard') {
    const auth = parsed.map((a) => `${a.last}, ${a.initials}`).join(' and ');
    const inText = `(${firstLast}${parsed.length > 2 ? ' et al.' : ''}, ${year})`;
    const reference = `${auth} (${year}) '${title}', ${container}${entry.volume ? `, ${entry.volume}` : ''}${entry.issue ? `(${entry.issue})` : ''}${entry.pages ? `, pp. ${entry.pages}` : ''}.${loc ? ` Available at: ${loc}` : ''}`;
    return { style, inText, reference, warnings };
  }

  // IEEE
  const ieeeAuthors = parsed
    .map((a) => `${a.initials} ${a.last}`.trim())
    .join(', ');
  const inText = `[1]`;
  const reference = `${ieeeAuthors}, "${title}," ${container}${entry.volume ? `, vol. ${entry.volume}` : ''}${entry.issue ? `, no. ${entry.issue}` : ''}${entry.pages ? `, pp. ${entry.pages}` : ''}, ${year}.${loc ? ` doi/url: ${loc}` : ''}`;
  return { style, inText, reference, warnings };
}

export function exportBibliographyToBibTeX(entries: BibliographyEntry[]): string {
  return entries
    .map((e, idx) => {
      const firstLast = splitAuthorName(e.authors[0] || 'Author').last.replace(/[^a-zA-Z0-9]/g, '');
      const key = `${firstLast.toLowerCase()}${e.year || 'nd'}_${idx + 1}`;
      const bibType =
        e.kind === 'book'
          ? 'book'
          : e.kind === 'conference'
            ? 'inproceedings'
            : e.kind === 'journal'
              ? 'article'
              : 'misc';
      const fields: Array<[string, string | undefined]> = [
        ['author', e.authors.join(' and ')],
        ['title', e.title],
        [e.kind === 'book' ? 'publisher' : 'journal', e.containerOrPublisher],
        ['year', e.year],
        ['volume', e.volume],
        ['number', e.issue],
        ['pages', e.pages],
        ['doi', e.doi],
        ['url', e.url],
      ];
      const body = fields
        .filter(([, v]) => Boolean(v && v.trim()))
        .map(([k, v]) => `  ${k} = {${v}}`)
        .join(',\n');
      return `@${bibType}{${key},\n${body}\n}`;
    })
    .join('\n\n');
}

export function exportBibliographyToRIS(entries: BibliographyEntry[]): string {
  return entries
    .map((e) => {
      const ty = e.kind === 'book' ? 'BOOK' : e.kind === 'conference' ? 'CONF' : e.kind === 'website' ? 'ELEC' : 'JOUR';
      const lines = [
        `TY  - ${ty}`,
        ...e.authors.map((a) => `AU  - ${a}`),
        `TI  - ${e.title}`,
        `JO  - ${e.containerOrPublisher}`,
        `PY  - ${e.year}`,
      ];
      if (e.volume) lines.push(`VL  - ${e.volume}`);
      if (e.issue) lines.push(`IS  - ${e.issue}`);
      if (e.pages) lines.push(`SP  - ${e.pages}`);
      if (e.doi) lines.push(`DO  - ${e.doi}`);
      if (e.url) lines.push(`UR  - ${e.url}`);
      lines.push('ER  -');
      return lines.join('\n');
    })
    .join('\n\n');
}

export function deduplicateBibliography(entries: BibliographyEntry[]): {
  unique: BibliographyEntry[];
  duplicatesRemoved: number;
} {
  const seen = new Set<string>();
  const unique: BibliographyEntry[] = [];
  let duplicatesRemoved = 0;

  for (const e of entries) {
    const doiKey = e.doi?.trim().toLowerCase();
    const titleKey = `${e.title.trim().toLowerCase()}::${e.year.trim()}`;
    if ((doiKey && seen.has(`doi:${doiKey}`)) || seen.has(`title:${titleKey}`)) {
      duplicatesRemoved++;
      continue;
    }
    if (doiKey) seen.add(`doi:${doiKey}`);
    seen.add(`title:${titleKey}`);
    unique.push(e);
  }
  return { unique, duplicatesRemoved };
}

export const STARTER_BIBLIOGRAPHY: BibliographyEntry[] = [
  {
    id: 'bib_bohr_1904',
    kind: 'journal',
    authors: ['Christian Bohr', 'Karl Hasselbalch', 'August Krogh'],
    title: 'Ueber einen in biologischer Beziehung wichtigen Einfluss, den die Kohlensäurespannung des Blutes auf dessen Sauerstoffbindung übt',
    year: '1904',
    containerOrPublisher: 'Skandinavisches Archiv für Physiologie',
    volume: '16',
    issue: '2',
    pages: '402-412',
    doi: '10.1111/j.1748-1716.1904.tb01382.x',
    tags: ['physiology', 'hemoglobin', 'bohr-effect'],
    notes: 'Foundational discovery showing elevated CO2/lower pH decreases hemoglobin O2 affinity.',
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'bib_watson_crick_1953',
    kind: 'journal',
    authors: ['James D. Watson', 'Francis H. C. Crick'],
    title: 'Molecular Structure of Nucleic Acids: A Structure for Deoxyribose Nucleic Acid',
    year: '1953',
    containerOrPublisher: 'Nature',
    volume: '171',
    issue: '4356',
    pages: '737-738',
    doi: '10.1038/171737a0',
    tags: ['genetics', 'molecular-biology', 'dna'],
    notes: 'Canonical double-helix base-pairing architecture paper.',
    createdAt: '2026-01-10T09:05:00Z',
    updatedAt: '2026-01-10T09:05:00Z',
  },
  {
    id: 'bib_roediger_2006',
    kind: 'journal',
    authors: ['Henry L. Roediger', 'Jeffrey D. Karpicke'],
    title: 'Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention',
    year: '2006',
    containerOrPublisher: 'Psychological Science',
    volume: '17',
    issue: '3',
    pages: '249-255',
    doi: '10.1111/j.1467-9280.2006.01693.x',
    tags: ['learning-science', 'retrieval-practice'],
    notes: 'Demonstrates active recall superiority over repeated passive rereading.',
    createdAt: '2026-01-10T09:10:00Z',
    updatedAt: '2026-01-10T09:10:00Z',
  },
];

export const RESEARCH_ARTICLES: ResearchArticle[] = [
  {
    id: 'art_bohr_physiology',
    title: 'Allosteric Oxygen Unloading: From Bohr’s Discovery to Exercise Physiology',
    discipline: 'Physiology & Biochemistry',
    authorsLabel: 'QuizMe! Curated Primary Synthesis',
    year: '2026',
    sourceRefIds: ['bib_bohr_1904'],
    sections: [
      {
        heading: '1. Cooperative Binding vs. Static Carrier Models',
        body: 'Unlike myoglobin, whose hyperbolic binding curve would trap oxygen at capillary partial pressures, tetrameric hemoglobin exhibits sigmoidal cooperativity. When the first O₂ binds an iron-heme center, inter-subunit salt bridges rupture and pull neighboring subunits into the relaxed (R) high-affinity conformation.',
        citationKeys: ['bib_bohr_1904'],
      },
      {
        heading: '2. Proton-Driven Allosteric Modulation in Active Tissue',
        body: 'In metabolically active skeletal muscle, cellular respiration produces abundant CO₂ that hydrates into carbonic acid, lowering local blood pH. Protons stabilize histidine-146 salt bridges in the tense (T) state, raising P50 from 26.8 mmHg toward 33+ mmHg so significantly more oxygen unloads at 40 mmHg.',
        citationKeys: ['bib_bohr_1904'],
      },
      {
        heading: '3. Retrieval Practice & Experimental Verification',
        body: 'Empirical studies show learners retain quantitative physiological curves far longer when testing predictions against interactive curve shifts rather than passively re-reading textbook definitions.',
        citationKeys: ['bib_roediger_2006'],
      },
    ],
    checkpoints: [
      {
        id: 'chk_bohr_curve_shift',
        sectionIndex: 1,
        prompt:
          'When strenuous exercise lowers capillary blood pH from 7.40 to 7.15 and raises pCO₂, what happens to hemoglobin P50 and O₂ delivery?',
        options: [
          'P50 increases (rightward shift), releasing more O₂ to working muscle.',
          'P50 decreases (leftward shift), binding O₂ more tightly in muscle.',
          'Hemoglobin shifts to a hyperbolic myoglobin curve without changing P50.',
          'Oxygen saturation at 40 mmHg rises toward 98%.',
        ],
        correctIndex: 0,
        explanation:
          'Acidic pH stabilizes the tense (T) state, shifting the curve rightward (higher P50) so hemoglobin unloads more oxygen to active tissues.',
        evidenceQuote:
          'Protons stabilize histidine-146 salt bridges in the tense (T) state, raising P50 from 26.8 mmHg toward 33+ mmHg.',
      },
      {
        id: 'chk_retrieval_practice',
        sectionIndex: 2,
        prompt:
          'According to Roediger & Karpicke (2006), which study strategy yields strongest delayed retention?',
        options: [
          'Active retrieval practice testing yourself against interactive feedback',
          'Four consecutive passive re-readings in one sitting',
          'Highlighting every sentence in bright yellow without recall checks',
          'Avoiding error feedback until the final exam day',
        ],
        correctIndex: 0,
        explanation:
          'Test-enhanced learning demonstrates that effortful retrieval strengthens memory pathways much more than repeated passive reading.',
        evidenceQuote:
          'Empirical studies show learners retain quantitative physiological curves far longer when testing predictions against interactive curve shifts.',
      },
    ],
  },
  {
    id: 'art_dna_helix',
    title: 'Antiparallel Polarity and Hydrogen-Bond Specificity in Double-Stranded DNA',
    discipline: 'Molecular Biology',
    authorsLabel: 'QuizMe! Curated Primary Synthesis',
    year: '2026',
    sourceRefIds: ['bib_watson_crick_1953'],
    sections: [
      {
        heading: '1. Uniform Helix Geometry via Purine–Pyrimidine Pairing',
        body: 'A two-ring purine (Adenine or Guanine) must always pair with a single-ring pyrimidine (Thymine or Cytosine). Pairing two purines would bulge the sugar-phosphate backbone outward, while pairing two pyrimidines would pinch the helix diameter below 2.0 nm.',
        citationKeys: ['bib_watson_crick_1953'],
      },
      {
        heading: '2. Thermal Stability and GC Content',
        body: 'Because Guanine–Cytosine pairs form three hydrogen bonds compared with two between Adenine and Thymine, DNA segments enriched in G≡C pairs exhibit higher thermal denaturation (melting) temperatures and greater stacking stability.',
        citationKeys: ['bib_watson_crick_1953'],
      },
    ],
    checkpoints: [
      {
        id: 'chk_dna_gc',
        sectionIndex: 1,
        prompt:
          'Why does a DNA duplex with 68% G≡C content require a higher temperature to denature than an equal-length duplex with 35% G≡C?',
        options: [
          'Each G≡C pair contributes 3 hydrogen bonds and stronger base-stacking energy than A=T (2 H-bonds).',
          'Guanine contains extra phosphate groups that thicken the outer backbone.',
          'Purine–purine pairing only forms at high temperatures.',
          'Adenine and Thymine are covalently cross-linked.',
        ],
        correctIndex: 0,
        explanation:
          'Three hydrogen bonds per G≡C pair plus favorable pi-stacking increase duplex thermal stability.',
        evidenceQuote:
          'Guanine–Cytosine pairs form three hydrogen bonds compared with two between Adenine and Thymine.',
      },
    ],
  },
];
