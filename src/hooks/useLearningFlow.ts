import { useCallback, useEffect, useRef, useState } from 'react';
import type { AcademicProfile, DifficultyTier } from '../types/academicProfile';
import type { PersonaType, QuizResponse } from '../types/quiz';
import type { StudentRetentionState } from '../types/retention';
import { apiFetch, safeReadJsonResponse } from '../lib/apiClient';
import {
  fetchRetentionStateFromFirestore,
  saveRetentionStateToFirestore,
} from '../services/firestore';
import {
  ensureTodayMissions,
  ensureWeeklyChallenges,
  evaluateSmartNotifications,
  loadRetentionState,
  logRetentionEvent,
  mergeCloudAndLocalRetentionState,
  saveRetentionState,
  subscribeRetentionState,
} from '../services/retentionEngine';
import {
  completeMistakeReviewActivity,
  completeStudyNotesActivity,
} from '../services/learningOrchestrator';
import { logUserActivity } from '../utils/activityLog';

interface UseLearningFlowParams {
  userId?: string;
  persona: PersonaType;
  academicProfile: AcademicProfile | null;
}

export function useLearningFlow({
  userId,
  persona,
  academicProfile,
}: UseLearningFlowParams) {
  const [isGeneratingTargetedQuiz, setIsGeneratingTargetedQuiz] = useState(false);
  const [targetedQuizNotice, setTargetedQuizNotice] = useState<string | null>(null);

  const [retentionState, setRetentionState] = useState<StudentRetentionState>(() => {
    const base = loadRetentionState(academicProfile);
    return ensureWeeklyChallenges(ensureTodayMissions(base, academicProfile), academicProfile);
  });
  const retentionStateRef = useRef<StudentRetentionState>(retentionState);

  useEffect(() => {
    retentionStateRef.current = retentionState;
  }, [retentionState]);

  const updateAndSyncRetentionState = useCallback(
    (next: StudentRetentionState) => {
      const saved = saveRetentionState(next);
      retentionStateRef.current = saved;
      setRetentionState(saved);
      if (userId && typeof navigator !== 'undefined' && navigator.onLine) {
        saveRetentionStateToFirestore(userId, saved).catch(() => {});
      }
    },
    [userId]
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

    return subscribeRetentionState((updated) => {
      retentionStateRef.current = updated;
      setRetentionState(updated);
    });
  }, [academicProfile]);

  // Merge cloud retention state when signed-in user changes
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const cloud = await fetchRetentionStateFromFirestore(userId);
      if (cancelled) return;
      const local = loadRetentionState(academicProfile);
      const merged = cloud ? mergeCloudAndLocalRetentionState(local, cloud) : local;
      const ready = evaluateSmartNotifications(
        ensureWeeklyChallenges(ensureTodayMissions(merged, academicProfile), academicProfile)
      );
      saveRetentionState(ready);
      setRetentionState(ready);
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        saveRetentionStateToFirestore(userId, ready).catch(() => {});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, academicProfile]);

  // Progress missions/challenges via unified orchestrator when mistakes are reviewed or notes studied
  useEffect(() => {
    const handleMistakeReviewed = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const next = completeMistakeReviewActivity({
        userId: userId || 'local_scholar',
        currentRetentionState: retentionStateRef.current,
        academicProfile,
        subject: detail.subject,
        topic: detail.topic,
      });
      updateAndSyncRetentionState(next);
      logUserActivity({
        activityType: 'mistake_resolved',
        title: `Reviewed Mistake: ${detail.topic || detail.subject || 'Practice Question'}`,
        subject: detail.subject || 'General Studies',
        topic: detail.topic || 'Misconception Repair',
        xpEarned: 25,
        summary: 'Practiced and cleared an item from your Mistake Notebook.',
        deepLinkTab: 'mistakes',
      });
    };

    const handleNotesStudied = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const next = completeStudyNotesActivity({
        userId: userId || 'local_scholar',
        currentRetentionState: retentionStateRef.current,
        academicProfile,
        subject: detail.subject,
        topic: detail.topic,
      });
      updateAndSyncRetentionState(next);
      logUserActivity({
        activityType: 'syllabus_mastered',
        title: `Studied Concept Notes: ${detail.topic || detail.subject || 'Study Guide'}`,
        subject: detail.subject || 'General Studies',
        topic: detail.topic || 'Concept Revision',
        xpEarned: 30,
        summary: 'Completed active revision in Intelligent Study Notes.',
        deepLinkTab: 'notes',
      });
    };

    window.addEventListener('quizme-mistake-reviewed', handleMistakeReviewed);
    window.addEventListener('quizme-notes-studied', handleNotesStudied);
    return () => {
      window.removeEventListener('quizme-mistake-reviewed', handleMistakeReviewed);
      window.removeEventListener('quizme-notes-studied', handleNotesStudied);
    };
  }, [userId, academicProfile, updateAndSyncRetentionState]);

  const lastTargetedRequestRef = useRef<{
    params: {
      subject: string;
      topic: string;
      difficulty?: DifficultyTier;
      questionCount?: number;
    };
    onQuizReady: (quiz: QuizResponse) => void;
  } | null>(null);

  const launchTargetedCalibratedQuiz = useCallback(
    async (
      params: {
        subject: string;
        topic: string;
        difficulty?: DifficultyTier;
        questionCount?: number;
      },
      onQuizReady: (quiz: QuizResponse) => void
    ) => {
      lastTargetedRequestRef.current = { params, onQuizReady };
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
        const data = await safeReadJsonResponse<any>(res);
        if (!res.ok || !data.success || !data.quiz) {
          throw new Error(data.error || 'Could not generate targeted practice quiz right now.');
        }
        onQuizReady(data.quiz);
      } catch (err: any) {
        setTargetedQuizNotice(
          err?.message ||
            'Targeted quiz generation is currently unavailable. Check your connection or try Quiz Studio.'
        );
      } finally {
        setIsGeneratingTargetedQuiz(false);
      }
    },
    [persona, academicProfile]
  );

  const retryLastTargetedQuiz = useCallback(() => {
    const last = lastTargetedRequestRef.current;
    if (!last || isGeneratingTargetedQuiz) return;
    void launchTargetedCalibratedQuiz(last.params, last.onQuizReady);
  }, [isGeneratingTargetedQuiz, launchTargetedCalibratedQuiz]);

  return {
    retentionState,
    retentionStateRef,
    updateAndSyncRetentionState,
    isGeneratingTargetedQuiz,
    targetedQuizNotice,
    setTargetedQuizNotice,
    launchTargetedCalibratedQuiz,
    retryLastTargetedQuiz,
  };
}
