import React, { useState, useEffect } from 'react';
import {
  X,
  RotateCw,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  Volume2,
  Shuffle,
  RotateCcw,
  BookOpen,
  Code2,
  Layers,
  Brain,
  ThumbsUp,
  ThumbsDown,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Question, QuizResponse, PersonaType } from '../types/quiz';
import { soundFx } from '../utils/audio';
import { speechEngine } from '../utils/speech';
import {
  recordFlashcardSpacedRepetitionReview,
  loadSpacedRepetitionSchedule,
  SpacedRepetitionItem,
  recordDailyPracticeMinutesAndQuestions,
} from '../utils/adaptiveLearningEngine';
import { MathText } from './ui/MathText';
import { AnimatedProgressBar, MotionModalShell, playSyncedSound } from './animations/MotionPrimitives';
import { getSpringTransition, useMotionConfig } from '../utils/motionPresets';

interface FlashcardStudyDeckProps {
  isOpen: boolean;
  onClose: () => void;
  quiz: QuizResponse;
  persona: PersonaType;
}

export const FlashcardStudyDeck: React.FC<FlashcardStudyDeckProps> = ({
  isOpen,
  onClose,
  quiz,
  persona,
}) => {
  const [cards, setCards] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [masteredIds, setMasteredIds] = useState<Set<number>>(new Set());
  const [learningIds, setLearningIds] = useState<Set<number>>(new Set());
  const [srSchedule, setSrSchedule] = useState<Record<string, SpacedRepetitionItem>>(() =>
    loadSpacedRepetitionSchedule()
  );
  const [srFeedbackBanner, setSrFeedbackBanner] = useState<string | null>(null);

  const motionCfg = useMotionConfig();

  // Initialize cards on open
  useEffect(() => {
    if (isOpen && quiz.questions) {
      setCards([...quiz.questions]);
      setCurrentIndex(0);
      setIsFlipped(false);
    }
  }, [isOpen, quiz]);

  // Keyboard navigation for interactive drill
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      } else if (e.key === 'ArrowRight' || e.key === 'KeyN') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'KeyP') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === '1') {
        e.preventDefault();
        handleMarkLearning();
      } else if (e.key === '2') {
        e.preventDefault();
        handleMarkMastered();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentIndex, isFlipped, cards]);

  // Stop speaking when card flips or changes or closes
  useEffect(() => {
    speechEngine.stop();
  }, [currentIndex, isFlipped, isOpen]);

  const currentCard = cards[currentIndex] || cards[0];
  const isMastered = currentCard ? masteredIds.has(currentCard.id) : false;
  const isLearning = currentCard ? learningIds.has(currentCard.id) : false;

  const handleFlip = () => {
    playSyncedSound('ui.card_flip', { soundSyncEnabled: motionCfg.soundSyncEnabled });
    setIsFlipped((prev) => !prev);
  };

  const handleNext = () => {
    soundFx.playClick();
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % cards.length);
  };

  const handlePrev = () => {
    soundFx.playClick();
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + cards.length) % cards.length);
  };

  const handleMarkMastered = () => {
    soundFx.playCorrect();
    const updatedItem = recordFlashcardSpacedRepetitionReview({
      questionId: currentCard.id,
      questionText: currentCard.question,
      correctAnswer: currentCard.correct_answer,
      explanation: currentCard.explanation,
      topic: currentCard.topic || currentCard.domain || quiz.quiz_title,
      knewIt: true,
    });
    recordDailyPracticeMinutesAndQuestions(0.4, 1);
    setSrSchedule(loadSpacedRepetitionSchedule());
    setSrFeedbackBanner(
      `✓ Knew It! Promoted to Spaced Repetition Box ${updatedItem.box} (Next review in ${updatedItem.intervalDays}d: ${updatedItem.nextReviewDate})`
    );
    setMasteredIds((prev) => {
      const next = new Set(prev);
      next.add(currentCard.id);
      return next;
    });
    setLearningIds((prev) => {
      const next = new Set(prev);
      next.delete(currentCard.id);
      return next;
    });
    if (currentIndex < cards.length - 1) {
      handleNext();
    }
  };

  const handleMarkLearning = () => {
    soundFx.playClick();
    const updatedItem = recordFlashcardSpacedRepetitionReview({
      questionId: currentCard.id,
      questionText: currentCard.question,
      correctAnswer: currentCard.correct_answer,
      explanation: currentCard.explanation,
      topic: currentCard.topic || currentCard.domain || quiz.quiz_title,
      knewIt: false,
    });
    recordDailyPracticeMinutesAndQuestions(0.4, 1);
    setSrSchedule(loadSpacedRepetitionSchedule());
    setSrFeedbackBanner(
      `Didn't Know It — Scheduled in Spaced Repetition Box ${updatedItem.box} (Immediate Review / Daily Challenge Queue)`
    );
    setLearningIds((prev) => {
      const next = new Set(prev);
      next.add(currentCard.id);
      return next;
    });
    setMasteredIds((prev) => {
      const next = new Set(prev);
      next.delete(currentCard.id);
      return next;
    });
    if (currentIndex < cards.length - 1) {
      handleNext();
    }
  };

  const handleShuffle = () => {
    soundFx.playClick();
    setCards((prev) => [...prev].sort(() => Math.random() - 0.5));
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleResetProgress = () => {
    soundFx.playClick();
    setMasteredIds(new Set());
    setLearningIds(new Set());
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleSpeak = (text: string) => {
    soundFx.playClick();
    speechEngine.speak(text, { id: `card_${currentCard?.id}_${isFlipped ? 'ans' : 'q'}` });
  };

  const progressPercent = cards.length > 0 ? Math.round((masteredIds.size / cards.length) * 100) : 0;

  return (
    <MotionModalShell
      isOpen={isOpen && cards.length > 0}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      backdropClassName="bg-slate-950/80 backdrop-blur-sm"
      ariaLabel="Interactive Study Deck"
    >
      {currentCard && (
      <div className="relative w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-400 text-slate-950 shrink-0">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2 tabular-nums">
                <span>Interactive Study Deck</span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                  {cards.length} Cards
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md">
                <MathText text={quiz.quiz_title} />
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShuffle}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Shuffle Cards"
            >
              <Shuffle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleResetProgress}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Reset Mastery Status"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Progress & Deck Status Bar */}
        <div className="px-6 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-4">
            <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
              Card {currentIndex + 1} of {cards.length}
            </span>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {masteredIds.size} Mastered
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                <HelpCircle className="w-3.5 h-3.5" />
                {learningIds.size} Review Needed
              </span>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 w-44">
            <AnimatedProgressBar
              percent={progressPercent}
              trackClassName="bg-slate-200 dark:bg-slate-700"
              fillClassName="bg-emerald-500"
              heightClassName="h-1.5"
            />
            <span className="font-mono text-[10px] text-slate-500 tabular-nums">{progressPercent}%</span>
          </div>
        </div>

        {/* 3D Flip Card Container */}
        {srFeedbackBanner && (
          <div className="mx-6 mt-3 px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2">
            <span>{srFeedbackBanner}</span>
            <span className="text-[10px] font-mono text-slate-500">
              {Object.keys(srSchedule).length} Tracked SR Cards
            </span>
          </div>
        )}
        <div className="flex-1 p-6 sm:p-8 overflow-y-auto flex flex-col items-center justify-center min-h-[360px]">
          <div className="w-full max-w-xl qm-card-3d-scene">
            <motion.div
              onClick={handleFlip}
              animate={motionCfg.canAnimate ? { rotateY: isFlipped ? 180 : 0 } : undefined}
              transition={getSpringTransition(motionCfg.animationStyle, 0, motionCfg.intensity)}
              className="qm-card-3d-inner relative w-full min-h-[310px] cursor-pointer select-none group"
            >
              {/* FRONT FACE */}
              <div
                className={`qm-card-3d-face w-full min-h-[310px] p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/90 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs transition-colors flex flex-col justify-between ${
                  !motionCfg.canAnimate && isFlipped ? 'hidden' : ''
                }`}
              >
                <div className="flex items-center justify-between text-xs text-slate-400 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {currentCard.domain || 'Core Concept'}
                    </span>
                    {currentCard.bloom_level && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                        {currentCard.bloom_level}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSpeak(currentCard.question);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Read aloud"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                      <RotateCw className="w-3 h-3 group-hover:rotate-180 transition-transform duration-500" />
                      Question
                    </span>
                  </div>
                </div>

                <div className="py-6 flex-1 flex flex-col justify-center space-y-4">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    Question Prompt
                  </span>
                  <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
                    <MathText text={currentCard.question} />
                  </p>
                  {currentCard.code_snippet && (
                    <div className="p-3 rounded-2xl bg-slate-900 text-slate-200 font-mono text-xs overflow-x-auto border border-slate-800">
                      <code>{currentCard.code_snippet}</code>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Click card or press <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-700 dark:text-slate-300">Space</kbd> to flip</span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    Tap to reveal answer
                  </span>
                </div>
              </div>

              {/* BACK FACE */}
              <div
                className={`qm-card-3d-face ${
                  motionCfg.canAnimate ? 'qm-card-3d-back absolute inset-0' : isFlipped ? '' : 'hidden'
                } w-full min-h-[310px] p-6 sm:p-8 rounded-2xl border border-emerald-300/80 dark:border-emerald-800/80 bg-white dark:bg-slate-800/95 shadow-sm transition-colors flex flex-col justify-between overflow-y-auto`}
              >
                <div className="flex items-center justify-between text-xs text-slate-400 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      {currentCard.domain || 'Core Concept'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSpeak(currentCard.explanation);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Read aloud"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <RotateCw className="w-3 h-3" />
                      Answer
                    </span>
                  </div>
                </div>

                <div className="py-5 flex-1 flex flex-col justify-center space-y-4">
                  <div className="space-y-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Verified Target Answer
                    </span>
                    <div className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80">
                      <MathText text={currentCard.correct_answer} />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Conceptual Explanation
                    </span>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      <MathText text={currentCard.explanation} />
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Click card or press <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-700 dark:text-slate-300">Space</kbd> to flip</span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    Tap to view question
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom Navigation & Mastery Evaluation Controls */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Card pagination arrows */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              className="min-h-10 flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="min-h-10 flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <span>Next</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Spaced Repetition Evaluation buttons: "Didn't Know It" / "Knew It" */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleMarkLearning}
              className={`flex-1 sm:flex-initial min-h-10 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                isLearning
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Didn’t Know It (1)</span>
            </button>

            <button
              type="button"
              onClick={handleMarkMastered}
              className={`flex-1 sm:flex-initial min-h-10 flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                isMastered
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>Knew It! (2)</span>
            </button>
          </div>
        </div>
      </div>
      )}
    </MotionModalShell>
  );
};
