/**
 * Low-End Device Optimization Engine
 * Detects low-spec hardware (Chromebooks, budget phones, slow CPUs, low RAM)
 * and applies lightweight rendering, pauses heavy canvas animation loops,
 * and strips costly CSS blur/shadow GPU passes.
 */

const STORAGE_KEY = 'quizme_performance_mode_v1';

export interface DeviceSpecs {
  isLowEnd: boolean;
  concurrency: number;
  deviceMemoryGb: number | null;
  prefersReducedMotion: boolean;
  isMobile: boolean;
}

/**
 * Inspect client hardware specs
 */
export function detectDeviceCapabilities(): DeviceSpecs {
  if (typeof window === 'undefined') {
    return {
      isLowEnd: false,
      concurrency: 4,
      deviceMemoryGb: 4,
      prefersReducedMotion: false,
      isMobile: false,
    };
  }

  const concurrency = navigator.hardwareConcurrency || 4;
  const deviceMemoryGb = (navigator as any).deviceMemory || null;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );

  // Consider low-end if <= 4 CPU threads, <= 4GB RAM, or mobile device with low thread count
  const isLowEnd =
    concurrency <= 4 ||
    (deviceMemoryGb !== null && deviceMemoryGb <= 4) ||
    (isMobile && concurrency <= 6);

  return {
    isLowEnd,
    concurrency,
    deviceMemoryGb,
    prefersReducedMotion,
    isMobile,
  };
}

/**
 * Get current performance mode state
 */
export function isPerformanceModeActive(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved !== null) {
    return saved === 'true';
  }
  // Auto-enable by default on low-end hardware for smooth 60fps operation
  const specs = detectDeviceCapabilities();
  return specs.isLowEnd;
}

/**
 * Toggle or set performance mode state
 */
export function setPerformanceModeActive(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, String(enabled));
  applyPerformanceModeClass(enabled);
  window.dispatchEvent(new CustomEvent('quizme-performance-mode-changed', { detail: enabled }));
}

/**
 * Inject or remove .low-spec-mode class on HTML element
 */
export function applyPerformanceModeClass(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  if (enabled) {
    document.documentElement.classList.add('low-spec-mode');
  } else {
    document.documentElement.classList.remove('low-spec-mode');
  }
}
