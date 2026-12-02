import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { UsersAdmin } from './users-admin';

export const metadata = { title: 'Users' };
export default async function UsersPage() {
  const s = await requirePerm('users.manage');
  const sb = await supabaseServer();
  const [{ data: users }, { data: units }, { data: roles }, { data: mem }, { data: ur }, { data: lines }] = await Promise.all([
    sb.from('profiles').select('id,email,full_name,job_title,status,xp,level,last_active_on,created_at,employee_code').order('full_name'),
    sb.from('org_units').select('id,name,code,depth,parent_id,status').order('depth').order('name'),
    sb.from('roles').select('id,key,name,is_system,is_active,data_scope').order('name'),
    sb.from('unit_memberships').select('id,user_id,unit_id,is_primary,valid_from').is('valid_to', null),
    sb.from('user_roles').select('id,user_id,role_id,scope_unit_id,expires_at'),
    sb.from('reporting_lines').select('id,employee_id,manager_id,relation_type').is('valid_to', null),
  ]);
  return (
    <div>
      <PageHeader eyebrow="Identity" title="Users" subtitle="Create, invite or bulk import people. Assign units, multiple managers and any number of roles. Deactivated users keep their history." />
      <UsersAdmin users={(users ?? []) as never} units={(units ?? []) as never} roles={(roles ?? []) as never} memberships={(mem ?? []) as never} userRoles={(ur ?? []) as never} lines={(lines ?? []) as never}
        me={{ id: s.userId, orgId: s.profile.org_id, canRoles: s.perms.has('roles.manage'), canHierarchy: s.perms.has('hierarchy.manage') }} />
    </div>
  );
}
