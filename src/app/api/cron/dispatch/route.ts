import { authorizeCron } from '@/lib/cron';
import { supabaseAdmin } from '@/lib/supabase/server';
import { processNotifications, processOutbox } from '@/lib/connectors/dispatch';
export const maxDuration = 300;
/** Frequent: deliver email/push and forward domain events to connectors. */
export async function GET(req: Request) {
  if (!authorizeCron(req)) return new Response('Unauthorized', { status: 401 });
  const db = supabaseAdmin();
  const [delivery, events] = await Promise.all([processNotifications(db), processOutbox(db)]);
  return Response.json({ delivery, events });
}
