'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ListFilter, Check, ArrowUpDown, Library, Copy, Archive, ArchiveRestore, ExternalLink, Plus } from 'lucide-react';
import { Empty, Menu, Select, toast, useConfirm, type MenuItem } from '@/components/ui';
import { FilterChips, useListView, ViewToggle } from '@/components/list-controls';
import { LibraryCard, LibraryRow, LibrarySkeleton, type EntryActions } from './library-card';
import { MOCK_ENTRIES } from '@/lib/library/mocks';
import { categoriesOf, categoryChipLabel, duplicateEntry, filterEntries, sortEntries, toggleCategory } from '@/lib/library/query';
import { SORT_OPTIONS, TAB_KIND, readSort, type LibraryEntry, type LibraryTab, type LibraryViewId } from '@/lib/library/types';

/** The list under the tabs. Sample data only: duplicate and archive change this page's copy, nothing is saved. */
export function LibraryContent({ tab, view, onNew }: { tab: LibraryTab; view: LibraryViewId; onNew: () => void }) {
  const kind = TAB_KIND[tab];
  const [entries, setEntries] = useState<LibraryEntry[]>(MOCK_ENTRIES);
  const [archived, setArchived] = useState<Set<string>>(new Set());
  const [q, setQ] = useState(''); const [cats, setCats] = useState<string[]>([]); const [sort, setSort] = useState(readSort('created'));
  const [layout, setLayout] = useListView();
  const [loading, setLoading] = useState(true);
  const { confirm, node: confirmNode } = useConfirm();
  const seq = useRef(0);
  // A short pretend load whenever the tab or the side-panel view changes, so the skeleton is visible (real data will replace this).
  useEffect(() => { setLoading(true); const t = setTimeout(() => setLoading(false), 450); return () => clearTimeout(t); }, [tab, view]);

  const inTab = useMemo(() => (kind ? entries.filter((e) => e.kind === kind) : []), [entries, kind]);
  const scoped = useMemo(() => inTab.filter((e) => (view === 'archived' ? archived.has(e.id) : !archived.has(e.id))), [inTab, archived, view]);
  const shown = useMemo(() => sortEntries(filterEntries(scoped, { q, categories: cats }), sort), [scoped, q, cats, sort]);
  const allCats = useMemo(() => categoriesOf(scoped), [scoped]);
  const chip = categoryChipLabel(cats);
  const reset = () => { setCats([]); setQ(''); };

  const actions: EntryActions = {
    onOpen: (e) => toast.info(`Opening "${e.title}" is part of a later step of the prototype.`),
    onAssign: (e) => toast.info(`Assigning learners to "${e.title}" arrives with the wizard.`),
    menu: (e): MenuItem[] => [
      { key: 'open', label: 'Open', icon: <ExternalLink className="h-4 w-4" />, onClick: () => actions.onOpen(e) },
      { key: 'dup', label: 'Duplicate', icon: <Copy className="h-4 w-4" />, onClick: () => { seq.current += 1; setEntries((x) => [duplicateEntry(e, `${e.id}-copy-${seq.current}`, new Date().toISOString()), ...x]); toast.success('Duplicated as a draft.'); } },
      archived.has(e.id)
        ? { key: 'restore', label: 'Restore', icon: <ArchiveRestore className="h-4 w-4" />, onClick: () => { setArchived((s) => { const n = new Set(s); n.delete(e.id); return n; }); toast.success('Restored.'); } }
        : { key: 'archive', label: 'Archive', icon: <Archive className="h-4 w-4" />, dividerBefore: true, onClick: async () => { if (await confirm(`Archive "${e.title}"? You can restore it from Archived.`)) { setArchived((s) => new Set(s).add(e.id)); toast.success('Archived.'); } } },
    ],
  };

  if (!kind) return <Empty icon={<Library className="h-8 w-8" />} title="Nothing here yet" text="This type of content is not part of the prototype. Try Page, Course, Quiz or Learning Path." />;
  const filterItems: MenuItem[] = allCats.map((c) => ({ key: c, label: <span className="flex items-center gap-2">{cats.includes(c) ? <Check className="h-4 w-4" /> : <span className="w-4" />}{c}</span>, onClick: () => setCats((x) => toggleCategory(x, c)) }));
  const empty = !scoped.length
    ? <Empty icon={<Library className="h-8 w-8" />} title={view === 'archived' ? 'Nothing archived' : view === 'recents' ? 'No content yet' : 'Nothing shared yet'} text={view === 'recents' ? 'Create your first one to see it here.' : 'Items appear here when they are available.'} action={view === 'recents' ? <button type="button" className="btn-primary" onClick={onNew}><Plus className="h-4 w-4" />New Content</button> : undefined} />
    : <Empty icon={<Search className="h-8 w-8" />} title="No content matches" text="Try a different search or clear a filter." action={<button type="button" className="btn-outline" onClick={reset}>Reset filters</button>} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterChips chips={chip ? [{ key: 'category', label: chip, onRemove: () => setCats([]) }] : []} onReset={reset} />
          <Menu label="Add filter" items={filterItems.length ? filterItems : [{ key: 'none', label: 'No categories yet', disabled: true }]} align="left"
            className="!border-transparent !bg-transparent !px-2.5 hover:!bg-ink/5" trigger={<span className="inline-flex items-center gap-1.5 text-[13px] font-medium"><ListFilter className="h-4 w-4" aria-hidden />Add Filter</span>} />
        </div>
        <div className="flex items-center gap-2">
          <ArrowUpDown className="h-4 w-4 text-muted" aria-hidden />
          <Select aria-label="Sort by" value={sort} onChange={(e) => setSort(readSort(e.target.value))} className="w-40">{SORT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select>
          <ViewToggle value={layout} onChange={setLayout} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-b border-line pb-3">
        <p className="text-sm font-medium" aria-live="polite">{loading ? 'Loading…' : `${shown.length} content`}</p>
        <label className="relative min-w-[12rem] flex-1 max-w-sm"><span className="sr-only">Search content</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input className="input h-9 pl-9" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {loading ? <LibrarySkeleton view={layout} /> : !shown.length ? empty : layout === 'grid'
        ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((e, i) => <LibraryCard key={e.id} entry={e} actions={actions} delay={Math.min(i, 8) * 30} />)}</div>
        : <ul className="card divide-y divide-line">{shown.map((e) => <LibraryRow key={e.id} entry={e} actions={actions} />)}</ul>}
      {confirmNode}
    </div>
  );
}
