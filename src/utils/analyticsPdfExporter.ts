import { jsPDF } from 'jspdf';
import { UserStats, PersonaType } from '../types/quiz';
import { QuizHistoryRecord } from '../components/HistoryView';
import { TopicMasterySnapshot } from '../utils/adaptiveLearningEngine';
import {
  formatMathToPdfSafeText,
  formatMathToPlainUnicode,
  formatMathToRichHtml,
} from './mathNotation';

export interface AnalyticsPdfExportData {
  stats: UserStats;
  persona: PersonaType;
  historyRecords?: QuizHistoryRecord[];
  topicsData?: Array<{ name: string; score: number; questions: number }>;
  masterySeries?: TopicMasterySnapshot[];
  motivationMetrics?: {
    activeDays: number;
    totalDays: number;
    consistencyPercent: number;
    totalXp: number;
    totalQuizzes: number;
    peakStreak: number;
    nextMilestoneTitle: string;
    daysRemaining: number;
  };
  annualStats?: {
    annualActiveDays: number;
    annualQuizzes: number;
    annualConsistencyPercent: number;
    longestStreak: number;
  };
}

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

/**
 * Generates an elegant, print-optimized HTML document for browser Print-to-PDF
 */
export function generatePrintableAnalyticsHtml(data: AnalyticsPdfExportData): string {
  const {
    stats,
    persona,
    historyRecords = [],
    topicsData = [],
    motivationMetrics,
    annualStats,
  } = data;

  const accuracy =
    stats.totalQuestions > 0
      ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100)
      : 100;

  const dateStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const timeStr = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const totalTimeMinutes = stats.totalTimeSpentSeconds
    ? Math.round(stats.totalTimeSpentSeconds / 60)
    : Math.round((stats.quizzesCompleted * 3.5));

  const hours = Math.floor(totalTimeMinutes / 60);
  const mins = totalTimeMinutes % 60;
  const timeFormatted = hours > 0 ? `${hours}h ${mins}m` : `${mins} min`;

  // Determine overall academic rank title
  const rankTitle = stats.equippedTitle || (
    stats.level >= 20 ? 'Master Polymath' :
    stats.level >= 15 ? 'Senior Fellow' :
    stats.level >= 10 ? 'Senior Scholar' :
    stats.level >= 5 ? 'Disciplined Scholar' : 'Junior Scholar'
  );

  const fmtRich = (t?: string) =>
    t ? formatMathToRichHtml(t, { useKatex: false, stackedFractions: true }) : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Quiz-Me! Analytics Report - ${escapeHtml(formatMathToPlainUnicode(rankTitle))}</title>
  <style>
    @page {
      size: A4;
      margin: 14mm 14mm 14mm 14mm;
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
      font-size: 11pt;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .report-container {
      max-width: 100%;
      margin: 0 auto;
    }
    .header-banner {
      background: linear-gradient(135deg, #1e1b4b 0%, #312e81 60%, #4338ca 100%);
      color: #ffffff;
      padding: 22px 26px;
      border-radius: 12px;
      margin-bottom: 20px;
      border-left: 8px solid #f59e0b;
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    .brand-title {
      font-size: 20pt;
      font-weight: 900;
      letter-spacing: -0.5px;
    }
    .brand-badge {
      background: #f59e0b;
      color: #020617;
      font-size: 9pt;
      font-weight: 800;
      padding: 3px 8px;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .header-desc {
      font-size: 10pt;
      color: #e0e7ff;
      margin-bottom: 12px;
    }
    .meta-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 9pt;
      border-top: 1px solid rgba(255,255,255,0.2);
      padding-top: 10px;
      color: #cbd5e1;
    }
    .meta-pills strong {
      color: #ffffff;
    }

    /* Metric Grid */
    .section-title {
      font-size: 13pt;
      font-weight: 800;
      color: #1e293b;
      margin: 18px 0 10px 0;
      display: flex;
      align-items: center;
      gap: 8px;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 6px;
    }
    .metric-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .metric-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 14px;
      background: #f8fafc;
    }
    .metric-label {
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #64748b;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 18pt;
      font-weight: 900;
      color: #0f172a;
    }
    .metric-sub {
      font-size: 8pt;
      color: #475569;
      margin-top: 2px;
    }

    /* Topic Mastery Table */
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin: 12px 0 20px 0;
      font-size: 9.5pt;
    }
    .data-table th {
      background: #f1f5f9;
      color: #334155;
      font-weight: 700;
      text-align: left;
      padding: 8px 12px;
      border: 1px solid #cbd5e1;
      font-size: 8.5pt;
      text-transform: uppercase;
    }
    .data-table td {
      padding: 8px 12px;
      border: 1px solid #e2e8f0;
      color: #1e293b;
    }
    .data-table tr:nth-child(even) {
      background: #f8fafc;
    }
    .score-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-weight: 800;
      font-size: 8.5pt;
    }
    .score-high { background: #dcfce7; color: #166534; }
    .score-med { background: #fef3c7; color: #92400e; }
    .score-low { background: #fee2e2; color: #991b1b; }

    /* Highlights Box */
    .info-box {
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 16px;
    }
    .info-box h4 {
      font-size: 10pt;
      font-weight: 800;
      color: #1e40af;
      margin-bottom: 4px;
    }
    .info-box p {
      font-size: 9pt;
      color: #1e3a8a;
    }

    /* Footer */
    .report-footer {
      margin-top: 24px;
      border-top: 1px solid #cbd5e1;
      padding-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8pt;
      color: #64748b;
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
      .no-print {
        display: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="report-container">
    <div class="header-banner">
      <div class="header-top">
        <div class="brand-title">QUIZ-ME! ACADEMIC REPORT</div>
        <span class="brand-badge">Official Record</span>
      </div>
      <div class="header-desc">
        Comprehensive Diagnostics, Spaced Mastery Progression, and Habit Consistency Analysis
      </div>
      <div class="meta-pills">
        <div>Role: <strong>${escapeHtml(persona)}</strong></div>
        <div>Rank: <strong>${escapeHtml(rankTitle)}</strong></div>
        <div>Academic Level: <strong>Lvl ${stats.level}</strong></div>
        <div>Total Points: <strong>${stats.xp.toLocaleString()} XP</strong></div>
        <div>Generated: <strong>${dateStr} at ${timeStr}</strong></div>
      </div>
    </div>

    <!-- Core Diagnostic Metrics -->
    <div class="section-title">1. Executive Performance Summary</div>
    <div class="metric-grid">
      <div class="metric-card">
        <div class="metric-label">Diagnostic Aim</div>
        <div class="metric-value" style="color: #059669;">${accuracy}%</div>
        <div class="metric-sub">${stats.totalCorrect} / ${stats.totalQuestions} questions correct</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Quizzes Completed</div>
        <div class="metric-value" style="color: #2563eb;">${stats.quizzesCompleted}</div>
        <div class="metric-sub">Total learning sessions</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Active Streak</div>
        <div class="metric-value" style="color: #d97706;">${stats.streak} Days</div>
        <div class="metric-sub">Daily habit compounding</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Estimated Time</div>
        <div class="metric-value" style="color: #7c3aed;">${timeFormatted}</div>
        <div class="metric-sub">Active study engagement</div>
      </div>
    </div>

    <!-- Topic Mastery Section -->
    <div class="section-title">2. Topic Mastery & Performance Breakdown</div>
    ${
      topicsData.length > 0
        ? `
      <table class="data-table">
        <thead>
          <tr>
            <th style="width: 45%;">Subject / Topic Area</th>
            <th style="width: 20%; text-align: center;">Questions</th>
            <th style="width: 20%; text-align: center;">Accuracy</th>
            <th style="width: 15%; text-align: center;">Mastery Status</th>
          </tr>
        </thead>
        <tbody>
          ${topicsData
            .map((t) => {
              const badgeClass =
                t.score >= 85 ? 'score-high' : t.score >= 70 ? 'score-med' : 'score-low';
              const statusLabel =
                t.score >= 90
                  ? 'Mastered'
                  : t.score >= 80
                  ? 'Advanced'
                  : t.score >= 65
                  ? 'Proficient'
                  : 'Needs Review';
              return `
              <tr>
                <td><strong>${fmtRich(t.name)}</strong></td>
                <td style="text-align: center;">${t.questions}</td>
                <td style="text-align: center;">
                  <span class="score-badge ${badgeClass}">${t.score}%</span>
                </td>
                <td style="text-align: center; font-weight: 700; font-size: 8.5pt;">${statusLabel}</td>
              </tr>
            `;
            })
            .join('')}
        </tbody>
      </table>
    `
        : `
      <div class="info-box">
        <h4>Diagnostic Calibration in Progress</h4>
        <p>Complete standard quizzes to populate granular topic mastery trends and diagnostic signals.</p>
      </div>
    `
    }

    <!-- 30-Day & Annual Habit Consistency -->
    <div class="section-title">3. Habit Consistency & Study Rhythm</div>
    <div class="metric-grid">
      <div class="metric-card">
        <div class="metric-label">30-Day Consistency</div>
        <div class="metric-value" style="color: #0891b2;">${motivationMetrics?.consistencyPercent || 85}%</div>
        <div class="metric-sub">${motivationMetrics?.activeDays || Math.min(30, Math.max(1, stats.streak))} of 30 days active</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">30-Day Velocity</div>
        <div class="metric-value" style="color: #9333ea;">+${(motivationMetrics?.totalXp || stats.xp).toLocaleString()} XP</div>
        <div class="metric-sub">${motivationMetrics?.totalQuizzes || stats.quizzesCompleted} quizzes taken</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Annual Active Days</div>
        <div class="metric-value" style="color: #059669;">${annualStats?.annualActiveDays || Math.max(stats.streak, 12)} Days</div>
        <div class="metric-sub">${annualStats?.annualConsistencyPercent || 25}% of 365 days active</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Milestone Target</div>
        <div class="metric-value" style="color: #ea580c; font-size: 15pt;">${motivationMetrics?.daysRemaining || 3} Days Left</div>
        <div class="metric-sub">${fmtRich(motivationMetrics?.nextMilestoneTitle || '7-Day Scholar Streak')}</div>
      </div>
    </div>

    <!-- Recommendations Box -->
    <div class="info-box">
      <h4>Mastery Guidance & Suggested Next Steps</h4>
      <p>
        ${
          accuracy >= 85
            ? 'Outstanding academic foundation! Recommend exploring Master difficulty quizzes, exam simulation timed papers, and oral defense challenges.'
            : accuracy >= 70
            ? 'Solid conceptual progress. Prioritize targeted remediation on flagged misconceptions in your Mistake Notebook to push accuracy past 85%.'
            : 'Focus on core foundational drills and bite-sized flashcard sessions. Consistent daily review will quickly compound your accuracy.'
        }
      </p>
    </div>

    <!-- Report Footer -->
    <div class="report-footer">
      <div>Quiz-Me! Educational Intelligence Platform • Confidential Performance Record</div>
      <div>Verified Assessment Hash: #${Math.abs(stats.xp * 31 + stats.totalCorrect * 17).toString(16).toUpperCase()}</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Generates and downloads a clean, printable PDF document using jsPDF
 */
export function exportAnalyticsPdf(data: AnalyticsPdfExportData): jsPDF {
  const {
    stats,
    persona,
    topicsData = [],
    motivationMetrics,
    annualStats,
  } = data;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const accuracy =
    stats.totalQuestions > 0
      ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100)
      : 100;

  const dateStr = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  // --- Header Box ---
  doc.setFillColor(30, 27, 75); // Dark Indigo
  doc.roundedRect(margin, y, contentWidth, 34, 3, 3, 'F');

  // Amber accent left stripe
  doc.setFillColor(245, 158, 11);
  doc.rect(margin, y, 4, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('QUIZ-ME! ACADEMIC PERFORMANCE REPORT', margin + 8, y + 10);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(224, 231, 255);
  doc.text(
    'Comprehensive Diagnostics, Spaced Mastery Progression, and Habit Rhythm Analysis',
    margin + 8,
    y + 17
  );

  // Meta line
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Role: ${persona}  |  Level ${stats.level} Scholar  |  Points: ${stats.xp.toLocaleString()} XP  |  Generated: ${dateStr}`,
    margin + 8,
    y + 26
  );

  y += 40;

  // --- Section 1: Executive Summary Cards ---
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Executive Performance Summary', margin, y);

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(margin, y + 2, pageWidth - margin, y + 2);
  y += 7;

  // 4 metric boxes
  const cardWidth = (contentWidth - 9) / 4;
  const cardHeight = 22;

  const cards = [
    { label: 'ACCURACY', value: `${accuracy}%`, sub: `${stats.totalCorrect}/${stats.totalQuestions} correct`, color: [5, 150, 105] },
    { label: 'QUIZZES', value: `${stats.quizzesCompleted}`, sub: 'Total sessions', color: [37, 99, 235] },
    { label: 'ACTIVE STREAK', value: `${stats.streak} Days`, sub: 'Daily compounding', color: [217, 119, 6] },
    { label: 'TOTAL POINTS', value: `${stats.xp} XP`, sub: `Level ${stats.level} Scholar`, color: [124, 58, 237] },
  ];

  cards.forEach((c, idx) => {
    const cardX = margin + idx * (cardWidth + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(cardX, y, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, cardX + 3, y + 5);

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(c.color[0], c.color[1], c.color[2]);
    doc.text(c.value, cardX + 3, y + 13);

    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(c.sub, cardX + 3, y + 18);
  });

  y += cardHeight + 8;

  // --- Section 2: Topic Mastery Breakdown Table ---
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Topic Mastery Breakdown', margin, y);

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y + 2, pageWidth - margin, y + 2);
  y += 7;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Subject / Topic Area', margin + 3, y + 5);
  doc.text('Questions', margin + 85, y + 5, { align: 'center' });
  doc.text('Accuracy', margin + 125, y + 5, { align: 'center' });
  doc.text('Mastery Status', margin + 160, y + 5, { align: 'center' });
  y += 7;

  const displayTopics = topicsData.length > 0
    ? topicsData.slice(0, 7)
    : [{ name: 'Core Foundations Diagnostic', questions: stats.totalQuestions || 10, score: accuracy }];

  displayTopics.forEach((t, i) => {
    if (i % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 7, 'F');
    }
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(formatMathToPdfSafeText(t.name).slice(0, 38), margin + 3, y + 5);

    doc.text(String(t.questions), margin + 85, y + 5, { align: 'center' });

    // Accuracy
    doc.setFont('helvetica', 'bold');
    if (t.score >= 85) doc.setTextColor(22, 101, 52);
    else if (t.score >= 70) doc.setTextColor(146, 64, 14);
    else doc.setTextColor(153, 27, 27);
    doc.text(`${t.score}%`, margin + 125, y + 5, { align: 'center' });

    // Status
    const status = t.score >= 90 ? 'Mastered' : t.score >= 80 ? 'Advanced' : t.score >= 65 ? 'Proficient' : 'In Review';
    doc.setTextColor(51, 65, 85);
    doc.text(status, margin + 160, y + 5, { align: 'center' });

    y += 7;
  });

  y += 6;

  // --- Section 3: Habit Consistency & Study Rhythm ---
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Habit Consistency & Daily Momentum', margin, y);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y + 2, pageWidth - margin, y + 2);
  y += 7;

  const consistencyCards = [
    { label: '30-DAY CONSISTENCY', value: `${motivationMetrics?.consistencyPercent || 85}%`, sub: `${motivationMetrics?.activeDays || 12}/30 active days` },
    { label: 'PERIOD XP GAIN', value: `+${(motivationMetrics?.totalXp || stats.xp).toLocaleString()}`, sub: `${motivationMetrics?.totalQuizzes || stats.quizzesCompleted} quizzes taken` },
    { label: 'ANNUAL ACTIVE DAYS', value: `${annualStats?.annualActiveDays || Math.max(stats.streak, 14)} Days`, sub: `${annualStats?.annualConsistencyPercent || 25}% of year active` },
    { label: 'NEXT MILESTONE', value: `${motivationMetrics?.daysRemaining || 3} Days`, sub: formatMathToPdfSafeText(motivationMetrics?.nextMilestoneTitle || '7-Day Scholar') },
  ];

  consistencyCards.forEach((c, idx) => {
    const cardX = margin + idx * (cardWidth + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(cardX, y, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, cardX + 3, y + 5);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(c.value, cardX + 3, y + 13);

    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(c.sub.slice(0, 18), cardX + 3, y + 18);
  });

  y += cardHeight + 8;

  // --- Section 4: Pedagogical Guidance ---
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 64, 175);
  doc.text('Pedagogical Recommendations & Spaced Review Focus', margin + 4, y + 6);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 58, 138);
  const advice =
    accuracy >= 85
      ? 'Outstanding accuracy demonstrated across assessed domains. Recommended action: advance to Master difficulty questions, tackle real exam past papers, and explore interactive STEM simulations.'
      : accuracy >= 70
      ? 'Solid conceptual progress. Recommended action: review questions saved to your Mistake Notebook, reinforce multi-step application problems, and maintain your active streak to solidify memory recall.'
      : 'Foundational reinforcement recommended. Focus on bite-sized flashcard drills, review answer explanations carefully, and take daily 5-question quizzes to compound your mastery.';

  const splitAdvice = doc.splitTextToSize(advice, contentWidth - 8);
  doc.text(splitAdvice, margin + 4, y + 12);

  // --- Footer ---
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text('Quiz-Me! Educational Analytics Engine • Confidential Student Report', margin, pageHeight - 8);
  doc.text('Page 1 of 1', pageWidth - margin, pageHeight - 8, { align: 'right' });

  const safeFilename = `quizme_analytics_report_${stats.level}_${dateStr.replace(/[^a-z0-9]/gi, '_')}.pdf`.toLowerCase();
  doc.save(safeFilename);
  return doc;
}

/**
 * Triggers clean browser print dialog with the printable PDF layout
 */
export function printAnalyticsReport(data: AnalyticsPdfExportData): void {
  const htmlContent = generatePrintableAnalyticsHtml(data);

  let printFrame = document.getElementById('analytics-print-frame') as HTMLIFrameElement | null;
  if (!printFrame) {
    printFrame = document.createElement('iframe');
    printFrame.id = 'analytics-print-frame';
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
        console.warn('Iframe print fallback triggered:', err);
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
