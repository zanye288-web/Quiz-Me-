import { getAuthHeaders } from '../lib/apiClient';

export interface GroundingSourceItem {
  title: string;
  url: string;
  snippet?: string;
}

export interface StreamGroundingMetadata {
  webSearchQueries?: string[];
  sources?: GroundingSourceItem[];
  urlsAnalyzed?: string[];
}

export interface StreamCallbacks {
  onDelta: (accumulatedText: string, delta: string, modelUsed?: string) => void;
  onComplete?: (meta: {
    text: string;
    modelUsed?: string;
    grounding?: StreamGroundingMetadata;
    latencyMs?: number;
  }) => void;
}

/**
 * Lightweight SSE post-stream consumer for Quiz-Me! AI endpoints.
 * Delivers <300ms Time-To-First-Token updates in React state cleanly.
 */
export async function consumeAiSseStream(
  url: string,
  payload: Record<string, unknown>,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<{
  text: string;
  modelUsed?: string;
  grounding?: StreamGroundingMetadata;
  latencyMs?: number;
}> {
  const headers = await getAuthHeaders({
    'Content-Type': 'application/json',
  });
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok || !response.body) {
    let errMsg = `Stream request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error) errMsg = String(errBody.error);
    } catch {
      // ignore non-JSON error body
    }
    const streamError = new Error(errMsg) as Error & { status?: number };
    streamError.status = response.status;
    throw streamError;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let finalModel: string | undefined;
  let finalGrounding: StreamGroundingMetadata | undefined;
  let finalLatencyMs: number | undefined;

  const processEventBlock = (evt: string) => {
    const lines = evt.split('\n');
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const rawJson = line.slice(5).trim();
      if (!rawJson) continue;

      let parsed: any = null;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        continue;
      }

      if (parsed && parsed.error) {
        throw new Error(String(parsed.error));
      }
      if (parsed?.modelUsed) finalModel = String(parsed.modelUsed);
      if (parsed?.delta) {
        fullText += String(parsed.delta);
        callbacks.onDelta(fullText, String(parsed.delta), finalModel);
      }
      if (parsed?.done) {
        if (parsed.grounding) finalGrounding = parsed.grounding;
        if (typeof parsed.latencyMs === 'number') finalLatencyMs = parsed.latencyMs;
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const evt of events) {
      processEventBlock(evt);
    }
  }

  // Flush any trailing SSE block on clean stream termination
  const remaining = (buffer + decoder.decode()).trim();
  if (remaining) {
    processEventBlock(remaining);
  }

  callbacks.onComplete?.({
    text: fullText,
    modelUsed: finalModel,
    grounding: finalGrounding,
    latencyMs: finalLatencyMs,
  });

  return {
    text: fullText,
    modelUsed: finalModel,
    grounding: finalGrounding,
    latencyMs: finalLatencyMs,
  };
}
