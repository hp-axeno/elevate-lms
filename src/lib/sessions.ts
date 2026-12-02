import { z } from 'zod';
import { EMAIL_RE } from '@/lib/users/validation';

// Pure rules for Live sessions. The UI, the API routes and the tests all use these; the SQL functions in migration 0009 enforce the same rules.
export type DeliveryMode = 'VIRTUAL' | 'CLASSROOM';
export const DELIVERY_MODES: { value: DeliveryMode; label: string }[] = [{ value: 'VIRTUAL', label: 'Virtual' }, { value: 'CLASSROOM', label: 'Classroom' }];
export const JOIN_OPENS_MINUTES = 15;
export const modeLabel = (m: DeliveryMode) => (m === 'VIRTUAL' ? 'Virtual' : 'Classroom');

const isHttpUrl = (v: string) => { try { const u = new URL(v); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; } };

export const SessionInput = z.object({
  title: z.string().trim().min(3, 'Give the session a title (at least 3 characters).').max(160, 'Title must be 160 characters or fewer.'),
  description: z.string().trim().max(2000, 'Description must be 2,000 characters or fewer.').nullish(),
  module_id: z.string().uuid().nullish(),
  starts_at: z.string().datetime({ offset: true, message: 'Choose a start date and time.' }),
  ends_at: z.string().datetime({ offset: true, message: 'Choose an end date and time.' }),
  capacity: z.coerce.number({ invalid_type_error: 'Enter the number of seats.' }).int('Capacity must be a whole number.').min(1, 'Capacity must be at least 1.').max(1000, 'Capacity can be at most 1,000.'),
  delivery_mode: z.enum(['VIRTUAL', 'CLASSROOM'], { errorMap: () => ({ message: 'Choose Virtual or Classroom.' }) }),
  location: z.string().trim().max(300, 'Location must be 300 characters or fewer.').nullish(),
  meeting_url: z.string().trim().max(2000, 'Meeting link is too long.').nullish(),
}).superRefine((v, ctx) => {
  const add = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
  const loc = v.location?.trim() ?? ''; const url = v.meeting_url?.trim() ?? '';
  if (v.starts_at && v.ends_at && new Date(v.ends_at) <= new Date(v.starts_at)) add('ends_at', 'End time must be after the start time.');
  if (v.delivery_mode === 'VIRTUAL') {
    if (!url) add('meeting_url', 'A meeting link is required for a virtual session.');
    else if (!isHttpUrl(url)) add('meeting_url', 'Enter a valid link that starts with https://');
    if (loc) add('location', 'A virtual session cannot have a location.');
  } else if (v.delivery_mode === 'CLASSROOM') {
    if (!loc) add('location', 'A location (venue or address) is required for a classroom session.');
    if (url) add('meeting_url', 'A classroom session cannot have a meeting link.');
  }
});
export type SessionInputT = z.infer<typeof SessionInput>;

/** Validate a session; on create also reject start times in the past. Returns field -> message. */
export function validateSession(input: unknown, opts: { requireFuture?: boolean; now?: Date } = {}): { ok: true; data: SessionInputT } | { ok: false; errors: Record<string, string> } {
  const p = SessionInput.safeParse(input);
  const errors: Record<string, string> = {};
  if (!p.success) for (const i of p.error.issues) { const k = String(i.path[0] ?? 'form'); if (!errors[k]) errors[k] = i.message; }
  if (p.success && opts.requireFuture && new Date(p.data.starts_at) <= (opts.now ?? new Date())) errors.starts_at = 'The session must start in the future.';
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data: (p as { data: SessionInputT }).data };
}

export const RegistrationInput = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name.').max(120, 'Name must be 120 characters or fewer.'),
  email: z.string().trim().toLowerCase().max(254).regex(EMAIL_RE, 'Enter a valid email address, like name@company.com.'),
  phone: z.string().trim().max(20, 'Phone number is too long.').optional().refine((v) => !v || /^[+0-9 ()-]{7,20}$/.test(v), 'Enter a valid phone number, like +91 98765 43210.'),
  notes: z.string().trim().max(1000, 'Keep notes under 1,000 characters.').optional(),
  accessibility: z.string().trim().max(1000, 'Keep this under 1,000 characters.').optional(),
});
export type RegistrationInputT = z.infer<typeof RegistrationInput>;
export function validateRegistration(input: unknown): { ok: true; data: RegistrationInputT } | { ok: false; errors: Record<string, string> } {
  const p = RegistrationInput.safeParse(input);
  if (p.success) return { ok: true, data: p.data };
  const errors: Record<string, string> = {}; for (const i of p.error.issues) { const k = String(i.path[0] ?? 'form'); if (!errors[k]) errors[k] = i.message; }
  return { ok: false, errors };
}

// ---------------------------------------------------------------- state
export type SessionLite = { starts_at: string; ends_at: string; status: 'scheduled' | 'cancelled'; delivery_mode: DeliveryMode; capacity: number };
export type MyStatus = 'registered' | 'waitlisted' | 'cancelled' | 'attended' | 'no_show' | undefined | null;

export const joinOpensAt = (s: Pick<SessionLite, 'starts_at'>) => new Date(new Date(s.starts_at).getTime() - JOIN_OPENS_MINUTES * 60_000);

export type JoinState = { kind: 'hidden' } | { kind: 'locked'; opensAt: Date } | { kind: 'open' };
/** Join is shown only for a VIRTUAL, non-cancelled session the user is registered for, from 15 min before start until the end. */
export function joinState(s: SessionLite, my: MyStatus, now: Date = new Date()): JoinState {
  if (s.delivery_mode !== 'VIRTUAL' || s.status === 'cancelled') return { kind: 'hidden' };
  if (my !== 'registered' && my !== 'attended') return { kind: 'hidden' };
  if (now >= new Date(s.ends_at)) return { kind: 'hidden' };
  const opens = joinOpensAt(s);
  return now < opens ? { kind: 'locked', opensAt: opens } : { kind: 'open' };
}

export type RegisterState = 'cancelled' | 'registered' | 'waitlisted' | 'attended' | 'ended' | 'full' | 'open';
/** What the card's primary action should be. Registration is blocked for cancelled and ended sessions; a registered user is never offered Register again. */
export function registerState(s: SessionLite, my: MyStatus, taken: number, now: Date = new Date()): RegisterState {
  if (s.status === 'cancelled') return 'cancelled';
  if (my === 'attended') return 'attended';
  if (my === 'registered') return 'registered';
  if (my === 'waitlisted') return 'waitlisted';
  if (now >= new Date(s.ends_at)) return 'ended';
  return taken >= s.capacity ? 'full' : 'open';
}
export const canRegister = (st: RegisterState) => st === 'open' || st === 'full';        // 'full' registers onto the wait-list
export const canCancelRegistration = (s: SessionLite, st: RegisterState, now: Date = new Date()) => (st === 'registered' || st === 'waitlisted') && now < new Date(s.starts_at);
export const seatsLabel = (taken: number, capacity: number) => `${Math.min(taken, capacity)}/${capacity}`;

export const fmtClock = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
