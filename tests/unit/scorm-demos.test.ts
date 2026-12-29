import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COURSES_DIR, listCourses } from '../../scripts/lib/scorm-courses';
import { SCORM_DEMOS, demoBySlug, demoUrl } from '@/lib/scorm-demos';

describe('SCORM demos list', () => {
  it('has one entry for every course folder, in order', () => { expect(SCORM_DEMOS.map((d) => d.slug)).toEqual(listCourses()); });
  it('matches each course title and length', () => {
    for (const d of SCORM_DEMOS) {
      const c = JSON.parse(readFileSync(join(COURSES_DIR, d.slug, 'content.json'), 'utf8'));
      expect({ slug: d.slug, title: d.title, minutes: d.minutes }).toEqual({ slug: c.slug, title: c.title, minutes: c.minutes });
    }
  });
  it('never uses the word explainer in visible text', () => { for (const d of SCORM_DEMOS) expect(`${d.title} ${d.style}`.toLowerCase()).not.toContain('explainer'); });
  it('looks demos up by slug and builds a same-site file url', () => {
    expect(demoBySlug('nope')).toBeNull();
    expect(demoUrl('12-escape-room')).toBe('/demo-courses/12-escape-room/index.html');
  });
});
