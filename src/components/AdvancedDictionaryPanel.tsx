import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Search,
  Volume2,
  Bookmark,
  BookmarkCheck,
  Sparkles,
  History,
  Palette,
  X,
  AlertCircle,
  Loader2,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { soundFx } from '../utils/audio';
import { speechEngine } from '../utils/speech';
import type { CalculatorSkin } from './AdvancedCalculatorPanel';

export interface AcademicDictionarySense {
  partOfSpeech: string;
  domain?: string;
  definition: string;
  simpleDefinition?: string;
  example?: string;
}

export interface AcademicDictionaryEntry {
  word: string;
  phonetic?: string;
  syllables?: string;
  subjectTag: string;
  senses: AcademicDictionarySense[];
  synonyms: string[];
  antonyms: string[];
  relatedConcepts: string[];
  collocations: string[];
  wordForms: string[];
  etymology?: string;
  examTip?: string;
  source?: string;
}

const WORDBOOK_STORAGE_KEY = 'quizme_dictionary_wordbook_v1';
const RECENT_STORAGE_KEY = 'quizme_dictionary_recent_v1';

const SUBJECT_CONTEXTS = [
  'General',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'Economics',
  'History & Literature',
] as const;

export const OFFLINE_ACADEMIC_LEXICON: Record<string, AcademicDictionaryEntry> = {
  mitosis: {
    word: 'Mitosis',
    phonetic: '/maɪˈtoʊsɪs/',
    syllables: 'mi·to·sis',
    subjectTag: 'Biology',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Cell Biology',
        definition:
          'A process of nuclear division in eukaryotic cells that produces two genetically identical diploid daughter nuclei across prophase, metaphase, anaphase, and telophase.',
        simpleDefinition:
          'How one body cell splits into two exact genetic copies for growth and tissue repair.',
        example: 'Somatic skin cells divide by mitosis to heal a cut.',
      },
    ],
    synonyms: ['nuclear division', 'karyokinesis'],
    antonyms: ['meiosis (reduction division)'],
    relatedConcepts: ['cytokinesis', 'chromosome', 'homeostasis', 'interphase'],
    collocations: ['undergo mitosis', 'mitotic spindle', 'somatic mitosis'],
    wordForms: ['mitotic (adj)', 'mitotically (adv)'],
    etymology: 'Greek mitos ("warp thread"), coined by Walther Flemming (1882) for thread-like chromatin.',
    examTip: 'Remember PMAT; unlike meiosis, mitosis preserves diploid chromosome count (2n -> 2n).',
    source: 'offline_lexicon',
  },
  derivative: {
    word: 'Derivative',
    phonetic: '/dɪˈrɪvətɪv/',
    syllables: 'de·riv·a·tive',
    subjectTag: 'Mathematics',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Calculus',
        definition:
          'The instantaneous rate of change of a function f(x) with respect to its independent variable, defined as lim(h->0) [f(x+h) - f(x)] / h.',
        simpleDefinition: 'The exact slope or speed of a curve at one specific point.',
        example: 'The derivative of f(x) = x³ with respect to x is 3x².',
      },
    ],
    synonyms: ['instantaneous rate', 'differential coefficient', 'gradient'],
    antonyms: ['antiderivative', 'integral'],
    relatedConcepts: ['integral', 'limit', 'tangent line', 'chain rule'],
    collocations: ['first derivative', 'partial derivative', 'differentiable function'],
    wordForms: ['derive (v)', 'differentiate (v)', 'differentiable (adj)'],
    etymology: 'Latin derivativus, from derivare ("to draw off a stream").',
    examTip: 'Check units: if y is meters and x is seconds, dy/dx has units of m/s (velocity).',
    source: 'offline_lexicon',
  },
  entropy: {
    word: 'Entropy',
    phonetic: '/ˈɛntrəpi/',
    syllables: 'en·tro·py',
    subjectTag: 'Physics',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Thermodynamics',
        definition:
          'A state function quantifying the number of accessible microstates (S = k_B ln W) and the thermal energy per kelvin unavailable for mechanical work.',
        simpleDefinition:
          'A measure of energy dispersal and molecular disorder inside a physical system.',
        example: 'When ice melts into liquid water, the entropy of the water molecules increases.',
      },
    ],
    synonyms: ['disorder', 'energy dispersal', 'randomness'],
    antonyms: ['order', 'negentropy'],
    relatedConcepts: ['enthalpy', 'thermodynamics', 'Gibbs free energy'],
    collocations: ['entropy change ΔS', 'molar entropy', 'second law of thermodynamics'],
    wordForms: ['entropic (adj)'],
    etymology: 'Coined by Rudolf Clausius (1865) from Greek en- ("in") + trope ("transformation").',
    examTip: 'Gas has much higher entropy than solid; ΔS > 0 favors spontaneity at high temperature.',
    source: 'offline_lexicon',
  },
  photosynthesis: {
    word: 'Photosynthesis',
    phonetic: '/ˌfoʊtoʊˈsɪnθəsɪs/',
    syllables: 'pho·to·syn·the·sis',
    subjectTag: 'Biology',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Plant Physiology',
        definition:
          'Anabolic pathway in chloroplasts converting CO2 and H2O into glucose and O2 using light energy captured by chlorophyll.',
        simpleDefinition: 'How plants use sunlight, water, and carbon dioxide to make sugar and oxygen.',
        example: 'Light-dependent reactions split water in thylakoids to release oxygen gas.',
      },
    ],
    synonyms: ['carbon fixation', 'phototrophic synthesis'],
    antonyms: ['cellular respiration'],
    relatedConcepts: ['chloroplast', 'Calvin cycle', 'ATP', 'osmosis'],
    collocations: ['photosynthetic rate', 'limiting factor', 'light-dependent stage'],
    wordForms: ['photosynthetic (adj)', 'photosynthesize (v)'],
    etymology: 'Greek phos ("light") + synthesis ("putting together").',
    examTip: 'Overall equation: 6CO2 + 6H2O -> C6H12O6 + 6O2 (oxygen comes from water, not CO2).',
    source: 'offline_lexicon',
  },
  algorithm: {
    word: 'Algorithm',
    phonetic: '/ˈælɡəˌrɪðəm/',
    syllables: 'al·go·rithm',
    subjectTag: 'Computer Science',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Computation',
        definition:
          'A finite, unambiguous step-by-step procedure guaranteed to terminate and solve a class of computational problems.',
        simpleDefinition: 'A clear recipe of exact steps a computer follows to solve a problem.',
        example: 'Binary search is an O(log n) algorithm for finding items in a sorted array.',
      },
    ],
    synonyms: ['procedure', 'computational method', 'routine'],
    antonyms: ['random guess'],
    relatedConcepts: ['recursion', 'Big-O complexity', 'heuristic'],
    collocations: ['time complexity', 'greedy algorithm', 'sorting algorithm'],
    wordForms: ['algorithmic (adj)', 'algorithmically (adv)'],
    etymology: 'From the 9th-century Persian mathematician Muhammad ibn Musa al-Khwarizmi.',
    examTip: 'Distinguish deterministic algorithms (guaranteed exact output) from heuristics (fast approximations).',
    source: 'offline_lexicon',
  },
  stoichiometry: {
    word: 'Stoichiometry',
    phonetic: '/ˌstɔɪkiˈɒmɪtri/',
    syllables: 'stoi·chi·om·e·try',
    subjectTag: 'Chemistry',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Quantitative Chemistry',
        definition:
          'The calculation of quantitative mass and mole relationships between reactants and products governed by balanced chemical equations.',
        simpleDefinition: 'Using balanced chemical equations to figure out exact gram or mole amounts.',
        example: 'Reaction stoichiometry shows 2 moles of H2 react with 1 mole of O2.',
      },
    ],
    synonyms: ['molar ratio analysis', 'reaction proportions'],
    antonyms: ['qualitative analysis'],
    relatedConcepts: ['limiting reactant', 'Avogadro constant', 'molarity'],
    collocations: ['stoichiometric ratio', 'limiting reagent', 'percent yield'],
    wordForms: ['stoichiometric (adj)'],
    etymology: 'Greek stoicheion ("element") + metron ("measure").',
    examTip: 'Always convert given grams into moles FIRST before applying the balanced equation ratio.',
    source: 'offline_lexicon',
  },
  equilibrium: {
    word: 'Equilibrium',
    phonetic: '/ˌiːkwɪˈlɪbriəm/',
    syllables: 'e·qui·lib·ri·um',
    subjectTag: 'Physics',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Mechanics / Chemistry / Economics',
        definition:
          'A state of balance in which opposing forces, forward/reverse reaction rates, or supply and demand exactly offset each other with zero net macroscopic change.',
        simpleDefinition: 'A balanced state where opposing pulls cancel out so nothing changes overall.',
        example: 'At chemical equilibrium, forward and reverse reaction rates are equal.',
      },
    ],
    synonyms: ['balance', 'steady state', 'equipoise'],
    antonyms: ['disequilibrium', 'instability'],
    relatedConcepts: ['Le Chatelier principle', 'net force', 'market clearing'],
    collocations: ['dynamic equilibrium', 'thermal equilibrium', 'market equilibrium'],
    wordForms: ['equilibrate (v)', 'equilibria (plural)'],
    etymology: 'Latin aequus ("equal") + libra ("balance/scale").',
    examTip: 'Dynamic equilibrium does NOT mean reactions stopped — forward rate simply equals reverse rate.',
    source: 'offline_lexicon',
  },
  osmosis: {
    word: 'Osmosis',
    phonetic: '/ɒzˈmoʊsɪs/',
    syllables: 'os·mo·sis',
    subjectTag: 'Biology',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Membrane Transport',
        definition:
          'Net passive diffusion of solvent (water) molecules across a selectively permeable membrane from higher water potential to lower water potential.',
        simpleDefinition: 'Water moving across a cell membrane toward the saltier or more concentrated side.',
        example: 'Plant roots absorb soil water primarily by osmosis.',
      },
    ],
    synonyms: ['passive water transport'],
    antonyms: ['active transport'],
    relatedConcepts: ['diffusion', 'hypertonic', 'turgor pressure'],
    collocations: ['selectively permeable membrane', 'osmotic pressure', 'water potential'],
    wordForms: ['osmotic (adj)'],
    etymology: 'Greek osmos ("a push/thrust").',
    examTip: 'Only the solvent (water) crosses in osmosis; solute diffusion is simple diffusion.',
    source: 'offline_lexicon',
  },
  heuristic: {
    word: 'Heuristic',
    phonetic: '/hjʊˈrɪstɪk/',
    syllables: 'heu·ris·tic',
    subjectTag: 'Computer Science',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Problem Solving & AI',
        definition:
          'A practical rule-of-thumb or informed estimation strategy that trades guaranteed optimality for fast, effective decision-making.',
        simpleDefinition: 'A smart shortcut that finds a good answer quickly without checking every possibility.',
        example: 'A* pathfinding uses a straight-line distance heuristic to guide its search.',
      },
    ],
    synonyms: ['rule of thumb', 'mental shortcut'],
    antonyms: ['exhaustive search', 'exact proof'],
    relatedConcepts: ['algorithm', 'optimization', 'cognitive bias'],
    collocations: ['admissible heuristic', 'heuristic evaluation'],
    wordForms: ['heuristically (adv)'],
    etymology: 'Greek heuriskein ("to find or discover"), same root as "eureka".',
    examTip: 'For A* search to stay optimal, the heuristic h(n) must never overestimate true remaining cost.',
    source: 'offline_lexicon',
  },
  inflation: {
    word: 'Inflation',
    phonetic: '/ɪnˈfleɪʃən/',
    syllables: 'in·fla·tion',
    subjectTag: 'Economics',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Macroeconomics',
        definition:
          'A sustained rise in the general price level of goods and services in an economy, reducing the purchasing power of currency over time.',
        simpleDefinition: 'When average prices keep rising so each unit of money buys slightly less.',
        example: 'Central banks raise interest rates to curb demand-pull inflation.',
      },
    ],
    synonyms: ['price escalation', 'currency depreciation'],
    antonyms: ['deflation', 'disinflation'],
    relatedConcepts: ['CPI', 'monetary policy', 'purchasing power'],
    collocations: ['demand-pull inflation', 'cost-push inflation', 'inflation rate'],
    wordForms: ['inflate (v)', 'inflationary (adj)'],
    etymology: 'Latin inflare ("to blow into / swell").',
    examTip: 'Disinflation means prices still rise but SLOWER; deflation means prices actually fall (<0%).',
    source: 'offline_lexicon',
  },
  catalyst: {
    word: 'Catalyst',
    phonetic: '/ˈkætəlɪst/',
    syllables: 'cat·a·lyst',
    subjectTag: 'Chemistry',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Chemical Kinetics',
        definition:
          'A substance that increases chemical reaction rate by providing an alternative pathway with lower activation energy without being permanently consumed.',
        simpleDefinition: 'Something that speeds up a chemical reaction without getting used up.',
        example: 'Enzymes act as biological catalysts inside living cells.',
      },
    ],
    synonyms: ['accelerator', 'enzyme', 'spark'],
    antonyms: ['inhibitor'],
    relatedConcepts: ['activation energy', 'reaction rate', 'enzyme'],
    collocations: ['homogeneous catalyst', 'catalytic converter', 'lower activation energy'],
    wordForms: ['catalyze (v)', 'catalytic (adj)', 'catalysis (n)'],
    etymology: 'Greek katalysis ("dissolution / loosening").',
    examTip: 'A catalyst lowers activation energy (Ea) equally forward & reverse — it never shifts ΔH or Kc.',
    source: 'offline_lexicon',
  },
  paradigm: {
    word: 'Paradigm',
    phonetic: '/ˈpærəˌdaɪm/',
    syllables: 'par·a·digm',
    subjectTag: 'History & Literature',
    senses: [
      {
        partOfSpeech: 'noun',
        domain: 'Philosophy / Research',
        definition:
          'A foundational conceptual framework, pattern, or set of shared assumptions that defines a scientific discipline or worldview.',
        simpleDefinition: 'A big-picture model or standard way of thinking about how something works.',
        example: 'Object-oriented programming introduced a new paradigm for organizing software.',
      },
    ],
    synonyms: ['framework', 'archetype', 'worldview'],
    antonyms: ['anomaly'],
    relatedConcepts: ['hypothesis', 'methodology', 'axiom'],
    collocations: ['paradigm shift', 'dominant paradigm'],
    wordForms: ['paradigmatic (adj)'],
    etymology: 'Greek paradeigma ("pattern / example").',
    examTip: 'Coined into science history by Thomas Kuhn: a "paradigm shift" overturns core assumptions.',
    source: 'offline_lexicon',
  },
};

export function normalizeDictionaryTermKey(term: string): string {
  return term.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function loadSavedWordbook(): AcademicDictionaryEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(WORDBOOK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleWordbookEntry(
  list: AcademicDictionaryEntry[],
  entry: AcademicDictionaryEntry
): AcademicDictionaryEntry[] {
  const key = normalizeDictionaryTermKey(entry.word);
  const exists = list.some((item) => normalizeDictionaryTermKey(item.word) === key);
  const next = exists
    ? list.filter((item) => normalizeDictionaryTermKey(item.word) !== key)
    : [entry, ...list].slice(0, 80);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(WORDBOOK_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

interface AdvancedDictionaryPanelProps {
  skin?: CalculatorSkin;
  onSkinChange?: (skin: CalculatorSkin) => void;
  onClose?: () => void;
  defaultSubject?: string;
}

export const AdvancedDictionaryPanel: React.FC<AdvancedDictionaryPanelProps> = ({
  skin: controlledSkin,
  onSkinChange,
  onClose,
  defaultSubject,
}) => {
  const [internalSkin, setInternalSkin] = useState<CalculatorSkin>('obsidian');
  const skin = controlledSkin ?? internalSkin;
  const setSkin = (next: CalculatorSkin) => {
    if (onSkinChange) onSkinChange(next);
    else setInternalSkin(next);
  };

  const initialContext = useMemo(() => {
    if (!defaultSubject) return 'General';
    const matched = SUBJECT_CONTEXTS.find((c) =>
      defaultSubject.toLowerCase().includes(c.toLowerCase().split(' ')[0])
    );
    return matched || 'General';
  }, [defaultSubject]);

  const [panelView, setPanelView] = useState<'lookup' | 'wordbook'>('lookup');
  const [query, setQuery] = useState<string>('');
  const [subjectContext, setSubjectContext] = useState<string>(initialContext);
  const [explanationMode, setExplanationMode] = useState<'academic' | 'simple'>('academic');
  const [slowPronounce, setSlowPronounce] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeEntry, setActiveEntry] = useState<AcademicDictionaryEntry | null>(
    OFFLINE_ACADEMIC_LEXICON.derivative
  );
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');

  const [recentTerms, setRecentTerms] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return ['mitosis', 'derivative', 'entropy', 'stoichiometry'];
  });

  const [wordbook, setWordbook] = useState<AcademicDictionaryEntry[]>(() => loadSavedWordbook());

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentTerms.slice(0, 12)));
    } catch {
      // ignore
    }
  }, [recentTerms]);

  const skinStyles: Record<
    CalculatorSkin,
    { panel: string; border: string; card: string; input: string; chip: string }
  > = {
    obsidian: {
      panel: 'bg-slate-950/95 border-slate-800 text-white shadow-2xl',
      border: 'border-slate-800',
      card: 'bg-slate-900/80 border-slate-800',
      input: 'bg-slate-900 border-slate-700 text-white',
      chip: 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30',
    },
    solar: {
      panel: 'bg-white border-slate-200 text-slate-900 shadow-2xl',
      border: 'border-slate-200',
      card: 'bg-slate-50 border-slate-200',
      input: 'bg-white border-slate-300 text-slate-900',
      chip: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200',
    },
    cyber: {
      panel: 'bg-emerald-950/95 border-emerald-700/60 text-emerald-50 shadow-2xl',
      border: 'border-emerald-800/60',
      card: 'bg-black/45 border-emerald-800/60',
      input: 'bg-black/50 border-emerald-700/70 text-emerald-100',
      chip: 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border-teal-500/30',
    },
  };
  const currentSkin = skinStyles[skin];

  const lookupTerm = async (termOverride?: string, forceAiRefresh = false) => {
    const rawTerm = (termOverride ?? query).trim();
    if (!rawTerm) return;

    soundFx.playPop();
    setPanelView('lookup');
    setQuery(rawTerm);
    setError(null);

    const key = normalizeDictionaryTermKey(rawTerm);
    setRecentTerms((prev) => [rawTerm, ...prev.filter((t) => normalizeDictionaryTermKey(t) !== key)].slice(0, 12));

    const offlineHit = OFFLINE_ACADEMIC_LEXICON[key];
    if (offlineHit && !forceAiRefresh && subjectContext === 'General') {
      setActiveEntry(offlineHit);
      return;
    }
    if (offlineHit) {
      setActiveEntry(offlineHit);
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/dictionary/lookup', {
        method: 'POST',
        body: JSON.stringify({
          term: rawTerm,
          subjectContext: subjectContext === 'General' ? undefined : subjectContext,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.entry) {
        if (!offlineHit) {
          throw new Error(json.error || `No dictionary entry found for "${rawTerm}".`);
        }
      } else {
        setActiveEntry(json.entry);
      }
    } catch (err: any) {
      if (!offlineHit) {
        setError(err?.message || `Unable to define "${rawTerm}" right now.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSpeakWord = (textToRead: string) => {
    soundFx.playClick();
    speechEngine.speak(textToRead, {
      id: `dict_pronounce_${textToRead}`,
      rate: slowPronounce ? 0.72 : 0.96,
    });
  };

  const isSavedInWordbook = activeEntry
    ? wordbook.some(
        (w) => normalizeDictionaryTermKey(w.word) === normalizeDictionaryTermKey(activeEntry.word)
      )
    : false;

  const textScaleClass =
    fontSize === 'lg' ? 'text-sm' : fontSize === 'sm' ? 'text-[11px]' : 'text-xs';

  return (
    <div className={`rounded-2xl border p-3.5 sm:p-4 max-w-2xl w-full transition-colors ${currentSkin.panel}`}>
      {/* Header */}
      <div className={`flex flex-wrap items-center justify-between gap-2 pb-3 border-b ${currentSkin.border}`}>
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-black uppercase tracking-wider truncate">
            Academic Dictionary &amp; Lexicon
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setPanelView(panelView === 'lookup' ? 'wordbook' : 'lookup')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer border ${
              panelView === 'wordbook'
                ? 'bg-emerald-600 text-white border-transparent'
                : currentSkin.chip
            }`}
          >
            <BookmarkCheck className="w-3 h-3" />
            <span>Wordbook ({wordbook.length})</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setFontSize((prev) => (prev === 'sm' ? 'base' : prev === 'base' ? 'lg' : 'sm'))
            }
            className="px-2 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase cursor-pointer"
          >
            Text: {fontSize}
          </button>

          <button
            type="button"
            onClick={() =>
              setSkin(skin === 'obsidian' ? 'solar' : skin === 'solar' ? 'cyber' : 'obsidian')
            }
            className="px-2 py-1 rounded-lg bg-slate-500/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer capitalize"
          >
            <Palette className="w-3 h-3" />
            <span>{skin}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg opacity-75 hover:opacity-100 cursor-pointer"
              aria-label="Close dictionary"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void lookupTerm(undefined, true);
        }}
        className="mt-3 flex gap-2"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Define any concept, formula term, or vocabulary word..."
            className={`w-full pl-9 pr-3 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 ${currentSkin.input}`}
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black cursor-pointer shrink-0 flex items-center gap-1.5"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{loading ? 'Looking up...' : 'Define'}</span>
        </button>
      </form>

      {/* Subject Context Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto py-2 scrollbar-none">
        <span className="text-[10px] font-bold opacity-60 shrink-0">Subject Lens:</span>
        {SUBJECT_CONTEXTS.map((subj) => {
          const active = subjectContext === subj;
          return (
            <button
              key={subj}
              type="button"
              onClick={() => setSubjectContext(subj)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-emerald-600 text-white border-transparent'
                  : 'border-slate-600/30 opacity-80 hover:opacity-100'
              }`}
            >
              {subj}
            </button>
          );
        })}
      </div>

      {/* View Mode: SAVED WORDBOOK */}
      {panelView === 'wordbook' ? (
        <div className="mt-2 space-y-2 max-h-72 overflow-y-auto pr-1">
          {wordbook.length === 0 ? (
            <div className={`p-6 rounded-xl border text-center space-y-1.5 ${currentSkin.card}`}>
              <Bookmark className="w-6 h-6 mx-auto text-emerald-400" />
              <div className="text-xs font-bold">Your Saved Wordbook is empty</div>
              <p className="text-[11px] opacity-70">
                Look up any academic term and click the bookmark icon to save it for exam review.
              </p>
            </div>
          ) : (
            wordbook.map((item) => (
              <div
                key={item.word}
                className={`p-3 rounded-xl border flex items-start justify-between gap-2 ${currentSkin.card}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveEntry(item);
                    setQuery(item.word);
                    setPanelView('lookup');
                  }}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-sm">{item.word}</span>
                    {item.phonetic && <span className="text-[11px] font-mono opacity-70">{item.phonetic}</span>}
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                      {item.subjectTag}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-80 line-clamp-2 mt-1">
                    {item.senses[0]?.simpleDefinition || item.senses[0]?.definition}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setWordbook((prev) => toggleWordbookEntry(prev, item))}
                  className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
                  title="Remove from Wordbook"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-2.5 mt-1">
          {/* Recent / Quick Academic Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold opacity-60 flex items-center gap-1">
              <History className="w-3 h-3" /> Quick:
            </span>
            {recentTerms.slice(0, 6).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => void lookupTerm(term)}
                className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold capitalize cursor-pointer ${currentSkin.chip}`}
              >
                {term}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Active Lexicon Entry Card */}
          {activeEntry && (
            <div className={`p-3.5 sm:p-4 rounded-xl border space-y-3 max-h-80 overflow-y-auto pr-1 ${currentSkin.card}`}>
              {/* Word Header & Audio/Bookmark Actions */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-black text-lg tracking-tight">{activeEntry.word}</h4>
                    {activeEntry.phonetic && (
                      <span className="text-xs font-mono opacity-75">{activeEntry.phonetic}</span>
                    )}
                    {activeEntry.syllables && (
                      <span className="text-[11px] opacity-60">({activeEntry.syllables})</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                      {activeEntry.subjectTag}
                    </span>
                    {activeEntry.wordForms.slice(0, 3).map((wf) => (
                      <span key={wf} className="text-[10px] opacity-70 font-medium">
                        · {wf}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSlowPronounce((s) => !s)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                      slowPronounce
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-500/20 opacity-80 hover:opacity-100'
                    }`}
                    title="Toggle 0.72x slow pronunciation"
                  >
                    0.7x
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSpeakWord(activeEntry.word)}
                    className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 cursor-pointer"
                    title="Pronounce with AI Voice"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setWordbook((prev) => toggleWordbookEntry(prev, activeEntry));
                    }}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      isSavedInWordbook
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-500/20 hover:bg-slate-500/30'
                    }`}
                    title={isSavedInWordbook ? 'Saved in Wordbook' : 'Save to Wordbook'}
                  >
                    {isSavedInWordbook ? (
                      <BookmarkCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Academic vs Plain-English Explanation Toggle */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-current/10">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setExplanationMode('academic')}
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black cursor-pointer ${
                      explanationMode === 'academic'
                        ? 'bg-indigo-600 text-white'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    Academic Rigorous
                  </button>
                  <button
                    type="button"
                    onClick={() => setExplanationMode('simple')}
                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black cursor-pointer ${
                      explanationMode === 'simple'
                        ? 'bg-emerald-600 text-white'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    Simple Intuition
                  </button>
                </div>

                {activeEntry.source === 'offline_lexicon' && (
                  <button
                    type="button"
                    onClick={() => void lookupTerm(activeEntry.word, true)}
                    className="text-[10px] font-bold text-indigo-400 hover:underline cursor-pointer"
                  >
                    Expand with AI ↗
                  </button>
                )}
              </div>

              {/* Numbered Senses */}
              <div className="space-y-2.5">
                {activeEntry.senses.map((sense, i) => (
                  <div key={i} className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                      <span>{i + 1}. {sense.partOfSpeech}</span>
                      {sense.domain && <span className="opacity-70">· {sense.domain}</span>}
                    </div>
                    <p className={`leading-relaxed opacity-95 ${textScaleClass}`}>
                      {explanationMode === 'simple' && sense.simpleDefinition
                        ? sense.simpleDefinition
                        : sense.definition}
                    </p>
                    {sense.example && (
                      <p className="text-[11px] italic opacity-80 px-2.5 py-1.5 rounded-lg bg-black/15">
                        “{sense.example}”
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Synonyms / Antonyms / Related Concepts (Clickable Jump!) */}
              {(activeEntry.synonyms.length > 0 ||
                activeEntry.antonyms.length > 0 ||
                activeEntry.relatedConcepts.length > 0) && (
                <div className="space-y-1.5 pt-2 border-t border-current/10 text-[10px]">
                  {activeEntry.synonyms.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-bold opacity-60">Synonyms:</span>
                      {activeEntry.synonyms.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => void lookupTerm(s)}
                          className="px-1.5 py-0.5 rounded bg-indigo-500/15 hover:bg-indigo-500/30 font-semibold cursor-pointer"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}

                  {activeEntry.antonyms.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-bold opacity-60">Antonyms:</span>
                      {activeEntry.antonyms.map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => void lookupTerm(a.replace(/\s*\(.*?\)/g, ''))}
                          className="px-1.5 py-0.5 rounded bg-rose-500/15 hover:bg-rose-500/30 font-semibold cursor-pointer"
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  )}

                  {activeEntry.relatedConcepts.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-bold opacity-60">Related:</span>
                      {activeEntry.relatedConcepts.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => void lookupTerm(r)}
                          className="px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 font-semibold cursor-pointer"
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Etymology & Exam Tip */}
              {activeEntry.etymology && (
                <div className="text-[11px] opacity-80 pt-1">
                  <span className="font-bold">Etymology:</span> {activeEntry.etymology}
                </div>
              )}

              {activeEntry.examTip && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px]">
                  <span className="font-black text-amber-300">Exam Distinction Tip: </span>
                  <span>{activeEntry.examTip}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
