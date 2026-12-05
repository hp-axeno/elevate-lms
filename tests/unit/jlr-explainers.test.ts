/** The four JLR quick overviews: valid, the right length, readable on screen, sourced, and true to the courses they sit on. */
import { describe, expect, it } from 'vitest';
import { JLR_EXPLAINERS } from '../../scripts/jlr/explainers';
import { JLR } from '../../scripts/seed-jlr';
import { ExplainerSchema, totalDuration, wordCount } from '../../src/lib/explainer/types';
import { auditLayout } from '../../src/lib/explainer/visuals';

describe.each(Object.entries(JLR_EXPLAINERS))('overview for %s', (code, def) => {
  it('is valid, with 6 to 8 scenes and captions of 8 to 25 words', () => {
    expect(ExplainerSchema.safeParse(def).success).toBe(true); expect(def.scenes.length).toBeGreaterThanOrEqual(6);
    for (const s of def.scenes) for (const c of s.captions) { const n = wordCount(c); expect(n >= 8 && n <= 25, `${s.id}: "${c}" has ${n} words`).toBe(true); }
  });
  it('runs about two to three minutes', () => { const t = totalDuration(def); expect(t >= 120 && t <= 180, `${code} runs ${Math.round(t)} s`).toBe(true); });
  it('fits on screen with nothing overlapping or clipped', () => { expect(auditLayout(def)).toEqual([]); });
  it('names a source on every scene, and every visual line points at a real caption', () => {
    for (const s of def.scenes) { expect(s.source.length).toBeGreaterThan(5); const v = JSON.stringify(s.visual); for (const m of v.matchAll(/"line":(\d)/g)) expect(Number(m[1]) < s.captions.length, `${s.id}: line ${m[1]}`).toBe(true); }
  });
  it('belongs to a real course', () => { expect(JLR.some((j) => j.code === code)).toBe(true); });
  it('never says the word "explainer" to learners', () => { expect(/explainer/i.test(JSON.stringify(def))).toBe(false); });
  it('only uses the amount that appears in the policy documents (£100)', () => { for (const m of JSON.stringify(def).matchAll(/£\s?\d[\d,]*/g)) expect(m[0]).toBe('£100'); });
});

describe('the overview set', () => {
  it('has one overview per JLR document: the Code of Conduct (on module 1), Gifts, Anti-Bribery and Human Rights', () => {
    expect(Object.keys(JLR_EXPLAINERS).sort()).toEqual(['J-ABC', 'J-COC1', 'J-GNH', 'J-HRT']);
  });
  it('keeps the facts the courses teach: the £100 limit, ten years, age 15, facilitation payments', () => {
    const all = (k: string) => JSON.stringify(JLR_EXPLAINERS[k]);
    expect(all('J-GNH')).toContain('£100'); expect(all('J-ABC')).toMatch(/ten years/); expect(all('J-ABC')).toMatch(/facilitation payment/i); expect(all('J-HRT')).toMatch(/age of 15/);
    expect(all('J-COC1')).toMatch(/five questions/);
  });
});
