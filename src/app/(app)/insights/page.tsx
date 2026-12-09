import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, StatCard, Select } from '@/components/ui';
import { TrendChart, UnitChart } from './charts-lazy';
import { ExportButton } from './export-button';

export const metadata = { title: 'Insights' };
export default async function Insights({ searchParams }: { searchParams: Promise<{ depth?: string }> }) {
  const s = await requirePerm('reports.view', 'reports.aggregate');
  const depth = Number((await searchParams).depth ?? 2);
  const sb = await supabaseServer();
  const [{ data: trend }, { data: units }, { data: missed }, { data: content }] = await Promise.all([
    sb.rpc('activity_trend', { p_days: 30 }), s.perms.has('reports.view') ? sb.rpc('unit_comparison', { p_depth: depth }) : Promise.resolve({ data: [] }),
    sb.rpc('most_missed', { p_limit: 10 }), sb.rpc('content_analytics'),
  ]);
  type T = { day: string; active_users: number; completions: number; xp: number };
  const t = (trend ?? []) as T[];
  const sum = (k: keyof T) => t.reduce((a, r) => a + Number(r[k]), 0);
  const c = (content ?? []) as { module_id: string; title: string; status: string; learners: number; completions: number; avg_score: number | null; avg_minutes: number | null; rating: number | null; comments: number }[];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Analytics" title="Insights" subtitle={s.perms.has('reports.view') ? 'Covers everyone within your hierarchy scope.' : 'Aggregate content analytics. Individual learner data is not shown for your role.'}
        actions={s.perms.has('reports.export') ? <ExportButton rows={c} name="content-analytics" /> : undefined} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Completions (30d)" value={sum('completions')} /><StatCard label="XP earned (30d)" value={sum('xp').toLocaleString()} />
        <StatCard label="Peak daily actives" value={Math.max(0, ...t.map((r) => Number(r.active_users)))} /><StatCard label="Modules tracked" value={c.length} />
      </div>
      <section className="card p-5"><p className="eyebrow mb-3">Activity, last 30 days</p><TrendChart data={t} /></section>
      {s.perms.has('reports.view') && (units ?? []).length > 0 && (
        <section className="card p-5">
          <div className="flex justify-between items-center mb-3"><p className="eyebrow">Unit comparison</p>
            <form className="flex gap-2"><Select name="depth" defaultValue={depth} className="input !h-8 !w-auto text-xs"><option value={1}>Regions</option><option value={2}>Dealerships</option><option value={3}>Teams</option></Select><button className="btn-outline btn-sm">Apply</button></form></div>
          <UnitChart data={(units ?? []) as never} />
          <div className="overflow-x-auto mt-4"><table className="tbl"><thead><tr><th>Unit</th><th>Parent</th><th>People</th><th>Compliance</th><th>Avg score</th><th>XP / head</th><th>Overdue</th></tr></thead>
            <tbody>{(units as { unit_id: string; unit_name: string; parent_name: string; headcount: number; compliance_pct: number; avg_score: number; xp_per_head: number; overdue: number }[]).map((u) => (
              <tr key={u.unit_id}><td className="font-medium">{u.unit_name}</td><td className="text-muted">{u.parent_name}</td><td>{u.headcount}</td><td>{u.compliance_pct ?? '—'}%</td><td>{u.avg_score ?? '—'}%</td><td>{u.xp_per_head}</td><td className={u.overdue ? 'text-danger' : ''}>{u.overdue}</td></tr>))}</tbody></table></div>
        </section>
      )}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="card overflow-hidden"><p className="p-4 eyebrow">Most-missed questions (RP-5)</p>
          <ol className="divide-y divide-line">{(missed ?? []).map((m: { module_title: string; prompt: string; miss_rate: number; attempts: number; question_id: string; module_id: string }) => (
            <li key={m.module_id + m.question_id} className="p-4"><div className="flex justify-between gap-3"><p className="text-sm">{m.prompt ?? m.question_id}</p><span className="chip bg-danger/10 text-danger shrink-0">{m.miss_rate}% miss</span></div><p className="text-xs text-muted mt-1">{m.module_title} · {m.attempts} answers</p></li>))}
            {(missed ?? []).length === 0 && <li className="p-6 text-sm text-muted">Not enough data yet.</li>}</ol></section>
        <section className="card overflow-x-auto"><p className="p-4 eyebrow">Content performance</p>
          <table className="tbl"><thead><tr><th>Module</th><th>Learners</th><th>Pass</th><th>Avg</th><th>Rating</th></tr></thead>
            <tbody>{c.slice(0, 15).map((m) => <tr key={m.module_id}><td className="text-sm">{m.title}</td><td>{m.learners}</td><td>{m.learners ? Math.round((m.completions / m.learners) * 100) : 0}%</td><td>{m.avg_score ?? '—'}%</td><td>{m.rating ?? '—'}</td></tr>)}</tbody></table></section>
      </div>
    </div>
  );
}
