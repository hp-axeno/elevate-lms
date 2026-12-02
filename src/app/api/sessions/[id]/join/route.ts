import { getSession, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The only place a meeting link is released: virtual session, not cancelled, user registered, inside the join window. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await getSession())) throw new HttpError(401, 'Not signed in');
    const { id } = await params; if (!UUID.test(id)) throw new HttpError(404, 'Session not found');
    const { data, error } = await (await supabaseServer()).rpc('get_session_join', { p_session: id });
    if (error || !data) throw new HttpError(/not found/i.test(error?.message ?? '') ? 404 : 403, error?.message ?? 'You cannot join this session');
    return Response.json({ url: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) { return jsonError(e); }
}
