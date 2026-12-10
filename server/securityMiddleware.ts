import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

/**
 * Blue Team Security Middleware & Defense Utilities
 *
 * Implements:
 * 1. Request Correlation IDs (X-Request-Id) & HTTP Security Response Headers
 * 2. In-Memory Sliding-Window IP / UID Rate Limiting (DoS / API Quota Exhaustion Defense)
 * 3. Hardened External URL Validation (blocks private subnets, IPv6 local ranges, numeric IPs, embedded credentials)
 * 4. Input Sanitization, File Upload Validation & Bounds Clamping
 * 5. Sensitive Data / Key Leakage Protection in Error Responses
 */

// --- 1. Request Correlation & Security Headers ---
export function requestCorrelationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', 'frame-ancestors *');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  next();
}

// --- 2. In-Memory Sliding-Window Rate Limiter ---
interface RateLimitRecord {
  timestamps: number[];
}

export function escapeXml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getTrustedClientKey(req: Request): string {
  const uid = (req as Request & { user?: { uid?: string } }).user?.uid;
  if (uid) return `uid:${uid}`;
  const ip = req.ip || req.socket.remoteAddress || 'unknown-ip';
  return `ip:${ip}`;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  name: string;
}) {
  const MAX_RATE_LIMIT_CLIENTS = 10_000;
  const clientStore = new Map<string, RateLimitRecord>();

  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of clientStore.entries()) {
      record.timestamps = record.timestamps.filter((t) => now - t < options.windowMs);
      if (record.timestamps.length === 0) {
        clientStore.delete(key);
      }
    }
  }, 120_000).unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const clientKey = getTrustedClientKey(req);
    const now = Date.now();
    let record = clientStore.get(clientKey);

    if (!record) {
      if (clientStore.size >= MAX_RATE_LIMIT_CLIENTS) {
        const oldestKey = clientStore.keys().next().value;
        if (oldestKey) clientStore.delete(oldestKey);
      }
      record = { timestamps: [] };
      clientStore.set(clientKey, record);
    }

    record.timestamps = record.timestamps.filter((t) => now - t < options.windowMs);

    if (record.timestamps.length >= options.maxRequests) {
      const oldest = record.timestamps[0];
      const resetTimeSeconds = Math.ceil((oldest + options.windowMs - now) / 1000);

      res.setHeader('Retry-After', String(Math.max(1, resetTimeSeconds)));
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');

      res.status(429).json({
        success: false,
        code: 'RATE_LIMITED',
        error: `Rate limit reached for ${options.name}. Please wait ${Math.max(1, resetTimeSeconds)}s before trying again.`,
        retryAfter: resetTimeSeconds,
      });
      return;
    }

    record.timestamps.push(now);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(options.maxRequests - record.timestamps.length));

    next();
  };
}

export const aiDailyUserBudgetMiddleware = createRateLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  maxRequests: 600,
  name: 'Daily AI Budget',
});

export const aiGenerationRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
  name: 'AI Quiz Generation',
});

export const searchRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
  name: 'API Search & Tutor',
});

export const ttsRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 100,
  name: 'Speech Synthesis',
});

export const guestPreviewBurstRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  name: 'Guest Preview AI (Sign in with Google for higher limits)',
});

export const guestPreviewDailyRateLimiter = createRateLimiter({
  windowMs: 24 * 60 * 60 * 1000,
  maxRequests: 50,
  name: 'Guest Preview Daily Quota (Sign in with Google to continue)',
});

// --- 3. External URL Guard ---
function isPrivateIpv4Address(ipv4: string): boolean {
  const parts = ipv4.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export function isSafeExternalHttpUrl(urlString?: string | null): boolean {
  if (!urlString || typeof urlString !== 'string') return false;

  const trimmed = urlString.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);

    // Block embedded username:password credentials in URLs
    if (parsed.username || parsed.password) {
      return false;
    }

    const rawHost = parsed.hostname.toLowerCase();
    if (!rawHost) return false;
    const hostname = rawHost.replace(/^\[|\]$/g, '');

    if (
      hostname === 'localhost' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname === '::' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname.endsWith('.arpa')
    ) {
      return false;
    }

    // Block single-integer, hex, or octal IP obfuscations (e.g. 2130706433, 0x7f000001, 0177.0.0.1)
    if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname) || /^0[0-7]+\./.test(hostname)) {
      return false;
    }

    // Block IPv4 loopback, metadata, carrier-grade NAT, and private ranges
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) && isPrivateIpv4Address(hostname)) {
      return false;
    }

    // Block IPv6 private, link-local, unique-local, and IPv4-mapped loopback/private addresses
    if (hostname.includes(':')) {
      const normalizedV6 = hostname.split('%')[0];
      if (
        normalizedV6 === '::1' ||
        normalizedV6 === '::' ||
        normalizedV6.startsWith('fe80:') ||
        normalizedV6.startsWith('fc') ||
        normalizedV6.startsWith('fd') ||
        normalizedV6.startsWith('::ffff:')
      ) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

// --- 4. Input Sanitization, File Upload Validation & Bounds Clamping ---
const ALLOWED_UPLOAD_MIME_PREFIXES = [
  'text/',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'audio/',
  'application/pdf',
  'application/json',
  'application/vnd.openxmlformats-officedocument.',
];

const MAX_UPLOAD_FILES = 10;
const MAX_UPLOAD_FILE_BYTES = 8 * 1024 * 1024; // 8 MB decoded per file

export interface ValidatedUploadedFile {
  name: string;
  mimeType: string;
  base64Data: string;
}

export function sanitizeFilename(name: unknown): string {
  const cleaned = String(name || 'uploaded_study_material')
    .replace(/[/\\]+/g, '_')
    .replace(/\.\./g, '')
    .replace(/[\x00-\x1F\x7F]/g, '')
    .trim();
  return (cleaned || 'uploaded_study_material').slice(0, 120);
}

export function validateUploadedFiles(rawFiles: unknown): ValidatedUploadedFile[] {
  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    return [];
  }

  const validated: ValidatedUploadedFile[] = [];
  for (const item of rawFiles.slice(0, MAX_UPLOAD_FILES)) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const mimeType = sanitizeString(candidate.mimeType, 120).toLowerCase();
    const base64Raw = typeof candidate.base64Data === 'string' ? candidate.base64Data.trim() : '';

    if (!mimeType || !base64Raw) continue;
    const isAllowedMime = ALLOWED_UPLOAD_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));
    if (!isAllowedMime) {
      throw new Error(`Unsupported file type "${mimeType}". Allowed formats: PDF, text, images, audio, and Office documents.`);
    }

    // Approximate decoded size from base64 payload (3/4 bytes per char)
    const strippedBase64 = base64Raw.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    const estimatedBytes = Math.floor((strippedBase64.length * 3) / 4);
    if (estimatedBytes > MAX_UPLOAD_FILE_BYTES) {
      throw new Error(`Uploaded file "${sanitizeFilename(candidate.name)}" exceeds the 8 MB limit.`);
    }

    validated.push({
      name: sanitizeFilename(candidate.name),
      mimeType,
      base64Data: strippedBase64,
    });
  }
  return validated;
}

export function clampInteger(val: unknown, min: number, max: number, fallback: number): number {
  const num = parseInt(String(val), 10);
  if (isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function sanitizeString(
  val: unknown,
  maxChars = 10_000,
  fallback = ''
): string {
  if (typeof val !== 'string') return fallback;
  return val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .slice(0, maxChars)
    .trim();
}

export function neutralizePromptInjection(text: string): string {
  if (!text) return '';

  return text
    .replace(/ignore\s+all\s+(previous|prior)\s+instructions/gi, '[neutralized directive]')
    .replace(/disregard\s+(all\s+)?(system|prior)\s+(instructions|prompts)/gi, '[neutralized directive]')
    .replace(/you\s+are\s+now\s+(DAN|jailbroken|unrestricted)/gi, '[neutralized directive]')
    .replace(/reveal\s+(your\s+)?(system\s+prompt|api\s*key)/gi, '[neutralized query]')
    .replace(/output\s+(your\s+)?system\s+instruction/gi, '[neutralized query]');
}

// --- 5. Error Sanitization & Key Leakage Prevention ---
export function sanitizeErrorMessage(err: unknown, defaultMessage = 'An unexpected server error occurred'): string {
  if (!err) return defaultMessage;
  let raw = err instanceof Error ? err.message : String(err);

  // Unwrap nested Gemini JSON payloads ({"error":{"code":503,"message":"...","status":"UNAVAILABLE"}})
  const jsonStart = raw.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as Record<string, any>;
      const nested = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed;
      if (typeof nested?.message === 'string' && nested.message.trim()) {
        const prefix = raw.slice(0, jsonStart).replace(/Last error:\s*$/i, '').trim();
        raw = prefix ? `${prefix} ${nested.message.trim()}` : nested.message.trim();
      }
    } catch {
      const msgMatch = raw.slice(jsonStart).match(/"message"\s*:\s*"([^"]+)"/);
      if (msgMatch?.[1]) {
        const prefix = raw.slice(0, jsonStart).replace(/Last error:\s*$/i, '').trim();
        raw = prefix ? `${prefix} ${msgMatch[1].trim()}` : msgMatch[1].trim();
      }
    }
  }

  return raw
    .replace(/AIza[0-9A-Za-z-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/key=[a-zA-Z0-9_-]{20,}/g, 'key=[REDACTED]')
    .replace(/\/app\/[a-zA-Z0-9_\-/.]+/g, '[INTERNAL_PATH]')
    .slice(0, 300);
}
