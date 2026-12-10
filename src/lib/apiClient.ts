import { auth } from './firebase';

/**
 * Resolves fresh Firebase ID token headers for authenticated /api/* calls.
 * Supports force-refreshing on 401 token expiry.
 */
export async function getAuthHeaders(
  extraHeaders?: HeadersInit,
  forceRefresh = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};

  if (extraHeaders) {
    if (extraHeaders instanceof Headers) {
      extraHeaders.forEach((v, k) => {
        headers[k] = v;
      });
    } else if (Array.isArray(extraHeaders)) {
      for (const [k, v] of extraHeaders) {
        headers[k] = v;
      }
    } else {
      Object.assign(headers, extraHeaders);
    }
  }

  try {
    const currentUser = auth.currentUser;
    if (currentUser && typeof currentUser.getIdToken === 'function') {
      const token = await currentUser.getIdToken(forceRefresh);
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    } else if (
      typeof window !== 'undefined' &&
      sessionStorage.getItem('quizme_guest_preview_v1') === 'true'
    ) {
      headers['X-QuizMe-Preview'] = 'guest';
    }
  } catch (err) {
    console.warn('Could not acquire Firebase ID token:', err);
  }

  return headers;
}

/**
 * Authenticated fetch wrapper for internal Quiz Me! API routes (/api/*).
 * Automatically attaches `Authorization: Bearer <idToken>` and retries once with a forced
 * token refresh if the server returns 401 Unauthorized.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const baseHeaders: Record<string, string> = {};
  if (init?.body && !(init.body instanceof FormData)) {
    baseHeaders['Content-Type'] = 'application/json';
  }

  const headers = await getAuthHeaders({
    ...baseHeaders,
    ...(init?.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
      ? (init.headers as Record<string, string>)
      : {}),
  });

  if (init?.headers instanceof Headers) {
    init.headers.forEach((v, k) => {
      headers[k] = v;
    });
  } else if (Array.isArray(init?.headers)) {
    for (const [k, v] of init.headers) {
      headers[k] = v;
    }
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  if (response.status === 401 && auth.currentUser && typeof auth.currentUser.getIdToken === 'function') {
    const refreshedHeaders = await getAuthHeaders(headers, true);
    return fetch(input, {
      ...init,
      headers: refreshedHeaders,
    });
  }

  return response;
}

/**
 * Safely parses JSON from an HTTP Response, returning a structured error
 * payload if a proxy or server returned non-JSON HTML/text (e.g., 502/504).
 */
export async function safeReadJsonResponse<T = Record<string, any>>(
  response: Response
): Promise<T> {
  const rawText = await response.text();
  if (!rawText) {
    return {} as T;
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    return {
      success: false,
      error: response.ok
        ? 'Received an unexpected non-JSON server response.'
        : `Server returned HTTP ${response.status}. Please try again shortly.`,
    } as T;
  }
}
