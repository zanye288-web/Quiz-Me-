import {
  ExamFormatId,
  QuestionType,
  DifficultyType,
  QuizResponse,
  PersonaType,
} from '../types/quiz';
import { apiFetch } from '../lib/apiClient';

export type WorldRegionSlot =
  | 'All Regions'
  | 'West & East Africa'
  | 'United Kingdom & Europe'
  | 'North & South America'
  | 'Asia & Oceania'
  | 'Global / International';

export interface ExamFormatSpec {
  id: ExamFormatId;
  shortName: string;
  fullName: string;
  badgeEmoji: string;
  countryFlag?: string;
  regionTag: string;
  countryName?: string;
  worldRegion?: WorldRegionSlot;
  governingBody?: string;
  aiPromptDirective?: string;
  description: string;
  paperStructure: string;
  gradingScaleLabel: string;
  defaultQuestionTypes: QuestionType[];
  defaultTimeMinutes: number;
  defaultPassingScore: number;
  allowHintsInExam: boolean;
  calculatorAllowed: boolean;
  aiBlueprintDirective: string;
  sampleTopics: string[];
  sampleSubjects?: string[];
}

export const EXAM_FORMAT_CATALOG: ExamFormatSpec[] = [
  {
    id: 'checkpoint',
    shortName: 'Checkpoint (Primary & Lower Sec)',
    fullName: 'Cambridge Primary (Stages 4–6) & Lower Secondary (Stages 7–9) Checkpoint',
    badgeEmoji: '🇬🇧',
    regionTag: 'Cambridge Primary (0096/0097/0058) & Lower Secondary (0862/0893/0861)',
    countryName: 'United Kingdom / International',
    worldRegion: 'Global / International',
    governingBody: 'Cambridge Assessment International Education (CAIE)',
    description:
      'Classified into Primary Checkpoint (Stages 4–6 · Ages 8–11 · 0096/0097/0058) and Lower Secondary Checkpoint (Stages 7–9 · Ages 11–14 · 0862/0893/0861) with written structured booklets and M1/A1 Mark Schemes up to 2026.',
    paperStructure: 'Paper 1 (Non-Calculator / Reading & Enquiry) + Paper 2 (Calculator / Applied Structured)',
    gradingScaleLabel: '0.0 – 6.0 Statement of Achievement Band Scale (50 Raw Marks)',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 15,
    defaultPassingScore: 70,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a Cambridge Primary (Stages 4-6) or Lower Secondary (Stages 7-9) Checkpoint written examination paper. Use official Cambridge command words ("State", "Describe", "Explain why", "Calculate", "Predict what happens when", "Tick (✓) one box"). Include structured multi-part reasoning, Thinking and Working Mathematically/Scientifically scenarios, and M1/A1/B1 mark-scheme explanations.',
    sampleTopics: [
      'Cambridge Lower Secondary Checkpoint (Stages 7–9): Math (0862), Science (0893) & English (0861)',
      'Cambridge Primary Checkpoint (Stages 4–6): Math (0096), Science (0097) & English (0058)',
      'Cambridge Checkpoint Scientific Enquiry: Variables, Fair Testing, Forces & Chemical Changes',
      'Cambridge Checkpoint Mathematics: Thinking & Working Mathematically, Algebra, Geometry & Fractions',
    ],
  },
  {
    id: 'waec',
    shortName: 'WAEC (WASSCE)',
    fullName: 'West African Senior School Certificate Examination (WAEC)',
    badgeEmoji: '🇳🇬',
    regionTag: 'West Africa (Nigeria, Ghana, Sierra Leone, Gambia, Liberia)',
    countryName: 'Nigeria & West Africa',
    worldRegion: 'West & East Africa',
    governingBody: 'West African Examinations Council (WAEC)',
    description:
      'Official WASSCE format combining Paper 1 (4-Option Objective A–D) and Paper 2 (Structured Theory & Essay) graded on the A1–F9 scale.',
    paperStructure: 'Paper 1 (Objective A–D) + Paper 2 (Theory / Structured Essay)',
    gradingScaleLabel: 'WAEC A1 – F9 Credit Scale',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 50,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an official WAEC (WASSCE) examination paper. Combine Paper 1 Objective Multiple-Choice questions (4 options A–D with plausible syllabus distractors) and Paper 2 Theory/Structured questions using WAEC command phrasing ("Define", "State two differences between...", "Calculate showing full working", "Explain the mechanism of..."). Align explanations with official WAEC Chief Examiner marking schemes.',
    sampleTopics: [
      'WAEC WASSCE Biology: Cell Division, Genetics, Ecology & Mammalian Anatomy',
      'WAEC WASSCE Mathematics: Logarithms, Quadratic Equations, Trigonometry & Probability',
      'WAEC WASSCE Chemistry: Periodic Table, Stoichiometry, Organic Chemistry & Electrolysis',
      'WAEC WASSCE Physics: Projectile Motion, Ohm’s Law, Waves & Atomic Physics',
    ],
  },
  {
    id: 'jamb',
    shortName: 'JAMB (UTME)',
    fullName: 'JAMB Unified Tertiary Matriculation Examination (CBT)',
    badgeEmoji: '⚡',
    regionTag: 'Nigeria (JAMB CBT)',
    countryName: 'Nigeria',
    worldRegion: 'West & East Africa',
    governingBody: 'Joint Admissions and Matriculation Board (JAMB)',
    description:
      'High-speed Computer-Based Test (CBT) with 100% 4-Option Objective MCQs, time-pressured analytical traps, and 400-point UTME aggregate scoring.',
    paperStructure: '100% CBT Objective 4-Option Multiple Choice (A–D)',
    gradingScaleLabel: '0 – 400 UTME Aggregate Score',
    defaultQuestionTypes: ['multiple_choice'],
    defaultTimeMinutes: 10,
    defaultPassingScore: 60,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a JAMB UTME Computer-Based Test (CBT). Every question MUST be a high-yield 4-option Multiple Choice question (Options A–D) designed for rapid analytical reasoning. Include classic JAMB syllabus traps, edge-case calculations, and Use-of-English / core subject precision.',
    sampleTopics: [
      'JAMB UTME Use of English: Lexis, Structure, Oral Forms & Comprehension',
      'JAMB UTME Physics & Mathematics High-Yield CBT Calculation Drill',
      'JAMB UTME Chemistry & Biology Rapid Objective Past-Question Synthesis',
    ],
  },
  {
    id: 'neco',
    shortName: 'NECO (SSCE)',
    fullName: 'National Examinations Council (NECO SSCE)',
    badgeEmoji: '🏛️',
    regionTag: 'Nigeria (NECO)',
    countryName: 'Nigeria',
    worldRegion: 'West & East Africa',
    governingBody: 'National Examinations Council (NECO)',
    description:
      'Senior Secondary Certificate Examination format combining Objective questions and Theory definitions aligned with the national curriculum.',
    paperStructure: 'Paper I (Objective) + Paper II (Essay & Theory)',
    gradingScaleLabel: 'NECO A1 – F9 Scale',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 50,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a NECO SSCE examination paper with syllabus-accurate Objective questions and structured Theory prompts requiring clear definitions, laws, and step-by-step derivations.',
    sampleTopics: [
      'NECO SSCE Government & Civic Education: Constitutional Development & Federalism',
      'NECO SSCE Agricultural Science & Biology Core Syllabus Review',
    ],
  },
  {
    id: 'nabteb',
    shortName: 'NABTEB (NBC/NTC)',
    fullName: 'National Business and Technical Examinations Board (NABTEB NBC / NTC)',
    badgeEmoji: '🛠️',
    regionTag: 'Nigeria (NABTEB Technical & Business)',
    countryName: 'Nigeria',
    worldRegion: 'West & East Africa',
    governingBody: 'National Business and Technical Examinations Board (NABTEB)',
    description:
      'National Business Certificate (NBC) and National Technical Certificate (NTC) examinations covering General Education, Engineering Trades, and Business Studies.',
    paperStructure: 'Paper I (Objective) + Paper II (Essay / Trade Theory & Practical)',
    gradingScaleLabel: 'NABTEB A1 – F9 Credit Scale',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 50,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an official NABTEB (NBC/NTC) examination paper combining General Education (Mathematics, Physics, Chemistry, English) and Technical/Business Trade Theory with M1/A1 marking schemes.',
    sampleTopics: [
      'NABTEB NBC/NTC General Mathematics, Physics & Technical Drawing',
      'NABTEB Office Practice, Financial Accounting & Electrical Installation Trade Theory',
    ],
  },
  {
    id: 'bece',
    shortName: 'BECE (JSS3 / JHS3)',
    fullName: 'Basic Education Certificate Examination (WAEC Ghana / NECO Nigeria BECE)',
    badgeEmoji: '📘',
    regionTag: 'West Africa (Nigeria & Ghana Junior Secondary BECE)',
    countryName: 'Nigeria & Ghana',
    worldRegion: 'West & East Africa',
    governingBody: 'WAEC (Ghana/Sierra Leone/Gambia) & NECO / State Ministries (Nigeria)',
    description:
      'Junior Secondary (JSS3 / JHS3) transition examination covering Mathematics, Integrated/Basic Science, English Studies, and Basic Technology.',
    paperStructure: 'Paper 1 (Objective Multiple Choice) + Paper 2 (Structured Theory & Essay)',
    gradingScaleLabel: 'BECE Distinction (A / Stanine 1) to Pass',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 15,
    defaultPassingScore: 55,
    allowHintsInExam: false,
    calculatorAllowed: false,
    aiBlueprintDirective:
      'Format strictly as a Basic Education Certificate Examination (BECE) paper for JSS3/JHS3 candidates with clear foundational objectives and structured theory questions.',
    sampleTopics: [
      'BECE Mathematics & Basic Science: Fractions, Simple Equations, Energy & Living Organisms',
      'BECE English Studies & Basic Technology: Comprehension, Grammar & Technical Drawing',
    ],
  },
  {
    id: 'nbais',
    shortName: 'NBAIS (SAISSCE)',
    fullName: 'National Board for Arabic and Islamic Studies (NBAIS SAISSCE)',
    badgeEmoji: '🕌',
    regionTag: 'Nigeria (NBAIS Senior Secondary)',
    countryName: 'Nigeria',
    worldRegion: 'West & East Africa',
    governingBody: 'National Board for Arabic and Islamic Studies (NBAIS)',
    description:
      'Senior Arabic and Islamic Secondary School Certificate Examination (SAISSCE) integrating conventional STEM/Humanities subjects with Arabic & Islamic Studies.',
    paperStructure: 'Paper 1 (Objective) + Paper 2 (Structured Essay & Textual Analysis)',
    gradingScaleLabel: 'NBAIS A1 – F9 Scale',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 50,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an official NBAIS SAISSCE examination paper with clear objective items and structured analytical theory questions.',
    sampleTopics: [
      'NBAIS SAISSCE Islamic Studies, Arabic Language, General Mathematics & Civic Education',
    ],
  },
  {
    id: 'igcse',
    shortName: 'IGCSE / O-Level',
    fullName: 'Cambridge IGCSE & GCE O-Level (Extended)',
    badgeEmoji: '🌍',
    regionTag: 'International GCSE (160+ Countries)',
    countryName: 'International / UK',
    worldRegion: 'Global / International',
    governingBody: 'Cambridge International Education (CIE) & Edexcel',
    description:
      'Extended tier Paper 2 (MCQ), Paper 4 (Structured Theory), and Paper 6 (Alternative to Practical) graded from A* to G (9–1).',
    paperStructure: 'Paper 2 (MCQ) + Paper 4 (Extended Theory) + Paper 6 (Practical)',
    gradingScaleLabel: 'IGCSE A* – G (Grade 9 – 1)',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a Cambridge IGCSE Extended examination (Paper 2 MCQ + Paper 4 Structured Theory + Paper 6 Experimental Design). Emphasize command words ("State", "Suggest", "Deduce", "Calculate") and mark-point bulleted explanations.',
    sampleTopics: [
      'Cambridge IGCSE Physics & Chemistry Extended Paper 2 & Paper 4 Mock',
      'Cambridge IGCSE Computer Science: Algorithms, Binary Logic & Systems',
    ],
  },
  {
    id: 'edexcel_igcse',
    shortName: 'Pearson Edexcel IGCSE / IAL',
    fullName: 'Pearson Edexcel International GCSE (9–1) & International AS/A-Level (IAL)',
    badgeEmoji: '🇬🇧',
    regionTag: 'UK & International (Pearson Edexcel 4MA1 / WMA11)',
    countryName: 'United Kingdom / International',
    worldRegion: 'Global / International',
    governingBody: 'Pearson Edexcel Qualifications',
    description:
      'Pearson Edexcel International GCSE (9–1) Paper 1H/2H and Modular International A-Level (IAL Pure Maths P1–P4, Physics, Chemistry, Biology).',
    paperStructure: 'Paper 1H & 2H (Calculator Allowed) / IAL Modular Units 1–6',
    gradingScaleLabel: 'Edexcel Grade 9 – 1 (IGCSE) / A* – E (IAL)',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a Pearson Edexcel International GCSE (4MA1 / 4PH1 / 4CH1) or International A-Level (WMA11 / WPH11) paper with M1/A1/B1 Edexcel mark scheme notes.',
    sampleTopics: [
      'Pearson Edexcel International GCSE Mathematics A (4MA1) Higher Paper 1H & 2H',
      'Pearson Edexcel IAL Pure Mathematics P1/P2 & Physics Unit 1',
    ],
  },
  {
    id: 'gcse_uk',
    shortName: 'UK GCSE (9–1)',
    fullName: 'United Kingdom GCSE (AQA / Edexcel / OCR Grade 9–1)',
    badgeEmoji: '🇬🇧',
    regionTag: 'United Kingdom (AQA, Edexcel, OCR)',
    countryName: 'United Kingdom',
    worldRegion: 'United Kingdom & Europe',
    governingBody: 'AQA, Pearson Edexcel & OCR Examination Boards',
    description:
      'Official UK GCSE Higher & Foundation Tier papers (Paper 1 Non-Calculator, Paper 2 & 3 Calculator) graded on the Ofqual 9–1 numerical scale.',
    paperStructure: 'Paper 1 + Paper 2 + Paper 3 (Higher & Foundation Tier)',
    gradingScaleLabel: 'UK Ofqual Grade 9 – 1 Scale',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an official UK GCSE (AQA / Pearson Edexcel / OCR) Higher Tier paper. Include structured multi-mark reasoning questions, 6-mark extended evaluation prompts, and clear M1/A1/B1 mark scheme breakdown.',
    sampleTopics: [
      'AQA / Edexcel GCSE Mathematics (8300 / 1MA1) Higher Paper 1 & 2',
      'AQA GCSE Combined Trilogy & Separate Sciences (Biology 8461, Chemistry 8462, Physics 8463)',
      'AQA GCSE English Literature & Language Paper 1 & 2',
    ],
  },
  {
    id: 'alevel_uk',
    shortName: 'GCE A-Level',
    fullName: 'Cambridge International & UK GCE AS & A-Level (9709 / 9702 / 9701)',
    badgeEmoji: '🎓',
    regionTag: 'UK & Commonwealth (CAIE, Edexcel, AQA)',
    countryName: 'United Kingdom & Commonwealth',
    worldRegion: 'United Kingdom & Europe',
    governingBody: 'CAIE, Pearson Edexcel & AQA A-Level Boards',
    description:
      'Advanced Level university-entry examinations covering Pure Mathematics, Mechanics, Statistics, and Advanced Sciences graded A*–E.',
    paperStructure: 'AS Level (Papers 1, 2, 3) + A2 Level (Papers 4 & 5)',
    gradingScaleLabel: 'GCE A-Level A* – E Scale',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 25,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a Cambridge International / UK GCE A-Level examination paper (e.g., 9709 Mathematics, 9702 Physics, 9701 Chemistry, 9700 Biology). Require rigorous mathematical proofs, multi-step calculus/mechanics derivations, and exact mark-scheme points.',
    sampleTopics: [
      'CAIE A-Level Pure Mathematics 1 & 3 (9709): Integration by Parts, Vectors & Differential Equations',
      'CAIE A-Level Physics (9702) & Chemistry (9701): Quantum Physics, Circular Motion & Organic Synthesis',
    ],
  },
  {
    id: 'sat',
    shortName: 'Digital SAT / ACT',
    fullName: 'US College Board Digital SAT & ACT Assessment',
    badgeEmoji: '🇺🇸',
    regionTag: 'United States & Global (College Board / ACT)',
    countryName: 'United States',
    worldRegion: 'North & South America',
    governingBody: 'College Board & ACT Inc.',
    description:
      'Passage-based analytical Reading & Writing and quantitative Math problem solving with Student-Produced Responses (400–1600 scale).',
    paperStructure: 'Module 1 (Foundational) + Module 2 (Adaptive Upper Tier)',
    gradingScaleLabel: '400 – 1600 Scaled Score (ACT 1–36)',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank'],
    defaultTimeMinutes: 15,
    defaultPassingScore: 70,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as the College Board Digital SAT. Include concise evidence-based reading/grammar vignettes and multi-step quantitative math problems (both 4-option MCQ and grid-in fill-in-the-blank).',
    sampleTopics: [
      'Digital SAT Math Module 2: Nonlinear Functions, Systems of Equations & Geometry',
      'Digital SAT Reading & Writing: Craft, Structure, Logical Transitions & Evidence',
    ],
  },
  {
    id: 'ap_ib',
    shortName: 'AP / IB Diploma',
    fullName: 'Advanced Placement (AP) & IB Diploma Higher/Standard Level',
    badgeEmoji: '🏆',
    regionTag: 'International Baccalaureate & US AP',
    countryName: 'USA / Switzerland (Global)',
    worldRegion: 'Global / International',
    governingBody: 'International Baccalaureate Organization (IBO) & College Board',
    description:
      'Stimulus-based Section I Multiple Choice and Section II Free-Response Questions (FRQ) scored on the 1–5 AP / 1–7 IB scale.',
    paperStructure: 'Paper 1 (Stimulus MCQ) + Paper 2 (Free-Response FRQ) + Paper 3 (Data)',
    gradingScaleLabel: 'AP 1–5 / IB 1–7 Scale',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'code_media_challenge'],
    defaultTimeMinutes: 25,
    defaultPassingScore: 70,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an AP / IB Higher Level exam with stimulus-based analytical MCQs and Free-Response Questions (FRQs) accompanied by explicit scoring rubrics.',
    sampleTopics: [
      'AP Computer Science & Calculus: Algorithmic Complexity & Derivative Applications',
      'IB Biology & Chemistry HL: Molecular Genetics & Chemical Kinetics',
    ],
  },
  {
    id: 'kcse_kenya',
    shortName: 'KCSE (Kenya)',
    fullName: 'Kenya Certificate of Secondary Education (KNEC KCSE)',
    badgeEmoji: '🇰🇪',
    regionTag: 'East Africa (Kenya KNEC)',
    countryName: 'Kenya & East Africa',
    worldRegion: 'West & East Africa',
    governingBody: 'Kenya National Examinations Council (KNEC)',
    description:
      'Official KNEC KCSE Paper 1, Paper 2, and Paper 3 examinations across Mathematics (121), English (101), Kiswahili, Biology (231), Physics (232), and Chemistry (233) graded on the A to E 12-point scale.',
    paperStructure: 'Paper 1 (Short Answer/Core) + Paper 2 (Extended/Structured) + Paper 3 (Practical)',
    gradingScaleLabel: 'KNEC Grade A – E (12-Point Scale)',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 60,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a Kenya National Examinations Council (KNEC) KCSE paper. Use official KNEC syllabus codes (121 Math, 231 Biology, 232 Physics, 233 Chemistry) and Section I (50 marks) + Section II (50 marks) structured breakdown.',
    sampleTopics: [
      'KCSE Mathematics (121/1 & 121/2): Matrices, Commercial Arithmetic, Vectors & Three-Dimensional Geometry',
      'KCSE Chemistry (233) & Biology (231): Mole Concept, Organic Chemistry & Genetics',
    ],
  },
  {
    id: 'uneb_uganda',
    shortName: 'UNEB (UCE & UACE)',
    fullName: 'Uganda National Examinations Board — UCE (O-Level) & UACE (A-Level)',
    badgeEmoji: '🇺🇬',
    regionTag: 'East Africa (Uganda UNEB UCE & UACE)',
    countryName: 'Uganda & East Africa',
    worldRegion: 'West & East Africa',
    governingBody: 'Uganda National Examinations Board (UNEB)',
    description:
      'Official Uganda Certificate of Education (UCE) and Uganda Advanced Certificate of Education (UACE Principal Passes A–E) across Mathematics, Sciences, and Humanities.',
    paperStructure: 'Paper 1 (Core / Pure) + Paper 2 (Applied / Structured) + Paper 3 (Practical)',
    gradingScaleLabel: 'UACE Principal A–E / UCE Competency Scale',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 60,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a Uganda National Examinations Board (UNEB) UCE or UACE Principal subject paper with structured derivations and UNEB examiner marking points.',
    sampleTopics: [
      'UNEB UACE Principal Mathematics (P425/1 & P425/2) & UCE Mathematics (456)',
      'UNEB UACE & UCE Biology (553 / P530), Physics (535) & Chemistry (545)',
    ],
  },
  {
    id: 'zimsec',
    shortName: 'ZIMSEC (O & A-Level)',
    fullName: 'Zimbabwe School Examinations Council (ZIMSEC O-Level & A-Level)',
    badgeEmoji: '🇿🇼',
    regionTag: 'Southern Africa (Zimbabwe ZIMSEC)',
    countryName: 'Zimbabwe',
    worldRegion: 'West & East Africa',
    governingBody: 'Zimbabwe School Examinations Council (ZIMSEC)',
    description:
      'Official ZIMSEC Ordinary Level (4004 Mathematics, Combined Science) and Advanced Level (6042 Pure Maths, Physics, Chemistry) June & November sessions.',
    paperStructure: 'Paper 1 (Non-Calculator / MCQ) + Paper 2 (Structured & Long Questions)',
    gradingScaleLabel: 'ZIMSEC Grade A – U Scale',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 60,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a Zimbabwe School Examinations Council (ZIMSEC) O-Level or A-Level paper with ZIMSEC syllabus codes (4004, 4003, 6042) and step-by-step marking schemes.',
    sampleTopics: [
      'ZIMSEC O-Level Mathematics (4004/1 & 4004/2) & Combined Science (4003)',
      'ZIMSEC A-Level Pure Mathematics (6042) & Chemistry',
    ],
  },
  {
    id: 'ged',
    shortName: 'GED (US Diploma)',
    fullName: 'General Educational Development (GED High School Equivalency Test)',
    badgeEmoji: '🎓',
    regionTag: 'United States & International (GED Testing Service)',
    countryName: 'United States',
    worldRegion: 'North & South America',
    governingBody: 'GED Testing Service (ACE / Pearson VUE)',
    description:
      'Official 4-subject US High School Equivalency credential covering Mathematical Reasoning, Reasoning Through Language Arts (RLA), Science, and Social Studies (100–200 scale).',
    paperStructure: 'Part 1 (No Calculator) + Part 2 (TI-30XS Calculator & Data Analysis)',
    gradingScaleLabel: '100 – 200 Scale (145 Pass · 165+ College Ready)',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 15,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an official GED Testing Service assessment across Mathematical Reasoning, Science data analysis, Social Studies primary sources, and Reasoning Through Language Arts.',
    sampleTopics: [
      'GED Mathematical Reasoning & Science: Algebraic Functions, Geometry & Experimental Data',
      'GED Reasoning Through Language Arts (RLA) & Social Studies Civics',
    ],
  },
  {
    id: 'nsc_matric_sa',
    shortName: 'NSC Matric (SA)',
    fullName: 'South Africa National Senior Certificate (DBE / IEB Matric)',
    badgeEmoji: '🇿🇦',
    regionTag: 'South Africa (DBE / IEB Matric)',
    countryName: 'South Africa',
    worldRegion: 'West & East Africa',
    governingBody: 'Department of Basic Education (DBE) & Umalusi / IEB',
    description:
      'Grade 12 NSC Matric Paper 1 & Paper 2 examinations for Mathematics, Physical Sciences, Life Sciences, and Accounting graded on Achievement Levels 1–7.',
    paperStructure: 'Paper 1 (Algebra/Calculus or Physics) + Paper 2 (Analytical Geometry/Trig or Chemistry)',
    gradingScaleLabel: 'NSC Level 7 (80%–100% Distinction) to Level 1',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 60,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a South African DBE / IEB Grade 12 National Senior Certificate (Matric) examination paper with CAPS-aligned formulas, Euclidean geometry riders, and Physical Sciences Paper 1/2 guidelines.',
    sampleTopics: [
      'NSC Matric Mathematics Paper 1 & 2: Cubic Functions, Financial Maths & Euclidean Circle Geometry',
      'NSC Matric Physical Sciences: Vertical Projectile Motion, Work-Energy Theorem & Chemical Equilibrium',
    ],
  },
  {
    id: 'jee_neet_india',
    shortName: 'JEE / NEET / CBSE',
    fullName: 'India JEE Main/Advanced, NEET-UG & CBSE Class 12 Board',
    badgeEmoji: '🇮🇳',
    regionTag: 'India (NTA JEE / NEET & CBSE)',
    countryName: 'India',
    worldRegion: 'Asia & Oceania',
    governingBody: 'National Testing Agency (NTA) & CBSE New Delhi',
    description:
      'High-rigor NTA JEE (Physics, Chemistry, Mathematics) and NEET-UG (Physics, Chemistry, Biology) +4/-1 entrance papers and CBSE Class 12 Board exams.',
    paperStructure: 'Section A (Single Correct MCQ +4/-1) + Section B (Numerical Value Questions)',
    gradingScaleLabel: 'NTA Percentile & AIR Rank / CBSE 100-Mark Scale',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: false,
    aiBlueprintDirective:
      'Format strictly as an NTA JEE Main/Advanced or NEET-UG / CBSE Class 12 examination paper. Include multi-concept analytical physics/chemistry/math problems and NCERT-aligned biological mechanisms.',
    sampleTopics: [
      'JEE Main & Advanced Physics & Calculus: Rotational Mechanics, Electrostatics & Definite Integrals',
      'NEET-UG & CBSE Class 12 Biology & Chemistry: Coordination Compounds, Electrochemistry & Human Physiology',
    ],
  },
  {
    id: 'gaokao_china',
    shortName: 'Gaokao (China)',
    fullName: 'China National College Entrance Examination (Gaokao 全国高考)',
    badgeEmoji: '🇨🇳',
    regionTag: 'China (National Unified Gaokao Paper I & II)',
    countryName: 'China',
    worldRegion: 'Asia & Oceania',
    governingBody: 'Ministry of Education of the People’s Republic of China (NEEA)',
    description:
      'National Unified Gaokao 750-point examination covering Chinese, Mathematics (Conic Sections, Derivatives, Sequences), English, and Comprehensive Sciences (L综: Physics, Chemistry, Biology).',
    paperStructure: 'Single/Multiple Choice + Fill-in-the-Blank + 5 Multi-Part Proof/Derivation Problems',
    gradingScaleLabel: '0 – 750 Gaokao Aggregate Scale (150 per Core Subject)',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 25,
    defaultPassingScore: 70,
    allowHintsInExam: false,
    calculatorAllowed: false,
    aiBlueprintDirective:
      'Format strictly as the Chinese National College Entrance Examination (Gaokao, translated into clear academic English). Emphasize high-rigor algebraic manipulation, conic section geometry, derivative inequalities, and electromagnetic motion.',
    sampleTopics: [
      'Gaokao Mathematics National Paper I: Conic Sections (Ellipses/Parabolas), Sequences & Derivative Proofs',
      'Gaokao Comprehensive Science (Physics & Chemistry): Charged Particles in Magnetic Fields & Redox Equilibrium',
    ],
  },
  {
    id: 'atar_australia',
    shortName: 'ATAR (HSC / VCE)',
    fullName: 'Australia ATAR Senior Secondary (NSW HSC & Victoria VCE)',
    badgeEmoji: '🇦🇺',
    regionTag: 'Australia (NSW NESA HSC / Victoria VCAA VCE)',
    countryName: 'Australia',
    worldRegion: 'Asia & Oceania',
    governingBody: 'NESA (NSW HSC) & VCAA (Victoria VCE)',
    description:
      'Australian Year 12 HSC and VCE external examinations across Mathematical Methods, Specialist Maths, Chemistry, Physics, and English towards the 99.95 ATAR rank.',
    paperStructure: 'Section I (Objective MCQ) + Section II (Extended Response & Technology-Active/Free)',
    gradingScaleLabel: 'Band 6 / Study Score 50 (ATAR 0.00 – 99.95)',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an Australian NSW HSC or Victoria VCE Year 12 examination paper. Include Band 6 extended mathematical modeling and scientific analysis prompts.',
    sampleTopics: [
      'NSW HSC & VCE Mathematical Methods / Extension 1: Calculus, Continuous Random Variables & Trigonometry',
      'HSC & VCE Chemistry & Physics: Equilibrium Constants, Spectroscopy & Electromagnetism',
    ],
  },
  {
    id: 'abitur_germany',
    shortName: 'Abitur (Germany)',
    fullName: 'German Abitur & European Baccalaureate (Mathematik, Physik & Chemie LK)',
    badgeEmoji: '🇩🇪',
    regionTag: 'Germany & DACH (Leistungskurs Abitur)',
    countryName: 'Germany & Austria/Switzerland',
    worldRegion: 'United Kingdom & Europe',
    governingBody: 'Kultusministerkonferenz (KMK) Germany',
    description:
      'German Gymnasium Leistungskurs (Advanced Course) Abitur examinations covering Analysis, Linear Algebra/Analytic Geometry, Stochastics, and Natural Sciences (0–15 Notenpunkte, Grade 1.0–4.0).',
    paperStructure: 'Teil A (Hilfsmittelfrei / No Calculator) + Teil B (CAS / Scientific Context)',
    gradingScaleLabel: '15 – 0 Notenpunkte (Abiturnote 1.0 – 4.0)',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 60,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a German Abitur Leistungskurs examination (in English with German technical terminology references where helpful). Cover Analysis (Kurvendiskussion), Analytic Geometry (Planes/Vectors in R³), and Stochastics.',
    sampleTopics: [
      'Abitur Mathematik Leistungskurs: Kurvendiskussion (e-Functions), 3D Vector Planes & Binomial Stochastics',
      'Abitur Physik & Chemie LK: Induction, Quantum Photoelectric Effect & Acid-Base Titration Curves',
    ],
  },
  {
    id: 'bac_france',
    shortName: 'Baccalauréat (FR)',
    fullName: 'French Baccalauréat Général (Spécialité Mathématiques & Physique-Chimie)',
    badgeEmoji: '🇫🇷',
    regionTag: 'France & Francophonie (Bac Général)',
    countryName: 'France',
    worldRegion: 'United Kingdom & Europe',
    governingBody: 'Ministère de l’Éducation Nationale (France)',
    description:
      'Official French Terminale Spécialité Mathématiques, Physique-Chimie, and SVT Baccalauréat papers graded on the 0–20 scale (Mention Très Bien ≥ 16/20).',
    paperStructure: '4 Compulsory Structured Exercises (Probabilités, Suites/Fonctions, Géométrie dans l’espace)',
    gradingScaleLabel: '0 – 20 Scale (Mention Très Bien ≥ 16/20)',
    defaultQuestionTypes: ['multiple_choice', 'open_explanation', 'fill_in_blank'],
    defaultTimeMinutes: 20,
    defaultPassingScore: 60,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as a French Baccalauréat Général Terminale Spécialité examination (presented in English). Emphasize recurrence sequences (raisonnement par récurrence), 3D orthogonal geometry, differential equations, and acid-base/mechanics synthesis.',
    sampleTopics: [
      'Baccalauréat Spécialité Mathématiques: Suites par Récurrence, Logarithme Népérien & Géométrie 3D',
      'Baccalauréat Physique-Chimie: Cinétique Chimique, Mouvement dans un Champ Uniforme & Ondes',
    ],
  },
  {
    id: 'enem_brazil',
    shortName: 'ENEM (Brazil)',
    fullName: 'Brazil Exame Nacional do Ensino Médio (ENEM & FUVEST)',
    badgeEmoji: '🇧🇷',
    regionTag: 'Brazil & Latin America (INEP ENEM)',
    countryName: 'Brazil',
    worldRegion: 'North & South America',
    governingBody: 'INEP — Ministério da Educação (MEC Brazil)',
    description:
      'Brazilian national university entrance examination testing contextualized problem-solving in Mathematics, Natural Sciences (Ciências da Natureza), and Humanities scored via Item Response Theory (TRI 0–1000).',
    paperStructure: 'Day 1 (Languages, Humanities & Essay) + Day 2 (45 Nature Sciences + 45 Mathematics)',
    gradingScaleLabel: 'TRI 0 – 1000 Scaled Score',
    defaultQuestionTypes: ['multiple_choice'],
    defaultTimeMinutes: 15,
    defaultPassingScore: 65,
    allowHintsInExam: false,
    calculatorAllowed: false,
    aiBlueprintDirective:
      'Format strictly as the Brazilian ENEM (Exame Nacional do Ensino Médio) in English. Each question must open with a real-world scientific, economic, or environmental context paragraph followed by a 5-option or 4-option analytical problem.',
    sampleTopics: [
      'ENEM Matemática e suas Tecnologias: Combinatorics, Spatial Geometry, Ratio/Scale & Statistics',
      'ENEM Ciências da Natureza: Ecology, Electrochemistry, Calorimetry & Electrical Power',
    ],
  },
  {
    id: 'ielts_toefl',
    shortName: 'IELTS / TOEFL / GRE',
    fullName: 'Global English Proficiency & Graduate Admissions (IELTS, TOEFL iBT & GRE)',
    badgeEmoji: '🌐',
    regionTag: 'Global University Admissions (British Council / ETS)',
    countryName: 'Global / International',
    worldRegion: 'Global / International',
    governingBody: 'British Council, IDP, Cambridge & ETS',
    description:
      'International academic English reading comprehension, lexical precision, academic writing cohesion, and GRE quantitative/verbal reasoning (IELTS Band 0–9 / TOEFL 0–120).',
    paperStructure: 'Academic Reading Passages + Lexical/Grammatical Precision + Quantitative Reasoning',
    gradingScaleLabel: 'IELTS Band 0.0 – 9.0 / TOEFL 0 – 120 / GRE 260 – 340',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 15,
    defaultPassingScore: 70,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format strictly as an Academic IELTS / TOEFL iBT / GRE Verbal & Quantitative assessment. Include True/False/Not Given analytical inference, academic vocabulary in context, and quantitative comparison questions.',
    sampleTopics: [
      'IELTS Academic Reading & Writing Task 2: Inference, Paraphrasing & Lexical Cohesion',
      'TOEFL iBT & GRE Verbal/Quantitative: Academic Passage Synthesis & Data Interpretation',
    ],
  },
  {
    id: 'standard_exam',
    shortName: 'Standard Exam',
    fullName: 'General Proctored Academic Exam',
    badgeEmoji: '📝',
    regionTag: 'Universal',
    countryName: 'Universal',
    worldRegion: 'Global / International',
    governingBody: 'Universal Academic Standards Board',
    description:
      'Balanced timed assessment across cognitive domains with percentage and letter grade reporting.',
    paperStructure: 'Mixed Objective & Short Response',
    gradingScaleLabel: 'A+ to F Letter Grade (0–100%)',
    defaultQuestionTypes: ['multiple_choice', 'fill_in_blank', 'open_explanation'],
    defaultTimeMinutes: 15,
    defaultPassingScore: 70,
    allowHintsInExam: false,
    calculatorAllowed: true,
    aiBlueprintDirective:
      'Format as a rigorous academic examination testing recall, application, and analytical reasoning.',
    sampleTopics: ['Comprehensive Multi-Topic Academic Benchmark Exam'],
  },
];

export function getExamFormatSpec(formatId?: ExamFormatId): ExamFormatSpec {
  const found =
    EXAM_FORMAT_CATALOG.find((f) => f.id === formatId) || EXAM_FORMAT_CATALOG[0];
  return {
    ...found,
    countryFlag: found.countryFlag || found.badgeEmoji,
    governingBody: found.governingBody || found.regionTag,
    aiPromptDirective: found.aiPromptDirective || found.aiBlueprintDirective,
    sampleSubjects: found.sampleSubjects || found.sampleTopics,
  };
}

export function getAllExamFormatSpecs(): ExamFormatSpec[] {
  return EXAM_FORMAT_CATALOG.map((found) => ({
    ...found,
    countryFlag: found.countryFlag || found.badgeEmoji,
    governingBody: found.governingBody || found.regionTag,
    aiPromptDirective: found.aiPromptDirective || found.aiBlueprintDirective,
    sampleSubjects: found.sampleSubjects || found.sampleTopics,
  }));
}

/**
 * Computes an authentic board-specific grade/score badge from a percentage (0-100).
 */
export function evaluateExamBoardGrade(
  formatId: ExamFormatId | undefined,
  accuracyPercent: number
): {
  boardName: string;
  gradeBadge: string;
  scaledScoreText: string;
  verdict: string;
} {
  const pct = Math.max(0, Math.min(100, Math.round(accuracyPercent)));
  const spec = getExamFormatSpec(formatId);

  if (formatId === 'waec' || formatId === 'neco' || formatId === 'nabteb' || formatId === 'nbais') {
    let grade = 'F9 (Fail)';
    let verdict = 'Needs Remediation — Below Credit Pass';
    if (pct >= 75) {
      grade = 'A1 (Excellent)';
      verdict = 'Distinction — Top Honours!';
    } else if (pct >= 70) {
      grade = 'B2 (Very Good)';
      verdict = 'Strong Distinction Standing!';
    } else if (pct >= 65) {
      grade = 'B3 (Good)';
      verdict = 'Upper Credit Standing!';
    } else if (pct >= 60) {
      grade = 'C4 (Credit)';
      verdict = 'Solid Credit Pass (University Entry Eligible)';
    } else if (pct >= 55) {
      grade = 'C5 (Credit)';
      verdict = 'Credit Pass (University Entry Eligible)';
    } else if (pct >= 50) {
      grade = 'C6 (Credit)';
      verdict = 'Minimum Credit Pass Achieved';
    } else if (pct >= 45) {
      grade = 'D7 (Pass)';
      verdict = 'Ordinary Pass — Aim for 50%+ for C6 Credit';
    } else if (pct >= 40) {
      grade = 'E8 (Pass)';
      verdict = 'Marginal Pass — Review Paper 1 & 2 Explanations';
    }
    return {
      boardName: spec.shortName,
      gradeBadge: grade,
      scaledScoreText: `${pct}% Raw Score`,
      verdict,
    };
  }

  if (formatId === 'jamb') {
    const utmeScore = Math.round((pct / 100) * 400);
    let verdict = 'Below Cut-Off — Keep Drilling CBT Speed & Accuracy';
    if (utmeScore >= 300) {
      verdict = 'First-Tier Competitive Merit Cut-Off (Medicine / Engineering / Law Tier)!';
    } else if (utmeScore >= 250) {
      verdict = 'Strong Federal University Merit Cut-Off Achieved!';
    } else if (utmeScore >= 200) {
      verdict = 'General University Admission Cut-Off Passed!';
    } else if (utmeScore >= 160) {
      verdict = 'Minimum Institutional Cut-Off Reached';
    }
    return {
      boardName: 'JAMB UTME CBT',
      gradeBadge: `${utmeScore} / 400`,
      scaledScoreText: `${utmeScore} UTME Aggregate (${pct}%)`,
      verdict,
    };
  }

  if (formatId === 'checkpoint') {
    const band = Math.min(6.0, Math.max(0.0, Number(((pct / 100) * 6.0).toFixed(1))));
    const raw50 = Math.round((pct / 100) * 50);
    let verdict = 'Developing — Review Core Enquiry Strands';
    if (band >= 5.0) {
      verdict = 'Outstanding Achievement (Band 5.0 – 6.0)!';
    } else if (band >= 4.0) {
      verdict = 'High Achievement (Band 4.0 – 4.9)!';
    } else if (band >= 3.0) {
      verdict = 'Solid Checkpoint Mastery (Band 3.0 – 3.9)';
    }
    return {
      boardName: 'Cambridge Checkpoint',
      gradeBadge: `Band ${band.toFixed(1)} / 6.0`,
      scaledScoreText: `${raw50} / 50 Marks (${pct}%)`,
      verdict,
    };
  }

  if (formatId === 'igcse') {
    let grade = 'U';
    if (pct >= 90) grade = 'A* (Grade 9)';
    else if (pct >= 80) grade = 'A (Grade 8/7)';
    else if (pct >= 70) grade = 'B (Grade 6)';
    else if (pct >= 60) grade = 'C (Grade 5/4)';
    else if (pct >= 50) grade = 'D (Grade 3)';
    else if (pct >= 40) grade = 'E (Grade 2)';
    else if (pct >= 30) grade = 'F/G (Grade 1)';
    return {
      boardName: 'Cambridge IGCSE',
      gradeBadge: grade,
      scaledScoreText: `${pct}% Extended Scale`,
      verdict: pct >= 60 ? 'IGCSE Credit / Distinction Achieved!' : 'Keep practicing Extended Paper 4 questions',
    };
  }

  if (formatId === 'sat') {
    const satScore = Math.round(400 + (pct / 100) * 1200);
    return {
      boardName: 'Digital SAT',
      gradeBadge: `${satScore} / 1600`,
      scaledScoreText: `${satScore} Scaled (${pct}%)`,
      verdict: satScore >= 1350 ? 'Top Percentile College Readiness!' : 'Solid Modular Progress',
    };
  }

  if (formatId === 'ap_ib') {
    const apScore = pct >= 85 ? 5 : pct >= 72 ? 4 : pct >= 58 ? 3 : pct >= 45 ? 2 : 1;
    const ibScore = Math.max(1, Math.min(7, Math.round((pct / 100) * 7)));
    return {
      boardName: 'AP / IB Exam',
      gradeBadge: `AP ${apScore}/5 • IB ${ibScore}/7`,
      scaledScoreText: `${pct}% Composite`,
      verdict: apScore >= 3 ? 'Qualified for College Credit!' : 'Review Free-Response Rubrics',
    };
  }

  if (formatId === 'bece') {
    let grade = 'Grade 9 (Lowest)';
    let verdict = 'Review Core JSS3 / BECE Fundamentals';
    if (pct >= 80) { grade = 'Stanine 1 (Highest Distinction)'; verdict = 'Outstanding Senior High Placement Merit!'; }
    else if (pct >= 70) { grade = 'Stanine 2 (Higher)'; verdict = 'Strong Distinction Standing!'; }
    else if (pct >= 60) { grade = 'Stanine 3 (High)'; verdict = 'Upper Credit Standing!'; }
    else if (pct >= 55) { grade = 'Stanine 4 (High Average)'; verdict = 'Solid Credit Pass Achieved'; }
    else if (pct >= 50) { grade = 'Stanine 5 (Average)'; verdict = 'Qualifying BECE Pass Achieved'; }
    else if (pct >= 40) { grade = 'Stanine 6–7 (Low Average)'; verdict = 'Borderline Pass — Aim for 55%+'; }
    else if (pct >= 30) { grade = 'Stanine 8 (Lower)'; verdict = 'Below Target Credit'; }
    return {
      boardName: 'BECE (WAEC / NECO)',
      gradeBadge: grade,
      scaledScoreText: `${pct}% BECE Score`,
      verdict,
    };
  }

  if (formatId === 'edexcel_igcse' || formatId === 'gcse_uk') {
    const label = formatId === 'edexcel_igcse' ? 'Pearson Edexcel 9–1' : 'UK GCSE 9–1';
    let numGrade = 'U';
    if (pct >= 90) numGrade = 'Grade 9 (Exceptional)';
    else if (pct >= 82) numGrade = 'Grade 8 (A* Equiv)';
    else if (pct >= 74) numGrade = 'Grade 7 (A Equiv)';
    else if (pct >= 65) numGrade = 'Grade 6 (High B Equiv)';
    else if (pct >= 55) numGrade = 'Grade 5 (Strong Pass)';
    else if (pct >= 45) numGrade = 'Grade 4 (Standard Pass)';
    else if (pct >= 35) numGrade = 'Grade 3';
    else if (pct >= 25) numGrade = 'Grade 2';
    else if (pct >= 15) numGrade = 'Grade 1';
    return {
      boardName: label,
      gradeBadge: numGrade,
      scaledScoreText: `${pct}% (${formatId === 'edexcel_igcse' ? 'Edexcel' : 'Ofqual'} 9–1 Scale)`,
      verdict: pct >= 55 ? 'Strong Pass (Grade 5+) Achieved!' : pct >= 45 ? 'Standard Pass (Grade 4) Achieved' : 'Practice Higher-Tier Extended Responses',
    };
  }

  if (formatId === 'alevel_uk') {
    let grade = 'U';
    if (pct >= 90) grade = 'A* (A-Level Distinction)';
    else if (pct >= 80) grade = 'A';
    else if (pct >= 70) grade = 'B';
    else if (pct >= 60) grade = 'C';
    else if (pct >= 50) grade = 'D';
    else if (pct >= 40) grade = 'E (Pass)';
    return {
      boardName: 'GCE A-Level (UK)',
      gradeBadge: `Grade ${grade}`,
      scaledScoreText: `${pct}% UMS Equivalent`,
      verdict: pct >= 80 ? 'Russell Group / Oxbridge Competitive Tier!' : pct >= 60 ? 'Solid A-Level University Entry Grade' : 'Review A2 Synoptic Derivations',
    };
  }

  if (formatId === 'kcse_kenya') {
    let grade = 'E (1 pt)';
    if (pct >= 80) grade = 'A (12 pts)';
    else if (pct >= 75) grade = 'A- (11 pts)';
    else if (pct >= 70) grade = 'B+ (10 pts)';
    else if (pct >= 65) grade = 'B (9 pts)';
    else if (pct >= 60) grade = 'B- (8 pts)';
    else if (pct >= 55) grade = 'C+ (7 pts)';
    else if (pct >= 50) grade = 'C (6 pts)';
    else if (pct >= 45) grade = 'C- (5 pts)';
    else if (pct >= 40) grade = 'D+ (4 pts)';
    else if (pct >= 35) grade = 'D (3 pts)';
    else if (pct >= 30) grade = 'D- (2 pts)';
    return {
      boardName: 'KNEC KCSE',
      gradeBadge: grade,
      scaledScoreText: `${pct}% KCSE Cluster Score`,
      verdict: pct >= 55 ? 'KUCCPS Degree Entry Eligible (C+ or Above)!' : 'Keep drilling KCSE Paper 1 & 2 Past Schemes',
    };
  }

  if (formatId === 'uneb_uganda') {
    let grade = 'F9 (Fail)';
    if (pct >= 80) grade = 'D1 (Distinction)';
    else if (pct >= 70) grade = 'D2 (Distinction)';
    else if (pct >= 65) grade = 'C3 (Credit)';
    else if (pct >= 60) grade = 'C4 (Credit)';
    else if (pct >= 55) grade = 'C5 (Credit)';
    else if (pct >= 50) grade = 'C6 (Credit)';
    else if (pct >= 45) grade = 'P7 (Pass)';
    else if (pct >= 40) grade = 'P8 (Pass)';
    return {
      boardName: 'UNEB Uganda (UCE/UACE)',
      gradeBadge: grade,
      scaledScoreText: `${pct}% UNEB Aggregate`,
      verdict: pct >= 70 ? 'Division 1 Distinction Standard!' : pct >= 50 ? 'Credit Standing Achieved' : 'Practice UNEB Structured Explanations',
    };
  }

  if (formatId === 'zimsec') {
    let grade = 'U (Ungraded)';
    if (pct >= 75) grade = 'Grade A (Distinction)';
    else if (pct >= 65) grade = 'Grade B (Very Good)';
    else if (pct >= 50) grade = 'Grade C (Credit Pass)';
    else if (pct >= 40) grade = 'Grade D';
    else if (pct >= 30) grade = 'Grade E';
    return {
      boardName: 'ZIMSEC',
      gradeBadge: grade,
      scaledScoreText: `${pct}% ZIMSEC Score`,
      verdict: pct >= 50 ? 'ZIMSEC O/A-Level Credit Pass (C or Better)!' : 'Review ZIMSEC Structured Paper Questions',
    };
  }

  if (formatId === 'nsc_matric_sa') {
    let level = 'Level 1 (Not Achieved)';
    if (pct >= 80) level = 'Level 7 (80–100% Outstanding)';
    else if (pct >= 70) level = 'Level 6 (70–79% Meritorious)';
    else if (pct >= 60) level = 'Level 5 (60–69% Substantial)';
    else if (pct >= 50) level = 'Level 4 (50–59% Adequate)';
    else if (pct >= 40) level = 'Level 3 (40–49% Moderate)';
    else if (pct >= 30) level = 'Level 2 (30–39% Elementary)';
    return {
      boardName: 'South Africa NSC Matric',
      gradeBadge: level,
      scaledScoreText: `${pct}% NSC Attainment`,
      verdict: pct >= 50 ? 'Bachelor Pass Exemption Threshold Met!' : 'Target 50%+ (Level 4) for University Exemption',
    };
  }

  if (formatId === 'ged') {
    const gedScore = Math.round(100 + pct);
    let verdict = 'Below Passing (Target 145+)';
    if (gedScore >= 175) verdict = 'GED College Ready + College Credit!';
    else if (gedScore >= 165) verdict = 'GED College Ready Standard!';
    else if (gedScore >= 145) verdict = 'GED High School Equivalency Passed!';
    return {
      boardName: 'US GED Assessment',
      gradeBadge: `${gedScore} / 200`,
      scaledScoreText: `${gedScore} Scaled (${pct}%)`,
      verdict,
    };
  }

  if (formatId === 'jee_neet_india') {
    const neetScore = Math.round((pct / 100) * 720);
    const jeeScore = Math.round((pct / 100) * 300);
    return {
      boardName: 'CBSE / JEE / NEET',
      gradeBadge: `NEET ${neetScore}/720 • JEE ${jeeScore}/300`,
      scaledScoreText: `${pct}% NTA Accuracy`,
      verdict: pct >= 85 ? 'Top Percentile IIT / AIIMS Merit Band!' : pct >= 60 ? 'Competitive Qualifying Cutoff' : 'Review NCERT Derivations & Negative-Marking Traps',
    };
  }

  if (formatId === 'gaokao_china') {
    const gaokao = Math.round((pct / 100) * 750);
    return {
      boardName: 'China Gaokao',
      gradeBadge: `${gaokao} / 750`,
      scaledScoreText: `${gaokao} Gaokao Composite (${pct}%)`,
      verdict: gaokao >= 600 ? 'Double First-Class / C9 University Tier!' : gaokao >= 500 ? 'Tier-1 Undergraduate Admissions Track' : 'Strengthen Multi-Step Synthesis',
    };
  }

  if (formatId === 'atar_australia') {
    const atar = Math.min(99.95, Math.max(30.0, Number((30 + (pct / 100) * 69.95).toFixed(2))));
    return {
      boardName: 'Australia ATAR (HSC/VCE)',
      gradeBadge: `ATAR ${atar.toFixed(2)}`,
      scaledScoreText: `${pct}% Raw Scaled to ATAR`,
      verdict: atar >= 90 ? 'Go8 University Honours Cutoff Met!' : atar >= 70 ? 'Solid Tertiary Entrance Rank' : 'Practice Extended Band 6 Responses',
    };
  }

  if (formatId === 'abitur_germany') {
    const punkte = Math.round((pct / 100) * 15);
    const germanGpa = Math.max(1.0, Math.min(5.0, Number((5.7 - (punkte / 15) * 4.7).toFixed(1))));
    return {
      boardName: 'Germany Abitur',
      gradeBadge: `${punkte} / 15 Notenpunkte (${germanGpa.toFixed(1)})`,
      scaledScoreText: `${pct}% • Abiturnote ~${germanGpa.toFixed(1)}`,
      verdict: punkte >= 11 ? 'Sehr Gut / Gut Abitur Standing!' : punkte >= 5 ? 'Bestanden (Abitur Pass)' : 'Unterkurs (<5 pts) — Review Core Material',
    };
  }

  if (formatId === 'bac_france') {
    const note20 = Number(((pct / 100) * 20).toFixed(1));
    let mention = 'Ajourné';
    if (note20 >= 16) mention = 'Mention Très Bien';
    else if (note20 >= 14) mention = 'Mention Bien';
    else if (note20 >= 12) mention = 'Mention Assez Bien';
    else if (note20 >= 10) mention = 'Admis (Pass)';
    else if (note20 >= 8) mention = 'Second Groupe (Rattrapage)';
    return {
      boardName: 'Baccalauréat (France)',
      gradeBadge: `${note20}/20 • ${mention}`,
      scaledScoreText: `${pct}% Coefficient Score`,
      verdict: note20 >= 14 ? 'Grande École / Honours Merit Standing!' : note20 >= 10 ? 'Baccalauréat Admitted!' : 'Target 10/20 Minimum Admission Threshold',
    };
  }

  if (formatId === 'enem_brazil') {
    const enem = Math.round(300 + (pct / 100) * 700);
    return {
      boardName: 'Brazil ENEM (TRI)',
      gradeBadge: `${enem} / 1000`,
      scaledScoreText: `${enem} TRI Score (${pct}%)`,
      verdict: enem >= 750 ? 'SISU Top Federal University Merit Cutoff!' : enem >= 600 ? 'ProUni / Public Admissions Competitive' : 'Build Cross-Disciplinary Contextual Reasoning',
    };
  }

  if (formatId === 'ielts_toefl') {
    const band = Math.round(((pct / 100) * 9) * 2) / 2;
    const toefl = Math.round((pct / 100) * 120);
    return {
      boardName: 'IELTS / TOEFL iBT',
      gradeBadge: `IELTS ${band.toFixed(1)} • TOEFL ${toefl}/120`,
      scaledScoreText: `${pct}% Academic Proficiency`,
      verdict: band >= 7.0 ? 'C1/C2 Global University Language Readiness!' : band >= 6.0 ? 'B2 Standard Entry Met' : 'Drill Academic Register & Inference',
    };
  }

  const letter =
    pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 50 ? 'D' : 'F';
  return {
    boardName: spec.shortName || 'Standard Exam',
    gradeBadge: `Grade ${letter} (${pct}%)`,
    scaledScoreText: `${pct}% Score`,
    verdict: pct >= 70 ? 'Exam Passed!' : 'Keep Practicing Weak Topics',
  };
}

/**
 * Generates a live, syllabus-aligned mock exam for the chosen Exam Format
 * via /api/generate-quiz (no hardcoded static question banks).
 */
export async function generateLiveExamByFormat(
  formatId: ExamFormatId,
  persona: PersonaType = 'Student',
  options?: {
    subjectTopic?: string;
    questionCount?: number;
    difficulty?: 'Beginner' | 'Intermediate' | 'Master';
    customInstructions?: string;
  }
): Promise<QuizResponse> {
  const spec = getExamFormatSpec(formatId);
  const topic =
    options?.subjectTopic?.trim() ||
    spec.sampleTopics[0] ||
    `${spec.fullName} Comprehensive Assessment`;
  const questionCount = options?.questionCount || 8;
  const difficulty = options?.difficulty || 'Intermediate';

  const directives = [
    `[OFFICIAL EXAMINATION BOARD BLUEPRINT — ${spec.fullName.toUpperCase()}]`,
    spec.aiBlueprintDirective,
    `Paper Structure: ${spec.paperStructure}.`,
    `Official Grading Scale: ${spec.gradingScaleLabel}.`,
    options?.customInstructions?.trim() || '',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await apiFetch('/api/generate-quiz', {
    method: 'POST',
    body: JSON.stringify({
      inputText: `${spec.fullName} — ${topic}`,
      persona,
      questionTypes: spec.defaultQuestionTypes,
      difficulty,
      questionCount,
      customInstructions: directives,
      promptStyle: 'Exam Cram & High-Yield',
      intelligenceScope: 'exam_olympiad_rigor',
      enableQualityAssurance: true,
    }),
  });

  const data = await response.json();
  if (!response.ok || !data.success || !data.quiz || !Array.isArray(data.quiz.questions) || data.quiz.questions.length === 0) {
    throw new Error(data.error || `Could not generate live ${spec.shortName} mock paper.`);
  }

  return {
    ...data.quiz,
    persona,
    examFormat: formatId,
    calculatorEnabled: spec.calculatorAllowed,
    quiz_title: `${spec.badgeEmoji} ${spec.shortName}: ${topic}`,
    tags: data.quiz.tags || ['#ExamMode', `#Format_${formatId}`],
  };
}
