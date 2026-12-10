import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Calculator,
  BookOpen,
  Edit3,
  CheckCircle2,
  Clock,
  HelpCircle,
  Award,
  Search,
  Copy,
  Check,
  RotateCcw,
  Download,
  Trash2,
  Volume2,
  Play,
  Pause,
  SlidersHorizontal,
  ChevronRight,
  ExternalLink,
  Flame,
  FileSpreadsheet,
  AlertTriangle,
} from 'lucide-react';
import { QuizMeIcon } from '../icons/QuizMeIcons';
import { ExamFormatId } from '../../types/quiz';
import {
  FORMULA_BOOKLET_DATA,
  PHYSICAL_CONSTANTS_CATALOG,
  EXAM_COMMAND_WORDS,
  GRADE_BOUNDARY_SYSTEMS,
  UPCOMING_EXAM_SCHEDULES,
} from '../../data/examinationFormulasAndConstants';
import { soundFx } from '../../utils/audio';
import { AdvancedCalculatorPanel } from '../AdvancedCalculatorPanel';

export type ToolboxTab =
  | 'formulas'
  | 'calculator'
  | 'scratchpad'
  | 'omr_sheet'
  | 'grade_boundaries'
  | 'command_words'
  | 'countdowns'
  | 'pomodoro';

interface ExamToolboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: ToolboxTab;
  currentExamFormat?: ExamFormatId;
  onInsertCalculation?: (val: string) => void;
}

export const ExamToolboxModal: React.FC<ExamToolboxModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'formulas',
  currentExamFormat = 'waec',
  onInsertCalculation,
}) => {
  const [activeTab, setActiveTab] = useState<ToolboxTab>(initialTab);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // ==================== 1. FORMULA BOOKLET STATE ====================
  const [formulaSubject, setFormulaSubject] = useState<'all' | 'mathematics' | 'physics' | 'chemistry'>('all');
  const [formulaSearch, setFormulaSearch] = useState('');
  const [copiedFormulaId, setCopiedFormulaId] = useState<string | null>(null);

  const handleCopyFormula = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFormulaId(id);
    soundFx.playClick();
    setTimeout(() => setCopiedFormulaId(null), 2000);
  };

  const filteredFormulas = FORMULA_BOOKLET_DATA.filter((item) => {
    if (formulaSubject !== 'all' && item.category !== formulaSubject) return false;
    if (formulaSearch.trim()) {
      const q = formulaSearch.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.formulaPlain.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q) ||
        item.variables.some((v) => v.meaning.toLowerCase().includes(q) || v.symbol.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // ==================== 2. SCIENTIFIC & GRAPHING CALCULATOR (AdvancedCalculatorPanel) ====================

  // ==================== 3. SCRATCHPAD CANVAS STATE ====================
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [penColor, setPenColor] = useState('#4f46e5');
  const [penSize, setPenSize] = useState(3);
  const [isEraser, setIsEraser] = useState(false);
  const [historySnapshots, setHistorySnapshots] = useState<ImageData[]>([]);

  useEffect(() => {
    if (activeTab !== 'scratchpad') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(300, rect.width) * dpr;
    canvas.height = 420 * dpr;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, Math.max(300, rect.width), 420);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [activeTab]);

  const saveCanvasState = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setHistorySnapshots((prev) => [...prev.slice(-10), snap]);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    saveCanvasState();
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = isEraser ? '#ffffff' : penColor;
    ctx.lineWidth = isEraser ? penSize * 4 : penSize;
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const handleCanvasPointerUp = () => {
    setIsDrawing(false);
  };

  const handleCanvasUndo = () => {
    if (historySnapshots.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const last = historySnapshots[historySnapshots.length - 1];
    ctx.putImageData(last, 0, 0);
    setHistorySnapshots((prev) => prev.slice(0, -1));
    soundFx.playClick();
  };

  const handleCanvasClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    setHistorySnapshots([]);
    soundFx.playClick();
  };

  const handleCanvasDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;
    const exCtx = exportCanvas.getContext('2d');
    if (exCtx) {
      exCtx.fillStyle = '#ffffff';
      exCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
      exCtx.drawImage(canvas, 0, 0);
    }
    const a = document.createElement('a');
    a.href = exportCanvas.toDataURL('image/png');
    a.download = `exam-working-scratchpad-${Date.now()}.png`;
    a.click();
    soundFx.playClick();
  };

  // ==================== 4. OMR BUBBLE SHEET SIMULATOR ====================
  const [omrAnswers, setOmrAnswers] = useState<Record<number, 'A' | 'B' | 'C' | 'D'>>({});
  const [omrAnswerKey] = useState<Record<number, 'A' | 'B' | 'C' | 'D'>>({
    1: 'A', 2: 'C', 3: 'B', 4: 'D', 5: 'A',
    6: 'B', 7: 'C', 8: 'A', 9: 'D', 10: 'C',
    11: 'B', 12: 'A', 13: 'D', 14: 'C', 15: 'B',
    16: 'A', 17: 'C', 18: 'D', 19: 'B', 20: 'A',
  });
  const [omrSubmitted, setOmrSubmitted] = useState(false);

  const handleSelectOmrBubble = (qNum: number, opt: 'A' | 'B' | 'C' | 'D') => {
    if (omrSubmitted) return;
    soundFx.playClick();
    setOmrAnswers((prev) => ({ ...prev, [qNum]: opt }));
  };

  const omrScore = Object.keys(omrAnswers).reduce((acc, k) => {
    const qNum = Number(k);
    return acc + (omrAnswers[qNum] === omrAnswerKey[qNum] ? 1 : 0);
  }, 0);

  // ==================== 5. GRADE BOUNDARY ESTIMATOR ====================
  const [selectedGradeBoard, setSelectedGradeBoard] = useState<ExamFormatId>(currentExamFormat);
  const [userRawScore, setUserRawScore] = useState<number>(76);

  const activeGradeSystem = GRADE_BOUNDARY_SYSTEMS.find((g) => g.boardId === selectedGradeBoard) || GRADE_BOUNDARY_SYSTEMS[0];
  const predictedGrade = activeGradeSystem.boundaries.find(
    (b) => userRawScore >= b.minPercentage && userRawScore <= b.maxPercentage
  ) || activeGradeSystem.boundaries[activeGradeSystem.boundaries.length - 1];

  // ==================== 6. POMODORO TIMER STATE (Single-counter StrictMode safe) ====================
  const [pomoRemainingSecs, setPomoRemainingSecs] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoRoundsCompleted, setPomoRoundsCompleted] = useState(0);

  const pomoMinutes = Math.floor(pomoRemainingSecs / 60);
  const pomoSeconds = pomoRemainingSecs % 60;

  useEffect(() => {
    if (!pomoRunning) return;
    const interval = window.setInterval(() => {
      setPomoRemainingSecs((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [pomoRunning]);

  useEffect(() => {
    if (!pomoRunning || pomoRemainingSecs > 0) return;
    soundFx.playComplete();
    setPomoRunning(false);
    setPomoRoundsCompleted((r) => r + 1);
    setPomoRemainingSecs(25 * 60);
  }, [pomoRunning, pomoRemainingSecs]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                Global Examination Superpowers &amp; Candidate Tools
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Formula Compendiums · Scientific Calculator · Working Scratchpad · OMR Bubble Sheet · Boundary Predictor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation Ribbon */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-1.5 overflow-x-auto scrollbar-none text-xs">
          {[
            { id: 'formulas', label: 'Formula Booklet & Constants', icon: BookOpen },
            { id: 'calculator', label: 'Scientific & Graphing Calc', icon: Calculator },
            { id: 'scratchpad', label: 'Working Scratchpad', icon: Edit3 },
            { id: 'omr_sheet', label: 'OMR Bubble Sheet', icon: FileSpreadsheet },
            { id: 'grade_boundaries', label: 'Grade Predictor', icon: Award },
            { id: 'command_words', label: 'Command Words', icon: HelpCircle },
            { id: 'countdowns', label: 'Exam Countdowns', icon: Clock },
            { id: 'pomodoro', label: 'Pomodoro Focus Clock', icon: Flame },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  setActiveTab(tab.id as ToolboxTab);
                }}
                className={`px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Body per Tab */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* ==================== TAB 1: FORMULA BOOKLET & PHYSICAL CONSTANTS ==================== */}
          {activeTab === 'formulas' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  {[
                    { id: 'all', label: 'All Subjects', icon: null },
                    { id: 'mathematics', label: 'Mathematics', icon: 'math' },
                    { id: 'physics', label: 'Physics', icon: 'bolt' },
                    { id: 'chemistry', label: 'Chemistry', icon: 'flask' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setFormulaSubject(cat.id as any)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                        formulaSubject === cat.id
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {cat.icon && <QuizMeIcon name={cat.icon} className="w-3.5 h-3.5 shrink-0" />}
                      <span>{cat.label}</span>
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={formulaSearch}
                    onChange={(e) => setFormulaSearch(e.target.value)}
                    placeholder="Search formula, variable or rule..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Physical Constants Strip */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2 flex items-center justify-between">
                  <span>Physical &amp; Chemical Constants (Official Reference)</span>
                  <span className="text-[10px] text-slate-400">Standard &amp; WASSCE Approved Values</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-[11px]">
                  {PHYSICAL_CONSTANTS_CATALOG.slice(0, 5).map((c) => (
                    <div key={c.symbol} className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="font-bold text-indigo-600 dark:text-indigo-400">{c.symbol}</div>
                      <div className="font-mono text-slate-900 dark:text-white truncate">{c.value} {c.units}</div>
                      <div className="text-[10px] text-slate-500 truncate">{c.name}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Formulas Cards Grid */}
              {filteredFormulas.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2.5 text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    No formulas matched &ldquo;{formulaSearch}&rdquo;
                  </div>
                  <p className="text-slate-500">
                    Try searching by topic (e.g. &ldquo;quadratic&rdquo;, &ldquo;ohm&rdquo;, &ldquo;gas&rdquo;) or reset filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFormulaSearch('');
                      setFormulaSubject('all');
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-semibold cursor-pointer"
                  >
                    Clear Search &amp; Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredFormulas.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 flex flex-col justify-between shadow-2xs hover:border-indigo-400 transition-all"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            {item.category}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyFormula(item.id, item.formulaPlain)}
                            className="px-2 py-0.5 rounded text-[11px] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                          >
                            {copiedFormulaId === item.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white mt-1">
                          {item.title}
                        </h4>

                        {/* Formula Box */}
                        <div className="p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-900/40 font-mono text-xs sm:text-sm text-indigo-900 dark:text-indigo-200 my-2">
                          {item.formulaPlain}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {item.explanation}
                        </p>

                        {/* Variables list */}
                        <div className="mt-2 text-[11px] text-slate-500 space-y-0.5">
                          {item.variables.map((v) => (
                            <div key={v.symbol} className="truncate">
                              <strong className="text-slate-700 dark:text-slate-300">{v.symbol}:</strong> {v.meaning} {v.unit ? `(${v.unit})` : ''}
                            </div>
                          ))}
                        </div>

                        {item.commonExaminerTrap && (
                          <div className="mt-2.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/40 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            <span><strong>Chief Examiner Trap:</strong> {item.commonExaminerTrap}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 2: SCIENTIFIC & GRAPHING CALCULATOR ==================== */}
          {activeTab === 'calculator' && (
            <div className="max-w-2xl mx-auto">
              <AdvancedCalculatorPanel
                embedded
                skin="solar"
                onInsertValue={
                  onInsertCalculation
                    ? (val) => {
                        onInsertCalculation(val);
                        onClose();
                      }
                    : undefined
                }
              />
            </div>
          )}

          {/* ==================== TAB 3: WORKING SCRATCHPAD ==================== */}
          {activeTab === 'scratchpad' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                {/* Pen Colors */}
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">Color:</span>
                  {['#4f46e5', '#059669', '#dc2626', '#0f172a'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setPenColor(c);
                        setIsEraser(false);
                      }}
                      className={`w-5 h-5 rounded-full border-2 transition-transform cursor-pointer ${
                        penColor === c && !isEraser ? 'scale-125 border-indigo-500' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>

                {/* Stroke Slider */}
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">Size:</span>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={penSize}
                    onChange={(e) => setPenSize(Number(e.target.value))}
                    className="w-20 cursor-pointer"
                  />
                  <span>{penSize}px</span>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsEraser((prev) => !prev)}
                    className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                      isEraser ? 'bg-amber-600 text-white border-amber-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {isEraser ? 'Eraser (Active)' : 'Eraser'}
                  </button>
                  <button
                    type="button"
                    disabled={historySnapshots.length === 0}
                    onClick={handleCanvasUndo}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={handleCanvasClear}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={handleCanvasDownload}
                    className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </button>
                </div>
              </div>

              {/* Canvas Area */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-white shadow-inner cursor-crosshair">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className="w-full h-[400px] block touch-none"
                />
              </div>
            </div>
          )}

          {/* ==================== TAB 4: OMR BUBBLE SHEET SIMULATOR ==================== */}
          {activeTab === 'omr_sheet' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white">
                    Standard 20-Item Optical Mark Reader (OMR) Sheet Practice
                  </h4>
                  <p className="text-slate-500 dark:text-slate-400">
                    Practice shading multiple-choice bubble options (A, B, C, D) exactly like official WAEC, JAMB CBT, and SAT exams.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!omrSubmitted ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playComplete();
                        setOmrSubmitted(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-xs"
                    >
                      Scan &amp; Grade OMR Sheet
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setOmrSubmitted(false);
                        setOmrAnswers({});
                      }}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Reset Blank Sheet
                    </button>
                  )}
                </div>
              </div>

              {omrSubmitted && (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-emerald-800 dark:text-emerald-300 block text-sm">
                      OMR Optical Scan Complete: {omrScore} / 20 Correct ({Math.round((omrScore / 20) * 100)}%)
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Shaded bubbles matched against official Chief Examiner answer key.
                    </span>
                  </div>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {Math.round((omrScore / 20) * 100)}%
                  </span>
                </div>
              )}

              {/* 20 Questions OMR Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Array.from({ length: 20 }, (_, i) => i + 1).map((qNum) => {
                  const picked = omrAnswers[qNum];
                  const correct = omrAnswerKey[qNum];
                  const isCorrect = picked === correct;

                  return (
                    <div
                      key={qNum}
                      className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                        omrSubmitted
                          ? isCorrect
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <span className="font-mono font-bold text-slate-700 dark:text-slate-300 w-6">
                        {qNum < 10 ? `0${qNum}` : qNum}.
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                          const isPicked = picked === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleSelectOmrBubble(qNum, opt)}
                              className={`w-6 h-6 rounded-full border text-[11px] font-bold flex items-center justify-center cursor-pointer transition-all ${
                                isPicked
                                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 shadow-xs'
                                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== TAB 5: GRADE BOUNDARY ESTIMATOR ==================== */}
          {activeTab === 'grade_boundaries' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Select Examination Authority Scale
                  </label>
                  <select
                    value={selectedGradeBoard}
                    onChange={(e) => setSelectedGradeBoard(e.target.value as ExamFormatId)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="waec">WAEC (WASSCE) 9-Point Scale (A1–F9)</option>
                    <option value="igcse">Cambridge IGCSE Scale (A*–G)</option>
                    <option value="sat">College Board Digital SAT (400–1600 Band Equivalent)</option>
                  </select>
                  {selectedGradeBoard === 'sat' && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      Note: Raw percentage slider estimates equivalent SAT score bands (official SAT scores equate section difficulty from 400–1600).
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Input Your Raw Practice Score (%):
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={userRawScore}
                      onChange={(e) => setUserRawScore(Number(e.target.value))}
                      className="flex-1 cursor-pointer"
                    />
                    <span className="font-mono font-bold text-sm text-indigo-600 dark:text-indigo-400 w-12 text-right">
                      {userRawScore}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Resulting Grade Banner */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
                <div className="space-y-1">
                  <span className="text-xs uppercase tracking-wider text-slate-400 block">
                    Predicted Examination Grade Result
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-3xl sm:text-4xl font-black text-indigo-400">
                      {predictedGrade?.gradeLabel}
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${predictedGrade?.colorBadgeClass}`}>
                      {predictedGrade?.classification.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    {predictedGrade?.description}
                  </p>
                </div>
                <div className="text-right sm:border-l sm:border-slate-800 sm:pl-6 text-xs text-slate-400">
                  <span>Distinction Threshold:</span>
                  <div className="font-bold text-sm text-white mt-0.5">
                    {activeGradeSystem.boundaries[0]?.minPercentage}%+
                  </div>
                </div>
              </div>

              {/* Complete Boundary Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto text-xs">
                <table className="w-full text-left min-w-[440px]">
                  <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-300">
                    <tr>
                      <th className="p-3">Grade Tier</th>
                      <th className="p-3">Score Range</th>
                      <th className="p-3">Standard Classification</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeGradeSystem.boundaries.map((b) => {
                      const isCurrent = predictedGrade?.gradeLabel === b.gradeLabel;
                      return (
                        <tr key={b.gradeLabel} className={isCurrent ? 'bg-indigo-50/70 dark:bg-indigo-950/40 font-bold' : ''}>
                          <td className="p-3">{b.gradeLabel}</td>
                          <td className="p-3 font-mono">{b.minPercentage}% – {b.maxPercentage}%</td>
                          <td className="p-3 capitalize">{b.classification}</td>
                          <td className="p-3">
                            {isCurrent && <span className="text-indigo-600 dark:text-indigo-400 font-bold">● Active Estimate</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== TAB 6: COMMAND WORDS LEXICON ==================== */}
          {activeTab === 'command_words' && (
            <div className="space-y-3.5">
              <p className="text-xs text-slate-500">
                Examiners award marks based on strict command words. Review what each term demands before drafting written answers.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {EXAM_COMMAND_WORDS.map((cw) => (
                  <div
                    key={cw.word}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                        &ldquo;{cw.word}&rdquo;
                      </h4>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold text-indigo-600 dark:text-indigo-400">
                        {cw.expectedMarks}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      <strong>Meaning:</strong> {cw.meaning}
                    </p>
                    <div className="p-2.5 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30 text-[11px] text-indigo-900 dark:text-indigo-200 font-medium">
                      <strong>Examiner Rubric:</strong> {cw.examinerExpectation}
                    </div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-start gap-1.5">
                      <QuizMeIcon name="lightbulb" className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>Pro Tip: {cw.proTip}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ==================== TAB 7: EXAM COUNTDOWN SCHEDULES ==================== */}
          {activeTab === 'countdowns' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {UPCOMING_EXAM_SCHEDULES.map((sched) => {
                  const target = new Date(sched.targetDateIso);
                  const now = new Date();
                  const diffMs = target.getTime() - now.getTime();
                  const days = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
                  const hours = Math.max(0, Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));

                  return (
                    <div
                      key={sched.id}
                      className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 flex flex-col justify-between shadow-2xs"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-2xl">{sched.iconEmoji}</span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {target.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1">
                          {sched.examTitle}
                        </h4>
                        <p className="text-xs text-slate-500">{sched.seriesSession}</p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <div>
                          <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                            {days}
                          </span>
                          <span className="text-xs text-slate-500 font-medium ml-1">Days &amp; {hours}h Left</span>
                        </div>
                        <a
                          href={sched.officialWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                        >
                          <span>Official Portal</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== TAB 8: POMODORO FOCUS CLOCK ==================== */}
          {activeTab === 'pomodoro' && (
            <div className="max-w-md mx-auto text-center space-y-5 py-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Focus &amp; Spaced Study Timer
                </span>
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                  25-Minute Study Interval
                </h4>
              </div>

              {/* Big Clock Display */}
              <div className="w-48 h-48 mx-auto rounded-full border-4 border-indigo-500/30 flex items-center justify-center bg-indigo-50/50 dark:bg-slate-800/80 shadow-lg">
                <span className="text-4xl sm:text-5xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
                  {pomoMinutes < 10 ? `0${pomoMinutes}` : pomoMinutes}:{pomoSeconds < 10 ? `0${pomoSeconds}` : pomoSeconds}
                </span>
              </div>

              {/* Controls */}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setPomoRunning((prev) => !prev);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md"
                >
                  {pomoRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                  <span>{pomoRunning ? 'Pause Timer' : 'Start Focus Session'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setPomoRunning(false);
                    setPomoRemainingSecs(25 * 60);
                  }}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Reset 25 min"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <div className="text-xs text-slate-500">
                Completed Today: <strong className="text-slate-900 dark:text-white">{pomoRoundsCompleted}</strong> Focus Rounds ({pomoRoundsCompleted * 25} minutes total study time)
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
