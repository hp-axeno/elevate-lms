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
  it('the side panel is light grey, opens by default and has a "Get AI help" card only when the person can use the AI builder', () => {
    expect(shell).toContain('bg-surface');
    expect(shell).toContain("nav.find((n) => n.icon === 'sparkles')");
    expect(shell).toContain('Get AI help');
  });
  it('Home starts with a light card, not a dark block', () => {
    const home = readFileSync('src/app/(app)/home/page.tsx', 'utf8');
    expect(home).not.toContain('bg-primary text-primary-fg p-6');
    expect(home).toContain('btn-primary');
  });
});
