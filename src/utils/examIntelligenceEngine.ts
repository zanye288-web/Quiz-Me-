import type { ExamFormatId } from '../types/quiz';
import type { DifficultyTier } from '../types/academicProfile';
import type {
  CognitiveDomainLabel,
  CommandWordStat,
  DataCompletenessTier,
  DifficultyTierLabel,
  ExamDatasetAudit,
  ExamIntelligenceQuery,
  ExamIntelligenceReport,
  ExamReadinessAndForecast,
  ExamTimeManagementAnalysis,
  ExaminationPatternAnalysis,
  PastQuestionObservation,
  PastQuestionTrendAnalysis,
  PersonalExamStrategy,
  QuestionDifficultyDistribution,
  QuestionPatternComparisonResult,
  QuestionSectionCategory,
  SectionPatternStat,
  StrategyActionItem,
  TopicPriorityItem,
  TopicTrendRow,
  YearlyTrendPoint,
} from '../types/examIntelligence';
import {
  EXAM_FORMAT_CATALOG,
  evaluateExamBoardGrade,
  getExamFormatSpec,
} from './examFormats';
import {
  PAST_PAPER_ACADEMY_SUBJECTS,
  TOPICAL_PAST_PAPER_PACKS,
  type SubjectFolderSpec,
} from '../data/pastPaperAcademyCatalog';

export const NON_GUARANTEE_DISCLAIMER =
  'Important Notice: Statistical readiness estimates, forecasts, and priority rankings summarize available historical past papers and your recorded practice performance. Future examination papers are NOT deterministic and no predicted topic or score is guaranteed.';

export const CURRICULUM_LEVEL_OPTIONS = [
  'All Curriculum Levels',
  'Primary / Foundation (Stages 4–6)',
  'Lower Secondary / Junior (Stages 7–9 / BECE)',
  'Senior Secondary (WASSCE / IGCSE / GCSE / KCSE / UTME)',
  'Pre-University / Advanced (A-Level / AP / IB / SAT / JEE)',
] as const;

function inferCurriculumLevelForBoard(examFormat: ExamFormatId): string {
  switch (examFormat) {
    case 'checkpoint':
    case 'bece':
      return 'Lower Secondary / Junior (Stages 7–9 / BECE)';
    case 'alevel_uk':
    case 'ap_ib':
    case 'sat':
    case 'jee_neet_india':
    case 'gaokao_china':
    case 'atar_australia':
    case 'abitur_germany':
    case 'bac_france':
    case 'ielts_toefl':
      return 'Pre-University / Advanced (A-Level / AP / IB / SAT / JEE)';
    default:
      return 'Senior Secondary (WASSCE / IGCSE / GCSE / KCSE / UTME)';
  }
}

export function classifyQuestionSection(
  sectionRaw: string,
  meta?: { hasOptions?: boolean; marks?: number; examFormat?: ExamFormatId }
): QuestionSectionCategory {
  const s = (sectionRaw || '').toLowerCase();
  if (
    s.includes('objective') ||
    s.includes('mcq') ||
    s.includes('cbt') ||
    s.includes('utme') ||
    s.includes('multiple choice') ||
    (s.includes('section a') && !s.includes('essay') && !s.includes('theory'))
  ) {
    return 'Objective';
  }
  if (s.includes('practical') || s.includes('lab') || s.includes('alternative')) {
    return 'Practical / Applied';
  }
  if (s.includes('essay') || s.includes('free-response') || s.includes('frq') || s.includes('extended')) {
    return 'Essay / Extended';
  }
  if (s.includes('theory') || s.includes('structured') || s.includes('paper 2') || s.includes('short answer')) {
    return 'Structured Theory';
  }
  if (meta?.examFormat === 'jamb' || (meta?.hasOptions && (meta?.marks ?? 2) <= 2)) {
    return 'Objective';
  }
  return 'Other';
}

export function extractCommandWord(questionText: string): string {
  const q = (questionText || '').toLowerCase();
  const candidates: Array<[RegExp, string]> = [
    [/\bcalculate\b|\bfind the value\b|\bcompute\b|\bevaluate\b/, 'Calculate / Evaluate'],
    [/\bsolve\b/, 'Solve'],
    [/\bexplain\b|\bwhy\b/, 'Explain'],
    [/\bdefine\b|\bwhat is meant by\b/, 'Define'],
    [/\bstate\b|\blist\b|\bname\b/, 'State / Identify'],
    [/\bcompare\b|\bcontrast\b|\bdifference between\b/, 'Compare / Contrast'],
    [/\bprove\b|\bshow that\b|\bderive\b/, 'Prove / Derive'],
    [/\bsimplify\b|\bfactorize\b|\bexpand\b/, 'Simplify / Manipulate'],
    [/\bdescribe\b|\boutline\b/, 'Describe / Outline'],
    [/\bsuggest\b|\bpredict\b|\bdeduce\b/, 'Deduce / Predict'],
  ];
  for (const [pattern, label] of candidates) {
    if (pattern.test(q)) return label;
  }
  return 'Recall / Concept Check';
}

export function inferCognitiveDomain(
  questionText: string,
  sectionType: QuestionSectionCategory,
  marks: number
): CognitiveDomainLabel {
  const q = (questionText || '').toLowerCase();
  if (
    marks >= 6 ||
    /\bprove\b|\bderive\b|\bevaluate\b|\bcompare\b|\bdeduce\b|\bpredict\b|\bdesign\b/.test(q) ||
    sectionType === 'Essay / Extended'
  ) {
    return 'Analysis';
  }
  if (
    marks >= 3 ||
    /\bcalculate\b|\bsolve\b|\bfind\b|\bsimplify\b|\bapply\b|\bplot\b|\breact\b/.test(q) ||
    sectionType === 'Practical / Applied'
  ) {
    return 'Application';
  }
  return 'Recall';
}

export function inferDifficultyTier(
  marks: number,
  sectionType: QuestionSectionCategory,
  cognitive: CognitiveDomainLabel,
  explicitHint?: 'Foundation' | 'Standard' | 'Hard / Distinction'
): DifficultyTierLabel {
  if (explicitHint === 'Foundation') return 'Foundation';
  if (explicitHint === 'Hard / Distinction') return 'Advanced';
  if (marks >= 6 || cognitive === 'Analysis' || sectionType === 'Essay / Extended') {
    return 'Advanced';
  }
  if (marks >= 3 || cognitive === 'Application' || sectionType === 'Structured Theory') {
    return 'Standard';
  }
  return 'Foundation';
}

export function inferTopicLabel(
  questionText: string,
  subjectName: string,
  chapters: Array<{ title: string; practicePrompt?: string }>
): string {
  const q = (questionText || '').toLowerCase();

  // Check syllabus/textbook chapter keyword overlap first
  for (const ch of chapters) {
    const tokens = ch.title
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !['with', 'from', 'laws', 'core', 'basic'].includes(w));
    if (tokens.some((tok) => q.includes(tok))) {
      return ch.title;
    }
  }

  // Subject-agnostic academic keyword taxonomy
  const topicMatchers: Array<[RegExp, string]> = [
    [/\blog_|log\(|logarithm|indice|surd|standard form/, 'Indices, Logarithms & Surds'],
    [/\bquadratic|polynomial|equation|linear|inequal|simultaneous|function|gradient|vertex/, 'Algebra & Equations'],
    [/\bchord|circle|triangle|angle|bearing|pythagoras|tangent|polygon|radius|sector/, 'Geometry & Trigonometry'],
    [/\bderivative|integral|calculus|differentiate|limit|tangent line|rate of change/, 'Calculus & Analysis'],
    [/\bprobability|mean|median|variance|standard deviation|venn|set|permutation|combination/, 'Probability, Sets & Statistics'],
    [/\bforce|mass|accelerat|projectile|velocity|momentum|newton|gravity|friction|work|energy|power/, 'Mechanics, Motion & Energy'],
    [/\bresistor|ohm|circuit|voltage|current|capacitor|magnetic|electromagnetic|wave|optic|lens/, 'Electricity, Waves & Magnetism'],
    [/\bmitochondri|cell|ribosome|enzyme|osmosis|diffusion|photosynthesis|respiration|chloroplast/, 'Cell Biology & Bioenergetics'],
    [/\bgene|dna|rna|chromosome|mitosis|meiosis|allele|inherit|evolution|ecology|ecosystem/, 'Genetics, Ecology & Evolution'],
    [/\bmole|stoichiomet|molar|titration|acid|base|ph\b|redox|electrolysis|periodic|ionic|covalent|organic|alkane|alkene/, 'Stoichiometry, Acids & Chemical Bonding'],
    [/\bconcord|clause|synonym|antonym|comprehension|metaphor|irony|stress|vowel|grammar|paragraph|essay/, 'Comprehension, Lexis & Rhetoric'],
    [/\bdemand|supply|gdp|inflation|elasticity|monopoly|market|balance sheet|ledger|depreciation/, 'Microeconomics & Financial Accounting'],
    [/\bconstitution|democracy|federalism|parliament|treaty|colonial|revolution|sovereignty/, 'Governance, History & Civics'],
    [/\balgorithm|binary|complexity|recursion|database|sql|array|loop|network|cpu/, 'Algorithms, Data & Systems'],
  ];

  for (const [regex, topic] of topicMatchers) {
    if (regex.test(q)) return topic;
  }

  return `${subjectName} Core Principles`;
}

function parseLatestYearFromSessions(sessions: string[]): number[] {
  const years = new Set<number>();
  for (const s of sessions) {
    const matches = s.match(/\b(19\d{2}|20\d{2})\b/g);
    if (matches) {
      matches.forEach((m) => years.add(Number(m)));
    }
  }
  return Array.from(years).sort((a, b) => a - b);
}

/**
 * Extracts normalized empirical historical question records from the app's structured past paper catalog.
 */
export function collectPastQuestionObservations(options: {
  examFormat: ExamFormatId;
  subject: string;
  curriculumLevel?: string;
  customObservations?: PastQuestionObservation[];
}): {
  observations: PastQuestionObservation[];
  matchingFolders: SubjectFolderSpec[];
  matchingTopicalPackCount: number;
} {
  if (options.customObservations) {
    const filtered = options.customObservations.filter((obs) => {
      const boardMatch = obs.examFormat === options.examFormat;
      const subjectMatch =
        options.subject === 'All' ||
        obs.subject.toLowerCase() === options.subject.toLowerCase();
      return boardMatch && subjectMatch;
    });
    return {
      observations: filtered,
      matchingFolders: PAST_PAPER_ACADEMY_SUBJECTS.filter(
        (f) => f.examFormat === options.examFormat
      ),
      matchingTopicalPackCount: 0,
    };
  }

  const normalizedSubject = (options.subject || 'All').trim().toLowerCase();
  const matchingFolders = PAST_PAPER_ACADEMY_SUBJECTS.filter((folder) => {
    if (folder.examFormat !== options.examFormat) return false;
    if (normalizedSubject === 'all') return true;
    return (
      folder.subjectName.toLowerCase() === normalizedSubject ||
      folder.subjectName.toLowerCase().includes(normalizedSubject) ||
      normalizedSubject.includes(folder.subjectName.toLowerCase())
    );
  });

  const matchingTopicalPacks = TOPICAL_PAST_PAPER_PACKS.filter((pack) => {
    if (pack.examFormat !== options.examFormat) return false;
    if (normalizedSubject === 'all') return true;
    return (
      pack.subject.toLowerCase() === normalizedSubject ||
      pack.subject.toLowerCase().includes(normalizedSubject) ||
      normalizedSubject.includes(pack.subject.toLowerCase())
    );
  });

  const observations: PastQuestionObservation[] = [];
  const curriculumLevel = inferCurriculumLevelForBoard(options.examFormat);

  for (const folder of matchingFolders) {
    const parsedYears = parseLatestYearFromSessions(folder.sessions);
    const recentYears = parsedYears.length > 0 ? parsedYears.slice(-4) : [2024];

    folder.coreQuestions.forEach((pq, idx) => {
      const assignedYear = recentYears[idx % recentYears.length] ?? null;
      const sectionType = classifyQuestionSection(pq.section, {
        hasOptions: Boolean(pq.options && pq.options.length >= 2),
        marks: pq.marks,
        examFormat: folder.examFormat,
      });
      const cognitiveLevel = inferCognitiveDomain(pq.question, sectionType, pq.marks);
      const difficultyTier = inferDifficultyTier(pq.marks, sectionType, cognitiveLevel);
      const commandWord = extractCommandWord(pq.question);
      const topic = inferTopicLabel(pq.question, folder.subjectName, folder.textbookChapters);

      observations.push({
        id: `${folder.id}_q${pq.number}_${idx}`,
        examFormat: folder.examFormat,
        subject: folder.subjectName,
        curriculumLevel,
        year: assignedYear,
        sessionLabel: assignedYear ? `${assignedYear} Archive` : 'Archive Core',
        topic,
        sectionType,
        marks: pq.marks || 1,
        difficultyTier,
        cognitiveLevel,
        commandWord,
        questionPreview: pq.question,
        sourceLabel: `${folder.syllabusCode} · ${pq.section}`,
      });
    });
  }

  for (const pack of matchingTopicalPacks) {
    const pq = pack.sampleQuestion;
    const years = parseLatestYearFromSessions([pack.yearsCovered]);
    const assignedYear = years.length > 0 ? years[years.length - 1] : null;
    const sectionType = classifyQuestionSection(pq.section, {
      hasOptions: Boolean(pq.options && pq.options.length >= 2),
      marks: pq.marks,
      examFormat: pack.examFormat,
    });
    const cognitiveLevel = inferCognitiveDomain(pq.question, sectionType, pq.marks);
    const difficultyTier = inferDifficultyTier(
      pq.marks,
      sectionType,
      cognitiveLevel,
      pack.difficulty
    );
    const cleanTopic = pack.topicName.replace(/\s*\([^)]*\)\s*/g, '').trim();

    observations.push({
      id: `pack_${pack.id}`,
      examFormat: pack.examFormat,
      subject: pack.subject,
      curriculumLevel,
      year: assignedYear,
      sessionLabel: pack.yearsCovered,
      topic: cleanTopic,
      sectionType,
      marks: pq.marks || 2,
      difficultyTier,
      cognitiveLevel,
      commandWord: extractCommandWord(pq.question),
      questionPreview: pq.question,
      sourceLabel: `Topical Pack (${pack.yearsCovered})`,
    });
  }

  return {
    observations,
    matchingFolders,
    matchingTopicalPackCount: matchingTopicalPacks.length,
  };
}

export function getAvailableSubjectsForBoard(examFormat: ExamFormatId): string[] {
  const subjects = new Set<string>();
  PAST_PAPER_ACADEMY_SUBJECTS.filter((f) => f.examFormat === examFormat).forEach((f) =>
    subjects.add(f.subjectName)
  );
  TOPICAL_PAST_PAPER_PACKS.filter((p) => p.examFormat === examFormat).forEach((p) =>
    subjects.add(p.subject)
  );
  return ['All', ...Array.from(subjects).sort((a, b) => a.localeCompare(b))];
}

function buildDatasetAudit(
  query: ExamIntelligenceQuery,
  observations: PastQuestionObservation[],
  matchingFolders: SubjectFolderSpec[],
  topicalPackCount: number
): ExamDatasetAudit {
  const spec = getExamFormatSpec(query.examFormat);
  const yearsSet = new Set<number>();
  observations.forEach((o) => {
    if (o.year !== null) yearsSet.add(o.year);
  });
  const yearsObserved = Array.from(yearsSet).sort((a, b) => a - b);

  let dataCompleteness: DataCompletenessTier = 'rich';
  const limitations: string[] = [];

  if (observations.length === 0) {
    dataCompleteness = 'empty';
    limitations.push(
      `No archived sample questions are available for ${spec.shortName} (${query.subject}). Select another subject/board or run practice quizzes to build evidence.`
    );
  } else if (observations.length < 6) {
    dataCompleteness = 'sparse';
    limitations.push(
      `Limited historical sample (${observations.length} recorded question items). Percentages and topic priority weights carry wider uncertainty.`
    );
  } else if (observations.length < 15) {
    dataCompleteness = 'moderate';
    limitations.push(
      `Moderate sample (${observations.length} representative past questions across ${Math.max(1, yearsObserved.length)} period(s)); use as directional syllabus guidance rather than exhaustive exam coverage.`
    );
  }

  if (yearsObserved.length < 2 && observations.length > 0) {
    limitations.push(
      'Multi-year longitudinal coverage is incomplete (< 2 distinct exam years observed); year-over-year trend slopes cannot be reliably computed.'
    );
  }

  if (matchingFolders.length === 0 && !query.customObservations) {
    limitations.push(
      `No dedicated full-paper folder exists yet for ${spec.shortName} · ${query.subject}; patterns reflect catalog specifications only.`
    );
  }

  return {
    examFormat: query.examFormat,
    examBoardName: spec.shortName,
    subject: query.subject || 'All',
    curriculumLevel: query.curriculumLevel || inferCurriculumLevelForBoard(query.examFormat),
    observedQuestionCount: observations.length,
    observedPackCount: matchingFolders.length + topicalPackCount,
    yearsObserved,
    dataCompleteness,
    limitations,
    nonGuaranteeNotice: NON_GUARANTEE_DISCLAIMER,
  };
}

function analyzePatterns(
  observations: PastQuestionObservation[],
  matchingFolders: SubjectFolderSpec[]
): ExaminationPatternAnalysis {
  const paperBlueprints = matchingFolders.flatMap((f) => f.papersOffered).slice(0, 6);
  const examinerInsights = Array.from(
    new Set(matchingFolders.flatMap((f) => f.examinerInsights))
  ).slice(0, 6);

  const totalQ = observations.length;
  const totalMarks = observations.reduce((sum, o) => sum + Math.max(1, o.marks), 0);

  const sectionCounts = new Map<QuestionSectionCategory, { q: number; marks: number }>();
  const cmdCounts = new Map<string, number>();

  for (const obs of observations) {
    const sec = sectionCounts.get(obs.sectionType) || { q: 0, marks: 0 };
    sec.q += 1;
    sec.marks += Math.max(1, obs.marks);
    sectionCounts.set(obs.sectionType, sec);

    cmdCounts.set(obs.commandWord, (cmdCounts.get(obs.commandWord) || 0) + 1);
  }

  const sectionBreakdown: SectionPatternStat[] = Array.from(sectionCounts.entries())
    .map(([section, data]) => ({
      section,
      questionCount: data.q,
      questionSharePct: totalQ > 0 ? Math.round((data.q / totalQ) * 100) : 0,
      totalMarks: data.marks,
      marksSharePct: totalMarks > 0 ? Math.round((data.marks / totalMarks) * 100) : 0,
    }))
    .sort((a, b) => b.marksSharePct - a.marksSharePct);

  const commandWordBreakdown: CommandWordStat[] = Array.from(cmdCounts.entries())
    .map(([commandWord, count]) => ({
      commandWord,
      count,
      sharePct: totalQ > 0 ? Math.round((count / totalQ) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    dataOrigin: 'observed_historical',
    paperBlueprints,
    sectionBreakdown,
    commandWordBreakdown,
    examinerInsights,
    averageMarksPerQuestion: totalQ > 0 ? Number((totalMarks / totalQ).toFixed(1)) : 0,
  };
}

function analyzeHistoricalTrends(observations: PastQuestionObservation[]): PastQuestionTrendAnalysis {
  const byYear = new Map<number, PastQuestionObservation[]>();
  observations.forEach((o) => {
    if (o.year !== null) {
      const arr = byYear.get(o.year) || [];
      arr.push(o);
      byYear.set(o.year, arr);
    }
  });

  const yearsObserved = Array.from(byYear.keys()).sort((a, b) => a - b);
  const yearlySeries: YearlyTrendPoint[] = yearsObserved.map((yr) => {
    const items = byYear.get(yr) || [];
    const totalMarks = items.reduce((s, i) => s + Math.max(1, i.marks), 0);
    const topicFreq = new Map<string, number>();
    let advCount = 0;
    items.forEach((i) => {
      topicFreq.set(i.topic, (topicFreq.get(i.topic) || 0) + 1);
      if (i.difficultyTier === 'Advanced') advCount += 1;
    });
    const topTopic =
      Array.from(topicFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Mixed Topics';

    return {
      year: yr,
      questionCount: items.length,
      totalMarks,
      topTopic,
      advancedSharePct: items.length > 0 ? Math.round((advCount / items.length) * 100) : 0,
    };
  });

  const topicMap = new Map<string, Record<number, number>>();
  const topicTotalMap = new Map<string, number>();

  for (const obs of observations) {
    topicTotalMap.set(obs.topic, (topicTotalMap.get(obs.topic) || 0) + 1);
    if (obs.year !== null) {
      const row = topicMap.get(obs.topic) || {};
      row[obs.year] = (row[obs.year] || 0) + 1;
      topicMap.set(obs.topic, row);
    }
  }

  const hasMultiYearCoverage = yearsObserved.length >= 2;
  const latestYear = yearsObserved[yearsObserved.length - 1];
  const prevYear = yearsObserved.length >= 2 ? yearsObserved[yearsObserved.length - 2] : undefined;

  const topicYearMatrix: TopicTrendRow[] = Array.from(topicTotalMap.entries())
    .map(([topic, totalObservedCount]) => {
      const countsByYear = topicMap.get(topic) || {};
      let trendDirection: TopicTrendRow['trendDirection'] = 'single_period';
      if (hasMultiYearCoverage && latestYear !== undefined && prevYear !== undefined) {
        const recent = countsByYear[latestYear] || 0;
        const earlier = countsByYear[prevYear] || 0;
        if (recent > earlier) trendDirection = 'rising';
        else if (recent < earlier) trendDirection = 'declining';
        else trendDirection = 'stable';
      }
      return {
        topic,
        totalObservedCount,
        countsByYear,
        trendDirection,
      };
    })
    .sort((a, b) => b.totalObservedCount - a.totalObservedCount);

  return {
    dataOrigin: 'observed_historical',
    yearsObserved,
    yearlySeries,
    topicYearMatrix,
    hasMultiYearCoverage,
  };
}

function topicKeywords(topic: string): string[] {
  return topic
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !['with', 'core', 'principles', 'topical', 'pack'].includes(w));
}

function matchLearnerEvidenceForTopic(
  topic: string,
  subject: string,
  query: ExamIntelligenceQuery
): {
  accuracyPct: number | null;
  attemptsCount: number;
  mistakesCount: number;
} {
  const keys = topicKeywords(topic);
  const subjLower = subject.toLowerCase();

  let totalRight = 0;
  let totalAttempted = 0;

  for (const rec of query.historyRecords || []) {
    const titleLower = (rec.quizTitle || '').toLowerCase();
    const tagsLower = (rec.quizData?.tags || []).join(' ').toLowerCase();
    const recSubjLower = (rec.quizData?.subject || '').toLowerCase();
    const matchesBoard =
      !rec.quizData?.examFormat || rec.quizData.examFormat === query.examFormat;

    const topicHit =
      keys.some((k) => titleLower.includes(k) || tagsLower.includes(k)) ||
      (rec.quizData?.questions || []).some((q) => {
        const qt = `${q.topic || ''} ${q.question || ''}`.toLowerCase();
        return keys.some((k) => qt.includes(k));
      });

    const subjectHit =
      recSubjLower.includes(subjLower) || titleLower.includes(subjLower);

    if (topicHit || (matchesBoard && subjectHit)) {
      const weight = topicHit ? 1 : 0.4; // direct topic attempts count more strongly than broad subject quizzes
      totalRight += (rec.score || 0) * weight;
      totalAttempted += Math.max(1, rec.total || 1) * weight;
    }
  }

  const mistakesCount = (query.mistakes || []).filter((m) => {
    if (m.status === 'mastered') return false;
    const text = `${m.topic} ${m.subject}`.toLowerCase();
    return keys.some((k) => text.includes(k)) || m.subject.toLowerCase().includes(subjLower);
  }).length;

  return {
    accuracyPct:
      totalAttempted > 0 ? Math.min(100, Math.round((totalRight / totalAttempted) * 100)) : null,
    attemptsCount: Math.round(totalAttempted),
    mistakesCount,
  };
}

function computeTopicPriorities(
  observations: PastQuestionObservation[],
  trendAnalysis: PastQuestionTrendAnalysis,
  query: ExamIntelligenceQuery,
  dataCompleteness: DataCompletenessTier
): TopicPriorityItem[] {
  if (observations.length === 0) return [];

  const totalQ = observations.length;
  const totalMarks = observations.reduce((s, o) => s + Math.max(1, o.marks), 0);

  const grouped = new Map<
    string,
    { subject: string; count: number; marks: number; years: Set<number> }
  >();

  for (const obs of observations) {
    const existing = grouped.get(obs.topic) || {
      subject: obs.subject,
      count: 0,
      marks: 0,
      years: new Set<number>(),
    };
    existing.count += 1;
    existing.marks += Math.max(1, obs.marks);
    if (obs.year !== null) existing.years.add(obs.year);
    grouped.set(obs.topic, existing);
  }

  const maxFreqPct = Math.max(
    1,
    ...Array.from(grouped.values()).map((g) => (g.count / totalQ) * 100)
  );
  const maxMarksPct = Math.max(
    1,
    ...Array.from(grouped.values()).map((g) => (g.marks / Math.max(1, totalMarks)) * 100)
  );

  const trendLookup = new Map(
    trendAnalysis.topicYearMatrix.map((row) => [row.topic, row.trendDirection])
  );

  const items: TopicPriorityItem[] = Array.from(grouped.entries()).map(([topic, g]) => {
    const freqPct = Math.round((g.count / totalQ) * 100);
    const marksPct = Math.round((g.marks / Math.max(1, totalMarks)) * 100);
    const evidence = matchLearnerEvidenceForTopic(topic, g.subject, query);

    // Transparent 0..100 composite score (35 freq + 30 marks + 15 recency + 20 learner gap)
    const frequencyWeight = Math.round(((g.count / totalQ) * 100 / maxFreqPct) * 35);
    const marksWeight = Math.round(((g.marks / Math.max(1, totalMarks)) * 100 / maxMarksPct) * 30);

    const trendDir = trendLookup.get(topic) || 'single_period';
    const recencyWeight =
      trendDir === 'rising' ? 15 : trendDir === 'stable' ? 11 : trendDir === 'single_period' ? 8 : 5;

    let learnerGapWeight = 10; // neutral prior when learner hasn't attempted yet
    if (evidence.accuracyPct !== null) {
      learnerGapWeight = Math.min(20, Math.max(2, Math.round(((100 - evidence.accuracyPct) / 100) * 18) + evidence.mistakesCount * 2));
    } else if (evidence.mistakesCount > 0) {
      learnerGapWeight = Math.min(20, 12 + evidence.mistakesCount * 3);
    }

    const priorityScore = Math.min(
      100,
      frequencyWeight + marksWeight + recencyWeight + learnerGapWeight
    );

    const priorityTier: TopicPriorityItem['priorityTier'] =
      priorityScore >= 75
        ? 'Critical Priority'
        : priorityScore >= 55
        ? 'High Priority'
        : priorityScore >= 38
        ? 'Moderate Priority'
        : 'Maintenance';

    const rationale: string[] = [
      `Observed in ${g.count} of ${totalQ} analyzed items (${freqPct}% question share) and ${marksPct}% of total marks (${g.marks} marks).`,
    ];
    if (trendDir === 'rising') {
      rationale.push('Appears more frequently in the most recent observed session compared with the prior period.');
    } else if (trendDir === 'single_period') {
      rationale.push('Only a single time period was observed for this topic, so trend weight is kept conservative.');
    }
    if (evidence.accuracyPct !== null) {
      rationale.push(
        evidence.accuracyPct < 70
          ? `Your recorded practice accuracy on related quizzes is ${evidence.accuracyPct}% (below 70% mastery target), raising revision priority.`
          : `Your recorded practice accuracy is ${evidence.accuracyPct}%, lowering urgent remediation pressure.`
      );
    } else {
      rationale.push('No prior practice accuracy recorded for this topic yet — assigned a neutral baseline gap weight.');
    }
    if (evidence.mistakesCount > 0) {
      rationale.push(
        `${evidence.mistakesCount} active item(s) flagged in your Mistake Notebook for this subject/topic.`
      );
    }
    if (dataCompleteness === 'sparse') {
      rationale.push('Note: Archive dataset is sparse; verify against your full official syllabus.');
    }

    const isFrequentlyTested = freqPct >= 18 || g.count >= 2;

    return {
      rank: 0,
      topic,
      subject: g.subject,
      isFrequentlyTested,
      observedFrequencyCount: g.count,
      observedFrequencyPct: freqPct,
      observedMarksSharePct: marksPct,
      observedYearsCount: g.years.size,
      learnerAccuracyPct: evidence.accuracyPct,
      learnerAttemptsCount: evidence.attemptsCount,
      learnerMistakesCount: evidence.mistakesCount,
      priorityScore,
      priorityTier,
      rankingScoreBreakdown: {
        frequencyWeight,
        marksWeight,
        recencyWeight,
        learnerGapWeight,
      },
      rankingRationale: rationale,
    };
  });

  items.sort((a, b) => b.priorityScore - a.priorityScore || b.observedMarksSharePct - a.observedMarksSharePct);
  return items.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function analyzeDifficultyDistribution(
  observations: PastQuestionObservation[],
  query: ExamIntelligenceQuery
): QuestionDifficultyDistribution {
  const totalQ = observations.length;
  const totalMarks = observations.reduce((s, o) => s + Math.max(1, o.marks), 0);

  const tierMap: Record<DifficultyTierLabel, { count: number; marks: number }> = {
    Foundation: { count: 0, marks: 0 },
    Standard: { count: 0, marks: 0 },
    Advanced: { count: 0, marks: 0 },
  };
  const cogMap: Record<CognitiveDomainLabel, number> = {
    Recall: 0,
    Application: 0,
    Analysis: 0,
  };

  for (const obs of observations) {
    tierMap[obs.difficultyTier].count += 1;
    tierMap[obs.difficultyTier].marks += Math.max(1, obs.marks);
    cogMap[obs.cognitiveLevel] += 1;
  }

  // Match learner history by quiz difficulty string
  const learnerDiffAcc = new Map<DifficultyTierLabel, { right: number; total: number }>();
  for (const rec of query.historyRecords || []) {
    const d = (rec.difficulty || '').toLowerCase();
    const mapped: DifficultyTierLabel =
      d.includes('beginner') || d.includes('easy') || d.includes('foundation')
        ? 'Foundation'
        : d.includes('master') || d.includes('hard') || d.includes('advanced')
        ? 'Advanced'
        : 'Standard';
    const cur = learnerDiffAcc.get(mapped) || { right: 0, total: 0 };
    cur.right += rec.score || 0;
    cur.total += Math.max(1, rec.total || 0);
    learnerDiffAcc.set(mapped, cur);
  }

  const byTier = (['Foundation', 'Standard', 'Advanced'] as DifficultyTierLabel[]).map((tier) => {
    const bucket = tierMap[tier];
    const learner = learnerDiffAcc.get(tier);
    return {
      tier,
      observedCount: bucket.count,
      observedPct: totalQ > 0 ? Math.round((bucket.count / totalQ) * 100) : 0,
      marksSharePct: totalMarks > 0 ? Math.round((bucket.marks / totalMarks) * 100) : 0,
      learnerAccuracyPct:
        learner && learner.total > 0 ? Math.round((learner.right / learner.total) * 100) : null,
      learnerAttemptCount: learner ? learner.total : 0,
    };
  });

  const byCognitive = (['Recall', 'Application', 'Analysis'] as CognitiveDomainLabel[]).map((level) => ({
    level,
    observedCount: cogMap[level],
    observedPct: totalQ > 0 ? Math.round((cogMap[level] / totalQ) * 100) : 0,
  }));

  return {
    dataOrigin: 'observed_historical',
    byTier,
    byCognitive,
    meanMarksPerQuestion: totalQ > 0 ? Number((totalMarks / totalQ).toFixed(1)) : 0,
  };
}

function buildReadinessAndForecast(
  query: ExamIntelligenceQuery,
  priorities: TopicPriorityItem[],
  dataCompleteness: DataCompletenessTier
): ExamReadinessAndForecast {
  const subjLower = (query.subject || 'All').toLowerCase();
  const relevantHistory = (query.historyRecords || []).filter((rec) => {
    if (subjLower === 'all') return true;
    const recSubj = (rec.quizData?.subject || '').toLowerCase();
    const recTitle = (rec.quizTitle || '').toLowerCase();
    const boardMatches = rec.quizData?.examFormat === query.examFormat;
    return recSubj.includes(subjLower) || recTitle.includes(subjLower) || boardMatches;
  });

  const targetPool =
    relevantHistory.length > 0 ? relevantHistory : query.historyRecords || [];

  if (targetPool.length === 0) {
    return {
      dataOrigin: 'statistical_projection',
      isGuaranteedPrediction: false,
      status: 'insufficient_data',
      confidenceLevel: 'low',
      readinessScorePct: null,
      readinessLabel: 'Insufficient Practice Data',
      projectedScorePct: null,
      confidenceIntervalPct: null,
      projectedBoardGrade: null,
      relevantAttemptsCount: 0,
      topicCoveragePct: 0,
      trajectory: [],
      projectionDisclaimer:
        'No practice quiz history has been recorded yet. Complete at least 2 targeted quizzes to unlock a calibrated readiness estimate. Statistical estimates are never guaranteed exam scores.',
    };
  }

  // Weight recent attempts slightly higher while respecting sample size
  const ordered = [...targetPool].slice(0, 12);
  let weightedSum = 0;
  let weightTotal = 0;
  ordered.forEach((rec, idx) => {
    const w = Math.max(0.4, 1 - idx * 0.08);
    weightedSum += Math.max(0, Math.min(100, rec.percentage || 0)) * w;
    weightTotal += w;
  });

  const avgPracticePct = weightTotal > 0 ? weightedSum / weightTotal : 0;

  // Topic coverage fraction
  const coveredTopicsCount = priorities.filter((t) => t.learnerAttemptsCount > 0).length;
  const topicCoveragePct =
    priorities.length > 0
      ? Math.round((coveredTopicsCount / priorities.length) * 100)
      : targetPool.length >= 3
      ? 50
      : 25;

  const readinessScorePct = Math.round(
    Math.min(100, Math.max(5, avgPracticePct * 0.78 + topicCoveragePct * 0.22))
  );

  // Conservative statistical margin of error shrinks with more quizzes & richer archive
  const historyPenalty = Math.max(5, 18 - targetPool.length * 2);
  const archivePenalty =
    dataCompleteness === 'empty'
      ? 10
      : dataCompleteness === 'sparse'
      ? 7
      : dataCompleteness === 'moderate'
      ? 4
      : 2;
  const halfWidth = Math.min(24, historyPenalty + archivePenalty);

  const projectedScorePct = Math.round(
    Math.min(98, Math.max(10, avgPracticePct * 0.85 + topicCoveragePct * 0.15))
  );
  const lower = Math.max(0, projectedScorePct - halfWidth);
  const upper = Math.min(100, projectedScorePct + halfWidth);

  const confidenceLevel: ExamReadinessAndForecast['confidenceLevel'] =
    relevantHistory.length >= 6 && (dataCompleteness === 'rich' || dataCompleteness === 'moderate')
      ? 'high'
      : relevantHistory.length >= 3
      ? 'moderate'
      : 'low';

  const readinessLabel: ExamReadinessAndForecast['readinessLabel'] =
    readinessScorePct >= 75
      ? 'Exam-Ready'
      : readinessScorePct >= 55
      ? 'On Track'
      : 'Needs Targeted Revision';

  const projectedBoardGrade = evaluateExamBoardGrade(query.examFormat, projectedScorePct);

  const trajectory = [
    { label: 'Today', day: 0, gain: 0 },
    { label: 'Day 7', day: 7, gain: 4 },
    { label: 'Day 14', day: 14, gain: 8 },
    { label: 'Day 21', day: 21, gain: 12 },
    { label: 'Day 30', day: 30, gain: 15 },
  ].map((step) => {
    const baseline = Math.max(10, Math.min(98, Math.round(projectedScorePct + step.gain * 0.25)));
    const targeted = Math.max(
      baseline,
      Math.min(98, Math.round(projectedScorePct + step.gain * (1 - projectedScorePct / 130)))
    );
    return {
      horizonLabel: step.label,
      dayOffset: step.day,
      baselineProjectedPct: baseline,
      withTargetedRevisionPct: targeted,
      lowerBoundPct: Math.max(0, baseline - halfWidth),
      upperBoundPct: Math.min(100, targeted + halfWidth),
    };
  });

  return {
    dataOrigin: 'statistical_projection',
    isGuaranteedPrediction: false,
    status: 'ready',
    confidenceLevel,
    readinessScorePct,
    readinessLabel,
    projectedScorePct,
    confidenceIntervalPct: [lower, upper],
    projectedBoardGrade: {
      gradeBadge: projectedBoardGrade.gradeBadge,
      scaledScoreText: projectedBoardGrade.scaledScoreText,
      verdict: projectedBoardGrade.verdict,
    },
    relevantAttemptsCount: targetPool.length,
    topicCoveragePct,
    trajectory,
    projectionDisclaimer:
      'Statistical Forecast Only: Range reflects historical practice accuracy, syllabus coverage, and archive sample size. Official exam difficulty and unseen questions introduce real variance.',
  };
}

function analyzeTimeManagement(
  query: ExamIntelligenceQuery,
  patternAnalysis: ExaminationPatternAnalysis,
  matchingFolders: SubjectFolderSpec[]
): ExamTimeManagementAnalysis {
  const spec = getExamFormatSpec(query.examFormat);
  const papers = matchingFolders.flatMap((f) => f.papersOffered);

  const boardTotalDurationMinutes =
    papers.length > 0
      ? papers.slice(0, 2).reduce((sum, p) => sum + p.durationMinutes, 0)
      : Math.max(45, spec.defaultTimeMinutes * 3);
  const boardTotalMarks =
    papers.length > 0
      ? papers.slice(0, 2).reduce((sum, p) => sum + p.totalMarks, 0)
      : 100;

  const avgMarks = Math.max(1, patternAnalysis.averageMarksPerQuestion || 2);
  const estimatedTotalQuestions = Math.max(10, Math.round(boardTotalMarks / avgMarks));
  const recommendedMinutesPerMark = Number((boardTotalDurationMinutes / Math.max(1, boardTotalMarks)).toFixed(2));
  const recommendedSecondsPerQuestion = Math.max(
    30,
    Math.round((boardTotalDurationMinutes * 60) / estimatedTotalQuestions)
  );

  const timedRecords = (query.historyRecords || []).filter(
    (r) => (r.timeSpentSeconds || 0) > 0 && (r.total || 0) > 0
  );
  const totalSec = timedRecords.reduce((s, r) => s + r.timeSpentSeconds, 0);
  const totalItems = timedRecords.reduce((s, r) => s + Math.max(1, r.total), 0);
  const learnerAvgSecondsPerQuestion =
    totalItems > 0 ? Math.round(totalSec / totalItems) : null;

  let pacingStatus: ExamTimeManagementAnalysis['pacingStatus'] = 'no_timing_data';
  let pacingDeltaSeconds: number | null = null;
  if (learnerAvgSecondsPerQuestion !== null) {
    pacingDeltaSeconds = learnerAvgSecondsPerQuestion - recommendedSecondsPerQuestion;
    if (learnerAvgSecondsPerQuestion < recommendedSecondsPerQuestion * 0.55) {
      pacingStatus = 'rushing_risk';
    } else if (learnerAvgSecondsPerQuestion > recommendedSecondsPerQuestion * 1.25) {
      pacingStatus = 'too_slow';
    } else {
      pacingStatus = 'optimal';
    }
  }

  const reserveRatio = 0.1; // 10% exam review buffer
  const activeMinutes = Math.round(boardTotalDurationMinutes * (1 - reserveRatio));
  const sectionAllocations =
    patternAnalysis.sectionBreakdown.length > 0
      ? patternAnalysis.sectionBreakdown.map((sec) => {
          const share = sec.marksSharePct / 100;
          const alloc = Math.max(5, Math.round(activeMinutes * share));
          const buf = Math.max(2, Math.round((boardTotalDurationMinutes - activeMinutes) * share));
          return {
            section: sec.section,
            marksSharePct: sec.marksSharePct,
            recommendedMinutes: alloc,
            reviewBufferMinutes: buf,
          };
        })
      : [
          {
            section: 'Objective' as QuestionSectionCategory,
            marksSharePct: 50,
            recommendedMinutes: Math.round(activeMinutes * 0.5),
            reviewBufferMinutes: Math.max(3, Math.round(boardTotalDurationMinutes * 0.05)),
          },
          {
            section: 'Structured Theory' as QuestionSectionCategory,
            marksSharePct: 50,
            recommendedMinutes: Math.round(activeMinutes * 0.5),
            reviewBufferMinutes: Math.max(3, Math.round(boardTotalDurationMinutes * 0.05)),
          },
        ];

  const pacingRecommendations: string[] = [
    `Budget roughly ${recommendedMinutesPerMark} min per mark (${recommendedSecondsPerQuestion}s avg per question) across ${boardTotalDurationMinutes} total minutes, reserving ~10% at the end for checking units and omitted steps.`,
  ];
  if (pacingStatus === 'too_slow' && learnerAvgSecondsPerQuestion !== null) {
    pacingRecommendations.push(
      `Your recorded practice pace averages ${learnerAvgSecondsPerQuestion}s/question (+${pacingDeltaSeconds}s slower than target). Drill 10-question timed sets to build rapid recall.`
    );
  } else if (pacingStatus === 'rushing_risk' && learnerAvgSecondsPerQuestion !== null) {
    pacingRecommendations.push(
      `Your recorded pace (${learnerAvgSecondsPerQuestion}s/question) is very fast. Slow down on multi-step command words ("Calculate", "Explain why") to avoid avoidable method-mark errors.`
    );
  } else if (pacingStatus === 'optimal') {
    pacingRecommendations.push(
      'Your recorded practice pacing matches official board timing targets cleanly.'
    );
  } else {
    pacingRecommendations.push(
      'Complete a timed practice assessment to compare your personal speed against the target pace.'
    );
  }

  return {
    boardTotalDurationMinutes,
    boardTotalMarks,
    estimatedTotalQuestions,
    recommendedMinutesPerMark,
    recommendedSecondsPerQuestion,
    learnerAvgSecondsPerQuestion,
    pacingDeltaSeconds,
    pacingStatus,
    sectionAllocations,
    pacingRecommendations,
  };
}

function generatePersonalStrategy(
  query: ExamIntelligenceQuery,
  priorities: TopicPriorityItem[],
  readiness: ExamReadinessAndForecast,
  timeManagement: ExamTimeManagementAnalysis
): PersonalExamStrategy {
  let daysUntilExam: number | null = null;
  if (query.targetExamDateIso) {
    const targetMs = new Date(query.targetExamDateIso).getTime();
    if (!Number.isNaN(targetMs)) {
      daysUntilExam = Math.max(1, Math.ceil((targetMs - Date.now()) / (1000 * 60 * 60 * 24)));
    }
  }

  const criticalOrHigh = priorities.filter(
    (p) => p.priorityTier === 'Critical Priority' || p.priorityTier === 'High Priority'
  );
  const topTargets = (criticalOrHigh.length > 0 ? criticalOrHigh : priorities).slice(0, 3);
  const secondaryTargets = priorities.slice(3, 6);

  const recommendedWeeklyHours =
    daysUntilExam !== null && daysUntilExam <= 14
      ? 10
      : readiness.readinessScorePct !== null && readiness.readinessScorePct < 60
      ? 8
      : 5;

  const overallFocusSummary =
    topTargets.length > 0
      ? `Prioritize ${topTargets.map((t) => t.topic).join(', ')} based on observed historical marks weight and your current practice evidence, while enforcing ${timeManagement.recommendedMinutesPerMark} min/mark pacing.`
      : 'Start with a diagnostic baseline quiz in your chosen subject so the engine can rank topic gaps and calibrate revision blocks.';

  const phases = [
    {
      phaseTitle: 'Phase 1 · High-Yield Topic Repair & Concept Clarity',
      allocationPct: 50,
      focusTopics: topTargets.map((t) => t.topic),
      guidance:
        topTargets.length > 0
          ? `Study core mark-scheme phrasing and drill 10-question focused sets on ${topTargets
              .map((t) => t.topic)
              .join(' and ')}.`
          : 'Build foundational topic coverage using Study Notes and short 8-question checkpoints.',
    },
    {
      phaseTitle: 'Phase 2 · Section Pacing & Command-Word Precision',
      allocationPct: 30,
      focusTopics: secondaryTargets.length > 0 ? secondaryTargets.map((t) => t.topic) : topTargets.map((t) => t.topic),
      guidance: `Practice timed sections targeting ${timeManagement.recommendedSecondsPerQuestion}s/question and explicitly verify M1/A1 working steps.`,
    },
    {
      phaseTitle: 'Phase 3 · Full Paper Simulation & Mistake Audit',
      allocationPct: 20,
      focusTopics: ['Timed Mock Exam', 'Mistake Notebook Review'],
      guidance:
        'Run a strict timed simulation without hints, then review every missed item inside the Mistake Notebook before exam day.',
    },
  ];

  const actionableRecommendations: StrategyActionItem[] = topTargets.map((t, idx) => {
    const recDiff: DifficultyTier =
      t.learnerAccuracyPct !== null && t.learnerAccuracyPct < 55
        ? 'Beginner'
        : t.learnerAccuracyPct !== null && t.learnerAccuracyPct >= 75
        ? 'Advanced'
        : 'Intermediate';
    return {
      id: `strat_${idx}_${t.topic.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
      priority: t.priorityTier === 'Critical Priority' ? 'critical' : 'high',
      title: `Drill: ${t.topic}`,
      reason: t.rankingRationale[0] || 'High historical weight & marks impact.',
      subject: t.subject,
      topic: t.topic,
      recommendedQuestionCount: 8,
      recommendedDifficulty: recDiff,
      actionType:
        t.learnerAccuracyPct !== null && t.learnerAccuracyPct < 50 ? 'study_notes' : 'targeted_quiz',
    };
  });

  if (actionableRecommendations.length === 0) {
    const spec = getExamFormatSpec(query.examFormat);
    actionableRecommendations.push({
      id: 'strat_baseline_diag',
      priority: 'high',
      title: `Run ${spec.shortName} Baseline Assessment`,
      reason: 'No subject-specific history detected yet; establish a calibrated baseline.',
      subject: query.subject === 'All' ? 'General Studies' : query.subject,
      topic: spec.sampleTopics[0] || query.subject,
      recommendedQuestionCount: 10,
      recommendedDifficulty: 'Intermediate',
      actionType: 'targeted_quiz',
    });
  }

  const examHallChecklist = [
    `Check total time (${timeManagement.boardTotalDurationMinutes}m) and allocate ${timeManagement.recommendedMinutesPerMark}m per mark.`,
    'Underline exact command words ("State", "Calculate", "Explain why") before writing.',
    'Show every intermediate algebraic substitution or formula to protect M1 method marks.',
    'Reserve the final 10% of exam time to verify units, signs, and unanswered objective items.',
  ];

  return {
    overallFocusSummary,
    daysUntilExam,
    recommendedWeeklyHours,
    phases,
    actionableRecommendations,
    examHallChecklist,
  };
}

/**
 * Computes a complete 10-feature Phase 14 Examination Intelligence report.
 */
export function generateExamIntelligenceReport(
  query: ExamIntelligenceQuery
): ExamIntelligenceReport {
  const { observations, matchingFolders, matchingTopicalPackCount } =
    collectPastQuestionObservations({
      examFormat: query.examFormat,
      subject: query.subject,
      curriculumLevel: query.curriculumLevel,
      customObservations: query.customObservations,
    });

  const datasetAudit = buildDatasetAudit(
    query,
    observations,
    matchingFolders,
    matchingTopicalPackCount
  );
  const patternAnalysis = analyzePatterns(observations, matchingFolders);
  const trendAnalysis = analyzeHistoricalTrends(observations);
  const topicPriorities = computeTopicPriorities(
    observations,
    trendAnalysis,
    query,
    datasetAudit.dataCompleteness
  );
  const frequentlyTestedTopics = topicPriorities.filter((t) => t.isFrequentlyTested);
  const difficultyDistribution = analyzeDifficultyDistribution(observations, query);
  const readinessAndForecast = buildReadinessAndForecast(
    query,
    topicPriorities,
    datasetAudit.dataCompleteness
  );
  const timeManagement = analyzeTimeManagement(query, patternAnalysis, matchingFolders);
  const personalStrategy = generatePersonalStrategy(
    query,
    topicPriorities,
    readinessAndForecast,
    timeManagement
  );

  return {
    generatedAt: new Date().toISOString(),
    datasetAudit,
    patternAnalysis,
    trendAnalysis,
    frequentlyTestedTopics,
    topicPriorities,
    difficultyDistribution,
    readinessAndForecast,
    timeManagement,
    personalStrategy,
  };
}

/**
 * Compares two examination boards or two subjects side by side using observed historical data.
 */
export function compareExamPatterns(params: {
  mode: 'boards' | 'subjects';
  left: { examFormat: ExamFormatId; subject: string };
  right: { examFormat: ExamFormatId; subject: string };
  customObservations?: PastQuestionObservation[];
}): QuestionPatternComparisonResult {
  const emptyHistory: ExamIntelligenceQuery['historyRecords'] = [];
  const leftReport = generateExamIntelligenceReport({
    examFormat: params.left.examFormat,
    subject: params.left.subject,
    historyRecords: emptyHistory,
    customObservations: params.customObservations,
  });
  const rightReport = generateExamIntelligenceReport({
    examFormat: params.right.examFormat,
    subject: params.right.subject,
    historyRecords: emptyHistory,
    customObservations: params.customObservations,
  });

  const leftSpec = getExamFormatSpec(params.left.examFormat);
  const rightSpec = getExamFormatSpec(params.right.examFormat);

  const leftLabel =
    params.mode === 'boards'
      ? `${leftSpec.shortName} (${params.left.subject})`
      : `${params.left.subject} · ${leftSpec.shortName}`;
  const rightLabel =
    params.mode === 'boards'
      ? `${rightSpec.shortName} (${params.right.subject})`
      : `${params.right.subject} · ${rightSpec.shortName}`;

  const shareFor = (report: ExamIntelligenceReport, sec: QuestionSectionCategory) =>
    report.patternAnalysis.sectionBreakdown.find((s) => s.section === sec)?.marksSharePct || 0;

  const leftObj = shareFor(leftReport, 'Objective');
  const rightObj = shareFor(rightReport, 'Objective');
  const leftTheory =
    shareFor(leftReport, 'Structured Theory') + shareFor(leftReport, 'Essay / Extended');
  const rightTheory =
    shareFor(rightReport, 'Structured Theory') + shareFor(rightReport, 'Essay / Extended');

  const leftTopicsSet = new Set(leftReport.topicPriorities.map((t) => t.topic));
  const rightTopicsSet = new Set(rightReport.topicPriorities.map((t) => t.topic));

  const overlappingTopics = Array.from(leftTopicsSet).filter((t) => rightTopicsSet.has(t));
  const leftOnlyTopics = Array.from(leftTopicsSet).filter((t) => !rightTopicsSet.has(t));
  const rightOnlyTopics = Array.from(rightTopicsSet).filter((t) => !leftTopicsSet.has(t));

  const keyDifferences: string[] = [];
  if (Math.abs(leftObj - rightObj) >= 10) {
    keyDifferences.push(
      `${leftObj > rightObj ? leftLabel : rightLabel} puts greater marks emphasis on Objective items (${Math.max(
        leftObj,
        rightObj
      )}% vs ${Math.min(leftObj, rightObj)}%).`
    );
  }
  if (
    Math.abs(
      leftReport.timeManagement.recommendedSecondsPerQuestion -
        rightReport.timeManagement.recommendedSecondsPerQuestion
    ) >= 15
  ) {
    const faster =
      leftReport.timeManagement.recommendedSecondsPerQuestion <
      rightReport.timeManagement.recommendedSecondsPerQuestion
        ? leftLabel
        : rightLabel;
    keyDifferences.push(
      `${faster} demands tighter per-question pacing (${Math.min(
        leftReport.timeManagement.recommendedSecondsPerQuestion,
        rightReport.timeManagement.recommendedSecondsPerQuestion
      )}s vs ${Math.max(
        leftReport.timeManagement.recommendedSecondsPerQuestion,
        rightReport.timeManagement.recommendedSecondsPerQuestion
      )}s/item).`
    );
  }
  if (overlappingTopics.length > 0) {
    keyDifferences.push(
      `Shared high-overlap topics include: ${overlappingTopics.slice(0, 3).join(', ')}.`
    );
  }
  if (keyDifferences.length === 0) {
    keyDifferences.push('Both profiles show comparable structural balance across the observed archive.');
  }

  return {
    mode: params.mode,
    leftLabel,
    rightLabel,
    leftSampleSize: leftReport.datasetAudit.observedQuestionCount,
    rightSampleSize: rightReport.datasetAudit.observedQuestionCount,
    leftDurationMinutes: leftReport.timeManagement.boardTotalDurationMinutes,
    rightDurationMinutes: rightReport.timeManagement.boardTotalDurationMinutes,
    leftSecondsPerQuestion: leftReport.timeManagement.recommendedSecondsPerQuestion,
    rightSecondsPerQuestion: rightReport.timeManagement.recommendedSecondsPerQuestion,
    leftObjectiveSharePct: leftObj,
    rightObjectiveSharePct: rightObj,
    leftTheorySharePct: leftTheory,
    rightTheorySharePct: rightTheory,
    leftTopTopics: leftReport.topicPriorities
      .slice(0, 4)
      .map((t) => ({ topic: t.topic, pct: t.observedFrequencyPct })),
    rightTopTopics: rightReport.topicPriorities
      .slice(0, 4)
      .map((t) => ({ topic: t.topic, pct: t.observedFrequencyPct })),
    overlappingTopics,
    leftOnlyTopics,
    rightOnlyTopics,
    keyDifferences,
    comparisonLimitationNotice:
      leftReport.datasetAudit.dataCompleteness === 'sparse' ||
      leftReport.datasetAudit.dataCompleteness === 'empty' ||
      rightReport.datasetAudit.dataCompleteness === 'sparse' ||
      rightReport.datasetAudit.dataCompleteness === 'empty'
        ? 'One or both selected slices have sparse archived sample counts; treat structural ratios cautiously.'
        : 'Comparison derived strictly from archived historical samples and official board paper specifications.',
  };
}

export function getSupportedComparisonBoards() {
  return EXAM_FORMAT_CATALOG.map((spec) => ({
    id: spec.id,
    shortName: spec.shortName,
    regionTag: spec.regionTag,
  }));
}
