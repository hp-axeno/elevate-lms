import { getSession, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { validateRegistration } from '@/lib/sessions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Register (or wait-list) the signed-in user. Duplicate, capacity, cancelled and ended rules are enforced in register_session(). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await getSession())) throw new HttpError(401, 'Not signed in');
    const { id } = await params; if (!UUID.test(id)) throw new HttpError(404, 'Session not found');
    const v = validateRegistration(await req.json().catch(() => null));
    if (!v.ok) throw new HttpError(400, Object.values(v.errors)[0]!);
    const { data, error } = await (await supabaseServer()).rpc('register_session', { p_session: id, p_cancel: false,
      p_full_name: v.data.full_name, p_email: v.data.email, p_phone: v.data.phone || null, p_notes: v.data.notes || null, p_accessibility: v.data.accessibility || null });
    if (error) throw new HttpError(/already registered/i.test(error.message) ? 409 : /not found/i.test(error.message) ? 404 : 400, error.message);
    return Response.json({ status: data });
  } catch (e) { return jsonError(e); }
}
/** Cancel the signed-in user's registration. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await getSession())) throw new HttpError(401, 'Not signed in');
    const { id } = await params; if (!UUID.test(id)) throw new HttpError(404, 'Session not found');
    const { data, error } = await (await supabaseServer()).rpc('register_session', { p_session: id, p_cancel: true });
    if (error) throw new HttpError(400, error.message);
    return Response.json({ status: data });
  } catch (e) { return jsonError(e); }
}
