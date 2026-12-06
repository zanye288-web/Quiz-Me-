import {
  ARCADE_QUESTION_BANK,
  ArcadeDifficultyTier,
  ArcadeQuestion,
  ArcadeSubject,
} from './arcadeQuestionBank';

// ============================================================================
// SAFE STORAGE HELPERS (works in browser & Node test runner)
// ============================================================================
function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function shuffleOptions(options: string[]): string[] {
  const copy = [...options];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ============================================================================
// 1. ENDLESS MODE ENGINE
// ============================================================================
export interface EndlessRunState {
  phase: 'setup' | 'playing' | 'gameover';
  floor: number;
  score: number;
  streak: number;
  bestStreakInRun: number;
  currentTier: ArcadeDifficultyTier;
  currentTierLevel: 1 | 2 | 3 | 4 | 5;
  suddenDeath: boolean;
  livesRemaining: number;
  maxLives: number;
  shieldUsed: boolean;
  askedIds: number[];
  currentQuestion: ArcadeQuestion | null;
  lastOutcome: {
    wasCorrect: boolean;
    selected: string;
    correctAnswer: string;
    explanation: string;
    pointsEarned: number;
    shieldBlocked: boolean;
    endedRun: boolean;
  } | null;
}

export interface EndlessPersonalBest {
  bestFloor: number;
  bestScore: number;
  highestTier: ArcadeDifficultyTier;
  totalRuns: number;
  updatedAt: string;
}

const ENDLESS_STORAGE_KEY = 'quizme_endless_best_v1';

export function getEndlessTierForFloor(floor: number): {
  tierLevel: 1 | 2 | 3 | 4 | 5;
  tier: ArcadeDifficultyTier;
} {
  if (floor <= 3) return { tierLevel: 1, tier: 'Beginner' };
  if (floor <= 6) return { tierLevel: 2, tier: 'Easy' };
  if (floor <= 10) return { tierLevel: 3, tier: 'Intermediate' };
  if (floor <= 15) return { tierLevel: 4, tier: 'Advanced' };
  return { tierLevel: 5, tier: 'Expert' };
}

export function pickEndlessQuestionForFloor(
  floor: number,
  askedIds: number[],
  subjectFilter: ArcadeSubject | 'All' = 'All'
): ArcadeQuestion {
  const { tierLevel } = getEndlessTierForFloor(floor);
  const askedSet = new Set(askedIds);

  const bySubject =
    subjectFilter === 'All'
      ? ARCADE_QUESTION_BANK
      : ARCADE_QUESTION_BANK.filter((q) => q.arcadeSubject === subjectFilter);

  const sameTierUnused = bySubject.filter(
    (q) => q.tierLevel === tierLevel && !askedSet.has(q.id)
  );
  const nearTierUnused = bySubject.filter(
    (q) => Math.abs(q.tierLevel - tierLevel) <= 1 && !askedSet.has(q.id)
  );
  const anyUnused = bySubject.filter((q) => !askedSet.has(q.id));

  const pool =
    sameTierUnused.length > 0
      ? sameTierUnused
      : nearTierUnused.length > 0
      ? nearTierUnused
      : anyUnused.length > 0
      ? anyUnused
      : bySubject.filter((q) => q.tierLevel === tierLevel).length > 0
      ? bySubject.filter((q) => q.tierLevel === tierLevel)
      : ARCADE_QUESTION_BANK;

  const picked = pool[Math.floor(Math.random() * pool.length)];
  return {
    ...picked,
    options: picked.options ? shuffleOptions(picked.options) : picked.options,
  };
}

export function createEndlessRun(
  suddenDeath: boolean = true,
  subjectFilter: ArcadeSubject | 'All' = 'All'
): EndlessRunState {
  const firstQ = pickEndlessQuestionForFloor(1, [], subjectFilter);
  const tierMeta = getEndlessTierForFloor(1);
  return {
    phase: 'playing',
    floor: 1,
    score: 0,
    streak: 0,
    bestStreakInRun: 0,
    currentTier: tierMeta.tier,
    currentTierLevel: tierMeta.tierLevel,
    suddenDeath,
    livesRemaining: suddenDeath ? 1 : 2,
    maxLives: suddenDeath ? 1 : 2,
    shieldUsed: false,
    askedIds: [firstQ.id],
    currentQuestion: firstQ,
    lastOutcome: null,
  };
}

export function applyEndlessAnswer(
  state: EndlessRunState,
  selectedOption: string,
  hasGoldenShield: boolean = false,
  subjectFilter: ArcadeSubject | 'All' = 'All'
): { nextState: EndlessRunState; consumedGoldenShield: boolean } {
  if (state.phase !== 'playing' || !state.currentQuestion) {
    return { nextState: state, consumedGoldenShield: false };
  }

  const q = state.currentQuestion;
  const isCorrect = selectedOption === q.correct_answer;

  if (isCorrect) {
    const nextStreak = state.streak + 1;
    const multiplier = Math.min(3.5, 1 + Math.floor(nextStreak / 3) * 0.5);
    const basePoints = 25 * state.currentTierLevel;
    const pointsEarned = Math.round(basePoints * multiplier);
    const nextFloor = state.floor + 1;
    const nextTierMeta = getEndlessTierForFloor(nextFloor);
    const nextQ = pickEndlessQuestionForFloor(nextFloor, state.askedIds, subjectFilter);

    return {
      consumedGoldenShield: false,
      nextState: {
        ...state,
        floor: nextFloor,
        score: state.score + pointsEarned,
        streak: nextStreak,
        bestStreakInRun: Math.max(state.bestStreakInRun, nextStreak),
        currentTier: nextTierMeta.tier,
        currentTierLevel: nextTierMeta.tierLevel,
        askedIds: [...state.askedIds, nextQ.id],
        currentQuestion: nextQ,
        lastOutcome: {
          wasCorrect: true,
          selected: selectedOption,
          correctAnswer: q.correct_answer,
          explanation: q.explanation,
          pointsEarned,
          shieldBlocked: false,
          endedRun: false,
        },
      },
    };
  }

  // Wrong answer handling: Golden Shield can save the player once; otherwise lose a life / Sudden Death ends run!
  if (hasGoldenShield) {
    const nextQ = pickEndlessQuestionForFloor(state.floor, state.askedIds, subjectFilter);
    return {
      consumedGoldenShield: true,
      nextState: {
        ...state,
        streak: 0,
        shieldUsed: true,
        askedIds: [...state.askedIds, nextQ.id],
        currentQuestion: nextQ,
        lastOutcome: {
          wasCorrect: false,
          selected: selectedOption,
          correctAnswer: q.correct_answer,
          explanation: q.explanation,
          pointsEarned: 0,
          shieldBlocked: true,
          endedRun: false,
        },
      },
    };
  }

  const nextLives = Math.max(0, state.livesRemaining - 1);
  if (nextLives <= 0) {
    return {
      consumedGoldenShield: false,
      nextState: {
        ...state,
        phase: 'gameover',
        streak: 0,
        livesRemaining: 0,
        lastOutcome: {
          wasCorrect: false,
          selected: selectedOption,
          correctAnswer: q.correct_answer,
          explanation: q.explanation,
          pointsEarned: 0,
          shieldBlocked: false,
          endedRun: true,
        },
      },
    };
  }

  const nextQ = pickEndlessQuestionForFloor(state.floor, state.askedIds, subjectFilter);
  return {
    consumedGoldenShield: false,
    nextState: {
      ...state,
      streak: 0,
      livesRemaining: nextLives,
      askedIds: [...state.askedIds, nextQ.id],
      currentQuestion: nextQ,
      lastOutcome: {
        wasCorrect: false,
        selected: selectedOption,
        correctAnswer: q.correct_answer,
        explanation: q.explanation,
        pointsEarned: 0,
        shieldBlocked: false,
        endedRun: false,
      },
    },
  };
}

export function loadEndlessPersonalBest(): EndlessPersonalBest {
  return safeReadJson<EndlessPersonalBest>(ENDLESS_STORAGE_KEY, {
    bestFloor: 0,
    bestScore: 0,
    highestTier: 'Beginner',
    totalRuns: 0,
    updatedAt: '',
  });
}

export function recordEndlessPersonalBest(state: EndlessRunState): EndlessPersonalBest {
  const prev = loadEndlessPersonalBest();
  const tierOrder: Record<ArcadeDifficultyTier, number> = {
    Beginner: 1,
    Easy: 2,
    Intermediate: 3,
    Advanced: 4,
    Expert: 5,
  };
  const next: EndlessPersonalBest = {
    bestFloor: Math.max(prev.bestFloor, state.floor),
    bestScore: Math.max(prev.bestScore, state.score),
    highestTier:
      tierOrder[state.currentTier] >= tierOrder[prev.highestTier]
        ? state.currentTier
        : prev.highestTier,
    totalRuns: prev.totalRuns + 1,
    updatedAt: new Date().toISOString(),
  };
  safeWriteJson(ENDLESS_STORAGE_KEY, next);
  return next;
}

// ============================================================================
// 2. BOSS BATTLE MODE ENGINE
// ============================================================================
export interface BossProfile {
  id: string;
  name: string;
  title: string;
  avatar: string;
  maxHp: number;
  attackPower: number;
  weaknessSubject: ArcadeSubject;
  specialMoveName: string;
  taunt: string;
  defeatQuote: string;
  rewardXp: number;
  rewardGems: number;
  gradient: string;
}

export const EDUCATIONAL_BOSSES: BossProfile[] = [
  {
    id: 'dr_distractor',
    name: 'Dr. Distractor',
    title: 'Alchemist of Tricky Decoys',
    avatar: '🧪',
    maxHp: 120,
    attackPower: 22,
    weaknessSubject: 'Science',
    specialMoveName: 'Decoy Fog',
    taunt: 'Can you separate genuine science from clever traps?!',
    defeatQuote: 'Impossible! Your conceptual precision cut right through my illusions!',
    rewardXp: 220,
    rewardGems: 20,
    gradient: 'from-purple-900 via-indigo-900 to-slate-900',
  },
  {
    id: 'chronos',
    name: 'Chronos the Clock Tyrant',
    title: 'Keeper of Vanishing Eras',
    avatar: '⏳',
    maxHp: 150,
    attackPower: 25,
    weaknessSubject: 'History',
    specialMoveName: 'Temporal Fracture',
    taunt: 'Seconds dissolve to dust — hesitate and perish!',
    defeatQuote: 'Your mastery transcends the ticking pendulum!',
    rewardXp: 280,
    rewardGems: 25,
    gradient: 'from-amber-900 via-rose-950 to-slate-900',
  },
  {
    id: 'countess_calculus',
    name: 'Countess Calculus',
    title: 'Sovereign of Infinite Series',
    avatar: '📐',
    maxHp: 175,
    attackPower: 28,
    weaknessSubject: 'Mathematics',
    specialMoveName: 'Asymptote Slash',
    taunt: 'Your odds of survival converge rapidly toward zero!',
    defeatQuote: 'My equations... perfectly solved against me!',
    rewardXp: 340,
    rewardGems: 30,
    gradient: 'from-cyan-900 via-blue-950 to-slate-900',
  },
  {
    id: 'baron_forget',
    name: 'Baron Von Segfault',
    title: 'Architect of Memory Leaks',
    avatar: '🧠',
    maxHp: 200,
    attackPower: 30,
    weaknessSubject: 'Computing',
    specialMoveName: 'Stack Overflow',
    taunt: 'Active recall cannot survive my infinite recursion!',
    defeatQuote: 'System halted! Your memory hierarchy is impenetrable!',
    rewardXp: 400,
    rewardGems: 35,
    gradient: 'from-emerald-900 via-teal-950 to-slate-900',
  },
  {
    id: 'archon_lexicon',
    name: 'Archon Lexicon',
    title: 'Warden of Irony & Rhetoric',
    avatar: '📜',
    maxHp: 220,
    attackPower: 32,
    weaknessSubject: 'Literature',
    specialMoveName: 'Paradox Gale',
    taunt: 'Every metaphor is a blade sharpened against the careless!',
    defeatQuote: 'Your eloquence rewrote my final chapter...',
    rewardXp: 460,
    rewardGems: 40,
    gradient: 'from-rose-900 via-fuchsia-950 to-slate-900',
  },
];

export interface BossCombatLogEntry {
  id: number;
  turn: number;
  actor: 'player' | 'boss' | 'system';
  message: string;
}

export interface BossBattleState {
  boss: BossProfile;
  bossHp: number;
  playerHp: number;
  playerMaxHp: number;
  combo: number;
  turn: number;
  bossEnraged: boolean;
  isGuarding: boolean;
  potionsRemaining: number;
  status: 'active' | 'won' | 'lost';
  currentQuestion: ArcadeQuestion;
  askedIds: number[];
  lastBanner: string | null;
  combatLog: BossCombatLogEntry[];
}

export function pickBossQuestion(boss: BossProfile, askedIds: number[]): ArcadeQuestion {
  const asked = new Set(askedIds);
  const weakUnused = ARCADE_QUESTION_BANK.filter(
    (q) => q.arcadeSubject === boss.weaknessSubject && !asked.has(q.id)
  );
  const anyUnused = ARCADE_QUESTION_BANK.filter((q) => !asked.has(q.id));
  const pool =
    weakUnused.length > 0 && Math.random() < 0.6
      ? weakUnused
      : anyUnused.length > 0
      ? anyUnused
      : ARCADE_QUESTION_BANK;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return {
    ...picked,
    options: picked.options ? shuffleOptions(picked.options) : picked.options,
  };
}

export function createBossBattleState(boss: BossProfile): BossBattleState {
  const firstQ = pickBossQuestion(boss, []);
  return {
    boss,
    bossHp: boss.maxHp,
    playerHp: 100,
    playerMaxHp: 100,
    combo: 0,
    turn: 1,
    bossEnraged: false,
    isGuarding: false,
    potionsRemaining: 2,
    status: 'active',
    currentQuestion: firstQ,
    askedIds: [firstQ.id],
    lastBanner: `${boss.name} enters the arena! Weak against ${boss.weaknessSubject}.`,
    combatLog: [
      {
        id: 1,
        turn: 1,
        actor: 'boss',
        message: `${boss.name}: "${boss.taunt}"`,
      },
    ],
  };
}

export function applyBossBattleAnswer(
  state: BossBattleState,
  selectedOption: string,
  hasGoldenShield: boolean = false
): { nextState: BossBattleState; consumedGoldenShield: boolean } {
  if (state.status !== 'active') {
    return { nextState: state, consumedGoldenShield: false };
  }

  const q = state.currentQuestion;
  const isCorrect = selectedOption === q.correct_answer;
  const nextTurn = state.turn + 1;

  if (isCorrect) {
    const nextCombo = state.combo + 1;
    const isWeaknessHit = q.arcadeSubject === state.boss.weaknessSubject;
    const isUltimate = nextCombo % 3 === 0;
    const baseDmg = 24 + q.tierLevel * 4;
    const weaknessBonus = isWeaknessHit ? 12 : 0;
    const ultMultiplier = isUltimate ? 1.5 : 1;
    const dmg = Math.round((baseDmg + weaknessBonus) * ultMultiplier);

    const nextBossHp = Math.max(0, state.bossHp - dmg);
    const newlyEnraged = nextBossHp > 0 && nextBossHp <= state.boss.maxHp * 0.4;

    const tags: string[] = [];
    if (isUltimate) tags.push('ULTIMATE 3x COMBO');
    if (isWeaknessHit) tags.push(`SUPER EFFECTIVE (${state.boss.weaknessSubject})`);
    const msg =
      tags.length > 0
        ? `⚡ ${tags.join(' · ')}! Dealt ${dmg} DMG!`
        : `⚔️ Direct Strike! Dealt ${dmg} DMG to ${state.boss.name}.`;

    const logEntries: BossCombatLogEntry[] = [
      {
        id: Date.now() + nextTurn,
        turn: state.turn,
        actor: 'player' as const,
        message: msg,
      },
      ...state.combatLog,
    ].slice(0, 8);

    if (nextBossHp <= 0) {
      const victoryLog: BossCombatLogEntry[] = [
        {
          id: Date.now() + nextTurn + 1,
          turn: state.turn,
          actor: 'system' as const,
          message: `Victory! ${state.boss.name} collapsed in ${state.turn} turns.`,
        },
        ...logEntries,
      ].slice(0, 8);
      return {
        consumedGoldenShield: false,
        nextState: {
          ...state,
          bossHp: 0,
          combo: nextCombo,
          turn: nextTurn,
          isGuarding: false,
          status: 'won',
          lastBanner: `👑 ${state.boss.name} Defeated! +${state.boss.rewardXp} XP`,
          combatLog: victoryLog,
        },
      };
    }

    const nextQ = pickBossQuestion(state.boss, state.askedIds);
    return {
      consumedGoldenShield: false,
      nextState: {
        ...state,
        bossHp: nextBossHp,
        combo: nextCombo,
        turn: nextTurn,
        bossEnraged: newlyEnraged,
        isGuarding: false,
        currentQuestion: nextQ,
        askedIds: [...state.askedIds, nextQ.id],
        lastBanner: newlyEnraged
          ? `${msg} · ⚠️ ${state.boss.name} is ENRAGED!`
          : msg,
        combatLog: logEntries,
      },
    };
  }

  // Wrong answer -> Boss attacks!
  if (hasGoldenShield) {
    const nextQ = pickBossQuestion(state.boss, state.askedIds);
    const shieldMsg = `🛡️ Golden Shield blocked ${state.boss.name}'s ${state.boss.specialMoveName}! (0 DMG)`;
    const shieldLog: BossCombatLogEntry[] = [
      {
        id: Date.now() + nextTurn,
        turn: state.turn,
        actor: 'system' as const,
        message: shieldMsg,
      },
      ...state.combatLog,
    ].slice(0, 8);
    return {
      consumedGoldenShield: true,
      nextState: {
        ...state,
        combo: 0,
        turn: nextTurn,
        isGuarding: false,
        currentQuestion: nextQ,
        askedIds: [...state.askedIds, nextQ.id],
        lastBanner: shieldMsg,
        combatLog: shieldLog,
      },
    };
  }

  const rawAtk = state.boss.attackPower + (state.bossEnraged ? 8 : 0);
  const dmgTaken = state.isGuarding ? Math.round(rawAtk * 0.45) : rawAtk;
  const nextPlayerHp = Math.max(0, state.playerHp - dmgTaken);
  const bossMsg = `💥 ${state.boss.name} used ${state.boss.specialMoveName}! -${dmgTaken} HP${
    state.isGuarding ? ' (Guarded)' : ''
  }`;

  const logEntries: BossCombatLogEntry[] = [
    {
      id: Date.now() + nextTurn,
      turn: state.turn,
      actor: 'boss' as const,
      message: `${bossMsg} Correct answer was "${q.correct_answer}".`,
    },
    ...state.combatLog,
  ].slice(0, 8);

  if (nextPlayerHp <= 0) {
    return {
      consumedGoldenShield: false,
      nextState: {
        ...state,
        playerHp: 0,
        combo: 0,
        turn: nextTurn,
        isGuarding: false,
        status: 'lost',
        lastBanner: `💀 Defeated by ${state.boss.name}!`,
        combatLog: logEntries,
      },
    };
  }

  const nextQ = pickBossQuestion(state.boss, state.askedIds);
  return {
    consumedGoldenShield: false,
    nextState: {
      ...state,
      playerHp: nextPlayerHp,
      combo: 0,
      turn: nextTurn,
      isGuarding: false,
      currentQuestion: nextQ,
      askedIds: [...state.askedIds, nextQ.id],
      lastBanner: bossMsg,
      combatLog: logEntries,
    },
  };
}

export function useBossBattlePotion(state: BossBattleState): BossBattleState {
  if (state.status !== 'active' || state.potionsRemaining <= 0 || state.playerHp >= state.playerMaxHp) {
    return state;
  }
  const healed = Math.min(state.playerMaxHp - state.playerHp, 30);
  const tonicLog: BossCombatLogEntry[] = [
    {
      id: Date.now(),
      turn: state.turn,
      actor: 'player' as const,
      message: `Used Scholar Tonic (+${healed} HP) & braced Guard (-55% next hit).`,
    },
    ...state.combatLog,
  ].slice(0, 8);
  return {
    ...state,
    playerHp: state.playerHp + healed,
    potionsRemaining: state.potionsRemaining - 1,
    isGuarding: true,
    lastBanner: `🧪 Scholar Tonic restored +${healed} HP and raised Guard!`,
    combatLog: tonicLog,
  };
}

// ============================================================================
// 3. SPEEDRUN MODE & LEADERBOARD ENGINE
// ============================================================================
export type SpeedrunCategory = 'all' | 'stem' | 'humanities';
export type SpeedrunLength = 5 | 8 | 10;

export interface SpeedrunSplit {
  questionIndex: number;
  questionId: number;
  responseMs: number;
  cumulativeMs: number;
  isCorrect: boolean;
  penaltyMs: number;
}

export interface SpeedrunRunState {
  phase: 'setup' | 'running' | 'finished';
  category: SpeedrunCategory;
  length: SpeedrunLength;
  questions: ArcadeQuestion[];
  currentIndex: number;
  startedAtMs: number;
  lastSplitAtMs: number;
  finishedAtMs: number | null;
  rawElapsedMs: number;
  penaltyMs: number;
  correctCount: number;
  splits: SpeedrunSplit[];
}

export interface SpeedrunLeaderboardEntry {
  id: string;
  playerName: string;
  category: SpeedrunCategory;
  length: SpeedrunLength;
  rawTimeMs: number;
  penaltyMs: number;
  finalTimeMs: number;
  accuracyPercent: number;
  isCurrentUser: boolean;
  recordedAt: string;
  badge?: string;
}

const SPEEDRUN_STORAGE_KEY = 'quizme_speedrun_leaderboard_v1';
export const SPEEDRUN_MISTAKE_PENALTY_MS = 3000;

export const SEEDED_SPEEDRUN_ENTRIES: SpeedrunLeaderboardEntry[] = [
  // 5-question benchmarks
  {
    id: 'seed_5_1',
    playerName: 'Adaeze Okonkwo',
    category: 'all',
    length: 5,
    rawTimeMs: 11420,
    penaltyMs: 0,
    finalTimeMs: 11420,
    accuracyPercent: 100,
    isCurrentUser: false,
    recordedAt: '2026-11-24T10:00:00Z',
    badge: 'Lightning Scholar',
  },
  {
    id: 'seed_5_2',
    playerName: 'Liam Gallagher',
    category: 'all',
    length: 5,
    rawTimeMs: 13850,
    penaltyMs: 0,
    finalTimeMs: 13850,
    accuracyPercent: 100,
    isCurrentUser: false,
    recordedAt: '2026-11-25T14:00:00Z',
    badge: 'Turbo Ace',
  },
  {
    id: 'seed_5_3',
    playerName: 'Priya Nair',
    category: 'stem',
    length: 5,
    rawTimeMs: 12610,
    penaltyMs: 0,
    finalTimeMs: 12610,
    accuracyPercent: 100,
    isCurrentUser: false,
    recordedAt: '2026-11-26T09:00:00Z',
    badge: 'STEM Sprinter',
  },
  // 8-question benchmarks
  {
    id: 'seed_8_1',
    playerName: 'Kofi Mensah',
    category: 'all',
    length: 8,
    rawTimeMs: 19840,
    penaltyMs: 0,
    finalTimeMs: 19840,
    accuracyPercent: 100,
    isCurrentUser: false,
    recordedAt: '2026-11-25T18:00:00Z',
    badge: 'Grand Sprinter',
  },
  {
    id: 'seed_8_2',
    playerName: 'Sofia Alvarez',
    category: 'all',
    length: 8,
    rawTimeMs: 22190,
    penaltyMs: 3000,
    finalTimeMs: 25190,
    accuracyPercent: 88,
    isCurrentUser: false,
    recordedAt: '2026-11-27T11:30:00Z',
  },
  {
    id: 'seed_8_3',
    playerName: 'Kenji Takahashi',
    category: 'stem',
    length: 8,
    rawTimeMs: 21400,
    penaltyMs: 0,
    finalTimeMs: 21400,
    accuracyPercent: 100,
    isCurrentUser: false,
    recordedAt: '2026-11-28T08:15:00Z',
  },
  // 10-question benchmarks
  {
    id: 'seed_10_1',
    playerName: 'Chidi Nwosu',
    category: 'all',
    length: 10,
    rawTimeMs: 26300,
    penaltyMs: 0,
    finalTimeMs: 26300,
    accuracyPercent: 100,
    isCurrentUser: false,
    recordedAt: '2026-11-28T16:40:00Z',
    badge: 'World Record Pace',
  },
  {
    id: 'seed_10_2',
    playerName: 'Elena Rostova',
    category: 'humanities',
    length: 10,
    rawTimeMs: 28950,
    penaltyMs: 0,
    finalTimeMs: 28950,
    accuracyPercent: 100,
    isCurrentUser: false,
    recordedAt: '2026-11-29T12:10:00Z',
  },
];

export function buildSpeedrunDeck(
  category: SpeedrunCategory,
  length: SpeedrunLength
): ArcadeQuestion[] {
  const filtered = ARCADE_QUESTION_BANK.filter((q) => {
    if (q.tierLevel > 4) return false; // keep speedrun crisp & fair
    if (category === 'stem') {
      return q.arcadeSubject === 'Science' || q.arcadeSubject === 'Mathematics' || q.arcadeSubject === 'Computing';
    }
    if (category === 'humanities') {
      return q.arcadeSubject === 'History' || q.arcadeSubject === 'Literature' || q.arcadeSubject === 'Computing';
    }
    return true;
  });

  const shuffled = [...filtered].sort(() => Math.random() - 0.5).slice(0, length);
  return shuffled.map((q) => ({
    ...q,
    options: q.options ? shuffleOptions(q.options) : q.options,
  }));
}

export function createSpeedrunState(
  category: SpeedrunCategory,
  length: SpeedrunLength,
  nowMs: number = Date.now()
): SpeedrunRunState {
  const questions = buildSpeedrunDeck(category, length);
  return {
    phase: 'running',
    category,
    length,
    questions,
    currentIndex: 0,
    startedAtMs: nowMs,
    lastSplitAtMs: nowMs,
    finishedAtMs: null,
    rawElapsedMs: 0,
    penaltyMs: 0,
    correctCount: 0,
    splits: [],
  };
}

export function applySpeedrunAnswer(
  state: SpeedrunRunState,
  selectedOption: string,
  nowMs: number = Date.now()
): SpeedrunRunState {
  if (state.phase !== 'running') return state;
  const q = state.questions[state.currentIndex];
  if (!q) return state;

  const isCorrect = selectedOption === q.correct_answer;
  const responseMs = Math.max(80, Math.round(nowMs - state.lastSplitAtMs));
  const cumulativeMs = Math.max(responseMs, Math.round(nowMs - state.startedAtMs));
  const addedPenalty = isCorrect ? 0 : SPEEDRUN_MISTAKE_PENALTY_MS;
  const nextPenalty = state.penaltyMs + addedPenalty;
  const nextIndex = state.currentIndex + 1;
  const isFinished = nextIndex >= state.questions.length;

  const split: SpeedrunSplit = {
    questionIndex: state.currentIndex + 1,
    questionId: q.id,
    responseMs,
    cumulativeMs,
    isCorrect,
    penaltyMs: addedPenalty,
  };

  return {
    ...state,
    phase: isFinished ? 'finished' : 'running',
    currentIndex: nextIndex,
    lastSplitAtMs: nowMs,
    finishedAtMs: isFinished ? nowMs : null,
    rawElapsedMs: cumulativeMs,
    penaltyMs: nextPenalty,
    correctCount: state.correctCount + (isCorrect ? 1 : 0),
    splits: [...state.splits, split],
  };
}

export function formatSpeedrunMs(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const minutes = Math.floor(clamped / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const hundredths = Math.floor((clamped % 1000) / 10);
  const mm = minutes > 0 ? `${minutes}:` : '';
  const ss = minutes > 0 ? String(seconds).padStart(2, '0') : String(seconds);
  const hh = String(hundredths).padStart(2, '0');
  return `${mm}${ss}.${hh}s`;
}

export function loadSpeedrunLeaderboard(
  lengthFilter?: SpeedrunLength,
  categoryFilter?: SpeedrunCategory | 'all_tracks'
): SpeedrunLeaderboardEntry[] {
  const userRuns = safeReadJson<SpeedrunLeaderboardEntry[]>(SPEEDRUN_STORAGE_KEY, []);
  const combined = [...SEEDED_SPEEDRUN_ENTRIES, ...userRuns];
  return combined
    .filter((entry) => (lengthFilter ? entry.length === lengthFilter : true))
    .filter((entry) =>
      categoryFilter && categoryFilter !== 'all_tracks'
        ? entry.category === categoryFilter
        : true
    )
    .sort((a, b) => a.finalTimeMs - b.finalTimeMs || b.accuracyPercent - a.accuracyPercent);
}

export function recordSpeedrunEntry(
  state: SpeedrunRunState,
  playerName: string
): { entry: SpeedrunLeaderboardEntry; rank: number; isNewPersonalBest: boolean; board: SpeedrunLeaderboardEntry[] } {
  const finalTimeMs = state.rawElapsedMs + state.penaltyMs;
  const totalQ = Math.max(1, state.questions.length);
  const accuracyPercent = Math.round((state.correctCount / totalQ) * 100);

  const existingUserRuns = safeReadJson<SpeedrunLeaderboardEntry[]>(SPEEDRUN_STORAGE_KEY, []);
  const prevBestForDeck = existingUserRuns
    .filter((r) => r.length === state.length && r.category === state.category)
    .sort((a, b) => a.finalTimeMs - b.finalTimeMs)[0];

  const isNewPersonalBest = !prevBestForDeck || finalTimeMs < prevBestForDeck.finalTimeMs;

  const entry: SpeedrunLeaderboardEntry = {
    id: `sr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    playerName: playerName.trim() || 'You',
    category: state.category,
    length: state.length,
    rawTimeMs: state.rawElapsedMs,
    penaltyMs: state.penaltyMs,
    finalTimeMs,
    accuracyPercent,
    isCurrentUser: true,
    recordedAt: new Date().toISOString(),
    badge: isNewPersonalBest ? 'Personal Best' : undefined,
  };

  const nextUserRuns = [...existingUserRuns, entry].slice(-40);
  safeWriteJson(SPEEDRUN_STORAGE_KEY, nextUserRuns);

  const board = loadSpeedrunLeaderboard(state.length, state.category);
  const rank = Math.max(1, board.findIndex((item) => item.id === entry.id) + 1);
  return { entry, rank, isNewPersonalBest, board };
}

// ============================================================================
// 4. TREASURE HUNT MODE ENGINE
// ============================================================================
export type TreasureKeyTier = 'bronze' | 'silver' | 'gold';
export type MapNodeKind = 'gate' | 'key_shrine' | 'locked_chest' | 'boss_vault';

export interface TreasureArtifact {
  id: string;
  name: string;
  icon: string;
  rarity: 'Uncommon' | 'Rare' | 'Legendary';
  lore: string;
  bonusXp: number;
}

export interface TreasureMapNode {
  id: string;
  step: number;
  title: string;
  kind: MapNodeKind;
  requiredKey?: TreasureKeyTier;
  grantsKey?: TreasureKeyTier;
  treasure?: TreasureArtifact;
  subject: ArcadeSubject;
  description: string;
}

export interface TreasureHuntMap {
  id: string;
  title: string;
  subtitle: string;
  biomeEmoji: string;
  accentGradient: string;
  nodes: TreasureMapNode[];
}

export const TREASURE_HUNT_MAPS: TreasureHuntMap[] = [
  {
    id: 'celestial_observatory',
    title: 'Celestial Observatory',
    subtitle: 'Astronomy, Physics & Molecular Mysteries',
    biomeEmoji: '🔭',
    accentGradient: 'from-indigo-600 to-cyan-600',
    nodes: [
      {
        id: 'obs_1',
        step: 1,
        title: 'Starlight Entry Gate',
        kind: 'gate',
        subject: 'Science',
        description: 'Solve a foundational science riddle to cross the observatory bridge.',
      },
      {
        id: 'obs_2',
        step: 2,
        title: 'Bronze Astrolabe Shrine',
        kind: 'key_shrine',
        grantsKey: 'bronze',
        subject: 'Science',
        description: 'Unlock the shrine mechanism to forge a Bronze Key.',
      },
      {
        id: 'obs_3',
        step: 3,
        title: 'Prism Supply Chest',
        kind: 'locked_chest',
        requiredKey: 'bronze',
        treasure: {
          id: 'prism_lens',
          name: 'Newton’s Spectral Prism',
          icon: '🔮',
          rarity: 'Uncommon',
          lore: 'Refracted white light into seven distinct spectral wavelengths.',
          bonusXp: 50,
        },
        subject: 'Science',
        description: 'Requires Bronze Key. Claim the Spectral Prism treasure!',
      },
      {
        id: 'obs_4',
        step: 4,
        title: 'Silver Nebula Shrine',
        kind: 'key_shrine',
        grantsKey: 'silver',
        subject: 'Science',
        description: 'Answer correctly to synthesize a Silver Key.',
      },
      {
        id: 'obs_5',
        step: 5,
        title: 'Quantum Chamber Chest',
        kind: 'locked_chest',
        requiredKey: 'silver',
        treasure: {
          id: 'planck_compass',
          name: 'Planck Harmonic Compass',
          icon: '🧭',
          rarity: 'Rare',
          lore: 'Calibrated to subatomic energy quanta inside distant stars.',
          bonusXp: 85,
        },
        subject: 'Science',
        description: 'Requires Silver Key. Discover the Harmonic Compass!',
      },
      {
        id: 'obs_6',
        step: 6,
        title: 'Golden Horizon Shrine',
        kind: 'key_shrine',
        grantsKey: 'gold',
        subject: 'Science',
        description: 'Pass the upper-atmosphere challenge to unlock the Gold Key.',
      },
      {
        id: 'obs_7',
        step: 7,
        title: 'Grand Zenith Vault',
        kind: 'boss_vault',
        requiredKey: 'gold',
        treasure: {
          id: 'celestial_orrery',
          name: 'Grand Celestial Orrery',
          icon: '🌌',
          rarity: 'Legendary',
          lore: 'A clockwork model mapping every exoplanet in the observatory archives.',
          bonusXp: 150,
        },
        subject: 'Science',
        description: 'Requires Gold Key. Claim the Legendary Celestial Orrery!',
      },
    ],
  },
  {
    id: 'cipher_archipelago',
    title: 'Cipher Archipelago',
    subtitle: 'Algorithms, Equations & Cryptography Islands',
    biomeEmoji: '🏝️',
    accentGradient: 'from-emerald-600 to-teal-600',
    nodes: [
      {
        id: 'arch_1',
        step: 1,
        title: 'Binary Harbor Gate',
        kind: 'gate',
        subject: 'Computing',
        description: 'Cross the pier by decoding fundamental logic.',
      },
      {
        id: 'arch_2',
        step: 2,
        title: 'Bronze Abacus Shrine',
        kind: 'key_shrine',
        grantsKey: 'bronze',
        subject: 'Mathematics',
        description: 'Solve the equation lock to obtain a Bronze Key.',
      },
      {
        id: 'arch_3',
        step: 3,
        title: 'Sunken Matrix Chest',
        kind: 'locked_chest',
        requiredKey: 'bronze',
        treasure: {
          id: 'golden_abacus',
          name: 'Euler’s Brass Abacus',
          icon: '🧮',
          rarity: 'Uncommon',
          lore: 'Calculates prime chains across misty archipelago waters.',
          bonusXp: 55,
        },
        subject: 'Mathematics',
        description: 'Requires Bronze Key. Recover Euler’s Brass Abacus!',
      },
      {
        id: 'arch_4',
        step: 4,
        title: 'Silver Compiler Shrine',
        kind: 'key_shrine',
        grantsKey: 'silver',
        subject: 'Computing',
        description: 'Verify algorithmic complexity to earn a Silver Key.',
      },
      {
        id: 'arch_5',
        step: 5,
        title: 'Cryptographer’s Reef Chest',
        kind: 'locked_chest',
        requiredKey: 'silver',
        treasure: {
          id: 'enigma_medallion',
          name: 'Prime Cipher Medallion',
          icon: '🪙',
          rarity: 'Rare',
          lore: 'Engraved with semiprime locks guarding ancient sea routes.',
          bonusXp: 90,
        },
        subject: 'Computing',
        description: 'Requires Silver Key. Unlock the Prime Cipher Medallion!',
      },
      {
        id: 'arch_6',
        step: 6,
        title: 'Gold Determinant Shrine',
        kind: 'key_shrine',
        grantsKey: 'gold',
        subject: 'Mathematics',
        description: 'Crack a higher-tier math challenge to claim the Gold Key.',
      },
      {
        id: 'arch_7',
        step: 7,
        title: 'Turing Citadel Vault',
        kind: 'boss_vault',
        requiredKey: 'gold',
        treasure: {
          id: 'turing_crown',
          name: 'Universal Enigma Crown',
          icon: '👑',
          rarity: 'Legendary',
          lore: 'The crown jewel of the Cipher Archipelago’s brightest minds.',
          bonusXp: 160,
        },
        subject: 'Computing',
        description: 'Requires Gold Key. Open the final Vault!',
      },
    ],
  },
  {
    id: 'chronicle_ruins',
    title: 'Chronicle Ruins',
    subtitle: 'World History, Empires & Classic Literature',
    biomeEmoji: '🏛️',
    accentGradient: 'from-amber-600 to-orange-600',
    nodes: [
      {
        id: 'ruin_1',
        step: 1,
        title: 'Papyrus Courtyard Gate',
        kind: 'gate',
        subject: 'History',
        description: 'Read the inscription and unlock the ancient courtyard.',
      },
      {
        id: 'ruin_2',
        step: 2,
        title: 'Bronze Quill Shrine',
        kind: 'key_shrine',
        grantsKey: 'bronze',
        subject: 'Literature',
        description: 'Identify poetic craft to forge a Bronze Key.',
      },
      {
        id: 'ruin_3',
        step: 3,
        title: 'Alexandria Scroll Chest',
        kind: 'locked_chest',
        requiredKey: 'bronze',
        treasure: {
          id: 'silk_codex',
          name: 'Silk Road Folio',
          icon: '📜',
          rarity: 'Uncommon',
          lore: 'Preserves centuries of cross-continental scholarly correspondence.',
          bonusXp: 55,
        },
        subject: 'History',
        description: 'Requires Bronze Key. Claim the Silk Road Folio!',
      },
      {
        id: 'ruin_4',
        step: 4,
        title: 'Silver Treaty Shrine',
        kind: 'key_shrine',
        grantsKey: 'silver',
        subject: 'History',
        description: 'Navigate diplomatic history to unlock a Silver Key.',
      },
      {
        id: 'ruin_5',
        step: 5,
        title: 'Sonnet Gallery Chest',
        kind: 'locked_chest',
        requiredKey: 'silver',
        treasure: {
          id: 'bard_signet',
          name: 'The Bard’s Golden Quill',
          icon: '🪶',
          rarity: 'Rare',
          lore: 'Fabled pen of fourteen-line verses and timeless drama.',
          bonusXp: 90,
        },
        subject: 'Literature',
        description: 'Requires Silver Key. Discover the Golden Quill!',
      },
      {
        id: 'ruin_6',
        step: 6,
        title: 'Gold Sovereign Shrine',
        kind: 'key_shrine',
        grantsKey: 'gold',
        subject: 'History',
        description: 'Unlock the Gold Key by mastering world civilization history.',
      },
      {
        id: 'ruin_7',
        step: 7,
        title: 'Timbuktu Archive Vault',
        kind: 'boss_vault',
        requiredKey: 'gold',
        treasure: {
          id: 'archive_astrolabe',
          name: 'Sankore Grand Manuscript',
          icon: '🏺',
          rarity: 'Legendary',
          lore: 'A gilded volume celebrating human discovery across continents.',
          bonusXp: 165,
        },
        subject: 'Literature',
        description: 'Requires Gold Key. Claim the Legendary Manuscript!',
      },
    ],
  },
];

export interface TreasureHuntProgress {
  activeMapId: string;
  completedNodeIds: string[];
  unlockedTreasures: TreasureArtifact[];
  keys: Record<TreasureKeyTier, number>;
  coinsEarned: number;
}

const TREASURE_STORAGE_KEY = 'quizme_treasure_hunt_v1';

export function createInitialTreasureProgress(): TreasureHuntProgress {
  return {
    activeMapId: TREASURE_HUNT_MAPS[0].id,
    completedNodeIds: [],
    unlockedTreasures: [],
    keys: { bronze: 0, silver: 0, gold: 0 },
    coinsEarned: 0,
  };
}

export function loadTreasureHuntProgress(): TreasureHuntProgress {
  return safeReadJson<TreasureHuntProgress>(TREASURE_STORAGE_KEY, createInitialTreasureProgress());
}

export function saveTreasureHuntProgress(progress: TreasureHuntProgress): void {
  safeWriteJson(TREASURE_STORAGE_KEY, progress);
}

export function isTreasureNodeAccessible(
  map: TreasureHuntMap,
  nodeIndex: number,
  progress: TreasureHuntProgress
): { accessible: boolean; reason?: string } {
  const node = map.nodes[nodeIndex];
  if (!node) return { accessible: false, reason: 'Invalid node' };
  if (progress.completedNodeIds.includes(node.id)) {
    return { accessible: true };
  }
  if (nodeIndex > 0) {
    const prevNode = map.nodes[nodeIndex - 1];
    if (!progress.completedNodeIds.includes(prevNode.id)) {
      return {
        accessible: false,
        reason: `Complete "${prevNode.title}" first to reach this location.`,
      };
    }
  }
  if (node.requiredKey && progress.keys[node.requiredKey] <= 0) {
    return {
      accessible: false,
      reason: `Requires a ${node.requiredKey.toUpperCase()} Key!`,
    };
  }
  return { accessible: true };
}

export function pickTreasureQuestionForNode(
  node: TreasureMapNode,
  askedIds: number[] = []
): ArcadeQuestion {
  const askedSet = new Set(askedIds);
  const matching = ARCADE_QUESTION_BANK.filter(
    (q) => q.arcadeSubject === node.subject && !askedSet.has(q.id)
  );
  const fallbackSubject = ARCADE_QUESTION_BANK.filter((q) => q.arcadeSubject === node.subject);
  const pool =
    matching.length > 0
      ? matching
      : fallbackSubject.length > 0
      ? fallbackSubject
      : ARCADE_QUESTION_BANK;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return {
    ...picked,
    options: picked.options ? shuffleOptions(picked.options) : picked.options,
  };
}

export function resolveTreasureNodeAttempt(
  progress: TreasureHuntProgress,
  node: TreasureMapNode,
  isCorrect: boolean
): {
  nextProgress: TreasureHuntProgress;
  grantedKey: TreasureKeyTier | null;
  discoveredTreasure: TreasureArtifact | null;
  xpEarned: number;
  coinsGained: number;
} {
  if (!isCorrect) {
    return {
      nextProgress: progress,
      grantedKey: null,
      discoveredTreasure: null,
      xpEarned: 0,
      coinsGained: 0,
    };
  }

  const alreadyCompleted = progress.completedNodeIds.includes(node.id);
  const nextKeys = { ...progress.keys };
  if (!alreadyCompleted && node.requiredKey && nextKeys[node.requiredKey] > 0) {
    nextKeys[node.requiredKey] -= 1;
  }
  let grantedKey: TreasureKeyTier | null = null;
  if (!alreadyCompleted && node.grantsKey) {
    nextKeys[node.grantsKey] += 1;
    grantedKey = node.grantsKey;
  }

  let discoveredTreasure: TreasureArtifact | null = null;
  let nextTreasures = [...progress.unlockedTreasures];
  if (
    node.treasure &&
    !nextTreasures.some((t) => t.id === node.treasure?.id)
  ) {
    discoveredTreasure = node.treasure;
    nextTreasures.push(node.treasure);
  }

  const coinsGained = alreadyCompleted ? 10 : node.kind === 'boss_vault' ? 120 : 40;
  const xpEarned = alreadyCompleted ? 15 : 35 + (discoveredTreasure?.bonusXp ?? 0);

  const nextProgress: TreasureHuntProgress = {
    ...progress,
    completedNodeIds: alreadyCompleted
      ? progress.completedNodeIds
      : [...progress.completedNodeIds, node.id],
    unlockedTreasures: nextTreasures,
    keys: nextKeys,
    coinsEarned: progress.coinsEarned + coinsGained,
  };
  saveTreasureHuntProgress(nextProgress);

  return {
    nextProgress,
    grantedKey,
    discoveredTreasure,
    xpEarned,
    coinsGained,
  };
}

// ============================================================================
// 5. LAST STUDENT STANDING (ELIMINATION BATTLE ROYALE) ENGINE
// ============================================================================
export interface EliminationCompetitor {
  id: string;
  name: string;
  avatar: string;
  isHuman: boolean;
  seat?: 'p1' | 'p2';
  skillAccuracy: number; // 0.55 - 0.92 for AI classmates
  alive: boolean;
  eliminatedRound: number | null;
  correctCount: number;
  lastRoundCorrect: boolean | null;
  lastSelectedOption: string | null;
}

export interface EliminationRoundFeedItem {
  round: number;
  eliminatedNames: string[];
  survivingCount: number;
  suddenSaveTriggered: boolean;
  questionText: string;
  correctAnswer: string;
}

export interface LastStandingState {
  phase: 'setup' | 'playing' | 'round_result' | 'champion';
  round: number;
  competitors: EliminationCompetitor[];
  currentQuestion: ArcadeQuestion;
  askedIds: number[];
  humanAnswers: Record<string, string>; // competitorId -> selectedOption
  winner: EliminationCompetitor | null;
  history: EliminationRoundFeedItem[];
  lastRoundSummary: EliminationRoundFeedItem | null;
}

const AI_CLASSMATE_ROSTER: Array<{ name: string; avatar: string; skill: number }> = [
  { name: 'Adaeze', avatar: '🦊', skill: 0.84 },
  { name: 'Liam', avatar: '🦁', skill: 0.78 },
  { name: 'Priya', avatar: '🦉', skill: 0.86 },
  { name: 'Mateo', avatar: '🐼', skill: 0.72 },
  { name: 'Kenji', avatar: '🐉', skill: 0.81 },
  { name: 'Zara', avatar: '🦋', skill: 0.76 },
  { name: 'Kofi', avatar: '🦅', skill: 0.80 },
  { name: 'Sofia', avatar: '🐯', skill: 0.74 },
  { name: 'Noah', avatar: '🐺', skill: 0.69 },
  { name: 'Amara', avatar: '🦄', skill: 0.83 },
];

export function pickEliminationQuestion(round: number, askedIds: number[]): ArcadeQuestion {
  const targetTier = Math.min(5, Math.max(1, Math.ceil(round / 2))) as 1 | 2 | 3 | 4 | 5;
  const askedSet = new Set(askedIds);
  const matching = ARCADE_QUESTION_BANK.filter(
    (q) => q.tierLevel === targetTier && !askedSet.has(q.id)
  );
  const fallback = ARCADE_QUESTION_BANK.filter((q) => !askedSet.has(q.id));
  const pool =
    matching.length > 0 ? matching : fallback.length > 0 ? fallback : ARCADE_QUESTION_BANK;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return {
    ...picked,
    options: picked.options ? shuffleOptions(picked.options) : picked.options,
  };
}

export function createLastStandingMatch(options: {
  playerCount: number;
  humanCount: 1 | 2;
  p1Name?: string;
  p2Name?: string;
}): LastStandingState {
  const clampedTotal = Math.max(3, Math.min(12, options.playerCount));
  const competitors: EliminationCompetitor[] = [
    {
      id: 'human_p1',
      name: (options.p1Name || 'You').trim() || 'You',
      avatar: '🎓',
      isHuman: true,
      seat: 'p1',
      skillAccuracy: 1,
      alive: true,
      eliminatedRound: null,
      correctCount: 0,
      lastRoundCorrect: null,
      lastSelectedOption: null,
    },
  ];

  if (options.humanCount === 2) {
    competitors.push({
      id: 'human_p2',
      name: (options.p2Name || 'Player 2').trim() || 'Player 2',
      avatar: '⚡',
      isHuman: true,
      seat: 'p2',
      skillAccuracy: 1,
      alive: true,
      eliminatedRound: null,
      correctCount: 0,
      lastRoundCorrect: null,
      lastSelectedOption: null,
    });
  }

  const aiNeeded = Math.max(1, clampedTotal - competitors.length);
  for (let i = 0; i < aiNeeded; i++) {
    const template = AI_CLASSMATE_ROSTER[i % AI_CLASSMATE_ROSTER.length];
    competitors.push({
      id: `bot_${i + 1}`,
      name: template.name,
      avatar: template.avatar,
      isHuman: false,
      skillAccuracy: template.skill,
      alive: true,
      eliminatedRound: null,
      correctCount: 0,
      lastRoundCorrect: null,
      lastSelectedOption: null,
    });
  }

  const firstQ = pickEliminationQuestion(1, []);
  return {
    phase: 'playing',
    round: 1,
    competitors,
    currentQuestion: firstQ,
    askedIds: [firstQ.id],
    humanAnswers: {},
    winner: null,
    history: [],
    lastRoundSummary: null,
  };
}

export function evaluateLastStandingRound(
  state: LastStandingState,
  botAccuracyOverride?: (competitor: EliminationCompetitor) => boolean
): LastStandingState {
  if (state.phase !== 'playing') return state;
  const q = state.currentQuestion;
  const options = q.options ?? [q.correct_answer];
  const wrongOptions = options.filter((o) => o !== q.correct_answer);

  // Determine raw outcome for every currently alive competitor
  const outcomes = new Map<string, { isCorrect: boolean; selected: string }>();
  for (const c of state.competitors) {
    if (!c.alive) continue;
    if (c.isHuman) {
      const picked = state.humanAnswers[c.id] || '__TIMEOUT__';
      outcomes.set(c.id, {
        isCorrect: picked === q.correct_answer,
        selected: picked,
      });
    } else {
      // Bots slightly dip in accuracy as rounds get harder
      const difficultyDrop = (state.round - 1) * 0.04;
      const effectiveAcc = Math.max(0.32, c.skillAccuracy - difficultyDrop);
      const isBotRight = botAccuracyOverride
        ? botAccuracyOverride(c)
        : Math.random() < effectiveAcc;
      const picked = isBotRight
        ? q.correct_answer
        : wrongOptions[Math.floor(Math.random() * Math.max(1, wrongOptions.length))] || '—';
      outcomes.set(c.id, { isCorrect: isBotRight, selected: picked });
    }
  }

  const aliveCompetitors = state.competitors.filter((c) => c.alive);
  const survivorsIfEliminated = aliveCompetitors.filter(
    (c) => outcomes.get(c.id)?.isCorrect
  );

  // If EVERY surviving player missed this question, trigger Sudden Save tiebreaker so a single winner always emerges!
  const suddenSaveTriggered =
    aliveCompetitors.length >= 2 && survivorsIfEliminated.length === 0;

  const eliminatedNames: string[] = [];
  const updatedCompetitors = state.competitors.map((c) => {
    if (!c.alive) return c;
    const result = outcomes.get(c.id)!;
    const staysAlive = suddenSaveTriggered ? true : result.isCorrect;
    if (!staysAlive) {
      eliminatedNames.push(c.name);
    }
    return {
      ...c,
      alive: staysAlive,
      eliminatedRound: staysAlive ? null : state.round,
      correctCount: c.correctCount + (result.isCorrect ? 1 : 0),
      lastRoundCorrect: result.isCorrect,
      lastSelectedOption: result.selected,
    };
  });

  const remainingAlive = updatedCompetitors.filter((c) => c.alive);
  const champion = remainingAlive.length === 1 ? remainingAlive[0] : null;

  const summary: EliminationRoundFeedItem = {
    round: state.round,
    eliminatedNames,
    survivingCount: remainingAlive.length,
    suddenSaveTriggered,
    questionText: q.question,
    correctAnswer: q.correct_answer,
  };

  return {
    ...state,
    phase: champion ? 'champion' : 'round_result',
    competitors: updatedCompetitors,
    winner: champion,
    history: [summary, ...state.history],
    lastRoundSummary: summary,
  };
}

export function advanceLastStandingNextRound(state: LastStandingState): LastStandingState {
  if (state.phase !== 'round_result') return state;
  const nextRound = state.round + 1;
  const nextQ = pickEliminationQuestion(nextRound, state.askedIds);
  return {
    ...state,
    phase: 'playing',
    round: nextRound,
    currentQuestion: nextQ,
    askedIds: [...state.askedIds, nextQ.id],
    humanAnswers: {},
    lastRoundSummary: null,
  };
}
