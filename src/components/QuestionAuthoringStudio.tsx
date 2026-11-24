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
  Maximize2,
  Star,
  Zap,
} from 'lucide-react';
import { Question, QuizResponse, PersonaType, DifficultyType, QuestionType } from '../types/quiz';
import { soundFx } from '../utils/audio';
import { speechEngine } from '../utils/speech';
import { ShareQuizModal } from './ShareQuizModal';
import { printPaperQuiz } from '../utils/printablePaperQuizExporter';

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
  const [previewAnswers, setPreviewAnswers] = useState<Record<number, string | string[]>>({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);
  const [previewScore, setPreviewScore] = useState<{ score: number; total: number; percentage: number } | null>(null);
  const [previewCurrentSection, setPreviewCurrentSection] = useState<number>(1);
  const [previewTimeRemaining, setPreviewTimeRemaining] = useState<number>(0);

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
      setQuestions(
        initialQuiz.questions.map((q, idx) => ({
          ...q,
          id: idx + 1,
          sectionId: idx < 3 ? 1 : 2,
          points: q.points || 5,
          required: true,
        }))
      );
      setActiveQuestionId(1);
    }
  }, [initialQuiz]);

  // Update save timestamp
  useEffect(() => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setLastSavedTimestamp(`Saved at ${time}`);
  }, [questions, quizTitle, quizDescription, timedModeEnabled, timerType, totalTimeLimitMinutes, perQuestionSeconds]);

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

  // Question Management Actions
  const handleAddQuestion = (type: QuestionType = 'multiple_choice', targetSectionId?: number) => {
    soundFx.playClick();
    const newId = (questions[questions.length - 1]?.id || 0) + 1;
    let defaultOptions: string[] | undefined = undefined;
    let defaultCorrect = '';

    if (type === 'multiple_choice') {
      defaultOptions = ['Option 1', 'Option 2', 'Option 3', 'Option 4'];
      defaultCorrect = 'Option 1';
    } else if (type === 'fill_in_blank') {
      defaultCorrect = 'Correct Answer';
    }

    const currentSection = targetSectionId || questions.find((q) => q.id === activeQuestionId)?.sectionId || 1;

    const newQ: ExtendedFormQuestion = {
      id: newId,
      sectionId: currentSection,
      type,
      question: `Question #${newId}`,
      options: defaultOptions,
      correct_answer: defaultCorrect,
      explanation: 'Explanation for correct answer.',
      points: 5,
      required: true,
      bloomLevel: 'Understand',
      gamified_feedback: {
        success_quote: 'Great job!',
        hint: 'Review key course material.',
      },
    };

    setQuestions([...questions, newQ]);
    setActiveQuestionId(newId);
  };

  const handleAddTrueFalse = () => {
    soundFx.playClick();
    const newId = (questions[questions.length - 1]?.id || 0) + 1;
    const currentSection = questions.find((q) => q.id === activeQuestionId)?.sectionId || 1;
    const newQ: ExtendedFormQuestion = {
      id: newId,
      sectionId: currentSection,
      type: 'multiple_choice',
      question: `True or False: Statement #${newId}`,
      options: ['True', 'False'],
      correct_answer: 'True',
      explanation: 'Explanation for why the statement is true.',
      points: 5,
      required: true,
      bloomLevel: 'Remember',
      gamified_feedback: {
        success_quote: 'Accurate reasoning!',
        hint: 'Evaluate the validity of the premise.',
      },
    };
    setQuestions([...questions, newQ]);
    setActiveQuestionId(newId);
  };

  const handleAddLikertScale = () => {
    soundFx.playClick();
    const newId = (questions[questions.length - 1]?.id || 0) + 1;
    const currentSection = questions.find((q) => q.id === activeQuestionId)?.sectionId || 1;
    const newQ: ExtendedFormQuestion = {
      id: newId,
      sectionId: currentSection,
      type: 'multiple_choice',
      question: `Rate your mastery confidence on this topic (1 to 5):`,
      options: ['1 - Needs Practice', '2 - Developing', '3 - Proficient', '4 - Advanced', '5 - Mastered'],
      correct_answer: '5 - Mastered',
      explanation: 'Self-assessment reflection metrics.',
      points: 5,
      required: true,
      ratingMin: 1,
      ratingMax: 5,
      ratingLowLabel: 'Needs Practice',
      ratingHighLabel: 'Mastered',
      bloomLevel: 'Understand',
      gamified_feedback: {
        success_quote: 'Self-reflection recorded!',
        hint: 'Assess honestly to guide revision.',
      },
    };
    setQuestions([...questions, newQ]);
    setActiveQuestionId(newId);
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
    questions: questions.map((q, idx) => ({
      ...q,
      id: idx + 1,
      options: q.type === 'multiple_choice' ? q.options || ['True', 'False'] : undefined,
      gamified_feedback: q.gamified_feedback || {
        success_quote: 'Great job!',
        hint: 'Review key concept.',
      },
    })),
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
      questions,
    });
  };

  // Live Preview Interactions
  const handleSelectPreviewOption = (qId: number, val: string) => {
    soundFx.playSelect();
    setPreviewAnswers((prev) => ({ ...prev, [qId]: val }));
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
      if (
        userAns &&
        String(userAns).trim().toLowerCase() === q.correct_answer.trim().toLowerCase()
      ) {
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
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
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
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 p-3.5 bg-slate-900 text-white rounded-2xl shadow-2xl border-2 border-slate-700 animate-slideUp">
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
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${themeStyles.banner} flex items-center justify-center text-white shadow-xs`}>
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white truncate max-w-[280px] sm:max-w-md">
                  {quizTitle || 'Untitled Quiz'}
                </h1>
                <span className="text-xs px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-semibold">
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
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>{isSaving ? 'Saving...' : lastSavedTimestamp}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap self-end sm:self-center">
            {/* Theme Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowThemePicker(!showThemePicker)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                title="Customize Theme Color"
              >
                <Palette className="w-4 h-4" />
              </button>

              {showThemePicker && (
                <div className="absolute right-0 top-full mt-2 p-2 bg-white dark:bg-slate-900 border-2 border-slate-900 dark:border-slate-700 rounded-2xl shadow-xl z-50 flex gap-2">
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
                      } ${formTheme === clr ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-1' : ''}`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Print Classroom Paper Test */}
            <button
              type="button"
              onClick={handlePrintPaperExam}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Print classroom paper test with answer key"
            >
              <Printer className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>Print Paper Test</span>
            </button>

            {/* Save to Library */}
            <button
              type="button"
              onClick={handleSaveToLibrary}
              disabled={isSaving}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Save</span>
            </button>

            {/* Share Modal */}
            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-blue-500" />
              <span>Share</span>
            </button>

            {/* Play Quiz Now Button */}
            <button
              type="button"
              onClick={handlePlayQuiz}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-transform active:translate-y-0.5 cursor-pointer ${themeStyles.buttonPrimary}`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Quiz</span>
            </button>
          </div>
        </div>

        {/* 5 Google Forms Tabs */}
        <div className="flex items-center gap-2 border-t border-slate-200 dark:border-slate-800 pt-3 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              activeTab === 'questions'
                ? `${themeStyles.banner} text-white shadow-xs`
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Questions ({questions.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'preview'
                ? `${themeStyles.banner} text-white shadow-xs`
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Form</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('diagnostics')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'diagnostics'
                ? `${themeStyles.banner} text-white shadow-xs`
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Responses &amp; Diagnostics ({totalPoints} Pts)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'settings'
                ? `${themeStyles.banner} text-white shadow-xs`
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings &amp; Timers</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('features')}
            className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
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
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className={`h-2 w-full ${themeStyles.banner}`} />

            <div className="p-6 space-y-4">
              <input
                type="text"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                placeholder="Untitled Quiz"
                className="w-full text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-200 focus:border-purple-600 focus:outline-none transition-colors pb-1"
              />

              <textarea
                rows={2}
                value={quizDescription}
                onChange={(e) => setQuizDescription(e.target.value)}
                placeholder="Form description & learner instructions..."
                className="w-full text-sm text-slate-600 dark:text-slate-300 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-purple-600 focus:outline-none transition-colors resize-none"
              />

              {/* Tags, Timed Mode Badge & Quick Controls */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex-wrap text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-500">Subject:</span>
                  <input
                    type="text"
                    value={topicSubject}
                    onChange={(e) => setTopicSubject(e.target.value)}
                    placeholder="Subject topic..."
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-500">Difficulty:</span>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyType)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Master">Master</option>
                  </select>
                </div>

                {/* Timed Mode Quick Switch */}
                <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800">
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

                <div className="font-semibold text-purple-600 dark:text-purple-400 tabular-nums">
                  Total: {totalPoints} Pts · {questions.length} Qs · {sections.length} Section{sections.length > 1 ? 's' : ''}
                </div>
              </div>
            </div>
          </div>

          {/* Vertical Stack of Question Cards */}
          <div className="space-y-4">
            {questions.map((q, idx) => {
              const isActive = q.id === activeQuestionId;
              const isFirst = idx === 0;
              const isLast = idx === questions.length - 1;

              return (
                <div
                  key={q.id}
                  onClick={() => setActiveQuestionId(q.id)}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border transition-colors ${
                    isActive
                      ? `shadow-sm ${themeStyles.borderActive}`
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="p-5 sm:p-6 space-y-4">
                    {/* Top Row: Reordering controls, Question Input & Question Type Selector */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 flex-1 w-full">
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
                          placeholder="Question title..."
                          className="w-full text-base font-bold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-xl border border-transparent hover:border-slate-300 focus:border-purple-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none transition-colors"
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

                      {/* Question Type Dropdown */}
                      <div className="shrink-0 w-full sm:w-auto">
                        <select
                          value={q.type}
                          onChange={(e) => {
                            const newType = e.target.value as QuestionType;
                            let newOpts = q.options;
                            if (newType === 'multiple_choice' && (!newOpts || newOpts.length === 0)) {
                              newOpts = ['Option 1', 'Option 2', 'Option 3', 'Option 4'];
                            }
                            handleUpdateQuestion(q.id, {
                              type: newType,
                              options: newOpts,
                              correct_answer: newOpts?.[0] || 'Correct Answer',
                            });
                          }}
                          className="w-full sm:w-44 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                        >
                          <option value="multiple_choice">Multiple Choice</option>
                          <option value="fill_in_blank">Short Answer</option>
                          <option value="open_explanation">Paragraph / Open</option>
                        </select>
                      </div>
                    </div>

                    {/* Image / Diagram Banner if attached */}
                    {q.imageUrl && (
                      <div className="pl-6 space-y-1">
                        <img
                          src={q.imageUrl}
                          alt={q.imageCaption || 'Question Diagram'}
                          className="max-h-48 rounded-xl border border-slate-200 dark:border-slate-700 object-cover"
                        />
                        {q.imageCaption && (
                          <div className="text-[11px] text-slate-500 italic">{q.imageCaption}</div>
                        )}
                      </div>
                    )}

                    {/* Code Snippet Block if attached */}
                    {q.codeSnippet && (
                      <div className="pl-6">
                        <div className="p-3 rounded-xl bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto border border-slate-800">
                          <div className="text-[10px] text-slate-500 uppercase pb-1 font-bold">
                            {q.codeLanguage || 'Code Block'}
                          </div>
                          <pre>{q.codeSnippet}</pre>
                        </div>
                      </div>
                    )}

                    {/* Options Editor (When Multiple Choice) */}
                    {q.type === 'multiple_choice' && (
                      <div className="space-y-2.5 pl-6">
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
                                onChange={(e) =>
                                  handleUpdateOption(q.id, optIdx, e.target.value)
                                }
                                placeholder={`Option ${optIdx + 1}`}
                                className="flex-1 bg-transparent border-none text-sm text-slate-900 dark:text-white font-medium focus:outline-none"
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

                        {/* Add Option & AI Distractor Button */}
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
                            title="Generate 3 plausible incorrect options with AI"
                          >
                            <Wand2 className="w-3.5 h-3.5" />
                            <span>AI Suggest Distractors</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMediaModalQuestionId(q.id);
                              setMediaImageUrl(q.imageUrl || '');
                              setMediaImageCaption(q.imageCaption || '');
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
                              setCodeSnippetText(q.codeSnippet || '');
                              setCodeLanguage(q.codeLanguage || 'python');
                            }}
                            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Code className="w-3.5 h-3.5" />
                            <span>Attach Code</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Short Answer Editor */}
                    {q.type === 'fill_in_blank' && (
                      <div className="pl-6 space-y-2">
                        <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                          Short answer text input will be provided to participants.
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-500">Correct Answer:</span>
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
                    )}

                    {/* Paragraph / Open Explanation Editor */}
                    {q.type === 'open_explanation' && (
                      <div className="pl-6 space-y-2">
                        <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                          Long-answer text response box for essays and concept explanations.
                        </div>
                        <textarea
                          rows={2}
                          value={q.correct_answer}
                          onChange={(e) =>
                            handleUpdateQuestion(q.id, { correct_answer: e.target.value })
                          }
                          placeholder="Exemplar answer / grading rubric key points..."
                          className="w-full p-2.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                    )}

                    {/* Answer Key & Feedback Section (Active Card) */}
                    {isActive && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="font-bold text-slate-500 dark:text-slate-400">
                                Explanation &amp; Teaching Feedback:
                              </label>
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

          {/* Floating Action Palette (Google Forms Signature) */}
          <div className="sticky bottom-4 z-40 flex items-center justify-center">
            <div className="flex items-center gap-2 p-2 rounded-2xl bg-slate-900 text-white shadow-2xl border-2 border-slate-700 backdrop-blur-md flex-wrap justify-center">
              <button
                type="button"
                onClick={() => handleAddQuestion('multiple_choice')}
                className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Add Multiple Choice question"
              >
                <Plus className="w-4 h-4" />
                <span>Add Question</span>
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
                onClick={handleAddLikertScale}
                className="px-3 py-2 rounded-xl hover:bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Add 1-5 Confidence Scale Question"
              >
                <Sliders className="w-4 h-4 text-amber-400" />
                <span>Rating Scale</span>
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
                const userAns = previewAnswers[q.id];
                const isCorrect =
                  previewSubmitted &&
                  userAns &&
                  String(userAns).trim().toLowerCase() === q.correct_answer.trim().toLowerCase();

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
                        <div className="text-base font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {q.question} {q.required !== false && <span className="text-red-500">*</span>}
                        </div>
                      </div>
                      <span className="text-xs font-black text-slate-400 shrink-0">
                        {q.points || 5} pts
                      </span>
                    </div>

                    {/* Image Attachment in Preview */}
                    {q.imageUrl && (
                      <div className="space-y-1">
                        <img
                          src={q.imageUrl}
                          alt={q.imageCaption || 'Diagram'}
                          className="max-h-56 rounded-xl border border-slate-200 dark:border-slate-700 object-cover"
                        />
                      </div>
                    )}

                    {/* Multiple Choice Options */}
                    {q.type === 'multiple_choice' && (
                      <div className="space-y-2 pt-1">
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
                              <span className="flex-1">{opt}</span>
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

                    {/* Fill in Blank Input */}
                    {q.type === 'fill_in_blank' && (
                      <div className="pt-1">
                        <input
                          type="text"
                          disabled={previewSubmitted}
                          value={(userAns as string) || ''}
                          onChange={(e) => handleSelectPreviewOption(q.id, e.target.value)}
                          placeholder="Your answer..."
                          className="w-full sm:w-80 p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm focus:outline-none focus:border-purple-600"
                        />
                        {previewSubmitted && (
                          <div className="mt-2 text-xs font-bold text-emerald-600">
                            Correct Answer: {q.correct_answer}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Feedback Explanation */}
                    {previewSubmitted && q.explanation && (
                      <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 mt-2">
                        <strong>Feedback:</strong> {q.explanation}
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
                      {q.type.replace('_', ' ')}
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
                <span>3. Question Types &amp; Formats (8)</span>
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300 text-[11px] list-disc pl-4">
                <li>Multiple Choice with dynamic options</li>
                <li>Checkboxes (multi-select)</li>
                <li>Short Answer / Fill in the blank</li>
                <li>Paragraph essay / Open explanation</li>
                <li>True / False rapid binary format</li>
                <li>1-to-5 Likert confidence rating scale</li>
                <li>Code challenge with syntax formatting</li>
                <li>Dropdown selection</li>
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
                      imageCaption: mediaImageCaption,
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
                      codeLanguage,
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
    </div>
  );
};
