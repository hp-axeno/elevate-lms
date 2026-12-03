import Link from 'next/link';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, StatCard } from '@/components/ui';
import { canOpenAdminSection } from '@/lib/admin-sections';
import { Award, Bell, Users, Layers, Plug, ShieldCheck, Workflow, ScrollText } from 'lucide-react';

export const metadata = { title: 'Admin console' };
export default async function AdminHome() {
  const s = await requireSession();
  const sb = await supabaseServer();
  const c = async (t: string, f?: (q: any) => any) => { let q = sb.from(t).select('*', { count: 'exact', head: true }); if (f) q = f(q); return (await q).count ?? 0; };
  const [users, active, modules, connectors, roles, tasks, audits] = await Promise.all([
    c('profiles'), c('profiles', (q) => q.gte('last_active_on', new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10))), c('modules', (q) => q.eq('status', 'published')),
    c('connectors', (q) => q.eq('is_enabled', true)), c('roles'), c('workflow_tasks', (q) => q.eq('status', 'open')), c('audit_logs', (q) => q.gte('created_at', new Date(Date.now() - 864e5).toISOString())),
  ]);
  const tiles: [string, string, typeof Users, string][] = [['/admin/users', 'Users & import', Users, 'Create, invite, bulk import, deactivate'], ['/admin/roles', 'Roles & permissions', ShieldCheck, 'Custom roles with a hard permission ceiling'],
    ['/admin/hierarchy', 'Hierarchy', Layers, 'Any depth, multi-manager, effective-dated'], ['/admin/connectors', 'Connectors', Plug, 'Email, SMS, WhatsApp, push, Slack, Teams, SCIM, HRIS, xAPI, AI'],
    ['/admin/workflows', 'Workflows', Workflow, 'Drag-and-drop review & approval flows'],
    ['/admin/notifications', 'Notification templates', Bell, 'Email, SMS, WhatsApp, push and in-app wording per event'], ['/admin/certificates', 'Certificate templates', Award, 'Design or upload PDF certificates with merge fields'], ['/admin/audit', 'Audit log', ScrollText, 'Immutable trail with filters and diffs']];
  const visible = tiles.filter(([href]) => canOpenAdminSection(s.perms, href));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={s.branding.product_name} title="Admin console" subtitle="Configure the platform for your organisation. Every change is versioned in the audit trail." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Users" value={users} sub={`${active} active in 30 days`} /><StatCard label="Published courses" value={modules} />
        <StatCard label="Active connectors" value={connectors} sub={`${roles} roles`} /><StatCard label="Open approvals" value={tasks} sub={`${audits} audit events today`} />
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {visible.length === 0 && <p className="text-sm text-muted md:col-span-2 xl:col-span-3">There are no settings tiles for your role. Use the tabs above for the areas you can open.</p>}
        {visible.map(([href, t, I, d]) => <Link key={href} href={href} className="card p-5 hover:shadow-lift transition flex gap-4"><I className="h-6 w-6 text-accent shrink-0" /><div><p className="font-medium">{t}</p><p className="text-sm text-muted">{d}</p></div></Link>)}
      </div>
    </div>
  );
}
