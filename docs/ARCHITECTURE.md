# Quiz-Me! 2.0 — Core Platform Architecture

Quiz-Me! 2.0 is organized into **eight modular bounded systems** connected by a unified learning data pipeline, centralized domain entities, strict security boundaries, and shared client/server validation.

---

## 1. Modular System Boundaries (`src/domain/systemRegistry.ts`)

| System | Primary Responsibility | Key Modules | Owned Entities |
| --- | --- | --- | --- |
| **A. User & Identity** | Firebase Auth verification, user profiles, settings, academic calibration, access control | `src/context/AuthContext.tsx`, `src/middleware/auth.ts`, `src/lib/firebase-admin.ts`, `src/components/AcademicProfileModal.tsx` | `DomainUser`, `DomainStudentProfile` |
| **B. Academic Intelligence** | Academic levels, curricula, exam boards, subjects, topics, difficulty tiers, learning objectives | `src/data/academicCatalog.ts`, `src/utils/academicCalibration.ts`, `src/utils/pedagogicalClassifier.ts` | `DomainAcademicLevel`, `DomainCurriculum`, `DomainSubjectEntity`, `DomainTopicEntity`, `DomainLearningObjective` |
| **C. AI Services** | Centralized Gemini SDK execution, model tier routing, caching, streaming, quality assurance, structured repair | `server/services/AIService.ts`, `server/services/ai/capabilityRouter.ts`, `server/services/QuestionQualityService.ts`, `server/geminiService.ts` | `DomainAIInteractionRecord` |
| **D. Assessment** | Quiz creation, question validation, interactive assessment runner, mark-scheme grading, attempt history | `src/hooks/useQuizSession.ts`, `src/components/QuizRunner.tsx`, `src/components/QuizComplete.tsx`, `src/components/HistoryView.tsx` | `DomainAssessment`, `DomainQuestion`, `DomainAssessmentAttempt`, `DomainStudentAnswer`, `DomainExplanation` |
| **E. Learning Intelligence** | Student learning profiles, EWMA & 5-stage mastery, slip vs gap diagnosis, spaced repetition, next-step guidance | `src/services/learningOrchestrator.ts`, `src/services/learningEngineService.ts`, `src/services/retentionEngine.ts`, `src/utils/personalLearningIntelligence.ts` | `DomainLearningSession`, `DomainMasterySignal`, `DomainTopicMasteryRecord`, `DomainLearningGoal`, `DomainMistakeRecord`, `DomainStudyRecommendation` |
| **F. Progression** | Effort-verified XP, Scholar levels, flexible study streaks, daily missions, weekly challenges, badges | `src/utils/xpIntegrity.ts`, `src/utils/levelingSystem.ts`, `src/services/ascensionEngine.ts` | `DomainXPTransaction`, `DomainAchievement`, `DomainMission`, `DomainNotification` |
| **G. Resource Management** | Study notes, OER educational resources, verified images, past papers, worksheet scans, printable exports | `server/imageService.ts`, `server/oerService.ts`, `src/components/IntelligentNotesHubView.tsx`, `src/components/PastPapersHubView.tsx` | `DomainStudyNote`, `DomainEducationalResource` |
| **H. Analytics & Observability** | Student performance trajectories, retention cohorts, API/AI latency telemetry, structured error handling & logging | `src/components/AnalyticsDashboard.tsx`, `server/utils/logger.ts`, `server/utils/errors.ts`, `server/securityMiddleware.ts` | `DomainAIInteractionRecord` |

---

## 2. Unified Learning Data Flow

All learning features share state through `src/services/learningOrchestrator.ts` and emit traceable domain events over `src/domain/events.ts`:

```
STUDENT
  -> LEARNING ACTIVITY (Quiz, Notes, Flashcards, Mistake Review, Oral/Written Exam)
  -> ASSESSMENT & EVALUATION (QuizRunner / Examiner + xpIntegrity verification)
  -> LEARNING PROFILE UPDATE (Personal Learning Profile + Retention 5-Stage Mastery + Ascension)
  -> RECOMMENDATION ENGINE (Next best action: Mistake Review / Study Notes / Targeted Drill / Difficulty Step-Up)
  -> NEXT ACTIVITY & BACKGROUND CLOUD SYNC (Firestore + PostgreSQL outbox sync)
```

### Idempotency & Duplicate Prevention
- `completeAssessmentPipeline()` tracks `attemptId` values in memory (`MAX_TRACKED_ATTEMPTS = 250`) to block duplicate quiz submissions and prevent double-crediting XP, gems, badges, or history entries.
- Domain events emitted during completion:
  - `assessment.completed`
  - `profile.mastery_updated`
  - `progression.reward_granted`
  - `recommendation.refreshed`
  - Secondary activities emit `mistake.reviewed` and `notes.studied`.

---

## 3. Frontend State Management Architecture

`src/App.tsx` delegates core domain lifecycles to focused hooks rather than holding inline business orchestration:

- **`src/hooks/useLearningFlow.ts`**: Manages `StudentRetentionState`, local/cloud retention merging (`mergeCloudAndLocalRetentionState`), mistake/notes window activity listeners wired into `learningOrchestrator`, and live `/api/generate-quiz` calibrated launches.
- **`src/hooks/useQuizSession.ts`**: Manages active quiz state, `QuizResults`, `historyRecords`, Firestore `quizzes` & `history` subscriptions, peer share URL detection, offline outbox queuing (`enqueueQuizCompletionSync`, `enqueueXpUpdateSync`), and delegates completion exclusively to `completeAssessmentPipeline`.
- **`src/hooks/useGlobalShortcuts.ts`**: Registers workspace keyboard shortcuts (`Cmd/Ctrl+K`, `?`, `Alt+*`) using ref-stabilized handlers so `window` event listeners attach once.

Heavy secondary workspaces (`CurriculumCatalog`, `AnalyticsDashboard`, `QuestionAuthoringStudio`, `ExamModeHubView`, etc.) remain React `lazy()` code-split.

---

## 4. Backend Modular Layout

`server.ts` mounts static/Vite middleware and mounts `server/apiRouter.ts` at `/api`, composed of six domain route modules plus cross-cutting security and error middleware:

1. `server/securityMiddleware.ts`: Request correlation (`X-Request-Id`), security headers, sliding-window rate limiters, hardened SSRF URL validation, MIME & size upload validation, prompt-injection neutralization, and public error sanitization.
2. `server/utils/logger.ts`: Structured JSON logger with automatic redaction of API keys, Bearer tokens, credentials, email PII, and internal server filesystem paths.
3. `server/utils/errors.ts`: Typed `AppError` hierarchy (`ValidationError`, `AuthenticationError`, `ForbiddenError`, `NotFoundError`, `RateLimitError`, `AIServiceError`, `DatabaseUnavailableError`), `asyncHandler`, and centralized Express error handler.
4. Route modules under `server/routes/`: `systemRoutes.ts`, `quizAiRoutes.ts`, `tutorRoutes.ts`, `mediaAndExaminerRoutes.ts`, `liveAndFeedbackRoutes.ts`, `dbRoutes.ts`.

---

## 5. Verification & Automated Testing

Run all unit and architectural specification suites via:

```bash
npm test
npm run lint
npm run build
```

See [Database Schema](./DATABASE_SCHEMA.md), [API Reference](./API_REFERENCE.md), and [AI Service Architecture](./AI_SERVICE_ARCHITECTURE.md) for subsystem details.
