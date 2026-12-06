import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  BarChart3,
  Play,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { SyllabusHeatmapTopic } from '../../types/superpowers';
import { PersonaType, QuizResponse } from '../../types/quiz';
import { soundFx } from '../../utils/audio';
import { loadRetentionState } from '../../services/retentionEngine';
import { loadSavedMistakes } from '../MistakeNotebookView';
import { getSavedAcademicProfile } from '../../utils/personalLearningIntelligence';
import { apiFetch } from '../../lib/apiClient';

interface DiagnosticMasteryHeatmapModalProps {
  isOpen: boolean;
  onClose: () => void;
  persona: PersonaType;
  onStartQuiz: (quiz: QuizResponse) => void;
  studentName?: string;
}

export const DiagnosticMasteryHeatmapModal: React.FC<DiagnosticMasteryHeatmapModalProps> = ({
  isOpen,
  onClose,
  persona,
  onStartQuiz,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'critical' | 'review' | 'mastered'>('all');
  const [generatingTopicId, setGeneratingTopicId] = useState<string | null>(null);
  const [drillError, setDrillError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDrillError(null);
    }
  }, [isOpen]);

  const topics: SyllabusHeatmapTopic[] = useMemo(() => {
    if (!isOpen) return [];
    const retention = loadRetentionState();
    const mistakes = loadSavedMistakes().filter((m) => !m.id.startsWith('mistake_seed_'));
    const masteryRecords = Object.values(retention.topicMastery || {});

    return masteryRecords
      .filter((r) => r.questionsAttempted > 0)
      .map((r, idx): SyllabusHeatmapTopic => {
        const topicMistakes = mistakes.filter(
          (m) => m.topic.toLowerCase() === r.topic.toLowerCase() && m.status !== 'mastered'
        );
        const pct = Math.round(r.masteryPercent);
        const status: SyllabusHeatmapTopic['status'] =
          pct >= 75 && r.stage === 'mastered'
            ? 'mastered'
            : pct < 55
            ? 'critical_weakness'
            : 'review_needed';

        return {
          id: r.key || `topic_${idx}`,
          code: `${r.subject.slice(0, 3).toUpperCase()}-${String(idx + 1).padStart(2, '0')}`,
          subject: r.subject,
          topicName: r.topic,
          domain: r.stage.replace(/_/g, ' '),
          attemptedQuestions: r.questionsAttempted,
          correctAnswers: r.correctAnswers,
          masteryPercentage: pct,
          targetExamBoards: [],
          status,
          errorBreakdown: {
            carelessMath: 0,
            conceptualGap: r.repeatedMistakesCount || topicMistakes.length,
            commandWordMisread: 0,
            timePressure: 0,
          },
          recommendedSubtopicDrill:
            topicMistakes[0]?.misconceptionReason || `Targeted concept strengthening in ${r.topic}`,
        };
      })
      .sort((a, b) => a.masteryPercentage - b.masteryPercentage);
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredTopics = topics.filter((t) => {
    if (selectedFilter === 'critical') return t.status === 'critical_weakness';
    if (selectedFilter === 'review') return t.status === 'review_needed';
    if (selectedFilter === 'mastered') return t.status === 'mastered';
    return true;
  });

  const totalAttempted = topics.reduce((s, t) => s + t.attemptedQuestions, 0);
  const totalCorrect = topics.reduce((s, t) => s + t.correctAnswers, 0);
  const overallMastery = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  const handleLaunchTargetedDrill = async (t: SyllabusHeatmapTopic) => {
    soundFx.playSelect();
    setDrillError(null);
    setGeneratingTopicId(t.id);

    try {
      const response = await apiFetch('/api/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          inputText: `Generate a focused 5-question remedial diagnostic drill on "${t.topicName}" (${t.subject}). Focus on addressing conceptual gaps: ${t.recommendedSubtopicDrill}`,
          subject: t.subject,
          difficulty: t.masteryPercentage < 50 ? 'Easy' : 'Intermediate',
          questionCount: 5,
          persona,
          academicProfile: getSavedAcademicProfile(),
          enableQualityAssurance: true,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.quiz) {
        throw new Error(data.error || 'Could not generate remedial drill.');
      }
      onClose();
      onStartQuiz(data.quiz);
    } catch (err: any) {
      setDrillError(err?.message || 'Unable to generate live remedial drill right now.');
    } finally {
      setGeneratingTopicId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                Topic Mastery Heatmap &amp; Mistake Diagnostics
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time matrix built exclusively from your completed assessments and saved mistake logs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Overview Stats Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <span className="text-slate-500 block">Overall Mastery Index</span>
            <span className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-0.5 block tabular-nums">
              {overallMastery}%
            </span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
            <span className="text-emerald-700 dark:text-emerald-400 block">Mastered Topics</span>
            <span className="text-xl font-black text-emerald-800 dark:text-emerald-300 mt-0.5 block tabular-nums">
              {topics.filter((t) => t.status === 'mastered').length}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
            <span className="text-amber-700 dark:text-amber-400 block">Review Recommended</span>
            <span className="text-xl font-black text-amber-800 dark:text-amber-300 mt-0.5 block tabular-nums">
              {topics.filter((t) => t.status === 'review_needed').length}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
            <span className="text-rose-700 dark:text-rose-400 block">Critical Remediation</span>
            <span className="text-xl font-black text-rose-800 dark:text-rose-300 mt-0.5 block tabular-nums">
              {topics.filter((t) => t.status === 'critical_weakness').length}
            </span>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl flex-wrap">
            {[
              { id: 'all', label: `All Topics (${topics.length})` },
              { id: 'critical', label: 'Critical Remediation' },
              { id: 'review', label: 'Review Needed' },
              { id: 'mastered', label: 'Mastered' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFilter(f.id as any)}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  selectedFilter === f.id
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {drillError && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{drillError}</span>
          </div>
        )}

        {/* Topics Heatmap Cards List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {filteredTopics.length === 0 ? (
            topics.length > 0 ? (
              <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
                <BarChart3 className="w-8 h-8 mx-auto text-slate-400" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  No Topics Match This Filter
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  You have {topics.length} tracked topic(s) overall, but none under &ldquo;{selectedFilter}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedFilter('all')}
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Show All Topics ({topics.length})
                </button>
              </div>
            ) : (
              <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                <BarChart3 className="w-8 h-8 mx-auto text-slate-400" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  No Diagnostic History Yet
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Complete quizzes in Studio or Practice Mode to populate this heatmap with your real accuracy, recurring conceptual gaps, and AI-calibrated remedial drills.
                </p>
              </div>
            )
          ) : (
            filteredTopics.map((topic) => {
              const isCritical = topic.status === 'critical_weakness';
              const isReview = topic.status === 'review_needed';
              const isLoadingDrill = generatingTopicId === topic.id;

              return (
                <div
                  key={topic.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isCritical
                      ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60'
                      : isReview
                      ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono font-bold text-slate-500">{topic.code}</span>
                      <span>·</span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">{topic.subject}</span>
                      <span>·</span>
                      <span className="capitalize text-slate-500">{topic.domain}</span>
                    </div>

                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      {topic.topicName}
                    </h4>

                    <div className="flex items-center gap-3 pt-1">
                      <div className="flex-1 max-w-xs h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isCritical ? 'bg-rose-500' : isReview ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${topic.masteryPercentage}%` }}
                        />
                      </div>
                      <span className="font-mono font-bold text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {topic.masteryPercentage}% ({topic.correctAnswers}/{topic.attemptedQuestions})
                      </span>
                    </div>

                    {topic.errorBreakdown.conceptualGap > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-1">
                        <span className="text-rose-600 dark:text-rose-400">
                          Recurring Gaps: {topic.errorBreakdown.conceptualGap}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={generatingTopicId !== null}
                      onClick={() => handleLaunchTargetedDrill(topic)}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      {isLoadingDrill ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-white" />
                      )}
                      <span>{isLoadingDrill ? 'Generating...' : 'Launch AI Remedial Drill'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
