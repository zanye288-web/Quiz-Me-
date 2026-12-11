import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { apiFetch, safeReadJsonResponse } from '../lib/apiClient';
import { triggerStandardConfetti } from '../utils/confetti';
import { addMascotCoinsGlobal } from './MascotAvatar';
import {
  Clock,
  Code2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Flag,
  Bookmark,
  BookOpen,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  Edit3,
  Check,
  AlertTriangle,
  HelpCircle,
  Award,
  Layers,
  ChevronRight,
  X,
  Zap,
  Flame,
  Timer,
  Headphones,
  Printer,
  Maximize2,
  Minimize2,
  Type,
  Target,
  Mic,
  MicOff,
  Eye,
  EyeOff,
  Scissors,
  ZoomIn,
  Compass,
  ArrowUp,
  ArrowDown,
  ListOrdered,
  GitCompareArrows,
  ListChecks,
} from 'lucide-react';
import { QuizMeIcon } from './icons/QuizMeIcons';
import { LottieBadge } from './animations/LottieBadge';
import { useFoundation } from '../context/FoundationContext';
import {
  Question,
  QuizResponse,
  PersonaType,
  UserStats,
  AssessmentConfig,
  ExamFormatId,
} from '../types/quiz';
import {
  EXAM_FORMAT_CATALOG,
  getExamFormatSpec,
  evaluateExamBoardGrade,
} from '../utils/examFormats';
import { audioEngine } from '../utils/audioEngine';
import { speechEngine } from '../utils/speech';
import { usePomodoro } from '../context/PomodoroContext';
import { useTheme, FONT_CATALOG } from '../context/ThemeContext';
import { MediaAttributionBadge } from './MediaAttributionBadge';

const VoiceSettingsModal = React.lazy(() => import('./VoiceSettingsModal').then((m) => ({ default: m.VoiceSettingsModal })));
const KeyboardShortcutsModal = React.lazy(() => import('./KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal })));
const ExamWorksheetModal = React.lazy(() => import('./ExamWorksheetModal').then((m) => ({ default: m.ExamWorksheetModal })));
const FlashcardStudyDeck = React.lazy(() => import('./FlashcardStudyDeck').then((m) => ({ default: m.FlashcardStudyDeck })));
import type { AcademicProfile } from '../types/academicProfile';
import { EDUCATIONAL_IMAGE_CATEGORY_LABELS, QUESTION_STYLE_CATALOG } from '../data/academicCatalog';
import { areMathAnswersEquivalent, normalizeDifficultyTier } from '../utils/academicCalibration';
import {
  resolveQuestionFormat,
  deterministicShuffle,
  buildRatingScaleOptions,
  gradeExtendedQuestion,
} from '../utils/questionFormatHelpers';
import { MascotAvatar } from './MascotAvatar';
import { classifyAudience, AUDIENCE_TIER_CONFIG } from '../utils/audienceClassifier';
import { StudyToolsWidget } from './StudyToolsWidget';
import {
  getQuestionStageProps,
  getStaggerCardProps,
  getInteractiveTileProps,
  getPopoverSpringProps,
  getCategoryTransition,
  useMotionConfig,
} from '../utils/motionPresets';
import {
  AnimatedCounter,
  MotionAccordion,
  VoiceWaveformPulse,
} from './animations/MotionPrimitives';
import {
  loadQuizAppearance,
  resolveAppearanceClasses,
  type ExtendedQuizAppearanceConfig,
} from '../utils/quizAppearanceEngine';
import { formatQuestionNumber } from '../utils/questionFormatting';
import {
  inferQuestionDifficulty,
  inferQuestionTopic,
  getEncouragingFeedbackCopy,
  getDetailedAnswerExplanation,
  generateFollowUpQuestion,
  recordTopicAttemptAndAdaptDifficulty,
  interleaveQuestionsByTopic,
  recordQuestionMiss,
  getQuestionMissCount,
  saveTakeawayNote,
  recordFixedMistakeInProfile,
  recordConsistentPracticeSession,
  getHintUsageForQuestion,
  recordHintUsageForQuestion,
  generateTwoStepHintsForQuestion,
  QuestionHintUsageRecord,
  recordWrongAnswerChoice,
  recordDailyPracticeMinutesAndQuestions,
  recordDailyChallengeCompletion,
  recordBossChallengePassed,
  loadPersistedTextSize,
  savePersistedTextSize,
} from '../utils/adaptiveLearningEngine';
import { DifficultyType } from '../types/quiz';
import { MathText } from './ui/MathText';

interface QuizRunnerProps {
  quiz: QuizResponse;
  persona: PersonaType;
  stats: UserStats;
  assessmentConfig: AssessmentConfig;
  academicProfile?: AcademicProfile | null;
  isFocusMode?: boolean;
  onToggleFocusMode?: (val: boolean) => void;
  onUpdateStats: (newStats: Partial<UserStats>) => void;
  onFinishQuiz: (results: {
    quiz: QuizResponse;
    answers: Array<{ questionId: number; isCorrect: boolean; userAnswer: string }>;
    score: number;
    total: number;
    xpEarned: number;
    gemsEarned: number;
    timeSpentSeconds: number;
    flaggedIds: number[];
    fixedQuestionIds?: number[];
  }) => void;
  onQuitQuiz: () => void;
  onOpenTutor: (q: Question) => void;
  onOpenWorksheet?: (quiz: QuizResponse) => void;
}

export const QuizRunner: React.FC<QuizRunnerProps> = ({
  quiz,
  persona,
  stats,
  assessmentConfig,
  isFocusMode = false,
  onToggleFocusMode,
  onUpdateStats,
  onFinishQuiz,
  onQuitQuiz,
  onOpenTutor,
  onOpenWorksheet,
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<
    Record<number, { isCorrect?: boolean; userAnswer: string; checked: boolean }>
  >({});
  const [flaggedIds, setFlaggedIds] = useState<Set<number>>(new Set());

  // Input states for current question
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [fillBlankAnswer, setFillBlankAnswer] = useState<string>('');
  const [openTextAnswer, setOpenTextAnswer] = useState<string>('');
  const [multiSelectAnswers, setMultiSelectAnswers] = useState<string[]>([]);
  const [matchingAnswers, setMatchingAnswers] = useState<Record<string, string>>({});
  const [sequenceOrder, setSequenceOrder] = useState<string[]>([]);
  const [structuredPartAnswers, setStructuredPartAnswers] = useState<Record<string, string>>({});
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [isEvaluatingOpen, setIsEvaluatingOpen] = useState<boolean>(false);
  const [openEvaluation, setOpenEvaluation] = useState<{
    isCorrect: boolean;
    score: number;
    feedback: string;
  } | null>(null);

  // Scratchpad drawer
  const [showScratchpad, setShowScratchpad] = useState<boolean>(false);
  const [scratchpadText, setScratchpadText] = useState<string>('');

  // Shortcuts, Flashcards, Study Guide & Worksheet Modals
  const [showShortcutsModal, setShowShortcutsModal] = useState<boolean>(false);
  const [isWorksheetModalOpen, setIsWorksheetModalOpen] = useState<boolean>(false);
  const [isFlashcardModalOpen, setIsFlashcardModalOpen] = useState<boolean>(false);
  const [showStudyGuidePanel, setShowStudyGuidePanel] = useState<boolean>(false);

  // QoL & Accessibility: Persisted Font Size Scaling & Zen Mode
  const [fontSizeScale, setFontSizeScale] = useState<'normal' | 'large' | 'xlarge'>(() =>
    loadPersistedTextSize()
  );
  const [isZenMode, setIsZenMode] = useState<boolean>(false);
  const [showFontPopover, setShowFontPopover] = useState<boolean>(false);
  const [quizAppearance, setQuizAppearance] = useState<ExtendedQuizAppearanceConfig>(() =>
    loadQuizAppearance()
  );
  useEffect(() => {
    const onAppearanceChange = () => setQuizAppearance(loadQuizAppearance());
    window.addEventListener('quizme:appearance-changed', onAppearanceChange);
    return () => window.removeEventListener('quizme:appearance-changed', onAppearanceChange);
  }, []);
  const resolvedAppearance = resolveAppearanceClasses(quizAppearance);
  const {
    fontFamily,
    setFontFamily,
    autoReadQuestions,
    setAutoReadQuestions,
  } = useTheme();
  const motionCfg = useMotionConfig();
  const motionOpts = motionCfg;
  const animateUI = motionCfg.canAnimate;
  const questionStageProps = getQuestionStageProps(motionCfg);
  const interactiveTileProps = getInteractiveTileProps(motionCfg);

  const updateFontSizeScale = (nextSize: 'normal' | 'large' | 'xlarge') => {
    setFontSizeScale(nextSize);
    savePersistedTextSize(nextSize);
  };

  // QoL: Auto-Next on Correct, Option Elimination, Matrix Filter, Spoiler Shield & Image Zoom
  const [autoNextOnCorrect, setAutoNextOnCorrect] = useState<boolean>(false);
  const [eliminatedOptions, setEliminatedOptions] = useState<Record<number, string[]>>({});
  const [matrixFilter, setMatrixFilter] = useState<'all' | 'todo' | 'flagged'>('all');
  const [peekImageClue, setPeekImageClue] = useState<boolean>(false);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(() => new Set());

  // Microphone Voice Answer States
  const [isListeningVoice, setIsListeningVoice] = useState<boolean>(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string>('');
  const [voiceFeedbackMsg, setVoiceFeedbackMsg] = useState<string | null>(null);
  const [autoCheckVoice, setAutoCheckVoice] = useState<boolean>(true);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Voice & Narration Settings Modal
  const [showVoiceSettings, setShowVoiceSettings] = useState<boolean>(false);
  const [isSpeakingCurrent, setIsSpeakingCurrent] = useState<boolean>(false);
  const [isSpeakingExplanation, setIsSpeakingExplanation] = useState<boolean>(false);

  // Ambient Focus Tone
  const [isFocusHumActive, setIsFocusHumActive] = useState<boolean>(false);

  // Copied code status
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Hints (Up to 2 Hints per Question with Slight Point Cost, Never Blocks Mastery) & AI Tutor Concept Summary States
  const [showHint, setShowHint] = useState<boolean>(false);
  const [currentHintUsage, setCurrentHintUsage] = useState<QuestionHintUsageRecord | null>(null);
  const [conceptSummaries, setConceptSummaries] = useState<
    Record<
      number,
      {
        conceptTitle: string;
        simplifiedSummary: string;
        realWorldAnalogy: string;
        keyPrinciple: string;
        generatedPostAnswer?: boolean;
      }
    >
  >({});
  const [isGeneratingConcept, setIsGeneratingConcept] = useState<boolean>(false);
  const [showConceptCard, setShowConceptCard] = useState<boolean>(false);
  const [savedConceptToNotes, setSavedConceptToNotes] = useState<Record<number, boolean>>({});

  // Foundation Mode (Cognitive Scaffolding & First Principles)
  const { isFoundationMode, getFoundationScaffolding } = useFoundation();
  const [showFoundationCard, setShowFoundationCard] = useState<boolean>(false);

  // Interleaving & Adaptive Difficulty (70-80% Target) States
  const [isInterleavedMode, setIsInterleavedMode] = useState<boolean>(
    Boolean(assessmentConfig.interleavedMode)
  );
  const [activeExamFormat, setActiveExamFormat] = useState<ExamFormatId | undefined>(
    quiz.examFormat || (assessmentConfig.mode === 'exam' ? assessmentConfig.examFormat || 'waec' : undefined)
  );
  const isExamModeActive = Boolean(activeExamFormat || assessmentConfig.mode === 'exam');
  const activeExamSpec = getExamFormatSpec(activeExamFormat || 'waec');
  const [sessionQuestions, setSessionQuestions] = useState<Question[]>(() => {
    const tagged = (quiz.questions || []).map((q, idx) => ({
      ...q,
      difficulty: inferQuestionDifficulty(q, idx, quiz.difficulty),
      topic: inferQuestionTopic(q, quiz.quiz_title),
    }));
    return assessmentConfig.interleavedMode ? interleaveQuestionsByTopic(tagged) : tagged;
  });

  // Sync sessionQuestions when quiz prop changes
  useEffect(() => {
    const tagged = (quiz.questions || []).map((q, idx) => ({
      ...q,
      difficulty: inferQuestionDifficulty(q, idx, quiz.difficulty),
      topic: inferQuestionTopic(q, quiz.quiz_title),
    }));
    setSessionQuestions(isInterleavedMode ? interleaveQuestionsByTopic(tagged) : tagged);
  }, [quiz]);

  const handleToggleInterleavedMode = () => {
    audioEngine.playEvent('ui.select');
    const nextVal = !isInterleavedMode;
    setIsInterleavedMode(nextVal);
    const tagged = (quiz.questions || []).map((q, idx) => ({
      ...q,
      difficulty: inferQuestionDifficulty(q, idx, quiz.difficulty),
      topic: inferQuestionTopic(q, quiz.quiz_title),
    }));
    setSessionQuestions(nextVal ? interleaveQuestionsByTopic(tagged) : tagged);
  };

  // Adaptive Difficulty State (Target: 70-80% Accuracy per Topic)
  const [activeAdaptiveDifficulty, setActiveAdaptiveDifficulty] = useState<DifficultyType>(
    quiz.difficulty || 'Intermediate'
  );
  const [topicAccuracyPercent, setTopicAccuracyPercent] = useState<number>(75);
  const [adaptiveStepBanner, setAdaptiveStepBanner] = useState<string | null>(null);

  // Follow-Up Question (Same Concept, Different Wording) after a Miss
  const [activeFollowUpQuestion, setActiveFollowUpQuestion] = useState<Question | null>(null);
  const [followUpSelectedOption, setFollowUpSelectedOption] = useState<string | null>(null);
  const [followUpChecked, setFollowUpChecked] = useState<boolean>(false);
  const [followUpCorrect, setFollowUpCorrect] = useState<boolean>(false);

  // "Review Pile" that collects missed questions and resurfaces them later in the session
  const [reviewPile, setReviewPile] = useState<Question[]>([]);
  const [fixedQuestionIds, setFixedQuestionIds] = useState<number[]>([]);
  const [isReviewingPileMode, setIsReviewingPileMode] = useState<boolean>(false);
  const [reviewPileSelectedOption, setReviewPileSelectedOption] = useState<string | null>(null);
  const [reviewPileChecked, setReviewPileChecked] = useState<boolean>(false);
  const [reviewPileCorrect, setReviewPileCorrect] = useState<boolean>(false);

  // Optional "Explain it in your own words" prompt for missed questions
  const [ownWordsText, setOwnWordsText] = useState<string>('');
  const [ownWordsSaved, setOwnWordsSaved] = useState<boolean>(false);
  const [currentMissCount, setCurrentMissCount] = useState<number>(0);

  // Separate Optional "Speed Round" Mode (Timer is strictly optional and does not affect mastery levels)
  // Quiz-specific Timed Mode integration from Quiz Forms Creator
  const isQuizPerQuestionTimed = Boolean(quiz.timedMode && quiz.timerType === 'per_question');
  const isQuizTotalTimed = Boolean(quiz.timedMode && quiz.timerType === 'total');

  // Separate Optional "Speed Round" Mode (Timer is strictly optional and does not affect mastery levels)
  const [isSpeedRoundMode, setIsSpeedRoundMode] = useState<boolean>(
    isQuizPerQuestionTimed || Boolean(assessmentConfig.speedRoundMode ?? assessmentConfig.challengeMode ?? false)
  );
  const isChallengeMode = isSpeedRoundMode;
  const questionTimeLimit = isQuizPerQuestionTimed
    ? (quiz.perQuestionSeconds || 30)
    : (assessmentConfig.challengeTimerSeconds ?? 15);
  const [questionTimeRemaining, setQuestionTimeRemaining] = useState<number>(questionTimeLimit);
  const [lastSpeedMultiplier, setLastSpeedMultiplier] = useState<number | null>(null);
  const [speedMultipliers, setSpeedMultipliers] = useState<Record<number, number>>({});

  // Kahoot! Arcade Streak, Points & Power-Ups State
  const [kahootStreak, setKahootStreak] = useState<number>(0);
  const [kahootArcadePoints, setKahootArcadePoints] = useState<number>(0);
  const [lastPointsEarned, setLastPointsEarned] = useState<number>(0);
  const [doublePointsArmed, setDoublePointsArmed] = useState<boolean>(false);
  const [doublePointsUsed, setDoublePointsUsed] = useState<boolean>(false);
  const [streakShieldArmed, setStreakShieldArmed] = useState<boolean>(false);
  const [streakShieldUsed, setStreakShieldUsed] = useState<boolean>(false);
  const [streakSavedBanner, setStreakSavedBanner] = useState<boolean>(false);
  const [showCoinPopup, setShowCoinPopup] = useState<boolean>(false);
  const [coinPopupAmount, setCoinPopupAmount] = useState<number>(10);

  // Global Timer & Time Range System
  const [secondsElapsed, setSecondsElapsed] = useState<number>(0);
  const [liveTimeRangeEnabled, setLiveTimeRangeEnabled] = useState<boolean>(
    isQuizTotalTimed || Boolean(assessmentConfig.timerRangeEnabled || assessmentConfig.timeLimitMinutes > 0)
  );
  const [liveMinMinutes, setLiveMinMinutes] = useState<number>(
    isQuizTotalTimed ? 1 : assessmentConfig.minTimeMinutes ?? (assessmentConfig.timeLimitMinutes > 0 ? Math.max(1, Math.floor(assessmentConfig.timeLimitMinutes * 0.3)) : 2)
  );
  const [liveMaxMinutes, setLiveMaxMinutes] = useState<number>(
    (isQuizTotalTimed ? quiz.timeLimitMinutes : null) || assessmentConfig.maxTimeMinutes || assessmentConfig.timeLimitMinutes || 10
  );
  const [showTimeRangePopover, setShowTimeRangePopover] = useState<boolean>(false);

  const minRangeSecs = liveTimeRangeEnabled ? liveMinMinutes * 60 : 0;
  const totalTimeLimitSecs = liveTimeRangeEnabled ? liveMaxMinutes * 60 : assessmentConfig.timeLimitMinutes * 60;
  const isTimedExam = liveTimeRangeEnabled || assessmentConfig.timeLimitMinutes > 0 || isQuizTotalTimed;
  const isInTargetTimeRange =
    liveTimeRangeEnabled && secondsElapsed >= minRangeSecs && secondsElapsed <= totalTimeLimitSecs;

  // Pomodoro Context
  const {
    isOpen: isPomodoroOpen,
    toggleOpen: togglePomodoro,
    isRunning: isPomodoroRunning,
    timeLeft: pomodoroTimeLeft,
    formatTime: formatPomodoroTime,
  } = usePomodoro();

  if (!quiz.questions || quiz.questions.length === 0) {
    return (
      <div className="max-w-xl mx-auto p-8 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm my-12">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">No Questions Found</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">This assessment does not contain any questions. Please try generating a new quiz.</p>
        <button
          type="button"
          onClick={onQuitQuiz}
          className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition-colors cursor-pointer"
        >
          Return to Studio
        </button>
      </div>
    );
  }

  const currentQuestion = sessionQuestions[currentIndex] || sessionQuestions[0] || quiz.questions[0];
  const currentQuestionFormat = resolveQuestionFormat(currentQuestion);
  const currentQuestionDifficulty = inferQuestionDifficulty(currentQuestion, currentIndex, quiz.difficulty);
  const currentQuestionTopic = inferQuestionTopic(currentQuestion, quiz.quiz_title);
  const isAnswerChecked = userAnswers[currentQuestion.id]?.checked || false;
  const isCurrentCorrect = userAnswers[currentQuestion.id]?.isCorrect || false;

  // Subscribe to speech synthesis state
  useEffect(() => {
    const unsub = speechEngine.subscribeState((speaking, currentId) => {
      setIsSpeakingCurrent(speaking && currentId === `q_${currentQuestion.id}`);
      setIsSpeakingExplanation(speaking && currentId === `exp_${currentQuestion.id}`);
    });
    return () => unsub();
  }, [currentQuestion.id]);

  // Stop speaking on question change, and automatically read aloud when Auto-Read is ON
  useEffect(() => {
    speechEngine.stop();
    if (!autoReadQuestions) return;

    const timer = window.setTimeout(() => {
      speechEngine.speak(buildQuestionSpeechText(currentQuestion, currentIndex), {
        id: `q_${currentQuestion.id}`,
        lang: quiz.language,
      });
    }, 180);

    return () => window.clearTimeout(timer);
  }, [currentIndex, autoReadQuestions]);

  // Toggle ambient focus audio
  const handleToggleFocusHum = () => {
    const nextState = audioEngine.toggleFocusHum();
    setIsFocusHumActive(nextState);
  };

  // Copy code snippet
  const handleCopyCode = (code: string) => {
    audioEngine.playEvent('ui.copy');
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Cleanup audio & TTS on unmount
  useEffect(() => {
    return () => {
      audioEngine.stopFocusHum();
      speechEngine.stop();
    };
  }, []);

  const latestSubmitRef = useRef<() => void>(() => {});

  // Global Timer interval
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsElapsed((prev) => {
        if (isTimedExam && prev + 1 >= totalTimeLimitSecs) {
          // Time expired -> auto submit using latest answers ref
          clearInterval(timer);
          latestSubmitRef.current();
          return totalTimeLimitSecs;
        }
        return prev + 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isTimedExam, totalTimeLimitSecs]);

  // Challenge Mode: Per-question countdown timer
  useEffect(() => {
    if (!isChallengeMode || isAnswerChecked) {
      return;
    }

    setQuestionTimeRemaining(questionTimeLimit);

    const interval = setInterval(() => {
      setQuestionTimeRemaining((prev) => {
        if (prev <= 1) {
          // Time ran out for this question
          clearInterval(interval);
          handleTimeExpired();
          return 0;
        }
        if (prev <= 5) {
          // Subtle audio tick for final 4 seconds
          audioEngine.playEvent('quiz.urgent_tick', { priority: 'high' });
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [currentIndex, isChallengeMode, isAnswerChecked, questionTimeLimit]);

  // Handle Question Time Expiration in Challenge Mode
  const handleTimeExpired = () => {
    if (isAnswerChecked) return;
    audioEngine.playEvent('quiz.incorrect', { priority: 'normal' });

    const fallbackAnswer = selectedOption || fillBlankAnswer || openTextAnswer || '(Time Expired)';
    
    // Check if what they currently had selected happens to be right
    let isCorrect = false;
    if (currentQuestion.type === 'multiple_choice') {
      isCorrect = fallbackAnswer.trim().toLowerCase() === currentQuestion.correct_answer.trim().toLowerCase();
    } else if (currentQuestion.type === 'fill_in_blank') {
      isCorrect = fallbackAnswer.trim().toLowerCase() === currentQuestion.correct_answer.trim().toLowerCase();
    }

    setUserAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        userAnswer: fallbackAnswer,
        isCorrect,
        checked: true,
      },
    }));

    setSpeedMultipliers((prev) => ({
      ...prev,
      [currentQuestion.id]: 1.0,
    }));
    setLastSpeedMultiplier(1.0);
  };

  // Sync inputs when navigating between questions
  const questionShownAtRef = useRef<number>(Date.now());
  useEffect(() => {
    questionShownAtRef.current = Date.now();
    const existing = userAnswers[currentQuestion.id];
    const fmt = resolveQuestionFormat(currentQuestion);
    if (existing) {
      if (
        fmt === 'multiple_choice' ||
        fmt === 'true_false' ||
        fmt === 'dropdown' ||
        ((fmt === 'code_challenge' || fmt === 'diagram_interpretation') &&
          currentQuestion.options &&
          currentQuestion.options.length > 0)
      ) {
        setSelectedOption(existing.userAnswer);
      } else if (fmt === 'multi_select') {
        setMultiSelectAnswers(
          existing.userAnswer ? existing.userAnswer.split(',').map((s) => s.trim()).filter(Boolean) : []
        );
      } else if (fmt === 'rating_scale') {
        const parsedNum = Number(existing.userAnswer);
        setSelectedRating(!isNaN(parsedNum) ? parsedNum : null);
      } else if (fmt === 'ordering') {
        setSequenceOrder(deterministicShuffle(currentQuestion.sequence_items || [], currentQuestion.id));
      } else if (
        fmt === 'fill_in_blank' ||
        fmt === 'short_answer' ||
        fmt === 'mathematical' ||
        fmt === 'code_challenge' ||
        fmt === 'diagram_interpretation'
      ) {
        setFillBlankAnswer(existing.userAnswer);
      } else {
        setOpenTextAnswer(existing.userAnswer);
      }
    } else {
      setSelectedOption(null);
      setFillBlankAnswer('');
      setOpenTextAnswer('');
      setMultiSelectAnswers([]);
      setMatchingAnswers({});
      setSequenceOrder(
        fmt === 'ordering' && currentQuestion.sequence_items
          ? deterministicShuffle(currentQuestion.sequence_items, currentQuestion.id)
          : []
      );
      setStructuredPartAnswers({});
      setSelectedRating(null);
    }
    const existingHint = getHintUsageForQuestion(currentQuestion);
    setCurrentHintUsage(existingHint);
    setShowHint(existingHint.hintsUsedCount > 0);
    if (existingHint.hint2Used && currentQuestion.options && currentQuestion.options.length >= 3) {
      const twoStep = generateTwoStepHintsForQuestion(currentQuestion);
      if (twoStep.wrongOptionsToRemove.length > 0) {
        setEliminatedOptions((prev) => ({
          ...prev,
          [currentQuestion.id]: twoStep.wrongOptionsToRemove,
        }));
      }
    }
    setPeekImageClue(false);
    setVoiceTranscript('');
    setVoiceFeedbackMsg(null);
    setLastSpeedMultiplier(speedMultipliers[currentQuestion.id] || null);
    setActiveFollowUpQuestion(null);
    setFollowUpSelectedOption(null);
    setFollowUpChecked(false);
    setFollowUpCorrect(false);
    setOwnWordsText('');
    setOwnWordsSaved(false);
    setCurrentMissCount(getQuestionMissCount(currentQuestion));
    setShowConceptCard(false);
  }, [currentIndex, currentQuestion]);

  // Unlock Hint #1 (-15% pts, First Letter & Concept Clue) or Hint #2 (-30% pts total, Remove 2 Wrong Options)
  const handleUnlockHintTier = (tier: 1 | 2) => {
    audioEngine.playEvent('quiz.hint', { priority: 'normal' });
    const updatedUsage = recordHintUsageForQuestion(currentQuestion, tier);
    setCurrentHintUsage(updatedUsage);
    setShowHint(true);

    if (tier === 2) {
      const twoStep = generateTwoStepHintsForQuestion(currentQuestion);
      if (twoStep.wrongOptionsToRemove.length > 0) {
        setEliminatedOptions((prev) => ({
          ...prev,
          [currentQuestion.id]: twoStep.wrongOptionsToRemove,
        }));
        if (selectedOption && twoStep.wrongOptionsToRemove.includes(selectedOption)) {
          setSelectedOption(null);
        }
      }
    }
  };

  // Calls the AI Tutor to generate a simplified 'Explain this Concept' summary specific to the active question's context
  const handleExplainConcept = async (targetQuestion: Question = currentQuestion, forceRefresh = false) => {
    audioEngine.playEvent('ui.select');
    const qId = targetQuestion.id;
    const isCheckedNow = Boolean(userAnswers[qId]?.checked);
    const cached = conceptSummaries[qId];

    if (showConceptCard && cached && !forceRefresh && cached.generatedPostAnswer === isCheckedNow) {
      setShowConceptCard(false);
      return;
    }

    setShowConceptCard(true);
    if (cached && !forceRefresh && cached.generatedPostAnswer === isCheckedNow) {
      return;
    }

    setIsGeneratingConcept(true);
    const qTopic = inferQuestionTopic(targetQuestion, quiz.quiz_title);
    const qDiff = inferQuestionDifficulty(targetQuestion, currentIndex, quiz.difficulty);

    try {
      const response = await apiFetch('/api/explain-concept', {
        method: 'POST',
        body: JSON.stringify({
          question: targetQuestion.question,
          topic: qTopic,
          domain: targetQuestion.domain,
          difficulty: qDiff,
          quizTitle: quiz.quiz_title,
          codeSnippet: targetQuestion.code_snippet,
          explanation: targetQuestion.explanation,
          correctAnswer: targetQuestion.correct_answer,
          isAnswerChecked: isCheckedNow,
          persona,
        }),
      });
      const data = await safeReadJsonResponse<any>(response);
      if (response.ok && data.success && data.concept) {
        setConceptSummaries((prev) => ({
          ...prev,
          [qId]: {
            ...data.concept,
            generatedPostAnswer: isCheckedNow,
          },
        }));
      } else {
        throw new Error(data.error || 'Fallback concept summary');
      }
    } catch {
      setConceptSummaries((prev) => ({
        ...prev,
        [qId]: {
          conceptTitle: `${qTopic} — Simplified Concept`,
          simplifiedSummary: targetQuestion.explanation
            ? `In plain terms, this question focuses on ${qTopic.toLowerCase()}. ${
                isCheckedNow
                  ? targetQuestion.explanation
                  : 'Identify the primary rule connecting the scenario in the question to the core mechanism.'
              }`
            : `This question explores the foundational principles of ${qTopic}. Break the stem down into what is changing and what rule governs that change.`,
          realWorldAnalogy: `Think of ${qTopic.toLowerCase()} like a blueprint: when the foundational rule is respected, the whole system works predictably.`,
          keyPrinciple: isCheckedNow
            ? `Key Rule: "${targetQuestion.correct_answer}" directly satisfies the core mechanism of ${qTopic}.`
            : `Focus on the underlying cause-and-effect relationship in ${qTopic} rather than surface wording.`,
          generatedPostAnswer: isCheckedNow,
        },
      }));
    } finally {
      setIsGeneratingConcept(false);
    }
  };

  const handleSaveConceptToMyNotes = (targetQuestion: Question = currentQuestion) => {
    const summary = conceptSummaries[targetQuestion.id];
    if (!summary) return;
    audioEngine.playEvent('quiz.complete', { priority: 'high' });
    const qTopic = inferQuestionTopic(targetQuestion, quiz.quiz_title);
    saveTakeawayNote({
      oneLineTakeaway: `AI Tutor (${summary.conceptTitle}): ${summary.simplifiedSummary} [Key Rule: ${summary.keyPrinciple}]`,
      topic: qTopic,
      quizTitle: quiz.quiz_title,
    });
    setSavedConceptToNotes((prev) => ({ ...prev, [targetQuestion.id]: true }));
  };

  // Stop active voice recognition when switching questions or unmounting
  const stopVoiceRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListeningVoice(false);
  };

  useEffect(() => {
    stopVoiceRecognition();
  }, [currentIndex]);

  // Redacts the correct answer from image captions prior to answering so images never spoil the answer
  const getSpoilerSafeCaption = (rawCaption?: string | null): string => {
    if (!rawCaption) return 'Visual reference for this question';
    const ans = (currentQuestion.correct_answer || '').trim();
    if (!ans) return rawCaption;

    let safe = rawCaption;
    const escapedAns = ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    safe = safe.replace(new RegExp(escapedAns, 'gi'), '[•••]');

    const stopWords = new Set(['that', 'this', 'with', 'from', 'have', 'what', 'when', 'where', 'which', 'both', 'none', 'above', 'below', 'into', 'over', 'under']);
    const ansTokens = ans
      .split(/[\s,;/()-]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !stopWords.has(t.toLowerCase()));

    for (const tok of ansTokens) {
      const escapedTok = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      safe = safe.replace(new RegExp(`\\b${escapedTok}\\b`, 'gi'), '[•••]');
    }
    return safe;
  };

  // Matches spoken microphone transcript to the current question's options or text input
  const applySpokenAnswer = (rawText: string, serverMatchedOption?: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    setVoiceTranscript(clean);

    const lower = clean.toLowerCase().replace(/[.,!?]/g, '').trim();
    const wantsImmediateSubmit =
      autoCheckVoice ||
      /\b(submit|check answer|final answer|lock in)\b/i.test(lower);

    const strippedSpeech = lower
      .replace(/\b(submit|check answer|final answer|lock in|my answer is|the answer is|i choose|i pick|select)\b/gi, '')
      .trim();

    if (
      currentQuestion.type === 'multiple_choice' ||
      (currentQuestion.type === 'code_media_challenge' &&
        currentQuestion.options &&
        currentQuestion.options.length > 0)
    ) {
      const opts = currentQuestion.options || [];
      let matchedOpt: string | null = null;
      let matchedIdx = -1;

      if (serverMatchedOption && opts.includes(serverMatchedOption)) {
        matchedOpt = serverMatchedOption;
        matchedIdx = opts.indexOf(serverMatchedOption);
      }

      // 1. Check explicit letter / number commands ("Option A", "A", "1", "First", etc.)
      if (!matchedOpt) {
        const letterMatch =
          strippedSpeech.match(/^(?:option|choice|letter|answer)?\s*([abcd])$/i) ||
          lower.match(/\b(?:option|choice|letter)\s+([abcd])\b/i);
        if (letterMatch) {
          const idx = ['a', 'b', 'c', 'd'].indexOf(letterMatch[1].toLowerCase());
          if (idx >= 0 && idx < opts.length) {
            matchedOpt = opts[idx];
            matchedIdx = idx;
          }
        }
      }

      if (!matchedOpt) {
        const numMap: Record<string, number> = {
          '1': 0, 'one': 0, 'first': 0, 'first one': 0,
          '2': 1, 'two': 1, 'second': 1, 'second one': 1,
          '3': 2, 'three': 2, 'third': 2, 'third one': 2,
          '4': 3, 'four': 3, 'fourth': 3, 'fourth one': 3, 'last': opts.length - 1,
        };
        const cleanedNum = strippedSpeech.replace(/^(?:number|option|choice)\s+/i, '').trim();
        if (cleanedNum in numMap && numMap[cleanedNum] < opts.length) {
          matchedIdx = numMap[cleanedNum];
          matchedOpt = opts[matchedIdx];
        }
      }

      // 2. Fuzzy text similarity match against each option
      if (!matchedOpt && opts.length > 0) {
        let bestScore = 0;
        const speechTokens = strippedSpeech.split(/\s+/).filter((w) => w.length > 1);

        opts.forEach((opt, idx) => {
          const optLower = opt.toLowerCase().replace(/[.,!?]/g, '').trim();
          let score = 0;
          if (optLower === strippedSpeech || optLower === lower) {
            score = 100;
          } else if (optLower.includes(strippedSpeech) && strippedSpeech.length >= 3) {
            score = 80;
          } else if (strippedSpeech.includes(optLower) && optLower.length >= 2) {
            score = 75;
          } else {
            const optTokens = optLower.split(/\s+/).filter((w) => w.length > 1);
            let hits = 0;
            for (const st of speechTokens) {
              if (optTokens.some((ot) => ot.includes(st) || st.includes(ot))) {
                hits++;
              }
            }
            if (optTokens.length > 0 && hits > 0) {
              score = (hits / Math.max(optTokens.length, speechTokens.length)) * 65 + hits * 10;
            }
          }

          if (score > bestScore) {
            bestScore = score;
            matchedOpt = opt;
            matchedIdx = idx;
          }
        });

        if (bestScore < 15) {
          matchedOpt = null;
          matchedIdx = -1;
        }
      }

      if (matchedOpt && matchedIdx >= 0) {
        audioEngine.playEvent('ui.select');
        setSelectedOption(matchedOpt);
        const letter = ['A', 'B', 'C', 'D'][matchedIdx] || `${matchedIdx + 1}`;
        setVoiceFeedbackMsg(`Heard "${clean}" → Selected Option ${letter}: ${matchedOpt}`);
        if (wantsImmediateSubmit) {
          setTimeout(() => {
            handleVoiceDirectCheck(matchedOpt!);
          }, 350);
        }
      } else {
        audioEngine.playEvent('ui.click');
        setVoiceFeedbackMsg(
          `Heard "${clean}" — Say "Option A/B/C/D" or speak the exact choice text to select.`
        );
      }
      return;
    }

    if (currentQuestion.type === 'fill_in_blank' || currentQuestion.type === 'code_media_challenge') {
      const cleanTerm = clean.replace(/[.!?]+$/, '').trim();
      const bank = currentQuestion.blank_context?.word_bank || [];
      const bankMatch = bank.find(
        (w) =>
          w.toLowerCase() === cleanTerm.toLowerCase() ||
          cleanTerm.toLowerCase().includes(w.toLowerCase())
      );
      const chosen = bankMatch || cleanTerm;
      audioEngine.playEvent('ui.select');
      setFillBlankAnswer(chosen);
      setVoiceFeedbackMsg(`Heard "${clean}" → Filled blank with "${chosen}"`);
      if (wantsImmediateSubmit && chosen.length > 0) {
        setTimeout(() => {
          handleVoiceDirectCheck(chosen);
        }, 350);
      }
      return;
    }

    if (currentQuestion.type === 'open_explanation') {
      audioEngine.playEvent('ui.select');
      setOpenTextAnswer((prev) => {
        const next = prev ? `${prev.trim()} ${clean}` : clean;
        return next;
      });
      setVoiceFeedbackMsg(`Dictated to answer: "${clean}"`);
    }
  };

  // Helper to check a voice-supplied answer immediately
  const handleVoiceDirectCheck = (directAnswer: string) => {
    if (isAnswerChecked || !directAnswer.trim()) return;
    if (
      currentQuestion.type === 'multiple_choice' ||
      currentQuestion.type === 'fill_in_blank' ||
      (currentQuestion.type === 'code_media_challenge' && currentQuestion.options?.length)
    ) {
      const isCorrect =
        directAnswer.trim().toLowerCase() ===
          currentQuestion.correct_answer.trim().toLowerCase() ||
        (currentQuestion.question_style === 'mathematical' &&
          areMathAnswersEquivalent(directAnswer, currentQuestion.correct_answer));

      if (isCorrect) {
        audioEngine.playEvent('quiz.correct', { priority: 'normal' });
        triggerStandardConfetti();
        const earnedCoins = 10;
        addMascotCoinsGlobal(earnedCoins);
        setCoinPopupAmount(earnedCoins);
        setShowCoinPopup(true);
        setTimeout(() => setShowCoinPopup(false), 2000);
        if (autoNextOnCorrect) {
          setTimeout(() => {
            if (currentIndex + 1 < sessionQuestions.length) {
              setCurrentIndex((prev) => prev + 1);
            }
          }, 1450);
        }
      } else {
        audioEngine.playEvent('quiz.incorrect', { priority: 'normal' });
      }

      setUserAnswers((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          userAnswer: directAnswer.trim(),
          isCorrect,
          checked: true,
        },
      }));
    }
  };

  // Starts or stops Microphone Voice Answering (Web Speech API + MediaRecorder Server Fallback)
  const handleToggleVoiceAnswer = async () => {
    if (isAnswerChecked) return;
    audioEngine.playEvent('ui.click');
    speechEngine.stop();

    if (isListeningVoice) {
      stopVoiceRecognition();
      return;
    }

    setVoiceFeedbackMsg('Listening... Speak your answer or say "Option A, B, C, or D"');
    setIsListeningVoice(true);

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognitionAPI) {
      try {
        const recognition = new SpeechRecognitionAPI();
        recognitionRef.current = recognition;
        recognition.lang = quiz.language || speechEngine.getSettings().currentLanguage || 'en-US';
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 3;

        let finalTranscript = '';

        recognition.onresult = (event: any) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const tr = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += tr;
            } else {
              interim += tr;
            }
          }
          const currentSpoken = (finalTranscript || interim).trim();
          if (currentSpoken) {
            setVoiceTranscript(currentSpoken);
          }
          if (finalTranscript.trim()) {
            applySpokenAnswer(finalTranscript.trim());
          }
        };

        recognition.onerror = () => {
          setIsListeningVoice(false);
        };

        recognition.onend = () => {
          setIsListeningVoice(false);
        };

        recognition.start();
        return;
      } catch {
        // Fall through to MediaRecorder fallback
      }
    }

    // Fallback: Record microphone via MediaRecorder and transcribe via /api/transcribe-answer
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        audioChunksRef.current = [];

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setIsListeningVoice(false);
          const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (audioBlob.size === 0) return;

          setVoiceFeedbackMsg('Transcribing spoken answer...');
          const reader = new FileReader();
          reader.onloadend = async () => {
            try {
              const base64Audio = String(reader.result || '');
              const res = await apiFetch('/api/transcribe-answer', {
                method: 'POST',
                body: JSON.stringify({
                  audioBase64: base64Audio,
                  mimeType: recorder.mimeType || 'audio/webm',
                  language: quiz.language || 'en-US',
                  options: currentQuestion.options,
                  question: currentQuestion.question,
                }),
              });
              const data = await safeReadJsonResponse<any>(res);
              if (data.success && data.transcript) {
                applySpokenAnswer(data.transcript, data.matchedOption);
              } else {
                setVoiceFeedbackMsg('Could not hear clearly. Please try speaking again.');
              }
            } catch {
              setVoiceFeedbackMsg('Voice transcription unavailable. Please try again.');
            }
          };
          reader.readAsDataURL(audioBlob);
        };

        recorder.start();
        setTimeout(() => {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 4000);
      } catch {
        setIsListeningVoice(false);
        setVoiceFeedbackMsg('Microphone permission is needed to speak answers.');
      }
    } else {
      setIsListeningVoice(false);
      setVoiceFeedbackMsg('Voice input is not supported in this browser.');
    }
  };

  // Toggle strike-through elimination on a Multiple Choice option
  const toggleEliminateOption = (optionText: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAnswerChecked) return;
    audioEngine.playEvent('ui.click');
    setEliminatedOptions((prev) => {
      const currentList = prev[currentQuestion.id] || [];
      const exists = currentList.includes(optionText);
      const nextList = exists
        ? currentList.filter((o) => o !== optionText)
        : [...currentList, optionText];
      return { ...prev, [currentQuestion.id]: nextList };
    });
    if (selectedOption === optionText) {
      setSelectedOption(null);
    }
  };

  // 50/50 Smart Narrow: Eliminate 2 wrong distractors on MCQ questions
  const handleFiftyFiftyNarrow = () => {
    if (isAnswerChecked || !currentQuestion.options || currentQuestion.options.length < 3) return;
    audioEngine.playEvent('quiz.hint', { priority: 'normal' });
    const wrongOptions = currentQuestion.options.filter(
      (o) => o.trim().toLowerCase() !== currentQuestion.correct_answer.trim().toLowerCase()
    );
    const toEliminate = wrongOptions.slice(0, 2);
    setEliminatedOptions((prev) => ({
      ...prev,
      [currentQuestion.id]: toEliminate,
    }));
    if (selectedOption && toEliminate.includes(selectedOption)) {
      setSelectedOption(null);
    }
  };

  // Enhanced Keyboard hotkeys & navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      if (e.key === '?' && !isTyping) {
        e.preventDefault();
        audioEngine.playEvent('ui.click');
        setShowShortcutsModal(true);
        return;
      }

      // Focus Mode Hotkeys: 'F' toggles, 'Escape' exits
      if (!isTyping && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        audioEngine.playEvent('ui.click');
        onToggleFocusMode?.(!isFocusMode);
        return;
      }

      if (e.key === 'Escape' && isFocusMode) {
        e.preventDefault();
        audioEngine.playEvent('ui.click');
        onToggleFocusMode?.(false);
        return;
      }

      if (showScratchpad && isTyping) return;

      const isSingleChoiceOptionFormat =
        currentQuestionFormat === 'multiple_choice' ||
        currentQuestionFormat === 'true_false' ||
        ((currentQuestionFormat === 'code_challenge' ||
          currentQuestionFormat === 'diagram_interpretation') &&
          Boolean(currentQuestion.options && currentQuestion.options.length > 0));

      // Handle option selection hotkeys (1-4 or A-D)
      if (!isTyping && isSingleChoiceOptionFormat) {
        const num = parseInt(e.key);
        const optionsCount = currentQuestion.options?.length || 0;
        if (!isNaN(num) && num >= 1 && num <= optionsCount && !isAnswerChecked) {
          e.preventDefault();
          setSelectedOption(currentQuestion.options![num - 1]);
          audioEngine.playEvent('ui.click');
          return;
        }

        const lowerKey = e.key.toLowerCase();
        const letterIndex = ['a', 'b', 'c', 'd'].indexOf(lowerKey);
        if (letterIndex >= 0 && letterIndex < optionsCount && !isAnswerChecked) {
          e.preventDefault();
          setSelectedOption(currentQuestion.options![letterIndex]);
          audioEngine.playEvent('ui.click');
          return;
        }
      }

      // Ctrl+Enter (or Cmd+Enter) submits or moves next; Enter alone moves downwards
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (!isAnswerChecked && canCheckAnswer()) {
          e.preventDefault();
          handleCheckOrSaveAnswer();
        } else if (isAnswerChecked) {
          e.preventDefault();
          if (currentIndex < quiz.questions.length - 1) {
            handleJumpToQuestion(currentIndex + 1);
          } else {
            handleSubmitAssessment();
          }
        }
        return;
      }

      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
        if (activeTag === 'TEXTAREA') {
          // Allow default Enter behavior in textarea (moves downwards to new line)
          return;
        }
        if (
          !isTyping &&
          !isAnswerChecked &&
          isSingleChoiceOptionFormat &&
          currentQuestion.options &&
          currentQuestion.options.length > 0
        ) {
          e.preventDefault();
          const opts = currentQuestion.options;
          const curIdx = selectedOption ? opts.indexOf(selectedOption) : -1;
          const nextIdx = (curIdx + 1) % opts.length;
          setSelectedOption(opts[nextIdx]);
          audioEngine.playEvent('ui.click');
          return;
        }
      }

      if (isTyping) return;

      // Question navigation arrows
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        e.preventDefault();
        handleJumpToQuestion(currentIndex - 1);
      } else if (e.key === 'ArrowRight' && currentIndex < quiz.questions.length - 1) {
        e.preventDefault();
        handleJumpToQuestion(currentIndex + 1);
      }

      // Hotkey B: Bookmark / Flag
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        toggleFlag(currentQuestion.id);
      }

      // Hotkey H: Hint
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setShowHint((prev) => !prev);
      }

      // Hotkey T: Tutor
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        audioEngine.playEvent('ui.click');
        onOpenTutor(currentQuestion);
      }

      // Hotkey S: Scratchpad
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setShowScratchpad((prev) => !prev);
      }

      // Hotkey V: Voice Read Question
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        handleSpeakQuestion();
      }

      // Hotkey M: Microphone Speak Answer
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleVoiceAnswer();
      }

      // Hotkey Z: Zen Mode
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        setIsZenMode((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentIndex,
    isAnswerChecked,
    selectedOption,
    fillBlankAnswer,
    openTextAnswer,
    multiSelectAnswers,
    matchingAnswers,
    sequenceOrder,
    structuredPartAnswers,
    selectedRating,
    currentQuestionFormat,
    showScratchpad,
    currentQuestion,
    quiz.questions.length,
  ]);

  const toggleFlag = (qId: number) => {
    audioEngine.playEvent('ui.click');
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const canCheckAnswer = (): boolean => {
    const fmt = currentQuestionFormat;
    if (fmt === 'multi_select') {
      return multiSelectAnswers.length > 0;
    }
    if (fmt === 'matching') {
      const pairs = currentQuestion.matching_pairs || [];
      return pairs.length > 0 && pairs.every((p) => Boolean(matchingAnswers[p.id]?.trim()));
    }
    if (fmt === 'ordering') {
      return sequenceOrder.length > 0;
    }
    if (fmt === 'rating_scale') {
      return selectedRating !== null;
    }
    if (fmt === 'structured') {
      const parts = currentQuestion.sub_parts || [];
      if (parts.length > 0) {
        return parts.some((p) => Boolean(structuredPartAnswers[p.label]?.trim()));
      }
      return openTextAnswer.trim().length > 0;
    }
    if (
      fmt === 'multiple_choice' ||
      fmt === 'true_false' ||
      fmt === 'dropdown'
    ) {
      return selectedOption !== null && selectedOption !== '';
    }
    if (fmt === 'fill_in_blank' || fmt === 'short_answer' || fmt === 'mathematical') {
      return fillBlankAnswer.trim().length > 0;
    }
    if (fmt === 'long_answer') {
      return openTextAnswer.trim().length > 0;
    }
    if (fmt === 'code_challenge' || fmt === 'diagram_interpretation') {
      return (
        selectedOption !== null ||
        fillBlankAnswer.trim().length > 0 ||
        openTextAnswer.trim().length > 0
      );
    }
    return false;
  };

  // Calculate speed multiplier based on remaining time in Challenge Mode (requires >=1.2s genuine reading dwell & no hint)
  const calculateSpeedMultiplier = (): number => {
    if (!isChallengeMode || showHint) return 1.0;
    const dwellMs = Date.now() - questionShownAtRef.current;
    if (dwellMs < 1200) return 1.0; // Prevent instant button-mash speed farming
    const timeFraction = questionTimeRemaining / questionTimeLimit;
    if (timeFraction >= 0.7) {
      return 2.5; // Top speed (< 30% of allowed time used)
    } else if (timeFraction >= 0.4) {
      return 2.0; // Fast (< 60% of allowed time used)
    } else if (timeFraction >= 0.2) {
      return 1.5; // Moderate
    }
    return 1.1; // Baseline speed bonus for beating the timer
  };

  const handleCheckOrSaveAnswer = async () => {
    if (!canCheckAnswer()) return;

    const fmt = currentQuestionFormat;
    const gradeResult = gradeExtendedQuestion(currentQuestion, {
      selectedOption,
      multiSelectAnswers,
      textAnswer:
        fmt === 'long_answer' ? openTextAnswer : fillBlankAnswer || openTextAnswer,
      matchingAnswers,
      sequenceOrder,
      structuredPartAnswers,
      ratingValue: selectedRating,
    });

    let submitted = gradeResult.submittedText;
    let isCorrect = gradeResult.isCorrect;

    if (
      gradeResult.needsAiEval &&
      (fmt === 'long_answer' || fmt === 'structured' || currentQuestion.type === 'open_explanation')
    ) {
      // Fast deterministic numeric/math check if purely mathematical short numeric answer matches
      if (
        currentQuestion.question_style === 'mathematical' &&
        submitted.length < 40 &&
        areMathAnswersEquivalent(submitted, currentQuestion.correct_answer)
      ) {
        isCorrect = true;
        setOpenEvaluation({
          isCorrect: true,
          score: 100,
          feedback: 'Mathematically equivalent answer verified.',
        });
      } else {
        setIsEvaluatingOpen(true);
        try {
          const res = await apiFetch('/api/evaluate-answer', {
            method: 'POST',
            body: JSON.stringify({
              question: currentQuestion.question,
              correctAnswer: currentQuestion.correct_answer,
              userAnswer: submitted,
              explanation: currentQuestion.explanation,
              persona,
              rubric: currentQuestion.rubric,
              subject: currentQuestion.subject || quiz.subject,
              questionStyle: currentQuestion.question_style,
            }),
          });
          const evalData = await safeReadJsonResponse<any>(res);
          if (!res.ok || evalData.success === false) {
            throw new Error(evalData.error || 'Answer evaluation failed');
          }
          isCorrect = evalData.isCorrect ?? (evalData.score >= 60);
          setOpenEvaluation(evalData);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Unable to reach AI evaluator.';
          isCorrect = gradeResult.isCorrect;
          setOpenEvaluation({
            isCorrect,
            score: isCorrect ? 100 : 0,
            feedback: `Evaluation unavailable (${msg}). Compare your reasoning carefully against the model explanation below.`,
          });
        } finally {
          setIsEvaluatingOpen(false);
        }
      }
    }

    let multiplier = 1.0;
    if (isCorrect) {
      const nextStreak = kahootStreak + 1;
      setKahootStreak(nextStreak);
      setStreakSavedBanner(false);

      // Gamified elements: standard confetti burst & coin collection reward
      triggerStandardConfetti();
      const earnedCoins = nextStreak >= 3 ? 15 : 10;
      addMascotCoinsGlobal(earnedCoins);
      setCoinPopupAmount(earnedCoins);
      setShowCoinPopup(true);
      setTimeout(() => setShowCoinPopup(false), 2000);

      // Calculate Kahoot! style arcade points (base 750-1000 + streak bonus + 2x power-up)
      // Apply Hint Cost Multiplier (1.0x for 0 hints, 0.85x for 1 hint, 0.70x for 2 hints) — NEVER blocks mastery!
      const hintUsageNow = getHintUsageForQuestion(currentQuestion);
      const hintMultiplier = hintUsageNow.pointMultiplier ?? 1.0;
      const speedFactor = isChallengeMode
        ? Math.max(0.5, questionTimeRemaining / questionTimeLimit)
        : 0.88;
      let rawArcadePts =
        Math.round((600 + 400 * speedFactor) * hintMultiplier) +
        Math.min(500, (nextStreak - 1) * 100);
      if (doublePointsArmed) {
        rawArcadePts *= 2;
        setDoublePointsArmed(false);
        setDoublePointsUsed(true);
      }
      setLastPointsEarned(rawArcadePts);
      setKahootArcadePoints((prev) => prev + rawArcadePts);

      if (nextStreak >= 3) {
        audioEngine.playEvent('ascension.streak_milestone', { priority: 'high', streak: nextStreak });
        audioEngine.playEvent('quiz.correct', { streak: nextStreak, priority: 'normal' });
      } else if (isChallengeMode) {
        multiplier = calculateSpeedMultiplier();
        setSpeedMultipliers((prev) => ({
          ...prev,
          [currentQuestion.id]: multiplier,
        }));
        setLastSpeedMultiplier(multiplier);

        if (multiplier >= 2.0) {
          audioEngine.playEvent('ascension.xp_gain', { priority: 'high' });
          audioEngine.playEvent('quiz.correct', { streak: nextStreak, priority: 'normal' });
        } else {
          audioEngine.playEvent('quiz.correct', { streak: nextStreak, priority: 'normal' });
        }
      } else {
        audioEngine.playEvent('quiz.correct', { streak: nextStreak, priority: 'normal' });
      }
    } else {
      audioEngine.playEvent('quiz.incorrect', { streak: kahootStreak, priority: 'normal' });
      setLastPointsEarned(0);
      if (doublePointsArmed) {
        setDoublePointsArmed(false);
        setDoublePointsUsed(true);
      }
      if (streakShieldArmed && kahootStreak > 0) {
        // Streak Shield protects the streak!
        setStreakShieldArmed(false);
        setStreakShieldUsed(true);
        setStreakSavedBanner(true);
      } else {
        setKahootStreak(0);
        setStreakSavedBanner(false);
      }
      setSpeedMultipliers((prev) => ({
        ...prev,
        [currentQuestion.id]: 1.0,
      }));
      setLastSpeedMultiplier(1.0);
    }

    setUserAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        userAnswer: submitted,
        isCorrect,
        checked: true,
      },
    }));

    // Track player's recent accuracy per topic & adjust difficulty automatically (target: 70-80%)
    // Note: Using a hint NEVER blocks mastery credit!
    const adaptResult = recordTopicAttemptAndAdaptDifficulty(
      currentQuestionTopic,
      isCorrect,
      activeAdaptiveDifficulty,
      isSpeedRoundMode
    );
    setActiveAdaptiveDifficulty(adaptResult.nextDifficulty);
    setTopicAccuracyPercent(adaptResult.topicAccuracyPercent);
    if (adaptResult.adjustmentReason) {
      setAdaptiveStepBanner(adaptResult.adjustmentReason);
    }

    // Track daily practice goals (minutes & questions) + Streak Freeze progress
    recordDailyPracticeMinutesAndQuestions(0.5, 1);

    if (!isCorrect) {
      // 0. Track Mistake Pattern Detection (which wrong answer was chosen & which concept pair is confused)
      recordWrongAnswerChoice(currentQuestion, submitted);
      // 1. Add missed question to the Review Pile so it resurfaces later in the session
      setReviewPile((prev) => {
        if (prev.some((item) => item.id === currentQuestion.id)) return prev;
        return [...prev, currentQuestion];
      });
      // 2. Generate a similar follow-up question (same concept, different wording)
      setActiveFollowUpQuestion(generateFollowUpQuestion(currentQuestion));
      setFollowUpSelectedOption(null);
      setFollowUpChecked(false);
      setFollowUpCorrect(false);
      // 3. Track repeated misses for the "Explain in your own words" reflection hook
      const missCountNow = recordQuestionMiss(currentQuestion);
      setCurrentMissCount(missCountNow);
    }

    if (isCorrect && autoNextOnCorrect) {
      setTimeout(() => {
        if (currentIndex + 1 < sessionQuestions.length) {
          setCurrentIndex((prev) => prev + 1);
        }
      }, 1450);
    }
  };

  // Handle checking the Follow-Up Question (Same Concept, Different Wording)
  const handleCheckFollowUpAnswer = () => {
    if (!activeFollowUpQuestion || !followUpSelectedOption || followUpChecked) return;
    const isRight =
      followUpSelectedOption.trim().toLowerCase() ===
      activeFollowUpQuestion.correct_answer.trim().toLowerCase();
    setFollowUpChecked(true);
    setFollowUpCorrect(isRight);
    if (isRight) {
      audioEngine.playEvent('quiz.correct', { priority: 'normal' });
      recordFixedMistakeInProfile(1);
      setFixedQuestionIds((prev) =>
        prev.includes(currentQuestion.id) ? prev : [...prev, currentQuestion.id]
      );
      onUpdateStats({
        fixedMistakesCount: (stats.fixedMistakesCount || 0) + 1,
      });
    } else {
      audioEngine.playEvent('ui.click');
    }
  };

  // Handle checking a resurfaced question in the Review Pile
  const handleCheckReviewPileAnswer = () => {
    const activeReviewQ = reviewPile[0];
    if (!activeReviewQ || !reviewPileSelectedOption || reviewPileChecked) return;
    const isRight =
      reviewPileSelectedOption.trim().toLowerCase() ===
      activeReviewQ.correct_answer.trim().toLowerCase();
    setReviewPileChecked(true);
    setReviewPileCorrect(isRight);
    if (isRight) {
      audioEngine.playEvent('quiz.correct', { priority: 'normal' });
      recordFixedMistakeInProfile(1);
      setFixedQuestionIds((prev) =>
        prev.includes(activeReviewQ.id) ? prev : [...prev, activeReviewQ.id]
      );
      onUpdateStats({
        fixedMistakesCount: (stats.fixedMistakesCount || 0) + 1,
      });
    } else {
      audioEngine.playEvent('ui.click');
    }
  };

  const handleAdvanceReviewPile = () => {
    audioEngine.playEvent('ui.click');
    if (reviewPileCorrect) {
      const remaining = reviewPile.slice(1);
      setReviewPile(remaining);
      setReviewPileSelectedOption(null);
      setReviewPileChecked(false);
      setReviewPileCorrect(false);
      if (remaining.length === 0) {
        setIsReviewingPileMode(false);
      }
    } else {
      // Rotate to back of Review Pile so learner gets another encouraging shot
      const [first, ...rest] = reviewPile;
      setReviewPile([...rest, first]);
      setReviewPileSelectedOption(null);
      setReviewPileChecked(false);
      setReviewPileCorrect(false);
    }
  };

  const handleSaveInlineOwnWords = () => {
    if (!ownWordsText.trim()) return;
    audioEngine.playEvent('quiz.complete', { priority: 'high' });
    saveTakeawayNote({
      oneLineTakeaway: `My Explanation (${currentQuestionTopic}): ${ownWordsText.trim()}`,
      topic: currentQuestionTopic,
      quizTitle: quiz.quiz_title,
      ownWordsExplanations: [
        {
          questionId: currentQuestion.id,
          questionText: currentQuestion.question,
          userExplanation: ownWordsText.trim(),
          correctAnswer: currentQuestion.correct_answer,
        },
      ],
    });
    setOwnWordsSaved(true);
  };

  const handleJumpToQuestion = (index: number) => {
    audioEngine.playEvent('ui.click');
    setIsReviewingPileMode(false);
    setCurrentIndex(index);
  };

  const handleNext = () => {
    audioEngine.playEvent('ui.click');
    // Resurface Review Pile every 3 questions or before finishing the session!
    if (
      reviewPile.length > 0 &&
      !isReviewingPileMode &&
      (currentIndex + 1 >= sessionQuestions.length || (currentIndex + 1) % 3 === 0)
    ) {
      setIsReviewingPileMode(true);
      setReviewPileSelectedOption(null);
      setReviewPileChecked(false);
      setReviewPileCorrect(false);
      return;
    }

    if (currentIndex + 1 < sessionQuestions.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      handleSubmitAssessment();
    }
  };

  const handlePrev = () => {
    audioEngine.playEvent('ui.click');
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleSubmitAssessment = () => {
    audioEngine.playEvent('quiz.complete', { priority: 'critical' });

    const answersArray = quiz.questions.map((q) => {
      const rec = userAnswers[q.id];
      return {
        questionId: q.id,
        isCorrect: rec ? (rec.isCorrect || false) : false,
        userAnswer: rec ? rec.userAnswer : '',
      };
    });

    const totalCorrect = answersArray.filter((a) => a.isCorrect).length;
    const total = quiz.questions.length;
    
    // Effort-gated XP calculation: 0 correct answers = 0 XP
    // Hints slightly reduce points (0.85x for 1 hint, 0.70x for 2 hints) while keeping 100% mastery credit intact
    let xpEarned = 0;
    if (totalCorrect > 0) {
      answersArray.forEach((a) => {
        if (a.isCorrect) {
          const qObj = sessionQuestions.find((sq) => sq.id === a.questionId) || quiz.questions[0];
          const hintMult = getHintUsageForQuestion(qObj).pointMultiplier ?? 1.0;
          const speedMult = isChallengeMode ? speedMultipliers[a.questionId] || 1.0 : 1.0;
          xpEarned += Math.round(20 * hintMult * speedMult);
        }
      });

      if (isInTargetTimeRange && totalCorrect / Math.max(1, total) >= 0.6) {
        xpEarned = Math.round(xpEarned * 1.25);
      }
    }

    const gemsEarned = totalCorrect > 0 ? (isChallengeMode ? totalCorrect * 3 : totalCorrect * 2) : 0;

    recordConsistentPracticeSession({
      isInterleaved: isInterleavedMode,
      isSpeedRound: isSpeedRoundMode,
      accuracyPercent: Math.round((totalCorrect / Math.max(1, total)) * 100),
      fixedInSessionCount: fixedQuestionIds.length,
    });

    // Check if this session was a Daily Challenge or a Topic Boss Challenge
    if (quiz.tags?.includes('#DailyChallenge')) {
      recordDailyChallengeCompletion(totalCorrect, total);
    }
    if (quiz.tags?.includes('#BossChallenge') && totalCorrect / Math.max(1, total) >= 0.6) {
      const bossTag = quiz.tags.find((t) => t.startsWith('#BossTopic_'));
      const bossTopic = bossTag
        ? bossTag.replace('#BossTopic_', '')
        : inferQuestionTopic(sessionQuestions[0] || quiz.questions[0], quiz.quiz_title);
      recordBossChallengePassed(bossTopic);
    }

    onFinishQuiz({
      quiz: {
        ...quiz,
        examFormat: activeExamFormat || quiz.examFormat,
        questions: sessionQuestions,
      },
      answers: answersArray,
      score: totalCorrect,
      total,
      xpEarned,
      gemsEarned,
      timeSpentSeconds: secondsElapsed,
      flaggedIds: Array.from(flaggedIds),
      fixedQuestionIds,
    });
  };
  latestSubmitRef.current = handleSubmitAssessment;

  const buildQuestionSpeechText = (q: Question, idx: number): string => {
    const settings = speechEngine.getSettings();
    let textToSpeak = `Question ${idx + 1}. ${q.question}`;

    if (settings.readCodeSnippet && q.code_snippet) {
      textToSpeak += `. Code snippet in ${q.language || 'code'} provided.`;
    }

    if (settings.readOptions && q.type === 'multiple_choice' && q.options) {
      const optionsText = q.options
        .map((opt, oIdx) => `Option ${String.fromCharCode(65 + oIdx)}: ${opt}`)
        .join('. ');
      textToSpeak += `. ${optionsText}`;
    } else if (q.type === 'fill_in_blank') {
      textToSpeak += '. Fill in the blank.';
    } else if (q.type === 'open_explanation') {
      textToSpeak += '. Write your conceptual explanation.';
    }

    return textToSpeak;
  };

  const handleSpeakQuestion = () => {
    audioEngine.playEvent('ui.click');

    if (isSpeakingCurrent) {
      speechEngine.stop();
      return;
    }

    speechEngine.speak(buildQuestionSpeechText(currentQuestion, currentIndex), {
      id: `q_${currentQuestion.id}`,
      lang: quiz.language,
    });
  };

  const handleSpeakExplanation = (whyIncorrect: string | undefined, whyRight: string) => {
    audioEngine.playEvent('ui.click');
    if (isSpeakingExplanation) {
      speechEngine.stop();
      return;
    }

    const parts = [
      isCurrentCorrect ? 'Correct.' : 'Here is the explanation.',
      !isCurrentCorrect && whyIncorrect ? whyIncorrect : '',
      `The right answer is ${currentQuestion.correct_answer}. ${whyRight}`,
      currentQuestion.pedagogy_note ? `Study tip: ${currentQuestion.pedagogy_note}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    speechEngine.speak(parts, {
      id: `exp_${currentQuestion.id}`,
      lang: quiz.language,
    });
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const answeredCount = Object.keys(userAnswers).filter((k) => userAnswers[Number(k)]?.checked).length;
  const progressPercent = (answeredCount / quiz.questions.length) * 100;

  // Domain coloring helper
  const getDomainColor = (domain?: string) => {
    switch (domain) {
      case 'Foundations':
        return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'Applied Logic':
        return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Syntax & Execution':
        return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Analytical Reasoning':
        return 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'Edge Cases':
        return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  const isDistractionFree = isZenMode || isFocusMode;

  return (
    <div className={`${isFocusMode ? 'max-w-3xl' : 'max-w-7xl'} mx-auto px-2.5 sm:px-6 py-2.5 sm:py-4 space-y-4 sm:space-y-6 transition-all duration-300 min-w-0`}>
      {/* Gamified Coin Collection Floating Popup */}
      <AnimatePresence>
      {showCoinPopup && (
        <motion.div
          initial={animateUI ? { opacity: 0, y: -12, scale: 0.88 } : false}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 360, damping: 22 }}
          className="fixed top-16 sm:top-20 right-3 sm:right-8 z-50 flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 text-slate-950 font-black text-xs sm:text-sm shadow-2xl border-2 border-amber-600 max-w-[calc(100vw-1.5rem)]"
        >
          <LottieBadge name="gem" size={22} ariaLabel="Coins earned" />
          <span>+{coinPopupAmount} Mascot Coins!</span>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Top Assessment Bar: Minimalist Focus HUD when in Focus Mode, or Full Control Bar */}
      {isFocusMode ? (
        <div
          className="sticky top-4 z-40 w-full flex items-center justify-between px-4 sm:px-5 py-3 rounded-2xl border shadow-sm backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--qm-card) 94%, transparent)',
            borderColor: 'var(--qm-border)',
            color: 'var(--qm-text)',
          }}
        >
          <div className="flex items-center gap-3">
            <span
              className="px-3 py-1 rounded-xl font-black text-xs border"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-surface))',
                borderColor: 'color-mix(in srgb, var(--qm-primary) 30%, var(--qm-border))',
                color: 'var(--qm-primary-text)',
              }}
            >
              Question {currentIndex + 1} of {quiz.questions.length}
            </span>
            <div className="w-24 sm:w-40 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--qm-surface)' }}>
              <motion.div
                className="progress-sheen-bar h-full rounded-full"
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                style={{ backgroundColor: 'var(--qm-primary)' }}
              />
            </div>
            <span className="text-xs font-mono font-bold hidden sm:inline tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
              {Math.round(progressPercent)}%
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isTimedExam && (
              <div
                className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-xs font-mono font-bold border tabular-nums"
                style={{
                  backgroundColor: 'var(--qm-surface)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>{formatSeconds(secondsElapsed)}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                audioEngine.playEvent('ui.click');
                onToggleFocusMode?.(false);
              }}
              className="flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer border shadow-2xs hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title="Exit Focus Mode (Esc or F)"
            >
              <Minimize2 className="w-3.5 h-3.5" style={{ color: 'var(--qm-primary-text)' }} />
              <span>Exit Focus</span>
              <kbd
                className="hidden md:inline px-1.5 py-0.5 text-[10px] rounded border font-mono"
                style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)', color: 'var(--qm-text-muted)' }}
              >
                Esc
              </kbd>
            </button>
          </div>
        </div>
      ) : (
        <div
          className="qm-flagship-card border rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 sm:gap-4 transition-colors min-w-0"
          style={{
            backgroundColor: 'var(--qm-card)',
            borderColor: 'var(--qm-border)',
            color: 'var(--qm-text)',
          }}
        >
        {/* Title & Quit button */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onQuitQuiz}
            className="flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer shrink-0 hover:text-rose-600 dark:hover:text-rose-400"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text-secondary)',
            }}
            title="Exit assessment"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-extrabold text-sm sm:text-base tracking-tight truncate" style={{ color: 'var(--qm-text)' }}>
                {quiz.quiz_title}
              </h2>
              {/* Audience Tier Badge */}
              {(() => {
                const tier = classifyAudience(quiz);
                const tierCfg = AUDIENCE_TIER_CONFIG[tier];
                return (
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${tierCfg.badgeBg} ${tierCfg.badgeBorder} ${tierCfg.badgeText}`}
                    title={`${tierCfg.label} - ${tierCfg.description}`}
                  >
                    <QuizMeIcon name={tierCfg.emoji} className="w-3 h-3 shrink-0" />
                    <span>{tierCfg.shortLabel}</span>
                  </span>
                );
              })()}
              {isChallengeMode && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-xs shrink-0">
                  <Flame className="w-3 h-3 fill-current" />
                  <span>Speed Challenge</span>
                </span>
              )}
            </div>
            <p className="text-[11px] truncate" style={{ color: 'var(--qm-text-muted)' }}>
              {isChallengeMode ? 'Speed Challenge' : assessmentConfig.mode === 'exam' ? 'Test Mode' : 'Practice Mode'} • {persona} Style
            </p>
          </div>
        </div>

        {/* Timer & Assessment Utilities — uniform h-9 heights */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          {/* Focus Mode Button */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playEvent('ui.click');
              onToggleFocusMode?.(!isFocusMode);
            }}
            className="flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap hover:brightness-95"
            style={
              isFocusMode
                ? { backgroundColor: 'var(--qm-button)', borderColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                : { backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }
            }
            title="Toggle Focus Mode [F] - Hides all navigation menus & distractions"
          >
            <Target className="w-3.5 h-3.5 shrink-0" style={{ color: isFocusMode ? 'currentColor' : 'var(--qm-primary-text)' }} />
            <span>Focus</span>
            <span className="hidden sm:inline"> Mode</span>
            <kbd
              className="hidden lg:inline px-1 py-0.5 text-[10px] rounded font-mono border"
              style={{ backgroundColor: 'var(--qm-card)', borderColor: 'var(--qm-border)', color: 'var(--qm-text-muted)' }}
            >
              F
            </kbd>
          </button>

          {/* Pomodoro Timer Overlay Button */}
          <button
            type="button"
            onClick={togglePomodoro}
            className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap ${
              isPomodoroRunning
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 ring-2 ring-amber-400/20'
                : 'hover:brightness-95'
            }`}
            style={
              !isPomodoroRunning
                ? isPomodoroOpen
                  ? {
                      backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-surface))',
                      borderColor: 'var(--qm-primary)',
                      color: 'var(--qm-primary-text)',
                    }
                  : {
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }
                : undefined
            }
            title="Toggle Pomodoro Study Timer"
          >
            <Timer className={`w-3.5 h-3.5 ${isPomodoroRunning ? 'text-amber-500 animate-spin' : 'opacity-65'}`} />
            <span className="font-mono tabular-nums">{isPomodoroRunning ? formatPomodoroTime(pomodoroTimeLeft) : 'Pomodoro'}</span>
          </button>

          {/* Font Size Adjuster + Quick Font Switcher */}
          <div
            className="relative flex items-center h-9 rounded-xl border px-0.5"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                audioEngine.playEvent('ui.click');
                updateFontSizeScale(
                  fontSizeScale === 'xlarge' ? 'large' : fontSizeScale === 'large' ? 'normal' : 'normal'
                );
              }}
              className="h-7 px-2 text-[11px] font-extrabold rounded-lg cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              style={{ color: 'var(--qm-text-secondary)' }}
              title="Decrease Font Size (Persisted)"
            >
              A-
            </button>
            <span className="text-[10px] font-mono px-1 tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
              {fontSizeScale === 'xlarge' ? 'XL' : fontSizeScale === 'large' ? 'LG' : 'MD'}
            </span>
            <button
              type="button"
              onClick={() => {
                audioEngine.playEvent('ui.click');
                updateFontSizeScale(
                  fontSizeScale === 'normal' ? 'large' : fontSizeScale === 'large' ? 'xlarge' : 'xlarge'
                );
              }}
              className="h-7 px-2 text-[11px] font-extrabold rounded-lg cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              style={{ color: 'var(--qm-text-secondary)' }}
              title="Increase Font Size (Persisted)"
            >
              A+
            </button>
            <div className="h-4 w-[1px] mx-0.5" style={{ backgroundColor: 'var(--qm-border)' }} />
            <button
              type="button"
              onClick={() => {
                audioEngine.playEvent('ui.click');
                setShowFontPopover((prev) => !prev);
              }}
              className="flex items-center gap-1 h-7 px-2 text-[11px] font-bold rounded-lg cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              style={{ color: 'var(--qm-primary-text)' }}
              title="Switch Font Family (12 Curated Study Fonts)"
            >
              <Type className="w-3 h-3" />
              <span className="hidden xl:inline">{fontFamily === 'sans' ? 'Default' : FONT_CATALOG.find((f) => f.id === fontFamily)?.name.split(' ')[0] || fontFamily}</span>
            </button>

            <AnimatePresence>
              {showFontPopover && (
                <motion.div
                  {...getPopoverSpringProps(motionCfg)}
                  className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-20 sm:top-10 z-50 w-auto sm:w-64 max-h-[calc(100dvh-6rem)] overflow-y-auto p-2.5 rounded-2xl border shadow-2xl space-y-1.5"
                  style={{
                    backgroundColor: 'var(--qm-card)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  <div
                    className="flex items-center justify-between px-2 py-1 border-b"
                    style={{ borderColor: 'var(--qm-border)' }}
                  >
                    <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--qm-text-muted)' }}>
                      Study Font ({FONT_CATALOG.length} Styles)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowFontPopover(false)}
                      className="opacity-65 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
                    {FONT_CATALOG.map((f) => {
                      const isSelectedFont = fontFamily === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            audioEngine.playEvent('ui.select');
                            setFontFamily(f.id);
                            setShowFontPopover(false);
                          }}
                          style={{
                            fontFamily: f.cssFamily,
                            ...(isSelectedFont
                              ? {
                                  backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-surface))',
                                  borderColor: 'var(--qm-primary)',
                                  color: 'var(--qm-primary-text)',
                                }
                              : {
                                  borderColor: 'transparent',
                                  color: 'var(--qm-text)',
                                }),
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs flex items-center justify-between transition-colors cursor-pointer border hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                        >
                          <div className="truncate">
                            <span className="block font-bold">{f.name}</span>
                            <span className="block text-[10px]" style={{ color: 'var(--qm-text-muted)' }}>{f.style}</span>
                          </div>
                          {f.badge && (
                            <span
                              className="text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0"
                              style={{
                                backgroundColor: 'var(--qm-button)',
                                color: 'var(--qm-button-ink)',
                              }}
                            >
                              {f.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Auto-Next on Correct QoL Toggle */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playEvent('ui.click');
              setAutoNextOnCorrect((prev) => !prev);
            }}
            className={`flex items-center gap-1 h-9 px-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              autoNextOnCorrect
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 shadow-2xs'
                : 'hover:brightness-95'
            }`}
            style={
              !autoNextOnCorrect
                ? { backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }
                : undefined
            }
            title="Auto-Next on Correct Answer (Flow State Mode)"
          >
            <Zap className={`w-3.5 h-3.5 shrink-0 ${autoNextOnCorrect ? 'text-amber-500 fill-amber-500' : 'opacity-60'}`} />
            <span className="hidden md:inline">Auto-Next</span>
          </button>

          {/* Zen Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playEvent('ui.click');
              setIsZenMode(!isZenMode);
            }}
            className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap hover:brightness-95"
            style={
              isZenMode
                ? {
                    backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-surface))',
                    borderColor: 'var(--qm-primary)',
                    color: 'var(--qm-primary-text)',
                  }
                : {
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }
            }
            title="Toggle Zen Distraction-Free Mode [Z]"
          >
            {isZenMode ? <Minimize2 className="w-3.5 h-3.5 shrink-0" /> : <Maximize2 className="w-3.5 h-3.5 shrink-0" />}
            <span className="hidden sm:inline">Zen</span>
          </button>

          {/* Worksheet / Print Trigger */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playEvent('ui.click');
              if (onOpenWorksheet) {
                onOpenWorksheet(quiz);
              } else {
                setIsWorksheetModalOpen(true);
              }
            }}
            className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap hover:brightness-95"
            style={{
              backgroundColor: 'var(--qm-surface)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
            title="Generate Printable Worksheet / Solution Key"
          >
            <Printer className="w-3.5 h-3.5 opacity-70 shrink-0" />
            <span className="hidden md:inline">Print</span>
          </button>

          {/* Focus Audio Generator */}
          <button
            type="button"
            onClick={handleToggleFocusHum}
            className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              isFocusHumActive
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 shadow-xs'
                : 'hover:brightness-95'
            }`}
            style={
              !isFocusHumActive
                ? { backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)', color: 'var(--qm-text)' }
                : undefined
            }
            title={isFocusHumActive ? 'Ambient Alpha Hum Active (Click to mute)' : 'Toggle Ambient Focus Hum'}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${isFocusHumActive ? 'bg-emerald-500' : 'opacity-45 bg-current'}`} />
            <span className="hidden md:inline">Focus</span>
          </button>

          {/* Keyboard Shortcuts Cheatsheet Trigger (Desktop only) */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playEvent('ui.click');
              setShowShortcutsModal(true);
            }}
            className="hidden md:flex p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
            title="Keyboard Shortcuts Cheatsheet [?]"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* Scratchpad Button */}
          <button
            type="button"
            onClick={() => setShowScratchpad(!showScratchpad)}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              showScratchpad
                ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title="Scratchpad [S]"
          >
            <Edit3 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Notes</span>
          </button>

          {/* Overall Time Counter + Interactive Time Range Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                audioEngine.playEvent('ui.click');
                setShowTimeRangePopover((prev) => !prev);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold cursor-pointer transition-colors tabular-nums ${
                isTimedExam && totalTimeLimitSecs - secondsElapsed <= 60
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-800 ring-2 ring-rose-500/20'
                  : isInTargetTimeRange
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              }`}
              title="Click to configure Quiz Time Range (Min – Max Target Window)"
            >
              <Clock className={`w-3.5 h-3.5 ${isInTargetTimeRange ? 'text-emerald-500' : 'text-indigo-500'}`} />
              <span>
                {liveTimeRangeEnabled
                  ? `${formatSeconds(secondsElapsed)} / ${liveMinMinutes}m–${liveMaxMinutes}m`
                  : isTimedExam
                  ? `${formatSeconds(Math.max(0, totalTimeLimitSecs - secondsElapsed))} left`
                  : formatSeconds(secondsElapsed)}
              </span>
              {isInTargetTimeRange && (
                <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-sans font-black uppercase">
                  +35% XP Zone
                </span>
              )}
            </button>

            <AnimatePresence>
              {showTimeRangePopover && (
                <motion.div
                  {...getPopoverSpringProps(motionCfg)}
                  className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-20 sm:top-11 z-50 w-auto sm:w-72 max-h-[calc(100dvh-6rem)] overflow-y-auto p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-2.5"
                >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <div>
                    <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <QuizMeIcon name="timer" className="w-3.5 h-3.5 shrink-0" />
                      <span>Quiz Time Range</span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Finish inside the Min–Max window for +35% XP!
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.click');
                      setLiveTimeRangeEnabled((prev) => !prev);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                      liveTimeRangeEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {liveTimeRangeEnabled ? 'Range: ON' : 'Range: OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { icon: 'bolt', label: '1–3m', min: 1, max: 3 },
                    { icon: 'target', label: '3–10m', min: 3, max: 10 },
                    { icon: 'institution', label: '10–25m', min: 10, max: 25 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        audioEngine.playEvent('ui.select');
                        setLiveTimeRangeEnabled(true);
                        setLiveMinMinutes(p.min);
                        setLiveMaxMinutes(p.max);
                        setShowTimeRangePopover(false);
                      }}
                      className={`py-1.5 px-2 rounded-xl border text-[11px] font-black cursor-pointer inline-flex items-center justify-center gap-1 ${
                        liveTimeRangeEnabled && liveMinMinutes === p.min && liveMaxMinutes === p.max
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <QuizMeIcon name={p.icon} className="w-3 h-3 shrink-0" />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>

                {liveTimeRangeEnabled && (
                  <div className="space-y-2 pt-1">
                    <div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <span>Min Target Time</span>
                        <span className="font-mono font-black text-emerald-600">{liveMinMinutes} min</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={20}
                        value={liveMinMinutes}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setLiveMinMinutes(v);
                          if (liveMaxMinutes <= v) setLiveMaxMinutes(v + 2);
                        }}
                        className="w-full accent-emerald-500 cursor-pointer h-1.5"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <span>Max Cutoff Time</span>
                        <span className="font-mono font-black text-indigo-600">{liveMaxMinutes} min</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={60}
                        value={liveMaxMinutes}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setLiveMaxMinutes(v);
                          if (liveMinMinutes >= v) setLiveMinMinutes(Math.max(1, v - 1));
                        }}
                        className="w-full accent-indigo-600 cursor-pointer h-1.5"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.pop');
                      setLiveMaxMinutes((prev) => prev + 2);
                    }}
                    className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    +2 Min Extra Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTimeRangePopover(false)}
                    className="text-[10px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Progress Indicator */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>{answeredCount}/{quiz.questions.length}</span>
          </div>
        </div>
      </div>
    )}

      {/* Live Quiz Time Range Progress Bar (Displays when Time Range is active) */}
      {liveTimeRangeEnabled && totalTimeLimitSecs > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider tabular-nums">
              Time Range: {liveMinMinutes}m – {liveMaxMinutes}m
            </span>
            <span className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
              {secondsElapsed < minRangeSecs
                ? `Warm-Up Pace (${formatSeconds(minRangeSecs - secondsElapsed)} until Gold Target Window)`
                : isInTargetTimeRange
                ? (
                  <>
                    <QuizMeIcon name="target" className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                    <span>In Gold Target Range! Finish within {formatSeconds(Math.max(0, totalTimeLimitSecs - secondsElapsed))} for +35% XP!</span>
                  </>
                )
                : 'Time limit reached'}
            </span>
          </div>

          <div className="relative w-full sm:w-64 h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/70 dark:border-slate-700">
            {/* Highlight Gold Target Zone between Min and Max */}
            <div
              className="absolute top-0 bottom-0 bg-emerald-500/20 border-l-2 border-emerald-500"
              style={{
                left: `${Math.min(95, Math.round((minRangeSecs / Math.max(1, totalTimeLimitSecs)) * 100))}%`,
                right: '0%',
              }}
              title={`Target Window: ${liveMinMinutes}m to ${liveMaxMinutes}m`}
            />
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                totalTimeLimitSecs - secondsElapsed <= 60
                  ? 'bg-gradient-to-r from-rose-500 to-amber-500'
                  : isInTargetTimeRange
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                  : 'bg-gradient-to-r from-indigo-500 to-purple-500'
              }`}
              style={{
                width: `${Math.min(100, Math.round((secondsElapsed / Math.max(1, totalTimeLimitSecs)) * 100))}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Official Standardized Exam Mode HUD Banner (Checkpoint, WAEC, JAMB, NECO, IGCSE, SAT, AP/IB) */}
      {!isDistractionFree && (
        <div
          className={`rounded-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-all shadow-xs ${
            isExamModeActive
              ? 'bg-indigo-50 dark:bg-slate-900 text-slate-900 dark:text-white border border-indigo-200 dark:border-indigo-900/60'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                audioEngine.playEvent('ui.select');
                if (activeExamFormat) {
                  setActiveExamFormat(undefined);
                } else {
                  setActiveExamFormat(assessmentConfig.examFormat || 'waec');
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                isExamModeActive
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700'
              }`}
              title="Toggle Official Exam Board Mode (Checkpoint, WAEC, JAMB, IGCSE, SAT)"
            >
              <span>{isExamModeActive ? `Exam Mode: ${activeExamSpec.shortName}` : 'Enable Exam Mode'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-1">
              {EXAM_FORMAT_CATALOG.slice(0, 7).map((fmt) => {
                const isSelected = activeExamFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.select');
                      setActiveExamFormat(fmt.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer inline-flex items-center gap-1 ${
                      isSelected
                        ? 'bg-indigo-600 dark:bg-indigo-500 text-white border border-indigo-400 shadow-2xs font-black'
                        : isExamModeActive
                        ? 'bg-white dark:bg-white/10 hover:bg-indigo-100 dark:hover:bg-white/20 text-indigo-900 dark:text-indigo-100 border border-indigo-200 dark:border-transparent'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300'
                    }`}
                    title={`${fmt.fullName} (${fmt.gradingScaleLabel})`}
                  >
                    <QuizMeIcon name={fmt.badgeEmoji} className="w-3 h-3 shrink-0" />
                    <span>{fmt.shortName.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {isExamModeActive && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-indigo-200 dark:border-transparent text-indigo-900 dark:text-indigo-200 font-bold">
                {activeExamSpec.paperStructure}
              </span>
              {(() => {
                const correctSoFar = Object.values(userAnswers).filter((a: any) => a.checked && a.isCorrect).length;
                const livePct = answeredCount > 0 ? Math.round((correctSoFar / answeredCount) * 100) : 100;
                const boardStanding = evaluateExamBoardGrade(activeExamFormat, livePct);
                return (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-black tabular-nums">
                    Standing: {boardStanding.gradeBadge}
                  </span>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Main Assessment Layout Grid (Question Jumper Palette + Active Question Canvas) */}
      <div className={`grid ${isDistractionFree ? 'grid-cols-1 max-w-3xl mx-auto' : 'grid-cols-1 lg:grid-cols-12'} gap-4 items-start`}>
        {/* Left/Sidebar: Question Matrix & Classification Jumper (3 cols) - Hidden in Focus / Zen Mode */}
        {!isDistractionFree && (
          <div className="lg:col-span-3 space-y-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl p-4 space-y-3 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Questions
                </span>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {Math.round(progressPercent)}%
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                <motion.div
                  className="progress-sheen-bar bg-emerald-500 h-full rounded-full"
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>

              {/* Matrix Filter Pills (All / Unanswered / Flagged) */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-[10px] font-bold">
                {(
                  [
                    { id: 'all', label: `All (${quiz.questions.length})` },
                    { id: 'todo', label: `Todo (${quiz.questions.length - answeredCount})` },
                    { id: 'flagged', label: `Flag (${flaggedIds.size})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.click');
                      setMatrixFilter(tab.id);
                    }}
                    className={`py-1 px-1.5 rounded-lg transition-colors cursor-pointer truncate ${
                      matrixFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs font-extrabold'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Question Quick Palette Grid */}
              <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-1.5 pt-1 max-h-[320px] overflow-y-auto px-0.5 pr-1 scrollbar-thin">
                {quiz.questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const ans = userAnswers[q.id];
                  const isFlagged = flaggedIds.has(q.id);

                  if (matrixFilter === 'todo' && ans?.checked) return null;
                  if (matrixFilter === 'flagged' && !isFlagged) return null;

                  let btnClass = 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';

                  if (ans?.checked) {
                    if (ans.isCorrect) {
                      btnClass = 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 font-bold';
                    } else {
                      btnClass = 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700 font-bold';
                    }
                  }

                  if (isCurrent) {
                    btnClass += ' ring-2 ring-emerald-500 dark:ring-emerald-400 shadow-xs font-black';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => handleJumpToQuestion(idx)}
                      className={`relative p-2 rounded-lg border text-xs font-mono font-bold flex items-center justify-center transition-all cursor-pointer ${btnClass}`}
                    >
                      <span>{idx + 1}</span>
                      {isFlagged && (
                        <span className="absolute -top-1 -right-1 w-2 h-2 bg-amber-500 rounded-full ring-2 ring-white dark:ring-slate-900" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Matrix Legend */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span>Correct</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span>Incorrect</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span>Flagged</span>
                </div>
              </div>

              {/* Finish Assessment Action */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleSubmitAssessment}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-extrabold text-xs hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Finish & See Results</span>
                </button>
              </div>
            </div>

            {/* Scratchpad Card when open */}
            <MotionAccordion isOpen={showScratchpad}>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs rounded-3xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Interactive Scratchpad</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowScratchpad(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <textarea
                  value={scratchpadText}
                  onChange={(e) => setScratchpadText(e.target.value)}
                  placeholder="Draft notes, formulas, pseudocode, or scratch working..."
                  rows={5}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none resize-none"
                />
              </div>
            </MotionAccordion>
          </div>
        )}

        {/* Right Canvas: Question Evaluation Area (9 cols or full centered width in Focus/Zen Mode) */}
        <div className={`${isDistractionFree ? 'w-full max-w-3xl mx-auto' : 'lg:col-span-9'} space-y-4`}>
          {/* Multi-Feature Study & Interactive Mode Switcher Bar */}
          {!isDistractionFree && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playEvent('ui.select');
                    setShowStudyGuidePanel(false);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    !showStudyGuidePanel
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Interactive Quiz ({quiz.questions.length} Qs)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playEvent('ui.select');
                    setIsFlashcardModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 transition-all cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>3D Flashcards</span>
                </button>

                {quiz.study_guide && (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.select');
                      setShowStudyGuidePanel((prev) => !prev);
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                      showStudyGuidePanel
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{showStudyGuidePanel ? 'Hide Study Guide' : 'AI Study Guide & Vocab'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playEvent('ui.click');
                    onOpenTutor(currentQuestion);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 transition-all cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>1-on-1 AI Tutor</span>
                </button>

                {/* Interleaving Mode Toggle (Mixes questions from different topics) */}
                <button
                  type="button"
                  onClick={handleToggleInterleavedMode}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    isInterleavedMode
                      ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                      : 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800 hover:bg-teal-100'
                  }`}
                  title="Mixes questions from different topics instead of grouping them by topic"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isInterleavedMode ? 'Interleaved Mix: ON' : 'Interleave Topics'}</span>
                </button>

                {/* Review Pile Button (Collects missed questions & resurfaces them) */}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playEvent('ui.select');
                    if (reviewPile.length > 0) {
                      setIsReviewingPileMode((prev) => !prev);
                      setReviewPileSelectedOption(null);
                      setReviewPileChecked(false);
                      setReviewPileCorrect(false);
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap ${
                    isReviewingPileMode
                      ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                      : reviewPile.length > 0
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-950/70'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                  title="Review Pile collects missed questions and resurfaces them later in the session"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Review Pile ({reviewPile.length})</span>
                  {fixedQuestionIds.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                      {fixedQuestionIds.length} Fixed
                    </span>
                  )}
                </button>

                {/* Optional Speed Round Mode Toggle (Separate from Mastery) */}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playEvent('ui.click');
                    setIsSpeedRoundMode((prev) => !prev);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    isSpeedRoundMode
                      ? 'bg-orange-500 text-white border-orange-600 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                  }`}
                  title="Optional Speed Round timer — does not affect your topic mastery levels"
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span>{isSpeedRoundMode ? 'Speed Round: ON (Mastery Safe)' : 'Optional Speed Round'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {/* Adaptive Difficulty Sweet Spot Indicator (Target: 70-80%) */}
                <span
                  className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-[11px] font-black text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5"
                  title="Adaptive Difficulty tracks recent accuracy per topic and steps up/down to keep accuracy around 70-80%"
                >
                  <Target className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Adaptive: {activeAdaptiveDifficulty}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 font-mono">
                    {topicAccuracyPercent}% (70-80% Zone)
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playEvent('ui.click');
                    setIsWorksheetModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-all cursor-pointer"
                  title="Open Printable Exam Paper & Mark Scheme"
                >
                  <Printer className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Exam Paper / PDF</span>
                </button>
              </div>
            </div>
          )}

          {/* Adaptive Difficulty Step-Up / Step-Down Notification Banner */}
          <AnimatePresence>
            {adaptiveStepBanner && (
              <motion.div
                initial={animateUI ? { opacity: 0, y: -8, scale: 0.98 } : false}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={animateUI ? { opacity: 0, y: -6, scale: 0.98 } : undefined}
                transition={getCategoryTransition('subtle', motionCfg)}
                className="rounded-2xl p-3.5 border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 shadow-xs flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 text-xs font-bold text-slate-900 dark:text-white">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
                    70–80% Sweet Spot
                  </span>
                  <span>{adaptiveStepBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAdaptiveStepBanner(null)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
                >
                  <span>Dismiss</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Resurfaced Review Pile Stage (Collects missed questions & resurfaces them later in the session) */}
          {isReviewingPileMode && reviewPile.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800/80 shadow-sm p-5 sm:p-6 space-y-4 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-bold uppercase tracking-wider tabular-nums">
                    Review Pile ({reviewPile.length} left)
                  </span>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Second-Chance Mastery · Fixing a missed concept
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReviewingPileMode(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Return to Main Flow →
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 flex-wrap text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                    {inferQuestionTopic(reviewPile[0], quiz.quiz_title)}
                  </span>
                  <span>·</span>
                  <span>{inferQuestionDifficulty(reviewPile[0], 0, quiz.difficulty)}</span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug flex-1">
                    {reviewPile[0].question}
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleExplainConcept(reviewPile[0])}
                    disabled={isGeneratingConcept}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold transition-colors cursor-pointer"
                    title="Ask AI Tutor to generate a simplified 'Explain this Concept' summary for this question"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Explain this Concept</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    reviewPile[0].options || [
                      reviewPile[0].correct_answer,
                      'Alternative concept distractor',
                      'Secondary edge case',
                      'None of the above',
                    ]
                  ).map((opt, idx) => {
                    const isPicked = reviewPileSelectedOption === opt;
                    const isRightOpt =
                      opt.trim().toLowerCase() ===
                      reviewPile[0].correct_answer.trim().toLowerCase();
                    let style =
                      'bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white';
                    if (reviewPileChecked) {
                      if (isRightOpt) {
                        style =
                          'bg-emerald-100 dark:bg-emerald-950/80 border-2 border-emerald-600 text-emerald-950 dark:text-emerald-100 font-black';
                      } else if (isPicked) {
                        style =
                          'bg-amber-100 dark:bg-amber-950/60 border-2 border-amber-500 text-amber-950 dark:text-amber-100';
                      }
                    } else if (isPicked) {
                      style =
                        'bg-indigo-50 dark:bg-indigo-950/80 border-2 border-indigo-600 text-indigo-950 dark:text-white font-black';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={reviewPileChecked}
                        onClick={() => {
                          audioEngine.playEvent('ui.click');
                          setReviewPileSelectedOption(opt);
                        }}
                        className={`p-3.5 rounded-2xl text-left text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2.5 ${style}`}
                      >
                        <span className="w-6 h-6 rounded-lg bg-slate-900 text-white text-xs font-mono font-black flex items-center justify-center shrink-0">
                          {['A', 'B', 'C', 'D'][idx] || idx + 1}
                        </span>
                        <span className="flex-1">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {reviewPileChecked && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-xs space-y-1">
                    <div className="font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                      <QuizMeIcon name={reviewPileCorrect ? 'trophy' : 'seedling'} className="w-4 h-4 shrink-0" />
                      <span>
                        {reviewPileCorrect
                          ? 'Mistake Fixed! You mastered this resurfaced question and removed it from your Review Pile!'
                          : `Almost there! The target answer is "${reviewPile[0].correct_answer}". We'll keep it in your Review Pile for one more look!`}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{reviewPile[0].explanation}</p>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  {!reviewPileChecked ? (
                    <button
                      type="button"
                      disabled={!reviewPileSelectedOption}
                      onClick={handleCheckReviewPileAnswer}
                      className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      Check Resurfaced Question
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAdvanceReviewPile}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      {reviewPileCorrect && reviewPile.length === 1
                        ? 'Review Pile Cleared! Continue Session →'
                        : 'Next in Review Pile →'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Collapsible AI Study Guide & Core Vocabulary Panel */}
          <MotionAccordion isOpen={Boolean(showStudyGuidePanel && quiz.study_guide)}>
            {quiz.study_guide && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-500" />
                    <h4 className="font-black text-sm text-slate-900 dark:text-white">
                      AI Study Guide & Core Vocabulary — {quiz.quiz_title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowStudyGuidePanel(false)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <span>Close</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {quiz.study_guide.key_takeaways && quiz.study_guide.key_takeaways.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Key Takeaways
                    </span>
                    <ul className="space-y-1.5">
                      {quiz.study_guide.key_takeaways.map((kt, idx) => (
                        <li key={idx} className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{kt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {quiz.study_guide.core_vocabulary && quiz.study_guide.core_vocabulary.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Essential Vocabulary
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {quiz.study_guide.core_vocabulary.map((v, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-xs"
                        >
                          <span className="font-black text-indigo-600 dark:text-indigo-400 block">{v.term}</span>
                          <span className="text-slate-600 dark:text-slate-300">{v.definition}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </MotionAccordion>
          <AnimatePresence mode="wait">
          <motion.div
            key={`stage-${currentQuestion.id}`}
            {...questionStageProps}
            style={resolvedAppearance.cardInlineStyle}
            className={`${resolvedAppearance.cardClass} transition-colors relative`}
          >

            {/* Challenge Mode Question Countdown Bar */}
            {isChallengeMode && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 dark:from-amber-950/30 dark:via-orange-950/20 dark:to-slate-900 border border-amber-300/80 dark:border-amber-700/80 space-y-2.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <Timer className={`w-4 h-4 ${!isAnswerChecked && questionTimeRemaining <= 5 ? 'text-rose-500' : 'text-amber-500'}`} />
                    <span>Challenge Timer</span>
                  </div>

                  <div className="flex items-center gap-3">
                    {!isAnswerChecked && (
                      <span className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-md border tabular-nums ${
                        questionTimeRemaining <= 4
                          ? 'bg-rose-500 text-white border-rose-600'
                          : questionTimeRemaining <= 8
                          ? 'bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200 border-amber-300'
                          : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300'
                      }`}>
                        {questionTimeRemaining}s Remaining
                      </span>
                    )}

                    {/* Speed multiplier preview or achieved */}
                    {isAnswerChecked && lastSpeedMultiplier && lastSpeedMultiplier > 1.0 && (
                      <span className="text-xs font-black text-amber-600 dark:text-amber-400 flex items-center gap-1 tabular-nums">
                        <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        <span>{lastSpeedMultiplier}x Speed Bonus</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Animated countdown meter */}
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <motion.div
                    className={`h-full rounded-full ${
                      questionTimeRemaining <= 4
                        ? 'bg-rose-500'
                        : questionTimeRemaining <= 8
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    animate={{
                      width: `${isAnswerChecked ? 100 : (questionTimeRemaining / questionTimeLimit) * 100}%`,
                    }}
                    transition={{ duration: animateUI ? 0.35 : 0, ease: 'linear' }}
                  />
                </div>
              </div>
            )}

            {/* Classification Metadata Header */}
            <div className={`flex items-center justify-between flex-wrap gap-3 pb-4 ${resolvedAppearance.dividerClass}`}>
              <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatQuestionNumber(currentIndex, quizAppearance.numberingStyle)} ({currentIndex + 1} of {quiz.questions.length})
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                  {currentQuestionTopic}
                </span>
                {(() => {
                  const normalizedDiff = normalizeDifficultyTier(currentQuestionDifficulty);
                  const diffTone =
                    normalizedDiff === 'Expert'
                      ? 'text-rose-600 dark:text-rose-400'
                      : normalizedDiff === 'Advanced'
                      ? 'text-orange-600 dark:text-orange-400'
                      : normalizedDiff === 'Intermediate'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400';
                  const styleMeta = currentQuestion.question_style
                    ? QUESTION_STYLE_CATALOG.find((s) => s.id === currentQuestion.question_style)
                    : null;
                  return (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={`font-bold ${diffTone}`}>{normalizedDiff}</span>
                      {styleMeta && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{styleMeta.label}</span>
                        </>
                      )}
                      {(currentQuestion.academic_level_label || quiz.academicProfile?.subLevelLabel) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{currentQuestion.academic_level_label || quiz.academicProfile?.subLevelLabel}</span>
                        </>
                      )}
                    </>
                  );
                })()}
                {currentQuestion.bloom_level && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentQuestion.bloom_level}</span>
                  </>
                )}
                {isSpeedRoundMode && (
                  <span className="px-2 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800 text-[11px] font-bold">
                    Speed Round (Mastery Safe)
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {Math.round((currentQuestion.points || 20) * (currentHintUsage?.pointMultiplier ?? 1.0))} pts
                  {currentHintUsage && currentHintUsage.hintsUsedCount > 0
                    ? ` (${currentHintUsage.hintsUsedCount}/2 Hints)`
                    : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  <AnimatedCounter value={kahootArcadePoints} /> Score
                </span>
                {kahootStreak >= 2 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold tabular-nums animate-24fps-pop">
                    <LottieBadge name="fire" size={18} ariaLabel="Streak flame" />
                    <span>{kahootStreak}x Streak</span>
                  </span>
                )}
              </div>

              {/* Timestamp & Flag Buttons */}
              <div className="flex items-center gap-2">
                {currentQuestion.media_timestamp && (
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-500" />
                    <span>[{currentQuestion.media_timestamp}]</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => toggleFlag(currentQuestion.id)}
                  className={`p-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    flaggedIds.has(currentQuestion.id)
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                  title="Flag question for review"
                >
                  <Flag className="w-4 h-4" />
                </button>

                {/* Voice Narration, Microphone Answer & Settings Group */}
                <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
                  {!isAnswerChecked && (
                    <button
                      type="button"
                      onClick={handleToggleVoiceAnswer}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        isListeningVoice
                          ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-400/50'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800/80'
                      }`}
                      title={
                        isListeningVoice
                          ? 'Listening for your spoken answer... Click to stop [M]'
                          : 'Speak your answer with Microphone [M]'
                      }
                    >
                      {isListeningVoice ? (
                        <>
                          <MicOff className="w-3.5 h-3.5" />
                          <VoiceWaveformPulse active />
                          <span className="text-[11px] font-semibold">Listening...</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline text-[11px]">Speak Answer</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSpeakQuestion}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      isSpeakingCurrent
                        ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-400/50'
                        : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-700'
                    }`}
                    title={isSpeakingCurrent ? 'Reading question aloud... Click to stop [V]' : 'Read question aloud [V]'}
                  >
                    {isSpeakingCurrent ? (
                      <>
                        <VolumeX className="w-4 h-4" />
                        <span className="text-[11px] font-black uppercase tracking-wider">Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" />
                        <span className="hidden sm:inline text-[11px]">Read</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.click');
                      setAutoReadQuestions(!autoReadQuestions);
                    }}
                    className={`px-2 py-1 rounded-xl text-[10px] font-bold border transition-colors cursor-pointer ${
                      autoReadQuestions
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-white/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                    title={autoReadQuestions ? 'Auto-Read Questions is ON (Click to turn off)' : 'Turn ON Auto-Read Questions'}
                  >
                    Auto
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.click');
                      setShowVoiceSettings(true);
                    }}
                    className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    title="Voice settings (Change voice, pitch, speed, presets)"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Question Text + Next-to-Question 'Explain this Concept' AI Tutor Button */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <h3
                  style={quizAppearance.useCustomColors ? { color: quizAppearance.questionColorHex } : undefined}
                  className={`qol-font-question font-black text-slate-900 dark:text-white leading-snug tracking-tight flex-1 ${
                    fontSizeScale === 'xlarge'
                      ? 'text-2xl sm:text-3xl'
                      : fontSizeScale === 'large'
                      ? 'text-xl sm:text-2xl'
                      : 'text-lg sm:text-xl'
                  }`}
                >
                  <MathText text={currentQuestion.question} />
                </h3>

                <div className="flex items-center gap-2 shrink-0 self-start flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playEvent('ui.click');
                      setShowFoundationCard((prev) => !prev);
                    }}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      showFoundationCard || isFoundationMode
                        ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-slate-700'
                    }`}
                    title="Inspect First-Principles Axiom, Prerequisite Rule & Thinking Ladder for this question"
                  >
                    <Compass className={`w-3.5 h-3.5 shrink-0 ${showFoundationCard || isFoundationMode ? 'text-white' : 'text-amber-500'}`} />
                    <span>{showFoundationCard || isFoundationMode ? 'Foundation Active' : 'Foundation Anchor'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExplainConcept(currentQuestion)}
                    disabled={isGeneratingConcept}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      showConceptCard
                        ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-700'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-xs'
                    }`}
                    title="Call the AI Tutor to generate a simplified 'Explain this Concept' summary specific to this question"
                  >
                    {isGeneratingConcept ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Explaining Concept...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>{showConceptCard ? 'Hide Concept Summary' : 'Explain this Concept'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* AI Tutor 'Explain this Concept' Simplified Summary Panel */}
              {showConceptCard && (
                <div className="rounded-2xl p-4 sm:p-5 bg-indigo-50/50 dark:bg-slate-800/60 border border-indigo-200 dark:border-indigo-800/80 space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-slate-700 pb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <MascotAvatar
                        mood={isGeneratingConcept ? 'confused' : persona === 'Teacher' ? 'teacher' : 'happy'}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider">
                            AI Concept Breakdown
                          </span>
                          <span className="text-indigo-700 dark:text-indigo-300">
                            {currentQuestionTopic} · {currentQuestionDifficulty}
                          </span>
                        </div>
                        <h4 className="font-black text-sm sm:text-base text-slate-900 dark:text-white truncate mt-0.5">
                          {isGeneratingConcept
                            ? 'Synthesizing simplified concept breakdown...'
                            : conceptSummaries[currentQuestion.id]?.conceptTitle ||
                              `${currentQuestionTopic} — Simplified Summary`}
                        </h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isGeneratingConcept && conceptSummaries[currentQuestion.id] && (
                        <button
                          type="button"
                          onClick={() => handleExplainConcept(currentQuestion, true)}
                          className="p-1.5 rounded-lg bg-white/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                          title="Regenerate simplified summary"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowConceptCard(false)}
                        className="p-1.5 rounded-lg bg-white/80 dark:bg-slate-800 text-slate-500 hover:text-rose-600 border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        title="Close concept summary"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isGeneratingConcept ? (
                    <div className="py-4 flex items-center gap-3 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
                      <span>
                        AI Tutor is breaking down this question’s core concept into simple, everyday language...
                      </span>
                    </div>
                  ) : (
                    conceptSummaries[currentQuestion.id] && (
                      <div className="space-y-3 text-xs sm:text-sm">
                        <div className="p-3.5 rounded-xl bg-white/95 dark:bg-slate-900/90 border border-indigo-200/80 dark:border-indigo-800/80 space-y-1">
                          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                            <QuizMeIcon name="bulb" className="w-3 h-3 shrink-0" />
                            <span>Simplified Concept Summary</span>
                          </span>
                          <p className="text-slate-800 dark:text-slate-100 font-semibold leading-relaxed">
                            {conceptSummaries[currentQuestion.id].simplifiedSummary}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800/80 space-y-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1">
                              <QuizMeIcon name="puzzle" className="w-3 h-3 shrink-0" />
                              <span>Real-World Analogy</span>
                            </span>
                            <p className="text-xs text-slate-800 dark:text-slate-200 font-medium leading-relaxed">
                              {conceptSummaries[currentQuestion.id].realWorldAnalogy}
                            </p>
                          </div>

                          <div className="p-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300/80 dark:border-emerald-800/80 space-y-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                              <QuizMeIcon name="target" className="w-3 h-3 shrink-0" />
                              <span>Core Rule to Remember</span>
                            </span>
                            <p className="text-xs text-slate-800 dark:text-slate-200 font-bold leading-relaxed">
                              {conceptSummaries[currentQuestion.id].keyPrinciple}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveConceptToMyNotes(currentQuestion)}
                              disabled={Boolean(savedConceptToNotes[currentQuestion.id])}
                              className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer flex items-center gap-1.5 ${
                                savedConceptToNotes[currentQuestion.id]
                                  ? 'bg-emerald-600 text-white border-emerald-700'
                                  : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-indigo-500'
                              }`}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                              <span>
                                {savedConceptToNotes[currentQuestion.id]
                                  ? '✓ Saved to My Notes'
                                  : 'Save Summary to My Notes'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playEvent('ui.click');
                                const c = conceptSummaries[currentQuestion.id];
                                if (!c) return;
                                speechEngine.speak(
                                  `${c.conceptTitle}. ${c.simplifiedSummary} Analogy: ${c.realWorldAnalogy}. Core rule: ${c.keyPrinciple}`,
                                  { id: `concept_${currentQuestion.id}`, lang: quiz.language }
                                );
                              }}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 transition-all cursor-pointer flex items-center gap-1.5"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
                              <span>Read Summary Aloud</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playEvent('ui.click');
                              onOpenTutor(currentQuestion);
                            }}
                            className="px-3 py-1.5 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white transition-all cursor-pointer flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Ask Follow-Up in AI Tutor Chat →</span>
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Universal Foundation Scaffolding Card */}
              {(showFoundationCard || isFoundationMode) && (() => {
                const currentScaffold = getFoundationScaffolding(currentQuestionTopic || quiz.quiz_title, currentQuestion.question);
                return (
                  <div className="rounded-2xl p-4 sm:p-5 bg-amber-50/60 dark:bg-slate-800/60 border border-amber-200 dark:border-amber-800/70 space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="flex items-start justify-between gap-3 border-b border-amber-200/60 dark:border-amber-800/40 pb-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                          <Compass className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap text-[11px] font-semibold">
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-bold uppercase tracking-wider">
                              First-Principles Foundation
                            </span>
                            <span className="text-amber-700 dark:text-amber-300">
                              {(currentScaffold.domain || 'Foundations')} · Level {currentScaffold.depthLevel || 1}
                            </span>
                          </div>
                          <h4 className="font-black text-sm text-slate-900 dark:text-white mt-0.5">
                            {currentScaffold.topic || currentQuestionTopic || 'Concept'}: {currentScaffold.prerequisiteRule}
                          </h4>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowFoundationCard(false)}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        title="Hide Foundation Card"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-800/90 border border-amber-300 dark:border-slate-700">
                        <div className="font-black text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mb-1">
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Core Axiom / Law:</span>
                        </div>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
                          {currentScaffold.firstPrinciple || currentScaffold.prerequisiteRule}
                        </p>
                        {(currentScaffold.formula || currentScaffold.keyFormulaOrDiagram) && (
                          <div className="mt-2 p-2 rounded-lg bg-amber-100/70 dark:bg-amber-950/40 font-mono font-bold text-amber-900 dark:text-amber-300 text-xs border border-amber-300/60 dark:border-amber-800/60">
                            {currentScaffold.formula || currentScaffold.keyFormulaOrDiagram}
                          </div>
                        )}
                      </div>

                      <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-800/90 border border-rose-300 dark:border-slate-700">
                        <div className="font-black text-rose-600 dark:text-rose-400 flex items-center gap-1.5 mb-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Examiner Trap & Misconception:</span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                          {currentScaffold.examinerTrap || currentScaffold.examinerTrapToAvoid}
                        </p>
                      </div>
                    </div>

                    {/* Thinking Ladder Steps */}
                    <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-800/90 border border-amber-200 dark:border-slate-700">
                      <div className="text-[11px] font-black uppercase text-slate-500 dark:text-slate-400 mb-2 tracking-wide flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-amber-500" />
                        <span>Scaffolded Thinking Ladder (Solve Step-by-Step):</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(currentScaffold.scaffoldedSteps || currentScaffold.firstPrinciplesSteps || []).map((step, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 p-2 rounded-lg bg-amber-50/60 dark:bg-slate-900/60 border border-amber-200/60 dark:border-slate-800"
                          >
                            <span className="w-5 h-5 rounded-md bg-amber-400 text-slate-950 font-black text-[10px] flex items-center justify-center shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                            <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 leading-snug">
                              {step}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Structured / Past-Paper Multipart Sub-Questions (read-only breakdown when not in interactive structured format) */}
              {currentQuestionFormat !== 'structured' && currentQuestion.sub_parts && currentQuestion.sub_parts.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Structured Multi-Part Breakdown
                  </div>
                  <div className="space-y-1.5">
                    {currentQuestion.sub_parts.map((sp, spIdx) => (
                      <div
                        key={spIdx}
                        className="flex items-start justify-between gap-3 text-xs text-slate-800 dark:text-slate-200 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800"
                      >
                        <div>
                          <span className="font-black text-indigo-600 dark:text-indigo-400 mr-1.5">
                            {sp.label}
                          </span>
                          <span className="font-semibold">{sp.prompt}</span>
                        </div>
                        {typeof sp.marks === 'number' && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-black text-slate-600 dark:text-slate-300 shrink-0">
                            [{sp.marks}m]
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Question Contextual Image (Verified Educational Sources Only — Honest Null If Unmatched) */}
              {currentQuestion.image_url && !failedImageUrls.has(currentQuestion.image_url) && (
                <div className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-xs bg-slate-950/5 dark:bg-slate-950/40 group/media">
                  <img
                    src={currentQuestion.image_url}
                    alt={
                      isAnswerChecked
                        ? currentQuestion.image_metadata?.title ||
                          currentQuestion.image_caption ||
                          'Educational diagram or reference visual'
                        : 'Educational reference visual'
                    }
                    referrerPolicy="no-referrer"
                    onClick={() => setZoomedImageUrl(currentQuestion.image_url || null)}
                    onError={() => {
                      if (currentQuestion.image_url) {
                        setFailedImageUrls((prev) => {
                          const next = new Set(prev);
                          next.add(currentQuestion.image_url!);
                          return next;
                        });
                      }
                    }}
                    className="w-full max-h-80 object-contain bg-slate-950/90 object-center rounded-t-2xl transition-transform hover:scale-[1.01] duration-300 cursor-zoom-in"
                    loading="lazy"
                  />

                  {/* Top-Right Zoom Lightbox Button */}
                  <button
                    type="button"
                    onClick={() => setZoomedImageUrl(currentQuestion.image_url || null)}
                    className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-900/75 hover:bg-slate-900 text-white text-[10px] font-bold backdrop-blur-xs border border-white/15 transition-all cursor-pointer"
                    title="Zoom visual diagram"
                  >
                    <ZoomIn className="w-3 h-3" />
                    <span>Zoom</span>
                  </button>

                  {/* Caption & Verified Educational Metadata Bar */}
                  <div className="px-3.5 py-2.5 bg-slate-900/95 backdrop-blur-xs text-xs font-medium text-slate-200 space-y-1.5 border-t border-slate-800/60">
                    <div className="flex items-center justify-between gap-3">
                      {isAnswerChecked ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">
                            {currentQuestion.image_metadata?.title ||
                              currentQuestion.image_caption ||
                              'Verified educational visual'}
                          </span>
                        </div>
                      ) : peekImageClue ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="truncate text-amber-200">
                            {getSpoilerSafeCaption(currentQuestion.image_caption)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPeekImageClue(false)}
                            className="text-[10px] font-bold text-slate-400 hover:text-white underline shrink-0 cursor-pointer"
                          >
                            Hide
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          <EyeOff className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span className="truncate text-slate-300 text-[11px]">
                            Caption protected until answered to prevent spoilers
                          </span>
                          {currentQuestion.image_caption && (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playEvent('ui.click');
                                setPeekImageClue(true);
                              }}
                              className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[10px] font-bold border border-slate-700 shrink-0 cursor-pointer"
                            >
                              Peek Safe Clue
                            </button>
                          )}
                        </div>
                      )}
                      <MediaAttributionBadge
                        imageUrl={currentQuestion.image_url}
                        source={currentQuestion.image_metadata?.source || currentQuestion.image_source}
                        sourceUrl={currentQuestion.image_metadata?.sourceUrl || currentQuestion.image_source_url}
                        attribution={currentQuestion.image_metadata?.attribution || currentQuestion.image_attribution}
                        variant="caption"
                      />
                    </div>

                    {currentQuestion.image_metadata && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-indigo-950 text-indigo-200 border border-indigo-800 font-bold">
                          {EDUCATIONAL_IMAGE_CATEGORY_LABELS[currentQuestion.image_metadata.imageType] || 'Educational Visual'}
                        </span>
                        {currentQuestion.image_metadata.license && (
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                            {currentQuestion.image_metadata.license}
                          </span>
                        )}
                        {currentQuestion.image_metadata.whatToObserve && (
                          <span className="text-slate-300 truncate">
                            Inspect: {currentQuestion.image_metadata.whatToObserve}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Code Snippet Box */}
              {currentQuestion.code_snippet && (
                <div className="rounded-2xl bg-slate-900 text-slate-100 p-4 font-mono text-xs border border-slate-800 shadow-inner overflow-x-auto">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-[11px] text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{currentQuestion.language || 'Code Artifact'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {currentQuestion.media_timestamp && (
                        <span>Time Anchor: {currentQuestion.media_timestamp}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyCode(currentQuestion.code_snippet!)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold transition-colors cursor-pointer"
                      >
                        {copiedCode ? 'Copied!' : 'Copy Code'}
                      </button>
                    </div>
                  </div>
                  <pre className="leading-relaxed whitespace-pre-wrap">
                    {currentQuestion.code_snippet}
                  </pre>
                </div>
              )}
            </div>

            {/* Interactive Voice Answer & QoL Bar */}
            {!isAnswerChecked && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={handleToggleVoiceAnswer}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      isListeningVoice
                        ? 'bg-rose-600 text-white ring-2 ring-rose-500/40'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                    }`}
                  >
                    {isListeningVoice ? (
                      <>
                        <MicOff className="w-4 h-4" />
                        <span>Stop Mic</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>Speak Answer</span>
                        <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] bg-indigo-700 text-indigo-100 rounded font-mono">
                          M
                        </kbd>
                      </>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    {isListeningVoice ? (
                      <p className="text-xs font-bold text-rose-600 dark:text-rose-400 truncate flex items-center gap-1.5">
                        <VoiceWaveformPulse active />
                        <span>{voiceTranscript ? `Hearing: "${voiceTranscript}"` : 'Listening... Speak the answer or say "Option A / B / C / D"'}</span>
                      </p>
                    ) : voiceFeedbackMsg ? (
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 truncate flex items-center gap-1.5">
                        <QuizMeIcon name="mic" className="w-3.5 h-3.5 shrink-0" />
                        <span>{voiceFeedbackMsg}</span>
                      </p>
                    ) : (
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        Use your microphone to speak the answer out loud, or press <strong className="font-bold">M</strong> anytime.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2 shrink-0">
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoCheckVoice}
                      onChange={(e) => setAutoCheckVoice(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Auto-Submit Voice</span>
                  </label>

                  {/* 2x Double Points Booster */}
                  <button
                    type="button"
                    disabled={doublePointsUsed}
                    onClick={() => {
                      audioEngine.playEvent('game.power_up', { priority: 'normal' });
                      setDoublePointsArmed((prev) => !prev);
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer disabled:opacity-40 ${
                      doublePointsArmed
                        ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs ring-2 ring-amber-400/40'
                        : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
                    }`}
                    title="Double your points on this question (1 per quiz)"
                  >
                    <Zap className="w-3 h-3 fill-current" />
                    <span>{doublePointsArmed ? '2x Active' : doublePointsUsed ? '2x Used' : '2x Boost'}</span>
                  </button>

                  {/* Streak Shield Booster */}
                  <button
                    type="button"
                    disabled={streakShieldUsed}
                    onClick={() => {
                      audioEngine.playEvent('game.power_up', { priority: 'normal' });
                      setStreakShieldArmed((prev) => !prev);
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer disabled:opacity-40 ${
                      streakShieldArmed
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs ring-2 ring-emerald-400/40'
                        : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                    }`}
                    title="Keep your streak safe even if you miss this question (1 per quiz)"
                  >
                    <Flame className="w-3 h-3" />
                    <span>{streakShieldArmed ? 'Shield ON' : streakShieldUsed ? 'Shield Used' : 'Streak Shield'}</span>
                  </button>

                  {(currentQuestionFormat === 'multiple_choice' ||
                    ((currentQuestionFormat === 'code_challenge' ||
                      currentQuestionFormat === 'diagram_interpretation') &&
                      Boolean(currentQuestion.options && currentQuestion.options.length >= 3))) &&
                    currentQuestion.options &&
                    currentQuestion.options.length >= 3 &&
                    assessmentConfig.mode !== 'exam' && (
                      <button
                        type="button"
                        onClick={handleFiftyFiftyNarrow}
                        disabled={(eliminatedOptions[currentQuestion.id]?.length || 0) >= 2}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[11px] font-extrabold hover:bg-purple-100 transition-colors cursor-pointer disabled:opacity-40"
                        title="Hide 2 wrong choices (50/50)"
                      >
                        <Scissors className="w-3 h-3" />
                        <span>50/50</span>
                      </button>
                    )}
                </div>
              </div>
            )}

            {/* QUESTION INPUT FORMAT: MULTI-SELECT CHECKBOXES */}
            {currentQuestionFormat === 'multi_select' && currentQuestion.options && (
              <div className="space-y-3 pt-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Select all answers that apply</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentQuestion.options.map((option, idx) => {
                    const isChecked = multiSelectAnswers.includes(option);
                    const targetSet = new Set(
                      (currentQuestion.correct_answers && currentQuestion.correct_answers.length > 0
                        ? currentQuestion.correct_answers
                        : currentQuestion.correct_answer.split(',').map((s) => s.trim())
                      ).map((s) => s.toLowerCase())
                    );
                    const isTarget = targetSet.has(option.trim().toLowerCase());

                    let tileStyle =
                      'border-2 border-b-4 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/95 text-slate-900 dark:text-white hover:border-indigo-400';
                    if (isChecked && !isAnswerChecked) {
                      tileStyle =
                        'border-2 border-b-4 border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-950 dark:text-white font-bold ring-2 ring-indigo-500/25';
                    } else if (isAnswerChecked) {
                      if (isTarget) {
                        tileStyle =
                          'border-2 border-b-4 border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-950 dark:text-emerald-100 font-bold';
                      } else if (isChecked) {
                        tileStyle =
                          'border-2 border-b-4 border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-100';
                      } else {
                        tileStyle = 'opacity-50 border border-slate-200 dark:border-slate-800';
                      }
                    }

                    return (
                      <motion.button
                        key={`${currentQuestion.id}-ms-${idx}`}
                        type="button"
                        disabled={isAnswerChecked}
                        whileHover={animateUI && !isAnswerChecked ? { scale: 1.02 } : undefined}
                        whileTap={animateUI && !isAnswerChecked ? { scale: 0.96 } : undefined}
                        onClick={() => {
                          audioEngine.playEvent('ui.click');
                          setMultiSelectAnswers((prev) =>
                            prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
                          );
                        }}
                        className={`p-3.5 sm:p-4 rounded-2xl text-left transition-all flex items-center gap-3 cursor-pointer min-w-0 ${tileStyle}`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center text-xs font-black shrink-0 ${
                            isChecked
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                          }`}
                        >
                          {isChecked ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : null}
                        </span>
                        <span className="qol-font-answer text-xs sm:text-sm font-bold flex-1 min-w-0 break-words leading-snug">
                          <MathText text={option} />
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* QUESTION INPUT FORMAT: DROPDOWN */}
            {currentQuestionFormat === 'dropdown' && currentQuestion.options && (
              <div className="space-y-2 pt-2">
                <select
                  disabled={isAnswerChecked}
                  value={selectedOption || ''}
                  onChange={(e) => {
                    audioEngine.playEvent('ui.select');
                    setSelectedOption(e.target.value || null);
                  }}
                  className="w-full sm:w-96 p-3.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Choose an option from the list...</option>
                  {currentQuestion.options.map((opt, idx) => (
                    <option key={idx} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* QUESTION INPUT FORMAT: MATCHING PAIRS */}
            {currentQuestionFormat === 'matching' && currentQuestion.matching_pairs && (
              <div className="space-y-3 pt-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800 text-xs font-extrabold text-cyan-800 dark:text-cyan-300">
                  <GitCompareArrows className="w-3.5 h-3.5" />
                  <span>Match each prompt with its corresponding term</span>
                </div>
                {(() => {
                  const pairs = currentQuestion.matching_pairs || [];
                  const shuffledRights = deterministicShuffle(
                    pairs.map((p) => p.right),
                    `runner-match-${currentQuestion.id}`
                  );
                  return (
                    <div className="space-y-2.5">
                      {pairs.map((pair, idx) => {
                        const chosen = matchingAnswers[pair.id] || '';
                        const pairRight =
                          isAnswerChecked &&
                          chosen.trim().toLowerCase() === pair.right.trim().toLowerCase();
                        return (
                          <div
                            key={pair.id}
                            className={`p-3.5 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center gap-3 ${
                              isAnswerChecked
                                ? pairRight
                                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                                  : 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/40'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 flex-1">
                              <span className="w-6 h-6 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-black flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span className="text-sm font-bold text-slate-900 dark:text-white">
                                <MathText text={pair.left} />
                              </span>
                            </div>
                            <select
                              disabled={isAnswerChecked}
                              value={chosen}
                              onChange={(e) => {
                                audioEngine.playEvent('ui.select');
                                setMatchingAnswers((prev) => ({
                                  ...prev,
                                  [pair.id]: e.target.value,
                                }));
                              }}
                              className="sm:w-72 p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-bold text-slate-900 dark:text-white"
                            >
                              <option value="">Select matching answer...</option>
                              {shuffledRights.map((r, rIdx) => (
                                <option key={rIdx} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                            {isAnswerChecked && !pairRight && (
                              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                                Key: {pair.right}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* QUESTION INPUT FORMAT: ORDERING / SEQUENCE */}
            {currentQuestionFormat === 'ordering' && (
              <div className="space-y-3 pt-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                  <ListOrdered className="w-3.5 h-3.5" />
                  <span>Arrange the steps in exact order (1 = first)</span>
                </div>
                <div className="space-y-2">
                  {sequenceOrder.map((step, idx) => {
                    const expectedStep = currentQuestion.sequence_items?.[idx];
                    const posCorrect =
                      isAnswerChecked &&
                      expectedStep &&
                      step.trim().toLowerCase() === expectedStep.trim().toLowerCase();
                    return (
                      <div
                        key={`${step}-${idx}`}
                        className={`p-3.5 rounded-2xl border-2 flex items-center gap-3 ${
                          isAnswerChecked
                            ? posCorrect
                              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                              : 'border-rose-400 bg-rose-50/70 dark:bg-rose-950/40'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90'
                        }`}
                      >
                        <span className="w-7 h-7 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="flex-1 text-sm font-bold text-slate-900 dark:text-white">
                          <MathText text={step} />
                        </span>
                        {!isAnswerChecked && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => {
                                audioEngine.playEvent('ui.click');
                                setSequenceOrder((prev) => {
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                });
                              }}
                              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 disabled:opacity-30 hover:border-indigo-400 cursor-pointer"
                              title="Move step up"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === sequenceOrder.length - 1}
                              onClick={() => {
                                audioEngine.playEvent('ui.click');
                                setSequenceOrder((prev) => {
                                  const next = [...prev];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  return next;
                                });
                              }}
                              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 disabled:opacity-30 hover:border-indigo-400 cursor-pointer"
                              title="Move step down"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* QUESTION INPUT FORMAT: RATING / LIKERT SCALE */}
            {currentQuestionFormat === 'rating_scale' && (
              <div className="space-y-3 pt-2">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {currentQuestion.rating_scale?.lowLabel || 'Low'}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap justify-center">
                    {buildRatingScaleOptions(currentQuestion.rating_scale).map((val) => {
                      const isPicked = selectedRating === val;
                      return (
                        <motion.button
                          key={val}
                          type="button"
                          disabled={isAnswerChecked}
                          whileHover={animateUI && !isAnswerChecked ? { scale: 1.06 } : undefined}
                          whileTap={animateUI && !isAnswerChecked ? { scale: 0.93 } : undefined}
                          onClick={() => {
                            audioEngine.playEvent('ui.select');
                            setSelectedRating(val);
                          }}
                          className={`w-11 h-11 rounded-2xl border-2 text-sm font-black transition-all cursor-pointer ${
                            isPicked
                              ? 'bg-indigo-600 text-white border-indigo-700 shadow-md scale-105'
                              : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          {val}
                        </motion.button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {currentQuestion.rating_scale?.highLabel || 'High'}
                  </span>
                </div>
              </div>
            )}

            {/* QUESTION INPUT FORMAT: STRUCTURED MULTI-PART (a, b, c) */}
            {currentQuestionFormat === 'structured' && currentQuestion.sub_parts && currentQuestion.sub_parts.length > 0 && (
              <div className="space-y-3 pt-2">
                {currentQuestion.sub_parts.map((part, pIdx) => (
                  <div
                    key={pIdx}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <div>
                        <span className="text-indigo-600 dark:text-indigo-400 font-black mr-2">
                          {part.label}
                        </span>
                        <MathText text={part.prompt} />
                      </div>
                      {typeof part.marks === 'number' && (
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] font-black text-slate-600 dark:text-slate-300 shrink-0">
                          [{part.marks}m]
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      disabled={isAnswerChecked}
                      value={structuredPartAnswers[part.label] || ''}
                      onChange={(e) =>
                        setStructuredPartAnswers((prev) => ({
                          ...prev,
                          [part.label]: e.target.value,
                        }))
                      }
                      placeholder={`Enter your response for part ${part.label}...`}
                      className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                    />
                    {isAnswerChecked && part.expectedAnswer && (
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        Expected Key: <MathText text={part.expectedAnswer} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* QUESTION INPUT FORMAT: MULTIPLE CHOICE / TRUE-FALSE — KAHOOT GEOMETRY + DUOLINGO TACTILE TILES */}
            {(currentQuestionFormat === 'multiple_choice' || currentQuestionFormat === 'true_false') &&
              currentQuestion.options && (
              <div className={`${resolvedAppearance.choiceGridClass} pt-2`}>
                {currentQuestion.options.map((option, idx) => {
                  const letter = ['A', 'B', 'C', 'D'][idx] || `${idx + 1}`;
                  const geoShape = ['▲', '◆', '●', '■'][idx % 4];
                  const isSelected = selectedOption === option;
                  const isEliminated = (eliminatedOptions[currentQuestion.id] || []).includes(option);

                  const badgeColors = [
                    'bg-blue-600 text-white border-blue-800',
                    'bg-emerald-600 text-white border-emerald-800',
                    'bg-amber-500 text-slate-950 border-amber-700',
                    'bg-rose-600 text-white border-rose-800',
                  ];
                  const hoverBorders = [
                    'hover:border-blue-400 dark:hover:border-blue-500',
                    'hover:border-emerald-400 dark:hover:border-emerald-500',
                    'hover:border-amber-400 dark:hover:border-amber-500',
                    'hover:border-rose-400 dark:hover:border-rose-500',
                  ];

                  let optionStyle = `qm-track-node border-2 border-b-4 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/95 ${
                    hoverBorders[idx % 4]
                  } text-slate-900 dark:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_2px_6px_-2px_rgba(15,23,42,0.08)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_-4px_rgba(0,0,0,0.45)] active:translate-y-[1px] active:border-b-2`;

                  if (isEliminated && !isAnswerChecked) {
                    optionStyle =
                      'opacity-45 border border-slate-200 dark:border-slate-800 bg-slate-100/50 dark:bg-slate-900/40 text-slate-400 line-through';
                  } else if (isSelected) {
                    optionStyle =
                      'qm-track-node border-2 border-b-4 bg-[var(--qm-accent-soft)] text-slate-950 dark:text-white font-bold shadow-md ring-2 ring-[var(--qm-accent-ring)]';
                  }

                  if (isAnswerChecked) {
                    if (
                      option.trim().toLowerCase() ===
                      currentQuestion.correct_answer.trim().toLowerCase()
                    ) {
                      optionStyle =
                        'border-2 border-b-4 border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100 font-bold ring-2 ring-emerald-500/30';
                    } else if (isSelected && !isCurrentCorrect) {
                      optionStyle =
                        'border-2 border-b-4 border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-950 dark:text-rose-100 font-semibold';
                    } else {
                      optionStyle =
                        'opacity-45 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400';
                    }
                  }

                  const optSizeClass =
                    fontSizeScale === 'xlarge'
                      ? 'text-base sm:text-lg'
                      : fontSizeScale === 'large'
                      ? 'text-sm sm:text-base'
                      : 'text-xs sm:text-sm';

                  const isOptionRight =
                    isAnswerChecked &&
                    option.trim().toLowerCase() ===
                      currentQuestion.correct_answer.trim().toLowerCase();
                  const isOptionWrongSelected =
                    isAnswerChecked && isSelected && !isCurrentCorrect;

                  return (
                    <motion.div
                      key={`${currentQuestion.id}-${idx}`}
                      {...getStaggerCardProps(idx, motionOpts, 0.16)}
                      {...(!isAnswerChecked && !isEliminated ? interactiveTileProps : {})}
                      animate={
                        animateUI && isAnswerChecked
                          ? isOptionRight
                            ? { opacity: 1, y: 0, scale: [1, 1.035, 1] }
                            : isOptionWrongSelected
                            ? { opacity: 1, y: 0, x: [0, -7, 7, -4, 4, 0] }
                            : { opacity: 0.45, y: 0 }
                          : { opacity: 1, y: 0 }
                      }
                      transition={
                        isOptionRight || isOptionWrongSelected
                          ? { duration: 0.36 }
                          : undefined
                      }
                      onClick={() => {
                        if (isAnswerChecked || isEliminated) return;
                        audioEngine.playEvent('ui.click');
                        setSelectedOption(option);
                      }}
                      onDoubleClick={() => {
                        if (isAnswerChecked || isEliminated) return;
                        audioEngine.playEvent('ui.select');
                        setSelectedOption(option);
                        handleVoiceDirectCheck(option);
                      }}
                      style={{
                        ...(isSelected && !isAnswerChecked ? { borderColor: 'var(--qm-button)' } : {}),
                        ...(quizAppearance.useCustomColors && !isAnswerChecked ? { color: quizAppearance.answerColorHex } : {}),
                      }}
                      title="Click to select, or Double-Tap / Double-Click to lock in as your answer"
                      className={`p-3.5 sm:p-4 ${resolvedAppearance.cornerClass} text-left transition-all flex items-center gap-3 sm:gap-3.5 cursor-pointer min-w-0 ${optionStyle}`}
                    >
                      <span
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl font-mono font-black text-xs flex flex-col items-center justify-center shrink-0 border-b-2 transition-transform duration-200 ${
                          isSelected
                            ? `${animateUI ? 'scale-110 -rotate-2 shadow-sm' : ''}`
                            : badgeColors[idx % 4]
                        }`}
                        style={
                          isSelected
                            ? {
                                backgroundColor: 'var(--qm-button)',
                                color: 'var(--qm-button-ink)',
                                borderColor: 'rgba(0,0,0,0.28)',
                              }
                            : undefined
                        }
                      >
                        <span className="text-[10px] leading-none opacity-85" aria-hidden="true">{geoShape}</span>
                        <span className="leading-none mt-0.5">{letter}</span>
                      </span>
                      <span className={`qol-font-answer ${optSizeClass} font-bold flex-1 min-w-0 break-words leading-snug`}>
                        <MathText text={option} />
                      </span>
                      {!isAnswerChecked && (
                        <button
                          type="button"
                          onClick={(e) => toggleEliminateOption(option, e)}
                          className={`p-1.5 rounded-xl border text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                            isEliminated
                              ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-300 dark:border-rose-800'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-rose-600 border-slate-200/80 dark:border-slate-700/80'
                          }`}
                          title={isEliminated ? 'Restore option' : 'Cross out / Eliminate distractor'}
                        >
                          <Scissors className="w-3 h-3" />
                        </button>
                      )}
                      <span className="hidden sm:inline-block text-[10px] font-mono font-black text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded-lg border border-slate-200/80 dark:border-slate-600 tabular-nums">
                        {idx + 1}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* QUESTION INPUT FORMAT: FILL IN THE BLANK / SHORT ANSWER / MATHEMATICAL */}
            {(currentQuestionFormat === 'fill_in_blank' ||
              currentQuestionFormat === 'short_answer' ||
              currentQuestionFormat === 'mathematical') && (
              <div className="space-y-4 pt-2">
                {(currentQuestion.blank_context?.prefix || currentQuestion.blank_context?.suffix) && (
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 leading-loose flex flex-wrap items-center gap-2">
                    {currentQuestion.blank_context?.prefix && (
                      <span>{currentQuestion.blank_context.prefix}</span>
                    )}

                    <span className="inline-flex items-center min-w-[100px] sm:min-w-[140px] max-w-full px-3 py-1 rounded-xl border-2 border-dashed border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-extrabold text-center justify-center break-words">
                      {fillBlankAnswer || '___________'}
                    </span>

                    {currentQuestion.blank_context?.suffix && (
                      <span>{currentQuestion.blank_context.suffix}</span>
                    )}
                  </div>
                )}

                {/* Term Bank */}
                {currentQuestion.blank_context?.word_bank &&
                  currentQuestion.blank_context.word_bank.length > 0 &&
                  !isAnswerChecked && (
                    <div className="space-y-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        Terminology Bank:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {currentQuestion.blank_context.word_bank.map((word, wIdx) => (
                          <button
                            key={wIdx}
                            type="button"
                            onClick={() => {
                              audioEngine.playEvent('ui.click');
                              setFillBlankAnswer(word);
                            }}
                            className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                              fillBlankAnswer === word
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                            }`}
                          >
                            <MathText text={word} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {(!currentQuestion.blank_context?.word_bank ||
                  currentQuestion.blank_context.word_bank.length === 0) &&
                  !isAnswerChecked && (
                  <input
                    type="text"
                    maxLength={5000}
                    value={fillBlankAnswer}
                    disabled={isAnswerChecked}
                    onChange={(e) => setFillBlankAnswer(e.target.value)}
                    placeholder={
                      currentQuestionFormat === 'mathematical'
                        ? 'Enter numeric or algebraic answer (e.g., 42, 1/2, x = 4)...'
                        : 'Type the exact missing term or phrase (Ctrl+Enter to submit)...'
                    }
                    className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                )}
              </div>
            )}

            {/* QUESTION INPUT FORMAT: OPEN EXPLANATION / LONG ANSWER (or fallback structured without sub_parts) */}
            {(currentQuestionFormat === 'long_answer' ||
              (currentQuestionFormat === 'structured' &&
                (!currentQuestion.sub_parts || currentQuestion.sub_parts.length === 0))) && (
              <div className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <textarea
                    rows={4}
                    maxLength={5000}
                    value={openTextAnswer}
                    disabled={isAnswerChecked}
                    onChange={(e) => setOpenTextAnswer(e.target.value)}
                    placeholder="Explain your reasoning or describe the solution steps in full... (Enter moves downwards, Ctrl+Enter to submit)"
                    className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none resize-none leading-relaxed"
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold px-1">
                    <span>Enter = Move Downwards · Ctrl + Enter = Submit Response</span>
                    <span>{openTextAnswer.length} / 5000 characters</span>
                  </div>
                </div>

                {/* Rubric Guidance — Strictly visible ONLY after the question has been answered */}
                {isAnswerChecked && currentQuestion.rubric && (
                  <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-xs text-indigo-950 dark:text-indigo-200 animate-in fade-in duration-200">
                    <span className="font-extrabold block mb-1">Post-Answer Evaluation Criteria:</span>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {currentQuestion.rubric.map((r, rIdx) => (
                        <li key={rIdx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* QUESTION INPUT FORMAT: CODE / DIAGRAM CHALLENGE */}
            {(currentQuestionFormat === 'code_challenge' ||
              currentQuestionFormat === 'diagram_interpretation') && (
              <div className="space-y-4 pt-2">
                {currentQuestion.options && currentQuestion.options.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentQuestion.options.map((option, idx) => {
                      const letter = ['A', 'B', 'C', 'D'][idx] || `${idx + 1}`;
                      const isSelected = selectedOption === option;

                      let optionStyle = 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-emerald-400 text-slate-900 dark:text-slate-100';

                      if (isSelected) {
                        optionStyle = 'border-emerald-500 dark:border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/20 font-bold';
                      }

                      if (isAnswerChecked) {
                        if (
                          option.trim().toLowerCase() ===
                          currentQuestion.correct_answer.trim().toLowerCase()
                        ) {
                          optionStyle = 'border-emerald-600 dark:border-emerald-500 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-extrabold ring-2 ring-emerald-600';
                        } else if (isSelected && !isCurrentCorrect) {
                          optionStyle = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 font-bold';
                        } else {
                          optionStyle = 'opacity-40 border-slate-200 dark:border-slate-800 text-slate-400';
                        }
                      }

                      const isCodeRight =
                        isAnswerChecked &&
                        option.trim().toLowerCase() ===
                          currentQuestion.correct_answer.trim().toLowerCase();
                      const isCodeWrongSelected =
                        isAnswerChecked && isSelected && !isCurrentCorrect;

                      return (
                        <motion.button
                          key={`${currentQuestion.id}-code-${idx}`}
                          {...getStaggerCardProps(idx, motionOpts, 0.16)}
                          {...(!isAnswerChecked ? interactiveTileProps : {})}
                          animate={
                            animateUI && isAnswerChecked
                              ? isCodeRight
                                ? { opacity: 1, y: 0, scale: [1, 1.035, 1] }
                                : isCodeWrongSelected
                                ? { opacity: 1, y: 0, x: [0, -7, 7, -4, 4, 0] }
                                : { opacity: 0.45, y: 0 }
                              : { opacity: 1, y: 0 }
                          }
                          type="button"
                          disabled={isAnswerChecked}
                          onClick={() => {
                            audioEngine.playEvent('ui.select');
                            setSelectedOption(option);
                          }}
                          onDoubleClick={() => {
                            if (isAnswerChecked) return;
                            audioEngine.playEvent('ui.select');
                            setSelectedOption(option);
                            handleVoiceDirectCheck(option);
                          }}
                          className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-3 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${optionStyle}`}
                        >
                          <span className={`w-8 h-8 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 border transition-transform duration-200 ${
                            isSelected
                              ? `bg-emerald-600 text-white border-emerald-700 ${animateUI ? 'scale-110 -rotate-3' : ''}`
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}>
                            {letter}
                          </span>
                          <span className="qol-font-answer text-xs sm:text-sm font-semibold flex-1 leading-snug">
                            <MathText text={option} />
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={fillBlankAnswer}
                    disabled={isAnswerChecked}
                    onChange={(e) => setFillBlankAnswer(e.target.value)}
                    placeholder="Enter missing answer or code snippet..."
                    className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                )}
              </div>
            )}

            {/* 2-Step Hints with a Cost Accordion (Up to 2 Hints/Question, Slight Point Reduction, Never Blocks Mastery) */}
            <MotionAccordion isOpen={showHint}>
              {(() => {
                const twoStep = generateTwoStepHintsForQuestion(currentQuestion);
                const usage = currentHintUsage || getHintUsageForQuestion(currentQuestion);
                return (
                  <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 text-amber-950 dark:text-amber-100 text-xs space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-amber-200/80 dark:border-amber-800/60 pb-2">
                      <div className="flex items-center gap-2">
                        <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="font-bold uppercase tracking-wider text-[11px] text-amber-900 dark:text-amber-200 tabular-nums">
                          Hints ({usage.hintsUsedCount}/2 Used)
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold tabular-nums">
                        Mastery Safe · {Math.round(usage.pointMultiplier * 100)}% Points
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Hint #1 Card: First Letter & Concept Clue */}
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                            Hint #1: First Letter & Clue
                          </span>
                          <span className="text-[10px] font-mono font-bold text-slate-500 tabular-nums">
                            -15% pts
                          </span>
                        </div>
                        {usage.hint1Used ? (
                          <p className="font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                            <MathText text={twoStep.hint1Text} />
                          </p>
                        ) : (
                          <button
                            type="button"
                            disabled={isAnswerChecked}
                            onClick={() => handleUnlockHintTier(1)}
                            className="w-full py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-40"
                          >
                            Unlock Hint #1 (First Letter Clue)
                          </button>
                        )}
                      </div>

                      {/* Hint #2 Card: Remove 2 Wrong Options / Structural Pattern */}
                      <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            Hint #2: Remove 2 Wrong Options
                          </span>
                          <span className="text-[10px] font-mono font-bold text-slate-500 tabular-nums">
                            -30% pts total
                          </span>
                        </div>
                        {usage.hint2Used ? (
                          <p className="font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                            <MathText text={twoStep.hint2Text} />
                          </p>
                        ) : (
                          <button
                            type="button"
                            disabled={isAnswerChecked}
                            onClick={() => handleUnlockHintTier(2)}
                            className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-40"
                          >
                            Unlock Hint #2 (Eliminate 2 Options)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </MotionAccordion>

            {/* Checked Rationale Box with Encouraging Learning Moments, Distractor Breakdown & Follow-Up Question */}
            {isAnswerChecked && (() => {
              const submittedAns = userAnswers[currentQuestion.id]?.userAnswer || '';
              const detailedExp = getDetailedAnswerExplanation(
                currentQuestion,
                submittedAns,
                isCurrentCorrect
              );
              const encouragingCopy = getEncouragingFeedbackCopy(currentQuestion.id);

              return (
                <motion.div
                  initial={animateUI ? { opacity: 0, y: 14, scale: 0.98 } : false}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={getCategoryTransition('expressive', motionCfg)}
                  className={`p-5 rounded-3xl border space-y-4 ${
                    isCurrentCorrect
                      ? 'bg-emerald-50/75 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-100'
                      : 'bg-amber-50/75 dark:bg-indigo-950/35 border-amber-200 dark:border-indigo-800/80 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className={animateUI ? 'qm-float-gentle shrink-0' : 'shrink-0'}>
                      <MascotAvatar
                        mood={isCurrentCorrect ? (stats.streak > 2 ? 'streak' : 'happy') : 'encourage'}
                        size="sm"
                      />
                    </div>
                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="flex items-center flex-wrap gap-2.5">
                        <span
                          className={`qm-lottie-medallion w-10 h-10 rounded-xl border shrink-0 ${
                            isCurrentCorrect
                              ? 'bg-emerald-500/15 border-emerald-500/30'
                              : 'bg-amber-500/15 border-amber-500/30'
                          }`}
                          aria-hidden="true"
                        >
                          <LottieBadge
                            name={isCurrentCorrect ? 'confetti' : 'bulb'}
                            size={30}
                            loop={!isCurrentCorrect}
                          />
                        </span>
                        <h4 className="font-bold text-sm sm:text-base tracking-tight">
                          {isCurrentCorrect
                            ? currentQuestion.gamified_feedback?.success_quote ||
                              'Spark on! Correct! Nicely done.'
                            : encouragingCopy.headline}
                        </h4>
                        {isCurrentCorrect && lastPointsEarned > 0 && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-emerald-600 text-white tabular-nums animate-24fps-pop">
                            +{lastPointsEarned.toLocaleString()} pts
                          </span>
                        )}
                        {!isCurrentCorrect && (
                          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                            · Added to Review Pile
                          </span>
                        )}
                        {streakSavedBanner && (
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                            · Streak Shield Saved Your {kahootStreak}x Streak
                          </span>
                        )}
                      </div>

                      {!isCurrentCorrect && (
                        <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                          {encouragingCopy.subtext}
                        </p>
                      )}

                      {/* 1. Why the Chosen Option Was Incorrect (Shown on Wrong Answers) */}
                      {!isCurrentCorrect && detailedExp.whyChosenWasIncorrect && (
                        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 text-xs space-y-1">
                          <span className="font-bold uppercase tracking-wider text-[10px] text-amber-700 dark:text-amber-300 block">
                            Why Your Choice (“<MathText text={submittedAns} />”) Didn’t Fit:
                          </span>
                          <p className="text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                            <MathText text={detailedExp.whyChosenWasIncorrect} />
                          </p>
                        </div>
                      )}

                      {/* 2. Why the Correct Answer Is Right (Shown After Every Answer) */}
                      <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold uppercase tracking-wider text-[10px] text-emerald-700 dark:text-emerald-300">
                            Why “<MathText text={currentQuestion.correct_answer} />” Is Right:
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleSpeakExplanation(
                                detailedExp.whyChosenWasIncorrect,
                                detailedExp.whyCorrectIsRight
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                              isSpeakingExplanation
                                ? 'bg-indigo-600 text-white border-indigo-700'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                            }`}
                            title={isSpeakingExplanation ? 'Stop reading explanation' : 'Read explanation aloud'}
                          >
                            {isSpeakingExplanation ? (
                              <>
                                <VolumeX className="w-3 h-3" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3 text-indigo-500" />
                                <span>Read</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                          <MathText text={detailedExp.whyCorrectIsRight} />
                        </p>
                      </div>
                    </div>
                  </div>

                  {currentQuestion.pedagogy_note && (
                    <p className="text-[11px] font-medium text-indigo-900 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800">
                      <span className="font-bold">Study Tip:</span> <MathText text={currentQuestion.pedagogy_note} />
                    </p>
                  )}

                  {/* 3. Similar Follow-Up Question (Same Concept, Different Wording) After a Miss */}
                  {!isCurrentCorrect && activeFollowUpQuestion && (
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold uppercase tracking-wider">
                            Follow-Up Practice
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            Try a Similar Question (Same Concept, Fresh Wording)
                          </span>
                        </div>
                        {followUpChecked && followUpCorrect && (
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            Concept Redeemed (+1 Fixed Mistake)
                          </span>
                        )}
                      </div>

                      <p className="qol-font-question text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        <MathText text={activeFollowUpQuestion.question} />
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(activeFollowUpQuestion.options || []).map((opt, idx) => {
                          const isPicked = followUpSelectedOption === opt;
                          const isRight =
                            opt.trim().toLowerCase() ===
                            activeFollowUpQuestion.correct_answer.trim().toLowerCase();
                          let btnCls =
                            'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200';
                          if (followUpChecked) {
                            if (isRight) {
                              btnCls =
                                'bg-emerald-50 dark:bg-emerald-950/70 border-2 border-emerald-600 text-emerald-950 dark:text-emerald-100 font-bold';
                            } else if (isPicked) {
                              btnCls =
                                'bg-amber-50 dark:bg-amber-950/60 border-2 border-amber-500 text-amber-950 dark:text-amber-100';
                            }
                          } else if (isPicked) {
                            btnCls =
                              'bg-indigo-50 dark:bg-indigo-950/70 border-2 border-indigo-600 text-indigo-950 dark:text-white font-bold';
                          }

                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={followUpChecked}
                              onClick={() => {
                                audioEngine.playEvent('ui.click');
                                setFollowUpSelectedOption(opt);
                              }}
                              className={`qol-font-answer p-3 rounded-xl text-left text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 ${btnCls}`}
                            >
                              <span className="w-5 h-5 rounded bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                                {['A', 'B', 'C', 'D'][idx] || idx + 1}
                              </span>
                              <span className="flex-1"><MathText text={opt} /></span>
                            </button>
                          );
                        })}
                      </div>

                      {!followUpChecked ? (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={!followUpSelectedOption}
                            onClick={handleCheckFollowUpAnswer}
                            className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            Check Follow-Up Answer
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          {followUpCorrect
                            ? <MathText text={activeFollowUpQuestion.explanation} />
                            : <>Good effort! The target concept is “<MathText text={activeFollowUpQuestion.correct_answer} />”. You&apos;ll get another friendly look in your Review Pile!</>}
                        </p>
                      )}
                    </div>
                  )}

                  {/* 4. Optional "Explain It In Your Own Words" Prompt for Missed / Repeatedly Missed Questions */}
                  {!isCurrentCorrect && (
                    <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-slate-900/90 border border-indigo-200 dark:border-indigo-800 space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <span className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                          <QuizMeIcon name="brain" className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Optional Reflection: Explain It In Your Own Words
                            {currentMissCount > 1 ? ` (Missed ${currentMissCount}x)` : ''}
                          </span>
                        </span>
                        <span className="text-[10px] font-bold text-slate-500">
                          Saves directly to your “My Notes” screen
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={ownWordsText}
                          disabled={ownWordsSaved}
                          onChange={(e) => setOwnWordsText(e.target.value)}
                          placeholder="In one sentence, how would you explain why the right answer works?"
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={!ownWordsText.trim() || ownWordsSaved}
                          onClick={handleSaveInlineOwnWords}
                          className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer disabled:opacity-40 shrink-0 ${
                            ownWordsSaved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          {ownWordsSaved ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>Saved to My Notes</span>
                            </span>
                          ) : (
                            'Save Reflection'
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })()}
          </motion.div>
          </AnimatePresence>

          {/* Bottom Assessment Control Deck */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-3.5 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 transition-colors">
            {/* Left Tools: Hint & AI Tutor Consultation */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  if (!showHint && (!currentHintUsage || currentHintUsage.hintsUsedCount === 0)) {
                    handleUnlockHintTier(1);
                  } else {
                    audioEngine.playEvent('quiz.hint', { priority: 'normal' });
                    setShowHint(!showHint);
                  }
                }}
                className="flex-1 sm:flex-initial min-h-[42px] flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-extrabold hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  {showHint
                    ? `Hints (${currentHintUsage?.hintsUsedCount || 0}/2 Used)`
                    : currentHintUsage && currentHintUsage.hintsUsedCount > 0
                    ? `Show Hints (${currentHintUsage.hintsUsedCount}/2)`
                    : 'Use Hint (Max 2)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playEvent('ui.click');
                  onOpenTutor(currentQuestion);
                }}
                className="flex-1 sm:flex-initial min-h-[42px] flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-extrabold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span>Ask AI Tutor</span>
              </button>

              <StudyToolsWidget
                calculatorEnabled={
                  quiz.calculatorEnabled ??
                  assessmentConfig.calculatorEnabled ??
                  true
                }
                dictionaryEnabled={
                  quiz.dictionaryEnabled ??
                  assessmentConfig.dictionaryEnabled ??
                  true
                }
                defaultSubject={quiz.subject || quiz.tags?.[0] || quiz.quiz_title}
                onInsertValue={(val) => {
                  if (isAnswerChecked) return;
                  if (
                    currentQuestionFormat === 'fill_in_blank' ||
                    currentQuestionFormat === 'short_answer' ||
                    currentQuestionFormat === 'mathematical' ||
                    ((currentQuestionFormat === 'code_challenge' ||
                      currentQuestionFormat === 'diagram_interpretation') &&
                      (!currentQuestion.options || currentQuestion.options.length === 0))
                  ) {
                    setFillBlankAnswer(val);
                  } else if (currentQuestionFormat === 'long_answer') {
                    setOpenTextAnswer((prev) => (prev ? `${prev} ${val}` : val));
                  }
                }}
              />
            </div>

            {/* Right Action: Step Verification & Next/Prev */}
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto justify-end">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={handlePrev}
                className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0 flex items-center justify-center"
                title="Previous question"
                aria-label="Previous question"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              {!isAnswerChecked ? (
                <motion.button
                  type="button"
                  disabled={!canCheckAnswer() || isEvaluatingOpen}
                  whileHover={animateUI && canCheckAnswer() ? { scale: 1.03, y: -1 } : undefined}
                  whileTap={animateUI && canCheckAnswer() ? { scale: 0.96 } : undefined}
                  onClick={handleCheckOrSaveAnswer}
                  className="qm-cta-shimmer arcade-btn glint-hover flex-1 sm:flex-initial min-h-[44px] py-2.5 px-5 sm:px-6 rounded-xl bg-[#58CC02] hover:bg-[#4cb400] border-b-[3px] border-[#46A302] active:border-b active:translate-y-[1px] text-white font-extrabold text-xs sm:text-sm shadow-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {isEvaluatingOpen ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Checking...</span>
                    </>
                  ) : (
                    <span>Check Answer</span>
                  )}
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileHover={animateUI ? { scale: 1.03, y: -1 } : undefined}
                  whileTap={animateUI ? { scale: 0.96 } : undefined}
                  onClick={handleNext}
                  className="qm-cta-shimmer arcade-btn glint-hover flex-1 sm:flex-initial min-h-[44px] py-2.5 px-5 sm:px-6 rounded-xl bg-slate-900 dark:bg-white border-b-[3px] border-slate-700 dark:border-slate-300 active:border-b active:translate-y-[1px] text-white dark:text-slate-950 font-extrabold text-xs sm:text-sm shadow-md hover:bg-slate-800 dark:hover:bg-slate-100 transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap group"
                >
                  <span>
                    {currentIndex + 1 < sessionQuestions.length ? 'Next Question' : 'Finish Quiz'}
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </motion.button>
              )}
            </div>
          </div>
        </div>
      </div>

      <React.Suspense fallback={null}>
        {/* Keyboard Shortcuts Cheatsheet Modal */}
        {showShortcutsModal && (
          <KeyboardShortcutsModal
            isOpen={showShortcutsModal}
            onClose={() => setShowShortcutsModal(false)}
          />
        )}

        {/* Printable Exam Worksheet & Solution Key Modal */}
        {isWorksheetModalOpen && (
          <ExamWorksheetModal
            quiz={quiz}
            isOpen={isWorksheetModalOpen}
            onClose={() => setIsWorksheetModalOpen(false)}
          />
        )}

        {/* 3D Interactive Flashcard Study Deck Modal */}
        {isFlashcardModalOpen && (
          <FlashcardStudyDeck
            isOpen={true}
            persona={persona}
            quiz={quiz}
            onClose={() => setIsFlashcardModalOpen(false)}
          />
        )}

        {/* Voice & Narration Settings Modal */}
        {showVoiceSettings && (
          <VoiceSettingsModal
            isOpen={showVoiceSettings}
            onClose={() => setShowVoiceSettings(false)}
            initialLanguage={quiz.language}
          />
        )}
      </React.Suspense>

      {/* Fullscreen Image Zoom Lightbox Modal */}
      {zoomedImageUrl && (
        <div
          onClick={() => setZoomedImageUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-150 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full max-h-[90dvh] flex flex-col items-center gap-2.5"
          >
            <div className="w-full flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setZoomedImageUrl(null)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Close Zoom</span>
              </button>
            </div>
            <img
              src={zoomedImageUrl}
              alt="Zoomed question visual"
              referrerPolicy="no-referrer"
              className="max-h-[80dvh] max-w-full w-auto object-contain rounded-2xl border border-white/15 shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};

