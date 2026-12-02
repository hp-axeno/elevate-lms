import { z } from 'zod';
import { assertPerm, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
export async function POST(req: Request) {
  try {
    const s = await assertPerm('settings.manage');
    const { days } = z.object({ days: z.number().int().min(365) }).parse(await req.json());
    const { data, error } = await supabaseAdmin().rpc('purge_audit_logs', { p_org: s.profile.org_id, p_older_than_days: days });
    if (error) throw error; return Response.json({ purged: data });
  } catch (e) { return jsonError(e); }
}
