// ============================================================================
// PHASE 12 — EXPERIMENTAL LEARNING TECHNOLOGY ROUTES (/api/v1/experimental/*)
// Validates payloads with Zod, enforces auth & rate limits, and delegates to
// experimentalLearningEngine with strict digital twin high-stakes guardrails.
// ============================================================================

import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuthOrGuestPreview, type AuthRequest } from '../../../src/middleware/auth.ts';
import { searchRateLimiter } from '../../securityMiddleware';
import {
  ExperimentalLearningError,
  experimentalLearningEngine,
} from '../../services/experimentalLearningEngine';
import { PHASE12_MATURITY_CATALOG } from '../../../src/types/experimentalLearning';

export const experimentalLearningRoutes = Router();

function getUserKey(req: AuthRequest): string {
  return req.user?.uid || `guest_${req.ip || 'local'}`;
}

function handleExperimental(
  fn: (req: AuthRequest, res: Response) => Promise<void> | void
) {
  return async (req: AuthRequest, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof ExperimentalLearningError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error('Experimental learning route failure:', err);
      res.status(500).json({ error: 'Experimental learning engine error.' });
    }
  };
}

experimentalLearningRoutes.get(
  '/experimental/maturity-catalog',
  (_req, res) => {
    res.json({ success: true, features: PHASE12_MATURITY_CATALOG });
  }
);

// 1. Personal Knowledge Graph & Concept Discovery & Cross-Subject Connections
experimentalLearningRoutes.get(
  '/experimental/knowledge-graph',
  requireAuthOrGuestPreview,
  handleExperimental((req, res) => {
    const graph = experimentalLearningEngine.getKnowledgeGraph(getUserKey(req));
    res.json({ success: true, maturity: 'beta', graph });
  })
);

experimentalLearningRoutes.post(
  '/experimental/knowledge-graph/nodes',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      id: z.string().max(120).optional(),
      label: z.string().min(2).max(120),
      subject: z.string().min(1).max(60),
      masteryPct: z.number().min(0).max(100).optional(),
      description: z.string().max(400).optional(),
      prerequisites: z.array(z.string().max(120)).max(10).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid knowledge node payload.' });
      return;
    }
    const graph = experimentalLearningEngine.upsertKnowledgeNode(getUserKey(req), parsed.data);
    res.json({ success: true, graph });
  })
);

experimentalLearningRoutes.post(
  '/experimental/knowledge-graph/edges',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      fromNodeId: z.string().min(1).max(120),
      toNodeId: z.string().min(1).max(120),
      relationship: z.enum([
        'prerequisite',
        'reinforces',
        'cross_subject_bridge',
        'misconception_risk',
        'applied_in',
      ]),
      rationale: z.string().min(2).max(320),
      strength: z.number().min(0.1).max(1).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid knowledge edge payload.' });
      return;
    }
    const graph = experimentalLearningEngine.addKnowledgeEdge(getUserKey(req), parsed.data);
    res.json({ success: true, graph });
  })
);

experimentalLearningRoutes.post(
  '/experimental/knowledge-graph/nodes/:nodeId/evidence',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      kind: z.enum(['quiz_attempt', 'lab_trial', 'research_note', 'self_attestation']),
      summary: z.string().min(2).max(220),
      accuracyPct: z.number().min(0).max(100).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid evidence attachment payload.' });
      return;
    }
    const graph = experimentalLearningEngine.attachKnowledgeEvidence(
      getUserKey(req),
      req.params.nodeId,
      parsed.data
    );
    res.json({ success: true, graph });
  })
);

experimentalLearningRoutes.get(
  '/experimental/knowledge-graph/prerequisites/:nodeId',
  requireAuthOrGuestPreview,
  handleExperimental((req, res) => {
    const path = experimentalLearningEngine.findPrerequisiteChain(
      getUserKey(req),
      req.params.nodeId
    );
    res.json({ success: true, ...path });
  })
);

experimentalLearningRoutes.post(
  '/experimental/knowledge-graph/discover',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      focalConcept: z.string().min(2).max(100),
      subject: z.string().min(1).max(60),
      notesOrContext: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid concept discovery request.' });
      return;
    }
    const proposals = experimentalLearningEngine.discoverConceptRelationships(
      getUserKey(req),
      parsed.data
    );
    res.json({ success: true, maturity: 'experimental', proposals });
  })
);

experimentalLearningRoutes.post(
  '/experimental/knowledge-graph/discover/accept',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      id: z.string().min(1).max(140),
      fromConcept: z.string().min(1).max(120),
      fromSubject: z.string().min(1).max(60),
      toConcept: z.string().min(1).max(120),
      toSubject: z.string().min(1).max(60),
      relationship: z.enum([
        'prerequisite',
        'reinforces',
        'cross_subject_bridge',
        'misconception_risk',
        'applied_in',
      ]),
      explanation: z.string().max(400),
      sharedMechanism: z.string().max(300),
      confidencePct: z.number().min(0).max(100),
      maturity: z.enum(['experimental', 'beta', 'stable']),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid concept proposal payload.' });
      return;
    }
    const graph = experimentalLearningEngine.acceptConceptProposal(
      getUserKey(req),
      parsed.data
    );
    res.json({ success: true, graph });
  })
);

experimentalLearningRoutes.get(
  '/experimental/cross-subject-connections',
  handleExperimental((req, res) => {
    const subject = typeof req.query.subject === 'string' ? req.query.subject : undefined;
    const connections = experimentalLearningEngine.listCrossSubjectConnections(subject);
    res.json({ success: true, maturity: 'beta', connections });
  })
);

// 2. Dynamic Rule-Verifiable Learning Scenarios
experimentalLearningRoutes.get(
  '/experimental/dynamic-scenarios',
  handleExperimental((_req, res) => {
    const scenarios = experimentalLearningEngine.listDynamicScenarios();
    res.json({ success: true, maturity: 'beta', scenarios });
  })
);

experimentalLearningRoutes.post(
  '/experimental/dynamic-scenarios/:scenarioId/evaluate',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      stageNumber: z.number().int().min(1).max(20),
      optionId: z.string().min(1).max(120),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scenario evaluation payload.' });
      return;
    }
    const evaluation = experimentalLearningEngine.evaluateDynamicScenarioStep(
      req.params.scenarioId,
      parsed.data.stageNumber,
      parsed.data.optionId
    );
    res.json({ success: true, evaluation });
  })
);

// 3. Personal Digital Twin & Predictions
experimentalLearningRoutes.get(
  '/experimental/digital-twin',
  requireAuthOrGuestPreview,
  handleExperimental((req, res) => {
    const purpose = typeof req.query.purpose === 'string' ? req.query.purpose : 'self_reflection';
    experimentalLearningEngine.assertUseCasePermittedForDigitalTwin(purpose);
    const twin = experimentalLearningEngine.getOrBuildDigitalTwin(getUserKey(req));
    res.json({ success: true, twin });
  })
);

experimentalLearningRoutes.patch(
  '/experimental/digital-twin',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      inferredPaceMinutesPerSession: z.number().min(5).max(120).optional(),
      preferredModality: z
        .enum(['visual', 'Socratic', 'worked_examples', 'hands_on_lab'])
        .optional(),
      fatigueThresholdMinutes: z.number().min(10).max(120).optional(),
      growthFocusSubjects: z.array(z.string().max(60)).max(6).optional(),
      learnerDeclaredGoals: z.array(z.string().max(160)).max(6).optional(),
      reason: z.string().min(2).max(200),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid digital twin override payload.' });
      return;
    }
    const twin = experimentalLearningEngine.overrideDigitalTwin(getUserKey(req), parsed.data);
    res.json({ success: true, twin });
  })
);

experimentalLearningRoutes.post(
  '/experimental/predictions',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  handleExperimental((req, res) => {
    const schema = z.object({
      purpose: z.string().max(60).optional(),
      subjects: z
        .array(
          z.object({
            subject: z.string().min(1).max(60),
            masteryPct: z.number().min(0).max(100),
            attemptCount: z.number().int().min(1).max(1000),
            daysSinceLastReview: z.number().min(0).max(365).optional(),
          })
        )
        .max(12)
        .optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid learning prediction payload.' });
      return;
    }
    if (parsed.data.purpose) {
      experimentalLearningEngine.assertUseCasePermittedForDigitalTwin(parsed.data.purpose);
    }
    const report = experimentalLearningEngine.generateAdvancedPredictions(
      getUserKey(req),
      { subjects: parsed.data.subjects }
    );
    res.json({ success: true, report });
  })
);

// 4. Developer Documentation Portal
experimentalLearningRoutes.get(
  '/experimental/developer-docs',
  handleExperimental((_req, res) => {
    const catalog = experimentalLearningEngine.getDeveloperPortalCatalog();
    res.json({ success: true, maturity: 'stable', catalog });
  })
);
