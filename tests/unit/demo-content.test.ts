/** The demo content kit against an in-memory fake of the database: plan changes nothing, add creates the content once, a second add adds nothing,
 *  a half-finished run is completed rather than duplicated, and users are never touched. (The real schema and constraints are not exercised here.) */
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { runDemo } from '../../scripts/demo-content';
import { CATALOGUES, MODULES, PATHS } from '../../scripts/seed-content';
import { FLAGSHIP } from '../../scripts/seed-flagship';
import { JLR } from '../../scripts/seed-jlr';
import { JLR_EXPLAINERS } from '../../scripts/jlr/explainers';
import { retireOld } from '../../scripts/retire-old-samples';
import { totalSeconds } from '../../src/lib/explainer/types';
import { DPS_EXPLAINER } from '../../scripts/explainer-dps';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
function fakeDb() {
  const t: Record<string, Row[]> = {}; let n = 0; const tab = (k: string) => (t[k] ??= []);
  class Q {
    op = 'select'; payload: any; filters: ((r: Row) => boolean)[] = []; headCount = false; lim = Infinity; countMode = false; // eslint-disable-line @typescript-eslint/no-explicit-any
    name: string;
    constructor(name: string) { this.name = name; }
    select(_c?: string, o?: { count?: string; head?: boolean }) { if (this.op === 'select') { this.countMode = !!o?.count; this.headCount = !!o?.head; } return this; }
    insert(p: any) { this.op = 'insert'; this.payload = Array.isArray(p) ? p : [p]; return this; } // eslint-disable-line @typescript-eslint/no-explicit-any
    update(p: any) { this.op = 'update'; this.payload = p; return this; } // eslint-disable-line @typescript-eslint/no-explicit-any
    delete() { this.op = 'delete'; return this; }
    conflict = ''; upsert(p: any, o?: { onConflict?: string }) { this.op = 'upsert'; this.conflict = o?.onConflict ?? ''; this.payload = Array.isArray(p) ? p : [p]; return this; } // eslint-disable-line @typescript-eslint/no-explicit-any
    eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
    in(c: string, v: unknown[]) { this.filters.push((r) => v.includes(r[c])); return this; }
    is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
    not() { return this; }
    or() { return this; }
    match(o: Row) { for (const [c, v] of Object.entries(o)) this.filters.push((r) => r[c] === v); return this; }
    limit(n: number) { this.lim = n; return this; }
    run() {
      const rows = tab(this.name);
      if (this.op === 'upsert') { const made = this.payload.filter((p: Row) => !rows.some((r) => this.conflict && r[this.conflict] === p[this.conflict])).map((p: Row) => ({ id: `id${++n}`, ...p })); rows.push(...made); return { data: made, error: null, count: made.length }; }
      if (this.op === 'insert') { const made = this.payload.map((p: Row) => ({ id: `id${++n}`, ...p })); rows.push(...made); return { data: made, error: null, count: made.length }; }
      const hit = rows.filter((r) => this.filters.every((f) => f(r)));
      if (this.op === 'update') { hit.forEach((r) => Object.assign(r, this.payload)); return { data: hit, error: null, count: hit.length }; }
      if (this.op === 'delete') { t[this.name] = rows.filter((r) => !hit.includes(r)); return { data: hit, error: null, count: hit.length }; }
      return { data: this.headCount ? null : hit.slice(0, this.lim), error: null, count: hit.length };
    }
    maybeSingle() { const r = this.run(); return Promise.resolve({ data: r.data?.[0] ?? null, error: null }); }
    single() { const r = this.run(); return Promise.resolve({ data: r.data?.[0] ?? null, error: null }); }
    then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) { return Promise.resolve(this.run()).then(res, rej); }
  }
  const client = { from: (name: string) => new Q(name), rpc: () => Promise.resolve({ data: null, error: null }) } as unknown as SupabaseClient;
  return { client, t, tab };
}
const demoUsers = ['priya', 'anita', 'sunita', 'rohit', 'arjun', 'kavya'];
function seedFake() {
  const db = fakeDb(); db.tab('organizations').push({ id: 'org1', slug: 'jlr-india' });
  [...demoUsers, 'real.admin'].forEach((u, i) => db.tab('profiles').push({ id: `u${i}`, org_id: 'org1', email: u === 'real.admin' ? 'admin@axeno.co' : `${u}@elevatelms.com` }));
  db.tab('org_units').push({ id: 'unitN', org_id: 'org1', code: 'IN-N' }); return db;
}
const count = (db: ReturnType<typeof fakeDb>, k: string) => db.tab(k).length;
/** content of the tables that have rows (reading an empty table in the fake must not count as a change) */
const snap = (db: ReturnType<typeof fakeDb>) => JSON.stringify(Object.fromEntries(Object.entries(db.t).filter(([, v]) => v.length).sort(([a], [b]) => a.localeCompare(b))));
const profilesBefore = (db: ReturnType<typeof fakeDb>) => JSON.stringify(db.tab('profiles'));

describe('demo content kit', () => {
  it('plan lists what is missing and changes nothing', async () => {
    const db = seedFake(); const before = snap(db); const r = await runDemo(db.client, 'plan');
    expect(r.added.length > 80).toBe(true); expect(snap(db) === before).toBe(true);
  });
  it('add creates the courses, quizzes, badges, catalogues, paths, workflows, templates, competitions, sessions and announcements', async () => {
    const db = seedFake(); await runDemo(db.client, 'add');
    expect(count(db, 'modules')).toBe(MODULES.length + FLAGSHIP.length + 1);                         // + the draft course waiting in the approval workflow
    expect(db.tab('modules').filter((m) => m.status === 'published').length).toBe(MODULES.length + FLAGSHIP.length);
    expect(db.tab('module_versions').every((v) => v.content?.quiz?.questions?.length > 0 || v.version_no === 1)).toBe(true);
    expect(count(db, 'badges')).toBe(18); expect(db.tab('badges').some((b) => b.key === 'explainer_watcher')).toBe(true);
    expect(count(db, 'catalogues')).toBe(CATALOGUES.length + 1); expect(count(db, 'learning_paths')).toBe(PATHS.length); expect(count(db, 'workflow_definitions')).toBe(8); expect(count(db, 'workflow_definition_versions')).toBe(8);
    expect(count(db, 'certificate_templates')).toBe(2); expect(count(db, 'notification_templates')).toBe(8); expect(count(db, 'competitions')).toBe(2); expect(count(db, 'live_sessions')).toBe(2);
    expect(db.tab('live_sessions').map((s) => s.delivery_mode).sort()).toEqual(['CLASSROOM', 'VIRTUAL']); expect(count(db, 'live_session_links')).toBe(1);
    expect(count(db, 'announcements')).toBe(3); expect(count(db, 'job_aids')).toBe(2); expect(count(db, 'assignments')).toBe(9);
    expect(db.tab('announcements').some((a) => a.title === 'Demo environment')).toBe(true);
  });
  it('links the flagship courses to their catalogues and each path to its catalogues', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const cat = db.tab('catalogues').find((c) => c.code === FLAGSHIP[0]!.catalogue)!; const mine = db.tab('catalogue_modules').filter((x) => x.catalogue_id === cat.id);
    expect(mine.length > 0).toBe(true); expect(mine.some((x) => x.module_id === db.tab('modules').find((m) => m.title === FLAGSHIP[0]!.title)!.id)).toBe(true);
    expect(count(db, 'path_catalogues')).toBe(PATHS.reduce((a, p) => a + p.catalogues.length, 0));
  });
  it('adds the animated explainer to the Data Privacy course, with the right length', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const all = db.tab('module_explainers'); expect(all.length).toBe(5);   // Data Privacy + one for each JLR document
    const ex = all.filter((e) => e.module_id === db.tab('modules').find((m) => m.title === FLAGSHIP.find((f) => f.code === 'F-DPS')!.title)!.id); expect(ex.length).toBe(1);
    expect(ex[0]!.seconds).toBe(totalSeconds(DPS_EXPLAINER)); expect(ex[0]!.reward_xp).toBe(25);
    for (const code of Object.keys(JLR_EXPLAINERS)) { const row = all.find((e) => e.module_id === db.tab('modules').find((m) => m.title === JLR.find((j) => j.code === code)!.title)!.id)!; expect(row.badge_key).toBe('explainer_watcher'); expect(row.seconds).toBe(totalSeconds(JLR_EXPLAINERS[code]!)); expect(row.enabled).toBe(true); }
  });
  it('is idempotent: a second add adds nothing', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const snapshot = snap(db); const again = await runDemo(db.client, 'add');
    expect(again.added).toEqual([]); expect(snap(db) === snapshot).toBe(true);
  });
  it('completes a half-finished earlier run instead of duplicating', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const mods = count(db, 'modules');
    db.t.catalogue_modules = []; db.t.path_catalogues = []; const r = await runDemo(db.client, 'add');
    expect(count(db, 'modules')).toBe(mods); expect(r.added.some((a) => a.startsWith('catalogue_modules'))).toBe(true); expect(count(db, 'path_catalogues') > 0).toBe(true);
  });
  it('never touches users', async () => { const db = seedFake(); const before = profilesBefore(db); await runDemo(db.client, 'add'); await runDemo(db.client, 'plan'); expect(profilesBefore(db)).toBe(before); });
  it('moves finished sessions and competitions back into the future when re-run', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const past = new Date(Date.now() - 5 * 86400000).toISOString();
    db.tab('live_sessions').forEach((s) => { s.starts_at = past; s.ends_at = past; }); db.tab('competitions').forEach((c) => { c.ends_at = past; });
    const r = await runDemo(db.client, 'add'); expect(db.tab('live_sessions').every((s) => new Date(s.ends_at) > new Date())).toBe(true); expect(db.tab('competitions').every((c) => new Date(c.ends_at) > new Date())).toBe(true); expect(r.notes.length > 0).toBe(true);
  });
  it('explains what is missing when the units script has not been run', async () => {
    const db = seedFake(); db.t.org_units = []; const r = await runDemo(db.client, 'add'); expect(r.notes.some((n) => /IN-N/.test(n))).toBe(true); expect(count(db, 'competitions')).toBe(1);
  });
  it('refuses to run for an organisation that does not exist', async () => { const db = fakeDb(); let msg = ''; try { await runDemo(db.client, 'plan'); } catch (e) { msg = (e as Error).message; } expect(msg).toMatch(/not found/); });
});

describe('JLR courses in the demo kit', () => {
  it('adds the six JLR courses, the Code of Conduct catalogue and its learning path, and the old samples are no longer seeded', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const titles = db.tab('modules').map((m) => m.title);
    for (const j of JLR) expect(titles).toContain(j.title); for (const t of ['Code of Conduct', 'Anti-Bribery and Corruption', 'Human Rights']) expect(titles).not.toContain(t);
    const c11 = db.tab('catalogues').find((c) => c.code === 'C11')!; expect(db.tab('catalogue_modules').filter((x) => x.catalogue_id === c11.id).length).toBe(3);
    expect(db.tab('learning_paths').some((p) => p.code === 'LP-7')).toBe(true);
    const c7 = db.tab('catalogues').find((c) => c.code === 'C7')!; const inC7 = db.tab('catalogue_modules').filter((x) => x.catalogue_id === c7.id).map((x) => x.module_id);
    for (const code of ['J-COC1', 'J-GNH', 'J-ABC', 'J-HRT']) expect(inC7).toContain(db.tab('modules').find((m) => m.title === JLR.find((j) => j.code === code)!.title)!.id);
  });
});

describe('retiring the older sample courses', () => {
  async function olderDb() {
    const db = seedFake(); await runDemo(db.client, 'add'); const c7 = db.tab('catalogues').find((c) => c.code === 'C7')!;
    for (const t of ['Code of Conduct', 'Anti-Bribery and Corruption', 'Human Rights']) {
      const id = `old-${t}`; db.tab('modules').push({ id, org_id: 'org1', title: t, status: 'published' });
      db.tab('catalogue_modules').push({ catalogue_id: c7.id, module_id: id, position: 0 });
      db.tab('assignments').push({ id: `a-${t}`, org_id: 'org1', item_type: 'module', item_id: id });
      db.tab('enrollments').push({ id: `e-${t}`, org_id: 'org1', item_type: 'module', item_id: id, status: 'in_progress' });
      db.tab('enrollments').push({ id: `d-${t}`, org_id: 'org1', item_type: 'module', item_id: id, status: 'completed' });
    }
    return db;
  }
  it('plan describes the changes and changes nothing', async () => {
    const db = await olderDb(); const before = snap(db); const r = await retireOld(db.client, 'plan');
    expect(snap(db) === before).toBe(true); expect(r.changed).toBe(false); expect(r.lines.join(' ')).toMatch(/Code of Conduct/); expect(r.lines.join(' ')).toMatch(/only a preview/);
  });
  it('apply archives the old courses, keeps finished history, withdraws unfinished enrolments and removes the old assignments and links', async () => {
    const db = await olderDb(); const r = await retireOld(db.client, 'apply'); expect(r.changed).toBe(true);
    for (const t of ['Code of Conduct', 'Anti-Bribery and Corruption', 'Human Rights']) expect(db.tab('modules').find((m) => m.title === t)!.status).toBe('archived');
    expect(db.tab('enrollments').filter((e) => e.status === 'completed').length).toBe(3); expect(db.tab('enrollments').filter((e) => e.status === 'withdrawn').length).toBe(3);
    expect(db.tab('assignments').some((a) => String(a.item_id).startsWith('old-'))).toBe(false); expect(db.tab('catalogue_modules').some((x) => String(x.module_id).startsWith('old-'))).toBe(false);
    expect(db.tab('modules').filter((m) => JLR.some((j) => j.title === m.title)).every((m) => m.status === 'published')).toBe(true);
  });
  it('stops with a clear message when a read or the rule re-apply fails, instead of treating it as empty', async () => {
    const label: Record<string, string> = { catalogues: 'catalogue C7', catalogue_modules: 'catalogue links', assignments: 'assignments', enrollments: 'enrolments', profiles: 'profiles' };
    for (const table of Object.keys(label)) {
      const db = await olderDb(); const real = db.client.from.bind(db.client); const bad = { data: null, error: { message: `${table} down` } };
      const failing: Record<string, unknown> = new Proxy({}, { get: (_o, k) => (k === 'then' ? (r: (v: unknown) => unknown) => Promise.resolve(bad).then(r) : k === 'maybeSingle' ? () => Promise.resolve(bad) : () => failing) });
      (db.client as unknown as { from: (t: string) => unknown }).from = (t: string) => (t === table ? failing : real(t));
      await expect(retireOld(db.client, 'apply')).rejects.toThrow(`${label[table]}: ${table} down`);
      expect(db.tab('modules').some((m) => m.status === 'archived')).toBe(false);   // nothing was archived after the failed read
    }
    const db = await olderDb(); (db.client as unknown as { rpc: () => Promise<unknown> }).rpc = () => Promise.resolve({ data: null, error: { message: 'rpc down' } });
    await expect(retireOld(db.client, 'apply')).rejects.toThrow(/apply enrolment rules .*already archived.*: rpc down/);
  });
  it('is safe to run twice, and refuses when the new courses are missing', async () => {
    const db = await olderDb(); await retireOld(db.client, 'apply'); const again = await retireOld(db.client, 'apply'); expect(again.changed).toBe(false);
    const empty = seedFake(); empty.tab('modules').push({ id: 'o1', org_id: 'org1', title: 'Human Rights', status: 'published' });
    await expect(retireOld(empty.client, 'plan')).rejects.toThrow(/db:demo/);
  });
});

