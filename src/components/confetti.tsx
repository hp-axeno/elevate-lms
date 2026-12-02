'use client';
import { useEffect, useRef } from 'react';

/** Lightweight canvas confetti (no dependencies). Respects reduced-motion. */
export function Confetti({ fire, colors = ['#C9A227', '#27455C', '#7FB8E3', '#E7E2DB'], count = 140, duration = 2600 }: { fire: number; colors?: string[]; count?: number; duration?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!fire) return;
    if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion')) return;
    const c = ref.current!; const ctx = c.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr; ctx.scale(dpr, dpr);
    const parts = Array.from({ length: count }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, color: colors[Math.floor(Math.random() * colors.length)]!,
    }));
    const start = performance.now(); let raf = 0;
    const tick = (t: number) => {
      const el = t - start; ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of parts) {
        p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, 1 - el / duration);
        ctx.fillStyle = p.color; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      if (el < duration) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, innerWidth, innerHeight);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fire, colors, count, duration]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[120] h-full w-full" />;
}

let actx: AudioContext | null = null;
export function blip(kind: 'good' | 'bad' | 'win') {
  try {
    actx ??= new AudioContext();
    const notes = kind === 'good' ? [660, 880] : kind === 'bad' ? [220, 180] : [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      const o = actx!.createOscillator(); const g = actx!.createGain();
      o.frequency.value = f; o.type = 'sine'; g.gain.value = 0.06;
      o.connect(g).connect(actx!.destination);
      const t = actx!.currentTime + i * 0.09; o.start(t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.stop(t + 0.2);
    });
  } catch { /* audio unavailable */ }
}
