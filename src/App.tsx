import React, { useState, useEffect, Suspense, lazy } from 'react';
import { DashboardSidebar, DashboardTab } from './components/DashboardSidebar';
import { DashboardTopbar } from './components/DashboardTopbar';
import { FriendlyErrorAlert } from './components/ui/FriendlyErrorAlert';
import {
  addMascotCoinsGlobal,
  getSavedMascotPreferences,
  syncMascotFaviconAndDesktopIcon,
} from './components/MascotAvatar';
import { shouldAutoShowTutorial } from './utils/tutorialPrefs';
import { ParticleBackgroundCanvas } from './components/ParticleBackgroundCanvas';
import { RtxLightingOverlay } from './components/RtxLightingOverlay';
import { ThemeEnvironmentLayer } from './components/ThemeEnvironmentLayer';
import { ThemeTransitionOverlay } from './components/ThemeTransitionOverlay';
import {
  LEVEL_SYSTEM_VERSION,
  LEVEL_RESET_STORAGE_KEY,
  calculateLevelFromXp,
  createFreshResetStats,
} from './utils/levelingSystem';
import { useTheme } from './context/ThemeContext';
import { Home, GraduationCap, Sparkles, BookOpen, Menu, Share2, Play, X, FileText } from 'lucide-react';
import { PersonaType, QuizResponse, Question, UserStats, AssessmentConfig, ExamFormatId } from './types/quiz';
import type { AcademicProfile } from './types/academicProfile';
import type { ToolboxTab } from './components/superpowers/ExamToolboxModal';
import type { LiveSessionData } from './types/liveSession';
import {
  getSavedAcademicProfile,
  saveAcademicProfile,
} from './utils/personalLearningIntelligence';
import { BadgeDefinition, BADGE_CATALOG } from './types/badges';
import { soundFx } from './utils/audioEngine';
import { useAuth } from './context/AuthContext';
import { resetAllSignedInUsersLevelsInFirestore, savedQuizDocToQuizResponse, syncAssessmentSubmissionToFirestore } from './services/firestore';
import type { ActiveClassroomAssignmentContext } from './types/teacherWorkspace';
import {
  loadTeacherWorkspaceStateLocally,
  saveTeacherWorkspaceStateLocally,
  submitStudentAssessment,
} from './utils/teacherWorkspaceEngine';
import { saveMistakeToNotebook } from './utils/mistakeNotebookStore';
import { FoundationProvider } from './context/FoundationContext';
import { recordProgressionEvent } from './services/ascensionEngine';
import { subscribeRealtimeProgression } from './services/supabaseService';
import { isPerformanceModeActive, applyPerformanceModeClass } from './utils/deviceOptimization';
import { useLearningFlow } from './hooks/useLearningFlow';
import { useQuizSession } from './hooks/useQuizSession';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import {
  applyFullSavedSettingsSnapshot,
  buildFullSavedSettingsSnapshot,
  emitSettingsMutated,
  PERSONA_STORAGE_KEY,
  saveLocalSettingsSnapshot,
} from './utils/settingsSync';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (firstErr) {
      await new Promise((r) => setTimeout(r, 280));
      try {
        return await factory();
      } catch {
        throw firstErr;
      }
    }
  });
}

// Code-split heavy views and on-demand modals so initial bundle stays lean and fast
const LoginGate = lazyWithRetry(() => import('./components/LoginGate').then((m) => ({ default: m.LoginGate })));
const LearningHomeDashboard = lazyWithRetry(() => import('./components/LearningHomeDashboard').then((m) => ({ default: m.LearningHomeDashboard })));
const IngestStudio = lazyWithRetry(() => import('./components/IngestStudio').then((m) => ({ default: m.IngestStudio })));
const QuizRunner = lazyWithRetry(() => import('./components/QuizRunner').then((m) => ({ default: m.QuizRunner })));
const QuizComplete = lazyWithRetry(() => import('./components/QuizComplete').then((m) => ({ default: m.QuizComplete })));
const MistakeNotebookView = lazyWithRetry(() => import('./components/MistakeNotebookView').then((m) => ({ default: m.MistakeNotebookView })));
const AskTutorDrawer = lazyWithRetry(() => import('./components/AskTutorDrawer').then((m) => ({ default: m.AskTutorDrawer })));
const QuizzieCompanionWidget = lazyWithRetry(() => import('./components/QuizzieCompanionWidget').then((m) => ({ default: m.QuizzieCompanionWidget })));
const FloatingExamToolkitDock = lazyWithRetry(() => import('./components/superpowers/FloatingExamToolkitDock').then((m) => ({ default: m.FloatingExamToolkitDock })));
const CurriculumCatalog = lazyWithRetry(() => import('./components/CurriculumCatalog').then((m) => ({ default: m.CurriculumCatalog })));
const CommunityFeed = lazyWithRetry(() => import('./components/CommunityFeed').then((m) => ({ default: m.CommunityFeed })));
const AnalyticsDashboard = lazyWithRetry(() => import('./components/AnalyticsDashboard').then((m) => ({ default: m.AnalyticsDashboard })));
const HistoryView = lazyWithRetry(() => import('./components/HistoryView').then((m) => ({ default: m.HistoryView })));
const QuestionAuthoringStudio = lazyWithRetry(() => import('./components/QuestionAuthoringStudio').then((m) => ({ default: m.QuestionAuthoringStudio })));
const RawJsonModal = lazyWithRetry(() => import('./components/RawJsonModal').then((m) => ({ default: m.RawJsonModal })));
const SettingsModal = lazyWithRetry(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const VoiceSettingsModal = lazyWithRetry(() => import('./components/VoiceSettingsModal').then((m) => ({ default: m.VoiceSettingsModal })));
const SettingsView = lazyWithRetry(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const BadgeCelebrationModal = lazyWithRetry(() => import('./components/BadgeCelebrationModal').then((m) => ({ default: m.BadgeCelebrationModal })));
const CommandPalette = lazyWithRetry(() => import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const KeyboardShortcutsModal = lazyWithRetry(() => import('./components/KeyboardShortcutsModal').then((m) => ({ default: m.KeyboardShortcutsModal })));
const ExamWorksheetModal = lazyWithRetry(() => import('./components/ExamWorksheetModal').then((m) => ({ default: m.ExamWorksheetModal })));
const ProfileCustomizationModal = lazyWithRetry(() => import('./components/ProfileCustomizationModal').then((m) => ({ default: m.ProfileCustomizationModal })));
const FlashcardStudio = lazyWithRetry(() => import('./components/FlashcardStudio').then((m) => ({ default: m.FlashcardStudio })));
const GammaWorkspace = lazyWithRetry(() => import('./components/GammaWorkspace').then((m) => ({ default: m.GammaWorkspace })));
const AchievementsView = lazyWithRetry(() => import('./components/AchievementsView').then((m) => ({ default: m.AchievementsView })));
const GlobalScholarsLeaderboard = lazyWithRetry(() => import('./components/GlobalScholarsLeaderboard').then((m) => ({ default: m.GlobalScholarsLeaderboard })));
const QuizUploadModal = lazyWithRetry(() => import('./components/QuizUploadModal').then((m) => ({ default: m.QuizUploadModal })));
const LiveSessionHub = lazyWithRetry(() => import('./components/live/LiveSessionHub').then((m) => ({ default: m.LiveSessionHub })));
const LiveSessionRoom = lazyWithRetry(() => import('./components/live/LiveSessionRoom').then((m) => ({ default: m.LiveSessionRoom })));
const PomodoroTimerOverlay = lazyWithRetry(() => import('./components/PomodoroTimerOverlay').then((m) => ({ default: m.PomodoroTimerOverlay })));
const IntelligentNotesHubView = lazyWithRetry(() => import('./components/IntelligentNotesHubView').then((m) => ({ default: m.IntelligentNotesHubView })));
const ExamModeHubView = lazyWithRetry(() => import('./components/ExamModeHubView').then((m) => ({ default: m.ExamModeHubView })));
const PastPapersHubView = lazyWithRetry(() => import('./components/PastPapersHubView').then((m) => ({ default: m.PastPapersHubView })));
const SuggestionsHubView = lazyWithRetry(() => import('./components/SuggestionsHubView').then((m) => ({ default: m.SuggestionsHubView })));
const MusicStudioView = lazyWithRetry(() => import('./components/MusicStudioView').then((m) => ({ default: m.MusicStudioView })));
const QuizSearcherView = lazyWithRetry(() => import('./components/QuizSearcherView').then((m) => ({ default: m.QuizSearcherView })));
const GamesArenaView = lazyWithRetry(() => import('./components/GamesArenaView').then((m) => ({ default: m.GamesArenaView })));
const StarterTutorialModal = lazyWithRetry(() => import('./components/StarterTutorialModal').then((m) => ({ default: m.StarterTutorialModal })));
const LevelRoadmapModal = lazyWithRetry(() => import('./components/LevelRoadmapModal').then((m) => ({ default: m.LevelRoadmapModal })));
const AcademicProfileModal = lazyWithRetry(() => import('./components/AcademicProfileModal').then((m) => ({ default: m.AcademicProfileModal })));
const ExamToolboxModal = lazyWithRetry(() => import('./components/superpowers/ExamToolboxModal').then((m) => ({ default: m.ExamToolboxModal })));
const DiagnosticMasteryHeatmapModal = lazyWithRetry(() => import('./components/superpowers/DiagnosticMasteryHeatmapModal').then((m) => ({ default: m.DiagnosticMasteryHeatmapModal })));
const AudioRevisionPodcastPlayer = lazyWithRetry(() => import('./components/superpowers/AudioRevisionPodcastPlayer').then((m) => ({ default: m.AudioRevisionPodcastPlayer })));
const PrintableCheatSheetModal = lazyWithRetry(() => import('./components/superpowers/PrintableCheatSheetModal').then((m) => ({ default: m.PrintableCheatSheetModal })));
const DataBackupSyncModal = lazyWithRetry(() => import('./components/superpowers/DataBackupSyncModal').then((m) => ({ default: m.DataBackupSyncModal })));
const STEMLaboratoryModal = lazyWithRetry(() => import('./components/superpowers/STEMLaboratoryModal').then((m) => ({ default: m.STEMLaboratoryModal })));
const HumanitiesLiteratureModal = lazyWithRetry(() => import('./components/superpowers/HumanitiesLiteratureModal').then((m) => ({ default: m.HumanitiesLiteratureModal })));
const MathematicsSandboxModal = lazyWithRetry(() => import('./components/superpowers/MathematicsSandboxModal').then((m) => ({ default: m.MathematicsSandboxModal })));
const ExamSimulationSuiteModal = lazyWithRetry(() => import('./components/superpowers/ExamSimulationSuiteModal').then((m) => ({ default: m.ExamSimulationSuiteModal })));
const CandidateWellnessModal = lazyWithRetry(() => import('./components/superpowers/CandidateWellnessModal').then((m) => ({ default: m.CandidateWellnessModal })));
const MnemonicsMemoryVaultModal = lazyWithRetry(() => import('./components/superpowers/MnemonicsMemoryVaultModal').then((m) => ({ default: m.MnemonicsMemoryVaultModal })));
const LearningIntelligenceHubView = lazyWithRetry(() => import('./components/LearningIntelligenceHubView').then((m) => ({ default: m.LearningIntelligenceHubView })));
const AdaptiveStudyPlannerView = lazyWithRetry(() => import('./components/AdaptiveStudyPlannerView').then((m) => ({ default: m.AdaptiveStudyPlannerView })));
const SmartWorksheetScannerView = lazyWithRetry(() => import('./components/SmartWorksheetScannerView').then((m) => ({ default: m.SmartWorksheetScannerView })));
const InteractiveLearningLabView = lazyWithRetry(() => import('./components/InteractiveLearningLabView').then((m) => ({ default: m.InteractiveLearningLabView })));
const SyllabusTrackerView = lazyWithRetry(() => import('./components/SyllabusTrackerView').then((m) => ({ default: m.SyllabusTrackerView })));
const WrittenAnswerExaminer = lazyWithRetry(() => import('./components/WrittenAnswerExaminer').then((m) => ({ default: m.WrittenAnswerExaminer })));
const KnowledgeDependencyGraphView = lazyWithRetry(() => import('./components/KnowledgeDependencyGraphView').then((m) => ({ default: m.KnowledgeDependencyGraphView })));
const ClassroomWorkspaceView = lazyWithRetry(() => import('./components/ClassroomWorkspaceView').then((m) => ({ default: m.ClassroomWorkspaceView })));
const OralExaminationStudio = lazyWithRetry(() => import('./components/OralExaminationStudio').then((m) => ({ default: m.OralExaminationStudio })));
const QuestionIntelligenceView = lazyWithRetry(() => import('./components/QuestionIntelligenceView').then((m) => ({ default: m.QuestionIntelligenceView })));
const LearningTimelineView = lazyWithRetry(() => import('./components/LearningTimelineView').then((m) => ({ default: m.LearningTimelineView })));
const FoundationExplorerModal = lazyWithRetry(() => import('./components/superpowers/FoundationExplorerModal').then((m) => ({ default: m.FoundationExplorerModal })));
const SupabaseSyncModal = lazyWithRetry(() => import('./components/SupabaseSyncModal').then((m) => ({ default: m.SupabaseSyncModal })));
const AscensionDashboardView = lazyWithRetry(() => import('./components/ascension/AscensionDashboardView').then((m) => ({ default: m.AscensionDashboardView })));
const GoogleWorkspaceHub = lazyWithRetry(() => import('./components/GoogleWorkspaceHub').then((m) => ({ default: m.GoogleWorkspaceHub })));
const FunArcadeHub = lazyWithRetry(() => import('./components/FunArcadeHub').then((m) => ({ default: m.FunArcadeHub })));
const QuestionBankAdminView = lazyWithRetry(() => import('./components/QuestionBankAdminView').then((m) => ({ default: m.QuestionBankAdminView })));
const SystemOperationsDashboard = lazyWithRetry(() => import('./components/infra/SystemOperationsDashboard').then((m) => ({ default: m.SystemOperationsDashboard })));
const AILearningAssistantHub = lazyWithRetry(() => import('./components/assistant/AILearningAssistantHub').then((m) => ({ default: m.AILearningAssistantHub })));
const DataAndIntegrationsHubView = lazyWithRetry(() => import('./components/integrations/DataAndIntegrationsHubView').then((m) => ({ default: m.DataAndIntegrationsHubView })));
const LearningMuseumAndChallengesView = lazyWithRetry(() => import('./components/engagement/LearningMuseumAndChallengesView').then((m) => ({ default: m.LearningMuseumAndChallengesView })));
const CreatorPublishingHubView = lazyWithRetry(() => import('./components/publishing/CreatorPublishingHubView').then((m) => ({ default: m.CreatorPublishingHubView })));
const CustomizationAndFilesHubView = lazyWithRetry(() => import('./components/customization/CustomizationAndFilesHubView').then((m) => ({ default: m.CustomizationAndFilesHubView })));
const ExamIntelligenceHubView = lazyWithRetry(() => import('./components/exam-intel/ExamIntelligenceHubView').then((m) => ({ default: m.ExamIntelligenceHubView })));
const SchoolWorkspaceView = lazyWithRetry(() => import('./components/SchoolWorkspaceView').then((m) => ({ default: m.SchoolWorkspaceView })));

const LazyViewFallback: React.FC = () => (
  <div className="min-h-[45vh] w-full flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
    <div className="w-8 h-8 rounded-full border-2 border-indigo-200 dark:border-indigo-900 border-t-indigo-600 dark:border-t-indigo-400 animate-spin" />
    <span className="text-xs font-bold tracking-wide">Loading workspace...</span>
  </div>
);

interface LazyBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
  silentFallback?: boolean;
  onReset?: () => void;
}

class LazyChunkErrorBoundary extends React.Component<
  LazyBoundaryProps,
  { hasError: boolean; message: string }
> {
  public state = { hasError: false, message: '' };
  declare props: Readonly<LazyBoundaryProps>;
  declare setState: React.Component<LazyBoundaryProps, { hasError: boolean; message: string }>['setState'];

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Workspace module interrupted.' };
  }

  componentDidUpdate(prevProps: Readonly<LazyBoundaryProps>) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error: Error) {
    console.error('[LazyChunkErrorBoundary] Caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.silentFallback) {
        return null;
      }
      return (
        <div className="max-w-lg mx-auto my-12 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            This view paused unexpectedly
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {this.state.message}
          </p>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onReset?.();
              }}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Retry View
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
import {
  startBackgroundSyncService,
  stopBackgroundSyncService,
  notifyAuthReadyForSync,
  enqueueXpUpdateSync,
  getPendingSyncItems,
  XpUpdateSyncItem,
} from './services/backgroundSyncService';
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from 'motion/react';
import { getViewTransitionProps, getSpringTransition, shouldAnimateUI } from './utils/motionPresets';
import { MotionDrawerShell, MotionModalShell } from './components/animations/MotionPrimitives';

const STATS_STORAGE_KEY = 'quizme_assessment_stats_v3_revamped';
const CONFIG_STORAGE_KEY = 'quizme_assessment_config_v1';

export default function App() {
  const {
    user,
    userProfile,
    isAuthLoading,
    isGuestMode,
    syncStatsToCloud,
    syncAssessmentConfigToCloud,
    syncAcademicProfileToCloud,
    updateUserProfileInCloud,
  } = useAuth();
  const {
    ambientOrbsEnabled,
    animatedBackgroundsEnabled,
    decorativeEffectsEnabled,
    respectOsReducedMotion,
    glowEnabled,
    rtxEnabled,
    fpsCounterEnabled,
    graphicsMode,
    reducedMotion,
    animationStyle,
    animationIntensity,
    currentDesignSystemMeta,
    applyCloudThemeSettings,
    exportThemeCloudPayload,
  } = useTheme();
  const osReducedMotion = Boolean(useReducedMotion());
  const [isPerfMode, setIsPerfMode] = useState<boolean>(() => isPerformanceModeActive());
  const canAnimate = shouldAnimateUI({
    reducedMotion: reducedMotion || isPerfMode,
    animationStyle,
    graphicsMode,
    intensity: animationIntensity,
    osReducedMotion,
    respectOsReducedMotion,
  });
  const viewTransitionProps = getViewTransitionProps({
    reducedMotion: reducedMotion || isPerfMode,
    animationStyle,
    graphicsMode,
    intensity: animationIntensity,
    osReducedMotion,
    respectOsReducedMotion,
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
  const [persona, setPersona] = useState<PersonaType>(() => {
    try {
      const savedPersona = typeof window !== 'undefined' ? localStorage.getItem(PERSONA_STORAGE_KEY) : null;
      return (savedPersona as PersonaType) || 'Student';
    } catch {
      return 'Student';
    }
  });
  const [notesInitialTopic, setNotesInitialTopic] = useState<string>('');
  const [notesInitialExamFormat, setNotesInitialExamFormat] = useState<ExamFormatId | undefined>(undefined);
  const {
    retentionState,
    retentionStateRef,
    updateAndSyncRetentionState,
    isGeneratingTargetedQuiz,
    targetedQuizNotice,
    setTargetedQuizNotice,
    launchTargetedCalibratedQuiz,
    retryLastTargetedQuiz,
  } = useLearningFlow({
    userId: user?.uid,
    persona,
    academicProfile,
  });

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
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
  const [isStarterTutorialOpen, setIsStarterTutorialOpen] = useState<boolean>(() =>
    shouldAutoShowTutorial()
  );

  const wasActiveSessionRef = React.useRef<boolean>(Boolean(user || isGuestMode));
  useEffect(() => {
    const isActiveSession = Boolean(user || isGuestMode);
    if (isActiveSession && !wasActiveSessionRef.current && shouldAutoShowTutorial()) {
      setIsStarterTutorialOpen(true);
    }
    wasActiveSessionRef.current = isActiveSession;
  }, [user, isGuestMode]);

  // Sync personalized mascot favicon & desktop app icon on load
  useEffect(() => {
    const prefs = getSavedMascotPreferences();
    syncMascotFaviconAndDesktopIcon(prefs.character, prefs.theme, prefs.accessory);
  }, []);

  const hydratedThemeUidRef = React.useRef<string | null>(null);
  const suppressAutoSaveRef = React.useRef<boolean>(false);
  useEffect(() => {
    if (user?.uid && userProfile?.savedSettings && hydratedThemeUidRef.current !== user.uid) {
      suppressAutoSaveRef.current = true;
      applyFullSavedSettingsSnapshot(userProfile.savedSettings, applyCloudThemeSettings, {
        onPersonaLoaded: (nextPersona) => setPersona(nextPersona as PersonaType),
        onAssessmentConfigLoaded: (cfg) =>
          setAssessmentConfig((prev) => ({ ...prev, ...cfg })),
        onSoundEnabledLoaded: (enabled) => setSoundEnabled(enabled),
      });
      hydratedThemeUidRef.current = user.uid;
      const t = window.setTimeout(() => {
        suppressAutoSaveRef.current = false;
      }, 600);
      return () => window.clearTimeout(t);
    } else if (!user?.uid) {
      hydratedThemeUidRef.current = null;
    }
  }, [user?.uid, userProfile?.savedSettings, applyCloudThemeSettings]);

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
      try {
        const hasResetV3 = localStorage.getItem(LEVEL_RESET_STORAGE_KEY) === 'true';
        if (!hasResetV3) {
          localStorage.setItem(LEVEL_RESET_STORAGE_KEY, 'true');
          localStorage.removeItem('quizme_assessment_stats_v2');
          const fresh = createFreshResetStats();
          localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(fresh));
          return fresh;
        }
      } catch {
        // ignore storage quota errors on init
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

  // Audio configuration
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => soundFx.enabled);

  // Modal / Drawer States
  const [isTutorOpen, setIsTutorOpen] = useState<boolean>(false);
  const [tutorQuestion, setTutorQuestion] = useState<Question | null>(null);
  const [isJsonModalOpen, setIsJsonModalOpen] = useState<boolean>(false);
  const [jsonModalQuiz, setJsonModalQuiz] = useState<QuizResponse | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isVoiceStudioOpen, setIsVoiceStudioOpen] = useState<boolean>(false);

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
  const [activeClassroomAssignment, setActiveClassroomAssignment] =
    useState<ActiveClassroomAssignmentContext | null>(null);

  const {
    activeQuiz,
    setActiveQuiz,
    quizResults,
    historyRecords,
    setHistoryRecords,
    customQuizzes,
    celebratingBadge,
    setCelebratingBadge,
    handleStartQuiz,
    handleFinishQuiz,
    handleRestartQuiz,
    handleNewQuiz,
    handleQuizUploaded,
    handleReviewHistoryRecord,
    handleRetakeHistoryRecord,
    handleDeleteHistoryRecord,
    handleClearAllHistory,
    handleSaveQuizToLibrary,
    handlePublishActiveQuizToCommunity,
    handleDeleteCustomQuiz,
  } = useQuizSession({
    user,
    userProfileLevel: userProfile?.level,
    userProfileDisplayName: userProfile?.displayName,
    persona,
    stats,
    latestStatsRef,
    setStats,
    assessmentConfig,
    setAssessmentConfig,
    academicProfile,
    retentionStateRef,
    updateAndSyncRetentionState,
    setActiveTab,
    setIsFocusMode,
    setIsMobileSidebarOpen,
    setIsUploadModalOpen,
    setUploadedQuizForAuthoring,
    setReceivedSharedQuiz,
  });

  const handleToggleSound = () => {
    const nextVal = !soundEnabled;
    setSoundEnabled(nextVal);
    soundFx.enabled = nextVal;
    if (nextVal) soundFx.playClick();
  };

  // Global Keyboard Shortcuts (Cmd+K / Ctrl+K, ?, Alt+*)
  useGlobalShortcuts({
    onToggleCommandPalette: () => setIsCommandPaletteOpen((prev) => !prev),
    onToggleShortcutsModal: () => setIsShortcutsModalOpen((prev) => !prev),
    onOpenExamToolbox: (tab) => {
      setToolboxInitialTab(tab);
      setIsExamToolboxOpen(true);
    },
    onToggleHeatmap: () => setIsHeatmapOpen((prev) => !prev),
    onTogglePodcast: () => setIsPodcastOpen((prev) => !prev),
    onToggleStemModal: () => setIsStemModalOpen((prev) => !prev),
    onToggleHumanitiesModal: () => setIsHumanitiesModalOpen((prev) => !prev),
    onToggleMathSandbox: () => setIsMathSandboxOpen((prev) => !prev),
    onToggleExamSim: () => setIsExamSimOpen((prev) => !prev),
    onToggleWellness: () => setIsWellnessOpen((prev) => !prev),
    onToggleMnemonics: () => setIsMnemonicsOpen((prev) => !prev),
    onToggleSound: handleToggleSound,
    onToggleTutor: () => setIsTutorOpen((prev) => !prev),
    onSelectTab: setActiveTab,
  });

  // Persistence effects
  useEffect(() => {
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // ignore storage quota errors
    }
  }, [stats]);

  const didMountConfigRef = React.useRef<boolean>(false);
  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(assessmentConfig));
    } catch {
      // ignore storage quota errors
    }
    if (!didMountConfigRef.current) {
      didMountConfigRef.current = true;
      return;
    }
    if (!suppressAutoSaveRef.current) {
      emitSettingsMutated('assessment_config');
    }
  }, [assessmentConfig]);

  const didMountPersonaRef = React.useRef<boolean>(false);
  useEffect(() => {
    try {
      localStorage.setItem(PERSONA_STORAGE_KEY, persona);
    } catch {}
    if (!didMountPersonaRef.current) {
      didMountPersonaRef.current = true;
      return;
    }
    if (!suppressAutoSaveRef.current) {
      emitSettingsMutated('persona');
    }
  }, [persona]);

  // Auto-save unified user settings & recent activity log locally + to Firestore (debounced)
  const latestThemeExporterRef = React.useRef(exportThemeCloudPayload);
  latestThemeExporterRef.current = exportThemeCloudPayload;
  const latestPersonaRef = React.useRef(persona);
  latestPersonaRef.current = persona;
  const latestAssessmentConfigRef = React.useRef(assessmentConfig);
  latestAssessmentConfigRef.current = assessmentConfig;

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleAutoSave = () => {
      if (suppressAutoSaveRef.current) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (suppressAutoSaveRef.current) return;
        const snapshot = buildFullSavedSettingsSnapshot(latestThemeExporterRef.current(), {
          persona: latestPersonaRef.current,
          assessmentConfig: latestAssessmentConfigRef.current,
        });
        saveLocalSettingsSnapshot(snapshot);
        if (user?.uid) {
          updateUserProfileInCloud({
            savedSettings: snapshot,
            assessmentConfig: latestAssessmentConfigRef.current,
          }).catch(() => {});
        }
      }, 1200);
    };

    window.addEventListener('quizme-settings-mutated', scheduleAutoSave);
    window.addEventListener('quizme-activity-logged', scheduleAutoSave);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      window.removeEventListener('quizme-settings-mutated', scheduleAutoSave);
      window.removeEventListener('quizme-activity-logged', scheduleAutoSave);
    };
  }, [user?.uid, updateUserProfileInCloud]);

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

  // Supabase Real-Time Cross-Session Progression Synchronization (signed-in accounts only)
  useEffect(() => {
    if (!user?.uid) return;
    localStorage.setItem('quizme_active_uid', user.uid);
    const unsubscribe = subscribeRealtimeProgression(user.uid, (remoteProg) => {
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

  // Quiz session & learning flow orchestration lives in useQuizSession + useLearningFlow hooks.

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

  const rootMotionMode =
    reducedMotion || isPerfMode || animationStyle === 'minimal' || graphicsMode === 'simple'
      ? 'always'
      : respectOsReducedMotion
      ? 'user'
      : 'never';

  // Authentication or explicit Guest Preview gate
  if (!user && !isGuestMode) {
    return (
      <MotionConfig reducedMotion={rootMotionMode}>
        {!isPerfMode && <ParticleBackgroundCanvas />}
        {(!isPerfMode || rtxEnabled || glowEnabled || fpsCounterEnabled) && <RtxLightingOverlay />}
        <Suspense fallback={<LazyViewFallback />}>
          <LoginGate />
        </Suspense>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={rootMotionMode}>
    <FoundationProvider>
      <div className="relative h-dvh atelier-canvas-bg text-slate-900 dark:text-slate-100 flex flex-row transition-colors duration-200 antialiased selection:bg-violet-600 selection:text-white overflow-hidden">
        {/* Interactive Particle Visual Effects, World Environment & RTX/Glow Lighting Layers */}
        {!isPerfMode && <ThemeEnvironmentLayer />}
        {!isPerfMode && <ParticleBackgroundCanvas />}
        {(!isPerfMode || rtxEnabled || glowEnabled || fpsCounterEnabled) && <RtxLightingOverlay />}
        <ThemeTransitionOverlay />

      {/* Vibrant Aurora Ambient Illumination (subtle drift on by default; intensified when Glow/Ambient Orbs are enabled) */}
      {graphicsMode !== 'simple' && !isPerfMode && animatedBackgroundsEnabled && decorativeEffectsEnabled && canAnimate && (
        <div
          className={`fixed inset-0 pointer-events-none overflow-hidden z-0 transition-opacity duration-500 ${
            ambientOrbsEnabled || glowEnabled ? 'opacity-100' : 'opacity-65'
          }`}
          aria-hidden="true"
        >
          <div className="absolute -top-32 -left-24 w-72 h-72 sm:w-[520px] sm:h-[520px] bg-gradient-to-br from-violet-500/18 via-fuchsia-500/12 to-transparent rounded-full blur-3xl qm-ambient-orb-a" />
          <div className="absolute top-1/4 -right-24 w-72 h-72 sm:w-[520px] sm:h-[520px] bg-gradient-to-bl from-cyan-500/18 via-indigo-500/12 to-emerald-400/10 rounded-full blur-3xl qm-ambient-orb-b" />
          <div className="absolute -bottom-28 left-1/4 w-80 h-80 sm:w-[580px] sm:h-[580px] bg-gradient-to-tr from-indigo-500/16 via-amber-400/10 to-transparent rounded-full blur-3xl animate-24fps-float" />
        </div>
      )}

      {/* On-Demand Slide-Over Quiz Modes Drawer (Full-Canvas Center-Stage Quiz Lounge Architecture) */}
      <MotionDrawerShell
        side="left"
        isOpen={!isFocusModeActive && isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
        ariaLabel="Navigation Menu"
        panelClassName="w-80 max-w-[85vw] h-full bg-white dark:bg-slate-950 shadow-2xl border-r border-slate-200 dark:border-slate-800"
      >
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
      </MotionDrawerShell>

      {/* Persistent Desktop Sidebar for Rail / Document / Cyber Design Systems */}
      {!isFocusModeActive &&
        ['rail', 'document', 'structured_rail', 'cyber_hud'].includes(currentDesignSystemMeta.navMode) && (
          <div className="hidden lg:block shrink-0 h-dvh z-20">
            <DashboardSidebar
              activeTab={activeTab}
              onSelectTab={(tab) => {
                setIsFocusMode(false);
                setActiveTab(tab);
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
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenProfileModal={() => {
                setIsOptionalOnboarding(false);
                setIsProfileModalOpen(true);
              }}
              onOpenUploadQuiz={() => setIsUploadModalOpen(true)}
              isCollapsed={isSidebarCollapsed}
              onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
              historyCount={historyRecords.length}
            />
          </div>
        )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full h-dvh min-h-0 overflow-y-auto overflow-x-hidden">
        {/* Top Bar with Context & Fast Action Controls (Hidden in Focus Mode) */}
        {!isFocusModeActive && (
          <DashboardTopbar
            hasDockedSidebar={['rail', 'document', 'structured_rail', 'cyber_hud'].includes(
              currentDesignSystemMeta.navMode
            )}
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
            onOpenStarterTutorial={() => setIsStarterTutorialOpen(true)}
            onOpenVoiceStudio={() => setIsVoiceStudioOpen(true)}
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
        <main
          className={
            isFocusModeActive
              ? 'flex-1 w-full min-h-dvh p-0'
              : 'flex-1 w-full max-w-full px-3 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-24 md:pb-12 overflow-x-hidden'
          }
        >
          {targetedQuizNotice && (
            <div className="max-w-7xl mx-auto mb-5">
              <FriendlyErrorAlert
                error={targetedQuizNotice}
                contextLabel="Quiz generation"
                isRetrying={isGeneratingTargetedQuiz}
                onRetry={retryLastTargetedQuiz}
                onDismiss={() => setTargetedQuizNotice(null)}
              />
            </div>
          )}

          <LazyChunkErrorBoundary resetKey={activeTab}>
          <Suspense fallback={<LazyViewFallback />}>
          <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            {...viewTransitionProps}
            className="w-full"
          >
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
                void launchTargetedCalibratedQuiz(params, handleStartQuiz);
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

          {activeTab === 'exam_intelligence' && (
            <ExamIntelligenceHubView
              initialExamFormat={assessmentConfig.examFormat || 'waec'}
              academicProfile={academicProfile}
              historyRecords={historyRecords}
              onLaunchTargetedPractice={(params) => {
                void launchTargetedCalibratedQuiz(params, handleStartQuiz);
              }}
              onOpenNotesForTopic={(topic, formatId) => {
                if (topic) setNotesInitialTopic(topic);
                if (formatId) setNotesInitialExamFormat(formatId);
                setActiveTab('notes');
              }}
              onOpenPastPapers={(formatId) => {
                setAssessmentConfig((prev) => ({ ...prev, examFormat: formatId }));
                setActiveTab('past_papers');
              }}
              onOpenExamSimulator={() => setIsExamSimOpen(true)}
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
              onOpenAIAssistant={() => setActiveTab('assistant')}
            />
          )}

          {activeTab === 'assistant' && (
            <AILearningAssistantHub
              stats={stats}
              academicProfile={academicProfile}
              onLaunchQuizForTopic={(subj, top) => {
                void launchTargetedCalibratedQuiz(
                  {
                    subject: subj,
                    topic: top,
                    difficulty: 'Intermediate',
                    questionCount: 8,
                  },
                  handleStartQuiz
                );
              }}
              onOpenStudyWorkspace={() => setActiveTab('notes')}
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
            <div className="max-w-7xl mx-auto py-1 sm:py-2">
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
              onOpenTutor={(concept) =>
                handleOpenTutor({
                  id: 0,
                  type: 'open_explanation',
                  question: `Explain and tutor me on: ${concept}`,
                  correct_answer: '',
                  explanation: '',
                  topic: concept,
                  gamified_feedback: {
                    success_quote: '',
                    hint: '',
                  },
                })
              }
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

          {activeTab === 'museum' && (
            <LearningMuseumAndChallengesView
              stats={stats}
              onLaunchChallengePractice={(subj, top, qCount) => {
                void launchTargetedCalibratedQuiz(
                  {
                    subject: subj,
                    topic: top,
                    difficulty: 'Intermediate',
                    questionCount: qCount,
                  },
                  handleStartQuiz
                );
              }}
              onOpenAchievementsTab={() => setActiveTab('achievements')}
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
              currentPersona={persona}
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
              onPublishVerifiedQuiz={async (quiz, options) => {
                await handleSaveQuizToLibrary({
                  ...quiz,
                  calculatorEnabled: options.calculatorEnabled,
                  dictionaryEnabled: options.dictionaryEnabled,
                  aiVerified: options.aiVerified,
                  aiVerificationScore: options.aiVerificationScore,
                  aiVerificationSummary: options.aiVerificationSummary,
                });
              }}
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
                        ...customQuizzes
                          .filter((q) => q.quiz_title !== activeQuiz.quiz_title)
                          .map(savedQuizDocToQuizResponse),
                      ]
                    : customQuizzes.map(savedQuizDocToQuizResponse)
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

          {activeTab === 'publishing' && (
            <CreatorPublishingHubView
              customQuizzes={customQuizzes.map(savedQuizDocToQuizResponse)}
              onOpenQuizCreator={() => setActiveTab('authoring')}
              onStartLinkedQuiz={handleStartQuiz}
            />
          )}

          {activeTab === 'customization' && (
            <CustomizationAndFilesHubView
              activeQuiz={activeQuiz}
              customQuizzes={customQuizzes.map(savedQuizDocToQuizResponse)}
              persona={persona}
              onStartQuiz={handleStartQuiz}
              onSaveToLibrary={async (quiz) => {
                await handleSaveQuizToLibrary(quiz);
              }}
              onOpenInAuthoring={(quiz) => {
                setUploadedQuizForAuthoring(quiz);
                setActiveTab('authoring');
              }}
            />
          )}

          {activeTab === 'question_bank' && (
            <QuestionBankAdminView onLaunchQuiz={handleStartQuiz} />
          )}

          {activeTab === 'intelligence' && (
            <LearningIntelligenceHubView
              stats={stats}
              history={historyRecords}
              onStartTargetedPractice={(topic, subject) => {
                soundFx.playClick();
                void launchTargetedCalibratedQuiz(
                  {
                    subject,
                    topic,
                    difficulty: 'Intermediate',
                    questionCount: 8,
                  },
                  handleStartQuiz
                );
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
                  void launchTargetedCalibratedQuiz(
                    {
                      subject: item.subject,
                      topic: item.topic,
                      difficulty: 'Intermediate',
                      questionCount: 8,
                    },
                    handleStartQuiz
                  );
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
                void launchTargetedCalibratedQuiz(
                  {
                    subject: subj,
                    topic: top,
                    difficulty: 'Intermediate',
                    questionCount: 8,
                  },
                  handleStartQuiz
                );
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
                void launchTargetedCalibratedQuiz(
                  {
                    subject: subj,
                    topic: top,
                    difficulty: 'Intermediate',
                    questionCount: 8,
                  },
                  handleStartQuiz
                );
              }}
              onOpenNotesOnTopic={(subj, top) => {
                setNotesInitialTopic(top);
                setActiveTab('notes');
              }}
            />
          )}

          {activeTab === 'classroom' && (
            <ClassroomWorkspaceView
              activeQuiz={activeQuiz}
              savedQuizzes={customQuizzes.map(savedQuizDocToQuizResponse)}
              defaultRole={persona}
              onStartClassroomAssignment={(quiz, context) => {
                setActiveClassroomAssignment(context);
                handleStartQuiz(quiz);
              }}
              onLaunchAssignmentQuiz={(title, subj) => {
                void launchTargetedCalibratedQuiz(
                  {
                    subject: subj,
                    topic: title,
                    difficulty: 'Intermediate',
                    questionCount: 8,
                  },
                  handleStartQuiz
                );
              }}
              onOpenQuizCreator={() => setActiveTab('authoring')}
              onOpenQuestionBank={() => setActiveTab('question_bank')}
              onOpenQualityAudit={() => setActiveTab('verification')}
              onOpenSupabaseSetup={() => setIsSupabaseModalOpen(true)}
              onOpenSchoolWorkspace={() => setActiveTab('school')}
            />
          )}

          {activeTab === 'school' && (
            <SchoolWorkspaceView
              activeQuiz={activeQuiz}
              savedQuizzes={customQuizzes.map(savedQuizDocToQuizResponse)}
              onStartQuiz={handleStartQuiz}
              onOpenTeacherWorkspace={() => setActiveTab('classroom')}
              onOpenAdminOps={() => setActiveTab('operations')}
            />
          )}

          {activeTab === 'verification' && (
            <QuestionIntelligenceView
              activeQuiz={activeQuiz}
              customQuizzes={customQuizzes.map(savedQuizDocToQuizResponse)}
              academicProfile={academicProfile}
              assessmentConfig={assessmentConfig}
              onSaveReviewedQuiz={async (reviewedQuiz) => {
                await handleSaveQuizToLibrary(reviewedQuiz);
                if (activeQuiz && activeQuiz.quiz_title === reviewedQuiz.quiz_title) {
                  setActiveQuiz(reviewedQuiz);
                }
              }}
              onOpenInAuthoring={(reviewedQuiz) => {
                setUploadedQuizForAuthoring(reviewedQuiz);
                setActiveTab('authoring');
              }}
            />
          )}

          {activeTab === 'timeline' && (
            <LearningTimelineView
              historyRecords={historyRecords}
              streak={stats.streak}
              onNavigateTab={(tab) => setActiveTab(tab as any)}
            />
          )}

          {activeTab === 'suggestions' && (
            <SuggestionsHubView
              stats={stats}
              persona={persona}
              historyRecords={historyRecords}
              onStartQuiz={handleStartQuiz}
              onSelectTab={(tab) => setActiveTab(tab)}
              onRewardXp={(xpBonus, gemsBonus) =>
                updateStats({
                  xp: stats.xp + xpBonus,
                  gems: stats.gems + gemsBonus,
                })
              }
            />
          )}

          {activeTab === 'music' && (
            <MusicStudioView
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

          {activeTab === 'integrations' && (
            <DataAndIntegrationsHubView
              stats={stats}
              historyRecords={historyRecords}
              onOpenGoogleWorkspace={() => setActiveTab('workspace')}
              onOpenSupabaseSync={() => setIsSupabaseModalOpen(true)}
              onNavigateToNotes={(topic) => {
                if (topic) setNotesInitialTopic(topic);
                setActiveTab('notes');
              }}
            />
          )}

          {activeTab === 'operations' && (
            <SystemOperationsDashboard />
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
              onOpenIntegrationsCenter={() => setActiveTab('integrations')}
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
              onFinishQuiz={(results) => {
                handleFinishQuiz(results);
                if (activeClassroomAssignment) {
                  try {
                    const currentWs = loadTeacherWorkspaceStateLocally(user?.uid);
                    const submitted = submitStudentAssessment(currentWs, {
                      assignmentId: activeClassroomAssignment.assignmentId,
                      studentId: activeClassroomAssignment.studentId,
                      studentName: activeClassroomAssignment.studentName,
                      answers: results.answers,
                      timeSpentSeconds: results.timeSpentSeconds,
                    });
                    saveTeacherWorkspaceStateLocally(submitted.state, user?.uid);
                    if (user?.uid) {
                      void syncAssessmentSubmissionToFirestore(submitted.submission);
                    }
                  } catch {
                    // non-blocking classroom submission sync
                  } finally {
                    setActiveClassroomAssignment(null);
                  }
                }
              }}
              onQuitQuiz={() => {
                setActiveClassroomAssignment(null);
                handleNewQuiz();
              }}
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
                className="w-full py-3 px-4 rounded-xl font-bold text-sm shadow-md transition-all hover:brightness-110 cursor-pointer"
                style={{
                  backgroundColor: 'var(--qm-button)',
                  color: 'var(--qm-button-ink)',
                }}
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
            <div
              className="max-w-md mx-auto my-16 p-8 rounded-3xl border text-center shadow-sm"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 border"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-card))',
                  borderColor: 'color-mix(in srgb, var(--qm-primary) 30%, var(--qm-border))',
                  color: 'var(--qm-primary-text)',
                }}
              >
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black mb-2" style={{ color: 'var(--qm-text)' }}>No Completed Results</h3>
              <p className="text-xs mb-6" style={{ color: 'var(--qm-text-muted)' }}>
                Complete an assessment session to view detailed AI analysis, Bloom taxonomies, and study flashcards.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveTab('studio');
                }}
                className="w-full py-3 px-4 rounded-xl font-bold text-sm shadow-md transition-all hover:brightness-110 cursor-pointer"
                style={{
                  backgroundColor: 'var(--qm-button)',
                  color: 'var(--qm-button-ink)',
                }}
              >
                Launch an Assessment
              </button>
            </div>
          )}
          </motion.div>
          </AnimatePresence>
          </Suspense>
          </LazyChunkErrorBoundary>
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation Bar (Hidden in Focus Mode or during active quiz) */}
      {!isFocusModeActive && activeTab !== 'runner' && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 backdrop-blur-xl border-t px-2 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-lg grid grid-cols-5 gap-1"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--qm-nav) 95%, transparent)',
            borderColor: 'var(--qm-border)',
            color: 'var(--qm-text)',
          }}
        >
          {(
            [
              { id: 'home', label: 'Hub', Icon: Home },
              { id: 'studio', label: 'Studio', Icon: Sparkles },
              { id: 'past_papers', label: 'Papers', Icon: BookOpen },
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
                className="nav-item-scale relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap min-h-[44px] transition-colors"
                style={{
                  color: isActive ? 'var(--qm-primary-text)' : 'var(--qm-text-muted)',
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId={canAnimate ? 'mobile-bottom-nav-pill' : undefined}
                    transition={getSpringTransition(animationStyle)}
                    className="absolute inset-0 rounded-xl border -z-10"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-card))',
                      borderColor: 'color-mix(in srgb, var(--qm-primary) 32%, var(--qm-border))',
                    }}
                  />
                )}
                <Icon className="w-4 h-4 mb-0.5 shrink-0" />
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
            className="nav-item-scale flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap min-h-[44px] transition-colors hover:opacity-100"
            style={{ color: 'var(--qm-text-muted)' }}
          >
            <Menu className="w-4 h-4 mb-0.5 shrink-0" />
            <span>More</span>
          </button>
        </nav>
      )}

      {/* Interactive AI Pedagogical Tutor Slide-over Drawer */}
      {isTutorOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      <LazyChunkErrorBoundary resetKey={`${isStarterTutorialOpen}-${isSettingsOpen}-${isUploadModalOpen}`} silentFallback>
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

        {isVoiceStudioOpen && (
          <VoiceSettingsModal
            isOpen={isVoiceStudioOpen}
            onClose={() => setIsVoiceStudioOpen(false)}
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
            mandatory={!academicProfile?.isConfigured && Boolean(user)}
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
            assessmentConfig={assessmentConfig}
            onUpdateAssessmentConfig={(cfg) => {
              const merged = { ...assessmentConfig, ...cfg };
              setAssessmentConfig(merged);
              if (user) {
                syncAssessmentConfigToCloud(merged);
              }
            }}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            onOpenAcademicProfileModal={() => setIsAcademicModalOpen(true)}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}
      </Suspense>
      </LazyChunkErrorBoundary>

      {/* Received Peer Shared Quiz Dialog */}
      <MotionModalShell
        isOpen={Boolean(receivedSharedQuiz)}
        onClose={() => setReceivedSharedQuiz(null)}
        maxWidthClass="max-w-lg"
        ariaLabel="Shared Quiz from Peer"
      >
        {receivedSharedQuiz && (
          <div className="relative w-full max-h-[90dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-indigo-200 dark:border-indigo-800/80 p-5 sm:p-7 space-y-5">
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
        )}
      </MotionModalShell>

      {/* Floating Quizzie Companion Widget (hidden during focus mode) */}
      {!isFocusModeActive && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {/* Floating Exam Toolkit Superpowers Dock (shown on active assessment/exam/study screens to avoid home/settings clutter) */}
      {!isFocusModeActive &&
        ['runner', 'exam', 'past_papers', 'written_examiner', 'oral_exam', 'lab', 'studio', 'notes'].includes(
          activeTab
        ) && (
          <div className={activeTab === 'studio' || activeTab === 'notes' ? 'hidden md:block' : 'block'}>
            <Suspense fallback={null}>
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
            </Suspense>
          </div>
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
    </MotionConfig>
  );
}
