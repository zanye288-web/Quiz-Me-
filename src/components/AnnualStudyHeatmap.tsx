import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Flame,
  CheckCircle,
  TrendingUp,
  Activity,
  Sparkles,
  Info,
} from 'lucide-react';
import { QuizHistoryRecord } from './HistoryView';

export interface DayActivityData {
  dateKey: string; // YYYY-MM-DD
  date: Date;
  displayDate: string;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  quizzes: number;
  questions: number;
  xp: number;
  level: 0 | 1 | 2 | 3 | 4; // 0=none, 1=light green, 2=med green, 3=strong green, 4=intense green
  isToday: boolean;
}

export interface AnnualStudyHeatmapProps {
  historyRecords?: QuizHistoryRecord[];
  currentStreak?: number;
  totalQuizzes?: number;
  totalXp?: number;
  onSelectDate?: (dateKey: string) => void;
}

export const AnnualStudyHeatmap: React.FC<AnnualStudyHeatmapProps> = ({
  historyRecords = [],
  currentStreak = 0,
  totalQuizzes = 0,
  totalXp = 0,
  onSelectDate,
}) => {
  const [timeframe, setTimeframe] = useState<'year' | '6months'>('year');
  const [hoveredDay, setHoveredDay] = useState<DayActivityData | null>(null);

  // Compute 365-day temporal calendar
  const { weeks, monthLabels, stats } = useMemo(() => {
    const now = new Date();
    const totalDays = timeframe === 'year' ? 365 : 182;

    // Group actual historical records by YYYY-MM-DD
    const dayMap: Record<
      string,
      { quizzes: number; questions: number; xp: number }
    > = {};

    (historyRecords || []).forEach((rec) => {
      try {
        const parsed = new Date(rec.date);
        if (!isNaN(parsed.getTime())) {
          const y = parsed.getFullYear();
          const m = String(parsed.getMonth() + 1).padStart(2, '0');
          const d = String(parsed.getDate()).padStart(2, '0');
          const key = `${y}-${m}-${d}`;
          if (!dayMap[key]) {
            dayMap[key] = { quizzes: 0, questions: 0, xp: 0 };
          }
          dayMap[key].quizzes += 1;
          dayMap[key].questions += rec.total || 5;
          dayMap[key].xp += rec.xpEarned || (rec.score * 10);
        }
      } catch {
        // Fallback
      }
    });

    // Populate day points
    const days: DayActivityData[] = [];
    const todayY = now.getFullYear();
    const todayM = String(now.getMonth() + 1).padStart(2, '0');
    const todayD = String(now.getDate()).padStart(2, '0');
    const todayKey = `${todayY}-${todayM}-${todayD}`;

    for (let i = totalDays - 1; i >= 0; i--) {
      const targetDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const y = targetDate.getFullYear();
      const m = String(targetDate.getMonth() + 1).padStart(2, '0');
      const d = String(targetDate.getDate()).padStart(2, '0');
      const dateKey = `${y}-${m}-${d}`;

      const rec = dayMap[dateKey];
      let quizzes = rec?.quizzes || 0;
      let questions = rec?.questions || 0;
      let xp = rec?.xp || 0;

      // Map authentic quiz count to green intensity level (0 to 4)
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (quizzes === 1) level = 1;
      else if (quizzes === 2) level = 2;
      else if (quizzes === 3) level = 3;
      else if (quizzes >= 4) level = 4;

      days.push({
        dateKey,
        date: targetDate,
        displayDate: targetDate.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        dayOfWeek: targetDate.getDay(), // 0 = Sun, 1 = Mon ...
        quizzes,
        questions,
        xp,
        level,
        isToday: dateKey === todayKey,
      });
    }

    // Structure into calendar weeks (columns of 7 rows from Sunday to Saturday)
    // Align start of first week to Sunday
    const firstDay = days[0];
    const leadingPadCount = firstDay ? firstDay.dayOfWeek : 0;
    const paddedDays: (DayActivityData | null)[] = [
      ...Array(leadingPadCount).fill(null),
      ...days,
    ];

    const weekCols: (DayActivityData | null)[][] = [];
    for (let i = 0; i < paddedDays.length; i += 7) {
      weekCols.push(paddedDays.slice(i, i + 7));
    }

    // Month labels aligned to week column index
    const mLabels: Array<{ label: string; weekIndex: number }> = [];
    let lastMonth = -1;
    weekCols.forEach((week, wIdx) => {
      const firstValidDay = week.find((d) => d !== null);
      if (firstValidDay) {
        const m = firstValidDay.date.getMonth();
        if (m !== lastMonth) {
          mLabels.push({
            label: firstValidDay.date.toLocaleDateString('en-US', { month: 'short' }),
            weekIndex: wIdx,
          });
          lastMonth = m;
        }
      }
    });

    // Summary calculations
    const activeDaysCount = days.filter((d) => d.quizzes > 0).length;
    const totalQuizzesInPeriod = days.reduce((acc, d) => acc + d.quizzes, 0);
    const totalXpInPeriod = days.reduce((acc, d) => acc + d.xp, 0);
    const consistencyPercent = Math.round((activeDaysCount / Math.max(1, days.length)) * 100);

    // Calculate longest consecutive streak in the period
    let maxStreak = 0;
    let tempStreak = 0;
    days.forEach((d) => {
      if (d.quizzes > 0) {
        tempStreak += 1;
        if (tempStreak > maxStreak) maxStreak = tempStreak;
      } else {
        tempStreak = 0;
      }
    });
    const longestStreak = Math.max(maxStreak, currentStreak);

    return {
      weeks: weekCols,
      monthLabels: mLabels,
      stats: {
        activeDaysCount,
        totalQuizzesInPeriod,
        totalXpInPeriod,
        consistencyPercent,
        longestStreak,
        totalDays: days.length,
      },
    };
  }, [historyRecords, currentStreak, totalQuizzes, timeframe]);

  // Green color intensity styles
  const getCellClasses = (day: DayActivityData | null) => {
    if (!day) return 'opacity-0 pointer-events-none';

    let color = '';
    switch (day.level) {
      case 0:
        color = 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/60 hover:border-slate-400';
        break;
      case 1:
        // Light green
        color = 'bg-emerald-200 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-800 hover:border-emerald-400';
        break;
      case 2:
        // Medium green
        color = 'bg-emerald-400 dark:bg-emerald-700 border-emerald-500 dark:border-emerald-600 hover:border-emerald-300';
        break;
      case 3:
        // Strong green
        color = 'bg-emerald-500 dark:bg-emerald-500 border-emerald-600 dark:border-emerald-400 hover:border-emerald-200';
        break;
      case 4:
        // Intense deep green
        color = 'bg-emerald-600 dark:bg-emerald-400 border-emerald-700 dark:border-emerald-300 ring-1 ring-emerald-500/30';
        break;
    }

    const todayRing = day.isToday ? 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-slate-900' : '';
    return `${color} ${todayRing}`;
  };

  return (
    <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6 relative overflow-hidden shadow-xs">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 text-[11px]">
              <CalendarIcon className="w-3.5 h-3.5" />
              Annual Heatmap
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
              {stats.activeDaysCount} Days Active ({timeframe === 'year' ? 'Past Year' : '6 Months'})
            </span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Study Consistency Calendar
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Daily quiz completion frequency over the last year. Deeper emerald intensity reflects higher daily session output.
          </p>
        </div>

        {/* Timeframe switch */}
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs font-semibold self-start sm:self-center">
          <button
            type="button"
            onClick={() => setTimeframe('6months')}
            className={`px-3 py-1.5 rounded-lg transition-colors text-xs font-semibold cursor-pointer ${
              timeframe === '6months'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200 dark:border-slate-700'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            6 Months
          </button>
          <button
            type="button"
            onClick={() => setTimeframe('year')}
            className={`px-3 py-1.5 rounded-lg transition-colors text-xs font-semibold cursor-pointer ${
              timeframe === 'year'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs border border-slate-200 dark:border-slate-700'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Full Year (365D)
          </button>
        </div>
      </div>

      {/* 4 Summary Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Annual Quizzes
          </div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {stats.totalQuizzesInPeriod}
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total sessions completed</div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Study Consistency
          </div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {stats.consistencyPercent}%
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.activeDaysCount} of {stats.totalDays} days active
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Longest Streak
          </div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5 flex items-center gap-1">
            <Flame className="w-5 h-5 fill-amber-500 text-amber-500" />
            {stats.longestStreak} Days
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Personal peak habit</div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Period XP Velocity
          </div>
          <div className="text-xl sm:text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
            +{stats.totalXpInPeriod.toLocaleString()}
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Knowledge points acquired</div>
        </div>
      </div>

      {/* Heatmap Grid Container */}
      <div className="overflow-x-auto pb-2 pt-1 select-none scrollbar-thin">
        <div className="min-w-[720px] inline-block space-y-1.5">
          {/* Month Header Row */}
          <div className="flex text-[10px] font-bold text-slate-400 dark:text-slate-500 pl-7 h-4">
            {monthLabels.map((m, idx) => (
              <div
                key={idx}
                style={{
                  width: `${(weeks.length > 0 ? (1 / weeks.length) * 100 : 0) * 4.3}%`,
                  minWidth: '42px',
                }}
                className="truncate"
              >
                {m.label}
              </div>
            ))}
          </div>

          {/* Calendar Body: 7 rows for Sun..Sat, with Day labels on left */}
          <div className="flex gap-1.5 items-start">
            {/* Day of Week Labels */}
            <div className="flex flex-col justify-between text-[9px] font-bold text-slate-400 dark:text-slate-500 w-5 pt-0.5 h-[98px]">
              <span>Sun</span>
              <span>Tue</span>
              <span>Thu</span>
              <span>Sat</span>
            </div>

            {/* Weeks Columns */}
            <div className="flex gap-1 sm:gap-1.5">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1 sm:gap-1.5">
                  {week.map((day, dIdx) => (
                    <button
                      key={dIdx}
                      type="button"
                      onMouseEnter={() => day && setHoveredDay(day)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onClick={() => day && onSelectDate && onSelectDate(day.dateKey)}
                      aria-label={
                        day
                          ? `${day.quizzes} quizzes completed on ${day.displayDate}`
                          : 'Empty day'
                      }
                      className={`w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-[3px] border transition-transform duration-100 hover:scale-130 cursor-pointer ${getCellClasses(
                        day
                      )}`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footer: Live Hover Inspection Box + Intensity Legend */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
        {/* Hover Inspector */}
        <div className="min-h-[22px] flex items-center gap-2">
          {hoveredDay ? (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-900 text-white dark:bg-slate-800 border border-slate-700 text-xs font-semibold animate-fadeIn">
              <span className="font-black text-emerald-400">{hoveredDay.displayDate}:</span>
              <span>
                {hoveredDay.quizzes === 0
                  ? 'No quizzes taken'
                  : `${hoveredDay.quizzes} ${hoveredDay.quizzes === 1 ? 'quiz' : 'quizzes'} (${hoveredDay.questions} questions, +${hoveredDay.xp} XP)`}
              </span>
              {hoveredDay.isToday && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-bold uppercase">
                  Today
                </span>
              )}
            </div>
          ) : (
            <span className="text-slate-400 dark:text-slate-500 text-xs flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" />
              Hover over any square to inspect daily quiz frequency and earned XP.
            </span>
          )}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] font-bold">
          <span>Less</span>
          <div className="w-3 h-3 rounded-[2px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" title="0 quizzes" />
          <div className="w-3 h-3 rounded-[2px] bg-emerald-200 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-800" title="1 quiz" />
          <div className="w-3 h-3 rounded-[2px] bg-emerald-400 dark:bg-emerald-700 border border-emerald-500 dark:border-emerald-600" title="2 quizzes" />
          <div className="w-3 h-3 rounded-[2px] bg-emerald-500 dark:bg-emerald-500 border border-emerald-600 dark:border-emerald-400" title="3 quizzes" />
          <div className="w-3 h-3 rounded-[2px] bg-emerald-600 dark:bg-emerald-400 border border-emerald-700 dark:border-emerald-300" title="4+ quizzes" />
          <span>More</span>
        </div>
      </div>
    </div>
  );
};
