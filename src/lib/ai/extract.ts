// Extracts structured text from PDF, Word (.docx), PowerPoint (.pptx) and plain text/markdown.
import JSZip from 'jszip';
import { isGenericHeading, tidyText } from './polish';

export type Section = { ref: string; heading: string; text: string; location: string };
export type Extracted = { title: string; sections: Section[]; images: number; chars: number; kind: 'pdf' | 'docx' | 'pptx' | 'text' };

export const MAX_BYTES = 25 * 1024 * 1024;
export const ACCEPTED = ['.pdf', '.docx', '.pptx', '.txt', '.md'];

const clean = (s: string) => s.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
const decodeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export function detectKind(name: string, buf: Uint8Array): Extracted['kind'] {
  const n = name.toLowerCase();
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  const isPdf = buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  if (n.endsWith('.pdf')) { if (!isPdf) throw new Error('File is not a valid PDF'); return 'pdf'; }
  if (n.endsWith('.docx')) { if (!isZip) throw new Error('File is not a valid Word document'); return 'docx'; }
  if (n.endsWith('.pptx')) { if (!isZip) throw new Error('File is not a valid PowerPoint file'); return 'pptx'; }
  if (n.endsWith('.txt') || n.endsWith('.md')) return 'text';
  throw new Error(`Unsupported file type. Use ${ACCEPTED.join(', ')}`);
}

/** Split long text into sections at headings or by size, keeping a citation reference for each. */
export function sectionize(text: string, location: (i: number) => string, prefix = 'S'): Section[] {
  const isHeading = (b: string) => b.length < 90 && !/[.!?:,;]$/.test(b) && b.split(/\s+/).length <= 12 && /^[#A-Z0-9]/.test(b);
  // A heading on its own line directly above a paragraph (no blank line between) must not be merged into the first sentence.
  const splitHeading = (b: string): string[] => {
    const nl = b.indexOf('\n');
    if (nl > 0) { const first = b.slice(0, nl).trim(); const rest = b.slice(nl + 1).trim(); if (rest && isHeading(first) && /^[A-Z0-9•\-–]/.test(rest)) return [first, ...splitHeading(rest)]; }
    return [b];
  };
  const blocks = clean(text).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).flatMap(splitHeading).map((b) => tidyText(b)).filter(Boolean);
  const out: Section[] = []; let cur: string[] = []; let heading = '';
  const flush = () => { if (cur.join(' ').trim().length > 40) out.push({ ref: `${prefix}${out.length + 1}`, heading: isGenericHeading(heading) ? '' : heading.replace(/^#+\s*/, ''), text: cur.join('\n'), location: location(out.length) }); cur = []; };
  for (const b of blocks) {
    if (isHeading(b) && cur.join(' ').length > 200) { flush(); heading = b; continue; }
    if (isHeading(b) && !cur.length) { heading = b; continue; }
    cur.push(b);
    if (cur.join(' ').length > 1800) flush();
  }
  flush();
  return out;
}

export async function extract(name: string, data: ArrayBuffer | Uint8Array): Promise<Extracted> {
  const buf = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (buf.byteLength > MAX_BYTES) throw new Error('File is larger than 25 MB');
  if (buf.byteLength === 0) throw new Error('File is empty');
  const kind = detectKind(name, buf);
  const base = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  let sections: Section[] = []; let images = 0; let docTitle = '';

  if (kind === 'text') {
    sections = sectionize(new TextDecoder().decode(buf), (i) => `Section ${i + 1}`);
  } else if (kind === 'pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(text) ? text : [text];
    pages.forEach((p, pi) => {
      const secs = sectionize(p.replace(/([^\n])\n([a-z])/g, '$1 $2'), () => `Page ${pi + 1}`, `P${pi + 1}.`);
      sections.push(...secs);
    });
    if (!sections.length && pages.join('').trim().length < 20) throw new Error('This PDF has no extractable text (it may be scanned). Please upload a text-based PDF or Word file.');
  } else if (kind === 'docx') {
    const mammoth = await import('mammoth');
    const html = (await mammoth.convertToHtml({ buffer: Buffer.from(buf) }, { styleMap: ["p[style-name='Title'] => h1.doc-title:fresh"] })).value;
    images = (html.match(/<img/g) ?? []).length;
    const h1 = (html.match(/<h1 class="doc-title">(.*?)<\/h1>/) ?? html.match(/<h1[^>]*>(.*?)<\/h1>/))?.[1]?.replace(/<[^>]+>/g, '').trim();
    if (h1) docTitle = decodeXml(h1);
    const text = decodeXml(html.replace(/<\/(h[1-6]|p|li)>/g, '\n\n').replace(/<h[1-6][^>]*>/g, '\n\n').replace(/<li>/g, '• ').replace(/<[^>]+>/g, ''));
    sections = sectionize(text, (i) => `Section ${i + 1}`);
  } else {
    const zip = await JSZip.loadAsync(buf);
    const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
    images = Object.keys(zip.files).filter((f) => f.startsWith('ppt/media/')).length;
    for (const [i, f] of slides.entries()) {
      const xml = await zip.file(f)!.async('string');
      const paras = xml.split(/<\/a:p>/).map((p) => decodeXml([...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(''))).map((s) => s.trim()).filter(Boolean);
      const notesFile = `ppt/notesSlides/notesSlide${i + 1}.xml`;
      const notes = zip.file(notesFile) ? [...(await zip.file(notesFile)!.async('string')).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXml(m[1]!)).join(' ') : '';
      if (!paras.length && !notes) continue;
      const [heading, ...rest] = paras;
      sections.push({ ref: `SL${i + 1}`, heading: heading ?? `Slide ${i + 1}`, text: [...rest, notes].filter(Boolean).join('\n'), location: `Slide ${i + 1}` });
    }
  }
  sections = sections.filter((s) => s.text.trim().length > 0 || s.heading);
  if (!sections.length) throw new Error('No readable text was found in this file');
  const pretty = base.replace(/\b\w/g, (c) => c.toUpperCase());
  const title = docTitle || (kind === 'pptx' ? sections[0]?.heading : '') || (kind === 'text' && sections[0]?.heading) || pretty;
  return { title: title.slice(0, 120), sections, images, chars: sections.reduce((a, s) => a + s.text.length, 0), kind };
}
