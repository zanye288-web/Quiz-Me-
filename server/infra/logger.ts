import { Request, Response, NextFunction } from 'express';
import type { ErrorReportSummary } from './types';

const SENSITIVE_KEYS = [
  'password',
  'token',
  'secret',
  'authorization',
  'cookie',
  'apikey',
  'api_key',
  'creditcard',
  'privatekey',
  'totp',
  'recoverycode',
  'credential',
];

export function redactSensitiveString(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/(\/(?:app|Users|home|var|etc)\/[^\s:]+)/g, '[INTERNAL_PATH]');
}

export function sanitizeLogData(data: unknown): unknown {
  if (typeof data === 'string') {
    return redactSensitiveString(data);
  }
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) {
    return data.map(sanitizeLogData);
  }
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    const lowerKey = key.toLowerCase();
    if (SENSITIVE_KEYS.some((sk) => lowerKey.includes(sk))) {
      sanitized[key] = '[REDACTED]';
    } else if (value && typeof value === 'object') {
      sanitized[key] = sanitizeLogData(value);
    } else if (typeof value === 'string') {
      sanitized[key] = redactSensitiveString(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

class CentralizedErrorReporter {
  private reports: Map<string, ErrorReportSummary> = new Map();

  capture(code: string, message: string, meta?: { path?: string; method?: string; requestId?: string }) {
    const safeMessage = redactSensitiveString(message);
    const key = `${code}:${meta?.method || 'SYS'}:${meta?.path || 'internal'}:${safeMessage.slice(0, 80)}`;
    const existing = this.reports.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastOccurredAt = new Date().toISOString();
      existing.requestId = meta?.requestId || existing.requestId;
      return existing;
    }

    const report: ErrorReportSummary = {
      id: `err_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      code,
      message: safeMessage,
      path: meta?.path,
      method: meta?.method,
      requestId: meta?.requestId,
      count: 1,
      lastOccurredAt: new Date().toISOString(),
    };
    this.reports.set(key, report);
    if (this.reports.size > 200) {
      const firstKey = this.reports.keys().next().value;
      if (firstKey) this.reports.delete(firstKey);
    }
    return report;
  }

  getRecentErrors(limit = 50): ErrorReportSummary[] {
    return Array.from(this.reports.values())
      .sort((a, b) => b.lastOccurredAt.localeCompare(a.lastOccurredAt))
      .slice(0, limit);
  }

  clear() {
    this.reports.clear();
  }
}

export const errorReporter = new CentralizedErrorReporter();

export const structuredLogger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(
      JSON.stringify({
        level: 'INFO',
        timestamp: new Date().toISOString(),
        message: redactSensitiveString(message),
        meta: sanitizeLogData(meta),
      })
    );
  },
  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(
      JSON.stringify({
        level: 'WARN',
        timestamp: new Date().toISOString(),
        message: redactSensitiveString(message),
        meta: sanitizeLogData(meta),
      })
    );
  },
  error(message: string, error?: unknown, meta?: Record<string, unknown>) {
    const errMsg = error instanceof Error ? error.message : typeof error === 'string' ? error : message;
    errorReporter.capture(String(meta?.code || 'INTERNAL_ERROR'), errMsg, {
      path: typeof meta?.path === 'string' ? meta.path : undefined,
      method: typeof meta?.method === 'string' ? meta.method : undefined,
      requestId: typeof meta?.requestId === 'string' ? meta.requestId : undefined,
    });
    console.error(
      JSON.stringify({
        level: 'ERROR',
        timestamp: new Date().toISOString(),
        message: redactSensitiveString(message),
        error:
          error instanceof Error
            ? { name: error.name, message: redactSensitiveString(error.message) }
            : sanitizeLogData(error),
        meta: sanitizeLogData(meta),
      })
    );
  },
};

export function requestLoggingMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (req.path.startsWith('/api')) {
      structuredLogger.info('HTTP Request', {
        requestId: (req as Request & { requestId?: string }).requestId,
        method: req.method,
        path: req.originalUrl || req.path,
        status: res.statusCode,
        durationMs: duration,
        ip: req.ip || req.socket.remoteAddress,
      });
    }
  });
  next();
}
