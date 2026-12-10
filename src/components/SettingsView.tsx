import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  Volume2,
  VolumeX,
  Type,
  Maximize2,
  Palette,
  Flame,
  Zap,
  Timer,
  ShieldCheck,
  Check,
  RefreshCw,
  Download,
  Upload,
  Trash2,
  Headphones,
  Eye,
  Layers,
  BookOpen,
  GraduationCap,
  Shuffle,
  HelpCircle,
  Clock,
  Gauge,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  Play,
  RotateCcw,
  User as UserIcon,
  Edit3,
  Save,
  Mic,
  Square,
  Music,
  Compass,
  Coins,
  Lock,
  UserCheck,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import {
  useTheme,
  THEME_PRESETS,
  ACCENT_PALETTES,
  FONT_CATALOG,
  ANIMATION_STYLE_CATALOG,
  PARTICLE_PRESET_CATALOG,
  GRAPHICS_MODE_CATALOG,
  UI_STYLE_CATALOG,
  UI_THEME_CATALOG,
  DESIGN_SYSTEM_THEMES,
  UiStyleMode,
  AccentColor,
  FontFamilyChoice,
  CardCornerRadius,
  UiDensity,
  AnimationStyle,
  AnimationIntensity,
  GraphicsQualityMode,
  resolveFontCssFamily,
} from '../context/ThemeContext';
import {
  TYPOGRAPHY_READABILITY_PRESETS,
  TextAlignmentChoice,
} from '../utils/fontEngine';
import { ThemeSystemPreviewCard } from './ThemeSystemPreviewCard';
import { VisualWorldsGallery } from './VisualWorldsGallery';
import { ThemeStudioPanel } from './ThemeStudioPanel';
import { ThemeFullScreenPreviewModal } from './ThemeFullScreenPreviewModal';
import { VisualWorldId } from '../utils/visualWorlds';
import { useAuth } from '../context/AuthContext';
import { resetAllSignedInUsersLevelsInFirestore } from '../services/firestore';
import { FontLibraryStudio } from './customization/FontLibraryStudio';
import { createFreshResetStats } from '../utils/levelingSystem';
import { AssessmentConfig, PersonaType, DifficultyType, UserStats } from '../types/quiz';
import { QuizHistoryRecord } from './HistoryView';
import {
  audioEngine,
  soundFx,
  SOUND_PROFILES,
  SoundProfileType,
  CUSTOM_SOUND_SLOTS_META,
  CustomSoundSlot,
  CustomSoundConfig,
  AmbientSoundscapeMode,
  BG_MUSIC_TRACKS,
  BgMusicTrackId,
  SoundCategory,
  AudioCategoryVolumes,
  SoundEventId,
} from '../utils/audioEngine';
import { speechEngine, SpeechSettings, VOICE_PRESETS, VoicePreset } from '../utils/speech';
import { VoiceCustomizerPanel } from './VoiceCustomizerPanel';
import { UserAvatar } from './UserAvatar';
import { SCHOLAR_AVATARS, AVATAR_BG_GRADIENTS } from './ProfileCustomizationModal';
import { QuizMeIcon } from './icons/QuizMeIcons';
import {
  MascotAvatar,
  MASCOT_CATALOG,
  MASCOT_ACCESSORY_CATALOG,
  MASCOT_THEME_CATALOG,
  MascotMood,
  useMascotPreferences,
  getMascotIconDataUrl,
  downloadCustomMascotDesktopIcon,
  getRecommendedMascotForWorld,
} from './MascotAvatar';
import type { AcademicProfile, PersonalLearningProfile } from '../types/academicProfile';
import {
  getPersonalLearningProfile,
  updatePersonalLearningProfile,
  resetPersonalLearningProfile,
} from '../utils/personalLearningIntelligence';
import { getTutorialPreferences, setShowTutorialOnStartup } from '../utils/tutorialPrefs';
import { AccountSecurityCenter } from './infra/AccountSecurityCenter';
import { AccessibilityAndLocalizationCenter } from './accessibility/AccessibilityAndLocalizationCenter';
import { useAccessibility } from '../context/AccessibilityContext';

type SettingsSection = 'profile' | 'security' | 'appearance' | 'audio_voice' | 'assessment' | 'accessibility' | 'a11y_studio' | 'data';

interface SettingsViewProps {
  assessmentConfig: AssessmentConfig;
  onUpdateAssessmentConfig: (cfg: Partial<AssessmentConfig>) => void;
  persona: PersonaType;
  onPersonaChange: (p: PersonaType) => void;
  stats: UserStats;
  onUpdateStats: (stats: UserStats) => void;
  historyRecords: QuizHistoryRecord[];
  onUpdateHistoryRecords: (records: QuizHistoryRecord[]) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenProfileModal?: () => void;
  onOpenStarterTutorial?: () => void;
  academicProfile?: AcademicProfile | null;
  onOpenAcademicProfileModal?: () => void;
  onOpenIntegrationsCenter?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  assessmentConfig,
  onUpdateAssessmentConfig,
  persona,
  onPersonaChange,
  stats,
  onUpdateStats,
  historyRecords,
  onUpdateHistoryRecords,
  soundEnabled,
  onToggleSound,
  onOpenProfileModal,
  onOpenStarterTutorial,
  academicProfile,
  onOpenAcademicProfileModal,
  onOpenIntegrationsCenter,
}) => {
  const {
    theme,
    resolvedTheme,
    setTheme,
    themeScheduleEnabled,
    setThemeScheduleEnabled,
    themeScheduleLightStart,
    setThemeScheduleLightStart,
    themeScheduleDarkStart,
    setThemeScheduleDarkStart,
    accent,
    setAccent,
    fontFamily,
    setFontFamily,
    uiStyle,
    setUiStyle,
    uiTheme,
    setUiTheme,
    uiDensity,
    setUiDensity,
    cardRadius,
    setCardRadius,
    highContrast,
    setHighContrast,
    reducedMotion,
    setReducedMotion,
    animationStyle,
    setAnimationStyle,
    animationIntensity,
    setAnimationIntensity,
    buttonBounceEnabled,
    setButtonBounceEnabled,
    cardHoverLiftEnabled,
    setCardHoverLiftEnabled,
    cardDecorationsEnabled,
    setCardDecorationsEnabled,
    shuffleCardDecorations,
    mascotAnimationsEnabled,
    setMascotAnimationsEnabled,
    animatedBackgroundsEnabled,
    setAnimatedBackgroundsEnabled,
    decorativeEffectsEnabled,
    setDecorativeEffectsEnabled,
    soundSyncEnabled,
    setSoundSyncEnabled,
    respectOsReducedMotion,
    setRespectOsReducedMotion,
    confettiEnabled,
    setConfettiEnabled,
    particlesEnabled,
    setParticlesEnabled,
    particlePreset,
    setParticlePreset,
    particleDensity,
    setParticleDensity,
    particleSpeed,
    setParticleSpeed,
    particleInteractive,
    setParticleInteractive,
    glowEnabled,
    setGlowEnabled,
    ambientOrbsEnabled,
    setAmbientOrbsEnabled,
    eyeComfortWarmth,
    setEyeComfortWarmth,
    adaptiveDifficultyEnabled,
    setAdaptiveDifficultyEnabled,
    streakShieldAutoEnabled,
    setStreakShieldAutoEnabled,
    graphicsMode,
    setGraphicsMode,
    rtxEnabled,
    setRtxEnabled,
    rtxGlobalIllumination,
    setRtxGlobalIllumination,
    rtxReflections,
    setRtxReflections,
    rtxVolumetricBloom,
    setRtxVolumetricBloom,
    fpsCounterEnabled,
    setFpsCounterEnabled,
    soundVolume,
    setSoundVolume,
    questionLayout,
    setQuestionLayout,
    autoReadQuestions,
    setAutoReadQuestions,
    currentAccentConfig,
    customAccentHex,
    setCustomAccentHex,
    designSystem,
    setDesignSystem,
    currentDesignSystemMeta,
    customFonts,
    importCustomFont,
    removeCustomFont,
    typographyConfig,
    updateTypographyConfig,
    applyTypographyPreset,
    resetTypographyDefaults,
    applyPreset,
    resetAllSettings,
    exportThemeCloudPayload,
    applyCloudThemeSettings,
    activeWorld,
  } = useTheme();

  const [fullScreenPreviewWorldId, setFullScreenPreviewWorldId] = useState<VisualWorldId | null>(null);
  const [fontCategoryFilter, setFontCategoryFilter] = useState<string>('all');
  const [fontUploadError, setFontUploadError] = useState<string | null>(null);
  const [showRoleFonts, setShowRoleFonts] = useState<boolean>(false);
  const [showFontLibraryModal, setShowFontLibraryModal] = useState<boolean>(false);
  const customFontInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleCustomFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFontUploadError(null);
    const res = await importCustomFont(file);
    if (!res.ok) {
      soundFx.playIncorrect();
      setFontUploadError(res.error || 'Could not import font.');
    } else if (res.font) {
      soundFx.playCorrect();
      triggerSaveNotice(`Imported and applied custom font "${res.font.name}"!`);
    }
    e.target.value = '';
  };

  const [activeSection, setActiveSection] = useState<SettingsSection>('appearance');
  const { t: tA11y } = useAccessibility();
  useEffect(() => {
    const openA11yTab = () => setActiveSection('a11y_studio');
    window.addEventListener('quizme-open-a11y-settings', openA11yTab);
    return () => window.removeEventListener('quizme-open-a11y-settings', openA11yTab);
  }, []);
  const [learningProfile, setLearningProfile] = useState<PersonalLearningProfile>(() =>
    getPersonalLearningProfile()
  );
  const [newGoalText, setNewGoalText] = useState('');
  const [confirmResetLearning, setConfirmResetLearning] = useState(false);
  const [currentSoundProfile, setCurrentSoundProfile] = useState<SoundProfileType>(() => soundFx.getSoundProfile());
  const [isFocusHummingPreview, setIsFocusHummingPreview] = useState<boolean>(soundFx.isFocusHumming);
  const [ambientMode, setAmbientMode] = useState<AmbientSoundscapeMode>(soundFx.ambientMode);
  const [bgMusicEnabled, setBgMusicEnabled] = useState<boolean>(soundFx.bgMusicEnabled);
  const [isBgMusicPlaying, setIsBgMusicPlaying] = useState<boolean>(soundFx.isBgMusicPlaying);
  const [bgMusicTrack, setBgMusicTrack] = useState<BgMusicTrackId>(soundFx.bgMusicTrack);
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(soundFx.bgMusicVolume);
  const [categoryVolumes, setCategoryVolumes] = useState<AudioCategoryVolumes>(() => ({ ...soundFx.volumes }));
  const [examModeQuiet, setExamModeQuiet] = useState<boolean>(() => soundFx.examModeQuiet);
  const [hapticClicksEnabled, setHapticClicksEnabled] = useState<boolean>(() => soundFx.hapticClicksEnabled);
  const [voiceCalloutsEnabled, setVoiceCalloutsEnabled] = useState<boolean>(() => soundFx.voiceCalloutsEnabled);

  useEffect(() => {
    const unsub = soundFx.subscribe(() => {
      setBgMusicEnabled(soundFx.bgMusicEnabled);
      setIsBgMusicPlaying(soundFx.isBgMusicPlaying);
      setBgMusicTrack(soundFx.bgMusicTrack);
      setBgMusicVolume(soundFx.bgMusicVolume);
      setCategoryVolumes({ ...soundFx.volumes });
      setExamModeQuiet(soundFx.examModeQuiet);
      setHapticClicksEnabled(soundFx.hapticClicksEnabled);
      setVoiceCalloutsEnabled(soundFx.voiceCalloutsEnabled);
      setCurrentSoundProfile(soundFx.getSoundProfile());
    });
    return () => unsub();
  }, []);
  const [showTutorialOnStartup, setShowTutorialStartupState] = useState<boolean>(
    () => getTutorialPreferences().showOnStartup
  );
  useEffect(() => {
    const syncTutorialPrefs = () => {
      setShowTutorialStartupState(getTutorialPreferences().showOnStartup);
    };
    window.addEventListener('quizme-tutorial-prefs-updated', syncTutorialPrefs);
    return () => window.removeEventListener('quizme-tutorial-prefs-updated', syncTutorialPrefs);
  }, []);
  const [previewMascotMood, setPreviewMascotMood] = useState<MascotMood>('idle');
  const [accessoryCategoryFilter, setAccessoryCategoryFilter] = useState<
    'All' | 'Headwear' | 'Eyewear' | 'Flair' | 'Aura'
  >('All');
  const {
    mascotCharacter,
    mascotTheme,
    mascotAccessory,
    mascotCoins,
    unlockedMascots,
    unlockedAccessories,
    currentMascotMeta,
    currentAccessoryMeta,
    setMascotCharacter,
    setMascotTheme,
    purchaseMascot,
    purchaseAccessory,
  } = useMascotPreferences();

  // Custom Sound Effects State
  const [customSounds, setCustomSounds] = useState<Partial<Record<CustomSoundSlot, CustomSoundConfig>>>(() =>
    soundFx.getCustomSounds()
  );
  const [activeCustomSlotModal, setActiveCustomSlotModal] = useState<CustomSoundSlot | null>(null);
  const [recordingSlot, setRecordingSlot] = useState<CustomSoundSlot | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const customAudioInputRef = React.useRef<HTMLInputElement>(null);
  const [uploadTargetSlot, setUploadTargetSlot] = useState<CustomSoundSlot>('correct');
  const [synthWave, setSynthWave] = useState<OscillatorType>('sine');
  const [synthStartFreq, setSynthStartFreq] = useState<number>(523);
  const [synthEndFreq, setSynthEndFreq] = useState<number>(1046);
  const [synthDurationMs, setSynthDurationMs] = useState<number>(280);
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('quizme_settings_last_saved_at');
    }
    return null;
  });
  const [isSavingAll, setIsSavingAll] = useState<boolean>(false);

  // Profile Customization State in Settings
  const [customKeybinds, setCustomKeybinds] = useState<{
    submitResponse: string;
    moveDownwards: string;
    nextQuestion: string;
    prevQuestion: string;
    toggleHint: string;
    askAiTutor: string;
    speakAnswer: string;
  }>(() => {
    try {
      const saved = localStorage.getItem('quizme_custom_keybinds_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      submitResponse: 'Ctrl + Enter',
      moveDownwards: 'Enter',
      nextQuestion: 'ArrowRight',
      prevQuestion: 'ArrowLeft',
      toggleHint: 'H',
      askAiTutor: 'T',
      speakAnswer: 'M',
    };
  });

  const handleUpdateKeybind = (key: string, val: string) => {
    setCustomKeybinds((prev) => {
      const next = { ...prev, [key]: val };
      localStorage.setItem('quizme_custom_keybinds_v1', JSON.stringify(next));
      window.dispatchEvent(
        new CustomEvent('quizme-settings-mutated', { detail: { source: 'keybinds' } })
      );
      return next;
    });
  };

  useEffect(() => {
    const handleRemoteKeybinds = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && typeof detail === 'object') {
        setCustomKeybinds((prev) => ({ ...prev, ...detail }));
      }
    };
    window.addEventListener('quizme-keybinds-updated', handleRemoteKeybinds);
    return () => window.removeEventListener('quizme-keybinds-updated', handleRemoteKeybinds);
  }, []);
  const { user, userProfile, updateUserProfileInCloud, isGuestMode, signInWithGoogle, logout, exitGuestMode } = useAuth();
  const [profileName, setProfileName] = useState(userProfile?.displayName || user?.displayName || 'Scholar');
  const [profileHeadline, setProfileHeadline] = useState(userProfile?.headline || 'Lifelong Learner');
  const [profileBio, setProfileBio] = useState(userProfile?.bio || 'Curious mind exploring knowledge across disciplines.');
  const [profileGoal, setProfileGoal] = useState(userProfile?.learningGoal || 'Master core concepts and daily recall.');
  const [profileAvatarType, setProfileAvatarType] = useState<'google' | 'icon' | 'custom' | 'mascot'>(
    userProfile?.avatarType || (user?.photoURL ? 'google' : 'mascot')
  );
  const [profileAvatarIcon, setProfileAvatarIcon] = useState(userProfile?.avatarIcon || 'graduation');
  const [profileAvatarBg, setProfileAvatarBg] = useState(userProfile?.avatarBg || 'indigo');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  useEffect(() => {
    if (userProfile) {
      if (userProfile.displayName) setProfileName(userProfile.displayName);
      if (userProfile.headline) setProfileHeadline(userProfile.headline);
      if (userProfile.bio) setProfileBio(userProfile.bio);
      if (userProfile.learningGoal) setProfileGoal(userProfile.learningGoal);
      if (userProfile.avatarType) setProfileAvatarType(userProfile.avatarType);
      if (userProfile.avatarIcon) setProfileAvatarIcon(userProfile.avatarIcon);
      if (userProfile.avatarBg) setProfileAvatarBg(userProfile.avatarBg);
    }
  }, [userProfile]);

  const handleSaveProfileFromSettings = async () => {
    try {
      setIsSavingProfile(true);
      soundFx.playCorrect();
      await updateUserProfileInCloud({
        displayName: profileName.trim() || user?.displayName || 'Scholar',
        headline: profileHeadline.trim() || 'Scholar',
        bio: profileBio.trim(),
        learningGoal: profileGoal.trim(),
        avatarType: profileAvatarType,
        avatarIcon: profileAvatarIcon,
        avatarBg: profileAvatarBg,
        hasCustomizedProfile: true,
      });
      triggerSaveNotice('Scholar Profile successfully updated in Firestore!');
    } catch (err) {
      console.error('Error saving profile in settings:', err);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Speech TTS state
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>(() => speechEngine.getSettings());
  const [isSpeakingTest, setIsSpeakingTest] = useState<boolean>(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  // Interactive Live Preview State
  const [previewSelectedOption, setPreviewSelectedOption] = useState<number | null>(1);
  const [saveBannerText, setSaveBannerText] = useState<string | null>(null);

  // File import ref
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvailableVoices(speechEngine.getVoices());
    const unsubSpeech = speechEngine.subscribeState((speaking) => {
      setIsSpeakingTest(speaking);
    });
    const unsubSettings = speechEngine.subscribeSettings((settings) => {
      setSpeechSettings(settings);
    });
    return () => {
      unsubSpeech();
      unsubSettings();
    };
  }, []);

  const triggerSaveNotice = (msg: string) => {
    setSaveBannerText(msg);
    setTimeout(() => {
      setSaveBannerText(null);
    }, 2800);
  };

  // Unified Save All Settings (Local Snapshot + Cloud Firestore Sync)
  const handleSaveAllSettings = async () => {
    try {
      setIsSavingAll(true);
      soundFx.playCorrect();
      const snapshot = {
        ...exportThemeCloudPayload(),
        theme,
        themeScheduleEnabled,
        themeScheduleLightStart,
        themeScheduleDarkStart,
        accent,
        customAccentHex,
        designSystem,
        fontFamily,
        typographyConfig,
        uiDensity,
        cardRadius,
        highContrast,
        reducedMotion,
        animationStyle,
        animationIntensity,
        buttonBounceEnabled,
        cardHoverLiftEnabled,
        confettiEnabled,
        cardDecorationsEnabled,
        graphicsMode,
        rtxEnabled,
        rtxGlobalIllumination,
        rtxReflections,
        rtxVolumetricBloom,
        glowEnabled,
        ambientOrbsEnabled,
        soundVolume,
        soundEnabled,
        soundProfile: currentSoundProfile,
        questionLayout,
        autoReadQuestions,
        mascotCharacter,
        mascotTheme,
        persona,
        assessmentConfig,
        speechSettings,
      };
      const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      localStorage.setItem('quizme_saved_settings_snapshot_v1', JSON.stringify(snapshot));
      localStorage.setItem('quizme_settings_last_saved_at', timeLabel);
      setLastSavedTimestamp(timeLabel);

      if (user) {
        await updateUserProfileInCloud({
          displayName: profileName.trim() || user?.displayName || 'Scholar',
          headline: profileHeadline.trim() || 'Scholar',
          bio: profileBio.trim(),
          learningGoal: profileGoal.trim(),
          avatarType: profileAvatarType,
          avatarIcon: profileAvatarIcon,
          avatarBg: profileAvatarBg,
          hasCustomizedProfile: true,
          assessmentConfig,
          savedSettings: snapshot,
        });
      }
      triggerSaveNotice('All settings & preferences saved locally and synced to cloud!');
    } catch (err) {
      console.warn('Settings save notice:', err);
      triggerSaveNotice('All settings saved to device storage!');
    } finally {
      setIsSavingAll(false);
    }
  };

  const handleRestoreSavedSnapshot = () => {
    const raw = localStorage.getItem('quizme_saved_settings_snapshot_v1');
    if (!raw) {
      triggerSaveNotice('No saved snapshot found yet — click Save All Changes first!');
      return;
    }
    try {
      const snap = JSON.parse(raw);
      applyCloudThemeSettings(snap);
      if (snap.theme) setTheme(snap.theme);
      if (typeof snap.themeScheduleEnabled === 'boolean') setThemeScheduleEnabled(snap.themeScheduleEnabled);
      if (snap.themeScheduleLightStart) setThemeScheduleLightStart(snap.themeScheduleLightStart);
      if (snap.themeScheduleDarkStart) setThemeScheduleDarkStart(snap.themeScheduleDarkStart);
      if (typeof snap.customAccentHex === 'string') setCustomAccentHex(snap.customAccentHex);
      if (snap.designSystem) setDesignSystem(snap.designSystem);
      if (snap.accent) setAccent(snap.accent);
      if (snap.fontFamily) setFontFamily(snap.fontFamily);
      if (snap.typographyConfig) updateTypographyConfig(snap.typographyConfig);
      if (snap.uiDensity) setUiDensity(snap.uiDensity);
      if (snap.cardRadius) setCardRadius(snap.cardRadius);
      if (typeof snap.highContrast === 'boolean') setHighContrast(snap.highContrast);
      if (typeof snap.reducedMotion === 'boolean') setReducedMotion(snap.reducedMotion);
      if (snap.animationStyle) setAnimationStyle(snap.animationStyle);
      if (snap.animationIntensity) setAnimationIntensity(snap.animationIntensity);
      if (typeof snap.buttonBounceEnabled === 'boolean') setButtonBounceEnabled(snap.buttonBounceEnabled);
      if (typeof snap.cardHoverLiftEnabled === 'boolean') setCardHoverLiftEnabled(snap.cardHoverLiftEnabled);
      if (typeof snap.confettiEnabled === 'boolean') setConfettiEnabled(snap.confettiEnabled);
      if (typeof snap.cardDecorationsEnabled === 'boolean') setCardDecorationsEnabled(snap.cardDecorationsEnabled);
      if (snap.graphicsMode) setGraphicsMode(snap.graphicsMode);
      if (typeof snap.rtxEnabled === 'boolean') setRtxEnabled(snap.rtxEnabled);
      if (typeof snap.rtxGlobalIllumination === 'boolean') setRtxGlobalIllumination(snap.rtxGlobalIllumination);
      if (typeof snap.rtxReflections === 'boolean') setRtxReflections(snap.rtxReflections);
      if (typeof snap.rtxVolumetricBloom === 'boolean') setRtxVolumetricBloom(snap.rtxVolumetricBloom);
      if (typeof snap.glowEnabled === 'boolean') setGlowEnabled(snap.glowEnabled);
      if (typeof snap.ambientOrbsEnabled === 'boolean') setAmbientOrbsEnabled(snap.ambientOrbsEnabled);
      if (typeof snap.soundVolume === 'number') setSoundVolume(snap.soundVolume);
      if (snap.soundProfile) {
        setCurrentSoundProfile(snap.soundProfile);
        soundFx.setSoundProfile(snap.soundProfile);
      }
      if (snap.questionLayout) setQuestionLayout(snap.questionLayout);
      if (typeof snap.autoReadQuestions === 'boolean') setAutoReadQuestions(snap.autoReadQuestions);
      if (snap.mascotCharacter) setMascotCharacter(snap.mascotCharacter);
      if (snap.mascotTheme) setMascotTheme(snap.mascotTheme);
      if (snap.persona) onPersonaChange(snap.persona);
      if (snap.assessmentConfig) onUpdateAssessmentConfig(snap.assessmentConfig);
      soundFx.playCorrect();
      triggerSaveNotice('Restored your last saved settings snapshot!');
    } catch {
      triggerSaveNotice('Could not restore snapshot.');
    }
  };

  // Support Ctrl+S / Cmd+S inside SettingsView
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveAllSettings();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Custom Sound File Upload Handler
  const handleCustomAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      triggerSaveNotice('Please choose an audio clip under 2.5 MB for instant playback.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const cfg: CustomSoundConfig = {
        slot: uploadTargetSlot,
        name: file.name.replace(/\.[^/.]+$/, '').slice(0, 28),
        enabled: true,
        sourceType: 'upload',
        dataUrl,
        updatedAt: new Date().toISOString(),
      };
      soundFx.setCustomSound(uploadTargetSlot, cfg);
      setCustomSounds(soundFx.getCustomSounds());
      soundFx.playCustomSoundSlot(uploadTargetSlot, true);
      triggerSaveNotice(`Uploaded custom sound "${cfg.name}" for ${uploadTargetSlot}!`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Custom Sound Microphone Recorder (up to 4 seconds)
  const handleToggleMicRecordSlot = async (slot: CustomSoundSlot) => {
    if (recordingSlot === slot && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingSlot(null);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      mediaRecorderRef.current = recorder;
      setRecordingSlot(slot);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          const cfg: CustomSoundConfig = {
            slot,
            name: `Mic Recording (${new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' })})`,
            enabled: true,
            sourceType: 'mic',
            dataUrl,
            updatedAt: new Date().toISOString(),
          };
          soundFx.setCustomSound(slot, cfg);
          setCustomSounds(soundFx.getCustomSounds());
          soundFx.playCustomSoundSlot(slot, true);
          triggerSaveNotice(`Saved microphone sound effect for ${slot}!`);
        };
        reader.readAsDataURL(blob);
        setRecordingSlot(null);
      };

      recorder.start();
      setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, 3500);
    } catch {
      triggerSaveNotice('Microphone permission is required to record custom sound effects.');
      setRecordingSlot(null);
    }
  };

  // Save Custom Synth Tone to Slot
  const handleSaveCustomSynthToSlot = (slot: CustomSoundSlot) => {
    const cfg: CustomSoundConfig = {
      slot,
      name: `Custom ${synthWave.toUpperCase()} (${synthStartFreq}Hz→${synthEndFreq}Hz)`,
      enabled: true,
      sourceType: 'synth',
      synth: {
        waveform: synthWave,
        startFreq: synthStartFreq,
        endFreq: synthEndFreq,
        durationMs: synthDurationMs,
      },
      updatedAt: new Date().toISOString(),
    };
    soundFx.setCustomSound(slot, cfg);
    setCustomSounds(soundFx.getCustomSounds());
    soundFx.playCustomSoundSlot(slot, true);
    setActiveCustomSlotModal(null);
    triggerSaveNotice(`Saved custom synth effect for ${slot}!`);
  };

  // Export data as JSON
  const handleExportData = () => {
    soundFx.playClick();
    const exportPayload = {
      app: 'Quiz Me!',
      version: '2.5',
      exportDate: new Date().toISOString(),
      persona,
      stats,
      assessmentConfig,
      historyRecords,
      themeSettings: {
        theme,
        accent,
        fontFamily,
        uiDensity,
        cardRadius,
        highContrast,
        reducedMotion,
        confettiEnabled,
        soundVolume,
        autoReadQuestions,
      },
    };

    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `quizme-backup-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    triggerSaveNotice('All profile stats & quiz history exported successfully!');
  };

  // Import JSON backup
  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);

        if (parsed.stats) onUpdateStats(parsed.stats);
        if (parsed.historyRecords && Array.isArray(parsed.historyRecords)) {
          onUpdateHistoryRecords(parsed.historyRecords);
        }
        if (parsed.assessmentConfig) {
          onUpdateAssessmentConfig(parsed.assessmentConfig);
        }
        if (parsed.persona) {
          onPersonaChange(parsed.persona);
        }
        if (parsed.themeSettings) {
          if (parsed.themeSettings.theme) setTheme(parsed.themeSettings.theme);
          if (parsed.themeSettings.accent) setAccent(parsed.themeSettings.accent);
          if (parsed.themeSettings.fontFamily) setFontFamily(parsed.themeSettings.fontFamily);
          if (parsed.themeSettings.cardRadius) setCardRadius(parsed.themeSettings.cardRadius);
          if (parsed.themeSettings.uiDensity) setUiDensity(parsed.themeSettings.uiDensity);
        }

        soundFx.playCorrect();
        triggerSaveNotice('Backup imported and profile state restored!');
      } catch (err) {
        soundFx.playIncorrect();
        triggerSaveNotice('Invalid JSON backup file. Please verify the format.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleTestSpeech = () => {
    if (isSpeakingTest) {
      speechEngine.stop();
      setIsSpeakingTest(false);
    } else {
      speechEngine.speak(
        `Welcome to Quiz Me! You have selected the ${currentAccentConfig.name} theme with crisp dynamic feedback.`,
        { id: 'preview_tts_test' }
      );
    }
  };

  const isChallengeMode = assessmentConfig.challengeMode ?? false;
  const challengeTimer = assessmentConfig.challengeTimerSeconds ?? 15;

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Toast Notification Banner */}
      {saveBannerText && (
        <div
          className="fixed bottom-24 md:bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border animate-in slide-in-from-bottom-4 duration-200"
          style={{
            backgroundColor: 'var(--qm-card)',
            borderColor: 'var(--qm-primary)',
            color: 'var(--qm-text)',
          }}
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          <span className="text-xs font-bold">{saveBannerText}</span>
        </div>
      )}

      {/* Clean Settings Header + Section Navigation */}
      <div
        className="rounded-3xl border p-5 sm:p-6 space-y-4 shadow-xs"
        style={{
          backgroundColor: 'var(--qm-card)',
          borderColor: 'var(--qm-border)',
          color: 'var(--qm-text)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="p-2.5 rounded-xl border shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-surface))',
                borderColor: 'color-mix(in srgb, var(--qm-primary) 30%, var(--qm-border))',
                color: 'var(--qm-primary-text)',
              }}
            >
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-tight" style={{ color: 'var(--qm-text)' }}>
                  Settings &amp; Studio
                </h1>
                <span className="text-xs font-medium tabular-nums" style={{ color: 'var(--qm-primary-text)' }}>
                  · Live Reactive
                  {lastSavedTimestamp ? ` · Saved ${lastSavedTimestamp}` : ''}
                </span>
              </div>
              <p className="text-xs" style={{ color: 'var(--qm-text-secondary)' }}>
                Customize themes, visual effects, mascots, audio synthesis, adaptive difficulty, and progression.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenStarterTutorial && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenStarterTutorial();
                }}
                className="flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap hover:brightness-95"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-card))',
                  borderColor: 'color-mix(in srgb, var(--qm-primary) 30%, var(--qm-border))',
                  color: 'var(--qm-primary-text)',
                }}
              >
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tutorial</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRestoreSavedSnapshot}
              className="flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
              title="Revert to your last saved settings snapshot"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restore</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetAllSettings();
                triggerSaveNotice('Default theme & settings restored.');
              }}
              className="flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap hover:brightness-95"
              style={{
                backgroundColor: 'var(--qm-surface)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Defaults</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAllSettings}
              disabled={isSavingAll}
              className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-extrabold shadow-xs transition-all hover:brightness-110 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--qm-button)',
                color: 'var(--qm-button-ink)',
              }}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingAll ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

        {/* Main Settings Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pt-3 border-t" style={{ borderColor: 'var(--qm-border)' }}>
          {[
            { id: 'appearance' as SettingsSection, label: tA11y('settings.tab.appearance'), icon: Palette },
            { id: 'a11y_studio' as SettingsSection, label: tA11y('settings.tab.accessibility'), icon: Eye },
            { id: 'accessibility' as SettingsSection, label: tA11y('settings.tab.fx'), icon: Sparkles },
            { id: 'profile' as SettingsSection, label: tA11y('settings.tab.profile'), icon: UserIcon },
            { id: 'security' as SettingsSection, label: tA11y('settings.tab.security'), icon: ShieldCheck },
            { id: 'audio_voice' as SettingsSection, label: tA11y('settings.tab.audio'), icon: Volume2 },
            { id: 'assessment' as SettingsSection, label: tA11y('settings.tab.assessment'), icon: GraduationCap },
            { id: 'data' as SettingsSection, label: tA11y('settings.tab.data'), icon: Download },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveSection(tab.id);
                }}
                className="flex items-center gap-1.5 h-9 px-3.5 font-bold text-xs rounded-xl border transition-all whitespace-nowrap cursor-pointer"
                style={
                  isActive
                    ? {
                        backgroundColor: 'var(--qm-button)',
                        borderColor: 'var(--qm-button)',
                        color: 'var(--qm-button-ink)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        borderColor: 'transparent',
                        color: 'var(--qm-text-secondary)',
                      }
                }
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Natural-Flow Settings Active Section Viewport */}
      <div className="space-y-6">
        {activeSection === 'a11y_studio' && (
          <AccessibilityAndLocalizationCenter onNotice={triggerSaveNotice} />
        )}

        {activeSection === 'appearance' && (
          <div className="space-y-5">
            {/* 11 DUAL-MODE VISUAL WORLDS GALLERY + FULL-SCREEN LIVE PREVIEW */}
            <VisualWorldsGallery
              onOpenFullPreview={(worldId) => setFullScreenPreviewWorldId(worldId)}
              onNotice={triggerSaveNotice}
            />

            {/* ADVANCED THEME STUDIO (14 Colors, Gradients, 12 Component Dials, Custom Fonts & Saved Library) */}
            <ThemeStudioPanel onNotice={triggerSaveNotice} />

            {/* 7 DISTINCT DESIGN SYSTEMS GALLERY */}
            <div
              className="p-5 rounded-3xl border space-y-4 shadow-2xs"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--qm-primary-text)' }}>
                    7 Complete Product Design Systems
                  </span>
                  <h3 className="text-base font-black" style={{ color: 'var(--qm-text)' }}>
                    Design System Architecture (Layout · Typography · Surfaces · Navigation)
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                    Each system transforms desktop navigation structure, typography pairing, border chemistry, and canvas atmosphere across the entire app and persists automatically.
                  </p>
                </div>
                <span
                  className="px-3 py-1 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--qm-primary) 10%, var(--qm-surface))',
                    borderColor: 'color-mix(in srgb, var(--qm-primary) 30%, var(--qm-border))',
                    color: 'var(--qm-primary-text)',
                  }}
                >
                  Active: {currentDesignSystemMeta.name} ({currentDesignSystemMeta.navLabel})
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                {DESIGN_SYSTEM_THEMES.map((sys) => (
                  <ThemeSystemPreviewCard
                    key={sys.id}
                    meta={sys}
                    isSelected={designSystem === sys.id}
                    onSelect={() => {
                      soundFx.playPop();
                      setDesignSystem(sys.id);
                      triggerSaveNotice(`Applied ${sys.name} Design System (${sys.navLabel})`);
                    }}
                  />
                ))}
              </div>
            </div>

            {/* 5 UI STYLES SELECTOR: 3D, Modern, Legacy, Playful, Default */}
            <div
              className="p-5 rounded-3xl border space-y-3 shadow-2xs"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--qm-primary-text)' }}>
                    Global Interface Architecture
                  </span>
                  <h3 className="text-base font-black" style={{ color: 'var(--qm-text)' }}>
                    UI Style Engine (3D · Modern · Legacy · Playful · Default)
                  </h3>
                </div>
                <span className="text-xs font-bold" style={{ color: 'var(--qm-text-muted)' }}>
                  Active: {UI_STYLE_CATALOG.find((s) => s.id === uiStyle)?.name || 'Default'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-stretch">
                {UI_STYLE_CATALOG.map((styleItem) => {
                  const isCurrentStyle = uiStyle === styleItem.id;
                  return (
                    <button
                      key={styleItem.id}
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setUiStyle(styleItem.id);
                        triggerSaveNotice(`Switched UI Style to ${styleItem.name}`);
                      }}
                      className="h-full p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2"
                      style={{
                        backgroundColor: isCurrentStyle
                          ? 'color-mix(in srgb, var(--qm-primary) 12%, var(--qm-card))'
                          : 'var(--qm-surface)',
                        borderColor: isCurrentStyle ? 'var(--qm-primary)' : 'var(--qm-border)',
                        borderWidth: isCurrentStyle ? '2px' : '1px',
                        color: 'var(--qm-text)',
                      }}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black" style={{ color: 'var(--qm-text)' }}>
                            {styleItem.name}
                          </span>
                          <span className="text-[10px] font-bold" style={{ color: 'var(--qm-primary-text)' }}>
                            {styleItem.badge}
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug" style={{ color: 'var(--qm-text-muted)' }}>
                          {styleItem.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RTX & Glow Lighting Quick Controls (Turned OFF by default) */}
            <div
              className="p-5 rounded-3xl border space-y-4 shadow-2xs"
              style={{
                backgroundColor: 'var(--qm-card)',
                borderColor: 'var(--qm-border)',
                color: 'var(--qm-text)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--qm-primary-text)' }}>
                    Lighting &amp; Shaders
                  </span>
                  <h3 className="text-base font-black" style={{ color: 'var(--qm-text)' }}>
                    RTX Lighting &amp; Luminous Glow
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--qm-text-muted)' }}>
                    Both effects are turned off by default for crisp speed. Enable either anytime for ray-traced lighting or ambient glow.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setActiveSection('accessibility');
                  }}
                  className="h-9 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap hover:brightness-95"
                  style={{
                    backgroundColor: 'var(--qm-surface)',
                    borderColor: 'var(--qm-border)',
                    color: 'var(--qm-text)',
                  }}
                >
                  Open Full RTX &amp; Glow Studio
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                <div
                  className={`flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all ${
                    rtxEnabled && graphicsMode !== 'simple'
                      ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30'
                      : ''
                  }`}
                  style={
                    !(rtxEnabled && graphicsMode !== 'simple')
                      ? { backgroundColor: 'var(--qm-surface)', borderColor: 'var(--qm-border)' }
                      : undefined
                  }
                >
                  <div>
                    <div className="text-sm font-black text-slate-900 dark:text-white">
                      RTX Ray-Traced Lighting
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Dynamic cursor spotlight, specular glass rims, and volumetric bloom shafts.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rtxEnabled && graphicsMode !== 'simple'}
                    aria-label="Toggle RTX Lighting"
                    onClick={() => {
                      soundFx.playPop();
                      const next = !rtxEnabled;
                      setRtxEnabled(next);
                      if (next && graphicsMode === 'simple') setGraphicsMode('performance');
                      triggerSaveNotice(next ? 'RTX Lighting Enabled!' : 'RTX Lighting Turned Off.');
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                      rtxEnabled && graphicsMode !== 'simple'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {rtxEnabled && graphicsMode !== 'simple' ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div
                  className={`flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all ${
                    glowEnabled && graphicsMode !== 'simple'
                      ? 'border-violet-400 bg-violet-50/60 dark:bg-violet-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                  }`}
                >
                  <div>
                    <div className="text-sm font-black text-slate-900 dark:text-white">
                      Glow &amp; Ambient Aura
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Soft luminous card halos, hero edge glow, and ambient workspace lighting.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={glowEnabled && graphicsMode !== 'simple'}
                    aria-label="Toggle Glow Effects"
                    onClick={() => {
                      soundFx.playPop();
                      const next = !glowEnabled;
                      setGlowEnabled(next);
                      if (next && graphicsMode === 'simple') setGraphicsMode('medium');
                      triggerSaveNotice(next ? 'Glow Effects Enabled!' : 'Glow Effects Turned Off.');
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                      glowEnabled && graphicsMode !== 'simple'
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {glowEnabled && graphicsMode !== 'simple' ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>

            {/* CUSTOM KEYBINDS EDITOR */}
            <div className="p-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Custom Keybinds & Controls
                  </span>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Keyboard Shortcuts Configuration (Ctrl+Enter Submit · Enter Move Downwards)
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { key: 'submitResponse', label: 'Submit Response' },
                  { key: 'moveDownwards', label: 'Move Downwards / Next Option' },
                  { key: 'nextQuestion', label: 'Next Question' },
                  { key: 'prevQuestion', label: 'Previous Question' },
                  { key: 'toggleHint', label: 'Toggle Hint' },
                  { key: 'askAiTutor', label: 'Open AI Tutor' },
                  { key: 'speakAnswer', label: 'Voice Microphone' },
                ].map((kb) => (
                  <div
                    key={kb.key}
                    className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col gap-1.5"
                  >
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {kb.label}
                    </label>
                    <input
                      type="text"
                      value={(customKeybinds as any)[kb.key] || ''}
                      onChange={(e) => handleUpdateKeybind(kb.key, e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-black text-indigo-600 dark:text-indigo-400"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>One-Click Aesthetic Presets</span>
              </label>
              <span className="text-[11px] text-slate-400">Instant full-app restyle</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {THEME_PRESETS.map((p) => {
                const isSelected =
                  theme === p.theme &&
                  accent === p.accent &&
                  fontFamily === p.fontFamily &&
                  uiDensity === p.uiDensity &&
                  cardRadius === p.cardRadius;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      applyPreset(p.id);
                      triggerSaveNotice(`Applied preset: ${p.name}`);
                    }}
                    className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 group ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <QuizMeIcon name={p.icon} className="w-5 h-5" />
                      {isSelected && (
                        <span className="w-2 h-2 rounded-full bg-indigo-500" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[10px] text-slate-400 capitalize">
                        {p.theme} · {p.accent}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            </div>
          </div>
        )}

      {/* Section 0: Scholar Profile & Identity Customization */}
      {activeSection === 'profile' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Top Preview Card */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center md:items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <UserAvatar
                displayName={profileName}
                photoURL={profileAvatarType === 'google' ? (user?.photoURL || null) : null}
                avatarType={profileAvatarType}
                avatarIcon={profileAvatarIcon}
                avatarBg={profileAvatarBg}
                size="xl"
              />
              <div className="text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {profileName || 'Scholar'}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                    {persona}
                  </span>
                </div>
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                  {profileHeadline || 'Scholar'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md italic">
                  &ldquo;{profileBio || 'Dedicated to learning & mastery.'}&rdquo;
                </p>
                <div className="mt-3 flex items-center justify-center sm:justify-start gap-3 text-xs text-slate-500">
                  <span>Level {stats.level}</span>
                  <span>•</span>
                  <span>{stats.xp} XP</span>
                  <span>•</span>
                  <span>{stats.streak} Days Streak</span>
                </div>
              </div>
            </div>

            {onOpenProfileModal && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenProfileModal();
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>Launch Profile Modal</span>
              </button>
            )}
          </div>

          {/* Academic Level & Curriculum Calibration Card */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-indigo-200 dark:border-indigo-800/70 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Academic Level &amp; Curriculum Calibration
                </span>
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {academicProfile?.isConfigured
                  ? `${academicProfile.subLevelLabel} · ${academicProfile.curriculum}`
                  : 'Not yet configured'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {academicProfile?.isConfigured
                  ? `Country: ${academicProfile.country} · Exam System: ${academicProfile.examSystem}`
                  : 'Configure your academic level, country, curriculum, and exam board so every question and tutor explanation matches your level.'}
              </p>
            </div>
            {onOpenAcademicProfileModal && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenAcademicProfileModal();
                }}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shadow-xs transition-all cursor-pointer shrink-0"
              >
                Change Academic Level
              </button>
            )}
          </div>

          {/* Personal Learning Intelligence Profile Card */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  Personal Learning Intelligence Profile
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Distinguishes temporary slips from persistent conceptual gaps across {learningProfile.studiedTopics.length} studied topics.
                </p>
              </div>
              {confirmResetLearning ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const cleared = resetPersonalLearningProfile(true);
                      setLearningProfile(cleared);
                      setConfirmResetLearning(false);
                      soundFx.playClick();
                      triggerSaveNotice('Personal learning intelligence reset.');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetLearning(false)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetLearning(true)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-600 cursor-pointer"
                >
                  Reset Learning Profile
                </button>
              )}
            </div>

            {/* Tracked Subjects & Topic States */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-black uppercase text-slate-400">Subjects Studied</div>
                <div className="font-bold text-slate-800 dark:text-slate-100 mt-1">
                  {learningProfile.subjects.length > 0 ? learningProfile.subjects.join(', ') : 'None recorded yet'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <div className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400">Mastered Topics</div>
                <div className="font-bold text-emerald-900 dark:text-emerald-200 mt-1">
                  {Object.values(learningProfile.topicStates || {})
                    .filter((t) => t.masteryStatus === 'mastered')
                    .map((t) => t.topic)
                    .join(', ') || 'Keep practicing!'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <div className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-400">Persistent Conceptual Gaps</div>
                <div className="font-bold text-amber-900 dark:text-amber-200 mt-1">
                  {learningProfile.areasOfDifficulty.length > 0 ? learningProfile.areasOfDifficulty.join(', ') : 'No persistent gaps'}
                </div>
              </div>
            </div>

            {/* Editable Learning Objectives */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                Active Learning Objectives
              </label>
              <div className="flex flex-wrap gap-1.5">
                {learningProfile.learningObjectives.map((goal, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-bold text-indigo-700 dark:text-indigo-300"
                  >
                    <span>{goal}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = updatePersonalLearningProfile({
                          learningObjectives: learningProfile.learningObjectives.filter((_, i) => i !== idx),
                        });
                        setLearningProfile(updated);
                      }}
                      className="text-indigo-400 hover:text-rose-500 cursor-pointer"
                      aria-label={`Remove goal ${goal}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGoalText}
                  onChange={(e) => setNewGoalText(e.target.value)}
                  placeholder="Add a learning objective (e.g. Master stoichiometry calculations)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newGoalText.trim();
                    if (!clean) return;
                    const updated = updatePersonalLearningProfile({
                      learningObjectives: Array.from(new Set([...learningProfile.learningObjectives, clean])),
                    });
                    setLearningProfile(updated);
                    setNewGoalText('');
                    soundFx.playSelect();
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Add Goal
                </button>
              </div>
            </div>
          </div>

          {/* Detailed Customization Form */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Identity & Bio */}
            <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Identity & Bio
              </h3>
              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  maxLength={36}
                  placeholder="e.g. Alex Chen"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Academic Headline / Field
                </label>
                <input
                  type="text"
                  value={profileHeadline}
                  onChange={(e) => setProfileHeadline(e.target.value)}
                  maxLength={50}
                  placeholder="e.g. Computer Science Undergrad"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 mb-2"
                />
                <div className="flex flex-wrap gap-1.5">
                  {['CS Undergrad', 'Pre-Med', 'AP Scholar', 'Lifelong Learner', 'Educator'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setProfileHeadline(chip);
                      }}
                      className="px-2 py-0.5 rounded-lg text-[11px] bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-600 dark:text-slate-400 hover:text-indigo-600 cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Primary Learning Goal
                </label>
                <input
                  type="text"
                  value={profileGoal}
                  onChange={(e) => setProfileGoal(e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Ace upcoming semester exams"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Personal Motto / Bio ({profileBio.length}/160)
                </label>
                <textarea
                  value={profileBio}
                  onChange={(e) => setProfileBio(e.target.value)}
                  maxLength={160}
                  rows={2}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Avatar Selection */}
            <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  Avatar Identity
                </h3>
                <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setProfileAvatarType('mascot');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      profileAvatarType === 'mascot'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    My Mascot
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setProfileAvatarType('icon');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      profileAvatarType === 'icon'
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Emoji Badge
                  </button>
                  {user?.photoURL && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setProfileAvatarType('google');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                        profileAvatarType === 'google'
                          ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Google Photo
                    </button>
                  )}
                </div>
              </div>

              {profileAvatarType === 'icon' ? (
                <>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                    {SCHOLAR_AVATARS.map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setProfileAvatarIcon(av.id);
                        }}
                        className={`flex flex-col items-center p-1.5 rounded-xl cursor-pointer transition-all ${
                          profileAvatarIcon === av.emoji || profileAvatarIcon === av.id
                            ? 'border border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 scale-105'
                            : 'hover:bg-white dark:hover:bg-slate-800'
                        }`}
                        title={av.label}
                      >
                        <QuizMeIcon name={av.emoji} className="w-5 h-5" />
                        <span className="text-[9px] text-slate-500 truncate max-w-full">{av.label}</span>
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                      Avatar Aura Color
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_BG_GRADIENTS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setProfileAvatarBg(g.id);
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                            profileAvatarBg === g.id
                              ? `${g.border} bg-white dark:bg-slate-800 ${g.text} shadow-xs`
                              : 'border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full bg-gradient-to-tr ${g.gradient}`} />
                          <span>{g.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-3">
                  <img
                    src={user?.photoURL || ''}
                    alt="Google Profile"
                    className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Using Google Account Photo
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Automatically synced from {user?.email || 'your Google account'}.
                    </p>
                  </div>
                </div>
              )}

              {/* Persona selection */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  Default Role Persona
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onPersonaChange('Student');
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      persona === 'Student'
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Student Persona
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onPersonaChange('Teacher');
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      persona === 'Teacher'
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Teacher Persona
                  </button>
                </div>
              </div>

              {/* Save Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleSaveProfileFromSettings}
                  disabled={isSavingProfile}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white font-bold text-xs shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSavingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 1: Appearance & Theme Studio */}
      {activeSection === 'appearance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Controls Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* Mascot Companion Character, Unique Poses, Accessories & Desktop/Website Icon Studio */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-500" />
                  <span>Mascot &amp; Accessory Studio ({MASCOT_CATALOG.length} Mascots · {MASCOT_ACCESSORY_CATALOG.length - 1} Accessories)</span>
                </label>
                <div className="flex items-center gap-2">
                  {(() => {
                    const pairedMascot = getRecommendedMascotForWorld(activeWorld);
                    if (pairedMascot.id === mascotCharacter) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const res = purchaseMascot(pairedMascot.id);
                          soundFx.playSelect();
                          triggerSaveNotice(res.message);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 transition-colors cursor-pointer"
                      >
                        Equip World Companion ({pairedMascot.name})
                      </button>
                    );
                  })()}
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-black bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-700/60 tabular-nums">
                    <Coins className="w-3.5 h-3.5 text-amber-500" />
                    {mascotCoins} Mascot Coins
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Each mascot belongs to a distinct archetype with its own species silhouette and anatomically fitted accessory anchors! Earn <strong>Mascot Coins</strong> by scoring 80%+ on quizzes (<strong>100% Perfect = +8 Coins</strong>).
              </p>

              {/* 10 Mascot Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {MASCOT_CATALOG.map((m) => {
                  const isSelected = mascotCharacter === m.id;
                  const isUnlocked = unlockedMascots.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const res = purchaseMascot(m.id);
                        if (res.success) {
                          soundFx.playPop();
                        } else {
                          soundFx.playClick();
                        }
                        triggerSaveNotice(res.message);
                      }}
                      className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center justify-between gap-1.5 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20 shadow-xs'
                          : isUnlocked
                          ? 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60'
                          : 'border-amber-200/80 dark:border-amber-900/50 bg-amber-50/30 dark:bg-slate-900/40'
                      }`}
                    >
                      <MascotAvatar
                        character={m.id}
                        theme={isSelected ? mascotTheme : m.defaultTheme}
                        accessory={isSelected ? mascotAccessory : m.defaultAccessory || 'none'}
                        mood={isSelected ? previewMascotMood : 'idle'}
                        size="sm"
                        interactive={false}
                      />
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {m.name}
                        </div>
                        <div className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold leading-tight mt-0.5">
                          {m.category}
                        </div>
                        {!isUnlocked ? (
                          <span className="mt-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 tabular-nums">
                            <Lock className="w-2.5 h-2.5" />
                            {m.costCoins} Coins
                          </span>
                        ) : (
                          <span className="mt-1 inline-block text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                            {isSelected ? 'Equipped' : 'Unlocked'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Mascot Accessories Grid with Category Filter */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                  <span>Fitted Accessories ({MASCOT_ACCESSORY_CATALOG.length - 1} Wearables)</span>
                  <span className="text-indigo-600 dark:text-indigo-400">
                    Wearing: {currentAccessoryMeta.name}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['All', 'Headwear', 'Eyewear', 'Flair', 'Aura'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setAccessoryCategoryFilter(cat);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        accessoryCategoryFilter === cat
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {MASCOT_ACCESSORY_CATALOG.filter(
                    (acc) =>
                      accessoryCategoryFilter === 'All' ||
                      acc.category === accessoryCategoryFilter ||
                      acc.id === 'none'
                  ).map((acc) => {
                    const isUnlocked = unlockedAccessories.includes(acc.id);
                    const isSelected = mascotAccessory === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          const res = purchaseAccessory(acc.id);
                          if (res.success) {
                            soundFx.playPop();
                          } else {
                            soundFx.playClick();
                          }
                          triggerSaveNotice(res.message);
                        }}
                        className={`flex flex-col items-start p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-1 ring-indigo-500/30'
                            : isUnlocked
                            ? 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:border-amber-400'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <QuizMeIcon name={acc.previewEmoji} className="w-4 h-4 shrink-0" />
                          {!isUnlocked ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 tabular-nums">
                              <Coins className="w-2.5 h-2.5 text-amber-500" />
                              {acc.costCoins}
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                              {isSelected ? 'Equipped' : 'Owned'}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-slate-900 dark:text-white mt-1 truncate max-w-full">
                          {acc.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Mascot Details + Set as Profile Picture + Website/Desktop Icon Sync */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row items-center gap-4">
                <div className="shrink-0">
                  <MascotAvatar
                    character={mascotCharacter}
                    theme={mascotTheme}
                    accessory={mascotAccessory}
                    mood={previewMascotMood}
                    size="md"
                  />
                </div>
                <div className="flex-1 space-y-3 text-center sm:text-left w-full">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-slate-900 dark:text-white">
                        {currentMascotMeta.title} • {currentMascotMeta.uniquePose}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {currentMascotMeta.tagline} • Wearing: {currentAccessoryMeta.name}
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          soundFx.playComplete();
                          setProfileAvatarType('mascot');
                          await updateUserProfileInCloud({
                            avatarType: 'mascot',
                            mascotCharacter,
                            mascotTheme,
                            equippedAccessory: mascotAccessory,
                          });
                          triggerSaveNotice(`${currentMascotMeta.title} is now set as your Profile Picture!`);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>{profileAvatarType === 'mascot' ? 'Active Profile Pic' : 'Set as Profile Pic'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          downloadCustomMascotDesktopIcon(mascotCharacter, mascotTheme, mascotAccessory);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-indigo-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Download 512x512 Desktop Icon (.png)"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>App Icon</span>
                      </button>
                    </div>
                  </div>

                  {/* Color Aura Swatches */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                      Color Aura:
                    </span>
                    {MASCOT_THEME_CATALOG.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setMascotTheme(t.id);
                          triggerSaveNotice(`Mascot aura set to ${t.label}`);
                        }}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                          mascotTheme === t.id
                            ? 'border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs ring-1 ring-indigo-500/30'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${t.swatchClass}`} />
                        <span>{t.label.split(' ')[1]}</span>
                      </button>
                    ))}
                  </div>

                  {/* Mood Tester */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                      Preview Mood:
                    </span>
                    {(['idle', 'happy', 'celebrate', 'thinking', 'confused', 'streak', 'teacher', 'trophy', 'comforting'] as MascotMood[]).map(
                      (mMood) => (
                        <button
                          key={mMood}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setPreviewMascotMood(mMood);
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold capitalize transition-colors cursor-pointer ${
                            previewMascotMood === mMood
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-300/70'
                          }`}
                        >
                          {mMood}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Curated UI Themes Card */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <span>UI Theme Palettes</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">{UI_THEME_CATALOG.length} Themes</span>
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Active: <strong className="text-indigo-600 dark:text-indigo-400">{UI_THEME_CATALOG.find((t) => t.id === uiTheme)?.name}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {UI_THEME_CATALOG.map((themeItem) => {
                  const isSelected = uiTheme === themeItem.id;
                  return (
                    <button
                      key={themeItem.id}
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setUiTheme(themeItem.id);
                        triggerSaveNotice(`Switched UI Theme to ${themeItem.name}!`);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <QuizMeIcon name={themeItem.emoji} className="w-5 h-5 shrink-0" />
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold uppercase tracking-wider">
                            {themeItem.badge}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {themeItem.name}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {themeItem.tagline}
                        </p>
                      </div>
                      <div className={`w-full h-2 rounded-full bg-gradient-to-r ${themeItem.swatchGradient} border border-slate-200 dark:border-slate-700 mt-1`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* UI Element Styles */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Component Surface Styles</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">{UI_STYLE_CATALOG.length} Styles</span>
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Active: <strong className="text-indigo-600 dark:text-indigo-400">{UI_STYLE_CATALOG.find((s) => s.id === uiStyle)?.name}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {UI_STYLE_CATALOG.map((styleItem) => {
                  const isSelected = uiStyle === styleItem.id;
                  return (
                    <button
                      key={styleItem.id}
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setUiStyle(styleItem.id);
                        triggerSaveNotice(`Applied ${styleItem.name} UI element styling!`);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {styleItem.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {styleItem.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {styleItem.tagline}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-400 pt-1">
                        <span>Click to activate</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Theme Mode Card */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <Sun className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Color Mode</span>
                </label>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Active: {resolvedTheme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { id: 'light' as const, label: 'Light Mode', icon: Sun, desc: 'Bright, crisp & high-contrast' },
                  { id: 'dark' as const, label: 'Dark Mode', icon: Moon, desc: 'Deep slate & eye-comfortable' },
                  { id: 'system' as const, label: 'System Default', icon: Monitor, desc: 'Matches OS appearance' },
                ].map((item) => {
                  const isSelected = theme === item.id && !themeScheduleEnabled;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        soundFx.playThemeToggle();
                        if (themeScheduleEnabled) setThemeScheduleEnabled(false);
                        setTheme(item.id);
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col gap-2 ${
                        isSelected
                          ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-600/30'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-slate-50 dark:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className={`w-4 h-4 ${isSelected ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-400'}`} />
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">{item.label}</div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">{item.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Optional Scheduled Theme Switching */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Scheduled Light / Dark Switching</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Automatically switch between Light Mode during the day and Dark Mode in the evening.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={themeScheduleEnabled}
                    onClick={() => {
                      soundFx.playClick();
                      setThemeScheduleEnabled(!themeScheduleEnabled);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      themeScheduleEnabled
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {themeScheduleEnabled ? 'Schedule Active' : 'Enable Schedule'}
                  </button>
                  {themeScheduleEnabled && (
                    <div className="flex items-center gap-2 text-xs">
                      <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                        <span>Light</span>
                        <input
                          type="time"
                          value={themeScheduleLightStart}
                          onChange={(e) => setThemeScheduleLightStart(e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs tabular-nums"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                        <span>Dark</span>
                        <input
                          type="time"
                          value={themeScheduleDarkStart}
                          onChange={(e) => setThemeScheduleDarkStart(e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-xs tabular-nums"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Color Palette & Custom Theme Color */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Palette className="w-4 h-4 text-indigo-500" />
                  <span>Color Palette & Custom Theme Color</span>
                </label>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Custom Hex:
                  </span>
                  <input
                    type="color"
                    value={customAccentHex || currentAccentConfig.primaryHex}
                    onChange={(e) => {
                      setCustomAccentHex(e.target.value);
                    }}
                    className="w-9 h-9 rounded-xl cursor-pointer border border-slate-300 dark:border-slate-700 bg-transparent p-0.5"
                    title="Pick custom primary theme accent color"
                  />
                  {customAccentHex && (
                    <button
                      type="button"
                      onClick={() => setCustomAccentHex('')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Reset Custom
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(Object.keys(ACCENT_PALETTES) as AccentColor[]).map((key) => {
                  const pal = ACCENT_PALETTES[key];
                  const isSelected = accent === key && !customAccentHex;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        setAccent(key);
                        setCustomAccentHex('');
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                        isSelected
                          ? 'border-indigo-500 bg-slate-50 dark:bg-slate-800 ring-2 ring-indigo-500/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800/60'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full shadow-xs shrink-0 flex items-center justify-center"
                        style={{ backgroundColor: pal.primaryHex }}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {pal.name}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typography, Font Switcher & Custom Font Import */}
            <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    <Type className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Typography, Font Switcher &amp; Custom Font Import</span>
                  </label>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Switch between {FONT_CATALOG.length} curated fonts (Sans-Serif, Serif, Dyslexia-friendly, Monospace) or import your own .ttf, .otf, .woff, or .woff2 font files.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    ref={customFontInputRef}
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    onChange={handleCustomFontUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => customFontInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import Font (.ttf/.otf/.woff2)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setShowFontLibraryModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Type className="w-3.5 h-3.5" />
                    <span>Font Library Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      resetTypographyDefaults();
                      triggerSaveNotice('Typography reset to default!');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {fontUploadError && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-800 dark:text-rose-200">
                  <span>{fontUploadError}</span>
                  <button
                    type="button"
                    onClick={() => setFontUploadError(null)}
                    className="text-rose-700 dark:text-rose-300 underline cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Readability & Font Presets */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Readability Presets
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {TYPOGRAPHY_READABILITY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        applyTypographyPreset(preset.id);
                        triggerSaveNotice(`Applied "${preset.name}" typography preset`);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        fontFamily === preset.appFont
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-bold">{preset.name}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug mt-0.5">
                        {preset.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Category Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
                {[
                  { id: 'all', label: `All (${FONT_CATALOG.length + customFonts.length})` },
                  { id: 'sans', label: 'Sans-Serif' },
                  { id: 'serif', label: 'Serif' },
                  { id: 'accessible', label: 'Dyslexic & Accessible' },
                  { id: 'mono', label: 'Monospace' },
                  { id: 'display', label: 'Display' },
                  { id: 'custom', label: `Imported (${customFonts.length})` },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFontCategoryFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      fontCategoryFilter === cat.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Uploaded Custom Fonts List */}
              {(fontCategoryFilter === 'all' || fontCategoryFilter === 'custom') && customFonts.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Your Imported Custom Fonts ({customFonts.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {customFonts.map((cf) => {
                      const isSelected = fontFamily === cf.id;
                      const cssFam = resolveFontCssFamily(cf.id, customFonts);
                      return (
                        <div
                          key={cf.id}
                          style={{ fontFamily: cssFam }}
                          className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playSelect();
                              setFontFamily(cf.id);
                            }}
                            className="flex-1 text-left cursor-pointer min-w-0"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {cf.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold uppercase">
                                {cf.format}
                              </span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                            </div>
                            <div className="text-xs text-slate-700 dark:text-slate-300 truncate mt-0.5">
                              The quick brown fox · 0123456789
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              removeCustomFont(cf.id);
                              triggerSaveNotice(`Removed custom font "${cf.name}"`);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                            title="Delete imported font"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Built-in Curated Font Grid */}
              {fontCategoryFilter !== 'custom' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {FONT_CATALOG.filter(
                    (f) => fontCategoryFilter === 'all' || f.category === fontCategoryFilter
                  ).map((font) => {
                    const isSelected = fontFamily === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          setFontFamily(font.id);
                        }}
                        style={{ fontFamily: font.cssFamily }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 bg-slate-50 dark:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {font.name}
                            </span>
                            {font.badge && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 shrink-0">
                                {font.badge}
                              </span>
                            )}
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">{font.style}</div>
                        <div className="text-xs text-slate-800 dark:text-slate-200 mt-1 truncate">
                          {font.sample}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Sliders: Size, Weight, Line Height, Letter Spacing, Paragraph Spacing & Alignment */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>Base Font Size</span>
                    <span className="tabular-nums text-indigo-600 dark:text-indigo-400">{typographyConfig.fontSizePx}px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={20}
                    step={1}
                    value={typographyConfig.fontSizePx}
                    onChange={(e) => updateTypographyConfig({ fontSizePx: Number(e.target.value) })}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>Line Height</span>
                    <span className="tabular-nums text-indigo-600 dark:text-indigo-400">{typographyConfig.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.35}
                    max={1.9}
                    step={0.05}
                    value={typographyConfig.lineHeight}
                    onChange={(e) => updateTypographyConfig({ lineHeight: Number(e.target.value) })}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>Letter Spacing</span>
                    <span className="tabular-nums text-indigo-600 dark:text-indigo-400">{typographyConfig.letterSpacingEm.toFixed(3)}em</span>
                  </div>
                  <input
                    type="range"
                    min={-0.02}
                    max={0.08}
                    step={0.005}
                    value={typographyConfig.letterSpacingEm}
                    onChange={(e) => updateTypographyConfig({ letterSpacingEm: Number(e.target.value) })}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>Paragraph Spacing</span>
                    <span className="tabular-nums text-indigo-600 dark:text-indigo-400">{typographyConfig.paragraphSpacingRem.toFixed(2)}rem</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.25}
                    step={0.05}
                    value={typographyConfig.paragraphSpacingRem}
                    onChange={(e) => updateTypographyConfig({ paragraphSpacingRem: Number(e.target.value) })}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Font Weight</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { val: 400, label: 'Regular' },
                      { val: 500, label: 'Medium' },
                      { val: 600, label: 'SemiBold' },
                    ].map((w) => (
                      <button
                        key={w.val}
                        type="button"
                        onClick={() => updateTypographyConfig({ fontWeight: w.val })}
                        className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          Math.round(typographyConfig.fontWeight / 100) * 100 === w.val
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Question Alignment</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['left', 'center', 'justify'] as TextAlignmentChoice[]).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => updateTypographyConfig({ textAlign: al })}
                        className={`py-1.5 rounded-lg border text-xs font-semibold capitalize cursor-pointer ${
                          typographyConfig.textAlign === al
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {al}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Per-Role Font Customization Toggle */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowRoleFonts(!showRoleFonts)}
                  className="text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer flex items-center gap-1.5"
                >
                  <span>{showRoleFonts ? 'Hide Per-Role Font Overrides' : 'Customize Fonts Per Element (Heading, Question, Answer, Math, Code, Dashboard, Export)'}</span>
                </button>

                {showRoleFonts && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[
                      { key: 'headingFont' as const, label: 'Heading Font' },
                      { key: 'questionFont' as const, label: 'Question Stem Font' },
                      { key: 'answerFont' as const, label: 'Answer Options Font' },
                      { key: 'mathFont' as const, label: 'Math Notation Font' },
                      { key: 'codeFont' as const, label: 'Code Font' },
                      { key: 'dashboardFont' as const, label: 'Dashboard Font' },
                      { key: 'exportFont' as const, label: 'Export Typography' },
                    ].map((role) => (
                      <label key={role.key} className="space-y-1 block">
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {role.label}
                        </span>
                        <select
                          value={(typographyConfig as any)[role.key]}
                          onChange={(e) => updateTypographyConfig({ [role.key]: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-white"
                        >
                          <option value="inherit">Inherit App Font</option>
                          {role.key === 'mathFont' && <option value="stix">STIX Two Text (Math Default)</option>}
                          {customFonts.map((cf) => (
                            <option key={cf.id} value={cf.id}>
                              Imported: {cf.name} ({cf.format.toUpperCase()})
                            </option>
                          ))}
                          {FONT_CATALOG.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Typography Preview Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Live Typography &amp; Readability Preview
                </div>
                <h4 className="qol-heading text-base font-bold text-slate-900 dark:text-white">
                  Thermodynamics &amp; Entropy Balance
                </h4>
                <p className="qol-font-question text-sm text-slate-800 dark:text-slate-200">
                  For a reversible isothermal expansion of an ideal gas, how does the total change in entropy <span className="qol-font-math font-semibold">ΔS = nR ln(V₂ / V₁)</span> compare to <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs">computeEntropy()</code>?
                </p>
                <div className="qol-font-answer text-xs font-medium text-slate-700 dark:text-slate-300">
                  Sample Answer Option: Positive change in system entropy while net universe entropy remains zero.
                </div>
              </div>
            </div>

            {/* Corner Radius & UI Density */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Corner Radius */}
              <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-400 flex items-center gap-2">
                  <Maximize2 className="w-4 h-4 text-purple-500" />
                  <span>Card Corner Curvature</span>
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { id: '3xl' as CardCornerRadius, label: '3xl (24px)' },
                    { id: '2xl' as CardCornerRadius, label: '2xl (16px)' },
                    { id: 'xl' as CardCornerRadius, label: 'xl (12px)' },
                    { id: 'md' as CardCornerRadius, label: 'Sharp (6px)' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        setCardRadius(r.id);
                      }}
                      className={`py-2 px-1 text-center text-xs font-bold border rounded-xl transition-all cursor-pointer ${
                        cardRadius === r.id
                          ? 'border-indigo-500 bg-indigo-600 text-white font-extrabold shadow-2xs'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* UI Density */}
              <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-400 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-500" />
                  <span>UI Layout Density</span>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'comfortable' as UiDensity, label: 'Comfortable', desc: 'Spacious cards & margins' },
                    { id: 'compact' as UiDensity, label: 'Compact', desc: 'Higher information density' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        setUiDensity(d.id);
                      }}
                      className={`p-2.5 border rounded-xl text-left transition-all cursor-pointer ${
                        uiDensity === d.id
                          ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{d.label}</div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400">{d.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Smooth & Bouncy Animation Physics Engine */}
            <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-400 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>Smooth &amp; Bouncy Animation Physics</span>
                </label>
                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                  Live Spring Engine
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ANIMATION_STYLE_CATALOG.map((anim) => {
                  const isSelected = animationStyle === anim.id;
                  return (
                    <button
                      key={anim.id}
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setAnimationStyle(anim.id);
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <QuizMeIcon name={anim.icon} className="w-5 h-5 shrink-0" />
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {anim.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                          {anim.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-400 leading-snug">
                        {anim.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>

              {animationStyle !== 'minimal' && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-1 space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-400">
                      Spring Intensity:
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'subtle' as AnimationIntensity, label: 'Subtle' },
                          { id: 'normal' as AnimationIntensity, label: 'Normal' },
                          { id: 'extra' as AnimationIntensity, label: 'Extra' },
                        ]
                      ).map((lvl) => (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => {
                            soundFx.playPop();
                            setAnimationIntensity(lvl.id);
                          }}
                          className={`py-1.5 rounded-xl border text-[11px] font-black cursor-pointer ${
                            animationIntensity === lvl.id
                              ? 'border-indigo-500 bg-indigo-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setButtonBounceEnabled(!buttonBounceEnabled);
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer flex items-center justify-between ${
                        buttonBounceEnabled
                          ? 'border-emerald-500/60 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black">Button Bounce</div>
                        <div className="text-[10px] opacity-85">Tactile squish &amp; pop</div>
                      </div>
                      <span className="text-xs font-black">{buttonBounceEnabled ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setCardHoverLiftEnabled(!cardHoverLiftEnabled);
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer flex items-center justify-between ${
                        cardHoverLiftEnabled
                          ? 'border-emerald-500/60 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black">3D Card Lift</div>
                        <div className="text-[10px] opacity-85">Spring hover float</div>
                      </div>
                      <span className="text-xs font-black">{cardHoverLiftEnabled ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setCardDecorationsEnabled(!cardDecorationsEnabled);
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer flex items-center justify-between ${
                        cardDecorationsEnabled
                          ? 'border-indigo-500/60 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black">Card Decorations</div>
                        <div className="text-[10px] opacity-75">Halftones, lines &amp; washes</div>
                      </div>
                      <span className="text-xs font-black">{cardDecorationsEnabled ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!cardDecorationsEnabled}
                      onClick={() => {
                        soundFx.playCorrect();
                        shuffleCardDecorations();
                      }}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-400 text-left cursor-pointer flex items-center justify-between disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <div>
                        <div className="text-xs font-black">Shuffle Patterns</div>
                        <div className="text-[10px] opacity-75">Remix card accents</div>
                      </div>
                      <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">Remix</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Motion, Effects, Mascot & Audio Sync Controls */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Motion, Mascots &amp; Sensory Controls
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {[
                    {
                      title: 'Mascot Animations',
                      desc: 'Eye tracking, sleepy rest & jumps',
                      active: mascotAnimationsEnabled,
                      onToggle: () => setMascotAnimationsEnabled(!mascotAnimationsEnabled),
                    },
                    {
                      title: 'Animated Backgrounds',
                      desc: 'Aurora ambient glow & canvas drift',
                      active: animatedBackgroundsEnabled,
                      onToggle: () => setAnimatedBackgroundsEnabled(!animatedBackgroundsEnabled),
                    },
                    {
                      title: 'Decorative Effects',
                      desc: 'Shimmer sweeps & visual flourishes',
                      active: decorativeEffectsEnabled,
                      onToggle: () => setDecorativeEffectsEnabled(!decorativeEffectsEnabled),
                    },
                    {
                      title: 'Sound-Animation Sync',
                      desc: 'Audio cues synced to transitions',
                      active: soundSyncEnabled,
                      onToggle: () => setSoundSyncEnabled(!soundSyncEnabled),
                    },
                    {
                      title: 'Respect OS Reduced Motion',
                      desc: 'Follow device accessibility preference',
                      active: respectOsReducedMotion,
                      onToggle: () => setRespectOsReducedMotion(!respectOsReducedMotion),
                    },
                  ].map((ctrl) => (
                    <button
                      key={ctrl.title}
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        ctrl.onToggle();
                        triggerSaveNotice(`${ctrl.title}: ${!ctrl.active ? 'Enabled' : 'Disabled'}`);
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                        ctrl.active
                          ? 'border-indigo-500/60 bg-indigo-50/50 dark:bg-indigo-950/35 text-indigo-950 dark:text-indigo-100'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black truncate">{ctrl.title}</div>
                        <div className="text-[10px] opacity-75 truncate">{ctrl.desc}</div>
                      </div>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-md shrink-0 ${
                          ctrl.active
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ctrl.active ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Real-Time Live Preview Box */}
          <div className="lg:col-span-5 space-y-4">
            <div className="sticky top-20 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-indigo-500" />
                  <span>Live Interactive Preview</span>
                </label>
                <span className="text-[10px] bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full font-bold">
                  Updates Instantly
                </span>
              </div>

              {/* Live Preview Quiz Card rendered with user settings */}
              <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-md space-y-4">
                {/* Header metadata */}
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-black px-2.5 py-1 rounded-full ${currentAccentConfig.badgeBg} ${currentAccentConfig.badgeText} border ${currentAccentConfig.border}`}>
                    Question 1 of 5
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    +20 XP
                  </span>
                </div>

                {/* Question stem */}
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    Which JavaScript feature schedules a microtask to execute after the current stack?
                  </h3>
                </div>

                {/* Interactive Option List */}
                <div className="space-y-2">
                  {[
                    { id: 0, label: 'setTimeout(callback, 0)' },
                    { id: 1, label: 'queueMicrotask(callback)' },
                    { id: 2, label: 'requestAnimationFrame(callback)' },
                    { id: 3, label: 'setImmediate(callback)' },
                  ].map((opt) => {
                    const isPicked = previewSelectedOption === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          setPreviewSelectedOption(opt.id);
                        }}
                        className={`w-full p-3 text-left rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center justify-between ${
                          isPicked
                            ? `${currentAccentConfig.badgeBg} ${currentAccentConfig.border} font-bold text-slate-900 dark:text-white ring-2 ${currentAccentConfig.ring}`
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isPicked && (
                          <CheckCircle2 className={`w-4 h-4 ${currentAccentConfig.activeText}`} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Primary Action Button */}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playCorrect();
                    triggerSaveNotice('Tactile feedback preview triggered!');
                  }}
                  className={`w-full py-3 rounded-2xl text-xs font-extrabold transition-all cursor-pointer text-center ${currentAccentConfig.activeBtn}`}
                >
                  Confirm & Submit Answer
                </button>

                <div className="text-[11px] text-slate-400 text-center">
                  Try clicking options and buttons to preview colors, fonts, and tactile sounds.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Audio & Voice Narration */}
      {activeSection === 'audio_voice' && (
        <div className="max-w-3xl space-y-6">
          {/* Master Sound Effects Toggle, Profiles & Volume */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`p-3 rounded-2xl ${soundEnabled ? 'bg-indigo-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'}`}>
                  {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Synthesized Acoustic Sound Design
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    High-fidelity Web Audio synthesis with dynamics compression, harmonic overtones & zero latency.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onToggleSound();
                }}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  soundEnabled ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
              </button>
            </div>

            {/* Sound Volume Sliders, Profiles & Master Controls */}
            {soundEnabled && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-6">
                {/* Master Volume Slider */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                  <div className="flex items-center justify-between text-xs font-black">
                    <span className="text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-indigo-500" />
                      <span>Master Output Level</span>
                    </span>
                    <span className="font-mono text-indigo-600 dark:text-indigo-400 font-extrabold text-sm">
                      {Math.round(soundVolume * 100)}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={soundVolume}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setSoundVolume(val);
                    }}
                    className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                </div>

                {/* Granular Audio Category Mixer */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Channel Category Mixer &amp; Balancer
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.resetToDefaults();
                        triggerSaveNotice('Audio levels reset to studio defaults');
                      }}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Reset Channels to Defaults
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        cat: 'interface' as SoundCategory,
                        label: 'Interface & Navigation',
                        desc: 'Button taps, tab switches, drawers, modals, copy',
                        preview: () => soundFx.playEvent('ui.tab'),
                      },
                      {
                        cat: 'quiz' as SoundCategory,
                        label: 'Quiz & Assessment',
                        desc: 'Answer selection, correct/incorrect, hints, skips',
                        preview: () => soundFx.playEvent('quiz.correct'),
                      },
                      {
                        cat: 'progression' as SoundCategory,
                        label: 'Project Ascension',
                        desc: 'XP gains, levels, academic ranks, trophies',
                        preview: () => soundFx.playEvent('ascension.achievement'),
                      },
                      {
                        cat: 'games' as SoundCategory,
                        label: 'Games & Arcade',
                        desc: 'Speed rounds, boss battles, power-ups, word-chain',
                        preview: () => soundFx.playEvent('game.round_clear'),
                      },
                      {
                        cat: 'notifications' as SoundCategory,
                        label: 'Notifications & Alerts',
                        desc: 'System sync, classroom alerts, study reminders',
                        preview: () => soundFx.playEvent('notify.success'),
                      },
                      {
                        cat: 'voice' as SoundCategory,
                        label: 'Voice & AI Tutor',
                        desc: 'AI tutor pings, mic state, voice callout level',
                        preview: () => soundFx.playEvent('tutor.response_ready'),
                      },
                    ].map(({ cat, label, desc, preview }) => {
                      const vol = categoryVolumes[cat] ?? 0.8;
                      return (
                        <div
                          key={cat}
                          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-slate-800 dark:text-slate-100">{label}</span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                                {Math.round(vol * 100)}%
                              </span>
                              <button
                                type="button"
                                onClick={preview}
                                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-colors"
                                title="Preview this channel"
                              >
                                Test
                              </button>
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-400 leading-tight line-clamp-1">{desc}</p>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={vol}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              soundFx.setCategoryVolume(cat, val);
                            }}
                            className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Specialized Focus & Examination Preferences */}
                <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-900/60 space-y-3">
                  <div className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-300 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Intelligent Context Filters</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Exam Mode Quiet Mode */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/40 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-slate-900 dark:text-white">Exam Quiet Filter</div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Mutes decorative UI clicks during official exams so you can focus 100%.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !examModeQuiet;
                          setExamModeQuiet(next);
                          soundFx.setExamModeQuiet(next);
                          soundFx.playClick();
                          triggerSaveNotice(`Exam Quiet Filter: ${next ? 'Active' : 'Disabled'}`);
                        }}
                        className={`w-full py-1.5 rounded-lg text-xs font-black text-center transition-all cursor-pointer ${
                          examModeQuiet
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {examModeQuiet ? 'Active (Distraction-Free)' : 'Off (Standard Clicks)'}
                      </button>
                    </div>

                    {/* Haptic Clicks */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/40 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-slate-900 dark:text-white">Acoustic Haptics</div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Subtle transient audio feedback on buttons and interactive dials.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !hapticClicksEnabled;
                          setHapticClicksEnabled(next);
                          soundFx.setHapticClicksEnabled(next);
                          soundFx.playClick();
                          triggerSaveNotice(`Acoustic Haptics: ${next ? 'Enabled' : 'Muted'}`);
                        }}
                        className={`w-full py-1.5 rounded-lg text-xs font-black text-center transition-all cursor-pointer ${
                          hapticClicksEnabled
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {hapticClicksEnabled ? 'Enabled' : 'Muted'}
                      </button>
                    </div>

                    {/* Voice Announcements */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/40 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-slate-900 dark:text-white">Voice Callouts</div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Spoken milestone affirmations (&quot;Hat trick!&quot;, &quot;Level up!&quot;).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !voiceCalloutsEnabled;
                          setVoiceCalloutsEnabled(next);
                          soundFx.setVoiceCalloutsEnabled(next);
                          triggerSaveNotice(`Voice Callouts: ${next ? 'Enabled' : 'Disabled'}`);
                        }}
                        className={`w-full py-1.5 rounded-lg text-xs font-black text-center transition-all cursor-pointer ${
                          voiceCalloutsEnabled
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {voiceCalloutsEnabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Sound Profile Selector */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Acoustic Sound Profile Pack
                    </label>
                    <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      Active: {SOUND_PROFILES.find((p) => p.id === currentSoundProfile)?.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {SOUND_PROFILES.map((p) => {
                      const isSelected = currentSoundProfile === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setCurrentSoundProfile(p.id);
                            soundFx.setSoundProfile(p.id);
                            triggerSaveNotice(`Switched sound palette to ${p.name}`);
                          }}
                          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer relative overflow-hidden ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20'
                              : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <QuizMeIcon name={p.icon} className="w-5 h-5 shrink-0" />
                              <div>
                                <h4 className="text-xs font-black text-slate-900 dark:text-white">
                                  {p.name}
                                </h4>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                  {p.character}
                                </span>
                              </div>
                            </div>
                            {isSelected && (
                              <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                            {p.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Comprehensive Acoustic Soundboard */}
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                      Interactive Studio Soundboard
                    </span>
                    <span className="text-[10px] text-slate-400">Click any pad to preview procedural acoustics</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('ui.click')}
                      className="px-3 py-2 text-xs font-bold border rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-slate-400">Interface</div>
                      <div className="truncate">Tactile Click</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('ui.select')}
                      className="px-3 py-2 text-xs font-bold border rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-slate-400">Selection</div>
                      <div className="truncate">Option Pop</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('quiz.correct')}
                      className="px-3 py-2 text-xs font-bold border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-emerald-500">Quiz Right</div>
                      <div className="truncate">Resonant Chime</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('quiz.incorrect')}
                      className="px-3 py-2 text-xs font-bold border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 bg-rose-50/60 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-rose-500">Quiz Miss</div>
                      <div className="truncate">Warm Drop</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('quiz.start')}
                      className="px-3 py-2 text-xs font-bold border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50/60 dark:bg-blue-950/40 hover:bg-blue-100 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-blue-500">Quiz Start</div>
                      <div className="truncate">Ready Fanfare</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('quiz.personal_best')}
                      className="px-3 py-2 text-xs font-bold border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/40 hover:bg-amber-100 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-amber-500">High Score</div>
                      <div className="truncate">Personal Best</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('ascension.achievement')}
                      className="px-3 py-2 text-xs font-bold border border-purple-300 dark:border-purple-800 text-purple-700 dark:text-purple-300 bg-purple-50/60 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-purple-500">Ascension</div>
                      <div className="truncate">Golden Harp</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('ascension.rank_up')}
                      className="px-3 py-2 text-xs font-bold border border-yellow-300 dark:border-yellow-800 text-yellow-800 dark:text-yellow-300 bg-yellow-50/60 dark:bg-yellow-950/40 hover:bg-yellow-100 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-yellow-600">Ascension</div>
                      <div className="truncate">Rank Promoted</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('quiz.complete')}
                      className="px-3 py-2 text-xs font-bold border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-indigo-500">Podium</div>
                      <div className="truncate">Grand Fanfare</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('tutor.response_ready')}
                      className="px-3 py-2 text-xs font-bold border border-cyan-300 dark:border-cyan-800 text-cyan-700 dark:text-cyan-300 bg-cyan-50/60 dark:bg-cyan-950/40 hover:bg-cyan-100 rounded-xl cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-cyan-500">AI Tutor</div>
                      <div className="truncate">Response Ready</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('ui.drawer_open')}
                      className="px-3 py-2 text-xs font-bold border rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-slate-400">Navigation</div>
                      <div className="truncate">Drawer Glide</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => soundFx.playEvent('notify.sync')}
                      className="px-3 py-2 text-xs font-bold border rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 cursor-pointer shadow-2xs text-left"
                    >
                      <div className="text-[10px] text-slate-400">System</div>
                      <div className="truncate">Cloud Synced</div>
                    </button>
                  </div>
                </div>

                {/* Minimal Gamified Background Music (Removable in Settings) */}
                <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <Music className="w-4 h-4 text-indigo-500" />
                        <span>Background Study Music</span>
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Light, minimal background music that plays softly while you study or take quizzes. Turn off below anytime to remove it completely.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {bgMusicEnabled && (
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.toggleBgMusic();
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                            isBgMusicPlaying
                              ? 'bg-amber-500 text-white shadow-xs'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                          }`}
                        >
                          {isBgMusicPlaying ? 'Pause Music' : 'Play Music'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const next = !bgMusicEnabled;
                          soundFx.setBgMusicEnabled(next);
                          if (next) {
                            soundFx.startBgMusic();
                            triggerSaveNotice('Background music turned on');
                          } else {
                            soundFx.stopBgMusic();
                            triggerSaveNotice('Background music turned off');
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                          bgMusicEnabled
                            ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100'
                            : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                        }`}
                      >
                        {bgMusicEnabled ? 'Turn Off Music' : 'Turn On Music'}
                      </button>
                    </div>
                  </div>

                  {bgMusicEnabled && (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-600 dark:text-slate-300">
                          Background Music Volume (Minimal Level)
                        </span>
                        <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                          {Math.round(bgMusicVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={bgMusicVolume}
                        onChange={(e) => soundFx.setBgMusicVolume(parseFloat(e.target.value))}
                        className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        {BG_MUSIC_TRACKS.slice(0, 6).map((t) => {
                          const isCurrent = bgMusicTrack === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                soundFx.setBgMusicTrack(t.id, true);
                                triggerSaveNotice(`Switched background groove to ${t.title}`);
                              }}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                isCurrent
                                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="text-xs font-extrabold truncate">{t.title}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {t.badge} · {t.defaultBpm} BPM
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Ambient Study Soundscape Mixer */}
                <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                      Ambient Study Soundscape Mixer
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Play continuous calming background audio while studying
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {[
                      {
                        id: 'alpha432' as AmbientSoundscapeMode,
                        title: '432Hz Alpha Binaural',
                        desc: 'Warm 10Hz alpha focus wave',
                      },
                      {
                        id: 'rain' as AmbientSoundscapeMode,
                        title: 'Soft Study Rain',
                        desc: 'Calming acoustic rainfall loop',
                      },
                      {
                        id: 'pinknoise' as AmbientSoundscapeMode,
                        title: 'Warm Pink Noise',
                        desc: 'Blocks distractions & chatter',
                      },
                      {
                        id: 'library' as AmbientSoundscapeMode,
                        title: 'Quiet Study Room',
                        desc: 'Library acoustics & air tone',
                      },
                    ].map((sc) => {
                      const isActive = isFocusHummingPreview && ambientMode === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => {
                            if (isFocusHummingPreview && ambientMode === sc.id) {
                              soundFx.stopFocusHum();
                              setIsFocusHummingPreview(false);
                            } else {
                              setAmbientMode(sc.id);
                              soundFx.startFocusHum(sc.id);
                              setIsFocusHummingPreview(true);
                            }
                          }}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                            isActive
                              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-800 dark:text-cyan-200 ring-2 ring-cyan-500/20'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold">{sc.title}</span>
                            <span className="text-[10px] font-bold">
                              {isActive ? '● Playing' : 'Play'}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{sc.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Custom User Sound Effects Studio */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  <Music className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Custom Sound Effects Studio
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload audio files (.mp3, .wav, .ogg), record your own voice/claps with the mic, or design a custom synth tone for any quiz event!
                  </p>
                </div>
              </div>
            </div>

            <input
              ref={customAudioInputRef}
              type="file"
              accept="audio/*"
              onChange={handleCustomAudioUpload}
              className="hidden"
            />

            <div className="grid grid-cols-1 gap-3">
              {CUSTOM_SOUND_SLOTS_META.map((slotMeta) => {
                const customCfg = customSounds[slotMeta.slot];
                const isRecordingThis = recordingSlot === slotMeta.slot;
                const isDesigningThis = activeCustomSlotModal === slotMeta.slot;

                return (
                  <div
                    key={slotMeta.slot}
                    className={`p-4 rounded-2xl border transition-all ${
                      customCfg?.enabled
                        ? 'border-indigo-500/70 bg-indigo-50/30 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {slotMeta.label}
                          </span>
                          {customCfg && (
                            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                              · Custom: {customCfg.name}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {slotMeta.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Upload File Button */}
                        <button
                          type="button"
                          onClick={() => {
                            setUploadTargetSlot(slotMeta.slot);
                            customAudioInputRef.current?.click();
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
                          title="Upload MP3 / WAV / OGG audio file"
                        >
                          <Upload className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Upload Audio</span>
                        </button>

                        {/* Record Mic Button */}
                        <button
                          type="button"
                          onClick={() => handleToggleMicRecordSlot(slotMeta.slot)}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                            isRecordingThis
                              ? 'border-rose-500 bg-rose-600 text-white ring-2 ring-rose-500/30'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                          title="Record up to 3.5 seconds from your microphone"
                        >
                          {isRecordingThis ? (
                            <>
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop Rec</span>
                            </>
                          ) : (
                            <>
                              <Mic className="w-3.5 h-3.5 text-rose-500" />
                              <span>Record Mic</span>
                            </>
                          )}
                        </button>

                        {/* Custom Synth Designer Button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (isDesigningThis) {
                              setActiveCustomSlotModal(null);
                            } else {
                              setSynthStartFreq(
                                customCfg?.synth?.startFreq || slotMeta.defaultFreq
                              );
                              setSynthEndFreq(
                                customCfg?.synth?.endFreq || slotMeta.defaultEndFreq
                              );
                              setSynthWave(customCfg?.synth?.waveform || 'sine');
                              setSynthDurationMs(customCfg?.synth?.durationMs || 260);
                              setActiveCustomSlotModal(slotMeta.slot);
                            }
                          }}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                            isDesigningThis
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <Sliders className="w-3.5 h-3.5 text-amber-500" />
                          <span>Synth Tone</span>
                        </button>

                        {/* Test Custom or Default Sound */}
                        {customCfg && (
                          <>
                            <button
                              type="button"
                              onClick={() => soundFx.playCustomSoundSlot(slotMeta.slot, true)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer"
                              title="Play custom sound"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Test</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                soundFx.removeCustomSound(slotMeta.slot);
                                setCustomSounds(soundFx.getCustomSounds());
                                triggerSaveNotice(`Restored default sound for ${slotMeta.label}`);
                              }}
                              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 hover:border-rose-300 transition-colors cursor-pointer"
                              title="Remove custom sound and restore default"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Inline Custom Synth Designer Drawer */}
                    {isDesigningThis && (
                      <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">
                            Waveform
                          </label>
                          <select
                            value={synthWave}
                            onChange={(e) => setSynthWave(e.target.value as OscillatorType)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                          >
                            <option value="sine">Sine (Pure)</option>
                            <option value="triangle">Triangle (Warm)</option>
                            <option value="square">Square (Retro 8-Bit)</option>
                            <option value="sawtooth">Sawtooth (Bright)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">
                            Start Pitch: {Math.round(synthStartFreq)} Hz
                          </label>
                          <input
                            type="range"
                            min="120"
                            max="1600"
                            step="10"
                            value={synthStartFreq}
                            onChange={(e) => setSynthStartFreq(Number(e.target.value))}
                            className="w-full accent-indigo-600"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">
                            End Pitch: {Math.round(synthEndFreq)} Hz
                          </label>
                          <input
                            type="range"
                            min="120"
                            max="2000"
                            step="10"
                            value={synthEndFreq}
                            onChange={(e) => setSynthEndFreq(Number(e.target.value))}
                            className="w-full accent-indigo-600"
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveCustomSynthToSlot(slotMeta.slot)}
                            className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer"
                          >
                            Save Tone
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* AI Voice Narration & Customization Studio */}
          <div className="p-5 sm:p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    AI Voice Narration &amp; Custom Personas (TTS)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Customize Gemini AI voices, Voice Design style prompts, saved profiles, and 50+ languages.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTestSpeech}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isSpeakingTest
                    ? 'bg-rose-500 text-white'
                    : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                }`}
              >
                {isSpeakingTest ? <RotateCcw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>{isSpeakingTest ? 'Stop Voice' : 'Quick Test'}</span>
              </button>
            </div>

            <VoiceCustomizerPanel
              autoReadQuestions={autoReadQuestions}
              onToggleAutoReadQuestions={() => {
                soundFx.playClick();
                setAutoReadQuestions(!autoReadQuestions);
              }}
            />
          </div>
        </div>
      )}

      {/* Section 3: Assessment Defaults & Pedagogical Rules */}
      {activeSection === 'assessment' && (
        <div className="max-w-3xl space-y-6">
          {/* Active Academic Level Banner inside Quiz & AI Engine Settings */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-indigo-200 dark:border-indigo-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Active Academic Calibration
              </div>
              <div className="text-sm font-black text-slate-900 dark:text-white">
                {academicProfile?.isConfigured
                  ? `${academicProfile.subLevelLabel} · ${academicProfile.curriculum} (${academicProfile.country})`
                  : 'Default Intermediate Calibration (Unconfigured)'}
              </div>
            </div>
            {onOpenAcademicProfileModal && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenAcademicProfileModal();
                }}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black cursor-pointer"
              >
                Edit Level &amp; Curriculum
              </button>
            )}
          </div>

          {/* Default Assessment Persona */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-500" />
              <span>Default Pedagogical Persona</span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  id: 'Student' as PersonaType,
                  title: 'Student Mode',
                  badge: 'Gamified & Encouraging',
                  desc: 'Earns XP, heart streaks, cheerful badges, and friendly hints.',
                  icon: 'graduation',
                },
                {
                  id: 'Teacher' as PersonaType,
                  title: 'Teacher / Instructor Mode',
                  badge: 'Pedagogical & Diagnostic',
                  desc: 'Includes Bloom taxonomy targets, rubrics, and diagnostic analytics.',
                  icon: 'institution',
                },
              ].map((p) => {
                const isSelected = persona === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      soundFx.playSelect();
                      onPersonaChange(p.id);
                    }}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <QuizMeIcon name={p.icon} className="w-5 h-5" />
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
                    </div>
                    <div>
                      <div className="text-xs font-black text-slate-900 dark:text-white">{p.title}</div>
                      <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">{p.badge}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">{p.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Assessment Timing & Challenge Mode */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-500" />
                <span>Challenge Mode Countdown</span>
              </label>
              {isChallengeMode && (
                <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800 flex items-center gap-1">
                  <Zap className="w-3 h-3 fill-amber-500" />
                  <span>Up to 2.5x Speed XP</span>
                </span>
              )}
            </div>

            <div className={`p-4 rounded-2xl border transition-all ${
              isChallengeMode
                ? 'border-amber-400 bg-amber-50/50 dark:bg-amber-950/30'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60'
            }`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${isChallengeMode ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400'}`}>
                    <Timer className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      Per-Question Timed Countdown
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Enforces quick recall drills and awards speed multipliers.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = !isChallengeMode;
                    if (next) soundFx.playSpeedBonus();
                    else soundFx.playClick();
                    onUpdateAssessmentConfig({ challengeMode: next });
                  }}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                    isChallengeMode ? 'bg-amber-500 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                  }`}
                >
                  <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
                </button>
              </div>

              {isChallengeMode && (
                <div className="mt-4 pt-3 border-t border-amber-200 dark:border-amber-800/60 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200">
                    <span>Countdown per Question:</span>
                    <span className="font-mono font-extrabold">{challengeTimer} seconds</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[10, 15, 20, 30].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          soundFx.playSelect();
                          onUpdateAssessmentConfig({ challengeTimerSeconds: s });
                        }}
                        className={`py-1.5 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer ${
                          challengeTimer === s
                            ? 'border-amber-500 bg-amber-500 text-white font-extrabold'
                            : 'border-amber-200 dark:border-amber-900 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {s}s
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Feedback Timing & Question Shuffling */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Exam & Feedback Timing
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  onUpdateAssessmentConfig({ feedbackTiming: 'instant' });
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  assessmentConfig.feedbackTiming === 'instant'
                    ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100 font-bold'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60'
                }`}
              >
                <div className="text-xs font-black">Instant Feedback Mode</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Shows explanations immediately after answering each question.
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playSelect();
                  onUpdateAssessmentConfig({ feedbackTiming: 'deferred' });
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  assessmentConfig.feedbackTiming === 'deferred'
                    ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100 font-bold'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60'
                }`}
              >
                <div className="text-xs font-black">Strict Exam Simulation</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Withholds answers and scores until the complete quiz is submitted.
                </div>
              </button>
            </div>

            {/* Quiz Time Range System Card */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-500" />
                    <span>Quiz Time Range Window (Min – Max Target Range)</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Set a minimum target pace and maximum auto-submit cutoff. Finishing inside the range awards bonus XP & Coins!
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const next = !assessmentConfig.timerRangeEnabled;
                    onUpdateAssessmentConfig({
                      timerRangeEnabled: next,
                      minTimeMinutes: assessmentConfig.minTimeMinutes ?? 2,
                      maxTimeMinutes: assessmentConfig.maxTimeMinutes ?? 10,
                      timeLimitMinutes: next ? (assessmentConfig.maxTimeMinutes ?? 10) : 0,
                    });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                    assessmentConfig.timerRangeEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {assessmentConfig.timerRangeEnabled ? 'Time Range: ON' : 'Time Range: OFF'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'untimed', label: 'No Time Range', sub: 'Relaxed pace', min: 0, max: 0 },
                  { id: 'blitz_1_3', label: 'Blitz Range', sub: '1 – 3 mins (+30% XP)', min: 1, max: 3 },
                  { id: 'standard_3_10', label: 'Gold Range', sub: '3 – 10 mins (+35% XP)', min: 3, max: 10 },
                  { id: 'exam_10_25', label: 'Exam Window', sub: '10 – 25 mins', min: 10, max: 25 },
                ].map((preset) => {
                  const isSelected =
                    preset.id === 'untimed'
                      ? !assessmentConfig.timerRangeEnabled && assessmentConfig.timeLimitMinutes === 0
                      : assessmentConfig.timerRangeEnabled &&
                        assessmentConfig.minTimeMinutes === preset.min &&
                        assessmentConfig.maxTimeMinutes === preset.max;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        soundFx.playSelect();
                        if (preset.id === 'untimed') {
                          onUpdateAssessmentConfig({
                            timerRangeEnabled: false,
                            timeLimitMinutes: 0,
                            timerRangePreset: 'untimed',
                          });
                        } else {
                          onUpdateAssessmentConfig({
                            timerRangeEnabled: true,
                            minTimeMinutes: preset.min,
                            maxTimeMinutes: preset.max,
                            timeLimitMinutes: preset.max,
                            timerRangePreset: preset.id as any,
                          });
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="text-xs font-black text-slate-900 dark:text-white">{preset.label}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{preset.sub}</div>
                    </button>
                  );
                })}
              </div>

              {assessmentConfig.timerRangeEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div>
                    <div className="flex justify-between text-[11px] font-bold mb-1">
                      <span className="text-slate-600 dark:text-slate-300">Minimum Target Time</span>
                      <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                        {assessmentConfig.minTimeMinutes ?? 2} min
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="20"
                      value={assessmentConfig.minTimeMinutes ?? 2}
                      onChange={(e) => {
                        const minVal = Number(e.target.value);
                        const maxVal = Math.max(minVal + 1, assessmentConfig.maxTimeMinutes ?? 10);
                        onUpdateAssessmentConfig({
                          minTimeMinutes: minVal,
                          maxTimeMinutes: maxVal,
                          timeLimitMinutes: maxVal,
                          timerRangePreset: 'custom_range',
                        });
                      }}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-bold mb-1">
                      <span className="text-slate-600 dark:text-slate-300">Maximum Cutoff Time</span>
                      <span className="font-mono font-black text-indigo-600 dark:text-indigo-400">
                        {assessmentConfig.maxTimeMinutes ?? 10} min
                      </span>
                    </div>
                    <input
                      type="range"
                      min="2"
                      max="60"
                      value={assessmentConfig.maxTimeMinutes ?? 10}
                      onChange={(e) => {
                        const maxVal = Number(e.target.value);
                        const minVal = Math.min(maxVal - 1, assessmentConfig.minTimeMinutes ?? 2);
                        onUpdateAssessmentConfig({
                          minTimeMinutes: Math.max(1, minVal),
                          maxTimeMinutes: maxVal,
                          timeLimitMinutes: maxVal,
                          timerRangePreset: 'custom_range',
                        });
                      }}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Section 4: Particle FX, Graphics Mode & RTX Studio */}
      {activeSection === 'accessibility' && (
        <div className="space-y-5">
          {/* Graphics Quality Mode, RTX & Glow Studio */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  RTX Lighting, Glow &amp; Graphics Quality Mode
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  RTX and Glow are turned off by default. Toggle them independently or pick a graphics preset.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setFpsCounterEnabled(!fpsCounterEnabled);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    fpsCounterEnabled
                      ? 'bg-slate-900 text-emerald-400 border-emerald-500/50'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {fpsCounterEnabled ? 'FPS HUD: ON' : 'FPS HUD: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playPop();
                    const next = !glowEnabled;
                    setGlowEnabled(next);
                    if (next && graphicsMode === 'simple') {
                      setGraphicsMode('medium');
                    }
                    triggerSaveNotice(next ? 'Glow & Ambient Aura Enabled!' : 'Glow Effects Turned Off.');
                  }}
                  className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    glowEnabled && graphicsMode !== 'simple'
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-violet-500/20'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {glowEnabled && graphicsMode !== 'simple' ? 'Glow: ON' : 'Glow: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playPop();
                    const next = !rtxEnabled;
                    setRtxEnabled(next);
                    if (next && graphicsMode === 'simple') {
                      setGraphicsMode('performance');
                    }
                    triggerSaveNotice(next ? 'RTX Shaders & Dynamic Illumination Enabled!' : 'RTX Shaders Disabled.');
                  }}
                  className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    rtxEnabled && graphicsMode !== 'simple'
                      ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-white shadow-md shadow-emerald-500/20'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {rtxEnabled && graphicsMode !== 'simple' ? 'RTX: ON' : 'RTX: OFF'}
                </button>
              </div>
            </div>

            {/* 4 Graphics Mode Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {GRAPHICS_MODE_CATALOG.map((gm) => {
                const isSelected = graphicsMode === gm.id;
                return (
                  <button
                    key={gm.id}
                    type="button"
                    onClick={() => {
                      soundFx.playPop();
                      setGraphicsMode(gm.id);
                      triggerSaveNotice(`Graphics Mode set to ${gm.name}`);
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      isSelected
                        ? gm.id === 'ultra'
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/25'
                          : 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/25'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <QuizMeIcon name={gm.icon} className="w-5 h-5 shrink-0" />
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                            gm.id === 'ultra'
                              ? 'bg-emerald-500 text-white'
                              : isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {gm.badge}
                        </span>
                      </div>
                      <div className="text-xs font-black text-slate-900 dark:text-white">{gm.name}</div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {gm.tagline}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                      {gm.specs.map((sp) => (
                        <span
                          key={sp}
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300"
                        >
                          {sp}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Individual RTX & Glow Feature Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {[
                {
                  id: 'gi',
                  title: 'RTX Ray-Traced Cursor Light',
                  desc: 'Dynamic real-time specular illumination & caustic light tracking your cursor',
                  active: rtxEnabled && graphicsMode !== 'simple' && rtxGlobalIllumination,
                  toggle: () => {
                    if (!rtxEnabled) setRtxEnabled(true);
                    if (graphicsMode === 'simple') setGraphicsMode('performance');
                    setRtxGlobalIllumination(!rtxGlobalIllumination);
                  },
                },
                {
                  id: 'refl',
                  title: 'RTX Specular Glass Reflections',
                  desc: 'Prismatic top-edge rim reflections and multi-layered frosted depth on cards',
                  active: rtxEnabled && graphicsMode !== 'simple' && rtxReflections,
                  toggle: () => {
                    if (!rtxEnabled) setRtxEnabled(true);
                    if (graphicsMode === 'simple') setGraphicsMode('performance');
                    setRtxReflections(!rtxReflections);
                  },
                },
                {
                  id: 'bloom',
                  title: 'RTX Volumetric God-Rays & Bloom',
                  desc: 'Atmospheric light shafts and vibrant bloom halos across badges and buttons',
                  active: rtxEnabled && graphicsMode !== 'simple' && rtxVolumetricBloom,
                  toggle: () => {
                    if (!rtxEnabled) setRtxEnabled(true);
                    if (graphicsMode === 'simple') setGraphicsMode('performance');
                    setRtxVolumetricBloom(!rtxVolumetricBloom);
                  },
                },
                {
                  id: 'glow',
                  title: 'Luminous UI & Ambient Glow',
                  desc: 'Glowing panel borders, luminous hero halos, and ambient workspace color aura',
                  active: glowEnabled && graphicsMode !== 'simple',
                  toggle: () => {
                    const next = !glowEnabled;
                    setGlowEnabled(next);
                    if (next && graphicsMode === 'simple') setGraphicsMode('medium');
                  },
                },
              ].map((feat) => (
                <div
                  key={feat.id}
                  className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${
                    feat.active
                      ? feat.id === 'glow'
                        ? 'border-violet-300 dark:border-violet-800/80 bg-violet-50/40 dark:bg-violet-950/25'
                        : 'border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/40 dark:bg-emerald-950/25'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 opacity-80'
                  }`}
                >
                  <div className="pr-2">
                    <div className="text-xs font-black text-slate-900 dark:text-white">{feat.title}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                      {feat.desc}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      feat.toggle();
                    }}
                    className={`w-11 h-6 shrink-0 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                      feat.active
                        ? feat.id === 'glow'
                          ? 'bg-violet-600 justify-end'
                          : 'bg-emerald-500 justify-end'
                        : 'bg-slate-300 dark:bg-slate-700 justify-start'
                    }`}
                  >
                    <div className="bg-white w-4 h-4 rounded-full shadow-xs" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Left Column: Interactive Particle Visual Effects Studio */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-500" />
                  <span>Interactive Particle Visual Effects</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Customize ambient & interactive background particles, or remove them completely anytime.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !particlesEnabled;
                  soundFx.playClick();
                  setParticlesEnabled(next);
                  triggerSaveNotice(
                    next
                      ? 'Particle visual effects enabled!'
                      : 'Particle visual effects removed.'
                  );
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer shrink-0 ${
                  particlesEnabled
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {particlesEnabled ? 'Active (Remove FX)' : 'Removed (Enable FX)'}
              </button>
            </div>

            {/* Particle Style Presets */}
            <div className={`space-y-2.5 transition-opacity ${particlesEnabled ? 'opacity-100' : 'opacity-45 pointer-events-none'}`}>
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Particle Visual Style (6 Themes)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PARTICLE_PRESET_CATALOG.map((p) => {
                  const isSelected = particlePreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        soundFx.playPop();
                        setParticlePreset(p.id);
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <QuizMeIcon name={p.icon} className="w-5 h-5 shrink-0" />
                        <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400">
                          {p.badge}
                        </span>
                      </div>
                      <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {p.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-tight">
                        {p.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Density & Speed Controls */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Particle Count Density
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'medium', 'high'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setParticleDensity(d);
                        }}
                        className={`py-1.5 rounded-xl text-[11px] font-bold capitalize cursor-pointer ${
                          particleDensity === d
                            ? 'bg-indigo-600 text-white font-black'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Particle Drift Speed
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['slow', 'normal', 'fast'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setParticleSpeed(s);
                        }}
                        className={`py-1.5 rounded-xl text-[11px] font-bold capitalize cursor-pointer ${
                          particleSpeed === s
                            ? 'bg-indigo-600 text-white font-black'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive Cursor Repulsion & Click Burst */}
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Interactive Cursor Physics & Click Bursts
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Particles gently part around your cursor and burst when you click anywhere
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setParticleInteractive(!particleInteractive);
                  }}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                    particleInteractive ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                  }`}
                >
                  <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
                </button>
              </div>
            </div>

            {/* Ambient Glow Orbs Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Ambient Color Aura Orbs
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Soft gradient light halos in the background workspace
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setAmbientOrbsEnabled(!ambientOrbsEnabled);
                }}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  ambientOrbsEnabled ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
              </button>
            </div>
          </div>

          {/* Right Column: Advanced Study Features, Eye Comfort & Accessibility */}
          <div className="p-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Advanced Cognitive, Eye Comfort & Motion Controls
            </h3>

            {/* Night Study Eye Comfort Warmth Slider */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Night Study Eye-Comfort Filter (Blue-Light Shield)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Adds a warm amber reading tint to reduce eye strain during late study sessions
                  </div>
                </div>
                <span className="text-xs font-mono font-black text-amber-600 dark:text-amber-400">
                  {eyeComfortWarmth}%
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="40"
                step="5"
                value={eyeComfortWarmth}
                onChange={(e) => setEyeComfortWarmth(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            {/* Adaptive Difficulty Auto-Scaling */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Smart Adaptive Difficulty Scaling
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Automatically tunes question complexity based on your recent accuracy
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setAdaptiveDifficultyEnabled(!adaptiveDifficultyEnabled);
                }}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  adaptiveDifficultyEnabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
              </button>
            </div>

            {/* Auto Streak Shield Protection */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Streak Freeze Auto-Shield
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Protects your daily study streak using reserve Gems if you miss a day
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setStreakShieldAutoEnabled(!streakShieldAutoEnabled);
                }}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  streakShieldAutoEnabled ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
              </button>
            </div>

            {/* High Contrast Mode */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  High Contrast Borders & Outlines
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sharpens card borders and increases text contrast
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setHighContrast(!highContrast);
                }}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  highContrast ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
              </button>
            </div>

            {/* Confetti Celebrations */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Victory Confetti Celebrations
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Celebratory bursts on 100% scores and level-up milestones
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setConfettiEnabled(!confettiEnabled);
                }}
                className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                  confettiEnabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
              </button>
            </div>

            {/* Starter Tutorial & Live Customizer Startup Preference */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Show Starter Tutorial &amp; Customizer on Startup
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Open the interactive companion, theme, voice, and quiz setup walkthrough automatically when entering QuizMe
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {onOpenStarterTutorial && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onOpenStarterTutorial();
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                  >
                    Launch Now
                  </button>
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={showTutorialOnStartup}
                  aria-label="Show Starter Tutorial and Customizer on Startup"
                  onClick={() => {
                    soundFx.playClick();
                    const next = !showTutorialOnStartup;
                    setShowTutorialStartupState(next);
                    setShowTutorialOnStartup(next);
                  }}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                    showTutorialOnStartup ? 'bg-indigo-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                  }`}
                >
                  <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
                </button>
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* Section 5: Data, Profile & Backup */}
      {activeSection === 'data' && (
        <div className="max-w-3xl space-y-6">
          {/* Account & Session: Sign In / Sign Out */}
          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-500" />
                <span>Account & Cloud Session</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {user
                  ? `Signed in as ${user.displayName || user.email} (${user.email})`
                  : isGuestMode
                  ? 'Currently in Guest Preview Mode (local storage).'
                  : 'Not signed in.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {user ? (
                <button
                  type="button"
                  onClick={async () => {
                    soundFx.playClick();
                    try {
                      await logout();
                      triggerSaveNotice('Successfully signed out.');
                    } catch {
                      // ignore
                    }
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm cursor-pointer transition-all"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out of Account</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    soundFx.playClick();
                    try {
                      await signInWithGoogle();
                      triggerSaveNotice('Successfully signed in with Google.');
                    } catch {
                      // ignore
                    }
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm cursor-pointer transition-all"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In with Google</span>
                </button>
              )}

              {isGuestMode && !user && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    exitGuestMode();
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs cursor-pointer transition-all"
                >
                  <span>Exit Guest Mode</span>
                </button>
              )}
            </div>
          </div>

          <div className="p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Profile Data & Assessment Backup
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Export your accumulated XP, history records, and custom configuration as a portable JSON file.
              </p>
            </div>

            {/* Backup & Restore Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={handleExportData}
                className="flex items-center justify-center gap-2 p-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-500/20 cursor-pointer transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Export Complete Backup (JSON)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 p-4 rounded-2xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs cursor-pointer transition-all"
              >
                <Upload className="w-4 h-4" />
                <span>Restore Backup from File</span>
              </button>

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileImport}
                accept=".json"
                className="hidden"
              />
            </div>

            {onOpenIntegrationsCenter && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onOpenIntegrationsCenter();
                  }}
                  className="w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 font-bold text-xs hover:brightness-95 cursor-pointer transition-all"
                >
                  <Compass className="w-4 h-4" />
                  <span>Open Data Portability, Sync &amp; Integrations Center</span>
                </button>
              </div>
            )}

            {/* Danger Zone: Clear History & Reset Stats */}
            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <label className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>Danger Zone</span>
              </label>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Are you sure you want to clear all past quiz history records?')) {
                      onUpdateHistoryRecords([]);
                      soundFx.playClick();
                      triggerSaveNotice('Quiz history cleared.');
                    }
                  }}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 font-bold text-xs hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All Past Quiz Records</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    onUpdateStats(createFreshResetStats(stats));
                    if (user?.uid) {
                      await resetAllSignedInUsersLevelsInFirestore(user.uid);
                    }
                    soundFx.playClick();
                    triggerSaveNotice('All signed-in levels & XP reset to Level 1 (0 XP)!');
                  }}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 font-bold text-xs hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset Level & Stats to Level 1</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'security' && (
        <AccountSecurityCenter />
      )}
      </div>

      <ThemeFullScreenPreviewModal
        worldId={fullScreenPreviewWorldId}
        onClose={() => setFullScreenPreviewWorldId(null)}
        onApplied={(name) => triggerSaveNotice(`Applied ${name} Visual World!`)}
      />

      {showFontLibraryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Font Library Studio"
        >
          <div className="w-full max-w-6xl max-h-[92dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Font Library &amp; Typography Studio
              </span>
              <button
                type="button"
                onClick={() => setShowFontLibraryModal(false)}
                aria-label="Close Font Library Studio"
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <FontLibraryStudio onStatusMessage={(msg) => triggerSaveNotice(msg)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
