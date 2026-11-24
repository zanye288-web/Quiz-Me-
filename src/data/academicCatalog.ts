import {
  AcademicStage,
  AcademicSubLevelId,
  DifficultyTier,
  EducationalImageCategory,
  QuestionStyle,
  TutorExplanationMode,
} from '../types/academicProfile';

export interface AcademicSubLevelMeta {
  id: AcademicSubLevelId;
  stage: AcademicStage;
  label: string;
  shortLabel: string;
  ageRange: string;
  complexityRank: number; // 1 (Preschool) to 10 (Postdoc)
  summary: string;
}

export interface AcademicStageMeta {
  id: AcademicStage;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
  subLevels: AcademicSubLevelMeta[];
}

export const ACADEMIC_STAGE_CATALOG: AcademicStageMeta[] = [
  {
    id: 'early_education',
    label: 'A. Early Education',
    shortLabel: 'Early Years',
    description: 'Playful sensory foundations, phonics, counting, and visual discovery.',
    icon: '🌱',
    subLevels: [
      { id: 'preschool', stage: 'early_education', label: 'Preschool', shortLabel: 'Preschool', ageRange: 'Ages 3–4', complexityRank: 1, summary: 'Simple concrete nouns, counting 1–20, shapes, colors, gentle prompts.' },
      { id: 'kindergarten', stage: 'early_education', label: 'Kindergarten', shortLabel: 'Kindergarten', ageRange: 'Ages 4–6', complexityRank: 1.5, summary: 'Early phonics, basic addition/subtraction, nature observation, short sentences.' },
      { id: 'nursery', stage: 'early_education', label: 'Nursery', shortLabel: 'Nursery', ageRange: 'Ages 2–4', complexityRank: 1, summary: 'Foundational sensory concepts, sorting, animals, everyday objects.' },
      { id: 'early_childhood_education', stage: 'early_education', label: 'Early Childhood Education', shortLabel: 'ECE', ageRange: 'Ages 3–6', complexityRank: 1.5, summary: 'Play-based curiosity, pattern recognition, early literacy & numeracy.' },
    ],
  },
  {
    id: 'primary',
    label: 'B. Primary Education',
    shortLabel: 'Primary',
    description: 'Core literacy, arithmetic fluency, basic science inquiry, and world awareness.',
    icon: '📘',
    subLevels: [
      { id: 'primary_1', stage: 'primary', label: 'Primary 1', shortLabel: 'Primary 1', ageRange: 'Ages 6–7', complexityRank: 2, summary: 'Single-step addition/subtraction, simple cause-and-effect, concrete vocabulary.' },
      { id: 'primary_2', stage: 'primary', label: 'Primary 2', shortLabel: 'Primary 2', ageRange: 'Ages 7–8', complexityRank: 2.3, summary: 'Place value, basic life cycles, reading comprehension.' },
      { id: 'primary_3', stage: 'primary', label: 'Primary 3', shortLabel: 'Primary 3', ageRange: 'Ages 8–9', complexityRank: 2.6, summary: 'Multiplication/division, simple fractions, habitats and forces.' },
      { id: 'primary_4', stage: 'primary', label: 'Primary 4', shortLabel: 'Primary 4', ageRange: 'Ages 9–10', complexityRank: 3, summary: 'Decimals, states of matter, introductory ecosystems & energy.' },
      { id: 'primary_5', stage: 'primary', label: 'Primary 5', shortLabel: 'Primary 5', ageRange: 'Ages 10–11', complexityRank: 3.4, summary: 'Percentages, ratios, human organ systems, Earth systems.' },
      { id: 'primary_6', stage: 'primary', label: 'Primary 6', shortLabel: 'Primary 6', ageRange: 'Ages 11–12', complexityRank: 3.8, summary: 'Pre-algebra readiness, circuits, structured reasoning & common entrance.' },
      { id: 'grade_1', stage: 'primary', label: 'Grade 1', shortLabel: 'Grade 1', ageRange: 'Ages 6–7', complexityRank: 2, summary: 'Grade 1 foundational reading, math facts, and observation.' },
      { id: 'grade_2', stage: 'primary', label: 'Grade 2', shortLabel: 'Grade 2', ageRange: 'Ages 7–8', complexityRank: 2.3, summary: 'Grade 2 multi-digit arithmetic, habitats, community studies.' },
      { id: 'grade_3', stage: 'primary', label: 'Grade 3', shortLabel: 'Grade 3', ageRange: 'Ages 8–9', complexityRank: 2.6, summary: 'Grade 3 multiplication, fractions, motion & matter.' },
      { id: 'grade_4', stage: 'primary', label: 'Grade 4', shortLabel: 'Grade 4', ageRange: 'Ages 9–10', complexityRank: 3, summary: 'Grade 4 multi-step arithmetic, energy transfer, geography.' },
      { id: 'grade_5', stage: 'primary', label: 'Grade 5', shortLabel: 'Grade 5', ageRange: 'Ages 10–11', complexityRank: 3.4, summary: 'Grade 5 fractions/decimals, cellular basics, historical reasoning.' },
      { id: 'grade_6', stage: 'primary', label: 'Grade 6', shortLabel: 'Grade 6', ageRange: 'Ages 11–12', complexityRank: 3.8, summary: 'Grade 6 ratios, introductory variables, planetary & biological systems.' },
      { id: 'international_primary', stage: 'primary', label: 'International Primary Curriculum (IPC / PYP)', shortLabel: 'Intl Primary', ageRange: 'Ages 6–11', complexityRank: 3.2, summary: 'Inquiry-based international primary standards across STEM and humanities.' },
    ],
  },
  {
    id: 'secondary',
    label: 'C. Secondary Education',
    shortLabel: 'Secondary',
    description: 'Junior & Senior Secondary, IGCSE, GCSE, O-Level, A-Level, Middle & High School.',
    icon: '🎓',
    subLevels: [
      { id: 'jss1', stage: 'secondary', label: 'Junior Secondary School 1 (JSS1)', shortLabel: 'JSS1', ageRange: 'Ages 11–12', complexityRank: 4.2, summary: 'Transition from primary arithmetic to algebraic symbols & Basic Science.' },
      { id: 'jss2', stage: 'secondary', label: 'Junior Secondary School 2 (JSS2)', shortLabel: 'JSS2', ageRange: 'Ages 12–13', complexityRank: 4.6, summary: 'Linear equations, cellular structures, word equations, analytical reading.' },
      { id: 'jss3', stage: 'secondary', label: 'Junior Secondary School 3 (JSS3 / BECE)', shortLabel: 'JSS3', ageRange: 'Ages 13–14', complexityRank: 5, summary: 'BECE readiness: simultaneous equations, basic stoichiometry, essay composition.' },
      { id: 'cambridge_lower_secondary', stage: 'secondary', label: 'Cambridge Lower Secondary (Stages 7–9)', shortLabel: 'Cambridge Lower', ageRange: 'Ages 11–14', complexityRank: 4.8, summary: 'Cambridge Checkpoint progression, scientific enquiry variables, structured explanations.' },
      { id: 'us_middle_school', stage: 'secondary', label: 'American Middle School (Grades 6–8)', shortLabel: 'US Middle', ageRange: 'Ages 11–14', complexityRank: 4.7, summary: 'Pre-algebra/Algebra I, Earth/Life/Physical science, evidence-based essays.' },
      { id: 'ss1', stage: 'secondary', label: 'Senior Secondary School 1 (SS1)', shortLabel: 'SS1', ageRange: 'Ages 14–15', complexityRank: 5.5, summary: 'Formal Physics, Chemistry, Biology, Trigonometry, and quadratic methods.' },
      { id: 'ss2', stage: 'secondary', label: 'Senior Secondary School 2 (SS2)', shortLabel: 'SS2', ageRange: 'Ages 15–16', complexityRank: 6, summary: 'Organic chemistry, electrostatics, calculus preview, literary criticism.' },
      { id: 'ss3', stage: 'secondary', label: 'Senior Secondary School 3 (SS3 / WAEC / NECO / JAMB)', shortLabel: 'SS3', ageRange: 'Ages 16–18', complexityRank: 6.5, summary: 'Full WASSCE/NECO/UTME rigor with marking-scheme command words & multi-step proofs.' },
      { id: 'igcse', stage: 'secondary', label: 'Cambridge IGCSE', shortLabel: 'IGCSE', ageRange: 'Ages 14–16', complexityRank: 6, summary: 'Cambridge Extended/Core command terms, Ao1/Ao2/Ao3 papers, mark-scheme precision.' },
      { id: 'gcse', stage: 'secondary', label: 'UK GCSE', shortLabel: 'GCSE', ageRange: 'Ages 14–16', complexityRank: 6, summary: 'UK Foundation/Higher tier GCSE standards, required practicals & structured evaluation.' },
      { id: 'o_level', stage: 'secondary', label: 'Cambridge / Singapore O-Level', shortLabel: 'O-Level', ageRange: 'Ages 14–16', complexityRank: 6.2, summary: 'Rigorous structured short-answer, derivations, and analytical problem solving.' },
      { id: 'us_high_school', stage: 'secondary', label: 'American High School (Grades 9–12 / Honors / AP)', shortLabel: 'US High School', ageRange: 'Ages 14–18', complexityRank: 6.4, summary: 'Algebra II/Precalc/AP STEM & DBQ Humanities with SAT/ACT analytical framing.' },
      { id: 'a_level', stage: 'secondary', label: 'A-Level (AS / A2 / Sixth Form)', shortLabel: 'A-Level', ageRange: 'Ages 16–19', complexityRank: 7.2, summary: 'Pre-university depth: differential calculus, thermodynamics, molecular mechanisms, historiography.' },
    ],
  },
  {
    id: 'undergraduate',
    label: 'D. Undergraduate Education',
    shortLabel: 'Undergraduate',
    description: 'University Year 1–6, Associate Degrees, and Honours Bachelor’s curricula.',
    icon: '🏛️',
    subLevels: [
      { id: 'associate_degree', stage: 'undergraduate', label: 'Associate Degree', shortLabel: 'Associate', ageRange: 'Ages 18–20', complexityRank: 7.5, summary: 'Applied college coursework, quantitative literacy, and domain foundations.' },
      { id: 'undergrad_year_1', stage: 'undergraduate', label: 'University Year 1 (100 Level)', shortLabel: 'Uni Year 1', ageRange: 'Ages 18–19', complexityRank: 7.8, summary: 'Introductory university lectures: calculus, linear algebra, molecular bio, general chem.' },
      { id: 'undergrad_year_2', stage: 'undergraduate', label: 'University Year 2 (200 Level)', shortLabel: 'Uni Year 2', ageRange: 'Ages 19–20', complexityRank: 8.1, summary: 'Intermediate core theory, proofs, statistical modeling, differential equations.' },
      { id: 'undergrad_year_3', stage: 'undergraduate', label: 'University Year 3 (300 Level)', shortLabel: 'Uni Year 3', ageRange: 'Ages 20–21', complexityRank: 8.4, summary: 'Upper-division synthesis, primary literature integration, complex multi-system problems.' },
      { id: 'undergrad_year_4', stage: 'undergraduate', label: 'University Year 4 (400 Level / Honours)', shortLabel: 'Uni Year 4', ageRange: 'Ages 21–22', complexityRank: 8.7, summary: 'Senior capstone/honours rigor, research methodology, theoretical critique.' },
      { id: 'undergrad_year_5', stage: 'undergraduate', label: 'University Year 5 (500 Level / Eng & Med)', shortLabel: 'Uni Year 5', ageRange: 'Ages 22–23', complexityRank: 8.9, summary: 'Professional Engineering, Pharmacy, Law, or Clinical Sciences Year 5.' },
      { id: 'undergrad_year_6', stage: 'undergraduate', label: 'University Year 6 (600 Level / Clinical)', shortLabel: 'Uni Year 6', ageRange: 'Ages 23–24', complexityRank: 9.1, summary: 'Final-year Medicine, Architecture, or Veterinary clinical synthesis.' },
      { id: 'bachelors_degree', stage: 'undergraduate', label: "Bachelor's Degree (General BSc / BA)", shortLabel: "Bachelor's", ageRange: 'Ages 18–22', complexityRank: 8.3, summary: 'Comprehensive undergraduate degree-level rigor across core & applied modules.' },
    ],
  },
  {
    id: 'postgraduate',
    label: 'E. Postgraduate Education',
    shortLabel: 'Postgraduate',
    description: 'Postgraduate Diploma, Master’s, Doctorate (PhD), and Postdoctoral research.',
    icon: '🔬',
    subLevels: [
      { id: 'postgraduate_diploma', stage: 'postgraduate', label: 'Postgraduate Diploma (PGD)', shortLabel: 'PGD', ageRange: 'Graduate', complexityRank: 9.2, summary: 'Specialized professional and theoretical graduate mastery.' },
      { id: 'masters_degree', stage: 'postgraduate', label: "Master's Degree (MSc / MA / MEng / MBA)", shortLabel: "Master's", ageRange: 'Graduate', complexityRank: 9.5, summary: 'Advanced graduate seminars, formal derivations, primary empirical critique.' },
      { id: 'doctorate_phd', stage: 'postgraduate', label: 'Doctorate (PhD / DPhil)', shortLabel: 'PhD', ageRange: 'Doctoral', complexityRank: 9.8, summary: 'Frontier research synthesis, epistemological edge cases, formal proof rigor.' },
      { id: 'postdoctoral_research', stage: 'postgraduate', label: 'Postdoctoral & Advanced Academic Research', shortLabel: 'Postdoc', ageRange: 'Research', complexityRank: 10, summary: 'Peer-reviewed specialist discourse, open problems, advanced formalisms.' },
    ],
  },
];

export const ALL_SUBLEVELS: AcademicSubLevelMeta[] = ACADEMIC_STAGE_CATALOG.flatMap((s) => s.subLevels);

export function getSubLevelMeta(id?: string): AcademicSubLevelMeta {
  return (
    ALL_SUBLEVELS.find((s) => s.id === id) ||
    ALL_SUBLEVELS.find((s) => s.id === 'ss3')!
  );
}

export const COUNTRY_OPTIONS: string[] = [
  'Nigeria',
  'United Kingdom',
  'United States',
  'International / Global',
  'Cambridge International',
  'Ghana',
  'Kenya',
  'South Africa',
  'India',
  'Singapore',
  'Canada',
  'Australia',
  'Germany',
  'France',
  'Brazil',
];

export const CURRICULUM_OPTIONS: Array<{ id: string; label: string; countries: string[] }> = [
  { id: 'NERDC', label: 'Nigeria — NERDC National Curriculum', countries: ['Nigeria'] },
  { id: 'WAEC_NECO', label: 'West African Senior School Curriculum (WAEC/NECO)', countries: ['Nigeria', 'Ghana'] },
  { id: 'UK_NC', label: 'United Kingdom — National Curriculum', countries: ['United Kingdom'] },
  { id: 'CAMBRIDGE_INTL', label: 'Cambridge International Curriculum (Primary / Lower / IGCSE / A-Level)', countries: ['Cambridge International', 'International / Global', 'United Kingdom', 'Nigeria', 'Singapore', 'Kenya', 'India'] },
  { id: 'IB', label: 'International Baccalaureate (IB PYP / MYP / DP)', countries: ['International / Global', 'United States', 'United Kingdom', 'Canada', 'Singapore'] },
  { id: 'US_COMMON_CORE', label: 'United States — Common Core / NGSS / AP', countries: ['United States'] },
  { id: 'KENYA_CBC', label: 'Kenya — KICD CBC / KCSE Curriculum', countries: ['Kenya'] },
  { id: 'SA_CAPS', label: 'South Africa — CAPS / NSC Matric', countries: ['South Africa'] },
  { id: 'INDIA_CBSE_NCERT', label: 'India — NCERT / CBSE / ICSE', countries: ['India'] },
  { id: 'SINGAPORE_MOE', label: 'Singapore — MOE Syllabus', countries: ['Singapore'] },
  { id: 'HIGHER_ED_STANDARD', label: 'University / Tertiary Academic Standard', countries: ['International / Global', 'United Kingdom', 'United States', 'Nigeria', 'Canada', 'Australia', 'India'] },
  { id: 'GENERAL', label: 'General International Academic Standard', countries: ['International / Global'] },
];

export const EXAM_SYSTEM_OPTIONS: string[] = [
  'General Classroom / Continuous Assessment',
  'WAEC (WASSCE)',
  'JAMB UTME',
  'NECO',
  'BECE (Junior WAEC)',
  'Cambridge Primary / Lower Secondary Checkpoint',
  'Cambridge IGCSE',
  'UK GCSE',
  'O-Level',
  'A-Level (AS / A2)',
  'IB Diploma / MYP',
  'SAT / ACT',
  'AP (Advanced Placement)',
  'KCSE (Kenya)',
  'NSC Matric (South Africa)',
  'CBSE / JEE / NEET (India)',
  'University Semester / Honours Exam',
  'Graduate Qualifying / PhD Seminar',
];

export interface DifficultyTierMeta {
  id: DifficultyTier;
  label: string;
  shortDesc: string;
  calibrationNote: string;
  badgeColor: string;
}

export const DIFFICULTY_TIER_CATALOG: DifficultyTierMeta[] = [
  {
    id: 'Beginner',
    label: 'Beginner',
    shortDesc: 'Core recognition & guided entry',
    calibrationNote: 'Introductory recall and direct definitions relative to the student’s current academic level.',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  },
  {
    id: 'Easy',
    label: 'Easy',
    shortDesc: 'Single-step fluency & comprehension',
    calibrationNote: 'Straightforward single-concept checks confirming baseline understanding at the selected academic level.',
    badgeColor: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300 dark:border-sky-800',
  },
  {
    id: 'Intermediate',
    label: 'Intermediate',
    shortDesc: 'Standard syllabus application',
    calibrationNote: 'Balanced conceptual application, two-step reasoning, and realistic distractors calibrated to this level.',
    badgeColor: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
  },
  {
    id: 'Advanced',
    label: 'Advanced',
    shortDesc: 'Multi-step synthesis & transfer',
    calibrationNote: 'Challenging multi-concept transfer and edge cases within the selected academic level — never skipping stages.',
    badgeColor: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  },
  {
    id: 'Expert',
    label: 'Expert',
    shortDesc: 'Distinction / Olympiad ceiling for level',
    calibrationNote: 'Peak distinction-grade mastery, counter-intuitive pitfalls, and deep justification bounded appropriately to the student’s academic stage.',
    badgeColor: 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-800',
  },
];

export interface QuestionStyleMeta {
  id: QuestionStyle;
  label: string;
  shortLabel: string;
  description: string;
  legacyType: 'multiple_choice' | 'fill_in_blank' | 'open_explanation' | 'code_media_challenge';
}

export const QUESTION_STYLE_CATALOG: QuestionStyleMeta[] = [
  { id: 'multiple_choice', label: 'Multiple Choice', shortLabel: 'MCQ', description: 'Four distinct options with one unambiguous correct answer.', legacyType: 'multiple_choice' },
  { id: 'true_false', label: 'True or False', shortLabel: 'True/False', description: 'Crisp assertion testing conceptual truth vs. common misconception.', legacyType: 'multiple_choice' },
  { id: 'fill_in_blank', label: 'Fill in the Blanks', shortLabel: 'Fill Blank', description: 'Sentence completion verifying exact academic terminology.', legacyType: 'fill_in_blank' },
  { id: 'short_answer', label: 'Short-Answer Questions', shortLabel: 'Short Answer', description: 'Focused 1–3 sentence analytical response with mark-scheme keywords.', legacyType: 'open_explanation' },
  { id: 'long_answer', label: 'Long-Answer Questions', shortLabel: 'Long Answer', description: 'Extended structured explanation or essay with multi-point rubric.', legacyType: 'open_explanation' },
  { id: 'structured', label: 'Structured Questions (Multi-Part)', shortLabel: 'Structured', description: 'Scaffolded (a), (b), (c) parts building from recall to analysis.', legacyType: 'open_explanation' },
  { id: 'mathematical', label: 'Mathematical Problems', shortLabel: 'Math Problem', description: 'Step-by-step quantitative derivation and independently verified numeric answer.', legacyType: 'open_explanation' },
  { id: 'application', label: 'Application-Based Questions', shortLabel: 'Application', description: 'Apply theory to unfamiliar laboratory, industry, or everyday contexts.', legacyType: 'multiple_choice' },
  { id: 'critical_thinking', label: 'Critical-Thinking Questions', shortLabel: 'Critical Thinking', description: 'Evaluate evidence, detect flaws in reasoning, or justify competing claims.', legacyType: 'open_explanation' },
  { id: 'scenario', label: 'Scenario-Based Questions', shortLabel: 'Scenario', description: 'Real-world case vignette requiring diagnosis, decision, or prediction.', legacyType: 'multiple_choice' },
  { id: 'diagram_interpretation', label: 'Diagram Interpretation', shortLabel: 'Diagram', description: 'Analyze verified labeled visuals, maps, graphs, or scientific figures.', legacyType: 'code_media_challenge' },
  { id: 'past_paper', label: 'Past-Paper-Style Questions', shortLabel: 'Past Paper', description: 'Authentic board command terms, mark allocations, and examiner precision.', legacyType: 'open_explanation' },
];

export interface TutorModeMeta {
  id: TutorExplanationMode;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
}

export const TUTOR_EXPLANATION_MODES: TutorModeMeta[] = [
  { id: 'simple', label: 'Simple Explanation', shortLabel: 'Simple', description: 'Clear intuitive picture first, stripped of unnecessary jargon.', icon: '✨' },
  { id: 'detailed', label: 'Detailed Explanation', shortLabel: 'Detailed', description: 'Full mechanisms, definitions, nuances, and cause-and-effect links.', icon: '📖' },
  { id: 'step_by_step', label: 'Step-by-Step Teaching', shortLabel: 'Step-by-Step', description: 'Guided numbered progression checking one idea at a time.', icon: '🪜' },
  { id: 'real_world', label: 'Real-World Examples', shortLabel: 'Real-World', description: 'Concrete everyday phenomena, labs, and industry applications.', icon: '🌍' },
  { id: 'exam_prep', label: 'Exam Preparation', shortLabel: 'Exam Prep', description: 'Command words, mark-scheme phrases, and trap-avoidance alerts.', icon: '🎯' },
  { id: 'advanced_academic', label: 'Advanced Academic Explanation', shortLabel: 'Advanced Academic', description: 'Formal proofs, scholarly frameworks, and rigorous edge cases for your stage.', icon: '🔬' },
];

export interface SubjectSpecialization {
  id: string;
  label: string;
  pedagogyRules: string;
  notationAndTerminology: string;
  validationChecks: string;
  prerequisiteMap: Record<string, string[]>;
}

export const SUBJECT_SPECIALIZATIONS: SubjectSpecialization[] = [
  {
    id: 'General',
    label: 'Auto-Detect / Interdisciplinary',
    pedagogyRules: 'Adapt explanations dynamically to the detected discipline; anchor core definitions before synthesis.',
    notationAndTerminology: 'Use clear, accurate academic vocabulary calibrated to the student’s stage.',
    validationChecks: 'Verify factual accuracy, zero ambiguity, and strict alignment between question stem and answer.',
    prerequisiteMap: {},
  },
  {
    id: 'Mathematics',
    label: 'Mathematics',
    pedagogyRules: 'Show explicit symbolic steps, state properties/theorems used, and teach common sign/order-of-operations traps.',
    notationAndTerminology: 'Use unambiguous mathematical notation (^ for powers, fractions a/b, exact vs rounded decimal precision).',
    validationChecks: 'Independently compute every arithmetic/algebraic solution; verify units and check for extraneous roots.',
    prerequisiteMap: {
      algebra: ['Negative numbers & integers', 'Order of operations (BODMAS/PEMDAS)'],
      'quadratic equations': ['Linear equations', 'Factorization & algebraic expansion'],
      calculus: ['Functions & graphs', 'Limits & algebraic manipulation', 'Trigonometric identities'],
      trigonometry: ['Pythagoras theorem', 'Angle sum & ratios'],
      probability: ['Fractions, decimals & percentages', 'Counting principles'],
    },
  },
  {
    id: 'Further Mathematics',
    label: 'Further Mathematics',
    pedagogyRules: 'Emphasize formal proofs (induction, matrices, complex numbers, differential equations) and geometric intuition.',
    notationAndTerminology: 'Vectors, matrices, Argand plane notation, differential operators d/dx, and formal quantifiers.',
    validationChecks: 'Verify determinants, eigenvalues, boundary conditions, and domain/codomain restrictions.',
    prerequisiteMap: {
      matrices: ['Systems of linear equations', 'Determinants & vectors'],
      'complex numbers': ['Quadratic roots', 'Polar coordinates & trigonometry'],
      'differential equations': ['Single-variable differentiation & integration'],
    },
  },
  {
    id: 'Physics',
    label: 'Physics',
    pedagogyRules: 'Start from physical laws and conservation principles, draw free-body/vector mental models, and enforce SI units.',
    notationAndTerminology: 'SI units (m, kg, s, N, J, W, C, V, A, Ω), vector vs scalar distinction, significant figures.',
    validationChecks: 'Verify dimensional consistency, unit conversions (e.g. km/h to m/s), sign conventions, and limiting behavior.',
    prerequisiteMap: {
      kinematics: ['Vectors & scalars', 'Algebraic rearrangement & unit conversion'],
      dynamics: ['Kinematics & Newton’s laws', 'Force resolution'],
      electricity: ['Charge conservation', 'Ohmic ratios & proportional reasoning'],
      thermodynamics: ['Energy conservation', 'Ideal gas proportionalities'],
    },
  },
  {
    id: 'Chemistry',
    label: 'Chemistry',
    pedagogyRules: 'Connect macroscopic observations to particulate/atomic models and energetic/kinetic explanations.',
    notationAndTerminology: 'Balanced chemical equations with state symbols (s, l, g, aq), oxidation states, IUPAC nomenclature.',
    validationChecks: 'Check conservation of atoms & charge in every equation, correct molar mass & stoichiometry ratios.',
    prerequisiteMap: {
      stoichiometry: ['Atomic mass & periodic table', 'Balancing chemical equations', 'Mole concept'],
      'chemical bonding': ['Atomic structure & electron configuration'],
      'acids and bases': ['Ionic equations', 'Logarithmic pH scale / concentration'],
      'organic chemistry': ['Covalent bonding & carbon hybridization', 'Functional group classification'],
    },
  },
  {
    id: 'Biology',
    label: 'Biology',
    pedagogyRules: 'Tie structure to biological function across molecular, cellular, organismal, and ecological scales.',
    notationAndTerminology: 'Accurate Latin binomials, organelle names, enzyme specificity, metabolic pathways, genetic alleles.',
    validationChecks: 'Distinguish photosynthesis vs respiration, mitosis vs meiosis, genotype vs phenotype without misconception.',
    prerequisiteMap: {
      genetics: ['Cell structure & nucleus', 'Mitosis & meiosis', 'DNA replication basics'],
      photosynthesis: ['Cell organelles (chloroplast)', 'Gas exchange & energy transfer'],
      ecology: ['Food chains & trophic levels', 'Biotic vs abiotic factors'],
    },
  },
  {
    id: 'English Language',
    label: 'English Language',
    pedagogyRules: 'Teach grammar rules, rhetorical devices, comprehension inference, and register with textual evidence.',
    notationAndTerminology: 'Parts of speech, clauses, syntax, tone, register, phonetics/stress where appropriate.',
    validationChecks: 'Ensure grammar choices have one clear standard-English answer and avoid dialect ambiguity unless tested.',
    prerequisiteMap: {
      'essay writing': ['Paragraph cohesion & thesis statements', 'Sentence structure & punctuation'],
      comprehension: ['Context clues', 'Literal vs inferential meaning'],
    },
  },
  {
    id: 'Literature',
    label: 'Literature',
    pedagogyRules: 'Analyze theme, characterization, literary devices, historical context, and close textual evidence.',
    notationAndTerminology: 'Metaphor, dramatic irony, enjambment, motif, narrator reliability, stanzaic form.',
    validationChecks: 'Never invent fake quotes or attribute passages to the wrong author/work; ground analysis accurately.',
    prerequisiteMap: {
      'literary analysis': ['Figurative language identification', 'Plot & narrative voice'],
    },
  },
  {
    id: 'History',
    label: 'History',
    pedagogyRules: 'Trace causation, chronology, primary vs secondary sources, continuity/change, and multiple perspectives.',
    notationAndTerminology: 'Exact verified dates/centuries, historiography, treaties, socio-political movements.',
    validationChecks: 'Double-check every historical year, figure, and treaty name; never fabricate dates when uncertain.',
    prerequisiteMap: {
      'source evaluation': ['Chronological ordering', 'Distinguishing fact from opinion'],
    },
  },
  {
    id: 'Geography',
    label: 'Geography',
    pedagogyRules: 'Integrate spatial patterns, physical processes (tectonics, climate, hydrology), and human-environment systems.',
    notationAndTerminology: 'Latitude/longitude, drainage basin terms, biome classification, demographic transition stages.',
    validationChecks: 'Verify directional/spatial facts, map scale math, and physical process sequences.',
    prerequisiteMap: {
      climate: ['Latitude & solar insolation', 'Atmospheric circulation basics'],
    },
  },
  {
    id: 'Computer Science',
    label: 'Computer Science',
    pedagogyRules: 'Balance algorithmic thinking, trace tables, complexity bounds, systems architecture, and clean code.',
    notationAndTerminology: 'Big-O notation, binary/hexadecimal, data structures, control flow, memory & network protocols.',
    validationChecks: 'Dry-run code snippets & logic gates step-by-step to guarantee output accuracy; avoid pseudo-bugs.',
    prerequisiteMap: {
      recursion: ['Functions & call stack', 'Conditional branching & base cases'],
      'data structures': ['Arrays & loops', 'Time/space complexity basics'],
    },
  },
  {
    id: 'Economics',
    label: 'Economics',
    pedagogyRules: 'Distinguish micro vs macro mechanisms, ceteris paribus assumptions, elasticity, and policy trade-offs.',
    notationAndTerminology: 'Supply/demand shifts vs movements, GDP/inflation/CPI, marginal utility, fiscal vs monetary tools.',
    validationChecks: 'Verify sign of slopes/shifts (e.g. demand curve shift vs movement along curve) and percentage calculations.',
    prerequisiteMap: {
      macroeconomics: ['Supply & demand equilibrium', 'Opportunity cost & scarcity'],
    },
  },
  {
    id: 'Government',
    label: 'Government & Civics',
    pedagogyRules: 'Explain constitutional structures, separation of powers, electoral systems, and comparative governance clearly.',
    notationAndTerminology: 'Legislature, executive, judiciary, federalism, sovereignty, checks and balances.',
    validationChecks: 'Ensure institutional comparisons remain politically neutral, accurate, and constitutionally grounded.',
    prerequisiteMap: {},
  },
  {
    id: 'Agricultural Science',
    label: 'Agricultural Science',
    pedagogyRules: 'Connect soil science, crop production, animal husbandry, and sustainable agri-economics practically.',
    notationAndTerminology: 'Soil pH, NPK nutrients, crop rotation, photosynthetic yield, pest management (IPM).',
    validationChecks: 'Verify biological & chemical accuracy of soil, nutrient, and livestock practices.',
    prerequisiteMap: {},
  },
  {
    id: 'Engineering',
    label: 'Engineering',
    pedagogyRules: 'Apply statics, dynamics, circuits, materials, control systems, and design constraints with unit discipline.',
    notationAndTerminology: 'Stress/strain (Pa), moments (N·m), phasors, Laplace/transfer functions, safety factors.',
    validationChecks: 'Verify conservation equations, boundary conditions, unit conversions, and dimensional correctness.',
    prerequisiteMap: {
      statics: ['Vectors & trigonometry', 'Newtonian equilibrium'],
      circuits: ['Ohm’s & Kirchhoff’s laws', 'Linear algebra / simultaneous equations'],
    },
  },
  {
    id: 'Medicine & Health Sciences',
    label: 'Medicine & Health Sciences',
    pedagogyRules: 'Integrate anatomy, physiology, pathophysiology, pharmacology, and clinical reasoning systematically.',
    notationAndTerminology: 'Anatomical planes, homeostasis, receptor kinetics, diagnostic criteria, ethical principles.',
    validationChecks: 'Ensure physiological mechanisms and pharmacological pathways are strictly accurate; flag educational scope.',
    prerequisiteMap: {
      pathophysiology: ['Normal anatomy & organ physiology', 'Cellular biochemistry'],
    },
  },
  {
    id: 'Business Studies',
    label: 'Business Studies',
    pedagogyRules: 'Cover strategy, marketing, accounting ratios, operations, and organizational leadership with real cases.',
    notationAndTerminology: 'Break-even point, gross/net margin, ROI, SWOT, cash flow vs profit.',
    validationChecks: 'Verify accounting identities (Assets = Liabilities + Equity) and financial percentage math.',
    prerequisiteMap: {
      accounting: ['Profit vs cash flow', 'Basic percentages & arithmetic'],
    },
  },
];

export function getSubjectSpecialization(subject?: string): SubjectSpecialization {
  if (!subject) return SUBJECT_SPECIALIZATIONS[0];
  const lower = subject.trim().toLowerCase();
  return (
    SUBJECT_SPECIALIZATIONS.find(
      (s) => s.id.toLowerCase() === lower || s.label.toLowerCase() === lower
    ) ||
    SUBJECT_SPECIALIZATIONS.find((s) => lower.includes(s.id.toLowerCase())) ||
    SUBJECT_SPECIALIZATIONS[0]
  );
}

export const EDUCATIONAL_IMAGE_CATEGORY_LABELS: Record<EducationalImageCategory, string> = {
  scientific_diagram: 'Scientific Diagram',
  biological_illustration: 'Biological Illustration',
  anatomical_diagram: 'Anatomical Diagram',
  historical_photograph: 'Historical Photograph',
  geographical_map: 'Geographical Map',
  mathematical_graph: 'Mathematical Graph',
  physics_diagram: 'Physics Diagram',
  chemistry_structure: 'Chemistry Structure',
  engineering_diagram: 'Engineering Diagram',
  real_world_photograph: 'Real-World Photograph',
  educational_illustration: 'Educational Illustration',
  labelled_model: 'Labelled Model',
};
