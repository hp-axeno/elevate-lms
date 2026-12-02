'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCircle2, Flame, Timer, XCircle, Zap } from 'lucide-react';
import type { Question } from '@/lib/types';
import { mergeQuizTemplate, type QuizTemplate } from '@/lib/gamification/templates';
import { cn } from '@/lib/utils';
import { blip } from './confetti';
import { haptic } from '@/lib/native';
import { Select } from '@/components/ui';

export type CheckResult = { correct: boolean; answer?: unknown; explanation?: string; combo?: number };
type Props = {
  questions: Question[];
  template?: Partial<QuizTemplate> | null;
  /** Lock in one answer. Return the verdict for instant feedback, or null when feedback is deferred (duels/competitions). */
  onAnswer: (q: Question, response: unknown) => Promise<CheckResult | null>;
  onFinish: (answers: Record<string, unknown>, elapsedMs: number) => void;
  sound?: boolean; title?: string; totalTimeSec?: number;
};

const shuffle = <T,>(a: T[], seed: number) => { const r = [...a]; let s = seed; for (let i = r.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [r[i], r[j]] = [r[j]!, r[i]!]; } return r; };

export function QuizPlayer({ questions, template, onAnswer, onFinish, sound, title, totalTimeSec }: Props) {
  const t = useMemo(() => mergeQuizTemplate(template), [template]);
  const [idx, setIdx] = useState(-1); // -1 = intro
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [verdict, setVerdict] = useState<CheckResult | null>(null);
  const [locked, setLocked] = useState(false);
  const [combo, setCombo] = useState(0);
  const [points, setPoints] = useState(0);
  const [pop, setPop] = useState<string | null>(null);
  const [multi, setMulti] = useState<string[]>([]);
  const [match, setMatch] = useState<Record<string, string>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [timer, setTimer] = useState<{ qid: string; left: number } | null>(null);
  const left = timer?.left ?? 0;
  const started = useRef(0);
  const qStarted = useRef(0);
  const q = idx >= 0 ? questions[idx] : undefined;
  const perQ = q?.time_sec ?? t.timer.per_question_sec;
  const total = totalTimeSec ?? 0;

  useEffect(() => {
    if (!q) return;
    setMulti([]); setMatch({}); setVerdict(null); setLocked(false);
    setOrder(q.type === 'ordering' ? (q.options ?? []).map((o) => o.id) : []);
    qStarted.current = Date.now(); setTimer({ qid: q.id, left: perQ });
  }, [idx]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = useCallback(async (response: unknown) => {
    if (!q || locked) return;
    setLocked(true);
    const next = { ...answers, [q.id]: response };
    setAnswers(next);
    const res = await onAnswer(q, response).catch(() => null);
    if (res) {
      setVerdict(res);
      const c = res.correct ? (res.combo ?? combo + 1) : 0;
      setCombo(c);
      if (res.correct) {
        const mult = t.combo.enabled ? Math.min(1 + Math.max(c - 1, 0) * t.combo.step, t.combo.max) : 1;
        const speed = Math.max(0, 1 - (Date.now() - qStarted.current) / (perQ * 1000));
        const gained = Math.round((q.points ?? 10) * mult + 5 * speed);
        setPoints((p) => p + gained); setPop(`+${gained}`); setTimeout(() => setPop(null), 900);
        if (sound) blip('good'); haptic('success');
      } else { if (sound) blip('bad'); haptic('error'); }
    }
    const delay = res ? (t.feedback.show_explanation && res.explanation ? 1800 : 1000) : 350;
    setTimeout(() => {
      if (idx + 1 >= questions.length) onFinish(next, Date.now() - started.current);
      else setIdx((i) => i + 1);
    }, delay);
  }, [q, locked, answers, onAnswer, combo, t, perQ, sound, idx, questions.length, onFinish]);

  // per-question timer
  useEffect(() => {
    // the countdown belongs to one question: never act on a timer left over from the previous one
    if (!q || locked || !t.timer.enabled || !timer || timer.qid !== q.id) return;
    if (timer.left <= 0) { commit(null); return; }
    const h = setTimeout(() => setTimer((x) => (x && x.qid === q.id ? { ...x, left: x.left - 1 } : x)), 1000);
    return () => clearTimeout(h);
  }, [timer, q, locked, t.timer.enabled, commit]);

  const bg = t.theme.background === 'brand' ? undefined : t.theme.background === 'solid' ? t.theme.from : `linear-gradient(140deg, ${t.theme.from}, ${t.theme.to})`;
  const style = { background: bg, color: t.theme.text } as React.CSSProperties;
  const card = t.theme.card === 'glass' ? 'bg-white/10 backdrop-blur border border-white/15 hover:bg-white/20' : 'bg-white text-ink border border-black/10 hover:shadow-lift';

  if (idx === -1) {
    return (
      <div className="rounded-brand p-8 md:p-14 text-center relative overflow-hidden min-h-[420px] flex flex-col items-center justify-center" style={style}>
        <div className="absolute -top-20 -right-20 h-72 w-72 rounded-full opacity-30 blur-3xl" style={{ background: t.theme.accent }} />
        <Zap className="h-10 w-10 animate-float" style={{ color: t.theme.accent }} />
        <p className="text-xs uppercase tracking-[.25em] opacity-70 mt-6">{title ?? 'Quiz'}</p>
        <h2 className="text-3xl md:text-4xl font-light caps mt-2">{t.layout.intro_title}</h2>
        <p className="opacity-80 mt-3 max-w-md">{t.layout.intro_subtitle}</p>
        <div className="flex gap-6 mt-6 text-sm opacity-80"><span>{questions.length} questions</span>{t.timer.enabled && <span>{perQ}s each</span>}{t.combo.enabled && <span>Combos ×{t.combo.max}</span>}</div>
        <button className="btn mt-8 h-12 px-10 text-base font-semibold animate-pop" style={{ background: t.theme.accent, color: '#0b1218' }}
          onClick={() => { started.current = Date.now(); setIdx(0); }}>Start</button>
      </div>
    );
  }
  if (!q) return null;

  const correctIds = Array.isArray(verdict?.answer) ? (verdict!.answer as string[]) : [];
  const optionState = (id: string) => {
    if (!locked) return '';
    const chosen = q.type === 'multi' ? multi.includes(id) : answers[q.id] === id || (Array.isArray(answers[q.id]) && (answers[q.id] as string[]).includes(id));
    if (!verdict) return chosen ? 'ring-2 ring-white/70' : 'opacity-60';
    if (correctIds.includes(id)) return 'ring-2 ring-emerald-400 bg-emerald-400/20 ' + (t.feedback.correct_anim === 'pop' ? 'animate-pop' : '');
    if (chosen) return 'ring-2 ring-rose-400 bg-rose-400/20 ' + (t.feedback.wrong_anim === 'shake' ? 'animate-shake' : '');
    return 'opacity-50';
  };
  const pct = (left / perQ) * 100; const R = 22; const C = 2 * Math.PI * R;

  return (
    <div className="rounded-brand p-5 md:p-10 relative overflow-hidden min-h-[480px]" style={style}>
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <span className="text-sm opacity-80">{idx + 1}/{questions.length}</span>
          {t.layout.show_progress && <div className="hidden sm:flex gap-1">{questions.map((_, i) => <span key={i} className={cn('h-1.5 w-6 rounded-full', i < idx ? 'bg-white/80' : i === idx ? 'bg-white' : 'bg-white/20')} />)}</div>}
        </div>
        <div className="flex items-center gap-4">
          {t.combo.enabled && combo > 1 && <span className="chip bg-amber-400/90 text-black animate-pop"><Flame className="h-3.5 w-3.5" />{t.combo.label} ×{Math.min(1 + (combo - 1) * t.combo.step, t.combo.max)}</span>}
          <span className="font-semibold tabular-nums relative">{points} pts{pop && t.layout.show_points_popup && <span className="absolute -top-5 right-0 text-emerald-300 text-sm animate-rise">{pop}</span>}</span>
          {t.timer.enabled && (t.timer.style === 'ring' ? (
            <span className="relative h-12 w-12" aria-label={`${left} seconds left`}>
              <svg className="-rotate-90" width="48" height="48"><circle cx="24" cy="24" r={R} stroke="rgba(255,255,255,.2)" strokeWidth="4" fill="none" />
                <circle cx="24" cy="24" r={R} stroke={left <= 5 ? '#fb7185' : t.theme.accent} strokeWidth="4" fill="none" strokeDasharray={C} strokeDashoffset={C - (pct / 100) * C} strokeLinecap="round" style={{ transition: 'stroke-dashoffset 1s linear' }} /></svg>
              <span className={cn('absolute inset-0 flex items-center justify-center text-sm font-semibold', left <= 5 && 'animate-pulse')}>{left}</span>
            </span>
          ) : <span className="flex items-center gap-1 text-sm"><Timer className="h-4 w-4" />{left}s</span>)}
        </div>
      </div>
      {t.timer.enabled && t.timer.style === 'bar' && <div className="h-1 bg-white/20 rounded-full mb-6 overflow-hidden"><div className="h-full transition-all duration-1000 ease-linear" style={{ width: `${pct}%`, background: t.theme.accent }} /></div>}

      <div key={q.id} className="animate-rise">
        {q.type === 'scenario' && <p className="text-xs uppercase tracking-[.2em] opacity-70 mb-2">Scenario</p>}
        <h3 className="text-xl md:text-2xl font-light leading-snug max-w-3xl">{q.prompt}</h3>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {q.image_url && <img src={q.image_url} alt="" className="mt-4 max-h-56 rounded-brand" />}
        {q.type === 'multi' && <p className="text-sm opacity-70 mt-1">Select all that apply</p>}

        {['mcq', 'true_false', 'scenario', 'image', 'identify'].includes(q.type) && (
          <div className={cn('grid gap-3 mt-6', t.layout.option_style === 'tiles' && (q.options?.length ?? 0) > 2 ? 'sm:grid-cols-2' : '', q.type === 'true_false' && 'grid-cols-2')}>
            {q.options?.map((o, i) => (
              <button key={o.id} disabled={locked} onClick={() => commit(o.id)}
                className={cn('rounded-brand p-4 text-left transition flex items-center gap-3 min-h-[60px] animate-rise', card, optionState(o.id))} style={{ animationDelay: `${i * 60}ms` }}>
                <span className="h-7 w-7 shrink-0 rounded-full border border-current/40 flex items-center justify-center text-xs opacity-80">{String.fromCharCode(65 + i)}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {o.image_url && <img src={o.image_url} alt="" className="h-12 rounded" />}<span>{o.text}</span>
              </button>
            ))}
          </div>
        )}
        {q.type === 'multi' && (
          <>
            <div className="grid sm:grid-cols-2 gap-3 mt-6">
              {q.options?.map((o) => (
                <button key={o.id} disabled={locked} onClick={() => setMulti((m) => m.includes(o.id) ? m.filter((x) => x !== o.id) : [...m, o.id])}
                  className={cn('rounded-brand p-4 text-left transition flex items-center gap-3', card, multi.includes(o.id) && !locked && 'ring-2 ring-white/70', optionState(o.id))}>
                  <span className={cn('h-5 w-5 rounded border border-current/50 flex items-center justify-center', multi.includes(o.id) && 'bg-white/80 text-black')}>{multi.includes(o.id) && <Check className="h-3.5 w-3.5" />}</span>{o.text}
                </button>
              ))}
            </div>
            {!locked && <button className="btn mt-5 font-semibold" style={{ background: t.theme.accent, color: '#0b1218' }} disabled={!multi.length} onClick={() => commit(multi)}>Lock in</button>}
          </>
        )}
        {q.type === 'match' && (
          <>
            <div className="mt-6 space-y-2">
              {q.left_options?.map((l) => (
                <div key={l.id} className={cn('rounded-brand p-3 flex flex-col sm:flex-row sm:items-center gap-2', card)}>
                  <span className="flex-1">{l.text}</span>
                  <Select disabled={locked} aria-label={`Match for ${l.text}`} value={match[l.id] ?? ''} onChange={(e) => setMatch((m) => ({ ...m, [l.id]: e.target.value }))}
                    className="rounded-brand bg-white text-ink px-3 h-10 text-sm sm:w-64">
                    <option value="">Choose…</option>{q.right_options?.map((r) => <option key={r.id} value={r.id}>{r.text}</option>)}
                  </Select>
                </div>
              ))}
            </div>
            {!locked && <button className="btn mt-5 font-semibold" style={{ background: t.theme.accent, color: '#0b1218' }} disabled={Object.keys(match).length < (q.left_options?.length ?? 0)} onClick={() => commit(match)}>Lock in</button>}
          </>
        )}
        {q.type === 'ordering' && (
          <>
            <ol className="mt-6 space-y-2">
              {order.map((id, i) => {
                const o = q.options?.find((x) => x.id === id);
                return (
                  <li key={id} className={cn('rounded-brand p-3 flex items-center gap-3', card)}>
                    <span className="text-sm opacity-70 w-5">{i + 1}</span><span className="flex-1">{o?.text}</span>
                    {!locked && <span className="flex gap-1">
                      <button className="p-1 rounded hover:bg-white/20 disabled:opacity-30" disabled={i === 0} aria-label="Move up" onClick={() => setOrder((x) => { const y = [...x]; [y[i - 1], y[i]] = [y[i]!, y[i - 1]!]; return y; })}><ArrowUp className="h-4 w-4" /></button>
                      <button className="p-1 rounded hover:bg-white/20 disabled:opacity-30" disabled={i === order.length - 1} aria-label="Move down" onClick={() => setOrder((x) => { const y = [...x]; [y[i + 1], y[i]] = [y[i]!, y[i + 1]!]; return y; })}><ArrowDown className="h-4 w-4" /></button>
                    </span>}
                  </li>
                );
              })}
            </ol>
            {!locked && <button className="btn mt-5 font-semibold" style={{ background: t.theme.accent, color: '#0b1218' }} onClick={() => commit(order)}>Lock in</button>}
          </>
        )}

        {verdict && (
          <div className={cn('mt-6 rounded-brand p-4 flex gap-3 items-start animate-rise', verdict.correct ? 'bg-emerald-400/15' : 'bg-rose-400/15')} role="status">
            {verdict.correct ? <CheckCircle2 className="h-5 w-5 text-emerald-300 shrink-0" /> : <XCircle className="h-5 w-5 text-rose-300 shrink-0" />}
            <div><p className="font-medium">{verdict.correct ? 'Correct!' : 'Not quite.'}</p>{t.feedback.show_explanation && verdict.explanation && <p className="text-sm opacity-85 mt-0.5">{verdict.explanation}</p>}</div>
          </div>
        )}
        {!verdict && locked && left <= 0 && <p className="mt-6 text-sm opacity-80">Time is up.</p>}
      </div>
      {total > 0 && <p className="absolute bottom-3 right-5 text-[11px] opacity-50">Total limit {Math.round(total / 60)} min</p>}
    </div>
  );
}

export { shuffle };
