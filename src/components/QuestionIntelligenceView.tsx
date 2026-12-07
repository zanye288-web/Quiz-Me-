import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  HelpCircle,
  Search,
  Sparkles,
  RefreshCw,
  Check,
  X,
  Edit3,
  History,
  RotateCcw,
  Copy,
  Layers,
  BookOpen,
  Clock,
  Plus,
  Download,
  ExternalLink,
  CheckCircle2,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type { AcademicProfile, DifficultyTier } from '../types/academicProfile';
import type { AssessmentConfig, QuizResponse, Question } from '../types/quiz';
import type {
  AccuracyVerificationStatus,
  BatchQualityAuditContext,
  DeepFactCheckAIItemResult,
  QualityVerificationQuestionInput,
  QuestionQualityAssessment,
  SuggestedQuestionCorrection,
  VerificationHistoryEntry,
} from '../types/questionQuality';
import {
  appendVerificationHistory,
  applyApprovedReviewDecision,
  assessQuestionBatch,
  loadVerificationHistory,
  mergeAiQualityAuditResult,
  revertVerificationHistoryChange,
  summarizeBatchQuality,
} from '../utils/questionQualityEngine';
import { verifyQuestionBatchWithAI } from '../services/examinerService';
import { soundFx } from '../utils/audio';
import { MathText } from './ui/MathText';

export interface QuestionIntelligenceViewProps {
  activeQuiz?: QuizResponse | null;
  customQuizzes?: QuizResponse[];
  academicProfile?: AcademicProfile | null;
  assessmentConfig?: AssessmentConfig;
  onSaveReviewedQuiz?: (quiz: QuizResponse) => Promise<void> | void;
  onOpenInAuthoring?: (quiz: QuizResponse) => void;
}

type StudioTabId =
  | 'inspector'
  | 'duplicates'
  | 'distractors'
  | 'batch_input'
  | 'history';

type SourceMode = 'sample_bank' | 'active_quiz' | 'saved_quiz' | 'custom_batch';

const CUSTOM_AUDIT_BANK_KEY = 'quizme_phase15_custom_audit_bank_v1';

const BUILTIN_AUDIT_BANK: QualityVerificationQuestionInput[] = [
  {
    id: 'waec-bio-2024-q1',
    question:
      'Which of the following cellular organelles is primarily responsible for synthesizing adenosine triphosphate (ATP) via aerobic cellular respiration?',
    questionType: 'multiple_choice',
    options: ['Ribosome', 'Mitochondrion', 'Golgi apparatus', 'Smooth endoplasmic reticulum'],
    correctAnswer: 'Mitochondrion',
    explanation:
      'The mitochondrion houses the Krebs cycle enzymes and inner-membrane electron transport chain, producing ATP by oxidative phosphorylation because of its proton gradient.',
    subject: 'Biology',
    topic: 'Cell Ultrastructure',
    difficulty: 'Intermediate',
    examBoard: 'WAEC',
    learningObjectives: ['Explain cellular respiration and organelle specialization'],
    sourceCitation: 'WASSCE Biology Objective Framework',
  },
  {
    id: 'math-wrong-key-q2',
    question: 'Solve for x in the linear equation: 2x + 5 = 13.',
    questionType: 'multiple_choice',
    options: ['3', '4', '7', '9'],
    correctAnswer: '7',
    explanation: 'x equals 7.',
    subject: 'Mathematics',
    topic: 'Linear Equations',
    difficulty: 'Beginner',
    examBoard: 'Cambridge_IGCSE',
    learningObjectives: ['Solve one-variable linear equations'],
  },
  {
    id: 'ambiguous-equiv-q3',
    question: 'Which value represents the probability of flipping heads on a fair two-sided coin?',
    questionType: 'multiple_choice',
    options: ['0.5', '1/2', '0.25', '0.75'],
    correctAnswer: '0.5',
    explanation: 'A fair coin has two equally likely outcomes, so the probability is 1 divided by 2 = 0.5.',
    subject: 'Mathematics',
    topic: 'Basic Probability',
    difficulty: 'Beginner',
    examBoard: 'SAT',
    learningObjectives: ['Calculate basic experimental and theoretical probability'],
  },
  {
    id: 'dup-paraphrase-q4',
    question:
      'What cellular structure generates ATP energy through aerobic respiration in eukaryotic cells?',
    questionType: 'multiple_choice',
    options: ['Nucleolus', 'Mitochondrion', 'Lysosome', 'Centriole'],
    correctAnswer: 'Mitochondrion',
    explanation:
      'Mitochondria produce ATP molecules because aerobic oxidative phosphorylation takes place across their inner cristae.',
    subject: 'Biology',
    topic: 'Cell Ultrastructure',
    difficulty: 'Intermediate',
    examBoard: 'WAEC',
    learningObjectives: ['Explain cellular respiration and organelle specialization'],
  },
  {
    id: 'weak-distractor-q5',
    question: 'Why does photosynthesis occur primarily inside leaf palisade mesophyll cells?',
    questionType: 'multiple_choice',
    options: [
      'Root absorption',
      'Cell wall rigidity',
      'Palisade cells sit near the upper epidermis and contain densely packed chloroplasts with chlorophyll to capture sunlight efficiently.',
      'All of the above',
    ],
    correctAnswer:
      'Palisade cells sit near the upper epidermis and contain densely packed chloroplasts with chlorophyll to capture sunlight efficiently.',
    explanation: 'Photosynthesis occurs in palisade mesophyll cells because they capture sunlight.',
    subject: 'Biology',
    topic: 'Plant Nutrition',
    difficulty: 'Advanced',
    examBoard: 'Cambridge_IGCSE',
  },
  {
    id: 'outdated-astro-q6',
    question: 'Which celestial body is officially classified as the ninth planet from the Sun in our solar system?',
    questionType: 'multiple_choice',
    options: ['Neptune', 'Pluto', 'Ceres', 'Eris'],
    correctAnswer: 'Pluto',
    explanation: 'Pluto orbits beyond Neptune and is the ninth planet in the solar system.',
    subject: 'Physics & Astronomy',
    topic: 'Solar System',
    difficulty: 'Beginner',
    examBoard: 'National_Standard',
  },
  {
    id: 'outdated-current-q7',
    question: 'Who is the current Prime Minister leading the United Kingdom right now?',
    questionType: 'short_answer',
    options: [],
    correctAnswer: 'Keir Starmer',
    explanation: 'Current UK government leader.',
    subject: 'Government & Civics',
    topic: 'Modern Political Leadership',
    difficulty: 'Beginner',
    examBoard: 'National_Standard',
  },
  {
    id: 'unestablished-trivia-q8',
    question: 'In the 1974 regional municipal council archive of Ward 4, what was the stated quorum threshold?',
    questionType: 'multiple_choice',
    options: ['5 members', '7 members', '9 members', '12 members'],
    correctAnswer: '7 members',
    explanation: 'The municipal standing order specified 7 councilors for routine business.',
    subject: 'Local Civics',
    topic: 'Municipal Procedures',
    difficulty: 'Intermediate',
    examBoard: 'National_Standard',
  },
];

const EXAM_BOARD_OPTIONS = [
  'WAEC',
  'JAMB',
  'Cambridge_IGCSE',
  'Cambridge_ALevel',
  'Cambridge_Checkpoint',
  'SAT',
  'AP_IB',
  'National_Standard',
];

const DIFFICULTY_OPTIONS: DifficultyTier[] = [
  'Beginner',
  'Easy',
  'Intermediate',
  'Advanced',
  'Expert',
];

function quizToAuditInputs(quiz: QuizResponse): QualityVerificationQuestionInput[] {
  const defaultDiff = quiz.difficulty || 'Intermediate';
  const defaultBoard = quiz.examFormat
    ? quiz.examFormat.toUpperCase()
    : quiz.academicProfile?.examSystem || 'National_Standard';

  return (quiz.questions || []).map((q, idx) => ({
    id: `q_${q.id || idx + 1}`,
    question: q.question,
    questionType: q.type,
    options: Array.isArray(q.options) ? q.options : [],
    correctAnswer: q.correct_answer || '',
    explanation: q.explanation || '',
    subject: q.subject || quiz.subject || 'General',
    topic: q.topic || quiz.quiz_title || 'General',
    difficulty: q.difficulty || defaultDiff,
    examBoard: defaultBoard,
    learningObjectives: quiz.study_guide?.key_takeaways?.slice(0, 4),
  }));
}

function mergeAuditInputsIntoQuiz(
  baseQuiz: QuizResponse,
  editedItems: QualityVerificationQuestionInput[],
  assessments: QuestionQualityAssessment[]
): QuizResponse {
  const editedById = new Map(editedItems.map((item) => [item.id, item]));
  const assessById = new Map(assessments.map((a) => [a.questionId, a]));

  const updatedQuestions: Question[] = (baseQuiz.questions || []).map((origQ, idx) => {
    const idKey = `q_${origQ.id || idx + 1}`;
    const edited = editedById.get(idKey);
    const assess = assessById.get(idKey);
    if (!edited) return origQ;

    const mappedDifficulty = (edited.difficulty || origQ.difficulty || 'Intermediate') as Question['difficulty'];
    return {
      ...origQ,
      question: edited.question,
      options: edited.options && edited.options.length > 0 ? [...edited.options] : origQ.options,
      correct_answer: edited.correctAnswer,
      explanation: edited.explanation ?? origQ.explanation,
      difficulty: mappedDifficulty,
      verification: assess
        ? {
            verified:
              assess.accuracyStatus === 'verified_deterministic' ||
              assess.accuracyStatus === 'verified_ai_grounded',
            mathVerified: assess.accuracyStatus === 'verified_deterministic',
            qaScore: assess.overallScore,
            checksPassed: assess.supportingEvidence.slice(0, 4),
            warnings: assess.findings.map((f) => f.title),
          }
        : origQ.verification,
    };
  });

  const avgScore =
    assessments.length > 0
      ? Math.round(
          assessments.reduce((acc, a) => acc + a.overallScore, 0) / assessments.length
        )
      : baseQuiz.aiVerificationScore;

  return {
    ...baseQuiz,
    questions: updatedQuestions,
    aiVerificationScore: avgScore,
    aiVerified: assessments.every(
      (a) =>
        a.accuracyStatus === 'verified_deterministic' ||
        a.accuracyStatus === 'verified_ai_grounded'
    ),
    aiVerificationSummary: `Quality Score ${avgScore ?? 0}/100 across ${assessments.length} audited questions.`,
  };
}

function loadCustomAuditBank(): QualityVerificationQuestionInput[] {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_AUDIT_BANK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomAuditBank(items: QualityVerificationQuestionInput[]): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_AUDIT_BANK_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore storage limits
  }
}

function getAccuracyDisplay(status: AccuracyVerificationStatus) {
  switch (status) {
    case 'verified_deterministic':
      return {
        label: 'Verified (Deterministic Proof)',
        shortLabel: 'Verified · Proof',
        className:
          'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
      };
    case 'verified_ai_grounded':
      return {
        label: 'Verified (AI Grounded)',
        shortLabel: 'Verified · AI',
        className:
          'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800',
      };
    case 'refuted':
      return {
        label: 'Refuted (Error Detected)',
        shortLabel: 'Refuted',
        className:
          'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800',
      };
    case 'unestablished':
    default:
      return {
        label: 'Unestablished (Not Yet Verified)',
        shortLabel: 'Unestablished',
        className:
          'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
      };
  }
}

function getGradeColorClass(grade: QuestionQualityAssessment['qualityGrade']): string {
  switch (grade) {
    case 'A':
      return 'text-emerald-600 dark:text-emerald-400';
    case 'B':
      return 'text-indigo-600 dark:text-indigo-400';
    case 'C':
      return 'text-amber-600 dark:text-amber-400';
    case 'D':
    case 'F':
    default:
      return 'text-rose-600 dark:text-rose-400';
  }
}

export const QuestionIntelligenceView: React.FC<QuestionIntelligenceViewProps> = ({
  activeQuiz,
  customQuizzes = [],
  academicProfile,
  assessmentConfig,
  onSaveReviewedQuiz,
  onOpenInAuthoring,
}) => {
  const [sourceMode, setSourceMode] = useState<SourceMode>(() =>
    activeQuiz && activeQuiz.questions?.length ? 'active_quiz' : 'sample_bank'
  );
  const [selectedSavedQuizIndex, setSelectedSavedQuizIndex] = useState<number>(0);

  // Working editable question datasets per source mode (never mutates original QuizResponse silently)
  const [sampleItems, setSampleItems] = useState<QualityVerificationQuestionInput[]>(
    BUILTIN_AUDIT_BANK
  );
  const [activeQuizItems, setActiveQuizItems] = useState<QualityVerificationQuestionInput[]>(() =>
    activeQuiz ? quizToAuditInputs(activeQuiz) : []
  );
  const [savedQuizItems, setSavedQuizItems] = useState<QualityVerificationQuestionInput[]>(() =>
    customQuizzes[0] ? quizToAuditInputs(customQuizzes[0]) : []
  );
  const [customBatchItems, setCustomBatchItems] = useState<QualityVerificationQuestionInput[]>(
    () => loadCustomAuditBank()
  );

  // Sync when activeQuiz or selected saved quiz changes externally
  React.useEffect(() => {
    if (activeQuiz && activeQuiz.questions?.length) {
      setActiveQuizItems(quizToAuditInputs(activeQuiz));
    } else {
      setActiveQuizItems([]);
    }
  }, [activeQuiz]);

  React.useEffect(() => {
    const target = customQuizzes[selectedSavedQuizIndex];
    if (target) {
      setSavedQuizItems(quizToAuditInputs(target));
    } else {
      setSavedQuizItems([]);
    }
  }, [customQuizzes, selectedSavedQuizIndex]);

  // Curriculum & Calibration Audit Context
  const [targetBoard, setTargetBoard] = useState<string>(
    academicProfile?.examSystem || assessmentConfig?.examFormat || 'WAEC'
  );
  const [targetDifficulty, setTargetDifficulty] = useState<DifficultyTier>(
    (activeQuiz?.difficulty as DifficultyTier) || 'Intermediate'
  );
  const [objectivesText, setObjectivesText] = useState<string>(
    'Explain cellular respiration and organelle specialization\nSolve one-variable linear equations'
  );
  const [enableSearchGrounding, setEnableSearchGrounding] = useState<boolean>(true);

  // Studio navigation & filters
  const [activeStudioTab, setActiveStudioTab] = useState<StudioTabId>('inspector');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'issues_only' | 'refuted' | 'unestablished' | 'verified' | 'ambiguous'
  >('ALL');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>('');

  // AI Grounded verification overlay map (questionId -> AI result)
  const [aiResultsMap, setAiResultsMap] = useState<
    Record<string, { item: DeepFactCheckAIItemResult; modelUsed: string }>
  >({});
  const [isAiRunning, setIsAiRunning] = useState<boolean>(false);
  const [aiErrorBanner, setAiErrorBanner] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Review workflow state (decision overrides & inline manual edit mode)
  const [reviewDecisions, setReviewDecisions] = useState<
    Record<string, QuestionQualityAssessment['reviewDecision']>
  >({});
  const [isEditingManual, setIsEditingManual] = useState<boolean>(false);
  const [editDraft, setEditDraft] = useState<{
    question: string;
    optionsText: string;
    correctAnswer: string;
    explanation: string;
    difficulty: DifficultyTier;
    reviewerNote: string;
  } | null>(null);
  const [reviewerNote, setReviewerNote] = useState<string>('');
  const [historyEntries, setHistoryEntries] = useState<VerificationHistoryEntry[]>(() =>
    loadVerificationHistory()
  );

  // Batch Input Form & JSON paste states
  const [newForm, setNewForm] = useState({
    question: '',
    optionsText: '',
    correctAnswer: '',
    explanation: '',
    subject: 'Biology',
    topic: 'General',
    difficulty: 'Intermediate' as DifficultyTier,
  });
  const [jsonImportText, setJsonImportText] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);

  const currentWorkingItems = useMemo(() => {
    switch (sourceMode) {
      case 'active_quiz':
        return activeQuizItems;
      case 'saved_quiz':
        return savedQuizItems;
      case 'custom_batch':
        return customBatchItems;
      case 'sample_bank':
      default:
        return sampleItems;
    }
  }, [sourceMode, activeQuizItems, savedQuizItems, customBatchItems, sampleItems]);

  const setCurrentWorkingItems = (updater: QualityVerificationQuestionInput[]) => {
    switch (sourceMode) {
      case 'active_quiz':
        setActiveQuizItems(updater);
        break;
      case 'saved_quiz':
        setSavedQuizItems(updater);
        break;
      case 'custom_batch':
        setCustomBatchItems(updater);
        saveCustomAuditBank(updater);
        break;
      case 'sample_bank':
      default:
        setSampleItems(updater);
        break;
    }
  };

  const auditContext: BatchQualityAuditContext = useMemo(
    () => ({
      academicProfile,
      targetBoard,
      targetDifficulty,
      learningObjectives: objectivesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    }),
    [academicProfile, targetBoard, targetDifficulty, objectivesText]
  );

  // Full 10-feature deterministic + semantic QA batch evaluation + AI merge
  const assessments: QuestionQualityAssessment[] = useMemo(() => {
    const { assessments: baseBatch } = assessQuestionBatch(currentWorkingItems, auditContext);
    return baseBatch.map((base) => {
      const aiMatch = aiResultsMap[base.questionId];
      const merged = aiMatch
        ? mergeAiQualityAuditResult(base, aiMatch.item, aiMatch.modelUsed)
        : base;
      const decisionOverride = reviewDecisions[base.questionId];
      return decisionOverride ? { ...merged, reviewDecision: decisionOverride } : merged;
    });
  }, [currentWorkingItems, auditContext, aiResultsMap, reviewDecisions]);

  const batchSummary = useMemo(() => summarizeBatchQuality(assessments), [assessments]);

  const filteredAssessments = useMemo(() => {
    return assessments.filter((a) => {
      if (statusFilter === 'refuted' && a.accuracyStatus !== 'refuted') return false;
      if (statusFilter === 'unestablished' && a.accuracyStatus !== 'unestablished') return false;
      if (
        statusFilter === 'verified' &&
        a.accuracyStatus !== 'verified_deterministic' &&
        a.accuracyStatus !== 'verified_ai_grounded'
      ) {
        return false;
      }
      if (statusFilter === 'ambiguous' && !a.ambiguityAnalysis.isAmbiguous) return false;
      if (
        statusFilter === 'issues_only' &&
        a.findings.filter((f) => f.severity === 'critical' || f.severity === 'major').length === 0
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const orig = a.originalSnapshot;
        return (
          orig.question.toLowerCase().includes(q) ||
          (orig.subject || '').toLowerCase().includes(q) ||
          (orig.topic || '').toLowerCase().includes(q) ||
          a.questionId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assessments, statusFilter, searchQuery]);

  const selectedAssessment: QuestionQualityAssessment | null = useMemo(() => {
    if (assessments.length === 0) return null;
    const found = assessments.find((a) => a.questionId === selectedQuestionId);
    if (found) return found;
    return filteredAssessments[0] || assessments[0] || null;
  }, [assessments, filteredAssessments, selectedQuestionId]);

  const duplicatePairs = useMemo(() => {
    const seen = new Set<string>();
    const pairs: Array<{
      key: string;
      primary: QuestionQualityAssessment;
      match: QuestionQualityAssessment['duplicateMatches'][number];
    }> = [];
    for (const a of assessments) {
      for (const m of a.duplicateMatches) {
        const pairKey = [a.questionId, m.otherQuestionId].sort().join('::');
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        pairs.push({ key: pairKey, primary: a, match: m });
      }
    }
    return pairs;
  }, [assessments]);

  // Run server AI Fact-Check across a single item or batch (up to 25 at a time)
  const handleRunAiFactCheck = async (subset?: QualityVerificationQuestionInput[]) => {
    const targets = (subset && subset.length > 0 ? subset : currentWorkingItems).slice(0, 25);
    if (targets.length === 0) return;

    setIsAiRunning(true);
    setAiErrorBanner(null);
    setStatusNotice(null);

    try {
      const response = await verifyQuestionBatchWithAI({
        questions: targets,
        targetBoard,
        targetDifficulty,
        learningObjectives: auditContext.learningObjectives,
        enableSearchGrounding,
      });

      const nextMap: Record<string, { item: DeepFactCheckAIItemResult; modelUsed: string }> = {
        ...aiResultsMap,
      };
      for (const r of response.results) {
        if (r.questionId) {
          nextMap[r.questionId] = { item: r, modelUsed: response.modelUsed };
        }
      }
      setAiResultsMap(nextMap);
      setStatusNotice(
        `AI Grounded Verification completed on ${response.results.length} item(s) using ${response.modelUsed}.`
      );
      soundFx.playCorrect();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'AI fact-checking could not be reached. Accuracy remains unestablished for unverified items.';
      setAiErrorBanner(message);
    } finally {
      setIsAiRunning(false);
    }
  };

  const handleDecision = (
    assessment: QuestionQualityAssessment,
    decision: 'approved' | 'edited_and_approved' | 'rejected',
    editedPatch?: SuggestedQuestionCorrection['patch'],
    note?: string
  ) => {
    const { updatedQuestions, historyEntry } = applyApprovedReviewDecision({
      questionList: currentWorkingItems,
      assessment,
      decision,
      editedPatch,
      reviewerNote: note || reviewerNote || undefined,
    });

    if (decision !== 'rejected') {
      setCurrentWorkingItems(updatedQuestions);
    }

    setReviewDecisions((prev) => ({ ...prev, [assessment.questionId]: decision }));
    const nextHistory = appendVerificationHistory(historyEntry);
    setHistoryEntries(nextHistory);
    setIsEditingManual(false);
    setEditDraft(null);
    setReviewerNote('');
    setStatusNotice(
      decision === 'rejected'
        ? `Suggestion rejected for ${assessment.questionId}; original kept intact.`
        : `Applied review update to working copy for ${assessment.questionId} and recorded in Verification History.`
    );
    soundFx.playCorrect();
  };

  const handleOpenManualEditor = (assessment: QuestionQualityAssessment) => {
    const sug = assessment.suggestedCorrection?.patch;
    const orig = assessment.originalSnapshot;
    const opts = sug?.options || orig.options || [];
    setEditDraft({
      question: sug?.question || orig.question,
      optionsText: opts.join('\n'),
      correctAnswer: sug?.correctAnswer || orig.correctAnswer,
      explanation: sug?.explanation || orig.explanation || '',
      difficulty: (sug?.difficulty || orig.difficulty || 'Intermediate') as DifficultyTier,
      reviewerNote: '',
    });
    setIsEditingManual(true);
  };

  const handleRevertEntry = (entry: VerificationHistoryEntry) => {
    const { updatedQuestions, revertEntry } = revertVerificationHistoryChange({
      questionList: currentWorkingItems,
      entry,
    });
    setCurrentWorkingItems(updatedQuestions);
    setReviewDecisions((prev) => ({ ...prev, [entry.questionId]: 'pending' }));
    const nextHistory = appendVerificationHistory(revertEntry);
    setHistoryEntries(nextHistory);
    setStatusNotice(`Reverted previous edit for ${entry.questionId}.`);
    soundFx.playClick();
  };

  const handleAddSingleToCustomBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.question.trim() || !newForm.correctAnswer.trim()) return;
    const opts = newForm.optionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const created: QualityVerificationQuestionInput = {
      id: `custom_${Date.now().toString(36)}`,
      question: newForm.question.trim(),
      questionType: opts.length >= 2 ? 'multiple_choice' : 'short_answer',
      options: opts,
      correctAnswer: newForm.correctAnswer.trim(),
      explanation: newForm.explanation.trim(),
      subject: newForm.subject.trim() || 'General',
      topic: newForm.topic.trim() || 'General',
      difficulty: newForm.difficulty,
      examBoard: targetBoard,
      learningObjectives: auditContext.learningObjectives,
    };

    const next = [created, ...customBatchItems];
    setCustomBatchItems(next);
    saveCustomAuditBank(next);
    setSourceMode('custom_batch');
    setSelectedQuestionId(created.id);
    setActiveStudioTab('inspector');
    setNewForm({
      question: '',
      optionsText: '',
      correctAnswer: '',
      explanation: '',
      subject: newForm.subject,
      topic: newForm.topic,
      difficulty: newForm.difficulty,
    });
    soundFx.playCorrect();
  };

  const handleImportJsonBatch = () => {
    setImportError(null);
    try {
      const parsed = JSON.parse(jsonImportText);
      const rawArray: any[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.questions)
        ? parsed.questions
        : [];
      if (rawArray.length === 0) {
        setImportError('Provide a JSON array of questions or a Quiz JSON object with a "questions" array.');
        return;
      }

      const imported: QualityVerificationQuestionInput[] = rawArray
        .slice(0, 200)
        .filter((item) => item && typeof item.question === 'string')
        .map((item, idx) => ({
          id: String(item.id || `import_${Date.now().toString(36)}_${idx + 1}`),
          question: String(item.question),
          questionType: item.type || item.questionType || 'multiple_choice',
          options: Array.isArray(item.options) ? item.options.map(String) : [],
          correctAnswer: String(item.correctAnswer ?? item.correct_answer ?? ''),
          explanation: item.explanation ? String(item.explanation) : '',
          subject: String(item.subject || parsed?.subject || 'General'),
          topic: String(item.topic || parsed?.quiz_title || 'General'),
          difficulty: String(item.difficulty || targetDifficulty),
          examBoard: String(item.examBoard || targetBoard),
        }));

      if (imported.length === 0) {
        setImportError('No valid question objects found inside JSON.');
        return;
      }

      const next = [...imported, ...customBatchItems];
      setCustomBatchItems(next);
      saveCustomAuditBank(next);
      setSourceMode('custom_batch');
      setSelectedQuestionId(imported[0].id);
      setJsonImportText('');
      setActiveStudioTab('inspector');
      setStatusNotice(`Imported ${imported.length} question(s) into Quality Audit Studio.`);
      soundFx.playCorrect();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON syntax.');
    }
  };

  const handleExportAuditReport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      sourceMode,
      curriculumContext: {
        targetBoard,
        targetDifficulty,
        learningObjectives: auditContext.learningObjectives,
      },
      summary: batchSummary,
      assessments,
      verificationHistory: historyEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `question-quality-audit-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeSourceQuizObject: QuizResponse | null =
    sourceMode === 'active_quiz'
      ? activeQuiz || null
      : sourceMode === 'saved_quiz'
      ? customQuizzes[selectedSavedQuizIndex] || null
      : null;

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>AI Question Quality & Verification Engine</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Question Quality Audit & Fact-Check Studio
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Analyze individual questions or full batches for factual proof, multiple-answer ambiguity,
              paraphrased duplicates, distractor clues, curriculum fit, difficulty calibration, and outdated facts.
              Items without deterministic proof or grounded evidence remain marked{' '}
              <strong className="text-slate-800 dark:text-slate-200">Unestablished</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleRunAiFactCheck()}
              disabled={isAiRunning || currentWorkingItems.length === 0}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              {isAiRunning ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Fact-Checking Batch (up to 25)...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Run AI Grounded Fact-Check ({Math.min(25, currentWorkingItems.length)})</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportAuditReport}
              disabled={assessments.length === 0}
              className="px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Audit JSON</span>
            </button>
          </div>
        </div>

        {/* Source & Curriculum Controls */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              Audit Source Dataset
            </label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'sample_bank', label: `Sample QA Bank (${sampleItems.length})` },
                  {
                    id: 'active_quiz',
                    label: activeQuiz
                      ? `Active Quiz (${activeQuizItems.length})`
                      : 'Active Quiz (None)',
                    disabled: !activeQuiz || activeQuizItems.length === 0,
                  },
                  {
                    id: 'saved_quiz',
                    label: `Saved Quizzes (${customQuizzes.length})`,
                    disabled: customQuizzes.length === 0,
                  },
                  { id: 'custom_batch', label: `Custom Batch (${customBatchItems.length})` },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  disabled={'disabled' in src ? src.disabled : false}
                  onClick={() => {
                    setSourceMode(src.id);
                    setSelectedQuestionId('');
                    setIsEditingManual(false);
                    soundFx.playClick();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                    sourceMode === src.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>

            {sourceMode === 'saved_quiz' && customQuizzes.length > 0 && (
              <select
                value={selectedSavedQuizIndex}
                onChange={(e) => {
                  setSelectedSavedQuizIndex(Number(e.target.value));
                  setSelectedQuestionId('');
                }}
                aria-label="Select saved quiz to audit"
                className="w-full mt-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {customQuizzes.map((qz, idx) => (
                  <option key={`${qz.quiz_title}_${idx}`} value={idx}>
                    {qz.quiz_title} ({qz.questions?.length || 0} Qs)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="lg:col-span-3 space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              Curriculum & Difficulty Target
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={targetBoard}
                onChange={(e) => setTargetBoard(e.target.value)}
                aria-label="Target curriculum or exam board"
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {EXAM_BOARD_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <select
                value={targetDifficulty}
                onChange={(e) => setTargetDifficulty(e.target.value as DifficultyTier)}
                aria-label="Target difficulty level"
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {DIFFICULTY_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={enableSearchGrounding}
                onChange={(e) => setEnableSearchGrounding(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Enable Web Search Grounding during AI check</span>
            </label>
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <label
              htmlFor="phase15-learning-objectives"
              className="text-xs font-bold uppercase tracking-wider text-slate-500 block"
            >
              Learning Objectives (one per line)
            </label>
            <textarea
              id="phase15-learning-objectives"
              rows={2}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              placeholder="e.g., Explain cellular respiration and ATP synthesis"
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Save reviewed quiz back to library / authoring when inspecting a quiz */}
        {activeSourceQuizObject && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-600 dark:text-slate-400">
              Inspecting quiz: <strong className="text-slate-900 dark:text-white">{activeSourceQuizObject.quiz_title}</strong>. Approved edits update only your working copy until saved.
            </span>
            <div className="flex items-center gap-2">
              {onSaveReviewedQuiz && (
                <button
                  type="button"
                  onClick={() => {
                    const merged = mergeAuditInputsIntoQuiz(
                      activeSourceQuizObject,
                      currentWorkingItems,
                      assessments
                    );
                    void onSaveReviewedQuiz(merged);
                    setStatusNotice(`Saved reviewed quiz "${merged.quiz_title}" to your library.`);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
                >
                  Save Reviewed Copy to Library
                </button>
              )}
              {onOpenInAuthoring && (
                <button
                  type="button"
                  onClick={() => {
                    const merged = mergeAuditInputsIntoQuiz(
                      activeSourceQuizObject,
                      currentWorkingItems,
                      assessments
                    );
                    onOpenInAuthoring(merged);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap"
                >
                  Open in Authoring Studio
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline AI Error / Status Banners */}
      {aiErrorBanner && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-start justify-between gap-3 text-xs text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="font-bold">AI Fact-Check Unavailable</p>
              <p className="mt-0.5">{aiErrorBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiErrorBanner(null)}
            aria-label="Dismiss error banner"
            className="text-rose-600 hover:text-rose-800 dark:text-rose-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss status notice"
            className="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Card Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Batch Mean Quality</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {batchSummary.averageQualityScore}
            </span>
            <span className="text-xs text-slate-400">/ 100 · {batchSummary.totalQuestions} Qs</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Verification Ledger</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs font-bold tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400">
              {batchSummary.verifiedCount} Verified
            </span>
            <span className="text-rose-600 dark:text-rose-400">
              {batchSummary.refutedCount} Refuted
            </span>
            <span className="text-amber-600 dark:text-amber-400">
              {batchSummary.unestablishedCount} Unestablished
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Psychometric & Content Risks</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs font-bold tabular-nums">
            <span className="text-slate-800 dark:text-slate-200">
              {batchSummary.ambiguousCount} Ambiguous
            </span>
            <span className="text-slate-800 dark:text-slate-200">
              {batchSummary.weakDistractorCount} Distractor Flaws
            </span>
            <span className="text-slate-800 dark:text-slate-200">
              {batchSummary.outdatedRiskCount} Outdated
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Duplicates & Pending Fixes</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs font-bold tabular-nums">
            <span className="text-indigo-600 dark:text-indigo-400">
              {batchSummary.duplicatePairsCount} Duplicate Pairs
            </span>
            <span className="text-slate-700 dark:text-slate-300">
              {batchSummary.pendingSuggestionsCount} Pending Fixes
            </span>
          </div>
        </div>
      </div>

      {/* Studio Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Question quality studio views"
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3"
      >
        {(
          [
            { id: 'inspector', label: 'Quality Inspector & Queue', icon: ShieldCheck },
            {
              id: 'duplicates',
              label: `Duplicate Meaning (${duplicatePairs.length})`,
              icon: Copy,
            },
            {
              id: 'distractors',
              label: `Distractor & Ambiguity Lab (${
                assessments.filter(
                  (a) => a.distractorAnalysis.score < 85 || a.ambiguityAnalysis.isAmbiguous
                ).length
              })`,
              icon: SlidersHorizontal,
            },
            { id: 'batch_input', label: 'Add / Import Batch', icon: Upload },
            {
              id: 'history',
              label: `Verification History (${historyEntries.length})`,
              icon: History,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeStudioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveStudioTab(tab.id);
                soundFx.playClick();
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: QUALITY INSPECTOR & QUEUE */}
      {activeStudioTab === 'inspector' && (
        <div className="space-y-4">
          {/* Filter + Search bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'issues_only', label: 'Flagged Issues' },
                  { id: 'refuted', label: 'Refuted' },
                  { id: 'unestablished', label: 'Unestablished' },
                  { id: 'ambiguous', label: 'Ambiguous' },
                  { id: 'verified', label: 'Verified' },
                ] as const
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setStatusFilter(flt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === flt.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search question, topic, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-64 pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {assessments.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
              <BookOpen className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No questions in this audit dataset yet
              </p>
              <p className="text-xs text-slate-500">
                Switch sources above or add/import questions in the &ldquo;Add / Import Batch&rdquo; tab.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Queue (5 cols) */}
              <div className="lg:col-span-5 space-y-2.5 max-h-[820px] overflow-y-auto pr-1">
                {filteredAssessments.map((a) => {
                  const acc = getAccuracyDisplay(a.accuracyStatus);
                  const isSelected = selectedAssessment?.questionId === a.questionId;
                  return (
                    <button
                      key={a.questionId}
                      type="button"
                      onClick={() => {
                        setSelectedQuestionId(a.questionId);
                        setIsEditingManual(false);
                        setEditDraft(null);
                        soundFx.playClick();
                      }}
                      className={`w-full text-left p-4 rounded-xl border transition-colors space-y-2 ${
                        isSelected
                          ? 'bg-white dark:bg-slate-900 border-indigo-600 ring-1 ring-indigo-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-500 truncate">
                          {a.originalSnapshot.subject || 'General'} · {a.questionId}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap ${acc.className}`}
                        >
                          {acc.shortLabel}
                        </span>
                      </div>

                      <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                        <MathText text={a.originalSnapshot.question} />
                      </div>

                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-slate-500 tabular-nums">
                          {a.findings.length} finding{a.findings.length === 1 ? '' : 's'}
                          {a.suggestedCorrection ? ' · Fix Ready' : ''}
                        </span>
                        <span
                          className={`font-bold tabular-nums ${getGradeColorClass(a.qualityGrade)}`}
                        >
                          Score {a.overallScore}/100 ({a.qualityGrade})
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right 10-Dimension Inspector (7 cols) */}
              <div className="lg:col-span-7">
                {selectedAssessment && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
                    {/* Top Accuracy & Score Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono">{selectedAssessment.questionId}</span>
                          <span>·</span>
                          <span>{selectedAssessment.originalSnapshot.subject || 'General'}</span>
                          <span>·</span>
                          <span>{selectedAssessment.originalSnapshot.topic || 'General'}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                              getAccuracyDisplay(selectedAssessment.accuracyStatus).className
                            }`}
                          >
                            {getAccuracyDisplay(selectedAssessment.accuracyStatus).label}
                          </span>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            Confidence: {selectedAssessment.accuracyConfidencePct}%
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-[11px] font-semibold text-slate-500 uppercase">
                            Quality Score
                          </div>
                          <div
                            className={`text-2xl font-extrabold tabular-nums ${getGradeColorClass(
                              selectedAssessment.qualityGrade
                            )}`}
                          >
                            {selectedAssessment.overallScore}/100{' '}
                            <span className="text-sm">({selectedAssessment.qualityGrade})</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isAiRunning}
                          onClick={() =>
                            handleRunAiFactCheck([selectedAssessment.originalSnapshot])
                          }
                          className="px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors whitespace-nowrap"
                        >
                          Verify This Item
                        </button>
                      </div>
                    </div>

                    {/* Immutable Original Snapshot */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Question Stem & Answer Key
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleOpenManualEditor(selectedAssessment)}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Manually</span>
                        </button>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white leading-relaxed">
                        <MathText text={selectedAssessment.originalSnapshot.question} />
                      </div>

                      {selectedAssessment.originalSnapshot.options &&
                      selectedAssessment.originalSnapshot.options.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedAssessment.originalSnapshot.options.map((opt, idx) => {
                            const isKey =
                              opt.trim().toLowerCase() ===
                              selectedAssessment.originalSnapshot.correctAnswer.trim().toLowerCase();
                            return (
                              <div
                                key={`${idx}_${opt}`}
                                className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                                  isKey
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 font-semibold'
                                    : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <span className="truncate">
                                  <strong className="font-mono mr-1.5">
                                    {String.fromCharCode(65 + idx)}.
                                  </strong>
                                  <MathText text={opt} />
                                </span>
                                {isKey && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600" />}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs">
                          <strong className="text-emerald-800 dark:text-emerald-300">
                            Stated Key Answer:{' '}
                          </strong>
                          <span className="text-slate-800 dark:text-slate-200">
                            {selectedAssessment.originalSnapshot.correctAnswer}
                          </span>
                        </div>
                      )}

                      {selectedAssessment.originalSnapshot.explanation && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-900 dark:text-white">
                            Explanation:{' '}
                          </span>
                          <MathText text={selectedAssessment.originalSnapshot.explanation} />
                        </div>
                      )}
                    </div>

                    {/* Epistemic Evidence & Supporting Citations */}
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                      <div className="font-bold text-slate-800 dark:text-slate-200">
                        Verification Assessment & Evidence
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">
                        {selectedAssessment.accuracySummary}
                      </p>
                      {selectedAssessment.supportingEvidence.length > 0 && (
                        <ul className="space-y-1 text-slate-600 dark:text-slate-400 list-disc pl-4">
                          {selectedAssessment.supportingEvidence.map((ev, i) => {
                            const urlMatch = ev.match(/\((https?:\/\/[^)]+)\)/);
                            return (
                              <li key={i}>
                                <span>{ev}</span>
                                {urlMatch && (
                                  <a
                                    href={urlMatch[1]}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 ml-1.5 text-indigo-600 dark:text-indigo-400 hover:underline"
                                  >
                                    <span>Source</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    {/* 6-Dimension Rubric Breakdown */}
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        6-Dimension Quality Breakdown
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        {(
                          [
                            {
                              label: 'Factual & Answer Accuracy',
                              score:
                                selectedAssessment.dimensionBreakdown.factualAndAnswerAccuracy,
                              max: 25,
                            },
                            {
                              label: 'Clarity & Unambiguity',
                              score: selectedAssessment.dimensionBreakdown.clarityAndUnambiguity,
                              max: 15,
                            },
                            {
                              label: 'Distractor Craft',
                              score: selectedAssessment.dimensionBreakdown.distractorCraft,
                              max: 15,
                            },
                            {
                              label: 'Curriculum & Difficulty Fit',
                              score:
                                selectedAssessment.dimensionBreakdown.curriculumAndDifficultyFit,
                              max: 15,
                            },
                            {
                              label: 'Explanation Pedagogy',
                              score: selectedAssessment.dimensionBreakdown.explanationPedagogy,
                              max: 15,
                            },
                            {
                              label: 'Uniqueness & Timeliness',
                              score:
                                selectedAssessment.dimensionBreakdown.uniquenessAndTimeliness,
                              max: 15,
                            },
                          ] as const
                        ).map((dim) => (
                          <div
                            key={dim.label}
                            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {dim.label}
                              </span>
                              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                                {dim.score}/{dim.max}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-indigo-600 rounded-full"
                                style={{
                                  width: `${Math.round((dim.score / dim.max) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Granular Diagnostics Grid (Difficulty, Curriculum, Explanation, Outdated) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          Difficulty & Bloom&apos;s Validation
                        </div>
                        <div className="text-slate-600 dark:text-slate-400">
                          Declared:{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {selectedAssessment.difficultyValidation.declaredDifficulty}
                          </strong>{' '}
                          · Inferred:{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {selectedAssessment.difficultyValidation.inferredDifficulty}
                          </strong>{' '}
                          (Bloom:{' '}
                          <span className="capitalize">
                            {selectedAssessment.difficultyValidation.inferredBloomsLevel}
                          </span>
                          )
                        </div>
                      </div>

                      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          Curriculum & Timeliness Check
                        </div>
                        <div className="text-slate-600 dark:text-slate-400">
                          Alignment:{' '}
                          <strong
                            className={
                              selectedAssessment.curriculumAlignment.aligned
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            {selectedAssessment.curriculumAlignment.score}/100
                          </strong>{' '}
                          · Outdated Risk:{' '}
                          <strong
                            className={
                              selectedAssessment.outdatedInfo.isPotentiallyOutdated
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {selectedAssessment.outdatedInfo.isPotentiallyOutdated
                              ? `Flagged (${selectedAssessment.outdatedInfo.riskScore}%)`
                              : 'Clear (0%)'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Diagnostic Findings List */}
                    {selectedAssessment.findings.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Audit Findings ({selectedAssessment.findings.length})
                        </h3>
                        <div className="space-y-2">
                          {selectedAssessment.findings.map((f) => (
                            <div
                              key={f.id}
                              className={`p-3 rounded-xl border text-xs space-y-1 ${
                                f.severity === 'critical' || f.severity === 'major'
                                  ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800'
                                  : f.severity === 'minor'
                                  ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800'
                                  : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {f.title}
                                </span>
                                <span className="text-[11px] font-mono text-slate-500 uppercase tabular-nums">
                                  {f.severity} · {f.confidencePct}%
                                </span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-300">{f.detail}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Non-Silent Suggested Correction + Approve / Edit / Reject */}
                    {(selectedAssessment.suggestedCorrection || isEditingManual) && (
                      <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                            {isEditingManual
                              ? 'Manual Review & Correction Editor'
                              : 'Suggested Correction (Requires Your Approval)'}
                          </h3>
                          {selectedAssessment.suggestedCorrection && (
                            <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
                              Confidence {selectedAssessment.suggestedCorrection.confidencePct}%
                            </span>
                          )}
                        </div>

                        {isEditingManual && editDraft ? (
                          <div className="space-y-3 text-xs">
                            <div>
                              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                Question Stem
                              </label>
                              <textarea
                                rows={2}
                                value={editDraft.question}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, question: e.target.value })
                                }
                                className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                  Options (one per line)
                                </label>
                                <textarea
                                  rows={4}
                                  value={editDraft.optionsText}
                                  onChange={(e) =>
                                    setEditDraft({ ...editDraft, optionsText: e.target.value })
                                  }
                                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div className="space-y-2">
                                <div>
                                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                    Verified Answer Key
                                  </label>
                                  <input
                                    type="text"
                                    value={editDraft.correctAnswer}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        correctAnswer: e.target.value,
                                      })
                                    }
                                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                  />
                                </div>
                                <div>
                                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                    Difficulty Tier
                                  </label>
                                  <select
                                    value={editDraft.difficulty}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        difficulty: e.target.value as DifficultyTier,
                                      })
                                    }
                                    className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                  >
                                    {DIFFICULTY_OPTIONS.map((d) => (
                                      <option key={d} value={d}>
                                        {d}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            </div>
                            <div>
                              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                Explanation
                              </label>
                              <textarea
                                rows={2}
                                value={editDraft.explanation}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, explanation: e.target.value })
                                }
                                className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                Reviewer Note (Optional)
                              </label>
                              <input
                                type="text"
                                value={editDraft.reviewerNote}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, reviewerNote: e.target.value })
                                }
                                placeholder="Reason for revision..."
                                className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const opts = editDraft.optionsText
                                    .split('\n')
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  handleDecision(
                                    selectedAssessment,
                                    'edited_and_approved',
                                    {
                                      question: editDraft.question.trim(),
                                      options: opts.length > 0 ? opts : undefined,
                                      correctAnswer: editDraft.correctAnswer.trim(),
                                      explanation: editDraft.explanation.trim(),
                                      difficulty: editDraft.difficulty,
                                    },
                                    editDraft.reviewerNote
                                  );
                                }}
                                className="px-3.5 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                              >
                                Save Edited Correction
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIsEditingManual(false);
                                  setEditDraft(null);
                                }}
                                className="px-3 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          selectedAssessment.suggestedCorrection && (
                            <div className="space-y-3 text-xs">
                              <p className="text-slate-700 dark:text-slate-300">
                                <strong>Rationale: </strong>
                                {selectedAssessment.suggestedCorrection.reason}
                              </p>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                                <div>
                                  <div className="text-[11px] font-bold uppercase text-slate-400">
                                    Original Key / Value
                                  </div>
                                  <div className="mt-1 text-slate-700 dark:text-slate-300 line-through">
                                    {selectedAssessment.suggestedCorrection.patch.correctAnswer
                                      ? `Key: ${selectedAssessment.originalSnapshot.correctAnswer}`
                                      : selectedAssessment.suggestedCorrection.patch.difficulty
                                      ? `Difficulty: ${selectedAssessment.originalSnapshot.difficulty}`
                                      : `Stem: ${selectedAssessment.originalSnapshot.question}`}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                                    Proposed Patch
                                  </div>
                                  <div className="mt-1 font-semibold text-emerald-800 dark:text-emerald-300">
                                    {selectedAssessment.suggestedCorrection.patch.correctAnswer && (
                                      <div>
                                        Key:{' '}
                                        {selectedAssessment.suggestedCorrection.patch.correctAnswer}
                                      </div>
                                    )}
                                    {selectedAssessment.suggestedCorrection.patch.difficulty && (
                                      <div>
                                        Difficulty:{' '}
                                        {selectedAssessment.suggestedCorrection.patch.difficulty}
                                      </div>
                                    )}
                                    {selectedAssessment.suggestedCorrection.patch.question && (
                                      <div>
                                        Stem: {selectedAssessment.suggestedCorrection.patch.question}
                                      </div>
                                    )}
                                    {selectedAssessment.suggestedCorrection.patch.explanation && (
                                      <div className="mt-1 font-normal text-slate-700 dark:text-slate-300">
                                        Explanation:{' '}
                                        {selectedAssessment.suggestedCorrection.patch.explanation}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <input
                                type="text"
                                value={reviewerNote}
                                onChange={(e) => setReviewerNote(e.target.value)}
                                placeholder="Optional reviewer note for audit log..."
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                              />

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDecision(selectedAssessment, 'approved')
                                  }
                                  className="px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Approve Suggested Fix</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenManualEditor(selectedAssessment)}
                                  className="px-3.5 py-2 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1.5"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit Before Applying</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDecision(selectedAssessment, 'rejected')
                                  }
                                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Reject Suggestion</span>
                                </button>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DUPLICATE MEANING DETECTOR */}
      {activeStudioTab === 'duplicates' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Cross-Batch Duplicate Meaning Detection
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Identifies questions testing the same underlying concept even when phrased with different wording or synonyms.
            </p>
          </div>

          {duplicatePairs.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              No semantic duplicate pairs detected in this dataset.
            </div>
          ) : (
            <div className="space-y-3">
              {duplicatePairs.map(({ key, primary, match }) => (
                <div
                  key={key}
                  className="p-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-amber-900 dark:text-amber-200">
                      Pair: {primary.questionId} &harr; {match.otherQuestionId}
                    </span>
                    <div className="flex items-center gap-3 font-mono font-bold tabular-nums text-amber-800 dark:text-amber-300">
                      <span>Meaning Overlap: {match.meaningSimilarityPct}%</span>
                      <span>Lexical: {match.lexicalSimilarityPct}%</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-bold text-slate-400 mb-1">
                        {primary.questionId}
                      </div>
                      <div className="text-slate-800 dark:text-slate-200">
                        {primary.originalSnapshot.question}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-bold text-slate-400 mb-1">
                        {match.otherQuestionId}
                      </div>
                      <div className="text-slate-800 dark:text-slate-200">
                        {match.otherQuestionPreview}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>{match.reason}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedQuestionId(primary.questionId);
                        setActiveStudioTab('inspector');
                      }}
                      className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Inspect Primary Item &rarr;
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DISTRACTOR & AMBIGUITY LAB */}
      {activeStudioTab === 'distractors' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Distractor Psychometrics & Ambiguity Diagnostics
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Surfaces items with length/precision giveaways, lazy &ldquo;All/None of the above&rdquo; choices,
              equivalent numerical options (multiple correct candidates), or double negatives.
            </p>
          </div>

          <div className="space-y-3">
            {assessments.map((a) => (
              <div
                key={a.questionId}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {a.questionId}: {a.originalSnapshot.question}
                  </span>
                  <div className="flex items-center gap-3 font-mono font-bold tabular-nums">
                    <span
                      className={
                        a.ambiguityAnalysis.isAmbiguous
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      Ambiguity Score: {a.ambiguityAnalysis.score}/100
                    </span>
                    <span
                      className={
                        a.distractorAnalysis.score < 75
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      Distractor Score: {a.distractorAnalysis.score}/100
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  {a.ambiguityAnalysis.multipleCorrectCandidate && (
                    <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-semibold">
                      Multiple Valid Candidates
                    </span>
                  )}
                  {a.distractorAnalysis.hasLengthBiasClue && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold">
                      Length Giveaway Clue
                    </span>
                  )}
                  {a.distractorAnalysis.hasPrecisionBiasClue && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold">
                      Decimal Precision Clue
                    </span>
                  )}
                  {a.distractorAnalysis.hasLazyAllNoneOption && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold">
                      Lazy All/None Distractor
                    </span>
                  )}
                  {!a.ambiguityAnalysis.isAmbiguous && a.distractorAnalysis.score >= 85 && (
                    <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold">
                      Clean Psychometrics
                    </span>
                  )}
                </div>

                {(a.ambiguityAnalysis.reasons.length > 0 ||
                  a.distractorAnalysis.notes.length > 0) && (
                  <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-0.5">
                    {[...a.ambiguityAnalysis.reasons, ...a.distractorAnalysis.notes].map(
                      (note, idx) => (
                        <li key={idx}>{note}</li>
                      )
                    )}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ADD / IMPORT BATCH */}
      {activeStudioTab === 'batch_input' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddSingleToCustomBatch}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Plus className="w-4 h-4 text-indigo-600" />
              <span>Add Individual Question to Audit Batch</span>
            </div>

            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Question Stem *
              </label>
              <textarea
                rows={3}
                required
                value={newForm.question}
                onChange={(e) => setNewForm({ ...newForm, question: e.target.value })}
                placeholder="Enter full question stem..."
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Options (one per line; leave empty for open-response)
              </label>
              <textarea
                rows={4}
                value={newForm.optionsText}
                onChange={(e) => setNewForm({ ...newForm, optionsText: e.target.value })}
                placeholder={'Option A\nOption B\nOption C\nOption D'}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Correct Answer *
                </label>
                <input
                  type="text"
                  required
                  value={newForm.correctAnswer}
                  onChange={(e) => setNewForm({ ...newForm, correctAnswer: e.target.value })}
                  placeholder="Exact answer key"
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Declared Difficulty
                </label>
                <select
                  value={newForm.difficulty}
                  onChange={(e) =>
                    setNewForm({ ...newForm, difficulty: e.target.value as DifficultyTier })
                  }
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {DIFFICULTY_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={newForm.subject}
                  onChange={(e) => setNewForm({ ...newForm, subject: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  Topic
                </label>
                <input
                  type="text"
                  value={newForm.topic}
                  onChange={(e) => setNewForm({ ...newForm, topic: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                Explanation
              </label>
              <textarea
                rows={2}
                value={newForm.explanation}
                onChange={(e) => setNewForm({ ...newForm, explanation: e.target.value })}
                placeholder="Step-by-step rationale..."
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
            >
              Add to Custom Audit Batch & Inspect
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Batch JSON Import (Up to 200 Questions)</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Paste a JSON array of questions or a Quiz Me! JSON object. All 10 quality checks evaluate instantaneously on the entire batch.
            </p>
            <textarea
              rows={11}
              value={jsonImportText}
              onChange={(e) => setJsonImportText(e.target.value)}
              placeholder='[{"question":"Solve 3x = 12","options":["2","4","6","8"],"correctAnswer":"4","explanation":"Dividing both sides by 3 gives x = 4."}]'
              className="w-full p-3 font-mono text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            {importError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                {importError}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleImportJsonBatch}
                disabled={!jsonImportText.trim()}
                className="flex-1 py-2.5 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                Import & Audit Batch
              </button>
              {customBatchItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomBatchItems([]);
                    saveCustomAuditBank([]);
                    setStatusNotice('Cleared custom audit batch.');
                  }}
                  className="px-3.5 py-2.5 rounded-xl font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Clear Custom ({customBatchItems.length})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: VERIFICATION HISTORY LEDGER */}
      {activeStudioTab === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Verification & Revision History
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Immutable audit trail of every approved, edited, rejected, or reverted quality correction.
              </p>
            </div>
          </div>

          {historyEntries.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              No verification changes recorded yet. Approve, edit, or reject a suggested fix to log it here.
            </div>
          ) : (
            <div className="space-y-3">
              {historyEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold uppercase text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                        {entry.decision.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono text-slate-500">{entry.questionId}</span>
                      <span className="text-slate-400">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </div>

                    {(entry.decision === 'approved' || entry.decision === 'edited_and_approved') &&
                      entry.beforeSnapshot && (
                        <button
                          type="button"
                          onClick={() => handleRevertEntry(entry)}
                          className="px-2.5 py-1 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Revert</span>
                        </button>
                      )}
                  </div>

                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {entry.questionPreview}
                  </p>

                  {entry.reviewerNote && (
                    <p className="text-slate-600 dark:text-slate-400">
                      Reviewer Note: {entry.reviewerNote}
                    </p>
                  )}

                  {entry.beforeSnapshot && entry.afterSnapshot && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/60">
                        <span className="font-bold text-slate-500 block">Before:</span>
                        <span>Key: {entry.beforeSnapshot.correctAnswer}</span>
                      </div>
                      <div className="p-2 rounded bg-emerald-50/50 dark:bg-emerald-950/30">
                        <span className="font-bold text-emerald-700 dark:text-emerald-300 block">
                          After:
                        </span>
                        <span>Key: {entry.afterSnapshot.correctAnswer}</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
