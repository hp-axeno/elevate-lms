import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { UUID_RE, catalogueUrl } from '@/lib/urls';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, ProgressRing } from '@/components/ui';
import { ModuleList, statusFor } from '../../module-list';
import { EnrollButton } from '../../enroll-button';

const SEL = '*, catalogue_modules(position, prerequisite_module_id, modules!catalogue_modules_module_id_fkey(id,slug,title,duration_min,topic,status))';
async function load(param: string) {
  const sb = await supabaseServer();
  const { data } = await (UUID_RE.test(param) ? sb.from('catalogues').select(SEL).eq('id', param) : sb.from('catalogues').select(SEL).eq('slug', decodeURIComponent(param))).maybeSingle();
  return data;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await load((await params).slug);
  return c ? { title: c.title, description: c.description?.slice(0, 160), alternates: { canonical: catalogueUrl(c) } } : { title: 'Catalogue' };
}

export default async function CataloguePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await requireSession();
  const sb = await supabaseServer();
  const cat = await load(slug);
  if (!cat) notFound();
  if (UUID_RE.test(slug) && cat.slug) redirect(catalogueUrl(cat));
  const id = cat.id as string;
  const mods = (cat.catalogue_modules as { position: number; prerequisite_module_id: string | null; modules: { id: string; slug: string; title: string; duration_min: number; topic: string; status: string } }[])
    .filter((x) => x.modules?.status === 'published').sort((a, b) => a.position - b.position);
  const { data: attempts } = await sb.from('module_attempts').select('module_id,completion_status,success_status,score_scaled,total_time_sec,attempt_no').eq('user_id', s.userId).in('module_id', mods.map((m) => m.modules.id));
  const { data: enr } = await sb.from('enrollments').select('id,status').eq('user_id', s.userId).eq('item_type', 'catalogue').eq('item_id', id).maybeSingle();
  const rows = mods.map((x) => {
    const st = statusFor(x.modules.id, attempts ?? []);
    const pre = x.prerequisite_module_id ? statusFor(x.prerequisite_module_id, attempts ?? []).status !== 'completed' : false;
    return { ...x.modules, ...st, locked: pre };
  });
  const done = rows.filter((r) => r.status === 'completed').length;
  return (
    <div>
      <PageHeader eyebrow={`Catalogue ${cat.code ?? ''}${cat.status !== 'published' ? ` · ${cat.status.replace('_', ' ')}` : ''}`} title={cat.title} subtitle={cat.description}
        actions={<><ProgressRing value={rows.length ? (done / rows.length) * 100 : 0} size={56} />{!enr && <EnrollButton itemType="catalogue" itemId={id} />}</>} />
      <ModuleList rows={rows} />
    </div>
  );
}
