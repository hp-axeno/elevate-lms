import Link from 'next/link';
import { Swords, Flag, Clock, Users } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, StatusPill } from '@/components/ui';
import { fmtDateTime, relTime } from '@/lib/utils';
import { Leaderboard } from './leaderboard';
import { NewChallenge } from './new-challenge';
import { challengeTitle, waitingOnMe } from '@/lib/challenges';

export const metadata = { title: 'Compete' };

export default async function Compete() {
  const s = await requireSession();
  const sb = await supabaseServer();
  const [{ data: challenges }, { data: comps }, { data: modules }, { data: cats }] = await Promise.all([
    // Only duels the signed-in user is part of: admins can read every challenge via RLS, but only participants can open one.
    sb.from('challenges').select('*').or(`challenger_id.eq.${s.userId},opponent_id.eq.${s.userId}`).order('created_at', { ascending: false }).limit(20),
    sb.from('competitions').select('*').in('status', ['live', 'scheduled', 'ended']).order('starts_at', { ascending: false }).limit(12),
    sb.from('modules').select('id,title').eq('status', 'published').order('title'),
    sb.from('catalogues').select('id,title').eq('status', 'published').order('title'),
  ]);
  const ids = [...new Set((challenges ?? []).flatMap((c) => [c.challenger_id, c.opponent_id]))];
  const { data: ppl } = ids.length ? await sb.from('people_directory').select('id,full_name').in('id', ids) : { data: [] };
  const name = (id: string) => (ppl ?? []).find((p) => p.id === id)?.full_name ?? 'Colleague';

  return (
    <div className="space-y-10">
      <PageHeader eyebrow="Challenge · Compete" title="Compete" subtitle="Duel colleagues, represent your team and climb the leaderboards."
        actions={<NewChallenge modules={modules ?? []} catalogues={cats ?? []} />} />

      {(comps ?? []).length > 0 && (
        <section>
          <h2 className="text-xl caps mb-3 flex items-center gap-2"><Flag className="h-5 w-5" />Competitions</h2>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {(comps ?? []).map((c, i) => (
              <Link key={c.id} href={`/compete/competition/${c.id}`} className="card overflow-hidden hover:shadow-lift transition animate-rise" style={{ animationDelay: `${i * 50}ms` }}>
                <div className={c.status === 'live' ? 'h-1.5 game-gradient animate-shimmer bg-[length:200%_100%]' : 'h-1.5 bg-line'} />
                <div className="p-5">
                  <div className="flex items-center justify-between"><StatusPill status={c.status} /><span className="text-xs text-muted capitalize">{c.kind === 'unit' ? 'Dealership vs dealership' : c.kind}</span></div>
                  <p className="font-medium mt-3">{c.name}</p><p className="text-sm text-muted line-clamp-2 mt-1">{c.description}</p>
                  <p className="text-xs text-muted mt-3 flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{c.status === 'scheduled' ? `Starts ${fmtDateTime(c.starts_at)}` : c.status === 'live' ? `Ends ${fmtDateTime(c.ends_at)}` : `Ended ${fmtDateTime(c.ends_at)}`}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="grid xl:grid-cols-[1fr_380px] gap-6">
        <Leaderboard />
        <section>
          <h2 className="text-xl caps mb-3 flex items-center gap-2"><Swords className="h-5 w-5" />Your challenges</h2>
          <div className="card divide-y divide-line">
            {(challenges ?? []).length === 0 && <p className="p-6 text-sm text-muted text-center">No challenges yet. Challenge a colleague to get started.</p>}
            {(challenges ?? []).map((c) => {
              const mine = waitingOnMe(c, s.userId);
              return (
                <Link key={c.id} href={`/compete/challenge/${c.id}`} className="flex items-center gap-3 p-4 hover:bg-ink/[.02]">
                  <span className={`h-9 w-9 rounded-full flex items-center justify-center ${mine ? 'game-gradient text-white animate-float' : 'bg-surface-alt'}`}><Swords className="h-4 w-4" /></span>
                  <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{challengeTitle(c, s.userId, name)}</p><p className="text-xs text-muted truncate">{c.topic_label} · {relTime(c.created_at)}</p></div>
                  {c.status === 'completed' ? <span className={`chip ${c.winner_id === s.userId ? 'bg-success/10 text-success' : c.winner_id ? 'bg-danger/10 text-danger' : 'bg-ink/10'}`}>{c.winner_id === s.userId ? 'Won' : c.winner_id ? 'Lost' : 'Draw'}</span>
                    : mine ? <span className="chip bg-accent/10 text-accent">Your turn</span> : <StatusPill status={c.status} />}
                </Link>
              );
            })}
          </div>
          <p className="text-xs text-muted mt-2 flex items-center gap-1"><Users className="h-3.5 w-3.5" />Challenges expire after 48 hours if not accepted.</p>
        </section>
      </div>
    </div>
  );
}
