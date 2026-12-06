import {
  DuplicateCandidatePair,
  QuestionBankFormatType,
  QuestionBankItem,
  QuestionBankSettings,
  QuestionExposureRecord,
  QuestionValidationReport,
  QuizAssemblyRequest,
} from '../types/questionBank';
import { verifyEmbeddedSimpleMath } from './academicCalibration';

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'was',
  'were',
  'of',
  'in',
  'to',
  'for',
  'on',
  'and',
  'or',
  'that',
  'which',
  'what',
  'how',
  'why',
  'following',
  'correctly',
  'best',
  'describes',
]);

export function normalizeQuestionText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[`*_~#()[\]{}<>"'.,!?;:/\\|+=-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSignificantTokens(text: string): string[] {
  return normalizeQuestionText(text)
    .split(' ')
    .filter((tok) => tok.length > 1 && !STOP_WORDS.has(tok));
}

/**
 * Deterministic 64-bit style hex fingerprint derived from normalized stem + correct answer.
 * Prevents accidental duplicate entries across re-imports and batch AI runs.
 */
export function computeQuestionFingerprint(question: string, correctAnswer: string): string {
  const canonical = `${normalizeQuestionText(question)}::${normalizeQuestionText(correctAnswer)}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fp_${partA}${partB}`;
}

export function computeTokenSimilarity(a: string, b: string): number {
  const tokA = extractSignificantTokens(a);
  const tokB = extractSignificantTokens(b);
  if (tokA.length === 0 || tokB.length === 0) return 0;

  const setA = new Set(tokA);
  const setB = new Set(tokB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? Number((intersection / union).toFixed(3)) : 0;
}

export function detectDuplicateCandidates(
  items: QuestionBankItem[],
  similarityThreshold = 0.72
): DuplicateCandidatePair[] {
  const pairs: DuplicateCandidatePair[] = [];
  const active = items.filter((item) => item.status !== 'archived' && item.status !== 'rejected');

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      // Variations intentionally link to the same parent/root family — skip intentional parent-child pairs
      if (a.rootQuestionId === b.rootQuestionId && a.id !== b.id) continue;

      const exactMatch = a.fingerprintHash === b.fingerprintHash;
      const sim = exactMatch ? 1 : computeTokenSimilarity(a.question, b.question);
      if (exactMatch || sim >= similarityThreshold) {
        pairs.push({
          questionAId: a.id,
          questionBId: b.id,
          questionAText: a.question,
          questionBText: b.question,
          subject: a.subject,
          similarityScore: Math.round(sim * 100),
          exactMatch,
        });
      }
    }
  }

  return pairs.sort((x, y) => y.similarityScore - x.similarityScore).slice(0, 50);
}

export function isFormatTransformationCompatible(
  source: Pick<QuestionBankItem, 'questionType' | 'options' | 'correctAnswer'>,
  targetFormat: QuestionBankFormatType
): { compatible: boolean; reason?: string } {
  if (targetFormat === 'true_false') {
    const ans = String(source.correctAnswer || '').trim();
    if (ans.length > 140) {
      return {
        compatible: false,
        reason: 'Open-ended multi-sentence responses cannot cleanly map to an unambiguous True/False statement.',
      };
    }
  }
  if (targetFormat === 'fill_in_blank') {
    const ans = String(source.correctAnswer || '').trim();
    if (ans.split(/\s+/).length > 7) {
      return {
        compatible: false,
        reason: 'Target answer is too long for an objective single-blank completion.',
      };
    }
  }
  if (targetFormat === 'matching' && source.questionType === 'true_false') {
    return {
      compatible: false,
      reason: 'A binary True/False fact lacks multiple pairable concepts for a Matching grid.',
    };
  }
  return { compatible: true };
}

/**
 * Deterministic pre-publication QA validator catching math errors, missing options,
 * duplicate keys, placeholder text, and exact/near duplicates before AI semantic audit.
 */
export function runDeterministicQuestionAudit(
  candidate: Partial<QuestionBankItem>,
  existingItems: QuestionBankItem[] = []
): QuestionValidationReport {
  const issues: string[] = [];
  const repairSuggestions: string[] = [];

  const qText = String(candidate.question || '').trim();
  const ansText = String(candidate.correctAnswer || '').trim();
  const expText = String(candidate.explanation || '').trim();
  const fmt = candidate.questionType || 'multiple_choice';

  const clarityOk =
    qText.length >= 14 &&
    !/\b(todo|tbd|insert here|lorem ipsum|placeholder)\b/i.test(qText);
  if (!clarityOk) {
    issues.push('Question stem is too short or contains placeholder text.');
  }

  const sufficientInfo = qText.length >= 16 && ansText.length >= 1;
  if (!sufficientInfo) {
    issues.push('Insufficient problem context or missing reference answer.');
  }

  const explanationAccurate = expText.length >= 18;
  if (!explanationAccurate) {
    issues.push('Explanation is missing or too brief to justify the correct answer.');
    repairSuggestions.push('Provide a step-by-step pedagogical rationale explaining why the key is right and distractors fail.');
  }

  let plausibleDistractors = true;
  let singleCorrectAnswer = true;
  if (fmt === 'multiple_choice' || fmt === 'true_false' || fmt === 'scenario') {
    const opts = Array.isArray(candidate.options) ? candidate.options.map((o) => String(o).trim()).filter(Boolean) : [];
    const expectedMin = fmt === 'true_false' ? 2 : 3;
    if (opts.length < expectedMin) {
      plausibleDistractors = false;
      issues.push(`Expected at least ${expectedMin} distinct answer choices, found ${opts.length}.`);
    }

    const normOpts = opts.map((o) => o.toLowerCase());
    if (new Set(normOpts).size !== normOpts.length) {
      singleCorrectAnswer = false;
      plausibleDistractors = false;
      issues.push('Duplicate options detected in multiple-choice array.');
      repairSuggestions.push('Replace duplicate distractors with distinct misconception-based choices.');
    }

    const matchingKeys = opts.filter((o) => o.toLowerCase() === ansText.toLowerCase());
    if (matchingKeys.length === 0 && opts.length > 0) {
      singleCorrectAnswer = false;
      issues.push('Correct answer is missing from the provided options array.');
      repairSuggestions.push('Ensure correct_answer matches exactly one option verbatim.');
    } else if (matchingKeys.length > 1) {
      singleCorrectAnswer = false;
      issues.push('Multiple options match correct_answer.');
    }

    if (opts.some((o) => /^(all|none) of the above$/i.test(o))) {
      plausibleDistractors = false;
      repairSuggestions.push('Avoid lazy "All/None of the above" options; craft genuine distractors.');
    }
  }

  // Quantitative deterministic check
  let answerKeyVerified = Boolean(ansText);
  const mathCheck = verifyEmbeddedSimpleMath(qText, ansText);
  if (mathCheck.checked && !mathCheck.valid) {
    answerKeyVerified = false;
    issues.push(
      `Mathematical verification mismatch: expected ${mathCheck.expectedValue || 'different value'}, found "${ansText}".`
    );
    if (mathCheck.expectedValue) {
      repairSuggestions.push(`Update correct answer to ${mathCheck.expectedValue}.`);
    }
  }

  // Duplicate check against active bank items (ignoring self and same family if intentional variation)
  const fp = candidate.fingerprintHash || computeQuestionFingerprint(qText, ansText);
  const dupMatch = existingItems.find((other) => {
    if (candidate.id && other.id === candidate.id) return false;
    if (other.status === 'rejected' || other.status === 'archived') return false;
    if (candidate.rootQuestionId && other.rootQuestionId === candidate.rootQuestionId) {
      // Same variation family: only fail if exact copy of existing text
      return normalizeQuestionText(other.question) === normalizeQuestionText(qText);
    }
    return other.fingerprintHash === fp || computeTokenSimilarity(other.question, qText) >= 0.84;
  });

  const duplicateCheckOk = !dupMatch;
  if (!duplicateCheckOk && dupMatch) {
    issues.push(`Near-exact or duplicate stem detected (${dupMatch.id}).`);
  }

  let score = 100;
  if (!clarityOk) score -= 22;
  if (!sufficientInfo) score -= 18;
  if (!answerKeyVerified) score -= 40;
  if (!singleCorrectAnswer) score -= 35;
  if (!plausibleDistractors) score -= 18;
  if (!explanationAccurate) score -= 14;
  if (!duplicateCheckOk) score -= 25;
  score = Math.max(0, Math.min(100, score));

  const passed =
    answerKeyVerified &&
    singleCorrectAnswer &&
    clarityOk &&
    sufficientInfo &&
    duplicateCheckOk &&
    score >= 70;

  return {
    factualityOk: answerKeyVerified,
    answerKeyVerified,
    clarityOk,
    sufficientInfo,
    singleCorrectAnswer,
    plausibleDistractors,
    difficultyAligned: true,
    duplicateCheckOk,
    objectivePreserved: true,
    explanationAccurate,
    overallScore: score,
    passed,
    issues,
    repairSuggestions,
    verifierMethod: 'deterministic_only',
    checkedAt: new Date().toISOString(),
  };
}

/**
 * SM-2 Spaced Repetition Scheduler per learner-question exposure pair.
 * Wrong answers return sooner (1 day), consistently correct answers space further out without vanishing.
 */
export function computeNextExposureSchedule(
  prev: Partial<QuestionExposureRecord> | null,
  isCorrect: boolean,
  now = new Date()
): {
  seenCount: number;
  correctCount: number;
  incorrectCount: number;
  consecutiveCorrect: number;
  lastResult: 'correct' | 'incorrect';
  easeFactor: number;
  intervalDays: number;
  nextReviewDueAt: string;
  lastSeenAt: string;
} {
  const prevSeen = prev?.seenCount ?? 0;
  const prevCorrect = prev?.correctCount ?? 0;
  const prevIncorrect = prev?.incorrectCount ?? 0;
  const prevConsec = prev?.consecutiveCorrect ?? 0;
  const prevEase = prev?.easeFactor ?? 250;
  const prevInterval = prev?.intervalDays ?? 1;

  let consecutiveCorrect: number;
  let easeFactor: number;
  let intervalDays: number;

  if (isCorrect) {
    consecutiveCorrect = prevConsec + 1;
    easeFactor = Math.min(320, prevEase + 10);
    if (consecutiveCorrect === 1) {
      intervalDays = 1;
    } else if (consecutiveCorrect === 2) {
      intervalDays = 4;
    } else {
      intervalDays = Math.min(90, Math.round(prevInterval * (easeFactor / 100)));
    }
  } else {
    consecutiveCorrect = 0;
    easeFactor = Math.max(130, prevEase - 25);
    intervalDays = 1; // Missed questions return immediately in the next review window
  }

  const due = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);

  return {
    seenCount: prevSeen + 1,
    correctCount: prevCorrect + (isCorrect ? 1 : 0),
    incorrectCount: prevIncorrect + (isCorrect ? 0 : 1),
    consecutiveCorrect,
    lastResult: isCorrect ? 'correct' : 'incorrect',
    easeFactor,
    intervalDays,
    nextReviewDueAt: due.toISOString(),
    lastSeenAt: now.toISOString(),
  };
}

const DIFFICULTY_RANK: Record<string, number> = {
  Beginner: 1,
  Easy: 2,
  Intermediate: 3,
  Advanced: 4,
  Expert: 5,
  Master: 6,
};

/**
 * Intelligent Quiz Rotation Engine:
 * Balances spaced-repetition due items (missed questions returning on schedule),
 * underused/fresh questions, cooldown suppression, difficulty progression,
 * topic coverage, and question-format diversity.
 * Also supports pure randomized mode when disabled by administrator.
 */
export function selectQuestionsWithIntelligentRotation(
  candidates: QuestionBankItem[],
  exposureByQuestionId: Map<string, QuestionExposureRecord>,
  request: QuizAssemblyRequest,
  settings: Pick<
    QuestionBankSettings,
    'intelligentRotationEnabled' | 'spacedRepetitionEnabled' | 'cooldownQuizzesBeforeRepeat'
  >,
  now = new Date()
): { selected: QuestionBankItem[]; rotationMode: 'intelligent' | 'randomized'; notes: string[] } {
  const verifiedPool = candidates.filter((q) => q.status === 'verified');
  const notes: string[] = [];

  // Apply subject / topic / format filters smoothly
  let filtered = verifiedPool.filter((q) => {
    if (request.subject && request.subject !== 'All' && request.subject !== 'General') {
      const sMatch = q.subject.toLowerCase().includes(request.subject.toLowerCase());
      if (!sMatch) return false;
    }
    if (request.topic && request.topic.trim()) {
      const tNeedle = request.topic.trim().toLowerCase();
      const tMatch =
        q.topic.toLowerCase().includes(tNeedle) ||
        (q.subtopic || '').toLowerCase().includes(tNeedle) ||
        q.question.toLowerCase().includes(tNeedle);
      if (!tMatch) return false;
    }
    if (request.preferredFormats && request.preferredFormats.length > 0) {
      if (!request.preferredFormats.includes(q.questionType)) return false;
    }
    return true;
  });

  // Relax topic filter gracefully if strict topic yielded too few items while subject has plenty
  if (filtered.length < request.questionCount && request.topic) {
    const subjectPool = verifiedPool.filter((q) =>
      !request.subject || request.subject === 'All' || request.subject === 'General'
        ? true
        : q.subject.toLowerCase().includes(request.subject.toLowerCase())
    );
    if (subjectPool.length > filtered.length) {
      const existingIds = new Set(filtered.map((q) => q.id));
      filtered = [...filtered, ...subjectPool.filter((q) => !existingIds.has(q.id))];
      notes.push('Broadened topic scope across matching subject to keep deck fresh.');
    }
  }

  // Fallback to entire verified pool if still empty for this filter
  if (filtered.length === 0 && verifiedPool.length > 0) {
    filtered = [...verifiedPool];
    notes.push('Expanded selection across all verified bank subjects.');
  }

  const targetCount = Math.max(1, Math.min(request.questionCount, filtered.length));

  // Pure Randomized Mode (Administrator Toggle)
  if (!settings.intelligentRotationEnabled) {
    const shuffled = [...filtered];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    notes.push('Pure randomized selection active (intelligent rotation disabled by administrator).');
    return {
      selected: shuffled.slice(0, targetCount),
      rotationMode: 'randomized',
      notes,
    };
  }

  const recentSet = new Set(request.recentQuestionIds || []);
  const nowMs = now.getTime();
  const targetDiffRank =
    request.difficulty && request.difficulty !== 'Mixed'
      ? DIFFICULTY_RANK[request.difficulty] ?? 3
      : 3;

  // Score each candidate question
  const scored = filtered.map((q) => {
    let score = 50;
    const exposure = exposureByQuestionId.get(q.id);

    // 1. Prioritize unused / underused questions globally
    score += 24 / (1 + (q.usageCount || 0) * 0.45);

    // 2. Cooldown avoidance for recently seen items
    if (recentSet.has(q.id)) {
      score -= 85;
    }

    // 3. Learner-level spaced repetition & past answer weighting
    if (exposure) {
      const dueMs = new Date(exposure.nextReviewDueAt).getTime();
      const isDue = Number.isFinite(dueMs) && dueMs <= nowMs;
      const hoursSinceLastSeen = Math.max(
        0,
        (nowMs - new Date(exposure.lastSeenAt).getTime()) / (1000 * 60 * 60)
      );

      // Recent cooldown penalty within minimum window unless overdue wrong answer
      if (hoursSinceLastSeen < settings.cooldownQuizzesBeforeRepeat * 6 && exposure.lastResult === 'correct') {
        score -= 40;
      }

      if (settings.spacedRepetitionEnabled) {
        if (exposure.lastResult === 'incorrect') {
          score += isDue ? 42 : 18;
        } else if (exposure.consecutiveCorrect >= 3 && !isDue) {
          // Depress consistently mastered items so they appear rarely without disappearing forever
          score -= Math.min(34, exposure.consecutiveCorrect * 7);
        } else if (isDue) {
          score += 14;
        }
      }
    } else {
      // Unseen by this learner! Strong freshness bonus
      score += 26;
    }

    // 4. Difficulty fit
    const qRank = DIFFICULTY_RANK[q.difficulty] ?? 3;
    const diffDistance = Math.abs(qRank - targetDiffRank);
    score -= diffDistance * 7;

    return { item: q, baseScore: score };
  });

  // Diversity-aware greedy selection across topics, formats, and root families
  const remaining = [...scored].sort((a, b) => b.baseScore - a.baseScore);
  const selected: QuestionBankItem[] = [];
  const usedTopics = new Map<string, number>();
  const usedFormats = new Map<string, number>();
  const usedRootFamilies = new Set<string>();

  while (selected.length < targetCount && remaining.length > 0) {
    let bestIdx = 0;
    let bestAdjusted = -Infinity;

    // Inspect top slice for diversity trade-off
    const scanWindow = Math.min(remaining.length, 24);
    for (let i = 0; i < scanWindow; i++) {
      const cand = remaining[i];
      const topicRepeat = usedTopics.get(cand.item.topic) || 0;
      const formatRepeat = usedFormats.get(cand.item.questionType) || 0;
      const familyRepeat = usedRootFamilies.has(cand.item.rootQuestionId) ? 1 : 0;

      const adjusted =
        cand.baseScore - topicRepeat * 9 - formatRepeat * 7 - familyRepeat * 35;

      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIdx = i;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    selected.push(chosen.item);
    usedTopics.set(chosen.item.topic, (usedTopics.get(chosen.item.topic) || 0) + 1);
    usedFormats.set(chosen.item.questionType, (usedFormats.get(chosen.item.questionType) || 0) + 1);
    usedRootFamilies.add(chosen.item.rootQuestionId);
  }

  // Optional ascending difficulty progression across the quiz
  if (request.progressDifficulty !== false && selected.length > 1) {
    selected.sort((a, b) => (DIFFICULTY_RANK[a.difficulty] ?? 3) - (DIFFICULTY_RANK[b.difficulty] ?? 3));
  }

  const dueCount = selected.filter((q) => {
    const exp = exposureByQuestionId.get(q.id);
    return exp && exp.lastResult === 'incorrect';
  }).length;
  const freshCount = selected.filter((q) => !exposureByQuestionId.has(q.id)).length;

  notes.push(
    `Selected ${selected.length} verified questions (${freshCount} fresh, ${dueCount} spaced-review items across ${usedTopics.size} topic(s)).`
  );

  return {
    selected,
    rotationMode: 'intelligent',
    notes,
  };
}
