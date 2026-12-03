-- =====================================================================
-- Elevate LMS — 0011 Animated explainers (SCORM content objects that play at the top of a course page)
--   * module_explainers: the scene definition per course, written by authors
--   * explainer_progress: one row per learner per course; written ONLY through explainer_save() (progress is computed in SQL from the watched flags)
--   * watching 90% awards XP and a badge once; it never completes the course (the quiz pass mark does)
-- =====================================================================
create table if not exists public.module_explainers (
  module_id   uuid primary key references public.modules(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  definition  jsonb not null,
  seconds     int  not null check (seconds between 30 and 3600),     -- total whole seconds of the explainer = number of watched-flags
  reward_xp   int  not null default 25 check (reward_xp between 0 and 1000),
  badge_key   text default 'explainer_watcher',
  enabled     boolean not null default true,
  updated_at  timestamptz not null default now()
);
create table if not exists public.explainer_progress (
  module_id    uuid not null references public.modules(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  org_id       uuid not null references public.organizations(id) on delete cascade,
  flags        text not null default '' check (flags ~ '^[01]*$' and char_length(flags) <= 3600),   -- one 0/1 per second
  location     text not null default '' check (char_length(location) <= 60),
  progress     numeric not null default 0 check (progress between 0 and 1),
  total_time_sec int not null default 0,
  completed_at timestamptz,
  rewarded_at  timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (module_id, user_id)
);
alter table public.module_explainers enable row level security;
alter table public.explainer_progress enable row level security;

drop policy if exists module_explainers_read on public.module_explainers;
create policy module_explainers_read on public.module_explainers for select to authenticated using (org_id = public.current_org_id());
drop policy if exists module_explainers_write on public.module_explainers;
create policy module_explainers_write on public.module_explainers for all to authenticated
  using (org_id = public.current_org_id() and public.has_perm('content.create')) with check (org_id = public.current_org_id() and public.has_perm('content.create'));
drop policy if exists explainer_progress_own on public.explainer_progress;
create policy explainer_progress_own on public.explainer_progress for select to authenticated using (user_id = auth.uid());
-- no insert/update policy for learners on purpose: progress and rewards can only change through explainer_save()

create or replace function public._explainer_reward(p_module uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e module_explainers; v_badge uuid; v_name text; v_desc text;
begin
  select * into e from module_explainers where module_id = p_module and enabled;
  if e.module_id is null then return jsonb_build_object('rewarded', false); end if;
  update explainer_progress set rewarded_at = now() where module_id = p_module and user_id = p_user and rewarded_at is null and progress >= 0.9;
  if not found then return jsonb_build_object('rewarded', false); end if;           -- already rewarded (or not complete): never twice
  if e.reward_xp > 0 then perform award_xp(p_user, e.reward_xp, 'Watched the explainer', 'explainer', p_module); end if;
  select id, name, description into v_badge, v_name, v_desc from badges where org_id = e.org_id and key = e.badge_key and is_active;
  if v_badge is not null then
    insert into user_badges (user_id, badge_id, org_id) values (p_user, v_badge, e.org_id) on conflict do nothing;
    perform notify(p_user, 'badge', 'Badge unlocked: ' || v_name, coalesce(v_desc, ''), '/me', '{in_app,push}');
  end if;
  return jsonb_build_object('rewarded', true, 'xp', e.reward_xp, 'badge', v_name);
end $$;

-- The only way a learner's explainer progress is written. Progress is computed here from the flags, never taken from the client.
create or replace function public.explainer_save(p_module uuid, p_flags text, p_location text, p_session_sec int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); e module_explainers; v_prog numeric; v_done boolean; v_reward jsonb := jsonb_build_object('rewarded', false);
begin
  if v_user is null then raise exception 'Not signed in'; end if;
  select * into e from module_explainers where module_id = p_module and org_id = current_org_id() and enabled;
  if e.module_id is null then raise exception 'This course has no explainer'; end if;
  if p_flags is null or p_flags !~ '^[01]*$' or char_length(p_flags) > 3600 then raise exception 'Invalid progress data'; end if;
  v_prog := least(1, length(replace(left(p_flags, e.seconds), '0', ''))::numeric / e.seconds);
  v_done := v_prog >= 0.9;
  insert into explainer_progress (module_id, user_id, org_id, flags, location, progress, total_time_sec, completed_at)
    values (p_module, v_user, e.org_id, left(p_flags, e.seconds), left(coalesce(p_location, ''), 60), v_prog, greatest(0, coalesce(p_session_sec, 0)), case when v_done then now() end)
  on conflict (module_id, user_id) do update set
    flags = left(p_flags, e.seconds), location = left(coalesce(p_location, ''), 60), progress = greatest(explainer_progress.progress, v_prog),
    total_time_sec = greatest(explainer_progress.total_time_sec, greatest(0, coalesce(p_session_sec, 0))),
    completed_at = coalesce(explainer_progress.completed_at, case when v_done then now() end), updated_at = now();
  if v_done then v_reward := _explainer_reward(p_module, v_user); end if;
  return jsonb_build_object('progress', v_prog, 'completed', v_done) || v_reward;
end $$;

revoke all on function public._explainer_reward(uuid, uuid) from public, anon, authenticated;
revoke all on function public.explainer_save(uuid, text, text, int) from public, anon;
grant execute on function public.explainer_save(uuid, text, text, int) to authenticated;
