-- =====================================================================
-- Elevate LMS — 0006 Row Level Security. Deny-by-default; every table
-- isolated by tenant; people data limited to visible_user_ids().
-- =====================================================================

-- Content-status guard: only publishers can approve/publish, only archivers can archive.
create or replace function public.tg_modules_status_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated','anon') then new.updated_at := now(); return new; end if;   -- service role / workflow engine
  if new.status is distinct from old.status then
    if new.status in ('approved','published') and not has_perm('content.publish') then
      raise exception 'Publishing requires approval through the workflow';
    end if;
    if new.status = 'archived' and not has_perm('content.archive') then raise exception 'Not allowed to archive'; end if;
  end if;
  if new.published_version_id is distinct from old.published_version_id and not has_perm('content.publish') then
    raise exception 'Not allowed to change the published version';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger modules_status_guard before update on public.modules for each row execute function public.tg_modules_status_guard();

-- Directory of colleagues (names only) for challenges, comments, mentions.
create or replace view public.people_directory with (security_barrier = true) as
  select p.id, p.full_name, p.avatar_url, p.job_title, p.level,
         (select u.name from unit_memberships m join org_units u on u.id = m.unit_id
           where m.user_id = p.id and m.valid_to is null order by m.is_primary desc limit 1) as unit_name
    from public.profiles p
   where p.org_id = public.current_org_id() and p.status = 'active';

-- Public branding for the login screen (no auth needed).
create or replace function public.public_branding(p_slug text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(b) - 'updated_by' || jsonb_build_object('org_name', o.name, 'org_slug', o.slug)
    from organizations o join org_branding b on b.org_id = o.id
   where (p_slug is null or o.slug = p_slug) and o.status = 'active'
   order by o.created_at limit 1
$$;

-- Self-enrolment and session registration RPCs.
create or replace function public.enroll_self(p_item_type text, p_item uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  v_ok := case p_item_type
    when 'module' then can_access_module(p_item)
    when 'catalogue' then exists (select 1 from catalogues where id = p_item and org_id = current_org_id() and status = 'published' and audience_matches(audience, auth.uid()))
    when 'path' then exists (select 1 from learning_paths where id = p_item and org_id = current_org_id() and status = 'published' and audience_matches(audience, auth.uid()))
    else false end;
  if not v_ok then raise exception 'Not available to you'; end if;
  return enroll_user(auth.uid(), p_item_type, p_item, 'self');
end $$;

create or replace function public.register_session(p_session uuid, p_cancel boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare s live_sessions; v_taken int; v_status text;
begin
  select * into s from live_sessions where id = p_session and org_id = current_org_id() for update;
  if s.id is null then raise exception 'Session not found'; end if;
  if p_cancel then
    update session_registrations set status = 'cancelled' where session_id = p_session and user_id = auth.uid();
    -- promote first wait-listed learner
    update session_registrations set status = 'registered' where (session_id, user_id) = (
      select session_id, user_id from session_registrations where session_id = p_session and status = 'waitlisted' order by created_at limit 1);
    return 'cancelled';
  end if;
  if s.starts_at < now() then raise exception 'Session already started'; end if;
  select count(*) into v_taken from session_registrations where session_id = p_session and status in ('registered','attended');
  v_status := case when v_taken >= s.capacity then 'waitlisted' else 'registered' end;
  insert into session_registrations (session_id, user_id, org_id, status) values (p_session, auth.uid(), s.org_id, v_status)
  on conflict (session_id, user_id) do update set status = excluded.status where session_registrations.status = 'cancelled';
  return v_status;
end $$;

-- =====================================================================
-- Enable RLS everywhere
-- =====================================================================
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
-- RLS is not FORCEd: the migration owner (postgres) runs the SECURITY DEFINER
-- functions above and must see across rows to enforce the rules itself.

-- Helper to generate the two most common policy shapes.
create or replace function pg_temp.org_read(p_table text) returns void language plpgsql as $$
begin execute format('create policy %1$s_org_read on public.%1$I for select to authenticated using (org_id = public.current_org_id())', p_table); end $$;
create or replace function pg_temp.perm_write(p_table text, p_perm text) returns void language plpgsql as $$
begin
  execute format('create policy %1$s_w_ins on public.%1$I for insert to authenticated with check (org_id = public.current_org_id() and public.has_perm(%2$L))', p_table, p_perm);
  execute format('create policy %1$s_w_upd on public.%1$I for update to authenticated using (org_id = public.current_org_id() and public.has_perm(%2$L)) with check (org_id = public.current_org_id())', p_table, p_perm);
  execute format('create policy %1$s_w_del on public.%1$I for delete to authenticated using (org_id = public.current_org_id() and public.has_perm(%2$L))', p_table, p_perm);
end $$;

-- ---------------------------------------------------------------- tenancy
create policy organizations_read on public.organizations for select to authenticated using (id = public.current_org_id() or public.is_super_admin());
create policy organizations_update on public.organizations for update to authenticated using (id = public.current_org_id() and public.has_perm('settings.manage')) with check (id = public.current_org_id());
select pg_temp.org_read('org_branding');
create policy org_branding_update on public.org_branding for update to authenticated using (org_id = public.current_org_id() and public.has_perm('branding.manage')) with check (org_id = public.current_org_id());

-- ---------------------------------------------------------------- people & hierarchy
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or (org_id = public.current_org_id() and (id in (select public.visible_user_ids()) or public.has_perm('users.manage'))));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or (org_id = public.current_org_id() and public.has_perm('users.manage')))
  with check (org_id = public.current_org_id());

select pg_temp.org_read('hierarchy_levels');  select pg_temp.perm_write('hierarchy_levels','hierarchy.manage');
select pg_temp.org_read('org_units');         select pg_temp.perm_write('org_units','hierarchy.manage');
create policy org_unit_closure_read on public.org_unit_closure for select to authenticated
  using (exists (select 1 from public.org_units u where u.id = ancestor_id and u.org_id = public.current_org_id()));

create policy unit_memberships_read on public.unit_memberships for select to authenticated
  using (org_id = public.current_org_id() and (user_id in (select public.visible_user_ids()) or public.has_perm('hierarchy.manage') or public.has_perm('users.manage')));
select pg_temp.perm_write('unit_memberships','hierarchy.manage');

create policy reporting_lines_read on public.reporting_lines for select to authenticated
  using (org_id = public.current_org_id() and (employee_id in (select public.visible_user_ids()) or manager_id = auth.uid() or public.has_perm('hierarchy.manage')));
select pg_temp.perm_write('reporting_lines','hierarchy.manage');

-- ---------------------------------------------------------------- RBAC
create policy permissions_read on public.permissions for select to authenticated using (true);
select pg_temp.org_read('roles'); select pg_temp.perm_write('roles','roles.manage');
create policy role_permissions_read on public.role_permissions for select to authenticated
  using (exists (select 1 from public.roles r where r.id = role_id and r.org_id = public.current_org_id()));
create policy role_permissions_write on public.role_permissions for all to authenticated
  using (public.has_perm('roles.manage') and exists (select 1 from public.roles r where r.id = role_id and r.org_id = public.current_org_id() and not r.is_system))
  with check (public.has_perm('roles.manage') and exists (select 1 from public.roles r where r.id = role_id and r.org_id = public.current_org_id() and not r.is_system));
create policy user_roles_read on public.user_roles for select to authenticated
  using (org_id = public.current_org_id() and (user_id = auth.uid() or user_id in (select public.visible_user_ids()) or public.has_perm('roles.manage')));
select pg_temp.perm_write('user_roles','roles.manage');

-- ---------------------------------------------------------------- content
create policy modules_read on public.modules for select to authenticated
  using (org_id = public.current_org_id() and (public.module_is_live(modules) or public.has_perm('content.create')
         or public.has_perm('content.approve') or public.has_perm('reports.view') or public.has_perm('reports.aggregate')));
select pg_temp.perm_write('modules','content.create');

create policy module_versions_read on public.module_versions for select to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('content.create') or public.has_perm('content.approve')));
create policy module_versions_ins on public.module_versions for insert to authenticated
  with check (org_id = public.current_org_id() and public.has_perm('content.create'));
create policy module_versions_upd on public.module_versions for update to authenticated
  using (org_id = public.current_org_id() and public.has_perm('content.create')) with check (org_id = public.current_org_id());

create policy catalogues_read on public.catalogues for select to authenticated
  using (org_id = public.current_org_id() and ((status = 'published' and public.audience_matches(audience, auth.uid()))
         or public.has_perm('content.create') or public.has_perm('assign.content') or public.has_perm('content.approve')));
select pg_temp.perm_write('catalogues','content.create');
create policy learning_paths_read on public.learning_paths for select to authenticated
  using (org_id = public.current_org_id() and ((status = 'published' and public.audience_matches(audience, auth.uid()))
         or public.has_perm('content.create') or public.has_perm('assign.content') or public.has_perm('content.approve')
         or exists (select 1 from public.enrollments e where e.user_id = auth.uid() and e.item_type = 'path' and e.item_id = learning_paths.id)));
select pg_temp.perm_write('learning_paths','content.create');

create policy catalogue_modules_read on public.catalogue_modules for select to authenticated
  using (exists (select 1 from public.catalogues c where c.id = catalogue_id and c.org_id = public.current_org_id()));
create policy catalogue_modules_write on public.catalogue_modules for all to authenticated
  using (public.has_perm('content.create') and exists (select 1 from public.catalogues c where c.id = catalogue_id and c.org_id = public.current_org_id()))
  with check (public.has_perm('content.create') and exists (select 1 from public.catalogues c where c.id = catalogue_id and c.org_id = public.current_org_id())
              and exists (select 1 from public.modules m where m.id = module_id and m.org_id = public.current_org_id()));
create policy path_catalogues_read on public.path_catalogues for select to authenticated
  using (exists (select 1 from public.learning_paths p where p.id = path_id and p.org_id = public.current_org_id()));
create policy path_catalogues_write on public.path_catalogues for all to authenticated
  using (public.has_perm('content.create') and exists (select 1 from public.learning_paths p where p.id = path_id and p.org_id = public.current_org_id()))
  with check (public.has_perm('content.create') and exists (select 1 from public.learning_paths p where p.id = path_id and p.org_id = public.current_org_id())
              and exists (select 1 from public.catalogues c where c.id = catalogue_id and c.org_id = public.current_org_id()));

select pg_temp.org_read('assets');         select pg_temp.perm_write('assets','content.create');
select pg_temp.org_read('asset_versions');
create policy asset_versions_ins on public.asset_versions for insert to authenticated with check (org_id = public.current_org_id() and (public.has_perm('content.create') or public.has_perm('branding.manage')));

select pg_temp.org_read('skills');         select pg_temp.perm_write('skills','content.create');
create policy module_skills_read on public.module_skills for select to authenticated using (exists (select 1 from public.skills s where s.id = skill_id and s.org_id = public.current_org_id()));
create policy module_skills_write on public.module_skills for all to authenticated
  using (public.has_perm('content.create') and exists (select 1 from public.skills s where s.id = skill_id and s.org_id = public.current_org_id()))
  with check (public.has_perm('content.create') and exists (select 1 from public.skills s where s.id = skill_id and s.org_id = public.current_org_id()));
select pg_temp.org_read('certifications'); select pg_temp.perm_write('certifications','content.create');
create policy user_certifications_read on public.user_certifications for select to authenticated
  using (org_id = public.current_org_id() and user_id in (select public.visible_user_ids()));

select pg_temp.org_read('job_aids');       select pg_temp.perm_write('job_aids','announcements.manage');
create policy announcements_read on public.announcements for select to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('announcements.manage') or (starts_at <= now() and (ends_at is null or ends_at > now()) and public.audience_matches(audience, auth.uid()))));
select pg_temp.perm_write('announcements','announcements.manage');
select pg_temp.org_read('live_sessions');  select pg_temp.perm_write('live_sessions','sessions.manage');
create policy session_registrations_read on public.session_registrations for select to authenticated
  using (org_id = public.current_org_id() and (user_id in (select public.visible_user_ids()) or public.has_perm('sessions.manage')));
create policy session_registrations_mark on public.session_registrations for update to authenticated
  using (org_id = public.current_org_id() and public.has_perm('sessions.manage')) with check (org_id = public.current_org_id());

-- ---------------------------------------------------------------- learning records (people data)
select pg_temp.org_read('gamification_settings'); select pg_temp.perm_write('gamification_settings','gamification.manage');
select pg_temp.org_read('badges');                 select pg_temp.perm_write('badges','gamification.manage');
select pg_temp.org_read('gamification_templates'); select pg_temp.perm_write('gamification_templates','gamification.manage');
create policy user_badges_read on public.user_badges for select to authenticated using (org_id = public.current_org_id());   -- badges are public recognition
create policy xp_ledger_read on public.xp_ledger for select to authenticated using (org_id = public.current_org_id() and user_id in (select public.visible_user_ids()));

create policy assignments_read on public.assignments for select to authenticated
  using (org_id = public.current_org_id() and (assigned_by = auth.uid() or (target_type = 'user' and target_id = auth.uid()) or public.has_perm('reports.view') or public.has_perm('settings.manage')));
create policy assignments_insert on public.assignments for insert to authenticated with check (
  org_id = public.current_org_id() and assigned_by = auth.uid() and public.has_perm('assign.content') and (
       (target_type = 'user' and public.can_view_user(target_id))
    or (target_type = 'unit' and target_id in (select public.manageable_unit_ids()))
    or (target_type in ('role','org') and public.has_perm('users.manage')))
  and case item_type
        when 'module' then exists (select 1 from public.modules where id = item_id and org_id = public.current_org_id())
        when 'catalogue' then exists (select 1 from public.catalogues where id = item_id and org_id = public.current_org_id())
        else exists (select 1 from public.learning_paths where id = item_id and org_id = public.current_org_id()) end);

create policy enrollment_rules_read on public.enrollment_rules for select to authenticated using (org_id = public.current_org_id() and (public.has_perm('settings.manage') or public.has_perm('reports.view')));
select pg_temp.perm_write('enrollment_rules','settings.manage');
create policy reminder_policies_read on public.reminder_policies for select to authenticated using (org_id = public.current_org_id());
select pg_temp.perm_write('reminder_policies','settings.manage');

create policy enrollments_read on public.enrollments for select to authenticated using (org_id = public.current_org_id() and user_id in (select public.visible_user_ids()));
create policy enrollments_admin on public.enrollments for update to authenticated
  using (org_id = public.current_org_id() and public.has_perm('settings.manage')) with check (org_id = public.current_org_id());
create policy module_attempts_read on public.module_attempts for select to authenticated using (org_id = public.current_org_id() and user_id in (select public.visible_user_ids()));
create policy quiz_responses_read on public.quiz_responses for select to authenticated using (org_id = public.current_org_id() and user_id in (select public.visible_user_ids()));
create policy module_feedback_read on public.module_feedback for select to authenticated
  using (org_id = public.current_org_id() and (user_id = auth.uid() or public.has_perm('reports.aggregate') or public.has_perm('content.create') or user_id in (select public.visible_user_ids())));
create policy module_feedback_write on public.module_feedback for insert to authenticated with check (org_id = public.current_org_id() and user_id = auth.uid());
create policy module_feedback_upd on public.module_feedback for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy recommendation_feedback_own on public.recommendation_feedback for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and org_id = public.current_org_id());

create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notification_prefs_own on public.notification_prefs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_tokens_own on public.push_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- reminder_log: no client access

-- ---------------------------------------------------------------- engagement
select pg_temp.org_read('teams');
create policy teams_write on public.teams for all to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('competitions.manage') or (public.has_perm('competitions.create') and (created_by = auth.uid() or captain_id = auth.uid()))))
  with check (org_id = public.current_org_id() and (public.has_perm('competitions.manage') or public.has_perm('competitions.create')));
select pg_temp.org_read('team_members');
create policy team_members_write on public.team_members for insert to authenticated
  with check (org_id = public.current_org_id() and exists (select 1 from public.teams t where t.id = team_id and t.org_id = public.current_org_id()
     and (public.has_perm('competitions.manage') or t.created_by = auth.uid() or t.captain_id = auth.uid()))
     and (public.has_perm('competitions.manage') or public.can_view_user(user_id)));
create policy team_members_delete on public.team_members for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.teams t where t.id = team_id and t.org_id = public.current_org_id()
     and (public.has_perm('competitions.manage') or t.created_by = auth.uid() or t.captain_id = auth.uid())));

create policy challenges_read on public.challenges for select to authenticated using (auth.uid() in (challenger_id, opponent_id) or (org_id = public.current_org_id() and public.has_perm('competitions.manage')));
create policy challenges_void on public.challenges for update to authenticated using (org_id = public.current_org_id() and public.has_perm('competitions.manage')) with check (status = 'void');

select pg_temp.org_read('competitions');
create policy competitions_insert on public.competitions for insert to authenticated with check (
  org_id = public.current_org_id() and created_by = auth.uid() and (
     public.has_perm('competitions.manage')
  or (public.has_perm('competitions.create') and kind in ('individual','team','unit') and scope_unit_id in (select public.manageable_unit_ids()))
  or (public.has_perm('competitions.create') and kind = 'team' and scope_unit_id is null)));
create policy competitions_update on public.competitions for update to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('competitions.manage') or created_by = auth.uid())) with check (org_id = public.current_org_id());
create policy competitions_delete on public.competitions for delete to authenticated
  using (org_id = public.current_org_id() and status in ('draft','scheduled') and (public.has_perm('competitions.manage') or created_by = auth.uid()));
create policy competition_teams_read on public.competition_teams for select to authenticated using (exists (select 1 from public.competitions c where c.id = competition_id and c.org_id = public.current_org_id()));
create policy competition_teams_write on public.competition_teams for all to authenticated
  using (exists (select 1 from public.competitions c where c.id = competition_id and c.org_id = public.current_org_id() and (public.has_perm('competitions.manage') or c.created_by = auth.uid())))
  with check (exists (select 1 from public.competitions c where c.id = competition_id and c.org_id = public.current_org_id() and (public.has_perm('competitions.manage') or c.created_by = auth.uid())));
create policy competition_participants_read on public.competition_participants for select to authenticated
  using (org_id = public.current_org_id() and (user_id = auth.uid() or public.has_perm('competitions.manage') or user_id in (select public.visible_user_ids())));
create policy competition_participants_void on public.competition_participants for update to authenticated
  using (org_id = public.current_org_id() and public.has_perm('competitions.manage')) with check (org_id = public.current_org_id());

create policy comments_read on public.comments for select to authenticated
  using (org_id = public.current_org_id() and (status = 'visible' or author_id = auth.uid() or public.has_perm('community.moderate')) and public.can_access_module(module_id));
create policy comments_insert on public.comments for insert to authenticated
  with check (org_id = public.current_org_id() and author_id = auth.uid() and public.can_access_module(module_id));
create policy comments_update on public.comments for update to authenticated
  using (org_id = public.current_org_id() and (author_id = auth.uid() or public.has_perm('community.moderate') or public.has_perm('content.create')))
  with check (org_id = public.current_org_id());
create policy comment_reactions_read on public.comment_reactions for select to authenticated
  using (exists (select 1 from public.comments c where c.id = comment_id and c.org_id = public.current_org_id()));
create policy comment_reports_insert on public.comment_reports for insert to authenticated with check (org_id = public.current_org_id() and reporter_id = auth.uid());
create policy comment_reports_read on public.comment_reports for select to authenticated using (org_id = public.current_org_id() and (reporter_id = auth.uid() or public.has_perm('community.moderate')));
create policy comment_reports_upd on public.comment_reports for update to authenticated using (org_id = public.current_org_id() and public.has_perm('community.moderate')) with check (org_id = public.current_org_id());
create policy posting_suspensions_mod on public.posting_suspensions for all to authenticated
  using (org_id = public.current_org_id() and public.has_perm('community.moderate')) with check (org_id = public.current_org_id() and public.has_perm('community.moderate'));

-- ---------------------------------------------------------------- platform
select pg_temp.org_read('workflow_definitions'); select pg_temp.perm_write('workflow_definitions','workflows.manage');
create policy workflow_definition_versions_read on public.workflow_definition_versions for select to authenticated using (org_id = public.current_org_id());
create policy workflow_definition_versions_ins on public.workflow_definition_versions for insert to authenticated with check (org_id = public.current_org_id() and public.has_perm('workflows.manage'));
create policy workflow_instances_read on public.workflow_instances for select to authenticated
  using (org_id = public.current_org_id() and (started_by = auth.uid() or public.has_perm('content.approve') or public.has_perm('content.create') or public.has_perm('workflows.manage')));
create policy workflow_tasks_read on public.workflow_tasks for select to authenticated
  using (org_id = public.current_org_id() and (public.can_act_on_task(workflow_tasks) or public.has_perm('workflows.manage') or public.has_perm('content.create')));
create policy workflow_events_read on public.workflow_events for select to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('content.approve') or public.has_perm('content.create') or public.has_perm('workflows.manage')));

create policy audit_logs_read on public.audit_logs for select to authenticated using (org_id = public.current_org_id() and public.has_perm('audit.view'));

create policy connectors_admin on public.connectors for all to authenticated
  using (org_id = public.current_org_id() and public.has_perm('connectors.manage')) with check (org_id = public.current_org_id() and public.has_perm('connectors.manage'));
create policy connector_runs_admin on public.connector_runs for select to authenticated using (org_id = public.current_org_id() and public.has_perm('connectors.manage'));
-- connector_secrets, event_outbox, challenge_keys, competition_keys, reminder_log: service role only

create policy ai_jobs_read on public.ai_jobs for select to authenticated using (org_id = public.current_org_id() and (created_by = auth.uid() or public.has_perm('ai.generate')));
create policy ai_jobs_insert on public.ai_jobs for insert to authenticated with check (org_id = public.current_org_id() and created_by = auth.uid() and public.has_perm('ai.generate'));

-- =====================================================================
-- Function privileges: revoke everything, then grant the safe surface.
-- =====================================================================
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.current_org_id(), public.is_super_admin(), public.has_perm(text), public.my_permissions(),
  public.visible_user_ids(), public.can_view_user(uuid), public.manageable_unit_ids(),
  public.audience_matches(jsonb, uuid), public.module_is_live(public.modules), public.can_access_module(uuid),
  public.can_act_on_task(public.workflow_tasks), public.competition_eligible(public.competitions, uuid),
  public.learner_safe_content(jsonb), public.safe_questions(jsonb), public.grade_answer(jsonb, jsonb), public.level_for_xp(uuid,int),
  public.get_learner_module(uuid), public.start_attempt(uuid), public.save_progress(uuid,text,text,int), public.submit_quiz(uuid,jsonb,int), public.answer_question(uuid,text,jsonb),
  public.enroll_self(text,uuid), public.register_session(uuid,boolean),
  public.create_challenge(uuid,uuid,uuid,int,int), public.respond_challenge(uuid,boolean), public.get_challenge(uuid), public.submit_challenge(uuid,jsonb,int),
  public.play_competition(uuid), public.submit_competition(uuid,jsonb,int), public.competition_standings(uuid),
  public.leaderboard(text,text,uuid,int,text,int), public.toggle_reaction(uuid,text), public.recommend_modules(int),
  public.log_event(text,text,text,text,jsonb), public.user_unit_ids(uuid),
  public.check_role_permission_grant(uuid,text), public.check_user_role_change(text,boolean,uuid,uuid,uuid,uuid,uuid), public.check_comment_allowed(uuid,uuid,uuid,uuid,text)
to authenticated;
grant execute on function public.public_branding(text) to anon, authenticated;
grant select on public.people_directory to authenticated;

-- user_unit_ids must not leak other people's units
create or replace function public.user_unit_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select unit_id from unit_memberships where user_id = p_user and valid_to is null and (p_user = auth.uid() or auth.uid() is null or public.can_view_user(p_user))
$$;

-- anon must never touch tables directly
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------- realtime & storage (Supabase-hosted only)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.competition_participants, public.challenges, public.comments;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('branding','branding', true), ('content','content', false), ('sources','sources', false), ('avatars','avatars', true)
      on conflict (id) do nothing;
    execute $p$create policy "branding public read" on storage.objects for select using (bucket_id in ('branding','avatars'))$p$;
    execute $p$create policy "branding admin write" on storage.objects for insert to authenticated with check (bucket_id = 'branding' and (storage.foldername(name))[1] = public.current_org_id()::text and public.has_perm('branding.manage'))$p$;
    execute $p$create policy "avatar own write" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "content org read" on storage.objects for select to authenticated using (bucket_id = 'content' and (storage.foldername(name))[1] = public.current_org_id()::text)$p$;
    execute $p$create policy "content author write" on storage.objects for insert to authenticated with check (bucket_id in ('content','sources') and (storage.foldername(name))[1] = public.current_org_id()::text and public.has_perm('content.create'))$p$;
    execute $p$create policy "sources author read" on storage.objects for select to authenticated using (bucket_id = 'sources' and (storage.foldername(name))[1] = public.current_org_id()::text and public.has_perm('content.create'))$p$;
  end if;
end $$;
