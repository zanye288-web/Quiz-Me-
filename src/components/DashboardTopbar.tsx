import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getSpringTransition, shouldAnimateUI } from '../utils/motionPresets';
import {
  Menu,
  Sparkles,
  Sliders,
  Volume2,
  VolumeX,
  FileCode,
  Plus,
  Sun,
  Moon,
  Flame,
  Award,
  BookOpen,
  Search,
  Command,
  HelpCircle,
  Cloud,
  LogIn,
  LogOut,
  User as UserIcon,
  Users,
  Upload,
  Timer,
  Radio,
  WifiOff,
  Music,
  Coins,
  ShieldCheck,
  Palette,
  Compass,
  Database,
  Zap,
  RefreshCw,
  CloudUpload,
  CheckCircle2,
  Bell,
  BellOff,
  Check,
  Trash2,
  Headphones,
  Languages,
} from 'lucide-react';
import {
  subscribeBackgroundSync,
  flushPendingSync,
  BackgroundSyncStatus,
} from '../services/backgroundSyncService';
import { DashboardTab } from './DashboardSidebar';
import { QuizResponse, UserStats, PersonaType } from '../types/quiz';
import type { AcademicProfile } from '../types/academicProfile';
import { GraduationCap } from 'lucide-react';
import {
  useTheme,
  GRAPHICS_MODE_CATALOG,
  UI_STYLE_CATALOG,
} from '../context/ThemeContext';
import { VISUAL_WORLDS } from '../utils/visualWorlds';
import { useAuth } from '../context/AuthContext';
import { usePomodoro } from '../context/PomodoroContext';
import { useFoundation } from '../context/FoundationContext';
import { useAccessibility } from '../context/AccessibilityContext';
import { audioEngine, soundFx } from '../utils/audioEngine';
import { isPerformanceModeActive, setPerformanceModeActive } from '../utils/deviceOptimization';
import { UserAvatar } from './UserAvatar';
import { AppLogo } from './AppLogo';
import { LottieBadge } from './animations/LottieBadge';
import { useMascotPreferences, MascotCharacter, MascotColorTheme, MascotAccessory } from './MascotAvatar';
import { getLevelProgress, getDailyRetentionCheckIn } from '../utils/levelingSystem';
import { getDailyEffortVerificationStatus } from '../utils/xpIntegrity';
import { loadMasteryProfile } from '../utils/adaptiveLearningEngine';
import {
  loadRetentionState,
  saveRetentionState,
  subscribeRetentionState,
  createDefaultNotificationPreferences,
} from '../services/retentionEngine';
import { saveRetentionStateToFirestore } from '../services/firestore';
import type { StudentRetentionState, NotificationFrequency, NotificationPreferences } from '../types/retention';

const RegionalClock = React.memo(() => {
  const [time, setTime] = React.useState<string>(() => {
    try {
      return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  });

  React.useEffect(() => {
    const timer = setInterval(() => {
      try {
        setTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch {
        // ignore
      }
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  if (!time) return null;
  return (
    <span className="hidden 2xl:inline text-[11px] font-mono font-bold tabular-nums text-slate-500 dark:text-slate-400">
      {time}
    </span>
  );
});

interface DashboardTopbarProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onToggleMobileSidebar: () => void;
  onOpenSettings: () => void;
  onOpenRawJsonModal?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenShortcuts?: () => void;
  onOpenProfileModal?: () => void;
  onOpenLevelRoadmap?: () => void;
  onOpenUploadQuiz?: () => void;
  onOpenSupabaseModal?: () => void;
  onOpenStarterTutorial?: () => void;
  onOpenVoiceStudio?: () => void;
  onOpenAccessibility?: () => void;
  activeQuiz: QuizResponse | null;
  stats: UserStats;
  soundEnabled: boolean;
  onToggleSound: () => void;
  persona: PersonaType;
  onPersonaChange?: (p: PersonaType) => void;
  academicProfile?: AcademicProfile | null;
  onOpenAcademicProfileModal?: () => void;
  hasDockedSidebar?: boolean;
}

export const DashboardTopbar: React.FC<DashboardTopbarProps> = ({
  activeTab,
  onSelectTab,
  onToggleMobileSidebar,
  onOpenSettings,
  onOpenRawJsonModal,
  onOpenCommandPalette,
  onOpenShortcuts,
  onOpenProfileModal,
  onOpenLevelRoadmap,
  onOpenUploadQuiz,
  onOpenStarterTutorial,
  onOpenVoiceStudio,
  onOpenAccessibility,
  activeQuiz,
  stats,
  soundEnabled,
  onToggleSound,
  persona,
  onPersonaChange,
  onOpenSupabaseModal,
  academicProfile,
  onOpenAcademicProfileModal,
  hasDockedSidebar = false,
}) => {
  const {
    resolvedTheme,
    toggleTheme,
    currentAccentConfig,
    graphicsMode,
    setGraphicsMode,
    rtxEnabled,
    setRtxEnabled,
    fpsCounterEnabled,
    setFpsCounterEnabled,
    setUiTheme,
    uiStyle,
    setUiStyle,
    currentDesignSystemMeta,
    activeWorld,
    activeWorldMeta,
    setActiveWorld,
    effectivePalette,
    reducedMotion,
    animationStyle,
  } = useTheme();
  const osReducedMotion = useReducedMotion();
  const { t, preferences, localeMeta } = useAccessibility();
  const canAnimate = shouldAnimateUI({
    reducedMotion: reducedMotion || preferences.reducedMotionOverride,
    animationStyle,
    graphicsMode,
    osReducedMotion,
  });
  const { isFoundationMode, toggleFoundationMode } = useFoundation();
  const [isThemeMenuOpen, setIsThemeMenuOpen] = React.useState(false);
  const themeMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    if (isThemeMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isThemeMenuOpen]);
  const { user, userProfile, isFirebaseConnected, isGuestMode, signInWithGoogle, exitGuestMode, logout, switchAccount } = useAuth();
  const { mascotCoins, mascotCharacter, mascotTheme, mascotAccessory } = useMascotPreferences();
  const {
    isOpen: isPomodoroOpen,
    toggleOpen: togglePomodoro,
    isRunning: isPomodoroRunning,
    timeLeft: pomodoroTimeLeft,
    formatTime: formatPomodoroTime,
    mode: pomodoroMode,
  } = usePomodoro();

  const [isOnline, setIsOnline] = React.useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [syncStatus, setSyncStatus] = React.useState<BackgroundSyncStatus | null>(null);
  const [showJustSynced, setShowJustSynced] = React.useState(false);
  const prevSyncedAtRef = React.useRef<string | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = React.useState(false);
  const [masteryProfile, setMasteryProfile] = React.useState(() => loadMasteryProfile());
  const [isPerfMode, setIsPerfMode] = React.useState(() => isPerformanceModeActive());

  React.useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeBackgroundSync((next) => {
      setSyncStatus(next);
      setIsOnline(next.isOnline);
      if (
        next.lastSyncedAt &&
        next.lastSyncedAt !== prevSyncedAtRef.current &&
        prevSyncedAtRef.current !== null &&
        next.lastSyncedCount > 0 &&
        next.pendingCount === 0
      ) {
        setShowJustSynced(true);
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => setShowJustSynced(false), 3500);
      }
      prevSyncedAtRef.current = next.lastSyncedAt;
    });
    return () => {
      if (hideTimer) clearTimeout(hideTimer);
      unsub();
    };
  }, []);

  React.useEffect(() => {
    const syncMastery = () => {
      const next = loadMasteryProfile();
      setMasteryProfile(next);
      if (next.equippedThemeBadge && next.equippedThemeBadge.includes('Golden')) {
        setUiTheme('sunset_manga');
      }
    };
    window.addEventListener('mastery-profile-updated', syncMastery);
    window.addEventListener('storage', syncMastery);
    return () => {
      window.removeEventListener('mastery-profile-updated', syncMastery);
      window.removeEventListener('storage', syncMastery);
    };
  }, [setUiTheme]);

  const persistAndSyncRetention = (updated: StudentRetentionState) => {
    const saved = saveRetentionState(updated);
    if (user?.uid && typeof navigator !== 'undefined' && navigator.onLine) {
      saveRetentionStateToFirestore(user.uid, saved).catch(() => {});
    }
  };

  const updateNotificationPrefs = (updater: (prev: NotificationPreferences) => NotificationPreferences) => {
    const current = loadRetentionState(academicProfile);
    const updated: StudentRetentionState = {
      ...current,
      notificationPrefs: updater(current.notificationPrefs || createDefaultNotificationPreferences(academicProfile)),
      updatedAt: new Date().toISOString(),
    };
    persistAndSyncRetention(updated);
  };

  const markNotificationRead = (id: string) => {
    const current = loadRetentionState(academicProfile);
    const updated: StudentRetentionState = {
      ...current,
      notifications: current.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      updatedAt: new Date().toISOString(),
    };
    persistAndSyncRetention(updated);
  };

  const markAllNotificationsRead = () => {
    const current = loadRetentionState(academicProfile);
    const updated: StudentRetentionState = {
      ...current,
      notifications: current.notifications.map((n) => ({ ...n, read: true })),
      updatedAt: new Date().toISOString(),
    };
    persistAndSyncRetention(updated);
  };

  const clearNotifications = () => {
    const current = loadRetentionState(academicProfile);
    const updated: StudentRetentionState = {
      ...current,
      notifications: [],
      updatedAt: new Date().toISOString(),
    };
    persistAndSyncRetention(updated);
  };

  const [isBgMusicPlaying, setIsBgMusicPlaying] = React.useState<boolean>(soundFx.isBgMusicPlaying);
  const [bgMusicEnabled, setBgMusicEnabled] = React.useState<boolean>(soundFx.bgMusicEnabled);
  const profileMenuRef = React.useRef<HTMLDivElement>(null);
  const [isNotifOpen, setIsNotifOpen] = React.useState(false);
  const [showNotifSettings, setShowNotifSettings] = React.useState(false);
  const notifMenuRef = React.useRef<HTMLDivElement>(null);
  const [retentionSnapshot, setRetentionSnapshot] = React.useState<StudentRetentionState>(() =>
    loadRetentionState(academicProfile)
  );

  React.useEffect(() => {
    setRetentionSnapshot(loadRetentionState(academicProfile));
    const unsub = subscribeRetentionState((next) => setRetentionSnapshot(next));
    return unsub;
  }, [academicProfile]);

  React.useEffect(() => {
    const handleClickOutsideNotif = (e: MouseEvent) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    if (isNotifOpen) {
      document.addEventListener('mousedown', handleClickOutsideNotif);
    }
    return () => document.removeEventListener('mousedown', handleClickOutsideNotif);
  }, [isNotifOpen]);

  const unreadNotifCount = React.useMemo(
    () => (retentionSnapshot.notifications || []).filter((n) => !n.read).length,
    [retentionSnapshot.notifications]
  );

  React.useEffect(() => {
    const unsub = soundFx.subscribeBgMusic(() => {
      setIsBgMusicPlaying(soundFx.isBgMusicPlaying);
      setBgMusicEnabled(soundFx.bgMusicEnabled);
    });
    return () => unsub();
  }, []);

  React.useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    if (isProfileMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isProfileMenuOpen]);

  const getPageInfo = () => {
    switch (activeTab) {
      case 'home':
        return {
          title: 'Learning Hub',
          subtitle: 'Mastery progress, daily missions & study goals',
        };
      case 'studio':
        return {
          title: 'Quiz Studio',
          subtitle: 'Create and launch an interactive quiz in seconds',
        };
      case 'exam':
        return {
          title: 'Official Exam Simulator',
          subtitle: 'Timed standardized mock papers across 19 global boards',
        };
      case 'past_papers':
        return {
          title: 'Past Papers Hub',
          subtitle: 'Browse past questions, mark schemes & exam reports',
        };
      case 'searcher':
        return {
          title: 'Global Quiz Searcher',
          subtitle: 'Discover verified community quizzes and creator decks',
        };
      case 'games':
        return {
          title: 'Quiz Arcade',
          subtitle: 'Word-Chain, Speed Math & Spelling Bee drills',
        };
      case 'notes':
        return {
          title: 'Study Workspace',
          subtitle: 'Notes, document reader, whiteboards & study guides',
        };
      case 'flashcards':
        return {
          title: 'Flashcard Drill',
          subtitle: 'Active-recall cards for definitions and formulas',
        };
      case 'gamma':
        return {
          title: 'Presentation Studio',
          subtitle: 'Interactive slide decks with polls and live checks',
        };
      case 'curricula':
        return {
          title: 'Quiz Deck Library',
          subtitle: 'Subject quiz decks across STEM, History & Humanities',
        };
      case 'community':
        return {
          title: 'Community Quiz Decks',
          subtitle: 'Play and review quizzes shared by learners and educators',
        };
      case 'live':
        return {
          title: 'Live Quiz Room',
          subtitle: 'Host or join real-time multiplayer quiz sessions',
        };
      case 'music':
        return {
          title: 'Focus Synth & Soundscapes',
          subtitle: 'Procedural ambient audio designed for deep focus',
        };
      case 'authoring':
        return {
          title: 'Quiz Creator Studio',
          subtitle: 'Build custom questions with mark schemes and live preview',
        };
      case 'suggestions':
        return {
          title: 'Topic Ideas & Feedback',
          subtitle: 'Request topics and vote on upcoming packs',
        };
      case 'achievements':
        return {
          title: 'Achievements & Badges',
          subtitle: 'Track unlocked mastery medals and milestones',
        };
      case 'analytics':
        return {
          title: 'Personal Statistics',
          subtitle: 'Accuracy trends, subject mastery & study streaks',
        };
      case 'history':
        return {
          title: 'Quiz History',
          subtitle: 'Review completed quizzes, answers & certificates',
        };
      case 'settings':
        return {
          title: 'Preferences & Settings',
          subtitle: 'Appearance, accessibility, audio & workspace options',
        };
      case 'runner':
        return {
          title: activeQuiz?.quiz_title || 'Live Quiz',
          subtitle: `${activeQuiz?.questions?.length || 0} Questions · ${activeQuiz?.difficulty || 'Intermediate'}`,
        };
      case 'complete':
        return {
          title: 'Quiz Summary',
          subtitle: 'Score breakdown, XP earned & question review',
        };
      case 'question_bank':
        return {
          title: 'Question Bank',
          subtitle: 'Verified question repository and variation engine',
        };
      default:
        return {
          title: 'QuizMe!',
          subtitle: 'Interactive Study & Assessment Workspace',
        };
    }
  };

  const page = getPageInfo();

  const handleThemeClick = () => {
    soundFx.playThemeToggle();
    toggleTheme();
  };

  const handleSoundClick = () => {
    onToggleSound();
  };

  const primaryNavItems: Array<{ id: DashboardTab; label: string; compactLabel?: string }> = [
    { id: 'home', label: t('nav.home.short') },
    { id: 'studio', label: t('nav.studio.short') },
    { id: 'past_papers', label: t('nav.past_papers'), compactLabel: t('nav.past_papers.short') },
    { id: 'exam', label: t('nav.exam.short') },
    { id: 'notes', label: t('nav.notes.short') },
  ];

  const lvlProg = getLevelProgress(stats.xp || 0, stats.streak || 1);
  const dailyCheck = getDailyRetentionCheckIn();
  const effortStatus = getDailyEffortVerificationStatus();

  return (
    <header
      className={`ds-topbar sticky top-0 z-20 w-full backdrop-blur-2xl border-b shadow-sm transition-colors ${
        currentDesignSystemMeta.navMode === 'floating_pill' ? 'ds-topbar-pill-frame' : ''
      }`}
      style={{
        backgroundColor: 'color-mix(in srgb, var(--qm-nav) 88%, transparent)',
        borderColor: 'var(--qm-border)',
        color: 'var(--qm-text)',
      }}
    >
      <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        {/* ZONE 1: Drawer Toggle & Brand Wordmark (or Active Context when Sidebar is Docked) */}
        <div className={`flex items-center gap-2.5 min-w-0 ${hasDockedSidebar ? 'lg:hidden shrink-0' : 'shrink-0'}`}>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onToggleMobileSidebar();
            }}
            className="flex items-center justify-center gap-1.5 h-8 min-w-[32px] px-2.5 rounded-lg border transition-colors cursor-pointer text-xs font-semibold whitespace-nowrap shrink-0 hover:brightness-95"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
            aria-label="Open All Modes & Game Menu"
            title="All Study Modes & Tools"
          >
            <Menu className="w-4 h-4 shrink-0" style={{ color: 'var(--qm-primary-text)' }} />
            <span className="hidden sm:inline">{t('nav.modes')}</span>
          </button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              soundFx.playClick();
              onSelectTab('home');
            }}
            className="h-8 flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center border border-black/15 dark:border-white/15 shadow-xs qm-cta-shimmer"
              style={{
                backgroundColor: effectivePalette.button,
                color: 'var(--qm-button-ink)',
              }}
            >
              <svg viewBox="0 0 32 32" fill="none" className="w-4 h-4 qm-icon-alive" aria-hidden="true">
                <path
                  d="M18.5 3L7 17.5H15.5L13.5 29L25 14.5H16.5L18.5 3Z"
                  fill="currentColor"
                  stroke="rgba(255,255,255,0.4)"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span
              className="text-sm font-extrabold tracking-tight"
              style={{ color: 'var(--qm-text)' }}
            >
              QuizMe!
            </span>
          </motion.button>
        </div>

        {hasDockedSidebar && (
          <div className="hidden lg:flex items-center gap-2.5 min-w-0 max-w-xs">
            <span
              className="text-sm font-bold tracking-tight truncate"
              style={{ color: 'var(--qm-text)' }}
            >
              {page.title}
            </span>
          </div>
        )}

        {/* ZONE 2: Single-Line Segmented Navigation (exact h-8 total height) */}
        <nav
          aria-label="Primary Quiz Navigation"
          className="hidden md:flex items-center gap-0.5 p-[3px] h-8 rounded-lg border shrink-0"
          style={{
            backgroundColor: 'var(--qm-surface)',
            borderColor: 'var(--qm-border)',
          }}
        >
          {primaryNavItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  soundFx.playEvent('ui.tab');
                  onSelectTab(item.id);
                }}
                className={`relative inline-flex h-[24px] items-center px-2.5 lg:px-3 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 z-0 transition-colors ${
                  isActive
                    ? preferences.avoidColorAloneIndicators
                      ? 'underline decoration-2 underline-offset-4'
                      : ''
                    : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border border-transparent'
                }`}
                style={
                  isActive
                    ? { color: 'var(--qm-button-ink)' }
                    : { color: 'var(--qm-text-secondary)' }
                }
              >
                {isActive && (
                  <motion.span
                    layoutId={canAnimate ? 'topbar-desktop-nav-pill' : undefined}
                    transition={getSpringTransition(animationStyle)}
                    className="absolute inset-0 rounded-md shadow-sm ring-1 ring-white/25 dark:ring-white/15 -z-10"
                    style={{ backgroundColor: 'var(--qm-button)' }}
                  />
                )}
                {item.compactLabel ? (
                  <>
                    <span className="xl:hidden">{item.compactLabel}</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </button>
            );
          })}
        </nav>

        {/* ZONE 3: Streamlined Status, Search, Display & Profile */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Streak + Level Summary */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              soundFx.playClick();
              onSelectTab('ascension');
            }}
            className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums hover:brightness-95"
            style={{
              backgroundColor: 'var(--qm-card)',
              borderColor: 'var(--qm-border)',
              color: 'var(--qm-text)',
            }}
            title={`Lv.${lvlProg.level} ${lvlProg.rank.title} · ${stats.xp.toLocaleString()} XP · ${effortStatus.verifiedCorrectToday}/${effortStatus.requiredCorrect} verified today`}
          >
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              {stats.streak > 0 ? (
                <LottieBadge name="fire" size={20} ariaLabel="Active streak" />
              ) : (
                <Flame className="w-3.5 h-3.5 qm-icon-flame" />
              )}
              <span>{stats.streak}d</span>
            </span>
            <span className="w-px h-3" style={{ backgroundColor: 'var(--qm-border)' }} />
            <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--qm-primary-text)' }}>
              <LottieBadge name="gem" size={16} ariaLabel="Level gem" />
              <span>Lv.{lvlProg.level}</span>
            </span>
          </motion.button>

          {/* Connectivity & Background Sync Status (shown only when offline, syncing, pending, or just synced) */}
          {(!isOnline || syncStatus?.isSyncing || (syncStatus?.pendingCount ?? 0) > 0 || showJustSynced) && (
            <button
              type="button"
              onClick={() => {
                if (isOnline && (syncStatus?.pendingCount ?? 0) > 0) {
                  void flushPendingSync({ force: true, reason: 'manual_click' });
                }
              }}
              className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                !isOnline
                  ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  : syncStatus?.isSyncing
                  ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                  : showJustSynced
                  ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  : 'border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 cursor-pointer hover:border-sky-500'
              }`}
              title={
                !isOnline
                  ? 'Offline mode — progress will sync when reconnected'
                  : syncStatus?.isSyncing
                  ? 'Syncing updates'
                  : showJustSynced
                  ? 'All progress synced'
                  : 'Sync pending updates'
              }
            >
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline tabular-nums">
                    {t('topbar.offline')}{(syncStatus?.pendingCount ?? 0) > 0 ? ` · ${syncStatus?.pendingCount}` : ''}
                  </span>
                </>
              ) : syncStatus?.isSyncing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  <span className="hidden sm:inline">{t('topbar.syncing')}</span>
                </>
              ) : showJustSynced ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{t('topbar.synced')}</span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline tabular-nums">{syncStatus?.pendingCount} pending</span>
                </>
              )}
            </button>
          )}

          {/* Search / Command Trigger */}
          {onOpenCommandPalette && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                soundFx.playEvent('ui.search');
                onOpenCommandPalette();
              }}
              className="w-8 h-8 flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title={`${t('topbar.search')} (Cmd + K)`}
              aria-label={t('topbar.search')}
            >
              <Search className="w-3.5 h-3.5" />
            </motion.button>
          )}

          {/* Unified Visual World, Display & Accessibility Switcher */}
          <div ref={themeMenuRef} className="relative flex items-center gap-1.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                soundFx.playClick();
                setIsThemeMenuOpen((prev) => !prev);
              }}
              className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title={`Display & Worlds: ${activeWorldMeta.name} (${currentDesignSystemMeta.name})`}
              aria-label="Open Visual Worlds & Accessibility Menu"
            >
              <span className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
                <span className="w-2 h-2 rounded-[3px]" style={{ backgroundColor: effectivePalette.primary }} />
                <span className="w-2 h-2 rounded-[3px]" style={{ backgroundColor: effectivePalette.secondary }} />
              </span>
              <span className="hidden 2xl:inline max-w-[105px] truncate">{activeWorldMeta.name}</span>
              <Palette className="w-3.5 h-3.5 2xl:hidden shrink-0" style={{ color: effectivePalette.primary }} />
            </motion.button>

            <motion.button
              type="button"
              id="theme-mode-toggle"
              whileTap={{ scale: 0.88, rotate: 20 }}
              onClick={handleThemeClick}
              className="w-8 h-8 flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title={resolvedTheme === 'dark' ? t('topbar.themeLight') : t('topbar.themeDark')}
              aria-label={resolvedTheme === 'dark' ? t('topbar.themeLight') : t('topbar.themeDark')}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400 qm-icon-alive" />
              ) : (
                <Moon className="w-3.5 h-3.5 qm-icon-alive" style={{ color: effectivePalette.primary }} />
              )}
            </motion.button>

            <AnimatePresence>
            {isThemeMenuOpen && (
              <motion.div
                key="topbar-theme-menu"
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={getSpringTransition(animationStyle)}
                className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto top-16 sm:top-full sm:mt-2 w-auto sm:w-[27rem] max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border p-4 z-50 space-y-3.5 shadow-2xl"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--qm-border)' }}>
                  <div>
                    <div className="text-xs font-bold">
                      Visual Worlds &amp; Display
                    </div>
                    <div className="text-[11px] opacity-75">
                      Theme, surface chemistry &amp; accessibility
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleThemeClick}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    {resolvedTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                  </button>
                </div>

                {onOpenAccessibility && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsThemeMenuOpen(false);
                      onOpenAccessibility();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer hover:brightness-95"
                    style={{
                      backgroundColor: 'var(--qm-surface)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Languages className="w-3.5 h-3.5 shrink-0" style={{ color: effectivePalette.primary }} />
                      <span className="truncate">{t('topbar.accessibility')} ({localeMeta.nativeName})</span>
                    </span>
                    <span className="text-[11px] font-mono opacity-75 shrink-0">Alt+A</span>
                  </button>
                )}

                {/* 11 Visual Worlds Quick Picker */}
                <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                  {VISUAL_WORLDS.map((w) => {
                    const isSelected = activeWorld === w.id;
                    const wPal = resolvedTheme === 'dark' ? w.dark : w.light;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          soundFx.playThemeToggle();
                          setActiveWorld(w.id, { animate: true, applyWorldDefaults: true });
                        }}
                        className="flex flex-col items-start p-2.5 rounded-xl border text-left transition-all cursor-pointer"
                        style={{
                          backgroundColor: isSelected ? `color-mix(in srgb, ${wPal.primary} 12%, ${wPal.card})` : wPal.surface,
                          borderColor: isSelected ? wPal.primary : wPal.border,
                          borderWidth: isSelected ? '2px' : '1px',
                          color: wPal.text,
                        }}
                      >
                        <div className="w-full flex items-center justify-between gap-1.5 mb-1">
                          <span className="text-[10px] font-mono font-bold opacity-70">{w.code}</span>
                          <span className="flex items-center gap-0.5 shrink-0">
                            {[wPal.primary, wPal.secondary, wPal.tertiary, wPal.accent].map((hex, i) => (
                              <span
                                key={i}
                                className="w-2.5 h-2.5 rounded-[3px] border border-black/15"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        </div>
                        <span className="text-xs font-extrabold leading-tight truncate w-full">
                          {w.name}
                        </span>
                        <span className="text-[10px] opacity-75 line-clamp-1 mt-0.5">
                          {w.category}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quick Footer Actions */}
                <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--qm-border)' }}>
                  <div className="flex flex-wrap gap-1">
                    {UI_STYLE_CATALOG.slice(0, 4).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          setUiStyle(st.id);
                        }}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer"
                        style={
                          uiStyle === st.id
                            ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)', borderColor: 'var(--qm-button)' }
                            : { backgroundColor: 'var(--qm-surface)', color: 'var(--qm-text)', borderColor: 'var(--qm-border)' }
                        }
                      >
                        {st.name}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsThemeMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor: 'var(--qm-button)',
                      color: 'var(--qm-button-ink)',
                    }}
                  >
                    Full Studio →
                  </button>
                </div>
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          {/* Smart Notification Center */}
          <div ref={notifMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setIsNotifOpen((prev) => !prev);
              }}
              className="relative w-8 h-8 flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title="Learning Notifications & Preferences"
              aria-label="Open Notification Center"
            >
              {retentionSnapshot.notificationPrefs?.enabled ? (
                <Bell className="w-4 h-4" />
              ) : (
                <BellOff className="w-4 h-4 opacity-50" />
              )}
              {unreadNotifCount > 0 && retentionSnapshot.notificationPrefs?.enabled && (
                <span
                  className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-[5px] text-[10px] font-bold tabular-nums flex items-center justify-center shadow-2xs"
                  style={{
                    backgroundColor: 'var(--qm-button)',
                    color: 'var(--qm-button-ink)',
                  }}
                >
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            <AnimatePresence>
            {isNotifOpen && (
              <motion.div
                key="topbar-notif-menu"
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={getSpringTransition(animationStyle)}
                className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto top-16 sm:top-full sm:mt-2 w-auto sm:w-96 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border shadow-xl z-50"
                style={{
                  backgroundColor: 'var(--qm-card)',
                  borderColor: 'var(--qm-border)',
                  color: 'var(--qm-text)',
                }}
              >
                <div
                  className="px-4 py-3 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: 'var(--qm-border)' }}
                >
                  <div>
                    <div className="text-xs font-bold">
                      Learning Reminders &amp; Milestones
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--qm-text-muted)' }}>
                      {retentionSnapshot.notificationPrefs?.enabled
                        ? `${retentionSnapshot.notificationPrefs.frequency.replace('_', ' ')} · Quiet ${retentionSnapshot.notificationPrefs.quietHoursStart}:00–${retentionSnapshot.notificationPrefs.quietHoursEnd}:00`
                        : 'Notifications paused'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowNotifSettings((prev) => !prev)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border transition-colors"
                      style={
                        showNotifSettings
                          ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)', borderColor: 'var(--qm-button)' }
                          : { backgroundColor: 'var(--qm-surface)', color: 'var(--qm-text)', borderColor: 'var(--qm-border)' }
                      }
                    >
                      {showNotifSettings ? 'Inbox' : 'Settings'}
                    </button>
                  </div>
                </div>

                {showNotifSettings ? (
                  <div className="p-4 space-y-3 text-xs max-h-80 overflow-y-auto">
                    {retentionSnapshot.notificationPrefs?.childSafeguardMode && (
                      <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-[11px]">
                        Child Safeguard active for your academic stage: capped at 2 calm educational reminders per day with zero countdown pressure.
                      </div>
                    )}

                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="font-semibold">Enable Notifications</span>
                      <input
                        type="checkbox"
                        checked={retentionSnapshot.notificationPrefs?.enabled ?? true}
                        onChange={(e) =>
                          updateNotificationPrefs((prev) => ({ ...prev, enabled: e.target.checked }))
                        }
                        className="w-4 h-4 accent-indigo-600"
                      />
                    </label>

                    <div className="space-y-1">
                      <div className="font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>Frequency</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['minimal', 'balanced', 'daily_digest'] as NotificationFrequency[]).map((freq) => {
                          const isSelectedFreq = retentionSnapshot.notificationPrefs?.frequency === freq;
                          return (
                            <button
                              key={freq}
                              type="button"
                              onClick={() =>
                                updateNotificationPrefs((prev) => ({ ...prev, frequency: freq }))
                              }
                              className="px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer"
                              style={
                                isSelectedFreq
                                  ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)', borderColor: 'var(--qm-button)' }
                                  : { backgroundColor: 'var(--qm-surface)', color: 'var(--qm-text)', borderColor: 'var(--qm-border)' }
                              }
                            >
                              {freq === 'daily_digest' ? 'Daily Digest' : freq.charAt(0).toUpperCase() + freq.slice(1)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="font-semibold block" style={{ color: 'var(--qm-text-secondary)' }}>Quiet Start (Hr)</span>
                        <select
                          value={retentionSnapshot.notificationPrefs?.quietHoursStart ?? 21}
                          onChange={(e) =>
                            updateNotificationPrefs((prev) => ({
                              ...prev,
                              quietHoursStart: Number(e.target.value),
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg border"
                          style={{
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }}
                        >
                          {Array.from({ length: 24 }, (_, h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}:00
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold block" style={{ color: 'var(--qm-text-secondary)' }}>Quiet End (Hr)</span>
                        <select
                          value={retentionSnapshot.notificationPrefs?.quietHoursEnd ?? 7}
                          onChange={(e) =>
                            updateNotificationPrefs((prev) => ({
                              ...prev,
                              quietHoursEnd: Number(e.target.value),
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg border"
                          style={{
                            backgroundColor: 'var(--qm-surface)',
                            borderColor: 'var(--qm-border)',
                            color: 'var(--qm-text)',
                          }}
                        >
                          {Array.from({ length: 24 }, (_, h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}:00
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--qm-border)' }}>
                      <div className="font-semibold" style={{ color: 'var(--qm-text-secondary)' }}>Categories</div>
                      {(
                        [
                          ['missions', 'Daily mission ready reminders'],
                          ['spacedRevision', 'Spaced revision due alerts'],
                          ['weeklyReport', 'Weekly progress summaries'],
                          ['milestones', 'Mastery & streak milestones'],
                          ['goals', 'Learning goal completions'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="flex items-center justify-between gap-2 cursor-pointer text-[11px]" style={{ color: 'var(--qm-text-secondary)' }}>
                          <span>{label}</span>
                          <input
                            type="checkbox"
                            checked={retentionSnapshot.notificationPrefs?.categories?.[key] ?? true}
                            onChange={(e) =>
                              updateNotificationPrefs((prev) => ({
                                ...prev,
                                categories: { ...prev.categories, [key]: e.target.checked },
                              }))
                            }
                            className="w-3.5 h-3.5 accent-indigo-600"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="max-h-72 overflow-y-auto divide-y" style={{ borderColor: 'var(--qm-border)' }}>
                      {(retentionSnapshot.notifications || []).length === 0 ? (
                        <div className="p-6 text-center text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                          No notifications right now. Complete a session or set a study goal to see updates here.
                        </div>
                      ) : (
                        retentionSnapshot.notifications.slice(0, 12).map((notif) => (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(notif.id);
                              setIsNotifOpen(false);
                              if (notif.actionTab) {
                                onSelectTab(notif.actionTab as DashboardTab);
                              } else {
                                onSelectTab('home');
                              }
                            }}
                            className="w-full text-left px-4 py-3 hover:brightness-95 transition-colors cursor-pointer"
                            style={{
                              backgroundColor: !notif.read
                                ? 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-card))'
                                : 'transparent',
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold" style={{ color: 'var(--qm-text)' }}>
                                {notif.title}
                              </span>
                              {!notif.read && (
                                <span
                                  className="w-2 h-2 rounded-[3px] shrink-0 mt-1"
                                  style={{ backgroundColor: 'var(--qm-primary)' }}
                                />
                              )}
                            </div>
                            <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--qm-text-secondary)' }}>
                              {notif.message}
                            </p>
                            {notif.actionLabel && (
                              <span className="inline-block mt-1 text-[11px] font-semibold" style={{ color: 'var(--qm-primary-text)' }}>
                                {notif.actionLabel} →
                              </span>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                    {(retentionSnapshot.notifications || []).length > 0 && (
                      <div className="px-4 py-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--qm-border)' }}>
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="flex items-center gap-1 hover:underline cursor-pointer"
                          style={{ color: 'var(--qm-text-secondary)' }}
                        >
                          <Check className="w-3 h-3" />
                          Mark all read
                        </button>
                        <button
                          type="button"
                          onClick={clearNotifications}
                          className="flex items-center gap-1 hover:text-rose-500 cursor-pointer"
                          style={{ color: 'var(--qm-text-muted)' }}
                        >
                          <Trash2 className="w-3 h-3" />
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}
            </AnimatePresence>
          </div>

          {/* Sound FX Toggle moved neatly inside Profile & Workspace dropdown */}

          {/* Resume Active Quiz */}
          {activeQuiz && activeTab !== 'runner' && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onSelectTab('runner');
              }}
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 border border-emerald-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Resume Quiz</span>
            </button>
          )}

          {(() => {
            const renderMenuItems = (guestModeView: boolean) => (
              <>
                {onPersonaChange && (
                  <div className="px-3 py-1.5 flex items-center justify-between text-xs">
                    <span style={{ color: 'var(--qm-text-muted)' }}>Perspective</span>
                    <div
                      className="flex items-center gap-1 p-0.5 rounded-lg border"
                      style={{ backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }}
                    >
                      {(['Student', 'Teacher'] as PersonaType[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            onPersonaChange(p);
                          }}
                          className="px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors"
                          style={
                            persona === p
                              ? { backgroundColor: 'var(--qm-button)', color: 'var(--qm-button-ink)' }
                              : { color: 'var(--qm-text-secondary)' }
                          }
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setIsProfileMenuOpen(false);
                    onOpenProfileModal?.();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-slate-500" />
                  <span>Scholar Profile &amp; Mascot</span>
                </button>

                {onOpenAcademicProfileModal && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen(false);
                      onOpenAcademicProfileModal();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <GraduationCap className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--qm-primary-text)' }} />
                      <span className="truncate">
                        {academicProfile?.isConfigured ? academicProfile.subLevelLabel : 'Academic Level & Board'}
                      </span>
                    </span>
                    <span className="text-[11px] shrink-0" style={{ color: 'var(--qm-text-muted)' }}>Edit</span>
                  </button>
                )}

                {onOpenAccessibility && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen(false);
                      onOpenAccessibility();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Languages className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--qm-primary-text)' }} />
                      <span>Accessibility &amp; Language</span>
                    </span>
                    <span className="text-[10px] font-mono font-semibold opacity-70 uppercase">{localeMeta.code}</span>
                  </button>
                )}

                <button
                  type="button"
                  id="sound-fx-toggle"
                  onClick={handleSoundClick}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 opacity-55 shrink-0" />
                    )}
                    <span>Sound Effects</span>
                  </span>
                  <span className={`text-[11px] font-semibold ${soundEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'opacity-60'}`}>
                    {soundEnabled ? 'On' : 'Muted'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleFoundationMode()}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Compass className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Foundation Scaffolding</span>
                  </span>
                  <span className={`text-[11px] font-semibold ${isFoundationMode ? 'text-amber-600 dark:text-amber-400' : 'opacity-60'}`}>
                    {isFoundationMode ? 'On' : 'Off'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const next = !isPerfMode;
                    setIsPerfMode(next);
                    setPerformanceModeActive(next);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Zap className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Low-End Eco Mode</span>
                  </span>
                  <span className={`text-[11px] font-semibold ${isPerfMode ? 'text-emerald-600 dark:text-emerald-400' : 'opacity-60'}`}>
                    {isPerfMode ? 'On' : 'Off'}
                  </span>
                </button>

                {!guestModeView && onOpenSupabaseModal && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen(false);
                      onOpenSupabaseModal();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--qm-primary-text)' }} />
                    <span>Database Sync &amp; Status</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setIsProfileMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5 opacity-65" />
                  <span>All Preferences &amp; Keybinds</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setIsProfileMenuOpen(false);
                    togglePomodoro();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Timer className="w-3.5 h-3.5 text-slate-500" />
                    <span>Pomodoro Focus Timer</span>
                  </span>
                  {isPomodoroRunning && (
                    <span className="font-mono text-[11px] tabular-nums text-amber-600 dark:text-amber-400">
                      {formatPomodoroTime(pomodoroTimeLeft)}
                    </span>
                  )}
                </button>

                {onOpenUploadQuiz && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen(false);
                      onOpenUploadQuiz();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>Import Quiz Dossier</span>
                  </button>
                )}

                {onOpenVoiceStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen(false);
                      onOpenVoiceStudio();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                  >
                    <Headphones className="w-3.5 h-3.5 text-emerald-500" />
                    <span>AI Voices Studio</span>
                  </button>
                )}

                {onOpenStarterTutorial && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen(false);
                      onOpenStarterTutorial();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Tutorial &amp; Customizer</span>
                  </button>
                )}

                {onOpenShortcuts && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen(false);
                      onOpenShortcuts();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                    <span>Keyboard Shortcuts (?)</span>
                  </button>
                )}
              </>
            );

            if (user) {
              return (
                <div ref={profileMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen((prev) => !prev);
                    }}
                    className="h-8 flex items-center gap-2 px-1.5 sm:pr-2.5 rounded-lg border transition-colors cursor-pointer hover:brightness-95"
                    style={{
                      backgroundColor: 'var(--qm-card)',
                      borderColor: 'var(--qm-border)',
                      color: 'var(--qm-text)',
                    }}
                    title="Player Profile & Workspace Menu"
                  >
                    <UserAvatar
                      displayName={userProfile?.displayName || user.displayName}
                      photoURL={
                        userProfile?.avatarType === 'icon' || userProfile?.avatarType === 'mascot'
                          ? null
                          : userProfile?.photoURL || user.photoURL
                      }
                      avatarType={userProfile?.avatarType}
                      avatarIcon={userProfile?.avatarIcon}
                      avatarBg={userProfile?.avatarBg}
                      mascotCharacter={(userProfile?.mascotCharacter as MascotCharacter) || mascotCharacter}
                      mascotTheme={(userProfile?.mascotTheme as MascotColorTheme) || mascotTheme}
                      equippedAccessory={(userProfile?.equippedAccessory as MascotAccessory) || mascotAccessory}
                      size="xs"
                    />
                    <div className="hidden xl:flex flex-col items-start leading-tight">
                      <span className="text-xs font-semibold max-w-[105px] truncate">
                        {userProfile?.displayName || user.displayName || 'Scholar'}
                      </span>
                      {masteryProfile.equippedTitle && (
                        <span className="text-[10px] font-medium truncate max-w-[105px]" style={{ color: 'var(--qm-primary-text)' }}>
                          {masteryProfile.equippedTitle}
                        </span>
                      )}
                    </div>
                  </button>

                  <AnimatePresence>
                  {isProfileMenuOpen && (
                    <motion.div
                      key="topbar-profile-menu-user"
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={getSpringTransition(animationStyle)}
                      className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-full sm:mt-2 w-[min(17rem,calc(100vw-1rem))] sm:w-64 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border shadow-xl p-2 z-50 space-y-1"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="px-3 py-2 border-b" style={{ borderColor: 'var(--qm-border)' }}>
                        <div className="text-sm font-bold truncate">
                          {userProfile?.displayName || user.displayName || 'Scholar'}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono tabular-nums" style={{ color: 'var(--qm-text-muted)' }}>
                          <span>{persona}</span>
                          <span aria-hidden="true">·</span>
                          <span>Lv.{lvlProg.level}</span>
                          <span aria-hidden="true">·</span>
                          <span>{stats.xp.toLocaleString()} XP</span>
                        </div>
                      </div>

                      {renderMenuItems(false)}

                      <div className="pt-1 border-t space-y-1" style={{ borderColor: 'var(--qm-border)' }}>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setIsProfileMenuOpen(false);
                            switchAccount();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          style={{ color: 'var(--qm-text-secondary)' }}
                        >
                          <Users className="w-3.5 h-3.5 opacity-60" />
                          <span>Switch Account</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setIsProfileMenuOpen(false);
                            logout();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                  </AnimatePresence>
                </div>
              );
            }

            if (isGuestMode) {
              return (
                <div ref={profileMenuRef} className="relative flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      void signInWithGoogle().catch(() => {
                        exitGuestMode();
                      });
                    }}
                    className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold shadow-2xs transition-all hover:brightness-110 cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--qm-button)',
                      color: 'var(--qm-button-ink)',
                    }}
                    title="Sign in with Google to sync progress to the cloud"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>Sign In</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setIsProfileMenuOpen((prev) => !prev);
                    }}
                    className="h-8 flex items-center gap-1.5 px-1.5 sm:pr-2.5 rounded-lg bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800/80 hover:border-amber-500 transition-colors cursor-pointer"
                    title="Guest Mode · Click for menu"
                  >
                    <UserAvatar
                      displayName="Guest"
                      avatarType="mascot"
                      mascotCharacter={mascotCharacter}
                      mascotTheme={mascotTheme}
                      equippedAccessory={mascotAccessory}
                      size="xs"
                    />
                    <span className="hidden md:inline text-xs font-semibold text-amber-900 dark:text-amber-200 whitespace-nowrap">
                      Guest
                    </span>
                  </button>

                  <AnimatePresence>
                  {isProfileMenuOpen && (
                    <motion.div
                      key="topbar-profile-menu-guest"
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={getSpringTransition(animationStyle)}
                      className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-full sm:mt-2 w-[min(17rem,calc(100vw-1rem))] sm:w-64 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border shadow-xl p-2 z-50 space-y-1"
                      style={{
                        backgroundColor: 'var(--qm-card)',
                        borderColor: 'var(--qm-border)',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="px-3 py-2 border-b space-y-1" style={{ borderColor: 'var(--qm-border)' }}>
                        <div className="text-sm font-bold">Guest Preview</div>
                        <p className="text-[11px] leading-snug" style={{ color: 'var(--qm-text-muted)' }}>
                          Saved locally. Sign in anytime to sync XP &amp; history.
                        </p>
                        <div className="flex items-center gap-1.5 pt-0.5 text-[11px] font-mono tabular-nums" style={{ color: 'var(--qm-primary-text)' }}>
                          <span>{persona}</span>
                          <span aria-hidden="true">·</span>
                          <span>Lv.{lvlProg.level}</span>
                          <span aria-hidden="true">·</span>
                          <span>{stats.xp.toLocaleString()} XP</span>
                        </div>
                      </div>

                      {renderMenuItems(true)}

                      <div className="pt-1 border-t space-y-1" style={{ borderColor: 'var(--qm-border)' }}>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setIsProfileMenuOpen(false);
                            void signInWithGoogle().catch(() => {
                              exitGuestMode();
                            });
                          }}
                          className="w-full h-9 flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-semibold transition-all hover:brightness-110 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--qm-button)',
                            color: 'var(--qm-button-ink)',
                          }}
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>Sign In with Google</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setIsProfileMenuOpen(false);
                            exitGuestMode();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          style={{ color: 'var(--qm-text-secondary)' }}
                        >
                          <LogOut className="w-3.5 h-3.5 opacity-60" />
                          <span>Return to Welcome Screen</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                  </AnimatePresence>
                </div>
              );
            }

            return null;
          })()}
        </div>
      </div>
    </header>
  );
};
