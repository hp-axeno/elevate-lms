import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { SettingsAdmin } from './settings-admin';

export const metadata = { title: 'Settings' };
export default async function Settings() {
  const s = await requirePerm('settings.manage');
  const sb = await supabaseServer();
  const [{ data: org }, { data: policies }, { data: rules }, { data: roles }, { data: units }, { data: modules }, { data: cats }, { data: paths }] = await Promise.all([
    sb.from('organizations').select('*').single(), sb.from('reminder_policies').select('*').order('created_at'), sb.from('enrollment_rules').select('*').order('created_at'),
    sb.from('roles').select('key,name').eq('is_active', true), sb.from('org_units').select('id,name,depth').order('depth').order('name'),
    sb.from('modules').select('id,title').eq('status', 'published').order('title'), sb.from('catalogues').select('id,title').order('title'), sb.from('learning_paths').select('id,title').order('title'),
  ]);
  return (
    <div>
      <PageHeader eyebrow="Configuration" title="Settings" subtitle="Reminder & escalation policies, automatic enrolment rules, community and engagement settings, data retention." />
      <SettingsAdmin org={org} policies={(policies ?? []) as never} rules={(rules ?? []) as never} roles={roles ?? []} units={units ?? []} items={{ module: modules ?? [], catalogue: cats ?? [], path: paths ?? [] }} orgId={s.profile.org_id} />
    </div>
  );
}
