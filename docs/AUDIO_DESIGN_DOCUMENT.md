# QUIZ-ME! — SONIC IDENTITY & AUDIO DESIGN SPECIFICATION
**Version:** 3.0 (Project Sonic Architecture)  
**Classification:** Core System Audio Design & Brand Identity Document  
**Target Platform:** Web, Mobile PWA, Tablet, Desktop Electron/PWA  

---

## 1. EXECUTIVE SUMMARY & MISSION

**Quiz-Me!** is a high-performance, intelligent learning operating system. The platform bridges rigorous academic discipline with playful gamification, multi-turn AI Socratic mentorship, and immersive examination simulations.

The mission of **Project Sonic** is to establish an authoritative, elegant, and pedagogically uplifting audio identity. Every sound emitted by Quiz-Me! must communicate:
- **Intellectual Clarity**: Clean, pristine acoustic textures free from harsh distortion or visual/audio clutter.
- **Academic Confidence**: Encouraging, non-punitive feedback that frames errors as learning opportunities rather than failures.
- **Flow State & Deep Work**: Zero auditory fatigue during multi-hour study sessions; subtle ambient masking of environmental distractions.
- **Joyful Mastery**: Rewarding genuine academic effort with rich harmonic fanfares, polyphonic bells, and satisfying acoustic progression.

---

## 2. THE CORE SONIC PALETTE

Quiz-Me! avoids generic stock sound effects and harsh 80s arcade buzzers. Instead, it utilizes a custom-synthesized **Procedural Web Audio API Palette** blending four fundamental acoustic layers:

```
+-------------------------------------------------------------------------+
|                          QUIZ-ME! AUDIO STACK                           |
|                                                                         |
|  [ LAYER 4: Sparkle & Presence ]  (2.5 kHz - 7.5 kHz)                   |
|  - Crystalline overtone bells, chime glissandos, shimmer decay           |
|                                                                         |
|  [ LAYER 3: Body & Melody ]       (400 Hz - 2.2 kHz)                    |
|  - Warm Rhodes electric piano keys, marimba bar strikes, vocal tone     |
|                                                                         |
|  [ LAYER 2: Tactile Transient ]   (800 Hz - 1.6 kHz)                    |
|  - Micro-clicks, mechanical switch pops, snappy card flips (15-40ms)   |
|                                                                         |
|  [ LAYER 1: Sub & Foundation ]    (50 Hz - 250 Hz)                      |
|  - Grounding sub-bass sine pulses, ambient binaural carrier frequencies |
+-------------------------------------------------------------------------+
```

### 2.1 Frequency Architecture & Limiter Ceiling
- **Master Dynamic Limiter**: A dedicated Web Audio `DynamicsCompressorNode` is hardwired directly before the `AudioContext.destination`:
  - **Threshold:** `-12.0 dBFS`
  - **Knee:** `30.0 dB`
  - **Ratio:** `8:1`
  - **Attack Time:** `0.003 seconds` (3 ms instant catch)
  - **Release Time:** `0.250 seconds` (250 ms smooth return)
- **Zero Digital Clipping**: The compressor ensures that simultaneous triggers (e.g. rapid streak correct answers + level up fanfare + ambient rain) never overdrive the output or crackle on mobile speakers.

### 2.2 Synthesis Waveform Guidelines
1. **Pure Sine Waves (`osc.type = 'sine'`):** The foundation of all confirmation tones, modal transitions, and meditative focus tones. Provides low harmonic distortion and zero ear fatigue.
2. **Triangle Waves (`osc.type = 'triangle'`):** Used for wooden mallets, marimba notes, and Rhodes piano emulations. Rich in odd harmonics with steep decay.
3. **Filtered Pulse/Square Waves (`osc.type = 'square'` with Biquad Lowpass at 1400 Hz):** Reserved for subtle UI mechanical switches and Retro Arcade profile modes.
4. **Noise Generators (White/Pink/Brown):** Used exclusively with resonant bandpass filters for tactile card flips, page turns, ambient rain, and quiet library room air.

---

## 3. CHIME MOTIFS & MUSICAL GRAMMAR

Musical intervals convey psychological states. Quiz-Me! employs an explicit interval grammar across all interactions:

### 3.1 The "Scholar Chime" (Root Application Signature)
- **Interval:** Ascending Perfect 5th to Major 9th (`C5` → `G5` → `D6` | `523.25 Hz` → `783.99 Hz` → `1174.66 Hz`)
- **Emotion:** Discovery, enlightenment, clarity of understanding.
- **Application:** App launch, successful cloud sync, certificate generation, curriculum completion.

### 3.2 Quiz Evaluation Grammar

| Event | Musical Structure | Waveform / Timbre | Emotional Objective |
| :--- | :--- | :--- | :--- |
| **Question Answered Correctly (Base)** | Major Triad (`C5` - `E5` - `G5`) arpeggiated over 90ms | Pure Sine + soft marimba harmonic | Instant, satisfying confirmation |
| **Streak Multiplier (2x - 10x+)** | Pentatonic scale climbing (`C5` → `D5` → `E5` → `G5` → `A5` → `C6` → `D6`) | Sine with dynamic frequency-modulation (FM) sparkle | Dopaminergic momentum; feeling "in the zone" |
| **Question Incorrect / Remediate** | Descending Minor 3rd (`E4` → `C#4` | `329.6 Hz` → `277.2 Hz`) with slow 280ms decay | Warm Rhodes electric piano bell (non-buzzer) | **Constructive support**: Never punishing or humiliating |
| **Question Skipped / Flagged** | Flat Fifth neutral interval (`D5` → `Ab4`) with dampening | Soft wooden woodblock click | Neutral, objective navigation cue |
| **Hint Requested** | Quick high double-tap (`A5` → `E6`) | Crystalline bell chime | Helpful, illuminated guidance |
| **Personal Best / 100% Mastery** | Full Lydian Mode Flourish (`C5` - `E5` - `G5` - `B5` - `D6` - `F#6`) | Polyphonic bell glissando + shimmer delay | Grand academic achievement and celebration |

### 3.3 Project Ascension Progression Motifs

| Event | Harmonic Composition | Staggering Delay | Description |
| :--- | :--- | :--- | :--- |
| **XP Gain** | High ping (`G6` - `1567.98 Hz`) | 40ms cooldown | Micro-affirmation for verified study effort |
| **Level Up Celebration** | Eb Major Fanfare (`Eb4` → `Bb4` → `Eb5` → `G5`) | Queued (700ms space) | Triumphant milestone celebration |
| **Academic Rank Promotion** | Polyphonic 4-voice cadence (`F4` + `A4` + `C5` + `F5`) | Queued (900ms space) | Majestic elevation into higher scholar tiers |
| **Achievement Badge Unlock** | Descending-to-Ascending Sparkle Sweep | Queued (750ms space) | Rare, delightful reward moment |
| **Skill Tree Node Mastered** | Rising 3-tone ignition (`E5` → `B5` → `G#6`) | 120ms cooldown | Unlocking mastery in the knowledge dependency graph |
| **Quest Claimed** | Crisp cash-coin chime (`1318 Hz` → `2093 Hz`) | Immediate | Rewarding daily study discipline |

### 3.4 AI Socratic Tutor Acoustics

- **Tutor Activation / Summoning:** Gentle ascending chime (`D5` → `F#5` → `A5`), welcoming the user to 1-on-1 Socratic discussion.
- **Thinking / Processing State:** Gentle low-amplitude rhythmic water-drop pulse (300ms cadence) signaling active Gemini neural synthesis.
- **Response Ready:** Crisp double bell (`F#5` → `C#6`), drawing focus back to the tutor drawer.
- **Voice Mic Active:** Soft warm ascending bubble (`380 Hz` → `720 Hz`).
- **Voice Mic Inactive:** Soft descending bubble (`720 Hz` → `380 Hz`).

---

## 4. FOUR DISTINCT ACOUSTIC SOUND PROFILES

Quiz-Me! adapts to different learner temperaments through 4 selectable sound profiles:

```
+--------------------------------------------------------------------------+
|                       SELECTABLE SOUND PROFILES                          |
|                                                                          |
|  1. MODERN STUDIO (Default)                                              |
|     Clean digital sine-square synthesis, polished software acoustics.    |
|     Best for: Daily general study, classroom use, balanced feedback.     |
|                                                                          |
|  2. CRYSTAL MARIMBA                                                      |
|     Organic wooden mallet strikes, warm acoustic percussive harmonics.   |
|     Best for: Relaxed evening study, natural organic feel.               |
|                                                                          |
|  3. ZEN SINGING BOWL                                                     |
|     Deep resonant overtones, sustained calming rings, zero sharpness.    |
|     Best for: High-stress exam prep, meditation, anxiety reduction.      |
|                                                                          |
|  4. RETRO SYNTH                                                          |
|     Snappy 8-bit pulse waves, playful chiptune arpeggios.                |
|     Best for: Speed arcade rounds, games arena, competitive study.       |
+--------------------------------------------------------------------------+
```

---

## 5. COGNITIVE LOAD & ACCESSIBILITY ENGINEERING

### 5.1 Exam Mode Quiet Protocol (`examModeQuiet = true`)
During formal mock exams (WAEC, JAMB CBT, SAT, GCSE, AP):
- Decorative UI clicks, tabs, card flips, and drawer noises are **automatically silenced**.
- Only high-priority pedagogical audio is permitted:
  - Critical remaining time announcements (5 min, 1 min).
  - Exam completion fanfare.
  - Urgent countdown ticks in speed rounds.
- Reduces anxiety and mimics official exam hall conditions.

### 5.2 Deduplication & Rate Limiting
- **Rapid Button Mashing Protection:** Every sound event ID has a minimum cooldown (e.g. `ui.click` = 40ms, `ascension.achievement` = 300ms).
- If a user rapidly taps an interface element 10 times in 100ms, only the first event plays, completely preventing distorted fluttering.

### 5.3 Cascading Reward Queue (`queueReward`)
- When a quiz completion triggers 3 achievements + 1 level up + 1 quest claim at the exact same millisecond:
  - The engine enqueues each reward in a prioritized buffer.
  - Events are sounded with **700ms intervals**.
  - Prevents noisy acoustic collisions and ensures the learner feels every reward individually.

### 5.4 Acoustic Haptics & Non-Auditory Fallbacks
- For deaf or hard-of-hearing learners:
  - Every audio event is coupled with high-contrast visual cues (toast badges, screen glows, celebratory confetti).
  - Web Vibration API (`navigator.vibrate`) triggers subtle tactile patterns (5ms tick for clicks, 40ms pulse for correct answers).

---

## 6. AMBIENT FOCUS SOUNDSCAPES & BACKGROUND MUSIC

### 6.1 Procedural Focus Noise Generators
1. **432 Hz Alpha Binaural Beat:** Procedural dual-oscillator generating a 432 Hz carrier in one channel and 442 Hz in the opposite channel, inducing a 10 Hz alpha brainwave state for relaxed concentration.
2. **Soft Study Rain:** Filtered pink noise passing through randomized biquad bandpass filters to simulate gentle raindrops against a windowpane.
3. **Warm Pink Noise:** 1/f spectral density noise providing natural psychoacoustic masking against room conversation and background clatter.
4. **Quiet Study Room:** Subdued room tone with subtle high-cut filtering mimicking an empty university library hall.

### 6.2 Background Study Music
Curated public domain and NoCopyrightSounds (NCS) acoustic arrangements (108 BPM default):
- *J.S. Bach — Prelude in C Major (BWV 846)*
- *Erik Satie — Gymnopédie No. 1*
- *Chopin — Nocturne Op. 9 No. 2*
- *Lofi Hip-Hop Study Groove*
- *Tobu & Itro — Cloud 9 / Sunburst (Chill Acoustic Tribute)*
- *Elektronomia — Sky High (Ambient Synth Tribute)*
