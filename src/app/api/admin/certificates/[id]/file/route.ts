import { assertPerm, HttpError, jsonError } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { readCertificateFile } from '@/lib/certificates/file-server';

export const runtime = 'nodejs';
/** Upload the background (PDF / PNG / JPG) of a certificate template, or the logo of a designed one. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const s = await assertPerm('templates.manage', 'content.create');
    const { id } = await params; const sb = await supabaseServer();
    const { data: t } = await sb.from('certificate_templates').select('id,status').eq('id', id).maybeSingle();
    if (!t) throw new HttpError(404, 'Template not found');
    if (t.status === 'in_review') throw new HttpError(409, 'Withdraw the template from review before changing it');
    const { bytes, mime } = await readCertificateFile((await req.formData()).get('file'));
    const { error } = await sb.from('certificate_template_files').upsert({ template_id: id, org_id: s.profile.org_id, mime, data_base64: Buffer.from(bytes).toString('base64'), size_bytes: bytes.length, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    // a changed file is a content change: a published template goes back to draft for review
    await sb.from('certificate_templates').update({ background_mime: mime, ...(t.status === 'published' ? { status: 'draft' } : {}) }).eq('id', id);
    return Response.json({ mime, size: bytes.length });
  } catch (e) { return jsonError(e); }
}
