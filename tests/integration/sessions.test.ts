/** Live sessions against the real stack (needs `npx supabase start` + migrations up to 0009 + seed):
 *  delivery mode constraint, registration rules (duplicates, capacity, cancelled, ended), join window and meeting-link secrecy. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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
let ORG = ''; const made: string[] = [];
const min = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
async function mk(o: { mode: 'VIRTUAL' | 'CLASSROOM'; startsInMin: number; lenMin?: number; capacity?: number; url?: string }) {
  const { data, error } = await admin.from('live_sessions').insert({ org_id: ORG, title: `IT ${o.mode} ${Math.random().toString(36).slice(2, 7)}`, starts_at: min(o.startsInMin), ends_at: min(o.startsInMin + (o.lenMin ?? 60)),
    capacity: o.capacity ?? 5, delivery_mode: o.mode, location: o.mode === 'CLASSROOM' ? 'Training room' : null }).select('id').single();
  expect(error).toBeNull(); made.push(data!.id);
  if (o.mode === 'VIRTUAL') await admin.from('live_session_links').insert({ session_id: data!.id, org_id: ORG, meeting_url: o.url ?? 'https://teams.microsoft.com/l/meetup-join/secret' });
  return data!.id as string;
}
const reg = (c: SupabaseClient, id: string, extra: Record<string, unknown> = {}) => c.rpc('register_session', { p_session: id, p_cancel: false, p_full_name: 'Test User', p_email: 'test@elevatelms.com', p_phone: '+91 98765 43210', p_notes: null, p_accessibility: null, ...extra });

beforeAll(async () => { ORG = (await admin.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id; for (const p of ['arjun', 'kavya', 'priya']) await as(p); }, 60000);
afterAll(async () => { if (made.length) await admin.from('live_sessions').delete().in('id', made); });

describe('delivery mode', () => {
  it('a session cannot hold both a venue and be virtual, and classroom needs a venue (DB constraint)', async () => {
    const bad1 = await admin.from('live_sessions').insert({ org_id: ORG, title: 'x', starts_at: min(60), ends_at: min(120), delivery_mode: 'VIRTUAL', location: 'Room 1' });
    expect(bad1.error).toBeTruthy();
    const bad2 = await admin.from('live_sessions').insert({ org_id: ORG, title: 'x', starts_at: min(60), ends_at: min(120), delivery_mode: 'CLASSROOM' });
    expect(bad2.error).toBeTruthy();
    const bad3 = await admin.from('live_sessions').insert({ org_id: ORG, title: 'x', starts_at: min(60), ends_at: min(120), delivery_mode: 'HYBRID', location: 'x' });
    expect(bad3.error).toBeTruthy();
  });
  it('learners cannot read meeting links directly', async () => {
    const id = await mk({ mode: 'VIRTUAL', startsInMin: 600 });
    expect((await (await as('arjun')).from('live_session_links').select('*').eq('session_id', id)).data).toEqual([]);
  });
});

describe('registration rules', () => {
  it('registers once; a second attempt is a duplicate', async () => {
    const id = await mk({ mode: 'CLASSROOM', startsInMin: 600 }); const c = await as('arjun');
    expect((await reg(c, id)).data).toBe('registered');
    const dup = await reg(c, id); expect(dup.error?.message).toMatch(/already registered/i);
    const row = (await admin.from('session_registrations').select('full_name,email,phone,status').eq('session_id', id).eq('user_id', ids.arjun!).single()).data!;
    expect(row).toEqual({ full_name: 'Test User', email: 'test@elevatelms.com', phone: '+91 98765 43210', status: 'registered' });
  });
  it('validates the form server-side', async () => {
    const id = await mk({ mode: 'CLASSROOM', startsInMin: 600 }); const c = await as('kavya');
    expect((await reg(c, id, { p_full_name: '' })).error?.message).toMatch(/full name/i);
    expect((await reg(c, id, { p_email: 'nope' })).error?.message).toMatch(/email/i);
    expect((await reg(c, id, { p_phone: 'abc' })).error?.message).toMatch(/phone/i);
  });
  it('enforces capacity: the next person is wait-listed, seat counts are visible to everyone, cancelling promotes', async () => {
    const id = await mk({ mode: 'CLASSROOM', startsInMin: 600, capacity: 1 });
    expect((await reg(await as('arjun'), id)).data).toBe('registered');
    expect((await reg(await as('kavya'), id)).data).toBe('waitlisted');
    const seats = (await (await as('priya')).from('session_seats').select('taken,waitlisted').eq('session_id', id).single()).data!;    // priya is not in arjun's/kavya's hierarchy view
    expect(seats).toEqual({ taken: 1, waitlisted: 1 });
    expect(((await (await as('arjun')).rpc('register_session', { p_session: id, p_cancel: true })).data)).toBe('cancelled');
    expect((await admin.from('session_registrations').select('status').eq('session_id', id).eq('user_id', ids.kavya!).single()).data!.status).toBe('registered');
  });
  it('blocks registration for cancelled and ended sessions', async () => {
    const cancelled = await mk({ mode: 'VIRTUAL', startsInMin: 600 });
    await admin.from('live_sessions').update({ status: 'cancelled' }).eq('id', cancelled);
    expect((await reg(await as('arjun'), cancelled)).error?.message).toMatch(/cancelled/i);
    const ended = await mk({ mode: 'VIRTUAL', startsInMin: -180, lenMin: 60 });
    expect((await reg(await as('arjun'), ended)).error?.message).toMatch(/ended/i);
  });
});

describe('join: the only way to a meeting link', () => {
  const join = async (who: string, id: string) => (await as(who)).rpc('get_session_join', { p_session: id });
  it('needs registration', async () => {
    const id = await mk({ mode: 'VIRTUAL', startsInMin: 5 });
    expect((await join('arjun', id)).error?.message).toMatch(/register/i);
  });
  it('is locked before the window opens (15 minutes before start)', async () => {
    const id = await mk({ mode: 'VIRTUAL', startsInMin: 120 }); await reg(await as('arjun'), id);
    expect((await join('arjun', id)).error?.message).toMatch(/15 minutes/);
  });
  it('returns the link inside the window, to registered users only', async () => {
    const id = await mk({ mode: 'VIRTUAL', startsInMin: 10, url: 'https://example.com/live' }); await reg(await as('arjun'), id);
    expect((await join('arjun', id)).data).toBe('https://example.com/live');
    expect((await join('kavya', id)).error).toBeTruthy();
  });
  it('never returns a link for classroom or cancelled sessions, or after the end', async () => {
    const room = await mk({ mode: 'CLASSROOM', startsInMin: 5 }); await reg(await as('arjun'), room);
    expect((await join('arjun', room)).error?.message).toMatch(/classroom/i);
    const v = await mk({ mode: 'VIRTUAL', startsInMin: 5 }); await reg(await as('arjun'), v);
    await admin.from('live_sessions').update({ status: 'cancelled' }).eq('id', v);
    expect((await join('arjun', v)).error?.message).toMatch(/cancelled/i);
    const over = await mk({ mode: 'VIRTUAL', startsInMin: -90, lenMin: 60 });
    await admin.from('session_registrations').insert({ session_id: over, user_id: ids.arjun!, org_id: ORG, status: 'registered' });
    expect((await join('arjun', over)).error?.message).toMatch(/ended/i);
  });
});
