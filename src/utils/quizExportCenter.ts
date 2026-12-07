import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import type { Question, QuizResponse } from '../types/quiz';
import type {
  ExportChoiceLabelStyle,
  ExportCustomizationConfig,
  ExportFileIntegrityResult,
  ExportFormatId,
  ExportNumberingStyle,
  ExportPageSize,
  ExportValidationReport,
} from '../types/customizationExport';
import {
  escapeHtml,
  formatMathToPdfSafeText,
  formatMathToPlainUnicode,
  formatMathToRichHtml,
  parseTextForRichRuns,
} from './mathNotation';

export const EXPORT_CONFIG_STORAGE_KEY = 'quizme_export_center_config_v1';

export const DEFAULT_EXPORT_CONFIG: ExportCustomizationConfig = {
  pageSize: 'a4',
  orientation: 'portrait',
  margins: 'standard',
  spacing: 'comfortable',
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSizePt: 11,
  headingStyle: 'academic',
  questionStyle: 'clean',
  textColorHex: '#0f172a',
  backgroundColorHex: '#ffffff',
  accentColorHex: '#4f46e5',
  lineSpacing: 1.5,
  numberingStyle: 'numeric_dot',
  choiceLabelStyle: 'A_paren',
  headerText: 'Quiz Me! Study & Assessment Document',
  footerText: 'Generated with Quiz Me! · Keep learning',
  showPageNumbers: true,
  includeCoverPage: false,
  coverSubtitle: 'Comprehensive Assessment & Review Packet',
  institutionName: 'Quiz Me! Learning Workspace',
  logoDataUrl: '',
  watermarkText: '',
  watermarkOpacity: 0.12,
  includeAnswers: true,
  includeExplanations: true,
  includeMarkingScheme: true,
  inkSavingMode: false,
  bwMode: false,
  pageBreakMode: 'keep_together',
};

export function loadSavedExportConfig(): ExportCustomizationConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_EXPORT_CONFIG };
    }
    const raw = window.localStorage.getItem(EXPORT_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EXPORT_CONFIG };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_EXPORT_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_EXPORT_CONFIG };
  }
}

export function saveExportConfig(config: ExportCustomizationConfig): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(EXPORT_CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore storage errors
  }
}

export function getFilteredQuizQuestions(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): Question[] {
  const qs = Array.isArray(quiz.questions) ? quiz.questions : [];
  if (config.selectedQuestionIds && config.selectedQuestionIds.length > 0) {
    const idSet = new Set(config.selectedQuestionIds);
    const filtered = qs.filter((q) => idSet.has(q.id));
    if (filtered.length > 0) return filtered;
  }
  return qs;
}

export function formatQuestionNumber(index: number, style: ExportNumberingStyle): string {
  const n = index + 1;
  switch (style) {
    case 'q_prefix':
      return `Q${n}`;
    case 'paren':
      return `${n})`;
    case 'roman':
      return `${toRoman(n)}.`;
    case 'numeric_dot':
    default:
      return `${n}.`;
  }
}

export function formatChoiceLabel(index: number, style: ExportChoiceLabelStyle): string {
  const upper = String.fromCharCode(65 + (index % 26));
  const lower = String.fromCharCode(97 + (index % 26));
  switch (style) {
    case 'paren_A':
      return `(${upper})`;
    case 'A_dot':
      return `${upper}.`;
    case 'a_paren':
      return `${lower})`;
    case 'A_paren':
    default:
      return `${upper})`;
  }
}

function toRoman(num: number): string {
  const lookup: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, Math.min(3999, Math.floor(num)));
  let out = '';
  for (const [val, sym] of lookup) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

const PAGE_DIMENSIONS_MM: Record<ExportPageSize, [number, number]> = {
  a4: [210, 297],
  a5: [148, 210],
  letter: [215.9, 279.4],
  legal: [215.9, 355.6],
};

function getPageDimensionsMm(
  size: ExportPageSize,
  orientation: 'portrait' | 'landscape'
): [number, number] {
  const [w, h] = PAGE_DIMENSIONS_MM[size] || PAGE_DIMENSIONS_MM.a4;
  return orientation === 'landscape' ? [h, w] : [w, h];
}

function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const cleaned = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  const num = parseInt(cleaned, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function toGrayscaleRgb(rgb: [number, number, number]): [number, number, number] {
  const lum = Math.round(0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]);
  return [lum, lum, lum];
}

function getEffectiveExportColors(config: ExportCustomizationConfig): {
  textHex: string;
  bgHex: string;
  accentHex: string;
  textRgb: [number, number, number];
  bgRgb: [number, number, number];
  accentRgb: [number, number, number];
} {
  let textRgb = hexToRgbTuple(config.textColorHex, [15, 23, 42]);
  let bgRgb = config.inkSavingMode
    ? ([255, 255, 255] as [number, number, number])
    : hexToRgbTuple(config.backgroundColorHex, [255, 255, 255]);
  let accentRgb = config.inkSavingMode
    ? ([51, 65, 85] as [number, number, number])
    : hexToRgbTuple(config.accentColorHex, [79, 70, 229]);

  if (config.bwMode) {
    textRgb = toGrayscaleRgb(textRgb);
    bgRgb = [255, 255, 255];
    accentRgb = toGrayscaleRgb(accentRgb);
  }

  const toHex = (c: [number, number, number]) =>
    '#' + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');

  return {
    textHex: toHex(textRgb),
    bgHex: toHex(bgRgb),
    accentHex: toHex(accentRgb),
    textRgb,
    bgRgb,
    accentRgb,
  };
}

function buildMarkingSchemeLines(q: Question): string[] {
  if (q.rubric && Array.isArray(q.rubric) && q.rubric.length > 0) {
    return q.rubric.map((r) => String(r));
  }
  const pts = q.points || (q.type === 'open_explanation' ? 4 : q.type === 'fill_in_blank' ? 2 : 1);
  if (q.type === 'multiple_choice' || pts <= 1) {
    return [`[B1] ${pts} mark for selecting the verified target answer: "${q.correct_answer}"`];
  }
  return [
    `[M1] 1 mark for identifying the core concept / method`,
    `[A1] ${Math.max(1, pts - 1)} mark(s) for accurate final answer: "${q.correct_answer}"`,
  ];
}

export function isValidLogoDataUrl(url?: string): boolean {
  if (!url) return true;
  return /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(url.trim());
}

/**
 * Pre-export structural, formatting, and media validation
 */
export function validateQuizForExport(
  quiz: QuizResponse | null | undefined,
  config: ExportCustomizationConfig
): ExportValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!quiz) {
    return {
      ready: false,
      errors: ['No quiz data provided for export.'],
      warnings: [],
      questionCount: 0,
      mediaCount: 0,
      missingAnswersCount: 0,
    };
  }

  if (!quiz.quiz_title || !quiz.quiz_title.trim()) {
    warnings.push('Quiz title is empty; a fallback title will be used.');
  }

  const questions = getFilteredQuizQuestions(quiz, config);
  if (questions.length === 0) {
    errors.push('Quiz has 0 selected questions to export.');
  }

  let missingAnswersCount = 0;
  let mediaCount = 0;
  const seenPrompts = new Set<string>();

  if (config.logoDataUrl && !isValidLogoDataUrl(config.logoDataUrl)) {
    warnings.push('Custom logo is not a supported image data URL (PNG/JPEG/SVG); logo will be omitted.');
  } else if (config.logoDataUrl) {
    mediaCount += 1;
  }

  questions.forEach((q, idx) => {
    const prompt = (q.question || '').trim();
    if (!prompt) {
      errors.push(`Question ${idx + 1} has empty prompt text.`);
    } else {
      const normalized = prompt.toLowerCase();
      if (seenPrompts.has(normalized)) {
        warnings.push(`Question ${idx + 1} appears to duplicate an earlier question.`);
      }
      seenPrompts.add(normalized);
    }

    if (q.type === 'multiple_choice' && (!q.options || q.options.length < 2)) {
      warnings.push(`Question ${idx + 1} is marked multiple-choice but has fewer than 2 options.`);
    }

    if (!q.correct_answer || !String(q.correct_answer).trim()) {
      missingAnswersCount += 1;
      if (config.includeAnswers) {
        warnings.push(`Question ${idx + 1} is missing an explicit correct answer.`);
      }
    }

    if (q.image_url) mediaCount += 1;
  });

  if (config.fontSizePt < 7 || config.fontSizePt > 24) {
    warnings.push('Font size clamped cleanly to readable print bounds (7pt - 24pt).');
  }

  return {
    ready: errors.length === 0,
    errors,
    warnings,
    questionCount: questions.length,
    mediaCount,
    missingAnswersCount,
  };
}

function getSafeSlug(title?: string): string {
  return (
    (title || 'quizme_export')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'quizme_export'
  );
}

// ============================================================================
// FORMAT 1: TXT
// ============================================================================
export function generateTxtExport(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): string {
  const questions = getFilteredQuizQuestions(quiz, config);
  const fmt = (s?: string) => formatMathToPlainUnicode(s || '');
  const lines: string[] = [];

  if (config.headerText) lines.push(config.headerText.toUpperCase());
  lines.push('========================================================================');
  if (config.includeCoverPage) {
    if (config.institutionName) lines.push(config.institutionName.toUpperCase());
    lines.push(fmt(quiz.quiz_title).toUpperCase());
    if (config.coverSubtitle) lines.push(config.coverSubtitle);
    lines.push('------------------------------------------------------------------------');
  } else {
    lines.push(fmt(quiz.quiz_title || 'Untitled Quiz'));
  }
  lines.push(
    `Difficulty: ${quiz.difficulty || 'Intermediate'} | Questions: ${questions.length} | Date: ${new Date().toLocaleDateString()}`
  );
  if (config.watermarkText) lines.push(`[${config.watermarkText}]`);
  lines.push('========================================================================\n');

  if (quiz.summary) {
    lines.push(`Summary: ${fmt(quiz.summary)}\n`);
  }

  questions.forEach((q, idx) => {
    const qLabel = formatQuestionNumber(idx, config.numberingStyle);
    lines.push(`${qLabel} ${fmt(q.question)}${q.points ? ` [${q.points} pts]` : ''}`);
    if (q.code_snippet) {
      lines.push('--- Code / Reference ---');
      lines.push(q.code_snippet);
      lines.push('------------------------');
    }
    if (q.options && q.options.length > 0) {
      q.options.forEach((opt, optIdx) => {
        lines.push(`   ${formatChoiceLabel(optIdx, config.choiceLabelStyle)} ${fmt(opt)}`);
      });
    } else if (q.type === 'fill_in_blank' && q.blank_context) {
      lines.push(
        `   ${fmt(q.blank_context.prefix || '')} [ ________ ] ${fmt(q.blank_context.suffix || '')}`
      );
    } else {
      lines.push('   Answer: ___________________________________________________________');
    }
    lines.push('');
  });

  if (config.includeAnswers) {
    lines.push('\n========================================================================');
    lines.push('ANSWER KEY & SOLUTIONS');
    lines.push('========================================================================\n');
    questions.forEach((q, idx) => {
      const qLabel = formatQuestionNumber(idx, config.numberingStyle);
      lines.push(`${qLabel} Answer: ${fmt(q.correct_answer || '(Not specified)')}`);
      if (config.includeExplanations && q.explanation) {
        lines.push(`   Explanation: ${fmt(q.explanation)}`);
      }
      if (config.includeMarkingScheme) {
        buildMarkingSchemeLines(q).forEach((m) => lines.push(`   • ${fmt(m)}`));
      }
      lines.push('');
    });
  }

  if (config.footerText) {
    lines.push(`--- ${config.footerText} ---`);
  }
  return lines.join('\n');
}

// ============================================================================
// FORMAT 2: CSV
// ============================================================================
function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvExport(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): string {
  const questions = getFilteredQuizQuestions(quiz, config);
  const fmt = (s?: string) => formatMathToPlainUnicode(s || '');

  const headers = [
    'Number',
    'Question',
    'Type',
    'Option A',
    'Option B',
    'Option C',
    'Option D',
    ...(config.includeAnswers ? ['Correct Answer'] : []),
    ...(config.includeExplanations ? ['Explanation'] : []),
    ...(config.includeMarkingScheme ? ['Marking Scheme'] : []),
    'Domain',
    'Points',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  questions.forEach((q, idx) => {
    const opts = q.options || [];
    const cells: unknown[] = [
      formatQuestionNumber(idx, config.numberingStyle),
      fmt(q.question),
      q.type || 'multiple_choice',
      fmt(opts[0] || ''),
      fmt(opts[1] || ''),
      fmt(opts[2] || ''),
      fmt(opts[3] || ''),
    ];
    if (config.includeAnswers) cells.push(fmt(q.correct_answer || ''));
    if (config.includeExplanations) cells.push(fmt(q.explanation || ''));
    if (config.includeMarkingScheme) {
      cells.push(buildMarkingSchemeLines(q).map(fmt).join(' | '));
    }
    cells.push(q.domain || 'General', q.points ?? 10);
    rows.push(cells.map(escapeCsvCell).join(','));
  });

  return '\ufeff' + rows.join('\r\n');
}

// ============================================================================
// FORMAT 3: JSON
// ============================================================================
export function generateJsonExport(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): string {
  const questions = getFilteredQuizQuestions(quiz, config);
  const payload = {
    app: 'Quiz Me!',
    schemaVersion: '3.0',
    exportedAt: new Date().toISOString(),
    institutionName: config.institutionName || undefined,
    quiz_title: quiz.quiz_title,
    summary: quiz.summary,
    difficulty: quiz.difficulty || 'Intermediate',
    persona: quiz.persona || 'Student',
    subject: quiz.subject,
    tags: quiz.tags || [],
    study_guide: quiz.study_guide,
    total_questions: questions.length,
    questions: questions.map((q, idx) => ({
      index: idx + 1,
      id: q.id ?? idx + 1,
      type: q.type,
      question: q.question,
      options: q.options || null,
      correct_answer: config.includeAnswers ? q.correct_answer : '',
      explanation: config.includeExplanations ? q.explanation : '',
      marking_scheme: config.includeMarkingScheme ? buildMarkingSchemeLines(q) : undefined,
      points: q.points ?? 10,
      domain: q.domain || 'General',
      bloom_level: q.bloom_level || 'Understand',
      blank_context: q.blank_context,
      code_snippet: q.code_snippet,
      gamified_feedback: q.gamified_feedback,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

// ============================================================================
// FORMAT 4: PRINTABLE HTML
// ============================================================================
export function generatePrintableHtmlExport(
  quiz: QuizResponse,
  config: ExportCustomizationConfig,
  options: { includeToolbar?: boolean } = {}
): string {
  const questions = getFilteredQuizQuestions(quiz, config);
  const colors = getEffectiveExportColors(config);
  const fmtRich = (s?: string) =>
    formatMathToRichHtml(s || '', { useKatex: false, stackedFractions: true });

  const marginMm =
    config.margins === 'narrow' ? '10mm' : config.margins === 'wide' ? '24mm' : '16mm';
  const itemGapPx =
    config.spacing === 'compact' ? '10px' : config.spacing === 'relaxed' ? '26px' : '18px';
  const fontPt = Math.max(7, Math.min(24, config.fontSizePt || 11));
  const pageSizeCss = `${config.pageSize} ${config.orientation}`;

  const logoHtml =
    config.logoDataUrl && isValidLogoDataUrl(config.logoDataUrl)
      ? `<img src="${escapeHtml(config.logoDataUrl)}" alt="Institution Logo" style="max-height:48px;max-width:140px;object-fit:contain;" />`
      : '';

  const coverHtml = config.includeCoverPage
    ? `
      <section class="cover-page">
        <div style="text-align:center;max-width:540px;margin:auto;">
          ${logoHtml ? `<div style="margin-bottom:18px;">${logoHtml}</div>` : ''}
          ${config.institutionName ? `<div style="font-size:10pt;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${colors.accentHex};margin-bottom:10px;">${escapeHtml(config.institutionName)}</div>` : ''}
          <h1 style="font-size:${Math.round(fontPt * 2.1)}pt;font-weight:800;margin:0 0 12px 0;color:${colors.textHex};">${fmtRich(quiz.quiz_title)}</h1>
          <p style="font-size:${Math.round(fontPt * 1.1)}pt;opacity:0.8;margin:0 0 24px 0;">${escapeHtml(config.coverSubtitle || quiz.summary || '')}</p>
          <div style="border-top:2px solid ${colors.accentHex};padding-top:14px;font-size:10pt;">
            ${questions.length} Questions &bull; ${escapeHtml(quiz.difficulty || 'Intermediate')} &bull; ${new Date().toLocaleDateString()}
          </div>
        </div>
      </section>
    `
    : '';

  const qHtml = questions
    .map((q, idx) => {
      const numLabel = formatQuestionNumber(idx, config.numberingStyle);
      const qBoxClass =
        config.questionStyle === 'card'
          ? 'q-card'
          : config.questionStyle === 'bordered'
          ? 'q-bordered'
          : 'q-clean';
      const breakClass =
        config.pageBreakMode === 'one_per_page'
          ? 'q-page-break'
          : config.pageBreakMode === 'keep_together'
          ? 'q-keep-together'
          : '';

      const optionsHtml =
        q.options && q.options.length > 0
          ? `<div class="options-list">
              ${q.options
                .map(
                  (opt, oIdx) => `
                  <div class="option-item">
                    <span class="opt-label">${escapeHtml(formatChoiceLabel(oIdx, config.choiceLabelStyle))}</span>
                    <span>${fmtRich(opt)}</span>
                  </div>
                `
                )
                .join('')}
            </div>`
          : `<div class="written-lines">
              <div class="line"></div>
              <div class="line"></div>
            </div>`;

      return `
        <article class="question-item ${qBoxClass} ${breakClass}">
          <div class="q-head">
            <span class="q-num">${escapeHtml(numLabel)}</span>
            <div class="q-prompt">${fmtRich(q.question)}</div>
            ${q.points ? `<span class="q-pts">[${q.points} pts]</span>` : ''}
          </div>
          ${q.code_snippet ? `<pre class="code-box"><code>${escapeHtml(q.code_snippet)}</code></pre>` : ''}
          ${optionsHtml}
        </article>
      `;
    })
    .join('');

  const answersHtml = config.includeAnswers
    ? `
      <section class="answer-key-section">
        <h2 style="color:${colors.accentHex};border-bottom:2px solid ${colors.accentHex};padding-bottom:6px;margin-bottom:14px;">
          Answer Key${config.includeMarkingScheme ? ' & Marking Scheme' : ''}
        </h2>
        ${questions
          .map((q, idx) => {
            const scheme = config.includeMarkingScheme ? buildMarkingSchemeLines(q) : [];
            return `
              <div class="answer-item">
                <div><strong>${escapeHtml(formatQuestionNumber(idx, config.numberingStyle))}</strong> Correct Answer: <span style="color:${colors.accentHex};font-weight:700;">${fmtRich(q.correct_answer || '(Not specified)')}</span></div>
                ${config.includeExplanations && q.explanation ? `<div class="ans-exp">${fmtRich(q.explanation)}</div>` : ''}
                ${scheme.length > 0 ? `<ul class="ans-rubric">${scheme.map((s) => `<li>${fmtRich(s)}</li>`).join('')}</ul>` : ''}
              </div>
            `;
          })
          .join('')}
      </section>
    `
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(formatMathToPlainUnicode(quiz.quiz_title || 'Quiz Export'))}</title>
  <style>
    @page {
      size: ${pageSizeCss};
      margin: ${marginMm};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      font-family: ${config.fontFamily || 'system-ui, sans-serif'};
      font-size: ${fontPt}pt;
      line-height: ${config.lineSpacing || 1.5};
      color: ${colors.textHex};
      background-color: ${colors.bgHex};
      ${config.bwMode ? 'filter: grayscale(100%);' : ''}
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-shell { max-width: 820px; margin: 0 auto; position: relative; }
    .watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      font-size: 48pt;
      font-weight: 900;
      color: ${colors.accentHex};
      opacity: ${Math.max(0.03, Math.min(0.4, config.watermarkOpacity || 0.12))};
      transform: rotate(-30deg);
      z-index: 0;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: ${config.headingStyle === 'academic' ? `2px solid ${colors.textHex}` : `2px solid ${colors.accentHex}`};
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .header-strip {
      font-size: 8.5pt;
      opacity: 0.7;
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .cover-page {
      min-height: 82vh;
      display: flex;
      align-items: center;
      justify-content: center;
      page-break-after: always;
      border: 1px solid #e2e8f0;
      padding: 32px;
      margin-bottom: 24px;
    }
    .question-item { margin-bottom: ${itemGapPx}; position: relative; z-index: 1; }
    .q-keep-together { break-inside: avoid; page-break-inside: avoid; }
    .q-page-break { break-after: page; page-break-after: always; }
    .q-card {
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: ${config.inkSavingMode ? '#ffffff' : 'rgba(148,163,184,0.06)'};
    }
    .q-bordered { padding: 10px 12px; border-bottom: 1px solid #cbd5e1; }
    .q-head { display: flex; align-items: baseline; gap: 8px; font-weight: 700; }
    .q-num { color: ${colors.accentHex}; font-weight: 800; flex-shrink: 0; }
    .q-prompt { flex: 1; }
    .q-pts { font-size: 8.5pt; opacity: 0.75; white-space: nowrap; }
    .options-list { margin: 8px 0 0 22px; display: grid; gap: 4px; }
    .option-item { display: flex; gap: 8px; align-items: baseline; }
    .opt-label { font-weight: 700; color: ${colors.accentHex}; min-width: 24px; }
    .written-lines { margin: 10px 0 0 22px; }
    .written-lines .line { height: 22px; border-bottom: 1px dashed #94a3b8; }
    .code-box {
      background: #0f172a; color: #f8fafc; padding: 8px 10px; border-radius: 6px;
      font-family: ui-monospace, monospace; font-size: 9pt; overflow-x: auto; margin: 8px 0 0 22px;
    }
    .answer-key-section { page-break-before: always; margin-top: 28px; position: relative; z-index: 1; }
    .answer-item {
      padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px;
      margin-bottom: 10px; break-inside: avoid; page-break-inside: avoid;
    }
    .ans-exp { font-size: 9.5pt; opacity: 0.85; margin-top: 4px; }
    .ans-rubric { margin: 4px 0 0 18px; padding: 0; font-size: 9pt; opacity: 0.85; }
    .doc-footer {
      margin-top: 28px; padding-top: 8px; border-top: 1px solid #cbd5e1;
      font-size: 8.5pt; opacity: 0.75; display: flex; justify-content: space-between;
    }
    .qm-frac { display:inline-flex; flex-direction:column; align-items:center; vertical-align:middle; font-size:0.86em; line-height:1.05; margin:0 2px; }
    .qm-frac-num { border-bottom:1px solid currentColor; padding:0 3px; }
    .qm-frac-den { padding:0 3px; }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  ${config.watermarkText ? `<div class="watermark">${escapeHtml(config.watermarkText)}</div>` : ''}
  <div class="doc-shell">
    ${
      options.includeToolbar
        ? `<div class="no-print" style="margin-bottom:16px;padding:10px 14px;border-radius:10px;background:#1e293b;color:#fff;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-weight:700;font-size:10pt;">Printable Assessment Ready</span>
            <button onclick="window.print()" style="background:#4f46e5;color:#fff;border:none;padding:6px 14px;border-radius:8px;font-weight:700;cursor:pointer;">Print / Save PDF</button>
          </div>`
        : ''
    }
    ${config.headerText ? `<div class="header-strip"><span>${escapeHtml(config.headerText)}</span>${config.showPageNumbers ? '<span>Printable Edition</span>' : ''}</div>` : ''}
    ${coverHtml}
    <header class="doc-header">
      <div>
        ${config.institutionName ? `<div style="font-size:8.5pt;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:${colors.accentHex};">${escapeHtml(config.institutionName)}</div>` : ''}
        <h1 style="margin:2px 0 4px 0;font-size:${Math.round(fontPt * 1.55)}pt;">${fmtRich(quiz.quiz_title || 'Quiz Worksheet')}</h1>
        <div style="font-size:9pt;opacity:0.75;">
          ${questions.length} Questions &bull; ${escapeHtml(quiz.difficulty || 'Intermediate')} &bull; ${new Date().toLocaleDateString()}
        </div>
      </div>
      ${logoHtml}
    </header>
    ${quiz.summary ? `<p style="font-size:9.5pt;opacity:0.85;margin:0 0 16px 0;">${fmtRich(quiz.summary)}</p>` : ''}
    <main>${qHtml}</main>
    ${answersHtml}
    ${config.footerText || config.showPageNumbers ? `<footer class="doc-footer"><span>${escapeHtml(config.footerText || '')}</span>${config.showPageNumbers ? `<span>${questions.length} items</span>` : ''}</footer>` : ''}
  </div>
</body>
</html>`;
}

// ============================================================================
// FORMAT 5: REAL PDF VIA JSPDF
// ============================================================================
export function generatePdfBytes(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): Uint8Array {
  const questions = getFilteredQuizQuestions(quiz, config);
  const colors = getEffectiveExportColors(config);
  const [pageW, pageH] = getPageDimensionsMm(config.pageSize, config.orientation);
  const doc = new jsPDF({
    orientation: config.orientation,
    unit: 'mm',
    format: config.pageSize,
  });

  const marginMm = config.margins === 'narrow' ? 11 : config.margins === 'wide' ? 24 : 16;
  const contentW = Math.max(60, pageW - marginMm * 2);
  const fontPt = Math.max(7, Math.min(20, config.fontSizePt || 11));
  const lineH = Math.max(4, (fontPt * 0.3527) * (config.lineSpacing || 1.45));
  const itemSpacingMm = config.spacing === 'compact' ? 3 : config.spacing === 'relaxed' ? 9 : 6;
  const pdfFont = /mono|courier/i.test(config.fontFamily)
    ? 'courier'
    : /serif|georgia|lora|merriweather|times/i.test(config.fontFamily)
    ? 'times'
    : 'helvetica';

  const paintPageBackgroundAndChrome = (pageNum: number) => {
    doc.setFillColor(...colors.bgRgb);
    doc.rect(0, 0, pageW, pageH, 'F');

    if (config.headerText) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(formatMathToPdfSafeText(config.headerText), marginMm, 9);
    }

    if (config.watermarkText) {
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(34);
      doc.setTextColor(
        Math.min(235, colors.accentRgb[0] + 125),
        Math.min(235, colors.accentRgb[1] + 125),
        Math.min(235, colors.accentRgb[2] + 125)
      );
      doc.text(formatMathToPdfSafeText(config.watermarkText), pageW / 2, pageH / 2, {
        align: 'center',
        angle: 32,
      });
    }

    if (config.footerText || config.showPageNumbers) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      if (config.footerText) {
        doc.text(formatMathToPdfSafeText(config.footerText), marginMm, pageH - 7);
      }
      if (config.showPageNumbers) {
        doc.text(`Page ${pageNum}`, pageW - marginMm, pageH - 7, { align: 'right' });
      }
    }
  };

  let pageNumber = 1;
  paintPageBackgroundAndChrome(pageNumber);

  const addNewPage = () => {
    doc.addPage(config.pageSize, config.orientation);
    pageNumber += 1;
    paintPageBackgroundAndChrome(pageNumber);
    return marginMm + 4;
  };

  // Optional Logo
  const embedLogo = (x: number, y: number) => {
    if (
      config.logoDataUrl &&
      /^data:image\/(png|jpeg|jpg);base64,/i.test(config.logoDataUrl)
    ) {
      try {
        const format = /png/i.test(config.logoDataUrl) ? 'PNG' : 'JPEG';
        doc.addImage(config.logoDataUrl, format, x, y, 16, 16);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  };

  let y = marginMm + 4;

  // Optional Cover Page
  if (config.includeCoverPage) {
    embedLogo(pageW / 2 - 8, pageH * 0.24);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...colors.accentRgb);
    if (config.institutionName) {
      doc.text(formatMathToPdfSafeText(config.institutionName.toUpperCase()), pageW / 2, pageH * 0.37, {
        align: 'center',
      });
    }
    doc.setFontSize(Math.min(26, fontPt + 11));
    doc.setTextColor(...colors.textRgb);
    const coverTitleLines = doc.splitTextToSize(
      formatMathToPdfSafeText(quiz.quiz_title || 'Quiz Assessment'),
      contentW - 12
    );
    doc.text(coverTitleLines, pageW / 2, pageH * 0.45, { align: 'center' });
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(fontPt);
    doc.setTextColor(71, 85, 105);
    if (config.coverSubtitle) {
      doc.text(
        formatMathToPdfSafeText(config.coverSubtitle),
        pageW / 2,
        pageH * 0.45 + coverTitleLines.length * 9 + 6,
        { align: 'center' }
      );
    }
    doc.text(
      `${questions.length} Questions  |  ${quiz.difficulty || 'Intermediate'}  |  ${new Date().toLocaleDateString()}`,
      pageW / 2,
      pageH * 0.72,
      { align: 'center' }
    );
    y = addNewPage();
  }

  // Document Header
  const hasLogo = !config.includeCoverPage && embedLogo(pageW - marginMm - 16, y);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...colors.accentRgb);
  if (config.institutionName) {
    doc.text(formatMathToPdfSafeText(config.institutionName.toUpperCase()), marginMm, y + 3);
    y += 6;
  }
  doc.setFontSize(Math.min(22, fontPt + 6));
  doc.setTextColor(...colors.textRgb);
  const titleLines = doc.splitTextToSize(
    formatMathToPdfSafeText(quiz.quiz_title || 'Quiz Assessment'),
    hasLogo ? contentW - 20 : contentW
  );
  doc.text(titleLines, marginMm, y + 4);
  y += titleLines.length * 7 + 3;

  doc.setDrawColor(...colors.accentRgb);
  doc.setLineWidth(0.5);
  doc.line(marginMm, y, pageW - marginMm, y);
  y += 6;

  // Questions
  questions.forEach((q, idx) => {
    const promptText = `${formatQuestionNumber(idx, config.numberingStyle)} ${formatMathToPdfSafeText(q.question)}`;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fontPt);
    const promptLines = doc.splitTextToSize(promptText, contentW);
    const optCount = q.options?.length || 0;
    const estBlockHeight =
      promptLines.length * lineH + Math.max(1, optCount) * lineH + itemSpacingMm + 6;

    if (idx > 0 && config.pageBreakMode === 'one_per_page') {
      y = addNewPage();
    } else if (y + estBlockHeight > pageH - marginMm - 10) {
      y = addNewPage();
    }

    if (config.questionStyle === 'card' || config.questionStyle === 'bordered') {
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(marginMm - 2, y - 4, contentW + 4, estBlockHeight - 2, 2, 2, 'S');
    }

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fontPt);
    doc.setTextColor(...colors.textRgb);
    doc.text(promptLines, marginMm, y);
    y += promptLines.length * lineH + 2;

    if (q.options && q.options.length > 0) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(Math.max(8, fontPt - 0.5));
      q.options.forEach((opt, oIdx) => {
        const optText = `   ${formatChoiceLabel(oIdx, config.choiceLabelStyle)} ${formatMathToPdfSafeText(opt)}`;
        const optLines = doc.splitTextToSize(optText, contentW - 6);
        if (y + optLines.length * lineH > pageH - marginMm - 10) {
          y = addNewPage();
        }
        doc.text(optLines, marginMm + 3, y);
        y += optLines.length * lineH + 1;
      });
    } else {
      doc.setDrawColor(148, 163, 184);
      doc.line(marginMm + 4, y + 5, pageW - marginMm - 4, y + 5);
      doc.line(marginMm + 4, y + 12, pageW - marginMm - 4, y + 12);
      y += 16;
    }

    y += itemSpacingMm;
  });

  // Answer Key Section
  if (config.includeAnswers) {
    y = addNewPage();
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(Math.min(18, fontPt + 3));
    doc.setTextColor(...colors.accentRgb);
    doc.text(
      `Answer Key${config.includeMarkingScheme ? ' & Marking Scheme' : ''}`,
      marginMm,
      y
    );
    y += 8;

    questions.forEach((q, idx) => {
      if (y + 22 > pageH - marginMm - 10) {
        y = addNewPage();
      }
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(fontPt);
      doc.setTextColor(...colors.textRgb);
      const ansLine = `${formatQuestionNumber(idx, config.numberingStyle)} Answer: ${formatMathToPdfSafeText(q.correct_answer || '(Not specified)')}`;
      const ansWrapped = doc.splitTextToSize(ansLine, contentW);
      doc.text(ansWrapped, marginMm, y);
      y += ansWrapped.length * lineH + 1;

      if (config.includeExplanations && q.explanation) {
        doc.setFont(pdfFont, 'normal');
        doc.setFontSize(Math.max(8, fontPt - 1));
        doc.setTextColor(71, 85, 105);
        const expLines = doc.splitTextToSize(
          `Explanation: ${formatMathToPdfSafeText(q.explanation)}`,
          contentW - 4
        );
        doc.text(expLines, marginMm + 3, y);
        y += expLines.length * lineH + 1;
      }

      if (config.includeMarkingScheme) {
        doc.setFont(pdfFont, 'italic');
        doc.setFontSize(Math.max(8, fontPt - 1.5));
        doc.setTextColor(...colors.accentRgb);
        for (const m of buildMarkingSchemeLines(q)) {
          const mLines = doc.splitTextToSize(`• ${formatMathToPdfSafeText(m)}`, contentW - 6);
          doc.text(mLines, marginMm + 4, y);
          y += mLines.length * lineH;
        }
      }
      y += 3;
    });
  }

  const ab = doc.output('arraybuffer');
  return new Uint8Array(ab);
}

// ============================================================================
// FORMAT 6: REAL OOXML DOCX (.docx) VIA JSZIP
// ============================================================================
function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getDocxTwipsPageSize(
  size: ExportPageSize,
  orientation: 'portrait' | 'landscape'
): { w: number; h: number } {
  const [wMm, hMm] = getPageDimensionsMm(size, orientation);
  const mmToTwips = (mm: number) => Math.round((mm / 25.4) * 1440);
  return { w: mmToTwips(wMm), h: mmToTwips(hMm) };
}

function makeDocxParagraphXml(
  text: string,
  opts: {
    bold?: boolean;
    italic?: boolean;
    colorHex?: string;
    sizeHalfPt?: number;
    spaceAfterTwips?: number;
    lineSpacing240?: number;
    fontName?: string;
    pageBreakBefore?: boolean;
    align?: 'left' | 'center' | 'right';
  } = {}
): string {
  const runs = parseTextForRichRuns(text || '');
  const color = (opts.colorHex || '0f172a').replace('#', '');
  const sz = opts.sizeHalfPt || 22;
  const font = escapeXml(opts.fontName || 'Calibri');
  const pPrParts: string[] = [];
  if (opts.pageBreakBefore) pPrParts.push('<w:pageBreakBefore/>');
  if (opts.align) pPrParts.push(`<w:jc w:val="${opts.align}"/>`);
  pPrParts.push(
    `<w:spacing w:after="${opts.spaceAfterTwips ?? 120}" w:line="${opts.lineSpacing240 ?? 300}" w:lineRule="auto"/>`
  );

  const runsXml = (runs.length > 0 ? runs : [{ text: '', sup: false, sub: false }])
    .map((r) => {
      const rPrParts = [
        `<w:rFonts w:ascii="${font}" w:hAnsi="${font}"/>`,
        `<w:sz w:val="${sz}"/>`,
        `<w:szCs w:val="${sz}"/>`,
        `<w:color w:val="${color}"/>`,
      ];
      if (opts.bold) rPrParts.push('<w:b/>');
      if (opts.italic) rPrParts.push('<w:i/>');
      if (r.sup) rPrParts.push('<w:vertAlign w:val="superscript"/>');
      if (r.sub) rPrParts.push('<w:vertAlign w:val="subscript"/>');
      return `<w:r><w:rPr>${rPrParts.join('')}</w:rPr><w:t xml:space="preserve">${escapeXml(r.text)}</w:t></w:r>`;
    })
    .join('');

  return `<w:p><w:pPr>${pPrParts.join('')}</w:pPr>${runsXml}</w:p>`;
}

export async function generateDocxBytes(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): Promise<Uint8Array> {
  const zip = new JSZip();
  const questions = getFilteredQuizQuestions(quiz, config);
  const colors = getEffectiveExportColors(config);
  const primaryFont = (config.fontFamily || 'Calibri').split(',')[0].replace(/['"]/g, '').trim() || 'Calibri';
  const bodyHalfPt = Math.max(14, Math.min(44, Math.round((config.fontSizePt || 11) * 2)));
  const titleHalfPt = Math.min(56, bodyHalfPt + 12);
  const line240 = Math.round((config.lineSpacing || 1.45) * 240);
  const afterTwips = config.spacing === 'compact' ? 80 : config.spacing === 'relaxed' ? 220 : 140;
  const pageDims = getDocxTwipsPageSize(config.pageSize, config.orientation);
  const marginTwips = config.margins === 'narrow' ? 720 : config.margins === 'wide' ? 1800 : 1200;

  const bodyParts: string[] = [];

  if (config.includeCoverPage) {
    if (config.institutionName) {
      bodyParts.push(
        makeDocxParagraphXml(config.institutionName.toUpperCase(), {
          bold: true,
          colorHex: colors.accentHex,
          sizeHalfPt: 22,
          align: 'center',
          spaceAfterTwips: 240,
          fontName: primaryFont,
        })
      );
    }
    bodyParts.push(
      makeDocxParagraphXml(quiz.quiz_title || 'Quiz Assessment', {
        bold: true,
        colorHex: colors.textHex,
        sizeHalfPt: titleHalfPt + 6,
        align: 'center',
        spaceAfterTwips: 180,
        fontName: primaryFont,
      })
    );
    if (config.coverSubtitle) {
      bodyParts.push(
        makeDocxParagraphXml(config.coverSubtitle, {
          italic: true,
          colorHex: '475569',
          sizeHalfPt: bodyHalfPt + 2,
          align: 'center',
          spaceAfterTwips: 360,
          fontName: primaryFont,
        })
      );
    }
    bodyParts.push(
      makeDocxParagraphXml(
        `${questions.length} Questions · ${quiz.difficulty || 'Intermediate'} · ${new Date().toLocaleDateString()}`,
        {
          colorHex: '64748b',
          sizeHalfPt: 20,
          align: 'center',
          spaceAfterTwips: 200,
          fontName: primaryFont,
        }
      )
    );
  }

  if (config.institutionName) {
    bodyParts.push(
      makeDocxParagraphXml(config.institutionName.toUpperCase(), {
        bold: true,
        colorHex: colors.accentHex,
        sizeHalfPt: 18,
        spaceAfterTwips: 40,
        fontName: primaryFont,
        pageBreakBefore: config.includeCoverPage,
      })
    );
  }
  bodyParts.push(
    makeDocxParagraphXml(quiz.quiz_title || 'Quiz Worksheet', {
      bold: true,
      colorHex: colors.textHex,
      sizeHalfPt: titleHalfPt,
      spaceAfterTwips: 80,
      fontName: primaryFont,
      pageBreakBefore: config.includeCoverPage && !config.institutionName,
    })
  );
  bodyParts.push(
    makeDocxParagraphXml(
      `Questions: ${questions.length} | Difficulty: ${quiz.difficulty || 'Intermediate'} | Date: ${new Date().toLocaleDateString()}`,
      {
        colorHex: '64748b',
        sizeHalfPt: 18,
        spaceAfterTwips: 200,
        fontName: primaryFont,
      }
    )
  );
  if (quiz.summary) {
    bodyParts.push(
      makeDocxParagraphXml(`Overview: ${quiz.summary}`, {
        italic: true,
        colorHex: '334155',
        sizeHalfPt: bodyHalfPt,
        spaceAfterTwips: 220,
        fontName: primaryFont,
      })
    );
  }

  questions.forEach((q, idx) => {
    const qLabel = formatQuestionNumber(idx, config.numberingStyle);
    bodyParts.push(
      makeDocxParagraphXml(
        `${qLabel} ${q.question}${q.points ? ` [${q.points} pts]` : ''}`,
        {
          bold: true,
          colorHex: colors.textHex,
          sizeHalfPt: bodyHalfPt,
          spaceAfterTwips: 80,
          lineSpacing240: line240,
          fontName: primaryFont,
          pageBreakBefore: idx > 0 && config.pageBreakMode === 'one_per_page',
        }
      )
    );

    if (q.options && q.options.length > 0) {
      q.options.forEach((opt, oIdx) => {
        bodyParts.push(
          makeDocxParagraphXml(
            `    ${formatChoiceLabel(oIdx, config.choiceLabelStyle)} ${opt}`,
            {
              colorHex: colors.textHex,
              sizeHalfPt: Math.max(14, bodyHalfPt - 1),
              spaceAfterTwips: 50,
              lineSpacing240: line240,
              fontName: primaryFont,
            }
          )
        );
      });
    } else {
      bodyParts.push(
        makeDocxParagraphXml('    Answer: __________________________________________________', {
          colorHex: '64748b',
          sizeHalfPt: bodyHalfPt,
          spaceAfterTwips: afterTwips,
          fontName: primaryFont,
        })
      );
    }

    bodyParts.push(
      makeDocxParagraphXml('', {
        spaceAfterTwips: afterTwips,
        fontName: primaryFont,
      })
    );
  });

  if (config.includeAnswers) {
    bodyParts.push(
      makeDocxParagraphXml(
        `Answer Key${config.includeMarkingScheme ? ' & Marking Scheme' : ''}`,
        {
          bold: true,
          colorHex: colors.accentHex,
          sizeHalfPt: titleHalfPt - 4,
          spaceAfterTwips: 180,
          pageBreakBefore: true,
          fontName: primaryFont,
        }
      )
    );

    questions.forEach((q, idx) => {
      bodyParts.push(
        makeDocxParagraphXml(
          `${formatQuestionNumber(idx, config.numberingStyle)} Correct Answer: ${q.correct_answer || '(Not specified)'}`,
          {
            bold: true,
            colorHex: colors.textHex,
            sizeHalfPt: bodyHalfPt,
            spaceAfterTwips: 60,
            fontName: primaryFont,
          }
        )
      );
      if (config.includeExplanations && q.explanation) {
        bodyParts.push(
          makeDocxParagraphXml(`Explanation: ${q.explanation}`, {
            colorHex: '334155',
            sizeHalfPt: Math.max(14, bodyHalfPt - 2),
            spaceAfterTwips: 60,
            fontName: primaryFont,
          })
        );
      }
      if (config.includeMarkingScheme) {
        for (const m of buildMarkingSchemeLines(q)) {
          bodyParts.push(
            makeDocxParagraphXml(`• ${m}`, {
              italic: true,
              colorHex: colors.accentHex,
              sizeHalfPt: Math.max(14, bodyHalfPt - 2),
              spaceAfterTwips: 50,
              fontName: primaryFont,
            })
          );
        }
      }
    });
  }

  const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  ${makeDocxParagraphXml(config.headerText || quiz.quiz_title || '', {
    colorHex: '64748b',
    sizeHalfPt: 16,
    align: 'right',
    fontName: primaryFont,
  })}
</w:hdr>`;

  const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  ${makeDocxParagraphXml(
    `${config.footerText || ''}${config.watermarkText ? ` [${config.watermarkText}]` : ''}`,
    {
      colorHex: '64748b',
      sizeHalfPt: 16,
      align: 'center',
      fontName: primaryFont,
    }
  )}
</w:ftr>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n')}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHeader1"/>
      <w:footerReference w:type="default" r:id="rIdFooter1"/>
      <w:pgSz w:w="${pageDims.w}" w:h="${pageDims.h}" w:orient="${config.orientation}"/>
      <w:pgMar w:top="${marginTwips}" w:right="${marginTwips}" w:bottom="${marginTwips}" w:left="${marginTwips}" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdHeader1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', rootRelsXml);
  const word = zip.folder('word');
  word?.file('document.xml', documentXml);
  word?.file('header1.xml', headerXml);
  word?.file('footer1.xml', footerXml);
  word?.folder('_rels')?.file('document.xml.rels', docRelsXml);

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

// ============================================================================
// FORMAT 7: REAL OOXML XLSX (.xlsx) VIA JSZIP
// ============================================================================
function colIndexToLetter(idx: number): string {
  let n = idx + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export async function generateXlsxBytes(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): Promise<Uint8Array> {
  const zip = new JSZip();
  const questions = getFilteredQuizQuestions(quiz, config);
  const fmt = (s?: string) => formatMathToPlainUnicode(s || '');

  const sharedStrings: string[] = [];
  const sharedMap = new Map<string, number>();
  const internString = (val: string): number => {
    const str = String(val ?? '');
    const existing = sharedMap.get(str);
    if (existing !== undefined) return existing;
    const idx = sharedStrings.length;
    sharedStrings.push(str);
    sharedMap.set(str, idx);
    return idx;
  };

  const buildSheetXml = (rows: Array<Array<string | number>>): string => {
    const sheetRowsXml = rows
      .map((row, rIdx) => {
        const rowNum = rIdx + 1;
        const cellsXml = row
          .map((cell, cIdx) => {
            const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
            if (typeof cell === 'number' && Number.isFinite(cell)) {
              return `<c r="${ref}" s="${rIdx === 0 ? 1 : 0}"><v>${cell}</v></c>`;
            }
            const sIdx = internString(String(cell ?? ''));
            return `<c r="${ref}" t="s" s="${rIdx === 0 ? 1 : 0}"><v>${sIdx}</v></c>`;
          })
          .join('');
        return `<row r="${rowNum}">${cellsXml}</row>`;
      })
      .join('');

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${sheetRowsXml}</sheetData>
</worksheet>`;
  };

  const sheet1Rows: Array<Array<string | number>> = [
    [
      'Number',
      'Question',
      'Type',
      'Option A',
      'Option B',
      'Option C',
      'Option D',
      ...(config.includeAnswers ? ['Correct Answer'] : []),
      ...(config.includeExplanations ? ['Explanation'] : []),
      ...(config.includeMarkingScheme ? ['Marking Scheme'] : []),
      'Domain',
      'Points',
    ],
  ];

  questions.forEach((q, idx) => {
    const opts = q.options || [];
    const row: Array<string | number> = [
      formatQuestionNumber(idx, config.numberingStyle),
      fmt(q.question),
      q.type || 'multiple_choice',
      fmt(opts[0] || ''),
      fmt(opts[1] || ''),
      fmt(opts[2] || ''),
      fmt(opts[3] || ''),
    ];
    if (config.includeAnswers) row.push(fmt(q.correct_answer || ''));
    if (config.includeExplanations) row.push(fmt(q.explanation || ''));
    if (config.includeMarkingScheme) row.push(buildMarkingSchemeLines(q).map(fmt).join(' | '));
    row.push(q.domain || 'General', q.points ?? 10);
    sheet1Rows.push(row);
  });

  const sheet2Rows: Array<Array<string | number>> = [
    ['Property', 'Value'],
    ['Quiz Title', fmt(quiz.quiz_title)],
    ['Summary', fmt(quiz.summary || '')],
    ['Difficulty', quiz.difficulty || 'Intermediate'],
    ['Institution', config.institutionName || 'Quiz Me!'],
    ['Question Count', questions.length],
    ['Answers Included', config.includeAnswers ? 'Yes' : 'No'],
    ['Exported At', new Date().toISOString()],
  ];

  const sheet1Xml = buildSheetXml(sheet1Rows);
  const sheet2Xml = buildSheetXml(sheet2Rows);

  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">
  ${sharedStrings.map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`).join('')}
</sst>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Questions" sheetId="1" r:id="rId1"/>
    <sheet name="Summary" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', rootRelsXml);
  const xl = zip.folder('xl');
  xl?.file('workbook.xml', workbookXml);
  xl?.file('styles.xml', stylesXml);
  xl?.file('sharedStrings.xml', sharedStringsXml);
  xl?.folder('_rels')?.file('workbook.xml.rels', workbookRelsXml);
  const worksheets = xl?.folder('worksheets');
  worksheets?.file('sheet1.xml', sheet1Xml);
  worksheets?.file('sheet2.xml', sheet2Xml);

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

// ============================================================================
// FORMAT 8: REAL PPTX (.pptx) VIA PPTXGENJS
// ============================================================================
export async function generatePptxBytes(
  quiz: QuizResponse,
  config: ExportCustomizationConfig
): Promise<Uint8Array> {
  const questions = getFilteredQuizQuestions(quiz, config);
  const colors = getEffectiveExportColors(config);
  const pptx = new PptxGenJS();
  pptx.layout = config.orientation === 'portrait' ? 'LAYOUT_4x3' : 'LAYOUT_16x9';
  pptx.author = config.institutionName || 'Quiz Me!';
  pptx.title = formatMathToPlainUnicode(quiz.quiz_title || 'Quiz Presentation');

  const bgHex = colors.bgHex.replace('#', '');
  const textHex = colors.textHex.replace('#', '');
  const accentHex = colors.accentHex.replace('#', '');
  const fontFace = (config.fontFamily || 'Arial').split(',')[0].replace(/['"]/g, '').trim() || 'Arial';

  // Cover Slide
  const cover = pptx.addSlide();
  cover.background = { color: bgHex };
  if (config.institutionName) {
    cover.addText(config.institutionName.toUpperCase(), {
      x: 0.7,
      y: 1.0,
      w: 8.6,
      h: 0.4,
      fontSize: 12,
      bold: true,
      color: accentHex,
      fontFace,
    });
  }
  cover.addText(formatMathToPlainUnicode(quiz.quiz_title || 'Quiz Deck'), {
    x: 0.7,
    y: 1.7,
    w: 8.6,
    h: 1.2,
    fontSize: 28,
    bold: true,
    color: textHex,
    fontFace,
  });
  cover.addText(
    `${questions.length} Questions  •  ${quiz.difficulty || 'Intermediate'}  •  ${new Date().toLocaleDateString()}`,
    {
      x: 0.7,
      y: 3.1,
      w: 8.6,
      h: 0.5,
      fontSize: 13,
      color: '64748b',
      fontFace,
    }
  );
  if (config.watermarkText) {
    cover.addText(config.watermarkText, {
      x: 0.7,
      y: 4.8,
      w: 8.6,
      h: 0.4,
      fontSize: 10,
      italic: true,
      color: accentHex,
      fontFace,
    });
  }

  // Question Slides
  questions.forEach((q, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: bgHex };

    slide.addText(
      `${formatQuestionNumber(idx, config.numberingStyle)}  (${idx + 1} of ${questions.length})${q.domain ? `  •  ${q.domain}` : ''}`,
      {
        x: 0.6,
        y: 0.35,
        w: 8.8,
        h: 0.35,
        fontSize: 10,
        bold: true,
        color: accentHex,
        fontFace,
      }
    );

    slide.addText(formatMathToPlainUnicode(q.question), {
      x: 0.6,
      y: 0.8,
      w: 8.8,
      h: 1.15,
      fontSize: Math.min(22, Math.max(14, config.fontSizePt + 5)),
      bold: true,
      color: textHex,
      fontFace,
      valign: 'top',
    });

    if (q.options && q.options.length > 0) {
      const optionLines = q.options.map((opt, oIdx) => ({
        text: `${formatChoiceLabel(oIdx, config.choiceLabelStyle)}  ${formatMathToPlainUnicode(opt)}`,
        options: {
          breakLine: true,
          color: textHex,
          fontSize: Math.max(12, config.fontSizePt + 1),
        },
      }));
      slide.addText(optionLines, {
        x: 0.7,
        y: 2.1,
        w: 8.6,
        h: 2.3,
        fontFace,
        valign: 'top',
      });
    } else {
      slide.addText('Written / Short Response Prompt', {
        x: 0.7,
        y: 2.2,
        w: 8.6,
        h: 0.6,
        italic: true,
        fontSize: 13,
        color: '64748b',
        fontFace,
      });
    }

    if (config.includeAnswers) {
      const notesLines = [`Answer: ${formatMathToPlainUnicode(q.correct_answer || '')}`];
      if (config.includeExplanations && q.explanation) {
        notesLines.push(`Explanation: ${formatMathToPlainUnicode(q.explanation)}`);
      }
      if (config.includeMarkingScheme) {
        notesLines.push(...buildMarkingSchemeLines(q).map(formatMathToPlainUnicode));
      }
      slide.addNotes(notesLines.join('\n'));
    }

    if (config.footerText || config.showPageNumbers) {
      slide.addText(
        `${config.footerText || ''}   ${config.showPageNumbers ? `Slide ${idx + 2}` : ''}`.trim(),
        {
          x: 0.6,
          y: 5.05,
          w: 8.8,
          h: 0.3,
          fontSize: 9,
          color: '64748b',
          fontFace,
        }
      );
    }
  });

  // Optional Answer Summary Slide
  if (config.includeAnswers) {
    const keySlide = pptx.addSlide();
    keySlide.background = { color: bgHex };
    keySlide.addText('Answer Key Summary', {
      x: 0.6,
      y: 0.4,
      w: 8.8,
      h: 0.5,
      fontSize: 20,
      bold: true,
      color: accentHex,
      fontFace,
    });
    const summaryText = questions
      .slice(0, 18)
      .map(
        (q, idx) =>
          `${formatQuestionNumber(idx, config.numberingStyle)} ${formatMathToPlainUnicode(q.correct_answer || '(Not specified)')}`
      )
      .join('\n');
    keySlide.addText(summaryText, {
      x: 0.6,
      y: 1.0,
      w: 8.8,
      h: 4.1,
      fontSize: 11,
      color: textHex,
      fontFace,
      valign: 'top',
    });
  }

  const out = await pptx.write({ outputType: 'uint8array' });
  return out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
}

// ============================================================================
// UNIFIED GENERATION + INTEGRITY VERIFICATION + BROWSER DOWNLOAD
// ============================================================================
export interface GeneratedExportArtifact {
  format: ExportFormatId;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  textPreview?: string;
  validation: ExportValidationReport;
}

export async function verifyGeneratedExportIntegrity(
  format: ExportFormatId,
  bytes: Uint8Array
): Promise<ExportFileIntegrityResult> {
  if (!bytes || bytes.length === 0) {
    return {
      valid: false,
      format,
      byteLength: 0,
      signature: 'EMPTY',
      details: 'Generated output is empty (0 bytes).',
    };
  }

  const decoder = new TextDecoder();
  const hexSig = Array.from(bytes.slice(0, 4))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');

  if (format === 'pdf') {
    const head = decoder.decode(bytes.slice(0, 8));
    const valid = head.startsWith('%PDF-');
    return {
      valid,
      format,
      byteLength: bytes.length,
      signature: head.trim() || hexSig,
      details: valid ? 'Valid PDF document header (%PDF).' : 'Missing %PDF header.',
    };
  }

  if (format === 'docx' || format === 'xlsx' || format === 'pptx') {
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!isZip) {
      return {
        valid: false,
        format,
        byteLength: bytes.length,
        signature: hexSig,
        details: `Expected ZIP/OOXML signature PK for .${format}.`,
      };
    }
    try {
      const zip = await JSZip.loadAsync(bytes);
      const hasContentTypes = Boolean(zip.file('[Content_Types].xml'));
      const requiredEntry =
        format === 'docx'
          ? 'word/document.xml'
          : format === 'xlsx'
          ? 'xl/workbook.xml'
          : 'ppt/presentation.xml';
      const hasRequired = Boolean(zip.file(requiredEntry));
      return {
        valid: hasContentTypes && hasRequired,
        format,
        byteLength: bytes.length,
        signature: 'PK (OOXML ZIP)',
        details:
          hasContentTypes && hasRequired
            ? `Verified OOXML archive (${requiredEntry} present).`
            : `Missing required OOXML entry ${requiredEntry}.`,
      };
    } catch (err) {
      return {
        valid: false,
        format,
        byteLength: bytes.length,
        signature: hexSig,
        details: err instanceof Error ? err.message : 'ZIP verification failed.',
      };
    }
  }

  const text = decoder.decode(bytes);
  if (format === 'json') {
    try {
      const parsed = JSON.parse(text);
      const valid = Array.isArray(parsed?.questions) && parsed.questions.length > 0;
      return {
        valid,
        format,
        byteLength: bytes.length,
        signature: 'UTF-8 JSON',
        details: valid
          ? `Valid JSON schema (${parsed.questions.length} questions).`
          : 'JSON lacks questions array.',
      };
    } catch {
      return {
        valid: false,
        format,
        byteLength: bytes.length,
        signature: 'INVALID JSON',
        details: 'Generated JSON failed syntax validation.',
      };
    }
  }

  if (format === 'csv') {
    const lines = text.trim().split(/\r?\n/);
    const valid = lines.length >= 2 && lines[0].includes(',');
    return {
      valid,
      format,
      byteLength: bytes.length,
      signature: 'UTF-8 CSV',
      details: valid ? `Valid CSV (${lines.length - 1} data rows).` : 'CSV has insufficient rows.',
    };
  }

  if (format === 'html') {
    const valid = /<!DOCTYPE html>/i.test(text) && /<html/i.test(text) && text.length > 200;
    return {
      valid,
      format,
      byteLength: bytes.length,
      signature: 'HTML5',
      details: valid ? 'Valid standalone printable HTML5 document.' : 'Incomplete HTML structure.',
    };
  }

  // txt
  const valid = text.trim().length > 20;
  return {
    valid,
    format,
    byteLength: bytes.length,
    signature: 'UTF-8 TXT',
    details: valid ? 'Readable UTF-8 plain text document.' : 'Text output is unexpectedly short.',
  };
}

export async function generateQuizExportArtifact(
  quiz: QuizResponse,
  format: ExportFormatId,
  config: ExportCustomizationConfig
): Promise<GeneratedExportArtifact> {
  const preValidation = validateQuizForExport(quiz, config);
  const slug = getSafeSlug(quiz.quiz_title);
  const encoder = new TextEncoder();

  let bytes: Uint8Array;
  let mimeType = 'application/octet-stream';
  let textPreview: string | undefined;

  switch (format) {
    case 'pdf':
      bytes = generatePdfBytes(quiz, config);
      mimeType = 'application/pdf';
      break;
    case 'docx':
      bytes = await generateDocxBytes(quiz, config);
      mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      break;
    case 'pptx':
      bytes = await generatePptxBytes(quiz, config);
      mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      break;
    case 'xlsx':
      bytes = await generateXlsxBytes(quiz, config);
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      break;
    case 'csv': {
      const csv = generateCsvExport(quiz, config);
      textPreview = csv;
      bytes = encoder.encode(csv);
      mimeType = 'text/csv;charset=utf-8';
      break;
    }
    case 'txt': {
      const txt = generateTxtExport(quiz, config);
      textPreview = txt;
      bytes = encoder.encode(txt);
      mimeType = 'text/plain;charset=utf-8';
      break;
    }
    case 'json': {
      const json = generateJsonExport(quiz, config);
      textPreview = json;
      bytes = encoder.encode(json);
      mimeType = 'application/json;charset=utf-8';
      break;
    }
    case 'html': {
      const html = generatePrintableHtmlExport(quiz, config, { includeToolbar: true });
      textPreview = html;
      bytes = encoder.encode(html);
      mimeType = 'text/html;charset=utf-8';
      break;
    }
  }

  const integrity = await verifyGeneratedExportIntegrity(format, bytes);
  const validation: ExportValidationReport = {
    ...preValidation,
    ready: preValidation.ready && integrity.valid,
    errors: integrity.valid
      ? preValidation.errors
      : [...preValidation.errors, integrity.details],
    fileIntegrity: integrity,
  };

  return {
    format,
    fileName: `${slug}.${format}`,
    mimeType,
    bytes,
    textPreview,
    validation,
  };
}

export function triggerUint8ArrayDownload(
  bytes: Uint8Array,
  fileName: string,
  mimeType: string
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
