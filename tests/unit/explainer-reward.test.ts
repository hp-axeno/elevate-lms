import { describe, expect, it } from 'vitest';
import { REWARD_BANNER_MS, XP_CHANGED_EVENT, parseProfileStats, rewardBanner } from '@/lib/explainer/reward';

describe('quick overview reward banner', () => {
  it('shows nothing unless the server really rewarded this save', () => {
    expect(rewardBanner({ rewarded: false }, 25)).toBeNull();
    expect(rewardBanner({}, 25)).toBeNull();
    expect(rewardBanner(null, 25)).toBeNull();
    expect(rewardBanner(undefined, 25)).toBeNull();
    expect(rewardBanner({ rewarded: 'yes' as never, xp: 25 }, 25)).toBeNull();
  });
  it('XP and badge: big "+25 XP", the badge line, the same toast words as before, and a spoken sentence', () => {
    const b = rewardBanner({ rewarded: true, xp: 25, badge: 'Overview Watcher' }, 10)!;
    expect(b.headline).toBe('+25 XP'); expect(b.detail).toBe('Overview Watcher badge unlocked');
    expect(b.toast).toBe('Quick overview watched: +25 XP and the Overview Watcher badge');
    expect(b.spoken).toBe('Quick overview watched. You earned 25 XP and the Overview Watcher badge.');
  });
  it('no badge configured: the XP still shows, with a plain second line', () => {
    const b = rewardBanner({ rewarded: true, xp: 25, badge: null }, 25)!;
    expect(b.headline).toBe('+25 XP'); expect(b.detail).toBe('Quick overview watched'); expect(b.toast).toBe('Quick overview watched: +25 XP');
  });
  it('uses the course reward when the server omits the amount, and never shows a negative or odd amount', () => {
    expect(rewardBanner({ rewarded: true, badge: 'Overview Watcher' }, 40)!.headline).toBe('+40 XP');
    expect(rewardBanner({ rewarded: true, xp: null }, 25)!.headline).toBe('+25 XP');
    expect(rewardBanner({ rewarded: true, xp: -5 }, 25)!.headline).toBe('+25 XP');
    expect(rewardBanner({ rewarded: true, xp: Number.NaN }, 25)!.headline).toBe('+25 XP');
    expect(rewardBanner({ rewarded: true, xp: 24.6 }, 25)!.headline).toBe('+25 XP');
  });
  it('a badge-only reward (0 XP) never says "+0 XP"', () => {
    const b = rewardBanner({ rewarded: true, xp: 0, badge: ' Overview Watcher ' }, 25)!;
    expect(b.headline).toBe('Quick overview watched'); expect(b.detail).toBe('Overview Watcher badge unlocked');
    expect(b.toast).toBe('Quick overview watched: Overview Watcher badge unlocked'); expect(b.spoken).toBe('Quick overview watched. You earned the Overview Watcher badge.');
    expect(JSON.stringify(b)).not.toContain('+0');
  });
  it('words people see or hear never use the old name', () => {
    for (const r of [{ rewarded: true, xp: 25, badge: 'Overview Watcher' }, { rewarded: true, xp: 0, badge: null }, { rewarded: true, xp: 25 }]) {
      const b = rewardBanner(r, 25)!; expect(JSON.stringify(b).toLowerCase()).not.toContain('explainer');
    }
  });
  it('the banner stays about four seconds', () => { expect(REWARD_BANNER_MS).toBe(4000); });
});

describe('header XP after a reward', () => {
  it('accepts a sane XP and level from the database', () => { expect(parseProfileStats({ xp: 2597, level: 4 })).toEqual({ xp: 2597, level: 4 }); });
  it('ignores anything else, so the header keeps what it already shows', () => {
    for (const bad of [null, undefined, 5, 'x', {}, { xp: 10 }, { level: 2 }, { xp: '10', level: 2 }, { xp: -1, level: 2 }, { xp: 10, level: 0 }, { xp: Number.NaN, level: 2 }, { xp: Infinity, level: 2 }]) expect(parseProfileStats(bad)).toBeNull();
  });
  it('uses a fixed event name the page and the header agree on', () => { expect(XP_CHANGED_EVENT).toBe('elevate:xp-changed'); });
});
