import { useEffect, useState } from 'react';

export type MotionAnimationStyle = 'bouncy' | 'smooth' | 'snappy' | 'minimal';
export type MotionGraphicsMode = 'simple' | 'medium' | 'performance' | 'ultra';
export type MotionCategory = 'subtle' | 'expressive' | 'celebratory' | 'immersive';
export type MotionIntensity = 'subtle' | 'normal' | 'extra';

export const MOTION_DURATIONS = {
  subtle: 0.16,
  expressive: 0.28,
  celebratory: 0.48,
  immersive: 0.56,
} as const;

export const MOTION_EASINGS = {
  standard: [0.22, 1, 0.36, 1] as const,
  decelerate: [0.16, 1, 0.3, 1] as const,
  accelerate: [0.4, 0, 1, 1] as const,
  emphasized: [0.2, 0.9, 0.3, 1.05] as const,
} as const;

export interface MotionConfigOptions {
  reducedMotion?: boolean;
  animationStyle?: MotionAnimationStyle;
  graphicsMode?: MotionGraphicsMode;
  osReducedMotion?: boolean | null;
  respectOsReducedMotion?: boolean;
  intensity?: MotionIntensity;
  mascotAnimationsEnabled?: boolean;
  animatedBackgroundsEnabled?: boolean;
  decorativeEffectsEnabled?: boolean;
  soundSyncEnabled?: boolean;
  cardHoverLiftEnabled?: boolean;
  buttonBounceEnabled?: boolean;
}

export interface ResolvedMotionRuntime extends Required<MotionConfigOptions> {
  canAnimate: boolean;
  isDesktopFinePointer: boolean;
}

/**
 * Determines whether expressive UI animations should play.
 * Respects OS prefers-reduced-motion (when respectOsReducedMotion !== false),
 * app reducedMotion toggle, minimal animation style, and simple graphics mode.
 */
export function shouldAnimateUI(options: MotionConfigOptions): boolean {
  if (options.osReducedMotion && options.respectOsReducedMotion !== false) return false;
  if (options.reducedMotion) return false;
  if (options.animationStyle === 'minimal') return false;
  if (options.graphicsMode === 'simple') return false;
  return true;
}

/**
 * Scalar multiplier derived from user's chosen animation intensity.
 */
export function getIntensityMultiplier(intensity: MotionIntensity = 'normal'): number {
  if (intensity === 'subtle') return 0.65;
  if (intensity === 'extra') return 1.25;
  return 1;
}

/**
 * Returns crisp compositor-safe spring transition parameters tuned to the active animation style.
 */
export function getSpringTransition(
  animationStyle: MotionAnimationStyle = 'bouncy',
  delaySeconds = 0,
  intensity: MotionIntensity = 'normal'
) {
  const mult = getIntensityMultiplier(intensity);
  if (animationStyle === 'snappy') {
    return {
      type: 'spring' as const,
      stiffness: Math.round(440 * (intensity === 'subtle' ? 1.08 : 1)),
      damping: intensity === 'extra' ? 24 : 30,
      mass: 0.75,
      delay: delaySeconds,
    };
  }
  if (animationStyle === 'smooth') {
    return {
      type: 'spring' as const,
      stiffness: 290,
      damping: intensity === 'extra' ? 22 : 26,
      mass: 0.9,
      delay: delaySeconds,
    };
  }
  // 'bouncy' default: playful & lively settle without excessive wobble
  return {
    type: 'spring' as const,
    stiffness: Math.round(360 * (intensity === 'extra' ? 1.06 : 1)),
    damping: Math.max(15, Math.round(22 / (mult > 1 ? 1.12 : 1))),
    mass: 0.8,
    delay: delaySeconds,
  };
}

/**
 * Returns semantic category transitions tuned across Subtle, Expressive, Celebratory, and Immersive tiers.
 */
export function getCategoryTransition(
  category: MotionCategory,
  options: MotionConfigOptions = {},
  delaySeconds = 0
) {
  if (!shouldAnimateUI(options)) {
    return { duration: 0, delay: 0 };
  }
  const style = options.animationStyle || 'bouncy';
  const intensity = options.intensity || 'normal';

  if (category === 'subtle') {
    return {
      duration: MOTION_DURATIONS.subtle,
      ease: MOTION_EASINGS.standard,
      delay: delaySeconds,
    };
  }
  if (category === 'expressive') {
    return getSpringTransition(style, delaySeconds, intensity);
  }
  if (category === 'celebratory') {
    return {
      type: 'spring' as const,
      stiffness: style === 'snappy' ? 420 : 320,
      damping: intensity === 'subtle' ? 24 : 16,
      mass: 0.85,
      delay: delaySeconds,
    };
  }
  // immersive
  return {
    duration: MOTION_DURATIONS.immersive,
    ease: MOTION_EASINGS.decelerate,
    delay: delaySeconds,
  };
}

/**
 * View / page switch transition props for wrapping top-level tab panels.
 */
export function getViewTransitionProps(options: MotionConfigOptions) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: false as const,
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }

  const mult = getIntensityMultiplier(options.intensity || 'normal');
  const yOffset = Math.round(12 * mult);

  return {
    initial: { opacity: 0, y: yOffset, scale: 0.992 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: -Math.round(yOffset * 0.65), scale: 0.994 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', 0, options.intensity || 'normal'),
  };
}

/**
 * Staggered card/list item entrance props using transform + opacity only.
 */
export function getStaggerCardProps(
  index: number,
  options: MotionConfigOptions,
  maxDelayCap = 0.28
) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: false as const,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }

  const mult = getIntensityMultiplier(options.intensity || 'normal');
  const delay = Math.min(maxDelayCap, Math.max(0, index) * 0.045);
  return {
    initial: { opacity: 0, y: Math.round(14 * mult), scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', delay, options.intensity || 'normal'),
  };
}

/**
 * Scroll-triggered staggered section/card reveal props (once: true, no scroll hijacking).
 */
export function getScrollRevealProps(
  options: MotionConfigOptions,
  index = 0,
  maxDelayCap = 0.24
) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: false as const,
      whileInView: { opacity: 1, y: 0, scale: 1 },
      viewport: { once: true, amount: 0.12 as const },
      transition: { duration: 0 },
    };
  }

  const mult = getIntensityMultiplier(options.intensity || 'normal');
  const delay = Math.min(maxDelayCap, Math.max(0, index) * 0.045);
  return {
    initial: { opacity: 0, y: Math.round(16 * mult), scale: 0.985 },
    whileInView: { opacity: 1, y: 0, scale: 1 },
    viewport: { once: true, amount: 0.12 as const },
    transition: getSpringTransition(options.animationStyle || 'bouncy', delay, options.intensity || 'normal'),
  };
}

/**
 * Question stage transition props when stepping through interactive quiz items.
 */
export function getQuestionStageProps(options: MotionConfigOptions) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: false as const,
      animate: { opacity: 1, x: 0, scale: 1 },
      exit: { opacity: 1, x: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }

  const mult = getIntensityMultiplier(options.intensity || 'normal');
  const xOffset = Math.round(18 * mult);

  return {
    initial: { opacity: 0, x: xOffset, scale: 0.99 },
    animate: { opacity: 1, x: 0, scale: 1 },
    exit: { opacity: 0, x: -Math.round(xOffset * 0.8), scale: 0.99 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', 0, options.intensity || 'normal'),
  };
}

/**
 * Floating popover / drawer spring entrance props.
 */
export function getPopoverSpringProps(options: MotionConfigOptions) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: false as const,
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 14, scale: 0.94 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 10, scale: 0.95 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', 0, options.intensity || 'normal'),
  };
}

/**
 * Modal backdrop & panel motion presets.
 */
export function getModalBackdropProps(options: MotionConfigOptions) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: { opacity: 1 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.08 },
    };
  }
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: 0.2, ease: MOTION_EASINGS.standard },
  };
}

export function getModalPanelProps(options: MotionConfigOptions) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: { opacity: 1, scale: 1, y: 0 },
      animate: { opacity: 1, scale: 1, y: 0 },
      exit: { opacity: 0 },
      transition: { duration: 0.08 },
    };
  }
  return {
    initial: { opacity: 0, scale: 0.95, y: 16 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.96, y: 10 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', 0, options.intensity || 'normal'),
  };
}

export function getDrawerPanelProps(
  side: 'right' | 'left' | 'bottom' = 'right',
  options: MotionConfigOptions = {}
) {
  if (!shouldAnimateUI(options)) {
    return {
      initial: { opacity: 1, x: 0, y: 0 },
      animate: { opacity: 1, x: 0, y: 0 },
      exit: { opacity: 0 },
      transition: { duration: 0.08 },
    };
  }
  const transition = getSpringTransition(
    options.animationStyle || 'snappy',
    0,
    options.intensity || 'normal'
  );
  if (side === 'left') {
    return {
      initial: { x: '-100%', opacity: 0.92 },
      animate: { x: 0, opacity: 1 },
      exit: { x: '-100%', opacity: 0.92 },
      transition,
    };
  }
  if (side === 'bottom') {
    return {
      initial: { y: '100%', opacity: 0.92 },
      animate: { y: 0, opacity: 1 },
      exit: { y: '100%', opacity: 0.92 },
      transition,
    };
  }
  return {
    initial: { x: '100%', opacity: 0.92 },
    animate: { x: 0, opacity: 1 },
    exit: { x: '100%', opacity: 0.92 },
    transition,
  };
}

/**
 * Tactile hover and tap spring props for interactive cards and quiz tiles.
 */
export function getInteractiveTileProps(options: MotionConfigOptions) {
  if (!shouldAnimateUI(options) || options.cardHoverLiftEnabled === false) {
    return {};
  }

  const mult = getIntensityMultiplier(options.intensity || 'normal');
  const yLift = -Math.round(2 * mult);

  return {
    whileHover: { y: yLift, scale: options.intensity === 'subtle' ? 1.006 : 1.012 },
    whileTap: { scale: 0.98 },
    transition: { type: 'spring' as const, stiffness: 420, damping: 24 },
  };
}

/**
 * Reads the live motion configuration written to <html> dataset attributes by ThemeContext
 * together with OS reduced-motion and pointer capability media queries.
 */
export function readDomMotionConfig(): ResolvedMotionRuntime {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      reducedMotion: false,
      animationStyle: 'bouncy',
      graphicsMode: 'performance',
      osReducedMotion: false,
      respectOsReducedMotion: true,
      intensity: 'normal',
      mascotAnimationsEnabled: true,
      animatedBackgroundsEnabled: true,
      decorativeEffectsEnabled: true,
      soundSyncEnabled: true,
      cardHoverLiftEnabled: true,
      buttonBounceEnabled: true,
      canAnimate: true,
      isDesktopFinePointer: false,
    };
  }

  const ds = document.documentElement.dataset;
  const osReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isDesktopFinePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const rawStyle = (ds.animationStyle || ds.motion || 'bouncy') as MotionAnimationStyle;
  const animationStyle: MotionAnimationStyle =
    rawStyle === 'smooth' || rawStyle === 'snappy' || rawStyle === 'minimal' ? rawStyle : 'bouncy';
  const rawGfx = (ds.graphicsMode || 'performance') as MotionGraphicsMode;
  const graphicsMode: MotionGraphicsMode =
    rawGfx === 'simple' || rawGfx === 'medium' || rawGfx === 'ultra' ? rawGfx : 'performance';
  const rawIntensity = (ds.animationIntensity || 'normal') as MotionIntensity;
  const intensity: MotionIntensity =
    rawIntensity === 'subtle' || rawIntensity === 'extra' ? rawIntensity : 'normal';

  const respectOsReducedMotion = ds.respectOsMotion !== 'false';
  const reducedMotion = ds.motion === 'reduced';
  const mascotAnimationsEnabled = ds.mascotMotion !== 'off';
  const animatedBackgroundsEnabled = ds.animatedBg !== 'off';
  const decorativeEffectsEnabled = ds.decorativeFx !== 'off';
  const soundSyncEnabled = ds.soundSync !== 'off';
  const cardHoverLiftEnabled = ds.cardLift !== 'false';
  const buttonBounceEnabled = ds.buttonBounce !== 'false';

  const canAnimate = shouldAnimateUI({
    reducedMotion,
    animationStyle,
    graphicsMode,
    osReducedMotion,
    respectOsReducedMotion,
  });

  return {
    reducedMotion,
    animationStyle,
    graphicsMode,
    osReducedMotion,
    respectOsReducedMotion,
    intensity,
    mascotAnimationsEnabled,
    animatedBackgroundsEnabled,
    decorativeEffectsEnabled,
    soundSyncEnabled,
    cardHoverLiftEnabled,
    buttonBounceEnabled,
    canAnimate,
    isDesktopFinePointer,
  };
}

/**
 * React hook subscribing to live DOM motion attributes and OS reduced-motion / pointer queries.
 */
export function useMotionConfig(): ResolvedMotionRuntime {
  const [config, setConfig] = useState<ResolvedMotionRuntime>(() => readDomMotionConfig());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const refresh = () => setConfig(readDomMotionConfig());
    refresh();

    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [
        'data-motion',
        'data-animation-style',
        'data-animation-intensity',
        'data-graphics-mode',
        'data-respect-os-motion',
        'data-mascot-motion',
        'data-animated-bg',
        'data-decorative-fx',
        'data-sound-sync',
        'data-card-lift',
        'data-button-bounce',
      ],
    });

    const mqlReduce =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const mqlPointer =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null;

    mqlReduce?.addEventListener?.('change', refresh);
    mqlPointer?.addEventListener?.('change', refresh);

    return () => {
      observer.disconnect();
      mqlReduce?.removeEventListener?.('change', refresh);
      mqlPointer?.removeEventListener?.('change', refresh);
    };
  }, []);

  return config;
}
