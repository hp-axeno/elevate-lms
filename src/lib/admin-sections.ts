// The admin console sections and the permissions that open each one. One list for the menu AND the overview tiles, so they never disagree.
// Each page still checks its own permission on the server (requirePerm); this list only decides what to SHOW.
export const ADMIN_SECTIONS: readonly (readonly [href: string, label: string, anyOf: readonly string[]])[] = [
  ['/admin', 'Overview', []], ['/admin/branding', 'Branding', ['branding.manage']], ['/admin/ai', 'AI settings', ['ai.guardrails.manage']], ['/admin/ai-templates', 'AI templates', ['ai.guardrails.manage']], ['/admin/users', 'Users', ['users.manage']],
  ['/admin/hierarchy', 'Hierarchy', ['hierarchy.manage']], ['/admin/roles', 'Roles & permissions', ['roles.manage']], ['/admin/connectors', 'Connectors', ['connectors.manage']],
  ['/admin/workflows', 'Workflows', ['workflows.manage']], ['/admin/notifications', 'Notifications', ['templates.manage', 'settings.manage']],
  ['/admin/certificates', 'Certificates', ['templates.manage', 'content.create']], ['/admin/gamification', 'Gamification', ['gamification.manage']], ['/admin/announcements', 'Announcements', ['announcements.manage']],
  ['/admin/moderation', 'Moderation', ['community.moderate']], ['/admin/audit', 'Audit log', ['audit.view']], ['/admin/settings', 'Settings', ['settings.manage']],
];

/** True when the person holds at least one permission that opens this admin section. A section with no permissions (Overview) is open to everyone who reaches the console; an unknown address is not shown. */
export function canOpenAdminSection(perms: ReadonlySet<string>, href: string): boolean {
  const sec = ADMIN_SECTIONS.find(([h]) => h === href);
  if (!sec) return false;
  return sec[2].length === 0 || sec[2].some((p) => perms.has(p));
}
