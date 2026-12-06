// ============================================================================
// QUIZ-ME! — PROJECT VOICE: INTELLIGENT SPEECH PREPROCESSOR & SEGMENTATION
// Shared across client (caption alignment & browser synthesis) and server
// (neural TTS & streaming segmentation) for 1:1 natural educational speech.
// ============================================================================

export type EducationalSpeechProfile =
  | 'general'
  | 'tutor'
  | 'study_notes'
  | 'flashcards'
  | 'mathematics'
  | 'science'
  | 'past_papers'
  | 'podcast';

export interface CustomPronunciationRule {
  id: string;
  term: string;
  spokenAs: string;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  enabled: boolean;
}

export interface SpeechPreprocessOptions {
  profile?: EducationalSpeechProfile;
  languageCode?: string;
  readCodeSnippet?: boolean;
  autoMathSpeech?: boolean;
  autoExpandAcronyms?: boolean;
  customPronunciations?: CustomPronunciationRule[];
  maxSegmentChars?: number;
}

export interface SpeechSegment {
  index: number;
  displayText: string;
  spokenText: string;
  paragraphIndex: number;
  paragraphBreakAfter: boolean;
  estimatedDurationSec: number;
}

export interface PreparedSpeechScript {
  rawText: string;
  spokenFullText: string;
  segments: SpeechSegment[];
  detectedProfile: EducationalSpeechProfile;
  totalEstimatedDurationSec: number;
}

// ---------------------------------------------------------------------------
// 1. BUILT-IN EDUCATIONAL, SCIENCE, MATH & NIGERIAN/GLOBAL LEXICON
// ---------------------------------------------------------------------------

const CHEMICAL_FORMULAS: Array<[RegExp, string]> = [
  [/\bCuSO4\s*[·.*]\s*5\s*H2O\b|\bCuSO₄\s*[·.*]\s*5\s*H₂O\b/g, 'copper two sulfate pentahydrate'],
  [/\bNH4\^?\+|\bNH₄⁺/g, 'ammonium ion'],
  [/\bSO4\^?2-|\bSO₄²⁻/g, 'sulfate ion'],
  [/\bNO3\^?-|\bNO₃⁻/g, 'nitrate ion'],
  [/\bCO3\^?2-|\bCO₃²⁻/g, 'carbonate ion'],
  [/\bOH\^?-|\bOH⁻/g, 'hydroxide ion'],
  [/\bCa\^?2\+|\bCa²⁺/g, 'calcium ion'],
  [/\bFe\^?3\+|\bFe³⁺/g, 'iron three ion'],
  [/\bH\^?\+|\bH⁺/g, 'hydrogen ion'],
  [/\bCa\(OH\)2\b|\bCa\(OH\)₂\b/g, 'calcium hydroxide'],
  [/\b\(NH4\)2SO4\b|\b\(NH₄\)₂SO₄\b/g, 'ammonium sulfate'],
  [/\bH2O\b|\bH₂O\b/g, 'water'],
  [/\bCO2\b|\bCO₂\b/g, 'carbon dioxide'],
  [/\bCO\b(?=\s+(?:gas|poisoning|emissions?|molecule))/g, 'carbon monoxide'],
  [/\bO2\b|\bO₂\b/g, 'oxygen gas'],
  [/\bN2\b|\bN₂\b/g, 'nitrogen gas'],
  [/\bH2\b|\bH₂\b/g, 'hydrogen gas'],
  [/\bCH4\b|\bCH₄\b/g, 'methane'],
  [/\bNH3\b|\bNH₃\b/g, 'ammonia'],
  [/\bHCl\b/g, 'hydrochloric acid'],
  [/\bH2SO4\b|\bH₂SO₄\b/g, 'sulfuric acid'],
  [/\bHNO3\b|\bHNO₃\b/g, 'nitric acid'],
  [/\bNaOH\b/g, 'sodium hydroxide'],
  [/\bNaCl\b/g, 'sodium chloride'],
  [/\bCaCO3\b|\bCaCO₃\b/g, 'calcium carbonate'],
  [/\bC6H12O6\b|\bC₆H₁₂O₆\b/g, 'glucose'],
  [/\bATP\b/g, 'A T P'],
  [/\bADP\b/g, 'A D P'],
  [/\bDNA\b/g, 'D N A'],
  [/\bmRNA\b/g, 'messenger R N A'],
  [/\btRNA\b/g, 'transfer R N A'],
  [/\bRNA\b/g, 'R N A'],
  [/\bpH\b/g, 'P H'],
];

const SCIENTIFIC_UNITS: Array<[RegExp, (substring: string, ...args: any[]) => string]> = [
  [/(\d+(?:\.\d+)?)\s*m\/s\^2\b|\bmeters\/s\^2/gi, (_, n) => `${n} meters per second squared`],
  [/(\d+(?:\.\d+)?)\s*m\/s²/gi, (_, n) => `${n} meters per second squared`],
  [/(\d+(?:\.\d+)?)\s*m\/s\b/gi, (_, n) => `${n} meters per second`],
  [/(\d+(?:\.\d+)?)\s*km\/h\b/gi, (_, n) => `${n} kilometers per hour`],
  [/(\d+(?:\.\d+)?)\s*km\b/g, (_, n) => `${n} kilometers`],
  [/(\d+(?:\.\d+)?)\s*cm\b/g, (_, n) => `${n} centimeters`],
  [/(\d+(?:\.\d+)?)\s*mm\b/g, (_, n) => `${n} millimeters`],
  [/(\d+(?:\.\d+)?)\s*kg\b/g, (_, n) => `${n} kilograms`],
  [/(\d+(?:\.\d+)?)\s*mg\b/g, (_, n) => `${n} milligrams`],
  [/(\d+(?:\.\d+)?)\s*mL\b/g, (_, n) => `${n} milliliters`],
  [/(\d+(?:\.\d+)?)\s*mol\b/g, (_, n) => `${n} moles`],
  [/(\d+(?:\.\d+)?)\s*kHz\b/g, (_, n) => `${n} kilohertz`],
  [/(\d+(?:\.\d+)?)\s*MHz\b/g, (_, n) => `${n} megahertz`],
  [/(\d+(?:\.\d+)?)\s*GHz\b/g, (_, n) => `${n} gigahertz`],
  [/(\d+(?:\.\d+)?)\s*Hz\b/g, (_, n) => `${n} hertz`],
  [/(\d+(?:\.\d+)?)\s*°\s*C\b/g, (_, n) => `${n} degrees Celsius`],
  [/(\d+(?:\.\d+)?)\s*°\s*F\b/g, (_, n) => `${n} degrees Fahrenheit`],
  [/(\d+(?:\.\d+)?)\s*°/g, (_, n) => `${n} degrees`],
];

const EDUCATIONAL_ACRONYMS: Array<[RegExp, string]> = [
  [/\bWAEC\b/g, 'W A E C'],
  [/\bNECO\b/g, 'N E C O'],
  [/\bJAMB\b/g, 'JAMB'],
  [/\bUTME\b/g, 'U T M E'],
  [/\bIGCSE\b/g, 'I G C S E'],
  [/\bGCSE\b/g, 'G C S E'],
  [/\bBECE\b/g, 'B E C E'],
  [/\bIELTS\b/g, 'I E L T S'],
  [/\bTOEFL\b/g, 'TOEFL'],
  [/\bSTEM\b/g, 'STEM'],
  [/\bCPU\b/g, 'C P U'],
  [/\bGPU\b/g, 'G P U'],
  [/\bRAM\b/g, 'RAM'],
  [/\bHTTP\b/g, 'H T T P'],
  [/\bHTTPS\b/g, 'H T T P S'],
  [/\bHTML\b/g, 'H T M L'],
  [/\bCSS\b/g, 'C S S'],
  [/\bAPI\b/g, 'A P I'],
  [/\bSQL\b/g, 'S Q L'],
  [/\bJSON\b/g, 'JSON'],
  [/\bMCQ\b/g, 'multiple choice question'],
  [/\bSI\s+units?\b/g, 'S I units'],
];

const LATIN_ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\be\.g\.,?\s*/gi, 'for example, '],
  [/\bi\.e\.,?\s*/gi, 'that is, '],
  [/\betc\.(?=\s|$|[,;])/gi, 'and so on'],
  [/\bvs\.?\s+/gi, 'versus '],
  [/\bapprox\.\s+/gi, 'approximately '],
  [/\bFig\.\s*(\d+)/gi, 'Figure $1'],
  [/\bEq\.\s*(\d+)/gi, 'Equation $1'],
  [/\bNo\.\s*(\d+)/gi, 'Number $1'],
];

const ORDINARY_FRACTIONS: Record<string, string> = {
  '1/2': 'one half',
  '1/3': 'one third',
  '2/3': 'two thirds',
  '1/4': 'one quarter',
  '3/4': 'three quarters',
  '1/5': 'one fifth',
  '2/5': 'two fifths',
  '3/5': 'three fifths',
  '4/5': 'four fifths',
  '1/8': 'one eighth',
  '3/8': 'three eighths',
  '5/8': 'five eighths',
  '7/8': 'seven eighths',
};

const UNICODE_SUPERSCRIPTS: Record<string, string> = {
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
  '⁻': '-',
};

const UNICODE_SUBSCRIPTS: Record<string, string> = {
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
  'ₙ': 'n',
  'ᵢ': 'i',
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function inferSpeechProfile(
  text: string,
  explicitProfile?: EducationalSpeechProfile
): EducationalSpeechProfile {
  if (explicitProfile && explicitProfile !== 'general') {
    return explicitProfile;
  }
  const hasMath =
    /(?:[a-zA-Z0-9)]\s*[=<>±≈≠≤≥^√∑∫]\s*[a-zA-Z0-9(+-]|\b\d+\s*\/\s*\d+\b|\\(?:frac|sqrt|pi|theta|times|div)\b|\b(?:sin|cos|tan|log|ln)\s*\()/.test(
      text
    );
  if (hasMath) return 'mathematics';

  const hasScience =
    /\b(?:H2O|CO2|NaCl|H2SO4|ATP|DNA|mRNA|mitochondria|photosynthesis|m\/s|kg|kHz|mol|°C|°F)\b|[₀₁₂₃₄₅₆₇₈₉]/.test(
      text
    );
  if (hasScience) return 'science';

  if (/^Question\s+\d+\b/i.test(text.trim()) && /\bOption\s+[A-D]\b/.test(text)) {
    return 'past_papers';
  }
  return explicitProfile || 'general';
}

function normalizeCurrencyAndNumbers(text: string): string {
  let out = text;

  // Percentages: 75.5% -> 75.5 percent
  out = out.replace(/(-?\d+(?:,\d{3})*(?:\.\d+)?)\s*%/g, '$1 percent');

  // Naira, Dollar, Euro, Pound amounts
  out = out.replace(/₦\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/g, '$1 naira');
  out = out.replace(/\$\s*(\d+(?:,\d{3})*)\.(\d{2})\b/g, (_, d, c) =>
    Number(c) === 0 ? `${d} dollars` : `${d} dollars and ${Number(c)} cents`
  );
  out = out.replace(/\$\s*(\d+(?:,\d{3})*)\b/g, '$1 dollars');
  out = out.replace(/£\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/g, '$1 pounds');
  out = out.replace(/€\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/g, '$1 euros');

  return out;
}

function normalizeMathForSpeech(text: string, aggressive: boolean): string {
  let out = text;

  // Convert LaTeX commands to spoken phrases before Unicode/symbol normalization
  out = out
    .replace(/\\(?:text|mathrm|ce)\{([^{}]+)\}/g, '$1')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, num, den) => `${num} over ${den}`)
    .replace(/\\sqrt\[3\]\{([^{}]+)\}/g, 'cube root of $1')
    .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, '$1th root of $2')
    .replace(/\\sqrt\{([^{}]+)\}/g, 'square root of $1')
    .replace(/\\pi\b/g, ' pi ')
    .replace(/\\theta\b/g, ' theta ')
    .replace(/\\alpha\b/g, ' alpha ')
    .replace(/\\beta\b/g, ' beta ')
    .replace(/\\gamma\b/g, ' gamma ')
    .replace(/\\Delta\b|\\delta\b/g, ' delta ')
    .replace(/\\lambda\b/g, ' lambda ')
    .replace(/\\mu\b/g, ' mu ')
    .replace(/\\sigma\b/g, ' sigma ')
    .replace(/\\omega\b/g, ' omega ')
    .replace(/\\Omega\b/g, ' ohms ')
    .replace(/\\phi\b/g, ' phi ')
    .replace(/\\infty\b/g, ' infinity ')
    .replace(/\\times\b|\\cdot\b/g, ' times ')
    .replace(/\\div\b/g, ' divided by ')
    .replace(/\\pm\b/g, ' plus or minus ')
    .replace(/\\neq\b/g, ' is not equal to ')
    .replace(/\\approx\b/g, ' is approximately ')
    .replace(/\\leq\b/g, ' is less than or equal to ')
    .replace(/\\geq\b/g, ' is greater than or equal to ')
    .replace(/\\(?:to|rightarrow)\b/g, ' yields ')
    .replace(/\\Rightarrow\b/g, ' implies ')
    .replace(/\\leftrightarrow\b/g, ' if and only if ')
    .replace(/\^\s*\\circ\b|\\degree\b/g, ' degrees ');

  // Convert Unicode superscripts like x² or 10⁻⁶ into ^exp form first
  out = out.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (match) => {
    const mapped = match
      .split('')
      .map((ch) => UNICODE_SUPERSCRIPTS[ch] ?? '')
      .join('');
    return mapped ? `^${mapped}` : '';
  });

  // Convert Unicode subscripts like aₙ or log₂ into clean spoken form
  out = out.replace(/([a-zA-Z])([₀₁₂₃₄₅₆₇₈₉ₙᵢ]+)/g, (_m, base, sub) => {
    const mapped = sub
      .split('')
      .map((ch: string) => UNICODE_SUBSCRIPTS[ch] ?? ch)
      .join('');
    return `${base} sub ${mapped}`;
  });

  // Exponents: x^2, x^3, 10^-6, (x+1)^2, x^{2}
  out = out.replace(/\^\{([^}]+)\}/g, '^$1');
  out = out.replace(/([a-zA-Z0-9)])\s*\^\s*(-?\d+|[a-zA-Z])/g, (_m, base, exp) => {
    if (exp === '2') return `${base} squared`;
    if (exp === '3') return `${base} cubed`;
    if (String(exp).startsWith('-')) {
      return `${base} to the negative ${String(exp).slice(1)}`;
    }
    return `${base} to the power of ${exp}`;
  });

  // Square roots & cube roots
  out = out.replace(/√\s*\(([^)]+)\)/g, 'square root of $1');
  out = out.replace(/√\s*([a-zA-Z0-9]+)/g, 'square root of $1');
  out = out.replace(/∛\s*([a-zA-Z0-9]+)/g, 'cube root of $1');
  out = out.replace(/\bsqrt\s*\(([^)]+)\)/gi, 'square root of $1');

  // Greek letters & math symbols
  out = out
    .replace(/±/g, ' plus or minus ')
    .replace(/≠/g, ' is not equal to ')
    .replace(/≈/g, ' is approximately ')
    .replace(/≤/g, ' is less than or equal to ')
    .replace(/≥/g, ' is greater than or equal to ')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/∑/g, ' summation of ')
    .replace(/∫/g, ' integral of ')
    .replace(/∞/g, ' infinity ')
    .replace(/π/g, ' pi ')
    .replace(/θ/g, ' theta ')
    .replace(/Δ/g, ' delta ')
    .replace(/λ/g, ' lambda ')
    .replace(/μ/g, ' mu ')
    .replace(/Ω/g, ' ohms ')
    .replace(/→/g, ' yields ')
    .replace(/⇒/g, ' implies ')
    .replace(/<->|↔/g, ' if and only if ');

  // Known simple fractions (avoid dates like 11/26/2026)
  out = out.replace(/(?<![\d/])\b(\d+\/\d+)\b(?![\d/])/g, (match, frac) => {
    if (ORDINARY_FRACTIONS[frac]) return ORDINARY_FRACTIONS[frac];
    const [num, den] = frac.split('/');
    if (aggressive && Number(den) > 0 && Number(den) <= 100 && Number(num) <= 100) {
      return `${num} over ${den}`;
    }
    return match;
  });

  // Binary equation operators (+, -, =, <, >, *) inside math context
  // Careful not to replace hyphens in compound words like "step-by-step" or "well-known"
  out = out.replace(/([a-zA-Z0-9)])\s*\+\s*([a-zA-Z0-9(])/g, '$1 plus $2');
  out = out.replace(/([a-zA-Z0-9)])\s*=\s*(-?[a-zA-Z0-9(])/g, '$1 equals $2');
  out = out.replace(/([a-zA-Z0-9)])\s*<\s*([a-zA-Z0-9(])/g, '$1 is less than $2');
  out = out.replace(/([a-zA-Z0-9)])\s*>\s*([a-zA-Z0-9(])/g, '$1 is greater than $2');
  out = out.replace(/\s+\*\s+/g, ' times ');

  // Minus sign with spaces (a - b) or negative number after operator/space
  out = out.replace(/([a-zA-Z0-9)])\s+-\s+([a-zA-Z0-9(])/g, '$1 minus $2');
  if (aggressive) {
    out = out.replace(/(^|[\s(])-(\d+(?:\.\d+)?)\b/g, '$1negative $2');
  }

  // Trig / log functions before variables
  if (aggressive) {
    out = out
      .replace(/\bsin\s*\(([^)]+)\)/gi, 'sine of $1')
      .replace(/\bcos\s*\(([^)]+)\)/gi, 'cosine of $1')
      .replace(/\btan\s*\(([^)]+)\)/gi, 'tangent of $1')
      .replace(/\blog\s*\(([^)]+)\)/gi, 'log of $1')
      .replace(/\bln\s*\(([^)]+)\)/gi, 'natural log of $1');
  }

  return out;
}

export function applyCustomPronunciations(
  text: string,
  rules?: CustomPronunciationRule[]
): string {
  if (!rules || rules.length === 0) return text;
  let out = text;
  for (const rule of rules) {
    if (!rule.enabled || !rule.term.trim() || !rule.spokenAs.trim()) continue;
    const escaped = escapeRegExp(rule.term.trim());
    const pattern = rule.wholeWord !== false ? `\\b${escaped}\\b` : escaped;
    const flags = rule.caseSensitive ? 'g' : 'gi';
    try {
      out = out.replace(new RegExp(pattern, flags), rule.spokenAs.trim());
    } catch {
      // ignore invalid regex construction
    }
  }
  return out;
}

function cleanMarkdownAndStructure(
  rawText: string,
  profile: EducationalSpeechProfile,
  readCodeSnippet: boolean
): string {
  let out = rawText.replace(/\r\n/g, '\n');

  // Replace LaTeX $...$ or $$...$$ delimiters smoothly while preserving content
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ');
  out = out.replace(/\$([^$\n]{1,120})\$/g, ' $1 ');

  // Code blocks: skip verbose syntax noise unless user specifically wants code read
  out = out.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_m, lang, codeBody) => {
    if (!readCodeSnippet) {
      return lang ? ` Code example in ${lang} omitted. ` : ' Code block omitted. ';
    }
    const cleanCode = String(codeBody).replace(/\s+/g, ' ').trim().slice(0, 220);
    return lang ? ` Code snippet in ${lang}: ${cleanCode}. ` : ` Code snippet: ${cleanCode}. `;
  });

  // Inline code backticks
  out = out.replace(/`([^`]+)`/g, '$1');

  // Markdown links [label](url) -> label
  out = out.replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]+\)/g, '$1');

  // Raw URLs -> skip verbose query strings
  out = out.replace(/https?:\/\/[^\s)]+/g, 'link');

  // Headings (# Title) -> Title with period break if none
  out = out.replace(/^\s{0,3}#{1,6}\s+(.+?)\s*$/gm, (_m, heading) => {
    const clean = heading.replace(/[*_~]/g, '').trim();
    if (!clean) return '';
    return /[.!?:]$/.test(clean) ? `\n${clean}\n` : `\n${clean}.\n`;
  });

  // Bullet / numbered lists: give clean sentence punctuation so narrator pauses naturally
  out = out.replace(/^\s*[-*•]\s+(.+?)\s*$/gm, (_m, item) => {
    const clean = item.trim();
    if (!clean) return '';
    return /[.!?:]$/.test(clean) ? `${clean}` : `${clean}.`;
  });

  if (profile === 'study_notes' || profile === 'tutor') {
    out = out.replace(/^\s*(\d+)[.)]\s+(.+?)\s*$/gm, (_m, num, item) => {
      const clean = item.trim();
      const body = /[.!?:]$/.test(clean) ? clean : `${clean}.`;
      return `Point ${num}: ${body}`;
    });
  }

  // Strip remaining emphasis markers without dropping hyphens or math
  out = out.replace(/(\*\*|__|\*|~~)/g, '');

  // Normalize dashes/arrows for natural spoken pause
  out = out.replace(/\s+—\s+|\s+–\s+/g, ', ');

  // Ensure Option A / B / C / D cleanly pauses in past papers / quizzes
  out = out.replace(/\bOption\s+([A-D]):\s*/g, 'Option $1, ');

  return out;
}

function splitParagraphIntoDisplaySentences(paragraph: string): string[] {
  const trimmed = paragraph.replace(/[ \t]+/g, ' ').trim();
  if (!trimmed) return [];

  // Protect decimals & common abbreviations before sentence boundary scan
  const PROTECTED_TOKEN = '\u0007';
  const protectedText = trimmed
    .replace(/(\d)\.(\d)/g, `$1${PROTECTED_TOKEN}$2`)
    .replace(
      /\b(Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|Fig|Eq|No|vs|etc|approx|e\.g|i\.e)\./gi,
      `$1${PROTECTED_TOKEN}`
    );

  const rawSentences = protectedText
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\u00C0-\u024F\u0400-\uFFFF])/)
    .map((s) => s.replace(new RegExp(PROTECTED_TOKEN, 'g'), '.').trim())
    .filter(Boolean);

  return rawSentences.length > 0 ? rawSentences : [trimmed];
}

function splitLongClause(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const results: string[] = [];
  let remaining = text.trim();

  while (remaining.length > maxChars) {
    // Prefer splitting cleanly on semicolon, colon, comma, or whitespace before maxChars
    const windowStr = remaining.slice(0, maxChars);
    let splitAt = Math.max(
      windowStr.lastIndexOf('; '),
      windowStr.lastIndexOf(': '),
      windowStr.lastIndexOf(', ')
    );
    if (splitAt < Math.floor(maxChars * 0.45)) {
      splitAt = windowStr.lastIndexOf(' ');
    }
    if (splitAt < Math.floor(maxChars * 0.3)) {
      splitAt = maxChars;
    } else {
      splitAt += 1;
    }

    const head = remaining.slice(0, splitAt).trim();
    if (head) results.push(head);
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) {
    results.push(remaining);
  }
  return results;
}

export function normalizeTextForSpeech(
  rawText: string,
  options: SpeechPreprocessOptions = {}
): string {
  if (!rawText || !rawText.trim()) return '';

  const profile = inferSpeechProfile(rawText, options.profile);
  const autoMath = options.autoMathSpeech !== false;
  const autoAcronyms = options.autoExpandAcronyms !== false;
  const readCodeSnippet = Boolean(options.readCodeSnippet);
  const isEnglish = !options.languageCode || options.languageCode.toLowerCase().startsWith('en');

  let text = cleanMarkdownAndStructure(rawText, profile, readCodeSnippet);

  if (isEnglish) {
    for (const [pattern, replacement] of LATIN_ABBREVIATIONS) {
      text = text.replace(pattern, replacement);
    }

    text = normalizeCurrencyAndNumbers(text);

    // Chemical formulas & scientific units (especially helpful in science/notes/tutor)
    for (const [pattern, replacement] of CHEMICAL_FORMULAS) {
      text = text.replace(pattern, replacement);
    }
    for (const [pattern, replacement] of SCIENTIFIC_UNITS) {
      text = text.replace(pattern, replacement);
    }

    if (autoMath) {
      text = normalizeMathForSpeech(text, profile === 'mathematics' || profile === 'science');
    }

    if (autoAcronyms) {
      for (const [pattern, replacement] of EDUCATIONAL_ACRONYMS) {
        text = text.replace(pattern, replacement);
      }
    }
  }

  // Apply custom user pronunciation rules last so user overrides always win
  text = applyCustomPronunciations(text, options.customPronunciations);

  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function prepareSpeechScript(
  rawText: string,
  options: SpeechPreprocessOptions = {}
): PreparedSpeechScript {
  const detectedProfile = inferSpeechProfile(rawText, options.profile);
  const maxSegmentChars = Math.max(120, Math.min(800, options.maxSegmentChars ?? 340));

  const displayClean = cleanMarkdownAndStructure(
    rawText,
    detectedProfile,
    Boolean(options.readCodeSnippet)
  );
  const displayParagraphs = displayClean
    .split(/\n{2,}|\n(?=[A-Z])/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const safeParagraphs =
    displayParagraphs.length > 0
      ? displayParagraphs
      : [rawText.replace(/\s+/g, ' ').trim()].filter(Boolean);

  const rawUnits: Array<{ display: string; spoken: string; paragraphIndex: number; paragraphEnd: boolean }> = [];

  safeParagraphs.forEach((para, pIdx) => {
    const sentences = splitParagraphIntoDisplaySentences(para);
    sentences.forEach((sentence, sIdx) => {
      const clauseParts = splitLongClause(sentence, maxSegmentChars);
      clauseParts.forEach((part, cIdx) => {
        const spokenPart = normalizeTextForSpeech(part, {
          ...options,
          profile: detectedProfile,
        });
        if (!spokenPart) return;
        rawUnits.push({
          display: part,
          spoken: spokenPart,
          paragraphIndex: pIdx,
          paragraphEnd: sIdx === sentences.length - 1 && cIdx === clauseParts.length - 1,
        });
      });
    });
  });

  // Pack short consecutive sentences inside the same paragraph up to maxSegmentChars
  // so neural voices maintain natural flow across sentences without excessive API roundtrips.
  const segments: SpeechSegment[] = [];
  let accDisplay = '';
  let accSpoken = '';
  let accParagraphIdx = 0;

  const flushSegment = (paragraphBreakAfter: boolean) => {
    if (!accSpoken.trim()) return;
    const words = Math.max(1, accSpoken.trim().split(/\s+/).length);
    const estSec = Math.max(1.2, Number((words / 2.55).toFixed(1)));
    segments.push({
      index: segments.length,
      displayText: accDisplay.trim(),
      spokenText: accSpoken.trim(),
      paragraphIndex: accParagraphIdx,
      paragraphBreakAfter,
      estimatedDurationSec: estSec,
    });
    accDisplay = '';
    accSpoken = '';
  };

  for (let i = 0; i < rawUnits.length; i++) {
    const unit = rawUnits[i];
    if (!accSpoken) {
      accDisplay = unit.display;
      accSpoken = unit.spoken;
      accParagraphIdx = unit.paragraphIndex;
    } else if (
      unit.paragraphIndex === accParagraphIdx &&
      accSpoken.length + 1 + unit.spoken.length <= maxSegmentChars
    ) {
      accDisplay = `${accDisplay} ${unit.display}`;
      accSpoken = `${accSpoken} ${unit.spoken}`;
    } else {
      flushSegment(unit.paragraphIndex !== accParagraphIdx);
      accDisplay = unit.display;
      accSpoken = unit.spoken;
      accParagraphIdx = unit.paragraphIndex;
    }

    if (unit.paragraphEnd) {
      flushSegment(true);
    }
  }
  flushSegment(false);

  const spokenFullText = segments.map((s) => s.spokenText).join(' ');
  const totalEstimatedDurationSec = Number(
    segments.reduce((sum, seg) => sum + seg.estimatedDurationSec, 0).toFixed(1)
  );

  return {
    rawText,
    spokenFullText,
    segments,
    detectedProfile,
    totalEstimatedDurationSec,
  };
}
