import {
  ARCADE_QUESTION_BANK,
  getArcadeQuestionsBySubject,
  getArcadeQuestionsByTier,
} from '../utils/arcadeQuestionBank';
import {
  advanceLastStandingNextRound,
  applyBossBattleAnswer,
  applyEndlessAnswer,
  applySpeedrunAnswer,
  createBossBattleState,
  createEndlessRun,
  createInitialTreasureProgress,
  createLastStandingMatch,
  createSpeedrunState,
  EDUCATIONAL_BOSSES,
  evaluateLastStandingRound,
  formatSpeedrunMs,
  getEndlessTierForFloor,
  isTreasureNodeAccessible,
  loadSpeedrunLeaderboard,
  resolveTreasureNodeAttempt,
  SPEEDRUN_MISTAKE_PENALTY_MS,
  TREASURE_HUNT_MAPS,
  useBossBattlePotion,
} from '../utils/arcadeModesEngine';

export function runArcadeFiveModesTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, message: string) => {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`  [FAIL] ${message}`);
    }
  };

  console.log('\nRunning Arcade Five Modes Engine Tests...');

  // 0. Question Bank tier & subject coverage
  assert(ARCADE_QUESTION_BANK.length >= 50, 'Arcade question bank has >= 50 multi-tier questions');
  assert(getArcadeQuestionsByTier(1).length >= 8, 'Tier 1 Beginner questions populated');
  assert(getArcadeQuestionsByTier(5).length >= 8, 'Tier 5 Expert questions populated');
  assert(getArcadeQuestionsBySubject('Science').length >= 8, 'Science subject questions populated');
  assert(getArcadeQuestionsBySubject('Mathematics').length >= 8, 'Mathematics subject questions populated');

  // 1. Endless Mode tests: escalating tiers + sudden death 1-mistake end + golden shield save
  assert(getEndlessTierForFloor(1).tier === 'Beginner', 'Floor 1 starts at Beginner tier');
  assert(getEndlessTierForFloor(4).tier === 'Easy', 'Floor 4 escalates to Easy tier');
  assert(getEndlessTierForFloor(8).tier === 'Intermediate', 'Floor 8 escalates to Intermediate tier');
  assert(getEndlessTierForFloor(12).tier === 'Advanced', 'Floor 12 escalates to Advanced tier');
  assert(getEndlessTierForFloor(16).tier === 'Expert', 'Floor 16+ reaches Expert tier');

  let endless = createEndlessRun(true, 'All');
  assert(endless.phase === 'playing' && endless.floor === 1, 'Endless starts on Floor 1 in playing phase');

  // Climb 4 floors accurately
  for (let i = 0; i < 4; i++) {
    const q = endless.currentQuestion!;
    const res = applyEndlessAnswer(endless, q.correct_answer, false, 'All');
    endless = res.nextState;
    assert(!res.consumedGoldenShield, `Correct answer on floor ${i + 1} does not consume shield`);
  }
  assert(endless.floor === 5, '4 correct answers advance Endless run to Floor 5');
  assert(endless.streak === 4, '4 consecutive right answers build streak=4');
  assert(endless.currentTier === 'Easy', 'Floor 5 escalates Endless difficulty to Easy');
  assert(endless.score > 0, 'Endless awards positive scaled score');

  // Golden shield blocks a mistake once
  const wrongOpt =
    endless.currentQuestion!.options!.find((o) => o !== endless.currentQuestion!.correct_answer) || 'WRONG';
  const shieldRes = applyEndlessAnswer(endless, wrongOpt, true, 'All');
  assert(shieldRes.consumedGoldenShield === true, 'Golden shield blocks one Endless mistake');
  assert(shieldRes.nextState.phase === 'playing', 'Endless run stays active when saved by Golden Shield');
  assert(shieldRes.nextState.streak === 0, 'Streak resets after mistake');

  // Sudden death ends run on mistake without shield
  const wrongOpt2 =
    shieldRes.nextState.currentQuestion!.options!.find(
      (o) => o !== shieldRes.nextState.currentQuestion!.correct_answer
    ) || 'WRONG';
  const deathRes = applyEndlessAnswer(shieldRes.nextState, wrongOpt2, false, 'All');
  assert(deathRes.nextState.phase === 'gameover', 'One unshielded mistake ends Sudden Death Endless run');
  assert(deathRes.nextState.lastOutcome?.endedRun === true, 'Endless outcome records endedRun=true');

  // 2. Boss Battle tests: player damage, boss counterattack, tonic heal, win & lose states
  const boss = EDUCATIONAL_BOSSES[0];
  let battle = createBossBattleState(boss);
  assert(battle.bossHp === boss.maxHp && battle.playerHp === 100, 'Boss battle initializes full HP bars');

  const firstBossWrong =
    battle.currentQuestion.options!.find((o) => o !== battle.currentQuestion.correct_answer) || 'WRONG';
  battle = applyBossBattleAnswer(battle, firstBossWrong, false).nextState;
  assert(battle.playerHp === 100 - boss.attackPower, 'Wrong answer lets boss counterattack player HP');
  assert(battle.combo === 0, 'Wrong answer resets player combo');

  const hpAfterHit = battle.playerHp;
  battle = useBossBattlePotion(battle);
  assert(battle.playerHp > hpAfterHit, 'Scholar Tonic heals player HP');
  assert(battle.isGuarding === true, 'Scholar Tonic activates Guard mitigation');
  assert(battle.potionsRemaining === 1, 'Scholar Tonic decrements remaining count');

  // Answer correctly repeatedly until boss HP reaches 0
  let safety = 0;
  while (battle.status === 'active' && safety < 15) {
    battle = applyBossBattleAnswer(battle, battle.currentQuestion.correct_answer, false).nextState;
    safety++;
  }
  assert(battle.status === 'won' && battle.bossHp === 0, 'Correct answers defeat Boss cleanly');

  // 3. Speedrun Mode & Leaderboard tests
  const t0 = 10_000;
  let speedrun = createSpeedrunState('all', 5, t0);
  assert(speedrun.phase === 'running' && speedrun.questions.length === 5, 'Speedrun builds 5-question sprint');

  // Answer 4 right (+0 penalty), 1 wrong (+3000ms penalty)
  for (let i = 0; i < 5; i++) {
    const q = speedrun.questions[speedrun.currentIndex];
    const opt = i === 2 ? q.options!.find((o) => o !== q.correct_answer)! : q.correct_answer;
    speedrun = applySpeedrunAnswer(speedrun, opt, t0 + (i + 1) * 1500);
  }
  assert(speedrun.phase === 'finished', 'Speedrun transitions to finished after all 5 questions');
  assert(speedrun.correctCount === 4, 'Speedrun tracks 4/5 accurate answers');
  assert(speedrun.rawElapsedMs === 7500, 'Speedrun records exact raw elapsed ms');
  assert(speedrun.penaltyMs === SPEEDRUN_MISTAKE_PENALTY_MS, 'Speedrun applies 3000ms penalty for 1 miss');
  assert(formatSpeedrunMs(11420) === '11.42s', 'Speedrun formatter renders hundredths accurately');

  const board5 = loadSpeedrunLeaderboard(5, 'all_tracks');
  assert(board5.length >= 3, 'Speedrun leaderboard includes seeded scholar times');
  assert(board5[0].finalTimeMs <= board5[1].finalTimeMs, 'Speedrun leaderboard sorts fastest final time first');

  // 4. Treasure Hunt Mode tests: sequential map gates, key forging, chest unlocking, treasure discovery
  const map = TREASURE_HUNT_MAPS[0];
  let hunt = createInitialTreasureProgress();
  assert(isTreasureNodeAccessible(map, 0, hunt).accessible === true, 'First node on map is accessible');
  assert(isTreasureNodeAccessible(map, 1, hunt).accessible === false, 'Second node locked until Gate 1 cleared');
  assert(isTreasureNodeAccessible(map, 2, hunt).accessible === false, 'Locked chest blocked until Bronze Key earned');

  // Clear Node 1 (Gate)
  hunt = resolveTreasureNodeAttempt(hunt, map.nodes[0], true).nextProgress;
  assert(hunt.completedNodeIds.includes(map.nodes[0].id), 'Gate node recorded as completed');
  assert(isTreasureNodeAccessible(map, 1, hunt).accessible === true, 'Key Shrine becomes accessible after Gate');

  // Clear Node 2 (Bronze Key Shrine)
  const keyRes = resolveTreasureNodeAttempt(hunt, map.nodes[1], true);
  hunt = keyRes.nextProgress;
  assert(keyRes.grantedKey === 'bronze', 'Key Shrine grants Bronze Key');
  assert(hunt.keys.bronze === 1, 'Bronze key added to inventory');
  assert(isTreasureNodeAccessible(map, 2, hunt).accessible === true, 'Locked chest unlocks once Bronze Key owned');

  // Clear Node 3 (Locked Chest)
  const chestRes = resolveTreasureNodeAttempt(hunt, map.nodes[2], true);
  hunt = chestRes.nextProgress;
  assert(chestRes.discoveredTreasure !== null, 'Opening locked chest discovers educational artifact');
  assert(hunt.keys.bronze === 0, 'Consumes Bronze Key when unlocking Bronze Chest');
  assert(hunt.unlockedTreasures.length === 1, 'Treasure added to player Artifact Codex');

  // 5. Last Student Standing tests: multi-player elimination until 1 survivor remains
  let royale = createLastStandingMatch({
    playerCount: 6,
    humanCount: 1,
    p1Name: 'Tester',
  });
  assert(royale.competitors.length === 6, 'Last Student Standing initializes 6 competitors');
  assert(royale.competitors.filter((c) => c.alive).length === 6, 'All 6 students start alive');

  // Human answers right; all bots miss on Round 1 -> Human immediately becomes sole survivor!
  royale = {
    ...royale,
    humanAnswers: { human_p1: royale.currentQuestion.correct_answer },
  };
  const winRoyale = evaluateLastStandingRound(royale, () => false);
  assert(winRoyale.phase === 'champion', 'Match crowns champion when 1 student remains');
  assert(winRoyale.winner?.id === 'human_p1', 'Sole surviving human crowned Last Student Standing');
  assert(winRoyale.lastRoundSummary?.eliminatedNames.length === 5, 'All 5 wrong bots eliminated in Round 1');

  // Sudden-Save tiebreaker: if ALL surviving students miss simultaneously, everyone stays alive for next round!
  let tieMatch = createLastStandingMatch({ playerCount: 4, humanCount: 1, p1Name: 'Tester' });
  const wrongTieOpt =
    tieMatch.currentQuestion.options!.find((o) => o !== tieMatch.currentQuestion.correct_answer)!;
  tieMatch = {
    ...tieMatch,
    humanAnswers: { human_p1: wrongTieOpt },
  };
  const afterAllMiss = evaluateLastStandingRound(tieMatch, () => false);
  assert(afterAllMiss.phase === 'round_result', 'All-miss triggers Sudden Save instead of eliminating everyone');
  assert(afterAllMiss.lastRoundSummary?.suddenSaveTriggered === true, 'suddenSaveTriggered flag set');
  assert(afterAllMiss.competitors.filter((c) => c.alive).length === 4, 'All 4 survivors advance on Sudden Save');

  const round2 = advanceLastStandingNextRound(afterAllMiss);
  assert(round2.phase === 'playing' && round2.round === 2, 'Advances cleanly to Round 2');

  console.log(`Arcade Five Modes Tests: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}
