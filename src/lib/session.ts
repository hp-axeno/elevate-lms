import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server';
import { mergeBranding, type Branding } from './branding';
import { getCachedBrandingRow } from './branding-cache';
import type { Permission, Profile } from './types';

export type Session = {
  userId: string; profile: Profile; perms: Set<Permission>; roles: { key: string; name: string }[];
  branding: Branding; isManager: boolean;
};

export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await supabaseServer();
  // The middleware has already checked this request's login with Supabase Auth (and refreshed it if needed),
  // so here the token is only read, not checked over the network a second time.
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return null;
  const [{ data: profile }, { data: perms }, { data: roles }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase.rpc('my_permissions'),
    supabase.from('user_roles').select('roles(key,name)').eq('user_id', userId),
  ]);
  if (!profile || profile.status !== 'active') return null;
  // Branding comes from the one-minute cache; if the cache cannot be used, fall back to the normal query.
  const brandRow = await getCachedBrandingRow(profile.org_id).catch(async () => (await supabase.from('org_branding').select('*').eq('org_id', profile.org_id).maybeSingle()).data);
  const permSet = new Set<Permission>((perms ?? []) as Permission[]);
  return {
    userId,
    profile: profile as Profile,
    perms: permSet,
    roles: ((roles ?? []) as unknown as { roles: { key: string; name: string } | null }[]).map((r) => r.roles!).filter(Boolean),
    branding: mergeBranding(brandRow as Partial<Branding> | null),
    isManager: permSet.has('reports.view'),
  };
});

export async function requireSession() {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}

export async function requirePerm(...anyOf: Permission[]) {
  const s = await requireSession();
  if (!anyOf.some((p) => s.perms.has(p))) redirect('/home?denied=1');
  return s;
}

/** For route handlers / server actions: returns the session or throws a 403-style error. */
export async function assertPerm(...anyOf: Permission[]) {
  const s = await getSession();
  if (!s) throw new HttpError(401, 'Not signed in');
  if (anyOf.length && !anyOf.some((p) => s.perms.has(p))) throw new HttpError(403, 'You do not have permission to do this');
  return s;
}

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

export function jsonError(e: unknown) {
  const status = e instanceof HttpError ? e.status : 400;
  const message = e instanceof Error ? e.message : 'Unexpected error';
  return Response.json({ error: message }, { status });
}
