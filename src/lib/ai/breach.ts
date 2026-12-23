// The breach rule: counted per author over a rolling 30-day window.
// The first breach in the window is a warning to the author only; from the second one, admins are told as well.
// An author with no breach for 30 days starts fresh simply because their older breaches fall out of the window.

export const BREACH_WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

/** `prior` are the dates of this author's earlier breaches. Dates that cannot be read, or lie in the future, are ignored. */
export function decideBreach(prior: readonly (string | Date)[], now: Date = new Date(), windowDays: number = BREACH_WINDOW_DAYS): { countInWindow: number; notifyAdmins: boolean } {
  const end = now.getTime(); const start = end - windowDays * DAY_MS;
  const earlier = prior.filter((d) => { const t = new Date(d).getTime(); return Number.isFinite(t) && t > start && t <= end + 5 * 60_000; }).length;
  const countInWindow = earlier + 1;
  return { countInWindow, notifyAdmins: countInWindow >= 2 };
}

/** What the author is told. `what` is a short phrase like "personal data in your instructions". */
export function breachMessageForAuthor(count: number, what: string): string {
  return count <= 1
    ? `Warning: ${what}. Please follow your organisation's AI rules. If it happens again in the next ${BREACH_WINDOW_DAYS} days, your admins will be told.`
    : `${what}. This is ${ordinal(count)} time in ${BREACH_WINDOW_DAYS} days, so your admins have been told.`;
}

/** What admins are told. Names the author and the kind of breach, never the data itself. */
export function breachMessageForAdmins(authorName: string, count: number, what: string): string {
  return `${authorName} has broken the AI rules ${count} times in ${BREACH_WINDOW_DAYS} days. Latest: ${what}.`;
}

function ordinal(n: number): string { const s = ['th', 'st', 'nd', 'rd']; const v = n % 100; return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`; }
