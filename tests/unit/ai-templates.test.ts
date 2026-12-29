import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { generateCourse } from '@/lib/ai/generate';
import { buildReport, readReport, settingsUsed } from '@/lib/ai/instruction-report';
import { polishScenes } from '@/lib/ai/polish';
import { BUILTIN_TEMPLATES, MAX_PURPOSE, MAX_SLOTS, SLOT_TYPES, STANDARD_TEMPLATE, getTemplate, matchSlots, resolveTemplate, slotPrompt, templateOutline, validateSlots, type CourseTemplate } from '@/lib/ai/templates';

const read = (p: string) => readFileSync(p, 'utf8');
const sections = [
  { ref: 'S1', heading: 'Purpose', location: 'p1', text: 'This policy explains how every colleague must handle a customer complaint. A complaint is any expression of dissatisfaction about our service or products. Colleagues should always record the complaint on the day it is received.' },
  { ref: 'S2', heading: 'Recording a complaint', location: 'p2', text: 'Follow these steps:\n1. Listen to the customer without interrupting.\n2. Apologise for the inconvenience.\n3. Record the details in the complaints log.\n4. Tell the customer what happens next.\nA record must be made within 24 hours of the complaint.' },
  { ref: 'S3', heading: 'Escalation', location: 'p3', text: 'Escalation means passing a complaint to a manager. Staff must escalate any complaint involving safety. Managers should respond to escalated complaints within 2 days. Never promise compensation before a manager has approved it.' },
  { ref: 'S4', heading: 'Confidentiality', location: 'p4', text: 'Customer details must not be shared outside the team. Staff should never discuss a complaint on social media. Confidentiality protects both the customer and the company.' },
  { ref: 'S5', heading: 'Review', location: 'p5', text: 'Complaint data is reviewed every month by the service manager. Trends are shared with the whole team. The review helps us fix recurring problems before they grow.' },
];
const gen = (t: CourseTemplate | undefined, extra: Record<string, unknown> = {}) => generateCourse('Complaints policy', sections,
  { questionCount: 6, passMark: 70, tone: 'professional', length: t?.defaults.length ?? 'standard', caseStudy: false, interactive: true, template: t, ...extra }, { kind: 'offline' });

describe('the built-in templates', () => {
  it('are the Standard course plus five starters, with unique keys', () => {
    expect(BUILTIN_TEMPLATES.map((t) => t.key)).toEqual(['standard', 'story', 'quick_reference', 'microlearning', 'policy_walkthrough', 'animated_lesson']);
    expect(new Set(BUILTIN_TEMPLATES.map((t) => t.key)).size).toBe(6);
    expect(BUILTIN_TEMPLATES.map((t) => t.name)).toEqual(['Standard course', 'Story and scenario', 'Quick reference', 'Microlearning', 'Policy walkthrough', 'Animated lesson']);
  });
  it('keep the Standard course as the original recipe: no slots', () => { expect(STANDARD_TEMPLATE.slots).toBeNull(); });
  it('all have valid slots, sensible defaults and an opening and a recap', () => {
    for (const t of BUILTIN_TEMPLATES.filter((x) => x.slots)) {
      expect(validateSlots(t.slots), t.key).toEqual([]);
      expect(t.slots![0]).toMatchObject({ type: 'title', role: 'opening' });
      if (t.key !== 'animated_lesson') expect(t.slots!.at(-1)!.role).toBe('recap');
      expect(t.defaults.questionCount).toBeGreaterThanOrEqual(3); expect(t.defaults.questionCount).toBeLessThanOrEqual(30);
      expect(['short', 'standard', 'long']).toContain(t.defaults.length);
      expect(t.slots!.length).toBeGreaterThanOrEqual(4); // enough suitable scenes for a Quick overview
    }
  });
  it('Microlearning is 7 short scenes with a check after each idea', () => {
    const t = getTemplate('microlearning')!; expect(t.slots).toHaveLength(7);
    expect(t.slots!.map((s) => s.type)).toEqual(['title', 'bullets', 'knowledge_check', 'bullets', 'knowledge_check', 'bullets', 'callout']);
  });
  it('never say the banned word in anything the author sees', () => { expect(JSON.stringify(BUILTIN_TEMPLATES)).not.toMatch(/explainer/i); });
  it('are looked up by key, and anything unknown is the Standard course', () => {
    expect(resolveTemplate('story').key).toBe('story'); expect(resolveTemplate('nope')).toBe(STANDARD_TEMPLATE); expect(resolveTemplate(null)).toBe(STANDARD_TEMPLATE);
  });
});

describe('validateSlots', () => {
  const ok = { type: 'bullets', purpose: 'Key points.', required: true };
  it('accepts a good list', () => { expect(validateSlots([ok, { ...ok, type: 'callout' }])).toEqual([]); });
  it('says what is wrong, in plain words', () => {
    expect(validateSlots('x')).toEqual(['The slots must be a list.']);
    expect(validateSlots([ok])[0]).toMatch(/at least 2/);
    expect(validateSlots([ok, { ...ok, type: 'video' }]).join(' ')).toMatch(/unknown scene type/);
    expect(validateSlots([ok, { ...ok, purpose: ' ' }]).join(' ')).toMatch(/needs a purpose/);
    expect(validateSlots([ok, { ...ok, purpose: 'x'.repeat(MAX_PURPOSE + 1) }]).join(' ')).toMatch(/longer than/);
    expect(validateSlots([ok, { ...ok, required: 'yes' }]).join(' ')).toMatch(/required/);
    expect(validateSlots(Array.from({ length: MAX_SLOTS + 1 }, () => ok)).join(' ')).toMatch(/at most/);
    expect(validateSlots([ok, null])[0]).toMatch(/not valid/);
    expect(validateSlots([])[0]).toMatch(/at least 2/);
  });
  it('only allows scene types the player can show and the course builder can make', () => { expect([...SLOT_TYPES]).not.toContain('video'); expect([...SLOT_TYPES]).not.toContain('image'); });
});

describe('slotPrompt', () => {
  const t = getTemplate('quick_reference')!;
  it('lists every slot in order with its type, and forbids adding, dropping or reordering', () => {
    const p = slotPrompt(t, false);
    expect(p).toContain(`exactly ${t.slots!.length} scenes`); expect(p).toMatch(/Do not add, merge, drop or reorder/);
    t.slots!.forEach((s, i) => expect(p).toContain(`${i + 1}. "${s.type}"`));
    expect(p).toMatch(/\(optional\)/); expect(p).toContain('Template guidance:');
  });
  it('says the case study scenes are extra when there is one', () => { expect(slotPrompt(t, true)).toMatch(/case study scenes .* extra/); expect(slotPrompt(t, false)).not.toMatch(/case study/i); });
});

describe('matchSlots', () => {
  const t = getTemplate('story')!;
  const scenes = t.slots!.map((s, i) => ({ type: s.type, title: `Scene ${i + 1}` }));
  it('returns nothing for the Standard course', () => { expect(matchSlots(STANDARD_TEMPLATE, scenes)).toBeNull(); });
  it('marks every slot built when the scenes follow the template', () => {
    const r = matchSlots(t, scenes)!; expect(r.built).toBe(8); expect(r.total).toBe(8); expect(r.requiredMissing).toBe(0); expect(r.results[0]).toMatchObject({ n: 1, status: 'built', sceneTitle: 'Scene 1' });
  });
  it('reports a slot with no scene of its type as not built', () => {
    const r = matchSlots(t, scenes.filter((s) => s.type !== 'comparison'))!; expect(r.requiredMissing).toBe(1);
    expect(r.results.filter((x) => x.status === 'not_built').map((x) => x.type)).toEqual(['comparison']);
  });
  it('needs the scenes in the template order', () => {
    const swapped = [...scenes]; [swapped[3], swapped[6]] = [swapped[6]!, swapped[3]!];
    expect(matchSlots(t, swapped)!.built).toBeLessThan(8);
  });
  it('skips case study scenes, which are extra', () => {
    const withCase = [...scenes.slice(0, -1), { type: 'scenario', title: 'Case study: decision 1' }, { type: 'callout', title: 'Case study: what happened' }, scenes.at(-1)!];
    const r = matchSlots(t, withCase)!; expect(r.built).toBe(8);
    expect(r.results.every((x) => !/^Case study/.test(x.sceneTitle ?? ''))).toBe(true);
  });
  it('reports every slot as not built when there are no scenes at all', () => {
    const r = matchSlots(t, [])!; expect(r.built).toBe(0); expect(r.requiredMissing).toBe(8); expect(r.results.every((x) => x.status === 'not_built')).toBe(true);
  });
  it('an optional slot left out does not count as a missing required one', () => {
    const q = getTemplate('quick_reference')!; const r = matchSlots(q, q.slots!.filter((s) => s.type !== 'stat').map((s) => ({ type: s.type })))!;
    expect(r.requiredMissing).toBe(0); expect(r.results.find((x) => x.type === 'stat')).toMatchObject({ status: 'not_built', required: false });
  });
});

describe('the built-in generator following a template', () => {
  it('gives the Standard course exactly the scenes it always had, whether or not a template object is passed', async () => {
    const a = await gen(undefined); const b = await gen(STANDARD_TEMPLATE);
    expect(b.content.scenes).toEqual(a.content.scenes); expect(a.slotReport).toBeNull(); expect(b.slotReport).toBeNull();
  });
  for (const key of ['story', 'quick_reference', 'microlearning', 'policy_walkthrough']) {
    it(`follows "${key}": scenes are in slot order and the report agrees`, async () => {
      const t = getTemplate(key)!; const c = await gen(t); const rep = c.slotReport!;
      expect(rep.template.key).toBe(key); expect(rep.total).toBe(t.slots!.length);
      // every slot the report calls built really has a scene of that type, in order
      let at = -1;
      for (const r of rep.results.filter((x) => x.status === 'built')) { const i = c.content.scenes.findIndex((s, k) => k > at && s.type === r.type); expect(i, `${key} slot ${r.n}`).toBeGreaterThan(at); at = i; }
      expect(c.content.scenes[0]!.type).toBe('title'); expect(rep.built).toBeGreaterThanOrEqual(t.slots!.length - 2);
      expect(c.content.scenes.length).toBe(rep.built); // no extra scenes without a case study
      expect(c.content.quiz.questions.length).toBeGreaterThan(0);
    });
  }
  it('builds the steps and comparison slots from a source that has a list and several sections', async () => {
    const c = await gen(getTemplate('quick_reference')!); const types = c.content.scenes.map((s) => s.type);
    expect(types).toContain('steps'); expect(types).toContain('comparison');
  });
  it('says so, rather than inventing, when the source cannot fill a required slot', async () => {
    const thin = [{ ref: 'S1', heading: 'Note', location: 'p1', text: 'Complaints should be recorded on the day they are received by every colleague.' }];
    const c = await generateCourse('Thin', thin, { questionCount: 3, passMark: 70, tone: 'professional', template: getTemplate('quick_reference')! }, { kind: 'offline' });
    expect(c.slotReport!.requiredMissing).toBeGreaterThan(0);
    expect(c.slotReport!.results.some((r) => r.status === 'not_built' && r.required)).toBe(true);
  });
  it('does not crash on an empty document: nothing is invented and the report says nothing was built', async () => {
    const c = await generateCourse('Empty', [], { questionCount: 3, passMark: 70, tone: 'professional', template: getTemplate('story')! }, { kind: 'offline' });
    expect(c.slotReport!.built).toBeLessThan(c.slotReport!.total); expect(c.slotReport!.requiredMissing).toBeGreaterThan(0);
  });
  it('places a case study before the final recap, and the report ignores it', async () => {
    const t = getTemplate('story')!; const c = await gen(t, { caseStudy: true });
    const titles = c.content.scenes.map((s) => s.title ?? ''); const firstCase = titles.findIndex((x) => /^Case study/i.test(x));
    expect(firstCase).toBeGreaterThan(0); expect(firstCase).toBeLessThan(c.content.scenes.length - 1);
    expect(c.content.scenes.length).toBeGreaterThan(c.slotReport!.built); expect(c.slotReport!.total).toBe(t.slots!.length);
  });
  it('keeps the order and types when polishing a template course', () => {
    const list = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, type: 'bullets' as const, title: `Points ${i}`, bullets: ['One idea here today', 'Two ideas here today', 'Three ideas here today', 'Four ideas here today', 'Five ideas here today', 'Six ideas here today'] }));
    const kept = polishScenes(list, { keepStructure: true }); expect(kept.map((s) => s.type)).toEqual(Array(5).fill('bullets')); expect(kept.every((s) => (s.bullets?.length ?? 0) <= 5)).toBe(true);
    expect(polishScenes(list).map((s) => s.type).join()).not.toBe(kept.map((s) => s.type).join()); // the normal polish does vary them
  });
});

describe('the report and the outline', () => {
  const t = getTemplate('story')!;
  it('stores the slot report with the instruction report and reads it back', async () => {
    const c = await gen(t); const settings = settingsUsed({ template: t.name, tone: 'professional', questionCount: 6, passMark: 70 }, 1, false, 0);
    const rep = buildReport({ settings, checked: [], overview: { requested: false, built: false }, template: c.slotReport });
    expect(settings.find((s) => s.label === 'Template')?.value).toBe('Story and scenario');
    expect(readReport({ instruction_report: JSON.parse(JSON.stringify(rep)) })!.template?.total).toBe(8);
    expect(buildReport({ settings, checked: [], overview: { requested: false, built: false }, template: null }).template).toBeUndefined();
    expect(settingsUsed({ tone: 'x', questionCount: 3, passMark: 70 }, 1, false, 0).some((s) => s.label === 'Template')).toBe(false);
  });
  it('outlines a template: one line per slot, then the quiz and the bonus', () => {
    const o = templateOutline(t, { questionCount: 10, bonusXp: 50 });
    expect(o.items).toHaveLength(8 + 2); expect(o.scenes).toBe(8); expect(o.items.at(-2)!.label).toMatch(/Quiz · 10 questions/); expect(o.items.at(-1)!.label).toMatch(/50 XP/);
    const withCase = templateOutline(t, { questionCount: 10, bonusXp: 0, caseStudy: true, caseScenes: 5 });
    expect(withCase.scenes).toBe(13); expect(withCase.items.some((i) => /^Case study/.test(i.label))).toBe(true);
  });
});

describe('wiring', () => {
  it('the route reads the template, uses its length, and hands the key to the job', () => {
    const r = read('src/app/api/ai/generate/route.ts');
    expect(r).toMatch(/resolveOrgTemplate\(guard, s\.profile\.org_id, form\.get\('template'\)\)/); expect(r).toMatch(/templateKey: template\.key/); expect(r).toMatch(/template\.slots \? template\.defaults\.length/);
  });
  it('the job runner resolves the key, passes the template to the generator and stores the slot report', () => {
    const j = read('src/lib/ai/job.ts');
    expect(j).toMatch(/resolveOrgTemplate\(db, job\.org_id, opts\.templateKey\)/); expect(j).toMatch(/\{ \.\.\.opts, template,/); expect(j).toMatch(/template: course\.slotReport/);
  });
  it('the generator prompt uses the slots, and polish keeps the structure for templates', () => {
    const g = read('src/lib/ai/generate.ts');
    expect(g).toMatch(/slotPrompt\(o\.template, !!o\.caseStudy\)/); expect(g).toMatch(/keepStructure: !!o\.template\?\.slots/); expect(g).toMatch(/matchSlots\(o\.template, scenes\)/);
  });
  it('the builder has a template picker as section 1 and sends the choice', () => {
    const b = read('src/app/(app)/studio/ai/ai-builder.tsx');
    expect(b).toMatch(/<Section n=\{1\} title="Template"/); expect(b).toMatch(/role="radiogroup"/); expect(b).toMatch(/fd\.append\('template', templateKey\)/); expect(b).toMatch(/templateOutline\(/);
  });
  it('the report card shows a Template tab only when the course followed a template', () => {
    const c = read('src/components/instruction-report.tsx');
    expect(c).toMatch(/report\.template \?/); expect(c).toMatch(/tab === 'template' && report\.template/);
  });
  it('adds no database change: the built-in templates live in code', () => {
    expect(read('src/lib/ai/templates.ts')).not.toMatch(/supabase/i);
  });
});
