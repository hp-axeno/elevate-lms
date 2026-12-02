import { assertPerm, jsonError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { loadTemplate } from '@/lib/certificates/server';
import { renderCertificate, SAMPLE_DATA } from '@/lib/certificates/render';

export const runtime = 'nodejs';
/** Renders a certificate template with sample data (?draft=1 shows unsaved-for-review changes). */
export async function GET(req: Request, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const s = await assertPerm('templates.manage', 'content.create', 'content.approve');
    const { templateId } = await params;
    const draft = new URL(req.url).searchParams.get('draft') === '1';
    const { row, asset } = await loadTemplate(supabaseAdmin(), templateId, s.profile.org_id, draft);
    const pdf = await renderCertificate(row, SAMPLE_DATA, asset);
    return new Response(Buffer.from(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': 'inline; filename="certificate-preview.pdf"', 'cache-control': 'no-store' } });
  } catch (e) { return jsonError(e); }
}
