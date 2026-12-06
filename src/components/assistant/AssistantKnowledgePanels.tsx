import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Compass,
  GitBranch,
  HelpCircle,
  Lightbulb,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import type {
  AnalogyGeneratorResult,
  ApprovedMaterialSource,
  AssistantFeatureMode,
  ConceptRelationshipResult,
  ConceptSimplifierResult,
  DynamicScenarioChallenge,
  ExplainMyAnswerResult,
  LearningProgressRecommendationResult,
  MisconceptionEntry,
  ReadingAssistantResult,
  SafetyAndGroundingEnvelope,
  SafetyReportRecord,
  SimplificationLevel,
  WorkedExampleResult,
} from '../../types/aiAssistant';
import type { StudyMaterialDocument } from '../../types/studyWorkspace';
import { invokeAssistantMode } from '../../services/aiAssistantService';
import { GroundingSafetyBanner } from './GroundingSafetyBanner';

interface KnowledgeSharedProps {
  modelProfileId: string;
  subject: string;
  academicLevel: string;
  approvedSources: ApprovedMaterialSource[];
  explicitApprovedIds: string[];
  workspaceMaterials: StudyMaterialDocument[];
  misconceptions: MisconceptionEntry[];
  accuracyPercent: number;
  weakTopics: string[];
  onAddMisconception?: (entry: MisconceptionEntry) => void;
  onSyncMistakes?: () => void;
  onLaunchQuizForTopic?: (subject: string, topic: string) => void;
  onReportSafety: (payload: {
    featureMode: AssistantFeatureMode;
    reportedClaim: string;
    correctionSuggestion: string;
    category: SafetyReportRecord['category'];
    providerUsed?: string;
  }) => Promise<void>;
}

// ============================================================================
// 1. Concept Lab (Simplifier + Analogy Generator + Verified Worked Examples)
// ============================================================================
export const ConceptLabPanel: React.FC<KnowledgeSharedProps> = ({
  modelProfileId,
  subject,
  academicLevel,
  approvedSources,
  explicitApprovedIds,
  onReportSafety,
}) => {
  const [subMode, setSubMode] = useState<'simplifier' | 'analogy' | 'worked'>('simplifier');

  // Simplifier State
  const [conceptInput, setConceptInput] = useState('Osmosis & Water Potential');
  const [simplifyLevel, setSimplifyLevel] = useState<SimplificationLevel>('foundation');
  const [simpResult, setSimpResult] = useState<ConceptSimplifierResult | null>(null);
  const [simpGrounding, setSimpGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);

  // Analogy State
  const [analogyDomain, setAnalogyDomain] = useState('City Traffic & Highway Lanes');
  const [analogyResult, setAnalogyResult] = useState<AnalogyGeneratorResult | null>(null);
  const [analogyGrounding, setAnalogyGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);

  // Worked Example State
  const [problemStatement, setProblemStatement] = useState(
    'A cyclist accelerates uniformly from 4 m/s to 16 m/s over 6 seconds. Calculate acceleration and total displacement.'
  );
  const [workedResult, setWorkedResult] = useState<WorkedExampleResult | null>(null);
  const [workedGrounding, setWorkedGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRunSimplifier = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invokeAssistantMode<ConceptSimplifierResult>({
        mode: 'concept_simplifier',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
        payload: { concept: conceptInput, level: simplifyLevel },
      });
      setSimpResult(res.result);
      setSimpGrounding(res.grounding);
    } catch (err: any) {
      setError(err?.message || 'Concept simplification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunAnalogy = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invokeAssistantMode<AnalogyGeneratorResult>({
        mode: 'analogy_generator',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
        payload: { concept: conceptInput, targetDomain: analogyDomain },
      });
      setAnalogyResult(res.result);
      setAnalogyGrounding(res.grounding);
    } catch (err: any) {
      setError(err?.message || 'Analogy generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRunWorkedExample = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invokeAssistantMode<WorkedExampleResult>({
        mode: 'worked_examples',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
        payload: { problemStatement },
      });
      setWorkedResult(res.result);
      setWorkedGrounding(res.grounding);
    } catch (err: any) {
      setError(err?.message || 'Worked example generation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubMode('simplifier')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'simplifier'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Concept Simplifier</span>
        </button>
        <button
          type="button"
          onClick={() => setSubMode('analogy')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'analogy'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          <span>Analogy Generator</span>
        </button>
        <button
          type="button"
          onClick={() => setSubMode('worked')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'worked'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Calculator className="w-4 h-4" />
          <span>Worked Examples (Math Verified)</span>
        </button>
      </div>

      {subMode === 'simplifier' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Concept to Simplify
              </label>
              <input
                type="text"
                value={conceptInput}
                onChange={(e) => setConceptInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Explanation Level
              </label>
              <select
                value={simplifyLevel}
                onChange={(e) => setSimplifyLevel(e.target.value as SimplificationLevel)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="eli5">ELI5 (Intuitive Everyday)</option>
                <option value="foundation">Foundation (Beginner)</option>
                <option value="standard">Standard (High School / Undergrad)</option>
                <option value="advanced">Advanced (Rigorous Mechanism)</option>
                <option value="research">Research (Formal Boundaries)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={loading || !conceptInput.trim()}
              onClick={handleRunSimplifier}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Adapting Complexity...' : 'Simplify Concept'}
            </button>
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          {simpResult && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{simpResult.concept}</h4>
                <span className="text-xs font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                  Level: {simpResult.level}
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {simpResult.plainExplanation}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">Key Takeaways</p>
                  <ul className="list-disc list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {simpResult.keyTakeaways.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Factual Invariants Preserved
                  </p>
                  <ul className="list-disc list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {simpResult.factualInvariantsPreserved.map((inv, i) => (
                      <li key={i}>{inv}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <GroundingSafetyBanner
                grounding={simpGrounding}
                featureMode="concept_simplifier"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      )}

      {subMode === 'analogy' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Concept
              </label>
              <input
                type="text"
                value={conceptInput}
                onChange={(e) => setConceptInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Target Analogy Domain
              </label>
              <input
                type="text"
                value={analogyDomain}
                onChange={(e) => setAnalogyDomain(e.target.value)}
                placeholder="e.g. Cooking, Sports, Music, City Traffic"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={loading || !conceptInput.trim()}
              onClick={handleRunAnalogy}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Mapping Structure...' : 'Build Analogy'}
            </button>
          </div>

          {analogyResult && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{analogyResult.analogyTitle}</h4>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {analogyResult.storyExplanation}
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-semibold">Concept Part</th>
                      <th className="py-2 pr-3 font-semibold">Analogy Part</th>
                      <th className="py-2 font-semibold">Shared Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analogyResult.structuralMapping.map((row, idx) => (
                      <tr key={idx} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">
                          {row.conceptComponent}
                        </td>
                        <td className="py-2 pr-3 text-slate-700 dark:text-slate-300">{row.analogyComponent}</td>
                        <td className="py-2 text-slate-600 dark:text-slate-400">{row.role}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {analogyResult.whereAnalogyBreaksDown.length > 0 && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-bold">Where This Analogy Stops Holding:</p>
                  <ul className="list-disc list-inside mt-1 space-y-0.5">
                    {analogyResult.whereAnalogyBreaksDown.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}

              <GroundingSafetyBanner
                grounding={analogyGrounding}
                featureMode="analogy_generator"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      )}

      {subMode === 'worked' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Problem Statement (Calculations are independently verified deterministically)
            </label>
            <textarea
              rows={2}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={loading || !problemStatement.trim()}
              onClick={handleRunWorkedExample}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Solving & Verifying...' : 'Generate Verified Worked Example'}
            </button>
          </div>

          {workedResult && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs">
                <div className="inline-flex items-center gap-2 font-bold">
                  {workedResult.numericalVerification.allVerified ? (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-800 dark:text-emerald-300">
                        Independent Math Check Passed
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span className="text-rose-700 dark:text-rose-300">
                        Arithmetic Discrepancy Flagged
                      </span>
                    </>
                  )}
                </div>
                <span className="tabular-nums text-slate-600 dark:text-slate-300">
                  Verified numeric steps: {workedResult.numericalVerification.verifiedSteps}/
                  {workedResult.numericalVerification.checkedSteps}
                </span>
              </div>

              <div className="space-y-2.5">
                {workedResult.steps.map((st) => (
                  <div
                    key={st.stepNumber}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                        Step {st.stepNumber}: {st.title}
                      </span>
                      {st.verifiedByDeterministicMath === true && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Arithmetic Verified
                        </span>
                      )}
                      {st.verifiedByDeterministicMath === false && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                          <XCircle className="w-3.5 h-3.5" /> Check Failed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{st.reasoning}</p>
                    {st.expression && (
                      <code className="block rounded bg-slate-100 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {st.expression}
                      </code>
                    )}
                    {st.discrepancyNote && (
                      <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {st.discrepancyNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 text-xs">
                <span className="font-bold text-slate-900 dark:text-white">Final Answer: </span>
                <span className="text-slate-800 dark:text-slate-200">{workedResult.finalAnswer}</span>
              </div>

              <GroundingSafetyBanner
                grounding={workedGrounding}
                featureMode="worked_examples"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. Diagnostic & Approved-Reading Companion Panel
// ============================================================================
export const ExplainAndReadingPanel: React.FC<KnowledgeSharedProps> = ({
  modelProfileId,
  subject,
  academicLevel,
  approvedSources,
  explicitApprovedIds,
  onReportSafety,
}) => {
  const [subMode, setSubMode] = useState<'explain_answer' | 'reading'>('reading');

  // Explain-My-Answer State
  const [questionText, setQuestionText] = useState(
    'Why does raising temperature far past optimal cause an enzyme-catalyzed reaction rate to drop sharply?'
  );
  const [learnerAnswer, setLearnerAnswer] = useState(
    'Because higher temperature slows down molecule movement so substrates stop colliding.'
  );
  const [learnerReasoning, setLearnerReasoning] = useState(
    'When heated too much the molecules lose kinetic energy.'
  );
  const [explainRes, setExplainRes] = useState<ExplainMyAnswerResult | null>(null);
  const [explainGrounding, setExplainGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);

  // Reading Assistant State
  const approvedList = approvedSources.filter((s) => s.isApprovedForAI && !s.isPrivate);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(approvedList[0]?.id || '');
  const [selectedExcerpt, setSelectedExcerpt] = useState('');
  const [readingQuestion, setReadingQuestion] = useState(
    'Summarize the key distinction stated in this approved document and cite the supporting lines.'
  );
  const [readingRes, setReadingRes] = useState<ReadingAssistantResult | null>(null);
  const [readingGrounding, setReadingGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);
  const [loading, setLoading] = useState(false);

  const activeMaterialId = selectedMaterialId || approvedList[0]?.id || '';

  const handleExplainAnswer = async () => {
    setLoading(true);
    try {
      const res = await invokeAssistantMode<ExplainMyAnswerResult>({
        mode: 'explain_my_answer',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
        payload: { questionText, learnerAnswer, learnerReasoning },
      });
      setExplainRes(res.result);
      setExplainGrounding(res.grounding);
    } finally {
      setLoading(false);
    }
  };

  const handleAskReadingAssistant = async () => {
    if (!activeMaterialId) return;
    setLoading(true);
    try {
      const res = await invokeAssistantMode<ReadingAssistantResult>({
        mode: 'reading_assistant',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds: explicitApprovedIds.length > 0 ? explicitApprovedIds : [activeMaterialId],
        payload: {
          materialId: activeMaterialId,
          selectedExcerpt,
          question: readingQuestion,
        },
      });
      setReadingRes(res.result);
      setReadingGrounding(res.grounding);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubMode('reading')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'reading'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>AI Reading Assistant</span>
        </button>
        <button
          type="button"
          onClick={() => setSubMode('explain_answer')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'explain_answer'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          <span>Explain-My-Answer</span>
        </button>
      </div>

      {subMode === 'reading' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          {approvedList.length === 0 ? (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
              No approved study documents are currently selected. Approve at least one non-private document in the Approved Sources panel above to use the Reading Assistant.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Approved Document
                  </label>
                  <select
                    value={activeMaterialId}
                    onChange={(e) => setSelectedMaterialId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {approvedList.map((src) => (
                      <option key={src.id} value={src.id}>
                        {src.title} ({src.subject})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Highlighted Excerpt (optional)
                  </label>
                  <input
                    type="text"
                    value={selectedExcerpt}
                    onChange={(e) => setSelectedExcerpt(e.target.value)}
                    placeholder="Paste a paragraph or phrase from the document..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reading Question
                </label>
                <input
                  type="text"
                  value={readingQuestion}
                  onChange={(e) => setReadingQuestion(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={loading || !readingQuestion.trim()}
                  onClick={handleAskReadingAssistant}
                  className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {loading ? 'Analyzing Approved Text...' : 'Ask Reading Assistant'}
                </button>
              </div>
            </>
          )}

          {readingRes && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{readingRes.materialTitle}</h4>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {readingRes.answerSummary}
              </p>
              {readingRes.keyDefinitionsFromText.length > 0 && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Definitions Extracted from Source
                  </p>
                  {readingRes.keyDefinitionsFromText.map((d, i) => (
                    <p key={i} className="text-xs text-slate-700 dark:text-slate-300">
                      <span className="font-bold">{d.term}:</span> {d.definition}
                    </p>
                  ))}
                </div>
              )}
              <GroundingSafetyBanner
                grounding={readingGrounding}
                featureMode="reading_assistant"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Question Prompt
              </label>
              <input
                type="text"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Your Answer
                </label>
                <textarea
                  rows={2}
                  value={learnerAnswer}
                  onChange={(e) => setLearnerAnswer(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Your Reasoning / Steps
                </label>
                <textarea
                  rows={2}
                  value={learnerReasoning}
                  onChange={(e) => setLearnerReasoning(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={loading || !questionText.trim() || !learnerAnswer.trim()}
              onClick={handleExplainAnswer}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Diagnosing Reasoning...' : 'Explain My Answer'}
            </button>
          </div>

          {explainRes && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-white">
                  {explainRes.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  )}
                  Verdict: {explainRes.verdictLabel.replace('_', ' ')}
                </span>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
                <p className="font-bold text-slate-800 dark:text-slate-200">Where Your Logic Diverged / Held:</p>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{explainRes.divergenceStep}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">Strengths</p>
                  {explainRes.strengthsInReasoning.map((s, i) => (
                    <p key={i} className="text-slate-700 dark:text-slate-300">• {s}</p>
                  ))}
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                  <p className="font-bold text-amber-700 dark:text-amber-300">Specific Gaps</p>
                  {explainRes.specificGaps.length === 0 ? (
                    <p className="text-slate-500">No gaps identified.</p>
                  ) : (
                    explainRes.specificGaps.map((g, i) => (
                      <p key={i} className="text-slate-700 dark:text-slate-300">• {g}</p>
                    ))
                  )}
                </div>
              </div>
              <GroundingSafetyBanner
                grounding={explainGrounding}
                featureMode="explain_my_answer"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. Mastery & Discovery Hub (Misconceptions + Relationships + Scenarios + Recs)
// ============================================================================
export const MasteryDiscoveryPanel: React.FC<KnowledgeSharedProps> = ({
  modelProfileId,
  subject,
  academicLevel,
  approvedSources,
  explicitApprovedIds,
  misconceptions,
  accuracyPercent,
  weakTopics,
  onSyncMistakes,
  onLaunchQuizForTopic,
  onReportSafety,
}) => {
  const [subMode, setSubMode] = useState<'misconceptions' | 'relationships' | 'scenarios' | 'recommendations'>('misconceptions');
  const [focalConcept, setFocalConcept] = useState('Newton Second Law & Momentum');
  const [relResult, setRelResult] = useState<ConceptRelationshipResult | null>(null);
  const [relGrounding, setRelGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);

  const [scenarioTopic, setScenarioTopic] = useState('Experimental Controls & Error Analysis');
  const [scenarioResult, setScenarioResult] = useState<DynamicScenarioChallenge | null>(null);
  const [selectedScenarioOption, setSelectedScenarioOption] = useState<string | null>(null);
  const [scenarioGrounding, setScenarioGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);

  const [recsResult, setRecsResult] = useState<LearningProgressRecommendationResult | null>(null);
  const [recsGrounding, setRecsGrounding] = useState<SafetyAndGroundingEnvelope | null>(null);
  const [loading, setLoading] = useState(false);

  const handleDiscoverRelationships = async () => {
    setLoading(true);
    try {
      const res = await invokeAssistantMode<ConceptRelationshipResult>({
        mode: 'concept_relationships',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
        payload: { focalConcept },
      });
      setRelResult(res.result);
      setRelGrounding(res.grounding);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateScenario = async () => {
    setLoading(true);
    setSelectedScenarioOption(null);
    try {
      const res = await invokeAssistantMode<DynamicScenarioChallenge>({
        mode: 'dynamic_scenarios',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
        payload: { topic: scenarioTopic },
      });
      setScenarioResult(res.result);
      setScenarioGrounding(res.grounding);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateRecommendations = async () => {
    setLoading(true);
    try {
      const res = await invokeAssistantMode<LearningProgressRecommendationResult>({
        mode: 'progress_recommendations',
        modelProfileId,
        subject,
        academicLevel,
        approvedSources,
        explicitApprovedIds,
        payload: {
          accuracyPercent,
          weakTopics,
          recentMisconceptions: misconceptions.slice(0, 5).map((m) => m.misconception),
        },
      });
      setRecsResult(res.result);
      setRecsGrounding(res.grounding);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubMode('misconceptions')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'misconceptions'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span className="tabular-nums">Misconception Library ({misconceptions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubMode('relationships')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'relationships'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <GitBranch className="w-4 h-4" />
          <span>Concept Discovery</span>
        </button>
        <button
          type="button"
          onClick={() => setSubMode('scenarios')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'scenarios'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Compass className="w-4 h-4" />
          <span>Dynamic Scenarios</span>
        </button>
        <button
          type="button"
          onClick={() => setSubMode('recommendations')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
            subMode === 'recommendations'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Target className="w-4 h-4" />
          <span>Progress Recommendations</span>
        </button>
      </div>

      {subMode === 'misconceptions' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                AI Misconception Library
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Captures recurring conceptual traps from Explain-My-Answer, safety corrections, and your Quiz Mistake Notebook.
              </p>
            </div>
            {onSyncMistakes && (
              <button
                type="button"
                onClick={onSyncMistakes}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Mistake Notebook</span>
              </button>
            )}
          </div>

          {misconceptions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
              No misconceptions recorded yet. Test answers in Explain-My-Answer or sync your Quiz Mistake Notebook.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {misconceptions.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{m.concept}</span>
                    <span className="tabular-nums text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {m.subject} · {m.occurrencesCount}x
                    </span>
                  </div>
                  <p className="text-rose-700 dark:text-rose-300 font-medium">
                    Trap: {m.misconception}
                  </p>
                  <p className="text-emerald-800 dark:text-emerald-300">
                    Correct Model: {m.correctMentalModel}
                  </p>
                  {onLaunchQuizForTopic && (
                    <button
                      type="button"
                      onClick={() => onLaunchQuizForTopic(m.subject, m.concept)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <span>Drill in Quiz Studio</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subMode === 'relationships' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Focal Concept
              </label>
              <input
                type="text"
                value={focalConcept}
                onChange={(e) => setFocalConcept(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              disabled={loading || !focalConcept.trim()}
              onClick={handleDiscoverRelationships}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Mapping Links...' : 'Discover Relationships'}
            </button>
          </div>

          {relResult && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="space-y-2">
                {relResult.edges.map((e, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                  >
                    <p className="font-bold text-slate-900 dark:text-white">
                      {e.fromConcept} <span className="text-indigo-600 dark:text-indigo-400">[{e.relationshipType}]</span> {e.toConcept}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{e.explanation}</p>
                  </div>
                ))}
              </div>
              {relResult.suggestedStudyOrder.length > 0 && (
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-bold">Suggested Study Order: </span>
                  {relResult.suggestedStudyOrder.join(' -> ')}
                </p>
              )}
              <GroundingSafetyBanner
                grounding={relGrounding}
                featureMode="concept_relationships"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      )}

      {subMode === 'scenarios' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Scenario Topic
              </label>
              <input
                type="text"
                value={scenarioTopic}
                onChange={(e) => setScenarioTopic(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              disabled={loading || !scenarioTopic.trim()}
              onClick={handleGenerateScenario}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {loading ? 'Crafting Challenge...' : 'Generate Scenario'}
            </button>
          </div>

          {scenarioResult && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{scenarioResult.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {scenarioResult.setting} · {scenarioResult.academicLevel}
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-200 mt-1.5 leading-relaxed">
                  {scenarioResult.challengePrompt}
                </p>
              </div>
              <div className="space-y-2">
                {scenarioResult.decisionOptions.map((opt) => {
                  const chosen = selectedScenarioOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedScenarioOption(opt.id)}
                      className={`w-full text-left rounded-lg border p-3 text-xs cursor-pointer transition-colors ${
                        chosen
                          ? opt.isBestPractice
                            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                            : 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-500'
                      }`}
                    >
                      <p className="font-bold text-slate-900 dark:text-white">{opt.action}</p>
                      {chosen && (
                        <p className="mt-1.5 text-slate-700 dark:text-slate-200">
                          {opt.explanation} ({opt.consequencePreview})
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
              <GroundingSafetyBanner
                grounding={scenarioGrounding}
                featureMode="dynamic_scenarios"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      )}

      {subMode === 'recommendations' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                AI Learning Progress Recommendations
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                Current Accuracy: {accuracyPercent}% · {weakTopics.length} priority focus topics
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={handleGenerateRecommendations}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{loading ? 'Analyzing Progress...' : 'Refresh Study Plan'}</span>
            </button>
          </div>

          {recsResult && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-900 dark:text-white">{recsResult.focusTheme}</span>
                <span className="tabular-nums text-indigo-600 dark:text-indigo-400">
                  Readiness: {recsResult.readinessScore}/100
                </span>
              </div>

              <div className="space-y-2.5">
                {recsResult.recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 flex-1 min-w-[200px]">
                      <div className="flex items-center gap-2">
                        <span className="font-bold uppercase text-[11px] text-indigo-600 dark:text-indigo-400">
                          {rec.priority}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-bold text-slate-900 dark:text-white">{rec.title}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{rec.rationale}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {rec.targetSubject} · {rec.targetTopic} · {rec.estimatedMinutes} min
                      </p>
                    </div>

                    {onLaunchQuizForTopic && (
                      <button
                        type="button"
                        onClick={() => onLaunchQuizForTopic(rec.targetSubject, rec.targetTopic)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-indigo-300 dark:border-indigo-700 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer whitespace-nowrap"
                      >
                        <span>Practice Quiz</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <GroundingSafetyBanner
                grounding={recsGrounding}
                featureMode="progress_recommendations"
                onReportSubmit={onReportSafety}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
