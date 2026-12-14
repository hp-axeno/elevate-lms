'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { BookOpen, Calendar, CornerDownLeft, FileText, Flag, Layers, Route, Search, Settings2, User, X } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { searchFeatures } from '@/lib/search-index';
import { cn } from '@/lib/utils';

type Hit = { kind: string; id: string; title: string; subtitle: string; url: string };
const ICON: Record<string, typeof Search> = { course: BookOpen, catalogue: Layers, path: Route, session: Calendar, competition: Flag, job_aid: FileText, person: User, Feature: Search, Setting: Settings2, Configuration: Settings2, 'My account': User };
const LABEL: Record<string, string> = { course: 'Courses', catalogue: 'Catalogues', path: 'Learning paths', session: 'Live sessions', competition: 'Competitions', job_aid: 'Job aids', person: 'People', Feature: 'Features', Setting: 'Settings', Configuration: 'Configuration', 'My account': 'My account' };

/** Header search (Ctrl/⌘+K) across content, people, features, settings and configuration — results respect the viewer's access. */
/** `compact`: only the search icon is shown (used by the slim top bar after scrolling); Ctrl K and the dialog work the same. */
export function GlobalSearch({ perms, compact = false }: { perms: string[]; compact?: boolean }) {
  const router = useRouter(); const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [hits, setHits] = useState<Hit[]>([]); const [busy, setBusy] = useState(false); const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null); const permSet = useMemo(() => new Set(perms), [perms]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); } if (e.key === '/' && !(e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]')) { e.preventDefault(); setOpen(true); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { if (open) { setTimeout(() => input.current?.focus(), 20); } else { setQ(''); setHits([]); } }, [open]);
  useEffect(() => {
    const term = q.trim(); setSel(0);
    if (term.length < 2) { setHits([]); return; }
    setBusy(true);
    const t = setTimeout(async () => {
      const { data } = await supabaseBrowser().rpc('global_search', { p_q: term, p_limit: 6 });
      setHits((data as Hit[]) ?? []); setBusy(false);
    }, 180);
    return () => clearTimeout(t);
  }, [q]);
  const features = useMemo(() => searchFeatures(q, permSet).map((f) => ({ kind: f.group, id: f.href + f.label, title: f.label, subtitle: f.href.split('?')[0]!, url: f.href })), [q, permSet]);
  const all = useMemo(() => [...hits, ...features], [hits, features]);
  const groups = useMemo(() => { const g: [string, Hit[]][] = []; for (const h of all) { const k = LABEL[h.kind] ?? h.kind; const e = g.find((x) => x[0] === k); if (e) e[1].push(h); else g.push([k, [h]]); } return g; }, [all]);
  const go = useCallback((h: Hit) => { setOpen(false); router.push(h.url); }, [router]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, all.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    if (e.key === 'Enter' && all[sel]) { e.preventDefault(); go(all[sel]!); }
    if (e.key === 'Escape') setOpen(false);
  };
  let idx = -1;
  return (<>
    <button onClick={() => setOpen(true)} className={cn('items-center gap-2 h-8 px-3 rounded-[10px] border border-line bg-bg text-sm normal-case tracking-normal text-muted hover:text-ink w-64 lg:w-80', compact ? 'hidden' : 'hidden lg:flex')} aria-label="Search">
      <Search className="h-4 w-4 shrink-0" /><span className="flex-1 text-left truncate">Search or jump to…</span><kbd className="text-[10px] border border-line rounded px-1.5 py-0.5">Ctrl K</kbd></button>
    <button onClick={() => setOpen(true)} className={cn('btn-ghost btn-sm', !compact && 'lg:hidden')} aria-label="Search"><Search className="h-5 w-5" /></button>
    {open && createPortal(
      <div className="fixed inset-0 z-[95] flex items-start justify-center p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
        <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
        <div className="relative card w-full max-w-2xl shadow-lift animate-rise overflow-hidden">
          <div className="flex items-center gap-3 px-4 border-b border-line"><Search className="h-5 w-5 text-muted" />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search courses, catalogues, paths, people, features and settings" className="flex-1 h-14 bg-transparent outline-none text-base" aria-label="Search query" />
            <button className="btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="Close"><X className="h-4 w-4" /></button></div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {q.trim().length < 2 && <p className="p-6 text-center text-sm text-muted">Type at least two letters. Try “defender”, “sms”, “certificate” or a colleague’s name.</p>}
            {q.trim().length >= 2 && !busy && !all.length && <p className="p-6 text-center text-sm text-muted">No results for “{q}”.</p>}
            {groups.map(([g, list]) => (
              <div key={g} className="mb-2"><p className="eyebrow px-3 py-1">{g}</p>
                {list.map((h) => { idx++; const i = idx; const I = ICON[h.kind] ?? Search; return (
                  <button key={h.kind + h.id} onMouseEnter={() => setSel(i)} onClick={() => go(h)} className={cn('w-full flex items-center gap-3 px-3 py-2 rounded-brand text-left', sel === i ? 'bg-primary text-primary-fg' : 'hover:bg-ink/5')}>
                    <I className="h-4 w-4 shrink-0 opacity-70" /><span className="flex-1 min-w-0"><span className="block text-sm truncate">{h.title}</span><span className={cn('block text-xs truncate', sel === i ? 'opacity-80' : 'text-muted')}>{h.subtitle}</span></span>
                    {sel === i && <CornerDownLeft className="h-3.5 w-3.5 opacity-70" />}</button>); })}</div>))}
          </div>
          <div className="px-4 py-2 border-t border-line text-[11px] text-muted flex gap-4"><span>↑↓ to move</span><span>Enter to open</span><span>Esc to close</span></div>
        </div>
      </div>, document.body)}
  </>);
}
