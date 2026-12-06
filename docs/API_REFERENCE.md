# Quiz-Me! 2.0 — Backend API Reference

All API endpoints are mounted under `/api` via `server/apiRouter.ts`.

## Global Conventions

- **Request Correlation**: Every response includes an `X-Request-Id` header (propagated from valid client headers or generated via `crypto.randomUUID()`).
- **Security Headers**: Responses set `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Permissions-Policy`.
- **Authentication**: Protected endpoints require `Authorization: Bearer <Firebase ID Token>` verified via Firebase Admin (`requireAuth`).
- **Standard Error Shape**: Errors flow through `server/utils/errors.ts`:
  ```json
  {
    "success": false,
    "code": "VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | NOT_FOUND | RATE_LIMITED | AI_SERVICE_ERROR | DATABASE_UNAVAILABLE | INTERNAL_ERROR",
    "error": "Sanitized human-readable message",
    "requestId": "..."
  }
  ```
- **Rate Limits**:
  - Daily user AI budget (`aiDailyUserBudgetMiddleware`: 600 req/24h per user/IP)
  - Generation endpoints (`aiGenerationRateLimiter`: 60 req/min)
  - Tutor & search (`searchRateLimiter`: 120 req/min)
  - Speech synthesis (`ttsRateLimiter`: 100 req/min)

---

## 1. System & Observability (`server/routes/systemRoutes.ts`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server liveness plus non-sensitive AI configuration & Postgres connection status |
| `GET` | `/api/ai/health` | Public | AI model tier status (`gemini-4-hydrogen`, `gemini-3.1-flash-lite`, `gemini-3.5-transcribe`) and cooldown flags |
| `GET` | `/api/ai/metrics` | `requireAuth` | Internal AI latency, cache hit rate, malformed output counter, and token metrics |
| `GET` | `/api/supabase/status` | `requireAuth` | Supabase integration configuration check |
| `GET` | `/api/supabase/schema` | `requireAuth` | Reference relational SQL sync schema metadata |

---

## 2. Quiz & Assessment AI (`server/routes/quizAiRoutes.ts`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/generate-quiz` | `requireAuth` | Generates calibrated assessments with optional uploaded files (MIME/8MB validated), academic profile, URL grounding, and optional QA pass |
| `POST` | `/api/generate-flashcards` | `requireAuth` | Creates active-recall flashcard decks from text or topic prompts |
| `POST` | `/api/evaluate-answer` | `requireAuth` | Instant mark-scheme and mathematical equivalence answer grading |
| `POST` | `/api/pedagogical-summary` | `requireAuth` | Summarizes student concept understanding & areas to improve |
| `POST` | `/api/quiz-summary` | `requireAuth` | Post-quiz mastery insights and targeted review summary |
| `POST` | `/api/recommended-quizzes` | `requireAuth` | Suggests next personalized quiz topics based on weak concepts |
| `POST` | `/api/verify-quiz` | `requireAuth` | Runs question factual verification and answer-key consistency checks |
| `POST` | `/api/summary-study-guide` | `requireAuth` | Synthesizes structured study guides from quiz content |
| `POST` | `/api/organize-exam` | `requireAuth` | Organizes full multi-section exam simulations |

---

## 3. Tutoring, Study Notes & Learning Intelligence (`server/routes/tutorRoutes.ts`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/ask-tutor` | `requireAuth` | Single-turn Socratic academic tutor response |
| `POST` | `/api/ask-tutor/stream` | `requireAuth` | Server-Sent Events (SSE) token-by-token streaming tutor |
| `POST` | `/api/explain-concept` | `requireAuth` | Multi-mode concept explanations (`simple`, `step_by_step`, `exam_prep`, etc.) |
| `POST` | `/api/study-recommendations` | `requireAuth` | AI-generated personalized study path recommendations |
| `POST` | `/api/track-takeaways` | `requireAuth` | Extracts key conceptual takeaways from study content |
| `POST` | `/api/intelligent-notes` | `requireAuth` | Generates curriculum-aligned Markdown revision notes |
| `POST` | `/api/tutor-chat` | `requireAuth` | Multi-turn conversational AI tutor |
| `POST` | `/api/analyze-mistakes` | `requireAuth` | Diagnoses conceptual gaps vs temporary slips across missed questions |
| `POST` | `/api/companion/brief` | `requireAuth` | Quick contextual coaching prompt for the Quizzie companion |
| `POST` | `/api/companion/chat` | `requireAuth` | Interactive study companion dialogue |

---

## 4. Media, Examiner & Studio Suites (`server/routes/mediaAndExaminerRoutes.ts`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/search-images` | `requireAuth` | Searches verified public educational imagery with SSRF URL filtering |
| `POST` | `/api/image/plan-and-search` | `requireAuth` | Plans diagram search queries and fetches verified visual study aids |
| `POST` | `/api/tts` | `requireAuth` | Generates study audio playback |
| `POST` | `/api/transcribe-answer` | `requireAuth` | Transcribes spoken/oral student responses |
| `POST` | `/api/oer/search` | Public (rate-limited) | Searches Open Educational Resources repositories |
| `POST` | `/api/oer/convert-to-paper` | `requireAuth` | Converts verified OER content into structured practice papers |
| `POST` | `/api/scan-worksheet` | `requireAuth` | OCR + structured question extraction from uploaded worksheets |
| `POST` | `/api/examiner/evaluate-written` | `requireAuth` | Written long-form answer rubric marking |
| `POST` | `/api/examiner/oral-turn` | `requireAuth` | Live oral examination question/evaluation turn |
| `POST` | `/api/examiner/audit-question` | `requireAuth` | Auditing authored exam questions for ambiguity |
| `POST` | `/api/gemini/chatbot` & `/stream` | `requireAuth` | General academic assistant & SSE stream |
| `POST` | `/api/gemini/search` & `/research` & `/research/stream` | `requireAuth` | Grounded academic search & deep research synthesis |
| `POST` | `/api/gemini/maps` | `requireAuth` | Geography/campus maps-grounded query |
| `POST` | `/api/gemini/transcribe` | `requireAuth` | General educational audio transcription |
| `POST` | `/api/gemini/music-studio` | `requireAuth` | Audio/mnemonic generation helper |
| `POST` | `/api/gemini/visual-studio` | `requireAuth` | Visual learning asset helper |

---

## 5. Live Multiplayer & Feedback (`server/routes/liveAndFeedbackRoutes.ts`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/live/rooms` | Public | Lists active public live quiz rooms |
| `GET` | `/api/live/room/:roomCode` | Public | Reads live room state |
| `POST` | `/api/live/create`, `/join`, `/update`, `/answer` | `requireAuth` | Host room lifecycle, player join, status transition, and answer scoring |
| `POST` | `/api/suggestions/send`, `GET` `/dispatches` | `requireAuth` | Feedback submission (with client cooldown guard) and dispatch list |
| `POST` | `/api/moderate-content` | `requireAuth` | Educational safety moderation check |
| `POST` | `/api/one-by-one/*` & `/api/word-chain/*` | `requireAuth` | Educational word-chain validation & AI opponent turn |

---

## 6. Relational Persistence (`server/routes/dbRoutes.ts`)

All `/api/db/*` routes enforce `requireDatabaseConfigured` (returns `503` when Postgres is unconfigured) and validate path/entity IDs (`isValidEntityId`).

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` / `POST` | `/api/db/profile` | `requireAuth` | Fetch or upsert authenticated user's profile (role self-escalation blocked) |
| `GET` | `/api/db/leaderboard` | Public (rate-limited) | Paginated top scholars leaderboard |
| `GET` / `POST` / `DELETE` | `/api/db/quizzes`, `/quizzes/:id` | Public read (validated) / `requireAuth` write/delete | Paginated quiz catalog CRUD with creator ownership check on delete |
| `POST` | `/api/db/quizzes/:id/like`, `/save` | `requireAuth` | Toggle quiz likes and bookmarks |
| `GET` / `POST` / `DELETE` | `/api/db/quizzes/:id/comments`, `/comments/:id` | Public read / `requireAuth` write/delete | Quiz discussions with author ownership verification |
| `GET` / `POST` / `DELETE` | `/api/db/history`, `/history/:id` | `requireAuth` | User assessment attempt history CRUD |
| `GET` / `POST` | `/api/db/mastery` | `requireAuth` | Upsert & list normalized topic mastery records (`topic_mastery_records`) |
| `GET` / `POST` | `/api/db/notes` | `requireAuth` | Paginated study notes persistence (`study_notes`) validated by `validateStudyNote` |
| `POST` | `/api/db/xp-transactions` | `requireAuth` | Append verified XP reward audit entries (`xp_transactions`) |
