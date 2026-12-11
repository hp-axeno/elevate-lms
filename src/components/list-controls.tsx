'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LayoutGrid, List, X } from 'lucide-react';
import { readView, VIEW_KEY, type Chip, type ListView } from '@/lib/list-view';
import { cn } from '@/lib/utils';

/** Remembers grid or list on this device. Starts as grid and reads the saved choice after the page opens. */
export function useListView(): [ListView, (v: ListView) => void] {
  const [view, setView] = useState<ListView>('grid');
  useEffect(() => { try { setView(readView(window.localStorage.getItem(VIEW_KEY))); } catch { /* storage blocked: stay on grid */ } }, []);
  const set = (v: ListView) => { setView(v); try { window.localStorage.setItem(VIEW_KEY, v); } catch { /* not saved, still works for this visit */ } };
  return [view, set];
}

const seg = (on: boolean) => cn('grid h-8 w-8 place-items-center rounded-brand transition', on ? 'bg-card text-ink shadow-card' : 'text-muted hover:text-ink');
/** Grid / list switch. With `hrefs` it is made of links (for server-rendered pages); otherwise it calls onChange. */
export function ViewToggle({ value, onChange, hrefs }: { value: ListView; onChange?: (v: ListView) => void; hrefs?: Record<ListView, string> }) {
  const items: [ListView, string, typeof LayoutGrid][] = [['grid', 'Grid view', LayoutGrid], ['list', 'List view', List]];
  return (
    <div role="group" aria-label="View" className="inline-flex rounded-brand bg-ink/5 p-1 gap-1">
      {items.map(([v, label, Icon]) => hrefs
        ? <Link key={v} href={hrefs[v]} aria-label={label} aria-current={value === v} title={label} className={seg(value === v)}><Icon className="h-4 w-4" /></Link>
        : <button key={v} type="button" aria-label={label} aria-pressed={value === v} title={label} onClick={() => onChange?.(v)} className={seg(value === v)}><Icon className="h-4 w-4" /></button>)}
    </div>
  );
}

/** The filters that are on, each removable, with a Reset. Chips are buttons (onRemove) or links (href, for server pages). */
export function FilterChips({ chips, resetHref, onReset }: { chips: Chip[]; resetHref?: string; onReset?: () => void }) {
  if (!chips.length) return null;
  const cls = 'inline-flex items-center gap-1.5 rounded-full bg-accent/10 text-ink pl-3 pr-2 h-8 text-[13px] font-medium hover:bg-accent/15';
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
      {chips.map((c) => c.href
        ? <Link key={c.key} href={c.href} className={cls} aria-label={`Remove filter ${c.label}`}>{c.label}<X className="h-3.5 w-3.5" aria-hidden /></Link>
        : <button key={c.key} type="button" className={cls} onClick={c.onRemove} aria-label={`Remove filter ${c.label}`}>{c.label}<X className="h-3.5 w-3.5" aria-hidden /></button>)}
      {resetHref ? <Link href={resetHref} className="text-[13px] text-accent font-medium px-1">Reset</Link> : onReset ? <button type="button" onClick={onReset} className="text-[13px] text-accent font-medium px-1">Reset</button> : null}
    </div>
  );
}
