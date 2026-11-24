export type MotionAnimationStyle = 'bouncy' | 'smooth' | 'snappy' | 'minimal';
export type MotionGraphicsMode = 'simple' | 'medium' | 'performance' | 'ultra';

export interface MotionConfigOptions {
  reducedMotion?: boolean;
  animationStyle?: MotionAnimationStyle;
  graphicsMode?: MotionGraphicsMode;
  osReducedMotion?: boolean | null;
}

/**
 * Determines whether expressive UI animations should play.
 * Respects OS prefers-reduced-motion, app reducedMotion toggle,
 * minimal animation style, and simple graphics mode.
 */
export function shouldAnimateUI(options: MotionConfigOptions): boolean {
  if (options.osReducedMotion) return false;
  if (options.reducedMotion) return false;
  if (options.animationStyle === 'minimal') return false;
  if (options.graphicsMode === 'simple') return false;
  return true;
}

/**
 * Returns crisp compositor-safe spring transition parameters tuned to the active animation style.
 */
export function getSpringTransition(
  animationStyle: MotionAnimationStyle = 'bouncy',
  delaySeconds = 0
) {
  if (animationStyle === 'snappy') {
    return {
      type: 'spring' as const,
      stiffness: 440,
      damping: 30,
      mass: 0.75,
      delay: delaySeconds,
    };
  }
  if (animationStyle === 'smooth') {
    return {
      type: 'spring' as const,
      stiffness: 290,
      damping: 26,
      mass: 0.9,
      delay: delaySeconds,
    };
  }
  // 'bouncy' default: playful & lively settle without excessive wobble
  return {
    type: 'spring' as const,
    stiffness: 360,
    damping: 22,
    mass: 0.8,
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
      transition: { duration: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 12, scale: 0.992 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', 0),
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

  const delay = Math.min(maxDelayCap, Math.max(0, index) * 0.045);
  return {
    initial: { opacity: 0, y: 14, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', delay),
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
      transition: { duration: 0 },
    };
  }

  return {
    initial: { opacity: 0, x: 18, scale: 0.99 },
    animate: { opacity: 1, x: 0, scale: 1 },
    transition: getSpringTransition(options.animationStyle || 'bouncy', 0),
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
    transition: getSpringTransition(options.animationStyle || 'bouncy', 0),
  };
}

/**
 * Tactile hover and tap spring props for interactive cards and quiz tiles.
 */
export function getInteractiveTileProps(options: MotionConfigOptions) {
  if (!shouldAnimateUI(options)) {
    return {};
  }

  return {
    whileHover: { y: -2, scale: 1.012 },
    whileTap: { scale: 0.98 },
    transition: { type: 'spring' as const, stiffness: 420, damping: 24 },
  };
}
