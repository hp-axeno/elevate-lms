import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { importUsers } from '@/lib/users/import';
import { ImportPasswordSchema } from '@/lib/users/validation';

export const maxDuration = 300;
const Row = z.object({ email: z.string(), full_name: z.string().default(''), job_title: z.string().optional(), unit_code: z.string().optional(), manager_email: z.string().optional(),
  second_manager_email: z.string().optional(), roles: z.string().optional(), employee_code: z.string().optional(), active: z.union([z.boolean(), z.string()]).optional() });
const Body = z.object({ rows: z.array(Row).max(5000), dryRun: z.boolean().default(true), deactivateMissing: z.boolean().default(false), password: ImportPasswordSchema });

export async function POST(req: Request) {
  try {
    const s = await assertPerm('users.manage');
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid request');
    const b = parsed.data;
    const rows = b.rows.map((r) => ({ ...r, active: typeof r.active === 'string' ? !/^(false|no|0|inactive)$/i.test(r.active) : r.active }));
    const res = await importUsers(supabaseAdmin(), s.profile.org_id, rows, { actor: s.userId, dryRun: b.dryRun, deactivateMissing: b.deactivateMissing, password: b.password });
    if (!b.dryRun) await supabaseAdmin().rpc('log_event_as', { p_actor: s.userId, p_org: s.profile.org_id, p_action: 'bulk_import', p_entity_type: 'profiles', p_entity_id: null, p_summary: `Imported: ${res.created} created, ${res.updated} updated, ${res.deactivated} deactivated, ${res.errors.length} errors` });
    return Response.json(res);
  } catch (e) { return jsonError(e); }
}
