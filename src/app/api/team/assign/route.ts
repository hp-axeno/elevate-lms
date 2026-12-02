import { getSession, jsonError, HttpError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { AssignBody, firstIssue } from '@/lib/assignments';

/** Assign learning to people or a unit. Runs as the signed-in user, so the `assignments_insert` RLS policy still decides
 *  who is within the caller's hierarchy; this route adds input validation (notably: never an empty recipient list). */
export async function POST(req: Request) {
  try {
    const s = await getSession();
    if (!s) throw new HttpError(401, 'Not signed in');
    const parsed = AssignBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, firstIssue(parsed.error));
    const b = parsed.data;
    const base = {
      org_id: s.profile.org_id, item_type: b.item_type, item_id: b.item_id, is_mandatory: b.is_mandatory,
      due_at: b.due_date ? new Date(`${b.due_date}T23:59:00+05:30`).toISOString() : null, reason: b.reason?.trim() || null, assigned_by: s.userId,
    };
    const rows = b.target.type === 'unit'
      ? [{ ...base, target_type: 'unit', target_id: b.target.unit_id, include_descendants: true }]
      : [...new Set(b.target.user_ids)].map((id) => ({ ...base, target_type: 'user', target_id: id }));
    const { error } = await (await supabaseServer()).from('assignments').insert(rows);
    if (error) throw new HttpError(error.message.includes('row-level') ? 403 : 400, error.message.includes('row-level') ? 'You can only assign to people within your hierarchy.' : error.message);
    return Response.json({ ok: true, count: rows.length });
  } catch (e) { return jsonError(e); }
}
