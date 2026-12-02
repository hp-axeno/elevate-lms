import { scimAuth, scimError, scimUser } from '@/lib/scim';
import { supabaseAdmin } from '@/lib/supabase/server';

async function load(orgId: string, id: string) { const { data } = await supabaseAdmin().from('profiles').select('*').eq('org_id', orgId).eq('id', id).maybeSingle(); return data; }
async function setActive(id: string, active: boolean) {
  const db = supabaseAdmin();
  await db.from('profiles').update({ status: active ? 'active' : 'deactivated' }).eq('id', id);
  await db.auth.admin.updateUserById(id, { ban_duration: active ? 'none' : '876000h' });
}
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await scimAuth(req); if (!a) return scimError(401, 'Invalid token');
  const p = await load(a.orgId, (await params).id); if (!p) return scimError(404, 'Not found');
  return Response.json(scimUser(p), { headers: { 'content-type': 'application/scim+json' } });
}
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await scimAuth(req); if (!a) return scimError(401, 'Invalid token');
  const { id } = await params; const p = await load(a.orgId, id); if (!p) return scimError(404, 'Not found');
  const b = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const op of b?.Operations ?? []) {
    const val = op.value; const path = String(op.path ?? '').toLowerCase();
    if (path === 'active' || (typeof val === 'object' && val && 'active' in val)) await setActive(id, String(path === 'active' ? val : val.active) !== 'false');
    if (path === 'displayname' || val?.displayName) patch.full_name = path === 'displayname' ? val : val.displayName;
    if (path === 'title' || val?.title) patch.job_title = path === 'title' ? val : val.title;
  }
  if (Object.keys(patch).length) await supabaseAdmin().from('profiles').update(patch).eq('id', id);
  return Response.json(scimUser((await load(a.orgId, id))!), { headers: { 'content-type': 'application/scim+json' } });
}
export const PUT = PATCH;
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await scimAuth(req); if (!a) return scimError(401, 'Invalid token');
  const { id } = await params; const p = await load(a.orgId, id); if (!p) return scimError(404, 'Not found');
  await setActive(id, false); // deactivate, never delete: history stays in reports (HA-9)
  return new Response(null, { status: 204 });
}
