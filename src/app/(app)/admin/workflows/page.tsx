import Link from 'next/link';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, StatusPill } from '@/components/ui';
import { entityLabel } from '@/lib/workflow/entities';
import { NewWorkflow, WorkflowRowActions } from './new-workflow';
import { fmtDateTime } from '@/lib/utils';

export const metadata = { title: 'Workflows' };
export default async function Workflows() {
  const s = await requirePerm('workflows.manage');
  const sb = await supabaseServer();
  const [{ data: defs }, { data: inst }] = await Promise.all([
    sb.from('workflow_definitions').select('*').order('entity_type').order('is_default', { ascending: false }).order('name'),
    sb.from('workflow_instances').select('definition_id,status'),
  ]);
  const stats = (id: string) => (inst ?? []).filter((i) => i.definition_id === id);
  return (
    <div>
      <PageHeader eyebrow="Automation" title="Workflows" subtitle="Design review and approval flows with drag and drop for courses, catalogues, learning paths, certificate and notification templates and more. Authors pick a workflow when they submit; the default is preselected. Running items keep the version they started with."
        actions={<NewWorkflow orgId={s.profile.org_id} />} />
      <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Name</th><th>Applies to</th><th>Version</th><th>Status</th><th>Running / finished</th><th>Updated</th><th /></tr></thead>
        <tbody>{(defs ?? []).map((d) => (
          <tr key={d.id}><td><Link href={`/admin/workflows/${d.id}`} className="font-medium hover:underline">{d.name}</Link><p className="text-xs text-muted">{d.description}</p></td><td>{entityLabel(d.entity_type)}</td><td>v{d.version_no}</td>
            <td className="space-x-1"><StatusPill status={d.is_active ? 'active' : 'draft'} />{d.is_default && <span className="chip bg-accent/10 text-accent">Default</span>}</td>
            <td>{stats(d.id).filter((i) => i.status === 'running').length} / {stats(d.id).filter((i) => i.status !== 'running').length}</td><td className="text-xs text-muted">{fmtDateTime(d.updated_at)}</td>
            <td><WorkflowRowActions def={{ id: d.id, name: d.name, org_id: d.org_id, entity_type: d.entity_type, graph: d.graph, description: d.description }} running={stats(d.id).filter((i) => i.status === 'running').length} /></td></tr>))}</tbody></table></div>
    </div>
  );
}
