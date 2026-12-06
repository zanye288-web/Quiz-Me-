# Phase 0 — Database, Schema, Synchronization & Data Safety Audit

**Scope:** Phase 0, Step 6 — Comprehensive audit of Cloud Firestore, PostgreSQL (Drizzle ORM), Supabase mirror, and Browser Storage (`localStorage`/`IndexedDB`), identifying split-brain risks, missing tables, migration strategy, backups, retention, sync, and access control.  
**Data Safety Mandate:** **Never delete or overwrite existing user data.** All schema evolutions must be strictly additive and backward-compatible with automated backfill scripts.

---

## 1. Current Persistence Inventory (4 Storage Layers)

### 1.1 Cloud Firestore (`firebase-blueprint.json` + `firestore.rules`)
- **Database Instance:** Named database `ai-studio-quizme-815be16e-9c9b-4c5a-96c0-f20f85384fcb` in project `laughing-tempest-zlkcn`.
- **Collections (13 Blueprint Paths + 2 Legacy Root Paths):**
  1. `/users/{userId}` — Private `UserProfile` (email, academic/assessment settings, stats, XP, gems, coins, streak, badges, unlocked mascots).
  2. `/users/{userId}/history/{recordId}` — `QuizHistoryRecord` (score, answers, `quizData` snapshot, timing).
  3. `/users/{userId}/favorites/{favoriteId}` — Starred presets.
  4. `/users/{userId}/savedQuizzes/{quizId}` — Bookmarked quizzes.
  5. `/users/{userId}/adaptive_state/{docId}` — `RetentionState` (topicMastery, dailyMissions, flexible streak shields, weeklyChallenges, learningGoals, notifications, telemetry).
  6. `/users/{userId}/following/{creatorId}` — Creator subscriptions.
  7. `/users/{userId}/study_notes/{noteId}` — Saved Markdown study guides.
  8. `/users/{userId}/xp_transactions/{txId}` — Client-logged XP audit records.
  9. `/public_profiles/{userId}` — PII-stripped leaderboard/community view.
  10. `/quizzes/{quizId}` — Shared & user-authored quizzes (`isPublic`, counts, AI verification metadata).
  11. `/quizzes/{quizId}/comments/{commentId}` — Quiz discussion comments.
  12. `/quizzes/{quizId}/likes/{likeUserId}` — Subcollection likes.
  13. `/live_sessions/{roomCode}` — Live multiplayer scoreboard snapshot.
  14. **Legacy Root Collections (in `firestore.rules`, absent from `firebase-blueprint.json`):** `/quiz_likes/{likeId}` and `/creator_follows/{followId}`.

### 1.2 PostgreSQL + Drizzle ORM (`src/db/schema.ts` — 19 Tables)
1. **Users & Progression:** `users`, `user_progression`, `user_achievements`, `xp_transactions`.
2. **Quizzes & Social:** `quizzes`, `quiz_history`, `quiz_likes`, `quiz_comments`, `quiz_saves`, `creator_follows`.
3. **Adaptive & Study:** `topic_mastery_records`, `user_retention_state`, `study_notes`.
4. **Question Bank Subsystem (5 Tables):** `question_bank_items`, `question_bank_versions`, `question_bank_exposures` (SM-2 per user), `question_bank_audit_logs`, `question_bank_settings`.
5. **Telemetry / Attempts:** `question_attempt_logs` (or normalized attempt tracking).
- **Config Caveat (`src/db/drizzle.config.ts` vs `src/db/index.ts`):** `drizzle.config.ts` expects `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD`, whereas runtime `src/db/index.ts` checks `SQL_HOST && SQL_DB_NAME && (SQL_USER || PGUSER)`. Neither set is documented in `.env.example`.

### 1.3 Supabase (`server/supabaseService.ts` vs `src/services/supabaseService.ts`)
- **Schema Divergence Found:** Bootstrap DDL in `server/supabaseService.ts` creates only **6 tables** (`users`, `quizzes`, `quiz_history`, `quiz_likes`, `quiz_saves`, `quiz_comments`) with mismatched column names (`users.streak_days` vs Drizzle `users.streak`; `quizzes.title` vs Drizzle `quizzes.quiz_title`). Meanwhile client `src/services/supabaseService.ts` attempts reads/writes against `user_progression` and `user_achievements`, which are absent from `server/supabaseService.ts` DDL.

### 1.4 Browser Storage (`localStorage` + `IndexedDB`)
- `IndexedDB` (`quizme_background_sync_db`) + `localStorage` (`SYNC_OUTBOX_LOCAL_KEY`): Pending background sync operations.
- **Unreplicated Local-Only Keys:** `quizme_classrooms_v1`, `quizme_assignments_v1`, `quizme_submissions_v1`, `quizme_study_planner_config_v1`, `quizme_study_planner_schedule_v1`, `quizme_syllabus_progress_v1`, Mistake Notebook entries, Arcade local scores/coins, and active theme customization.

---

## 2. Critical Data & Schema Issues Identified

1. **Multi-Store Split-Brain & Duplicate Data:**
   - User progression (`xp`, `level`, `streak`, `coins`), `quiz_history`, and `study_notes` exist simultaneously in Firestore, Postgres, Supabase, and `localStorage`, without deterministic server timestamps or conflict precedence.
   - Legacy Firestore collections (`/quiz_likes`, `/creator_follows`) overlap with subcollections (`/quizzes/{id}/likes`, `/users/{uid}/following`) and SQL tables (`quiz_likes`, `creator_follows`).
2. **Volatile Server RAM State Acting as Database:**
   - Live multiplayer rooms (`liveRoomsStore` Map in `liveAndFeedbackRoutes.ts`), suggestion tickets (50-item array), and moderation incident logs (50-item array) are lost on every restart/redeploy.
3. **Firestore Security Rules Weaknesses (`firestore.rules`):**
   - Clients can directly increment `/users/{uid}` `xp` by up to `+5000` and `streak` by `+50` per write—enabling client-side progression tampering.
   - Admin checks rely on a hardcoded personal email (`zanye288@gmail.com`) instead of custom claims / RBAC role records.
   - `/live_sessions/{roomCode}` allows broad authenticated updates without atomic turn/answer validation.
4. **Missing Relational Indexes & Pagination Enforcement:**
   - Heavy client queries (e.g., loading user history, public quiz catalogs, or leaderboard aggregations) risk full-collection/table scans without composite indexes on `(user_id, created_at DESC)`, `(is_public, likes_count DESC)`, and `(subject, difficulty, status)`.
5. **Unverified Schema Migration Pipeline:**
   - `src/db/repository.ts` runs ad-hoc/bootstrap checks while formal versioned Drizzle SQL migrations (`drizzle/migrations/*`) are not enforced in startup/CI scripts.

---

## 3. Required Additive Schema Additions (Phase 1+)

All additions below must be introduced via **additive Drizzle migrations (`CREATE TABLE IF NOT EXISTS` / `ADD COLUMN ... NULL` or default)** with zero destructive `DROP` operations:

1. **Identity & Multi-Tenancy (Engine 1):**
   - `organizations` (`id`, `name`, `slug`, `plan_tier`, `settings_json`, `created_at`)
   - `organization_memberships` (`id`, `org_id`, `user_id`, `role`, `status`, `invited_by`, `joined_at`)
   - `user_roles` / `admin_audit_logs` (`id`, `actor_id`, `action`, `target_type`, `target_id`, `diff_json`, `created_at`)
2. **Classroom & Collaboration (Engine 6):**
   - `classrooms` (`id`, `org_id`, `teacher_id`, `name`, `subject`, `join_code`, `archived_at`, `created_at`)
   - `classroom_members` (`classroom_id`, `user_id`, `role`, `joined_at`)
   - `assignments` (`id`, `classroom_id`, `quiz_id`, `title`, `due_at`, `settings_json`, `created_at`)
   - `assignment_submissions` (`id`, `assignment_id`, `user_id`, `history_id`, `score`, `status`, `graded_by`, `feedback`, `submitted_at`)
   - `live_sessions` & `live_session_participants` (migrating volatile RAM `liveRoomsStore` to persistent DB + realtime cache)
   - `tournaments`, `tournament_participants`, `tournament_matches` (net-new Tournament Mode)
3. **Learning, Content & Media (Engines 3, 4, 7):**
   - `curriculum_standards` & `question_standard_mappings`
   - `study_plans`, `study_tasks`, `syllabus_progress` (migrating `localStorage` Planner & Syllabus Tracker)
   - `question_attempt_logs` enrichment (`rubric_breakdown_json`, `response_time_ms`, `mode`)
   - `media_assets` (`id`, `owner_id`, `mime_type`, `storage_key`, `bytes`, `checksum`, `created_at`)
4. **Engagement, AI & Governance (Engines 5, 8, 10):**
   - `arcade_runs` (`id`, `user_id`, `mode`, `score`, `duration_ms`, `wave_reached`, `verified`, `created_at`)
   - `ai_usage_ledger` (`id`, `user_id`, `org_id`, `capability`, `model`, `prompt_tokens`, `output_tokens`, `cached`, `latency_ms`, `created_at`)
   - `feedback_tickets` & `moderation_incidents` (migrating volatile RAM 50-item arrays)
   - `feature_flags` (`key`, `enabled`, `rollout_pct`, `rules_json`, `updated_at`)

---

## 4. Migration, Backup, Retention, Sync & Access Control Plan

### 4.1 Zero-Data-Loss Migration Strategy
1. **Phase A (Dual-Read / Additive DDL):** Apply additive Postgres migrations (`drizzle-kit generate` + `migrate`); align or deprecate mismatched Supabase DDL; keep existing Firestore reads active.
2. **Phase B (Non-Destructive Client Outbox Backfill):** Add a one-time idempotent migration banner/service for signed-in users that reads existing `localStorage` Classrooms, Study Planner tasks, Syllabus progress, Mistake Notebook, and Coins, pushes them to `/api/db/migrate-local-state` with deterministic UUIDs, and marks `local_migrated_v1 = true` **without wiping local keys until server ACK**.
3. **Phase C (Legacy Firestore Consolidation):** Background script copies `/quiz_likes` and `/creator_follows` into canonical `/quizzes/{id}/likes` and `/users/{uid}/following` before locking legacy rules read-only.

### 4.2 Backups & Point-in-Time Recovery
- **PostgreSQL:** Enable automated daily Cloud SQL snapshots + 7-day PITR (point-in-time recovery) WAL retention; restrict existing `/api/question-bank/restore-backup` strictly to `super_admin` and require dry-run diff preview before commit.
- **Firestore:** Schedule daily GCS exports (`gcloud firestore export`) covering `/users`, `/quizzes`, and `/public_profiles`.

### 4.3 Data Retention & Privacy Compliance
- **Live Multiplayer Rooms:** Auto-archive finished `live_sessions` metadata (summary/scores) after 24h; purge ephemeral per-tick answer payloads after 30 days.
- **AI Usage & Audit Logs:** Retain `admin_audit_logs` ≥ 2 years; anonymize or aggregate `ai_usage_ledger` telemetry after 90 days.
- **GDPR / FERPA Erasure:** Automated cascade delete (`DELETE /api/db/users/me`) purging private `/users/{uid}` subtrees, SQL PII rows, and uploaded `media_assets`, while preserving anonymized Question Bank contributions (`author_id = 'deleted-user'`).

### 4.4 Synchronization & Conflict Resolution Rules
- **Authoritative Server Timestamp (`updatedAt` + `syncVersion`):** Progression (`xp`, `level`, `coins`, `streak`) MUST never overwrite higher server state via stale client offline caches; client deltas submit idempotent `transactionId` events, and server recomputes final totals.
- **Firestore Mirroring:** Express backend (via hardened `firebase-admin` or deterministic client refresh token) pushes authoritative progression snapshots to `/users/{uid}` and `/public_profiles/{uid}` on session completion.

### 4.5 Access Control Hardening
- Strip `requireAuthOrGuestPreview` from all write/admin/export endpoints in `questionBankRoutes.ts`; enforce `requireRole('teacher' | 'moderator' | 'admin')` for writes and `super_admin` for `/restore-backup`.
- Tighten `firestore.rules` so `/users/{uid}` XP/level/coins/badges fields are **read-only from client writes** once backend scoring endpoints are live, leaving only safe preference fields (`savedSettings`, `mascotTheme`, UI onboarding flags) client-writable.
