# Phase 16 — Advanced Teacher Workspace

## Overview
Phase 16 delivers an end-to-end **Teacher & Classroom Workspace** supporting multi-class and multi-subject instruction, scoped student enrollment, targeted assessment distribution, timed scheduling, hybrid automatic + manual rubric marking, private teacher feedback, cross-class comparisons, individual longitudinal student reports, downloadable CSV/HTML exports, question moderation integrated with Phase 15 Quality Diagnostics, and curated Teacher Question Libraries.

## Core Architecture

1. **Domain Models (`/src/types/teacherWorkspace.ts`)**
   - `TeacherClass`, `ClassEnrollment`, `ScheduledAssessment`, `AssessmentSubmission`, `QuestionMarkRecord`, `ModerationQueueItem`, `TeacherQuestionLibrary`, `ClassDashboardMetrics`, `ClassPerformanceComparisonRow`, `IndividualStudentReport`.

2. **Deterministic Workspace, Authorization & Marking Engine (`/src/utils/teacherWorkspaceEngine.ts`)**
   - **Privacy & Ownership Guards**:
     - `canTeacherAccessClass` and `canTeacherAccessStudentData` verify that teachers only view/grade classes they own/co-teach and students actively enrolled in those classes.
     - `canStudentAccessAssignment` enforces active enrollment, `selected_students` recipient scoping, `openAt` / `dueAt` / `closeAt` schedules, and `attemptLimit`.
     - `sanitizeSubmissionForViewer` strips peer submissions and prevents students from reading unreleased manual marks or notes.
   - **Hybrid Marking**:
     - `autoGradeSubmissionQuestions` grades MCQ, true/false, fill-in-blank, reordered multi-select, and mathematical equivalence (`areMathAnswersEquivalent`) while flagging open-ended / structured responses as `pending_manual`.
     - `gradeSubmissionManually` validates mark bounds (`0 <= awarded <= maxMarks`), recalculates late penalties and percentages, and stores per-question and overall feedback.
   - **Analytics & Safe Exports**:
     - `computeClassAssessmentDashboard`, `compareTeacherClassesPerformance`, `buildIndividualStudentReport`, plus CSV (`escapeCsvCell` neutralizing spreadsheet formula prefixes) and HTML (`escapeHtmlText` escaping HTML entities) report generators.
   - **Moderation & Question Libraries**:
     - Integrates Phase 15 `assessQuestionQuality` to pre-score moderation candidates and teacher library items while preserving immutable moderation audit history.

3. **Firebase Security & Schema (`/firebase-blueprint.json`, `/firestore.rules`, `/src/services/firestore.ts`)**
   - Added collections `/teacher_classes/{classId}` (+ subcollections `enrollments`, `assignments`, `submissions`, `moderation_items`), `/class_invite_codes/{inviteCode}`, and `/teacher_libraries/{libraryId}`.
   - Rules pass `@firebase/eslint-plugin-security-rules` and isolate student rosters, targeted assignments, and submissions strictly per owning teacher and self student.

4. **Server REST API (`/server/routes/teacherWorkspaceRoutes.ts`)**
   - Mounted under `/api/teacher/*` and `/api/v1/teacher/*` with `requireAuthOrGuestPreview`, Zod validation, and strict 403 isolation on unauthorized class, student report, submission, and export calls.

5. **UI & App Integration (`/src/components/ClassroomWorkspaceView.tsx`, `/src/components/classroom/*`, `/src/App.tsx`)**
   - Preserves Supabase live presence and collaborative cursors (`ClassroomPresenceBar`, `CollaborativeCursorsOverlay`).
   - Provides Teacher Workspace (4 focused tabs: Roster, Assignments & Scheduling, Dashboard/Marking/Reports, Moderation & Libraries) and Student Portal.
   - Launching a classroom assignment runs the exact quiz inside `QuizRunner` and automatically records the completed submission back into the classroom grading queue.

## Limitations & Scope Notes
- Guest preview mode persists workspace data locally in `localStorage` and the preview server JSON store; cross-device multi-user enforcement relies on authenticated Firebase Auth accounts backed by Firestore Security Rules.
- Open-ended manual marking awards rubric points directly by the owning teacher rather than auto-scoring essays without teacher review.

## Completion Gate Verification
- Registered `runPhase16TeacherWorkspaceTests` in `src/tests/runTests.ts`.
- Verified with `npx eslint firestore.rules`, `npm test`, `npm run lint`, TypeScript compilation, Vite production build, and live HTTP server smoke check.
