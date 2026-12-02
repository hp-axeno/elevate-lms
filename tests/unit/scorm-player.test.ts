import { describe, expect, it } from 'vitest';
import { LmsApi, combineRollups, parseHms, parseIso, type Cmi, type Rollup } from '../../src/lib/scorm/lms-api';
import { parseManifest, joinPath, mimeFor } from '../../src/lib/scorm/manifest';
import { manifest as buildManifest } from '../../src/lib/scorm/package';

function api(version: '1.2' | '2004', extra: Partial<ConstructorParameters<typeof LmsApi>[0]> = {}) {
  const commits: { cmi: Cmi; r: Rollup; fin: boolean }[] = [];
  const a = new LmsApi({ version, learnerId: 'u1', learnerName: 'Sharma, Priya', entry: 'ab-initio', onCommit: (cmi, r, fin) => { commits.push({ cmi, r, fin }); }, ...extra });
  return { a, commits };
}

describe('SCORM 1.2 run-time API', () => {
  it('follows the initialize / get / set / commit / finish lifecycle', () => {
    const { a, commits } = api('1.2', { masteryScore: 80 });
    expect(a.LMSGetValue('cmi.core.student_id')).toBe(''); expect(a.LMSGetLastError()).toBe('301');
    expect(a.LMSInitialize('')).toBe('true');
    expect(a.LMSInitialize('')).toBe('false'); expect(a.LMSGetLastError()).toBe('101');
    expect(a.LMSGetValue('cmi.core.student_name')).toBe('Sharma, Priya');
    expect(a.LMSGetValue('cmi.core.lesson_status')).toBe('incomplete');
    expect(a.LMSGetValue('cmi.student_data.mastery_score')).toBe('80');
    expect(a.LMSGetValue('cmi.core._children')).toContain('lesson_status');
    expect(a.LMSSetValue('cmi.core.student_id', 'x')).toBe('false'); expect(a.LMSGetLastError()).toBe('403');
    expect(a.LMSSetValue('cmi.core.lesson_status', 'great')).toBe('false'); expect(a.LMSGetLastError()).toBe('405');
    expect(a.LMSSetValue('cmi.core.score.raw', '150')).toBe('false');
    expect(a.LMSSetValue('cmi.core.session_time', '00:05:30')).toBe('true');
    expect(a.LMSGetValue('cmi.core.session_time')).toBe(''); expect(a.LMSGetLastError()).toBe('404');
    expect(a.LMSSetValue('cmi.core.lesson_location', 'page-4')).toBe('true');
    expect(a.LMSSetValue('cmi.suspend_data', '{"p":4}')).toBe('true');
    expect(a.LMSSetValue('cmi.interactions.0.id', 'q1')).toBe('true');
    expect(a.LMSSetValue('cmi.interactions.0.result', 'wrong')).toBe('true');
    expect(a.LMSSetValue('cmi.interactions.0.student_response', 'b')).toBe('true');
    expect(a.LMSSetValue('cmi.interactions.5.id', 'q6')).toBe('false');
    expect(a.LMSGetValue('cmi.interactions._count')).toBe('1');
    expect(a.LMSSetValue('cmi.core.score.raw', '85')).toBe('true');
    expect(a.LMSSetValue('cmi.core.lesson_status', 'completed')).toBe('true');
    expect(a.LMSCommit('')).toBe('true');
    expect(commits.at(-1)!.r).toMatchObject({ completion: 'completed', success: 'passed', score_raw: 85, location: 'page-4' });
    expect(a.LMSFinish('')).toBe('true');
    expect(commits.at(-1)!.fin).toBe(true);
    expect(commits.at(-1)!.cmi['__total_sec']).toBe('330');
    expect(commits.at(-1)!.r.interactions).toEqual([{ id: 'q1', type: '', response: 'b', result: 'incorrect' }]);
    expect(a.LMSGetValue('cmi.core.lesson_status')).toBe('');
  });
  it('applies the mastery score: a low raw score fails even if the SCO says completed', () => {
    const { a } = api('1.2', { masteryScore: 80 });
    a.LMSInitialize(''); a.LMSSetValue('cmi.core.score.raw', '60'); a.LMSSetValue('cmi.core.lesson_status', 'completed');
    expect(a.rollup().success).toBe('failed');
  });
  it('resumes with stored data and reports entry=resume', () => {
    const { a } = api('1.2', { entry: 'resume', stored: { 'cmi.core.lesson_location': 'p7', 'cmi.suspend_data': 'abc', 'cmi.core.lesson_status': 'incomplete', '__total_sec': '3725' } });
    a.LMSInitialize('');
    expect(a.LMSGetValue('cmi.core.entry')).toBe('resume');
    expect(a.LMSGetValue('cmi.core.lesson_location')).toBe('p7');
    expect(a.LMSGetValue('cmi.core.total_time')).toBe('0001:02:05');
  });
});

describe('SCORM 2004 run-time API', () => {
  it('validates data, errors and rolls up the result', () => {
    const { a, commits } = api('2004', { masteryScore: 70 });
    expect(a.GetValue('cmi.location')).toBe(''); expect(a.GetLastError()).toBe('122');
    expect(a.Initialize('')).toBe('true');
    expect(a.GetValue('cmi.completion_status')).toBe('unknown');
    expect(a.GetValue('cmi.scaled_passing_score')).toBe('0.7');
    expect(a.GetValue('cmi.location')).toBe(''); expect(a.GetLastError()).toBe('403');
    expect(a.GetValue('cmi.nope')).toBe(''); expect(a.GetLastError()).toBe('401');
    expect(a.SetValue('cmi.score.scaled', '1.5')).toBe('false'); expect(a.GetLastError()).toBe('407');
    expect(a.SetValue('cmi.score.scaled', 'abc')).toBe('false'); expect(a.GetLastError()).toBe('406');
    expect(a.SetValue('cmi.interactions.0.result', 'correct')).toBe('false'); expect(a.GetLastError()).toBe('408');
    expect(a.SetValue('cmi.interactions.0.id', 'q1')).toBe('true');
    expect(a.SetValue('cmi.interactions.0.type', 'choice')).toBe('true');
    expect(a.SetValue('cmi.interactions.0.learner_response', 'a')).toBe('true');
    expect(a.SetValue('cmi.interactions.0.result', 'correct')).toBe('true');
    expect(a.SetValue('cmi.interactions.0.correct_responses.0.pattern', 'a')).toBe('true');
    expect(a.GetValue('cmi.interactions.0.correct_responses._count')).toBe('1');
    expect(a.GetValue('cmi.interactions.0.id')).toBe('q1');
    expect(a.SetValue('cmi.session_time', 'PT1H2M3S')).toBe('true');
    expect(a.SetValue('cmi.session_time', '1 hour')).toBe('false');
    expect(a.SetValue('cmi.score.scaled', '0.75')).toBe('true');
    expect(a.SetValue('cmi.completion_status', 'completed')).toBe('true');
    expect(a.SetValue('cmi.success_status', 'passed')).toBe('true');
    expect(a.SetValue('cmi.learner_id', 'z')).toBe('false'); expect(a.GetLastError()).toBe('404');
    expect(a.SetValue('adl.nav.request', 'continue')).toBe('true');
    let nav = ''; (a as unknown as { o: { onNavRequest: (r: string) => void } }).o.onNavRequest = (r) => { nav = r; };
    expect(a.Terminate('')).toBe('true'); expect(nav).toBe('continue');
    expect(a.Terminate('')).toBe('false'); expect(a.GetLastError()).toBe('113');
    expect(a.Commit('')).toBe('false'); expect(a.GetLastError()).toBe('143');
    const last = commits.at(-1)!;
    expect(last.r).toMatchObject({ completion: 'completed', success: 'passed', score_scaled: 0.75 });
    expect(last.cmi['__total_sec']).toBe('3723');
    expect(a.GetErrorString('404')).toMatch(/read only/);
  });
  it('combines several SCOs into one result', () => {
    const base = { score_raw: null, score_min: null, score_max: null, location: '', suspend_data: '', interactions: [] };
    const r = combineRollups([{ ...base, completion: 'completed', success: 'passed', score_scaled: 1 }, { ...base, completion: 'incomplete', success: 'unknown', score_scaled: 0.5 }]);
    expect(r.completion).toBe('incomplete'); expect(r.score_raw).toBe(75);
  });
  it('parses SCORM time formats', () => {
    expect(parseHms('0001:30:00')).toBe(5400); expect(parseHms('00:61:00')).toBeNull();
    expect(parseIso('PT1H30M5.5S')).toBe(5405.5); expect(parseIso('P1DT2H')).toBe(93600); expect(parseIso('PT')).toBeNull();
  });
});

describe('imsmanifest parsing', () => {
  const input = { id: 'abc', title: 'Brake & Safety', description: '', version_no: 3, pass_mark: 75, content: { scenes: [], quiz: { questions: [] } }, brand: { product_name: 'x', colors: {}, font_heading: 'a', font_body: 'b' } };
  it('reads the packages this platform exports', () => {
    const m12 = parseManifest(buildManifest(input, '1.2'));
    expect(m12).toMatchObject({ version: '1.2', launch: 'index.html', mastery: 75, title: 'Brake & Safety' });
    const m04 = parseManifest(buildManifest(input, '2004'));
    expect(m04).toMatchObject({ version: '2004', launch: 'index.html', mastery: 75 });
  });
  it('handles prefixed namespaces, xml:base, nested items and parameters', () => {
    const xml = `<?xml version="1.0"?><imscp:manifest xmlns:imscp="http://www.imsglobal.org/xsd/imscp_v1p1" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3" identifier="m">
      <imscp:metadata><imscp:schema>ADL SCORM</imscp:schema><imscp:schemaversion>2004 3rd Edition</imscp:schemaversion></imscp:metadata>
      <imscp:organizations default="o1"><imscp:organization identifier="o1"><imscp:title>Course</imscp:title>
        <imscp:item identifier="m1"><imscp:title>Module 1</imscp:title>
          <imscp:item identifier="i1" identifierref="r1" parameters="?lang=en"><imscp:title>Lesson A</imscp:title></imscp:item>
          <imscp:item identifier="i2" identifierref="r2"><imscp:title>Lesson B</imscp:title></imscp:item>
        </imscp:item></imscp:organization></imscp:organizations>
      <imscp:resources xml:base="content/"><imscp:resource identifier="r1" adlcp:scormType="sco" href="a/../a/start.html"/><imscp:resource identifier="r2" adlcp:scormType="sco" xml:base="b/" href="index.html"/></imscp:resources>
    </imscp:manifest>`;
    const m = parseManifest(xml);
    expect(m.version).toBe('2004');
    expect(m.scos.map((s) => s.href)).toEqual(['content/a/start.html', 'content/b/index.html']);
    expect(m.scos[0]!.parameters).toBe('?lang=en');
    expect(m.title).toBe('Course');
  });
  it('rejects a manifest with nothing to launch', () => {
    expect(() => parseManifest('<manifest><organizations/><resources/></manifest>')).toThrow(/no launchable/);
  });
  it('resolves paths and mime types', () => {
    expect(joinPath('a/', './b/../c', 'd.html?x=1')).toBe('a/c/d.html?x=1');
    expect(mimeFor('x/y.JS')).toMatch(/javascript/); expect(mimeFor('a.woff2')).toBe('font/woff2');
  });
});
