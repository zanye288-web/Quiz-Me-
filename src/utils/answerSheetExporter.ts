import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { Question, QuizResponse } from '../types/quiz';
import type {
  AnswerSheetConfig,
  ExportCustomizationConfig,
  ExportPageSize,
} from '../types/customizationExport';
import {
  escapeHtml,
  formatMathToPdfSafeText,
  formatMathToPlainUnicode,
  formatMathToRichHtml,
} from './mathNotation';
import {
  DEFAULT_EXPORT_CONFIG,
  generatePrintableHtmlExport,
  isValidLogoDataUrl,
} from './quizExportCenter';

const PAGE_DIMENSIONS_MM: Record<ExportPageSize, [number, number]> = {
  a4: [210, 297],
  a5: [148, 210],
  letter: [215.9, 279.4],
  legal: [215.9, 355.6],
};

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isObjectiveQuestion(q: Question): boolean {
  return Array.isArray(q.options) && q.options.length > 0;
}

export function generateAnswerSheetHtml(
  quiz: QuizResponse,
  sheetConfig: AnswerSheetConfig
): string {
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  const accent = sheetConfig.inkSavingMode ? '#1e293b' : sheetConfig.accentColorHex || '#1e293b';
  const logoHtml =
    sheetConfig.orgLogoDataUrl && isValidLogoDataUrl(sheetConfig.orgLogoDataUrl)
      ? `<img src="${escapeHtml(sheetConfig.orgLogoDataUrl)}" alt="Organization Logo" style="max-height:46px;max-width:140px;object-fit:contain;" />`
      : '';

  const fields: Array<{ enabled: boolean; label: string }> = [
    { enabled: sheetConfig.showStudentName, label: 'Candidate Name' },
    { enabled: sheetConfig.showStudentId, label: 'Candidate ID' },
    { enabled: sheetConfig.showClassField, label: 'Class / Section' },
    { enabled: sheetConfig.showSubjectField, label: 'Subject' },
    { enabled: sheetConfig.showDateField, label: 'Date' },
  ].filter((f) => f.enabled);

  const renderObjectiveItem = (q: Question, idx: number, useBox: boolean) => {
    const letters = (q.options && q.options.length > 0 ? q.options : ['A', 'B', 'C', 'D']).map(
      (_, oIdx) => String.fromCharCode(65 + (oIdx % 26))
    );
    return `
      <div class="omr-row">
        <span class="omr-num">${idx + 1}.</span>
        <div class="omr-choices">
          ${letters
            .map(
              (l) =>
                `<span class="${useBox ? 'omr-box' : 'omr-bubble'}">${l}</span>`
            )
            .join('')}
        </div>
      </div>
    `;
  };

  const renderTheoryItem = (q: Question, idx: number, boxed: boolean) => {
    const lineCount = Math.max(2, Math.min(12, sheetConfig.theoryAnswerLines || 5));
    const inner = boxed
      ? `<div class="theory-box" style="min-height:${lineCount * 22}px;"></div>`
      : Array.from({ length: lineCount })
          .map(() => `<div class="theory-line"></div>`)
          .join('');
    return `
      <div class="theory-item">
        <div class="theory-label">Question ${idx + 1} (${q.points || 4} pts) — ${escapeHtml(q.domain || 'Written Response')}</div>
        ${inner}
      </div>
    `;
  };

  let responseAreaHtml = '';
  if (sheetConfig.mode === 'mcq_bubble' || sheetConfig.mode === 'mcq_box') {
    const useBox = sheetConfig.mode === 'mcq_box';
    responseAreaHtml = `<div class="omr-grid cols-${sheetConfig.bubbleColumns || 2}">
      ${questions.map((q, idx) => renderObjectiveItem(q, idx, useBox)).join('')}
    </div>`;
  } else if (sheetConfig.mode === 'theory_lined' || sheetConfig.mode === 'theory_boxed') {
    const boxed = sheetConfig.mode === 'theory_boxed';
    responseAreaHtml = `<div class="theory-list">
      ${questions.map((q, idx) => renderTheoryItem(q, idx, boxed)).join('')}
    </div>`;
  } else {
    // Combined mode: Objective section in OMR grid, Theory section in lined/boxed frames
    const objItems = questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => isObjectiveQuestion(q));
    const theoryItems = questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => !isObjectiveQuestion(q));

    responseAreaHtml = `
      ${
        objItems.length > 0
          ? `<h3 class="sec-title">Section A — Objective Response Sheet</h3>
             <div class="omr-grid cols-${sheetConfig.bubbleColumns || 2}">
               ${objItems.map(({ q, idx }) => renderObjectiveItem(q, idx, false)).join('')}
             </div>`
          : ''
      }
      ${
        theoryItems.length > 0
          ? `<h3 class="sec-title">Section B — Structured &amp; Theory Responses</h3>
             <div class="theory-list">
               ${theoryItems.map(({ q, idx }) => renderTheoryItem(q, idx, false)).join('')}
             </div>`
          : ''
      }
    `;
  }

  const markingGuideHtml = sheetConfig.includeSeparateMarkingGuide
    ? `
      <section class="marking-guide">
        <h2>Separate Marking Guide &amp; Official Key</h2>
        <div class="guide-grid">
          ${questions
            .map(
              (q, idx) => `
            <div class="guide-item">
              <strong>Q${idx + 1}:</strong>
              <span>${formatMathToRichHtml(q.correct_answer || '(Not specified)', { useKatex: false })}</span>
              ${q.points ? `<span class="pts">[${q.points} pts]</span>` : ''}
            </div>`
            )
            .join('')}
        </div>
      </section>
    `
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(formatMathToPlainUnicode(quiz.quiz_title || 'Answer Sheet'))} - Answer Sheet</title>
  <style>
    @page { size: ${sheetConfig.pageSize} ${sheetConfig.orientation}; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 20px; font-family: system-ui, -apple-system, sans-serif;
      color: #0f172a; background: #ffffff; font-size: 10.5pt; line-height: 1.45;
    }
    .sheet { max-width: 820px; margin: 0 auto; }
    .header {
      display: flex; justify-content: space-between; align-items: flex-start;
      border-bottom: 2px solid ${accent}; padding-bottom: 10px; margin-bottom: 14px;
    }
    .org { font-size: 9pt; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: ${accent}; }
    h1 { margin: 2px 0 4px 0; font-size: 16pt; }
    .fields-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 10px; margin-bottom: 14px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px;
    }
    .field-box { font-size: 9.5pt; }
    .field-line { border-bottom: 1px solid #64748b; height: 18px; margin-top: 2px; }
    .instructions {
      padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 6px;
      font-size: 9.5pt; margin-bottom: 16px; background: ${sheetConfig.inkSavingMode ? '#ffffff' : '#f8fafc'};
    }
    .sec-title { font-size: 11pt; margin: 16px 0 10px 0; color: ${accent}; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    .omr-grid { display: grid; gap: 8px 24px; }
    .omr-grid.cols-1 { grid-template-columns: 1fr; }
    .omr-grid.cols-2 { grid-template-columns: repeat(2, 1fr); }
    .omr-grid.cols-3 { grid-template-columns: repeat(3, 1fr); }
    .omr-row {
      display: flex; align-items: center; gap: 10px; padding: 5px 8px;
      border-bottom: 1px solid #e2e8f0; break-inside: avoid; page-break-inside: avoid;
    }
    .omr-num { font-weight: 700; min-width: 28px; font-variant-numeric: tabular-nums; }
    .omr-choices { display: flex; gap: 8px; flex-wrap: wrap; }
    .omr-bubble {
      width: 22px; height: 22px; border-radius: 999px; border: 1.5px solid #334155;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 8.5pt; font-weight: 700;
    }
    .omr-box {
      width: 22px; height: 22px; border-radius: 4px; border: 1.5px solid #334155;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 8.5pt; font-weight: 700;
    }
    .theory-list { display: grid; gap: 14px; }
    .theory-item { break-inside: avoid; page-break-inside: avoid; }
    .theory-label { font-size: 9.5pt; font-weight: 700; margin-bottom: 4px; color: ${accent}; }
    .theory-line { height: 22px; border-bottom: 1px solid #94a3b8; }
    .theory-box { border: 1.5px solid #475569; border-radius: 6px; padding: 8px; }
    .marking-guide { page-break-before: always; margin-top: 24px; }
    .marking-guide h2 { font-size: 13pt; border-bottom: 2px solid ${accent}; padding-bottom: 6px; color: ${accent}; }
    .guide-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-top: 12px; }
    .guide-item { padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 9.5pt; }
    .pts { float: right; opacity: 0.7; font-size: 8.5pt; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="header">
      <div>
        <div class="org">${escapeHtml(sheetConfig.orgName || 'Quiz Me!')}</div>
        <h1>Candidate Answer Sheet — ${escapeHtml(formatMathToPlainUnicode(quiz.quiz_title || 'Assessment'))}</h1>
        <div style="font-size:9pt;opacity:0.75;">${questions.length} Questions &bull; ${escapeHtml(sheetConfig.mode.replace('_', ' ').toUpperCase())}</div>
      </div>
      ${logoHtml}
    </header>

    ${
      fields.length > 0
        ? `<div class="fields-grid">
            ${fields
              .map(
                (f) => `<div class="field-box"><strong>${escapeHtml(f.label)}:</strong><div class="field-line"></div></div>`
              )
              .join('')}
          </div>`
        : ''
    }

    ${
      sheetConfig.instructionsText
        ? `<div class="instructions"><strong>Instructions:</strong> ${escapeHtml(sheetConfig.instructionsText)}</div>`
        : ''
    }

    <main>${responseAreaHtml}</main>
    ${markingGuideHtml}
  </div>
</body>
</html>`;
}

export function generateAnswerSheetPdfBytes(
  quiz: QuizResponse,
  sheetConfig: AnswerSheetConfig
): Uint8Array {
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  const [pageW, pageH] =
    PAGE_DIMENSIONS_MM[sheetConfig.pageSize] || PAGE_DIMENSIONS_MM.a4;
  const effW = sheetConfig.orientation === 'landscape' ? pageH : pageW;
  const effH = sheetConfig.orientation === 'landscape' ? pageW : pageH;

  const doc = new jsPDF({
    orientation: sheetConfig.orientation,
    unit: 'mm',
    format: sheetConfig.pageSize,
  });

  const margin = 14;
  const contentW = effW - margin * 2;
  let y = margin;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(formatMathToPdfSafeText((sheetConfig.orgName || 'QUIZ ME!').toUpperCase()), margin, y);
  y += 6;

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(
    formatMathToPdfSafeText(`Candidate Answer Sheet: ${quiz.quiz_title || 'Assessment'}`),
    margin,
    y
  );
  y += 7;

  // Candidate fields
  const fields = [
    sheetConfig.showStudentName ? 'Name: ___________________________' : '',
    sheetConfig.showStudentId ? 'ID: _______________' : '',
    sheetConfig.showClassField ? 'Class: ____________' : '',
    sheetConfig.showSubjectField ? 'Subject: ____________' : '',
    sheetConfig.showDateField ? 'Date: ____________' : '',
  ].filter(Boolean);
  if (fields.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const wrappedFields = doc.splitTextToSize(fields.join('   '), contentW);
    doc.text(wrappedFields, margin, y);
    y += wrappedFields.length * 5 + 3;
  }

  if (sheetConfig.instructionsText) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    const instLines = doc.splitTextToSize(`Instructions: ${sheetConfig.instructionsText}`, contentW);
    doc.text(instLines, margin, y);
    y += instLines.length * 4.5 + 4;
  }

  doc.setDrawColor(30, 41, 59);
  doc.line(margin, y, effW - margin, y);
  y += 7;

  const cols = sheetConfig.bubbleColumns || 2;
  const colW = contentW / cols;

  if (sheetConfig.mode === 'mcq_bubble' || sheetConfig.mode === 'mcq_box') {
    const isBox = sheetConfig.mode === 'mcq_box';
    questions.forEach((q, idx) => {
      const colIdx = idx % cols;
      if (colIdx === 0 && y + 10 > effH - margin) {
        doc.addPage(sheetConfig.pageSize, sheetConfig.orientation);
        y = margin;
      }
      const x = margin + colIdx * colW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${idx + 1}.`, x, y);

      const optsCount = Math.max(4, q.options?.length || 4);
      for (let i = 0; i < optsCount; i++) {
        const bx = x + 10 + i * 9;
        const letter = String.fromCharCode(65 + i);
        doc.setDrawColor(51, 65, 85);
        if (isBox) {
          doc.rect(bx, y - 4, 6, 5.2, 'S');
        } else {
          doc.circle(bx + 3, y - 1.3, 2.7, 'S');
        }
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(letter, bx + 2, y - 0.3);
      }

      if (colIdx === cols - 1 || idx === questions.length - 1) {
        y += 9;
      }
    });
  } else {
    questions.forEach((q, idx) => {
      const wantObj = sheetConfig.mode === 'combined' && isObjectiveQuestion(q);
      if (wantObj) {
        if (y + 10 > effH - margin) {
          doc.addPage(sheetConfig.pageSize, sheetConfig.orientation);
          y = margin;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(`${idx + 1}.`, margin, y);
        const count = Math.max(4, q.options?.length || 4);
        for (let i = 0; i < count; i++) {
          const bx = margin + 12 + i * 10;
          doc.circle(bx + 3, y - 1.3, 2.7, 'S');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.text(String.fromCharCode(65 + i), bx + 2, y - 0.3);
        }
        y += 9;
      } else {
        const lines = Math.max(2, Math.min(10, sheetConfig.theoryAnswerLines || 5));
        const neededH = 8 + lines * 6;
        if (y + neededH > effH - margin) {
          doc.addPage(sheetConfig.pageSize, sheetConfig.orientation);
          y = margin;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(`Question ${idx + 1} (${q.points || 4} pts):`, margin, y);
        y += 5;
        if (sheetConfig.mode === 'theory_boxed') {
          doc.setDrawColor(71, 85, 105);
          doc.rect(margin, y, contentW, lines * 6, 'S');
          y += lines * 6 + 5;
        } else {
          doc.setDrawColor(148, 163, 184);
          for (let l = 0; l < lines; l++) {
            y += 6;
            doc.line(margin, y, effW - margin, y);
          }
          y += 5;
        }
      }
    });
  }

  if (sheetConfig.includeSeparateMarkingGuide) {
    doc.addPage(sheetConfig.pageSize, sheetConfig.orientation);
    y = margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('Separate Marking Guide & Answer Key', margin, y);
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    questions.forEach((q, idx) => {
      if (y + 8 > effH - margin) {
        doc.addPage(sheetConfig.pageSize, sheetConfig.orientation);
        y = margin;
      }
      const line = `Q${idx + 1}: ${formatMathToPdfSafeText(q.correct_answer || '(Not specified)')}`;
      const wrapped = doc.splitTextToSize(line, contentW);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 5 + 2;
    });
  }

  return new Uint8Array(doc.output('arraybuffer'));
}

export async function generateAnswerSheetDocxBytes(
  quiz: QuizResponse,
  sheetConfig: AnswerSheetConfig
): Promise<Uint8Array> {
  const zip = new JSZip();
  const questions = Array.isArray(quiz.questions) ? quiz.questions : [];
  const p = (txt: string, bold = false, breakBefore = false) =>
    `<w:p>${breakBefore ? '<w:pPr><w:pageBreakBefore/></w:pPr>' : ''}<w:r>${
      bold ? '<w:rPr><w:b/></w:rPr>' : ''
    }<w:t xml:space="preserve">${escapeXml(formatMathToPlainUnicode(txt))}</w:t></w:r></w:p>`;

  const parts: string[] = [
    p(sheetConfig.orgName || 'Quiz Me!', true),
    p(`Candidate Answer Sheet: ${quiz.quiz_title || 'Assessment'}`, true),
    p(
      [
        sheetConfig.showStudentName ? 'Candidate Name: _____________________' : '',
        sheetConfig.showStudentId ? 'ID: ______________' : '',
        sheetConfig.showClassField ? 'Class: __________' : '',
        sheetConfig.showDateField ? 'Date: __________' : '',
      ]
        .filter(Boolean)
        .join('   ')
    ),
    p(`Instructions: ${sheetConfig.instructionsText}`),
    p(''),
  ];

  questions.forEach((q, idx) => {
    const obj =
      sheetConfig.mode === 'mcq_bubble' ||
      sheetConfig.mode === 'mcq_box' ||
      (sheetConfig.mode === 'combined' && isObjectiveQuestion(q));
    if (obj) {
      const optLabels = (q.options && q.options.length > 0 ? q.options : ['A', 'B', 'C', 'D']).map(
        (_, i) => `[ ${String.fromCharCode(65 + i)} ]`
      );
      parts.push(p(`${idx + 1}.   ${optLabels.join('   ')}`, true));
    } else {
      parts.push(p(`Question ${idx + 1} (${q.points || 4} pts):`, true));
      const lines = Math.max(2, Math.min(10, sheetConfig.theoryAnswerLines || 5));
      for (let i = 0; i < lines; i++) {
        parts.push(p('____________________________________________________________________'));
      }
    }
  });

  if (sheetConfig.includeSeparateMarkingGuide) {
    parts.push(p('Separate Marking Guide & Key', true, true));
    questions.forEach((q, idx) => {
      parts.push(p(`Q${idx + 1}: ${q.correct_answer || '(Not specified)'}`));
    });
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${parts.join('\n')}<w:sectPr/></w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', rootRelsXml);
  zip.folder('word')?.file('document.xml', documentXml);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export type PrintScopeMode =
  | 'entire_quiz'
  | 'selected_questions'
  | 'questions_only'
  | 'separate_answer_sheet'
  | 'marking_scheme'
  | 'explanations_only';

export function generateBatchQuizPrintHtml(
  quizzes: QuizResponse[],
  exportConfig: ExportCustomizationConfig,
  sheetConfig: AnswerSheetConfig,
  scope: PrintScopeMode
): string {
  const validQuizzes = quizzes.filter((q) => Array.isArray(q.questions) && q.questions.length > 0);
  if (validQuizzes.length === 0) {
    return '<!DOCTYPE html><html><body><p>No quizzes selected to print.</p></body></html>';
  }

  if (scope === 'separate_answer_sheet') {
    const sections = validQuizzes.map((qz, idx) => {
      const html = generateAnswerSheetHtml(qz, sheetConfig);
      const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
      const inner = bodyMatch ? bodyMatch[1] : html;
      return `${idx > 0 ? '<div style="page-break-before:always;"></div>' : ''}${inner}`;
    });
    const firstStyle =
      generateAnswerSheetHtml(validQuizzes[0], sheetConfig).match(/<style>([\s\S]*?)<\/style>/i)?.[1] || '';
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>Batch Answer Sheets</title><style>${firstStyle}</style></head><body>${sections.join('')}</body></html>`;
  }

  const effectiveExport: ExportCustomizationConfig = {
    ...DEFAULT_EXPORT_CONFIG,
    ...exportConfig,
    includeAnswers:
      scope === 'entire_quiz' || scope === 'marking_scheme' || scope === 'explanations_only',
    includeExplanations: scope === 'entire_quiz' || scope === 'explanations_only',
    includeMarkingScheme: scope === 'entire_quiz' || scope === 'marking_scheme',
  };

  if (validQuizzes.length === 1) {
    return generatePrintableHtmlExport(validQuizzes[0], effectiveExport, { includeToolbar: false });
  }

  const firstHtml = generatePrintableHtmlExport(validQuizzes[0], effectiveExport);
  const firstStyle = firstHtml.match(/<style>([\s\S]*?)<\/style>/i)?.[1] || '';
  const bodyBlocks = validQuizzes.map((qz, idx) => {
    const h = generatePrintableHtmlExport(qz, effectiveExport);
    const bodyMatch = h.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    const inner = bodyMatch ? bodyMatch[1] : '';
    return `${idx > 0 ? '<div style="page-break-before:always;"></div>' : ''}${inner}`;
  });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>Batch Print Packet</title><style>${firstStyle}</style></head><body>${bodyBlocks.join('')}</body></html>`;
}

export function printHtmlViaIframe(html: string): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1200);
    }, 250);
  }
}
