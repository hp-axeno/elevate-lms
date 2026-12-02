import 'server-only';
import crypto from 'node:crypto';
import { supabaseAdmin } from './supabase/server';

export async function scimAuth(req: Request): Promise<{ orgId: string; defaultRole: string } | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || token.length < 24) return null;
  const db = supabaseAdmin();
  const { data: conns } = await db.from('connectors').select('id,org_id,config').eq('type', 'scim').eq('is_enabled', true);
  for (const c of conns ?? []) {
    const { data: s } = await db.from('connector_secrets').select('secrets').eq('connector_id', c.id).maybeSingle();
    const t = (s?.secrets as { token?: string } | null)?.token;
    if (t && t.length === token.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token))) return { orgId: c.org_id, defaultRole: c.config?.default_role || 'learner' };
  }
  return null;
}
export const scimUser = (p: { id: string; email: string; full_name: string; status: string; external_id: string | null; job_title: string | null; created_at: string }) => ({
  schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'], id: p.id, externalId: p.external_id ?? undefined, userName: p.email, active: p.status === 'active',
  name: { formatted: p.full_name }, displayName: p.full_name, title: p.job_title ?? undefined, emails: [{ value: p.email, primary: true, type: 'work' }], meta: { resourceType: 'User', created: p.created_at },
});
export const scimError = (status: number, detail: string) => Response.json({ schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'], status: String(status), detail }, { status, headers: { 'content-type': 'application/scim+json' } });
