# Phase 0 — Dependency-Aware Development Roadmap

**Scope:** Phase 0, Steps 7 & 8 — Sequenced transformation plan from current `Quiz-Me!` codebase to the 10-engine professional learning ecosystem.  
**Core Principle:** Preserve and refactor every working feature (`QuizRunner`, `ExamModeHub`, `QuestionBankService`, `AIService`, 5 Arcade Modes, Google Workspace OAuth, PWA) rather than rebuilding from zero. **No Phase 1+ code is written during Phase 0.**

---

## Phase Overview & Sequencing

| Phase | Name | Target Engines | Primary Exit Criteria |
|---|---|---|---|
| **Phase 0** | Inspection, Audit & Blueprint | All 10 | **Completed** — All 8 docs authored; zero source edits |
| **Phase 1** | Application Architecture, Security & Infrastructure *(Complete)* | Identity, Data, Security, Ops | **Completed** — Modular `/server/infra`, `/api/v1`, RBAC Q-Bank lock, Passkeys/MFA/Recovery, Migrations/Backups/Storage, Ops & Security UIs |
| **Phase 2** | Monolith Decomposition & Data Reconciliation | Data, Content, Theme | Top 4 God-files split; Drizzle migrations active; Supabase DDL aligned/retired; Zod validation on APIs |
| **Phase 3** | Content Engine & AI Engine Modularization | Content, AI | Unified Tutor drawer; modular `geminiService`; token ledger; Draft/Review workflow; QTI/CSV export |
| **Phase 4** | Learning Intelligence & Exam Modernization | Learning, Media | Live Knowledge Graph (real mastery); DB Study Planner & Syllabus; BKT/IRT calibration; Object media storage |
| **Phase 5** | Server-Authoritative Engagement & Competitive Arcade | Engagement | Server-verified XP/Coins/Badges; verified Arcade leaderboards; unified Global Leaderboard |
| **Phase 6** | Persistent Collaboration, Classrooms, Tournaments & Spectator | Collaboration | DB + SSE/WS Live Rooms; DB Classrooms & Presence; 1v1 ELO; Bracketed Tournaments; Spectator Mode |
| **Phase 7** | External Integrations & Administration Governance | Integration, Admin | Persisted Moderation/Feedback Console; AI BI Dashboard; Google Classroom Sync; LTI 1.3; Org Multi-Tenancy |
| **Phase 8** | Accessibility (WCAG 2.1 AA), Performance & Full QA Signoff | Cross-Cutting | ARIA/Keyboard full pass; Responsive audit; E2E & Rules Emulator CI green |

---

## Detailed Phase Breakdown (Mapped to Existing Modules)

### Phase 1 — Security, Identity & Hygiene Foundations
- **Lock Question Bank Routes:** Replace `requireAuthOrGuestPreview` in `server/routes/questionBankRoutes.ts` with `requireAuth` + `requireRole('teacher', 'moderator', 'admin')` for reads/edits and `super_admin` for `/restore-backup`.
- **Identity & RBAC Claims:** Update `src/lib/firebase-admin.ts` to accept `FIREBASE_SERVICE_ACCOUNT_JSON` (with ADC fallback) and replace hardcoded email `zanye288@gmail.com` in `firestore.rules` and server routes with claims/DB roles (`user_roles`).
- **Environment & Tooling:** Document all `SQL_*`, `PGUSER`, `SUPABASE_*`, and Firebase vars in `.env.example`; wire ESLint (`typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `@firebase/eslint-plugin-security-rules`) into `npm run lint`; add `zod` middleware validation on Express routes.

### Phase 2 — Monolith Decomposition & Canonical Data Engine
- **Data Engine:** Generate initial baseline Drizzle SQL migrations (`drizzle-kit generate`) covering existing 19 tables without touching user data; fix `drizzle.config.ts` vs `src/db/index.ts` env var alignment; resolve `server/supabaseService.ts` vs `src/services/supabaseService.ts` schema drift; build idempotent `localStorage`→SQL user backfill endpoint (`/api/db/migrate-local-state`).
- **Modularize Mega-Files (No Behavioral Regressions):**
  - `src/context/ThemeContext.tsx` (3,547L) → extract `themePresets.ts`, `designSystemTokens.ts`, `typographyConfig.ts`.
  - `src/components/SettingsView.tsx` (4,985L) & `SettingsModal.tsx` (796L) → consolidate into modular `<SettingsShell>` sections.
  - `src/components/QuizRunner.tsx` (5,001L) → split into `useQuizRunnerEngine`, `QuestionRenderer`, `ExamToolkitDock`, `ArcadeOverlays`, `QuizResultsSummary`.
  - `src/components/QuestionAuthoringStudio.tsx` (4,959L) → split into `AuthoringEditor`, `QuestionTypeFields/*`, `DraftManager`.

### Phase 3 — Content Engine & AI Engine Upgrade
- **Content Engine:** Retire duplicate `QuestionIntelligenceView.tsx` (4 hardcoded items) by merging its UI insights into `QuestionBankAdminView` & Teacher Library; add Draft→Review→Published states, curriculum taxonomy tags (`curriculum_standards`), and QTI 2.1/3.0 + CSV + Anki `.apkg` exporters alongside existing JSON/PDF/PPTX/Print tools.
- **AI Engine:** Decompose `server/geminiService.ts` (5,726L) into domain services (`quizGeneratorService`, `tutorConversationService`, `examinerGradingService`, `ingestOcrService`, `questionValidationService`); merge the 4 overlapping Tutor UIs (`AskTutorDrawer`, `IntelligentTutorDrawer`, `InteractiveTutorLounge`, `QuizzieCompanionWidget`) into one unified context-aware `TutorWorkspace`; add `ai_usage_ledger` metering.

### Phase 4 — Learning Engine & Media Engine Modernization
- **Fix Visual-Only Prototypes:**
  - Replace hardcoded `DOMAIN_NODES` in `KnowledgeDependencyGraphView.tsx` with live `topic_mastery_records` + prerequisite edges.
  - Migrate `AdaptiveStudyPlannerView.tsx` and `SyllabusTrackerView.tsx` from `localStorage` to PostgreSQL/Firestore sync.
  - Persist `ExamModeHubView` / `WrittenAnswerExaminer` / `OralExaminationStudio` rubric breakdowns in `question_attempt_logs`.
- **Calibrated Adaptive Learning:** Upgrade `adaptiveLearningEngine.ts` with server-persisted BKT/IRT difficulty & discrimination updates per question item.
- **Media Engine:** Modularize `src/utils/audioEngine.ts` (3,353L); route uploaded worksheets and generated media to object storage (`media_assets`); accurately label deterministic Web Audio/SVG helpers vs generative AI outputs.

### Phase 5 — Server-Authoritative Engagement & Competitive Arcade
- **Anti-Cheat Scoring:** Deprecate client-trusted XP payloads on `/api/db/xp-transactions` and tighten `firestore.rules` `/users/{uid}` progression fields; calculate XP, Coins, Gems, Streak updates, and Badges server-side in `POST /api/learning/submit`.
- **Arcade Persistence:** Persist `FunArcadeHub` (Endless, Boss Battle, Speedrun, Treasure Hunt, Last Student Standing) runs to `arcade_runs` with server timing plausibility checks; unify `GlobalLeaderboard.tsx` + `GlobalScholarsLeaderboard.tsx` on paginated `/api/db/leaderboard`.

### Phase 6 — Collaboration, Classrooms, Tournaments & Spectator Mode
- **Durable Realtime Rooms:** Replace `liveRoomsStore` RAM `Map` and 1s HTTP polling in `liveAndFeedbackRoutes.ts` / `liveSession.ts` with Postgres/Firestore-persisted `live_sessions` + SSE/WebSocket push updates.
- **Real Classrooms & Presence:** Migrate `ClassroomWorkspaceView.tsx` from `localStorage` to `classrooms`, `classroom_members`, `assignments`, and `assignment_submissions`; replace no-op stubs in `classroomPresenceService.ts` with real Firestore/SSE presence.
- **Net-New Competitive Features:** Implement **Spectator Mode** (`LiveSessionRoom` observer stream + reactions), **1v1 Ranked Matchmaking** (ELO queue over Live Engine + Versus UI), and **Bracketed Tournament Mode** (single/double elimination, scheduled heats, trophies).

### Phase 7 — Integration Engine & Administration Console
- **Administration Engine:** Move `dispatchedSuggestionTickets` and `moderationIncidentLogs` out of 50-item RAM arrays into `feedback_tickets`, `moderation_incidents`, and `admin_audit_logs`; build role-gated Admin BI Console (AI cost/latency charts, flag queue, feature flags, Org tenant controls).
- **Integration Engine:** Extend client-side Google Workspace OAuth (`googleWorkspaceService.ts`) with real Google Classroom roster & gradebook sync; implement LTI 1.3 Provider (Canvas/Moodle/Blackboard), `.ics` calendar feeds, and signed outbound webhooks.

### Phase 8 — Accessibility, Performance & Production Readiness
- **WCAG 2.1 AA Compliance:** Remediate low ARIA density (currently 106 ARIA/role attrs across 100+ components), enforce keyboard navigation across all 38 tabs & QuizRunner question types, add `aria-live` announcements for timers/arcade events, and verify high-contrast across all 7 themes.
- **Mobile & Viewport Polish:** Audit responsive layouts (`<768px`) for `QuizRunner`, `QuestionAuthoringStudio`, `FunArcadeHub` split-screen Versus, and `DashboardSidebar`.
- **Full QA Gate:** Pass Playwright E2E, Firestore Rules Emulator tests, API Supertest integration suite, and load benchmarks prior to production launch.
