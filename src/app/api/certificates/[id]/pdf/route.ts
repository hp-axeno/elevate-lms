import { jsonError, assertPerm, HttpError } from '@/lib/session';
import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { certificatePdf } from '@/lib/certificates/server';

export const runtime = 'nodejs';
/** Download an issued certificate as PDF. Visible to its owner and to people allowed to see that learner (RLS). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertPerm();
    const { id } = await params;
    const { data } = await (await supabaseServer()).from('user_certifications').select('id').eq('id', id).maybeSingle();
    if (!data) throw new HttpError(404, 'Certificate not found');
    const { pdf, name } = await certificatePdf(supabaseAdmin(), id);
    const inline = new URL(req.url).searchParams.get('inline') === '1';
    return new Response(Buffer.from(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${name}"`, 'cache-control': 'private, no-store' } });
  } catch (e) { return jsonError(e); }
}
