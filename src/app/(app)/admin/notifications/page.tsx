import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { NotificationTemplates } from './templates-admin';

export const metadata = { title: 'Notification templates' };
export default async function Notifications() {
  const s = await requirePerm('templates.manage', 'settings.manage');
  const sb = await supabaseServer();
  const [{ data: templates }, { data: conns }] = await Promise.all([
    sb.from('notification_templates').select('*').order('kind'),
    sb.from('connectors').select('type,name,is_enabled').eq('is_enabled', true),
  ]);
  const has = (suffix: string) => (conns ?? []).find((c) => c.type.endsWith(suffix))?.name ?? null;
  return (
    <div>
      <PageHeader eyebrow="Communication" title="Notification templates" subtitle="Choose which channels each event uses and write the message for each one. Templates go live after review and approval; edits to a live template are reviewed again while the approved version keeps sending." />
      <NotificationTemplates templates={templates ?? []} orgId={s.profile.org_id} productName={s.branding.product_name} canPublish={s.perms.has('content.publish')}
        connectors={{ email: has('_email'), sms: has('_sms'), whatsapp: has('_whatsapp'), push: has('fcm_push') }} myPhone={s.profile.email} />
    </div>
  );
}
