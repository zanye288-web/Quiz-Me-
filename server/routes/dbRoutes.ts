import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, AuthRequest } from '../../src/middleware/auth.ts';
import { isDatabaseConfigured } from '../../src/db/index.ts';
import * as dbRepo from '../../src/db/repository.ts';
import { isValidEntityId, validateStudyNote } from '../../src/domain/validation';
import { clampInteger, sanitizeString } from '../securityMiddleware';
import {
  asyncHandler,
  DatabaseUnavailableError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../utils/errors';

export const dbRoutes = Router();

function requireDatabaseConfigured(_req: Request, _res: Response, next: NextFunction): void {
  if (!isDatabaseConfigured()) {
    next(new DatabaseUnavailableError());
    return;
  }
  next();
}

dbRoutes.use('/db', requireDatabaseConfigured);

// 1. User Profile
dbRoutes.get(
  '/db/profile',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const profile = await dbRepo.getOrCreateUser(uid, req.user?.email, req.user?.name, req.user?.picture);
    res.json({ success: true, profile });
  })
);

dbRoutes.post(
  '/db/profile',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const updates = req.body || {};
    const updated = await dbRepo.updateUserProfile(uid, updates);
    res.json({ success: true, profile: updated });
  })
);

// 2. Global Leaderboard (bounded & paginated)
dbRoutes.get(
  '/db/leaderboard',
  asyncHandler(async (req: Request, res: Response) => {
    const limit = clampInteger(req.query.limit, 1, 100, 50);
    const leaders = await dbRepo.getLeaderboardUsers(limit);
    res.json({ success: true, leaders });
  })
);

// 3. Quizzes (paginated)
dbRoutes.get(
  '/db/quizzes',
  asyncHandler(async (req: Request, res: Response) => {
    const limit = clampInteger(req.query.limit, 1, 100, 50);
    const offset = clampInteger(req.query.offset, 0, 10_000, 0);
    const quizzesList = await dbRepo.getQuizzes(limit, offset);
    res.json({ success: true, quizzes: quizzesList, pagination: { limit, offset } });
  })
);

dbRoutes.get(
  '/db/quizzes/:id',
  asyncHandler(async (req: Request, res: Response) => {
    if (!isValidEntityId(req.params.id)) {
      throw new ValidationError('Invalid quiz identifier.');
    }
    const quiz = await dbRepo.getQuizById(req.params.id);
    if (!quiz) throw new NotFoundError('Quiz not found.');
    res.json({ success: true, quiz });
  })
);

dbRoutes.post(
  '/db/quizzes',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const quizData = req.body || {};
    const quizId = quizData.id || `quiz_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    if (!isValidEntityId(quizId)) {
      throw new ValidationError('Invalid quiz identifier.');
    }
    const created = await dbRepo.createQuiz({
      ...quizData,
      id: quizId,
      creatorUid: uid,
      creatorName: sanitizeString(quizData.creatorName || req.user?.name, 120, 'Scholar'),
    });
    res.json({ success: true, quiz: created });
  })
);

dbRoutes.delete(
  '/db/quizzes/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) {
      throw new ValidationError('Invalid quiz identifier.');
    }
    try {
      const deleted = await dbRepo.deleteQuiz(req.params.id, req.user!.uid);
      if (!deleted) throw new NotFoundError('Quiz not found.');
      res.json({ success: true });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden')) {
        throw new ForbiddenError(err.message);
      }
      throw err;
    }
  })
);

// 4. Interactions: Likes, Saves, Comments
dbRoutes.post(
  '/db/quizzes/:id/like',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid quiz identifier.');
    const isLiked = await dbRepo.toggleQuizLike(req.params.id, req.user!.uid);
    res.json({ success: true, isLiked });
  })
);

dbRoutes.post(
  '/db/quizzes/:id/save',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid quiz identifier.');
    const quizTitle = req.body?.quizTitle ? sanitizeString(req.body.quizTitle, 300) : undefined;
    const isSaved = await dbRepo.toggleQuizSave(req.params.id, req.user!.uid, quizTitle);
    res.json({ success: true, isSaved });
  })
);

dbRoutes.get(
  '/db/quizzes/:id/comments',
  asyncHandler(async (req: Request, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid quiz identifier.');
    const limit = clampInteger(req.query.limit, 1, 100, 50);
    const offset = clampInteger(req.query.offset, 0, 10_000, 0);
    const comments = await dbRepo.getQuizComments(req.params.id, limit, offset);
    res.json({ success: true, comments, pagination: { limit, offset } });
  })
);

dbRoutes.post(
  '/db/quizzes/:id/comments',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid quiz identifier.');
    const { content, authorName, authorRole, authorPhotoURL } = req.body || {};
    const cleanContent = sanitizeString(content, 1000);
    if (!cleanContent) {
      throw new ValidationError('Comment content cannot be empty.');
    }
    const commentId = `comment_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const comment = await dbRepo.addQuizComment({
      id: commentId,
      quizId: req.params.id,
      authorId: req.user!.uid,
      authorName: sanitizeString(authorName || req.user?.name, 120, 'Scholar'),
      authorRole: sanitizeString(authorRole, 40, 'Student'),
      authorPhotoURL: authorPhotoURL || req.user?.picture || null,
      content: cleanContent,
    });
    res.json({ success: true, comment });
  })
);

dbRoutes.delete(
  '/db/comments/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid comment identifier.');
    try {
      const deleted = await dbRepo.deleteQuizComment(req.params.id, req.user!.uid);
      if (!deleted) throw new NotFoundError('Comment not found.');
      res.json({ success: true });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden')) {
        throw new ForbiddenError(err.message);
      }
      throw err;
    }
  })
);

// 5. Quiz History (paginated)
dbRoutes.get(
  '/db/history',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const limit = clampInteger(req.query.limit, 1, 100, 50);
    const offset = clampInteger(req.query.offset, 0, 10_000, 0);
    const historyList = await dbRepo.getUserQuizHistory(req.user!.uid, limit, offset);
    res.json({ success: true, history: historyList, pagination: { limit, offset } });
  })
);

dbRoutes.post(
  '/db/history',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const record = req.body || {};
    const historyId = record.id || `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    if (!isValidEntityId(historyId)) throw new ValidationError('Invalid history record ID.');
    const saved = await dbRepo.saveQuizHistory({
      ...record,
      id: historyId,
      userId: req.user!.uid,
    });
    res.json({ success: true, record: saved });
  })
);

dbRoutes.delete(
  '/db/history/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid history record ID.');
    await dbRepo.deleteQuizHistory(req.params.id, req.user!.uid);
    res.json({ success: true });
  })
);

dbRoutes.delete(
  '/db/history',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    await dbRepo.clearAllQuizHistory(req.user!.uid);
    res.json({ success: true });
  })
);

// 6. Normalized Learning Intelligence & Resource Endpoints (Topic Mastery, Study Notes, XP Ledger)
dbRoutes.get(
  '/db/mastery',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const records = await dbRepo.getUserTopicMastery(req.user!.uid);
    res.json({ success: true, masteryRecords: records });
  })
);

dbRoutes.post(
  '/db/mastery',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const payload = req.body || {};
    const topicKey = sanitizeString(payload.topicKey || payload.topicName, 160);
    if (!topicKey) throw new ValidationError('Topic identifier is required.');
    const id = `${req.user!.uid}::${topicKey}`.slice(0, 128);
    const parsedRevisionDate = payload.nextRevisionDueAt
      ? new Date(sanitizeString(payload.nextRevisionDueAt, 64))
      : undefined;
    const validRevisionDate =
      parsedRevisionDate && !Number.isNaN(parsedRevisionDate.getTime())
        ? parsedRevisionDate
        : undefined;
    const saved = await dbRepo.upsertTopicMastery({
      id,
      userId: req.user!.uid,
      subject: sanitizeString(payload.subject, 100, 'General'),
      topic: sanitizeString(payload.topicName || payload.topic || topicKey, 160),
      stage: sanitizeString(payload.stage, 40, 'unseen'),
      masteryPercent: clampInteger(payload.masteryPercent, 0, 100, 0),
      confidenceScore: clampInteger(payload.confidenceScore, 0, 100, 0),
      questionsAttempted: clampInteger(payload.questionsAttempted, 0, 100_000, 0),
      correctAnswers: clampInteger(payload.correctAnswers, 0, 100_000, 0),
      revisionIntervalDays: clampInteger(payload.revisionIntervalDays, 1, 365, 1),
      nextRevisionDueAt: validRevisionDate,
    });
    res.json({ success: true, mastery: saved });
  })
);

dbRoutes.get(
  '/db/notes',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const limit = clampInteger(req.query.limit, 1, 100, 50);
    const offset = clampInteger(req.query.offset, 0, 10_000, 0);
    const notes = await dbRepo.getUserStudyNotes(req.user!.uid, limit, offset);
    res.json({ success: true, notes, pagination: { limit, offset } });
  })
);

dbRoutes.post(
  '/db/notes',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const noteId = body.id || `note_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const validation = validateStudyNote({
      id: noteId,
      userId: req.user!.uid,
      title: sanitizeString(body.title, 250),
      subject: sanitizeString(body.subject, 100, 'General'),
      topic: sanitizeString(body.topic, 150, ''),
      contentMarkdown: sanitizeString(body.contentMarkdown, 40_000),
      keyTakeaways: Array.isArray(body.keyTakeaways)
        ? body.keyTakeaways.slice(0, 20).map((k: unknown) => sanitizeString(k, 300))
        : [],
    });
    if (!validation.isValid) {
      throw new ValidationError(validation.errors[0]);
    }
    const saved = await dbRepo.saveUserStudyNote({
      id: noteId,
      userId: req.user!.uid,
      title: sanitizeString(body.title, 250),
      subject: sanitizeString(body.subject, 100, 'General'),
      topic: sanitizeString(body.topic, 150, 'General'),
      contentMarkdown: sanitizeString(body.contentMarkdown, 40_000),
      keyTakeaways: Array.isArray(body.keyTakeaways)
        ? body.keyTakeaways.slice(0, 20).map((k: unknown) => sanitizeString(k, 300))
        : [],
    });
    res.json({ success: true, note: saved });
  })
);

dbRoutes.post(
  '/db/xp-transactions',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const txId = body.id || `xp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    if (!isValidEntityId(txId)) throw new ValidationError('Invalid XP transaction ID.');
    const saved = await dbRepo.recordXpTransaction({
      id: txId,
      userId: req.user!.uid,
      sourceType: sanitizeString(body.sourceType, 60, 'quiz_attempt'),
      sourceId: sanitizeString(body.sourceId, 128, txId),
      xpDelta: clampInteger(body.xpDelta, 0, 5000, 0),
      gemsDelta: clampInteger(body.gemsDelta, 0, 1000, 0),
      verifiedEffort: Boolean(body.verifiedEffort ?? true),
    });
    res.json({ success: true, transaction: saved });
  })
);
