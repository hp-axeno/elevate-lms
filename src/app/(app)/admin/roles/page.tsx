import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { RoleBuilder } from './role-builder';

export const metadata = { title: 'Roles & permissions' };
export default async function Roles() {
  const s = await requirePerm('roles.manage');
  const sb = await supabaseServer();
  const [{ data: roles }, { data: perms }, { data: rp }, { data: ur }, { data: paths }, { data: levels }] = await Promise.all([
    sb.from('roles').select('*').order('is_system', { ascending: false }).order('name'), sb.from('permissions').select('*').order('category'),
    sb.from('role_permissions').select('role_id,permission_code'), sb.from('user_roles').select('role_id'), sb.from('learning_paths').select('id,title'), sb.from('hierarchy_levels').select('depth,name').order('depth'),
  ]);
  const holders: Record<string, number> = {}; (ur ?? []).forEach((r) => (holders[r.role_id] = (holders[r.role_id] ?? 0) + 1));
  return (
    <div>
      <PageHeader eyebrow="Access control" title="Roles & permissions" subtitle="Build custom roles from a fixed permission list. Custom roles can never see beyond the hierarchy rules or hold administrator-only permissions — enforced in the database." />
      <RoleBuilder roles={(roles ?? []) as never} perms={(perms ?? []) as never} rp={rp ?? []} holders={holders} paths={paths ?? []} levels={levels ?? []} orgId={s.profile.org_id} />
    </div>
  );
}
