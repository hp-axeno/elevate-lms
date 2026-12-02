import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, Empty } from '@/components/ui';
import { SessionsClient } from './sessions-client';
import { CalendarDays } from 'lucide-react';

export const metadata = { title: 'Live sessions' };
export default async function Sessions() {
  const s = await requireSession();
  const sb = await supabaseServer();
  const canManage = s.perms.has('sessions.manage');
  const [{ data: sessions }, { data: mine }, { data: modules }, { data: seats }, { data: links }] = await Promise.all([
    sb.from('live_sessions').select('id,title,description,module_id,starts_at,ends_at,location,capacity,delivery_mode,status, session_registrations(status,user_id,full_name,email,phone,notes,accessibility_notes)')
      .gte('ends_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('starts_at'),
    sb.from('session_registrations').select('session_id,status').eq('user_id', s.userId),
    sb.from('modules').select('id,title').eq('status', 'published').order('title'),
    sb.from('session_seats').select('session_id,taken,waitlisted'),             // real seat counts (RLS hides other people's registrations)
    canManage ? sb.from('live_session_links').select('session_id,meeting_url') : Promise.resolve({ data: [] as { session_id: string; meeting_url: string }[] }),   // links are manager-only; learners get them from the join API
  ]);
  return (
    <div>
      <PageHeader eyebrow="Instructor-led" title="Live sessions" subtitle="Classroom and virtual sessions. Register with your details, then join online or attend in person." />
      {(sessions ?? []).length === 0 && !canManage ? <Empty icon={<CalendarDays className="h-8 w-8" />} title="No sessions scheduled" text="Nothing is scheduled right now. Check back soon." /> :
        <SessionsClient sessions={(sessions ?? []) as never} mine={Object.fromEntries((mine ?? []).map((m) => [m.session_id, m.status]))}
          seats={Object.fromEntries((seats ?? []).map((x) => [x.session_id, { taken: x.taken as number, waitlisted: x.waitlisted as number }]))}
          links={Object.fromEntries((links ?? []).map((l) => [l.session_id, l.meeting_url]))}
          canManage={canManage} modules={modules ?? []} profile={{ full_name: s.profile.full_name ?? '', email: s.profile.email ?? '', phone: s.profile.phone ?? '' }} />}
    </div>
  );
}
