import { supabaseAdmin, supabaseServer } from '@/lib/supabase/server';
import { mimeFor } from '@/lib/scorm/manifest';

export const runtime = 'nodejs';
/**
 * Serves SCORM package files from the same origin as the player, so content can reach window.API.
 * Every request is checked against the learner's access to the course.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ packageId: string; path: string[] }> }) {
  const { packageId, path } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(packageId)) return new Response('Not found', { status: 404 });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return new Response('Sign in required', { status: 401 });
  const { data: ok } = await sb.rpc('can_access_scorm_package', { p_package: packageId });
  if (!ok) return new Response('Forbidden', { status: 403 });
  const rel = path.map((p) => decodeURIComponent(p)).join('/');
  if (rel.includes('..')) return new Response('Bad path', { status: 400 });
  const { data: f } = await supabaseAdmin().from('scorm_files').select('mime,data').eq('package_id', packageId).eq('path', rel).maybeSingle();
  if (!f?.data) return new Response('Not found', { status: 404 });
  const hex = String(f.data); const body = Buffer.from(hex.startsWith('\\x') ? hex.slice(2) : hex, 'hex');
  return new Response(body, { headers: { 'content-type': f.mime || mimeFor(rel), 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff', 'content-length': String(body.length) } });
}
