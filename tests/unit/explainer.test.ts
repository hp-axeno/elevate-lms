/** The animated explainer: definition rules, timeline, tracking, SCORM 1.2 / 2004 data elements, package and layout.
 *  The player code under test is the exact script that ships in the package (RUNTIME_JS), executed in a sandbox. */
import vm from 'node:vm';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { DPS_EXPLAINER } from '../../scripts/explainer-dps';
import { RUNTIME_JS } from '@/lib/explainer/runtime';
import { ExplainerSchema, COMPLETE_AT, lineDuration, parseSuspend, sceneDuration, totalDuration, totalSeconds, watchedProgress, wordCount, type ExplainerDef } from '@/lib/explainer/types';
import { auditLayout, renderDefinition, renderScene } from '@/lib/explainer/visuals';
import { buildExplainerPackage, buildHtml, buildManifest, buildVtt } from '@/lib/explainer/package';
import { parseManifest } from '@/lib/scorm/manifest';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ctx: any = vm.createContext({}); vm.runInContext(RUNTIME_JS, ctx); const Core: any = ctx.ExplainerCore;
const def = DPS_EXPLAINER;
function lms(std: '2004' | '1.2', initial: Record<string, string> = {}) {
  const store: Record<string, string> = { ...initial }; const log: string[] = [];
  const api: any = std === '2004'
    ? { Initialize: () => (log.push('Initialize'), 'true'), Terminate: () => (log.push('Terminate'), 'true'), GetValue: (k: string) => store[k] ?? '', SetValue: (k: string, v: string) => (store[k] = v, log.push(`Set ${k}=${v}`), 'true'), Commit: () => (log.push('Commit'), 'true') }
    : { LMSInitialize: () => (log.push('Initialize'), 'true'), LMSFinish: () => (log.push('Terminate'), 'true'), LMSGetValue: (k: string) => store[k] ?? '', LMSSetValue: (k: string, v: string) => (store[k] = v, log.push(`Set ${k}=${v}`), 'true'), LMSCommit: () => (log.push('Commit'), 'true') };
  return { api, store, log, win: { [std === '2004' ? 'API_1484_11' : 'API']: api, parent: null } };
}
function session(std: '2004' | '1.2', initial: Record<string, string> = {}) {
  const l = lms(std, initial); const scorm = new Core.ScormClient(l.win, std); expect(scorm.init()).toBe(true);
  const st = scorm.read(); const c = new Core.Controller(def, { scorm, flags: Core.parseSuspend(st.suspend), alreadyCompleted: st.status === 'completed' });
  if (st.location) c.resume(st.location); const syncs: string[] = []; c.on('sync', (r: string) => syncs.push(r)); return { ...l, scorm, c, syncs };
}
const run = (c: any, seconds: number, dt = 0.05) => { for (let i = 0; i < Math.round(seconds / dt); i++) c.tick(dt); };

describe('explainer definition (content rules)', () => {
  it('is valid: 6 to 8 scenes, 2 to 4 caption lines each', () => { expect(ExplainerSchema.safeParse(def).success).toBe(true); expect(def.scenes.length).toBe(7); for (const s of def.scenes) expect(s.captions.length >= 2 && s.captions.length <= 4).toBe(true); });
  it('every caption line is one idea of 8 to 25 words', () => { for (const s of def.scenes) for (const c of s.captions) { const n = wordCount(c); expect(n >= 8 && n <= 25).toBe(true); } });
  it('every scene shows its source, and a placeholder marks what the source does not say', () => { for (const s of def.scenes) expect(s.source.length > 5).toBe(true); expect(def.scenes.some((s) => /^\[.+\]$/.test(s.placeholder ?? ''))).toBe(true); });
  it('rejects a definition with too few scenes, too few captions or an over-long headline', () => {
    expect(ExplainerSchema.safeParse({ ...def, scenes: def.scenes.slice(0, 5) }).success).toBe(false);
    expect(ExplainerSchema.safeParse({ ...def, scenes: def.scenes.map((s, i) => (i ? s : { ...s, captions: [s.captions[0]] })) }).success).toBe(false);
    expect(ExplainerSchema.safeParse({ ...def, scenes: def.scenes.map((s, i) => (i ? s : { ...s, title: 'x'.repeat(40) })) }).success).toBe(false);
  });
});

describe('timeline (built from the caption text)', () => {
  it('line duration = max(2.2 s, words / 2.7 + 0.5 s); scene = sum of lines + 1 s pause', () => {
    expect(lineDuration('one two three')).toBe(2.2); const long = Array.from({ length: 27 }, () => 'w').join(' '); expect(Math.abs(lineDuration(long) - (27 / 2.7 + 0.5)) < 1e-9).toBe(true);
    const s = def.scenes[0]!; expect(Math.abs(sceneDuration(s.captions) - (s.captions.reduce((a, c) => a + lineDuration(c), 0) + 1)) < 1e-9).toBe(true);
  });
  it('runs about two to three minutes', () => { const t = totalDuration(def); expect(t >= 120 && t <= 180).toBe(true); });
  it('the player computes exactly the same timeline as the server-side rules', () => {
    const tl = Core.buildTimeline(def); expect(Math.abs(tl.total - totalDuration(def)) < 1e-9).toBe(true); expect(tl.seconds).toBe(totalSeconds(def)); expect(tl.scenes.length).toBe(7);
  });
  it('editing a caption re-times the scene', () => {
    const longer: ExplainerDef = { ...def, scenes: def.scenes.map((s, i) => (i ? s : { ...s, captions: [s.captions[0] + ' and then a few more words to make it longer', ...s.captions.slice(1)] })) };
    expect(Core.buildTimeline(longer).total > Core.buildTimeline(def).total).toBe(true);
  });
  it('element progress is derived from time (pure), eased out, and scrub-safe', () => {
    const tl = Core.buildTimeline(def); const sc = tl.scenes[1];
    expect(Core.elementP(sc, 0, 1, 0, 0.6)).toBe(0);                                           // line 1 has not started
    const start = sc.lineStarts[1]; const mid = Core.elementP(sc, start + 0.3, 1, 0, 0.6); expect(Math.abs(mid - (1 - Math.pow(1 - 0.5, 3))) < 1e-9).toBe(true);   // ease-out cubic at p = 0.5
    expect(Core.elementP(sc, start + 5, 1, 0, 0.6)).toBe(1);
    expect(Core.elementP(sc, start + 0.3, 1, 0, 0.6)).toBe(mid);                                // same time, same state, whatever came before
    expect(Core.elementP(sc, start + 1, 9, 0, 0.6) >= 0).toBe(true);                            // a line index past the end is clamped to the last line
  });
  it('locate() maps a time to scene, time in scene and caption line', () => {
    const tl = Core.buildTimeline(def); const s2 = tl.scenes[2]; const p = Core.locate(tl, s2.start + s2.lineStarts[1] + 0.1);
    expect(p.scene).toBe(2); expect(p.line).toBe(1); expect(Core.locate(tl, -5).scene).toBe(0); expect(Core.locate(tl, 99999).scene).toBe(6);
  });
});

describe('watched seconds and completion', () => {
  it('one flag per second; progress = watched / total; round-trips as {"v":1,"w":"0101…"}', () => {
    const t = new Core.Tracker(10); t.mark(0); t.mark(0.9); t.mark(3.2); t.mark(99); expect(t.count()).toBe(2); expect(t.progress()).toBe(0.2);
    const enc = t.encode(); expect(JSON.parse(enc).v).toBe(1); expect(JSON.parse(enc).w).toBe('1001000000'); expect(Core.parseSuspend(enc)).toBe('1001000000'); expect(parseSuspend(enc)).toBe('1001000000');
    expect(watchedProgress('1001000000', 10)).toBe(0.2);
  });
  it('treats unreadable suspend data as nothing watched', () => { for (const bad of ['', 'garbage', '{"v":2,"w":"1"}', '{"v":1,"w":"12"}', null]) { expect(Core.parseSuspend(bad as any)).toBe(''); expect(parseSuspend(bad as any)).toBe(''); } });
  it('only the seconds actually played count; seeking does not', () => {
    const { c } = session('2004'); c.play(); run(c, 3); c.seek(100); expect(c.tracker.count() <= 4).toBe(true); expect(c.tracker.count() >= 3).toBe(true);
  });
  it('fast-forward to the end: completion triggers at 90% watched, once', () => {
    const { c, store } = session('2004'); let completes = 0; c.on('complete', () => completes++); c.play(); run(c, c.tl.total + 2, 0.1);
    expect(completes).toBe(1); expect(c.completed).toBe(true); expect(store['cmi.completion_status']).toBe('completed'); expect(c.tracker.progress() >= COMPLETE_AT).toBe(true);
  });
  it('does not complete early', () => { const { c } = session('2004'); c.play(); run(c, c.tl.total * 0.5, 0.1); expect(c.completed).toBe(false); });
});

describe('SCORM 2004 data elements and sync rules', () => {
  it('writes location, progress measure, suspend data, ISO 8601 session time and completion status', () => {
    const { c, store } = session('2004'); c.play(); run(c, 7); const syncsSoFar = store['cmi.location'];
    expect(/^scene:1\|t:\d+$/.test(syncsSoFar)).toBe(true); expect(store['cmi.completion_status']).toBe('incomplete');
    expect(/^PT\d+H\d+M\d+S$/.test(store['cmi.session_time'])).toBe(true); expect(Number(store['cmi.progress_measure']) > 0).toBe(true);
    expect(JSON.parse(store['cmi.suspend_data']).v).toBe(1); expect(JSON.parse(store['cmi.suspend_data']).w.length).toBe(c.tl.seconds);
  });
  it('syncs every 6 seconds of playback, and on pause, seek, scene change, completion and end', () => {
    const { c, syncs } = session('2004'); c.play(); run(c, 17); expect(syncs.filter((r) => r === 'interval').length).toBe(2);
    run(c, 3); expect(syncs.includes('scene')).toBe(true); c.pause(); expect(syncs[syncs.length - 1]).toBe('pause'); c.seek(40); expect(syncs[syncs.length - 1]).toBe('seek');
    c.play(); run(c, c.tl.total, 0.1); expect(syncs.includes('end')).toBe(true); expect(syncs.includes('complete')).toBe(false);   // skipped seconds were never watched, so reaching the end is not completion
    c.seek(0); c.play(); run(c, c.tl.total + 2, 0.1); expect(syncs.includes('complete')).toBe(true);                                      // watching it through from the start is
  });
  it('exit: sets exit to suspend when incomplete, commits, then terminates', () => {
    const { c, log, store } = session('2004'); c.play(); run(c, 4); c.exit(); const tail = log.slice(-3);
    expect(tail[0]).toBe('Set cmi.exit=suspend'); expect(tail[1]).toBe('Commit'); expect(tail[2]).toBe('Terminate'); expect(store['cmi.exit']).toBe('suspend');
    c.exit(); expect(log.filter((x) => x === 'Terminate').length).toBe(1);                       // exiting twice terminates once
  });
  it('exit after completion is "normal"', () => { const { c, store } = session('2004'); c.play(); run(c, c.tl.total + 2, 0.1); c.exit(); expect(store['cmi.exit']).toBe('normal'); });
  it('resumes where the learner stopped, with the watched flags restored', () => {
    const a = session('2004'); a.c.play(); run(a.c, 30); a.c.exit();
    const b = session('2004', { 'cmi.location': a.store['cmi.location'], 'cmi.suspend_data': a.store['cmi.suspend_data'], 'cmi.completion_status': 'incomplete' });
    expect(b.c.pos().scene).toBe(a.c.pos().scene); expect(Math.abs(b.c.t - a.c.t) <= 1).toBe(true); expect(b.c.tracker.count()).toBe(a.c.tracker.count());
  });
  it('an LMS that already says completed stays completed', () => { const { c, store } = session('2004', { 'cmi.completion_status': 'completed' }); c.play(); run(c, 2); expect(store['cmi.completion_status']).toBe('completed'); });
});

describe('SCORM 1.2 data elements', () => {
  it('uses the 1.2 names, HH:MM:SS.SS session time and no progress measure', () => {
    const { c, store, log } = session('1.2'); c.play(); run(c, 7);
    expect(/^scene:1\|t:\d+$/.test(store['cmi.core.lesson_location'])).toBe(true); expect(store['cmi.core.lesson_status']).toBe('incomplete'); expect(/^\d\d:\d\d:\d\d\.\d\d$/.test(store['cmi.core.session_time'])).toBe(true);
    expect('cmi.progress_measure' in store).toBe(false); expect(JSON.parse(store['cmi.suspend_data']).v).toBe(1);
    c.exit(); expect(log.slice(-3)).toEqual(['Set cmi.core.exit=suspend', 'Commit', 'Terminate']);
  });
  it('completes with lesson_status completed', () => { const { c, store } = session('1.2'); c.play(); run(c, c.tl.total + 2, 0.1); expect(store['cmi.core.lesson_status']).toBe('completed'); });
  it('time formats', () => { expect(Core.isoDur(3725)).toBe('PT1H2M5S'); expect(Core.hms(65)).toBe('00:01:05.00'); expect(Core.locStr(2, 4.9)).toBe('scene:3|t:4'); expect(JSON.stringify(Core.parseLoc('scene:3|t:4'))).toBe('{"scene":2,"t":4}'); expect(Core.parseLoc('nope')).toBeNull(); });
});

describe('finding the LMS API', () => {
  it('searches up the parent frames; 2004 first on auto; none found means preview mode', () => {
    const l = lms('2004'); const deep = { parent: { parent: { API_1484_11: l.api, parent: null } } };
    expect(new Core.ScormClient(deep, 'auto').v).toBe('2004'); expect(new Core.ScormClient({ parent: null }, 'auto').api).toBeNull(); expect(new Core.ScormClient({ parent: null }, 'auto').init()).toBe(false);
    const both = { API: lms('1.2').api, API_1484_11: l.api, parent: null }; expect(new Core.ScormClient(both, 'auto').v).toBe('2004'); expect(new Core.ScormClient(both, '1.2').v).toBe('1.2');
  });
});

describe('scenes, captions file and package', () => {
  it('layout audit: every text line inside the safe margins, nothing overlapping or clipped', () => { expect(auditLayout(def)).toEqual([]); });
  it('the placeholder chip sits fully above the source line, with no overlap at all (journey defect D-003)', () => {
    const withChip = def.scenes.map((s, i) => [s, i] as const).filter(([s]) => s.placeholder); expect(withChip.length).toBeGreaterThan(0);
    for (const [s, i] of withChip) {
      const { boxes } = renderScene(def, i); const chip = boxes.find((b) => b.text === s.placeholder)!; const src = boxes.find((b) => b.text.startsWith('SOURCE'))!;
      expect(chip.y + chip.h).toBeLessThanOrEqual(src.y);   // tolerance 0: the chip's whole outline ends before the source line starts
    }
  });
  it('the layout audit measures the chip outline, so a chip that lands on other text is reported', () => {
    const bad = structuredClone(def); bad.scenes[5]!.placeholder = '[' + 'x'.repeat(68) + ']';   // scene 6 has text low on the slide
    expect(auditLayout(bad).some((p) => p.startsWith('scene 6:') && p.includes('overlaps'))).toBe(true);
  });
  it('the audit does catch overflow (it is not a rubber stamp)', () => {
    const bad: ExplainerDef = { ...def, scenes: def.scenes.map((s, i) => (i !== 0 ? s : { ...s, visual: { kind: 'cards', cards: [{ title: 'A very long card title that cannot fit', text: 'x '.repeat(200), line: 0 }, { title: 'B', line: 0 }] } })) as any };
    expect(auditLayout(bad).length > 0).toBe(true);
  });
  it('scenes carry the required chrome and animation attributes; text is escaped', () => {
    const { svg } = renderScene(def, 2); expect(svg.includes('viewBox="0 0 800 450"')).toBe(true); expect(svg.includes('03 / 07')).toBe(true); expect(svg.includes('SOURCE · Course scene 4')).toBe(true);
    expect(svg.includes('THE FIVE GOLDEN RULES')).toBe(true); expect(/data-l="\d" data-o="[\d.]+" data-d="[\d.]+"/.test(svg)).toBe(true); expect(/stroke-width="[34]"/.test(svg) && svg.includes('stroke-linecap="round"')).toBe(true);
    const evil: ExplainerDef = { ...def, scenes: def.scenes.map((s, i) => (i ? s : { ...s, title: '<b>&"x' })) }; const e = renderScene(evil, 0).svg; expect(e.includes('<b>')).toBe(false); expect(e.includes('&lt;B&gt;&amp;&quot;X')).toBe(true);
    const kinds = new Set(def.scenes.flatMap((_, i) => [...renderScene(def, i).svg.matchAll(/fx-(fade|pop|draw)/g)].map((m) => m[1]))); expect(kinds.has('fade') && kinds.has('pop') && kinds.has('draw')).toBe(true);
  });
  it('captions.vtt has one cue per caption line, timed like the player', () => {
    const vtt = buildVtt(def); const n = def.scenes.reduce((a, s) => a + s.captions.length, 0); expect((vtt.match(/ --> /g) ?? []).length).toBe(n); expect(vtt.startsWith('WEBVTT')).toBe(true); expect(vtt.includes('00:00:00.000 --> 00:00:06.4')).toBe(true);
  });
  it('manifest: SCORM 1.2 and 2004 each declare one SCO that launches overview.html', () => {
    for (const std of ['1.2', '2004'] as const) { const m = buildManifest(def, std, 'abc 123!'); const p = parseManifest(m); expect(p.version).toBe(std); expect(p.scos.length).toBe(1); expect(p.launch).toBe('overview.html'); expect(m.includes('identifier="OVERVIEW-abc123"')).toBe(true); expect(m.includes(std === '1.2' ? 'adlcp:scormtype="sco"' : 'adlcp:scormType="sco"')).toBe(true); expect(m.includes(std === '1.2' ? '<schemaversion>1.2<' : '<schemaversion>2004 4th Edition<')).toBe(true); }
  });
  it('package: manifest, html, js and vtt; no browser storage; the definition cannot break out of its script tag', async () => {
    const zip = await JSZip.loadAsync(await buildExplainerPackage(def, '2004', 'abc')); expect(Object.keys(zip.files).sort()).toEqual(['captions.vtt', 'imsmanifest.xml', 'overview.html', 'overview.js']);
    const js = await zip.file('overview.js')!.async('string'); const html = await zip.file('overview.html')!.async('string'); expect(js).toBe(RUNTIME_JS); expect(/localStorage|sessionStorage/.test(js + html)).toBe(false);
    const evil = buildHtml(renderDefinition({ ...def, title: 'x</script><script>alert(1)</script>' }), { standard: 'auto' }); expect(evil.includes('</script><script>alert(1)')).toBe(false);
  });
});
