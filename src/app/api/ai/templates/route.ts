import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { cleanTemplateInput } from '@/lib/ai/templates';
import { saveError } from '@/lib/ai/template-save';

/** Create an organisation template. Only people with ai.guardrails.manage; the database enforces the same rule. */
export async function POST(req: Request) {
  try {
    const s = await assertPerm('ai.guardrails.manage');
    const body = await req.json().catch(() => { throw new HttpError(400, 'The template could not be read.'); });
    const c = cleanTemplateInput(body);
    if (!c.ok) throw new HttpError(400, c.errors[0]!);
    const v = c.value;
    const { data, error } = await (await supabaseServer()).from('course_templates')
      .insert({ org_id: s.profile.org_id, name: v.name, best_for: v.bestFor, description: v.description, guidance: v.guidance, slots: v.slots, defaults: v.defaults, published: v.published }).select('id').single();
    if (error) throw saveError(error);
    return Response.json({ id: data.id }, { status: 201 });
  } catch (e) { return jsonError(e); }
}
