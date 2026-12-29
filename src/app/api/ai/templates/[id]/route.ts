import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { cleanTemplateInput } from '@/lib/ai/templates';
import { saveError } from '@/lib/ai/template-save';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Ctx = { params: Promise<{ id: string }> };

/** Save changes to a template, or only switch it between draft and published (send just { published }). */
export async function PUT(req: Request, { params }: Ctx) {
  try {
    const s = await assertPerm('ai.guardrails.manage');
    const { id } = await params;
    if (!ID.test(id)) throw new HttpError(404, 'Template not found.');
    const body = await req.json().catch(() => { throw new HttpError(400, 'The template could not be read.'); });
    const sb = await supabaseServer();
    let patch: Record<string, unknown>;
    if (body && typeof body === 'object' && Object.keys(body).length === 1 && typeof (body as { published?: unknown }).published === 'boolean') patch = { published: (body as { published: boolean }).published };
    else {
      const c = cleanTemplateInput(body);
      if (!c.ok) throw new HttpError(400, c.errors[0]!);
      const v = c.value;
      patch = { name: v.name, best_for: v.bestFor, description: v.description, guidance: v.guidance, slots: v.slots, defaults: v.defaults, published: v.published };
    }
    const { data, error } = await sb.from('course_templates').update(patch).eq('id', id).eq('org_id', s.profile.org_id).select('id');
    if (error) throw saveError(error);
    if (!data?.length) throw new HttpError(404, 'Template not found.');
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}

/** Delete a template. Courses already built from it keep their own report, so they do not change. */
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const s = await assertPerm('ai.guardrails.manage');
    const { id } = await params;
    if (!ID.test(id)) throw new HttpError(404, 'Template not found.');
    const { data, error } = await (await supabaseServer()).from('course_templates').delete().eq('id', id).eq('org_id', s.profile.org_id).select('id');
    if (error) throw new HttpError(500, 'The template could not be deleted. Please try again.');
    if (!data?.length) throw new HttpError(404, 'Template not found.');
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
