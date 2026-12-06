import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  Bookmark,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Download,
  FileText,
  Plus,
  Quote,
  Trash2,
} from 'lucide-react';
import type {
  BibliographyEntry,
  CitationSourceKind,
  CitationStyle,
  DeepLearningWorkspaceState,
} from '../../types/deepLearning';
import {
  RESEARCH_ARTICLES,
  deduplicateBibliography,
  exportBibliographyToBibTeX,
  exportBibliographyToRIS,
  formatCitation,
} from '../../services/deepLearningEngines';
import {
  addOrUpdateBibliographyEntry,
  deleteBibliographyEntry,
  saveDeepLearningState,
  saveDictatedOrResearchNoteToWorkspace,
} from '../../services/deepLearningPersistence';
import { soundFx } from '../../utils/audio';

interface ResearchAndCitationStudioProps {
  deepState: DeepLearningWorkspaceState;
  onUpdateState: (next: DeepLearningWorkspaceState) => void;
}

export const ResearchAndCitationStudio: React.FC<ResearchAndCitationStudioProps> = ({
  deepState,
  onUpdateState,
}) => {
  const [selectedArticleId, setSelectedArticleId] = useState<string>(RESEARCH_ARTICLES[0].id);
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('APA7');
  const [bibSearch, setBibSearch] = useState<string>('');
  const [selectedBibId, setSelectedBibId] = useState<string>(
    deepState.bibliography[0]?.id || ''
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportOutput, setExportOutput] = useState<string | null>(null);

  // Research note synthesis composer
  const [noteQuote, setNoteQuote] = useState<string>('');
  const [noteCommentary, setNoteCommentary] = useState<string>('');
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);
  const [splitEvidenceMode, setSplitEvidenceMode] = useState<boolean>(false);

  // New Bibliography Entry Form
  const [newKind, setNewKind] = useState<CitationSourceKind>('journal');
  const [newAuthors, setNewAuthors] = useState<string>('');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newYear, setNewYear] = useState<string>('2025');
  const [newContainer, setNewContainer] = useState<string>('');
  const [newDoi, setNewDoi] = useState<string>('');
  const [newUrl, setNewUrl] = useState<string>('');

  const activeArticle = useMemo(
    () => RESEARCH_ARTICLES.find((a) => a.id === selectedArticleId) || RESEARCH_ARTICLES[0],
    [selectedArticleId]
  );

  const filteredBib = useMemo(() => {
    const q = bibSearch.trim().toLowerCase();
    if (!q) return deepState.bibliography;
    return deepState.bibliography.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.authors.some((a) => a.toLowerCase().includes(q)) ||
        b.containerOrPublisher.toLowerCase().includes(q) ||
        b.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [deepState.bibliography, bibSearch]);

  const activeBibEntry: BibliographyEntry | undefined = useMemo(
    () =>
      deepState.bibliography.find((b) => b.id === selectedBibId) || deepState.bibliography[0],
    [deepState.bibliography, selectedBibId]
  );

  const formattedCitation = useMemo(() => {
    if (!activeBibEntry) return null;
    return formatCitation(activeBibEntry, citationStyle);
  }, [activeBibEntry, citationStyle]);

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleAnswerCheckpoint = (questionId: string, selectedIndex: number, correctIndex: number) => {
    soundFx.playClick();
    onUpdateState(
      saveDeepLearningState({
        ...deepState,
        completedCheckpoints: {
          ...deepState.completedCheckpoints,
          [questionId]: {
            selectedIndex,
            isCorrect: selectedIndex === correctIndex,
            answeredAt: new Date().toISOString(),
          },
        },
      })
    );
  };

  const pinnedKeys = deepState.pinnedParagraphKeys || [];
  const readKeys = deepState.readSectionKeys || [];

  const togglePinSection = (secKey: string) => {
    soundFx.playClick();
    const nextPinned = pinnedKeys.includes(secKey)
      ? pinnedKeys.filter((k) => k !== secKey)
      : [secKey, ...pinnedKeys].slice(0, 40);
    onUpdateState(saveDeepLearningState({ ...deepState, pinnedParagraphKeys: nextPinned }));
  };

  const toggleReadSection = (secKey: string) => {
    soundFx.playClick();
    const nextRead = readKeys.includes(secKey)
      ? readKeys.filter((k) => k !== secKey)
      : [...readKeys, secKey];
    onUpdateState(saveDeepLearningState({ ...deepState, readSectionKeys: nextRead }));
  };

  const articleReadCount = activeArticle.sections.filter((_, idx) =>
    readKeys.includes(`${activeArticle.id}::${idx}`)
  ).length;
  const articleReadPct = Math.round(
    (articleReadCount / Math.max(1, activeArticle.sections.length)) * 100
  );

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newAuthors.trim()) return;
    soundFx.playClick();
    const { state, entry } = addOrUpdateBibliographyEntry(deepState, {
      kind: newKind,
      authors: newAuthors
        .split(';')
        .map((a) => a.trim())
        .filter(Boolean),
      title: newTitle.trim(),
      year: newYear.trim() || '2025',
      containerOrPublisher: newContainer.trim() || 'Academic Press',
      doi: newDoi.trim() || undefined,
      url: newUrl.trim() || undefined,
      tags: ['research'],
    });
    onUpdateState(state);
    setSelectedBibId(entry.id);
    setNewAuthors('');
    setNewTitle('');
    setNewContainer('');
    setNewDoi('');
    setNewUrl('');
  };

  const handleSaveResearchSynthesis = () => {
    if (!noteCommentary.trim() && !noteQuote.trim()) return;
    soundFx.playClick();
    const refIds = activeArticle.sourceRefIds;
    const refLines = refIds
      .map((id) => deepState.bibliography.find((b) => b.id === id))
      .filter((b): b is BibliographyEntry => Boolean(b))
      .map((b) => `- ${formatCitation(b, citationStyle).reference}`)
      .join('\n');

    const md = [
      `# Research Notes: ${activeArticle.title}`,
      noteQuote.trim() ? `> "${noteQuote.trim()}"` : '',
      noteCommentary.trim(),
      refLines ? `## References (${citationStyle})\n${refLines}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const saved = saveDictatedOrResearchNoteToWorkspace({
      title: `Research Note: ${activeArticle.title.slice(0, 60)}`,
      subject: activeArticle.discipline,
      markdownBody: md,
      tags: ['research-reading', citationStyle.toLowerCase()],
      citationText: refLines || activeArticle.authorsLabel,
    });
    onUpdateState(
      saveDeepLearningState({
        ...deepState,
        savedResearchNotes: [
          {
            id: `rn_${Date.now()}`,
            articleId: activeArticle.id,
            quote: noteQuote.trim(),
            commentary: noteCommentary.trim(),
            citationIds: refIds,
            createdAt: new Date().toISOString(),
          },
          ...deepState.savedResearchNotes,
        ].slice(0, 40),
      })
    );
    setWorkspaceNotice(`Saved attributed research synthesis "${saved.title}" to Study Workspace.`);
    setNoteQuote('');
    setNoteCommentary('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
      {/* LEFT: Research Reading Workspace & Interactive Reading Questions */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-600" />
              <span>Research Reading Workspace</span>
            </h3>
            <div className="flex gap-1.5 flex-wrap items-center">
              <button
                type="button"
                onClick={() => setSplitEvidenceMode((m) => !m)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold border cursor-pointer flex items-center gap-1 ${
                  splitEvidenceMode
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>{splitEvidenceMode ? 'Standard View' : 'Split Evidence Reader'}</span>
              </button>
              {RESEARCH_ARTICLES.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedArticleId(art.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                    art.id === activeArticle.id
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {art.discipline}
                </button>
              ))}
            </div>
          </div>

          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 space-y-2">
            <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
              {activeArticle.title}
            </h4>
            <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
              <span>
                {activeArticle.authorsLabel} · {activeArticle.year}
              </span>
              <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400 font-semibold">
                Reading Completion: {articleReadCount}/{activeArticle.sections.length} ({articleReadPct}%)
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-teal-600 transition-all"
                style={{ width: `${articleReadPct}%` }}
              />
            </div>
          </div>

          {/* Reading Sections + Anchored Reading Questions */}
          <div className={splitEvidenceMode ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-4'}>
            {activeArticle.sections.map((sec, secIdx) => {
              const secKey = `${activeArticle.id}::${secIdx}`;
              const isPinned = pinnedKeys.includes(secKey);
              const isRead = readKeys.includes(secKey);
              const sectionQuestions = activeArticle.checkpoints.filter(
                (q) => q.sectionIndex === secIdx
              );
              const verifiedRefsCount = sec.citationKeys.filter((cid) =>
                deepState.bibliography.some((b) => b.id === cid)
              ).length;
              return (
                <div key={sec.heading} className="space-y-3">
                  <div
                    className={`p-4 rounded-xl border space-y-2 ${
                      isPinned
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {sec.heading}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePinSection(secKey)}
                          className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer flex items-center gap-1 ${
                            isPinned
                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                              : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Bookmark className="w-3 h-3" />
                          <span>{isPinned ? 'Pinned' : 'Pin'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleReadSection(secKey)}
                          className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer flex items-center gap-1 ${
                            isRead
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          <span>{isRead ? 'Read' : 'Mark Read'}</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-[13px]">
                      {sec.body}
                    </p>
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Source Verification: {verifiedRefsCount}/{sec.citationKeys.length} primary references linked in bibliography
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {sec.citationKeys.map((cid) => {
                        const bib = deepState.bibliography.find((b) => b.id === cid);
                        if (!bib) return null;
                        const cited = formatCitation(bib, citationStyle).inText;
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => {
                              setSelectedBibId(bib.id);
                              setNoteQuote(sec.body.slice(0, 140) + '...');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-teal-700 dark:text-teal-300 hover:border-teal-500 cursor-pointer"
                          >
                            {cited} · Inspect Source
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Embedded Interactive Reading Checkpoints */}
                  {sectionQuestions.map((q) => {
                    const recorded = deepState.completedCheckpoints[q.id];
                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-teal-950/20 space-y-2.5"
                      >
                        <div className="font-bold text-teal-800 dark:text-teal-300">
                          Interactive Reading Checkpoint
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white">{q.prompt}</div>
                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => {
                            const isPicked = recorded?.selectedIndex === optIdx;
                            const isRight = optIdx === q.correctIndex;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => handleAnswerCheckpoint(q.id, optIdx, q.correctIndex)}
                                className={`w-full text-left p-2.5 rounded-lg border cursor-pointer transition-colors ${
                                  recorded
                                    ? isRight
                                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 font-semibold'
                                      : isPicked
                                        ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40'
                                        : 'border-slate-200 dark:border-slate-800 opacity-75'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-teal-500'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {recorded && (
                          <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1">
                            <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{recorded.isCorrect ? 'Verified Understanding' : 'Review Evidence'}</span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-300">{q.explanation}</p>
                            <p className="text-[11px] italic text-slate-500">
                              Source anchor: "{q.evidenceQuote}"
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Evidence Synthesis Composer */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Quote className="w-3.5 h-3.5 text-teal-600" />
              <span>Evidence Note &amp; Attribution Saver</span>
            </div>
            <input
              type="text"
              value={noteQuote}
              onChange={(e) => setNoteQuote(e.target.value)}
              placeholder="Optional excerpt / primary quote..."
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <textarea
              rows={2}
              value={noteCommentary}
              onChange={(e) => setNoteCommentary(e.target.value)}
              placeholder="Synthesize findings with automatic bibliography attribution..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={handleSaveResearchSynthesis}
              disabled={!noteCommentary.trim() && !noteQuote.trim()}
              className="px-3.5 py-2 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-40"
            >
              Save Attributed Note to Study Workspace
            </button>
            {workspaceNotice && (
              <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                {workspaceNotice}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT: Citation Generator & Bibliography Manager */}
      <div className="lg:col-span-5 space-y-4">
        {/* Citation Generator */}
        <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Citation Generator
            </h3>
            <select
              value={citationStyle}
              onChange={(e) => setCitationStyle(e.target.value as CitationStyle)}
              aria-label="Citation formatting style"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
            >
              <option value="APA7">APA 7th</option>
              <option value="MLA9">MLA 9th</option>
              <option value="Chicago">Chicago</option>
              <option value="Harvard">Harvard</option>
              <option value="IEEE">IEEE</option>
            </select>
          </div>

          {formattedCitation && (
            <div className="space-y-2.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>In-Text Citation</span>
                  <button
                    type="button"
                    onClick={() => copyText(formattedCitation.inText, 'inText')}
                    className="text-teal-600 cursor-pointer flex items-center gap-1"
                  >
                    {copiedKey === 'inText' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'inText' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="font-mono text-slate-900 dark:text-white">{formattedCitation.inText}</div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>Full Bibliography Entry ({citationStyle})</span>
                  <button
                    type="button"
                    onClick={() => copyText(formattedCitation.reference, 'ref')}
                    className="text-teal-600 cursor-pointer flex items-center gap-1"
                  >
                    {copiedKey === 'ref' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'ref' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="text-slate-800 dark:text-slate-200 leading-relaxed select-all">
                  {formattedCitation.reference}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bibliography Manager */}
        <div className="rounded-2xl p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookMarked className="w-4 h-4 text-teal-600" />
              <span>Bibliography Manager ({deepState.bibliography.length})</span>
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExportOutput(exportBibliographyToBibTeX(deepState.bibliography))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                <span>BibTeX</span>
              </button>
              <button
                type="button"
                onClick={() => setExportOutput(exportBibliographyToRIS(deepState.bibliography))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                <span>RIS</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const deduped = deduplicateBibliography(deepState.bibliography);
                  onUpdateState(saveDeepLearningState({ ...deepState, bibliography: deduped.unique }));
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Deduplicate
              </button>
            </div>
          </div>

          <input
            type="search"
            value={bibSearch}
            onChange={(e) => setBibSearch(e.target.value)}
            placeholder="Filter references by author, title, or tag..."
            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />

          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {filteredBib.map((entry) => (
              <div
                key={entry.id}
                className={`p-2.5 rounded-xl border flex items-start justify-between gap-2 ${
                  selectedBibId === entry.id
                    ? 'border-teal-500 bg-teal-50/60 dark:bg-teal-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedBibId(entry.id)}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="font-bold text-slate-900 dark:text-white truncate">{entry.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {entry.authors.join(', ')} ({entry.year}) · {entry.containerOrPublisher}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateState(deleteBibliographyEntry(deepState, entry.id))}
                  aria-label={`Delete ${entry.title}`}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {exportOutput && (
            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Exported Reference Bundle</span>
                <button
                  type="button"
                  onClick={() => setExportOutput(null)}
                  className="text-slate-500 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <textarea
                readOnly
                rows={4}
                value={exportOutput}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-[11px]"
              />
            </div>
          )}

          {/* Add New Reference Form */}
          <form
            onSubmit={handleAddSource}
            className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2"
          >
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
              <Plus className="w-3.5 h-3.5 text-teal-600" />
              <span>Add Source to Bibliography</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as CitationSourceKind)}
                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="journal">Journal Article</option>
                <option value="book">Book</option>
                <option value="website">Website</option>
                <option value="conference">Conference Paper</option>
              </select>
              <input
                type="text"
                value={newYear}
                onChange={(e) => setNewYear(e.target.value)}
                placeholder="Year"
                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <input
              type="text"
              value={newAuthors}
              onChange={(e) => setNewAuthors(e.target.value)}
              placeholder="Authors separated by ';' (e.g. Jane Doe; John Smith)"
              required
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Source title"
              required
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newContainer}
                onChange={(e) => setNewContainer(e.target.value)}
                placeholder="Journal / Publisher"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                type="text"
                value={newDoi}
                onChange={(e) => setNewDoi(e.target.value)}
                placeholder="DOI (e.g. 10.1038/...)"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="Public HTTPS URL (optional)"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
            >
              Add Source &amp; Generate Citations
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
