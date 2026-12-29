import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { buildScormPackage } from '@/lib/scorm/package';
import { JLR_LIGHT } from '@/lib/branding';
import { validatePackage, type PackageInput } from '@/lib/scorm/validate';

const course = { id: '9b2c1b0e-1111-4c3a-9a77-000000000001', title: 'Safety basics', description: 'd', version_no: 1, pass_mark: 80,
  content: { scenes: [{ id: 's1', type: 'title' as const, title: 'Hi' }], quiz: { pass_mark: 80, shuffle: false, time_limit_sec: 60, questions: [{ id: 'q1', type: 'mcq' as const, prompt: 'Which one?', options: [{ id: 'o0', text: 'A' }, { id: 'o1', text: 'B' }], correct: ['o0'], points: 10, time_sec: 30 }] } },
  brand: { product_name: 'X', colors: JLR_LIGHT, font_heading: 'Inter', font_body: 'Inter' } };

/** Turns a zip into the input the validator expects, as the browser does after unzipping. */
async function fromZip(zip: JSZip, manifestDir = ''): Promise<PackageInput> {
  const names = Object.keys(zip.files).filter((n) => !zip.files[n]!.dir);
  const files = await Promise.all(names.map(async (n) => ({ path: n, size: (await zip.file(n)!.async('uint8array')).byteLength })));
  return { manifestXml: await zip.file(`${manifestDir}imsmanifest.xml`)!.async('string'), manifestDir, files, readText: async (p) => zip.file(p)?.async('string') };
}
const ids = (r: Awaited<ReturnType<typeof validatePackage>>, level: string) => r.checks.filter((c) => c.level === level).map((c) => c.id);

const m12 = (o: { href?: string; scormtype?: string; files?: string[]; extra?: string; id?: string } = {}) => `<?xml version="1.0"?>
<manifest identifier="${o.id ?? 'M1'}" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
<metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
<organizations default="ORG1"><organization identifier="ORG1"><title>Plain course</title><item identifier="I1" identifierref="R1"><title>Start</title></item></organization></organizations>
<resources><resource identifier="R1" type="webcontent" ${o.scormtype === '' ? '' : `adlcp:scormtype="${o.scormtype ?? 'sco'}"`} href="${o.href ?? 'index.html'}">${(o.files ?? ['index.html']).map((f) => `<file href="${f}"/>`).join('')}</resource>${o.extra ?? ''}</resources></manifest>`;
const pkg = (manifest: string, files: Record<string, string>) => { const z = new JSZip(); z.file('imsmanifest.xml', manifest); for (const [k, v] of Object.entries(files)) z.file(k, v); return z; };
const TRACKED = '<html><script>var a=window.API;a.LMSInitialize("");a.LMSSetValue("cmi.core.lesson_status","completed");a.LMSFinish("");</script></html>';

describe('our own exports pass the validator', () => {
  for (const std of ['1.2', '2004'] as const) {
    it(`SCORM ${std} package has no problems`, async () => {
      const r = await validatePackage(await fromZip(await JSZip.loadAsync(await buildScormPackage(course, std))));
      expect(ids(r, 'error')).toEqual([]); expect(r.version).toBe(std); expect(r.behaviourScanned).toBe(true); expect(r.verdict).not.toBe('fail');
    });
  }
});

describe('structure problems', () => {
  it('rejects XML that cannot be read', async () => {
    const r = await validatePackage({ manifestXml: '<manifest><a></manifest>', files: [] });
    expect(r.verdict).toBe('fail'); expect(ids(r, 'error')).toContain('xml');
  });
  it('rejects a file that is XML but not a manifest', async () => {
    const r = await validatePackage({ manifestXml: '<note>hello</note>', files: [] });
    expect(ids(r, 'error')).toContain('root');
  });
  it('finds a missing launch file and names it', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), {})));
    expect(ids(r, 'error')).toContain('missing-files'); expect(r.checks.find((c) => c.id === 'missing-files')!.detail).toContain('index.html');
  });
  it('finds a file name that differs only in capitals', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), { 'Index.html': TRACKED })));
    expect(ids(r, 'error')).toContain('file-case');
  });
  it('finds duplicate identifiers', async () => {
    const r = await validatePackage(await fromZip(pkg(m12({ id: 'R1' }), { 'index.html': TRACKED })));
    expect(ids(r, 'error')).toContain('duplicate-ids');
  });
  it('finds content that is not marked as a SCO', async () => {
    const r = await validatePackage(await fromZip(pkg(m12({ scormtype: '' }), { 'index.html': TRACKED })));
    expect(ids(r, 'error')).toContain('scormtype');
  });
  it('finds a launch file that is not a web page, and a Flash launch', async () => {
    expect(ids(await validatePackage(await fromZip(pkg(m12({ href: 'start.pdf', files: ['start.pdf'] }), { 'start.pdf': 'x' }))), 'error')).toContain('launch-type');
    expect(ids(await validatePackage(await fromZip(pkg(m12({ href: 'a.swf', files: ['a.swf'] }), { 'a.swf': 'x' }))), 'error')).toContain('flash');
  });
  it('warns when the manifest is inside a folder', async () => {
    const z = new JSZip(); z.file('course/imsmanifest.xml', m12()); z.file('course/index.html', TRACKED);
    const r = await validatePackage(await fromZip(z, 'course/'));
    expect(ids(r, 'warning')).toContain('manifest-location');
  });
  it('rejects paths that leave the package, and warns about backslashes', async () => {
    const base = await fromZip(pkg(m12(), { 'index.html': TRACKED }));
    expect(ids(await validatePackage({ ...base, files: [...base.files, { path: '../evil.js', size: 1 }] }), 'error')).toContain('unsafe-paths');
    expect(ids(await validatePackage({ ...base, files: [...base.files, { path: 'a\\b.js', size: 1 }] }), 'warning')).toContain('backslash');
  });
  it('rejects too many files and too large a package', async () => {
    const base = await fromZip(pkg(m12(), { 'index.html': TRACKED }));
    expect(ids(await validatePackage({ ...base, files: Array.from({ length: 20001 }, (_, i) => ({ path: `f${i}.js`, size: 1 })) }), 'error')).toContain('too-many-files');
    expect(ids(await validatePackage({ ...base, files: [{ path: 'index.html', size: 600 * 1024 * 1024 }] }), 'error')).toContain('too-big');
  });
});

describe('tracking (behaviour) checks', () => {
  it('passes a SCORM 1.2 package whose content tracks completion', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), { 'index.html': TRACKED })));
    expect(r.verdict).toBe('pass'); expect(ids(r, 'ok')).toContain('lms-api');
  });
  it('fails a plain web page that never talks to the LMS, and says how to fix it', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), { 'index.html': '<html><body>Hello</body></html>' })));
    expect(r.verdict).toBe('fail'); const c = r.checks.find((x) => x.id === 'no-lms-api')!;
    expect(c.level).toBe('error'); expect(c.fix).toContain('tracking');
  });
  it('fails when the manifest says 1.2 but the content only uses 2004 calls', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), { 'index.html': '<script>window.API_1484_11.SetValue("cmi.completion_status","completed")</script>' })));
    expect(ids(r, 'error')).toContain('api-mismatch');
  });
  it('warns when nothing reports completion or ends the session', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), { 'index.html': '<script>API.LMSInitialize("");</script>' })));
    expect(ids(r, 'warning')).toEqual(expect.arrayContaining(['status', 'finish'])); expect(r.verdict).toBe('warnings');
  });
  it('finds tracking calls kept in a separate script file', async () => {
    const r = await validatePackage(await fromZip(pkg(m12({ files: ['index.html', 'track.js'] }), { 'index.html': '<script src="track.js"></script>', 'track.js': TRACKED })));
    expect(ids(r, 'error')).toEqual([]);
  });
  it('warns about files loaded from the internet', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), { 'index.html': TRACKED + '<script src="https://cdn.example.com/x.js"></script>' })));
    expect(r.checks.find((c) => c.id === 'external')!.detail).toContain('cdn.example.com');
  });
  it('skips the tracking check, and says so, when files cannot be read', async () => {
    const base = await fromZip(pkg(m12(), { 'index.html': TRACKED }));
    const r = await validatePackage({ ...base, readText: undefined });
    expect(r.behaviourScanned).toBe(false); expect(ids(r, 'info')).toContain('behaviour');
  });
  it('survives a file that cannot be read', async () => {
    const base = await fromZip(pkg(m12(), { 'index.html': TRACKED }));
    const r = await validatePackage({ ...base, readText: async () => { throw new Error('boom'); } });
    expect(ids(r, 'error')).toContain('no-lms-api');
  });
});

describe('the report', () => {
  it('counts problems, warnings and passed checks, and every problem has a fix', async () => {
    const r = await validatePackage(await fromZip(pkg(m12(), { 'index.html': '<html></html>' })));
    expect(r.counts.errors).toBe(ids(r, 'error').length); expect(r.counts.passed).toBe(ids(r, 'ok').length);
    for (const c of r.checks.filter((x) => x.level === 'error')) expect(c.fix, c.id).toBeTruthy();
  });
});

describe('the import screen', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  const imp = read('src/components/scorm-import.tsx');
  it('checks the package as soon as it is chosen and shows the report', () => {
    expect(imp).toContain('validatePackage'); expect(imp).toContain('ScormCheckReport'); expect(imp).toMatch(/onChange=\{\(e\) => choose\(/);
  });
  it('does not allow Import while checking, before a report exists, or when the package fails', () => {
    expect(imp).toMatch(/disabled=\{!file \|\| busy \|\| checking \|\| !report \|\| report\.verdict === 'fail'\}/);
  });
  it('ignores a slow check when a newer file was chosen', () => { expect(imp).toMatch(/latest\.current !== f/); });
  it('handles a zip with no manifest and a file that is not a zip', () => { expect(imp).toContain('noManifestReport()'); expect(imp).toMatch(/could not be read as a zip/); });
  it('does not mention the converter before it exists, and avoids the old word in visible text', () => {
    expect(read('src/lib/scorm/validate.ts')).not.toMatch(/Convert to SCORM/);
    expect(read('src/components/scorm-check-report.tsx')).not.toMatch(/explainer/i);
  });
});

describe('the report screen', () => {
  it('shows a verdict, the problems with how to fix them, and the limits of the check', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const React = await import('react'); const { createElement } = React;
    (globalThis as { React?: unknown }).React = React;               // the test runner compiles JSX the classic way
    const { ScormCheckReport } = await import('@/components/scorm-check-report');
    const failing = await validatePackage(await fromZip(pkg(m12(), { 'index.html': '<html></html>' })));
    const html = renderToStaticMarkup(createElement(ScormCheckReport, { report: failing }));
    expect(html).toContain('Cannot be imported'); expect(html).toContain('The course never talks to the LMS'); expect(html).toContain('How to fix'); expect(html).toContain('cannot prove');
    const passing = await validatePackage(await fromZip(pkg(m12(), { 'index.html': TRACKED })));
    expect(renderToStaticMarkup(createElement(ScormCheckReport, { report: passing }))).toContain('No problems found');
  });
});
