'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Clock, Share2, Archive, LayoutTemplate, ChevronDown, Plus, Sparkles, PanelLeftClose } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LIBRARY_VIEWS, type LibraryViewId } from '@/lib/library/types';
import { MOCK_FAVORITES, MOCK_PROJECTS, type SidebarEntry } from '@/lib/library/mocks';

const VIEW_ICONS: Record<LibraryViewId, typeof Clock> = { recents: Clock, shared: Share2, archived: Archive, templates: LayoutTemplate };

/** A small coloured square that follows the client's colours (never a fixed colour). */
const Dot = ({ colour }: { colour: SidebarEntry['colour'] }) => <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: `rgb(var(--c-${colour}))` }} />;

function Group({ title, count, onAdd, addLabel, children }: { title: string; count: number; onAdd?: () => void; addLabel?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section>
      <div className="flex items-center justify-between px-2 mb-1">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1.5 text-xs font-medium text-ink hover:text-accent">
          {title}<span className="rounded-full bg-ink/5 px-1.5 text-[10px] text-muted">{count}</span>
          <ChevronDown className={cn('h-3.5 w-3.5 text-muted transition', !open && '-rotate-90')} aria-hidden />
        </button>
        {onAdd && <button type="button" onClick={onAdd} aria-label={addLabel} className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-ink/5 hover:text-ink"><Plus className="h-3.5 w-3.5" /></button>}
      </div>
      {open && <ul className="space-y-0.5">{children}</ul>}
    </section>
  );
}

export function LibrarySidebar({ view, hrefFor, onCollapse, onAskAi }: { view: LibraryViewId; hrefFor: (v: LibraryViewId) => string; onCollapse?: () => void; onAskAi: () => void }) {
  const [project, setProject] = useState(MOCK_PROJECTS[0].id);
  return (
    <div className="flex h-full flex-col gap-5 text-[13px]">
      <div className="flex items-center justify-between px-2">
        <h2 className="font-heading text-[15px] font-medium">Learning Content</h2>
        {onCollapse && <button type="button" onClick={onCollapse} aria-label="Hide library menu" className="grid h-7 w-7 place-items-center rounded-brand text-muted hover:bg-ink/5 hover:text-ink"><PanelLeftClose className="h-4 w-4" /></button>}
      </div>
      <nav aria-label="Library views"><ul className="space-y-0.5">
        {LIBRARY_VIEWS.map((v) => { const I = VIEW_ICONS[v.id]; const on = v.id === view; return (
          <li key={v.id}><Link href={hrefFor(v.id)} aria-current={on ? 'page' : undefined} className={cn('flex h-9 items-center gap-2.5 rounded-brand px-2.5 transition', on ? 'bg-accent/10 text-ink font-medium shadow-[inset_3px_0_0_rgb(var(--c-accent))]' : 'text-ink/80 hover:bg-ink/5')}><I className="h-4 w-4 shrink-0" aria-hidden />{v.label}</Link></li>
        ); })}
      </ul></nav>
      <Group title="Favorites" count={MOCK_FAVORITES.length}>
        {MOCK_FAVORITES.map((f) => <li key={f.id}><span className="flex h-8 items-center gap-2.5 rounded-brand px-2.5 text-ink/80"><Dot colour={f.colour} /><span className="truncate">{f.label}</span></span></li>)}
      </Group>
      <Group title="Projects" count={MOCK_PROJECTS.length} addLabel="New project" onAdd={() => undefined}>
        {MOCK_PROJECTS.map((p) => <li key={p.id}><button type="button" onClick={() => setProject(p.id)} aria-pressed={project === p.id} className={cn('flex h-8 w-full items-center gap-2.5 rounded-brand px-2.5 text-left transition', project === p.id ? 'bg-ink/5 font-medium' : 'text-ink/80 hover:bg-ink/5')}><span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: `rgb(var(--c-${p.colour}))` }} /><span className="truncate">{p.label}</span></button></li>)}
      </Group>
      <div className="mt-auto rounded-card border border-line bg-surface p-3">
        <Sparkles className="h-5 w-5 text-accent" aria-hidden />
        <p className="mt-2 font-medium">Get AI help</p>
        <p className="mt-0.5 text-xs text-muted">Draft pages, quizzes and courses from your own documents.</p>
        <button type="button" onClick={onAskAi} className="btn-outline btn-sm mt-3">Try it now</button>
      </div>
    </div>
  );
}
