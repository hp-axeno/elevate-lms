import type { ContentType, User } from './types';

export const WORKSPACE = { name: 'Learning workspace' };

export const MOCK_USERS: User[] = [
  { id: 'u1', name: 'Riya Fernandes', role: 'Head of Learning' },
  { id: 'u2', name: 'Arjun Mehta', role: 'Trainer' },
  { id: 'u3', name: 'Neha Kapoor', role: 'Instructional designer' },
  { id: 'u4', name: 'Sam Carter', role: 'Compliance lead' },
];

/** `colour` is a tenant colour variable name, so the markers follow the client's branding. */
export type SidebarEntry = { id: string; label: string; type?: ContentType | 'folder' | 'assignment'; colour: 'accent' | 'info' | 'bronze' | 'success' | 'game-1' | 'game-2' };
export const MOCK_FAVORITES: SidebarEntry[] = [
  { id: 'f1', label: 'Onboarding basics', type: 'course', colour: 'info' },
  { id: 'f2', label: 'Folder: Compliance 2026', type: 'folder', colour: 'success' },
  { id: 'f3', label: 'Assignment 101', type: 'assignment', colour: 'accent' },
  { id: 'f4', label: 'Quiz: Brand voice', type: 'quiz', colour: 'bronze' },
];
export const MOCK_PROJECTS: SidebarEntry[] = [
  { id: 'p1', label: 'Induction programme', colour: 'accent' },
  { id: 'p2', label: 'Learning workspace', colour: 'game-2' },
];

// ---- sample content (dates are relative to "now", so "Edited 2h ago" always reads naturally) ----
import type { ContentItem, LearningPath, LibraryEntry } from './types';
const ago = (hours: number) => new Date(Math.floor(Date.now() / 3.6e6) * 3.6e6 - hours * 3.6e6).toISOString();
const path = (id: string, title: string, categories: string[], assigned: number, completion: number | null, editedH: number, createdH: number, description = ''): LearningPath => ({
  id, title, categories, language: 'English', description, durationWeeks: null, trainerId: null, stages: [], assigneeIds: [], dueDate: null,
  status: 'published', editedAt: ago(editedH), createdAt: ago(createdH), completion, assignedCount: assigned,
});
export const MOCK_PATHS: LearningPath[] = [
  path('lp1', 'Mastering customer conversations', ['Sales', 'Not urgent'], 21, 0.5, 2, 900, 'From first hello to a confident close.'),
  path('lp2', 'Data privacy for every role', ['Compliance', 'Urgent'], 10, 0.5, 2, 800),
  path('lp3', 'Where innovation meets design', ['Design', 'Not urgent'], 5, null, 2, 700),
  path('lp4', 'New joiner induction', ['Onboarding', 'Fundamental'], 48, 0.82, 26, 2400),
  path('lp5', 'Anti-bribery and corruption refresher', ['Compliance', 'Urgent'], 120, 0.34, 70, 3000),
  path('lp6', 'Leading a hybrid team', ['Leadership', 'Not urgent'], 14, 0.12, 120, 1500),
  path('lp7', 'Product knowledge: electrified range', ['Product', 'Fundamental'], 33, 0.67, 5, 1100),
  path('lp8', 'Service advisor excellence', ['Sales', 'Fundamental'], 9, null, 300, 600),
  path('lp9', 'Health and safety essentials', ['Compliance', 'Fundamental'], 76, 0.91, 200, 3400),
  path('lp10', 'Presenting with confidence', ['Leadership', 'Not urgent'], 3, 0.2, 48, 400),
];
const item = (id: string, type: ContentItem['type'], title: string, categories: string[], meta: string, editedH: number, createdH: number, description: string): ContentItem => ({
  id, type, title, categories, meta, description, status: 'published', updatedAt: ago(editedH), createdAt: ago(createdH),
});
export const MOCK_ITEMS: ContentItem[] = [
  item('c1', 'course', 'Handling objections', ['Sales', 'Fundamental'], '8 chapters', 4, 1000, 'Practical ways to hear and answer concerns.'),
  item('c2', 'course', 'Data privacy basics', ['Compliance', 'Urgent'], '6 chapters', 30, 1200, 'What personal data is and how to protect it.'),
  item('c3', 'course', 'Client handover excellence', ['Sales', 'Not urgent'], '5 chapters', 90, 1300, 'A smooth, memorable vehicle handover.'),
  item('p1', 'page', 'Gifts and hospitality policy', ['Compliance', 'Urgent'], '2 pages', 6, 500, 'The rules on giving and receiving.'),
  item('p2', 'page', 'Brand voice guide', ['Design', 'Fundamental'], '4 pages', 100, 700, 'How we sound in writing.'),
  item('q1', 'quiz', 'Anti-bribery check', ['Compliance', 'Urgent'], '20 questions', 12, 300, 'Check your understanding of the policy.'),
  item('q2', 'quiz', 'Product knowledge quiz', ['Product', 'Fundamental'], '15 questions', 55, 450, 'Test what you know about the range.'),
  item('q3', 'quiz', 'Safety quiz', ['Compliance', 'Fundamental'], '10 questions', 160, 800, 'A quick safety check.'),
];

export const toEntry = (x: LearningPath | ContentItem): LibraryEntry => 'stages' in x
  ? { id: x.id, kind: 'path', title: x.title, description: x.description, tags: x.categories, createdAt: x.createdAt, editedAt: x.editedAt, assignedCount: x.assignedCount, completion: x.completion, status: x.status }
  : { id: x.id, kind: x.type, title: x.title, description: x.description, tags: x.categories, createdAt: x.createdAt, editedAt: x.updatedAt, assignedCount: null, completion: null, status: x.status };
export const MOCK_ENTRIES: LibraryEntry[] = [...MOCK_PATHS, ...MOCK_ITEMS].map(toEntry);
