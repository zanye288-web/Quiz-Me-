import React, { useState, useMemo, useEffect } from 'react';
import {
  Calculator,
  LineChart as LineChartIcon,
  Sigma,
  ArrowLeftRight,
  Palette,
  Copy,
  Check,
  History,
  Trash2,
  X,
  Atom,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { soundFx } from '../utils/audio';
import { formatIndicesUnicode } from '../utils/mathNotation';
import {
  AngleUnit,
  evaluateMathExpression,
  compileMathExpression,
  toExactFraction,
  formatMathNumber,
  solveQuadratic,
  solveLinear2x2,
  computeStatsSummary,
  UNIT_DEFINITIONS,
  UnitCategory,
  convertUnit,
  convertNumberBase,
} from '../utils/mathEvaluator';

export type CalculatorSkin = 'obsidian' | 'solar' | 'cyber';
type CalcTab = 'scientific' | 'grapher' | 'solver' | 'convert';
type SolverMode = 'quadratic' | 'linear2x2' | 'stats';

interface CalcHistoryEntry {
  expr: string;
  res: string;
  fraction?: string | null;
}

interface AdvancedCalculatorPanelProps {
  skin?: CalculatorSkin;
  onSkinChange?: (skin: CalculatorSkin) => void;
  onClose?: () => void;
  onInsertValue?: (val: string) => void;
  embedded?: boolean;
}

const HISTORY_STORAGE_KEY = 'quizme_adv_calc_history_v1';

const PHYSICAL_CONSTANTS = [
  { symbol: 'π', value: String(Math.PI), insert: 'π', label: 'Pi' },
  { symbol: 'e', value: String(Math.E), insert: 'e', label: 'Euler' },
  { symbol: 'φ', value: '1.6180339887', insert: 'phi', label: 'Golden Ratio' },
  { symbol: 'g', value: '9.80665', insert: '9.80665', label: 'Gravity (m/s²)' },
  { symbol: 'c', value: '299792458', insert: '299792458', label: 'Speed of Light (m/s)' },
  { symbol: 'h', value: '6.62607015e-34', insert: '6.62607015e-34', label: 'Planck (J·s)' },
  { symbol: 'Nₐ', value: '6.02214076e23', insert: '6.02214076e23', label: 'Avogadro (mol⁻¹)' },
  { symbol: 'R', value: '8.3144626', insert: '8.3144626', label: 'Ideal Gas (J/mol·K)' },
];

export const AdvancedCalculatorPanel: React.FC<AdvancedCalculatorPanelProps> = ({
  skin: controlledSkin,
  onSkinChange,
  onClose,
  onInsertValue,
  embedded = false,
}) => {
  const [internalSkin, setInternalSkin] = useState<CalculatorSkin>('obsidian');
  const skin = controlledSkin ?? internalSkin;

  const setSkin = (next: CalculatorSkin) => {
    if (onSkinChange) onSkinChange(next);
    else setInternalSkin(next);
  };

  const [activeTab, setActiveTab] = useState<CalcTab>('scientific');
  const [expr, setExpr] = useState<string>('');
  const [result, setResult] = useState<string>('0');
  const [numericResult, setNumericResult] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('DEG');
  const [secondShift, setSecondShift] = useState<boolean>(false);
  const [fractionMode, setFractionMode] = useState<boolean>(false);
  const [showConstants, setShowConstants] = useState<boolean>(false);
  const [ans, setAns] = useState<number>(0);
  const [memory, setMemory] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const [history, setHistory] = useState<CalcHistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 16)));
    } catch {
      // ignore
    }
  }, [history]);

  // Grapher state
  const [curves, setCurves] = useState<Array<{ expr: string; color: string; enabled: boolean }>>([
    { expr: 'sin(x)', color: '#6366f1', enabled: true },
    { expr: '0.25*x^2 - 1', color: '#10b981', enabled: true },
    { expr: 'x', color: '#f59e0b', enabled: false },
  ]);
  const [xRange, setXRange] = useState<number>(8);
  const [yRange, setYRange] = useState<number>(5);
  const [centerX, setCenterX] = useState<number>(0);
  const [centerY, setCenterY] = useState<number>(0);
  const [traceX, setTraceX] = useState<number>(1.0);

  // Solver state
  const [solverMode, setSolverMode] = useState<SolverMode>('quadratic');
  const [quadA, setQuadA] = useState<string>('1');
  const [quadB, setQuadB] = useState<string>('-5');
  const [quadC, setQuadC] = useState<string>('6');

  const [linA1, setLinA1] = useState<string>('2');
  const [linB1, setLinB1] = useState<string>('1');
  const [linC1, setLinC1] = useState<string>('5');
  const [linA2, setLinA2] = useState<string>('1');
  const [linB2, setLinB2] = useState<string>('-1');
  const [linC2, setLinC2] = useState<string>('1');

  const [statsInput, setStatsInput] = useState<string>('12, 15, 18, 18, 22, 27, 30');

  // Unit & Base converter state
  const [unitCategory, setUnitCategory] = useState<UnitCategory>('length');
  const [unitVal, setUnitVal] = useState<string>('1');
  const [fromUnit, setFromUnit] = useState<string>('km');
  const [toUnit, setToUnit] = useState<string>('mi');
  const [baseInput, setBaseInput] = useState<string>('42');
  const [fromBase, setFromBase] = useState<10 | 16 | 8 | 2>(10);

  const skinStyles: Record<
    CalculatorSkin,
    {
      panel: string;
      headerBorder: string;
      display: string;
      btn: string;
      opBtn: string;
      sciBtn: string;
      accentBtn: string;
      subCard: string;
      input: string;
    }
  > = {
    obsidian: {
      panel: 'bg-slate-950/95 border-slate-800 text-white shadow-2xl',
      headerBorder: 'border-slate-800',
      display: 'bg-slate-900 border-slate-800 text-emerald-300',
      btn: 'bg-slate-900 hover:bg-slate-800 text-slate-100 border-slate-800',
      opBtn: 'bg-indigo-950/80 hover:bg-indigo-900/80 text-indigo-300 border-indigo-800/60',
      sciBtn: 'bg-slate-800/70 hover:bg-slate-700/80 text-sky-300 border-slate-700/70',
      accentBtn:
        'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white border-transparent',
      subCard: 'bg-slate-900/80 border-slate-800',
      input: 'bg-slate-900 border-slate-700 text-white',
    },
    solar: {
      panel: 'bg-white border-slate-200 text-slate-900 shadow-2xl',
      headerBorder: 'border-slate-200',
      display: 'bg-slate-100 border-slate-200 text-indigo-950',
      btn: 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-200',
      opBtn: 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200',
      sciBtn: 'bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 border-indigo-200/80',
      accentBtn: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-transparent',
      subCard: 'bg-slate-50 border-slate-200',
      input: 'bg-white border-slate-300 text-slate-900',
    },
    cyber: {
      panel: 'bg-emerald-950/95 border-emerald-700/60 text-emerald-50 shadow-2xl',
      headerBorder: 'border-emerald-800/60',
      display: 'bg-black/75 border-emerald-500/40 text-emerald-300',
      btn: 'bg-emerald-900/40 hover:bg-emerald-800/60 text-emerald-100 border-emerald-800/60',
      opBtn: 'bg-teal-900/60 hover:bg-teal-800/70 text-cyan-300 border-teal-700/60',
      sciBtn: 'bg-emerald-950/80 hover:bg-emerald-900/80 text-teal-300 border-emerald-700/50',
      accentBtn:
        'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black border-transparent',
      subCard: 'bg-black/40 border-emerald-800/60',
      input: 'bg-black/50 border-emerald-700/70 text-emerald-100',
    },
  };

  const currentSkin = skinStyles[skin];

  const fractionDisplay = useMemo(() => {
    if (!fractionMode || errorMsg) return null;
    return toExactFraction(numericResult);
  }, [fractionMode, numericResult, errorMsg]);

  const handleEvaluate = (expressionToRun?: string) => {
    const target = (expressionToRun ?? expr).trim();
    if (!target) return;
    soundFx.playPop();
    const res = evaluateMathExpression(target, { angleUnit, ans });
    if (res.ok && res.value !== undefined && res.formatted !== undefined) {
      setErrorMsg(null);
      setResult(res.formatted);
      setNumericResult(res.value);
      setAns(res.value);
      const frac = toExactFraction(res.value)?.formatted;
      setHistory((prev) => [{ expr: target, res: res.formatted!, fraction: frac }, ...prev.slice(0, 15)]);
    } else {
      setErrorMsg(res.error || 'Invalid expression');
      setResult('Error');
    }
  };

  const appendToken = (token: string) => {
    soundFx.playClick();
    setErrorMsg(null);
    setExpr((prev) => prev + token);
  };

  const handleKeyInput = (key: string) => {
    if (key === 'AC') {
      soundFx.playClick();
      setExpr('');
      setResult('0');
      setNumericResult(0);
      setErrorMsg(null);
      return;
    }
    if (key === 'DEL') {
      soundFx.playClick();
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '=') {
      handleEvaluate();
      return;
    }
    if (key === 'ANS') {
      appendToken('ans');
      return;
    }
    if (key === 'x²') {
      appendToken('²');
      return;
    }
    if (key === 'xʸ') {
      appendToken('^');
      return;
    }
    if (key === '1/x') {
      appendToken('⁻¹');
      return;
    }
    if (key === 'eˣ') {
      appendToken('exp(');
      return;
    }
    if (key === '10ˣ') {
      appendToken('10^(');
      return;
    }
    if (key === '±') {
      soundFx.playClick();
      setExpr((prev) => (prev.startsWith('-(') && prev.endsWith(')') ? prev.slice(2, -1) : `-(${prev || result})`));
      return;
    }
    if (
      [
        'sin',
        'cos',
        'tan',
        'asin',
        'acos',
        'atan',
        'sinh',
        'cosh',
        'tanh',
        'sqrt',
        'cbrt',
        'ln',
        'log',
        'log2',
        'abs',
        'nCr',
        'nPr',
        'gcd',
        'lcm',
      ].includes(key)
    ) {
      appendToken(`${key}(`);
      return;
    }
    appendToken(key);
  };

  // Grapher SVG Paths
  const graphData = useMemo(() => {
    const width = 440;
    const height = 240;
    const xMin = centerX - xRange;
    const xMax = centerX + xRange;
    const yMin = centerY - yRange;
    const yMax = centerY + yRange;

    const toSvgX = (x: number) => ((x - xMin) / (xMax - xMin)) * width;
    const toSvgY = (y: number) => height - ((y - yMin) / (yMax - yMin)) * height;

    const compiled = curves.map((c) => ({
      ...c,
      fn: c.enabled ? compileMathExpression(c.expr) : null,
    }));

    const paths = compiled.map((c) => {
      if (!c.fn) return { ...c, d: '', traceY: null as number | null, slope: null as number | null };
      const steps = 180;
      let d = '';
      let penDown = false;
      let prevY: number | null = null;

      for (let i = 0; i <= steps; i++) {
        const x = xMin + (i / steps) * (xMax - xMin);
        const y = c.fn(x, angleUnit === 'DEG' ? 'RAD' : angleUnit);
        if (y === null || !Number.isFinite(y) || Math.abs(y - centerY) > yRange * 4) {
          penDown = false;
          prevY = null;
          continue;
        }
        // Discontinuity guard (e.g. tan(x) asymptote)
        if (prevY !== null && Math.abs(y - prevY) > yRange * 1.6) {
          penDown = false;
        }
        const sx = toSvgX(x).toFixed(1);
        const sy = toSvgY(y).toFixed(1);
        d += `${penDown ? 'L' : 'M'}${sx},${sy}`;
        penDown = true;
        prevY = y;
      }

      const traceY = c.fn(traceX, angleUnit === 'DEG' ? 'RAD' : angleUnit);
      const h = 1e-4;
      const yPlus = c.fn(traceX + h, angleUnit === 'DEG' ? 'RAD' : angleUnit);
      const yMinus = c.fn(traceX - h, angleUnit === 'DEG' ? 'RAD' : angleUnit);
      const slope =
        yPlus !== null && yMinus !== null && Number.isFinite(yPlus) && Number.isFinite(yMinus)
          ? (yPlus - yMinus) / (2 * h)
          : null;

      return { ...c, d, traceY, slope };
    });

    return { width, height, xMin, xMax, yMin, yMax, toSvgX, toSvgY, paths };
  }, [curves, xRange, yRange, centerX, centerY, traceX, angleUnit]);

  // Solvers derived values
  const quadSolution = useMemo(
    () => solveQuadratic(Number(quadA), Number(quadB), Number(quadC)),
    [quadA, quadB, quadC]
  );

  const linearSolution = useMemo(
    () =>
      solveLinear2x2(
        Number(linA1),
        Number(linB1),
        Number(linC1),
        Number(linA2),
        Number(linB2),
        Number(linC2)
      ),
    [linA1, linB1, linC1, linA2, linB2, linC2]
  );

  const statsSummary = useMemo(() => {
    const nums = statsInput
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => sFallbackCheck(n));
    return computeStatsSummary(nums);
  }, [statsInput]);

  function sFallbackCheck(n: number) {
    return !Number.isNaN(n) && Number.isFinite(n);
  }

  // Converter derived values
  const unitList = UNIT_DEFINITIONS[unitCategory].units;
  const convertedUnitResult = useMemo(() => {
    const num = Number(unitVal);
    if (!Number.isFinite(num)) return null;
    return convertUnit(num, unitCategory, fromUnit, toUnit);
  }, [unitVal, unitCategory, fromUnit, toUnit]);

  const baseConversion = useMemo(
    () => convertNumberBase(baseInput, fromBase),
    [baseInput, fromBase]
  );

  const sciKeysPrimary = secondShift
    ? [
        'asin',
        'acos',
        'atan',
        'sinh',
        'cosh',
        'tanh',
        'cbrt',
        'log2',
        'eˣ',
        '10ˣ',
        'nCr',
        'nPr',
      ]
    : ['sin', 'cos', 'tan', 'ln', 'log', 'sqrt', 'x²', 'xʸ', 'abs', '!', 'gcd', 'lcm'];

  return (
    <div
      className={`rounded-2xl border p-3.5 sm:p-4 transition-colors w-full ${
        embedded ? 'max-w-2xl mx-auto' : 'max-w-xl'
      } ${currentSkin.panel}`}
    >
      {/* Top Header & Skin / Close Controls */}
      <div className={`flex flex-wrap items-center justify-between gap-2 pb-3 border-b ${currentSkin.headerBorder}`}>
        <div className="flex items-center gap-2 min-w-0">
          <Calculator className="w-4 h-4 text-indigo-400 shrink-0" />
          <span className="text-xs font-black uppercase tracking-wider truncate">
            Scientific &amp; Graphing Studio
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() =>
              setAngleUnit((prev) =>
                prev === 'DEG' ? 'RAD' : prev === 'RAD' ? 'GRAD' : 'DEG'
              )
            }
            className="px-2 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-[10px] font-black cursor-pointer"
            title="Switch angle unit (Degrees / Radians / Gradians)"
          >
            {angleUnit}
          </button>

          <button
            type="button"
            onClick={() =>
              setSkin(skin === 'obsidian' ? 'solar' : skin === 'solar' ? 'cyber' : 'obsidian')
            }
            className="px-2 py-1 rounded-lg bg-slate-500/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer capitalize"
            title="Switch Calculator Skin"
          >
            <Palette className="w-3 h-3" />
            <span>{skin}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer"
              aria-label="Close calculator"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-4 gap-1.5 mt-3">
        {(
          [
            { id: 'scientific', label: 'Scientific', Icon: Calculator },
            { id: 'grapher', label: 'Grapher', Icon: LineChartIcon },
            { id: 'solver', label: 'Solver', Icon: Sigma },
            { id: 'convert', label: 'Convert', Icon: ArrowLeftRight },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundFx.playSelect();
                setActiveTab(id);
              }}
              className={`py-1.5 px-2 rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                active ? currentSkin.accentBtn : currentSkin.btn
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: SCIENTIFIC CALCULATOR ================= */}
      {activeTab === 'scientific' && (
        <div className="mt-3 space-y-2.5">
          {/* Display & Editable Formula Input */}
          <div className={`p-3 rounded-xl border font-mono tabular-nums ${currentSkin.display}`}>
            <div className="flex items-center justify-between gap-2 text-[10px] opacity-75 mb-1">
              <span>MEM: {formatMathNumber(memory)}</span>
              <span>ANS: {formatMathNumber(ans)}</span>
            </div>

            <input
              type="text"
              value={expr}
              onChange={(e) => {
                setExpr(e.target.value);
                setErrorMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleEvaluate();
                }
              }}
              placeholder="Type e.g. 2sin(30) + 2⁵ or use keys..."
              className="w-full bg-transparent text-right text-xs font-mono opacity-85 focus:outline-none border-b border-current/10 pb-1"
            />
            {expr.includes('^') && (
              <div className="text-right text-[11px] font-semibold text-indigo-300 pt-1 truncate" title="Formatted index notation">
                {formatIndicesUnicode(expr)}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const out = fractionMode && fractionDisplay ? fractionDisplay.formatted : result;
                    navigator.clipboard?.writeText(out);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1400);
                    if (onInsertValue && out !== 'Error') onInsertValue(out);
                  }}
                  className="px-2 py-1 rounded-lg bg-black/20 hover:bg-black/35 text-[10px] font-sans font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{onInsertValue ? 'Use Result' : 'Copy'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFractionMode((f) => !f)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-sans font-extrabold cursor-pointer ${
                    fractionMode ? 'bg-indigo-600 text-white' : 'bg-black/20 hover:bg-black/35'
                  }`}
                  title="Toggle decimal vs exact fraction a/b display"
                >
                  {fractionMode ? 'a/b' : 'DEC'}
                </button>
              </div>

              <div className="text-right min-w-0">
                <div className="text-xl sm:text-2xl font-bold tracking-tight truncate">
                  {errorMsg
                    ? 'Error'
                    : fractionMode && fractionDisplay
                    ? fractionDisplay.formatted
                    : result}
                </div>
                {errorMsg && <div className="text-[10px] text-rose-400 font-sans">{errorMsg}</div>}
              </div>
            </div>
          </div>

          {/* Utility Row: 2nd Shift, Constants, Memory */}
          <div className="grid grid-cols-6 gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setSecondShift((s) => !s)}
              className={`py-1.5 rounded-lg border cursor-pointer ${
                secondShift ? currentSkin.accentBtn : currentSkin.opBtn
              }`}
            >
              2nd
            </button>
            <button
              type="button"
              onClick={() => setShowConstants((s) => !s)}
              className={`py-1.5 rounded-lg border flex items-center justify-center gap-1 cursor-pointer ${
                showConstants ? currentSkin.accentBtn : currentSkin.sciBtn
              }`}
            >
              <Atom className="w-3 h-3" />
              <span>Const</span>
            </button>
            <button
              type="button"
              onClick={() => setMemory(0)}
              className={`py-1.5 rounded-lg border cursor-pointer ${currentSkin.sciBtn}`}
            >
              MC
            </button>
            <button
              type="button"
              onClick={() => appendToken(String(memory))}
              className={`py-1.5 rounded-lg border cursor-pointer ${currentSkin.sciBtn}`}
            >
              MR
            </button>
            <button
              type="button"
              onClick={() => setMemory((m) => m + (Number(result) || 0))}
              className={`py-1.5 rounded-lg border cursor-pointer ${currentSkin.sciBtn}`}
            >
              M+
            </button>
            <button
              type="button"
              onClick={() => setMemory((m) => m - (Number(result) || 0))}
              className={`py-1.5 rounded-lg border cursor-pointer ${currentSkin.sciBtn}`}
            >
              M-
            </button>
          </div>

          {/* Physical & Mathematical Constants Drawer */}
          {showConstants && (
            <div className={`p-2 rounded-xl border grid grid-cols-2 sm:grid-cols-4 gap-1.5 ${currentSkin.subCard}`}>
              {PHYSICAL_CONSTANTS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => {
                    appendToken(c.insert);
                    setShowConstants(false);
                  }}
                  className={`p-1.5 rounded-lg border text-left text-[10px] cursor-pointer ${currentSkin.btn}`}
                >
                  <div className="font-black text-indigo-400">{c.symbol} · {c.label}</div>
                  <div className="font-mono opacity-75 truncate">{c.value}</div>
                </button>
              ))}
            </div>
          )}

          {/* Scientific Function Pad */}
          <div className="grid grid-cols-6 gap-1.5">
            {sciKeysPrimary.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handleKeyInput(k)}
                className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${currentSkin.sciBtn}`}
              >
                {k}
              </button>
            ))}
          </div>

          {/* Standard Numeric + Operator Pad */}
          <div className="grid grid-cols-5 gap-1.5">
            {[
              'π', 'AC', 'DEL', '(', '÷',
              'e', '7', '8', '9', '×',
              'ANS', '4', '5', '6', '-',
              ',', '1', '2', '3', '+',
              '%', '0', '.', ')', '=',
            ].map((k) => {
              const isEq = k === '=';
              const isOp = ['÷', '×', '-', '+', 'AC', 'DEL', '(', ')', '%'].includes(k);
              const isSci = ['π', 'e', 'ANS', ','].includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleKeyInput(k)}
                  className={`py-2 min-h-[38px] rounded-xl border text-xs sm:text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                    isEq
                      ? currentSkin.accentBtn
                      : isOp
                      ? currentSkin.opBtn
                      : isSci
                      ? currentSkin.sciBtn
                      : currentSkin.btn
                  }`}
                >
                  {k}
                </button>
              );
            })}
          </div>

          {/* History Tape */}
          {history.length > 0 && (
            <div className={`pt-2 border-t ${currentSkin.headerBorder}`}>
              <div className="flex items-center justify-between text-[10px] uppercase font-bold opacity-70 mb-1">
                <span className="flex items-center gap-1">
                  <History className="w-3 h-3" /> History Tape
                </span>
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="hover:text-rose-400 flex items-center gap-0.5 cursor-pointer"
                >
                  <Trash2 className="w-2.5 h-2.5" /> Clear
                </button>
              </div>
              <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                {history.map((h, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setExpr(h.expr);
                      setResult(h.res);
                    }}
                    className="w-full flex items-center justify-between gap-2 text-xs font-mono px-2 py-1 rounded bg-black/15 hover:bg-black/25 cursor-pointer"
                  >
                    <span className="truncate opacity-80">{formatIndicesUnicode(h.expr)}</span>
                    <span className="font-bold text-emerald-400 shrink-0">
                      = {fractionMode && h.fraction ? h.fraction : h.res}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: FUNCTION GRAPHER ================= */}
      {activeTab === 'grapher' && (
        <div className="mt-3 space-y-3">
          {/* Curve Inputs */}
          <div className="space-y-1.5">
            {curves.map((curve, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCurves((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, enabled: !c.enabled } : c))
                    )
                  }
                  className="w-6 h-6 rounded-lg border border-current/20 flex items-center justify-center text-[10px] font-black cursor-pointer shrink-0"
                  style={{
                    backgroundColor: curve.enabled ? curve.color : 'transparent',
                    color: curve.enabled ? '#fff' : undefined,
                  }}
                >
                  y{idx + 1}
                </button>
                <input
                  type="text"
                  value={curve.expr}
                  onChange={(e) =>
                    setCurves((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, expr: e.target.value, enabled: true } : c))
                    )
                  }
                  placeholder={`f${idx + 1}(x) e.g. sin(x) or x^2 - 2`}
                  className={`min-w-0 flex-1 px-2.5 py-1.5 rounded-lg border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 ${currentSkin.input}`}
                />
              </div>
            ))}
          </div>

          {/* SVG Cartesian Plot */}
          <div className={`rounded-xl border p-2 overflow-hidden ${currentSkin.display}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-[10px] font-bold">
              <span>
                Domain [{formatMathNumber(graphData.xMin)}, {formatMathNumber(graphData.xMax)}] · Range [
                {formatMathNumber(graphData.yMin)}, {formatMathNumber(graphData.yMax)}]
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setXRange((r) => Math.max(1, r / 1.5));
                    setYRange((r) => Math.max(1, r / 1.5));
                  }}
                  className="p-1 rounded bg-black/20 hover:bg-black/35 cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setXRange((r) => Math.min(100, r * 1.5));
                    setYRange((r) => Math.min(100, r * 1.5));
                  }}
                  className="p-1 rounded bg-black/20 hover:bg-black/35 cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setXRange(8);
                    setYRange(5);
                    setCenterX(0);
                    setCenterY(0);
                    setTraceX(1);
                  }}
                  className="p-1 rounded bg-black/20 hover:bg-black/35 cursor-pointer"
                  title="Reset Viewport"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${graphData.width} ${graphData.height}`}
              className="w-full h-48 sm:h-56 rounded-lg bg-slate-950/60"
            >
              {/* Grid lines */}
              {Array.from({ length: 9 }, (_, i) => {
                const gx = (i / 8) * graphData.width;
                const gy = (i / 8) * graphData.height;
                return (
                  <g key={i} stroke="rgba(148,163,184,0.16)" strokeWidth="1">
                    <line x1={gx} y1={0} x2={gx} y2={graphData.height} />
                    <line x1={0} y1={gy} x2={graphData.width} y2={gy} />
                  </g>
                );
              })}

              {/* X and Y Axes */}
              {graphData.yMin <= 0 && graphData.yMax >= 0 && (
                <line
                  x1={0}
                  y1={graphData.toSvgY(0)}
                  x2={graphData.width}
                  y2={graphData.toSvgY(0)}
                  stroke="rgba(226,232,240,0.55)"
                  strokeWidth="1.2"
                />
              )}
              {graphData.xMin <= 0 && graphData.xMax >= 0 && (
                <line
                  x1={graphData.toSvgX(0)}
                  y1={0}
                  x2={graphData.toSvgX(0)}
                  y2={graphData.height}
                  stroke="rgba(226,232,240,0.55)"
                  strokeWidth="1.2"
                />
              )}

              {/* Tracer Vertical Hairline */}
              <line
                x1={graphData.toSvgX(traceX)}
                y1={0}
                x2={graphData.toSvgX(traceX)}
                y2={graphData.height}
                stroke="rgba(251,191,36,0.45)"
                strokeDasharray="4 3"
                strokeWidth="1.2"
              />

              {/* Curve Paths & Tracer Dots */}
              {graphData.paths.map(
                (p, idx) =>
                  p.d && (
                    <g key={idx}>
                      <path d={p.d} fill="none" stroke={p.color} strokeWidth="2.2" />
                      {p.traceY !== null &&
                        Number.isFinite(p.traceY) &&
                        p.traceY >= graphData.yMin &&
                        p.traceY <= graphData.yMax && (
                          <circle
                            cx={graphData.toSvgX(traceX)}
                            cy={graphData.toSvgY(p.traceY)}
                            r="4"
                            fill={p.color}
                            stroke="#ffffff"
                            strokeWidth="1.5"
                          />
                        )}
                    </g>
                  )
              )}
            </svg>
          </div>

          {/* Interactive Tracer & Slope Readout */}
          <div className={`p-3 rounded-xl border space-y-2 ${currentSkin.subCard}`}>
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span>Inspect Point x = {formatMathNumber(traceX)}</span>
              <input
                type="number"
                step="0.25"
                value={traceX}
                onChange={(e) => setTraceX(Number(e.target.value) || 0)}
                className={`w-20 px-2 py-0.5 rounded border text-xs font-mono text-right ${currentSkin.input}`}
              />
            </div>
            <input
              type="range"
              min={graphData.xMin}
              max={graphData.xMax}
              step={(graphData.xMax - graphData.xMin) / 100}
              value={traceX}
              onChange={(e) => setTraceX(parseFloat(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[11px] font-mono">
              {graphData.paths.map((p, idx) =>
                p.enabled ? (
                  <div key={idx} className="px-2 py-1 rounded bg-black/15">
                    <div className="font-bold" style={{ color: p.color }}>
                      y{idx + 1} = {p.traceY !== null ? formatMathNumber(p.traceY) : 'undef'}
                    </div>
                    <div className="text-[10px] opacity-75">
                      dy/dx ≈ {p.slope !== null ? formatMathNumber(p.slope) : 'undef'}
                    </div>
                  </div>
                ) : null
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 3: EQUATION & STATS SOLVER ================= */}
      {activeTab === 'solver' && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'quadratic', label: 'Quadratic ax²+bx+c' },
                { id: 'linear2x2', label: '2×2 Linear System' },
                { id: 'stats', label: 'Statistics Data' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSolverMode(m.id)}
                className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  solverMode === m.id ? currentSkin.accentBtn : currentSkin.sciBtn
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {solverMode === 'quadratic' && (
            <div className={`p-3.5 rounded-xl border space-y-3 ${currentSkin.subCard}`}>
              <div className="text-xs font-bold">Solve ax² + bx + c = 0</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'a', val: quadA, set: setQuadA },
                  { label: 'b', val: quadB, set: setQuadB },
                  { label: 'c', val: quadC, set: setQuadC },
                ].map((f) => (
                  <label key={f.label} className="space-y-1 text-xs">
                    <span className="font-bold opacity-75">{f.label}</span>
                    <input
                      type="number"
                      step="any"
                      value={f.val}
                      onChange={(e) => f.set(e.target.value)}
                      className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
                    />
                  </label>
                ))}
              </div>
              {quadSolution.isValid ? (
                <div className={`p-3 rounded-xl border space-y-1.5 text-xs font-mono ${currentSkin.display}`}>
                  <div>x₁ = {quadSolution.rootsFormatted[0]}</div>
                  <div>x₂ = {quadSolution.rootsFormatted[1]}</div>
                  <div className="text-[11px] opacity-80">
                    Δ = {formatMathNumber(quadSolution.discriminant)} · Vertex: (
                    {formatMathNumber(quadSolution.vertex.x)}, {formatMathNumber(quadSolution.vertex.y)})
                  </div>
                </div>
              ) : (
                <p className="text-xs text-rose-400">{quadSolution.error}</p>
              )}
            </div>
          )}

          {solverMode === 'linear2x2' && (
            <div className={`p-3.5 rounded-xl border space-y-3 ${currentSkin.subCard}`}>
              <div className="text-xs font-bold">System: a₁x + b₁y = c₁ &amp; a₂x + b₂y = c₂</div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  value={linA1}
                  onChange={(e) => setLinA1(e.target.value)}
                  placeholder="a1"
                  className={`px-2 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
                />
                <input
                  type="number"
                  value={linB1}
                  onChange={(e) => setLinB1(e.target.value)}
                  placeholder="b1"
                  className={`px-2 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
                />
                <input
                  type="number"
                  value={linC1}
                  onChange={(e) => setLinC1(e.target.value)}
                  placeholder="c1"
                  className={`px-2 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
                />
                <input
                  type="number"
                  value={linA2}
                  onChange={(e) => setLinA2(e.target.value)}
                  placeholder="a2"
                  className={`px-2 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
                />
                <input
                  type="number"
                  value={linB2}
                  onChange={(e) => setLinB2(e.target.value)}
                  placeholder="b2"
                  className={`px-2 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
                />
                <input
                  type="number"
                  value={linC2}
                  onChange={(e) => setLinC2(e.target.value)}
                  placeholder="c2"
                  className={`px-2 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
                />
              </div>
              <div className={`p-3 rounded-xl border text-xs font-mono ${currentSkin.display}`}>
                {linearSolution.message}
              </div>
            </div>
          )}

          {solverMode === 'stats' && (
            <div className={`p-3.5 rounded-xl border space-y-3 ${currentSkin.subCard}`}>
              <div className="text-xs font-bold">Enter dataset (comma or space separated)</div>
              <textarea
                rows={2}
                value={statsInput}
                onChange={(e) => setStatsInput(e.target.value)}
                className={`w-full px-3 py-2 rounded-lg border font-mono text-xs resize-none ${currentSkin.input}`}
              />
              {statsSummary ? (
                <div className={`p-3 rounded-xl border grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono ${currentSkin.display}`}>
                  <div>n = {statsSummary.count}</div>
                  <div>Σ = {formatMathNumber(statsSummary.sum)}</div>
                  <div>Mean = {formatMathNumber(statsSummary.mean)}</div>
                  <div>Median = {formatMathNumber(statsSummary.median)}</div>
                  <div>σ = {formatMathNumber(statsSummary.stdDev)}</div>
                  <div>Var = {formatMathNumber(statsSummary.variance)}</div>
                  <div>Range = {formatMathNumber(statsSummary.range)}</div>
                  <div className="truncate">Mode = {statsSummary.mode}</div>
                </div>
              ) : (
                <p className="text-xs text-rose-400">Enter at least one valid number.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 4: UNIT & BASE CONVERTER ================= */}
      {activeTab === 'convert' && (
        <div className="mt-3 space-y-3">
          {/* Scientific Units */}
          <div className={`p-3.5 rounded-xl border space-y-2.5 ${currentSkin.subCard}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">Scientific Unit Converter</span>
              <select
                value={unitCategory}
                onChange={(e) => {
                  const nextCat = e.target.value as UnitCategory;
                  setUnitCategory(nextCat);
                  const list = UNIT_DEFINITIONS[nextCat].units;
                  setFromUnit(list[0].id);
                  setToUnit(list[1]?.id || list[0].id);
                }}
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${currentSkin.input}`}
              >
                {(Object.keys(UNIT_DEFINITIONS) as UnitCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {UNIT_DEFINITIONS[cat].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="number"
                step="any"
                value={unitVal}
                onChange={(e) => setUnitVal(e.target.value)}
                className={`px-2.5 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
              />
              <select
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                className={`px-2 py-1.5 rounded-lg border text-xs cursor-pointer ${currentSkin.input}`}
              >
                {unitList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <select
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                className={`px-2 py-1.5 rounded-lg border text-xs cursor-pointer ${currentSkin.input}`}
              >
                {unitList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={`p-2.5 rounded-lg border font-mono text-sm font-bold text-right ${currentSkin.display}`}>
              {convertedUnitResult !== null
                ? `${formatMathNumber(convertedUnitResult)} ${toUnit}`
                : 'Invalid number'}
            </div>
          </div>

          {/* Programmer Bases */}
          <div className={`p-3.5 rounded-xl border space-y-2.5 ${currentSkin.subCard}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">Programmer Number Bases</span>
              <div className="flex items-center gap-1">
                {([10, 16, 8, 2] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setFromBase(b)}
                    className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer ${
                      fromBase === b ? currentSkin.accentBtn : currentSkin.sciBtn
                    }`}
                  >
                    {b === 10 ? 'DEC' : b === 16 ? 'HEX' : b === 8 ? 'OCT' : 'BIN'}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={baseInput}
              onChange={(e) => setBaseInput(e.target.value)}
              placeholder="Enter integer value..."
              className={`w-full px-3 py-1.5 rounded-lg border font-mono text-xs ${currentSkin.input}`}
            />

            <div className={`p-2.5 rounded-lg border grid grid-cols-2 gap-1.5 text-[11px] font-mono ${currentSkin.display}`}>
              <div>DEC: {baseConversion.dec}</div>
              <div>HEX: {baseConversion.hex}</div>
              <div>OCT: {baseConversion.oct}</div>
              <div className="truncate">BIN: {baseConversion.bin}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
