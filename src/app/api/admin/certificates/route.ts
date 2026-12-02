import { z } from 'zod';
import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { readCertificateFile } from '@/lib/certificates/file-server';
import { DEFAULT_FIELDS } from '@/lib/certificates/render';

export const runtime = 'nodejs';
const Body = z.object({
  name: z.string().trim().min(2, 'Name the template (at least 2 characters).').max(120, 'Name must be 120 characters or fewer.'),
  page_size: z.enum(['A4_landscape', 'A4_portrait', 'Letter_landscape', 'Letter_portrait'], { errorMap: () => ({ message: 'Choose a page size.' }) }),
});

/** Create an uploaded-background template *with* its background in one request. The file is validated first, and if storing
 *  it fails the draft row is removed again, so a template without a background can never be left behind. */
export async function POST(req: Request) {
  let createdId: string | null = null; let orgId = '';
  try {
    const s = await assertPerm('templates.manage', 'content.create'); orgId = s.profile.org_id;
    const form = await req.formData();
    const parsed = Body.safeParse({ name: form.get('name'), page_size: form.get('page_size') });
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Invalid request');
    const { bytes, mime } = await readCertificateFile(form.get('file'));       // 413 / 415 / 422 before anything is created

    const sb = await supabaseServer();
    const { data: t, error: e1 } = await sb.from('certificate_templates')
      .insert({ org_id: orgId, name: parsed.data.name, kind: 'background', page_size: parsed.data.page_size, config: {}, fields: DEFAULT_FIELDS, background_mime: mime }).select('id').single();
    if (e1 || !t) throw new HttpError(e1?.message.includes('row-level') ? 403 : 400, e1?.message ?? 'Could not create the template');
    createdId = t.id;
    const { error: e2 } = await sb.from('certificate_template_files').upsert({ template_id: t.id, org_id: orgId, mime, data_base64: Buffer.from(bytes).toString('base64'), size_bytes: bytes.length, updated_at: new Date().toISOString() });
    if (e2) throw new Error(e2.message);
    return Response.json({ id: t.id, mime, size: bytes.length });
  } catch (e) {
    if (createdId) await supabaseAdmin().from('certificate_templates').delete().eq('id', createdId).eq('org_id', orgId);   // roll back: no orphan draft
    return jsonError(e);
  }
}
