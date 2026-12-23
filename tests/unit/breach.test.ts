import { describe, expect, it } from 'vitest';
import { BREACH_WINDOW_DAYS, breachMessageForAdmins, breachMessageForAuthor, decideBreach } from '@/lib/ai/breach';

const now = new Date('2026-12-22T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

describe('the 30-day breach rule', () => {
  it('the first breach warns the author only', () => { expect(decideBreach([], now)).toEqual({ countInWindow: 1, notifyAdmins: false }); });
  it('the second breach inside 30 days also tells admins', () => { expect(decideBreach([daysAgo(5)], now)).toEqual({ countInWindow: 2, notifyAdmins: true }); });
  it('later breaches keep telling admins', () => { expect(decideBreach([daysAgo(1), daysAgo(2), daysAgo(3)], now)).toEqual({ countInWindow: 4, notifyAdmins: true }); });
  it('an author with no breach for 30 days starts fresh', () => {
    expect(decideBreach([daysAgo(31), daysAgo(90)], now)).toEqual({ countInWindow: 1, notifyAdmins: false });
    expect(decideBreach([daysAgo(30.01)], now).notifyAdmins).toBe(false);
    expect(decideBreach([daysAgo(29.9)], now).notifyAdmins).toBe(true);
  });
  it('the window rolls: only recent breaches count', () => { expect(decideBreach([daysAgo(40), daysAgo(10)], now).countInWindow).toBe(2); });
  it('ignores dates it cannot read and dates in the future', () => {
    expect(decideBreach(['not a date', '', daysAgo(-3)], now)).toEqual({ countInWindow: 1, notifyAdmins: false });
  });
  it('uses 30 days by default', () => { expect(BREACH_WINDOW_DAYS).toBe(30); });
});

describe('breach messages', () => {
  it('warns on the first, escalates after', () => {
    expect(breachMessageForAuthor(1, 'Personal data')).toMatch(/Warning.*admins will be told/);
    expect(breachMessageForAuthor(2, 'Personal data')).toMatch(/2nd time.*admins have been told/);
    expect(breachMessageForAuthor(3, 'x')).toMatch(/3rd/); expect(breachMessageForAuthor(11, 'x')).toMatch(/11th/); expect(breachMessageForAuthor(22, 'x')).toMatch(/22nd/);
  });
  it('tells admins who and how many, never the data', () => { expect(breachMessageForAdmins('Priya Shah', 2, 'personal data in an uploaded document')).toBe('Priya Shah has broken the AI rules 2 times in 30 days. Latest: personal data in an uploaded document.'); });
});
