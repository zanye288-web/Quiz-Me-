import type { StudentRetentionState } from '../types/retention';
import { getCurrentWeekLocalDates, getLocalDateKey } from '../services/retentionEngine';

export interface DailyStreakDayNode {
  dateKey: string;
  dayShort: string;
  dayNumber: number;
  isToday: boolean;
  isCompleted: boolean;
  isFuture: boolean;
}

export interface DailyStreakProgressSnapshot {
  todayKey: string;
  currentStreak: number;
  bestStreak: number;
  completedToday: boolean;
  todayQuizzesCount: number;
  weeklyDaysCompleted: number;
  weeklyGoalDays: number;
  weeklyProgressPercent: number;
  nextMilestoneDays: number;
  prevMilestoneDays: number;
  milestoneProgressPercent: number;
  daysRemainingToMilestone: number;
  weekDays: DailyStreakDayNode[];
  recoveryAvailable: boolean;
}

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];
const CELEBRATION_STORAGE_PREFIX = 'quizme_daily_streak_celebrated_';

function parseHistoryRecordLocalDateKey(record: { date?: string; timestamp?: string }): string | null {
  const raw = record.timestamp || record.date;
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return getLocalDateKey(parsed);
}

export function getNextStreakMilestoneBounds(currentStreak: number): {
  prevMilestoneDays: number;
  nextMilestoneDays: number;
} {
  for (let i = 0; i < STREAK_MILESTONES.length; i++) {
    const milestone = STREAK_MILESTONES[i];
    if (currentStreak < milestone) {
      return {
        prevMilestoneDays: i === 0 ? 0 : STREAK_MILESTONES[i - 1],
        nextMilestoneDays: milestone,
      };
    }
  }
  const prevStep = Math.floor(currentStreak / 50) * 50;
  return {
    prevMilestoneDays: Math.max(100, prevStep),
    nextMilestoneDays: Math.max(150, prevStep + 50),
  };
}

export function computeDailyStreakProgress(params: {
  retentionState: StudentRetentionState;
  historyRecords?: Array<{ date?: string; timestamp?: string }>;
  now?: Date;
}): DailyStreakProgressSnapshot {
  const now = params.now ?? new Date();
  const todayKey = getLocalDateKey(now);
  const { retentionState, historyRecords = [] } = params;

  const activeDateSet = new Set<string>(retentionState.streak?.activeLocalDates || []);

  // Count quizzes completed today from history records & retention telemetry
  let historyTodayCount = 0;
  for (const rec of historyRecords) {
    if (parseHistoryRecordLocalDateKey(rec) === todayKey) {
      historyTodayCount++;
    }
  }

  let telemetryTodayCount = 0;
  for (const ev of retentionState.telemetryEvents || []) {
    if (ev.type === 'quiz_completed' && ev.localDateKey === todayKey) {
      telemetryTodayCount++;
    }
  }

  const completedToday =
    activeDateSet.has(todayKey) ||
    retentionState.streak?.lastActiveLocalDate === todayKey ||
    historyTodayCount > 0 ||
    telemetryTodayCount > 0;

  if (completedToday) {
    activeDateSet.add(todayKey);
  }

  const todayQuizzesCount = Math.max(
    historyTodayCount,
    telemetryTodayCount,
    completedToday ? 1 : 0
  );

  const rawStreak = retentionState.streak?.currentStreak || 0;
  const currentStreak = completedToday ? Math.max(1, rawStreak) : rawStreak;
  const bestStreak = Math.max(retentionState.streak?.bestStreak || 0, currentStreak);

  const weekDateKeys = getCurrentWeekLocalDates(now);
  const weekdayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short' });

  const weekDays: DailyStreakDayNode[] = weekDateKeys.map((dateKey) => {
    const [y, m, d] = dateKey.split('-').map(Number);
    const localDate = new Date(y, (m || 1) - 1, d || 1);
    return {
      dateKey,
      dayShort: weekdayFormatter.format(localDate),
      dayNumber: d || localDate.getDate(),
      isToday: dateKey === todayKey,
      isCompleted: activeDateSet.has(dateKey),
      isFuture: dateKey > todayKey,
    };
  });

  const weeklyDaysCompleted = weekDays.filter((d) => d.isCompleted).length;
  const weeklyGoalDays = Math.max(1, retentionState.streak?.weeklyGoalDays || 5);
  const weeklyProgressPercent = Math.min(
    100,
    Math.round((weeklyDaysCompleted / weeklyGoalDays) * 100)
  );

  const { prevMilestoneDays, nextMilestoneDays } = getNextStreakMilestoneBounds(currentStreak);
  const span = Math.max(1, nextMilestoneDays - prevMilestoneDays);
  const milestoneProgressPercent = Math.min(
    100,
    Math.max(0, Math.round(((currentStreak - prevMilestoneDays) / span) * 100))
  );
  const daysRemainingToMilestone = Math.max(0, nextMilestoneDays - currentStreak);

  const opp = retentionState.streak?.recoveryOpportunity;
  const recoveryAvailable = Boolean(opp && !opp.recovered);

  return {
    todayKey,
    currentStreak,
    bestStreak,
    completedToday,
    todayQuizzesCount,
    weeklyDaysCompleted,
    weeklyGoalDays,
    weeklyProgressPercent,
    nextMilestoneDays,
    prevMilestoneDays,
    milestoneProgressPercent,
    daysRemainingToMilestone,
    weekDays,
    recoveryAvailable,
  };
}

/**
 * Returns true once per local calendar day when the user completes their first quiz today,
 * allowing the LearningHomeDashboard to trigger a celebratory visual update.
 */
export function consumeFirstQuizTodayCelebration(todayKey: string, completedToday: boolean): boolean {
  if (!completedToday || typeof window === 'undefined') return false;
  try {
    const key = `${CELEBRATION_STORAGE_PREFIX}${todayKey}`;
    if (localStorage.getItem(key) === '1') {
      return false;
    }
    localStorage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}
