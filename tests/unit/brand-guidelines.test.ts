import { describe, expect, it } from 'vitest';
import { DEFAULT_BRANDING, JLR_DARK, JLR_LIGHT, accessibilityReport, brandingCss, contrastRatio, mergeBranding, warningInk } from '@/lib/branding';

describe('JLR Brand Guidelines (provisional): default tokens', () => {
  it('core palette and derived tokens match the guidelines (light)', () => {
    expect(JLR_LIGHT).toMatchObject({ primary: '#1E1E1E', accent: '#27455C', bg: '#FFFFFF', surface: '#F3F1ED', 'surface-alt': '#ECE8E2', border: '#E7E2DB', muted: '#666666', text: '#1E1E1E' });
    expect(JLR_LIGHT).toMatchObject({ success: '#2A7F52', warning: '#B87A12', danger: '#B8362B', gold: '#D9A520', silver: '#9EA1A5', bronze: '#B0763C' });
  });
  it('dark tokens follow the guidelines (accent lightened to stay AA on panels)', () => {
    expect(JLR_DARK).toMatchObject({ bg: '#141414', surface: '#1E1E1E', 'surface-alt': '#272727', text: '#F2F0EC', border: '#333230', muted: '#A9A59E', success: '#4FBF86', warning: '#E0A83A', danger: '#EE6B5E' });
  });
  it('typefaces are Jost (headlines) and Hanken Grotesk (body), with the specified fallbacks', () => {
    expect(DEFAULT_BRANDING.font_heading).toMatch(/^'Jost', system-ui, 'Segoe UI', Roboto/); expect(DEFAULT_BRANDING.font_body).toMatch(/^'Hanken Grotesk', system-ui, 'Segoe UI', Roboto/);
    expect(DEFAULT_BRANDING.font_css_url).toMatch(/Jost/); expect(DEFAULT_BRANDING.font_css_url).toMatch(/Hanken\+Grotesk/); expect(DEFAULT_BRANDING.radius_px).toBe(3);
  });
  it('all checked colour pairs pass AA in light and dark, including muted and warning text', () => {
    expect(accessibilityReport(JLR_LIGHT).filter((r) => !r.pass)).toEqual([]); expect(accessibilityReport(JLR_DARK).filter((r) => !r.pass)).toEqual([]);
    expect(accessibilityReport(JLR_LIGHT).some((r) => /Warning text/.test(r.label))).toBe(true);
  });
  it('warning text is darkened to 4.5:1; the raw warning colour stays for fills (known gap §12.2)', () => {
    expect(contrastRatio('#B87A12', '#FFFFFF') < 4.5).toBe(true);
    const ink = warningInk(JLR_LIGHT.warning, JLR_LIGHT['surface-alt']); expect(contrastRatio(ink, JLR_LIGHT['surface-alt']) >= 4.5).toBe(true); expect(contrastRatio(ink, '#FFFFFF') >= 4.5).toBe(true);
    expect(warningInk(JLR_DARK.warning, JLR_DARK['surface-alt'])).toBe('#e0a83a');                                   // already fine on dark: unchanged
    expect(brandingCss(mergeBranding(null))).toMatch(/--c-warning-ink:/);
  });
  it('a tenant that picks its own warning colour still gets accessible warning text', () => {
    const css = brandingCss(mergeBranding({ colors: { warning: '#FFD54F' } })); const m = /--c-warning-ink:(\d+) (\d+) (\d+);/.exec(css)!;
    const hex = '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join(''); expect(contrastRatio(hex, JLR_LIGHT['surface-alt']) >= 4.5).toBe(true);
  });
});
