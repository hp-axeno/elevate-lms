import { authorizeCron } from '@/lib/cron';
import { supabaseAdmin } from '@/lib/supabase/server';
/** Frequent: start/close competitions on time (CP-7), expire challenges. */
export async function GET(req: Request) {
  if (!authorizeCron(req)) return new Response('Unauthorized', { status: 401 });
  const { data, error } = await supabaseAdmin().rpc('run_competition_scheduler', {});
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ changed: data });
}
