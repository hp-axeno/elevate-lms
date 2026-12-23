import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildOfflineCaseStudy, caseStudyPlan, caseStudyPrompt, caseStudySceneCount, isCaseStudyScene, markCaseDecisions } from '@/lib/ai/case-study';
import { generateCourse, SCENE_TARGET, type GenOptions } from '@/lib/ai/generate';
import { estimateOutline } from '@/lib/ai/outline';
import { polishScenes } from '@/lib/ai/polish';
import type { Scene } from '@/lib/types';

const sections = Array.from({ length: 6 }, (_, i) => ({ ref: `S${i + 1}`, heading: `Topic ${i + 1}`, location: `Section ${i + 1}`,
  text: `Staff must always check the customer's identity before any refund in topic ${i + 1}. Refunds should be recorded the same day. The manager must approve every exception. Never promise a refund before checking the policy. Staff should explain the next steps clearly to every customer.` }));
const opts = (o: Partial<GenOptions> = {}): GenOptions => ({ questionCount: 6, passMark: 70, tone: 'professional', ...o });
const gen = (o: Partial<GenOptions>) => generateCourse('Refund policy', sections, opts(o), { kind: 'offline' });

describe('the case study plan', () => {
  it('is compact for Short, and grows with the course', () => {
    expect(caseStudyPlan('short').map((s) => s.kind)).toEqual(['situation', 'decision', 'outcome']);
    expect(caseStudyPlan('standard').map((s) => s.kind)).toEqual(['situation', 'decision', 'decision', 'outcome', 'lessons']);
    expect(caseStudySceneCount('long')).toBe(6);
  });
  it('recognises its own scenes by their title', () => { expect(isCaseStudyScene({ title: 'Case study: decision 1' })).toBe(true); expect(isCaseStudyScene({ title: 'Recap' })).toBe(false); expect(isCaseStudyScene({})).toBe(false); });
  it('tells the AI to stay with the source, avoid real names and invented numbers, and mark the case illustrative', () => {
    const p = caseStudyPrompt('standard');
    expect(p).toMatch(/Illustrative case\./); expect(p).toMatch(/only from facts in the source/); expect(p).toMatch(/never use real names/); expect(p).toMatch(/number that is not in the source/);
    expect((p.match(/^\d+\./gm) ?? []).length).toBe(5);
  });
  it('makes the decisions compulsory, and leaves other scenes alone', () => {
    const out = markCaseDecisions<Scene>([{ id: 'a', type: 'scenario', title: 'Case study: decision 1' }, { id: 'b', type: 'scenario', title: 'Apply it' }, { id: 'c', type: 'text', title: 'Case study: the situation' }]);
    expect(out.map((s) => !!s.required)).toEqual([true, false, false]);
  });
});

describe('the built-in case study', () => {
  const input = { heading: 'Refunds', situation: 'A customer asks for a refund.', length: 'standard' as const, lessons: ['Check identity.', 'Record it.', 'Escalate exceptions.', 'Extra'],
    decisions: [{ best: 'Check identity first.', wrong: [['Refund at once.', 'No.'], ['Ignore it.', 'No.']] as [string, string][] }, { best: 'Get approval.', wrong: [['Skip it.', 'No.'], ['Wait.', 'No.']] as [string, string][] }] };
  it('follows the plan: situation, decisions with one best choice each, outcome, three lessons', () => {
    const s = buildOfflineCaseStudy(input);
    expect(s.map((x) => x.type)).toEqual(['text', 'scenario', 'scenario', 'callout', 'bullets']);
    expect(s[0]!.body).toMatch(/^Illustrative case\./);
    for (const d of s.filter((x) => x.type === 'scenario')) { expect(d.choices).toHaveLength(3); expect(d.choices!.filter((c) => c.best)).toHaveLength(1); expect(d.required).toBe(true); }
    expect(s[4]!.bullets).toHaveLength(3);
  });
  it('puts the lesson in the outcome for a Short course', () => { const s = buildOfflineCaseStudy({ ...input, length: 'short', decisions: [input.decisions[0]!] }); expect(s).toHaveLength(3); expect(s[2]!.body).toMatch(/Lesson: Check identity/); });
});

describe('generating with and without a case study', () => {
  it('adds the case study before the recap, never shortens the course, and keeps its order through polishing', async () => {
    for (const length of ['short', 'standard', 'long'] as const) {
      const c = await gen({ length, caseStudy: true }); const s = c.content.scenes; const without = (await gen({ length })).content.scenes;
      const idx = s.map((x, i) => (isCaseStudyScene(x) ? i : -1)).filter((i) => i >= 0);
      expect(idx).toHaveLength(caseStudySceneCount(length));
      expect(idx[idx.length - 1]! - idx[0]!).toBe(idx.length - 1); // consecutive
      expect(s[s.length - 1]!.title).toBe('Recap'); expect(idx[idx.length - 1]).toBe(s.length - 2);
      expect(s.length).toBeGreaterThanOrEqual(without.length); // a thin source cannot fill a Long course, but the case study never makes it shorter
      if (length !== 'long') expect(Math.abs(s.length - SCENE_TARGET[length])).toBeLessThanOrEqual(1);
      expect(s.filter((x) => x.type === 'scenario' && isCaseStudyScene(x)).every((x) => x.required)).toBe(true);
    }
  });
  it('is unchanged when the case study is off', async () => {
    const c = await gen({ length: 'standard' }); expect(c.content.scenes.some(isCaseStudyScene)).toBe(false);
    expect(c.content.scenes.some((x) => x.type === 'scenario')).toBe(true);
  });
  it('polishing never reorders a run of decisions', () => {
    const sc = (title: string): Scene => ({ id: title, type: 'scenario', title, body: 'x y z', choices: [{ id: 'a', text: 'a', feedback: 'f', best: true }, { id: 'b', text: 'b', feedback: 'f' }] });
    const list: Scene[] = [{ id: 'w', type: 'text', title: 'Welcome here', body: 'Hello there everyone' }, sc('Case study: decision 1'), sc('Case study: decision 2'), sc('Case study: decision 3'), { id: 'r', type: 'bullets', title: 'Recap', bullets: ['one', 'two'] }];
    expect(polishScenes(list).map((x) => x.title)).toEqual(['Welcome here', 'Case study: decision 1', 'Case study: decision 2', 'Case study: decision 3', 'Recap']);
  });
});

describe('the live outline', () => {
  const base = { length: 'standard' as const, questionCount: 12, interactive: true, bonusXp: 50 };
  it('shows the case study in place of the generic scenario, with the total unchanged', () => {
    for (const length of ['short', 'standard', 'long'] as const) {
      const on = estimateOutline({ ...base, length, caseStudy: true }); const off = estimateOutline({ ...base, length });
      expect(on.items.some((i) => i.label.startsWith('Case study'))).toBe(true); expect(on.items.some((i) => i.label.startsWith('Scenario'))).toBe(false);
      expect(on.scenes).toBe(off.scenes); expect(on.scenes).toBe(SCENE_TARGET[length]);
    }
  });
});

describe('the form and route', () => {
  const builder = readFileSync('src/app/(app)/studio/ai/ai-builder.tsx', 'utf8'); const route = readFileSync('src/app/api/ai/generate/route.ts', 'utf8');
  it('has a switch that is on by default, and sends it', () => {
    expect(builder).toMatch(/label="Include a case study"/); expect(builder).toMatch(/caseStudy: true, buildOverview: true, bonusXp/); expect(builder).toMatch(/fd\.append\('caseStudy'/);
  });
  it('the server turns it on unless it is explicitly off', () => { expect(route).toMatch(/caseStudy: String\(form\.get\('caseStudy'\) \?\? 'true'\) !== 'false'/); });
});
