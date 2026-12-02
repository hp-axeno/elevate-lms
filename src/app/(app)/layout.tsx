import { requireSession } from '@/lib/session';
import { Shell, type NavItem } from '@/components/shell';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const p = (x: string) => s.perms.has(x as never);
  const nav: NavItem[] = [
    { href: '/home', label: 'Home', icon: 'home', group: 'Learn' },
    { href: '/learn', label: 'Explore', icon: 'compass', group: 'Learn' },
    { href: '/compete', label: 'Compete', icon: 'trophy', group: 'Learn' },
    { href: '/sessions', label: 'Live sessions', icon: 'calendar', group: 'Learn' },
    { href: '/me', label: 'My profile', icon: 'user', group: 'Learn' },
  ];
  if (p('reports.view')) nav.push({ href: '/team', label: 'My team', icon: 'users', group: 'Manage' });
  if (p('reports.view') || p('reports.aggregate')) nav.push({ href: '/insights', label: 'Insights', icon: 'chart', group: 'Manage' });
  if (p('competitions.create') || p('competitions.manage')) nav.push({ href: '/compete/manage', label: 'Competitions', icon: 'flag', group: 'Manage' });
  if (p('content.create')) nav.push({ href: '/studio', label: 'Content studio', icon: 'layers', group: 'Create' });
  if (p('ai.generate')) nav.push({ href: '/studio/ai', label: 'AI course builder', icon: 'sparkles', group: 'Create' });
  if (p('content.approve') || p('content.create')) nav.push({ href: '/approvals', label: 'Approvals', icon: 'check', group: 'Create' });
  const adminPerms = ['templates.manage', 'users.manage', 'hierarchy.manage', 'roles.manage', 'branding.manage', 'connectors.manage', 'workflows.manage', 'audit.view', 'settings.manage', 'gamification.manage', 'community.moderate', 'announcements.manage'];
  if (adminPerms.some(p)) nav.push({ href: '/admin', label: 'Admin console', icon: 'settings', group: 'Administer' });

  return (
    <Shell nav={nav} perms={[...s.perms]} branding={{ product_name: s.branding.product_name, logo_url: s.branding.logo_url, logo_dark_url: s.branding.logo_dark_url }}
      me={{ id: s.userId, name: s.profile.full_name, avatar: s.profile.avatar_url, xp: s.profile.xp, level: s.profile.level, streak: s.profile.streak_days, title: (s.roles.length > 1 ? s.roles.filter((r) => r.key !== 'learner') : s.roles).map((r) => r.name).join(' · ') }}>
      {children}
    </Shell>
  );
}
