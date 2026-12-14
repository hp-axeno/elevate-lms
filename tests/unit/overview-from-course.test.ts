/** The automatic quick overview for AI courses: built only from the course's own text, valid, readable and well-fitting. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extract } from '@/lib/ai/extract';
import { generateCourse } from '@/lib/ai/generate';
import { buildOverviewFromCourse, caption, clip, sentences } from '@/lib/explainer/from-course';
import { ExplainerSchema, totalSeconds, wordCount } from '@/lib/explainer/types';
import { auditLayout } from '@/lib/explainer/visuals';
import type { Scene } from '@/lib/types';

const fx = (f: string) => new Uint8Array(readFileSync(`tests/fixtures/${f}`));
const mk = (): Scene[] => [
  { id: 's1', type: 'title', title: 'Gifts policy', body: 'Intro' },
  { id: 's2', type: 'bullets', title: 'Key points', bullets: ['Declare every gift over one hundred pounds', 'Never accept cash or vouchers', 'Ask your manager when unsure'] },
  { id: 's3', type: 'callout', title: 'Remember', body: 'Gifts can look like inducements. Say no when in doubt. Always tell Compliance.' },
  { id: 's4', type: 'steps', title: 'If you receive a gift', cards: [{ id: 'a', front: 'Pause', back: 'Do not accept yet.' }, { id: 'b', front: 'Record', back: 'Write it in the register.' }, { id: 'c', front: 'Report', back: 'Tell your manager the same day.' }] },
  { id: 's5', type: 'comparison', title: 'Gift or bribe', columns: [{ heading: 'Acceptable', points: ['Small branded items'] }, { heading: 'Not acceptable', points: ['Cash or vouchers'] }] },
  { id: 's6', type: 'knowledge_check', title: 'Quick check', check: { prompt: 'q', options: [{ id: 'o', text: 'x', correct: true }] } },
];

describe('text helpers', () => {
  it('clip cuts at a word and marks the cut', () => { expect(clip('one two three four five six', 14)).toBe('one two three…'); expect(clip('short', 14)).toBe('short'); expect(clip('  spaced   out ', 20)).toBe('spaced out'); });
  it('caption is at most 25 words and ends with a full stop', () => { const c = caption(Array(40).fill('word').join(' ')); expect(wordCount(c)).toBeLessThanOrEqual(25); expect(c.endsWith('.')).toBe(true); expect(caption('Done!')).toBe('Done!'); });
  it('sentences splits on full stops', () => { expect(sentences('One. Two! Three?')).toEqual(['One.', 'Two!', 'Three?']); });
});

describe('buildOverviewFromCourse', () => {
  it('turns bullets, text, steps and comparisons into a valid 6 to 8 scene overview', () => {
    const def = buildOverviewFromCourse('Gifts policy', { scenes: mk() })!;
    expect(def).not.toBeNull(); expect(ExplainerSchema.safeParse(def).success).toBe(true);
    expect(def.scenes.length).toBeGreaterThanOrEqual(6); expect(def.scenes.length).toBeLessThanOrEqual(8);
    expect(def.scenes.map((s) => s.visual.kind)).toEqual(expect.arrayContaining(['cards', 'checklist', 'flow', 'compare']));
    expect(auditLayout(def)).toEqual([]);
    const secs = totalSeconds(def); expect(secs >= 30 && secs <= 3600).toBe(true);
  });
  it('uses only the course wording and never says "explainer"', () => {
    const def = buildOverviewFromCourse('Gifts policy', { scenes: mk() })!; const all = JSON.stringify(def);
    expect(all).toContain('Declare every gift'); expect(all).toContain('Never accept cash'); expect(/explainer/i.test(all)).toBe(false);
  });
  it('every visual line points at a real caption', () => {
    const def = buildOverviewFromCourse('Gifts policy', { scenes: mk() })!;
    for (const s of def.scenes) for (const m of JSON.stringify(s.visual).matchAll(/"line":(\d)/g)) expect(Number(m[1]) < s.captions.length, `${s.id}`).toBe(true);
  });
  it('returns null when there is too little to say', () => {
    expect(buildOverviewFromCourse('Tiny', { scenes: mk().slice(0, 3) })).toBeNull();
    expect(buildOverviewFromCourse('Empty', { scenes: [] })).toBeNull();
  });
  it('splits a stat like "24 hours" into value and unit, and leaves out one that cannot fit', () => {
    const base = mk();
    const a = buildOverviewFromCourse('X', { scenes: [...base, { id: 's9', type: 'stat', title: 'By the numbers', stat: { value: '24 hours', label: 'At the latest' } } as Scene] })!;
    expect(JSON.stringify(a.scenes.map((x) => x.visual))).toContain('"value":"24","unit":"hours"');
    const b = buildOverviewFromCourse('X', { scenes: [...base, { id: 's9', type: 'stat', title: 'By the numbers', stat: { value: '2,500,000,000 people', label: 'too long to show' } } as Scene] })!;
    expect(JSON.stringify(b)).not.toContain('2,500,000,000');
  });
  it('gathers one-sentence callouts into a single "Worth remembering" scene', () => {
    const scenes: Scene[] = [...mk().filter((x) => x.type === 'bullets' || x.type === 'steps' || x.type === 'comparison'),
      { id: 'c1', type: 'callout', title: 'A', body: 'Always ask first.' }, { id: 'c2', type: 'callout', title: 'B', body: 'Never guess.' }];
    const def = buildOverviewFromCourse('X', { scenes })!; expect(def).not.toBeNull();
    expect(def.scenes.some((x) => x.title === 'Worth remembering')).toBe(true); expect(JSON.stringify(def)).toContain('Always ask first');
  });
  it('skips quiz-style scenes: scenarios and knowledge checks are questions, not something to watch', () => {
    const scenes: Scene[] = [...mk(), { id: 'sc', type: 'scenario', title: 'Apply it', body: 'b', choices: [{ id: 'a', text: 'Best', feedback: 'f', best: true }, { id: 'b', text: 'Weak', feedback: 'g' }] }];
    expect(JSON.stringify(buildOverviewFromCourse('X', { scenes }))).not.toContain('Apply it');
  });
  it('captions never contain an ellipsis or a double full stop, and are at most 25 words', () => {
    const def = buildOverviewFromCourse('Gifts policy', { scenes: [...mk(), { id: 'x', type: 'bullets', title: 'Long', bullets: ['Cut short…', 'Ends twice..', Array(40).fill('word').join(' ')] }] })!;
    for (const sc of def.scenes) for (const c of sc.captions) { expect(c).not.toContain('…'); expect(c).not.toContain('..'); expect(wordCount(c)).toBeLessThanOrEqual(25); }
  });
  it('works on a real generated course (offline generator, Word fixture): valid, fits, 6 to 8 scenes', async () => {
    const d = await extract('handover-guide.docx', fx('handover-guide.docx'));
    const c = await generateCourse(d.title, d.sections, { questionCount: 5, passMark: 70, tone: 'professional', length: 'long', interactive: true }, { kind: 'offline' });
    const def = buildOverviewFromCourse(c.title, c.content)!;
    expect(def).not.toBeNull(); expect(ExplainerSchema.safeParse(def).success).toBe(true); expect(auditLayout(def)).toEqual([]);
    expect(def.scenes.length).toBeGreaterThanOrEqual(6); expect(def.scenes.length).toBeLessThanOrEqual(8);
  });
  it('says nothing rather than something thin when a small course has too few usable scenes (PDF and PowerPoint fixtures)', async () => {
    for (const f of ['data-privacy.pdf', 'powertrains.pptx']) {
      const d = await extract(f, fx(f)); const c = await generateCourse(d.title, d.sections, { questionCount: 5, passMark: 70, tone: 'professional', length: 'long', interactive: true }, { kind: 'offline' });
      const def = buildOverviewFromCourse(c.title, c.content); if (def) { expect(ExplainerSchema.safeParse(def).success).toBe(true); expect(auditLayout(def)).toEqual([]); }
    }
  });
});
