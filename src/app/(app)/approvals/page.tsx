import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { Inbox } from './inbox';

export const metadata = { title: 'Approvals' };
export default async function Approvals() {
  const s = await requirePerm('content.approve', 'content.create');
  const sb = await supabaseServer();
  const [{ data: tasks }, { data: instances }] = await Promise.all([
    sb.from('workflow_tasks').select('*, workflow_instances(id,entity_type,entity_id,entity_label,started_by,started_at,status,context)').order('created_at', { ascending: false }).limit(100),
    sb.from('workflow_instances').select('id,entity_type,entity_id,entity_label,status,started_at,started_by').order('started_at', { ascending: false }).limit(30),
  ]);
  const ids = [...new Set([...(tasks ?? []).map((t) => (t.workflow_instances as { started_by: string }).started_by), ...(instances ?? []).map((i) => i.started_by)])];
  const { data: ppl } = ids.length ? await sb.from('people_directory').select('id,full_name').in('id', ids) : { data: [] };
  const { data: roles } = await sb.from('user_roles').select('roles(key)').eq('user_id', s.userId);
  return (
    <div>
      <PageHeader eyebrow="Workflow" title="Approvals" subtitle="Review, approve or request changes. Nothing reaches learners until the workflow publishes it." />
      <Inbox tasks={(tasks ?? []) as never} instances={(instances ?? []) as never} people={Object.fromEntries((ppl ?? []).map((p) => [p.id, p.full_name]))}
        me={s.userId} myRoles={(roles ?? []).map((r) => (r.roles as unknown as { key: string }).key)} />
    </div>
  );
}
