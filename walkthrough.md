# Security Summary

Following a repository-wide audit across the backend API routes, PostgreSQL/Drizzle persistence layer, Firestore security rules, file storage, outbound webhooks, and client presentation exporters, the following risks were identified and resolved:

1. **Header-Based Actor Spoofing in Teacher & School Workspaces (`server/routes/teacherWorkspaceRoutes.ts`, `server/routes/schoolSystemRoutes.ts`)**
   - **Risk:** Unauthenticated callers using the guest preview header (`X-QuizMe-Preview: guest`) could supply custom `x-quizme-actor-id` and `x-quizme-actor-name` headers to impersonate another teacher, principal, or administrator and read or modify their workspace state.
   - **Fix:** Removed header-based actor overrides on production routes. Unauthenticated preview callers are locked strictly to fixed preview identities (`preview_teacher` and `preview_principal`), while real user identities are derived exclusively from verified authentication tokens.

2. **Missing Role Guards & Cross-User Exposure Spoofing in Question Bank (`server/routes/questionBankRoutes.ts`)**
   - **Risk:** Authenticated students could call `POST /question-bank/questions/bulk-action` or `POST /question-bank/questions/:id/restore/:versionId` without question-management privileges, and callers of `/assemble-quiz` or `/exposure` could pass another learner's `userId` in the request body.
   - **Fix:** Registered `requireQbManager` (`CAN_MANAGE_QUESTIONS`) middleware on both mutation routes and bound `/assemble-quiz` and `/exposure` strictly to the authenticated caller's `req.user.uid`.

3. **SQL Mass-Assignment, Private Quiz Exposure & Cross-User Ownership Bypass (`src/db/repository.ts`, `server/routes/dbRoutes.ts`)**
   - **Risk:** `POST /db/profile` and `POST /db/quizzes` forwarded unwhitelisted fields, allowing callers to set privileged fields such as `role: 'admin'`, inflated XP/currency values, or `isTopCreator`/`aiVerified` flags. Additionally, private quizzes could be fetched by ID without an ownership check, and `saveUserStudyNote` / `saveQuizHistory` could overwrite or collide with another user's records by ID.
   - **Fix:** Added strict field whitelists, safe role restrictions, bounded progression deltas, private-quiz ownership enforcement on `GET /db/quizzes/:id` and `GET /db/quizzes/:id/comments`, and ownership checks before note/history upserts.

4. **Firestore Subcollection Visibility, Shared Live Session Overwrites & Supabase History RLS (`firestore.rules`, `server/supabaseService.ts`)**
   - **Risk:** Any signed-in user could read comments/likes belonging to private quizzes, any live quiz participant could overwrite peer participant scores/answers in `live_sessions/{roomCode}`, and the generated Supabase SQL policy allowed public reads of `quiz_history`.
   - **Fix:** Scoped `/quizzes/{quizId}/comments` and `/quizzes/{quizId}/likes` reads to the parent quiz's `isPublic` or creator ownership, restricted non-host participant updates in `live_sessions` strictly to the caller's own `[request.auth.uid]` key, and locked the Supabase `quiz_history` read policy to `auth.uid()::text = user_id`.

5. **File Storage Path Traversal Boundary (`server/infra/fileStorage.ts`)**
   - **Risk:** `readFileWithVerification` and `deleteFile` checked `diskPath.startsWith(this.baseDir)` without a trailing directory separator, allowing sibling directory prefix bypass if `diskName` were tampered with.
   - **Fix:** Normalized with `path.resolve(this.baseDir, meta.diskName)` and enforced `diskPath.startsWith(this.baseDir + path.sep)`.

6. **Webhook Redirection & Outbound URL Checks (`server/services/dataIntegrationsEngine.ts`)**
   - **Risk:** Outbound webhook delivery could follow HTTP 30x redirects from a public URL into internal/loopback services.
   - **Fix:** Added an explicit `isSafeExternalHttpUrl(url)` check right before `fetch` in `defaultWebhookTransport` and configured `redirect: 'error'`.

7. **Unauthenticated Live Room Enumeration & Unbounded Store (`server/routes/liveAndFeedbackRoutes.ts`)**
   - **Risk:** `GET /live/rooms` and `GET /live/room/:roomCode` could be queried without authentication or rate limiting, and the in-memory room map had no maximum cap.
   - **Fix:** Enforced `requireAuthOrGuestPreview` + `searchRateLimiter` on room reads, added an LRU-bounded cap (`MAX_LIVE_ROOMS = 500`), and normalized `fallbackSession` payloads in `POST /live/join`.

8. **HTML Injection in Standalone Presentation Exports (`src/utils/presentationExporter.ts`)**
   - **Risk:** Slide titles, bullet points, bento items, quiz questions/options, speaker notes, and feedback explanations were interpolated as unescaped HTML inside the interactive HTML presentation export.
   - **Fix:** Escaped all dynamic slide and quiz fields via `escAttr(...)` prior to DOM insertion.

---

## PoC Verification

All security and isolation fixes above were verified using automated regression tests (`src/tests/securityAuditRegression.test.ts` alongside `src/tests/securityHardening.test.ts`, `src/tests/phase16TeacherWorkspace.test.ts`, and `src/tests/phase17SchoolSystem.test.ts`) and static rules linting (`npx eslint firestore.rules`):

- **Actor Spoofing Prevention:** Sending `GET /api/teacher/workspace` and `GET /api/schools/workspace` with `X-QuizMe-Preview: guest` and spoofed `x-quizme-actor-id` headers returns `preview_teacher` and `preview_principal` respectively; unauthenticated requests without the preview header return `401`.
- **RBAC Guard Verification:** Calling the Question Bank permission guard (`CAN_MANAGE_QUESTIONS`) as a standard student identity returns HTTP `403`, and both `POST /question-bank/questions/bulk-action` and `POST /question-bank/questions/:id/restore/:versionId` include the `requireQbManager` middleware handler before route execution.
- **Live Room Access Control:** Requesting `GET /api/live/rooms` or `GET /api/live/room/TEST99` without credentials returns `401`, while requests carrying `X-QuizMe-Preview: guest` pass authentication and hit the rate-limited route.
- **Path Traversal Guard:** Tampering an in-memory stored file's `diskName` to `../../etc/passwd` and invoking `fileStorage.readFileWithVerification(...)` throws `Path traversal blocked.` before touching disk.
- **Presentation HTML Escaping:** Passing `<script>alert(1)</script>` inside a deck title and checking the exporter source confirms dynamic fields are escaped via `escAttr(...)` with zero raw script execution.
- **Database Rules & RLS Verification:** `npx eslint firestore.rules` passes with zero errors, and inspection tests verify parent quiz visibility checks on comments/likes, per-user key scoping on `live_sessions.participants`, and `auth.uid()::text = user_id` scoping on Supabase `quiz_history`.
