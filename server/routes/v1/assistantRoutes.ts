// ============================================================================
// PHASE 4 — VERSIONED AI LEARNING ASSISTANT API ROUTES
// Mounted on /api/v1/assistant/* and /api/assistant/* in server/apiRouter.ts.
// All endpoints enforce auth/guest middleware, rate/quota limits, and Zod
// input validation while blocking private/unapproved material leakage.
// ============================================================================

import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuthOrGuestPreview, type AuthRequest } from '../../../src/middleware/auth.ts';
import { asyncHandler, ValidationError } from '../../utils/errors';
import {
  aiDailyUserBudgetMiddleware,
  getTrustedClientKey,
  searchRateLimiter,
  sanitizeString,
  validateUploadedFiles,
} from '../../securityMiddleware';
import { aiProviderRegistry } from '../../services/ai/providerLayer';
import {
  listSafetyCorrectionReports,
  listServerMisconceptions,
  runAnalogyGenerator,
  runConceptRelationshipDiscovery,
  runConceptSimplifier,
  runDebateTurn,
  runDiagramInterpreter,
  runDynamicScenarioGenerator,
  runExplainMyAnswer,
  runLearningConversationTurn,
  runLearningSimulationStep,
  runProgressRecommendations,
  runReadingAssistant,
  runSocraticTutor,
  runWorkedExample,
  submitSafetyCorrectionReport,
  upsertServerMisconception,
} from '../../services/ai/learningAssistantEngine';
import { synthesizeGoogleCloudSpeech } from '../../ttsService';
import type { ApprovedMaterialSource } from '../../../src/types/aiAssistant';

export const assistantRoutes = Router();

const approvedSourceSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(250),
  subject: z.string().max(120).optional().default('General'),
  type: z.string().max(60).optional().default('note'),
  contentMarkdown: z.string().max(25_000),
  summary: z.string().max(2_000).optional(),
  sourceTitle: z.string().max(250).optional(),
  sourceUrl: z.string().max(500).optional(),
  ownerId: z.string().max(140).optional(),
  isApprovedForAI: z.boolean(),
  isPrivate: z.boolean().default(false),
  sections: z
    .array(z.object({ id: z.string().max(80), title: z.string().max(160) }))
    .max(40)
    .optional(),
});

const baseContextSchema = z.object({
  modelProfileId: z.string().max(80).optional(),
  subject: z.string().max(120).optional(),
  academicLevel: z.string().max(80).optional(),
  approvedSources: z.array(approvedSourceSchema).max(12).optional().default([]),
  explicitApprovedIds: z.array(z.string().max(120)).max(12).optional(),
});

function buildAssistantContext(req: AuthRequest, parsedCtx: z.infer<typeof baseContextSchema>) {
  const userKey = getTrustedClientKey(req);
  const callerUid = req.user?.uid;
  return {
    userKey,
    callerUid,
    modelProfileId: parsedCtx.modelProfileId,
    subject: parsedCtx.subject ? sanitizeString(parsedCtx.subject, 120) : undefined,
    academicLevel: parsedCtx.academicLevel ? sanitizeString(parsedCtx.academicLevel, 80) : undefined,
    approvedSources: parsedCtx.approvedSources as ApprovedMaterialSource[],
    explicitApprovedIds: parsedCtx.explicitApprovedIds,
  };
}

// 1. Configurable Provider Profiles & User Daily Quota Snapshot (Zero secrets exposed)
assistantRoutes.get(
  '/assistant/providers',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userKey = getTrustedClientKey(req);
    const activeProfileId =
      typeof req.query.profileId === 'string' ? req.query.profileId : 'balanced_tutor';
    const profile = aiProviderRegistry.resolveProfile(activeProfileId);
    const quota = aiProviderRegistry.quotaTracker.getStatus(userKey, {
      dailyRequestCap: profile.dailyRequestCap,
      dailyTokenCap: profile.dailyTokenCap,
    });

    res.json({
      success: true,
      profiles: aiProviderRegistry.listProfiles(),
      activeProfileId: profile.id,
      quota,
    });
  })
);

// 2. Unified Interaction Endpoint for Core Modes
const interactSchema = baseContextSchema.extend({
  mode: z.enum([
    'socratic_tutor',
    'concept_simplifier',
    'analogy_generator',
    'worked_examples',
    'explain_my_answer',
    'reading_assistant',
    'concept_relationships',
    'dynamic_scenarios',
    'progress_recommendations',
  ]),
  payload: z.record(z.string(), z.unknown()).default({}),
});

assistantRoutes.post(
  '/assistant/interact',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = interactSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid AI assistant request payload.', parsed.error.flatten());
    }

    const ctx = buildAssistantContext(req, parsed.data);
    const p = parsed.data.payload;

    try {
      switch (parsed.data.mode) {
        case 'socratic_tutor': {
          const question = sanitizeString(p.question, 2_000);
          if (!question) throw new ValidationError('A question or concept prompt is required.');
          const out = await runSocraticTutor(ctx, {
            question,
            learnerAttempt: p.learnerAttempt ? sanitizeString(p.learnerAttempt, 2_000) : undefined,
            hintStage: typeof p.hintStage === 'number' ? p.hintStage : 1,
            guidedPractice: p.guidedPractice !== false,
          });
          return res.json({ success: true, ...out });
        }
        case 'concept_simplifier': {
          const concept = sanitizeString(p.concept, 500);
          if (!concept) throw new ValidationError('Concept name or topic is required.');
          const validLevels = ['eli5', 'foundation', 'standard', 'advanced', 'research'] as const;
          const level = validLevels.includes(p.level as any)
            ? (p.level as (typeof validLevels)[number])
            : 'foundation';
          const out = await runConceptSimplifier(ctx, { concept, level });
          return res.json({ success: true, ...out });
        }
        case 'analogy_generator': {
          const concept = sanitizeString(p.concept, 500);
          if (!concept) throw new ValidationError('Concept name is required for analogy generation.');
          const out = await runAnalogyGenerator(ctx, {
            concept,
            targetDomain: p.targetDomain ? sanitizeString(p.targetDomain, 200) : undefined,
          });
          return res.json({ success: true, ...out });
        }
        case 'worked_examples': {
          const problemStatement = sanitizeString(p.problemStatement, 2_500);
          if (!problemStatement) throw new ValidationError('Problem statement is required.');
          const out = await runWorkedExample(ctx, {
            problemStatement,
            precomputedSteps: Array.isArray(p.precomputedSteps)
              ? (p.precomputedSteps as any).slice(0, 12)
              : undefined,
          });
          return res.json({ success: true, ...out });
        }
        case 'explain_my_answer': {
          const questionText = sanitizeString(p.questionText, 2_000);
          const learnerAnswer = sanitizeString(p.learnerAnswer, 2_000);
          if (!questionText || !learnerAnswer) {
            throw new ValidationError('Both questionText and learnerAnswer are required.');
          }
          const out = await runExplainMyAnswer(ctx, {
            questionText,
            learnerAnswer,
            learnerReasoning: p.learnerReasoning ? sanitizeString(p.learnerReasoning, 2_000) : undefined,
            expectedAnswer: p.expectedAnswer ? sanitizeString(p.expectedAnswer, 1_000) : undefined,
          });
          return res.json({ success: true, ...out });
        }
        case 'reading_assistant': {
          const materialId = sanitizeString(p.materialId, 120);
          const question = sanitizeString(p.question, 1_500);
          if (!materialId || !question) {
            throw new ValidationError('Both materialId and reading question are required.');
          }
          const out = await runReadingAssistant(ctx, {
            materialId,
            selectedExcerpt: p.selectedExcerpt ? sanitizeString(p.selectedExcerpt, 2_000) : undefined,
            question,
          });
          return res.json({ success: true, ...out });
        }
        case 'concept_relationships': {
          const focalConcept = sanitizeString(p.focalConcept, 400);
          if (!focalConcept) throw new ValidationError('focalConcept is required.');
          const out = await runConceptRelationshipDiscovery(ctx, { focalConcept });
          return res.json({ success: true, ...out });
        }
        case 'dynamic_scenarios': {
          const topic = sanitizeString(p.topic, 400);
          if (!topic) throw new ValidationError('topic is required.');
          const out = await runDynamicScenarioGenerator(ctx, {
            topic,
            setting: p.setting ? sanitizeString(p.setting, 300) : undefined,
          });
          return res.json({ success: true, ...out });
        }
        case 'progress_recommendations': {
          const accuracyPercent =
            typeof p.accuracyPercent === 'number'
              ? Math.max(0, Math.min(100, p.accuracyPercent))
              : 70;
          const weakTopics = Array.isArray(p.weakTopics)
            ? p.weakTopics.slice(0, 12).map((t) => sanitizeString(t, 120)).filter(Boolean)
            : [];
          const recentMisconceptions = Array.isArray(p.recentMisconceptions)
            ? p.recentMisconceptions.slice(0, 10).map((m) => sanitizeString(m, 200)).filter(Boolean)
            : [];
          const out = await runProgressRecommendations(ctx, {
            accuracyPercent,
            weakTopics,
            recentMisconceptions,
          });
          return res.json({ success: true, ...out });
        }
      }
    } catch (err: unknown) {
      if (err instanceof ValidationError) throw err;
      const msg = err instanceof Error ? err.message : 'Assistant request failed.';
      if (msg.toLowerCase().includes('quota reached')) {
        return res.status(429).json({ success: false, code: 'QUOTA_EXCEEDED', error: msg });
      }
      throw err;
    }
  })
);

// 3. Multi-Turn Contextual Learning Conversation
const conversationSchema = baseContextSchema.extend({
  message: z.string().min(1).max(3_000),
  topicFocus: z.string().max(200).optional(),
  history: z
    .array(
      z.object({
        id: z.string().max(80),
        sender: z.enum(['learner', 'assistant']),
        text: z.string().max(4_000),
        timestamp: z.string().max(60),
      })
    )
    .max(30)
    .optional()
    .default([]),
});

assistantRoutes.post(
  '/assistant/conversation',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = conversationSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid conversation turn payload.', parsed.error.flatten());
    }
    const ctx = buildAssistantContext(req, parsed.data);
    const out = await runLearningConversationTurn(ctx, {
      message: parsed.data.message,
      history: parsed.data.history,
      topicFocus: parsed.data.topicFocus,
    });
    res.json({ success: true, ...out });
  })
);

// 4. Multimodal Diagram Interpreter (Image Upload or Workspace Structure)
const diagramSchema = baseContextSchema.extend({
  title: z.string().max(200).optional(),
  learnerPrompt: z.string().max(1_500).optional(),
  diagramSummaryText: z.string().max(12_000).optional(),
  imageBase64: z.string().max(12_000_000).optional(),
  imageMimeType: z.string().max(80).optional(),
});

assistantRoutes.post(
  '/assistant/diagram-interpret',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = diagramSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid diagram interpretation payload.', parsed.error.flatten());
    }

    let safeBase64: string | undefined;
    let safeMime: string | undefined;

    if (parsed.data.imageBase64) {
      const validated = validateUploadedFiles([
        {
          name: parsed.data.title || 'study_diagram.png',
          mimeType: parsed.data.imageMimeType || 'image/png',
          base64Data: parsed.data.imageBase64,
        },
      ]);
      if (validated.length === 0 || !validated[0].mimeType.startsWith('image/')) {
        throw new ValidationError('Diagram image must be PNG, JPEG, WEBP, or GIF.');
      }
      safeBase64 = validated[0].base64Data;
      safeMime = validated[0].mimeType;
    }

    if (!safeBase64 && !parsed.data.diagramSummaryText) {
      throw new ValidationError('Provide either a diagram image or diagram elements description.');
    }

    const ctx = buildAssistantContext(req, parsed.data);
    const out = await runDiagramInterpreter(ctx, {
      title: parsed.data.title,
      learnerPrompt: parsed.data.learnerPrompt,
      diagramSummaryText: parsed.data.diagramSummaryText,
      imageBase64: safeBase64,
      imageMimeType: safeMime,
    });
    res.json({ success: true, ...out });
  })
);

// 5. Learning Simulation Turn
const simulationSchema = baseContextSchema.extend({
  scenarioTheme: z.string().min(1).max(300),
  chosenOptionId: z.string().max(80).optional(),
  customAction: z.string().max(600).optional(),
  currentState: z.any().optional(),
});

assistantRoutes.post(
  '/assistant/simulation',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = simulationSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid simulation turn payload.', parsed.error.flatten());
    }
    const ctx = buildAssistantContext(req, parsed.data);
    const out = await runLearningSimulationStep(ctx, {
      scenarioTheme: parsed.data.scenarioTheme,
      chosenOptionId: parsed.data.chosenOptionId,
      customAction: parsed.data.customAction,
      currentState: parsed.data.currentState,
    });
    res.json({ success: true, ...out });
  })
);

// 6. Debate Practice Turn
const debateSchema = baseContextSchema.extend({
  motion: z.string().min(3).max(500),
  learnerStance: z.enum(['pro', 'con']),
  learnerArgument: z.string().min(3).max(3_000),
  currentSession: z.any().optional(),
});

assistantRoutes.post(
  '/assistant/debate',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = debateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid debate practice payload.', parsed.error.flatten());
    }
    const ctx = buildAssistantContext(req, parsed.data);
    const out = await runDebateTurn(ctx, {
      motion: parsed.data.motion,
      learnerStance: parsed.data.learnerStance,
      learnerArgument: parsed.data.learnerArgument,
      currentSession: parsed.data.currentSession,
    });
    res.json({ success: true, ...out });
  })
);

// 7. Study Companion Voice Turn (Conversational Turn + Optional Server Speech Synthesis)
const voiceTurnSchema = baseContextSchema.extend({
  spokenTranscript: z.string().min(1).max(2_500),
  history: z
    .array(
      z.object({
        id: z.string().max(80),
        sender: z.enum(['learner', 'assistant']),
        text: z.string().max(2_000),
        timestamp: z.string().max(60),
      })
    )
    .max(20)
    .optional()
    .default([]),
  synthesizeAudio: z.boolean().optional().default(false),
  voiceName: z.string().max(60).optional(),
});

assistantRoutes.post(
  '/assistant/voice-turn',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = voiceTurnSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid voice companion payload.', parsed.error.flatten());
    }
    const ctx = buildAssistantContext(req, parsed.data);
    const convo = await runLearningConversationTurn(ctx, {
      message: `${parsed.data.spokenTranscript} (Keep response concise and natural for spoken audio.)`,
      history: parsed.data.history,
      topicFocus: 'Voice Study Companion',
    });

    let speechAudio: { audioBase64?: string; mimeType?: string; fallbackToBrowser?: boolean } | null =
      null;
    if (parsed.data.synthesizeAudio) {
      try {
        const tts = await synthesizeGoogleCloudSpeech({
          text: convo.result.reply.slice(0, 1_600),
          profile: 'tutor',
          preferredEngine: 'auto',
          geminiVoice: parsed.data.voiceName || 'Kore',
        });
        speechAudio = {
          audioBase64: tts.audioBase64,
          mimeType: tts.contentType,
          fallbackToBrowser: tts.fallbackToBrowser,
        };
      } catch {
        speechAudio = { fallbackToBrowser: true };
      }
    }

    res.json({
      success: true,
      reply: convo.result.reply,
      suggestedFollowUps: convo.result.suggestedFollowUps,
      speechAudio,
      grounding: convo.grounding,
    });
  })
);

// 8. Misconception Library & Safety Correction Reporting
assistantRoutes.get(
  '/assistant/misconceptions',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const userKey = getTrustedClientKey(req);
    res.json({
      success: true,
      misconceptions: listServerMisconceptions(userKey),
      safetyReports: listSafetyCorrectionReports(userKey),
    });
  })
);

const upsertMisconceptionSchema = z.object({
  concept: z.string().min(1).max(200),
  subject: z.string().max(120).optional().default('General'),
  misconception: z.string().min(2).max(600),
  whyLearnersThinkThis: z.string().max(600).optional().default('Common conceptual confusion.'),
  correctMentalModel: z.string().min(2).max(800),
  diagnosticQuestion: z.string().max(600).optional().default('Explain why this mental model holds.'),
  correctionTip: z.string().max(600).optional().default('Verify assumptions step by step.'),
  sourceMaterialId: z.string().max(120).optional(),
  sourceType: z.enum(['quiz_mistake', 'ai_diagnosed', 'learner_reported']).optional().default('ai_diagnosed'),
});

assistantRoutes.post(
  '/assistant/misconceptions',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = upsertMisconceptionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid misconception payload.', parsed.error.flatten());
    }
    const userKey = getTrustedClientKey(req);
    const saved = upsertServerMisconception(userKey, parsed.data);
    res.json({ success: true, misconception: saved });
  })
);

const safetyReportSchema = z.object({
  featureMode: z.enum([
    'socratic_tutor',
    'concept_simplifier',
    'analogy_generator',
    'worked_examples',
    'misconception_library',
    'learning_conversation',
    'explain_my_answer',
    'reading_assistant',
    'diagram_interpreter',
    'voice_companion',
    'learning_simulation',
    'debate_practice',
    'concept_relationships',
    'dynamic_scenarios',
    'progress_recommendations',
  ]),
  reportedClaim: z.string().min(3).max(1_000),
  correctionSuggestion: z.string().min(3).max(1_000),
  category: z.enum([
    'factual_error',
    'citation_mismatch',
    'math_error',
    'scope_boundary',
    'safety_concern',
  ]),
  providerUsed: z.string().max(80).optional(),
  subject: z.string().max(120).optional(),
  concept: z.string().max(200).optional(),
});

assistantRoutes.post(
  '/assistant/safety-report',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = safetyReportSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid safety correction report.', parsed.error.flatten());
    }
    const userKey = getTrustedClientKey(req);
    const out = submitSafetyCorrectionReport(userKey, parsed.data);
    res.json({ success: true, ...out });
  })
);
