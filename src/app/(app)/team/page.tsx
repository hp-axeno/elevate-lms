import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, StatCard } from '@/components/ui';
import { TeamTable } from './team-table';
import { AlertTriangle, CheckCircle2, Clock, Users } from 'lucide-react';

export const metadata = { title: 'My team' };
export default async function Team({ searchParams }: { searchParams: Promise<{ unit?: string; filter?: string }> }) {
  const s = await requirePerm('reports.view');
  const { unit, filter } = await searchParams;
  const sb = await supabaseServer();
  const [{ data: rows }, { data: units }, { data: modules }, { data: cats }, { data: paths }, { data: scope }] = await Promise.all([
    sb.rpc('team_summary', { p_unit: unit ?? null }),
    sb.from('org_units').select('id,name,depth').eq('status', 'active').order('depth').order('name'),
    sb.from('modules').select('id,title').eq('status', 'published').order('title'),
    sb.from('catalogues').select('id,title').eq('status', 'published').order('title'),
    sb.from('learning_paths').select('id,title').eq('status', 'published').order('title'),
    sb.rpc('manageable_unit_ids'),
  ]);
  const r = (rows ?? []) as { overdue: number; mandatory_total: number; mandatory_done: number; due_soon: number; avg_score: number | null }[];
  const total = r.reduce((a, x) => a + x.mandatory_total, 0); const done = r.reduce((a, x) => a + x.mandatory_done, 0);
  const manageable = new Set(((scope ?? []) as unknown[]).map((x) => (typeof x === 'string' ? x : (x as { manageable_unit_ids: string }).manageable_unit_ids)));
  const visibleUnits = (units ?? []).filter((u) => manageable.has(u.id));
  return (
    <div>
      <PageHeader eyebrow="Manage" title="My team" subtitle="Everyone beneath you in the hierarchy, including people linked to you as a second manager." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label="People" value={r.length} icon={<Users className="h-4 w-4" />} />
        <StatCard label="Mandatory compliance" value={`${total ? Math.round((done / total) * 100) : 100}%`} sub={`${done} of ${total} items`} icon={<CheckCircle2 className="h-4 w-4" />} tone={!total || done / total >= 0.9 ? 'success' : done / total >= 0.6 ? 'warning' : 'danger'} />
        <StatCard label="Overdue items" value={r.reduce((a, x) => a + x.overdue, 0)} sub={`${r.filter((x) => x.overdue > 0).length} people`} icon={<AlertTriangle className="h-4 w-4" />} tone={r.some((x) => x.overdue) ? 'danger' : undefined} />
        <StatCard label="Due in 7 days" value={r.reduce((a, x) => a + x.due_soon, 0)} icon={<Clock className="h-4 w-4" />} tone="warning" />
      </div>
      <TeamTable rows={(rows ?? []) as never} units={visibleUnits} unit={unit ?? ''} initialFilter={filter ?? ''} canExport={s.perms.has('reports.export')}
        items={{ module: modules ?? [], catalogue: cats ?? [], path: paths ?? [] }} me={{ id: s.userId, orgId: s.profile.org_id }} />
    </div>
  );
}
