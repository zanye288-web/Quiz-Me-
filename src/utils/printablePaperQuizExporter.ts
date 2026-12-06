import { QuizResponse } from '../types/quiz';
import { ExtendedFormQuestion } from '../components/QuestionAuthoringStudio';
import { formatMathToPlainUnicode, formatMathToRichHtml } from './mathNotation';

/**
 * Escapes HTML characters for safe printable template generation
 */
function escapeHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export interface PrintablePaperQuizOptions {
  includeAnswerKey?: boolean;
  schoolName?: string;
  studentNameLine?: boolean;
  twoColumnLayout?: boolean;
}

/**
 * Generates an elegant, classroom-ready printable test paper HTML
 */
export function generatePrintablePaperQuizHtml(
  quiz: QuizResponse | { quiz_title: string; summary?: string; difficulty?: string; questions: ExtendedFormQuestion[] },
  options: PrintablePaperQuizOptions = {}
): string {
  const {
    includeAnswerKey = true,
    schoolName = 'Quiz-Me! Educational Academy',
    studentNameLine = true,
  } = options;

  let totalPoints = 0;
  for (const q of quiz.questions) {
    totalPoints += (q.points || 5);
  }
  const dateStr = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const fmtRich = (t?: string) =>
    t ? formatMathToRichHtml(t, { useKatex: false, stackedFractions: true }) : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(formatMathToPlainUnicode(quiz.quiz_title))} - Printable Exam Paper</title>
  <style>
    @page {
      size: letter portrait;
      margin: 18mm 18mm 18mm 18mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.45;
      font-size: 10.5pt;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header-box {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .school-label {
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #64748b;
      margin-bottom: 3px;
    }
    .exam-title {
      font-size: 18pt;
      font-weight: 900;
      color: #0f172a;
      letter-spacing: -0.5px;
      margin-bottom: 4px;
    }
    .exam-desc {
      font-size: 9pt;
      color: #475569;
      margin-bottom: 12px;
      font-style: italic;
    }
    .meta-line {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px dashed #cbd5e1;
      padding-top: 10px;
      font-size: 9.5pt;
      font-weight: 600;
    }
    .name-fill {
      flex: 1;
      margin-right: 20px;
    }
    .score-box {
      border: 1.5px solid #0f172a;
      padding: 6px 14px;
      border-radius: 6px;
      text-align: center;
      font-weight: 800;
      font-size: 9.5pt;
      min-width: 100px;
      background: #f8fafc;
    }

    /* Questions List */
    .question-block {
      margin-bottom: 18px;
      page-break-inside: avoid;
    }
    .q-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 6px;
    }
    .q-text {
      font-weight: 700;
      font-size: 10.5pt;
      color: #0f172a;
      flex: 1;
    }
    .q-pts {
      font-size: 8.5pt;
      font-weight: 800;
      color: #475569;
      margin-left: 10px;
      white-space: nowrap;
    }

    /* Options */
    .options-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px 16px;
      padding-left: 18px;
      margin-top: 6px;
    }
    .opt-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 9.5pt;
      color: #1e293b;
    }
    .opt-bubble {
      width: 14px;
      height: 14px;
      border: 1.5px solid #475569;
      border-radius: 50%;
      display: inline-block;
      shrink-0;
    }
    .opt-letter {
      font-weight: 700;
      width: 14px;
    }

    /* Short Answer Lined */
    .ruled-lines {
      margin-top: 8px;
      padding-left: 18px;
    }
    .ruled-line {
      border-bottom: 1px dashed #94a3b8;
      height: 24px;
      width: 100%;
    }

    /* Answer Key Page */
    .page-break {
      page-break-before: always;
    }
    .answer-key-box {
      border: 2px solid #0f172a;
      border-radius: 8px;
      padding: 16px;
      background: #f8fafc;
      margin-top: 10px;
    }
    .key-item {
      border-bottom: 1px solid #e2e8f0;
      padding: 8px 0;
      font-size: 9pt;
    }
    .key-item:last-child {
      border-bottom: none;
    }
    .key-header {
      display: flex;
      justify-content: space-between;
      font-weight: 800;
      color: #0f172a;
    }
    .key-answer {
      color: #059669;
      font-weight: 700;
      margin-top: 2px;
    }
    .key-expl {
      color: #475569;
      font-size: 8.5pt;
      margin-top: 2px;
    }

    .qm-frac {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      vertical-align: middle;
      font-size: 0.86em;
      line-height: 1.05;
      margin: 0 2px;
    }

    @media print {
      body {
        margin: 0;
        padding: 0;
      }
    }
  </style>
</head>
<body>
  <!-- Page 1: Student Exam Paper -->
  <div class="header-box">
    <div class="school-label">${escapeHtml(schoolName)}</div>
    <div class="exam-title">${fmtRich(quiz.quiz_title)}</div>
    ${quiz.summary ? `<div class="exam-desc">${fmtRich(quiz.summary)}</div>` : ''}

    ${
      studentNameLine
        ? `
      <div class="meta-line">
        <div class="name-fill">
          Student Name: ____________________________________
        </div>
        <div style="margin-right: 20px;">
          Date: ______________
        </div>
        <div class="score-box">
          Score: &nbsp; &nbsp; &nbsp; / ${totalPoints}
        </div>
      </div>
    `
        : ''
    }
  </div>

  <!-- Questions -->
  <div class="questions-container">
    ${quiz.questions
      .map((q, idx) => {
        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        const pts = q.points || 5;
        const fmt = (q as any).authoring_format || q.type;

        let extraPromptHtml = '';
        if (q.code_snippet || (q as any).codeSnippet) {
          extraPromptHtml += `<pre style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin:6px 0 6px 18px;font-size:8.5pt;overflow-x:auto;">${escapeHtml(q.code_snippet || (q as any).codeSnippet)}</pre>`;
        }

        let responseHtml = '';
        if (fmt === 'matching' && q.matching_pairs && q.matching_pairs.length > 0) {
          const pairs = q.matching_pairs;
          responseHtml = `
            <div class="options-grid" style="grid-template-columns: 1fr 1fr; margin-top: 8px;">
              <div>
                ${pairs.map((p, i) => `<div style="margin-bottom:4px;"><strong>${i + 1}.</strong> _____ ${fmtRich(p.left)}</div>`).join('')}
              </div>
              <div>
                ${[...pairs].reverse().map((p, i) => `<div style="margin-bottom:4px;"><strong>${letters[i] || i + 1}.</strong> ${fmtRich(p.right)}</div>`).join('')}
              </div>
            </div>
          `;
        } else if (fmt === 'ordering' && q.sequence_items && q.sequence_items.length > 0) {
          const items = [...q.sequence_items].reverse();
          responseHtml = `
            <div style="padding-left:18px;margin-top:6px;">
              ${items.map((item) => `<div style="margin-bottom:4px;font-size:9.5pt;">[ &nbsp; ] &nbsp; ${fmtRich(item)}</div>`).join('')}
            </div>
          `;
        } else if (fmt === 'rating_scale') {
          const min = q.rating_scale?.min ?? (q as any).ratingMin ?? 1;
          const max = q.rating_scale?.max ?? (q as any).ratingMax ?? 5;
          const nums = Array.from({ length: max - min + 1 }, (_, i) => min + i);
          responseHtml = `
            <div style="padding-left:18px;margin-top:8px;font-size:9.5pt;">
              <span>${fmtRich(q.rating_scale?.lowLabel || (q as any).ratingLowLabel || 'Low')}</span>
              &nbsp; ${nums.map((n) => `<span style="display:inline-block;border:1px solid #475569;border-radius:4px;padding:2px 8px;margin:0 3px;">${n}</span>`).join('')} &nbsp;
              <span>${fmtRich(q.rating_scale?.highLabel || (q as any).ratingHighLabel || 'High')}</span>
            </div>
          `;
        } else if (fmt === 'structured' && q.sub_parts && q.sub_parts.length > 0) {
          responseHtml = `
            <div style="padding-left:18px;margin-top:8px;">
              ${q.sub_parts
                .map(
                  (sp) => `
                <div style="margin-bottom:10px;">
                  <div style="font-size:9.5pt;font-weight:600;">${escapeHtml(sp.label)} ${fmtRich(sp.prompt)} ${sp.marks ? `[${sp.marks}m]` : ''}</div>
                  <div class="ruled-line"></div>
                  <div class="ruled-line"></div>
                </div>
              `
                )
                .join('')}
            </div>
          `;
        } else if (q.options && q.options.length > 0) {
          const isCheckbox = fmt === 'multi_select';
          responseHtml = `
            <div class="options-grid">
              ${q.options
                .map(
                  (opt, optIdx) => `
                <div class="opt-item">
                  <span class="opt-bubble" style="${isCheckbox ? 'border-radius:3px;' : ''}"></span>
                  <span class="opt-letter">${letters[optIdx] || optIdx + 1}.</span>
                  <span>${fmtRich(opt)}</span>
                </div>
              `
                )
                .join('')}
            </div>
          `;
        } else if (q.type === 'fill_in_blank') {
          const bc = q.blank_context;
          const blankSentence = bc && (bc.prefix || bc.suffix)
            ? `<div style="padding-left:18px;margin-top:6px;font-size:9.5pt;">${fmtRich(bc.prefix || '')} ______________________ ${fmtRich(bc.suffix || '')}</div>`
            : '';
          const bankHtml = bc?.word_bank && bc.word_bank.length > 0
            ? `<div style="padding-left:18px;margin-top:6px;font-size:8.5pt;color:#475569;"><strong>Word Bank:</strong> ${bc.word_bank.map((w) => fmtRich(w)).join(' &nbsp;|&nbsp; ')}</div>`
            : '';
          responseHtml = `
            ${blankSentence}
            ${bankHtml}
            <div class="ruled-lines">
              <div class="ruled-line"></div>
            </div>
          `;
        } else {
          // Open explanation / paragraph
          responseHtml = `
            <div class="ruled-lines">
              <div class="ruled-line"></div>
              <div class="ruled-line"></div>
              <div class="ruled-line"></div>
            </div>
          `;
        }

        return `
          <div class="question-block">
            <div class="q-header">
              <div class="q-text">
                ${idx + 1}. ${fmtRich(q.question)}
              </div>
              <div class="q-pts">[ ${pts} pt${pts === 1 ? '' : 's'} ]</div>
            </div>
            ${extraPromptHtml}
            ${responseHtml}
          </div>
        `;
      })
      .join('')}
  </div>

  <!-- Page 2: Tear-away Teacher Answer Key -->
  ${
    includeAnswerKey
      ? `
    <div class="page-break"></div>
    <div class="header-box" style="border-bottom-color: #059669;">
      <div class="school-label" style="color: #059669;">TEACHER MARK SCHEME &amp; ANSWER KEY</div>
      <div class="exam-title">${fmtRich(quiz.quiz_title)} (Answer Key)</div>
      <div class="exam-desc">Confidential Instructor Grading Guide • Total Available: ${totalPoints} Points</div>
    </div>

    <div class="answer-key-box">
      ${quiz.questions
        .map(
          (q, idx) => `
        <div class="key-item">
          <div class="key-header">
            <span>Question ${idx + 1} (${escapeHtml(((q as any).authoring_format || q.type).replace(/_/g, ' '))})</span>
            <span>${q.points || 5} pts</span>
          </div>
          <div class="key-answer">Correct Answer: ${fmtRich(q.correct_answer)}</div>
          ${q.explanation ? `<div class="key-expl"><strong>Explanation / Rubric:</strong> ${fmtRich(q.explanation)}</div>` : ''}
        </div>
      `
        )
        .join('')}
    </div>
  `
      : ''
  }
</body>
</html>`;
}

/**
 * Triggers clean browser print dialog with the printable paper exam layout
 */
export function printPaperQuiz(
  quiz: QuizResponse | { quiz_title: string; summary?: string; difficulty?: string; questions: ExtendedFormQuestion[] },
  options: PrintablePaperQuizOptions = {}
): void {
  const htmlContent = generatePrintablePaperQuizHtml(quiz, options);

  let printFrame = document.getElementById('paper-quiz-print-frame') as HTMLIFrameElement | null;
  if (!printFrame) {
    printFrame = document.createElement('iframe');
    printFrame.id = 'paper-quiz-print-frame';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);
  }

  const doc = printFrame.contentWindow?.document || printFrame.contentDocument;
  if (doc) {
    doc.open();
    doc.write(htmlContent);
    doc.close();

    setTimeout(() => {
      try {
        printFrame?.contentWindow?.focus();
        printFrame?.contentWindow?.print();
      } catch (err) {
        console.warn('Iframe paper quiz print fallback:', err);
        const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const win = window.open(url, '_blank');
        if (win) {
          win.onload = () => {
            win.print();
          };
        }
      }
    }, 450);
  }
}
