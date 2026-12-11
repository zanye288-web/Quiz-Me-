import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, optionalAuth, AuthRequest } from '../../src/middleware/auth.ts';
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
  optionalAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) {
      throw new ValidationError('Invalid quiz identifier.');
    }
    const quiz = await dbRepo.getQuizById(req.params.id);
    if (!quiz) throw new NotFoundError('Quiz not found.');
    if (!quiz.isPublic && quiz.creatorUid !== req.user?.uid) {
      throw new ForbiddenError('This assessment is private.');
    }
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
    const quizTitle = sanitizeString(quizData.quizTitle || quizData.quiz_title, 300);
    if (!quizTitle || !Array.isArray(quizData.questions) || quizData.questions.length === 0) {
      throw new ValidationError('Quiz title and at least one question are required.');
    }
    const created = await dbRepo.createQuiz({
      id: quizId,
      creatorUid: uid,
      creatorName: sanitizeString(quizData.creatorName || req.user?.name, 120, 'Scholar'),
      creatorRole: sanitizeString(quizData.creatorRole, 40, 'Student'),
      creatorAvatar: typeof quizData.creatorAvatar === 'string' ? quizData.creatorAvatar.slice(0, 1000) : null,
      creatorLevel: clampInteger(quizData.creatorLevel, 1, 500, 1),
      creatorAssessmentsCount: clampInteger(quizData.creatorAssessmentsCount, 1, 10_000, 1),
      isTopCreator: false,
      quizTitle,
      summary: quizData.summary ? sanitizeString(quizData.summary, 2000) : null,
      difficulty: sanitizeString(quizData.difficulty, 40, 'Intermediate'),
      persona: sanitizeString(quizData.persona, 40, 'Student'),
      targetAudience: quizData.targetAudience ? sanitizeString(quizData.targetAudience, 80) : null,
      questions: quizData.questions.slice(0, 200),
      studyGuide: quizData.studyGuide ?? quizData.study_guide ?? null,
      isPublic: Boolean(quizData.isPublic ?? true),
      calculatorEnabled: Boolean(quizData.calculatorEnabled),
      dictionaryEnabled: Boolean(quizData.dictionaryEnabled),
      aiVerified: false,
      aiVerificationScore: clampInteger(quizData.aiVerificationScore, 0, 100, 90),
      aiVerificationSummary: quizData.aiVerificationSummary
        ? sanitizeString(quizData.aiVerificationSummary, 600)
        : null,
      tags: Array.isArray(quizData.tags)
        ? quizData.tags.slice(0, 30).map((t: unknown) => sanitizeString(t, 60)).filter(Boolean)
        : [],
      pedagogicalTopic: quizData.pedagogicalTopic ? sanitizeString(quizData.pedagogicalTopic, 160) : null,
      pedagogicalSubtopic: quizData.pedagogicalSubtopic
        ? sanitizeString(quizData.pedagogicalSubtopic, 160)
        : null,
      sourceText: quizData.sourceText ? sanitizeString(quizData.sourceText, 40_000) : null,
      likesCount: 0,
      commentsCount: 0,
      savesCount: 0,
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
    try {
      const isLiked = await dbRepo.toggleQuizLike(req.params.id, req.user!.uid);
      res.json({ success: true, isLiked });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden')) throw new ForbiddenError(err.message);
      if (err instanceof Error && err.message.startsWith('Not found')) throw new NotFoundError(err.message);
      throw err;
    }
  })
);

dbRoutes.post(
  '/db/quizzes/:id/save',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid quiz identifier.');
    try {
      const quizTitle = req.body?.quizTitle ? sanitizeString(req.body.quizTitle, 300) : undefined;
      const isSaved = await dbRepo.toggleQuizSave(req.params.id, req.user!.uid, quizTitle);
      res.json({ success: true, isSaved });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden')) throw new ForbiddenError(err.message);
      if (err instanceof Error && err.message.startsWith('Not found')) throw new NotFoundError(err.message);
      throw err;
    }
  })
);

dbRoutes.get(
  '/db/quizzes/:id/comments',
  optionalAuth,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    if (!isValidEntityId(req.params.id)) throw new ValidationError('Invalid quiz identifier.');
    const quiz = await dbRepo.getQuizById(req.params.id);
    if (!quiz) throw new NotFoundError('Quiz not found.');
    if (!quiz.isPublic && quiz.creatorUid !== req.user?.uid) {
      throw new ForbiddenError('Comments on private quizzes are restricted.');
    }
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
    try {
      const comment = await dbRepo.addQuizComment({
        id: commentId,
        quizId: req.params.id,
        authorId: req.user!.uid,
        authorName: sanitizeString(authorName || req.user?.name, 120, 'Scholar'),
        authorRole: sanitizeString(authorRole, 40, 'Student'),
        authorPhotoURL: typeof authorPhotoURL === 'string' ? authorPhotoURL.slice(0, 1000) : req.user?.picture || null,
        content: cleanContent,
      });
      res.json({ success: true, comment });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden')) throw new ForbiddenError(err.message);
      if (err instanceof Error && err.message.startsWith('Not found')) throw new NotFoundError(err.message);
      throw err;
    }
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
    const total = clampInteger(record.total, 1, 500, 1);
    const score = clampInteger(record.score, 0, total, 0);
    try {
      const saved = await dbRepo.saveQuizHistory({
        id: historyId,
        userId: req.user!.uid,
        quizId: record.quizId ? sanitizeString(record.quizId, 128) : null,
        quizTitle: sanitizeString(record.quizTitle, 300, 'Quiz Assessment'),
        subject: record.subject ? sanitizeString(record.subject, 100) : null,
        topic: record.topic ? sanitizeString(record.topic, 160) : null,
        mode: sanitizeString(record.mode, 40, 'normal'),
        status: sanitizeString(record.status, 40, 'completed'),
        score,
        total,
        percentage: clampInteger(record.percentage, 0, 100, Math.round((score / total) * 100)),
        xpEarned: clampInteger(record.xpEarned, 0, 5000, 0),
        gemsEarned: clampInteger(record.gemsEarned, 0, 1000, 0),
        timeSpentSeconds: clampInteger(record.timeSpentSeconds, 0, 86_400, 0),
        avgResponseTimeMs:
          typeof record.avgResponseTimeMs === 'number'
            ? clampInteger(record.avgResponseTimeMs, 0, 600_000, 0)
            : null,
        maxConsecutiveCorrect: clampInteger(record.maxConsecutiveCorrect, 0, 500, 0),
        difficulty: record.difficulty ? sanitizeString(record.difficulty, 40) : null,
        persona: record.persona ? sanitizeString(record.persona, 40) : null,
        questions: Array.isArray(record.questions) ? record.questions.slice(0, 200) : null,
        answers: Array.isArray(record.answers) || (record.answers && typeof record.answers === 'object')
          ? record.answers
          : null,
        flaggedQuestionIds: Array.isArray(record.flaggedQuestionIds)
          ? record.flaggedQuestionIds.filter((n: unknown): n is number => typeof n === 'number').slice(0, 200)
          : null,
      });
      res.json({ success: true, record: saved });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden')) {
        throw new ForbiddenError(err.message);
      }
      throw err;
    }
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
    try {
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
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Forbidden')) {
        throw new ForbiddenError(err.message);
      }
      throw err;
    }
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
