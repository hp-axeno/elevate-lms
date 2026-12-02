import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { validateSession } from '@/lib/sessions';

const Cancel = z.object({ action: z.literal('cancel') });
/** Update a session (same validation as create) or cancel it. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await assertPerm('sessions.manage'); const { id } = await params; const sb = await supabaseServer();
    const body = await req.json().catch(() => null);
    if (Cancel.safeParse(body).success) {
      const { data, error } = await sb.rpc('cancel_session', { p_session: id });
      if (error) throw new HttpError(400, error.message);
      return Response.json({ ok: true, notified: data });
    }
    const { data: cur } = await sb.from('live_sessions').select('id,status').eq('id', id).maybeSingle();
    if (!cur) throw new HttpError(404, 'Session not found');
    if (cur.status === 'cancelled') throw new HttpError(409, 'A cancelled session cannot be edited');
    const v = validateSession(body);
    if (!v.ok) throw new HttpError(400, Object.values(v.errors)[0]!);
    const b = v.data;
    const { error } = await sb.from('live_sessions').update({
      module_id: b.module_id || null, title: b.title, description: b.description ?? '', starts_at: b.starts_at, ends_at: b.ends_at, capacity: b.capacity,
      delivery_mode: b.delivery_mode, location: b.delivery_mode === 'CLASSROOM' ? b.location!.trim() : null }).eq('id', id);
    if (error) throw new HttpError(400, error.message);
    if (b.delivery_mode === 'VIRTUAL') {
      const { error: e2 } = await sb.from('live_session_links').upsert({ session_id: id, org_id: s.profile.org_id, meeting_url: b.meeting_url!.trim() });
      if (e2) throw new HttpError(400, e2.message);
    } else await sb.from('live_session_links').delete().eq('session_id', id);     // a classroom session never keeps a link
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
