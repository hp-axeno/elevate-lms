/** Part 2 of the Learning Content prototype: filter, sort, search, and the list screens. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { categoriesOf, categoryChipLabel, duplicateEntry, filterEntries, matchesQuery, sortEntries, toggleCategory } from '@/lib/library/query';
import { MOCK_ENTRIES, MOCK_ITEMS, MOCK_PATHS } from '@/lib/library/mocks';
import { readSort, TAB_KIND, type LibraryEntry } from '@/lib/library/types';
const src = (f: string) => readFileSync(f, 'utf8');
const e = (id: string, title: string, tags: string[], createdAt = '2026-01-01T00:00:00Z', editedAt = createdAt, description = ''): LibraryEntry =>
  ({ id, kind: 'path', title, description, tags, createdAt, editedAt, assignedCount: 3, completion: 0.5, status: 'published' });

describe('library query', () => {
  const list = [e('a', 'Beta course', ['Sales', 'Urgent'], '2026-02-01T00:00:00Z', '2026-03-01T00:00:00Z'), e('b', 'alpha course', ['Compliance'], '2026-03-01T00:00:00Z', '2026-02-01T00:00:00Z'), e('c', 'Gamma', ['Sales'], '2026-01-01T00:00:00Z', '2026-01-15T00:00:00Z', 'about privacy')];
  it('search matches title, description and tags, ignoring capitals; blank matches all', () => {
    expect(matchesQuery(list[0]!, 'BETA')).toBe(true); expect(matchesQuery(list[2]!, 'privacy')).toBe(true); expect(matchesQuery(list[1]!, 'compli')).toBe(true);
    expect(matchesQuery(list[0]!, 'zzz')).toBe(false); expect(matchesQuery(list[0]!, '   ')).toBe(true);
  });
  it('several categories must all match', () => {
    expect(filterEntries(list, { q: '', categories: ['Sales'] }).map((x) => x.id)).toEqual(['a', 'c']);
    expect(filterEntries(list, { q: '', categories: ['Sales', 'Urgent'] }).map((x) => x.id)).toEqual(['a']);
    expect(filterEntries(list, { q: 'gamma', categories: ['Sales'] }).map((x) => x.id)).toEqual(['c']);
    expect(filterEntries(list, { q: '', categories: [] })).toHaveLength(3);
  });
  it('sorts newest first by date created or last edited, and A to Z by title, without changing the input', () => {
    const before = list.map((x) => x.id);
    expect(sortEntries(list, 'created').map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(sortEntries(list, 'edited').map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(sortEntries(list, 'title').map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(list.map((x) => x.id)).toEqual(before);
  });
  it('lists categories once each, sorted', () => { expect(categoriesOf(list)).toEqual(['Compliance', 'Sales', 'Urgent']); });
  it('the chip label and toggling', () => {
    expect(categoryChipLabel([])).toBeNull(); expect(categoryChipLabel(['Sales', 'Urgent'])).toBe('Category: Sales, Urgent');
    expect(toggleCategory(['Sales'], 'Urgent')).toEqual(['Sales', 'Urgent']); expect(toggleCategory(['Sales', 'Urgent'], 'Sales')).toEqual(['Urgent']);
  });
  it('duplicate makes a draft copy with a new id, nobody assigned and no progress', () => {
    const d = duplicateEntry(list[0]!, 'x', '2026-06-01T00:00:00Z');
    expect(d).toMatchObject({ id: 'x', title: 'Beta course (copy)', status: 'draft', assignedCount: 0, completion: null, createdAt: '2026-06-01T00:00:00Z' });
    expect(duplicateEntry({ ...list[0]!, kind: 'quiz', assignedCount: null }, 'y', 'n').assignedCount).toBeNull();
  });
  it('readSort falls back to date created', () => { expect(readSort('title')).toBe('title'); for (const v of ['', 'x', null, undefined]) expect(readSort(v as string | null | undefined)).toBe('created'); });
});

describe('sample data', () => {
  it('has unique ids and matches each tab', () => {
    expect(new Set(MOCK_ENTRIES.map((x) => x.id)).size).toBe(MOCK_ENTRIES.length);
    expect(MOCK_ENTRIES.filter((x) => x.kind === TAB_KIND.path)).toHaveLength(MOCK_PATHS.length);
    for (const k of ['page', 'course', 'quiz'] as const) expect(MOCK_ENTRIES.some((x) => x.kind === k)).toBe(true);
    expect(MOCK_ITEMS.length + MOCK_PATHS.length).toBe(MOCK_ENTRIES.length);
  });
  it('completion is between 0 and 1 or empty, and only paths have an assigned count', () => {
    for (const x of MOCK_ENTRIES) { if (x.completion !== null) expect(x.completion >= 0 && x.completion <= 1).toBe(true); expect(x.assignedCount === null).toBe(x.kind !== 'path'); }
  });
});

describe('library screens', () => {
  const content = src('src/components/library/library-content.tsx'); const card = src('src/components/library/library-card.tsx'); const modal = src('src/components/library/new-content-modal.tsx'); const shell = src('src/components/library/library-shell.tsx');
  it('has filter chips with Reset, Add Filter, sort, search, a count and the grid/list switch', () => {
    for (const t of ['<FilterChips', 'Add Filter', 'aria-label="Sort by"', 'Search content', '<ViewToggle', 'content`']) expect(content).toContain(t);
  });
  it('shows a skeleton while loading and an empty state with Reset when nothing matches', () => {
    expect(content).toContain('<LibrarySkeleton'); expect(content).toContain('Reset filters'); expect(card).toContain('aria-busy="true"');
  });
  it('archive asks first; duplicate and archive only change this page', () => {
    expect(content).toMatch(/await confirm\(`Archive/); expect(content).not.toContain('supabase'); expect(content).not.toContain('fetch(');
  });
  it('cards have the assigned badge, tags, an assign button, a menu and a completion ring only when there is progress', () => {
    expect(card).toContain('Assigned'); expect(card).toContain('Assign learners'); expect(card).toContain('<Menu'); expect(card).toContain('value === null ? null');
  });
  it('type colours are tenant variables', () => { expect(card).toContain('rgb(var(--c-${'); expect(card + modal).not.toMatch(/#[0-9a-fA-F]{6}\b(?!\s*\])/); });
  it('the Create new content chooser has the six types, with AI Powered and New badges, and is opened by New Content', () => {
    for (const t of ["'Course'", "'Page'", "'Quiz'", "'Assignment'", "'Learning Path'", "'Wiki'", "'AI Powered'", "'New'"]) expect(modal).toContain(t);
    expect(shell).toContain('<NewContentModal'); expect(shell).toContain('onClick={() => setCreate(true)}');
  });
});
