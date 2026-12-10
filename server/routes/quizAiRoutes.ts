import { Router, Request, Response } from 'express';
import { requireAuthOrGuestPreview, AuthRequest } from '../../src/middleware/auth.ts';
import { normalizeDifficultyTier } from '../../src/utils/academicCalibration';
import {
  generateQuizFromAI,
  evaluateAnswerAI,
  generatePedagogicalSummaryAI,
  generateQuizRecommendationsAI,
  generateFlashcardsAI,
  generateQuizSummaryAI,
  verifyQuizBeforePublishAI,
  generateSummaryAndStudyGuideAI,
  organizeExamWithMarkSchemeAI,
  synthesizeInfiniteRouletteSpinAI,
} from '../geminiService';
import {
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  searchRateLimiter,
  isSafeExternalHttpUrl,
  clampInteger,
  sanitizeString,
  sanitizeErrorMessage,
  validateUploadedFiles,
} from '../securityMiddleware';
import { classifyAIError } from '../services/AIService';

export const quizAiRoutes = Router();

function sendCleanAiError(res: Response, status: number, err: unknown, fallbackMessage: string) {
  const code = classifyAIError(err);
  const retryable = code === 'MODEL_UNAVAILABLE' || code === 'RATE_LIMITED' || code === 'TIMEOUT' || code === 'UNKNOWN';
  return res.status(status).json({
    success: false,
    code,
    retryable,
    error: sanitizeErrorMessage(err, fallbackMessage),
  });
}

// 1. AI Quiz Generation (Authenticated, Rate limited, input bounded, file & external-URL safe)
quizAiRoutes.post(
  '/generate-quiz',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: AuthRequest, res: Response) => {
    try {
      const {
        inputText,
        topic,
        mediaUrl,
        files,
        persona,
        questionTypes,
        questionStyles,
        difficulty,
        questionCount,
        count,
        subject,
        academicProfile,
        enableQualityAssurance,
        personalLearningContext,
        customInstructions,
        promptStyle,
        targetAudience,
        focusSubtopics,
        creativityLevel,
        intelligenceScope,
        language,
        languageName,
        avoidTopics,
        avoidStems,
        quizArchetype,
        varietySeed,
        noveltyDirectives,
      } = req.body || {};

      let safeMediaUrl: string | undefined = undefined;
      if (mediaUrl && typeof mediaUrl === 'string') {
        const trimmedUrl = mediaUrl.trim();
        if (trimmedUrl) {
          if (!isSafeExternalHttpUrl(trimmedUrl)) {
            return res.status(400).json({
              success: false,
              code: 'VALIDATION',
              retryable: false,
              error: 'Invalid media URL. Only public http:// and https:// links are supported.',
            });
          }
          safeMediaUrl = trimmedUrl;
        }
      }

      let safeFiles;
      try {
        safeFiles = validateUploadedFiles(files);
      } catch (uploadErr) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION',
          retryable: false,
          error: sanitizeErrorMessage(uploadErr, 'Invalid uploaded file attachment.'),
        });
      }

      const maxAllowedQuestions = req.user ? 200 : 15;
      const boundedCount = clampInteger(questionCount ?? count, 1, maxAllowedQuestions, 5);
      const sanitizedInput = sanitizeString(inputText ?? topic, 50_000);
      if (!sanitizedInput && !safeMediaUrl && safeFiles.length === 0) {
        return res.status(400).json({
          success: false,
          code: 'VALIDATION',
          retryable: false,
          error: 'Please provide a topic, study text, media URL, or uploaded file to generate a quiz.',
        });
      }

      const sanitizedCustom = customInstructions ? sanitizeString(customInstructions, 2_000) : undefined;
      const sanitizedSubtopics = focusSubtopics ? sanitizeString(focusSubtopics, 500) : undefined;
      const sanitizedScope = intelligenceScope ? sanitizeString(intelligenceScope, 80) : undefined;
      const normalizedDifficulty = normalizeDifficultyTier(difficulty);

      const quiz = await generateQuizFromAI({
        inputText: sanitizedInput,
        mediaUrl: safeMediaUrl,
        files: safeFiles,
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        questionTypes:
          Array.isArray(questionTypes) && questionTypes.length > 0
            ? questionTypes
            : ['multiple_choice', 'fill_in_blank', 'open_explanation', 'code_media_challenge'],
        questionStyles:
          Array.isArray(questionStyles) && questionStyles.length > 0 ? questionStyles : undefined,
        difficulty: normalizedDifficulty,
        questionCount: boundedCount,
        subject: subject ? sanitizeString(subject, 80) : 'General',
        academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
        enableQualityAssurance: enableQualityAssurance !== false,
        personalLearningContext:
          personalLearningContext && typeof personalLearningContext === 'object'
            ? personalLearningContext
            : undefined,
        customInstructions: sanitizedCustom,
        promptStyle: promptStyle ? sanitizeString(promptStyle, 100) : undefined,
        targetAudience: targetAudience ? sanitizeString(targetAudience, 100) : undefined,
        focusSubtopics: sanitizedSubtopics,
        creativityLevel:
          creativityLevel !== undefined
            ? Math.max(0.1, Math.min(1.0, Number(creativityLevel) || 0.7))
            : undefined,
        intelligenceScope: sanitizedScope,
        language: language ? sanitizeString(language, 20) : undefined,
        languageName: languageName ? sanitizeString(languageName, 50) : undefined,
        avoidTopics: Array.isArray(avoidTopics)
          ? avoidTopics.slice(0, 25).map((t: unknown) => sanitizeString(String(t || ''), 120)).filter(Boolean)
          : undefined,
        avoidStems: Array.isArray(avoidStems)
          ? avoidStems.slice(0, 20).map((s: unknown) => sanitizeString(String(s || ''), 160)).filter(Boolean)
          : undefined,
        quizArchetype: quizArchetype ? sanitizeString(quizArchetype, 120) : undefined,
        varietySeed: varietySeed ? sanitizeString(varietySeed, 80) : undefined,
        noveltyDirectives: noveltyDirectives ? sanitizeString(noveltyDirectives, 400) : undefined,
      });

      res.json({ success: true, quiz });
    } catch (error: unknown) {
      sendCleanAiError(res, 503, error, 'Unable to generate quiz right now. Please refine your prompt or retry.');
    }
  }
);

// 2. Flashcards Generation
quizAiRoutes.post(
  '/generate-flashcards',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { topic, notes, cardCount, difficulty, focusArea, customInstructions } = req.body || {};
      const sanitizedTopic = sanitizeString(topic, 200);
      const sanitizedNotes = sanitizeString(notes, 30_000);
      if (!sanitizedTopic && !sanitizedNotes) {
        return res.status(400).json({
          success: false,
          error: 'A study topic or notes is required to generate flashcards.',
        });
      }
      const boundedCount = clampInteger(cardCount, 2, 60, 8);
      const normalizedDiff = normalizeDifficultyTier(difficulty);
      const mappedLegacyDiff =
        normalizedDiff === 'Beginner' || normalizedDiff === 'Easy'
          ? 'Beginner'
          : normalizedDiff === 'Advanced' || normalizedDiff === 'Expert'
          ? 'Master'
          : 'Intermediate';

      const result = await generateFlashcardsAI({
        topic: sanitizedTopic || 'Study Review',
        notes: sanitizedNotes,
        cardCount: boundedCount,
        difficulty: mappedLegacyDiff,
        focusArea: focusArea ? sanitizeString(focusArea, 300) : undefined,
        customInstructions: customInstructions ? sanitizeString(customInstructions, 1_000) : undefined,
      });
      res.json({ success: true, deck: result });
    } catch (err: unknown) {
      sendCleanAiError(res, 503, err, 'Flashcard AI generation unavailable. Please retry.');
    }
  }
);

// 3. Answer Evaluation
quizAiRoutes.post(
  '/evaluate-answer',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        question,
        correctAnswer,
        userAnswer,
        explanation,
        persona,
        rubric,
        academicProfile,
        subject,
        questionStyle,
      } = req.body || {};
      const sanitizedQuestion = sanitizeString(question, 1_000);
      const sanitizedCorrect = sanitizeString(correctAnswer, 1_000);
      if (!sanitizedQuestion || !sanitizedCorrect) {
        return res.status(400).json({
          success: false,
          error: 'Question and reference answer are required for evaluation.',
        });
      }
      const sanitizedUserAnswer = sanitizeString(userAnswer, 5_000);
      const result = await evaluateAnswerAI({
        question: sanitizedQuestion,
        correctAnswer: sanitizedCorrect,
        userAnswer: sanitizedUserAnswer,
        explanation: sanitizeString(explanation, 2_000),
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        rubric: Array.isArray(rubric) ? rubric.map((r) => sanitizeString(r, 200)) : undefined,
        academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
        subject: subject ? sanitizeString(subject, 80) : undefined,
        questionStyle: questionStyle ? sanitizeString(questionStyle, 40) : undefined,
      });
      res.json({ success: true, ...result });
    } catch (err: unknown) {
      sendCleanAiError(res, 503, err, 'Answer evaluation unavailable right now. Please retry.');
    }
  }
);

// 4. Pedagogical Summary
quizAiRoutes.post(
  '/pedagogical-summary',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { quizTitle, persona, score, total, accuracy, answers } = req.body;
      const summary = await generatePedagogicalSummaryAI({
        quizTitle: sanitizeString(quizTitle, 200, 'Learning Assessment'),
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        score: clampInteger(score, 0, 1000, 0),
        total: clampInteger(total, 1, 1000, 1),
        accuracy: clampInteger(accuracy, 0, 100, 0),
        answers: Array.isArray(answers) ? answers.slice(0, 100) : [],
      });
      res.json({ success: true, summary });
    } catch {
      const accuracy = clampInteger(req.body?.accuracy, 0, 100, 0);
      res.json({
        success: true,
        summary: {
          headline: accuracy >= 80 ? 'Mastery Level: Solid Subject Proficiency' : 'Developing: Foundation Established',
          pedagogicalOverview: `The learner achieved an accuracy of ${accuracy}% on this assessment, demonstrating active engagement with the material.`,
          strengths: ['Analytical focus on core concepts', 'Strong problem solving engagement'],
          areasForImprovement: ['Review subtle terminology distinctions', 'Practice timed recall exercises'],
          actionableRecommendation: 'Revisit missed questions using the Flashcards mode and review tutor explanations.',
          bloomLevelFocus: accuracy >= 80 ? 'Analyze & Apply' : 'Remember & Understand',
        },
      });
    }
  }
);

// 5. Quiz Summary
quizAiRoutes.post(
  '/quiz-summary',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        quizTitle,
        quizSummary,
        persona,
        difficulty,
        score,
        total,
        accuracy,
        timeSpentSeconds,
        questions,
      } = req.body;

      const summary = await generateQuizSummaryAI({
        quizTitle: sanitizeString(quizTitle, 200, 'Quiz Assessment'),
        quizSummary: quizSummary ? sanitizeString(quizSummary, 500) : undefined,
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        difficulty: ['Beginner', 'Intermediate', 'Master'].includes(difficulty) ? (difficulty as any) : 'Intermediate',
        score: clampInteger(score, 0, 1000, 0),
        total: clampInteger(total, 1, 1000, 1),
        accuracy: clampInteger(accuracy, 0, 100, 0),
        timeSpentSeconds: clampInteger(timeSpentSeconds, 0, 86400, 0),
        questions: Array.isArray(questions) ? questions.slice(0, 100) : [],
      });

      res.json({ success: true, summary });
    } catch {
      const accuracy = clampInteger(req.body?.accuracy, 0, 100, 0);
      res.json({
        success: true,
        summary: {
          synopsis: `Completed "${sanitizeString(req.body?.quizTitle, 100) || 'Assessment'}" with an accuracy score of ${accuracy}%. Key learning objectives were reviewed and reinforced.`,
          masteryLevel: accuracy >= 80 ? 'Proficient Understanding' : 'Developing Competence',
          keyTakeaways: [
            'Active recall solidifies conceptual mental models.',
            'Reviewing explanations immediately locks in corrective knowledge.',
          ],
          areasForStudy: [],
          quickStudyTip: 'Use spaced repetition: revisit these concepts in 48 hours to lock them into long-term memory.',
          suggestedNextStep: 'Generate an Advanced follow-up quiz or practice with the flashcard deck.',
        },
      });
    }
  }
);

// 6. Recommended Quizzes
quizAiRoutes.post(
  '/recommended-quizzes',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { persona, stats, recentQuizzes, forceRefresh, learningGoal } = req.body;
      const result = await generateQuizRecommendationsAI({
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        learningGoal:
          learningGoal && typeof learningGoal === 'object'
            ? {
                statement: sanitizeString(learningGoal.statement, 300),
                subject: learningGoal.subject ? sanitizeString(learningGoal.subject, 100) : undefined,
                targetDate: learningGoal.targetDate ? sanitizeString(learningGoal.targetDate, 50) : undefined,
                daysRemaining: typeof learningGoal.daysRemaining === 'number' ? learningGoal.daysRemaining : undefined,
                readinessPercent:
                  typeof learningGoal.readinessPercent === 'number' ? learningGoal.readinessPercent : undefined,
              }
            : undefined,
        stats,
        recentQuizzes: Array.isArray(recentQuizzes) ? recentQuizzes.slice(0, 10) : [],
        forceRefresh: Boolean(forceRefresh),
      });
      res.json({ success: true, ...result });
    } catch {
      res.json({
        success: true,
        recommendations: [],
        source: 'fallback',
      });
    }
  }
);

// 7. Quiz Verification Before Publish
quizAiRoutes.post(
  '/verify-quiz',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { quizTitle, quizSummary, difficulty, questions } = req.body || {};
      const safeQuestions = Array.isArray(questions)
        ? questions.slice(0, 100).map((q: any) => ({
            question: sanitizeString(q.question, 600),
            options: Array.isArray(q.options)
              ? q.options.slice(0, 8).map((o: any) => sanitizeString(o, 250))
              : undefined,
            correct_answer: sanitizeString(q.correct_answer, 400),
            explanation: q.explanation ? sanitizeString(q.explanation, 600) : undefined,
          }))
        : [];

      const verification = await verifyQuizBeforePublishAI({
        quizTitle: sanitizeString(quizTitle, 200, 'Untitled Quiz'),
        quizSummary: quizSummary ? sanitizeString(quizSummary, 600) : undefined,
        difficulty: difficulty ? sanitizeString(difficulty, 40) : 'Intermediate',
        questions: safeQuestions,
      });

      res.json({ success: true, verification });
    } catch (err) {
      sendCleanAiError(res, 503, err, 'Failed to verify quiz standards.');
    }
  }
);

// 8. Summary & Study Guide Studio
quizAiRoutes.post(
  '/summary-study-guide',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { topicOrMaterial, mode, difficulty, targetAudience } = req.body || {};
      const cleanMaterial = sanitizeString(topicOrMaterial, 5_000);
      if (!cleanMaterial) {
        return res.status(400).json({
          success: false,
          error: 'Topic or study material is required to generate a study guide.',
        });
      }
      const validModes = ['executive_summary', 'comprehensive_study_guide', 'exam_cram_sheet'];
      const safeMode = validModes.includes(mode) ? mode : 'comprehensive_study_guide';
      const guide = await generateSummaryAndStudyGuideAI({
        topicOrMaterial: cleanMaterial,
        mode: safeMode,
        difficulty: difficulty ? sanitizeString(difficulty, 40) : 'Intermediate',
        targetAudience: targetAudience ? sanitizeString(targetAudience, 80) : 'All Ages',
      });
      res.json({ success: true, guide });
    } catch (err) {
      sendCleanAiError(res, 503, err, 'Failed to generate study guide.');
    }
  }
);

// 9. Exam & Official Mark Scheme Organizer
quizAiRoutes.post(
  '/organize-exam',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { quizTitle, difficulty, questions } = req.body || {};
      const safeQuestions = Array.isArray(questions)
        ? questions.slice(0, 100).map((q: any, i: number) => ({
            id: Number(q.id) || i + 1,
            type: sanitizeString(q.type, 40, 'multiple_choice'),
            question: sanitizeString(q.question, 600),
            options: Array.isArray(q.options)
              ? q.options.slice(0, 8).map((o: any) => sanitizeString(o, 250))
              : undefined,
            correct_answer: sanitizeString(q.correct_answer, 400),
            explanation: q.explanation ? sanitizeString(q.explanation, 600) : undefined,
          }))
        : [];

      const organizedExam = await organizeExamWithMarkSchemeAI({
        quizTitle: sanitizeString(quizTitle, 200, 'Official Subject Examination'),
        difficulty: difficulty ? sanitizeString(difficulty, 40) : 'Intermediate',
        questions: safeQuestions,
      });

      res.json({ success: true, organizedExam });
    } catch (err) {
      sendCleanAiError(res, 503, err, 'Failed to organize exam and mark scheme.');
    }
  }
);

// 10. Infinite Variety Quiz Roulette Idea Synthesizer
quizAiRoutes.post(
  '/roulette/spin-idea',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        wheelFilter,
        customAnchor,
        difficultyBias,
        recentSpins,
        academicProfile,
        nonce,
      } = req.body || {};

      const validFilters = new Set(['all', 'stem', 'humanities', 'paradoxes', 'scenarios', 'crossover', 'pop_world']);
      const safeFilter = validFilters.has(wheelFilter) ? wheelFilter : 'all';

      const validDiffs = new Set(['random', 'Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert']);
      const safeDiff = validDiffs.has(difficultyBias) ? difficultyBias : 'random';

      const safeRecent = Array.isArray(recentSpins)
        ? recentSpins.slice(0, 30).map((s: any) => ({
            topic: sanitizeString(s?.topic || '', 140),
            archetypeId: s?.archetypeId ? sanitizeString(s.archetypeId, 60) : undefined,
            twist: s?.twist ? sanitizeString(s.twist, 200) : undefined,
          }))
        : [];

      const slice = await synthesizeInfiniteRouletteSpinAI({
        wheelFilter: safeFilter,
        customAnchor: customAnchor ? sanitizeString(customAnchor, 120) : undefined,
        difficultyBias: safeDiff,
        recentSpins: safeRecent,
        academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
        nonce: nonce ? sanitizeString(nonce, 60) : undefined,
      });

      res.json({ success: true, slice });
    } catch (err) {
      sendCleanAiError(res, 503, err, 'Unable to synthesize roulette quiz idea right now.');
    }
  }
);

