import React, { useMemo, useRef, useState } from 'react';
import {
  GitCompare,
  Columns2,
  BookA,
  Plus,
  CheckCircle2,
  RotateCw,
  Trash2,
  Sparkles,
} from 'lucide-react';
import type { StudyWorkspaceState, VocabularyEntry } from '../../types/studyWorkspace';
import {
  addVocabularyEntry,
  saveCompareContrastMatrix,
  updateVocabularyMastery,
} from '../../services/studyWorkspaceEngine';
import { computeSourceComparisonDiff } from '../../utils/documentSanitizerAndParser';
import { soundFx } from '../../utils/audio';

interface SourceCompareAndVocabViewProps {
  workspace: StudyWorkspaceState;
  mode: 'source_compare' | 'compare_contrast' | 'vocabulary';
  onUpdateWorkspace: (next: StudyWorkspaceState) => void;
}

export const SourceCompareAndVocabView: React.FC<SourceCompareAndVocabViewProps> = ({
  workspace,
  mode,
  onUpdateWorkspace,
}) => {
  // Source Comparison Viewer State
  const readableMaterials = useMemo(
    () =>
      workspace.materials.filter(
        (m) => m.type === 'note' || m.type === 'document' || m.type === 'reading_material'
      ),
    [workspace.materials]
  );
  const [sourceAId, setSourceAId] = useState<string>(readableMaterials[0]?.id || '');
  const [sourceBId, setSourceBId] = useState<string>(
    readableMaterials[1]?.id || readableMaterials[0]?.id || ''
  );
  const [syncScroll, setSyncScroll] = useState<boolean>(true);
  const paneARef = useRef<HTMLDivElement>(null);
  const paneBRef = useRef<HTMLDivElement>(null);

  const sourceA = readableMaterials.find((m) => m.id === sourceAId) || readableMaterials[0];
  const sourceB = readableMaterials.find((m) => m.id === sourceBId) || readableMaterials[1] || readableMaterials[0];

  const comparisonDiff = useMemo(() => {
    if (!sourceA || !sourceB) return null;
    return computeSourceComparisonDiff(sourceA.contentMarkdown, sourceB.contentMarkdown);
  }, [sourceA?.contentMarkdown, sourceB?.contentMarkdown]);

  // Compare & Contrast Matrix State
  const [cmpTitle, setCmpTitle] = useState('');
  const [cmpSubject, setCmpSubject] = useState('Biology');
  const [conceptA, setConceptA] = useState('');
  const [conceptB, setConceptB] = useState('');
  const [similaritiesText, setSimilaritiesText] = useState('');
  const [diffAText, setDiffAText] = useState('');
  const [diffBText, setDiffBText] = useState('');
  const [criterionInput, setCriterionInput] = useState('');
  const [valAInput, setValAInput] = useState('');
  const [valBInput, setValBInput] = useState('');
  const [matrixRows, setMatrixRows] = useState<Array<{ id: string; criterion: string; valueA: string; valueB: string }>>([]);
  const [synthesis, setSynthesis] = useState('');

  // Vocabulary Builder State
  const [vocTerm, setVocTerm] = useState('');
  const [vocSubject, setVocSubject] = useState('General Academics');
  const [vocPos, setVocPos] = useState('noun');
  const [vocDef, setVocDef] = useState('');
  const [vocExample, setVocExample] = useState('');
  const [isVocabDrillMode, setIsVocabDrillMode] = useState(false);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillRevealed, setDrillRevealed] = useState(false);

  if (mode === 'source_compare') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <Columns2 className="w-4 h-4" />
                <span>Side-by-Side Source Comparison Viewer</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                Compare Primary Sources, Notes &amp; Editions
              </h2>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={syncScroll}
                onChange={(e) => setSyncScroll(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Synchronized Scroll</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={sourceA?.id || ''}
              onChange={(e) => setSourceAId(e.target.value)}
              aria-label="Source Document A"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            >
              {readableMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  Source A: {m.title}
                </option>
              ))}
            </select>
            <select
              value={sourceB?.id || ''}
              onChange={(e) => setSourceBId(e.target.value)}
              aria-label="Source Document B"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            >
              {readableMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  Source B: {m.title}
                </option>
              ))}
            </select>
          </div>

          {comparisonDiff && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
              <div>
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Lexical Overlap:{' '}
                </span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                  {comparisonDiff.similarityPercent}%
                </span>
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Shared terms:{' '}
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {comparisonDiff.sharedKeywords.slice(0, 8).join(', ') || 'None'}
                </span>
              </div>
            </div>
          )}
        </div>

        {sourceA && sourceB && comparisonDiff && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              ref={paneARef}
              onScroll={() => {
                if (!syncScroll || !paneARef.current || !paneBRef.current) return;
                paneBRef.current.scrollTop = paneARef.current.scrollTop;
              }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 max-h-[460px] overflow-y-auto space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 border-b border-slate-100 dark:border-slate-800 pb-2">
                {sourceA.title} ({sourceA.attribution.author || 'Workspace'})
              </div>
              {comparisonDiff.paragraphsA.map((p, idx) => (
                <p
                  key={idx}
                  className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                    p.status === 'shared'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50'
                      : p.status === 'modified'
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50'
                      : 'bg-slate-50 dark:bg-slate-800/50'
                  }`}
                >
                  {p.text}
                </p>
              ))}
            </div>

            <div
              ref={paneBRef}
              onScroll={() => {
                if (!syncScroll || !paneARef.current || !paneBRef.current) return;
                paneARef.current.scrollTop = paneBRef.current.scrollTop;
              }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 max-h-[460px] overflow-y-auto space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 border-b border-slate-100 dark:border-slate-800 pb-2">
                {sourceB.title} ({sourceB.attribution.author || 'Workspace'})
              </div>
              {comparisonDiff.paragraphsB.map((p, idx) => (
                <p
                  key={idx}
                  className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                    p.status === 'shared'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50'
                      : p.status === 'modified'
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50'
                      : 'bg-slate-50 dark:bg-slate-800/50'
                  }`}
                >
                  {p.text}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'compare_contrast') {
    const handleSaveMatrix = (e: React.FormEvent) => {
      e.preventDefault();
      if (!conceptA.trim() || !conceptB.trim()) return;
      soundFx.playSuccess();
      const res = saveCompareContrastMatrix(workspace, {
        title: cmpTitle.trim() || `${conceptA.trim()} vs ${conceptB.trim()}`,
        subject: cmpSubject.trim() || 'Core Academics',
        conceptA: conceptA.trim(),
        conceptB: conceptB.trim(),
        similarities: similaritiesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        differencesA: diffAText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        differencesB: diffBText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        rows: matrixRows,
        synthesisConclusion: synthesis.trim(),
      });
      onUpdateWorkspace(res.state);
      setCmpTitle('');
      setConceptA('');
      setConceptB('');
      setSimilaritiesText('');
      setDiffAText('');
      setDiffBText('');
      setMatrixRows([]);
      setSynthesis('');
    };

    return (
      <div className="space-y-5">
        <form
          onSubmit={handleSaveMatrix}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
        >
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-semibold">
            <GitCompare className="w-4 h-4" />
            <span>Compare &amp; Contrast Matrix Workspace</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={cmpTitle}
              onChange={(e) => setCmpTitle(e.target.value)}
              placeholder="Comparison title (e.g., Mitosis vs Meiosis)..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
            />
            <input
              type="text"
              value={conceptA}
              onChange={(e) => setConceptA(e.target.value)}
              placeholder="Concept A..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              required
            />
            <input
              type="text"
              value={conceptB}
              onChange={(e) => setConceptB(e.target.value)}
              placeholder="Concept B..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <textarea
              rows={3}
              value={diffAText}
              onChange={(e) => setDiffAText(e.target.value)}
              placeholder="Unique to Concept A (one point per line)..."
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <textarea
              rows={3}
              value={similaritiesText}
              onChange={(e) => setSimilaritiesText(e.target.value)}
              placeholder="Shared Similarities (one point per line)..."
              className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20"
            />
            <textarea
              rows={3}
              value={diffBText}
              onChange={(e) => setDiffBText(e.target.value)}
              placeholder="Unique to Concept B (one point per line)..."
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <input
              type="text"
              value={criterionInput}
              onChange={(e) => setCriterionInput(e.target.value)}
              placeholder="Criterion (e.g., Output)"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              value={valAInput}
              onChange={(e) => setValAInput(e.target.value)}
              placeholder="Value A"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              value={valBInput}
              onChange={(e) => setValBInput(e.target.value)}
              placeholder="Value B"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={() => {
                if (!criterionInput.trim()) return;
                setMatrixRows((r) => [
                  ...r,
                  {
                    id: `r_${Date.now()}`,
                    criterion: criterionInput.trim(),
                    valueA: valAInput.trim(),
                    valueB: valBInput.trim(),
                  },
                ]);
                setCriterionInput('');
                setValAInput('');
                setValBInput('');
              }}
              className="px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400 font-semibold cursor-pointer"
            >
              + Criterion Row ({matrixRows.length})
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={synthesis}
              onChange={(e) => setSynthesis(e.target.value)}
              placeholder="Synthesis takeaway..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
            >
              Save Comparison Matrix
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workspace.comparisons.map((cmp) => (
            <div
              key={cmp.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">{cmp.title}</h3>
                <span className="text-slate-400">{cmp.subject}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="font-bold text-indigo-600 dark:text-indigo-400 mb-1">
                    {cmp.conceptA}
                  </div>
                  <ul className="space-y-1 list-disc pl-4">
                    {cmp.differencesA.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300 mb-1">Shared</div>
                  <ul className="space-y-1 list-disc pl-4">
                    {cmp.similarities.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <div className="font-bold text-violet-600 dark:text-violet-400 mb-1">
                    {cmp.conceptB}
                  </div>
                  <ul className="space-y-1 list-disc pl-4">
                    {cmp.differencesB.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              </div>
              {cmp.synthesisConclusion && (
                <p className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <strong>Synthesis:</strong> {cmp.synthesisConclusion}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Vocabulary Builder Mode
  const activeCard = workspace.vocabulary[drillIdx % Math.max(1, workspace.vocabulary.length)];

  const handleAddVocab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vocTerm.trim() || !vocDef.trim()) return;
    soundFx.playSuccess();
    const res = addVocabularyEntry(workspace, {
      term: vocTerm.trim(),
      subject: vocSubject.trim() || 'General',
      partOfSpeech: vocPos.trim() || 'noun',
      definition: vocDef.trim(),
      exampleSentence: vocExample.trim() || `Used when studying ${vocSubject}.`,
    });
    onUpdateWorkspace(res.state);
    setVocTerm('');
    setVocDef('');
    setVocExample('');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <BookA className="w-4 h-4" />
              <span>Vocabulary Builder &amp; Terminology Vault</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              Academic Glossary &amp; Recall Drill ({workspace.vocabulary.length} Terms)
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsVocabDrillMode((p) => !p);
              setDrillRevealed(false);
            }}
            disabled={workspace.vocabulary.length === 0}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>{isVocabDrillMode ? 'Exit Recall Drill' : 'Start Vocabulary Drill'}</span>
          </button>
        </div>

        {!isVocabDrillMode && (
          <form
            onSubmit={handleAddVocab}
            className="grid grid-cols-1 md:grid-cols-4 gap-2.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs"
          >
            <input
              type="text"
              value={vocTerm}
              onChange={(e) => setVocTerm(e.target.value)}
              placeholder="Term (e.g., Osmosis)..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
              required
            />
            <input
              type="text"
              value={vocSubject}
              onChange={(e) => setVocSubject(e.target.value)}
              placeholder="Subject..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <input
              type="text"
              value={vocPos}
              onChange={(e) => setVocPos(e.target.value)}
              placeholder="Part of speech / unit..."
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              + Add Term
            </button>
            <input
              type="text"
              value={vocDef}
              onChange={(e) => setVocDef(e.target.value)}
              placeholder="Clear academic definition..."
              className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              required
            />
            <input
              type="text"
              value={vocExample}
              onChange={(e) => setVocExample(e.target.value)}
              placeholder="Example sentence in context..."
              className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </form>
        )}
      </div>

      {isVocabDrillMode && activeCard ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-5 max-w-2xl mx-auto">
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            {activeCard.subject} · {activeCard.partOfSpeech}
          </div>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{activeCard.term}</h3>
          {drillRevealed ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeCard.definition}
              </p>
              <p className="text-xs italic text-slate-500">“{activeCard.exampleSentence}”</p>
              <div className="flex items-center justify-center gap-2 pt-2">
                {(['learning', 'familiar', 'mastered'] as VocabularyEntry['masteryLevel'][]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      onUpdateWorkspace(updateVocabularyMastery(workspace, activeCard.id, lvl));
                      setDrillRevealed(false);
                      setDrillIdx((i) => i + 1);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 text-xs font-semibold capitalize cursor-pointer"
                  >
                    Mark {lvl}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDrillRevealed(true)}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
            >
              Reveal Definition
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {workspace.vocabulary.map((v) => (
            <div
              key={v.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  {v.subject} · {v.partOfSpeech}
                </span>
                <span className="capitalize font-semibold text-slate-500">{v.masteryLevel}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{v.term}</h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{v.definition}</p>
              <p className="text-[11px] italic text-slate-400">“{v.exampleSentence}”</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
