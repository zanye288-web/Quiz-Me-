import React, { useEffect, useMemo, useState } from 'react';
import {
  History,
  Calendar,
  Sparkles,
  Award,
  CheckCircle2,
  FileEdit,
  Mic,
  Flame,
  ChevronRight,
  TrendingUp,
  Play,
} from 'lucide-react';
import { LearningTimelineEvent, LearningActivityType } from '../types/examinerIntelligence';
import type { QuizHistoryRecord } from './HistoryView';
import { loadUserActivities } from '../utils/activityLog';
import { soundFx } from '../utils/audio';

interface LearningTimelineViewProps {
  historyRecords?: QuizHistoryRecord[];
  streak?: number;
  onNavigateTab?: (tab: string) => void;
}

export const LearningTimelineView: React.FC<LearningTimelineViewProps> = ({
  historyRecords = [],
  streak = 0,
  onNavigateTab,
}) => {
  const [loggedActivities, setLoggedActivities] = useState<LearningTimelineEvent[]>(() =>
    loadUserActivities()
  );
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');

  useEffect(() => {
    const syncActivities = () => {
      setLoggedActivities(loadUserActivities());
    };
    syncActivities();
    window.addEventListener('quizme-activity-logged', syncActivities);
    window.addEventListener('storage', syncActivities);
    return () => {
      window.removeEventListener('quizme-activity-logged', syncActivities);
      window.removeEventListener('storage', syncActivities);
    };
  }, []);

  // Merge logged activity stream with quiz history records cleanly without duplicates
  const events = useMemo(() => {
    const map = new Map<string, LearningTimelineEvent>();
    for (const evt of loggedActivities) {
      map.set(evt.id, evt);
    }

    const existingTitlesAndTimes = loggedActivities.map((e) => ({
      title: e.title.toLowerCase(),
      ts: Date.parse(e.timestamp) || 0,
    }));

    for (const rec of historyRecords) {
      const id = `hist_${rec.id}`;
      const recTs = Date.parse(rec.date) || Date.now();
      const recTitle = (rec.quizTitle || 'Quiz Session').trim();
      const isAlreadyLogged = existingTitlesAndTimes.some(
        (item) =>
          item.title === recTitle.toLowerCase() && Math.abs(item.ts - recTs) < 5000
      );
      if (isAlreadyLogged || map.has(id)) continue;

      map.set(id, {
        id,
        activityType: 'quiz_completed',
        title: recTitle,
        subject: rec.quizData?.tags?.[0] || rec.persona || 'General Studies',
        topic: rec.difficulty || 'Assessment',
        scorePercentage: rec.percentage,
        xpEarned: rec.xpEarned,
        summary: `Completed ${rec.score}/${rec.total} (${rec.percentage}%) in ${Math.max(
          1,
          Math.round((rec.timeSpentSeconds || 60) / 60)
        )} min.`,
        timestamp: rec.date || new Date().toISOString(),
        deepLinkTab: 'history',
      });
    }

    return Array.from(map.values()).sort(
      (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
    );
  }, [loggedActivities, historyRecords]);

  const filteredEvents = events.filter((e) => {
    if (selectedFilter !== 'ALL' && e.activityType !== selectedFilter) return false;
    if (selectedSubject !== 'ALL' && e.subject !== selectedSubject) return false;
    return true;
  });

  const availableSubjects = Array.from(new Set(events.map((e) => e.subject)));

  const getActivityIcon = (type: LearningActivityType) => {
    switch (type) {
      case 'oral_viva':
        return <Mic className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
      case 'written_evaluation':
        return <FileEdit className="w-4 h-4 text-blue-600 dark:text-blue-400" />;
      case 'mistake_resolved':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'milestone_unlocked':
        return <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'syllabus_mastered':
        return <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
      case 'quiz_completed':
      default:
        return <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-6 pb-12">
      {/* Header Banner */}
      <div className="qm-elevated-card p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <History className="w-4 h-4" />
              <span>Academic Development Log</span>
              <span aria-hidden="true">·</span>
              <span>Auto-Synced Activity History</span>
            </div>
            <h1 className="qm-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Personal Learning Timeline
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              Your real chronological chronicle of completed quizzes, past paper markings, cleared mistakes, and revision milestones saved across sessions.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200/70 dark:border-slate-700/70 text-center min-w-[112px]">
              <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                {events.length}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">Logged Activities</div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200/70 dark:border-slate-700/70 text-center min-w-[112px]">
              <div className="text-2xl font-black text-amber-500 flex items-center justify-center gap-1 tabular-nums">
                <Flame className="w-5 h-5 fill-amber-500" />
                <span>{streak}</span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">Day Streak</div>
            </div>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider mr-1">Activity:</span>
            {[
              { id: 'ALL', label: 'All Activities' },
              { id: 'quiz_completed', label: 'Quizzes' },
              { id: 'written_evaluation', label: 'Written & Past Papers' },
              { id: 'mistake_resolved', label: 'Mistakes Cleared' },
              { id: 'syllabus_mastered', label: 'Notes & Mastery' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => {
                  setSelectedFilter(f.id);
                  soundFx.playClick();
                }}
                style={
                  selectedFilter === f.id
                    ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                    : undefined
                }
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  selectedFilter === f.id
                    ? 'shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Subject:</span>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Subjects</option>
              {availableSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Empty State or Chronological Vertical Timeline */}
      {filteredEvents.length === 0 ? (
        <div className="qm-elevated-card p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <History className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {events.length === 0 ? 'Your Activity Timeline Is Ready' : 'No Matching Activities'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              {events.length === 0
                ? 'Every quiz you complete, mistake you repair, study guide you review, and past paper you mark will automatically be saved and displayed here.'
                : 'Try clearing a filter or switching back to All Subjects to see your recorded activities.'}
            </p>
          </div>
          {onNavigateTab && events.length === 0 && (
            <button
              type="button"
              onClick={() => {
                soundFx.playSelect();
                onNavigateTab('studio');
              }}
              className="qm-tactile-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Study Session</span>
            </button>
          )}
        </div>
      ) : (
        <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
          {filteredEvents.map((evt) => {
            return (
              <div key={evt.id} className="relative group">
                {/* Timeline Pin Icon */}
                <div className="absolute -left-6 sm:-left-8 top-4 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white dark:bg-slate-900 border-2 border-indigo-500 flex items-center justify-center z-10 shadow-sm group-hover:scale-110 transition-transform">
                  {getActivityIcon(evt.activityType)}
                </div>

                {/* Event Card */}
                <div className="qm-elevated-card p-5 sm:p-6 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 flex-wrap">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{evt.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span>{evt.topic}</span>
                      {evt.examBoard && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                            {evt.examBoard.replace('_', ' ')}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>{new Date(evt.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                    </div>
                  </div>

                  <div className="pt-3 space-y-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      {evt.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {evt.summary}
                    </p>

                    {/* Highlights (Badge, Score, XP) */}
                    <div className="flex flex-wrap items-center justify-between pt-2 gap-3">
                      <div className="flex items-center gap-3 text-xs">
                        {evt.scorePercentage !== undefined && (
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                            Score: {evt.scorePercentage}%
                          </span>
                        )}
                        {evt.badgeAwarded && (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                            <Award className="w-3.5 h-3.5" />
                            {evt.badgeAwarded}
                          </span>
                        )}
                        {evt.xpEarned !== undefined && (
                          <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            +{evt.xpEarned} XP
                          </span>
                        )}
                      </div>

                      {onNavigateTab && (
                        <button
                          onClick={() => {
                            onNavigateTab(evt.deepLinkTab);
                            soundFx.playClick();
                          }}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>Open Activity</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
