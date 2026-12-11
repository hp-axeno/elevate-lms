/** PR A2: the Modern preset, sentence case, and the page-header controls (filter chips, grid/list). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { accessibilityReport, brandingCss, DEFAULT_BRANDING, isHex, JLR_DARK, JLR_LIGHT, mergeBranding } from '@/lib/branding';
import { MODERN_DARK, MODERN_LIGHT, MODERN_PRESET } from '@/lib/presets';
import { activeChips, hrefWith, readView } from '@/lib/list-view';

const src = (f: string) => readFileSync(f, 'utf8');

describe('Modern preset', () => {
  for (const [name, c] of [['light', MODERN_LIGHT], ['dark', MODERN_DARK]] as const) {
    it(`${name}: every colour is a valid hex and every accessibility check passes (WCAG 2.1 AA)`, () => {
      for (const v of Object.values(c)) expect(isHex(v)).toBe(true);
      const bad = accessibilityReport(c).filter((r) => !r.pass).map((r) => `${r.label} ${r.ratio}`);
      expect(bad).toEqual([]);
    });
    it(`${name}: has every colour token the app needs`, () => {
      expect(Object.keys(c).sort()).toEqual(Object.keys(name === 'light' ? JLR_LIGHT : JLR_DARK).sort());
    });
  }
  it('sets sentence case, Inter and rounded corners, and nothing else about the client', () => {
    expect(MODERN_PRESET.heading_case).toBe('none');
    expect(MODERN_PRESET.radius_px).toBe(10);
    expect(MODERN_PRESET.font_body).toContain('Inter');
    expect(Object.keys(MODERN_PRESET).sort()).toEqual(['colors', 'dark_colors', 'font_body', 'font_css_url', 'font_heading', 'heading_case', 'radius_px']);
  });
  it('leaves the JLR default alone', () => {
    expect(DEFAULT_BRANDING.heading_case).toBe('uppercase');
    expect(DEFAULT_BRANDING.colors).toEqual(JLR_LIGHT);
    expect(DEFAULT_BRANDING.font_heading).toContain('Jost');
  });
  it('the font address is a Google Fonts https link', () => {
    expect(MODERN_PRESET.font_css_url).toMatch(/^https:\/\/fonts\.googleapis\.com\//);
  });
});

describe('sentence case', () => {
  it('capitals keep the wide letter spacing and small labels', () => {
    const css = brandingCss(mergeBranding(null));
    expect(css).toContain('--caps-tracking:.14em;');
    expect(css).toContain('--eyebrow-size:11px;');
    expect(css).toContain('--heading-case:uppercase;');
  });
  it('sentence case removes the wide spacing and makes small labels a little larger', () => {
    const css = brandingCss(mergeBranding({ ...DEFAULT_BRANDING, ...MODERN_PRESET }));
    expect(css).toContain('--heading-case:none;');
    expect(css).toContain('--caps-tracking:0em;');
    expect(css).toContain('--eyebrow-size:12.5px;');
    expect(css).toContain("'Inter'");
  });
  it('small labels and field labels follow the capitals setting instead of forcing capitals', () => {
    const css = src('src/app/globals.css');
    expect(css).toMatch(/\.eyebrow \{[^}]*text-transform: var\(--heading-case/);
    expect(css).toMatch(/\.label \{[^}]*text-transform: var\(--heading-case/);
  });
});

describe('list helpers', () => {
  it('readView is grid unless list was saved', () => {
    expect(readView('list')).toBe('list');
    for (const v of ['grid', '', 'x', null, undefined]) expect(readView(v as string | null | undefined)).toBe('grid');
  });
  it('activeChips lists only filters that are on', () => {
    expect(activeChips({})).toEqual([]);
    expect(activeChips({ status: 'draft', q: '  ', topic: undefined }, { status: 'Status' })).toEqual([{ key: 'status', label: 'Status: draft' }]);
    expect(activeChips({ q: ' risk ' })).toEqual([{ key: 'q', label: 'q: risk' }]);
  });
  it('hrefWith skips undefined values', () => {
    expect(hrefWith('/learn', { q: undefined, view: undefined })).toBe('/learn');
  });
  it('hrefWith keeps only set parameters and encodes them', () => {
    expect(hrefWith('/learn', {})).toBe('/learn');
    expect(hrefWith('/learn', { q: 'a b', topic: '', view: 'list' })).toBe('/learn?q=a%20b&view=list');
    expect(hrefWith('/learn', { q: '&x=1' })).toBe('/learn?q=%26x%3D1');
  });
});

describe('where the new controls are used', () => {
  it('Admin > Branding has an Apply Modern preset button', () => {
    const f = src('src/app/(app)/admin/branding/branding-studio.tsx');
    expect(f).toContain('Apply Modern preset');
    expect(f).toContain('MODERN_PRESET');
  });
  it('the Studio course list has filter chips, a grid/list switch and cover cards', () => {
    const f = src('src/app/(app)/studio/studio-home.tsx');
    expect(f).toContain('<FilterChips');
    expect(f).toContain('<ViewToggle');
    expect(f).toContain('<CourseCard');
  });
  it('Explore results have filter chips and a grid/list switch', () => {
    const f = src('src/app/(app)/learn/page.tsx');
    expect(f).toContain('<FilterChips');
    expect(f).toContain('<ViewToggle');
    expect(f).toContain("view === 'list'");
  });
});
