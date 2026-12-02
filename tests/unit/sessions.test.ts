import { describe, expect, it } from 'vitest';
import { canCancelRegistration, canRegister, joinState, registerState, seatsLabel, validateRegistration, validateSession, type SessionLite } from '@/lib/sessions';

const T0 = new Date('2026-12-10T10:00:00Z');                   // session start
const at = (min: number) => new Date(T0.getTime() + min * 60_000);
const sess = (o: Partial<SessionLite> = {}): SessionLite => ({ starts_at: T0.toISOString(), ends_at: at(60).toISOString(), status: 'scheduled', delivery_mode: 'VIRTUAL', capacity: 2, ...o });
const NOW = new Date('2026-12-02T09:00:00Z');
const base = { title: 'Handover masterclass', description: '', starts_at: '2026-12-10T10:00:00.000Z', ends_at: '2026-12-10T11:00:00.000Z', capacity: 20 };

describe('schedule form: mode-dependent validation', () => {
  it('requires a session type', () => { const r = validateSession({ ...base }); expect(r.ok).toBe(false); if (!r.ok) expect(r.errors.delivery_mode).toBe('Choose Virtual or Classroom.'); });
  it('VIRTUAL needs a valid link and no location', () => {
    expect(validateSession({ ...base, delivery_mode: 'VIRTUAL' }, { now: NOW }).ok).toBe(false);
    const bad = validateSession({ ...base, delivery_mode: 'VIRTUAL', meeting_url: 'meeting 1' }); expect(bad.ok).toBe(false); if (!bad.ok) expect(bad.errors.meeting_url).toMatch(/https/);
    const both = validateSession({ ...base, delivery_mode: 'VIRTUAL', meeting_url: 'https://teams.microsoft.com/x', location: 'Room 1' }); expect(both.ok).toBe(false); if (!both.ok) expect(both.errors.location).toMatch(/cannot have a location/);
    expect(validateSession({ ...base, delivery_mode: 'VIRTUAL', meeting_url: 'https://teams.microsoft.com/x' }, { now: NOW }).ok).toBe(true);
  });
  it('CLASSROOM needs a location and no link', () => {
    const none = validateSession({ ...base, delivery_mode: 'CLASSROOM' }); expect(none.ok).toBe(false); if (!none.ok) expect(none.errors.location).toMatch(/required/);
    const both = validateSession({ ...base, delivery_mode: 'CLASSROOM', location: 'Showroom', meeting_url: 'https://x.com' }); expect(both.ok).toBe(false); if (!both.ok) expect(both.errors.meeting_url).toMatch(/cannot have a meeting link/);
    expect(validateSession({ ...base, delivery_mode: 'CLASSROOM', location: 'Delhi – Gurugram showroom' }, { now: NOW }).ok).toBe(true);
  });
  it('checks dates and capacity; create rejects the past', () => {
    const r = validateSession({ ...base, delivery_mode: 'CLASSROOM', location: 'x', ends_at: base.starts_at }); expect(r.ok).toBe(false); if (!r.ok) expect(r.errors.ends_at).toMatch(/after the start/);
    const c = validateSession({ ...base, delivery_mode: 'CLASSROOM', location: 'x', capacity: 0 }); expect(c.ok).toBe(false);
    const p = validateSession({ ...base, delivery_mode: 'CLASSROOM', location: 'x' }, { requireFuture: true, now: new Date('2026-12-11T00:00:00Z') }); expect(p.ok).toBe(false); if (!p.ok) expect(p.errors.starts_at).toMatch(/future/);
  });
});

describe('registration form', () => {
  it('needs name and a valid email; phone and notes are optional', () => {
    expect(validateRegistration({ full_name: '', email: '' }).ok).toBe(false);
    expect(validateRegistration({ full_name: 'Arjun Mehta', email: 'arjun@elevatelms.com' }).ok).toBe(true);
    const bad = validateRegistration({ full_name: 'Arjun Mehta', email: 'arjun@elevatelms.com', phone: 'abc' }); expect(bad.ok).toBe(false);
    const long = validateRegistration({ full_name: 'Arjun Mehta', email: 'a@b.co', notes: 'x'.repeat(1001) }); expect(long.ok).toBe(false);
  });
});

describe('Register opens the form and never grants Join', () => {
  it('an unregistered learner is offered Register, and Join is hidden', () => {
    expect(registerState(sess(), undefined, 0, NOW)).toBe('open'); expect(canRegister('open')).toBe(true);
    expect(joinState(sess(), undefined, at(-5)).kind).toBe('hidden');          // even inside the window
  });
  it('waitlisted users never see Join', () => { expect(joinState(sess(), 'waitlisted', at(-5)).kind).toBe('hidden'); });
});

describe('Join visibility by mode, registration status and time window', () => {
  it('virtual + registered: locked until 15 min before start, open until the end', () => {
    const j = joinState(sess(), 'registered', at(-60)); expect(j.kind).toBe('locked'); if (j.kind === 'locked') expect(j.opensAt.toISOString()).toBe(at(-15).toISOString());
    expect(joinState(sess(), 'registered', at(-16)).kind).toBe('locked');
    expect(joinState(sess(), 'registered', at(-15)).kind).toBe('open');
    expect(joinState(sess(), 'registered', at(30)).kind).toBe('open');
    expect(joinState(sess(), 'registered', at(60)).kind).toBe('hidden');
  });
  it('classroom sessions never show Join', () => { expect(joinState(sess({ delivery_mode: 'CLASSROOM' }), 'registered', at(0)).kind).toBe('hidden'); });
  it('cancelled sessions never show Join', () => { expect(joinState(sess({ status: 'cancelled' }), 'registered', at(0)).kind).toBe('hidden'); });
  it('cancelled registrations never show Join', () => { expect(joinState(sess(), 'cancelled', at(0)).kind).toBe('hidden'); });
});

describe('capacity and duplicate registrations', () => {
  it('full when taken >= capacity (offers the wait-list); seat label is capped', () => {
    expect(registerState(sess(), undefined, 1, NOW)).toBe('open'); expect(registerState(sess(), undefined, 2, NOW)).toBe('full');
    expect(canRegister('full')).toBe(true); expect(seatsLabel(1, 29)).toBe('1/29'); expect(seatsLabel(31, 29)).toBe('29/29');
  });
  it('a registered user is not offered Register again (duplicate)', () => {
    for (const my of ['registered', 'waitlisted', 'attended'] as const) expect(canRegister(registerState(sess(), my, 0, NOW))).toBe(false);
    expect(registerState(sess(), 'registered', 0, NOW)).toBe('registered');
  });
  it('after cancelling, a user can register again', () => { expect(registerState(sess(), 'cancelled', 0, NOW)).toBe('open'); });
  it('Cancel registration is offered only before the start', () => {
    expect(canCancelRegistration(sess(), 'registered', at(-30))).toBe(true); expect(canCancelRegistration(sess(), 'registered', at(5))).toBe(false); expect(canCancelRegistration(sess(), 'open', at(-30))).toBe(false);
  });
});

describe('cancelled and ended sessions', () => {
  it('cancelled: no Register, no Join, shows Cancelled even to registered users', () => {
    const c = sess({ status: 'cancelled' });
    expect(registerState(c, undefined, 0, NOW)).toBe('cancelled'); expect(registerState(c, 'registered', 0, NOW)).toBe('cancelled');
    expect(canRegister('cancelled')).toBe(false); expect(joinState(c, 'registered', at(-5)).kind).toBe('hidden');
  });
  it('ended: registration blocked', () => { expect(registerState(sess(), undefined, 0, at(61))).toBe('ended'); expect(canRegister('ended')).toBe(false); });
  it('a session that has started but not ended can still be registered for (matches the server rule)', () => { expect(registerState(sess(), undefined, 0, at(10))).toBe('open'); });
});
