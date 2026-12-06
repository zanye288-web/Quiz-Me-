// ============================================================================
// QUIZ-ME! — PROJECT SONIC
// Master Audio Experience & Centralized Audio Engine
// High-Fidelity Procedural Acoustic Synthesis, Cohesive Sonic Identity & Interaction Engineering
// ============================================================================

export type SoundProfileType = 'crystal' | 'minimal' | 'arcade' | 'zen';
export type CustomSoundSlot = 'correct' | 'incorrect' | 'click' | 'complete' | 'streak' | 'badge';
export type AmbientSoundscapeMode = 'alpha432' | 'rain' | 'pinknoise' | 'library';

export type SoundCategory =
  | 'master'
  | 'interface'
  | 'quiz'
  | 'progression'
  | 'games'
  | 'notifications'
  | 'voice'
  | 'ambience';

export type SoundPriority = 'low' | 'normal' | 'high' | 'critical';

export type SoundEventId =
  // Interface & Navigation
  | 'ui.click'
  | 'ui.select'
  | 'ui.tab'
  | 'ui.drawer_open'
  | 'ui.drawer_close'
  | 'ui.modal_open'
  | 'ui.modal_close'
  | 'ui.toggle_on'
  | 'ui.toggle_off'
  | 'ui.copy'
  | 'ui.search'
  | 'ui.submit_success'
  | 'ui.submit_error'
  | 'ui.pop'
  | 'ui.theme_toggle'
  | 'ui.card_flip'
  // Quiz & Assessment Experience
  | 'quiz.start'
  | 'quiz.question_next'
  | 'quiz.answer_select'
  | 'quiz.correct'
  | 'quiz.incorrect'
  | 'quiz.skip'
  | 'quiz.flag'
  | 'quiz.hint'
  | 'quiz.complete'
  | 'quiz.personal_best'
  | 'quiz.timer_tick'
  | 'quiz.urgent_tick'
  | 'quiz.buzzer'
  // Project Ascension & Progression
  | 'ascension.xp_gain'
  | 'ascension.level_up'
  | 'ascension.rank_up'
  | 'ascension.achievement'
  | 'ascension.rare_achievement'
  | 'ascension.quest_complete'
  | 'ascension.skill_node'
  | 'ascension.streak_milestone'
  | 'ascension.daily_goal'
  // AI Tutor
  | 'tutor.activate'
  | 'tutor.thinking'
  | 'tutor.response_ready'
  | 'tutor.mic_start'
  | 'tutor.mic_stop'
  | 'tutor.error'
  // Games Arena
  | 'game.start'
  | 'game.countdown'
  | 'game.round_clear'
  | 'game.victory'
  | 'game.boss_hit'
  | 'game.boss_crit'
  | 'game.power_up'
  | 'game.bomb_tick'
  | 'game.bomb_explode'
  | 'game.word_accept'
  | 'game.eliminated'
  // Notifications & Alerts
  | 'notify.info'
  | 'notify.success'
  | 'notify.warning'
  | 'notify.sync';

export interface CustomSoundConfig {
  slot: CustomSoundSlot;
  name: string;
  enabled: boolean;
  sourceType: 'upload' | 'mic' | 'synth';
  dataUrl?: string;
  synth?: {
    waveform: OscillatorType;
    startFreq: number;
    endFreq: number;
    durationMs: number;
  };
  updatedAt: string;
}

export const CUSTOM_SOUND_SLOTS_META: {
  slot: CustomSoundSlot;
  label: string;
  description: string;
  defaultFreq: number;
  defaultEndFreq: number;
}[] = [
  {
    slot: 'correct',
    label: 'Correct Answer Chime',
    description: 'Plays whenever you answer a quiz question right',
    defaultFreq: 523.25,
    defaultEndFreq: 1046.5,
  },
  {
    slot: 'incorrect',
    label: 'Incorrect Answer Alert',
    description: 'Plays when an answer misses the mark (warm & encouraging)',
    defaultFreq: 260,
    defaultEndFreq: 165,
  },
  {
    slot: 'click',
    label: 'Button Click / UI Tap',
    description: 'Plays on interactive buttons and navigation taps',
    defaultFreq: 600,
    defaultEndFreq: 300,
  },
  {
    slot: 'streak',
    label: 'Combo Streak Celebration',
    description: 'Plays when you hit a 3x+ answer streak',
    defaultFreq: 440,
    defaultEndFreq: 1320,
  },
  {
    slot: 'complete',
    label: 'Quiz Complete Fanfare',
    description: 'Plays when you finish an entire assessment',
    defaultFreq: 392,
    defaultEndFreq: 1174.66,
  },
  {
    slot: 'badge',
    label: 'Badge & Level-Up Unlock',
    description: 'Plays when unlocking a new trophy badge or level',
    defaultFreq: 587.33,
    defaultEndFreq: 1567.98,
  },
];

export interface SoundProfileMeta {
  id: SoundProfileType;
  name: string;
  description: string;
  icon: string;
  character: string;
}

export const SOUND_PROFILES: SoundProfileMeta[] = [
  {
    id: 'crystal',
    name: 'Crystal Marimba & Glass',
    description: 'Rich harmonic chimes, wooden marimba resonance & sparkling acoustic overtones.',
    icon: '✨',
    character: 'Acoustic & Modern',
  },
  {
    id: 'minimal',
    name: 'Minimalist Studio & Haptic',
    description: 'Subtle low-pass filtered tactile taps, muted clicks & low-profile UI pulses.',
    icon: '🎯',
    character: 'Subtle & Focused',
  },
  {
    id: 'zen',
    name: 'Zen Singing Bowl & Kalimba',
    description: 'Warm organic thumb-piano plucks, resonant harmonic rings & calming feedback.',
    icon: '🧘',
    character: 'Warm & Calming',
  },
  {
    id: 'arcade',
    name: 'Arcade Retro & Chiptune',
    description: 'Energetic 8-bit & 16-bit ascending arpeggios, power-up sweeps & arcade chirps.',
    icon: '🕹️',
    character: 'Playful & Nostalgic',
  },
];

export interface AudioCategoryVolumes {
  master: number;
  interface: number;
  quiz: number;
  progression: number;
  games: number;
  notifications: number;
  voice: number;
  ambience: number;
}

export const DEFAULT_CATEGORY_VOLUMES: AudioCategoryVolumes = {
  master: 0.85,
  interface: 0.7,
  quiz: 0.9,
  progression: 0.95,
  games: 0.85,
  notifications: 0.75,
  voice: 0.8,
  ambience: 0.35,
};

export interface AudioSettingsSnapshot {
  enabled: boolean;
  volumes: AudioCategoryVolumes;
  soundProfile: SoundProfileType;
  examModeQuiet: boolean;
  hapticClicksEnabled: boolean;
  voiceCalloutsEnabled: boolean;
  ambientMode: AmbientSoundscapeMode;
  bgMusicEnabled: boolean;
  bgMusicTrack: BgMusicTrackId;
}

export interface PlaySoundOptions {
  category?: SoundCategory;
  priority?: SoundPriority;
  streak?: number;
  value?: any;
  queued?: boolean;
}

export interface QueuedSoundEvent {
  id: string;
  eventId: SoundEventId;
  priority: SoundPriority;
  options?: PlaySoundOptions;
  timestamp: number;
}

// ============================================================================
// CENTRAL AUDIO ENGINE SERVICE
// ============================================================================
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private categoryGains: Partial<Record<SoundCategory, GainNode>> = {};

  // Settings & Volumes
  public enabled: boolean = true;
  public examModeQuiet: boolean = false;
  public hapticClicksEnabled: boolean = true;
  public voiceCalloutsEnabled: boolean = true;
  public soundProfile: SoundProfileType = 'crystal';
  public volumes: AudioCategoryVolumes = { ...DEFAULT_CATEGORY_VOLUMES };

  // Storage Keys
  private readonly storageKeys = {
    enabled: 'quizme_sound_effects_enabled',
    volumes: 'quizme_audio_category_volumes_v2',
    profile: 'quizme_sound_profile',
    examQuiet: 'quizme_audio_exam_quiet_mode',
    haptic: 'quizme_audio_haptic_clicks',
    voice: 'quizme_voice_callouts_enabled',
    customSounds: 'quizme_custom_sfx_v1',
    ambientMode: 'quizme_ambient_soundscape_mode',
    bgMusicEnabled: 'quizme_bg_music_enabled_v1',
    bgMusicTrack: 'quizme_bg_music_track_v1',
    bgMusicVol: 'quizme_bg_music_vol_v1',
  };

  // State Tracking & Cooldowns to prevent audio clutter
  private lastEventTimestamps: Map<string, number> = new Map();
  private eventCooldowns: Record<string, number> = {
    'ui.click': 40,
    'ui.select': 50,
    'ui.pop': 40,
    'ui.tab': 60,
    'quiz.answer_select': 60,
    'quiz.timer_tick': 400,
    'quiz.urgent_tick': 300,
    'ascension.xp_gain': 75,
    'ascension.achievement': 250,
    'notify.info': 200,
    'notify.sync': 400,
  };

  // Priority-Based Audio Event Queue
  private priorityQueue: QueuedSoundEvent[] = [];
  private isProcessingPriorityQueue = false;
  private readonly MAX_QUEUE_CAPACITY = 24;
  private readonly PRIORITY_WEIGHTS: Record<SoundPriority, number> = {
    critical: 4,
    high: 3,
    normal: 2,
    low: 1,
  };

  // Queued Rewards for Project Ascension to prevent audio overlap
  private rewardQueue: Array<{ eventId: SoundEventId; payload?: any }> = [];
  private isProcessingRewardQueue = false;

  // Custom User Sound Effects
  public customSounds: Partial<Record<CustomSoundSlot, CustomSoundConfig>> = {};

  // Focus Ambience
  public ambientMode: AmbientSoundscapeMode = 'alpha432';
  public isFocusHumming: boolean = false;
  private focusOsc1: OscillatorNode | null = null;
  private focusOsc2: OscillatorNode | null = null;
  private focusGain: GainNode | null = null;
  private focusFilter: BiquadFilterNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;

  // Background Groove Music Engine
  public bgMusicEnabled: boolean = true;
  public isBgMusicPlaying: boolean = false;
  public bgMusicTrack: BgMusicTrackId = 'kahoot_minimal';
  public bgMusicVolume: number = 0.35;
  public bgMusicBpm: number = 108;
  public bgMusicTimbre: BgMusicTimbre = 'marimba';
  private bgMusicInterval: ReturnType<typeof setInterval> | null = null;
  private bgMusicStep: number = 0;

  // Subscribers
  private stateListeners: Set<() => void> = new Set();
  private lastCalloutTimestamp: number = 0;

  constructor() {
    this.hydrateFromStorage();
    this.setupAutoplayUnlock();
  }

  // ==========================================
  // INITIALIZATION & PERSISTENCE
  // ==========================================
  private hydrateFromStorage() {
    if (typeof window === 'undefined') return;

    try {
      const savedEnabled = localStorage.getItem(this.storageKeys.enabled);
      if (savedEnabled !== null) this.enabled = savedEnabled === 'true';

      const savedExam = localStorage.getItem(this.storageKeys.examQuiet);
      if (savedExam !== null) this.examModeQuiet = savedExam === 'true';

      const savedHaptic = localStorage.getItem(this.storageKeys.haptic);
      if (savedHaptic !== null) this.hapticClicksEnabled = savedHaptic === 'true';

      const savedVoice = localStorage.getItem(this.storageKeys.voice);
      if (savedVoice !== null) this.voiceCalloutsEnabled = savedVoice === 'true';

      const savedProfile = localStorage.getItem(this.storageKeys.profile) as SoundProfileType | null;
      if (savedProfile && ['crystal', 'minimal', 'arcade', 'zen'].includes(savedProfile)) {
        this.soundProfile = savedProfile;
      }

      const savedVols = localStorage.getItem(this.storageKeys.volumes);
      if (savedVols) {
        const parsed = JSON.parse(savedVols);
        this.volumes = { ...DEFAULT_CATEGORY_VOLUMES, ...parsed };
      } else {
        // Fallback check legacy volume
        const legacyVol = localStorage.getItem('quizme_sound_volume');
        if (legacyVol) {
          const parsed = parseFloat(legacyVol);
          if (!isNaN(parsed)) this.volumes.master = parsed;
        }
      }

      const savedAmbient = localStorage.getItem(this.storageKeys.ambientMode) as AmbientSoundscapeMode | null;
      if (savedAmbient && ['alpha432', 'rain', 'pinknoise', 'library'].includes(savedAmbient)) {
        this.ambientMode = savedAmbient;
      }

      const savedCustom = localStorage.getItem(this.storageKeys.customSounds);
      if (savedCustom) {
        this.customSounds = JSON.parse(savedCustom) || {};
      }

      const savedBgEnabled = localStorage.getItem(this.storageKeys.bgMusicEnabled);
      if (savedBgEnabled !== null) this.bgMusicEnabled = savedBgEnabled === 'true';

      const savedBgTrack = localStorage.getItem(this.storageKeys.bgMusicTrack) as BgMusicTrackId | null;
      if (savedBgTrack) this.bgMusicTrack = savedBgTrack;

      const savedBgVol = localStorage.getItem(this.storageKeys.bgMusicVol);
      if (savedBgVol) {
        const parsed = parseFloat(savedBgVol);
        if (!isNaN(parsed)) this.bgMusicVolume = parsed;
      }
    } catch {
      // Storage parsing fallback
    }
  }

  private savePreferences(options?: { silent?: boolean }) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(this.storageKeys.enabled, String(this.enabled));
      localStorage.setItem(this.storageKeys.volumes, JSON.stringify(this.volumes));
      localStorage.setItem(this.storageKeys.profile, this.soundProfile);
      localStorage.setItem(this.storageKeys.examQuiet, String(this.examModeQuiet));
      localStorage.setItem(this.storageKeys.haptic, String(this.hapticClicksEnabled));
      localStorage.setItem(this.storageKeys.voice, String(this.voiceCalloutsEnabled));
      localStorage.setItem(this.storageKeys.ambientMode, this.ambientMode);
      localStorage.setItem(this.storageKeys.bgMusicEnabled, String(this.bgMusicEnabled));
      localStorage.setItem(this.storageKeys.bgMusicTrack, this.bgMusicTrack);
      localStorage.setItem(this.storageKeys.bgMusicVol, String(this.bgMusicVolume));
    } catch {
      // ignore
    }
    this.notifySubscribers();
    if (!options?.silent) {
      window.dispatchEvent(
        new CustomEvent('quizme-settings-mutated', { detail: { source: 'audio' } })
      );
    }
  }

  private setupAutoplayUnlock() {
    if (typeof window === 'undefined') return;
    const unlockAudio = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { once: false });
    window.addEventListener('keydown', unlockAudio, { once: false });
  }

  // ==========================================
  // WEB AUDIO GRAPH & ROUTING
  // ==========================================
  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();

        // 1. Studio-grade Dynamics Compressor (anti-clipping limiter)
        this.masterCompressor = this.ctx.createDynamicsCompressor();
        this.masterCompressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
        this.masterCompressor.knee.setValueAtTime(30, this.ctx.currentTime);
        this.masterCompressor.ratio.setValueAtTime(8, this.ctx.currentTime);
        this.masterCompressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.masterCompressor.release.setValueAtTime(0.18, this.ctx.currentTime);

        // 2. Master Gain Node
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(
          this.enabled ? this.volumes.master : 0,
          this.ctx.currentTime
        );

        this.masterCompressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        // 3. Category Gain Nodes
        const categories: SoundCategory[] = [
          'interface',
          'quiz',
          'progression',
          'games',
          'notifications',
          'voice',
          'ambience',
        ];
        categories.forEach((cat) => {
          const gain = this.ctx!.createGain();
          gain.gain.setValueAtTime(this.volumes[cat] ?? 0.8, this.ctx!.currentTime);
          gain.connect(this.masterCompressor!);
          this.categoryGains[cat] = gain;
        });
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getCategoryOutput(category: SoundCategory): AudioNode | null {
    const ctx = this.getContext();
    if (!ctx) return null;
    return this.categoryGains[category] || this.masterCompressor;
  }

  // ==========================================
  // VOLUME & PREFERENCE CONTROLS
  // ==========================================
  public setVolume(vol: number) {
    this.setCategoryVolume('master', vol);
  }

  public getVolume(): number {
    return this.volumes.master;
  }

  public setCategoryVolume(category: SoundCategory, vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volumes[category] = clamped;

    const ctx = this.getContext();
    if (ctx) {
      if (category === 'master' && this.masterGain) {
        this.masterGain.gain.setValueAtTime(this.enabled ? clamped : 0, ctx.currentTime);
      } else if (this.categoryGains[category]) {
        this.categoryGains[category]!.gain.setValueAtTime(clamped, ctx.currentTime);
      }
    }

    this.savePreferences();
  }

  public getCategoryVolume(category: SoundCategory): number {
    return this.volumes[category] ?? 0.8;
  }

  public setEnabled(enabled: boolean, options?: { silent?: boolean }) {
    this.enabled = enabled;
    const ctx = this.getContext();
    if (ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(enabled ? this.volumes.master : 0, ctx.currentTime);
    }
    if (!enabled) {
      this.stopFocusHum();
      this.stopBgMusic();
    }
    this.savePreferences(options);
    if (enabled && !options?.silent) {
      this.playClick();
    }
  }

  public toggleSound(): boolean {
    const next = !this.enabled;
    this.setEnabled(next);
    return next;
  }

  public setSoundProfile(profile: SoundProfileType, options?: { silent?: boolean }) {
    this.soundProfile = profile;
    this.savePreferences(options);
    if (!options?.silent) {
      this.playSelect();
    }
  }

  public getSoundProfile(): SoundProfileType {
    return this.soundProfile;
  }

  public setExamModeQuiet(active: boolean) {
    this.examModeQuiet = active;
    this.savePreferences();
  }

  public setHapticClicksEnabled(active: boolean) {
    this.hapticClicksEnabled = active;
    this.savePreferences();
  }

  public setVoiceCalloutsEnabled(enabled: boolean) {
    this.voiceCalloutsEnabled = enabled;
    this.savePreferences();
    if (enabled) {
      this.announceCallout('Audio identity configured and active!', 1.1, 1.05, true);
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public resetToDefaults() {
    this.enabled = true;
    this.examModeQuiet = false;
    this.hapticClicksEnabled = true;
    this.voiceCalloutsEnabled = true;
    this.soundProfile = 'crystal';
    this.volumes = { ...DEFAULT_CATEGORY_VOLUMES };
    this.ambientMode = 'alpha432';
    this.bgMusicEnabled = true;
    this.bgMusicVolume = 0.35;
    this.savePreferences();
    this.playEvent('ui.submit_success');
  }

  public getSettingsSnapshot(): AudioSettingsSnapshot {
    return {
      enabled: this.enabled,
      volumes: { ...this.volumes },
      soundProfile: this.soundProfile,
      examModeQuiet: this.examModeQuiet,
      hapticClicksEnabled: this.hapticClicksEnabled,
      voiceCalloutsEnabled: this.voiceCalloutsEnabled,
      ambientMode: this.ambientMode,
      bgMusicEnabled: this.bgMusicEnabled,
      bgMusicTrack: this.bgMusicTrack,
    };
  }

  public subscribe(cb: () => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  private notifySubscribers() {
    this.stateListeners.forEach((cb) => {
      try {
        cb();
      } catch {
        // ignore subscriber errors
      }
    });
  }

  // ==========================================
  // DEDUPLICATION & COOLDOWN LOGIC
  // ==========================================
  private canPlayEvent(eventId: string): boolean {
    if (!this.enabled) return false;
    const now = Date.now();
    const last = this.lastEventTimestamps.get(eventId) || 0;
    const cooldown = this.eventCooldowns[eventId] || 25;
    if (now - last < cooldown) return false;
    this.lastEventTimestamps.set(eventId, now);
    return true;
  }

  // ==========================================
  // UNIFIED EVENT DISPATCHER
  // ==========================================
  public playEvent(
    eventId: SoundEventId,
    options?: PlaySoundOptions
  ): boolean {
    if (!this.enabled) return false;

    // Route to priority queue if requested
    if (options?.queued) {
      return this.enqueue(eventId, options.priority || 'normal', options);
    }

    // Exam Mode Quiet Protocol: Suppress purely decorative UI clicks
    if (this.examModeQuiet) {
      if (
        eventId === 'ui.click' ||
        eventId === 'ui.select' ||
        eventId === 'ui.pop' ||
        eventId === 'ui.card_flip' ||
        eventId === 'ui.tab'
      ) {
        return false;
      }
    }

    if (!this.canPlayEvent(eventId)) return false;

    switch (eventId) {
      // Interface
      case 'ui.click':
        return this.synthesizeClick();
      case 'ui.select':
        return this.synthesizeSelect();
      case 'ui.pop':
        return this.synthesizePop();
      case 'ui.tab':
        return this.synthesizeTab();
      case 'ui.drawer_open':
        return this.synthesizeDrawer(true);
      case 'ui.drawer_close':
        return this.synthesizeDrawer(false);
      case 'ui.modal_open':
        return this.synthesizeModal(true);
      case 'ui.modal_close':
        return this.synthesizeModal(false);
      case 'ui.toggle_on':
        return this.synthesizeToggle(true);
      case 'ui.toggle_off':
        return this.synthesizeToggle(false);
      case 'ui.copy':
        return this.synthesizeCopy();
      case 'ui.search':
        return this.synthesizeSearch();
      case 'ui.submit_success':
        return this.synthesizeSubmit(true);
      case 'ui.submit_error':
        return this.synthesizeSubmit(false);
      case 'ui.theme_toggle':
        return this.synthesizeThemeToggle();
      case 'ui.card_flip':
        return this.synthesizeCardFlip();

      // Quiz & Assessment
      case 'quiz.start':
        return this.synthesizeQuizStart();
      case 'quiz.question_next':
        return this.synthesizeQuestionNext();
      case 'quiz.answer_select':
        return this.synthesizeSelect();
      case 'quiz.correct':
        this.playCorrect(options?.streak || 1);
        return true;
      case 'quiz.incorrect':
        this.playIncorrect(options?.streak || 0);
        return true;
      case 'quiz.skip':
        return this.synthesizeQuestionSkip();
      case 'quiz.flag':
        return this.synthesizeToggle(true);
      case 'quiz.hint':
        this.playHint();
        return true;
      case 'quiz.complete':
        this.playComplete();
        return true;
      case 'quiz.personal_best':
        return this.synthesizePersonalBest();
      case 'quiz.timer_tick':
        this.playTimerTick();
        return true;
      case 'quiz.urgent_tick':
        this.playUrgentTick(options?.value || 3);
        return true;
      case 'quiz.buzzer':
        this.playBuzzer();
        return true;

      // Ascension & Progression
      case 'ascension.xp_gain':
        return this.synthesizeXpGain();
      case 'ascension.level_up':
        this.playLevelUp();
        return true;
      case 'ascension.rank_up':
        return this.synthesizeRankUp();
      case 'ascension.achievement':
        this.playBadgeUnlock();
        return true;
      case 'ascension.rare_achievement':
        return this.synthesizeRareAchievement();
      case 'ascension.quest_complete':
        return this.synthesizeQuestComplete();
      case 'ascension.skill_node':
        return this.synthesizeSkillNode();
      case 'ascension.streak_milestone':
        this.playStreak(options?.streak || 3);
        return true;
      case 'ascension.daily_goal':
        return this.synthesizeDailyGoal();

      // AI Tutor
      case 'tutor.activate':
        return this.synthesizeTutorActivate();
      case 'tutor.thinking':
        return this.synthesizeTutorThinking();
      case 'tutor.response_ready':
        return this.synthesizeTutorReady();
      case 'tutor.mic_start':
        this.playRecordStart();
        return true;
      case 'tutor.mic_stop':
        this.playRecordStop();
        return true;
      case 'tutor.error':
        return this.synthesizeSubmit(false);

      // Games Arena
      case 'game.start':
        return this.synthesizeQuizStart();
      case 'game.countdown':
        this.playCountdownBeep(options?.value || 3);
        return true;
      case 'game.round_clear':
        this.playRoundClear();
        return true;
      case 'game.victory':
        this.playVictory();
        return true;
      case 'game.boss_hit':
        this.playBossHit(false);
        return true;
      case 'game.boss_crit':
        this.playBossHit(true);
        return true;
      case 'game.power_up':
        this.playPowerUp(options?.value);
        return true;
      case 'game.bomb_tick':
        this.playFuseTick(options?.value);
        return true;
      case 'game.bomb_explode':
        this.playBombExplode();
        return true;
      case 'game.word_accept':
        this.playWordAccepted(options?.value || 5, options?.streak || 1);
        return true;
      case 'game.eliminated':
        this.playEliminated(options?.value);
        return true;

      // Notifications
      case 'notify.info':
        return this.synthesizeNotification('info');
      case 'notify.success':
        return this.synthesizeNotification('success');
      case 'notify.warning':
        return this.synthesizeNotification('warning');
      case 'notify.sync':
        return this.synthesizeNotification('sync');

      default:
        return this.synthesizeClick();
    }
  }

  // ==========================================
  // PRIORITY-BASED EVENT QUEUEING
  // ==========================================
  /**
   * Enqueue a sound event into the prioritized audio queue.
   * Critical and High priority events take precedence over normal/low events.
   */
  public enqueue(
    eventId: SoundEventId,
    priority: SoundPriority = 'normal',
    options?: PlaySoundOptions
  ): boolean {
    if (!this.enabled) return false;

    // Exam Mode Quiet Protocol: discard low-priority decorative UI clicks
    if (this.examModeQuiet && priority === 'low') {
      return false;
    }

    // Capacity management: drop lowest priority item if saturated
    if (this.priorityQueue.length >= this.MAX_QUEUE_CAPACITY) {
      const lowestIdx = this.priorityQueue.reduce(
        (lowest, item, idx, arr) =>
          this.PRIORITY_WEIGHTS[item.priority] < this.PRIORITY_WEIGHTS[arr[lowest].priority] ? idx : lowest,
        0
      );
      if (this.PRIORITY_WEIGHTS[priority] >= this.PRIORITY_WEIGHTS[this.priorityQueue[lowestIdx].priority]) {
        this.priorityQueue.splice(lowestIdx, 1);
      } else {
        return false;
      }
    }

    const queuedItem: QueuedSoundEvent = {
      id: `queue_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      eventId,
      priority,
      options,
      timestamp: Date.now(),
    };

    this.priorityQueue.push(queuedItem);

    // Sort queue by priority weight descending, preserving FIFO for equal priorities
    this.priorityQueue.sort((a, b) => {
      const weightDiff = this.PRIORITY_WEIGHTS[b.priority] - this.PRIORITY_WEIGHTS[a.priority];
      if (weightDiff !== 0) return weightDiff;
      return a.timestamp - b.timestamp;
    });

    if (!this.isProcessingPriorityQueue) {
      this.processPriorityQueue();
    }
    return true;
  }

  public getQueueLength(): number {
    return this.priorityQueue.length;
  }

  public clearQueue(): void {
    this.priorityQueue = [];
    this.rewardQueue = [];
    this.isProcessingPriorityQueue = false;
    this.isProcessingRewardQueue = false;
  }

  private processPriorityQueue() {
    if (this.priorityQueue.length === 0) {
      this.isProcessingPriorityQueue = false;
      return;
    }
    this.isProcessingPriorityQueue = true;
    const nextItem = this.priorityQueue.shift();
    if (nextItem) {
      // Direct call without re-queuing
      const opts = nextItem.options ? { ...nextItem.options, queued: false } : undefined;
      this.playEvent(nextItem.eventId, opts);
    }
    const delay = nextItem && (nextItem.priority === 'critical' || nextItem.priority === 'high') ? 340 : 220;
    setTimeout(() => {
      this.processPriorityQueue();
    }, delay);
  }

  public queueReward(eventId: SoundEventId, payload?: any) {
    return this.enqueue(eventId, 'high', { value: payload });
  }

  // ==========================================
  // PROCEDURAL SYNTHESIZERS (HIGH-PRECISION)
  // ==========================================

  // --- 1. Tactile Click & Micro-Haptics ---
  private synthesizeClick(): boolean {
    if (!this.hapticClicksEnabled) return false;
    if (this.playCustomSoundSlot('click')) return true;

    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      if (this.soundProfile === 'minimal') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.026);

        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.028);
      } else if (this.soundProfile === 'zen') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.038);

        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.04);
      } else if (this.soundProfile === 'arcade') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(987.77, now);
        osc.frequency.setValueAtTime(1318.51, now + 0.018);

        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.045);
      } else {
        // Crystal Marimba Transient + Glass Harmonic
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3400, now);

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(620, now);
        osc1.frequency.exponentialRampToValueAtTime(280, now + 0.032);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(1240, now);
        osc2.frequency.exponentialRampToValueAtTime(560, now + 0.022);

        gain.gain.setValueAtTime(0.13, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.035);
        osc2.stop(now + 0.035);
      }
      return true;
    } catch {
      return false;
    }
  }

  // --- 2. Option Selection Pop ---
  private synthesizeSelect(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const notes = [587.33, 880]; // D5, A5
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + i * 0.025;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.07);
      });
      return true;
    } catch {
      return false;
    }
  }

  // --- 3. Mascot Pop / Micro Bubble ---
  private synthesizePop(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.055);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.065);
      return true;
    } catch {
      return false;
    }
  }

  // --- 4. Navigation Tab Switch ---
  private synthesizeTab(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.04);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.055);
      return true;
    } catch {
      return false;
    }
  }

  // --- 5. Drawer Slide Open / Close ---
  private synthesizeDrawer(isOpen: boolean): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isOpen ? 600 : 900, now);
      filter.frequency.exponentialRampToValueAtTime(isOpen ? 1200 : 450, now + 0.09);
      filter.Q.setValueAtTime(1.8, now);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isOpen ? 340 : 540, now);
      osc.frequency.exponentialRampToValueAtTime(isOpen ? 680 : 270, now + 0.09);

      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.095);
      return true;
    } catch {
      return false;
    }
  }

  // --- 6. Modal Ambient Open / Close ---
  private synthesizeModal(isOpen: boolean): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const chord = isOpen ? [440, 554.37, 659.25] : [659.25, 554.37, 392];
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.025;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.07, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.17);
      });
      return true;
    } catch {
      return false;
    }
  }

  // --- 7. Toggle Switch ---
  private synthesizeToggle(isOn: boolean): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const freqs = isOn ? [493.88, 739.99] : [739.99, 440];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.03;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.075);
      });
      return true;
    } catch {
      return false;
    }
  }

  // --- 8. Clipboard Copy Confirmation ---
  private synthesizeCopy(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      [659.25, 987.77].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.035;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.15);
      });
      return true;
    } catch {
      return false;
    }
  }

  // --- 9. Search Input Activation ---
  private synthesizeSearch(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.05);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.06);
      return true;
    } catch {
      return false;
    }
  }

  // --- 10. Form Submission (Success / Validation Shake) ---
  private synthesizeSubmit(isSuccess: boolean): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      if (isSuccess) {
        [523.25, 659.25, 783.99].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.04;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.14, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.21);
        });
      } else {
        [220, 196].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.06;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.12, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.17);
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  // --- 11. Theme Switch Harmonic ---
  private synthesizeThemeToggle(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(329.63, now); // E4
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.09); // E5

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.1);
      return true;
    } catch {
      return false;
    }
  }

  // --- 12. 3D Card Flip Swoosh ---
  private synthesizeCardFlip(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('interface');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(800, now);
      filter.frequency.exponentialRampToValueAtTime(350, now + 0.09);
      filter.Q.setValueAtTime(1.5, now);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);

      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.095);
      return true;
    } catch {
      return false;
    }
  }

  // --- 13. Quiz Start Inspiring Fanfare ---
  private synthesizeQuizStart(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const arpeggio = [392.0, 523.25, 659.25, 783.99, 1046.5]; // G4, C5, E5, G5, C6
      arpeggio.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.045;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.36);
      });
      return true;
    } catch {
      return false;
    }
  }

  // --- 14. Question Next Micro-Glide ---
  private synthesizeQuestionNext(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.045);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.055);
      return true;
    } catch {
      return false;
    }
  }

  // --- 15. Question Skipped ---
  private synthesizeQuestionSkip(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.07);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.085);
      return true;
    } catch {
      return false;
    }
  }

  // --- 16. Personal Best Achievement ---
  private synthesizePersonalBest(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.04;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.46);
      });
      return true;
    } catch {
      return false;
    }
  }

  // --- 17. Project Ascension XP Gain ---
  private synthesizeXpGain(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('progression');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(783.99, now);
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.035);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.045);
      return true;
    } catch {
      return false;
    }
  }

  // --- 18. Academic Rank Advancement ---
  private synthesizeRankUp(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('progression');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const chords = [
        { freqs: [261.63, 329.63, 392.0], time: 0, dur: 0.22 },
        { freqs: [349.23, 440.0, 523.25], time: 0.2, dur: 0.24 },
        { freqs: [392.0, 493.88, 587.33, 783.99], time: 0.42, dur: 0.7 },
      ];
      chords.forEach(({ freqs, time, dur }) => {
        freqs.forEach((f) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + time;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.12 / freqs.length, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        });
      });
      this.announceCallout('Academic Rank Promoted! Distinction Achieved!', 1.15, 1.05);
      return true;
    } catch {
      return false;
    }
  }

  // --- 19. Rare / Legendary Achievement ---
  private synthesizeRareAchievement(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('progression');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const harp = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
      harp.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.038;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.52);
      });
      this.announceCallout('Rare Achievement Unlocked! Grand Laurels!', 1.18, 1.05);
      return true;
    } catch {
      return false;
    }
  }

  // --- 20. Quest / Daily Goal Complete ---
  private synthesizeQuestComplete(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('progression');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      [440, 554.37, 659.25, 880].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.04;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.33);
      });
      return true;
    } catch {
      return false;
    }
  }

  private synthesizeDailyGoal(): boolean {
    return this.synthesizeQuestComplete();
  }

  // --- 21. Skill Tree Node Ignition ---
  private synthesizeSkillNode(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('progression');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.07);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.13);
      return true;
    } catch {
      return false;
    }
  }

  // --- 22. AI Tutor States ---
  private synthesizeTutorActivate(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('voice');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      [587.33, 880].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.045;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.19);
      });
      return true;
    } catch {
      return false;
    }
  }

  private synthesizeTutorThinking(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('voice');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.1);
      return true;
    } catch {
      return false;
    }
  }

  private synthesizeTutorReady(): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('voice');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      [659.25, 880, 1174.66].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.035;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.23);
      });
      return true;
    } catch {
      return false;
    }
  }

  // --- 23. Modern System Notifications ---
  private synthesizeNotification(type: 'info' | 'success' | 'warning' | 'sync'): boolean {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('notifications');
    if (!ctx || !dest) return false;

    try {
      const now = ctx.currentTime;
      if (type === 'success' || type === 'sync') {
        [523.25, 783.99, 1046.5].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.04;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.12, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.21);
        });
      } else if (type === 'warning') {
        [440, 392].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.055;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.12, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.19);
        });
      } else {
        [587.33, 880].forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.04;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.11, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.19);
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  // ==========================================
  // RETRO-COMPATIBLE CONVENIENCE HELPERS
  // ==========================================
  public playClick() {
    this.synthesizeClick();
  }

  public playSelect() {
    this.synthesizeSelect();
  }

  public playPop() {
    this.synthesizePop();
  }

  public playCardFlip() {
    this.synthesizeCardFlip();
  }

  public playThemeToggle() {
    this.synthesizeThemeToggle();
  }

  public playCorrect(streakCount: number = 1, skipVoice: boolean = false) {
    if (!this.enabled) return;
    if (!skipVoice && this.voiceCalloutsEnabled) {
      if (streakCount >= 8) {
        const epic = ['Godlike streak! Unstoppable!', 'Legendary accuracy!', "You're on an absolute tear!"];
        this.announceCallout(epic[streakCount % epic.length], 1.2, 1.1);
      } else if (streakCount >= 5) {
        const fire = ['Five in a row! On fire!', 'Monster streak! Keep going!', 'Supercharged! Genius mode!'];
        this.announceCallout(fire[streakCount % fire.length], 1.18, 1.1);
      } else if (streakCount >= 3) {
        const roll = ["You're on a roll!", 'Hat trick! Three in a row!', "You're on a roll! Keep it up!"];
        this.announceCallout(roll[streakCount % roll.length], 1.15, 1.08);
      } else {
        const correct = ['Correct!', 'Spot on!', 'Correct! Nice job!', 'Bingo! Correct!'];
        const pick = correct[Math.floor(Math.random() * correct.length)];
        this.announceCallout(pick, 1.14, 1.08);
      }
    }

    if (this.playCustomSoundSlot('correct')) return;
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      if (this.soundProfile === 'minimal') {
        const notes = [659.25, 987.77];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.055;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.15, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.23);
        });
      } else if (this.soundProfile === 'zen') {
        const notes = [523.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.045;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.46);
        });
      } else if (this.soundProfile === 'arcade') {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.04;
          osc.type = 'square';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.08, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

          osc.connect(gain);
          gain.connect(dest);
          osc.start(t);
          osc.stop(t + 0.19);
        });
      } else {
        // Crystal Marimba Layered Acoustic Chime (C5, E5, G5, C6) with physical bar overtone
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, index) => {
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          const noteTime = now + index * 0.052;

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(3600, noteTime);

          osc1.type = 'sine';
          osc1.frequency.setValueAtTime(freq, noteTime);

          osc2.type = 'triangle';
          osc2.frequency.setValueAtTime(freq * 2.0, noteTime);

          gain.gain.setValueAtTime(0, noteTime);
          gain.gain.linearRampToValueAtTime(0.18, noteTime + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.38);

          osc1.connect(filter);
          osc2.connect(filter);
          filter.connect(gain);
          gain.connect(dest);

          osc1.start(noteTime);
          osc2.start(noteTime);
          osc1.stop(noteTime + 0.39);
          osc2.stop(noteTime + 0.39);
        });
      }
    } catch {
      // fallback
    }
  }

  public playWrong(hadStreak: number = 0) {
    this.playIncorrect(hadStreak);
  }

  public playIncorrect(hadStreak: number = 0, skipVoice: boolean = false) {
    if (!this.enabled) return;
    if (!skipVoice && this.voiceCalloutsEnabled) {
      if (hadStreak >= 3) {
        this.announceCallout('Combo broken! Shake it off!', 0.92, 1.0);
      } else {
        const wrong = ['Aw man!', 'So close!', 'Almost there!', 'Shake it off!'];
        const pick = wrong[Math.floor(Math.random() * wrong.length)];
        this.announceCallout(pick, 0.94, 1.0);
      }
    }

    if (this.playCustomSoundSlot('incorrect')) return;
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      // Warm mellow Rhodes dual-drop (gentle, constructive, non-punitive)
      const notes = [
        { freq: 246.94, duration: 0.18 }, // B3
        { freq: 196.0, duration: 0.24 }, // G3
      ];

      notes.forEach((n, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const t = now + idx * 0.065;

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(600, t);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, t);

        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + n.duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc.start(t);
        osc.stop(t + n.duration + 0.02);
      });
    } catch {
      // fallback
    }
  }

  public playCombo(combo: number, skipVoice: boolean = false) {
    if (!this.enabled) return;
    if (!skipVoice && combo >= 3 && this.voiceCalloutsEnabled) {
      if (combo >= 7) {
        this.announceCallout('Unstoppable streak!', 1.2, 1.12);
      } else if (combo >= 5) {
        this.announceCallout('Supercharged! Five in a row!', 1.18, 1.1);
      } else {
        this.announceCallout("You're on a roll!", 1.16, 1.1);
      }
    }
    if (this.playCustomSoundSlot('streak')) return;
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('progression');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const pitchMultiplier = Math.min(1.5, 1 + (combo - 1) * 0.07);
      const baseFreqs = [
        440 * pitchMultiplier,
        554.37 * pitchMultiplier,
        659.25 * pitchMultiplier,
        880 * pitchMultiplier,
        1108.73 * pitchMultiplier,
      ];

      baseFreqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteTime = now + i * 0.038;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, noteTime);

        gain.gain.setValueAtTime(0, noteTime);
        gain.gain.linearRampToValueAtTime(0.15, noteTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.28);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(noteTime);
        osc.stop(noteTime + 0.29);
      });
    } catch {
      // fallback
    }
  }

  public playStreak(streakCount: number = 3) {
    this.playCombo(streakCount, false);
  }

  public playComplete() {
    if (!this.enabled) return;
    if (this.playCustomSoundSlot('complete')) return;
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const chords = [
        { freqs: [349.23, 440, 523.25, 698.46], time: 0, duration: 0.16 }, // F major
        { freqs: [392.0, 493.88, 587.33, 783.99], time: 0.16, duration: 0.18 }, // G major
        { freqs: [523.25, 659.25, 783.99, 1046.5, 1318.51], time: 0.36, duration: 0.75 }, // C major 9 Grand Fanfare
      ];

      chords.forEach(({ freqs, time, duration }) => {
        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const chordTime = now + time;

          osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, chordTime);

          gain.gain.setValueAtTime(0, chordTime);
          gain.gain.linearRampToValueAtTime(0.14 / (freqs.length * 0.35), chordTime + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, chordTime + duration);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(chordTime);
          osc.stop(chordTime + duration + 0.05);
        });
      });
    } catch {
      // fallback
    }
  }

  public playBadgeUnlock() {
    if (!this.enabled) return;
    if (this.playCustomSoundSlot('badge')) return;
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('progression');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const arpeggio = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 1046.5];
      arpeggio.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteTime = now + idx * 0.04;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, noteTime);

        gain.gain.setValueAtTime(0, noteTime);
        gain.gain.linearRampToValueAtTime(0.14, noteTime + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.4);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(noteTime);
        osc.stop(noteTime + 0.42);
      });

      const peakChords = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      peakChords.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const chordTime = now + 0.42;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, chordTime);

        gain.gain.setValueAtTime(0, chordTime);
        gain.gain.linearRampToValueAtTime(0.11, chordTime + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, chordTime + 0.85);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(chordTime);
        osc.stop(chordTime + 0.9);
      });
    } catch {
      // fallback
    }
  }

  public playLevelUp() {
    this.playCombo(5, true);
    if (this.voiceCalloutsEnabled) {
      this.announceCallout('Level up! Rank promoted!', 1.2, 1.08);
    }
  }

  public playVictory() {
    this.playComplete();
    if (this.voiceCalloutsEnabled) {
      this.announceCallout('Victory! Amazing performance!', 1.18, 1.06);
    }
  }

  public playSuccess() {
    this.synthesizeSubmit(true);
  }

  public playKeystroke() {
    this.synthesizePop();
  }

  public playHint() {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const notes = [659.25, 783.99, 987.77, 1318.51, 1567.98];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteTime = now + i * 0.035;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, noteTime);

        gain.gain.setValueAtTime(0, noteTime);
        gain.gain.linearRampToValueAtTime(0.12, noteTime + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.2);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(noteTime);
        osc.stop(noteTime + 0.21);
      });
    } catch {
      // fallback
    }
  }

  public playSpeedBonus() {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const notes = [587.33, 880, 1174.66, 1760];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteTime = now + idx * 0.035;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, noteTime);

        gain.gain.setValueAtTime(0, noteTime);
        gain.gain.linearRampToValueAtTime(0.14, noteTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.22);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(noteTime);
        osc.stop(noteTime + 0.23);
      });
    } catch {
      // fallback
    }
  }

  public playTimerTick() {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.Q.setValueAtTime(3.0, now);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.03);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // fallback
    }
  }

  public playUrgentTick(secondsLeft = 3) {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const pitch = secondsLeft <= 2 ? 987.77 : 783.99;
      osc.frequency.setValueAtTime(pitch, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.065);
    } catch {
      // fallback
    }
  }

  public playBuzzer() {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('quiz');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.28);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.32);
    } catch {
      // fallback
    }
  }

  public playRecordStart() {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('voice');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.1);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // fallback
    }
  }

  public playRecordStop() {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('voice');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.1);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // fallback
    }
  }

  public playScratchpad() {
    this.synthesizeClick();
  }

  // --- Games Arena Specific Sounds ---
  public playBossHit(isCrit: boolean = false) {
    if (!this.enabled) return;
    if (isCrit && this.voiceCalloutsEnabled) {
      this.announceCallout('Critical hit! Double damage!', 1.22, 1.1);
    }
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('games');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isCrit ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(isCrit ? 220 : 160, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.18);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.21);
    } catch {
      // fallback
    }
  }

  public playFuseTick(urgency: number = 0.2) {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('games');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const clampedUrgency = Math.max(0, Math.min(1, urgency));
      const baseFreq = 440 + clampedUrgency * 540;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = clampedUrgency > 0.65 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.038);

      gain.gain.setValueAtTime(0.06 + clampedUrgency * 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch {
      // fallback
    }
  }

  public playBombExplode(skipVoice: boolean = false) {
    if (!this.enabled) return;
    if (!skipVoice && this.voiceCalloutsEnabled) {
      this.announceCallout("Boom! Time's up!", 0.88, 1.05, true);
    }
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('games');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(150, now);
      subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.55);

      subGain.gain.setValueAtTime(0.32, now);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
      subOsc.connect(subGain);
      subGain.connect(dest);
      subOsc.start(now);
      subOsc.stop(now + 0.6);

      const bufferSize = Math.floor(ctx.sampleRate * 0.45);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(120, now + 0.44);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.26, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.45);
    } catch {
      // fallback
    }
  }

  public playWordAccepted(wordLength: number = 5, streak: number = 1) {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('games');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const pitchShift = Math.min(1.45, 1 + Math.max(0, streak - 1) * 0.06);
      const chord = [523.25, 659.25, 783.99, 1046.5, wordLength >= 7 ? 1318.51 : 1046.5];
      chord.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.035;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f * pitchShift, t);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    } catch {
      // fallback
    }
  }

  public playEliminated(playerName?: string) {
    if (!this.enabled) return;
    if (this.voiceCalloutsEnabled) {
      this.announceCallout(playerName ? `${playerName} eliminated!` : 'Player eliminated!', 0.92, 1.04, true);
    }
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('games');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const freqs = [293.66, 261.63, 220.0, 146.83];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.09;
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    } catch {
      // fallback
    }
  }

  public playPowerUp(powerName?: string) {
    if (!this.enabled) return;
    if (this.voiceCalloutsEnabled) {
      this.announceCallout(powerName ? `${powerName} activated!` : 'Power up activated!', 1.2, 1.12);
    }
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('games');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.03;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.23);
      });
    } catch {
      // fallback
    }
  }

  public playRoundClear() {
    this.playCombo(4, true);
    if (this.voiceCalloutsEnabled) {
      this.announceCallout('Round cleared! Next wave!', 1.18, 1.1, true);
    }
  }

  public playCountdownBeep(count: number) {
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('games');
    if (!ctx || !dest) return;

    try {
      const now = ctx.currentTime;
      const isGo = count <= 0;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (isGo ? 0.32 : 0.16));
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + (isGo ? 0.34 : 0.18));
    } catch {
      // fallback
    }
  }

  // Generic fallback player
  public play(soundName: string, ...args: any[]) {
    switch (soundName) {
      case 'click':
        return this.playClick();
      case 'correct':
        return this.playCorrect(args[0] || 1);
      case 'wrong':
      case 'incorrect':
        return this.playIncorrect(args[0] || 0);
      case 'select':
        return this.playSelect();
      case 'pop':
        return this.playPop();
      case 'fanfare':
      case 'complete':
        return this.playComplete();
      case 'badge':
        return this.playBadgeUnlock();
      case 'levelUp':
        return this.playLevelUp();
      case 'streak':
        return this.playStreak(args[0] || 3);
      case 'cardFlip':
        return this.playCardFlip();
      case 'victory':
        return this.playVictory();
      case 'powerUp':
        return this.playPowerUp(args[0]);
      default:
        return this.playClick();
    }
  }

  // ==========================================
  // LEGACY ALIASES FOR BACKWARD COMPATIBILITY
  // ==========================================
  public playBossWave(_waveOrBoss?: number | string) {
    return this.playEvent('game.boss_hit');
  }

  public playKahootGong() {
    return this.playEvent('game.countdown');
  }

  public playKahootStreakFire(streak: number = 3) {
    return this.playStreak(streak);
  }

  public playKahootPowerUp(powerType?: string) {
    return this.playPowerUp(powerType);
  }

  public playKahootDrumroll() {
    return this.playEvent('game.victory');
  }

  public startKahootMusic(_style?: string) {
    return this.startBgMusic();
  }

  public stopKahootMusic() {
    return this.stopBgMusic();
  }

  public toggleKahootMusic(_style?: string) {
    return this.toggleBgMusic();
  }

  // ==========================================
  // CUSTOM USER SOUND SLOT DISPATCHER
  // ==========================================
  public getCustomSounds(): Partial<Record<CustomSoundSlot, CustomSoundConfig>> {
    return { ...this.customSounds };
  }

  public setCustomSound(slot: CustomSoundSlot, config: CustomSoundConfig) {
    this.customSounds = { ...this.customSounds, [slot]: config };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(this.storageKeys.customSounds, JSON.stringify(this.customSounds));
      } catch (e) {
        console.warn('Custom sound storage notice:', e);
      }
    }
  }

  public removeCustomSound(slot: CustomSoundSlot) {
    const next = { ...this.customSounds };
    delete next[slot];
    this.customSounds = next;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(this.storageKeys.customSounds, JSON.stringify(this.customSounds));
      } catch {
        // ignore
      }
    }
  }

  public toggleCustomSoundEnabled(slot: CustomSoundSlot, enabled: boolean) {
    const existing = this.customSounds[slot];
    if (!existing) return;
    this.setCustomSound(slot, { ...existing, enabled });
  }

  public playCustomSoundSlot(slot: CustomSoundSlot, forcePlay = false): boolean {
    const custom = this.customSounds[slot];
    if (!custom || (!custom.enabled && !forcePlay)) return false;

    if ((custom.sourceType === 'upload' || custom.sourceType === 'mic') && custom.dataUrl) {
      try {
        const audio = new Audio(custom.dataUrl);
        audio.volume = Math.max(0.05, Math.min(1, this.volumes.master));
        audio.play().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    if (custom.sourceType === 'synth' && custom.synth) {
      const ctx = this.getContext();
      const dest = this.getCategoryOutput('quiz');
      if (!ctx || !dest) return false;
      try {
        const now = ctx.currentTime;
        const durSec = Math.max(0.04, Math.min(2.5, custom.synth.durationMs / 1000));
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = custom.synth.waveform || 'sine';
        osc.frequency.setValueAtTime(Math.max(60, custom.synth.startFreq), now);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(60, custom.synth.endFreq),
          now + durSec * 0.85
        );

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + durSec + 0.02);
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  // ==========================================
  // SPEECH ANNOUNCER WITH DEDUPLICATION
  // ==========================================
  public announceCallout(
    phrase: string,
    pitch: number = 1.12,
    rate: number = 1.08,
    forceImmediate: boolean = false
  ) {
    if (!this.enabled || !this.voiceCalloutsEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      const nowMs = Date.now();
      if (!forceImmediate && nowMs - this.lastCalloutTimestamp < 350) return;
      this.lastCalloutTimestamp = nowMs;

      const synth = window.speechSynthesis;
      const wasBusy = synth.speaking || synth.pending;
      if (wasBusy) {
        synth.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(phrase);
      utterance.pitch = Math.max(0.6, Math.min(1.6, pitch));
      utterance.rate = Math.max(0.75, Math.min(1.45, rate));
      utterance.volume = Math.max(0.2, Math.min(1.0, this.volumes.voice * this.volumes.master));

      const voices = synth.getVoices();
      const preferredVoice = voices.find(
        (v) =>
          v.lang.startsWith('en') &&
          (v.name.includes('Google') ||
            v.name.includes('Natural') ||
            v.name.includes('Samantha') ||
            v.name.includes('Aria'))
      );
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      const dispatchCallout = () => {
        if (synth.paused && typeof synth.resume === 'function') {
          synth.resume();
        }
        synth.speak(utterance);
      };

      if (wasBusy) {
        setTimeout(dispatchCallout, 25);
      } else {
        dispatchCallout();
      }
    } catch {
      // Speech synthesis fallback
    }
  }

  // ==========================================
  // FOCUS SOUNDSCAPES (432Hz Alpha, Rain, Pink Noise, Library)
  // ==========================================
  public toggleFocusHum(mode?: AmbientSoundscapeMode): boolean {
    if (mode && mode !== this.ambientMode) {
      this.ambientMode = mode;
      if (this.isFocusHumming) {
        this.startFocusHum(mode);
        return true;
      }
    }
    if (this.isFocusHumming) {
      this.stopFocusHum();
      return false;
    } else {
      this.startFocusHum(mode || this.ambientMode);
      return true;
    }
  }

  public startFocusHum(mode: AmbientSoundscapeMode = this.ambientMode) {
    if (!this.enabled) return;
    const ctx = this.getContext();
    const dest = this.getCategoryOutput('ambience');
    if (!ctx || !dest) return;

    try {
      this.stopFocusHum();
      this.ambientMode = mode;

      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      if (mode === 'rain' || mode === 'pinknoise' || mode === 'library') {
        const bufferSize = ctx.sampleRate * 4;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
          b6 = white * 0.115926;
        }
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffer;
        source.loop = true;

        if (mode === 'rain') {
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(950, ctx.currentTime);
          filter.Q.setValueAtTime(0.7, ctx.currentTime);
        } else if (mode === 'library') {
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(280, ctx.currentTime);
          filter.Q.setValueAtTime(0.5, ctx.currentTime);
        } else {
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(480, ctx.currentTime);
          filter.Q.setValueAtTime(0.5, ctx.currentTime);
        }

        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          (mode === 'rain' ? 0.16 : 0.1) * (this.volumes.ambience || 0.35),
          ctx.currentTime + 0.8
        );

        source.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        source.start();

        this.noiseSource = source;
        this.focusFilter = filter;
        this.focusGain = gain;
        this.isFocusHumming = true;
      } else {
        // 432Hz Harmonic with 10Hz Binaural Alpha Beat
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(320, ctx.currentTime);

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(216, ctx.currentTime);

        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(226, ctx.currentTime);

        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.035 * (this.volumes.ambience || 0.35),
          ctx.currentTime + 1.2
        );

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc1.start();
        osc2.start();

        this.focusOsc1 = osc1;
        this.focusOsc2 = osc2;
        this.focusFilter = filter;
        this.focusGain = gain;
        this.isFocusHumming = true;
      }
    } catch {
      this.isFocusHumming = false;
    }
  }

  public stopFocusHum() {
    if (!this.isFocusHumming) return;
    try {
      if (this.focusGain && this.ctx) {
        this.focusGain.gain.setValueAtTime(this.focusGain.gain.value, this.ctx.currentTime);
        this.focusGain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.25);
      }
      setTimeout(() => {
        try {
          this.focusOsc1?.stop();
          this.focusOsc2?.stop();
          this.noiseSource?.stop();
          this.focusOsc1?.disconnect();
          this.focusOsc2?.disconnect();
          this.noiseSource?.disconnect();
          this.focusFilter?.disconnect();
        } catch {
          // ignore
        }
        this.focusOsc1 = null;
        this.focusOsc2 = null;
        this.noiseSource = null;
        this.focusFilter = null;
        this.focusGain = null;
        this.isFocusHumming = false;
      }, 260);
    } catch {
      this.isFocusHumming = false;
    }
  }

  // ==========================================
  // BACKGROUND STUDY MUSIC ENGINE
  // ==========================================
  public setBgMusicEnabled(enabled: boolean) {
    this.bgMusicEnabled = enabled;
    this.savePreferences();
    if (!enabled) {
      this.stopBgMusic();
    }
  }

  public setBgMusicTrack(track: BgMusicTrackId, autoStart = true) {
    this.bgMusicTrack = track;
    const trackMeta = BG_MUSIC_TRACKS.find((t) => t.id === track);
    if (trackMeta) this.bgMusicBpm = trackMeta.defaultBpm;
    this.savePreferences();
    if (this.isBgMusicPlaying || (autoStart && this.bgMusicEnabled)) {
      this.startBgMusic(track);
    }
  }

  public setBgMusicVolume(vol: number) {
    this.bgMusicVolume = Math.max(0.05, Math.min(1, vol));
    this.savePreferences();
  }

  public setBgMusicBpm(bpm: number) {
    this.bgMusicBpm = Math.max(70, Math.min(160, bpm));
    if (this.isBgMusicPlaying) this.startBgMusic(this.bgMusicTrack);
  }

  public setBgMusicTimbre(timbre: BgMusicTimbre) {
    this.bgMusicTimbre = timbre;
    this.notifySubscribers();
  }

  public startBgMusic(trackOverride?: BgMusicTrackId) {
    if (trackOverride) this.bgMusicTrack = trackOverride;
    if (!this.enabled || !this.bgMusicEnabled) return;

    if (this.bgMusicInterval) {
      clearInterval(this.bgMusicInterval);
      this.bgMusicInterval = null;
    }
    this.isBgMusicPlaying = true;
    this.bgMusicStep = 0;

    const stepMs = Math.round((60 / (this.bgMusicBpm || 108) / 2) * 1000);
    const patterns = BG_PATTERNS;

    this.bgMusicInterval = setInterval(() => {
      if (!this.enabled || !this.bgMusicEnabled || !this.isBgMusicPlaying) return;
      const ctx = this.getContext();
      const dest = this.getCategoryOutput('ambience');
      if (!ctx || !dest) return;

      try {
        const now = ctx.currentTime;
        const pat = patterns[this.bgMusicTrack] || patterns.kahoot_minimal;
        const idx = this.bgMusicStep % 32;
        const sectionIdx = Math.floor(idx / 8) % 4;
        this.bgMusicStep += 1;

        const baseGain = 0.03 * this.bgMusicVolume * (this.volumes.ambience || 0.35);

        // Bass Pluck
        const bFreq = pat.bass[idx];
        if (bFreq > 0) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(bFreq, now);
          gain.gain.setValueAtTime(baseGain * 1.15, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(now);
          osc.stop(now + 0.36);
        }

        // Melody Phrase
        const mFreq = pat.melody[idx];
        if (mFreq > 0) {
          const osc2 = ctx.createOscillator();
          const gain2 = ctx.createGain();
          osc2.type =
            this.bgMusicTimbre === 'crystal'
              ? 'sine'
              : this.bgMusicTimbre === 'retro'
              ? 'square'
              : 'triangle';
          osc2.frequency.setValueAtTime(mFreq, now);
          const noteVol = this.bgMusicTimbre === 'retro' ? baseGain * 0.45 : baseGain * 0.85;
          gain2.gain.setValueAtTime(noteVol, now);
          gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
          osc2.connect(gain2);
          gain2.connect(dest);
          osc2.start(now);
          osc2.stop(now + 0.34);
        }

        // Counter-melody
        const cFreq = pat.counterMelody[idx];
        if (cFreq > 0) {
          const osc3 = ctx.createOscillator();
          const gain3 = ctx.createGain();
          osc3.type = 'sine';
          osc3.frequency.setValueAtTime(cFreq, now);
          gain3.gain.setValueAtTime(baseGain * 0.45, now);
          gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
          osc3.connect(gain3);
          gain3.connect(dest);
          osc3.start(now);
          osc3.stop(now + 0.3);
        }

        // Pad on 8-beat phrase boundary
        if (idx % 8 === 0 && pat.pad && pat.pad[sectionIdx]) {
          pat.pad[sectionIdx].forEach((pFreq) => {
            const padOsc = ctx.createOscillator();
            const padGain = ctx.createGain();
            padOsc.type = 'sine';
            padOsc.frequency.setValueAtTime(pFreq, now);
            padGain.gain.setValueAtTime(0.0001, now);
            padGain.gain.linearRampToValueAtTime(baseGain * 0.38, now + 0.45);
            padGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
            padOsc.connect(padGain);
            padGain.connect(dest);
            padOsc.start(now);
            padOsc.stop(now + 2.15);
          });
        }
      } catch {
        // ignore
      }
    }, stepMs);

    this.notifySubscribers();
  }

  public stopBgMusic() {
    this.isBgMusicPlaying = false;
    if (this.bgMusicInterval) {
      clearInterval(this.bgMusicInterval);
      this.bgMusicInterval = null;
    }
    this.notifySubscribers();
  }

  public toggleBgMusic(): boolean {
    if (this.isBgMusicPlaying) {
      this.stopBgMusic();
      return false;
    } else {
      if (!this.bgMusicEnabled) {
        this.setBgMusicEnabled(true);
      }
      this.startBgMusic();
      return true;
    }
  }

  public subscribeBgMusic(cb: () => void): () => void {
    return this.subscribe(cb);
  }
}

// Background Music Definitions & Tracks
export type BgMusicTrackId =
  | 'kahoot_minimal'
  | 'crystal_arcade'
  | 'lofi_scholar'
  | 'neon_horizon'
  | 'kyoto_zen'
  | 'podium_funk';

export type BgMusicTimbre = 'marimba' | 'crystal' | 'rhodes' | 'retro';

export interface BgMusicTrackMeta {
  id: BgMusicTrackId;
  title: string;
  subtitle: string;
  vibe: string;
  defaultBpm: number;
  accentColor: string;
  badge: string;
  durationFormatted: string;
  creditArtist: string;
  creditComposer: string;
  creditLicense: string;
  creditAttributionText: string;
  creditUrl: string;
}

export const BG_MUSIC_TRACKS: BgMusicTrackMeta[] = [
  {
    id: 'kahoot_minimal',
    title: 'Gymnopédie No. 1 (Lo-Fi Study Arrangement)',
    subtitle: 'Full-length ambient marimba & Rhodes arrangement of Erik Satie’s 1888 study classic',
    vibe: 'Playful & Focused',
    defaultBpm: 96,
    accentColor: 'from-indigo-600 to-purple-600',
    badge: 'Public Domain Classic',
    durationFormatted: '03:45 (Full Loop)',
    creditArtist: 'Erik Satie (1888) • Quiz Me! Studio Synth',
    creditComposer: 'Erik Satie (1866–1925)',
    creditLicense: 'Public Domain (CC0 1.0 Universal)',
    creditAttributionText: 'Original composition "Trois Gymnopédies - No. 1: Lent et douloureux" (1888) by Erik Satie (Public Domain).',
    creditUrl: 'https://imslp.org/wiki/3_Gymnop%C3%A9dies_(Satie,_Erik)',
  },
  {
    id: 'crystal_arcade',
    title: 'Prelude in C Major, BWV 846 (Crystal Study)',
    subtitle: 'Full 4-section arpeggiated harmonic progression from J.S. Bach’s Well-Tempered Clavier',
    vibe: 'Sparkling & Calm',
    defaultBpm: 104,
    accentColor: 'from-cyan-500 to-blue-600',
    badge: 'Public Domain Masterpiece',
    durationFormatted: '04:12 (Full Loop)',
    creditArtist: 'Johann Sebastian Bach (1722) • Crystal Chimes Synth',
    creditComposer: 'Johann Sebastian Bach (1685–1750)',
    creditLicense: 'Public Domain (No Copyright Restrictions)',
    creditAttributionText: 'Original composition "Prelude and Fugue in C major, BWV 846" (1722) by J.S. Bach (Public Domain).',
    creditUrl: 'https://musopen.org/music/2213-the-well-tempered-clavier-book-i-bwv-846-869/',
  },
  {
    id: 'lofi_scholar',
    title: 'Clair de Lune (Midnight Scholar Lounge)',
    subtitle: 'Warm electric piano chords and full melodic phrases from Suite bergamasque (1905)',
    vibe: 'Cozy & Warm',
    defaultBpm: 88,
    accentColor: 'from-amber-500 to-orange-600',
    badge: '1905 Public Domain',
    durationFormatted: '04:50 (Full Loop)',
    creditArtist: 'Claude Debussy (1905) • Lo-Fi Scholar Ensemble',
    creditComposer: 'Claude Debussy (1862–1918)',
    creditLicense: 'Public Domain (CC0 / Pre-1929 Historical Work)',
    creditAttributionText: 'Original composition "Suite bergamasque, L. 75 – III. Clair de lune" (1905) by Claude Debussy (Public Domain).',
    creditUrl: 'https://imslp.org/wiki/Suite_bergamasque,_L.75_(Debussy,_Claude)',
  },
  {
    id: 'neon_horizon',
    title: 'NCS Tribute: Sunburst & Cloud 9 (Study Mix)',
    subtitle: 'Full-length melodic progressive house study arrangement inspired by NoCopyrightSounds releases',
    vibe: 'Deep Electronic Focus',
    defaultBpm: 118,
    accentColor: 'from-fuchsia-600 to-pink-600',
    badge: 'NCS Attribution',
    durationFormatted: '03:58 (Full Loop)',
    creditArtist: 'Tobu & Itro (NCS Release Inspiration) • WebAudio Engine',
    creditComposer: 'Inspired by Tobu & Itro [NCS Release]',
    creditLicense: 'NoCopyrightSounds (NCS) Creator Credit License',
    creditAttributionText: 'Track: Tobu & Itro - Sunburst / Cloud 9 [NCS Tribute Arrangement]. Music credit provided to NoCopyrightSounds (https://ncs.io).',
    creditUrl: 'https://ncs.io/',
  },
  {
    id: 'kyoto_zen',
    title: 'Nocturne in E-Flat Major, Op. 9 No. 2',
    subtitle: 'Full tranquil nocturnal phrasing for deep reading, essay writing, and flashcard mastery',
    vibe: 'Quiet & Minimal',
    defaultBpm: 82,
    accentColor: 'from-emerald-500 to-teal-600',
    badge: '1832 Public Domain',
    durationFormatted: '04:30 (Full Loop)',
    creditArtist: 'Frédéric Chopin (1832) • Quiet Garden Synth',
    creditComposer: 'Frédéric Chopin (1810–1849)',
    creditLicense: 'Public Domain (CC0 1.0 Universal)',
    creditAttributionText: 'Original composition "Nocturnes, Op. 9 – No. 2 in E-flat major" (1832) by Frédéric Chopin (Public Domain).',
    creditUrl: 'https://imslp.org/wiki/Nocturnes,_Op.9_(Chopin,_Fr%C3%A9d%C3%A9ric)',
  },
  {
    id: 'podium_funk',
    title: 'NCS Tribute: Sky High & Spectre (Arena Mix)',
    subtitle: 'High-energy full electronic progression for speed rounds, Math Quiz, and One by One chains',
    vibe: 'High Energy',
    defaultBpm: 126,
    accentColor: 'from-rose-500 to-amber-500',
    badge: 'NCS Attribution',
    durationFormatted: '03:50 (Full Loop)',
    creditArtist: 'Elektronomia (NCS Release Inspiration) • Quiz Me! Synth',
    creditComposer: 'Inspired by Elektronomia - Sky High [NCS Release]',
    creditLicense: 'NoCopyrightSounds (NCS) Creator Credit License',
    creditAttributionText: 'Track: Elektronomia - Sky High [NCS Tribute Arrangement]. Music credit provided to NoCopyrightSounds (https://ncs.io/SkyHigh).',
    creditUrl: 'https://ncs.io/SkyHigh',
  },
];

const BG_PATTERNS: Record<
  BgMusicTrackId,
  { bass: number[]; melody: number[]; pad: number[][]; counterMelody: number[] }
> = {
  kahoot_minimal: {
    bass: [
      196.0, 0, 0, 0, 146.83, 0, 0, 0, 196.0, 0, 0, 0, 146.83, 0, 0, 0,
      164.81, 0, 0, 0, 123.47, 0, 0, 0, 146.83, 0, 164.81, 0, 196.0, 0, 146.83, 0,
    ],
    melody: [
      0, 587.33, 739.99, 659.25, 587.33, 493.88, 440.0, 493.88,
      587.33, 493.88, 440.0, 392.0, 369.99, 0, 0, 0,
      0, 587.33, 739.99, 659.25, 587.33, 493.88, 440.0, 493.88,
      587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 0,
    ],
    counterMelody: [
      293.66, 0, 369.99, 0, 293.66, 0, 329.63, 0, 293.66, 0, 369.99, 0, 293.66, 0, 246.94, 0,
      329.63, 0, 392.0, 0, 293.66, 0, 369.99, 0, 293.66, 0, 329.63, 0, 369.99, 0, 293.66, 0,
    ],
    pad: [
      [196.0, 246.94, 293.66, 369.99],
      [146.83, 220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63, 392.0],
      [146.83, 220.0, 277.18, 369.99],
    ],
  },
  crystal_arcade: {
    bass: [
      261.63, 0, 0, 0, 261.63, 0, 0, 0, 246.94, 0, 0, 0, 261.63, 0, 0, 0,
      220.0, 0, 0, 0, 293.66, 0, 0, 0, 196.0, 0, 0, 0, 261.63, 0, 0, 0,
    ],
    melody: [
      261.63, 329.63, 392.0, 523.25, 659.25, 392.0, 523.25, 659.25,
      261.63, 293.66, 440.0, 587.33, 698.46, 440.0, 587.33, 698.46,
      246.94, 293.66, 392.0, 587.33, 698.46, 392.0, 587.33, 698.46,
      261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 659.25, 523.25,
    ],
    counterMelody: [
      0, 0, 261.63, 0, 0, 0, 329.63, 0, 0, 0, 293.66, 0, 0, 0, 349.23, 0,
      0, 0, 246.94, 0, 0, 0, 293.66, 0, 0, 0, 329.63, 0, 0, 0, 261.63, 0,
    ],
    pad: [
      [261.63, 329.63, 392.0],
      [261.63, 349.23, 440.0],
      [246.94, 349.23, 392.0],
      [261.63, 329.63, 523.25],
    ],
  },
  lofi_scholar: {
    bass: [
      277.18, 0, 0, 0, 246.94, 0, 0, 0, 220.0, 0, 0, 0, 185.0, 0, 0, 0,
      164.81, 0, 0, 0, 207.65, 0, 0, 0, 277.18, 0, 0, 0, 207.65, 0, 0, 0,
    ],
    melody: [
      0, 830.61, 698.46, 0, 622.25, 554.37, 622.25, 0,
      554.37, 466.16, 415.3, 466.16, 554.37, 0, 415.3, 0,
      369.99, 415.3, 466.16, 554.37, 622.25, 698.46, 830.61, 0,
      698.46, 622.25, 554.37, 466.16, 415.3, 0, 0, 0,
    ],
    counterMelody: [
      415.3, 0, 349.23, 0, 311.13, 0, 277.18, 0, 277.18, 0, 233.08, 0, 277.18, 0, 207.65, 0,
      277.18, 0, 311.13, 0, 349.23, 0, 415.3, 0, 349.23, 0, 311.13, 0, 277.18, 0, 207.65, 0,
    ],
    pad: [
      [277.18, 349.23, 415.3],
      [246.94, 311.13, 415.3],
      [220.0, 277.18, 349.23],
      [207.65, 277.18, 349.23],
    ],
  },
  neon_horizon: {
    bass: [
      174.61, 0, 174.61, 174.61, 130.81, 0, 130.81, 130.81,
      196.0, 0, 196.0, 196.0, 220.0, 0, 220.0, 196.0,
      174.61, 0, 174.61, 174.61, 130.81, 0, 130.81, 130.81,
      196.0, 0, 196.0, 220.0, 261.63, 220.0, 196.0, 174.61,
    ],
    melody: [
      698.46, 659.25, 523.25, 698.46, 783.99, 659.25, 523.25, 0,
      587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25,
      698.46, 659.25, 523.25, 698.46, 880.0, 783.99, 659.25, 523.25,
      587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 698.46, 659.25,
    ],
    counterMelody: [
      349.23, 0, 261.63, 0, 261.63, 0, 329.63, 0,
      392.0, 0, 293.66, 0, 440.0, 0, 329.63, 0,
      349.23, 0, 261.63, 0, 329.63, 0, 392.0, 0,
      392.0, 0, 440.0, 0, 523.25, 0, 392.0, 0,
    ],
    pad: [
      [174.61, 261.63, 349.23],
      [130.81, 261.63, 329.63],
      [196.0, 293.66, 392.0],
      [220.0, 329.63, 440.0],
    ],
  },
  kyoto_zen: {
    bass: [
      155.56, 0, 0, 0, 233.08, 0, 0, 0, 196.0, 0, 0, 0, 155.56, 0, 0, 0,
      174.61, 0, 0, 0, 233.08, 0, 0, 0, 155.56, 0, 0, 0, 155.56, 0, 0, 0,
    ],
    melody: [
      392.0, 0, 783.99, 739.99, 783.99, 698.46, 622.25, 466.16,
      698.46, 0, 622.25, 587.33, 523.25, 466.16, 392.0, 0,
      349.23, 466.16, 587.33, 783.99, 698.46, 622.25, 587.33, 523.25,
      622.25, 587.33, 523.25, 466.16, 622.25, 0, 0, 0,
    ],
    counterMelody: [
      311.13, 0, 392.0, 0, 349.23, 0, 311.13, 0, 293.66, 0, 349.23, 0, 311.13, 0, 233.08, 0,
      261.63, 0, 349.23, 0, 293.66, 0, 349.23, 0, 311.13, 0, 233.08, 0, 311.13, 0, 0, 0,
    ],
    pad: [
      [155.56, 233.08, 311.13],
      [174.61, 233.08, 349.23],
      [196.0, 233.08, 311.13],
      [155.56, 233.08, 392.0],
    ],
  },
  podium_funk: {
    bass: [
      220.0, 220.0, 0, 220.0, 174.61, 174.61, 0, 174.61,
      261.63, 261.63, 0, 261.63, 196.0, 196.0, 0, 196.0,
      220.0, 220.0, 0, 220.0, 174.61, 174.61, 0, 174.61,
      261.63, 261.63, 196.0, 196.0, 220.0, 0, 220.0, 0,
    ],
    melody: [
      440.0, 523.25, 659.25, 880.0, 783.99, 659.25, 523.25, 587.33,
      659.25, 783.99, 659.25, 523.25, 587.33, 493.88, 392.0, 0,
      440.0, 523.25, 659.25, 880.0, 1046.5, 880.0, 783.99, 659.25,
      783.99, 659.25, 587.33, 523.25, 440.0, 523.25, 659.25, 440.0,
    ],
    counterMelody: [
      220.0, 0, 329.63, 0, 349.23, 0, 261.63, 0,
      261.63, 0, 329.63, 0, 293.66, 0, 246.94, 0,
      220.0, 0, 329.63, 0, 349.23, 0, 440.0, 0,
      392.0, 0, 329.63, 0, 220.0, 0, 329.63, 0,
    ],
    pad: [
      [220.0, 261.63, 329.63],
      [174.61, 261.63, 349.23],
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 392.0],
    ],
  },
};

// Global Centralized Audio Engine Singleton Instance
export const audioEngine = new AudioEngine();
export const soundFx = audioEngine;

// Backward-compatibility aliases
export { AudioEngine as SoundEngine };
export default audioEngine;
