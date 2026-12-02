import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { parseManifest } from '@/lib/scorm/manifest';

export const runtime = 'nodejs';
const Body = z.object({
  manifest: z.string().min(20).max(2_000_000), title: z.string().max(200).optional(), moduleId: z.string().uuid().nullish(),
  files: z.array(z.object({ path: z.string().min(1).max(500), size: z.number().int().nonnegative() })).min(1).max(20000),
});
const MAX_TOTAL = 500 * 1024 * 1024;

/** Step 1 of a SCORM import: validate the manifest and create the package (files follow in chunks). */
export async function POST(req: Request) {
  try {
    const s = await assertPerm('content.create');
    const b = Body.parse(await req.json());
    const m = parseManifest(b.manifest);
    const paths = new Set(b.files.map((f) => f.path));
    const missing = m.scos.filter((x) => !paths.has(x.href.split(/[?#]/)[0]!));
    if (missing.length) throw new HttpError(422, `The package is missing its launch file: ${missing[0]!.href}`);
    const size = b.files.reduce((a, f) => a + f.size, 0);
    if (size > MAX_TOTAL) throw new HttpError(413, 'Packages larger than 500 MB are not supported');
    const db = supabaseAdmin(); const org = s.profile.org_id;
    let moduleId = b.moduleId ?? null;
    if (moduleId) {
      const { data } = await (await supabaseServer()).from('modules').select('id,status').eq('id', moduleId).maybeSingle();
      if (!data) throw new HttpError(404, 'Course not found');
      if (data.status === 'in_review') throw new HttpError(409, 'Withdraw the course from review before replacing its package');
    }
    const title = (b.title?.trim() || m.title).slice(0, 200);
    const { data: pkg, error } = await db.from('scorm_packages').insert({ org_id: org, module_id: moduleId, version: m.version, title, launch_href: m.launch, launch_params: m.scos[0]!.parameters ?? null,
      scos: m.scos, mastery_score: m.mastery, storage: 'database', file_count: b.files.length, size_bytes: size, created_by: s.userId }).select('id').single();
    if (error) throw new Error(error.message);
    return Response.json({ packageId: pkg.id, version: m.version, edition: m.edition, title, scos: m.scos, mastery: m.mastery });
  } catch (e) { return jsonError(e); }
}
