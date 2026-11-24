import type { AcademicProfile, DifficultyTier } from '../types/academicProfile';
import type {
  AdaptiveDailyMission,
  CompetitionMode,
  DailyMissionOption,
  DifficultyPerformanceBucket,
  FlexibleStreakState,
  LearningGoalItem,
  NotificationPreferences,
  RetentionAnalyticsSummary,
  RetentionTelemetryEvent,
  SmartNotification,
  SmartRecommendationItem,
  StudentRetentionState,
  TopicMasteryRecord,
  TopicMasteryStage,
  WeeklyChallenge,
} from '../types/retention';
import { getSubLevelMeta, getSubjectSpecialization } from '../data/academicCatalog';
import { normalizeDifficultyTier } from '../utils/academicCalibration';
import { getSavedAcademicProfile, getPersonalLearningProfile } from '../utils/personalLearningIntelligence';
import { loadSavedMistakes } from '../components/MistakeNotebookView';

const RETENTION_STORAGE_KEY = 'quizme_retention_engine_v1';

let inMemoryRetentionCache: StudentRetentionState | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === RETENTION_STORAGE_KEY) {
      inMemoryRetentionCache = null;
    }
  });
}

type RetentionListener = (state: StudentRetentionState) => void;
const retentionListeners: Set<RetentionListener> = new Set();

export function subscribeRetentionState(listener: RetentionListener): () => void {
  retentionListeners.add(listener);
  return () => {
    retentionListeners.delete(listener);
  };
}

function notifyRetentionListeners(state: StudentRetentionState) {
  retentionListeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      // ignore listener error
    }
  });
}

// ---------------------------------------------------------------------------
// 1. LOCAL DATE & TIMEZONE UTILITIES (Never UTC-shifted)
// ---------------------------------------------------------------------------

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffLocalDays(fromDateKey: string, toDateKey: string): number {
  const [y1, m1, d1] = fromDateKey.split('-').map(Number);
  const [y2, m2, d2] = toDateKey.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86400000);
}

export function addDaysToLocalKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return getLocalDateKey(dt);
}

export function getLocalWeekKey(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dayNum);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getCurrentWeekLocalDates(date: Date = new Date()): string[] {
  const dayOfWeek = date.getDay() === 0 ? 7 : date.getDay(); // Mon=1..Sun=7
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (dayOfWeek - 1));
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    days.push(getLocalDateKey(dt));
  }
  return days;
}

// ---------------------------------------------------------------------------
// 2. INITIAL STATE & SAFE STORAGE
// ---------------------------------------------------------------------------

function createEmptyDifficultyMap(): Record<DifficultyTier, DifficultyPerformanceBucket> {
  return {
    Beginner: { attempts: 0, correct: 0 },
    Easy: { attempts: 0, correct: 0 },
    Intermediate: { attempts: 0, correct: 0 },
    Advanced: { attempts: 0, correct: 0 },
    Expert: { attempts: 0, correct: 0 },
  };
}

export function createDefaultNotificationPreferences(
  academicProfile?: Partial<AcademicProfile> | null
): NotificationPreferences {
  const isChildStage =
    academicProfile?.stage === 'early_education' || academicProfile?.stage === 'primary';
  return {
    enabled: true,
    frequency: isChildStage ? 'minimal' : 'balanced',
    quietHoursStart: isChildStage ? 19 : 21,
    quietHoursEnd: isChildStage ? 8 : 7,
    childSafeguardMode: isChildStage,
    categories: {
      missions: true,
      weeklyReport: true,
      milestones: true,
      spacedRevision: true,
      goals: true,
    },
  };
}

export function createInitialRetentionState(
  academicProfile?: Partial<AcademicProfile> | null
): StudentRetentionState {
  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const weekKey = getLocalWeekKey(now);
  return {
    version: 1,
    topicMastery: {},
    missionsDateKey: '',
    dailyMissions: [],
    totalMissionsCompleted: 0,
    streak: {
      currentStreak: 0,
      bestStreak: 0,
      weeklyGoalDays: 5,
      activeLocalDates: [],
      lastActiveLocalDate: null,
      recoveryOpportunity: null,
      recoveriesUsedCount: 0,
      milestonesUnlocked: [],
    },
    weekKey,
    weeklyChallenges: [],
    competitionMode: 'private_personal_best',
    learningGoals: [],
    notificationPrefs: createDefaultNotificationPreferences(academicProfile),
    notifications: [],
    telemetryEvents: [],
    weeklyStudyMinutes: {},
    weeklyXpByDate: {},
    claimedMilestones: {},
    updatedAt: now.toISOString(),
  };
}

export function loadRetentionState(
  academicProfile?: Partial<AcademicProfile> | null
): StudentRetentionState {
  if (typeof window === 'undefined') {
    return createInitialRetentionState(academicProfile);
  }
  if (inMemoryRetentionCache) {
    return inMemoryRetentionCache;
  }
  try {
    const raw = localStorage.getItem(RETENTION_STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialRetentionState(academicProfile || getSavedAcademicProfile());
      localStorage.setItem(RETENTION_STORAGE_KEY, JSON.stringify(fresh));
      inMemoryRetentionCache = fresh;
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<StudentRetentionState>;
    const base = createInitialRetentionState(academicProfile || getSavedAcademicProfile());
    const hydrated: StudentRetentionState = {
      ...base,
      ...parsed,
      streak: { ...base.streak, ...(parsed.streak || {}) },
      notificationPrefs: {
        ...base.notificationPrefs,
        ...(parsed.notificationPrefs || {}),
        categories: {
          ...base.notificationPrefs.categories,
          ...(parsed.notificationPrefs?.categories || {}),
        },
      },
      topicMastery: parsed.topicMastery || {},
      dailyMissions: Array.isArray(parsed.dailyMissions) ? parsed.dailyMissions : [],
      weeklyChallenges: Array.isArray(parsed.weeklyChallenges) ? parsed.weeklyChallenges : [],
      learningGoals: Array.isArray(parsed.learningGoals) ? parsed.learningGoals : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      telemetryEvents: Array.isArray(parsed.telemetryEvents) ? parsed.telemetryEvents : [],
      weeklyStudyMinutes: parsed.weeklyStudyMinutes || {},
      weeklyXpByDate: parsed.weeklyXpByDate || {},
      claimedMilestones: parsed.claimedMilestones || {},
    };
    inMemoryRetentionCache = hydrated;
    return hydrated;
  } catch {
    return createInitialRetentionState(academicProfile);
  }
}

export function saveRetentionState(state: StudentRetentionState): StudentRetentionState {
  const stamped: StudentRetentionState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  inMemoryRetentionCache = stamped;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(RETENTION_STORAGE_KEY, JSON.stringify(stamped));
      window.dispatchEvent(new CustomEvent('retention-state-updated', { detail: stamped }));
    } catch (e) {
      console.warn('Notice persisting retention state:', e);
    }
  }
  notifyRetentionListeners(stamped);
  return stamped;
}

export function mergeCloudAndLocalRetentionState(
  local: StudentRetentionState,
  cloud: Partial<StudentRetentionState>
): StudentRetentionState {
  const mergedTopics: Record<string, TopicMasteryRecord> = { ...local.topicMastery };
  if (cloud.topicMastery) {
    for (const [key, cRec] of Object.entries(cloud.topicMastery)) {
      const lRec = mergedTopics[key];
      if (!lRec || cRec.questionsAttempted > lRec.questionsAttempted) {
        mergedTopics[key] = cRec;
      }
    }
  }

  const mergedDates = Array.from(
    new Set([...(local.streak?.activeLocalDates || []), ...(cloud.streak?.activeLocalDates || [])])
  )
    .sort()
    .slice(-120);

  const cloudTs = cloud.updatedAt ? new Date(cloud.updatedAt).getTime() : 0;
  const localTs = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
  const preferCloud = cloudTs > localTs;

  const mergedGoalsMap = new Map<string, LearningGoalItem>();
  [...(local.learningGoals || []), ...(cloud.learningGoals || [])].forEach((g) => {
    mergedGoalsMap.set(g.id, g);
  });

  return {
    ...local,
    ...(preferCloud ? cloud : {}),
    topicMastery: mergedTopics,
    learningGoals: Array.from(mergedGoalsMap.values()).slice(0, 20),
    streak: {
      ...(preferCloud ? cloud.streak || local.streak : local.streak),
      activeLocalDates: mergedDates,
      bestStreak: Math.max(local.streak.bestStreak || 0, cloud.streak?.bestStreak || 0),
    },
    claimedMilestones: {
      ...(local.claimedMilestones || {}),
      ...(cloud.claimedMilestones || {}),
    },
    totalMissionsCompleted: Math.max(
      local.totalMissionsCompleted || 0,
      cloud.totalMissionsCompleted || 0
    ),
  };
}

// ---------------------------------------------------------------------------
// 3. 5-STAGE TOPIC MASTERY ENGINE
// ---------------------------------------------------------------------------

export function classifyTopicMasteryStage(record: {
  questionsAttempted: number;
  masteryPercent: number;
  confidenceScore: number;
  repeatedMistakesCount: number;
  performanceByDifficulty: Record<DifficultyTier, DifficultyPerformanceBucket>;
}): TopicMasteryStage {
  if (record.questionsAttempted <= 0) return 'not_started';

  const tiersPracticed = (Object.keys(record.performanceByDifficulty) as DifficultyTier[]).filter(
    (t) => (record.performanceByDifficulty[t]?.attempts || 0) > 0
  );
  const higherTierEvidence =
    (record.performanceByDifficulty.Intermediate?.attempts || 0) >= 2 ||
    (record.performanceByDifficulty.Advanced?.attempts || 0) >= 1 ||
    (record.performanceByDifficulty.Expert?.attempts || 0) >= 1;

  // Strict Mastery Gate: cannot earn Mastered from a single quiz or solely Beginner/Easy spam
  if (
    record.questionsAttempted >= 8 &&
    record.masteryPercent >= 82 &&
    record.confidenceScore >= 70 &&
    record.repeatedMistakesCount === 0 &&
    (tiersPracticed.length >= 2 || higherTierEvidence)
  ) {
    return 'mastered';
  }

  if (
    record.questionsAttempted >= 5 &&
    record.masteryPercent >= 70 &&
    record.confidenceScore >= 50
  ) {
    return 'proficient';
  }

  if (record.questionsAttempted >= 3 && record.masteryPercent >= 45) {
    return 'developing';
  }

  return 'learning';
}

export function getMasteryStageLabel(stage: TopicMasteryStage): {
  label: string;
  badgeText: string;
  toneClass: string;
} {
  switch (stage) {
    case 'mastered':
      return {
        label: 'Mastered',
        badgeText: 'Stage 5 · Mastered',
        toneClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800',
      };
    case 'proficient':
      return {
        label: 'Proficient',
        badgeText: 'Stage 4 · Proficient',
        toneClass: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800',
      };
    case 'developing':
      return {
        label: 'Developing',
        badgeText: 'Stage 3 · Developing',
        toneClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800',
      };
    case 'learning':
      return {
        label: 'Learning',
        badgeText: 'Stage 2 · Learning',
        toneClass: 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800',
      };
    default:
      return {
        label: 'Not Started',
        badgeText: 'Stage 1 · Not Started',
        toneClass: 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
      };
  }
}

export interface TopicOutcomeInput {
  subject: string;
  topic: string;
  difficulty?: string;
  isCorrect: boolean;
  isRepeatedMistake?: boolean;
}

const DIFFICULTY_WEIGHTS: Record<DifficultyTier, number> = {
  Beginner: 0.85,
  Easy: 0.95,
  Intermediate: 1.0,
  Advanced: 1.12,
  Expert: 1.22,
};

export function updateTopicMasteryFromSession(
  state: StudentRetentionState,
  outcomes: TopicOutcomeInput[],
  now: Date = new Date()
): { updatedState: StudentRetentionState; improvedTopics: string[]; newlyMasteredTopics: string[] } {
  if (!outcomes || outcomes.length === 0) {
    return { updatedState: state, improvedTopics: [], newlyMasteredTopics: [] };
  }

  const nowIso = now.toISOString();
  const nextTopicMastery = { ...state.topicMastery };
  const improvedTopics: string[] = [];
  const newlyMasteredTopics: string[] = [];

  // Group batch outcomes by subject::topic so session accuracy is recorded cleanly once per topic
  const grouped = new Map<string, { subject: string; topic: string; items: TopicOutcomeInput[] }>();
  for (const o of outcomes) {
    const cleanSubject = (o.subject || 'General').trim();
    const cleanTopic = (o.topic || cleanSubject).trim();
    const key = `${cleanSubject.toLowerCase()}::${cleanTopic.toLowerCase()}`;
    if (!grouped.has(key)) {
      grouped.set(key, { subject: cleanSubject, topic: cleanTopic, items: [] });
    }
    grouped.get(key)!.items.push(o);
  }

  for (const [key, group] of grouped.entries()) {
    const existing: TopicMasteryRecord = nextTopicMastery[key]
      ? {
          ...nextTopicMastery[key],
          performanceByDifficulty: { ...nextTopicMastery[key].performanceByDifficulty },
          sessionAccuracies: [...nextTopicMastery[key].sessionAccuracies],
        }
      : {
          key,
          subject: group.subject,
          topic: group.topic,
          questionsAttempted: 0,
          correctAnswers: 0,
          incorrectAnswers: 0,
          performanceByDifficulty: createEmptyDifficultyMap(),
          repeatedMistakesCount: 0,
          sessionAccuracies: [],
          improvementDelta: 0,
          firstLearnedAt: nowIso,
          lastLearnedAt: nowIso,
          lastRevisedAt: null,
          revisionIntervalDays: 1,
          nextRevisionDueAt: nowIso,
          confidenceScore: 0,
          masteryPercent: 0,
          stage: 'not_started',
        };

    const prevStage = existing.stage;
    const prevMastery = existing.masteryPercent;
    const isRevision = existing.questionsAttempted > 0;

    let sessionCorrect = 0;
    let repeatedInBatch = 0;

    for (const item of group.items) {
      const tier = normalizeDifficultyTier(item.difficulty);
      const bucket = existing.performanceByDifficulty[tier] || { attempts: 0, correct: 0 };
      existing.performanceByDifficulty[tier] = {
        attempts: bucket.attempts + 1,
        correct: bucket.correct + (item.isCorrect ? 1 : 0),
      };
      existing.questionsAttempted += 1;
      if (item.isCorrect) {
        existing.correctAnswers += 1;
        sessionCorrect += 1;
      } else {
        existing.incorrectAnswers += 1;
        if (item.isRepeatedMistake) repeatedInBatch += 1;
      }
    }

    const sessionAcc = Math.round((sessionCorrect / group.items.length) * 100);
    existing.sessionAccuracies = [...existing.sessionAccuracies, sessionAcc].slice(-10);

    // Improvement across attempts: latest accuracy vs earlier sessions average
    if (existing.sessionAccuracies.length >= 2) {
      const earlier = existing.sessionAccuracies.slice(0, -1);
      const earlierAvg = earlier.reduce((a, b) => a + b, 0) / earlier.length;
      existing.improvementDelta = Math.round(sessionAcc - earlierAvg);
    } else {
      existing.improvementDelta = 0;
    }

    if (repeatedInBatch > 0) {
      existing.repeatedMistakesCount += repeatedInBatch;
    } else if (sessionAcc >= 80 && existing.repeatedMistakesCount > 0) {
      // Genuine high-accuracy demonstration gradually resolves old repeated mistake flag
      existing.repeatedMistakesCount = Math.max(0, existing.repeatedMistakesCount - 1);
    }

    // Weighted accuracy across difficulty tiers
    let weightedSum = 0;
    let weightTotal = 0;
    const tiersUsed = (Object.keys(existing.performanceByDifficulty) as DifficultyTier[]).filter(
      (t) => existing.performanceByDifficulty[t].attempts > 0
    );

    for (const tier of tiersUsed) {
      const b = existing.performanceByDifficulty[tier];
      const tierAcc = b.correct / b.attempts;
      const w = b.attempts * DIFFICULTY_WEIGHTS[tier];
      weightedSum += tierAcc * w;
      weightTotal += w;
    }

    const weightedAccPct = weightTotal > 0 ? (weightedSum / weightTotal) * 100 : 0;

    // Sample & difficulty breadth confidence (0..100)
    const sampleFactor = Math.min(70, Math.round((existing.questionsAttempted / 10) * 70));
    const breadthFactor = Math.min(30, tiersUsed.length * 12);
    existing.confidenceScore = Math.min(100, sampleFactor + breadthFactor);

    // Mastery cannot exceed confidence-adjusted ceiling + mistake penalty
    const mistakePenalty = Math.min(28, existing.repeatedMistakesCount * 7);
    const singleQuizCap = existing.sessionAccuracies.length <= 1 ? 74 : 100;
    const confidenceScale = 0.7 + (existing.confidenceScore / 100) * 0.3;

    existing.masteryPercent = Math.max(
      0,
      Math.min(singleQuizCap, Math.round(weightedAccPct * confidenceScale - mistakePenalty))
    );

    existing.stage = classifyTopicMasteryStage(existing);

    // Spaced revision interval update (SM-2 adaptation)
    if (sessionAcc < 60) {
      existing.revisionIntervalDays = 1;
    } else if (existing.sessionAccuracies.length === 1) {
      existing.revisionIntervalDays = 2;
    } else if (sessionAcc >= 85) {
      existing.revisionIntervalDays = Math.min(30, Math.round(existing.revisionIntervalDays * 2));
    } else {
      existing.revisionIntervalDays = Math.min(14, existing.revisionIntervalDays + 2);
    }

    existing.lastLearnedAt = nowIso;
    if (isRevision) existing.lastRevisedAt = nowIso;
    existing.nextRevisionDueAt = new Date(
      now.getTime() + existing.revisionIntervalDays * 86400000
    ).toISOString();

    nextTopicMastery[key] = existing;

    if (
      (prevMastery > 0 && existing.masteryPercent - prevMastery >= 5) ||
      (prevStage !== 'not_started' && existing.stage !== prevStage && existing.masteryPercent > prevMastery)
    ) {
      improvedTopics.push(existing.topic);
    }
    if (prevStage !== 'mastered' && existing.stage === 'mastered') {
      newlyMasteredTopics.push(existing.topic);
    }
  }

  return {
    updatedState: {
      ...state,
      topicMastery: nextTopicMastery,
    },
    improvedTopics,
    newlyMasteredTopics,
  };
}

export function getSpacedRevisionDueTopics(
  state: StudentRetentionState,
  now: Date = new Date()
): Array<{ record: TopicMasteryRecord; daysOverdue: number; isDue: boolean }> {
  const nowMs = now.getTime();
  return Object.values(state.topicMastery)
    .filter((r) => r.questionsAttempted > 0)
    .map((record) => {
      const dueMs = new Date(record.nextRevisionDueAt).getTime();
      const daysOverdue = Math.round((nowMs - dueMs) / 86400000);
      return {
        record,
        daysOverdue,
        isDue: nowMs >= dueMs || record.masteryPercent < 65,
      };
    })
    .sort((a, b) => {
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      return a.record.masteryPercent - b.record.masteryPercent;
    });
}

// ---------------------------------------------------------------------------
// 4. FLEXIBLE, NON-PUNITIVE STREAK SYSTEM
// ---------------------------------------------------------------------------

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

export function recordFlexibleStreakActivity(
  state: StudentRetentionState,
  now: Date = new Date()
): { updatedState: StudentRetentionState; newMilestone: number | null } {
  const todayKey = getLocalDateKey(now);
  const streak = { ...state.streak, activeLocalDates: [...state.streak.activeLocalDates] };
  let newMilestone: number | null = null;

  if (!streak.activeLocalDates.includes(todayKey)) {
    streak.activeLocalDates = [...streak.activeLocalDates, todayKey].sort().slice(-180);
  }

  if (streak.lastActiveLocalDate === todayKey) {
    return { updatedState: { ...state, streak }, newMilestone: null };
  }

  if (!streak.lastActiveLocalDate) {
    streak.currentStreak = 1;
  } else {
    const gap = diffLocalDays(streak.lastActiveLocalDate, todayKey);
    if (gap === 1) {
      streak.currentStreak = Math.max(1, streak.currentStreak + 1);
      streak.recoveryOpportunity = null;
    } else if (gap === 2) {
      // Missed only 1 calendar day: pause cleanly at 1 OR offer flexible recovery to restore!
      const missedKey = addDaysToLocalKey(todayKey, -1);
      streak.recoveryOpportunity = {
        missedLocalDate: missedKey,
        expiresAtLocalDate: addDaysToLocalKey(todayKey, 1),
        recovered: false,
      };
      streak.currentStreak = Math.max(1, streak.currentStreak); // Hold streak steady instead of wiping immediately!
    } else if (gap > 2) {
      // Returning after a longer break: fresh welcoming restart without guilt
      streak.currentStreak = 1;
      streak.recoveryOpportunity = null;
    }
  }

  streak.lastActiveLocalDate = todayKey;
  streak.bestStreak = Math.max(streak.bestStreak, streak.currentStreak);

  for (const m of STREAK_MILESTONES) {
    if (streak.currentStreak >= m && !streak.milestonesUnlocked.includes(m)) {
      streak.milestonesUnlocked = [...streak.milestonesUnlocked, m];
      newMilestone = m;
    }
  }

  return { updatedState: { ...state, streak }, newMilestone };
}

export function completeStreakRecovery(
  state: StudentRetentionState,
  now: Date = new Date()
): { updatedState: StudentRetentionState; recovered: boolean } {
  const opp = state.streak.recoveryOpportunity;
  const todayKey = getLocalDateKey(now);
  if (!opp || opp.recovered || diffLocalDays(todayKey, opp.expiresAtLocalDate) < 0) {
    return { updatedState: state, recovered: false };
  }

  const activeDates = Array.from(
    new Set([...state.streak.activeLocalDates, opp.missedLocalDate, todayKey])
  )
    .sort()
    .slice(-180);

  const nextStreak: FlexibleStreakState = {
    ...state.streak,
    currentStreak: state.streak.currentStreak + 1,
    bestStreak: Math.max(state.streak.bestStreak, state.streak.currentStreak + 1),
    activeLocalDates: activeDates,
    recoveryOpportunity: { ...opp, recovered: true },
    recoveriesUsedCount: state.streak.recoveriesUsedCount + 1,
  };

  return {
    updatedState: { ...state, streak: nextStreak },
    recovered: true,
  };
}

// ---------------------------------------------------------------------------
// 5. ADAPTIVE DAILY MISSIONS ENGINE (LOCAL DATE REFRESH + ALTERNATIVES)
// ---------------------------------------------------------------------------

export function generateAdaptiveMissionsForToday(
  state: StudentRetentionState,
  academicProfile?: Partial<AcademicProfile> | null,
  now: Date = new Date()
): AdaptiveDailyMission[] {
  const todayKey = getLocalDateKey(now);
  const subMeta = getSubLevelMeta(academicProfile?.subLevel);
  const learningProfile = getPersonalLearningProfile();
  const mistakes = loadSavedMistakes().filter((m) => m.status !== 'mastered');

  // Identify weakest or due topic dynamically from actual records
  const dueTopics = getSpacedRevisionDueTopics(state, now);
  const weakTopicRecord =
    dueTopics.find((d) => d.record.masteryPercent < 70)?.record || dueTopics[0]?.record;

  const primarySubject =
    weakTopicRecord?.subject ||
    academicProfile?.preferredSubjects?.[0] ||
    learningProfile.subjects[0] ||
    'Mathematics';

  const weakTopicName =
    weakTopicRecord?.topic ||
    learningProfile.areasOfDifficulty[0] ||
    Object.keys(getSubjectSpecialization(primarySubject).prerequisiteMap)[0] ||
    `${primarySubject} Core Foundations`;

  const secondarySubject =
    academicProfile?.preferredSubjects?.[1] ||
    learningProfile.subjects.find((s) => s !== primarySubject) ||
    (primarySubject === 'Biology' ? 'Chemistry' : 'Biology');

  const questionTarget =
    subMeta.complexityRank <= 2.5 ? 5 : subMeta.complexityRank <= 5.5 ? 8 : 10;

  // Mission 1: Subject Practice / Improvement
  const m1AltQuiz: DailyMissionOption = {
    id: `m1_alt_notes_${todayKey}`,
    missionType: 'vocabulary_notes',
    title: `Study Key Concepts in ${primarySubject}`,
    description: `Read a calibrated study guide on ${weakTopicName} to strengthen core definitions.`,
    whyRecommended: 'Reading a concise breakdown first prepares you for higher accuracy on practice quizzes.',
    subject: primarySubject,
    topic: weakTopicName,
    targetCount: 1,
    effortLevel: 'light',
    difficulty: 'Easy',
    xpReward: 95,
    gemsReward: 12,
  };

  const m1Primary: AdaptiveDailyMission = {
    id: `m1_quiz_${todayKey}`,
    localDateKey: todayKey,
    missionType: weakTopicRecord && weakTopicRecord.masteryPercent < 65 ? 'weak_subject_practice' : 'quiz',
    title: `Complete a ${questionTarget}-question ${primarySubject} quiz`,
    description: `Practice ${weakTopicName} calibrated cleanly for ${subMeta.shortLabel}.`,
    whyRecommended: weakTopicRecord
      ? `Your mastery on ${weakTopicName} is ${weakTopicRecord.masteryPercent}% — targeted practice locks it in.`
      : `Builds verified baseline mastery in ${primarySubject} at your ${subMeta.shortLabel} level.`,
    subject: primarySubject,
    topic: weakTopicName,
    targetCount: 1,
    currentCount: 0,
    effortLevel: 'moderate',
    difficulty: weakTopicRecord && weakTopicRecord.masteryPercent >= 75 ? 'Advanced' : 'Intermediate',
    xpReward: 140 + Math.round(subMeta.complexityRank * 5),
    gemsReward: 18,
    status: 'active',
    alternatives: [m1AltQuiz],
  };

  // Mission 2: Mistake Remediation OR Spaced Revision
  const hasUnresolvedMistakes = mistakes.length > 0;
  const topMistake = mistakes[0];
  const m2AltRevision: DailyMissionOption = {
    id: `m2_alt_rev_${todayKey}`,
    missionType: 'spaced_revision',
    title: `Quick 1-Session Revision in ${secondarySubject}`,
    description: `Keep memory decay low with a short check on ${secondarySubject}.`,
    whyRecommended: 'Spaced retrieval prevents forgetting earlier lessons.',
    subject: secondarySubject,
    topic: `${secondarySubject} Essentials`,
    targetCount: 1,
    effortLevel: 'light',
    difficulty: 'Easy',
    xpReward: 100,
    gemsReward: 12,
  };

  const m2Primary: AdaptiveDailyMission = hasUnresolvedMistakes
    ? {
        id: `m2_mistake_${todayKey}`,
        localDateKey: todayKey,
        missionType: 'mistake_review',
        title: `Review ${Math.min(3, mistakes.length)} misunderstood concept${mistakes.length > 1 ? 's' : ''}`,
        description: `Revisit "${topMistake.topic}" (${topMistake.subject}) in your Mistake Notebook and fix the gap.`,
        whyRecommended: `You currently have ${mistakes.length} unresolved item${mistakes.length > 1 ? 's' : ''} in your Mistake Notebook.`,
        subject: topMistake.subject,
        topic: topMistake.topic,
        targetCount: Math.min(3, mistakes.length),
        currentCount: 0,
        effortLevel: 'moderate',
        difficulty: 'Intermediate',
        xpReward: 155,
        gemsReward: 20,
        status: 'active',
        alternatives: [m2AltRevision],
      }
    : {
        id: `m2_rev_${todayKey}`,
        localDateKey: todayKey,
        missionType: 'spaced_revision',
        title: dueTopics[0]
          ? `Revise "${dueTopics[0].record.topic}"`
          : `Explore a new concept in ${secondarySubject}`,
        description: dueTopics[0]
          ? `Spaced retrieval check on ${dueTopics[0].record.topic} (${dueTopics[0].record.subject}).`
          : `Expand your subject breadth by studying 1 foundational ${secondarySubject} guide or quiz.`,
        whyRecommended: dueTopics[0]
          ? `Optimal spaced repetition window reached (${dueTopics[0].record.revisionIntervalDays}d interval).`
          : `Zero unresolved mistakes right now — great moment to expand ${secondarySubject}!`,
        subject: dueTopics[0]?.record.subject || secondarySubject,
        topic: dueTopics[0]?.record.topic || `${secondarySubject} Foundations`,
        targetCount: 1,
        currentCount: 0,
        effortLevel: 'light',
        difficulty: 'Intermediate',
        xpReward: 125,
        gemsReward: 15,
        status: 'active',
        alternatives: [m2AltRevision],
      };

  // Mission 3: Learning Objective / Vocabulary & Concept Consolidation
  const activeGoal = state.learningGoals.find((g) => !g.completed);
  const goalSubject = activeGoal?.subject || learningProfile.subjects[0] || primarySubject;
  const goalTopic = activeGoal?.title || learningProfile.learningObjectives[0] || 'Core Terminology';

  const m3AltQuiz: DailyMissionOption = {
    id: `m3_alt_quiz_${todayKey}`,
    missionType: 'quiz',
    title: `Complete a Mixed Recall Quiz`,
    description: `Test cross-topic fluency with at least 65% verified accuracy.`,
    whyRecommended: 'Interleaving concepts improves transfer under exam conditions.',
    subject: goalSubject,
    topic: goalTopic,
    targetCount: 1,
    effortLevel: 'moderate',
    difficulty: 'Intermediate',
    xpReward: 130,
    gemsReward: 16,
  };

  const m3Primary: AdaptiveDailyMission = {
    id: `m3_vocab_${todayKey}`,
    localDateKey: todayKey,
    missionType: 'vocabulary_notes',
    title: activeGoal
      ? `Advance Goal: ${activeGoal.title.slice(0, 42)}`
      : `Learn Key Terminology in ${goalSubject}`,
    description: `Study AI notes or answer concept checks in ${goalSubject} to build precision.`,
    whyRecommended: activeGoal
      ? `Directly advances your stated learning goal in ${activeGoal.subject}.`
      : `Strengthens subject vocabulary required for higher marks at ${subMeta.shortLabel}.`,
    subject: goalSubject,
    topic: goalTopic,
    targetCount: 1,
    currentCount: 0,
    effortLevel: 'light',
    difficulty: 'Easy',
    xpReward: 110,
    gemsReward: 14,
    status: 'active',
    alternatives: [m3AltQuiz],
  };

  return [m1Primary, m2Primary, m3Primary];
}

export function ensureTodayMissions(
  state: StudentRetentionState,
  academicProfile?: Partial<AcademicProfile> | null,
  now: Date = new Date()
): StudentRetentionState {
  const todayKey = getLocalDateKey(now);
  if (state.missionsDateKey === todayKey && state.dailyMissions.length > 0) {
    return state;
  }
  return {
    ...state,
    missionsDateKey: todayKey,
    dailyMissions: generateAdaptiveMissionsForToday(state, academicProfile, now),
  };
}

export function swapMissionWithAlternative(
  state: StudentRetentionState,
  missionId: string
): StudentRetentionState {
  const updatedMissions = state.dailyMissions.map((m) => {
    if (m.id !== missionId || m.status !== 'active' || m.alternatives.length === 0) return m;
    const alt = m.alternatives[0];
    const currentAsAlt: DailyMissionOption = {
      id: m.id,
      missionType: m.missionType,
      title: m.title,
      description: m.description,
      whyRecommended: m.whyRecommended,
      subject: m.subject,
      topic: m.topic,
      targetCount: m.targetCount,
      effortLevel: m.effortLevel,
      difficulty: m.difficulty,
      xpReward: m.xpReward,
      gemsReward: m.gemsReward,
    };
    return {
      ...m,
      ...alt,
      currentCount: 0,
      alternatives: [currentAsAlt, ...m.alternatives.slice(1)],
    };
  });

  return {
    ...state,
    dailyMissions: updatedMissions,
  };
}

export function progressDailyMissions(
  state: StudentRetentionState,
  event: {
    actionType: 'quiz' | 'mistake_review' | 'notes';
    subject?: string;
    topic?: string;
    accuracyPercent?: number;
    questionsCount?: number;
    verifiedEffort?: boolean;
  },
  now: Date = new Date()
): { updatedState: StudentRetentionState; newlyCompletedMissions: AdaptiveDailyMission[] } {
  if (event.verifiedEffort === false) {
    return { updatedState: state, newlyCompletedMissions: [] };
  }

  const newlyCompleted: AdaptiveDailyMission[] = [];
  const nowIso = now.toISOString();
  let totalCompleted = state.totalMissionsCompleted;

  const updatedMissions = state.dailyMissions.map((m) => {
    if (m.status !== 'active') return m;

    let matches = false;
    if (event.actionType === 'quiz' && (event.accuracyPercent ?? 0) >= 50) {
      if (m.missionType === 'quiz' || m.missionType === 'weak_subject_practice' || m.missionType === 'spaced_revision') {
        matches = true;
      }
    } else if (event.actionType === 'mistake_review' && m.missionType === 'mistake_review') {
      matches = true;
    } else if (event.actionType === 'notes' && (m.missionType === 'vocabulary_notes' || m.missionType === 'spaced_revision')) {
      matches = true;
    }

    if (!matches) return m;

    const nextCount = Math.min(m.targetCount, m.currentCount + 1);
    const done = nextCount >= m.targetCount;
    const nextMission: AdaptiveDailyMission = {
      ...m,
      currentCount: nextCount,
      status: done ? 'completed' : 'active',
      completedAt: done ? nowIso : undefined,
    };
    if (done) {
      newlyCompleted.push(nextMission);
      totalCompleted += 1;
    }
    return nextMission;
  });

  return {
    updatedState: {
      ...state,
      dailyMissions: updatedMissions,
      totalMissionsCompleted: totalCompleted,
    },
    newlyCompletedMissions: newlyCompleted,
  };
}

export function claimDailyMissionReward(
  state: StudentRetentionState,
  missionId: string,
  now: Date = new Date()
): { updatedState: StudentRetentionState; xpAwarded: number; gemsAwarded: number } {
  const target = state.dailyMissions.find((m) => m.id === missionId);
  const milestoneKey = `mission::${missionId}`;
  if (!target || target.status !== 'completed' || state.claimedMilestones[milestoneKey]) {
    return { updatedState: state, xpAwarded: 0, gemsAwarded: 0 };
  }

  const nowIso = now.toISOString();
  return {
    updatedState: {
      ...state,
      dailyMissions: state.dailyMissions.map((m) =>
        m.id === missionId ? { ...m, status: 'claimed', claimedAt: nowIso } : m
      ),
      claimedMilestones: {
        ...state.claimedMilestones,
        [milestoneKey]: nowIso,
      },
    },
    xpAwarded: target.xpReward,
    gemsAwarded: target.gemsReward,
  };
}

// ---------------------------------------------------------------------------
// 6. WEEKLY CHALLENGES ENGINE
// ---------------------------------------------------------------------------

export function generateWeeklyChallenges(
  state: StudentRetentionState,
  academicProfile?: Partial<AcademicProfile> | null,
  now: Date = new Date()
): WeeklyChallenge[] {
  const weekKey = getLocalWeekKey(now);
  const subMeta = getSubLevelMeta(academicProfile?.subLevel);
  const lp = getPersonalLearningProfile();
  const focusSubject = academicProfile?.preferredSubjects?.[0] || lp.subjects[0] || 'Mathematics';

  // Compute student's own rolling baseline accuracy across practiced topics for Personal Best
  const topicRecords = Object.values(state.topicMastery);
  const totalQ = topicRecords.reduce((acc, r) => acc + r.questionsAttempted, 0);
  const totalC = topicRecords.reduce((acc, r) => acc + r.correctAnswers, 0);
  const baselineAcc = totalQ > 0 ? Math.min(92, Math.max(60, Math.round((totalC / totalQ) * 100))) : 75;
  const personalBestTarget = Math.min(98, baselineAcc + 5);

  return [
    {
      id: `wc_subject_${weekKey}`,
      weekKey,
      category: 'subject',
      title: `${focusSubject} Mastery Sprint`,
      description: `Complete 3 verified quizzes or revision sessions in ${focusSubject} this week.`,
      subject: focusSubject,
      academicLevelLabel: subMeta.shortLabel,
      targetCount: 3,
      currentCount: 0,
      xpReward: 320,
      gemsReward: 35,
      status: 'active',
    },
    {
      id: `wc_personal_best_${weekKey}`,
      weekKey,
      category: 'personal_best',
      title: `Personal Best Beat (${personalBestTarget}%+)`,
      description: `Score ${personalBestTarget}% or higher on a quiz (beating your own ${baselineAcc}% baseline).`,
      subject: 'Any Subject',
      academicLevelLabel: subMeta.shortLabel,
      targetCount: 1,
      currentCount: 0,
      baselineMetric: personalBestTarget,
      xpReward: 360,
      gemsReward: 40,
      status: 'active',
    },
    {
      id: `wc_mixed_${weekKey}`,
      weekKey,
      category: 'mixed_topic',
      title: `Cross-Subject Explorer`,
      description: `Demonstrate versatility across 2 different subjects this week.`,
      subject: 'Multi-Subject',
      academicLevelLabel: subMeta.shortLabel,
      targetCount: 2,
      currentCount: 0,
      xpReward: 280,
      gemsReward: 30,
      status: 'active',
    },
    {
      id: `wc_revision_${weekKey}`,
      weekKey,
      category: 'revision_sprint',
      title: `Consistency & Mistake Zero`,
      description: `Review 3 mistakes or complete 3 spaced revision sessions at your own pace.`,
      subject: 'Revision',
      academicLevelLabel: subMeta.shortLabel,
      targetCount: 3,
      currentCount: 0,
      xpReward: 260,
      gemsReward: 28,
      status: 'active',
    },
  ];
}

export function ensureWeeklyChallenges(
  state: StudentRetentionState,
  academicProfile?: Partial<AcademicProfile> | null,
  now: Date = new Date()
): StudentRetentionState {
  const currentWeek = getLocalWeekKey(now);
  if (state.weekKey === currentWeek && state.weeklyChallenges.length > 0) {
    return state;
  }
  return {
    ...state,
    weekKey: currentWeek,
    weeklyChallenges: generateWeeklyChallenges(state, academicProfile, now),
  };
}

export function progressWeeklyChallenges(
  state: StudentRetentionState,
  event: {
    actionType: 'quiz' | 'mistake_review' | 'notes';
    subject?: string;
    accuracyPercent?: number;
    verifiedEffort?: boolean;
  }
): { updatedState: StudentRetentionState; completedChallenges: WeeklyChallenge[] } {
  if (event.verifiedEffort === false) {
    return { updatedState: state, completedChallenges: [] };
  }

  const completed: WeeklyChallenge[] = [];
  const nextChallenges = state.weeklyChallenges.map((c) => {
    if (c.status !== 'active') return c;
    let inc = 0;

    if (event.actionType === 'quiz') {
      if (
        c.category === 'subject' &&
        (event.subject?.toLowerCase() === c.subject.toLowerCase() || c.subject === 'General')
      ) {
        inc = 1;
      } else if (
        c.category === 'personal_best' &&
        (event.accuracyPercent ?? 0) >= (c.baselineMetric || 75)
      ) {
        inc = 1;
      } else if (c.category === 'mixed_topic') {
        inc = 1;
      }
    } else if (
      (event.actionType === 'mistake_review' || event.actionType === 'notes') &&
      c.category === 'revision_sprint'
    ) {
      inc = 1;
    }

    if (inc === 0) return c;
    const nextCount = Math.min(c.targetCount, c.currentCount + inc);
    const done = nextCount >= c.targetCount;
    const updated: WeeklyChallenge = {
      ...c,
      currentCount: nextCount,
      status: done ? 'completed' : 'active',
    };
    if (done) completed.push(updated);
    return updated;
  });

  return {
    updatedState: { ...state, weeklyChallenges: nextChallenges },
    completedChallenges: completed,
  };
}

export function claimWeeklyChallengeReward(
  state: StudentRetentionState,
  challengeId: string,
  now: Date = new Date()
): { updatedState: StudentRetentionState; xpAwarded: number; gemsAwarded: number } {
  const ch = state.weeklyChallenges.find((c) => c.id === challengeId);
  const milestoneKey = `challenge::${challengeId}`;
  if (!ch || ch.status !== 'completed' || state.claimedMilestones[milestoneKey]) {
    return { updatedState: state, xpAwarded: 0, gemsAwarded: 0 };
  }

  const nowIso = now.toISOString();
  return {
    updatedState: {
      ...state,
      weeklyChallenges: state.weeklyChallenges.map((c) =>
        c.id === challengeId ? { ...c, status: 'claimed', claimedAt: nowIso } : c
      ),
      claimedMilestones: {
        ...state.claimedMilestones,
        [milestoneKey]: nowIso,
      },
    },
    xpAwarded: ch.xpReward,
    gemsAwarded: ch.gemsReward,
  };
}

// ---------------------------------------------------------------------------
// 7. EXPLAINABLE SMART RECOMMENDATION ENGINE
// ---------------------------------------------------------------------------

export function generateSmartRecommendations(
  state: StudentRetentionState,
  academicProfile?: Partial<AcademicProfile> | null,
  now: Date = new Date()
): SmartRecommendationItem[] {
  const recs: SmartRecommendationItem[] = [];
  const subMeta = getSubLevelMeta(academicProfile?.subLevel);
  const mistakes = loadSavedMistakes().filter((m) => m.status !== 'mastered');
  const dueTopics = getSpacedRevisionDueTopics(state, now);
  const allTopics = Object.values(state.topicMastery);

  // 1. Unresolved mistakes remediation
  if (mistakes.length > 0) {
    const top = mistakes[0];
    recs.push({
      id: 'rec_mistakes',
      actionType: 'review_mistakes',
      title: `Fix Misconception in ${top.topic}`,
      subject: top.subject,
      topic: top.topic,
      suggestedDifficulty: 'Easy',
      reason: `You have ${mistakes.length} saved mistake${mistakes.length > 1 ? 's' : ''} awaiting review (${top.subject}). Reviewing why wrong answers occurred boosts long-term retention.`,
      estimatedMinutes: 5,
      xpPotential: 120,
    });
  }

  // 2. Overdue spaced revision
  const overdue = dueTopics.find((d) => d.isDue);
  if (overdue) {
    recs.push({
      id: `rec_rev_${overdue.record.key}`,
      actionType: 'spaced_revision',
      title: `Spaced Revision: ${overdue.record.topic}`,
      subject: overdue.record.subject,
      topic: overdue.record.topic,
      suggestedDifficulty: 'Intermediate',
      reason:
        overdue.daysOverdue > 0
          ? `${overdue.record.topic} was last practiced ${overdue.record.revisionIntervalDays + overdue.daysOverdue}d ago (mastery ${overdue.record.masteryPercent}%). A quick check prevents forgetting.`
          : `Mastery is ${overdue.record.masteryPercent}% — consolidating now reinforces retrieval speed.`,
      estimatedMinutes: 6,
      xpPotential: 140,
    });
  }

  // 3. Weak topic / read personalized notes first
  const weakest = allTopics
    .filter((t) => t.masteryPercent < 60 && t.questionsAttempted >= 2)
    .sort((a, b) => a.masteryPercent - b.masteryPercent)[0];
  if (weakest) {
    recs.push({
      id: `rec_notes_${weakest.key}`,
      actionType: 'read_notes',
      title: `Read Study Guide: ${weakest.topic}`,
      subject: weakest.subject,
      topic: weakest.topic,
      suggestedDifficulty: 'Easy',
      reason: `Repeated errors lowered ${weakest.topic} mastery to ${weakest.masteryPercent}%. Reviewing structured notes before quizzing helps repair foundations.`,
      estimatedMinutes: 7,
      xpPotential: 80,
    });
  }

  // 4. Step up difficulty on strong/developing topics so students don't stay stuck on Easy
  const readyToStepUp = allTopics.find(
    (t) =>
      t.masteryPercent >= 65 &&
      t.stage !== 'mastered' &&
      (t.performanceByDifficulty.Advanced?.attempts || 0) === 0
  );
  if (readyToStepUp) {
    recs.push({
      id: `rec_stepup_${readyToStepUp.key}`,
      actionType: 'step_up_difficulty',
      title: `Level Up "${readyToStepUp.topic}" to Advanced`,
      subject: readyToStepUp.subject,
      topic: readyToStepUp.topic,
      suggestedDifficulty: 'Advanced',
      reason: `You're averaging ${readyToStepUp.masteryPercent}% at baseline tiers. Solving Advanced problems unlocks Stage 5 Mastered status!`,
      estimatedMinutes: 10,
      xpPotential: 220,
    });
  }

  // 5. Past-Paper / Exam Prep for Secondary+ levels
  if (subMeta.complexityRank >= 4.5 && academicProfile?.examSystem) {
    const subj = academicProfile.preferredSubjects?.[0] || allTopics[0]?.subject || 'Mathematics';
    recs.push({
      id: 'rec_past_paper',
      actionType: 'past_paper',
      title: `${academicProfile.examSystem} Practice Section`,
      subject: subj,
      topic: `${subj} Past-Paper Synthesis`,
      suggestedDifficulty: 'Intermediate',
      reason: `Calibrated for your active curriculum (${academicProfile.curriculum}) and ${academicProfile.examSystem} format.`,
      estimatedMinutes: 12,
      xpPotential: 240,
    });
  }

  // 6. Clean empty-state / starter recommendations for new students
  if (recs.length === 0) {
    const starterSubject = academicProfile?.preferredSubjects?.[0] || 'Mathematics';
    const secondSubject = academicProfile?.preferredSubjects?.[1] || 'Biology';
    recs.push(
      {
        id: 'rec_starter_baseline',
        actionType: 'continue_topic',
        title: `Starter Baseline Quiz: ${starterSubject}`,
        subject: starterSubject,
        topic: `${starterSubject} Core Concepts`,
        suggestedDifficulty: 'Intermediate',
        reason: `Calibrates your real Topic Mastery map for ${subMeta.label} (${academicProfile?.curriculum || 'General'}).`,
        estimatedMinutes: 5,
        xpPotential: 150,
      },
      {
        id: 'rec_starter_notes',
        actionType: 'read_notes',
        title: `Explore Calibrated Study Notes in ${secondSubject}`,
        subject: secondSubject,
        topic: `${secondSubject} Foundations`,
        suggestedDifficulty: 'Easy',
        reason: 'Builds your studied topics history and prepares you for your first assessment.',
        estimatedMinutes: 5,
        xpPotential: 90,
      }
    );
  }

  return recs.slice(0, 5);
}

// ---------------------------------------------------------------------------
// 8. SMART NOTIFICATION SYSTEM (USER-CONTROLLED, QUIET HOURS, NO GUILT)
// ---------------------------------------------------------------------------

export function isInQuietHours(
  prefs: NotificationPreferences,
  now: Date = new Date()
): boolean {
  const hour = now.getHours();
  const start = prefs.quietHoursStart;
  const end = prefs.quietHoursEnd;
  if (start === end) return false;
  if (start < end) {
    return hour >= start && hour < end;
  }
  // Spans midnight e.g. 21:00 -> 07:00
  return hour >= start || hour < end;
}

export function evaluateSmartNotifications(
  state: StudentRetentionState,
  now: Date = new Date()
): StudentRetentionState {
  const prefs = state.notificationPrefs;
  if (!prefs.enabled || isInQuietHours(prefs, now)) {
    return state;
  }

  const todayKey = getLocalDateKey(now);
  const existingKeys = new Set(state.notifications.map((n) => n.dedupKey));
  const pendingToAdd: SmartNotification[] = [];

  const todaySentCount = state.notifications.filter(
    (n) => n.createdAt.slice(0, 10) === todayKey
  ).length;
  const maxPerDay = prefs.childSafeguardMode
    ? 2
    : prefs.frequency === 'minimal'
    ? 1
    : prefs.frequency === 'daily_digest'
    ? 2
    : 4;

  if (todaySentCount >= maxPerDay) {
    return state;
  }

  const pushIfUnique = (
    dedupKey: string,
    item: Omit<SmartNotification, 'id' | 'dedupKey' | 'createdAt' | 'read'>
  ) => {
    if (existingKeys.has(dedupKey) || todaySentCount + pendingToAdd.length >= maxPerDay) {
      return;
    }
    existingKeys.add(dedupKey);
    pendingToAdd.push({
      id: `notif_${Date.now()}_${pendingToAdd.length}`,
      dedupKey,
      createdAt: now.toISOString(),
      read: false,
      ...item,
    });
  };

  // 1. New personalized daily mission ready
  const activeMissions = state.dailyMissions.filter((m) => m.status === 'active');
  if (prefs.categories.missions && activeMissions.length > 0) {
    pushIfUnique(`mission_ready::${todayKey}`, {
      category: 'mission_ready',
      title: 'Today’s Personalized Mission Ready',
      message: `${activeMissions[0].title} (+${activeMissions[0].xpReward} XP when you’re ready).`,
      actionLabel: 'Open Learning Hub',
      actionTab: 'home',
    });
  }

  // 2. Spaced revision due (non-guilt, supportive tone)
  const dueList = getSpacedRevisionDueTopics(state, now).filter((d) => d.isDue && d.daysOverdue >= 1);
  if (prefs.categories.spacedRevision && dueList.length > 0 && prefs.frequency !== 'minimal') {
    const topDue = dueList[0].record;
    pushIfUnique(`revision_due::${todayKey}::${topDue.key}`, {
      category: 'revision_due',
      title: 'Recommended Revision Window',
      message: `A quick 5-minute refresh on ${topDue.topic} will help keep it fresh in memory.`,
      actionLabel: 'Review Topic',
      actionTab: 'home',
    });
  }

  // 3. Weekly progress summary on Sunday/Monday
  const weekKey = getLocalWeekKey(now);
  const weekXp = Object.entries(state.weeklyXpByDate)
    .filter(([dt]) => getCurrentWeekLocalDates(now).includes(dt))
    .reduce((a, [, b]) => a + b, 0);
  if (prefs.categories.weeklyReport && weekXp > 0 && (now.getDay() === 0 || now.getDay() === 1)) {
    pushIfUnique(`weekly_report::${weekKey}`, {
      category: 'weekly_report',
      title: 'Your Weekly Progress Report Is Ready',
      message: `You’ve earned +${weekXp} verified XP this week across your study goals.`,
      actionLabel: 'View Weekly Summary',
      actionTab: 'home',
    });
  }

  if (pendingToAdd.length === 0) return state;

  return {
    ...state,
    notifications: [...pendingToAdd, ...state.notifications].slice(0, 25),
  };
}

export function pushMilestoneOrGoalNotification(
  state: StudentRetentionState,
  params: {
    dedupKey: string;
    category: 'milestone' | 'goal_completed';
    title: string;
    message: string;
    actionTab?: string;
  },
  now: Date = new Date()
): StudentRetentionState {
  const prefs = state.notificationPrefs;
  if (!prefs.enabled || isInQuietHours(prefs, now)) return state;
  if (params.category === 'milestone' && !prefs.categories.milestones) return state;
  if (params.category === 'goal_completed' && !prefs.categories.goals) return state;
  if (state.notifications.some((n) => n.dedupKey === params.dedupKey)) return state;

  const newNotif: SmartNotification = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    dedupKey: params.dedupKey,
    category: params.category,
    title: params.title,
    message: params.message,
    actionTab: params.actionTab || 'home',
    createdAt: now.toISOString(),
    read: false,
  };

  return {
    ...state,
    notifications: [newNotif, ...state.notifications].slice(0, 25),
  };
}

// ---------------------------------------------------------------------------
// 9. LEARNING GOALS & RETENTION ANALYTICS TELEMETRY
// ---------------------------------------------------------------------------

export function addLearningGoal(
  state: StudentRetentionState,
  goal: { title: string; subject: string; targetDate?: string; targetMasteryPercent?: number }
): StudentRetentionState {
  const item: LearningGoalItem = {
    id: `goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: goal.title.trim(),
    subject: goal.subject.trim() || 'General',
    targetDate: goal.targetDate,
    targetMasteryPercent: goal.targetMasteryPercent ?? 80,
    completed: false,
    createdAt: new Date().toISOString(),
  };
  return {
    ...state,
    learningGoals: [item, ...state.learningGoals].slice(0, 15),
  };
}

export function toggleLearningGoalCompleted(
  state: StudentRetentionState,
  goalId: string,
  now: Date = new Date()
): { updatedState: StudentRetentionState; justCompletedGoal?: LearningGoalItem } {
  let justCompletedGoal: LearningGoalItem | undefined;
  const nextGoals = state.learningGoals.map((g) => {
    if (g.id !== goalId) return g;
    const completed = !g.completed;
    const next: LearningGoalItem = {
      ...g,
      completed,
      completedAt: completed ? now.toISOString() : undefined,
    };
    if (completed) justCompletedGoal = next;
    return next;
  });

  let nextState: StudentRetentionState = { ...state, learningGoals: nextGoals };
  if (justCompletedGoal) {
    nextState = logRetentionEvent(nextState, { type: 'goal_completed', feature: 'learning_goals' }, now);
    nextState = pushMilestoneOrGoalNotification(
      nextState,
      {
        dedupKey: `goal_done::${justCompletedGoal.id}`,
        category: 'goal_completed',
        title: 'Learning Goal Achieved!',
        message: `Completed "${justCompletedGoal.title}" (${justCompletedGoal.subject}).`,
      },
      now
    );
  }
  return { updatedState: nextState, justCompletedGoal };
}

export function logRetentionEvent(
  state: StudentRetentionState,
  event: Omit<RetentionTelemetryEvent, 'id' | 'localDateKey' | 'timestamp'>,
  now: Date = new Date()
): StudentRetentionState {
  const localDateKey = getLocalDateKey(now);
  const entry: RetentionTelemetryEvent = {
    id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    localDateKey,
    timestamp: now.toISOString(),
    ...event,
  };

  // Update daily study seconds bucket if provided
  const weeklyStudyMinutes = { ...state.weeklyStudyMinutes };
  if (event.studySeconds && event.studySeconds > 0) {
    weeklyStudyMinutes[localDateKey] =
      (weeklyStudyMinutes[localDateKey] || 0) + Math.round(event.studySeconds);
  }

  return {
    ...state,
    weeklyStudyMinutes,
    telemetryEvents: [entry, ...state.telemetryEvents].slice(0, 300),
  };
}

export function computeRetentionAnalyticsSummary(
  state: StudentRetentionState,
  now: Date = new Date()
): RetentionAnalyticsSummary {
  const todayKey = getLocalDateKey(now);
  const dates = [...state.streak.activeLocalDates].sort();
  const firstDate = dates[0] || state.telemetryEvents[state.telemetryEvents.length - 1]?.localDateKey || null;

  const activeSet = new Set<string>(dates);
  state.telemetryEvents.forEach((ev) => activeSet.add(ev.localDateKey));

  const dauToday = activeSet.has(todayKey);
  const last7Keys = new Set<string>();
  const last30Keys = new Set<string>();
  for (let i = 0; i < 30; i++) {
    const k = addDaysToLocalKey(todayKey, -i);
    if (i < 7) last7Keys.add(k);
    last30Keys.add(k);
  }

  const wauDaysCount = Array.from(activeSet).filter((d) => last7Keys.has(d)).length;
  const mauDaysCount = Array.from(activeSet).filter((d) => last30Keys.has(d)).length;

  let day1Retained = false;
  let day7Retained = false;
  let day30Retained = false;

  if (firstDate) {
    for (const d of activeSet) {
      const delta = diffLocalDays(firstDate, d);
      if (delta >= 1 && delta <= 2) day1Retained = true;
      if (delta >= 7 && delta <= 10) day7Retained = true;
      if (delta >= 28 && delta <= 35) day30Retained = true;
    }
  }

  const events = state.telemetryEvents;
  const quizStartsCount = events.filter((e) => e.type === 'quiz_started').length;
  const quizCompletionEvents = events.filter((e) => e.type === 'quiz_completed');
  const quizCompletionsCount = quizCompletionEvents.length;
  const quizCompletionRate =
    quizStartsCount > 0
      ? Math.min(100, Math.round((quizCompletionsCount / quizStartsCount) * 100))
      : quizCompletionsCount > 0
      ? 100
      : 0;

  const totalMissionsGeneratedEstimate = Math.max(
    state.dailyMissions.length,
    state.totalMissionsCompleted
  );
  const dailyMissionCompletionRate =
    totalMissionsGeneratedEstimate > 0
      ? Math.min(100, Math.round((state.totalMissionsCompleted / totalMissionsGeneratedEstimate) * 100))
      : 0;

  const companionInteractionsCount = events.filter((e) => e.type === 'companion_engaged').length;
  const learningGoalsCompletedCount = state.learningGoals.filter((g) => g.completed).length;
  const topicMasteryImprovementsCount = events.filter((e) => e.type === 'mastery_improved').length;

  const returningSessionsCount = Math.max(0, activeSet.size - (firstDate ? 1 : 0));

  let totalStudySec7d = 0;
  last7Keys.forEach((k) => {
    totalStudySec7d += state.weeklyStudyMinutes[k] || 0;
  });

  const last7Accuracies = quizCompletionEvents
    .filter((e) => last7Keys.has(e.localDateKey) && typeof e.accuracyPercent === 'number')
    .map((e) => e.accuracyPercent as number);
  const averageVerifiedAccuracyLast7Days =
    last7Accuracies.length > 0
      ? Math.round(last7Accuracies.reduce((a, b) => a + b, 0) / last7Accuracies.length)
      : 0;

  const allTopicRecords = Object.values(state.topicMastery);
  const deltaList = allTopicRecords.filter((t) => t.sessionAccuracies.length >= 2).map((t) => t.improvementDelta);
  const avgMasteryImprovementDelta =
    deltaList.length > 0
      ? Math.round(deltaList.reduce((a, b) => a + b, 0) / deltaList.length)
      : 0;

  const featureUsageCounts: Record<string, number> = {};
  events.forEach((e) => {
    const feat = e.feature || e.type;
    featureUsageCounts[feat] = (featureUsageCounts[feat] || 0) + 1;
  });

  return {
    firstActiveLocalDate: firstDate,
    dauToday,
    wauDaysCount,
    mauDaysCount,
    day1Retained,
    day7Retained,
    day30Retained,
    quizStartsCount,
    quizCompletionsCount,
    quizCompletionRate,
    dailyMissionCompletionRate,
    totalMissionsCompleted: state.totalMissionsCompleted,
    companionInteractionsCount,
    learningGoalsCompletedCount,
    topicMasteryImprovementsCount,
    returningSessionsCount,
    totalStudyMinutesLast7Days: Math.round(totalStudySec7d / 60),
    averageVerifiedAccuracyLast7Days,
    avgMasteryImprovementDelta,
    featureUsageCounts,
  };
}
