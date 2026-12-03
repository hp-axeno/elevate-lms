'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Crown, Swords, Timer } from 'lucide-react';
import type { Question } from '@/lib/types';
import { supabaseBrowser } from '@/lib/supabase/client';
import { QuizPlayer } from '@/components/quiz-player';
import { Avatar, Spinner, toast } from '@/components/ui';
import { Confetti, blip } from '@/components/confetti';
import { cn } from '@/lib/utils';

type P = { id: string; full_name: string; avatar_url: string | null; level: number };
type Data = { challenge: Record<string, any>; challenger: P; opponent: P; questions: Question[] };

export function Battle({ data, me, sound }: { data: Data; me: string; sound: boolean }) {
  const router = useRouter();
  const c = data.challenge;
  const iAmChallenger = c.challenger_id === me;
  const myDone = iAmChallenger ? c.challenger_done_at : c.opponent_done_at;
  const [playing, setPlaying] = useState(false); const [busy, setBusy] = useState(false); const [fire, setFire] = useState(0);
  const sb = supabaseBrowser();

  async function respond(accept: boolean) {
    setBusy(true); const { error } = await sb.rpc('respond_challenge', { p_id: c.id, p_accept: accept }); setBusy(false);
    if (error) toast.error(error.message); else { if (accept) setPlaying(true); router.refresh(); }
  }
  async function finish(answers: Record<string, unknown>, ms: number) {
    setBusy(true);
    const { data: r, error } = await sb.rpc('submit_challenge', { p_id: c.id, p_answers: answers, p_time_ms: ms });
    setBusy(false); setPlaying(false);
    if (error) return toast.error(error.message);
    const res = r as { score: number; correct: number; total: number; status: string; winner_id: string | null };
    toast.success(`You scored ${res.score} (${res.correct}/${res.total})`);
    if (res.status === 'completed' && res.winner_id === me) { setFire(Date.now()); if (sound) blip('win'); }
    router.refresh();
  }

  const Side = ({ p, score, done, time }: { p: P; score: number | null; done: boolean; time: number | null }) => (
    <div className={cn('flex-1 text-center p-4', c.winner_id === p.id && 'animate-pop')}>
      <div className="relative inline-block">
        <Avatar name={p.full_name} url={p.avatar_url} size={80} className={cn('ring-4', c.winner_id === p.id ? 'ring-gold' : 'ring-white/20')} />
        {c.winner_id === p.id && <Crown className="h-7 w-7 text-gold absolute -top-5 left-1/2 -translate-x-1/2 animate-float" />}
      </div>
      <p className="mt-3 font-medium">{p.full_name}{p.id === me && ' (you)'}</p><p className="text-xs opacity-70">Level {p.level}</p>
      <p className="text-4xl font-light mt-3 tabular-nums">{c.status === 'completed' || p.id === me ? (score ?? '—') : done ? '✓' : '…'}</p>
      {time != null && (c.status === 'completed' || p.id === me) && <p className="text-xs opacity-70 flex items-center justify-center gap-1"><Timer className="h-3 w-3" />{(time / 1000).toFixed(1)}s</p>}
    </div>
  );

  if (playing) return <QuizPlayer questions={data.questions} onAnswer={async () => null} onFinish={finish} sound={sound} title={`Challenge · ${c.topic_label}`}
    template={{ timer: { enabled: true, per_question_sec: Math.max(Math.floor(c.time_limit_sec / data.questions.length), 8), style: 'bar' }, layout: { intro_title: 'Battle!', intro_subtitle: 'Same questions, same rules. Fastest correct answers win.', option_style: 'tiles', show_progress: true, show_points_popup: false } }} />;

  return (
    <div className="space-y-6">
      <Confetti fire={fire} />
      <Link href="/compete" className="text-sm text-muted">← Compete</Link>
      <div className="rounded-brand text-white p-6 md:p-10 relative overflow-hidden" style={{ background: 'linear-gradient(140deg,#0F1B26,#27455C)' }}>
        <p className="text-center text-xs uppercase tracking-[.25em] opacity-70">{c.topic_label} · {c.question_count} questions · {c.time_limit_sec}s</p>
        <div className="flex items-center mt-6">
          <Side p={data.challenger} score={c.challenger_score} done={!!c.challenger_done_at} time={c.challenger_time_ms} />
          <div className="px-2 md:px-8"><span className="h-14 w-14 md:h-20 md:w-20 rounded-full bg-white/10 flex items-center justify-center animate-pop"><Swords className="h-7 w-7 md:h-9 md:w-9" /></span></div>
          <Side p={data.opponent} score={c.opponent_score} done={!!c.opponent_done_at} time={c.opponent_time_ms} />
        </div>
        <div className="text-center mt-8">
          {c.status === 'completed' ? <p className="text-2xl caps font-light">{c.winner_id === me ? 'Victory!' : c.winner_id ? 'Good fight. Rematch?' : 'A draw!'}</p>
            : c.status === 'pending' && !iAmChallenger ? (
              <div className="flex gap-2 justify-center"><button className="btn bg-white text-ink" disabled={busy} onClick={() => respond(true)}>{busy && <Spinner />}Accept & play</button><button className="btn border border-white/30" disabled={busy} onClick={() => respond(false)}>Decline</button></div>
            ) : ['pending', 'accepted'].includes(c.status) && !myDone ? (
              <button className="btn bg-white text-ink h-12 px-10 animate-pop" onClick={() => setPlaying(true)}>Play now</button>
            ) : ['pending', 'accepted'].includes(c.status) ? <p className="opacity-80">Waiting for your opponent…</p>
            : <p className="opacity-80 capitalize">Challenge {c.status}</p>}
        </div>
      </div>
      {c.status === 'completed' && (
        <div className="card divide-y divide-line">
          <p className="p-4 eyebrow">Answers</p>
          {data.questions.map((q, i) => (
            <div key={q.id} className="p-4 text-sm"><p className="font-medium">{i + 1}. {q.prompt}</p>
              <p className="text-muted mt-1">Answer: {(q.correct as string[] | undefined)?.map((a) => q.options?.find((o) => o.id === a)?.text).join(', ')}</p>
              {q.explanation && <p className="text-muted text-xs mt-1">{q.explanation}</p>}</div>
          ))}
        </div>
      )}
    </div>
  );
}
