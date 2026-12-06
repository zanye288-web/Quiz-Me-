# Phase 0 — Target 10-Engine Architectural Blueprint

**Design Philosophy:** Preserve the existing **modular TypeScript React 19 + Vite + Express + Cloud Firestore + Drizzle PostgreSQL** stack. Decompose monolithic files into clean domain modules ("modular monolith") rather than introducing unnecessary microservices, message brokers, or full framework rewrites.

---

## 1. High-Level System Topology

```
+-----------------------------------------------------------------------------------+
|                        CLIENT APPLICATION (React 19 + Vite + PWA)                 |
|  [Shell & Theme Engine]  [38-Tab Lazy Workspace]  [IndexedDB Offline Outbox + SW] |
|  [Google Workspace Client OAuth Popup (9 APIs)]   [Realtime SSE / WS + Firestore] |
+------------------------------------+----------------------------------------------+
                                     | HTTPS / SSE / WebSocket / Firebase SDK
                                     v
+-----------------------------------------------------------------------------------+
|                    MODULAR EXPRESS GATEWAY (server.ts, Port 3000)                 |
|  [Security Middleware: Helmet-style headers, CORS, Rate Limit, Zod Validation]    |
|  [Identity Guard: Firebase JWT + RBAC Role Resolver + Guest Sandbox Isolator]     |
+--------+------------------+-------------------+-------------------+---------------+
         |                  |                   |                   |
         v                  v                   v                   v
+----------------+ +-----------------+ +-----------------+ +------------------------+
| 1. Identity    | | 3. Content      | | 4. Learning     | | 6. Collaboration       |
| 10. Admin      | | 5. AI Engine    | | 8. Engagement   | | 7. Media & 9. Integ.   |
+--------+-------+ +--------+--------+ +--------+--------+ +-----------+------------+
         |                  |                   |                      |
         +------------------+-------------------+----------------------+
                            |
                            v
+-----------------------------------------------------------------------------------+
|                          2. UNIFIED DATA ENGINE                                   |
|  [PostgreSQL + Drizzle ORM: Authoritative Relational Ledger, Bank, Analytics]     |
|  [Cloud Firestore: Realtime Rooms, Presence, Live Classroom Feeds, Notifications] |
|  [Object Storage (GCS/Firebase Storage): Uploaded Docs, Audio, Generated Media]   |
+-----------------------------------------------------------------------------------+
```

---

## 2. Detailed Specification of the 10 Domain Engines

### Engine 1: Identity Engine
- **Responsibility:** Authentication, session continuity, guest sandbox isolation, multi-role RBAC (`student`, `teacher`, `moderator`, `org_admin`, `super_admin`), multi-tenant school/organization membership, and age/consent compliance.
- **Preserved Assets:** `src/context/AuthContext.tsx`, `src/lib/firebase.ts`, `src/middleware/auth.ts`, Firestore `/public_profiles/{uid}` vs `/users/{uid}` PII separation.
- **Target Architecture:**
  - Replace hardcoded admin email checks (`zanye288@gmail.com`) with Firebase Custom Claims synced from PostgreSQL `user_roles` / `org_memberships`.
  - Strictly separate `requireAuth` (verified JWT), `requireRole(...)` (RBAC), and `allowGuestSandbox` (read-only/ephemeral client state—**never** valid for DB writes, Question Bank mutations, or exports).
  - Harden `src/lib/firebase-admin.ts` to support explicit service-account JSON (`FIREBASE_SERVICE_ACCOUNT_JSON`) alongside ADC fallback so `verifyIdToken` never breaks on restricted hosts.

### Engine 2: Data Engine
- **Responsibility:** Single-source-of-truth governance across PostgreSQL, Cloud Firestore, IndexedDB/localStorage, and optional Supabase CDC; migrations, backups, GDPR export/erasure, and conflict-free offline sync.
- **Preserved Assets:** `src/db/schema.ts`, `src/db/repository.ts`, `src/services/firestore.ts`, `src/services/backgroundSyncService.ts`.
- **Ownership Boundary (Eliminating Split-Brain):**
  - **PostgreSQL (Drizzle)** = Canonical System of Record for Users/Roles, Question Bank, Verified XP Ledger, Quiz Attempts & Question Telemetry, Classrooms/Assignments/Submissions, Tournaments, Audit Logs, and BI Analytics.
  - **Cloud Firestore** = Low-latency Realtime State & Mobile Sync Cache for Active Live Rooms, Classroom Presence/Cursors, Real-time Notifications, and Offline-resilient User Profile/Saved Quiz mirrors synced via server checkpoints.
  - **IndexedDB (`quizme_background_sync_db`)** = Resilient offline action outbox replaying idempotently (via `idempotencyKey`) to Express APIs on reconnect.
  - **Supabase** = Optional external analytical mirror driven solely from server repository hooks (or disabled cleanly if unused), eliminating client-side direct table drift.

### Engine 3: Content Engine
- **Responsibility:** Multi-format authoring, draft versioning, Question Bank lifecycle, curriculum standards alignment, import/export pipelines, and peer/moderator review workflows.
- **Preserved Assets:** `QuestionBankService.ts`, `questionFormatHelpers.ts`, `quizUploader.ts`, `quizExporter.ts`, `quizPdfExporter.ts`, `presentationExporter.ts`, `printablePaperQuizExporter.ts`.
- **Target Refactor:**
  - Split `QuestionAuthoringStudio.tsx` (4,959 lines) into: `AuthoringToolbar`, `QuestionTypeEditorRegistry` (pluggable per question format), `QuizMetadataPanel`, `DraftAutosaveService`, and `PublishReviewModal`.
  - Retire duplicate `QuestionIntelligenceView.tsx` by integrating its AI audit badge view directly into `QuestionBankAdminView` + Teacher Library.
  - Add standardized QTI 2.1/3.0, CSV bulk template, and Anki `.apkg` adapters under `src/utils/exporters/` & `server/services/content/`.

### Engine 4: Learning Engine
- **Responsibility:** Assessment execution (`QuizRunner`), Exam Simulation, Calibrated Adaptive Engine (IRT + SM-2 + BKT), Written/Oral grading, Knowledge Dependency Graph, Study Planner, and Mistake Notebook.
- **Preserved Assets:** `useQuizSession.ts`, `useLearningFlow.ts`, `learningOrchestrator.ts`, `ExamModeHubView.tsx`, `WrittenAnswerExaminer.tsx`, `OralExaminationStudio.tsx`, `AnnualStudyHeatmap.tsx`, `DiagnosticMasteryHeatmapModal.tsx`.
- **Target Refactor:**
  - Decompose `QuizRunner.tsx` (5,001 lines) into `QuizSessionController` (pure state/timer hook), `QuestionRenderer`, `ExamToolkitDock` (calculator/dictionary/scratchpad), `ArcadeFeedbackOverlay` (streak fire/confetti), and `ResultsSummaryView`.
  - Replace hardcoded `DOMAIN_NODES` in `KnowledgeDependencyGraphView.tsx` with SQL/Firestore-backed `topic_mastery_records` + curriculum prerequisite edges.
  - Move `AdaptiveStudyPlannerView` and `SyllabusTrackerView` persistence from `localStorage` to `/api/db/study-plans` and `/api/db/syllabi`.

### Engine 5: AI Engine
- **Responsibility:** Model routing, prompt governance, RAG grounding over Question Bank/Study Notes, streaming generation, automated independent question validation, written/oral evaluation, and per-tenant quota/cost control.
- **Preserved Assets:** `server/services/AIService.ts`, `server/services/ai/capabilityRouter.ts`, `server/services/QuestionQualityService.ts`.
- **Target Refactor:**
  - Break `server/geminiService.ts` (5,726 lines) into cohesive capability services under `server/services/ai/`:
    - `quizGeneratorService.ts`
    - `studyGuideAndIngestService.ts`
    - `tutorConversationService.ts`
    - `examinerGradingService.ts`
    - `questionValidationService.ts`
    - `promptSchemas.ts`
  - Unify the 4 frontend Tutor drawers (`AskTutorDrawer`, `IntelligentTutorDrawer`, `InteractiveTutorLounge`, `QuizzieCompanionWidget`) around a single shared `useTutorSession` hook and unified drawer/lounge presentation modes.
  - Add token-accounting middleware writing usage metrics to `ai_usage_ledger`.

### Engine 6: Collaboration Engine
- **Responsibility:** Persistent Live Multiplayer, Real-time Classroom Workspaces & Assignments, 1v1 Ranked Matchmaking, Bracketed Tournaments, and Spectator Mode.
- **Preserved Assets:** `live/LiveSessionHub.tsx`, `live/LiveSessionRoom.tsx`, `ClassroomWorkspaceView.tsx`, `FunArcadeHub.tsx` Versus split-screen.
- **Target Architecture:**
  - Replace in-memory `liveRoomsStore` (`Map`) and 1s HTTP polling with **Server-Sent Events (SSE) + PostgreSQL/Firestore-backed room state** (upgradable cleanly to `ws` WebSockets attached to the Express HTTP server on port `3000`).
  - Migrate `ClassroomWorkspaceView` from `localStorage` to SQL tables (`classrooms`, `classroom_members`, `assignments`, `submissions`) + Firestore live classroom feeds, activating real presence in `classroomPresenceService.ts`.
  - Implement server-orchestrated `TournamentService` (brackets, seeds, round timers) and `Spectator` role permissions in `LiveSessionRoom`.

### Engine 7: Media Engine
- **Responsibility:** Text-to-Speech, Speech-to-Text, OCR worksheet digitization, focus soundscapes/SFX, visual diagram rendering, and binary asset storage.
- **Preserved Assets:** `edge-tts-universal`, `server/routes/mediaAndExaminerRoutes.ts`, `src/utils/audioEngine.ts`.
- **Target Refactor:**
  - Modularize `audioEngine.ts` (3,353 lines) into `soundEffects.ts`, `ambientSynth.ts`, and `ttsPlayback.ts`.
  - Clearly differentiate procedural Web Audio / SVG helpers from generative AI media; store user-uploaded OCR worksheets and generated diagram/audio assets in signed cloud object storage rather than inline base64 strings inside quiz JSON documents.

### Engine 8: Engagement Engine
- **Responsibility:** Server-authoritative XP, Levels/Ascension, Coins/Gems Store, Mascot Customization, Badges/Quests, Streak Shields, Arcade 5 Modes, and Cohort/Global Leaderboards.
- **Preserved Assets:** `xpIntegrity.ts`, `levelingSystem.ts`, `ascensionEngine.ts`, `badges.ts`, `MascotAvatar.tsx`, `FunArcadeHub.tsx` (Endless, Boss Battle, Speedrun, Treasure Hunt, Last Student Standing), `DailyLearningStreak`.
- **Target Hardening:**
  - Shift XP, Coins, Speedrun times, and Achievement unlocks from client requests to **server-verified completion endpoints** (`POST /api/learning/sessions/:id/submit`) that recompute score deltas against question keys and apply atomic SQL ledger transactions before syncing snapshots to Firestore.
  - Unify `GlobalLeaderboard.tsx` + `GlobalScholarsLeaderboard.tsx` around paginated `/api/db/leaderboard` queries.

### Engine 9: Integration Engine
- **Responsibility:** 1st-party Google Workspace integration (9 APIs), LTI 1.3 LMS compatibility (Canvas/Moodle/Blackboard), Google Classroom roster/gradebook push, `.ics` calendar exports, and webhooks.
- **Preserved Assets:** `src/services/googleWorkspaceService.ts` (client-side OAuth per AI Studio runtime rules).
- **Target Enhancements:**
  - Keep Google Workspace OAuth strictly client-side (no server secrets), adding silent token-refresh UX prompts and per-feature incremental scope requests.
  - Add server-side LTI 1.3 OIDC login/JWKS endpoints, outbound signed webhook dispatcher, and read-only `.ics` study schedule feed tokens.

### Engine 10: Administration Engine
- **Responsibility:** RBAC-locked Admin Console, Moderation & Feedback Queues, AI Cost/Latency Observability, Feature Flags, Audit Trails, and Organization Management.
- **Preserved Assets:** `QuestionBankAdminView.tsx`, `systemRoutes.ts`.
- **Target Architecture:**
  - Consolidate admin workflows under role-gated tabs (`org_admin` / `super_admin` / `moderator`).
  - Move `dispatchedSuggestionTickets` and `moderationIncidentLogs` out of 50-item server RAM arrays into PostgreSQL (`feedback_tickets`, `moderation_incidents`, `admin_audit_logs`) with triage workflow states (`open`, `in_review`, `resolved`, `dismissed`).

---

## 3. Inter-Engine Data & Control Flow

1. **Assessment Flow (Learning ↔ Content ↔ AI ↔ Data ↔ Engagement):**
   - `Content Engine` serves curated or Bank-selected quiz items (or `AI Engine` generates + `QuestionQualityService` validates).
   - `Learning Engine` (`QuizRunner`) streams telemetry & candidate answers to backend `/api/learning/submit`.
   - `Engagement Engine` computes authoritative XP/Coins/Streak/Badges inside a `Data Engine` SQL transaction (`xp_transactions` + `question_attempt_logs` + `topic_mastery_records`), then emits a realtime profile snapshot to Firestore.
2. **Classroom & Tournament Flow (Identity ↔ Collaboration ↔ Learning ↔ Integration):**
   - `Identity Engine` verifies Teacher/Org claims → `Collaboration Engine` schedules an Assignment or Live Tournament → Students submit via `Learning Engine` → Gradebook updates flow out through `Integration Engine` (Google Classroom / LTI 1.3).
3. **Governance Flow (Admin ↔ AI ↔ Content ↔ Data):**
   - Users flag questionable AI items or submit feedback → `Administration Engine` persists incident to SQL → Moderators quarantine or edit the item in `Content Engine` (`question_bank_items`), writing an immutable record in `admin_audit_logs`.
