# Phase 0 — Technical, Security & Operational Risk Register

**Scope:** Phase 0, Step 8 — Empirical risk inventory discovered during codebase inspection, scored by Severity, Likelihood, and Blast Radius, with actionable mitigations.

---

## 1. Risk Summary Matrix

| ID | Risk Title | Category | Severity | Likelihood | Blast Radius | Mitigating Phase / Status |
|---|---|---|---|---|---|---|
| **R-01** | Unauthenticated Guest Access to Question Bank Admin & DB Restore | Security / Auth | **CRITICAL** | **High** | Full SQL Question Bank compromise / overwrite | **MITIGATED in Phase 1** (`questionBankRoutes.ts` locked to `requireAuth` + RBAC) |
| **R-02** | Client-Authoritative XP, Coins, Badges & Speedrun Spoofing | Security / Integrity | **CRITICAL** | **High** | Leaderboards, Economy, Ranks, Certification trust | Phase 5 |
| **R-03** | Multi-Store Split-Brain (`localStorage` vs Firestore vs Postgres vs Supabase) | Data Safety | **HIGH** | **High** | Silent progress loss, inconsistent stats across devices | Phase 2 |
| **R-04** | Firebase Admin ADC Failure / Starter-Tier IAM Outage on `/api/db/*` | Availability / Auth | **HIGH** | **Medium-High** | All authenticated backend APIs return 401/500 | **MITIGATED in Phase 1** (`FIREBASE_SERVICE_ACCOUNT_JSON` + ADC fallback) |
| **R-05** | Volatile In-Memory Multiplayer Rooms, Feedback & Moderation Logs | Availability / Data Loss | **HIGH** | **High** | Live quizzes wipe on deploy/scale; lost incident logs | Phase 6 / 7 |
| **R-06** | Monolithic Mega-Files (16 files >2k lines; 48k+ LOC coupled) | Maintainability / Velocity | **HIGH** | **High** | Regression cascades, merge conflicts, slow builds | Phase 2 / 3 |
| **R-07** | Hardcoded Personal Admin Email (`zanye288@gmail.com`) in `firestore.rules` | Governance / Security | **HIGH** | **Medium** | Single point of admin failure; zero org/moderator RBAC | **PARTIALLY MITIGATED in Phase 1** (Backend RBAC in `permissions.ts`; Firestore claims pending Phase 2+) |
| **R-08** | Supabase DDL & `.env.example` Configuration Drift | Operations / Deploy | **MEDIUM-HIGH** | **High** | Broken fresh environments & failing Supabase writes | **PARTIALLY MITIGATED in Phase 1** (`.env.example` updated; Supabase DDL alignment in Phase 2) |
| **R-09** | Zero E2E, Express API, or Firestore Rules Emulator Automated Tests | Quality Assurance | **MEDIUM-HIGH** | **High** | Undetected regressions on deploy & rules changes | Phase 1–8 |
| **R-10** | Visual-Only Prototypes Misrepresented as Complete (`KnowledgeGraph`, `Classroom`) | Product Trust | **MEDIUM** | **Medium** | Users see static `42%` mastery nodes / offline-only classes | Phase 4 / 6 |
| **R-11** | AI Cost/Quota Exhaustion & Unmetered Multimodal Uploads | Financial / Reliability | **MEDIUM** | **Medium** | Unexpected Gemini API billing spikes or 429 outages | Phase 3 |
| **R-12** | Severe WCAG Accessibility Deficit (`106` ARIA attrs in 100+ components) | Compliance / UX | **MEDIUM** | **High** | Excludes keyboard/screen-reader learners & schools | Phase 8 |
| **R-13** | Google Workspace Client OAuth Unverified App / Token Reload Loss | Integration UX | **MEDIUM** | **Medium** | Users re-prompted after page refresh; Google verification needed for scale | Phase 7 |

---

## 2. Detailed Risk Analysis & Mitigation Controls

### R-01: Question Bank Guest Preview Bypass (`server/routes/questionBankRoutes.ts`)
- **Finding:** `questionBankRoutes.ts` mounts `requireAuthOrGuestPreview` on CRUD, bulk-delete, settings update, full export, and `POST /api/question-bank/restore-backup`. Any anonymous HTTP caller adding header `X-QuizMe-Preview: guest` bypasses user authentication.
- **Mitigation:** Immediately switch all Question Bank routes to `requireAuth` + role enforcement (`teacher`/`moderator`/`admin` for bank authoring; `super_admin` + dry-run confirmation for `restore-backup`). Restrict guest users strictly to public read-only sample quizzes.

### R-02: Client-Controlled Gamification & Economy State (`firestore.rules`, `dbRoutes.ts`)
- **Finding:** Clients can write up to `+5000 XP` per Firestore update to `/users/{uid}`, submit arbitrary `xpDelta`/`verifiedEffort` payloads to `/api/db/xp-transactions`, and mutate Coins/Badges in `localStorage`.
- **Mitigation:** Introduce authoritative `POST /api/learning/submit` grading against persisted answer keys, compute XP/Coins/Streak/Badges server-side inside SQL transactions, enforce plausibility bounds on Speedrun durations, and lock down client writes to progression fields in `firestore.rules`.

### R-03: 4-Store Split-Brain & Local-Only Silos
- **Finding:** Classrooms, Study Planner, Syllabus Tracker, Mistake Notebook, and Arcade Coins stay trapped in `localStorage` while Profile/Quizzes write across Firestore, PostgreSQL, and mismatched Supabase tables without deterministic conflict precedence.
- **Mitigation:** Establish PostgreSQL as canonical ledger for relational/analytical data and Firestore strictly for realtime sync caches, implement deterministic `updatedAt`/`syncVersion` reconciliation, and run non-destructive idempotent backfill for existing user `localStorage` data before migration.

### R-04: Firebase Admin SDK Credential Fragility (`src/lib/firebase-admin.ts`)
- **Finding:** `initializeApp({ projectId })` expects ambient GCP ADC credentials. Environments lacking ADC or constrained by Firebase Starter-Tier IAM fail token verification on backend routes.
- **Mitigation:** Support `FIREBASE_SERVICE_ACCOUNT_JSON` secret injection cleanly alongside ADC, expose explicit auth subsystem health in `/api/health`, and verify token validation during CI smoke checks.

### R-05: Volatile In-Memory Server State (`server/routes/liveAndFeedbackRoutes.ts`)
- **Finding:** Active live quiz rooms (`liveRoomsStore` Map), user suggestion tickets (max 50), and moderation logs (max 50) evaporate on process restart and break across multi-instance Cloud Run autoscaling.
- **Mitigation:** Move `live_sessions`, `feedback_tickets`, and `moderation_incidents` into PostgreSQL (+ Firestore realtime mirror for active room ticks) and replace 1s polling with SSE/WebSocket rooms.

### R-06: God-Module Coupling (48,000+ Lines Across 16 Files)
- **Finding:** `server/geminiService.ts` (5,726L), `QuizRunner.tsx` (5,001L), `SettingsView.tsx` (4,985L), `QuestionAuthoringStudio.tsx` (4,959L), `PastPapersHubView.tsx` (3,637L), `GamesArenaView.tsx` (3,596L), `ThemeContext.tsx` (3,547L), and `audioEngine.ts` (3,353L) concentrate unrelated concerns in single files.
- **Mitigation:** Enforce strict file-size decomposition budgets (<400–600 lines per component/service) during Phase 2–3 refactors with snapshot/integration tests protecting existing behavior.

### R-07 & R-08: Governance & Deployment Config Drift
- **Finding:** Hardcoded admin email (`zanye288@gmail.com`) prevents team delegation; `.env.example` omits `SQL_*`, `PGUSER`, and `SUPABASE_*`; `server/supabaseService.ts` SQL column names mismatch Drizzle.
- **Mitigation:** Move RBAC to `user_roles` + Firebase custom claims, update `.env.example` with full validated config schema, and reconcile or deprecate unused Supabase sync cleanly.

### R-09 through R-13: QA, Product Honesty, AI Quotas, A11y & OAuth Verification
- **Mitigations:**
  - Wire Vitest/Supertest/Playwright + Firebase Emulator into CI before shipping Phase 2+ refactors.
  - Replace hardcoded `DOMAIN_NODES` in `KnowledgeDependencyGraphView` and offline `ClassroomWorkspace` in Phases 4 & 6.
  - Enforce `ai_usage_ledger` per-user/guest daily token quotas alongside existing SHA-256 caching.
  - Execute a dedicated WCAG 2.1 AA accessibility & responsive pass in Phase 8 (semantic buttons, `aria-live` quiz feedback, focus traps, contrast checks).
  - Document Google Workspace OAuth consent-screen verification milestones early for public multi-school rollout.
