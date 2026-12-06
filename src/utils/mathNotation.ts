// ============================================================================
// QUIZ-ME! — UNIFIED MATHEMATICAL, SCIENTIFIC & SYMBOL FORMATTING ENGINE
// Handles plain-text math/science auto-recognition, LaTeX/KaTeX rendering,
// chemical formulas & ionic charges, physics/SI units, context-aware symbols,
// accessible Unicode/HTML/PDF/PPTX outputs, and reversible expression handling.
// Zero duplication: single canonical module shared across UI, importers & exports.
// ============================================================================

import katex from 'katex';

const SUPERSCRIPT_CHAR_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  ' ': ' ',
  a: 'ᵃ',
  b: 'ᵇ',
  c: 'ᶜ',
  d: 'ᵈ',
  e: 'ᵉ',
  f: 'ᶠ',
  g: 'ᵍ',
  h: 'ʰ',
  i: 'ⁱ',
  j: 'ʲ',
  k: 'ᵏ',
  l: 'ˡ',
  m: 'ᵐ',
  n: 'ⁿ',
  o: 'ᵒ',
  p: 'ᵖ',
  r: 'ʳ',
  s: 'ˢ',
  t: 'ᵗ',
  u: 'ᵘ',
  v: 'ᵛ',
  w: 'ʷ',
  x: 'ˣ',
  y: 'ʸ',
  z: 'ᶻ',
  A: 'ᴬ',
  B: 'ᴮ',
  D: 'ᴰ',
  E: 'ᴱ',
  G: 'ᴳ',
  H: 'ᴴ',
  I: 'ᴵ',
  J: 'ᴶ',
  K: 'ᴷ',
  L: 'ᴸ',
  M: 'ᴹ',
  N: 'ᴺ',
  O: 'ᴼ',
  P: 'ᴾ',
  R: 'ᴿ',
  T: 'ᵀ',
  U: 'ᵁ',
  V: 'ⱽ',
  W: 'ᵂ',
};

const REVERSE_SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
  '⁼': '=',
  '⁽': '(',
  '⁾': ')',
  'ⁿ': 'n',
  'ˣ': 'x',
  'ʸ': 'y',
  'ᵃ': 'a',
  'ᵇ': 'b',
  'ᶜ': 'c',
  'ᵐ': 'm',
  'ⁱ': 'i',
};

const SUBSCRIPT_CHAR_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};

const REVERSE_SUBSCRIPT_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(SUBSCRIPT_CHAR_MAP).map(([k, v]) => [v, k])
);

const VULGAR_FRACTION_MAP: Record<string, string> = {
  '1/2': '½',
  '1/3': '⅓',
  '2/3': '⅔',
  '1/4': '¼',
  '3/4': '¾',
  '1/5': '⅕',
  '2/5': '⅖',
  '3/5': '⅗',
  '4/5': '⅘',
  '1/6': '⅙',
  '5/6': '⅚',
  '1/8': '⅛',
  '3/8': '⅜',
  '5/8': '⅝',
  '7/8': '⅞',
};

const PERIODIC_ELEMENTS = new Set([
  'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne',
  'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca',
  'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn',
  'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr', 'Rb', 'Sr', 'Y', 'Zr',
  'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn',
  'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd',
  'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb',
  'Lu', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg',
  'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th',
  'Pa', 'U', 'Np', 'Pu', 'D', 'T',
]);

// Known single-element ions with numeric oxidation magnitude before +/- (e.g. Ca2+ -> Ca²⁺, O2- -> O²⁻)
const MONATOMIC_MULTI_CHARGE_IONS = new Set([
  'Be', 'Mg', 'Ca', 'Sr', 'Ba', 'Ra', 'Fe', 'Cu', 'Zn', 'Co', 'Ni', 'Mn',
  'Cr', 'Al', 'Ga', 'Pb', 'Sn', 'Pt', 'Au', 'Hg', 'Cd', 'Ti', 'V', 'O', 'S', 'N', 'P', 'Se', 'Te',
]);

// Verified homonuclear diatomic/polyatomic formulas allowed without a second element
const HOMONUCLEAR_CHEMICALS = new Set(['H2', 'N2', 'O2', 'F2', 'Cl2', 'Br2', 'I2', 'O3', 'P4', 'S8']);

// Tech/code/prose identifiers containing element-like letters + numbers that must NEVER be formatted as chemistry
const NON_CHEMICAL_IDENTIFIERS = new Set([
  'v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v12',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p1', 'p2', 'p3', 'p4', 'q1', 'q2', 'q3', 'q4', 'q5',
  'm1', 'm2', 'm3', 'm4', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'k1', 'k2', 'n1', 'n2',
  'b2b', 'b2c', 'c2c', 'd2c', 'p2p', 'i18n', 'l10n', 'k8s', 's3', 'ec2',
  'es5', 'es6', 'html5', 'css3', 'utf8', 'utf16', 'sha1', 'sha256', 'sha512',
  'md5', 'base64', 'http2', 'http3', 'oauth2', 'saml2', 'tls1', 'tls2', 'tls3',
  'mp3', 'mp4', 'h264', 'h265', 'x86', 'x64', 'arm64', 'covid19', 'g1', 'g2', 'g3',
  'f1', 'f2', 'f3', 'f4', 's1', 's2', 't1', 't2', 't3', 'u2', 'w2',
]);

export interface MathSegment {
  type: 'text' | 'sup' | 'sub';
  content: string;
}

export type RichMathSegment =
  | { type: 'text'; content: string }
  | { type: 'sup'; content: string }
  | { type: 'sub'; content: string }
  | { type: 'katex'; latex: string; raw: string; displayMode: boolean; plainText: string }
  | { type: 'frac'; numerator: string; denominator: string; raw: string };

export function canEncodeUnicodeSuperscript(expr: string): boolean {
  if (!expr) return false;
  for (const ch of expr) {
    if (SUPERSCRIPT_CHAR_MAP[ch] === undefined) return false;
  }
  return true;
}

export function canEncodeUnicodeSubscript(expr: string): boolean {
  if (!expr) return false;
  for (const ch of expr) {
    if (SUBSCRIPT_CHAR_MAP[ch] === undefined) return false;
  }
  return true;
}

export function toUnicodeSuperscript(expr: string): string {
  return Array.from(expr)
    .map((ch) => SUPERSCRIPT_CHAR_MAP[ch] ?? ch)
    .join('');
}

export function toUnicodeSubscript(expr: string): string {
  return Array.from(expr)
    .map((ch) => SUBSCRIPT_CHAR_MAP[ch] ?? ch)
    .join('');
}

/**
 * Converts Unicode superscript runs back to ASCII `^(...)` or `^N`
 * so safe math evaluators can evaluate expressions like `2⁵` or `10⁻²`.
 */
export function normalizeSuperscriptsToCaret(input: string): string {
  if (!input) return input;
  return input.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿˣʸᵃᵇᶜᵐⁱ]+/g, (seq) => {
    const ascii = Array.from(seq)
      .map((ch) => REVERSE_SUPERSCRIPT_MAP[ch] ?? ch)
      .join('');
    if (!ascii) return seq;
    if (/^[0-9]+$/.test(ascii) || /^[a-zA-Z]$/.test(ascii)) {
      return `^${ascii}`;
    }
    if (ascii.startsWith('(') && ascii.endsWith(')')) {
      return `^${ascii}`;
    }
    return `^(${ascii})`;
  });
}

// ============================================================================
// PROTECTED SPAN SPLITTER (URLs, Emails, File Names, Code Spans/Blocks)
// ============================================================================

const PROTECTED_SPAN_REGEX =
  /(```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>()]+|\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b|\b[A-Za-z0-9_-]+\.(?:png|jpe?g|gif|svg|webp|pdf|docx?|xlsx?|csv|json|md|txt|tsx?|jsx?|py|css|html?|zip|mp3|mp4|woff2?|ttf|otf)\b)/gi;

function splitProtectedSpans(text: string): Array<{ protected: boolean; value: string }> {
  if (!text) return [];
  const result: Array<{ protected: boolean; value: string }> = [];
  let lastIdx = 0;
  PROTECTED_SPAN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = PROTECTED_SPAN_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      result.push({ protected: false, value: text.slice(lastIdx, match.index) });
    }
    result.push({ protected: true, value: match[0] });
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < text.length) {
    result.push({ protected: false, value: text.slice(lastIdx) });
  }
  return result;
}

// ============================================================================
// BALANCED DELIMITER HELPERS (No regex backtracking failures on nested groups)
// ============================================================================

function findMatchingDelimiter(
  str: string,
  openIdx: number,
  openChar: string,
  closeChar: string
): number {
  if (str[openIdx] !== openChar) return -1;
  let depth = 0;
  for (let i = openIdx; i < str.length; i++) {
    if (str[i] === openChar) depth++;
    else if (str[i] === closeChar) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function escapeHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ============================================================================
// CHEMICAL FORMULA & ION RECOGNIZER
// ============================================================================

interface ChemPiece {
  kind: 'text' | 'sub' | 'sup';
  value: string;
}

function tokenizeChemicalFormulaBody(rawToken: string): ChemPiece[] | null {
  if (!rawToken) return null;
  if (NON_CHEMICAL_IDENTIFIERS.has(rawToken.toLowerCase())) return null;

  // Handle optional leading hydrate dot or coefficient? Let's parse core formula + optional charge
  // e.g. H2O, CO2, H2SO4, Ca(OH)2, Ca(OH)_2, (NH4)2SO4, NH4+, SO4^2-, Ca2+, Fe3+, O2-, CH3COO-, H_2O
  let working = rawToken.trim();
  let explicitCharge: string | null = null;

  // Explicit caret charge: SO4^2-, Fe^3+, CO3^(2-), SO4^{2-}, NH4^+
  const caretChargeMatch = working.match(/^(.+?)\^(?:\{([0-9]*[+-])\}|\(([0-9]*[+-])\)|([0-9]*[+-]))$/);
  if (caretChargeMatch) {
    working = caretChargeMatch[1];
    explicitCharge = caretChargeMatch[2] || caretChargeMatch[3] || caretChargeMatch[4];
  } else {
    // Trailing paren charge: SO4(2-)
    const parenChargeMatch = working.match(/^(.+?)\(([0-9]+[+-])\)$/);
    if (parenChargeMatch) {
      working = parenChargeMatch[1];
      explicitCharge = parenChargeMatch[2];
    }
  }

  // Strip underscore before digits inside chemical tokens like H_2O or Ca(OH)_2
  const normalizedWorking = working.replace(/_(?:\{([0-9]+)\}|([0-9]+))/g, '$1$2');

  // Parse element tokens, parenthesized groups, and counts
  let i = 0;
  let elementCount = 0;
  let hasDigit = false;
  let singleElementSym = '';
  const pieces: ChemPiece[] = [];
  const pushPiece = (kind: 'text' | 'sub' | 'sup', value: string) => {
    if (!value) return;
    const last = pieces[pieces.length - 1];
    if (last && last.kind === kind) last.value += value;
    else pieces.push({ kind, value });
  };

  while (i < normalizedWorking.length) {
    const ch = normalizedWorking[i];

    if (ch === '(' || ch === '[' || ch === ')' || ch === ']') {
      pushPiece('text', ch);
      i++;
      if ((ch === ')' || ch === ']') && i < normalizedWorking.length && /[0-9]/.test(normalizedWorking[i])) {
        let num = '';
        while (i < normalizedWorking.length && /[0-9]/.test(normalizedWorking[i])) {
          num += normalizedWorking[i++];
        }
        hasDigit = true;
        pushPiece('sub', num);
      }
      continue;
    }

    // Trailing +/- charge without caret
    if ((ch === '+' || ch === '-') && i === normalizedWorking.length - 1 && !explicitCharge) {
      explicitCharge = ch;
      i++;
      break;
    }

    // Element symbol: Uppercase + optional lowercase
    if (/[A-Z]/.test(ch)) {
      let sym = ch;
      if (i + 1 < normalizedWorking.length && /[a-z]/.test(normalizedWorking[i + 1])) {
        const two = ch + normalizedWorking[i + 1];
        if (PERIODIC_ELEMENTS.has(two)) {
          sym = two;
        }
      }
      if (!PERIODIC_ELEMENTS.has(sym)) {
        return null;
      }
      elementCount++;
      singleElementSym = sym;
      pushPiece('text', sym);
      i += sym.length;

      // Read digits immediately after element
      if (i < normalizedWorking.length && /[0-9]/.test(normalizedWorking[i])) {
        let digits = '';
        while (i < normalizedWorking.length && /[0-9]/.test(normalizedWorking[i])) {
          digits += normalizedWorking[i++];
        }

        // Check if these digits are immediately followed by a trailing + or - charge at the very end
        // e.g. Ca2+ -> Ca²⁺, Fe3+ -> Fe³⁺, O2- -> O²⁻ vs polyatomic NH4+ -> NH₄⁺
        if (
          !explicitCharge &&
          i === normalizedWorking.length - 1 &&
          (normalizedWorking[i] === '+' || normalizedWorking[i] === '-') &&
          elementCount === 1 &&
          MONATOMIC_MULTI_CHARGE_IONS.has(sym) &&
          Number(digits) >= 2 &&
          Number(digits) <= 7
        ) {
          explicitCharge = `${digits}${normalizedWorking[i]}`;
          i++;
          break;
        }

        hasDigit = true;
        pushPiece('sub', digits);
      }
      continue;
    }

    // Center dot hydrate separator like CuSO4·5H2O or Na2CO3.10H2O
    if (ch === '·' || ch === '*') {
      pushPiece('text', '·');
      i++;
      while (i < normalizedWorking.length && /[0-9]/.test(normalizedWorking[i])) {
        pushPiece('text', normalizedWorking[i++]);
      }
      continue;
    }

    return null;
  }

  if (i !== normalizedWorking.length) return null;

  if (explicitCharge) {
    pushPiece('sup', explicitCharge);
  }

  // Validation gates so normal English words/variables (e.g. "I", "In", "No", "As", "At", "Be", "He", "Me" etc.) never match:
  // Must have EITHER a charge OR >= 2 distinct element tokens with a digit OR verified homonuclear molecule (H2, O2, N2, Cl2, O3...)
  if (explicitCharge) {
    // Reject ambiguous 1-letter lowercase/prose like "A+" (grade!) or "B-" (grade!) or "C+" / "C-"
    if (elementCount === 1 && ['A', 'B', 'C', 'D', 'F'].includes(singleElementSym) && !hasDigit && /^[+-]$/.test(explicitCharge)) {
      return null;
    }
    // Single element charge like Na+, K+, H+, Cl-, Ca2+, Fe3+, O2- -> only valid if real chemical element and either multi-char symbol or common single-letter ion H+, K+, F-, I-, N3-, O2-, S2-, P3-
    const COMMON_SINGLE_IONS = new Set(['H', 'K', 'F', 'I', 'N', 'O', 'S', 'P']);
    if (elementCount === 1 && singleElementSym.length === 1 && !COMMON_SINGLE_IONS.has(singleElementSym) && !hasDigit) {
      return null;
    }
    return pieces;
  }

  if (!hasDigit) return null;

  if (elementCount === 1) {
    const bare = normalizedWorking.replace(/[^A-Za-z0-9]/g, '');
    return HOMONUCLEAR_CHEMICALS.has(bare) ? pieces : null;
  }

  // Multi-element formula with digits (e.g., H2O, CO2, H2SO4, C6H12O6, NaCl with digit like Fe2O3)
  return pieces;
}

// ============================================================================
// CONTEXT-AWARE MATH SYMBOLS & GREEK WORDS
// ============================================================================

const MATH_WORD_SYMBOLS: Array<{ pattern: RegExp; symbol: string; requireStrongContext: boolean }> = [
  // Multi-word relational & logical phrases (longest first)
  { pattern: /\bnot equal to\b/gi, symbol: '≠', requireStrongContext: true },
  { pattern: /\bless than or equal to\b/gi, symbol: '≤', requireStrongContext: true },
  { pattern: /\bgreater than or equal to\b/gi, symbol: '≥', requireStrongContext: true },
  { pattern: /\bapproximately equal to\b/gi, symbol: '≈', requireStrongContext: true },
  { pattern: /\bplus or minus\b/gi, symbol: '±', requireStrongContext: true },
  { pattern: /\bif and only if\b/gi, symbol: '⇔', requireStrongContext: true },
  { pattern: /\bdoes not belong to\b|\bnot belongs to\b/gi, symbol: '∉', requireStrongContext: true },
  { pattern: /\bbelongs to\b/gi, symbol: '∈', requireStrongContext: true },
  { pattern: /\bempty set\b/gi, symbol: '∅', requireStrongContext: true },
  // Greek letters & infinity
  { pattern: /\binfinity\b/gi, symbol: '∞', requireStrongContext: true },
  { pattern: /\btherefore\b/gi, symbol: '∴', requireStrongContext: true },
  { pattern: /\bbecause\b/gi, symbol: '∵', requireStrongContext: true },
  { pattern: /\bimplies\b/gi, symbol: '⇒', requireStrongContext: true },
  { pattern: /\bunion\b/gi, symbol: '∪', requireStrongContext: true },
  { pattern: /\bintersection\b/gi, symbol: '∩', requireStrongContext: true },
  { pattern: /\btheta\b/gi, symbol: 'θ', requireStrongContext: true },
  { pattern: /\balpha\b/gi, symbol: 'α', requireStrongContext: true },
  { pattern: /\bbeta\b/gi, symbol: 'β', requireStrongContext: true },
  { pattern: /\bgamma\b/gi, symbol: 'γ', requireStrongContext: true },
  { pattern: /\bDelta\b/g, symbol: 'Δ', requireStrongContext: true },
  { pattern: /\bdelta\b/gi, symbol: 'δ', requireStrongContext: true },
  { pattern: /\bSigma\b/g, symbol: 'Σ', requireStrongContext: true },
  { pattern: /\bsigma\b/gi, symbol: 'σ', requireStrongContext: true },
  { pattern: /\blambda\b/gi, symbol: 'λ', requireStrongContext: true },
  { pattern: /\bOmega\b/g, symbol: 'Ω', requireStrongContext: true },
  { pattern: /\bomega\b/gi, symbol: 'ω', requireStrongContext: true },
  { pattern: /\bphi\b/gi, symbol: 'φ', requireStrongContext: true },
  { pattern: /\bpi\b/gi, symbol: 'π', requireStrongContext: true },
];

function isMathematicalNeighborContext(source: string, matchStart: number, matchEnd: number, matchedLower: string): boolean {
  const before = source.slice(Math.max(0, matchStart - 28), matchStart);
  const after = source.slice(matchEnd, Math.min(source.length, matchEnd + 28));
  const trimmedBefore = before.trimEnd();
  const trimmedAfter = after.trimStart();

  // Common prose traps to block unconditionally
  if (matchedLower === 'union' && /\b(european|labor|labour|credit|trade|state of the|student)\s*$/i.test(before)) return false;
  if (matchedLower === 'intersection' && /\b(traffic|street|road|four-way)\s*$/i.test(before)) return false;
  if (matchedLower === 'infinity' && /^\s*(pool|pools|and beyond|stone|war)\b/i.test(after)) return false;
  if ((matchedLower === 'alpha' || matchedLower === 'beta' || matchedLower === 'gamma' || matchedLower === 'delta') &&
      /^\s*(version|release|test|testing|build|airlines|variant|particle|decay|rays?|waves?)\b/i.test(after)) {
    // Allow "alpha + beta", "alpha = ...", keep "beta version", "delta variant", "alpha release", etc.
    if (/^\s*(version|release|test|testing|build|airlines|variant|waves?)\b/i.test(after)) return false;
  }
  if (matchedLower === 'because' || matchedLower === 'therefore') {
    // Only convert therefore/because when immediately adjacent to math equation/symbolic expression
    // e.g. "x = 2, therefore x^2 = 4" or "∴ x = 5" or "x > 0 therefore x + 1 > 1"
    const hasMathBefore = /[=<>±≠≤≥≈√∑∫πθ∞⁰¹²³⁴⁵⁶⁷⁸⁹\+\-\*\/\^]\s*[A-Za-z0-9()]*[,;:\s]*$/.test(trimmedBefore);
    const hasMathAfter = /^[A-Za-z0-9(]\s*(?:[=<>±≠≤≥≈\+\-\*\/\^]|²|³)/.test(trimmedAfter) || /^[=<>]/.test(trimmedAfter);
    // Do not replace narrative sentences like "because it rained" or "Because the sample..."
    if (matchedLower === 'because') {
      return hasMathBefore && hasMathAfter;
    }
    return hasMathBefore && hasMathAfter;
  }
  if (matchedLower === 'if and only if') {
    const symBefore = /(?:[A-Z0-9)]|[a-z]\([a-z0-9,]+\)|[=<>≠≤≥])\s*$/.test(trimmedBefore);
    const symAfter = /^(?:[A-Z0-9(]|[a-z]\([a-z0-9,]+\)|[a-z0-9]+\s*[=<>≠≤≥])/.test(trimmedAfter);
    return symBefore && symAfter;
  }
  if (matchedLower === 'implies') {
    const symBefore = /(?:[A-Z0-9)]|[=<>≠≤≥\+\-\*\/\^])\s*$/.test(trimmedBefore);
    const symAfter = /^(?:[A-Z0-9(]|[a-z0-9]+\s*[=<>≠≤≥\+\-\*\/\^])/.test(trimmedAfter);
    return symBefore && symAfter;
  }
  if (matchedLower === 'belongs to' || matchedLower === 'does not belong to' || matchedLower === 'not belongs to') {
    const varBefore = /(?:^|[\s(,])[a-zA-Z0-9]+\s*$/.test(trimmedBefore);
    const setAfter = /^(?:[A-Z]|ℝ|ℤ|ℕ|ℚ|ℂ|\{)/.test(trimmedAfter);
    return varBefore && setAfter;
  }
  if (matchedLower === 'union' || matchedLower === 'intersection') {
    const setBefore = /(?:[A-Z]|\})\s*$/.test(trimmedBefore);
    const setAfter = /^(?:[A-Z]|\{)/.test(trimmedAfter);
    return setBefore && setAfter;
  }
  if (matchedLower === 'empty set') {
    return /[=∈∉∪∩⊆⊂≠]\s*$/.test(trimmedBefore) || /^\s*[=∈∉∪∩⊆⊂≠]/.test(trimmedAfter) || /\bset\b/i.test(before);
  }

  // Relational phrases like "x not equal to 0", "x less than or equal to 5", "plus or minus 3"
  if (
    matchedLower === 'not equal to' ||
    matchedLower === 'less than or equal to' ||
    matchedLower === 'greater than or equal to' ||
    matchedLower === 'approximately equal to' ||
    matchedLower === 'plus or minus'
  ) {
    const mathL = /[A-Za-z0-9πθ)\]}]\s*$/.test(trimmedBefore);
    const mathR = /^[+-]?[A-Za-z0-9πθ({\[]/.test(trimmedAfter);
    if (matchedLower === 'plus or minus') {
      // Avoid prose like "takes 5 minutes, plus or minus a few seconds" -> require short math token after or '=' before
      return (/^[\s]*[0-9a-zA-Z√(]/.test(trimmedAfter) && (/[=√\(]/.test(trimmedBefore) || /^\d/.test(trimmedAfter)));
    }
    return mathL && mathR && (/^[a-zA-Z0-9]$/.test(trimmedBefore.slice(-1)) || /[0-9=<>()+\-*/^]/.test(before + after));
  }

  // Greek letters / pi / infinity
  const opBefore = /(?:[=<>+\-*/^({[,:]|\b(?:sin|cos|tan|csc|sec|cot|arcsin|arccos|arctan|log|ln|lim|angle|rad|radians|degrees|area|circumference|radius|circle|slope|from|to|->|→|approaches)\s*|\d\s*)$/i.test(
    trimmedBefore
  );
  const opAfter = /^(?:[=<>+\-*/^)\]},°:;]|\s*(?:=|<|>|\+|-|\*|\/|\^|rad|radians|degrees|r\b|\bto\b|\band\b|\bor\b|\d))/i.test(
    trimmedAfter
  );

  // Also check explicit "pi" followed by single variable like "2 pi r" or "pi r^2"
  if (matchedLower === 'pi' && /\bpi\s+[rRhHdDt]\b/.test(source.slice(matchStart, matchEnd + 6))) {
    return true;
  }

  return opBefore || opAfter;
}

/**
 * Replaces unambiguous math symbolic operators (`!=`, `<=`, `>=`, `<=>`, `->`, `+-`, `~=` and contextual math words)
 * inside non-protected text segments while preserving ordinary English prose.
 */
export function applyContextAwareMathSymbols(text: string): string {
  if (!text) return text;
  let out = text;

  // Multi-char operators in non-code segments
  out = out
    .replace(/(?<=[A-Za-z0-9)\]}πθ∞\s])!=(?=[A-Za-z0-9(\[{+\-πθ∞\s])/g, '≠')
    .replace(/(?<=[A-Za-z0-9)\]}πθ∞\s])<=(?=[A-Za-z0-9(\[{+\-πθ∞\s])/g, '≤')
    .replace(/(?<=[A-Za-z0-9)\]}πθ∞\s])>=(?=[A-Za-z0-9(\[{+\-πθ∞\s])/g, '≥')
    .replace(/(?<=[A-Za-z0-9)\]}πθ∞\s])~=(?=[A-Za-z0-9(\[{+\-πθ∞\s])/g, '≈')
    .replace(/\s*\+\/-\s*|\s*\+-\s*(?=\d|[a-zA-Z√(])/g, ' ± ')
    .replace(/(?<=\S)\s*<=>\s*(?=\S)/g, (m, offset, fullStr) => {
      // Reversible chemical reaction vs logical equivalence: if chemical tokens nearby use ⇌, else ⇔
      const nearby = fullStr.slice(Math.max(0, offset - 25), Math.min(fullStr.length, offset + 25));
      if (/\b(?:H2|O2|N2|NH3|CO2|H2O|CH4|NO2|N2O4|aq|\(g\)|\(l\)|\(s\))/.test(nearby)) {
        return ' ⇌ ';
      }
      return ' ⇔ ';
    })
    .replace(/(?<=[A-Za-z0-9)\]}])\s*->\s*(?=[A-Za-z0-9(\[{+-]|infinity|∞)/gi, ' → ')
    .replace(/(?<=[A-Za-z0-9)\]}])\s*=>\s*(?=[A-Za-z0-9(\[{+-])/g, ' ⇒ ')
    // Scientific notation 6.02e23 or 1.6e-19 (careful not to match words or hex)
    .replace(/\b(\d+(?:\.\d+)?)[eE]([+-]?\d+)\b/g, (_m, mantissa, exp) => `${mantissa} × 10^(${exp})`)
    // SI product units like "kg m/s" or "N m" when obviously physics unit chains
    .replace(/\b(kg|N|J|W|m|s)\s+(?=(?:m\/s(?:\^?\d)?|s\^-?\d|m\^-?\d|K\^-?\d|mol\^-?\d)\b)/g, '$1·')
    // Temperature shorthand: 25 degC -> 25 °C
    .replace(/(\d+(?:\.\d+)?)\s*deg\s*([CFK])\b/gi, (_, val, unit) => `${val} °${unit.toUpperCase()}`);

  // Context-aware math words & Greek names
  for (const rule of MATH_WORD_SYMBOLS) {
    rule.pattern.lastIndex = 0;
    let result = '';
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(out)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const matchedLower = match[0].toLowerCase();
      if (!rule.requireStrongContext || isMathematicalNeighborContext(out, start, end, matchedLower)) {
        result += out.slice(lastIndex, start) + rule.symbol;
      } else {
        result += out.slice(lastIndex, end);
      }
      lastIndex = end;
    }
    if (lastIndex > 0) {
      out = result + out.slice(lastIndex);
    }
  }

  return out;
}

// ============================================================================
// LEGACY COMPATIBLE UNICODE & SEGMENT EXPORTS
// ============================================================================

// Match caret exponents that follow a valid math base (letter, digit, closing bracket/paren, Unicode symbol)
const SUPERSCRIPT_REGEX =
  /(?<=[A-Za-z0-9)\]}πθασβγδλωΩφ∞₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹])\^(?:\{([^{}]+)\}|\(([^()]+)\)|([+-]?\d+(?:\.\d+)?|[A-Za-z]+))/g;

// Match mathematical/chemical subscripts (e.g. log_2, H_2O, CO_2, F_x, x_1, T_n, ∫_0, a_{n-1})
// Deliberately avoids normal English/code snake_case identifiers like quiz_title or user_name.
const SUBSCRIPT_REGEX =
  /(?<=\b(?:log|ln|lim|sum|prod|max|min|det|∫|F|R|V|I|P|E|T|S|Q|U|K|C|H|O|N|a|b|c|d|g|k|m|n|p|q|r|u|v|w|x|y|z|Na|Ca|Mg|Fe|Al|Cu|Zn|CO|SO|NO|NH|CH|OH|μ|σ|Δ|θ)|[∫∑∏])_(?:\{([^{}]+)\}|(\d+)(?![a-z_])|([a-z]|parallel|total|net|max|min|eff|eq|in|out|initial|final|rms)\b)/g;

/**
 * Formats caret exponents & math subscripts into clean Unicode superscripts/subscripts
 * while leaving URLs and inline code spans intact.
 */
export function formatIndicesUnicode(text: string): string {
  if (!text || (!text.includes('^') && !text.includes('_'))) return text;

  const protectedParts = text.split(/(`[^`]+`|https?:\/\/[^\s)]+)/g);

  return protectedParts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;

      let out = part.replace(SUPERSCRIPT_REGEX, (_match, braced, parens, simple) => {
        const exp = (braced ?? parens ?? simple ?? '').trim();
        if (!exp) return _match;
        if (canEncodeUnicodeSuperscript(exp)) {
          return toUnicodeSuperscript(exp);
        }
        if (exp.includes('/')) {
          return `^(${exp})`;
        }
        return toUnicodeSuperscript(exp);
      });

      out = out.replace(SUBSCRIPT_REGEX, (_match, braced: string | undefined, simple: string | undefined, wordSub: string | undefined) => {
        const sub: string = (braced ?? simple ?? wordSub ?? '').trim();
        if (!sub) return _match;
        const canSub = Array.from(sub).every((ch) => SUBSCRIPT_CHAR_MAP[ch] !== undefined);
        return canSub ? toUnicodeSubscript(sub) : _match;
      });

      return out;
    })
    .join('');
}

/**
 * Parses text into segments for React rendering with real <sup> and <sub> elements.
 * Unlike Unicode-only conversion, HTML <sup> supports fractions like (8/27)^(-2/3),
 * trigonometric exponents like e^(tan x), and complex algebraic powers.
 */
export function parseMathSegments(text: string): MathSegment[] {
  if (!text) return [];
  if (!text.includes('^') && !text.includes('_')) {
    return [{ type: 'text', content: text }];
  }

  const protectedParts = text.split(/(`[^`]+`|https?:\/\/[^\s)]+)/g);
  const segments: MathSegment[] = [];

  const pushText = (chunk: string) => {
    if (!chunk) return;
    const last = segments[segments.length - 1];
    if (last && last.type === 'text') {
      last.content += chunk;
    } else {
      segments.push({ type: 'text', content: chunk });
    }
  };

  for (let pIdx = 0; pIdx < protectedParts.length; pIdx++) {
    const part = protectedParts[pIdx];
    if (!part) continue;
    if (pIdx % 2 === 1) {
      pushText(part);
      continue;
    }

    let cursor = 0;
    while (cursor < part.length) {
      SUPERSCRIPT_REGEX.lastIndex = cursor;
      SUBSCRIPT_REGEX.lastIndex = cursor;

      const supMatch = SUPERSCRIPT_REGEX.exec(part);
      const subMatch = SUBSCRIPT_REGEX.exec(part);

      const nextSupIdx = supMatch ? supMatch.index : Number.POSITIVE_INFINITY;
      const nextSubIdx = subMatch ? subMatch.index : Number.POSITIVE_INFINITY;

      if (nextSupIdx === Number.POSITIVE_INFINITY && nextSubIdx === Number.POSITIVE_INFINITY) {
        pushText(part.slice(cursor));
        break;
      }

      if (nextSupIdx <= nextSubIdx && supMatch) {
        if (supMatch.index > cursor) {
          pushText(part.slice(cursor, supMatch.index));
        }
        const rawExp = (supMatch[1] ?? supMatch[2] ?? supMatch[3] ?? '').trim();
        segments.push({ type: 'sup', content: rawExp });
        cursor = supMatch.index + supMatch[0].length;
      } else if (subMatch) {
        if (subMatch.index > cursor) {
          pushText(part.slice(cursor, subMatch.index));
        }
        const rawSub = (subMatch[1] ?? subMatch[2] ?? subMatch[3] ?? '').trim();
        segments.push({ type: 'sub', content: rawSub });
        cursor = subMatch.index + subMatch[0].length;
      }
    }
  }

  return segments;
}

// ============================================================================
// LATEX & KATEX RENDERING + PLAIN MATH CONVERSION
// ============================================================================

export function looksLikeLatexDelimiterOrCommand(text: string): boolean {
  if (!text) return false;
  return /\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\\(?:frac|sqrt|sum|int|prod|lim|begin|cdot|times|div|pm|neq|leq|geq|approx|pi|theta|alpha|beta|gamma|delta|sigma|lambda|omega|infty|rightarrow|leftrightarrow|Rightarrow|Leftrightarrow|in|notin|cup|cap|emptyset|therefore|because|partial|vec)\b/.test(
    text
  );
}

/**
 * Safely renders LaTeX string to sanitized HTML+MathML using KaTeX.
 * Never throws on malformed input (`throwOnError: false`) and disables dangerous HTML/links (`trust: false`).
 */
export function renderLatexToKatexHtml(latex: string, displayMode = false): string {
  const cleanLatex = (latex || '').trim();
  if (!cleanLatex) return '';
  try {
    return katex.renderToString(cleanLatex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return escapeHtml(cleanLatex);
  }
}

/**
 * Converts plain-text algebraic expressions into KaTeX-compatible LaTeX.
 * E.g. "(a+b)/(c+d)" -> "\frac{a+b}{c+d}", "sqrt(x^2+4)" -> "\sqrt{x^2+4}", "root(3, 27)" -> "\sqrt[3]{27}"
 */
export function convertPlainMathToLatex(expr: string): string {
  if (!expr) return '';
  let out = expr.trim();

  // Convert Unicode superscripts & subscripts back so LaTeX groups them properly
  out = normalizeSuperscriptsToCaret(out);
  out = out.replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, (seq) => {
    const ascii = Array.from(seq).map((ch) => REVERSE_SUBSCRIPT_MAP[ch] ?? ch).join('');
    return `_{${ascii}}`;
  });

  // Replace ^(group) and _(group) with ^{group} and _{group} (balanced)
  let safety = 0;
  while (safety++ < 16) {
    const supParenIdx = out.search(/\^\(/);
    if (supParenIdx === -1) break;
    const close = findMatchingDelimiter(out, supParenIdx + 1, '(', ')');
    if (close === -1) break;
    const inner = out.slice(supParenIdx + 2, close);
    out = `${out.slice(0, supParenIdx)}^{${inner}}${out.slice(close + 1)}`;
  }

  safety = 0;
  while (safety++ < 16) {
    const subParenIdx = out.search(/_\(/);
    if (subParenIdx === -1) break;
    const close = findMatchingDelimiter(out, subParenIdx + 1, '(', ')');
    if (close === -1) break;
    const inner = out.slice(subParenIdx + 2, close);
    out = `${out.slice(0, subParenIdx)}_{${inner}}${out.slice(close + 1)}`;
  }

  // Handle root(n, expr) and nthroot(n, expr)
  safety = 0;
  while (safety++ < 12) {
    const m = /\b(?:nth)?root\s*\(/i.exec(out);
    if (!m) break;
    const openIdx = out.indexOf('(', m.index);
    const closeIdx = findMatchingDelimiter(out, openIdx, '(', ')');
    if (closeIdx === -1) break;
    const inner = out.slice(openIdx + 1, closeIdx);
    const commaIdx = inner.indexOf(',');
    if (commaIdx !== -1) {
      const deg = inner.slice(0, commaIdx).trim();
      const radicand = convertPlainMathToLatex(inner.slice(commaIdx + 1).trim());
      out = `${out.slice(0, m.index)}\\sqrt[${deg}]{${radicand}}${out.slice(closeIdx + 1)}`;
    } else {
      out = `${out.slice(0, m.index)}\\sqrt{${convertPlainMathToLatex(inner)}}${out.slice(closeIdx + 1)}`;
    }
  }

  // Handle sqrt(...) and √(...)
  safety = 0;
  while (safety++ < 16) {
    const m = /(?:sqrt|√)\s*\(/i.exec(out);
    if (!m) break;
    const openIdx = out.indexOf('(', m.index);
    const closeIdx = findMatchingDelimiter(out, openIdx, '(', ')');
    if (closeIdx === -1) break;
    const inner = convertPlainMathToLatex(out.slice(openIdx + 1, closeIdx));
    out = `${out.slice(0, m.index)}\\sqrt{${inner}}${out.slice(closeIdx + 1)}`;
  }
  out = out.replace(/∛\s*([A-Za-z0-9]+)/g, '\\sqrt[3]{$1}');
  out = out.replace(/√\s*([A-Za-z0-9]+)/g, '\\sqrt{$1}');

  // Handle balanced complex fractions: (num)/(den) or (num)/den or num/(den)
  safety = 0;
  while (safety++ < 16) {
    const slashIdx = out.indexOf('/');
    if (slashIdx === -1) break;
    // Skip LaTeX commands already handled if needed
    let leftStart = slashIdx - 1;
    let rightEnd = slashIdx + 1;

    while (leftStart >= 0 && out[leftStart] === ' ') leftStart--;
    while (rightEnd < out.length && out[rightEnd] === ' ') rightEnd++;
    if (leftStart < 0 || rightEnd >= out.length) break;

    let numRaw = '';
    if (out[leftStart] === ')') {
      // Find matching '(' backwards
      let depth = 0;
      let i = leftStart;
      for (; i >= 0; i--) {
        if (out[i] === ')') depth++;
        else if (out[i] === '(') {
          depth--;
          if (depth === 0) break;
        }
      }
      if (depth !== 0) break;
      numRaw = out.slice(i + 1, leftStart);
      leftStart = i;
    } else {
      // Scan simple math term leftwards (letters, digits, ^, _, {}, .)
      let i = leftStart;
      while (i >= 0 && /[A-Za-z0-9^_{}.\\πθ]/.test(out[i])) {
        if (out[i] === '}') {
          let depth = 0;
          while (i >= 0) {
            if (out[i] === '}') depth++;
            else if (out[i] === '{') {
              depth--;
              if (depth === 0) break;
            }
            i--;
          }
        }
        i--;
      }
      i++;
      if (i > leftStart) break;
      numRaw = out.slice(i, leftStart + 1);
      leftStart = i;
    }

    let denRaw = '';
    if (out[rightEnd] === '(') {
      const close = findMatchingDelimiter(out, rightEnd, '(', ')');
      if (close === -1) break;
      denRaw = out.slice(rightEnd + 1, close);
      rightEnd = close + 1;
    } else {
      let i = rightEnd;
      while (i < out.length && /[A-Za-z0-9^_{}.\\πθ]/.test(out[i])) {
        if (out[i] === '{') {
          const close = findMatchingDelimiter(out, i, '{', '}');
          if (close !== -1) {
            i = close + 1;
            continue;
          }
        }
        i++;
      }
      if (i === rightEnd) break;
      denRaw = out.slice(rightEnd, i);
      rightEnd = i;
    }

    if (!numRaw || !denRaw) break;
    out = `${out.slice(0, leftStart)}\\frac{${numRaw}}{${denRaw}}${out.slice(rightEnd)}`;
  }

  // Greek/operator translations into LaTeX
  out = out
    .replace(/×/g, '\\times ')
    .replace(/÷/g, '\\div ')
    .replace(/·/g, '\\cdot ')
    .replace(/±/g, '\\pm ')
    .replace(/≠|!=/g, '\\neq ')
    .replace(/≤|<=/g, '\\leq ')
    .replace(/≥|>=/g, '\\geq ')
    .replace(/≈|~=/g, '\\approx ')
    .replace(/∞/g, '\\infty ')
    .replace(/π/g, '\\pi ')
    .replace(/θ/g, '\\theta ')
    .replace(/α/g, '\\alpha ')
    .replace(/β/g, '\\beta ')
    .replace(/γ/g, '\\gamma ')
    .replace(/δ/g, '\\delta ')
    .replace(/Δ/g, '\\Delta ')
    .replace(/σ/g, '\\sigma ')
    .replace(/Σ/g, '\\Sigma ')
    .replace(/λ/g, '\\lambda ')
    .replace(/μ/g, '\\mu ')
    .replace(/ω/g, '\\omega ')
    .replace(/Ω/g, '\\Omega ')
    .replace(/φ/g, '\\phi ')
    .replace(/∈/g, '\\in ')
    .replace(/∉/g, '\\notin ')
    .replace(/∪/g, '\\cup ')
    .replace(/∩/g, '\\cap ')
    .replace(/∅/g, '\\emptyset ')
    .replace(/⇒|=>/g, '\\Rightarrow ')
    .replace(/⇔|<=>/g, '\\Leftrightarrow ')
    .replace(/→|->/g, '\\to ')
    .replace(/∴/g, '\\therefore ')
    .replace(/∵/g, '\\because ')
    .replace(/\b(sin|cos|tan|csc|sec|cot|arcsin|arccos|arctan|ln|log|lim|det)\b(?=\s*[\(\^_])/g, '\\$1');

  return out;
}

// ============================================================================
// UNIFIED RICH MATH TOKENIZER (For <MathText />, Exports & Migration)
// ============================================================================

function isLikelyCurrencyDollar(source: string, openDollarIdx: number, closeDollarIdx: number): boolean {
  const inner = source.slice(openDollarIdx + 1, closeDollarIdx);
  if (!inner || inner.startsWith(' ') || inner.endsWith(' ')) return true;
  if (/^\d+(?:,\d{3})*(?:\.\d+)?$/.test(inner.trim())) return true;
  if (/^\d+(?:[.,]\d+)?\s*(?:and|to|-|or)\s*$/.test(inner)) return true;
  // Example: "$5 and $10" -> inner = "5 and ", ends with space -> already caught!
  // Example: "$5-$10" -> inner = "5-" -> ends with '-' followed by digit after close?
  const afterClose = source.slice(closeDollarIdx + 1);
  if (/^\d/.test(afterClose) && /^\d/.test(inner)) return true;
  return false;
}

function tokenizeUnprotectedText(chunk: string): RichMathSegment[] {
  if (!chunk) return [];
  const segments: RichMathSegment[] = [];

  const pushText = (val: string) => {
    if (!val) return;
    const last = segments[segments.length - 1];
    if (last && last.type === 'text') last.content += val;
    else segments.push({ type: 'text', content: val });
  };

  // Step 1: Extract explicit LaTeX blocks ($$...$$, \[...\], \(...\), $...$) and standalone LaTeX (\frac{}, \sqrt{}, \begin{}...\end{})
  const latexOrMathBlocks: Array<{ start: number; end: number; latex: string; raw: string; displayMode: boolean }> = [];

  let i = 0;
  while (i < chunk.length) {
    // 1a. $$...$$ display math
    if (chunk[i] === '$' && chunk[i + 1] === '$') {
      const end = chunk.indexOf('$$', i + 2);
      if (end !== -1 && end > i + 2) {
        latexOrMathBlocks.push({
          start: i,
          end: end + 2,
          latex: chunk.slice(i + 2, end).trim(),
          raw: chunk.slice(i, end + 2),
          displayMode: true,
        });
        i = end + 2;
        continue;
      }
    }

    // 1b. \[...\] display math
    if (chunk[i] === '\\' && chunk[i + 1] === '[') {
      const end = chunk.indexOf('\\]', i + 2);
      if (end !== -1 && end > i + 2) {
        latexOrMathBlocks.push({
          start: i,
          end: end + 2,
          latex: chunk.slice(i + 2, end).trim(),
          raw: chunk.slice(i, end + 2),
          displayMode: true,
        });
        i = end + 2;
        continue;
      }
    }

    // 1c. \(...\) inline math
    if (chunk[i] === '\\' && chunk[i + 1] === '(') {
      const end = chunk.indexOf('\\)', i + 2);
      if (end !== -1 && end > i + 2) {
        latexOrMathBlocks.push({
          start: i,
          end: end + 2,
          latex: chunk.slice(i + 2, end).trim(),
          raw: chunk.slice(i, end + 2),
          displayMode: false,
        });
        i = end + 2;
        continue;
      }
    }

    // 1d. $...$ inline LaTeX (excluding currency like "$5 and $10")
    if (chunk[i] === '$' && chunk[i + 1] !== '$' && (i === 0 || chunk[i - 1] !== '\\')) {
      const end = chunk.indexOf('$', i + 1);
      if (end !== -1 && end > i + 1 && !chunk.slice(i + 1, end).includes('\n')) {
        if (!isLikelyCurrencyDollar(chunk, i, end)) {
          latexOrMathBlocks.push({
            start: i,
            end: end + 1,
            latex: chunk.slice(i + 1, end).trim(),
            raw: chunk.slice(i, end + 1),
            displayMode: false,
          });
          i = end + 1;
          continue;
        }
      }
    }

    // 1e. \begin{pmatrix|bmatrix|vmatrix|matrix|aligned}...\end{...}
    if (chunk.startsWith('\\begin{', i)) {
      const envMatch = /^\\begin\{(pmatrix|bmatrix|vmatrix|Bmatrix|matrix|aligned|cases)\}/.exec(chunk.slice(i));
      if (envMatch) {
        const endTag = `\\end{${envMatch[1]}}`;
        const end = chunk.indexOf(endTag, i + envMatch[0].length);
        if (end !== -1) {
          const full = chunk.slice(i, end + endTag.length);
          latexOrMathBlocks.push({
            start: i,
            end: end + endTag.length,
            latex: full,
            raw: full,
            displayMode: envMatch[1] === 'aligned',
          });
          i = end + endTag.length;
          continue;
        }
      }
    }

    // 1f. Plain-text matrix([[1,2],[3,4]]) or det([[a,b],[c,d]])
    if (/^(?:matrix|det)\(\[\[/i.test(chunk.slice(i))) {
      const openIdx = chunk.indexOf('(', i);
      const closeIdx = findMatchingDelimiter(chunk, openIdx, '(', ')');
      if (closeIdx !== -1) {
        const isDet = chunk.slice(i, i + 3).toLowerCase() === 'det';
        const inner = chunk.slice(openIdx + 1, closeIdx).trim();
        const rows = inner
          .replace(/^\[\[/, '')
          .replace(/\]\]$/, '')
          .split(/\]\s*,\s*\[/)
          .map((r) => r.split(',').map((c) => convertPlainMathToLatex(c.trim())).join(' & '))
          .join(' \\\\ ');
        const env = isDet ? 'vmatrix' : 'pmatrix';
        latexOrMathBlocks.push({
          start: i,
          end: closeIdx + 1,
          latex: `\\begin{${env}} ${rows} \\end{${env}}`,
          raw: chunk.slice(i, closeIdx + 1),
          displayMode: false,
        });
        i = closeIdx + 1;
        continue;
      }
    }

    // 1g. Standalone \frac{...}{...} or \sqrt[n]{...} or \sqrt{...} outside $
    if (chunk.startsWith('\\frac{', i)) {
      const firstOpen = i + 5;
      const firstClose = findMatchingDelimiter(chunk, firstOpen, '{', '}');
      if (firstClose !== -1 && chunk[firstClose + 1] === '{') {
        const secondClose = findMatchingDelimiter(chunk, firstClose + 1, '{', '}');
        if (secondClose !== -1) {
          const full = chunk.slice(i, secondClose + 1);
          latexOrMathBlocks.push({ start: i, end: secondClose + 1, latex: full, raw: full, displayMode: false });
          i = secondClose + 1;
          continue;
        }
      }
    }
    if (chunk.startsWith('\\sqrt', i)) {
      let ptr = i + 5;
      if (chunk[ptr] === '[') {
        const optClose = findMatchingDelimiter(chunk, ptr, '[', ']');
        if (optClose !== -1) ptr = optClose + 1;
      }
      if (chunk[ptr] === '{') {
        const close = findMatchingDelimiter(chunk, ptr, '{', '}');
        if (close !== -1) {
          const full = chunk.slice(i, close + 1);
          latexOrMathBlocks.push({ start: i, end: close + 1, latex: full, raw: full, displayMode: false });
          i = close + 1;
          continue;
        }
      }
    }

    // 1h. Plain-text root(n, expr) or sqrt(expr) or √(expr)
    if (
      (i === 0 || !/[A-Za-z0-9_]/.test(chunk[i - 1])) &&
      /^(?:(?:nth)?root|sqrt)\s*\(|^√\s*\(/i.test(chunk.slice(i))
    ) {
      const openIdx = chunk.indexOf('(', i);
      const closeIdx = findMatchingDelimiter(chunk, openIdx, '(', ')');
      if (closeIdx !== -1) {
        const rawSlice = chunk.slice(i, closeIdx + 1);
        const latex = convertPlainMathToLatex(rawSlice);
        latexOrMathBlocks.push({ start: i, end: closeIdx + 1, latex, raw: rawSlice, displayMode: false });
        i = closeIdx + 1;
        continue;
      }
    }

    i++;
  }

  // Now process pieces between explicit LaTeX/root blocks
  let cursor = 0;
  for (const blk of latexOrMathBlocks) {
    if (blk.start > cursor) {
      for (const subSeg of tokenizePlainMathAndChemistry(chunk.slice(cursor, blk.start))) {
        if (subSeg.type === 'text') pushText(subSeg.content);
        else segments.push(subSeg);
      }
    }
    segments.push({
      type: 'katex',
      latex: blk.latex,
      raw: blk.raw,
      displayMode: blk.displayMode,
      plainText: stripLatexToReadableText(blk.latex),
    });
    cursor = blk.end;
  }

  if (cursor < chunk.length) {
    for (const subSeg of tokenizePlainMathAndChemistry(chunk.slice(cursor))) {
      if (subSeg.type === 'text') pushText(subSeg.content);
      else segments.push(subSeg);
    }
  }

  return segments;
}

/**
 * Strips light LaTeX syntax into readable Unicode plain text for aria-label / fallback / Markdown.
 */
export function stripLatexToReadableText(latex: string): string {
  if (!latex) return '';
  let s = latex.trim();
  s = s
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, 'root($1, $2)')
    .replace(/\\sqrt\{([A-Za-z0-9]+)\}/g, '√$1')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\times\b/g, '×')
    .replace(/\\div\b/g, '÷')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\pm\b/g, '±')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\leq\b/g, '≤')
    .replace(/\\geq\b/g, '≥')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\theta\b/g, 'θ')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\gamma\b/g, 'γ')
    .replace(/\\delta\b/g, 'δ')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\sigma\b/g, 'σ')
    .replace(/\\Sigma\b/g, 'Σ')
    .replace(/\\lambda\b/g, 'λ')
    .replace(/\\mu\b/g, 'μ')
    .replace(/\\omega\b/g, 'ω')
    .replace(/\\Omega\b/g, 'Ω')
    .replace(/\\phi\b/g, 'φ')
    .replace(/\\in\b/g, '∈')
    .replace(/\\notin\b/g, '∉')
    .replace(/\\cup\b/g, '∪')
    .replace(/\\cap\b/g, '∩')
    .replace(/\\emptyset\b/g, '∅')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/\\Leftrightarrow\b/g, '⇔')
    .replace(/\\(?:to|rightarrow)\b/g, '→')
    .replace(/\\therefore\b/g, '∴')
    .replace(/\\because\b/g, '∵')
    .replace(/\\(?:sum)\b/g, '∑')
    .replace(/\\(?:prod)\b/g, '∏')
    .replace(/\\(?:int)\b/g, '∫')
    .replace(/\\(?:partial)\b/g, '∂')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/[{}]/g, '');
  return formatIndicesUnicode(s).replace(/\s+/g, ' ').trim();
}

// Balanced complex fraction finder on plain math strings:
// Matches `(a+b)/(c+d)`, `(x+1)/2`, `x^2/3`, `(2*x^2+3)/(x-1)` while excluding dates/URLs/prose pairs
const NON_MATH_WORD_PAIRS = new Set([
  'and/or', 'or/and', 'yes/no', 'true/false', 'pass/fail', 'on/off', 'in/out',
  'up/down', 'day/night', 'he/she', 'his/her', 'him/her', 's/he', 'w/o', 'n/a', 'a/c',
  'm/s', 'km/h', 'mi/h', 'km/hr', 'g/cm', 'kg/m', 'mol/l', 'mg/dl', 'mg/l', 'j/kg', 'n/m',
]);

function tokenizePlainMathAndChemistry(input: string): RichMathSegment[] {
  if (!input) return [];

  // Apply context-aware symbol upgrades first (creates `× 10^(...)`, `≤`, `≠`, `π`, `θ`, etc.)
  const symbolText = applyContextAwareMathSymbols(input);
  const segments: RichMathSegment[] = [];

  const pushText = (val: string) => {
    if (!val) return;
    const last = segments[segments.length - 1];
    if (last && last.type === 'text') last.content += val;
    else segments.push({ type: 'text', content: val });
  };

  // Scan left-to-right for:
  // 1) Complex balanced fractions `(a+b)/(c+d)`, `x^2/3`, `(x+1)/2`, or algebraic fractions `a/b` inside math context
  // 2) Chemical formulas & ions (`H2O`, `CO2`, `H2SO4`, `Ca(OH)2`, `NH4+`, `SO4^2-`, `Ca2+`)
  // 3) Balanced exponents `base^(...)`, `base^{...}`, `base^token` (including nested parens like `2^(x^(n+1))`)
  // 4) Subscripts `base_(...)`, `base_{...}`, `base_sub`
  let cursor = 0;

  while (cursor < symbolText.length) {
    // Look ahead for balanced complex fraction `(num)/(den)` or `(num)/den` or `num/(den)` or `expr^exp/den`
    if (symbolText[cursor] === '(') {
      const closeLeft = findMatchingDelimiter(symbolText, cursor, '(', ')');
      if (closeLeft !== -1 && symbolText[closeLeft + 1] === '/') {
        const rightStart = closeLeft + 2;
        if (rightStart < symbolText.length) {
          let denRaw = '';
          let endIdx = -1;
          if (symbolText[rightStart] === '(') {
            const closeRight = findMatchingDelimiter(symbolText, rightStart, '(', ')');
            if (closeRight !== -1) {
              denRaw = symbolText.slice(rightStart + 1, closeRight);
              endIdx = closeRight + 1;
            }
          } else {
            const denMatch = /^([A-Za-z0-9^_{}.πθ]+(?:\^[A-Za-z0-9()+\-{}]+)?)/.exec(symbolText.slice(rightStart));
            if (denMatch) {
              denRaw = denMatch[1];
              endIdx = rightStart + denMatch[0].length;
            }
          }
          if (endIdx !== -1 && denRaw) {
            const numRaw = symbolText.slice(cursor + 1, closeLeft);
            // Make sure this isn't an exponent base like (8/27)^(-2/3) — wait: for (8/27)^(-2/3) there is no '/' right after ')'!
            // If immediately followed by '^', wrap fraction with parens in KaTeX!
            if (symbolText[endIdx] === '^') {
              // Let KaTeX render the whole fraction + exponent together if small, or just the fraction
              segments.push({
                type: 'frac',
                numerator: numRaw,
                denominator: denRaw,
                raw: symbolText.slice(cursor, endIdx),
              });
            } else {
              segments.push({
                type: 'frac',
                numerator: numRaw,
                denominator: denRaw,
                raw: symbolText.slice(cursor, endIdx),
              });
            }
            cursor = endIdx;
            continue;
          }
        }
      }
    }

    // Check term/(den) or base^exp/den like x^2/3 or 2/(x+1)
    if (/[A-Za-z0-9]/.test(symbolText[cursor]) && (cursor === 0 || !/[A-Za-z0-9_]/.test(symbolText[cursor - 1]))) {
      const numDenParenMatch = /^([A-Za-z0-9]+(?:\^(?:\([^()]+\)|\{[^{}]+\}|[+-]?\d+|[A-Za-z]+))?)\/\(/.exec(
        symbolText.slice(cursor)
      );
      if (numDenParenMatch) {
        const openIdx = cursor + numDenParenMatch[0].length - 1;
        const closeRight = findMatchingDelimiter(symbolText, openIdx, '(', ')');
        if (closeRight !== -1) {
          const numRaw = numDenParenMatch[1];
          const denRaw = symbolText.slice(openIdx + 1, closeRight);
          segments.push({
            type: 'frac',
            numerator: numRaw,
            denominator: denRaw,
            raw: symbolText.slice(cursor, closeRight + 1),
          });
          cursor = closeRight + 1;
          continue;
        }
      }

      // Exponent numerator followed by simple denominator: x^2/3 or x^n/y
      const expFracMatch = /^([A-Za-z0-9]+\^(?:\([^()]+\)|\{[^{}]+\}|[+-]?\d+|[A-Za-z]))\/([A-Za-z0-9]+)/.exec(
        symbolText.slice(cursor)
      );
      if (expFracMatch) {
        segments.push({
          type: 'frac',
          numerator: expFracMatch[1],
          denominator: expFracMatch[2],
          raw: expFracMatch[0],
        });
        cursor += expFracMatch[0].length;
        continue;
      }

      // Chemical formula/ion candidate starting with uppercase letter
      if (/[A-Z]/.test(symbolText[cursor])) {
        const chemCandidateMatch =
          /^((?:\([A-Za-z0-9]+\)|[A-Z][a-z]?(?:_(?:\{[0-9]+\}|[0-9]+)|[0-9]+)?)+(?:\^(?:\{?[0-9]*[+-]\}?|\([0-9]*[+-]\))|[0-9]*[+-])?)(?![A-Za-z0-9_])/.exec(
            symbolText.slice(cursor)
          );
        if (chemCandidateMatch) {
          const rawChem = chemCandidateMatch[1];
          const pieces = tokenizeChemicalFormulaBody(rawChem);
          if (pieces) {
            for (const p of pieces) {
              if (p.kind === 'text') pushText(p.value);
              else segments.push({ type: p.kind, content: p.value });
            }
            cursor += rawChem.length;
            continue;
          }
        }
      }

      // Simple standalone numeric fraction like 1/2, 3/4 (excluding dates 12/04/2026, scores like 8/10, 24/7)
      const simpleFracMatch = /^(\d{1,2})\/(\d{1,2})(?![\d/A-Za-z])/.exec(symbolText.slice(cursor));
      if (simpleFracMatch) {
        const fracStr = simpleFracMatch[0];
        const prevText = symbolText.slice(Math.max(0, cursor - 18), cursor);
        const isDateOrScore =
          /\/$/.test(prevText) ||
          /\b(?:score|question|step|page|section|part|chapter|level|day|out of|rated|ratio|24)\s*:?\s*$/i.test(prevText) ||
          fracStr === '24/7' ||
          /\d{2}\/\d{2}\/\d{2,4}/.test(symbolText.slice(Math.max(0, cursor - 4), cursor + fracStr.length + 5));
        const hasMathContext =
          /[=<>+\-*×÷()]/.test(prevText + symbolText.slice(cursor + fracStr.length, cursor + fracStr.length + 8)) ||
          Boolean(VULGAR_FRACTION_MAP[fracStr]);
        if (!isDateOrScore && hasMathContext && !NON_MATH_WORD_PAIRS.has(fracStr)) {
          if (VULGAR_FRACTION_MAP[fracStr] && !/[+\-*=<>]/.test(prevText.slice(-3))) {
            pushText(VULGAR_FRACTION_MAP[fracStr]);
          } else {
            segments.push({
              type: 'frac',
              numerator: simpleFracMatch[1],
              denominator: simpleFracMatch[2],
              raw: fracStr,
            });
          }
          cursor += fracStr.length;
          continue;
        }
      }
    }

    // Check ^(balanced) or ^{balanced} or ^simple following a valid base character
    if (symbolText[cursor] === '^' && cursor > 0 && /[A-Za-z0-9)\]}πθασβγδλωΩφ∞₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(symbolText[cursor - 1])) {
      const nextCh = symbolText[cursor + 1];
      if (nextCh === '(') {
        const close = findMatchingDelimiter(symbolText, cursor + 1, '(', ')');
        if (close !== -1) {
          const exp = symbolText.slice(cursor + 2, close).trim();
          segments.push({ type: 'sup', content: formatIndicesUnicode(exp) });
          cursor = close + 1;
          continue;
        }
      } else if (nextCh === '{') {
        const close = findMatchingDelimiter(symbolText, cursor + 1, '{', '}');
        if (close !== -1) {
          const exp = symbolText.slice(cursor + 2, close).trim();
          segments.push({ type: 'sup', content: formatIndicesUnicode(exp) });
          cursor = close + 1;
          continue;
        }
      } else {
        const simpleExp = /^([+-]?\d+(?:\.\d+)?[+-]?|[A-Za-z]+[+-]?|[+-])/.exec(symbolText.slice(cursor + 1));
        if (simpleExp) {
          segments.push({ type: 'sup', content: simpleExp[1] });
          cursor += 1 + simpleExp[1].length;
          continue;
        }
      }
    }

    // Check math subscript `base_sub`
    SUBSCRIPT_REGEX.lastIndex = cursor;
    const subM = SUBSCRIPT_REGEX.exec(symbolText);
    if (subM && subM.index === cursor) {
      const rawSub = (subM[1] ?? subM[2] ?? subM[3] ?? '').trim();
      segments.push({ type: 'sub', content: rawSub });
      cursor += subM[0].length;
      continue;
    }

    // Chemical parenthesized group starting with `(` like (NH4)2SO4
    if (symbolText[cursor] === '(') {
      const chemGroupMatch =
        /^(\([A-Za-z0-9]+\)[0-9]+(?:[A-Z][a-z]?[0-9]*)+(?:\^(?:\{?[0-9]*[+-]\}?|\([0-9]*[+-]\))|[0-9]*[+-])?)(?![A-Za-z0-9_])/.exec(
          symbolText.slice(cursor)
        );
      if (chemGroupMatch) {
        const pieces = tokenizeChemicalFormulaBody(chemGroupMatch[1]);
        if (pieces) {
          for (const p of pieces) {
            if (p.kind === 'text') pushText(p.value);
            else segments.push({ type: p.kind, content: p.value });
          }
          cursor += chemGroupMatch[1].length;
          continue;
        }
      }
    }

    pushText(symbolText[cursor]);
    cursor++;
  }

  return segments;
}

/**
 * Full context-aware tokenization into rich rendering segments (`text`, `sup`, `sub`, `frac`, `katex`).
 * Protects URLs, emails, file names (H2O.png), and code blocks/spans from mutation.
 */
export function parseRichMathSegments(text: string): RichMathSegment[] {
  if (!text) return [];
  const spans = splitProtectedSpans(text);
  const out: RichMathSegment[] = [];

  for (const span of spans) {
    if (span.protected) {
      out.push({ type: 'text', content: span.value });
      continue;
    }
    out.push(...tokenizeUnprotectedText(span.value));
  }
  return out;
}

// ============================================================================
// EXPORT FORMATTERS (PLAIN UNICODE, WORD/PRINT HTML, PDF-SAFE, PPTX RUNS)
// ============================================================================

/**
 * Converts text containing math, chemical formulas, ions, SI units, roots, fractions & LaTeX
 * into clean, readable Unicode plain text (ideal for Markdown, ARIA labels, tooltips & clipboards).
 */
export function formatMathToPlainUnicode(text: string): string {
  if (!text) return '';
  const segments = parseRichMathSegments(text);

  return segments
    .map((seg) => {
      switch (seg.type) {
        case 'text':
          return seg.content;
        case 'sup':
          return canEncodeUnicodeSuperscript(seg.content)
            ? toUnicodeSuperscript(seg.content)
            : `^(${seg.content})`;
        case 'sub':
          return canEncodeUnicodeSubscript(seg.content)
            ? toUnicodeSubscript(seg.content)
            : `_${seg.content}`;
        case 'frac': {
          const key = `${seg.numerator}/${seg.denominator}`;
          if (VULGAR_FRACTION_MAP[key]) return VULGAR_FRACTION_MAP[key];
          const numClean = formatIndicesUnicode(seg.numerator);
          const denClean = formatIndicesUnicode(seg.denominator);
          return seg.numerator.length > 2 || seg.denominator.length > 2
            ? `(${numClean})/(${denClean})`
            : `${numClean}/${denClean}`;
        }
        case 'katex':
          return seg.plainText;
        default:
          return '';
      }
    })
    .join('');
}

/**
 * Converts text into safe, XSS-proof HTML with properly formatted superscripts, subscripts,
 * stacked fractions, roots, chemical formulas, and optionally KaTeX HTML+MathML.
 * `useKatex: false` produces Word/Google Docs compatible HTML using semantic <sup>, <sub> & symbols.
 */
export function formatMathToRichHtml(
  text: string,
  options: { useKatex?: boolean; stackedFractions?: boolean } = {}
): string {
  if (!text) return '';
  const { useKatex = true, stackedFractions = true } = options;
  const segments = parseRichMathSegments(text);

  return segments
    .map((seg) => {
      if (seg.type === 'text') {
        return escapeHtml(seg.content);
      }
      if (seg.type === 'sup') {
        return `<sup style="font-size:0.75em;vertical-align:super;line-height:0;">${escapeHtml(seg.content)}</sup>`;
      }
      if (seg.type === 'sub') {
        return `<sub style="font-size:0.75em;vertical-align:sub;line-height:0;">${escapeHtml(seg.content)}</sub>`;
      }
      if (seg.type === 'frac') {
        if (useKatex) {
          const latex = `\\frac{${convertPlainMathToLatex(seg.numerator)}}{${convertPlainMathToLatex(seg.denominator)}}`;
          return renderLatexToKatexHtml(latex, false);
        }
        if (stackedFractions) {
          const numHtml = formatMathToRichHtml(seg.numerator, { useKatex: false, stackedFractions: false });
          const denHtml = formatMathToRichHtml(seg.denominator, { useKatex: false, stackedFractions: false });
          return `<span class="qm-frac" style="display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;font-size:0.86em;line-height:1.05;margin:0 2px;"><span style="border-bottom:1px solid currentColor;padding:0 3px;">${numHtml}</span><span style="padding:0 3px;">${denHtml}</span></span>`;
        }
        const key = `${seg.numerator}/${seg.denominator}`;
        if (VULGAR_FRACTION_MAP[key]) return VULGAR_FRACTION_MAP[key];
        return `${escapeHtml(formatIndicesUnicode(seg.numerator))}/${escapeHtml(formatIndicesUnicode(seg.denominator))}`;
      }
      if (seg.type === 'katex') {
        if (useKatex) {
          return renderLatexToKatexHtml(seg.latex, seg.displayMode);
        }
        // Rich Word / Printable HTML fallback without KaTeX stylesheets
        const nthMatch = /^\\sqrt\[([^\]]+)\]\{([^{}]+)\}$/.exec(seg.latex);
        if (nthMatch) {
          const degHtml = formatMathToRichHtml(nthMatch[1], { useKatex: false, stackedFractions });
          const bodyHtml = formatMathToRichHtml(nthMatch[2], { useKatex: false, stackedFractions });
          return `<span style="white-space:nowrap;"><sup style="font-size:0.72em;vertical-align:super;line-height:0;">${degHtml}</sup>&radic;<span style="border-top:1px solid currentColor;padding:0 2px;">${bodyHtml}</span></span>`;
        }
        const sqrtMatch = /^\\sqrt\{([^{}]+)\}$/.exec(seg.latex);
        if (sqrtMatch) {
          const bodyHtml = formatMathToRichHtml(sqrtMatch[1], { useKatex: false, stackedFractions });
          return `<span style="white-space:nowrap;">&radic;<span style="border-top:1px solid currentColor;padding:0 2px;">${bodyHtml}</span></span>`;
        }
        const fracMatch = /^\\frac\{([^{}]+)\}\{([^{}]+)\}$/.exec(seg.latex);
        if (fracMatch) {
          if (stackedFractions) {
            const numHtml = formatMathToRichHtml(fracMatch[1], { useKatex: false, stackedFractions: false });
            const denHtml = formatMathToRichHtml(fracMatch[2], { useKatex: false, stackedFractions: false });
            return `<span class="qm-frac" style="display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;font-size:0.86em;line-height:1.05;margin:0 2px;"><span style="border-bottom:1px solid currentColor;padding:0 3px;">${numHtml}</span><span style="padding:0 3px;">${denHtml}</span></span>`;
          }
          return `${escapeHtml(stripLatexToReadableText(fracMatch[1]))}/${escapeHtml(stripLatexToReadableText(fracMatch[2]))}`;
        }
        return formatMathToRichHtml(seg.plainText, { useKatex: false, stackedFractions: false });
      }
      return '';
    })
    .join('');
}

// WinAnsi (CP1252) safe mapping for jsPDF built-in Helvetica/Times/Courier fonts
// Prevents mojibake glyph boxes while keeping Latin-1 symbols (², ³, ¹, °, ±, ×, ÷, ·, ½, ¼, ¾, µ) crisp!
const PDF_NON_WINANSI_MAP: Record<string, string> = {
  '⁰': '^0',
  '⁴': '^4',
  '⁵': '^5',
  '⁶': '^6',
  '⁷': '^7',
  '⁸': '^8',
  '⁹': '^9',
  '⁺': '+',
  '⁻': '-',
  '⁼': '=',
  '⁽': '(',
  '⁾': ')',
  'ⁿ': '^n',
  'ˣ': '^x',
  'ʸ': '^y',
  'ᵃ': '^a',
  'ᵇ': '^b',
  'ᶜ': '^c',
  'ᵐ': '^m',
  'ᵢ': '_i',
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  '₊': '+',
  '₋': '-',
  '₌': '=',
  '₍': '(',
  '₎': ')',
  'π': 'pi',
  'θ': 'theta',
  'α': 'alpha',
  'β': 'beta',
  'γ': 'gamma',
  'δ': 'delta',
  'Δ': 'Delta',
  'σ': 'sigma',
  'Σ': 'Sigma',
  'λ': 'lambda',
  'ω': 'omega',
  'Ω': 'Ohm',
  'φ': 'phi',
  '∞': 'infinity',
  '≠': '!=',
  '≤': '<=',
  '≥': '>=',
  '≈': '~=',
  '√': 'sqrt',
  '∛': 'cbrt',
  '→': '->',
  '⇒': '=>',
  '⇔': '<=>',
  '⇌': '<=>',
  '∴': 'therefore',
  '∵': 'because',
  '∈': 'in',
  '∉': 'not in',
  '∪': 'U',
  '∩': 'intersect',
  '∅': '{}',
  '∑': 'sum',
  '∏': 'prod',
  '∫': 'integral',
  '∂': 'd',
  '−': '-',
  '⅓': '1/3',
  '⅔': '2/3',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
};

/**
 * Formats text safely for jsPDF standard WinAnsi Helvetica output without garbled Unicode glyphs.
 */
export function formatMathToPdfSafeText(text: string): string {
  if (!text) return '';
  const unicodeStr = formatMathToPlainUnicode(text);
  // Keep chemical formulas readable (H2O, CO2) and keep WinAnsi-native glyphs (¹, ², ³, °, ±, ×, ÷, ·, ½, ¼, ¾, µ)
  return Array.from(unicodeStr)
    .map((ch) => PDF_NON_WINANSI_MAP[ch] ?? ch)
    .join('');
}

/**
 * Splits text into rich runs with explicit `sup` / `sub` flags for PowerPoint (PptxGenJS) text runs.
 */
export function parseTextForRichRuns(
  text: string
): Array<{ text: string; sup?: boolean; sub?: boolean }> {
  if (!text) return [];
  const segments = parseRichMathSegments(text);
  const runs: Array<{ text: string; sup?: boolean; sub?: boolean }> = [];

  for (const seg of segments) {
    if (seg.type === 'text') {
      runs.push({ text: seg.content });
    } else if (seg.type === 'sup') {
      runs.push({ text: seg.content, sup: true });
    } else if (seg.type === 'sub') {
      runs.push({ text: seg.content, sub: true });
    } else if (seg.type === 'frac') {
      const key = `${seg.numerator}/${seg.denominator}`;
      if (VULGAR_FRACTION_MAP[key]) {
        runs.push({ text: VULGAR_FRACTION_MAP[key] });
      } else {
        runs.push({ text: `${formatMathToPlainUnicode(seg.numerator)}/${formatMathToPlainUnicode(seg.denominator)}` });
      }
    } else if (seg.type === 'katex') {
      runs.push({ text: seg.plainText });
    }
  }
  return runs;
}
