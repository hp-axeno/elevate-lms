'use client';
import { useState } from 'react';
import { CheckCircle2, ChevronDown, Lightbulb, MousePointerClick, Quote, RotateCw, XCircle } from 'lucide-react';
import type { Scene } from '@/lib/types';
import { cn } from '@/lib/utils';
import { whyText } from '@/lib/lesson-gate';

const anim = (a?: Scene['animation']) => ({ fade: 'animate-[rise_.6s_ease_both]', rise: 'animate-rise', zoom: 'animate-pop', slide: 'animate-[rise_.5s_cubic-bezier(.2,.7,.2,1)_both]' }[a ?? 'rise']);

/** Renders one learning scene. Used by the player, the studio preview and (as HTML) the SCORM package. */
export function SceneView({ scene, onScenarioChoice, onAnswered, variant = 'default', courseTitle, meta }: { scene: Scene; onScenarioChoice?: (choiceId: string, best: boolean) => void; onAnswered?: () => void; variant?: 'default' | 'player'; courseTitle?: string; meta?: { minutes: number; scenes: number } }) {
  const [picked, setPicked] = useState<string | null>(null);
  const a = anim(scene.animation);
  return (
    <div key={scene.id} className={cn('w-full', a)}>
      {scene.type === 'title' && (() => {
        // The course title already sits in the player header, so the cover does not repeat it (unless this slide has its own, different, title).
        const own = scene.title?.trim() && scene.title.trim() !== courseTitle?.trim() ? scene.title.trim() : null;
        const hideTitle = variant === 'player' && !own;
        return (
          <div className={cn('relative overflow-hidden rounded-brand game-gradient text-white shadow-lift', variant === 'player' ? 'p-7 sm:p-12 min-h-[min(46dvh,360px)] flex flex-col justify-end' : 'p-8 md:p-12 text-center')}>
            <svg aria-hidden className="absolute -right-10 -top-10 h-56 w-56 opacity-15" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="1.2"><circle cx="50" cy="50" r="48" /><circle cx="50" cy="50" r="34" /><circle cx="50" cy="50" r="20" /></svg>
            <div className="relative">
              {scene.image_url && <img src={scene.image_url} alt="" className="mb-6 h-10 w-auto brightness-0 invert" />}
              {(!hideTitle) && <h2 className="slide-h text-white">{scene.title}</h2>}
              {scene.body && <p className={cn('mt-3 text-white/90 leading-relaxed', hideTitle ? 'text-[clamp(1.25rem,3.4vw,1.75rem)] font-light leading-snug line-clamp-5' : 'text-lg line-clamp-4')}>{scene.body}</p>}
              {variant === 'player' && meta && <p className="mt-6 text-sm text-white/75">{meta.scenes} scenes · about {meta.minutes} min</p>}
              <div className="mt-6 h-px w-20 bg-white/50" />
            </div>
          </div>
        );
      })()}
      {scene.type === 'text' && (
        <div className="max-w-2xl mx-auto py-4">
          {scene.title && <h3 className="slide-h mb-4">{scene.title}</h3>}
          <p className="text-[18px] leading-[1.6] whitespace-pre-line max-w-[68ch]">{scene.body}</p>
        </div>
      )}
      {scene.type === 'bullets' && (
        <div className="max-w-2xl mx-auto py-4">
          {scene.title && <h3 className="slide-h mb-6">{scene.title}</h3>}
          <ul className="space-y-3">
            {scene.bullets?.map((b, i) => (
              <li key={i} className="flex gap-4 items-start card p-4 animate-rise" style={{ animationDelay: `${150 + i * 140}ms` }}>
                <span className="h-7 w-7 shrink-0 rounded-full game-gradient text-white text-sm flex items-center justify-center">{i + 1}</span>
                <span className="pt-0.5 text-[18px] leading-snug">{b}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {scene.type === 'callout' && (
        <div className="max-w-2xl mx-auto py-8">
          <div className="rounded-brand game-gradient text-white p-8 md:p-10 shadow-lift">
            <Lightbulb className="h-8 w-8 mb-4 animate-float" />
            {scene.title && <p className="eyebrow !text-white/70">{scene.title}</p>}
            <p className="text-xl md:text-2xl font-light mt-2 leading-snug">{scene.body}</p>
          </div>
        </div>
      )}
      {scene.type === 'quote' && (
        <figure className="max-w-2xl mx-auto py-8 text-center">
          <Quote className="h-8 w-8 mx-auto text-accent" />
          <blockquote className="text-2xl font-light mt-4 leading-snug">{scene.body}</blockquote>
          {scene.title && <figcaption className="text-sm text-muted mt-4">— {scene.title}</figcaption>}
        </figure>
      )}
      {scene.type === 'stat' && scene.stat && (
        <div className="text-center py-10">
          {scene.title && <p className="eyebrow">{scene.title}</p>}
          <p className="text-7xl md:text-8xl font-light font-heading mt-4 animate-pop bg-clip-text text-transparent game-gradient">{scene.stat.value}</p>
          <p className="text-lg text-muted mt-3">{scene.stat.label}</p>
        </div>
      )}
      {scene.type === 'comparison' && (
        <div className="py-4">
          {scene.title && <h3 className="slide-h mb-6 text-center">{scene.title}</h3>}
          <div className={cn('grid gap-3', (scene.columns?.length ?? 0) >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
            {scene.columns?.map((c, i) => (
              <div key={i} className="card p-5 animate-rise" style={{ animationDelay: `${i * 150}ms` }}>
                <p className="font-heading caps text-lg">{c.heading}</p>
                <ul className="mt-3 space-y-2 text-sm">{c.points.map((p, j) => <li key={j} className="flex gap-2"><span className="text-accent">—</span>{p}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      )}
      {scene.type === 'image' && (
        <div className="py-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {scene.image_url && <img src={scene.image_url} alt={scene.title ?? ''} className="mx-auto max-h-[50vh] rounded-brand shadow-card" />}
          {scene.title && <p className="font-medium mt-4">{scene.title}</p>}
          {scene.body && <p className="text-sm text-muted mt-1 max-w-xl mx-auto">{scene.body}</p>}
        </div>
      )}
      {scene.type === 'video' && scene.media_url && (
        <div className="py-4">
          {scene.title && <h3 className="text-xl caps mb-3">{scene.title}</h3>}
          <video src={scene.media_url} controls className="w-full rounded-brand bg-black" />
        </div>
      )}
      {scene.type === 'flipcards' && <FlipCards scene={scene} />}
      {scene.type === 'accordion' && <Accordion scene={scene} />}
      {(scene.type === 'steps' || scene.type === 'timeline') && (
        <div className="max-w-2xl mx-auto py-4">
          {scene.title && <h3 className="slide-h mb-6">{scene.title}</h3>}
          <ol className="relative border-l-2 border-accent/40 ml-3 space-y-5">
            {scene.cards?.map((c, i) => (
              <li key={c.id} className="relative pl-7 animate-rise" style={{ animationDelay: `${120 + i * 140}ms` }}>
                <span className="absolute -left-[13px] top-0 h-6 w-6 rounded-full game-gradient text-white text-xs flex items-center justify-center ring-4 ring-surface">{scene.type === 'steps' ? i + 1 : ''}</span>
                <p className="font-medium">{c.front}</p><p className="text-muted text-sm mt-0.5">{c.back}</p>
              </li>))}
          </ol>
        </div>
      )}
      {scene.type === 'hotspot' && <Hotspots scene={scene} />}
      {scene.type === 'knowledge_check' && scene.check && <KnowledgeCheck scene={scene} onAnswered={onAnswered} />}
      {scene.type === 'scenario' && (
        <div className="max-w-2xl mx-auto py-4">
          <p className="eyebrow">{scene.title ?? 'Scenario'}</p>
          <p className="text-xl font-light mt-2 mb-5 leading-snug">{scene.body}</p>
          <div className="space-y-2">
            {scene.choices?.map((c) => {
              const chosen = picked === c.id; const reveal = picked !== null;
              return (
                <button key={c.id} disabled={reveal} onClick={() => { setPicked(c.id); onScenarioChoice?.(c.id, !!c.best); onAnswered?.(); }}
                  className={cn('w-full text-left card p-4 transition', !reveal && 'hover:shadow-lift hover:-translate-y-0.5',
                    reveal && c.best && 'border-success bg-success/5', chosen && !c.best && 'border-danger bg-danger/5 animate-shake')}>
                  <div className="flex gap-3 items-start">
                    {reveal ? (c.best ? <CheckCircle2 className="h-5 w-5 text-success shrink-0" /> : chosen ? <XCircle className="h-5 w-5 text-danger shrink-0" /> : <span className="h-5 w-5 shrink-0" />) : <span className="h-5 w-5 rounded-full border border-line shrink-0" />}
                    <div><p>{c.text}</p>{reveal && (chosen || c.best) && <p className="text-sm text-muted mt-1 animate-rise">{c.feedback}</p>}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Done({ show, text }: { show: boolean; text: string }) {
  return show ? <p className="mt-4 text-sm text-success flex items-center justify-center gap-1 animate-pop"><CheckCircle2 className="h-4 w-4" />{text}</p> : null;
}

function FlipCards({ scene }: { scene: Scene }) {
  const [on, setOn] = useState<string[]>([]); const cards = scene.cards ?? [];
  return (
    <div className="py-4">
      {scene.title && <h3 className="slide-h mb-2 text-center">{scene.title}</h3>}
      <p className="text-sm text-muted text-center mb-6 flex items-center justify-center gap-1"><MousePointerClick className="h-4 w-4" />Tap each card to turn it over · {on.length}/{cards.length}</p>
      <div className={cn('grid gap-3', cards.length > 4 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2')}>
        {cards.map((c, i) => { const flipped = on.includes(c.id); return (
          <button key={c.id} onClick={() => setOn((l) => (flipped ? l.filter((x) => x !== c.id) : [...l, c.id]))} aria-pressed={flipped}
            className="relative h-40 [perspective:1000px] animate-rise text-left" style={{ animationDelay: `${i * 90}ms` }}>
            <span className={cn('absolute inset-0 transition-transform duration-500 [transform-style:preserve-3d]', flipped && '[transform:rotateY(180deg)]')}>
              <span className="absolute inset-0 rounded-brand game-gradient text-white p-5 flex flex-col justify-between [backface-visibility:hidden] shadow-card">
                <span className="text-lg font-medium leading-snug">{c.front}</span><RotateCw className="h-4 w-4 opacity-70 self-end" /></span>
              <span className="absolute inset-0 rounded-brand bg-surface border border-line p-5 text-sm leading-relaxed overflow-auto [backface-visibility:hidden] [transform:rotateY(180deg)]">{c.back}</span>
            </span>
          </button>); })}
      </div>
      <Done show={cards.length > 0 && on.length === cards.length} text="All cards explored" />
    </div>
  );
}

function Accordion({ scene }: { scene: Scene }) {
  const [open, setOpen] = useState<string[]>([]); const cards = scene.cards ?? [];
  return (
    <div className="max-w-2xl mx-auto py-4">
      {scene.title && <h3 className="slide-h mb-6">{scene.title}</h3>}
      <div className="space-y-2">{cards.map((c, i) => { const o = open.includes(c.id); return (
        <div key={c.id} className="card overflow-hidden animate-rise" style={{ animationDelay: `${i * 90}ms` }}>
          <button className="w-full flex items-center justify-between gap-3 p-4 text-left font-medium" aria-expanded={o} onClick={() => setOpen((l) => (o ? l.filter((x) => x !== c.id) : [...l, c.id]))}>
            {c.front}<ChevronDown className={cn('h-4 w-4 transition-transform', o && 'rotate-180')} /></button>
          {o && <p className="px-4 pb-4 text-muted animate-rise">{c.back}</p>}
        </div>); })}</div>
      <Done show={cards.length > 0 && cards.every((c) => open.includes(c.id))} text="All sections read" />
    </div>
  );
}

function Hotspots({ scene }: { scene: Scene }) {
  const [seen, setSeen] = useState<string[]>([]); const [cur, setCur] = useState<string | null>(null); const spots = scene.hotspots ?? [];
  const active = spots.find((p) => p.id === cur);
  return (
    <div className="py-4">
      {scene.title && <h3 className="slide-h mb-2 text-center">{scene.title}</h3>}
      <p className="text-sm text-muted text-center mb-4">Explore each marker · {seen.length}/{spots.length}</p>
      <div className="relative max-w-3xl mx-auto rounded-brand overflow-hidden bg-surface-alt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {scene.image_url ? <img src={scene.image_url} alt={scene.title ?? ''} className="w-full" /> : <div className="aspect-video" />}
        {spots.map((p, i) => (
          <button key={p.id} aria-label={p.label} onClick={() => { setCur(p.id); setSeen((l) => (l.includes(p.id) ? l : [...l, p.id])); }}
            className={cn('absolute -translate-x-1/2 -translate-y-1/2 h-9 w-9 rounded-full text-white text-sm font-semibold border-2 border-white shadow-lift transition',
              seen.includes(p.id) ? 'bg-success' : 'bg-accent animate-pulse', cur === p.id && 'scale-125')} style={{ left: `${p.x}%`, top: `${p.y}%` }}>{i + 1}</button>))}
      </div>
      <div className="max-w-3xl mx-auto mt-4 min-h-[72px]">{active ? <div className="card p-4 animate-rise"><p className="font-medium">{active.label}</p><p className="text-sm text-muted mt-1">{active.detail}</p></div> : <p className="text-sm text-muted text-center">Select a marker to learn more.</p>}</div>
      <Done show={spots.length > 0 && seen.length === spots.length} text="All points explored" />
    </div>
  );
}

function KnowledgeCheck({ scene, onAnswered }: { scene: Scene; onAnswered?: () => void }) {
  const [picked, setPicked] = useState<string | null>(null); const c = scene.check!; const required = !!scene.required; const poll = !c.options.some((o) => o.correct); // a confidence check has no right answer
  const chosen = c.options.find((o) => o.id === picked);
  return (
    <div className="max-w-2xl mx-auto py-4">
      <p className="eyebrow">{scene.title || 'Quick check'} · {required ? 'answer to continue · not graded' : 'not graded'}</p>
      <p className="text-xl font-light mt-2 mb-5 leading-snug">{c.prompt}</p>
      <div className="space-y-2">{c.options.map((o) => { const reveal = picked !== null; const isPick = picked === o.id; return (
        <button key={o.id} disabled={reveal} onClick={() => { setPicked(o.id); onAnswered?.(); }}
          className={cn('w-full text-left card p-4 transition flex gap-3 items-start', !reveal && 'hover:shadow-lift hover:-translate-y-0.5', reveal && o.correct && 'border-success bg-success/5', isPick && !o.correct && !poll && 'border-danger bg-danger/5 animate-shake', isPick && poll && 'border-brand bg-brand/5')}>
          {reveal ? (o.correct || (poll && isPick) ? <CheckCircle2 className="h-5 w-5 text-success shrink-0" /> : isPick ? <XCircle className="h-5 w-5 text-danger shrink-0" /> : <span className="h-5 w-5 shrink-0" />) : <span className="h-5 w-5 rounded-full border border-line shrink-0" />}
          <span>{o.text}</span></button>); })}</div>
      {chosen && required && picked && (() => { const w = whyText(c.options, picked, c.options.map((o) => o.id)); return (
        <div className={cn('mt-4 card p-4 text-sm animate-rise border-l-4', w.verdict === 'wrong' ? 'border-warning' : 'border-success')} role="status">
          <p className="eyebrow mb-1">{w.verdict === 'right' ? 'Why this is right' : w.verdict === 'info' ? 'Good to know' : 'Why this is not the best answer'}</p>
          {w.lines.map((l, k) => <p key={k} className={k ? 'mt-1' : ''}>{l}</p>)}
        </div>); })()}
      {chosen && !required && <p className={cn('mt-4 text-sm animate-rise', chosen.correct ? 'text-success' : 'text-ink')}>{chosen.feedback || (chosen.correct ? 'Correct.' : 'Not quite: the highlighted answer is the best one.')}</p>}
      {picked && !required && !chosen?.correct && <button className="btn-ghost btn-sm mt-2" onClick={() => setPicked(null)}><RotateCw className="h-3.5 w-3.5" />Try again</button>}
    </div>
  );
}
