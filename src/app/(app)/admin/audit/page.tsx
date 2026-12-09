import Link from 'next/link';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, Select } from '@/components/ui';
import { SaveLink } from '@/components/save-link';
import { AuditTable } from './audit-table';

export const metadata = { title: 'Audit log' };
const PAGE = 50;
type AuditFilters = { from?: string; to?: string; actor?: string; action?: string; entity?: string; q?: string; page?: string; id?: string };

function applyFilters<T extends { gte: Function; lte: Function; eq: Function; or: Function }>(q: T, f: AuditFilters): T {
  if (f.from) q = q.gte('created_at', new Date(f.from).toISOString());
  if (f.to) q = q.lte('created_at', new Date(f.to + 'T23:59:59').toISOString());
  if (f.actor) q = q.eq('actor_id', f.actor);
  if (f.action) q = q.eq('action', f.action);
  if (f.entity) q = q.eq('entity_type', f.entity);
  if (f.id) q = q.eq('entity_id', f.id);
  if (f.q) { const s = f.q.replace(/[%,()]/g, ''); q = q.or(`summary.ilike.%${s}%,actor_email.ilike.%${s}%,entity_id.ilike.%${s}%`); }
  return q;
}

export default async function Audit({ searchParams }: { searchParams: Promise<AuditFilters> }) {
  await requirePerm('audit.view');
  const f = await searchParams; const page = Math.max(Number(f.page ?? 1), 1);
  const sb = await supabaseServer();
  const q = applyFilters(sb.from('audit_logs').select('*', { count: 'exact' }), f).order('id', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const [{ data, count }, { data: people }] = await Promise.all([q, sb.from('people_directory').select('id,full_name').order('full_name').limit(1000)]);
  const entities = ['profiles', 'user_roles', 'roles', 'role_permissions', 'org_units', 'unit_memberships', 'reporting_lines', 'modules', 'module_versions', 'catalogues', 'learning_paths', 'assignments', 'enrollments', 'competitions', 'comments', 'workflow_definitions', 'workflow_tasks', 'connectors', 'org_branding', 'badges', 'gamification_settings', 'gamification_templates', 'session', 'team_report'];
  const actions = ['insert', 'update', 'delete', 'login', 'export', 'approve', 'reject', 'deactivate', 'reactivate', 'password_reset', 'bulk_import', 'ai_generate', 'view_individual', 'purge'];
  const qs = (p: number) => '?' + new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page: String(p) } as Record<string, string>).toString();
  const exportHref = '/api/admin/audit-export?' + new URLSearchParams(Object.fromEntries(Object.entries(f).filter(([k, v]) => v && k !== 'page')) as Record<string, string>).toString();
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Compliance" title="Audit log" subtitle="Immutable record of every administrative, content and access event, with before/after values. Not even administrators can edit or delete entries." />
      <form className="card p-3 grid sm:grid-cols-2 lg:grid-cols-7 gap-2 items-end">
        <label className="block"><span className="label">From date</span><input type="date" name="from" defaultValue={f.from} className="input" /></label><label className="block"><span className="label">To date</span><input type="date" name="to" defaultValue={f.to} className="input" /></label>
        <Select name="actor" defaultValue={f.actor ?? ''} className="input" aria-label="Actor"><option value="">Any actor</option>{(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</Select>
        <Select name="action" defaultValue={f.action ?? ''} className="input" aria-label="Action"><option value="">Any action</option>{actions.map((a) => <option key={a}>{a}</option>)}</Select>
        <Select name="entity" defaultValue={f.entity ?? ''} className="input" aria-label="Entity"><option value="">Any entity</option>{entities.map((a) => <option key={a}>{a}</option>)}</Select>
        <input name="q" defaultValue={f.q} className="input" placeholder="Search text / id" aria-label="Search" />
        <div className="flex gap-2"><button className="btn-primary flex-1">Filter</button><Link href="/admin/audit" className="btn-ghost">Clear</Link></div>
      </form>
      <div className="flex justify-between items-center text-sm"><span className="text-muted">{count ?? 0} events</span><SaveLink className="btn-outline btn-sm" href={exportHref} filename={`audit-${new Date().toISOString().slice(0, 10)}.csv`} mime="text/csv">Export CSV</SaveLink></div>
      <AuditTable rows={(data ?? []) as never} />
      <div className="flex justify-between items-center"><span className="text-xs text-muted">Page {page} of {Math.max(1, Math.ceil((count ?? 0) / PAGE))}</span>
        <div className="flex gap-2">{page > 1 && <Link className="btn-outline btn-sm" href={qs(page - 1)}>Previous</Link>}{page * PAGE < (count ?? 0) && <Link className="btn-outline btn-sm" href={qs(page + 1)}>Next</Link>}</div></div>
    </div>
  );
}
