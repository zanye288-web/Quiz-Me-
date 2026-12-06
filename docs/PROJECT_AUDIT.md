# Phase 0 — Complete Project Inspection & Code Quality Audit

**Application:** `Quiz-Me!` (AI-Powered Assessment, Study & Arcade Ecosystem)  
**Audit Scope:** Full read-only repository inspection (Phase 0, Steps 1 & 3)  
**Target Environment:** Port `3000` Node/Express + Vite SPA (Cloud Run Dev & Prod + Firebase + optional PostgreSQL/Supabase)

---

## 1. Step 1 — Complete Technical Stack & Architecture Inventory

### 1.1 Frontend Architecture
- **Core Stack:** React `19.0.1`, TypeScript `~5.8.2` (`tsconfig.json` strict/ESNext module resolution), Vite `6.2.3` (`@vitejs/plugin-react`), Tailwind CSS v4 (`@tailwindcss/vite` `4.1.14` + `autoprefixer`).
- **Entry & Routing:** Single-Page Application (`index.html` → `src/main.tsx` → `src/App.tsx`). **No external router** (`react-router` is not installed); navigation uses a centralized React state enum `DashboardTab` (**38 distinct tabs** defined in `src/components/DashboardSidebar.tsx`) plus URL query parameter peer-sharing detection (`detectSharedQuizInUrl()` in `src/utils/quizShare.ts`).
- **Code Splitting:** `App.tsx` (2,081 lines) uses `React.lazy()` and `Suspense` for heavy workspace views (`QuizRunner`, `QuestionAuthoringStudio`, `PastPapersHubView`, `ExamModeHubView`, `LearningIntelligenceHubView`, `FunArcadeHub`, `GamesArenaView`, `ClassroomWorkspaceView`, etc.), paired with Vite `manualChunks` (`vendor-firebase`, `vendor-charts`, `vendor-export`, `vendor-ui`, `vendor-supabase`).
- **State Management:** React Context + custom orchestration hooks + domain engines — no Redux/Zustand:
  - `src/context/AuthContext.tsx`: Firebase Google/anonymous/email auth state, guest preview session (`sessionStorage`), user profile & progression hydration, sync conflict recovery.
  - `src/context/ThemeContext.tsx` (3,547 lines): Design system tokens, 7 Design Systems (`linear`, `notion`, `vercel`, `stripe`, `framer`, `editorial_luxury`, `futuristic_cyber`), Visual Worlds, dark/light/scheduled modes, custom accent colors, 25+ typography presets, RTX glow controls.
  - `src/hooks/useQuizSession.ts` & `src/hooks/useLearningFlow.ts`: Active assessment session lifecycle, adaptive follow-up queuing, answer telemetry, and learning orchestrator transitions.
  - `src/domain/systemRegistry.ts`: Declarative capability metadata and tab/mode routing descriptors.

### 1.2 Backend Architecture
- **Runtime Server (`server.ts`):** Node.js + Express `4.21.2`.
  - **Development:** `tsx server.ts` mounts Vite (`vite.middlewares`) in-process on `0.0.0.0:3000`.
  - **Production:** `npm run build` compiles client assets to `dist/` via Vite and bundles `server.ts` via `esbuild` (`--platform=node --format=cjs --packages=external`) to `dist/server.cjs`, served by `NODE_ENV=production node dist/server.cjs`.
- **API Router (`server/apiRouter.ts`):** Mounts 7 modular route files under `/api`:
  1. `server/routes/systemRoutes.ts` (`/health`, `/config-status`, `/telemetry/*`)
  2. `server/routes/quizAiRoutes.ts` (`/generate-quiz`, `/generate-quiz-stream`, `/verify-quiz`, `/gemini/ingest-study-materials`, `/gemini/study-guide`, etc.)
  3. `server/routes/tutorRoutes.ts` (`/gemini/ask-tutor`, `/gemini/tutor-stream`, `/gemini/socratic-hint`, etc.)
  4. `server/routes/mediaAndExaminerRoutes.ts` (`/gemini/tts`, `/gemini/speech-to-text`, `/gemini/image-search`, `/gemini/music-studio`, `/gemini/visual-studio`, `/examiner/grade-written`, `/examiner/oral-eval`, `/examiner/audit-question`)
  5. `server/routes/liveAndFeedbackRoutes.ts` (`/live/*` room create/join/answer/state, `/suggestions`, `/moderation/*`)
  6. `server/routes/dbRoutes.ts` (`/db/bootstrap`, `/db/users/*`, `/db/quizzes/*`, `/db/history`, `/db/xp-transactions`, `/db/leaderboard`, `/db/study-notes`, etc.)
  7. `server/routes/questionBankRoutes.ts` (`/question-bank/*` CRUD, SM-2 exposure, bulk operations, quality validation, settings, JSON backup/restore)
- **Middleware (`server/securityMiddleware.ts` & `src/middleware/auth.ts`):**
  - Security headers (`X-Content-Type-Options`, `X-Frame-Options` compatibility for iFrame preview, CSP headers), CORS origin filtering, sliding-window in-memory rate limiters, and request sanitization.
  - `requireAuth`: Verifies Firebase ID Token (`Authorization: Bearer <token>`) via `firebase-admin` (`src/lib/firebase-admin.ts`).
  - `requireAuthOrGuestPreview`: Allows unauthenticated requests carrying `X-QuizMe-Preview: guest` header for preview/guest flows.

### 1.3 Persistence & Database Systems (4-Store Hybrid)
1. **Cloud Firestore (`src/lib/firebase.ts`, `src/services/firestore.ts`, `firestore.rules`, `firebase-blueprint.json`):**
   - Firebase Project `laughing-tempest-zlkcn`, Named Database `ai-studio-quizme-815be16e-9c9b-4c5a-96c0-f20f85384fcb`.
   - Client SDK configured with `experimentalForceLongPolling: true` and `ignoreUndefinedProperties: true`.
   - 13 collections/subcollections defined in `firebase-blueprint.json` + legacy root `quiz_likes` / `creator_follows` rules in `firestore.rules` (359 lines).
2. **PostgreSQL + Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`, `src/db/repository.ts`, `src/db/drizzle.config.ts`):**
   - `pg` `^8.23.1`, `drizzle-orm` `^0.45.4`, `drizzle-kit` `^0.31.11`.
   - 19 relational tables covering users, quizzes, history, XP ledger, social likes/comments/saves/follows, adaptive topic mastery, retention state, study notes, and normalized 5-table Question Bank (`question_bank_items`, `question_bank_versions`, `question_bank_exposures`, `question_bank_audit_logs`, `question_bank_settings`).
   - Gracefully degrades with HTTP `503 DATABASE_UNAVAILABLE` if `SQL_HOST`, `SQL_DB_NAME`, or `SQL_USER`/`PGUSER` are unset.
3. **Supabase Optional Mirror (`server/supabaseService.ts`, `src/services/supabaseService.ts`, `src/db/supabaseRepository.ts`):**
   - `@supabase/supabase-js` `^2.118.0`, gated on env vars, used optionally for SQL mirroring/CDC.
4. **Browser Local Storage / IndexedDB (`src/services/backgroundSyncService.ts` + feature utils):**
   - IndexedDB (`quizme_background_sync_db`) + `localStorage` outbox (`SYNC_OUTBOX_LOCAL_KEY`), plus isolated local persistence for Classrooms (`quizme_classrooms_v1`), Study Planner (`quizme_study_planner_*`), Syllabus Tracker (`quizme_syllabus_progress_v1`), Mistake Notebook, Arcade leaderboards, Coins/Achievements local caches, and Theme preferences.

### 1.4 AI, Media, Export & Workspace Integrations
- **AI Engine (`server/services/AIService.ts`, `server/services/ai/capabilityRouter.ts`, `server/geminiService.ts`):**
  - Uses official `@google/genai` `^3.4.0` SDK.
  - 8 routed capabilities (`quiz_generation`, `streaming_generation`, `study_tutor`, `examiner_grading`, `question_audit`, `ingestion_ocr`, `transcription`, `structured_repair`).
  - Model aliases mapped dynamically in `capabilityRouter.ts`: `gemini-4-hydrogen` (`PRIMARY_FAST`), `gemini-3.1-flash-lite` (`ULTRA_LITE`), `gemini-3.5-transcribe` (`TRANSCRIBE`).
  - Features SSE streaming, SHA-256 prompt/schema LRU+TTL cache (350 entries), exponential cooldown failover, and 1-shot malformed JSON repair.
- **File Upload & Processing:** Express JSON/multipart buffers supporting up to 10 files × 8 MB for PDF/image/text ingestion (`IngestStudio.tsx`, `QuizUploadModal.tsx`, `src/utils/quizUploader.ts`, worksheet OCR scan).
- **Document & Presentation Exports:** `jspdf` `^4.2.1`, `pptxgenjs` `^4.0.1`, custom Markdown/JSON/Doc/Print exporters (`quizExporter.ts`, `quizPdfExporter.ts`, `presentationExporter.ts`, `printablePaperQuizExporter.ts`).
- **Audio & Media:** `edge-tts-universal` `^1.4.0` server TTS + procedural Web Audio synthesizer (`src/utils/audioEngine.ts`, 3,353 lines) + deterministic chord/SVG builders in `mediaAndExaminerRoutes.ts`.
- **Google Workspace (`src/services/googleWorkspaceService.ts`):** Client-side OAuth popup via Firebase `GoogleAuthProvider` supporting Gmail, Google Classroom, Docs, Slides, Forms, Drive, Calendar, Tasks, and People/Contacts (in-memory token only).
- **PWA (`public/manifest.json`, `public/sw.js`):** Service worker caching `quizme-shell-v5` and `quizme-data-v5` with offline sync queue integration.

### 1.5 Dependencies, Build & Testing Infrastructure
- **Key Dependencies (`package.json`):** React 19, Express 4.21, `@google/genai`, `firebase` 12.18, `firebase-admin` 14.5, `drizzle-orm` + `pg`, `@supabase/supabase-js`, `lucide-react`, `motion`, `recharts`, `canvas-confetti`, `jspdf`, `pptxgenjs`, `edge-tts-universal`.
- **Dev Tooling & Scripts:** `npm run dev` (`tsx server.ts`), `npm run build` (`vite build && esbuild server.ts...`), `npm run lint` (`tsc --noEmit`), `npm run test` (`tsx src/tests/runTests.ts`).
- **Testing:** Custom Node/TSX harness running **31 unit/spec modules** (~690+ assertions) under `src/tests/`. No Vitest/Jest, React Testing Library, Supertest, Firebase Emulator test runner, or Playwright E2E suite installed.

---

## 2. Step 3 — Code Quality, Security, Performance & Accessibility Audit

### 2.1 Critical Security Vulnerabilities
1. **[CRITICAL] Unauthenticated Guest Access to Question Bank Admin & Backup Restore (`server/routes/questionBankRoutes.ts`):**
   - `questionBankRoutes.ts` applies `requireAuthOrGuestPreview` across Question Bank endpoints. Any unauthenticated client passing header `X-QuizMe-Preview: guest` can create, edit, bulk-delete, change global `questionBankSettings`, export the entire SQL Question Bank, and invoke `POST /api/question-bank/restore-backup` to mutate database records.
2. **[CRITICAL] Client-Authoritative XP, Gems, Coins & Badges (`firestore.rules` + `server/routes/dbRoutes.ts` + UI utils):**
   - `firestore.rules` permits signed-in clients to update `/users/{uid}` directly with bounded client-supplied deltas (up to `+5000 XP` / `+50` streak per write).
   - `/api/db/xp-transactions` accepts client-reported `xpDelta` and `verifiedEffort` flags without recomputing answers server-side against stored quiz keys.
   - Arcade coins (`MascotAvatar.tsx`) and badge awards (`AchievementsView.tsx`) persist primarily in browser `localStorage`, trivializing tampering.
3. **[HIGH] Firebase Admin SDK Credential Fragility (`src/lib/firebase-admin.ts`):**
   - Calls `initializeApp({ projectId })` without explicit service account credentials, relying purely on GCP Application Default Credentials (ADC). On environments without Workload Identity/ADC or Firebase Starter-Tier IAM restrictions, `verifyIdToken` in `requireAuth` fails, breaking `/api/db/*` and authenticated backend routes.
4. **[MEDIUM] Non-Persistent Security State & Environment Configuration Gaps:**
   - Suggestion rate limits and cooldown tracking (`liveAndFeedbackRoutes.ts`) live in volatile process memory Maps and reset on server restart.
   - `.env.example` documents only `GEMINI_API_KEY` and `APP_URL`, omitting all `SQL_*` / `PGUSER` Postgres vars, `SUPABASE_*` vars, `GOOGLE_CLOUD_*`, and `SUGGESTIONS_TARGET_EMAIL`.

### 2.2 Architecture, Code Hygiene & Maintainability Deficits
- **Monolithic Mega-Files ("God Modules"):** Roughly **48,000+ lines** (~36% of the entire `132,150`-line inspected codebase across `src/components`, `src/utils`, and `server`) reside in 16 oversized files:
  - `server/geminiService.ts` (**5,726 lines**) — prompts, schemas, AI calls, fallbacks, and parsers interleaved in one module.
  - `src/components/QuizRunner.tsx` (**5,001 lines**) — quiz state machine, timers, gamification animations, arcade effects, tools, and UI rendering coupled together.
  - `src/components/SettingsView.tsx` (**4,985 lines**) & `src/components/QuestionAuthoringStudio.tsx` (**4,959 lines**).
  - `src/components/PastPapersHubView.tsx` (**3,637 lines**), `src/components/GamesArenaView.tsx` (**3,596 lines**), `src/context/ThemeContext.tsx` (**3,547 lines**), `src/utils/audioEngine.ts` (**3,353 lines**), `src/components/IngestStudio.tsx` (**3,199 lines**).
  - `src/components/LearningHomeDashboard.tsx` (**2,531**), `MascotAvatar.tsx` (**2,498**), `GammaWorkspace.tsx` (**2,377**), `server/services/QuestionBankService.ts` (**2,318**), `QuestionBankAdminView.tsx` (**2,211**), `src/App.tsx` (**2,081**), `FunArcadeHub.tsx` (**2,010**).
- **Duplicate & Fragmented Components:**
  - **Settings:** `SettingsView.tsx` (4,985 lines) coexists with `SettingsModal.tsx` (796 lines) managing overlapping preferences.
  - **AI Tutor Surfaces:** 4 overlapping UI surfaces (`AskTutorDrawer.tsx`, `IntelligentTutorDrawer.tsx`, `InteractiveTutorLounge.tsx`, `QuizzieCompanionWidget.tsx`).
  - **Question Management:** `QuestionBankAdminView.tsx` (real Postgres bank) vs `QuestionIntelligenceView.tsx` (4-question hardcoded prototype with transient AI audit state).
  - **Leaderboards:** `GlobalLeaderboard.tsx` wraps `GlobalScholarsLeaderboard.tsx` while carrying separate fetch logic disconnected from `/api/db/leaderboard`.
  - **Arcade Modes:** Overlapping duel/survival logic split across `FunArcadeHub.tsx` and `GamesArenaView.tsx`.
- **Linting & Type Safety Blind Spots:**
  - `npm run lint` runs only `tsc --noEmit`. Even though `eslint` (`^10.15.0`) and `@firebase/eslint-plugin-security-rules` exist and `eslint.config.mjs` is present, **no ESLint command runs in `package.json`**, and neither TypeScript ESLint nor React Hooks/A11y lint plugins are configured.
  - Repo telemetry shows **`177` explicit `: any` annotations** and **`89` `console.log` statements** in application code.

### 2.3 Database, Sync & Performance Bottlenecks
- **4-Store Split-Brain Divergence:** User progression, quiz history, adaptive retention, and study notes replicate opportunistically across `localStorage`, Firestore, Drizzle PostgreSQL, and optionally Supabase without an authoritative reconciliation winner or uniform timestamps.
- **Volatile In-Memory Multiplayer & Moderation (`server/routes/liveAndFeedbackRoutes.ts`):**
  - `liveRoomsStore` uses an in-memory `Map` (4h TTL), `dispatchedSuggestionTickets` uses a capped 50-item array, and `moderationIncidentLogs` uses a capped 50-item array. Cloud Run restarts or multi-instance horizontal scaling erase active multiplayer rooms and moderation audit trails.
  - `src/services/liveSession.ts` mixes optimistic `localStorage`, `BroadcastChannel`, 1-second HTTP polling to Express, and fire-and-forget Firestore writes (`.catch(() => {})`), creating race conditions under latency.
- **Supabase DDL Drift:** `server/supabaseService.ts` initializes 6 tables with column mismatches against Drizzle (`users.streak_days` vs `users.streak`; `quizzes.title` vs `quizzes.quiz_title`) and lacks `user_progression`, `user_achievements`, and Question Bank tables that `src/services/supabaseService.ts` and `dbRoutes.ts` reference.
- **Missing Server-Side Pagination & Search Indexing:** Several community/history endpoints load full collections into client memory before filtering/sorting, creating performance degradation as user history and quiz catalogs grow.

### 2.4 Validation, Error Handling, Responsive Design & Accessibility
- **Missing Boundary Schema Validation:** Express route handlers mostly perform ad-hoc `typeof` / property checks rather than declarative `zod` or JSON-Schema middleware validation, risking unhandled edge-case payloads on `/api/db/*` and `/api/question-bank/*`.
- **Silent Failure Paths:** Non-blocking sync wrappers (`backgroundSyncService.ts`, `liveSession.ts`) frequently swallow Firestore/DB errors cleanly in UI, making silent data-loss hard to diagnose for users beyond offline queue counters.
- **Responsive Design Risks:** Dense multi-pane workspaces (`QuizRunner.tsx`, `QuestionAuthoringStudio.tsx`, `FunArcadeHub.tsx` split-screen Versus mode, `DashboardSidebar.tsx` with 38 tabs) carry high visual complexity on narrow viewports (`<768px`), requiring strict responsive breakpoints and scroll containment audits during decomposition.
- **Accessibility (WCAG 2.1 AA) Deficit:** Telemetry found only **`106` `aria-label` or `role=` attributes across 100+ React UI components**, indicating widespread clickable `<div>`/`<span>` controls lacking keyboard focus rings, `aria-live` announcements for quiz timers/score updates, semantic landmarks, and reduced-motion fallbacks outside theme presets.
