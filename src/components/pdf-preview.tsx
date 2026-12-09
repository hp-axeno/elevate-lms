'use client';
import { useEffect, useRef, useState } from 'react';
import { isNative } from '@/lib/native';

/** Shows a PDF. Where the browser can show PDFs inside the page, it does; the Android app's browser cannot, so page 1 is drawn as a picture instead. */
export function PdfPreview({ src, title, className }: { src: string; title: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null); const box = useRef<HTMLDivElement>(null);
  // Whether the browser can show PDFs is only known in the browser, so it is decided after the page opens (the server and the first paint agree).
  const [inline, setInline] = useState<boolean | null>(null);
  useEffect(() => { setInline(navigator.pdfViewerEnabled !== false && !isNative()); }, []);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    if (inline !== false) return;
    let cancelled = false; setState('loading');
    (async () => {
      try {
        const res = await fetch(src, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = new Uint8Array(await res.arrayBuffer());
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
        const doc = await pdfjs.getDocument({ data }).promise;
        const page = await doc.getPage(1);
        const el = canvas.current; const wrap = box.current; if (cancelled || !el || !wrap) return;
        const base = page.getViewport({ scale: 1 });
        const scale = (wrap.clientWidth || 320) / base.width; const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const vp = page.getViewport({ scale: scale * ratio });
        el.width = Math.floor(vp.width); el.height = Math.floor(vp.height); el.style.width = '100%'; el.style.height = 'auto';
        const ctx = el.getContext('2d'); if (!ctx) throw new Error('no canvas');
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        if (!cancelled) setState('ready');
      } catch { if (!cancelled) setState('error'); }
    })();
    return () => { cancelled = true; };
  }, [src, inline]);
  if (inline === true) return <iframe title={title} src={`${src}#toolbar=0&view=FitH`} className={className} />;
  return (
    <div ref={box} className={className}>
      {(inline === null || state === 'loading') && <p className="p-4 text-sm text-muted" role="status">Loading preview…</p>}
      {inline === false && state === 'error' && <p className="p-4 text-sm text-danger" role="alert">The preview could not be drawn. Save the template and press Refresh to try again.</p>}
      <canvas ref={canvas} role="img" aria-label={title} className={inline === false && state === 'ready' ? 'block w-full' : 'hidden'} />
    </div>
  );
}
