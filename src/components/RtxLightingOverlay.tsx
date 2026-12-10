import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { Sparkles, Cpu } from 'lucide-react';

export const RtxLightingOverlay: React.FC = () => {
  const {
    graphicsMode,
    rtxEnabled,
    rtxGlobalIllumination,
    rtxReflections,
    rtxVolumetricBloom,
    glowEnabled,
    fpsCounterEnabled,
    resolvedTheme,
    currentAccentConfig,
    decorativeEffectsEnabled,
  } = useTheme();

  const lightRef = useRef<HTMLDivElement | null>(null);
  const causticRef = useRef<HTMLDivElement | null>(null);
  const [fps, setFps] = useState<number>(60);
  const [frameMs, setFrameMs] = useState<string>('16.6');
  const fxAllowed = graphicsMode !== 'simple' && decorativeEffectsEnabled;

  // Smooth cursor-tracking ray-traced illumination (on-demand RAF to eliminate idle CPU/GPU lag)
  useEffect(() => {
    if (!fxAllowed || !rtxEnabled || !rtxGlobalIllumination) return;

    let targetX = typeof window !== 'undefined' ? window.innerWidth * 0.5 : 500;
    let targetY = typeof window !== 'undefined' ? window.innerHeight * 0.35 : 300;
    let currentX = targetX;
    let currentY = targetY;
    let rafId = 0;
    let isAnimating = false;

    const animateLight = () => {
      if (document.hidden) {
        isAnimating = false;
        return;
      }
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.18;
      currentY += dy * 0.18;

      if (lightRef.current) {
        lightRef.current.style.transform = `translate3d(${Math.round(currentX - 340)}px, ${Math.round(currentY - 340)}px, 0)`;
      }
      if (causticRef.current) {
        causticRef.current.style.transform = `translate3d(${Math.round(currentX - 150)}px, ${Math.round(currentY - 150)}px, 0)`;
      }

      if (Math.abs(dx) > 0.75 || Math.abs(dy) > 0.75) {
        rafId = requestAnimationFrame(animateLight);
      } else {
        isAnimating = false;
      }
    };

    const handlePointerMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!isAnimating) {
        isAnimating = true;
        rafId = requestAnimationFrame(animateLight);
      }
    };

    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    isAnimating = true;
    rafId = requestAnimationFrame(animateLight);

    return () => {
      window.removeEventListener('mousemove', handlePointerMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [fxAllowed, rtxEnabled, rtxGlobalIllumination]);

  // Real-time FPS & frame-time counter when enabled
  useEffect(() => {
    if (!fpsCounterEnabled) return;

    let frameCount = 0;
    let lastTime = performance.now();
    let rafId = 0;

    const measure = (now: number) => {
      frameCount++;
      const elapsed = now - lastTime;
      if (elapsed >= 500) {
        const currentFps = Math.min(240, Math.round((frameCount * 1000) / elapsed));
        const ms = (elapsed / Math.max(1, frameCount)).toFixed(1);
        setFps(currentFps);
        setFrameMs(ms);
        frameCount = 0;
        lastTime = now;
      }
      rafId = requestAnimationFrame(measure);
    };

    rafId = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(rafId);
  }, [fpsCounterEnabled]);

  const isDark = resolvedTheme === 'dark';
  const hex = currentAccentConfig.primaryHex || '#6366f1';

  return (
    <>
      {/* Luminous Workspace Edge & Ambient Glow Layer (Only when Glow is turned ON) */}
      {fxAllowed && glowEnabled && (
        <div
          className="ambient-glow-overlay fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          <div
            className="absolute -top-24 sm:-top-32 left-1/4 w-80 sm:w-[680px] h-48 sm:h-[340px] rounded-full blur-3xl transition-opacity duration-500"
            style={{
              background: `radial-gradient(ellipse at center, ${hex}${isDark ? '33' : '22'} 0%, transparent 72%)`,
            }}
          />
          <div
            className="absolute -bottom-24 sm:-bottom-36 right-1/5 w-72 sm:w-[620px] h-48 sm:h-[340px] rounded-full blur-3xl transition-opacity duration-500"
            style={{
              background: `radial-gradient(ellipse at center, rgba(168,85,247,${isDark ? '0.22' : '0.13'}) 0%, ${hex}${isDark ? '1a' : '12'} 48%, transparent 74%)`,
            }}
          />
          <div
            className="absolute top-0 inset-x-0 h-[1px]"
            style={{
              background: `linear-gradient(90deg, transparent 8%, ${hex}88 50%, transparent 92%)`,
              boxShadow: `0 0 18px 2px ${hex}${isDark ? '55' : '33'}`,
            }}
          />
        </div>
      )}

      {/* RTX Volumetric God-Rays & Atmospheric Bloom */}
      {fxAllowed && rtxEnabled && rtxVolumetricBloom && (
        <div
          className="ambient-rtx-overlay fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          {/* Top-left Volumetric God-Ray */}
          <div
            className="absolute -top-24 sm:-top-36 left-1/6 w-80 sm:w-[700px] h-52 sm:h-[440px] rounded-full blur-3xl transition-opacity duration-500"
            style={{
              background: `radial-gradient(ellipse at center, ${hex}${isDark ? '30' : '22'} 0%, rgba(168,85,247,${isDark ? '0.16' : '0.1'}) 45%, transparent 75%)`,
              transform: 'rotate(-18deg)',
            }}
          />
          {/* Top-right Prismatic Caustic Rim */}
          <div
            className="absolute -top-20 sm:-top-24 right-4 sm:right-12 w-72 sm:w-[560px] h-48 sm:h-[380px] rounded-full blur-3xl transition-opacity duration-500"
            style={{
              background: `radial-gradient(ellipse at center, rgba(56,189,248,${isDark ? '0.2' : '0.14'}) 0%, ${hex}${isDark ? '1c' : '12'} 50%, transparent 75%)`,
              transform: 'rotate(15deg)',
            }}
          />
          {/* Subtle top specular horizon line */}
          {rtxReflections && (
            <div
              className="absolute top-0 inset-x-0 h-[1.5px] opacity-80"
              style={{
                background: `linear-gradient(90deg, transparent 5%, ${hex}88 30%, rgba(255,255,255,0.9) 50%, ${hex}88 70%, transparent 95%)`,
              }}
            />
          )}
        </div>
      )}

      {/* RTX Ray-Traced Cursor Global Illumination */}
      {fxAllowed && rtxEnabled && rtxGlobalIllumination && (
        <div
          className="ambient-rtx-overlay fixed inset-0 pointer-events-none z-10 overflow-hidden select-none"
          aria-hidden="true"
        >
          <div
            ref={lightRef}
            className="w-80 h-80 sm:w-[680px] sm:h-[680px] rounded-full will-change-transform"
            style={{
              background: `radial-gradient(circle, ${hex}${isDark ? '26' : '1c'} 0%, rgba(168,85,247,${isDark ? '0.11' : '0.07'}) 38%, transparent 70%)`,
              mixBlendMode: isDark ? 'screen' : 'multiply',
            }}
          />
          {rtxReflections && (
            <div
              ref={causticRef}
              className="w-44 h-44 sm:w-[300px] sm:h-[300px] rounded-full will-change-transform"
              style={{
                background: `radial-gradient(circle, rgba(255,255,255,${isDark ? '0.1' : '0.26'}) 0%, transparent 65%)`,
              }}
            />
          )}
        </div>
      )}

      {/* Live FPS & RTX Telemetry HUD */}
      {fpsCounterEnabled && (
        <div className="fixed bottom-[calc(7.75rem+env(safe-area-inset-bottom))] md:bottom-4 left-3 md:left-4 z-50 pointer-events-none select-none flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-950/90 text-white border border-emerald-500/40 shadow-xl backdrop-blur-md text-[10px] sm:text-[11px] font-mono tabular-nums max-w-[calc(100vw-1.5rem)]">
          <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="font-bold text-emerald-400">{fps} FPS</span>
          <span className="text-slate-500">|</span>
          <span className="text-slate-300">{frameMs} ms</span>
          <span className="text-slate-500 hidden sm:inline">|</span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-black uppercase text-[9px] tracking-wider hidden sm:flex items-center gap-1">
            {rtxEnabled && graphicsMode !== 'simple' && <Sparkles className="w-2.5 h-2.5" />}
            {graphicsMode.toUpperCase()} {rtxEnabled && graphicsMode !== 'simple' ? 'RTX ON' : ''}
            {glowEnabled && graphicsMode !== 'simple' ? ' · GLOW' : ''}
          </span>
        </div>
      )}
    </>
  );
};
