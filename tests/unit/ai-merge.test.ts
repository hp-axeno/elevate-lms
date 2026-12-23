import { describe, expect, it } from 'vitest';
import { MAX_FILES, checkUploads, mergeDocs, sourceLabel } from '@/lib/ai/merge';
import type { Extracted } from '@/lib/ai/extract';

const doc = (title: string, n: number): Extracted => ({ title, kind: 'text', images: 1, chars: n * 100,
  sections: Array.from({ length: n }, (_, i) => ({ ref: `S${i + 1}`, heading: `H${i + 1}`, text: `text ${title} ${i + 1}`, location: `Section ${i + 1}` })) });

describe('sourceLabel', () => {
  it('names one file, or counts the rest', () => {
    expect(sourceLabel(['a.pdf'])).toBe('a.pdf'); expect(sourceLabel(['a.pdf', 'b.docx', 'c.txt'])).toBe('a.pdf + 2 more'); expect(sourceLabel([])).toBe('document');
  });
});

describe('checkUploads', () => {
  const ok = { name: 'a.pdf', size: 1000 };
  it('accepts one to five normal files', () => { expect(checkUploads([ok])).toBeNull(); expect(checkUploads(Array.from({ length: MAX_FILES }, (_, i) => ({ name: `f${i}.txt`, size: 10 })))).toBeNull(); });
  it('rejects none, too many, a bad type, a big file, and a big total — naming the file', () => {
    expect(checkUploads([])).toMatch(/at least one/);
    expect(checkUploads(Array.from({ length: MAX_FILES + 1 }, (_, i) => ({ name: `f${i}.txt`, size: 10 })))).toMatch(/up to 5/);
    expect(checkUploads([{ name: 'x.exe', size: 5 }])).toMatch(/x\.exe: unsupported/);
    expect(checkUploads([{ name: 'big.pdf', size: 26 * 1024 * 1024 }])).toMatch(/big\.pdf is larger than 25 MB/);
    expect(checkUploads(Array.from({ length: 3 }, (_, i) => ({ name: `f${i}.pdf`, size: 15 * 1024 * 1024 })))).toMatch(/Together/);
  });
});

describe('mergeDocs', () => {
  it('returns a single document untouched', () => { const d = doc('One', 2); expect(mergeDocs([{ name: 'one.txt', doc: d }])).toBe(d); });
  it('gives every section a unique reference and keeps the file name in its location', () => {
    const m = mergeDocs([{ name: 'a.txt', doc: doc('A', 2) }, { name: 'b.txt', doc: doc('B', 2) }]);
    expect(new Set(m.sections.map((s) => s.ref)).size).toBe(4); expect(m.sections[0]!.ref).toBe('D1-S1'); expect(m.sections[1]!.ref).toBe('D2-S1');
    expect(m.sections[1]!.location).toBe('b.txt · Section 1');
  });
  it('interleaves, so a long first document cannot push the others out of the first 60', () => {
    const m = mergeDocs([{ name: 'a.txt', doc: doc('A', 100) }, { name: 'b.txt', doc: doc('B', 3) }]);
    const first60 = m.sections.slice(0, 60);
    expect(first60.some((s) => s.ref.startsWith('D2-'))).toBe(true); expect(m.sections).toHaveLength(103);
  });
  it('adds up size and images, and uses the first title', () => {
    const m = mergeDocs([{ name: 'a.txt', doc: doc('A', 1) }, { name: 'b.txt', doc: doc('B', 2) }]);
    expect(m.chars).toBe(300); expect(m.images).toBe(2); expect(m.title).toBe('A');
  });
  it('refuses an empty list', () => { expect(() => mergeDocs([])).toThrow(/at least one/); });
});
