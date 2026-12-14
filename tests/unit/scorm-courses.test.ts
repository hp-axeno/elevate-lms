import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import JSZip from 'jszip';
import { JLR_LIGHT } from '@/lib/branding';
import { COURSES_DIR, SUCCESS_TEXT, WARNING_TEXT, buildCourse, listCourses, tokensCss } from '../../scripts/lib/scorm-courses';

const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe('demo SCORM courses: package', () => {
  const slugs = listCourses();
  it('finds at least course 1', () => { expect(slugs).toContain('01-branching-scenario'); });
  for (const slug of slugs) {
    it(`${slug} builds a valid SCORM 1.2 zip`, async () => {
      const b = await buildCourse(slug); const z = await JSZip.loadAsync(b.zip);
      const names = Object.keys(z.files).filter((n) => !z.files[n]!.dir);
      expect(names).toContain('imsmanifest.xml');            // manifest at the root
      const m = await z.file('imsmanifest.xml')!.async('string');
      expect(m).toContain('<schemaversion>1.2</schemaversion>');
      expect(m).toContain('adlcp:scormtype="sco"');
      expect(m).toContain(`<adlcp:masteryscore>${b.meta.passMark}</adlcp:masteryscore>`);
      for (const f of names.filter((n) => n !== 'imsmanifest.xml' && n !== 'README.txt')) expect(m).toContain(`href="${f}"`);
      const ids = [...m.matchAll(/identifier(?:ref)?="([^"]+)"/g)].map((x) => x[1]!);
      for (const id of ids) expect(id).toMatch(/^[A-Za-z_][\w.-]*$/);
      expect(b.zip.length).toBeLessThan(1_000_000);          // far under the database and upload limits
    });
    it(`${slug} uses only relative paths and no outside links`, async () => {
      const z = await JSZip.loadAsync((await buildCourse(slug)).zip);
      for (const n of Object.keys(z.files).filter((f) => /\.(html|js|css)$/.test(f))) {
        const t = (await z.file(n)!.async('string')).replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
        expect(t, n).not.toMatch(/https?:\/\//);
        expect(t, n).not.toMatch(/(src|href)="\//);
      }
      const html = await z.file('index.html')!.async('string');
      for (const ref of [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((x) => x[1]!).filter((r) => !r.startsWith('#'))) expect(z.file(ref), ref).not.toBeNull();
      expect(await z.file('content.js')!.async('string')).not.toMatch(/<\/script/i);
    });
    it(`${slug} keeps accessibility basics`, async () => {
      const z = await JSZip.loadAsync((await buildCourse(slug)).zip);
      expect(await z.file('index.html')!.async('string')).toMatch(/<html lang="[a-z-]+"/);
      expect(await z.file('lib/ui.css')!.async('string')).toContain('prefers-reduced-motion');
      expect(await z.file('index.html')!.async('string')).toContain('aria-live');
    });
  }
});

describe('demo SCORM courses: brand colours (WCAG 2.1 AA)', () => {
  const c = JLR_LIGHT;
  it('body text has 4.5:1 on every surface it sits on', () => {
    for (const bg of [c.bg, c.surface, c['surface-alt']]) { expect(ratio(c.text, bg)).toBeGreaterThanOrEqual(4.5); expect(ratio(c.muted, bg)).toBeGreaterThanOrEqual(4.5); }
  });
  it('status text colours have 4.5:1 on page and card backgrounds', () => {
    for (const bg of [c.bg, c.surface]) for (const fg of [SUCCESS_TEXT, c.danger, WARNING_TEXT]) expect(ratio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it('buttons, focus ring and chart shapes have enough contrast', () => {
    expect(ratio(c['primary-fg'], c.primary)).toBeGreaterThanOrEqual(4.5);
    for (const bg of [c.bg, c.surface]) expect(ratio(c.success, bg)).toBeGreaterThanOrEqual(3);
    expect(ratio(c.info, c.bg)).toBeGreaterThanOrEqual(3); expect(ratio(c.accent, c.bg)).toBeGreaterThanOrEqual(3);
  });
  it('tokens.css carries the app colours', () => { const t = tokensCss(); expect(t).toContain(`--c-primary:${c.primary}`); expect(t).toContain('--c-warning-text'); });
});

describe('shared scorm-api.js wrapper', () => {
  function load(api?: Record<string, unknown>) {
    const store: Record<string, string> = {};
    const win: Record<string, unknown> = { sessionStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } } };
    win.window = win; win.parent = win; if (api) win.API = api;
    const ctx = vm.createContext({ ...win, window: win, sessionStorage: win.sessionStorage, Date, Math, parseFloat, isNaN, String });
    vm.runInContext(readFileSync(join(COURSES_DIR, '_shared', 'scorm-api.js'), 'utf8') + '\nthis.Scorm = Scorm;', ctx);
    return (ctx as unknown as { Scorm: Record<string, (...a: unknown[]) => unknown> }).Scorm;
  }
  function fakeLms() {
    const data: Record<string, string> = { 'cmi.core.lesson_status': 'not attempted', 'cmi.student_data.mastery_score': '70' }; const log: string[] = [];
    return { data, log, api: { LMSInitialize: () => { log.push('init'); return 'true'; }, LMSFinish: () => { log.push('finish'); return 'true'; }, LMSCommit: () => 'true', LMSGetValue: (k: string) => data[k] ?? '', LMSSetValue: (k: string, v: string) => { data[k] = v; return 'true'; } } };
  }
  it('records score, status, bookmark, resume data, interactions and time', () => {
    const l = fakeLms(); const S = load(l.api);
    expect(S.init()).toBe(true); expect(l.data['cmi.core.lesson_status']).toBe('incomplete');
    expect(S.mastery()).toBe(70);
    expect(S.score(8, 10, 80)).toEqual({ pct: 80, passed: true });
    expect(l.data['cmi.core.score.raw']).toBe('80'); expect(l.data['cmi.core.score.max']).toBe('100'); expect(l.data['cmi.core.lesson_status']).toBe('passed');
    expect(S.score(5, 10, 80)).toEqual({ pct: 50, passed: false }); expect(l.data['cmi.core.lesson_status']).toBe('failed');
    S.location('decision-3'); S.suspend('{"v":1}'); S.interaction(0, 'q1', 'b', 'correct');
    expect(l.data['cmi.core.lesson_location']).toBe('decision-3'); expect(l.data['cmi.suspend_data']).toBe('{"v":1}');
    expect(l.data['cmi.interactions.0.result']).toBe('correct');
    S.finish(); S.finish();
    expect(l.data['cmi.core.session_time']).toMatch(/^\d\d:\d\d:\d\d$/); expect(l.log.filter((x) => x === 'finish')).toHaveLength(1);
  });
  it('works without an LMS (preview mode) and never throws', () => {
    const S = load(); expect(S.init()).toBe(false); expect(S.connected()).toBe(false);
    S.suspend('x'); expect(S.suspend()).toBe('x'); S.location('a'); expect(S.location()).toBe('a');
    expect(S.score(0, 0, 80)).toEqual({ pct: 0, passed: false }); expect(() => S.finish()).not.toThrow();
  });
  it('survives an LMS whose calls throw', () => {
    const S = load({ LMSInitialize: () => 'true', LMSGetValue: () => { throw new Error('x'); }, LMSSetValue: () => { throw new Error('x'); }, LMSCommit: () => { throw new Error('x'); }, LMSFinish: () => { throw new Error('x'); } });
    expect(() => { S.init(); S.score(1, 2, 80); S.location('a'); S.finish(); }).not.toThrow();
  });
});

describe('course 1: branching scenario content', () => {
  const c = JSON.parse(readFileSync(join(COURSES_DIR, '01-branching-scenario', 'content.json'), 'utf8'));
  it('has 5 decisions, 3 choices each, points 0 to 2 and one best choice', () => {
    expect(c.stages).toHaveLength(5);
    for (const s of c.stages) {
      expect(s.choices).toHaveLength(3);
      expect(s.choices.map((x: { points: number }) => x.points).sort()).toEqual([0, 1, 2]);
      for (const ch of s.choices) { expect(ch.text.length).toBeGreaterThan(10); expect(ch.reply.length).toBeGreaterThan(5); expect(ch.feedback.length).toBeGreaterThan(10); }
      const says = s.says; expect(says.any || (says.high && says.mid && says.low)).toBeTruthy();
    }
  });
  it('pass mark 80 and a perfect run is possible; the best choice is not always in the same place', () => {
    expect(c.passMark).toBe(80);
    const pos = c.stages.map((s: { choices: { points: number }[] }) => s.choices.findIndex((x) => x.points === 2));
    expect(new Set(pos).size).toBeGreaterThan(1);
  });
  it('has endings for every trust band and a start trust inside the bands', () => {
    for (const k of ['high', 'mid', 'low']) expect(c.endings[k].title).toBeTruthy();
    expect(c.startTrust).toBeGreaterThanOrEqual(c.bands.midFrom); expect(c.startTrust).toBeLessThan(c.bands.highFrom);
  });
  it('uses no company-specific figures or trademarks', () => { expect(JSON.stringify(c)).not.toMatch(/£|\$|\d+ ?%|Jaguar|Land Rover|Range Rover|Defender|JLR/i); });
});
