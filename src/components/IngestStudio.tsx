import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { apiFetch, safeReadJsonResponse } from '../lib/apiClient';
import { assembleIntelligentQuizFromBank } from '../services/questionBankClient';
import {
  Sparkles,
  FileText,
  Upload,
  Link2,
  BookOpen,
  X,
  ArrowRight,
  HelpCircle,
  Clock,
  Flame,
  CheckCircle2,
  BarChart3,
  Lightbulb,
  FileCode,
  Image as ImageIcon,
  Zap,
  Mic,
  Compass,
  Layers,
  GraduationCap,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Wand2,
  Minus,
  Plus,
  Globe,
  Check,
  Search,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import {
  PersonaType,
  QuestionType,
  DifficultyType,
  IngestFileInput,
  QuizResponse,
  AssessmentConfig,
  UserStats,
  ExamFormatId,
} from '../types/quiz';
import { PRESET_TOPICS, PresetTopic } from '../data/presets';
import { soundFx } from '../utils/audio';
import { useTheme } from '../context/ThemeContext';
import { RecommendedQuizzesSection } from './RecommendedQuizzesSection';
import { QuizHistoryRecord } from './HistoryView';
import { QuizTrackDetailDrawer, SelectedTrackInfo } from './QuizTrackDetailDrawer';
import { SUPPORTED_LANGUAGES, SupportedLanguage, getLanguageByCode } from '../data/languages';
import { QuizMeIcon } from './icons/QuizMeIcons';
import { LottieBadge } from './animations/LottieBadge';
import type { RouletteLaunchPayload } from './QuizRouletteModal';
import { FriendlyErrorAlert } from './ui/FriendlyErrorAlert';

const AudioRecorderStudio = React.lazy(() => import('./AudioRecorderStudio').then((m) => ({ default: m.AudioRecorderStudio })));
const QuizRouletteModal = React.lazy(() => import('./QuizRouletteModal').then((m) => ({ default: m.QuizRouletteModal })));
import {
  SpinHistoryEntry,
  createCombinatorialRouletteSlice,
  markSpinPlayedInHistory,
} from '../utils/rouletteEngine';
import { getLevelProgress, getDailyRetentionCheckIn } from '../utils/levelingSystem';
import { getWorldHeroArtwork } from '../utils/worldArtwork';
import {
  verifyDailyTriviaBlitzXp,
  getRewardedTriviaIdsToday,
  getDailyEffortVerificationStatus,
} from '../utils/xpIntegrity';
import { SavedQuizDocument } from '../services/firestore';
import { generateLiveInterleavedMixQuiz } from '../utils/adaptiveLearningEngine';
import {
  EXAM_FORMAT_CATALOG,
  getExamFormatSpec,
  generateLiveExamByFormat,
} from '../utils/examFormats';
import { IntelligentNote } from '../types/learningSystem';
import { IntelligentNotesViewer } from './IntelligentNotesViewer';
import type { AcademicProfile, QuestionStyle } from '../types/academicProfile';
import {
  DIFFICULTY_TIER_CATALOG,
  QUESTION_STYLE_CATALOG,
  SUBJECT_SPECIALIZATIONS,
} from '../data/academicCatalog';
import { buildCompactLearningContextForAI } from '../utils/personalLearningIntelligence';
import {
  getSpringTransition,
  getStaggerCardProps,
  getInteractiveTileProps,
  shouldAnimateUI,
} from '../utils/motionPresets';

interface IngestStudioProps {
  persona: PersonaType;
  onPersonaChange: (p: PersonaType) => void;
  onStartQuiz: (quiz: QuizResponse) => void;
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
  errorMessage: string | null;
  setErrorMessage: (err: string | null) => void;
  assessmentConfig: AssessmentConfig;
  onUpdateAssessmentConfig?: (newConfig: Partial<AssessmentConfig>) => void;
  onUpdateStats?: (newStats: Partial<UserStats>) => void;
  onOpenRawJsonModal?: (quiz: QuizResponse) => void;
  onOpenUploadQuiz?: () => void;
  onOpenTutor?: (questionId?: number) => void;
  onOpenLevelRoadmap?: () => void;
  onNavigateTab?: (tab: string) => void;
  academicProfile?: AcademicProfile | null;
  onOpenAcademicProfileModal?: () => void;
  customQuizzes?: SavedQuizDocument[];
  stats?: UserStats;
  historyRecords?: QuizHistoryRecord[];
}

export const IngestStudio: React.FC<IngestStudioProps> = ({
  persona,
  onPersonaChange,
  onStartQuiz,
  isLoading,
  setIsLoading,
  errorMessage,
  setErrorMessage,
  assessmentConfig,
  onUpdateAssessmentConfig,
  onUpdateStats,
  onOpenUploadQuiz,
  onOpenTutor,
  onOpenLevelRoadmap,
  onNavigateTab,
  academicProfile = null,
  onOpenAcademicProfileModal,
  customQuizzes = [],
  stats = {
    streak: 0,
    hearts: 5,
    maxHearts: 5,
    xp: 0,
    gems: 25,
    coins: 0,
    level: 1,
    quizzesCompleted: 0,
    totalCorrect: 0,
    totalQuestions: 0,
    badges: [],
  },
  historyRecords = [],
}) => {
  const { activeWorldMeta, resolvedTheme, effectivePalette, reducedMotion, animationStyle, graphicsMode } = useTheme();
  const studioArtwork = getWorldHeroArtwork(activeWorldMeta.id);
  const motionOpts = { reducedMotion, animationStyle, graphicsMode, osReducedMotion: false };
  const animateUI = shouldAnimateUI(motionOpts);
  const tileProps = getInteractiveTileProps(motionOpts);
  // Top-level Studio Workspace Organization: 'builder' | 'tracks' | 'recommended'
  const [studioSection, setStudioSection] = useState<'builder' | 'tracks' | 'recommended'>('builder');
  // Input Tabs: 'presets' | 'text' | 'file' | 'audio' | 'url' | 'exam' | 'notes_generator'
  const [activeTab, setActiveTab] = useState<'presets' | 'text' | 'file' | 'audio' | 'url' | 'exam' | 'notes_generator'>('text');
  const [inlineGeneratedNote, setInlineGeneratedNote] = useState<IntelligentNote | null>(null);
  const [isGeneratingNoteInline, setIsGeneratingNoteInline] = useState<boolean>(false);
  const selectedExamFormat: ExamFormatId = assessmentConfig.examFormat || 'waec';
  const activeExamSpec = getExamFormatSpec(selectedExamFormat);

  const handleGenerateInlineStudyNote = async (overrideTopic?: string) => {
    const rawTopic = (overrideTopic ?? inputText).trim() || `${activeExamSpec.shortName} Core Syllabus`;
    soundFx.playClick();
    setIsGeneratingNoteInline(true);
    setErrorMessage(null);
    const saveNoteToLibrary = (noteToSave: IntelligentNote) => {
      try {
        const raw = localStorage.getItem('quizme_intelligent_notes_library');
        const list: IntelligentNote[] = raw ? JSON.parse(raw) : [];
        const updated = [noteToSave, ...list.filter((n) => n.id !== noteToSave.id)];
        localStorage.setItem('quizme_intelligent_notes_library', JSON.stringify(updated));
      } catch {
        // ignore storage error
      }
    };
    try {
      const enrichedTopic =
        assessmentConfig.mode === 'exam'
          ? `${rawTopic} (${activeExamSpec.fullName} Syllabus, Key Formulas, Marking Scheme Keywords & Worked Examples)`
          : rawTopic;
      const res = await apiFetch('/api/intelligent-notes', {
        method: 'POST',
        body: JSON.stringify({
          topic: enrichedTopic,
          subject: activeExamSpec.shortName,
          sourceType: 'topic',
          contextDetails:
            assessmentConfig.mode === 'exam'
              ? `Tailor this study guide specifically for ${activeExamSpec.fullName} (${activeExamSpec.governingBody}). Highlight command words, marking scheme keywords, worked examples, and common candidate pitfalls.`
              : '',
          persona,
          learnerLevel: difficulty,
        }),
      });
      const data = await safeReadJsonResponse<any>(res);
      if (!res.ok || !data.success || !data.notes) {
        throw new Error(data.error || 'Failed to generate AI Study Notes.');
      }
      const note: IntelligentNote = {
        ...data.notes,
        id: `note_${Date.now()}`,
        sourceType: 'topic',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      saveNoteToLibrary(note);
      soundFx.playComplete();
      setInlineGeneratedNote(note);
    } catch (err: unknown) {
      soundFx.playIncorrect();
      const msg = err instanceof Error ? err.message : 'Unable to generate AI Study Notes right now.';
      setErrorMessage(`Study Notes Error: ${msg}`);
    } finally {
      setIsGeneratingNoteInline(false);
    }
  };

  const handleSelectExamFormat = (formatId: ExamFormatId) => {
    soundFx.playSelect();
    const spec = getExamFormatSpec(formatId);
    setSelectedQuestionTypes(spec.defaultQuestionTypes);
    setCalculatorEnabled(spec.calculatorAllowed);
    onUpdateAssessmentConfig?.({
      mode: 'exam',
      examFormat: formatId,
      timeLimitMinutes: spec.defaultTimeMinutes,
      passingScorePercent: spec.defaultPassingScore,
      allowHints: spec.allowHintsInExam,
      calculatorEnabled: spec.calculatorAllowed,
    });
  };
  const [showAllPresetsInBuilder, setShowAllPresetsInBuilder] = useState<boolean>(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESET_TOPICS[0]?.id || '');
  const [selectedTrackForDetail, setSelectedTrackForDetail] = useState<SelectedTrackInfo | null>(null);
  const [inputText, setInputText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<IngestFileInput[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [validationWarning, setValidationWarning] = useState<string | null>(null);
  const [isInputShaking, setIsInputShaking] = useState<boolean>(false);
  const [generationStep, setGenerationStep] = useState<string>('');

  const selectedPreset = PRESET_TOPICS.find((p) => p.id === selectedPresetId) || PRESET_TOPICS[0] || null;

  const handleOpenTrackDetail = (preset: PresetTopic) => {
    soundFx.playSelect();
    const quizData = persona === 'Teacher' ? preset.prebuiltTeacherQuiz : preset.prebuiltStudentQuiz;
    setSelectedTrackForDetail({
      id: preset.id,
      title: preset.title,
      description: preset.description,
      category: preset.category,
      pedagogical_topic: preset.pedagogical_topic,
      pedagogical_subtopic: preset.pedagogical_subtopic,
      inputText: preset.inputText,
      mediaUrl: preset.mediaUrl,
      quiz: quizData,
    });
  };

  // Assessment Options
  const [difficulty, setDifficulty] = useState<DifficultyType>('Intermediate');
  const [selectedSubject, setSelectedSubject] = useState<string>(
    academicProfile?.preferredSubjects?.[0] || 'General'
  );
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>(SUPPORTED_LANGUAGES[0]);
  const [isLangPickerOpen, setIsLangPickerOpen] = useState<boolean>(false);
  const [langSearch, setLangSearch] = useState<string>('');
  const [selectedQuestionTypes, setSelectedQuestionTypes] = useState<QuestionType[]>([
    'multiple_choice',
    'fill_in_blank',
    'open_explanation',
    'code_media_challenge',
  ]);
  const [selectedQuestionStyles, setSelectedQuestionStyles] = useState<QuestionStyle[]>([
    'multiple_choice',
    'fill_in_blank',
    'short_answer',
    'application',
  ]);

  const toggleQuestionStyle = (styleId: QuestionStyle) => {
    soundFx.playClick();
    if (selectedQuestionStyles.includes(styleId)) {
      if (selectedQuestionStyles.length === 1) {
        setErrorMessage('Keep at least one question type active.');
        return;
      }
      setSelectedQuestionStyles(selectedQuestionStyles.filter((s) => s !== styleId));
    } else {
      setSelectedQuestionStyles([...selectedQuestionStyles, styleId]);
      // Ensure underlying transport types include the matching renderer
      const meta = QUESTION_STYLE_CATALOG.find((c) => c.id === styleId);
      if (meta && !selectedQuestionTypes.includes(meta.legacyType)) {
        setSelectedQuestionTypes((prev) => [...prev, meta.legacyType]);
      }
    }
    setErrorMessage(null);
  };

  // Enhanced Prompter Flexibility Options (User Request)
  const [showAdvancedPrompter, setShowAdvancedPrompter] = useState<boolean>(false);
  const [calculatorEnabled, setCalculatorEnabled] = useState<boolean>(true);
  const [dictionaryEnabled, setDictionaryEnabled] = useState<boolean>(true);
  const [miniTriviaIndex, setMiniTriviaIndex] = useState<number>(0);
  const [miniTriviaSelected, setMiniTriviaSelected] = useState<string | null>(null);
  const [miniTriviaSolvedIds, setMiniTriviaSolvedIds] = useState<number[]>(() =>
    getRewardedTriviaIdsToday()
  );
  const [miniTriviaNotice, setMiniTriviaNotice] = useState<string | null>(null);

  const MINI_TRIVIA_QUESTIONS = [
    {
      id: 1,
      badge: 'All-Ages Wonder',
      q: 'Which planet in our solar system spins clockwise (backwards compared to Earth)?',
      options: ['Mars', 'Venus', 'Jupiter', 'Saturn'],
      answer: 'Venus',
      fact: 'Venus rotates backwards so slowly that one day on Venus is longer than its entire year!',
    },
    {
      id: 2,
      badge: 'Ocean Mystery',
      q: 'How many hearts does a giant Pacific octopus have?',
      options: ['1 Heart', '2 Hearts', '3 Hearts', '8 Hearts'],
      answer: '3 Hearts',
      fact: 'Two hearts pump blood to the gills, and a third pumps it to the rest of the body!',
    },
    {
      id: 3,
      badge: 'Brain Teaser',
      q: 'What is the only number spelled in English with its letters in alphabetical order?',
      options: ['Eight', 'Forty', 'Ten', 'Five'],
      answer: 'Forty',
      fact: 'F-O-R-T-Y is in exact A-to-Z alphabetical order!',
    },
    {
      id: 4,
      badge: 'Tech & Science',
      q: 'Roughly how long does it take sunlight to travel from the Sun to Earth?',
      options: ['8 Seconds', '8 Minutes', '8 Hours', 'Instant'],
      answer: '8 Minutes',
      fact: 'Light travels at ~300,000 km/s, reaching Earth in about 8 minutes and 20 seconds!',
    },
  ];
  const currentMiniTrivia = MINI_TRIVIA_QUESTIONS[miniTriviaIndex % MINI_TRIVIA_QUESTIONS.length];
  const [customInstructions, setCustomInstructions] = useState<string>('');
  const [promptStyle, setPromptStyle] = useState<string>('Standard');
  const [targetAudience, setTargetAudience] = useState<string>('All Ages / Family Fun');
  const [creativityLevel, setCreativityLevel] = useState<number>(0.7);
  const [intelligenceScope, setIntelligenceScope] = useState<string>('omniscient_synthesis');
  const [focusSubtopics, setFocusSubtopics] = useState<string>('');
  const [isResearching, setIsResearching] = useState<boolean>(false);
  const [researchPreview, setResearchPreview] = useState<{
    query: string;
    answer: string;
    sources: Array<{ title: string; url: string }>;
    urlsAnalyzed?: string[];
    latencyMs?: number;
    depth: 'rapid' | 'deep';
  } | null>(null);

  const handleQuickWebResearch = async (depth: 'rapid' | 'deep' = 'rapid') => {
    const query = (inputText.trim() || mediaUrl.trim()).trim();
    if (!query || isResearching) return;
    soundFx.playClick();
    setIsResearching(true);
    setErrorMessage(null);

    try {
      const resp = await apiFetch('/api/gemini/research', {
        method: 'POST',
        body: JSON.stringify({
          query,
          depth,
          urls: mediaUrl.trim() ? [mediaUrl.trim()] : undefined,
        }),
      });
      const data = await safeReadJsonResponse<any>(resp);
      if (!resp.ok || !data.success || !data.research) {
        throw new Error(data.error || 'Research request failed');
      }
      setResearchPreview({
        query,
        answer: data.research.answer,
        sources: data.research.sources || [],
        urlsAnalyzed: data.research.urlsAnalyzed || [],
        latencyMs: data.research.latencyMs,
        depth,
      });
      soundFx.playSelect();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to run web research right now.');
    } finally {
      setIsResearching(false);
    }
  };

  const PROMPT_MODIFIERS = [
    { icon: 'sparkles', label: 'Family Fun Trivia Style', text: 'Frame questions with fascinating curiosities, fun facts, and lively historical anecdotes that engage players of all ages.' },
    { icon: 'bulb', label: 'Kid-Friendly Analogies', text: 'Use colorful, vivid real-world analogies, friendly vocabulary, supportive hints, and positive encouragement for younger learners.' },
    { icon: 'atom', label: 'Clinical & Case Vignettes', text: 'Structure questions around realistic clinical/practical case scenarios with patient/user details.' },
    { icon: 'brain', label: 'Deep First Principles', text: 'Emphasize fundamental "why" mechanisms, derivation, and underlying physical or conceptual laws.' },
    { icon: 'bolt', label: 'High-Yield Exam Cram', text: 'Focus strictly on high-probability questions frequently tested on board and certification exams.' },
    { icon: 'search', label: 'Tricky Edge Cases & Traps', text: 'Include plausible counter-intuitive distractors that expose common student misconceptions.' },
    { icon: 'bulb', label: 'Mnemonics & Memory Hooks', text: 'Incorporate memorable acronyms, rhymes, or visual mental models into explanations.' },
    { icon: 'code', label: 'Code Bug Hunting', text: 'Provide realistic code snippets containing subtle bugs, performance bottlenecks, or syntax pitfalls.' },
  ];

  const handleApplyModifier = (modifierText: string) => {
    soundFx.playSelect();
    setCustomInstructions((prev) => {
      const clean = prev.trim();
      if (!clean) return modifierText;
      if (clean.includes(modifierText)) return prev;
      return `${clean}\n• ${modifierText}`;
    });
    setShowAdvancedPrompter(true);
  };

  // Keyboard shortcut listener (Cmd/Ctrl + Enter to generate)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isLoading) {
        e.preventDefault();
        handleGenerateQuiz();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inputText, mediaUrl, uploadedFiles, selectedQuestionTypes, difficulty, questionCount, isLoading]);

  const QUICK_STARTER_TOPICS = [
    { label: 'Space & Black Holes', prompt: 'Mind-Blowing Space & Black Holes: Supernovas, exoplanets, galaxies, and astronaut life', icon: 'rocket', color: 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800' },
    { label: 'World Trivia & Wonders', prompt: 'Amazing World Wonders, Geography, Cultural Traditions, and Record-Breaking Landmarks', icon: 'globe', color: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' },
    { label: 'Ancient Myths & Legends', prompt: 'Greek, Norse, and Egyptian Mythology: Legendary gods, heroes, creatures, and epic tales', icon: 'bolt', color: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' },
    { label: 'Brain Riddles & Logic', prompt: 'Clever Brain Teasers, Lateral Thinking Puzzles, Pattern Logic, and Word Riddles for All Ages', icon: 'puzzle', color: 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800' },
    { label: 'Ocean & Wildlife', prompt: 'Incredible Animals & Deep Ocean Mysteries: Bioluminescent creatures, rainforests, and animal superpowers', icon: 'globe', color: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' },
    { label: 'Coding & Tech Future', prompt: 'Modern Computer Science, AI Breakthroughs, Cybersecurity, and Software Engineering Fundamentals', icon: 'code', color: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800' },
  ];

  const [showRouletteModal, setShowRouletteModal] = useState(false);
  const [surpriseNotice, setSurpriseNotice] = useState<{
    topic: string;
    domain: string;
    archetype: string;
    difficulty: string;
  } | null>(null);

  const handleSurpriseMe = () => {
    soundFx.playPop();
    const slice = createCombinatorialRouletteSlice({ filter: 'all' });
    setActiveTab('text');
    setInputText(slice.prompt);
    setDifficulty(slice.difficulty);
    setSelectedQuestionStyles(slice.archetype.questionStyles);
    setSelectedQuestionTypes(slice.archetype.questionTypes);
    setSurpriseNotice({
      topic: slice.topic,
      domain: slice.domain,
      archetype: slice.archetype.label,
      difficulty: slice.difficulty,
    });
    setValidationWarning(null);
    setErrorMessage(null);
  };

  const handleLaunchSmartBankMix = async () => {
    if (isLoading) return;
    soundFx.playClick();
    setErrorMessage(null);
    setValidationWarning(null);
    setIsLoading(true);
    setGenerationStep('Assembling spaced-repetition quiz from Verified Question Bank...');
    try {
      const result = await assembleIntelligentQuizFromBank({
        subject: selectedSubject !== 'General' ? selectedSubject : undefined,
        topic: inputText.trim() ? inputText.trim().slice(0, 80) : undefined,
        difficulty,
        questionCount: Math.max(3, Math.min(20, questionCount)),
        persona,
        progressDifficulty: true,
        allowAiTopUp: true,
      });
      soundFx.playComplete();
      onStartQuiz({
        ...result.quiz,
        calculatorEnabled,
        dictionaryEnabled,
      });
    } catch (err) {
      soundFx.playIncorrect();
      setErrorMessage(err instanceof Error ? err.message : 'Unable to assemble Smart Bank quiz.');
    } finally {
      setIsLoading(false);
      setGenerationStep('');
    }
  };

  const handleCustomizeTopic = (prompt: string, diff: DifficultyType, types: QuestionType[]) => {
    setStudioSection('builder');
    setActiveTab('text');
    setInputText(prompt);
    setDifficulty(diff);
    if (types && types.length > 0) {
      setSelectedQuestionTypes(types);
    }
    const creationCard = document.getElementById('creation-card-main');
    if (creationCard) {
      creationCard.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // File Upload Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64Data = reader.result as string;
        setUploadedFiles((prev) => [
          ...prev,
          {
            name: file.name,
            size: file.size,
            mimeType: file.type || 'text/plain',
            base64Data,
          },
        ]);
        soundFx.playClick();
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
    soundFx.playClick();
  };

  const toggleQuestionType = (type: QuestionType) => {
    soundFx.playClick();
    if (selectedQuestionTypes.includes(type)) {
      if (selectedQuestionTypes.length === 1) {
        setErrorMessage('Please keep at least one question type selected.');
        return;
      }
      setSelectedQuestionTypes(selectedQuestionTypes.filter((t) => t !== type));
    } else {
      setSelectedQuestionTypes([...selectedQuestionTypes, type]);
    }
    setErrorMessage(null);
  };

  const handleLoadPreset = (preset: PresetTopic) => {
    soundFx.playClick();
    setSelectedPresetId(preset.id);
    setInputText(preset.inputText);
    setMediaUrl(preset.mediaUrl || '');
    setSelectedQuestionTypes(preset.suggestedTypes);
    setErrorMessage(null);
    setValidationWarning(null);

    const quizToUse = persona === 'Teacher' ? preset.prebuiltTeacherQuiz : preset.prebuiltStudentQuiz;
    onStartQuiz(quizToUse);
  };

  const handleAudioRecorded = (file: IngestFileInput) => {
    setUploadedFiles((prev) => {
      const filtered = prev.filter((f) => f.name !== file.name);
      return [...filtered, file];
    });
    setErrorMessage(null);
  };

  const handleDirectAudioGeneration = async (audioFile: IngestFileInput) => {
    soundFx.playClick();
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const response = await apiFetch('/api/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          inputText: inputText.trim() ? inputText : 'Voice recording / spoken study notes provided in attached audio file.',
          mediaUrl,
          files: [audioFile],
          persona,
          questionTypes: selectedQuestionTypes.length > 0 ? selectedQuestionTypes : ['multiple_choice'],
          questionStyles: selectedQuestionStyles,
          difficulty,
          questionCount,
          subject: selectedSubject,
          academicProfile: academicProfile || undefined,
          personalLearningContext: buildCompactLearningContextForAI(),
          customInstructions: customInstructions.trim() || undefined,
          promptStyle,
          targetAudience,
          focusSubtopics: focusSubtopics.trim() || undefined,
          creativityLevel,
          intelligenceScope,
          language: selectedLanguage.code,
          languageName: selectedLanguage.name,
        }),
      });

      const data = await safeReadJsonResponse<any>(response);

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Could not generate quiz from recorded audio. Please try again.');
      }

      soundFx.playComplete();
      onStartQuiz(data.quiz);
    } catch (err: unknown) {
      const error = err as Error;
      soundFx.playIncorrect();
      setErrorMessage(`Audio Assessment Error: ${error.message || 'Could not process audio.'}`);
    } finally {
      setIsLoading(false);
    }
  };

  interface GenerateQuizOverride {
    prompt?: string;
    questionTypes?: QuestionType[];
    questionStyles?: QuestionStyle[];
    difficulty?: DifficultyType;
    questionCount?: number;
    subject?: string;
    quizArchetype?: string;
    noveltyDirectives?: string;
    avoidTopics?: string[];
    varietySeed?: string;
    spinId?: string;
  }

  const handleGenerateQuiz = async (overrideArg?: string | GenerateQuizOverride) => {
    soundFx.playClick();
    setErrorMessage(null);
    setValidationWarning(null);

    const overrideConfig: GenerateQuizOverride =
      typeof overrideArg === 'string' ? { prompt: overrideArg } : overrideArg || {};

    // Determine effective topic text:
    let effectiveText = (
      overrideConfig.prompt !== undefined ? overrideConfig.prompt : inputText
    ).trim();
    const hasFiles = uploadedFiles.length > 0;
    const hasUrl = mediaUrl.trim().length > 0;

    // If no text was manually provided, and on presets or exam tab - use the selected preset or exam topic!
    if (!effectiveText && !hasFiles && !hasUrl) {
      if (activeTab === 'presets' && selectedPreset) {
        effectiveText = selectedPreset.inputText;
      } else if (activeTab === 'exam' || assessmentConfig.mode === 'exam') {
        effectiveText = activeExamSpec.sampleTopics[0] || `${activeExamSpec.fullName} Comprehensive Mock Examination`;
      }
    }

    // Inject Exam Format Blueprint Directive when in Exam Mode or Exam tab
    const isExamRun = !overrideConfig.spinId && (activeTab === 'exam' || assessmentConfig.mode === 'exam');
    const combinedInstructions = [
      customInstructions.trim(),
      isExamRun
        ? `[OFFICIAL EXAM FORMAT BLUEPRINT — ${activeExamSpec.fullName.toUpperCase()}]: ${activeExamSpec.aiBlueprintDirective} Structure Paper: ${activeExamSpec.paperStructure}. Grading Scale: ${activeExamSpec.gradingScaleLabel}.`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (!effectiveText && !hasFiles && !hasUrl) {
      soundFx.playIncorrect();
      const warning = 'Please enter a subject, custom notes, upload a file, or pick a starter topic below.';
      setValidationWarning(warning);
      setErrorMessage(warning);
      setIsInputShaking(true);
      setTimeout(() => setIsInputShaking(false), 800);

      if (activeTab === 'text') {
        const inputEl = document.getElementById('notes-input');
        if (inputEl) {
          inputEl.focus();
        }
      }
      return;
    }

    const effectiveDifficulty = overrideConfig.difficulty || difficulty;
    const effectiveCount = overrideConfig.questionCount || questionCount;
    const effectiveSubject = overrideConfig.subject || selectedSubject;
    const effectiveStyles =
      overrideConfig.questionStyles && overrideConfig.questionStyles.length > 0
        ? overrideConfig.questionStyles
        : selectedQuestionStyles;

    // Auto-fallback question formats if none selected
    const typesToUse =
      overrideConfig.questionTypes && overrideConfig.questionTypes.length > 0
        ? overrideConfig.questionTypes
        : selectedQuestionTypes.length > 0
          ? selectedQuestionTypes
          : (['multiple_choice', 'fill_in_blank'] as QuestionType[]);

    setIsLoading(true);
    const numBatches = effectiveCount > 15 ? Math.ceil(effectiveCount / 15) : 1;
    setGenerationStep(
      effectiveCount > 30
        ? `Launching ${numBatches} parallel AI pillars for ${effectiveCount} questions...`
        : 'Analyzing topic & mapping cognitive scope...'
    );

    const stepTimer1 = setTimeout(() => {
      setGenerationStep(
        effectiveCount > 30
          ? `Synthesizing ${effectiveCount} unique questions & misconception distractors...`
          : 'Writing questions, rationales & helpful hints...'
      );
    }, 1500);

    const stepTimer2 = setTimeout(() => {
      setGenerationStep(`Finalizing ${effectiveCount}-question deck & study guide...`);
    }, 3200);

    try {
      const response = await apiFetch('/api/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          inputText: effectiveText,
          mediaUrl,
          files: uploadedFiles,
          persona,
          questionTypes: typesToUse,
          questionStyles: effectiveStyles,
          difficulty: effectiveDifficulty,
          questionCount: effectiveCount,
          subject: effectiveSubject,
          academicProfile: academicProfile || undefined,
          personalLearningContext: buildCompactLearningContextForAI(),
          customInstructions: combinedInstructions || undefined,
          promptStyle: isExamRun ? 'Exam Cram & High-Yield' : promptStyle,
          targetAudience,
          focusSubtopics: focusSubtopics.trim() || undefined,
          creativityLevel,
          intelligenceScope: isExamRun ? 'exam_olympiad_rigor' : intelligenceScope,
          language: selectedLanguage.code,
          languageName: selectedLanguage.name,
          avoidTopics: overrideConfig.avoidTopics,
          quizArchetype: overrideConfig.quizArchetype,
          varietySeed: overrideConfig.varietySeed,
          noveltyDirectives: overrideConfig.noveltyDirectives,
        }),
      });

      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);

      const data = await safeReadJsonResponse<any>(response);

      if (!response.ok || !data.success || !data.quiz) {
        throw new Error(data.error || 'Could not generate quiz from AI. Please try again.');
      }

      if (overrideConfig.spinId) {
        markSpinPlayedInHistory(overrideConfig.spinId, data.quiz.quiz_title);
      }

      soundFx.playComplete();
      onStartQuiz({
        ...data.quiz,
        examFormat: isExamRun ? selectedExamFormat : data.quiz.examFormat,
        calculatorEnabled,
        dictionaryEnabled,
      });
    } catch (err: unknown) {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      const error = err as Error;
      soundFx.playIncorrect();
      setErrorMessage(error.message || 'Unable to generate quiz. Please refine your prompt and try again.');
    } finally {
      setIsLoading(false);
      setGenerationStep('');
    }
  };

  const handleLaunchQuizFromRoulette = (payload: RouletteLaunchPayload) => {
    const { spinEntry, avoidTopics, varietySeed } = payload;
    setActiveTab('text');
    setInputText(spinEntry.prompt);
    setDifficulty(spinEntry.difficulty);
    setQuestionCount(spinEntry.recommendedCount);
    setSelectedQuestionStyles(spinEntry.questionStyles);
    setSelectedQuestionTypes(spinEntry.questionTypes);
    setShowRouletteModal(false);

    void handleGenerateQuiz({
      prompt: spinEntry.prompt,
      difficulty: spinEntry.difficulty,
      questionCount: spinEntry.recommendedCount,
      questionStyles: spinEntry.questionStyles,
      questionTypes: spinEntry.questionTypes,
      subject: spinEntry.domain,
      quizArchetype: spinEntry.archetypeLabel,
      noveltyDirectives: spinEntry.twist,
      avoidTopics,
      varietySeed,
      spinId: spinEntry.id,
    });
  };

  const handleCustomizeSpinInBuilder = (spinEntry: SpinHistoryEntry) => {
    setStudioSection('builder');
    setActiveTab('text');
    setInputText(spinEntry.prompt);
    setDifficulty(spinEntry.difficulty);
    setQuestionCount(spinEntry.recommendedCount);
    setSelectedQuestionStyles(spinEntry.questionStyles);
    setSelectedQuestionTypes(spinEntry.questionTypes);
    setShowRouletteModal(false);
  };

  const lvlInfo = getLevelProgress(stats.xp || 0, stats.streak || 1);
  const dailyCheckIn = getDailyRetentionCheckIn();
  const currentLevel = lvlInfo.level;
  const levelProgressPct = lvlInfo.progressPercent;
  const accuracyPct =
    stats.totalQuestions > 0 ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100) : 100;

  const displayedPresets = showAllPresetsInBuilder ? PRESET_TOPICS : PRESET_TOPICS.slice(0, 4);

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-8 pb-12">
      {/* 1. ILLUSTRATED QUIZ STUDIO COMMAND BANNER */}
      <div className="qm-hero-banner qm-ambient-glow-border rounded-3xl p-6 sm:p-8 text-white transition-colors">
        <img
          src={studioArtwork.imageSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
          style={{ objectPosition: studioArtwork.objectPosition }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: resolvedTheme === 'dark' ? studioArtwork.scrimDark : studioArtwork.scrimLight,
          }}
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-white/90">
              <span className="qm-lottie-medallion w-10 h-10 bg-white/15 border border-white/25 backdrop-blur-md shrink-0">
                <LottieBadge name="zap" size={28} ariaLabel="Quiz Studio" />
              </span>
              <span className="text-amber-300 font-extrabold uppercase tracking-wider text-[11px]">
                Quiz Studio · {activeWorldMeta.name}
              </span>
              <span className="text-white/40">·</span>
              <span className="tabular-nums text-amber-200 font-bold">
                {stats.streak}d Streak
              </span>
              <span className="text-white/40">·</span>
              <span className="tabular-nums text-emerald-300 font-bold">
                Lv.{currentLevel} ({stats.xp.toLocaleString()} XP Verified)
              </span>
            </div>

            <h1 className="qm-display text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-tight text-white text-balance">
              Master any subject with{' '}
              <span className="text-amber-300">
                1 to 100 smart questions
              </span>{' '}
              in seconds.
            </h1>
            <p className="text-xs sm:text-sm text-white/85 font-medium max-w-xl leading-relaxed">
              Multi-disciplinary AI synthesis across 12 cognitive dimensions, interactive challenges, and effort-verified XP progression.
            </p>
          </div>

          {/* Focused Studio Action Cluster */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playPop();
                setShowRouletteModal(true);
              }}
              className="h-11 px-4 rounded-xl bg-amber-300 hover:bg-amber-200 text-slate-950 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer flex items-center gap-2 shadow-md ring-1 ring-white/30 whitespace-nowrap"
            >
              <QuizMeIcon name="roulette" className="w-4 h-4 shrink-0" />
              <span>Infinite Roulette</span>
            </button>
            <button
              type="button"
              onClick={handleSurpriseMe}
              className="h-11 px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white border border-white/30 text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <QuizMeIcon name="dice" className="w-4 h-4 shrink-0" />
              <span>Surprise Me</span>
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleLaunchSmartBankMix()}
              className="h-11 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer flex items-center gap-1.5 shadow-md ring-1 ring-white/30 whitespace-nowrap disabled:opacity-50"
              title="Reuses verified questions with SM-2 spaced repetition & underused priority"
            >
              <QuizMeIcon name="brain" className="w-4 h-4 shrink-0" />
              <span>Smart Mix</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setStudioSection(studioSection === 'tracks' ? 'builder' : 'tracks');
              }}
              className="h-11 px-3.5 rounded-xl bg-black/35 hover:bg-black/50 backdrop-blur-md text-white/95 border border-white/20 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              {studioSection === 'tracks' ? '← Builder' : `Saved Decks (${customQuizzes.length})`}
            </button>
          </div>
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <FriendlyErrorAlert
          error={errorMessage}
          contextLabel="Quiz studio"
          isRetrying={isLoading}
          onRetry={() => void handleGenerateQuiz()}
          secondaryAction={{
            label: 'Try Smart Mix',
            onClick: () => {
              setErrorMessage(null);
              void handleLaunchSmartBankMix();
            },
          }}
          onDismiss={() => setErrorMessage(null)}
        />
      )}

      {/* VIEW 3: Dedicated Personalized Recommendations View */}
      {studioSection === 'recommended' && (
        <RecommendedQuizzesSection
          persona={persona}
          stats={stats}
          historyRecords={historyRecords}
          onStartQuiz={onStartQuiz}
          onCustomizeTopic={handleCustomizeTopic}
          onOpenTutor={onOpenTutor}
        />
      )}

      {/* VIEW 2: Dedicated Saved Quiz Decks View */}
      {studioSection === 'tracks' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black flex items-center gap-2" style={{ color: 'var(--qm-text)' }}>
                <span>Saved &amp; Community Quiz Decks</span>
                <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--qm-primary-text)' }}>
                  · {customQuizzes.length} Decks
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Launch any saved quiz deck immediately or create a new AI quiz in the Studio Builder.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setStudioSection('builder');
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer self-start sm:self-center"
            >
              ← Back to Studio Builder
            </button>
          </div>

          {customQuizzes.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <h4 className="text-base font-black text-slate-900 dark:text-white">
                No quizzes available
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                There are no saved quizzes in your database yet. Create a new AI quiz from any topic or upload a quiz file to get started!
              </p>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setStudioSection('builder');
                  setActiveTab('text');
                }}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer shadow-xs transition-colors"
              >
                + Create Your First Quiz
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {customQuizzes.map((q) => (
                <div
                  key={q.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 hover:border-indigo-400 transition-all text-left flex flex-col justify-between relative overflow-hidden"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        {q.difficulty} · {q.questions.length} Qs
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        By {q.creatorName || 'Scholar'}
                      </span>
                    </div>
                    <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                      {q.quiz_title}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {q.summary}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-700/60">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onStartQuiz({
                          app_name: 'Quiz Me!',
                          persona: q.persona || persona,
                          quiz_title: q.quiz_title,
                          summary: q.summary,
                          difficulty: q.difficulty,
                          questions: q.questions,
                          study_guide: q.study_guide,
                          tags: q.tags,
                        });
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-300" />
                      <span>Play Quiz Deck</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 1: Modern Quiz Lounge & Bento Game Hub */}
      {studioSection === 'builder' && (
        <div className="space-y-6">
          {/* ZONE A: CENTER-STAGE SPOTLIGHT QUIZ LAUNCHER OMNIBOX */}
          <div
            id="creation-card-main"
            className="qm-spotlight-shell rounded-2xl border overflow-hidden transition-colors min-w-0"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <div className="h-[3px] w-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500" />
            {/* Source Mode Switcher Bar */}
            <div
              className="flex flex-wrap items-center justify-between border-b px-3.5 sm:px-5 py-3 gap-2"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
              }}
            >
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                {[
                  { id: 'text', icon: 'sparkles', label: 'Any Topic' },
                  { id: 'exam', icon: 'graduation', label: 'Exam Mode' },
                  { id: 'notes_generator', icon: 'document', label: 'Notes Generator' },
                  { id: 'presets', icon: 'target', label: 'Starter Decks' },
                  { id: 'file', icon: 'document', label: 'Upload PDF / Doc' },
                  { id: 'audio', icon: 'mic', label: 'Voice Prompt' },
                  { id: 'url', icon: 'video', label: 'YouTube / Web' },
                ].map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      id={`tab-select-${tab.id}`}
                      onClick={() => {
                        soundFx.playClick();
                        setActiveTab(tab.id as 'presets' | 'text' | 'file' | 'audio' | 'url' | 'exam' | 'notes_generator');
                        if (tab.id === 'exam' && onUpdateAssessmentConfig) {
                          onUpdateAssessmentConfig({
                            mode: 'exam',
                            examFormat: selectedExamFormat,
                          });
                        }
                      }}
                      className={`relative px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                        isActive ? 'text-white' : 'hover:brightness-95'
                      }`}
                      style={!isActive ? { color: 'var(--qm-text-secondary)' } : undefined}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={animateUI ? 'studio-source-tab' : undefined}
                          transition={getSpringTransition(animationStyle)}
                          className={`absolute inset-0 rounded-lg shadow-2xs ${
                            tab.id === 'exam'
                              ? 'bg-rose-600'
                              : tab.id === 'notes_generator'
                              ? 'bg-emerald-600'
                              : 'bg-indigo-600'
                          }`}
                        />
                      )}
                      <QuizMeIcon name={tab.icon} className="w-3.5 h-3.5 relative z-10 shrink-0" />
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {onOpenUploadQuiz && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onOpenUploadQuiz();
                  }}
                  className="ml-auto px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:brightness-95 inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text-secondary)',
                  }}
                  title="Import a saved Quiz JSON or text file"
                >
                  <QuizMeIcon name="folder" className="w-3.5 h-3.5 shrink-0" />
                  <span>Import</span>
                </button>
              )}
            </div>

            {/* Spotlight Body */}
            <div className="p-5 sm:p-6">
              <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={animateUI ? { opacity: 0, y: 10 } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
              {/* Tab 1: Saved & Community Quizzes */}
              {activeTab === 'presets' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black flex items-center gap-2" style={{ color: 'var(--qm-text)' }}>
                        <span>Saved &amp; Community Quizzes</span>
                        <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--qm-primary-text)' }}>
                          · {customQuizzes.length} Available
                        </span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Pick any saved quiz deck below to start right away.
                      </p>
                    </div>
                  </div>

                  {customQuizzes.length === 0 ? (
                    <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 text-center space-y-2.5">
                      <div className="text-sm font-black text-slate-900 dark:text-white">
                        No quizzes available
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        No saved quizzes are currently in the database. Switch to "Any Topic" to generate an AI quiz in seconds!
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setActiveTab('text');
                        }}
                        className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5"
                      >
                        <QuizMeIcon name="sparkles" className="w-3.5 h-3.5 shrink-0" />
                        <span>Generate a Quiz Now</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {customQuizzes.slice(0, 8).map((q, qIdx) => (
                        <motion.div
                          key={q.id}
                          {...getStaggerCardProps(qIdx, motionOpts)}
                          {...tileProps}
                          onClick={() => {
                            soundFx.playClick();
                            onStartQuiz({
                              app_name: 'Quiz Me!',
                              persona: q.persona || persona,
                              quiz_title: q.quiz_title,
                              summary: q.summary,
                              difficulty: q.difficulty,
                              questions: q.questions,
                              study_guide: q.study_guide,
                              tags: q.tags,
                            });
                          }}
                          className="arcade-card p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 hover:border-indigo-400 transition-colors text-left cursor-pointer relative flex flex-col justify-between overflow-hidden"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                              <span>{q.difficulty}</span>
                              <span className="tabular-nums inline-flex items-center gap-1">
                                <QuizMeIcon name="bolt" className="w-3 h-3 shrink-0" />
                                {q.questions.length} Qs
                              </span>
                            </div>
                            <div className="font-extrabold text-sm text-slate-900 dark:text-white line-clamp-1">
                              {q.quiz_title}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                              {q.summary}
                            </p>
                          </div>
                          <div className="mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-700/60">
                            <span className="w-full py-1.5 px-2 rounded-xl bg-indigo-600 text-white text-[11px] font-black flex items-center justify-center gap-1">
                              <Zap className="w-3 h-3 text-amber-300" />
                              <span>Play Now</span>
                            </span>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Official Exam Mode (Checkpoint, WAEC, JAMB, NECO, IGCSE, SAT, AP/IB) */}
              {activeTab === 'exam' && (
                <div className="space-y-4">
                  {/* Exam Mode Header & Strict vs Guided Toggle */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="text-amber-700 dark:text-amber-300 uppercase tracking-wider text-[11px] font-extrabold">
                          Official Exam Mode
                        </span>
                        <span className="text-slate-300 dark:text-white/30">·</span>
                        <span className="text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
                          <QuizMeIcon name={activeExamSpec.badgeEmoji} className="w-3.5 h-3.5 shrink-0" />
                          <span>{activeExamSpec.shortName} · {activeExamSpec.gradingScaleLabel}</span>
                        </span>
                      </div>
                      <h3 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white">
                        Choose Your Examination Board Format
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-indigo-200/90">
                        Configures authentic question styles, command words, paper structure, timers, and official grading scales.
                      </p>
                    </div>

                    {/* Feedback Timing Switcher & Past Papers Hub Link for Exam Mode */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
                      {onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onNavigateTab('past_papers');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 dark:bg-amber-300 dark:hover:bg-amber-200 text-slate-950 text-xs font-extrabold cursor-pointer flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <QuizMeIcon name="book" className="w-3.5 h-3.5 shrink-0" />
                          <span>Past Papers &amp; Books</span>
                        </button>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-950/70 p-1 rounded-xl border border-slate-200 dark:border-white/15">
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playSelect();
                            onUpdateAssessmentConfig?.({
                              mode: 'exam',
                              feedbackTiming: 'deferred',
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                            assessmentConfig.feedbackTiming === 'deferred'
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                          }`}
                          title="Withholds answers and mark scheme until you submit the entire exam paper"
                        >
                          <QuizMeIcon name="checklist" className="w-3.5 h-3.5 shrink-0" />
                          <span>Strict Proctored Exam</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playSelect();
                            onUpdateAssessmentConfig?.({
                              mode: 'exam',
                              feedbackTiming: 'instant',
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                            assessmentConfig.feedbackTiming === 'instant'
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                          }`}
                          title="Shows official mark scheme explanation after each question"
                        >
                          <QuizMeIcon name="bulb" className="w-3.5 h-3.5 shrink-0" />
                          <span>Guided Past-Paper Drill</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Standardized Exam Format Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {EXAM_FORMAT_CATALOG.map((fmt, fmtIdx) => {
                      const isPicked = selectedExamFormat === fmt.id;
                      return (
                        <motion.button
                          key={fmt.id}
                          type="button"
                          {...getStaggerCardProps(fmtIdx, motionOpts, 0.04)}
                          {...tileProps}
                          onClick={() => handleSelectExamFormat(fmt.id)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 relative overflow-hidden ${
                            isPicked
                              ? 'border-indigo-600 dark:border-amber-400 bg-indigo-50/90 dark:bg-indigo-950/70 shadow-sm ring-2 ring-indigo-500/25'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-indigo-400'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1.5 mb-1.5">
                              <span className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-amber-300 border border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-center">
                                <QuizMeIcon name={fmt.badgeEmoji} className="w-4 h-4" />
                              </span>
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                                  isPicked
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {fmt.regionTag}
                              </span>
                            </div>
                            <div className="text-sm font-black text-slate-900 dark:text-white">
                              {fmt.shortName}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 leading-snug">
                              {fmt.description}
                            </p>
                          </div>
                          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-[10px] font-extrabold text-indigo-700 dark:text-amber-300">
                            <span className="truncate">{fmt.gradingScaleLabel}</span>
                            {isPicked && <span className="shrink-0 ml-1">ACTIVE</span>}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Active Exam Format Blueprint & Instant Launch / Custom Topic Generator */}
                  <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/40 dark:bg-slate-900/90 space-y-3.5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                            <QuizMeIcon name={activeExamSpec.badgeEmoji} className="w-4 h-4 text-indigo-600 dark:text-amber-300 shrink-0" />
                            <span>{activeExamSpec.fullName}</span>
                          </span>
                          <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                            · {activeExamSpec.paperStructure}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          <strong>Grading:</strong> {activeExamSpec.gradingScaleLabel} ·{' '}
                          <strong>Time:</strong> {activeExamSpec.defaultTimeMinutes}m ·{' '}
                          <strong>Pass Mark:</strong> {activeExamSpec.defaultPassingScore}%
                        </p>
                      </div>

                      {/* 1-Click Live Official Mock Paper Launch */}
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={async () => {
                          soundFx.playSelect();
                          setErrorMessage(null);
                          setIsLoading(true);
                          setGenerationStep(`Generating live ${activeExamSpec.shortName} exam paper...`);
                          try {
                            const quiz = await generateLiveExamByFormat(selectedExamFormat, persona, {
                              subjectTopic: inputText.trim() || undefined,
                              difficulty,
                              questionCount,
                            });
                            onUpdateAssessmentConfig?.({
                              mode: 'exam',
                              examFormat: selectedExamFormat,
                              timeLimitMinutes: activeExamSpec.defaultTimeMinutes,
                              passingScorePercent: activeExamSpec.defaultPassingScore,
                            });
                            soundFx.playComplete();
                            onStartQuiz(quiz);
                          } catch (err: any) {
                            soundFx.playIncorrect();
                            setErrorMessage(err?.message || `Unable to generate live ${activeExamSpec.shortName} mock paper.`);
                          } finally {
                            setIsLoading(false);
                            setGenerationStep('');
                          }
                        }}
                        className="px-4 py-2.5 rounded-lg bg-amber-300 hover:bg-amber-200 disabled:opacity-60 text-slate-950 font-extrabold text-xs shadow-2xs cursor-pointer flex items-center gap-2 shrink-0 self-start lg:self-center transition-colors whitespace-nowrap"
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isLoading
                            ? `Generating ${activeExamSpec.shortName}...`
                            : `Generate ${activeExamSpec.shortName} Mock`}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Custom Exam Subject / Syllabus Topic Input */}
                    <div className="flex flex-col lg:flex-row gap-2.5 items-stretch">
                      <input
                        type="text"
                        value={inputText}
                        onChange={(e) => {
                          setInputText(e.target.value);
                          if (validationWarning) setValidationWarning(null);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder={`Enter any subject or syllabus topic for your ${activeExamSpec.shortName} exam (e.g., ${activeExamSpec.sampleTopics[0]})...`}
                        className="flex-1 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => {
                          onUpdateAssessmentConfig?.({
                            mode: 'exam',
                            examFormat: selectedExamFormat,
                          });
                          handleGenerateQuiz();
                        }}
                        className="px-5 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs cursor-pointer flex items-center justify-center gap-2 shrink-0 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <span>
                          {isLoading
                            ? generationStep || `Building ${activeExamSpec.shortName} Exam...`
                            : `Generate ${activeExamSpec.shortName} Paper (${questionCount} Qs)`}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* 1-Click Syllabus Sample Topics for Selected Exam Board */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 mr-1">
                        {activeExamSpec.shortName} Past-Paper Topics:
                      </span>
                      {activeExamSpec.sampleTopics.map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => {
                            soundFx.playSelect();
                            setInputText(sample);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-all inline-flex items-center gap-1.5"
                        >
                          <QuizMeIcon name={activeExamSpec.badgeEmoji} className="w-3 h-3 shrink-0" />
                          <span>{sample}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Spotlight Topic Input + Instant Launch Bar */}
              {activeTab === 'text' && (
                <div className="space-y-3">
                  {surpriseNotice && (
                    <div
                      className="px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs animate-in fade-in duration-150"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-surface))',
                        borderColor: 'var(--qm-primary)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <QuizMeIcon name="dice" className="w-4 h-4 shrink-0" />
                        <div className="min-w-0 truncate">
                          <span className="font-black uppercase tracking-wider text-[10px] mr-1.5" style={{ color: 'var(--qm-primary-text)' }}>
                            Surprise Blueprint:
                          </span>
                          <span className="font-extrabold">{surpriseNotice.topic}</span>
                          <span className="ml-1.5 text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
                            · {surpriseNotice.archetype} · {surpriseNotice.difficulty}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleSurpriseMe}
                          className="text-[11px] font-bold hover:underline cursor-pointer"
                          style={{ color: 'var(--qm-primary-text)' }}
                        >
                          Reroll
                        </button>
                        <button
                          type="button"
                          onClick={() => setSurpriseNotice(null)}
                          aria-label="Dismiss surprise blueprint"
                          className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col lg:flex-row gap-3 items-stretch">
                    <div className="flex-1 relative">
                      <textarea
                        id="notes-input"
                        rows={2}
                        maxLength={5000}
                        value={inputText}
                        onChange={(e) => {
                          setInputText(e.target.value.slice(0, 5000));
                          if (surpriseNotice) setSurpriseNotice(null);
                          if (validationWarning) setValidationWarning(null);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="What do you want to study today? Type any topic or paste study notes (e.g., Solar System, Photosynthesis, World War II, Python Loops)..."
                        className={`w-full h-full min-h-[76px] p-4 rounded-2xl border text-sm sm:text-base font-medium transition-all focus:outline-none focus:ring-2 ${
                          isInputShaking
                            ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 ring-2 ring-amber-500 animate-shake'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400 focus:border-indigo-500 focus:ring-indigo-500/25'
                        }`}
                      />
                      {inputText.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setInputText('');
                          }}
                          className="absolute right-3 bottom-2.5 text-[11px] font-bold text-slate-400 hover:text-rose-500 cursor-pointer bg-white/90 dark:bg-slate-900/90 px-2 py-0.5 rounded-md tabular-nums"
                        >
                          Clear ({inputText.length}/5,000)
                        </button>
                      )}
                    </div>

                    {/* Integrated Primary Launch Button right next to Spotlight Input */}
                    <motion.button
                      type="button"
                      id="generate-quiz-btn"
                      disabled={isLoading}
                      whileHover={animateUI ? { scale: 1.02, y: -1 } : undefined}
                      whileTap={animateUI ? { scale: 0.96 } : undefined}
                      onClick={() => handleGenerateQuiz()}
                      className="qm-tactile-btn qm-cta-shimmer arcade-btn glint-hover lg:w-64 py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-extrabold text-sm sm:text-base shadow-sm transition-all flex items-center justify-center gap-3 cursor-pointer group disabled:opacity-50 shrink-0"
                    >
                      {isLoading ? (
                        <div className="flex items-center gap-2.5 text-white min-w-0">
                          <LottieBadge name="rocket" size={26} ariaLabel="Generating Quiz" />
                          <span className="font-bold text-xs sm:text-sm truncate">
                            {generationStep || 'Building Quiz...'}
                          </span>
                        </div>
                      ) : (
                        <>
                          <LottieBadge name="sparkles" size={24} ariaLabel="Start Quiz" />
                          <div className="text-left">
                            <span className="block tracking-tight font-black leading-none text-white">
                              Start Quiz
                            </span>
                            <span className="block text-[11px] font-semibold text-emerald-100 mt-1 tabular-nums">
                              Ctrl + Enter · {questionCount} Qs
                            </span>
                          </div>
                          <ArrowRight className="w-5 h-5 text-white group-hover:translate-x-0.5 transition-transform ml-auto" />
                        </>
                      )}
                    </motion.button>
                  </div>

                  {/* Quick Starter Topic Chips + Rapid Web Research Action */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-bold text-slate-400 mr-1 flex items-center gap-1">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                      <span>Popular ideas:</span>
                    </span>
                    {QUICK_STARTER_TOPICS.map((topic) => (
                      <button
                        key={topic.label}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setInputText(topic.prompt);
                          setValidationWarning(null);
                          setErrorMessage(null);
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-indigo-300 transition-all cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <QuizMeIcon name={topic.icon} className="w-3.5 h-3.5 shrink-0" />
                        <span>{topic.label}</span>
                      </button>
                    ))}
                    {(inputText.trim().length > 2 || mediaUrl.trim().length > 5) && (
                      <button
                        type="button"
                        disabled={isResearching}
                        onClick={() => handleQuickWebResearch('rapid')}
                        className="ml-auto px-3 py-1 rounded-xl text-xs font-extrabold bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>{isResearching ? 'Researching Web...' : 'Quick Web Research'}</span>
                      </button>
                    )}
                  </div>

                  {/* Grounded Web Research Brief Preview */}
                  {researchPreview && (
                    <div className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-slate-800/80 space-y-2.5 animate-in fade-in duration-200">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 text-xs font-black text-indigo-700 dark:text-indigo-300">
                          <Globe className="w-4 h-4" />
                          <span>
                            Live Web Research ({researchPreview.depth === 'deep' ? 'Deep Synthesis' : 'Rapid Brief'})
                          </span>
                          {typeof researchPreview.latencyMs === 'number' && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-black tabular-nums">
                              {(researchPreview.latencyMs / 1000).toFixed(2)}s
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playSelect();
                              setInputText((prev) =>
                                `${prev.trim()}\n\nVerified Research Notes:\n${researchPreview.answer}`.slice(0, 5000)
                              );
                              setIntelligenceScope('live_web_research');
                              setResearchPreview(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Use in Quiz Input
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickWebResearch('deep')}
                            disabled={isResearching}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                          >
                            Deeper Dive
                          </button>
                          <button
                            type="button"
                            onClick={() => setResearchPreview(null)}
                            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                            aria-label="Close research brief"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto">
                        {researchPreview.answer}
                      </p>
                      {researchPreview.sources.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-indigo-200/70 dark:border-slate-700">
                          {researchPreview.sources.slice(0, 5).map((src, idx) => (
                            <a
                              key={idx}
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 max-w-[200px]"
                            >
                              <span className="truncate">{src.title}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

          {/* Tab 3: Upload Files */}
          {activeTab === 'file' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Upload PDF, Markdown Notes, Document, or Audio File
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  AI will analyze the ingested document structure and generate high-yield recall items.
                </p>
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-400 rounded-2xl p-8 text-center cursor-pointer bg-slate-50/50 dark:bg-slate-800/40 transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.txt,.md,.json,.png,.jpg,.jpeg,.doc,.docx,.webm,.mp3,.wav,.ogg,.m4a"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center mb-3">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Click to select files or drop here
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Supports PDF, Audio (.mp3, .wav, .webm), Markdown, TXT, DOCX, Images (up to 25MB)
                </div>
              </div>

              {/* Uploaded Files List */}
              {uploadedFiles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Attached Files ({uploadedFiles.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {uploadedFiles.map((f, i) => {
                      const isAudio = f.mimeType.startsWith('audio/') || f.name.endsWith('.webm') || f.name.endsWith('.mp3') || f.name.endsWith('.wav');
                      return (
                        <div
                          key={i}
                          className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-xs"
                        >
                          <div className="flex items-center gap-2 truncate">
                            {isAudio ? (
                              <Mic className="w-4 h-4 text-rose-500 shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                            )}
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {f.name}
                            </span>
                            <span className="text-slate-400 shrink-0">
                              ({Math.round(f.size / 1024)} KB)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFile(i)}
                            className="p-1 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Record Audio */}
          {activeTab === 'audio' && (
            <React.Suspense fallback={<div className="py-8 text-center text-xs text-slate-500">Loading audio studio...</div>}>
              <AudioRecorderStudio
                onAudioRecorded={handleAudioRecorded}
                onGenerateDirectly={handleDirectAudioGeneration}
                isLoading={isLoading}
              />
            </React.Suspense>
          )}

          {/* Tab 5: Video or Web Link */}
          {activeTab === 'url' && (
            <div className="space-y-3">
              <label htmlFor="video-url" className="block text-sm font-extrabold text-slate-900 dark:text-white">
                Paste YouTube Video, Documentation, or Web Link
              </label>
              <div className="relative">
                <input
                  id="video-url"
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or https://en.wikipedia.org/wiki/..."
                  className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-white placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <Link2 className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                AI will extract key concepts and timestamps from the link to synthesize targeted questions.
              </p>
            </div>
          )}

          {/* Tab 6: AI Study Notes Generator */}
          {activeTab === 'notes_generator' && (
            <div className="space-y-4">
              {inlineGeneratedNote ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                      <QuizMeIcon name="sparkles" className="w-3.5 h-3.5 shrink-0" />
                      <span>Generated Interactive Study Guide</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setInlineGeneratedNote(null)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                    >
                      ← Generate Another Note
                    </button>
                  </div>
                  <IntelligentNotesViewer
                    note={inlineGeneratedNote}
                    onClose={() => setInlineGeneratedNote(null)}
                    onLaunchPracticeQuiz={(topic) => {
                      setInlineGeneratedNote(null);
                      setActiveTab('text');
                      setInputText(topic);
                      handleGenerateQuiz(topic);
                    }}
                  />
                </div>
              ) : (
                <div className="p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/20 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider mb-1">
                        <FileText className="w-3 h-3" />
                        <span>AI Study Notes &amp; Exam Cram Sheet Generator</span>
                      </div>
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                        Turn any topic or syllabus into structured revision notes
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Generates key concepts, step-by-step explanations, worked examples, flashcards &amp; embedded mini-quizzes tailored to Checkpoint, WAEC, JAMB, IGCSE, or general study.
                      </p>
                    </div>
                    {onNavigateTab && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onNavigateTab('notes');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-xs font-black text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 transition-all cursor-pointer shrink-0 flex items-center gap-1.5 self-start"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Open Full Notes Library →</span>
                      </button>
                    )}
                  </div>

                  {/* Exam Format Lens Selector for Notes */}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Curriculum / Exam Board Lens:
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {EXAM_FORMAT_CATALOG.map((spec) => {
                        const isPicked = selectedExamFormat === spec.id;
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            onClick={() => handleSelectExamFormat(spec.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isPicked
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                            }`}
                          >
                            <QuizMeIcon name={spec.badgeEmoji} className="w-3.5 h-3.5 shrink-0" />
                            <span>{spec.shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Topic Input for Notes Generator */}
                  <div className="space-y-2">
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                      Enter Topic, Syllabus Unit, or Paste Lecture Text:
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        placeholder={`e.g., Electrolysis & Faraday's Laws, Quadratic Equations, Photosynthesis, Organic Chemistry...`}
                        className="flex-1 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={isGeneratingNoteInline}
                        onClick={() => handleGenerateInlineStudyNote()}
                        className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-xs cursor-pointer flex items-center justify-center gap-2 shrink-0 transition-colors"
                      >
                        <Sparkles className="w-4 h-4 text-amber-200" />
                        <span>
                          {isGeneratingNoteInline ? 'Synthesizing Study Notes...' : 'Generate AI Study Notes'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* 1-Click Quick Study Note Topics */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Instant Notes:
                    </span>
                    {activeExamSpec.sampleSubjects.map((subj) => (
                      <button
                        key={subj}
                        type="button"
                        disabled={isGeneratingNoteInline}
                        onClick={() => {
                          setInputText(subj);
                          handleGenerateInlineStudyNote(subj);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-[11px] font-bold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer inline-flex items-center gap-1"
                      >
                        <QuizMeIcon name="document" className="w-3 h-3 shrink-0" />
                        <span>{subj}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
              </motion.div>
              </AnimatePresence>
        </div>

        {/* Clean Assessment Configuration Bar + Live Blueprint Summary */}
        <div
          className="px-5 sm:px-6 py-4 border-t space-y-3"
          style={{
            backgroundColor: 'var(--qm-surface)',
            borderColor: 'var(--qm-border)',
          }}
        >
          {/* Compact Live Assessment Blueprint Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b text-[11px]" style={{ borderColor: 'var(--qm-border)' }}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>
              <span className="font-black uppercase tracking-wider text-[10px]" style={{ color: 'var(--qm-primary-text)' }}>
                Blueprint
              </span>
              <span className="tabular-nums font-bold" style={{ color: 'var(--qm-text)' }}>{questionCount} Qs</span>
              <span>·</span>
              <span>{difficulty}</span>
              <span>·</span>
              <span>{selectedSubject}</span>
              <span>·</span>
              <span className="capitalize">{intelligenceScope.replace(/_/g, ' ')}</span>
              <span>·</span>
              <span>{selectedLanguage.name}</span>
            </div>
            <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
              {selectedQuestionStyles.length} question style{selectedQuestionStyles.length === 1 ? '' : 's'} active
            </span>
          </div>

          {/* Row 1: Primary Parameters — Questions, Difficulty, Subject */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Questions */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold mr-1" style={{ color: 'var(--qm-text-muted)' }}>
                Questions
              </span>
              {[5, 10, 15, 25, 50].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    setQuestionCount(num);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-extrabold border transition-all cursor-pointer tabular-nums"
                  style={
                    questionCount === num
                      ? {
                          backgroundColor: 'var(--qm-button)',
                          borderColor: 'var(--qm-button)',
                          color: 'var(--qm-button-ink)',
                        }
                      : {
                          backgroundColor: 'var(--qm-card)',
                          borderColor: 'var(--qm-border)',
                          color: 'var(--qm-text)',
                        }
                  }
                >
                  {num}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={100}
                value={questionCount}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    setQuestionCount(Math.max(1, Math.min(100, val)));
                  }
                }}
                title="Custom question count (1 to 100)"
                aria-label="Custom question count (1 to 100)"
                className="w-14 px-2 py-1 rounded-lg border text-xs font-extrabold text-center tabular-nums focus:outline-none"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-primary-text)',
                }}
              />
            </div>

            {/* Difficulty Tiers */}
            <div className="flex flex-wrap items-center gap-1">
              <span
                className="text-[11px] font-bold mr-1"
                style={{ color: 'var(--qm-text-muted)' }}
                title={
                  academicProfile?.isConfigured
                    ? `Relative to ${academicProfile.subLevelLabel} (${academicProfile.curriculum})`
                    : 'Relative to active academic level'
                }
              >
                Difficulty
              </span>
              {DIFFICULTY_TIER_CATALOG.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    setDifficulty(tier.id);
                  }}
                  title={tier.calibrationNote}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border transition-all cursor-pointer ${
                    difficulty === tier.id ? 'bg-violet-600 border-violet-700 text-white shadow-2xs' : ''
                  }`}
                  style={
                    difficulty !== tier.id
                      ? {
                          backgroundColor: 'var(--qm-card)',
                          borderColor: 'var(--qm-border)',
                          color: 'var(--qm-text)',
                        }
                      : undefined
                  }
                >
                  {tier.label}
                </button>
              ))}
              {onOpenAcademicProfileModal && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onOpenAcademicProfileModal();
                  }}
                  className="ml-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer hover:brightness-95"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-card))',
                    borderColor: 'color-mix(in srgb, var(--qm-primary) 30%, var(--qm-border))',
                    color: 'var(--qm-primary-text)',
                  }}
                  title="Change Academic Level & Curriculum Calibration"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <QuizMeIcon name="graduation" className="w-3.5 h-3.5 shrink-0" />
                    <span>{academicProfile?.isConfigured ? academicProfile.subLevelLabel : 'Set Level'}</span>
                  </span>
                </button>
              )}
            </div>

            {/* Subject Specialization Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold" style={{ color: 'var(--qm-text-muted)' }}>
                Subject
              </span>
              <select
                value={selectedSubject}
                onChange={(e) => {
                  soundFx.playSelect();
                  setSelectedSubject(e.target.value);
                }}
                aria-label="Subject Domain Specialization"
                className="px-2.5 py-1 rounded-lg border text-xs font-extrabold focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                {SUBJECT_SPECIALIZATIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: AI Depth, Pacing, Exam Toggle, Language & More Rules */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t" style={{ borderColor: 'var(--qm-border)' }}>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={intelligenceScope}
                onChange={(e) => {
                  soundFx.playSelect();
                  setIntelligenceScope(e.target.value);
                }}
                aria-label="AI Intelligence and Curriculum Scope"
                className="px-2.5 py-1.5 rounded-lg border text-xs font-bold focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <option value="omniscient_synthesis">Omniscient Synthesis</option>
                <option value="live_web_research">Live Web Research</option>
                <option value="deep_first_principles">Deep First Principles</option>
                <option value="exam_olympiad_rigor">Board Exam &amp; Olympiad</option>
                <option value="source_faithful">Strict Source-Locked</option>
                <option value="cross_disciplinary">Cross-Disciplinary</option>
              </select>

              <div className="hidden sm:flex items-center gap-1">
                {[
                  { id: 'untimed', icon: 'infinity', label: 'Relaxed', min: 0, max: 0 },
                  { id: 'blitz_1_3', icon: 'bolt', label: '1–3m', min: 1, max: 3 },
                  { id: 'standard_3_10', icon: 'target', label: '3–10m', min: 3, max: 10 },
                ].map((tr) => {
                  const isActive =
                    tr.id === 'untimed'
                      ? !assessmentConfig.timerRangeEnabled && assessmentConfig.timeLimitMinutes === 0
                      : assessmentConfig.timerRangeEnabled &&
                        assessmentConfig.minTimeMinutes === tr.min &&
                        assessmentConfig.maxTimeMinutes === tr.max;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        if (!onUpdateAssessmentConfig) return;
                        if (tr.id === 'untimed') {
                          onUpdateAssessmentConfig({
                            timerRangeEnabled: false,
                            timeLimitMinutes: 0,
                            timerRangePreset: 'untimed',
                          });
                        } else {
                          onUpdateAssessmentConfig({
                            timerRangeEnabled: true,
                            minTimeMinutes: tr.min,
                            maxTimeMinutes: tr.max,
                            timeLimitMinutes: tr.max,
                            timerRangePreset: tr.id as any,
                          });
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1 ${
                        isActive ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs' : ''
                      }`}
                      style={
                        !isActive
                          ? {
                              backgroundColor: 'var(--qm-card)',
                              borderColor: 'var(--qm-border)',
                              color: 'var(--qm-text-secondary)',
                            }
                          : undefined
                      }
                    >
                      <QuizMeIcon name={tr.icon} className="w-3.5 h-3.5 shrink-0" />
                      <span>{tr.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  const nextIsExam = assessmentConfig.mode !== 'exam';
                  onUpdateAssessmentConfig?.({
                    mode: nextIsExam ? 'exam' : 'practice',
                    examFormat: selectedExamFormat,
                  });
                  if (nextIsExam) {
                    setActiveTab('exam');
                  }
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  assessmentConfig.mode === 'exam' ? 'bg-rose-600 text-white border-rose-700 shadow-2xs' : ''
                }`}
                style={
                  assessmentConfig.mode !== 'exam'
                    ? {
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }
                    : undefined
                }
                title="Switch between Practice Mode and Standardized Exam Mode"
              >
                <QuizMeIcon name="graduation" className="w-3.5 h-3.5 shrink-0" />
                <span>{assessmentConfig.mode === 'exam' ? `Exam: ${activeExamSpec.shortName}` : 'Exam Mode'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setIsLangPickerOpen(!isLangPickerOpen);
                  }}
                  className="py-1.5 px-2.5 rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer text-xs font-bold hover:brightness-95"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <span className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-extrabold uppercase text-slate-600 dark:text-slate-300">
                    {selectedLanguage.code.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="max-w-[85px] truncate">{selectedLanguage.name}</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>

                {isLangPickerOpen && (
                  <div
                    className="absolute bottom-full right-0 mb-1 w-56 p-2 rounded-2xl border shadow-2xl z-50 max-h-60 flex flex-col"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <div className="relative mb-1.5">
                      <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                      <input
                        type="text"
                        placeholder="Search language..."
                        value={langSearch}
                        onChange={(e) => setLangSearch(e.target.value)}
                        className="w-full pl-7 pr-2 py-1.5 text-xs rounded-lg border-0 outline-none"
                        style={{
                          backgroundColor: 'var(--qm-surface)',
                          color: 'var(--qm-text)',
                        }}
                        autoFocus
                      />
                    </div>
                    <div className="overflow-y-auto space-y-0.5 pr-0.5">
                      {SUPPORTED_LANGUAGES.filter((l) => {
                        const q = langSearch.toLowerCase().trim();
                        if (!q) return true;
                        return (
                          l.name.toLowerCase().includes(q) ||
                          l.nativeName.toLowerCase().includes(q) ||
                          l.code.toLowerCase().includes(q)
                        );
                      }).map((lang) => {
                        const isSelected = lang.code === selectedLanguage.code;
                        return (
                          <button
                            key={lang.code}
                            type="button"
                            onClick={() => {
                              soundFx.playSelect();
                              setSelectedLanguage(lang);
                              setIsLangPickerOpen(false);
                              setLangSearch('');
                            }}
                            className="w-full p-2 rounded-lg flex items-center justify-between text-left text-xs transition-colors cursor-pointer"
                            style={
                              isSelected
                                ? {
                                    backgroundColor: 'color-mix(in srgb, var(--qm-primary) 15%, var(--qm-surface))',
                                    color: 'var(--qm-primary-text)',
                                    fontWeight: 700,
                                  }
                                : { color: 'var(--qm-text)' }
                            }
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-extrabold uppercase text-slate-600 dark:text-slate-300 shrink-0">
                                {lang.code.slice(0, 2).toUpperCase()}
                              </span>
                              <span className="truncate">{lang.name}</span>
                            </div>
                            {isSelected && <Check className="w-3 h-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setShowAdvancedPrompter(!showAdvancedPrompter);
                }}
                className="px-3 py-1.5 rounded-lg border text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer hover:brightness-95"
                style={
                  showAdvancedPrompter
                    ? {
                        backgroundColor: 'var(--qm-button)',
                        borderColor: 'var(--qm-button)',
                        color: 'var(--qm-button-ink)',
                      }
                    : {
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-primary-text)',
                      }
                }
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showAdvancedPrompter ? 'Hide Rules' : 'More Rules'}</span>
                {showAdvancedPrompter ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            {/* Expanded Prompter & Formats Drawer */}
            {showAdvancedPrompter && (
              <div className="mt-4 pt-4 border-t space-y-4" style={{ borderColor: 'var(--qm-border)' }}>
                {/* Special Session Modes (Interleaving, Multi-Topic Mix, Optional Speed Round) */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      if (onUpdateAssessmentConfig) {
                        onUpdateAssessmentConfig({
                          interleavedMode: !assessmentConfig.interleavedMode,
                          adaptiveDifficulty: true,
                        });
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      assessmentConfig.interleavedMode ? 'bg-teal-600 text-white border-teal-700' : ''
                    }`}
                    style={
                      !assessmentConfig.interleavedMode
                        ? { backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }
                        : undefined
                    }
                  >
                    <QuizMeIcon name="dna" className="w-3.5 h-3.5 shrink-0" />
                    <span>{assessmentConfig.interleavedMode ? 'Interleaved Mix: ON' : 'Interleave Topics'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={async () => {
                      soundFx.playSelect();
                      setErrorMessage(null);
                      setIsLoading(true);
                      setGenerationStep('Synthesizing interleaved multi-topic session...');
                      try {
                        if (onUpdateAssessmentConfig) {
                          onUpdateAssessmentConfig({
                            interleavedMode: true,
                            adaptiveDifficulty: true,
                          });
                        }
                        const quiz = await generateLiveInterleavedMixQuiz(persona);
                        soundFx.playComplete();
                        onStartQuiz(quiz);
                      } catch (err: any) {
                        soundFx.playIncorrect();
                        setErrorMessage(err?.message || 'Unable to generate Multi-Topic Mix right now.');
                      } finally {
                        setIsLoading(false);
                        setGenerationStep('');
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold border border-amber-400 bg-amber-300 hover:bg-amber-200 disabled:opacity-60 text-slate-950 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <QuizMeIcon name={isLoading ? 'timer' : 'rocket'} className="w-3.5 h-3.5 shrink-0" />
                    <span>{isLoading ? 'Generating Mix...' : 'Play Multi-Topic Mix'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      if (onUpdateAssessmentConfig) {
                        const nextSpeed = !assessmentConfig.speedRoundMode;
                        onUpdateAssessmentConfig({
                          speedRoundMode: nextSpeed,
                          challengeMode: nextSpeed,
                        });
                      }
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      assessmentConfig.speedRoundMode || assessmentConfig.challengeMode
                        ? 'bg-orange-500 text-white border-orange-600'
                        : ''
                    }`}
                    style={
                      !(assessmentConfig.speedRoundMode || assessmentConfig.challengeMode)
                        ? { backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }
                        : undefined
                    }
                  >
                    <QuizMeIcon name="bolt" className="w-3.5 h-3.5 shrink-0" />
                    <span>{assessmentConfig.speedRoundMode || assessmentConfig.challengeMode ? 'Speed Round: ON' : 'Optional Speed Round'}</span>
                  </button>
                </div>
                {/* All 12 Academic Question Styles */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Question Styles (All 12 Supported Formats)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUESTION_STYLE_CATALOG.map((st) => {
                      const isSelected = selectedQuestionStyles.includes(st.id);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => toggleQuestionStyle(st.id)}
                          title={st.description}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 shadow-2xs font-extrabold'
                              : 'border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:border-indigo-300'
                          }`}
                        >
                          {isSelected ? '✓ ' : '+ '}
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Modifier Chips */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    One-Click Pedagogical Lenses
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PROMPT_MODIFIERS.map((mod, i) => {
                      const isActive = customInstructions.includes(mod.text);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleApplyModifier(mod.text)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                            isActive
                              ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                              : 'bg-white/80 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400 dark:hover:border-indigo-600'
                          }`}
                        >
                          <QuizMeIcon name={mod.icon} className="w-3.5 h-3.5 shrink-0" />
                          <span>{mod.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Participant Allowed Tools: Calculator & Dictionary */}
                <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    Allowed Participant Study Tools:
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={calculatorEnabled}
                        onChange={(e) => setCalculatorEnabled(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                      <QuizMeIcon name="sliders" className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <span>Enable Scientific Calculator</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dictionaryEnabled}
                        onChange={(e) => setDictionaryEnabled(e.target.checked)}
                        className="rounded text-emerald-600"
                      />
                      <QuizMeIcon name="book" className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>Enable Academic Dictionary</span>
                    </label>
                  </div>
                </div>

                {/* Custom Directives Textarea */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Custom AI Prompter Directives (High Priority Instruction)</span>
                    </label>
                    {customInstructions && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setCustomInstructions('');
                        }}
                        className="text-[11px] text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        Clear Directives
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="E.g. Emphasize counter-intuitive edge cases, frame questions with clinical/workplace vignettes, require TypeScript strict mode for code questions, include memorable mnemonic hooks..."
                    className="w-full p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-900/80 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Prompter Style */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Prompter Pedagogical Style
                    </label>
                    <select
                      value={promptStyle}
                      onChange={(e) => {
                        soundFx.playSelect();
                        setPromptStyle(e.target.value);
                      }}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="Standard">Standard Balanced Assessment</option>
                      <option value="Exam Cram & High-Yield">Exam Cram & High-Yield (Board/Test Focus)</option>
                      <option value="Deep First Principles">Deep Conceptual (First Principles & Derivations)</option>
                      <option value="Scenario & Case Study">Scenario & Case Study Vignettes</option>
                      <option value="Rapid Recall & Speed Drill">Rapid Recall & Speed Drill</option>
                      <option value="Code & Debugging Challenges">Code & Technical Debugging Focus</option>
                      <option value="Socratic Paradoxes & Misconceptions">Socratic Misconceptions & Edge Cases</option>
                    </select>
                  </div>

                  {/* Target Audience */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Target Audience / Academic Level
                    </label>
                    <select
                      value={targetAudience}
                      onChange={(e) => {
                        soundFx.playSelect();
                        setTargetAudience(e.target.value);
                      }}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="All Ages / Family Fun">All Ages / Family Fun</option>
                      <option value="Junior Explorers (Ages 6-10)">Junior Explorers (Ages 6-10)</option>
                      <option value="Middle School (Ages 11-14)">Middle School (Ages 11-14)</option>
                      <option value="High School (Ages 14-18)">High School (Ages 14-18)</option>
                      <option value="AP & Honors College Prep">AP & Honors Prep</option>
                      <option value="College Undergraduate">College Undergraduate</option>
                      <option value="Graduate & Professional">Graduate & Board Certification</option>
                      <option value="Industry Practitioner">Industry Senior Practitioner</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* Focus Subtopics */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Specific Sub-Topics to Emphasize (Optional)
                    </label>
                    <input
                      type="text"
                      value={focusSubtopics}
                      onChange={(e) => setFocusSubtopics(e.target.value)}
                      placeholder="e.g. Mitochondria only, omit historical dates, focus on Act 2"
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {/* Creativity / Temperature Slider */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Creativity & Lateral Thinking: {creativityLevel}
                      </label>
                      <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
                        {creativityLevel <= 0.3 ? 'Precise & Literal' : creativityLevel <= 0.7 ? 'Balanced Pedagogy' : 'Creative & Broad'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="1.0"
                      step="0.1"
                      value={creativityLevel}
                      onChange={(e) => setCreativityLevel(parseFloat(e.target.value))}
                      className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Validation Warning Banner */}
          {validationWarning && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-sm shadow-xs animate-shake">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-xs sm:text-sm">{validationWarning}</p>
                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                      Pick any starter topic below to generate your assessment right away:
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setValidationWarning(null)}
                  className="p-1 rounded-lg hover:bg-amber-200/50 dark:hover:bg-amber-800/50 text-amber-700 dark:text-amber-300 transition-colors"
                  title="Dismiss warning"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-amber-200 dark:border-amber-800/60">
                {QUICK_STARTER_TOPICS.map((topic) => (
                  <button
                    key={topic.label}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setInputText(topic.prompt);
                      setActiveTab('text');
                      setValidationWarning(null);
                      setErrorMessage(null);
                      handleGenerateQuiz(topic.prompt);
                    }}
                    className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-slate-800 dark:text-slate-100 text-xs font-bold shadow-2xs hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <QuizMeIcon name={topic.icon} className="w-3.5 h-3.5 shrink-0" />
                    <span>{topic.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Primary Action Button when non-text tab is active */}
          {activeTab !== 'text' && (
            <div className="pt-1">
              <motion.button
                type="button"
                id="generate-quiz-btn"
                disabled={isLoading}
                whileHover={animateUI ? { scale: 1.01, y: -1 } : undefined}
                whileTap={animateUI ? { scale: 0.97 } : undefined}
                onClick={() => handleGenerateQuiz()}
                className="qm-cta-shimmer w-full py-3.5 px-5 sm:px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm sm:text-base shadow-sm transition-colors flex items-center justify-between gap-3 cursor-pointer group disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <LottieBadge
                    name={isLoading ? 'rocket' : 'sparkles'}
                    size={isLoading ? 26 : 24}
                    ariaLabel={isLoading ? 'Building Quiz' : 'Start Quiz Session'}
                  />
                  <span className="truncate">{isLoading ? generationStep || 'Building Your Quiz...' : 'Start Quiz Session'}</span>
                </span>
                <ArrowRight className="w-5 h-5 text-white group-hover:translate-x-0.5 transition-transform shrink-0" />
              </motion.button>
            </div>
          )}
        </div>
      </div>

          {/* ZONE B: EXPLORE TOPIC TRACKS */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-tight" style={{ color: 'var(--qm-text)' }}>
                  Explore Topic Tracks
                </h2>
                <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                  Pick a curated domain below to generate a focused practice session right away
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setStudioSection('tracks');
                }}
                className="px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer self-start sm:self-center shadow-2xs transition-colors hover:brightness-95"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-primary-text)',
                }}
              >
                Browse Saved Decks ({customQuizzes.length}) →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                {
                  id: 'world-space',
                  title: 'Cosmic & Space Odyssey',
                  subtitle: 'Black holes, exoplanets, orbital physics & NASA missions',
                  category: 'Science & Space',
                  xp: '+120 XP',
                  accentBar: 'bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-500',
                  iconBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
                  prompt: 'Solar System, Black Holes, Exoplanets, and Space Exploration Trivia',
                  lottie: 'rocket' as const,
                },
                {
                  id: 'world-bio',
                  title: 'Life Lab & Human Body',
                  subtitle: 'DNA genetics, cellular powerhouses, brain & ecosystems',
                  category: 'Biology & Med',
                  xp: '+110 XP',
                  accentBar: 'bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500',
                  iconBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
                  prompt: 'Human Anatomy, Genetics, Cellular Biology, and Neuroscience Quiz',
                  lottie: 'sparkles' as const,
                },
                {
                  id: 'world-history',
                  title: 'Ancient Empires & History',
                  subtitle: 'Rome, Egypt, revolutions, inventions & turning points',
                  category: 'World History',
                  xp: '+115 XP',
                  accentBar: 'bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-400',
                  iconBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
                  prompt: 'Ancient Civilizations, Roman Empire, World Wonders, and Modern History',
                  lottie: 'trophy' as const,
                },
                {
                  id: 'world-code',
                  title: 'Code, AI & Cyber Arena',
                  subtitle: 'Python, JavaScript, algorithms, AI models & tech history',
                  category: 'Tech & Coding',
                  xp: '+130 XP',
                  accentBar: 'bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-500',
                  iconBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
                  prompt: 'Python Programming, JavaScript Fundamentals, Algorithms, and Modern AI',
                  lottie: 'zap' as const,
                },
                {
                  id: 'world-pop',
                  title: 'Pop Culture, Cinema & Gaming',
                  subtitle: 'Blockbuster movies, gaming legends, anime & music hits',
                  category: 'Culture & Arts',
                  xp: '+100 XP',
                  accentBar: 'bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500',
                  iconBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
                  prompt: 'Iconic Movies, Video Game History, Anime Classics, and Music Trivia',
                  lottie: 'confetti' as const,
                },
                {
                  id: 'world-logic',
                  title: 'Brain Teasers & Logic Puzzles',
                  subtitle: 'Lateral thinking, math riddles, paradoxes & pattern IQ',
                  category: 'Logic & Math',
                  xp: '+140 XP',
                  accentBar: 'bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500',
                  iconBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
                  prompt: 'Brain Teasers, Logic Paradoxes, Probability Puzzles, and Mental Math',
                  lottie: 'brain' as const,
                },
              ].map((world, wIdx) => (
                <motion.div
                  key={world.id}
                  {...getStaggerCardProps(wIdx, motionOpts, 0.06)}
                  {...tileProps}
                  onClick={() => {
                    soundFx.playClick();
                    setActiveTab('text');
                    setInputText(world.prompt);
                    setValidationWarning(null);
                    setErrorMessage(null);
                    handleGenerateQuiz(world.prompt);
                  }}
                  className="qm-flagship-card group relative rounded-2xl border overflow-hidden cursor-pointer flex flex-col justify-between min-h-[168px] transition-all hover:brightness-95 min-w-0"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <div className={`h-[3.5px] w-full ${world.accentBar}`} />
                  <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                          {world.category} · <span style={{ color: 'var(--qm-primary-text)' }}>{world.xp}</span>
                        </div>
                        <h3 className="text-base font-black tracking-tight leading-snug mt-0.5" style={{ color: 'var(--qm-text)' }}>
                          {world.title}
                        </h3>
                      </div>
                      <span className={`qm-lottie-medallion w-12 h-12 rounded-2xl border shrink-0 ${world.iconBg}`}>
                        <LottieBadge name={world.lottie} size={32} ariaLabel={world.title} />
                      </span>
                    </div>

                    <p className="text-xs line-clamp-2 my-2.5 leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
                      {world.subtitle}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--qm-border)' }}>
                      <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                        {questionCount} Questions · {difficulty}
                      </span>
                      <span className="text-xs font-extrabold group-hover:translate-x-0.5 transition-transform" style={{ color: 'var(--qm-primary-text)' }}>
                        Launch →
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* ZONE C: 3-COLUMN INTERACTIVE LEARNING LOUNGE */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Column 1 (5 Cols): Playable Daily Trivia Blitz */}
            <div
              className="lg:col-span-5 min-w-0 qm-flagship-card rounded-2xl p-4 sm:p-6 border flex flex-col justify-between space-y-4"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-violet-600 dark:text-violet-400 font-extrabold uppercase tracking-wider text-[11px]">
                    Daily Trivia Blitz #{currentMiniTrivia.id}
                  </span>
                  <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                    {miniTriviaSolvedIds.includes(currentMiniTrivia.id)
                      ? '✓ Claimed Today'
                      : `+15 XP (${Math.min(3, miniTriviaSolvedIds.length)}/3)`}
                  </span>
                </div>

                <h3 className="text-base font-black leading-snug" style={{ color: 'var(--qm-text)' }}>
                  {currentMiniTrivia.q}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {currentMiniTrivia.options.map((opt, idx) => {
                    const letter = ['A', 'B', 'C', 'D'][idx % 4];
                    const isPicked = miniTriviaSelected === opt;
                    const isRight = opt === currentMiniTrivia.answer;
                    let btnStyle =
                      'border hover:brightness-95';
                    if (miniTriviaSelected) {
                      if (isRight) {
                        btnStyle =
                          'border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-200 font-extrabold';
                      } else if (isPicked) {
                        btnStyle =
                          'border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 font-bold';
                      } else {
                        btnStyle = 'opacity-45 border';
                      }
                    }
                    return (
                      <motion.button
                        key={`${currentMiniTrivia.id}-${opt}`}
                        type="button"
                        disabled={!!miniTriviaSelected}
                        whileHover={animateUI && !miniTriviaSelected ? { scale: 1.02 } : undefined}
                        whileTap={animateUI && !miniTriviaSelected ? { scale: 0.96 } : undefined}
                        animate={
                          animateUI && miniTriviaSelected
                            ? isRight
                              ? { scale: [1, 1.05, 1] }
                              : isPicked
                              ? { x: [0, -6, 6, -4, 4, 0] }
                              : undefined
                            : undefined
                        }
                        transition={{ duration: 0.35 }}
                        onClick={() => {
                          setMiniTriviaSelected(opt);
                          if (opt === currentMiniTrivia.answer) {
                            const check = verifyDailyTriviaBlitzXp(currentMiniTrivia.id);
                            soundFx.playCorrect(miniTriviaSolvedIds.length + 1);
                            if (check.allowed && check.xp > 0) {
                              setMiniTriviaSolvedIds(getRewardedTriviaIdsToday());
                              setMiniTriviaNotice(`+${check.xp} Verified XP & +${check.coins} Coins`);
                              onUpdateStats?.({
                                xp: (stats.xp || 0) + check.xp,
                                coins: (stats.coins || 0) + check.coins,
                              });
                            } else {
                              setMiniTriviaNotice(
                                check.reason || 'Already claimed today — 0 duplicate XP'
                              );
                            }
                          } else {
                            soundFx.playIncorrect(miniTriviaSolvedIds.length);
                            setMiniTriviaNotice(null);
                          }
                        }}
                        className={`p-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer text-left flex items-center gap-2 ${btnStyle}`}
                        style={
                          !miniTriviaSelected || (!isRight && !isPicked)
                            ? {
                                backgroundColor: 'var(--qm-surface)',
                                borderColor: 'var(--qm-border)',
                                color: 'var(--qm-text)',
                              }
                            : undefined
                        }
                      >
                        <span className="w-6 h-6 rounded-lg text-[11px] font-mono font-extrabold flex items-center justify-center shrink-0 bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300">
                          {letter}
                        </span>
                        <span className="truncate">{opt}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {miniTriviaSelected ? (
                <div className="p-3 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/80 flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                    <strong className="text-indigo-700 dark:text-indigo-300">
                      {miniTriviaSelected === currentMiniTrivia.answer
                        ? `${miniTriviaNotice || 'Correct'} — `
                        : `${currentMiniTrivia.answer} — `}
                    </strong>
                    {currentMiniTrivia.fact}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setMiniTriviaSelected(null);
                      setMiniTriviaNotice(null);
                      setMiniTriviaIndex((prev) => prev + 1);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                  >
                    Next →
                  </button>
                </div>
              ) : (
                <div className="text-[11px] font-semibold flex items-center justify-between pt-2 border-t" style={{ color: 'var(--qm-text-muted)', borderColor: 'var(--qm-border)' }}>
                  <span>Tap an option above for instant XP</span>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setMiniTriviaIndex((prev) => prev + 1);
                    }}
                    className="font-bold hover:underline cursor-pointer"
                    style={{ color: 'var(--qm-primary-text)' }}
                  >
                    Skip →
                  </button>
                </div>
              )}
            </div>

            {/* Column 2 (4 Cols): Practice & Challenge Modes Portal */}
            <div
              className="lg:col-span-4 min-w-0 qm-flagship-card rounded-2xl p-4 sm:p-6 border flex flex-col justify-between space-y-3.5"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <div>
                <div className="mb-3">
                  <h3 className="text-base font-black leading-tight" style={{ color: 'var(--qm-text)' }}>
                    Practice &amp; Challenge Modes
                  </h3>
                  <p className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--qm-text-muted)' }}>
                    Switch up how you practice and compete
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    {
                      label: 'Word-Chain',
                      sub: 'Link words vs AI',
                      icon: 'puzzle',
                      tab: 'games',
                      badgeStyle: 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 border-violet-200 dark:border-violet-800',
                    },
                    {
                      label: 'Math & Bee',
                      sub: 'Speed & spelling',
                      icon: 'bolt',
                      tab: 'games',
                      badgeStyle: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800',
                    },
                    {
                      label: 'Live Battle',
                      sub: 'Multiplayer PIN',
                      icon: 'sword',
                      tab: 'live',
                      badgeStyle: 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800',
                    },
                    {
                      label: '3D Flashcards',
                      sub: 'Flip & memorize',
                      icon: 'cards',
                      tab: 'flashcards',
                      badgeStyle: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
                    },
                  ].map((mode, mIdx) => (
                    <motion.button
                      key={mode.label}
                      type="button"
                      {...getStaggerCardProps(mIdx, motionOpts, 0.05)}
                      {...tileProps}
                      onClick={() => {
                        soundFx.playClick();
                        onNavigateTab?.(mode.tab);
                      }}
                      className="p-3.5 rounded-xl border hover:brightness-95 text-left flex flex-col justify-between gap-2 cursor-pointer group transition-all"
                      style={{
                        backgroundColor: 'var(--qm-surface)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <span className={`w-9 h-9 rounded-lg border flex items-center justify-center ${mode.badgeStyle}`}>
                        <QuizMeIcon name={mode.icon} className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-xs font-extrabold" style={{ color: 'var(--qm-text)' }}>
                          {mode.label}
                        </div>
                        <div className="text-[11px] font-medium" style={{ color: 'var(--qm-text-muted)' }}>
                          {mode.sub}
                        </div>
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: 'var(--qm-border)' }}>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onNavigateTab?.('searcher');
                  }}
                  className="py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors hover:brightness-95"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text-secondary)',
                  }}
                >
                  <QuizMeIcon name="search" className="w-3.5 h-3.5 shrink-0" />
                  <span>Quiz Searcher</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onNavigateTab?.('notes');
                  }}
                  className="py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors hover:brightness-95"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text-secondary)',
                  }}
                >
                  <QuizMeIcon name="document" className="w-3.5 h-3.5 shrink-0" />
                  <span>Study &amp; Exam PDF</span>
                </button>
              </div>
            </div>

            {/* Column 3 (3 Cols): Player Rank, Streak Journey & Daily Loot */}
            <div
              className="lg:col-span-3 min-w-0 qm-flagship-card rounded-2xl p-4 sm:p-6 border flex flex-col justify-between space-y-3.5"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-black text-sm flex items-center justify-center tabular-nums shrink-0">
                      Lv.{currentLevel}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 truncate">
                        {lvlInfo.rank.title}
                      </div>
                      <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                        {stats.xp.toLocaleString()} XP
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-orange-600 dark:text-orange-400 tabular-nums inline-flex items-center gap-1 shrink-0">
                    <LottieBadge name="fire" size={16} ariaLabel="Active streak" />
                    <span>{stats.streak}d</span>
                  </span>
                </div>

                {/* Clean XP Progress Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <motion.div
                      className="progress-sheen-bar h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500"
                      initial={animateUI ? { width: '0%' } : false}
                      animate={{ width: `${Math.max(6, levelProgressPct)}%` }}
                      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{lvlInfo.xpToNextLevel.toLocaleString()} XP to Lv.{currentLevel + 1}</span>
                    <span>{accuracyPct}%</span>
                  </div>
                </div>
              </div>

              <div className="pt-1 flex flex-col gap-2">
                {onOpenLevelRoadmap && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onOpenLevelRoadmap();
                    }}
                    className="w-full py-2.5 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold text-center cursor-pointer shadow-2xs transition-colors"
                  >
                    {!dailyCheckIn.claimedToday
                      ? `Claim Day ${dailyCheckIn.dayIndex} Bonus`
                      : 'Rank Roadmap & Rewards'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setStudioSection('recommended');
                  }}
                  className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <QuizMeIcon name="sparkles" className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Personalized For You</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QuizTrack Detail Drawer with AI Key Takeaways Summary Section */}
      <QuizTrackDetailDrawer
        isOpen={!!selectedTrackForDetail}
        onClose={() => setSelectedTrackForDetail(null)}
        track={selectedTrackForDetail}
        persona={persona}
        onStartQuiz={onStartQuiz}
      />

      {/* Interactive Infinite Quiz Roulette & Spin History Modal */}
      {showRouletteModal && (
        <React.Suspense fallback={null}>
          <QuizRouletteModal
            isOpen={showRouletteModal}
            isGeneratingQuiz={isLoading}
            academicProfile={academicProfile}
            onClose={() => setShowRouletteModal(false)}
            onLaunchQuizFromSpin={handleLaunchQuizFromRoulette}
            onCustomizeSpinInBuilder={handleCustomizeSpinInBuilder}
          />
        </React.Suspense>
      )}
    </div>
  );
};
