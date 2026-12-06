import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Sigma,
  Sparkles,
  ArrowRightLeft,
  Delete,
  CornerDownLeft,
} from 'lucide-react';
import { Modal } from './Modal';
import { MathText } from './MathText';
import {
  convertPlainMathToLatex,
  formatMathToPlainUnicode,
} from '../../utils/mathNotation';

export interface MathSymbolItem {
  label: string;
  insert: string;
  title: string;
  cursorOffsetFromEnd?: number;
}

export interface MathSymbolCategory {
  id: string;
  label: string;
  items: MathSymbolItem[];
}

export const MATH_SYMBOL_CATEGORIES: MathSymbolCategory[] = [
  {
    id: 'basic',
    label: 'Basic & Relations',
    items: [
      { label: '+', insert: '+', title: 'Plus' },
      { label: '−', insert: '-', title: 'Minus' },
      { label: '×', insert: ' × ', title: 'Multiply' },
      { label: '÷', insert: ' ÷ ', title: 'Divide' },
      { label: '±', insert: ' ± ', title: 'Plus or minus' },
      { label: '·', insert: '·', title: 'Dot product / center dot' },
      { label: '=', insert: ' = ', title: 'Equals' },
      { label: '≠', insert: ' != ', title: 'Not equal to' },
      { label: '<', insert: ' < ', title: 'Less than' },
      { label: '>', insert: ' > ', title: 'Greater than' },
      { label: '≤', insert: ' <= ', title: 'Less than or equal to' },
      { label: '≥', insert: ' >= ', title: 'Greater than or equal to' },
      { label: '≈', insert: ' ~= ', title: 'Approximately equal to' },
      { label: '∝', insert: ' ∝ ', title: 'Proportional to' },
    ],
  },
  {
    id: 'powers',
    label: 'Powers & Indices',
    items: [
      { label: 'x²', insert: '^2', title: 'Square' },
      { label: 'x³', insert: '^3', title: 'Cube' },
      { label: 'xⁿ', insert: '^(n)', title: 'Variable exponent', cursorOffsetFromEnd: 1 },
      { label: 'x⁻¹', insert: '^(-1)', title: 'Inverse power' },
      { label: '10⁻ⁿ', insert: '10^(-3)', title: 'Scientific power of 10' },
      { label: 'a^(b/c)', insert: '^(1/2)', title: 'Fractional exponent' },
      { label: 'xₙ', insert: '_(n)', title: 'Subscript index', cursorOffsetFromEnd: 1 },
      { label: 'x₁', insert: '_1', title: 'Subscript 1' },
      { label: 'x₂', insert: '_2', title: 'Subscript 2' },
      { label: 'log₂(x)', insert: 'log_2(x)', title: 'Logarithm base 2' },
      { label: 'ln(x)', insert: 'ln(x)', title: 'Natural logarithm' },
      { label: 'eˣ', insert: 'e^x', title: 'Exponential' },
    ],
  },
  {
    id: 'fractions',
    label: 'Fractions & Roots',
    items: [
      { label: '(a)/(b)', insert: '(a)/(b)', title: 'Complex fraction' },
      { label: '½', insert: '1/2', title: 'One half' },
      { label: '¾', insert: '3/4', title: 'Three quarters' },
      { label: '√(x)', insert: 'sqrt(x)', title: 'Square root', cursorOffsetFromEnd: 1 },
      { label: '∛(x)', insert: 'root(3, x)', title: 'Cube root', cursorOffsetFromEnd: 1 },
      { label: 'ⁿ√(x)', insert: 'root(n, x)', title: 'Nth root', cursorOffsetFromEnd: 1 },
      { label: '|x|', insert: '|x|', title: 'Absolute value', cursorOffsetFromEnd: 1 },
      { label: '\\frac{a}{b}', insert: '$\\frac{a}{b}$', title: 'LaTeX stacked fraction' },
      { label: '\\sqrt{x}', insert: '$\\sqrt{x}$', title: 'LaTeX square root' },
    ],
  },
  {
    id: 'greek',
    label: 'Greek & Constants',
    items: [
      { label: 'π', insert: 'π', title: 'Pi' },
      { label: 'θ', insert: 'θ', title: 'Theta' },
      { label: 'α', insert: 'α', title: 'Alpha' },
      { label: 'β', insert: 'β', title: 'Beta' },
      { label: 'γ', insert: 'γ', title: 'Gamma' },
      { label: 'δ', insert: 'δ', title: 'Delta lowercase' },
      { label: 'Δ', insert: 'Δ', title: 'Delta uppercase (change)' },
      { label: 'σ', insert: 'σ', title: 'Sigma lowercase' },
      { label: 'Σ', insert: 'Σ', title: 'Sigma uppercase' },
      { label: 'λ', insert: 'λ', title: 'Lambda' },
      { label: 'μ', insert: 'μ', title: 'Mu' },
      { label: 'ω', insert: 'ω', title: 'Omega lowercase' },
      { label: 'Ω', insert: 'Ω', title: 'Ohm / Omega uppercase' },
      { label: 'φ', insert: 'φ', title: 'Phi' },
      { label: 'ε', insert: 'ε', title: 'Epsilon' },
      { label: 'τ', insert: 'τ', title: 'Tau' },
      { label: '∞', insert: '∞', title: 'Infinity' },
    ],
  },
  {
    id: 'calculus',
    label: 'Calculus & Logic',
    items: [
      { label: '∫', insert: '$\\int_{a}^{b} f(x)\\,dx$', title: 'Definite integral' },
      { label: '∑', insert: '$\\sum_{i=1}^{n} x_i$', title: 'Summation' },
      { label: '∏', insert: '$\\prod_{i=1}^{n} x_i$', title: 'Product' },
      { label: '∂', insert: '∂', title: 'Partial derivative' },
      { label: 'lim', insert: '$\\lim_{x \\to 0}$', title: 'Limit' },
      { label: 'd/dx', insert: '$\\frac{d}{dx}$', title: 'Derivative operator' },
      { label: '∴', insert: ' ∴ ', title: 'Therefore' },
      { label: '∵', insert: ' ∵ ', title: 'Because' },
      { label: '∈', insert: ' ∈ ', title: 'Belongs to' },
      { label: '∉', insert: ' ∉ ', title: 'Does not belong to' },
      { label: '∪', insert: ' ∪ ', title: 'Set union' },
      { label: '∩', insert: ' ∩ ', title: 'Set intersection' },
      { label: '∅', insert: '∅', title: 'Empty set' },
      { label: '⇒', insert: ' ⇒ ', title: 'Implies' },
      { label: '⇔', insert: ' ⇔ ', title: 'If and only if' },
      { label: '→', insert: ' → ', title: 'Maps / approaches' },
    ],
  },
  {
    id: 'chemistry',
    label: 'Chemistry & Units',
    items: [
      { label: 'H₂O', insert: 'H2O', title: 'Water molecule' },
      { label: 'CO₂', insert: 'CO2', title: 'Carbon dioxide' },
      { label: 'H₂SO₄', insert: 'H2SO4', title: 'Sulfuric acid' },
      { label: 'NH₄⁺', insert: 'NH4+', title: 'Ammonium ion' },
      { label: 'SO₄²⁻', insert: 'SO4^2-', title: 'Sulfate ion' },
      { label: 'Ca²⁺', insert: 'Ca2+', title: 'Calcium ion' },
      { label: 'Fe³⁺', insert: 'Fe3+', title: 'Iron(III) ion' },
      { label: '⇌', insert: ' ⇌ ', title: 'Reversible reaction equilibrium' },
      { label: '→', insert: ' → ', title: 'Reaction arrow' },
      { label: '°C', insert: ' °C', title: 'Degrees Celsius' },
      { label: 'm/s²', insert: ' m/s^2', title: 'Acceleration' },
      { label: 'kg·m/s', insert: ' kg m/s', title: 'Momentum SI unit' },
      { label: '×10ⁿ', insert: ' × 10^(3)', title: 'Scientific notation' },
      { label: 'μm', insert: ' μm', title: 'Micrometer' },
    ],
  },
  {
    id: 'matrices',
    label: 'Matrices & Brackets',
    items: [
      { label: '2×2 Matrix', insert: 'matrix([[a,b],[c,d]])', title: '2x2 Matrix' },
      { label: '3×3 Matrix', insert: 'matrix([[1,0,0],[0,1,0],[0,0,1]])', title: '3x3 Identity Matrix' },
      { label: 'det |A|', insert: 'det([[a,b],[c,d]])', title: '2x2 Determinant' },
      { label: '( )', insert: '()', title: 'Parentheses', cursorOffsetFromEnd: 1 },
      { label: '[ ]', insert: '[]', title: 'Square brackets', cursorOffsetFromEnd: 1 },
      { label: '{ }', insert: '{}', title: 'Curly braces', cursorOffsetFromEnd: 1 },
      { label: 'Cases', insert: '$\\begin{cases} x + y = 5 \\\\ x - y = 1 \\end{cases}$', title: 'System of equations' },
      { label: 'Aligned', insert: '$$\\begin{aligned} y &= mx + b \\\\ 2y &= 2mx + 2b \\end{aligned}$$', title: 'Aligned equations' },
    ],
  },
];

export const MATH_TEMPLATES: Array<{ label: string; value: string; subject: string }> = [
  { label: 'Quadratic Formula', value: '$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$', subject: 'Algebra' },
  { label: 'Pythagorean Theorem', value: 'a^2 + b^2 = c^2', subject: 'Geometry' },
  { label: 'Area of Circle', value: 'A = pi r^2', subject: 'Geometry' },
  { label: 'Kinetic Energy', value: 'E_k = (1)/(2) m v^2', subject: 'Physics' },
  { label: 'Newton Gravitation', value: '$F = G\\frac{m_1 m_2}{r^2}$', subject: 'Physics' },
  { label: 'Ideal Gas Law', value: 'P V = n R T', subject: 'Chemistry' },
  { label: 'Combustion Reaction', value: 'CH4 + 2O2 -> CO2 + 2H2O', subject: 'Chemistry' },
  { label: 'Ammonia Equilibrium', value: 'N2 + 3H2 <=> 2NH3', subject: 'Chemistry' },
  { label: 'Standard Deviation', value: '$\\sigma = \\sqrt{\\frac{\\sum (x_i - \\mu)^2}{N}}$', subject: 'Statistics' },
  { label: 'Definite Integral', value: '$\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)$', subject: 'Calculus' },
];

/**
 * Helper to splice a snippet into a controlled input/textarea at the active selection range.
 */
export function insertMathSnippetIntoText(
  currentValue: string,
  snippet: string,
  selectionStart?: number | null,
  selectionEnd?: number | null
): { nextValue: string; nextCaretPos: number } {
  const safeVal = currentValue ?? '';
  const start = typeof selectionStart === 'number' && selectionStart >= 0 ? selectionStart : safeVal.length;
  const end = typeof selectionEnd === 'number' && selectionEnd >= start ? selectionEnd : start;
  const nextValue = safeVal.slice(0, start) + snippet + safeVal.slice(end);
  return {
    nextValue,
    nextCaretPos: start + snippet.length,
  };
}

export interface MathEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialValue?: string;
  onInsert: (formattedValue: string) => void;
  fieldLabel?: string;
}

export const MathEditorModal: React.FC<MathEditorModalProps> = ({
  isOpen,
  onClose,
  initialValue = '',
  onInsert,
  fieldLabel = 'Expression',
}) => {
  const [expression, setExpression] = useState(initialValue);
  const [activeCategory, setActiveCategory] = useState<string>('basic');
  const [blockPreview, setBlockPreview] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'unicode' | 'latex' | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setExpression(initialValue || '');
      setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
    }
  }, [isOpen, initialValue]);

  const currentCategory = useMemo(
    () => MATH_SYMBOL_CATEGORIES.find((c) => c.id === activeCategory) || MATH_SYMBOL_CATEGORIES[0],
    [activeCategory]
  );

  const unicodePreview = useMemo(() => formatMathToPlainUnicode(expression), [expression]);
  const latexEquivalent = useMemo(() => convertPlainMathToLatex(expression), [expression]);

  const handleInsertSymbol = (item: MathSymbolItem) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? expression.length;
    const end = el?.selectionEnd ?? expression.length;
    const { nextValue, nextCaretPos } = insertMathSnippetIntoText(expression, item.insert, start, end);
    const adjustedCaret = nextCaretPos - (item.cursorOffsetFromEnd ?? 0);
    setExpression(nextValue);
    setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(adjustedCaret, adjustedCaret);
      }
    }, 10);
  };

  const handleConvertPlainToLatex = () => {
    const trimmed = expression.trim();
    if (!trimmed) return;
    if (trimmed.startsWith('$') && trimmed.endsWith('$')) return;
    setExpression(`$${convertPlainMathToLatex(trimmed)}$`);
  };

  const handleCopy = async (mode: 'unicode' | 'latex') => {
    const textToCopy = mode === 'unicode' ? unicodePreview : `$${latexEquivalent}$`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 1600);
    } catch {
      // Clipboard blocked in restricted headless context
    }
  };

  const handleConfirmInsert = () => {
    if (!expression.trim()) {
      onClose();
      return;
    }
    onInsert(expression);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Sigma className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <span>Mathematical &amp; Scientific Editor</span>
        </span>
      }
      description={`Compose formulas, powers, fractions, roots, matrices, chemical equations & SI units for ${fieldLabel}. Raw source stays editable cleanly.`}
      maxWidth="4xl"
    >
      <div className="space-y-4">
        {/* Live Preview Surface */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-950/70 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live Formatted Preview
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBlockPreview((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {blockPreview ? 'Display Mode' : 'Inline Mode'}
              </button>
              <button
                type="button"
                onClick={handleConvertPlainToLatex}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 inline-flex items-center gap-1 cursor-pointer"
                title="Convert plain notation into wrapped $LaTeX$"
              >
                <ArrowRightLeft className="w-3 h-3" />
                <span>Wrap as LaTeX</span>
              </button>
            </div>
          </div>

          <div
            className={`min-h-[64px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center ${
              blockPreview ? 'justify-center text-lg' : 'justify-start text-base'
            } text-slate-900 dark:text-white overflow-x-auto`}
          >
            {expression.trim() ? (
              <MathText text={expression} block={blockPreview} />
            ) : (
              <span className="text-xs text-slate-400 italic">
                Type below (e.g. x^2 + sqrt(y^2 + 4), H2SO4 + 2NaOH -&gt; Na2SO4 + 2H2O, or (a+b)/(c+d))...
              </span>
            )}
          </div>
        </div>

        {/* Raw Source Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="qm-math-editor-source"
              className="text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Editable Formula / Notation Source
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('unicode')}
                disabled={!expression.trim()}
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                {copiedMode === 'unicode' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                <span>{copiedMode === 'unicode' ? 'Copied Unicode' : 'Copy Unicode'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy('latex')}
                disabled={!expression.trim()}
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                {copiedMode === 'latex' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                <span>{copiedMode === 'latex' ? 'Copied LaTeX' : 'Copy LaTeX'}</span>
              </button>
              {expression && (
                <button
                  type="button"
                  onClick={() => setExpression('')}
                  className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Delete className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <textarea
            id="qm-math-editor-source"
            ref={inputRef}
            rows={3}
            value={expression}
            onChange={(e) => setExpression(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleConfirmInsert();
              }
            }}
            placeholder="Example: (8/27)^(-2/3)  |  H2O + CO2 <=> H2CO3  |  sqrt(x^2 + y^2)  |  $\\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$"
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* Templates Strip */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Quick Scientific Templates</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MATH_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => setExpression(tpl.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-500 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title={`${tpl.subject}: ${tpl.value}`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Categorized Symbol Keyboard */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 overflow-hidden">
          <div
            role="tablist"
            aria-label="Symbol keyboard categories"
            className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 pt-2 gap-1"
          >
            {MATH_SYMBOL_CATEGORIES.map((cat) => {
              const active = cat.id === currentCategory.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-3 py-2 text-xs font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 dark:border-indigo-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="p-3 grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
            {currentCategory.items.map((item, idx) => (
              <button
                key={`${currentCategory.id}-${idx}`}
                type="button"
                onClick={() => handleInsertSymbol(item)}
                title={`${item.title} (${item.insert})`}
                className="min-h-[40px] px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/40 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 qol-font-math"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 flex-wrap">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Shortcut: press <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[10px]">Ctrl/Cmd + Enter</kbd> to insert.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmInsert}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <CornerDownLeft className="w-3.5 h-3.5" />
              <span>Insert Formula</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export interface MathInsertButtonProps {
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  title?: string;
  label?: string;
  className?: string;
}

export const MathInsertButton: React.FC<MathInsertButtonProps> = ({
  onClick,
  title = 'Open Mathematical & Scientific Editor (Ctrl/Cmd+Shift+M)',
  label,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-label={title}
    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[11px] font-bold transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${className}`}
  >
    <Sigma className="w-3.5 h-3.5" />
    {label && <span>{label}</span>}
  </button>
);
