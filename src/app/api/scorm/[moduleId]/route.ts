import { assertPerm, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { buildScormPackage, type ScormStandard } from '@/lib/scorm/package';
import type { ModuleContent } from '@/lib/types';

export const runtime = 'nodejs';
export async function GET(req: Request, { params }: { params: Promise<{ moduleId: string }> }) {
  try {
    const s = await assertPerm('content.create', 'content.approve', 'content.publish');
    const { moduleId } = await params;
    const url = new URL(req.url);
    const std = (url.searchParams.get('standard') === '1.2' ? '1.2' : '2004') as ScormStandard;
    const sb = await supabaseServer();
    const { data: m } = await sb.from('modules').select('*').eq('id', moduleId).single();
    if (!m) throw new Error('Module not found');
    const versionId = url.searchParams.get('version') ?? m.published_version_id ?? m.draft_version_id;
    const { data: v } = await sb.from('module_versions').select('*').eq('id', versionId).eq('module_id', moduleId).single();
    if (!v) throw new Error('Version not found');
    const zip = await buildScormPackage({ id: m.id, title: m.title, description: m.description, version_no: v.version_no, pass_mark: m.pass_mark, content: v.content as ModuleContent,
      brand: { product_name: s.branding.product_name, colors: s.branding.colors, font_heading: s.branding.font_heading, font_body: s.branding.font_body, logo_url: s.branding.logo_url } }, std);
    await sb.rpc('log_event', { p_action: 'export', p_entity_type: 'modules', p_entity_id: m.id, p_summary: `SCORM ${std} export of v${v.version_no}`, p_detail: null });
    const name = `${m.title.replace(/[^\w]+/g, '-').toLowerCase()}-v${v.version_no}-scorm${std.replace('.', '')}.zip`;
    return new Response(Buffer.from(zip), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${name}"` } });
  } catch (e) { return jsonError(e); }
}
