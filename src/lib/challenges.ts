// Pure helpers for the Compete page so the list and the detail page agree on who a challenge belongs to.
export type ChallengeRow = {
  id: string; challenger_id: string; opponent_id: string; status: string;
  challenger_done_at?: string | null; opponent_done_at?: string | null; winner_id?: string | null;
};

/** The "Your challenges" list only shows duels the signed-in user takes part in.
 *  Admins with competitions.manage can *read* every challenge through RLS, but get_challenge() (which also
 *  returns the question set) is participant-only, so showing others' duels produced dead links. */
export const isParticipant = (c: Pick<ChallengeRow, 'challenger_id' | 'opponent_id'>, userId: string) =>
  c.challenger_id === userId || c.opponent_id === userId;

export function waitingOnMe(c: ChallengeRow, userId: string): boolean {
  if (!isParticipant(c, userId)) return false;
  const mineIsChallenger = c.challenger_id === userId;
  if (c.status === 'pending') return !mineIsChallenger;
  if (c.status === 'accepted') return mineIsChallenger ? !c.challenger_done_at : !c.opponent_done_at;
  return false;
}

export function challengeTitle(c: ChallengeRow, userId: string, nameOf: (id: string) => string): string {
  const mineIsChallenger = c.challenger_id === userId;
  const other = nameOf(mineIsChallenger ? c.opponent_id : c.challenger_id);
  return mineIsChallenger ? `You vs ${other}` : `${other} vs you`;
}

export type LookupOutcome = 'ok' | 'not_found' | 'not_participant';
/** Decide what the detail page should say when get_challenge returned nothing. `existsForViewer` = the row is
 *  visible to this user via RLS (true for admins reading someone else's duel). */
export function lookupOutcome(opts: { hasData: boolean; existsForViewer: boolean; row?: Pick<ChallengeRow, 'challenger_id' | 'opponent_id'> | null; userId: string }): LookupOutcome {
  if (opts.hasData) return 'ok';
  if (opts.existsForViewer && opts.row && !isParticipant(opts.row, opts.userId)) return 'not_participant';
  return 'not_found';
}
