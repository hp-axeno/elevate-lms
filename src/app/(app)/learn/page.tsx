import { catalogueUrl, courseUrl, pathUrl } from '@/lib/urls';
import Link from 'next/link';
import { coverFor } from '@/lib/cover';
import { BookOpen, Search, Clock, Layers, Route } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, Empty, Select } from '@/components/ui';
import { CourseCard } from '@/components/course-card';
import { FilterChips, ViewToggle } from '@/components/list-controls';
import { hrefWith, readView } from '@/lib/list-view';

export const metadata = { title: 'Explore' };

export default async function Explore({ searchParams }: { searchParams: Promise<{ q?: string; topic?: string; brand?: string; role?: string; view?: string }> }) {
  await requireSession();
  const { q = '', topic = '', brand = '', role = '', view: viewParam } = await searchParams; const view = readView(viewParam);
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
        {view === 'list' && <input type="hidden" name="view" value="list" />}
        <button className="btn-primary">Search</button>
      </form>

      {filtering ? (
        <section>
          {(() => {
            const cur = { q, topic, brand, role, view: view === 'list' ? 'list' : undefined };
            const without = (k: keyof typeof cur) => hrefWith('/learn', { ...cur, [k]: undefined });
            const roleName = (roles ?? []).find((r) => r.key === role)?.name ?? role;
            const chips = [q && { key: 'q', label: `Search: ${q}`, href: without('q') }, topic && { key: 'topic', label: `Topic: ${topic}`, href: without('topic') }, brand && { key: 'brand', label: `Brand: ${brand}`, href: without('brand') }, role && { key: 'role', label: `Role: ${roleName}`, href: without('role') }].filter(Boolean) as { key: string; label: string; href: string }[];
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex flex-wrap items-center gap-3 min-w-0"><h2 className="text-sm text-muted font-normal">{modules?.length ?? 0} result{modules?.length === 1 ? '' : 's'}</h2><FilterChips chips={chips} resetHref={hrefWith('/learn', { view: view === 'list' ? 'list' : undefined })} /></div>
                <ViewToggle value={view} hrefs={{ grid: hrefWith('/learn', { ...cur, view: undefined }), list: hrefWith('/learn', { ...cur, view: 'list' }) }} />
              </div>
            );
          })()}
          {!modules?.length ? <Empty icon={<Search className="h-8 w-8" />} title="No modules match" text="Try a different keyword or clear a filter." action={<Link href="/learn" className="btn-outline">Clear filters</Link>} /> : (
            view === 'list' ? (
              <ol className="card divide-y divide-line">
                {modules.map((m) => (
                  <li key={m.id}><Link href={courseUrl(m)} className="flex items-center gap-4 p-4 hover:bg-ink/[.03]">
                    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-card text-white" style={{ backgroundColor: coverFor(m.title, m.topic).base, backgroundImage: coverFor(m.title, m.topic).background }}><BookOpen className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1"><span className="block font-medium truncate">{m.title}</span><span className="block text-sm text-muted truncate">{m.topic}{m.description ? ` · ${m.description}` : ''}</span></span>
                    <span className="hidden sm:flex items-center gap-1 text-xs text-muted shrink-0"><Clock className="h-3.5 w-3.5" />{m.duration_min} min</span>
                  </Link></li>
                ))}
              </ol>
            ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {modules.map((m) => (
                <CourseCard key={m.id} href={courseUrl(m)} title={m.title} topic={m.topic} kicker={m.topic} description={m.description} icon={<BookOpen className="h-5 w-5" />} tags={[m.module_type.replace("_", " "), `${m.duration_min} min`]}
                  meta={<><Clock className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{m.duration_min} min · {m.module_type.replace('_', ' ')}</span></>} />
              ))}
            </div>
            )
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
