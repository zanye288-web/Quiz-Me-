import React from 'react';
import { motion } from 'motion/react';
import { MotionAccordion } from './animations/MotionPrimitives';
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
  LogIn,
  Activity,
  Bot,
  Link2,
  Frame,
  Globe,
  Building2,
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
  | 'ascension'
  | 'question_bank'
  | 'assistant'
  | 'operations'
  | 'integrations'
  | 'museum'
  | 'publishing'
  | 'customization'
  | 'exam_intelligence'
  | 'school';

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
  const { resolvedTheme, toggleTheme, currentAccentConfig, designSystem, currentDesignSystemMeta } = useTheme();
  const { user, userProfile, isGuestMode, signInWithGoogle, exitGuestMode } = useAuth();

  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>(() => {
    const defaults: Record<string, boolean> = {
      Learn: true,
      'Practice & Revise': true,
      'Compete & Play': false,
      'Create & Teach': false,
      'Insights & Personal': false,
    };
    try {
      const saved = localStorage.getItem('qol_sidebar_groups_v1');
      if (saved) {
        return { ...defaults, ...JSON.parse(saved) };
      }
    } catch {
      // ignore storage errors
    }
    return defaults;
  });

  const [expandedMoreGroups, setExpandedMoreGroups] = React.useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('qol_sidebar_more_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const PRIMARY_LIMIT_BY_GROUP: Record<string, number> = {
    Learn: 5,
    'Practice & Revise': 5,
    'Compete & Play': 4,
    'Create & Teach': 4,
    'Insights & Personal': 4,
  };

  const toggleGroupMore = (title: string) => {
    soundFx.playEvent('ui.select');
    setExpandedMoreGroups((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem('qol_sidebar_more_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const navigationSections = [
    {
      title: 'Learn',
      items: [
        {
          id: 'home' as DashboardTab,
          label: 'Learning Hub',
          shortLabel: 'Hub',
          icon: Home,
          badge: null,
          description: 'Personalized dashboard, daily missions, AI companion & topic mastery',
        },
        {
          id: 'notes' as DashboardTab,
          label: 'Study Workspace',
          shortLabel: 'Workspace',
          icon: FileText,
          badge: null,
          description: 'Rich notes, safe document reader, whiteboards, formulas, tables, concept maps & AI guides',
        },
        {
          id: 'assistant' as DashboardTab,
          label: 'AI Learning Assistant',
          shortLabel: 'AI Tutor',
          icon: Bot,
          badge: null,
          description: 'Grounded Socratic tutor, concept simplifier, worked examples, voice, diagrams & debates',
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
          id: 'curricula' as DashboardTab,
          label: 'Quiz Decks',
          shortLabel: 'Decks',
          icon: BookOpen,
          badge: null,
          description: 'Ready-to-play subject quiz decks across STEM & trivia',
        },
        {
          id: 'syllabus' as DashboardTab,
          label: 'Syllabus Tracker',
          shortLabel: 'Syllabus',
          icon: BookMarked,
          badge: null,
          description: 'Track official syllabuses, subtopic objectives & mastery',
        },
        {
          id: 'lab' as DashboardTab,
          label: 'Deep Learning Lab',
          shortLabel: 'Lab & 3D',
          icon: FlaskConical,
          badge: null,
          description: 'Interactive 3D models, Virtual Lab, simulations, formula grapher, voice/video tools & citations',
        },
      ],
    },
    {
      title: 'Practice & Revise',
      items: [
        {
          id: 'studio' as DashboardTab,
          label: 'Quiz Studio',
          shortLabel: 'Studio',
          icon: Sparkles,
          badge: null,
          description: 'Create & play an interactive quiz in seconds from notes, topics, or audio',
        },
        {
          id: 'past_papers' as DashboardTab,
          label: 'Past Papers',
          shortLabel: 'Papers',
          icon: GraduationCap,
          badge: null,
          description: 'Global exam papers, Checkpoint, WAEC, JAMB, IGCSE, SAT & AP/IB mock exams',
        },
        {
          id: 'exam_intelligence' as DashboardTab,
          label: 'Exam Intelligence',
          shortLabel: 'Exam Intel',
          icon: TrendingUp,
          badge: null,
          description: 'Historical pattern analyzer, topic ranking, pacing analysis & exam strategy',
        },
        {
          id: 'exam' as DashboardTab,
          label: 'Exam Simulator',
          shortLabel: 'Exam Sim',
          icon: GraduationCap,
          badge: null,
          description: 'Timed board-style mock examination builder',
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
          id: 'question_bank' as DashboardTab,
          label: 'Question Bank',
          shortLabel: 'Q-Bank',
          icon: Brain,
          badge: null,
          description: 'Centralized verified question bank, AI variations, validation & rotation engine',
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
          label: 'Oral Exam (Viva)',
          shortLabel: 'Oral',
          icon: Mic,
          badge: null,
          description: 'Defend your knowledge in a live verbal viva with the examiner',
        },
      ],
    },
    {
      title: 'Compete & Play',
      items: [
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
          description: 'Endless Tower, Boss Battles, Speedrun, Treasure Hunt, Last Standing & Versus',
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
          id: 'leaderboard' as DashboardTab,
          label: 'Leaderboards',
          shortLabel: 'Rankings',
          icon: Trophy,
          badge: null,
          description: 'Global Scholars Leaderboard by XP & quiz mastery',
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
      ],
    },
    {
      title: 'Create & Teach',
      items: [
        {
          id: 'authoring' as DashboardTab,
          label: 'Quiz Creator',
          shortLabel: 'Creator',
          icon: PlusCircle,
          badge: null,
          description: 'Create regular quizzes with answer keys, points & live preview',
        },
        {
          id: 'publishing' as DashboardTab,
          label: 'Creator & Course Studio',
          shortLabel: 'Publish',
          icon: Globe,
          badge: null,
          description: 'Courses, learning paths, marketplace, audio/video lessons, licensing & institution workspaces',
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
          id: 'scanner' as DashboardTab,
          label: 'Worksheet Scanner',
          shortLabel: 'Scanner',
          icon: Camera,
          badge: null,
          description: 'Photograph worksheets or exam papers and extract into interactive quizzes',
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
          id: 'customization' as DashboardTab,
          label: 'Export & File Studio',
          shortLabel: 'Files',
          icon: FolderDown,
          badge: null,
          description: 'Multi-format export, quiz import, offline downloads, storage manager, fonts & templates',
        },
        {
          id: 'classroom' as DashboardTab,
          label: 'Teacher Workspace',
          shortLabel: 'Classroom',
          icon: Users,
          badge: null,
          description: 'Manage classes, enrollments, scheduled assignments, marking, moderation & reports',
        },
        {
          id: 'school' as DashboardTab,
          label: 'School & Institutional',
          shortLabel: 'School',
          icon: Building2,
          badge: null,
          description: 'Isolated multi-campus school workspaces, departments, roles, bulk enrollment & institutional reports',
        },
        {
          id: 'workspace' as DashboardTab,
          label: 'Google Workspace',
          shortLabel: 'Workspace',
          icon: Layout,
          badge: null,
          description: 'Gmail, Google Classroom, Slides, Docs, Forms, Calendar, Tasks & Contacts',
        },
      ],
    },
    {
      title: 'Insights & Personal',
      items: [
        {
          id: 'analytics' as DashboardTab,
          label: 'Personal Statistics',
          shortLabel: 'Stats',
          icon: BarChart3,
          badge: null,
          description: 'Your quiz accuracy, streaks & XP radar',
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
          label: 'Concept Map',
          shortLabel: 'Concepts',
          icon: GitFork,
          badge: null,
          description: 'Interactive concept DAG to diagnose foundational prerequisite gaps',
        },
        {
          id: 'history' as DashboardTab,
          label: 'Quiz History',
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
          label: 'Ranks & Ascension',
          shortLabel: 'Ascension',
          icon: Crown,
          badge: null,
          description: 'Academic Ranks, Skill Trees, Quests & Titles',
        },
        {
          id: 'achievements' as DashboardTab,
          label: 'Achievements',
          shortLabel: 'Badges',
          icon: Award,
          badge: null,
          description: 'Unlock quiz medals, trophies & titles',
        },
        {
          id: 'museum' as DashboardTab,
          label: 'Learning Museum & Cards',
          shortLabel: 'Museum',
          icon: Frame,
          badge: null,
          description: 'Collectible Knowledge Cards, Showcase Rooms, Personal Museum, Study Worlds & Challenges',
        },
        {
          id: 'music' as DashboardTab,
          label: 'Focus Synth',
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
        {
          id: 'integrations' as DashboardTab,
          label: 'Data & Integrations',
          shortLabel: 'Integrations',
          icon: Link2,
          badge: null,
          description: 'Cloud sync, import/export wizard, calendar feeds, Learning API, webhooks, backups & plugins',
        },
        {
          id: 'operations' as DashboardTab,
          label: 'System Operations',
          shortLabel: 'Ops',
          icon: Activity,
          badge: null,
          description: 'System status, releases, moderation queue, appeals, incidents, support, orgs, localization, analytics & RBAC audits',
        },
        {
          id: 'settings' as DashboardTab,
          label: 'Settings',
          shortLabel: 'Settings',
          icon: Sliders,
          badge: null,
          description: 'Academic level, themes, sounds & preferences',
        },
      ],
    },
  ];

  const toggleGroup = (title: string) => {
    soundFx.playEvent('ui.select');
    setExpandedGroups((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem('qol_sidebar_groups_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleTabClick = (tab: DashboardTab) => {
    soundFx.playEvent('ui.tab');
    onSelectTab(tab);
  };

  const handleThemeToggle = () => {
    soundFx.playThemeToggle();
    toggleTheme();
  };

  return (
    <aside
      className={`ds-sidebar relative flex flex-col h-full border-r transition-all duration-200 z-30 select-none ${
        isCollapsed ? 'w-[68px]' : 'w-64'
      }`}
      style={{
        backgroundColor: 'var(--qm-nav)',
        borderColor: 'var(--qm-border)',
        color: 'var(--qm-text)',
      }}
    >
      {/* Navigation Header — aligned pixel-for-pixel to DashboardTopbar height */}
      <div
        className="h-14 px-3.5 border-b flex items-center justify-between shrink-0"
        style={{
          backgroundColor: 'var(--qm-surface)',
          borderColor: 'var(--qm-border)',
        }}
      >
        <button
          type="button"
          onClick={() => handleTabClick('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0"
        >
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-black/15 dark:border-white/15 transition-colors duration-150 shrink-0 shadow-xs"
            style={{
              backgroundColor: 'var(--qm-button)',
              color: 'var(--qm-button-ink)',
            }}
          >
            <svg viewBox="0 0 32 32" fill="none" className="w-4 h-4" aria-hidden="true">
              <path
                d="M18.5 3L7 17.5H15.5L13.5 29L25 14.5H16.5L18.5 3Z"
                fill="currentColor"
                stroke="rgba(255,255,255,0.4)"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          {!isCollapsed && (
            <div className="min-w-0">
              <span
                className="text-sm font-extrabold tracking-tight block leading-none truncate"
                style={{ color: 'var(--qm-text)' }}
              >
                QuizMe!
              </span>
              <span
                className="text-[10px] font-medium block mt-0.5 truncate"
                style={{ color: 'var(--qm-text-secondary)' }}
              >
                {currentDesignSystemMeta.name}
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
          className="w-8 h-8 flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 hover:brightness-95"
          style={{
            backgroundColor: 'var(--qm-card)',
            borderColor: 'var(--qm-border)',
            color: 'var(--qm-text-secondary)',
          }}
          title={isCollapsed ? 'Expand Menu' : 'Collapse Menu'}
          aria-label={isCollapsed ? 'Expand Menu' : 'Collapse Menu'}
        >
          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Main Categorized Navigation Sections */}
      <nav className="flex-1 px-3 py-3 space-y-3 overflow-y-auto scrollbar-none">
        {navigationSections.map((sec, secIdx) => {
          const hasActiveItem = sec.items.some((i) => i.id === activeTab);
          const isGroupOpen = isCollapsed || expandedGroups[sec.title] || hasActiveItem;
          const primaryLimit = PRIMARY_LIMIT_BY_GROUP[sec.title] ?? sec.items.length;
          const hasOverflow = !isCollapsed && sec.items.length > primaryLimit;
          const activeInOverflow = sec.items.slice(primaryLimit).some((i) => i.id === activeTab);
          const showAllInGroup = !hasOverflow || Boolean(expandedMoreGroups[sec.title]) || activeInOverflow;
          const visibleItems = showAllInGroup ? sec.items : sec.items.slice(0, primaryLimit);
          const overflowCount = sec.items.length - primaryLimit;

          return (
            <div key={sec.title} className="space-y-1">
              {!isCollapsed ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(sec.title)}
                  aria-expanded={isGroupOpen}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer opacity-75 hover:opacity-100"
                  style={{ color: 'var(--qm-text-secondary)' }}
                >
                  <span>{sec.title}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isGroupOpen ? '' : '-rotate-90'
                    }`}
                  />
                </button>
              ) : secIdx > 0 ? (
                <div className="my-2 border-t" style={{ borderColor: 'var(--qm-border)' }} />
              ) : null}

              <MotionAccordion isOpen={isGroupOpen} className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      id={`nav-tab-${item.id}`}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => handleTabClick(item.id)}
                      className={`w-full flex items-center ${isCollapsed ? 'justify-center px-1.5' : 'gap-2.5 px-2.5'} py-1.5 rounded-lg text-left cursor-pointer group relative border transition-colors z-0 ${
                        isActive
                          ? designSystem === 'futuristic_cyber'
                            ? 'font-mono font-semibold shadow-2xs'
                            : 'font-semibold shadow-2xs'
                          : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.05] font-medium'
                      }`}
                      style={
                        isActive
                          ? {
                              borderColor: 'color-mix(in srgb, var(--qm-button) 80%, var(--qm-border))',
                              color: 'var(--qm-button-ink)',
                            }
                          : { color: 'var(--qm-text)' }
                      }
                      title={`${item.label} — ${item.description}`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active-item-bg"
                          transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                          className="absolute inset-0 rounded-lg -z-10"
                          style={{ backgroundColor: 'var(--qm-button)' }}
                        />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isActive ? 'opacity-100 scale-105' : 'opacity-70 group-hover:opacity-100 group-hover:scale-105'
                        }`}
                      />

                      {!isCollapsed && (
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                          <span className="text-xs truncate">{item.label}</span>
                          {item.badge && (
                            <span className="text-[11px] font-mono font-semibold tabular-nums shrink-0 opacity-85">
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}
                    </motion.button>
                  );
                })}

                {hasOverflow && (
                  <button
                    type="button"
                    onClick={() => toggleGroupMore(sec.title)}
                    className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-medium opacity-75 hover:opacity-100 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                    style={{ color: 'var(--qm-text-secondary)' }}
                  >
                    <span>{showAllInGroup ? 'Show fewer' : `More tools (${overflowCount})`}</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-150 ${
                        showAllInGroup ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </MotionAccordion>
            </div>
          );
        })}

        {/* Active Quiz / Completed Scorecard Quick Jump */}
        {(activeQuiz || hasCompletedResults) && (
          <div className="pt-3 border-t space-y-1.5" style={{ borderColor: 'var(--qm-border)' }}>
            {activeQuiz && (
              <button
                type="button"
                onClick={() => handleTabClick('runner')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer border ${
                  activeTab === 'runner'
                    ? 'bg-emerald-600 border-emerald-600 text-white font-semibold shadow-xs'
                    : 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300/70 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60'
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
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer border font-semibold"
                style={
                  activeTab === 'complete'
                    ? {
                        backgroundColor: 'var(--qm-button)',
                        borderColor: 'var(--qm-button)',
                        color: 'var(--qm-button-ink)',
                      }
                    : {
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }
                }
              >
                <div
                  className={`p-1.5 rounded-lg shrink-0 ${
                    activeTab === 'complete'
                      ? 'bg-black/10 dark:bg-white/15 text-current'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  }`}
                >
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
      <div
        className="p-3 border-t space-y-2.5 shrink-0"
        style={{
          backgroundColor: 'var(--qm-surface)',
          borderColor: 'var(--qm-border)',
        }}
      >
        {isGuestMode && !user && !isCollapsed && (
          <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                Guest Preview
              </span>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  exitGuestMode();
                }}
                className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Exit
              </button>
            </div>
            <p className="text-[10px] text-amber-800/90 dark:text-amber-300/90 leading-snug">
              Progress is saved locally in your browser.
            </p>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                void signInWithGoogle().catch(() => {
                  exitGuestMode();
                });
              }}
              className="w-full h-8 flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-[11px] font-bold shadow-xs transition-all hover:brightness-110 cursor-pointer"
              style={{
                backgroundColor: 'var(--qm-button)',
                color: 'var(--qm-button-ink)',
              }}
            >
              <LogIn className="w-3 h-3 shrink-0" />
              <span>Sign In with Google</span>
            </button>
          </div>
        )}

        <UserStats
          stats={stats}
          isCollapsed={isCollapsed}
          onOpenAnalytics={() => handleTabClick('analytics')}
        />
      </div>
    </aside>
  );
};
