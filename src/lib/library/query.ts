// Filter, sort and search for the library list: pure functions, unit-tested.
import type { LibraryEntry, SortKey } from './types';

export type LibraryFilters = { q: string; categories: string[] };

/** Search looks at the title, description and tags, ignoring capitals; a blank search matches everything. */
export function matchesQuery(e: LibraryEntry, q: string): boolean {
  const n = q.trim().toLowerCase(); if (!n) return true;
  return [e.title, e.description, ...e.tags].some((t) => t.toLowerCase().includes(n));
}
/** With several categories chosen, an entry must have all of them (each chip narrows the list). */
export const matchesCategories = (e: LibraryEntry, cats: string[]): boolean => cats.every((c) => e.tags.includes(c));

export function filterEntries(list: LibraryEntry[], f: LibraryFilters): LibraryEntry[] {
  return list.filter((e) => matchesQuery(e, f.q) && matchesCategories(e, f.categories));
}
/** Newest first for the date sorts; A to Z for titles. Never changes the list it is given. */
export function sortEntries(list: LibraryEntry[], by: SortKey): LibraryEntry[] {
  const out = [...list];
  if (by === 'title') return out.sort((a, b) => a.title.localeCompare(b.title));
  const k = by === 'edited' ? 'editedAt' : 'createdAt';
  return out.sort((a, b) => (a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : 0));
}
/** Every category used in the list, sorted, without repeats. */
export const categoriesOf = (list: LibraryEntry[]): string[] => [...new Set(list.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b));
/** "Category: Sales, Urgent" or null when nothing is chosen. */
export const categoryChipLabel = (cats: string[]): string | null => (cats.length ? `Category: ${cats.join(', ')}` : null);
/** Add the category if it is missing, remove it if present. */
export const toggleCategory = (cats: string[], c: string): string[] => (cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c]);
/** A copy of an entry for "Duplicate": a new id, "(copy)" in the title, and a fresh start (nobody assigned yet). */
export function duplicateEntry(e: LibraryEntry, id: string, now: string): LibraryEntry {
  return { ...e, id, title: `${e.title} (copy)`, createdAt: now, editedAt: now, assignedCount: e.kind === 'path' ? 0 : null, completion: null, status: 'draft' };
}
