// Browser only: draws each page of a PDF to a JPEG so it can be packed into a SCORM package (the package then needs no PDF library).
// Uses the same pdf.js setup as components/pdf-preview.tsx. The pictures are not selectable text; the screen says so before converting.
import { MAX_PDF_PAGES } from './convert';

const TARGET_WIDTH = 1400;   // pixels: sharp on a laptop screen without making the package huge
const JPEG_QUALITY = 0.82;

/** Draws every page to a JPEG, in order. `isCancelled` lets the caller stop between pages. Throws a plain-language error when the PDF cannot be used. */
export async function renderPdfPages(file: File, onProgress?: (done: number, total: number) => void, isCancelled?: () => boolean): Promise<Uint8Array[]> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try { doc = await pdfjs.getDocument({ data }).promise; }
  catch { throw new Error('This PDF could not be opened. It may be damaged or protected with a password.'); }
  try {
    const total = doc.numPages;
    if (total > MAX_PDF_PAGES) throw new Error(`This PDF has ${total} pages. The limit is ${MAX_PDF_PAGES}. Split it and convert the parts.`);
    const out: Uint8Array[] = [];
    for (let n = 1; n <= total; n++) {
      if (isCancelled?.()) throw new Error('Cancelled.');
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 }); const vp = page.getViewport({ scale: Math.min(2, TARGET_WIDTH / base.width) });
      const canvas = document.createElement('canvas'); canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('This browser cannot draw the PDF pages.');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);   // a JPEG has no transparency
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', JPEG_QUALITY));
      if (!blob) throw new Error(`Page ${n} could not be drawn.`);
      out.push(new Uint8Array(await blob.arrayBuffer()));
      page.cleanup(); canvas.width = 0; canvas.height = 0;                       // free the memory before the next page
      onProgress?.(n, total);
    }
    return out;
  } finally { await doc.destroy().catch(() => undefined); }
}
