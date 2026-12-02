'use client';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabaseBrowser } from '@/lib/supabase/client';
import { toast } from '@/components/ui';
import { relTime } from '@/lib/utils';

type C = { id: string; body: string; author_id: string; status: string; module_id: string; modules: { title: string; slug?: string } };
export function ModerationQueue({ reports, hidden, suspensions, people, me }: { reports: { id: string; reason: string; reporter_id: string; created_at: string; comments: C }[]; hidden: (C & { moderated_at: string })[]; suspensions: { user_id: string; reason: string; until: string | null }[]; people: Record<string, string>; me: { id: string; orgId: string } }) {
  const router = useRouter(); const sb = supabaseBrowser();
  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => { const { error } = await p; if (error) toast.error(error.message); else { toast.success(ok); router.refresh(); } };
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <section><h2 className="text-lg caps mb-2">Reported ({reports.length})</h2>
        <div className="card divide-y divide-line">{reports.length === 0 && <p className="p-6 text-sm text-muted">Nothing reported.</p>}
          {reports.map((r) => (
            <div key={r.id} className="p-4 space-y-2"><p className="text-xs text-muted">{people[r.reporter_id]} reported {relTime(r.created_at)} · “{r.reason}”</p>
              <blockquote className="text-sm border-l-2 border-line pl-3">{r.comments?.body}</blockquote>
              <p className="text-xs">by {people[r.comments?.author_id]} on <Link className="text-accent" href={`/learn/courses/${r.comments?.modules?.slug ?? r.comments?.module_id}`}>{r.comments?.modules?.title}</Link></p>
              <div className="flex gap-2 flex-wrap">
                <button className="btn-danger btn-sm" onClick={async () => { await run(sb.from('comments').update({ status: 'hidden' }).eq('id', r.comments.id), 'Hidden'); await sb.from('comment_reports').update({ status: 'actioned' }).eq('comment_id', r.comments.id); router.refresh(); }}>Hide comment</button>
                <button className="btn-outline btn-sm" onClick={() => run(sb.from('comment_reports').update({ status: 'dismissed' }).eq('id', r.id), 'Dismissed')}>Dismiss</button>
                <button className="btn-ghost btn-sm" onClick={() => { const reason = prompt('Reason for suspension'); if (reason) run(sb.from('posting_suspensions').upsert({ user_id: r.comments.author_id, org_id: me.orgId, reason, until: new Date(Date.now() + 7 * 864e5).toISOString(), created_by: me.id }), 'Posting suspended for 7 days'); }}>Suspend author 7 days</button>
              </div></div>))}</div></section>
      <section className="space-y-6">
        <div><h2 className="text-lg caps mb-2">Hidden</h2><div className="card divide-y divide-line">{hidden.length === 0 && <p className="p-6 text-sm text-muted">None.</p>}
          {hidden.map((h) => <div key={h.id} className="p-4 flex gap-3 items-start"><p className="text-sm flex-1">{h.body}<span className="block text-xs text-muted mt-1">{people[h.author_id]} · {h.modules?.title}</span></p>
            <button className="btn-outline btn-sm" onClick={() => run(sb.from('comments').update({ status: 'visible' }).eq('id', h.id), 'Restored')}>Restore</button></div>)}</div></div>
        <div><h2 className="text-lg caps mb-2">Suspensions</h2><div className="card divide-y divide-line">{suspensions.length === 0 && <p className="p-6 text-sm text-muted">None.</p>}
          {suspensions.map((x) => <div key={x.user_id} className="p-4 flex items-center gap-3"><p className="text-sm flex-1">{people[x.user_id]}<span className="block text-xs text-muted">{x.reason}{x.until ? ` · until ${new Date(x.until).toLocaleDateString('en-GB')}` : ''}</span></p>
            <button className="btn-outline btn-sm" onClick={() => run(sb.from('posting_suspensions').delete().eq('user_id', x.user_id), 'Lifted')}>Lift</button></div>)}</div></div>
      </section>
    </div>
  );
}
