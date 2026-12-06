import { Router, Request, Response } from 'express';
import { requireAuth } from '../../src/middleware/auth.ts';
import { checkDatabaseHealth } from '../../src/db/index.ts';
import { getAIHealthStatus, getAIMetricsSnapshot } from '../services/AIService';
import { getSupabaseServerStatus, getSupabaseSqlDdlSchema } from '../supabaseService.ts';
import { asyncHandler } from '../utils/errors';

export const systemRoutes = Router();

systemRoutes.get(
  '/health',
  asyncHandler(async (_req: Request, res: Response) => {
    const [database, ai] = await Promise.all([
      checkDatabaseHealth(),
      Promise.resolve(getAIHealthStatus()),
    ]);
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      ai,
      database,
    });
  })
);

systemRoutes.get('/ai/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    health: getAIHealthStatus(),
  });
});

// Protected internal AI observability metrics
systemRoutes.get('/ai/metrics', requireAuth, (_req: Request, res: Response) => {
  res.json({
    success: true,
    metrics: getAIMetricsSnapshot(),
  });
});

// Protected Supabase / PostgreSQL status & schema DDL endpoints
systemRoutes.get('/supabase/status', requireAuth, (_req: Request, res: Response) => {
  const status = getSupabaseServerStatus();
  res.json({ success: true, status });
});

systemRoutes.get('/supabase/schema', requireAuth, (_req: Request, res: Response) => {
  const schemaSql = getSupabaseSqlDdlSchema();
  res.json({ success: true, schemaSql });
});
