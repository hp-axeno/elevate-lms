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
