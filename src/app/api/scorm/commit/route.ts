import { z } from 'zod';
import { jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';

export const runtime = 'nodejs';
const Body = z.object({ attempt: z.string().uuid(), data: z.record(z.unknown()), sessionSec: z.number().int().min(0).max(86400), finish: z.boolean() });
/** Used by the SCORM player when the page is closing (fetch keepalive): same RPC, same RLS as live commits. */
export async function POST(req: Request) {
  try {
    const b = Body.parse(JSON.parse(await req.text()));
    const { data, error } = await (await supabaseServer()).rpc('scorm_commit', { p_attempt: b.attempt, p_data: b.data, p_session_sec: b.sessionSec, p_finish: b.finish });
    if (error) throw new Error(error.message);
    return Response.json(data);
  } catch (e) { return jsonError(e); }
}
