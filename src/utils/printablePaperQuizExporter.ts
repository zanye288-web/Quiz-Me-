import { QuizResponse } from '../types/quiz';
import { ExtendedFormQuestion } from '../components/QuestionAuthoringStudio';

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

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(quiz.quiz_title)} - Printable Exam Paper</title>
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
    <div class="exam-title">${escapeHtml(quiz.quiz_title)}</div>
    ${quiz.summary ? `<div class="exam-desc">${escapeHtml(quiz.summary)}</div>` : ''}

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

        let responseHtml = '';
        if (q.type === 'multiple_choice' && q.options && q.options.length > 0) {
          responseHtml = `
            <div class="options-grid">
              ${q.options
                .map(
                  (opt, optIdx) => `
                <div class="opt-item">
                  <span class="opt-bubble"></span>
                  <span class="opt-letter">${letters[optIdx] || optIdx + 1}.</span>
                  <span>${escapeHtml(opt)}</span>
                </div>
              `
                )
                .join('')}
            </div>
          `;
        } else if (q.type === 'fill_in_blank') {
          responseHtml = `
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
                ${idx + 1}. ${escapeHtml(q.question)}
              </div>
              <div class="q-pts">[ ${pts} pt${pts === 1 ? '' : 's'} ]</div>
            </div>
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
      <div class="exam-title">${escapeHtml(quiz.quiz_title)} (Answer Key)</div>
      <div class="exam-desc">Confidential Instructor Grading Guide • Total Available: ${totalPoints} Points</div>
    </div>

    <div class="answer-key-box">
      ${quiz.questions
        .map(
          (q, idx) => `
        <div class="key-item">
          <div class="key-header">
            <span>Question ${idx + 1} (${q.type.replace('_', ' ')})</span>
            <span>${q.points || 5} pts</span>
          </div>
          <div class="key-answer">Correct Answer: ${escapeHtml(q.correct_answer)}</div>
          ${q.explanation ? `<div class="key-expl"><strong>Explanation / Rubric:</strong> ${escapeHtml(q.explanation)}</div>` : ''}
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
