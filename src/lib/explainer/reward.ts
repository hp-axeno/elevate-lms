// What to show when the quick overview pays out its reward, and how the header learns about it. Pure, so it is unit-tested; the browser code only calls these.

/** The browser event the course page fires after a reward; the app header listens and re-reads the person's XP and level. */
export const XP_CHANGED_EVENT = 'elevate:xp-changed';
/** How long the big "+25 XP" banner stays on screen. */
export const REWARD_BANNER_MS = 4000;

/** What the progress API returns. `rewarded` is true only the one time the server pays out. */
export type RewardResult = { rewarded?: boolean; xp?: number | null; badge?: string | null };
export type RewardBanner = { headline: string; detail: string | null; toast: string; spoken: string };

const cleanXp = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : fallback);

/** The words for the banner, the small toast and screen readers. Returns null unless the server really rewarded this save (so a normal progress save shows nothing). */
export function rewardBanner(r: RewardResult | null | undefined, fallbackXp: number): RewardBanner | null {
  if (!r || r.rewarded !== true) return null;
  const xp = cleanXp(r.xp, Math.max(0, Math.round(fallbackXp)));
  const badge = typeof r.badge === 'string' && r.badge.trim() ? r.badge.trim() : null;
  if (xp > 0) return {
    headline: `+${xp} XP`, detail: badge ? `${badge} badge unlocked` : 'Quick overview watched',
    toast: `Quick overview watched: +${xp} XP${badge ? ` and the ${badge} badge` : ''}`,
    spoken: `Quick overview watched. You earned ${xp} XP${badge ? ` and the ${badge} badge` : ''}.`,
  };
  return {
    headline: 'Quick overview watched', detail: badge ? `${badge} badge unlocked` : null,
    toast: badge ? `Quick overview watched: ${badge} badge unlocked` : 'Quick overview watched',
    spoken: `Quick overview watched.${badge ? ` You earned the ${badge} badge.` : ''}`,
  };
}

/** Reads the XP and level the database returns for the header; anything that is not a pair of sane whole numbers is ignored (the header then keeps what it shows). */
export function parseProfileStats(row: unknown): { xp: number; level: number } | null {
  if (!row || typeof row !== 'object') return null;
  const { xp, level } = row as { xp?: unknown; level?: unknown };
  if (typeof xp !== 'number' || typeof level !== 'number' || !Number.isFinite(xp) || !Number.isFinite(level) || xp < 0 || level < 1) return null;
  return { xp: Math.floor(xp), level: Math.floor(level) };
}
