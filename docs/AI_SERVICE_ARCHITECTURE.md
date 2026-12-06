# Quiz-Me! 2.0 — Unified AI Service Architecture

All server-side Gemini AI communication runs exclusively through `server/services/AIService.ts` and the capability registry in `server/services/ai/capabilityRouter.ts`. Client code never holds `GEMINI_API_KEY` or invokes `@google/genai` directly.

---

## 1. Supported AI Capabilities

`AI_CAPABILITY_REGISTRY` defines eight explicit educational capabilities with tuned latency profiles, streaming support, and cache TTLs:

| Capability | Default Latency Profile | Preferred Model | Streaming | Default Cache TTL |
| --- | --- | --- | --- | --- |
| `tutoring` | `fast` | `gemini-4-hydrogen` | Yes (SSE) | Disabled (conversational) |
| `question_generation` | `fast` | `gemini-4-hydrogen` | No | 10 min |
| `question_verification` | `instant` | `gemini-3.1-flash-lite` | No | 30 min |
| `answer_marking` | `instant` | `gemini-3.1-flash-lite` | No | 15 min |
| `explanations` | `fast` | `gemini-4-hydrogen` | Yes (SSE) | 30 min |
| `note_generation` | `balanced` | `gemini-4-hydrogen` | No | 20 min |
| `learning_recommendations` | `fast` | `gemini-4-hydrogen` | No | 15 min |
| `image_assisted_learning` | `balanced` | `gemini-4-hydrogen` | No | 15 min |

---

## 2. Model Tier Routing & Compatibility

`AIService.ts` manages three active model constants (`AI_MODELS`):
- `PRIMARY_FAST`: `gemini-4-hydrogen`
- `ULTRA_LITE`: `gemini-3.1-flash-lite`
- `TRANSCRIBE`: `gemini-3.5-transcribe`

### `buildSafeGeminiConfig()` Guardrails
- Automatically strips deprecated sampling parameters (`temperature`, `topP`, `topK`, `candidateCount`, `thinkingBudget`, and overly restrictive `maxOutputTokens`) for Gemini 4 compatibility.
- Clamps `ThinkingLevel.MINIMAL` to `ThinkingLevel.LOW` when targeting `gemini-4-hydrogen`.
- Removes incompatible `responseMimeType` / `responseSchema` properties whenever the `googleSearch` / `googleMaps` combinations require raw grounded responses.

---

## 3. Reliability, Structural Repair & Quality Control

1. **Leak-Free Timeouts & Failover**:
   - `withTimeout()` wraps model calls (`instant`: 7s, `fast`: 8.5s, `balanced`: 18s, `deep`: 35s) and clears timers unconditionally in `finally`.
   - Timeouts, HTTP `429`/quota exhaustion, and `404` model errors trigger per-model cooldown windows (`setModelCooldown`) and failover immediately to the healthy secondary tier.
   - Streaming (`streamCentralGeminiCall`) tracks whether any token delta was already emitted so partial streams are never spliced with another model's output.
2. **Structured Parsing & 1-Shot Repair**:
   - `safeParseJsonResponse()` extracts balanced JSON objects/arrays from markdown fences or surrounding prose and repairs trailing commas.
   - `executeStructuredCapability<T>()` validates parsed output against a TypeScript runtime type guard; on mismatch, it logs a `MALFORMED_OUTPUT` metric and runs a fast 1-shot repair pass on `instant` tier before throwing `AIServiceError`.
3. **Quality Assurance Service (`server/services/QuestionQualityService.ts`)**:
   - Verifies generated multiple-choice questions for uniqueness, answer-key consistency, and clarity prior to assessment delivery.

---

## 4. Caching & Observability

- **In-Memory LRU + TTL Cache**: Up to 350 entries indexed by SHA-256 hash of `(namespace, payload)`.
- **Typed Error Taxonomy**: `classifyAIError()` classifies errors into `MISSING_KEY`, `RATE_LIMITED`, `TIMEOUT`, `MALFORMED_OUTPUT`, `MODEL_UNAVAILABLE`, or `UNKNOWN`.
- **Health & Metrics**:
  - `getAIHealthStatus()` backs `GET /api/ai/health`.
  - `getAIMetricsSnapshot()` backs authenticated `GET /api/ai/metrics` with total calls, success rate, average latency, cache hit rate, `malformedOutputsCount`, `totalTokensConsumed`, and per-operation breakdowns (`byOperation`).
