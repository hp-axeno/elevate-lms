/** Explainer progress and rewards against the real stack (needs migrations up to 0011 + the seed or demo kit).
 *  Progress is computed in SQL from the watched flags; XP and the badge are awarded once; learners cannot write progress directly. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_PASSWORD } from './demo-password';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!; const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
let ORG = '', MODULE = '', ARJUN = '', arjun: SupabaseClient, BADGE = ''; const SECONDS = 100;
const flags = (ones: number) => '1'.repeat(ones) + '0'.repeat(SECONDS - ones);
const save = (f: string) => arjun.rpc('explainer_save', { p_module: MODULE, p_flags: f, p_location: 'scene:2|t:4', p_session_sec: 30 });

beforeAll(async () => {
  ORG = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
  arjun = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await arjun.auth.signInWithPassword({ email: 'arjun@elevatelms.com', password: DEMO_PASSWORD }); if (error) throw error; ARJUN = data.user!.id;
  const m = await admin.from('modules').select('id').eq('org_id', ORG).limit(1).single(); MODULE = m.data!.id;
  await admin.from('explainer_progress').delete().eq('module_id', MODULE).eq('user_id', ARJUN);
  await admin.from('xp_ledger').delete().eq('user_id', ARJUN).eq('ref_type', 'explainer');
  const b = await admin.from('badges').upsert({ org_id: ORG, key: 'explainer_watcher', name: 'Overview Watcher', criteria: { type: 'course' }, xp_reward: 0 }, { onConflict: 'org_id,key' }).select('id').single(); BADGE = b.data!.id;
  await admin.from('user_badges').delete().eq('user_id', ARJUN).eq('badge_id', BADGE);
  const ex = await admin.from('module_explainers').upsert({ module_id: MODULE, org_id: ORG, definition: { version: 1, title: 'Test', language: 'en', scenes: [] }, seconds: SECONDS, reward_xp: 25, badge_key: 'explainer_watcher', enabled: true }); expect(ex.error).toBeNull();
}, 60000);
afterAll(async () => { await admin.from('module_explainers').delete().eq('module_id', MODULE); await admin.from('explainer_progress').delete().eq('module_id', MODULE); await admin.from('xp_ledger').delete().eq('ref_type', 'explainer').eq('ref_id', MODULE); });

describe('explainer progress and rewards', () => {
  it('computes progress in SQL and does not reward below 90%', async () => {
    const r = await save(flags(60)); expect(r.error).toBeNull(); expect(Number(r.data.progress)).toBe(0.6); expect(r.data.completed).toBe(false); expect(r.data.rewarded).toBe(false);
    expect(((await admin.from('xp_ledger').select('id').eq('user_id', ARJUN).eq('ref_type', 'explainer').eq('ref_id', MODULE)).data ?? []).length).toBe(0);
  });
  it('rewards XP and the badge exactly once at 90%', async () => {
    const r = await save(flags(90)); expect(r.data.completed).toBe(true); expect(r.data.rewarded).toBe(true); expect(r.data.xp).toBe(25);
    const again = await save(flags(100)); expect(again.data.completed).toBe(true); expect(again.data.rewarded).toBe(false);
    expect(((await admin.from('xp_ledger').select('points').eq('user_id', ARJUN).eq('ref_type', 'explainer').eq('ref_id', MODULE)).data ?? []).length).toBe(1);
    expect(((await admin.from('user_badges').select('badge_id').eq('user_id', ARJUN).eq('badge_id', BADGE)).data ?? []).length).toBe(1);
  });
  it('watching never completes the course', async () => { expect(((await admin.from('module_attempts').select('id').eq('user_id', ARJUN).eq('module_id', MODULE).eq('success_status', 'passed')).data ?? []).length).toBe(0); });
  it('rejects invalid flags and unknown courses', async () => {
    expect((await save('12abc')).error).toBeTruthy(); expect((await arjun.rpc('explainer_save', { p_module: '00000000-0000-0000-0000-000000000000', p_flags: flags(10), p_location: '', p_session_sec: 1 })).error).toBeTruthy();
  });
  it('a learner cannot write progress or rewards directly (only through explainer_save)', async () => {
    const w = await arjun.from('explainer_progress').update({ progress: 1, rewarded_at: null }).eq('module_id', MODULE).eq('user_id', ARJUN).select(); expect((w.data ?? []).length).toBe(0);
    const i = await arjun.from('explainer_progress').insert({ module_id: MODULE, user_id: ARJUN, org_id: ORG, flags: flags(100), progress: 1 }); expect(i.error).toBeTruthy();
    const e = await arjun.from('module_explainers').update({ reward_xp: 1000 }).eq('module_id', MODULE).select(); expect((e.data ?? []).length).toBe(0);
  });
  it('a learner only sees their own progress', async () => { const mine = (await arjun.from('explainer_progress').select('user_id').eq('module_id', MODULE)).data ?? []; expect(mine.every((r) => r.user_id === ARJUN)).toBe(true); });
});
