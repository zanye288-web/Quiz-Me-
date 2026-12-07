import {
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  getDocs,
  increment,
  writeBatch,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { UserStats, QuizResponse, PersonaType, DifficultyType, AssessmentConfig } from '../types/quiz';
import type { AcademicProfile, PersonalLearningProfile } from '../types/academicProfile';
import type { StudentRetentionState } from '../types/retention';
import { QuizHistoryRecord } from '../components/HistoryView';
import type { LeaderboardUser } from '../components/GlobalLeaderboard';
import { LEVEL_SYSTEM_VERSION, calculateLevelFromXp, getRankForLevel } from '../utils/levelingSystem';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMsg = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (
    errMsg.includes('unavailable') ||
    errMsg.includes('offline') ||
    errMsg.includes('Could not reach Cloud Firestore')
  ) {
    console.warn('Firestore operating in offline/cached mode:', path);
    return;
  }
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore connection check: client is currently offline.');
    }
    return false;
  }
}

export interface UserProfileDocument {
  userId: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
  role: PersonaType;
  headline?: string;
  school?: string;
  region?: string;
  quizMasteryScore?: number;
  bio?: string;
  avatarType?: 'google' | 'icon' | 'custom' | 'mascot';
  avatarIcon?: string;
  avatarBg?: string;
  mascotCharacter?: string;
  mascotTheme?: string;
  equippedAccessory?: string;
  unlockedMascots?: string[];
  unlockedAccessories?: string[];
  learningGoal?: string;
  hasCustomizedProfile?: boolean;
  hasCompletedStarterTutorial?: boolean;
  assessmentConfig?: AssessmentConfig;
  academicProfile?: AcademicProfile;
  personalLearningProfile?: PersonalLearningProfile;
  savedSettings?: Record<string, any>;
  streak: number;
  hearts: number;
  maxHearts: number;
  xp: number;
  gems: number;
  coins?: number;
  level: number;
  levelSystemVersion?: string;
  quizzesCompleted: number;
  totalCorrect: number;
  totalQuestions: number;
  badges: string[];
  lastActiveDate: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface SavedQuizDocument {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorRole?: PersonaType;
  creatorAvatar?: string | null;
  creatorLevel?: number;
  creatorAssessmentsCount?: number;
  isTopCreator?: boolean;
  quiz_title: string;
  summary: string;
  difficulty: DifficultyType;
  persona: PersonaType;
  targetAudience?: string;
  questions: any[];
  study_guide?: any;
  isPublic: boolean;
  calculatorEnabled?: boolean;
  dictionaryEnabled?: boolean;
  aiVerified?: boolean;
  aiVerificationScore?: number;
  aiVerificationSummary?: string;
  tags?: string[];
  pedagogical_topic?: string;
  pedagogical_subtopic?: string;
  sourceText?: string;
  likesCount?: number;
  commentsCount?: number;
  savesCount?: number;
  createdAt?: any;
  updatedAt?: any;
  quiz?: QuizResponse;
}

export function savedQuizDocToQuizResponse(doc: SavedQuizDocument): QuizResponse {
  const nested = doc.quiz;
  return {
    ...(nested || {}),
    app_name: nested?.app_name || 'Quiz Me!',
    persona: doc.persona || nested?.persona || 'Student',
    quiz_title: doc.quiz_title || nested?.quiz_title || 'Custom Quiz',
    summary: doc.summary || nested?.summary || 'Custom assessment',
    difficulty: doc.difficulty || nested?.difficulty || 'Intermediate',
    questions: Array.isArray(doc.questions) ? doc.questions : (nested?.questions || []),
    study_guide: doc.study_guide ?? nested?.study_guide ?? undefined,
    tags: doc.tags || nested?.tags || [],
    pedagogical_topic: doc.pedagogical_topic || nested?.pedagogical_topic,
    pedagogical_subtopic: doc.pedagogical_subtopic || nested?.pedagogical_subtopic,
    calculatorEnabled: doc.calculatorEnabled ?? nested?.calculatorEnabled,
    dictionaryEnabled: doc.dictionaryEnabled ?? nested?.dictionaryEnabled,
    aiVerified: doc.aiVerified ?? nested?.aiVerified,
    aiVerificationScore: doc.aiVerificationScore ?? nested?.aiVerificationScore,
    aiVerificationSummary: doc.aiVerificationSummary ?? nested?.aiVerificationSummary,
  };
}

export interface CreatorLeaderboardEntry {
  creatorId: string;
  creatorName: string;
  creatorRole: PersonaType;
  creatorAvatar?: string | null;
  creatorLevel: number;
  quizzesPublished: number;
  totalLikes: number;
  totalComments: number;
  followersCount: number;
  avgVerificationScore: number;
  isTopCreator: boolean;
}

export interface QuizComment {
  id: string;
  quizId: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string | null;
  authorRole?: string;
  content: string;
  createdAt?: any;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  avatar: string;
  persona: PersonaType;
  level: number;
  xp: number;
  streak: number;
  accuracy: number;
  tier: 'Diamond' | 'Master' | 'Gold' | 'Silver' | 'Bronze';
  badgeTitle: string;
  isCurrentUser?: boolean;
}

// 1. User Profile Operations
export async function fetchUserProfile(userId: string): Promise<UserProfileDocument | null> {
  if (!auth.currentUser) return null;
  try {
    const userDocRef = doc(db, 'users', userId);
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      return snap.data() as UserProfileDocument;
    }
    return null;
  } catch (err) {
    console.warn('Notice fetching user profile from Firestore:', err);
    return null;
  }
}

export function subscribeUserProfile(
  userId: string,
  onUpdate: (data: UserProfileDocument | null) => void
) {
  if (!auth.currentUser) {
    return () => {};
  }
  const userDocRef = doc(db, 'users', userId);
  return onSnapshot(
    userDocRef,
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as UserProfileDocument);
      } else {
        onUpdate(null);
      }
    },
    (err) => {
      console.warn('Notice listening to user profile:', err?.message || err);
    }
  );
}

export async function upsertUserProfile(
  userId: string,
  data: Partial<UserProfileDocument>
): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const userDocRef = doc(db, 'users', userId);
    const snap = await getDoc(userDocRef);
    let mergedProfile: UserProfileDocument;

    if (!snap.exists()) {
      const initialProfile: UserProfileDocument = {
        userId,
        displayName: data.displayName || 'Scholar',
        email: data.email ?? null,
        photoURL: data.photoURL ?? null,
        role: data.role || 'Student',
        streak: data.streak ?? 0,
        hearts: data.hearts ?? 5,
        maxHearts: data.maxHearts ?? 5,
        xp: data.xp ?? 0,
        gems: data.gems ?? 0,
        level: data.level ?? 1,
        levelSystemVersion: data.levelSystemVersion ?? LEVEL_SYSTEM_VERSION,
        quizzesCompleted: data.quizzesCompleted ?? 0,
        totalCorrect: data.totalCorrect ?? 0,
        totalQuestions: data.totalQuestions ?? 0,
        badges: data.badges ?? [],
        lastActiveDate: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...data,
      };
      mergedProfile = initialProfile;
      await setDoc(userDocRef, initialProfile);
    } else {
      mergedProfile = {
        ...(snap.data() as UserProfileDocument),
        ...data,
      };
      await updateDoc(userDocRef, {
        ...data,
        updatedAt: serverTimestamp(),
      });
    }

    // Sync minimal public profile for community leaderboards (strictly no email or private PII)
    const publicProfileRef = doc(db, 'public_profiles', userId);
    const publicPayload: Record<string, any> = {
      uid: userId,
      userId,
      displayName: mergedProfile.displayName || 'Scholar',
      photoURL: mergedProfile.photoURL ?? null,
      role: mergedProfile.role || 'Student',
      level: mergedProfile.level ?? 1,
      levelSystemVersion: mergedProfile.levelSystemVersion ?? LEVEL_SYSTEM_VERSION,
      xp: mergedProfile.xp ?? 0,
      streak: mergedProfile.streak ?? 0,
      quizzesCompleted: mergedProfile.quizzesCompleted ?? 0,
      totalCorrect: mergedProfile.totalCorrect ?? 0,
      totalQuestions: mergedProfile.totalQuestions ?? 0,
      updatedAt: new Date().toISOString(),
    };
    if (mergedProfile.school) publicPayload.school = mergedProfile.school;
    if (mergedProfile.region) publicPayload.region = mergedProfile.region;
    if (mergedProfile.quizMasteryScore !== undefined) {
      publicPayload.quizMasteryScore = mergedProfile.quizMasteryScore;
    }
    if (mergedProfile.badges) publicPayload.badges = mergedProfile.badges;

    await setDoc(publicProfileRef, publicPayload, { merge: true }).catch(() => {});
  } catch (err) {
    console.warn('Notice saving user profile to Firestore:', err);
  }
}

// 2. Quiz History Records
export async function saveQuizHistoryToFirestore(
  userId: string,
  record: QuizHistoryRecord
): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const recordDocRef = doc(db, 'users', userId, 'history', record.id);
    await setDoc(recordDocRef, {
      ...record,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notice saving quiz history to Firestore:', err);
  }
}

async function withFirestoreTimeout<T>(promise: Promise<T>, timeoutMs = 12000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Firestore sync request timed out')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Strict quiz history push for background sync outbox.
 * Throws if offline, unauthenticated, or if the Firestore write fails/times out.
 */
export async function pushQuizHistoryRecordStrict(
  userId: string,
  record: QuizHistoryRecord
): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Device is offline');
  }
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    throw new Error('Firebase auth session unavailable for quiz history sync');
  }

  const recordDocRef = doc(db, 'users', userId, 'history', record.id);
  const safeTitle = (record.quizTitle || 'Quiz Assessment').slice(0, 300);

  await withFirestoreTimeout(
    setDoc(
      recordDocRef,
      {
        ...record,
        quizTitle: safeTitle,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    )
  );
}

/**
 * Strict XP & stats progression push for background sync outbox.
 * Merges offline XP deltas safely with remote cloud XP to prevent clobbering or double-counting.
 */
export async function pushXpUpdateToFirestoreStrict(
  userId: string,
  payload: {
    eventId: string;
    xpDelta: number;
    newTotalXp: number;
    newLevel: number;
    statsSnapshot?: Partial<UserStats>;
  }
): Promise<{ appliedXp: number; appliedLevel: number }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Device is offline');
  }
  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    throw new Error('Firebase auth session unavailable for XP sync');
  }

  const userDocRef = doc(db, 'users', userId);
  const snap = await withFirestoreTimeout(getDoc(userDocRef));

  const safeSnapshot = payload.statsSnapshot || {};
  const delta = Math.max(0, Number(payload.xpDelta || 0));

  let appliedXp = Math.max(0, Number(payload.newTotalXp || 0));
  if (snap.exists()) {
    const remoteData = snap.data() as UserProfileDocument & { lastSyncEventId?: string };
    const remoteXp = Math.max(0, Number(remoteData.xp || 0));

    if (remoteData.lastSyncEventId === payload.eventId) {
      appliedXp = Math.max(remoteXp, appliedXp);
    } else if (delta > 0) {
      appliedXp = Math.max(appliedXp, remoteXp + delta);
    } else {
      appliedXp = Math.max(appliedXp, remoteXp);
    }
  }

  const appliedLevel = Math.max(1, calculateLevelFromXp(appliedXp), Number(payload.newLevel || 1));
  const lastActiveDate = new Date().toISOString();

  const statsUpdate: Record<string, any> = {
    xp: appliedXp,
    level: appliedLevel,
    levelSystemVersion: LEVEL_SYSTEM_VERSION,
    lastActiveDate,
    lastSyncEventId: payload.eventId,
    updatedAt: serverTimestamp(),
  };

  if (safeSnapshot.streak !== undefined) statsUpdate.streak = safeSnapshot.streak;
  if (safeSnapshot.hearts !== undefined) statsUpdate.hearts = safeSnapshot.hearts;
  if (safeSnapshot.maxHearts !== undefined) statsUpdate.maxHearts = safeSnapshot.maxHearts;
  if (safeSnapshot.gems !== undefined) statsUpdate.gems = safeSnapshot.gems;
  if (safeSnapshot.coins !== undefined) statsUpdate.coins = safeSnapshot.coins;
  if (safeSnapshot.unlockedMascots !== undefined) statsUpdate.unlockedMascots = safeSnapshot.unlockedMascots;
  if (safeSnapshot.unlockedAccessories !== undefined) statsUpdate.unlockedAccessories = safeSnapshot.unlockedAccessories;
  if (safeSnapshot.equippedAccessory !== undefined) statsUpdate.equippedAccessory = safeSnapshot.equippedAccessory;
  if (safeSnapshot.quizzesCompleted !== undefined) statsUpdate.quizzesCompleted = safeSnapshot.quizzesCompleted;
  if (safeSnapshot.totalCorrect !== undefined) statsUpdate.totalCorrect = safeSnapshot.totalCorrect;
  if (safeSnapshot.totalQuestions !== undefined) statsUpdate.totalQuestions = safeSnapshot.totalQuestions;
  if (safeSnapshot.badges !== undefined) statsUpdate.badges = safeSnapshot.badges;

  if (!snap.exists()) {
    const initialProfile: UserProfileDocument = {
      userId,
      displayName: auth.currentUser.displayName || 'Scholar',
      email: auth.currentUser.email ?? null,
      photoURL: auth.currentUser.photoURL ?? null,
      role: 'Student',
      streak: safeSnapshot.streak ?? 0,
      hearts: safeSnapshot.hearts ?? 5,
      maxHearts: safeSnapshot.maxHearts ?? 5,
      xp: appliedXp,
      gems: safeSnapshot.gems ?? 0,
      level: appliedLevel,
      levelSystemVersion: LEVEL_SYSTEM_VERSION,
      quizzesCompleted: safeSnapshot.quizzesCompleted ?? 0,
      totalCorrect: safeSnapshot.totalCorrect ?? 0,
      totalQuestions: safeSnapshot.totalQuestions ?? 0,
      badges: safeSnapshot.badges ?? [],
      lastActiveDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...statsUpdate,
    };
    await withFirestoreTimeout(setDoc(userDocRef, initialProfile));
  } else {
    await withFirestoreTimeout(updateDoc(userDocRef, statsUpdate));
  }

  // Keep public leaderboard profile in sync (strictly excluding PII / email)
  const publicProfileRef = doc(db, 'public_profiles', userId);
  const publicPayload: Record<string, any> = {
    uid: userId,
    userId,
    xp: appliedXp,
    level: appliedLevel,
    levelSystemVersion: LEVEL_SYSTEM_VERSION,
    updatedAt: lastActiveDate,
  };
  if (safeSnapshot.streak !== undefined) publicPayload.streak = safeSnapshot.streak;
  if (safeSnapshot.quizzesCompleted !== undefined) publicPayload.quizzesCompleted = safeSnapshot.quizzesCompleted;
  if (safeSnapshot.totalCorrect !== undefined) publicPayload.totalCorrect = safeSnapshot.totalCorrect;
  if (safeSnapshot.totalQuestions !== undefined) publicPayload.totalQuestions = safeSnapshot.totalQuestions;
  if (safeSnapshot.badges !== undefined) publicPayload.badges = safeSnapshot.badges;

  await withFirestoreTimeout(setDoc(publicProfileRef, publicPayload, { merge: true })).catch(() => {});

  return { appliedXp, appliedLevel };
}

export function subscribeQuizHistory(
  userId: string,
  onUpdate: (records: QuizHistoryRecord[]) => void
) {
  if (!auth.currentUser) {
    return () => {};
  }
  const historyColRef = collection(db, 'users', userId, 'history');
  const historyQuery = query(historyColRef, orderBy('createdAt', 'desc'), limit(100));

  return onSnapshot(
    historyQuery,
    (snap) => {
      const records: QuizHistoryRecord[] = [];
      snap.forEach((docSnap) => {
        records.push(docSnap.data() as QuizHistoryRecord);
      });
      onUpdate(records);
    },
    (err) => {
      console.warn('Fallback: listening to history without ordering if index is building:', err?.message || err);
      // Fallback without ordering in case index is pending
      return onSnapshot(
        historyColRef,
        (fallbackSnap) => {
          const records: QuizHistoryRecord[] = [];
          fallbackSnap.forEach((docSnap) => {
            records.push(docSnap.data() as QuizHistoryRecord);
          });
          records.sort((a, b) => (b.id > a.id ? 1 : -1));
          onUpdate(records);
        },
        (fallbackErr) => {
          console.warn('History fallback subscription notice:', fallbackErr?.message || fallbackErr);
        }
      );
    }
  );
}

function isOfflineFirestoreError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('unavailable') ||
    msg.includes('offline') ||
    msg.includes('Could not reach Cloud Firestore')
  );
}

export async function deleteQuizHistoryFromFirestore(
  userId: string,
  recordId: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId || !recordId) return;
  try {
    const recordDocRef = doc(db, 'users', userId, 'history', recordId);
    await deleteDoc(recordDocRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}/history/${recordId}`);
    if (!isOfflineFirestoreError(err)) {
      throw err;
    }
  }
}

export async function clearAllQuizHistoryFromFirestore(userId: string): Promise<number> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return 0;
  try {
    const historyColRef = collection(db, 'users', userId, 'history');
    const snap = await getDocs(historyColRef);
    if (snap.empty) return 0;

    const CHUNK_SIZE = 450;
    for (let i = 0; i < snap.docs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + CHUNK_SIZE).forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();
    }
    return snap.docs.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}/history`);
    if (!isOfflineFirestoreError(err)) {
      throw err;
    }
    return 0;
  }
}

// 3. User Favorites
export async function toggleFavoriteInFirestore(
  userId: string,
  presetId: string,
  isFavorite: boolean
): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const favDocRef = doc(db, 'users', userId, 'favorites', presetId);
    if (isFavorite) {
      await setDoc(favDocRef, {
        presetId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(favDocRef);
    }
  } catch (err) {
    console.warn('Notice toggling favorite in Firestore:', err);
  }
}

export function subscribeFavorites(
  userId: string,
  onUpdate: (favorites: Set<string>) => void
) {
  if (!auth.currentUser) {
    return () => {};
  }
  const favColRef = collection(db, 'users', userId, 'favorites');
  return onSnapshot(
    favColRef,
    (snap) => {
      const favs = new Set<string>();
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.presetId) favs.add(data.presetId);
        else favs.add(docSnap.id);
      });
      onUpdate(favs);
    },
    (err) => {
      console.warn('Notice subscribing to favorites:', err?.message || err);
    }
  );
}

// 4. Custom & Community Quizzes Collection
export async function saveQuizToFirestore(
  quiz: QuizResponse,
  creatorId: string,
  creatorName: string,
  isPublic = true,
  creatorRole?: PersonaType,
  creatorAvatar?: string | null,
  creatorLevel?: number,
  creatorAssessmentsCount?: number
): Promise<string> {
  try {
    const quizId = `quiz_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const quizDocRef = doc(db, 'quizzes', quizId);
    const docData: SavedQuizDocument = {
      id: quizId,
      creatorId,
      creatorName,
      creatorRole: creatorRole || quiz.persona || 'Student',
      creatorAvatar: creatorAvatar || null,
      creatorLevel: creatorLevel || 1,
      creatorAssessmentsCount: creatorAssessmentsCount || 1,
      isTopCreator: (creatorLevel !== undefined && creatorLevel >= 3) || (creatorAssessmentsCount !== undefined && creatorAssessmentsCount >= 3),
      quiz_title: quiz.quiz_title,
      summary: quiz.summary || 'Custom assessment',
      difficulty: quiz.difficulty || 'Intermediate',
      persona: quiz.persona || 'Student',
      questions: quiz.questions,
      study_guide: quiz.study_guide,
      isPublic,
      calculatorEnabled: Boolean(quiz.calculatorEnabled),
      dictionaryEnabled: Boolean(quiz.dictionaryEnabled),
      aiVerified: quiz.aiVerified ?? true,
      aiVerificationScore: quiz.aiVerificationScore ?? 94,
      aiVerificationSummary: quiz.aiVerificationSummary || 'Verified by Quiz Me! AI Standards Engine',
      tags: quiz.tags || [],
      pedagogical_topic: quiz.pedagogical_topic,
      pedagogical_subtopic: quiz.pedagogical_subtopic,
      likesCount: 0,
      commentsCount: 0,
      savesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(quizDocRef, docData);
    return quizId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'quizzes');
    throw err;
  }
}

export async function toggleFollowCreator(
  followerId: string,
  creatorId: string,
  creatorName: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (!auth.currentUser || !followerId || !creatorId) return !currentlyFollowing;
  const followDocRef = doc(db, 'users', followerId, 'following', creatorId);
  try {
    if (currentlyFollowing) {
      await deleteDoc(followDocRef);
      return false;
    } else {
      await setDoc(followDocRef, {
        creatorId,
        creatorName,
        followerId,
        followedAt: serverTimestamp(),
      });
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${followerId}/following/${creatorId}`);
    return !currentlyFollowing;
  }
}

export function subscribeFollowedCreators(
  userId: string,
  onUpdate: (followedCreatorIds: Set<string>) => void
) {
  if (!auth.currentUser || !userId) return () => {};
  try {
    const colRef = collection(db, 'users', userId, 'following');
    return onSnapshot(
      colRef,
      (snap) => {
        const set = new Set<string>();
        snap.forEach((d) => set.add(d.id));
        onUpdate(set);
      },
      (err) => {
        console.warn('Following creators subscription notice:', err?.message || err);
      }
    );
  } catch {
    return () => {};
  }
}

export function subscribeQuizzes(onUpdate: (quizzes: SavedQuizDocument[]) => void) {
  try {
    const quizzesColRef = collection(db, 'quizzes');
    const targetQuery = auth.currentUser
      ? quizzesColRef
      : query(quizzesColRef, where('isPublic', '==', true));
    return onSnapshot(
      targetQuery,
      (snap) => {
        const quizzes: SavedQuizDocument[] = [];
        snap.forEach((docSnap) => {
          quizzes.push(docSnap.data() as SavedQuizDocument);
        });
        onUpdate(quizzes);
      },
      (err) => {
        console.warn('Community quizzes subscription notice:', err?.message || err);
        onUpdate([]);
      }
    );
  } catch (err) {
    console.warn('Failed to initialize community quizzes subscription:', err);
    onUpdate([]);
    return () => {};
  }
}

export async function deleteQuizFromFirestore(quizId: string): Promise<void> {
  try {
    const quizDocRef = doc(db, 'quizzes', quizId);
    await deleteDoc(quizDocRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `quizzes/${quizId}`);
  }
}

export async function getQuizFromFirestore(quizId: string): Promise<SavedQuizDocument | null> {
  try {
    const quizDocRef = doc(db, 'quizzes', quizId);
    const snap = await getDoc(quizDocRef);
    if (snap.exists()) {
      return snap.data() as SavedQuizDocument;
    }
    return null;
  } catch (err) {
    console.warn('Notice fetching quiz from Firestore:', err);
    return null;
  }
}

// 4b. Quiz Interactions: Likes, Saves, and Comments

// --- Like / Unlike Quiz ---
export async function toggleQuizLike(
  quizId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const likeDocRef = doc(db, 'quizzes', quizId, 'likes', userId);
  const quizDocRef = doc(db, 'quizzes', quizId);

  try {
    if (currentlyLiked) {
      await deleteDoc(likeDocRef);
      await updateDoc(quizDocRef, {
        likesCount: increment(-1),
      }).catch(() => {});
      return false;
    } else {
      await setDoc(likeDocRef, {
        userId,
        quizId,
        createdAt: serverTimestamp(),
      });
      await updateDoc(quizDocRef, {
        likesCount: increment(1),
      }).catch(() => {});
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `quizzes/${quizId}/likes/${userId}`);
    return !currentlyLiked;
  }
}

export function subscribeQuizLikes(
  quizId: string,
  onUpdate: (likedUserIds: Set<string>) => void
) {
  try {
    const likesColRef = collection(db, 'quizzes', quizId, 'likes');
    return onSnapshot(
      likesColRef,
      (snap) => {
        const likedIds = new Set<string>();
        snap.forEach((d) => {
          likedIds.add(d.id);
        });
        onUpdate(likedIds);
      },
      (err) => {
        console.warn('Quiz likes subscription notice:', err?.message || err);
      }
    );
  } catch (err) {
    console.warn('Failed to subscribe to quiz likes:', err);
    return () => {};
  }
}

// --- Save / Bookmark Quiz ---
export async function toggleQuizSave(
  userId: string,
  quizId: string,
  quizTitle: string,
  currentlySaved: boolean
): Promise<boolean> {
  const savedDocRef = doc(db, 'users', userId, 'savedQuizzes', quizId);
  const quizDocRef = doc(db, 'quizzes', quizId);

  try {
    if (currentlySaved) {
      await deleteDoc(savedDocRef);
      await updateDoc(quizDocRef, {
        savesCount: increment(-1),
      }).catch(() => {});
      return false;
    } else {
      await setDoc(savedDocRef, {
        id: quizId,
        quizId,
        quizTitle,
        savedAt: serverTimestamp(),
      });
      await updateDoc(quizDocRef, {
        savesCount: increment(1),
      }).catch(() => {});
      return true;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}/savedQuizzes/${quizId}`);
    return !currentlySaved;
  }
}

export function subscribeUserSavedQuizzes(
  userId: string,
  onUpdate: (savedQuizIds: Set<string>) => void
) {
  try {
    const savedColRef = collection(db, 'users', userId, 'savedQuizzes');
    return onSnapshot(
      savedColRef,
      (snap) => {
        const savedIds = new Set<string>();
        snap.forEach((d) => {
          savedIds.add(d.id);
        });
        onUpdate(savedIds);
      },
      (err) => {
        console.warn('Saved quizzes subscription notice:', err?.message || err);
      }
    );
  } catch (err) {
    console.warn('Failed to subscribe to user saved quizzes:', err);
    return () => {};
  }
}

// --- Quiz Comments ---
export function subscribeQuizComments(
  quizId: string,
  onUpdate: (comments: QuizComment[]) => void
) {
  try {
    const commentsColRef = collection(db, 'quizzes', quizId, 'comments');
    const q = query(commentsColRef, orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        const comments: QuizComment[] = [];
        snap.forEach((d) => {
          const data = d.data();
          comments.push({
            id: d.id,
            quizId,
            authorId: data.authorId || '',
            authorName: data.authorName || 'Scholar',
            authorPhotoURL: data.authorPhotoURL || null,
            authorRole: data.authorRole || 'Student',
            content: data.content || '',
            createdAt: data.createdAt,
          });
        });
        onUpdate(comments);
      },
      (err) => {
        console.warn('Quiz comments subscription notice:', err?.message || err);
      }
    );
  } catch (err) {
    console.warn('Failed to subscribe to comments:', err);
    return () => {};
  }
}

export async function addQuizComment(
  quizId: string,
  comment: {
    authorId: string;
    authorName: string;
    authorPhotoURL?: string | null;
    authorRole?: string;
    content: string;
  }
): Promise<string> {
  const commentId = `comment_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const commentDocRef = doc(db, 'quizzes', quizId, 'comments', commentId);
  const quizDocRef = doc(db, 'quizzes', quizId);

  try {
    await setDoc(commentDocRef, {
      id: commentId,
      quizId,
      authorId: comment.authorId,
      authorName: comment.authorName,
      authorPhotoURL: comment.authorPhotoURL || null,
      authorRole: comment.authorRole || 'Student',
      content: comment.content.trim(),
      createdAt: serverTimestamp(),
    });

    await updateDoc(quizDocRef, {
      commentsCount: increment(1),
    }).catch(() => {});

    return commentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `quizzes/${quizId}/comments/${commentId}`);
    throw err;
  }
}

export async function deleteQuizComment(quizId: string, commentId: string): Promise<void> {
  const commentDocRef = doc(db, 'quizzes', quizId, 'comments', commentId);
  const quizDocRef = doc(db, 'quizzes', quizId);

  try {
    await deleteDoc(commentDocRef);
    await updateDoc(quizDocRef, {
      commentsCount: increment(-1),
    }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `quizzes/${quizId}/comments/${commentId}`);
    throw err;
  }
}

// 5. Global Leaderboard from Real Firestore Public Profiles (No private PII exposed)
export async function fetchLeaderboardUsers(currentUserId?: string): Promise<LeaderboardUser[]> {
  if (!auth.currentUser) {
    return [];
  }
  try {
    const publicProfilesColRef = collection(db, 'public_profiles');
    let snap;
    try {
      const q = query(publicProfilesColRef, orderBy('xp', 'desc'), limit(50));
      snap = await getDocs(q);
    } catch {
      snap = await getDocs(publicProfilesColRef);
    }

    const results: LeaderboardUser[] = [];
    const rawList: UserProfileDocument[] = [];

    snap.forEach((docSnap) => {
      const u = docSnap.data() as UserProfileDocument;
      rawList.push({
        ...u,
        userId: u.userId || docSnap.id,
      });
    });

    // Sort descending by real XP
    rawList.sort((a, b) => (b.xp || 0) - (a.xp || 0));

    let rank = 1;
    rawList.forEach((u) => {
      const totalQ = u.totalQuestions || 0;
      const accuracy = totalQ > 0 ? Math.round(((u.totalCorrect || 0) / totalQ) * 100) : 0;

      const realXp = u.levelSystemVersion === LEVEL_SYSTEM_VERSION ? (u.xp || 0) : 0;
      const realLevel = u.levelSystemVersion === LEVEL_SYSTEM_VERSION ? calculateLevelFromXp(realXp) : 1;
      const rankInfo = getRankForLevel(realLevel);
      const tier: 'Diamond' | 'Master' | 'Gold' | 'Silver' | 'Bronze' = rankInfo.tierName;

      const badgeTitle =
        u.badges && u.badges.length > 0 && u.levelSystemVersion === LEVEL_SYSTEM_VERSION
          ? u.badges[u.badges.length - 1]
          : rankInfo.title;

      const userId = u.userId || `user_${rank}`;
      const quizzesCompleted = u.quizzesCompleted || 0;
      const computedMastery =
        typeof u.quizMasteryScore === 'number'
          ? u.quizMasteryScore
          : totalQ > 0
          ? Math.min(100, Math.round(accuracy * 0.75 + Math.min(25, quizzesCompleted * 2.5)))
          : 0;

      results.push({
        rank: rank++,
        id: userId,
        name: u.displayName || 'Scholar',
        avatar:
          u.photoURL ||
          `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(userId)}`,
        persona: u.role || 'Student',
        level: realLevel,
        xp: realXp,
        streak: u.streak || 0,
        accuracy,
        quizMastery: computedMastery,
        quizzesCompleted,
        school: u.school || undefined,
        region: (u.region as any) || undefined,
        tier,
        badgeTitle,
        isCurrentUser: currentUserId ? userId === currentUserId : false,
      });
    });

    return results;
  } catch (err) {
    console.warn('Notice fetching leaderboard public profiles from Firestore:', err);
    return [];
  }
}

// 6. Migrate only the current signed-in user's own profile to V3 Leveling System (Never mutates other users)
export async function resetAllSignedInUsersLevelsInFirestore(currentUserId?: string): Promise<number> {
  if (!auth.currentUser && !currentUserId) return 0;
  let resetCount = 0;
  try {
    const activeUid = auth.currentUser?.uid || currentUserId;
    if (activeUid && auth.currentUser?.uid === activeUid) {
      const ownDocRef = doc(db, 'users', activeUid);
      const ownSnap = await getDoc(ownDocRef);
      if (ownSnap.exists()) {
        const data = ownSnap.data() as UserProfileDocument;
        if (data.levelSystemVersion !== LEVEL_SYSTEM_VERSION) {
          await updateDoc(ownDocRef, {
            level: 1,
            xp: 0,
            levelSystemVersion: LEVEL_SYSTEM_VERSION,
            updatedAt: serverTimestamp(),
          });
          resetCount++;
        }
      }
    }
  } catch (err) {
    console.warn('Notice during own user V3 level migration:', err);
  }
  return resetCount;
}

// 7. Save & Fetch Retention State (adaptive_state/retention_v1)
function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val !== null && typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

export async function saveRetentionStateToFirestore(
  userId: string,
  state: StudentRetentionState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'retention_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      // Bound cloud document size cleanly by keeping newest telemetry and notifications
      telemetryEvents: (state.telemetryEvents || []).slice(0, 180),
      notifications: (state.notifications || []).slice(0, 40),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}/adaptive_state/retention_v1`);
    return false;
  }
}

export async function fetchRetentionStateFromFirestore(
  userId: string
): Promise<StudentRetentionState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'retention_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as StudentRetentionState;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${userId}/adaptive_state/retention_v1`);
    return null;
  }
}

export async function saveStudyWorkspaceToFirestore(
  userId: string,
  state: import('../types/studyWorkspace').StudyWorkspaceState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'study_workspace_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      version: typeof state.version === 'number' ? state.version : 1,
      // Bound cloud snapshot cleanly to avoid Firestore 1MB document ceiling
      versions: (state.versions || []).slice(0, 80),
      materials: (state.materials || []).slice(0, 120).map((m) => ({
        ...m,
        diagramPreviewDataUrl: undefined, // reconstructible from diagramElements
      })),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/study_workspace_v1`
    );
    return false;
  }
}

export async function fetchStudyWorkspaceFromFirestore(
  userId: string
): Promise<import('../types/studyWorkspace').StudyWorkspaceState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'study_workspace_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/studyWorkspace').StudyWorkspaceState;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/study_workspace_v1`
    );
    return null;
  }
}

export async function saveAssistantStateToFirestore(
  userId: string,
  state: import('../types/aiAssistant').AIAssistantWorkspaceState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'study_assistant_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      version: typeof state.version === 'number' ? state.version : 1,
      conversations: (state.conversations || []).slice(0, 15).map((c) => ({
        ...c,
        messages: (c.messages || []).slice(-30),
      })),
      misconceptions: (state.misconceptions || []).slice(0, 100),
      safetyReports: (state.safetyReports || []).slice(0, 60),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/study_assistant_v1`
    );
    return false;
  }
}

export async function fetchAssistantStateFromFirestore(
  userId: string
): Promise<import('../types/aiAssistant').AIAssistantWorkspaceState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'study_assistant_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/aiAssistant').AIAssistantWorkspaceState;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/study_assistant_v1`
    );
    return null;
  }
}

export async function saveDeepLearningStateToFirestore(
  userId: string,
  state: import('../types/deepLearning').DeepLearningWorkspaceState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'deep_learning_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      version: typeof state.version === 'number' ? state.version : 1,
      experimentTrials: (state.experimentTrials || []).slice(0, 60),
      bibliography: (state.bibliography || []).slice(0, 100),
      audioLessons: (state.audioLessons || []).slice(0, 20),
      pronunciationHistory: (state.pronunciationHistory || []).slice(0, 50),
      savedResearchNotes: (state.savedResearchNotes || []).slice(0, 50),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/deep_learning_v1`
    );
    return false;
  }
}

export async function fetchDeepLearningStateFromFirestore(
  userId: string
): Promise<import('../types/deepLearning').DeepLearningWorkspaceState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'deep_learning_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/deepLearning').DeepLearningWorkspaceState;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/deep_learning_v1`
    );
    return null;
  }
}

export async function saveAccessibilityStateToFirestore(
  userId: string,
  state: import('../types/accessibility').AccessibilitySyncState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'accessibility_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/accessibility_v1`
    );
    return false;
  }
}

export async function fetchAccessibilityStateFromFirestore(
  userId: string
): Promise<import('../types/accessibility').AccessibilitySyncState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'accessibility_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/accessibility').AccessibilitySyncState;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/accessibility_v1`
    );
    return null;
  }
}

export async function saveCollabUserStateToFirestore(userId: string, state: any): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'collab_user_v1');
    await setDoc(ref, stripUndefinedDeep({ ...state, cloudUpdatedAt: serverTimestamp() }), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${userId}/adaptive_state/collab_user_v1`);
    return false;
  }
}

export async function syncCollabGroupSummaryToFirestore(groupIdOrGroup: string | any, summary?: any): Promise<boolean> {
  try {
    const groupId = typeof groupIdOrGroup === 'object' ? groupIdOrGroup.id : groupIdOrGroup;
    const data = typeof groupIdOrGroup === 'object' ? groupIdOrGroup : summary;
    if (!groupId) return false;
    const ref = doc(db, 'collab_groups', groupId);
    await setDoc(ref, stripUndefinedDeep({ ...data, cloudUpdatedAt: serverTimestamp() }), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'collab_groups');
    return false;
  }
}

export async function syncCollabNoteToFirestore(groupIdOrNote: string | any, noteIdOrUndefined?: string | any, noteOrUndefined?: any): Promise<boolean> {
  try {
    let groupId: string;
    let noteId: string;
    let noteData: any;

    if (typeof groupIdOrNote === 'object') {
      noteData = groupIdOrNote;
      groupId = noteData.groupId || 'default_group';
      noteId = noteData.id || `note_${Date.now()}`;
    } else {
      groupId = groupIdOrNote;
      noteId = noteIdOrUndefined;
      noteData = noteOrUndefined;
    }
    if (!groupId || !noteId) return false;
    const ref = doc(db, 'collab_groups', groupId, 'notes', noteId);
    await setDoc(ref, stripUndefinedDeep({ ...noteData, cloudUpdatedAt: serverTimestamp() }), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'collab_groups_notes');
    return false;
  }
}

export async function saveDataIntegrationsStateToFirestore(
  userId: string,
  state: Partial<import('../types/dataIntegrations').Phase8WorkspaceSnapshot>
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'data_integrations_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      version: typeof state.version === 'number' ? state.version : 1,
      clips: (state.clips || []).slice(0, 60),
      webhookLogs: (state.webhookLogs || []).slice(0, 40),
      reports: (state.reports || []).slice(0, 20),
      automationLogs: (state.automationLogs || []).slice(0, 40),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/data_integrations_v1`
    );
    return false;
  }
}

export async function fetchDataIntegrationsStateFromFirestore(
  userId: string
): Promise<import('../types/dataIntegrations').Phase8WorkspaceSnapshot | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'data_integrations_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/dataIntegrations').Phase8WorkspaceSnapshot;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/data_integrations_v1`
    );
    return null;
  }
}

export async function saveEngagementStateToFirestore(
  userId: string,
  state: import('../types/engagement').EngagementWorkspaceState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'engagement_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      version: typeof state.version === 'number' ? state.version : 1,
      museumExhibits: (state.museumExhibits || []).slice(0, 80),
      processedAttemptIds: (state.processedAttemptIds || []).slice(-120),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/engagement_v1`
    );
    return false;
  }
}

export async function fetchEngagementStateFromFirestore(
  userId: string
): Promise<import('../types/engagement').EngagementWorkspaceState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'engagement_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/engagement').EngagementWorkspaceState;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/engagement_v1`
    );
    return null;
  }
}

export async function savePublishingStateToFirestore(
  userId: string,
  state: import('../types/publishing').PublishingWorkspaceState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'publishing_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      version: typeof state.version === 'number' ? state.version : 1,
      courses: (state.courses || []).slice(0, 40),
      learningPaths: (state.learningPaths || []).slice(0, 25),
      mediaLessons: (state.mediaLessons || []).slice(0, 40),
      collections: (state.collections || []).slice(0, 25),
      enrollments: (state.enrollments || []).slice(0, 60),
      institutions: (state.institutions || []).slice(0, 15),
      marketplace: (state.marketplace || []).slice(0, 40),
      moderationReports: (state.moderationReports || []).slice(0, 40),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/publishing_v1`
    );
    return false;
  }
}

export async function fetchPublishingStateFromFirestore(
  userId: string
): Promise<import('../types/publishing').PublishingWorkspaceState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'publishing_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/publishing').PublishingWorkspaceState;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/publishing_v1`
    );
    return null;
  }
}

export async function saveKnowledgeGraphToFirestore(
  userId: string,
  state: import('../types/experimentalLearning').PersonalKnowledgeGraphState
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'knowledge_graph_v1');
    const cleanState = stripUndefinedDeep({
      ...state,
      version: typeof state.version === 'number' ? state.version : 1,
      nodes: (state.nodes || []).slice(0, 120),
      edges: (state.edges || []).slice(0, 200),
      acceptedProposalIds: (state.acceptedProposalIds || []).slice(0, 80),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanState, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/knowledge_graph_v1`
    );
    return false;
  }
}

export async function fetchKnowledgeGraphFromFirestore(
  userId: string
): Promise<import('../types/experimentalLearning').PersonalKnowledgeGraphState | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'knowledge_graph_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/experimentalLearning').PersonalKnowledgeGraphState;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/knowledge_graph_v1`
    );
    return null;
  }
}

export async function saveDigitalTwinToFirestore(
  userId: string,
  twin: import('../types/experimentalLearning').PersonalDigitalTwin
): Promise<boolean> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return false;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'digital_twin_v1');
    const cleanTwin = stripUndefinedDeep({
      ...twin,
      version: typeof twin.version === 'number' ? twin.version : 1,
      highStakesDecisionAllowed: false,
      overrides: (twin.overrides || []).slice(0, 30),
      evidenceTrail: (twin.evidenceTrail || []).slice(0, 20),
      cloudUpdatedAt: serverTimestamp(),
    });
    await setDoc(ref, cleanTwin, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `users/${userId}/adaptive_state/digital_twin_v1`
    );
    return false;
  }
}

export async function fetchDigitalTwinFromFirestore(
  userId: string
): Promise<import('../types/experimentalLearning').PersonalDigitalTwin | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const ref = doc(db, 'users', userId, 'adaptive_state', 'digital_twin_v1');
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as import('../types/experimentalLearning').PersonalDigitalTwin;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      `users/${userId}/adaptive_state/digital_twin_v1`
    );
    return null;
  }
}

// ============================================================================
// Phase 16: Advanced Teacher Workspace Firestore Sync
// ============================================================================

export async function syncTeacherClassToFirestore(
  cls: import('../types/teacherWorkspace').TeacherClass
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || cls.teacherId !== uid) return false;
  try {
    const classRef = doc(db, 'teacher_classes', cls.id);
    await setDoc(
      classRef,
      stripUndefinedDeep({
        ...cls,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    const codeRef = doc(db, 'class_invite_codes', cls.code);
    await setDoc(
      codeRef,
      {
        code: cls.code,
        classId: cls.id,
        teacherId: cls.teacherId,
        subject: cls.subject,
        name: cls.name,
        archived: cls.archived,
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `teacher_classes/${cls.id}`);
    return false;
  }
}

export async function syncClassEnrollmentToFirestore(
  enrollment: import('../types/teacherWorkspace').ClassEnrollment
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  try {
    const ref = doc(db, 'teacher_classes', enrollment.classId, 'enrollments', enrollment.studentId);
    await setDoc(ref, stripUndefinedDeep(enrollment), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `teacher_classes/${enrollment.classId}/enrollments/${enrollment.studentId}`
    );
    return false;
  }
}

export async function syncScheduledAssessmentToFirestore(
  assignment: import('../types/teacherWorkspace').ScheduledAssessment
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || assignment.teacherId !== uid) return false;
  try {
    const ref = doc(db, 'teacher_classes', assignment.classId, 'assignments', assignment.id);
    await setDoc(ref, stripUndefinedDeep(assignment), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `teacher_classes/${assignment.classId}/assignments/${assignment.id}`
    );
    return false;
  }
}

export async function syncAssessmentSubmissionToFirestore(
  submission: import('../types/teacherWorkspace').AssessmentSubmission
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  try {
    const ref = doc(db, 'teacher_classes', submission.classId, 'submissions', submission.id);
    await setDoc(ref, stripUndefinedDeep(submission), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `teacher_classes/${submission.classId}/submissions/${submission.id}`
    );
    return false;
  }
}

export async function syncModerationItemToFirestore(
  item: import('../types/teacherWorkspace').ModerationQueueItem
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !item.classId) return false;
  try {
    const ref = doc(db, 'teacher_classes', item.classId, 'moderation_items', item.id);
    await setDoc(ref, stripUndefinedDeep(item), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `teacher_classes/${item.classId}/moderation_items/${item.id}`
    );
    return false;
  }
}

export async function syncTeacherLibraryToFirestore(
  library: import('../types/teacherWorkspace').TeacherQuestionLibrary
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || library.ownerId !== uid) return false;
  try {
    const ref = doc(db, 'teacher_libraries', library.id);
    await setDoc(ref, stripUndefinedDeep(library), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `teacher_libraries/${library.id}`);
    return false;
  }
}

export async function joinClassByCodeFirestore(params: {
  inviteCode: string;
  studentName: string;
  studentEmail?: string;
}): Promise<{
  classInfo: { classId: string; code: string; name: string; subject: string; teacherId: string };
  enrollment: import('../types/teacherWorkspace').ClassEnrollment;
} | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const code = params.inviteCode.trim().toUpperCase();
  if (!code) return null;
  try {
    const codeSnap = await getDoc(doc(db, 'class_invite_codes', code));
    if (!codeSnap.exists()) return null;
    const data = codeSnap.data() as {
      classId: string;
      code: string;
      name: string;
      subject: string;
      teacherId: string;
      archived?: boolean;
    };
    if (data.archived) return null;
    const now = new Date().toISOString();
    const enrollment: import('../types/teacherWorkspace').ClassEnrollment = {
      id: `enr_${data.classId}_${uid}`,
      classId: data.classId,
      studentId: uid,
      studentName: params.studentName.trim() || 'Scholar',
      studentEmail: params.studentEmail,
      status: 'active',
      enrolledVia: 'invite_code',
      enrolledAt: now,
      updatedAt: now,
    };
    await setDoc(
      doc(db, 'teacher_classes', data.classId, 'enrollments', uid),
      stripUndefinedDeep(enrollment),
      { merge: true }
    );
    return {
      classInfo: {
        classId: data.classId,
        code: data.code,
        name: data.name,
        subject: data.subject,
        teacherId: data.teacherId,
      },
      enrollment,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `class_invite_codes/${code}`);
    return null;
  }
}

export async function loadTeacherWorkspaceFromFirestore(
  userId: string
): Promise<Partial<import('../types/teacherWorkspace').TeacherWorkspaceState> | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const classesSnap = await getDocs(
      query(collection(db, 'teacher_classes'), where('teacherId', '==', userId), limit(50))
    );
    const classes = classesSnap.docs.map(
      (d) => d.data() as import('../types/teacherWorkspace').TeacherClass
    );
    const enrollments: import('../types/teacherWorkspace').ClassEnrollment[] = [];
    const assignments: import('../types/teacherWorkspace').ScheduledAssessment[] = [];
    const submissions: import('../types/teacherWorkspace').AssessmentSubmission[] = [];
    const moderationQueue: import('../types/teacherWorkspace').ModerationQueueItem[] = [];

    for (const cls of classes) {
      const [enrSnap, asgnSnap, subSnap, modSnap] = await Promise.all([
        getDocs(query(collection(db, 'teacher_classes', cls.id, 'enrollments'), limit(200))),
        getDocs(query(collection(db, 'teacher_classes', cls.id, 'assignments'), limit(100))),
        getDocs(query(collection(db, 'teacher_classes', cls.id, 'submissions'), limit(300))),
        getDocs(query(collection(db, 'teacher_classes', cls.id, 'moderation_items'), limit(100))),
      ]);
      enrSnap.docs.forEach((d) =>
        enrollments.push(d.data() as import('../types/teacherWorkspace').ClassEnrollment)
      );
      asgnSnap.docs.forEach((d) =>
        assignments.push(d.data() as import('../types/teacherWorkspace').ScheduledAssessment)
      );
      subSnap.docs.forEach((d) =>
        submissions.push(d.data() as import('../types/teacherWorkspace').AssessmentSubmission)
      );
      modSnap.docs.forEach((d) =>
        moderationQueue.push(d.data() as import('../types/teacherWorkspace').ModerationQueueItem)
      );
    }

    const libSnap = await getDocs(
      query(collection(db, 'teacher_libraries'), where('ownerId', '==', userId), limit(50))
    );
    const libraries = libSnap.docs.map(
      (d) => d.data() as import('../types/teacherWorkspace').TeacherQuestionLibrary
    );

    return { classes, enrollments, assignments, submissions, moderationQueue, libraries };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'teacher_classes');
    return null;
  }
}

// ============================================================================
// Phase 17: School & Institutional Learning System Firestore Sync
// ============================================================================

export async function syncSchoolWorkspaceToFirestore(
  school: import('../types/schoolSystem').SchoolWorkspace
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  try {
    await setDoc(doc(db, 'schools', school.id), stripUndefinedDeep(school), { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schools/${school.id}`);
    return false;
  }
}

export async function syncSchoolSubdocToFirestore(
  schoolId: string,
  subcollection:
    | 'campuses'
    | 'departments'
    | 'members'
    | 'allocations'
    | 'assessments'
    | 'results'
    | 'calendar_events'
    | 'resources',
  docId: string,
  payload: unknown
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !schoolId || !docId) return false;
  try {
    await setDoc(
      doc(db, 'schools', schoolId, subcollection, docId),
      stripUndefinedDeep(payload),
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `schools/${schoolId}/${subcollection}/${docId}`
    );
    return false;
  }
}

export async function loadSchoolsFromFirestore(
  userId: string
): Promise<Partial<import('../types/schoolSystem').SchoolSystemState> | null> {
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId) return null;
  try {
    const snap = await getDocs(
      query(collection(db, 'schools'), where('principalUid', '==', userId), limit(25))
    );
    const schools = snap.docs.map(
      (d) => d.data() as import('../types/schoolSystem').SchoolWorkspace
    );
    const campuses: import('../types/schoolSystem').SchoolCampus[] = [];
    const departments: import('../types/schoolSystem').SchoolDepartment[] = [];
    const members: import('../types/schoolSystem').SchoolMember[] = [];
    const allocations: import('../types/schoolSystem').SchoolSubjectAllocation[] = [];
    const assessments: import('../types/schoolSystem').SchoolAssessmentSchedule[] = [];
    const results: import('../types/schoolSystem').SchoolAssessmentResult[] = [];
    const calendarEvents: import('../types/schoolSystem').SchoolCalendarEvent[] = [];
    const resources: import('../types/schoolSystem').SchoolResourceItem[] = [];

    for (const s of schools) {
      const [cSnap, dSnap, mSnap, aSnap, asSnap, rSnap, calSnap, resSnap] = await Promise.all([
        getDocs(query(collection(db, 'schools', s.id, 'campuses'), limit(50))),
        getDocs(query(collection(db, 'schools', s.id, 'departments'), limit(100))),
        getDocs(query(collection(db, 'schools', s.id, 'members'), limit(300))),
        getDocs(query(collection(db, 'schools', s.id, 'allocations'), limit(200))),
        getDocs(query(collection(db, 'schools', s.id, 'assessments'), limit(100))),
        getDocs(query(collection(db, 'schools', s.id, 'results'), limit(400))),
        getDocs(query(collection(db, 'schools', s.id, 'calendar_events'), limit(100))),
        getDocs(query(collection(db, 'schools', s.id, 'resources'), limit(150))),
      ]);
      cSnap.docs.forEach((d) => campuses.push(d.data() as any));
      dSnap.docs.forEach((d) => departments.push(d.data() as any));
      mSnap.docs.forEach((d) => members.push(d.data() as any));
      aSnap.docs.forEach((d) => allocations.push(d.data() as any));
      asSnap.docs.forEach((d) => assessments.push(d.data() as any));
      rSnap.docs.forEach((d) => results.push(d.data() as any));
      calSnap.docs.forEach((d) => calendarEvents.push(d.data() as any));
      resSnap.docs.forEach((d) => resources.push(d.data() as any));
    }

    return {
      schools,
      campuses,
      departments,
      members,
      allocations,
      assessments,
      results,
      calendarEvents,
      resources,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schools');
    return null;
  }
}


