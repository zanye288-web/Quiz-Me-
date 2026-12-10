import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { Check, Loader2 } from 'lucide-react';
import {
  getDrawerPanelProps,
  getModalBackdropProps,
  getModalPanelProps,
  getSpringTransition,
  useMotionConfig,
} from '../../utils/motionPresets';
import { SoundEventId, soundFx } from '../../utils/audioEngine';

/**
 * Sound-synced animation helper: triggers audio feedback only when
 * soundFx is enabled AND the user's soundSyncEnabled preference is active.
 */
export function playSyncedSound(
  eventId: SoundEventId,
  options?: { soundSyncEnabled?: boolean; comboCount?: number }
): void {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.soundSync;
    if (attr === 'off') return;
  }
  if (options?.soundSyncEnabled === false) return;
  if (!soundFx.enabled) return;
  try {
    soundFx.playEvent(
      eventId,
      options?.comboCount !== undefined ? { streak: options.comboCount } : undefined
    );
  } catch {
    // Non-blocking fallback when audio context is not unlocked yet
  }
}

interface MotionModalShellProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
  backdropClassName?: string;
  panelClassName?: string;
  zIndexClass?: string;
  closeOnBackdropClick?: boolean;
  ariaLabel?: string;
  playSoundOnOpen?: boolean;
}

export const MotionModalShell: React.FC<MotionModalShellProps> = ({
  isOpen,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
  backdropClassName = 'bg-slate-950/65 backdrop-blur-xs',
  panelClassName = '',
  zIndexClass = 'z-50',
  closeOnBackdropClick = true,
  ariaLabel,
  playSoundOnOpen = true,
}) => {
  const motionCfg = useMotionConfig();
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !prevOpenRef.current && playSoundOnOpen) {
      playSyncedSound('ui.modal_open', { soundSyncEnabled: motionCfg.soundSyncEnabled });
    } else if (!isOpen && prevOpenRef.current && playSoundOnOpen) {
      playSyncedSound('ui.modal_close', { soundSyncEnabled: motionCfg.soundSyncEnabled });
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, playSoundOnOpen, motionCfg.soundSyncEnabled]);

  useEffect(() => {
    if (!isOpen || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const backdropProps = getModalBackdropProps(motionCfg);
  const panelProps = getModalPanelProps(motionCfg);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          {...backdropProps}
          onClick={closeOnBackdropClick && onClose ? onClose : undefined}
          className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-3 sm:p-5 ${backdropClassName}`}
        >
          <motion.div
            {...panelProps}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidthClass} ${panelClassName}`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface MotionDrawerShellProps {
  isOpen: boolean;
  onClose: () => void;
  side?: 'right' | 'left' | 'bottom';
  children: React.ReactNode;
  panelClassName?: string;
  backdropClassName?: string;
  zIndexClass?: string;
  ariaLabel?: string;
  playSoundOnOpen?: boolean;
}

export const MotionDrawerShell: React.FC<MotionDrawerShellProps> = ({
  isOpen,
  onClose,
  side = 'right',
  children,
  panelClassName = '',
  backdropClassName = 'bg-slate-950/60 backdrop-blur-xs',
  zIndexClass = 'z-50',
  ariaLabel,
  playSoundOnOpen = true,
}) => {
  const motionCfg = useMotionConfig();
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !prevOpenRef.current && playSoundOnOpen) {
      playSyncedSound('ui.drawer_open', { soundSyncEnabled: motionCfg.soundSyncEnabled });
    } else if (!isOpen && prevOpenRef.current && playSoundOnOpen) {
      playSyncedSound('ui.drawer_close', { soundSyncEnabled: motionCfg.soundSyncEnabled });
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, playSoundOnOpen, motionCfg.soundSyncEnabled]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const backdropProps = getModalBackdropProps(motionCfg);
  const drawerProps = getDrawerPanelProps(side, motionCfg);

  const alignmentClass =
    side === 'left'
      ? 'justify-start items-stretch'
      : side === 'bottom'
      ? 'justify-center items-end'
      : 'justify-end items-stretch';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          {...backdropProps}
          onClick={onClose}
          className={`fixed inset-0 ${zIndexClass} flex ${alignmentClass} ${backdropClassName}`}
        >
          <motion.div
            {...drawerProps}
            onClick={(e) => e.stopPropagation()}
            className={panelClassName}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface MotionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  magnetic?: boolean;
  ripple?: boolean;
  loading?: boolean;
  success?: boolean;
  shimmer?: boolean;
  soundEvent?: SoundEventId;
  children: React.ReactNode;
}

export const MotionButton: React.FC<MotionButtonProps> = ({
  magnetic = false,
  ripple = true,
  loading = false,
  success = false,
  shimmer = false,
  soundEvent,
  className = '',
  onClick,
  disabled,
  children,
  ...rest
}) => {
  const motionCfg = useMotionConfig();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [rippleOrigin, setRippleOrigin] = useState<{ x: number; y: number; key: number } | null>(null);

  const magX = useMotionValue(0);
  const magY = useMotionValue(0);
  const smoothX = useSpring(magX, { stiffness: 320, damping: 24 });
  const smoothY = useSpring(magY, { stiffness: 320, damping: 24 });

  const enableDynamic =
    motionCfg.canAnimate && motionCfg.buttonBounceEnabled && !disabled && !loading;
  const enableMagnetic = magnetic && enableDynamic && motionCfg.isDesktopFinePointer;

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!enableMagnetic || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / rect.width) * 8;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / rect.height) * 6;
    magX.set(Math.max(-4, Math.min(4, dx)));
    magY.set(Math.max(-3, Math.min(3, dy)));
  };

  const handleMouseLeave = () => {
    magX.set(0);
    magY.set(0);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || loading) return;
    if (ripple && motionCfg.canAnimate && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setRippleOrigin({
        x: e.clientX ? e.clientX - rect.left : rect.width / 2,
        y: e.clientY ? e.clientY - rect.top : rect.height / 2,
        key: Date.now(),
      });
    }
    if (soundEvent) {
      playSyncedSound(soundEvent, { soundSyncEnabled: motionCfg.soundSyncEnabled });
    }
    onClick?.(e);
  };

  return (
    <motion.button
      ref={btnRef}
      disabled={disabled || loading}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={enableMagnetic ? { x: smoothX, y: smoothY } : undefined}
      whileHover={enableDynamic ? { scale: 1.02, y: -1 } : undefined}
      whileTap={enableDynamic ? { scale: 0.97, y: 1 } : undefined}
      transition={getSpringTransition(motionCfg.animationStyle, 0, motionCfg.intensity)}
      className={`relative overflow-hidden ${shimmer && motionCfg.canAnimate ? 'qm-cta-shimmer' : ''} ${className}`}
      {...(rest as any)}
    >
      {rippleOrigin && motionCfg.canAnimate && (
        <motion.span
          key={rippleOrigin.key}
          aria-hidden="true"
          initial={{ scale: 0, opacity: 0.35 }}
          animate={{ scale: 3.4, opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          onAnimationComplete={() => setRippleOrigin(null)}
          style={{
            left: rippleOrigin.x,
            top: rippleOrigin.y,
            width: 80,
            height: 80,
            marginLeft: -40,
            marginTop: -40,
          }}
          className="pointer-events-none absolute rounded-full bg-white/40"
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-2 whitespace-nowrap">
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : success ? (
          <motion.span
            initial={motionCfg.canAnimate ? { scale: 0.5, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 450, damping: 20 }}
            className="inline-flex items-center shrink-0"
          >
            <Check className="w-4 h-4" />
          </motion.span>
        ) : null}
        {children}
      </span>
    </motion.button>
  );
};

interface MotionInteractiveCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  tilt3d?: boolean;
  staggerIndex?: number;
  maxTiltDeg?: number;
}

export const MotionInteractiveCard: React.FC<MotionInteractiveCardProps> = ({
  children,
  className = '',
  onClick,
  tilt3d = true,
  staggerIndex = 0,
  maxTiltDeg = 3.2,
}) => {
  const motionCfg = useMotionConfig();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const px = useMotionValue(0);
  const py = useMotionValue(0);

  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-maxTiltDeg, maxTiltDeg]), {
    stiffness: 260,
    damping: 22,
  });
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [maxTiltDeg, -maxTiltDeg]), {
    stiffness: 260,
    damping: 22,
  });

  const canLift = motionCfg.canAnimate && motionCfg.cardHoverLiftEnabled;
  const canTilt = tilt3d && canLift && motionCfg.isDesktopFinePointer && motionCfg.intensity !== 'subtle';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canTilt || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    px.set((e.clientX - rect.left) / rect.width - 0.5);
    py.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    px.set(0);
    py.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      initial={motionCfg.canAnimate ? { opacity: 0, y: 12, scale: 0.985 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={canLift ? { y: -2 } : undefined}
      whileTap={onClick && canLift ? { scale: 0.988 } : undefined}
      transition={getSpringTransition(
        motionCfg.animationStyle,
        Math.min(0.24, Math.max(0, staggerIndex) * 0.045),
        motionCfg.intensity
      )}
      style={
        canTilt
          ? {
              transformPerspective: 900,
              rotateX,
              rotateY,
            }
          : undefined
      }
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface MotionAccordionProps {
  isOpen: boolean;
  children: React.ReactNode;
  className?: string;
}

export const MotionAccordion: React.FC<MotionAccordionProps> = ({
  isOpen,
  children,
  className = '',
}) => {
  const motionCfg = useMotionConfig();

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={motionCfg.canAnimate ? { height: 0, opacity: 0 } : false}
          animate={{ height: 'auto', opacity: 1 }}
          exit={motionCfg.canAnimate ? { height: 0, opacity: 0 } : { opacity: 0 }}
          transition={
            motionCfg.canAnimate
              ? { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              : { duration: 0.05 }
          }
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  durationMs = 680,
  prefix = '',
  suffix = '',
  decimals = 0,
  className = '',
}) => {
  const motionCfg = useMotionConfig();
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    if (!motionCfg.canAnimate || durationMs <= 0) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startVal = currentRef.current;
    const delta = value - startVal;
    if (Math.abs(delta) < 0.001) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + delta * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
        setDisplayValue(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, motionCfg.canAnimate]);

  const formatted =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.round(displayValue).toLocaleString();

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

interface AnimatedProgressBarProps {
  percent: number;
  trackClassName?: string;
  fillClassName?: string;
  shimmer?: boolean;
  heightClassName?: string;
}

export const AnimatedProgressBar: React.FC<AnimatedProgressBarProps> = ({
  percent,
  trackClassName = 'bg-slate-200 dark:bg-slate-800',
  fillClassName = 'bg-indigo-600 dark:bg-indigo-500',
  shimmer = true,
  heightClassName = 'h-2.5',
}) => {
  const motionCfg = useMotionConfig();
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className={`w-full ${heightClassName} rounded-full overflow-hidden ${trackClassName}`}>
      <motion.div
        initial={motionCfg.canAnimate ? { width: 0 } : false}
        animate={{ width: `${clamped}%` }}
        transition={
          motionCfg.canAnimate
            ? getSpringTransition(motionCfg.animationStyle, 0.04, motionCfg.intensity)
            : { duration: 0 }
        }
        className={`h-full rounded-full ${fillClassName} ${
          shimmer && motionCfg.canAnimate ? 'qm-cta-shimmer' : ''
        }`}
      />
    </div>
  );
};

interface AnimatedProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  progressColor?: string;
  className?: string;
  children?: React.ReactNode;
}

export const AnimatedProgressRing: React.FC<AnimatedProgressRingProps> = ({
  percent,
  size = 96,
  strokeWidth = 8,
  trackColor = 'rgba(148, 163, 184, 0.22)',
  progressColor = 'var(--qm-primary, #4f46e5)',
  className = '',
  children,
}) => {
  const motionCfg = useMotionConfig();
  const gradId = useId().replace(/:/g, '');
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const targetOffset = circumference * (1 - clamped / 100);

  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={`ringGrad_${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={progressColor} />
            <stop offset="100%" stopColor="var(--qm-accent, #06b6d4)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#ringGrad_${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={motionCfg.canAnimate ? { strokeDashoffset: circumference } : false}
          animate={{ strokeDashoffset: targetOffset }}
          transition={
            motionCfg.canAnimate
              ? { duration: 0.85, ease: [0.16, 1, 0.3, 1] }
              : { duration: 0 }
          }
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      )}
    </div>
  );
};

export const TypingWaveIndicator: React.FC<{ className?: string; label?: string }> = ({
  className = '',
  label = 'Thinking...',
}) => {
  const motionCfg = useMotionConfig();

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <div className="inline-flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            animate={
              motionCfg.canAnimate
                ? {
                    y: [0, -4, 0],
                    opacity: [0.45, 1, 0.45],
                  }
                : undefined
            }
            transition={
              motionCfg.canAnimate
                ? {
                    duration: 0.72,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: i * 0.14,
                  }
                : undefined
            }
            className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400"
          />
        ))}
      </div>
      {label && <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>}
    </div>
  );
};

export const VoiceWaveformPulse: React.FC<{ active?: boolean; className?: string }> = ({
  active = true,
  className = '',
}) => {
  const motionCfg = useMotionConfig();

  return (
    <div className={`inline-flex items-center gap-0.5 h-4 ${className}`} aria-hidden="true">
      {[0.6, 1, 0.75, 0.95, 0.55].map((scalePeak, idx) => (
        <motion.span
          key={idx}
          animate={
            active && motionCfg.canAnimate
              ? {
                  scaleY: [0.32, scalePeak, 0.35],
                }
              : { scaleY: 0.35 }
          }
          transition={
            active && motionCfg.canAnimate
              ? {
                  duration: 0.6,
                  repeat: Infinity,
                  repeatType: 'reverse',
                  ease: 'easeInOut',
                  delay: idx * 0.09,
                }
              : { duration: 0.15 }
          }
          style={{ transformOrigin: 'center' }}
          className="w-0.5 h-full rounded-full bg-current"
        />
      ))}
    </div>
  );
};
