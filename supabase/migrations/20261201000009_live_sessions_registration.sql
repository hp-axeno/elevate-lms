-- =====================================================================
-- Elevate LMS — 0009 Live sessions: delivery mode, real registration, join rules
--   * live_sessions.delivery_mode (VIRTUAL | CLASSROOM), status (scheduled | cancelled)
--   * meeting link moves to live_session_links (managers only) and is released only by get_session_join()
--   * registration form data on session_registrations; duplicate / capacity / cancelled / ended rules enforced in SQL
--   * session_seats view: correct seat counts for every learner (RLS hides other people's registrations)
-- =====================================================================

alter table public.live_sessions
  add column if not exists delivery_mode text,
  add column if not exists status text not null default 'scheduled',
  add column if not exists cancelled_at timestamptz;

alter table public.live_sessions drop constraint if exists live_sessions_status_chk;
alter table public.live_sessions add constraint live_sessions_status_chk check (status in ('scheduled','cancelled'));

-- Meeting links live apart from the session row: every org member can read live_sessions, only managers can read this table.
create table if not exists public.live_session_links (
  session_id  uuid primary key references public.live_sessions(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  meeting_url text not null check (meeting_url ~* '^https?://')
);
alter table public.live_session_links enable row level security;
drop policy if exists live_session_links_manage on public.live_session_links;
create policy live_session_links_manage on public.live_session_links for all to authenticated
  using (org_id = public.current_org_id() and public.has_perm('sessions.manage'))
  with check (org_id = public.current_org_id() and public.has_perm('sessions.manage'));

-- ---- backfill existing sessions: a meeting link => VIRTUAL, otherwise CLASSROOM
update public.live_sessions set delivery_mode = case when nullif(btrim(meeting_url), '') is not null then 'VIRTUAL' else 'CLASSROOM' end
 where delivery_mode is null;
insert into public.live_session_links (session_id, org_id, meeting_url)
  select id, org_id, btrim(meeting_url) from public.live_sessions where delivery_mode = 'VIRTUAL' and btrim(meeting_url) ~* '^https?://'
  on conflict (session_id) do nothing;
-- a session can hold a link or a venue, never both: keep any legacy venue / non-URL text in the description instead of losing it
update public.live_sessions set description = btrim(description || E'\n\nVenue: ' || location) where delivery_mode = 'VIRTUAL' and nullif(btrim(location), '') is not null;
update public.live_sessions set description = btrim(description || E'\n\nMeeting details: ' || btrim(meeting_url)) where delivery_mode = 'VIRTUAL' and nullif(btrim(meeting_url), '') is not null and btrim(meeting_url) !~* '^https?://';
update public.live_sessions set location = null where delivery_mode = 'VIRTUAL';
update public.live_sessions set location = 'To be confirmed' where delivery_mode = 'CLASSROOM' and (location is null or btrim(location) = '');

alter table public.live_sessions alter column delivery_mode set not null;
alter table public.live_sessions drop constraint if exists live_sessions_delivery_mode_chk;
alter table public.live_sessions add constraint live_sessions_delivery_mode_chk check (delivery_mode in ('VIRTUAL','CLASSROOM'));
alter table public.live_sessions drop constraint if exists live_sessions_mode_fields_chk;
alter table public.live_sessions add constraint live_sessions_mode_fields_chk check (
  (delivery_mode = 'CLASSROOM' and location is not null and btrim(location) <> '') or (delivery_mode = 'VIRTUAL' and location is null));
alter table public.live_sessions drop column if exists meeting_url;

-- ---- registration form data
alter table public.session_registrations
  add column if not exists full_name text, add column if not exists email text, add column if not exists phone text,
  add column if not exists notes text, add column if not exists accessibility_notes text,
  add column if not exists updated_at timestamptz not null default now();
alter table public.session_registrations drop constraint if exists session_registrations_text_len_chk;
alter table public.session_registrations add constraint session_registrations_text_len_chk check (
  char_length(coalesce(notes, '')) <= 1000 and char_length(coalesce(accessibility_notes, '')) <= 1000 and char_length(coalesce(full_name, '')) <= 120);

-- ---- seat counts that every learner can see (RLS on session_registrations only shows people in your hierarchy)
create or replace view public.session_seats as
  select r.session_id,
         count(*) filter (where r.status in ('registered','attended'))::int as taken,
         count(*) filter (where r.status = 'waitlisted')::int as waitlisted
    from public.session_registrations r
   where r.org_id = public.current_org_id()
   group by r.session_id;
revoke all on public.session_seats from public, anon;
grant select on public.session_seats to authenticated;

-- ---- register / cancel registration (replaces the 2-argument version)
drop function if exists public.register_session(uuid, boolean);
create or replace function public.register_session(
  p_session uuid, p_cancel boolean default false,
  p_full_name text default null, p_email text default null, p_phone text default null, p_notes text default null, p_accessibility text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  s live_sessions; v_taken int; v_status text; v_cur text; v_promote uuid;
  v_name text := nullif(btrim(p_full_name), ''); v_email text := nullif(lower(btrim(p_email)), ''); v_phone text := nullif(btrim(p_phone), '');
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into s from live_sessions where id = p_session and org_id = current_org_id() for update;   -- serialises registrations per session
  if s.id is null then raise exception 'Session not found'; end if;
  select status into v_cur from session_registrations where session_id = p_session and user_id = auth.uid();

  if p_cancel then
    if v_cur is null or v_cur not in ('registered','waitlisted') then raise exception 'You are not registered for this session'; end if;
    if s.starts_at <= now() then raise exception 'This session has already started'; end if;
    update session_registrations set status = 'cancelled', updated_at = now() where session_id = p_session and user_id = auth.uid();
    if v_cur = 'registered' and s.status = 'scheduled' then       -- a seat freed up: promote the first wait-listed learner
      select user_id into v_promote from session_registrations where session_id = p_session and status = 'waitlisted' order by created_at limit 1;
      if v_promote is not null then
        update session_registrations set status = 'registered', updated_at = now() where session_id = p_session and user_id = v_promote;
        perform notify(v_promote, 'session', 'A seat opened up', s.title || ' · you are now registered', '/sessions', '{in_app,email}');
      end if;
    end if;
    return 'cancelled';
  end if;

  if s.status = 'cancelled' then raise exception 'This session has been cancelled'; end if;
  if s.ends_at <= now() then raise exception 'This session has already ended'; end if;
  if v_cur in ('registered','waitlisted','attended') then raise exception 'You are already registered for this session'; end if;
  if v_name is null or char_length(v_name) < 2 then raise exception 'Enter your full name'; end if;
  if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Enter a valid email address'; end if;
  if v_phone is not null and v_phone !~ '^[+0-9 ()-]{7,20}$' then raise exception 'Enter a valid phone number'; end if;
  if char_length(coalesce(p_notes, '')) > 1000 or char_length(coalesce(p_accessibility, '')) > 1000 then raise exception 'Notes are limited to 1,000 characters'; end if;

  select count(*) into v_taken from session_registrations where session_id = p_session and status in ('registered','attended');
  v_status := case when v_taken >= s.capacity then 'waitlisted' else 'registered' end;
  insert into session_registrations (session_id, user_id, org_id, status, full_name, email, phone, notes, accessibility_notes)
    values (p_session, auth.uid(), s.org_id, v_status, v_name, v_email, v_phone, nullif(btrim(p_notes), ''), nullif(btrim(p_accessibility), ''))
  on conflict (session_id, user_id) do update set status = excluded.status, full_name = excluded.full_name, email = excluded.email, phone = excluded.phone,
    notes = excluded.notes, accessibility_notes = excluded.accessibility_notes, created_at = now(), updated_at = now();
  return v_status;
end $$;

-- ---- the only way a meeting link leaves the database
create or replace function public.get_session_join(p_session uuid) returns text
language plpgsql security definer set search_path = public as $$
declare s live_sessions; v_status text; v_url text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into s from live_sessions where id = p_session and org_id = current_org_id();
  if s.id is null then raise exception 'Session not found'; end if;
  if s.status = 'cancelled' then raise exception 'This session has been cancelled'; end if;
  if s.delivery_mode <> 'VIRTUAL' then raise exception 'This is a classroom session. There is no online link'; end if;
  select status into v_status from session_registrations where session_id = p_session and user_id = auth.uid();
  if v_status is null or v_status not in ('registered','attended') then raise exception 'Register for this session to join'; end if;
  if now() < s.starts_at - interval '15 minutes' then raise exception 'The link opens 15 minutes before the start'; end if;
  if now() >= s.ends_at then raise exception 'This session has ended'; end if;
  select meeting_url into v_url from live_session_links where session_id = p_session;
  if v_url is null then raise exception 'The organiser has not added a meeting link yet'; end if;
  return v_url;
end $$;

-- ---- managers cancel a session; registered and wait-listed people are told
create or replace function public.cancel_session(p_session uuid) returns int
language plpgsql security definer set search_path = public as $$
declare s live_sessions; r record; n int := 0;
begin
  if not has_perm('sessions.manage') then raise exception 'You do not have permission to cancel sessions'; end if;
  select * into s from live_sessions where id = p_session and org_id = current_org_id() for update;
  if s.id is null then raise exception 'Session not found'; end if;
  if s.status = 'cancelled' then raise exception 'This session is already cancelled'; end if;
  update live_sessions set status = 'cancelled', cancelled_at = now() where id = p_session;
  for r in select user_id from session_registrations where session_id = p_session and status in ('registered','waitlisted') loop
    perform notify(r.user_id, 'session', 'Session cancelled', s.title || ' has been cancelled', '/sessions', '{in_app,email}'); n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.register_session(uuid, boolean, text, text, text, text, text) from public, anon;
revoke all on function public.get_session_join(uuid) from public, anon;
revoke all on function public.cancel_session(uuid) from public, anon;
grant execute on function public.register_session(uuid, boolean, text, text, text, text, text), public.get_session_join(uuid), public.cancel_session(uuid) to authenticated;
