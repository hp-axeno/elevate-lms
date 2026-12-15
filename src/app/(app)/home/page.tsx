import { courseUrl, pathUrl } from '@/lib/urls';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, CalendarClock, Clock, Flame, Megaphone, PlayCircle, Sparkles, Swords, Trophy, Award } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { cn, daysUntil, fmtDate } from '@/lib/utils';
import { Bar, ProgressRing } from '@/components/ui';
import { RecommendationCard } from './recommendation-card';

export const metadata = { title: 'Home' };
type Home = {
  mandatory: { item_id: string; slug?: string; title: string; due_at: string | null; duration_min: number; status: string }[]; mandatory_done: number;
  assigned: { item_type: string; item_id: string; url: string; title: string; due_at: string | null; assigned_by: string | null }[];
  continue: { module_id: string; slug?: string; title: string; duration_min: number }[];
  paths: { id: string; slug?: string; title: string; description: string; total: number; done: number; status: string }[];
  week_xp: number; rank: number | null; challenges: number; badges: number;
};

export default async function HomePage({ searchParams }: { searchParams?: Promise<{ denied?: string }> }) {
  const denied = !!(await searchParams)?.denied;
  const s = await requireSession();
  const sb = await supabaseServer();
  const [{ data: home }, { data: recs }, { data: ann }] = await Promise.all([
    sb.rpc('my_home'), sb.rpc('recommend_modules', { p_limit: 6 }),
    sb.from('announcements').select('id,title,body,link').order('starts_at', { ascending: false }).limit(3),
  ]);
  const h = (home ?? {}) as Home;
  const first = s.profile.full_name.split(' ')[0];
  const mandTotal = h.mandatory.length + h.mandatory_done;
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-8">
      {denied && <p role="status" className="rounded-brand border border-warning/50 text-warning px-4 py-3 text-sm">You do not have access to that page. Ask an administrator if you need it.</p>}
      {/* hero */}
      <section className="relative overflow-hidden rounded-brand bg-primary text-primary-fg p-6 md:p-10 animate-rise">
        <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full game-gradient opacity-50 blur-3xl" />
        <div className="relative grid md:grid-cols-[minmax(0,1fr)_auto] gap-6 items-end">
          <div className="min-w-0">
            <p className="eyebrow !text-primary-fg/60">{greeting}</p>
            <h1 className="text-3xl md:text-4xl font-light caps mt-1">{first}</h1>
            <p className="mt-3 text-primary-fg/75 max-w-xl text-sm md:text-base">
              {h.mandatory.length ? `You have ${h.mandatory.length} mandatory item${h.mandatory.length > 1 ? 's' : ''} to finish. ` : 'All mandatory training is complete. '}
              {h.continue.length ? 'Pick up where you left off, or try' : 'Try'} a challenge to climb the leaderboard.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {h.continue[0] ? <Link href={courseUrl({ id: h.continue[0].module_id, slug: h.continue[0].slug })} className="btn max-w-full bg-primary-fg text-primary hover:opacity-90"><PlayCircle className="h-4 w-4 shrink-0" /><span className="min-w-0 truncate">Resume: {h.continue[0].title}</span></Link>
                : h.mandatory[0] ? <Link href={courseUrl({ id: h.mandatory[0].item_id, slug: h.mandatory[0].slug })} className="btn max-w-full bg-primary-fg text-primary hover:opacity-90"><PlayCircle className="h-4 w-4 shrink-0" /><span className="min-w-0 truncate">Start {h.mandatory[0].title}</span></Link>
                : <Link href="/learn" className="btn bg-primary-fg text-primary">Explore learning</Link>}
              <Link href="/compete" className="btn border border-primary-fg/30 text-primary-fg hover:bg-primary-fg/10"><Swords className="h-4 w-4" />Challenge a colleague</Link>
            </div>
          </div>
          <div className="grid grid-cols-4 md:grid-cols-2 gap-3 text-center">
            {[[Flame, s.profile.streak_days, 'day streak'], [Trophy, h.rank ? `#${h.rank}` : '—', 'this week'], [Sparkles, h.week_xp, 'XP this week'], [Award, h.badges, 'badges']].map(([I, v, l], i) => {
              const Icon = I as typeof Flame;
              return (
                <div key={i} className="rounded-brand bg-primary-fg/10 backdrop-blur px-3 py-3 md:min-w-[110px] animate-pop" style={{ animationDelay: `${i * 80}ms` }}>
                  <Icon className="h-4 w-4 mx-auto opacity-70" /><p className="text-xl md:text-2xl font-light mt-1">{v as React.ReactNode}</p><p className="text-[10px] uppercase tracking-wider opacity-60">{l as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {h.challenges > 0 && (
        <Link href="/compete" className="card flex items-center gap-4 p-4 border-accent/40 hover:shadow-lift transition animate-rise">
          <span className="h-10 w-10 rounded-full game-gradient text-white flex items-center justify-center animate-float"><Swords className="h-5 w-5" /></span>
          <div className="flex-1"><p className="font-medium">You have {h.challenges} challenge{h.challenges > 1 ? 's' : ''} waiting</p><p className="text-sm text-muted">Accept before they expire.</p></div>
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}

      {/* Mandatory first (MT-2) */}
      <section aria-labelledby="mand">
        <div className="flex items-end justify-between mb-3">
          <div><p className="eyebrow">Required</p><h2 id="mand" className="text-xl caps">Mandatory training</h2></div>
          {mandTotal > 0 && <p className="text-sm text-muted">{h.mandatory_done} of {mandTotal} complete</p>}
        </div>
        {h.mandatory.length === 0 ? (
          <div className="card p-5 flex items-center gap-3"><span className="chip bg-success/10 text-success">All done</span><p className="text-sm text-muted">You are fully compliant. Nice work.</p></div>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {h.mandatory.map((m, i) => {
              const d = daysUntil(m.due_at); const overdue = d !== null && d < 0; const soon = d !== null && d >= 0 && d <= 3;
              return (
                <Link key={m.item_id} href={courseUrl({ id: m.item_id, slug: m.slug })} style={{ animationDelay: `${i * 50}ms` }}
                  className={cn('card p-4 flex flex-col gap-3 hover:shadow-lift transition animate-rise', overdue && 'border-danger/50 bg-danger/[.03]')}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium leading-snug">{m.title}</p>
                    {overdue ? <span className="chip bg-danger/10 text-danger shrink-0"><AlertTriangle className="h-3 w-3" />Overdue</span>
                      : soon ? <span className="chip bg-warning/15 text-warning shrink-0">Due soon</span> : null}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted">
                    <span className="flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />{overdue ? `${-d!} day${-d! > 1 ? 's' : ''} overdue` : d === 0 ? 'Due today' : `Due ${fmtDate(m.due_at)}`}</span>
                    <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{m.duration_min} min</span>
                  </div>
                  <span className="text-xs text-accent font-medium mt-auto">{m.status === 'in_progress' ? 'Continue' : 'Start'} →</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {h.assigned.length > 0 && (
        <section>
          <p className="eyebrow">From your manager</p><h2 className="text-xl caps mb-3">Assigned to you</h2>
          <div className="card divide-y divide-line">
            {h.assigned.map((a) => (
              <Link key={a.item_id} href={a.url} className="flex items-center justify-between p-4 hover:bg-ink/[.02]">
                <div><p className="font-medium">{a.title}</p><p className="text-xs text-muted">Assigned by {a.assigned_by ?? 'your manager'}{a.due_at ? ` · due ${fmtDate(a.due_at)}` : ''}</p></div>
                <ArrowRight className="h-4 w-4 text-muted" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Learning paths */}
      <section>
        <div className="flex items-end justify-between mb-3"><div><p className="eyebrow">Your journey</p><h2 className="text-xl caps">Learning paths</h2></div><Link href="/learn" className="text-sm text-accent">Browse all</Link></div>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {h.paths.map((p, i) => {
            const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
            return (
              <Link key={p.id} href={pathUrl(p)} className="card p-5 flex gap-4 items-center hover:shadow-lift transition animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
                <ProgressRing value={pct} size={64} tone={pct === 100 ? 'success' : 'accent'} />
                <div className="min-w-0">
                  <p className="font-medium truncate">{p.title}</p>
                  <p className="text-xs text-muted line-clamp-2 mt-0.5">{p.description}</p>
                  <p className="text-xs mt-2">{p.done}/{p.total} modules</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* AI recommendations */}
      <section>
        <p className="eyebrow flex items-center gap-1"><Sparkles className="h-3 w-3" />Picked for you</p><h2 className="text-xl caps mb-3">Recommended next</h2>
        <div className="flex gap-3 overflow-x-auto scrollbar-none pb-2 -mx-4 px-4 snap-x">
          {(recs ?? []).map((r: { module_id: string; title: string; reason: string; duration_min: number; topic: string }, i: number) => (
            <RecommendationCard key={r.module_id} rec={r} index={i} />
          ))}
        </div>
      </section>

      {(ann ?? []).length > 0 && (
        <section className="grid md:grid-cols-2 gap-3">
          {(ann ?? []).map((a) => (
            <div key={a.id} className="card p-5 flex gap-3">
              <Megaphone className="h-5 w-5 text-accent shrink-0 mt-0.5" />
              <div><p className="font-medium">{a.title}</p><p className="text-sm text-muted mt-1">{a.body}</p>{a.link && <Link href={a.link} className="text-sm text-accent mt-2 inline-block">Open →</Link>}</div>
            </div>
          ))}
        </section>
      )}

      <section className="card p-5">
        <div className="flex items-center justify-between mb-2"><p className="text-sm font-medium">Level {s.profile.level}</p><p className="text-xs text-muted">{s.profile.xp.toLocaleString()} XP</p></div>
        <Bar value={Math.min(100, (s.profile.xp % 1000) / 10)} />
      </section>
    </div>
  );
}
