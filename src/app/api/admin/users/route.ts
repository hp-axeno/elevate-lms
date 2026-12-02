import { z } from 'zod';
import { assertPerm, jsonError, HttpError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { importUsers } from '@/lib/users/import';
import { CreateUserSchema } from '@/lib/users/validation';

const Create = CreateUserSchema;
const Status = z.object({ action: z.literal('status'), user_id: z.string().uuid(), status: z.enum(['active', 'deactivated']) });
const Reset = z.object({ action: z.literal('reset'), user_id: z.string().uuid() });
const Body = z.discriminatedUnion('action', [Create, Status, Reset]);

export async function POST(req: Request) {
  try {
    const s = await assertPerm('users.manage');
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid request');
    const b = parsed.data;
    const db = supabaseAdmin();
    if (b.action === 'create') {
      const r = await importUsers(db, s.profile.org_id, [{ ...b, active: true }], { actor: s.userId, password: b.password });
      if (r.errors.length) throw new Error(r.errors[0]!.error);
      return Response.json({ ok: true, invited: !b.password });
    }
    const { data: target } = await db.from('profiles').select('org_id,email').eq('id', b.user_id).single();
    if (!target || target.org_id !== s.profile.org_id) throw new HttpError(404, 'User not found');
    if (b.action === 'status') {
      if (b.user_id === s.userId) throw new Error('You cannot deactivate yourself');
      await db.from('profiles').update({ status: b.status }).eq('id', b.user_id);
      // revoke sessions on deactivation (NF-33 lost device / leaver)
      if (b.status === 'deactivated') await db.auth.admin.updateUserById(b.user_id, { ban_duration: '876000h' });
      else await db.auth.admin.updateUserById(b.user_id, { ban_duration: 'none' });
      await db.rpc('log_event_as', { p_actor: s.userId, p_org: s.profile.org_id, p_action: b.status === 'active' ? 'reactivate' : 'deactivate', p_entity_type: 'profiles', p_entity_id: b.user_id, p_summary: target.email });
      return Response.json({ ok: true });
    }
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
    const { error } = await db.auth.resetPasswordForEmail(target.email, { redirectTo: `${site}/auth/callback?next=/reset-password` });
    if (error) throw error;
    await db.rpc('log_event_as', { p_actor: s.userId, p_org: s.profile.org_id, p_action: 'password_reset', p_entity_type: 'profiles', p_entity_id: b.user_id, p_summary: target.email });
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
