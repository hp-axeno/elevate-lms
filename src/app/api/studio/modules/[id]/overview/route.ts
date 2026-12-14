import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { buildOverviewFromCourse, MIN_CONTENT_SCENES } from '@/lib/explainer/from-course';
import { saveOverview } from '@/lib/explainer/save';
import type { ModuleContent } from '@/lib/types';

export const runtime = 'nodejs';
/** Builds (or rebuilds) the quick overview of a course from its current draft scenes. Nothing is invented: it only re-uses the course's own text. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await assertPerm('content.create');
    const { id } = await params; const sb = await supabaseServer();
    const { data: m } = await sb.from('modules').select('id,title,status,draft_version_id').eq('id', id).maybeSingle();
    if (!m) throw new HttpError(404, 'Course not found');
    if (m.status === 'in_review') throw new HttpError(409, 'This course is in review and locked. Withdraw it to make changes.');
    const { data: v } = m.draft_version_id ? await sb.from('module_versions').select('content').eq('id', m.draft_version_id).maybeSingle() : { data: null };
    const content = v?.content as ModuleContent | undefined;
    if (!content || content.scorm) throw new HttpError(422, 'This course has no written scenes to build an overview from.');
    const def = buildOverviewFromCourse(m.title, content);
    if (!def) throw new HttpError(422, `There is not enough in this course yet. A quick overview needs at least ${MIN_CONTENT_SCENES} scenes with key points, steps, cards, comparisons or numbers.`);
    const { seconds } = await saveOverview(sb, { moduleId: m.id, orgId: s.profile.org_id, def });
    await sb.rpc('log_event', { p_action: 'ai_generate', p_entity_type: 'modules', p_entity_id: m.id, p_summary: 'Quick overview built from the course scenes', p_detail: null });
    return Response.json({ definition: def, seconds });
  } catch (e) { return jsonError(e); }
}
