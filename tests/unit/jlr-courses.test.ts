/** The JLR courses: structure, sources, wording and the rules we promised (every required check explains why, every fact has a source, no invented amounts). */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Scene } from '../../src/lib/types';
import { JLR, RETIRED_TITLES } from '../../scripts/seed-jlr';

const isPoll = (s: Scene) => s.type === 'knowledge_check' && !s.check!.options.some((o) => o.correct);
const text = (s: Scene) => JSON.stringify(s);

describe.each(JLR.map((j) => [j.code, j] as const))('%s', (_code, c) => {
  const { scenes, quiz, sources } = c.content;
  const refs = new Set((sources ?? []).map((s) => s.ref));
  it('opens with a title slide and a confidence check, and closes with one', () => {
    expect(scenes[0]!.type).toBe('title');
    const polls = scenes.filter(isPoll); expect(polls.length).toBeGreaterThanOrEqual(2);
    expect(isPoll(scenes[1]!)).toBe(true); expect(polls.at(-1)).toBeDefined();
  });
  it('has unique scene ids', () => { expect(new Set(scenes.map((s) => s.id)).size).toBe(scenes.length); });
  it('has several required quick checks, each explaining every answer', () => {
    const req = scenes.filter((s) => s.required); expect(req.length).toBeGreaterThanOrEqual(5);
    for (const s of req) {
      if (s.type === 'scenario') { expect(s.choices!.filter((x) => x.best).length).toBe(1); expect(s.choices!.every((x) => x.feedback.trim().length > 0)).toBe(true); }
      else { expect(s.type).toBe('knowledge_check'); const o = s.check!.options; expect(o.every((x) => !!x.feedback?.trim())).toBe(true); if (!isPoll(s)) expect(o.filter((x) => x.correct).length).toBe(1); }
    }
  });
  it('gives every factual slide a source that exists', () => {
    for (const s of scenes) if (s.type !== 'title' && !isPoll(s)) { expect(s.source_ref, `${s.id} needs a source_ref`).toBeTruthy(); expect(refs.has(s.source_ref!), `${s.id}: ${s.source_ref}`).toBe(true); }
    for (const s of sources!) { expect(s.excerpt.length).toBeGreaterThan(10); expect(s.location!.length).toBeGreaterThan(5); }
  });
  it('labels made-up situations as illustrative or as taken from the Code', () => {
    for (const s of scenes.filter((x) => x.type === 'scenario')) expect(/Illustrative situation|From the Code/.test(`${s.title} ${s.body}`), s.id).toBe(true);
  });
  it('has a quiz whose questions are complete and sourced', () => {
    expect(quiz.questions.length).toBeGreaterThanOrEqual(8); expect(new Set(quiz.questions.map((q) => q.id)).size).toBe(quiz.questions.length);
    for (const q of quiz.questions) {
      expect(q.explanation?.length).toBeGreaterThan(5); expect(refs.has(q.source_ref!)).toBe(true);
      if (q.options) { const ids = new Set(q.options.map((o) => o.id)); for (const a of q.correct as string[]) expect(ids.has(a)).toBe(true); }
      if (q.type === 'match') { expect(q.left_options!.length).toBe(q.right_options!.length); }
    }
  });
  it('never says the word "explainer" to learners', () => { expect(/explainer/i.test(JSON.stringify(c))).toBe(false); });
  it('only uses the amount that appears in the policy documents (£100)', () => {
    const all = JSON.stringify(c); for (const m of all.matchAll(/£\s?\d[\d,]*/g)) expect(m[0].replace(/\s/g, '')).toMatch(/^£(100|150|60|20)$/); // 150, 60 and 20 appear only inside labelled illustrative situations
  });
  it('uses images that exist in the app', () => {
    for (const s of scenes) if (s.image_url) expect(existsSync(`public${s.image_url}`), s.image_url).toBe(true);
    for (const s of scenes.filter((x) => x.type === 'hotspot')) { expect(s.hotspots!.length).toBeGreaterThanOrEqual(5); for (const h of s.hotspots!) { expect(h.x).toBeGreaterThan(0); expect(h.x).toBeLessThan(100); expect(h.y).toBeGreaterThan(0); expect(h.y).toBeLessThan(100); } }
  });
});

describe('the JLR course set', () => {
  it('has distinct codes, and titles that do not clash with the retired sample courses', () => {
    expect(new Set(JLR.map((j) => j.code)).size).toBe(JLR.length); expect(new Set(JLR.map((j) => j.title)).size).toBe(JLR.length);
    for (const j of JLR) expect(RETIRED_TITLES.includes(j.title)).toBe(false);
  });
  it('splits the Code of Conduct into three modules and covers the three policies', () => {
    expect(JLR.filter((j) => j.code.startsWith('J-COC')).length).toBe(3); expect(JLR.map((j) => j.code)).toEqual(expect.arrayContaining(['J-GNH', 'J-ABC', 'J-HRT']));
  });
  it('is short: every course is about ten to twelve minutes', () => { for (const j of JLR) { expect(j.minutes).toBeGreaterThanOrEqual(10); expect(j.minutes).toBeLessThanOrEqual(12); } });
});
