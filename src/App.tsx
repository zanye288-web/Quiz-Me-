import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { DashboardSidebar, DashboardTab } from './components/DashboardSidebar';
import { DashboardTopbar } from './components/DashboardTopbar';
import { IngestStudio } from './components/IngestStudio';
import { QuizRunner } from './components/QuizRunner';
import { QuizComplete } from './components/QuizComplete';
import { AskTutorDrawer } from './components/AskTutorDrawer';
import { LoginGate } from './components/LoginGate';
import { QuizzieCompanionWidget } from './components/QuizzieCompanionWidget';
import {
  calculateQuizMascotCoinsEarned,
  addMascotCoinsGlobal,
  getSavedMascotPreferences,
  syncMascotFaviconAndDesktopIcon,
} from './components/MascotAvatar';
import { STARTER_TUTORIAL_STORAGE_KEY } from './components/StarterTutorialModal';
import { ParticleBackgroundCanvas } from './components/ParticleBackgroundCanvas';
import { RtxLightingOverlay } from './components/RtxLightingOverlay';
import {
  LEVEL_SYSTEM_VERSION,
  LEVEL_RESET_STORAGE_KEY,
  calculateLevelFromXp,
  createFreshResetStats,
} from './utils/levelingSystem';
import { verifyAndCalculateQuizRewards } from './utils/xpIntegrity';
import { useTheme } from './context/ThemeContext';
import { Home, GraduationCap, Sparkles, BookOpen, Layers, BarChart3, Menu, Share2, Play, X, FileText } from 'lucide-react';
import { PersonaType, QuizResponse, Question, UserStats, AssessmentConfig, ExamFormatId } from './types/quiz';
import type { AcademicProfile, DifficultyTier } from './types/academicProfile';
import type { StudentRetentionState } from './types/retention';
import type { QuizHistoryRecord } from './components/HistoryView';
import type { ToolboxTab } from './components/superpowers/ExamToolboxModal';
import type { LiveSessionData } from './types/liveSession';
import {
  getSavedAcademicProfile,
  saveAcademicProfile,
  recordQuizOutcomesToPersonalProfile,
} from './utils/personalLearningIntelligence';
import { BadgeDefinition, BADGE_CATALOG } from './types/badges';
import { audioEngine, soundFx } from './utils/audioEngine';
import { speechEngine } from './utils/speech';
import { useAuth } from './context/AuthContext';
import { apiFetch } from './lib/apiClient';
import {
  subscribeQuizHistory,
  deleteQuizHistoryFromFirestore,
  clearAllQuizHistoryFromFirestore,
  subscribeQuizzes,
  saveQuizToFirestore,
  deleteQuizFromFirestore,
  getQuizFromFirestore,
  resetAllSignedInUsersLevelsInFirestore,
  saveRetentionStateToFirestore,
  fetchRetentionStateFromFirestore,
  SavedQuizDocument,
} from './services/firestore';
import {
  loadRetentionState,
  saveRetentionState,
  subscribeRetentionState,
  mergeCloudAndLocalRetentionState,
  ensureTodayMissions,
  ensureWeeklyChallenges,
  updateTopicMasteryFromSession,
  recordFlexibleStreakActivity,
  progressDailyMissions,
  progressWeeklyChallenges,
  evaluateSmartNotifications,
  pushMilestoneOrGoalNotification,
  logRetentionEvent,
  getLocalDateKey,
  TopicOutcomeInput,
} from './services/retentionEngine';
import { LearningHomeDashboard } from './components/LearningHomeDashboard';
import { detectSharedQuizInUrl, clearSharedQuizParamsFromUrl } from './utils/shareUtils';
import { FloatingExamToolkitDock } from './components/superpowers/FloatingExamToolkitDock';
import { MistakeNotebookView, saveMistakeToNotebook } from './components/MistakeNotebookView';
import { FoundationProvider } from './context/FoundationContext';
import { recordProgressionEvent } from './services/ascensionEngine';
import { subscribeRealtimeProgression } from './services/supabaseService';
import { isPerformanceModeActive, applyPerformanceModeClass } from './utils/deviceOptimization';

// Code-split heavy views and on-demand modals so initial bundle stays lean and fast
const CurriculumCatalog = lazy(() => import('./components/CurriculumCatalog').then((m) => ({ default: m.CurriculumCatalog })));
const CommunityFeed = lazy(() => import('./components/CommunityFeed').then((m) => ({ default: m.CommunityFeed })));
const AnalyticsDashboard = lazy(() => import('./components/AnalyticsDashboard').then((m) => ({ default: m.AnalyticsDashboard })));
const HistoryView = lazy(() => import('./components/HistoryView').then((m) => ({ default: m.HistoryView })));
const QuestionAuthoringStudio = lazy(() => import('./components/QuestionAuthoringStudio').then((m) => ({ default: m.QuestionAuthoringStudio })));
const RawJsonModal = lazy(() => import('./components/RawJsonModal').then((m) => ({ default: m.RawJsonModal })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const BadgeCelebrationModal = lazy(() => import('./components/BadgeCelebrationModal').then((m) => ({ default: m.BadgeCelebrationModal })));
const CommandPalette = lazy(() => import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const KeyboardShortcutsModal = lazy(() => import('./components/KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal })));
const ExamWorksheetModal = lazy(() => import('./components/ExamWorksheetModal').then((m) => ({ default: m.ExamWorksheetModal })));
const ProfileCustomizationModal = lazy(() => import('./components/ProfileCustomizationModal').then((m) => ({ default: m.ProfileCustomizationModal })));
const FlashcardStudio = lazy(() => import('./components/FlashcardStudio').then((m) => ({ default: m.FlashcardStudio })));
const GammaWorkspace = lazy(() => import('./components/GammaWorkspace').then((m) => ({ default: m.GammaWorkspace })));
const AchievementsView = lazy(() => import('./components/AchievementsView').then((m) => ({ default: m.AchievementsView })));
const GlobalScholarsLeaderboard = lazy(() => import('./components/GlobalScholarsLeaderboard').then((m) => ({ default: m.GlobalScholarsLeaderboard })));
const QuizUploadModal = lazy(() => import('./components/QuizUploadModal').then((m) => ({ default: m.QuizUploadModal })));
const LiveSessionHub = lazy(() => import('./components/live/LiveSessionHub').then((m) => ({ default: m.LiveSessionHub })));
const LiveSessionRoom = lazy(() => import('./components/live/LiveSessionRoom').then((m) => ({ default: m.LiveSessionRoom })));
const PomodoroTimerOverlay = lazy(() => import('./components/PomodoroTimerOverlay').then((m) => ({ default: m.PomodoroTimerOverlay })));
const IntelligentNotesHubView = lazy(() => import('./components/IntelligentNotesHubView').then((m) => ({ default: m.IntelligentNotesHubView })));
const ExamModeHubView = lazy(() => import('./components/ExamModeHubView').then((m) => ({ default: m.ExamModeHubView })));
const PastPapersHubView = lazy(() => import('./components/PastPapersHubView').then((m) => ({ default: m.PastPapersHubView })));
const SuggestionsHubView = lazy(() => import('./components/SuggestionsHubView').then((m) => ({ default: m.SuggestionsHubView })));
const MusicStudioView = lazy(() => import('./components/MusicStudioView').then((m) => ({ default: m.MusicStudioView })));
const QuizSearcherView = lazy(() => import('./components/QuizSearcherView').then((m) => ({ default: m.QuizSearcherView })));
const GamesArenaView = lazy(() => import('./components/GamesArenaView').then((m) => ({ default: m.GamesArenaView })));
const StarterTutorialModal = lazy(() => import('./components/StarterTutorialModal').then((m) => ({ default: m.StarterTutorialModal })));
const LevelRoadmapModal = lazy(() => import('./components/LevelRoadmapModal').then((m) => ({ default: m.LevelRoadmapModal })));
const AcademicProfileModal = lazy(() => import('./components/AcademicProfileModal').then((m) => ({ default: m.AcademicProfileModal })));
const ExamToolboxModal = lazy(() => import('./components/superpowers/ExamToolboxModal').then((m) => ({ default: m.ExamToolboxModal })));
const DiagnosticMasteryHeatmapModal = lazy(() => import('./components/superpowers/DiagnosticMasteryHeatmapModal').then((m) => ({ default: m.DiagnosticMasteryHeatmapModal })));
const AudioRevisionPodcastPlayer = lazy(() => import('./components/superpowers/AudioRevisionPodcastPlayer').then((m) => ({ default: m.AudioRevisionPodcastPlayer })));
const PrintableCheatSheetModal = lazy(() => import('./components/superpowers/PrintableCheatSheetModal').then((m) => ({ default: m.PrintableCheatSheetModal })));
const DataBackupSyncModal = lazy(() => import('./components/superpowers/DataBackupSyncModal').then((m) => ({ default: m.DataBackupSyncModal })));
const STEMLaboratoryModal = lazy(() => import('./components/superpowers/STEMLaboratoryModal').then((m) => ({ default: m.STEMLaboratoryModal })));
const HumanitiesLiteratureModal = lazy(() => import('./components/superpowers/HumanitiesLiteratureModal').then((m) => ({ default: m.HumanitiesLiteratureModal })));
const MathematicsSandboxModal = lazy(() => import('./components/superpowers/MathematicsSandboxModal').then((m) => ({ default: m.MathematicsSandboxModal })));
const ExamSimulationSuiteModal = lazy(() => import('./components/superpowers/ExamSimulationSuiteModal').then((m) => ({ default: m.ExamSimulationSuiteModal })));
const CandidateWellnessModal = lazy(() => import('./components/superpowers/CandidateWellnessModal').then((m) => ({ default: m.CandidateWellnessModal })));
const MnemonicsMemoryVaultModal = lazy(() => import('./components/superpowers/MnemonicsMemoryVaultModal').then((m) => ({ default: m.MnemonicsMemoryVaultModal })));
const LearningIntelligenceHubView = lazy(() => import('./components/LearningIntelligenceHubView').then((m) => ({ default: m.LearningIntelligenceHubView })));
const AdaptiveStudyPlannerView = lazy(() => import('./components/AdaptiveStudyPlannerView').then((m) => ({ default: m.AdaptiveStudyPlannerView })));
const SmartWorksheetScannerView = lazy(() => import('./components/SmartWorksheetScannerView').then((m) => ({ default: m.SmartWorksheetScannerView })));
const InteractiveLearningLabView = lazy(() => import('./components/InteractiveLearningLabView').then((m) => ({ default: m.InteractiveLearningLabView })));
const SyllabusTrackerView = lazy(() => import('./components/SyllabusTrackerView').then((m) => ({ default: m.SyllabusTrackerView })));
const WrittenAnswerExaminer = lazy(() => import('./components/WrittenAnswerExaminer').then((m) => ({ default: m.WrittenAnswerExaminer })));
const KnowledgeDependencyGraphView = lazy(() => import('./components/KnowledgeDependencyGraphView').then((m) => ({ default: m.KnowledgeDependencyGraphView })));
const ClassroomWorkspaceView = lazy(() => import('./components/ClassroomWorkspaceView').then((m) => ({ default: m.ClassroomWorkspaceView })));
const OralExaminationStudio = lazy(() => import('./components/OralExaminationStudio').then((m) => ({ default: m.OralExaminationStudio })));
const QuestionIntelligenceView = lazy(() => import('./components/QuestionIntelligenceView').then((m) => ({ default: m.QuestionIntelligenceView })));
const LearningTimelineView = lazy(() => import('./components/LearningTimelineView').then((m) => ({ default: m.LearningTimelineView })));
const FoundationExplorerModal = lazy(() => import('./components/superpowers/FoundationExplorerModal').then((m) => ({ default: m.FoundationExplorerModal })));
const SupabaseSyncModal = lazy(() => import('./components/SupabaseSyncModal').then((m) => ({ default: m.SupabaseSyncModal })));
const AscensionDashboardView = lazy(() => import('./components/ascension/AscensionDashboardView').then((m) => ({ default: m.AscensionDashboardView })));
const GoogleWorkspaceHub = lazy(() => import('./components/GoogleWorkspaceHub').then((m) => ({ default: m.GoogleWorkspaceHub })));
const FunArcadeHub = lazy(() => import('./components/FunArcadeHub').then((m) => ({ default: m.FunArcadeHub })));

const LazyViewFallback: React.FC = () => (
  <div className="min-h-[45vh] w-full flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
    <div className="w-8 h-8 rounded-full border-2 border-indigo-200 dark:border-indigo-900 border-t-indigo-600 dark:border-t-indigo-400 animate-spin" />
    <span className="text-xs font-bold tracking-wide">Loading workspace...</span>
  </div>
);
import {
  startBackgroundSyncService,
  stopBackgroundSyncService,
  notifyAuthReadyForSync,
  enqueueQuizCompletionSync,
  enqueueXpUpdateSync,
  getPendingSyncItems,
  removePendingQuizHistorySync,
  XpUpdateSyncItem,
  QuizCompletionSyncItem,
} from './services/backgroundSyncService';
import { deleteRelationalHistory, clearRelationalHistory } from './services/relationalDb';
import { syncHistoryToOffline } from './utils/offlineDataSync';
import { motion, useReducedMotion } from 'motion/react';
import { getViewTransitionProps, getSpringTransition, shouldAnimateUI } from './utils/motionPresets';

const STATS_STORAGE_KEY = 'quizme_assessment_stats_v3_revamped';
const CONFIG_STORAGE_KEY = 'quizme_assessment_config_v1';
const HISTORY_STORAGE_KEY = 'quizme_assessment_history_v1';

export default function App() {
  const {
    user,
    userProfile,
    isAuthLoading,
    syncStatsToCloud,
    syncAssessmentConfigToCloud,
    syncAcademicProfileToCloud,
  } = useAuth();
  const {
    ambientOrbsEnabled,
    glowEnabled,
    rtxEnabled,
    fpsCounterEnabled,
    graphicsMode,
    reducedMotion,
    animationStyle,
  } = useTheme();
  const osReducedMotion = useReducedMotion();
  const [isPerfMode, setIsPerfMode] = useState<boolean>(() => isPerformanceModeActive());
  const canAnimate = shouldAnimateUI({
    reducedMotion: reducedMotion || isPerfMode,
    animationStyle,
    graphicsMode,
    osReducedMotion,
  });
  const viewTransitionProps = getViewTransitionProps({
    reducedMotion: reducedMotion || isPerfMode,
    animationStyle,
    graphicsMode,
    osReducedMotion,
  });
  const [academicProfile, setAcademicProfile] = useState<AcademicProfile | null>(() =>
    getSavedAcademicProfile()
  );
  const [isAcademicModalOpen, setIsAcademicModalOpen] = useState<boolean>(false);

  useEffect(() => {
    applyPerformanceModeClass(isPerfMode);
    const handlePerfChange = (e: any) => {
      setIsPerfMode(Boolean(e.detail));
    };
    window.addEventListener('quizme-performance-mode-changed', handlePerfChange);
    return () => window.removeEventListener('quizme-performance-mode-changed', handlePerfChange);
  }, [isPerfMode]);

  // Start Background Sync Service (offline outbox + online reconnect listener)
  useEffect(() => {
    startBackgroundSyncService();
    return () => stopBackgroundSyncService();
  }, []);

  // Flush any pending offline quiz logs & XP updates once Firebase auth resolves
  useEffect(() => {
    if (user?.uid) {
      notifyAuthReadyForSync();
    }
  }, [user?.uid]);

  // Navigation & Workspace View State
  const [activeTab, setActiveTab] = useState<DashboardTab>('home');
  const [notesInitialTopic, setNotesInitialTopic] = useState<string>('');
  const [notesInitialExamFormat, setNotesInitialExamFormat] = useState<ExamFormatId | undefined>(undefined);
  const [isGeneratingTargetedQuiz, setIsGeneratingTargetedQuiz] = useState<boolean>(false);
  const [targetedQuizNotice, setTargetedQuizNotice] = useState<string | null>(null);
  const [retentionState, setRetentionState] = useState<StudentRetentionState>(() => {
    const base = loadRetentionState(academicProfile);
    const synced = ensureWeeklyChallenges(ensureTodayMissions(base, academicProfile), academicProfile);
    return synced;
  });
  const retentionStateRef = React.useRef<StudentRetentionState>(retentionState);
  useEffect(() => {
    retentionStateRef.current = retentionState;
  }, [retentionState]);

  const updateAndSyncRetentionState = useCallback(
    (next: StudentRetentionState) => {
      const saved = saveRetentionState(next);
      retentionStateRef.current = saved;
      setRetentionState(saved);
      if (user?.uid && typeof navigator !== 'undefined' && navigator.onLine) {
        saveRetentionStateToFirestore(user.uid, saved).catch(() => {});
      }
    },
    [user?.uid]
  );

  // Initialize daily/weekly missions, session telemetry, notifications, and live listener
  useEffect(() => {
    let curr = loadRetentionState(academicProfile);
    curr = ensureTodayMissions(curr, academicProfile);
    curr = ensureWeeklyChallenges(curr, academicProfile);
    curr = logRetentionEvent(curr, { type: 'session_active', feature: 'app_session' });
    curr = evaluateSmartNotifications(curr);
    saveRetentionState(curr);
    setRetentionState(curr);

    const unsub = subscribeRetentionState((updated) => {
      retentionStateRef.current = updated;
      setRetentionState(updated);
    });
    return unsub;
  }, [academicProfile]);

  // Merge cloud retention state when signed-in user changes
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    (async () => {
      const cloud = await fetchRetentionStateFromFirestore(user.uid);
      if (cancelled) return;
      const local = loadRetentionState(academicProfile);
      const merged = cloud ? mergeCloudAndLocalRetentionState(local, cloud) : local;
      const ready = evaluateSmartNotifications(
        ensureWeeklyChallenges(ensureTodayMissions(merged, academicProfile), academicProfile)
      );
      saveRetentionState(ready);
      setRetentionState(ready);
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        saveRetentionStateToFirestore(user.uid, ready).catch(() => {});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, academicProfile]);

  // Progress missions/challenges automatically when mistakes are reviewed or notes studied
  useEffect(() => {
    const handleMistakeReviewed = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const base = ensureWeeklyChallenges(ensureTodayMissions(retentionStateRef.current, academicProfile), academicProfile);
      const mRes = progressDailyMissions(base, {
        actionType: 'mistake_review',
        subject: detail.subject,
        topic: detail.topic,
        verifiedEffort: true,
      });
      const wcRes = progressWeeklyChallenges(mRes.updatedState, {
        actionType: 'mistake_review',
        subject: detail.subject,
        verifiedEffort: true,
      });
      const logged = logRetentionEvent(wcRes.updatedState, {
        type: 'mistake_reviewed',
        feature: 'mistake_notebook',
      });
      updateAndSyncRetentionState(logged);
    };

    const handleNotesStudied = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const base = ensureWeeklyChallenges(ensureTodayMissions(retentionStateRef.current, academicProfile), academicProfile);
      const mRes = progressDailyMissions(base, {
        actionType: 'notes',
        subject: detail.subject,
        topic: detail.topic,
        verifiedEffort: true,
      });
      const wcRes = progressWeeklyChallenges(mRes.updatedState, {
        actionType: 'notes',
        subject: detail.subject,
        verifiedEffort: true,
      });
      const logged = logRetentionEvent(wcRes.updatedState, {
        type: 'session_active',
        feature: 'intelligent_notes',
      });
      updateAndSyncRetentionState(logged);
    };

    window.addEventListener('quizme-mistake-reviewed', handleMistakeReviewed);
    window.addEventListener('quizme-notes-studied', handleNotesStudied);
    return () => {
      window.removeEventListener('quizme-mistake-reviewed', handleMistakeReviewed);
      window.removeEventListener('quizme-notes-studied', handleNotesStudied);
    };
  }, [academicProfile, updateAndSyncRetentionState]);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [customQuizzes, setCustomQuizzes] = useState<SavedQuizDocument[]>([]);
  const [activeLiveSession, setActiveLiveSession] = useState<{
    roomCode: string;
    initialData: LiveSessionData;
    isHost: boolean;
    currentUserId: string;
  } | null>(null);

  // Profile Customization Modal & Optional Onboarding State
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isLevelRoadmapOpen, setIsLevelRoadmapOpen] = useState<boolean>(false);
  const [isOptionalOnboarding, setIsOptionalOnboarding] = useState<boolean>(false);
  const [hasPromptedProfile, setHasPromptedProfile] = useState<boolean>(false);
  const [isFoundationExplorerOpen, setIsFoundationExplorerOpen] = useState<boolean>(false);
  const [isStarterTutorialOpen, setIsStarterTutorialOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STARTER_TUTORIAL_STORAGE_KEY) !== 'true';
    }
    return false;
  });

  // Sync personalized mascot favicon & desktop app icon on load
  useEffect(() => {
    const prefs = getSavedMascotPreferences();
    syncMascotFaviconAndDesktopIcon(prefs.character, prefs.theme, prefs.accessory);
  }, []);

  // Mandatory Academic Level onboarding on first login if unconfigured + cloud hydration
  useEffect(() => {
    if (userProfile?.academicProfile?.isConfigured) {
      setAcademicProfile(userProfile.academicProfile);
      saveAcademicProfile(userProfile.academicProfile);
    } else if (user && userProfile && !academicProfile?.isConfigured) {
      setIsAcademicModalOpen(true);
    }
  }, [user, userProfile, academicProfile?.isConfigured]);

  // Optional profile prompt on first login (only after academic calibration is configured)
  useEffect(() => {
    if (user && userProfile && academicProfile?.isConfigured && !hasPromptedProfile) {
      const sessionDismissed = sessionStorage.getItem(`quizme_profile_prompt_${user.uid}`);
      if (!userProfile.hasCustomizedProfile && !sessionDismissed) {
        setIsOptionalOnboarding(true);
        setIsProfileModalOpen(true);
        setHasPromptedProfile(true);
        sessionStorage.setItem(`quizme_profile_prompt_${user.uid}`, 'true');
      }
    }
  }, [user, userProfile, hasPromptedProfile, academicProfile?.isConfigured]);

  // Active Assessment Context
  const [persona, setPersona] = useState<PersonaType>('Student');
  const [activeQuiz, setActiveQuiz] = useState<QuizResponse | null>(null);
  const [quizResults, setQuizResults] = useState<{
    score: number;
    total: number;
    xpEarned: number;
    gemsEarned: number;
    timeSpentSeconds?: number;
    flaggedIds?: number[];
    fixedQuestionIds?: number[];
    summaryTags?: string[];
    integrityNotice?: string;
    answers: Array<{ questionId: number; isCorrect: boolean; userAnswer: string }>;
  } | null>(null);

  // Evaluation & Assessment Configuration
  const [assessmentConfig, setAssessmentConfig] = useState<AssessmentConfig>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          // fallback
        }
      }
    }
    return {
      mode: 'practice',
      feedbackTiming: 'instant',
      timeLimitMinutes: 0,
      passingScorePercent: 70,
      shuffleQuestions: false,
      allowHints: true,
    };
  });

  // User Performance Diagnostics & Benchmark Metrics (V3 Revamped Progression)
  const [stats, setStats] = useState<UserStats>(() => {
    if (typeof window !== 'undefined') {
      const hasResetV3 = localStorage.getItem(LEVEL_RESET_STORAGE_KEY) === 'true';
      if (!hasResetV3) {
        localStorage.setItem(LEVEL_RESET_STORAGE_KEY, 'true');
        localStorage.removeItem('quizme_assessment_stats_v2');
        const fresh = createFreshResetStats();
        localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      const saved = localStorage.getItem(STATS_STORAGE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed) {
            return {
              ...parsed,
              level: calculateLevelFromXp(parsed.xp || 0),
            };
          }
        } catch {
          // fallback
        }
      }
    }
    return createFreshResetStats();
  });
  const latestStatsRef = React.useRef<UserStats>(stats);
  useEffect(() => {
    latestStatsRef.current = stats;
  }, [stats]);

  // Assessment History Logs
  const [historyRecords, setHistoryRecords] = useState<QuizHistoryRecord[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          // fallback
        }
      }
    }
    return [];
  });

  // Audio configuration
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundFx.enabled);

  // Modal / Drawer States
  const [isTutorOpen, setIsTutorOpen] = useState<boolean>(false);
  const [tutorQuestion, setTutorQuestion] = useState<Question | null>(null);
  const [isJsonModalOpen, setIsJsonModalOpen] = useState<boolean>(false);
  const [jsonModalQuiz, setJsonModalQuiz] = useState<QuizResponse | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [celebratingBadge, setCelebratingBadge] = useState<BadgeDefinition | null>(null);

  // QoL Feature Modals
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState<boolean>(false);
  const [worksheetQuiz, setWorksheetQuiz] = useState<QuizResponse | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [uploadedQuizForAuthoring, setUploadedQuizForAuthoring] = useState<QuizResponse | null>(null);
  const [receivedSharedQuiz, setReceivedSharedQuiz] = useState<{
    quiz: QuizResponse;
    source: 'direct' | 'cloud';
  } | null>(null);

  // Ingest studio async state
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Superpowers Examination Suite Modals
  const [isExamToolboxOpen, setIsExamToolboxOpen] = useState<boolean>(false);
  const [toolboxInitialTab, setToolboxInitialTab] = useState<ToolboxTab>('formulas');
  const [isHeatmapOpen, setIsHeatmapOpen] = useState<boolean>(false);
  const [isPodcastOpen, setIsPodcastOpen] = useState<boolean>(false);
  const [isCheatSheetOpen, setIsCheatSheetOpen] = useState<boolean>(false);
  const [isBackupOpen, setIsBackupOpen] = useState<boolean>(false);
  const [isStemModalOpen, setIsStemModalOpen] = useState<boolean>(false);
  const [isHumanitiesModalOpen, setIsHumanitiesModalOpen] = useState<boolean>(false);
  const [isMathSandboxOpen, setIsMathSandboxOpen] = useState<boolean>(false);
  const [isExamSimOpen, setIsExamSimOpen] = useState<boolean>(false);
  const [isWellnessOpen, setIsWellnessOpen] = useState<boolean>(false);
  const [isMnemonicsOpen, setIsMnemonicsOpen] = useState<boolean>(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState<boolean>(false);

  // Global Keyboard Shortcuts (Cmd+K / Ctrl+K, ?)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Toggle Command Palette on Cmd+K or Ctrl+K
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        soundFx.playClick();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // Check if user is typing in an input / textarea / contenteditable
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable;

      if (!isInput) {
        // Toggle Shortcuts Cheatsheet on '?'
        if (e.key === '?' || (e.shiftKey && e.key === '/')) {
          e.preventDefault();
          soundFx.playClick();
          setIsShortcutsModalOpen((prev) => !prev);
          return;
        }

        // Quick open Calculator (Alt+C)
        if (e.altKey && e.key.toLowerCase() === 'c') {
          e.preventDefault();
          soundFx.playClick();
          setToolboxInitialTab('calculator');
          setIsExamToolboxOpen(true);
          return;
        }

        // Quick open Formula Booklet (Alt+F)
        if (e.altKey && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          soundFx.playClick();
          setToolboxInitialTab('formulas');
          setIsExamToolboxOpen(true);
          return;
        }

        // Quick open Working Scratchpad (Alt+S)
        if (e.altKey && e.key.toLowerCase() === 's') {
          e.preventDefault();
          soundFx.playClick();
          setToolboxInitialTab('scratchpad');
          setIsExamToolboxOpen(true);
          return;
        }

        // Quick open Diagnostic Topic Heatmap (Alt+H)
        if (e.altKey && e.key.toLowerCase() === 'h') {
          e.preventDefault();
          soundFx.playClick();
          setIsHeatmapOpen((prev) => !prev);
          return;
        }

        // Quick open Audio Revision Podcast (Alt+P)
        if (e.altKey && e.key.toLowerCase() === 'p') {
          e.preventDefault();
          soundFx.playClick();
          setIsPodcastOpen((prev) => !prev);
          return;
        }

        // Quick open OMR Bubble Sheet (Alt+O)
        if (e.altKey && e.key.toLowerCase() === 'o') {
          e.preventDefault();
          soundFx.playClick();
          setToolboxInitialTab('omr_sheet');
          setIsExamToolboxOpen(true);
          return;
        }

        // Quick open STEM Laboratory (Alt+L)
        if (e.altKey && e.key.toLowerCase() === 'l') {
          e.preventDefault();
          soundFx.playClick();
          setIsStemModalOpen((prev) => !prev);
          return;
        }

        // Quick open Humanities & Literature Suite (Alt+E)
        if (e.altKey && e.key.toLowerCase() === 'e') {
          e.preventDefault();
          soundFx.playClick();
          setIsHumanitiesModalOpen((prev) => !prev);
          return;
        }

        // Quick open Mathematics Sandbox (Alt+M)
        if (e.altKey && e.key.toLowerCase() === 'm') {
          e.preventDefault();
          soundFx.playClick();
          setIsMathSandboxOpen((prev) => !prev);
          return;
        }

        // Quick open JAMB CBT & Exam Dockets (Alt+J)
        if (e.altKey && e.key.toLowerCase() === 'j') {
          e.preventDefault();
          soundFx.playClick();
          setIsExamSimOpen((prev) => !prev);
          return;
        }

        // Quick open Candidate Wellness Coach (Alt+W)
        if (e.altKey && e.key.toLowerCase() === 'w') {
          e.preventDefault();
          soundFx.playClick();
          setIsWellnessOpen((prev) => !prev);
          return;
        }

        // Quick open Mnemonics Memory Vault (Alt+V)
        if (e.altKey && e.key.toLowerCase() === 'v') {
          e.preventDefault();
          soundFx.playClick();
          setIsMnemonicsOpen((prev) => !prev);
          return;
        }

        // Toggle Sound Mute on 'm' or 'M'
        if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          handleToggleSound();
          return;
        }

        // Quick open 1-on-1 AI Tutor on 't' or 'T'
        if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          soundFx.playClick();
          setIsTutorOpen((prev) => !prev);
          return;
        }

        // Quick jump to AI Study Notes on 'n' or 'N'
        if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          soundFx.playClick();
          setActiveTab('notes');
          return;
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Persistence effects
  useEffect(() => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  }, [stats]);

  useEffect(() => {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(assessmentConfig));
  }, [assessmentConfig]);

  useEffect(() => {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyRecords));
    void syncHistoryToOffline(historyRecords);
  }, [historyRecords]);

  // Sync state from cloud userProfile when authenticated & enforce V3 Level Reset
  useEffect(() => {
    if (userProfile) {
      if (userProfile.levelSystemVersion !== LEVEL_SYSTEM_VERSION) {
        const resetUserStats = createFreshResetStats({
          gems: userProfile.gems ?? 25,
          coins: userProfile.coins ?? 0,
          unlockedMascots: userProfile.unlockedMascots,
          unlockedAccessories: userProfile.unlockedAccessories,
          equippedAccessory: userProfile.equippedAccessory,
        });
        setStats(resetUserStats);
        if (user) {
          syncStatsToCloud(resetUserStats);
          resetAllSignedInUsersLevelsInFirestore(user.uid).catch(() => {});
        }
      } else {
        const pendingXp = getPendingSyncItems()
          .filter((item): item is XpUpdateSyncItem => item.type === 'xp_update' && item.userId === user?.uid)
          .reduce((maxXp, item) => Math.max(maxXp, item.newTotalXp), 0);
        const cloudXp = Math.max(userProfile.xp ?? 0, pendingXp);
        setStats((prev) => ({
          ...prev,
          streak: userProfile.streak ?? prev.streak,
          hearts: userProfile.hearts ?? prev.hearts,
          maxHearts: userProfile.maxHearts ?? prev.maxHearts,
          xp: cloudXp,
          gems: userProfile.gems ?? prev.gems,
          level: calculateLevelFromXp(cloudXp),
          quizzesCompleted: userProfile.quizzesCompleted ?? prev.quizzesCompleted,
          totalCorrect: userProfile.totalCorrect ?? prev.totalCorrect,
          totalQuestions: userProfile.totalQuestions ?? prev.totalQuestions,
          badges: userProfile.badges ?? prev.badges,
        }));
      }
      if (userProfile.assessmentConfig) {
        setAssessmentConfig((prev) => ({ ...prev, ...userProfile.assessmentConfig }));
      }
    }
  }, [userProfile, user]);

  // Subscribe to real quiz history from Firestore (preserving pending offline records)
  useEffect(() => {
    if (!user) return;
    const unsubscribe = subscribeQuizHistory(user.uid, (records) => {
      const pendingRecords = getPendingSyncItems()
        .filter((item): item is QuizCompletionSyncItem => item.type === 'quiz_completion' && item.userId === user.uid)
        .map((item) => item.record);
      const remoteIds = new Set(records.map((r) => r.id));
      const unsyncedOnly = pendingRecords.filter((r) => !remoteIds.has(r.id));
      setHistoryRecords([...unsyncedOnly, ...records]);
    });
    return () => unsubscribe();
  }, [user]);

  // Subscribe to community & cloud quizzes from Firestore
  useEffect(() => {
    const unsubscribe = subscribeQuizzes((quizzes) => {
      setCustomQuizzes(quizzes || []);
    });
    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  // Supabase Real-Time Cross-Session Progression Synchronization
  useEffect(() => {
    const activeUid = user?.uid || (typeof window !== 'undefined' ? localStorage.getItem('quizme_active_uid') || 'anonymous_scholar' : 'anonymous_scholar');
    if (user?.uid) {
      localStorage.setItem('quizme_active_uid', user.uid);
    }
    const unsubscribe = subscribeRealtimeProgression(activeUid, (remoteProg) => {
      if (remoteProg.cumulativeXp !== undefined && remoteProg.cumulativeXp > latestStatsRef.current.xp) {
        updateStats({
          xp: remoteProg.cumulativeXp,
          level: remoteProg.level,
          gems: remoteProg.gems,
        });
      }
    });
    return () => unsubscribe();
  }, [user?.uid]);

  // Detect shared quiz in URL (from peer share link)
  useEffect(() => {
    async function checkSharedQuiz() {
      const detected = detectSharedQuizInUrl();
      if (!detected) return;

      if (detected.type === 'data') {
        soundFx.playComplete();
        setReceivedSharedQuiz({ quiz: detected.quiz, source: 'direct' });
        clearSharedQuizParamsFromUrl();
      } else if (detected.type === 'cloudId') {
        try {
          const doc = await getQuizFromFirestore(detected.quizId);
          if (doc) {
            const reconstructed: QuizResponse = {
              app_name: 'Quiz Me!',
              persona: doc.persona || 'Student',
              quiz_title: doc.quiz_title,
              summary: doc.summary,
              difficulty: doc.difficulty,
              questions: doc.questions,
              study_guide: doc.study_guide,
              tags: doc.tags,
            };
            soundFx.playComplete();
            setReceivedSharedQuiz({ quiz: reconstructed, source: 'cloud' });
            clearSharedQuizParamsFromUrl();
          }
        } catch (e) {
          console.warn('Failed to load cloud shared quiz:', e);
        }
      }
    }

    checkSharedQuiz();
  }, []);

  const updateStats = (delta: Partial<UserStats>) => {
    const prev = latestStatsRef.current;
    const newXp = delta.xp !== undefined ? delta.xp : prev.xp;
    const xpDelta = Math.max(0, newXp - prev.xp);
    const newLevel = calculateLevelFromXp(newXp);
    const updated: UserStats = {
      ...prev,
      ...delta,
      level: newLevel,
    };
    latestStatsRef.current = updated;
    setStats(updated);

    if (user) {
      enqueueXpUpdateSync({
        userId: user.uid,
        xpDelta,
        newTotalXp: newXp,
        newLevel,
        statsSnapshot: updated,
      });
    }
  };

  const handleToggleSound = () => {
    const nextVal = !soundEnabled;
    setSoundEnabled(nextVal);
    soundFx.enabled = nextVal;
    if (nextVal) soundFx.playClick();
  };

  // Launch Targeted Calibrated Quiz via live /api/generate-quiz (replaces all hardcoded placeholder stubs)
  const launchTargetedCalibratedQuiz = async (params: {
    subject: string;
    topic: string;
    difficulty?: DifficultyTier;
    questionCount?: number;
  }) => {
    setTargetedQuizNotice(null);
    setIsGeneratingTargetedQuiz(true);
    try {
      const res = await apiFetch('/api/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          inputText: `Generate a focused ${params.questionCount || 8}-question assessment on "${params.topic}" in ${params.subject}. Ensure conceptual depth, varied question formats, and accurate mark-scheme explanations.`,
          subject: params.subject,
          difficulty: params.difficulty || 'Intermediate',
          questionCount: params.questionCount || 8,
          persona,
          academicProfile: academicProfile || null,
          enableQualityAssurance: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.quiz) {
        throw new Error(data.error || 'Could not generate targeted practice quiz right now.');
      }
      handleStartQuiz(data.quiz);
    } catch (err: any) {
      setTargetedQuizNotice(
        err?.message || 'Targeted quiz generation is currently unavailable. Check your connection or try Quiz Studio.'
      );
    } finally {
      setIsGeneratingTargetedQuiz(false);
    }
  };

  // Launch Assessment
  const handleStartQuiz = (quiz: QuizResponse) => {
    let questionsToRun = [...quiz.questions];
    if (assessmentConfig.shuffleQuestions) {
      questionsToRun = questionsToRun.sort(() => Math.random() - 0.5);
    }
    const updatedQuiz: QuizResponse = {
      ...quiz,
      questions: questionsToRun,
    };
    if (quiz.language) {
      speechEngine.setLanguage(quiz.language);
    }

    // Sync Timed Mode configuration from Quiz Forms Studio
    if (quiz.timedMode) {
      if (quiz.timerType === 'per_question') {
        setAssessmentConfig((prev) => ({
          ...prev,
          challengeMode: true,
          speedRoundMode: true,
          challengeTimerSeconds: quiz.perQuestionSeconds || 30,
        }));
      } else if (quiz.timerType === 'total') {
        const totalMins = quiz.timeLimitMinutes || 10;
        setAssessmentConfig((prev) => ({
          ...prev,
          timeLimitMinutes: totalMins,
          maxTimeMinutes: totalMins,
          timerRangeEnabled: true,
        }));
      }
    }

    try {
      const startedState = logRetentionEvent(retentionStateRef.current, {
        type: 'quiz_started',
        feature: 'quiz_runner',
      });
      updateAndSyncRetentionState(startedState);
    } catch {}

    setActiveQuiz(updatedQuiz);
    setQuizResults(null);
    setActiveTab('runner');
    setIsMobileSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Complete Assessment
  const handleFinishQuiz = (results: {
    quiz: QuizResponse;
    answers: Array<{ questionId: number; isCorrect: boolean; userAnswer: string }>;
    score: number;
    total: number;
    xpEarned: number;
    gemsEarned: number;
    timeSpentSeconds: number;
    flaggedIds: number[];
  }) => {
    setIsFocusMode(false);
    setQuizResults(results);
    setActiveTab('complete');

    // Record session history
    const percent = Math.round((results.score / results.total) * 100);
    const recordId = `record_${Date.now()}`;

    // Update unified Personal Learning Intelligence Profile (slips vs conceptual gaps & prerequisites)
    try {
      const outcomes = results.answers.map((ans) => {
        const q = results.quiz.questions?.find((item) => item.id === ans.questionId);
        return {
          topic: q?.topic || results.quiz.quiz_title,
          subject: q?.subject || results.quiz.subject || results.quiz.tags?.[0] || 'General',
          question: q?.question || `Question ${ans.questionId}`,
          userAnswer: ans.userAnswer || '',
          correctAnswer: q?.correct_answer || '',
          isCorrect: ans.isCorrect,
        };
      });
      recordQuizOutcomesToPersonalProfile(outcomes);
    } catch (e) {
      console.warn('Notice updating personal learning profile:', e);
    }

    // Auto-save incorrect answers to Mistake Notebook for targeted remediation
    try {
      results.answers.forEach((ans) => {
        if (!ans.isCorrect && ans.userAnswer && ans.userAnswer !== '(Time Expired)') {
          const matchedQ = results.quiz.questions?.find((q) => q.id === ans.questionId);
          if (matchedQ) {
            saveMistakeToNotebook({
              quizTitle: results.quiz.quiz_title,
              subject: results.quiz.subject || matchedQ.subject || results.quiz.tags?.[0] || 'General Studies',
              topic: matchedQ.topic || results.quiz.quiz_title,
              question: matchedQ.question,
              userAnswer: ans.userAnswer,
              correctAnswer: matchedQ.correct_answer,
              explanation: matchedQ.explanation || 'Verified conceptual answer rationale.',
              misconceptionReason: `Selected "${ans.userAnswer}" instead of "${matchedQ.correct_answer}".`,
              options: matchedQ.options,
            });
          }
        }
      });
    } catch (e) {
      console.warn('Notice auto-saving mistakes to notebook:', e);
    }

    // Check pre-existing badge statuses
    const preUnlockedIds = new Set(
      BADGE_CATALOG.filter((b) => b.checkUnlocked(stats)).map((b) => b.id)
    );

    // Calculate effort-verified, zero-loophole XP & Gems (prevents 0-score, button-mashing, and repeat-quiz farming)
    const answeredCount = results.answers.filter(
      (a) => a.userAnswer && a.userAnswer.trim().length > 0 && a.userAnswer !== '(Time Expired)'
    ).length;

    const retentionRewards = verifyAndCalculateQuizRewards({
      quiz: results.quiz,
      score: results.score,
      total: results.total,
      answeredCount,
      timeSpentSeconds: results.timeSpentSeconds,
      difficulty: results.quiz.difficulty,
      streak: stats.streak,
      level: stats.level,
      speedBonusXp: Math.max(0, results.xpEarned - results.score * 15),
    });

    const effectiveXpEarned = retentionRewards.totalXpEarned;
    const effectiveGemsEarned = retentionRewards.gemsEarned;

    const newRecord: QuizHistoryRecord = {
      id: recordId,
      quizTitle: results.quiz.quiz_title,
      date: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      score: results.score,
      total: results.total,
      percentage: percent,
      timeSpentSeconds: results.timeSpentSeconds,
      xpEarned: effectiveXpEarned,
      difficulty: results.quiz.difficulty,
      persona,
      quizData: results.quiz,
      flaggedCount: results.flaggedIds ? results.flaggedIds.length : 0,
      answers: results.answers,
    };

    setHistoryRecords((prev) => [newRecord, ...prev]);

    // Award challenging Mascot Coins ONLY if verified effort and 80%+ quiz mastery
    const coinReward = retentionRewards.isVerifiedEffort
      ? calculateQuizMascotCoinsEarned(
          results.score,
          results.total,
          results.quiz.difficulty,
          stats.streak
        )
      : { coins: 0, reason: 'Replay / unverified' };
    const updatedCoins =
      coinReward.coins > 0
        ? addMascotCoinsGlobal(coinReward.coins)
        : getSavedMascotPreferences().coins;

    setQuizResults({
      ...results,
      xpEarned: effectiveXpEarned,
      gemsEarned: effectiveGemsEarned,
      summaryTags: retentionRewards.summaryTags,
      integrityNotice: retentionRewards.integrityNotice,
    });

    const newTotalXp = stats.xp + effectiveXpEarned;
    const updatedNewStats: UserStats = {
      ...stats,
      totalCorrect: stats.totalCorrect + retentionRewards.newlyCreditedCorrect,
      totalQuestions:
        stats.totalQuestions + (retentionRewards.isVerifiedEffort ? results.total : 0),
      quizzesCompleted:
        stats.quizzesCompleted + (retentionRewards.isVerifiedEffort && results.score > 0 ? 1 : 0),
      xp: newTotalXp,
      gems: stats.gems + effectiveGemsEarned,
      coins: updatedCoins,
      level: calculateLevelFromXp(newTotalXp),
    };

    latestStatsRef.current = updatedNewStats;
    setStats(updatedNewStats);

    // Audio cue for quiz mastery
    if (percent === 100) {
      soundFx.playEvent('quiz.personal_best');
    }

    // Detect level up
    if (updatedNewStats.level > stats.level) {
      soundFx.queueReward('ascension.level_up', `Scholar Rank ${updatedNewStats.level}`);
    }

    // Detect newly unlocked badge
    const newlyUnlocked = BADGE_CATALOG.find(
      (b) => !preUnlockedIds.has(b.id) && b.checkUnlocked(updatedNewStats)
    );

    if (newlyUnlocked) {
      soundFx.queueReward('ascension.achievement', newlyUnlocked.title);
      setTimeout(() => {
        setCelebratingBadge(newlyUnlocked);
      }, 700);
    }

    // Trigger Project Ascension authoritative progression engine
    let updatedAscensionProfile: ReturnType<typeof recordProgressionEvent>['updatedProfile'] | undefined;
    try {
      const progressionResult = recordProgressionEvent({
        type: 'quiz_completed',
        quizTitle: results.quiz.quiz_title,
        subject: results.quiz.tags?.[0] || 'General Studies',
        topic: results.quiz.questions?.[0]?.topic || results.quiz.quiz_title,
        score: results.score,
        total: results.total,
        accuracy: percent,
        timeSpentSeconds: results.timeSpentSeconds,
        difficulty: results.quiz.difficulty || 'Intermediate',
        answeredCount,
      });
      updatedAscensionProfile = progressionResult.updatedProfile;
    } catch (e) {
      console.warn('Notice updating Project Ascension engine:', e);
    }

    // Update Unified Retention Engine (5-Stage Topic Mastery, Flexible Streak, Missions, Challenges & Outcomes)
    try {
      const primarySubject = results.quiz.subject || results.quiz.tags?.[0] || 'General Studies';
      const topicOutcomes: TopicOutcomeInput[] = results.answers.map((ans) => {
        const matchedQ = results.quiz.questions?.find((item) => item.id === ans.questionId);
        return {
          subject: matchedQ?.subject || primarySubject,
          topic: matchedQ?.topic || results.quiz.quiz_title,
          difficulty: (results.quiz.difficulty as DifficultyTier) || 'Intermediate',
          isCorrect: ans.isCorrect,
        };
      });

      const masteryRes = updateTopicMasteryFromSession(
        ensureWeeklyChallenges(ensureTodayMissions(retentionStateRef.current, academicProfile), academicProfile),
        topicOutcomes
      );

      const streakRes = recordFlexibleStreakActivity(masteryRes.updatedState);
      const missionsRes = progressDailyMissions(streakRes.updatedState, {
        actionType: 'quiz',
        subject: primarySubject,
        topic: results.quiz.questions?.[0]?.topic || results.quiz.quiz_title,
        accuracyPercent: percent,
        questionsCount: results.total,
        verifiedEffort: retentionRewards.isVerifiedEffort,
      });
      const challengeRes = progressWeeklyChallenges(missionsRes.updatedState, {
        actionType: 'quiz',
        subject: primarySubject,
        accuracyPercent: percent,
        verifiedEffort: retentionRewards.isVerifiedEffort,
      });

      const todayKey = getLocalDateKey();
      let nextRetState = challengeRes.updatedState;
      if (effectiveXpEarned > 0) {
        nextRetState = {
          ...nextRetState,
          weeklyXpByDate: {
            ...nextRetState.weeklyXpByDate,
            [todayKey]: (nextRetState.weeklyXpByDate[todayKey] || 0) + effectiveXpEarned,
          },
        };
      }

      nextRetState = logRetentionEvent(nextRetState, {
        type: 'quiz_completed',
        feature: 'quiz_runner',
        studySeconds: results.timeSpentSeconds,
        accuracyPercent: percent,
      });

      for (const imp of masteryRes.improvedTopics) {
        nextRetState = logRetentionEvent(nextRetState, {
          type: 'mastery_improved',
          feature: 'topic_mastery',
          masteryDelta: 1,
        });
        if (masteryRes.newlyMasteredTopics.includes(imp)) {
          nextRetState = pushMilestoneOrGoalNotification(nextRetState, {
            dedupKey: `mastered::${imp}`,
            category: 'milestone',
            title: 'Stage 5 Topic Mastered!',
            message: `You achieved Mastered status on ${imp}.`,
          });
        }
      }

      if (streakRes.newMilestone) {
        nextRetState = pushMilestoneOrGoalNotification(nextRetState, {
          dedupKey: `streak_milestone::${streakRes.newMilestone}`,
          category: 'milestone',
          title: `${streakRes.newMilestone}-Day Consistency Milestone`,
          message: `You reached a ${streakRes.newMilestone}-day active study milestone.`,
        });
      }

      nextRetState = evaluateSmartNotifications(nextRetState);
      updateAndSyncRetentionState(nextRetState);

      if (nextRetState.streak.currentStreak > updatedNewStats.streak) {
        updatedNewStats.streak = nextRetState.streak.currentStreak;
        latestStatsRef.current = updatedNewStats;
        setStats(updatedNewStats);
      }
    } catch (e) {
      console.warn('Notice updating retention engine:', e);
    }

    // Push via Background Sync Outbox (immediately syncs to Firestore & Supabase if online, or queues until reconnect)
    if (user) {
      const mistakesCount = results.answers.filter((a) => !a.isCorrect).length;
      enqueueQuizCompletionSync({
        userId: user.uid,
        record: newRecord,
        attemptPayload: {
          id: recordId,
          userId: user.uid,
          quizId: results.quiz.quiz_title,
          quizTitle: results.quiz.quiz_title,
          score: results.score,
          totalQuestions: results.total,
          accuracy: percent,
          timeSpentSeconds: results.timeSpentSeconds,
          xpEarned: effectiveXpEarned,
          mistakesCount,
        },
        autoFlush: false,
      });

      enqueueXpUpdateSync({
        userId: user.uid,
        xpDelta: effectiveXpEarned,
        newTotalXp,
        newLevel: updatedNewStats.level,
        statsSnapshot: updatedNewStats,
        ascensionProfile: updatedAscensionProfile,
      });
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Restart Active Assessment
  const handleRestartQuiz = () => {
    if (activeQuiz) {
      setActiveTab('runner');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Return to Studio
  const handleNewQuiz = () => {
    setIsFocusMode(false);
    setActiveTab('studio');
    setQuizResults(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle uploaded quiz from user
  const handleQuizUploaded = async (quiz: QuizResponse) => {
    soundFx.playComplete();
    setIsUploadModalOpen(false);

    // Persist to user's saved quizzes in cloud
    if (user) {
      try {
        const userLevel = userProfile?.level || stats.level || 1;
        const userAssessmentsCount = customQuizzes.filter((q) => q.creatorId === user.uid).length + 1;
        await saveQuizToFirestore(quiz, user.uid, user.displayName || 'Scholar', true, persona, user.photoURL, userLevel, userAssessmentsCount);
      } catch (err) {
        console.warn('Could not auto-save uploaded quiz to cloud:', err);
      }
    }

    setUploadedQuizForAuthoring(quiz);
    handleStartQuiz(quiz);
  };

  // Review past record
  const handleReviewHistoryRecord = (record: QuizHistoryRecord) => {
    soundFx.playClick();
    setActiveQuiz(record.quizData);
    setQuizResults({
      score: record.score,
      total: record.total,
      xpEarned: 0,
      gemsEarned: 0,
      timeSpentSeconds: record.timeSpentSeconds,
      flaggedIds: [],
      answers: record.answers || [],
    });
    setActiveTab('complete');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Retake past record
  const handleRetakeHistoryRecord = (quizData: QuizResponse) => {
    handleStartQuiz(quizData);
  };

  // Delete history item
  const handleDeleteHistoryRecord = (id: string) => {
    soundFx.playClick();
    setHistoryRecords((prev) => prev.filter((r) => r.id !== id));
    if (user) {
      removePendingQuizHistorySync(user.uid, id);
      deleteQuizHistoryFromFirestore(user.uid, id).catch((err) => {
        console.error('Error deleting quiz history from Firestore:', err);
      });
      void deleteRelationalHistory(id);
    }
  };

  // Clear all history (purges pending sync outbox, Firestore, relational DB, and local/offline caches)
  const handleClearAllHistory = async () => {
    soundFx.playClick();
    if (user) {
      removePendingQuizHistorySync(user.uid);
      await clearAllQuizHistoryFromFirestore(user.uid);
      void clearRelationalHistory();
    }
    setHistoryRecords([]);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([]));
    } catch {
      // ignore storage write errors
    }
    await syncHistoryToOffline([]);
  };

  // Custom Quiz library management in Firestore
  const handleSaveQuizToLibrary = async (quiz: QuizResponse) => {
    try {
      const creatorId = user?.uid || 'guest';
      const creatorName = user?.displayName || 'Scholar Creator';
      const userLevel = userProfile?.level || stats.level || 1;
      const userAssessmentsCount = customQuizzes.filter((q) => q.creatorId === creatorId).length + 1;
      await saveQuizToFirestore(quiz, creatorId, creatorName, true, persona, user?.photoURL, userLevel, userAssessmentsCount);
    } catch (err) {
      console.error('Error saving quiz to Firestore library:', err);
    }
  };

  const handlePublishActiveQuizToCommunity = async () => {
    if (!activeQuiz) return;
    try {
      const creatorId = user?.uid || `guest_${Date.now()}`;
      const creatorName = userProfile?.displayName || user?.displayName || (persona === 'Teacher' ? 'Educator Scholar' : 'Student Scholar');
      const userLevel = userProfile?.level || stats.level || 1;
      const userAssessmentsCount = customQuizzes.filter((q) => q.creatorId === creatorId).length + 1;
      await saveQuizToFirestore(activeQuiz, creatorId, creatorName, true, persona, user?.photoURL, userLevel, userAssessmentsCount);
      soundFx.playStreak();
      setActiveTab('community');
    } catch (err) {
      console.error('Error publishing active quiz to community feed:', err);
    }
  };

  const handleDeleteCustomQuiz = async (quizId: string) => {
    try {
      await deleteQuizFromFirestore(quizId);
    } catch (err) {
      console.error('Error deleting custom quiz from Firestore:', err);
    }
  };

  // Open Tutor for specific question
  const handleOpenTutor = (q: Question) => {
    setTutorQuestion(q);
    setIsTutorOpen(true);
  };

  // Inspect Raw JSON schema
  const handleInspectRawJson = (quiz?: QuizResponse) => {
    const target = quiz || activeQuiz;
    if (target) {
      setJsonModalQuiz(target);
      setIsJsonModalOpen(true);
    }
  };

  const isFocusModeActive = activeTab === 'runner' && isFocusMode;

  // Check auth loading state
  if (isAuthLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center text-white shadow-lg mb-3">
          <GraduationCap className="w-6 h-6" />
        </div>
        <div className="w-6 h-6 rounded-full border-2 border-indigo-200 dark:border-indigo-900 border-t-indigo-600 dark:border-t-indigo-400 animate-spin mb-2" />
        <p className="text-xs font-bold text-slate-400 tracking-wide uppercase">
          Loading QuizMe...
        </p>
      </div>
    );
  }

  // Required authentication gate: user must log in
  if (!user) {
    return (
      <>
        {!isPerfMode && <ParticleBackgroundCanvas />}
        {(!isPerfMode || rtxEnabled || glowEnabled || fpsCounterEnabled) && <RtxLightingOverlay />}
        <LoginGate />
      </>
    );
  }

  return (
    <FoundationProvider>
      <div className="relative h-dvh atelier-canvas-bg text-slate-900 dark:text-slate-100 flex flex-row transition-colors duration-200 antialiased selection:bg-violet-600 selection:text-white overflow-hidden">
        {/* Interactive Particle Visual Effects & RTX/Glow Lighting Layers */}
        {!isPerfMode && <ParticleBackgroundCanvas />}
        {(!isPerfMode || rtxEnabled || glowEnabled || fpsCounterEnabled) && <RtxLightingOverlay />}

      {/* Vibrant Aurora Ambient Illumination (Off by default; controlled via Glow / Ambient Orbs in Settings) */}
      {(ambientOrbsEnabled || glowEnabled) && graphicsMode !== 'simple' && !isPerfMode && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
          <div className="absolute -top-32 -left-24 w-72 h-72 sm:w-[520px] sm:h-[520px] bg-gradient-to-br from-violet-500/18 via-fuchsia-500/12 to-transparent rounded-full blur-3xl animate-24fps-float" />
          <div className="absolute top-1/4 -right-24 w-72 h-72 sm:w-[520px] sm:h-[520px] bg-gradient-to-bl from-cyan-500/18 via-indigo-500/12 to-emerald-400/10 rounded-full blur-3xl animate-24fps-float" />
          <div className="absolute -bottom-28 left-1/4 w-80 h-80 sm:w-[580px] sm:h-[580px] bg-gradient-to-tr from-indigo-500/16 via-amber-400/10 to-transparent rounded-full blur-3xl animate-24fps-float" />
        </div>
      )}

      {/* On-Demand Slide-Over Quiz Modes Drawer (Full-Canvas Center-Stage Quiz Lounge Architecture) */}
      {!isFocusModeActive && isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] h-full bg-white dark:bg-slate-950 shadow-2xl z-10 border-r border-slate-200 dark:border-slate-800">
            <DashboardSidebar
              activeTab={activeTab}
              onSelectTab={(tab) => {
                setIsFocusMode(false);
                setActiveTab(tab);
                setIsMobileSidebarOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              persona={persona}
              onPersonaChange={(p) => {
                setPersona(p);
                if (activeQuiz) {
                  setActiveQuiz({ ...activeQuiz, persona: p });
                }
              }}
              stats={stats}
              activeQuiz={activeQuiz}
              hasCompletedResults={!!quizResults}
              onOpenSettings={() => {
                setIsMobileSidebarOpen(false);
                setIsSettingsOpen(true);
              }}
              onOpenProfileModal={() => {
                setIsMobileSidebarOpen(false);
                setIsOptionalOnboarding(false);
                setIsProfileModalOpen(true);
              }}
              onOpenUploadQuiz={() => {
                setIsMobileSidebarOpen(false);
                setIsUploadModalOpen(true);
              }}
              isCollapsed={false}
              onToggleCollapse={() => {
                setIsMobileSidebarOpen(false);
                setIsSidebarCollapsed((prev) => !prev);
              }}
              historyCount={historyRecords.length}
            />
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 max-w-full h-dvh min-h-0 overflow-y-auto overflow-x-hidden">
        {/* Top Bar with Breadcrumbs & Fast Action Controls (Hidden in Focus Mode) */}
        {!isFocusModeActive && (
          <DashboardTopbar
            activeTab={activeTab}
            onSelectTab={(tab) => {
              setIsFocusMode(false);
              setActiveTab(tab);
            }}
            onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenRawJsonModal={() => handleInspectRawJson()}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
            onOpenProfileModal={() => {
              setIsOptionalOnboarding(false);
              setIsProfileModalOpen(true);
            }}
            onOpenUploadQuiz={() => setIsUploadModalOpen(true)}
            onOpenLevelRoadmap={() => setIsLevelRoadmapOpen(true)}
            onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
            activeQuiz={activeQuiz}
            stats={stats}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            persona={persona}
            onPersonaChange={(p) => {
              setPersona(p);
              if (activeQuiz) {
                setActiveQuiz({ ...activeQuiz, persona: p });
              }
            }}
            academicProfile={academicProfile}
            onOpenAcademicProfileModal={() => setIsAcademicModalOpen(true)}
          />
        )}

        {/* Dashboard Dynamic Content Views */}
        <main className={isFocusModeActive ? 'flex-1 w-full min-h-dvh p-0' : activeTab === 'runner' ? 'flex-1 w-full max-w-full pb-28 md:pb-20 overflow-x-hidden' : 'flex-1 w-full max-w-full px-3 sm:px-6 pt-3 sm:pt-4 pb-36 md:pb-20 overflow-x-hidden'}>
          {targetedQuizNotice && (
            <div className="max-w-7xl mx-auto mb-4 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-3">
              <span>{targetedQuizNotice}</span>
              <button
                type="button"
                onClick={() => setTargetedQuizNotice(null)}
                className="text-rose-600 dark:text-rose-300 underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <Suspense fallback={<LazyViewFallback />}>
          <motion.div key={activeTab} {...viewTransitionProps} className="w-full">
          {activeTab === 'home' && (
            <LearningHomeDashboard
              stats={stats}
              persona={persona}
              academicProfile={academicProfile}
              historyRecords={historyRecords}
              retentionState={retentionState}
              onUpdateRetentionState={updateAndSyncRetentionState}
              onGrantRewards={(xpDelta, gemsDelta) => {
                updateStats({
                  xp: stats.xp + xpDelta,
                  gems: stats.gems + gemsDelta,
                });
              }}
              onNavigateTab={(tab, topic) => {
                if (topic) setNotesInitialTopic(topic);
                setActiveTab(tab);
              }}
              onLaunchCalibratedQuiz={(params) => {
                void launchTargetedCalibratedQuiz(params);
              }}
              onOpenAcademicProfileModal={() => setIsAcademicModalOpen(true)}
              isGeneratingQuiz={isGeneratingTargetedQuiz}
            />
          )}

          {activeTab === 'studio' && (
            <IngestStudio
              persona={persona}
              onPersonaChange={setPersona}
              onStartQuiz={handleStartQuiz}
              isLoading={isLoading}
              setIsLoading={setIsLoading}
              errorMessage={errorMessage}
              setErrorMessage={setErrorMessage}
              assessmentConfig={assessmentConfig}
              onUpdateAssessmentConfig={(cfg) => {
                const merged = { ...assessmentConfig, ...cfg };
                setAssessmentConfig(merged);
                if (user) {
                  syncAssessmentConfigToCloud(merged);
                }
              }}
              onUpdateStats={updateStats}
              onOpenRawJsonModal={(q) => handleInspectRawJson(q)}
              onOpenUploadQuiz={() => setIsUploadModalOpen(true)}
              onOpenTutor={() => {
                setTutorQuestion(null);
                setIsTutorOpen(true);
              }}
              onOpenLevelRoadmap={() => setIsLevelRoadmapOpen(true)}
              onNavigateTab={(tab) => setActiveTab(tab as DashboardTab)}
              academicProfile={academicProfile}
              onOpenAcademicProfileModal={() => setIsAcademicModalOpen(true)}
              stats={stats}
              historyRecords={historyRecords}
            />
          )}

          {activeTab === 'fun_arcade' && (
            <FunArcadeHub
              userStats={stats}
              onUpdateStats={updateStats}
              onLaunchFullQuiz={handleStartQuiz}
            />
          )}

          {activeTab === 'workspace' && (
            <GoogleWorkspaceHub
              currentQuiz={activeQuiz}
              userStats={stats}
              onLaunchQuizFromText={() => {
                setActiveTab('studio');
              }}
            />
          )}

          {activeTab === 'exam' && (
            <ExamModeHubView
              persona={persona}
              assessmentConfig={assessmentConfig}
              onUpdateAssessmentConfig={(cfg) => {
                const merged = { ...assessmentConfig, ...cfg };
                setAssessmentConfig(merged);
                if (user) {
                  syncAssessmentConfigToCloud(merged);
                }
              }}
              onStartQuiz={(quiz) => {
                const examCfg: AssessmentConfig = {
                  ...assessmentConfig,
                  mode: 'exam',
                  examFormat: quiz.examFormat || assessmentConfig.examFormat || 'waec',
                };
                setAssessmentConfig(examCfg);
                handleStartQuiz(quiz);
              }}
              onOpenNotesGenerator={(topic, formatId) => {
                if (topic) setNotesInitialTopic(topic);
                if (formatId) setNotesInitialExamFormat(formatId);
                setActiveTab('notes');
              }}
              onOpenPastPapersHub={(formatId) => {
                if (formatId) {
                  setAssessmentConfig((prev) => ({ ...prev, examFormat: formatId }));
                }
                setActiveTab('past_papers');
              }}
              onOpenWorksheet={(q) => setWorksheetQuiz(q)}
              stats={stats}
            />
          )}

          {activeTab === 'past_papers' && (
            <PastPapersHubView
              persona={persona}
              selectedExamFormat={assessmentConfig.examFormat || 'waec'}
              onStartQuiz={(quiz) => {
                const examCfg: AssessmentConfig = {
                  ...assessmentConfig,
                  mode: 'exam',
                  examFormat: quiz.examFormat || assessmentConfig.examFormat || 'waec',
                };
                setAssessmentConfig(examCfg);
                handleStartQuiz(quiz);
              }}
              onOpenNotesGenerator={(topic, formatId) => {
                if (topic) setNotesInitialTopic(topic);
                if (formatId) setNotesInitialExamFormat(formatId);
                setActiveTab('notes');
              }}
              onOpenWorksheet={(q) => setWorksheetQuiz(q)}
            />
          )}

          {activeTab === 'notes' && (
            <IntelligentNotesHubView
              persona={persona}
              activeQuiz={activeQuiz}
              initialTopic={notesInitialTopic}
              initialExamFormat={notesInitialExamFormat || assessmentConfig.examFormat}
              onStartPracticeQuiz={(topic) => {
                setActiveTab('studio');
              }}
            />
          )}

          {activeTab === 'gamma' && (
            <GammaWorkspace
              persona={persona}
              onLaunchAssessment={(customQuiz) => {
                handleSaveQuizToLibrary(customQuiz);
                handleStartQuiz(customQuiz);
              }}
              onSaveToLibrary={(customQuiz) => {
                handleSaveQuizToLibrary(customQuiz);
              }}
              initialQuiz={activeQuiz}
            />
          )}

          {activeTab === 'flashcards' && (
            <FlashcardStudio
              initialQuiz={activeQuiz}
              onFlashcardMastered={(xpDelta, gemsDelta = 1) => {
                if (xpDelta <= 0) return;
                updateStats({
                  xp: stats.xp + xpDelta,
                  gems: stats.gems + gemsDelta,
                });
                try {
                  recordProgressionEvent({
                    type: 'flashcard_mastered',
                    subject: activeQuiz?.tags?.[0] || 'General Studies',
                    topic: activeQuiz?.quiz_title || 'Active Recall',
                    count: 1,
                  });
                } catch (e) {
                  console.warn('Notice recording flashcard in ascension:', e);
                }
              }}
            />
          )}

          {activeTab === 'leaderboard' && (
            <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8">
              <GlobalScholarsLeaderboard
                stats={stats}
                persona={persona}
                onStartPracticeQuiz={() => setActiveTab('studio')}
              />
            </div>
          )}

          {activeTab === 'ascension' && (
            <AscensionDashboardView
              stats={stats}
              persona={persona}
              onStartQuiz={handleStartQuiz}
              onOpenNotes={(topic) => {
                setNotesInitialTopic(topic);
                setActiveTab('notes');
              }}
              onOpenFlashcards={(topic) => {
                setActiveTab('flashcards');
              }}
              onOpenTutor={handleOpenTutor}
              onUpdateStats={updateStats}
            />
          )}

          {activeTab === 'achievements' && (
            <AchievementsView
              stats={stats}
              persona={persona}
              historyRecords={historyRecords}
              onStartQuiz={handleStartQuiz}
              onGenerateNotes={(topic) => {
                setActiveTab('notes');
              }}
              onCelebrateBadge={(badge) => setCelebratingBadge(badge)}
              onClaimXpBonus={(badgeId, xpBonus) => {
                updateStats({
                  xp: stats.xp + xpBonus,
                  gems: stats.gems + 5,
                });
              }}
              onSelectTab={(tab) => setActiveTab(tab)}
              onUpdateStats={updateStats}
            />
          )}

          {activeTab === 'curricula' && (
            <CurriculumCatalog
              persona={persona}
              onStartQuiz={handleStartQuiz}
              onOpenRawJsonModal={(q) => handleInspectRawJson(q)}
              onOpenWorksheet={(q) => setWorksheetQuiz(q)}
              customQuizzes={customQuizzes}
              onDeleteCustomQuiz={handleDeleteCustomQuiz}
              onOpenUploadQuiz={() => setIsUploadModalOpen(true)}
            />
          )}

          {activeTab === 'searcher' && (
            <QuizSearcherView
              persona={persona}
              stats={stats}
              historyRecords={historyRecords}
              customQuizzes={customQuizzes}
              activeQuiz={activeQuiz}
              onStartQuiz={handleStartQuiz}
              onOpenFlashcards={(q) => {
                setActiveQuiz(q);
                setActiveTab('flashcards');
              }}
              onOpenWorksheet={(q) => setWorksheetQuiz(q)}
              onDeleteCustomQuiz={handleDeleteCustomQuiz}
              onUpdateStats={updateStats}
            />
          )}

          {activeTab === 'games' && (
            <GamesArenaView
              persona={persona}
              stats={stats}
              onUpdateStats={(xpEarned, correctCount, totalCount) => {
                if (typeof xpEarned === 'number' && xpEarned > 0) {
                  updateStats({
                    xp: stats.xp + xpEarned,
                    totalCorrect: stats.totalCorrect + (correctCount || 0),
                    totalQuestions: stats.totalQuestions + (totalCount || 0),
                  });
                }
              }}
              onStartQuiz={handleStartQuiz}
              customQuizzes={customQuizzes}
              onGenerateNotesForTopic={(topic) => {
                setActiveTab('notes');
              }}
            />
          )}

          {activeTab === 'community' && (
            <CommunityFeed
              currentPersona={persona}
              onStartQuiz={handleStartQuiz}
              onOpenFlashcards={(q) => {
                setActiveQuiz(q);
                setActiveTab('flashcards');
              }}
              onOpenWorksheet={(q) => setWorksheetQuiz(q)}
              onOpenRawJsonModal={(q) => handleInspectRawJson(q)}
              onPublishCurrentQuiz={handlePublishActiveQuizToCommunity}
              activeQuiz={activeQuiz}
              customQuizzes={customQuizzes}
              onDeleteCustomQuiz={handleDeleteCustomQuiz}
            />
          )}

          {activeTab === 'live' && (
            activeLiveSession ? (
              <LiveSessionRoom
                roomCode={activeLiveSession.roomCode}
                initialData={activeLiveSession.initialData}
                isHost={activeLiveSession.isHost}
                currentUserId={activeLiveSession.currentUserId}
                onLeave={() => setActiveLiveSession(null)}
                onAwardLiveRewards={(xpEarned, gemsEarned) => {
                  const preUnlockedIds = new Set(
                    BADGE_CATALOG.filter((b) => b.checkUnlocked(stats)).map((b) => b.id)
                  );
                  const updatedCoins = addMascotCoinsGlobal(6);
                  const newLiveXp = stats.xp + xpEarned;
                  const nextStats: UserStats = {
                    ...stats,
                    quizzesCompleted: stats.quizzesCompleted + 1,
                    xp: newLiveXp,
                    gems: stats.gems + gemsEarned,
                    coins: updatedCoins,
                    level: calculateLevelFromXp(newLiveXp),
                  };
                  setStats(nextStats);
                  if (user) {
                    syncStatsToCloud(nextStats);
                  }
                  const newlyUnlocked = BADGE_CATALOG.find(
                    (b) => !preUnlockedIds.has(b.id) && b.checkUnlocked(nextStats)
                  );
                  if (newlyUnlocked) {
                    setTimeout(() => setCelebratingBadge(newlyUnlocked), 600);
                  }
                }}
              />
            ) : (
              <LiveSessionHub
                availableQuizzes={
                  activeQuiz
                    ? [
                        activeQuiz,
                        ...customQuizzes.filter((q) => q.quiz_title !== activeQuiz.quiz_title),
                      ]
                    : customQuizzes
                }
                onJoinRoom={(roomCode, data, isHost, participantId) => {
                  setActiveLiveSession({
                    roomCode,
                    initialData: data,
                    isHost,
                    currentUserId: participantId,
                  });
                }}
                onCancel={() => setActiveTab('studio')}
              />
            )
          )}

          {activeTab === 'authoring' && (
            <QuestionAuthoringStudio
              persona={persona}
              initialQuiz={uploadedQuizForAuthoring}
              onOpenUploadQuiz={() => setIsUploadModalOpen(true)}
              onLaunchAssessment={(customQuiz) => {
                handleSaveQuizToLibrary(customQuiz);
                handleStartQuiz(customQuiz);
              }}
              onSaveToLibrary={(customQuiz) => {
                handleSaveQuizToLibrary(customQuiz);
                handleInspectRawJson(customQuiz);
              }}
            />
          )}

          {activeTab === 'intelligence' && (
            <LearningIntelligenceHubView
              stats={stats}
              history={historyRecords}
              onStartTargetedPractice={(topic, subject) => {
                soundFx.playClick();
                void launchTargetedCalibratedQuiz({
                  subject,
                  topic,
                  difficulty: 'Intermediate',
                  questionCount: 8,
                });
              }}
              onOpenNotesForTopic={(topic) => {
                setNotesInitialTopic(topic);
                setActiveTab('notes');
              }}
              onOpenMistakeNotebook={() => setActiveTab('mistakes')}
              onAskTutorTopic={(topic) => {
                handleOpenTutor({
                  id: 1001,
                  type: 'multiple_choice',
                  question: `How does the core concept of ${topic} work? Can you guide me through it Socratically?`,
                  correct_answer: `Fundamental concept of ${topic}`,
                  explanation: `Mastery breakdown for ${topic}`,
                  topic,
                  gamified_feedback: {
                    success_quote: 'Great inquiry!',
                    hint: 'Observe the foundational definition.',
                  },
                });
              }}
            />
          )}

          {activeTab === 'mistakes' && (
            <MistakeNotebookView
              onPracticeQuiz={handleStartQuiz}
              onOpenNotesForTopic={(topic) => {
                setNotesInitialTopic(topic);
                setActiveTab('notes');
              }}
              onAskTutor={handleOpenTutor}
            />
          )}

          {activeTab === 'planner' && (
            <AdaptiveStudyPlannerView
              stats={stats}
              history={historyRecords}
              onStartActivity={(item) => {
                if (item.type === 'notes_study') {
                  setNotesInitialTopic(item.topic);
                  setActiveTab('notes');
                } else if (item.type === 'mistake_remediation') {
                  setActiveTab('mistakes');
                } else {
                  void launchTargetedCalibratedQuiz({
                    subject: item.subject,
                    topic: item.topic,
                    difficulty: 'Intermediate',
                    questionCount: 8,
                  });
                }
              }}
            />
          )}

          {activeTab === 'scanner' && (
            <SmartWorksheetScannerView
              onStartQuizWithQuestions={handleStartQuiz}
              onGenerateNotesFromText={(title) => {
                setNotesInitialTopic(title);
                setActiveTab('notes');
              }}
              onExportWorksheet={(q) => setWorksheetQuiz(q)}
            />
          )}

          {activeTab === 'lab' && (
            <InteractiveLearningLabView />
          )}

          {activeTab === 'syllabus' && (
            <SyllabusTrackerView
              onStartQuizOnTopic={(subj, top) => {
                void launchTargetedCalibratedQuiz({
                  subject: subj,
                  topic: top,
                  difficulty: 'Intermediate',
                  questionCount: 8,
                });
              }}
              onOpenNotesOnTopic={(subj, top) => {
                setNotesInitialTopic(top);
                setActiveTab('notes');
              }}
              onOpenFlashcardsOnTopic={(subj, top) => {
                setActiveTab('flashcards');
              }}
            />
          )}

          {activeTab === 'written_examiner' && (
            <WrittenAnswerExaminer
              onSaveMistake={(m) => {
                saveMistakeToNotebook({
                  quizTitle: `${m.subject} Written Exam`,
                  question: m.questionText,
                  userAnswer: m.studentAnswer,
                  correctAnswer: m.correctAnswer,
                  explanation: m.explanation,
                  subject: m.subject,
                  topic: m.topic,
                  misconceptionReason: 'Examiner mark scheme criteria & method review needed.',
                });
              }}
              onOpenNotes={(subj, top) => {
                setNotesInitialTopic(top);
                setActiveTab('notes');
              }}
            />
          )}

          {activeTab === 'oral_exam' && (
            <OralExaminationStudio
              onOpenNotes={(subj, top) => {
                setNotesInitialTopic(top);
                setActiveTab('notes');
              }}
              onOpenMistakeNotebook={() => setActiveTab('mistakes')}
            />
          )}

          {activeTab === 'dependency_graph' && (
            <KnowledgeDependencyGraphView
              onStartQuizOnTopic={(subj, top) => {
                void launchTargetedCalibratedQuiz({
                  subject: subj,
                  topic: top,
                  difficulty: 'Intermediate',
                  questionCount: 8,
                });
              }}
              onOpenNotesOnTopic={(subj, top) => {
                setNotesInitialTopic(top);
                setActiveTab('notes');
              }}
            />
          )}

          {activeTab === 'classroom' && (
            <ClassroomWorkspaceView
              onLaunchAssignmentQuiz={(title, subj) => {
                void launchTargetedCalibratedQuiz({
                  subject: subj,
                  topic: title,
                  difficulty: 'Intermediate',
                  questionCount: 8,
                });
              }}
            />
          )}

          {activeTab === 'verification' && (
            <QuestionIntelligenceView />
          )}

          {activeTab === 'timeline' && (
            <LearningTimelineView
              onNavigateTab={(tab) => setActiveTab(tab as any)}
            />
          )}

          {activeTab === 'suggestions' && (
            <SuggestionsHubView
              stats={stats}
              persona={persona}
              historyRecords={historyRecords}
              onStartQuiz={handleStartQuiz}
              onNavigateToTab={(tab) => setActiveTab(tab)}
              onUpdateStats={updateStats}
            />
          )}

          {activeTab === 'music' && (
            <MusicStudioView
              stats={stats}
              onUpdateStats={updateStats}
              onOpenSettings={() => setIsSettingsOpen(true)}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsDashboard
              stats={stats}
              persona={persona}
              historyRecords={historyRecords}
              onStartQuiz={handleStartQuiz}
              onCustomizeTopic={(prompt) => {
                setActiveTab('studio');
              }}
              onCelebrateBadge={(badge) => setCelebratingBadge(badge)}
              onResetStats={() => {
                const resetState: UserStats = {
                  streak: 0,
                  hearts: 5,
                  maxHearts: 5,
                  xp: 0,
                  gems: 0,
                  level: 1,
                  quizzesCompleted: 0,
                  totalCorrect: 0,
                  totalQuestions: 0,
                  badges: [],
                };
                setStats(resetState);
                if (user) {
                  syncStatsToCloud(resetState);
                }
              }}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              historyRecords={historyRecords}
              onReviewRecord={handleReviewHistoryRecord}
              onRetakeRecord={handleRetakeHistoryRecord}
              onInspectJson={(q) => handleInspectRawJson(q)}
              onDeleteRecord={handleDeleteHistoryRecord}
              onClearAllHistory={handleClearAllHistory}
              onLaunchNewAssessment={() => setActiveTab('studio')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              assessmentConfig={assessmentConfig}
              onUpdateAssessmentConfig={(cfg) => {
                const merged = { ...assessmentConfig, ...cfg };
                setAssessmentConfig(merged);
                if (user) {
                  syncAssessmentConfigToCloud(merged);
                }
              }}
              persona={persona}
              onPersonaChange={(p) => {
                setPersona(p);
                if (activeQuiz) {
                  setActiveQuiz({ ...activeQuiz, persona: p });
                }
              }}
              stats={stats}
              onUpdateStats={(newStats) => {
                setStats(newStats);
                if (user) {
                  syncStatsToCloud(newStats);
                }
              }}
              historyRecords={historyRecords}
              onUpdateHistoryRecords={setHistoryRecords}
              soundEnabled={soundEnabled}
              onToggleSound={handleToggleSound}
              onOpenProfileModal={() => {
                setIsOptionalOnboarding(false);
                setIsProfileModalOpen(true);
              }}
              onOpenStarterTutorial={() => setIsStarterTutorialOpen(true)}
              academicProfile={academicProfile}
              onOpenAcademicProfileModal={() => setIsAcademicModalOpen(true)}
            />
          )}

          {activeTab === 'runner' && activeQuiz && (
            <QuizRunner
              quiz={activeQuiz}
              persona={persona}
              stats={stats}
              assessmentConfig={assessmentConfig}
              academicProfile={academicProfile}
              isFocusMode={isFocusMode}
              onToggleFocusMode={setIsFocusMode}
              onUpdateStats={updateStats}
              onFinishQuiz={handleFinishQuiz}
              onQuitQuiz={handleNewQuiz}
              onOpenTutor={handleOpenTutor}
              onOpenWorksheet={(q) => setWorksheetQuiz(q)}
            />
          )}

          {activeTab === 'runner' && !activeQuiz && (
            <div className="max-w-md mx-auto my-16 p-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4 border border-indigo-100 dark:border-indigo-900">
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">No Active Assessment</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
                Please create or select an assessment from the Studio or Catalog to begin your interactive test session.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveTab('studio');
                }}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-md transition-all cursor-pointer"
              >
                Go to Assessment Studio
              </button>
            </div>
          )}

          {activeTab === 'complete' && activeQuiz && quizResults && (
            <QuizComplete
              quiz={activeQuiz}
              persona={persona}
              stats={stats}
              results={quizResults}
              onRestartQuiz={handleRestartQuiz}
              onNewQuiz={handleNewQuiz}
              onOpenJsonView={() => handleInspectRawJson(activeQuiz)}
              onOpenMyNotesTab={() => setActiveTab('notes')}
              onStartQuiz={handleStartQuiz}
            />
          )}

          {activeTab === 'complete' && (!activeQuiz || !quizResults) && (
            <div className="max-w-md mx-auto my-16 p-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4 border border-indigo-100 dark:border-indigo-900">
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">No Completed Results</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
                Complete an assessment session to view detailed AI analysis, Bloom taxonomies, and study flashcards.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveTab('studio');
                }}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-md transition-all cursor-pointer"
              >
                Launch an Assessment
              </button>
            </div>
          )}
          </motion.div>
          </Suspense>
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation Bar (Hidden in Focus Mode or during active quiz) */}
      {!isFocusModeActive && activeTab !== 'runner' && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-1.5 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-lg grid grid-cols-6 gap-1"
        >
          {(
            [
              { id: 'home', label: 'Hub', Icon: Home },
              { id: 'studio', label: 'Studio', Icon: Sparkles },
              { id: 'past_papers', label: 'Papers', Icon: BookOpen },
              { id: 'exam', label: 'Exams', Icon: GraduationCap },
              { id: 'notes', label: 'Notes', Icon: FileText },
            ] as const
          ).map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveTab(id);
                }}
                className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId={canAnimate ? 'mobile-bottom-nav-pill' : undefined}
                    transition={getSpringTransition(animationStyle)}
                    className="absolute inset-0 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/70 -z-10"
                  />
                )}
                <Icon
                  className={`w-4 h-4 mb-0.5 shrink-0 transition-transform duration-200 ${
                    isActive ? 'scale-110 -translate-y-0.5' : ''
                  }`}
                />
                <span>{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setIsMobileSidebarOpen(true);
            }}
            className="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer whitespace-nowrap min-h-[44px] active:scale-95"
          >
            <Menu className="w-4 h-4 mb-0.5 shrink-0" />
            <span>Modes</span>
          </button>
        </nav>
      )}

      {/* Interactive AI Pedagogical Tutor Slide-over Drawer */}
      <AskTutorDrawer
        isOpen={isTutorOpen}
        onClose={() => setIsTutorOpen(false)}
        question={tutorQuestion}
        persona={persona}
        academicProfile={academicProfile}
        subject={activeQuiz?.subject || tutorQuestion?.subject}
        onGenerateNotes={(topic) => {
          setIsTutorOpen(false);
          setActiveTab('notes');
        }}
      />

      <Suspense fallback={null}>
        {isJsonModalOpen && (
          <RawJsonModal
            isOpen={isJsonModalOpen}
            onClose={() => setIsJsonModalOpen(false)}
            quiz={jsonModalQuiz || activeQuiz}
          />
        )}

        {isSettingsOpen && (
          <SettingsModal
            isOpen={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            assessmentConfig={assessmentConfig}
            onUpdateAssessmentConfig={(cfg) => setAssessmentConfig((prev) => ({ ...prev, ...cfg }))}
            onOpenFullSettings={() => setActiveTab('settings')}
          />
        )}

        {celebratingBadge && (
          <BadgeCelebrationModal
            badge={celebratingBadge}
            isOpen={!!celebratingBadge}
            onClose={() => setCelebratingBadge(null)}
          />
        )}

        {isCommandPaletteOpen && (
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            onSelectTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartQuiz={handleStartQuiz}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
            onOpenStarterTutorial={() => setIsStarterTutorialOpen(true)}
            onToggleSound={handleToggleSound}
            soundEnabled={soundEnabled}
            persona={persona}
            onPersonaChange={(p) => {
              setPersona(p);
              if (activeQuiz) {
                setActiveQuiz({ ...activeQuiz, persona: p });
              }
            }}
            activeQuiz={activeQuiz}
          />
        )}

        {isShortcutsModalOpen && (
          <KeyboardShortcutsModal
            isOpen={isShortcutsModalOpen}
            onClose={() => setIsShortcutsModalOpen(false)}
          />
        )}

        {worksheetQuiz && (
          <ExamWorksheetModal
            quiz={worksheetQuiz}
            isOpen={!!worksheetQuiz}
            onClose={() => setWorksheetQuiz(null)}
          />
        )}

        {isUploadModalOpen && (
          <QuizUploadModal
            isOpen={isUploadModalOpen}
            onClose={() => setIsUploadModalOpen(false)}
            onQuizUploaded={handleQuizUploaded}
          />
        )}

        {isAcademicModalOpen && (
          <AcademicProfileModal
            isOpen={isAcademicModalOpen}
            onClose={() => setIsAcademicModalOpen(false)}
            mandatory={!academicProfile?.isConfigured}
            currentProfile={academicProfile}
            onSaveProfile={(nextProfile) => {
              setAcademicProfile(nextProfile);
              saveAcademicProfile(nextProfile);
              if (user) {
                syncAcademicProfileToCloud(nextProfile);
              }
            }}
          />
        )}

        {isProfileModalOpen && (
          <ProfileCustomizationModal
            isOpen={isProfileModalOpen}
            onClose={() => setIsProfileModalOpen(false)}
            isOptionalOnboarding={isOptionalOnboarding}
            stats={stats}
          />
        )}

        {isLevelRoadmapOpen && (
          <LevelRoadmapModal
            isOpen={isLevelRoadmapOpen}
            onClose={() => setIsLevelRoadmapOpen(false)}
            stats={stats}
            onUpdateStats={updateStats}
          />
        )}

        {isStarterTutorialOpen && !isProfileModalOpen && !isAcademicModalOpen && (
          <StarterTutorialModal
            isOpen={isStarterTutorialOpen && !isProfileModalOpen && !isAcademicModalOpen}
            onClose={() => setIsStarterTutorialOpen(false)}
            persona={persona}
            onPersonaChange={(p) => {
              setPersona(p);
              if (activeQuiz) {
                setActiveQuiz({ ...activeQuiz, persona: p });
              }
            }}
            stats={stats}
            onUpdateStats={(updater) => {
              setStats((prev) => {
                const next = updater(prev);
                if (user) {
                  syncStatsToCloud(next);
                }
                return next;
              });
            }}
            onNavigateToTab={(tab) => setActiveTab(tab)}
          />
        )}
      </Suspense>

      {/* Received Peer Shared Quiz Dialog */}
      {receivedSharedQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-indigo-200 dark:border-indigo-800/80 p-5 sm:p-7 space-y-5"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                <Share2 className="w-3.5 h-3.5 text-indigo-500" />
                <span>Shared Quiz from Peer</span>
              </div>
              <button
                type="button"
                onClick={() => setReceivedSharedQuiz(null)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                {receivedSharedQuiz.quiz.quiz_title}
              </h3>
              {receivedSharedQuiz.quiz.summary && (
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {receivedSharedQuiz.quiz.summary}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                {receivedSharedQuiz.quiz.questions?.length || 0} Questions
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                {receivedSharedQuiz.quiz.difficulty || 'Intermediate'}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                {receivedSharedQuiz.quiz.persona || 'Student'} Persona
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              A peer has shared this quiz with you! You can jump straight in to take the quiz, or load it into your custom authoring studio to study and adapt it.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveQuiz(receivedSharedQuiz.quiz);
                  setReceivedSharedQuiz(null);
                }}
                className="flex-1 flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-sm shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Play Quiz Now</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setUploadedQuizForAuthoring(receivedSharedQuiz.quiz);
                  setActiveTab('authoring');
                  setReceivedSharedQuiz(null);
                }}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Open in Builder</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Quizzie Companion Widget (hidden during focus mode) */}
      {!isFocusModeActive && (
        <QuizzieCompanionWidget
          stats={stats}
          persona={persona}
          soundEnabled={soundEnabled}
          isQuizRunning={activeTab === 'runner'}
          activeQuiz={activeQuiz}
          onToggleSound={handleToggleSound}
          onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
          onOpenTutor={() => {
            setTutorQuestion(null);
            setIsTutorOpen(true);
          }}
          onNavigateToNotes={() => setActiveTab('notes')}
          onNavigateToStudio={() => setActiveTab('studio')}
          onOpenStarterTutorial={() => setIsStarterTutorialOpen(true)}
        />
      )}

      {/* Floating Exam Toolkit Superpowers Dock */}
      {!isFocusModeActive && (
        <FloatingExamToolkitDock
          onOpenToolbox={(tab) => {
            setToolboxInitialTab(tab);
            setIsExamToolboxOpen(true);
          }}
          onOpenHeatmap={() => setIsHeatmapOpen(true)}
          onOpenPodcast={() => setIsPodcastOpen(true)}
          onOpenCheatSheet={() => setIsCheatSheetOpen(true)}
          onOpenBackup={() => setIsBackupOpen(true)}
          onOpenStem={() => setIsStemModalOpen(true)}
          onOpenHumanities={() => setIsHumanitiesModalOpen(true)}
          onOpenMathSandbox={() => setIsMathSandboxOpen(true)}
          onOpenExamSim={() => setIsExamSimOpen(true)}
          onOpenWellness={() => setIsWellnessOpen(true)}
          onOpenMnemonics={() => setIsMnemonicsOpen(true)}
          onOpenFoundation={() => setIsFoundationExplorerOpen(true)}
        />
      )}

      {/* Superpowers Modals (Lazy-loaded on demand) */}
      <Suspense fallback={null}>
        {isExamToolboxOpen && (
          <ExamToolboxModal
            isOpen={isExamToolboxOpen}
            onClose={() => setIsExamToolboxOpen(false)}
            initialTab={toolboxInitialTab}
            currentExamFormat={activeQuiz?.examFormat || 'waec'}
          />
        )}

        {isHeatmapOpen && (
          <DiagnosticMasteryHeatmapModal
            isOpen={isHeatmapOpen}
            onClose={() => setIsHeatmapOpen(false)}
            persona={persona}
            onStartQuiz={handleStartQuiz}
            studentName={userProfile?.displayName || user?.displayName || 'Scholar'}
          />
        )}

        {isPodcastOpen && (
          <AudioRevisionPodcastPlayer
            isOpen={isPodcastOpen}
            onClose={() => setIsPodcastOpen(false)}
          />
        )}

        {isCheatSheetOpen && (
          <PrintableCheatSheetModal
            isOpen={isCheatSheetOpen}
            onClose={() => setIsCheatSheetOpen(false)}
          />
        )}

        {isBackupOpen && (
          <DataBackupSyncModal
            isOpen={isBackupOpen}
            onClose={() => setIsBackupOpen(false)}
            userStats={stats}
          />
        )}

        {isStemModalOpen && (
          <STEMLaboratoryModal
            isOpen={isStemModalOpen}
            onClose={() => setIsStemModalOpen(false)}
          />
        )}

        {isHumanitiesModalOpen && (
          <HumanitiesLiteratureModal
            isOpen={isHumanitiesModalOpen}
            onClose={() => setIsHumanitiesModalOpen(false)}
          />
        )}

        {isMathSandboxOpen && (
          <MathematicsSandboxModal
            isOpen={isMathSandboxOpen}
            onClose={() => setIsMathSandboxOpen(false)}
          />
        )}

        {isExamSimOpen && (
          <ExamSimulationSuiteModal
            isOpen={isExamSimOpen}
            onClose={() => setIsExamSimOpen(false)}
            studentName={userProfile?.displayName || user?.displayName || 'Scholar Candidate'}
          />
        )}

        {isWellnessOpen && (
          <CandidateWellnessModal
            isOpen={isWellnessOpen}
            onClose={() => setIsWellnessOpen(false)}
          />
        )}

        {isMnemonicsOpen && (
          <MnemonicsMemoryVaultModal
            isOpen={isMnemonicsOpen}
            onClose={() => setIsMnemonicsOpen(false)}
          />
        )}

        {isSupabaseModalOpen && (
          <SupabaseSyncModal
            isOpen={isSupabaseModalOpen}
            onClose={() => setIsSupabaseModalOpen(false)}
          />
        )}

        {isFoundationExplorerOpen && (
          <FoundationExplorerModal
            isOpen={isFoundationExplorerOpen}
            onClose={() => setIsFoundationExplorerOpen(false)}
          />
        )}

        <PomodoroTimerOverlay />
      </Suspense>
      </div>
    </FoundationProvider>
  );
}
