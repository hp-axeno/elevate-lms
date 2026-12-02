import { requireSession } from '@/lib/session';
import { AdminNav } from './admin-nav';

const ITEMS: [string, string, string[]][] = [
  ['/admin', 'Overview', []], ['/admin/branding', 'Branding', ['branding.manage']], ['/admin/users', 'Users', ['users.manage']],
  ['/admin/hierarchy', 'Hierarchy', ['hierarchy.manage']], ['/admin/roles', 'Roles & permissions', ['roles.manage']], ['/admin/connectors', 'Connectors', ['connectors.manage']],
  ['/admin/workflows', 'Workflows', ['workflows.manage']], ['/admin/notifications', 'Notifications', ['templates.manage', 'settings.manage']],
  ['/admin/certificates', 'Certificates', ['templates.manage', 'content.create']], ['/admin/gamification', 'Gamification', ['gamification.manage']], ['/admin/announcements', 'Announcements', ['announcements.manage']],
  ['/admin/moderation', 'Moderation', ['community.moderate']], ['/admin/audit', 'Audit log', ['audit.view']], ['/admin/settings', 'Settings', ['settings.manage']],
];
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const items = ITEMS.filter(([, , perms]) => perms.length === 0 || perms.some((p) => s.perms.has(p as never))).map(([href, label]) => ({ href, label }));
  return <div><AdminNav items={items} /><div className="mt-6">{children}</div></div>;
}
