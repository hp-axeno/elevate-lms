import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { validateSession } from '@/lib/sessions';

/** Schedule a session. The delivery mode decides which of location / meeting link is stored; the other must be empty. */
export async function POST(req: Request) {
  let createdId: string | null = null;
  try {
    const s = await assertPerm('sessions.manage');
    const v = validateSession(await req.json().catch(() => null), { requireFuture: true });
    if (!v.ok) throw new HttpError(400, Object.values(v.errors)[0]!);
    const b = v.data; const sb = await supabaseServer();
    const { data, error } = await sb.from('live_sessions').insert({
      org_id: s.profile.org_id, module_id: b.module_id || null, title: b.title, description: b.description ?? '', starts_at: b.starts_at, ends_at: b.ends_at, capacity: b.capacity,
      delivery_mode: b.delivery_mode, location: b.delivery_mode === 'CLASSROOM' ? b.location!.trim() : null, created_by: s.userId, instructor_id: s.userId }).select('id').single();
    if (error || !data) throw new HttpError(400, error?.message ?? 'Could not schedule the session');
    createdId = data.id;
    if (b.delivery_mode === 'VIRTUAL') {
      const { error: e2 } = await sb.from('live_session_links').insert({ session_id: data.id, org_id: s.profile.org_id, meeting_url: b.meeting_url!.trim() });
      if (e2) throw new HttpError(400, e2.message);
    }
    return Response.json({ id: data.id });
  } catch (e) {
    if (createdId) { try { await (await supabaseServer()).from('live_sessions').delete().eq('id', createdId); } catch { /* best effort rollback */ } }
    return jsonError(e);
  }
}
