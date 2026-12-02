import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { mimeFor } from '@/lib/scorm/manifest';

export const runtime = 'nodejs';
const Body = z.object({ chunks: z.array(z.object({ path: z.string().min(1).max(500), data: z.string(), first: z.boolean() })).min(1).max(200) });

/** Step 2: receives package files in base64 chunks (kept under serverless body limits). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await assertPerm('content.create');
    const { id } = await params;
    const db = supabaseAdmin();
    const { data: pkg } = await db.from('scorm_packages').select('org_id,created_by,created_at').eq('id', id).single();
    if (!pkg || pkg.org_id !== s.profile.org_id || pkg.created_by !== s.userId) throw new HttpError(403, 'Not your upload');
    if (Date.now() - new Date(pkg.created_at).getTime() > 6 * 3600_000) throw new HttpError(410, 'Upload session expired. Start the import again.');
    const b = Body.parse(await req.json());
    for (const c of b.chunks) {
      if (c.path.includes('..') || c.path.startsWith('/')) throw new HttpError(400, `Unsafe path: ${c.path}`);
      const { error } = await db.rpc('scorm_append_file', { p_package: id, p_path: c.path, p_mime: mimeFor(c.path), p_chunk: c.data, p_first: c.first });
      if (error) throw new Error(error.message);
    }
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
