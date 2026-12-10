import React, { useEffect, useRef, useState } from 'react';
import { QuizMeIcon, QuizMeIconName } from '../icons/QuizMeIcons';
import { useTheme } from '../../context/ThemeContext';
import { shouldAnimateUI } from '../../utils/motionPresets';

export type LottieAssetName =
  | 'rocket'
  | 'fire'
  | 'trophy'
  | 'sparkles'
  | 'confetti'
  | 'bulb'
  | 'brain'
  | 'target'
  | 'zap'
  | 'gem';

export const LOTTIE_ANIMATION_MANIFEST: Record<
  LottieAssetName,
  { path: string; fallbackIcon: QuizMeIconName; label: string }
> = {
  rocket: { path: '/animations/rocket.json', fallbackIcon: 'rocket', label: 'Rocket launch' },
  fire: { path: '/animations/fire.json', fallbackIcon: 'flame', label: 'Streak flame' },
  trophy: { path: '/animations/trophy.json', fallbackIcon: 'trophy', label: 'Championship trophy' },
  sparkles: { path: '/animations/sparkles.json', fallbackIcon: 'sparkles', label: 'Sparkles highlight' },
  confetti: { path: '/animations/confetti.json', fallbackIcon: 'gift', label: 'Celebration confetti' },
  bulb: { path: '/animations/bulb.json', fallbackIcon: 'bulb', label: 'Idea lightbulb' },
  brain: { path: '/animations/brain.json', fallbackIcon: 'brain', label: 'AI intelligence' },
  target: { path: '/animations/target.json', fallbackIcon: 'target', label: 'Learning target' },
  zap: { path: '/animations/zap.json', fallbackIcon: 'bolt', label: 'Lightning energy' },
  gem: { path: '/animations/gem.json', fallbackIcon: 'gem', label: 'Mastery gem' },
};

const animationDataCache = new Map<string, Promise<object | null>>();
let lottiePlayerPromise: Promise<any> | null = null;

function getLottiePlayer(): Promise<any> {
  if (!lottiePlayerPromise) {
    lottiePlayerPromise = import('lottie-web/build/player/lottie_svg')
      .then((mod) => mod?.default || mod)
      .catch(() => {
        lottiePlayerPromise = null;
        return null;
      });
  }
  return lottiePlayerPromise;
}

function cloneAnimationData(source: object): object | null {
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(source);
    }
    return JSON.parse(JSON.stringify(source));
  } catch {
    return null;
  }
}

function loadLottieJson(assetPath: string): Promise<object | null> {
  const existing = animationDataCache.get(assetPath);
  if (existing) return existing;

  const promise = (async () => {
    try {
      if (typeof fetch !== 'function') return null;
      const res = await fetch(assetPath, { cache: 'no-cache' });
      if (!res.ok) {
        animationDataCache.delete(assetPath);
        return null;
      }
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        animationDataCache.delete(assetPath);
        return null;
      }
      const data = await res.json();
      if (data && typeof data === 'object' && Array.isArray((data as any).layers)) {
        return data as object;
      }
      animationDataCache.delete(assetPath);
      return null;
    } catch {
      animationDataCache.delete(assetPath);
      return null;
    }
  })();

  animationDataCache.set(assetPath, promise);
  return promise;
}

export function getLottieAssetInfo(name: LottieAssetName) {
  return LOTTIE_ANIMATION_MANIFEST[name];
}

export interface LottieBadgeProps {
  name: LottieAssetName;
  size?: number;
  loop?: boolean;
  autoplay?: boolean;
  speed?: number;
  className?: string;
  fallbackIconClassName?: string;
  /** Render vector fallback even if global animations are enabled */
  staticFallback?: boolean;
  ariaLabel?: string;
}

/**
 * Crash-safe animated vector component backed by locally bundled Lottie JSON
 * animations. Uses lottie_svg so masks, track mattes, and gradients render faithfully,
 * clones animation trees per instance, and animates fallback SVG icons smoothly.
 */
export const LottieBadge: React.FC<LottieBadgeProps> = ({
  name,
  size = 28,
  loop = true,
  autoplay = true,
  speed = 1,
  className = '',
  fallbackIconClassName = '',
  staticFallback = false,
  ariaLabel,
}) => {
  const { reducedMotion, animationStyle, graphicsMode } = useTheme();

  const canPlayLottie =
    !staticFallback &&
    shouldAnimateUI({
      reducedMotion,
      animationStyle,
      graphicsMode,
      osReducedMotion: false,
    });

  const meta = LOTTIE_ANIMATION_MANIFEST[name] || LOTTIE_ANIMATION_MANIFEST.sparkles;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [lottieReady, setLottieReady] = useState(false);

  useEffect(() => {
    if (!canPlayLottie || typeof window === 'undefined' || !containerRef.current) {
      setLottieReady(false);
      return;
    }

    let cancelled = false;
    let readyTimer: ReturnType<typeof setTimeout> | null = null;
    let instance: {
      destroy: () => void;
      setSpeed?: (s: number) => void;
      play?: () => void;
      addEventListener?: (name: string, cb: () => void) => void;
    } | null = null;

    (async () => {
      try {
        const [player, rawData] = await Promise.all([
          getLottiePlayer(),
          loadLottieJson(meta.path),
        ]);
        if (cancelled || !player || typeof player.loadAnimation !== 'function' || !rawData) {
          return;
        }
        const host = containerRef.current;
        if (!host || !host.isConnected) return;

        const animationData = cloneAnimationData(rawData);
        if (!animationData) return;

        host.replaceChildren();
        instance = player.loadAnimation({
          container: host,
          renderer: 'svg',
          loop,
          autoplay,
          animationData,
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid meet',
            progressiveLoad: false,
          },
        });
        if (!instance) return;

        const markReady = () => {
          if (!cancelled && host.querySelector('svg')) {
            setLottieReady(true);
          }
        };

        if (typeof instance.addEventListener === 'function') {
          instance.addEventListener('DOMLoaded', markReady);
          instance.addEventListener('data_failed', () => {
            if (!cancelled) setLottieReady(false);
          });
        }
        if (instance.setSpeed && speed !== 1) {
          instance.setSpeed(speed);
        }
        if (autoplay && typeof instance.play === 'function') {
          instance.play();
        }
        if (!cancelled && host.querySelector('svg')) {
          setLottieReady(true);
        } else {
          readyTimer = setTimeout(markReady, 120);
        }
      } catch {
        if (!cancelled) {
          setLottieReady(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (readyTimer) clearTimeout(readyTimer);
      setLottieReady(false);
      if (instance) {
        try {
          instance.destroy();
        } catch {
          // ignore cleanup errors
        }
        instance = null;
      }
      try {
        containerRef.current?.replaceChildren();
      } catch {
        // ignore DOM cleanup errors
      }
    };
  }, [canPlayLottie, meta.path, loop, autoplay, speed]);

  const iconSize = Math.max(14, Math.round(size * 0.78));

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      {canPlayLottie && (
        <div
          ref={containerRef}
          className={`qm-lottie-host w-full h-full transition-opacity duration-200 ${
            lottieReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      {(!canPlayLottie || !lottieReady) && (
        <span
          className={`absolute inset-0 m-auto flex items-center justify-center ${
            !staticFallback && !reducedMotion && animationStyle !== 'minimal'
              ? 'qm-icon-alive'
              : ''
          }`}
          style={{ width: iconSize, height: iconSize }}
        >
          <QuizMeIcon
            name={meta.fallbackIcon}
            className={`w-full h-full ${fallbackIconClassName}`}
          />
        </span>
      )}
    </span>
  );
};
