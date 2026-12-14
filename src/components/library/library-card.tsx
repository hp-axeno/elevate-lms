'use client';
import { UserPlus, MoreHorizontal, Users } from 'lucide-react';
import { Menu, type MenuItem } from '@/components/ui';
import { Pattern, ProgressRing } from '@/components/course-card';
import { coverFor } from '@/lib/cover';
import { relTime } from '@/lib/utils';
import type { LibraryEntry } from '@/lib/library/types';

/** Type colours come from tenant variables: Page orange-ish (bronze), Quiz yellow (warning), Course blue (info), Learning Path accent. */
export const KIND_META: Record<LibraryEntry['kind'], { label: string; colour: string }> = {
  page: { label: 'Page', colour: 'bronze' }, quiz: { label: 'Quiz', colour: 'warning' }, course: { label: 'Course', colour: 'info' }, path: { label: 'Learning Path', colour: 'accent' },
};
export const TypeChip = ({ kind }: { kind: LibraryEntry['kind'] }) => (
  <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-ink/5 px-2.5 text-xs text-ink">
    <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: `rgb(var(--c-${KIND_META[kind].colour}))` }} />{KIND_META[kind].label}
  </span>
);

/** The shared Menu draws its own button; these classes make it the same small round button as the others. */
const ROUND_MENU = '!h-8 !w-8 !min-w-0 !justify-center !rounded-full !border-line !px-0 !text-muted hover:!bg-ink/5 hover:!text-ink';

export type EntryActions = { onOpen: (e: LibraryEntry) => void; onAssign: (e: LibraryEntry) => void; menu: (e: LibraryEntry) => MenuItem[] };

const Tags = ({ tags }: { tags: string[] }) => tags.length ? <ul className="flex flex-wrap gap-1.5" aria-label="Tags">{tags.slice(0, 3).map((t) => <li key={t} className="rounded-full bg-ink/5 px-2.5 py-0.5 text-xs text-ink/80">{t}</li>)}</ul> : null;
const Progress = ({ value }: { value: number | null }) => value === null ? null : <span className="flex items-center gap-1.5 text-ink">Completed: {Math.round(value * 100)}%<ProgressRing value={value} size={20} /></span>;
const RoundButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} aria-label={label} title={label} className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted hover:bg-ink/5 hover:text-ink transition">{children}</button>
);

export function LibraryCard({ entry, actions, delay }: { entry: LibraryEntry; actions: EntryActions; delay?: number }) {
  const cover = coverFor(entry.title, entry.tags[0]);
  return (
    <article className="card overflow-hidden flex flex-col hover:shadow-lift transition animate-rise" style={delay ? { animationDelay: `${delay}ms` } : undefined}>
      <div className="relative h-28 shrink-0 text-white" style={{ backgroundColor: cover.base, backgroundImage: cover.background }}>
        <Pattern shape={cover.shape} />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {entry.assignedCount !== null ? <span className="chip bg-white text-[#1E1E1E] shadow-sm"><Users className="h-3 w-3" aria-hidden />{entry.assignedCount} Assigned</span> : <span className="chip bg-white text-[#1E1E1E] shadow-sm">{KIND_META[entry.kind].label}</span>}
          {entry.status === 'draft' && <span className="chip capitalize bg-white text-[#1E1E1E] shadow-sm">Draft</span>}
        </div>
      </div>
      <div className="p-4 flex flex-1 flex-col gap-2.5">
        <button type="button" onClick={() => actions.onOpen(entry)} className="text-left font-medium text-[15px] leading-snug line-clamp-2 break-words hover:text-accent">{entry.title}</button>
        <Tags tags={entry.tags} />
        <div className="mt-auto flex min-h-9 items-center justify-between gap-2 pt-1 text-xs text-muted">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"><span>Edited {relTime(entry.editedAt)}</span><Progress value={entry.completion} /></span>
          <span className="flex shrink-0 items-center gap-1.5">
            {entry.kind === 'path' && <RoundButton label="Assign learners" onClick={() => actions.onAssign(entry)}><UserPlus className="h-4 w-4" /></RoundButton>}
            <Menu items={actions.menu(entry)} label={`More actions for ${entry.title}`} className={ROUND_MENU} trigger={<MoreHorizontal className="h-4 w-4" />} />
          </span>
        </div>
      </div>
    </article>
  );
}

export function LibraryRow({ entry, actions }: { entry: LibraryEntry; actions: EntryActions }) {
  const cover = coverFor(entry.title, entry.tags[0]);
  return (
    <li className="flex items-center gap-4 p-3.5">
      <span aria-hidden className="h-10 w-10 shrink-0 rounded-card" style={{ backgroundColor: cover.base, backgroundImage: cover.background }} />
      <span className="min-w-0 flex-1">
        <button type="button" onClick={() => actions.onOpen(entry)} className="block max-w-full truncate text-left font-medium hover:text-accent">{entry.title}</button>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted"><TypeChip kind={entry.kind} /><Tags tags={entry.tags} /></span>
      </span>
      <span className="hidden md:flex w-28 shrink-0 text-xs text-muted">{entry.assignedCount !== null ? `${entry.assignedCount} assigned` : ''}</span>
      <span className="hidden md:flex w-40 shrink-0 flex-col gap-0.5 text-xs text-muted"><span>Edited {relTime(entry.editedAt)}</span><Progress value={entry.completion} /></span>
      <span className="flex shrink-0 items-center gap-1.5">
        {entry.kind === 'path' && <RoundButton label="Assign learners" onClick={() => actions.onAssign(entry)}><UserPlus className="h-4 w-4" /></RoundButton>}
        <Menu items={actions.menu(entry)} label={`More actions for ${entry.title}`} className={ROUND_MENU} trigger={<MoreHorizontal className="h-4 w-4" />} />
      </span>
    </li>
  );
}

export function LibrarySkeleton({ view }: { view: 'grid' | 'list' }) {
  const bar = 'animate-shimmer rounded bg-[length:200%_100%] bg-gradient-to-r from-ink/5 via-ink/10 to-ink/5';
  return view === 'grid'
    ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading content">{[0, 1, 2].map((i) => <div key={i} className="card overflow-hidden"><div className={`h-28 ${bar}`} /><div className="space-y-3 p-4"><div className={`h-4 w-3/4 ${bar}`} /><div className={`h-3 w-1/2 ${bar}`} /><div className={`h-3 w-2/3 ${bar}`} /></div></div>)}</div>
    : <div className="card divide-y divide-line" aria-busy="true" aria-label="Loading content">{[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-4 p-3.5"><div className={`h-10 w-10 ${bar}`} /><div className="flex-1 space-y-2"><div className={`h-4 w-1/2 ${bar}`} /><div className={`h-3 w-1/3 ${bar}`} /></div></div>)}</div>;
}
