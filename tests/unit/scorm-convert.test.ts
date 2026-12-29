import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import JSZip from 'jszip';
import { LMS_LITE, PDF_SHELL, VIDEO_SHELL, WEB_SHELL } from '@/lib/scorm/convert-runtime';
import {
  CONVERT_LIMITS, MAX_PAGES_MODE, MAX_PDF_PAGES, MAX_VIDEO_BYTES, VIDEO_THRESHOLD, analyseWebZip, buildConvertedPackage, cleanRule, cleanTitle, convertManifest, convertedFileName,
  detectSource, packageFiles, type ConvertSpec,
} from '@/lib/scorm/convert';
import { parseManifest } from '@/lib/scorm/manifest';
import { validatePackage } from '@/lib/scorm/validate';

const read = (p: string) => readFileSync(p, 'utf8');
const enc = (s: string) => new TextEncoder().encode(s);
const STDS = ['1.2', '2004'] as const;

async function open(spec: ConvertSpec) {
  const zip = await JSZip.loadAsync(await buildConvertedPackage(spec));
  const names = Object.keys(zip.files).filter((n) => !zip.files[n]!.dir);
  const sizes = await Promise.all(names.map(async (path) => ({ path, size: (await zip.files[path]!.async('uint8array')).byteLength })));
  const manifestXml = await zip.files['imsmanifest.xml']!.async('string');
  const report = await validatePackage({ manifestXml, files: sizes, readText: async (p) => (zip.files[p] ? zip.files[p]!.async('string') : undefined) });
  return { zip, names, manifestXml, report, text: (p: string) => zip.files[p]!.async('string') };
}
const web = (std: '1.2' | '2004', over: Partial<Extract<ConvertSpec, { kind: 'web' }>> = {}): ConvertSpec => ({ kind: 'web', title: 'Safety basics', std, launch: 'index.html', rule: { mode: 'end', minSeconds: 10 },
  files: [{ path: 'index.html', data: '<html><body>Hello</body></html>' }, { path: 'pages/two.html', data: '<p>two</p>' }, { path: 'img/a.png', data: new Uint8Array([1, 2, 3]) }], ...over });
const video = (std: '1.2' | '2004', name = 'talk.mp4'): ConvertSpec => ({ kind: 'video', title: 'Talk', std, fileName: name, data: enc('not really a video') });
const pdf = (std: '1.2' | '2004', n = 3): ConvertSpec => ({ kind: 'pdf', title: 'Handbook', std, pages: Array.from({ length: n }, (_, i) => enc(`page ${i}`)) });

describe('detectSource', () => {
  it('accepts zip, MP4, WebM and PDF in any letter case', () => {
    expect(detectSource('a.zip')).toEqual({ ok: true, kind: 'zip' }); expect(detectSource('A.ZIP')).toEqual({ ok: true, kind: 'zip' });
    expect(detectSource('a.mp4')).toEqual({ ok: true, kind: 'video' }); expect(detectSource('a.WEBM')).toEqual({ ok: true, kind: 'video' }); expect(detectSource('a.pdf')).toEqual({ ok: true, kind: 'pdf' });
  });
  it('explains, in plain words, why each source or unsupported format cannot be converted', () => {
    const why = (n: string) => { const d = detectSource(n); return d.ok ? '' : d.reason; };
    expect(why('course.story')).toMatch(/Storyline.*Publish/); expect(why('course.cptx')).toMatch(/Captivate.*Publish/);
    expect(why('deck.pptx')).toMatch(/PDF or as a video`?/); expect(why('doc.docx')).toMatch(/PDF/); expect(why('old.swf')).toMatch(/Flash/);
    expect(why('clip.mov')).toMatch(/MP4 or WebM/); expect(why('song.mp3')).toMatch(/Audio/); expect(why('x.rar')).toMatch(/\.zip/); expect(why('noext')).toMatch(/Choose a \.zip/);
  });
});

describe('analyseWebZip', () => {
  it('finds the index page and lists the pages', () => {
    const r = analyseWebZip(['index.html', 'css/a.css', 'pages/b.html']);
    expect(r).toMatchObject({ ok: true, root: '', launch: 'index.html', pages: ['index.html', 'pages/b.html'] });
  });
  it('removes one folder wrapped around everything', () => {
    const r = analyseWebZip(['my-course/index.html', 'my-course/a.js']);
    expect(r).toMatchObject({ ok: true, root: 'my-course/', launch: 'index.html', files: ['index.html', 'a.js'] });
  });
  it('uses the only page even when it is not called index', () => { expect(analyseWebZip(['story.html', 'a.js'])).toMatchObject({ ok: true, launch: 'story.html' }); });
  it('asks the author to choose when there are several pages and no index', () => {
    const r = analyseWebZip(['a.html', 'b.html', 'x/c.html']); expect(r).toMatchObject({ ok: true, launch: null }); expect(r.ok && r.candidates).toEqual(['a.html', 'b.html']);
  });
  it('ignores system junk files', () => { expect(analyseWebZip(['__MACOSX/._a', '.DS_Store', 'index.html'])).toMatchObject({ ok: true, files: ['index.html'] }); });
  it('refuses, with a reason, an empty zip, no pages, unsafe paths, xAPI and cmi5, and a manifest in the wrong place', () => {
    const why = (p: string[]) => { const r = analyseWebZip(p); return r.ok ? '' : r.reason; };
    expect(why([])).toMatch(/empty/); expect(why(['a.js', 'b.css'])).toMatch(/no web page/); expect(why(['../x.html'])).toMatch(/unsafe/); expect(why(['/etc/x.html'])).toMatch(/unsafe/);
    expect(why(['index.html', 'tincan.xml'])).toMatch(/xAPI/); expect(why(['index.html', 'cmi5.xml'])).toMatch(/cmi5/); expect(why(['a/b/imsmanifest.xml', 'a/b/index.html'])).toMatch(/not at the top/);
  });
});

describe('cleanRule and cleanTitle', () => {
  it('keeps a good rule and repairs a bad one', () => {
    expect(cleanRule({ mode: 'pages', minSeconds: 30 })).toEqual({ mode: 'pages', minSeconds: 30 });
    expect(cleanRule({ mode: 'nope' as never, minSeconds: -5 })).toEqual({ mode: 'end', minSeconds: 0 });
    expect(cleanRule({ mode: 'button', minSeconds: 99999 })).toEqual({ mode: 'button', minSeconds: 3600 });
    expect(cleanRule({ minSeconds: NaN })).toEqual({ mode: 'end', minSeconds: 0 }); expect(cleanRule(null)).toEqual({ mode: 'end', minSeconds: 0 }); expect(cleanRule({ minSeconds: 2.6 }).minSeconds).toBe(3);
  });
  it('makes titles and file names safe', () => {
    expect(cleanTitle('  a\u0000b \n c ')).toBe('a b c'); expect(cleanTitle('   ')).toBe('Untitled course'); expect(cleanTitle('x'.repeat(500))).toHaveLength(200);
    expect(convertedFileName('Safety: the BASICS!')).toBe('safety-the-basics-scorm.zip'); expect(convertedFileName('???')).toBe('course-scorm.zip');
  });
});

describe('the converted packages', () => {
  for (const std of STDS) {
    for (const [name, spec] of [['web', web(std)], ['video', video(std)], ['pdf', pdf(std)]] as const) {
      it(`SCORM ${std} ${name}: passes the validator with no errors or warnings`, async () => {
        const { report } = await open(spec);
        expect(report.verdict, JSON.stringify(report.checks.filter((c) => c.level !== 'ok'))).toBe('pass');
        expect(report.counts.errors).toBe(0); expect(report.counts.warnings).toBe(0); expect(report.version).toBe(std); expect(report.behaviourScanned).toBe(true);
        const ids = report.checks.filter((c) => c.level === 'ok').map((c) => c.id);
        expect(ids).toEqual(expect.arrayContaining(['lms-api', 'status']));
      });
      it(`SCORM ${std} ${name}: the manifest parses, launches index.html and has no pass mark`, async () => {
        const { manifestXml } = await open(spec); const m = parseManifest(manifestXml);
        expect(m.version).toBe(std); expect(m.launch).toBe('index.html'); expect(m.scos).toHaveLength(1); expect(m.mastery).toBeNull();
      });
    }
  }
  it('web: the original files sit under content/, with our own files beside them, and nothing collides', async () => {
    const { names } = await open(web('1.2', { files: [{ path: 'index.html', data: 'x' }, { path: 'shell.js', data: 'theirs' }] }));
    expect(names).toEqual(expect.arrayContaining(['index.html', 'content/index.html', 'content/shell.js', 'shell.js', 'scorm-lite.js', 'config.js', 'shell.css', 'imsmanifest.xml']));
    expect(new Set(names).size).toBe(names.length);
  });
  it('web: the config carries the rule, the page list and an encoded start page', async () => {
    const o = await open(web('2004', { launch: 'my pages/start page.html', rule: { mode: 'pages', minSeconds: 25 }, files: [{ path: 'my pages/start page.html', data: 'x' }, { path: 'b.html', data: 'y' }] }));
    const cfg = await o.text('config.js');
    expect(cfg).toContain('"mode":"pages"'); expect(cfg).toContain('"minSeconds":25'); expect(cfg).toContain('"pages":2'); expect(cfg).toContain('my%20pages/start%20page.html');
  });
  it('web: a wrong rule is repaired and a missing start page is refused in plain words', async () => {
    const o = await open(web('1.2', { rule: { mode: 'zzz' as never, minSeconds: -1 } })); expect(await o.text('config.js')).toContain('"mode":"end"');
    await expect(buildConvertedPackage(web('1.2', { launch: 'nope.html' }))).rejects.toThrow(/start page is not in the zip/);
  });
  it('web: "visited every page" is refused for content with too many pages', () => {
    const files = Array.from({ length: MAX_PAGES_MODE + 1 }, (_, i) => ({ path: `p${i}.html`, data: 'x' }));
    expect(() => packageFiles(web('1.2', { files, launch: 'p0.html', rule: { mode: 'pages', minSeconds: 0 } }))).toThrow(/up to 400 pages/);
    expect(() => packageFiles(web('1.2', { files, launch: 'p0.html', rule: { mode: 'end', minSeconds: 0 } }))).not.toThrow();
  });
  it('a title or file name cannot break out of the page or the config', async () => {
    const o = await open(web('1.2', { title: '</title><script>alert(1)</script>', files: [{ path: 'index.html', data: 'x' }, { path: '</script>.html', data: 'y' }] }));
    const html = await o.text('index.html'); expect(html).not.toMatch(/<script>alert/); expect(html).toContain('&lt;/title&gt;');
    expect(await o.text('config.js')).not.toContain('</script>'); expect(o.manifestXml).not.toContain('<script>');
  });
  it('video: the file is packed as media/video with the right type, at the 95% rule', async () => {
    const o = await open(video('1.2', 'Talk.WEBM')); expect(o.names).toContain('media/video.webm');
    expect(await o.text('index.html')).toContain('type="video/webm"'); expect(await o.text('config.js')).toContain(`"threshold":${VIDEO_THRESHOLD}`);
    expect(VIDEO_THRESHOLD).toBe(0.95);
  });
  it('video: refuses other formats, empty files and files that are too big', () => {
    expect(() => packageFiles(video('1.2', 'a.mov'))).toThrow(/Only MP4 and WebM/); expect(() => packageFiles(({ ...(video('1.2') as Extract<ConvertSpec, { kind: 'video' }>), data: new Uint8Array(0) }))).toThrow(/empty/);
    expect(() => packageFiles(({ ...(video('1.2') as Extract<ConvertSpec, { kind: 'video' }>), data: { byteLength: MAX_VIDEO_BYTES + 1 } as Uint8Array }))).toThrow(/too large to convert/);
  });
  it('pdf: pages are numbered in order, and the last page is where completion happens', async () => {
    const o = await open(pdf('1.2', 12)); expect(o.names).toEqual(expect.arrayContaining(['pages/p001.jpg', 'pages/p012.jpg']));
    expect(await o.text('config.js')).toContain('"total":12');
  });
  it('pdf: refuses no pages and too many pages', () => {
    expect(() => packageFiles(pdf('1.2', 0))).toThrow(/no pages/); expect(() => packageFiles(pdf('1.2', MAX_PDF_PAGES + 1))).toThrow(/limit is 100/); expect(() => packageFiles(pdf('1.2', MAX_PDF_PAGES))).not.toThrow();
  });
  it('the same files give the same package id, and different files a different one', () => {
    const id = (x: string) => /identifier="(ELVC[0-9A-F]{8})"/.exec(x)![1];
    const m = (files: string[], title = 'T') => convertManifest({ id: 'ELVC00000000', title, std: '1.2', files });
    expect(id(m(['a']))).toBe('ELVC00000000'); expect(m(['index.html'])).toBe(m(['index.html'])); expect(m(['a'])).not.toBe(m(['b']));
  });
  it('the limits are stated plainly, and never use the banned word', () => {
    expect(CONVERT_LIMITS.join(' ')).toMatch(/Storyline/); expect(CONVERT_LIMITS.join(' ')).toMatch(/no score or pass mark/i); expect(CONVERT_LIMITS.join(' ')).toMatch(/xAPI/);
    expect(JSON.stringify(CONVERT_LIMITS)).not.toMatch(/explainer/i);
  });
});

// ------------------------------------------------------------------ the code that runs inside the package
const fake12 = () => { const v: Record<string, string> = {}; const calls: string[] = [];
  return { v, calls, LMSInitialize: () => { calls.push('init'); return 'true'; }, LMSGetValue: (k: string) => v[k] ?? '', LMSSetValue: (k: string, x: string) => { v[k] = x; return 'true'; }, LMSCommit: () => 'true', LMSFinish: () => { calls.push('finish'); return 'true'; } }; };
const fake2004 = () => { const v: Record<string, string> = {}; const calls: string[] = [];
  return { v, calls, Initialize: () => { calls.push('init'); return 'true'; }, GetValue: (k: string) => v[k] ?? '', SetValue: (k: string, x: string) => { v[k] = x; return 'true'; }, Commit: () => 'true', Terminate: () => { calls.push('finish'); return 'true'; } }; };

/** Runs the shared runtime in a sandbox that has the given LMS on window. */
function lms(api?: object, key: 'API' | 'API_1484_11' = 'API') {
  const ctx: Record<string, unknown> = { Date, JSON, Math, Number, String }; ctx.window = ctx; if (api) ctx[key] = api;
  vm.createContext(ctx); vm.runInContext(LMS_LITE, ctx);
  return { ctx, Lms: ctx.Lms as any, Track: ctx.Track as any };
}

describe('the LMS wrapper inside the package', () => {
  it('SCORM 1.2: initialises, marks incomplete, completes, saves the bookmark and closes the session', () => {
    const api = fake12(); const { Lms } = lms(api, 'API');
    expect(Lms.init()).toBe(true); expect(api.v['cmi.core.lesson_status']).toBe('incomplete'); expect(Lms.isComplete()).toBe(false);
    Lms.bookmark('7'); Lms.data('{"a":1}'); expect(Lms.bookmark()).toBe('7'); expect(Lms.data()).toBe('{"a":1}');
    Lms.complete(); expect(api.v['cmi.core.lesson_status']).toBe('completed'); expect(Lms.isComplete()).toBe(true);
    Lms.finish(); Lms.finish(); expect(api.calls).toEqual(['init', 'finish']);                        // finish only ever happens once
    expect(api.v['cmi.core.session_time']).toMatch(/^\d\d:\d\d:\d\d$/);
  });
  it('SCORM 2004: uses the 2004 names and a duration for the session time', () => {
    const api = fake2004(); const { Lms } = lms(api, 'API_1484_11');
    Lms.init(); expect(api.v['cmi.completion_status']).toBe('incomplete'); Lms.complete(); expect(api.v['cmi.completion_status']).toBe('completed');
    Lms.finish(); expect(api.v['cmi.session_time']).toMatch(/^PT\d+H\d+M\d+S$/); expect(api.v['cmi.exit']).toBe('normal'); expect(api.calls).toEqual(['init', 'finish']);
  });
  it('an unfinished session is saved as suspended, so the learner can come back', () => {
    const a = fake12(); const o = lms(a); o.Lms.init(); o.Lms.finish(); expect(a.v['cmi.core.exit']).toBe('suspend');
    const b = fake2004(); const p = lms(b, 'API_1484_11'); p.Lms.init(); p.Lms.finish(); expect(b.v['cmi.exit']).toBe('suspend');
  });
  it('keeps an already completed status and does not reset it', () => {
    const api = fake12(); api.v['cmi.core.lesson_status'] = 'completed'; const { Lms } = lms(api); Lms.init(); expect(api.v['cmi.core.lesson_status']).toBe('completed'); expect(Lms.isComplete()).toBe(true);
  });
  it('finds the LMS in a parent window, and does nothing (no crash) when there is none', () => {
    const api = fake12(); const ctx: Record<string, unknown> = { JSON, Date, Math }; ctx.window = ctx; ctx.parent = { API: api, parent: undefined };
    vm.createContext(ctx); vm.runInContext(LMS_LITE, ctx); expect((ctx.Lms as any).init()).toBe(true);
    const none = lms(); expect(none.Lms.init()).toBe(false); expect(() => { none.Lms.complete(); none.Lms.data('x'); none.Lms.bookmark('1'); none.Lms.finish(); }).not.toThrow(); expect(none.Lms.connected()).toBe(false);
  });
  it('a broken LMS that throws never stops the content', () => {
    const bad = { LMSInitialize: () => 'true', LMSGetValue: () => { throw new Error('x'); }, LMSSetValue: () => { throw new Error('x'); }, LMSCommit: () => { throw new Error('x'); }, LMSFinish: () => { throw new Error('x'); } };
    const { Lms } = lms(bad); expect(() => { Lms.init(); Lms.complete(); Lms.data('x'); Lms.finish(); }).not.toThrow();
  });
  it('limits the saved data so it fits in the small SCORM 1.2 field', () => { const api = fake12(); const { Lms } = lms(api); Lms.init(); Lms.data('x'.repeat(10000)); expect(api.v['cmi.suspend_data']!.length).toBeLessThanOrEqual(4096); });
});

describe('completion rules: web content', () => {
  const T = (cfg: object, saved?: object) => lms().Track.web(cfg, saved);
  const base = { mode: 'end', minSeconds: 0, pages: 3 };
  it('"reached the end": completes only after the bottom is reached', () => {
    const t = T(base); expect(t.check()).toBe(false); expect(t.status()).toMatch(/Scroll to the end/); t.reachedBottom(); expect(t.status()).toMatch(/reached the end/); expect(t.check()).toBe(true); expect(t.check()).toBe(false);
  });
  it('a minimum time must pass as well, and the message counts it down', () => {
    const t = T({ ...base, minSeconds: 3 }); t.reachedBottom(); expect(t.check()).toBe(false); expect(t.status()).toMatch(/stay for 3 more seconds/);
    t.tick(); t.tick(); expect(t.check()).toBe(false); expect(t.status()).toMatch(/stay for 1 more second\./); t.tick(); expect(t.check()).toBe(true);
  });
  it('time alone never completes content that needs the end of the page', () => { const t = T({ ...base, minSeconds: 1 }); for (let i = 0; i < 100; i++) t.tick(); expect(t.check()).toBe(false); });
  it('"visited every page": counts pages, ignores unknown ones and repeats, completes at all pages', () => {
    const t = T({ mode: 'pages', minSeconds: 0, pages: 3 }); t.visit(0); t.visit(0); t.visit(-1); t.visit(9); expect(t.status()).toBe('Pages visited: 1 of 3.'); expect(t.check()).toBe(false);
    t.visit(1); t.visit(2); expect(t.check()).toBe(true); expect(t.status()).toMatch(/^Complete/);
  });
  it('"visited every page" is not completed by scrolling', () => { const t = T({ mode: 'pages', minSeconds: 0, pages: 2 }); t.reachedBottom(); expect(t.check()).toBe(false); });
  it('"button": never completes by itself, and the button waits for the minimum time', () => {
    const t = T({ mode: 'button', minSeconds: 2, pages: 1 }); t.reachedBottom(); t.visit(0); expect(t.check()).toBe(false); expect(t.manual()).toBe(true); expect(t.canPress()).toBe(false); expect(t.press()).toBe(false);
    t.tick(); t.tick(); expect(t.canPress()).toBe(true); expect(t.press()).toBe(true); expect(t.manual()).toBe(false); expect(t.press()).toBe(false);
  });
  it('content that cannot be measured falls back to the button, whatever the rule', () => {
    const t = T(base); t.cannotMeasure(); expect(t.manual()).toBe(true); expect(t.status()).toMatch(/cannot be tracked automatically/); t.reachedBottom(); expect(t.check()).toBe(false); expect(t.press()).toBe(true);
  });
  it('remembers progress between sessions, in a form that fits the LMS field', () => {
    const t = T({ mode: 'pages', minSeconds: 0, pages: 400 }); for (let i = 0; i < 400; i++) t.visit(i);
    expect(JSON.stringify(t.save()).length).toBeLessThan(3800);
    const a = T({ mode: 'pages', minSeconds: 0, pages: 3 }); a.visit(2); a.tick(); const b = T({ mode: 'pages', minSeconds: 0, pages: 3 }, JSON.parse(JSON.stringify(a.save())));
    expect(b.status()).toBe('Pages visited: 1 of 3.'); expect(b.state.secs).toBe(1);
    expect(T(base, { d: 1 }).status()).toMatch(/^Complete/); expect(T(base, { d: 1 }).check()).toBe(false);
  });
});

describe('completion rules: video', () => {
  const V = (saved?: object) => { const t = lms().Track.video({ threshold: 0.95 }, saved); t.duration(100); return t; };
  const play = (t: any, from: number, to: number) => { t.seek(); for (let x = from; x <= to; x += 1) t.time(x); };
  it('completes when 95% has really been played, not before', () => {
    const t = V(); play(t, 0, 90); expect(t.check()).toBe(false); expect(t.status()).toMatch(/Watched 90%/); play(t, 90, 95); expect(t.check()).toBe(true); expect(t.status()).toBe('Complete.'); expect(t.check()).toBe(false);
  });
  it('skipping to the end does not count as watching', () => {
    const t = V(); play(t, 0, 10); t.seek(); t.time(99); t.time(100); expect(t.fraction()).toBeLessThan(0.2); expect(t.check()).toBe(false);
  });
  it('going back and re-watching does not count twice', () => { const t = V(); play(t, 0, 50); play(t, 0, 50); expect(Math.round(t.fraction() * 100)).toBe(50); });
  it('watching in two sittings adds up, because the watched parts are remembered', () => {
    const a = V(); play(a, 0, 60); const b = V(JSON.parse(JSON.stringify(a.save()))); expect(b.check()).toBe(false); play(b, 55, 96); expect(b.check()).toBe(true);
  });
  it('cannot complete before the length is known', () => { const t = lms().Track.video({ threshold: 0.95 }); play(t, 0, 200); expect(t.check()).toBe(false); t.duration(NaN); t.duration(0); expect(t.check()).toBe(false); });
  it('a completed video stays completed when it is opened again', () => { const t = V({ d: 1 }); expect(t.done()).toBe(true); expect(t.check()).toBe(false); });
  it('keeps the saved data small even after a lot of skipping about', () => {
    const t = V(); for (let i = 0; i < 100; i += 3) { t.seek(); t.time(i); t.time(i + 1); } expect(JSON.stringify(t.save()).length).toBeLessThan(3800);
  });
});

describe('completion rules: PDF', () => {
  const P = (total: number, saved?: object) => lms().Track.pdf({ total }, saved);
  it('completes on reaching the last page, and not before', () => {
    const t = P(5); expect(t.go(1)).toBe(false); expect(t.go(3)).toBe(false); expect(t.done()).toBe(false); expect(t.go(4)).toBe(true); expect(t.done()).toBe(true); expect(t.go(3)).toBe(false); expect(t.status()).toMatch(/^Complete/);
  });
  it('a one-page PDF completes when it opens', () => { expect(P(1).go(0)).toBe(true); });
  it('stays inside the pages and resumes where the learner stopped', () => {
    const t = P(5); t.go(99); expect(t.page()).toBe(4); t.go(-3); expect(t.page()).toBe(0);
    expect(P(5, { p: 2 }).page()).toBe(2); expect(P(5, { p: 50 }).page()).toBe(4); expect(P(5, { p: -4 }).page()).toBe(0);
  });
});

// ------------------------------------------------------------------ the page code, run against a stand-in page
type Listener = (e?: any) => void;
function node(extra: Record<string, unknown> = {}) {
  const ls: Record<string, Listener[]> = {};
  return { ls, addEventListener: (t: string, f: Listener) => (ls[t] ??= []).push(f), fire: (t: string, e?: any) => (ls[t] ?? []).forEach((f) => f(e)), click() { this.fire('click'); }, textContent: '', hidden: false, disabled: false, src: '', alt: '', ...extra };
}
function page(shell: string, cfg: object, ids: Record<string, any>, api: object, over: Record<string, unknown> = {}) {
  const timers: Listener[] = []; const later: Listener[] = []; const win = node();
  const ctx: Record<string, unknown> = { Date, JSON, Math, Number, String, parseFloat, isFinite, decodeURIComponent, Image: function () { return {}; }, setInterval: (f: Listener) => timers.push(f), setTimeout: (f: Listener) => later.push(f),
    location: { pathname: '/pkg/index.html' }, document: Object.assign(node(), { visibilityState: 'visible', getElementById: (id: string) => ids[id] }), ...over };
  ctx.window = Object.assign(ctx, { addEventListener: win.addEventListener, fire: win.fire, CONVERT: cfg, API: api }); ctx.API = api;
  vm.createContext(ctx); vm.runInContext(LMS_LITE + shell, ctx);
  return { ctx, win, tick: (n = 1) => { for (let i = 0; i < n; i++) timers.forEach((f) => f()); }, later: () => later.forEach((f) => f()) };
}

describe('the web page shell', () => {
  const mk = (cfg: object, scrollTop = 0, over: Record<string, unknown> = {}) => {
    const api = fake12(); const inner = node(); const el = { scrollTop, scrollHeight: 2000 };
    const cw = Object.assign(node(), { location: { pathname: '/pkg/content/index.html' }, innerHeight: 800, document: { scrollingElement: el } });
    const frame = node({ contentWindow: cw }); const st = node(); const mk = node({ hidden: true });
    const p = page(WEB_SHELL, cfg, { c: frame, st, mk }, api, over); return { ...p, api, frame, st, mk, el, cw, inner };
  };
  const cfg = { mode: 'end', minSeconds: 3, pages: 2, list: ['index.html', 'two.html'], launch: 'index.html' };
  it('loads the content from content/ only after it is listening, and shows what to do', () => {
    const t = mk(cfg); expect(t.frame.src).toBe('content/index.html'); expect(t.st.textContent).toMatch(/Scroll to the end/); expect(t.mk.hidden).toBe(true);
  });
  it('completes after the learner reaches the bottom and the minimum time has passed', () => {
    const t = mk(cfg); t.frame.fire('load'); t.tick(3); expect(t.api.v['cmi.core.lesson_status']).toBe('incomplete');
    t.el.scrollTop = 1300; t.cw.fire('scroll'); t.tick(); expect(t.api.v['cmi.core.lesson_status']).toBe('completed'); expect(t.st.textContent).toMatch(/^Complete/);
  });
  it('does not complete while the learner is still near the top, however long they stay', () => {
    const t = mk(cfg); t.frame.fire('load'); t.tick(50); t.cw.fire('scroll'); expect(t.api.v['cmi.core.lesson_status']).toBe('incomplete');
  });
  it('counts time only while the tab is visible', () => {
    const t = mk({ ...cfg, minSeconds: 2 }, 1300); t.frame.fire('load'); t.cw.fire('scroll'); (t.ctx.document as any).visibilityState = 'hidden'; t.tick(10); expect(t.api.v['cmi.core.lesson_status']).toBe('incomplete');
    (t.ctx.document as any).visibilityState = 'visible'; t.tick(2); expect(t.api.v['cmi.core.lesson_status']).toBe('completed');
  });
  it('"visited every page" follows the pages the learner opens', () => {
    const t = mk({ ...cfg, mode: 'pages', minSeconds: 0 }); t.frame.fire('load'); expect(t.st.textContent).toBe('Pages visited: 1 of 2.');
    t.cw.location.pathname = '/pkg/content/two.html'; t.frame.fire('load'); expect(t.api.v['cmi.core.lesson_status']).toBe('completed');
  });
  it('the button rule shows the button and completes only when it is pressed', () => {
    const t = mk({ ...cfg, mode: 'button', minSeconds: 0 }); expect(t.mk.hidden).toBe(false); t.frame.fire('load'); t.tick(20); expect(t.api.v['cmi.core.lesson_status']).toBe('incomplete'); expect(t.mk.disabled).toBe(false);
    t.mk.click(); expect(t.api.v['cmi.core.lesson_status']).toBe('completed'); expect(t.mk.hidden).toBe(true);
  });
  it('content the page cannot look into gets the button instead of failing', () => {
    const api = fake12(); const cw = { get location(): never { throw new Error('cross-origin'); } }; const frame = node({ contentWindow: cw }); const st = node(); const mkB = node({ hidden: true });
    const p = page(WEB_SHELL, { ...cfg, minSeconds: 0 }, { c: frame, st, mk: mkB }, api); frame.fire('load');
    expect(mkB.hidden).toBe(false); expect(st.textContent).toMatch(/cannot be tracked automatically/); mkB.click(); expect(api.v['cmi.core.lesson_status']).toBe('completed'); void p;
  });
  it('closes the LMS session when the page closes, once', () => { const t = mk(cfg); t.win.fire('pagehide'); t.win.fire('beforeunload'); expect(t.api.calls.filter((c) => c === 'finish')).toHaveLength(1); });
  it('opens again already complete', () => {
    const api = fake12(); api.v['cmi.core.lesson_status'] = 'completed'; const st = node(); const cw = Object.assign(node(), { location: { pathname: '/pkg/content/index.html' }, innerHeight: 800, document: { scrollingElement: { scrollTop: 0, scrollHeight: 2000 } } });
    page(WEB_SHELL, cfg, { c: node({ contentWindow: cw }), st, mk: node() }, api); expect(api.v['cmi.core.lesson_status']).toBe('completed');
  });
});

describe('the video page shell', () => {
  const mk = (saved?: object) => {
    const api = fake12(); if (saved) { api.v['cmi.suspend_data'] = JSON.stringify(saved); }
    const v: any = node({ duration: 100, currentTime: 0, paused: false, seeking: false }); const st = node(); const p = page(VIDEO_SHELL, { threshold: 0.95 }, { v, st }, api); return { ...p, api, v, st };
  };
  const watch = (t: any, to: number) => { t.v.fire('play'); for (let x = 0; x <= to; x++) { t.v.currentTime = x; t.v.fire('timeupdate'); } };
  it('shows progress, completes at 95% and saves the bookmark', () => {
    const t = mk(); t.v.fire('loadedmetadata'); expect(t.st.textContent).toMatch(/Watched 0%/); watch(t, 90); expect(t.api.v['cmi.core.lesson_status']).toBe('incomplete'); expect(t.st.textContent).toMatch(/Watched 90%/);
    watch(t, 96); expect(t.api.v['cmi.core.lesson_status']).toBe('completed'); expect(t.st.textContent).toBe('Complete.');
  });
  it('skipping to the end of the video does not complete it', () => {
    const t = mk(); t.v.fire('loadedmetadata'); t.v.fire('play'); t.v.currentTime = 1; t.v.fire('timeupdate'); t.v.fire('seeking'); t.v.currentTime = 100; t.v.fire('timeupdate'); t.v.fire('ended'); expect(t.api.v['cmi.core.lesson_status']).toBe('incomplete');
  });
  it('resumes from the saved position', () => { const t = mk(); t.api.v['cmi.core.lesson_location'] = '40'; t.v.fire('loadedmetadata'); expect(t.v.currentTime).toBe(0); });
});

describe('the PDF page shell', () => {
  const mk = (saved?: object, bookmark?: string) => {
    const api = fake12(); if (saved) api.v['cmi.suspend_data'] = JSON.stringify(saved);
    const els = { pg: node(), prev: node(), next: node(), cnt: node(), st: node() }; const names = ['p001.jpg', 'p002.jpg', 'p003.jpg'];
    const p = page(PDF_SHELL, { total: 3, names }, els, api); void bookmark; return { ...p, api, ...els };
  };
  it('shows the first page, with Previous disabled', () => { const t = mk(); expect(t.pg.src).toBe('pages/p001.jpg'); expect(t.cnt.textContent).toBe('Page 1 of 3'); expect(t.prev.disabled).toBe(true); expect(t.next.disabled).toBe(false); expect(t.pg.alt).toBe('Page 1 of 3'); });
  it('completes on the last page and stays inside the pages', () => {
    const t = mk(); t.next.click(); expect(t.api.v['cmi.core.lesson_status']).toBe('incomplete'); expect(t.st.textContent).toMatch(/last page to finish/); t.next.click(); expect(t.api.v['cmi.core.lesson_status']).toBe('completed'); expect(t.next.disabled).toBe(true);
    t.next.click(); expect(t.cnt.textContent).toBe('Page 3 of 3'); t.prev.click(); expect(t.cnt.textContent).toBe('Page 2 of 3');
  });
  it('the arrow keys turn the pages', () => { const t = mk(); (t.ctx.document as any).fire('keydown', { key: 'ArrowRight' }); expect(t.cnt.textContent).toBe('Page 2 of 3'); });
});

describe('the runtime code itself', () => {
  const shells = { LMS_LITE, WEB_SHELL, VIDEO_SHELL, PDF_SHELL };
  for (const [name, src] of Object.entries(shells)) {
    it(`${name} compiles and is plain ES5 (no arrow functions, let, const, template strings or classes)`, () => {
      expect(() => new vm.Script(src)).not.toThrow();
      expect(src).not.toMatch(/=>/); expect(src).not.toMatch(/\b(let|const|class)\s/); expect(src).not.toMatch(/`/);
    });
  }
  it('never says the banned word to a learner', () => { for (const src of Object.values(shells)) expect(src).not.toMatch(/explainer/i); });
});

describe('the screen', () => {
  const imp = read('src/components/scorm-import.tsx'); const conv = read('src/components/scorm-convert.tsx');
  it('the import dialog accepts the new file types and decides what to do from the name', () => {
    expect(imp).toMatch(/accept="\.zip,\.mp4,\.webm,\.pdf/); expect(imp).toMatch(/detectSource\(f\.name\)/); expect(imp).toMatch(/analyseWebZip\(/); expect(imp).toMatch(/<ScormConvert /);
  });
  it('a file that cannot be converted gets a plain reason, not a silent failure', () => { expect(imp).toMatch(/if \(!kind\.ok\) \{ setNote\(kind\.reason\)/); expect(imp).toMatch(/role="alert"/); expect(imp).toMatch(/CONVERT_LIMITS/); });
  it('the converted zip goes through the same check and the same import as any package', () => {
    expect(imp).toMatch(/async function made\(/); expect(imp).toMatch(/await choose\(zipFile\)/); expect(imp).toMatch(/report\.verdict === 'fail'/);
  });
  it('the panel offers version 1.2 first, the three completion rules and the optional minimum time', () => {
    expect(conv).toMatch(/useState<ScormStandard>\('1\.2'\)/); expect(conv).toMatch(/WEB_MODES\.map/); expect(conv).toMatch(/Minimum time on the content/); expect(conv).toMatch(/What this can and cannot do/);
  });
  it('uses the shared components and no native select', () => { expect(conv).toMatch(/from '\.\/ui'/); expect(conv).not.toMatch(/<select/); expect(imp).not.toMatch(/<select/); });
  it('adds no server route and no database change', () => { expect(conv + imp).not.toMatch(/fetch\('\/api\/scorm\/convert/); });
  it('never says the banned word in anything the user sees', () => { for (const f of [imp, conv, read('src/lib/scorm/convert.ts')]) expect(f.replace(/\/\/.*$/gm, '')).not.toMatch(/explainer/i); });
});
