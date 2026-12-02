import { assertPerm, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { toCsv } from '@/lib/utils';

export async function GET(req: Request) {
  try {
    await assertPerm('audit.view');
    const f = Object.fromEntries(new URL(req.url).searchParams);
    const sb = await supabaseServer();
    let q = sb.from('audit_logs').select('id,created_at,actor_email,action,entity_type,entity_id,summary,changed_fields,ip').order('id', { ascending: false }).limit(10000);
    if (f.from) q = q.gte('created_at', new Date(f.from).toISOString());
    if (f.to) q = q.lte('created_at', new Date(f.to + 'T23:59:59').toISOString());
    if (f.actor) q = q.eq('actor_id', f.actor); if (f.action) q = q.eq('action', f.action); if (f.entity) q = q.eq('entity_type', f.entity);
    if (f.q) { const s = f.q.replace(/[%,()]/g, ''); q = q.or(`summary.ilike.%${s}%,actor_email.ilike.%${s}%,entity_id.ilike.%${s}%`); }
    const { data, error } = await q; if (error) throw error;
    await sb.rpc('log_event', { p_action: 'export', p_entity_type: 'audit_logs', p_entity_id: null, p_summary: `Exported ${data?.length ?? 0} audit events`, p_detail: f });
    return new Response(toCsv((data ?? []) as Record<string, unknown>[]), { headers: { 'content-type': 'text/csv', 'content-disposition': `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"` } });
  } catch (e) { return jsonError(e); }
}
