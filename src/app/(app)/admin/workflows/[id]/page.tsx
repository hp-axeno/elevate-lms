import { notFound } from 'next/navigation';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { Designer } from './designer';

export default async function WorkflowDesigner({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePerm('workflows.manage');
  const { id } = await params;
  const sb = await supabaseServer();
  const [{ data: def }, { data: roles }, { data: people }, { data: versions }] = await Promise.all([
    sb.from('workflow_definitions').select('*').eq('id', id).maybeSingle(), sb.from('roles').select('key,name').eq('is_active', true).order('name'),
    sb.from('people_directory').select('id,full_name').order('full_name').limit(500),
    sb.from('workflow_definition_versions').select('version_no,created_at,created_by,change_note,graph').eq('definition_id', id).order('version_no', { ascending: false }),
  ]);
  if (!def) notFound();
  const authorIds = [...new Set((versions ?? []).map((v) => v.created_by).filter(Boolean))] as string[];
  const { data: authorRows } = authorIds.length ? await sb.from('people_directory').select('id,full_name').in('id', authorIds) : { data: [] as { id: string; full_name: string }[] };
  return <Designer def={def} roles={roles ?? []} people={people ?? []} versions={(versions ?? []) as never} authors={Object.fromEntries((authorRows ?? []).map((a) => [a.id, a.full_name]))} me={{ id: s.userId }} />;
}
