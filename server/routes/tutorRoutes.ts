import { Router, Request, Response } from 'express';
import { requireAuthOrGuestPreview } from '../../src/middleware/auth.ts';
import {
  askTutorAI,
  askTutorStreamAI,
  explainQuestionConceptAI,
  tutorInteractiveSessionAI,
  generateStudyRecommendationsAI,
  generateTrackTakeawaysAI,
  generateIntelligentNotesAI,
  analyzeQuizMistakesAI,
  generateLearningCompanionBriefAI,
  chatWithLearningCompanionAI,
} from '../geminiService';
import {
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  searchRateLimiter,
  clampInteger,
  sanitizeString,
  sanitizeErrorMessage,
} from '../securityMiddleware';

export const tutorRoutes = Router();

// 1. Ask Tutor (Calibrated to Academic Level & 6 Explanation Modes)
tutorRoutes.post(
  '/ask-tutor',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        question,
        userQuery,
        persona,
        correctAnswer,
        explanation,
        quizTitle,
        targetAudience,
        tutorStyle,
        explanationMode,
        academicProfile,
        subject,
        history,
        passedTopics,
        failedTopics,
        personalLearningContext,
      } = req.body || {};

      const sanitizedQuery = sanitizeString(userQuery || question, 1_500);
      if (!sanitizedQuery) {
        return res.status(400).json({ success: false, error: 'A tutor question (userQuery) is required.' });
      }
      const validStyles = ['friendly_mascot', 'socratic', 'quick_booster', 'deep_dive'];
      const safeStyle = validStyles.includes(tutorStyle) ? tutorStyle : 'friendly_mascot';

      const validModes = ['simple', 'detailed', 'step_by_step', 'real_world', 'exam_prep', 'advanced_academic'];
      const safeMode = validModes.includes(explanationMode) ? explanationMode : 'simple';

      const safeHistory = Array.isArray(history)
        ? history.slice(-10).map((h: any) => ({
            sender: h.sender === 'user' ? ('user' as const) : ('tutor' as const),
            text: sanitizeString(h.text, 1_000),
          }))
        : undefined;

      const safePassed = Array.isArray(passedTopics)
        ? passedTopics.slice(0, 10).map((t: any) => sanitizeString(t, 100))
        : undefined;

      const safeFailed = Array.isArray(failedTopics)
        ? failedTopics.slice(0, 10).map((t: any) => sanitizeString(t, 100))
        : undefined;

      const result = await askTutorAI({
        question: question ? sanitizeString(question, 1_000) : undefined,
        userQuery: sanitizedQuery,
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        correctAnswer: correctAnswer ? sanitizeString(correctAnswer, 1_000) : undefined,
        explanation: explanation ? sanitizeString(explanation, 2_000) : undefined,
        quizTitle: quizTitle ? sanitizeString(quizTitle, 200) : undefined,
        targetAudience: targetAudience ? sanitizeString(targetAudience, 100) : undefined,
        tutorStyle: safeStyle,
        explanationMode: safeMode,
        academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
        subject: subject ? sanitizeString(subject, 80) : undefined,
        history: safeHistory,
        passedTopics: safePassed,
        failedTopics: safeFailed,
        personalLearningContext:
          personalLearningContext && typeof personalLearningContext === 'object'
            ? personalLearningContext
            : undefined,
      });
      res.json({ success: true, reply: result.reply });
    } catch (err: unknown) {
      res.status(503).json({
        success: false,
        error: sanitizeErrorMessage(err, 'AI Tutor could not respond right now. Please try again.'),
      });
    }
  }
);

// 2. Ask Tutor SSE Streaming
tutorRoutes.post(
  '/ask-tutor/stream',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    const sanitizedQueryCheck = sanitizeString(req.body?.userQuery || req.body?.question, 1_500);
    if (!sanitizedQueryCheck) {
      return res.status(400).json({ success: false, error: 'A tutor question (userQuery) is required.' });
    }
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let aborted = false;
    req.on('close', () => {
      aborted = true;
    });

    try {
      const {
        question,
        userQuery,
        persona,
        correctAnswer,
        explanation,
        quizTitle,
        targetAudience,
        tutorStyle,
        explanationMode,
        academicProfile,
        subject,
        history,
        passedTopics,
        failedTopics,
        personalLearningContext,
      } = req.body || {};

      const validStyles = ['friendly_mascot', 'socratic', 'quick_booster', 'deep_dive'];
      const safeStyle = validStyles.includes(tutorStyle) ? tutorStyle : 'friendly_mascot';

      const validModes = ['simple', 'detailed', 'step_by_step', 'real_world', 'exam_prep', 'advanced_academic'];
      const safeMode = validModes.includes(explanationMode) ? explanationMode : 'simple';

      const stream = askTutorStreamAI({
        question: question ? sanitizeString(question, 1_000) : undefined,
        userQuery: sanitizeString(userQuery, 1_500, 'Explain this concept step by step'),
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        correctAnswer: correctAnswer ? sanitizeString(correctAnswer, 1_000) : undefined,
        explanation: explanation ? sanitizeString(explanation, 2_000) : undefined,
        quizTitle: quizTitle ? sanitizeString(quizTitle, 200) : undefined,
        targetAudience: targetAudience ? sanitizeString(targetAudience, 100) : undefined,
        tutorStyle: safeStyle,
        explanationMode: safeMode,
        academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
        subject: subject ? sanitizeString(subject, 80) : undefined,
        history: Array.isArray(history)
          ? history.slice(-10).map((h: any) => ({
              sender: h.sender === 'user' ? ('user' as const) : ('tutor' as const),
              text: sanitizeString(h.text, 1_000),
            }))
          : undefined,
        passedTopics: Array.isArray(passedTopics)
          ? passedTopics.slice(0, 10).map((t: any) => sanitizeString(t, 100))
          : undefined,
        failedTopics: Array.isArray(failedTopics)
          ? failedTopics.slice(0, 10).map((t: any) => sanitizeString(t, 100))
          : undefined,
        personalLearningContext:
          personalLearningContext && typeof personalLearningContext === 'object'
            ? personalLearningContext
            : undefined,
      });

      for await (const chunk of stream) {
        if (aborted) break;
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      }
      if (!aborted) res.end();
    } catch (err) {
      if (!aborted) {
        res.write(
          `data: ${JSON.stringify({
            error: sanitizeErrorMessage(err, 'AI Tutor stream unavailable right now.'),
            done: true,
          })}\n\n`
        );
        res.end();
      }
    }
  }
);

// 3. Explain Concept
tutorRoutes.post(
  '/explain-concept',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        question,
        topic,
        domain,
        difficulty,
        quizTitle,
        codeSnippet,
        explanation,
        correctAnswer,
        isAnswerChecked,
        persona,
      } = req.body || {};

      const cleanQuestion = sanitizeString(question, 1_500);
      if (!cleanQuestion) {
        return res.status(400).json({ success: false, error: 'A question or concept is required.' });
      }

      const summary = await explainQuestionConceptAI({
        question: cleanQuestion,
        topic: topic ? sanitizeString(topic, 150) : undefined,
        domain: domain ? sanitizeString(domain, 150) : undefined,
        difficulty: difficulty ? sanitizeString(difficulty, 40) : undefined,
        quizTitle: quizTitle ? sanitizeString(quizTitle, 200) : undefined,
        codeSnippet: codeSnippet ? sanitizeString(codeSnippet, 2_500) : undefined,
        explanation: explanation ? sanitizeString(explanation, 2_000) : undefined,
        correctAnswer: correctAnswer ? sanitizeString(correctAnswer, 500) : undefined,
        isAnswerChecked: Boolean(isAnswerChecked),
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
      });

      res.json({ success: true, concept: summary });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(err, 'Unable to generate concept explanation right now.'),
      });
    }
  }
);

// 4. Study Recommendations & Sources
tutorRoutes.post(
  '/study-recommendations',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        quizTitle,
        targetAudience,
        persona,
        score,
        total,
        accuracy,
        passedQuestions,
        failedQuestions,
      } = req.body;

      const sanitizedTitle = sanitizeString(quizTitle, 200, 'Learning Assessment');
      const sanitizedAudience = targetAudience ? sanitizeString(targetAudience, 100) : undefined;
      const safeScore = clampInteger(score, 0, 1000, 0);
      const safeTotal = clampInteger(total, 1, 1000, 1);
      const safeAccuracy = clampInteger(accuracy, 0, 100, 0);

      const safePassed = Array.isArray(passedQuestions)
        ? passedQuestions.slice(0, 20).map((q: any) => ({
            id: clampInteger(q.id, 0, 10000, 0),
            questionText: sanitizeString(q.questionText, 300),
            domain: q.domain ? sanitizeString(q.domain, 100) : undefined,
            userAnswer: sanitizeString(q.userAnswer, 200),
            correctAnswer: sanitizeString(q.correctAnswer, 200),
            explanation: sanitizeString(q.explanation, 500),
          }))
        : [];

      const safeFailed = Array.isArray(failedQuestions)
        ? failedQuestions.slice(0, 20).map((q: any) => ({
            id: clampInteger(q.id, 0, 10000, 0),
            questionText: sanitizeString(q.questionText, 300),
            domain: q.domain ? sanitizeString(q.domain, 100) : undefined,
            userAnswer: sanitizeString(q.userAnswer, 200),
            correctAnswer: sanitizeString(q.correctAnswer, 200),
            explanation: sanitizeString(q.explanation, 500),
          }))
        : [];

      const recommendations = await generateStudyRecommendationsAI({
        quizTitle: sanitizedTitle,
        targetAudience: sanitizedAudience,
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        score: safeScore,
        total: safeTotal,
        accuracy: safeAccuracy,
        passedQuestions: safePassed,
        failedQuestions: safeFailed,
      });

      res.json({ success: true, recommendations });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(error, 'Unable to generate personalized study recommendations.'),
      });
    }
  }
);

// 5. QuizTrack Key Takeaways
tutorRoutes.post(
  '/track-takeaways',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { trackTitle, sourceMaterial, summary, questions, persona, targetAudience } = req.body;
      const sanitizedTitle = sanitizeString(trackTitle, 200, 'Curriculum Track');
      const sanitizedSource = sourceMaterial ? sanitizeString(sourceMaterial, 20_000) : undefined;
      const sanitizedSummary = summary ? sanitizeString(summary, 2_000) : undefined;
      const sanitizedAudience = targetAudience ? sanitizeString(targetAudience, 100) : undefined;

      const safeQuestions = Array.isArray(questions)
        ? questions.slice(0, 10).map((q: any) => ({
            question: sanitizeString(q.question, 400),
            correct_answer: sanitizeString(q.correct_answer, 200),
            explanation: q.explanation ? sanitizeString(q.explanation, 400) : undefined,
          }))
        : undefined;

      const takeaways = await generateTrackTakeawaysAI({
        trackTitle: sanitizedTitle,
        sourceMaterial: sanitizedSource,
        summary: sanitizedSummary,
        questions: safeQuestions,
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        targetAudience: sanitizedAudience,
      });

      res.json({ success: true, takeaways });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(error, 'Unable to generate track key takeaways.'),
      });
    }
  }
);

// 6. Intelligent Study Notes Generator
tutorRoutes.post(
  '/intelligent-notes',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        topic,
        subject,
        sourceType,
        contextDetails,
        missedQuestions,
        persona,
        learnerLevel,
      } = req.body || {};

      const cleanTopic = sanitizeString(topic, 200);
      const cleanContext = contextDetails ? sanitizeString(contextDetails, 2000) : undefined;
      if (!cleanTopic && !cleanContext) {
        return res.status(400).json({
          success: false,
          error: 'A topic or study context is required to generate notes.',
        });
      }

      const notes = await generateIntelligentNotesAI({
        topic: cleanTopic || 'Study Guide Notes',
        subject: subject ? sanitizeString(subject, 100) : undefined,
        sourceType: sourceType ? sanitizeString(sourceType, 50) : undefined,
        contextDetails: cleanContext,
        missedQuestions: Array.isArray(missedQuestions)
          ? missedQuestions.slice(0, 10).map((m: any) => ({
              question: sanitizeString(m.question, 500),
              userAnswer: sanitizeString(m.userAnswer, 200),
              correctAnswer: sanitizeString(m.correctAnswer, 200),
              explanation: m.explanation ? sanitizeString(m.explanation, 500) : undefined,
            }))
          : undefined,
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
        learnerLevel: learnerLevel ? sanitizeString(learnerLevel, 50) : undefined,
      });

      res.json({ success: true, notes });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(error, 'Failed to generate study notes.'),
      });
    }
  }
);

// 7. Interactive Tutor Session
tutorRoutes.post(
  '/tutor-chat',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { message, history, learnerContext, currentQuizTitle, persona } = req.body || {};
      const cleanMessage = sanitizeString(message, 1500);
      if (!cleanMessage) {
        return res.status(400).json({ success: false, error: 'A message is required for tutor chat.' });
      }

      const result = await tutorInteractiveSessionAI({
        message: cleanMessage,
        history: Array.isArray(history)
          ? history.slice(-10).map((h: any) => ({
              sender: h.sender === 'user' ? 'user' : 'tutor',
              text: sanitizeString(h.text, 1000),
            }))
          : undefined,
        learnerContext,
        currentQuizTitle: currentQuizTitle ? sanitizeString(currentQuizTitle, 200) : undefined,
        persona: persona === 'Teacher' ? 'Teacher' : 'Student',
      });

      res.json({ success: true, ...result });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(error, 'Tutor session error.'),
        reply: 'I am here to help! Let us review the foundational concepts step by step.',
      });
    }
  }
);

// 8. Quiz Performance & Mistakes Diagnostic Engine
tutorRoutes.post(
  '/analyze-mistakes',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { quizTitle, totalQuestions, score, questions } = req.body;

      const analysis = await analyzeQuizMistakesAI({
        quizTitle: sanitizeString(quizTitle, 200, 'Learning Assessment'),
        totalQuestions: clampInteger(totalQuestions, 1, 500, 1),
        score: clampInteger(score, 0, 500, 0),
        questions: Array.isArray(questions)
          ? questions.slice(0, 100).map((q: any) => ({
              id: Number(q.id) || 1,
              question: sanitizeString(q.question, 500),
              options: Array.isArray(q.options) ? q.options.map((o: any) => sanitizeString(o, 200)) : undefined,
              correctAnswer: sanitizeString(q.correctAnswer, 200),
              userAnswer: sanitizeString(q.userAnswer, 200),
              explanation: sanitizeString(q.explanation, 500),
              domain: q.domain ? sanitizeString(q.domain, 100) : undefined,
              isCorrect: Boolean(q.isCorrect),
            }))
          : [],
      });

      res.json({ success: true, analysis });
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(error, 'Mistake analysis error.'),
      });
    }
  }
);

// 9. Intelligent AI Learning Companion Brief & Chat
tutorRoutes.post(
  '/companion/brief',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          success: false,
          error: 'Intelligent Learning Companion is unavailable because GEMINI_API_KEY is not configured.',
        });
      }
      const { academicProfile, retentionSnapshot, persona } = req.body || {};
      const brief = await generateLearningCompanionBriefAI({
        academicProfile: academicProfile || null,
        retentionSnapshot: retentionSnapshot || null,
        persona: persona || 'Student',
      });
      res.json({ success: true, ...brief });
    } catch (err) {
      const message = sanitizeErrorMessage(err, 'Failed to generate learning companion briefing.');
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(statusCode).json({ success: false, error: message });
    }
  }
);

tutorRoutes.post(
  '/companion/chat',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          success: false,
          error: 'Intelligent Learning Companion chat is unavailable because GEMINI_API_KEY is not configured.',
        });
      }
      const { message, history, academicProfile, retentionSnapshot, persona } = req.body || {};
      if (!message || typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({
          success: false,
          error: 'A message is required for the learning companion.',
        });
      }
      const cleanHistory = Array.isArray(history)
        ? history
            .filter((h: any) => h && (h.sender === 'user' || h.sender === 'companion') && typeof h.text === 'string')
            .slice(-10)
            .map((h: any) => ({
              sender: h.sender as 'user' | 'companion',
              text: sanitizeString(h.text, 2000),
            }))
        : [];

      const response = await chatWithLearningCompanionAI({
        message: sanitizeString(message, 2000),
        history: cleanHistory,
        academicProfile: academicProfile || null,
        retentionSnapshot: retentionSnapshot || null,
        persona: persona || 'Student',
      });
      res.json({ success: true, ...response });
    } catch (err) {
      const message = sanitizeErrorMessage(err, 'Failed to communicate with learning companion.');
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(statusCode).json({ success: false, error: message });
    }
  }
);
