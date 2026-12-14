/** PR A3: the desktop icon rail (opens on hover or keyboard focus) and the richer course cards. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (f: string) => readFileSync(f, 'utf8');

describe('desktop sidebar', () => {
  const f = src('src/components/shell.tsx');
  it('is a floating icon dock (58px) by default, opens to 224px with the button, and does not open on hover', () => {
    expect(f).toContain("wide ? 'w-56' : 'w-[58px]'");
    expect(f).toContain('fixed z-40 left-3.5 top-3.5 bottom-3.5');
    expect(f).toContain("useState(false)");
    expect(f).toContain("getItem(SIDEBAR_KEY) === '1'");
    expect(f).not.toContain('hover:w-56');
    expect(f).not.toContain('group-hover/rail');
  });
  it('has a ">" button at the bottom that opens and closes the panel, with expanded state and a name', () => {
    expect(f).toContain('ChevronRight');
    expect(f).toContain('aria-expanded={wide}');
    expect(f).toContain("'Collapse sidebar' : 'Expand sidebar'");
  });
  it('remembers the choice and copes with blocked storage', () => {
    expect(f).toMatch(/try \{ setWide\(window\.localStorage\.getItem\(SIDEBAR_KEY\)/);
    expect(f).toMatch(/catch \{ \/\* storage blocked/);
  });
  it('icons-only items are named for screen readers and show a small label instead of the browser tooltip', () => {
    expect(f).toContain("aria-label={narrow ? n.label : undefined}");
    expect(f).not.toContain('title={rail');
    expect(f).toContain('fixed z-[60] left-[60px]');
  });
  it('keeps the current-page mark, and the phone drawer and bottom bar remain', () => {
    expect(f).toContain("aria-current={active(n.href) ? 'page' : undefined}");
    expect(f).toContain('lg:hidden fixed bottom-0');
    expect(f).toContain('{sideNav()}');
  });
});

describe('sidebar size and scrollbar', () => {
  const f = src('src/components/shell.tsx');
  it('hides the scrollbar in the desktop sidebar but still scrolls', () => {
    expect(f).toContain('[scrollbar-width:none] [&::-webkit-scrollbar]:hidden');
    expect(f).toContain('overflow-y-auto');
  });
  it('uses smaller icons and 13px text there', () => {
    expect(f).toContain('h-[18px] w-[18px]');
    expect(f).toContain('h-10 px-[11px] mb-1 text-[13px]');
  });
});

describe('sidebar clicks', () => {
  const f = src('src/components/shell.tsx');
  it('the link list is called as a function, not mounted as a component, so a hover label cannot rebuild it and swallow a click', () => {
    expect(f).toContain('const sideNav =');
    expect(f).toContain('{sideNav({ rail: true, narrow: !wide })}');
    expect(f).toContain('{sideNav()}');
    expect(f).not.toMatch(/<SideNav\b/);
  });
  it('the keyboard label only shows for keyboard focus, not on mouse press', () => {
    expect(f).toContain(":focus-visible");
    expect(f).toContain('onFocus={narrow ? focusTip(n.label) : undefined}');
  });
});

describe('course cards', () => {
  const f = src('src/components/course-card.tsx');
  it('show tag pills (at most three) and a quiet round action button', () => {
    expect(f).toContain('tags.slice(0, 3)');
    expect(f).toContain('rounded-full border border-line text-muted');
  });
  it('Explore passes module type and duration as tags', () => {
    expect(src('src/app/(app)/learn/page.tsx')).toMatch(/tags=\{\[m\.module_type/);
  });
});
