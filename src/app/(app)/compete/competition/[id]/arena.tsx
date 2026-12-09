'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Clock, Crown, Download, Trophy, Users } from 'lucide-react';
import type { Question } from '@/lib/types';
import { supabaseBrowser } from '@/lib/supabase/client';
import { QuizPlayer } from '@/components/quiz-player';
import { saveFile } from '@/lib/save-file';
import { Avatar, StatusPill, Tabs, Spinner, toast } from '@/components/ui';
import { cn, fmtDateTime, toCsv } from '@/lib/utils';

type Ind = { user_id: string | null; name: string; avatar_url: string | null; is_me: boolean; score: number; correct: number; time_ms: number; rank: number | null };
type Grp = { id: string; name: string; members: number; score: number };
type Data = { competition: Record<string, any>; individuals: Ind[]; groups: Grp[] };

export function Arena({ initial, mine, sound, canManage }: { initial: Data; mine: { submitted_at: string | null; score: number | null; rank: number | null } | null; sound: boolean; canManage: boolean }) {
  const router = useRouter(); const sb = supabaseBrowser();
  const [data, setData] = useState(initial); const c = data.competition;
  const [tab, setTab] = useState<'groups' | 'individuals'>(c.kind === 'unit' || c.kind === 'team' ? 'groups' : 'individuals');
  const [questions, setQuestions] = useState<Question[] | null>(null); const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState('');
  useEffect(() => {
    const ch = sb.channel('comp-' + c.id).on('postgres_changes', { event: '*', schema: 'public', table: 'competition_participants', filter: `competition_id=eq.${c.id}` },
      () => sb.rpc('competition_standings', { p_id: c.id }).then(({ data }) => data && setData(data as Data))).subscribe();
    const poll = setInterval(() => sb.rpc('competition_standings', { p_id: c.id }).then(({ data }) => data && setData(data as Data)), 15000);
    return () => { sb.removeChannel(ch); clearInterval(poll); };
  }, [c.id, sb]);
  useEffect(() => {
    const tick = () => {
      const target = new Date(c.status === 'scheduled' ? c.starts_at : c.ends_at).getTime(); const d = Math.max(0, target - Date.now());
      const h = Math.floor(d / 3600000); const m = Math.floor((d % 3600000) / 60000); const s = Math.floor((d % 60000) / 1000);
      setLeft(h > 48 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m}m ${s}s`);
    };
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t);
  }, [c]);

  async function play() {
    setBusy(true); const { data: r, error } = await sb.rpc('play_competition', { p_id: c.id }); setBusy(false);
    if (error) return toast.error(error.message);
    setQuestions((r as { questions: Question[] }).questions);
  }
  async function finish(answers: Record<string, unknown>, ms: number) {
    setBusy(true); const { data: r, error } = await sb.rpc('submit_competition', { p_id: c.id, p_answers: answers, p_time_ms: ms }); setBusy(false); setQuestions(null);
    if (error) return toast.error(error.message);
    toast.success(`Submitted: ${(r as { score: number }).score} points`); router.refresh();
  }
  function exportCsv() {
    const text = toCsv(data.individuals.map((r, i) => ({ position: i + 1, name: r.name, score: r.score, correct: r.correct, seconds: (r.time_ms / 1000).toFixed(1) })));
    saveFile({ filename: `${c.name}.csv`, mime: 'text/csv', text }).catch((e: Error) => toast.error(e.message || 'The file could not be saved.'));
  }

  if (questions) return <QuizPlayer questions={questions} onAnswer={async () => null} onFinish={finish} sound={sound} title={c.name}
    template={{ timer: { enabled: true, per_question_sec: Math.max(Math.floor(c.time_limit_sec / questions.length), 8), style: 'ring' }, layout: { intro_title: c.name, intro_subtitle: 'Your score counts for your team. Accuracy first, speed second.', option_style: 'tiles', show_progress: true, show_points_popup: false } }} />;

  const maxG = Math.max(1, ...data.groups.map((g) => g.score));
  return (
    <div className="space-y-6">
      <Link href="/compete" className="text-sm text-muted">← Compete</Link>
      <div className="rounded-brand bg-primary text-primary-fg p-6 md:p-10 relative overflow-hidden">
        <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full game-gradient opacity-50 blur-3xl" />
        <div className="relative grid md:grid-cols-[1fr_auto] gap-6 items-end">
          <div>
            <div className="flex gap-2 items-center"><StatusPill status={c.status} /><span className="text-xs opacity-70 capitalize">{c.kind === 'unit' ? 'Dealership vs dealership' : c.kind}</span></div>
            <h1 className="text-3xl md:text-4xl font-light caps mt-3">{c.name}</h1>
            <p className="opacity-75 mt-2 max-w-2xl">{c.description}</p>
            {c.recognition && <p className="text-sm mt-3 flex items-center gap-2 opacity-90"><Trophy className="h-4 w-4 text-gold" />{c.recognition}</p>}
          </div>
          <div className="text-center">
            <p className="text-xs uppercase tracking-wider opacity-60 flex items-center gap-1 justify-center"><Clock className="h-3.5 w-3.5" />{c.status === 'scheduled' ? 'Starts in' : c.status === 'live' ? 'Ends in' : 'Ended'}</p>
            <p className="text-3xl font-light tabular-nums mt-1">{c.status === 'ended' ? fmtDateTime(c.ends_at) : left}</p>
            {c.status === 'live' && !mine?.submitted_at && <button className="btn bg-primary-fg text-primary mt-4 h-12 px-8 animate-pop" onClick={play} disabled={busy}>{busy ? <Spinner /> : 'Play now'}</button>}
            {mine?.submitted_at && <p className="mt-4 chip bg-primary-fg/15">You scored {mine.score}{mine.rank ? ` · #${mine.rank}` : ''}</p>}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <Tabs tabs={[...(data.groups.length ? [{ id: 'groups' as const, label: c.kind === 'unit' ? 'Dealerships' : 'Teams' }] : []), { id: 'individuals' as const, label: 'Individuals' }]} value={tab} onChange={setTab} />
        {canManage && <button className="btn-outline btn-sm" onClick={exportCsv}><Download className="h-3.5 w-3.5" />Export</button>}
      </div>
      {tab === 'groups' ? (
        <div className="card p-5 space-y-4">
          {data.groups.length === 0 && <p className="text-sm text-muted">No entries yet.</p>}
          {data.groups.map((g, i) => (
            <div key={g.id} className="animate-rise" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="flex justify-between text-sm mb-1"><span className="flex items-center gap-2">{i === 0 && <Crown className="h-4 w-4 text-gold" />}<span className="font-medium">{g.name}</span><span className="text-muted text-xs flex items-center gap-1"><Users className="h-3 w-3" />{g.members}</span></span><span className="tabular-nums">{g.score}</span></div>
              <div className="h-3 rounded-full bg-ink/10 overflow-hidden"><div className={cn('h-full rounded-full transition-all duration-1000', i === 0 ? 'bg-gold' : 'game-gradient')} style={{ width: `${(g.score / maxG) * 100}%` }} /></div>
            </div>
          ))}
          <p className="text-[11px] text-muted">Group score = average per participant ({c.scoring?.team_aggregate ?? 'average'}), so team size does not decide the winner.</p>
        </div>
      ) : (
        <ol className="card divide-y divide-line">
          {data.individuals.length === 0 && <p className="p-6 text-sm text-muted">No entries yet.</p>}
          {data.individuals.map((r, i) => (
            <li key={(r.user_id ?? '') + i} className={cn('flex items-center gap-3 px-4 py-3', r.is_me && 'bg-accent/5')}>
              <span className={cn('w-8 text-sm tabular-nums', i < 3 ? ['text-gold', 'text-silver', 'text-bronze'][i] : 'text-muted')}>#{i + 1}</span>
              <Avatar name={r.name} url={r.avatar_url} size={30} /><span className="flex-1 text-sm">{r.name}</span>
              <span className="text-xs text-muted">{r.correct} correct · {(r.time_ms / 1000).toFixed(1)}s</span><span className="w-14 text-right tabular-nums text-sm font-medium">{r.score}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
