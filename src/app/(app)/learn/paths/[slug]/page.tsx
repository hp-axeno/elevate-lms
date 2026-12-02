import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { UUID_RE, catalogueUrl, pathUrl } from '@/lib/urls';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, ProgressRing } from '@/components/ui';
import { ModuleList, statusFor } from '../../module-list';
import { EnrollButton } from '../../enroll-button';
import { fmtDate } from '@/lib/utils';

type PC = { position: number; catalogues: { id: string; code: string; title: string; catalogue_modules: { position: number; prerequisite_module_id: string | null; modules: { id: string; slug: string; title: string; duration_min: number; topic: string; status: string } }[]; slug: string } };

const SEL = '*, path_catalogues(position, catalogues(id,slug,code,title, catalogue_modules(position, prerequisite_module_id, modules!catalogue_modules_module_id_fkey(id,slug,title,duration_min,topic,status))))';
async function load(param: string) {
  const sb = await supabaseServer();
  const { data } = await (UUID_RE.test(param) ? sb.from('learning_paths').select(SEL).eq('id', param) : sb.from('learning_paths').select(SEL).eq('slug', decodeURIComponent(param))).maybeSingle();
  return data;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await load((await params).slug);
  return p ? { title: p.title, description: p.description?.slice(0, 160), alternates: { canonical: pathUrl(p) } } : { title: 'Learning path' };
}

export default async function PathPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await requireSession();
  const sb = await supabaseServer();
  const path = await load(slug);
  if (!path) notFound();
  if (UUID_RE.test(slug) && path.slug) redirect(pathUrl(path));
  const id = path.id as string;
  const pcs = (path.path_catalogues as PC[]).filter((p) => p.catalogues).sort((a, b) => a.position - b.position);
  const allIds = pcs.flatMap((p) => p.catalogues.catalogue_modules.map((m) => m.modules.id));
  const [{ data: attempts }, { data: enr }] = await Promise.all([
    sb.from('module_attempts').select('module_id,completion_status,success_status,score_scaled,total_time_sec,attempt_no').eq('user_id', s.userId).in('module_id', allIds),
    sb.from('enrollments').select('status,is_mandatory,due_at').eq('user_id', s.userId).eq('item_type', 'path').eq('item_id', id).maybeSingle(),
  ]);
  const unique = [...new Set(allIds)];
  const done = unique.filter((m) => statusFor(m, attempts ?? []).status === 'completed').length;
  return (
    <div>
      <PageHeader eyebrow={`Learning path ${path.code ?? ''}${enr?.is_mandatory ? ' · Mandatory' : ''}`} title={path.title}
        subtitle={<>{path.description}{enr?.due_at && <span className="block mt-1">Due {fmtDate(enr.due_at)}</span>}</>}
        actions={<><ProgressRing value={unique.length ? (done / unique.length) * 100 : 0} size={64} label={`${done}/${unique.length}`} />{!enr && <EnrollButton itemType="path" itemId={id} />}</>} />
      <div className="space-y-8">
        {pcs.map((pc, i) => (
          <section key={pc.catalogues.id} className="animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
            <div className="flex items-center gap-3 mb-2"><span className="h-7 w-7 rounded-full bg-primary text-primary-fg text-xs flex items-center justify-center">{i + 1}</span><h2 className="text-lg caps"><Link href={catalogueUrl(pc.catalogues)} className="hover:underline">{pc.catalogues.title}</Link></h2></div>
            <ModuleList rows={pc.catalogues.catalogue_modules.filter((m) => m.modules.status === 'published').sort((a, b) => a.position - b.position).map((m) => ({
              ...m.modules, ...statusFor(m.modules.id, attempts ?? []),
              locked: m.prerequisite_module_id ? statusFor(m.prerequisite_module_id, attempts ?? []).status !== 'completed' : false,
            }))} />
          </section>
        ))}
      </div>
    </div>
  );
}
