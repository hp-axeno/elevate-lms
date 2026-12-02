import { notFound } from 'next/navigation';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { CollectionEditor } from '../../collection-editor';

export const metadata = { title: 'Edit catalogue' };
export default async function EditCatalogue({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm('content.create', 'content.approve');
  const { id } = await params; const sb = await supabaseServer();
  const [{ data: c }, { data: mods }, { data: roles }] = await Promise.all([
    sb.from('catalogues').select('*, catalogue_modules(module_id,position,prerequisite_module_id)').eq('id', id).maybeSingle(),
    sb.from('modules').select('id,title,status').neq('status', 'archived').order('title'),
    sb.from('roles').select('key,name').eq('is_active', true).order('name'),
  ]);
  if (!c) notFound();
  const byId = new Map((mods ?? []).map((m) => [m.id, m]));
  const items = [...(c.catalogue_modules as { module_id: string; position: number; prerequisite_module_id: string | null }[])].sort((a, b) => a.position - b.position)
    .map((x) => ({ id: x.module_id, title: byId.get(x.module_id)?.title ?? 'Archived course', status: byId.get(x.module_id)?.status ?? 'archived', prerequisite: x.prerequisite_module_id }));
  return <CollectionEditor kind="catalogue" coll={{ id: c.id, title: c.title, code: c.code, description: c.description, status: c.status, slug: c.slug, audience: c.audience ?? {} }} items={items} options={mods ?? []} roles={roles ?? []} />;
}
