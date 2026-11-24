import {
  Question,
  QuizResponse,
  DifficultyType,
  PersonaType,
  CognitiveDomain,
} from '../types/quiz';
import { apiFetch } from '../lib/apiClient';

// ============================================================================
// STORAGE KEYS
// ============================================================================
const TOPIC_ACCURACY_STORAGE_KEY = 'quizme_topic_accuracy_v1';
const REPEATED_MISSES_STORAGE_KEY = 'quizme_repeated_misses_v1';
const MY_TAKEAWAYS_STORAGE_KEY = 'quizme_my_takeaways_v1';
const MASTERY_PROFILE_STORAGE_KEY = 'quizme_mastery_learning_profile_v1';

// ============================================================================
// 1. QUESTION DIFFICULTY & TOPIC TAGGING
// ============================================================================

export function inferQuestionDifficulty(
  q: Question,
  index: number,
  quizDifficulty?: DifficultyType
): DifficultyType {
  if (q.difficulty && ['Beginner', 'Intermediate', 'Master'].includes(q.difficulty)) {
    return q.difficulty;
  }

  // Infer from Bloom's taxonomy level or cognitive domain if available
  if (q.bloom_level === 'Remember') return 'Beginner';
  if (q.bloom_level === 'Understand') return 'Beginner';
  if (q.bloom_level === 'Apply') return 'Intermediate';
  if (q.bloom_level === 'Analyze') return 'Master';

  if (q.domain === 'Foundations') return 'Beginner';
  if (q.domain === 'Edge Cases' || q.domain === 'Analytical Reasoning') return 'Master';
  if (q.domain === 'Applied Logic' || q.domain === 'Syntax & Execution') return 'Intermediate';

  // Progressive distribution if not tagged
  if (index % 3 === 0) return 'Beginner';
  if (index % 3 === 1) return quizDifficulty || 'Intermediate';
  return 'Master';
}

export function inferQuestionTopic(q: Question, quizTitle?: string): string {
  if (q.topic && q.topic.trim().length > 0) return q.topic.trim();
  if (q.domain) return q.domain;
  if (quizTitle) {
    return quizTitle.replace(/\b(Quiz|Assessment|Test|Practice|Mastery)\b/gi, '').trim() || 'Core Concept';
  }
  return 'Core Foundations';
}

export function ensureQuizQuestionsTagged(quiz: QuizResponse): QuizResponse {
  const taggedQuestions = (quiz.questions || []).map((q, idx) => ({
    ...q,
    difficulty: inferQuestionDifficulty(q, idx, quiz.difficulty),
    topic: inferQuestionTopic(q, quiz.quiz_title),
  }));
  return {
    ...quiz,
    questions: taggedQuestions,
  };
}

// ============================================================================
// 2. WRONG ANSWERS AS LEARNING MOMENTS (Encouraging Explanations & Follow-Ups)
// ============================================================================

const ENCOURAGING_HEADLINES = [
  '🌱 Learning Moment — Stepping Stone to Mastery!',
  '💡 Great Try! Mistakes Wire Your Brain for Deeper Recall!',
  '🧭 Progress in Motion — Let’s Unpack This Concept!',
  '✨ Almost There! Every Miss Makes Your Next Attempt Stronger!',
  '🚀 Growth Spark! Discovering Why Builds Real Mastery!',
];

export function getEncouragingFeedbackCopy(questionId: number): {
  headline: string;
  subtext: string;
} {
  const headline = ENCOURAGING_HEADLINES[Math.abs(questionId) % ENCOURAGING_HEADLINES.length];
  const subtext =
    'No harsh penalties here — reviewing why an option didn’t fit and trying a quick follow-up locks the concept into long-term memory.';
  return { headline, subtext };
}

/**
 * Generates both:
 * 1) Why the correct answer is right
 * 2) For wrong answers, a specific explanation of why the chosen option was incorrect
 */
export function getDetailedAnswerExplanation(
  q: Question,
  userAnswer: string,
  isCorrect: boolean
): {
  whyCorrectIsRight: string;
  whyChosenWasIncorrect: string | null;
} {
  const whyCorrectIsRight =
    q.explanation && q.explanation.trim().length > 0
      ? q.explanation
      : `"${q.correct_answer}" directly satisfies the core principle tested in this question.`;

  if (isCorrect || !userAnswer || !userAnswer.trim()) {
    return {
      whyCorrectIsRight,
      whyChosenWasIncorrect: null,
    };
  }

  const trimmedUser = userAnswer.trim();

  // Check if explicit option_explanations map exists on the question
  if (q.option_explanations && q.option_explanations[trimmedUser]) {
    return {
      whyCorrectIsRight,
      whyChosenWasIncorrect: q.option_explanations[trimmedUser],
    };
  }

  // Synthesize a clear, educational explanation of why the chosen option was a distractor
  const lowerUser = trimmedUser.toLowerCase();
  const lowerCorrect = q.correct_answer.trim().toLowerCase();

  let distractorReason = '';
  if (q.type === 'multiple_choice' || (q.options && q.options.length > 0)) {
    if (lowerUser.includes('none') || lowerUser.includes('all of the above')) {
      distractorReason = `You chose "${trimmedUser}", which over-generalizes the rule. Only "${q.correct_answer}" specifically applies to the conditions in this prompt.`;
    } else if (q.domain === 'Syntax & Execution' || q.code_snippet) {
      distractorReason = `"${trimmedUser}" represents a common syntax or execution misconception. In this context, the operation evaluates to "${q.correct_answer}" because ${
        q.explanation.split('.')[0]?.toLowerCase() || 'of the underlying execution order'
      }.`;
    } else if (q.domain === 'Edge Cases') {
      distractorReason = `"${trimmedUser}" often holds true in standard cases, but it overlooks the specific boundary condition here where "${q.correct_answer}" is required.`;
    } else {
      distractorReason = `"${trimmedUser}" is a common distractor from a related concept, but it doesn't match the key requirement here. Compare it with "${q.correct_answer}": ${
        q.explanation.split('.')[0] || q.explanation
      }.`;
    }
  } else {
    distractorReason = `Your response "${trimmedUser}" missed the target key term "${q.correct_answer}". Focus on the core distinction: ${
      q.explanation.split('.')[0] || q.explanation
    }.`;
  }

  return {
    whyCorrectIsRight,
    whyChosenWasIncorrect: distractorReason,
  };
}

/**
 * Generates a similar follow-up question (same concept, different wording)
 * immediately after a miss so the player can practice the concept before moving on.
 */
export function generateFollowUpQuestion(missedQ: Question): Question | null {
  const baseTopic = missedQ.topic || missedQ.domain || 'Core Concept';
  const correctAns = missedQ.correct_answer;
  const firstSentenceOfExp =
    (missedQ.explanation || '')
      .split(/(?<=[.!?])\s+/)[0]
      ?.replace(/\.$/, '')
      .trim() || `understanding how ${correctAns} works`;

  const sourceOptions =
    missedQ.options && missedQ.options.length >= 2
      ? missedQ.options
      : missedQ.blank_context?.word_bank &&
        missedQ.blank_context.word_bank.length >= 2 &&
        missedQ.blank_context.word_bank.some(
          (w) => w.trim().toLowerCase() === correctAns.trim().toLowerCase()
        )
      ? missedQ.blank_context.word_bank
      : null;

  if (!sourceOptions) {
    return null;
  }

  let followUpPrompt = '';
  if (missedQ.question.toLowerCase().startsWith('which ')) {
    followUpPrompt = `[Follow-Up Concept Check] Let's look at "${baseTopic}" from another angle: Based on the rule that ${firstSentenceOfExp.charAt(0).toLowerCase() + firstSentenceOfExp.slice(1)}, which choice best represents the correct target outcome?`;
  } else if (missedQ.question.toLowerCase().startsWith('what ')) {
    followUpPrompt = `[Follow-Up Concept Check] Applying the same "${baseTopic}" principle in a new way: If you need to identify the key mechanism behind "${missedQ.question.replace(/\?$/, '')}", which of the following is accurate?`;
  } else {
    followUpPrompt = `[Follow-Up Concept Check · Same Concept, Fresh Wording] In "${baseTopic}", when applying the principle where ${firstSentenceOfExp.charAt(0).toLowerCase() + firstSentenceOfExp.slice(1)}, which answer correctly resolves the scenario: "${missedQ.question}"?`;
  }

  const rotatedOptions = [...sourceOptions].reverse();

  return {
    ...missedQ,
    id: missedQ.id * 1000 + 99,
    question: followUpPrompt,
    options: rotatedOptions,
    type: 'multiple_choice',
    correct_answer: correctAns,
    explanation: `Nice recovery! "${correctAns}" is right because ${missedQ.explanation}`,
    difficulty: missedQ.difficulty || 'Intermediate',
    topic: baseTopic,
    gamified_feedback: {
      success_quote: '🌟 Concept Locked In! You turned that miss into mastery!',
      hint: `Think about the explanation we just reviewed: ${firstSentenceOfExp}.`,
    },
  };
}

// ============================================================================
// 3. INTERLEAVING & ADAPTIVE DIFFICULTY (70–80% Accuracy Target)
// ============================================================================

export interface TopicAccuracyStat {
  topic: string;
  recentOutcomes: boolean[]; // Rolling window of last 10 attempts in this topic
  currentDifficulty: DifficultyType;
  totalCorrect: number;
  totalAttempts: number;
}

export function loadTopicAccuracyMap(): Record<string, TopicAccuracyStat> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(TOPIC_ACCURACY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveTopicAccuracyMap(map: Record<string, TopicAccuracyStat>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TOPIC_ACCURACY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/**
 * Updates the player's recent accuracy for a topic and adjusts difficulty automatically:
 * - Steps UP after a run of correct answers (or when recent accuracy > 80%)
 * - Steps DOWN after repeated misses (or when recent accuracy < 70%)
 * - Aims to keep accuracy in the 70-80% sweet spot!
 */
export function recordTopicAttemptAndAdaptDifficulty(
  topic: string,
  isCorrect: boolean,
  currentDifficulty: DifficultyType = 'Intermediate',
  isSpeedRound: boolean = false
): {
  nextDifficulty: DifficultyType;
  topicAccuracyPercent: number;
  adjustmentReason: string | null;
  direction: 'up' | 'down' | 'steady';
} {
  const cleanTopic = topic.trim() || 'Core Foundations';
  const map = loadTopicAccuracyMap();
  const existing: TopicAccuracyStat = map[cleanTopic] || {
    topic: cleanTopic,
    recentOutcomes: [],
    currentDifficulty,
    totalCorrect: 0,
    totalAttempts: 0,
  };

  const nextOutcomes = [...existing.recentOutcomes, isCorrect].slice(-8);
  const totalAttempts = existing.totalAttempts + 1;
  const totalCorrect = existing.totalCorrect + (isCorrect ? 1 : 0);
  const recentCorrect = nextOutcomes.filter(Boolean).length;
  const topicAccuracyPercent = Math.round((recentCorrect / nextOutcomes.length) * 100);

  // Check consecutive streak at the tail of recentOutcomes
  const lastTwo = nextOutcomes.slice(-2);
  const lastThree = nextOutcomes.slice(-3);
  const twoCorrectInARow = lastTwo.length === 2 && lastTwo.every((x) => x === true);
  const threeCorrectInARow = lastThree.length === 3 && lastThree.every((x) => x === true);
  const twoMissesInARow = lastTwo.length === 2 && lastTwo.every((x) => x === false);

  let nextDifficulty: DifficultyType = existing.currentDifficulty || currentDifficulty;
  let adjustmentReason: string | null = null;
  let direction: 'up' | 'down' | 'steady' = 'steady';

  // Speed round does not affect mastery levels
  if (!isSpeedRound) {
    if ((threeCorrectInARow || (twoCorrectInARow && topicAccuracyPercent > 80)) && nextDifficulty !== 'Master') {
      nextDifficulty = nextDifficulty === 'Beginner' ? 'Intermediate' : 'Master';
      direction = 'up';
      adjustmentReason = `📈 Accuracy in "${cleanTopic}" reached ${topicAccuracyPercent}% after a run of correct answers — stepping UP to ${nextDifficulty} to keep you in the 70–80% challenge zone!`;
    } else if ((twoMissesInARow || (nextOutcomes.length >= 3 && topicAccuracyPercent < 70)) && nextDifficulty !== 'Beginner') {
      nextDifficulty = nextDifficulty === 'Master' ? 'Intermediate' : 'Beginner';
      direction = 'down';
      adjustmentReason = `🧭 Accuracy in "${cleanTopic}" dipped to ${topicAccuracyPercent}% — stepping DOWN to ${nextDifficulty} to reinforce foundations and target the 70–80% sweet spot!`;
    }
  }

  map[cleanTopic] = {
    topic: cleanTopic,
    recentOutcomes: nextOutcomes,
    currentDifficulty: nextDifficulty,
    totalCorrect: isSpeedRound ? existing.totalCorrect : totalCorrect,
    totalAttempts: isSpeedRound ? existing.totalAttempts : totalAttempts,
  };

  saveTopicAccuracyMap(map);

  // If topic mastered (>= 80% over at least 3 attempts and not speed round), record in mastery profile
  if (!isSpeedRound && totalAttempts >= 3 && Math.round((totalCorrect / totalAttempts) * 100) >= 75) {
    markTopicMasteredInProfile(cleanTopic);
  }

  // Record mastery growth time-series snapshot & Solid/Boss progression
  if (!isSpeedRound) {
    const overallTopicPct = Math.round((( isSpeedRound ? existing.totalCorrect : totalCorrect ) / Math.max(1, isSpeedRound ? existing.totalAttempts : totalAttempts)) * 100);
    recordTopicMasterySnapshot(cleanTopic, overallTopicPct, totalAttempts);
    updateTopicSolidProgress(cleanTopic, isCorrect);
  }

  return {
    nextDifficulty,
    topicAccuracyPercent,
    adjustmentReason,
    direction,
  };
}

/**
 * Interleaves questions so consecutive questions come from different topics/domains
 * instead of grouping them by topic.
 */
export function interleaveQuestionsByTopic(questions: Question[]): Question[] {
  if (!questions || questions.length <= 2) return questions;

  const buckets: Record<string, Question[]> = {};
  questions.forEach((q, idx) => {
    const key = q.topic || q.domain || `Topic_${idx % 4}`;
    if (!buckets[key]) buckets[key] = [];
    buckets[key].push({
      ...q,
      difficulty: inferQuestionDifficulty(q, idx),
      topic: key,
    });
  });

  const keys = Object.keys(buckets);
  const result: Question[] = [];
  let added = true;

  while (added) {
    added = false;
    for (const k of keys) {
      if (buckets[k].length > 0) {
        result.push(buckets[k].shift()!);
        added = true;
      }
    }
  }

  return result;
}

async function callLiveAdaptiveQuizApi(payload: {
  inputText: string;
  persona: PersonaType;
  difficulty: DifficultyType;
  questionCount: number;
  questionTypes?: string[];
  customInstructions?: string;
  quizTitle?: string;
  summary?: string;
  tags?: string[];
}): Promise<QuizResponse> {
  const response = await apiFetch('/api/generate-quiz', {
    method: 'POST',
    body: JSON.stringify({
      inputText: payload.inputText,
      persona: payload.persona,
      difficulty: payload.difficulty,
      questionCount: payload.questionCount,
      questionTypes: payload.questionTypes || ['multiple_choice'],
      customInstructions: payload.customInstructions,
      enableQualityAssurance: true,
    }),
  });

  const data = await response.json();
  if (!response.ok || !data.success || !data.quiz || !Array.isArray(data.quiz.questions) || data.quiz.questions.length === 0) {
    throw new Error(data.error || 'Could not generate adaptive quiz right now.');
  }

  return {
    ...data.quiz,
    persona: payload.persona,
    quiz_title: payload.quizTitle || data.quiz.quiz_title,
    summary: payload.summary || data.quiz.summary,
    questions: interleaveQuestionsByTopic(data.quiz.questions),
    tags: payload.tags || data.quiz.tags,
  };
}

/**
 * Generates a live multi-topic Interleaved Mix Quiz tailored to the student's
 * active topics (or foundational cross-disciplinary subjects) via the AI engine.
 */
export async function generateLiveInterleavedMixQuiz(
  persona: PersonaType = 'Student'
): Promise<QuizResponse> {
  const accuracyMap = loadTopicAccuracyMap();
  const userTopics = Object.values(accuracyMap)
    .sort((a, b) => {
      const accA = a.totalAttempts > 0 ? a.totalCorrect / a.totalAttempts : 0.5;
      const accB = b.totalAttempts > 0 ? b.totalCorrect / b.totalAttempts : 0.5;
      return accA - accB;
    })
    .map((t) => t.topic)
    .slice(0, 5);

  const selectedTopics =
    userTopics.length >= 2
      ? userTopics
      : [
          'Computer Science & Algorithms',
          'Cellular Biology & Genetics',
          'Physics & Mechanics',
          'Mathematics & Probability',
          'World History & Civilizations',
        ];

  return callLiveAdaptiveQuizApi({
    inputText: `Interleaved Polymath Training Mix across these distinct topics: ${selectedTopics.join(', ')}. Generate distinct, conceptually rigorous questions alternating topics with mixed Beginner, Intermediate, and Master difficulty levels and accurate explanations.`,
    persona,
    difficulty: 'Intermediate',
    questionCount: 8,
    questionTypes: ['multiple_choice'],
    customInstructions:
      'Interleave consecutive questions across distinct subjects/topics with clear pedagogical explanations and realistic distractors.',
    quizTitle: `Interleaved Mix: ${selectedTopics.slice(0, 3).join(', ')}`,
    summary:
      'A live AI-generated interleaved multi-topic training session mixing distinct subjects and adapting difficulty toward the 70–80% mastery zone.',
    tags: ['#Interleaved', '#AdaptiveDifficulty', '#MultiTopic', '#Mastery'],
  });
}

// ============================================================================
// 4. REPEATED MISSES & REFLECTION HOOKS ("My Notes" One-Line Takeaways)
// ============================================================================

export interface TakeawayNote {
  id: string;
  oneLineTakeaway: string;
  topic: string;
  quizTitle: string;
  createdAt: string;
  ownWordsExplanations?: Array<{
    questionId: number;
    questionText: string;
    userExplanation: string;
    correctAnswer: string;
  }>;
}

export function getQuestionConceptKey(q: Question): string {
  return `q_${q.id}_${(q.question || '').slice(0, 40).toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
}

export function loadRepeatedMissesMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(REPEATED_MISSES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordQuestionMiss(q: Question): number {
  if (typeof window === 'undefined') return 1;
  const key = getQuestionConceptKey(q);
  const map = loadRepeatedMissesMap();
  const nextCount = (map[key] || 0) + 1;
  map[key] = nextCount;
  try {
    localStorage.setItem(REPEATED_MISSES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
  return nextCount;
}

export function getQuestionMissCount(q: Question): number {
  const key = getQuestionConceptKey(q);
  const map = loadRepeatedMissesMap();
  return map[key] || 0;
}

export function loadMyTakeaways(): TakeawayNote[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MY_TAKEAWAYS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((t) => !String(t?.id || '').startsWith('seed_'));
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveTakeawayNote(note: Omit<TakeawayNote, 'id' | 'createdAt'>): TakeawayNote {
  const existing = loadMyTakeaways();
  const created: TakeawayNote = {
    ...note,
    id: `takeaway_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [created, ...existing];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MY_TAKEAWAYS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }
  incrementTakeawaysSavedInProfile(
    note.ownWordsExplanations ? note.ownWordsExplanations.length : 0
  );
  return created;
}

export function deleteTakeawayNote(id: string): TakeawayNote[] {
  const existing = loadMyTakeaways();
  const updated = existing.filter((n) => n.id !== id);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MY_TAKEAWAYS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }
  return updated;
}

export interface SessionReflectionSummary {
  strongestTopics: Array<{ topic: string; correct: number; total: number; accuracy: number }>;
  shakiestTopics: Array<{ topic: string; correct: number; total: number; accuracy: number }>;
  questionsMissed: Array<{
    question: Question;
    userAnswer: string;
    missCount: number;
    fixedInSession: boolean;
  }>;
  nextPracticeSuggestion: {
    headline: string;
    topic: string;
    recommendedDifficulty: DifficultyType;
    rationale: string;
    samplePrompt: string;
  };
}

export function computeSessionReflectionSummary(
  quiz: QuizResponse,
  answers: Array<{ questionId: number; isCorrect: boolean; userAnswer: string }>,
  fixedQuestionIds: number[] = []
): SessionReflectionSummary {
  const topicBuckets: Record<string, { correct: number; total: number }> = {};
  const fixedSet = new Set(fixedQuestionIds);
  const questionsMissed: SessionReflectionSummary['questionsMissed'] = [];

  quiz.questions.forEach((q, idx) => {
    const topic = inferQuestionTopic(q, quiz.quiz_title);
    const ans = answers.find((a) => a.questionId === q.id);
    const isCorrect = ans?.isCorrect ?? false;

    if (!topicBuckets[topic]) {
      topicBuckets[topic] = { correct: 0, total: 0 };
    }
    topicBuckets[topic].total += 1;
    if (isCorrect) {
      topicBuckets[topic].correct += 1;
    } else {
      questionsMissed.push({
        question: {
          ...q,
          difficulty: inferQuestionDifficulty(q, idx, quiz.difficulty),
          topic,
        },
        userAnswer: ans?.userAnswer || '(not answered)',
        missCount: Math.max(1, getQuestionMissCount(q)),
        fixedInSession: fixedSet.has(q.id),
      });
    }
  });

  const allTopics = Object.entries(topicBuckets).map(([topic, data]) => ({
    topic,
    correct: data.correct,
    total: data.total,
    accuracy: Math.round((data.correct / Math.max(1, data.total)) * 100),
  }));

  const strongestTopics = allTopics
    .filter((t) => t.accuracy >= 70)
    .sort((a, b) => b.accuracy - a.accuracy || b.total - a.total);

  const shakiestTopics = allTopics
    .filter((t) => t.accuracy < 75)
    .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);

  let nextPracticeSuggestion: SessionReflectionSummary['nextPracticeSuggestion'];
  if (shakiestTopics.length > 0) {
    const target = shakiestTopics[0];
    nextPracticeSuggestion = {
      headline: `Reinforce "${target.topic}" with Guided Interleaving`,
      topic: target.topic,
      recommendedDifficulty: target.accuracy < 50 ? 'Beginner' : 'Intermediate',
      rationale: `You scored ${target.accuracy}% (${target.correct}/${target.total}) in ${target.topic}. A focused 5-question session starting at ${
        target.accuracy < 50 ? 'Beginner' : 'Intermediate'
      } difficulty will help bring you into the 70–80% mastery zone.`,
      samplePrompt: `${target.topic} — Core Concepts & Common Misconceptions (${quiz.quiz_title})`,
    };
  } else if (strongestTopics.length > 0) {
    const top = strongestTopics[0];
    nextPracticeSuggestion = {
      headline: `Step Up "${top.topic}" to Master Level & Interleave`,
      topic: top.topic,
      recommendedDifficulty: 'Master',
      rationale: `You demonstrated strong command of ${top.topic} (${top.accuracy}% accuracy). Challenge yourself with Master-level edge cases or an Interleaved Multi-Topic Mix!`,
      samplePrompt: `Advanced ${top.topic} Edge Cases & Real-World Synthesis`,
    };
  } else {
    nextPracticeSuggestion = {
      headline: `Practice an Interleaved Multi-Topic Session`,
      topic: quiz.quiz_title,
      recommendedDifficulty: 'Intermediate',
      rationale: `Mix concepts across topics to strengthen long-term retrieval and keep your accuracy around 70–80%.`,
      samplePrompt: `${quiz.quiz_title} — Interleaved Concept Review`,
    };
  }

  return {
    strongestTopics,
    shakiestTopics,
    questionsMissed,
    nextPracticeSuggestion,
  };
}

// ============================================================================
// 5. FUN LAYER TIED TO LEARNING (Mastery Streaks, Progress Map & Cosmetics)
// ============================================================================

export interface MasteryLearningProfile {
  consistentPracticeStreakDays: number;
  lastPracticeDate: string; // YYYY-MM-DD
  fixedMistakesCount: number;
  masteredTopics: string[];
  takeawaysSavedCount: number;
  ownWordsReflectionsCount: number;
  interleavedSessionsCompleted: number;
  equippedTitle: string;
  equippedAvatarId: string;
  equippedThemeBadge: string;
}

export interface MasteryMilestoneNode {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  requirementText: string;
  iconEmoji: string;
  category: 'mistakes_fixed' | 'consistency' | 'topic_mastery' | 'reflection' | 'interleaving';
  getProgress: (p: MasteryLearningProfile) => { current: number; target: number; unlocked: boolean };
  cosmeticReward: {
    id: string;
    type: 'title' | 'avatar' | 'theme';
    name: string;
    preview: string;
    description: string;
  };
}

export const MASTERY_PROGRESS_PATH_NODES: MasteryMilestoneNode[] = [
  {
    id: 'node_first_fix',
    stepNumber: 1,
    title: 'Mistake Alchemist I',
    subtitle: 'Turn a Miss into Progress',
    requirementText: 'Fix 1 missed question via a Follow-Up or the Review Pile',
    iconEmoji: '🌱',
    category: 'mistakes_fixed',
    getProgress: (p) => ({
      current: Math.min(p.fixedMistakesCount, 1),
      target: 1,
      unlocked: p.fixedMistakesCount >= 1,
    }),
    cosmeticReward: {
      id: 'title_mistake_alchemist',
      type: 'title',
      name: 'Mistake Alchemist',
      preview: '🌱 Mistake Alchemist',
      description: 'Title awarded for proving that mistakes are stepping stones to mastery.',
    },
  },
  {
    id: 'node_reflection_scribe',
    stepNumber: 2,
    title: 'Reflective Thinker',
    subtitle: 'Active Metacognition',
    requirementText: 'Save 1 session takeaway or "Explain in Your Own Words" note',
    iconEmoji: '📓',
    category: 'reflection',
    getProgress: (p) => {
      const count = p.takeawaysSavedCount + p.ownWordsReflectionsCount;
      return {
        current: Math.min(count, 1),
        target: 1,
        unlocked: count >= 1,
      };
    },
    cosmeticReward: {
      id: 'avatar_owl_scribe',
      type: 'avatar',
      name: 'Socratic Owl Avatar',
      preview: '🦉',
      description: 'Cosmetic Avatar unlocked by writing reflective takeaways in your own words.',
    },
  },
  {
    id: 'node_topic_master_1',
    stepNumber: 3,
    title: 'Concept Architect',
    subtitle: 'Master a Topic (75%+ Accuracy)',
    requirementText: 'Master 1 topic through untimed, thoughtful practice (not lucky guesses)',
    iconEmoji: '🏛️',
    category: 'topic_mastery',
    getProgress: (p) => ({
      current: Math.min(p.masteredTopics.length, 1),
      target: 1,
      unlocked: p.masteredTopics.length >= 1,
    }),
    cosmeticReward: {
      id: 'title_concept_architect',
      type: 'title',
      name: 'Concept Architect',
      preview: '🏛️ Concept Architect',
      description: 'Title unlocked by demonstrating verified mastery in an academic topic.',
    },
  },
  {
    id: 'node_streak_5_days',
    stepNumber: 4,
    title: '5 Days in a Row',
    subtitle: 'Consistent Practice Habit',
    requirementText: 'Practice consistently for 5 days in a row',
    iconEmoji: '🔥',
    category: 'consistency',
    getProgress: (p) => ({
      current: Math.min(p.consistentPracticeStreakDays, 5),
      target: 5,
      unlocked: p.consistentPracticeStreakDays >= 5,
    }),
    cosmeticReward: {
      id: 'theme_comic_gold',
      type: 'theme',
      name: 'Golden Age Comic Aura',
      preview: '✨ Golden Halftone Edition',
      description: 'Cosmetic Theme Flair unlocked for 5 days in a row of consistent learning.',
    },
  },
  {
    id: 'node_fix_10_mistakes',
    stepNumber: 5,
    title: 'Fixed 10 Past Mistakes',
    subtitle: 'Resilient Mastery',
    requirementText: 'Fix 10 past mistakes across Follow-Up checks & Review Piles',
    iconEmoji: '🛠️',
    category: 'mistakes_fixed',
    getProgress: (p) => ({
      current: Math.min(p.fixedMistakesCount, 10),
      target: 10,
      unlocked: p.fixedMistakesCount >= 10,
    }),
    cosmeticReward: {
      id: 'avatar_phoenix_scholar',
      type: 'avatar',
      name: 'Phoenix Scholar Avatar',
      preview: '🦅',
      description: 'Mythic Cosmetic Avatar unlocked by fixing 10 past mistakes.',
    },
  },
  {
    id: 'node_interleaved_polymath',
    stepNumber: 6,
    title: 'Interleaved Polymath',
    subtitle: 'Multi-Topic Synthesis',
    requirementText: 'Master 3 distinct topics & complete an Interleaved Mix session',
    iconEmoji: '🧬',
    category: 'interleaving',
    getProgress: (p) => {
      const pts = Math.min(3, p.masteredTopics.length) + (p.interleavedSessionsCompleted > 0 ? 1 : 0);
      return {
        current: Math.min(pts, 4),
        target: 4,
        unlocked: pts >= 4,
      };
    },
    cosmeticReward: {
      id: 'title_polymath_grandmaster',
      type: 'title',
      name: 'Interleaved Polymath',
      preview: '🧬 Interleaved Polymath',
      description: 'Grandmaster Title unlocked by mastering multiple topics in interleaved mode.',
    },
  },
];

export function loadMasteryProfile(): MasteryLearningProfile {
  const emptyProfile: MasteryLearningProfile = {
    consistentPracticeStreakDays: 0,
    lastPracticeDate: '',
    fixedMistakesCount: 0,
    masteredTopics: [],
    takeawaysSavedCount: 0,
    ownWordsReflectionsCount: 0,
    interleavedSessionsCompleted: 0,
    equippedTitle: 'Curious Learner',
    equippedAvatarId: '🎓',
    equippedThemeBadge: 'Classic Comic Ink',
  };
  if (typeof window === 'undefined') {
    return emptyProfile;
  }
  try {
    const raw = localStorage.getItem(MASTERY_PROFILE_STORAGE_KEY);
    if (raw) {
      return { ...emptyProfile, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return emptyProfile;
}

export function saveMasteryProfile(profile: MasteryLearningProfile): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MASTERY_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    window.dispatchEvent(new CustomEvent('mastery-profile-updated', { detail: profile }));
  } catch {
    // ignore
  }
}

export function recordFixedMistakeInProfile(count: number = 1): MasteryLearningProfile {
  const p = loadMasteryProfile();
  const updated: MasteryLearningProfile = {
    ...p,
    fixedMistakesCount: p.fixedMistakesCount + count,
  };
  saveMasteryProfile(updated);
  return updated;
}

export function markTopicMasteredInProfile(topic: string): MasteryLearningProfile {
  const p = loadMasteryProfile();
  if (p.masteredTopics.includes(topic)) return p;
  const updated: MasteryLearningProfile = {
    ...p,
    masteredTopics: [...p.masteredTopics, topic],
  };
  saveMasteryProfile(updated);
  return updated;
}

export function incrementTakeawaysSavedInProfile(ownWordsAdded: number = 0): MasteryLearningProfile {
  const p = loadMasteryProfile();
  const updated: MasteryLearningProfile = {
    ...p,
    takeawaysSavedCount: p.takeawaysSavedCount + 1,
    ownWordsReflectionsCount: p.ownWordsReflectionsCount + ownWordsAdded,
  };
  saveMasteryProfile(updated);
  return updated;
}

export function recordConsistentPracticeSession(opts: {
  isInterleaved?: boolean;
  isSpeedRound?: boolean;
  accuracyPercent: number;
  fixedInSessionCount: number;
}): MasteryLearningProfile {
  const p = loadMasteryProfile();
  // Speed round does not affect mastery levels or mastery streaks
  if (opts.isSpeedRound) return p;

  const today = new Date().toISOString().slice(0, 10);
  let nextStreak = p.consistentPracticeStreakDays;
  if (p.lastPracticeDate !== today && (opts.accuracyPercent >= 50 || opts.fixedInSessionCount > 0)) {
    nextStreak += 1;
  }

  const updated: MasteryLearningProfile = {
    ...p,
    consistentPracticeStreakDays: Math.max(1, nextStreak),
    lastPracticeDate: today,
    interleavedSessionsCompleted:
      p.interleavedSessionsCompleted + (opts.isInterleaved ? 1 : 0),
  };
  saveMasteryProfile(updated);
  return updated;
}

// ============================================================================
// 6. HINTS WITH A COST (Up to 2 Hints/Question, Slight Point Cost, Mastery Safe)
// ============================================================================
const HINT_USAGE_STORAGE_KEY = 'quizme_hint_usage_v1';

export interface QuestionHintUsageRecord {
  questionKey: string;
  questionId: number;
  hintsUsedCount: 0 | 1 | 2;
  hint1Used: boolean;
  hint2Used: boolean;
  pointMultiplier: number; // 1.0 (0 hints), 0.85 (1 hint), 0.70 (2 hints)
  updatedAt: string;
}

export function loadHintUsageMap(): Record<string, QuestionHintUsageRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(HINT_USAGE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getHintUsageForQuestion(q: Question): QuestionHintUsageRecord {
  const key = getQuestionConceptKey(q);
  const map = loadHintUsageMap();
  return (
    map[key] || {
      questionKey: key,
      questionId: q.id,
      hintsUsedCount: 0,
      hint1Used: false,
      hint2Used: false,
      pointMultiplier: 1.0,
      updatedAt: new Date().toISOString(),
    }
  );
}

export function recordHintUsageForQuestion(
  q: Question,
  hintTier: 1 | 2
): QuestionHintUsageRecord {
  const key = getQuestionConceptKey(q);
  const map = loadHintUsageMap();
  const prev = getHintUsageForQuestion(q);
  const hint1Used = prev.hint1Used || hintTier === 1;
  const hint2Used = prev.hint2Used || hintTier === 2;
  const count = ((hint1Used ? 1 : 0) + (hint2Used ? 1 : 0)) as 0 | 1 | 2;
  const pointMultiplier = count === 0 ? 1.0 : count === 1 ? 0.85 : 0.7;

  const updated: QuestionHintUsageRecord = {
    questionKey: key,
    questionId: q.id,
    hintsUsedCount: count,
    hint1Used,
    hint2Used,
    pointMultiplier,
    updatedAt: new Date().toISOString(),
  };

  map[key] = updated;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HINT_USAGE_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
  return updated;
}

export function generateTwoStepHintsForQuestion(q: Question): {
  hint1Text: string;
  hint2Text: string;
  wrongOptionsToRemove: string[];
} {
  const cleanAns = (q.correct_answer || '').trim();
  const firstChar = cleanAns.charAt(0).toUpperCase();
  const wordCount = cleanAns.split(/\s+/).filter(Boolean).length;
  const baseHint =
    q.gamified_feedback?.hint ||
    (q.explanation ? q.explanation.split('.')[0] + '.' : 'Focus on the primary principle governing this topic.');

  const hint1Text = `Clue #1 (First Letter & Concept): ${baseHint} The target answer starts with "${firstChar}..." (${wordCount} ${
    wordCount === 1 ? 'word' : 'words'
  }, ${cleanAns.length} chars).`;

  const wrongOptions = (q.options || []).filter(
    (opt) => opt.trim().toLowerCase() !== cleanAns.toLowerCase()
  );
  const wrongOptionsToRemove = wrongOptions.slice(0, 2);

  const hint2Text =
    wrongOptionsToRemove.length > 0
      ? `Clue #2 (2 Wrong Options Removed): Eliminated "${wrongOptionsToRemove.join(
          '" and "'
        )}". Compare the remaining choices against the core mechanism!`
      : `Clue #2 (Structural Pattern): The answer begins with "${cleanAns.slice(
          0,
          Math.min(4, Math.max(2, Math.ceil(cleanAns.length * 0.35)))
        )}..." and ends with "...${cleanAns.slice(-2)}".`;

  return {
    hint1Text,
    hint2Text,
    wrongOptionsToRemove,
  };
}

// ============================================================================
// 7. SPACED REPETITION SCHEDULE FOR FLASHCARD MODE ("Knew It" / "Didn't Know It")
// ============================================================================
const SPACED_REPETITION_STORAGE_KEY = 'quizme_spaced_repetition_v1';

export interface SpacedRepetitionItem {
  cardKey: string;
  questionId: number;
  questionText: string;
  correctAnswer: string;
  explanation: string;
  topic: string;
  box: number; // 0 = Due Immediately, 1 = 1d, 2 = 3d, 3 = 7d, 4 = 14d, 5 = 30d
  intervalDays: number;
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedAt: string;
  knewItCount: number;
  didntKnowCount: number;
}

export function loadSpacedRepetitionSchedule(): Record<string, SpacedRepetitionItem> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SPACED_REPETITION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, SpacedRepetitionItem>;
      const cleaned: Record<string, SpacedRepetitionItem> = {};
      for (const [key, item] of Object.entries(parsed)) {
        if (!key.startsWith('sr_seed_')) {
          cleaned[key] = item;
        }
      }
      return cleaned;
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveSpacedRepetitionSchedule(map: Record<string, SpacedRepetitionItem>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SPACED_REPETITION_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('spaced-repetition-updated'));
  } catch {
    // ignore
  }
}

export function recordFlashcardSpacedRepetitionReview(params: {
  questionId: number;
  questionText: string;
  correctAnswer: string;
  explanation?: string;
  topic?: string;
  knewIt: boolean;
}): SpacedRepetitionItem {
  const map = loadSpacedRepetitionSchedule();
  const cardKey = `sr_${params.questionId}_${params.questionText.slice(0, 32).toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const existing = map[cardKey];
  const prevBox = existing ? existing.box : 0;

  const intervals = [0, 1, 3, 7, 14, 30];
  const nextBox = params.knewIt ? Math.min(5, prevBox + 1) : 0;
  const intervalDays = intervals[nextBox] || 0;
  const nextDate = new Date(Date.now() + intervalDays * 86400000).toISOString().slice(0, 10);

  const updated: SpacedRepetitionItem = {
    cardKey,
    questionId: params.questionId,
    questionText: params.questionText,
    correctAnswer: params.correctAnswer,
    explanation: params.explanation || `Core principle for ${params.topic || 'this concept'}.`,
    topic: params.topic || 'Core Foundations',
    box: nextBox,
    intervalDays,
    nextReviewDate: nextDate,
    lastReviewedAt: new Date().toISOString(),
    knewItCount: (existing?.knewItCount || 0) + (params.knewIt ? 1 : 0),
    didntKnowCount: (existing?.didntKnowCount || 0) + (params.knewIt ? 0 : 1),
  };

  map[cardKey] = updated;
  saveSpacedRepetitionSchedule(map);
  return updated;
}

export function getOverdueSpacedRepetitionItems(): SpacedRepetitionItem[] {
  const map = loadSpacedRepetitionSchedule();
  const today = new Date().toISOString().slice(0, 10);
  return Object.values(map)
    .filter((item) => item.nextReviewDate <= today || item.box === 0)
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate) || b.didntKnowCount - a.didntKnowCount);
}

// ============================================================================
// 8. DAILY CHALLENGE (5-Question Set from Weakest Topics & Overdue Reviews)
// ============================================================================
const DAILY_CHALLENGE_STORAGE_KEY = 'quizme_daily_challenge_v1';

export interface DailyChallengeState {
  dailyStreak: number;
  lastCompletedDate: string | null; // YYYY-MM-DD
  completedDates: string[];
  todayScore?: number;
  todayTotal?: number;
}

export function loadDailyChallengeState(): DailyChallengeState {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { dailyStreak: 0, lastCompletedDate: null, completedDates: [] };
  }
  try {
    const raw = window.localStorage.getItem(DAILY_CHALLENGE_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    dailyStreak: 0,
    lastCompletedDate: null,
    completedDates: [],
  };
}

export function recordDailyChallengeCompletion(score: number, total: number): DailyChallengeState {
  const state = loadDailyChallengeState();
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  let nextStreak = state.dailyStreak;
  if (state.lastCompletedDate !== today) {
    if (state.lastCompletedDate === yesterday) {
      nextStreak += 1;
    } else {
      nextStreak = Math.max(1, state.dailyStreak + 1);
    }
  }

  const completedDates = state.completedDates.includes(today)
    ? state.completedDates
    : [...state.completedDates, today];

  const updated: DailyChallengeState = {
    dailyStreak: nextStreak,
    lastCompletedDate: today,
    completedDates,
    todayScore: score,
    todayTotal: total,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(DAILY_CHALLENGE_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('daily-challenge-updated', { detail: updated }));
    } catch {
      // ignore
    }
  }
  // Also award a Streak Freeze if they hit a 3-day milestone
  awardStreakFreezeFromConsistency();
  return updated;
}

export async function generateLiveDailyChallengeQuiz(
  persona: PersonaType = 'Student'
): Promise<QuizResponse> {
  const today = new Date().toISOString().slice(0, 10);
  const accuracyMap = loadTopicAccuracyMap();
  const weakestTopics = Object.values(accuracyMap)
    .map((t) => ({
      topic: t.topic,
      acc: t.totalAttempts > 0 ? Math.round((t.totalCorrect / t.totalAttempts) * 100) : 50,
    }))
    .sort((a, b) => a.acc - b.acc)
    .map((t) => t.topic)
    .slice(0, 4);

  const overdueItems = getOverdueSpacedRepetitionItems().slice(0, 3);
  const focusSummaryParts: string[] = [];

  if (overdueItems.length > 0) {
    focusSummaryParts.push(
      `Overdue Spaced Repetition Concepts to re-test with fresh wording: ${overdueItems
        .map((sr) => `${sr.topic} ("${sr.questionText.slice(0, 120)}")`)
        .join('; ')}`
    );
  }
  if (weakestTopics.length > 0) {
    focusSummaryParts.push(`Lowest-accuracy student topics to strengthen: ${weakestTopics.join(', ')}`);
  }
  if (focusSummaryParts.length === 0) {
    focusSummaryParts.push(
      'Balanced daily cross-subject challenge spanning Mathematics, Sciences, Computing, and Critical Reasoning.'
    );
  }

  return callLiveAdaptiveQuizApi({
    inputText: `Generate a 5-question Daily Challenge for ${today}.\n${focusSummaryParts.join('\n')}`,
    persona,
    difficulty: 'Intermediate',
    questionCount: 5,
    questionTypes: ['multiple_choice'],
    customInstructions:
      'Prioritize fresh scenario-based questions on the overdue concepts and weak topics listed, with 4 plausible domain-accurate options and clear explanations.',
    quizTitle: `Daily Challenge (${today}): Targeted Review`,
    summary:
      'Your personalized 5-question Daily Challenge generated from your weakest topics and overdue Spaced Repetition concepts.',
    tags: ['#DailyChallenge', '#SpacedRepetition', '#WeakestTopics', `#Date_${today}`],
  });
}

// ============================================================================
// 9. BOSS LEVELS (Solid -> Unlock Mixed Boss Challenge -> Topic Mastered)
// ============================================================================
const TOPIC_BOSS_STORAGE_KEY = 'quizme_topic_boss_levels_v1';

export interface TopicBossProgress {
  topic: string;
  solidQuestionsCount: number;
  targetSolidQuestions: number;
  status: 'Developing' | 'Solid' | 'Mastered';
  bossPassedAt?: string;
}

export const CORE_CURRICULUM_TOPICS = [
  'Computer Science & Algorithms',
  'Cellular Biology & Genetics',
  'Physics & Mechanics',
  'World History & Civilizations',
  'Mathematics & Probability',
];

export function loadTopicBossProgressMap(): Record<string, TopicBossProgress> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(TOPIC_BOSS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export function saveTopicBossProgressMap(map: Record<string, TopicBossProgress>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TOPIC_BOSS_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('boss-progress-updated', { detail: map }));
  } catch {
    // ignore
  }
}

export function updateTopicSolidProgress(topic: string, isCorrect: boolean): TopicBossProgress {
  const cleanTopic = topic.trim() || 'Core Foundations';
  const map = loadTopicBossProgressMap();
  const existing: TopicBossProgress = map[cleanTopic] || {
    topic: cleanTopic,
    solidQuestionsCount: 0,
    targetSolidQuestions: 4,
    status: 'Developing',
  };

  if (existing.status === 'Mastered') return existing;

  const nextSolidCount = isCorrect
    ? Math.min(existing.targetSolidQuestions, existing.solidQuestionsCount + 1)
    : existing.solidQuestionsCount;

  const nextStatus: TopicBossProgress['status'] =
    nextSolidCount >= existing.targetSolidQuestions ? 'Solid' : existing.status;

  const updated: TopicBossProgress = {
    ...existing,
    solidQuestionsCount: nextSolidCount,
    status: nextStatus,
  };
  map[cleanTopic] = updated;
  saveTopicBossProgressMap(map);
  return updated;
}

export function recordBossChallengePassed(topic: string): TopicBossProgress {
  const cleanTopic = topic.trim() || 'Core Foundations';
  const map = loadTopicBossProgressMap();
  const existing: TopicBossProgress = map[cleanTopic] || {
    topic: cleanTopic,
    solidQuestionsCount: 4,
    targetSolidQuestions: 4,
    status: 'Solid',
  };

  const updated: TopicBossProgress = {
    ...existing,
    solidQuestionsCount: existing.targetSolidQuestions,
    status: 'Mastered',
    bossPassedAt: new Date().toISOString(),
  };
  map[cleanTopic] = updated;

  // Unlock the next area/topic on the progress map by bumping the next Developing topic to Solid if needed
  const allKeys = Object.keys(map);
  const currentIdx = allKeys.indexOf(cleanTopic);
  if (currentIdx !== -1 && currentIdx + 1 < allKeys.length) {
    const nextTopicKey = allKeys[currentIdx + 1];
    const nextTopic = map[nextTopicKey];
    if (nextTopic && nextTopic.status === 'Developing') {
      map[nextTopicKey] = {
        ...nextTopic,
        solidQuestionsCount: Math.max(nextTopic.solidQuestionsCount, nextTopic.targetSolidQuestions - 1),
      };
    }
  }

  saveTopicBossProgressMap(map);
  markTopicMasteredInProfile(cleanTopic);
  return updated;
}

export async function generateLiveTopicBossChallengeQuiz(
  topic: string,
  persona: PersonaType = 'Student'
): Promise<QuizResponse> {
  const cleanTopic = topic.trim() || 'Core Curriculum';
  return callLiveAdaptiveQuizApi({
    inputText: `Boss Challenge mastery assessment on "${cleanTopic}". Create 5 challenging synthesis, quantitative scaling, edge-case diagnostic, and transfer-of-learning questions that test deep first-principles mastery of ${cleanTopic}.`,
    persona,
    difficulty: 'Master',
    questionCount: 5,
    questionTypes: ['multiple_choice', 'fill_in_blank'],
    customInstructions: `Topic Boss Challenge for "${cleanTopic}". Every question must test genuine domain content in "${cleanTopic}" rather than generic study skills.`,
    quizTitle: `👑 BOSS CHALLENGE: ${cleanTopic}`,
    summary: `Mixed Boss Challenge for ${cleanTopic}. Pass with 75%+ accuracy to mark "${cleanTopic}" as Mastered and unlock the next area on your Progress Map!`,
    tags: ['#BossChallenge', `#BossTopic_${cleanTopic}`, '#MasteryUnlock'],
  });
}

// ============================================================================
// 10. MISTAKE PATTERN DETECTION & TARGETED COMPARISON DRILLS
// ============================================================================
const MISTAKE_PATTERNS_STORAGE_KEY = 'quizme_mistake_patterns_v1';

export interface ConfusedConceptPair {
  id: string;
  topic: string;
  conceptA: string; // Target correct concept
  conceptB: string; // Frequently chosen wrong answer / confused concept
  confusionCount: number;
  lastConfusedAt: string;
  sampleQuestion: string;
  explanation: string;
}

export function loadMistakePatterns(): Record<string, ConfusedConceptPair> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(MISTAKE_PATTERNS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export function recordWrongAnswerChoice(q: Question, chosenWrongAnswer: string): ConfusedConceptPair | null {
  if (typeof window === 'undefined' || !chosenWrongAnswer || !chosenWrongAnswer.trim()) return null;
  const cleanWrong = chosenWrongAnswer.trim();
  const cleanRight = (q.correct_answer || '').trim();
  if (!cleanRight || cleanWrong.toLowerCase() === cleanRight.toLowerCase()) return null;

  const map = loadMistakePatterns();
  const pairId = `conf_${cleanRight.slice(0, 20).toLowerCase().replace(/[^a-z0-9]/g, '_')}_vs_${cleanWrong
    .slice(0, 20)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')}`;

  const existing = map[pairId];
  const updated: ConfusedConceptPair = {
    id: pairId,
    topic: q.topic || q.domain || 'Core Foundations',
    conceptA: cleanRight,
    conceptB: cleanWrong,
    confusionCount: (existing?.confusionCount || 0) + 1,
    lastConfusedAt: new Date().toISOString(),
    sampleQuestion: q.question,
    explanation: q.explanation || `"${cleanRight}" is the target concept, whereas "${cleanWrong}" applies to a different condition.`,
  };

  map[pairId] = updated;
  try {
    localStorage.setItem(MISTAKE_PATTERNS_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('mistake-patterns-updated', { detail: map }));
  } catch {
    // ignore
  }
  return updated;
}

export function getDetectedConfusionPatterns(): ConfusedConceptPair[] {
  const map = loadMistakePatterns();
  return Object.values(map).sort(
    (a, b) => b.confusionCount - a.confusionCount || b.lastConfusedAt.localeCompare(a.lastConfusedAt)
  );
}

export async function generateLiveConceptComparisonDrillQuiz(
  pair: ConfusedConceptPair,
  persona: PersonaType = 'Student'
): Promise<QuizResponse> {
  const shortA = pair.conceptA.length > 55 ? pair.conceptA.slice(0, 52) + '...' : pair.conceptA;
  const shortB = pair.conceptB.length > 55 ? pair.conceptB.slice(0, 52) + '...' : pair.conceptB;

  return callLiveAdaptiveQuizApi({
    inputText: `Targeted 3-question concept comparison drill in "${pair.topic}" contrasting "${pair.conceptA}" against the frequently confused misconception "${pair.conceptB}". Context: ${pair.sampleQuestion} | Key explanation: ${pair.explanation}`,
    persona,
    difficulty: 'Intermediate',
    questionCount: 3,
    questionTypes: ['multiple_choice'],
    customInstructions:
      'Generate 3 crisp, authentic questions that explicitly contrast the two confused concepts with clear explanations of boundary conditions.',
    quizTitle: `🔬 Concept Comparison Drill: ${shortA} vs. ${shortB}`,
    summary: `Targeted 3-question comparison drill designed to resolve the confusion between "${pair.conceptA}" and "${pair.conceptB}" in ${pair.topic}.`,
    tags: ['#ComparisonDrill', '#MistakePatternFix', `#Topic_${pair.topic}`],
  });
}

// ============================================================================
// 11. DAILY GOALS (MINUTES OR QUESTIONS), STREAK FREEZE & GENTLE REMINDERS
// ============================================================================
const STREAK_FREEZE_REMINDER_KEY = 'quizme_streak_freeze_reminders_v1';

export interface StreakFreezeAndReminderState {
  streakFreezesAvailable: number;
  maxStreakFreezes: number;
  streakFreezeAutoApply: boolean;
  lastStreakFreezeEarnedDate: string | null;
  lastStreakFreezeUsedDate: string | null;
  gentleRemindersEnabled: boolean;
  preferredReminderTime: string; // e.g. '18:00'
  reminderDismissedToday: boolean;
  dailyMinutesPracticedToday: number;
  dailyQuestionsAnsweredToday: number;
  lastTrackedDate: string; // YYYY-MM-DD
}

export function loadStreakFreezeAndReminderConfig(): StreakFreezeAndReminderState {
  const today = new Date().toISOString().slice(0, 10);
  if (typeof window === 'undefined') {
    return {
      streakFreezesAvailable: 0,
      maxStreakFreezes: 3,
      streakFreezeAutoApply: true,
      lastStreakFreezeEarnedDate: null,
      lastStreakFreezeUsedDate: null,
      gentleRemindersEnabled: true,
      preferredReminderTime: '18:00',
      reminderDismissedToday: false,
      dailyMinutesPracticedToday: 0,
      dailyQuestionsAnsweredToday: 0,
      lastTrackedDate: today,
    };
  }
  try {
    const raw = localStorage.getItem(STREAK_FREEZE_REMINDER_KEY);
    if (raw) {
      const parsed: StreakFreezeAndReminderState = JSON.parse(raw);
      if (parsed.lastTrackedDate !== today) {
        return {
          ...parsed,
          dailyMinutesPracticedToday: 0,
          dailyQuestionsAnsweredToday: 0,
          reminderDismissedToday: false,
          lastTrackedDate: today,
        };
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return {
    streakFreezesAvailable: 0,
    maxStreakFreezes: 3,
    streakFreezeAutoApply: true,
    lastStreakFreezeEarnedDate: null,
    lastStreakFreezeUsedDate: null,
    gentleRemindersEnabled: true,
    preferredReminderTime: '18:00',
    reminderDismissedToday: false,
    dailyMinutesPracticedToday: 0,
    dailyQuestionsAnsweredToday: 0,
    lastTrackedDate: today,
  };
}

export function saveStreakFreezeAndReminderConfig(state: StreakFreezeAndReminderState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STREAK_FREEZE_REMINDER_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('streak-freeze-updated', { detail: state }));
  } catch {
    // ignore
  }
}

export function recordDailyPracticeMinutesAndQuestions(minutesDelta: number, questionsDelta: number): StreakFreezeAndReminderState {
  const current = loadStreakFreezeAndReminderConfig();
  const today = new Date().toISOString().slice(0, 10);
  const nextMins = Math.max(0, Math.round((current.dailyMinutesPracticedToday + minutesDelta) * 10) / 10);
  const nextQs = Math.max(0, current.dailyQuestionsAnsweredToday + questionsDelta);

  // Earn a streak freeze if they complete at least 10 questions or 10 minutes today and haven't earned one today
  let nextFreezes = current.streakFreezesAvailable;
  let lastEarned = current.lastStreakFreezeEarnedDate;
  if ((nextMins >= 10 || nextQs >= 10) && lastEarned !== today && nextFreezes < current.maxStreakFreezes) {
    nextFreezes += 1;
    lastEarned = today;
  }

  const updated: StreakFreezeAndReminderState = {
    ...current,
    dailyMinutesPracticedToday: nextMins,
    dailyQuestionsAnsweredToday: nextQs,
    streakFreezesAvailable: nextFreezes,
    lastStreakFreezeEarnedDate: lastEarned,
    lastTrackedDate: today,
  };
  saveStreakFreezeAndReminderConfig(updated);
  return updated;
}

export function awardStreakFreezeFromConsistency(): StreakFreezeAndReminderState {
  const current = loadStreakFreezeAndReminderConfig();
  const today = new Date().toISOString().slice(0, 10);
  if (current.lastStreakFreezeEarnedDate === today || current.streakFreezesAvailable >= current.maxStreakFreezes) {
    return current;
  }
  const updated: StreakFreezeAndReminderState = {
    ...current,
    streakFreezesAvailable: Math.min(current.maxStreakFreezes, current.streakFreezesAvailable + 1),
    lastStreakFreezeEarnedDate: today,
  };
  saveStreakFreezeAndReminderConfig(updated);
  return updated;
}

// ============================================================================
// 12. TOPIC MASTERY GROWTH OVER TIME (Progress Charts)
// ============================================================================
const TOPIC_MASTERY_SERIES_KEY = 'quizme_topic_mastery_history_v1';

export interface TopicMasterySnapshot {
  date: string; // YYYY-MM-DD or label
  topic: string;
  masteryPercent: number;
  questionsAnswered: number;
}

export function loadTopicMasteryTimeSeries(): TopicMasterySnapshot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TOPIC_MASTERY_SERIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function recordTopicMasterySnapshot(
  topic: string,
  masteryPercent: number,
  questionsAnswered: number
): TopicMasterySnapshot[] {
  const series = loadTopicMasteryTimeSeries();
  const dateLabel = new Date().toISOString().slice(5, 10);
  const cleanTopic = topic.trim() || 'Core Foundations';

  const existingIdx = series.findIndex(
    (s) => s.date === dateLabel && s.topic.toLowerCase() === cleanTopic.toLowerCase()
  );

  const nextEntry: TopicMasterySnapshot = {
    date: dateLabel,
    topic: cleanTopic,
    masteryPercent: Math.max(0, Math.min(100, masteryPercent)),
    questionsAnswered,
  };

  let updated: TopicMasterySnapshot[];
  if (existingIdx !== -1) {
    updated = [...series];
    updated[existingIdx] = nextEntry;
  } else {
    updated = [...series, nextEntry].slice(-60);
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(TOPIC_MASTERY_SERIES_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('mastery-series-updated'));
    } catch {
      // ignore
    }
  }
  return updated;
}

// ============================================================================
// 13. WEEKLY IMPROVEMENT LEADERBOARD METRICS (Mastery Gained & Mistakes Fixed)
// ============================================================================
export function getWeeklyImprovementStats(): {
  mistakesFixedThisWeek: number;
  masteryGainedPercent: number;
  topicsMasteredCount: number;
  weeklyImprovementScore: number;
} {
  const profile = loadMasteryProfile();
  const series = loadTopicMasteryTimeSeries();

  // Compute average mastery growth across tracked topics (latest vs earliest snapshot per topic)
  const topicMap: Record<string, { first: number; last: number }> = {};
  series.forEach((snap) => {
    if (!topicMap[snap.topic]) {
      topicMap[snap.topic] = { first: snap.masteryPercent, last: snap.masteryPercent };
    } else {
      topicMap[snap.topic].last = snap.masteryPercent;
    }
  });

  const gains = Object.values(topicMap).map((t) => Math.max(0, t.last - t.first));
  const masteryGainedPercent =
    gains.length > 0 ? gains.reduce((a, b) => a + b, 0) : 0;

  const mistakesFixedThisWeek = Math.max(0, profile.fixedMistakesCount);
  const topicsMasteredCount = Math.max(0, profile.masteredTopics.length);

  // Weekly Improvement Score ranks players strictly by learning growth (mistakes fixed + mastery gained + topics mastered)
  const weeklyImprovementScore =
    mistakesFixedThisWeek * 25 + masteryGainedPercent * 4 + topicsMasteredCount * 40;

  return {
    mistakesFixedThisWeek,
    masteryGainedPercent,
    topicsMasteredCount,
    weeklyImprovementScore,
  };
}

export function getWeeklyImprovementScoreForCurrentUser(): {
  masteryGained: number;
  mistakesFixed: number;
  improvementIndex: number;
} {
  const s = getWeeklyImprovementStats();
  return {
    masteryGained: s.masteryGainedPercent,
    mistakesFixed: s.mistakesFixedThisWeek,
    improvementIndex: s.weeklyImprovementScore,
  };
}

// ============================================================================
// 14. ACCESSIBILITY TEXT SIZE PERSISTENCE
// ============================================================================
const ACCESSIBILITY_TEXT_SIZE_KEY = 'quizme_accessibility_text_size_v1';

export function loadPersistedTextSize(): 'normal' | 'large' | 'xlarge' {
  if (typeof window === 'undefined') return 'normal';
  try {
    const val = localStorage.getItem(ACCESSIBILITY_TEXT_SIZE_KEY);
    if (val === 'normal' || val === 'large' || val === 'xlarge') return val;
  } catch {
    // ignore
  }
  return 'normal';
}

export function savePersistedTextSize(size: 'normal' | 'large' | 'xlarge'): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACCESSIBILITY_TEXT_SIZE_KEY, size);
  } catch {
    // ignore
  }
}
