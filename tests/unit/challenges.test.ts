import { describe, expect, it } from 'vitest';
import { challengeTitle, isParticipant, lookupOutcome, waitingOnMe, type ChallengeRow } from '@/lib/challenges';

const ME = 'u-me'; const AARAV = 'u-aarav'; const OTHER = 'u-other';
const row = (o: Partial<ChallengeRow>): ChallengeRow => ({ id: 'c1', challenger_id: AARAV, opponent_id: ME, status: 'pending', ...o });

describe('challenges: list and detail agree on who a duel belongs to', () => {
  it('only participants own a challenge', () => {
    expect(isParticipant(row({}), ME)).toBe(true);
    expect(isParticipant(row({ opponent_id: OTHER }), ME)).toBe(false);   // an admin can READ it via RLS, but cannot open it
  });
  it('"Your turn" only for the person it is waiting on', () => {
    expect(waitingOnMe(row({ status: 'pending' }), ME)).toBe(true);                                   // I was challenged
    expect(waitingOnMe(row({ challenger_id: ME, opponent_id: AARAV }), ME)).toBe(false);              // I sent it, they must accept
    expect(waitingOnMe(row({ status: 'accepted', challenger_id: ME, opponent_id: AARAV }), ME)).toBe(true);
    expect(waitingOnMe(row({ status: 'accepted', challenger_id: ME, opponent_id: AARAV, challenger_done_at: 'x' }), ME)).toBe(false);
    expect(waitingOnMe(row({ opponent_id: OTHER }), ME)).toBe(false);                                 // not my duel: never "Your turn" (the reported bug)
  });
  it('titles read correctly for each side', () => {
    const name = (id: string) => (id === AARAV ? 'Aarav Sharma' : 'Colleague');
    expect(challengeTitle(row({}), ME, name)).toBe('Aarav Sharma vs you');
    expect(challengeTitle(row({ challenger_id: ME, opponent_id: AARAV }), ME, name)).toBe('You vs Aarav Sharma');
  });
  it('explains a failed lookup instead of always saying "not found"', () => {
    expect(lookupOutcome({ hasData: true, existsForViewer: true, row: row({}), userId: ME })).toBe('ok');
    expect(lookupOutcome({ hasData: false, existsForViewer: true, row: row({ opponent_id: OTHER }), userId: ME })).toBe('not_participant');
    expect(lookupOutcome({ hasData: false, existsForViewer: false, row: null, userId: ME })).toBe('not_found');
  });
});
