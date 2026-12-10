import { useCallback, useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { BadgeDefinition } from '../types/badges';
import type { AcademicProfile } from '../types/academicProfile';
import type { AssessmentConfig, PersonaType, QuizResponse, UserStats } from '../types/quiz';
import type { StudentRetentionState } from '../types/retention';
import type { QuizHistoryRecord } from '../components/HistoryView';
import type { DashboardTab } from '../components/DashboardSidebar';
import { saveMistakeToNotebook } from '../components/MistakeNotebookView';
import { addMascotCoinsGlobal, getSavedMascotPreferences } from '../components/MascotAvatar';
import { soundFx } from '../utils/audioEngine';
import { speechEngine } from '../utils/speech';
import { getLanguageByCode, isSupportedHumanLanguage } from '../data/languages';
import { detectSharedQuizInUrl, clearSharedQuizParamsFromUrl } from '../utils/shareUtils';
import { syncHistoryToOffline } from '../utils/offlineDataSync';
import { deleteRelationalHistory, clearRelationalHistory } from '../services/relationalDb';
import {
  clearAllQuizHistoryFromFirestore,
  deleteQuizFromFirestore,
  deleteQuizHistoryFromFirestore,
  getQuizFromFirestore,
  saveQuizToFirestore,
  SavedQuizDocument,
  subscribeQuizHistory,
  subscribeQuizzes,
} from '../services/firestore';
import {
  enqueueQuizCompletionSync,
  enqueueXpUpdateSync,
  getPendingSyncItems,
  QuizCompletionSyncItem,
  removePendingQuizHistorySync,
} from '../services/backgroundSyncService';
import { logRetentionEvent } from '../services/retentionEngine';
import { completeAssessmentPipeline } from '../services/learningOrchestrator';
import { recordQuestionBankExposure } from '../services/questionBankClient';
import { logUserActivity } from '../utils/activityLog';
import {
  loadEngagementStateLocally,
  persistEngagementStateEverywhere,
  processLearningCompletionForEngagement,
} from '../services/engagementEngine';
import { recordRecentQuiz } from '../utils/qolWorkspaceState';

export const HISTORY_STORAGE_KEY = 'quizme_assessment_history_v1';

interface UseQuizSessionParams {
  user: { uid: string; displayName?: string | null; photoURL?: string | null } | null;
  userProfileLevel?: number;
  userProfileDisplayName?: string;
  persona: PersonaType;
  stats: UserStats;
  latestStatsRef: MutableRefObject<UserStats>;
  setStats: Dispatch<SetStateAction<UserStats>>;
  assessmentConfig: AssessmentConfig;
  setAssessmentConfig: Dispatch<SetStateAction<AssessmentConfig>>;
  academicProfile: AcademicProfile | null;
  retentionStateRef: MutableRefObject<StudentRetentionState>;
  updateAndSyncRetentionState: (next: StudentRetentionState) => void;
  setActiveTab: Dispatch<SetStateAction<DashboardTab>>;
  setIsFocusMode: Dispatch<SetStateAction<boolean>>;
  setIsMobileSidebarOpen: Dispatch<SetStateAction<boolean>>;
  setIsUploadModalOpen: Dispatch<SetStateAction<boolean>>;
  setUploadedQuizForAuthoring: Dispatch<SetStateAction<QuizResponse | null>>;
  setReceivedSharedQuiz: Dispatch<
    SetStateAction<{ quiz: QuizResponse; source: 'direct' | 'cloud' } | null>
  >;
}

export function useQuizSession({
  user,
  userProfileLevel,
  userProfileDisplayName,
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
}: UseQuizSessionParams) {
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

  const [customQuizzes, setCustomQuizzes] = useState<SavedQuizDocument[]>([]);
  const [celebratingBadge, setCelebratingBadge] = useState<BadgeDefinition | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyRecords));
    } catch {
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyRecords.slice(0, 30)));
      } catch {
        // ignore storage quota errors
      }
    }
    void syncHistoryToOffline(historyRecords);
  }, [historyRecords]);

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
          const docSnap = await getQuizFromFirestore(detected.quizId);
          if (docSnap) {
            const reconstructed: QuizResponse = {
              app_name: 'Quiz Me!',
              persona: docSnap.persona || 'Student',
              quiz_title: docSnap.quiz_title,
              summary: docSnap.summary,
              difficulty: docSnap.difficulty,
              questions: docSnap.questions,
              study_guide: docSnap.study_guide,
              tags: docSnap.tags,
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

    void checkSharedQuiz();
  }, [setReceivedSharedQuiz]);

  const handleStartQuiz = useCallback(
    (quiz: QuizResponse) => {
      let questionsToRun = [...quiz.questions];
      if (assessmentConfig.shuffleQuestions) {
        questionsToRun = questionsToRun.sort(() => Math.random() - 0.5);
      }
      const updatedQuiz: QuizResponse = {
        ...quiz,
        questions: questionsToRun,
      };
      if (quiz.language && isSupportedHumanLanguage(quiz.language)) {
        const resolved = getLanguageByCode(quiz.language);
        const currentLang = speechEngine.getSettings().currentLanguage;
        if (!(resolved.bcp47.startsWith('en') && currentLang.startsWith('en'))) {
          speechEngine.setLanguage(resolved.bcp47);
        }
      }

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

      try {
        recordRecentQuiz(updatedQuiz, 'played');
      } catch {}

      setActiveQuiz(updatedQuiz);
      setQuizResults(null);
      setActiveTab('runner');
      setIsMobileSidebarOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [
      assessmentConfig.shuffleQuestions,
      retentionStateRef,
      setActiveTab,
      setAssessmentConfig,
      setIsMobileSidebarOpen,
      updateAndSyncRetentionState,
    ]
  );

  const handleFinishQuiz = useCallback(
    (results: {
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
      setActiveTab('complete');

      const attemptId = `attempt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const pipelineResult = completeAssessmentPipeline({
        attemptId,
        userId: user?.uid || 'local_scholar',
        persona,
        quiz: results.quiz,
        answers: results.answers,
        score: results.score,
        total: results.total,
        xpEarned: results.xpEarned,
        gemsEarned: results.gemsEarned,
        timeSpentSeconds: results.timeSpentSeconds,
        flaggedIds: results.flaggedIds,
        currentStats: stats,
        currentRetentionState: retentionStateRef.current,
        academicProfile,
        currentMascotCoins: getSavedMascotPreferences().coins,
        onSaveMistake: saveMistakeToNotebook,
        onAwardMascotCoins: (delta) => addMascotCoinsGlobal(delta),
      });

      if (pipelineResult.duplicate) {
        return;
      }

      if (pipelineResult.historyRecord) {
        setHistoryRecords((prev) => [pipelineResult.historyRecord!, ...prev]);
      }

      setQuizResults({
        ...results,
        xpEarned: pipelineResult.effectiveXpEarned,
        gemsEarned: pipelineResult.effectiveGemsEarned,
        summaryTags: pipelineResult.summaryTags,
        integrityNotice: pipelineResult.integrityNotice,
      });

      latestStatsRef.current = pipelineResult.updatedStats;
      setStats(pipelineResult.updatedStats);

      try {
        logUserActivity({
          id: `quiz_${attemptId}`,
          activityType: 'quiz_completed',
          title: results.quiz.quiz_title || 'Completed Practice Quiz',
          subject: results.quiz.subject || results.quiz.tags?.[0] || 'General Studies',
          topic: results.quiz.pedagogical_subtopic || results.quiz.difficulty || 'Assessment',
          scorePercentage: pipelineResult.percentage,
          xpEarned: pipelineResult.effectiveXpEarned,
          badgeAwarded: pipelineResult.newlyUnlockedBadge?.title,
          summary: `Scored ${results.score}/${results.total} (${pipelineResult.percentage}%) in ${Math.max(1, Math.round((results.timeSpentSeconds || 60) / 60))} min.`,
          deepLinkTab: 'history',
        });
      } catch {
        // Non-blocking activity log write
      }

      if (pipelineResult.percentage === 100) {
        soundFx.playEvent('quiz.personal_best');
      }
      if (pipelineResult.leveledUp) {
        soundFx.queueReward('ascension.level_up', `Scholar Rank ${pipelineResult.updatedStats.level}`);
      }
      if (pipelineResult.newlyUnlockedBadge) {
        soundFx.queueReward('ascension.achievement', pipelineResult.newlyUnlockedBadge.title);
        const badge = pipelineResult.newlyUnlockedBadge;
        setTimeout(() => setCelebratingBadge(badge), 700);
      }

      updateAndSyncRetentionState(pipelineResult.nextRetentionState);

      try {
        const currentEng = loadEngagementStateLocally(user?.uid);
        const { updatedState: nextEng, outcome } = processLearningCompletionForEngagement(
          currentEng,
          {
            attemptId,
            quizTitle: results.quiz.quiz_title,
            subject: results.quiz.subject || results.quiz.tags?.[0] || 'General Studies',
            score: results.score,
            total: results.total,
            accuracyPct: pipelineResult.percentage,
            timeSpentSeconds: results.timeSpentSeconds,
            streakDays: pipelineResult.updatedStats.streak,
            totalQuizzesCompleted: pipelineResult.updatedStats.quizzesCompleted,
          }
        );
        if (outcome.acceptedEffort) {
          void persistEngagementStateEverywhere(nextEng, user?.uid);
        }
      } catch {
        // Non-blocking engagement evaluation
      }

      // Non-blocking SM-2 spaced-repetition exposure sync for Question Bank items
      const bankOutcomes = results.answers
        .map((ans) => {
          const matchedQ = results.quiz.questions.find((q) => q.id === ans.questionId);
          if (!matchedQ?.bankQuestionId) return null;
          return {
            questionId: matchedQ.bankQuestionId,
            isCorrect: ans.isCorrect,
            subject: matchedQ.subject || results.quiz.subject,
            topic: matchedQ.topic || results.quiz.pedagogical_subtopic,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (bankOutcomes.length > 0) {
        void recordQuestionBankExposure({
          userId: user?.uid || 'guest_learner',
          quizId: results.quiz.quiz_title,
          outcomes: bankOutcomes,
        }).catch(() => {});
      }

      if (user && pipelineResult.historyRecord) {
        const mistakesCount = results.answers.filter((a) => !a.isCorrect).length;
        enqueueQuizCompletionSync({
          userId: user.uid,
          record: pipelineResult.historyRecord,
          attemptPayload: {
            id: pipelineResult.historyRecord.id,
            userId: user.uid,
            quizId: results.quiz.quiz_title,
            quizTitle: results.quiz.quiz_title,
            score: results.score,
            totalQuestions: results.total,
            accuracy: pipelineResult.percentage,
            timeSpentSeconds: results.timeSpentSeconds,
            xpEarned: pipelineResult.effectiveXpEarned,
            mistakesCount,
          },
          autoFlush: false,
        });

        enqueueXpUpdateSync({
          userId: user.uid,
          xpDelta: pipelineResult.effectiveXpEarned,
          newTotalXp: pipelineResult.updatedStats.xp,
          newLevel: pipelineResult.updatedStats.level,
          statsSnapshot: pipelineResult.updatedStats,
          ascensionProfile: pipelineResult.updatedAscensionProfile,
        });
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [
      academicProfile,
      latestStatsRef,
      persona,
      retentionStateRef,
      setActiveTab,
      setIsFocusMode,
      setStats,
      stats,
      updateAndSyncRetentionState,
      user,
    ]
  );

  const handleRestartQuiz = useCallback(() => {
    if (activeQuiz) {
      setActiveTab('runner');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activeQuiz, setActiveTab]);

  const handleNewQuiz = useCallback(() => {
    setIsFocusMode(false);
    setActiveTab('studio');
    setQuizResults(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [setActiveTab, setIsFocusMode]);

  const handleQuizUploaded = useCallback(
    async (quiz: QuizResponse) => {
      soundFx.playComplete();
      setIsUploadModalOpen(false);

      if (user) {
        try {
          const userLevel = userProfileLevel || stats.level || 1;
          const userAssessmentsCount = customQuizzes.filter((q) => q.creatorId === user.uid).length + 1;
          await saveQuizToFirestore(
            quiz,
            user.uid,
            user.displayName || 'Scholar',
            true,
            persona,
            user.photoURL,
            userLevel,
            userAssessmentsCount
          );
        } catch (err) {
          console.warn('Could not auto-save uploaded quiz to cloud:', err);
        }
      }

      setUploadedQuizForAuthoring(quiz);
      handleStartQuiz(quiz);
    },
    [
      customQuizzes,
      handleStartQuiz,
      persona,
      setIsUploadModalOpen,
      setUploadedQuizForAuthoring,
      stats.level,
      user,
      userProfileLevel,
    ]
  );

  const handleReviewHistoryRecord = useCallback(
    (record: QuizHistoryRecord) => {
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
    },
    [setActiveTab]
  );

  const handleRetakeHistoryRecord = useCallback(
    (quizData: QuizResponse) => {
      handleStartQuiz(quizData);
    },
    [handleStartQuiz]
  );

  const handleDeleteHistoryRecord = useCallback(
    (id: string) => {
      soundFx.playClick();
      setHistoryRecords((prev) => prev.filter((r) => r.id !== id));
      if (user) {
        removePendingQuizHistorySync(user.uid, id);
        deleteQuizHistoryFromFirestore(user.uid, id).catch((err) => {
          console.error('Error deleting quiz history from Firestore:', err);
        });
        void deleteRelationalHistory(id);
      }
    },
    [user]
  );

  const handleClearAllHistory = useCallback(async () => {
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
  }, [user]);

  const handleSaveQuizToLibrary = useCallback(
    async (quiz: QuizResponse) => {
      if (!user) {
        return;
      }
      try {
        const creatorId = user.uid;
        const creatorName = user.displayName || 'Scholar Creator';
        const userLevel = userProfileLevel || stats.level || 1;
        const userAssessmentsCount = customQuizzes.filter((q) => q.creatorId === creatorId).length + 1;
        await saveQuizToFirestore(
          quiz,
          creatorId,
          creatorName,
          true,
          persona,
          user.photoURL,
          userLevel,
          userAssessmentsCount
        );
      } catch (err) {
        console.error('Error saving quiz to Firestore library:', err);
      }
    },
    [customQuizzes, persona, stats.level, user, userProfileLevel]
  );

  const handlePublishActiveQuizToCommunity = useCallback(async () => {
    if (!activeQuiz) return;
    if (!user) {
      setActiveTab('community');
      return;
    }
    try {
      const creatorId = user.uid;
      const creatorName =
        userProfileDisplayName ||
        user.displayName ||
        (persona === 'Teacher' ? 'Educator Scholar' : 'Student Scholar');
      const userLevel = userProfileLevel || stats.level || 1;
      const userAssessmentsCount = customQuizzes.filter((q) => q.creatorId === creatorId).length + 1;
      await saveQuizToFirestore(
        activeQuiz,
        creatorId,
        creatorName,
        true,
        persona,
        user.photoURL,
        userLevel,
        userAssessmentsCount
      );
      soundFx.playStreak();
      setActiveTab('community');
    } catch (err) {
      console.error('Error publishing active quiz to community feed:', err);
    }
  }, [
    activeQuiz,
    customQuizzes,
    persona,
    setActiveTab,
    stats.level,
    user,
    userProfileDisplayName,
    userProfileLevel,
  ]);

  const handleDeleteCustomQuiz = useCallback(async (quizId: string) => {
    if (!user) return;
    try {
      await deleteQuizFromFirestore(quizId);
    } catch (err) {
      console.error('Error deleting custom quiz from Firestore:', err);
    }
  }, [user]);

  return {
    activeQuiz,
    setActiveQuiz,
    quizResults,
    setQuizResults,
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
  };
}
