/** PR A3: the desktop icon rail (opens on hover or keyboard focus) and the richer course cards. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (f: string) => readFileSync(f, 'utf8');

describe('desktop icon rail', () => {
  const f = src('src/components/shell.tsx');
  it('is desktop only and reserves 64px so the page does not move when it opens', () => {
    expect(f).toContain('hidden lg:block w-16 shrink-0');
    expect(f).toContain('fixed top-0 left-0 z-50 h-screen w-16 hover:w-60 focus-within:w-60');
  });
  it('opens on keyboard focus as well as hover', () => {
    expect(f).toContain('group-focus-within/rail:opacity-100');
    expect(f).toContain('group-hover/rail:opacity-100');
  });
  it('keeps names for screen readers, marks the current page, and the phone drawer and bottom bar remain', () => {
    expect(f).toContain("aria-current={active(n.href) ? 'page' : undefined}");
    expect(f).toContain('aria-label="Main"');
    expect(f).toContain('lg:hidden fixed bottom-0');
    expect(f).toContain('<SideNav />');
  });
});

describe('course cards', () => {
  const f = src('src/components/course-card.tsx');
  it('show tag pills (at most three) and a round action button', () => {
    expect(f).toContain('tags.slice(0, 3)');
    expect(f).toContain('rounded-full bg-accent text-white');
  });
  it('Explore passes module type and duration as tags', () => {
    expect(src('src/app/(app)/learn/page.tsx')).toMatch(/tags=\{\[m\.module_type/);
  });
});
