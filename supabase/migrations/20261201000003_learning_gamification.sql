-- =====================================================================
-- Elevate LMS — 0003 Learning engine: assignments, enrolments, SCORM-style
-- attempts, server-side quiz grading, gamification, notifications, reminders.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Gamification configuration (all editable from Admin > Gamification)
-- ---------------------------------------------------------------------
create table public.gamification_settings (
  org_id      uuid primary key references public.organizations(id) on delete cascade,
  points      jsonb not null default '{"module_complete":100,"quiz_pass":50,"perfect_score":50,"first_try_pass":25,"streak_day":10,"challenge_win":75,"challenge_play":15,"helpful_reply":15,"comment":2,"mandatory_on_time":40,"competition_win":150,"speed_bonus_max":30}'::jsonb,
  levels      jsonb not null default '[{"level":1,"title":"Rookie","xp":0},{"level":2,"title":"Explorer","xp":250},{"level":3,"title":"Specialist","xp":700},{"level":4,"title":"Expert","xp":1500},{"level":5,"title":"Master","xp":3000},{"level":6,"title":"Ambassador","xp":5500},{"level":7,"title":"Legend","xp":9000}]'::jsonb,
  normalize_by_size boolean not null default true,
  combo_enabled boolean not null default true,
  daily_xp_cap int not null default 2000,
  updated_at  timestamptz not null default now()
);

create table public.badges (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  key         text not null,
  name        text not null,
  description text not null default '',
  icon        text not null default 'award',     -- lucide icon name
  color       text not null default '#27455C',
  criteria    jsonb not null,                    -- {"type":"modules_completed","threshold":5}
  xp_reward   int not null default 0,
  is_active   boolean not null default true,
  unique (org_id, key)
);

create table public.user_badges (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  badge_id   uuid not null references public.badges(id) on delete cascade,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create table public.xp_ledger (
  id         bigserial primary key,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  points     int not null,
  reason     text not null,
  ref_type   text,
  ref_id     uuid,
  created_at timestamptz not null default now()
);
create index on public.xp_ledger (org_id, created_at);
create index on public.xp_ledger (user_id, created_at);

-- WYSIWYG-designed templates for quiz look & feel, celebrations, scene layouts.
create table public.gamification_templates (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  kind        text not null check (kind in ('quiz_player','celebration','scene_theme')),
  config      jsonb not null,
  is_default  boolean not null default false,
  version_no  int not null default 1,
  created_by  uuid references public.profiles(id),
  updated_at  timestamptz not null default now()
);
create unique index gamification_templates_default_uq on public.gamification_templates (org_id, kind) where is_default;
alter table public.modules add constraint modules_gtpl_fk foreign key (gamification_template_id) references public.gamification_templates(id) on delete set null;

-- ---------------------------------------------------------------------
-- Assignments, auto-enrolment rules, enrolments
-- ---------------------------------------------------------------------
create table public.assignments (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  item_type   text not null check (item_type in ('module','catalogue','path')),
  item_id     uuid not null,
  target_type text not null check (target_type in ('user','unit','role','org')),
  target_id   uuid,
  include_descendants boolean not null default true,
  is_mandatory boolean not null default false,
  due_at      timestamptz,
  reason      text,
  reminder_policy_id uuid,
  assigned_by uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.enrollment_rules (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  item_type   text not null check (item_type in ('module','catalogue','path')),
  item_id     uuid not null,
  criteria    jsonb not null default '{}'::jsonb,   -- same shape as audience
  is_mandatory boolean not null default false,
  due_in_days int,
  is_active   boolean not null default true,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.enrollments (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  item_type     text not null check (item_type in ('module','catalogue','path')),
  item_id       uuid not null,
  source        text not null default 'self' check (source in ('self','assignment','rule','default_path','competition')),
  assignment_id uuid references public.assignments(id) on delete set null,
  assigned_by   uuid references public.profiles(id),
  is_mandatory  boolean not null default false,
  due_at        timestamptz,
  status        text not null default 'enrolled' check (status in ('enrolled','in_progress','completed','withdrawn')),
  enrolled_at   timestamptz not null default now(),
  completed_at  timestamptz,
  unique (user_id, item_type, item_id)
);
create index on public.enrollments (org_id, is_mandatory, status);

-- ---------------------------------------------------------------------
-- SCORM-style tracking (cmi.* equivalents)
-- ---------------------------------------------------------------------
create table public.module_attempts (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.organizations(id) on delete cascade,
  user_id           uuid not null references public.profiles(id) on delete cascade,
  module_id         uuid not null references public.modules(id) on delete cascade,
  version_id        uuid not null references public.module_versions(id),
  attempt_no        int not null,
  completion_status text not null default 'incomplete' check (completion_status in ('not_attempted','incomplete','completed')),
  success_status    text not null default 'unknown' check (success_status in ('unknown','passed','failed')),
  score_raw         numeric,
  score_min         numeric default 0,
  score_max         numeric,
  score_scaled      numeric,
  total_time_sec    int not null default 0,
  location          text,
  suspend_data      text,
  quiz_started_at   timestamptz,
  started_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  completed_at      timestamptz,
  unique (user_id, module_id, attempt_no)
);
create index on public.module_attempts (org_id, module_id);
create index on public.module_attempts (user_id, updated_at desc);

create table public.quiz_responses (
  id          bigserial primary key,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  attempt_id  uuid not null references public.module_attempts(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  module_id   uuid not null references public.modules(id) on delete cascade,
  question_id text not null,
  topic       text,
  response    jsonb,
  is_correct  boolean not null,
  created_at  timestamptz not null default now()
);
create index on public.quiz_responses (module_id, question_id);

create table public.module_feedback (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  module_id  uuid not null references public.modules(id) on delete cascade,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  rating     int not null check (rating between 1 and 5),
  comment    text,
  created_at timestamptz not null default now(),
  primary key (user_id, module_id)
);

create table public.recommendation_feedback (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  module_id  uuid not null references public.modules(id) on delete cascade,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  action     text not null check (action in ('dismissed','helpful','taken')),
  created_at timestamptz not null default now(),
  primary key (user_id, module_id)
);

-- ---------------------------------------------------------------------
-- Notifications, preferences, push tokens, reminder policies
-- ---------------------------------------------------------------------
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  kind          text not null,
  title         text not null,
  body          text not null default '',
  link          text,
  channels      text[] not null default '{in_app}',
  is_mandatory  boolean not null default false,
  read_at       timestamptz,
  email_status  text check (email_status in ('pending','sent','failed','skipped')),
  push_status   text check (push_status in ('pending','sent','failed','skipped')),
  created_at    timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (email_status) where email_status = 'pending';
create index on public.notifications (push_status) where push_status = 'pending';

create table public.notification_prefs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind    text not null,
  in_app  boolean not null default true,
  email   boolean not null default true,
  push    boolean not null default true,
  primary key (user_id, kind)
);

create table public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  platform   text not null check (platform in ('android','web','ios')),
  created_at timestamptz not null default now()
);

create table public.reminder_policies (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  name       text not null,
  is_default boolean not null default false,
  -- offset_days relative to due date; audience learner|managers|managers_up; repeat_every_days for digests
  steps      jsonb not null default '[
    {"key":"d-7","offset_days":-7,"audience":"learner","channels":["in_app","email"]},
    {"key":"d-3","offset_days":-3,"audience":"learner","channels":["in_app","email","push"]},
    {"key":"d-1","offset_days":-1,"audience":"learner","channels":["in_app","email","push"]},
    {"key":"d0","offset_days":0,"audience":"learner","channels":["in_app","email","push"]},
    {"key":"d+1","offset_days":1,"audience":"learner","channels":["in_app","email","push"]},
    {"key":"esc1","offset_days":3,"audience":"managers","channels":["in_app","email"]},
    {"key":"esc2","offset_days":7,"audience":"managers_up","channels":["in_app","email"]},
    {"key":"digest","offset_days":14,"audience":"managers","channels":["email"],"repeat_every_days":7}
  ]'::jsonb,
  created_at timestamptz not null default now()
);
create unique index reminder_policies_default_uq on public.reminder_policies (org_id) where is_default;
alter table public.assignments add constraint assignments_policy_fk foreign key (reminder_policy_id) references public.reminder_policies(id) on delete set null;

create table public.reminder_log (
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  step_key      text not null,
  recipient_id  uuid not null references public.profiles(id) on delete cascade,
  cycle         int not null default 0,
  sent_at       timestamptz not null default now(),
  primary key (enrollment_id, step_key, recipient_id, cycle)
);

-- =====================================================================
-- Functions
-- =====================================================================

-- Insert a notification honouring preferences (mandatory ones cannot be muted).
create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text,
                                         p_channels text[] default '{in_app}', p_mandatory boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_pref notification_prefs; v_ch text[] := p_channels; v_org uuid;
begin
  select org_id into v_org from profiles where id = p_user and status = 'active';
  if v_org is null then return null; end if;
  if not p_mandatory then
    select * into v_pref from notification_prefs where user_id = p_user and kind = p_kind;
    if found then
      if not v_pref.email then v_ch := array_remove(v_ch, 'email'); end if;
      if not v_pref.push  then v_ch := array_remove(v_ch, 'push');  end if;
      if not v_pref.in_app then v_ch := array_remove(v_ch, 'in_app'); end if;
    end if;
  end if;
  if coalesce(array_length(v_ch,1),0) = 0 then return null; end if;
  insert into notifications (org_id, user_id, kind, title, body, link, channels, is_mandatory, email_status, push_status)
  values (v_org, p_user, p_kind, p_title, coalesce(p_body,''), p_link, v_ch, p_mandatory,
          case when 'email' = any(v_ch) then 'pending' end,
          case when 'push'  = any(v_ch) then 'pending' end)
  returning id into v_id;
  return v_id;
end $$;

-- Level from XP using the org's level table.
create or replace function public.level_for_xp(p_org uuid, p_xp int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(max((l->>'level')::int), 1)
    from gamification_settings gs, jsonb_array_elements(gs.levels) l
   where gs.org_id = p_org and (l->>'xp')::int <= p_xp
$$;

create or replace function public.points_for(p_org uuid, p_key text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (points->>p_key)::int from gamification_settings where org_id = p_org), 0)
$$;

-- Daily streak bookkeeping (call on any learning activity).
create or replace function public.touch_streak(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p profiles; v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into p from profiles where id = p_user for update;
  if p.last_active_on = v_today then return; end if;
  if p.last_active_on = v_today - 1 then
    update profiles set streak_days = streak_days + 1, best_streak = greatest(best_streak, streak_days + 1), last_active_on = v_today where id = p_user;
    perform award_xp(p_user, points_for(p.org_id,'streak_day'), 'Daily streak', 'streak', null);
  else
    update profiles set streak_days = 1, best_streak = greatest(best_streak, 1), last_active_on = v_today where id = p_user;
  end if;
end $$;

-- The only way XP changes. Respects a daily cap, recomputes level, notifies level-ups.
create or replace function public.award_xp(p_user uuid, p_points int, p_reason text, p_ref_type text, p_ref_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_cap int; v_today int; v_pts int := p_points; v_old int; v_new int; v_xp int; v_title text;
begin
  if coalesce(p_points,0) = 0 then return 0; end if;
  select org_id into v_org from profiles where id = p_user;
  select daily_xp_cap into v_cap from gamification_settings where org_id = v_org;
  select coalesce(sum(points),0) into v_today from xp_ledger where user_id = p_user and created_at >= date_trunc('day', now()) and points > 0;
  if v_pts > 0 and v_cap is not null then v_pts := least(v_pts, greatest(v_cap - v_today, 0)); end if;
  if v_pts = 0 then return 0; end if;
  insert into xp_ledger (org_id, user_id, points, reason, ref_type, ref_id) values (v_org, p_user, v_pts, p_reason, p_ref_type, p_ref_id);
  select level into v_old from profiles where id = p_user;
  update profiles set xp = greatest(xp + v_pts, 0) where id = p_user returning xp into v_xp;
  v_new := level_for_xp(v_org, v_xp);
  if v_new <> v_old then
    update profiles set level = v_new where id = p_user;
    if v_new > v_old then
      select l->>'title' into v_title from gamification_settings gs, jsonb_array_elements(gs.levels) l where gs.org_id = v_org and (l->>'level')::int = v_new;
      perform notify(p_user, 'level_up', 'Level up! You are now ' || coalesce(v_title, 'Level ' || v_new), 'Keep the momentum going.', '/me', '{in_app,push}');
    end if;
  end if;
  return v_pts;
end $$;

-- Badge evaluation against data-driven criteria.
create or replace function public.evaluate_badges(p_user uuid) returns setof text
language plpgsql security definer set search_path = public as $$
declare b badges; v_val int; v_org uuid;
begin
  select org_id into v_org from profiles where id = p_user;
  for b in select * from badges where org_id = v_org and is_active
           and id not in (select badge_id from user_badges where user_id = p_user) loop
    v_val := case b.criteria->>'type'
      when 'modules_completed' then (select count(distinct module_id) from module_attempts where user_id = p_user and success_status = 'passed')
      when 'perfect_scores'    then (select count(*) from module_attempts where user_id = p_user and score_scaled >= 1)
      when 'streak_days'       then (select best_streak from profiles where id = p_user)
      when 'xp'                then (select xp from profiles where id = p_user)
      when 'challenges_won'    then (select count(*) from challenges where winner_id = p_user)
      when 'mandatory_on_time' then (select count(*) from enrollments where user_id = p_user and is_mandatory and status = 'completed' and (due_at is null or completed_at <= due_at))
      when 'helpful_replies'   then (select coalesce(sum(helpful_count),0) from comments where author_id = p_user and status = 'visible')
      when 'catalogues_completed' then (select count(*) from enrollments where user_id = p_user and item_type = 'catalogue' and status = 'completed')
      when 'competitions_won'  then (select count(*) from competition_participants where user_id = p_user and rank = 1)
      else 0 end;
    if v_val >= coalesce((b.criteria->>'threshold')::int, 1) then
      insert into user_badges (user_id, badge_id, org_id) values (p_user, b.id, v_org) on conflict do nothing;
      perform notify(p_user, 'badge', 'Badge unlocked: ' || b.name, b.description, '/me', '{in_app,push}');
      if b.xp_reward > 0 then perform award_xp(p_user, b.xp_reward, 'Badge: ' || b.name, 'badge', b.id); end if;
      return next b.key;
    end if;
  end loop;
end $$;

-- Is a module passed by the user (any attempt, any version)?
create or replace function public.module_passed(p_user uuid, p_module uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from module_attempts where user_id = p_user and module_id = p_module and success_status = 'passed')
$$;

-- Cascade completion to catalogues, paths, and certifications.
create or replace function public.refresh_completions(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e enrollments; v_done boolean; c certifications; v_org uuid;
begin
  select org_id into v_org from profiles where id = p_user;
  -- modules
  update enrollments set status = 'completed', completed_at = coalesce(completed_at, now())
   where user_id = p_user and item_type = 'module' and status <> 'completed' and module_passed(p_user, item_id);
  -- catalogues
  for e in select * from enrollments where user_id = p_user and item_type = 'catalogue' and status <> 'completed' loop
    select coalesce(bool_and(module_passed(p_user, cm.module_id)), false) into v_done
      from catalogue_modules cm join modules m on m.id = cm.module_id and m.status = 'published' where cm.catalogue_id = e.item_id;
    if v_done then update enrollments set status='completed', completed_at=now() where id = e.id; end if;
  end loop;
  -- paths
  for e in select * from enrollments where user_id = p_user and item_type = 'path' and status <> 'completed' loop
    select coalesce(bool_and(module_passed(p_user, cm.module_id)), false) into v_done
      from path_catalogues pc join catalogue_modules cm on cm.catalogue_id = pc.catalogue_id
      join modules m on m.id = cm.module_id and m.status = 'published' where pc.path_id = e.item_id;
    if v_done then update enrollments set status='completed', completed_at=now() where id = e.id; end if;
  end loop;
  -- certifications
  for c in select * from certifications where org_id = v_org and is_active loop
    if exists (select 1 from user_certifications uc where uc.user_id = p_user and uc.certification_id = c.id
               and (uc.expires_at is null or uc.expires_at > now())) then continue; end if;
    if c.path_id is not null then
      select coalesce(bool_and(module_passed(p_user, cm.module_id)), false) into v_done
        from path_catalogues pc join catalogue_modules cm on cm.catalogue_id = pc.catalogue_id where pc.path_id = c.path_id;
    else
      select coalesce(bool_and(module_passed(p_user, cm.module_id)), false) into v_done
        from catalogue_modules cm where cm.catalogue_id = c.catalogue_id;
    end if;
    if v_done then
      insert into user_certifications (org_id, user_id, certification_id, expires_at)
      values (v_org, p_user, c.id, case when c.validity_months is null then null else now() + make_interval(months => c.validity_months) end);
      perform notify(p_user, 'certification', 'Certified: ' || c.name, 'Your certificate is ready to download.', '/me/certificates', '{in_app,email,push}');
    end if;
  end loop;
end $$;

-- Enrol a user (idempotent; upgrades to mandatory / earlier due date).
create or replace function public.enroll_user(p_user uuid, p_item_type text, p_item uuid, p_source text,
   p_assignment uuid default null, p_mandatory boolean default false, p_due timestamptz default null, p_by uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_org uuid; v_title text; v_new boolean;
begin
  select org_id into v_org from profiles where id = p_user and status = 'active';
  if v_org is null then return null; end if;
  insert into enrollments (org_id, user_id, item_type, item_id, source, assignment_id, assigned_by, is_mandatory, due_at)
  values (v_org, p_user, p_item_type, p_item, p_source, p_assignment, p_by, p_mandatory, p_due)
  on conflict (user_id, item_type, item_id) do update set
     is_mandatory = enrollments.is_mandatory or excluded.is_mandatory,
     due_at = case when enrollments.status = 'completed' then enrollments.due_at
                   else least(coalesce(enrollments.due_at, excluded.due_at), coalesce(excluded.due_at, enrollments.due_at)) end,
     assignment_id = coalesce(excluded.assignment_id, enrollments.assignment_id),
     assigned_by = coalesce(excluded.assigned_by, enrollments.assigned_by),
     source = case when enrollments.source = 'self' then excluded.source else enrollments.source end,
     status = case when enrollments.status = 'withdrawn' then 'enrolled' else enrollments.status end
  returning id, (xmax = 0) into v_id, v_new;
  if p_source in ('assignment','rule') and v_new then
    v_title := case p_item_type when 'module' then (select title from modules where id = p_item)
                                when 'catalogue' then (select title from catalogues where id = p_item)
                                else (select title from learning_paths where id = p_item) end;
    perform notify(p_user, 'assigned', case when p_mandatory then 'Mandatory: ' else 'New assignment: ' end || coalesce(v_title,'learning'),
                   case when p_due is not null then 'Due ' || to_char(p_due at time zone 'Asia/Kolkata', 'DD Mon YYYY') else 'Start whenever you are ready.' end,
                   content_url(p_item_type, p_item), '{in_app,email,push}', p_mandatory);
  end if;
  perform refresh_completions(p_user);
  return v_id;
end $$;

-- Expand an assignment to individual enrolments, never beyond the assigner's scope.
create or replace function public.materialize_assignment(p_assignment uuid) returns int
language plpgsql security definer set search_path = public as $$
declare a assignments; v_count int := 0; u uuid; v_admin boolean;
begin
  select * into a from assignments where id = p_assignment;
  if a.id is null then raise exception 'Assignment not found'; end if;
  v_admin := a.assigned_by is null or user_has_perm(a.assigned_by, 'users.manage');
  for u in
    select p.id from profiles p where p.org_id = a.org_id and p.status = 'active' and (
         (a.target_type = 'user' and p.id = a.target_id)
      or (a.target_type = 'org')
      or (a.target_type = 'role' and exists (select 1 from user_roles ur where ur.user_id = p.id and ur.role_id = a.target_id))
      or (a.target_type = 'unit' and exists (
            select 1 from unit_memberships m where m.user_id = p.id and m.valid_to is null and (
               m.unit_id = a.target_id or (a.include_descendants and m.unit_id in (select descendant_id from org_unit_closure where ancestor_id = a.target_id))))))
      and (v_admin or p.id in (select visible_user_ids_for(a.assigned_by)))
      and (v_admin or p.id <> a.assigned_by or a.target_type = 'user')
  loop
    perform enroll_user(u, a.item_type, a.item_id, 'assignment', a.id, a.is_mandatory, a.due_at, a.assigned_by);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create or replace function public.tg_assignment_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform materialize_assignment(new.id);
  return new;
end $$;
create trigger assignment_created after insert on public.assignments for each row execute function public.tg_assignment_created();

-- Auto-enrolment rules (learning plans) applied to one user.
create or replace function public.apply_enrollment_rules(p_user uuid) returns int
language plpgsql security definer set search_path = public as $$
declare r enrollment_rules; v_org uuid; v_n int := 0; rp roles;
begin
  select org_id into v_org from profiles where id = p_user and status = 'active';
  if v_org is null then return 0; end if;
  for r in select * from enrollment_rules where org_id = v_org and is_active loop
    if audience_matches(r.criteria, p_user) then
      perform enroll_user(p_user, r.item_type, r.item_id, 'rule', null, r.is_mandatory,
        case when r.due_in_days is null then null else now() + make_interval(days => r.due_in_days) end);
      v_n := v_n + 1;
    end if;
  end loop;
  -- default learning path of each role
  for rp in select rl.* from user_roles ur join roles rl on rl.id = ur.role_id where ur.user_id = p_user and rl.default_path_id is not null loop
    perform enroll_user(p_user, 'path', rp.default_path_id, 'default_path');
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function public.tg_apply_rules() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform apply_enrollment_rules(new.user_id); return new; end $$;
create trigger user_roles_apply_rules after insert on public.user_roles for each row execute function public.tg_apply_rules();
create trigger unit_memberships_apply_rules after insert on public.unit_memberships for each row execute function public.tg_apply_rules();

create or replace function public.tg_rule_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if new.is_active then
    for u in select id from profiles where org_id = new.org_id and status = 'active' loop
      if audience_matches(new.criteria, u) then
        perform enroll_user(u, new.item_type, new.item_id, 'rule', null, new.is_mandatory,
          case when new.due_in_days is null then null else now() + make_interval(days => new.due_in_days) end);
      end if;
    end loop;
  end if;
  return new;
end $$;
create trigger enrollment_rule_created after insert or update of is_active, criteria on public.enrollment_rules for each row execute function public.tg_rule_created();

-- Can the current user open this module as a learner?
create or replace function public.can_access_module(p_module uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from modules m where m.id = p_module and m.org_id = current_org_id() and (
      has_perm('content.create') or has_perm('content.approve')
      or (module_is_live(m) and (
           exists (select 1 from enrollments e where e.user_id = auth.uid() and e.item_type = 'module' and e.item_id = m.id)
        or exists (select 1 from catalogue_modules cm join catalogues c on c.id = cm.catalogue_id
                    where cm.module_id = m.id and c.status = 'published' and audience_matches(c.audience, auth.uid())))))
  )
$$;

-- Strip answer keys from a version's content.
create or replace function public.learner_safe_content(p_content jsonb) returns jsonb
language sql immutable as $$
  select jsonb_set(p_content, '{quiz,questions}', coalesce((
    select jsonb_agg(
      (q - 'correct' - 'explanation' - 'source_ref')
      || case when q->>'type' = 'match'
              then jsonb_build_object('right_options', (select jsonb_agg(x order by md5(x::text)) from jsonb_array_elements(q->'right_options') x))
              else '{}'::jsonb end
      || case when q->>'type' = 'ordering'
              then jsonb_build_object('options', (select jsonb_agg(x order by md5(x::text)) from jsonb_array_elements(q->'options') x))
              else '{}'::jsonb end)
    from jsonb_array_elements(p_content->'quiz'->'questions') q), '[]'::jsonb), true)
$$;

create or replace function public.get_learner_module(p_module uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m modules; v module_versions; a module_attempts; v_attempts int; v_prereq jsonb; v_tpl jsonb;
begin
  if not can_access_module(p_module) then raise exception 'You do not have access to this module' using errcode = '42501'; end if;
  select * into m from modules where id = p_module;
  select * into a from module_attempts where user_id = auth.uid() and module_id = p_module order by attempt_no desc limit 1;
  -- resume the version in progress, else the published one (CT-7), else draft for authors' preview
  select * into v from module_versions where id = coalesce(
      case when a.completion_status = 'incomplete' then a.version_id end, m.published_version_id, m.draft_version_id);
  select count(*) into v_attempts from module_attempts where user_id = auth.uid() and module_id = p_module and success_status <> 'unknown';
  select coalesce(jsonb_agg(jsonb_build_object('id', pm.id, 'title', pm.title)), '[]'::jsonb) into v_prereq
    from catalogue_modules cm join modules pm on pm.id = cm.prerequisite_module_id
   where cm.module_id = p_module and not module_passed(auth.uid(), pm.id);
  select config into v_tpl from gamification_templates where id = coalesce(m.gamification_template_id,
      (select id from gamification_templates where org_id = m.org_id and kind = 'quiz_player' and is_default));
  return jsonb_build_object(
    'module', to_jsonb(m) - 'rec_pinned' - 'rec_excluded',
    'version', jsonb_build_object('id', v.id, 'version_no', v.version_no, 'content', learner_safe_content(v.content)),
    'attempt', to_jsonb(a),
    'quiz_attempts_used', v_attempts,
    'passed', module_passed(auth.uid(), p_module),
    'answered', case when a.completion_status = 'incomplete' then coalesce((select jsonb_agg(question_id) from attempt_answers where attempt_id = a.id), '[]'::jsonb) else '[]'::jsonb end,
    'blocked_by', v_prereq,
    'template', v_tpl);
end $$;

create or replace function public.start_attempt(p_module uuid) returns public.module_attempts
language plpgsql security definer set search_path = public as $$
declare m modules; a module_attempts; v_no int; v_version uuid;
begin
  if not can_access_module(p_module) then raise exception 'You do not have access to this module' using errcode = '42501'; end if;
  select * into m from modules where id = p_module;
  select * into a from module_attempts where user_id = auth.uid() and module_id = p_module and completion_status = 'incomplete'
   order by attempt_no desc limit 1;
  if found then return a; end if;
  v_version := coalesce(m.published_version_id, m.draft_version_id);
  if v_version is null then raise exception 'Module has no content yet'; end if;
  select coalesce(max(attempt_no),0) + 1 into v_no from module_attempts where user_id = auth.uid() and module_id = p_module;
  insert into module_attempts (org_id, user_id, module_id, version_id, attempt_no, score_min)
    values (m.org_id, auth.uid(), p_module, v_version, v_no, 0) returning * into a;
  update enrollments set status = 'in_progress' where user_id = auth.uid() and item_type = 'module' and item_id = p_module and status = 'enrolled';
  perform touch_streak(auth.uid());
  return a;
end $$;

create or replace function public.save_progress(p_attempt uuid, p_location text, p_suspend_data text, p_time_delta_sec int)
returns void language plpgsql security definer set search_path = public as $$
begin
  update module_attempts set location = p_location, suspend_data = left(p_suspend_data, 64000),
         total_time_sec = total_time_sec + greatest(least(coalesce(p_time_delta_sec,0), 3600), 0), updated_at = now()
   where id = p_attempt and user_id = auth.uid() and completion_status = 'incomplete';
  if not found then raise exception 'Attempt not found or already finished'; end if;
end $$;

-- Grade one answer against the key. Supports mcq, true_false, image, scenario, identify, multi, match, ordering.
create or replace function public.grade_answer(q jsonb, r jsonb) returns boolean
language plpgsql immutable as $$
declare v_type text := coalesce(q->>'type','mcq');
begin
  if r is null or r = 'null'::jsonb then return false; end if;
  if v_type in ('multi') then
    return (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(q->'correct') x)
         = (select coalesce(array_agg(x order by x), '{}') from jsonb_array_elements_text(case when jsonb_typeof(r)='array' then r else '[]'::jsonb end) x);
  elsif v_type = 'match' then
    return jsonb_typeof(r) = 'object' and q->'correct' = r;
  elsif v_type = 'ordering' then
    return q->'correct' = r;
  else
    return (case when jsonb_typeof(r) = 'array' then r->>0 else r #>> '{}' end) = (q->'correct'->>0);
  end if;
end $$;

-- Per-question lock-in: enables instant feedback & combos without exposing the key in advance.
create table public.attempt_answers (
  attempt_id  uuid not null references public.module_attempts(id) on delete cascade,
  question_id text not null,
  response    jsonb,
  is_correct  boolean not null,
  answered_at timestamptz not null default clock_timestamp(),
  primary key (attempt_id, question_id)
);

create or replace function public.answer_question(p_attempt uuid, p_question text, p_response jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a module_attempts; q jsonb; v_ok boolean; v_prev attempt_answers; v_streak int := 0; r record;
begin
  select * into a from module_attempts where id = p_attempt and user_id = auth.uid();
  if a.id is null then raise exception 'Attempt not found'; end if;
  if a.success_status <> 'unknown' then raise exception 'This quiz attempt was already submitted'; end if;
  select x into q from module_versions v, jsonb_array_elements(v.content->'quiz'->'questions') x where v.id = a.version_id and x->>'id' = p_question;
  if q is null then raise exception 'Question not found'; end if;
  select * into v_prev from attempt_answers where attempt_id = p_attempt and question_id = p_question;
  if v_prev.attempt_id is not null then
    v_ok := v_prev.is_correct;   -- answers are final once locked in
  else
    v_ok := grade_answer(q, p_response);
    insert into attempt_answers (attempt_id, question_id, response, is_correct) values (p_attempt, p_question, p_response, v_ok);
    update module_attempts set quiz_started_at = coalesce(quiz_started_at, now()), updated_at = now() where id = p_attempt;
  end if;
  for r in select is_correct from attempt_answers where attempt_id = p_attempt order by answered_at desc loop
    exit when not r.is_correct; v_streak := v_streak + 1;
  end loop;
  return jsonb_build_object('correct', v_ok, 'answer', q->'correct', 'explanation', q->'explanation', 'source_ref', q->'source_ref', 'combo', v_streak, 'locked', v_prev.attempt_id is not null);
end $$;

-- Server-authoritative quiz submission: grades, records SCORM data, awards XP, cascades completion.
create or replace function public.submit_quiz(p_attempt uuid, p_answers jsonb, p_quiz_time_ms int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a module_attempts; m modules; v module_versions; q jsonb; v_raw numeric := 0; v_max numeric := 0;
        v_pct numeric; v_passed boolean; v_results jsonb := '[]'::jsonb; v_ok boolean; v_pts int; v_xp int := 0;
        v_used int; v_first boolean; v_badges text[]; v_speed int; v_limit int; v_correct int := 0; v_n int := 0; v_combo int := 0;
begin
  select * into a from module_attempts where id = p_attempt and user_id = auth.uid() for update;
  if a.id is null then raise exception 'Attempt not found'; end if;
  if a.success_status <> 'unknown' then raise exception 'This quiz attempt was already submitted'; end if;
  select * into m from modules where id = a.module_id;
  select * into v from module_versions where id = a.version_id;
  select count(*) into v_used from module_attempts where user_id = auth.uid() and module_id = m.id and success_status <> 'unknown' and id <> a.id;
  if m.max_attempts > 0 and v_used >= m.max_attempts then raise exception 'No quiz attempts left (limit %)', m.max_attempts; end if;
  v_first := v_used = 0;

  for q in select * from jsonb_array_elements(coalesce(v.content->'quiz'->'questions','[]'::jsonb)) loop
    v_n := v_n + 1;
    v_pts := coalesce((q->>'points')::int, 10);
    v_max := v_max + v_pts;
    select is_correct into v_ok from attempt_answers where attempt_id = a.id and question_id = q->>'id';
    if v_ok is null then v_ok := grade_answer(q, p_answers->(q->>'id')); end if;
    if v_ok then v_raw := v_raw + v_pts; v_correct := v_correct + 1; end if;
    insert into quiz_responses (org_id, attempt_id, user_id, module_id, question_id, topic, response, is_correct)
      values (a.org_id, a.id, a.user_id, a.module_id, q->>'id', coalesce(q->>'topic', m.topic),
              coalesce((select response from attempt_answers where attempt_id = a.id and question_id = q->>'id'), p_answers->(q->>'id')), v_ok);
    v_results := v_results || jsonb_build_object('id', q->>'id', 'correct', v_ok, 'answer', q->'correct',
                    'explanation', q->'explanation', 'source_ref', q->'source_ref');
  end loop;
  if v_max = 0 then v_pct := 100; else v_pct := round(v_raw * 100.0 / v_max, 2); end if;
  v_passed := v_pct >= m.pass_mark;

  update module_attempts set score_raw = v_raw, score_max = v_max, score_scaled = round(v_pct/100.0, 4),
         completion_status = 'completed',   -- SCORM: completed + passed/failed; a retry opens a fresh attempt
         success_status = case when v_passed then 'passed' else 'failed' end,
         quiz_started_at = coalesce(quiz_started_at, now()),
         completed_at = now(), updated_at = now()
   where id = a.id;

  if v_passed then
    if not exists (select 1 from module_attempts where user_id = a.user_id and module_id = m.id and success_status = 'passed' and id <> a.id) then
      v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'module_complete'), 'Completed: ' || m.title, 'module', m.id);
      v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'quiz_pass'), 'Quiz passed: ' || m.title, 'module', m.id);
      if v_first then v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'first_try_pass'), 'First-try pass', 'module', m.id); end if;
      if v_pct >= 100 then v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'perfect_score'), 'Perfect score', 'module', m.id); end if;
      -- combo bonus: longest run of consecutive correct answers (locked-in order), 5 XP per answer beyond the first
      select coalesce(max(run), 0) into v_combo from (
        select count(*) run from (select is_correct, row_number() over (order by answered_at) - row_number() over (partition by is_correct order by answered_at) grp
                                    from attempt_answers where attempt_id = a.id) z where is_correct group by grp) y;
      if v_combo > 1 and coalesce((select combo_enabled from gamification_settings where org_id = a.org_id), true) then
        v_xp := v_xp + award_xp(a.user_id, (v_combo - 1) * 5, 'Combo x' || v_combo, 'module', m.id);
      end if;
      v_limit := coalesce((v.content->'quiz'->>'time_limit_sec')::int, v_n * 30);
      if p_quiz_time_ms is not null and v_limit > 0 then
        v_speed := round(points_for(a.org_id,'speed_bonus_max') * greatest(0, 1 - (p_quiz_time_ms/1000.0) / v_limit) * (v_pct/100.0));
        v_xp := v_xp + award_xp(a.user_id, v_speed, 'Speed bonus', 'module', m.id);
      end if;
      v_xp := v_xp + course_completion_bonus(a.user_id, m.id);
      if exists (select 1 from enrollments where user_id = a.user_id and is_mandatory and item_type='module' and item_id = m.id and (due_at is null or due_at >= now())) then
        v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'mandatory_on_time'), 'Mandatory on time', 'module', m.id);
      end if;
    end if;
    perform refresh_completions(a.user_id);
    perform notify(a.user_id, 'quiz_result', 'Passed: ' || m.title, 'You scored ' || v_pct || '%.', content_url('module', m.id), '{in_app}');
  else
    perform notify(a.user_id, 'quiz_result', 'Not quite: ' || m.title,
      'You scored ' || v_pct || '%. Pass mark is ' || m.pass_mark || '%. A refresher and retry are waiting.', content_url('module', m.id), '{in_app}');
  end if;
  perform touch_streak(a.user_id);
  select array_agg(k) into v_badges from evaluate_badges(a.user_id) k;

  return jsonb_build_object('passed', v_passed, 'score', v_pct, 'raw', v_raw, 'max', v_max, 'correct', v_correct, 'total', v_n,
    'pass_mark', m.pass_mark, 'xp_earned', v_xp, 'new_badges', coalesce(to_jsonb(v_badges), '[]'::jsonb),
    'attempts_left', case when m.max_attempts = 0 then null else greatest(m.max_attempts - v_used - 1, 0) end,
    'results', v_results,
    'profile', (select jsonb_build_object('xp', xp, 'level', level, 'streak_days', streak_days) from profiles where id = a.user_id));
end $$;

-- ---------------------------------------------------------------------
-- Reminders & escalation (called by the Vercel cron with the service key)
-- ---------------------------------------------------------------------
create or replace function public.run_reminders(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare e record; s jsonb; v_today date := (p_now at time zone 'Asia/Kolkata')::date; v_due date; v_step date;
        v_n int := 0; v_cycle int; v_mgr uuid; v_title text; v_rec uuid; v_inserted int;
begin
  for e in
    select en.*, p.full_name, coalesce(rp.steps, dp.steps) as steps
      from enrollments en
      join profiles p on p.id = en.user_id and p.status = 'active'
      left join assignments a on a.id = en.assignment_id
      left join reminder_policies rp on rp.id = a.reminder_policy_id
      left join reminder_policies dp on dp.org_id = en.org_id and dp.is_default
     where en.is_mandatory and en.status <> 'completed' and en.status <> 'withdrawn' and en.due_at is not null
  loop
    if e.steps is null then continue; end if;
    v_due := (e.due_at at time zone 'Asia/Kolkata')::date;
    v_title := case e.item_type when 'module' then (select title from modules where id = e.item_id)
                                when 'catalogue' then (select title from catalogues where id = e.item_id)
                                else (select title from learning_paths where id = e.item_id) end;
    for s in select * from jsonb_array_elements(e.steps) loop
      v_step := v_due + (s->>'offset_days')::int;
      v_cycle := 0;
      if s ? 'repeat_every_days' and v_today >= v_step then
        if ((v_today - v_step) % (s->>'repeat_every_days')::int) <> 0 then continue; end if;
        v_cycle := (v_today - v_step) / (s->>'repeat_every_days')::int;
      elsif v_today <> v_step then continue;
      end if;
      if s->>'audience' = 'learner' then
        insert into reminder_log values (e.id, s->>'key', e.user_id, v_cycle) on conflict do nothing;
        get diagnostics v_inserted = row_count;
        if v_inserted > 0 then
          perform notify(e.user_id, 'mandatory_reminder',
            case when v_today < v_due then 'Due in ' || (v_due - v_today) || ' day(s): ' when v_today = v_due then 'Due today: ' else 'Overdue: ' end || coalesce(v_title,''),
            'Mandatory training. Due ' || to_char(v_due,'DD Mon YYYY') || '.', content_url(e.item_type, e.item_id),
            array(select jsonb_array_elements_text(s->'channels')), true);
          v_n := v_n + 1;
        end if;
      else
        for v_mgr in
          select manager_id from reporting_lines where employee_id = e.user_id and valid_to is null
          union
          select rl2.manager_id from reporting_lines rl1 join reporting_lines rl2 on rl2.employee_id = rl1.manager_id and rl2.valid_to is null
           where rl1.employee_id = e.user_id and rl1.valid_to is null and s->>'audience' = 'managers_up'
        loop
          insert into reminder_log values (e.id, s->>'key', v_mgr, v_cycle) on conflict do nothing;
          get diagnostics v_inserted = row_count;
          if v_inserted > 0 then
            perform notify(v_mgr, 'team_overdue', e.full_name || ' is overdue on mandatory training',
              coalesce(v_title,'') || ' was due ' || to_char(v_due,'DD Mon YYYY') || ' (' || (v_today - v_due) || ' days overdue).',
              '/team?filter=overdue', array(select jsonb_array_elements_text(s->'channels')), true);
            v_n := v_n + 1;
          end if;
        end loop;
      end if;
    end loop;
  end loop;
  return v_n;
end $$;
