import React, { useState, useEffect } from 'react';
import {
  X,
  Monitor,
  FileCheck2,
  Clock,
  AlertTriangle,
  Briefcase,
  Printer,
  CheckCircle2,
  Circle,
  Sparkles,
  ShieldCheck,
  QrCode,
  Download,
} from 'lucide-react';
import { soundFx } from '../../utils/audio';
import { ExamSimTab, CandidateSlipData } from '../../types/extendedSuperpowers';
import { EXAM_PACKING_LIST } from '../../data/extendedExaminationData';
import { apiFetch } from '../../lib/apiClient';
import { MathText } from '../ui/MathText';

interface ExamSimulationSuiteModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: ExamSimTab;
  studentName?: string;
}

const OFFLINE_CBT_PRACTICE_PACK: Array<{ q: string; a: string; b: string; c: string; d: string; key: string }> = [
  { q: 'Which organelle is responsible for oxidative phosphorylation and ATP synthesis in eukaryotic cells?', a: 'Golgi apparatus', b: 'Mitochondrion', c: 'Lysosome', d: 'Smooth endoplasmic reticulum', key: 'B' },
  { q: 'If 3x - 7 = 14, what is the value of 2x + 5?', a: '14', b: '17', c: '19', d: '21', key: 'C' },
  { q: 'Which SI unit is equivalent to one joule per coulomb (J/C)?', a: 'Ampere', b: 'Ohm', c: 'Volt', d: 'Watt', key: 'C' },
  { q: 'In the sentence "Neither the teacher nor the students ____ ready," which verb agrees correctly?', a: 'was', b: 'is', c: 'were', d: 'has been', key: 'C' },
  { q: 'What is the oxidation state of sulfur in sulfuric acid (H2SO4)?', a: '+2', b: '+4', c: '+6', d: '-2', key: 'C' },
  { q: 'A body starts from rest and accelerates uniformly at 4 m/s^2 for 5 s. What distance does it cover?', a: '20 m', b: '40 m', c: '50 m', d: '100 m', key: 'C' },
  { q: 'Choose the option nearest in meaning to "ephemeral":', a: 'Everlasting', b: 'Short-lived', c: 'Transparent', d: 'Magnificent', key: 'B' },
  { q: 'Which gas turns limewater milky by forming insoluble calcium carbonate?', a: 'Nitrogen dioxide', b: 'Carbon dioxide', c: 'Sulfur dioxide', d: 'Ammonia', key: 'B' },
  { q: 'What is the derivative of f(x) = 4x^3 - 5x + 9 with respect to x?', a: '12x^2 - 5', b: '12x^3 - 5', c: '4x^2 - 5', d: '12x^2 + 9', key: 'A' },
  { q: 'Which blood vessel carries oxygenated blood from the lungs directly back to the left atrium?', a: 'Pulmonary artery', b: 'Aorta', c: 'Pulmonary vein', d: 'Superior vena cava', key: 'C' },
];

export const ExamSimulationSuiteModal: React.FC<ExamSimulationSuiteModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'jamb_cbt',
  studentName = 'Scholar Candidate',
}) => {
  const [activeTab, setActiveTab] = useState<ExamSimTab>(initialTab);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // JAMB 8-Key Simulator State
  const [cbtSubject, setCbtSubject] = useState<string>('Use of English, Mathematics, Physics & Chemistry');
  const [cbtQuestions, setCbtQuestions] = useState<Array<{ q: string; a: string; b: string; c: string; d: string; key: string }>>([]);
  const [isGeneratingCbt, setIsGeneratingCbt] = useState<boolean>(false);
  const [cbtError, setCbtError] = useState<string | null>(null);
  const [jambQuestionIndex, setJambQuestionIndex] = useState<number>(0);
  const [jambAnswers, setJambAnswers] = useState<Record<number, string>>({});
  const [jambSubmitted, setJambSubmitted] = useState<boolean>(false);
  const [jambTimeRemaining, setJambTimeRemaining] = useState<number>(1800); // 30 mins

  // Candidate Seat Slip State (starts empty for real user input)
  const [slipData, setSlipData] = useState<CandidateSlipData>({
    candidateName: studentName === 'Scholar Candidate' ? '' : studentName,
    registrationNumber: '',
    centerNumber: '',
    centerName: '',
    examinationBoard: '',
    sessionYear: new Date().getFullYear().toString(),
    subjects: [],
  });
  const [newSubjectRow, setNewSubjectRow] = useState({ name: '', date: '', time: '', paper: 'CBT Paper 1' });

  // Time Budget Advisor State
  const [totalExamMinutes, setTotalExamMinutes] = useState<number>(120);
  const [totalExamQuestions, setTotalExamQuestions] = useState<number>(50);
  const [readingTimeMinutes, setReadingTimeMinutes] = useState<number>(10);
  const [reviewBufferMinutes, setReviewBufferMinutes] = useState<number>(15);

  // Packing Checklist State (starts unchecked)
  const [packingChecked, setPackingChecked] = useState<Record<string, boolean>>({});

  // Negative Marking Simulator State
  const [questionsAnswered, setQuestionsAnswered] = useState<number>(40);
  const [confidenceLevel, setConfidenceLevel] = useState<number>(60);
  const [penaltyPerWrong, setPenaltyPerWrong] = useState<number>(0.25);

  const handleGenerateLiveCbtQuestions = async () => {
    soundFx.playClick();
    setIsGeneratingCbt(true);
    setCbtError(null);
    setJambSubmitted(false);
    setJambAnswers({});
    setJambQuestionIndex(0);
    setJambTimeRemaining(1800);
    try {
      const res = await apiFetch('/api/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          inputText: `JAMB UTME Computer Based Test (CBT) practice exam covering: ${cbtSubject.trim() || 'Use of English, Mathematics, Physics & Chemistry'}`,
          questionCount: 10,
          questionTypes: ['multiple_choice'],
          difficulty: 'Intermediate',
          persona: 'Student',
          intelligenceScope: 'exam_olympiad_rigor',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !Array.isArray(data?.quiz?.questions) || data.quiz.questions.length === 0) {
        throw new Error(data?.error || 'Could not generate live CBT questions right now.');
      }
      const mapped = data.quiz.questions.slice(0, 10).map((item: any) => {
        const opts: string[] = Array.isArray(item.options) && item.options.length >= 4 ? item.options.slice(0, 4) : [item.correct_answer || 'Option A', 'Option B', 'Option C', 'Option D'];
        const correctIdx = opts.findIndex((o) => o.trim().toLowerCase() === String(item.correct_answer || '').trim().toLowerCase());
        const keyLetter = ['A', 'B', 'C', 'D'][correctIdx >= 0 ? correctIdx : 0];
        return {
          q: item.question,
          a: opts[0],
          b: opts[1],
          c: opts[2],
          d: opts[3],
          key: keyLetter,
        };
      });
      setCbtQuestions(mapped);
      soundFx.playComplete();
    } catch (err: any) {
      setCbtError(err?.message || 'Unable to generate CBT questions. Please check your connection and try again.');
    } finally {
      setIsGeneratingCbt(false);
    }
  };

  const handleLoadOfflineCbtPack = () => {
    soundFx.playComplete();
    setCbtError(null);
    setJambSubmitted(false);
    setJambAnswers({});
    setJambQuestionIndex(0);
    setJambTimeRemaining(1800);
    setCbtQuestions(OFFLINE_CBT_PRACTICE_PACK);
  };

  const handleRetakeCbt = () => {
    soundFx.playSelect();
    setJambSubmitted(false);
    setJambAnswers({});
    setJambQuestionIndex(0);
    setJambTimeRemaining(1800);
  };

  // Real countdown timer when live CBT session is active
  useEffect(() => {
    if (!isOpen || activeTab !== 'jamb_cbt' || cbtQuestions.length === 0 || jambSubmitted) return;
    const timer = setInterval(() => {
      setJambTimeRemaining((prev) => {
        if (prev <= 1) {
          setJambSubmitted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, activeTab, cbtQuestions.length, jambSubmitted]);

  // 8-Key Keyboard listener for JAMB CBT
  useEffect(() => {
    if (!isOpen || activeTab !== 'jamb_cbt' || cbtQuestions.length === 0) return;

    const handleJambKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;

      const key = e.key.toUpperCase();
      if (['A', 'B', 'C', 'D'].includes(key)) {
        if (jambSubmitted) return;
        e.preventDefault();
        soundFx.playClick();
        setJambAnswers((prev) => ({ ...prev, [jambQuestionIndex]: key }));
      } else if (key === 'N') {
        e.preventDefault();
        soundFx.playClick();
        setJambQuestionIndex((prev) => Math.min(cbtQuestions.length - 1, prev + 1));
      } else if (key === 'P') {
        e.preventDefault();
        soundFx.playClick();
        setJambQuestionIndex((prev) => Math.max(0, prev - 1));
      } else if (key === 'R') {
        if (jambSubmitted) return;
        e.preventDefault();
        soundFx.playClick();
        setJambAnswers((prev) => {
          const updated = { ...prev };
          delete updated[jambQuestionIndex];
          return updated;
        });
      } else if (key === 'S') {
        if (jambSubmitted) return;
        e.preventDefault();
        soundFx.playComplete();
        setJambSubmitted(true);
      }
    };

    window.addEventListener('keydown', handleJambKey);
    return () => window.removeEventListener('keydown', handleJambKey);
  }, [isOpen, activeTab, jambQuestionIndex, cbtQuestions.length, jambSubmitted]);

  if (!isOpen) return null;

  const activeCbtQuestion = cbtQuestions[jambQuestionIndex];
  const jambScoreCount = cbtQuestions.reduce((acc, q, idx) => acc + (jambAnswers[idx] === q.key ? 1 : 0), 0);
  const jambMins = Math.floor(jambTimeRemaining / 60).toString().padStart(2, '0');
  const jambSecs = (jambTimeRemaining % 60).toString().padStart(2, '0');

  // Time Budget calculations
  const totalBufferMinutes = readingTimeMinutes + reviewBufferMinutes;
  const rawNetMinutes = totalExamMinutes - totalBufferMinutes;
  const buffersExceedTotal = rawNetMinutes <= 0;
  const netSolvingMinutes = Math.max(1, rawNetMinutes);
  const secondsPerQuestion = Math.round((netSolvingMinutes * 60) / (totalExamQuestions || 1));

  // Negative Marking expected score
  const correctCount = Math.round((questionsAnswered * confidenceLevel) / 100);
  const wrongCount = questionsAnswered - correctCount;
  const expectedRawScore = (correctCount * 1 - wrongCount * penaltyPerWrong).toFixed(2);
  const randomGuessEV = (questionsAnswered * (0.25 * 1 - 0.75 * penaltyPerWrong)).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/20 shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-editorial text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                Examination Simulation &amp; Hall Pass Suite
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                8-Key Computer Based Testing · Candidate Docket Generator · Time Budgeting · Equipment Checklist
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 bg-slate-100/60 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 overflow-x-auto text-xs font-semibold">
          {[
            { id: 'jamb_cbt' as ExamSimTab, label: 'JAMB 8-Key CBT Simulator', icon: Monitor },
            { id: 'seat_slip' as ExamSimTab, label: 'Candidate Seat Slip / Docket', icon: FileCheck2 },
            { id: 'time_budget' as ExamSimTab, label: 'Exam Time Budgeting Advisor', icon: Clock },
            { id: 'guessing_penalty' as ExamSimTab, label: 'Negative Marking Risk Simulator', icon: AlertTriangle },
            { id: 'packing_checklist' as ExamSimTab, label: 'Exam Day Packing Checklist', icon: Briefcase },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setActiveTab(tab.id);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 shadow-2xs font-bold border border-slate-200/80 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Stage Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* TAB 1: JAMB 8-KEY CBT */}
          {activeTab === 'jamb_cbt' && (
            <div className="space-y-5">
              {/* CBT Topbar Banner */}
              <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs font-mono border border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="font-bold">JAMB UTME CBT ONLINE SYSTEM</span>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span>Candidate: <strong>{slipData.candidateName || studentName}</strong></span>
                  <span className="text-amber-400 font-bold">Time Left: {jambMins}:{jambSecs}</span>
                </div>
              </div>

              {/* Generate Live AI CBT Set Bar */}
              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  value={cbtSubject}
                  onChange={(e) => setCbtSubject(e.target.value)}
                  placeholder="Enter CBT subject combination (e.g., Physics, Chemistry & Math)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateLiveCbtQuestions}
                    disabled={isGeneratingCbt}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isGeneratingCbt ? 'Generating CBT Set...' : cbtQuestions.length > 0 ? 'Regenerate Live 10-Q Set' : 'Generate Live 10-Q CBT Set'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadOfflineCbtPack}
                    disabled={isGeneratingCbt}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer shrink-0"
                  >
                    Offline 10-Q Pack
                  </button>
                </div>
              </div>

              {cbtError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>{cbtError}</span>
                  <button
                    type="button"
                    onClick={handleLoadOfflineCbtPack}
                    className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold text-[11px] cursor-pointer"
                  >
                    Load Offline Curated 10-Q Practice Pack
                  </button>
                </div>
              )}

              {cbtQuestions.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-3">
                  <Monitor className="w-8 h-8 text-rose-500 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Ready to Start Your 8-Key CBT Practice</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Generate a fresh AI exam set above or load the instant offline curated 10-question mock exam using keys A–D, N, P, R, and S.
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadOfflineCbtPack}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Load Offline Curated 10-Q Practice Pack</span>
                  </button>
                </div>
              ) : (
              /* Question Stage + Palette */
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                {/* Question Area */}
                <div className="lg:col-span-3 p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-rose-600 dark:text-rose-400 font-bold">
                      Question {jambQuestionIndex + 1} of {cbtQuestions.length}
                    </span>
                    <span className="text-slate-500">
                      Answered: {Object.keys(jambAnswers).length} / {cbtQuestions.length}
                    </span>
                  </div>

                  {jambSubmitted && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                      <span>CBT Submitted! Final Score: {jambScoreCount} / {cbtQuestions.length} ({Math.round((jambScoreCount / Math.max(1, cbtQuestions.length)) * 100)}%)</span>
                      <div className="flex items-center gap-2">
                        <span>Correct Answer: [{activeCbtQuestion?.key}]</span>
                        <button
                          type="button"
                          onClick={handleRetakeCbt}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                        >
                          Retake CBT
                        </button>
                      </div>
                    </div>
                  )}

                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                    <MathText text={activeCbtQuestion?.q} />
                  </h3>

                  {/* Options A, B, C, D */}
                  <div className="space-y-2 pt-2">
                    {[
                      { key: 'A', text: activeCbtQuestion?.a },
                      { key: 'B', text: activeCbtQuestion?.b },
                      { key: 'C', text: activeCbtQuestion?.c },
                      { key: 'D', text: activeCbtQuestion?.d },
                    ].map((opt) => {
                      const isSelected = jambAnswers[jambQuestionIndex] === opt.key;
                      const isCorrectKey = activeCbtQuestion?.key === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={jambSubmitted}
                          onClick={() => {
                            if (jambSubmitted) return;
                            soundFx.playClick();
                            setJambAnswers((prev) => ({ ...prev, [jambQuestionIndex]: opt.key }));
                          }}
                          className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ${
                            jambSubmitted ? 'cursor-default' : 'cursor-pointer'
                          } ${
                            jambSubmitted
                              ? isCorrectKey
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold'
                                : isSelected
                                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-900 dark:text-rose-200 font-semibold'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 opacity-75'
                              : isSelected
                              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-900 dark:text-rose-200 font-semibold ring-2 ring-rose-500/20'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs font-mono shrink-0 ${
                                jambSubmitted && isCorrectKey
                                  ? 'bg-emerald-600 text-white'
                                  : isSelected
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {opt.key}
                            </span>
                            <span className="text-xs"><MathText text={opt.text} /></span>
                          </div>
                          {jambSubmitted && isCorrectKey && (
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-600 text-white font-bold">Correct</span>
                          )}
                          {jambSubmitted && isSelected && !isCorrectKey && (
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-rose-600 text-white font-bold">Your Pick</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {jambSubmitted && (
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Full Question Review</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto text-[11px]">
                        {cbtQuestions.map((q, idx) => {
                          const picked = jambAnswers[idx];
                          const isRight = picked === q.key;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setJambQuestionIndex(idx)}
                              className={`p-2 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                                isRight
                                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                                  : 'border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
                              }`}
                            >
                              <span className="font-mono font-bold">Q{idx + 1}: {picked || '—'} / Key {q.key}</span>
                              <span>{isRight ? '✓' : '✕'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 8-KEY VIRTUAL KEYPAD (A, B, C, D, N, P, R, S) */}
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] font-mono text-slate-400 mb-2 uppercase font-bold text-center">
                      Official JAMB 8-Key Physical Keypad (Type on Keyboard or Click Below)
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                      {['A', 'B', 'C', 'D'].map((key) => (
                        <button
                          key={key}
                          type="button"
                          disabled={jambSubmitted}
                          onClick={() => {
                            if (jambSubmitted) return;
                            soundFx.playClick();
                            setJambAnswers((prev) => ({ ...prev, [jambQuestionIndex]: key }));
                          }}
                          className={`py-2.5 rounded-xl font-mono font-black text-sm border shadow-2xs transition-all disabled:opacity-50 ${
                            jambSubmitted ? 'cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            jambAnswers[jambQuestionIndex] === key
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          [{key}]
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setJambQuestionIndex((prev) => Math.max(0, prev - 1));
                        }}
                        className="py-2.5 rounded-xl font-mono font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                      >
                        [P] Prev
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setJambQuestionIndex((prev) => Math.min(cbtQuestions.length - 1, prev + 1));
                        }}
                        className="py-2.5 rounded-xl font-mono font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                      >
                        [N] Next
                      </button>

                      <button
                        type="button"
                        disabled={jambSubmitted}
                        onClick={() => {
                          if (jambSubmitted) return;
                          soundFx.playClick();
                          setJambAnswers((prev) => {
                            const updated = { ...prev };
                            delete updated[jambQuestionIndex];
                            return updated;
                          });
                        }}
                        className="py-2.5 rounded-xl font-mono font-bold text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        [R] Reverse
                      </button>

                      <button
                        type="button"
                        disabled={jambSubmitted}
                        onClick={() => {
                          if (jambSubmitted) return;
                          soundFx.playComplete();
                          setJambSubmitted(true);
                        }}
                        className="py-2.5 rounded-xl font-mono font-bold text-xs bg-emerald-600 text-white border border-emerald-600 hover:bg-emerald-500 disabled:opacity-50 shadow-xs cursor-pointer"
                      >
                        [S] Submit
                      </button>
                    </div>
                  </div>
                </div>

                {/* Question Palette Grid */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="font-bold text-xs text-slate-900 dark:text-white">Question Palette</div>
                  <div className="grid grid-cols-5 gap-2">
                    {cbtQuestions.map((q, idx) => {
                      const isAnswered = !!jambAnswers[idx];
                      const isRight = jambSubmitted && jambAnswers[idx] === q.key;
                      const isWrong = jambSubmitted && jambAnswers[idx] !== q.key;
                      const isCurrent = jambQuestionIndex === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setJambQuestionIndex(idx);
                          }}
                          className={`w-full aspect-square rounded-xl text-xs font-mono font-bold transition-all cursor-pointer flex items-center justify-center ${
                            isCurrent
                              ? 'bg-rose-600 text-white ring-2 ring-rose-600/40'
                              : isRight
                              ? 'bg-emerald-600 text-white'
                              : isWrong
                              ? 'bg-rose-500 text-white'
                              : isAnswered
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] space-y-1.5 text-slate-500">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-md bg-emerald-600" />
                      <span>Answered ({Object.keys(jambAnswers).length})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-md bg-white dark:bg-slate-800 border border-slate-300" />
                      <span>Unattempted ({cbtQuestions.length - Object.keys(jambAnswers).length})</span>
                    </div>
                  </div>
                </div>
              </div>
              )}
            </div>
          )}

          {/* TAB 2: CANDIDATE SEAT SLIP / DOCKET */}
          {activeTab === 'seat_slip' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Examination Seat Slip &amp; Admission Pass Organizer
                  </h3>
                  <p className="text-xs text-slate-500">Enter your real examination details and schedule below to print a personal hall checklist docket</p>
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Docket</span>
                </button>
              </div>

              {/* Editable Docket Form */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  value={slipData.candidateName}
                  onChange={(e) => setSlipData((prev) => ({ ...prev, candidateName: e.target.value }))}
                  placeholder="Candidate Full Name"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={slipData.examinationBoard}
                  onChange={(e) => setSlipData((prev) => ({ ...prev, examinationBoard: e.target.value }))}
                  placeholder="Examination Board (e.g., WAEC, JAMB, IGCSE)"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={slipData.registrationNumber}
                  onChange={(e) => setSlipData((prev) => ({ ...prev, registrationNumber: e.target.value }))}
                  placeholder="Registration Number"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={slipData.centerName}
                  onChange={(e) => setSlipData((prev) => ({ ...prev, centerName: e.target.value }))}
                  placeholder="Examination Center Name"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={slipData.centerNumber}
                  onChange={(e) => setSlipData((prev) => ({ ...prev, centerNumber: e.target.value }))}
                  placeholder="Center Code / Number"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
                <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <input
                    type="text"
                    value={newSubjectRow.name}
                    onChange={(e) => setNewSubjectRow((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Subject Name (e.g., Physics)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newSubjectRow.date}
                    onChange={(e) => setNewSubjectRow((p) => ({ ...p, date: e.target.value }))}
                    placeholder="Exam Date (e.g., May 12)"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newSubjectRow.time}
                    onChange={(e) => setNewSubjectRow((p) => ({ ...p, time: e.target.value }))}
                    placeholder="Time (e.g., 9:00 AM)"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newSubjectRow.paper}
                      onChange={(e) => setNewSubjectRow((p) => ({ ...p, paper: e.target.value }))}
                      placeholder="Paper (e.g., Paper 1)"
                      className="w-full min-w-0 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSubjectRow.name.trim()) return;
                        soundFx.playClick();
                        setSlipData((prev) => ({
                          ...prev,
                          subjects: [
                            ...prev.subjects,
                            {
                              code: `SUBJ-${prev.subjects.length + 1}`,
                              name: newSubjectRow.name.trim(),
                              date: newSubjectRow.date.trim() || 'TBD',
                              time: newSubjectRow.time.trim() || 'TBD',
                              paper: newSubjectRow.paper.trim() || 'CBT Paper 1',
                            },
                          ],
                        }));
                        setNewSubjectRow({ name: '', date: '', time: '', paper: 'CBT Paper 1' });
                      }}
                      className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer shrink-0"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Admission Pass Document */}
              <div className="p-6 rounded-2xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5 max-w-2xl mx-auto">
                <div className="flex items-start justify-between border-b border-slate-900 dark:border-slate-700 pb-4">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-rose-600 dark:text-rose-400 font-black">
                      CANDIDATE SCHEDULE DOCKET
                    </span>
                    <h2 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                      {slipData.examinationBoard || 'Enter Examination Board Above'}
                    </h2>
                    <div className="text-xs font-mono text-slate-500">{slipData.sessionYear}</div>
                  </div>
                  <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl border">
                    <QrCode className="w-10 h-10 text-slate-900 dark:text-white" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs font-mono">
                  <div>
                    <div className="text-slate-400 text-[10px]">CANDIDATE FULL NAME</div>
                    <div className="font-bold text-slate-900 dark:text-white text-sm mt-0.5">
                      {slipData.candidateName || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">REGISTRATION NUMBER</div>
                    <div className="font-bold text-rose-600 dark:text-rose-400 text-sm mt-0.5">
                      {slipData.registrationNumber || '—'}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-400 text-[10px]">EXAMINATION CENTER</div>
                    <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {slipData.centerName ? `${slipData.centerName}${slipData.centerNumber ? ` (${slipData.centerNumber})` : ''}` : '—'}
                    </div>
                  </div>
                </div>

                {/* Registered Subjects Table */}
                <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto text-xs">
                  <div className="min-w-[460px]">
                    <div className="grid grid-cols-5 bg-slate-100 dark:bg-slate-800 p-2.5 font-bold font-mono text-[11px]">
                      <span>Subject</span>
                      <span>Date</span>
                      <span>Time</span>
                      <span>Paper</span>
                      <span className="text-right">Action</span>
                    </div>
                    {slipData.subjects.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 font-mono text-[11px]">
                        No exam subjects added yet. Use the form above to add your registered papers.
                      </div>
                    ) : (
                      slipData.subjects.map((s, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-5 items-center p-2.5 border-b border-slate-100 dark:border-slate-800 font-mono text-[11px]"
                        >
                          <span className="font-bold text-slate-900 dark:text-white">{s.name}</span>
                          <span className="text-slate-600 dark:text-slate-400">{s.date}</span>
                          <span className="text-slate-600 dark:text-slate-400">{s.time}</span>
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">{s.paper}</span>
                          <div className="text-right">
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.playClick();
                                setSlipData((prev) => ({
                                  ...prev,
                                  subjects: prev.subjects.filter((_, i) => i !== idx),
                                }));
                              }}
                              className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-bold hover:bg-rose-100 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                  <span>Personal Study Planner Copy</span>
                  <span>Quiz Me! Candidate Organizer</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TIME BUDGET ADVISOR */}
          {activeTab === 'time_budget' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Examination Time-Allocation Budgeting Calculator
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-slate-500 block mb-1">Total Exam Time (mins)</label>
                    <input
                      type="number"
                      value={totalExamMinutes}
                      onChange={(e) => setTotalExamMinutes(parseInt(e.target.value, 10) || 60)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 block mb-1">Total Questions</label>
                    <input
                      type="number"
                      value={totalExamQuestions}
                      onChange={(e) => setTotalExamQuestions(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 block mb-1">Reading Buffer (mins)</label>
                    <input
                      type="number"
                      value={readingTimeMinutes}
                      onChange={(e) => setReadingTimeMinutes(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 block mb-1">Final Review Buffer (mins)</label>
                    <input
                      type="number"
                      value={reviewBufferMinutes}
                      onChange={(e) => setReviewBufferMinutes(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-center font-bold"
                    />
                  </div>
                </div>

                {buffersExceedTotal && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Reading + Review buffers ({totalBufferMinutes} mins) meet or exceed your total exam duration ({totalExamMinutes} mins). Reduce buffers or extend exam time.
                    </span>
                  </div>
                )}

                {/* Time Allocation Result */}
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-around text-center text-xs">
                  <div>
                    <div className="text-slate-400 text-[10px] font-mono">Net Solving Window</div>
                    <div className="text-2xl font-black font-mono text-slate-800 dark:text-slate-200 mt-1">
                      {buffersExceedTotal ? '0' : netSolvingMinutes} mins
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-200 dark:border-slate-800" />
                  <div>
                    <div className="text-slate-400 text-[10px] font-mono">Target Time Per Question</div>
                    <div className="text-2xl font-black font-mono text-rose-600 dark:text-rose-400 mt-1">
                      {buffersExceedTotal ? '0m 0s' : `${Math.floor(secondsPerQuestion / 60)}m ${secondsPerQuestion % 60}s`}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                      ({buffersExceedTotal ? 0 : secondsPerQuestion} seconds total)
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: NEGATIVE MARKING SIMULATOR */}
          {activeTab === 'guessing_penalty' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Negative Marking Penalty &amp; Guessing Risk Calculator
                  </h3>
                  <span className="text-xs font-mono text-rose-600 dark:text-rose-400 font-bold">
                    Penalty: -{penaltyPerWrong} pts
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-slate-500 block mb-1">Questions Attempted</label>
                    <input
                      type="number"
                      value={questionsAnswered}
                      onChange={(e) => setQuestionsAnswered(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 block mb-1">Candidate Accuracy Confidence ({confidenceLevel}%)</label>
                    <input
                      type="range"
                      min="25"
                      max="100"
                      value={confidenceLevel}
                      onChange={(e) => setConfidenceLevel(parseInt(e.target.value, 10))}
                      className="w-full cursor-pointer accent-rose-600"
                    />
                  </div>
                  <div>
                    <label className="text-slate-500 block mb-1">Penalty Fraction</label>
                    <select
                      value={penaltyPerWrong}
                      onChange={(e) => setPenaltyPerWrong(parseFloat(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono cursor-pointer"
                    >
                      <option value="0.25">-0.25 (Old SAT / Standard 4-option 1/4 deduction)</option>
                      <option value="0.33">-0.33 (3-option 1/3 deduction)</option>
                      <option value="1.0">-1.0 (Severe JEE/NEET full negative mark)</option>
                      <option value="0.0">0.0 (WAEC / JAMB / Digital SAT — No negative marks)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                    <div className="text-slate-400 text-[10px] font-mono">Net Expected Raw Score</div>
                    <div className="text-3xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-2">
                      {expectedRawScore} / {questionsAnswered}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 font-mono">
                      {correctCount} correct (+{correctCount}) - {wrongCount} wrong (-{(wrongCount * penaltyPerWrong).toFixed(2)})
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                    <div className="text-slate-400 text-[10px] font-mono">Blind Random Guessing EV</div>
                    <div className="text-3xl font-black font-mono text-rose-600 dark:text-rose-400 mt-2">
                      {randomGuessEV}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 font-mono">
                      {penaltyPerWrong === 0 ? 'Always guess! EV is positive.' : 'Do NOT blind guess if you cannot eliminate at least 2 options.'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PACKING CHECKLIST */}
          {activeTab === 'packing_checklist' && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Official Exam Day Equipment &amp; Stationery Checklist
                  </h3>
                  <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
                    {Object.values(packingChecked).filter(Boolean).length} / {EXAM_PACKING_LIST.length} Packed
                  </span>
                </div>

                <div className="space-y-2">
                  {EXAM_PACKING_LIST.map((item) => {
                    const isChecked = !!packingChecked[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setPackingChecked((prev) => ({ ...prev, [item.id]: !isChecked }));
                        }}
                        className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                          isChecked
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/60 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {isChecked ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-400" />
                          )}
                          <span className={`text-xs ${isChecked ? 'line-through opacity-80' : 'font-semibold'}`}>
                            {item.item}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {item.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
