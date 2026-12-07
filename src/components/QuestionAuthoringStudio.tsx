import React, { useState, useEffect, useMemo, useRef } from 'react';
import { apiFetch } from '../lib/apiClient';
import {
  Plus,
  Trash2,
  Play,
  CheckCircle2,
  Layers,
  Upload,
  Copy,
  Globe,
  Share2,
  Calculator,
  BookOpen,
  ShieldCheck,
  AlertTriangle,
  Eye,
  Settings,
  CheckSquare,
  CircleDot,
  AlignLeft,
  Type,
  HelpCircle,
  GripVertical,
  Palette,
  Check,
  RotateCcw,
  FileDown,
  Printer,
  Sparkles,
  ArrowRight,
  Send,
  X,
  FileText,
  ArrowUp,
  ArrowDown,
  Wand2,
  FolderOpen,
  ClipboardList,
  BarChart2,
  Bookmark,
  ChevronRight,
  ChevronLeft,
  Lightbulb,
  Clock,
  Timer,
  Volume2,
  Image as ImageIcon,
  Code,
  Sliders,
  Download,
  Shuffle,
  Undo2,
  Redo2,
  Maximize2,
  Star,
  Zap,
  ListOrdered,
  GitCompareArrows,
  ChevronDown,
  ListChecks,
  Sigma,
} from 'lucide-react';
import {
  Question,
  QuizResponse,
  PersonaType,
  DifficultyType,
  QuestionType,
  CreatorQuestionFormat,
  MatchingPair,
} from '../types/quiz';
import { QuestionSubPart } from '../types/academicProfile';
import { soundFx } from '../utils/audio';
import { speechEngine } from '../utils/speech';
import { ShareQuizModal } from './ShareQuizModal';
import { printPaperQuiz } from '../utils/printablePaperQuizExporter';
import {
  CREATOR_QUESTION_FORMAT_CATALOG,
  getFormatMeta,
  resolveQuestionFormat,
  deterministicShuffle,
  formatMatchingSummary,
  formatOrderingSummary,
  formatStructuredSummary,
  buildRatingScaleOptions,
  gradeExtendedQuestion,
} from '../utils/questionFormatHelpers';
import {
  MathText,
  MathEditorModal,
  MathInsertButton,
} from './ui';
import { formatMathToPlainUnicode } from '../utils/mathNotation';
import {
  analyzeQuizMathMigration,
  applyQuizMathMigration,
  revertQuizMathMigration,
  QuizMathMigrationSnapshot,
} from '../utils/mathMigration';
import {
  createUndoRedoHistory,
  pushUndoRedoState,
  undoState,
  redoState,
  type UndoRedoHistory,
} from '../utils/qolWorkspaceState';

const AUTHORING_DRAFT_STORAGE_KEY = 'quizme_authoring_draft_v1';

export interface ExtendedFormQuestion extends Question {
  required?: boolean;
  sectionId?: number;
  sectionTitle?: string;
  selectedCorrectOptions?: string[]; // for multi-select checkboxes
  imageUrl?: string;
  imageCaption?: string;
  codeSnippet?: string;
  codeLanguage?: string;
  ratingMin?: number;
  ratingMax?: number;
  ratingLowLabel?: string;
  ratingHighLabel?: string;
  bloomLevel?: 'Remember' | 'Understand' | 'Apply' | 'Analyze';
}

export type FormThemeColor = 'purple' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan';

interface QuestionAuthoringStudioProps {
  persona: PersonaType;
  onLaunchAssessment: (quiz: QuizResponse) => void;
  onSaveToLibrary?: (quiz: QuizResponse) => void;
  initialQuiz?: QuizResponse | null;
  onOpenUploadQuiz?: () => void;
}

export const QuestionAuthoringStudio: React.FC<QuestionAuthoringStudioProps> = ({
  persona,
  onLaunchAssessment,
  onSaveToLibrary,
  initialQuiz,
  onOpenUploadQuiz,
}) => {
  // Navigation Tabs: Questions (Editor) | Responses & Diagnostics | Settings | Preview (Live Form) | Superpowers (50-feature guide)
  const [activeTab, setActiveTab] = useState<'questions' | 'diagnostics' | 'settings' | 'preview' | 'features'>('questions');

  // Google Forms Theme Accent
  const [formTheme, setFormTheme] = useState<FormThemeColor>('purple');
  const [showThemePicker, setShowThemePicker] = useState(false);

  // Form Metadata
  const [quizTitle, setQuizTitle] = useState('Biology: Cellular Respiration & Energy');
  const [quizDescription, setQuizDescription] = useState('Standard assessment on mitochondria, ATP synthesis, and metabolic pathways.');
  const [topicSubject, setTopicSubject] = useState('Cell Biology');
  const [difficulty, setDifficulty] = useState<DifficultyType>('Intermediate');

  // ==============================================================
  // TIMED MODE CONFIGURATION (Feature 1 - 6)
  // ==============================================================
  const [timedModeEnabled, setTimedModeEnabled] = useState<boolean>(false);
  const [timerType, setTimerType] = useState<'total' | 'per_question'>('total');
  const [perQuestionSeconds, setPerQuestionSeconds] = useState<number>(30); // 15, 30, 45, 60, 90, 120
  const [totalTimeLimitMinutes, setTotalTimeLimitMinutes] = useState<number>(10); // 5, 10, 15, 20, 30, 45, 60
  const [autoSubmitOnExpiry, setAutoSubmitOnExpiry] = useState<boolean>(true);
  const [timeWarningNotice, setTimeWarningNotice] = useState<boolean>(true);

  // Quiz Settings (Google Forms style)
  const [makeQuiz, setMakeQuiz] = useState(true);
  const [releaseGradesImmediately, setReleaseGradesImmediately] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [calculatorEnabled, setCalculatorEnabled] = useState(true);
  const [dictionaryEnabled, setDictionaryEnabled] = useState(true);

  // Active / Focused Question Card ID
  const [activeQuestionId, setActiveQuestionId] = useState<number>(1);

  // Undo / Deleted Recovery Toast
  const [deletedQuestionUndo, setDeletedQuestionUndo] = useState<ExtendedFormQuestion | null>(null);

  // Modals
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [savedCloudId, setSavedCloudId] = useState<string | undefined>(undefined);
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<string>('All changes saved in drive');
  const [isSaving, setIsSaving] = useState(false);

  // AI Co-Author Modal State
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiPromptTopic, setAiPromptTopic] = useState('');
  const [aiQuestionCount, setAiQuestionCount] = useState<number>(3);
  const [aiDifficulty, setAiDifficulty] = useState<DifficultyType>('Intermediate');
  const [isGeneratingWithAi, setIsGeneratingWithAi] = useState(false);
  const [aiStatusMessage, setAiStatusMessage] = useState<string | null>(null);

  // Bulk Paste Importer Modal State
  const [isBulkPasteOpen, setIsBulkPasteOpen] = useState(false);
  const [bulkPasteText, setBulkPasteText] = useState('');

  // Templates Modal State
  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);

  // Batch Points Setter Modal
  const [isBatchPointsOpen, setIsBatchPointsOpen] = useState(false);

  // Media Attachment Modal
  const [mediaModalQuestionId, setMediaModalQuestionId] = useState<number | null>(null);
  const [mediaImageUrl, setMediaImageUrl] = useState('');
  const [mediaImageCaption, setMediaImageCaption] = useState('');

  // Code Snippet Modal
  const [codeModalQuestionId, setCodeModalQuestionId] = useState<number | null>(null);
  const [codeSnippetText, setCodeSnippetText] = useState('');
  const [codeLanguage, setCodeLanguage] = useState('python');

  // Live Preview Form State (Multi-section pagination)
  const [previewAnswers, setPreviewAnswers] = useState<Record<number, any>>({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);
  const [previewScore, setPreviewScore] = useState<{ score: number; total: number; percentage: number } | null>(null);
  const [previewCurrentSection, setPreviewCurrentSection] = useState<number>(1);
  const [previewTimeRemaining, setPreviewTimeRemaining] = useState<number>(0);

  // Floating "+ Add Question Type" picker popover
  const [isTypePickerOpen, setIsTypePickerOpen] = useState(false);

  // New word-bank chip draft per question
  const [wordBankDrafts, setWordBankDrafts] = useState<Record<number, string>>({});
  // New rubric point draft per question
  const [rubricDrafts, setRubricDrafts] = useState<Record<number, string>>({});

  // Mathematical & Scientific Editor Target
  const [mathEditorTarget, setMathEditorTarget] = useState<{
    questionId: number;
    field: 'question' | 'option' | 'multi_option' | 'correct_answer' | 'explanation';
    optionIdx?: number;
    currentVal: string;
    label: string;
  } | null>(null);
  const [mathMigrationSnapshot, setMathMigrationSnapshot] = useState<QuizMathMigrationSnapshot | null>(null);
  const [mathMigrationToast, setMathMigrationToast] = useState<string | null>(null);

  // Hidden File Input for JSON Import
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Questions List
  const [questions, setQuestions] = useState<ExtendedFormQuestion[]>([
    {
      id: 1,
      type: 'multiple_choice',
      sectionId: 1,
      question: 'What is the primary function of the cell mitochondria?',
      options: [
        'Producing cellular energy in the form of ATP',
        'Synthesizing nuclear DNA sequences',
        'Transporting lipid vesicles across membranes',
        'Filtering toxic metabolic wastes',
      ],
      correct_answer: 'Producing cellular energy in the form of ATP',
      explanation: 'Mitochondria generate the majority of the chemical energy (ATP) through cellular respiration.',
      points: 5,
      required: true,
      bloomLevel: 'Remember',
      gamified_feedback: {
        success_quote: 'Outstanding! The powerhouse concept is foundational.',
        hint: 'Think about ATP production in biochemistry.',
      },
    },
    {
      id: 2,
      type: 'multiple_choice',
      sectionId: 1,
      question: 'Which organelle is responsible for protein synthesis in eukaryotic cells?',
      options: [
        'Ribosomes',
        'Lysosomes',
        'Vacuoles',
        'Golgi Apparatus',
      ],
      correct_answer: 'Ribosomes',
      explanation: 'Ribosomes translate mRNA sequences into polypeptide amino acid chains.',
      points: 5,
      required: true,
      bloomLevel: 'Understand',
      gamified_feedback: {
        success_quote: 'Spot on! Ribosomes translate amino acids.',
        hint: 'Found freely suspended or attached to the rough ER.',
      },
    },
    {
      id: 3,
      type: 'fill_in_blank',
      sectionId: 2,
      question: 'Plant cell walls are predominantly composed of which structural carbohydrate polymer?',
      correct_answer: 'Cellulose',
      explanation: 'Cellulose is a polysaccharide of glucose units providing mechanical tensile rigidity to plant cell walls.',
      points: 5,
      required: false,
      bloomLevel: 'Apply',
      gamified_feedback: {
        success_quote: 'Brilliant precision!',
        hint: 'Starts with the letter C.',
      },
    },
  ]);

  // Undo/Redo stack + Bulk selection state for question editing QoL
  const [questionHistory, setQuestionHistory] = useState<UndoRedoHistory<ExtendedFormQuestion[]>>(() =>
    createUndoRedoHistory(questions)
  );
  const skipHistoryPushRef = useRef<boolean>(false);
  const lastHistoryFingerprintRef = useRef<string>('');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);

  // Restore saved local draft on mount when no initialQuiz is supplied
  useEffect(() => {
    if (initialQuiz) return;
    try {
      const raw = localStorage.getItem(AUTHORING_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
        skipHistoryPushRef.current = true;
        if (parsed.quizTitle) setQuizTitle(parsed.quizTitle);
        if (parsed.quizDescription) setQuizDescription(parsed.quizDescription);
        setQuestions(parsed.questions);
        setQuestionHistory(createUndoRedoHistory(parsed.questions));
        setLastSavedTimestamp('Draft restored automatically');
      }
    } catch {
      // ignore invalid draft
    }
  }, [initialQuiz]);

  // Load initialQuiz if provided
  useEffect(() => {
    if (initialQuiz && initialQuiz.questions && initialQuiz.questions.length > 0) {
      setQuizTitle(initialQuiz.quiz_title || 'Imported Quiz');
      setQuizDescription(initialQuiz.summary || 'Imported into Quiz Forms Builder');
      if (initialQuiz.difficulty) setDifficulty(initialQuiz.difficulty);
      if (initialQuiz.timedMode) {
        setTimedModeEnabled(true);
        if (initialQuiz.timerType) setTimerType(initialQuiz.timerType);
        if (initialQuiz.timeLimitMinutes) setTotalTimeLimitMinutes(initialQuiz.timeLimitMinutes);
        if (initialQuiz.perQuestionSeconds) setPerQuestionSeconds(initialQuiz.perQuestionSeconds);
        if (typeof initialQuiz.autoSubmitOnExpiry === 'boolean') setAutoSubmitOnExpiry(initialQuiz.autoSubmitOnExpiry);
      }
      const mapped = initialQuiz.questions.map((q, idx) => ({
        ...q,
        id: idx + 1,
        sectionId: idx < 3 ? 1 : 2,
        points: q.points || 5,
        required: true,
      }));
      skipHistoryPushRef.current = true;
      setQuestions(mapped);
      setQuestionHistory(createUndoRedoHistory(mapped));
      setActiveQuestionId(1);
    }
  }, [initialQuiz]);

  // Update save timestamp, record bounded undo history, and autosave draft locally
  useEffect(() => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setLastSavedTimestamp(`Autosaved at ${time}`);
    try {
      localStorage.setItem(
        AUTHORING_DRAFT_STORAGE_KEY,
        JSON.stringify({ quizTitle, quizDescription, questions })
      );
    } catch {
      // non-fatal
    }
    const fp = JSON.stringify(questions);
    if (skipHistoryPushRef.current) {
      skipHistoryPushRef.current = false;
      lastHistoryFingerprintRef.current = fp;
      return;
    }
    if (lastHistoryFingerprintRef.current && lastHistoryFingerprintRef.current !== fp) {
      setQuestionHistory((prev) => pushUndoRedoState(prev, questions, 30));
    } else if (!lastHistoryFingerprintRef.current) {
      setQuestionHistory(createUndoRedoHistory(questions));
    }
    lastHistoryFingerprintRef.current = fp;
  }, [questions, quizTitle, quizDescription, timedModeEnabled, timerType, totalTimeLimitMinutes, perQuestionSeconds]);

  const handleGlobalStudioUndo = () => {
    if (questionHistory.past.length === 0) return;
    soundFx.playClick();
    const prev = undoState(questionHistory);
    skipHistoryPushRef.current = true;
    setQuestionHistory(prev);
    setQuestions(prev.present);
  };

  const handleGlobalStudioRedo = () => {
    if (questionHistory.future.length === 0) return;
    soundFx.playClick();
    const next = redoState(questionHistory);
    skipHistoryPushRef.current = true;
    setQuestionHistory(next);
    setQuestions(next.present);
  };

  const handleBulkDeleteSelectedQuestions = () => {
    if (selectedQuestionIds.length === 0) return;
    const remaining = questions.filter((q) => !selectedQuestionIds.includes(q.id));
    if (remaining.length === 0) return; // keep at least 1 question
    soundFx.playClick();
    setQuestions(remaining);
    setSelectedQuestionIds([]);
    setActiveQuestionId(remaining[0].id);
  };

  // Total Points Calculation
  const totalPoints = useMemo(() => {
    return questions.reduce((sum, q) => sum + (q.points || 0), 0);
  }, [questions]);

  // Sections List
  const sections = useMemo(() => {
    const sectionIds = Array.from(new Set<number>(questions.map((q) => q.sectionId || 1))).sort((a: number, b: number) => a - b);
    return sectionIds.map((id) => ({
      id,
      title: id === 1 ? 'Part 1: Foundational Multiple Choice' : `Part ${id}: Application & Written Response`,
      questions: questions.filter((q) => (q.sectionId || 1) === id),
    }));
  }, [questions]);

  // Color Theme definitions
  const themeStyles = useMemo(() => {
    switch (formTheme) {
      case 'purple':
        return {
          banner: 'bg-purple-700',
          accent: 'text-purple-600 dark:text-purple-400',
          borderActive: 'border-purple-500 ring-2 ring-purple-500/15',
          ring: 'ring-purple-500',
          badge: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300',
          buttonPrimary: 'bg-purple-700 hover:bg-purple-800 text-white',
        };
      case 'indigo':
        return {
          banner: 'bg-indigo-600',
          accent: 'text-indigo-600 dark:text-indigo-400',
          borderActive: 'border-indigo-500 ring-2 ring-indigo-500/15',
          ring: 'ring-indigo-500',
          badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
          buttonPrimary: 'bg-indigo-600 hover:bg-indigo-700 text-white',
        };
      case 'emerald':
        return {
          banner: 'bg-emerald-600',
          accent: 'text-emerald-600 dark:text-emerald-400',
          borderActive: 'border-emerald-500 ring-2 ring-emerald-500/15',
          ring: 'ring-emerald-500',
          badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
          buttonPrimary: 'bg-emerald-600 hover:bg-emerald-700 text-white',
        };
      case 'amber':
        return {
          banner: 'bg-amber-500',
          accent: 'text-amber-600 dark:text-amber-400',
          borderActive: 'border-amber-500 ring-2 ring-amber-500/15',
          ring: 'ring-amber-500',
          badge: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
          buttonPrimary: 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold',
        };
      case 'rose':
        return {
          banner: 'bg-rose-600',
          accent: 'text-rose-600 dark:text-rose-400',
          borderActive: 'border-rose-500 ring-2 ring-rose-500/15',
          ring: 'ring-rose-500',
          badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
          buttonPrimary: 'bg-rose-600 hover:bg-rose-700 text-white',
        };
      case 'cyan':
        return {
          banner: 'bg-cyan-600',
          accent: 'text-cyan-600 dark:text-cyan-400',
          borderActive: 'border-cyan-500 ring-2 ring-cyan-500/15',
          ring: 'ring-cyan-500',
          badge: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300',
          buttonPrimary: 'bg-cyan-600 hover:bg-cyan-700 text-white',
        };
    }
  }, [formTheme]);

  // Build format-specific defaults when creating or switching question formats
  const buildQuestionPatchForFormat = (
    format: CreatorQuestionFormat,
    existing?: Partial<ExtendedFormQuestion>
  ): Partial<ExtendedFormQuestion> => {
    const meta = getFormatMeta(format);
    const base: Partial<ExtendedFormQuestion> = {
      type: meta.legacyType,
      authoring_format: format,
      question_style: meta.questionStyle,
    };

    switch (format) {
      case 'multiple_choice':
      case 'dropdown': {
        const opts =
          existing?.options && existing.options.length >= 2 && existing.options[0] !== 'True'
            ? existing.options
            : ['Option 1', 'Option 2', 'Option 3', 'Option 4'];
        return {
          ...base,
          options: opts,
          correct_answer: opts.includes(existing?.correct_answer || '')
            ? existing!.correct_answer!
            : opts[0],
          correct_answers: undefined,
          selectedCorrectOptions: undefined,
        };
      }
      case 'multi_select': {
        const opts =
          existing?.options && existing.options.length >= 2
            ? existing.options
            : ['Choice A (Correct)', 'Choice B (Correct)', 'Choice C', 'Choice D'];
        const selected =
          existing?.correct_answers && existing.correct_answers.length > 0
            ? existing.correct_answers
            : existing?.selectedCorrectOptions && existing.selectedCorrectOptions.length > 0
            ? existing.selectedCorrectOptions
            : [opts[0], opts[1] || opts[0]];
        return {
          ...base,
          options: opts,
          correct_answers: selected,
          selectedCorrectOptions: selected,
          correct_answer: selected.join(', '),
        };
      }
      case 'true_false': {
        const currentIsFalse = (existing?.correct_answer || '').trim().toLowerCase() === 'false';
        return {
          ...base,
          options: ['True', 'False'],
          correct_answer: currentIsFalse ? 'False' : 'True',
          correct_answers: undefined,
          selectedCorrectOptions: undefined,
        };
      }
      case 'short_answer': {
        return {
          ...base,
          options: undefined,
          blank_context: undefined,
          correct_answer:
            existing?.correct_answer && !existing.correct_answer.startsWith('Option ')
              ? existing.correct_answer
              : 'Key Term',
        };
      }
      case 'fill_in_blank': {
        const keyTerm =
          existing?.correct_answer && !existing.correct_answer.startsWith('Option ')
            ? existing.correct_answer
            : 'mitochondria';
        return {
          ...base,
          options: undefined,
          correct_answer: keyTerm,
          blank_context: existing?.blank_context || {
            prefix: 'Cellular respiration primarily occurs inside the',
            suffix: 'of eukaryotic cells.',
            word_bank: [keyTerm, 'ribosome', 'lysosome', 'chloroplast'],
          },
        };
      }
      case 'long_answer': {
        return {
          ...base,
          options: undefined,
          correct_answer:
            existing?.correct_answer || 'Provide a clear step-by-step explanation with supporting evidence.',
          rubric:
            existing?.rubric && existing.rubric.length > 0
              ? existing.rubric
              : ['Defines the primary mechanism', 'Explains cause and effect clearly', 'Cites an accurate example'],
        };
      }
      case 'mathematical': {
        return {
          ...base,
          options: undefined,
          correct_answer:
            existing?.correct_answer && !existing.correct_answer.startsWith('Option ')
              ? existing.correct_answer
              : '42',
        };
      }
      case 'code_challenge': {
        const opts =
          existing?.options && existing.options.length >= 2
            ? existing.options
            : ['16', '32', '64', 'Error'];
        return {
          ...base,
          codeLanguage: existing?.codeLanguage || existing?.language || 'python',
          language: existing?.codeLanguage || existing?.language || 'python',
          codeSnippet:
            existing?.codeSnippet ||
            existing?.code_snippet ||
            'def energy_yield(moles):\n    return moles * 32\n\nprint(energy_yield(2))',
          code_snippet:
            existing?.codeSnippet ||
            existing?.code_snippet ||
            'def energy_yield(moles):\n    return moles * 32\n\nprint(energy_yield(2))',
          options: opts,
          correct_answer: opts.includes(existing?.correct_answer || '') ? existing!.correct_answer! : '64',
        };
      }
      case 'diagram_interpretation': {
        const opts =
          existing?.options && existing.options.length >= 2
            ? existing.options
            : ['Inner Membrane (Cristae)', 'Outer Membrane', 'Cytoplasm', 'Nucleolus'];
        return {
          ...base,
          imageUrl:
            existing?.imageUrl ||
            existing?.image_url ||
            'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/Animal_mitochondrion_diagram_en.svg/640px-Animal_mitochondrion_diagram_en.svg.png',
          image_url:
            existing?.imageUrl ||
            existing?.image_url ||
            'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/Animal_mitochondrion_diagram_en.svg/640px-Animal_mitochondrion_diagram_en.svg.png',
          imageCaption: existing?.imageCaption || existing?.image_caption || 'Labeled anatomical structure diagram',
          image_caption: existing?.imageCaption || existing?.image_caption || 'Labeled anatomical structure diagram',
          options: opts,
          correct_answer: opts.includes(existing?.correct_answer || '') ? existing!.correct_answer! : opts[0],
        };
      }
      case 'matching': {
        const pairs: MatchingPair[] =
          existing?.matching_pairs && existing.matching_pairs.length >= 2
            ? existing.matching_pairs
            : [
                { id: 'p1', left: 'Mitochondria', right: 'ATP energy production' },
                { id: 'p2', left: 'Ribosome', right: 'Protein synthesis' },
                { id: 'p3', left: 'Chloroplast', right: 'Photosynthesis' },
              ];
        return {
          ...base,
          options: undefined,
          matching_pairs: pairs,
          correct_answer: formatMatchingSummary(pairs),
        };
      }
      case 'ordering': {
        const seq =
          existing?.sequence_items && existing.sequence_items.length >= 2
            ? existing.sequence_items
            : [
                'Glycolysis splits glucose in the cytoplasm',
                'Pyruvate enters the mitochondrial matrix',
                'Krebs cycle generates NADH & FADH2',
                'Electron transport chain synthesizes ATP',
              ];
        return {
          ...base,
          options: undefined,
          sequence_items: seq,
          correct_answer: formatOrderingSummary(seq),
        };
      }
      case 'rating_scale': {
        const min = existing?.rating_scale?.min ?? existing?.ratingMin ?? 1;
        const max = existing?.rating_scale?.max ?? existing?.ratingMax ?? 5;
        const lowLabel = existing?.rating_scale?.lowLabel ?? existing?.ratingLowLabel ?? 'Needs Practice';
        const highLabel = existing?.rating_scale?.highLabel ?? existing?.ratingHighLabel ?? 'Mastered';
        const targetValue = existing?.rating_scale?.targetValue;
        return {
          ...base,
          options: undefined,
          ratingMin: min,
          ratingMax: max,
          ratingLowLabel: lowLabel,
          ratingHighLabel: highLabel,
          rating_scale: { min, max, lowLabel, highLabel, targetValue },
          correct_answer: typeof targetValue === 'number' ? String(targetValue) : 'Self-assessment',
        };
      }
      case 'structured': {
        const parts: QuestionSubPart[] =
          existing?.sub_parts && existing.sub_parts.length > 0
            ? existing.sub_parts
            : [
                { label: '(a)', prompt: 'State the primary law or definition.', marks: 2, expectedAnswer: 'Conservation of energy' },
                { label: '(b)', prompt: 'Calculate the resulting output or explain why.', marks: 3, expectedAnswer: '32 ATP' },
              ];
        const totalMarks = parts.reduce((acc, p) => acc + (p.marks || 1), 0);
        return {
          ...base,
          options: undefined,
          sub_parts: parts,
          points: totalMarks,
          correct_answer: formatStructuredSummary(parts),
        };
      }
    }
  };

  // Question Management Actions
  const handleAddQuestion = (
    formatOrType: CreatorQuestionFormat | QuestionType = 'multiple_choice',
    targetSectionId?: number
  ) => {
    soundFx.playClick();
    setIsTypePickerOpen(false);
    const newId = (questions[questions.length - 1]?.id || 0) + 1;
    const format: CreatorQuestionFormat =
      formatOrType === 'open_explanation'
        ? 'long_answer'
        : formatOrType === 'code_media_challenge'
        ? 'code_challenge'
        : (formatOrType as CreatorQuestionFormat);
    const meta = getFormatMeta(format);
    const currentSection = targetSectionId || questions.find((q) => q.id === activeQuestionId)?.sectionId || 1;

    const defaultStemByFormat: Partial<Record<CreatorQuestionFormat, string>> = {
      true_false: `True or False: Statement #${newId}`,
      multi_select: `Select all statements that accurately apply (#${newId}):`,
      fill_in_blank: `Complete the statement using the missing term (#${newId}):`,
      mathematical: `Solve the following expression or equation (#${newId}):`,
      code_challenge: `What output is produced by the following code snippet?`,
      diagram_interpretation: `Examine the diagram below and identify the highlighted structure:`,
      matching: `Match each concept on the left with its correct description:`,
      ordering: `Arrange the following steps in the correct sequence from first to last:`,
      rating_scale: `Rate your confidence or agreement on the scale below:`,
      structured: `Answer all parts (a)–(b) of this structured exam question:`,
    };

    const patch = buildQuestionPatchForFormat(format);

    const newQ: ExtendedFormQuestion = {
      id: newId,
      sectionId: currentSection,
      type: meta.legacyType,
      authoring_format: format,
      question_style: meta.questionStyle,
      question: defaultStemByFormat[format] || `${meta.shortLabel} Question #${newId}`,
      correct_answer: patch.correct_answer || 'Correct Answer',
      explanation: 'Explanation for correct answer.',
      points: patch.points || 5,
      required: true,
      bloomLevel: 'Understand',
      gamified_feedback: {
        success_quote: 'Great job!',
        hint: 'Review key course material.',
      },
      ...patch,
    };

    setQuestions([...questions, newQ]);
    setActiveQuestionId(newId);
  };

  const handleChangeQuestionFormat = (qId: number, newFormat: CreatorQuestionFormat) => {
    soundFx.playSelect();
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const patch = buildQuestionPatchForFormat(newFormat, q);
        return { ...q, ...patch };
      })
    );
  };

  const handleAddTrueFalse = () => {
    handleAddQuestion('true_false');
  };

  const handleAddLikertScale = () => {
    handleAddQuestion('rating_scale');
  };

  const handleDuplicateQuestion = (qId: number) => {
    soundFx.playClick();
    const index = questions.findIndex((q) => q.id === qId);
    if (index === -1) return;
    const source = questions[index];
    const newId = (questions[questions.length - 1]?.id || 0) + 1;

    const dup: ExtendedFormQuestion = {
      ...source,
      id: newId,
      question: `${source.question} (Copy)`,
      options: source.options ? [...source.options] : undefined,
    };

    const nextList = [...questions];
    nextList.splice(index + 1, 0, dup);
    setQuestions(nextList);
    setActiveQuestionId(newId);
  };

  const handleDeleteQuestion = (qId: number) => {
    if (questions.length <= 1) return;
    soundFx.playClick();
    const targetQ = questions.find((q) => q.id === qId);
    if (targetQ) {
      setDeletedQuestionUndo(targetQ);
    }
    const nextList = questions.filter((q) => q.id !== qId);
    setQuestions(nextList);
    setActiveQuestionId(nextList[0]?.id || 1);
  };

  const handleUndoDelete = () => {
    if (!deletedQuestionUndo) return;
    soundFx.playComplete();
    setQuestions((prev) => [...prev, deletedQuestionUndo]);
    setActiveQuestionId(deletedQuestionUndo.id);
    setDeletedQuestionUndo(null);
  };

  // Reordering: Move Up & Move Down
  const handleMoveQuestion = (qId: number, direction: 'up' | 'down') => {
    soundFx.playClick();
    const index = questions.findIndex((q) => q.id === qId);
    if (index === -1) return;
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === questions.length - 1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const updated = [...questions];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;

    setQuestions(updated);
  };

  const handleUpdateQuestion = (qId: number, patch: Partial<ExtendedFormQuestion>) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, ...patch } : q))
    );
  };

  const handleUpdateOption = (qId: number, optIdx: number, val: string) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const opts = [...(q.options || [])];
        const prevVal = opts[optIdx];
        opts[optIdx] = val;
        const newCorrect = q.correct_answer === prevVal ? val : q.correct_answer;
        return { ...q, options: opts, correct_answer: newCorrect };
      })
    );
  };

  const handleAddOption = (qId: number) => {
    soundFx.playClick();
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const opts = [...(q.options || [])];
        opts.push(`Option ${opts.length + 1}`);
        return { ...q, options: opts };
      })
    );
  };

  const handleDeleteOption = (qId: number, optIdx: number) => {
    soundFx.playClick();
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== qId) return q;
        const opts = (q.options || []).filter((_, idx) => idx !== optIdx);
        let correct = q.correct_answer;
        if (!opts.includes(correct)) {
          correct = opts[0] || '';
        }
        return { ...q, options: opts, correct_answer: correct };
      })
    );
  };

  // Add Section Break
  const handleAddSection = () => {
    soundFx.playClick();
    const highestSectionId = Math.max(...questions.map((q) => q.sectionId || 1), 1);
    const newSectionId = highestSectionId + 1;
    handleAddQuestion('multiple_choice', newSectionId);
  };

  // Batch Points Setter
  const handleBatchSetPoints = (pts: number) => {
    soundFx.playClick();
    setQuestions((prev) => prev.map((q) => ({ ...q, points: pts })));
    setIsBatchPointsOpen(false);
  };

  // TTS Speech Reader for active question stem
  const handleReadQuestionStem = (text: string) => {
    soundFx.playClick();
    speechEngine.speak(text);
  };

  // AI Assistant: Generate Distractors for Active Question
  const handleAiSuggestDistractors = (qId: number) => {
    const q = questions.find((item) => item.id === qId);
    if (!q) return;
    soundFx.playClick();

    const currentCorrect = q.correct_answer || 'Primary mechanism';
    const smartDistractors = [
      `Alternative biological factor often confused with ${currentCorrect.toLowerCase()}`,
      `Secondary compensatory metabolic regulation`,
      `Inhibitory feedback mechanism in cellular homeostasis`,
    ];

    handleUpdateQuestion(qId, {
      options: [currentCorrect, ...smartDistractors],
    });
  };

  // AI Assistant: Auto-Write Pedagogical Explanation
  const handleAiWriteExplanation = (qId: number) => {
    const q = questions.find((item) => item.id === qId);
    if (!q) return;
    soundFx.playClick();

    const generatedExplanation = `The correct answer is "${q.correct_answer}" because it directly addresses the biochemical principles governing ${topicSubject}. Other options represent common misconceptions or unrelated processes.`;
    const generatedHint = `Focus on the exact definition and core function of ${topicSubject} under physiological conditions.`;

    handleUpdateQuestion(qId, {
      explanation: generatedExplanation,
      gamified_feedback: {
        success_quote: 'Outstanding conceptual mastery!',
        hint: generatedHint,
      },
    });
  };

  // AI Co-Author: Generate Full Question Set
  const handleExecuteAiGeneration = async () => {
    if (!aiPromptTopic.trim()) return;
    setIsGeneratingWithAi(true);
    setAiStatusMessage('Connecting to Gemini AI Engine...');

    try {
      const response = await apiFetch('/api/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          topic: aiPromptTopic,
          count: aiQuestionCount,
          difficulty: aiDifficulty,
          persona,
        }),
      });

      if (!response.ok) throw new Error('AI generation endpoint failed');

      const data = await response.json();
      const generatedQuiz: QuizResponse = data.quiz;

      if (generatedQuiz && generatedQuiz.questions && generatedQuiz.questions.length > 0) {
        const startId = (questions[questions.length - 1]?.id || 0) + 1;
        const newQuestions: ExtendedFormQuestion[] = generatedQuiz.questions.map((q, idx) => ({
          ...q,
          id: startId + idx,
          sectionId: 1,
          points: 5,
          required: true,
          bloomLevel: 'Apply',
        }));

        setQuestions((prev) => [...prev, ...newQuestions]);
        setQuizTitle(generatedQuiz.quiz_title || quizTitle);
        if (generatedQuiz.summary) setQuizDescription(generatedQuiz.summary);
        setTopicSubject(aiPromptTopic);
        setIsAiModalOpen(false);
        setAiPromptTopic('');
        soundFx.playComplete();
      } else {
        throw new Error('Empty quiz returned');
      }
    } catch {
      // Offline fallback: generate structured questions
      setAiStatusMessage('Using offline pedagogical engine...');
      const startId = (questions[questions.length - 1]?.id || 0) + 1;
      const offlineBatch: ExtendedFormQuestion[] = [];

      for (let i = 0; i < aiQuestionCount; i++) {
        offlineBatch.push({
          id: startId + i,
          type: 'multiple_choice',
          sectionId: 1,
          question: `In ${aiPromptTopic}, what is key principle #${i + 1}?`,
          options: [
            `Primary governing law of ${aiPromptTopic}`,
            `Secondary empirical constraint`,
            `Inverse equilibrium balancing ratio`,
            `Boundary disturbance factor`,
          ],
          correct_answer: `Primary governing law of ${aiPromptTopic}`,
          explanation: `In ${aiPromptTopic}, first-principles govern this relationship.`,
          points: 5,
          required: true,
          bloomLevel: 'Understand',
          gamified_feedback: {
            success_quote: 'Concept verified!',
            hint: `Review core ${aiPromptTopic} foundational axioms.`,
          },
        });
      }

      setQuestions((prev) => [...prev, ...offlineBatch]);
      setTopicSubject(aiPromptTopic);
      setIsAiModalOpen(false);
      setAiPromptTopic('');
      soundFx.playComplete();
    } finally {
      setIsGeneratingWithAi(false);
      setAiStatusMessage(null);
    }
  };

  // Bulk Text Parser
  const handleExecuteBulkPaste = () => {
    if (!bulkPasteText.trim()) return;
    soundFx.playClick();

    const rawLines = bulkPasteText.split('\n').map((l) => l.trim()).filter(Boolean);
    const parsedQuestions: ExtendedFormQuestion[] = [];
    let currentQ: Partial<ExtendedFormQuestion> | null = null;
    let nextId = (questions[questions.length - 1]?.id || 0) + 1;

    rawLines.forEach((line) => {
      // Detect question start: "1. ", "1) ", "Q1: "
      const qMatch = line.match(/^(\d+[\.\)]|Q\d+:?)\s+(.*)/i);
      if (qMatch) {
        if (currentQ && currentQ.question) {
          parsedQuestions.push({
            id: nextId++,
            type: 'multiple_choice',
            sectionId: 1,
            question: currentQ.question,
            options: currentQ.options || ['Option A', 'Option B'],
            correct_answer: currentQ.correct_answer || currentQ.options?.[0] || 'Option A',
            explanation: currentQ.explanation || 'Review question concept.',
            points: 5,
            required: true,
            bloomLevel: 'Understand',
            gamified_feedback: { success_quote: 'Great job!', hint: 'Review topic.' },
          });
        }
        currentQ = { question: qMatch[2], options: [] };
        return;
      }

      // Detect options: "A) ", "*A) ", "1. ", "[x] "
      const optMatch = line.match(/^(\*|\[x\])?\s*([A-F\d][\.\)]|\-)\s*(.*)/i);
      if (optMatch && currentQ) {
        const isMarkedCorrect = Boolean(optMatch[1]);
        const optText = optMatch[3];
        currentQ.options = currentQ.options || [];
        currentQ.options.push(optText);
        if (isMarkedCorrect || !currentQ.correct_answer) {
          currentQ.correct_answer = optText;
        }
      }
    });

    if (currentQ && currentQ.question) {
      parsedQuestions.push({
        id: nextId++,
        type: 'multiple_choice',
        sectionId: 1,
        question: currentQ.question,
        options: currentQ.options || ['Option A', 'Option B'],
        correct_answer: currentQ.correct_answer || currentQ.options?.[0] || 'Option A',
        explanation: 'Review question concept.',
        points: 5,
        required: true,
        bloomLevel: 'Understand',
        gamified_feedback: { success_quote: 'Great job!', hint: 'Review topic.' },
      });
    }

    if (parsedQuestions.length > 0) {
      setQuestions((prev) => [...prev, ...parsedQuestions]);
      setBulkPasteText('');
      setIsBulkPasteOpen(false);
      soundFx.playComplete();
    }
  };

  // Template Library Selector
  const handleLoadTemplate = (templateType: string) => {
    soundFx.playClick();

    if (templateType === 'physics') {
      setQuizTitle('Physics: Classical Mechanics & Newton’s Laws');
      setQuizDescription('Assessment on gravitational acceleration, inertia, momentum conservation, and vector dynamics.');
      setTopicSubject('Mechanics & Vectors');
      setDifficulty('Intermediate');
      setTimedModeEnabled(true);
      setTimerType('total');
      setTotalTimeLimitMinutes(15);
      setQuestions([
        {
          id: 1,
          type: 'multiple_choice',
          sectionId: 1,
          question: 'What is the SI unit of force?',
          options: ['Newton (N)', 'Joule (J)', 'Watt (W)', 'Pascal (Pa)'],
          correct_answer: 'Newton (N)',
          explanation: 'One Newton is defined as the force required to accelerate one kilogram at one meter per second squared.',
          points: 5,
          required: true,
          bloomLevel: 'Remember',
          gamified_feedback: { success_quote: 'Solid physics grasp!', hint: 'Named after Sir Isaac.' },
        },
        {
          id: 2,
          type: 'multiple_choice',
          sectionId: 1,
          question: 'If net external force acting on an object is zero, what remains constant?',
          options: ['Velocity', 'Acceleration', 'Position', 'Frictional force'],
          correct_answer: 'Velocity',
          explanation: 'According to Newton’s First Law, an object in motion continues at constant velocity unless acted on by an unbalanced net force.',
          points: 5,
          required: true,
          bloomLevel: 'Understand',
          gamified_feedback: { success_quote: 'First Law mastery!', hint: 'Think of inertia.' },
        },
        {
          id: 3,
          type: 'fill_in_blank',
          sectionId: 2,
          question: 'What quantity is the product of an object’s mass and its velocity?',
          correct_answer: 'Momentum',
          explanation: 'Linear momentum p = m * v is a conserved vector quantity in isolated physical systems.',
          points: 5,
          required: true,
          bloomLevel: 'Apply',
          gamified_feedback: { success_quote: 'Momentum locked in!', hint: 'Symbolized by p.' },
        },
      ]);
    } else if (templateType === 'history') {
      setQuizTitle('World History: The Enlightenment & Age of Revolutions');
      setQuizDescription('Philosophical doctrines, social contract theory, and geopolitical transformations of the 18th century.');
      setTopicSubject('World History');
      setDifficulty('Intermediate');
      setTimedModeEnabled(false);
      setQuestions([
        {
          id: 1,
          type: 'multiple_choice',
          sectionId: 1,
          question: 'Which Enlightenment philosopher authored "The Social Contract" advocating general will?',
          options: ['Jean-Jacques Rousseau', 'John Locke', 'Voltaire', 'Baron de Montesquieu'],
          correct_answer: 'Jean-Jacques Rousseau',
          explanation: 'Rousseau argued that legitimate political authority relies on a social contract agreed upon by all citizens.',
          points: 5,
          required: true,
          bloomLevel: 'Remember',
          gamified_feedback: { success_quote: 'Historical insight!', hint: 'French-Swiss philosopher born in Geneva.' },
        },
        {
          id: 2,
          type: 'multiple_choice',
          sectionId: 1,
          question: 'Montesquieu is best known for articulating which constitutional doctrine?',
          options: ['Separation of powers', 'Divine right of kings', 'Universal suffrage', 'Laissez-faire economics'],
          correct_answer: 'Separation of powers',
          explanation: 'Montesquieu’s "The Spirit of the Laws" advocated separating legislative, executive, and judicial powers.',
          points: 5,
          required: true,
          bloomLevel: 'Understand',
          gamified_feedback: { success_quote: 'Constitutional mastery!', hint: 'Divides government into 3 branches.' },
        },
      ]);
    } else if (templateType === 'showcase') {
      setQuizTitle('Multi-Format Interactive Assessment Showcase');
      setQuizDescription('Demonstrates Checkboxes, Fill-in-Blank with Word Bank, Matching Pairs, Ordering, Code, Math, and Structured Multi-Part questions.');
      setTopicSubject('Interdisciplinary STEM');
      setDifficulty('Intermediate');
      setTimedModeEnabled(false);
      setQuestions([
        {
          id: 1,
          type: 'multiple_choice',
          authoring_format: 'multi_select',
          sectionId: 1,
          question: 'Which of the following are prime numbers? (Select all that apply)',
          options: ['2', '9', '13', '15', '17'],
          correct_answers: ['2', '13', '17'],
          selectedCorrectOptions: ['2', '13', '17'],
          correct_answer: '2, 13, 17',
          explanation: '2, 13, and 17 are only divisible by 1 and themselves; 9 = 3×3 and 15 = 3×5.',
          points: 5,
          required: true,
          bloomLevel: 'Remember',
          gamified_feedback: { success_quote: 'Prime precision!', hint: 'Check divisibility by 3.' },
        },
        {
          id: 2,
          type: 'fill_in_blank',
          authoring_format: 'fill_in_blank',
          question_style: 'fill_in_blank',
          sectionId: 1,
          question: 'Complete the statement on chemical bonding:',
          blank_context: {
            prefix: 'A covalent bond forms when two atoms',
            suffix: 'one or more pairs of electrons.',
            word_bank: ['share', 'transfer', 'destroy', 'ionize'],
          },
          correct_answer: 'share',
          explanation: 'Covalent bonds involve shared electron pairs, whereas ionic bonds transfer electrons.',
          points: 5,
          required: true,
          bloomLevel: 'Understand',
          gamified_feedback: { success_quote: 'Chemical clarity!', hint: 'Contrast covalent vs ionic.' },
        },
        {
          id: 3,
          type: 'multiple_choice',
          authoring_format: 'matching',
          sectionId: 1,
          question: 'Match each SI unit to the physical quantity it measures:',
          matching_pairs: [
            { id: 'm1', left: 'Joule (J)', right: 'Energy / Work' },
            { id: 'm2', left: 'Watt (W)', right: 'Power' },
            { id: 'm3', left: 'Pascal (Pa)', right: 'Pressure' },
          ],
          correct_answer: 'Joule (J) → Energy / Work; Watt (W) → Power; Pascal (Pa) → Pressure',
          explanation: '1 Watt = 1 Joule/sec, and 1 Pascal = 1 Newton/m².',
          points: 6,
          required: true,
          bloomLevel: 'Understand',
          gamified_feedback: { success_quote: 'SI units matched!', hint: 'Power is energy per second.' },
        },
        {
          id: 4,
          type: 'multiple_choice',
          authoring_format: 'ordering',
          sectionId: 2,
          question: 'Arrange the stages of mitosis in correct chronological order:',
          sequence_items: ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'],
          correct_answer: '1. Prophase → 2. Metaphase → 3. Anaphase → 4. Telophase',
          explanation: 'Remember PMAT: Prophase, Metaphase, Anaphase, Telophase.',
          points: 5,
          required: true,
          bloomLevel: 'Remember',
          gamified_feedback: { success_quote: 'PMAT mastered!', hint: 'Think of the acronym PMAT.' },
        },
        {
          id: 5,
          type: 'code_media_challenge',
          authoring_format: 'code_challenge',
          sectionId: 2,
          question: 'What value does this Python list comprehension print?',
          codeLanguage: 'python',
          language: 'python',
          codeSnippet: 'nums = [1, 2, 3, 4]\nprint(sum(x * x for x in nums if x % 2 == 0))',
          code_snippet: 'nums = [1, 2, 3, 4]\nprint(sum(x * x for x in nums if x % 2 == 0))',
          options: ['10', '20', '30', '4'],
          correct_answer: '20',
          explanation: 'Even numbers are 2 and 4; 2² + 4² = 4 + 16 = 20.',
          points: 5,
          required: true,
          bloomLevel: 'Apply',
          gamified_feedback: { success_quote: 'Clean code trace!', hint: 'Filter even integers first.' },
        },
        {
          id: 6,
          type: 'fill_in_blank',
          authoring_format: 'mathematical',
          question_style: 'mathematical',
          sectionId: 2,
          question: 'Solve for x: 3x - 7 = 14',
          correct_answer: '7',
          explanation: 'Add 7 to both sides: 3x = 21, then divide by 3 to get x = 7.',
          points: 5,
          required: true,
          bloomLevel: 'Apply',
          gamified_feedback: { success_quote: 'Algebraic accuracy!', hint: 'Isolate 3x first.' },
        },
        {
          id: 7,
          type: 'open_explanation',
          authoring_format: 'structured',
          question_style: 'structured',
          sectionId: 2,
          question: 'A car accelerates uniformly from rest at 4 m/s² for 5 seconds.',
          sub_parts: [
            { label: '(a)', prompt: 'Calculate its final velocity (m/s).', marks: 2, expectedAnswer: '20' },
            { label: '(b)', prompt: 'Calculate the total distance traveled (m).', marks: 3, expectedAnswer: '50' },
          ],
          correct_answer: '(a) 20 | (b) 50',
          explanation: 'v = at = 4×5 = 20 m/s; d = ½at² = ½(4)(25) = 50 m.',
          points: 5,
          required: true,
          bloomLevel: 'Analyze',
          gamified_feedback: { success_quote: 'Kinematics champion!', hint: 'Use v = u + at and s = ut + ½at².' },
        },
      ]);
    }

    setIsTemplatesOpen(false);
  };

  // Export JSON file
  const handleExportJson = () => {
    soundFx.playClick();
    const quizObj = getQuizResponseObject();
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(quizObj, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', `${quizTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_quiz.json`);
    dlAnchor.click();
  };

  // Import JSON file
  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (json && json.questions && Array.isArray(json.questions)) {
          setQuizTitle(json.quiz_title || 'Imported Quiz');
          setQuizDescription(json.summary || '');
          if (json.difficulty) setDifficulty(json.difficulty);
          if (json.timedMode) {
            setTimedModeEnabled(true);
            if (json.timerType) setTimerType(json.timerType);
            if (json.timeLimitMinutes) setTotalTimeLimitMinutes(json.timeLimitMinutes);
            if (json.perQuestionSeconds) setPerQuestionSeconds(json.perQuestionSeconds);
          }
          setQuestions(
            json.questions.map((q: any, idx: number) => ({
              ...q,
              id: idx + 1,
              sectionId: q.sectionId || (idx < 3 ? 1 : 2),
              points: q.points || 5,
              required: true,
            }))
          );
          soundFx.playComplete();
        }
      } catch (err) {
        console.error('Invalid quiz JSON file', err);
      }
    };
    reader.readAsText(file);
  };

  // Convert current form state into QuizResponse for runner & library
  const getQuizResponseObject = (): QuizResponse => ({
    app_name: 'Quiz Me!',
    persona,
    quiz_title: quizTitle || 'Custom Form Quiz',
    summary: quizDescription || 'Created with Google Forms-style Quiz Builder',
    difficulty,
    timedMode: timedModeEnabled,
    timerType: timedModeEnabled ? timerType : undefined,
    timeLimitMinutes: timedModeEnabled && timerType === 'total' ? totalTimeLimitMinutes : undefined,
    perQuestionSeconds: timedModeEnabled && timerType === 'per_question' ? perQuestionSeconds : undefined,
    autoSubmitOnExpiry: timedModeEnabled ? autoSubmitOnExpiry : undefined,
    questions: questions.map((q, idx) => {
      const format = resolveQuestionFormat(q);
      const meta = getFormatMeta(format);
      const hasOptions =
        format === 'multiple_choice' ||
        format === 'multi_select' ||
        format === 'true_false' ||
        format === 'dropdown' ||
        ((format === 'code_challenge' || format === 'diagram_interpretation') &&
          Boolean(q.options && q.options.length > 0));

      return {
        ...q,
        id: idx + 1,
        type: meta.legacyType,
        authoring_format: format,
        question_style: q.question_style || meta.questionStyle,
        options: hasOptions
          ? q.options && q.options.length > 0
            ? q.options
            : format === 'true_false'
            ? ['True', 'False']
            : ['Option 1', 'Option 2']
          : undefined,
        correct_answers:
          format === 'multi_select'
            ? q.correct_answers || q.selectedCorrectOptions || [q.correct_answer]
            : undefined,
        image_url: q.imageUrl || q.image_url || undefined,
        image_caption: q.imageCaption || q.image_caption || undefined,
        code_snippet: q.codeSnippet || q.code_snippet || undefined,
        language: q.codeLanguage || q.language || undefined,
        blank_context: format === 'fill_in_blank' ? q.blank_context : undefined,
        matching_pairs: format === 'matching' ? q.matching_pairs : undefined,
        sequence_items: format === 'ordering' ? q.sequence_items : undefined,
        rating_scale:
          format === 'rating_scale'
            ? q.rating_scale || {
                min: q.ratingMin ?? 1,
                max: q.ratingMax ?? 5,
                lowLabel: q.ratingLowLabel,
                highLabel: q.ratingHighLabel,
              }
            : undefined,
        sub_parts: format === 'structured' ? q.sub_parts : undefined,
        rubric: format === 'long_answer' ? q.rubric : undefined,
        bloom_level: q.bloomLevel || q.bloom_level,
        gamified_feedback: q.gamified_feedback || {
          success_quote: 'Great job!',
          hint: 'Review key concept.',
        },
      };
    }),
    calculatorEnabled,
    dictionaryEnabled,
    study_guide: {
      key_takeaways: questions.map((q) => q.question),
      core_vocabulary: [
        {
          term: topicSubject,
          definition: `Core knowledge area for ${quizTitle}`,
        },
      ],
      recommended_review: 'Review question answer keys and feedback.',
    },
  });

  // Play Quiz in Quiz Runner
  const handlePlayQuiz = () => {
    soundFx.playComplete();
    const finalQuiz = getQuizResponseObject();
    if (onSaveToLibrary) {
      onSaveToLibrary(finalQuiz);
    }
    onLaunchAssessment(finalQuiz);
  };

  // Save to Library
  const handleSaveToLibrary = () => {
    soundFx.playClick();
    setIsSaving(true);
    const finalQuiz = getQuizResponseObject();
    if (onSaveToLibrary) {
      onSaveToLibrary(finalQuiz);
    }
    setTimeout(() => {
      setIsSaving(false);
      setLastSavedTimestamp('All changes saved to library');
    }, 600);
  };

  // Printable Classroom Paper Test
  const handlePrintPaperExam = () => {
    soundFx.playClick();
    printPaperQuiz({
      quiz_title: quizTitle,
      summary: quizDescription,
      difficulty,
      questions: getQuizResponseObject().questions,
    });
  };

  // Live Preview Interactions
  const handleSelectPreviewOption = (qId: number, val: any) => {
    soundFx.playSelect();
    setPreviewAnswers((prev) => ({ ...prev, [qId]: val }));
  };

  const evaluatePreviewQuestion = (q: ExtendedFormQuestion, rawAns: any): boolean => {
    const format = resolveQuestionFormat(q);
    if (format === 'multi_select') {
      return gradeExtendedQuestion(q, {
        multiSelectAnswers: Array.isArray(rawAns) ? rawAns : [],
      }).isCorrect;
    }
    if (format === 'matching') {
      return gradeExtendedQuestion(q, {
        matchingAnswers: rawAns && typeof rawAns === 'object' ? rawAns : {},
      }).isCorrect;
    }
    if (format === 'ordering') {
      const currentSeq = Array.isArray(rawAns)
        ? rawAns
        : deterministicShuffle(q.sequence_items || [], q.id);
      return gradeExtendedQuestion(q, { sequenceOrder: currentSeq }).isCorrect;
    }
    if (format === 'rating_scale') {
      const numVal = typeof rawAns === 'number' ? rawAns : Number(rawAns);
      return gradeExtendedQuestion(q, {
        ratingValue: !isNaN(numVal) && rawAns !== undefined && rawAns !== '' ? numVal : null,
      }).isCorrect;
    }
    if (format === 'structured') {
      return gradeExtendedQuestion(q, {
        structuredPartAnswers: rawAns && typeof rawAns === 'object' ? rawAns : {},
      }).isCorrect;
    }
    if (
      format === 'fill_in_blank' ||
      format === 'short_answer' ||
      format === 'mathematical' ||
      format === 'long_answer' ||
      ((format === 'code_challenge' || format === 'diagram_interpretation') &&
        (!q.options || q.options.length === 0))
    ) {
      return gradeExtendedQuestion(q, { textAnswer: String(rawAns || '') }).isCorrect;
    }
    return gradeExtendedQuestion(q, { selectedOption: String(rawAns || '') }).isCorrect;
  };

  const handlePreviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundFx.playComplete();
    let earned = 0;
    let max = 0;

    questions.forEach((q) => {
      const pts = q.points || 5;
      max += pts;
      const userAns = previewAnswers[q.id];
      if (evaluatePreviewQuestion(q, userAns)) {
        earned += pts;
      }
    });

    setPreviewScore({
      score: earned,
      total: max,
      percentage: max > 0 ? Math.round((earned / max) * 100) : 100,
    });
    setPreviewSubmitted(true);
  };

  const handleResetPreview = () => {
    soundFx.playClick();
    setPreviewAnswers({});
    setPreviewSubmitted(false);
    setPreviewScore(null);
    setPreviewCurrentSection(1);
  };

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-5 pb-10">
      {/* Hidden File Input for JSON import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportJson}
        accept=".json"
        className="hidden"
      />

      {/* Undo Toast Notification */}
      {deletedQuestionUndo && (
        <div
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 p-3.5 rounded-2xl shadow-2xl border-2 animate-slideUp"
          style={{
            backgroundColor: 'var(--qm-card)',
            borderColor: 'var(--qm-primary)',
            color: 'var(--qm-text)',
          }}
        >
          <span className="text-xs font-bold">Question removed</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="px-2.5 py-1 bg-amber-400 text-slate-950 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1 hover:bg-amber-300 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Top Studio Navigation Bar */}
      <div
        className="rounded-2xl border p-4 shadow-2xs space-y-3"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${themeStyles.banner} flex items-center justify-center text-white shadow-xs shrink-0`}>
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold truncate max-w-[280px] sm:max-w-md" style={{ color: 'var(--qm-text)' }}>
                  {quizTitle || 'Untitled Quiz'}
                </h1>
                <span
                  className="text-xs px-2 py-0.5 rounded-md border font-semibold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-surface))',
                    borderColor: 'color-mix(in srgb, var(--qm-primary) 30%, var(--qm-border))',
                    color: 'var(--qm-primary-text)',
                  }}
                >
                  Studio
                </span>
                {timedModeEnabled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold tabular-nums">
                    <Clock className="w-3 h-3 text-amber-600" />
                    <span>
                      {timerType === 'total' ? `${totalTimeLimitMinutes}m Total` : `${perQuestionSeconds}s/Q`}
                    </span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-medium" style={{ color: 'var(--qm-text-muted)' }}>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>{isSaving ? 'Saving...' : lastSavedTimestamp}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons — uniform h-9 */}
          <div className="flex items-center gap-2 flex-wrap self-end sm:self-center">
            {/* Undo & Redo Edit History */}
            <button
              type="button"
              onClick={handleGlobalStudioUndo}
              disabled={questionHistory.past.length === 0}
              title="Undo last question edit"
              aria-label="Undo edit"
              className="h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              onClick={handleGlobalStudioRedo}
              disabled={questionHistory.future.length === 0}
              title="Redo question edit"
              aria-label="Redo edit"
              className="h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Redo</span>
            </button>

            {/* Theme Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowThemePicker(!showThemePicker)}
                className="w-9 h-9 flex items-center justify-center rounded-xl border transition-colors cursor-pointer hover:brightness-95"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
                title="Customize Theme Color"
              >
                <Palette className="w-4 h-4" />
              </button>

              {showThemePicker && (
                <div
                  className="absolute right-0 top-full mt-2 p-2 border-2 rounded-2xl shadow-xl z-50 flex gap-2"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                  }}
                >
                  {(['purple', 'indigo', 'emerald', 'amber', 'rose', 'cyan'] as FormThemeColor[]).map((clr) => (
                    <button
                      key={clr}
                      onClick={() => {
                        setFormTheme(clr);
                        setShowThemePicker(false);
                      }}
                      className={`w-6 h-6 rounded-full transition-transform hover:scale-110 ${
                        clr === 'purple'
                          ? 'bg-purple-600'
                          : clr === 'indigo'
                          ? 'bg-indigo-600'
                          : clr === 'emerald'
                          ? 'bg-emerald-600'
                          : clr === 'amber'
                          ? 'bg-amber-500'
                          : clr === 'rose'
                          ? 'bg-rose-600'
                          : 'bg-cyan-600'
                      } ${formTheme === clr ? 'ring-2 ring-current ring-offset-1' : ''}`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Print Classroom Paper Test */}
            <button
              type="button"
              onClick={handlePrintPaperExam}
              className="h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer hover:brightness-95 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title="Print classroom paper test with answer key"
            >
              <Printer className="w-4 h-4" style={{ color: 'var(--qm-primary-text)' }} />
              <span>Print Paper Test</span>
            </button>

            {/* Non-Destructive Math Formatting / Undo */}
            {mathMigrationSnapshot ? (
              <button
                type="button"
                onClick={() => {
                  const reverted = revertQuizMathMigration(getQuizResponseObject(), mathMigrationSnapshot);
                  setQuestions((prev) =>
                    prev.map((pq, i) => ({
                      ...pq,
                      ...(reverted.questions[i] || {}),
                      id: pq.id,
                    }))
                  );
                  setMathMigrationSnapshot(null);
                  setMathMigrationToast('Reverted math formatting to raw snapshot.');
                  setTimeout(() => setMathMigrationToast(null), 2500);
                }}
                className="h-9 px-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Restore raw notation before normalization"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo Math</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const currentQuiz = getQuizResponseObject();
                  const report = analyzeQuizMathMigration(currentQuiz);
                  if (report.confidentChangeCount === 0) {
                    setMathMigrationToast(
                      report.uncertainCount > 0
                        ? `${report.uncertainCount} uncertain expression(s) skipped for manual check.`
                        : 'All expressions already look formatted.'
                    );
                    setTimeout(() => setMathMigrationToast(null), 2500);
                    return;
                  }
                  const { migratedQuiz, snapshot } = applyQuizMathMigration(currentQuiz, { includeUncertain: false });
                  setMathMigrationSnapshot(snapshot);
                  setQuestions((prev) =>
                    prev.map((pq, i) => ({
                      ...pq,
                      ...(migratedQuiz.questions[i] || {}),
                      id: pq.id,
                    }))
                  );
                  setMathMigrationToast(
                    `Formatted ${report.confidentChangeCount} math field(s)${
                      report.uncertainCount > 0 ? ` (${report.uncertainCount} uncertain skipped)` : ''
                    }.`
                  );
                  setTimeout(() => setMathMigrationToast(null), 3500);
                }}
                className="h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer hover:brightness-95 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
                title="Safely format x^2, H2O, <=, sqrt, and units across questions (reversible)"
              >
                <Sigma className="w-4 h-4 text-indigo-500" />
                <span>Format Math</span>
              </button>
            )}

            {/* Save to Library */}
            <button
              type="button"
              onClick={handleSaveToLibrary}
              disabled={isSaving}
              className="h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer hover:brightness-95 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Save</span>
            </button>

            {/* Share Modal */}
            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer hover:brightness-95 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <Share2 className="w-4 h-4 text-sky-500" />
              <span>Share</span>
            </button>

            {/* Play Quiz Now Button */}
            <button
              type="button"
              onClick={handlePlayQuiz}
              className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all hover:brightness-110 active:translate-y-0.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--qm-button)',
                color: 'var(--qm-button-ink)',
              }}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Quiz</span>
            </button>
          </div>
        </div>

        {mathMigrationToast && (
          <div className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
            <Sigma className="w-3.5 h-3.5 shrink-0" />
            <span>{mathMigrationToast}</span>
          </div>
        )}

        {/* 5 Studio Tabs — uniform h-9 */}
        <div className="flex items-center gap-2 border-t pt-3 flex-wrap" style={{ borderColor: 'var(--qm-border)' }}>
          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className="h-9 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center"
            style={
              activeTab === 'questions'
                ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                : { color: 'var(--qm-text-secondary)' }
            }
          >
            Questions ({questions.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className="h-9 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            style={
              activeTab === 'preview'
                ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                : { color: 'var(--qm-text-secondary)' }
            }
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Form</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('diagnostics')}
            className="h-9 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            style={
              activeTab === 'diagnostics'
                ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                : { color: 'var(--qm-text-secondary)' }
            }
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Responses &amp; Diagnostics ({totalPoints} Pts)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="h-9 px-4 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            style={
              activeTab === 'settings'
                ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                : { color: 'var(--qm-text-secondary)' }
            }
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings &amp; Timers</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('features')}
            className={`h-9 px-3 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'features'
                ? 'bg-amber-400 text-slate-950 font-black shadow-xs'
                : 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
            }`}
          >
            <Star className="w-3.5 h-3.5 fill-current" />
            <span>50 Superpowers</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: QUESTIONS EDITOR (Google Forms Style)                    */}
      {/* ============================================================== */}
      {activeTab === 'questions' && (
        <div className="relative space-y-5">
          {/* Form Header Card */}
          <div
            className="rounded-2xl border shadow-2xs overflow-hidden"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className={`h-2 w-full ${themeStyles.banner}`} />

            <div className="p-6 space-y-4">
              <input
                type="text"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="Untitled Quiz"
                className="w-full text-2xl sm:text-3xl font-bold bg-transparent border-b border-transparent focus:outline-none transition-colors pb-1"
                style={{ color: 'var(--qm-text)' }}
              />

              <textarea
                rows={2}
                value={quizDescription}
                onChange={(e) => setQuizDescription(e.target.value)}
                placeholder="Form description & learner instructions..."
                className="w-full text-sm bg-transparent border-b border-transparent focus:outline-none transition-colors resize-none"
                style={{ color: 'var(--qm-text-secondary)' }}
              />

              {/* Tags, Timed Mode Badge & Quick Controls */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t flex-wrap text-xs" style={{ borderColor: 'var(--qm-border)' }}>
                <div className="flex items-center gap-2">
                  <span className="font-bold" style={{ color: 'var(--qm-text-muted)' }}>Subject:</span>
                  <input
                    type="text"
                    value={topicSubject}
                    onChange={(e) => setTopicSubject(e.target.value)}
                    placeholder="Subject topic..."
                    className="h-8 px-2.5 rounded-lg border font-bold text-xs"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-bold" style={{ color: 'var(--qm-text-muted)' }}>Difficulty:</span>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyType)}
                    className="h-8 px-2.5 rounded-lg border font-bold text-xs"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Master">Master</option>
                  </select>
                </div>

                {/* Timed Mode Quick Switch */}
                <div className="flex items-center gap-2 h-8 bg-amber-50 dark:bg-amber-950/40 px-3 rounded-xl border border-amber-200 dark:border-amber-800">
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <label className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300 cursor-pointer">
                    <span>Timed Mode</span>
                    <input
                      type="checkbox"
                      checked={timedModeEnabled}
                      onChange={(e) => setTimedModeEnabled(e.target.checked)}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                  </label>
                  {timedModeEnabled && (
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                      ({timerType === 'total' ? `${totalTimeLimitMinutes}m` : `${perQuestionSeconds}s/Q`})
                    </span>
                  )}
                </div>

                <div className="font-semibold tabular-nums" style={{ color: 'var(--qm-primary-text)' }}>
                  Total: {totalPoints} Pts · {questions.length} Qs · {sections.length} Section{sections.length > 1 ? 's' : ''}
                </div>
              </div>
            </div>
          </div>

          {/* Multi-select Bulk Actions Bar */}
          {selectedQuestionIds.length > 0 && (
            <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-indigo-800 dark:text-indigo-200 tabular-nums">
                {selectedQuestionIds.length} question{selectedQuestionIds.length === 1 ? '' : 's'} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedQuestionIds([])}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  disabled={questions.length - selectedQuestionIds.length < 1}
                  onClick={handleBulkDeleteSelectedQuestions}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
                >
                  Delete Selected ({selectedQuestionIds.length})
                </button>
              </div>
            </div>
          )}

          {/* Vertical Stack of Question Cards */}
          <div className="space-y-4">
            {questions.map((q, idx) => {
              const isActive = q.id === activeQuestionId;
              const isFirst = idx === 0;
              const isLast = idx === questions.length - 1;
              const isBulkChecked = selectedQuestionIds.includes(q.id);

              return (
                <div
                  key={q.id}
                  onClick={() => setActiveQuestionId(q.id)}
                  className="rounded-2xl border transition-colors"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: isActive ? 'var(--qm-primary)' : 'var(--qm-border)',
                    borderWidth: isActive ? '2px' : '1px',
                  }}
                >
                  <div className="p-5 sm:p-6 space-y-4">
                    {/* Top Row: Reordering controls, Question Input & Question Type Selector */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 flex-1 w-full">
                        <input
                          type="checkbox"
                          checked={isBulkChecked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() =>
                            setSelectedQuestionIds((prev) =>
                              prev.includes(q.id)
                                ? prev.filter((id) => id !== q.id)
                                : [...prev, q.id]
                            )
                          }
                          aria-label={`Select question ${idx + 1} for bulk action`}
                          className="w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
                        />
                        {/* Move Up/Down Controls */}
                        <div className="flex flex-col items-center shrink-0">
                          <button
                            type="button"
                            disabled={isFirst}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveQuestion(q.id, 'up');
                            }}
                            className="p-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-white disabled:opacity-20 cursor-pointer"
                            title="Move Question Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-black text-slate-400 dark:text-slate-500">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={isLast}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveQuestion(q.id, 'down');
                            }}
                            className="p-0.5 text-slate-400 hover:text-slate-800 dark:hover:text-white disabled:opacity-20 cursor-pointer"
                            title="Move Question Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={q.question}
                          onChange={(e) =>
                            handleUpdateQuestion(q.id, { question: e.target.value })
                          }
                          placeholder="Question title... (supports x^2, H2O, sqrt(x), $LaTeX$)"
                          className="w-full text-base font-bold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-xl border border-transparent hover:border-slate-300 focus:border-purple-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
                        />

                        <MathInsertButton
                          onClick={(e) => {
                            e.stopPropagation();
                            setMathEditorTarget({
                              questionId: q.id,
                              field: 'question',
                              currentVal: q.question,
                              label: `Question ${idx + 1} Prompt`,
                            });
                          }}
                          title="Insert mathematical formula or scientific symbol"
                        />

                        {/* Read Stem Aloud (TTS Voice Over) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleReadQuestionStem(q.question);
                          }}
                          className="p-2 text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 cursor-pointer"
                          title="Read question prompt with voice synthesis"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Categorized Question Format Dropdown (14 Types) */}
                      <div className="shrink-0 w-full sm:w-auto">
                        <select
                          value={resolveQuestionFormat(q)}
                          onChange={(e) =>
                            handleChangeQuestionFormat(q.id, e.target.value as CreatorQuestionFormat)
                          }
                          aria-label="Question type"
                          className="w-full sm:w-56 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                        >
                          <optgroup label="Choice & Selection">
                            {CREATOR_QUESTION_FORMAT_CATALOG.filter((f) => f.category === 'choice').map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Text & Quantitative">
                            {CREATOR_QUESTION_FORMAT_CATALOG.filter((f) => f.category === 'text').map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Interactive & Applied">
                            {CREATOR_QUESTION_FORMAT_CATALOG.filter((f) => f.category === 'interactive').map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Media & Code">
                            {CREATOR_QUESTION_FORMAT_CATALOG.filter((f) => f.category === 'media').map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </div>
                    </div>

                    {/* Image / Diagram Banner if attached (for non-diagram types with optional image) */}
                    {resolveQuestionFormat(q) !== 'diagram_interpretation' && (q.imageUrl || q.image_url) && (
                      <div className="pl-6 space-y-1">
                        <img
                          src={q.imageUrl || q.image_url || ''}
                          alt={q.imageCaption || q.image_caption || 'Question Diagram'}
                          className="max-h-48 rounded-xl border border-slate-200 dark:border-slate-700 object-cover"
                        />
                        {(q.imageCaption || q.image_caption) && (
                          <div className="text-[11px] text-slate-500 italic">{q.imageCaption || q.image_caption}</div>
                        )}
                      </div>
                    )}

                    {/* Code Snippet Block if attached (for non-code_challenge types with optional code) */}
                    {resolveQuestionFormat(q) !== 'code_challenge' && (q.codeSnippet || q.code_snippet) && (
                      <div className="pl-6">
                        <div className="p-3 rounded-xl bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto border border-slate-800">
                          <div className="text-[10px] text-slate-500 uppercase pb-1 font-bold">
                            {q.codeLanguage || q.language || 'Code Block'}
                          </div>
                          <pre>{q.codeSnippet || q.code_snippet}</pre>
                        </div>
                      </div>
                    )}

                    {/* FORMAT-SPECIFIC INLINE EDITORS */}
                    {(() => {
                      const fmt = resolveQuestionFormat(q);

                      // 1. Multiple Choice / Dropdown
                      if (fmt === 'multiple_choice' || fmt === 'dropdown') {
                        return (
                          <div className="space-y-2.5 pl-6">
                            {fmt === 'dropdown' && (
                              <div className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 px-3 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 inline-flex items-center gap-1.5">
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>Rendered as a compact Dropdown menu for test-takers</span>
                              </div>
                            )}
                            {(q.options || []).map((opt, optIdx) => {
                              const isCorrect = q.correct_answer === opt;
                              return (
                                <div
                                  key={optIdx}
                                  className={`flex items-center gap-3 p-2 rounded-xl border transition-all ${
                                    isCorrect
                                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      soundFx.playSelect();
                                      handleUpdateQuestion(q.id, { correct_answer: opt });
                                    }}
                                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black transition-colors shrink-0 cursor-pointer ${
                                      isCorrect
                                        ? 'bg-emerald-600 text-white'
                                        : 'border-2 border-slate-300 dark:border-slate-600 hover:border-emerald-500 text-slate-400'
                                    }`}
                                    title={isCorrect ? 'Correct Answer' : 'Click to mark as correct answer'}
                                  >
                                    {isCorrect ? '✓' : ''}
                                  </button>

                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => handleUpdateOption(q.id, optIdx, e.target.value)}
                                    placeholder={`Option ${optIdx + 1}`}
                                    className="flex-1 bg-transparent border-none text-sm text-slate-900 dark:text-white font-medium focus:outline-none"
                                  />

                                  <MathInsertButton
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMathEditorTarget({
                                        questionId: q.id,
                                        field: 'option',
                                        optionIdx: optIdx,
                                        currentVal: opt,
                                        label: `Q${idx + 1} Option ${optIdx + 1}`,
                                      });
                                    }}
                                  />

                                  {isCorrect && (
                                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900 px-2 py-0.5 rounded">
                                      Correct Key
                                    </span>
                                  )}

                                  {(q.options?.length || 0) > 2 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteOption(q.id, optIdx);
                                      }}
                                      className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"
                                      title="Delete option"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}

                            <div className="pt-1 flex items-center gap-4 flex-wrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddOption(q.id);
                                }}
                                className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add option</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAiSuggestDistractors(q.id);
                                }}
                                className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Wand2 className="w-3.5 h-3.5" />
                                <span>AI Suggest Distractors</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMediaModalQuestionId(q.id);
                                  setMediaImageUrl(q.imageUrl || q.image_url || '');
                                  setMediaImageCaption(q.imageCaption || q.image_caption || '');
                                }}
                                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>Attach Image</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCodeModalQuestionId(q.id);
                                  setCodeSnippetText(q.codeSnippet || q.code_snippet || '');
                                  setCodeLanguage(q.codeLanguage || q.language || 'python');
                                }}
                                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Code className="w-3.5 h-3.5" />
                                <span>Attach Code</span>
                              </button>
                            </div>
                          </div>
                        );
                      }

                      // 2. Checkboxes (Multi-Select)
                      if (fmt === 'multi_select') {
                        const selectedSet = new Set<string>(
                          q.correct_answers || q.selectedCorrectOptions || (q.correct_answer ? [q.correct_answer] : [])
                        );
                        const toggleMultiCorrect = (opt: string) => {
                          soundFx.playSelect();
                          const next = new Set(selectedSet);
                          if (next.has(opt)) {
                            if (next.size > 1) next.delete(opt);
                          } else {
                            next.add(opt);
                          }
                          const arr = Array.from(next);
                          handleUpdateQuestion(q.id, {
                            correct_answers: arr,
                            selectedCorrectOptions: arr,
                            correct_answer: arr.join(', '),
                          });
                        };

                        return (
                          <div className="space-y-2.5 pl-6">
                            <div className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 inline-flex items-center gap-1.5">
                              <ListChecks className="w-3.5 h-3.5" />
                              <span>Check all options that should be marked correct ({selectedSet.size} selected)</span>
                            </div>
                            {(q.options || []).map((opt, optIdx) => {
                              const isCorrect = selectedSet.has(opt);
                              return (
                                <div
                                  key={optIdx}
                                  className={`flex items-center gap-3 p-2 rounded-xl border transition-all ${
                                    isCorrect
                                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleMultiCorrect(opt);
                                    }}
                                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black transition-colors shrink-0 cursor-pointer ${
                                      isCorrect
                                        ? 'bg-emerald-600 text-white'
                                        : 'border-2 border-slate-300 dark:border-slate-600 hover:border-emerald-500 text-slate-400'
                                    }`}
                                  >
                                    {isCorrect ? '✓' : ''}
                                  </button>

                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const newVal = e.target.value;
                                      const opts = [...(q.options || [])];
                                      const oldVal = opts[optIdx];
                                      opts[optIdx] = newVal;
                                      const nextSelected = Array.from(selectedSet).map((s) =>
                                        s === oldVal ? newVal : s
                                      );
                                      handleUpdateQuestion(q.id, {
                                        options: opts,
                                        correct_answers: nextSelected,
                                        selectedCorrectOptions: nextSelected,
                                        correct_answer: nextSelected.join(', '),
                                      });
                                    }}
                                    placeholder={`Choice ${optIdx + 1}`}
                                    className="flex-1 bg-transparent border-none text-sm text-slate-900 dark:text-white font-medium focus:outline-none"
                                  />

                                  {isCorrect && (
                                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900 px-2 py-0.5 rounded">
                                      Required Pick
                                    </span>
                                  )}

                                  {(q.options?.length || 0) > 2 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const opts = (q.options || []).filter((_, i) => i !== optIdx);
                                        const nextSelected = Array.from(selectedSet).filter((s) =>
                                          opts.includes(s)
                                        );
                                        const finalSelected = nextSelected.length > 0 ? nextSelected : [opts[0]];
                                        handleUpdateQuestion(q.id, {
                                          options: opts,
                                          correct_answers: finalSelected,
                                          selectedCorrectOptions: finalSelected,
                                          correct_answer: finalSelected.join(', '),
                                        });
                                      }}
                                      className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddOption(q.id);
                              }}
                              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add checkbox option</span>
                            </button>
                          </div>
                        );
                      }

                      // 3. True / False
                      if (fmt === 'true_false') {
                        return (
                          <div className="pl-6 grid grid-cols-2 gap-3 max-w-md">
                            {['True', 'False'].map((choice) => {
                              const isCorrect = q.correct_answer.trim().toLowerCase() === choice.toLowerCase();
                              return (
                                <button
                                  key={choice}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    soundFx.playSelect();
                                    handleUpdateQuestion(q.id, {
                                      options: ['True', 'False'],
                                      correct_answer: choice,
                                    });
                                  }}
                                  className={`p-3 rounded-xl border-2 text-sm font-black flex items-center justify-between transition-all cursor-pointer ${
                                    isCorrect
                                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  <span>{choice}</span>
                                  {isCorrect && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-600 text-white uppercase">
                                      Correct
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      }

                      // 4. Short Answer
                      if (fmt === 'short_answer') {
                        return (
                          <div className="pl-6 space-y-2">
                            <div className="p-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                              Participants type a concise answer (auto-graded case-insensitively).
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-500 shrink-0">Correct Answer:</span>
                              <input
                                type="text"
                                value={q.correct_answer}
                                onChange={(e) =>
                                  handleUpdateQuestion(q.id, { correct_answer: e.target.value })
                                }
                                placeholder="Exact correct answer string..."
                                className="flex-1 p-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                              />
                            </div>
                          </div>
                        );
                      }

                      // 5. Fill in the Blank (+ Word Bank)
                      if (fmt === 'fill_in_blank') {
                        const bc = q.blank_context || { prefix: '', suffix: '', word_bank: [] };
                        const wordBank = bc.word_bank || [];
                        const draftWord = wordBankDrafts[q.id] || '';
                        return (
                          <div className="pl-6 space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Text Before Blank
                                </label>
                                <input
                                  type="text"
                                  value={bc.prefix || ''}
                                  onChange={(e) =>
                                    handleUpdateQuestion(q.id, {
                                      blank_context: { ...bc, prefix: e.target.value },
                                    })
                                  }
                                  placeholder="e.g., Water boils at"
                                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-1">
                                  Missing Answer Key
                                </label>
                                <input
                                  type="text"
                                  value={q.correct_answer}
                                  onChange={(e) =>
                                    handleUpdateQuestion(q.id, { correct_answer: e.target.value })
                                  }
                                  placeholder="Exact blank answer..."
                                  className="w-full p-2 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Text After Blank
                                </label>
                                <input
                                  type="text"
                                  value={bc.suffix || ''}
                                  onChange={(e) =>
                                    handleUpdateQuestion(q.id, {
                                      blank_context: { ...bc, suffix: e.target.value },
                                    })
                                  }
                                  placeholder="e.g., degrees Celsius."
                                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                            </div>

                            {/* Word Bank Builder */}
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                  Optional Word Bank (leave empty for free typing):
                                </span>
                                {wordBank.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUpdateQuestion(q.id, {
                                        blank_context: { ...bc, word_bank: [] },
                                      });
                                    }}
                                    className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                                  >
                                    Clear Word Bank
                                  </button>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {wordBank.map((word, wIdx) => (
                                  <span
                                    key={wIdx}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                      word.trim().toLowerCase() === q.correct_answer.trim().toLowerCase()
                                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-400'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                                    }`}
                                  >
                                    <span>{word}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleUpdateQuestion(q.id, {
                                          blank_context: {
                                            ...bc,
                                            word_bank: wordBank.filter((_, idx) => idx !== wIdx),
                                          },
                                        });
                                      }}
                                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={draftWord}
                                  onChange={(e) =>
                                    setWordBankDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && draftWord.trim()) {
                                      e.preventDefault();
                                      handleUpdateQuestion(q.id, {
                                        blank_context: {
                                          ...bc,
                                          word_bank: [...wordBank, draftWord.trim()],
                                        },
                                      });
                                      setWordBankDrafts((prev) => ({ ...prev, [q.id]: '' }));
                                    }
                                  }}
                                  placeholder="Add word bank chip..."
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!draftWord.trim()) return;
                                    handleUpdateQuestion(q.id, {
                                      blank_context: {
                                        ...bc,
                                        word_bank: [...wordBank, draftWord.trim()],
                                      },
                                    });
                                    setWordBankDrafts((prev) => ({ ...prev, [q.id]: '' }));
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  Add Chip
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      // 6. Long Answer / Paragraph Essay (+ Rubric)
                      if (fmt === 'long_answer') {
                        const rubric = q.rubric || [];
                        const draftRubric = rubricDrafts[q.id] || '';
                        return (
                          <div className="pl-6 space-y-2.5">
                            <textarea
                              rows={2}
                              value={q.correct_answer}
                              onChange={(e) =>
                                handleUpdateQuestion(q.id, { correct_answer: e.target.value })
                              }
                              placeholder="Exemplar model answer..."
                              className="w-full p-2.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-xs text-slate-900 dark:text-white focus:outline-none"
                            />
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                Grading Rubric Criteria ({rubric.length}):
                              </div>
                              <div className="space-y-1">
                                {rubric.map((crit, rIdx) => (
                                  <div key={rIdx} className="flex items-center gap-2 text-xs">
                                    <span className="w-5 h-5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center shrink-0">
                                      {rIdx + 1}
                                    </span>
                                    <input
                                      type="text"
                                      value={crit}
                                      onChange={(e) => {
                                        const next = [...rubric];
                                        next[rIdx] = e.target.value;
                                        handleUpdateQuestion(q.id, { rubric: next });
                                      }}
                                      className="flex-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleUpdateQuestion(q.id, {
                                          rubric: rubric.filter((_, i) => i !== rIdx),
                                        });
                                      }}
                                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={draftRubric}
                                  onChange={(e) =>
                                    setRubricDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                                  }
                                  placeholder="Add rubric criterion..."
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!draftRubric.trim()) return;
                                    handleUpdateQuestion(q.id, {
                                      rubric: [...rubric, draftRubric.trim()],
                                    });
                                    setRubricDrafts((prev) => ({ ...prev, [q.id]: '' }));
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  Add Criterion
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      // 7. Mathematical Problem
                      if (fmt === 'mathematical') {
                        return (
                          <div className="pl-6 space-y-2.5">
                            <div className="p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 text-xs text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
                              <Sigma className="w-4 h-4 shrink-0" />
                              <span>Supports numeric, fraction, decimal &amp; unit equivalence (e.g., 0.5 = 1/2, x = 4 = 4.0).</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-500 shrink-0">Exact Value / Formula:</span>
                              <input
                                type="text"
                                value={q.correct_answer}
                                onChange={(e) =>
                                  handleUpdateQuestion(q.id, { correct_answer: e.target.value })
                                }
                                placeholder="e.g. 42, 3/4, 9.8 m/s^2"
                                className="flex-1 p-2 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30 font-mono text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                              />
                              <MathInsertButton
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMathEditorTarget({
                                    questionId: q.id,
                                    field: 'correct_answer',
                                    currentVal: q.correct_answer,
                                    label: `Q${idx + 1} Exact Mathematical Answer`,
                                  });
                                }}
                                label="Math"
                              />
                            </div>
                          </div>
                        );
                      }

                      // 8. Code Challenge
                      if (fmt === 'code_challenge') {
                        const useMcqOptions = Boolean(q.options && q.options.length > 0);
                        return (
                          <div className="pl-6 space-y-3">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-500">Language:</span>
                                <select
                                  value={q.codeLanguage || q.language || 'python'}
                                  onChange={(e) =>
                                    handleUpdateQuestion(q.id, {
                                      codeLanguage: e.target.value,
                                      language: e.target.value,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                                >
                                  <option value="python">Python</option>
                                  <option value="javascript">JavaScript</option>
                                  <option value="typescript">TypeScript</option>
                                  <option value="java">Java</option>
                                  <option value="cpp">C++</option>
                                  <option value="sql">SQL</option>
                                  <option value="html">HTML / CSS</option>
                                </select>
                              </div>

                              <div className="flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUpdateQuestion(q.id, {
                                      options: useMcqOptions ? undefined : ['Option A', 'Option B', 'Option C', 'Option D'],
                                      correct_answer: useMcqOptions ? (q.correct_answer || 'Output') : 'Option A',
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                                >
                                  {useMcqOptions ? 'Switch to Typed Output' : 'Switch to Multiple Choice'}
                                </button>
                              </div>
                            </div>

                            <textarea
                              rows={4}
                              value={q.codeSnippet ?? q.code_snippet ?? ''}
                              onChange={(e) =>
                                handleUpdateQuestion(q.id, {
                                  codeSnippet: e.target.value,
                                  code_snippet: e.target.value,
                                })
                              }
                              placeholder="Paste or write code snippet..."
                              className="w-full p-3 rounded-xl bg-slate-950 text-emerald-400 font-mono text-xs border border-slate-800 focus:outline-none"
                            />

                            {useMcqOptions ? (
                              <div className="space-y-2">
                                {(q.options || []).map((opt, optIdx) => {
                                  const isCorrect = q.correct_answer === opt;
                                  return (
                                    <div key={optIdx} className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleUpdateQuestion(q.id, { correct_answer: opt });
                                        }}
                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 cursor-pointer ${
                                          isCorrect
                                            ? 'bg-emerald-600 text-white'
                                            : 'border-2 border-slate-300 dark:border-slate-600 text-slate-400'
                                        }`}
                                      >
                                        {isCorrect ? '✓' : ''}
                                      </button>
                                      <input
                                        type="text"
                                        value={opt}
                                        onChange={(e) => handleUpdateOption(q.id, optIdx, e.target.value)}
                                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-white"
                                      />
                                    </div>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAddOption(q.id);
                                  }}
                                  className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add option</span>
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-500">Expected Output:</span>
                                <input
                                  type="text"
                                  value={q.correct_answer}
                                  onChange={(e) =>
                                    handleUpdateQuestion(q.id, { correct_answer: e.target.value })
                                  }
                                  className="flex-1 p-2 rounded-xl border border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30 font-mono text-xs font-bold text-slate-900 dark:text-white"
                                />
                              </div>
                            )}
                          </div>
                        );
                      }

                      // 9. Diagram / Image Interpretation
                      if (fmt === 'diagram_interpretation') {
                        const imgUrl = q.imageUrl ?? q.image_url ?? '';
                        const imgCaption = q.imageCaption ?? q.image_caption ?? '';
                        const useMcqOptions = Boolean(q.options && q.options.length > 0);
                        return (
                          <div className="pl-6 space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={imgUrl}
                                onChange={(e) =>
                                  handleUpdateQuestion(q.id, {
                                    imageUrl: e.target.value,
                                    image_url: e.target.value,
                                  })
                                }
                                placeholder="Image / Diagram URL (https://...)"
                                className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                              />
                              <input
                                type="text"
                                value={imgCaption}
                                onChange={(e) =>
                                  handleUpdateQuestion(q.id, {
                                    imageCaption: e.target.value,
                                    image_caption: e.target.value,
                                  })
                                }
                                placeholder="Diagram caption or figure note..."
                                className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            {imgUrl && (
                              <img
                                src={imgUrl}
                                alt={imgCaption || 'Diagram preview'}
                                className="max-h-44 rounded-xl border border-slate-200 dark:border-slate-700 object-contain bg-slate-950/5"
                              />
                            )}
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-500">
                                Answer Mode: {useMcqOptions ? 'Multiple Choice' : 'Typed Response'}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpdateQuestion(q.id, {
                                    options: useMcqOptions ? undefined : ['Label A', 'Label B', 'Label C', 'Label D'],
                                    correct_answer: useMcqOptions ? (q.correct_answer || 'Answer') : 'Label A',
                                  });
                                }}
                                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                {useMcqOptions ? 'Switch to Typed Answer' : 'Switch to MCQ Options'}
                              </button>
                            </div>
                            {useMcqOptions ? (
                              <div className="space-y-2">
                                {(q.options || []).map((opt, optIdx) => {
                                  const isCorrect = q.correct_answer === opt;
                                  return (
                                    <div key={optIdx} className="flex items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleUpdateQuestion(q.id, { correct_answer: opt });
                                        }}
                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 cursor-pointer ${
                                          isCorrect
                                            ? 'bg-emerald-600 text-white'
                                            : 'border-2 border-slate-300 dark:border-slate-600 text-slate-400'
                                        }`}
                                      >
                                        {isCorrect ? '✓' : ''}
                                      </button>
                                      <input
                                        type="text"
                                        value={opt}
                                        onChange={(e) => handleUpdateOption(q.id, optIdx, e.target.value)}
                                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <input
                                type="text"
                                value={q.correct_answer}
                                onChange={(e) =>
                                  handleUpdateQuestion(q.id, { correct_answer: e.target.value })
                                }
                                placeholder="Exact correct diagram label or interpretation..."
                                className="w-full p-2 rounded-xl border border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30 text-xs font-bold text-slate-900 dark:text-white"
                              />
                            )}
                          </div>
                        );
                      }

                      // 10. Matching Pairs
                      if (fmt === 'matching') {
                        const pairs = q.matching_pairs || [];
                        const updatePairs = (nextPairs: MatchingPair[]) => {
                          handleUpdateQuestion(q.id, {
                            matching_pairs: nextPairs,
                            correct_answer: formatMatchingSummary(nextPairs),
                          });
                        };
                        return (
                          <div className="pl-6 space-y-2.5">
                            <div className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/40 px-3 py-1.5 rounded-lg border border-cyan-200 dark:border-cyan-800 inline-flex items-center gap-1.5">
                              <GitCompareArrows className="w-3.5 h-3.5" />
                              <span>Define matching pairs — right-column items auto-shuffle for test-takers</span>
                            </div>
                            <div className="space-y-2">
                              {pairs.map((pair, pIdx) => (
                                <div key={pair.id} className="flex items-center gap-2">
                                  <span className="text-xs font-black text-slate-400 w-5">{pIdx + 1}.</span>
                                  <input
                                    type="text"
                                    value={pair.left}
                                    onChange={(e) => {
                                      const next = [...pairs];
                                      next[pIdx] = { ...pair, left: e.target.value };
                                      updatePairs(next);
                                    }}
                                    placeholder="Prompt / Term..."
                                    className="flex-1 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                                  />
                                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                                  <input
                                    type="text"
                                    value={pair.right}
                                    onChange={(e) => {
                                      const next = [...pairs];
                                      next[pIdx] = { ...pair, right: e.target.value };
                                      updatePairs(next);
                                    }}
                                    placeholder="Matching definition..."
                                    className="flex-1 p-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 text-xs font-semibold text-slate-900 dark:text-white"
                                  />
                                  {pairs.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        updatePairs(pairs.filter((_, idx) => idx !== pIdx));
                                      }}
                                      className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updatePairs([
                                  ...pairs,
                                  {
                                    id: `p${Date.now()}`,
                                    left: `Term ${pairs.length + 1}`,
                                    right: `Match ${pairs.length + 1}`,
                                  },
                                ]);
                              }}
                              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Matching Pair</span>
                            </button>
                          </div>
                        );
                      }

                      // 11. Ordering / Sequence
                      if (fmt === 'ordering') {
                        const items = q.sequence_items || [];
                        const updateSeq = (nextSeq: string[]) => {
                          handleUpdateQuestion(q.id, {
                            sequence_items: nextSeq,
                            correct_answer: formatOrderingSummary(nextSeq),
                          });
                        };
                        return (
                          <div className="pl-6 space-y-2.5">
                            <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1.5">
                              <ListOrdered className="w-3.5 h-3.5" />
                              <span>Enter steps in the exact CORRECT order (shuffled automatically when played)</span>
                            </div>
                            <div className="space-y-1.5">
                              {items.map((item, sIdx) => (
                                <div key={sIdx} className="flex items-center gap-2">
                                  <span className="w-6 h-6 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-black flex items-center justify-center shrink-0">
                                    {sIdx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={item}
                                    onChange={(e) => {
                                      const next = [...items];
                                      next[sIdx] = e.target.value;
                                      updateSeq(next);
                                    }}
                                    placeholder={`Step ${sIdx + 1}`}
                                    className="flex-1 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    disabled={sIdx === 0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const next = [...items];
                                      [next[sIdx - 1], next[sIdx]] = [next[sIdx], next[sIdx - 1]];
                                      updateSeq(next);
                                    }}
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={sIdx === items.length - 1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const next = [...items];
                                      [next[sIdx + 1], next[sIdx]] = [next[sIdx], next[sIdx + 1]];
                                      updateSeq(next);
                                    }}
                                    className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  {items.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        updateSeq(items.filter((_, idx) => idx !== sIdx));
                                      }}
                                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateSeq([...items, `Step ${items.length + 1}`]);
                              }}
                              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Step</span>
                            </button>
                          </div>
                        );
                      }

                      // 12. Rating / Likert Scale
                      if (fmt === 'rating_scale') {
                        const cfg = q.rating_scale || {
                          min: q.ratingMin ?? 1,
                          max: q.ratingMax ?? 5,
                          lowLabel: q.ratingLowLabel || 'Needs Practice',
                          highLabel: q.ratingHighLabel || 'Mastered',
                        };
                        const updateScale = (patch: Partial<typeof cfg>) => {
                          const merged = { ...cfg, ...patch };
                          handleUpdateQuestion(q.id, {
                            rating_scale: merged,
                            ratingMin: merged.min,
                            ratingMax: merged.max,
                            ratingLowLabel: merged.lowLabel,
                            ratingHighLabel: merged.highLabel,
                            correct_answer:
                              typeof merged.targetValue === 'number'
                                ? String(merged.targetValue)
                                : 'Self-assessment',
                          });
                        };
                        const scaleVals = buildRatingScaleOptions(cfg);
                        return (
                          <div className="pl-6 space-y-3">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-1">Scale Range</label>
                                <select
                                  value={`${cfg.min}-${cfg.max}`}
                                  onChange={(e) => {
                                    const [mn, mx] = e.target.value.split('-').map(Number);
                                    updateScale({ min: mn, max: mx });
                                  }}
                                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white"
                                >
                                  <option value="1-5">1 to 5</option>
                                  <option value="1-7">1 to 7</option>
                                  <option value="1-10">1 to 10</option>
                                  <option value="0-5">0 to 5</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-1">Low Label</label>
                                <input
                                  type="text"
                                  value={cfg.lowLabel || ''}
                                  onChange={(e) => updateScale({ lowLabel: e.target.value })}
                                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-1">High Label</label>
                                <input
                                  type="text"
                                  value={cfg.highLabel || ''}
                                  onChange={(e) => updateScale({ highLabel: e.target.value })}
                                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-1">Target Rating (Opt)</label>
                                <select
                                  value={typeof cfg.targetValue === 'number' ? String(cfg.targetValue) : ''}
                                  onChange={(e) =>
                                    updateScale({
                                      targetValue: e.target.value === '' ? undefined : Number(e.target.value),
                                    })
                                  }
                                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-900 dark:text-white"
                                >
                                  <option value="">Any (Survey)</option>
                                  {scaleVals.map((v) => (
                                    <option key={v} value={v}>
                                      Exact: {v}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                              <span className="text-[11px] font-semibold text-slate-500">{cfg.lowLabel || cfg.min}</span>
                              <div className="flex items-center gap-1.5 flex-wrap justify-center">
                                {scaleVals.map((v) => (
                                  <span
                                    key={v}
                                    className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center border ${
                                      cfg.targetValue === v
                                        ? 'bg-emerald-600 text-white border-emerald-700'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                                    }`}
                                  >
                                    {v}
                                  </span>
                                ))}
                              </div>
                              <span className="text-[11px] font-semibold text-slate-500">{cfg.highLabel || cfg.max}</span>
                            </div>
                          </div>
                        );
                      }

                      // 13. Structured Multi-Part (a, b, c)
                      if (fmt === 'structured') {
                        const parts = q.sub_parts || [];
                        const letters = ['(a)', '(b)', '(c)', '(d)', '(e)', '(f)'];
                        const updateParts = (nextParts: QuestionSubPart[]) => {
                          const relabeled = nextParts.map((p, idx) => ({
                            ...p,
                            label: letters[idx] || `(${idx + 1})`,
                          }));
                          const totalMarks = relabeled.reduce((acc, p) => acc + (p.marks || 1), 0);
                          handleUpdateQuestion(q.id, {
                            sub_parts: relabeled,
                            points: totalMarks,
                            correct_answer: formatStructuredSummary(relabeled),
                          });
                        };
                        return (
                          <div className="pl-6 space-y-2.5">
                            <div className="space-y-2">
                              {parts.map((part, pIdx) => (
                                <div
                                  key={pIdx}
                                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-xs font-black shrink-0">
                                      {part.label}
                                    </span>
                                    <input
                                      type="text"
                                      value={part.prompt}
                                      onChange={(e) => {
                                        const next = [...parts];
                                        next[pIdx] = { ...part, prompt: e.target.value };
                                        updateParts(next);
                                      }}
                                      placeholder="Sub-question prompt..."
                                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                                    />
                                    <input
                                      type="number"
                                      min={1}
                                      max={20}
                                      value={part.marks ?? 2}
                                      onChange={(e) => {
                                        const next = [...parts];
                                        next[pIdx] = { ...part, marks: parseInt(e.target.value, 10) || 1 };
                                        updateParts(next);
                                      }}
                                      className="w-14 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-black text-center text-slate-900 dark:text-white"
                                      title="Marks for this part"
                                    />
                                    <span className="text-[10px] font-bold text-slate-400">m</span>
                                    {parts.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          updateParts(parts.filter((_, idx) => idx !== pIdx));
                                        }}
                                        className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  <input
                                    type="text"
                                    value={part.expectedAnswer || ''}
                                    onChange={(e) => {
                                      const next = [...parts];
                                      next[pIdx] = { ...part, expectedAnswer: e.target.value };
                                      updateParts(next);
                                    }}
                                    placeholder={`Expected answer key for ${part.label}...`}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-xs font-bold text-slate-900 dark:text-white"
                                  />
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateParts([
                                  ...parts,
                                  {
                                    label: letters[parts.length] || `(${parts.length + 1})`,
                                    prompt: 'Explain the next implication.',
                                    marks: 2,
                                    expectedAnswer: '',
                                  },
                                ]);
                              }}
                              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Sub-Part ({letters[parts.length] || 'next'})</span>
                            </button>
                          </div>
                        );
                      }

                      return null;
                    })()}

                    {/* Answer Key & Feedback Section (Active Card) */}
                    {isActive && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <div className="flex items-center justify-between mb-1 gap-2">
                              <label className="font-bold text-slate-500 dark:text-slate-400">
                                Explanation &amp; Teaching Feedback:
                              </label>
                              <div className="flex items-center gap-2">
                                <MathInsertButton
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMathEditorTarget({
                                      questionId: q.id,
                                      field: 'explanation',
                                      currentVal: q.explanation || '',
                                      label: `Q${idx + 1} Explanation`,
                                    });
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAiWriteExplanation(q.id);
                                  }}
                                  className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>AI Write</span>
                                </button>
                              </div>
                            </div>
                            <textarea
                              rows={2}
                              value={q.explanation || ''}
                              onChange={(e) =>
                                handleUpdateQuestion(q.id, { explanation: e.target.value })
                              }
                              placeholder="Explain why this answer is correct..."
                              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-slate-500 dark:text-slate-400 mb-1">
                              Hint for Learner (Optional):
                            </label>
                            <textarea
                              rows={2}
                              value={q.gamified_feedback?.hint || ''}
                              onChange={(e) =>
                                handleUpdateQuestion(q.id, {
                                  gamified_feedback: {
                                    success_quote: q.gamified_feedback?.success_quote || 'Well done!',
                                    hint: e.target.value,
                                  },
                                })
                              }
                              placeholder="Gentle guiding hint..."
                              className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                            />
                          </div>
                        </div>

                        {/* Bottom Card Controls */}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs flex-wrap gap-2">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-slate-500">Points:</span>
                            <input
                              type="number"
                              min={1}
                              max={50}
                              value={q.points || 5}
                              onChange={(e) =>
                                handleUpdateQuestion(q.id, { points: parseInt(e.target.value, 10) || 1 })
                              }
                              className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-center text-slate-900 dark:text-white"
                            />
                            <span className="font-bold text-slate-400">pts</span>

                            {/* Section indicator */}
                            <span className="text-[10px] font-bold text-slate-400 uppercase bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                              Section {q.sectionId || 1}
                            </span>

                            {/* Bloom Level Badge */}
                            <select
                              value={q.bloomLevel || 'Understand'}
                              onChange={(e) =>
                                handleUpdateQuestion(q.id, { bloomLevel: e.target.value as any })
                              }
                              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-bold bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                            >
                              <option value="Remember">Remember</option>
                              <option value="Understand">Understand</option>
                              <option value="Apply">Apply</option>
                              <option value="Analyze">Analyze</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-3">
                            {/* Duplicate */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateQuestion(q.id);
                              }}
                              className="p-1.5 text-slate-400 hover:text-purple-600 cursor-pointer"
                              title="Duplicate question"
                            >
                              <Copy className="w-4 h-4" />
                            </button>

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteQuestion(q.id);
                              }}
                              className="p-1.5 text-slate-400 hover:text-red-500 cursor-pointer"
                              title="Delete question"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>

                            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

                            {/* Required Toggle */}
                            <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-600 dark:text-slate-300">
                              <span>Required</span>
                              <input
                                type="checkbox"
                                checked={q.required !== false}
                                onChange={(e) =>
                                  handleUpdateQuestion(q.id, { required: e.target.checked })
                                }
                                className="rounded text-purple-600 focus:ring-purple-500"
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Floating Action Palette (Google Forms Signature + 14-Type Picker) */}
          <div className="sticky bottom-4 z-40 flex flex-col items-center gap-2">
            {isTypePickerOpen && (
              <div className="w-full max-w-3xl p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-slate-700 shadow-2xl space-y-3 animate-scaleIn">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                      Choose Question Type ({CREATOR_QUESTION_FORMAT_CATALOG.length} Formats)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Insert any interactive, quantitative, or media-rich question directly into your quiz.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsTypePickerOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {CREATOR_QUESTION_FORMAT_CATALOG.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => handleAddQuestion(fmt.id)}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-purple-500 hover:bg-purple-50/60 dark:hover:bg-purple-950/30 text-left transition-all cursor-pointer group"
                    >
                      <div className="text-xs font-black text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400">
                        {fmt.shortLabel}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-2">
                        {fmt.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 p-2 rounded-2xl bg-slate-900 text-white shadow-2xl border-2 border-slate-700 backdrop-blur-md flex-wrap justify-center">
              <button
                type="button"
                onClick={() => setIsTypePickerOpen((prev) => !prev)}
                className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Choose from 14 question types"
              >
                <Plus className="w-4 h-4" />
                <span>Add Question Type</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isTypePickerOpen ? 'rotate-180' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => setIsAiModalOpen(true)}
                className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Generate Questions with AI Co-Pilot"
              >
                <Sparkles className="w-4 h-4 fill-slate-950" />
                <span>AI Co-Pilot</span>
              </button>

              <button
                type="button"
                onClick={handleAddTrueFalse}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Quick True/False Question"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>True / False</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddQuestion('matching')}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Add Matching Pairs Question"
              >
                <GitCompareArrows className="w-4 h-4 text-cyan-400" />
                <span>Matching</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddQuestion('ordering')}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Add Ordering / Sequence Question"
              >
                <ListOrdered className="w-4 h-4 text-amber-400" />
                <span>Ordering</span>
              </button>

              <button
                type="button"
                onClick={handleAddSection}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Add New Form Section"
              >
                <Layers className="w-4 h-4 text-indigo-400" />
                <span>Add Section</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBulkPasteOpen(true)}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Paste formatted questions from clipboard"
              >
                <ClipboardList className="w-4 h-4 text-cyan-400" />
                <span>Paste Text</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBatchPointsOpen(true)}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Set points for all questions in one click"
              >
                <Zap className="w-4 h-4 text-yellow-400" />
                <span>Batch Points</span>
              </button>

              <button
                type="button"
                onClick={() => setIsTemplatesOpen(true)}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Load curated form templates"
              >
                <FolderOpen className="w-4 h-4 text-emerald-400" />
                <span>Templates</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: LIVE PREVIEW FORM (Google Forms Experience)             */}
      {/* ============================================================== */}
      {activeTab === 'preview' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Header Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className={`h-2 w-full ${themeStyles.banner}`} />
            <div className="p-6 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  {quizTitle || 'Untitled Quiz'}
                </h1>
                {timedModeEnabled && (
                  <span className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 font-semibold text-xs tabular-nums">
                    <Timer className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>
                      {timerType === 'total' ? `${totalTimeLimitMinutes}m Quiz Limit` : `${perQuestionSeconds}s Per Question`}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {quizDescription || 'Form description'}
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="font-bold text-red-500">* Indicates required question</span>
                <span className="font-bold text-purple-600 dark:text-purple-400">
                  Section {previewCurrentSection} of {sections.length}
                </span>
              </div>
            </div>
          </div>

          {/* Submission Score Banner */}
          {previewSubmitted && previewScore && (
            <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-500 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                    Form Score Result
                  </div>
                  <div className="text-3xl font-black text-emerald-600 dark:text-emerald-300">
                    {previewScore.score} / {previewScore.total} Points ({previewScore.percentage}%)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResetPreview}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 text-xs font-black text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake Preview</span>
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Your responses have been recorded. Correct answers and explanations are highlighted below.
              </p>
            </div>
          )}

          {/* Form Questions Filtered By Current Section */}
          <form onSubmit={handlePreviewSubmit} className="space-y-4">
            {questions
              .filter((q) => (q.sectionId || 1) === previewCurrentSection)
              .map((q, idx) => {
                const fmt = resolveQuestionFormat(q);
                const fmtMeta = getFormatMeta(fmt);
                const userAns = previewAnswers[q.id];
                const isCorrect = previewSubmitted && evaluatePreviewQuestion(q, userAns);
                const imgUrl = q.imageUrl || q.image_url;
                const codeText = q.codeSnippet || q.code_snippet;

                return (
                  <div
                    key={q.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border-2 p-5 sm:p-6 space-y-3.5 transition-all ${
                      previewSubmitted
                        ? isCorrect
                          ? 'border-emerald-500 bg-emerald-50/20'
                          : 'border-red-400 bg-red-50/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {fmtMeta.shortLabel}
                        </span>
                        <div className="text-base font-bold text-slate-900 dark:text-white">
                          {idx + 1}. <MathText text={q.question} /> {q.required !== false && <span className="text-red-500">*</span>}
                        </div>
                      </div>
                      <span className="text-xs font-black text-slate-400 shrink-0">
                        {q.points || 5} pts
                      </span>
                    </div>

                    {/* Image Attachment in Preview */}
                    {imgUrl && (
                      <div className="space-y-1">
                        <img
                          src={imgUrl}
                          alt={q.imageCaption || q.image_caption || 'Diagram'}
                          className="max-h-56 rounded-xl border border-slate-200 dark:border-slate-700 object-contain"
                        />
                        {(q.imageCaption || q.image_caption) && (
                          <div className="text-xs text-slate-500 italic">{q.imageCaption || q.image_caption}</div>
                        )}
                      </div>
                    )}

                    {/* Code Snippet in Preview */}
                    {codeText && (
                      <div className="p-3.5 rounded-xl bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto border border-slate-800">
                        <div className="text-[10px] text-slate-400 uppercase pb-1 font-bold">
                          {q.codeLanguage || q.language || 'Code'}
                        </div>
                        <pre>{codeText}</pre>
                      </div>
                    )}

                    {/* Multiple Choice / True-False / Code or Diagram with Options */}
                    {(fmt === 'multiple_choice' ||
                      fmt === 'true_false' ||
                      ((fmt === 'code_challenge' || fmt === 'diagram_interpretation') &&
                        q.options &&
                        q.options.length > 0)) && (
                      <div className={fmt === 'true_false' ? 'grid grid-cols-2 gap-3 pt-1' : 'space-y-2 pt-1'}>
                        {(q.options || []).map((opt, optIdx) => {
                          const isSelected = userAns === opt;
                          const isTarget = opt === q.correct_answer;

                          let optBorder = 'border-slate-200 dark:border-slate-700';
                          if (previewSubmitted) {
                            if (isTarget) optBorder = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                            else if (isSelected) optBorder = 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900';
                          }

                          return (
                            <label
                              key={optIdx}
                              className={`flex items-center gap-3 p-3 rounded-xl border text-sm font-medium cursor-pointer transition-colors ${optBorder} ${
                                isSelected && !previewSubmitted ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-500' : ''
                              }`}
                            >
                              <input
                                type="radio"
                                name={`preview-q-${q.id}`}
                                disabled={previewSubmitted}
                                checked={isSelected}
                                onChange={() => handleSelectPreviewOption(q.id, opt)}
                                className="text-purple-600 focus:ring-purple-500"
                              />
                              <span className="flex-1"><MathText text={opt} /></span>
                              {previewSubmitted && isTarget && (
                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                                  ✓ Correct
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Dropdown Selection */}
                    {fmt === 'dropdown' && (
                      <div className="pt-1 space-y-2">
                        <select
                          disabled={previewSubmitted}
                          value={typeof userAns === 'string' ? userAns : ''}
                          onChange={(e) => handleSelectPreviewOption(q.id, e.target.value)}
                          className="w-full sm:w-80 p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
                        >
                          <option value="">Select an answer...</option>
                          {(q.options || []).map((opt, optIdx) => (
                            <option key={optIdx} value={opt}>
                              {formatMathToPlainUnicode(opt)}
                            </option>
                          ))}
                        </select>
                        {previewSubmitted && (
                          <div className="text-xs font-bold text-emerald-600">
                            Correct Answer: <MathText text={q.correct_answer} />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Checkboxes (Multi-Select) */}
                    {fmt === 'multi_select' && (
                      <div className="space-y-2 pt-1">
                        {(q.options || []).map((opt, optIdx) => {
                          const selectedList: string[] = Array.isArray(userAns) ? userAns : [];
                          const isChecked = selectedList.includes(opt);
                          const isTarget = (q.correct_answers || q.selectedCorrectOptions || [q.correct_answer]).includes(opt);
                          let optBorder = 'border-slate-200 dark:border-slate-700';
                          if (previewSubmitted) {
                            if (isTarget) optBorder = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                            else if (isChecked) optBorder = 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900';
                          }
                          return (
                            <label
                              key={optIdx}
                              className={`flex items-center gap-3 p-3 rounded-xl border text-sm font-medium cursor-pointer transition-colors ${optBorder} ${
                                isChecked && !previewSubmitted ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-500' : ''
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={previewSubmitted}
                                checked={isChecked}
                                onChange={() => {
                                  const next = isChecked
                                    ? selectedList.filter((item) => item !== opt)
                                    : [...selectedList, opt];
                                  handleSelectPreviewOption(q.id, next);
                                }}
                                className="rounded text-purple-600 focus:ring-purple-500"
                              />
                              <span className="flex-1"><MathText text={opt} /></span>
                              {previewSubmitted && isTarget && (
                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                                  ✓ Correct
                                </span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Fill in Blank (+ Word Bank) */}
                    {fmt === 'fill_in_blank' && (
                      <div className="pt-1 space-y-2.5">
                        {(q.blank_context?.prefix || q.blank_context?.suffix) && (
                          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 flex flex-wrap items-center gap-2">
                            {q.blank_context?.prefix && <span><MathText text={q.blank_context.prefix} /></span>}
                            <span className="px-3 py-0.5 rounded-lg border-2 border-dashed border-purple-500 bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200 font-black">
                              {(typeof userAns === 'string' && userAns) ? <MathText text={userAns} /> : '________'}
                            </span>
                            {q.blank_context?.suffix && <span><MathText text={q.blank_context.suffix} /></span>}
                          </div>
                        )}
                        {q.blank_context?.word_bank && q.blank_context.word_bank.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {q.blank_context.word_bank.map((w, wIdx) => (
                              <button
                                key={wIdx}
                                type="button"
                                disabled={previewSubmitted}
                                onClick={() => handleSelectPreviewOption(q.id, w)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                  userAns === w
                                    ? 'bg-purple-600 text-white border-purple-700'
                                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                                }`}
                              >
                                <MathText text={w} />
                              </button>
                            ))}
                          </div>
                        ) : (
                          <input
                            type="text"
                            disabled={previewSubmitted}
                            value={(userAns as string) || ''}
                            onChange={(e) => handleSelectPreviewOption(q.id, e.target.value)}
                            placeholder="Type missing term..."
                            className="w-full sm:w-80 p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:outline-none focus:border-purple-600"
                          />
                        )}
                        {previewSubmitted && (
                          <div className="text-xs font-bold text-emerald-600">
                            Correct Answer: <MathText text={q.correct_answer} />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Short Answer / Mathematical / Typed Code or Diagram */}
                    {(fmt === 'short_answer' ||
                      fmt === 'mathematical' ||
                      ((fmt === 'code_challenge' || fmt === 'diagram_interpretation') &&
                        (!q.options || q.options.length === 0))) && (
                      <div className="pt-1">
                        <input
                          type="text"
                          disabled={previewSubmitted}
                          value={(userAns as string) || ''}
                          onChange={(e) => handleSelectPreviewOption(q.id, e.target.value)}
                          placeholder={fmt === 'mathematical' ? 'Enter numeric or algebraic value...' : 'Your answer...'}
                          className="w-full sm:w-80 p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:outline-none focus:border-purple-600"
                        />
                        {previewSubmitted && (
                          <div className="mt-2 text-xs font-bold text-emerald-600">
                            Correct Answer: <MathText text={q.correct_answer} />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Long Answer / Essay */}
                    {fmt === 'long_answer' && (
                      <div className="pt-1 space-y-2">
                        <textarea
                          rows={3}
                          disabled={previewSubmitted}
                          value={(userAns as string) || ''}
                          onChange={(e) => handleSelectPreviewOption(q.id, e.target.value)}
                          placeholder="Write your full explanation..."
                          className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:outline-none focus:border-purple-600"
                        />
                        {previewSubmitted && (
                          <div className="text-xs font-bold text-emerald-600">
                            Model Answer: <MathText text={q.correct_answer} />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Matching Pairs */}
                    {fmt === 'matching' && (
                      <div className="pt-1 space-y-2">
                        {(() => {
                          const pairs: MatchingPair[] = q.matching_pairs || [];
                          const shuffledRights: string[] = deterministicShuffle<string>(
                            pairs.map((p) => p.right),
                            `preview-match-${q.id}`
                          );
                          const currentMap: Record<string, string> =
                            userAns && typeof userAns === 'object' ? userAns : {};
                          return pairs.map((pair) => (
                            <div
                              key={pair.id}
                              className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                            >
                              <span className="flex-1 text-xs font-bold text-slate-900 dark:text-white">
                                <MathText text={pair.left} />
                              </span>
                              <select
                                disabled={previewSubmitted}
                                value={currentMap[pair.id] || ''}
                                onChange={(e) =>
                                  handleSelectPreviewOption(q.id, {
                                    ...currentMap,
                                    [pair.id]: e.target.value,
                                  })
                                }
                                className="sm:w-64 p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                              >
                                <option value="">Choose match...</option>
                                {shuffledRights.map((r, rIdx) => (
                                  <option key={rIdx} value={r}>
                                    {formatMathToPlainUnicode(r)}
                                  </option>
                                ))}
                              </select>
                              {previewSubmitted && (
                                <span className="text-[11px] font-bold text-emerald-600">
                                  Key: <MathText text={pair.right} />
                                </span>
                              )}
                            </div>
                          ));
                        })()}
                      </div>
                    )}

                    {/* Ordering / Sequence */}
                    {fmt === 'ordering' && (
                      <div className="pt-1 space-y-2">
                        {(() => {
                          const seq: string[] = Array.isArray(userAns)
                            ? userAns
                            : deterministicShuffle(q.sequence_items || [], q.id);
                          return seq.map((step, sIdx) => (
                            <div
                              key={`${step}-${sIdx}`}
                              className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                            >
                              <span className="w-6 h-6 rounded-lg bg-purple-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                                {sIdx + 1}
                              </span>
                              <span className="flex-1 text-xs font-bold text-slate-900 dark:text-white">
                                <MathText text={step} />
                              </span>
                              {!previewSubmitted && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={sIdx === 0}
                                    onClick={() => {
                                      const next = [...seq];
                                      [next[sIdx - 1], next[sIdx]] = [next[sIdx], next[sIdx - 1]];
                                      handleSelectPreviewOption(q.id, next);
                                    }}
                                    className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={sIdx === seq.length - 1}
                                    onClick={() => {
                                      const next = [...seq];
                                      [next[sIdx + 1], next[sIdx]] = [next[sIdx], next[sIdx + 1]];
                                      handleSelectPreviewOption(q.id, next);
                                    }}
                                    className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          ));
                        })()}
                        {previewSubmitted && (
                          <div className="text-xs font-bold text-emerald-600">
                            Correct Order: <MathText text={q.correct_answer} />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Rating Scale */}
                    {fmt === 'rating_scale' && (
                      <div className="pt-1 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-500">
                            {q.rating_scale?.lowLabel || q.ratingLowLabel || 'Low'}
                          </span>
                          <div className="flex items-center gap-2 flex-wrap">
                            {buildRatingScaleOptions(q.rating_scale).map((val) => (
                              <button
                                key={val}
                                type="button"
                                disabled={previewSubmitted}
                                onClick={() => handleSelectPreviewOption(q.id, val)}
                                className={`w-9 h-9 rounded-xl border-2 text-sm font-black transition-all cursor-pointer ${
                                  userAns === val
                                    ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
                                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                                }`}
                              >
                                {val}
                              </button>
                            ))}
                          </div>
                          <span className="text-xs font-semibold text-slate-500">
                            {q.rating_scale?.highLabel || q.ratingHighLabel || 'High'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Structured Multi-Part */}
                    {fmt === 'structured' && (
                      <div className="pt-1 space-y-2.5">
                        {(() => {
                          const currentParts: Record<string, string> =
                            userAns && typeof userAns === 'object' ? userAns : {};
                          return (q.sub_parts || []).map((part, pIdx) => (
                            <div
                              key={pIdx}
                              className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5"
                            >
                              <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                                <span>
                                  <strong className="text-indigo-600 dark:text-indigo-400 mr-1.5">{part.label}</strong>
                                  <MathText text={part.prompt} />
                                </span>
                                {part.marks && <span className="text-slate-400">[{part.marks}m]</span>}
                              </div>
                              <input
                                type="text"
                                disabled={previewSubmitted}
                                value={currentParts[part.label] || ''}
                                onChange={(e) =>
                                  handleSelectPreviewOption(q.id, {
                                    ...currentParts,
                                    [part.label]: e.target.value,
                                  })
                                }
                                placeholder={`Answer for ${part.label}...`}
                                className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                              {previewSubmitted && part.expectedAnswer && (
                                <div className="text-[11px] font-bold text-emerald-600">
                                  Key: <MathText text={part.expectedAnswer} />
                                </div>
                              )}
                            </div>
                          ));
                        })()}
                      </div>
                    )}

                    {/* Feedback Explanation */}
                    {previewSubmitted && q.explanation && (
                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 mt-2">
                        <strong>Feedback:</strong> <MathText text={q.explanation} />
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Pagination & Submit Bar */}
            <div className="flex items-center justify-between pt-3">
              <div className="flex items-center gap-2">
                {previewCurrentSection > 1 && (
                  <button
                    type="button"
                    onClick={() => setPreviewCurrentSection((prev) => Math.max(1, prev - 1))}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                )}

                {previewCurrentSection < sections.length && (
                  <button
                    type="button"
                    onClick={() => setPreviewCurrentSection((prev) => Math.min(sections.length, prev + 1))}
                    className={`px-4 py-2 rounded-xl text-xs font-black text-white flex items-center gap-1 cursor-pointer ${themeStyles.banner}`}
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {!previewSubmitted ? (
                <button
                  type="submit"
                  className={`px-6 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider text-white shadow-md cursor-pointer ${themeStyles.banner}`}
                >
                  Submit Form
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('questions')}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black uppercase tracking-wider hover:bg-slate-800 cursor-pointer"
                  >
                    Edit This Form
                  </button>
                  <button
                    type="button"
                    onClick={handlePlayQuiz}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer ${themeStyles.buttonPrimary}`}
                  >
                    Play in Runner
                  </button>
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: RESPONSES & ITEM DIAGNOSTICS                            */}
      {/* ============================================================== */}
      {activeTab === 'diagnostics' && (
        <div className="space-y-5 animate-fadeIn">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-slate-800">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Total Points
              </div>
              <div className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1">
                {totalPoints} Pts
              </div>
              <div className="text-xs text-slate-500">{questions.length} questions mapped</div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-slate-800">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Form Sections
              </div>
              <div className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
                {sections.length} Parts
              </div>
              <div className="text-xs text-slate-500">Multi-page layout</div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-slate-800">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Estimated Duration
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {timedModeEnabled
                  ? timerType === 'total'
                    ? `${totalTimeLimitMinutes} Mins`
                    : `${Math.round((questions.length * perQuestionSeconds) / 60)} Mins`
                  : `${Math.max(5, questions.length * 2)} Mins`}
              </div>
              <div className="text-xs text-slate-500">
                {timedModeEnabled ? 'Enforced timer active' : 'Self-paced exam'}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-slate-800">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Rubric Status
              </div>
              <div className="text-2xl font-black text-amber-500 mt-1">
                100% Calibrated
              </div>
              <div className="text-xs text-slate-500">Full feedback mapped</div>
            </div>
          </div>

          {/* Answer Key & Diagnostics Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-slate-900 dark:border-slate-800 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  Answer Key &amp; Mark Scheme Table
                </h3>
                <p className="text-xs text-slate-500">
                  Comprehensive rubric, point allocations, and teaching rationales.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintPaperExam}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-black flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Mark Scheme</span>
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {questions.map((q, i) => (
                <div key={q.id} className="py-3.5 flex items-start justify-between gap-4 text-xs">
                  <div className="space-y-1.5 flex-1">
                    <div className="font-black text-slate-900 dark:text-white text-sm">
                      {i + 1}. {q.question}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap text-[11px] font-medium">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold">
                        Key: {q.correct_answer}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Section {q.sectionId || 1}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-purple-600 dark:text-purple-400 font-semibold">
                        {q.bloomLevel || 'Understand'}
                      </span>
                    </div>
                    {q.explanation && (
                      <div className="text-slate-600 dark:text-slate-400 text-xs bg-slate-50 dark:bg-slate-800/50 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                        <strong>Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-black text-purple-600 dark:text-purple-400 text-sm">
                      {q.points || 5} pts
                    </span>
                    <div className="text-[10px] text-slate-400 uppercase font-bold mt-1">
                      {getFormatMeta(resolveQuestionFormat(q)).shortLabel}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: SETTINGS & TIMERS (Google Forms Settings + Timed Mode)  */}
      {/* ============================================================== */}
      {activeTab === 'settings' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6 shadow-2xs animate-fadeIn">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              Quiz &amp; Response Settings
            </h3>
            <p className="text-xs text-slate-500">
              Manage Timed Mode limits, auto-grading, and tool availability.
            </p>
          </div>

          <div className="space-y-5 text-xs">
            {/* TIMED MODE MASTER BOX */}
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-300 dark:border-amber-700/60 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-400 flex items-center justify-center text-slate-950 font-black">
                    <Clock className="w-4 h-4 text-slate-950" />
                  </div>
                  <div>
                    <div className="font-black text-slate-900 dark:text-white text-sm">
                      Timed Mode Integration
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Enforce examination time limits during live assessment sessions.
                    </div>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={timedModeEnabled}
                    onChange={(e) => setTimedModeEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500" />
                </label>
              </div>

              {timedModeEnabled && (
                <div className="pt-3 border-t border-amber-200 dark:border-amber-800/80 space-y-4 animate-fadeIn">
                  {/* Timer Type Selector */}
                  <div>
                    <label className="block font-black text-slate-800 dark:text-slate-200 mb-1.5">
                      Timer Enforcement Model:
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setTimerType('total')}
                        className={`p-3 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                          timerType === 'total'
                            ? 'bg-amber-400 text-slate-950 border-slate-900 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300'
                        }`}
                      >
                        <div className="font-black">Total Quiz Timer</div>
                        <div className="text-[10px] opacity-80">Full countdown for the entire exam paper.</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTimerType('per_question')}
                        className={`p-3 rounded-xl border text-left font-bold transition-all cursor-pointer ${
                          timerType === 'per_question'
                            ? 'bg-amber-400 text-slate-950 border-slate-900 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300'
                        }`}
                      >
                        <div className="font-black">Per-Question Timer</div>
                        <div className="text-[10px] opacity-80">Individual countdown per question card.</div>
                      </button>
                    </div>
                  </div>

                  {/* Total Quiz Limit Duration Presets */}
                  {timerType === 'total' && (
                    <div className="space-y-2">
                      <label className="block font-black text-slate-800 dark:text-slate-200">
                        Total Quiz Duration:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[5, 10, 15, 20, 30, 45, 60].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setTotalTimeLimitMinutes(mins)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-black transition-all cursor-pointer ${
                              totalTimeLimitMinutes === mins
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 hover:border-amber-400'
                            }`}
                          >
                            {mins} Mins
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Per-Question Duration Presets */}
                  {timerType === 'per_question' && (
                    <div className="space-y-2">
                      <label className="block font-black text-slate-800 dark:text-slate-200">
                        Per-Question Countdown Seconds:
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[15, 30, 45, 60, 90, 120].map((secs) => (
                          <button
                            key={secs}
                            type="button"
                            onClick={() => setPerQuestionSeconds(secs)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-black transition-all cursor-pointer ${
                              perQuestionSeconds === secs
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 hover:border-amber-400'
                            }`}
                          >
                            {secs}s {secs === 15 ? '(Blitz)' : secs === 30 ? '(Standard)' : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Auto-Submit on Expiry */}
                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <div className="font-black text-slate-900 dark:text-white">
                        Auto-Submit When Time Expires
                      </div>
                      <div className="text-slate-500">
                        Automatically lock answers and record results when timer reaches zero.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoSubmitOnExpiry}
                      onChange={(e) => setAutoSubmitOnExpiry(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Standard Assessment Settings */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="font-black text-slate-900 dark:text-white">Make This a Quiz</div>
                <div className="text-slate-500">Assign point values and allow auto-grading.</div>
              </div>
              <input
                type="checkbox"
                checked={makeQuiz}
                onChange={(e) => setMakeQuiz(e.target.checked)}
                className="w-4 h-4 text-purple-600 rounded"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="font-black text-slate-900 dark:text-white">Release Marks Immediately</div>
                <div className="text-slate-500">Show score and explanations right after submission.</div>
              </div>
              <input
                type="checkbox"
                checked={releaseGradesImmediately}
                onChange={(e) => setReleaseGradesImmediately(e.target.checked)}
                className="w-4 h-4 text-purple-600 rounded"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="font-black text-slate-900 dark:text-white">Shuffle Question Order</div>
                <div className="text-slate-500">Randomize the order of questions for each participant.</div>
              </div>
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="w-4 h-4 text-purple-600 rounded"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="font-black text-slate-900 dark:text-white">Scientific Calculator Tool</div>
                <div className="text-slate-500">Allow test-takers to access in-exam calculator.</div>
              </div>
              <input
                type="checkbox"
                checked={calculatorEnabled}
                onChange={(e) => setCalculatorEnabled(e.target.checked)}
                className="w-4 h-4 text-purple-600 rounded"
              />
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="font-black text-slate-900 dark:text-white">AI Tutor &amp; Dictionary Support</div>
                <div className="text-slate-500">Allow asking AI tutor for hints and concept clarification.</div>
              </div>
              <input
                type="checkbox"
                checked={dictionaryEnabled}
                onChange={(e) => setDictionaryEnabled(e.target.checked)}
                className="w-4 h-4 text-purple-600 rounded"
              />
            </div>

            {/* Import / Export JSON buttons */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
              <span className="font-bold text-slate-500">Form Data Portability:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Import JSON File
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Export JSON Backup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: 50 SUPERPOWERS EXPLORER                                  */}
      {/* ============================================================== */}
      {activeTab === 'features' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xs animate-fadeIn">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Quiz Forms Studio Feature Matrix
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-semibold text-xs">
                  50 Features
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Full directory of examination, authoring, timer, AI co-pilot, and publishing capabilities.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePlayQuiz}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider ${themeStyles.buttonPrimary}`}
            >
              Play Form Now
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-black text-amber-600 dark:text-amber-400 flex items-center gap-1.5 text-sm">
                <Clock className="w-4 h-4" />
                <span>1. Timed Mode &amp; Exam Limits (6)</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300 text-[11px] list-disc pl-4">
                <li>Timed Mode Master Toggle switch</li>
                <li>Per-Question vs Total Exam countdown timer</li>
                <li>6 Per-question presets (15s, 30s, 45s, 60s, 90s, 120s)</li>
                <li>7 Total exam duration limits (5m to 60m)</li>
                <li>Auto-submit enforcement on timer expiry</li>
                <li>Audible timer tick and warning notices</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-black text-purple-600 dark:text-purple-400 flex items-center gap-1.5 text-sm">
                <Sparkles className="w-4 h-4" />
                <span>2. AI Co-Pilot &amp; Intelligence (6)</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300 text-[11px] list-disc pl-4">
                <li>Gemini AI curriculum question generator</li>
                <li>AI Distractor Generator for plausible wrong choices</li>
                <li>AI Answer Feedback &amp; explanation writer</li>
                <li>AI Socratic hint authoring</li>
                <li>Bloom's Taxonomy cognitive tier tagging</li>
                <li>Offline fallback heuristic generation</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-black text-blue-600 dark:text-blue-400 flex items-center gap-1.5 text-sm">
                <CheckSquare className="w-4 h-4" />
                <span>3. Question Types &amp; Formats (14)</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300 text-[11px] list-disc pl-4 columns-2">
                <li>Multiple Choice (single key)</li>
                <li>Checkboxes (multi-select)</li>
                <li>True / False binary</li>
                <li>Dropdown selection menu</li>
                <li>Short Answer</li>
                <li>Fill in the Blank + Word Bank</li>
                <li>Essay / Long Explanation + Rubric</li>
                <li>Mathematical equivalence grading</li>
                <li>Matching Pairs (auto-shuffled)</li>
                <li>Ordering / Sequence steps</li>
                <li>Structured Multi-Part (a, b, c)</li>
                <li>Rating / Likert Scale (1–5, 1–10)</li>
                <li>Code Challenge (syntax highlighted)</li>
                <li>Diagram / Image Interpretation</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 text-sm">
                <Printer className="w-4 h-4" />
                <span>4. Export, Print &amp; Templates (8)</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300 text-[11px] list-disc pl-4">
                <li>Classroom printable examination paper</li>
                <li>Student name, date, period &amp; score block</li>
                <li>Tear-away teacher answer key &amp; rubric</li>
                <li>Bulk text "Paste &amp; Convert" parser</li>
                <li>Curated template library (Physics, History, etc.)</li>
                <li>Export quiz form as JSON backup</li>
                <li>Import existing quiz JSON files</li>
                <li>Shareable online quiz link</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-black text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5 text-sm">
                <Layers className="w-4 h-4" />
                <span>5. Multi-Section &amp; Reordering (8)</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300 text-[11px] list-disc pl-4">
                <li>Move Question Up / Down reordering</li>
                <li>Card duplicate in one click</li>
                <li>Delete card with Undo recovery toast</li>
                <li>Multi-section pagination ("Add Section")</li>
                <li>Section header instructions &amp; titles</li>
                <li>Batch points setter (1, 2, 5, 10 pts)</li>
                <li>Shuffle question order toggle</li>
                <li>Required question enforcement</li>
              </ul>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-black text-rose-600 dark:text-rose-400 flex items-center gap-1.5 text-sm">
                <Volume2 className="w-4 h-4" />
                <span>6. Media, Speech &amp; Test Runner (14)</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300 text-[11px] list-disc pl-4">
                <li>Text-to-speech voice preview of questions</li>
                <li>Image / Diagram URL attachment with captions</li>
                <li>Live Test-Taker Simulator (Preview tab)</li>
                <li>Multi-step preview pagination (Back / Next)</li>
                <li>Live auto-scoring &amp; percentage report</li>
                <li>Target answer key reveals with feedback</li>
                <li>Individual "Clear selection" reset</li>
                <li>Scientific calculator enablement</li>
                <li>AI tutor drawer support toggle</li>
                <li>6 Theme color palettes</li>
                <li>All changes saved cloud indicator</li>
                <li>Item diagnostics &amp; completion duration</li>
                <li>Mark scheme print view</li>
                <li>Instant Launch in QuizRunner engine</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 1: AI CO-AUTHOR QUESTION GENERATOR                       */}
      {/* ============================================================== */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-900 max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-400 flex items-center justify-center text-slate-950 font-black">
                  <Sparkles className="w-4 h-4 fill-slate-950" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    AI Co-Pilot Generator
                  </h3>
                  <p className="text-xs text-slate-500">
                    Instantly create new curriculum questions using Gemini AI.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAiModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-black text-slate-700 dark:text-slate-300 mb-1">
                  Topic or Curriculum Standard:
                </label>
                <input
                  type="text"
                  value={aiPromptTopic}
                  onChange={(e) => setAiPromptTopic(e.target.value)}
                  placeholder="e.g. Photosynthesis light reactions, Newton's third law..."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-black text-slate-700 dark:text-slate-300 mb-1">
                    Question Count:
                  </label>
                  <select
                    value={aiQuestionCount}
                    onChange={(e) => setAiQuestionCount(parseInt(e.target.value, 10))}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                  >
                    <option value={1}>1 Question</option>
                    <option value={3}>3 Questions</option>
                    <option value={5}>5 Questions</option>
                  </select>
                </div>

                <div>
                  <label className="block font-black text-slate-700 dark:text-slate-300 mb-1">
                    Target Difficulty:
                  </label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value as DifficultyType)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Master">Master</option>
                  </select>
                </div>
              </div>

              {aiStatusMessage && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-medium">
                  {aiStatusMessage}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsAiModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isGeneratingWithAi || !aiPromptTopic.trim()}
                onClick={handleExecuteAiGeneration}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 fill-slate-950" />
                <span>{isGeneratingWithAi ? 'Generating...' : 'Generate Questions'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: BULK TEXT PASTE IMPORTER                             */}
      {/* ============================================================== */}
      {isBulkPasteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-900 max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-400 flex items-center justify-center text-slate-950 font-black">
                  <ClipboardList className="w-4 h-4 text-slate-950" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Bulk Text Importer
                  </h3>
                  <p className="text-xs text-slate-500">
                    Paste raw numbered questions with options. Asterisk (*) denotes the correct answer.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkPasteOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <textarea
              rows={8}
              value={bulkPasteText}
              onChange={(e) => setBulkPasteText(e.target.value)}
              placeholder={`1. What gas do plants absorb during photosynthesis?
*A) Carbon Dioxide
B) Oxygen
C) Nitrogen
D) Helium

2. Water boils at 100 degrees Celsius at sea level.
*A) True
B) False`}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
            />

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="text-slate-400">Prefix correct answers with *</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkPasteOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!bulkPasteText.trim()}
                  onClick={handleExecuteBulkPaste}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                >
                  Import Questions
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: TEMPLATES GALLERY                                     */}
      {/* ============================================================== */}
      {isTemplatesOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-900 max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-400 flex items-center justify-center text-slate-950 font-black">
                  <FolderOpen className="w-4 h-4 text-slate-950" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Curated Form Templates
                  </h3>
                  <p className="text-xs text-slate-500">
                    Quick-start with standard curriculum templates.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTemplatesOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => handleLoadTemplate('physics')}
                className="w-full p-3.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-purple-500 text-left transition-all hover:shadow-xs group cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="font-black text-sm text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400">
                    Physics: Classical Mechanics &amp; Forces
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-600 bg-purple-100 dark:bg-purple-950 px-2 py-0.5 rounded">
                    Timed 15m
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Newton’s laws, force vectors, and linear momentum conservation.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleLoadTemplate('history')}
                className="w-full p-3.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-left transition-all hover:shadow-xs group cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="font-black text-sm text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                    World History: Enlightenment &amp; Revolutions
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded">
                    Untimed
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Rousseau, Montesquieu, separation of powers, and civic social contracts.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleLoadTemplate('showcase')}
                className="w-full p-3.5 rounded-2xl border-2 border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 hover:border-indigo-500 text-left transition-all hover:shadow-xs group cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="font-black text-sm text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                    Multi-Format Interactive Showcase
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-100 dark:bg-indigo-950 px-2 py-0.5 rounded">
                    7 Formats
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Multi-Select, Word-Bank Blank, Matching Pairs, Ordering, Code Challenge, Math, and Multi-Part (a, b).
                </p>
              </button>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsTemplatesOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: BATCH POINTS SETTER                                   */}
      {/* ============================================================== */}
      {isBatchPointsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-900 max-w-sm w-full p-6 space-y-4 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-yellow-400 flex items-center justify-center text-slate-950 font-black">
                  <Zap className="w-4 h-4 text-slate-950" />
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Batch Set Points
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchPointsOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Set the point value for all {questions.length} questions in this quiz at once:
            </p>

            <div className="grid grid-cols-2 gap-2">
              {[1, 2, 5, 10].map((pts) => (
                <button
                  key={pts}
                  type="button"
                  onClick={() => handleBatchSetPoints(pts)}
                  className="p-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 hover:border-purple-500 text-center font-black text-slate-900 dark:text-white hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-all cursor-pointer"
                >
                  <div className="text-lg">{pts} Pts</div>
                  <div className="text-[10px] text-slate-400 font-normal">
                    Total: {pts * questions.length} Pts
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 5: ATTACH IMAGE DIAGRAM                                  */}
      {/* ============================================================== */}
      {mediaModalQuestionId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-900 max-w-md w-full p-6 space-y-4 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-500 flex items-center justify-center text-white font-black">
                  <ImageIcon className="w-4 h-4 text-white" />
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Attach Diagram / Image
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMediaModalQuestionId(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Image Web URL:
                </label>
                <input
                  type="text"
                  value={mediaImageUrl}
                  onChange={(e) => setMediaImageUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/photo-..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-xs focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Caption / Educational Attribution:
                </label>
                <input
                  type="text"
                  value={mediaImageCaption}
                  onChange={(e) => setMediaImageCaption(e.target.value)}
                  placeholder="e.g. Figure 1.1: Diagram of electron transport chain"
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMediaModalQuestionId(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (mediaModalQuestionId !== null) {
                    handleUpdateQuestion(mediaModalQuestionId, {
                      imageUrl: mediaImageUrl,
                      image_url: mediaImageUrl,
                      imageCaption: mediaImageCaption,
                      image_caption: mediaImageCaption,
                    });
                  }
                  setMediaModalQuestionId(null);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Save Attachment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 6: ATTACH CODE SNIPPET                                   */}
      {/* ============================================================== */}
      {codeModalQuestionId !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-900 max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-black">
                  <Code className="w-4 h-4 text-white" />
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Attach Code Challenge
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCodeModalQuestionId(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Programming Language:
                </label>
                <select
                  value={codeLanguage}
                  onChange={(e) => setCodeLanguage(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                >
                  <option value="python">Python</option>
                  <option value="javascript">JavaScript / TypeScript</option>
                  <option value="java">Java</option>
                  <option value="cpp">C++</option>
                  <option value="sql">SQL</option>
                  <option value="html">HTML / CSS</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Code Snippet:
                </label>
                <textarea
                  rows={6}
                  value={codeSnippetText}
                  onChange={(e) => setCodeSnippetText(e.target.value)}
                  placeholder={`def calculate_atp(glucose_moles):\n    return glucose_moles * 32`}
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-400 font-mono text-xs focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCodeModalQuestionId(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (codeModalQuestionId !== null) {
                    handleUpdateQuestion(codeModalQuestionId, {
                      codeSnippet: codeSnippetText,
                      code_snippet: codeSnippetText,
                      codeLanguage,
                      language: codeLanguage,
                    });
                  }
                  setCodeModalQuestionId(null);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
              >
                Save Code Snippet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Quiz Modal */}
      <ShareQuizModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        quiz={getQuizResponseObject()}
        cloudQuizId={savedCloudId}
        onSavedToCloud={(id) => setSavedCloudId(id)}
      />

      {/* Mathematical & Scientific Editor Modal */}
      <MathEditorModal
        isOpen={mathEditorTarget !== null}
        onClose={() => setMathEditorTarget(null)}
        initialValue={mathEditorTarget?.currentVal || ''}
        fieldLabel={mathEditorTarget?.label || 'Question Field'}
        onInsert={(formatted) => {
          if (!mathEditorTarget) return;
          const { questionId, field, optionIdx } = mathEditorTarget;
          if (field === 'question') {
            handleUpdateQuestion(questionId, { question: formatted });
          } else if (field === 'option' && typeof optionIdx === 'number') {
            handleUpdateOption(questionId, optionIdx, formatted);
          } else if (field === 'correct_answer') {
            handleUpdateQuestion(questionId, { correct_answer: formatted });
          } else if (field === 'explanation') {
            handleUpdateQuestion(questionId, { explanation: formatted });
          }
        }}
      />
    </div>
  );
};
