'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { ModuleContent, Question, QuestionType } from '@/lib/types';
import { Field, Spinner, toast, Select } from '@/components/ui';
import { cn, uid } from '@/lib/utils';

const TYPES: { t: QuestionType; l: string }[] = [
  { t: 'mcq', l: 'Multiple choice' }, { t: 'multi', l: 'Multiple answers' }, { t: 'true_false', l: 'True / false' }, { t: 'scenario', l: 'Scenario' },
  { t: 'image', l: 'Picture-based' }, { t: 'identify', l: 'Identify product/feature' }, { t: 'match', l: 'Match the following' }, { t: 'ordering', l: 'Put in order' },
];
function blank(t: QuestionType): Question {
  const id = uid('q');
  if (t === 'true_false') return { id, type: t, prompt: '', options: [{ id: 'o0', text: 'True' }, { id: 'o1', text: 'False' }], correct: ['o0'], points: 10, time_sec: 20 };
  if (t === 'match') return { id, type: t, prompt: 'Match each item', left_options: [{ id: 'l1', text: '' }, { id: 'l2', text: '' }], right_options: [{ id: 'r1', text: '' }, { id: 'r2', text: '' }], correct: { l1: 'r1', l2: 'r2' }, points: 10, time_sec: 45 };
  if (t === 'ordering') return { id, type: t, prompt: 'Put these in the right order', options: [{ id: 'o1', text: 'First' }, { id: 'o2', text: 'Second' }, { id: 'o3', text: 'Third' }], correct: ['o1', 'o2', 'o3'], points: 10, time_sec: 45 };
  return { id, type: t, prompt: '', options: [{ id: 'o0', text: '' }, { id: 'o1', text: '' }, { id: 'o2', text: '' }], correct: [], points: 10, time_sec: 30 };
}

export function QuizEditor({ content, onChange }: { content: ModuleContent; onChange: (c: ModuleContent) => void }) {
  const qs = content.quiz.questions; const [busy, setBusy] = useState(false);
  const setQs = (l: Question[]) => onChange({ ...content, quiz: { ...content.quiz, questions: l } });
  const patch = (i: number, p: Partial<Question>) => setQs(qs.map((q, k) => (k === i ? { ...q, ...p } : q)));
  const setQuiz = (p: Partial<ModuleContent['quiz']>) => onChange({ ...content, quiz: { ...content.quiz, ...p } });
  async function more() {
    setBusy(true);
    const r = await fetch('/api/ai/questions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content, count: 3 }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) return toast.error(j.error); setQs([...qs, ...j.questions]); toast.success(`${j.questions.length} questions drafted. Check each one.`);
  }
  return (
    <div className="space-y-4">
      <div className="card p-4 flex flex-wrap gap-4 items-end">
        <Field label="Quiz time limit (sec, 0 = per question only)"><input type="number" min={0} className="input w-40" value={content.quiz.time_limit_sec ?? 0} onChange={(e) => setQuiz({ time_limit_sec: +e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm pb-2"><input type="checkbox" checked={!!content.quiz.shuffle} onChange={(e) => setQuiz({ shuffle: e.target.checked })} />Shuffle questions</label>
        <div className="flex-1" />
        <details className="relative"><summary className="btn-primary cursor-pointer list-none"><Plus className="h-4 w-4" />Add question</summary>
          <div className="absolute right-0 z-20 mt-1 card shadow-lift p-1 w-56">{TYPES.map((t) => <button key={t.t} className="block w-full text-left px-3 py-2 text-sm hover:bg-ink/5 rounded" onClick={(e) => { setQs([...qs, blank(t.t)]); (e.currentTarget.closest('details') as HTMLDetailsElement).open = false; }}>{t.l}</button>)}</div></details>
        <button className="btn-accent" onClick={more} disabled={busy}>{busy ? <Spinner /> : <Sparkles className="h-4 w-4" />}Draft 3 more with AI</button>
      </div>
      {qs.map((q, i) => {
        const correct = (Array.isArray(q.correct) ? q.correct : []) as string[];
        return (
          <div key={q.id} className="card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-primary text-primary-fg text-xs flex items-center justify-center">{i + 1}</span>
              <Select className="input !h-8 !w-56 text-xs" value={q.type} onChange={(e) => patch(i, { ...blank(e.target.value as QuestionType), id: q.id, prompt: q.prompt, explanation: q.explanation })} aria-label="Question type">{TYPES.map((t) => <option key={t.t} value={t.t}>{t.l}</option>)}</Select>
              <div className="flex-1" />
              <button className="btn-ghost btn-sm" disabled={i === 0} onClick={() => { const l = [...qs]; [l[i - 1], l[i]] = [l[i]!, l[i - 1]!]; setQs(l); }} aria-label="Up"><ArrowUp className="h-3.5 w-3.5" /></button>
              <button className="btn-ghost btn-sm" disabled={i === qs.length - 1} onClick={() => { const l = [...qs]; [l[i + 1], l[i]] = [l[i]!, l[i + 1]!]; setQs(l); }} aria-label="Down"><ArrowDown className="h-3.5 w-3.5" /></button>
              <button className="btn-ghost btn-sm text-danger" onClick={() => setQs(qs.filter((_, k) => k !== i))} aria-label="Delete question"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            <textarea className="input" rows={2} placeholder="Question" value={q.prompt} onChange={(e) => patch(i, { prompt: e.target.value })} />
            {['image', 'identify'].includes(q.type) && <input className="input" placeholder="Image URL" value={q.image_url ?? ''} onChange={(e) => patch(i, { image_url: e.target.value })} />}
            {['mcq', 'multi', 'true_false', 'scenario', 'image', 'identify'].includes(q.type) && (
              <div className="space-y-1.5">
                {q.options?.map((o, oi) => (
                  <div key={o.id} className="flex gap-2 items-center">
                    <input type={q.type === 'multi' ? 'checkbox' : 'radio'} name={`c-${q.id}`} checked={correct.includes(o.id)} aria-label="Correct answer"
                      onChange={(e) => patch(i, { correct: q.type === 'multi' ? (e.target.checked ? [...correct, o.id] : correct.filter((x) => x !== o.id)) : [o.id] })} />
                    <input className={cn('input !h-9', correct.includes(o.id) && 'border-success')} value={o.text} disabled={q.type === 'true_false'} placeholder={`Option ${oi + 1}`}
                      onChange={(e) => patch(i, { options: q.options!.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} />
                    {q.type !== 'true_false' && <button className="btn-ghost btn-sm" disabled={(q.options?.length ?? 0) <= 2} onClick={() => patch(i, { options: q.options!.filter((x) => x.id !== o.id), correct: correct.filter((x) => x !== o.id) })} aria-label="Remove option"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>))}
                {q.type !== 'true_false' && <button className="btn-ghost btn-sm" onClick={() => patch(i, { options: [...(q.options ?? []), { id: uid('o'), text: '' }] })}><Plus className="h-3.5 w-3.5" />Option</button>}
              </div>
            )}
            {q.type === 'ordering' && (
              <div className="space-y-1.5"><p className="text-xs text-muted">Enter items in the correct order. Learners see them shuffled.</p>
                {q.options?.map((o, oi) => <div key={o.id} className="flex gap-2 items-center"><span className="w-5 text-xs text-muted">{oi + 1}</span><input className="input !h-9" value={o.text} onChange={(e) => { const opts = q.options!.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)); patch(i, { options: opts, correct: opts.map((x) => x.id) }); }} />
                  <button className="btn-ghost btn-sm" onClick={() => { const opts = q.options!.filter((x) => x.id !== o.id); patch(i, { options: opts, correct: opts.map((x) => x.id) }); }} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></button></div>)}
                <button className="btn-ghost btn-sm" onClick={() => { const opts = [...(q.options ?? []), { id: uid('o'), text: '' }]; patch(i, { options: opts, correct: opts.map((x) => x.id) }); }}><Plus className="h-3.5 w-3.5" />Item</button></div>
            )}
            {q.type === 'match' && (
              <div className="space-y-1.5"><p className="text-xs text-muted">Each left item is matched to the right item on the same row. Learners see the right column shuffled.</p>
                {q.left_options?.map((l, li) => { const r = q.right_options?.[li]; return (
                  <div key={l.id} className="grid grid-cols-[1fr_auto_1fr_auto] gap-2 items-center">
                    <input className="input !h-9" value={l.text} placeholder="Item" onChange={(e) => patch(i, { left_options: q.left_options!.map((x) => (x.id === l.id ? { ...x, text: e.target.value } : x)) })} /><span>→</span>
                    <input className="input !h-9" value={r?.text ?? ''} placeholder="Match" onChange={(e) => patch(i, { right_options: q.right_options!.map((x, k) => (k === li ? { ...x, text: e.target.value } : x)) })} />
                    <button className="btn-ghost btn-sm" onClick={() => { const L = q.left_options!.filter((_, k) => k !== li); const R = q.right_options!.filter((_, k) => k !== li); patch(i, { left_options: L, right_options: R, correct: Object.fromEntries(L.map((x, k) => [x.id, R[k]!.id])) }); }} aria-label="Remove pair"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>); })}
                <button className="btn-ghost btn-sm" onClick={() => { const L = [...(q.left_options ?? []), { id: uid('l'), text: '' }]; const R = [...(q.right_options ?? []), { id: uid('r'), text: '' }]; patch(i, { left_options: L, right_options: R, correct: Object.fromEntries(L.map((x, k) => [x.id, R[k]!.id])) }); }}><Plus className="h-3.5 w-3.5" />Pair</button></div>
            )}
            <div className="grid md:grid-cols-[1fr_100px_100px_140px] gap-2">
              <input className="input" placeholder="Explanation shown after answering" value={q.explanation ?? ''} onChange={(e) => patch(i, { explanation: e.target.value })} />
              <input type="number" className="input" min={1} title="Points" value={q.points ?? 10} onChange={(e) => patch(i, { points: +e.target.value })} aria-label="Points" />
              <input type="number" className="input" min={5} title="Seconds" value={q.time_sec ?? 30} onChange={(e) => patch(i, { time_sec: +e.target.value })} aria-label="Seconds" />
              <input className="input" placeholder="Topic" value={q.topic ?? ''} onChange={(e) => patch(i, { topic: e.target.value })} />
            </div>
            {q.source_ref && <p className="text-[11px] text-muted">Source: {q.source_ref} {content.sources?.find((s) => s.ref === q.source_ref) && `— “${content.sources.find((s) => s.ref === q.source_ref)!.excerpt.slice(0, 160)}…”`}</p>}
          </div>
        );
      })}
      {qs.length === 0 && <p className="text-sm text-muted text-center py-8">No questions yet. Every module ends with a quiz.</p>}
    </div>
  );
}
