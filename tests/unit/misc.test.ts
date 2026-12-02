import { describe, expect, it } from 'vitest';
import { accessibilityReport, brandingCss, contrastRatio, JLR_LIGHT, JLR_DARK, mergeBranding } from '@/lib/branding';
import { parseCsv, toCsv } from '@/lib/utils';
import { xapiStatement, describeEvent } from '@/lib/connectors/registry';

describe('branding', () => {
  it('JLR defaults pass WCAG AA in light and dark', () => {
    expect(accessibilityReport(JLR_LIGHT).filter((r) => !r.pass)).toEqual([]);
    expect(accessibilityReport(JLR_DARK).filter((r) => !r.pass)).toEqual([]);
  });
  it('computes contrast correctly', () => { expect(contrastRatio('#000000', '#FFFFFF')).toBe(21); });
  it('sanitises font stacks and strips style-breaking CSS', () => {
    const css = brandingCss(mergeBranding({ font_heading: "x;}</style><script>", custom_css: '</style><script>alert(1)</script>' }));
    expect(css).not.toMatch(/<\/style/i); expect(css).not.toMatch(/;}<\/style>/);
  });
  it('ignores invalid colours', () => { expect(brandingCss(mergeBranding({ colors: { primary: 'red;}body{display:none' } }))).not.toMatch(/display:none/); });
});
describe('csv', () => {
  it('round-trips quotes, commas and newlines', () => {
    const rows = [{ email: 'a@b.c', full_name: 'Doe, "Jane"', note: 'line1\nline2' }];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it('neutralises spreadsheet formula injection', () => { expect(toCsv([{ x: '=HYPERLINK("evil")' }])).toMatch(/'=HYPERLINK/); });
});
describe('connectors', () => {
  const e = { event: 'attempt.completed', occurred_at: '2026-12-01T10:00:00Z', org: 'JLR', payload: { user_email: 'a@b.c', module_id: 'm1', module_title: 'Objections', success: 'passed', score_scaled: 0.9, duration_sec: 300, completed_at: '2026-12-01T10:00:00Z' } };
  it('builds valid xAPI statements', () => {
    const s = xapiStatement({ config: { activity_base: 'https://x/m/' }, secrets: {}, orgName: 'JLR' }, e);
    expect(s.actor.mbox).toBe('mailto:a@b.c'); expect(s.verb.id).toMatch(/passed$/); expect(s.object.id).toBe('https://x/m/m1'); expect(s.result.score.scaled).toBe(0.9); expect(s.result.duration).toBe('PT300S');
  });
  it('describes events for chat channels', () => { expect(describeEvent(e)).toBe('a@b.c passed "Objections" (90%)'); });
});
