/** PR D1: the Clean preset. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { accessibilityReport, brandingCss, DEFAULT_BRANDING, isHex, JLR_LIGHT, mergeBranding } from '@/lib/branding';
import { CLEAN_LIGHT, CLEAN_PRESET, MODERN_PRESET } from '@/lib/presets';

describe('Clean preset', () => {
  it('every colour is a valid hex and every accessibility check passes (WCAG 2.1 AA)', () => {
    for (const v of Object.values(CLEAN_LIGHT)) expect(isHex(v)).toBe(true);
    expect(accessibilityReport(CLEAN_LIGHT).filter((r) => !r.pass).map((r) => `${r.label} ${r.ratio}`)).toEqual([]);
    expect(accessibilityReport(CLEAN_PRESET.dark_colors as typeof CLEAN_LIGHT).filter((r) => !r.pass)).toEqual([]);
  });
  it('has every colour token the app needs', () => {
    expect(Object.keys(CLEAN_LIGHT).sort()).toEqual(Object.keys(JLR_LIGHT).sort());
  });
  it('uses the same fields as Modern, with sentence case and 8px corners', () => {
    expect(Object.keys(CLEAN_PRESET).sort()).toEqual(Object.keys(MODERN_PRESET).sort());
    expect(CLEAN_PRESET.heading_case).toBe('none');
    expect(CLEAN_PRESET.radius_px).toBe(8);
    expect(CLEAN_PRESET.colors.bg).toBe('#FFFFFF');
    expect(CLEAN_PRESET.colors.primary).toBe('#4F46E5');
  });
  it('makes a page that is nearly white with white cards', () => {
    const css = brandingCss(mergeBranding({ ...DEFAULT_BRANDING, ...CLEAN_PRESET }));
    expect(css).toContain('--c-page:250 250 250;');
    expect(css).toContain('--c-card:255 255 255;');
    expect(css).toContain('--radius-ui:8px;');
  });
  it('is offered in Admin > Branding next to Modern and leaves the JLR default alone', () => {
    expect(readFileSync('src/app/(app)/admin/branding/branding-studio.tsx', 'utf8')).toContain('Apply Clean preset');
    expect(DEFAULT_BRANDING.heading_case).toBe('uppercase');
  });
});

describe('Clean layout (D2 to D4)', () => {
  const shell = readFileSync('src/components/shell.tsx', 'utf8');
  it('the dock is a floating card and has a "Get AI help" card only when the person can use the AI builder', () => {
    expect(shell).toContain('rounded-[18px] border border-line bg-card');
    expect(shell).toContain("nav.find((n) => n.icon === 'sparkles')");
    expect(shell).toContain('Get AI help');
  });
  it('Home starts with a light card, not a dark block', () => {
    const home = readFileSync('src/app/(app)/home/page.tsx', 'utf8');
    expect(home).not.toContain('bg-primary text-primary-fg p-6');
    expect(home).toContain('btn-primary');
  });
});

describe('Floating dock', () => {
  const shell = readFileSync('src/components/shell.tsx', 'utf8');
  it('the active item is a bubble that slides between icons, and motion follows the "reduce motion" setting', () => {
    expect(shell).toContain('layoutId="dock-active"');
    expect(shell).toContain('<MotionConfig reducedMotion="user">');
    expect(shell).toContain('motion-reduce:hover:scale-100');
  });
  it('the top bar has three states: relaxed at the top, hidden while scrolling down, a slim 40px strip with the page title while scrolling up', () => {
    expect(shell).toContain("useState<'top' | 'hidden' | 'peek'>('top')");
    expect(shell).toContain("bar === 'peek' ? 'h-[calc(2.5rem+env(safe-area-inset-top))] bg-card border-line'");
    expect(shell).toContain('if (d > 4 && y > 120)');
    expect(shell).toContain('else if (d < -8)');
    expect(shell).toContain("{bar === 'peek' && pageTitle &&");
    expect(shell).not.toContain('{pageTitle && <h2');
    expect(shell).toContain('<GlobalSearch perms={perms} compact={scrolled} />');
    expect(shell).toContain('h-[calc(3.5rem+env(safe-area-inset-top))] pointer-events-none');
    expect(shell).toContain("wide ? 'lg:pl-[240px]' : 'lg:pl-[78px]'");
  });
  it('while the bar is hidden only round search, bell and profile buttons stay, and a Back to top button appears further down', () => {
    expect(shell).toContain("barHidden && 'pointer-events-auto gap-2 [&_button]:h-10");
    expect(shell).toContain("'rounded-full shadow-lift'");
    expect(shell).toContain('y > 500 : y > 600');
    expect(shell).toContain('Back to top');
    expect(shell).toContain("(prefers-reduced-motion: reduce)");
    expect(shell).toContain('requestAnimationFrame');
    // the round-button styling must never force a hidden button (the wide search box, the phone menu button) to show
    expect(shell).not.toContain('[&_button]:grid');
    expect(shell).not.toContain('[&_button]:flex');
  });
  it('Publish branding sits in a solid bar and does not float over the fields', () => {
    const b = readFileSync('src/app/(app)/admin/branding/branding-studio.tsx', 'utf8');
    expect(b).toContain('sticky bottom-16 lg:bottom-0 z-20');
    expect(b).toContain('bg-card px-4 py-3');
    expect(b).not.toContain('lg:sticky lg:bottom-4');
  });

  it('the search box uses normal case and a short prompt', () => {
    const s = readFileSync('src/components/global-search.tsx', 'utf8');
    expect(s).toContain('normal-case tracking-normal');
    expect(s).toContain('Search or jump to…');
  });
});
