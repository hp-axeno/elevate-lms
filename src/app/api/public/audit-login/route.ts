import { supabaseServer } from '@/lib/supabase/server';
export async function POST() {
  const sb = await supabaseServer();
  await sb.rpc('log_event', { p_action: 'login', p_entity_type: 'session', p_entity_id: null, p_summary: 'Signed in', p_detail: null });
  return Response.json({ ok: true });
}
