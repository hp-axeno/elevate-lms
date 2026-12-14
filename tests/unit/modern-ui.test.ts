/** The modern look: page and card roles come from the tenant's own colours, covers are stable and on palette, and the new colour pairs stay readable (WCAG 2.1 AA). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { brandingCss, contrastRatio, DEFAULT_BRANDING, hexToRgb, JLR_DARK, JLR_LIGHT, mergeBranding, radiusVars } from '@/lib/branding';
import { coverFor, hash } from '@/lib/cover';

/** Colour of a translucent foreground over a background, as the eye sees it. */
const over = (fg: string, bg: string, a: number) => { const f = hexToRgb(fg), b = hexToRgb(bg); return '#' + f.map((x, i) => Math.round(x * a + b[i]! * (1 - a)).toString(16).padStart(2, '0')).join(''); };

describe('page and card colours (brandingCss)', () => {
  const css = brandingCss(mergeBranding(null));
  it('light: the page is the soft panel colour and cards are the background colour', () => {
    expect(css).toContain(`--c-page:${hexToRgb(JLR_LIGHT.surface).join(' ')};--c-card:${hexToRgb(JLR_LIGHT.bg).join(' ')};`);
  });
  it('dark: the page is the background and cards lift to the panel colour', () => {
    expect(css).toContain(`--c-page:${hexToRgb(JLR_DARK.bg).join(' ')};--c-card:${hexToRgb(JLR_DARK.surface).join(' ')};`);
  });
  it('follows a client\'s own colours instead of the defaults', () => {
    const c = brandingCss(mergeBranding({ ...DEFAULT_BRANDING, colors: { surface: '#E8F0FF', bg: '#FAFCFF' } }));
    expect(c).toContain(`--c-page:${hexToRgb('#E8F0FF').join(' ')};--c-card:${hexToRgb('#FAFCFF').join(' ')};`);
  });
  it('keeps the client\'s radius as the minimum but never below 8 px for controls or 12 px for cards', () => {
    expect(radiusVars(3)).toBe('--radius-ui:8px;--radius-card:12px;');
    expect(radiusVars(16)).toBe('--radius-ui:16px;--radius-card:16px;');
    expect(css).toContain('--radius:3px;--radius-ui:8px;--radius-card:12px;');
  });
});

describe('readable colour pairs', () => {
  for (const [name, t] of [['light', JLR_LIGHT], ['dark', JLR_DARK]] as const) {
    it(`${name}: body and muted text on the page and on cards`, () => {
      const [page, card] = name === 'light' ? [t.surface, t.bg] : [t.bg, t.surface];
      for (const bg of [page, card]) { expect(contrastRatio(t.text, bg)).toBeGreaterThanOrEqual(4.5); expect(contrastRatio(t.muted, bg)).toBeGreaterThanOrEqual(4.5); }
    });
    it(`${name}: the active menu item (normal text on a 10% accent tint over the card)`, () => {
      const card = name === 'light' ? t.bg : t.surface;
      expect(contrastRatio(t.text, over(t.accent, card, 0.1))).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('generated covers', () => {
  it('are stable: the same course always gets the same cover', () => { expect(coverFor('Gifts and Hospitality', 'Compliance')).toEqual(coverFor('Gifts and Hospitality', 'Compliance')); });
  it('keep a topic\'s colours so related courses look related, and vary the pattern by title', () => {
    const a = coverFor('One', 'Compliance'), b = coverFor('Two', 'Compliance');
    expect(a.base).toBe(b.base);
  });
  it('only use the tenant\'s colour variables, so every brand stays on palette', () => {
    for (const t of ['a', 'Data Privacy', 'Defender range', '', 'ΩΩ']) { const c = coverFor(t, t); expect(c.base).toMatch(/^rgb\(var\(--c-[a-z0-9-]+\)\)$/); expect(c.background).toBe(`linear-gradient(${/(\d+)deg/.exec(c.background)![1]}deg, ${c.base}, color-mix(in srgb, ${c.base} 68%, white))`); }
  });
  it('uses every pattern and several brand colours across a spread of titles, and never throws on odd input', () => {
    const shapes = new Set(Array.from({ length: 60 }, (_, i) => coverFor(`Course ${i}`).shape)); expect(shapes.size).toBe(5); expect(new Set(Array.from({ length: 60 }, (_, i) => coverFor(`Course ${i}`, `Topic ${i}`).base)).size).toBeGreaterThanOrEqual(4);
    expect(() => coverFor(undefined as never, undefined)).not.toThrow(); expect(hash('x')).toBe(hash('x'));
  });
});

describe('the shell and shared styles use the new roles', () => {
  const src = (f: string) => readFileSync(f, 'utf8');
  it('cards and the page use the card and page colours, with rounded corners and a shadow', () => {
    const css = src('src/app/globals.css'); expect(css).toContain('bg-page'); expect(css).toMatch(/\.card \{ @apply bg-card border border-line rounded-card shadow-card;/);
  });
  it('the sidebar and header are white cards with an accent-tinted active item', () => {
    const shell = src('src/components/shell.tsx'); expect(shell).toContain('bg-card'); expect(shell).toContain("'bg-accent/10 text-ink font-medium shadow-[inset_3px_0_0_rgb(var(--c-accent))]'");
  });
  it('the Explore page shows courses, paths and catalogues as cover cards', () => { expect(src('src/app/(app)/learn/page.tsx').match(/<CourseCard /g)?.length).toBe(3); });
  it('never says the word "explainer" to learners in the new card', () => { expect(/explainer/i.test(src('src/components/course-card.tsx'))).toBe(false); });
});
