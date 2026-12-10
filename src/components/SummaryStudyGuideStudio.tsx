import React, { useState } from 'react';
import {
  BookOpen,
  Sparkles,
  FileText,
  Zap,
  Download,
  Printer,
  CheckCircle2,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Play,
  Copy,
  Check,
  Clock,
  Layers,
  Award,
} from 'lucide-react';
import { soundFx } from '../utils/audio';
import { apiFetch } from '../lib/apiClient';
import { MathText } from './ui/MathText';
import { formatMathToPlainUnicode } from '../utils/mathNotation';
import { FriendlyErrorAlert } from './ui/FriendlyErrorAlert';

interface SummaryStudyGuideStudioProps {
  onGenerateQuizFromTopic?: (topic: string) => void;
  onAwardXp?: (xp: number, reason: string) => void;
}

interface GeneratedGuide {
  title: string;
  subtitle: string;
  readingTimeMinutes: number;
  executiveOverview: string;
  keyPillars: Array<{
    heading: string;
    summary: string;
    bulletPoints: string[];
    examTip: string;
  }>;
  keyTermsGlossary: Array<{
    term: string;
    definition: string;
  }>;
  formulaOrRuleBox: string[];
  selfCheckQuestions: Array<{
    question: string;
    answer: string;
  }>;
}

export const SummaryStudyGuideStudio: React.FC<SummaryStudyGuideStudioProps> = ({
  onGenerateQuizFromTopic,
  onAwardXp,
}) => {
  const [topicOrMaterial, setTopicOrMaterial] = useState('');
  const [mode, setMode] = useState<'executive_summary' | 'comprehensive_study_guide' | 'exam_cram_sheet'>(
    'comprehensive_study_guide'
  );
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Master'>('Intermediate');
  const [loading, setLoading] = useState(false);
  const [guide, setGuide] = useState<GeneratedGuide | null>(null);
  const [revealedCheckIdx, setRevealedCheckIdx] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [themeStyle, setThemeStyle] = useState<'editorial' | 'midnight' | 'emerald'>('editorial');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const samplePresets = [
    'Cellular Respiration, Glycolysis, Krebs Cycle & ATP Synthase',
    'Calculus: Derivatives, Chain Rule, and Optimization Problems',
    'World War II: European & Pacific Theaters and Geopolitical Impact',
    'Data Structures: Binary Search Trees, Hash Tables & Graph Traversal',
  ];

  const handleGenerate = async (customTopic?: string) => {
    const input = (customTopic ?? topicOrMaterial).trim();
    if (!input) return;

    setLoading(true);
    setErrorMsg(null);
    soundFx.playClick();

    try {
      const res = await apiFetch('/api/summary-study-guide', {
        method: 'POST',
        body: JSON.stringify({
          topicOrMaterial: input.slice(0, 5000),
          mode,
          difficulty,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.guide) {
        throw new Error(data.error || 'Could not generate your study guide right now.');
      }
      setGuide(data.guide);
      setRevealedCheckIdx({});
      soundFx.playSuccess();
      if (onAwardXp) onAwardXp(35, 'Generated AI Study Guide & Summary');
    } catch (err: unknown) {
      soundFx.playIncorrect();
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate study guide right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTxt = () => {
    if (!guide) return;
    const fmt = (s: string) => formatMathToPlainUnicode(s || '');
    const lines: string[] = [
      `====================================================================`,
      `${fmt(guide.title).toUpperCase()}`,
      `${fmt(guide.subtitle)}`,
      `====================================================================`,
      ``,
      `EXECUTIVE OVERVIEW:`,
      fmt(guide.executiveOverview),
      ``,
      `KEY PILLARS & CONCEPTUAL BREAKDOWN:`,
      ...guide.keyPillars.flatMap((p) => [
        `\n--- ${fmt(p.heading)} ---`,
        fmt(p.summary),
        ...p.bulletPoints.map((b) => `  • ${fmt(b)}`),
        `  [EXAM TIP]: ${fmt(p.examTip)}`,
      ]),
      ``,
      `ESSENTIAL RULES & FORMULAS:`,
      ...guide.formulaOrRuleBox.map((r) => `  * ${fmt(r)}`),
      ``,
      `KEY TERMS GLOSSARY:`,
      ...guide.keyTermsGlossary.map((g) => `  • ${fmt(g.term)}: ${fmt(g.definition)}`),
      ``,
      `ACTIVE RECALL SELF-CHECK:`,
      ...guide.selfCheckQuestions.flatMap((q, i) => [
        `  Q${i + 1}: ${fmt(q.question)}`,
        `  A${i + 1}: ${fmt(q.answer)}`,
      ]),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${guide.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_study_guide.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = () => {
    if (!guide) return;
    const fmt = (s: string) => formatMathToPlainUnicode(s || '');
    const md = `# ${fmt(guide.title)}\n_${fmt(guide.subtitle)}_\n\n## Executive Summary\n${fmt(guide.executiveOverview)}\n\n${guide.keyPillars
      .map(
        (p) =>
          `### ${fmt(p.heading)}\n${fmt(p.summary)}\n${p.bulletPoints.map((b) => `- ${fmt(b)}`).join('\n')}\n> **Exam Tip:** ${fmt(p.examTip)}`
      )
      .join('\n\n')}`;
    navigator.clipboard?.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Studio Header Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Summary &amp; Study Guide Studio</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Executive Summaries &amp; Master Study Guides
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Paste up to 5,000 characters of lecture notes, textbook chapters, or any academic topic to synthesize a structured, exam-ready visual study guide.
            </p>
          </div>

          {/* Mode Selector */}
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shrink-0">
            {[
              { id: 'executive_summary', label: 'Executive Summary', icon: FileText },
              { id: 'comprehensive_study_guide', label: 'Master Study Guide', icon: BookOpen },
              { id: 'exam_cram_sheet', label: 'Exam Cram Sheet', icon: Zap },
            ].map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id as any)}
                  className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs border border-slate-200 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Input Box */}
        <div className="mt-5 space-y-3">
          <div className="relative">
            <textarea
              value={topicOrMaterial}
              onChange={(e) => setTopicOrMaterial(e.target.value.slice(0, 5000))}
              rows={4}
              placeholder="Enter any topic, syllabus, or paste lecture notes (up to 5,000 characters)... Press Ctrl + Enter to generate, or Enter for a new line."
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 resize-y"
            />
            <div className="absolute bottom-3 right-3 text-[11px] font-mono tabular-nums text-slate-400">
              {topicOrMaterial.length} / 5000 chars
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Quick Presets:</span>
              {samplePresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTopicOrMaterial(preset);
                    handleGenerate(preset);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                >
                  {preset.split(':')[0]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as any)}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="Beginner">Beginner Depth</option>
                <option value="Intermediate">Intermediate Depth</option>
                <option value="Master">Master / AP Depth</option>
              </select>

              <button
                type="button"
                onClick={() => handleGenerate()}
                disabled={loading || !topicOrMaterial.trim()}
                className="px-5 py-2 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>{loading ? 'Synthesizing Guide...' : 'Generate Study Guide'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <FriendlyErrorAlert
          error={errorMsg}
          contextLabel="Study guide generation"
          isRetrying={loading}
          onRetry={() => void handleGenerate()}
          onDismiss={() => setErrorMsg(null)}
        />
      )}

      {/* Rendered Study Guide Canvas */}
      {guide && (
        <div
          className={`rounded-2xl border p-6 sm:p-8 transition-colors space-y-6 ${
            themeStyle === 'midnight'
              ? 'bg-slate-950 border-slate-800 text-slate-100'
              : themeStyle === 'emerald'
              ? 'bg-emerald-950/95 border-emerald-800/70 text-emerald-50'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
          }`}
        >
          {/* Top Action & Theme Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                <Clock className="w-3.5 h-3.5" />
                <span>{guide.readingTimeMinutes} min read</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Award className="w-3.5 h-3.5" />
                <span>{difficulty} Rigor</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['editorial', 'midnight', 'emerald'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setThemeStyle(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize border cursor-pointer ${
                    themeStyle === t
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-slate-300 dark:border-slate-700 opacity-75'
                  }`}
                >
                  {t} UI
                </button>
              ))}

              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-indigo-400"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied MD' : 'Copy Markdown'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadTxt}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-indigo-400"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download TXT</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-indigo-400"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>

              {onGenerateQuizFromTopic && (
                <button
                  type="button"
                  onClick={() => onGenerateQuizFromTopic(guide.title)}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Practice Quiz on This</span>
                </button>
              )}
            </div>
          </div>

          {/* Title & Executive Overview */}
          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight"><MathText text={guide.title} /></h1>
            <p className="text-sm opacity-75 font-medium"><MathText text={guide.subtitle} /></p>
            <div className="p-5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-1.5">
              <div className="text-xs font-black uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                <Layers className="w-4 h-4" />
                <span>Executive Synopsis</span>
              </div>
              <p className="text-sm leading-relaxed"><MathText text={guide.executiveOverview} /></p>
            </div>
          </div>

          {/* Key Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {guide.keyPillars.map((pillar, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <h3 className="text-base font-black text-indigo-600 dark:text-indigo-400">
                    <MathText text={pillar.heading} />
                  </h3>
                  <p className="text-xs leading-relaxed opacity-85"><MathText text={pillar.summary} /></p>
                  <ul className="space-y-1.5 pt-1">
                    {pillar.bulletPoints.map((bp, bIdx) => (
                      <li key={bIdx} className="text-xs flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span><MathText text={bp} /></span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px]">
                  <span className="font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block mb-0.5">
                    High-Yield Exam Tip
                  </span>
                  <span className="opacity-90"><MathText text={pillar.examTip} /></span>
                </div>
              </div>
            ))}
          </div>

          {/* Formula / Rule Box + Glossary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 p-5 rounded-2xl border border-purple-500/30 bg-purple-500/5 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                Governing Rules, Axioms & Formulas
              </h3>
              <div className="space-y-2">
                {guide.formulaOrRuleBox.map((rule, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-white/60 dark:bg-slate-900/80 border border-purple-500/20 text-xs sm:text-sm leading-relaxed"
                  >
                    <MathText text={rule} />
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Essential Terminology Glossary
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {guide.keyTermsGlossary.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="font-black text-xs text-indigo-600 dark:text-indigo-400">
                      <MathText text={item.term} />
                    </div>
                    <div className="text-xs opacity-80 mt-0.5 leading-relaxed"><MathText text={item.definition} /></div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Active Recall Self-Check Questions */}
          <div className="space-y-3 pt-2">
            <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-indigo-500" />
              <span>Active Recall Self-Check (Click to Reveal Model Answers)</span>
            </h3>
            <div className="space-y-2">
              {guide.selfCheckQuestions.map((sc, idx) => {
                const open = Boolean(revealedCheckIdx[idx]);
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedCheckIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="w-full p-4 text-left flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/60 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <span className="text-xs sm:text-sm font-bold">
                        Q{idx + 1}. <MathText text={sc.question} />
                      </span>
                      {open ? (
                        <ChevronUp className="w-4 h-4 shrink-0 opacity-60" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0 opacity-60" />
                      )}
                    </button>
                    {open && (
                      <div className="p-4 bg-emerald-500/10 border-t border-emerald-500/20 text-xs sm:text-sm text-emerald-950 dark:text-emerald-100">
                        <strong className="font-black text-emerald-600 dark:text-emerald-400">
                          Verified Model Answer:{' '}
                        </strong>
                        <MathText text={sc.answer} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
