'use client';
import { useEffect, useRef, useState } from 'react';
import { Expand } from 'lucide-react';

/** Space kept below the frame for the one-line note and the page padding. */
const BELOW_PX = 56;

/** Runs one demo course in a frame that fills the window under the app's top bar, with a full screen button.
 *  The height is measured from where the frame starts on the page, so it also fits when the browser is zoomed. */
export function ScormDemoFrame({ src, title }: { src: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const fit = () => {
      const f = frame.current; if (!f) return;
      const top = f.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(300, Math.round(window.innerHeight - top - BELOW_PX)));
    };
    fit(); window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const goFull = () => {
    try { void frame.current?.requestFullscreen?.().catch(() => undefined); } catch { /* the frame still works at normal size */ }
  };
  return (
    <div>
      <div className="flex justify-end mb-2">
        <button type="button" onClick={goFull} className="btn-ghost inline-flex items-center gap-2 text-sm min-h-[40px] px-3">
          <Expand size={16} aria-hidden="true" /> Full screen
        </button>
      </div>
      <iframe ref={frame} src={src} title={title} allow="fullscreen" allowFullScreen style={{ height: height ?? '70dvh' }}
        className="block w-full rounded-card border border-line bg-white" />
    </div>
  );
}
