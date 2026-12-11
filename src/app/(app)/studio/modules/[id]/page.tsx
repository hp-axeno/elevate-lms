import { notFound } from 'next/navigation';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { ExplainerSchema } from '@/lib/explainer/types';
import { ModuleEditor } from './editor';

export default async function EditModule({ params }: { params: Promise<{ id: string }> }) {
  const s = await requirePerm('content.create', 'content.approve');
  const { id } = await params;
  const sb = await supabaseServer();
  const { data: m } = await sb.from('modules').select('*').eq('id', id).maybeSingle();
  if (!m) notFound();
  const [{ data: versions }, { data: cats }, { data: mapped }, { data: templates }, { data: roles }, { data: badges }] = await Promise.all([
    sb.from('module_versions').select('id,version_no,change_note,is_locked,created_at,created_by,content').eq('module_id', id).order('version_no', { ascending: false }),
    sb.from('catalogues').select('id,code,title').order('code'),
    sb.from('catalogue_modules').select('catalogue_id').eq('module_id', id),
    sb.from('gamification_templates').select('id,name').eq('kind', 'quiz_player'),
    sb.from('roles').select('key,name').eq('is_active', true),
    sb.from('badges').select('id,name,icon,color').eq('is_active', true).order('name'),
  ]);
  const { data: exRow } = await sb.from('module_explainers').select('module_id,definition').eq('module_id', id).maybeSingle();
  const draft = (versions ?? []).find((v) => v.id === m.draft_version_id) ?? versions?.[0];
  return <ModuleEditor hasExplainer={!!exRow} overview={exRow ? (ExplainerSchema.safeParse(exRow.definition).data ?? null) : null} module={m} versions={(versions ?? []) as never} draft={draft as never} catalogues={cats ?? []} mapped={(mapped ?? []).map((x) => x.catalogue_id)}
    templates={templates ?? []} roles={roles ?? []} badges={badges ?? []} me={{ id: s.userId, orgId: s.profile.org_id, canPublish: s.perms.has('content.publish'), canArchive: s.perms.has('content.archive'), canAi: s.perms.has('ai.generate') }} />;
}
