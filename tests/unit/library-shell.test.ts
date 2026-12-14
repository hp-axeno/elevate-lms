/** Part 1 of the Learning Content prototype: the page frame, its models and its helpers. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LIBRARY_TABS, LIBRARY_VIEWS, readLibraryView, readTab } from '@/lib/library/types';
import { MOCK_FAVORITES, MOCK_PROJECTS, MOCK_USERS } from '@/lib/library/mocks';
const src = (f: string) => readFileSync(f, 'utf8');

describe('library helpers', () => {
  it('has the seven tabs in order', () => { expect(LIBRARY_TABS.map((t) => t.label)).toEqual(['Folder', 'Page', 'Course', 'Quiz', 'Assignment', 'Learning Path', 'Wiki']); });
  it('has the four side-panel views', () => { expect(LIBRARY_VIEWS.map((v) => v.label)).toEqual(['Recents', 'Shared Content', 'Archived', 'Templates']); });
  it('readTab keeps a known tab and falls back to Learning Path for anything else', () => {
    expect(readTab('quiz')).toBe('quiz');
    for (const v of ['', 'nope', null, undefined, '__proto__']) expect(readTab(v as string | null | undefined)).toBe('path');
  });
  it('readLibraryView falls back to Recents', () => {
    expect(readLibraryView('archived')).toBe('archived');
    for (const v of ['', 'x', null, undefined]) expect(readLibraryView(v as string | null | undefined)).toBe('recents');
  });
  it('sample data has unique ids and no fixed colour codes (the markers follow the tenant colours)', () => {
    for (const list of [MOCK_USERS, MOCK_FAVORITES, MOCK_PROJECTS]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    expect(JSON.stringify([MOCK_FAVORITES, MOCK_PROJECTS])).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
});

describe('library page frame', () => {
  const shell = src('src/components/library/library-shell.tsx'); const side = src('src/components/library/library-sidebar.tsx'); const page = src('src/app/(app)/studio/library/page.tsx');
  it('needs the content.create permission and reads nothing from the database', () => {
    expect(page).toContain("requirePerm('content.create')"); expect(page).not.toContain('supabase');
  });
  it('uses the shared Tabs and Modal, and no native select or bespoke dialog', () => {
    expect(shell).toContain("from '@/components/ui'"); expect(shell).toContain('<Tabs'); expect(shell).toContain('<Modal');
    expect(shell + side).not.toMatch(/<select\b|role="dialog"/);
  });
  it('has Upload and New Content buttons, member avatars and a help button', () => {
    expect(shell).toContain('Upload'); expect(shell).toContain('New Content'); expect(shell).toContain('aria-label="Workspace members"'); expect(shell).toContain('aria-label="Help"');
  });
  it('the side panel has the four views, collapsible Favorites and Projects, and the AI card', () => {
    expect(side).toContain('LIBRARY_VIEWS'); expect(side).toContain('title="Favorites"'); expect(side).toContain('title="Projects"'); expect(side).toContain('Get AI help'); expect(side).toContain('aria-expanded={open}');
  });
  it('hides on phones into a dialog, and the choice to hide it on desktop is remembered with storage errors handled', () => {
    expect(shell).toContain('hidden lg:block'); expect(shell).toMatch(/catch \{ \/\* storage blocked/);
  });
  it('colours come from tenant variables', () => { expect(side).toContain('rgb(var(--c-${'); });
});
