/**
 * Course templates (migration 0015) against a real Supabase stack: who can read and write, drafts, names, the 30 limit.
 * Run: npm run test:integration (needs a database with the demo personas).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_PASSWORD } from './demo-password';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const admin = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const clients: Record<string, SupabaseClient> = {};
async function as(name: string) {
  if (clients[name]) return clients[name]!;
  const c = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email: `${name}@elevatelms.com`, password: DEMO_PASSWORD });
  if (error) throw new Error(`${name}: ${error.message}`);
  clients[name] = c; return c;
}
const slots = [{ type: 'title', purpose: 'Open.', required: true }, { type: 'bullets', purpose: 'Points.', required: true }];
const tag = `T${Date.now()}`;
let ORG = '';

beforeAll(async () => { ORG = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id; for (const p of ['sanjay', 'neha', 'arjun']) await as(p); }, 60000);
afterAll(async () => { await admin.from('course_templates').delete().eq('org_id', ORG).like('name', `${tag}%`); });

describe('course templates and who may use them', () => {
  it('an admin can save a draft, and an author cannot see it', async () => {
    const { data, error } = await (await as('sanjay')).from('course_templates').insert({ org_id: ORG, name: `${tag} draft`, slots, published: false }).select('id').single();
    expect(error).toBeNull();
    const seen = await (await as('neha')).from('course_templates').select('id').eq('id', data!.id);
    expect(seen.data).toEqual([]);
  });
  it('an author sees a template once it is published, but cannot change it', async () => {
    const { data } = await (await as('sanjay')).from('course_templates').insert({ org_id: ORG, name: `${tag} live`, slots, published: true }).select('id').single();
    const seen = await (await as('neha')).from('course_templates').select('id').eq('id', data!.id);
    expect(seen.data).toHaveLength(1);
    const upd = await (await as('neha')).from('course_templates').update({ name: `${tag} hacked` }).eq('id', data!.id).select('id');
    expect(upd.data ?? []).toEqual([]);
    const del = await (await as('neha')).from('course_templates').delete().eq('id', data!.id).select('id');
    expect(del.data ?? []).toEqual([]);
  });
  it('an author cannot create a template', async () => {
    const { error } = await (await as('neha')).from('course_templates').insert({ org_id: ORG, name: `${tag} nope`, slots, published: true });
    expect(error).not.toBeNull();
  });
  it('a learner sees no templates at all', async () => {
    const { data } = await (await as('arjun')).from('course_templates').select('id').like('name', `${tag}%`);
    expect(data).toEqual([]);
  });
  it('the same name cannot be used twice, ignoring capital letters', async () => {
    const sb = await as('sanjay');
    await sb.from('course_templates').insert({ org_id: ORG, name: `${tag} Same`, slots });
    const { error } = await sb.from('course_templates').insert({ org_id: ORG, name: `${tag} same `, slots });
    expect(error?.code).toBe('23505');
  });
  it('rejects fewer than 2 scenes and more than 30', async () => {
    const sb = await as('sanjay');
    expect((await sb.from('course_templates').insert({ org_id: ORG, name: `${tag} one`, slots: [slots[0]] })).error?.code).toBe('23514');
    expect((await sb.from('course_templates').insert({ org_id: ORG, name: `${tag} many`, slots: Array.from({ length: 31 }, () => slots[0]) })).error?.code).toBe('23514');
  });
});
