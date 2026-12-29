'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Award, BookOpen, CalendarDays, CheckCircle2, Clock, FileText, Lock, RotateCcw, Star, Trophy, X, XCircle, Zap } from 'lucide-react';
import { BadgeIcon } from '@/components/badge-icon';
import type { ModuleContent, Question, QuizResult, Scene } from '@/lib/types';
import type { QuizTemplate } from '@/lib/gamification/templates';
import { supabaseBrowser } from '@/lib/supabase/client';
import { SceneView } from '@/components/scene-view';
import { QuizPlayer } from '@/components/quiz-player';
import { Confetti, blip } from '@/components/confetti';
import { Bar, ProgressRing, Spinner, toast } from '@/components/ui';
import { cn, fmtDate } from '@/lib/utils';
import { isLocked } from '@/lib/lesson-gate';

type Data = {
  module: { id: string; title: string; description: string; duration_min: number; pass_mark: number; max_attempts: number; topic: string | null; module_type: string; status: string;
    gamification?: { bonus_xp?: number; completion_badge_id?: string | null; leaderboard?: boolean } };
  version: { id: string; version_no: number; content: ModuleContent };
  attempt: { id: string; location: string | null; suspend_data: string | null; completion_status: string; success_status: string; version_id: string } | null;
  quiz_attempts_used: number; passed: boolean; answered?: string[]; blocked_by: { id: string; title: string }[]; template: Partial<QuizTemplate> | null;
};
type Stage = 'overview' | 'lesson' | 'quiz' | 'result';

export function ModulePlayer({ data, me, jobAids, myRating, sessions, preview, rewardBadge, explainer }: {
  data: Data; me: { id: string; orgId: string; sound: boolean; celebrations: boolean };
  jobAids: { id: string; title: string; description: string; url: string | null }[]; myRating: number | null;
  sessions: { id: string; title: string; starts_at: string }[]; preview: boolean; rewardBadge?: { name: string; icon: string; color: string } | null; explainer?: React.ReactNode;
}) {
  const sb = supabaseBrowser();
  const router = useRouter();
  const m = data.module; const scenes: Scene[] = data.version.content.scenes ?? []; const questions: Question[] = data.version.content.quiz?.questions ?? [];
  const [stage, setStage] = useState<Stage>('overview');
  const [i, setI] = useState(0);
  const [attemptId, setAttemptId] = useState<string | null>(data.attempt?.completion_status === 'incomplete' ? data.attempt.id : null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [fire, setFire] = useState(0);
  const [rating, setRating] = useState(myRating ?? 0);
  const [quizKey, setQuizKey] = useState(0);
  const tick = useRef(Date.now());
  const attemptsLeft = m.max_attempts === 0 ? Infinity : m.max_attempts - data.quiz_attempts_used;
  const resumeAt = useMemo(() => {
    if (data.attempt?.completion_status !== 'incomplete' || !data.attempt.location) return 0;
    const idx = scenes.findIndex((s) => s.id === data.attempt!.location); return idx > 0 ? idx : 0;
  }, [data.attempt, scenes]);
  const [resumeIdx, setResumeIdx] = useState(resumeAt);              // where "Resume" returns to (server position, or where the learner just exited)
  // answers already locked in on a resumed attempt are final: don't ask them again (they still count)
  const [answered, setAnswered] = useState<string[]>(data.answered ?? []);
  const shuffled = useMemo(() => {
    const open = questions.filter((q) => !answered.includes(q.id));
    if (!data.version.content.quiz?.shuffle) return open;
    return [...open].sort((a, b) => (a.id + quizKey).localeCompare(b.id + quizKey) * (quizKey % 2 ? -1 : 1));
  }, [questions, quizKey, data.version.content.quiz?.shuffle, answered]);

  const save = useCallback(async (loc: string, idx: number) => {
    if (!attemptId) return;
    const delta = Math.round((Date.now() - tick.current) / 1000); tick.current = Date.now();
    await sb.rpc('save_progress', { p_attempt: attemptId, p_location: loc, p_suspend_data: JSON.stringify({ scene: idx, v: data.version.id }), p_time_delta_sec: delta });
  }, [attemptId, sb, data.version.id]);

  // persist progress when leaving the page
  useEffect(() => {
    const h = () => { if (stage === 'lesson' && scenes[i]) save(scenes[i]!.id, i); };
    window.addEventListener('pagehide', h); return () => window.removeEventListener('pagehide', h);
  }, [stage, i, scenes, save]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  /** Leave the immersive lesson: save the position and return to the course page, where the button becomes "Resume". */
  function exitLesson() { if (scenes[i]) save(scenes[i]!.id, i); setResumeIdx(i); setStage('overview'); }
  useEffect(() => {
    if (stage !== 'lesson') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target as HTMLElement | null)?.closest?.('input,textarea,select,[role=listbox]')) return;
      if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Escape') exitLesson();
    };
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';        // the page behind the player never scrolls
    window.addEventListener('keydown', onKey); return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  });
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const locked = isLocked(scenes[i], checked);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { const t = e.touches[0]!; touch.current = { x: t.clientX, y: t.clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const a = touch.current; touch.current = null; if (!a) return; const t = e.changedTouches[0]!; const dx = t.clientX - a.x, dy = t.clientY - a.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);          // horizontal swipe only; vertical scrolling is untouched
  };

  async function begin(toQuiz = false) {
    setBusy(true);
    let id = attemptId;
    if (!id) {
      const { data: a, error } = await sb.rpc('start_attempt', { p_module: m.id });
      if (error) { toast.error(error.message); setBusy(false); return; }
      id = (a as { id: string }).id; setAttemptId(id);
    }
    tick.current = Date.now(); setBusy(false);
    if (toQuiz) { setStage('quiz'); setQuizKey((k) => k + 1); } else { setI(resumeIdx); setStage('lesson'); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function go(d: number) {
    const n = i + d;
    if (n < 0) return;
    if (d > 0 && isLocked(scenes[i], checked)) return;     // required check: answer first (any answer unlocks)
    if (n >= scenes.length) { save('quiz', i); setStage('quiz'); setQuizKey((k) => k + 1); return; }
    setI(n); save(scenes[n]!.id, n);
  }

  const onAnswer = useCallback(async (q: Question, response: unknown) => {
    const { data: r, error } = await sb.rpc('answer_question', { p_attempt: attemptId, p_question: q.id, p_response: response ?? null });
    if (error) { toast.error(error.message); return null; }
    return r as { correct: boolean; answer: unknown; explanation?: string; combo?: number };
  }, [sb, attemptId]);

  const [pending, setPending] = useState<{ answers: Record<string, unknown>; ms: number } | null>(null);
  const onFinish = useCallback(async (answers: Record<string, unknown>, ms: number) => {
    setBusy(true);
    const { data: r, error } = await sb.rpc('submit_quiz', { p_attempt: attemptId, p_answers: answers, p_quiz_time_ms: ms });
    setBusy(false);
    if (error) {
      // network failure: keep the answers and retry (server rejects duplicates, so retries are safe — NF-34)
      if (!navigator.onLine || /fetch|network/i.test(error.message)) { setPending({ answers, ms }); toast.info('You are offline. Your answers are saved and will be sent when you reconnect.'); return; }
      toast.error(error.message); return;
    }
    setPending(null);
    const res = r as QuizResult; setResult(res); setStage('result'); setAttemptId(null); setAnswered([]);
    if (res.passed && me.celebrations) { setFire(Date.now()); if (me.sound) blip('win'); }
    router.refresh();
  }, [sb, attemptId, me.celebrations, me.sound, router]);

  useEffect(() => {
    if (!pending) return;
    const retry = () => onFinish(pending.answers, pending.ms);
    window.addEventListener('online', retry); return () => window.removeEventListener('online', retry);
  }, [pending, onFinish]);

  async function rate(n: number) {
    setRating(n);
    const { error } = await sb.from('module_feedback').upsert({ user_id: me.id, module_id: m.id, org_id: me.orgId, rating: n });
    if (error) toast.error(error.message); else toast.success('Thanks for the feedback');
  }

  const progress = stage === 'quiz' ? 100 : 0;

  return (
    <div>
      <Confetti fire={fire} colors={data.template?.celebration?.colors} />
      <div className={cn('flex items-center gap-3 mb-4 text-sm', stage === 'lesson' && 'hidden')}>
        <Link href="/learn" className="text-muted hover:text-ink flex items-center gap-1"><ArrowLeft className="h-4 w-4" />Explore</Link>
        {preview && <span className="chip bg-warning/15 text-warning">Author preview · v{data.version.version_no}</span>}
      </div>

      {stage === 'quiz' && (
        <div className="sticky top-16 z-30 -mx-4 md:-mx-8 px-4 md:px-8 py-2 bg-bg/90 backdrop-blur mb-4">
          <div className="flex items-center gap-3"><p className="text-sm font-medium truncate flex-1">{m.title}</p><span className="text-xs text-muted">Quiz</span></div>
          <Bar value={progress} className="mt-1.5" />
        </div>
      )}

      {stage === 'overview' && explainer && (
        <div className="mb-6">
          {data.version.content.format === 'animated' && <p className="mb-2 text-sm" role="note"><b>Watch the animated lesson first.</b> <span className="text-muted">It has captions and a transcript. Then read the written lesson and take the quiz.</span></p>}
          {explainer}
        </div>
      )}
      {stage === 'overview' && (
        <div className="grid lg:grid-cols-[1fr_320px] gap-6 animate-rise">
          <div className="card overflow-hidden">
            <div className="game-gradient text-white p-6 md:p-10 min-h-[190px] md:min-h-[240px] flex flex-col justify-end">
              <h1 className="text-2xl md:text-4xl font-light caps leading-tight line-clamp-3">{m.title}</h1>
              {m.description && <p className="mt-3 text-white/85 md:text-lg line-clamp-2 max-w-2xl">{m.description}</p>}
            </div>
            <div className="p-6 md:p-8">
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <span className="flex items-center gap-1.5"><Clock className="h-4 w-4 text-muted" />{m.duration_min} min</span>
                <span className="flex items-center gap-1.5"><BookOpen className="h-4 w-4 text-muted" />{scenes.length} scenes</span>
                {data.version.content.format === 'animated' && explainer && <span className="chip border border-line">Animated lesson</span>}
              </div>
              {data.blocked_by.length > 0 ? (
                <div className="mt-6 card p-4 bg-warning/5 border-warning/30 flex gap-3"><Lock className="h-5 w-5 text-warning" /><div><p className="font-medium">Complete the prerequisite first</p>
                  {data.blocked_by.map((b) => <Link key={b.id} href={`/learn/courses/${b.id}`} className="text-sm text-accent block">{b.title} →</Link>)}</div></div>
              ) : (
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {data.passed ? (
                    <><span className="chip bg-success/10 text-success h-10 px-4"><CheckCircle2 className="h-4 w-4" />Completed</span><button className="btn-outline" onClick={() => begin(false)} disabled={busy}>Review lesson</button></>
                  ) : attemptsLeft <= 0 ? (
                    <p className="text-sm text-danger">You have used all quiz attempts. Ask your manager or an admin to reset.</p>
                  ) : (
                    <>
                      <button className="btn-primary h-12 px-8" onClick={() => begin(false)} disabled={busy}>{busy ? <Spinner /> : null}{resumeIdx > 0 ? `Resume at scene ${resumeIdx + 1}` : 'Start module'}</button>
                      {(data.attempt || data.quiz_attempts_used > 0) && <button className="text-sm text-muted hover:text-ink underline underline-offset-2" onClick={() => begin(true)} disabled={busy}>Go to quiz</button>}
                    </>
                  )}
                </div>
              )}
              <details className="mt-6 text-sm group">
                <summary className="cursor-pointer text-muted hover:text-ink select-none">More about this course</summary>
                <div className="flex flex-wrap gap-x-6 gap-y-2 mt-3">
                  <span className="flex items-center gap-1.5"><Trophy className="h-4 w-4 text-muted" />{questions.length} questions · pass {m.pass_mark}%</span>
                  {(m.gamification?.bonus_xp ?? 0) > 0 && <span className="flex items-center gap-1.5 text-accent"><Zap className="h-4 w-4" />+{m.gamification!.bonus_xp} bonus XP</span>}
                  {rewardBadge && <span className="flex items-center gap-1.5"><BadgeIcon name={rewardBadge.icon} className="h-4 w-4" style={{ color: rewardBadge.color }} />Earn the {rewardBadge.name} badge</span>}
                  {m.max_attempts > 0 && <span className="flex items-center gap-1.5"><RotateCcw className="h-4 w-4 text-muted" />{Math.max(attemptsLeft, 0)} of {m.max_attempts} attempts left</span>}
                </div>
              </details>
            </div>
          </div>
          <aside className="space-y-4">
            {jobAids.length > 0 && <div className="card p-5"><p className="eyebrow mb-3">Job aids</p>{jobAids.map((j) => (
              <a key={j.id} href={j.url ?? '#'} target="_blank" rel="noreferrer" className="flex gap-3 py-2 hover:text-accent"><FileText className="h-4 w-4 mt-0.5 shrink-0" /><span><span className="block text-sm font-medium">{j.title}</span><span className="block text-xs text-muted">{j.description}</span></span></a>))}</div>}
            {sessions.length > 0 && <div className="card p-5"><p className="eyebrow mb-3">Live sessions</p>{sessions.map((s) => (
              <Link key={s.id} href="/sessions" className="flex gap-3 py-2 hover:text-accent"><CalendarDays className="h-4 w-4 mt-0.5" /><span><span className="block text-sm font-medium">{s.title}</span><span className="block text-xs text-muted">{fmtDate(s.starts_at)}</span></span></Link>))}</div>}
            <div className="card p-5"><p className="eyebrow mb-2">Rate this module</p>
              <div className="flex gap-1" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => (
                <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => rate(n)}><Star className={cn('h-6 w-6 transition', n <= rating ? 'fill-gold text-gold' : 'text-muted')} /></button>))}</div></div>
          </aside>
        </div>
      )}

      {stage === 'lesson' && scenes[i] && mounted && createPortal(
        /* Immersive player: replaces the app shell. One slim header, one progress bar, one primary action; only the slide body scrolls. */
        <div className="fixed inset-0 z-[120] bg-bg flex flex-col h-dvh" role="dialog" aria-modal="true" aria-label={`${m.title}: lesson`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <header className="min-h-12 shrink-0 flex items-center gap-2 px-2 sm:px-4 border-b border-line bg-bg" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
            <button className="btn-ghost btn-sm !px-2" onClick={exitLesson} aria-label="Exit lesson and return to the course page (Esc)" title="Exit (Esc)"><X className="h-5 w-5" /></button>
            <kbd className="hidden md:inline text-[10px] text-muted border border-line rounded px-1 -ml-1" aria-hidden>Esc</kbd>
            <p className="flex-1 min-w-0 text-sm font-medium truncate text-center px-2" title={preview ? `${m.title} · author preview v${data.version.version_no}` : m.title}>{m.title}</p>
            <span className="text-xs tabular-nums text-muted w-14 text-right" aria-live="polite">{i + 1} / {scenes.length}</span>
          </header>
          <div className="h-[3px] shrink-0 bg-ink/10" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={scenes.length} aria-valuenow={i + 1}>
            <div className="h-full bg-accent transition-[width] duration-500" style={{ width: `${((i + 1) / scenes.length) * 100}%` }} />
          </div>
          <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-[720px] min-h-full flex flex-col justify-center px-5 sm:px-8 py-6 sm:py-10 slide-pad">
              <SceneView key={scenes[i]!.id} scene={scenes[i]!} onAnswered={() => setChecked((s0) => new Set(s0).add(scenes[i]!.id))} variant="player" courseTitle={m.title} meta={{ minutes: m.duration_min, scenes: scenes.length }} />
            </div>
          </main>
          <footer className="shrink-0 border-t border-line bg-bg px-4 py-3 flex items-center justify-between gap-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
            <button className="btn-ghost text-muted hover:text-ink" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous scene"><ArrowLeft className="h-4 w-4" />Back</button>
            <button className="btn-primary min-w-[120px]" onClick={() => go(1)} disabled={locked} autoFocus aria-label={locked ? 'Next scene (locked: answer the question first)' : i === scenes.length - 1 ? 'Start quiz' : 'Next scene'}>{locked ? 'Answer to continue' : i === scenes.length - 1 ? 'Start quiz' : 'Next'}<ArrowRight className="h-4 w-4" /></button>
          </footer>
        </div>, document.body)}

      {stage === 'quiz' && attemptId && (
        <div className="relative">
          {answered.length > 0 && <p className="text-sm text-muted mb-2">Resuming: {answered.length} of {questions.length} questions were already answered and still count.</p>}
          {shuffled.length === 0 ? <div className="card p-8 text-center"><p>All questions are answered.</p><button className="btn-primary mt-4" onClick={() => onFinish({}, 0)}>Submit quiz</button></div> :
          <QuizPlayer key={quizKey} questions={shuffled} template={data.template} onAnswer={onAnswer} onFinish={onFinish} sound={me.sound} title={m.title} />}
          {busy && <div className="absolute inset-0 bg-black/40 rounded-brand flex items-center justify-center text-white gap-2"><Spinner />Scoring…</div>}
          {pending && !busy && <div className="absolute inset-0 bg-black/60 rounded-brand flex flex-col items-center justify-center text-white gap-3 p-6 text-center"><p>Your answers are saved on this device. We will send them as soon as you are back online.</p><button className="btn bg-white text-ink" onClick={() => onFinish(pending.answers, pending.ms)}>Retry now</button></div>}
        </div>
      )}

      {stage === 'result' && result && (
        <div className="space-y-6 animate-rise">
          <div className={cn('card p-8 md:p-12 text-center relative overflow-hidden', result.passed && 'border-success/40')}>
            {result.passed && <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-64 rounded-full bg-gold/20 blur-3xl" />}
            <div className="relative">
              <div className="animate-pop inline-block"><ProgressRing value={result.score} size={120} stroke={8} tone={result.passed ? 'success' : 'accent'} label={<span className="text-2xl">{Math.round(result.score)}%</span>} /></div>
              <h2 className="text-3xl caps font-light mt-6">{result.passed ? (data.template?.celebration?.pass_message ?? 'Module complete!') : (data.template?.celebration?.fail_message ?? 'Not quite yet')}</h2>
              <p className="text-muted mt-2">{result.correct} of {result.total} correct · pass mark {result.pass_mark}%</p>
              <div className="flex justify-center gap-3 mt-6 flex-wrap">
                {result.xp_earned > 0 && <span className="chip bg-accent/10 text-accent text-sm px-4 py-1.5 animate-pop">+{result.xp_earned} XP</span>}
                <span className="chip bg-ink/5 text-sm px-4 py-1.5">Level {result.profile.level} · {result.profile.xp.toLocaleString()} XP</span>
                {result.new_badges.map((b) => <span key={b} className="chip bg-gold/20 text-ink text-sm px-4 py-1.5 animate-pop"><Award className="h-4 w-4 text-gold" />New badge</span>)}
              </div>
              <div className="flex justify-center gap-2 mt-8 flex-wrap">
                {!result.passed && (result.attempts_left ?? 1) > 0 && <>
                  <button className="btn-outline" onClick={() => begin(false)}><BookOpen className="h-4 w-4" />Refresher: review the lesson</button>
                  <button className="btn-primary" onClick={() => begin(true)}><RotateCcw className="h-4 w-4" />Retry quiz ({result.attempts_left ?? '∞'} left)</button>
                </>}
                <Link href="/home" className="btn-ghost">Back to home</Link>
                {result.passed && m.gamification?.leaderboard !== false && <Link href="/compete" className="btn-primary"><Trophy className="h-4 w-4" />Challenge a colleague on this</Link>}
              </div>
            </div>
          </div>
          <div className="card divide-y divide-line">
            <p className="p-4 eyebrow">Review answers</p>
            {result.results.map((r, k) => {
              const q = questions.find((x) => x.id === r.id);
              const correctText = Array.isArray(r.answer) ? (r.answer as string[]).map((a) => q?.options?.find((o) => o.id === a)?.text ?? a).join(', ') : '';
              return (
                <div key={r.id} className="p-4 flex gap-3">
                  {r.correct ? <CheckCircle2 className="h-5 w-5 text-success shrink-0" /> : <XCircle className="h-5 w-5 text-danger shrink-0" />}
                  <div><p className="text-sm font-medium">{k + 1}. {q?.prompt}</p>
                    {!r.correct && correctText && <p className="text-sm mt-1">Correct answer: <span className="font-medium">{correctText}</span></p>}
                    {r.explanation && <p className="text-sm text-muted mt-1">{r.explanation}</p>}
                    {r.source_ref && <p className="text-[11px] text-muted mt-1">Source: {r.source_ref}</p>}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
