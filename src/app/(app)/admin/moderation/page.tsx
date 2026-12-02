import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { ModerationQueue } from './queue';

export const metadata = { title: 'Moderation' };
export default async function Moderation() {
  const s = await requirePerm('community.moderate');
  const sb = await supabaseServer();
  const [{ data: reports }, { data: hidden }, { data: sus }] = await Promise.all([
    sb.from('comment_reports').select('*, comments(id,body,author_id,status,module_id,modules(title,slug))').eq('status', 'open').order('created_at'),
    sb.from('comments').select('id,body,author_id,status,module_id,moderated_at,modules(title)').eq('status', 'hidden').order('moderated_at', { ascending: false }).limit(50),
    sb.from('posting_suspensions').select('*'),
  ]);
  const ids = [...new Set([...(reports ?? []).flatMap((r) => [r.reporter_id, (r.comments as { author_id: string })?.author_id]), ...(hidden ?? []).map((h) => h.author_id), ...(sus ?? []).map((x) => x.user_id)].filter(Boolean))];
  const { data: ppl } = ids.length ? await sb.from('people_directory').select('id,full_name').in('id', ids) : { data: [] };
  return (
    <div>
      <PageHeader eyebrow="Community" title="Moderation" subtitle="Reported comments, hidden content and posting suspensions. Moderators can hide or restore but never edit what people wrote." />
      <ModerationQueue reports={(reports ?? []) as never} hidden={(hidden ?? []) as never} suspensions={(sus ?? []) as never} people={Object.fromEntries((ppl ?? []).map((p) => [p.id, p.full_name]))} me={{ id: s.userId, orgId: s.profile.org_id }} />
    </div>
  );
}
