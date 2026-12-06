import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Edit3,
  History,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { UserStats } from '../../types/quiz';
import type { QuizHistoryRecord } from '../HistoryView';
import type {
  AdvancedPredictionsReport,
  PersonalDigitalTwin,
} from '../../types/experimentalLearning';
import {
  experimentalLearningClient,
  loadDigitalTwinLocally,
} from '../../services/experimentalLearningClient';
import { soundFx } from '../../utils/audio';

interface DigitalTwinAndPredictionsPanelProps {
  stats: UserStats;
  history: QuizHistoryRecord[];
  onStartTargetedPractice: (topic: string, subject: string) => void;
}

export const DigitalTwinAndPredictionsPanel: React.FC<DigitalTwinAndPredictionsPanelProps> = ({
  history,
  onStartTargetedPractice,
}) => {
  const [twin, setTwin] = useState<PersonalDigitalTwin | null>(() => loadDigitalTwinLocally());
  const [predictions, setPredictions] = useState<AdvancedPredictionsReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Override / Correction Form
  const [editPace, setEditPace] = useState<number>(24);
  const [editModality, setEditModality] = useState<PersonalDigitalTwin['preferredModality']>('worked_examples');
  const [editFatigue, setEditFatigue] = useState<number>(40);
  const [editGoal, setEditGoal] = useState<string>('');
  const [editReason, setEditReason] = useState<string>('Prefer shorter focused blocks');

  const derivedSubjects = useMemo(() => {
    const agg = new Map<string, { sumPct: number; count: number; lastDate: number }>();
    for (const h of history) {
      const subj = h.quizData?.pedagogical_topic || h.quizData?.subject || h.quizTitle || 'General Study';
      const pct = h.total > 0 ? Math.round((h.score / h.total) * 100) : 70;
      const dt = new Date(h.date || Date.now()).getTime();
      const prev = agg.get(subj) || { sumPct: 0, count: 0, lastDate: dt };
      agg.set(subj, {
        sumPct: prev.sumPct + pct,
        count: prev.count + 1,
        lastDate: Math.max(prev.lastDate, dt),
      });
    }
    if (agg.size === 0) {
      return [
        { subject: 'Mathematics', masteryPct: 82, attemptCount: 6, daysSinceLastReview: 3 },
        { subject: 'Physics', masteryPct: 74, attemptCount: 4, daysSinceLastReview: 5 },
        { subject: 'Chemistry', masteryPct: 64, attemptCount: 3, daysSinceLastReview: 7 },
      ];
    }
    const nowMs = Date.now();
    return Array.from(agg.entries())
      .slice(0, 6)
      .map(([subject, val]) => ({
        subject,
        masteryPct: Math.round(val.sumPct / val.count),
        attemptCount: val.count,
        daysSinceLastReview: Math.max(
          0,
          Math.round((nowMs - val.lastDate) / (1000 * 60 * 60 * 24))
        ),
      }));
  }, [history]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      experimentalLearningClient.getDigitalTwin(),
      experimentalLearningClient.getPredictions(derivedSubjects),
    ])
      .then(([twinRes, predRes]) => {
        if (!active) return;
        setTwin(twinRes);
        setEditPace(twinRes.inferredPaceMinutesPerSession);
        setEditModality(twinRes.preferredModality);
        setEditFatigue(twinRes.fatigueThresholdMinutes);
        setEditGoal(twinRes.learnerDeclaredGoals[0] || '');
        setPredictions(predRes.report);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load Digital Twin.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [derivedSubjects]);

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const updated = await experimentalLearningClient.overrideDigitalTwin({
        inferredPaceMinutesPerSession: editPace,
        preferredModality: editModality,
        fatigueThresholdMinutes: editFatigue,
        learnerDeclaredGoals: editGoal.trim() ? [editGoal.trim()] : undefined,
        reason: editReason.trim() || 'Learner calibration correction',
      });
      setTwin(updated);
      setSavedMsg('Digital Twin updated cleanly and override logged in transparency audit trail.');
      soundFx.playSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save override.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Strict High-Stakes Prohibition Banner */}
      <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1">
          <div className="font-bold uppercase tracking-wider text-[11px]">
            Experimental Transparency &amp; Ethics Safeguard
          </div>
          <p className="leading-relaxed">
            {twin?.highStakesProhibitionNotice ||
              'Decision Advisory Only — Personal Digital Twin states and learning forecasts are strictly prohibited from high-stakes admissions, grading, disciplinary, or hiring decisions.'}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* SECTION A: Personal Learning Digital Twin (Feature 10) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                <Brain className="w-3.5 h-3.5" />
                <span>Personal Learning Digital Twin · Experimental</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                Inspectable Cognitive &amp; Study Profile
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              High-Stakes Use: Blocked
            </span>
          </div>

          {twin ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500">Study Cadence</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                    {twin.inferredPaceMinutesPerSession} min
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500">Retention Half-Life</div>
                  <div className="text-base font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-1">
                    {twin.retentionHalfLifeDays} days
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500">Endurance Limit</div>
                  <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                    {twin.fatigueThresholdMinutes} min
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500">Preferred Mode</div>
                  <div className="text-sm font-bold text-teal-700 dark:text-teal-400 mt-1 capitalize">
                    {twin.preferredModality.replace(/_/g, ' ')}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  Evidence Trail Behind Inferences
                </div>
                <div className="space-y-2">
                  {twin.evidenceTrail.map((sig) => (
                    <div
                      key={sig.signalId}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {sig.label}: <span className="text-indigo-600 dark:text-indigo-400">{sig.observedValue}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {sig.explanation}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        n = {sig.dataPointsUsed} signals
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {twin.overrides.length > 0 && (
                <div className="space-y-1.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-slate-500" />
                    <span>Your Recent Overrides ({twin.overrides.length})</span>
                  </div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {twin.overrides.slice(0, 5).map((ov) => (
                      <div
                        key={ov.id}
                        className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-[11px] flex justify-between gap-2"
                      >
                        <span>
                          <strong>{ov.field}</strong>: {ov.previousValue} → {ov.newValue} ({ov.reason})
                        </span>
                        <span className="text-slate-400 shrink-0">
                          {new Date(ov.overriddenAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-slate-500">{loading ? 'Loading Digital Twin...' : 'No twin profile loaded.'}</div>
          )}
        </div>

        {/* Learner Correction / Override Form */}
        <form
          onSubmit={handleSaveOverride}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3.5 text-xs"
        >
          <div className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Edit3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Inspect &amp; Override Twin Assumptions</span>
          </div>
          <p className="text-slate-600 dark:text-slate-400">
            Correct any inferred study rhythm or goal directly. Your manual settings override automated heuristics immediately.
          </p>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Preferred Session Length (min): <strong className="font-mono tabular-nums">{editPace}</strong>
            </span>
            <input
              type="range"
              min={10}
              max={90}
              step={2}
              value={editPace}
              onChange={(e) => setEditPace(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Fatigue Threshold (min): <strong className="font-mono tabular-nums">{editFatigue}</strong>
            </span>
            <input
              type="range"
              min={15}
              max={120}
              step={5}
              value={editFatigue}
              onChange={(e) => setEditFatigue(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Preferred Study Modality</span>
            <select
              value={editModality}
              onChange={(e) =>
                setEditModality(e.target.value as PersonalDigitalTwin['preferredModality'])
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="worked_examples">Step-by-Step Worked Examples</option>
              <option value="Socratic">Socratic Guiding Questions</option>
              <option value="visual">3D &amp; Formula Visuals</option>
              <option value="hands_on_lab">Virtual Lab Simulations</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Declared Study Goal</span>
            <input
              type="text"
              value={editGoal}
              onChange={(e) => setEditGoal(e.target.value)}
              placeholder="e.g. Master reaction kinetics before Friday exam"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Override Audit Reason</span>
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
          >
            Save Calibration Override
          </button>
        </form>
      </div>

      {/* SECTION B: Advanced Learning Predictions (Feature 11 — Estimate Only) */}
      {predictions && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Advanced Learning Predictions · Estimate Only (Experimental)</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                14-Day Retention &amp; Spaced Review Forecast
              </h2>
            </div>
            <div className="text-right text-xs font-mono tabular-nums">
              <div className="text-slate-500">Overall Readiness Estimate</div>
              <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
                {predictions.overallReadinessEstimatePct}% ± {predictions.uncertaintyMarginPct}%
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              <strong>Estimate Only:</strong> {predictions.disclaimerBanner}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {predictions.subjectForecasts.map((fc) => (
              <div
                key={fc.subject}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{fc.subject}</div>
                    <div className="text-[11px] text-slate-500 capitalize">
                      Forgetting Risk: {fc.forgettingRisk}
                    </div>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                    Now: {fc.currentMasteryPct}%
                  </span>
                </div>

                {/* Mini Retention Decay Curve SVG */}
                <svg viewBox="0 0 220 75" className="w-full h-16 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" role="img" aria-label={`${fc.subject} retention estimate`}>
                  <polyline
                    fill="none"
                    stroke="#0d9488"
                    strokeWidth="2.2"
                    points={fc.trajectory
                      .map((pt, idx) => `${15 + (idx / 4) * 190},${65 - (pt.projectedRetentionPct / 100) * 52}`)
                      .join(' ')}
                  />
                  {fc.trajectory.map((pt, idx) => (
                    <circle
                      key={pt.dayOffset}
                      cx={15 + (idx / 4) * 190}
                      cy={65 - (pt.projectedRetentionPct / 100) * 52}
                      r="3"
                      fill={pt.recommendedReview ? '#f59e0b' : '#0d9488'}
                    />
                  ))}
                </svg>

                <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  <div>
                    14-Day Estimate: <strong>{fc.predictedMasteryIn14DaysPct}%</strong> (80% CI:{' '}
                    {fc.confidenceInterval80Pct[0]}%–{fc.confidenceInterval80Pct[1]}%)
                  </div>
                  <div>
                    Suggested Review: <strong>In {fc.optimalReviewInDays} days</strong>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">{fc.formulaSummary}</div>
                </div>

                <button
                  type="button"
                  onClick={() => onStartTargetedPractice(fc.subject, fc.subject)}
                  className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Schedule Targeted Review</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
