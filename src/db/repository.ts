import { eq, desc, and, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  users,
  quizzes,
  quizHistory,
  quizLikes,
  quizSaves,
  quizComments,
  favorites,
  followedCreators,
  topicMasteryRecords,
  studyNotes,
  xpTransactions,
} from './schema.ts';

// 1. User Profile Repository Functions
export async function getOrCreateUser(
  uid: string,
  email?: string,
  displayName?: string,
  photoURL?: string
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid));
    if (existing.length > 0) {
      return existing[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: email || null,
        displayName: displayName || 'Scholar',
        photoURL: photoURL || null,
        role: 'Student',
        streak: 1,
        hearts: 5,
        maxHearts: 5,
        xp: 0,
        gems: 20,
        coins: 0,
        level: 1,
        levelSystemVersion: 'v3',
        quizzesCompleted: 0,
        totalCorrect: 0,
        totalQuestions: 0,
        quizMasteryScore: 0,
        badges: [],
        lastActiveDate: new Date().toISOString(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || null,
          displayName: displayName || 'Scholar',
          photoURL: photoURL || null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database getOrCreateUser failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function getUserProfile(uid: string) {
  try {
    const records = await db.select().from(users).where(eq(users.uid, uid));
    return records.length > 0 ? records[0] : null;
  } catch (error) {
    console.error('Database getUserProfile failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateUserProfile(uid: string, updates: Partial<typeof users.$inferInsert>) {
  try {
    let existing = await getUserProfile(uid);
    if (!existing) {
      existing = await getOrCreateUser(
        uid,
        undefined,
        typeof updates.displayName === 'string' ? updates.displayName : undefined,
        typeof updates.photoURL === 'string' ? updates.photoURL : undefined
      );
    }

    const raw = (updates || {}) as Record<string, unknown>;
    const safeUpdates: Partial<typeof users.$inferInsert> = {};

    const copyString = (key: keyof typeof users.$inferInsert, maxLen: number) => {
      const v = raw[key as string];
      if (typeof v === 'string') {
        (safeUpdates as Record<string, unknown>)[key as string] = v.trim().slice(0, maxLen);
      } else if (v === null) {
        (safeUpdates as Record<string, unknown>)[key as string] = null;
      }
    };

    copyString('displayName', 120);
    copyString('photoURL', 1000);
    copyString('headline', 200);
    copyString('school', 200);
    copyString('region', 120);
    copyString('bio', 1000);
    copyString('learningGoal', 300);
    copyString('avatarType', 40);
    copyString('avatarIcon', 80);
    copyString('avatarBg', 80);
    copyString('mascotCharacter', 60);
    copyString('mascotTheme', 60);
    copyString('equippedAccessory', 60);
    copyString('levelSystemVersion', 24);
    copyString('lastActiveDate', 64);

    if (typeof raw.role === 'string' && ['Student', 'Teacher', 'Professional'].includes(raw.role)) {
      safeUpdates.role = raw.role;
    }
    if (typeof raw.hasCustomizedProfile === 'boolean') {
      safeUpdates.hasCustomizedProfile = raw.hasCustomizedProfile;
    }
    if (typeof raw.hasCompletedStarterTutorial === 'boolean') {
      safeUpdates.hasCompletedStarterTutorial = raw.hasCompletedStarterTutorial;
    }
    if (Array.isArray(raw.badges)) {
      safeUpdates.badges = raw.badges.filter((b): b is string => typeof b === 'string').slice(0, 200);
    }
    if (Array.isArray(raw.unlockedMascots)) {
      safeUpdates.unlockedMascots = raw.unlockedMascots
        .filter((b): b is string => typeof b === 'string')
        .slice(0, 100);
    }
    if (Array.isArray(raw.unlockedAccessories)) {
      safeUpdates.unlockedAccessories = raw.unlockedAccessories
        .filter((b): b is string => typeof b === 'string')
        .slice(0, 100);
    }
    if (raw.assessmentConfig && typeof raw.assessmentConfig === 'object') {
      safeUpdates.assessmentConfig = raw.assessmentConfig;
    }
    if (raw.academicProfile && typeof raw.academicProfile === 'object') {
      safeUpdates.academicProfile = raw.academicProfile;
    }
    if (raw.savedSettings && typeof raw.savedSettings === 'object') {
      safeUpdates.savedSettings = raw.savedSettings;
    }

    // Bounded progression sync consistent with Firestore security rules
    const clampBounded = (
      val: unknown,
      current: number | null | undefined,
      min: number,
      max: number,
      maxStepUp?: number
    ): number | undefined => {
      if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
      const floored = Math.max(min, Math.min(max, Math.round(val)));
      if (maxStepUp !== undefined && typeof current === 'number') {
        return Math.min(floored, current + maxStepUp);
      }
      return floored;
    };

    const nextXp = clampBounded(raw.xp, existing?.xp, 0, 10_000_000, 5000);
    if (nextXp !== undefined) safeUpdates.xp = nextXp;
    const nextGems = clampBounded(raw.gems, existing?.gems, 0, 1_000_000, 1000);
    if (nextGems !== undefined) safeUpdates.gems = nextGems;
    const nextCoins = clampBounded(raw.coins, existing?.coins, 0, 1_000_000, 2500);
    if (nextCoins !== undefined) safeUpdates.coins = nextCoins;
    const nextLevel = clampBounded(raw.level, existing?.level, 1, 500, 10);
    if (nextLevel !== undefined) safeUpdates.level = nextLevel;
    const nextStreak = clampBounded(raw.streak, existing?.streak, 0, 10_000, 7);
    if (nextStreak !== undefined) safeUpdates.streak = nextStreak;
    const nextHearts = clampBounded(raw.hearts, existing?.hearts, 0, 20);
    if (nextHearts !== undefined) safeUpdates.hearts = nextHearts;
    const nextMaxHearts = clampBounded(raw.maxHearts, existing?.maxHearts, 1, 20);
    if (nextMaxHearts !== undefined) safeUpdates.maxHearts = nextMaxHearts;
    const nextCompleted = clampBounded(raw.quizzesCompleted, existing?.quizzesCompleted, 0, 1_000_000, 5);
    if (nextCompleted !== undefined) safeUpdates.quizzesCompleted = nextCompleted;
    const nextCorrect = clampBounded(raw.totalCorrect, existing?.totalCorrect, 0, 10_000_000, 200);
    if (nextCorrect !== undefined) safeUpdates.totalCorrect = nextCorrect;
    const nextQuestions = clampBounded(raw.totalQuestions, existing?.totalQuestions, 0, 10_000_000, 200);
    if (nextQuestions !== undefined) safeUpdates.totalQuestions = nextQuestions;
    const nextMastery = clampBounded(raw.quizMasteryScore, existing?.quizMasteryScore, 0, 100);
    if (nextMastery !== undefined) safeUpdates.quizMasteryScore = nextMastery;

    const updated = await db
      .update(users)
      .set({
        ...safeUpdates,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();

    return updated[0];
  } catch (error) {
    console.error('Database updateUserProfile failed:', error);
    throw new Error('Database update failed. Please try again later.', { cause: error });
  }
}

export async function getLeaderboardUsers(limit = 50) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  try {
    return await db
      .select({
        id: users.uid,
        name: users.displayName,
        avatar: users.photoURL,
        persona: users.role,
        level: users.level,
        xp: users.xp,
        streak: users.streak,
        totalQuestions: users.totalQuestions,
        totalCorrect: users.totalCorrect,
        quizMasteryScore: users.quizMasteryScore,
        quizzesCompleted: users.quizzesCompleted,
        school: users.school,
        region: users.region,
        badges: users.badges,
      })
      .from(users)
      .orderBy(desc(users.xp))
      .limit(safeLimit);
  } catch (error) {
    console.error('Database getLeaderboardUsers failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

// 2. Quizzes Repository Functions (Bounded & Paginated)
export async function getQuizzes(limit = 50, offset = 0) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  try {
    return await db
      .select()
      .from(quizzes)
      .where(eq(quizzes.isPublic, true))
      .orderBy(desc(quizzes.createdAt))
      .limit(safeLimit)
      .offset(safeOffset);
  } catch (error) {
    console.error('Database getQuizzes failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getQuizById(id: string) {
  try {
    const records = await db.select().from(quizzes).where(eq(quizzes.id, id));
    return records.length > 0 ? records[0] : null;
  } catch (error) {
    console.error('Database getQuizById failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createQuiz(quizData: typeof quizzes.$inferInsert) {
  try {
    const inserted = await db
      .insert(quizzes)
      .values(quizData)
      .onConflictDoNothing({ target: quizzes.id })
      .returning();
    if (inserted.length > 0) return inserted[0];
    return await getQuizById(quizData.id);
  } catch (error) {
    console.error('Database createQuiz failed:', error);
    throw new Error('Database insert failed. Please try again later.', { cause: error });
  }
}

export async function deleteQuiz(quizId: string, creatorUid: string) {
  try {
    const existing = await getQuizById(quizId);
    if (!existing) return false;
    if (existing.creatorUid !== creatorUid) {
      throw new Error('Forbidden: Only quiz creator can delete this assessment');
    }

    await db.delete(quizzes).where(eq(quizzes.id, quizId));
    return true;
  } catch (error) {
    console.error('Database deleteQuiz failed:', error);
    throw error instanceof Error && error.message.startsWith('Forbidden')
      ? error
      : new Error('Database delete failed. Please try again later.', { cause: error });
  }
}

// 3. Quiz Likes Repository Functions
export async function toggleQuizLike(quizId: string, userId: string) {
  try {
    const quiz = await getQuizById(quizId);
    if (!quiz) {
      throw new Error('Not found: Quiz does not exist');
    }
    if (!quiz.isPublic && quiz.creatorUid !== userId) {
      throw new Error('Forbidden: Cannot like a private quiz');
    }
    const existing = await db
      .select()
      .from(quizLikes)
      .where(and(eq(quizLikes.quizId, quizId), eq(quizLikes.userId, userId)));

    let isLikedNow = false;
    if (existing.length > 0) {
      await db
        .delete(quizLikes)
        .where(and(eq(quizLikes.quizId, quizId), eq(quizLikes.userId, userId)));
      await db
        .update(quizzes)
        .set({
          likesCount: sql`GREATEST(0, ${quizzes.likesCount} - 1)`,
        })
        .where(eq(quizzes.id, quizId));
      isLikedNow = false;
    } else {
      await db.insert(quizLikes).values({ quizId, userId }).onConflictDoNothing();
      await db
        .update(quizzes)
        .set({
          likesCount: sql`${quizzes.likesCount} + 1`,
        })
        .where(eq(quizzes.id, quizId));
      isLikedNow = true;
    }
    return isLikedNow;
  } catch (error) {
    console.error('Database toggleQuizLike failed:', error);
    if (error instanceof Error && (error.message.startsWith('Forbidden') || error.message.startsWith('Not found'))) {
      throw error;
    }
    throw new Error('Database like toggle failed. Please try again later.', { cause: error });
  }
}

export async function getQuizLikes(quizId: string) {
  try {
    const records = await db.select().from(quizLikes).where(eq(quizLikes.quizId, quizId));
    return records.map((r) => r.userId);
  } catch (error) {
    console.error('Database getQuizLikes failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

// 4. Quiz Saves Repository Functions
export async function toggleQuizSave(quizId: string, userId: string, quizTitle?: string) {
  try {
    const quiz = await getQuizById(quizId);
    if (!quiz) {
      throw new Error('Not found: Quiz does not exist');
    }
    if (!quiz.isPublic && quiz.creatorUid !== userId) {
      throw new Error('Forbidden: Cannot save a private quiz');
    }
    const existing = await db
      .select()
      .from(quizSaves)
      .where(and(eq(quizSaves.quizId, quizId), eq(quizSaves.userId, userId)));

    let isSavedNow = false;
    if (existing.length > 0) {
      await db
        .delete(quizSaves)
        .where(and(eq(quizSaves.quizId, quizId), eq(quizSaves.userId, userId)));
      await db
        .update(quizzes)
        .set({
          savesCount: sql`GREATEST(0, ${quizzes.savesCount} - 1)`,
        })
        .where(eq(quizzes.id, quizId));
      isSavedNow = false;
    } else {
      await db
        .insert(quizSaves)
        .values({ quizId, userId, quizTitle: quizTitle || null })
        .onConflictDoNothing();
      await db
        .update(quizzes)
        .set({
          savesCount: sql`${quizzes.savesCount} + 1`,
        })
        .where(eq(quizzes.id, quizId));
      isSavedNow = true;
    }
    return isSavedNow;
  } catch (error) {
    console.error('Database toggleQuizSave failed:', error);
    if (error instanceof Error && (error.message.startsWith('Forbidden') || error.message.startsWith('Not found'))) {
      throw error;
    }
    throw new Error('Database save toggle failed. Please try again later.', { cause: error });
  }
}

export async function getUserSavedQuizIds(userId: string) {
  try {
    const records = await db.select().from(quizSaves).where(eq(quizSaves.userId, userId));
    return records.map((r) => r.quizId);
  } catch (error) {
    console.error('Database getUserSavedQuizIds failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

// 5. Quiz Comments Repository Functions (Paginated)
export async function getQuizComments(quizId: string, limit = 50, offset = 0) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  try {
    return await db
      .select()
      .from(quizComments)
      .where(eq(quizComments.quizId, quizId))
      .orderBy(desc(quizComments.createdAt))
      .limit(safeLimit)
      .offset(safeOffset);
  } catch (error) {
    console.error('Database getQuizComments failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function addQuizComment(commentData: typeof quizComments.$inferInsert) {
  try {
    const quiz = await getQuizById(commentData.quizId);
    if (!quiz) {
      throw new Error('Not found: Quiz does not exist');
    }
    if (!quiz.isPublic && quiz.creatorUid !== commentData.authorId) {
      throw new Error('Forbidden: Cannot comment on a private quiz');
    }
    const inserted = await db.insert(quizComments).values(commentData).returning();
    await db
      .update(quizzes)
      .set({
        commentsCount: sql`${quizzes.commentsCount} + 1`,
      })
      .where(eq(quizzes.id, commentData.quizId));
    return inserted[0];
  } catch (error) {
    console.error('Database addQuizComment failed:', error);
    if (error instanceof Error && (error.message.startsWith('Forbidden') || error.message.startsWith('Not found'))) {
      throw error;
    }
    throw new Error('Database comment insert failed. Please try again later.', { cause: error });
  }
}

export async function deleteQuizComment(commentId: string, authorId: string) {
  try {
    const records = await db.select().from(quizComments).where(eq(quizComments.id, commentId));
    if (records.length === 0) return false;
    if (records[0].authorId !== authorId) {
      throw new Error('Forbidden: Only the comment author can delete this comment');
    }

    const quizId = records[0].quizId;
    await db.delete(quizComments).where(eq(quizComments.id, commentId));
    await db
      .update(quizzes)
      .set({
        commentsCount: sql`GREATEST(0, ${quizzes.commentsCount} - 1)`,
      })
      .where(eq(quizzes.id, quizId));
    return true;
  } catch (error) {
    console.error('Database deleteQuizComment failed:', error);
    throw error instanceof Error && error.message.startsWith('Forbidden')
      ? error
      : new Error('Database comment delete failed. Please try again later.', { cause: error });
  }
}

// 6. Quiz History Repository Functions (Idempotent & Paginated)
export async function saveQuizHistory(historyData: typeof quizHistory.$inferInsert) {
  try {
    const existingById = await db
      .select()
      .from(quizHistory)
      .where(eq(quizHistory.id, historyData.id));
    if (existingById.length > 0) {
      if (existingById[0].userId !== historyData.userId) {
        throw new Error('Forbidden: Cannot overwrite another user history record');
      }
      return existingById[0];
    }

    const inserted = await db
      .insert(quizHistory)
      .values(historyData)
      .onConflictDoNothing({ target: quizHistory.id })
      .returning();
    return inserted[0] || historyData;
  } catch (error) {
    console.error('Database saveQuizHistory failed:', error);
    if (error instanceof Error && error.message.startsWith('Forbidden')) {
      throw error;
    }
    throw new Error('Database history insert failed. Please try again later.', { cause: error });
  }
}

export async function getUserQuizHistory(userId: string, limit = 50, offset = 0) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  try {
    return await db
      .select()
      .from(quizHistory)
      .where(eq(quizHistory.userId, userId))
      .orderBy(desc(quizHistory.createdAt))
      .limit(safeLimit)
      .offset(safeOffset);
  } catch (error) {
    console.error('Database getUserQuizHistory failed:', error);
    throw new Error('Database history query failed. Please try again later.', { cause: error });
  }
}

export async function deleteQuizHistory(recordId: string, userId: string) {
  try {
    await db
      .delete(quizHistory)
      .where(and(eq(quizHistory.id, recordId), eq(quizHistory.userId, userId)));
    return true;
  } catch (error) {
    console.error('Database deleteQuizHistory failed:', error);
    throw new Error('Database history delete failed. Please try again later.', { cause: error });
  }
}

export async function clearAllQuizHistory(userId: string) {
  try {
    await db.delete(quizHistory).where(eq(quizHistory.userId, userId));
    return true;
  } catch (error) {
    console.error('Database clearAllQuizHistory failed:', error);
    throw new Error('Database history clear failed. Please try again later.', { cause: error });
  }
}

// 7. Favorites & Followed Creators
export async function toggleFavorite(userId: string, presetId: string) {
  try {
    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.presetId, presetId)));

    if (existing.length > 0) {
      await db
        .delete(favorites)
        .where(and(eq(favorites.userId, userId), eq(favorites.presetId, presetId)));
      return false;
    } else {
      await db.insert(favorites).values({ userId, presetId }).onConflictDoNothing();
      return true;
    }
  } catch (error) {
    console.error('Database toggleFavorite failed:', error);
    throw new Error('Database favorite toggle failed. Please try again later.', { cause: error });
  }
}

export async function getUserFavorites(userId: string) {
  try {
    const records = await db.select().from(favorites).where(eq(favorites.userId, userId));
    return records.map((r) => r.presetId);
  } catch (error) {
    console.error('Database getUserFavorites failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function toggleFollowCreator(followerId: string, creatorId: string, creatorName?: string) {
  try {
    const existing = await db
      .select()
      .from(followedCreators)
      .where(
        and(eq(followedCreators.followerId, followerId), eq(followedCreators.creatorId, creatorId))
      );

    if (existing.length > 0) {
      await db
        .delete(followedCreators)
        .where(
          and(
            eq(followedCreators.followerId, followerId),
            eq(followedCreators.creatorId, creatorId)
          )
        );
      return false;
    } else {
      await db
        .insert(followedCreators)
        .values({ followerId, creatorId, creatorName: creatorName || null })
        .onConflictDoNothing();
      return true;
    }
  } catch (error) {
    console.error('Database toggleFollowCreator failed:', error);
    throw new Error('Database follow toggle failed. Please try again later.', { cause: error });
  }
}

export async function getFollowedCreators(userId: string) {
  try {
    const records = await db
      .select()
      .from(followedCreators)
      .where(eq(followedCreators.followerId, userId));
    return records.map((r) => r.creatorId);
  } catch (error) {
    console.error('Database getFollowedCreators failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

// 8. Normalized Topic Mastery, Study Notes & XP Transactions
export async function upsertTopicMastery(record: typeof topicMasteryRecords.$inferInsert) {
  try {
    const [saved] = await db
      .insert(topicMasteryRecords)
      .values(record)
      .onConflictDoUpdate({
        target: topicMasteryRecords.id,
        set: {
          stage: record.stage,
          masteryPercent: record.masteryPercent,
          confidenceScore: record.confidenceScore,
          questionsAttempted: record.questionsAttempted,
          correctAnswers: record.correctAnswers,
          revisionIntervalDays: record.revisionIntervalDays,
          nextRevisionDueAt: record.nextRevisionDueAt,
          updatedAt: new Date(),
        },
      })
      .returning();
    return saved;
  } catch (error) {
    console.error('Database upsertTopicMastery failed:', error);
    throw new Error('Database mastery save failed. Please try again later.', { cause: error });
  }
}

export async function getUserTopicMastery(userId: string) {
  try {
    return await db
      .select()
      .from(topicMasteryRecords)
      .where(eq(topicMasteryRecords.userId, userId))
      .limit(200);
  } catch (error) {
    console.error('Database getUserTopicMastery failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveUserStudyNote(note: typeof studyNotes.$inferInsert) {
  try {
    const existing = await db.select().from(studyNotes).where(eq(studyNotes.id, note.id));
    if (existing.length > 0 && existing[0].userId !== note.userId) {
      throw new Error('Forbidden: Only the study note owner can modify this note');
    }

    const [saved] = await db
      .insert(studyNotes)
      .values(note)
      .onConflictDoUpdate({
        target: studyNotes.id,
        set: {
          title: note.title,
          subject: note.subject,
          topic: note.topic,
          contentMarkdown: note.contentMarkdown,
          keyTakeaways: note.keyTakeaways,
          updatedAt: new Date(),
        },
      })
      .returning();
    return saved;
  } catch (error) {
    console.error('Database saveUserStudyNote failed:', error);
    if (error instanceof Error && error.message.startsWith('Forbidden')) {
      throw error;
    }
    throw new Error('Database note save failed. Please try again later.', { cause: error });
  }
}

export async function getUserStudyNotes(userId: string, limit = 50, offset = 0) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  try {
    return await db
      .select()
      .from(studyNotes)
      .where(eq(studyNotes.userId, userId))
      .orderBy(desc(studyNotes.updatedAt))
      .limit(safeLimit)
      .offset(safeOffset);
  } catch (error) {
    console.error('Database getUserStudyNotes failed:', error);
    throw new Error('Database notes query failed. Please try again later.', { cause: error });
  }
}

export async function recordXpTransaction(tx: typeof xpTransactions.$inferInsert) {
  try {
    const [saved] = await db
      .insert(xpTransactions)
      .values(tx)
      .onConflictDoNothing({ target: xpTransactions.id })
      .returning();
    return saved || tx;
  } catch (error) {
    console.error('Database recordXpTransaction failed:', error);
    throw new Error('Database XP transaction failed. Please try again later.', { cause: error });
  }
}
