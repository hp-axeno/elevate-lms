// Typed models for the Learning Content library and the Create Learning Path wizard (front-end prototype: mock data only, nothing is saved).

export type ContentType = 'page' | 'quiz' | 'course';
export type ContentStatus = 'draft' | 'published';

export type User = { id: string; name: string; role: string; avatarUrl?: string };

export type ContentItem = {
  id: string; type: ContentType; title: string; description: string; status: ContentStatus;
  /** "12 chapters" or "20 questions". */
  meta: string; updatedAt: string; createdAt: string; categories: string[];
};

export type Stage = { id: string; name: string; itemIds: string[] };

export type LearningPath = {
  id: string; title: string; categories: string[]; language: string; description: string;
  durationWeeks: number | null; trainerId: string | null;
  stages: Stage[]; assigneeIds: string[]; dueDate: string | null;
  status: 'draft' | 'published';
  /** ISO date of the last edit. */
  editedAt: string; createdAt: string;
  /** 0 to 1, or null when nobody has started. */
  completion: number | null; assignedCount: number;
};

/** The tabs on the Learning Content page. */
export const LIBRARY_TABS = [
  { id: 'folder', label: 'Folder' }, { id: 'page', label: 'Page' }, { id: 'course', label: 'Course' }, { id: 'quiz', label: 'Quiz' },
  { id: 'assignment', label: 'Assignment' }, { id: 'path', label: 'Learning Path' }, { id: 'wiki', label: 'Wiki' },
] as const;
export type LibraryTab = (typeof LIBRARY_TABS)[number]['id'];

/** The views in the library's side panel. */
export const LIBRARY_VIEWS = [
  { id: 'recents', label: 'Recents' }, { id: 'shared', label: 'Shared Content' }, { id: 'archived', label: 'Archived' }, { id: 'templates', label: 'Templates' },
] as const;
export type LibraryViewId = (typeof LIBRARY_VIEWS)[number]['id'];

/** An unknown or missing value falls back to the Learning Path tab, the one this prototype is built around. */
export function readTab(raw: string | null | undefined): LibraryTab {
  return LIBRARY_TABS.find((t) => t.id === raw)?.id ?? 'path';
}
export function readLibraryView(raw: string | null | undefined): LibraryViewId {
  return LIBRARY_VIEWS.find((v) => v.id === raw)?.id ?? 'recents';
}

/** What a library card or row shows, for any kind of content. */
export type LibraryEntry = {
  id: string; kind: 'path' | ContentType; title: string; description: string; tags: string[];
  createdAt: string; editedAt: string; assignedCount: number | null; completion: number | null; status: 'draft' | 'published';
};
export const SORT_OPTIONS = [{ id: 'created', label: 'Date created' }, { id: 'edited', label: 'Last edited' }, { id: 'title', label: 'Title (A to Z)' }] as const;
export type SortKey = (typeof SORT_OPTIONS)[number]['id'];
export const readSort = (raw: string | null | undefined): SortKey => SORT_OPTIONS.find((o) => o.id === raw)?.id ?? 'created';

/** Which library tab shows which kind of content. Tabs with no entry have no content in the prototype. */
export const TAB_KIND: Partial<Record<LibraryTab, LibraryEntry['kind']>> = { page: 'page', course: 'course', quiz: 'quiz', path: 'path' };
