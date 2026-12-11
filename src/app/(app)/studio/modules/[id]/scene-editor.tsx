'use client';
import { useEffect, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, AlignLeft, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronsUpDown, Columns2, Copy, GripVertical, HelpCircle, Hash, Heading, Image as ImageIcon, Lightbulb, List, ListOrdered, MapPin, MessageSquare, Plus, Quote, RotateCw, Sparkles, Trash2, Video, Wand2, GitCommitHorizontal } from 'lucide-react';
import type { ModuleContent, Scene, SceneType } from '@/lib/types';
import { SceneView } from '@/components/scene-view';
import { QuizPlayer } from '@/components/quiz-player';
import { gradeLocal, readCollapsed, SCENE_LIST_KEY, stepPreview } from '@/lib/preview-nav';
import { Field, Menu, Spinner, toast, Select, useConfirm, type MenuItem } from '@/components/ui';
import { cn, uid } from '@/lib/utils';

const TYPES: { type: SceneType; label: string }[] = [
  { type: 'title', label: 'Title' }, { type: 'text', label: 'Text' }, { type: 'bullets', label: 'Key points' }, { type: 'callout', label: 'Callout' },
  { type: 'stat', label: 'Big number' }, { type: 'comparison', label: 'Comparison' }, { type: 'scenario', label: 'Scenario' }, { type: 'quote', label: 'Quote' },
  { type: 'image', label: 'Image' }, { type: 'video', label: 'Video' },
  { type: 'flipcards', label: 'Flip cards' }, { type: 'accordion', label: 'Accordion' }, { type: 'steps', label: 'Process steps' }, { type: 'timeline', label: 'Timeline' },
  { type: 'hotspot', label: 'Image hotspots' }, { type: 'knowledge_check', label: 'Knowledge check' },
];
const TYPE_ICON: Record<SceneType, React.ComponentType<{ className?: string }>> = {
  title: Heading, text: AlignLeft, bullets: List, callout: Lightbulb, stat: Hash, comparison: Columns2, scenario: MessageSquare, quote: Quote, image: ImageIcon, video: Video,
  flipcards: RotateCw, accordion: ChevronsUpDown, steps: ListOrdered, timeline: GitCommitHorizontal, hotspot: MapPin, knowledge_check: HelpCircle,
};
const CARD_LABELS: Partial<Record<SceneType, [string, string]>> = { flipcards: ['Front', 'Back'], accordion: ['Heading', 'Detail'], steps: ['Step', 'Detail'], timeline: ['When', 'What happened'] };
const blank = (type: SceneType): Scene => ({
  id: uid('s'), type, title: TYPES.find((t) => t.type === type)!.label, animation: 'rise',
  ...(type === 'bullets' ? { bullets: ['First point', 'Second point'] } : {}),
  ...(type === 'stat' ? { stat: { value: '100%', label: 'Describe the number' } } : {}),
  ...(type === 'comparison' ? { columns: [{ heading: 'Option A', points: ['Point'] }, { heading: 'Option B', points: ['Point'] }] } : {}),
  ...(type === 'scenario' ? { body: 'Describe a realistic situation…', choices: [{ id: uid('c'), text: 'Best response', feedback: 'Why it works', best: true }, { id: uid('c'), text: 'Weaker response', feedback: 'Why it falls short' }] } : {}),
  ...(['text', 'callout', 'quote', 'title'].includes(type) ? { body: 'Write here…' } : {}),
  ...(['flipcards', 'accordion', 'steps', 'timeline'].includes(type) ? { cards: [{ id: uid('k'), front: 'First', back: 'Explain it here' }, { id: uid('k'), front: 'Second', back: 'Explain it here' }, { id: uid('k'), front: 'Third', back: 'Explain it here' }] } : {}),
  ...(type === 'hotspot' ? { image_url: '', hotspots: [{ id: uid('h'), x: 30, y: 40, label: 'Feature', detail: 'Describe what the learner should notice' }] } : {}),
  ...(type === 'knowledge_check' ? { title: 'Quick check', check: { prompt: 'Ask a question to check understanding', options: [{ id: uid('o'), text: 'Correct answer', correct: true, feedback: 'Yes, because…' }, { id: uid('o'), text: 'Plausible wrong answer', feedback: 'Not quite, because…' }] } } : {}),
});

const plain = (t?: string) => (t ?? '').replace(/\s+/g, ' ').trim();
/** What a scene is called in the list: its heading, else its type. */
const sceneLabel = (x: Scene) => plain(x.title) || TYPES.find((t) => t.type === x.type)?.label || x.type;
/** One line of what is inside, so authors can tell scenes apart without opening each one. */
const sceneSnippet = (x: Scene) => plain(x.body) || plain(x.bullets?.[0]) || plain(x.stat ? `${x.stat.value} ${x.stat.label}` : '') || plain(x.cards?.[0]?.front) || plain(x.check?.prompt) || plain(x.columns?.[0]?.heading);

export function SceneEditor({ content, onChange, sources }: { content: ModuleContent; onChange: (c: ModuleContent) => void; sources?: ModuleContent['sources'] }) {
  const { confirm, node } = useConfirm();
  const [sel, setSel] = useState(0); const [quizView, setQuizView] = useState(false);
  const [collapsed, setCollapsed] = useState(true);   // starts collapsed so the preview gets the width; an expanded choice saved on this device is read after mount
  useEffect(() => { try { setCollapsed(readCollapsed(window.localStorage.getItem(SCENE_LIST_KEY))); } catch { /* storage blocked: stay collapsed */ } }, []);
  const toggleList = () => setCollapsed((c) => { const n = !c; try { window.localStorage.setItem(SCENE_LIST_KEY, n ? '1' : '0'); } catch { /* not saved, still works for this visit */ } return n; }); const [preview, setPreview] = useState(0); const [ai, setAi] = useState(false); const [adding, setAdding] = useState(false); const [dragFrom, setDragFrom] = useState<number | null>(null); const [dragOver, setDragOver] = useState<number | null>(null);
  const scenes = content.scenes; const s = scenes[sel];
  const hasQuiz = content.quiz.questions.length > 0;
  const go = (d: 1 | -1) => { const n = stepPreview({ sel, quizView }, d, scenes.length, hasQuiz); setSel(n.sel); setQuizView(n.quizView); setPreview((k) => k + 1); };
  const atStart = !quizView && sel === 0; const atEnd = quizView || (sel >= scenes.length - 1 && !hasQuiz);
  const put = (list: Scene[]) => onChange({ ...content, scenes: list });
  const patch = (p: Partial<Scene>) => { put(scenes.map((x, i) => (i === sel ? { ...x, ...p } : x))); setPreview((n) => n + 1); };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= scenes.length) return; const l = [...scenes]; [l[i], l[j]] = [l[j]!, l[i]!]; put(l); setSel(j); };
  function reorder(from: number, to: number) { if (from === to || to < 0 || to >= scenes.length) return; const l = [...scenes]; const [x] = l.splice(from, 1); l.splice(to, 0, x!); put(l); setSel(to); setPreview((n) => n + 1); }
  async function removeScene() {
    if (!s || scenes.length <= 1) return;
    if (!(await confirm(`Delete scene ${sel + 1}${s.title ? ` “${s.title}”` : ''}? You can restore an earlier version from the Versions tab.`, true))) return;
    put(scenes.filter((_, i) => i !== sel)); setSel(Math.max(0, sel - 1)); setPreview((n) => n + 1);
  }
  const sceneMenu: MenuItem[] = [
    { key: 'up', label: 'Move up', icon: <ArrowUp className="h-4 w-4" />, disabled: sel === 0, onClick: () => move(sel, -1) },
    { key: 'down', label: 'Move down', icon: <ArrowDown className="h-4 w-4" />, disabled: sel >= scenes.length - 1, onClick: () => move(sel, 1) },
    { key: 'dup', label: 'Duplicate', icon: <Copy className="h-4 w-4" />, onClick: () => { if (!s) return; put([...scenes.slice(0, sel + 1), { ...s, id: uid('s') }, ...scenes.slice(sel + 1)]); setSel(sel + 1); setPreview((n) => n + 1); } },
    { key: 'del', label: 'Delete scene…', icon: <Trash2 className="h-4 w-4" />, danger: true, dividerBefore: true, disabled: scenes.length <= 1, onClick: removeScene },
  ];
  const aiMenu: MenuItem[] = ['Make it shorter', 'Make it more engaging', 'Simplify the language', 'Turn into key points', 'Add a realistic example'].map((t) => ({ key: t, label: t, icon: <Wand2 className="h-4 w-4" />, disabled: ai, onClick: () => touchUp(t) }));
  async function touchUp(instruction: string) {
    if (!s) return; setAi(true);
    try {
      const r = await fetch('/api/ai/touchup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scene: s, instruction }) });
      const j = await r.json();
      if (!r.ok) return toast.error(j.error ?? 'The AI touch-up did not work. Try again.');
      patch(j.scene); toast.success('Scene updated. Review before saving.');
    } catch {
      toast.error('Could not reach the AI service. Check your connection and try again.');
    } finally { setAi(false); }
  }
  return (
    <div className={cn('grid gap-4', collapsed ? 'lg:grid-cols-[48px_minmax(0,1fr)] 2xl:grid-cols-[48px_minmax(0,420px)_minmax(0,1fr)]' : 'lg:grid-cols-[300px_minmax(0,1fr)] 2xl:grid-cols-[300px_minmax(0,420px)_minmax(0,1fr)]')}>
      {node}
      <div className={cn('card p-2 h-fit self-start min-w-0 order-1 lg:order-none lg:col-start-1 lg:row-start-1 lg:row-span-2 2xl:row-span-1 2xl:sticky 2xl:top-20', collapsed && 'lg:p-1')} aria-label="Scenes">
        {collapsed && (
          <div className="hidden lg:flex flex-col items-center gap-1">
            <button className="btn-ghost btn-sm !px-2" onClick={toggleList} aria-expanded={false} aria-label="Show scene list" title="Show scene list"><PanelLeftOpen className="h-4 w-4" /></button>
            <ol className="flex flex-col items-center gap-0.5 max-h-[60vh] overflow-y-auto w-full" aria-label="Jump to scene">
              {scenes.map((x, i) => <li key={x.id} className="w-full"><button className={cn('w-full h-8 rounded-brand text-xs tabular-nums', i === sel && !quizView ? 'bg-primary text-primary-fg' : 'hover:bg-ink/5')} title={sceneLabel(x)} aria-label={`Scene ${i + 1}: ${sceneLabel(x)}`} aria-current={i === sel && !quizView} onClick={() => { setSel(i); setQuizView(false); setPreview((n) => n + 1); }}>{i + 1}</button></li>)}
            </ol>
          </div>)}
        <div className={collapsed ? 'lg:hidden' : undefined}>
        <button className="hidden lg:inline-flex btn-ghost btn-sm mb-1" onClick={toggleList} aria-expanded={true} aria-label="Hide scene list"><PanelLeftClose className="h-4 w-4" />Hide scenes</button>
        <ol className="space-y-0.5 max-h-48 lg:max-h-[60vh] overflow-y-auto overflow-x-hidden">
          {scenes.map((x, i) => {
            const Icon = TYPE_ICON[x.type] ?? AlignLeft;
            return (
              <li key={x.id} draggable onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = 'move'; }} onDragOver={(e) => { e.preventDefault(); setDragOver(i); }} onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
                onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) reorder(dragFrom, i); setDragFrom(null); setDragOver(null); }}
                className={cn('flex items-center rounded-brand', dragOver === i && dragFrom !== null && dragFrom !== i && 'ring-2 ring-accent/50', dragFrom === i && 'opacity-50')}>
                <span className="px-1 text-muted cursor-grab shrink-0" aria-hidden title="Drag to reorder"><GripVertical className="h-4 w-4" /></span>
                <button onClick={() => { setSel(i); setQuizView(false); setPreview((n) => n + 1); }} aria-current={i === sel && !quizView}
                  onKeyDown={(e) => { if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); reorder(i, i - 1); } if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); reorder(i, i + 1); } }}
                  className={cn('flex-1 min-w-0 text-left px-2 py-2 rounded-brand text-sm normal-case tracking-normal flex items-center gap-2', i === sel ? 'bg-primary text-primary-fg' : 'hover:bg-ink/5')}>
                  <span className="text-xs opacity-60 w-5 tabular-nums shrink-0">{i + 1}</span>
                  <span className="flex-1 min-w-0 flex flex-col normal-case tracking-normal" title={sceneLabel(x)}>
                    <span className="text-sm leading-snug line-clamp-2 break-words">{sceneLabel(x)}</span>
                    {sceneSnippet(x) && <span className={cn('text-xs leading-snug line-clamp-1 mt-0.5', i === sel ? 'text-primary-fg/75' : 'text-muted')}>{sceneSnippet(x)}</span>}
                  </span>
                  <Icon className="h-3.5 w-3.5 opacity-60 shrink-0" /><span className="sr-only">{x.type}</span></button>
              </li>);
          })}
        </ol>
        <p className="hidden lg:block text-[11px] text-muted px-2 pt-2">Drag to reorder, or Alt + ↑/↓.</p>
        <button className="btn-outline btn-sm w-full mt-2" aria-expanded={adding} onClick={() => setAdding((a) => !a)}><Plus className="h-3.5 w-3.5" />Add scene</button>
        {adding && <div className="grid grid-cols-2 gap-1 mt-2" role="menu" aria-label="Scene types">{TYPES.map((t) => { const Icon = TYPE_ICON[t.type]; return <button role="menuitem" key={t.type} className="btn-ghost btn-sm justify-start" onClick={() => { put([...scenes.slice(0, sel + 1), blank(t.type), ...scenes.slice(sel + 1)]); setSel(sel + 1); setPreview((n) => n + 1); setAdding(false); }}><Icon className="h-3.5 w-3.5" />{t.label}</button>; })}</div>}
        </div>
      </div>
      {s ? (
        <div className="card p-4 space-y-3 h-fit min-w-0 order-3 lg:order-none lg:col-start-2 lg:row-start-2 2xl:row-start-1">
          <div className="flex items-end gap-2">
            <Field label="Type" className="flex-1 min-w-0"><Select value={s.type} onChange={(e) => patch({ ...blank(e.target.value as SceneType), id: s.id, title: s.title, ...(e.target.value === 'knowledge_check' ? { title: 'Quick check' } : {}) })} aria-label="Scene type">{TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</Select></Field>
            <Menu items={sceneMenu} label="Scene actions" className="!h-10 !px-3" />
          </div>
          <Field label="Heading"><input className="input" value={s.title ?? ''} onChange={(e) => patch({ title: e.target.value })} /></Field>
          {['title', 'text', 'callout', 'quote', 'scenario', 'image', 'hotspot'].includes(s.type) && s.type !== 'hotspot' && <Field label={s.type === 'scenario' ? 'Situation' : 'Body'}><textarea className="input" rows={5} value={s.body ?? ''} onChange={(e) => patch({ body: e.target.value })} /></Field>}
          {s.type === 'bullets' && <Field label="Points (one per line)"><textarea className="input" rows={6} value={(s.bullets ?? []).join('\n')} onChange={(e) => patch({ bullets: e.target.value.split('\n') })} /></Field>}
          {s.type === 'stat' && <div className="grid grid-cols-2 gap-2"><Field label="Value"><input className="input" value={s.stat?.value ?? ''} onChange={(e) => patch({ stat: { value: e.target.value, label: s.stat?.label ?? '' } })} /></Field><Field label="Label"><input className="input" value={s.stat?.label ?? ''} onChange={(e) => patch({ stat: { value: s.stat?.value ?? '', label: e.target.value } })} /></Field></div>}
          {s.cards && CARD_LABELS[s.type] && (
            <div className="space-y-2"><span className="label">{TYPES.find((t) => t.type === s.type)?.label} ({s.cards.length})</span>
              {s.cards.map((c, ci) => (
                <div key={c.id} className="border border-line rounded-brand p-2 space-y-1">
                  <div className="flex gap-1"><input className="input !h-8" aria-label={CARD_LABELS[s.type]![0]} placeholder={CARD_LABELS[s.type]![0]} value={c.front} onChange={(e) => patch({ cards: s.cards!.map((x, k) => (k === ci ? { ...x, front: e.target.value } : x)) })} />
                    <button className="btn-ghost btn-sm" disabled={ci === 0} onClick={() => { const l = [...s.cards!]; [l[ci - 1], l[ci]] = [l[ci]!, l[ci - 1]!]; patch({ cards: l }); }} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button className="btn-ghost btn-sm text-danger" disabled={s.cards!.length <= 1} onClick={() => patch({ cards: s.cards!.filter((_, k) => k !== ci) })} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></button></div>
                  <textarea className="input text-sm" rows={2} aria-label={CARD_LABELS[s.type]![1]} placeholder={CARD_LABELS[s.type]![1]} value={c.back} onChange={(e) => patch({ cards: s.cards!.map((x, k) => (k === ci ? { ...x, back: e.target.value } : x)) })} />
                </div>))}
              <button className="btn-ghost btn-sm" onClick={() => patch({ cards: [...s.cards!, { id: uid('k'), front: '', back: '' }] })}><Plus className="h-3.5 w-3.5" />Add</button>
            </div>)}
          {s.type === 'hotspot' && (
            <div className="space-y-2">
              <Field label="Image URL"><input className="input" value={s.image_url ?? ''} onChange={(e) => patch({ image_url: e.target.value })} placeholder="https://…" /></Field>
              <span className="label">Markers (position in % from top-left)</span>
              {s.hotspots?.map((h, hi) => (
                <div key={h.id} className="border border-line rounded-brand p-2 space-y-1">
                  <div className="flex gap-1 items-center"><span className="text-xs w-5">{hi + 1}</span><input className="input !h-8" placeholder="Label" value={h.label} onChange={(e) => patch({ hotspots: s.hotspots!.map((x, k) => (k === hi ? { ...x, label: e.target.value } : x)) })} />
                    <button className="btn-ghost btn-sm text-danger" onClick={() => patch({ hotspots: s.hotspots!.filter((_, k) => k !== hi) })} aria-label="Remove marker"><Trash2 className="h-3.5 w-3.5" /></button></div>
                  <textarea className="input text-sm" rows={2} placeholder="What the learner sees when they open it" value={h.detail} onChange={(e) => patch({ hotspots: s.hotspots!.map((x, k) => (k === hi ? { ...x, detail: e.target.value } : x)) })} />
                  <div className="grid grid-cols-2 gap-2 text-xs"><label>X {h.x}%<input type="range" min={0} max={100} value={h.x} className="w-full" onChange={(e) => patch({ hotspots: s.hotspots!.map((x, k) => (k === hi ? { ...x, x: +e.target.value } : x)) })} /></label>
                    <label>Y {h.y}%<input type="range" min={0} max={100} value={h.y} className="w-full" onChange={(e) => patch({ hotspots: s.hotspots!.map((x, k) => (k === hi ? { ...x, y: +e.target.value } : x)) })} /></label></div>
                </div>))}
              <button className="btn-ghost btn-sm" onClick={() => patch({ hotspots: [...(s.hotspots ?? []), { id: uid('h'), x: 50, y: 50, label: 'New marker', detail: '' }] })}><Plus className="h-3.5 w-3.5" />Marker</button>
            </div>)}
          {s.type === 'knowledge_check' && s.check && (
            <div className="space-y-2">
              <Field label="Question (not graded)"><textarea className="input" rows={2} value={s.check.prompt} onChange={(e) => patch({ check: { ...s.check!, prompt: e.target.value } })} /></Field>
              <span className="label">Answers (tick the correct one)</span>
              {s.check.options.map((o, oi) => (
                <div key={o.id} className="border border-line rounded-brand p-2 space-y-1">
                  <div className="flex gap-2 items-center"><input type="radio" name={`kc-${s.id}`} checked={!!o.correct} onChange={() => patch({ check: { ...s.check!, options: s.check!.options.map((x) => ({ ...x, correct: x.id === o.id })) } })} aria-label="Correct answer" />
                    <input className="input !h-8" value={o.text} onChange={(e) => patch({ check: { ...s.check!, options: s.check!.options.map((x, k) => (k === oi ? { ...x, text: e.target.value } : x)) } })} />
                    <button className="btn-ghost btn-sm" disabled={s.check!.options.length <= 2} onClick={() => patch({ check: { ...s.check!, options: s.check!.options.filter((_, k) => k !== oi) } })} aria-label="Remove answer"><Trash2 className="h-3.5 w-3.5" /></button></div>
                  <input className="input !h-8 text-xs" placeholder="Feedback" value={o.feedback ?? ''} onChange={(e) => patch({ check: { ...s.check!, options: s.check!.options.map((x, k) => (k === oi ? { ...x, feedback: e.target.value } : x)) } })} />
                </div>))}
              <button className="btn-ghost btn-sm" onClick={() => patch({ check: { ...s.check!, options: [...s.check!.options, { id: uid('o'), text: 'Another answer', feedback: '' }] } })}><Plus className="h-3.5 w-3.5" />Answer</button>
            </div>)}
          {(s.type === 'image' || s.type === 'video') && <Field label={s.type === 'image' ? 'Image URL' : 'Video URL'}><input className="input" value={(s.type === 'image' ? s.image_url : s.media_url) ?? ''} onChange={(e) => patch(s.type === 'image' ? { image_url: e.target.value } : { media_url: e.target.value })} placeholder="https://…" /></Field>}
          {s.type === 'comparison' && s.columns?.map((c, ci) => (
            <div key={ci} className="border border-line rounded-brand p-2 space-y-2"><input className="input !h-8" value={c.heading} onChange={(e) => patch({ columns: s.columns!.map((x, k) => (k === ci ? { ...x, heading: e.target.value } : x)) })} />
              <textarea className="input" rows={3} value={c.points.join('\n')} onChange={(e) => patch({ columns: s.columns!.map((x, k) => (k === ci ? { ...x, points: e.target.value.split('\n') } : x)) })} /></div>))}
          {s.type === 'comparison' && <button className="btn-ghost btn-sm" onClick={() => patch({ columns: [...(s.columns ?? []), { heading: 'New column', points: [] }] })}><Plus className="h-3.5 w-3.5" />Column</button>}
          {s.type === 'scenario' && (
            <div className="space-y-2"><span className="label">Choices (tick the best one)</span>
              {s.choices?.map((c, ci) => (
                <div key={c.id} className="border border-line rounded-brand p-2 space-y-1">
                  <div className="flex gap-2 items-center"><input type="radio" name="best" checked={!!c.best} onChange={() => patch({ choices: s.choices!.map((x) => ({ ...x, best: x.id === c.id })) })} aria-label="Best choice" />
                    <input className="input !h-8" value={c.text} onChange={(e) => patch({ choices: s.choices!.map((x, k) => (k === ci ? { ...x, text: e.target.value } : x)) })} />
                    <button className="btn-ghost btn-sm" onClick={() => patch({ choices: s.choices!.filter((_, k) => k !== ci) })} aria-label="Remove choice"><Trash2 className="h-3.5 w-3.5" /></button></div>
                  <input className="input !h-8 text-xs" placeholder="Feedback" value={c.feedback} onChange={(e) => patch({ choices: s.choices!.map((x, k) => (k === ci ? { ...x, feedback: e.target.value } : x)) })} />
                </div>))}
              <button className="btn-ghost btn-sm" onClick={() => patch({ choices: [...(s.choices ?? []), { id: uid('c'), text: 'Another response', feedback: '' }] })}><Plus className="h-3.5 w-3.5" />Choice</button>
            </div>
          )}
          <details className="group border-t border-line pt-3">
            <summary className="flex items-center justify-between cursor-pointer select-none text-sm font-medium list-none [&::-webkit-details-marker]:hidden">Advanced<ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180" aria-hidden /></summary>
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Animation"><Select value={s.animation ?? 'rise'} onChange={(e) => patch({ animation: e.target.value as Scene['animation'] })}>{['fade', 'rise', 'zoom', 'slide'].map((a) => <option key={a}>{a}</option>)}</Select></Field>
                <Field label="Source ref"><Select value={s.source_ref ?? ''} onChange={(e) => patch({ source_ref: e.target.value })}><option value="">—</option>{(sources ?? []).map((x) => <option key={x.ref} value={x.ref}>{x.ref}{x.location ? ` · ${x.location}` : ''}</option>)}</Select></Field>
              </div>
              {s.source_ref && sources?.find((x) => x.ref === s.source_ref) && <p className="text-xs text-muted border-l-2 border-accent pl-2">“{sources.find((x) => x.ref === s.source_ref)!.excerpt.slice(0, 280)}”</p>}
            </div>
          </details>
          <div className="border-t border-line pt-3 flex items-center gap-2">
            <Menu items={aiMenu} label="AI touch-up" align="left" className="!h-8 !px-3" trigger={<>{ai ? <Spinner /> : <Sparkles className="h-3.5 w-3.5" />}<span className="text-xs">AI touch-up</span><ChevronDown className="h-3.5 w-3.5" /></>} />
            <span className="text-xs text-muted">Review the result before saving.</span>
          </div>
        </div>
      ) : <p className="text-muted text-sm">Add a scene to begin.</p>}
      <div className="card h-[440px] min-w-0 order-2 lg:order-none lg:col-start-2 lg:row-start-1 2xl:col-start-3 2xl:h-[min(640px,calc(100dvh-7rem))] 2xl:sticky 2xl:top-20 flex flex-col overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-accent/50" aria-label="Live preview" tabIndex={0}
        onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } }}>
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-line px-3 py-2">
          <button className="btn-outline btn-sm min-h-11 sm:min-h-0" onClick={() => go(-1)} disabled={atStart} aria-label="Previous scene"><ArrowLeft className="h-4 w-4" />Previous</button>
          <p className="text-xs text-muted text-center min-w-0 truncate" aria-live="polite">{quizView ? `Quiz · ${content.quiz.questions.length} question${content.quiz.questions.length === 1 ? '' : 's'}` : `Scene ${sel + 1} of ${scenes.length}${hasQuiz ? ' · then the quiz' : ''}`}</p>
          <button className="btn-outline btn-sm min-h-11 sm:min-h-0" onClick={() => go(1)} disabled={atEnd} aria-label={sel >= scenes.length - 1 && !quizView ? 'Next: the quiz' : 'Next scene'}>{sel >= scenes.length - 1 && !quizView ? 'Quiz' : 'Next'}<ArrowRight className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex items-start">
          {quizView
            ? <div className="w-full my-auto"><QuizPlayer key={'quiz' + preview} questions={content.quiz.questions} title="Quiz preview"
                onAnswer={async (q, r) => ({ correct: gradeLocal(q, r), answer: q.correct, explanation: q.explanation })}
                onFinish={() => toast.success('End of the quiz preview. Nothing was saved or scored.')} /></div>
            : s && <div className="w-full my-auto"><SceneView key={s.id + preview} scene={s} /></div>}
        </div>
      </div>
    </div>
  );
}
