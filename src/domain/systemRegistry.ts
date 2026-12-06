// ============================================================================
// QUIZ-ME! — MODULAR SYSTEM ARCHITECTURE REGISTRY (8 CORE SYSTEMS)
// Single source of truth defining bounded responsibilities & module boundaries.
// ============================================================================

import type { SystemSubsystemId } from './entities';

export interface SystemBoundarySpec {
  id: SystemSubsystemId;
  name: string;
  responsibility: string;
  primaryModules: string[];
  ownedEntities: string[];
  upstreamDependencies: SystemSubsystemId[];
}

export const QUIZ_ME_ARCHITECTURE_SYSTEMS: SystemBoundarySpec[] = [
  {
    id: 'user_identity',
    name: 'A. User & Identity System',
    responsibility:
      'Authentication, user profiles, student configuration, academic preferences, and ownership access control.',
    primaryModules: [
      'src/context/AuthContext.tsx',
      'src/middleware/auth.ts',
      'src/lib/firebase-admin.ts',
      'src/components/AcademicProfileModal.tsx',
    ],
    ownedEntities: ['DomainUser', 'DomainStudentProfile'],
    upstreamDependencies: [],
  },
  {
    id: 'academic_intelligence',
    name: 'B. Academic Intelligence System',
    responsibility:
      'Subjects, topics, subtopics, academic levels, curricula, learning objectives, difficulty calibration, and exam structures.',
    primaryModules: [
      'src/data/academicCatalog.ts',
      'src/utils/academicCalibration.ts',
      'src/utils/pedagogicalClassifier.ts',
    ],
    ownedEntities: [
      'DomainAcademicLevel',
      'DomainCurriculum',
      'DomainSubjectEntity',
      'DomainTopicEntity',
      'DomainLearningObjective',
    ],
    upstreamDependencies: ['user_identity'],
  },
  {
    id: 'ai_services',
    name: 'C. AI Services System',
    responsibility:
      'Centralized Gemini SDK execution, provider tier routing, structured output validation, caching, streaming, quality verification, and latency monitoring.',
    primaryModules: [
      'server/services/AIService.ts',
      'server/services/QuestionQualityService.ts',
      'server/geminiService.ts',
    ],
    ownedEntities: ['DomainAIInteractionRecord'],
    upstreamDependencies: ['academic_intelligence'],
  },
  {
    id: 'assessment',
    name: 'D. Assessment System',
    responsibility:
      'Quiz creation, question validation, interactive runner, answer scoring, mark-scheme feedback, and attempt histories.',
    primaryModules: [
      'src/hooks/useQuizSession.ts',
      'src/components/QuizRunner.tsx',
      'src/components/QuizComplete.tsx',
      'src/components/HistoryView.tsx',
    ],
    ownedEntities: [
      'DomainAssessment',
      'DomainQuestion',
      'DomainAssessmentAttempt',
      'DomainStudentAnswer',
      'DomainExplanation',
    ],
    upstreamDependencies: ['user_identity', 'academic_intelligence', 'ai_services'],
  },
  {
    id: 'learning_intelligence',
    name: 'E. Learning Intelligence System',
    responsibility:
      'Student learning profiles, EWMA & 5-stage topic mastery, slip vs gap classification, spaced repetition, and adaptive recommendations.',
    primaryModules: [
      'src/services/learningOrchestrator.ts',
      'src/services/learningEngineService.ts',
      'src/services/retentionEngine.ts',
      'src/utils/personalLearningIntelligence.ts',
    ],
    ownedEntities: [
      'DomainLearningSession',
      'DomainMasterySignal',
      'DomainTopicMasteryRecord',
      'DomainLearningGoal',
      'DomainMistakeRecord',
    ],
    upstreamDependencies: ['assessment', 'academic_intelligence'],
  },
  {
    id: 'progression',
    name: 'F. Progression System',
    responsibility:
      'Integrity-verified XP, Scholar levels, flexible streaks, daily missions, weekly challenges, badges, and milestones.',
    primaryModules: [
      'src/utils/xpIntegrity.ts',
      'src/utils/levelingSystem.ts',
      'src/services/ascensionEngine.ts',
    ],
    ownedEntities: ['DomainXPTransaction', 'DomainAchievement', 'DomainMission', 'DomainNotification'],
    upstreamDependencies: ['assessment', 'learning_intelligence'],
  },
  {
    id: 'resource_management',
    name: 'G. Resource Management System',
    responsibility:
      'Study notes, verified educational images, OER textbooks, past papers, worksheet scans, and export artifacts.',
    primaryModules: [
      'server/imageService.ts',
      'server/oerService.ts',
      'src/components/IntelligentNotesHubView.tsx',
      'src/components/PastPapersHubView.tsx',
    ],
    ownedEntities: ['DomainStudyNote', 'DomainEducationalResource'],
    upstreamDependencies: ['academic_intelligence', 'ai_services'],
  },
  {
    id: 'analytics',
    name: 'H. Analytics & Observability System',
    responsibility:
      'Learning trajectory metrics, retention telemetry, API/AI health, latency tracking, and structured sanitized logging.',
    primaryModules: [
      'src/components/AnalyticsDashboard.tsx',
      'server/utils/logger.ts',
      'server/utils/errors.ts',
    ],
    ownedEntities: ['DomainAIInteractionRecord'],
    upstreamDependencies: ['learning_intelligence', 'progression', 'ai_services'],
  },
];
