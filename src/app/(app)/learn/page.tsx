import { catalogueUrl, courseUrl, pathUrl } from '@/lib/urls';
import Link from 'next/link';
import { Search, Clock, Layers, Route } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, Empty, Select } from '@/components/ui';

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
                <Link key={m.id} href={courseUrl(m)} className="card p-4 hover:shadow-lift transition">
                  <p className="eyebrow">{m.topic}</p><p className="font-medium mt-1">{m.title}</p>
                  <p className="text-sm text-muted line-clamp-2 mt-1">{m.description}</p>
                  <p className="text-xs text-muted mt-3 flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{m.duration_min} min · {m.module_type.replace('_', ' ')}</p>
                </Link>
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
                <Link key={p.id} href={pathUrl(p)} className="card overflow-hidden hover:shadow-lift transition animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="h-2 game-gradient" />
                  <div className="p-5"><p className="eyebrow">{p.code}</p><p className="font-medium text-lg mt-1">{p.title}</p><p className="text-sm text-muted mt-1">{p.description}</p>
                    <p className="text-xs text-muted mt-3">{(p.path_catalogues as unknown as { count: number }[])[0]?.count ?? 0} catalogues</p></div>
                </Link>
              ))}
            </div>
          </section>
          <section>
            <h2 className="text-xl caps mb-3 flex items-center gap-2"><Layers className="h-5 w-5" />Catalogues</h2>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {(cats ?? []).map((c, i) => (
                <Link key={c.id} href={catalogueUrl(c)} className="card p-5 hover:shadow-lift transition animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="flex items-center justify-between"><span className="chip bg-surface-alt text-ink">{c.code}</span><span className="text-xs text-muted">{(c.catalogue_modules as unknown as { count: number }[])[0]?.count ?? 0} modules</span></div>
                  <p className="font-medium mt-3">{c.title}</p><p className="text-sm text-muted mt-1 line-clamp-2">{c.description}</p>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
