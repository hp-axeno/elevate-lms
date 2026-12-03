'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, CheckCircle2, Clock, MapPin, Pencil, Plus, Users, Video, XCircle } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Modal, Spinner, toast, Select, useConfirm } from '@/components/ui';
import { cn, fmtDateTime } from '@/lib/utils';
import { DELIVERY_MODES, canCancelRegistration, canRegister, fmtClock, joinState, modeLabel, registerState, seatsLabel, validateRegistration, validateSession, type DeliveryMode, type MyStatus, type SessionLite } from '@/lib/sessions';

type Reg = { status: string; user_id: string; full_name?: string | null; email?: string | null; phone?: string | null; notes?: string | null; accessibility_notes?: string | null };
type S = SessionLite & { id: string; title: string; description: string; module_id: string | null; location: string | null; session_registrations: Reg[] };
type Profile = { full_name: string; email: string; phone: string };
const TZ_NOTE = 'India Standard Time (IST, UTC+5:30)';

function useNow(ms = 30_000) { const [n, setN] = useState(() => new Date()); useEffect(() => { const t = setInterval(() => setN(new Date()), ms); return () => clearInterval(t); }, [ms]); return n; }
const pad = (n: number) => String(n).padStart(2, '0');
const toLocalInput = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const toIso = (v: string) => { const d = new Date(v); return v && !isNaN(d.getTime()) ? d.toISOString() : ''; };
async function call(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Something went wrong. Please try again.'); return j;
}

export function SessionsClient({ sessions, mine, seats, links, canManage, modules, profile }: { sessions: S[]; mine: Record<string, string>; seats: Record<string, { taken: number; waitlisted: number }>; links: Record<string, string>; canManage: boolean; modules: { id: string; title: string }[]; profile: Profile }) {
  const router = useRouter(); const now = useNow(); const { confirm, node } = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<{ edit: S | null } | null>(null); const [roster, setRoster] = useState<S | null>(null); const [registering, setRegistering] = useState<S | null>(null);

  async function cancelReg(s: S) {
    if (!(await confirm(`Cancel your registration for “${s.title}”?`, true))) return;
    setBusy(s.id); try { await call(`/api/sessions/${s.id}/register`, 'DELETE'); toast.success('Registration cancelled'); router.refresh(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }
  async function join(s: S) {
    setBusy(s.id); try { const j = await call(`/api/sessions/${s.id}/join`, 'POST'); window.open(j.url, '_blank', 'noopener,noreferrer'); } catch (e) { toast.error((e as Error).message); router.refresh(); } finally { setBusy(null); }
  }
  async function cancelSession(s: S) {
    if (!(await confirm(`Cancel “${s.title}”? Everyone registered or on the wait-list will be notified.`, true))) return;
    setBusy(s.id); try { await call(`/api/sessions/${s.id}`, 'PATCH', { action: 'cancel' }); toast.success('Session cancelled'); router.refresh(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }
  async function mark(session: string, user: string, status: 'attended' | 'no_show') {
    const { error } = await supabaseBrowser().from('session_registrations').update({ status }).eq('session_id', session).eq('user_id', user);
    if (error) toast.error(error.message); else router.refresh();
  }

  return (
    <div className="space-y-4">
      {node}
      {canManage && <button className="btn-primary" onClick={() => setSchedule({ edit: null })}><Plus className="h-4 w-4" />Schedule session</button>}
      <div className="grid md:grid-cols-2 gap-3">
        {sessions.map((s) => {
          const taken = seats[s.id]?.taken ?? 0; const my = mine[s.id] as MyStatus; const st = registerState(s, my, taken, now); const js = joinState(s, my, now);
          const isVirtual = s.delivery_mode === 'VIRTUAL'; const full = taken >= s.capacity;
          return (
            <div key={s.id} className={cn('card p-5 flex flex-col gap-3 animate-rise', st === 'cancelled' && 'opacity-80')}>
              <div className="flex justify-between gap-2 items-start">
                <p className="font-medium min-w-0 break-words">{s.title}</p>
                <div className="flex flex-wrap gap-1 justify-end shrink-0">
                  <span className="chip border border-accent/40 text-accent" data-testid="mode-badge">{isVirtual ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}{modeLabel(s.delivery_mode)}</span>
                  {st === 'cancelled' ? <span className="chip border border-danger/40 text-danger">Cancelled</span>
                    : st === 'registered' || st === 'attended' ? <span className="chip border border-success/40 text-success">{st === 'attended' ? 'Attended' : 'Registered'}</span>
                    : st === 'waitlisted' ? <span className="chip border border-warning/50 text-warning">Wait-listed</span>
                    : st === 'ended' ? <span className="chip border border-line text-muted">Ended</span>
                    : st === 'full' ? <span className="chip border border-warning/50 text-warning">Full</span> : null}
                </div>
              </div>
              {s.description && <p className="text-sm text-muted whitespace-pre-line">{s.description}</p>}
              <div className="text-sm space-y-1">
                <p className="flex items-start gap-2"><CalendarDays className="h-4 w-4 text-muted mt-0.5 shrink-0" /><span>{fmtDateTime(s.starts_at)} – {fmtClock(new Date(s.ends_at))} <span className="text-muted">IST</span></span></p>
                {!isVirtual && s.location && <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-muted mt-0.5 shrink-0" /><span>{s.location}</span></p>}
                {canManage && isVirtual && links[s.id] && <p className="flex items-center gap-2 min-w-0"><Video className="h-4 w-4 text-muted shrink-0" /><a className="text-accent underline underline-offset-2 truncate" href={links[s.id]} target="_blank" rel="noreferrer">{links[s.id]}</a></p>}
                <p className="flex items-center gap-2"><Users className="h-4 w-4 text-muted" />{seatsLabel(taken, s.capacity)} seats{(seats[s.id]?.waitlisted ?? 0) > 0 && <span className="text-muted">· {seats[s.id]!.waitlisted} on wait-list</span>}</p>
                {(st === 'registered' || st === 'attended') && !isVirtual && s.status !== 'cancelled' && <p className="flex items-start gap-2 text-success"><CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />You are registered. See you at the venue above.</p>}
                {st === 'registered' && isVirtual && js.kind === 'locked' && <p className="flex items-start gap-2 text-muted"><Clock className="h-4 w-4 mt-0.5 shrink-0" />The meeting link is shared when the join window opens.</p>}
              </div>
              <div className="flex flex-wrap gap-2 mt-auto pt-2">
                {canRegister(st) && <button className="btn-primary btn-sm" onClick={() => setRegistering(s)}>{full ? 'Join wait-list' : 'Register'}</button>}
                {js.kind === 'open' && <button className="btn-accent btn-sm" disabled={busy === s.id} onClick={() => join(s)}>{busy === s.id && <Spinner />}Join</button>}
                {js.kind === 'locked' && <button className="btn-outline btn-sm" disabled aria-disabled title="The link opens 15 minutes before the start">Join opens at {fmtClock(js.opensAt)}</button>}
                {canCancelRegistration(s, st, now) && <button className="btn-outline btn-sm" disabled={busy === s.id} onClick={() => cancelReg(s)}>Cancel registration</button>}
                {canManage && <button className="btn-ghost btn-sm" onClick={() => setRoster(s)}>Roster &amp; attendance</button>}
                {canManage && st !== 'cancelled' && st !== 'ended' && <button className="btn-ghost btn-sm" onClick={() => setSchedule({ edit: s })} aria-label={`Edit ${s.title}`}><Pencil className="h-3.5 w-3.5" />Edit</button>}
                {canManage && st !== 'cancelled' && st !== 'ended' && <button className="btn-ghost btn-sm text-danger" disabled={busy === s.id} onClick={() => cancelSession(s)}><XCircle className="h-3.5 w-3.5" />Cancel session</button>}
              </div>
            </div>
          );
        })}
      </div>
      <ScheduleDialog open={!!schedule} edit={schedule?.edit ?? null} link={schedule?.edit ? links[schedule.edit.id] ?? '' : ''} modules={modules} onClose={() => setSchedule(null)} onDone={() => { setSchedule(null); router.refresh(); }} />
      <RegisterDialog session={registering} profile={profile} taken={registering ? seats[registering.id]?.taken ?? 0 : 0} onClose={() => setRegistering(null)} onDone={() => router.refresh()} />
      <Modal open={!!roster} onClose={() => setRoster(null)} title={roster?.title ?? ''} size="lg"><Roster session={roster} onMark={mark} /></Modal>
    </div>
  );
}

// ------------------------------------------------------------------ Schedule / edit (managers)
type Form = { title: string; description: string; module_id: string; starts_at: string; ends_at: string; capacity: string; mode: DeliveryMode | ''; location: string; meeting_url: string };
const BLANK: Form = { title: '', description: '', module_id: '', starts_at: '', ends_at: '', capacity: '', mode: '', location: '', meeting_url: '' };
function ScheduleDialog({ open, edit, link, modules, onClose, onDone }: { open: boolean; edit: S | null; link: string; modules: { id: string; title: string }[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<Form>(BLANK); const [submitted, setSubmitted] = useState(false); const [busy, setBusy] = useState(false);
  // Every open starts from scratch (or from the session being edited): nothing is carried over from the last session.
  useEffect(() => {
    if (!open) return; setSubmitted(false); setBusy(false);
    setF(edit ? { title: edit.title, description: edit.description ?? '', module_id: edit.module_id ?? '', starts_at: toLocalInput(edit.starts_at), ends_at: toLocalInput(edit.ends_at), capacity: String(edit.capacity), mode: edit.delivery_mode, location: edit.location ?? '', meeting_url: link } : BLANK);
  }, [open, edit, link]);
  const payload = { title: f.title, description: f.description, module_id: f.module_id || null, starts_at: toIso(f.starts_at), ends_at: toIso(f.ends_at), capacity: f.capacity,
    delivery_mode: f.mode || undefined, location: f.mode === 'CLASSROOM' ? f.location : null, meeting_url: f.mode === 'VIRTUAL' ? f.meeting_url : null };
  const v = validateSession(payload, { requireFuture: !edit }); const errors = v.ok ? {} : v.errors; const e = (k: string) => (submitted ? errors[k] : undefined);
  const pickMode = (m: DeliveryMode) => setF((x) => ({ ...x, mode: m, location: m === 'VIRTUAL' ? '' : x.location, meeting_url: m === 'CLASSROOM' ? '' : x.meeting_url }));   // switching clears the other field
  async function submit(ev?: React.FormEvent) {
    ev?.preventDefault(); if (busy) return; setSubmitted(true); if (!v.ok) { const k = Object.keys(errors)[0]; document.getElementById(`ss-${k}`)?.focus(); return; }
    setBusy(true);
    try { await call(edit ? `/api/sessions/${edit.id}` : '/api/sessions', edit ? 'PATCH' : 'POST', v.data); toast.success(edit ? 'Session updated' : 'Session scheduled'); onDone(); }
    catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }
  const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
  return (
    <Modal open={open} onClose={onClose} title={edit ? 'Edit session' : 'Schedule a session'}
      footer={<><p className="text-xs text-muted mr-auto self-center"><span className="text-danger">*</span> Required</p><button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
        <button type="submit" form="session-form" className="btn-primary" disabled={busy}>{busy && <Spinner />}{edit ? 'Save changes' : 'Schedule'}</button></>}>
      <form id="session-form" noValidate onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <span className="label" id="ss-mode-l">Session type <span className="text-danger" aria-hidden>*</span><span className="sr-only"> (required)</span></span>
          <div role="radiogroup" aria-labelledby="ss-mode-l" aria-invalid={!!e('delivery_mode')} id="ss-delivery_mode" className="grid grid-cols-2 gap-2">
            {DELIVERY_MODES.map((m) => (
              <button key={m.value} type="button" role="radio" aria-checked={f.mode === m.value} onClick={() => pickMode(m.value)}
                className={cn('btn h-11 border', f.mode === m.value ? 'bg-primary text-primary-fg border-primary' : 'border-ink/20 hover:bg-ink/5')}>
                {m.value === 'VIRTUAL' ? <Video className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}{m.label}</button>))}
          </div>
          {e('delivery_mode') && <p role="alert" className="text-xs text-danger mt-1">{e('delivery_mode')}</p>}
        </div>
        <Field label="Title" required error={e('title')} className="sm:col-span-2"><input id="ss-title" className="input" value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} aria-invalid={!!e('title')} required aria-required /></Field>
        <Field label="Description" error={e('description')} className="sm:col-span-2"><textarea id="ss-description" className="input" rows={3} value={f.description} onChange={(x) => setF({ ...f, description: x.target.value })} /></Field>
        <Field label="Linked module"><Select value={f.module_id} onChange={(x) => setF({ ...f, module_id: x.target.value })}><option value="">None</option>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select></Field>
        <Field label="Capacity" required error={e('capacity')}><input id="ss-capacity" type="number" min={1} inputMode="numeric" className="input" placeholder="e.g. 30" value={f.capacity} onChange={(x) => setF({ ...f, capacity: x.target.value })} aria-invalid={!!e('capacity')} required aria-required /></Field>
        <Field label="Starts" required error={e('starts_at')} hint={tz ? `Your time zone: ${tz}` : undefined}><input id="ss-starts_at" type="datetime-local" className="input" value={f.starts_at} onChange={(x) => setF({ ...f, starts_at: x.target.value })} aria-invalid={!!e('starts_at')} required aria-required /></Field>
        <Field label="Ends" required error={e('ends_at')}><input id="ss-ends_at" type="datetime-local" className="input" value={f.ends_at} onChange={(x) => setF({ ...f, ends_at: x.target.value })} aria-invalid={!!e('ends_at')} required aria-required /></Field>
        {f.mode === 'VIRTUAL' && <Field label="Meeting link" required error={e('meeting_url')} className="sm:col-span-2" hint="Only people registered for the session can get this link, from 15 minutes before the start."><input id="ss-meeting_url" type="url" inputMode="url" className="input" value={f.meeting_url} placeholder="https://…" onChange={(x) => setF({ ...f, meeting_url: x.target.value })} aria-invalid={!!e('meeting_url')} required aria-required /></Field>}
        {f.mode === 'CLASSROOM' && <Field label="Location" required error={e('location')} className="sm:col-span-2" hint="Venue or address."><input id="ss-location" className="input" value={f.location} placeholder="e.g. Delhi – Gurugram showroom, Training room 2" onChange={(x) => setF({ ...f, location: x.target.value })} aria-invalid={!!e('location')} required aria-required /></Field>}
        {!f.mode && <p className="sm:col-span-2 text-sm text-muted">Choose Virtual or Classroom to continue. Virtual sessions need a meeting link; classroom sessions need a location.</p>}
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ Registration form (learners)
function RegisterDialog({ session, profile, taken, onClose, onDone }: { session: S | null; profile: Profile; taken: number; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ full_name: '', email: '', phone: '', notes: '', accessibility: '' }); const [submitted, setSubmitted] = useState(false); const [busy, setBusy] = useState(false); const [done, setDone] = useState<string | null>(null);
  useEffect(() => { if (session) { setF({ full_name: profile.full_name, email: profile.email, phone: profile.phone, notes: '', accessibility: '' }); setSubmitted(false); setBusy(false); setDone(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, profile.full_name, profile.email, profile.phone]);   // primitives only: a router.refresh() must not wipe the success panel
  if (!session) return null;
  const v = validateRegistration(f); const errors = v.ok ? {} : v.errors; const e = (k: string) => (submitted ? errors[k] : undefined);
  const isVirtual = session.delivery_mode === 'VIRTUAL'; const full = taken >= session.capacity;
  async function submit(ev?: React.FormEvent) {
    ev?.preventDefault(); if (busy || !session) return; setSubmitted(true); if (!v.ok) { document.getElementById(`rg-${Object.keys(errors)[0]}`)?.focus(); return; }
    setBusy(true);
    try { const j = await call(`/api/sessions/${session.id}/register`, 'POST', v.data); setDone(j.status); onDone(); }
    catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }
  const when = `${fmtDateTime(session.starts_at)} – ${fmtClock(new Date(session.ends_at))}`;
  return (
    <Modal open onClose={onClose} title={done ? 'Registration complete' : full ? 'Join the wait-list' : 'Register for this session'} size="md"
      footer={done ? <button className="btn-primary" onClick={onClose}>Done</button> : <><button type="button" className="btn-outline" onClick={onClose}>Cancel</button><button type="submit" form="register-form" className="btn-primary" disabled={busy}>{busy && <Spinner />}{full ? 'Join wait-list' : 'Submit registration'}</button></>}>
      {done ? (
        <div className="text-center py-4 space-y-2" role="status">
          <CheckCircle2 className="h-10 w-10 text-success mx-auto" aria-hidden />
          <p className="font-medium">{done === 'waitlisted' ? 'You are on the wait-list' : 'You are registered'}</p>
          <p className="text-sm text-muted">{done === 'waitlisted' ? 'The session is full. We will notify you if a seat opens up.' : isVirtual ? `The Join button appears on the sessions page from ${fmtClock(new Date(new Date(session.starts_at).getTime() - 15 * 60_000))} IST, 15 minutes before the start.` : `See you at ${session.location} on ${when} IST.`}</p>
        </div>
      ) : (
        <form id="register-form" noValidate onSubmit={submit} className="space-y-3">
          <div className="rounded-brand border border-line bg-surface-alt/40 p-3 text-sm space-y-1">
            <p className="font-medium">{session.title}</p>
            <p className="flex items-start gap-2"><CalendarDays className="h-4 w-4 text-muted mt-0.5 shrink-0" />{when}</p>
            <p className="text-xs text-muted">Times are in {TZ_NOTE}.</p>
            {isVirtual ? <p className="flex items-start gap-2"><Video className="h-4 w-4 text-muted mt-0.5 shrink-0" />Virtual. The meeting link will be available after you register, from 15 minutes before the start.</p>
              : <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-muted mt-0.5 shrink-0" />{session.location}</p>}
            {full && <p className="text-warning">This session is full. You will be added to the wait-list.</p>}
          </div>
          <Field label="Full name" required error={e('full_name')}><input id="rg-full_name" className="input" autoComplete="name" value={f.full_name} onChange={(x) => setF({ ...f, full_name: x.target.value })} aria-invalid={!!e('full_name')} required aria-required /></Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Email" required error={e('email')}><input id="rg-email" type="email" inputMode="email" autoComplete="email" className="input" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} aria-invalid={!!e('email')} required aria-required /></Field>
            <Field label="Phone" error={e('phone')}><input id="rg-phone" type="tel" inputMode="tel" autoComplete="tel" className="input" value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} aria-invalid={!!e('phone')} /></Field>
          </div>
          <Field label="Notes or questions for the instructor (optional)" error={e('notes')}><textarea id="rg-notes" className="input" rows={3} value={f.notes} onChange={(x) => setF({ ...f, notes: x.target.value })} /></Field>
          {!isVirtual && <Field label="Accessibility or dietary requirements (optional)" error={e('accessibility')}><textarea id="rg-accessibility" className="input" rows={2} value={f.accessibility} onChange={(x) => setF({ ...f, accessibility: x.target.value })} /></Field>}
        </form>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ Roster (managers)
function Roster({ session, onMark }: { session: S | null; onMark: (s: string, u: string, st: 'attended' | 'no_show') => void }) {
  const [names, setNames] = useState<Record<string, string>>({});
  const ids = session?.session_registrations.map((r) => r.user_id) ?? [];
  useEffect(() => {
    if (!ids.length) return; let live = true;
    supabaseBrowser().from('people_directory').select('id,full_name').in('id', ids).then(({ data }) => { if (live) setNames(Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name]))); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id]);
  if (!session) return null;
  const active = session.session_registrations.filter((r) => r.status !== 'cancelled');
  return active.length === 0 ? <p className="text-sm text-muted">No registrations yet.</p> : (
    <div className="overflow-x-auto"><table className="tbl min-w-[560px]"><thead><tr><th>Name</th><th>Contact</th><th>Status</th><th>Notes</th><th /></tr></thead><tbody>{active.map((r) => (
      <tr key={r.user_id}><td className="font-medium">{r.full_name ?? names[r.user_id] ?? '…'}</td>
        <td className="text-xs text-muted">{r.email}{r.phone ? <><br />{r.phone}</> : null}</td>
        <td><span className="chip border border-line capitalize">{r.status.replace('_', ' ')}</span></td>
        <td className="text-xs max-w-[220px]">{r.notes && <p>{r.notes}</p>}{r.accessibility_notes && <p className="text-warning">Access / dietary: {r.accessibility_notes}</p>}</td>
        <td className="text-right whitespace-nowrap"><button className="btn-ghost btn-sm" onClick={() => onMark(session.id, r.user_id, 'attended')}>Attended</button><button className="btn-ghost btn-sm" onClick={() => onMark(session.id, r.user_id, 'no_show')}>No-show</button></td></tr>))}</tbody></table></div>
  );
}
