import React, { useState, useEffect } from 'react';
import { apiFetch } from '../lib/apiClient';
import {
  Lightbulb,
  Sparkles,
  ThumbsUp,
  Plus,
  CheckCircle2,
  Mic,
  Type,
  EyeOff,
  Zap,
  BookOpen,
  Radio,
  Sliders,
  Filter,
  Send,
  Compass,
  TrendingUp,
  Award,
  RefreshCw,
  ArrowRight,
  MessageSquarePlus,
  Layers,
  Check,
  ShieldCheck,
  Mail,
  AlertTriangle,
  Lock,
  Clock,
} from 'lucide-react';
import { PersonaType, QuizResponse, UserStats } from '../types/quiz';
import { QuizHistoryRecord } from './HistoryView';
import { PRESET_TOPICS } from '../data/presets';
import { useTheme, FONT_CATALOG, FontFamilyChoice } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { soundFx } from '../utils/audio';
import { DashboardTab } from './DashboardSidebar';

export interface SuggestionItem {
  id: string;
  title: string;
  description: string;
  category: 'Quality of Life' | 'Voice & Audio' | 'Themes & Fonts' | 'Study & AI' | 'Quiz Topic' | 'Multiplayer';
  status: 'Implemented' | 'In Progress' | 'Planned' | 'Community Idea';
  upvotes: number;
  author: string;
  createdAt: string;
  actionTab?: DashboardTab;
  actionFont?: FontFamilyChoice;
  actionLabel?: string;
}

const SUGGESTIONS_STORAGE_KEY = 'quizme_suggestions_board_v1';
const UPVOTED_IDS_STORAGE_KEY = 'quizme_upvoted_suggestions_v1';

const INITIAL_SUGGESTIONS: SuggestionItem[] = [];

interface SuggestedStudyTopic {
  title: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Master';
  reason: string;
  prompt: string;
  presetQuiz?: QuizResponse;
}

interface SuggestionsHubViewProps {
  persona: PersonaType;
  stats: UserStats;
  historyRecords: QuizHistoryRecord[];
  onStartQuiz: (quiz: QuizResponse) => void;
  onSelectTab: (tab: DashboardTab) => void;
  onRewardXp?: (xpBonus: number, gemsBonus: number) => void;
}

export const SuggestionsHubView: React.FC<SuggestionsHubViewProps> = ({
  persona,
  stats,
  historyRecords,
  onStartQuiz,
  onSelectTab,
  onRewardXp,
}) => {
  const { fontFamily, setFontFamily, currentAccentConfig } = useTheme();
  const { user, userProfile } = useAuth();

  const [activeSubTab, setActiveSubTab] = useState<'study_picks' | 'feature_board' | 'qol_lab'>('feature_board');

  // Feature Suggestions Board State (strictly user-submitted suggestions)
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>(() => {
    try {
      const saved = localStorage.getItem(SUGGESTIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((item: SuggestionItem) => String(item.id || '').startsWith('sug_custom_'));
        }
      }
    } catch {
      // ignore
    }
    return INITIAL_SUGGESTIONS;
  });

  const [upvotedIds, setUpvotedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(UPVOTED_IDS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // New Suggestion Form State & 5-Layer Anti-Spam Premeasures
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState<SuggestionItem['category']>('Quality of Life');
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);
  const [spamError, setSpamError] = useState<string | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState<boolean>(false);

  // Anti-Spam Layer 1: Hidden Honeypot Trap
  const [honeypotValue, setHoneypotValue] = useState<string>('');
  // Anti-Spam Layer 2: Form Dwell Timestamp
  const [formOpenedAt, setFormOpenedAt] = useState<number>(() => Date.now());
  // Anti-Spam Layer 3: Dynamic Math/Shape Human Challenge
  const [challengeA, setChallengeA] = useState<number>(() => Math.floor(Math.random() * 6) + 2);
  const [challengeB, setChallengeB] = useState<number>(() => Math.floor(Math.random() * 5) + 2);
  const [challengeInput, setChallengeInput] = useState<string>('');
  // Anti-Spam Layer 4: Cooldown Timer (45 seconds between submissions)
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() => {
    try {
      const last = Number(localStorage.getItem('quizme_suggestion_last_email_ts') || '0');
      const diff = Math.ceil((last + 45_000 - Date.now()) / 1000);
      return diff > 0 ? diff : 0;
    } catch {
      return 0;
    }
  });
  // Support Dispatch Receipt
  const [lastEmailReceipt, setLastEmailReceipt] = useState<{
    ticketId: string;
    recipient: string;
    title: string;
    category: string;
    dispatchedAt: string;
  } | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const t = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownSeconds]);

  const regenerateChallenge = () => {
    setChallengeA(Math.floor(Math.random() * 7) + 2);
    setChallengeB(Math.floor(Math.random() * 6) + 2);
    setChallengeInput('');
  };

  // AI Study Suggestions State
  const [aiStudyPicks, setAiStudyPicks] = useState<SuggestedStudyTopic[]>([]);
  const [isLoadingAiPicks, setIsLoadingAiPicks] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SUGGESTIONS_STORAGE_KEY, JSON.stringify(suggestions));
    } catch {
      // ignore
    }
  }, [suggestions]);

  useEffect(() => {
    try {
      localStorage.setItem(UPVOTED_IDS_STORAGE_KEY, JSON.stringify(upvotedIds));
    } catch {
      // ignore
    }
  }, [upvotedIds]);

  // Build default personalized study picks from history + presets
  const buildPersonalizedStudyPicks = (): SuggestedStudyTopic[] => {
    const completedTitles = new Set(historyRecords.map((h) => h.quizTitle.toLowerCase()));
    const picks: SuggestedStudyTopic[] = [];

    // 1. If user has a low score on a past quiz, suggest a mastery rematch
    const needsReview = historyRecords.find((h) => h.total > 0 && h.score / h.total < 0.75);
    if (needsReview && needsReview.quizData) {
      picks.push({
        title: `Rematch: ${needsReview.quizTitle}`,
        category: 'Targeted Mastery Boost',
        difficulty: 'Intermediate',
        reason: `You scored ${Math.round((needsReview.score / needsReview.total) * 100)}% last time — retake with Voice Answer & 50/50 Narrow to lock in 100%!`,
        prompt: needsReview.quizTitle,
        presetQuiz: needsReview.quizData,
      });
    }

    // 2. Add unplayed curriculum presets
    for (const preset of PRESET_TOPICS) {
      const quiz =
        persona === 'Teacher' && preset.prebuiltTeacherQuiz
          ? preset.prebuiltTeacherQuiz
          : preset.prebuiltStudentQuiz;
      if (quiz && !completedTitles.has(preset.title.toLowerCase())) {
        picks.push({
          title: preset.title,
          category: preset.category,
          difficulty: (quiz.difficulty as 'Beginner' | 'Intermediate' | 'Master') || 'Intermediate',
          reason: `Recommended for ${persona} mode • ${preset.description}`,
          prompt: preset.inputText,
          presetQuiz: quiz,
        });
      }
      if (picks.length >= 6) break;
    }

    return picks;
  };

  useEffect(() => {
    setAiStudyPicks(buildPersonalizedStudyPicks());
  }, [historyRecords, persona]);

  const handleRefreshAiStudyPicks = async () => {
    soundFx.playClick();
    setIsLoadingAiPicks(true);
    try {
      const recentTopics = historyRecords.slice(0, 5).map((h) => h.quizTitle);
      const res = await apiFetch('/api/recommended-quizzes', {
        method: 'POST',
        body: JSON.stringify({
          recentTopics: recentTopics.length > 0 ? recentTopics : ['General Science', 'World History', 'Computer Science'],
          accuracy: stats.totalQuestions > 0 ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100) : 0,
          level: stats.level,
          persona,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.recommendations) && data.recommendations.length > 0) {
        const mapped: SuggestedStudyTopic[] = data.recommendations.map((rec: any, idx: number) => {
          const fallbackPreset = PRESET_TOPICS.length > 0 ? PRESET_TOPICS[idx % PRESET_TOPICS.length] : null;
          return {
            title: rec.title || fallbackPreset?.title || 'AI Study Topic',
            category: rec.category || fallbackPreset?.category || 'General Knowledge',
            difficulty: rec.difficulty || 'Intermediate',
            reason: rec.reason || rec.description || 'AI-tailored to expand your knowledge graph.',
            prompt: rec.prompt || rec.title || fallbackPreset?.inputText || 'General Knowledge',
            presetQuiz: fallbackPreset?.prebuiltStudentQuiz,
          };
        });
        setAiStudyPicks(mapped);
        soundFx.playCorrect();
      } else {
        setAiStudyPicks(buildPersonalizedStudyPicks());
      }
    } catch {
      setAiStudyPicks(buildPersonalizedStudyPicks());
    } finally {
      setIsLoadingAiPicks(false);
    }
  };

  const handleToggleUpvote = (id: string) => {
    soundFx.playClick();
    const hasVoted = upvotedIds.includes(id);
    setUpvotedIds((prev) => (hasVoted ? prev.filter((item) => item !== id) : [...prev, id]));
    setSuggestions((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, upvotes: Math.max(0, s.upvotes + (hasVoted ? -1 : 1)) } : s
      )
    );
  };

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpamError(null);

    const trimmedTitle = newTitle.trim();
    const trimmedDesc = newDescription.trim();

    // Anti-Spam Premeasure 1: Honeypot check
    if (honeypotValue.trim().length > 0) {
      setSpamError('Spam Premeasure Triggered: Automated bot submission blocked.');
      soundFx.playWrong();
      return;
    }

    // Anti-Spam Premeasure 2: Cooldown timer check
    if (cooldownSeconds > 0) {
      setSpamError(`Anti-Spam Cooldown: Please wait ${cooldownSeconds}s before submitting another suggestion.`);
      soundFx.playWrong();
      return;
    }

    // Anti-Spam Premeasure 3: Minimum title & detail length + gibberish/link check
    if (trimmedTitle.length < 5) {
      setSpamError('Please enter a descriptive title of at least 5 characters.');
      soundFx.playWrong();
      return;
    }
    if (trimmedDesc.length < 12) {
      setSpamError('Please provide at least 12 characters of detail so we can understand your idea.');
      soundFx.playWrong();
      return;
    }
    if (/(.)\1{6,}/i.test(trimmedTitle) || /(.)\1{8,}/i.test(trimmedDesc)) {
      setSpamError('Spam Premeasure Triggered: Repeated character sequences are blocked.');
      soundFx.playWrong();
      return;
    }
    if ((trimmedDesc.match(/https?:\/\/|www\./gi) || []).length > 1) {
      setSpamError('Spam Premeasure Triggered: External link spam is not allowed.');
      soundFx.playWrong();
      return;
    }

    // Anti-Spam Premeasure 4: Human verification challenge
    const expectedAnswer = String(challengeA + challengeB);
    if (challengeInput.trim() !== expectedAnswer) {
      setSpamError(`Human Verification Failed: Please solve ${challengeA} + ${challengeB} correctly.`);
      soundFx.playWrong();
      return;
    }

    // Anti-Spam Premeasure 5: Dwell time check
    const dwellTimeMs = Date.now() - formOpenedAt;
    if (dwellTimeMs < 2000) {
      setSpamError('Spam Premeasure Triggered: Form submitted too quickly. Please review and click send again.');
      soundFx.playWrong();
      return;
    }

    setIsSendingEmail(true);
    const authorName = userProfile?.displayName || user?.displayName || `${persona} Scholar`;

    try {
      const res = await apiFetch('/api/suggestions/send', {
        method: 'POST',
        body: JSON.stringify({
          title: trimmedTitle,
          category: newCategory,
          description: trimmedDesc,
          authorName,
          honeypot: honeypotValue,
          dwellTimeMs,
          challengeExpected: expectedAnswer,
          challengeProvided: challengeInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSpamError(data.error || 'Could not submit suggestion. Please try again.');
        soundFx.playWrong();
        setIsSendingEmail(false);
        return;
      }

      soundFx.playCorrect();

      const newItem: SuggestionItem = {
        id: `sug_custom_${Date.now()}`,
        title: trimmedTitle,
        description: trimmedDesc,
        category: newCategory,
        status: 'Community Idea',
        upvotes: 1,
        author: authorName,
        createdAt: 'Submitted to Quiz Me! Support',
      };

      setSuggestions((prev) => [newItem, ...prev]);
      setUpvotedIds((prev) => [...prev, newItem.id]);
      setNewTitle('');
      setNewDescription('');
      regenerateChallenge();
      setFormOpenedAt(Date.now());

      const nowTs = Date.now();
      try {
        localStorage.setItem('quizme_suggestion_last_email_ts', String(nowTs));
      } catch {
        // ignore
      }
      setCooldownSeconds(45);

      if (data.receipt) {
        setLastEmailReceipt(data.receipt);
      }

      if (onRewardXp) {
        onRewardXp(15, 5);
      }

      setSubmitBanner(
        'Suggestion submitted to the Quiz Me! Product Team & posted to board! (+15 XP & +5 Gems)'
      );
      setTimeout(() => setSubmitBanner(null), 5000);
    } catch {
      setSpamError('Network error while dispatching email. Please try again.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const filteredSuggestions = suggestions
    .filter((s) => (categoryFilter === 'All' ? true : s.category === categoryFilter))
    .filter((s) => (statusFilter === 'All' ? true : s.status === statusFilter))
    .sort((a, b) => b.upvotes - a.upvotes);

  return (
    <div className="max-w-7xl mx-auto py-1 sm:py-2 space-y-5 pb-10 animate-in fade-in duration-200">
      {/* Toast Notification */}
      {submitBanner && (
        <div className="fixed bottom-20 md:bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-emerald-600 text-white shadow-2xl border border-emerald-400 animate-in slide-in-from-bottom-4 duration-200">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span className="text-xs font-extrabold">{submitBanner}</span>
        </div>
      )}

      {/* Hero Header */}
      <div className="rounded-2xl p-5 sm:p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-400 text-slate-950 shadow-xs shrink-0">
            <Lightbulb className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center flex-wrap gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <span className="uppercase tracking-wider">Idea Lab</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-slate-600 dark:text-slate-300">Feedback &amp; Study Picks</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Ideas &amp; Study Picks
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Send your ideas directly to us, track your submitted requests, or explore quizzes tailored to your activity.
            </p>
          </div>
        </div>

        {/* Sub-navigation Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/65 border border-slate-200 dark:border-slate-800 self-stretch md:self-auto">
          {[
            { id: 'feature_board' as const, label: 'Send Idea', icon: MessageSquarePlus },
            { id: 'study_picks' as const, label: 'Study Picks', icon: Compass },
            { id: 'qol_lab' as const, label: 'Helpful Tools', icon: Zap },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveSubTab(tab.id);
                }}
                className={`flex-1 md:flex-initial min-h-10 flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 dark:bg-amber-400 text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: PERSONALIZED AI STUDY SUGGESTIONS */}
      {activeSubTab === 'study_picks' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>Recommended Study Tracks for You</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calibrated for Level {stats.level} {persona} • {stats.streak} Day Streak •{' '}
                {stats.totalQuestions > 0
                  ? `${Math.round((stats.totalCorrect / stats.totalQuestions) * 100)}% Career Accuracy`
                  : 'Ready for your first challenge'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefreshAiStudyPicks}
              disabled={isLoadingAiPicks}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition-all cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAiPicks ? 'animate-spin' : ''}`} />
              <span>{isLoadingAiPicks ? 'Generating AI Suggestions...' : 'Refresh AI Study Suggestions'}</span>
            </button>
          </div>

          {aiStudyPicks.length === 0 ? (
            <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                No quizzes available
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Take a quiz first or click Refresh AI Study Suggestions above to generate personalized study picks!
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {aiStudyPicks.map((pick, idx) => (
              <div
                key={idx}
                className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-indigo-400 dark:hover:border-indigo-600 transition-all flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800">
                      {pick.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                        pick.difficulty === 'Master'
                          ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                          : pick.difficulty === 'Intermediate'
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {pick.difficulty}
                    </span>
                  </div>

                  <h3 className="text-base font-black text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {pick.title}
                  </h3>

                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {pick.reason}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  {pick.presetQuiz ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onStartQuiz(pick.presetQuiz!);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                    >
                      <span>Start Suggested Quiz</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        onSelectTab('studio');
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <span>Open in AI Studio</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: NEW QOL FEATURES & FONT STUDIO SHOWCASE */}
      {activeSubTab === 'qol_lab' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Voice Answer Card */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                  <Mic className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Hands-Free Voice Input
                  </span>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Microphone Speak-to-Answer
                  </h3>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                During any quiz, click <strong>Speak Answer</strong> or press <kbd className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border font-mono text-[10px]">M</kbd>. Say <em>"Option A"</em>, <em>"Option B"</em>, or speak the answer text itself—Quiz Me! automatically matches and selects your spoken answer!
              </p>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  if (PRESET_TOPICS[0]?.prebuiltStudentQuiz) {
                    onStartQuiz(PRESET_TOPICS[0].prebuiltStudentQuiz);
                  } else {
                    onSelectTab('curricula');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition-colors cursor-pointer"
              >
                Launch a Quiz & Try Voice Mic →
              </button>
            </div>

            {/* Spoiler-Free Image Protection Card */}
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                  <EyeOff className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Anti-Spoiler Protection
                  </span>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Spoiler-Shield Image Descriptions
                  </h3>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Question image descriptions no longer give away the answer! Captions are automatically shielded and redacted until you lock in your answer, then reveal the full educational explanation afterward.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onSelectTab('curricula');
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition-colors cursor-pointer"
              >
                Explore Visual Quizzes →
              </button>
            </div>
          </div>

          {/* Instant 12-Font Switcher Showcase */}
          <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Type className="w-5 h-5 text-emerald-500" />
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Try All {FONT_CATALOG.length} Study Fonts Instantly
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Click any font card below to immediately restyle the entire app
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                Active Font: <strong>{FONT_CATALOG.find((f) => f.id === fontFamily)?.name || fontFamily}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {FONT_CATALOG.map((f) => {
                const isSelected = fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      setFontFamily(f.id);
                    }}
                    style={{ fontFamily: f.cssFamily }}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {f.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {f.badge && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
                            {f.badge}
                          </span>
                        )}
                        {isSelected && <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400">{f.style}</span>
                    <span className="text-xs text-slate-600 dark:text-slate-300 italic truncate mt-1">
                      "{f.sample}"
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: COMMUNITY IDEA & FEATURE SUGGESTION BOARD */}
      {activeSubTab === 'feature_board' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Submit Suggestion Form (5 cols) */}
          <form
            onSubmit={handleSubmitSuggestion}
            className="lg:col-span-5 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Mail className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span>Send Us an Idea</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Submits your suggestion directly to{' '}
                  <strong className="text-indigo-600 dark:text-indigo-400">
                    Quiz Me! Support
                  </strong>
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                +15 XP &amp; +5 Gems
              </span>
            </div>

            {/* Spam Protection Status */}
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>Spam Protection Active</span>
                </span>
                <span className="font-mono text-[10px]">
                  {cooldownSeconds > 0 ? `Wait ${cooldownSeconds}s` : 'Ready'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Protected by quick math check, 45-second timer, and spam filter.
              </p>
            </div>

            {/* Hidden Honeypot Input (Anti-Spam Layer 1 — Invisible to real users) */}
            <div className="hidden" aria-hidden="true">
              <label>
                Leave this field blank:
                <input
                  type="text"
                  name="website_honeypot"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypotValue}
                  onChange={(e) => setHoneypotValue(e.target.value)}
                />
              </label>
            </div>

            {spamError && (
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{spamError}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">
                  Idea or Topic Title (min 5 chars)
                </label>
                <span className="text-[10px] font-mono text-slate-400">
                  {newTitle.length}/90
                </span>
              </div>
              <input
                type="text"
                required
                minLength={5}
                maxLength={90}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Add a Team vs Team Quiz Mode"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as SuggestionItem['category'])}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Quality of Life">Helpful Improvements</option>
                <option value="Voice & Audio">Voice, Music &amp; Sound</option>
                <option value="Themes & Fonts">Themes &amp; Fonts</option>
                <option value="Study & AI">Study Tools</option>
                <option value="Quiz Topic">New Quiz Topic</option>
                <option value="Multiplayer">Live Games &amp; Multiplayer</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400">
                  Your Idea Details (min 12 chars)
                </label>
                <span className="text-[10px] font-mono text-slate-400">
                  {newDescription.length}/600
                </span>
              </div>
              <textarea
                rows={3}
                required
                minLength={12}
                maxLength={600}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Tell us about your feature idea or quiz topic..."
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            {/* Anti-Spam Human Verification Challenge */}
            <div className="p-3.5 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/80 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Quick Check: What is {challengeA} + {challengeB}?</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    regenerateChallenge();
                  }}
                  className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  New Challenge
                </button>
              </div>
              <input
                type="number"
                required
                value={challengeInput}
                onChange={(e) => setChallengeInput(e.target.value)}
                placeholder={`Enter sum (${challengeA} + ${challengeB})`}
                className="w-full px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={isSendingEmail || cooldownSeconds > 0}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              {isSendingEmail ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying &amp; Submitting Suggestion...</span>
                </>
              ) : cooldownSeconds > 0 ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>Anti-Spam Cooldown ({cooldownSeconds}s)</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit to Quiz Me! Team &amp; Post</span>
                </>
              )}
            </button>

            {/* Verified Support Dispatch Receipt */}
            {lastEmailReceipt && (
              <div className="p-4 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 space-y-2 animate-in fade-in duration-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Submitted to {lastEmailReceipt.recipient}</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                    #{lastEmailReceipt.ticketId}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                  Your suggestion <strong>"{lastEmailReceipt.title}"</strong> passed all 5 anti-spam premeasures and was logged with the Quiz Me! Product Team.
                </p>
              </div>
            )}
          </form>

          {/* Right Column: Upvote & Roadmap List (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Filters */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center flex-wrap gap-1.5">
                {['All', 'Quality of Life', 'Voice & Audio', 'Themes & Fonts', 'Study & AI', 'Multiplayer'].map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setCategoryFilter(cat);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        categoryFilter === cat
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  )
                )}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300"
              >
                <option value="All">All Statuses</option>
                <option value="Implemented">Implemented</option>
                <option value="In Progress">In Progress</option>
                <option value="Planned">Planned</option>
                <option value="Community Idea">Community Ideas</option>
              </select>
            </div>

            {/* Cards */}
            {filteredSuggestions.length === 0 ? (
              <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-2">
                <MessageSquarePlus className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  No submitted ideas yet
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Use the form on the left to submit a feature idea or quiz topic suggestion. Ideas you submit will appear here!
                </p>
              </div>
            ) : (
            <div className="space-y-3">
              {filteredSuggestions.map((item) => {
                const isUpvoted = upvotedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-start gap-4 transition-all hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    {/* Upvote Pillar */}
                    <button
                      type="button"
                      onClick={() => handleToggleUpvote(item.id)}
                      className={`px-3 py-2.5 rounded-2xl border flex flex-col items-center justify-center min-w-[56px] transition-all cursor-pointer shrink-0 ${
                        isUpvoted
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 text-indigo-600 dark:text-indigo-400 font-black shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-indigo-300'
                      }`}
                      title="Upvote this suggestion"
                    >
                      <ThumbsUp className={`w-4 h-4 mb-0.5 ${isUpvoted ? 'fill-indigo-600 dark:fill-indigo-400' : ''}`} />
                      <span className="text-xs font-mono font-black">{item.upvotes}</span>
                    </button>

                    {/* Details */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center flex-wrap gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                            item.status === 'Implemented'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800'
                              : item.status === 'In Progress'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {item.status === 'Implemented' ? '✓ Live Now' : item.status}
                        </span>
                        <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                          {item.category}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          • by {item.author} ({item.createdAt})
                        </span>
                      </div>

                      <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                        {item.title}
                      </h4>

                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>

                      {(item.actionTab || item.actionFont) && (
                        <div className="pt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playSelect();
                              if (item.actionFont) {
                                setFontFamily(item.actionFont);
                                setSubmitBanner(`Switched active font to ${item.actionFont.toUpperCase()}!`);
                                setTimeout(() => setSubmitBanner(null), 3000);
                              } else if (item.actionTab) {
                                onSelectTab(item.actionTab);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-extrabold transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{item.actionLabel || 'Try It Now'}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
