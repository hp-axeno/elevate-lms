import { scimAuth, scimError, scimUser } from '@/lib/scim';
import { supabaseAdmin } from '@/lib/supabase/server';
import { importUsers } from '@/lib/users/import';

export async function GET(req: Request) {
  const a = await scimAuth(req); if (!a) return scimError(401, 'Invalid token');
  const url = new URL(req.url); const filter = url.searchParams.get('filter') ?? '';
  const start = Math.max(Number(url.searchParams.get('startIndex') ?? 1), 1); const count = Math.min(Number(url.searchParams.get('count') ?? 100), 200);
  let q = supabaseAdmin().from('profiles').select('*', { count: 'exact' }).eq('org_id', a.orgId).order('created_at').range(start - 1, start - 2 + count);
  const m = filter.match(/userName eq "([^"]+)"/i); if (m) q = q.eq('email', m[1]!.toLowerCase());
  const e = filter.match(/externalId eq "([^"]+)"/i); if (e) q = q.eq('external_id', e[1]!);
  const { data, count: total } = await q;
  return Response.json({ schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'], totalResults: total ?? 0, startIndex: start, itemsPerPage: data?.length ?? 0, Resources: (data ?? []).map(scimUser) }, { headers: { 'content-type': 'application/scim+json' } });
}

export async function POST(req: Request) {
  const a = await scimAuth(req); if (!a) return scimError(401, 'Invalid token');
  const b = await req.json().catch(() => null);
  const email = (b?.userName ?? b?.emails?.[0]?.value ?? '').toLowerCase();
  if (!email) return scimError(400, 'userName is required');
  const db = supabaseAdmin();
  const { data: exists } = await db.from('profiles').select('id').eq('org_id', a.orgId).eq('email', email).maybeSingle();
  if (exists) return scimError(409, 'User already exists');
  const r = await importUsers(db, a.orgId, [{ email, full_name: b?.displayName ?? b?.name?.formatted ?? [b?.name?.givenName, b?.name?.familyName].filter(Boolean).join(' ') ?? email, job_title: b?.title, roles: a.defaultRole, active: b?.active !== false }], { actor: null });
  if (r.errors.length) return scimError(400, r.errors[0]!.error);
  const { data: p } = await db.from('profiles').select('*').eq('org_id', a.orgId).eq('email', email).single();
  if (b?.externalId) await db.from('profiles').update({ external_id: b.externalId }).eq('id', p!.id);
  return Response.json(scimUser({ ...p!, external_id: b?.externalId ?? null }), { status: 201, headers: { 'content-type': 'application/scim+json' } });
}
