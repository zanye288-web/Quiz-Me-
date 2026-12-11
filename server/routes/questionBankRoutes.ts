import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, AuthRequest } from '../../src/middleware/auth.ts';
import { isDatabaseConfigured } from '../../src/db/index.ts';
import { clampInteger, sanitizeString } from '../securityMiddleware';
import { asyncHandler, DatabaseUnavailableError, NotFoundError, ValidationError } from '../utils/errors';
import { Permissions, requirePermissionMiddleware } from '../infra/permissions';
import * as qbService from '../services/QuestionBankService';
import type {
  QuestionBankFormatType,
  QuestionBankStatus,
  QuestionVariationRequest,
  QuestionVariationType,
} from '../../src/types/questionBank';
import type { DifficultyType } from '../../src/types/quiz';

export const questionBankRoutes = Router();

function ensureDbReady(_req: Request, _res: Response, next: NextFunction): void {
  if (!isDatabaseConfigured()) {
    next(new DatabaseUnavailableError());
    return;
  }
  next();
}

// Strict Phase 1 RBAC Lock: Question Bank NEVER permits X-QuizMe-Preview: guest mutations or access
questionBankRoutes.use('/question-bank', requireAuth, ensureDbReady);

// Enforce granular write/admin permissions for mutating & admin endpoints
const requireQbManager = requirePermissionMiddleware(Permissions.CAN_MANAGE_QUESTIONS);
const requireBackupExecutor = requirePermissionMiddleware(Permissions.CAN_EXECUTE_BACKUPS);

questionBankRoutes.post('/question-bank/questions', requireQbManager);
questionBankRoutes.post('/question-bank/questions/bulk', requireQbManager);
questionBankRoutes.post('/question-bank/questions/bulk-action', requireQbManager);
questionBankRoutes.patch('/question-bank/questions/:id', requireQbManager);
questionBankRoutes.post('/question-bank/questions/:id/restore/:versionId', requireQbManager);
questionBankRoutes.delete('/question-bank/questions/:id', requireQbManager);
questionBankRoutes.post('/question-bank/questions/:id/transform', requireQbManager);
questionBankRoutes.post('/question-bank/questions/:id/validate', requireQbManager);
questionBankRoutes.post('/question-bank/generate-continuous', requireQbManager);
questionBankRoutes.put('/question-bank/settings', requireQbManager);
questionBankRoutes.get('/question-bank/backup', requireBackupExecutor);
questionBankRoutes.post('/question-bank/restore-backup', requireBackupExecutor);

function getActor(req: AuthRequest): string {
  return req.user?.email || req.user?.uid || 'authenticated_user';
}

// 1. Admin Dashboard Analytics Summary & Coverage Gaps
questionBankRoutes.get(
  '/question-bank/summary',
  asyncHandler(async (req: Request, res: Response) => {
    const force = req.query.refresh === '1';
    const summary = await qbService.getQuestionBankAnalyticsSummary(force);
    res.json({ success: true, summary });
  })
);

// 2. Paginated Searchable Question Repository
questionBankRoutes.get(
  '/question-bank/questions',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await qbService.listQuestionBankItems({
      search: req.query.search ? sanitizeString(req.query.search, 120) : undefined,
      subject: req.query.subject ? sanitizeString(req.query.subject, 80) : undefined,
      topic: req.query.topic ? sanitizeString(req.query.topic, 120) : undefined,
      difficulty: req.query.difficulty ? sanitizeString(req.query.difficulty, 40) : undefined,
      status: req.query.status ? sanitizeString(req.query.status, 40) : undefined,
      questionType: req.query.questionType ? sanitizeString(req.query.questionType, 40) : undefined,
      variationType: req.query.variationType ? sanitizeString(req.query.variationType, 40) : undefined,
      sortBy: ['recent', 'most_used', 'least_used', 'validation_score'].includes(String(req.query.sortBy))
        ? (String(req.query.sortBy) as any)
        : 'recent',
      limit: clampInteger(req.query.limit, 1, 100, 20),
      offset: clampInteger(req.query.offset, 0, 50_000, 0),
    });
    res.json({ success: true, ...result });
  })
);

// 3. Question Ancestry Tree & Full Version History
questionBankRoutes.get(
  '/question-bank/questions/:id/tree',
  asyncHandler(async (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 128);
    if (!id) throw new ValidationError('Invalid question ID.');
    const tree = await qbService.getQuestionTreeAndHistory(id);
    if (!tree) throw new NotFoundError('Question not found.');
    res.json({ success: true, ...tree });
  })
);

// 4. Create Manual Question or Manual Variation
questionBankRoutes.post(
  '/question-bank/questions',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const question = sanitizeString(body.question, 2000);
    const correctAnswer = sanitizeString(body.correctAnswer, 800);
    const explanation = sanitizeString(body.explanation, 3000);
    if (!question || !correctAnswer) {
      throw new ValidationError('Question stem and correctAnswer are required.');
    }

    const created = await qbService.createQuestionBankItem(
      {
        question,
        questionType: sanitizeString(body.questionType, 40, 'multiple_choice') as QuestionBankFormatType,
        options: Array.isArray(body.options)
          ? body.options.slice(0, 8).map((o: unknown) => sanitizeString(o, 400)).filter(Boolean)
          : null,
        correctAnswer,
        explanation: explanation || 'Verified answer explanation provided by administrator.',
        subject: sanitizeString(body.subject, 80, 'General'),
        topic: sanitizeString(body.topic, 120, 'Core Concepts'),
        subtopic: body.subtopic ? sanitizeString(body.subtopic, 120) : null,
        category: sanitizeString(body.category, 60, 'STEM'),
        collectionName: sanitizeString(body.collectionName, 120, 'Standard Curriculum'),
        difficulty: sanitizeString(body.difficulty, 40, 'Intermediate') as DifficultyType,
        cognitiveLevel: sanitizeString(body.cognitiveLevel, 40, 'Understand'),
        variationType: body.parentQuestionId
          ? ('manual_variation' as QuestionVariationType)
          : ('original' as QuestionVariationType),
        parentQuestionId: body.parentQuestionId ? sanitizeString(body.parentQuestionId, 128) : null,
        learningObjectives: Array.isArray(body.learningObjectives)
          ? body.learningObjectives.slice(0, 10).map((s: unknown) => sanitizeString(s, 200)).filter(Boolean)
          : [],
        conceptsTested: Array.isArray(body.conceptsTested)
          ? body.conceptsTested.slice(0, 10).map((s: unknown) => sanitizeString(s, 120)).filter(Boolean)
          : [],
        sourceReference: sanitizeString(body.sourceReference, 200, 'Administrator Manual Entry'),
        curriculumReference: body.curriculumReference ? sanitizeString(body.curriculumReference, 160) : null,
        hint: body.hint ? sanitizeString(body.hint, 400) : null,
        status: ['verified', 'pending_review', 'flagged', 'rejected', 'archived'].includes(body.status)
          ? (body.status as QuestionBankStatus)
          : 'verified',
        isAiGenerated: false,
        createdBy: getActor(req),
      },
      body.runValidation !== false
    );

    res.status(201).json({ success: true, item: created });
  })
);

// 5. Update Question (Appends Immutable Version Snapshot)
questionBankRoutes.patch(
  '/question-bank/questions/:id',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = sanitizeString(req.params.id, 128);
    if (!id) throw new ValidationError('Invalid question ID.');
    const body = req.body || {};

    const updated = await qbService.updateQuestionBankItem(
      id,
      {
        question: body.question !== undefined ? sanitizeString(body.question, 2000) : undefined,
        questionType: body.questionType ? (sanitizeString(body.questionType, 40) as QuestionBankFormatType) : undefined,
        options: Array.isArray(body.options)
          ? body.options.slice(0, 8).map((o: unknown) => sanitizeString(o, 400)).filter(Boolean)
          : body.options === null
          ? null
          : undefined,
        correctAnswer: body.correctAnswer !== undefined ? sanitizeString(body.correctAnswer, 800) : undefined,
        explanation: body.explanation !== undefined ? sanitizeString(body.explanation, 3000) : undefined,
        subject: body.subject !== undefined ? sanitizeString(body.subject, 80) : undefined,
        topic: body.topic !== undefined ? sanitizeString(body.topic, 120) : undefined,
        subtopic: body.subtopic !== undefined ? sanitizeString(body.subtopic, 120) : undefined,
        category: body.category !== undefined ? sanitizeString(body.category, 60) : undefined,
        difficulty: body.difficulty !== undefined ? (sanitizeString(body.difficulty, 40) as DifficultyType) : undefined,
        cognitiveLevel: body.cognitiveLevel !== undefined ? sanitizeString(body.cognitiveLevel, 40) : undefined,
        hint: body.hint !== undefined ? sanitizeString(body.hint, 400) : undefined,
        status: ['verified', 'pending_review', 'flagged', 'rejected', 'archived'].includes(body.status)
          ? (body.status as QuestionBankStatus)
          : undefined,
      },
      getActor(req),
      sanitizeString(body.changeSummary, 200, 'Administrator edit')
    );

    if (!updated) throw new NotFoundError('Question not found.');
    res.json({ success: true, item: updated });
  })
);

// 6. Restore Historical Question Version
questionBankRoutes.post(
  '/question-bank/questions/:id/restore/:versionId',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = sanitizeString(req.params.id, 128);
    const versionId = sanitizeString(req.params.versionId, 128);
    if (!id || !versionId) throw new ValidationError('Invalid question or version ID.');
    const restored = await qbService.restoreQuestionVersion(id, versionId, getActor(req));
    if (!restored) throw new NotFoundError('Question or version snapshot not found.');
    res.json({ success: true, item: restored });
  })
);

// 7. Bulk Administrator Actions (Approve, Reject, Validate, Archive, Restore, Delete)
questionBankRoutes.post(
  '/question-bank/questions/bulk-action',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { ids, action } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new ValidationError('Select at least one question ID.');
    }
    const validActions = ['approve', 'reject', 'archive', 'restore', 'delete', 'validate'];
    if (!validActions.includes(action)) {
      throw new ValidationError('Invalid bulk action.');
    }
    const result = await qbService.executeBulkQuestionAction(
      ids.map((i: unknown) => sanitizeString(i, 128)).filter(Boolean),
      action,
      getActor(req)
    );
    res.json({ success: true, ...result });
  })
);

// 8. AI Variation Engine (Reword, Format Change, Difficulty Adaptation, Option Refresh)
questionBankRoutes.post(
  '/question-bank/questions/:id/transform',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = sanitizeString(req.params.id, 128);
    if (!id) throw new ValidationError('Invalid parent question ID.');
    const body = req.body || {};
    const cat = body.transformationCategory;
    if (!['rewording', 'format', 'difficulty', 'options'].includes(cat)) {
      throw new ValidationError('Invalid transformationCategory.');
    }

    const reqPayload: QuestionVariationRequest = {
      transformationCategory: cat,
      targetFormat: body.targetFormat ? (sanitizeString(body.targetFormat, 40) as QuestionBankFormatType) : undefined,
      targetDifficulty: body.targetDifficulty
        ? (sanitizeString(body.targetDifficulty, 40) as QuestionVariationRequest['targetDifficulty'])
        : undefined,
      rewordStyle: body.rewordStyle
        ? (sanitizeString(body.rewordStyle, 40) as QuestionVariationRequest['rewordStyle'])
        : undefined,
      customContext: body.customContext ? sanitizeString(body.customContext, 400) : undefined,
    };

    try {
      const variation = await qbService.transformQuestionVariationAI(id, reqPayload, getActor(req));
      res.status(201).json({ success: true, item: variation });
    } catch (err) {
      if (err instanceof Error && err.message.includes('not found')) {
        throw new NotFoundError(err.message);
      }
      throw new ValidationError(err instanceof Error ? err.message : 'Unable to generate variation.');
    }
  })
);

// 9. Independent Validation Trigger
questionBankRoutes.post(
  '/question-bank/questions/:id/validate',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const id = sanitizeString(req.params.id, 128);
    if (!id) throw new ValidationError('Invalid question ID.');
    const updated = await qbService.revalidateQuestionById(id, getActor(req));
    if (!updated) throw new NotFoundError('Question not found.');
    res.json({ success: true, item: updated });
  })
);

// 10. Enqueue Continuous Background AI Generation / Gap Filling / Batch Validation Job
questionBankRoutes.post(
  '/question-bank/generate-continuous',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const jobType = ['batch_generate', 'fill_gaps', 'batch_validate'].includes(body.jobType)
      ? body.jobType
      : 'batch_generate';
    const job = await qbService.enqueueBackgroundGenerationJob({
      jobType,
      subject: body.subject ? sanitizeString(body.subject, 80) : undefined,
      topic: body.topic ? sanitizeString(body.topic, 120) : undefined,
      difficulty: body.difficulty ? (sanitizeString(body.difficulty, 40) as DifficultyType) : 'Intermediate',
      requestedCount: clampInteger(body.requestedCount, 1, 20, 5),
      curriculumReference: body.curriculumReference ? sanitizeString(body.curriculumReference, 160) : undefined,
      createdBy: getActor(req),
    });
    res.status(202).json({ success: true, job });
  })
);

// 11. List Background Queue Jobs
questionBankRoutes.get(
  '/question-bank/jobs',
  asyncHandler(async (req: Request, res: Response) => {
    const limit = clampInteger(req.query.limit, 1, 50, 20);
    const jobs = await qbService.listQuestionBankJobs(limit);
    res.json({ success: true, jobs });
  })
);

// 12. Intelligent Quiz Rotation Assembly Endpoint
questionBankRoutes.post(
  '/question-bank/assemble-quiz',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const userId = req.user!.uid;
    const result = await qbService.assembleIntelligentQuizFromBank({
      userId,
      subject: body.subject ? sanitizeString(body.subject, 80) : undefined,
      topic: body.topic ? sanitizeString(body.topic, 120) : undefined,
      difficulty: body.difficulty ? (sanitizeString(body.difficulty, 40) as DifficultyType) : 'Mixed',
      questionCount: clampInteger(body.questionCount, 1, 50, 8),
      preferredFormats: Array.isArray(body.preferredFormats)
        ? body.preferredFormats.slice(0, 6).map((f: unknown) => sanitizeString(f, 40) as QuestionBankFormatType)
        : undefined,
      persona: body.persona === 'Teacher' ? 'Teacher' : 'Student',
      progressDifficulty: body.progressDifficulty !== false,
      recentQuestionIds: Array.isArray(body.recentQuestionIds)
        ? body.recentQuestionIds.slice(0, 50).map((id: unknown) => sanitizeString(id, 128))
        : [],
      allowAiTopUp: body.allowAiTopUp !== false,
    });
    res.json({ success: true, ...result });
  })
);

// 13. Record Student Answer Exposure for Spaced Repetition
questionBankRoutes.post(
  '/question-bank/exposure',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const userId = req.user!.uid;
    const outcomes = Array.isArray(body.outcomes)
      ? body.outcomes.slice(0, 100).map((o: any) => ({
          questionId: sanitizeString(o?.questionId, 128),
          isCorrect: Boolean(o?.isCorrect),
          subject: o?.subject ? sanitizeString(o.subject, 80) : undefined,
          topic: o?.topic ? sanitizeString(o.topic, 120) : undefined,
        }))
      : [];

    const result = await qbService.recordQuizExposureOutcomes({
      userId,
      quizId: body.quizId ? sanitizeString(body.quizId, 128) : undefined,
      outcomes,
    });
    res.json({ success: true, ...result });
  })
);

// 14. Admin Settings & Rotation Configuration
questionBankRoutes.get(
  '/question-bank/settings',
  asyncHandler(async (_req: Request, res: Response) => {
    const settings = await qbService.getQuestionBankSettings();
    res.json({ success: true, settings });
  })
);

questionBankRoutes.put(
  '/question-bank/settings',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const settings = await qbService.updateQuestionBankSettings(req.body || {}, getActor(req));
    res.json({ success: true, settings });
  })
);

// 15. Backup & Recovery
questionBankRoutes.get(
  '/question-bank/backup',
  asyncHandler(async (_req: Request, res: Response) => {
    const backup = await qbService.exportQuestionBankBackup();
    res.json({ success: true, backup });
  })
);

questionBankRoutes.post(
  '/question-bank/restore-backup',
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const result = await qbService.restoreQuestionBankBackup(req.body || {}, getActor(req));
    res.json({ success: true, ...result });
  })
);
