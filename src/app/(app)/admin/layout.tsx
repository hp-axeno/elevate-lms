import { requireSession } from '@/lib/session';
import { ADMIN_SECTIONS, canOpenAdminSection } from '@/lib/admin-sections';
import { AdminNav } from './admin-nav';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const items = ADMIN_SECTIONS.filter(([href]) => canOpenAdminSection(s.perms, href)).map(([href, label]) => ({ href, label }));
  return <div><AdminNav items={items} /><div className="mt-6">{children}</div></div>;
}
