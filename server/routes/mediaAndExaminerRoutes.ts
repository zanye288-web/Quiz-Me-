import { Router, Request, Response } from 'express';
import { requireAuthOrGuestPreview } from '../../src/middleware/auth.ts';
import {
  transcribeSpokenAnswerAI,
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
} from '../geminiService';
import { verifyQuestionQualityBatchAI } from '../services/QuestionQualityService';
import {
  searchAllImages,
  searchWebImages,
  searchWikimediaImages,
  collateEducationalImage,
} from '../imageService';
import {
  synthesizeGoogleCloudSpeech,
  streamSpeechSegments,
  getTtsHealthSnapshot,
} from '../ttsService';
import type {
  CustomPronunciationRule,
  EducationalSpeechProfile,
} from '../../src/utils/speechPreprocessor';
import { lookupAcademicDictionaryTerm } from '../services/DictionaryService';
import { searchOpenAccessLibrary, convertOerToExamPaperAI } from '../oerService';
import {
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  searchRateLimiter,
  ttsRateLimiter,
  isSafeExternalHttpUrl,
  clampInteger,
  sanitizeString,
  sanitizeErrorMessage,
  escapeXml,
  validateUploadedFiles,
} from '../securityMiddleware';

export const mediaAndExaminerRoutes = Router();

// 1. Visual Image Search (Authenticated, rate limited)
mediaAndExaminerRoutes.post(
  '/search-images',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { query, engine = 'all', limit = 12 } = req.body || {};
      const q = sanitizeString(query, 120);

      if (!q) {
        return res.json({ success: true, images: [] });
      }

      const searchLimit = clampInteger(limit, 4, 24, 12);
      const images =
        engine === 'web'
          ? await searchWebImages(q, searchLimit)
          : engine === 'wikimedia'
          ? await searchWikimediaImages(q, searchLimit)
          : await searchAllImages(q, searchLimit, 'all');

      return res.json({ success: true, images });
    } catch (err: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(err, 'Image search temporarily unavailable'),
      });
    }
  }
);

// 2. Planned & Verified Educational Image Collation Endpoint
mediaAndExaminerRoutes.post(
  '/image/plan-and-search',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { subject, topic, question, educationalPurpose, learnerLevel, requestedType, academicProfile } =
        req.body || {};
      if (!topic && !question) {
        return res.status(400).json({
          success: false,
          error: 'Topic or question is required for visual planning.',
        });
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
  }
);

const ALLOWED_SPEECH_PROFILES: readonly EducationalSpeechProfile[] = [
  'general',
  'tutor',
  'study_notes',
  'flashcards',
  'mathematics',
  'science',
  'past_papers',
  'podcast',
];

function sanitizePronunciationRules(raw: unknown): CustomPronunciationRule[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 40)
    .map((item: any, idx) => ({
      id: sanitizeString(String(item?.id || `rule_${idx}`), 40),
      term: sanitizeString(String(item?.term || ''), 60),
      spokenAs: sanitizeString(String(item?.spokenAs || ''), 120),
      caseSensitive: Boolean(item?.caseSensitive),
      wholeWord: item?.wholeWord !== false,
      enabled: item?.enabled !== false,
    }))
    .filter((r) => r.term.length > 0 && r.spokenAs.length > 0);
}

// 3. Text-to-Speech Health & Voice Infrastructure Diagnostics
mediaAndExaminerRoutes.get(
  '/tts/health',
  requireAuthOrGuestPreview,
  (_req: Request, res: Response) => {
    res.json({
      success: true,
      ...getTtsHealthSnapshot(),
    });
  }
);

// 3A. Text-to-Speech Synthesis (Unary / Multi-Segment Stitched)
mediaAndExaminerRoutes.post(
  '/tts',
  requireAuthOrGuestPreview,
  ttsRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        text,
        languageCode,
        voiceName,
        geminiVoice,
        stylePrompt,
        preferredEngine,
        voiceDesignMode,
        gender,
        speakingRate,
        pitch,
        profile,
        autoMathSpeech,
        autoExpandAcronyms,
        readCodeSnippet,
        customPronunciations,
        skipPreprocessing,
      } = req.body || {};

      if (!text || typeof text !== 'string') {
        return res.status(400).json({
          success: false,
          error: 'Text is required for TTS synthesis.',
        });
      }

      const sanitizedText = sanitizeString(text, 16_000);
      const allowedEngines = ['auto', 'gemini_ai', 'free_human', 'google_cloud', 'browser'] as const;
      const safeEngine = allowedEngines.includes(preferredEngine) ? preferredEngine : 'auto';
      const safeProfile: EducationalSpeechProfile = ALLOWED_SPEECH_PROFILES.includes(profile)
        ? profile
        : 'general';

      const result = await synthesizeGoogleCloudSpeech({
        text: sanitizedText,
        languageCode: languageCode ? sanitizeString(languageCode, 20) : 'en-US',
        voiceName: voiceName ? sanitizeString(voiceName, 64) : undefined,
        geminiVoice: geminiVoice ? sanitizeString(geminiVoice, 30) : undefined,
        stylePrompt: stylePrompt ? sanitizeString(stylePrompt, 240) : undefined,
        preferredEngine: safeEngine,
        voiceDesignMode: Boolean(voiceDesignMode),
        gender: ['FEMALE', 'MALE', 'NEUTRAL'].includes(gender) ? gender : 'NEUTRAL',
        speakingRate: Math.max(0.25, Math.min(2.0, Number(speakingRate) || 1.0)),
        pitch: Math.max(-20.0, Math.min(20.0, Number(pitch) || 0.0)),
        profile: safeProfile,
        autoMathSpeech: autoMathSpeech !== false,
        autoExpandAcronyms: autoExpandAcronyms !== false,
        readCodeSnippet: Boolean(readCodeSnippet),
        customPronunciations: sanitizePronunciationRules(customPronunciations),
        skipPreprocessing: Boolean(skipPreprocessing),
      });

      res.json(result);
    } catch (error: unknown) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(error, 'Failed to synthesize speech.'),
        fallbackToBrowser: true,
      });
    }
  }
);

// 3B. Progressive Segmented TTS Stream (NDJSON for fast Time-To-First-Audio on long passages)
mediaAndExaminerRoutes.post(
  '/tts/stream',
  requireAuthOrGuestPreview,
  ttsRateLimiter,
  async (req: Request, res: Response) => {
    const {
      text,
      languageCode,
      voiceName,
      geminiVoice,
      stylePrompt,
      preferredEngine,
      voiceDesignMode,
      gender,
      speakingRate,
      pitch,
      profile,
      autoMathSpeech,
      autoExpandAcronyms,
      readCodeSnippet,
      customPronunciations,
    } = req.body || {};

    if (!text || typeof text !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Text is required for streaming TTS synthesis.',
      });
    }

    const sanitizedText = sanitizeString(text, 20_000);
    const allowedEngines = ['auto', 'gemini_ai', 'free_human', 'google_cloud', 'browser'] as const;
    const safeEngine = allowedEngines.includes(preferredEngine) ? preferredEngine : 'auto';
    const safeProfile: EducationalSpeechProfile = ALLOWED_SPEECH_PROFILES.includes(profile)
      ? profile
      : 'general';

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    try {
      for await (const event of streamSpeechSegments({
        text: sanitizedText,
        languageCode: languageCode ? sanitizeString(languageCode, 20) : 'en-US',
        voiceName: voiceName ? sanitizeString(voiceName, 64) : undefined,
        geminiVoice: geminiVoice ? sanitizeString(geminiVoice, 30) : undefined,
        stylePrompt: stylePrompt ? sanitizeString(stylePrompt, 240) : undefined,
        preferredEngine: safeEngine,
        voiceDesignMode: Boolean(voiceDesignMode),
        gender: ['FEMALE', 'MALE', 'NEUTRAL'].includes(gender) ? gender : 'NEUTRAL',
        speakingRate: Math.max(0.25, Math.min(2.0, Number(speakingRate) || 1.0)),
        pitch: Math.max(-20.0, Math.min(20.0, Number(pitch) || 0.0)),
        profile: safeProfile,
        autoMathSpeech: autoMathSpeech !== false,
        autoExpandAcronyms: autoExpandAcronyms !== false,
        readCodeSnippet: Boolean(readCodeSnippet),
        customPronunciations: sanitizePronunciationRules(customPronunciations),
      })) {
        if (clientClosed) break;
        res.write(`${JSON.stringify(event)}\n`);
      }
    } catch (error: unknown) {
      if (!clientClosed) {
        res.write(
          `${JSON.stringify({
            type: 'error',
            fallbackToBrowser: true,
            error: sanitizeErrorMessage(error, 'Streaming TTS interrupted.'),
          })}\n`
        );
      }
    } finally {
      if (!clientClosed) {
        res.end();
      }
    }
  }
);

// 3B. Advanced Academic Dictionary & Lexicon Lookup
mediaAndExaminerRoutes.post(
  '/dictionary/lookup',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { term, subject, language } = req.body || {};
      const cleanTerm = sanitizeString(term, 100);
      if (!cleanTerm) {
        return res.status(400).json({
          success: false,
          error: 'Please enter a word or academic term to look up.',
        });
      }

      const entry = await lookupAcademicDictionaryTerm({
        term: cleanTerm,
        subject: subject ? sanitizeString(subject, 60) : undefined,
        language: language ? sanitizeString(language, 40) : undefined,
      });

      res.json({ success: true, entry });
    } catch (error: unknown) {
      res.status(404).json({
        success: false,
        error: sanitizeErrorMessage(error, 'Dictionary lookup unavailable for that term.'),
      });
    }
  }
);

// 4. Spoken Quiz Answer Transcription
mediaAndExaminerRoutes.post(
  '/transcribe-answer',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType, language, options, question } = req.body;
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ success: false, error: 'Audio data is required.' });
      }
      const validatedAudio = validateUploadedFiles([
        {
          name: 'spoken_answer',
          mimeType: mimeType ? sanitizeString(mimeType, 60) : 'audio/webm',
          base64Data: audioBase64,
        },
      ]);
      if (validatedAudio.length === 0) {
        return res.status(400).json({ success: false, error: 'Invalid audio attachment.' });
      }

      const result = await transcribeSpokenAnswerAI({
        audioBase64: validatedAudio[0].base64Data,
        mimeType: validatedAudio[0].mimeType,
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
  }
);

// 5. Open-Access Educational Repositories
mediaAndExaminerRoutes.post('/oer/search', searchRateLimiter, async (req: Request, res: Response) => {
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

mediaAndExaminerRoutes.post(
  '/oer/convert-to-paper',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { resourceId, chapterId, passageText, targetExamBoard, targetSubject, questionCount, paperType } =
        req.body || {};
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
  }
);

// 6. Smart Worksheet & Exam OCR Scanner
mediaAndExaminerRoutes.post(
  '/scan-worksheet',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, textSnippet, fileName } = req.body || {};
      if (!imageBase64 && !textSnippet) {
        return res.status(400).json({
          success: false,
          error: 'Please provide either an image (photo/scan) or document text to scan.',
        });
      }

      let safeBase64 = imageBase64;
      let safeMime = mimeType ? sanitizeString(mimeType, 60) : 'image/jpeg';
      if (imageBase64) {
        const validated = validateUploadedFiles([
          { name: fileName || 'worksheet', mimeType: safeMime, base64Data: imageBase64 },
        ]);
        if (validated.length === 0) {
          return res.status(400).json({ success: false, error: 'Invalid worksheet file payload.' });
        }
        safeBase64 = validated[0].base64Data;
        safeMime = validated[0].mimeType;
      }

      const result = await scanWorksheetAI({
        imageBase64: safeBase64,
        mimeType: safeMime,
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
  }
);

// 7. Examiner Intelligence & Oral Exam
mediaAndExaminerRoutes.post(
  '/examiner/evaluate-written',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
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
          error: "Please provide both the question and the student's typed or image answer.",
        });
      }

      let safeBase64 = imageBase64;
      let safeMime = mimeType ? sanitizeString(mimeType, 60) : 'image/jpeg';
      if (imageBase64) {
        const validated = validateUploadedFiles([
          { name: 'written_answer', mimeType: safeMime, base64Data: imageBase64 },
        ]);
        if (validated.length === 0) {
          return res.status(400).json({ success: false, error: 'Invalid image answer attachment.' });
        }
        safeBase64 = validated[0].base64Data;
        safeMime = validated[0].mimeType;
      }

      const evaluation = await evaluateWrittenAnswerAI({
        questionText: sanitizeString(questionText, 3_000),
        studentAnswerText: studentAnswerText ? sanitizeString(studentAnswerText, 10_000) : '',
        imageBase64: safeBase64,
        mimeType: safeMime,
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
  }
);

mediaAndExaminerRoutes.post(
  '/examiner/oral-turn',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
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
  }
);

mediaAndExaminerRoutes.post(
  '/examiner/audit-question',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { question, options, correctAnswer, explanation, subject, topic, examBoard } = req.body || {};

      if (!question) {
        return res.status(400).json({
          success: false,
          error: 'Question text is required for quality audit.',
        });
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
  }
);

mediaAndExaminerRoutes.post(
  '/examiner/verify-quality-batch',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const {
        questions,
        targetBoard,
        targetDifficulty,
        learningObjectives,
        enableSearchGrounding,
      } = req.body || {};

      if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'At least one question is required for batch quality verification.',
        });
      }

      const sanitizedQuestions = questions
        .slice(0, 25)
        .filter((item: unknown) => item && typeof item === 'object' && typeof (item as any).question === 'string')
        .map((item: any, idx: number) => ({
          id: sanitizeString(item.id || `item_${idx + 1}`, 80),
          question: sanitizeString(item.question, 1_500),
          questionType: item.questionType ? sanitizeString(item.questionType, 60) : undefined,
          options: Array.isArray(item.options)
            ? item.options.slice(0, 8).map((o: unknown) => sanitizeString(String(o), 350))
            : undefined,
          correctAnswer: sanitizeString(item.correctAnswer ?? '', 400),
          explanation: item.explanation ? sanitizeString(item.explanation, 1_500) : undefined,
          subject: item.subject ? sanitizeString(item.subject, 80) : undefined,
          topic: item.topic ? sanitizeString(item.topic, 120) : undefined,
          difficulty: item.difficulty ? sanitizeString(item.difficulty, 40) : undefined,
          examBoard: item.examBoard ? sanitizeString(item.examBoard, 60) : undefined,
          yearTag: item.yearTag ? sanitizeString(item.yearTag, 20) : undefined,
        }));

      if (sanitizedQuestions.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'No valid question payloads were provided.',
        });
      }

      const safeObjectives = Array.isArray(learningObjectives)
        ? learningObjectives.slice(0, 12).map((o: unknown) => sanitizeString(String(o), 220)).filter(Boolean)
        : undefined;

      const verification = await verifyQuestionQualityBatchAI({
        questions: sanitizedQuestions,
        targetBoard: targetBoard ? sanitizeString(targetBoard, 80) : undefined,
        targetDifficulty: targetDifficulty ? sanitizeString(targetDifficulty, 40) : undefined,
        learningObjectives: safeObjectives,
        enableSearchGrounding: enableSearchGrounding !== false,
      });

      return res.json({
        success: true,
        results: verification.results,
        modelUsed: verification.modelUsed,
      });
    } catch (err) {
      const msg = sanitizeErrorMessage(err, 'Failed to verify question batch quality.');
      const status = msg.toLowerCase().includes('gemini_api_key') ? 503 : 500;
      return res.status(status).json({
        success: false,
        error: msg,
      });
    }
  }
);

// 8. Gemini Chatbot, Search, Research, Maps, Audio & Visual Studio
mediaAndExaminerRoutes.post(
  '/gemini/chatbot',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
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

      const safeRolePreset = ['socratic', 'step_by_step', 'code_math', 'exam_cram', 'eli5'].includes(rolePreset)
        ? rolePreset
        : 'socratic';
      const validModes = ['simple', 'detailed', 'step_by_step', 'real_world', 'exam_prep', 'advanced_academic'];
      const safeMode = validModes.includes(explanationMode) ? explanationMode : undefined;

      const result = await geminiChatbotMultiTurnAI({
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

      res.json({ success: true, ...result });
    } catch (err) {
      res.status(503).json({
        success: false,
        error: sanitizeErrorMessage(err, 'Gemini Chatbot turn failed.'),
      });
    }
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/chatbot/stream',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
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
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/search',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { query, context } = req.body || {};
      if (!query || typeof query !== 'string') {
        return res.status(400).json({ success: false, error: 'Search query is required.' });
      }
      const result = await geminiSearchGroundingAI({
        query: sanitizeString(query, 500),
        context: context ? sanitizeString(context, 1_000) : undefined,
      });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(err, 'Search grounding failed.'),
      });
    }
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/research',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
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
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/research/stream',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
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
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/maps',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { query, locationBias } = req.body || {};
      if (!query || typeof query !== 'string') {
        return res.status(400).json({ success: false, error: 'Location query is required.' });
      }
      const result = await geminiMapsGroundingAI({
        query: sanitizeString(query, 500),
        locationBias: locationBias ? sanitizeString(locationBias, 300) : undefined,
      });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(err, 'Maps grounding failed.'),
      });
    }
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/transcribe',
  requireAuthOrGuestPreview,
  aiDailyUserBudgetMiddleware,
  aiGenerationRateLimiter,
  async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType, prompt } = req.body || {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ success: false, error: 'Audio data is required for transcription.' });
      }
      const validated = validateUploadedFiles([
        {
          name: 'audio_clip',
          mimeType: mimeType ? sanitizeString(mimeType, 80) : 'audio/webm',
          base64Data: audioBase64,
        },
      ]);
      if (validated.length === 0) {
        return res.status(400).json({ success: false, error: 'Invalid audio payload.' });
      }

      const result = await geminiTranscribeAudioAI({
        audioBase64: validated[0].base64Data,
        mimeType: validated[0].mimeType,
        prompt: prompt ? sanitizeString(prompt, 500) : undefined,
      });

      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({
        success: false,
        error: sanitizeErrorMessage(err, 'Audio transcription failed.'),
      });
    }
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/music-studio',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  async (req: Request, res: Response) => {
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
  }
);

mediaAndExaminerRoutes.post(
  '/gemini/visual-studio',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  async (req: Request, res: Response) => {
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
  }
);
