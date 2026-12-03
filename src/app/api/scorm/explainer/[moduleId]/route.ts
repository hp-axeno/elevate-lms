import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { ExplainerSchema } from '@/lib/explainer/types';
import { buildExplainerPackage, type Std } from '@/lib/explainer/package';

export const runtime = 'nodejs';
/** Download the quick overview as a SCORM content object (1.2 or 2004): imsmanifest.xml, overview.html, overview.js, captions.vtt. */
export async function GET(req: Request, { params }: { params: Promise<{ moduleId: string }> }) {
  try {
    await assertPerm('content.create', 'content.approve', 'content.publish');
    const { moduleId } = await params; const std: Std = new URL(req.url).searchParams.get('standard') === '1.2' ? '1.2' : '2004'; const sb = await supabaseServer();
    const [{ data: m }, { data: ex }] = await Promise.all([sb.from('modules').select('id,title,slug').eq('id', moduleId).maybeSingle(), sb.from('module_explainers').select('definition').eq('module_id', moduleId).maybeSingle()]);
    if (!m || !ex) throw new HttpError(404, 'This course has no quick overview');
    const def = ExplainerSchema.safeParse(ex.definition); if (!def.success) throw new HttpError(422, 'The quick overview definition is not valid');
    const zip = await buildExplainerPackage(def.data, std, m.id);
    await sb.rpc('log_event', { p_action: 'export', p_entity_type: 'modules', p_entity_id: m.id, p_summary: `Quick overview SCORM ${std} export`, p_detail: null });
    const name = `${(m.slug ?? m.title).replace(/[^\w]+/g, '-').toLowerCase()}-quick-overview-scorm${std.replace('.', '')}.zip`;
    return new Response(Buffer.from(zip), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${name}"` } });
  } catch (e) { return jsonError(e); }
}
