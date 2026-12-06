import { Request, Response, NextFunction } from 'express';
import type { EndpointMetric } from './types';

class PerformanceMonitor {
  private metrics: Map<string, EndpointMetric> = new Map();

  recordRequest(method: string, path: string, durationMs: number, isError: boolean) {
    const key = `${method} ${path}`;
    const existing = this.metrics.get(key) || {
      path,
      method,
      count: 0,
      totalDurationMs: 0,
      avgDurationMs: 0,
      maxDurationMs: 0,
      errorCount: 0,
    };

    existing.count += 1;
    existing.totalDurationMs += durationMs;
    existing.avgDurationMs = Math.round(existing.totalDurationMs / existing.count);
    existing.maxDurationMs = Math.max(existing.maxDurationMs, durationMs);
    if (isError) existing.errorCount += 1;

    this.metrics.set(key, existing);
  }

  getMetrics(): EndpointMetric[] {
    return Array.from(this.metrics.values()).sort((a, b) => b.count - a.count);
  }

  getSystemTelemetry() {
    const mem = process.memoryUsage();
    return {
      uptimeSeconds: Math.floor(process.uptime()),
      rssMb: Math.round(mem.rss / 1024 / 1024),
      heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
      heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
      nodeVersion: process.version,
    };
  }
}

export const performanceMonitor = new PerformanceMonitor();

export function performanceMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const isError = res.statusCode >= 400;
    const cleanPath = (req.baseUrl || '') + (req.route?.path || req.path || '');
    performanceMonitor.recordRequest(req.method, cleanPath, duration, isError);
  });
  next();
}
