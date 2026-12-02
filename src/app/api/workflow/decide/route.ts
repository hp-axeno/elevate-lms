import { z } from 'zod';
import { assertPerm, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { decideTask } from '@/lib/workflow/runtime';

const Body = z.object({ taskId: z.string().uuid(), decision: z.enum(['approved', 'rejected', 'changes']), comment: z.string().max(2000).optional() });
export async function POST(req: Request) {
  try {
    const s = await assertPerm();
    const b = Body.parse(await req.json());
    const r = await decideTask(supabaseAdmin(), { taskId: b.taskId, userId: s.userId, decision: b.decision, comment: b.comment });
    return Response.json(r);
  } catch (e) { return jsonError(e); }
}
