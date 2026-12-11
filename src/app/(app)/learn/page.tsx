import { catalogueUrl, courseUrl, pathUrl } from '@/lib/urls';
import Link from 'next/link';
import { BookOpen, Search, Clock, Layers, Route } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, Empty, Select } from '@/components/ui';
import { CourseCard } from '@/components/course-card';

export const metadata = { title: 'Explore' };

export default async function Explore({ searchParams }: { searchParams: Promise<{ q?: string; topic?: string; brand?: string; role?: string }> }) {
  await requireSession();
  const { q = '', topic = '', brand = '', role = '' } = await searchParams;
  const sb = await supabaseServer();
  const filtering = q || topic || brand || role;
  let mq = sb.from('modules').select('id,slug,title,description,topic,duration_min,brand_tags,tags,module_type').eq('status', 'published').order('title');
  if (q) mq = mq.or(`title.ilike.%${q.replace(/[%,()]/g, '')}%,description.ilike.%${q.replace(/[%,()]/g, '')}%`);
  if (topic) mq = mq.eq('topic', topic);
  if (brand) mq = mq.contains('brand_tags', [brand]);
  if (role) mq = mq.contains('target_role_keys', [role]);
  const [{ data: modules }, { data: cats }, { data: paths }, { data: topics }, { data: roles }] = await Promise.all([
    mq.limit(60),
    sb.from('catalogues').select('id,slug,code,title,description,catalogue_modules(count)').eq('status', 'published').order('code'),
    sb.from('learning_paths').select('id,slug,code,title,description,path_catalogues(count)').eq('status', 'published').order('code'),
    sb.from('modules').select('topic').eq('status', 'published'),
    sb.from('roles').select('key,name').eq('is_active', true).order('name'),
  ]);
  const topicList = [...new Set((topics ?? []).map((t) => t.topic).filter(Boolean))].sort() as string[];
  const brands = ['Range Rover', 'Defender', 'Discovery', 'Jaguar'];

  return (
    <div>
      <PageHeader eyebrow="Library" title="Explore" subtitle="Search modules, browse catalogues and follow learning paths." />
      <form className="card p-3 flex flex-col md:flex-row gap-2 mb-8" role="search">
        <div className="relative flex-1"><Search className="h-4 w-4 absolute left-3 top-3 text-muted" /><input name="q" defaultValue={q} className="input pl-9" placeholder="Search by keyword…" aria-label="Search" /></div>
        <Select name="topic" defaultValue={topic} className="input md:w-44" aria-label="Topic"><option value="">All topics</option>{topicList.map((t) => <option key={t}>{t}</option>)}</Select>
        <Select name="brand" defaultValue={brand} className="input md:w-44" aria-label="Brand"><option value="">All brands</option>{brands.map((b) => <option key={b}>{b}</option>)}</Select>
        <Select name="role" defaultValue={role} className="input md:w-48" aria-label="Role"><option value="">Any role</option>{(roles ?? []).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</Select>
        <button className="btn-primary">Search</button>
      </form>

      {filtering ? (
        <section>
          <h2 className="text-lg caps mb-3">{modules?.length ?? 0} results</h2>
          {!modules?.length ? <Empty icon={<Search className="h-8 w-8" />} title="No modules match" text="Try a different keyword or clear a filter." action={<Link href="/learn" className="btn-outline">Clear filters</Link>} /> : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {modules.map((m) => (
                <CourseCard key={m.id} href={courseUrl(m)} title={m.title} topic={m.topic} kicker={m.topic} description={m.description} icon={<BookOpen className="h-5 w-5" />}
                  meta={<><Clock className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{m.duration_min} min · {m.module_type.replace('_', ' ')}</span></>} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          <section className="mb-10">
            <h2 className="text-xl caps mb-3 flex items-center gap-2"><Route className="h-5 w-5" />Learning paths</h2>
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
              {(paths ?? []).map((p, i) => (
                <CourseCard key={p.id} href={pathUrl(p)} title={p.title} topic={p.code} kicker={p.code} description={p.description} delay={i * 40} icon={<Route className="h-5 w-5" />}
                  meta={<>{(p.path_catalogues as unknown as { count: number }[])[0]?.count ?? 0} catalogues</>} />
              ))}
            </div>
          </section>
          <section>
            <h2 className="text-xl caps mb-3 flex items-center gap-2"><Layers className="h-5 w-5" />Catalogues</h2>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {(cats ?? []).map((c, i) => (
                <CourseCard key={c.id} href={catalogueUrl(c)} title={c.title} topic={c.code} kicker={c.code} description={c.description} delay={i * 40} icon={<Layers className="h-5 w-5" />}
                  meta={<>{(c.catalogue_modules as unknown as { count: number }[])[0]?.count ?? 0} modules</>} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
