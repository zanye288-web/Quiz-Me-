// ============================================================================
// PHASE 5 — VERSIONED DEEP LEARNING & INTERACTIVE CONTENT API ROUTES
// Mounted on /api/v1/deep-learning/* and /api/deep-learning/* in server/apiRouter.ts.
// Enforces auth/guest middleware, Zod validation, and deterministic scientific
// rule evaluation.
// ============================================================================

import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuthOrGuestPreview, type AuthRequest } from '../../../src/middleware/auth.ts';
import { asyncHandler, ValidationError } from '../../utils/errors';
import {
  DEEP_LEARNING_DEVICE_MATRIX,
  analyzeAndSampleFormula,
  evaluateBohrDissociation,
  evaluateCircuitNetwork,
  evaluatePendulumTrial,
  evaluatePronunciationAttempt,
  evaluateTitrationState,
  formatCitation,
  searchTranscriptCues,
  SAMPLE_VIDEO_TRANSCRIPT,
} from '../../../src/services/deepLearningEngines';

export const deepLearningRoutes = Router();

deepLearningRoutes.get(
  '/deep-learning/compatibility',
  requireAuthOrGuestPreview,
  asyncHandler(async (_req: AuthRequest, res: Response) => {
    res.json({
      success: true,
      matrix: DEEP_LEARNING_DEVICE_MATRIX,
    });
  })
);

const formulaCheckSchema = z.object({
  expr: z.string().min(1).max(160),
  compareExpr: z.string().max(160).optional(),
  xMin: z.number().min(-100).max(100).default(-6),
  xMax: z.number().min(-100).max(100).default(6),
  integralFrom: z.number().min(-100).max(100).default(0),
  integralTo: z.number().min(-100).max(100).default(2),
  a: z.number().min(-100).max(100).default(1),
  b: z.number().min(-100).max(100).default(0),
  c: z.number().min(-100).max(100).default(0),
});

deepLearningRoutes.post(
  '/deep-learning/formula/evaluate',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = formulaCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid formula evaluation payload', {
        issues: parsed.error.issues,
      });
    }
    const result = analyzeAndSampleFormula(parsed.data);
    res.json({ success: result.ok, result });
  })
);

const citationSchema = z.object({
  style: z.enum(['APA7', 'MLA9', 'Chicago', 'Harvard', 'IEEE']),
  entry: z.object({
    id: z.string().max(120).default('tmp'),
    kind: z.enum(['journal', 'book', 'website', 'conference', 'dataset']).default('journal'),
    authors: z.array(z.string().max(120)).min(1).max(20),
    title: z.string().min(1).max(400),
    year: z.string().max(20),
    containerOrPublisher: z.string().max(300),
    volume: z.string().max(30).optional(),
    issue: z.string().max(30).optional(),
    pages: z.string().max(40).optional(),
    doi: z.string().max(160).optional(),
    url: z.string().max(500).optional(),
    tags: z.array(z.string().max(60)).max(20).optional().default([]),
    createdAt: z.string().optional().default(''),
    updatedAt: z.string().optional().default(''),
  }),
});

deepLearningRoutes.post(
  '/deep-learning/citation/format',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = citationSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid citation payload', { issues: parsed.error.issues });
    }
    const formatted = formatCitation(parsed.data.entry, parsed.data.style);
    res.json({ success: true, formatted });
  })
);

const pronSchema = z.object({
  targetPhrase: z.string().min(1).max(400),
  spokenTranscript: z.string().max(400),
});

deepLearningRoutes.post(
  '/deep-learning/pronunciation/score',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const parsed = pronSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid pronunciation scoring payload', {
        issues: parsed.error.issues,
      });
    }
    const evaluation = evaluatePronunciationAttempt(
      parsed.data.targetPhrase,
      parsed.data.spokenTranscript
    );
    res.json({ success: true, evaluation });
  })
);

deepLearningRoutes.get(
  '/deep-learning/transcript/search',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const matches = searchTranscriptCues(SAMPLE_VIDEO_TRANSCRIPT, q);
    res.json({ success: true, matches });
  })
);

deepLearningRoutes.post(
  '/deep-learning/simulation/verify',
  requireAuthOrGuestPreview,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const kind = String(body.kind || '');
    if (kind === 'pendulum') {
      res.json({
        success: true,
        result: evaluatePendulumTrial(Number(body.lengthMeters), Number(body.massKg), Number(body.gravityMs2 || 9.81)),
      });
      return;
    }
    if (kind === 'titration') {
      res.json({
        success: true,
        result: evaluateTitrationState({
          acidVolumeMl: Number(body.acidVolumeMl ?? 25),
          acidMolarity: Number(body.acidMolarity ?? 0.1),
          baseVolumeMl: Number(body.baseVolumeMl ?? 25),
          baseMolarity: Number(body.baseMolarity ?? 0.1),
          acidMode: body.acidMode === 'weak_acetic' ? 'weak_acetic' : 'strong_hcl',
        }),
      });
      return;
    }
    if (kind === 'circuit') {
      res.json({
        success: true,
        result: evaluateCircuitNetwork({
          voltageVolt: Number(body.voltageVolt ?? 12),
          r1Ohm: Number(body.r1Ohm ?? 10),
          r2Ohm: Number(body.r2Ohm ?? 20),
          topology: body.topology === 'parallel' ? 'parallel' : 'series',
        }),
      });
      return;
    }
    if (kind === 'bohr') {
      res.json({
        success: true,
        result: evaluateBohrDissociation({
          bloodPh: Number(body.bloodPh ?? 7.4),
          pCo2MmHg: Number(body.pCo2MmHg ?? 40),
          temperatureC: Number(body.temperatureC ?? 37),
        }),
      });
      return;
    }
    throw new ValidationError('Unsupported simulation verification kind');
  })
);
