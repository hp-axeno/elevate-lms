import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { AnnouncementsAdmin } from './announcements-admin';

export const metadata = { title: 'Announcements' };
export default async function Announcements() {
  const s = await requirePerm('announcements.manage');
  const sb = await supabaseServer();
  const [{ data: ann }, { data: aids }, { data: units }, { data: roles }, { data: modules }] = await Promise.all([
    sb.from('announcements').select('*').order('starts_at', { ascending: false }), sb.from('job_aids').select('*').order('created_at', { ascending: false }),
    sb.from('org_units').select('id,name,depth').order('depth'), sb.from('roles').select('key,name'), sb.from('modules').select('id,title').eq('status', 'published').order('title'),
  ]);
  return (<div><PageHeader eyebrow="Communication" title="Announcements & job aids" subtitle="Targeted announcements on learners’ home pages, and quick-reference job aids linked to modules." />
    <AnnouncementsAdmin ann={(ann ?? []) as never} aids={(aids ?? []) as never} units={units ?? []} roles={roles ?? []} modules={modules ?? []} me={{ id: s.userId, orgId: s.profile.org_id }} /></div>);
}
