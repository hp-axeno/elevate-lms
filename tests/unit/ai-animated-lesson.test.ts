import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ANIMATED_KEY, DEFAULT_CHAPTERS, MIN_CHAPTERS, MAX_CHAPTERS, animatedTemplate, clampChapters, withChapters, validateSlots, getTemplate, STANDARD_TEMPLATE } from '@/lib/ai/templates';
import { generateCourse } from '@/lib/ai/generate';
import { buildOverviewFromCourse } from '@/lib/explainer/from-course';

const read = (p: string) => readFileSync(p, 'utf8');

describe('the Animated lesson template', () => {
  it('is a built-in with an opening, one slot per chapter and a closing check', () => {
    const t = getTemplate(ANIMATED_KEY)!; expect(t.name).toBe('Animated lesson');
    expect(validateSlots(t.slots)).toEqual([]);
    expect(t.slots).toHaveLength(DEFAULT_CHAPTERS + 2);
    expect(t.slots![0]).toMatchObject({ type: 'title', role: 'opening' });
    expect(t.slots!.at(-1)!.type).toBe('knowledge_check');
    expect(t.defaults.buildOverview).toBe(true);
  });
  it('keeps chapters between 4 and 6', () => {
    expect([clampChapters(1), clampChapters(99), clampChapters('5'), clampChapters('x'), clampChapters(null)]).toEqual([MIN_CHAPTERS, MAX_CHAPTERS, 5, DEFAULT_CHAPTERS, DEFAULT_CHAPTERS]);
    for (let n = MIN_CHAPTERS; n <= MAX_CHAPTERS; n++) expect(animatedTemplate(n).slots).toHaveLength(n + 2);
  });
  it('withChapters only changes the animated template', () => {
    expect(withChapters(getTemplate(ANIMATED_KEY)!, 6).slots).toHaveLength(8);
    expect(withChapters(STANDARD_TEMPLATE, 6)).toBe(STANDARD_TEMPLATE);
  });
  it('says nothing banned on screen', () => { expect(JSON.stringify(animatedTemplate())).not.toMatch(/explainer/i); });
  it('every chapter count produces a course that converts to a valid animated overview', async () => {
    for (let n = MIN_CHAPTERS; n <= MAX_CHAPTERS; n++) {
      const out = await generateCourse('Safety basics', Array.from({ length: 8 }, (_, i) => ({ ref: `s${i}`, heading: `Topic ${i}`, text: `Rule ${i} is that staff wear a helmet at all times. Brakes are checked before each ride number ${i}. Every fault is reported the same day to a supervisor. Tools are kept tidy in the cage. Visitors sign in at the desk on arrival. Spills are cleaned up straight away. 1. Stop the bike. 2. Switch off the engine. 3. Call the supervisor. 4. Record the fault. Old rules differ from new rules because they were reviewed in ${2000 + i}.`, location: `Section ${i}` })) as never, { template: animatedTemplate(n), chapters: n, questionCount: 6, length: 'standard', tone: 'professional', courseType: 'general', formats: ['mcq'], interactive: true, caseStudy: false } as never, { kind: 'offline' });
      expect(out.content.format).toBe('animated');
      const ov = buildOverviewFromCourse('Safety basics', out.content as never);
      expect(ov, `chapters=${n}`).not.toBeNull();
    }
  });
});

describe('animated lesson wiring', () => {
  it('route and job pass the chapter count through', () => {
    const route = read('src/app/api/ai/generate/route.ts'); const job = read('src/lib/ai/job.ts');
    expect(route).toMatch(/clampChapters\(form\.get\('chapters'\)\)/); expect(route).toMatch(/withChapters\(/); expect(route).toMatch(/buildOverview: animated/);
    expect(job).toMatch(/withChapters\(/); expect(job).toMatch(/ANIMATED_KEY/);
  });
  it('the builder shows the chapters stepper and the player shows the watch-first hint', () => {
    expect(read('src/app/(app)/studio/ai/ai-builder.tsx')).toMatch(/label="Chapters"/);
    const player = read('src/app/(app)/learn/courses/[slug]/player.tsx');
    expect(player).toMatch(/format === 'animated'/); expect(player).toMatch(/Watch the animated lesson first/);
  });
});
