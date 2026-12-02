/** Everything that can be sent for review and approval. Shared by the server runtime and the UI. */
export const ENTITY_TYPES = [
  { key: 'module', label: 'Course', table: 'modules', perm: ['content.create'] },
  { key: 'catalogue', label: 'Course catalogue', table: 'catalogues', perm: ['content.create'] },
  { key: 'path', label: 'Learning path', table: 'learning_paths', perm: ['content.create'] },
  { key: 'certificate_template', label: 'Certificate template', table: 'certificate_templates', perm: ['templates.manage', 'content.create'] },
  { key: 'notification_template', label: 'Notification template', table: 'notification_templates', perm: ['templates.manage', 'settings.manage'] },
  { key: 'gamification_template', label: 'Gamification template', table: 'gamification_templates', perm: ['gamification.manage'] },
  { key: 'competition', label: 'Competition', table: 'competitions', perm: ['competitions.create', 'competitions.manage'] },
  { key: 'announcement', label: 'Announcement', table: 'announcements', perm: ['announcements.manage'] },
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number]['key'];
export const ENTITY_KEYS = ENTITY_TYPES.map((e) => e.key) as [EntityType, ...EntityType[]];
export const ENTITY_TABLE: Record<string, string> = Object.fromEntries(ENTITY_TYPES.map((e) => [e.key, e.table]));
export const entityLabel = (t: string) => ENTITY_TYPES.find((e) => e.key === t)?.label ?? (t === 'any' ? 'Any item' : t.replace(/_/g, ' '));

export function entityEditUrl(type: string, id: string): string | null {
  switch (type) {
    case 'module': return `/studio/modules/${id}`;
    case 'catalogue': return `/studio/catalogues/${id}`;
    case 'path': return `/studio/paths/${id}`;
    case 'certificate_template': return `/admin/certificates/${id}`;
    case 'notification_template': return `/admin/notifications?template=${id}`;
    case 'gamification_template': return `/admin/gamification?template=${id}`;
    case 'competition': return `/compete/competition/${id}`;
    case 'announcement': return '/admin/announcements';
    default: return null;
  }
}
/** Where a reviewer previews the item as its audience will see it. */
export function entityPreviewUrl(type: string, id: string): string | null {
  switch (type) {
    case 'module': return `/learn/courses/${id}?preview=1`;
    case 'catalogue': return `/learn/catalogues/${id}`;
    case 'path': return `/learn/paths/${id}`;
    case 'certificate_template': return `/api/certificates/preview/${id}`;
    case 'notification_template': return `/admin/notifications?template=${id}`;
    default: return entityEditUrl(type, id);
  }
}
