import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { groupFindings } from '@/lib/ai/finding-groups';
import type { Finding } from '@/lib/ai/guardrails';

const w = (where: string, confirmed = false): Finding => ({ rule: 'wording', where, detail: '"customer" appears; the brand says "client".', ...(confirmed ? { confirmed: { by: 'u', at: '2026-12-23T00:00:00Z' } } : {}) });

describe('groupFindings', () => {
  it('shows the same point once with every place', () => {
    const g = groupFindings([w('Scene 10'), w('Scene 11'), w('Question 8')]);
    expect(g).toHaveLength(1); expect(g[0]!.wheres).toEqual(['Scene 10', 'Scene 11', 'Question 8']); expect(g[0]!.indexes).toEqual([0, 1, 2]); expect(g[0]!.open).toBe(3);
  });
  it('keeps different rules or details apart and counts only the unchecked ones as open', () => {
    const g = groupFindings([w('Scene 1', true), w('Scene 2'), { rule: 'pricing', where: 'Scene 3', detail: 'A price appears.' }]);
    expect(g).toHaveLength(2); expect(g[0]!.open).toBe(1); expect(g[1]!.open).toBe(1);
  });
  it('returns nothing for no findings', () => { expect(groupFindings([])).toEqual([]); });
});

describe('the rules list screen', () => {
  const src = readFileSync('src/app/(app)/studio/modules/[id]/guardrail-panel.tsx', 'utf8');
  it('groups findings and offers one confirm for all places', () => { expect(src).toContain('groupFindings'); expect(src).toContain('Confirm all'); });
  it('sits below the course, outside the locked fieldset', () => {
    const ed = readFileSync('src/app/(app)/studio/modules/[id]/editor.tsx', 'utf8');
    expect(ed.indexOf('<DraftChecks')).toBeGreaterThan(ed.indexOf('</fieldset>'));
  });
});
