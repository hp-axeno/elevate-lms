import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LENGTHS, estimateOutline } from '@/lib/ai/outline';
import { SCENE_TARGET } from '@/lib/ai/generate';

const base = { length: 'standard' as const, questionCount: 12, interactive: true, bonusXp: 50 };

describe('estimateOutline', () => {
  it('matches the scene targets the generator really uses', () => {
    for (const l of LENGTHS) expect(l.scenes).toBe(SCENE_TARGET[l.key]);
  });
  it('totals the scenes to the chosen length', () => {
    for (const l of LENGTHS) expect(estimateOutline({ ...base, length: l.key }).scenes).toBe(l.scenes);
    expect(estimateOutline({ ...base, interactive: false }).scenes).toBe(14);
  });
  it('lists the interactive blocks only when they are switched on', () => {
    expect(estimateOutline(base).items.map((i) => i.label)).toContain('Knowledge check');
    expect(estimateOutline({ ...base, interactive: false }).items.map((i) => i.label)).not.toContain('Knowledge check');
  });
  it('leaves out the quiz and the bonus when there are none, and singularises', () => {
    const o = estimateOutline({ ...base, questionCount: 0, bonusXp: 0 }).items.map((i) => i.label);
    expect(o.some((x) => x.startsWith('Quiz'))).toBe(false); expect(o.some((x) => x.startsWith('Completion'))).toBe(false);
    expect(estimateOutline({ ...base, questionCount: 1 }).items.map((i) => i.label)).toContain('Quiz · 1 question');
  });
  it('gives longer courses more time and more scenes', () => {
    const s = estimateOutline({ ...base, length: 'short' }); const l = estimateOutline({ ...base, length: 'long' });
    expect(l.minutes).toBeGreaterThan(s.minutes); expect(l.scenes).toBeGreaterThan(s.scenes);
  });
  it('copes with odd numbers without throwing', () => {
    const o = estimateOutline({ length: 'short', questionCount: Number.NaN, interactive: true, bonusXp: -5 });
    expect(o.items.every((i) => i.minutes >= 0)).toBe(true);
    expect(estimateOutline({ ...base, questionCount: 999 }).items.map((i) => i.label)).toContain('Quiz · 30 questions');
  });
});
