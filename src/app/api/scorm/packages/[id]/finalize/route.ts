import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import type { ModuleContent } from '@/lib/types';

export const runtime = 'nodejs';
const Body = z.object({ description: z.string().max(2000).optional(), durationMin: z.number().int().min(1).max(600).optional(), passMark: z.number().int().min(0).max(100).optional() });

/** Step 3: checks every file arrived and attaches the package to a course (new or existing) as a new draft version. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await assertPerm('content.create');
    const { id } = await params; const b = Body.parse(await req.json().catch(() => ({})));
    const db = supabaseAdmin();
    const { data: pkg } = await db.from('scorm_packages').select('*').eq('id', id).single();
    if (!pkg || pkg.org_id !== s.profile.org_id || pkg.created_by !== s.userId) throw new HttpError(403, 'Not your upload');
    const { count } = await db.from('scorm_files').select('path', { count: 'exact', head: true }).eq('package_id', id);
    if ((count ?? 0) < pkg.file_count) throw new HttpError(409, `Only ${count} of ${pkg.file_count} files arrived. Please retry the upload.`);
    const { data: launch } = await db.from('scorm_files').select('path').eq('package_id', id).eq('path', pkg.launch_href.split(/[?#]/)[0]).maybeSingle();
    if (!launch) throw new HttpError(422, 'The launch file is missing from the upload');

    const sb = await supabaseServer();   // the author's own client: RLS applies to the course writes
    const scorm: NonNullable<ModuleContent['scorm']> = { package_id: id, version: pkg.version, title: pkg.title, launch: pkg.launch_href, sco_count: (pkg.scos as unknown[]).length, file_count: pkg.file_count };
    let moduleId: string = pkg.module_id;
    if (!moduleId) {
      const { data: m, error } = await sb.from('modules').insert({ org_id: s.profile.org_id, title: pkg.title, description: b.description ?? `Imported SCORM ${pkg.version} course.`, author_id: s.userId,
        status: 'draft', module_type: 'scorm', source: 'scorm_import', duration_min: b.durationMin ?? 20, pass_mark: b.passMark ?? (pkg.mastery_score != null ? Math.round(Number(pkg.mastery_score)) : 80), max_attempts: 0 }).select('id').single();
      if (error) throw new Error(error.message);
      moduleId = m.id;
      await db.from('scorm_packages').update({ module_id: moduleId }).eq('id', id);
      const { data: v, error: e2 } = await sb.from('module_versions').insert({ org_id: s.profile.org_id, module_id: moduleId, version_no: 1, created_by: s.userId, change_note: `Imported SCORM ${pkg.version} package`,
        content: { scenes: [], quiz: { questions: [] }, scorm } }).select('id').single();
      if (e2) throw new Error(e2.message);
      await sb.from('modules').update({ draft_version_id: v.id }).eq('id', moduleId);
    } else {
      const { data: m } = await sb.from('modules').select('draft_version_id,status').eq('id', moduleId).single();
      const { data: cur } = await sb.from('module_versions').select('id,is_locked,content,version_no').eq('id', m!.draft_version_id).single();
      const content = { ...(cur!.content as ModuleContent), scorm };
      if (cur!.is_locked) {
        const { data: max } = await sb.from('module_versions').select('version_no').eq('module_id', moduleId).order('version_no', { ascending: false }).limit(1).single();
        const { data: v, error } = await sb.from('module_versions').insert({ org_id: s.profile.org_id, module_id: moduleId, version_no: max!.version_no + 1, created_by: s.userId, change_note: `New SCORM package: ${pkg.title}`, content }).select('id').single();
        if (error) throw new Error(error.message);
        await sb.from('modules').update({ draft_version_id: v.id, module_type: 'scorm', ...(m!.status === 'published' ? {} : { status: 'draft' }) }).eq('id', moduleId);
      } else {
        const { error } = await sb.from('module_versions').update({ content, change_note: `SCORM package: ${pkg.title}` }).eq('id', cur!.id);
        if (error) throw new Error(error.message);
        await sb.from('modules').update({ module_type: 'scorm' }).eq('id', moduleId);
      }
    }
    await sb.rpc('log_event', { p_action: 'import', p_entity_type: 'modules', p_entity_id: moduleId, p_summary: `Imported SCORM ${pkg.version} package "${pkg.title}" (${pkg.file_count} files)`, p_detail: null });
    return Response.json({ moduleId });
  } catch (e) { return jsonError(e); }
}
