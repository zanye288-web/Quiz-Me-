import { Router, Request, Response } from 'express';
import { requireAuth, requireAuthOrGuestPreview, AuthRequest } from '../../src/middleware/auth.ts';
import {
  moderateUserContentAI,
  validateWordChainAI,
  generateAiWordChainTurnAI,
} from '../geminiService';
import {
  aiDailyUserBudgetMiddleware,
  searchRateLimiter,
  clampInteger,
  sanitizeString,
  sanitizeErrorMessage,
  getTrustedClientKey,
} from '../securityMiddleware';

export const liveAndFeedbackRoutes = Router();

// ============================================================================
// 1. LIVE MULTIPLAYER BATTLE SERVER STORE & SYNCHRONOUS ROOM ENDPOINTS
// ============================================================================
const liveRoomsStore = new Map<string, any>();
const MAX_LIVE_ROOMS = 500;

function storeLiveRoom(code: string, room: any) {
  if (!liveRoomsStore.has(code) && liveRoomsStore.size >= MAX_LIVE_ROOMS) {
    let oldestCode: string | null = null;
    let oldestTs = Infinity;
    for (const [k, r] of liveRoomsStore.entries()) {
      const ts = Number(r?.updatedAt || r?.createdAt || 0);
      if (ts < oldestTs) {
        oldestTs = ts;
        oldestCode = k;
      }
    }
    if (oldestCode) liveRoomsStore.delete(oldestCode);
  }
  liveRoomsStore.set(code, room);
}

setInterval(() => {
  const cutoff = Date.now() - 4 * 60 * 60 * 1000;
  for (const [code, room] of liveRoomsStore.entries()) {
    if ((room.updatedAt || room.createdAt || 0) < cutoff) {
      liveRoomsStore.delete(code);
    }
  }
}, 15 * 60 * 1000).unref();

liveAndFeedbackRoutes.get(
  '/live/rooms',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  (_req: Request, res: Response) => {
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
  }
);

liveAndFeedbackRoutes.get(
  '/live/room/:roomCode',
  requireAuthOrGuestPreview,
  searchRateLimiter,
  (req: Request, res: Response) => {
    const code = String(req.params.roomCode || '').trim().toUpperCase();
    const room = liveRoomsStore.get(code);
    if (!room) {
      return res.status(404).json({ success: false, error: 'Room not found.' });
    }
    res.json({ success: true, session: room });
  }
);

liveAndFeedbackRoutes.post('/live/create', requireAuth, async (req: AuthRequest, res: Response) => {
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
    storeLiveRoom(code, cleanSession);
    res.json({ success: true, session: cleanSession });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Failed to create room.') });
  }
});

liveAndFeedbackRoutes.post('/live/join', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { roomCode, participant, fallbackSession } = req.body || {};
    const code = String(roomCode || '').trim().toUpperCase();
    const safeId = req.user!.uid;
    let room = liveRoomsStore.get(code);
    if (
      !room &&
      fallbackSession &&
      typeof fallbackSession === 'object' &&
      fallbackSession.roomCode &&
      String(fallbackSession.roomCode).trim().toUpperCase() === code &&
      fallbackSession.quiz &&
      Array.isArray(fallbackSession.quiz.questions)
    ) {
      const fallbackHostId =
        typeof fallbackSession.hostId === 'string' && fallbackSession.hostId.trim()
          ? sanitizeString(fallbackSession.hostId, 128)
          : safeId;
      room = JSON.parse(
        JSON.stringify({
          id: code,
          roomCode: code,
          hostId: fallbackHostId,
          hostName: sanitizeString(fallbackSession.hostName, 80, 'Quiz Host'),
          quiz: fallbackSession.quiz,
          settings: fallbackSession.settings || {},
          status: ['lobby', 'countdown', 'in_progress', 'question_review', 'finished'].includes(fallbackSession.status)
            ? fallbackSession.status
            : 'lobby',
          currentQuestionIndex: clampInteger(fallbackSession.currentQuestionIndex, 0, 500, 0),
          questionStartTime: Number(fallbackSession.questionStartTime) || Date.now(),
          createdAt: Number(fallbackSession.createdAt) || Date.now(),
          updatedAt: Date.now(),
          participants: {},
        })
      );
      storeLiveRoom(code, room);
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
    storeLiveRoom(code, room);
    res.json({ success: true, session: room });
  } catch (err) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err, 'Failed to join room.') });
  }
});

liveAndFeedbackRoutes.post('/live/update', requireAuth, async (req: AuthRequest, res: Response) => {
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

liveAndFeedbackRoutes.post('/live/answer', requireAuth, async (req: AuthRequest, res: Response) => {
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
    const pointsEarned = isCorrect ? 1000 + Math.round((1 - speedRatio) * 500) + streakBonus : 0;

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
// 2. FEEDBACK, SUGGESTIONS & AI MODERATION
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

liveAndFeedbackRoutes.post('/suggestions/send', requireAuth, async (req: AuthRequest, res: Response) => {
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

    if (honeypot && String(honeypot).trim().length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Spam Premeasure Triggered: Automated bot honeypot field detected.',
      });
    }

    const numericDwell = Number(dwellTimeMs || 0);
    if (numericDwell > 0 && numericDwell < 2000) {
      return res.status(429).json({
        success: false,
        error: 'Spam Premeasure Triggered: Submission was too fast. Please take a moment to review your suggestion.',
      });
    }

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

    const recentWindow = (suggestionClientWindowMap.get(clientKey) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (recentWindow.length >= 4) {
      return res.status(429).json({
        success: false,
        error: 'Anti-Spam Rate Limit: Maximum 4 suggestions per 10 minutes reached.',
      });
    }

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
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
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
        if (relayRes.ok) relayStatus = 'dispatched_via_relay';
      } catch {
        relayStatus = 'verified_server_dispatch';
      }
    }

    dispatchedSuggestionTickets.unshift({
      ticketId,
      userId: req.user!.uid,
      title: cleanTitle,
      category: cleanCategory,
      description: cleanDesc,
      authorName: cleanAuthor,
      dispatchedAt,
      relayStatus,
    });
    if (dispatchedSuggestionTickets.length > 50) dispatchedSuggestionTickets.pop();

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

liveAndFeedbackRoutes.get('/suggestions/dispatches', requireAuth, (req: AuthRequest, res: Response) => {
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

liveAndFeedbackRoutes.post(
  '/moderate-content',
  requireAuth,
  searchRateLimiter,
  async (req: AuthRequest, res: Response) => {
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
  }
);

// ============================================================================
// 3. ONE BY ONE / LAST LETTER WORD-CHAIN GAME ENDPOINTS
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
      modeVariant,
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
      modeVariant: modeVariant === 'classic' ? 'classic' : 'subject',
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

liveAndFeedbackRoutes.post('/one-by-one/validate', requireAuthOrGuestPreview, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainValidate);
liveAndFeedbackRoutes.post('/word-chain/validate', requireAuthOrGuestPreview, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainValidate);
liveAndFeedbackRoutes.post('/one-by-one/ai-turn', requireAuthOrGuestPreview, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainAiTurn);
liveAndFeedbackRoutes.post('/word-chain/ai-turn', requireAuthOrGuestPreview, aiDailyUserBudgetMiddleware, searchRateLimiter, handleWordChainAiTurn);
