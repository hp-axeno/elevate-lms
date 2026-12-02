-- =====================================================================
-- Elevate LMS — 0007 Service-side helpers (service role only)
-- =====================================================================
create or replace function public.log_event_as(p_actor uuid, p_org uuid, p_action text, p_entity_type text, p_entity_id uuid, p_summary text)
returns void language sql security definer set search_path = public as $$
  insert into audit_logs (org_id, actor_id, actor_email, action, entity_type, entity_id, summary)
  values (p_org, p_actor, (select email from profiles where id = p_actor), p_action, p_entity_type, p_entity_id::text, p_summary)
$$;

-- Retention purge (Admin > Settings). The only sanctioned way to delete audit rows.
create or replace function public.purge_audit_logs(p_org uuid, p_older_than_days int) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_older_than_days < 365 then raise exception 'Audit retention cannot be shorter than 365 days'; end if;
  perform set_config('elevate.audit_retention', 'on', true);
  delete from audit_logs where org_id = p_org and created_at < now() - make_interval(days => p_older_than_days);
  get diagnostics n = row_count;
  perform set_config('elevate.audit_retention', 'off', true);
  insert into audit_logs (org_id, action, entity_type, summary) values (p_org, 'purge', 'audit_logs', n || ' rows older than ' || p_older_than_days || ' days purged');
  return n;
end $$;

-- Manager view of one learner: logged (RP-8 / NF-11) and only within scope.
create or replace function public.learner_overview(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not can_view_user(p_user) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_user <> auth.uid() then
    perform log_event('view_individual', 'profile', p_user::text, 'Viewed individual learning record', null);
  end if;
  select jsonb_build_object(
    'profile', (select to_jsonb(p) - 'preferences' from profiles p where id = p_user),
    'units', (select coalesce(jsonb_agg(u.name), '[]') from unit_memberships m join org_units u on u.id = m.unit_id where m.user_id = p_user and m.valid_to is null),
    'managers', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'type', rl.relation_type)), '[]') from reporting_lines rl join profiles p on p.id = rl.manager_id where rl.employee_id = p_user and rl.valid_to is null),
    'enrollments', (select coalesce(jsonb_agg(jsonb_build_object('item_type', e.item_type, 'item_id', e.item_id, 'status', e.status, 'is_mandatory', e.is_mandatory, 'due_at', e.due_at, 'completed_at', e.completed_at, 'source', e.source,
        'title', coalesce((select title from modules where id = e.item_id), (select title from catalogues where id = e.item_id), (select title from learning_paths where id = e.item_id))) order by e.is_mandatory desc, e.due_at nulls last), '[]') from enrollments e where e.user_id = p_user),
    'attempts', (select coalesce(jsonb_agg(jsonb_build_object('module', m.title, 'attempt_no', a.attempt_no, 'success', a.success_status, 'score', round(a.score_scaled*100), 'time_sec', a.total_time_sec, 'at', a.updated_at) order by a.updated_at desc), '[]')
                 from module_attempts a join modules m on m.id = a.module_id where a.user_id = p_user),
    'badges', (select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'icon', b.icon, 'color', b.color, 'at', ub.awarded_at)), '[]') from user_badges ub join badges b on b.id = ub.badge_id where ub.user_id = p_user),
    'weak_topics', (select coalesce(jsonb_agg(t), '[]') from (select topic, count(*) filter (where not is_correct) missed, count(*) total from quiz_responses where user_id = p_user group by topic having count(*) filter (where not is_correct) > 0 order by 2 desc limit 5) t)
  ) into v;
  return v;
end $$;

-- Team / unit compliance & knowledge summary for dashboards (people within the caller's scope only).
create or replace function public.team_summary(p_unit uuid default null) returns table (
  user_id uuid, full_name text, job_title text, unit_name text, xp int, level int, streak_days int,
  mandatory_total int, mandatory_done int, overdue int, due_soon int, avg_score numeric, modules_passed int, last_active date)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.job_title,
    (select u.name from unit_memberships m join org_units u on u.id = m.unit_id where m.user_id = p.id and m.valid_to is null order by m.is_primary desc limit 1),
    p.xp, p.level, p.streak_days,
    (select count(*) from enrollments e where e.user_id = p.id and e.is_mandatory and e.item_type = 'module')::int,
    (select count(*) from enrollments e where e.user_id = p.id and e.is_mandatory and e.item_type = 'module' and e.status = 'completed')::int,
    (select count(*) from enrollments e where e.user_id = p.id and e.is_mandatory and e.status <> 'completed' and e.due_at < now())::int,
    (select count(*) from enrollments e where e.user_id = p.id and e.is_mandatory and e.status <> 'completed' and e.due_at between now() and now() + interval '7 days')::int,
    (select round(avg(a.score_scaled) * 100, 1) from module_attempts a where a.user_id = p.id and a.success_status <> 'unknown'),
    (select count(distinct a.module_id) from module_attempts a where a.user_id = p.id and a.success_status = 'passed')::int,
    p.last_active_on
  from profiles p
  where p.id in (select visible_user_ids()) and p.id <> auth.uid() and p.status = 'active'
    and (p_unit is null or exists (select 1 from unit_memberships m join org_unit_closure c on c.descendant_id = m.unit_id where m.user_id = p.id and m.valid_to is null and c.ancestor_id = p_unit))
  order by 11 desc, 2
$$;

-- Unit comparison for regional / national dashboards.
create or replace function public.unit_comparison(p_depth int default 2) returns table (
  unit_id uuid, unit_name text, parent_name text, headcount int, compliance_pct numeric, avg_score numeric, xp_per_head numeric, overdue int)
language sql stable security definer set search_path = public as $$
  with vis as (select v from visible_user_ids() v),
  u as (select ou.id, ou.name, (select name from org_units where id = ou.parent_id) parent from org_units ou where ou.org_id = current_org_id() and ou.depth = p_depth and ou.status = 'active'),
  members as (select u.id unit_id, m.user_id from u join org_unit_closure c on c.ancestor_id = u.id join unit_memberships m on m.unit_id = c.descendant_id and m.valid_to is null join vis on vis.v = m.user_id)
  select u.id, u.name, u.parent, count(distinct mb.user_id)::int,
    round(100.0 * count(e.id) filter (where e.status = 'completed') / nullif(count(e.id), 0), 1),
    (select round(avg(a.score_scaled) * 100, 1) from module_attempts a where a.user_id in (select user_id from members where members.unit_id = u.id) and a.success_status <> 'unknown'),
    round((select coalesce(sum(p.xp), 0) from profiles p where p.id in (select user_id from members where members.unit_id = u.id))::numeric / nullif(count(distinct mb.user_id), 0), 0),
    count(e.id) filter (where e.status <> 'completed' and e.due_at < now())::int
  from u join members mb on mb.unit_id = u.id
  left join enrollments e on e.user_id = mb.user_id and e.is_mandatory and e.item_type = 'module'
  group by u.id, u.name, u.parent having count(distinct mb.user_id) > 0 order by 5 desc nulls last
$$;

-- Most-missed questions/topics (RP-5) for people in scope, or org-wide aggregates for content roles.
create or replace function public.most_missed(p_limit int default 10) returns table (module_id uuid, module_title text, question_id text, prompt text, topic text, attempts bigint, miss_rate numeric)
language sql stable security definer set search_path = public as $$
  select qr.module_id, m.title, qr.question_id,
    (select q->>'prompt' from module_versions v, jsonb_array_elements(v.content->'quiz'->'questions') q where v.id = m.published_version_id and q->>'id' = qr.question_id limit 1),
    max(qr.topic), count(*), round(100.0 * count(*) filter (where not qr.is_correct) / count(*), 1)
  from quiz_responses qr join modules m on m.id = qr.module_id
  where qr.org_id = current_org_id()
    and (has_perm('reports.aggregate') or qr.user_id in (select visible_user_ids()))
    and (has_perm('reports.view') or has_perm('reports.aggregate'))
  group by qr.module_id, m.title, m.published_version_id, qr.question_id
  having count(*) >= 3
  order by 7 desc, 6 desc limit p_limit
$$;

-- Content analytics for authors (aggregate only — no individual data, RP-7).
create or replace function public.content_analytics() returns table (module_id uuid, title text, status text, learners bigint, completions bigint, avg_score numeric, avg_minutes numeric, rating numeric, comments bigint)
language sql stable security definer set search_path = public as $$
  select m.id, m.title, m.status,
    count(distinct a.user_id), count(distinct a.user_id) filter (where a.success_status = 'passed'),
    round(avg(a.score_scaled) filter (where a.success_status <> 'unknown') * 100, 1), round(avg(a.total_time_sec) / 60.0, 1),
    (select round(avg(rating), 2) from module_feedback f where f.module_id = m.id), (select count(*) from comments c where c.module_id = m.id and c.status = 'visible')
  from modules m left join module_attempts a on a.module_id = m.id
  where m.org_id = current_org_id() and (has_perm('reports.aggregate') or has_perm('content.create') or has_perm('reports.view'))
  group by m.id order by 4 desc
$$;

create or replace function public.activity_trend(p_days int default 30) returns table (day date, active_users bigint, completions bigint, xp bigint)
language sql stable security definer set search_path = public as $$
  with d as (select generate_series(current_date - (p_days - 1), current_date, interval '1 day')::date as day)
  select d.day,
    (select count(distinct user_id) from xp_ledger x where x.org_id = current_org_id() and x.created_at::date = d.day and (has_perm('reports.aggregate') or x.user_id in (select visible_user_ids()))),
    (select count(*) from module_attempts a where a.org_id = current_org_id() and a.success_status = 'passed' and a.completed_at::date = d.day and (has_perm('reports.aggregate') or a.user_id in (select visible_user_ids()))),
    (select coalesce(sum(points),0) from xp_ledger x where x.org_id = current_org_id() and x.created_at::date = d.day and (has_perm('reports.aggregate') or x.user_id in (select visible_user_ids())))
  from d order by d.day
$$;

-- My learning home in one round trip.
create or replace function public.my_home() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mandatory', (select coalesce(jsonb_agg(x order by x->>'due_at' nulls last), '[]') from (
        select jsonb_build_object('id', e.id, 'item_type', e.item_type, 'item_id', e.item_id, 'due_at', e.due_at, 'status', e.status,
          'title', m.title, 'slug', m.slug, 'duration_min', m.duration_min, 'passed', module_passed(auth.uid(), m.id)) x
        from enrollments e join modules m on m.id = e.item_id
        where e.user_id = auth.uid() and e.is_mandatory and e.item_type = 'module' and e.status <> 'completed') s),
    'mandatory_done', (select count(*) from enrollments where user_id = auth.uid() and is_mandatory and item_type = 'module' and status = 'completed'),
    'assigned', (select coalesce(jsonb_agg(jsonb_build_object('item_type', e.item_type, 'item_id', e.item_id, 'due_at', e.due_at, 'status', e.status,
          'assigned_by', (select full_name from profiles where id = e.assigned_by),
          'title', coalesce((select title from modules where id = e.item_id), (select title from catalogues where id = e.item_id), (select title from learning_paths where id = e.item_id)),
          'url', content_url(e.item_type, e.item_id))), '[]')
        from enrollments e where e.user_id = auth.uid() and not e.is_mandatory and e.source = 'assignment' and e.status <> 'completed'),
    'continue', (select coalesce(jsonb_agg(jsonb_build_object('module_id', m.id, 'slug', m.slug, 'title', m.title, 'duration_min', m.duration_min, 'location', a.location, 'updated_at', a.updated_at) order by a.updated_at desc), '[]')
        from module_attempts a join modules m on m.id = a.module_id where a.user_id = auth.uid() and a.completion_status = 'incomplete'),
    'paths', (select coalesce(jsonb_agg(jsonb_build_object('id', lp.id, 'slug', lp.slug, 'title', lp.title, 'description', lp.description, 'status', e.status,
          'total', (select count(distinct cm.module_id) from path_catalogues pc join catalogue_modules cm on cm.catalogue_id = pc.catalogue_id join modules mm on mm.id = cm.module_id and mm.status = 'published' where pc.path_id = lp.id),
          'done', (select count(distinct cm.module_id) from path_catalogues pc join catalogue_modules cm on cm.catalogue_id = pc.catalogue_id where pc.path_id = lp.id and module_passed(auth.uid(), cm.module_id)))
          order by e.is_mandatory desc, lp.code), '[]')
        from enrollments e join learning_paths lp on lp.id = e.item_id where e.user_id = auth.uid() and e.item_type = 'path'),
    'week_xp', (select coalesce(sum(points),0) from xp_ledger where user_id = auth.uid() and created_at >= date_trunc('week', now())),
    'rank', (select r.rank from leaderboard('individual','week',null,null,null,1000) r where r.is_me),
    'challenges', (select count(*) from challenges where opponent_id = auth.uid() and status = 'pending' and expires_at > now()),
    'badges', (select count(*) from user_badges where user_id = auth.uid()))
$$;

revoke execute on function public.log_event_as(uuid,uuid,text,text,uuid,text), public.purge_audit_logs(uuid,int) from public, anon, authenticated;
grant execute on function public.learner_overview(uuid), public.team_summary(uuid), public.unit_comparison(int), public.most_missed(int),
  public.content_analytics(), public.activity_trend(int), public.my_home() to authenticated;
