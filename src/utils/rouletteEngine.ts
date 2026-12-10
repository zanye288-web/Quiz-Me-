import type { QuestionStyle } from '../types/academicProfile';
import type { DifficultyType, QuestionType } from '../types/quiz';
import type { QuizMeIconName } from '../components/icons/QuizMeIcons';

export type RouletteWheelFilter =
  | 'all'
  | 'stem'
  | 'humanities'
  | 'paradoxes'
  | 'scenarios'
  | 'crossover'
  | 'pop_world';

export interface RouletteQuizArchetype {
  id: string;
  label: string;
  shortTag: string;
  description: string;
  questionStyles: QuestionStyle[];
  questionTypes: QuestionType[];
  icon: QuizMeIconName;
  recommendedCount: number;
}

export interface RouletteSlice {
  id: string;
  label: string;
  topic: string;
  domain: string;
  archetype: RouletteQuizArchetype;
  twist: string;
  difficulty: DifficultyType;
  recommendedCount: number;
  icon: QuizMeIconName;
  color: string;
  prompt: string;
  fingerprint: string;
  source: 'combinatorial' | 'ai_synthesized';
}

export interface SpinHistoryEntry {
  id: string;
  spunAt: string;
  wheelFilter: RouletteWheelFilter;
  customAnchor?: string;
  topic: string;
  domain: string;
  archetypeId: string;
  archetypeLabel: string;
  twist: string;
  difficulty: DifficultyType;
  recommendedCount: number;
  questionStyles: QuestionStyle[];
  questionTypes: QuestionType[];
  icon: QuizMeIconName;
  color: string;
  prompt: string;
  fingerprint: string;
  source: 'combinatorial' | 'ai_synthesized';
  wasPlayed?: boolean;
  isPinned?: boolean;
  generatedQuizTitle?: string;
}

export const ROULETTE_FILTER_OPTIONS: Array<{
  id: RouletteWheelFilter;
  label: string;
  description: string;
  icon: QuizMeIconName;
}> = [
  { id: 'all', label: 'Infinite Mix', description: 'Every field, crossover & quiz format', icon: 'infinity' },
  { id: 'stem', label: 'STEM & Tech', description: 'Physics, bio, math, CS & engineering', icon: 'atom' },
  { id: 'humanities', label: 'History & Lore', description: 'Civilizations, philosophy, law & art', icon: 'institution' },
  { id: 'paradoxes', label: 'Paradox & Logic', description: 'Puzzles, game theory & brain-benders', icon: 'puzzle' },
  { id: 'scenarios', label: 'Case Lab', description: 'Diagnostics, crises & field decisions', icon: 'wrench' },
  { id: 'crossover', label: 'Mashup Arena', description: 'Unexpected collisions between two fields', icon: 'bolt' },
  { id: 'pop_world', label: 'World & Culture', description: 'Nature, cinema, games, food & wonders', icon: 'globe' },
];

export const ROULETTE_WHEEL_COLORS = [
  '#4f46e5', // Indigo
  '#0284c7', // Sky
  '#059669', // Emerald
  '#d97706', // Amber
  '#e11d48', // Rose
  '#7c3aed', // Violet
  '#0d9488', // Teal
  '#ea580c', // Orange
  '#2563eb', // Royal Blue
  '#be185d', // Magenta
];

export const ROULETTE_ARCHETYPES: RouletteQuizArchetype[] = [
  {
    id: 'case_study_forensic',
    label: 'Diagnostic Case Lab',
    shortTag: 'Case Lab',
    description: 'Realistic investigative scenarios where clues must be weighed systematically.',
    questionStyles: ['scenario', 'application', 'critical_thinking'],
    questionTypes: ['multiple_choice', 'open_explanation'],
    icon: 'search',
    recommendedCount: 6,
  },
  {
    id: 'misconception_buster',
    label: 'Misconception Buster',
    shortTag: 'Myth Buster',
    description: 'Challenges widely believed myths and counter-intuitive edge cases.',
    questionStyles: ['critical_thinking', 'true_false', 'multiple_choice'],
    questionTypes: ['multiple_choice'],
    icon: 'alert',
    recommendedCount: 7,
  },
  {
    id: 'first_principles_quant',
    label: 'First-Principles Challenge',
    shortTag: '1st Principles',
    description: 'Multi-step derivations, scaling laws, and causal mechanics from scratch.',
    questionStyles: ['mathematical', 'structured', 'short_answer'],
    questionTypes: ['open_explanation', 'fill_in_blank'],
    icon: 'atom',
    recommendedCount: 5,
  },
  {
    id: 'paradox_thought_experiment',
    label: 'Paradox & Thought Experiment',
    shortTag: 'Paradox',
    description: 'Puzzles, edge-case contradictions, and deductive reasoning traps.',
    questionStyles: ['critical_thinking', 'scenario', 'multiple_choice'],
    questionTypes: ['multiple_choice', 'open_explanation'],
    icon: 'puzzle',
    recommendedCount: 6,
  },
  {
    id: 'root_cause_failure',
    label: 'System Failure Forensics',
    shortTag: 'Forensics',
    description: 'Identify breaking points, bottlenecks, and hidden cascading failures.',
    questionStyles: ['scenario', 'diagram_interpretation', 'application'],
    questionTypes: ['multiple_choice', 'code_media_challenge'],
    icon: 'wrench',
    recommendedCount: 6,
  },
  {
    id: 'olympiad_gauntlet',
    label: 'Olympiad & Competition Gauntlet',
    shortTag: 'Olympiad',
    description: 'High-discrimination reasoning inspired by international competitions.',
    questionStyles: ['past_paper', 'critical_thinking', 'mathematical'],
    questionTypes: ['multiple_choice', 'open_explanation'],
    icon: 'trophy',
    recommendedCount: 5,
  },
  {
    id: 'rapid_deduction_blitz',
    label: 'Rapid Deduction Blitz',
    shortTag: 'Blitz',
    description: 'Crisp high-velocity recall paired with tight conceptual distinctions.',
    questionStyles: ['multiple_choice', 'fill_in_blank', 'true_false'],
    questionTypes: ['multiple_choice', 'fill_in_blank'],
    icon: 'bolt',
    recommendedCount: 8,
  },
  {
    id: 'experimental_design',
    label: 'Lab & Experiment Critic',
    shortTag: 'Lab Critic',
    description: 'Spot flawed controls, confounding variables, and noisy evidence.',
    questionStyles: ['structured', 'scenario', 'critical_thinking'],
    questionTypes: ['open_explanation', 'multiple_choice'],
    icon: 'dna',
    recommendedCount: 5,
  },
  {
    id: 'what_if_counterfactual',
    label: 'What-If Counterfactual',
    shortTag: 'What-If',
    description: 'Trace ripple effects when a pivotal variable or historical event flips.',
    questionStyles: ['critical_thinking', 'long_answer', 'application'],
    questionTypes: ['open_explanation', 'multiple_choice'],
    icon: 'compass',
    recommendedCount: 5,
  },
  {
    id: 'cross_disciplinary_duel',
    label: 'Cross-Disciplinary Synthesis',
    shortTag: 'Synthesis',
    description: 'Connect hidden laws bridging two seemingly unrelated fields.',
    questionStyles: ['application', 'critical_thinking', 'short_answer'],
    questionTypes: ['multiple_choice', 'open_explanation'],
    icon: 'sparkles',
    recommendedCount: 6,
  },
  {
    id: 'structured_deep_dive',
    label: 'Structured Multi-Part Mastery',
    shortTag: 'Multi-Part',
    description: 'Scaffolded (a)-(b)-(c) progression from recall to deep synthesis.',
    questionStyles: ['structured', 'short_answer', 'application'],
    questionTypes: ['open_explanation', 'fill_in_blank'],
    icon: 'checklist',
    recommendedCount: 5,
  },
  {
    id: 'visual_pattern_decoder',
    label: 'Visual & Structural Decoder',
    shortTag: 'Decoder',
    description: 'Interpret diagrams, architectures, maps, and structural blueprints.',
    questionStyles: ['diagram_interpretation', 'application', 'multiple_choice'],
    questionTypes: ['code_media_challenge', 'multiple_choice'],
    icon: 'prism',
    recommendedCount: 6,
  },
  {
    id: 'ethical_tradeoff_tribunal',
    label: 'Dilemma & Trade-Off Tribunal',
    shortTag: 'Tribunal',
    description: 'Balance competing constraints across ethics, policy, and engineering.',
    questionStyles: ['scenario', 'critical_thinking', 'long_answer'],
    questionTypes: ['open_explanation', 'multiple_choice'],
    icon: 'shield',
    recommendedCount: 5,
  },
  {
    id: 'primary_source_detective',
    label: 'Archive & Primary-Source Detective',
    shortTag: 'Archive',
    description: 'Infer motive, era, bias, and mechanism directly from artifacts and quotes.',
    questionStyles: ['short_answer', 'critical_thinking', 'multiple_choice'],
    questionTypes: ['multiple_choice', 'open_explanation'],
    icon: 'book',
    recommendedCount: 6,
  },
];

interface DomainSeed {
  topic: string;
  shortLabel: string;
  domain: string;
  category: Exclude<RouletteWheelFilter, 'all' | 'crossover'>;
  icon: QuizMeIconName;
}

export const ROULETTE_DOMAIN_SEEDS: DomainSeed[] = [
  // STEM & Tech
  { topic: 'Quantum Entanglement & Bell Inequalities', shortLabel: 'Quantum', domain: 'Quantum Physics', category: 'stem', icon: 'atom' },
  { topic: 'CRISPR-Cas9 Gene Editing & Off-Target Ethics', shortLabel: 'CRISPR', domain: 'Molecular Genetics', category: 'stem', icon: 'dna' },
  { topic: 'Distributed Consensus & Byzantine Fault Tolerance', shortLabel: 'Consensus', domain: 'Distributed Systems', category: 'stem', icon: 'code' },
  { topic: 'Orbital Slingshots & Lagrange Point Mechanics', shortLabel: 'Orbital', domain: 'Astrodynamics', category: 'stem', icon: 'rocket' },
  { topic: 'Zero-Knowledge Proofs & Modern Cryptography', shortLabel: 'Crypto ZK', domain: 'Cryptography', category: 'stem', icon: 'lock' },
  { topic: 'Neuroplasticity, Synaptic Pruning & Memory Consolidation', shortLabel: 'Synapses', domain: 'Neuroscience', category: 'stem', icon: 'brain' },
  { topic: 'Thermodynamic Entropy & Maxwell Demon Paradox', shortLabel: 'Entropy', domain: 'Thermodynamics', category: 'stem', icon: 'flame' },
  { topic: 'Transformer Attention & Sparse Mixture-of-Experts', shortLabel: 'AI Models', domain: 'Machine Learning', category: 'stem', icon: 'sparkles' },
  { topic: 'Epigenetic Methylation & Transgenerational Inheritance', shortLabel: 'Epigenetics', domain: 'Biology', category: 'stem', icon: 'dna' },
  { topic: 'Fluid Turbulence, Boundary Layers & Lift', shortLabel: 'Turbulence', domain: 'Fluid Dynamics', category: 'stem', icon: 'compass' },
  { topic: 'Superconductors, Cooper Pairs & Magnetic Levitation', shortLabel: 'Supercond', domain: 'Condensed Matter', category: 'stem', icon: 'bolt' },
  { topic: 'Compiler Optimizations, SSA Form & Register Allocation', shortLabel: 'Compilers', domain: 'Systems CS', category: 'stem', icon: 'code' },
  { topic: 'mRNA Vaccine Delivery & Lipid Nanoparticles', shortLabel: 'Immunology', domain: 'Immunology', category: 'stem', icon: 'shield' },
  { topic: 'Non-Euclidean Geometry & Curvature of Spacetime', shortLabel: 'Spacetime', domain: 'Mathematics', category: 'stem', icon: 'prism' },
  { topic: 'Ocean Thermohaline Circulation & Climate Tipping Points', shortLabel: 'Climate', domain: 'Earth Systems', category: 'stem', icon: 'globe' },
  { topic: 'Battery Electrochemistry & Solid-State Electrolytes', shortLabel: 'Batteries', domain: 'Chemistry', category: 'stem', icon: 'bolt' },

  // Humanities & Lore
  { topic: 'Silk Road Trade Networks & Cultural Syncretism', shortLabel: 'Silk Road', domain: 'World History', category: 'humanities', icon: 'compass' },
  { topic: 'Bronze Age Collapse & Sea Peoples Mystery', shortLabel: 'Bronze Age', domain: 'Ancient History', category: 'humanities', icon: 'institution' },
  { topic: 'Library of Alexandria & Lost Ancient Texts', shortLabel: 'Alexandria', domain: 'Classical Lore', category: 'humanities', icon: 'book' },
  { topic: 'Stoicism, Epicureanism & Hellenistic Ethics', shortLabel: 'Stoicism', domain: 'Philosophy', category: 'humanities', icon: 'owl' },
  { topic: 'Mesoamerican Calendar Astronomy & Maya Mathematics', shortLabel: 'Maya Math', domain: 'Ancient Americas', category: 'humanities', icon: 'sun' },
  { topic: 'Renaissance Perspective, Optics & Workshop Guilds', shortLabel: 'Renaissance', domain: 'Art History', category: 'humanities', icon: 'prism' },
  { topic: 'Constitutional Checks, Federalism & Judicial Review', shortLabel: 'Civics', domain: 'Political Theory', category: 'humanities', icon: 'shield' },
  { topic: 'West African Empires: Mali, Timbuktu & Songhai Scholarship', shortLabel: 'Timbuktu', domain: 'African History', category: 'humanities', icon: 'crown' },
  { topic: 'Forensic Linguistics, Cipher Manuscripts & Dead Languages', shortLabel: 'Ciphers', domain: 'Linguistics', category: 'humanities', icon: 'key' },
  { topic: 'Printing Press Revolution & Censorship Battles', shortLabel: 'Gutenberg', domain: 'Media History', category: 'humanities', icon: 'document' },
  { topic: 'Norse Cosmology, Runes & Viking Navigation', shortLabel: 'Norse Lore', domain: 'Mythology', category: 'humanities', icon: 'sword' },
  { topic: 'Meiji Restoration & Rapid Industrial Transformation', shortLabel: 'Meiji Era', domain: 'East Asian History', category: 'humanities', icon: 'globe' },

  // Paradox & Logic
  { topic: 'Prisoner Dilemma, Nash Equilibrium & Mechanism Design', shortLabel: 'GameTheory', domain: 'Game Theory', category: 'paradoxes', icon: 'puzzle' },
  { topic: 'Bayes Theorem, Base-Rate Neglect & Medical Testing', shortLabel: 'Bayes', domain: 'Probability', category: 'paradoxes', icon: 'target' },
  { topic: 'Godel Incompleteness, Halting Problem & Decidability', shortLabel: 'Undecidable', domain: 'Metamathematics', category: 'paradoxes', icon: 'infinity' },
  { topic: 'Simpson Paradox, Survivorship Bias & Causal Graphs', shortLabel: 'Bias Traps', domain: 'Statistical Logic', category: 'paradoxes', icon: 'chart' },
  { topic: 'Arrow Impossibility Theorem & Ranked Voting Systems', shortLabel: 'Voting Math', domain: 'Social Choice', category: 'paradoxes', icon: 'checklist' },
  { topic: 'Monty Hall, Sleeping Beauty & Conditional Probability', shortLabel: 'ProbPuzzle', domain: 'Decision Theory', category: 'paradoxes', icon: 'dice' },
  { topic: 'Twin Paradox, Relativity of Simultaneity & Muon Decay', shortLabel: 'Relativity', domain: 'Theoretical Physics', category: 'paradoxes', icon: 'timer' },
  { topic: 'Ship of Theseus, Personal Identity & Split-Brain Cases', shortLabel: 'Identity', domain: 'Metaphysics', category: 'paradoxes', icon: 'brain' },
  { topic: 'Braess Paradox in Traffic & Electrical Networks', shortLabel: 'Braess', domain: 'Network Science', category: 'paradoxes', icon: 'bolt' },

  // Scenarios & Real-World Lab
  { topic: 'Emergency Triage, Sepsis Recognition & Clinical Differentials', shortLabel: 'ER Triage', domain: 'Clinical Medicine', category: 'scenarios', icon: 'heart' },
  { topic: 'Subsea Cable Cuts, BGP Hijacking & Internet Resilience', shortLabel: 'Net Outage', domain: 'Cyber Infrastructure', category: 'scenarios', icon: 'wrench' },
  { topic: 'Central Bank Liquidity Crises & Hyperinflation Spirals', shortLabel: 'Macro Crisis', domain: 'Monetary Economics', category: 'scenarios', icon: 'chart' },
  { topic: 'Microgrid Blackouts, Frequency Droop & Grid Storage', shortLabel: 'Power Grid', domain: 'Energy Engineering', category: 'scenarios', icon: 'bolt' },
  { topic: 'Aviation Crew Resource Management & Sensor Failures', shortLabel: 'Flight Ops', domain: 'Aerospace Safety', category: 'scenarios', icon: 'rocket' },
  { topic: 'Supply Chain Bullwhip Effect & Semiconductor Shortages', shortLabel: 'Logistics', domain: 'Operations', category: 'scenarios', icon: 'sliders' },
  { topic: 'Zero-Day Incident Response & Privilege Escalation Hunt', shortLabel: 'SOC Hunt', domain: 'Cybersecurity', category: 'scenarios', icon: 'shield' },
  { topic: 'Coral Bleaching Cascades & Marine Conservation Trade-offs', shortLabel: 'Reef Rescue', domain: 'Applied Ecology', category: 'scenarios', icon: 'seedling' },
  { topic: 'Seismic Base Isolation & Skyscraper Tuned Mass Dampers', shortLabel: 'Quake Eng', domain: 'Structural Eng', category: 'scenarios', icon: 'institution' },

  // World & Culture
  { topic: 'Deep-Sea Bioluminescence & Hydrothermal Vent Ecosystems', shortLabel: 'Abyss Life', domain: 'Marine Biology', category: 'pop_world', icon: 'globe' },
  { topic: 'Biomimicry Architecture: Termite Mounds to Bullet Trains', shortLabel: 'Biomimicry', domain: 'Design Science', category: 'pop_world', icon: 'bulb' },
  { topic: 'Acoustic Physics of Concert Halls & Musical Temperament', shortLabel: 'Acoustics', domain: 'Music & Physics', category: 'pop_world', icon: 'music' },
  { topic: 'Fermentation Microbiology: Sourdough, Kimchi & Cheese', shortLabel: 'Ferment', domain: 'Culinary Science', category: 'pop_world', icon: 'atom' },
  { topic: 'Prehistoric Megafauna Extinctions & Paleoclimate Clues', shortLabel: 'Megafauna', domain: 'Paleontology', category: 'pop_world', icon: 'flame' },
  { topic: 'Game Engine Ray Tracing, Shaders & Procedural Worlds', shortLabel: 'Shaders', domain: 'Graphics & Games', category: 'pop_world', icon: 'gamepad' },
  { topic: 'Architectural Engineering of Gothic Vaults & Dome Cupolas', shortLabel: 'Cathedrals', domain: 'Architecture', category: 'pop_world', icon: 'institution' },
  { topic: 'Color Perception, Tetrachromacy & Optical Illusions', shortLabel: 'Vision', domain: 'Sensory Science', category: 'pop_world', icon: 'prism' },
  { topic: 'Urban Microclimates, Transit Topology & 15-Minute Cities', shortLabel: 'Urbanism', domain: 'Geography', category: 'pop_world', icon: 'compass' },
];

export const ROULETTE_LENS_TWISTS: string[] = [
  'Uncover hidden causal mechanisms and explain why intuitive guesses fail',
  'Diagnose real failure modes and edge cases under extreme constraints',
  'Bridge foundational theory directly to cutting-edge 21st-century applications',
  'Contrast competing models and pinpoint the crucial distinguishing evidence',
  'Trace second-order ripple effects nobody expects at first glance',
  'Test mastery through counter-intuitive reversals and classic traps',
  'Reconstruct historic breakthroughs from first-hand observational clues',
  'Compare microscopic/local rules against macroscopic emergent behavior',
  'Evaluate high-stakes trade-offs where every option carries a real cost',
  'Synthesize quantitative scaling laws with qualitative conceptual judgment',
  'Invert standard textbook assumptions and spot where the rule breaks down',
  'Connect ancient empirical discoveries to modern computational precision',
  'Design controlled tests that isolate a single confounding variable',
  'Decode structural patterns and subtle signal-vs-noise anomalies',
];

export const ROULETTE_ERAS_AND_MODES: string[] = [
  'Foundational Laws',
  'Modern Frontier',
  'Crisis & Failure Analysis',
  'Hidden Everyday Mechanics',
  'Counter-Intuitive Paradoxes',
  'Global Comparative Perspective',
  'Experimental & Fieldwork Edition',
  'Deep Systems Thinking',
  'Unsolved Mysteries & Debates',
  'Applied Engineering & Practice',
];

const ROULETTE_DIFFICULTIES: DifficultyType[] = [
  'Beginner',
  'Easy',
  'Intermediate',
  'Advanced',
  'Expert',
];

const SPIN_HISTORY_STORAGE_KEY = 'quizme_roulette_spin_history_v1';
const MAX_SPIN_HISTORY = 100;

export function normalizeSpinFingerprint(topic: string, archetypeId: string, twist?: string): string {
  const norm = (v: string) =>
    String(v || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const base = `${norm(topic)}::${norm(archetypeId)}`;
  return twist ? `${base}::${norm(twist).slice(0, 48)}` : base;
}

function normalizeTopicCore(topic: string): string {
  return String(topic || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildShortLabel(topic: string): string {
  const words = topic
    .replace(/[^a-zA-Z0-9\s&-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['and', 'the', 'for', 'with', 'from', 'into'].includes(w.toLowerCase()));
  if (words.length === 0) return 'Surprise';
  if (words.length === 1) return words[0].slice(0, 11);
  return `${words[0].slice(0, 6)} ${words[1].slice(0, 6)}`.trim();
}

function pickRandom<T>(arr: T[], randomFn: () => number = Math.random): T {
  return arr[Math.floor(randomFn() * arr.length) % arr.length];
}

function shuffleWithRandom<T>(arr: T[], randomFn: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getCandidateDomains(filter: RouletteWheelFilter): DomainSeed[] {
  if (filter === 'all' || filter === 'crossover') {
    return ROULETTE_DOMAIN_SEEDS;
  }
  const filtered = ROULETTE_DOMAIN_SEEDS.filter((d) => d.category === filter);
  return filtered.length > 0 ? filtered : ROULETTE_DOMAIN_SEEDS;
}

export function buildRichRoulettePrompt(params: {
  topic: string;
  domain: string;
  archetype: RouletteQuizArchetype;
  twist: string;
  difficulty: DifficultyType;
  customAnchor?: string;
}): string {
  return [
    `Topic Focus: ${params.topic} (${params.domain})`,
    params.customAnchor ? `Custom Focus Theme: ${params.customAnchor}` : '',
    `Quiz Archetype: ${params.archetype.label} — ${params.archetype.description}`,
    `Analytical Angle: ${params.twist}`,
    `Target Calibration: ${params.difficulty} rigor with deep, non-trivial questions, realistic misconception distractors, and clear step-by-step explanations.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function createCombinatorialRouletteSlice(options: {
  filter?: RouletteWheelFilter;
  customAnchor?: string;
  difficultyBias?: DifficultyType | 'random';
  lockedDomain?: string;
  lockedArchetypeId?: string;
  excludeTopics?: Set<string>;
  excludeFingerprints?: Set<string>;
  excludeArchetypeIds?: string[];
  colorIndex?: number;
  randomFn?: () => number;
}): RouletteSlice {
  const rng = options.randomFn || Math.random;
  const filter = options.filter || 'all';
  const excludeTopics = options.excludeTopics || new Set<string>();
  const excludeFingerprints = options.excludeFingerprints || new Set<string>();
  const anchorClean = String(options.customAnchor || '').trim();
  const lockedDomainClean = String(options.lockedDomain || '').trim();
  const lockedArchObj = options.lockedArchetypeId
    ? ROULETTE_ARCHETYPES.find((a) => a.id === options.lockedArchetypeId)
    : undefined;

  const candidateDomains = getCandidateDomains(filter);
  const shuffledArchetypes = shuffleWithRandom(ROULETTE_ARCHETYPES, rng);
  const preferredArchetype =
    lockedArchObj ||
    shuffledArchetypes.find((a) => !(options.excludeArchetypeIds || []).includes(a.id)) ||
    shuffledArchetypes[0];

  let chosenTopic = '';
  let chosenDomain = '';
  let chosenLabel = '';
  let chosenIcon: QuizMeIconName = preferredArchetype.icon;
  let chosenTwist = pickRandom(ROULETTE_LENS_TWISTS, rng);
  let chosenArchetype = preferredArchetype;

  for (let attempt = 0; attempt < 28; attempt++) {
    const twist = pickRandom(ROULETTE_LENS_TWISTS, rng);
    const era = pickRandom(ROULETTE_ERAS_AND_MODES, rng);
    const arch = lockedArchObj
      ? lockedArchObj
      : attempt < 5
      ? preferredArchetype
      : pickRandom(ROULETTE_ARCHETYPES, rng);

    let topic = '';
    let domain = '';
    let label = '';
    let icon: QuizMeIconName = arch.icon;

    const effectiveAnchor = anchorClean || lockedDomainClean;

    if (effectiveAnchor) {
      const companion = pickRandom(candidateDomains, rng);
      const anchorPatterns = [
        `${effectiveAnchor}: ${era}`,
        `${effectiveAnchor} × ${companion.shortLabel}`,
        `${effectiveAnchor} — ${arch.shortTag} Edition`,
        `Hidden Mechanics of ${effectiveAnchor} (${era})`,
        `${effectiveAnchor} Through the Lens of ${companion.domain}`,
      ];
      topic = anchorPatterns[(attempt + Math.floor(rng() * anchorPatterns.length)) % anchorPatterns.length];
      domain = `${effectiveAnchor} · ${companion.domain}`;
      label = buildShortLabel(topic);
      icon = companion.icon;
    } else if (filter === 'crossover' || (filter === 'all' && rng() < 0.34)) {
      const first = pickRandom(candidateDomains, rng);
      let second = pickRandom(candidateDomains, rng);
      if (second.domain === first.domain) {
        second = candidateDomains[(candidateDomains.indexOf(first) + 7) % candidateDomains.length];
      }
      topic = `${first.shortLabel} × ${second.shortLabel}: ${first.topic.split('&')[0].trim()} Meets ${second.domain}`;
      domain = `${first.domain} × ${second.domain}`;
      label = `${first.shortLabel}×${second.shortLabel}`.slice(0, 14);
      icon = first.icon;
    } else {
      const picked = pickRandom(candidateDomains, rng);
      topic = attempt % 3 === 0 ? `${picked.topic} (${era})` : picked.topic;
      domain = picked.domain;
      label = picked.shortLabel;
      icon = picked.icon;
    }

    const topicNorm = normalizeTopicCore(topic);
    const fp = normalizeSpinFingerprint(topic, arch.id, twist);

    if (!excludeTopics.has(topicNorm) && !excludeFingerprints.has(fp)) {
      chosenTopic = topic;
      chosenDomain = domain;
      chosenLabel = label;
      chosenIcon = icon;
      chosenTwist = twist;
      chosenArchetype = arch;
      break;
    }

    if (attempt === 27) {
      const saltTag = Math.floor(100 + rng() * 900);
      chosenTopic = topic ? `${topic} [Variant #${saltTag}]` : `Global Discovery Synthesis #${saltTag}`;
      chosenDomain = domain || 'Interdisciplinary Inquiry';
      chosenLabel = label || 'Wildcard';
      chosenIcon = icon;
      chosenTwist = twist;
      chosenArchetype = arch;
    }
  }

  const chosenDifficulty: DifficultyType =
    options.difficultyBias && options.difficultyBias !== 'random'
      ? options.difficultyBias
      : pickRandom(ROULETTE_DIFFICULTIES, rng);

  const color = ROULETTE_WHEEL_COLORS[(options.colorIndex ?? Math.floor(rng() * 10)) % ROULETTE_WHEEL_COLORS.length];
  const fingerprint = normalizeSpinFingerprint(chosenTopic, chosenArchetype.id, chosenTwist);

  return {
    id: `slice_${Date.now().toString(36)}_${Math.floor(rng() * 1e6).toString(36)}`,
    label: chosenLabel,
    topic: chosenTopic,
    domain: chosenDomain,
    archetype: chosenArchetype,
    twist: chosenTwist,
    difficulty: chosenDifficulty,
    recommendedCount: chosenArchetype.recommendedCount,
    icon: chosenIcon,
    color,
    prompt: buildRichRoulettePrompt({
      topic: chosenTopic,
      domain: chosenDomain,
      archetype: chosenArchetype,
      twist: chosenTwist,
      difficulty: chosenDifficulty,
      customAnchor: anchorClean || undefined,
    }),
    fingerprint,
    source: 'combinatorial',
  };
}

export function generateDynamicWheelSlices(
  sliceCount = 10,
  options: {
    filter?: RouletteWheelFilter;
    customAnchor?: string;
    difficultyBias?: DifficultyType | 'random';
    lockedDomain?: string;
    lockedArchetypeId?: string;
    spinHistory?: SpinHistoryEntry[];
    randomFn?: () => number;
  } = {}
): RouletteSlice[] {
  const recentHistory = (options.spinHistory || []).slice(0, 30);
  const excludeTopics = new Set<string>(recentHistory.map((h) => normalizeTopicCore(h.topic)));
  const excludeFingerprints = new Set<string>(recentHistory.map((h) => h.fingerprint));
  const recentArchetypes = recentHistory.slice(0, 3).map((h) => h.archetypeId);

  const slices: RouletteSlice[] = [];
  for (let i = 0; i < sliceCount; i++) {
    const slice = createCombinatorialRouletteSlice({
      filter: options.filter,
      customAnchor: options.customAnchor,
      difficultyBias: options.difficultyBias,
      lockedDomain: options.lockedDomain,
      lockedArchetypeId: options.lockedArchetypeId,
      excludeTopics,
      excludeFingerprints,
      excludeArchetypeIds: options.lockedArchetypeId
        ? []
        : i === 0
        ? recentArchetypes
        : [slices[i - 1]?.archetype.id, ...recentArchetypes.slice(0, 2)],
      colorIndex: i,
      randomFn: options.randomFn,
    });
    excludeTopics.add(normalizeTopicCore(slice.topic));
    excludeFingerprints.add(slice.fingerprint);
    slices.push(slice);
  }
  return slices;
}

export function pickNonRepeatingSliceIndex(
  slices: RouletteSlice[],
  spinHistory: SpinHistoryEntry[],
  randomFn: () => number = Math.random
): number {
  if (slices.length === 0) return 0;
  const lastSpin = spinHistory[0];
  const recentTopics = new Set(spinHistory.slice(0, 15).map((h) => normalizeTopicCore(h.topic)));
  const recentFingerprints = new Set(spinHistory.slice(0, 25).map((h) => h.fingerprint));

  const eligibleIndices: number[] = [];
  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    const topicNorm = normalizeTopicCore(s.topic);
    const matchesLastTopic = lastSpin && normalizeTopicCore(lastSpin.topic) === topicNorm;
    const matchesLastArchetype = lastSpin && lastSpin.archetypeId === s.archetype.id && slices.length > 2;
    if (!matchesLastTopic && !matchesLastArchetype && !recentTopics.has(topicNorm) && !recentFingerprints.has(s.fingerprint)) {
      eligibleIndices.push(i);
    }
  }

  if (eligibleIndices.length > 0) {
    return eligibleIndices[Math.floor(randomFn() * eligibleIndices.length) % eligibleIndices.length];
  }

  // Fallback: exclude at minimum the immediately preceding spin's topic
  const notImmediateRepeat = slices
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => !lastSpin || normalizeTopicCore(s.topic) !== normalizeTopicCore(lastSpin.topic))
    .map(({ idx }) => idx);

  if (notImmediateRepeat.length > 0) {
    return notImmediateRepeat[Math.floor(randomFn() * notImmediateRepeat.length) % notImmediateRepeat.length];
  }

  return Math.floor(randomFn() * slices.length) % slices.length;
}

export function sliceToSpinHistoryEntry(
  slice: RouletteSlice,
  meta: {
    wheelFilter: RouletteWheelFilter;
    customAnchor?: string;
    wasPlayed?: boolean;
    generatedQuizTitle?: string;
  }
): SpinHistoryEntry {
  return {
    id: `spin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    spunAt: new Date().toISOString(),
    wheelFilter: meta.wheelFilter,
    customAnchor: meta.customAnchor?.trim() || undefined,
    topic: slice.topic,
    domain: slice.domain,
    archetypeId: slice.archetype.id,
    archetypeLabel: slice.archetype.label,
    twist: slice.twist,
    difficulty: slice.difficulty,
    recommendedCount: slice.recommendedCount,
    questionStyles: slice.archetype.questionStyles,
    questionTypes: slice.archetype.questionTypes,
    icon: slice.icon,
    color: slice.color,
    prompt: slice.prompt,
    fingerprint: slice.fingerprint,
    source: slice.source,
    wasPlayed: meta.wasPlayed ?? false,
    generatedQuizTitle: meta.generatedQuizTitle,
  };
}

// ============================================================================
// SPIN HISTORY STORAGE (Safe in both browser & Node unit tests)
// ============================================================================
let inMemorySpinHistory: SpinHistoryEntry[] = [];

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadSpinHistory(): SpinHistoryEntry[] {
  if (!canUseLocalStorage()) {
    return [...inMemorySpinHistory];
  }
  try {
    const raw = window.localStorage.getItem(SPIN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.topic === 'string' && typeof item.id === 'string')
      .slice(0, MAX_SPIN_HISTORY);
  } catch {
    return [];
  }
}

export function saveSpinHistory(entries: SpinHistoryEntry[]): SpinHistoryEntry[] {
  const capped = entries.slice(0, MAX_SPIN_HISTORY);
  inMemorySpinHistory = capped;
  if (canUseLocalStorage()) {
    try {
      window.localStorage.setItem(SPIN_HISTORY_STORAGE_KEY, JSON.stringify(capped));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return capped;
}

export function recordSpinToHistory(
  entry: SpinHistoryEntry,
  existing?: SpinHistoryEntry[]
): SpinHistoryEntry[] {
  const current = existing ?? loadSpinHistory();
  const deduped = current.filter((item) => item.id !== entry.id);
  const next = [entry, ...deduped].slice(0, MAX_SPIN_HISTORY);
  return saveSpinHistory(next);
}

export function markSpinPlayedInHistory(
  spinId: string,
  generatedQuizTitle?: string
): SpinHistoryEntry[] {
  const current = loadSpinHistory();
  const next = current.map((item) =>
    item.id === spinId
      ? {
          ...item,
          wasPlayed: true,
          generatedQuizTitle: generatedQuizTitle || item.generatedQuizTitle,
        }
      : item
  );
  return saveSpinHistory(next);
}

export function togglePinSpinInHistory(spinId: string): SpinHistoryEntry[] {
  const current = loadSpinHistory();
  const next = current.map((item) =>
    item.id === spinId ? { ...item, isPinned: !item.isPinned } : item
  );
  return saveSpinHistory(next);
}

export function removeSpinFromHistory(spinId: string): SpinHistoryEntry[] {
  const current = loadSpinHistory();
  return saveSpinHistory(current.filter((item) => item.id !== spinId));
}

export function clearSpinHistory(): SpinHistoryEntry[] {
  return saveSpinHistory([]);
}

export function getSpinHistoryStats(history: SpinHistoryEntry[]): {
  totalSpins: number;
  playedCount: number;
  pinnedCount: number;
  uniqueDomains: number;
  uniqueArchetypes: number;
} {
  const domains = new Set<string>();
  const archetypes = new Set<string>();
  let playedCount = 0;
  let pinnedCount = 0;
  for (const h of history) {
    if (h.wasPlayed) playedCount++;
    if (h.isPinned) pinnedCount++;
    if (h.domain) domains.add(h.domain.toLowerCase());
    if (h.archetypeId) archetypes.add(h.archetypeId);
  }
  return {
    totalSpins: history.length,
    playedCount,
    pinnedCount,
    uniqueDomains: domains.size,
    uniqueArchetypes: archetypes.size,
  };
}

