// ============================================================================
// QUIZ ME! 2.0 — STRUCTURED OBSERVABILITY LOGGER (WITH SECRET & PII REDACTION)
// ============================================================================

export type LogLevel = 'info' | 'warn' | 'error';

const MAX_LOG_STRING_LEN = 1200;

export function redactSensitiveText(input: unknown): string {
  const raw = typeof input === 'string' ? input : String(input ?? '');
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/(api_?key|token|secret|password|authorization)=([^\s&]+)/gi, '$1=[REDACTED]')
    .replace(/([a-zA-Z0-9._%+-]{2})[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '$1***@$2')
    .replace(/\/app\/[a-zA-Z0-9_\-/.]+/g, '[INTERNAL_PATH]')
    .slice(0, MAX_LOG_STRING_LEN);
}

function sanitizeLogMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey.includes('password') ||
      lowerKey.includes('secret') ||
      lowerKey.includes('apikey') ||
      lowerKey.includes('api_key') ||
      lowerKey.includes('token') ||
      lowerKey.includes('authorization')
    ) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (typeof value === 'string') {
      clean[key] = redactSensitiveText(value);
    } else if (value instanceof Error) {
      clean[key] = {
        name: value.name,
        message: redactSensitiveText(value.message),
      };
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function logEvent(
  level: LogLevel,
  scope: string,
  message: string,
  meta?: Record<string, unknown>
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message: redactSensitiveText(message),
    ...(meta ? { meta: sanitizeLogMeta(meta) } : {}),
  };

  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(entry));
  } else if (process.env.NODE_ENV !== 'test') {
    console.info(JSON.stringify(entry));
  }
}

export const logger = {
  info: (scope: string, message: string, meta?: Record<string, unknown>) =>
    logEvent('info', scope, message, meta),
  warn: (scope: string, message: string, meta?: Record<string, unknown>) =>
    logEvent('warn', scope, message, meta),
  error: (scope: string, message: string, meta?: Record<string, unknown>) =>
    logEvent('error', scope, message, meta),
};
