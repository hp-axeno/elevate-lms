-- =====================================================================
-- Elevate LMS — 0004 Engagement: teams, duels, competitions, leaderboards,
-- peer community, recommendations.
-- =====================================================================

create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  kind        text not null default 'custom' check (kind in ('work','unit','custom')),
  unit_id     uuid references public.org_units(id) on delete set null,
  captain_id  uuid references public.profiles(id) on delete set null,
  color       text not null default '#27455C',
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  org_id  uuid not null references public.organizations(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- Draw N random questions (with keys) from published modules.
create or replace function public.draw_questions(p_org uuid, p_module_ids uuid[], p_catalogue uuid, p_n int) returns jsonb
language sql volatile security definer set search_path = public as $$
  select coalesce(jsonb_agg(q), '[]'::jsonb) from (
    select q || jsonb_build_object('id', m.id::text || ':' || (q->>'id')) as q
      from modules m
      join module_versions v on v.id = m.published_version_id
      cross join lateral jsonb_array_elements(v.content->'quiz'->'questions') q
     where m.org_id = p_org and m.status = 'published'
       and q->>'type' in ('mcq','true_false','image','scenario','identify','multi')
       and ((p_module_ids is not null and m.id = any(p_module_ids))
         or (p_catalogue is not null and m.id in (select module_id from catalogue_modules where catalogue_id = p_catalogue))
         or (p_module_ids is null and p_catalogue is null))
     order by random() limit greatest(least(p_n, 30), 1)) s
$$;

-- ---------------------------------------------------------------------
-- 1:1 challenges (duels)
-- ---------------------------------------------------------------------
create table public.challenges (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  challenger_id   uuid not null references public.profiles(id) on delete cascade,
  opponent_id     uuid not null references public.profiles(id) on delete cascade,
  module_id       uuid references public.modules(id) on delete set null,
  catalogue_id    uuid references public.catalogues(id) on delete set null,
  topic_label     text not null default 'Mixed knowledge',
  question_count  int not null default 5 check (question_count between 3 and 20),
  time_limit_sec  int not null default 90 check (time_limit_sec between 20 and 900),
  status          text not null default 'pending' check (status in ('pending','accepted','declined','expired','completed','void')),
  challenger_score int, challenger_time_ms int, challenger_done_at timestamptz,
  opponent_score   int, opponent_time_ms   int, opponent_done_at   timestamptz,
  winner_id       uuid references public.profiles(id),
  expires_at      timestamptz not null default now() + interval '48 hours',
  created_at      timestamptz not null default now(),
  check (challenger_id <> opponent_id)
);
create index on public.challenges (challenger_id, created_at desc);
create index on public.challenges (opponent_id, created_at desc);

create table public.challenge_keys (   -- never exposed to clients
  challenge_id uuid primary key references public.challenges(id) on delete cascade,
  questions    jsonb not null
);

create or replace function public.safe_questions(p_questions jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(q - 'correct' - 'explanation' - 'source_ref'), '[]'::jsonb) from jsonb_array_elements(p_questions) q
$$;

create or replace function public.create_challenge(p_opponent uuid, p_module uuid, p_catalogue uuid, p_count int default 5, p_time_limit int default 90)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid := current_org_id(); v_id uuid; v_q jsonb; v_label text; v_recent int;
begin
  if v_org is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from profiles where id = p_opponent and org_id = v_org and status = 'active') then raise exception 'Colleague not found'; end if;
  if p_opponent = auth.uid() then raise exception 'You cannot challenge yourself'; end if;
  select count(*) into v_recent from challenges where created_at > now() - interval '24 hours'
     and ((challenger_id = auth.uid() and opponent_id = p_opponent) or (challenger_id = p_opponent and opponent_id = auth.uid()));
  if v_recent >= coalesce((select (settings->>'max_daily_pair_challenges')::int from organizations where id = v_org), 5) then
    raise exception 'Daily challenge limit with this colleague reached'; end if;
  v_q := draw_questions(v_org, case when p_module is null then null else array[p_module] end, p_catalogue, p_count);
  if jsonb_array_length(v_q) < 3 then raise exception 'Not enough published questions for this topic yet'; end if;
  v_label := coalesce((select title from modules where id = p_module), (select title from catalogues where id = p_catalogue), 'Mixed knowledge');
  insert into challenges (org_id, challenger_id, opponent_id, module_id, catalogue_id, topic_label, question_count, time_limit_sec)
    values (v_org, auth.uid(), p_opponent, p_module, p_catalogue, v_label, jsonb_array_length(v_q), p_time_limit) returning id into v_id;
  insert into challenge_keys values (v_id, v_q);
  perform notify(p_opponent, 'challenge', (select full_name from profiles where id = auth.uid()) || ' challenged you!',
                 v_label || ' · ' || jsonb_array_length(v_q) || ' questions', '/compete/challenge/' || v_id, '{in_app,push}');
  return v_id;
end $$;

create or replace function public.respond_challenge(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c challenges;
begin
  select * into c from challenges where id = p_id and opponent_id = auth.uid() for update;
  if c.id is null then raise exception 'Challenge not found'; end if;
  if c.status <> 'pending' then raise exception 'Challenge is already %', c.status; end if;
  if c.expires_at < now() then update challenges set status = 'expired' where id = p_id; raise exception 'Challenge expired'; end if;
  update challenges set status = case when p_accept then 'accepted' else 'declined' end where id = p_id;
  perform notify(c.challenger_id, 'challenge', (select full_name from profiles where id = auth.uid()) ||
     case when p_accept then ' accepted your challenge' else ' declined your challenge' end, c.topic_label, '/compete/challenge/' || p_id, '{in_app,push}');
end $$;

create or replace function public.get_challenge(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c challenges; v_q jsonb; v_done boolean;
begin
  select * into c from challenges where id = p_id and auth.uid() in (challenger_id, opponent_id);
  if c.id is null then raise exception 'Challenge not found'; end if;
  select questions into v_q from challenge_keys where challenge_id = p_id;
  v_done := c.status = 'completed';
  return jsonb_build_object('challenge', to_jsonb(c),
    'challenger', (select jsonb_build_object('id',id,'full_name',full_name,'avatar_url',avatar_url,'level',level) from profiles where id = c.challenger_id),
    'opponent',   (select jsonb_build_object('id',id,'full_name',full_name,'avatar_url',avatar_url,'level',level) from profiles where id = c.opponent_id),
    'questions', case when v_done then v_q else safe_questions(v_q) end);
end $$;

create or replace function public.submit_challenge(p_id uuid, p_answers jsonb, p_time_ms int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c challenges; v_q jsonb; q jsonb; v_correct int := 0; v_score int; v_is_challenger boolean; v_t int;
begin
  select * into c from challenges where id = p_id and auth.uid() in (challenger_id, opponent_id) for update;
  if c.id is null then raise exception 'Challenge not found'; end if;
  v_is_challenger := c.challenger_id = auth.uid();
  if c.status not in ('pending','accepted') then raise exception 'Challenge is %', c.status; end if;
  if not v_is_challenger and c.status = 'pending' then raise exception 'Accept the challenge first'; end if;
  if (v_is_challenger and c.challenger_done_at is not null) or (not v_is_challenger and c.opponent_done_at is not null) then
    raise exception 'You already played this challenge'; end if;
  select questions into v_q from challenge_keys where challenge_id = p_id;
  for q in select * from jsonb_array_elements(v_q) loop
    if grade_answer(q, p_answers->(q->>'id')) then v_correct := v_correct + 1; end if;
  end loop;
  v_t := least(greatest(coalesce(p_time_ms, c.time_limit_sec*1000), 0), c.time_limit_sec*1000);
  -- 100 per correct answer + up to 50 speed bonus scaled by accuracy
  v_score := v_correct * 100 + round(50.0 * (1 - v_t::numeric / (c.time_limit_sec*1000)) * v_correct / greatest(jsonb_array_length(v_q),1));
  if v_is_challenger then
    update challenges set challenger_score = v_score, challenger_time_ms = v_t, challenger_done_at = now() where id = p_id returning * into c;
  else
    update challenges set opponent_score = v_score, opponent_time_ms = v_t, opponent_done_at = now() where id = p_id returning * into c;
  end if;
  perform award_xp(auth.uid(), points_for(c.org_id,'challenge_play'), 'Challenge played', 'challenge', c.id);
  perform touch_streak(auth.uid());
  if c.challenger_done_at is not null and c.opponent_done_at is not null then
    update challenges set status = 'completed', winner_id = case
        when challenger_score > opponent_score then challenger_id
        when opponent_score > challenger_score then opponent_id
        when challenger_time_ms < opponent_time_ms then challenger_id
        when opponent_time_ms < challenger_time_ms then opponent_id
        else null end
     where id = p_id returning * into c;
    if c.winner_id is not null then
      perform award_xp(c.winner_id, points_for(c.org_id,'challenge_win'), 'Challenge won', 'challenge', c.id);
      perform evaluate_badges(c.winner_id);
    end if;
    perform notify(c.challenger_id, 'challenge', 'Challenge finished: ' || case when c.winner_id = c.challenger_id then 'you won!' when c.winner_id is null then 'it''s a draw' else 'you lost this one' end, c.topic_label, '/compete/challenge/' || p_id, '{in_app,push}');
    perform notify(c.opponent_id, 'challenge', 'Challenge finished: ' || case when c.winner_id = c.opponent_id then 'you won!' when c.winner_id is null then 'it''s a draw' else 'you lost this one' end, c.topic_label, '/compete/challenge/' || p_id, '{in_app,push}');
  end if;
  return jsonb_build_object('score', v_score, 'correct', v_correct, 'total', jsonb_array_length(v_q), 'status', c.status, 'winner_id', c.winner_id);
end $$;

-- ---------------------------------------------------------------------
-- Competitions (team / unit / regional / open)
-- ---------------------------------------------------------------------
create table public.competitions (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  name            text not null,
  description     text not null default '',
  kind            text not null check (kind in ('individual','team','unit','open')),
  scope_unit_id   uuid references public.org_units(id) on delete set null,   -- eligibility subtree; null = whole org
  unit_depth      int,                                                        -- for 'unit' kind: compare units at this depth
  source_module_ids uuid[],
  source_catalogue_id uuid references public.catalogues(id) on delete set null,
  question_count  int not null default 10 check (question_count between 3 and 30),
  time_limit_sec  int not null default 180 check (time_limit_sec between 30 and 3600),
  scoring         jsonb not null default '{"speed_bonus":true,"team_aggregate":"average","winner_takes_all":false}'::jsonb,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  status          text not null default 'scheduled' check (status in ('draft','scheduled','live','ended','void')),
  visibility      text not null default 'names' check (visibility in ('names','anonymous_cross_unit','anonymous')),
  recognition     text,
  created_by      uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.competition_keys (
  competition_id uuid primary key references public.competitions(id) on delete cascade,
  questions      jsonb not null
);

create table public.competition_teams (
  competition_id uuid not null references public.competitions(id) on delete cascade,
  team_id        uuid not null references public.teams(id) on delete cascade,
  primary key (competition_id, team_id)
);

create table public.competition_participants (
  competition_id uuid not null references public.competitions(id) on delete cascade,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  org_id         uuid not null references public.organizations(id) on delete cascade,
  team_id        uuid references public.teams(id) on delete set null,
  unit_id        uuid references public.org_units(id) on delete set null,
  score          int,
  correct        int,
  time_ms        int,
  joined_at      timestamptz not null default now(),
  submitted_at   timestamptz,
  rank           int,
  voided         boolean not null default false,
  primary key (competition_id, user_id)
);

create or replace function public.tg_competition_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_q jsonb;
begin
  v_q := draw_questions(new.org_id, new.source_module_ids, new.source_catalogue_id, new.question_count);
  if jsonb_array_length(v_q) < 3 then raise exception 'Not enough published questions in the chosen content (need at least 3)'; end if;
  insert into competition_keys values (new.id, v_q) on conflict (competition_id) do update set questions = excluded.questions;
  return new;
end $$;
create trigger competition_created after insert on public.competitions for each row execute function public.tg_competition_created();

create or replace function public.competition_eligible(c public.competitions, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select c.org_id = (select org_id from profiles where id = p_user) and (
    case when c.kind = 'team' then exists (select 1 from competition_teams ct join team_members tm on tm.team_id = ct.team_id
                                            where ct.competition_id = c.id and tm.user_id = p_user)
         else c.scope_unit_id is null or exists (select 1 from unit_memberships m join org_unit_closure cl on cl.descendant_id = m.unit_id
                                            where m.user_id = p_user and m.valid_to is null and cl.ancestor_id = c.scope_unit_id) end)
$$;

create or replace function public.play_competition(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c competitions; v_team uuid; v_unit uuid; p competition_participants;
begin
  select * into c from competitions where id = p_id;
  if c.id is null or not competition_eligible(c, auth.uid()) then raise exception 'You are not eligible for this competition'; end if;
  if c.status <> 'live' or now() not between c.starts_at and c.ends_at then raise exception 'Competition is not live'; end if;
  select tm.team_id into v_team from competition_teams ct join team_members tm on tm.team_id = ct.team_id where ct.competition_id = p_id and tm.user_id = auth.uid() limit 1;
  if c.kind = 'unit' then
    select cl.ancestor_id into v_unit from unit_memberships m join org_unit_closure cl on cl.descendant_id = m.unit_id
      join org_units u on u.id = cl.ancestor_id and u.depth = coalesce(c.unit_depth, u.depth)
     where m.user_id = auth.uid() and m.valid_to is null and m.is_primary order by cl.distance limit 1;
  end if;
  insert into competition_participants (competition_id, user_id, org_id, team_id, unit_id)
    values (p_id, auth.uid(), c.org_id, v_team, v_unit) on conflict do nothing;
  select * into p from competition_participants where competition_id = p_id and user_id = auth.uid();
  return jsonb_build_object('competition', to_jsonb(c), 'participant', to_jsonb(p),
    'questions', case when p.submitted_at is null then (select safe_questions(questions) from competition_keys where competition_id = p_id) else '[]'::jsonb end);
end $$;

create or replace function public.submit_competition(p_id uuid, p_answers jsonb, p_time_ms int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c competitions; p competition_participants; v_q jsonb; q jsonb; v_correct int := 0; v_score int; v_t int;
begin
  select * into c from competitions where id = p_id;
  if c.status <> 'live' or now() > c.ends_at then raise exception 'Late entries are not accepted'; end if;
  select * into p from competition_participants where competition_id = p_id and user_id = auth.uid() for update;
  if p.competition_id is null then raise exception 'Join the competition first'; end if;
  if p.submitted_at is not null then raise exception 'You already submitted'; end if;
  select questions into v_q from competition_keys where competition_id = p_id;
  for q in select * from jsonb_array_elements(v_q) loop
    if grade_answer(q, p_answers->(q->>'id')) then v_correct := v_correct + 1; end if;
  end loop;
  v_t := least(greatest(coalesce(p_time_ms, c.time_limit_sec*1000), 0), c.time_limit_sec*1000);
  v_score := v_correct * 100 + case when coalesce((c.scoring->>'speed_bonus')::boolean, true)
       then round(50.0 * (1 - v_t::numeric/(c.time_limit_sec*1000)) * v_correct / greatest(jsonb_array_length(v_q),1)) else 0 end;
  update competition_participants set score = v_score, correct = v_correct, time_ms = v_t, submitted_at = now()
   where competition_id = p_id and user_id = auth.uid();
  perform touch_streak(auth.uid());
  return jsonb_build_object('score', v_score, 'correct', v_correct, 'total', jsonb_array_length(v_q));
end $$;

-- Live standings: individuals, plus teams/units with size-normalised averages.
create or replace function public.competition_standings(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c competitions; v_my_unit uuid[]; v_ind jsonb; v_grp jsonb; v_viewer_can boolean;
begin
  select * into c from competitions where id = p_id and org_id = current_org_id();
  if c.id is null then raise exception 'Competition not found'; end if;
  v_my_unit := array(select unit_id from unit_memberships where user_id = auth.uid() and valid_to is null);
  v_viewer_can := has_perm('competitions.manage') or c.created_by = auth.uid();
  select coalesce(jsonb_agg(r order by (r->>'score')::int desc nulls last, (r->>'time_ms')::int), '[]'::jsonb) into v_ind from (
    select jsonb_build_object('user_id', case when anon then null else p.user_id end,
      'name', case when anon then 'Participant #' || substr(md5(p.user_id::text),1,4) else pr.full_name end,
      'avatar_url', case when anon then null else pr.avatar_url end, 'is_me', p.user_id = auth.uid(),
      'score', p.score, 'correct', p.correct, 'time_ms', p.time_ms, 'rank', p.rank, 'team_id', p.team_id, 'unit_id', p.unit_id) r
      from competition_participants p join profiles pr on pr.id = p.user_id
      cross join lateral (select not v_viewer_can and p.user_id <> auth.uid() and (
             c.visibility = 'anonymous' or (c.visibility = 'anonymous_cross_unit' and not exists (
               select 1 from unit_memberships m where m.user_id = p.user_id and m.valid_to is null and m.unit_id = any(v_my_unit))))) a(anon)
     where p.competition_id = p_id and not p.voided and p.submitted_at is not null) s;
  if c.kind in ('team','unit') then
    select coalesce(jsonb_agg(g order by (g->>'score')::numeric desc), '[]'::jsonb) into v_grp from (
      select jsonb_build_object('id', gid, 'name', gname, 'members', cnt, 'score',
             round(case when coalesce(c.scoring->>'team_aggregate','average') = 'sum' then tot else tot / greatest(cnt,1) end, 1)) g
        from (select coalesce(p.team_id, p.unit_id) gid,
                     coalesce((select name from teams where id = p.team_id), (select name from org_units where id = p.unit_id)) gname,
                     count(*) cnt, sum(coalesce(p.score,0))::numeric tot
                from competition_participants p where p.competition_id = p_id and not p.voided and p.submitted_at is not null
               group by 1,2) x where gid is not null) s;
  end if;
  return jsonb_build_object('competition', to_jsonb(c), 'individuals', v_ind, 'groups', coalesce(v_grp,'[]'::jsonb));
end $$;

-- Scheduler: start, end, freeze, rank, reward (cron).
create or replace function public.run_competition_scheduler() returns int
language plpgsql security definer set search_path = public as $$
declare c competitions; v_n int := 0; u uuid; w record;
begin
  for c in select * from competitions where status = 'scheduled' and starts_at <= now() and ends_at > now() loop
    update competitions set status = 'live' where id = c.id;
    for u in select id from profiles where org_id = c.org_id and status = 'active' loop
      if competition_eligible(c, u) then
        perform notify(u, 'competition', 'It''s live: ' || c.name, coalesce(c.recognition, 'Play now — ends ' || to_char(c.ends_at at time zone 'Asia/Kolkata','DD Mon HH24:MI')), '/compete/competition/' || c.id, '{in_app,push,email}');
      end if;
    end loop;
    v_n := v_n + 1;
  end loop;
  for c in select * from competitions where status in ('live','scheduled') and ends_at <= now() loop
    update competition_participants p set rank = r.rk from (
      select user_id, rank() over (order by score desc nulls last, time_ms asc) rk from competition_participants
       where competition_id = c.id and not voided and submitted_at is not null) r
     where p.competition_id = c.id and p.user_id = r.user_id;
    update competitions set status = 'ended' where id = c.id;
    for w in select user_id from competition_participants where competition_id = c.id and rank = 1 loop
      perform award_xp(w.user_id, points_for(c.org_id,'competition_win'), 'Won: ' || c.name, 'competition', c.id);
      perform evaluate_badges(w.user_id);
    end loop;
    for w in select user_id, rank from competition_participants where competition_id = c.id and submitted_at is not null loop
      perform notify(w.user_id, 'competition', c.name || ' has ended', 'You finished #' || w.rank || '. See the final standings.', '/compete/competition/' || c.id, '{in_app,push}');
    end loop;
    v_n := v_n + 1;
  end loop;
  update challenges set status = 'expired' where status = 'pending' and expires_at < now();
  return v_n;
end $$;

-- ---------------------------------------------------------------------
-- Leaderboards (period × scope × brand), normalised by headcount
-- ---------------------------------------------------------------------
create or replace function public.leaderboard(p_scope text default 'individual', p_period text default 'week',
                                              p_unit uuid default null, p_depth int default null, p_brand text default null, p_limit int default 50)
returns table (rank bigint, id uuid, name text, avatar_url text, subtitle text, points numeric, members bigint, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_org uuid := current_org_id(); v_from timestamptz; v_norm boolean;
begin
  v_from := case p_period when 'day' then date_trunc('day', now()) when 'week' then date_trunc('week', now())
                          when 'month' then date_trunc('month', now()) else '-infinity'::timestamptz end;
  select normalize_by_size into v_norm from gamification_settings where org_id = v_org;
  if p_scope = 'individual' then
    return query
    with base as (
      select p.id, p.full_name, p.avatar_url, coalesce(p.job_title,'') jt, coalesce(sum(x.points),0)::numeric pts
        from profiles p left join xp_ledger x on x.user_id = p.id and x.created_at >= v_from
       where p.org_id = v_org and p.status = 'active'
         and (p_unit is null or exists (select 1 from unit_memberships m join org_unit_closure c on c.descendant_id = m.unit_id
                                         where m.user_id = p.id and m.valid_to is null and c.ancestor_id = p_unit))
         and (p_brand is null or exists (select 1 from unit_memberships m join org_units u on u.id = m.unit_id
                                         where m.user_id = p.id and m.valid_to is null and p_brand = any(u.brand_tags)))
       group by p.id)
    select rank() over (order by pts desc), b.id, b.full_name, b.avatar_url, b.jt, b.pts, 1::bigint, b.id = auth.uid()
      from base b order by pts desc limit p_limit;
  else
    return query
    with units as (
      select u.id, u.name from org_units u
       where u.org_id = v_org and u.status = 'active'
         and (p_depth is null or u.depth = p_depth)
         and (p_depth is not null or u.depth = (select max(depth) - 1 from org_units where org_id = v_org))
         and (p_unit is null or u.id in (select descendant_id from org_unit_closure where ancestor_id = p_unit))
         and (p_brand is null or p_brand = any(u.brand_tags))),
    agg as (
      select un.id, un.name, count(distinct m.user_id) members, coalesce(sum(x.points),0)::numeric pts
        from units un
        join org_unit_closure c on c.ancestor_id = un.id
        join unit_memberships m on m.unit_id = c.descendant_id and m.valid_to is null
        join profiles p on p.id = m.user_id and p.status = 'active'
        left join xp_ledger x on x.user_id = m.user_id and x.created_at >= v_from
       group by un.id, un.name)
    select rank() over (order by case when coalesce(v_norm,true) then a.pts / greatest(a.members,1) else a.pts end desc),
           a.id, a.name, null::text, a.members || ' people', round(case when coalesce(v_norm,true) then a.pts / greatest(a.members,1) else a.pts end, 1), a.members,
           exists (select 1 from unit_memberships m join org_unit_closure c on c.descendant_id = m.unit_id where m.user_id = auth.uid() and m.valid_to is null and c.ancestor_id = a.id)
      from agg a order by 6 desc limit p_limit;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Peer community
-- ---------------------------------------------------------------------
create table public.comments (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  module_id     uuid not null references public.modules(id) on delete cascade,
  parent_id     uuid references public.comments(id) on delete cascade,
  author_id     uuid not null references public.profiles(id) on delete cascade,
  body          text not null check (length(body) between 1 and 4000),
  mentions      uuid[] not null default '{}',
  status        text not null default 'visible' check (status in ('visible','hidden','deleted')),
  is_pinned     boolean not null default false,
  is_answered   boolean not null default false,
  helpful_count int not null default 0,
  moderated_by  uuid references public.profiles(id),
  moderated_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.comments (module_id, created_at);

create table public.comment_reactions (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('helpful','like','insightful')),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id, kind)
);

create table public.comment_reports (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  comment_id  uuid not null references public.comments(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason      text not null,
  status      text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at  timestamptz not null default now(),
  unique (comment_id, reporter_id)
);

create table public.posting_suspensions (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  reason     text,
  until      timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create or replace function public.check_comment_allowed(p_org uuid, p_author uuid, p_module uuid, p_parent uuid, p_body text) returns void
language plpgsql stable security definer set search_path = public as $$
declare w text;
begin
  if exists (select 1 from posting_suspensions where user_id = p_author and (until is null or until > now())) then
    raise exception 'Your posting rights are suspended';
  end if;
  for w in select jsonb_array_elements_text(coalesce(settings->'banned_words','[]'::jsonb)) from organizations where id = p_org loop
    if p_body ~* ('\m' || regexp_replace(w, '([\.\^\$\*\+\?\(\)\[\]\{\}\|\\])', '\\\1', 'g') || '\M') then
      raise exception 'Your comment contains language that breaks the community code of conduct';
    end if;
  end loop;
  if p_parent is not null and (select module_id from comments where id = p_parent) is distinct from p_module then
    raise exception 'Reply must belong to the same module';
  end if;
end $$;

create or replace function public.tg_comments_before() returns trigger
language plpgsql set search_path = public as $$
declare v_client boolean := current_user in ('authenticated','anon');
begin
  if tg_op = 'INSERT' then
    perform public.check_comment_allowed(new.org_id, new.author_id, new.module_id, new.parent_id, new.body);
    if v_client then new.status := 'visible'; new.helpful_count := 0; new.is_pinned := false; new.is_answered := false; end if;
  elsif tg_op = 'UPDATE' and v_client then
    -- moderators never edit content (CM-9); authors may only soft-delete their own
    if new.body <> old.body then raise exception 'Comments cannot be edited by moderators'; end if;
    if new.helpful_count <> old.helpful_count or new.author_id <> old.author_id or new.module_id <> old.module_id then raise exception 'Not allowed'; end if;
    if new.status <> old.status or new.is_pinned <> old.is_pinned or new.is_answered <> old.is_answered then
      if not (public.has_perm('community.moderate') or public.has_perm('content.create')
              or (old.author_id = auth.uid() and new.status = 'deleted' and new.is_pinned = old.is_pinned and new.is_answered = old.is_answered)) then
        raise exception 'Not allowed';
      end if;
      if new.status <> old.status then new.moderated_by := auth.uid(); new.moderated_at := now(); end if;
    end if;
  end if;
  return new;
end $$;
create trigger comments_before before insert or update on public.comments for each row execute function public.tg_comments_before();

create or replace function public.tg_comments_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_parent_author uuid; m uuid; v_title text; v_name text;
begin
  select title into v_title from modules where id = new.module_id;
  select full_name into v_name from profiles where id = new.author_id;
  perform award_xp(new.author_id, points_for(new.org_id, 'comment'), 'Community post', 'comment', new.id);
  if new.parent_id is not null then
    select author_id into v_parent_author from comments where id = new.parent_id;
    if v_parent_author <> new.author_id then
      perform notify(v_parent_author, 'comment_reply', v_name || ' replied to you', left(new.body, 140), content_url('module', new.module_id) || '#c-' || new.id, '{in_app,push}');
    end if;
  end if;
  foreach m in array new.mentions loop
    if m <> new.author_id and exists (select 1 from profiles where id = m and org_id = new.org_id) then
      perform notify(m, 'mention', v_name || ' mentioned you in ' || v_title, left(new.body, 140), content_url('module', new.module_id) || '#c-' || new.id, '{in_app,push}');
    end if;
  end loop;
  return new;
end $$;
create trigger comments_after after insert on public.comments for each row execute function public.tg_comments_after();

create or replace function public.toggle_reaction(p_comment uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = public as $$
declare c comments; v_exists boolean;
begin
  select * into c from comments where id = p_comment and org_id = current_org_id() and status = 'visible';
  if c.id is null then raise exception 'Comment not found'; end if;
  if c.author_id = auth.uid() and p_kind = 'helpful' then raise exception 'You cannot mark your own comment as helpful'; end if;
  select exists (select 1 from comment_reactions where comment_id = p_comment and user_id = auth.uid() and kind = p_kind) into v_exists;
  if v_exists then
    delete from comment_reactions where comment_id = p_comment and user_id = auth.uid() and kind = p_kind;
  else
    insert into comment_reactions values (p_comment, auth.uid(), p_kind);
  end if;
  if p_kind = 'helpful' then
    update comments set helpful_count = (select count(*) from comment_reactions where comment_id = p_comment and kind = 'helpful') where id = p_comment;
    if not v_exists then
      perform award_xp(c.author_id, points_for(c.org_id,'helpful_reply'), 'Helpful answer', 'comment', c.id);
      perform evaluate_badges(c.author_id);
    end if;
  end if;
  return not v_exists;
end $$;

-- ---------------------------------------------------------------------
-- Explainable recommendations (content-based + collaborative signals)
-- ---------------------------------------------------------------------
create or replace function public.recommend_modules(p_limit int default 8)
returns table (module_id uuid, slug text, title text, description text, thumbnail_url text, duration_min int, topic text, score numeric, reason text)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() uid, current_org_id() org),
  my_roles as (select r.key from user_roles ur join roles r on r.id = ur.role_id, me where ur.user_id = me.uid),
  my_brands as (select unnest(u.brand_tags) b from unit_memberships m join org_units u on u.id = m.unit_id, me where m.user_id = me.uid and m.valid_to is null),
  touched as (select distinct a.module_id, mm.tags, mm.title from module_attempts a join modules mm on mm.id = a.module_id, me where a.user_id = me.uid),
  passed as (select distinct a.module_id from module_attempts a, me where a.user_id = me.uid and a.success_status = 'passed'),
  weak as (select distinct qr.topic from quiz_responses qr, me where qr.user_id = me.uid and not qr.is_correct and qr.created_at > now() - interval '60 days'),
  pop as (select module_id, count(*) n from module_attempts where success_status = 'passed' group by module_id),
  cand as (
    select m.*, coalesce(pop.n,0) popn from modules m left join pop on pop.module_id = m.id, me
     where m.org_id = me.org and module_is_live(m) and not m.rec_excluded
       and m.id not in (select module_id from passed)
       and m.id not in (select rf.module_id from recommendation_feedback rf, me where rf.user_id = me.uid and rf.action = 'dismissed')
       and exists (select 1 from catalogue_modules cm join catalogues c on c.id = cm.catalogue_id
                    where cm.module_id = m.id and c.status = 'published' and audience_matches(c.audience, me.uid))),
  scored as (
    select c.*,
      case when m_pinned then 5 else 0 end s_pin,
      case when exists (select 1 from my_roles where key = any(c.target_role_keys)) then 3 else 0 end s_role,
      case when exists (select 1 from weak where weak.topic = c.topic) then 2.5 else 0 end s_weak,
      (select count(*) from touched t where t.tags && c.tags) * 1.0 s_tags,
      case when c.brand_tags && array(select b from my_brands) then 1.5 else 0 end s_brand,
      ln(1 + c.popn) * 0.5 s_pop,
      case when exists (select 1 from module_attempts a, me where a.user_id = me.uid and a.module_id = c.id and a.completion_status = 'incomplete') then 4 else 0 end s_resume,
      (select t.title from touched t where t.tags && c.tags limit 1) because
    from cand c cross join lateral (select c.rec_pinned m_pinned) x)
  select id, slug, title, description, thumbnail_url, duration_min, topic,
         round((s_pin + s_role + s_weak + least(s_tags,3) + s_brand + s_pop + s_resume)::numeric, 2),
         case
           when s_resume > 0 then 'Pick up where you left off'
           when s_pin > 0 then 'Featured by your learning team'
           when s_weak > 0 then 'Strengthens a topic you found tricky'
           when s_tags > 0 and because is not null then 'Because you studied ' || because
           when s_role > 0 then 'Recommended for your role'
           when s_brand > 0 then 'Relevant to your brand portfolio'
           else 'Popular with colleagues' end
    from scored order by 8 desc, popn desc limit p_limit
$$;
