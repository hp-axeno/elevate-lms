import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FREE_KEY, MAX_PURPOSE, MAX_SLOTS, OUTLINE_EXAMPLE, OUTLINE_WORDS, SLOT_LABEL, SLOT_TYPES, freeTemplate, matchSlots, parseOutline, slotPrompt, suggestSceneWord, validateSlots } from '@/lib/ai/templates';
import { generateCourse } from '@/lib/ai/generate';

const read = (p: string) => readFileSync(p, 'utf8');
const types = (t: string) => parseOutline(t).slots.map((s) => s.type);

describe('parseOutline: reading the lines', () => {
  it('reads "scene type: what it should do"', () => {
    const r = parseOutline('Scenario: a customer arrives angry\nKnowledge check: the rules');
    expect(r.ok).toBe(true); expect(r.slots).toEqual([{ type: 'scenario', purpose: 'a customer arrives angry', required: true }, { type: 'knowledge_check', purpose: 'the rules', required: true }]);
  });
  it('the worked example on screen is itself a valid outline of 7 scenes, with one optional', () => {
    const r = parseOutline(OUTLINE_EXAMPLE); expect(r.ok, JSON.stringify(r.errors)).toBe(true); expect(r.slots).toHaveLength(7);
    expect(r.slots.filter((s) => !s.required)).toHaveLength(1); expect(r.slots[0]).toMatchObject({ type: 'title', role: 'opening' }); expect(r.slots[6]).toMatchObject({ type: 'bullets', role: 'recap' });
  });
  it('every scene name shown on screen, and every plain alternative listed with it, is understood', () => {
    for (const w of OUTLINE_WORDS) for (const word of [w.scene, ...w.also.split(',').map((x) => x.trim())]) { const r = parseOutline(`${word}: x\n${word}`); expect(r.lines.every((l) => l.ok), `${word}: ${JSON.stringify(r.lines)}`).toBe(true); }
    for (const t of SLOT_TYPES) expect(parseOutline(`${SLOT_LABEL[t]}: x\nText: y`).ok, SLOT_LABEL[t]).toBe(true);
  });
  it('maps the plain words to the right scene', () => {
    expect(types('Recap\nSummary\nQuiz\nChecklist\nCase\nStory\nFAQ\nFlashcards')).toEqual(['bullets', 'bullets', 'knowledge_check', 'bullets', 'scenario', 'scenario', 'accordion', 'flipcards']);
    expect(types('Step-by-step\nFlip_cards\nKEY   NUMBER\nthe Timeline\nQuizzes')).toEqual(['steps', 'flipcards', 'stat', 'timeline', 'knowledge_check']);
  });
  it('a line with no colon is a scene on its own, with a default purpose', () => { const r = parseOutline('Knowledge check\nrecap'); expect(r.slots[0]!.purpose).toBe('Knowledge check.'); expect(r.slots[1]).toMatchObject({ type: 'bullets', purpose: 'Recap.' }); });
  it('ignores blank lines, numbers and bullets, and Windows line endings', () => {
    const r = parseOutline('\n1. Opening: start\r\n- Key points: facts\r\n\r\n* Scenario: decide\n3) Recap: end\n'); expect(r.ok).toBe(true); expect(r.slots).toHaveLength(4); expect(r.lines.map((l) => l.n)).toEqual([1, 2, 3, 4]);
  });
  it('"(optional)" at the end makes the scene optional, and is removed from the text', () => {
    const r = parseOutline('Opening: a\nStep by step: how (Optional)\nRecap: b'); expect(r.slots[1]).toMatchObject({ required: false, purpose: 'how' });
    expect(slotPrompt(freeTemplate(r.slots), false)).toContain('"steps" (optional)');
  });
  it('only marks the first line as the opening and the last as the recap, and only when the author wrote those words', () => {
    const r = parseOutline('Key points: a\nOpening: b\nRecap: c\nSummary: d'); expect(r.slots.map((s) => s.role)).toEqual([undefined, undefined, undefined, 'recap']);
    expect(parseOutline('Opening: a\nText: b').slots[0]!.role).toBe('opening');
  });
  it('a colon inside the purpose stays in the purpose', () => { const r = parseOutline('Scenario: the rule is: ask first\nText: x'); expect(r.slots[0]!.purpose).toBe('the rule is: ask first'); });
  it('removes control characters', () => { const r = parseOutline('Text: a\u0000b\nText: c\u0007d'); expect(r.slots.map((s) => s.purpose)).toEqual(['ab', 'cd']); });
});

describe('parseOutline: problems are named, never guessed', () => {
  it('a line that is not understood is reported with its number and blocks the outline', () => {
    const r = parseOutline('Opening: a\nWhy this matters\nRecap: c'); expect(r.ok).toBe(false); expect(r.lines[1]).toMatchObject({ n: 2, ok: false }); expect(r.errors[0]).toMatch(/Line 2 needs fixing/);
    expect(r.slots).toHaveLength(2);
  });
  it('suggests the closest scene when it looks like a typo', () => {
    const r = parseOutline('Scenerio: a\nKnowlege check: b\nComparision: c'); expect(r.lines.map((l) => l.suggestion)).toEqual(['Scenario', 'Knowledge check', 'Comparison']);
    expect(suggestSceneWord('zzzzzz')).toBeNull(); expect(suggestSceneWord('ab')).toBeNull(); expect(suggestSceneWord('scenario')).toBe('scenario');
  });
  it('says which lines need fixing when there are several', () => { expect(parseOutline('Foo: a\nBar: b\nText: c').errors[0]).toBe('2 lines need fixing.'); });
  it('needs at least 2 scenes and at most 30', () => {
    expect(parseOutline('Text: a').errors.join()).toMatch(/at least 2/); expect(parseOutline('').ok).toBe(false); expect(parseOutline(undefined).ok).toBe(false); expect(parseOutline(42).ok).toBe(false); expect(parseOutline('   \n  ').lines).toEqual([]);
    expect(parseOutline(Array.from({ length: MAX_SLOTS }, () => 'Text: a').join('\n')).ok).toBe(true);
    const many = parseOutline(Array.from({ length: MAX_SLOTS + 1 }, () => 'Text: a').join('\n')); expect(many.ok).toBe(false); expect(many.errors.join()).toMatch(/at most 30|most a course/);
    expect(parseOutline(Array.from({ length: 500 }, () => 'Text: a').join('\n')).ok).toBe(false);
  });
  it('a description over the limit is reported on its line', () => {
    const r = parseOutline(`Text: ${'x'.repeat(MAX_PURPOSE + 1)}\nText: ok`); expect(r.ok).toBe(false); expect(r.lines[0]!.problem).toMatch(/limit is 200/);
    expect(parseOutline(`Text: ${'x'.repeat(MAX_PURPOSE)}\nText: ok`).ok).toBe(true);
  });
  it('a long line of ordinary words explains the shape instead of quoting nonsense', () => { expect(parseOutline('please make a very long course about safety\nText: x').lines[0]!.problem).toMatch(/Start the line with a scene type/); });
  it('whatever it accepts is valid for the generator and the report', () => { for (const t of [OUTLINE_EXAMPLE, 'Text: a\nKnowledge check: b']) expect(validateSlots(parseOutline(t).slots)).toEqual([]); });
});

describe('parseOutline: more plain words, and an honest note for things that are not scenes yet', () => {
  it('understands chapter, lesson, episode, section, part and checkpoint', () => {
    expect(types('Chapter: a\nLesson 2\nEpisodes: b\nSection: c\nPart: d').length).toBe(4);
    expect(types('Chapter: a\nPart: d')).toEqual(['bullets', 'bullets']); expect(types('Check point: a\nCheckpoint: b')).toEqual(['knowledge_check', 'knowledge_check']);
  });
  it('video and animation lines get a plain note, never a guess, and still block the outline', () => {
    for (const w of ['Video', 'videos', 'Animation', 'Animated video']) {
      const r = parseOutline(`${w}: show the steps\nText: x`); expect(r.ok).toBe(false); expect(r.lines[0]!.problem).toMatch(/not available yet/); expect(r.lines[0]!.problem).toMatch(/pick one of the scene types/); expect(r.lines[0]!.suggestion).toBeUndefined();
    }
  });
  it('every unrecognised line can be fixed by picking one of the 12 scene names, and each name works', () => {
    for (const w of OUTLINE_WORDS) { const r = parseOutline(`${w.scene}: keep my text\nText: x`); expect(r.ok, w.scene).toBe(true); expect(r.slots[0]!.purpose).toBe('keep my text'); }
    expect(OUTLINE_WORDS).toHaveLength(12);
  });
});

describe('an outline drives generation and the report', () => {
  it('the free template asks the AI for exactly these scenes, in order', () => {
    const t = freeTemplate(parseOutline('Opening: a\nScenario: b\nRecap: c').slots); const p = slotPrompt(t, false);
    expect(t.key).toBe(FREE_KEY); expect(p).toContain('Produce exactly 3 scenes'); expect(p.indexOf('"title"')).toBeLessThan(p.indexOf('"scenario"')); expect(p).toContain('Follow the course template "Your own outline"');
  });
  it('the built-in generator follows the outline and the report checks each line', async () => {
    const t = freeTemplate(parseOutline(OUTLINE_EXAMPLE).slots);
    const sections = Array.from({ length: 6 }, (_, i) => ({ ref: `s${i}`, heading: `Topic ${i}`, text: `Customers must be treated fairly. Complaints are logged within one day. A manager reviews every complaint number ${i}. Staff stay calm and polite at all times.`, location: `Section ${i}` }));
    const c = await generateCourse('Complaints', sections as never, { template: t, questionCount: 6, length: 'standard', tone: 'professional', courseType: 'general', formats: ['mcq'], interactive: true, caseStudy: false } as never, { kind: 'offline' });
    expect(c.slotReport!.template.name).toBe('Your own outline'); expect(c.slotReport!.total).toBe(7); expect(c.slotReport!.requiredMissing).toBeLessThanOrEqual(1); expect(matchSlots(t, [])!.built).toBe(0);
  });
});

describe('wiring', () => {
  const route = read('src/app/api/ai/generate/route.ts'); const job = read('src/lib/ai/job.ts'); const builder = read('src/app/(app)/studio/ai/ai-builder.tsx'); const box = read('src/app/(app)/studio/ai/outline-box.tsx');
  it('the route reads the outline again on the server, with the same function, and refuses a bad one', () => {
    expect(route).toMatch(/parseOutline\(outlineText\)/); expect(route).toMatch(/if \(outline && !outline\.ok\) throw new HttpError\(400/); expect(route).toMatch(/\.slice\(0, 8000\)/); expect(route).toMatch(/customSlots: outline\.slots/);
  });
  it('the typed outline goes through the same AI rules as the instructions, and is kept for audit', () => {
    expect(route).toMatch(/const scanned = \[instructions, outlineText, planRequest\]/); expect(route).toMatch(/scanAuthorPrompt\(scanned, settings\)/); expect(route).toMatch(/text\.length > settings\.guardrails\.maxPromptChars/);
    expect(route).toMatch(/if \(outline && !settings\.guardrails\.authorPromptsAllowed\) throw new HttpError\(403/); expect(route).toMatch(/Outline:\\n\$\{outlineText\}/); expect(route).toMatch(/slice\(0, 4000\)/);
  });
  it('the job checks the outline again and stops rather than quietly changing the layout', () => { expect(job).toMatch(/opts\.templateKey === FREE_KEY && validateSlots\(opts\.customSlots\)\.length\) throw/); expect(job).toMatch(/freeTemplate\(opts\.customSlots!\)/); });
  it('the builder sends the outline, and Generate waits for the confirmation', () => {
    expect(builder).toMatch(/if \(isFree\) \{ fd\.append\('customOutline', outlineText\)/); expect(builder).toMatch(/\(isFree && !outlineOk\)/); expect(builder).toMatch(/setOutlineOk\(false\)/); expect(builder).toMatch(/<OutlineBox /);
  });
  it('the box explains the shape, shows each line, offers the example, and only confirms a fully understood outline', () => {
    expect(box).toMatch(/Use the example/); expect(box).toMatch(/How to write it/); expect(box).toMatch(/Scene types you can use/); expect(box).toMatch(/Did you mean/); expect(box).toMatch(/Or pick one:/); expect(box).toMatch(/OUTLINE_WORDS\.map\(\(w\) => <button/); expect(box).toMatch(/keepText \? `\$\{word\}: \$\{l\.trim\(\)\}`/); expect(box).toMatch(/disabled=\{!parsed\.ok \|\| confirmed\}/); expect(box).toMatch(/role="alert"/);
  });
  it('uses no native select in the new box, and never says the banned word on screen', () => { expect(box).not.toMatch(/<select/); expect(box.replace(/\/\/.*$/gm, '')).not.toMatch(/explainer/i); expect(OUTLINE_EXAMPLE).not.toMatch(/explainer/i); });
});
