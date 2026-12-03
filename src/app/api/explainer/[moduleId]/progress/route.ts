import { z } from 'zod';
import { getSession, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { parseSuspend } from '@/lib/explainer/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Body = z.object({ location: z.string().max(60).default(''), suspend_data: z.string().max(4000), session_sec: z.number().int().min(0).max(86400).default(0) });
/** Save quick overview progress (the host acts as the LMS for the SCORM player). Progress and the XP/badge reward are decided in SQL by explainer_save(). */
export async function POST(req: Request, { params }: { params: Promise<{ moduleId: string }> }) {
  try {
    if (!(await getSession())) throw new HttpError(401, 'Not signed in');
    const { moduleId } = await params; if (!UUID.test(moduleId)) throw new HttpError(404, 'Course not found');
    const b = Body.safeParse(await req.json().catch(() => null)); if (!b.success) throw new HttpError(400, 'Invalid progress data');
    const flags = parseSuspend(b.data.suspend_data); if (!flags) throw new HttpError(400, 'Invalid progress data');
    const { data, error } = await (await supabaseServer()).rpc('explainer_save', { p_module: moduleId, p_flags: flags, p_location: b.data.location, p_session_sec: b.data.session_sec });
    if (error) throw new HttpError(/no explainer/i.test(error.message) ? 404 : 400, /no explainer/i.test(error.message) ? 'This course has no quick overview' : error.message);
    return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) { return jsonError(e); }
}
