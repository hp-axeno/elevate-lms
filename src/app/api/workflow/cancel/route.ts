import { z } from 'zod';
import { assertPerm, jsonError, HttpError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { cancelWorkflow } from '@/lib/workflow/runtime';

export async function POST(req: Request) {
  try {
    const s = await assertPerm();
    const { instanceId } = z.object({ instanceId: z.string().uuid() }).parse(await req.json());
    const db = supabaseAdmin();
    const { data: inst } = await db.from('workflow_instances').select('started_by,org_id').eq('id', instanceId).single();
    if (!inst || inst.org_id !== s.profile.org_id || (inst.started_by !== s.userId && !s.perms.has('workflows.manage'))) throw new HttpError(403, 'Only the submitter or a workflow admin can withdraw');
    await cancelWorkflow(db, instanceId, s.userId);
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
