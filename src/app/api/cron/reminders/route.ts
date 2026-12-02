import { authorizeCron } from '@/lib/cron';
import { supabaseAdmin } from '@/lib/supabase/server';
import { processNotifications } from '@/lib/connectors/dispatch';
export const maxDuration = 300;
/** Daily: mandatory reminders & escalations (BRD §7.1), then delivery. */
export async function GET(req: Request) {
  if (!authorizeCron(req)) return new Response('Unauthorized', { status: 401 });
  const db = supabaseAdmin();
  const { data: n, error } = await db.rpc('run_reminders', {});
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const { data: orgs } = await db.from('organizations').select('id');
  for (const o of orgs ?? []) { const { data: users } = await db.from('profiles').select('id').eq('org_id', o.id).eq('status', 'active'); for (const u of users ?? []) await db.rpc('apply_enrollment_rules', { p_user: u.id }); }
  const delivery = await processNotifications(db);
  return Response.json({ reminders: n, delivery });
}
