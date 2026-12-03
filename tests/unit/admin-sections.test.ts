import { describe, expect, it } from 'vitest';
import { ADMIN_SECTIONS, canOpenAdminSection } from '@/lib/admin-sections';

const visible = (perms: string[]) => ADMIN_SECTIONS.filter(([href]) => canOpenAdminSection(new Set(perms), href)).map(([href]) => href);

describe('admin sections shown to a person', () => {
  it('the overview is open to everyone who reaches the console', () => { expect(canOpenAdminSection(new Set(), '/admin')).toBe(true); });
  it('a Dealer Principal with only the moderation permission sees Overview and Moderation, not Roles or Audit', () => {
    expect(visible(['community.moderate'])).toEqual(['/admin', '/admin/moderation']);
    expect(canOpenAdminSection(new Set(['community.moderate']), '/admin/roles')).toBe(false);
    expect(canOpenAdminSection(new Set(['community.moderate']), '/admin/audit')).toBe(false);
  });
  it('a section opens with ANY of its permissions', () => {
    expect(canOpenAdminSection(new Set(['content.create']), '/admin/certificates')).toBe(true);
    expect(canOpenAdminSection(new Set(['settings.manage']), '/admin/notifications')).toBe(true);
    expect(canOpenAdminSection(new Set(['audit.view']), '/admin/certificates')).toBe(false);
  });
  it('someone holding every permission sees every section', () => {
    const all = new Set(ADMIN_SECTIONS.flatMap(([, , p]) => p));
    expect(visible([...all])).toEqual(ADMIN_SECTIONS.map(([h]) => h));
  });
  it('an address that is not an admin section is never shown', () => { expect(canOpenAdminSection(new Set(['users.manage']), '/admin/nope')).toBe(false); });
  it('every overview tile address is a known section, so no tile is hidden by mistake', () => {
    const tiles = ['/admin/users', '/admin/roles', '/admin/hierarchy', '/admin/connectors', '/admin/workflows', '/admin/notifications', '/admin/certificates', '/admin/audit'];
    for (const t of tiles) expect(ADMIN_SECTIONS.some(([h]) => h === t)).toBe(true);
  });
});
