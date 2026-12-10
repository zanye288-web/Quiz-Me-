export type FriendlyErrorCode =
  | 'SERVICE_BUSY'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'OFFLINE'
  | 'UNAUTHORIZED'
  | 'CONFIG_MISSING'
  | 'VALIDATION'
  | 'UNKNOWN';

export interface ParsedFriendlyError {
  code: FriendlyErrorCode;
  title: string;
  summary: string;
  suggestion: string;
  retryable: boolean;
  technicalDetails?: string;
}

/**
 * Extracts readable text from nested error strings like:
 * `AI quiz generation failed: All Gemini AI model tiers failed. Last error: {"error":{"code":503,"message":"...","status":"UNAVAILABLE"}}`
 */
function unwrapNestedErrorText(input: string): {
  extractedMessage: string;
  httpCode?: number;
  statusText?: string;
} {
  let current = input.trim();
  let httpCode: number | undefined;
  let statusText: string | undefined;

  // Strip repetitive technical stack prefixes wrapped across layers
  current = current
    .replace(/^AI quiz generation failed:\s*/i, '')
    .replace(/^All Gemini AI model tiers failed\.\s*Last error:\s*/i, '')
    .replace(/^AI Tutor unavailable:\s*/i, '')
    .trim();

  // Attempt to parse JSON object embedded anywhere in the string
  const jsonStart = current.indexOf('{');
  if (jsonStart !== -1) {
    const candidate = current.slice(jsonStart);
    try {
      const parsed = JSON.parse(candidate) as Record<string, any>;
      const nested = parsed?.error && typeof parsed.error === 'object' ? parsed.error : parsed;
      if (typeof nested?.code === 'number') httpCode = nested.code;
      if (typeof nested?.status === 'string') statusText = nested.status;
      if (typeof nested?.message === 'string' && nested.message.trim()) {
        current = nested.message.trim();
      }
    } catch {
      // Fall back to regex extraction for truncated JSON strings
      const msgMatch = candidate.match(/"message"\s*:\s*"([^"]+)"/);
      const codeMatch = candidate.match(/"code"\s*:\s*(\d{3})/);
      const statusMatch = candidate.match(/"status"\s*:\s*"([^"]+)"/);
      if (codeMatch) httpCode = Number(codeMatch[1]);
      if (statusMatch) statusText = statusMatch[1];
      if (msgMatch?.[1]) {
        current = msgMatch[1].trim();
      }
    }
  }

  return { extractedMessage: current, httpCode, statusText };
}

export function parseFriendlyError(
  rawError: unknown,
  contextLabel?: string
): ParsedFriendlyError {
  const rawStr =
    rawError instanceof Error
      ? rawError.message
      : typeof rawError === 'string'
        ? rawError
        : rawError && typeof rawError === 'object' && 'error' in (rawError as Record<string, unknown>)
          ? String((rawError as Record<string, unknown>).error ?? '')
          : String(rawError || '');

  const cleanedRaw = rawStr.trim();
  const { extractedMessage, httpCode, statusText } = unwrapNestedErrorText(cleanedRaw);
  const lower = `${cleanedRaw} ${extractedMessage} ${statusText || ''}`.toLowerCase();

  // 1. Missing API key / server setup
  if (lower.includes('gemini_api_key') || lower.includes('api key not configured') || lower.includes('not configured in server environment')) {
    return {
      code: 'CONFIG_MISSING',
      title: 'AI service setup needed',
      summary: 'The AI engine key is not active on the server yet.',
      suggestion: 'Check server environment configuration and try again.',
      retryable: false,
      technicalDetails: extractedMessage || cleanedRaw,
    };
  }

  // 2. Upstream 503 / High Demand / Model Unavailable
  if (
    httpCode === 503 ||
    lower.includes('503') ||
    lower.includes('high demand') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('all gemini ai model tiers failed') ||
    lower.includes('service temporarily unavailable')
  ) {
    return {
      code: 'SERVICE_BUSY',
      title: 'AI servers are momentarily busy',
      summary:
        'Our AI engine hit a brief traffic spike while preparing your request. No progress was lost.',
      suggestion:
        'Wait a few seconds and tap Retry, or switch to a lighter question count.',
      retryable: true,
      technicalDetails: extractedMessage || cleanedRaw,
    };
  }

  // 3. Rate limit / 429 Quota
  if (
    httpCode === 429 ||
    lower.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('daily ai budget')
  ) {
    return {
      code: 'RATE_LIMITED',
      title: 'Slow down for a moment',
      summary: 'You reached the temporary AI request limit for this window.',
      suggestion: 'Pause briefly before retrying so usage limits can reset cleanly.',
      retryable: true,
      technicalDetails: extractedMessage || cleanedRaw,
    };
  }

  // 4. Timeout / Aborted
  if (
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    httpCode === 504 ||
    lower.includes('504')
  ) {
    return {
      code: 'TIMEOUT',
      title: 'Request took longer than expected',
      summary: contextLabel
        ? `${contextLabel} did not finish before the timeout window closed.`
        : 'The AI response took too long to arrive.',
      suggestion: 'Try again with a shorter prompt or fewer questions per batch.',
      retryable: true,
      technicalDetails: extractedMessage || cleanedRaw,
    };
  }

  // 5. Network / Offline
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('net::err') ||
    lower.includes('offline')
  ) {
    return {
      code: 'OFFLINE',
      title: 'Connection interrupted',
      summary: 'Could not reach the learning server from your browser.',
      suggestion: 'Verify your internet connection and tap Retry.',
      retryable: true,
      technicalDetails: extractedMessage || cleanedRaw,
    };
  }

  // 6. Unauthorized / Session Expired
  if (httpCode === 401 || httpCode === 403 || lower.includes('unauthorized') || lower.includes('forbidden')) {
    return {
      code: 'UNAUTHORIZED',
      title: 'Session needs verification',
      summary: 'Your current session no longer has permission for this action.',
      suggestion: 'Sign in again or refresh the page and retry.',
      retryable: false,
      technicalDetails: extractedMessage || cleanedRaw,
    };
  }

  // 7. Validation / Missing input
  if (
    httpCode === 400 ||
    lower.includes('please provide') ||
    lower.includes('required') ||
    lower.includes('too short') ||
    lower.includes('at least') ||
    lower.includes('invalid')
  ) {
    return {
      code: 'VALIDATION',
      title: 'Check your input',
      summary: extractedMessage || 'Some required details appear missing or formatted unexpectedly.',
      suggestion: 'Review your topic, text, or attachment and try again.',
      retryable: false,
      technicalDetails:
        cleanedRaw && cleanedRaw !== extractedMessage ? cleanedRaw : undefined,
    };
  }

  // 8. Generic Fallback (scrubbed of raw JSON)
  const safeSummary =
    extractedMessage && !extractedMessage.startsWith('{')
      ? extractedMessage
      : 'Something unexpected interrupted this request.';

  return {
    code: 'UNKNOWN',
    title: contextLabel ? `${contextLabel} could not complete` : 'Could not complete request',
    summary: safeSummary,
    suggestion: 'Please try again in a moment.',
    retryable: true,
    technicalDetails:
      cleanedRaw && cleanedRaw !== safeSummary ? cleanedRaw : undefined,
  };
}

export function formatFriendlyErrorMessage(
  rawError: unknown,
  contextLabel?: string
): string {
  const parsed = parseFriendlyError(rawError, contextLabel);
  return `${parsed.title}: ${parsed.summary}`;
}
