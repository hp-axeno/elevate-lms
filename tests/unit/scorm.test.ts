import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import vm from 'node:vm';
import { buildScormPackage, manifest } from '@/lib/scorm/package';
import { SCORM_WRAPPER } from '@/lib/scorm/runtime';
import { JLR_LIGHT } from '@/lib/branding';

const input = { id: '9b2c1b0e-1111-4c3a-9a77-000000000001', title: 'Handling <Objections> & more', description: 'd', version_no: 3, pass_mark: 80,
  content: { scenes: [{ id: 's1', type: 'title' as const, title: 'Hi' }], quiz: { questions: [{ id: 'q1', type: 'mcq' as const, prompt: 'P?', options: [{ id: 'o0', text: 'A' }, { id: 'o1', text: 'B' }], correct: ['o1'] }] } },
  brand: { product_name: 'X', colors: JLR_LIGHT, font_heading: 'Inter', font_body: 'Inter' } };

describe('SCORM packaging', () => {
  it('builds a 1.2 package with a valid manifest and mastery score', async () => {
    const zip = await JSZip.loadAsync(await buildScormPackage(input, '1.2'));
    expect(Object.keys(zip.files).sort()).toEqual(['README.txt', 'course.js', 'imsmanifest.xml', 'index.html', 'player.js', 'scorm.js', 'styles.css']);
    const m = await zip.file('imsmanifest.xml')!.async('string');
    expect(m).toMatch(/<schemaversion>1.2<\/schemaversion>/); expect(m).toMatch(/adlcp:scormtype="sco"/); expect(m).toMatch(/<adlcp:masteryscore>80</);
    expect(m).toMatch(/Handling &lt;Objections&gt; &amp; more/);
  });
  it('builds a 2004 4th edition package with sequencing objective', () => {
    const m = manifest(input, '2004');
    expect(m).toMatch(/2004 4th Edition/); expect(m).toMatch(/adlcp:scormType="sco"/); expect(m).toMatch(/<imsss:minNormalizedMeasure>0.80</);
  });
  it('course.js cannot break out of its script tag', async () => {
    const evil = { ...input, content: { ...input.content, scenes: [{ id: 's1', type: 'text' as const, body: '</script><script>alert(1)</script>' }] } };
    const zip = await JSZip.loadAsync(await buildScormPackage(evil, '2004'));
    expect(await zip.file('course.js')!.async('string')).not.toMatch(/<\/script>/);
  });
  for (const std of ['1.2', '2004'] as const) {
    it(`runtime reports status, score, location and time to a SCORM ${std} LMS`, () => {
      const calls: Record<string, string> = {}; const log: string[] = [];
      const api12 = { LMSInitialize: () => 'true', LMSGetValue: (k: string) => calls[k] ?? '', LMSSetValue: (k: string, v: string) => { calls[k] = v; return 'true'; }, LMSCommit: () => { log.push('commit'); return 'true'; }, LMSFinish: () => { log.push('finish'); return 'true'; } };
      const api04 = { Initialize: () => 'true', GetValue: (k: string) => calls[k] ?? '', SetValue: (k: string, v: string) => { calls[k] = v; return 'true'; }, Commit: () => { log.push('commit'); return 'true'; }, Terminate: () => { log.push('finish'); return 'true'; } };
      const win: Record<string, unknown> = std === '1.2' ? { API: api12 } : { API_1484_11: api04 }; win.parent = win;
      const ctx = vm.createContext({ window: win }); vm.runInContext(SCORM_WRAPPER + '; window.S = Scorm;', ctx);
      const S = (win as { S: any }).S;
      expect(S.init()).toBe(true); expect(S.version()).toBe(std);
      S.location('s3'); S.suspend('{"scene":2}');
      const r = S.score(8, 10, 80); expect(r).toEqual({ pct: 80, passed: true });
      S.interaction(0, 'q1', 'choice', '"o1"', true); S.finish();
      if (std === '1.2') {
        expect(calls['cmi.core.lesson_status']).toBe('passed'); expect(calls['cmi.core.score.raw']).toBe('80'); expect(calls['cmi.core.lesson_location']).toBe('s3');
        expect(calls['cmi.core.session_time']).toMatch(/^\d\d:\d\d:\d\d$/); expect(calls['cmi.interactions.0.result']).toBe('correct');
      } else {
        expect(calls['cmi.completion_status']).toBe('completed'); expect(calls['cmi.success_status']).toBe('passed'); expect(calls['cmi.score.scaled']).toBe('0.80');
        expect(calls['cmi.location']).toBe('s3'); expect(calls['cmi.session_time']).toMatch(/^PT\d+H\d+M\d+S$/); expect(calls['cmi.exit']).toBe('suspend');
      }
      expect(log.at(-1)).toBe('finish');
    });
  }
});
