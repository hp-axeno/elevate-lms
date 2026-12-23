import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { discardVerdict } from '@/lib/ai/discard';

export const runtime = 'nodejs';
const Body = z.object({ moduleId: z.string().uuid() });

/** Throws away an AI-generated course that is still a draft: the course, its versions and the instructions stored for it. */
export async function POST(req: Request) {
  try {
    const s = await assertPerm('content.create', 'content.approve', 'content.archive');
    const { moduleId } = Body.parse(await req.json());
    const db = supabaseAdmin();
    const { data: m, error } = await db.from('modules').select('id,title,status,source,published_version_id,author_id,org_id').eq('id', moduleId).maybeSingle();
    if (error) throw new HttpError(503, 'The course could not be read. Please try again.');
    const v = discardVerdict(m, { userId: s.userId, orgId: s.profile.org_id, perms: s.perms });
    if (!v.ok) throw new HttpError(v.status, v.message);
    // The record comes first: if it cannot be written, nothing is deleted.
    const { error: le } = await db.rpc('log_event_as', { p_actor: s.userId, p_org: s.profile.org_id, p_action: 'ai_draft_discard', p_entity_type: 'modules', p_entity_id: moduleId, p_summary: `Discarded the AI draft "${String(m!.title).slice(0, 120)}"` });
    if (le) throw new HttpError(503, 'The discard could not be recorded, so nothing was deleted. Please try again.');
    // Scoped to this one draft, so even a race with a publish cannot delete a live course.
    const { data: gone, error: de } = await db.from('modules').delete().eq('id', moduleId).eq('org_id', s.profile.org_id).eq('status', 'draft').is('published_version_id', null).select('id');
    if (de) throw new HttpError(503, 'The draft could not be deleted. Please try again.');
    if (!gone?.length) throw new HttpError(409, 'This course is no longer a draft, so it was not deleted. Refresh the page.');
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
