import { supabaseServer } from '@/lib/supabase/server';
import { z } from 'zod';
const Body = z.object({ action: z.enum(['export', 'print', 'view']), entity: z.string().max(80), summary: z.string().max(300) });
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid' }, { status: 400 });
  const sb = await supabaseServer();
  await sb.rpc('log_event', { p_action: parsed.data.action, p_entity_type: parsed.data.entity, p_entity_id: null, p_summary: parsed.data.summary, p_detail: null });
  return Response.json({ ok: true });
}
