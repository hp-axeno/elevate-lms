// Combines several uploaded documents into one source for the AI.
// Every section keeps its file name in its location, so a flagged figure can still be traced to the right document,
// and sections are interleaved so that the AI prompt (which only reads the first 60) sees every document.
import type { Extracted } from './extract';
import { ACCEPTED, MAX_BYTES, MAX_FILES, MAX_TOTAL_BYTES } from './limits';
export { MAX_FILES, MAX_TOTAL_BYTES };

export type NamedDoc = { name: string; doc: Extracted };

/** "a.pdf" for one file, "a.pdf + 2 more" for several. */
export function sourceLabel(names: readonly string[]): string {
  if (names.length === 0) return 'document';
  return names.length === 1 ? names[0]! : `${names[0]} + ${names.length - 1} more`;
}

/** Checks the number and size of files before anything is read. Returns a plain-language problem, or null if fine. */
export function checkUploads(files: readonly { name: string; size: number }[]): string | null {
  if (files.length === 0) return 'Attach at least one file';
  if (files.length > MAX_FILES) return `You can add up to ${MAX_FILES} documents at a time`;
  for (const f of files) {
    if (f.size > MAX_BYTES) return `${f.name} is larger than 25 MB`;
    if (!ACCEPTED.some((ext) => f.name.toLowerCase().endsWith(ext))) return `${f.name}: unsupported file type. Use ${ACCEPTED.join(', ')}`;
  }
  if (files.reduce((a, f) => a + f.size, 0) > MAX_TOTAL_BYTES) return `Together the documents are larger than ${MAX_TOTAL_BYTES / 1024 / 1024} MB`;
  return null;
}

export function mergeDocs(docs: readonly NamedDoc[]): Extracted {
  if (docs.length === 0) throw new Error('Attach at least one file');
  if (docs.length === 1) return docs[0]!.doc;
  const perDoc = docs.map((d, i) => d.doc.sections.map((s) => ({ ...s, ref: `D${i + 1}-${s.ref}`, location: `${d.name} · ${s.location || s.ref}` })));
  const sections: Extracted['sections'] = [];
  const longest = Math.max(...perDoc.map((s) => s.length));
  for (let i = 0; i < longest; i++) for (const list of perDoc) if (list[i]) sections.push(list[i]!);
  return { title: docs[0]!.doc.title, sections, images: docs.reduce((a, d) => a + d.doc.images, 0), chars: docs.reduce((a, d) => a + d.doc.chars, 0), kind: docs[0]!.doc.kind };
}
