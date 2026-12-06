import type { Question } from '../types/quiz';

export type VersusPlayerId = 'p1' | 'p2';
export type VersusDeckCategory = 'all' | 'stem' | 'humanities';

export interface VersusPlayerAnswerRecord {
  questionId: number;
  questionText: string;
  selected: string;
  correctAnswer: string;
  isCorrect: boolean;
  responseMs: number;
  pointsEarned: number;
}

export interface VersusLastFeedback {
  isCorrect: boolean;
  pointsEarned: number;
  responseMs: number;
  questionNumber: number;
}

export interface VersusPlayerState {
  id: VersusPlayerId;
  name: string;
  currentIndex: number;
  score: number;
  correctCount: number;
  combo: number;
  bestCombo: number;
  totalResponseMs: number;
  fastestResponseMs: number | null;
  questionStartedAtMs: number;
  finishedAtMs: number | null;
  lastFeedback: VersusLastFeedback | null;
  answers: VersusPlayerAnswerRecord[];
}

export interface VersusLiveComparison {
  p1ProgressPercent: number;
  p2ProgressPercent: number;
  p1AvgSpeedSec: number;
  p2AvgSpeedSec: number;
  p1AccuracyPercent: number;
  p2AccuracyPercent: number;
  p1PaceQpm: number;
  p2PaceQpm: number;
  scoreLeader: VersusPlayerId | 'tie';
  scoreDiff: number;
  speedLeader: VersusPlayerId | 'tie';
  progressLeader: VersusPlayerId | 'tie';
  bothFinished: boolean;
}

export function createVersusPlayerState(
  id: VersusPlayerId,
  name: string,
  startTimeMs: number
): VersusPlayerState {
  return {
    id,
    name: name.trim() || (id === 'p1' ? 'Player 1' : 'Player 2'),
    currentIndex: 0,
    score: 0,
    correctCount: 0,
    combo: 0,
    bestCombo: 0,
    totalResponseMs: 0,
    fastestResponseMs: null,
    questionStartedAtMs: startTimeMs,
    finishedAtMs: null,
    lastFeedback: null,
    answers: [],
  };
}

export function calculateVersusSpeedPoints(
  isCorrect: boolean,
  responseMs: number,
  nextCombo: number
): number {
  if (!isCorrect) return 0;
  const basePoints = 100;
  const speedBonus =
    responseMs <= 2000 ? 50 : responseMs <= 4000 ? 35 : responseMs <= 7000 ? 20 : 10;
  const comboBonus = Math.min(50, Math.max(0, nextCombo - 1) * 10);
  return basePoints + speedBonus + comboBonus;
}

export function applyVersusAnswer(
  player: VersusPlayerState,
  question: Question,
  selectedOption: string,
  totalQuestions: number,
  nowMs: number
): VersusPlayerState {
  if (player.finishedAtMs !== null || player.currentIndex >= totalQuestions) {
    return player;
  }

  const responseMs = Math.max(120, Math.round(nowMs - player.questionStartedAtMs));
  const isCorrect = selectedOption === question.correct_answer;
  const nextCombo = isCorrect ? player.combo + 1 : 0;
  const pointsEarned = calculateVersusSpeedPoints(isCorrect, responseMs, nextCombo);
  const nextIndex = player.currentIndex + 1;
  const isDone = nextIndex >= totalQuestions;

  const answerRecord: VersusPlayerAnswerRecord = {
    questionId: question.id,
    questionText: question.question,
    selected: selectedOption,
    correctAnswer: question.correct_answer,
    isCorrect,
    responseMs,
    pointsEarned,
  };

  return {
    ...player,
    currentIndex: nextIndex,
    score: player.score + pointsEarned,
    correctCount: player.correctCount + (isCorrect ? 1 : 0),
    combo: nextCombo,
    bestCombo: Math.max(player.bestCombo, nextCombo),
    totalResponseMs: player.totalResponseMs + responseMs,
    fastestResponseMs:
      player.fastestResponseMs === null
        ? responseMs
        : Math.min(player.fastestResponseMs, responseMs),
    questionStartedAtMs: nowMs,
    finishedAtMs: isDone ? nowMs : null,
    lastFeedback: {
      isCorrect,
      pointsEarned,
      responseMs,
      questionNumber: player.currentIndex + 1,
    },
    answers: [...player.answers, answerRecord],
  };
}

export function computeVersusLiveComparison(
  p1: VersusPlayerState,
  p2: VersusPlayerState,
  totalQuestions: number,
  matchElapsedMs: number
): VersusLiveComparison {
  const safeTotal = Math.max(1, totalQuestions);
  const p1Answered = p1.answers.length;
  const p2Answered = p2.answers.length;

  const p1ProgressPercent = Math.min(100, Math.round((p1Answered / safeTotal) * 100));
  const p2ProgressPercent = Math.min(100, Math.round((p2Answered / safeTotal) * 100));

  const p1AvgSpeedSec =
    p1Answered > 0 ? Number((p1.totalResponseMs / p1Answered / 1000).toFixed(2)) : 0;
  const p2AvgSpeedSec =
    p2Answered > 0 ? Number((p2.totalResponseMs / p2Answered / 1000).toFixed(2)) : 0;

  const p1AccuracyPercent =
    p1Answered > 0 ? Math.round((p1.correctCount / p1Answered) * 100) : 0;
  const p2AccuracyPercent =
    p2Answered > 0 ? Math.round((p2.correctCount / p2Answered) * 100) : 0;

  const p1Minutes = Math.max(0.05, (p1.totalResponseMs || matchElapsedMs) / 60000);
  const p2Minutes = Math.max(0.05, (p2.totalResponseMs || matchElapsedMs) / 60000);
  const p1PaceQpm = p1Answered > 0 ? Math.round(p1Answered / p1Minutes) : 0;
  const p2PaceQpm = p2Answered > 0 ? Math.round(p2Answered / p2Minutes) : 0;

  const scoreDiff = Math.abs(p1.score - p2.score);
  const scoreLeader: VersusPlayerId | 'tie' =
    p1.score > p2.score ? 'p1' : p2.score > p1.score ? 'p2' : 'tie';

  let speedLeader: VersusPlayerId | 'tie' = 'tie';
  if (p1Answered > 0 && p2Answered > 0) {
    if (p1AvgSpeedSec < p2AvgSpeedSec - 0.05) speedLeader = 'p1';
    else if (p2AvgSpeedSec < p1AvgSpeedSec - 0.05) speedLeader = 'p2';
  } else if (p1Answered > p2Answered) {
    speedLeader = 'p1';
  } else if (p2Answered > p1Answered) {
    speedLeader = 'p2';
  }

  const progressLeader: VersusPlayerId | 'tie' =
    p1Answered > p2Answered ? 'p1' : p2Answered > p1Answered ? 'p2' : 'tie';

  return {
    p1ProgressPercent,
    p2ProgressPercent,
    p1AvgSpeedSec,
    p2AvgSpeedSec,
    p1AccuracyPercent,
    p2AccuracyPercent,
    p1PaceQpm,
    p2PaceQpm,
    scoreLeader,
    scoreDiff,
    speedLeader,
    progressLeader,
    bothFinished: p1.finishedAtMs !== null && p2.finishedAtMs !== null,
  };
}

export function determineVersusWinner(
  p1: VersusPlayerState,
  p2: VersusPlayerState
): { winner: VersusPlayerId | 'tie'; reason: string } {
  if (p1.score !== p2.score) {
    const winner = p1.score > p2.score ? 'p1' : 'p2';
    const winnerName = winner === 'p1' ? p1.name : p2.name;
    const margin = Math.abs(p1.score - p2.score);
    return {
      winner,
      reason: `${winnerName} wins by +${margin} points with speed & combo bonuses!`,
    };
  }
  if (p1.correctCount !== p2.correctCount) {
    const winner = p1.correctCount > p2.correctCount ? 'p1' : 'p2';
    const winnerName = winner === 'p1' ? p1.name : p2.name;
    return {
      winner,
      reason: `Scores tied at ${p1.score} pts — ${winnerName} wins on higher accuracy!`,
    };
  }
  if (p1.totalResponseMs !== p2.totalResponseMs) {
    const winner = p1.totalResponseMs < p2.totalResponseMs ? 'p1' : 'p2';
    const winnerName = winner === 'p1' ? p1.name : p2.name;
    const diffSec = (Math.abs(p1.totalResponseMs - p2.totalResponseMs) / 1000).toFixed(2);
    return {
      winner,
      reason: `Exact score & accuracy tie — ${winnerName} wins the speed tiebreaker by ${diffSec}s!`,
    };
  }
  return {
    winner: 'tie',
    reason: `Incredible dead heat! Both players finished with identical scores, accuracy, and speed.`,
  };
}

const STEM_IDS = new Set([101, 102, 103, 104, 105, 106, 107, 108, 110, 112, 113, 115, 116]);
const HUMANITIES_IDS = new Set([104, 108, 109, 111, 113, 114]);

export function buildVersusDeck(
  sourceQuestions: Question[],
  category: VersusDeckCategory,
  count: number
): Question[] {
  let pool = sourceQuestions;
  if (category === 'stem') {
    const filtered = sourceQuestions.filter((q) => STEM_IDS.has(q.id));
    if (filtered.length >= 5) pool = filtered;
  } else if (category === 'humanities') {
    const filtered = sourceQuestions.filter((q) => HUMANITIES_IDS.has(q.id));
    if (filtered.length >= 5) pool = filtered;
  }

  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
