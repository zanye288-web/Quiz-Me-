import React from 'react';
import {
  Sparkles,
  BookOpen,
  BarChart3,
  History,
  Sliders,
  PlayCircle,
  Sun,
  Moon,
  PlusCircle,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Flame,
  Award,
  Crown,
  GraduationCap,
  Trophy,
  Upload,
  Radio,
  Layout,
  Users,
  FileText,
  Lightbulb,
  Music,
  Search,
  Gamepad2,
  FolderDown,
  Brain,
  Calendar,
  AlertTriangle,
  Camera,
  FlaskConical,
  BookMarked,
  FileEdit,
  GitFork,
  Mic,
  ShieldCheck,
  TrendingUp,
  Home,
} from 'lucide-react';
import { PersonaType, UserStats as UserStatsType, QuizResponse } from '../types/quiz';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { audioEngine, soundFx } from '../utils/audioEngine';
import { UserStats } from './UserStats';
import { UserAvatar } from './UserAvatar';
import { MascotAvatar } from './MascotAvatar';
import { AppLogo } from './AppLogo';

export type DashboardTab =
  | 'home'
  | 'studio'
  | 'fun_arcade'
  | 'workspace'
  | 'exam'
  | 'past_papers'
  | 'searcher'
  | 'games'
  | 'notes'
  | 'gamma'
  | 'flashcards'
  | 'curricula'
  | 'community'
  | 'live'
  | 'music'
  | 'authoring'
  | 'suggestions'
  | 'leaderboard'
  | 'achievements'
  | 'analytics'
  | 'history'
  | 'settings'
  | 'runner'
  | 'complete'
  | 'intelligence'
  | 'mistakes'
  | 'planner'
  | 'scanner'
  | 'lab'
  | 'syllabus'
  | 'written_examiner'
  | 'dependency_graph'
  | 'classroom'
  | 'oral_exam'
  | 'verification'
  | 'timeline'
  | 'ascension';

interface DashboardSidebarProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  persona: PersonaType;
  onPersonaChange: (p: PersonaType) => void;
  stats: UserStatsType;
  activeQuiz: QuizResponse | null;
  hasCompletedResults: boolean;
  onOpenSettings: () => void;
  onOpenProfileModal?: () => void;
  onOpenUploadQuiz?: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  historyCount: number;
}

export const DashboardSidebar: React.FC<DashboardSidebarProps> = ({
  activeTab,
  onSelectTab,
  persona,
  onPersonaChange,
  stats,
  activeQuiz,
  hasCompletedResults,
  onOpenSettings,
  onOpenProfileModal,
  onOpenUploadQuiz,
  isCollapsed,
  onToggleCollapse,
  historyCount,
}) => {
  const { resolvedTheme, toggleTheme, currentAccentConfig } = useTheme();
  const { user, userProfile } = useAuth();

  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({
    'Core Study Hubs': true,
    'More Study Tools': false,
  });

  const navigationSections = [
    {
      title: 'Core Study Hubs',
      items: [
        {
          id: 'home' as DashboardTab,
          label: 'My Learning Hub',
          shortLabel: 'Hub',
          icon: Home,
          badge: null,
          description: 'Personalized dashboard, daily missions, AI companion & topic mastery',
        },
        {
          id: 'studio' as DashboardTab,
          label: 'Quiz & AI Studio',
          shortLabel: 'Studio',
          icon: Sparkles,
          badge: null,
          description: 'Create & play an interactive quiz in seconds from notes, topics, or audio',
        },
        {
          id: 'past_papers' as DashboardTab,
          label: 'Past Papers & Exams',
          shortLabel: 'Exams',
          icon: GraduationCap,
          badge: null,
          description: 'Global exam papers, Checkpoint, WAEC, JAMB, IGCSE, SAT & AP/IB mock exams',
        },
        {
          id: 'mistakes' as DashboardTab,
          label: 'Mistakes & Revision',
          shortLabel: 'Revision',
          icon: AlertTriangle,
          badge: null,
          description: 'Review saved missed questions, inspect misconceptions & retry',
        },
        {
          id: 'settings' as DashboardTab,
          label: 'Profile & Settings',
          shortLabel: 'Profile',
          icon: Sliders,
          badge: null,
          description: 'Academic level, themes, sounds & preferences',
        },
      ],
    },
    {
      title: 'More Study Tools',
      items: [
        {
          id: 'exam' as DashboardTab,
          label: 'Exam Mode Simulator',
          shortLabel: 'Exam Sim',
          icon: GraduationCap,
          badge: null,
          description: 'Timed board-style mock examination builder',
        },
        {
          id: 'flashcards' as DashboardTab,
          label: 'Flashcard Drill',
          shortLabel: 'Cards',
          icon: Layers,
          badge: null,
          description: 'Flip active-recall spaced-repetition cards',
        },
        {
          id: 'notes' as DashboardTab,
          label: 'Notes Generator',
          shortLabel: 'Notes',
          icon: FileText,
          badge: null,
          description: 'Generate AI study notes, exam cheat sheets & practice checks',
        },
        {
          id: 'planner' as DashboardTab,
          label: 'Adaptive Planner',
          shortLabel: 'Planner',
          icon: Calendar,
          badge: null,
          description: 'Personalized exam countdown, spaced revision & daily timetable',
        },
        {
          id: 'written_examiner' as DashboardTab,
          label: 'Written Examiner',
          shortLabel: 'Written',
          icon: FileEdit,
          badge: null,
          description: 'AI Chief Examiner marks written answers with mark schemes & OCR',
        },
        {
          id: 'oral_exam' as DashboardTab,
          label: 'AI Oral Exam (Viva)',
          shortLabel: 'Oral',
          icon: Mic,
          badge: null,
          description: 'Defend your knowledge in a live verbal viva with the examiner',
        },
        {
          id: 'scanner' as DashboardTab,
          label: 'Worksheet Scanner',
          shortLabel: 'Scanner',
          icon: Camera,
          badge: null,
          description: 'Photograph worksheets or exam papers and extract into interactive quizzes',
        },
        {
          id: 'lab' as DashboardTab,
          label: 'Interactive STEM Lab',
          shortLabel: 'Lab',
          icon: FlaskConical,
          badge: null,
          description: 'Physics kinematics, Chemistry titration, Biology osmosis & Math grapher',
        },
        {
          id: 'syllabus' as DashboardTab,
          label: 'Live Syllabus Tracker',
          shortLabel: 'Syllabus',
          icon: BookMarked,
          badge: null,
          description: 'Track official syllabuses, subtopic objectives & mastery',
        },
        {
          id: 'intelligence' as DashboardTab,
          label: 'Learning Intelligence',
          shortLabel: 'Intelligence',
          icon: Brain,
          badge: null,
          description: 'Adaptive mastery loop, knowledge graph & gap diagnostics',
        },
        {
          id: 'dependency_graph' as DashboardTab,
          label: 'Knowledge Concept Map',
          shortLabel: 'Concepts',
          icon: GitFork,
          badge: null,
          description: 'Interactive concept DAG to diagnose foundational prerequisite gaps',
        },
        {
          id: 'curricula' as DashboardTab,
          label: 'Quiz Decks',
          shortLabel: 'Decks',
          icon: BookOpen,
          badge: null,
          description: 'Ready-to-play subject quiz decks across STEM & trivia',
        },
        {
          id: 'gamma' as DashboardTab,
          label: 'Presentation Maker',
          shortLabel: 'Slides',
          icon: Layout,
          badge: null,
          description: 'Interactive study presentations with polls, quizzes & export',
        },
        {
          id: 'live' as DashboardTab,
          label: 'Live Quiz Room',
          shortLabel: 'Live',
          icon: Radio,
          badge: null,
          description: 'Multiplayer live quiz battles with a room code',
        },
        {
          id: 'fun_arcade' as DashboardTab,
          label: 'Arcade Dojo',
          shortLabel: 'Arcade',
          icon: Gamepad2,
          badge: null,
          description: '1-Min Blitz, Boss Battles, Swipe Flashcards & Fortune Wheel',
        },
        {
          id: 'games' as DashboardTab,
          label: 'Word & Math Games',
          shortLabel: 'Games',
          icon: Gamepad2,
          badge: null,
          description: 'One by One Word-Chain, Math Quiz & Spelling Bee',
        },
        {
          id: 'community' as DashboardTab,
          label: 'Community Quizzes',
          shortLabel: 'Community',
          icon: Users,
          badge: null,
          description: 'Play quizzes shared by students & teachers',
        },
        {
          id: 'searcher' as DashboardTab,
          label: 'Quiz Searcher',
          shortLabel: 'Searcher',
          icon: Search,
          badge: null,
          description: 'Search AI-verified quizzes, leaderboards & creators',
        },
        {
          id: 'verification' as DashboardTab,
          label: 'Question Quality Audit',
          shortLabel: 'QC Audit',
          icon: ShieldCheck,
          badge: null,
          description: 'Audit questions for ambiguity, mark schemes & Bloom taxonomy',
        },
        {
          id: 'authoring' as DashboardTab,
          label: 'Quiz Forms Studio',
          shortLabel: 'Forms',
          icon: PlusCircle,
          badge: null,
          description: 'Create regular quizzes with answer keys, points & live preview',
        },
        {
          id: 'classroom' as DashboardTab,
          label: 'Classroom Workspace',
          shortLabel: 'Classroom',
          icon: Users,
          badge: null,
          description: 'Local device classroom prototype for assignments & codes',
        },
        {
          id: 'workspace' as DashboardTab,
          label: 'Google Workspace Hub',
          shortLabel: 'Workspace',
          icon: Layout,
          badge: null,
          description: 'Gmail, Google Classroom, Slides, Docs, Forms, Calendar, Tasks & Contacts',
        },
        {
          id: 'analytics' as DashboardTab,
          label: 'Player Stats',
          shortLabel: 'Stats',
          icon: BarChart3,
          badge: `${stats.totalQuestions > 0 ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100) : 0}%`,
          description: 'Your quiz accuracy, streaks & XP radar',
        },
        {
          id: 'history' as DashboardTab,
          label: 'Past Quizzes',
          shortLabel: 'History',
          icon: History,
          badge: historyCount > 0 ? String(historyCount) : null,
          description: 'Review past quizzes & certificates',
        },
        {
          id: 'timeline' as DashboardTab,
          label: 'Learning Timeline',
          shortLabel: 'Timeline',
          icon: TrendingUp,
          badge: null,
          description: 'Visual chronological log of examinations, vivas & milestones',
        },
        {
          id: 'ascension' as DashboardTab,
          label: 'Project Ascension',
          shortLabel: 'Ascension',
          icon: Crown,
          badge: null,
          description: 'Academic Ranks, Skill Trees, Quests & Titles',
        },
        {
          id: 'leaderboard' as DashboardTab,
          label: 'Scholars Leaderboard',
          shortLabel: 'Rankings',
          icon: Trophy,
          badge: null,
          description: 'Global Scholars Leaderboard by XP & quiz mastery',
        },
        {
          id: 'achievements' as DashboardTab,
          label: 'Trophies & Badges',
          shortLabel: 'Badges',
          icon: Award,
          badge: null,
          description: 'Unlock quiz medals, trophies & titles',
        },
        {
          id: 'music' as DashboardTab,
          label: 'Focus Synth Studio',
          shortLabel: 'Music',
          icon: Music,
          badge: null,
          description: 'Real-time procedural Web Audio study soundtracks & ambient focus tones',
        },
        {
          id: 'suggestions' as DashboardTab,
          label: 'Feedback & Ideas',
          shortLabel: 'Ideas',
          icon: Lightbulb,
          badge: null,
          description: 'Suggest features & upvote new quiz topics',
        },
      ],
    },
  ];

  const toggleGroup = (title: string) => {
    soundFx.playEvent('ui.select');
    setExpandedGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const handleTabClick = (tab: DashboardTab) => {
    soundFx.playEvent('ui.tab');
    onSelectTab(tab);
  };

  const handleThemeToggle = () => {
    soundFx.playThemeToggle();
    toggleTheme();
  };

  const iconTonePalette = [
    'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300',
    'bg-violet-100 dark:bg-violet-950/70 text-violet-600 dark:text-violet-300',
    'bg-cyan-100 dark:bg-cyan-950/70 text-cyan-600 dark:text-cyan-300',
    'bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-300',
    'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-300',
    'bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-300',
  ];

  return (
    <aside
      className={`relative flex flex-col h-full bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-r border-indigo-200/60 dark:border-indigo-900/40 transition-all duration-300 z-30 select-none ${
        isCollapsed ? 'w-20' : 'w-64 lg:w-72'
      }`}
    >
      {/* Navigation Header */}
      <div className="px-4 py-3 border-b border-indigo-200/50 dark:border-indigo-900/40 bg-gradient-to-r from-indigo-50/80 via-white to-cyan-50/60 dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-900 flex items-center justify-between min-h-[60px]">
        <button
          type="button"
          onClick={() => handleTabClick('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0"
        >
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 text-white flex items-center justify-center shadow-md shadow-indigo-500/25 border border-white/25 group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-200 shrink-0">
            <svg viewBox="0 0 32 32" fill="none" className="w-5 h-5" aria-hidden="true">
              <path
                d="M18.5 3L7 17.5H15.5L13.5 29L25 14.5H16.5L18.5 3Z"
                fill="currentColor"
                stroke="rgba(255,255,255,0.4)"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <circle cx="24.5" cy="7.5" r="2.2" fill="#FDE047" className="animate-sparkle-twinkle" />
            </svg>
          </span>
          {!isCollapsed && (
            <div className="min-w-0">
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white block leading-none truncate">
                QuizMe!
              </span>
              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 block mt-0.5 truncate">
                All Learning Modes
              </span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            onToggleCollapse();
          }}
          className="flex p-1.5 rounded-lg border border-indigo-200/70 dark:border-slate-800 bg-white/80 dark:bg-slate-900 text-slate-500 hover:text-indigo-600 dark:hover:text-white hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          title={isCollapsed ? 'Expand Menu' : 'Collapse Menu'}
          aria-label={isCollapsed ? 'Expand Menu' : 'Collapse Menu'}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Main Categorized Navigation Sections */}
      <nav className="flex-1 px-3 py-3 space-y-3 overflow-y-auto scrollbar-none">
        {navigationSections.map((sec, secIdx) => {
          const hasActiveItem = sec.items.some((i) => i.id === activeTab);
          const isGroupOpen = isCollapsed || expandedGroups[sec.title] || hasActiveItem;
          return (
            <div key={sec.title} className="space-y-1">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(sec.title)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-indigo-700/80 dark:text-indigo-300/80 hover:text-indigo-900 dark:hover:text-indigo-200 transition-colors cursor-pointer"
                >
                  <span>{sec.title}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isGroupOpen ? '' : '-rotate-90'
                    }`}
                  />
                </button>
              ) : secIdx > 0 ? (
                <div className="my-2 border-t border-slate-200 dark:border-slate-800" />
              ) : null}

              {isGroupOpen &&
                sec.items.map((item, itemIdx) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const toneClass = iconTonePalette[(secIdx * 3 + itemIdx) % iconTonePalette.length];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      id={`nav-tab-${item.id}`}
                      onClick={() => handleTabClick(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer group relative border ${
                        isActive
                          ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 border-indigo-500 text-white font-bold shadow-md shadow-indigo-500/25'
                          : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-indigo-50/70 dark:hover:bg-slate-900/90 hover:border-indigo-200/70 dark:hover:border-slate-800 font-semibold'
                      }`}
                      title={`${item.label} — ${item.description}`}
                    >
                      <div
                        className={`p-1.5 rounded-lg transition-transform duration-200 shrink-0 ${
                          isActive
                            ? 'bg-white/20 text-white shadow-xs scale-105'
                            : `${toneClass} group-hover:scale-110 group-hover:-rotate-6`
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      {!isCollapsed && (
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                          <span className="text-xs truncate">{item.label}</span>
                          {item.badge && (
                            <span
                              className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                                isActive
                                  ? 'text-indigo-100'
                                  : 'text-indigo-600 dark:text-indigo-400'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
            </div>
          );
        })}

        {/* Active Quiz / Completed Scorecard Quick Jump */}
        {(activeQuiz || hasCompletedResults) && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            {activeQuiz && (
              <button
                type="button"
                onClick={() => handleTabClick('runner')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer border ${
                  activeTab === 'runner'
                    ? 'bg-emerald-600 border-emerald-600 text-white font-semibold shadow-xs'
                    : 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60'
                }`}
              >
                <div className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'runner'
                    ? 'bg-white/15 text-white'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}>
                  <PlayCircle className="w-4 h-4" />
                </div>
                {!isCollapsed && (
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-semibold block truncate">Resume Live Quiz</span>
                    <span className="text-[11px] opacity-80 truncate block">
                      {activeQuiz.quiz_title}
                    </span>
                  </div>
                )}
              </button>
            )}

            {hasCompletedResults && (
              <button
                type="button"
                onClick={() => handleTabClick('complete')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer border ${
                  activeTab === 'complete'
                    ? 'bg-indigo-600 border-indigo-600 text-white font-semibold shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <div className={`p-1.5 rounded-lg shrink-0 ${
                  activeTab === 'complete'
                    ? 'bg-white/15 text-white'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}>
                  <Award className="w-4 h-4" />
                </div>
                {!isCollapsed && (
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-semibold block truncate">Quiz Scorecard</span>
                  </div>
                )}
              </button>
            )}
          </div>
        )}
      </nav>

      {/* Compact User Progress Gauge Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
        <UserStats
          stats={stats}
          isCollapsed={isCollapsed}
          onOpenAnalytics={() => handleTabClick('analytics')}
        />
      </div>
    </aside>
  );
};
