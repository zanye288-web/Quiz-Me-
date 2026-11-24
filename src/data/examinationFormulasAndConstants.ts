import {
  FormulaBookletItem,
  PhysicalConstantItem,
  CommandWordItem,
  ExamBoardGradeSystem,
  ExamCountdownTarget,
  SyllabusHeatmapTopic,
} from '../types/superpowers';

// ============================================================================
// 1. OFFICIAL PHYSICAL & CHEMICAL CONSTANTS
// ============================================================================
export const PHYSICAL_CONSTANTS_CATALOG: PhysicalConstantItem[] = [
  {
    name: 'Acceleration due to Gravity (Standard / WAEC)',
    symbol: 'g',
    value: '9.81 m/s² (Take 10 m/s² for WAEC / NECO)',
    units: 'm s⁻²',
    category: 'mechanics',
  },
  {
    name: 'Speed of Light in Vacuum',
    symbol: 'c',
    value: '3.00 × 10⁸',
    units: 'm s⁻¹',
    category: 'general',
  },
  {
    name: 'Planck Constant',
    symbol: 'h',
    value: '6.626 × 10⁻³⁴',
    units: 'J s',
    category: 'atomic',
  },
  {
    name: 'Avogadro Constant',
    symbol: 'N_A',
    value: '6.022 × 10²³',
    units: 'mol⁻¹',
    category: 'thermodynamics',
  },
  {
    name: 'Universal Gas Constant',
    symbol: 'R',
    value: '8.314',
    units: 'J K⁻¹ mol⁻¹',
    category: 'thermodynamics',
  },
  {
    name: 'Molar Gas Volume at s.t.p.',
    symbol: 'V_m',
    value: '22.4 dm³ (22,400 cm³)',
    units: 'dm³ mol⁻¹',
    category: 'thermodynamics',
  },
  {
    name: 'Elementary Charge',
    symbol: 'e',
    value: '1.602 × 10⁻¹⁹',
    units: 'C',
    category: 'electromagnetism',
  },
  {
    name: 'Faraday Constant',
    symbol: 'F',
    value: '96,500',
    units: 'C mol⁻¹',
    category: 'electromagnetism',
  },
  {
    name: 'Permittivity of Free Space',
    symbol: 'ε₀',
    value: '8.854 × 10⁻¹²',
    units: 'F m⁻¹',
    category: 'electromagnetism',
  },
  {
    name: 'Universal Gravitational Constant',
    symbol: 'G',
    value: '6.674 × 10⁻¹¹',
    units: 'N m² kg⁻²',
    category: 'mechanics',
  },
];

// ============================================================================
// 2. HIGH-YIELD FORMULAS (MATH, PHYSICS, CHEMISTRY, BIOLOGY)
// ============================================================================
export const FORMULA_BOOKLET_DATA: FormulaBookletItem[] = [
  // --- MATHEMATICS ---
  {
    id: 'mth-quadratic-formula',
    category: 'mathematics',
    title: 'Quadratic Formula & Nature of Roots',
    formulaLatex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
    formulaPlain: 'x = [-b ± √(b² - 4ac)] / (2a)',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk', 'sat'],
    explanation: 'Finds the solutions to ax² + bx + c = 0. The discriminant Δ = b² - 4ac reveals the nature of the roots.',
    variables: [
      { symbol: 'a', meaning: 'Coefficient of x² (a ≠ 0)' },
      { symbol: 'b', meaning: 'Coefficient of x' },
      { symbol: 'c', meaning: 'Constant term' },
      { symbol: 'Δ', meaning: 'b² - 4ac: if > 0 (2 distinct real roots), if = 0 (repeated root), if < 0 (no real roots)' },
    ],
    commonExaminerTrap: 'Forgetting that the denominator 2a divides the ENTIRE numerator, not just the square root.',
    exampleProblem: {
      prompt: 'Solve 2x² - 5x + 2 = 0.',
      answer: 'a=2, b=-5, c=2 => x = [5 ± √(25 - 16)] / 4 = [5 ± 3]/4 => x = 2 or x = 0.5',
    },
  },
  {
    id: 'mth-ap-gp',
    category: 'mathematics',
    title: 'Arithmetic & Geometric Progressions (AP & GP)',
    formulaLatex: 'T_n = a + (n-1)d \\quad | \\quad T_n = a r^{n-1} \\quad | \\quad S_\\infty = \\frac{a}{1-r}',
    formulaPlain: 'AP: Tn = a + (n-1)d, Sn = n/2[2a + (n-1)d] | GP: Tn = a·r^(n-1), S∞ = a / (1 - r)',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk'],
    explanation: 'Defines the nth term and sum of sequences with common difference d (AP) or common ratio r (GP). S∞ is valid only when |r| < 1.',
    variables: [
      { symbol: 'a', meaning: 'First term of sequence' },
      { symbol: 'd', meaning: 'Common difference (T₂ - T₁)' },
      { symbol: 'r', meaning: 'Common ratio (T₂ / T₁)' },
      { symbol: 'n', meaning: 'Number of terms' },
    ],
    commonExaminerTrap: 'Using S∞ formula when |r| ≥ 1. For instance, r = 2 diverges and has no finite sum to infinity.',
  },
  {
    id: 'mth-circle-theorems',
    category: 'mathematics',
    title: 'Circle Theorems & Arc Mensuration',
    formulaLatex: 'L = \\frac{\\theta}{360} 2\\pi r \\quad | \\quad A = \\frac{\\theta}{360} \\pi r^2',
    formulaPlain: 'Arc Length = (θ/360) × 2πr | Sector Area = (θ/360) × πr²',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'gcse_uk'],
    explanation: 'Formulas for arc length, sector area, and segment area. Angle at the center is twice the angle at the circumference.',
    variables: [
      { symbol: 'θ', meaning: 'Subtended angle at center in degrees' },
      { symbol: 'r', meaning: 'Radius of circle' },
    ],
  },
  {
    id: 'mth-calculus-derivatives',
    category: 'mathematics',
    title: 'Derivatives & Chain Rule',
    formulaLatex: '\\frac{d}{dx}[x^n] = n x^{n-1} \\quad | \\quad \\frac{dy}{dx} = \\frac{dy}{du} \\times \\frac{du}{dx}',
    formulaPlain: 'd/dx[x^n] = n x^(n-1) | Chain Rule: dy/dx = (dy/du) × (du/dx)',
    targetBoards: ['alevel_uk', 'ap_ib', 'waec'],
    explanation: 'Basic power rule, product rule [u v\' + v u\'], quotient rule [(v u\' - u v\') / v²], and chain rule for composites.',
    variables: [
      { symbol: 'n', meaning: 'Real power index' },
      { symbol: 'u, v', meaning: 'Differentiable functions of x' },
    ],
  },

  // --- PHYSICS ---
  {
    id: 'phy-suvat-equations',
    category: 'physics',
    title: 'Equations of Uniform Accelerated Motion (SUVAT)',
    formulaLatex: 'v = u + at \\quad | \\quad s = ut + \\frac{1}{2}at^2 \\quad | \\quad v^2 = u^2 + 2as',
    formulaPlain: 'v = u + at | s = ut + 0.5at² | v² = u² + 2as | s = 0.5(u + v)t',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk', 'sat'],
    explanation: 'Applies to rectilinear motion with constant acceleration a.',
    variables: [
      { symbol: 's', meaning: 'Displacement', unit: 'm' },
      { symbol: 'u', meaning: 'Initial velocity', unit: 'm/s' },
      { symbol: 'v', meaning: 'Final velocity', unit: 'm/s' },
      { symbol: 'a', meaning: 'Acceleration', unit: 'm/s²' },
      { symbol: 't', meaning: 'Time duration', unit: 's' },
    ],
    commonExaminerTrap: 'Assigning wrong signs to vectors: when an object is thrown vertically upwards, a = -g = -9.8 m/s².',
  },
  {
    id: 'phy-projectile-motion',
    category: 'physics',
    title: 'Projectile Trajectory & Range',
    formulaLatex: 'T = \\frac{2u \\sin\\theta}{g} \\quad | \\quad H = \\frac{u^2 \\sin^2\\theta}{2g} \\quad | \\quad R = \\frac{u^2 \\sin 2\\theta}{g}',
    formulaPlain: 'Time of Flight T = (2u sin θ)/g | Max Height H = (u² sin² θ)/(2g) | Range R = (u² sin 2θ)/g',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk'],
    explanation: 'Predicts maximum vertical displacement, duration of flight, and horizontal distance under gravity alone.',
    variables: [
      { symbol: 'u', meaning: 'Initial launch velocity', unit: 'm/s' },
      { symbol: 'θ', meaning: 'Launch angle above horizontal', unit: 'degrees' },
      { symbol: 'g', meaning: 'Gravitational field strength', unit: 'm/s²' },
    ],
  },
  {
    id: 'phy-ohms-power-laws',
    category: 'physics',
    title: 'Current Electricity: Ohm’s Law & Electrical Power',
    formulaLatex: 'V = IR \\quad | \\quad P = IV = I^2 R = \\frac{V^2}{R} \\quad | \\quad R_{parallel} = \\left( \\sum \\frac{1}{R_i} \\right)^{-1}',
    formulaPlain: 'V = IR | P = IV = I²R = V²/R | Series: R_total = R1 + R2 | Parallel: 1/R_total = 1/R1 + 1/R2',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk', 'sat'],
    explanation: 'Governs relationship between potential difference, current, resistance, and dissipated power in DC circuits.',
    variables: [
      { symbol: 'V', meaning: 'Potential difference', unit: 'V' },
      { symbol: 'I', meaning: 'Current', unit: 'A' },
      { symbol: 'R', meaning: 'Resistance', unit: 'Ω' },
      { symbol: 'P', meaning: 'Power dissipation', unit: 'W' },
    ],
  },

  // --- CHEMISTRY ---
  {
    id: 'chm-mole-titration',
    category: 'chemistry',
    title: 'The Mole Concept & Volumetric Titration',
    formulaLatex: 'n = \\frac{m}{M} \\quad | \\quad c = \\frac{n}{V} \\quad | \\quad \\frac{C_a V_a}{C_b V_b} = \\frac{n_a}{n_b}',
    formulaPlain: 'n = mass / MolarMass | C = n / V (dm³) | Titration: (Ca × Va) / (Cb × Vb) = na / nb',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk'],
    explanation: 'Core stoichiometric relationships linking grams, moles, molar mass, and solution concentrations.',
    variables: [
      { symbol: 'n', meaning: 'Number of moles', unit: 'mol' },
      { symbol: 'm', meaning: 'Mass of substance', unit: 'g' },
      { symbol: 'M', meaning: 'Molar mass', unit: 'g/mol' },
      { symbol: 'C', meaning: 'Molarity / Concentration', unit: 'mol/dm³' },
      { symbol: 'V', meaning: 'Volume in dm³ (divide cm³ by 1000)', unit: 'dm³' },
    ],
    commonExaminerTrap: 'Forgetting to convert volume from cm³ to dm³ when computing molarity.',
  },
  {
    id: 'chm-ideal-gas',
    category: 'chemistry',
    title: 'Ideal Gas Law & Boyle/Charles Combined Law',
    formulaLatex: 'PV = nRT \\quad | \\quad \\frac{P_1 V_1}{T_1} = \\frac{P_2 V_2}{T_2}',
    formulaPlain: 'P V = n R T | Combined: (P1 × V1) / T1 = (P2 × V2) / T2',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk', 'sat'],
    explanation: 'Equates state variables for an ideal gas. Temperature must ALWAYS be expressed in Kelvin (K = °C + 273).',
    variables: [
      { symbol: 'P', meaning: 'Pressure', unit: 'Pa or atm' },
      { symbol: 'V', meaning: 'Volume', unit: 'm³ or dm³' },
      { symbol: 'T', meaning: 'Absolute temperature', unit: 'Kelvin (K)' },
      { symbol: 'R', meaning: '8.314 J/(mol K) or 0.0821 atm L/(mol K)' },
    ],
    commonExaminerTrap: 'Using temperature in Celsius instead of converting to Kelvin.',
  },
  {
    id: 'chm-ph-equilibria',
    category: 'chemistry',
    title: 'pH Scale & Ionic Product of Water',
    formulaLatex: 'pH = -\\log_{10}[H^+] \\quad | \\quad pH + pOH = 14 \\quad | \\quad K_w = [H^+][OH^-] = 1.0 \\times 10^{-14}',
    formulaPlain: 'pH = -log₁₀[H⁺] | pH + pOH = 14 at 25°C | Kw = [H⁺][OH⁻] = 1.0 × 10⁻¹⁴',
    targetBoards: ['waec', 'neco', 'jamb', 'igcse', 'alevel_uk', 'ap_ib'],
    explanation: 'Measures hydrogen ion concentration and acidity/alkalinity in aqueous systems.',
    variables: [
      { symbol: '[H⁺]', meaning: 'Hydrogen / Hydronium ion concentration', unit: 'mol/dm³' },
      { symbol: 'pH', meaning: 'Acidity index (0 to 14)' },
    ],
  },
];

// ============================================================================
// 3. OFFICIAL CHIEF EXAMINER COMMAND WORDS GLOSSARY
// ============================================================================
export const EXAM_COMMAND_WORDS: CommandWordItem[] = [
  {
    word: 'State / Name',
    level: 'Low',
    expectedMarks: '1 Mark',
    meaning: 'Give a specific name, value or brief statement without explanation or calculation.',
    examinerExpectation: 'No reasoning required. Do not waste time writing paragraphs; a direct phrase or exact number earns full credit.',
    examplePrompt: 'State the law of conservation of energy.',
    proTip: 'Be brief. If asked to state two factors, only the first two will be marked.',
  },
  {
    word: 'Describe',
    level: 'Medium',
    expectedMarks: '2–3 Marks',
    meaning: 'Give a detailed, factual account of what happens or a sequence of steps without needing to explain why.',
    examinerExpectation: 'Focus on observable phenomena, physical appearance, or chronological steps.',
    examplePrompt: 'Describe the visual changes observed when copper(II) carbonate is heated strongly.',
    proTip: 'Mention initial state, change during reaction, and final product appearance.',
  },
  {
    word: 'Explain',
    level: 'High',
    expectedMarks: '2–4 Marks',
    meaning: 'Set out purposes, reasons, or mechanisms; make the cause-and-effect relationship crystal clear.',
    examinerExpectation: 'Requires linking a scientific law to the scenario. Always use "because" or "this occurs as a result of".',
    examplePrompt: 'Explain why the boiling point of water is higher than that of hydrogen sulfide.',
    proTip: 'Name the specific force/bonding (e.g. hydrogen bonding vs van der Waals) and compare energy required.',
  },
  {
    word: 'Calculate',
    level: 'Medium',
    expectedMarks: '2–5 Marks',
    meaning: 'Work out from given numerical information using formulas; show intermediate working steps.',
    examinerExpectation: 'Method marks (M1) awarded for correct formula and substitution; Accuracy marks (A1) for final answer with correct units.',
    examplePrompt: 'Calculate the acceleration of a 5 kg block when pulled by a 20 N horizontal force against 5 N friction.',
    proTip: 'Never jump straight to the final number; if your arithmetic has a slip, method marks save you.',
  },
  {
    word: 'Deduce',
    level: 'High',
    expectedMarks: '2–3 Marks',
    meaning: 'Draw a logical conclusion from given information, tables, or graphs using prior syllabus knowledge.',
    examinerExpectation: 'Requires synthesis: extract data from prompt and connect to theoretical principle.',
    examplePrompt: 'Deduce whether the reaction is endothermic or exothermic based on Table 2.',
    proTip: 'State the evidence directly from the table first, then state your deduction.',
  },
  {
    word: 'Evaluate / Discuss',
    level: 'Evaluative',
    expectedMarks: '4–8 Marks',
    meaning: 'Weigh arguments for and against; assess advantages and disadvantages; draw a justified conclusion.',
    examinerExpectation: 'Both sides must be addressed before reaching a verdict. One-sided responses are capped at half marks.',
    examplePrompt: 'Evaluate the environmental and economic impacts of nuclear energy compared to fossil fuels.',
    proTip: 'Structure into: (1) Benefits, (2) Drawbacks, (3) Final substantiated judgment.',
  },
  {
    word: 'Justify',
    level: 'High',
    expectedMarks: '2–4 Marks',
    meaning: 'Provide valid evidence, theoretical principles, or mathematical proofs supporting an assertion.',
    examinerExpectation: 'You must substantiate why your claim is valid and why alternatives are inadequate.',
    examplePrompt: 'Justify your choice of indicator for a weak acid - strong base titration.',
    proTip: 'State the pH range of the equivalence point and show that the indicator changes color within that range.',
  },
];

// ============================================================================
// 4. GRADE BOUNDARY ESTIMATION MATRICES
// ============================================================================
export const GRADE_BOUNDARY_SYSTEMS: ExamBoardGradeSystem[] = [
  {
    boardId: 'waec',
    boardName: 'WAEC (WASSCE) 9-Point Scale',
    distinctionNotes: 'Requires 75%+ for A1. Credit grades (C4-C6) satisfy university matriculation requirements.',
    boundaries: [
      { gradeLabel: 'A1 (Excellent)', minPercentage: 75, maxPercentage: 100, description: 'Outstanding mastery; flawless method and accuracy', classification: 'distinction', colorBadgeClass: 'bg-emerald-500 text-white' },
      { gradeLabel: 'B2 (Very Good)', minPercentage: 70, maxPercentage: 74, description: 'Strong conceptual understanding with minor slips', classification: 'distinction', colorBadgeClass: 'bg-teal-500 text-white' },
      { gradeLabel: 'B3 (Good)', minPercentage: 65, maxPercentage: 69, description: 'Sound grasp of syllabus objectives', classification: 'distinction', colorBadgeClass: 'bg-cyan-500 text-white' },
      { gradeLabel: 'C4 (Credit)', minPercentage: 60, maxPercentage: 64, description: 'Upper credit standard', classification: 'credit', colorBadgeClass: 'bg-blue-500 text-white' },
      { gradeLabel: 'C5 (Credit)', minPercentage: 55, maxPercentage: 59, description: 'Solid middle credit', classification: 'credit', colorBadgeClass: 'bg-indigo-500 text-white' },
      { gradeLabel: 'C6 (Credit)', minPercentage: 50, maxPercentage: 54, description: 'Baseline credit passing tier', classification: 'credit', colorBadgeClass: 'bg-violet-500 text-white' },
      { gradeLabel: 'D7 (Pass)', minPercentage: 45, maxPercentage: 49, description: 'Weak pass; foundational gaps present', classification: 'pass', colorBadgeClass: 'bg-amber-500 text-white' },
      { gradeLabel: 'E8 (Pass)', minPercentage: 40, maxPercentage: 44, description: 'Bare minimum pass', classification: 'pass', colorBadgeClass: 'bg-orange-500 text-white' },
      { gradeLabel: 'F9 (Fail)', minPercentage: 0, maxPercentage: 39, description: 'Inadequate mastery; intensive remediation required', classification: 'fail', colorBadgeClass: 'bg-rose-500 text-white' },
    ],
  },
  {
    boardId: 'igcse',
    boardName: 'Cambridge IGCSE (A* to G)',
    distinctionNotes: 'A* awarded to top candidates scoring 85%+ depending on paper component weighting.',
    boundaries: [
      { gradeLabel: 'A*', minPercentage: 85, maxPercentage: 100, description: 'Exceptional international distinction', classification: 'distinction', colorBadgeClass: 'bg-emerald-500 text-white' },
      { gradeLabel: 'A', minPercentage: 75, maxPercentage: 84, description: 'High distinction', classification: 'distinction', colorBadgeClass: 'bg-teal-500 text-white' },
      { gradeLabel: 'B', minPercentage: 65, maxPercentage: 74, description: 'Merit level performance', classification: 'credit', colorBadgeClass: 'bg-blue-500 text-white' },
      { gradeLabel: 'C', minPercentage: 55, maxPercentage: 64, description: 'Standard international benchmark pass', classification: 'credit', colorBadgeClass: 'bg-indigo-500 text-white' },
      { gradeLabel: 'D', minPercentage: 45, maxPercentage: 54, description: 'Near pass grade', classification: 'pass', colorBadgeClass: 'bg-amber-500 text-white' },
      { gradeLabel: 'E', minPercentage: 35, maxPercentage: 44, description: 'Lower tier passing', classification: 'pass', colorBadgeClass: 'bg-orange-500 text-white' },
      { gradeLabel: 'U (Ungraded)', minPercentage: 0, maxPercentage: 34, description: 'Below minimum threshold', classification: 'fail', colorBadgeClass: 'bg-rose-500 text-white' },
    ],
  },
  {
    boardId: 'sat',
    boardName: 'Digital SAT (Scaled 400–1600)',
    distinctionNotes: '1450+ places candidates in the 98th percentile worldwide.',
    boundaries: [
      { gradeLabel: '1500–1600 (99th Percentile)', minPercentage: 94, maxPercentage: 100, description: 'Ivy League / Top Tier Global Competitive', classification: 'distinction', colorBadgeClass: 'bg-emerald-500 text-white' },
      { gradeLabel: '1400–1490 (93rd Percentile)', minPercentage: 85, maxPercentage: 93, description: 'Selective University Admissions Tier', classification: 'distinction', colorBadgeClass: 'bg-teal-500 text-white' },
      { gradeLabel: '1250–1390 (80th Percentile)', minPercentage: 75, maxPercentage: 84, description: 'Above Average College Readiness', classification: 'credit', colorBadgeClass: 'bg-blue-500 text-white' },
      { gradeLabel: '1050–1240 (55th Percentile)', minPercentage: 60, maxPercentage: 74, description: 'National Average Benchmark', classification: 'credit', colorBadgeClass: 'bg-indigo-500 text-white' },
      { gradeLabel: 'Under 1050 (Needs Prep)', minPercentage: 0, maxPercentage: 59, description: 'Focus on Core Reading & Math Concepts', classification: 'fail', colorBadgeClass: 'bg-amber-500 text-white' },
    ],
  },
];

// ============================================================================
// 5. OFFICIAL UPCOMING EXAMINATION COUNTDOWNS
// ============================================================================
export const UPCOMING_EXAM_SCHEDULES: ExamCountdownTarget[] = [
  {
    id: 'waec-2026-mayjune',
    boardId: 'waec',
    examTitle: 'WASSCE School Candidates Series',
    seriesSession: 'May / June 2026 Main Examination',
    targetDateIso: '2026-05-18T08:30:00',
    officialWebsite: 'https://www.waeconline.org.ng/',
    iconEmoji: '🇳🇬',
  },
  {
    id: 'jamb-2026-utme',
    boardId: 'jamb',
    examTitle: 'JAMB UTME CBT National Examination',
    seriesSession: 'April 2026 Tertiary Admissions',
    targetDateIso: '2026-04-20T07:00:00',
    officialWebsite: 'https://www.jamb.gov.ng/',
    iconEmoji: '🎓',
  },
  {
    id: 'caie-2026-mayjune',
    boardId: 'igcse',
    examTitle: 'Cambridge IGCSE & A-Level Series',
    seriesSession: 'May / June 2026 Series',
    targetDateIso: '2026-05-04T09:00:00',
    officialWebsite: 'https://www.cambridgeinternational.org/',
    iconEmoji: '🇬🇧',
  },
  {
    id: 'sat-2026-spring',
    boardId: 'sat',
    examTitle: 'Digital SAT International Administration',
    seriesSession: 'May 2026 Global Testing Day',
    targetDateIso: '2026-05-09T08:00:00',
    officialWebsite: 'https://satsuite.collegeboard.org/',
    iconEmoji: '🇺🇸',
  },
];

// ============================================================================
// 6. SYLLABUS TOPIC MASTERY MATRIX (Populated strictly from real user sessions)
// ============================================================================
export const SYLLABUS_HEATMAP_SEEDS: SyllabusHeatmapTopic[] = [];
