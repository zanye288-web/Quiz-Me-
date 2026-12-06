# Phase 0 — Feature & Engine Dependency Map

**Scope:** Phase 0, Step 7 — Dependency-aware Directed Acyclic Graph (DAG) across the 10 engines and ~150-feature roadmap, establishing the safest execution order rather than arbitrary feature numbering.

---

## 1. Master Engine Dependency Graph (DAG)

```
                         [FOUNDATION LAYER — MUST COMPLETE FIRST]
   +---------------------------------------------------------------------------+
   | P1.A Security & Env Fixes     -->   P1.B Identity Engine (RBAC + Auth)    |
   | (Lock Question Bank routes,         (Firebase Admin Creds, Custom Claims, |
   |  Document .env.example,              Orgs, Strict Guest Sandbox)          |
   |  Zod boundary validation)                     |                           |
   +-----------------------------------------------+---------------------------+
                                                   v
                         +-----------------------------------+
                         | P2. Data Engine Canonicalization  |
                         | (PG Migrations, Supabase Align,   |
                         |  Split-Brain Precedence, Outbox)  |
                         +-----------------+-----------------+
                                           |
          +--------------------------------+--------------------------------+
          |                                |                                |
          v                                v                                v
+--------------------+           +--------------------+           +--------------------+
| P3.A Content Engine|           | P3.B AI Engine     |           | P4.A Media Engine  |
| (Split Authoring   |           | (Split 5,726L      |           | (Split audioEngine,|
|  Studio, Drafts,   |<--------->|  geminiService,    |           |  Object Storage,   |
|  QTI/CSV, Standards|           |  Token Ledger,     |           |  Real Diagram/SVG) |
+---------+----------+           |  Unified Tutor UI) |           +---------+----------+
          |                      +---------+----------+                     |
          |                                |                                |
          +--------------------------------+--------------------------------+
                                           |
                                           v
                    +---------------------------------------------+
                    | P4.B Learning Engine Modernization          |
                    | (Split 5,001L QuizRunner, IRT/BKT Adaptive, |
                    |  Live Knowledge Graph, DB Study Planner)    |
                    +----------------------+----------------------+
                                           |
                  +------------------------+------------------------+
                  |                                                 |
                  v                                                 v
+-----------------------------------+             +-----------------------------------+
| P5. Engagement Engine Hardening   |             | P6. Collaboration Engine          |
| (Server-Verified XP/Coins/Badges, |<----------->| (Persistent Live Rooms + SSE/WS,  |
|  Arcade Anti-Cheat & Leaderboards)|             |  DB Classrooms, 1v1 Ranked,       |
+-----------------+-----------------+             |  Tournaments, Spectator Mode)     |
                  |                               +-----------------+-----------------+
                  |                                                 |
                  +------------------------+------------------------+
                                           |
                  +------------------------+------------------------+
                  |                                                 |
                  v                                                 v
+-----------------------------------+             +-----------------------------------+
| P7. Integration Engine            |             | P8. Administration Engine         |
| (Google Classroom Roster Sync,    |             | (Unified Admin Console, Persisted |
|  LTI 1.3 LMS, Webhooks, ICS Feeds)|             |  Moderation/Feedback, AI BI/Flags)|
+-----------------------------------+             +-----------------------------------+
```

---

## 2. Critical Blocking Dependencies (Why Sequence Matters)

| Prerequisite Item | Blocks Downstream Features | Why Naive Ordering Would Break |
|---|---|---|
| **1. Lock `/api/question-bank/*` RBAC & fix `firebase-admin` ADC** (`QuestionBankRoutes`, `src/lib/firebase-admin.ts`) | **All** Admin Console, Content Workflows, Teacher Authoring, Backup Restore | Adding new bank, org, or classroom APIs before RBAC & JWT verification are reliable exposes sensitive writes to `X-QuizMe-Preview: guest` or fails auth entirely on Starter-Tier environments. |
| **2. Canonical Data Engine & Drizzle Migration Pipeline** (`src/db/schema.ts`, `drizzle.config.ts`, `supabaseService.ts`) | Persisted Classrooms, Study Planner, Tournaments, XP Ledger, Moderation Tickets | Building Classrooms or Tournaments on `localStorage` or volatile server `Map`s forces a second rewrite when multi-user sync is turned on. |
| **3. Monolith Decomposition (`QuizRunner`, `QuestionAuthoringStudio`, `geminiService`, `ThemeContext`)** | New Question Types, IRT Adaptive Loops, Spectator UI, Team Authoring, Accessibility fixes | Editing 5,000-line God modules simultaneously causes constant merge conflicts, broken theme alignment, and fragile regression cascades. |
| **4. Unified `Learning Engine` Submission Pipeline (`POST /api/learning/submit`)** | Server-Authoritative XP/Coins, Badges, Speedrun Leaderboards, Ranked 1v1 ELO, Classroom Auto-Grading | Implementing Ranked 1v1, Tournaments, or Anti-Cheat Arcade while XP/Scores remain client-calculated invites trivial leaderboard manipulation. |
| **5. `Media Engine` Cloud Asset Storage (`media_assets`)** | Audio/Video Question Prompts, Persistent Worksheet OCR Scans, Custom Avatar Uploads | Embedding large binary media inside Firestore 1 MB quiz docs or SQL JSONB columns triggers document size limits and severe query bloat. |
| **6. Persistent `Collaboration` Session State (DB + SSE/WS)** | **Spectator Mode**, **Tournament Brackets**, Real-time Classroom Presence, Ranked 1v1 | Both Spectator Mode and Multi-round Tournaments depend on shared durable room state pushed cleanly without 1s polling race conditions. |
| **7. `Identity` Organizations & `Collaboration` Classrooms/Assignments** | **Integration Engine** (Google Classroom Roster/Gradebook Sync, LTI 1.3) | External LMS sync has nowhere durable to land until `organizations`, `classrooms`, `assignments`, and `submissions` tables exist. |
| **8. `AI Usage Ledger` + Persisted `Moderation`/`Feedback` Tables** | **Administration Engine** (AI Cost Dashboards, Triage Queues, Audit Trails) | Admin observability panels cannot show real metrics while feedback and moderation logs live in 50-item RAM arrays. |

---

## 3. Feature-Cluster Execution Order Inside Key Engines

### 3.1 Learning & Adaptive Cluster
1. Decompose `QuizRunner.tsx` into `QuizSessionController` + `QuestionRenderer` + `ResultsSummaryView`.
2. Route all completed quizzes/exams/arcade sessions through server `/api/learning/submit` + log `question_attempt_logs`.
3. Migrate `AdaptiveStudyPlannerView` & `SyllabusTrackerView` from `localStorage` to SQL.
4. Connect `KnowledgeDependencyGraphView` to real `topic_mastery_records` (replacing hardcoded `DOMAIN_NODES`).
5. Layer IRT/BKT difficulty calibration over populated `question_attempt_logs`.

### 3.2 Multiplayer & Competitive Cluster
1. Replace `liveRoomsStore` RAM `Map` with Postgres + Firestore-synced `live_sessions`.
2. Add SSE/WebSocket push channel on Express server (falling back gracefully to polling only if blocked).
3. Harden **Live Quiz Room** reconnection & turn state.
4. Layer **Spectator Mode** (`role: 'spectator'`, read-only projection).
5. Layer **1v1 Ranked Matchmaking & ELO** (reusing `FunArcadeHub` Versus UI + Live Engine).
6. Layer **Bracketed Tournament Mode** (Scheduler → Seeding → Multi-round Live Rooms → Podium).
