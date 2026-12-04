/** Product features against the real stack: review workflows for every item type, templates, search, slugs, SCORM runtime, certificates. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { startWorkflow, decideTask } from '@/lib/workflow/runtime';
import { certificatePdf } from '@/lib/certificates/server';
import { DEMO_PASSWORD } from './demo-password';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!; const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const clients: Record<string, SupabaseClient> = {}; const ids: Record<string, string> = {};
async function as(name: string) {
  if (clients[name]) return clients[name]!;
  const c = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInWithPassword({ email: `${name}@elevatelms.com`, password: DEMO_PASSWORD });
  if (error) throw new Error(`${name}: ${error.message}`); ids[name] = data.user!.id; clients[name] = c; return c;
}
let ORG = '';
const openTask = async (inst: string) => (await admin.from('workflow_tasks').select('*').eq('instance_id', inst).eq('status', 'open').single()).data!;

beforeAll(async () => {
  ORG = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
  for (const p of ['arjun', 'kavya', 'priya', 'anita', 'sanjay', 'neha']) await as(p);
}, 60000);

describe('review and approval for every kind of item', () => {
  it('notification template: only template managers edit, chosen workflow approves, approved copy keeps sending while edits are reviewed', async () => {
    const { error: denied } = await (await as('priya')).from('notification_templates').insert({ org_id: ORG, kind: 'badge', channel: 'sms', name: 'x', body: 'x' });
    expect(denied).toBeTruthy();
    const { data: t, error } = await (await as('sanjay')).from('notification_templates').insert({ org_id: ORG, kind: 'level_up', channel: 'sms', name: 'Level up SMS', body: '{{first_name}}, {{title}}' }).select().single();
    expect(error).toBeNull(); expect(t!.status).toBe('draft'); expect(t!.published_body).toBeNull();
    const { data: defs } = await admin.from('workflow_definitions').select('id,entity_type').eq('org_id', ORG).in('entity_type', ['notification_template', 'module']);
    const wrong = defs!.find((d) => d.entity_type === 'module')!.id; const right = defs!.find((d) => d.entity_type === 'notification_template')!.id;
    await expect(startWorkflow(admin, { orgId: ORG, entityType: 'notification_template', entityId: t!.id, startedBy: ids.sanjay!, definitionId: wrong })).rejects.toThrow(/different kind/);
    const inst = await startWorkflow(admin, { orgId: ORG, entityType: 'notification_template', entityId: t!.id, startedBy: ids.sanjay!, definitionId: right });
    expect((await admin.from('notification_templates').select('status').eq('id', t!.id).single()).data!.status).toBe('in_review');
    await decideTask(admin, { taskId: (await openTask(inst)).id, userId: ids.anita!, decision: 'approved' });
    const pub = (await admin.from('notification_templates').select('*').eq('id', t!.id).single()).data!;
    expect(pub.status).toBe('published'); expect(pub.published_body).toBe('{{first_name}}, {{title}}');
    await (await as('sanjay')).from('notification_templates').update({ body: 'Changed {{title}}' }).eq('id', t!.id);
    const edited = (await admin.from('notification_templates').select('status,body,published_body').eq('id', t!.id).single()).data!;
    expect(edited).toEqual({ status: 'draft', body: 'Changed {{title}}', published_body: '{{first_name}}, {{title}}' });
    // a published template adds its channel to that event's notifications
    const { data: nid } = await admin.rpc('notify', { p_user: ids.arjun, p_kind: 'level_up', p_title: 'Level 7', p_body: '', p_link: '/me', p_channels: ['in_app'], p_mandatory: false });
    const n = (await admin.from('notifications').select('channels,sms_status').eq('id', nid).single()).data!;
    expect(n.channels).toContain('sms'); expect(n.sms_status).toBe('pending');
    await admin.from('notification_templates').delete().eq('id', t!.id);
  });

  it('certificate template uses the "any item" workflow when picked, and the course author cannot self-approve', async () => {
    const { data: t } = await (await as('priya')).from('certificate_templates').insert({ org_id: ORG, name: 'Test certificate ' + Date.now(), kind: 'designed', config: { heading: 'Well done' } }).select().single();
    const anyDef = (await admin.from('workflow_definitions').select('id').eq('org_id', ORG).eq('entity_type', 'any').single()).data!.id;
    const inst = await startWorkflow(admin, { orgId: ORG, entityType: 'certificate_template', entityId: t!.id, startedBy: ids.priya!, definitionId: anyDef });
    const peer = await openTask(inst);
    await expect(decideTask(admin, { taskId: peer.id, userId: ids.priya!, decision: 'approved' })).rejects.toThrow(/segregation/);
    await decideTask(admin, { taskId: peer.id, userId: ids.neha!, decision: 'approved' });
    await decideTask(admin, { taskId: (await openTask(inst)).id, userId: ids.anita!, decision: 'approved' });
    const done = (await admin.from('certificate_templates').select('status,published_config').eq('id', t!.id).single()).data!;
    expect(done.status).toBe('published'); expect(done.published_config).toEqual({ heading: 'Well done' });
    await admin.from('certificate_templates').delete().eq('id', t!.id);
  });

  it('catalogues start as drafts and cannot be published without approval', async () => {
    const pc = await as('priya');
    const { data: c } = await pc.from('catalogues').insert({ org_id: ORG, title: 'Guarded catalogue' }).select().single();
    expect(c!.status).toBe('draft');
    const { error } = await pc.from('catalogues').update({ status: 'published' }).eq('id', c!.id);
    expect(error?.message).toMatch(/approval/);
    // learners never see drafts
    const { data: seen } = await (await as('arjun')).from('catalogues').select('id').eq('id', c!.id);
    expect(seen).toEqual([]);
    await admin.from('catalogues').delete().eq('id', c!.id);
  });
});

describe('SEO-friendly addresses', () => {
  it('generates unique, stable slugs and readable content URLs', async () => {
    const { data: m } = await admin.from('modules').select('id,slug').eq('org_id', ORG).eq('title', 'The Art of the Luxury Handover').single();
    expect(m!.slug).toBe('the-art-of-the-luxury-handover');
    const { data: dup } = await admin.from('modules').insert({ org_id: ORG, title: 'The Art of the Luxury Handover' }).select('id,slug').single();
    expect(dup!.slug).toBe('the-art-of-the-luxury-handover-2');
    await admin.from('modules').update({ title: 'Renamed course' }).eq('id', dup!.id);
    expect((await admin.from('modules').select('slug').eq('id', dup!.id).single()).data!.slug).toBe('the-art-of-the-luxury-handover-2');
    const { data: url } = await (await as('arjun')).rpc('content_url', { p_type: 'module', p_id: m!.id });
    expect(url).toBe('/learn/courses/the-art-of-the-luxury-handover');
    await admin.from('modules').delete().eq('id', dup!.id);
  });
});

describe('global search', () => {
  it('respects access: learners find live content and people, authors also find drafts', async () => {
    const learner = (await (await as('arjun')).rpc('global_search', { p_q: 'handover' })).data as { kind: string; title: string; url: string }[];
    expect(learner.some((h) => h.kind === 'course' && h.url === '/learn/courses/the-art-of-the-luxury-handover')).toBe(true);
    const draft = (await (await as('arjun')).rpc('global_search', { p_q: 'Launch 2027' })).data as unknown[];
    expect(draft).toEqual([]);
    const author = (await (await as('priya')).rpc('global_search', { p_q: 'Launch 2027' })).data as { kind: string; url: string }[];
    expect(author.some((h) => h.kind === 'catalogue' && h.url.startsWith('/studio/catalogues/'))).toBe(true);
    const people = (await (await as('arjun')).rpc('global_search', { p_q: 'Kavya' })).data as { kind: string }[];
    expect(people.some((h) => h.kind === 'person')).toBe(true);
  });
});

describe('native SCORM player run-time', () => {
  it('launches, resumes and records completion, score, interactions and rewards', async () => {
    const author = ids.priya!;
    const { data: m } = await admin.from('modules').insert({ org_id: ORG, title: 'SCORM runtime test ' + Date.now(), status: 'draft', module_type: 'scorm', source: 'scorm_import', author_id: author, pass_mark: 80, gamification: { bonus_xp: 25 } }).select('id').single();
    const { data: pkg } = await admin.from('scorm_packages').insert({ org_id: ORG, module_id: m!.id, version: '2004', title: 'Pkg', launch_href: 'index.html', scos: [{ identifier: 'i1', title: 'Pkg', href: 'index.html' }], mastery_score: 80, file_count: 1, created_by: author }).select('id').single();
    await admin.rpc('scorm_append_file', { p_package: pkg!.id, p_path: 'index.html', p_mime: 'text/html', p_chunk: Buffer.from('<h1>hi</h1>').toString('base64'), p_first: true });
    const { data: v } = await admin.from('module_versions').insert({ org_id: ORG, module_id: m!.id, version_no: 1, is_locked: true, content: { scenes: [], quiz: { questions: [] }, scorm: { package_id: pkg!.id, version: '2004', title: 'Pkg', launch: 'index.html' } } }).select('id').single();
    const arjun = await as('kavya');
    // not published yet: the learner cannot open it or its files
    expect((await arjun.rpc('can_access_scorm_package', { p_package: pkg!.id })).data).toBe(false);
    await admin.from('modules').update({ draft_version_id: v!.id, published_version_id: v!.id, status: 'published' }).eq('id', m!.id);
    const { data: cat } = await admin.from('catalogues').select('id').eq('org_id', ORG).eq('code', 'C2').single();
    await admin.from('catalogue_modules').insert({ catalogue_id: cat!.id, module_id: m!.id, position: 99 });
    expect((await arjun.rpc('can_access_scorm_package', { p_package: pkg!.id })).data).toBe(true);
    const { data: l, error } = await arjun.rpc('scorm_launch', { p_module: m!.id });
    expect(error).toBeNull(); expect(l.version).toBe('2004'); expect(l.entry).toBe('ab-initio'); expect(l.mastery_score).toBe(80);
    const xp0 = (await admin.from('profiles').select('xp').eq('id', ids.kavya).single()).data!.xp;
    const half = await arjun.rpc('scorm_commit', { p_attempt: l.attempt_id, p_data: { completion: 'incomplete', success: 'unknown', location: 'p3', suspend_data: '{"p":3}', raw: { scos: { i1: { 'cmi.location': 'p3' } } } }, p_session_sec: 120, p_finish: false });
    expect(half.data.passed).toBe(false);
    const resumed = (await arjun.rpc('scorm_launch', { p_module: m!.id })).data;
    expect(resumed.attempt_id).toBe(l.attempt_id); expect(resumed.entry).toBe('resume'); expect(resumed.cmi.scos.i1['cmi.location']).toBe('p3');
    const done = await arjun.rpc('scorm_commit', { p_attempt: l.attempt_id, p_data: { completion: 'completed', success: 'passed', score_raw: 90, score_max: 100, score_scaled: 0.9,
      interactions: [{ id: 'q1', type: 'choice', response: 'a', result: 'correct' }, { id: 'q2', type: 'choice', response: 'b', result: 'incorrect' }] }, p_session_sec: 300, p_finish: true });
    expect(done.data.passed).toBe(true); expect(done.data.xp_earned).toBeGreaterThan(25);
    const a = (await admin.from('module_attempts').select('*').eq('id', l.attempt_id).single()).data!;
    expect(a).toMatchObject({ completion_status: 'completed', success_status: 'passed', total_time_sec: 420 });
    expect(Number(a.score_scaled)).toBe(0.9);
    expect((await admin.from('quiz_responses').select('question_id,is_correct').eq('attempt_id', l.attempt_id).order('question_id')).data).toEqual([{ question_id: 'q1', is_correct: true }, { question_id: 'q2', is_correct: false }]);
    expect((await admin.from('profiles').select('xp').eq('id', ids.kavya).single()).data!.xp).toBeGreaterThan(xp0);
    // someone else's attempt is out of reach
    expect((await (await as('priya')).rpc('scorm_commit', { p_attempt: l.attempt_id, p_data: { completion: 'completed' } })).error).toBeTruthy();
    await admin.from('modules').delete().eq('id', m!.id);
  });
});

describe('certificates', () => {
  it('renders the PDF from the approved template and verifies publicly by number', async () => {
    const { data: uc } = await admin.from('user_certifications').select('id,certificate_no').eq('org_id', ORG).limit(1).single();
    const { pdf, name } = await certificatePdf(admin, uc!.id);
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe('%PDF-'); expect(name).toMatch(/\.pdf$/); expect(pdf.length).toBeGreaterThan(1000);
    const anon = createClient(URL, ANON, { auth: { persistSession: false } });
    const ok = (await anon.rpc('verify_certificate', { p_no: uc!.certificate_no.toLowerCase() })).data;
    expect(ok.valid).toBe(true); expect(ok.certificate_no).toBe(uc!.certificate_no);
    expect((await anon.rpc('verify_certificate', { p_no: 'NOPE' })).data).toBeNull();
  });
});
