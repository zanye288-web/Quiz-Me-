import {
  AcademicProfile,
  LearningTopicState,
  PersonalLearningProfile,
  PersonalMistakeRecord,
} from '../types/academicProfile';
import { getSubjectSpecialization } from '../data/academicCatalog';

const STORAGE_KEY = 'quizme_personal_learning_profile_v1';
const ACADEMIC_PROFILE_KEY = 'quizme_academic_profile_v1';

export function createEmptyPersonalLearningProfile(
  academicProfile: AcademicProfile | null = null
): PersonalLearningProfile {
  return {
    academicProfile,
    subjects: academicProfile?.preferredSubjects || [],
    studiedTopics: [],
    topicStates: {},
    learningObjectives: [],
    areasOfDifficulty: [],
    previousMistakes: [],
    overallAccuracy: 0,
    totalQuizzesLogged: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function getSavedAcademicProfile(): AcademicProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACADEMIC_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.subLevel) {
      return parsed as AcademicProfile;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAcademicProfile(profile: AcademicProfile): AcademicProfile {
  const stamped: AcademicProfile = {
    ...profile,
    isConfigured: true,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ACADEMIC_PROFILE_KEY, JSON.stringify(stamped));
      const lp = getPersonalLearningProfile();
      lp.academicProfile = stamped;
      if (stamped.preferredSubjects && stamped.preferredSubjects.length > 0) {
        const merged = Array.from(new Set([...stamped.preferredSubjects, ...lp.subjects]));
        lp.subjects = merged.slice(0, 16);
      }
      lp.updatedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lp));
      window.dispatchEvent(new CustomEvent('academic-profile-updated', { detail: stamped }));
      window.dispatchEvent(new CustomEvent('personal-learning-profile-updated', { detail: lp }));
    } catch (e) {
      console.warn('Could not persist academic profile:', e);
    }
  }
  return stamped;
}

export function getPersonalLearningProfile(): PersonalLearningProfile {
  const savedAcademic = getSavedAcademicProfile();
  if (typeof window === 'undefined') {
    return createEmptyPersonalLearningProfile(savedAcademic);
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createEmptyPersonalLearningProfile(savedAcademic);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as PersonalLearningProfile;
    return {
      ...createEmptyPersonalLearningProfile(savedAcademic),
      ...parsed,
      academicProfile: parsed.academicProfile || savedAcademic,
    };
  } catch {
    return createEmptyPersonalLearningProfile(savedAcademic);
  }
}

export function updatePersonalLearningProfile(
  patch: Partial<PersonalLearningProfile>
): PersonalLearningProfile {
  const current = getPersonalLearningProfile();
  const next: PersonalLearningProfile = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      if (next.academicProfile) {
        localStorage.setItem(ACADEMIC_PROFILE_KEY, JSON.stringify(next.academicProfile));
      }
      window.dispatchEvent(new CustomEvent('personal-learning-profile-updated', { detail: next }));
    } catch (e) {
      console.warn('Could not update personal learning profile:', e);
    }
  }
  return next;
}

export function resetPersonalLearningProfile(preserveAcademicProfile = true): PersonalLearningProfile {
  const academic = preserveAcademicProfile ? getSavedAcademicProfile() : null;
  const fresh = createEmptyPersonalLearningProfile(academic);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      if (!preserveAcademicProfile) {
        localStorage.removeItem(ACADEMIC_PROFILE_KEY);
      }
      window.dispatchEvent(new CustomEvent('personal-learning-profile-updated', { detail: fresh }));
    } catch {
      // ignore
    }
  }
  return fresh;
}

/**
 * Classifies an incorrect answer as either a temporary slip (high prior consistency & isolated miss)
 * or a persistent conceptual gap (low mastery, early attempts, or repeated misses).
 */
export function classifyErrorPattern(
  priorState: LearningTopicState | undefined,
  isCorrect: boolean
): 'temporary_slip' | 'conceptual_gap' | null {
  if (isCorrect) return null;
  if (!priorState || priorState.attempts < 3) {
    return 'conceptual_gap';
  }
  const recentCorrectCount = priorState.recentResults.slice(-4).filter(Boolean).length;
  if (priorState.ewmaAccuracy >= 75 && recentCorrectCount >= 3) {
    return 'temporary_slip';
  }
  return 'conceptual_gap';
}

export interface QuizOutcomeItem {
  topic: string;
  subject: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

/**
 * Updates topic mastery, distinguishes temporary slips from persistent conceptual gaps,
 * detects subject prerequisites, and refreshes areasOfDifficulty.
 */
export function recordQuizOutcomesToPersonalProfile(
  outcomes: QuizOutcomeItem[],
  profileInput?: PersonalLearningProfile
): PersonalLearningProfile {
  const profile = profileInput
    ? { ...profileInput, topicStates: { ...profileInput.topicStates } }
    : getPersonalLearningProfile();

  const subjectSet = new Set(profile.subjects);
  const studiedSet = new Set(profile.studiedTopics);
  const mistakes = [...profile.previousMistakes];
  const nowIso = new Date().toISOString();

  let totalQuizAttempts = 0;
  let totalQuizCorrect = 0;

  for (const item of outcomes) {
    const cleanSubject = (item.subject || 'General').trim();
    const cleanTopic = (item.topic || cleanSubject).trim();
    const key = `${cleanSubject}::${cleanTopic}`.toLowerCase();

    subjectSet.add(cleanSubject);
    studiedSet.add(cleanTopic);

    const prior = profile.topicStates[key] || {
      topic: cleanTopic,
      subject: cleanSubject,
      attempts: 0,
      correct: 0,
      ewmaAccuracy: 0,
      recentResults: [],
      recentSlipCount: 0,
      persistentGapCount: 0,
      masteryStatus: 'new' as const,
      detectedPrerequisites: [],
      lastPracticedAt: nowIso,
    };

    const errorClass = classifyErrorPattern(prior, item.isCorrect);

    const attempts = prior.attempts + 1;
    const correct = prior.correct + (item.isCorrect ? 1 : 0);
    const outcomeScore = item.isCorrect ? 100 : 0;

    // Gentle decay on isolated temporary slips vs stronger adjustment on true conceptual gaps
    const alpha =
      prior.attempts === 0
        ? 1
        : errorClass === 'temporary_slip'
        ? 0.14
        : 0.34;
    const ewmaAccuracy = Math.round(
      prior.attempts === 0
        ? outcomeScore
        : prior.ewmaAccuracy * (1 - alpha) + outcomeScore * alpha
    );

    const recentResults = [...prior.recentResults, item.isCorrect].slice(-8);
    const recentSlipCount =
      errorClass === 'temporary_slip'
        ? prior.recentSlipCount + 1
        : item.isCorrect
        ? Math.max(0, prior.recentSlipCount - 1)
        : prior.recentSlipCount;
    const persistentGapCount =
      errorClass === 'conceptual_gap'
        ? prior.persistentGapCount + 1
        : item.isCorrect
        ? Math.max(0, prior.persistentGapCount - 1)
        : prior.persistentGapCount;

    let masteryStatus: LearningTopicState['masteryStatus'] = 'learning';
    if (attempts >= 4 && ewmaAccuracy >= 85 && persistentGapCount === 0) {
      masteryStatus = 'mastered';
    } else if (ewmaAccuracy >= 72 && recentSlipCount > 0 && persistentGapCount === 0) {
      masteryStatus = 'slip_recovered';
    } else if (ewmaAccuracy >= 72) {
      masteryStatus = 'solid';
    } else if (persistentGapCount >= 2 || (attempts >= 2 && ewmaAccuracy < 58)) {
      masteryStatus = 'needs_remediation';
    }

    // Look up prerequisite chain from subject specialization
    const spec = getSubjectSpecialization(cleanSubject);
    const detectedPrerequisites: string[] = [...prior.detectedPrerequisites];
    const topicLower = cleanTopic.toLowerCase();
    for (const [subKey, prereqs] of Object.entries(spec.prerequisiteMap)) {
      if (topicLower.includes(subKey) || subKey.includes(topicLower)) {
        for (const p of prereqs) {
          if (!detectedPrerequisites.includes(p)) {
            detectedPrerequisites.push(p);
          }
        }
      }
    }

    profile.topicStates[key] = {
      topic: cleanTopic,
      subject: cleanSubject,
      attempts,
      correct,
      ewmaAccuracy,
      recentResults,
      recentSlipCount,
      persistentGapCount,
      masteryStatus,
      detectedPrerequisites,
      lastPracticedAt: nowIso,
    };

    if (!item.isCorrect) {
      const mRec: PersonalMistakeRecord = {
        id: `pm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        topic: cleanTopic,
        subject: cleanSubject,
        question: item.question.slice(0, 200),
        userAnswer: item.userAnswer || '(No answer)',
        correctAnswer: item.correctAnswer,
        classification: errorClass || 'conceptual_gap',
        timestamp: nowIso,
      };
      mistakes.unshift(mRec);
    }

    totalQuizAttempts += 1;
    if (item.isCorrect) totalQuizCorrect += 1;
  }

  // Recompute areas of difficulty strictly from persistent conceptual gaps (NOT isolated slips)
  const areasOfDifficulty = Object.values(profile.topicStates)
    .filter((st) => st.masteryStatus === 'needs_remediation' || st.persistentGapCount >= 2)
    .sort((a, b) => a.ewmaAccuracy - b.ewmaAccuracy)
    .map((st) => st.topic)
    .slice(0, 12);

  // Recompute overall accuracy across all tracked topic attempts
  let sumAttempts = 0;
  let sumCorrect = 0;
  for (const st of Object.values(profile.topicStates)) {
    sumAttempts += st.attempts;
    sumCorrect += st.correct;
  }
  const overallAccuracy =
    sumAttempts > 0
      ? Math.round((sumCorrect / sumAttempts) * 100)
      : totalQuizAttempts > 0
      ? Math.round((totalQuizCorrect / totalQuizAttempts) * 100)
      : profile.overallAccuracy;

  const updated: PersonalLearningProfile = {
    ...profile,
    subjects: Array.from(subjectSet).slice(0, 20),
    studiedTopics: Array.from(studiedSet).slice(0, 50),
    areasOfDifficulty,
    previousMistakes: mistakes.slice(0, 40),
    overallAccuracy,
    totalQuizzesLogged: profile.totalQuizzesLogged + (outcomes.length > 0 ? 1 : 0),
    updatedAt: nowIso,
  };

  if (typeof window !== 'undefined' && !profileInput) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('personal-learning-profile-updated', { detail: updated }));
    } catch {
      // ignore
    }
  }

  return updated;
}

/**
 * Compact JSON-serializable snapshot sent to backend AI endpoints (Quiz Generator & Tutor).
 */
export function buildCompactLearningContextForAI(): {
  academicProfile: AcademicProfile | null;
  subjects: string[];
  areasOfDifficulty: string[];
  learningObjectives: string[];
  recentMistakes: Array<{ topic: string; subject: string; classification: string }>;
  overallAccuracy: number;
} {
  const lp = getPersonalLearningProfile();
  return {
    academicProfile: lp.academicProfile || getSavedAcademicProfile(),
    subjects: lp.subjects.slice(0, 6),
    areasOfDifficulty: lp.areasOfDifficulty.slice(0, 5),
    learningObjectives: lp.learningObjectives.slice(0, 5),
    recentMistakes: lp.previousMistakes.slice(0, 5).map((m) => ({
      topic: m.topic,
      subject: m.subject,
      classification: m.classification,
    })),
    overallAccuracy: lp.overallAccuracy,
  };
}
