import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { HierarchyEditor } from './hierarchy-editor';

export const metadata = { title: 'Hierarchy' };
export default async function Hierarchy() {
  const s = await requirePerm('hierarchy.manage');
  const sb = await supabaseServer();
  const [{ data: units }, { data: levels }, { data: mem }] = await Promise.all([
    sb.from('org_units').select('*').order('name'), sb.from('hierarchy_levels').select('*').order('depth'), sb.from('unit_memberships').select('unit_id').is('valid_to', null),
  ]);
  const counts: Record<string, number> = {}; (mem ?? []).forEach((m) => (counts[m.unit_id] = (counts[m.unit_id] ?? 0) + 1));
  return (
    <div>
      <PageHeader eyebrow="Structure" title="Organisation hierarchy" subtitle="Any number of levels. Moving a unit moves everyone beneath it; history and reports are preserved." />
      <HierarchyEditor units={(units ?? []) as never} levels={levels ?? []} counts={counts} orgId={s.profile.org_id} />
    </div>
  );
}
