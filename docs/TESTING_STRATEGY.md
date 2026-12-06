# Phase 0 — Testing & Quality Assurance Strategy

**Scope:** Phase 0, Step 8 — Inventory of existing test coverage, critical blind spots, target test pyramid, mock/emulator harnesses, and CI quality gates for the 10-engine transformation.

---

## 1. Current Testing & Linting Infrastructure Audit

### 1.1 Existing Automated Tests (`npm run test` → `tsx src/tests/runTests.ts`)
The repository currently executes **31 sequential TypeScript test modules** via a custom Node/TSX runner (~690+ assertions) without an external test framework:
- **Domain & Core Logic:** `domain.test.ts`, `learningOrchestrator.test.ts`, `retentionSystem.test.ts`, `ascension.test.ts`, `analyticsAndForms.test.ts`
- **AI & Services:** `aiEngine.test.ts`, `aiIntelligenceOverhaul.test.ts`, `aiServiceLayer.test.ts`, `backgroundSync.test.ts`, `supabase.test.ts`
- **Security & Rules Specs:** `securityHardening.test.ts`, `firestoreRulesSpec.test.ts`, `guestPreviewMode.test.ts`, `publicBetaReadiness.test.ts`
- **UI/Theme/Feature Specs:** `themeAndTypography.test.ts`, `phase2ThemeContrast.test.ts`, `phase3Typography.test.ts`, `visualWorlds.test.ts`, `cardDecorationEngine.test.ts`, `rtxGlowDefaults.test.ts`, `motionPresets.test.ts`, `mascotSystem.test.ts`, `audioEngine.test.ts`, `voiceCalcDictionary.test.ts`, `tutorialPrefs.test.ts`, `questionBankAndDesignPlaytest.test.ts`, `stepFOverhaul.test.ts`, `classroomPresence.test.ts`, `uiAndPersistenceOverhaul.test.ts`, `dailyStreakAndVersus.test.ts`, `arcadeFiveModes.test.ts`

### 1.2 Critical QA & Linting Gaps Discovered
1. **Incomplete Static Analysis (`npm run lint`):**
   - `package.json` maps `"lint": "tsc --noEmit"` only. Although `eslint` and `@firebase/eslint-plugin-security-rules` are installed and `eslint.config.mjs` exists, **ESLint never executes in `npm run lint`**, and no TypeScript, React Hooks, or JSX Accessibility (`jsx-a11y`) rules are configured (`177` `: any` annotations and `89` `console.log` calls exist unchecked).
2. **Zero React Component / DOM Tests:** No `@testing-library/react` or `jsdom` tests verify rendering, hooks, forms, or accessibility on `QuizRunner`, `QuestionAuthoringStudio`, `SettingsView`, or `FunArcadeHub`.
3. **Zero Express HTTP Integration Tests:** No `supertest` suite verifies status codes, auth rejection (`401`/`403`), guest isolation, or PostgreSQL transactions across `/api/question-bank/*`, `/api/db/*`, `/api/live/*`, or `/api/gemini/*`. *(Notice this blind spot allowed `requireAuthOrGuestPreview` on Question Bank CRUD/restore to slip into production code!)*
4. **Static-Only Firestore Rules Check:** `firestoreRulesSpec.test.ts` checks rules specifications via file assertions rather than executing live read/write probes against the **Firebase Firestore Rules Emulator** (`@firebase/rules-unit-testing`).
5. **Zero SQL Migration & Concurrency Tests:** No automated test runs `drizzle-kit` migrations cleanly against an ephemeral Postgres container or tests concurrent XP/Leaderboard transaction safety.
6. **Zero Browser End-to-End (E2E) Tests:** No Playwright suite validates authentication, quiz execution, split-screen Versus, live multiplayer sync, PWA offline fallback, or mobile viewport fit.

---

## 2. Target Test Pyramid & Framework Upgrades (Phase 1+)

```
                   /\
                  /  \       E2E Smoke & Critical Flows (Playwright) — ~10%
                 /----\      (Auth, Quiz Run, Question Bank RBAC, Live Room, Offline Sync)
                /      \
               /--------\    Integration & Contract Tests (Vitest + Supertest + Emulators) — ~30%
              /          \   (Express Routes, Postgres/Drizzle, Firestore Rules Emulator, SSE/WS)
             /------------\
            /              \ Unit & Component Tests (Vitest + React Testing Library + Axe) — ~60%
           /________________\(Adapters, IRT/BKT, Scoring, QuizRunner subcomponents, A11y checks)
```

### Recommended Tooling Additions (Deferred to Phase 1)
- **Unit & Integration Runner:** Migrate/wrap the 31 existing `src/tests/*.test.ts` suites under **Vitest** (preserving all 690+ existing assertions while gaining parallel execution, coverage reporting, and DOM mocking).
- **UI & A11y Testing:** `@testing-library/react`, `@testing-library/user-event`, and `vitest-axe` / `axe-core` for automated WCAG landmark/ARIA validation.
- **API & Auth Testing:** `supertest` testing every route in `server/apiRouter.ts` with mocked Firebase Admin JWTs across roles (`guest`, `student`, `teacher`, `moderator`, `admin`).
- **Database & Security Rules:** Testcontainer / local Postgres migration tests + `@firebase/rules-unit-testing` against Firestore Emulator on `firestore.rules`.
- **E2E Suite:** Playwright across Desktop (`1440×900`) and Mobile (`390×844`) viewports.

---

## 3. Engine-Specific Verification Plans

| Engine | Automated Test Scope | Key Failure Scenarios to Cover |
|---|---|---|
| **Identity & Admin** | Auth middleware unit tests + Supertest RBAC matrix | Reject `X-QuizMe-Preview: guest` on `/api/question-bank/*`, `/restore-backup`, and `/api/admin/*` (`401`/`403`); verify Org isolation |
| **Data Engine** | Postgres migration idempotency + sync conflict unit tests + Rules Emulator | Verify additive migrations preserve existing user rows; verify stale offline timestamps never overwrite newer server XP/progression |
| **Content Engine** | Question parser/exporter round-trip tests (JSON, MD, QTI, CSV) + Bank CRUD integration | Deduplication hashing, SM-2 exposure updates, invalid schema rejection via Zod (`400`) |
| **Learning Engine** | QuizRunner state machine tests + BKT/IRT math property tests + Graph query tests | Deferred exam grading, timer expiry submission, Knowledge Graph fetching real mastery (no hardcoded `42%` fallback) |
| **AI Engine** | Deterministic mock `@google/genai` client + contract tests for JSON repair & SSE | Model fallback (`PRIMARY_FAST` → `ULTRA_LITE`), cache hit/miss keys, rate-limit `429` graceful UI error, token ledger logging |
| **Collaboration Engine** | Multi-client SSE/WebSocket concurrency + Rules Emulator tests | Host disconnect recovery, spectator read-only enforcement (cannot submit answers), tournament bracket advancement race conditions |
| **Engagement Engine** | Server scoring invariants + transaction concurrency tests | Impossible Speedrun timing rejected, duplicate `idempotencyKey` XP transactions ignored, badge unlock idempotency |
| **UI / A11y / Theme** | RTL render tests across light/dark + 7 Design Systems + `axe-core` | Keyboard-only navigation across tabs/questions, color contrast thresholds, zero horizontal overflow on `390px` viewport |

---

## 4. CI Quality Gates (Required Before Any Production Merge)

1. **Gate 1 — Typecheck & Real Lint:** `tsc --noEmit` + `eslint .` (covering TypeScript, React Hooks, `jsx-a11y`, and `@firebase/security-rules`) passes with 0 errors.
2. **Gate 2 — Unit + Integration + Migration Suite:** 100% pass rate on all unit tests, Express RBAC/API Supertest suite, and ephemeral Postgres Drizzle migration tests.
3. **Gate 3 — Firestore Security Rules Emulator Suite:** 100% pass rate verifying guest isolation, cross-tenant privacy, and read-only protection on server-managed progression fields.
4. **Gate 4 — Production Build Verification:** `npm run build` (`vite build` + `esbuild server.ts`) succeeds cleanly with bundle size budgets enforced.
5. **Gate 5 — Playwright E2E Smoke (Pre-Release):** Core journeys (Login/Guest Sandbox → Quiz Generation → Quiz Run → Results/Streak → Live Room Join) pass across desktop & mobile viewports with zero console/page errors and zero critical `axe-core` violations.
