import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { StudioHome } from './studio-home';

export const metadata = { title: 'Content studio' };
export default async function Studio() {
  const s = await requirePerm('content.create');
  const sb = await supabaseServer();
  const [{ data: modules }, { data: cats }, { data: paths }] = await Promise.all([
    sb.from('modules').select('id,title,status,topic,source,updated_at,module_type,draft_version_id,published_version_id,module_versions!module_versions_module_id_fkey(count)').order('updated_at', { ascending: false }),
    sb.from('catalogues').select('id,code,title,description,status,catalogue_modules(module_id,position)').order('code'),
    sb.from('learning_paths').select('id,code,title,description,status,path_catalogues(catalogue_id,position)').order('code'),
  ]);
  return (
    <div>
      <PageHeader eyebrow="Create" title="Content studio" subtitle="Modules are built once and reused across catalogues and learning paths. Every save is versioned." />
      <StudioHome modules={(modules ?? []) as never} catalogues={(cats ?? []) as never} paths={(paths ?? []) as never} me={{ id: s.userId, orgId: s.profile.org_id }} canAi={s.perms.has('ai.generate')} />
    </div>
  );
}
