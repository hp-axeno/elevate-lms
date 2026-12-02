import { notFound } from 'next/navigation';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { CollectionEditor } from '../../collection-editor';

export const metadata = { title: 'Edit learning path' };
export default async function EditPath({ params }: { params: Promise<{ id: string }> }) {
  await requirePerm('content.create', 'content.approve');
  const { id } = await params; const sb = await supabaseServer();
  const [{ data: p }, { data: cats }, { data: roles }] = await Promise.all([
    sb.from('learning_paths').select('*, path_catalogues(catalogue_id,position)').eq('id', id).maybeSingle(),
    sb.from('catalogues').select('id,code,title,status').neq('status', 'archived').order('code'),
    sb.from('roles').select('key,name').eq('is_active', true).order('name'),
  ]);
  if (!p) notFound();
  const opts = (cats ?? []).map((c) => ({ id: c.id, title: `${c.code ? c.code + ' ' : ''}${c.title}`, status: c.status }));
  const byId = new Map(opts.map((c) => [c.id, c]));
  const items = [...(p.path_catalogues as { catalogue_id: string; position: number }[])].sort((a, b) => a.position - b.position)
    .map((x) => byId.get(x.catalogue_id) ?? { id: x.catalogue_id, title: 'Archived catalogue', status: 'archived' });
  return <CollectionEditor kind="path" coll={{ id: p.id, title: p.title, code: p.code, description: p.description, status: p.status, slug: p.slug, audience: p.audience ?? {} }} items={items} options={opts} roles={roles ?? []} />;
}
