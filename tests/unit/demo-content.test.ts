/** The demo content kit against an in-memory fake of the database: plan changes nothing, add creates the content once, a second add adds nothing,
 *  a half-finished run is completed rather than duplicated, and users are never touched. (The real schema and constraints are not exercised here.) */
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { runDemo } from '../../scripts/demo-content';
import { CATALOGUES, MODULES, PATHS } from '../../scripts/seed-content';
import { FLAGSHIP } from '../../scripts/seed-flagship';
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
    expect(count(db, 'badges')).toBe(14); expect(db.tab('badges').some((b) => b.key === 'explainer_watcher')).toBe(true);
    expect(count(db, 'catalogues')).toBe(CATALOGUES.length + 1); expect(count(db, 'learning_paths')).toBe(PATHS.length); expect(count(db, 'workflow_definitions')).toBe(8); expect(count(db, 'workflow_definition_versions')).toBe(8);
    expect(count(db, 'certificate_templates')).toBe(2); expect(count(db, 'notification_templates')).toBe(8); expect(count(db, 'competitions')).toBe(2); expect(count(db, 'live_sessions')).toBe(2);
    expect(db.tab('live_sessions').map((s) => s.delivery_mode).sort()).toEqual(['CLASSROOM', 'VIRTUAL']); expect(count(db, 'live_session_links')).toBe(1);
    expect(count(db, 'announcements')).toBe(3); expect(count(db, 'job_aids')).toBe(2); expect(count(db, 'assignments')).toBe(6);
    expect(db.tab('announcements').some((a) => a.title === 'Demo environment')).toBe(true);
  });
  it('links the flagship courses to their catalogues and each path to its catalogues', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const cat = db.tab('catalogues').find((c) => c.code === FLAGSHIP[0]!.catalogue)!; const mine = db.tab('catalogue_modules').filter((x) => x.catalogue_id === cat.id);
    expect(mine.length > 0).toBe(true); expect(mine.some((x) => x.module_id === db.tab('modules').find((m) => m.title === FLAGSHIP[0]!.title)!.id)).toBe(true);
    expect(count(db, 'path_catalogues')).toBe(PATHS.reduce((a, p) => a + p.catalogues.length, 0));
  });
  it('adds the animated explainer to the Data Privacy course, with the right length', async () => {
    const db = seedFake(); await runDemo(db.client, 'add'); const ex = db.tab('module_explainers'); expect(ex.length).toBe(1);
    expect(ex[0]!.module_id).toBe(db.tab('modules').find((m) => m.title === FLAGSHIP.find((f) => f.code === 'F-DPS')!.title)!.id); expect(ex[0]!.seconds).toBe(totalSeconds(DPS_EXPLAINER)); expect(ex[0]!.reward_xp).toBe(25);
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
