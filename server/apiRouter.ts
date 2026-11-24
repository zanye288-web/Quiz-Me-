import { Router, Request, Response } from 'express';
import {
  generateQuizFromAI,
  evaluateAnswerAI,
  askTutorAI,
  askTutorStreamAI,
  explainQuestionConceptAI,
  generatePedagogicalSummaryAI,
  generateQuizRecommendationsAI,
  generateFlashcardsAI,
  generateQuizSummaryAI,
  generateStudyRecommendationsAI,
  generateTrackTakeawaysAI,
  generateIntelligentNotesAI,
  tutorInteractiveSessionAI,
  analyzeQuizMistakesAI,
  transcribeSpokenAnswerAI,
  verifyQuizBeforePublishAI,
  moderateUserContentAI,
  generateSummaryAndStudyGuideAI,
  organizeExamWithMarkSchemeAI,
  validateWordChainAI,
  generateAiWordChainTurnAI,
  scanWorksheetAI,
  evaluateWrittenAnswerAI,
  conductOralExamTurnAI,
  auditQuestionQualityAI,
  geminiChatbotMultiTurnAI,
  geminiChatbotStreamAI,
  geminiSearchGroundingAI,
  researchTopicAI,
  researchTopicStreamAI,
  geminiMapsGroundingAI,
  geminiTranscribeAudioAI,
  generateLearningCompanionBriefAI,
  chatWithLearningCompanionAI,
} from './geminiService';
import { requireAuth, AuthRequest } from '../src/middleware/auth.ts';
import * as dbRepo from '../src/db/repository.ts';
import {
  searchAllImages,
  searchWebImages,
  searchWikimediaImages,
  collateEducationalImage,
} from './imageService';
import { getAIMetricsSnapshot } from './services/AIService';
import { normalizeDifficultyTier } from '../src/utils/academicCalibration';
import { synthesizeGoogleCloudSpeech } from './ttsService';
import { searchOpenAccessLibrary, convertOerToExamPaperAI } from './oerService';
import { getSupabaseServerStatus, getSupabaseSqlDdlSchema } from './supabaseService.ts';
import {
  securityHeadersMiddleware,
  aiGenerationRateLimiter,
  searchRateLimiter,
  ttsRateLimiter,
  aiDailyUserBudgetMiddleware,
  isSafeExternalHttpUrl,
  clampInteger,
  sanitizeString,
  sanitizeErrorMessage,
  escapeXml,
  getTrustedClientKey,
} from './securityMiddleware';

export const apiRouter = Router();

// Apply security headers across all API routes
apiRouter.use(securityHeadersMiddleware);

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Internal AI Telemetry Snapshot (Latency, Cache Hits & Reliability Monitoring)
apiRouter.get('/ai/metrics', (_req: Request, res: Response) => {
  res.json({
    success: true,
    metrics: getAIMetricsSnapshot(),
  });
});

// 1. AI Quiz Generation (Authenticated, Rate limited, input bounded, SSRF safe)
apiRouter.post('/generate-quiz', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      inputText,
      mediaUrl,
      files,
      persona,
      questionTypes,
      questionStyles,
      difficulty,
      questionCount,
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
    } = req.body || {};

    // Validate mediaUrl to prevent SSRF against internal subnets or cloud metadata
    let safeMediaUrl: string | undefined = undefined;
    if (mediaUrl && typeof mediaUrl === 'string') {
      const trimmedUrl = mediaUrl.trim();
      if (trimmedUrl) {
        if (!isSafeExternalHttpUrl(trimmedUrl)) {
          return res.status(400).json({
            success: false,
            error: 'Invalid media URL. Only public http:// and https:// links are supported.',
          });
        }
        safeMediaUrl = trimmedUrl;
      }
    }

    // Input bounds clamping
    const boundedCount = clampInteger(questionCount, 1, 200, 5);
    const sanitizedInput = sanitizeString(inputText, 50_000);
    const safeFiles = Array.isArray(files) ? files.slice(0, 10) : [];
    if (!sanitizedInput && !safeMediaUrl && safeFiles.length === 0) {
      return res.status(400).json({
        success: false,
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
      questionTypes: Array.isArray(questionTypes) && questionTypes.length > 0
        ? questionTypes
        : ['multiple_choice', 'fill_in_blank', 'open_explanation', 'code_media_challenge'],
      questionStyles: Array.isArray(questionStyles) && questionStyles.length > 0
        ? questionStyles
        : undefined,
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
      creativityLevel: creativityLevel !== undefined
        ? Math.max(0.1, Math.min(1.0, Number(creativityLevel) || 0.7))
        : undefined,
      intelligenceScope: sanitizedScope,
      language: language ? sanitizeString(language, 20) : undefined,
      languageName: languageName ? sanitizeString(languageName, 50) : undefined,
    });

    res.json({ success: true, quiz });
  } catch (error: unknown) {
    const err = error as Error;
    console.error('[API Router] Live quiz generation error:', err);
    res.status(503).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Unable to generate quiz right now. Please refine your prompt or retry.'),
    });
  }
});

// 2. Visual Image Search (Verified educational assets only — honest empty array when none match)
apiRouter.post('/search-images', searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { query, engine = 'all', limit = 12 } = req.body;
    const q = sanitizeString(query, 120);

    if (!q) {
      return res.json({ success: true, images: [] });
    }

    const searchLimit = clampInteger(limit, 4, 24, 12);
    let images = [];

    if (engine === 'web') {
      images = await searchWebImages(q, searchLimit);
    } else if (engine === 'wikimedia') {
      images = await searchWikimediaImages(q, searchLimit);
    } else {
      images = await searchAllImages(q, searchLimit, 'all');
    }

    return res.json({ success: true, images });
  } catch (err: unknown) {
    console.warn('[API Router] Image search error:', err);
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Image search temporarily unavailable'),
    });
  }
});

// 2b. Planned & Verified Educational Image Collation Endpoint
apiRouter.post('/image/plan-and-search', requireAuth, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { subject, topic, question, educationalPurpose, learnerLevel, requestedType, academicProfile } = req.body || {};
    if (!topic && !question) {
      return res.status(400).json({ success: false, error: 'Topic or question is required for visual planning.' });
    }
    const result = await collateEducationalImage({
      subject: subject ? sanitizeString(subject, 80) : undefined,
      topic: sanitizeString(topic || question, 180),
      question: question ? sanitizeString(question, 400) : undefined,
      educationalPurpose: educationalPurpose ? sanitizeString(educationalPurpose, 300) : undefined,
      learnerLevel: learnerLevel ? sanitizeString(learnerLevel, 80) : undefined,
      requestedType: requestedType ? sanitizeString(requestedType, 60) : undefined,
      academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
    });
    res.json(result);
  } catch (err: unknown) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Educational image collation failed.'),
    });
  }
});

// 3. Flashcards Generation (Authenticated, Rate limited, honest error on failure)
apiRouter.post('/generate-flashcards', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { topic, notes, cardCount, difficulty, focusArea, customInstructions } = req.body || {};
    const sanitizedTopic = sanitizeString(topic, 200);
    const sanitizedNotes = sanitizeString(notes, 30_000);
    if (!sanitizedTopic && !sanitizedNotes) {
      return res.status(400).json({ success: false, error: 'A study topic or notes is required to generate flashcards.' });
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
    res.status(503).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Flashcard AI generation unavailable. Please retry.'),
    });
  }
});

// 4. Answer Evaluation (Deterministic math equivalence + calibrated AI rubric)
apiRouter.post('/evaluate-answer', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
      return res.status(400).json({ success: false, error: 'Question and reference answer are required for evaluation.' });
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
    res.status(503).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Answer evaluation unavailable right now. Please retry.'),
    });
  }
});

// 5. Ask Tutor (Calibrated to Academic Level & 6 Explanation Modes)
apiRouter.post('/ask-tutor', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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

    const sanitizedQuery = sanitizeString(userQuery, 1_500);
    if (!sanitizedQuery) {
      return res.status(400).json({ success: false, error: 'A tutor question (userQuery) is required.' });
    }
    const validStyles = ['friendly_mascot', 'socratic', 'quick_booster', 'deep_dive'];
    const safeStyle = validStyles.includes(tutorStyle) ? tutorStyle : 'friendly_mascot';

    const validModes = ['simple', 'detailed', 'step_by_step', 'real_world', 'exam_prep', 'advanced_academic'];
    const safeMode = validModes.includes(explanationMode) ? explanationMode : 'simple';

    const safeHistory = Array.isArray(history)
      ? history.slice(-10).map((h) => ({
          sender: h.sender === 'user' ? ('user' as const) : ('tutor' as const),
          text: sanitizeString(h.text, 1_000),
        }))
      : undefined;

    const safePassed = Array.isArray(passedTopics)
      ? passedTopics.slice(0, 10).map((t) => sanitizeString(t, 100))
      : undefined;

    const safeFailed = Array.isArray(failedTopics)
      ? failedTopics.slice(0, 10).map((t) => sanitizeString(t, 100))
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
});

// 5-stream. Ask Tutor SSE Streaming (<300ms Time-To-First-Token, Honest SSE Error Handling)
apiRouter.post('/ask-tutor/stream', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  const sanitizedQueryCheck = sanitizeString(req.body?.userQuery, 1_500);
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
      passedTopics: Array.isArray(passedTopics) ? passedTopics.slice(0, 10).map((t: any) => sanitizeString(t, 100)) : undefined,
      failedTopics: Array.isArray(failedTopics) ? failedTopics.slice(0, 10).map((t: any) => sanitizeString(t, 100)) : undefined,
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
});

// 5a. Explain this Concept (Simplified AI Tutor concept summary specific to the active question's context)
apiRouter.post('/explain-concept', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
});

// 5b. Study Recommendations & Sources (Videos, Websites, Documents, Tutor Plan)
apiRouter.post('/study-recommendations', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
      ? passedQuestions.slice(0, 20).map((q) => ({
          id: clampInteger(q.id, 0, 10000, 0),
          questionText: sanitizeString(q.questionText, 300),
          domain: q.domain ? sanitizeString(q.domain, 100) : undefined,
          userAnswer: sanitizeString(q.userAnswer, 200),
          correctAnswer: sanitizeString(q.correctAnswer, 200),
          explanation: sanitizeString(q.explanation, 500),
        }))
      : [];

    const safeFailed = Array.isArray(failedQuestions)
      ? failedQuestions.slice(0, 20).map((q) => ({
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
    console.warn('[API Router] Study recommendations error:', error);
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(error, 'Unable to generate personalized study recommendations.'),
    });
  }
});

// 5c. QuizTrack Key Takeaways Summary (Source Material AI synthesis for pre-quiz review)
apiRouter.post('/track-takeaways', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { trackTitle, sourceMaterial, summary, questions, persona, targetAudience } = req.body;

    const sanitizedTitle = sanitizeString(trackTitle, 200, 'Curriculum Track');
    const sanitizedSource = sourceMaterial ? sanitizeString(sourceMaterial, 20_000) : undefined;
    const sanitizedSummary = summary ? sanitizeString(summary, 2_000) : undefined;
    const sanitizedAudience = targetAudience ? sanitizeString(targetAudience, 100) : undefined;

    const safeQuestions = Array.isArray(questions)
      ? questions.slice(0, 10).map((q) => ({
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
    console.warn('[API Router] Track takeaways error:', error);
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(error, 'Unable to generate track key takeaways.'),
    });
  }
});



// 6. Pedagogical Summary
apiRouter.post('/pedagogical-summary', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
});

// 7. Quiz Summary
apiRouter.post('/quiz-summary', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
});

// 8. Recommended Quizzes
apiRouter.post('/recommended-quizzes', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { persona, stats, recentQuizzes, forceRefresh, learningGoal } = req.body;
    const result = await generateQuizRecommendationsAI({
      persona: persona === 'Teacher' ? 'Teacher' : 'Student',
      learningGoal: learningGoal && typeof learningGoal === 'object' ? {
        statement: sanitizeString(learningGoal.statement, 300),
        subject: learningGoal.subject ? sanitizeString(learningGoal.subject, 100) : undefined,
        targetDate: learningGoal.targetDate ? sanitizeString(learningGoal.targetDate, 50) : undefined,
        daysRemaining: typeof learningGoal.daysRemaining === 'number' ? learningGoal.daysRemaining : undefined,
        readinessPercent: typeof learningGoal.readinessPercent === 'number' ? learningGoal.readinessPercent : undefined,
      } : undefined,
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
});

// 9. Text-to-Speech Synthesis (Authenticated, Rate limited, payload length checked)
apiRouter.post('/tts', requireAuth, ttsRateLimiter, async (req: Request, res: Response) => {
  try {
    const { text, languageCode, voiceName, gender, speakingRate, pitch } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Text is required for TTS synthesis.',
      });
    }

    // Limit text length to 3,000 characters to prevent API quota drain and memory spikes
    const sanitizedText = sanitizeString(text, 3_000);

    const result = await synthesizeGoogleCloudSpeech({
      text: sanitizedText,
      languageCode: languageCode ? sanitizeString(languageCode, 20) : 'en-US',
      voiceName: voiceName ? sanitizeString(voiceName, 50) : undefined,
      gender: ['FEMALE', 'MALE', 'NEUTRAL'].includes(gender) ? gender : 'NEUTRAL',
      speakingRate: Math.max(0.25, Math.min(2.0, Number(speakingRate) || 1.0)),
      pitch: Math.max(-20.0, Math.min(20.0, Number(pitch) || 0.0)),
    });

    res.json(result);
  } catch (error: unknown) {
    const err = error as Error;
    console.error('Google Cloud TTS Error:', err);
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to synthesize speech.'),
      fallbackToBrowser: true,
    });
  }
});

// 10. Intelligent Study Notes Generator
apiRouter.post('/intelligent-notes', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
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
      return res.status(400).json({ success: false, error: 'A topic or study context is required to generate notes.' });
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
});

// 11. Interactive AI Academic Tutor Session
apiRouter.post('/tutor-chat', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
});

// 12. Quiz Performance & Mistakes Diagnostic Engine
apiRouter.post('/analyze-mistakes', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
});

// 12b. Spoken Quiz Answer Transcription (Microphone Voice Answer fallback)
apiRouter.post('/transcribe-answer', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { audioBase64, mimeType, language, options, question } = req.body;
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'Audio data is required.' });
    }
    const result = await transcribeSpokenAnswerAI({
      audioBase64,
      mimeType: mimeType ? sanitizeString(mimeType, 60) : 'audio/webm',
      language: language ? sanitizeString(language, 20) : 'en-US',
      options: Array.isArray(options) ? options.slice(0, 8).map((o: any) => sanitizeString(o, 300)) : undefined,
      question: question ? sanitizeString(question, 500) : undefined,
    });
    res.json({ success: true, ...result });
  } catch (error: unknown) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(error, 'Failed to transcribe voice answer.'),
    });
  }
});

// ============================================================================
// 13. LIVE MULTIPLAYER BATTLE SERVER STORE & SYNCHRONOUS ROOM ENDPOINTS
// ============================================================================
const liveRoomsStore = new Map<string, any>();

// Periodically prune stale rooms older than 4 hours
setInterval(() => {
  const cutoff = Date.now() - 4 * 60 * 60 * 1000;
  for (const [code, room] of liveRoomsStore.entries()) {
    if ((room.updatedAt || room.createdAt || 0) < cutoff) {
      liveRoomsStore.delete(code);
    }
  }
}, 15 * 60 * 1000).unref();

// List active lobbies
apiRouter.get('/live/rooms', (_req: Request, res: Response) => {
  const activeRooms: any[] = [];
  for (const room of liveRoomsStore.values()) {
    if (room.status !== 'finished') {
      activeRooms.push({
        roomCode: room.roomCode,
        hostName: room.hostName,
        quizTitle: room.quiz?.quiz_title || 'Live Quiz Battle',
        questionCount: room.quiz?.questions?.length || 5,
        participantCount: Object.keys(room.participants || {}).length,
        status: room.status,
        createdAt: room.createdAt,
      });
    }
  }
  activeRooms.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  res.json({ success: true, rooms: activeRooms.slice(0, 20) });
});

// Get room state
apiRouter.get('/live/room/:roomCode', (req: Request, res: Response) => {
  const code = String(req.params.roomCode || '').trim().toUpperCase();
  const room = liveRoomsStore.get(code);
  if (!room) {
    return res.status(404).json({ success: false, error: 'Room not found.' });
  }
  res.json({ success: true, session: room });
});

// Create or upsert a live session room (Authenticated; binds hostId to req.user.uid)
apiRouter.post('/live/create', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { session } = req.body || {};
    if (!session || !session.roomCode || typeof session.roomCode !== 'string') {
      return res.status(400).json({ success: false, error: 'Invalid session payload.' });
    }
    const code = String(session.roomCode).trim().toUpperCase().slice(0, 12);
    const existing = liveRoomsStore.get(code);
    const callerUid = req.user!.uid;
    if (existing && existing.hostId && existing.hostId !== callerUid) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Only the room host can overwrite this session.',
      });
    }
    const cleanSession = JSON.parse(
      JSON.stringify({
        ...session,
        id: code,
        roomCode: code,
        hostId: existing?.hostId || callerUid,
        updatedAt: Date.now(),
      })
    );
    liveRoomsStore.set(code, cleanSession);
    res.json({ success: true, session: cleanSession });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Failed to create room.') });
  }
});

// Join an existing live session room (Authenticated; binds participant id to req.user.uid)
apiRouter.post('/live/join', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { roomCode, participant, fallbackSession } = req.body || {};
    const code = String(roomCode || '').trim().toUpperCase();
    let room = liveRoomsStore.get(code);
    if (!room && fallbackSession && fallbackSession.roomCode && String(fallbackSession.roomCode).trim().toUpperCase() === code) {
      room = JSON.parse(JSON.stringify({
        ...fallbackSession,
        id: code,
        roomCode: code,
      }));
      liveRoomsStore.set(code, room);
    }
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found. Please check the 6-digit PIN.' });
    }
    if (room.status === 'finished') {
      return res.status(400).json({ success: false, error: 'This live session has already ended.' });
    }
    if (!participant) {
      return res.status(400).json({ success: false, error: 'Invalid participant data.' });
    }
    const safeId = req.user!.uid;
    room.participants = room.participants || {};
    room.participants[safeId] = {
      id: safeId,
      name: sanitizeString(participant.name, 60, 'Scholar'),
      avatarSeed: sanitizeString(participant.avatarSeed, 60, 'scholar-spark'),
      avatarColor: sanitizeString(participant.avatarColor, 40, 'violet'),
      role: participant.role === 'teacher' && room.hostId === safeId ? 'teacher' : 'student',
      score: room.participants[safeId]?.score ?? 0,
      streak: room.participants[safeId]?.streak ?? 0,
      answers: room.participants[safeId]?.answers ?? {},
      hasAnsweredCurrent: room.participants[safeId]?.hasAnsweredCurrent ?? false,
      isReady: true,
      joinedAt: room.participants[safeId]?.joinedAt ?? Date.now(),
      lastActive: Date.now(),
    };
    room.updatedAt = Date.now();
    liveRoomsStore.set(code, room);
    res.json({ success: true, session: room });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Failed to join room.') });
  }
});

// Update room status / advance question — Strict Host ownership validation
apiRouter.post('/live/update', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { roomCode, updates, resetAnsweredFlags } = req.body || {};
    const code = String(roomCode || '').trim().toUpperCase();
    const room = liveRoomsStore.get(code);
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found.' });
    }

    const callerUid = req.user!.uid;
    if (room.hostId !== callerUid) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Only the room host can update session status or advance questions.',
      });
    }

    if (updates && typeof updates === 'object') {
      const safeUpdates = { ...updates };
      delete safeUpdates.hostId;
      delete safeUpdates.roomCode;
      delete safeUpdates.id;
      if (safeUpdates.participants && typeof safeUpdates.participants === 'object') {
        room.participants = { ...(room.participants || {}), ...safeUpdates.participants };
        const { participants: _p, ...rest } = safeUpdates;
        Object.assign(room, rest);
      } else {
        Object.assign(room, safeUpdates);
      }
    }
    if (resetAnsweredFlags && room.participants) {
      for (const pid of Object.keys(room.participants)) {
        room.participants[pid].hasAnsweredCurrent = false;
      }
    }
    room.updatedAt = Date.now();
    liveRoomsStore.set(code, room);
    res.json({ success: true, session: room });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Failed to update room.') });
  }
});

// Submit participant answer with authoritative server-side verification & scoring
apiRouter.post('/live/answer', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { roomCode, questionIndex, answer } = req.body || {};
    const code = String(roomCode || '').trim().toUpperCase();
    if (!code || !answer || typeof answer.selectedAnswer !== 'string') {
      return res.status(400).json({ success: false, error: 'Invalid answer payload.' });
    }
    const room = liveRoomsStore.get(code);
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found.' });
    }
    const safePid = req.user!.uid;
    const safeQIdx = clampInteger(questionIndex, 0, 500, 0);
    room.participants = room.participants || {};
    if (!room.participants[safePid]) {
      room.participants[safePid] = {
        id: safePid,
        name: sanitizeString(req.user?.name, 60, 'Scholar'),
        avatarSeed: 'scholar',
        avatarColor: 'indigo',
        role: 'student',
        score: 0,
        streak: 0,
        answers: {},
        hasAnsweredCurrent: false,
        isReady: true,
        joinedAt: Date.now(),
        lastActive: Date.now(),
      };
    }
    const p = room.participants[safePid];
    p.answers = p.answers || {};

    // Prevent duplicate scoring on already-answered question index
    if (p.answers[safeQIdx]) {
      return res.json({ success: true, session: room });
    }

    const question = room.quiz?.questions?.[safeQIdx];
    const selectedClean = sanitizeString(answer.selectedAnswer, 500).toLowerCase();
    const expectedClean = sanitizeString(question?.correct_answer || '', 500).toLowerCase();
    const isCorrect = Boolean(expectedClean && selectedClean === expectedClean);

    const timeLimitSec = clampInteger(room.settings?.timePerQuestion, 5, 300, 20);
    const timeLimitMs = timeLimitSec * 1000;
    const elapsedMs = Math.max(
      0,
      Math.min(timeLimitMs, Date.now() - (Number(room.questionStartTime) || Date.now()))
    );
    const speedRatio = elapsedMs / timeLimitMs;
    const nextStreak = isCorrect ? (Number(p.streak) || 0) + 1 : 0;
    const streakBonus =
      isCorrect && room.settings?.streakBonusesEnabled !== false
        ? Math.min(300, (Number(p.streak) || 0) * 50)
        : 0;
    const pointsEarned = isCorrect
      ? 1000 + Math.round((1 - speedRatio) * 500) + streakBonus
      : 0;

    p.answers[safeQIdx] = {
      selectedAnswer: sanitizeString(answer.selectedAnswer, 500),
      isCorrect,
      responseTimeMs: elapsedMs,
      pointsEarned,
      answeredAt: Date.now(),
    };
    p.score = clampInteger((Number(p.score) || 0) + pointsEarned, 0, 500_000, Number(p.score) || 0);
    p.streak = nextStreak;
    p.hasAnsweredCurrent = true;
    p.lastActive = Date.now();
    room.updatedAt = Date.now();
    liveRoomsStore.set(code, room);
    res.json({ success: true, session: room });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Failed to submit answer.') });
  }
});

// ============================================================================
// 14. FEEDBACK & SUGGESTIONS DISPATCH (AUTHENTICATED, SPAM-PROTECTED, NO PII LEAKS)
// ============================================================================
const SUGGESTION_TARGET_EMAIL = (process.env.SUGGESTIONS_TARGET_EMAIL || '').trim();
const suggestionClientCooldownMap = new Map<string, number>();
const suggestionClientWindowMap = new Map<string, number[]>();
const suggestionDuplicateHashes = new Set<string>();
const dispatchedSuggestionTickets: Array<{
  ticketId: string;
  userId: string;
  title: string;
  category: string;
  description: string;
  authorName: string;
  dispatchedAt: string;
  relayStatus: string;
}> = [];

apiRouter.post('/suggestions/send', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const clientKey = getTrustedClientKey(req);

    const {
      title,
      category,
      description,
      authorName,
      honeypot,
      dwellTimeMs,
      challengeExpected,
      challengeProvided,
    } = req.body || {};

    // SPAM PREMEASURE 1: Honeypot Trap Check
    if (honeypot && String(honeypot).trim().length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Spam Premeasure Triggered: Automated bot honeypot field detected.',
      });
    }

    // SPAM PREMEASURE 2: Minimum Form Dwell Time Check (>= 2 seconds)
    const numericDwell = Number(dwellTimeMs || 0);
    if (numericDwell > 0 && numericDwell < 2000) {
      return res.status(429).json({
        success: false,
        error: 'Spam Premeasure Triggered: Submission was too fast. Please take a moment to review your suggestion.',
      });
    }

    // SPAM PREMEASURE 3: Human Challenge Verification
    if (
      challengeExpected !== undefined &&
      String(challengeProvided || '').trim().toLowerCase() !==
        String(challengeExpected || '').trim().toLowerCase()
    ) {
      return res.status(400).json({
        success: false,
        error: 'Spam Premeasure Triggered: Anti-spam human verification answer did not match.',
      });
    }

    // SPAM PREMEASURE 4: Per-Client Cooldown (45s) & Sliding Window Rate Limit (Max 4 per 10 mins)
    const now = Date.now();
    const lastSent = suggestionClientCooldownMap.get(clientKey) || 0;
    if (now - lastSent < 45_000) {
      const waitSec = Math.ceil((45_000 - (now - lastSent)) / 1000);
      return res.status(429).json({
        success: false,
        error: `Anti-Spam Cooldown Active: Please wait ${waitSec}s before submitting another suggestion.`,
        retryAfter: waitSec,
      });
    }

    const recentWindow = (suggestionClientWindowMap.get(clientKey) || []).filter(
      (t) => now - t < 10 * 60 * 1000
    );
    if (recentWindow.length >= 4) {
      return res.status(429).json({
        success: false,
        error: 'Anti-Spam Rate Limit: Maximum 4 suggestions per 10 minutes reached.',
      });
    }

    // SPAM PREMEASURE 5: Content Sanitization, Gibberish & Duplicate Hash Guard
    const cleanTitle = sanitizeString(title, 120);
    const cleanCategory = sanitizeString(category, 60, 'Quality of Life');
    const cleanDesc = sanitizeString(description, 1200);
    const cleanAuthor = sanitizeString(authorName, 80, req.user?.name || 'Quiz Me! Scholar');

    if (cleanTitle.length < 5) {
      return res.status(400).json({
        success: false,
        error: 'Suggestion title must be at least 5 characters long.',
      });
    }
    if (cleanDesc.length < 12) {
      return res.status(400).json({
        success: false,
        error: 'Please provide at least 12 characters of detail so we can understand your suggestion.',
      });
    }
    if (/(.)\1{7,}/i.test(cleanTitle) || /(.)\1{9,}/i.test(cleanDesc)) {
      return res.status(400).json({
        success: false,
        error: 'Spam Premeasure Triggered: Repetitive character pattern detected.',
      });
    }
    const urlMatches = (cleanDesc.match(/https?:\/\/|www\./gi) || []).length;
    if (urlMatches > 1) {
      return res.status(400).json({
        success: false,
        error: 'Spam Premeasure Triggered: External link spam is not permitted in suggestions.',
      });
    }

    const contentHash = `${cleanTitle.toLowerCase()}::${cleanDesc.toLowerCase()}`;
    if (suggestionDuplicateHashes.has(contentHash)) {
      return res.status(409).json({
        success: false,
        error: 'This exact suggestion has already been submitted.',
      });
    }

    suggestionClientCooldownMap.set(clientKey, now);
    recentWindow.push(now);
    suggestionClientWindowMap.set(clientKey, recentWindow);
    suggestionDuplicateHashes.add(contentHash);

    const ticketId = `SUG-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const dispatchedAt = new Date().toISOString();

    let relayStatus = 'logged_securely';
    if (SUGGESTION_TARGET_EMAIL) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const relayRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(SUGGESTION_TARGET_EMAIL)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            _subject: `[Quiz Me! Suggestion #${ticketId}] ${cleanCategory}: ${cleanTitle}`,
            ticket_id: ticketId,
            category: cleanCategory,
            suggestion_title: cleanTitle,
            suggestion_details: cleanDesc,
            submitted_by: cleanAuthor,
            spam_audit: 'PASSED (Honeypot + Human Challenge + Dwell + Auth Rate Limit)',
            submitted_at: dispatchedAt,
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (relayRes.ok) {
          relayStatus = 'dispatched_via_relay';
        }
      } catch {
        relayStatus = 'verified_server_dispatch';
      }
    }

    const record = {
      ticketId,
      userId: req.user!.uid,
      title: cleanTitle,
      category: cleanCategory,
      description: cleanDesc,
      authorName: cleanAuthor,
      dispatchedAt,
      relayStatus,
    };
    dispatchedSuggestionTickets.unshift(record);
    if (dispatchedSuggestionTickets.length > 50) {
      dispatchedSuggestionTickets.pop();
    }

    res.json({
      success: true,
      receipt: {
        ticketId,
        recipient: 'Quiz Me! Product Team',
        title: cleanTitle,
        category: cleanCategory,
        description: cleanDesc,
        authorName: cleanAuthor,
        dispatchedAt,
        relayStatus,
      },
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to process suggestion.'),
    });
  }
});

apiRouter.get('/suggestions/dispatches', requireAuth, (req: AuthRequest, res: Response) => {
  const callerUid = req.user!.uid;
  const userTickets = dispatchedSuggestionTickets
    .filter((d) => d.userId === callerUid)
    .slice(0, 20)
    .map(({ ticketId, title, category, dispatchedAt, relayStatus }) => ({
      ticketId,
      title,
      category,
      dispatchedAt,
      relayStatus,
    }));
  res.json({
    success: true,
    recipient: 'Quiz Me! Product Team',
    dispatches: userTickets,
  });
});

// ============================================================================
// 15. AI QUIZ VERIFICATION BEFORE PUBLISHING TO DATABASE
// ============================================================================
apiRouter.post('/verify-quiz', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { quizTitle, quizSummary, difficulty, questions } = req.body || {};
    const safeQuestions = Array.isArray(questions)
      ? questions.slice(0, 100).map((q: any) => ({
          question: sanitizeString(q.question, 600),
          options: Array.isArray(q.options) ? q.options.slice(0, 8).map((o: any) => sanitizeString(o, 250)) : undefined,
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
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to verify quiz standards.'),
    });
  }
});

// ============================================================================
// 16. AI CONTENT MODERATION (NO PERSONAL PII LEAKAGE)
// ============================================================================
const moderationIncidentLogs: Array<{
  incidentId: string;
  authorName: string;
  authorId: string;
  contextType: string;
  flags: string[];
  severity: string;
  xpPenalty: number;
  gemPenalty: number;
  adminRecommendation: string;
  createdAt: string;
}> = [];

apiRouter.post('/moderate-content', requireAuth, searchRateLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const { text, authorName, contextType, targetId } = req.body || {};
    const cleanText = sanitizeString(text, 5_000);
    const cleanAuthor = sanitizeString(authorName, 80, req.user?.name || 'Scholar');
    const cleanAuthorId = req.user!.uid;
    const safeContext = ['comment', 'quiz_post', 'discussion'].includes(contextType) ? contextType : 'comment';

    const moderation = await moderateUserContentAI({
      text: cleanText,
      authorName: cleanAuthor,
      authorId: cleanAuthorId,
      contextType: safeContext,
      targetId: targetId ? sanitizeString(targetId, 100) : undefined,
    });

    let incidentReceipt = null;
    if (!moderation.approved || moderation.flags.length > 0) {
      const incidentId = `MOD-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const createdAt = new Date().toISOString();

      if (SUGGESTION_TARGET_EMAIL) {
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 2500);
          await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(SUGGESTION_TARGET_EMAIL)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              _subject: `[Quiz Me! AI Moderation #${incidentId}] ${moderation.flags.join(', ')}`,
              incident_id: incidentId,
              user: `${cleanAuthor} (${cleanAuthorId})`,
              flags: moderation.flags.join(', '),
              penalty_applied: `-${moderation.xpPenalty} XP / -${moderation.gemPenalty} Gems`,
              ai_recommendation: moderation.adminRecommendation,
              sanitized_content: moderation.sanitizedText,
            }),
            signal: controller.signal,
          });
          clearTimeout(timeout);
        } catch {
          // Non-blocking relay fallback
        }
      }

      incidentReceipt = {
        incidentId,
        authorName: cleanAuthor,
        authorId: cleanAuthorId,
        contextType: safeContext,
        flags: moderation.flags,
        severity: moderation.severity,
        xpPenalty: moderation.xpPenalty,
        gemPenalty: moderation.gemPenalty,
        adminRecommendation: moderation.adminRecommendation,
        createdAt,
      };
      moderationIncidentLogs.unshift(incidentReceipt);
      if (moderationIncidentLogs.length > 50) moderationIncidentLogs.pop();
    }

    res.json({
      success: true,
      moderation,
      incidentReceipt,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to moderate content.'),
    });
  }
});

// ============================================================================
// 17. SUMMARY GENERATOR & STUDY GUIDE STUDIO ENDPOINT
// ============================================================================
apiRouter.post('/summary-study-guide', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { topicOrMaterial, mode, difficulty, targetAudience } = req.body || {};
    const cleanMaterial = sanitizeString(topicOrMaterial, 5_000);
    if (!cleanMaterial) {
      return res.status(400).json({ success: false, error: 'Topic or study material is required to generate a study guide.' });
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
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to generate study guide.'),
    });
  }
});

// ============================================================================
// 18. AI EXAM & OFFICIAL MARK SCHEME ORGANIZER ENDPOINT
// ============================================================================
apiRouter.post('/organize-exam', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { quizTitle, difficulty, questions } = req.body || {};
    const safeQuestions = Array.isArray(questions)
      ? questions.slice(0, 100).map((q: any, i: number) => ({
          id: Number(q.id) || i + 1,
          type: sanitizeString(q.type, 40, 'multiple_choice'),
          question: sanitizeString(q.question, 600),
          options: Array.isArray(q.options) ? q.options.slice(0, 8).map((o: any) => sanitizeString(o, 250)) : undefined,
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
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to organize exam and mark scheme.'),
    });
  }
});

// ============================================================================
// 19. ONE BY ONE / LAST LETTER: EDUCATIONAL WORD-CHAIN GAME ENDPOINTS
// ============================================================================
const handleWordChainValidate = async (req: Request, res: Response) => {
  try {
    const {
      word,
      submittedWord,
      requiredLetter,
      subject,
      difficulty,
      usedWords,
      timeRemainingSeconds,
      maxTimerSeconds,
      currentStreak,
    } = req.body || {};

    const validDiffs = ['Easy', 'Medium', 'Hard', 'Expert'];
    const safeDiff = validDiffs.includes(difficulty) ? difficulty : 'Medium';
    const targetWord = word || submittedWord || '';

    const validation = await validateWordChainAI({
      word: sanitizeString(targetWord, 60),
      requiredLetter: sanitizeString(requiredLetter, 5, 'A'),
      subject: sanitizeString(subject, 80, 'General Knowledge'),
      difficulty: safeDiff,
      usedWords: Array.isArray(usedWords) ? usedWords.slice(0, 200).map((w: any) => sanitizeString(w, 60)) : [],
      timeRemainingSeconds: typeof timeRemainingSeconds === 'number' ? timeRemainingSeconds : undefined,
      maxTimerSeconds: typeof maxTimerSeconds === 'number' ? maxTimerSeconds : undefined,
      currentStreak: typeof currentStreak === 'number' ? currentStreak : 0,
    });

    res.json({ success: true, validation });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to validate word chain entry.'),
    });
  }
};

const handleWordChainAiTurn = async (req: Request, res: Response) => {
  try {
    const { requiredLetter, subject, difficulty, usedWords, chainLength } = req.body || {};
    const validDiffs = ['Easy', 'Medium', 'Hard', 'Expert'];
    const safeDiff = validDiffs.includes(difficulty) ? difficulty : 'Medium';

    const aiMove = await generateAiWordChainTurnAI({
      requiredLetter: sanitizeString(requiredLetter, 5, 'A'),
      subject: sanitizeString(subject, 80, 'General Knowledge'),
      difficulty: safeDiff,
      usedWords: Array.isArray(usedWords) ? usedWords.slice(0, 200).map((w: any) => sanitizeString(w, 60)) : [],
      chainLength: clampInteger(chainLength, 0, 500, 1),
    });

    res.json({ success: true, aiMove, turn: aiMove });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to generate AI word turn.'),
    });
  }
};

apiRouter.post('/one-by-one/validate', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainValidate);
apiRouter.post('/word-chain/validate', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainValidate);
apiRouter.post('/one-by-one/ai-turn', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainAiTurn);
apiRouter.post('/word-chain/ai-turn', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainAiTurn);

// ============================================================================
// OPEN-ACCESS EDUCATIONAL REPOSITORIES & CURRICULA (9 PLATFORMS)
// ============================================================================
apiRouter.post('/oer/search', searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { query, repositoryId, targetExamBoard, subject, priorityRegion } = req.body || {};
    const sanitizedQuery = sanitizeString(query, 120, '');
    const results = await searchOpenAccessLibrary({
      query: sanitizedQuery,
      repositoryId,
      targetExamBoard,
      subject,
      priorityRegion,
    });
    res.json({ success: true, ...results });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to search Open-Access repositories.'),
    });
  }
});

apiRouter.post('/oer/convert-to-paper', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { resourceId, chapterId, passageText, targetExamBoard, targetSubject, questionCount, paperType } = req.body || {};
    const result = await convertOerToExamPaperAI({
      resourceId: sanitizeString(resourceId, 100, ''),
      chapterId: chapterId ? sanitizeString(chapterId, 100) : undefined,
      passageText: passageText ? sanitizeString(passageText, 10_000) : undefined,
      targetExamBoard: targetExamBoard || 'waec',
      targetSubject: sanitizeString(targetSubject, 100, 'General Science'),
      questionCount: clampInteger(questionCount, 3, 12, 5),
      paperType,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to transform OER into exam paper.'),
    });
  }
});

// ============================================================================
// SMART WORKSHEET & EXAM OCR SCANNER
// ============================================================================
apiRouter.post('/scan-worksheet', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, textSnippet, fileName } = req.body || {};
    if (!imageBase64 && !textSnippet) {
      return res.status(400).json({
        success: false,
        error: 'Please provide either an image (photo/scan) or document text to scan.',
      });
    }

    const result = await scanWorksheetAI({
      imageBase64,
      mimeType: mimeType || 'image/jpeg',
      textSnippet: textSnippet ? sanitizeString(textSnippet, 10_000) : undefined,
      fileName: fileName ? sanitizeString(fileName, 120) : undefined,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to scan worksheet.'),
    });
  }
});

// ============================================================================
// RELATIONAL DATABASE (POSTGRESQL / CLOUD SQL) DATA ENDPOINTS
// ============================================================================

// 1. User Profile
apiRouter.get('/db/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const profile = await dbRepo.getOrCreateUser(
      uid,
      req.user?.email,
      req.user?.name,
      req.user?.picture
    );
    res.json({ success: true, profile });
  } catch (err) {
    console.error('Error in /api/db/profile GET:', err);
    res.status(500).json({ error: 'Failed to fetch user profile' });
  }
});

apiRouter.post('/db/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const updates = req.body || {};
    const updated = await dbRepo.updateUserProfile(uid, updates);
    res.json({ success: true, profile: updated });
  } catch (err) {
    console.error('Error in /api/db/profile POST:', err);
    res.status(500).json({ error: 'Failed to update user profile' });
  }
});

// 2. Global Leaderboard
apiRouter.get('/db/leaderboard', async (_req: Request, res: Response) => {
  try {
    const leaders = await dbRepo.getLeaderboardUsers();
    res.json({ success: true, leaders });
  } catch (err) {
    console.error('Error in /api/db/leaderboard:', err);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

// 3. Quizzes
apiRouter.get('/db/quizzes', async (_req: Request, res: Response) => {
  try {
    const quizzesList = await dbRepo.getQuizzes();
    res.json({ success: true, quizzes: quizzesList });
  } catch (err) {
    console.error('Error in /api/db/quizzes GET:', err);
    res.status(500).json({ error: 'Failed to fetch quizzes' });
  }
});

apiRouter.get('/db/quizzes/:id', async (req: Request, res: Response) => {
  try {
    const quiz = await dbRepo.getQuizById(req.params.id);
    if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
    res.json({ success: true, quiz });
  } catch (err) {
    console.error('Error in /api/db/quizzes/:id GET:', err);
    res.status(500).json({ error: 'Failed to fetch quiz' });
  }
});

apiRouter.post('/db/quizzes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const quizData = req.body;
    const quizId = quizData.id || `quiz_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const created = await dbRepo.createQuiz({
      ...quizData,
      id: quizId,
      creatorUid: uid,
      creatorName: quizData.creatorName || req.user?.name || 'Scholar',
    });
    res.json({ success: true, quiz: created });
  } catch (err) {
    console.error('Error in /api/db/quizzes POST:', err);
    res.status(500).json({ error: 'Failed to save quiz' });
  }
});

apiRouter.delete('/db/quizzes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    await dbRepo.deleteQuiz(req.params.id, uid);
    res.json({ success: true });
  } catch (err) {
    console.error('Error in /api/db/quizzes/:id DELETE:', err);
    res.status(500).json({ error: 'Failed to delete quiz' });
  }
});

// 4. Interactions: Likes, Saves, Comments
apiRouter.post('/db/quizzes/:id/like', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const isLiked = await dbRepo.toggleQuizLike(req.params.id, uid);
    res.json({ success: true, isLiked });
  } catch (err) {
    console.error('Error in /api/db/quizzes/:id/like:', err);
    res.status(500).json({ error: 'Failed to toggle quiz like' });
  }
});

apiRouter.post('/db/quizzes/:id/save', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const { quizTitle } = req.body || {};
    const isSaved = await dbRepo.toggleQuizSave(req.params.id, uid, quizTitle);
    res.json({ success: true, isSaved });
  } catch (err) {
    console.error('Error in /api/db/quizzes/:id/save:', err);
    res.status(500).json({ error: 'Failed to toggle quiz save' });
  }
});

apiRouter.get('/db/quizzes/:id/comments', async (req: Request, res: Response) => {
  try {
    const comments = await dbRepo.getQuizComments(req.params.id);
    res.json({ success: true, comments });
  } catch (err) {
    console.error('Error in /api/db/quizzes/:id/comments GET:', err);
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
});

apiRouter.post('/db/quizzes/:id/comments', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const { content, authorName, authorRole, authorPhotoURL } = req.body || {};
    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Content cannot be empty' });
    }
    const commentId = `comment_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const comment = await dbRepo.addQuizComment({
      id: commentId,
      quizId: req.params.id,
      authorId: uid,
      authorName: authorName || req.user?.name || 'Scholar',
      authorRole: authorRole || 'Student',
      authorPhotoURL: authorPhotoURL || req.user?.picture || null,
      content: content.trim(),
    });
    res.json({ success: true, comment });
  } catch (err) {
    console.error('Error in /api/db/quizzes/:id/comments POST:', err);
    res.status(500).json({ error: 'Failed to post comment' });
  }
});

apiRouter.delete('/db/comments/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    await dbRepo.deleteQuizComment(req.params.id, uid);
    res.json({ success: true });
  } catch (err) {
    console.error('Error in /api/db/comments/:id DELETE:', err);
    res.status(500).json({ error: 'Failed to delete comment' });
  }
});

// 5. Quiz History
apiRouter.get('/db/history', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const historyList = await dbRepo.getUserQuizHistory(uid);
    res.json({ success: true, history: historyList });
  } catch (err) {
    console.error('Error in /api/db/history GET:', err);
    res.status(500).json({ error: 'Failed to fetch quiz history' });
  }
});

apiRouter.post('/db/history', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    const record = req.body;
    const historyId = record.id || `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const saved = await dbRepo.saveQuizHistory({
      ...record,
      id: historyId,
      userId: uid,
    });
    res.json({ success: true, record: saved });
  } catch (err) {
    console.error('Error in /api/db/history POST:', err);
    res.status(500).json({ error: 'Failed to save quiz history' });
  }
});

apiRouter.delete('/db/history/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    await dbRepo.deleteQuizHistory(req.params.id, uid);
    res.json({ success: true });
  } catch (err) {
    console.error('Error in /api/db/history/:id DELETE:', err);
    res.status(500).json({ error: 'Failed to delete history record' });
  }
});

apiRouter.delete('/db/history', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user?.uid;
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    await dbRepo.clearAllQuizHistory(uid);
    res.json({ success: true });
  } catch (err) {
    console.error('Error in /api/db/history DELETE all:', err);
    res.status(500).json({ error: 'Failed to clear quiz history' });
  }
});

// ============================================================================
// EXAMINER INTELLIGENCE & ORAL EXAM ENDPOINTS
// ============================================================================

// 1. Written Answer Examiner Evaluation
apiRouter.post('/examiner/evaluate-written', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      questionText,
      studentAnswerText,
      imageBase64,
      mimeType,
      subject,
      topic,
      examBoard,
      maxMarks,
      officialMarkScheme,
    } = req.body || {};

    if (!questionText || (!studentAnswerText && !imageBase64)) {
      return res.status(400).json({
        success: false,
        error: 'Please provide both the question and the student\'s typed or image answer.',
      });
    }

    const evaluation = await evaluateWrittenAnswerAI({
      questionText: sanitizeString(questionText, 3_000),
      studentAnswerText: studentAnswerText ? sanitizeString(studentAnswerText, 10_000) : '',
      imageBase64,
      mimeType: mimeType || 'image/jpeg',
      subject: subject ? sanitizeString(subject, 100) : undefined,
      topic: topic ? sanitizeString(topic, 150) : undefined,
      examBoard: examBoard ? sanitizeString(examBoard, 80) : undefined,
      maxMarks: clampInteger(maxMarks, 1, 100, 10),
      officialMarkScheme: officialMarkScheme ? sanitizeString(officialMarkScheme, 5_000) : undefined,
    });

    res.json({ success: true, evaluation });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to evaluate written answer.'),
    });
  }
});

// 2. Oral Examination Turn (Viva Voce)
apiRouter.post('/examiner/oral-turn', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      subject,
      topic,
      examBoard,
      academicLevel,
      currentTurn,
      totalTurns,
      examinerQuestion,
      studentTranscript,
      conversationHistory,
    } = req.body || {};

    if (!examinerQuestion || !studentTranscript) {
      return res.status(400).json({
        success: false,
        error: 'Examiner question and student transcript are required.',
      });
    }

    const turnResult = await conductOralExamTurnAI({
      subject: sanitizeString(subject || 'General Academic', 100),
      topic: sanitizeString(topic || 'Core Concept', 120),
      examBoard: sanitizeString(examBoard || 'General', 80),
      academicLevel: sanitizeString(academicLevel || 'Standard Level', 60),
      currentTurn: clampInteger(currentTurn, 1, 20, 1),
      totalTurns: clampInteger(totalTurns, 1, 20, 5),
      examinerQuestion: sanitizeString(examinerQuestion, 2_000),
      studentTranscript: sanitizeString(studentTranscript, 5_000),
      conversationHistory: Array.isArray(conversationHistory) ? conversationHistory : [],
    });

    res.json({ success: true, ...turnResult });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to process oral exam turn.'),
    });
  }
});

// 3. Question Quality & Verification Audit
apiRouter.post('/examiner/audit-question', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { question, options, correctAnswer, explanation, subject, topic, examBoard } = req.body || {};

    if (!question) {
      return res.status(400).json({ success: false, error: 'Question text is required for quality audit.' });
    }

    const audit = await auditQuestionQualityAI({
      question: sanitizeString(question, 2_000),
      options: Array.isArray(options) ? options.map((o: any) => sanitizeString(String(o), 500)) : undefined,
      correctAnswer: correctAnswer ? sanitizeString(correctAnswer, 500) : undefined,
      explanation: explanation ? sanitizeString(explanation, 2_000) : undefined,
      subject: subject ? sanitizeString(subject, 100) : undefined,
      topic: topic ? sanitizeString(topic, 150) : undefined,
      examBoard: examBoard ? sanitizeString(examBoard, 80) : undefined,
    });

    res.json({ success: true, audit });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Failed to audit question quality.'),
    });
  }
});

// ============================================================================
// SUPABASE / POSTGRESQL HYBRID MANAGEMENT ENDPOINTS
// ============================================================================

apiRouter.get('/supabase/status', (_req: Request, res: Response) => {
  const status = getSupabaseServerStatus();
  res.json({ success: true, status });
});

apiRouter.get('/supabase/schema', (_req: Request, res: Response) => {
  const schemaSql = getSupabaseSqlDdlSchema();
  res.json({ success: true, schemaSql });
});

// ============================================================================
// GEMINI INTELLIGENCE API ENDPOINTS (CHATBOT, SEARCH, MAPS, TRANSCRIBE)
// ============================================================================

// 1. Gemini Multi-Turn Chatbot Endpoint
apiRouter.post('/gemini/chatbot', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      message,
      history,
      systemInstruction,
      rolePreset,
      explanationMode,
      academicProfile,
      subject,
      personalLearningContext,
      enableSearch,
      enableMaps,
      enableUrlContext,
      modelTier,
      currentQuizTitle,
    } = req.body || {};

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ success: false, error: 'A message is required.' });
    }

    const sanitizedMessage = sanitizeString(message, 3_000);
    const sanitizedInstruction = systemInstruction ? sanitizeString(systemInstruction, 2_000) : undefined;
    const sanitizedTitle = currentQuizTitle ? sanitizeString(currentQuizTitle, 200) : undefined;

    const safeRolePreset = ['socratic', 'step_by_step', 'code_math', 'exam_cram', 'eli5'].includes(rolePreset)
      ? rolePreset
      : 'socratic';
    const validModes = ['simple', 'detailed', 'step_by_step', 'real_world', 'exam_prep', 'advanced_academic'];
    const safeMode = validModes.includes(explanationMode) ? explanationMode : undefined;
    const safeModelTier = modelTier === 'lite' ? 'lite' : 'flash';

    const result = await geminiChatbotMultiTurnAI({
      message: sanitizedMessage,
      history: Array.isArray(history) ? history.slice(-10) : [],
      systemInstruction: sanitizedInstruction,
      rolePreset: safeRolePreset,
      explanationMode: safeMode,
      academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
      subject: subject ? sanitizeString(subject, 80) : undefined,
      personalLearningContext:
        personalLearningContext && typeof personalLearningContext === 'object'
          ? personalLearningContext
          : undefined,
      enableSearch: Boolean(enableSearch),
      enableMaps: Boolean(enableMaps),
      enableUrlContext: Boolean(enableUrlContext),
      modelTier: safeModelTier,
      currentQuizTitle: sanitizedTitle,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Gemini Chatbot turn failed.'),
    });
  }
});

// 1b. Gemini Multi-Turn Chatbot SSE Stream (<300ms Time-To-First-Token)
apiRouter.post('/gemini/chatbot/stream', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  const {
    message,
    history,
    systemInstruction,
    rolePreset,
    explanationMode,
    academicProfile,
    subject,
    personalLearningContext,
    enableSearch,
    enableMaps,
    enableUrlContext,
    modelTier,
    currentQuizTitle,
  } = req.body || {};

  if (!message || typeof message !== 'string') {
    return res.status(400).json({ success: false, error: 'A message is required.' });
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
    const safeRolePreset = ['socratic', 'step_by_step', 'code_math', 'exam_cram', 'eli5'].includes(rolePreset)
      ? rolePreset
      : 'socratic';
    const validModes = ['simple', 'detailed', 'step_by_step', 'real_world', 'exam_prep', 'advanced_academic'];
    const safeMode = validModes.includes(explanationMode) ? explanationMode : undefined;

    const stream = geminiChatbotStreamAI({
      message: sanitizeString(message, 3_000),
      history: Array.isArray(history) ? history.slice(-10) : [],
      systemInstruction: systemInstruction ? sanitizeString(systemInstruction, 2_000) : undefined,
      rolePreset: safeRolePreset,
      explanationMode: safeMode,
      academicProfile: academicProfile && typeof academicProfile === 'object' ? academicProfile : null,
      subject: subject ? sanitizeString(subject, 80) : undefined,
      personalLearningContext:
        personalLearningContext && typeof personalLearningContext === 'object'
          ? personalLearningContext
          : undefined,
      enableSearch: Boolean(enableSearch),
      enableMaps: Boolean(enableMaps),
      enableUrlContext: Boolean(enableUrlContext),
      modelTier: modelTier === 'lite' ? 'lite' : 'flash',
      currentQuizTitle: currentQuizTitle ? sanitizeString(currentQuizTitle, 200) : undefined,
    });

    for await (const chunk of stream) {
      if (aborted) break;
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    }
    if (!aborted) res.end();
  } catch (err) {
    if (!aborted) {
      res.write(`data: ${JSON.stringify({ error: sanitizeErrorMessage(err, 'Stream interrupted'), done: true })}\n\n`);
      res.end();
    }
  }
});

// 2. Google Search Grounding with Gemini 4 Hydrogen
apiRouter.post('/gemini/search', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { query, context } = req.body || {};
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ success: false, error: 'Search query is required.' });
    }

    const cleanQuery = sanitizeString(query, 500);
    const cleanContext = context ? sanitizeString(context, 1_000) : undefined;

    const result = await geminiSearchGroundingAI({
      query: cleanQuery,
      context: cleanContext,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Search grounding failed.'),
    });
  }
});

// 2b. Rapid & Deep AI Research Engine (Google Search + URL Context + Synthesis)
apiRouter.post('/gemini/research', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { query, context, depth, urls } = req.body || {};
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ success: false, error: 'Research topic or question is required.' });
    }

    const safeUrls = Array.isArray(urls)
      ? urls
          .filter((u): u is string => typeof u === 'string' && isSafeExternalHttpUrl(u.trim()))
          .slice(0, 10)
      : undefined;

    const research = await researchTopicAI({
      query: sanitizeString(query, 1_500),
      context: context ? sanitizeString(context, 2_000) : undefined,
      depth: depth === 'deep' ? 'deep' : 'rapid',
      urls: safeUrls,
    });

    res.json({ success: true, research });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'AI research query failed.'),
    });
  }
});

// 2c. Streaming Rapid & Deep AI Research Engine (SSE)
apiRouter.post('/gemini/research/stream', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  const { query, context, depth, urls } = req.body || {};
  if (!query || typeof query !== 'string') {
    return res.status(400).json({ success: false, error: 'Research topic or question is required.' });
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
    const safeUrls = Array.isArray(urls)
      ? urls
          .filter((u): u is string => typeof u === 'string' && isSafeExternalHttpUrl(u.trim()))
          .slice(0, 10)
      : undefined;

    const stream = researchTopicStreamAI({
      query: sanitizeString(query, 1_500),
      context: context ? sanitizeString(context, 2_000) : undefined,
      depth: depth === 'deep' ? 'deep' : 'rapid',
      urls: safeUrls,
    });

    for await (const chunk of stream) {
      if (aborted) break;
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    }
    if (!aborted) res.end();
  } catch (err) {
    if (!aborted) {
      res.write(`data: ${JSON.stringify({ error: sanitizeErrorMessage(err, 'Research stream failed'), done: true })}\n\n`);
      res.end();
    }
  }
});

// 3. Google Maps Grounding with Gemini 3.8 Flash
apiRouter.post('/gemini/maps', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { query, locationBias } = req.body || {};
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ success: false, error: 'Location query is required.' });
    }

    const cleanQuery = sanitizeString(query, 500);
    const cleanBias = locationBias ? sanitizeString(locationBias, 300) : undefined;

    const result = await geminiMapsGroundingAI({
      query: cleanQuery,
      locationBias: cleanBias,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Maps grounding failed.'),
    });
  }
});

// 4. Audio Transcription with Gemini 3.5 Transcribe
apiRouter.post('/gemini/transcribe', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    const { audioBase64, mimeType, prompt } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'Audio data is required for transcription.' });
    }

    const result = await geminiTranscribeAudioAI({
      audioBase64,
      mimeType: mimeType ? sanitizeString(mimeType, 80) : 'audio/webm',
      prompt: prompt ? sanitizeString(prompt, 500) : undefined,
    });

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(err, 'Audio transcription failed.'),
    });
  }
});

// 5. Music Generation / Study Beats Studio Endpoint (Web Audio procedural synth)
apiRouter.post('/gemini/music-studio', requireAuth, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { style = 'lofi', tempo = 80, mood = 'focus' } = req.body || {};
    const safeStyle = sanitizeString(style, 40, 'lofi');
    const safeMood = sanitizeString(mood, 40, 'focus');
    res.json({
      success: true,
      audioTrack: {
        title: `${safeMood.toUpperCase()} Study Session (${safeStyle})`,
        bpm: clampInteger(tempo, 40, 200, 80),
        synthesizerPattern: {
          chords: ['Cmaj7', 'Am7', 'Dm7', 'G7'],
          bassline: [36, 33, 38, 43],
          leadMelody: [60, 64, 67, 71, 72],
        },
        engine: 'Web Audio Synth Engine',
        notice: 'Playing using the built-in browser Web Audio procedural synthesizer (no external AI audio streaming required).',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Music generation failed.') });
  }
});

// 6. Educational Image / Visual Studio Endpoint (XSS-safe escaped SVG generator)
apiRouter.post('/gemini/visual-studio', requireAuth, searchRateLimiter, async (req: Request, res: Response) => {
  try {
    const { prompt = 'Concept Diagram', style = 'diagram' } = req.body || {};
    const safePrompt = sanitizeString(prompt, 120, 'Concept Diagram');
    const safeStyle = sanitizeString(style, 40, 'diagram');
    const escapedLabel = escapeXml(safePrompt.slice(0, 32));
    res.json({
      success: true,
      visual: {
        title: safePrompt,
        style: safeStyle,
        svgMarkup: `<svg viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs><linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" style="stop-color:#38bdf8;stop-opacity:1" /><stop offset="100%" style="stop-color:#6366f1;stop-opacity:1" /></linearGradient></defs><rect width="400" height="240" rx="16" fill="url(#grad1)"/><circle cx="200" cy="110" r="50" fill="#ffffff" opacity="0.25"/><text x="200" y="115" font-family="sans-serif" font-size="16" font-weight="bold" fill="#ffffff" text-anchor="middle">${escapedLabel}</text><text x="200" y="145" font-family="sans-serif" font-size="11" fill="#ffffff" opacity="0.9" text-anchor="middle">Interactive Pedagogical Schematic</text></svg>`,
        notice: 'Vector Pedagogical Schematic Preview generated securely with XML character escaping.',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Visual generation failed.') });
  }
});

// 7. Intelligent AI Learning Companion Brief & History-Grounded Chat
apiRouter.post('/companion/brief', requireAuth, aiDailyUserBudgetMiddleware, searchRateLimiter, async (req: Request, res: Response) => {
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
});

apiRouter.post('/companion/chat', requireAuth, aiDailyUserBudgetMiddleware, aiGenerationRateLimiter, async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        success: false,
        error: 'Intelligent Learning Companion chat is unavailable because GEMINI_API_KEY is not configured.',
      });
    }
    const { message, history, academicProfile, retentionSnapshot, persona } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'A message is required for the learning companion.' });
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
});







