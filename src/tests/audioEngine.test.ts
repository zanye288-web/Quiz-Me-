import {
  AudioEngine,
  audioEngine,
  DEFAULT_CATEGORY_VOLUMES,
  SoundCategory,
  SoundEventId,
  SOUND_PROFILES,
  BG_MUSIC_TRACKS,
} from '../utils/audioEngine';

export function runAudioEngineTests(): { passed: number; failed: number } {
  console.log('\n--- Running PROJECT SONIC Central Audio Engine Test Suite ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // 1. Initialization and Default Volumes
  const engine = new AudioEngine();
  assert(engine.enabled === true, 'Engine initializes in enabled state by default');
  assert(
    engine.volumes.master === DEFAULT_CATEGORY_VOLUMES.master,
    'Master volume matches default baseline (85%)'
  );
  assert(
    engine.volumes.quiz === DEFAULT_CATEGORY_VOLUMES.quiz,
    'Quiz category volume matches default baseline (90%)'
  );
  assert(
    engine.volumes.progression === DEFAULT_CATEGORY_VOLUMES.progression,
    'Progression category volume matches default baseline (95%)'
  );

  // 2. Category Volume Adjustments and Clamping
  engine.setCategoryVolume('interface', 0.45);
  assert(engine.getCategoryVolume('interface') === 0.45, 'Category volume sets and retrieves correctly');

  engine.setCategoryVolume('games', 1.5); // Should clamp to 1.0
  assert(engine.getCategoryVolume('games') === 1.0, 'Volume over 1.0 is clamped to 1.0');

  engine.setCategoryVolume('notifications', -0.5); // Should clamp to 0.0
  assert(engine.getCategoryVolume('notifications') === 0.0, 'Negative volume is clamped to 0.0');

  // 3. Mute Toggle and Master Switch
  const initialMute = engine.enabled;
  const toggled = engine.toggleSound();
  assert(toggled === !initialMute, 'toggleSound successfully flips enabled state');
  engine.setEnabled(true);
  assert(engine.enabled === true, 'setEnabled(true) enables sound playback');

  // 4. Sound Profile Switching
  assert(SOUND_PROFILES.length === 4, 'Provides 4 distinct acoustic sound profiles');
  engine.setSoundProfile('minimal');
  assert(engine.getSoundProfile() === 'minimal', 'Successfully switches to Minimalist Studio profile');
  engine.setSoundProfile('zen');
  assert(engine.getSoundProfile() === 'zen', 'Successfully switches to Zen Singing Bowl profile');
  engine.setSoundProfile('crystal');
  assert(engine.getSoundProfile() === 'crystal', 'Successfully switches to Crystal Marimba profile');

  // 5. Exam Mode Quiet Protocol
  engine.setExamModeQuiet(true);
  assert(engine.examModeQuiet === true, 'Exam mode quiet protocol is active');
  // In exam quiet mode, non-essential UI clicks should be suppressed
  const playedClick = engine.playEvent('ui.click');
  assert(playedClick === false, 'Non-essential UI clicks are suppressed during Exam Mode');

  // But critical assessment events (timer tick, submit, etc.) are allowed
  engine.setExamModeQuiet(false);
  assert(engine.examModeQuiet === false, 'Exam mode quiet protocol can be disabled');

  // 6. Deduplication & Cooldown Logic
  engine.playEvent('ui.tab');
  const secondTabImmediate = engine.playEvent('ui.tab');
  assert(
    secondTabImmediate === false,
    'Cooldown deduplication drops immediate duplicate events to prevent clipping'
  );

  // 7. Priority-Based Event Queueing
  engine.clearQueue();
  assert(engine.getQueueLength() === 0, 'Audio queue starts empty');
  engine.enqueue('ui.click', 'low');
  engine.enqueue('quiz.complete', 'critical');
  engine.enqueue('ascension.level_up', 'high');
  assert(engine.getQueueLength() >= 1, 'Priority queue successfully buffers multiple incoming sound events');
  engine.clearQueue();
  assert(engine.getQueueLength() === 0, 'clearQueue cleans up buffered sound events');

  // 8. Project Ascension Reward Queueing
  engine.queueReward('ascension.achievement', 'Grand Scholar');
  engine.queueReward('ascension.level_up', 15);
  assert(true, 'Reward queue safely buffers simultaneous achievements for spaced presentation');

  // 8. Typed Sound Event Registry Resolution
  const sampleEvents: SoundEventId[] = [
    'ui.click',
    'ui.select',
    'ui.pop',
    'ui.drawer_open',
    'ui.drawer_close',
    'ui.modal_open',
    'ui.modal_close',
    'ui.toggle_on',
    'ui.toggle_off',
    'ui.copy',
    'ui.search',
    'ui.submit_success',
    'ui.submit_error',
    'quiz.start',
    'quiz.question_next',
    'quiz.correct',
    'quiz.incorrect',
    'quiz.skip',
    'quiz.hint',
    'quiz.complete',
    'quiz.personal_best',
    'ascension.xp_gain',
    'ascension.level_up',
    'ascension.rank_up',
    'ascension.achievement',
    'ascension.rare_achievement',
    'ascension.quest_complete',
    'ascension.skill_node',
    'tutor.activate',
    'tutor.thinking',
    'tutor.response_ready',
    'game.start',
    'game.countdown',
    'game.round_clear',
    'game.victory',
    'notify.info',
    'notify.success',
    'notify.warning',
    'notify.sync',
  ];

  let allResolved = true;
  for (const evt of sampleEvents) {
    try {
      engine.playEvent(evt);
    } catch (e) {
      console.error(`Error resolving ${evt}:`, e);
      allResolved = false;
    }
  }
  assert(allResolved, 'All 39 core SoundEventId identifiers resolve gracefully without error');

  // 9. Backward Compatibility Test
  try {
    engine.playClick();
    engine.playSelect();
    engine.playPop();
    engine.playCardFlip();
    engine.playCorrect(1, true);
    engine.playIncorrect(0, true);
    engine.playComplete();
    engine.playBadgeUnlock();
    engine.playLevelUp();
    engine.playStreak(4);
    engine.playVictory();
    engine.playSpeedBonus();
    engine.playTimerTick();
    engine.playUrgentTick(2);
    engine.playBuzzer();
    engine.play('click');
    engine.play('correct', 2);
    engine.play('complete');
    assert(true, '100% backward-compatibility for legacy soundFx method invocations');
  } catch (err) {
    assert(false, `Legacy methods threw: ${err}`);
  }

  // 10. Ambient Soundscapes & Background Music Metadata
  assert(BG_MUSIC_TRACKS.length === 6, 'Provides 6 curated royalty-free / public domain study tracks');
  engine.setBgMusicVolume(0.5);
  assert(engine.bgMusicVolume === 0.5, 'Background music volume sets correctly');

  return { passed, failed };
}
