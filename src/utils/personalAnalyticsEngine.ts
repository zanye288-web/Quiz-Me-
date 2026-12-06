import type { QuestionType } from '../types/quiz';

export type AnalyticsGranularity = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type AnalyticsTimeRange = '7d' | '14d' | '30d' | '90d' | '365d' | 'all';

export interface AnalyticsAnswerInput {
  questionId: number;
  userAnswer: string;
  isCorrect: boolean;
  responseTimeMs?: number;
  questionType?: string;
  difficulty?: string;
  topic?: string;
  subject?: string;
}

export interface AnalyticsAttemptInput {
  id: string;
  quizTitle: string;
  subject?: string;
  topic?: string;
  mode?: string;
  status?: string;
  date: string; // ISO or parseable date string
  score: number;
  total: number;
  percentage: number;
  timeSpentSeconds: number;
  xpEarned: number;
  difficulty?: string;
  avgResponseTimeMs?: number;
  maxConsecutiveCorrect?: number;
  answers?: AnalyticsAnswerInput[];
  questions?: Array<{
    id: number;
    type?: string;
    difficulty?: string;
    topic?: string;
    subject?: string;
  }>;
}

export interface QuestionLogInput {
  id?: string;
  historyId: string;
  mode?: string;
  subject: string;
  topic: string;
  questionType: string;
  difficulty: string;
  isCorrect: boolean;
  responseTimeMs?: number | null;
  answeredAt: string;
}

export interface PersonalRecordItem {
  recordKey:
    | 'highest_quiz_score'
    | 'longest_survival_run'
    | 'highest_exam_score'
    | 'most_consecutive_correct'
    | 'best_subject_performance'
    | 'longest_streak'
    | 'fastest_completed_quiz'
    | 'most_improved_topic';
  recordTitle: string;
  achieved: boolean;
  numericValue: number;
  displayValue: string;
  contextQuizTitle: string | null;
  contextSubject: string | null;
  contextMode: string | null;
  contextDetail: string;
  achievedAt: string | null;
}

export interface PerformanceTimeBucket {
  key: string;
  label: string;
  fullLabel: string;
  quizzes: number;
  questions: number;
  correct: number;
  accuracyPercent: number;
  avgScorePercent: number;
  xpEarned: number;
  learningSeconds: number;
  avgResponseTimeMs: number | null;
}

export interface SubjectBreakdownItem {
  subject: string;
  quizzes: number;
  questions: number;
  correct: number;
  accuracyPercent: number;
  avgScorePercent: number;
  avgResponseTimeMs: number | null;
  recentAccuracyPercent: number | null;
  priorAccuracyPercent: number | null;
  trendDelta: number;
  lastPracticedAt: string;
}

export interface DifficultyBreakdownItem {
  difficulty: string;
  questions: number;
  correct: number;
  accuracyPercent: number;
  avgResponseTimeMs: number | null;
}

export interface FormatBreakdownItem {
  format: string;
  formatLabel: string;
  questions: number;
  correct: number;
  accuracyPercent: number;
  avgResponseTimeMs: number | null;
}

export interface ModeBreakdownItem {
  mode: string;
  modeLabel: string;
  sessions: number;
  questions: number;
  accuracyPercent: number;
  avgScorePercent: number;
}

export interface TopicTrendItem {
  topic: string;
  subject: string;
  attempts: number;
  questions: number;
  correct: number;
  accuracyPercent: number;
  firstAccuracyPercent: number;
  recentAccuracyPercent: number;
  improvementDelta: number;
  lastPracticedAt: string;
}

export interface PerformanceInsightItem {
  id: string;
  category:
    | 'strong_subject'
    | 'needs_practice_subject'
    | 'low_accuracy_topic'
    | 'recent_improvement'
    | 'performance_decline'
    | 'difficult_format'
    | 'speed_accuracy';
  severity: 'positive' | 'focus' | 'warning' | 'neutral';
  title: string;
  summary: string;
  recommendation: string;
  subject?: string;
  topic?: string;
  questionFormat?: string;
  actionType?: 'practice_subject' | 'practice_topic' | 'review_mistakes';
  metricsSummary: string;
}

export interface PersonalAnalyticsPayload {
  overview: {
    totalQuizzesCompleted: number;
    totalQuestionsAnswered: number;
    overallAccuracyPercent: number;
    correctAnswers: number;
    incorrectAnswers: number;
    averageQuizScorePercent: number;
    highestScorePercent: number;
    lowestScorePercent: number;
    currentStreak: number;
    longestStreak: number;
    totalLearningSeconds: number;
    subjectsStudiedCount: number;
    subjectsList: string[];
    totalXpEarned: number;
    currentLevel: number;
    avgResponseTimeMs: number | null;
    personalRecordsCount: number;
  };
  filtersApplied: {
    range: AnalyticsTimeRange;
    granularity: AnalyticsGranularity;
    subject: string;
    mode: string;
  };
  availableSubjects: string[];
  availableModes: string[];
  timeSeries: PerformanceTimeBucket[];
  subjectBreakdown: SubjectBreakdownItem[];
  difficultyBreakdown: DifficultyBreakdownItem[];
  formatBreakdown: FormatBreakdownItem[];
  modeBreakdown: ModeBreakdownItem[];
  topicTrends: TopicTrendItem[];
  speedAccuracySummary: {
    status:
      | 'faster_and_more_accurate'
      | 'more_accurate'
      | 'faster'
      | 'needs_steadiness'
      | 'insufficient_data';
    recentAccuracyPercent: number | null;
    priorAccuracyPercent: number | null;
    accuracyDelta: number;
    recentAvgResponseTimeMs: number | null;
    priorAvgResponseTimeMs: number | null;
    responseTimeDeltaMs: number | null;
    summaryText: string;
  };
  insights: PerformanceInsightItem[];
  personalRecords: PersonalRecordItem[];
  filteredAttempts: AnalyticsAttemptInput[];
}

export function formatLearningDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds || 0));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours === 0) return `${mins}m`;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatQuestionFormatLabel(format: string): string {
  const normalized = (format || 'multiple_choice').toLowerCase().trim();
  const map: Record<string, string> = {
    multiple_choice: 'Multiple Choice',
    true_false: 'True / False',
    multiple_select: 'Multiple Select',
    fill_in_blank: 'Fill in the Blank',
    fill_in_the_blank: 'Fill in the Blank',
    open_explanation: 'Short Answer / Explanation',
    short_answer: 'Short Answer',
    code_media_challenge: 'Code / Media Challenge',
    matching: 'Matching',
    ordering: 'Ordering / Sequencing',
    image_based: 'Image-Based',
    scenario_based: 'Scenario-Based',
  };
  return (
    map[normalized] ||
    normalized
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  );
}

export function formatModeLabel(mode: string): string {
  const normalized = (mode || 'normal').toLowerCase().trim();
  const map: Record<string, string> = {
    normal: 'Standard Quiz',
    practice: 'Practice Quiz',
    exam: 'Exam Simulator',
    survival: 'Survival Mode',
    revision: 'Smart Revision',
    challenge: 'Custom Challenge',
    arcade: 'Arcade & Games',
  };
  return map[normalized] || normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function computeMaxConsecutiveCorrect(
  answers: Array<{ isCorrect: boolean }>
): number {
  let maxRun = 0;
  let cur = 0;
  for (const ans of answers) {
    if (ans.isCorrect) {
      cur += 1;
      if (cur > maxRun) maxRun = cur;
    } else {
      cur = 0;
    }
  }
  return maxRun;
}

function safeParseDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export function inferSubjectFromAttempt(attempt: AnalyticsAttemptInput): string {
  if (attempt.subject && attempt.subject.trim() && attempt.subject !== 'General') {
    return attempt.subject.trim();
  }
  const firstQSubj = attempt.questions?.find((q) => q.subject && q.subject.trim())?.subject;
  if (firstQSubj) return firstQSubj.trim();

  const title = (attempt.quizTitle || '').toLowerCase();
  const heuristics: Array<[RegExp, string]> = [
    [/\b(math|algebra|calculus|geometry|trigonometry|statistics|arithmetic)\b/i, 'Mathematics'],
    [/\b(bio|biology|cell|genetics|anatomy|ecology|photosynthesis|mitosis)\b/i, 'Biology'],
    [/\b(chem|chemistry|organic|atom|molecule|reaction|periodic)\b/i, 'Chemistry'],
    [/\b(phys|physics|mechanics|quantum|gravity|thermo|optics|circuits)\b/i, 'Physics'],
    [/\b(hist|history|revolution|empire|civilization|civics|war)\b/i, 'History'],
    [/\b(geo|geography|climate|continent|earth|ocean)\b/i, 'Geography'],
    [/\b(eng|english|grammar|literature|poetry|essay|vocabulary)\b/i, 'English'],
    [/\b(cs|code|coding|python|javascript|typescript|algorithm|database|sql|computer)\b/i, 'Computer Science'],
    [/\b(econ|economics|finance|business|accounting|market)\b/i, 'Economics & Business'],
  ];
  for (const [rx, label] of heuristics) {
    if (rx.test(title)) return label;
  }
  return 'General Studies';
}

function getBucketInfo(
  dt: Date,
  granularity: AnalyticsGranularity
): { key: string; label: string; fullLabel: string } {
  const y = dt.getFullYear();
  const m = dt.getMonth();
  const d = dt.getDate();

  if (granularity === 'yearly') {
    return {
      key: `${y}`,
      label: `${y}`,
      fullLabel: `Year ${y}`,
    };
  }
  if (granularity === 'monthly') {
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
    const fullLabel = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return { key, label, fullLabel };
  }
  if (granularity === 'weekly') {
    const copy = new Date(y, m, d);
    const dayOfWeek = copy.getDay() === 0 ? 7 : copy.getDay();
    copy.setDate(copy.getDate() - (dayOfWeek - 1));
    const wy = copy.getFullYear();
    const wm = String(copy.getMonth() + 1).padStart(2, '0');
    const wd = String(copy.getDate()).padStart(2, '0');
    const key = `${wy}-${wm}-${wd}`;
    const label = `Wk ${copy.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    const fullLabel = `Week of ${copy.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`;
    return { key, label, fullLabel };
  }

  // daily
  const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const fullLabel = dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return { key, label, fullLabel };
}

function getRangeCutoffDate(range: AnalyticsTimeRange, now: Date): Date | null {
  if (range === 'all') return null;
  const daysMap: Record<Exclude<AnalyticsTimeRange, 'all'>, number> = {
    '7d': 7,
    '14d': 14,
    '30d': 30,
    '90d': 90,
    '365d': 365,
  };
  const days = daysMap[range];
  return new Date(now.getTime() - days * 86400000);
}

/**
 * Pure deterministic aggregator for Personal Statistics & Performance Dashboard.
 * Shared across Node backend (/api/analytics/*) and React client fallback.
 */
export function computePersonalAnalytics(params: {
  attempts: AnalyticsAttemptInput[];
  questionLogs?: QuestionLogInput[];
  storedRecords?: PersonalRecordItem[];
  userStats: {
    xp: number;
    level: number;
    streak: number;
    longestStreak?: number;
    quizzesCompleted: number;
    totalCorrect: number;
    totalQuestions: number;
    totalTimeSpentSeconds?: number;
  };
  filters?: {
    range?: AnalyticsTimeRange;
    granularity?: AnalyticsGranularity;
    subject?: string;
    mode?: string;
  };
  now?: Date;
}): PersonalAnalyticsPayload {
  const now = params.now || new Date();
  const range: AnalyticsTimeRange = params.filters?.range || '30d';
  const granularity: AnalyticsGranularity = params.filters?.granularity || 'daily';
  const subjectFilter = (params.filters?.subject || 'ALL').trim();
  const modeFilter = (params.filters?.mode || 'ALL').trim().toLowerCase();

  // Normalize attempts with resolved dates & subjects, sorted chronologically
  const normalizedAttempts = (params.attempts || [])
    .map((a) => {
      const parsed = safeParseDate(a.date) || now;
      const subject = inferSubjectFromAttempt(a);
      const mode = (a.mode || 'normal').toLowerCase();
      const percentage =
        typeof a.percentage === 'number'
          ? a.percentage
          : a.total > 0
          ? Math.round((a.score / a.total) * 100)
          : 0;
      return {
        ...a,
        subject,
        mode,
        percentage,
        _ts: parsed.getTime(),
        _iso: parsed.toISOString(),
      };
    })
    .sort((a, b) => a._ts - b._ts);

  // Collect all available subjects & modes across full history
  const allSubjectsSet = new Set<string>();
  const allModesSet = new Set<string>();
  normalizedAttempts.forEach((a) => {
    allSubjectsSet.add(a.subject);
    allModesSet.add(a.mode);
  });

  // Synthesize question logs from attempts when explicit DB question logs are absent for those attempts
  const logsByHistoryId = new Set<string>();
  const normalizedLogs: Array<QuestionLogInput & { _ts: number }> = [];
  (params.questionLogs || []).forEach((log) => {
    const dt = safeParseDate(log.answeredAt) || now;
    logsByHistoryId.add(log.historyId);
    normalizedLogs.push({
      ...log,
      subject: log.subject || 'General Studies',
      topic: log.topic || 'Core Concepts',
      questionType: log.questionType || 'multiple_choice',
      difficulty: log.difficulty || 'Intermediate',
      _ts: dt.getTime(),
    });
  });

  normalizedAttempts.forEach((a) => {
    if (logsByHistoryId.has(a.id)) return;
    const answers = a.answers || [];
    const fallbackPerQMs =
      a.avgResponseTimeMs ||
      (a.total > 0 && a.timeSpentSeconds > 0
        ? Math.round((a.timeSpentSeconds * 1000) / a.total)
        : null);

    if (answers.length > 0) {
      answers.forEach((ans, idx) => {
        const matchedQ = a.questions?.find((q) => q.id === ans.questionId);
        const subj = ans.subject || matchedQ?.subject || a.subject;
        allSubjectsSet.add(subj);
        normalizedLogs.push({
          id: `synth_${a.id}_${idx}`,
          historyId: a.id,
          mode: a.mode,
          subject: subj,
          topic: ans.topic || matchedQ?.topic || a.topic || a.quizTitle,
          questionType: ans.questionType || matchedQ?.type || 'multiple_choice',
          difficulty: ans.difficulty || matchedQ?.difficulty || a.difficulty || 'Intermediate',
          isCorrect: Boolean(ans.isCorrect),
          responseTimeMs: ans.responseTimeMs ?? fallbackPerQMs,
          answeredAt: a._iso,
          _ts: a._ts,
        });
      });
    } else if (a.total > 0) {
      // Aggregate fallback when historical record didn't persist per-answer rows
      for (let idx = 0; idx < a.total; idx++) {
        normalizedLogs.push({
          id: `agg_${a.id}_${idx}`,
          historyId: a.id,
          mode: a.mode,
          subject: a.subject,
          topic: a.topic || a.quizTitle,
          questionType: a.questions?.[idx]?.type || 'multiple_choice',
          difficulty: a.questions?.[idx]?.difficulty || a.difficulty || 'Intermediate',
          isCorrect: idx < a.score,
          responseTimeMs: fallbackPerQMs,
          answeredAt: a._iso,
          _ts: a._ts,
        });
      }
    }
  });

  // Apply Time Range + Subject + Mode filters
  const cutoff = getRangeCutoffDate(range, now);
  const cutoffMs = cutoff ? cutoff.getTime() : 0;

  const filteredAttempts = normalizedAttempts.filter((a) => {
    if (cutoff && a._ts < cutoffMs) return false;
    if (subjectFilter !== 'ALL' && a.subject.toLowerCase() !== subjectFilter.toLowerCase()) {
      return false;
    }
    if (modeFilter !== 'ALL' && modeFilter !== 'all' && a.mode !== modeFilter) {
      return false;
    }
    return true;
  });

  const filteredLogs = normalizedLogs.filter((l) => {
    if (cutoff && l._ts < cutoffMs) return false;
    if (subjectFilter !== 'ALL' && l.subject.toLowerCase() !== subjectFilter.toLowerCase()) {
      return false;
    }
    if (modeFilter !== 'ALL' && modeFilter !== 'all' && (l.mode || 'normal') !== modeFilter) {
      return false;
    }
    return true;
  });

  // -------------------------------------------------------------------------
  // A. OVERVIEW METRICS (authoritative across ALL user attempts + userStats)
  // -------------------------------------------------------------------------
  const attemptsTotalQuestions = normalizedAttempts.reduce((s, a) => s + (a.total || 0), 0);
  const attemptsTotalCorrect = normalizedAttempts.reduce((s, a) => s + (a.score || 0), 0);
  const attemptsTotalSeconds = normalizedAttempts.reduce(
    (s, a) => s + Math.max(0, a.timeSpentSeconds || 0),
    0
  );

  // Respect existing userStats totals if historical records were cleared or partially synced,
  // while ensuring newly tracked attempts never undercount.
  const totalQuizzesCompleted = Math.max(
    normalizedAttempts.length,
    params.userStats.quizzesCompleted || 0
  );
  const totalQuestionsAnswered = Math.max(
    attemptsTotalQuestions,
    params.userStats.totalQuestions || 0
  );
  const correctAnswers = Math.min(
    totalQuestionsAnswered,
    Math.max(attemptsTotalCorrect, params.userStats.totalCorrect || 0)
  );
  const incorrectAnswers = Math.max(0, totalQuestionsAnswered - correctAnswers);
  const overallAccuracyPercent =
    totalQuestionsAnswered > 0
      ? Math.round((correctAnswers / totalQuestionsAnswered) * 100)
      : 0;

  const completedAttempts = normalizedAttempts.filter((a) => a.status !== 'abandoned' && a.total > 0);
  const averageQuizScorePercent =
    completedAttempts.length > 0
      ? Math.round(
          completedAttempts.reduce((s, a) => s + a.percentage, 0) / completedAttempts.length
        )
      : overallAccuracyPercent;

  const highestScorePercent =
    completedAttempts.length > 0
      ? Math.max(...completedAttempts.map((a) => a.percentage))
      : 0;
  const lowestScorePercent =
    completedAttempts.length > 0
      ? Math.min(...completedAttempts.map((a) => a.percentage))
      : 0;

  const responseTimeValues = filteredLogs
    .map((l) => l.responseTimeMs)
    .filter((v): v is number => typeof v === 'number' && v > 0 && v < 600_000);
  const avgResponseTimeMs =
    responseTimeValues.length > 0
      ? Math.round(responseTimeValues.reduce((a, b) => a + b, 0) / responseTimeValues.length)
      : null;

  const totalLearningSeconds = Math.max(
    attemptsTotalSeconds,
    params.userStats.totalTimeSpentSeconds || 0
  );

  const currentStreak = Math.max(0, params.userStats.streak || 0);
  const longestStreak = Math.max(currentStreak, params.userStats.longestStreak || 0);

  // -------------------------------------------------------------------------
  // B. TIME SERIES (Daily / Weekly / Monthly / Yearly)
  // -------------------------------------------------------------------------
  const bucketMap = new Map<
    string,
    {
      label: string;
      fullLabel: string;
      quizzes: number;
      questions: number;
      correct: number;
      pctSum: number;
      xpEarned: number;
      learningSeconds: number;
      rtSum: number;
      rtCount: number;
      sortTs: number;
    }
  >();

  // Pre-seed continuous daily buckets for 7d/14d/30d when viewing daily granularity
  if (granularity === 'daily' && (range === '7d' || range === '14d' || range === '30d')) {
    const daysCount = range === '7d' ? 7 : range === '14d' ? 14 : 30;
    for (let i = daysCount - 1; i >= 0; i--) {
      const dt = new Date(now.getTime() - i * 86400000);
      const info = getBucketInfo(dt, 'daily');
      bucketMap.set(info.key, {
        label: info.label,
        fullLabel: info.fullLabel,
        quizzes: 0,
        questions: 0,
        correct: 0,
        pctSum: 0,
        xpEarned: 0,
        learningSeconds: 0,
        rtSum: 0,
        rtCount: 0,
        sortTs: dt.getTime(),
      });
    }
  }

  for (const a of filteredAttempts) {
    const dt = new Date(a._ts);
    const info = getBucketInfo(dt, granularity);
    const existing = bucketMap.get(info.key) || {
      label: info.label,
      fullLabel: info.fullLabel,
      quizzes: 0,
      questions: 0,
      correct: 0,
      pctSum: 0,
      xpEarned: 0,
      learningSeconds: 0,
      rtSum: 0,
      rtCount: 0,
      sortTs: a._ts,
    };
    existing.quizzes += 1;
    existing.questions += a.total || 0;
    existing.correct += a.score || 0;
    existing.pctSum += a.percentage;
    existing.xpEarned += a.xpEarned || 0;
    existing.learningSeconds += a.timeSpentSeconds || 0;
    const rt =
      a.avgResponseTimeMs ||
      (a.total > 0 && a.timeSpentSeconds > 0
        ? Math.round((a.timeSpentSeconds * 1000) / a.total)
        : 0);
    if (rt > 0) {
      existing.rtSum += rt;
      existing.rtCount += 1;
    }
    bucketMap.set(info.key, existing);
  }

  const timeSeries: PerformanceTimeBucket[] = Array.from(bucketMap.entries())
    .sort((a, b) => a[1].sortTs - b[1].sortTs)
    .map(([key, b]) => ({
      key,
      label: b.label,
      fullLabel: b.fullLabel,
      quizzes: b.quizzes,
      questions: b.questions,
      correct: b.correct,
      accuracyPercent: b.questions > 0 ? Math.round((b.correct / b.questions) * 100) : 0,
      avgScorePercent: b.quizzes > 0 ? Math.round(b.pctSum / b.quizzes) : 0,
      xpEarned: b.xpEarned,
      learningSeconds: b.learningSeconds,
      avgResponseTimeMs: b.rtCount > 0 ? Math.round(b.rtSum / b.rtCount) : null,
    }));

  // -------------------------------------------------------------------------
  // C. BREAKDOWNS (Subject, Difficulty, Question Format, Mode, Topic Trends)
  // -------------------------------------------------------------------------
  const subjectMap = new Map<
    string,
    {
      quizzes: AnalyticsAttemptInput[];
      questions: number;
      correct: number;
      pctSum: number;
      rtSum: number;
      rtCount: number;
      lastTs: number;
    }
  >();

  for (const a of filteredAttempts) {
    const cur = subjectMap.get(a.subject) || {
      quizzes: [],
      questions: 0,
      correct: 0,
      pctSum: 0,
      rtSum: 0,
      rtCount: 0,
      lastTs: 0,
    };
    cur.quizzes.push(a);
    cur.questions += a.total || 0;
    cur.correct += a.score || 0;
    cur.pctSum += a.percentage;
    const rt =
      a.avgResponseTimeMs ||
      (a.total > 0 && a.timeSpentSeconds > 0
        ? Math.round((a.timeSpentSeconds * 1000) / a.total)
        : 0);
    if (rt > 0) {
      cur.rtSum += rt;
      cur.rtCount += 1;
    }
    cur.lastTs = Math.max(cur.lastTs, a._ts);
    subjectMap.set(a.subject, cur);
  }

  const subjectBreakdown: SubjectBreakdownItem[] = Array.from(subjectMap.entries())
    .map(([subject, data]) => {
      const sorted = data.quizzes;
      let recentAcc: number | null = null;
      let priorAcc: number | null = null;
      let trendDelta = 0;
      if (sorted.length >= 2) {
        const splitIdx = Math.ceil(sorted.length / 2);
        const prior = sorted.slice(0, splitIdx);
        const recent = sorted.slice(splitIdx);
        const priorQ = prior.reduce((s, q) => s + q.total, 0);
        const priorC = prior.reduce((s, q) => s + q.score, 0);
        const recentQ = recent.reduce((s, q) => s + q.total, 0);
        const recentC = recent.reduce((s, q) => s + q.score, 0);
        priorAcc = priorQ > 0 ? Math.round((priorC / priorQ) * 100) : null;
        recentAcc = recentQ > 0 ? Math.round((recentC / recentQ) * 100) : null;
        if (priorAcc !== null && recentAcc !== null) {
          trendDelta = recentAcc - priorAcc;
        }
      }
      return {
        subject,
        quizzes: sorted.length,
        questions: data.questions,
        correct: data.correct,
        accuracyPercent: data.questions > 0 ? Math.round((data.correct / data.questions) * 100) : 0,
        avgScorePercent: sorted.length > 0 ? Math.round(data.pctSum / sorted.length) : 0,
        avgResponseTimeMs: data.rtCount > 0 ? Math.round(data.rtSum / data.rtCount) : null,
        recentAccuracyPercent: recentAcc,
        priorAccuracyPercent: priorAcc,
        trendDelta,
        lastPracticedAt: new Date(data.lastTs).toISOString(),
      };
    })
    .sort((a, b) => b.questions - a.questions);

  const diffOrder = ['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert', 'Master'];
  const diffMap = new Map<string, { questions: number; correct: number; rtSum: number; rtCount: number }>();
  const formatMap = new Map<string, { questions: number; correct: number; rtSum: number; rtCount: number }>();
  const topicMap = new Map<
    string,
    {
      topic: string;
      subject: string;
      logs: Array<QuestionLogInput & { _ts: number }>;
    }
  >();

  for (const log of filteredLogs) {
    const dKey = log.difficulty || 'Intermediate';
    const dBucket = diffMap.get(dKey) || { questions: 0, correct: 0, rtSum: 0, rtCount: 0 };
    dBucket.questions += 1;
    if (log.isCorrect) dBucket.correct += 1;
    if (log.responseTimeMs && log.responseTimeMs > 0) {
      dBucket.rtSum += log.responseTimeMs;
      dBucket.rtCount += 1;
    }
    diffMap.set(dKey, dBucket);

    const fKey = (log.questionType || 'multiple_choice').toLowerCase();
    const fBucket = formatMap.get(fKey) || { questions: 0, correct: 0, rtSum: 0, rtCount: 0 };
    fBucket.questions += 1;
    if (log.isCorrect) fBucket.correct += 1;
    if (log.responseTimeMs && log.responseTimeMs > 0) {
      fBucket.rtSum += log.responseTimeMs;
      fBucket.rtCount += 1;
    }
    formatMap.set(fKey, fBucket);

    const tKey = `${log.subject.toLowerCase()}::${log.topic.toLowerCase()}`;
    const tBucket = topicMap.get(tKey) || { topic: log.topic, subject: log.subject, logs: [] };
    tBucket.logs.push(log);
    topicMap.set(tKey, tBucket);
  }

  const difficultyBreakdown: DifficultyBreakdownItem[] = Array.from(diffMap.entries())
    .sort((a, b) => {
      const ia = diffOrder.indexOf(a[0]);
      const ib = diffOrder.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map(([difficulty, d]) => ({
      difficulty,
      questions: d.questions,
      correct: d.correct,
      accuracyPercent: d.questions > 0 ? Math.round((d.correct / d.questions) * 100) : 0,
      avgResponseTimeMs: d.rtCount > 0 ? Math.round(d.rtSum / d.rtCount) : null,
    }));

  const formatBreakdown: FormatBreakdownItem[] = Array.from(formatMap.entries())
    .map(([format, d]) => ({
      format,
      formatLabel: formatQuestionFormatLabel(format),
      questions: d.questions,
      correct: d.correct,
      accuracyPercent: d.questions > 0 ? Math.round((d.correct / d.questions) * 100) : 0,
      avgResponseTimeMs: d.rtCount > 0 ? Math.round(d.rtSum / d.rtCount) : null,
    }))
    .sort((a, b) => b.questions - a.questions);

  const modeMap = new Map<string, { sessions: number; questions: number; correct: number; pctSum: number }>();
  for (const a of filteredAttempts) {
    const mKey = a.mode || 'normal';
    const cur = modeMap.get(mKey) || { sessions: 0, questions: 0, correct: 0, pctSum: 0 };
    cur.sessions += 1;
    cur.questions += a.total || 0;
    cur.correct += a.score || 0;
    cur.pctSum += a.percentage;
    modeMap.set(mKey, cur);
  }
  const modeBreakdown: ModeBreakdownItem[] = Array.from(modeMap.entries()).map(([mode, m]) => ({
    mode,
    modeLabel: formatModeLabel(mode),
    sessions: m.sessions,
    questions: m.questions,
    accuracyPercent: m.questions > 0 ? Math.round((m.correct / m.questions) * 100) : 0,
    avgScorePercent: m.sessions > 0 ? Math.round(m.pctSum / m.sessions) : 0,
  }));

  const topicTrends: TopicTrendItem[] = Array.from(topicMap.values())
    .map((entry) => {
      const sorted = [...entry.logs].sort((a, b) => a._ts - b._ts);
      const qCount = sorted.length;
      const cCount = sorted.filter((l) => l.isCorrect).length;
      const half = Math.max(1, Math.floor(qCount / 2));
      const firstSlice = sorted.slice(0, half);
      const recentSlice = sorted.slice(Math.max(0, qCount - half));
      const firstAcc = Math.round(
        (firstSlice.filter((l) => l.isCorrect).length / Math.max(1, firstSlice.length)) * 100
      );
      const recentAcc = Math.round(
        (recentSlice.filter((l) => l.isCorrect).length / Math.max(1, recentSlice.length)) * 100
      );
      const distinctSessions = new Set(sorted.map((l) => l.historyId)).size;
      return {
        topic: entry.topic,
        subject: entry.subject,
        attempts: distinctSessions,
        questions: qCount,
        correct: cCount,
        accuracyPercent: qCount > 0 ? Math.round((cCount / qCount) * 100) : 0,
        firstAccuracyPercent: firstAcc,
        recentAccuracyPercent: recentAcc,
        improvementDelta: distinctSessions >= 2 || qCount >= 4 ? recentAcc - firstAcc : 0,
        lastPracticedAt: new Date(sorted[sorted.length - 1]._ts).toISOString(),
      };
    })
    .sort((a, b) => b.questions - a.questions);

  // -------------------------------------------------------------------------
  // D. SPEED & ACCURACY TREND
  // -------------------------------------------------------------------------
  let speedAccuracySummary: PersonalAnalyticsPayload['speedAccuracySummary'] = {
    status: 'insufficient_data',
    recentAccuracyPercent: null,
    priorAccuracyPercent: null,
    accuracyDelta: 0,
    recentAvgResponseTimeMs: null,
    priorAvgResponseTimeMs: null,
    responseTimeDeltaMs: null,
    summaryText:
      'Complete at least 2 quizzes to unlock longitudinal speed and accuracy comparisons.',
  };

  if (filteredAttempts.length >= 2) {
    const mid = Math.ceil(filteredAttempts.length / 2);
    const prior = filteredAttempts.slice(0, mid);
    const recent = filteredAttempts.slice(mid);
    const pQ = prior.reduce((s, a) => s + a.total, 0);
    const pC = prior.reduce((s, a) => s + a.score, 0);
    const rQ = recent.reduce((s, a) => s + a.total, 0);
    const rC = recent.reduce((s, a) => s + a.score, 0);
    const priorAcc = pQ > 0 ? Math.round((pC / pQ) * 100) : 0;
    const recentAcc = rQ > 0 ? Math.round((rC / rQ) * 100) : 0;
    const accDelta = recentAcc - priorAcc;

    const priorRts = prior
      .map((a) =>
        a.avgResponseTimeMs ||
        (a.total > 0 && a.timeSpentSeconds > 0
          ? Math.round((a.timeSpentSeconds * 1000) / a.total)
          : 0)
      )
      .filter((v) => v > 0);
    const recentRts = recent
      .map((a) =>
        a.avgResponseTimeMs ||
        (a.total > 0 && a.timeSpentSeconds > 0
          ? Math.round((a.timeSpentSeconds * 1000) / a.total)
          : 0)
      )
      .filter((v) => v > 0);

    const priorRt =
      priorRts.length > 0
        ? Math.round(priorRts.reduce((a, b) => a + b, 0) / priorRts.length)
        : null;
    const recentRt =
      recentRts.length > 0
        ? Math.round(recentRts.reduce((a, b) => a + b, 0) / recentRts.length)
        : null;
    const rtDelta = priorRt !== null && recentRt !== null ? recentRt - priorRt : null;

    let status: PersonalAnalyticsPayload['speedAccuracySummary']['status'] = 'more_accurate';
    let summaryText = '';
    if (accDelta >= 3 && rtDelta !== null && rtDelta <= -500) {
      status = 'faster_and_more_accurate';
      summaryText = `Accuracy climbed +${accDelta}% (${priorAcc}% → ${recentAcc}%) while average response time improved by ${(Math.abs(rtDelta) / 1000).toFixed(1)}s per question.`;
    } else if (accDelta >= 3) {
      status = 'more_accurate';
      summaryText = `Accuracy improved by +${accDelta}% (${priorAcc}% → ${recentAcc}%) across your more recent sessions.`;
    } else if (rtDelta !== null && rtDelta <= -800 && accDelta >= -2) {
      status = 'faster';
      summaryText = `Response speed improved by ${(Math.abs(rtDelta) / 1000).toFixed(1)}s per question while maintaining ${recentAcc}% accuracy.`;
    } else if (accDelta <= -5) {
      status = 'needs_steadiness';
      summaryText = `Recent accuracy dipped ${Math.abs(accDelta)}% (${priorAcc}% → ${recentAcc}%). Slowing down on tricky stems and reviewing missed items will stabilize scores.`;
    } else {
      status = 'more_accurate';
      summaryText = `Steady performance at ${recentAcc}% recent accuracy${recentRt ? ` (${(recentRt / 1000).toFixed(1)}s/question)` : ''}.`;
    }

    speedAccuracySummary = {
      status,
      recentAccuracyPercent: recentAcc,
      priorAccuracyPercent: priorAcc,
      accuracyDelta: accDelta,
      recentAvgResponseTimeMs: recentRt,
      priorAvgResponseTimeMs: priorRt,
      responseTimeDeltaMs: rtDelta,
      summaryText,
    };
  }

  // -------------------------------------------------------------------------
  // E. INTELLIGENT PERFORMANCE INSIGHTS
  // -------------------------------------------------------------------------
  const insights: PerformanceInsightItem[] = [];

  const strongSubjects = subjectBreakdown.filter(
    (s) => s.questions >= 5 && s.accuracyPercent >= 80
  );
  if (strongSubjects.length > 0) {
    const top = [...strongSubjects].sort((a, b) => b.accuracyPercent - a.accuracyPercent)[0];
    insights.push({
      id: `insight_strong_${top.subject}`,
      category: 'strong_subject',
      severity: 'positive',
      title: `Strong Mastery in ${top.subject}`,
      summary: `You achieved ${top.accuracyPercent}% accuracy across ${top.questions} questions (${top.quizzes} sessions) in ${top.subject}.`,
      recommendation: `Step up to Advanced or Expert difficulty in ${top.subject}, or test your endurance in Exam Simulator.`,
      subject: top.subject,
      actionType: 'practice_subject',
      metricsSummary: `${top.accuracyPercent}% accuracy · ${top.questions} Qs`,
    });
  }

  const weakSubjects = subjectBreakdown
    .filter((s) => s.questions >= 3 && s.accuracyPercent < 70)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);
  if (weakSubjects.length > 0) {
    const weakest = weakSubjects[0];
    insights.push({
      id: `insight_weak_subj_${weakest.subject}`,
      category: 'needs_practice_subject',
      severity: 'warning',
      title: `${weakest.subject} Needs Focused Reinforcement`,
      summary: `Accuracy in ${weakest.subject} is currently ${weakest.accuracyPercent}% (${weakest.correct}/${weakest.questions} correct).`,
      recommendation: `Run a short targeted ${weakest.subject} drill at Easy/Intermediate difficulty and review missed explanations.`,
      subject: weakest.subject,
      actionType: 'practice_subject',
      metricsSummary: `${weakest.accuracyPercent}% accuracy · ${weakest.questions - weakest.correct} missed`,
    });
  }

  const lowTopics = topicTrends
    .filter((t) => t.questions >= 3 && t.accuracyPercent < 65)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);
  if (lowTopics.length > 0) {
    const t = lowTopics[0];
    insights.push({
      id: `insight_low_topic_${t.topic}`,
      category: 'low_accuracy_topic',
      severity: 'warning',
      title: `Low-Accuracy Topic: ${t.topic}`,
      summary: `${t.topic} (${t.subject}) sits at ${t.accuracyPercent}% across ${t.questions} questions.`,
      recommendation: `Open your Mistake Notebook or launch a focused ${t.topic} drill to clear recurring misconceptions.`,
      subject: t.subject,
      topic: t.topic,
      actionType: 'review_mistakes',
      metricsSummary: `${t.accuracyPercent}% · ${t.attempts} session(s)`,
    });
  }

  const improvedTopics = topicTrends
    .filter((t) => t.improvementDelta >= 8 && t.questions >= 4)
    .sort((a, b) => b.improvementDelta - a.improvementDelta);
  if (improvedTopics.length > 0) {
    const bestImp = improvedTopics[0];
    insights.push({
      id: `insight_imp_${bestImp.topic}`,
      category: 'recent_improvement',
      severity: 'positive',
      title: `Rising Trend in ${bestImp.topic}`,
      summary: `Accuracy in ${bestImp.topic} rose +${bestImp.improvementDelta}% (${bestImp.firstAccuracyPercent}% → ${bestImp.recentAccuracyPercent}%).`,
      recommendation: `Keep momentum going with a higher-difficulty check on ${bestImp.topic} to lock in Stage 5 mastery.`,
      subject: bestImp.subject,
      topic: bestImp.topic,
      actionType: 'practice_topic',
      metricsSummary: `+${bestImp.improvementDelta}% gain`,
    });
  }

  const decliningAreas = subjectBreakdown
    .filter((s) => s.trendDelta <= -8 && s.quizzes >= 2)
    .sort((a, b) => a.trendDelta - b.trendDelta);
  if (decliningAreas.length > 0) {
    const dec = decliningAreas[0];
    insights.push({
      id: `insight_dec_${dec.subject}`,
      category: 'performance_decline',
      severity: 'focus',
      title: `Recent Dip Detected in ${dec.subject}`,
      summary: `Recent ${dec.subject} accuracy shifted from ${dec.priorAccuracyPercent}% down to ${dec.recentAccuracyPercent}% (${dec.trendDelta}%).`,
      recommendation: `Revisit recent mistakes in ${dec.subject} before moving on to harder material.`,
      subject: dec.subject,
      actionType: 'review_mistakes',
      metricsSummary: `${dec.trendDelta}% shift`,
    });
  }

  const hardFormats = formatBreakdown
    .filter((f) => f.questions >= 3 && f.accuracyPercent < 75)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);
  if (hardFormats.length > 0) {
    const f = hardFormats[0];
    insights.push({
      id: `insight_fmt_${f.format}`,
      category: 'difficult_format',
      severity: 'focus',
      title: `Most Challenging Format: ${f.formatLabel}`,
      summary: `Your accuracy on ${f.formatLabel} questions is ${f.accuracyPercent}% (${f.correct}/${f.questions}), lower than your other formats.`,
      recommendation: `Practice ${f.formatLabel} stems specifically to sharpen recall and response structure.`,
      questionFormat: f.format,
      metricsSummary: `${f.accuracyPercent}% on ${f.questions} Qs`,
    });
  }

  if (filteredAttempts.length >= 2) {
    insights.push({
      id: 'insight_speed_acc',
      category: 'speed_accuracy',
      severity:
        speedAccuracySummary.status === 'needs_steadiness' ? 'focus' : 'positive',
      title:
        speedAccuracySummary.status === 'faster_and_more_accurate'
          ? 'Improving in Both Speed & Accuracy'
          : speedAccuracySummary.status === 'faster'
          ? 'Faster Recall Speed Achieved'
          : speedAccuracySummary.status === 'needs_steadiness'
          ? 'Speed-Accuracy Balance Needs Attention'
          : 'Accuracy Trend Summary',
      summary: speedAccuracySummary.summaryText,
      recommendation:
        speedAccuracySummary.status === 'needs_steadiness'
          ? 'Take an extra 3–5 seconds to verify key terms before submitting answers.'
          : 'Consistent reading pace paired with high accuracy shows genuine conceptual fluency.',
      metricsSummary:
        speedAccuracySummary.recentAvgResponseTimeMs !== null
          ? `${(speedAccuracySummary.recentAvgResponseTimeMs / 1000).toFixed(1)}s/Q recent`
          : `${speedAccuracySummary.recentAccuracyPercent ?? overallAccuracyPercent}% recent`,
    });
  }

  // -------------------------------------------------------------------------
  // F. PERSONAL RECORDS (Calculated from verified attempts + merged with DB)
  // -------------------------------------------------------------------------
  const computedRecords = computePersonalRecordsFromAttempts({
    attempts: normalizedAttempts,
    subjectBreakdown,
    topicTrends,
    longestStreak,
    storedRecords: params.storedRecords,
  });

  return {
    overview: {
      totalQuizzesCompleted,
      totalQuestionsAnswered,
      overallAccuracyPercent,
      correctAnswers,
      incorrectAnswers,
      averageQuizScorePercent,
      highestScorePercent,
      lowestScorePercent,
      currentStreak,
      longestStreak,
      totalLearningSeconds,
      subjectsStudiedCount: allSubjectsSet.size,
      subjectsList: Array.from(allSubjectsSet),
      totalXpEarned: params.userStats.xp || 0,
      currentLevel: params.userStats.level || 1,
      avgResponseTimeMs,
      personalRecordsCount: computedRecords.filter((r) => r.achieved).length,
    },
    filtersApplied: {
      range,
      granularity,
      subject: subjectFilter,
      mode: modeFilter === 'all' ? 'ALL' : modeFilter,
    },
    availableSubjects: Array.from(allSubjectsSet).sort(),
    availableModes: Array.from(allModesSet).sort(),
    timeSeries,
    subjectBreakdown,
    difficultyBreakdown,
    formatBreakdown,
    modeBreakdown,
    topicTrends,
    speedAccuracySummary,
    insights,
    personalRecords: computedRecords,
    filteredAttempts: [...filteredAttempts].reverse().slice(0, 50),
  };
}

export function computePersonalRecordsFromAttempts(params: {
  attempts: AnalyticsAttemptInput[];
  subjectBreakdown?: SubjectBreakdownItem[];
  topicTrends?: TopicTrendItem[];
  longestStreak: number;
  storedRecords?: PersonalRecordItem[];
}): PersonalRecordItem[] {
  const attempts = params.attempts || [];
  const storedByKey = new Map<string, PersonalRecordItem>();
  (params.storedRecords || []).forEach((r) => storedByKey.set(r.recordKey, r));

  const completed = attempts.filter((a) => a.status !== 'abandoned' && a.total > 0);

  // 1. Highest Quiz Score
  const bestQuiz = [...completed].sort((a, b) =>
    b.percentage !== a.percentage ? b.percentage - a.percentage : b.total - a.total
  )[0];

  // 2. Longest Survival Run
  const survivalRuns = completed.filter((a) => (a.mode || '').toLowerCase() === 'survival');
  const bestSurvival = [...survivalRuns].sort((a, b) => b.score - a.score)[0];

  // 3. Highest Exam Score
  const examRuns = completed.filter((a) => (a.mode || '').toLowerCase() === 'exam');
  const bestExam = [...examRuns].sort((a, b) =>
    b.percentage !== a.percentage ? b.percentage - a.percentage : b.total - a.total
  )[0];

  // 4. Most Consecutive Correct Answers
  let bestRunAttempt: AnalyticsAttemptInput | null = null;
  let bestConsecutive = 0;
  for (const a of completed) {
    const run =
      typeof a.maxConsecutiveCorrect === 'number' && a.maxConsecutiveCorrect > 0
        ? a.maxConsecutiveCorrect
        : a.answers && a.answers.length > 0
        ? computeMaxConsecutiveCorrect(a.answers)
        : a.score === a.total
        ? a.score
        : 0;
    if (run > bestConsecutive) {
      bestConsecutive = run;
      bestRunAttempt = a;
    }
  }

  // 5. Best Subject Performance (min 3 questions)
  const qualifiedSubjects = (params.subjectBreakdown || []).filter((s) => s.questions >= 3);
  const bestSubject = [...qualifiedSubjects].sort((a, b) =>
    b.accuracyPercent !== a.accuracyPercent
      ? b.accuracyPercent - a.accuracyPercent
      : b.questions - a.questions
  )[0];

  // 6. Fastest Completed Quiz (min 3 questions, >= 60% score, time > 0)
  const qualifyingFast = completed.filter(
    (a) => a.total >= 3 && a.percentage >= 60 && a.timeSpentSeconds > 0
  );
  const fastestQuiz = [...qualifyingFast].sort(
    (a, b) => a.timeSpentSeconds - b.timeSpentSeconds
  )[0];

  // 7. Most Improved Topic
  const improved = (params.topicTrends || [])
    .filter((t) => t.improvementDelta > 0)
    .sort((a, b) => b.improvementDelta - a.improvementDelta)[0];

  const pickBest = (
    candidate: PersonalRecordItem,
    preferHigher: boolean = true
  ): PersonalRecordItem => {
    const stored = storedByKey.get(candidate.recordKey);
    if (!stored || !stored.achieved) return candidate;
    if (!candidate.achieved) return stored;
    if (preferHigher) {
      return stored.numericValue > candidate.numericValue ? stored : candidate;
    }
    return stored.numericValue > 0 && stored.numericValue < candidate.numericValue
      ? stored
      : candidate;
  };

  return [
    pickBest({
      recordKey: 'highest_quiz_score',
      recordTitle: 'Highest Quiz Score',
      achieved: Boolean(bestQuiz),
      numericValue: bestQuiz ? bestQuiz.percentage : 0,
      displayValue: bestQuiz ? `${bestQuiz.percentage}%` : 'No record yet',
      contextQuizTitle: bestQuiz?.quizTitle || null,
      contextSubject: bestQuiz ? inferSubjectFromAttempt(bestQuiz) : null,
      contextMode: bestQuiz ? formatModeLabel(bestQuiz.mode || 'normal') : null,
      contextDetail: bestQuiz
        ? `Scored ${bestQuiz.score}/${bestQuiz.total} (${bestQuiz.percentage}%) in ${formatLearningDuration(bestQuiz.timeSpentSeconds)}`
        : 'Complete any quiz to set your score benchmark.',
      achievedAt: bestQuiz?.date || null,
    }),
    pickBest({
      recordKey: 'longest_survival_run',
      recordTitle: 'Longest Survival Run',
      achieved: Boolean(bestSurvival),
      numericValue: bestSurvival ? bestSurvival.score : 0,
      displayValue: bestSurvival ? `${bestSurvival.score} Qs Survived` : 'Not played yet',
      contextQuizTitle: bestSurvival?.quizTitle || null,
      contextSubject: bestSurvival ? inferSubjectFromAttempt(bestSurvival) : null,
      contextMode: bestSurvival ? 'Survival Mode' : null,
      contextDetail: bestSurvival
        ? `Survived ${bestSurvival.score} questions (${bestSurvival.percentage}% accuracy) in ${formatLearningDuration(bestSurvival.timeSpentSeconds)}`
        : 'Play Survival Mode to record your longest survival streak.',
      achievedAt: bestSurvival?.date || null,
    }),
    pickBest({
      recordKey: 'highest_exam_score',
      recordTitle: 'Highest Exam Score',
      achieved: Boolean(bestExam),
      numericValue: bestExam ? bestExam.percentage : 0,
      displayValue: bestExam ? `${bestExam.percentage}%` : 'No exam yet',
      contextQuizTitle: bestExam?.quizTitle || null,
      contextSubject: bestExam ? inferSubjectFromAttempt(bestExam) : null,
      contextMode: bestExam ? 'Exam Simulator' : null,
      contextDetail: bestExam
        ? `Scored ${bestExam.score}/${bestExam.total} (${bestExam.percentage}%) under exam conditions`
        : 'Complete an Exam Simulator session to set your exam benchmark.',
      achievedAt: bestExam?.date || null,
    }),
    pickBest({
      recordKey: 'most_consecutive_correct',
      recordTitle: 'Most Consecutive Correct',
      achieved: bestConsecutive > 0,
      numericValue: bestConsecutive,
      displayValue: bestConsecutive > 0 ? `${bestConsecutive} in a row` : 'No record yet',
      contextQuizTitle: bestRunAttempt?.quizTitle || null,
      contextSubject: bestRunAttempt ? inferSubjectFromAttempt(bestRunAttempt) : null,
      contextMode: bestRunAttempt ? formatModeLabel(bestRunAttempt.mode || 'normal') : null,
      contextDetail:
        bestConsecutive > 0 && bestRunAttempt
          ? `Answered ${bestConsecutive} consecutive questions accurately during "${bestRunAttempt.quizTitle}"`
          : 'Chain correct answers without errors during any session.',
      achievedAt: bestRunAttempt?.date || null,
    }),
    pickBest({
      recordKey: 'best_subject_performance',
      recordTitle: 'Best Subject Performance',
      achieved: Boolean(bestSubject),
      numericValue: bestSubject ? bestSubject.accuracyPercent : 0,
      displayValue: bestSubject ? `${bestSubject.accuracyPercent}%` : 'Needs 3+ Qs',
      contextQuizTitle: bestSubject ? `${bestSubject.quizzes} session(s)` : null,
      contextSubject: bestSubject?.subject || null,
      contextMode: 'All Modes',
      contextDetail: bestSubject
        ? `${bestSubject.subject}: ${bestSubject.correct}/${bestSubject.questions} correct across ${bestSubject.quizzes} session(s)`
        : 'Answer at least 3 questions in any subject to unlock your top domain.',
      achievedAt: bestSubject?.lastPracticedAt || null,
    }),
    pickBest({
      recordKey: 'longest_streak',
      recordTitle: 'Longest Learning Streak',
      achieved: params.longestStreak > 0,
      numericValue: params.longestStreak,
      displayValue: params.longestStreak > 0 ? `${params.longestStreak} Days` : '0 Days',
      contextQuizTitle: 'Daily Consistency Streak',
      contextSubject: 'All Subjects',
      contextMode: 'Platform Activity',
      contextDetail:
        params.longestStreak > 0
          ? `Sustained active study across ${params.longestStreak} consecutive day(s)`
          : 'Complete a quiz to start your daily learning streak.',
      achievedAt: new Date().toISOString(),
    }),
    pickBest(
      {
        recordKey: 'fastest_completed_quiz',
        recordTitle: 'Fastest Completed Quiz',
        achieved: Boolean(fastestQuiz),
        numericValue: fastestQuiz ? fastestQuiz.timeSpentSeconds : 0,
        displayValue: fastestQuiz
          ? formatLearningDuration(fastestQuiz.timeSpentSeconds)
          : 'Needs 3+ Qs (≥60%)',
        contextQuizTitle: fastestQuiz?.quizTitle || null,
        contextSubject: fastestQuiz ? inferSubjectFromAttempt(fastestQuiz) : null,
        contextMode: fastestQuiz ? formatModeLabel(fastestQuiz.mode || 'normal') : null,
        contextDetail: fastestQuiz
          ? `Finished ${fastestQuiz.total} questions in ${formatLearningDuration(fastestQuiz.timeSpentSeconds)} with ${fastestQuiz.percentage}% accuracy`
          : 'Complete a 3+ question quiz with ≥60% accuracy to set a speed record.',
        achievedAt: fastestQuiz?.date || null,
      },
      false
    ),
    pickBest({
      recordKey: 'most_improved_topic',
      recordTitle: 'Most Improved Topic',
      achieved: Boolean(improved),
      numericValue: improved ? improved.improvementDelta : 0,
      displayValue: improved ? `+${improved.improvementDelta}%` : 'Practice 2+ sessions',
      contextQuizTitle: improved?.topic || null,
      contextSubject: improved?.subject || null,
      contextMode: 'Topic Progression',
      contextDetail: improved
        ? `Improved "${improved.topic}" from ${improved.firstAccuracyPercent}% to ${improved.recentAccuracyPercent}% (+${improved.improvementDelta}%)`
        : 'Revisit any topic across multiple sessions to track improvement.',
      achievedAt: improved?.lastPracticedAt || null,
    }),
  ];
}
