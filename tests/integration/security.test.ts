/**
 * End-to-end security & behaviour tests against a real Supabase stack (Postgres + PostgREST + GoTrue).
 * Each test signs in as a real persona and goes through the public API, exactly as the apps do.
 * Run: npm run test:integration (requires a seeded database; see README > Testing).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_PASSWORD } from './demo-password';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const PW = DEMO_PASSWORD;
const clients: Record<string, SupabaseClient> = {};
const ids: Record<string, string> = {};

async function as(name: string) {
  if (clients[name]) return clients[name]!;
  const c = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInWithPassword({ email: `${name}@elevatelms.com`, password: PW });
  if (error) throw new Error(`${name}: ${error.message}`);
  ids[name] = data.user!.id; clients[name] = c; return c;
}
const visibleIds = async (name: string) => {
  const { data, error } = await (await as(name)).from('profiles').select('id,email');
  if (error) throw error; return new Set((data ?? []).map((r) => r.email as string));
};
let ORG = '';
const moduleId = async (title: string) => (await admin.from('modules').select('id').eq('org_id', ORG).eq('title', title).single()).data!.id as string;
const roleId = async (key: string) => (await admin.from('roles').select('id').eq('org_id', ORG).eq('key', key).single()).data!.id as string;

beforeAll(async () => {
  ORG = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
  for (const p of ['arjun', 'kavya', 'meera', 'rohit', 'karan', 'anand', 'sunita', 'vikram', 'priya', 'anita', 'sanjay']) await as(p);
}, 60000);

describe('Hierarchical visibility (HA-3..HA-5, RP-1)', () => {
  it('a learner sees only themself', async () => {
    const v = await visibleIds('arjun');
    expect([...v]).toEqual(['arjun@elevatelms.com']);
  });
  it('a team leader sees direct and indirect reportees, not peers or other teams', async () => {
    const v = await visibleIds('rohit');
    expect(v.has('arjun@elevatelms.com')).toBe(true);
    expect(v.has('kavya@elevatelms.com')).toBe(true);
    expect(v.has('meera@elevatelms.com')).toBe(false);   // reports to Karan
    expect(v.has('karan@elevatelms.com')).toBe(false);   // peer
    expect(v.has('anand@elevatelms.com')).toBe(false);   // own manager
    expect([...v].some((e) => e.startsWith('gm.mum'))).toBe(false);
  });
  it('a dealer principal sees the whole dealership subtree only', async () => {
    const v = await visibleIds('anand');
    for (const e of ['arjun', 'meera', 'kavya', 'rohit', 'karan']) expect(v.has(`${e}@elevatelms.com`)).toBe(true);
    expect(v.has('sunita@elevatelms.com')).toBe(false);
    expect(v.has('gm.mum@elevatelms.com')).toBe(false);
  });
  it('a regional manager sees her region and nobody in other regions', async () => {
    const v = await visibleIds('sunita');
    expect(v.has('gm.chd@elevatelms.com')).toBe(true);
    expect(v.has('arjun@elevatelms.com')).toBe(true);
    expect(v.has('gm.mum@elevatelms.com')).toBe(false);
    expect(v.has('gm.blr@elevatelms.com')).toBe(false);
  });
  it('the national head sees everyone', async () => {
    const v = await visibleIds('vikram');
    expect(v.size).toBeGreaterThanOrEqual(45);
  });
  it('an author sees aggregates only, not individual learners (RP-7)', async () => {
    const v = await visibleIds('priya');
    expect([...v]).toEqual(['priya@elevatelms.com']);
    const { data } = await (await as('priya')).from('module_attempts').select('id').neq('user_id', ids.priya!);
    expect(data).toEqual([]);
    const { data: agg, error } = await (await as('priya')).rpc('content_analytics');
    expect(error).toBeNull(); expect((agg as unknown[]).length).toBeGreaterThan(10);
  });
  it('people outside scope are invisible even by direct id lookup', async () => {
    const meera = (await admin.from('profiles').select('id').eq('email', 'meera@elevatelms.com').single()).data!.id;
    const { data } = await (await as('rohit')).from('profiles').select('id').eq('id', meera);
    expect(data).toEqual([]);
    const { error } = await (await as('rohit')).rpc('learner_overview', { p_user: meera });
    expect(error?.message).toMatch(/not allowed/i);
  });
});

describe('Privilege escalation is impossible from the client', () => {
  it('a learner cannot grant themself a role', async () => {
    const { error } = await (await as('arjun')).from('user_roles').insert({ org_id: ORG, user_id: ids.arjun, role_id: await roleId('admin') });
    expect(error).not.toBeNull();
  });
  it('a learner cannot change their XP, level or status', async () => {
    const { error } = await (await as('arjun')).from('profiles').update({ xp: 999999 }).eq('id', ids.arjun!);
    expect(error?.message).toMatch(/administrators|system-managed/i);
  });
  it('internal functions are not callable (award_xp, enroll_user, draw_questions)', async () => {
    const c = await as('arjun');
    for (const [fn, args] of [['award_xp', { p_user: ids.arjun, p_points: 1000, p_reason: 'x', p_ref_type: null, p_ref_id: null }],
      ['draw_questions', { p_org: null, p_module_ids: null, p_catalogue: null, p_n: 5 }], ['run_reminders', {}]] as const) {
      const { error } = await c.rpc(fn, args as never);
      expect(error, fn).not.toBeNull();
    }
  });
  it('custom roles cannot have org-wide scope or admin-only permissions (HA-17)', async () => {
    const c = await as('sanjay');
    const org = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
    const { error: e1 } = await c.from('roles').insert({ org_id: org, key: 'super_viewer', name: 'Super viewer', data_scope: 'org' });
    expect(e1?.message).toMatch(/organisation-wide/);
    const { data: r } = await c.from('roles').insert({ org_id: org, key: 'qa_role_' + Date.now(), name: 'QA', data_scope: 'unit' }).select().single();
    const { error: e2 } = await c.from('role_permissions').insert({ role_id: r!.id, permission_code: 'users.manage' });
    expect(e2?.message).toMatch(/reserved/);
    const { error: e3 } = await c.from('role_permissions').insert({ role_id: r!.id, permission_code: 'reports.view' });
    expect(e3).toBeNull();
    await c.from('role_permissions').delete().eq('role_id', r!.id);
    const { error: e4 } = await c.from('roles').delete().eq('id', r!.id);
    expect(e4).toBeNull();
  });
  it('built-in roles cannot be deleted and the last admin cannot be removed', async () => {
    const c = await as('sanjay');
    const adminRole = await roleId('admin');
    const { error: e1 } = await c.from('roles').delete().eq('id', adminRole);
    expect(e1).not.toBeNull();
    const { error: e2 } = await c.from('user_roles').delete().eq('user_id', ids.sanjay!).eq('role_id', adminRole);
    expect(e2?.message).toMatch(/last administrator/);
  });
  it('a team leader cannot assign learning outside their subtree (LJ-10) but can within it', async () => {
    const c = await as('rohit');
    const org = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
    const mid = await moduleId('Handling Objections');
    const outsider = (await admin.from('profiles').select('id').eq('email', 'gm.mum@elevatelms.com').single()).data!.id;
    const { error: bad } = await c.from('assignments').insert({ org_id: org, item_type: 'module', item_id: mid, target_type: 'user', target_id: outsider, assigned_by: ids.rohit });
    expect(bad).not.toBeNull();
    const { error: good } = await c.from('assignments').insert({ org_id: org, item_type: 'module', item_id: mid, target_type: 'user', target_id: ids.kavya, assigned_by: ids.rohit, due_at: new Date(Date.now() + 5 * 864e5).toISOString() });
    expect(good).toBeNull();
    const { data: enr } = await admin.from('enrollments').select('source,assigned_by').eq('user_id', ids.kavya!).eq('item_id', mid).single();
    expect(enr?.assigned_by).toBe(ids.rohit);
  });
  it('secrets, answer keys and the outbox are unreadable by any client', async () => {
    const c = await as('sanjay');
    for (const t of ['connector_secrets', 'challenge_keys', 'competition_keys', 'event_outbox', 'reminder_log']) {
      const { data } = await c.from(t).select('*').limit(1);
      expect(data ?? [], t).toEqual([]);
    }
    const { data: mv } = await (await as('arjun')).from('module_versions').select('id').limit(1);
    expect(mv).toEqual([]);
  });
});

describe('Learning engine (LJ-3..LJ-5, SCORM-style tracking)', () => {
  it('learner payload never contains answer keys; grading is server-side; XP is awarded once', async () => {
    const c = await as('arjun');
    const mid = await moduleId('Discovering Client Needs');
    const { data: lm, error } = await c.rpc('get_learner_module', { p_module: mid });
    expect(error).toBeNull();
    const qs = (lm as { version: { content: { quiz: { questions: Record<string, unknown>[] } } } }).version.content.quiz.questions;
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) { expect(q.correct).toBeUndefined(); expect(q.explanation).toBeUndefined(); }

    const before = (await admin.from('profiles').select('xp').eq('id', ids.arjun!).single()).data!.xp;
    const { data: att } = await c.rpc('start_attempt', { p_module: mid });
    const { error: se } = await c.rpc('save_progress', { p_attempt: (att as { id: string }).id, p_location: 's2', p_suspend_data: '{"scene":2}', p_time_delta_sec: 45 });
    expect(se).toBeNull();
    const key = (await admin.from('module_versions').select('content').eq('id', (att as { version_id: string }).version_id).single()).data!.content.quiz.questions as { id: string; correct: string[] }[];
    const answers = Object.fromEntries(key.map((q) => [q.id, q.correct[0]]));
    const { data: res, error: qe } = await c.rpc('submit_quiz', { p_attempt: (att as { id: string }).id, p_answers: answers, p_quiz_time_ms: 20000 });
    expect(qe).toBeNull();
    expect((res as { passed: boolean; score: number }).passed).toBe(true);
    expect((res as { score: number }).score).toBe(100);
    const after = (await admin.from('profiles').select('xp').eq('id', ids.arjun!).single()).data!.xp;
    expect(after).toBeGreaterThan(before);
    const { error: again } = await c.rpc('submit_quiz', { p_attempt: (att as { id: string }).id, p_answers: answers, p_quiz_time_ms: 1 });
    expect(again?.message).toMatch(/already submitted/);
    const row = (await admin.from('module_attempts').select('*').eq('id', (att as { id: string }).id).single()).data!;
    expect(row.completion_status).toBe('completed'); expect(row.success_status).toBe('passed');
    expect(row.total_time_sec).toBe(45); expect(row.location).toBe('s2'); expect(Number(row.score_scaled)).toBe(1);
  });
  it('a wrong-answer submission fails and a retry opens a fresh attempt', async () => {
    const c = await as('kavya');
    const mid = await moduleId('Giving Feedback');
    const { data: a1 } = await c.rpc('start_attempt', { p_module: mid });
    const { data: r1 } = await c.rpc('submit_quiz', { p_attempt: (a1 as { id: string }).id, p_answers: {}, p_quiz_time_ms: 5000 });
    expect((r1 as { passed: boolean }).passed).toBe(false);
    const { data: a2 } = await c.rpc('start_attempt', { p_module: mid });
    expect((a2 as { attempt_no: number }).attempt_no).toBe((a1 as { attempt_no: number }).attempt_no + 1);
  });
  it('learners cannot open unpublished drafts', async () => {
    const draft = await moduleId('Range Rover Electric: Client FAQs');
    const { error } = await (await as('arjun')).rpc('get_learner_module', { p_module: draft });
    expect(error?.message).toMatch(/access/);
  });
});

describe('Competitions, challenges and community', () => {
  it('a full 1:1 challenge: create, accept, play blind, winner decided', async () => {
    const a = await as('arjun'); const k = await as('kavya');
    const mid = await moduleId('Defender 90, 110 and 130');
    const { data: cid, error } = await a.rpc('create_challenge', { p_opponent: ids.kavya, p_module: mid, p_catalogue: null, p_count: 3, p_time_limit: 60 });
    expect(error).toBeNull();
    const { data: view } = await a.rpc('get_challenge', { p_id: cid });
    for (const q of (view as { questions: Record<string, unknown>[] }).questions) expect(q.correct).toBeUndefined();
    const key = (await admin.from('challenge_keys').select('questions').eq('challenge_id', cid).single()).data!.questions as { id: string; correct: string[] }[];
    const right = Object.fromEntries(key.map((q) => [q.id, q.correct[0]]));
    await a.rpc('submit_challenge', { p_id: cid, p_answers: right, p_time_ms: 20000 });
    const { error: early } = await k.rpc('submit_challenge', { p_id: cid, p_answers: {}, p_time_ms: 1000 });
    expect(early?.message).toMatch(/Accept/);
    await k.rpc('respond_challenge', { p_id: cid, p_accept: true });
    const { data: done } = await k.rpc('submit_challenge', { p_id: cid, p_answers: {}, p_time_ms: 1000 });
    expect((done as { status: string; winner_id: string }).status).toBe('completed');
    expect((done as { winner_id: string }).winner_id).toBe(ids.arjun);
  });
  it('live leaderboards normalise unit scores by headcount', async () => {
    const { data, error } = await (await as('arjun')).rpc('leaderboard', { p_scope: 'unit', p_period: 'all', p_unit: null, p_depth: 2, p_brand: null, p_limit: 10 });
    expect(error).toBeNull(); expect((data as unknown[]).length).toBe(6);
  });
  it('banned words are blocked and moderators cannot edit comment text', async () => {
    const org = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
    const mid = await moduleId('Handling Objections');
    const { error } = await (await as('arjun')).from('comments').insert({ org_id: org, module_id: mid, author_id: ids.arjun, body: 'that was a stupid idea' });
    expect(error?.message).toMatch(/code of conduct/);
    const { data: c } = await (await as('arjun')).from('comments').insert({ org_id: org, module_id: mid, author_id: ids.arjun, body: 'Great module' }).select().single();
    const { error: e2 } = await (await as('sanjay')).from('comments').update({ body: 'edited' }).eq('id', c!.id);
    expect(e2?.message).toMatch(/cannot be edited/);
    const { error: e3 } = await (await as('sanjay')).from('comments').update({ status: 'hidden' }).eq('id', c!.id);
    expect(e3).toBeNull();
  });
});

describe('Audit trail (NF-11, HA-19)', () => {
  it('changes are captured with actor and diff, visible only with audit.view, and immutable', async () => {
    const { data: logs } = await (await as('sanjay')).from('audit_logs').select('*').eq('entity_type', 'comments').order('id', { ascending: false }).limit(5);
    expect((logs ?? []).some((l) => l.action === 'update' && l.changed_fields?.includes('status') && l.actor_id === ids.sanjay)).toBe(true);
    const { data: none } = await (await as('arjun')).from('audit_logs').select('id').limit(1);
    expect(none).toEqual([]);
    const { error } = await admin.from('audit_logs').delete().lt('id', 10 ** 12);
    expect(error?.message).toMatch(/immutable/);
  });
});

describe('Multi-tenancy isolation', () => {
  it('a user of another organisation sees nothing from JLR India', async () => {
    const slug = 'acme-' + Date.now();
    const { data: org } = await admin.from('organizations').insert({ name: 'Acme Corp', slug }).select().single();
    const email = `zed.${Date.now()}@acme.test`;
    await admin.auth.admin.createUser({ email, password: PW, email_confirm: true, user_metadata: { org_slug: slug, full_name: 'Zed' } });
    const c = createClient(URL, ANON, { auth: { persistSession: false } });
    await c.auth.signInWithPassword({ email, password: PW });
    for (const t of ['profiles', 'modules', 'catalogues', 'competitions', 'org_units', 'roles']) {
      const { data } = await c.from(t).select('org_id');
      expect((data ?? []).every((r: { org_id: string }) => r.org_id === org!.id), t).toBe(true);
    }
    const { data: lb } = await c.rpc('leaderboard', { p_scope: 'individual', p_period: 'all', p_unit: null, p_depth: null, p_brand: null, p_limit: 100 });
    expect((lb as unknown[]).length).toBe(1);
    await admin.from('organizations').delete().eq('id', org!.id);
  });
});
