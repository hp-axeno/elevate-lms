import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { ANTI_BRIBERY } from '@/lib/scorm-sample/anti-bribery';
import { buildManifest, buildSamplePackage } from '@/lib/scorm-sample/build';

async function load() {
  const buf = await buildSamplePackage(ANTI_BRIBERY);
  const zip = await JSZip.loadAsync(buf);
  const text = async (n: string) => zip.file(n)!.async('string');
  return { zip, text, names: Object.keys(zip.files).filter((n) => !zip.files[n].dir) };
}

describe('sample SCORM course content', () => {
  it('has valid quiz answers', () => {
    expect(ANTI_BRIBERY.passMark).toBe(80);
    expect(ANTI_BRIBERY.quiz.length).toBeGreaterThanOrEqual(5);
    for (const q of ANTI_BRIBERY.quiz) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.correct.length).toBeGreaterThan(0);
      for (const c of q.correct) expect(c).toBeGreaterThanOrEqual(0), expect(c).toBeLessThan(q.options.length);
      if (q.kind === 'single') expect(q.correct).toHaveLength(1);
    }
    expect(new Set(ANTI_BRIBERY.quiz.map((q) => q.id)).size).toBe(ANTI_BRIBERY.quiz.length);
    expect(new Set(ANTI_BRIBERY.lessons.map((l) => l.id)).size).toBe(ANTI_BRIBERY.lessons.length);
  });
});

describe('sample SCORM package', () => {
  it('has the expected layout and a SCORM 1.2 manifest', async () => {
    const { names, text } = await load();
    for (const f of ['imsmanifest.xml', 'index.html', 'lib/main.css', 'lib/scorm.js', 'lib/course.js', 'lib/main.js']) expect(names).toContain(f);
    const m = await text('imsmanifest.xml');
    expect(m).toContain('<schemaversion>1.2</schemaversion>');
    expect(m).toContain('adlcp:scormtype="sco"');
    expect(m).toContain('<adlcp:masteryscore>80</adlcp:masteryscore>');
    for (const f of names.filter((n) => n !== 'imsmanifest.xml' && n !== 'README.txt')) expect(m).toContain(`href="${f}"`);
  });
  it('uses XML-ID-safe identifiers', () => {
    const m = buildManifest({ id: '9 bad id!', title: 'T & <x>', passMark: 80 }, ['index.html']);
    const ids = [...m.matchAll(/identifier(?:ref)?="([^"]+)"/g)].map((x) => x[1]);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z_][\w.-]*$/);
    expect(m).not.toContain('<x>');
  });
  it('keeps course data script-safe and offline', async () => {
    const { names, text } = await load();
    const course = await text('lib/course.js');
    expect(course).not.toMatch(/<\/script/i);
    for (const n of names.filter((f) => /\.(html|js|css)$/.test(f))) {
      const t = await text(n);
      expect(t.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')).not.toMatch(/https?:\/\//);
    }
  });
  it('reports to the LMS, resumes, and respects reduced motion', async () => {
    const { text } = await load();
    const js = await text('lib/main.js') + await text('lib/scorm.js');
    for (const k of ['cmi.core.score.raw', 'cmi.core.lesson_status', 'lesson_location', 'LMSFinish']) expect(js).toContain(k);
    expect(js).not.toMatch(/addEventListener\('unload'/);
    expect(await text('lib/main.css')).toContain('prefers-reduced-motion');
  });
});
