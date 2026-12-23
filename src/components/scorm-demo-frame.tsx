'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Expand } from 'lucide-react';

/** Space kept below the frame for the one-line note and the page padding. */
const BELOW_PX = 52;

/** One demo course: a slim title row (back link, title, Full screen button) and a frame that fills the rest of the window.
 *  The height is measured from where the frame starts on the page, so it also fits when the browser is zoomed. */
export function ScormDemoFrame({ src, title, backHref }: { src: string; title: string; backHref: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const fit = () => {
      const f = frame.current; if (!f) return;
      const top = f.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(320, Math.round(window.innerHeight - top - BELOW_PX)));
    };
    fit(); window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const goFull = () => {
    try { void frame.current?.requestFullscreen?.().catch(() => undefined); } catch { /* the frame still works at normal size */ }
  };
  return (
    <div>
      <div className="flex items-center gap-3 mb-2">
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted hover:text-text shrink-0"><ArrowLeft size={14} aria-hidden="true" /> All demos</Link>
        <h1 className="text-lg md:text-2xl leading-tight font-light truncate">{title}</h1>
        <button type="button" onClick={goFull} className="btn-ghost ml-auto inline-flex items-center gap-2 text-sm min-h-[40px] px-3 shrink-0">
          <Expand size={16} aria-hidden="true" /> Full screen
        </button>
      </div>
      <iframe ref={frame} src={src} title={title} allow="fullscreen" allowFullScreen style={{ height: height ?? '70dvh' }}
        className="block w-full rounded-card border border-line bg-white" />
      <p className="text-sm text-muted mt-2">Preview mode: your result is not saved. Upload the course zip in Studio to track results.</p>
    </div>
  );
}
