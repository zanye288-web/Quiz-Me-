import React, { useState } from 'react';
import {
  GraduationCap,
  Clock,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  FileText,
  Zap,
  ShieldCheck,
  Award,
  BookOpen,
  SlidersHorizontal,
  Printer,
  Calculator,
  HelpCircle,
  X,
} from 'lucide-react';
import {
  ExamFormatId,
  PersonaType,
  DifficultyType,
  QuestionType,
  QuizResponse,
  AssessmentConfig,
} from '../types/quiz';
import {
  EXAM_FORMAT_CATALOG,
  getExamFormatSpec,
  generateLiveExamByFormat,
  evaluateExamBoardGrade,
} from '../utils/examFormats';
import { soundFx } from '../utils/audio';
import { apiFetch } from '../lib/apiClient';
import { QuizMeIcon } from './icons/QuizMeIcons';

interface ExamModeHubViewProps {
  persona: PersonaType;
  assessmentConfig: AssessmentConfig;
  onUpdateAssessmentConfig: (cfg: Partial<AssessmentConfig>) => void;
  onStartExamQuiz?: (quiz: QuizResponse) => void;
  onStartQuiz?: (quiz: QuizResponse) => void;
  onOpenNotesGeneratorForExam?: (topic: string, examFormat: ExamFormatId) => void;
  onOpenNotesGenerator?: (topic: string, examFormat: ExamFormatId) => void;
  onOpenPastPapersHub?: (examFormat: ExamFormatId) => void;
  onOpenWorksheet?: (quiz: QuizResponse) => void;
  stats?: unknown;
}

export const ExamModeHubView: React.FC<ExamModeHubViewProps> = ({
  persona,
  assessmentConfig,
  onUpdateAssessmentConfig,
  onStartExamQuiz,
  onStartQuiz,
  onOpenNotesGeneratorForExam,
  onOpenNotesGenerator,
  onOpenPastPapersHub,
  onOpenWorksheet,
}) => {
  const launchQuiz = onStartExamQuiz || onStartQuiz || (() => {});
  const launchNotes = onOpenNotesGeneratorForExam || onOpenNotesGenerator;
  const [selectedFormatId, setSelectedFormatId] = useState<ExamFormatId>(
    assessmentConfig.examFormat || 'waec'
  );
  const activeSpec = getExamFormatSpec(selectedFormatId);

  const [subjectTopic, setSubjectTopic] = useState<string>(activeSpec.sampleTopics[0] || '');
  const [customSyllabusNotes, setCustomSyllabusNotes] = useState<string>('');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<DifficultyType>('Intermediate');
  const [paperSectionMode, setPaperSectionMode] = useState<'combined' | 'objective_only' | 'theory_only'>(
    selectedFormatId === 'jamb' ? 'objective_only' : 'combined'
  );
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(activeSpec.defaultTimeMinutes);
  const [feedbackTiming, setFeedbackTiming] = useState<'deferred' | 'instant'>(
    assessmentConfig.feedbackTiming || 'deferred'
  );
  const [calculatorAllowed, setCalculatorAllowed] = useState<boolean>(activeSpec.calculatorAllowed);
  const [isGeneratingExam, setIsGeneratingExam] = useState<boolean>(false);
  const [generationStatus, setGenerationStatus] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectFormat = (fmtId: ExamFormatId) => {
    soundFx.playSelect();
    const spec = getExamFormatSpec(fmtId);
    setSelectedFormatId(fmtId);
    setSubjectTopic(spec.sampleTopics[0] || '');
    setTimeLimitMinutes(spec.defaultTimeMinutes);
    setCalculatorAllowed(spec.calculatorAllowed);
    if (fmtId === 'jamb') {
      setPaperSectionMode('objective_only');
    } else {
      setPaperSectionMode('combined');
    }
    onUpdateAssessmentConfig({
      mode: 'exam',
      examFormat: fmtId,
      timeLimitMinutes: spec.defaultTimeMinutes,
      passingScorePercent: spec.defaultPassingScore,
      feedbackTiming,
      allowHints: spec.allowHintsInExam,
      calculatorEnabled: spec.calculatorAllowed,
    });
  };

  const handleLaunchInstantMock = async (
    fmtId: ExamFormatId = selectedFormatId,
    openAsWorksheet: boolean = false
  ) => {
    soundFx.playSelect();
    setErrorMsg(null);
    const spec = getExamFormatSpec(fmtId);
    setIsGeneratingExam(true);
    setGenerationStatus(`Generating live ${spec.shortName} exam paper...`);
    try {
      const mockPaper = await generateLiveExamByFormat(fmtId, persona, {
        subjectTopic:
          fmtId === selectedFormatId && subjectTopic.trim()
            ? subjectTopic.trim()
            : spec.sampleTopics[0],
        questionCount,
        difficulty,
      });
      onUpdateAssessmentConfig({
        mode: 'exam',
        examFormat: fmtId,
        timeLimitMinutes,
        passingScorePercent: spec.defaultPassingScore,
        feedbackTiming,
        allowHints: feedbackTiming === 'instant',
        calculatorEnabled: calculatorAllowed,
      });
      soundFx.playComplete();
      if (openAsWorksheet && onOpenWorksheet) {
        onOpenWorksheet(mockPaper);
      } else {
        launchQuiz({
          ...mockPaper,
          examFormat: fmtId,
          calculatorEnabled: calculatorAllowed,
        });
      }
    } catch (err: any) {
      soundFx.playIncorrect();
      setErrorMsg(
        err?.message || `Unable to generate live ${spec.shortName} mock exam right now.`
      );
    } finally {
      setIsGeneratingExam(false);
      setGenerationStatus('');
    }
  };

  const handleGenerateCustomAiExam = async () => {
    soundFx.playClick();
    setErrorMsg(null);

    const effectiveTopic =
      subjectTopic.trim() ||
      activeSpec.sampleTopics[0] ||
      `${activeSpec.fullName} Comprehensive Examination`;

    let questionTypesToGenerate: QuestionType[] = activeSpec.defaultQuestionTypes;
    if (paperSectionMode === 'objective_only' || selectedFormatId === 'jamb') {
      questionTypesToGenerate = ['multiple_choice'];
    } else if (paperSectionMode === 'theory_only') {
      questionTypesToGenerate = ['open_explanation', 'fill_in_blank'];
    }

    const sectionInstruction =
      paperSectionMode === 'objective_only'
        ? 'Generate 100% Paper 1 Objective 4-option Multiple Choice questions (Options A–D).'
        : paperSectionMode === 'theory_only'
        ? 'Generate Paper 2 Structured Theory, Fill-in-the-Blank, and Free-Response questions with explicit mark-scheme rubrics.'
        : `Combine sections according to ${activeSpec.paperStructure}.`;

    const fullExamDirective = [
      `[OFFICIAL EXAMINATION BOARD BLUEPRINT — ${activeSpec.fullName.toUpperCase()}]`,
      activeSpec.aiBlueprintDirective,
      sectionInstruction,
      `Official Grading Scale: ${activeSpec.gradingScaleLabel}.`,
      customSyllabusNotes.trim()
        ? `Additional Candidate Syllabus / Past-Paper Focus: ${customSyllabusNotes.trim()}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    setIsGeneratingExam(true);
    setGenerationStatus(`Structuring ${activeSpec.shortName} Examination Blueprint...`);

    const t1 = setTimeout(() => {
      setGenerationStatus(
        `Drafting ${questionCount} ${activeSpec.shortName} questions & Chief Examiner mark scheme...`
      );
    }, 1500);

    try {
      const response = await apiFetch('/api/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          inputText: `${activeSpec.fullName} — ${effectiveTopic}`,
          persona,
          questionTypes: questionTypesToGenerate,
          difficulty,
          questionCount,
          customInstructions: fullExamDirective,
          promptStyle: 'Exam Cram & High-Yield',
          intelligenceScope: 'exam_olympiad_rigor',
        }),
      });

      clearTimeout(t1);
      const data = await response.json();

      if (!response.ok || !data.success || !data.quiz) {
        throw new Error(data.error || 'Could not generate AI exam paper.');
      }

      onUpdateAssessmentConfig({
        mode: 'exam',
        examFormat: selectedFormatId,
        timeLimitMinutes,
        passingScorePercent: activeSpec.defaultPassingScore,
        feedbackTiming,
        allowHints: feedbackTiming === 'instant',
        calculatorEnabled: calculatorAllowed,
      });

      soundFx.playComplete();
      launchQuiz({
        ...data.quiz,
        quiz_title: `${activeSpec.shortName}: ${effectiveTopic}`,
        examFormat: selectedFormatId,
        calculatorEnabled: calculatorAllowed,
      });
    } catch (err: unknown) {
      clearTimeout(t1);
      const error = err as Error;
      soundFx.playIncorrect();
      setErrorMsg(
        error.message || 'Unable to generate custom AI exam right now. Please check your connection and retry.'
      );
    } finally {
      setIsGeneratingExam(false);
      setGenerationStatus('');
    }
  };

  const [examRegionFilter, setExamRegionFilter] = useState<string>('All Regions');
  const filteredExamFormats = EXAM_FORMAT_CATALOG.filter((fmt) =>
    examRegionFilter === 'All Regions' ? true : fmt.worldRegion === examRegionFilter
  );

  // Sample grade preview for the selected board
  const sampleDistinction = evaluateExamBoardGrade(selectedFormatId, 82);
  const sampleCredit = evaluateExamBoardGrade(selectedFormatId, 62);

  return (
    <div className="w-full max-w-7xl mx-auto py-1 sm:py-2 space-y-5 pb-12 animate-in fade-in duration-300 overflow-x-hidden">
      {/* 1. HERO BANNER: OFFICIAL EXAM MODE & CBT SIMULATOR */}
      <div className="rounded-2xl p-5 sm:p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-slate-900 dark:text-white relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 dark:text-indigo-200">
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 uppercase tracking-wider text-[11px] font-extrabold">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Exam Mode Center</span>
              </span>
              <span className="text-slate-300 dark:text-white/30">·</span>
              <span>19 Countries &amp; Examination Boards</span>
            </div>

            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight leading-tight text-slate-900 dark:text-white text-balance">
              Standardized Examination Simulator &amp; Past-Paper Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-indigo-100/90 leading-relaxed font-medium">
              Practice under authentic examination board conditions across 19 national &amp; international boards with official command words, Paper 1 Objective &amp; Paper 2 Theory structures, and board grading scales ({activeSpec.gradingScaleLabel}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isGeneratingExam}
              onClick={() => handleLaunchInstantMock(selectedFormatId)}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>
                {isGeneratingExam
                  ? generationStatus || `Generating ${activeSpec.shortName}...`
                  : `Generate ${activeSpec.shortName} Exam`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {launchNotes && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  launchNotes(
                    subjectTopic || activeSpec.sampleTopics[0] || activeSpec.fullName,
                    selectedFormatId
                  );
                }}
                className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-white border border-slate-300 dark:border-white/20 font-bold text-xs sm:text-sm cursor-pointer flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <FileText className="w-4 h-4 text-sky-600 dark:text-cyan-300" />
                <span>Exam Notes</span>
              </button>
            )}

            {onOpenPastPapersHub && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenPastPapersHub(selectedFormatId);
                }}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                <span>Past Papers</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. STANDARDIZED EXAM FORMAT SELECTOR GRID (19 Global Countries & Tests) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>1. Select Your Country &amp; Examination Board ({filteredExamFormats.length} Boards)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Filter by world region or pick any national/international board below to configure official paper structure and grading
            </p>
          </div>
          <span className="text-xs font-black px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 self-start sm:self-center inline-flex items-center gap-1.5">
            <QuizMeIcon name={activeSpec.badgeEmoji} className="w-3.5 h-3.5 shrink-0" />
            <span>Active Board: {activeSpec.fullName}</span>
          </span>
        </div>

        {/* World Region Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 pb-1">
          {[
            { id: 'All Regions', icon: 'globe', label: 'All 19 Countries & Boards' },
            { id: 'West & East Africa', icon: 'compass', label: 'Africa (WAEC, JAMB, NECO, KCSE, Matric)' },
            { id: 'United Kingdom & Europe', icon: 'institution', label: 'UK & Europe (GCSE, A-Level, Abitur, Bac)' },
            { id: 'North & South America', icon: 'graduation', label: 'Americas (SAT, AP/IB, ENEM Brazil)' },
            { id: 'Asia & Oceania', icon: 'target', label: 'Asia & Oceania (JEE/NEET, Gaokao, ATAR)' },
            { id: 'Global / International', icon: 'book', label: 'Cambridge IGCSE, Checkpoint & IELTS/TOEFL' },
          ].map((reg) => (
            <button
              key={reg.id}
              type="button"
              onClick={() => {
                soundFx.playSelect();
                setExamRegionFilter(reg.id);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                examRegionFilter === reg.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
              }`}
            >
              <QuizMeIcon name={reg.icon} className="w-3.5 h-3.5 shrink-0" />
              <span>{reg.label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {filteredExamFormats.map((fmt) => {
            const isSelected = selectedFormatId === fmt.id;
            return (
              <div
                key={fmt.id}
                onClick={() => handleSelectFormat(fmt.id)}
                className={`rounded-xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-indigo-500 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-2xs'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-amber-300 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                      <QuizMeIcon name={fmt.badgeEmoji} className="w-4 h-4" />
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border truncate max-w-[130px] ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {fmt.countryName}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {fmt.shortName}
                    </h3>
                    <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5 line-clamp-1">
                      {fmt.paperStructure}
                    </p>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                    {fmt.description}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <span className="truncate">{fmt.gradingScaleLabel}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isGeneratingExam}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectFormat(fmt.id);
                        handleLaunchInstantMock(fmt.id);
                      }}
                      className="flex-1 py-2 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                    >
                      <Zap className="w-3 h-3 text-amber-300" />
                      <span>{isGeneratingExam && selectedFormatId === fmt.id ? 'Generating...' : 'Live Mock'}</span>
                    </button>

                    {onOpenWorksheet && (
                      <button
                        type="button"
                        disabled={isGeneratingExam}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectFormat(fmt.id);
                          handleLaunchInstantMock(fmt.id, true);
                        }}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400 disabled:opacity-50 cursor-pointer transition-colors"
                        title={`Generate printable ${fmt.shortName} exam paper & mark scheme`}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. ACTIVE EXAM BLUEPRINT & AI PAPER GENERATOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Cols: Custom AI Exam Builder for Selected Format */}
        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                <span className="inline-flex items-center gap-1.5">
                  <QuizMeIcon name={activeSpec.badgeEmoji} className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeSpec.shortName}</span>
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {activeSpec.gradingScaleLabel}
                </span>
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                2. Configure &amp; Generate Your {activeSpec.shortName} Examination Paper
              </h3>
            </div>

            {/* Proctored Deferred vs Guided Instant Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start">
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setFeedbackTiming('deferred');
                  onUpdateAssessmentConfig({ mode: 'exam', feedbackTiming: 'deferred' });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  feedbackTiming === 'deferred'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Strict Exam
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setFeedbackTiming('instant');
                  onUpdateAssessmentConfig({ mode: 'exam', feedbackTiming: 'instant' });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  feedbackTiming === 'instant'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Guided Scheme
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="p-1 text-amber-700 hover:text-amber-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Subject / Syllabus Topic Input */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Examination Subject &amp; Syllabus Topic
            </label>
            <input
              type="text"
              value={subjectTopic}
              onChange={(e) => setSubjectTopic(e.target.value)}
              placeholder={`e.g., ${activeSpec.sampleTopics[0]}`}
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />

            {/* Quick Syllabus Topic Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-slate-400 mr-1">
                Syllabus starters:
              </span>
              {activeSpec.sampleTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => {
                    soundFx.playSelect();
                    setSubjectTopic(topic);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    subjectTopic === topic
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  <QuizMeIcon name={activeSpec.badgeEmoji} className="w-3 h-3 shrink-0" />
                  <span>{topic}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Paper Structure & Question Count / Timer Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Paper Section Structure */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Paper Section Format
              </label>
              <select
                value={paperSectionMode}
                onChange={(e) => {
                  soundFx.playSelect();
                  setPaperSectionMode(
                    e.target.value as 'combined' | 'objective_only' | 'theory_only'
                  );
                }}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="combined">Full Combined Paper (Obj + Theory)</option>
                <option value="objective_only">Paper 1: 100% Objective (MCQ A–D)</option>
                <option value="theory_only">Paper 2: Structured Theory &amp; Essay</option>
              </select>
            </div>

            {/* Number of Questions */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Number of Questions
              </label>
              <div className="flex items-center gap-1">
                {[5, 10, 15, 25, 50].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setQuestionCount(cnt);
                    }}
                    className={`flex-1 py-2 rounded-xl text-xs font-extrabold border cursor-pointer tabular-nums transition-colors ${
                      questionCount === cnt
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            {/* Exam Duration Timer */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Time Limit (Minutes)
              </label>
              <div className="flex items-center gap-1">
                {[0, 10, 15, 20, 30, 45].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setTimeLimitMinutes(mins);
                    }}
                    className={`flex-1 py-2 rounded-xl text-xs font-extrabold border cursor-pointer tabular-nums transition-colors ${
                      timeLimitMinutes === mins
                        ? 'bg-amber-400 text-slate-950 border-amber-500'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {mins === 0 ? '∞' : `${mins}m`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Optional Custom Syllabus Notes / Past Question Text */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Optional Study Notes, Syllabus Excerpt, or Past-Question Focus
            </label>
            <textarea
              rows={2}
              value={customSyllabusNotes}
              onChange={(e) => setCustomSyllabusNotes(e.target.value)}
              placeholder="Paste specific textbook notes, syllabus objectives, or areas you want the AI Chief Examiner to test..."
              className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <button
              type="button"
              disabled={isGeneratingExam}
              onClick={handleGenerateCustomAiExam}
              className="flex-1 py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm sm:text-base shadow-sm cursor-pointer flex items-center justify-center gap-2.5 disabled:opacity-50 transition-colors"
            >
              {isGeneratingExam ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>{generationStatus || `Building ${activeSpec.shortName} Paper...`}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 text-amber-200" />
                  <span>
                    Generate Custom AI {activeSpec.shortName} Exam ({questionCount} Qs)
                  </span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isGeneratingExam}
              onClick={() => handleLaunchInstantMock(selectedFormatId)}
              className="py-3.5 px-5 rounded-2xl bg-amber-300 hover:bg-amber-200 disabled:opacity-60 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <Zap className="w-4 h-4" />
              <span>{isGeneratingExam ? `Generating ${activeSpec.shortName}...` : `Generate Live ${activeSpec.shortName} Mock`}</span>
            </button>
          </div>
        </div>

        {/* Right 4 Cols: Selected Board Specification & Grading Scale Card */}
        <div className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-6 space-y-4 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/15">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-amber-300 border border-indigo-200 dark:border-indigo-800/60 flex items-center justify-center shrink-0">
                <QuizMeIcon name={activeSpec.badgeEmoji} className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  OFFICIAL BOARD SPECIFICATION
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">{activeSpec.fullName}</h3>
              </div>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/10 border border-slate-200 dark:border-white/10 space-y-1">
              <div className="text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-300">
                Paper Structure
              </div>
              <div className="font-bold text-slate-900 dark:text-white">{activeSpec.paperStructure}</div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/10 border border-slate-200 dark:border-white/10 space-y-1">
              <div className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">
                Grading Scale &amp; Score Conversion
              </div>
              <div className="font-bold text-slate-900 dark:text-white">{activeSpec.gradingScaleLabel}</div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/30">
                  <div className="text-[10px] text-emerald-800 dark:text-emerald-200 font-bold">82% Score →</div>
                  <div className="text-xs font-black text-emerald-900 dark:text-emerald-300">
                    {sampleDistinction.gradeBadge}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/20 border border-amber-200 dark:border-amber-400/30">
                  <div className="text-[10px] text-amber-800 dark:text-amber-200 font-bold">62% Score →</div>
                  <div className="text-xs font-black text-amber-900 dark:text-amber-300">
                    {sampleCredit.gradeBadge}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-white/10 border border-slate-200 dark:border-white/10 space-y-1">
              <div className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-300">
                Examiner Blueprint Directive
              </div>
              <p className="text-slate-700 dark:text-indigo-100 leading-relaxed text-[11px]">
                {activeSpec.aiBlueprintDirective}
              </p>
            </div>
          </div>

          {onOpenNotesGeneratorForExam && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onOpenNotesGeneratorForExam(
                  subjectTopic || activeSpec.sampleTopics[0] || activeSpec.fullName,
                  selectedFormatId
                );
              }}
              className="w-full py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <FileText className="w-4 h-4 text-amber-300" />
              <span>Generate {activeSpec.shortName} Study Notes</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
