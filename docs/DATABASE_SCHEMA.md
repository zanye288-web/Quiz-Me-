# Quiz-Me! 2.0 — Database & Persistence Architecture

Quiz-Me! uses a dual-persistence model combining **Cloud Firestore** (primary real-time client sync and authentication-scoped documents) with **PostgreSQL via Drizzle ORM** (optional relational persistence, indexed queries, and leaderboard aggregations) plus a resilient browser **offline outbox** (`src/services/backgroundSyncService.ts`).

---

## 1. PostgreSQL Schema (`src/db/schema.ts`)

Relational tables are initialized safely in `src/db/index.ts`. If `DATABASE_URL` is absent, `isDatabaseConfigured()` returns `false` and `/api/db/*` endpoints fail cleanly with `503 DATABASE_UNAVAILABLE` rather than crashing server startup.

### Core Tables
1. **`users`**
   - PK: `id` (Firebase UID)
   - Fields: `email`, `displayName`, `photoUrl`, `role`, `streak`, `hearts`, `maxHearts`, `xp`, `gems`, `level`, `quizzesCompleted`, `totalCorrect`, `totalQuestions`, `badges` (`jsonb`), `academicProfile` (`jsonb`), timestamps.
   - Index: `idx_users_xp_desc` (`xp`).
2. **`quizzes`**
   - PK: `id`
   - Fields: `creatorId`, `creatorName`, `quizTitle`, `summary`, `difficulty`, `persona`, `questions` (`jsonb`), `studyGuide` (`jsonb`), `isPublic`, `tags` (`jsonb`), `likesCount`, `commentsCount`, `savesCount`, `createdAt`.
   - Indexes: `idx_quizzes_creator_uid`, `idx_quizzes_public_created` (`isPublic`, `createdAt`).
3. **`quiz_history`**
   - PK: `id`
   - Fields: `userId`, `quizTitle`, `score`, `total`, `percentage`, `timeSpentSeconds`, `xpEarned`, `difficulty`, `persona`, `quizData` (`jsonb`), `answers` (`jsonb`), `createdAt`.
   - Index: `idx_quiz_history_user_created` (`userId`, `createdAt`).
4. **Community Interactions**: `quiz_likes` (`uidx_quiz_likes_quiz_user`), `quiz_saves` (`uidx_quiz_saves_user_quiz`), `quiz_comments` (`idx_quiz_comments_quiz_created`), `favorites` (`uidx_favorites_user_preset`), `followed_creators` (`uidx_followed_creators_pair`).

### Normalized Quiz-Me! 2.0 Educational Entities
5. **`topic_mastery_records`**
   - Stores server-backed 5-stage mastery records per `(userId, subject, topic)`.
   - Fields: `stage`, `masteryPercent`, `confidenceScore`, `questionsAttempted`, `correctAnswers`, `revisionIntervalDays`, `nextRevisionDueAt`, `updatedAt`.
   - Index: `idx_topic_mastery_user_subject`.
6. **`study_notes`**
   - Stores Markdown study notes, subject/topic taxonomy, `examFormat`, and `keyTakeaways` (`jsonb`).
   - Index: `idx_study_notes_user_updated`.
7. **`xp_transactions`**
   - Immutable audit ledger (`sourceType`, `sourceId`, `xpDelta`, `gemsDelta`, `verifiedEffort`, `createdAt`).
   - Index: `idx_xp_transactions_user_created`.
8. **`learning_sessions`**
   - Activity session tracking (`activityType`, `subject`, `topic`, `durationSeconds`, `interrupted`, `startedAt`, `completedAt`).

### Repository Safety (`src/db/repository.ts`)
- All queries enforce explicit `limit` and `offset` clamping (`1..100` for lists, `<=200` for mastery lookups).
- Profile updates explicitly exclude client-mutable privilege escalation fields (e.g., `role`).
- Ownership checks verify `record.userId === authenticatedUid` before mutating or deleting user-owned records.

---

## 2. Cloud Firestore Blueprint & Security Rules

Schemas live in `firebase-blueprint.json` and access rules are enforced server-side in `firestore.rules`:

- **Private Profile**: `/users/{userId}` — strictly owner-readable/writable (`isOwner(userId)`), prevents client `role: 'admin'` self-assignment (`isValidRole`), bounds `xp` and `streak` deltas per write, and rejects unknown fields (`hasOnly(...)`).
- **Public Profile Projection**: `/public_profiles/{userId}` — explicitly forbids `'email' in data`, allowing safe leaderboard queries without exposing PII.
- **User Subcollections**:
  - `/users/{userId}/history/{recordId}` (owner read/write, admin audit read)
  - `/users/{userId}/favorites/{favoriteId}`
  - `/users/{userId}/savedQuizzes/{quizId}`
  - `/users/{userId}/adaptive_state/{docId}` (`RetentionState`)
  - `/users/{userId}/following/{creatorId}`
  - `/users/{userId}/study_notes/{noteId}` (`StudyNote`)
  - `/users/{userId}/xp_transactions/{txId}` (`XPTransaction`, immutable `update`/`delete: if false`)
- **Quizzes & Community**: `/quizzes/{quizId}` (`isValidQuizCreate` enforces `creatorId == request.auth.uid`, valid bounded question list, and zero initial social counters), plus `/comments/{commentId}` and `/likes/{likeUserId}`.
- **Live Multiplayer Sessions**: `/live_sessions/{roomCode}` with host ownership and bounded participant updates.
- **Default Fail-Closed Catch-All**: `match /{document=**} { allow read, write: if false; }`.
