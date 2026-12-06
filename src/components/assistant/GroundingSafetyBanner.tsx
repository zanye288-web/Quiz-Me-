import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Flag,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AssistantFeatureMode,
  SafetyAndGroundingEnvelope,
  SafetyReportRecord,
} from '../../types/aiAssistant';

interface GroundingSafetyBannerProps {
  grounding: SafetyAndGroundingEnvelope | null;
  featureMode: AssistantFeatureMode;
  onReportSubmit?: (payload: {
    featureMode: AssistantFeatureMode;
    reportedClaim: string;
    correctionSuggestion: string;
    category: SafetyReportRecord['category'];
    providerUsed?: string;
  }) => Promise<void> | void;
}

export const GroundingSafetyBanner: React.FC<GroundingSafetyBannerProps> = ({
  grounding,
  featureMode,
  onReportSubmit,
}) => {
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportedClaim, setReportedClaim] = useState('');
  const [correctionSuggestion, setCorrectionSuggestion] = useState('');
  const [category, setCategory] = useState<SafetyReportRecord['category']>('factual_error');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  if (!grounding) return null;

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReportSubmit || !reportedClaim.trim() || !correctionSuggestion.trim()) return;
    setSubmitting(true);
    try {
      await onReportSubmit({
        featureMode,
        reportedClaim: reportedClaim.trim(),
        correctionSuggestion: correctionSuggestion.trim(),
        category,
        providerUsed: grounding.providerUsed,
      });
      setReportedClaim('');
      setCorrectionSuggestion('');
      setShowReportForm(false);
      setSubmittedNotice('Correction logged and fed into your verification records.');
      setTimeout(() => setSubmittedNotice(null), 4000);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3">
      {/* Header Metadata Line (Clean inline metadata — zero decorative pills) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Source Verification &amp; Safety
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="tabular-nums">
            {grounding.approvedSourcesCount} approved {grounding.approvedSourcesCount === 1 ? 'source' : 'sources'}
          </span>
          {grounding.blockedPrivateSourcesCount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 tabular-nums">
                <Lock className="w-3.5 h-3.5" />
                {grounding.blockedPrivateSourcesCount} private isolated
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="tabular-nums">
            Citations verified: {grounding.citationValidation.verifiedCount}/
            {grounding.citationValidation.totalCitations}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="tabular-nums text-slate-500 dark:text-slate-400">
            {grounding.modelDisplayName} ({grounding.latencyMs}ms)
          </span>
        </div>

        {onReportSubmit && (
          <button
            type="button"
            onClick={() => setShowReportForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report Inaccuracy</span>
          </button>
        )}
      </div>

      {/* Prompt Injection Alert if Blocked */}
      {grounding.promptInjectionScan.detected && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">
              Untrusted instruction attempt neutralized ({grounding.promptInjectionScan.riskLevel} risk)
            </p>
            <p className="mt-0.5 opacity-90">
              Embedded directives inside source text were stripped before AI processing so system rules remain protected.
            </p>
          </div>
        </div>
      )}

      {/* Authority Boundary Disclaimer */}
      {grounding.authorityDisclaimer && (
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3 text-xs text-slate-700 dark:text-slate-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <p>{grounding.authorityDisclaimer}</p>
        </div>
      )}

      {/* Strict Two-Column Structural Separation: Source-Supported vs Generated */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-white dark:bg-slate-950/50 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
              <BookOpenCheck className="w-4 h-4" />
              Source-Supported Facts
            </h4>
            <span className="text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {grounding.sourceSupportedClaims.length} verified
            </span>
          </div>
          {grounding.sourceSupportedClaims.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No direct verbatim quotes matched from approved documents in this turn.
            </p>
          ) : (
            <ul className="space-y-2">
              {grounding.sourceSupportedClaims.map((claim, idx) => (
                <li key={idx} className="text-xs text-slate-700 dark:text-slate-200 space-y-1">
                  <p className="leading-relaxed">{claim.statement}</p>
                  {claim.citations.map((cit, cIdx) => (
                    <div
                      key={cIdx}
                      className="flex flex-wrap items-center gap-x-2 text-[11px] text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-semibold">{cit.sourceTitle}</span>
                      <span className="tabular-nums">({cit.matchConfidence}% text match)</span>
                      {cit.sourceUrl && (
                        <a
                          href={cit.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:opacity-80"
                        >
                          Origin Link
                        </a>
                      )}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
              <Sparkles className="w-4 h-4" />
              Supplemental AI Explanations
            </h4>
            <span className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
              {grounding.generatedExplanations.length} notes
            </span>
          </div>
          {grounding.generatedExplanations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All reasoning points stayed directly anchored to approved course extracts.
            </p>
          ) : (
            <ul className="space-y-2">
              {grounding.generatedExplanations.map((item, idx) => (
                <li key={idx} className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span>{item.statement}</span>
                  {item.confidenceLabel === 'unverified_needs_review' && (
                    <span className="ml-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="w-3 h-3" />
                      Unverified citation — review before relying
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {submittedNotice && (
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{submittedNotice}</span>
        </div>
      )}

      {/* Interactive Correction / Reporting Form */}
      {showReportForm && (
        <form
          onSubmit={handleReport}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h5 className="text-xs font-bold text-slate-900 dark:text-white">
              Submit Verification Correction or Flag
            </h5>
            <button
              type="button"
              onClick={() => setShowReportForm(false)}
              className="p-1 text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close correction form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Issue Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SafetyReportRecord['category'])}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="factual_error">Factual inaccuracy</option>
                <option value="citation_mismatch">Citation does not match source</option>
                <option value="math_error">Calculation or unit mismatch</option>
                <option value="scope_boundary">Used out-of-scope claim as fact</option>
                <option value="safety_concern">Safety or bias concern</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Claim or Step Flagged
              </label>
              <input
                type="text"
                required
                value={reportedClaim}
                onChange={(e) => setReportedClaim(e.target.value)}
                placeholder="Quote the inaccurate line or number..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Correction or Expected Evidence
            </label>
            <textarea
              rows={2}
              required
              value={correctionSuggestion}
              onChange={(e) => setCorrectionSuggestion(e.target.value)}
              placeholder="Explain what the source or verified calculation shows instead..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowReportForm(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'Logging...' : 'Submit Correction'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
