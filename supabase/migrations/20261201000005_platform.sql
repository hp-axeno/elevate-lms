-- =====================================================================
-- Elevate LMS — 0005 Platform: workflow engine, immutable audit trail,
-- connectors & event outbox, AI generation jobs.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Workflow engine (graph designed in the drag-and-drop console)
-- ---------------------------------------------------------------------
create table public.workflow_definitions (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  description text not null default '',
  entity_type text not null check (entity_type in ('module','catalogue','path','competition','announcement','role_grant')),
  graph       jsonb not null,               -- {nodes:[{id,type,data,position}], edges:[{id,source,target,label?}]}
  version_no  int not null default 1,
  is_active   boolean not null default false,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index workflow_one_active_uq on public.workflow_definitions (org_id, entity_type) where is_active;

create table public.workflow_definition_versions (
  id            uuid primary key default gen_random_uuid(),
  definition_id uuid not null references public.workflow_definitions(id) on delete cascade,
  org_id        uuid not null references public.organizations(id) on delete cascade,
  version_no    int not null,
  graph         jsonb not null,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  unique (definition_id, version_no)
);

create table public.workflow_instances (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  definition_id   uuid references public.workflow_definitions(id) on delete set null,
  definition_version int not null,
  graph           jsonb not null,           -- frozen copy: running instances are immune to later edits
  entity_type     text not null,
  entity_id       uuid not null,
  entity_label    text,
  status          text not null default 'running' check (status in ('running','approved','rejected','cancelled','error')),
  active_nodes    text[] not null default '{}',
  context         jsonb not null default '{}'::jsonb,
  started_by      uuid references public.profiles(id),
  started_at      timestamptz not null default now(),
  ended_at        timestamptz
);
create index on public.workflow_instances (entity_type, entity_id);

create table public.workflow_tasks (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  instance_id   uuid not null references public.workflow_instances(id) on delete cascade,
  node_id       text not null,
  title         text not null,
  assignee_type text not null check (assignee_type in ('role','user','submitter_manager')),
  assignee_role_key text,
  assignee_user_id  uuid references public.profiles(id),
  status        text not null default 'open' check (status in ('open','approved','rejected','changes_requested','cancelled')),
  decided_by    uuid references public.profiles(id),
  decided_at    timestamptz,
  comment       text,
  due_at        timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.workflow_tasks (org_id, status);

create table public.workflow_events (
  id          bigserial primary key,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  instance_id uuid not null references public.workflow_instances(id) on delete cascade,
  node_id     text,
  event       text not null,
  actor_id    uuid references public.profiles(id),
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

-- Is the current user an eligible assignee of a task?
create or replace function public.can_act_on_task(t public.workflow_tasks) returns boolean
language sql stable security definer set search_path = public as $$
  select t.org_id = current_org_id() and t.status = 'open' and (
       (t.assignee_type = 'user' and t.assignee_user_id = auth.uid())
    or (t.assignee_type = 'role' and exists (select 1 from user_roles ur join roles r on r.id = ur.role_id
                                              where ur.user_id = auth.uid() and r.key = t.assignee_role_key and r.is_active))
    or (t.assignee_type = 'submitter_manager' and exists (
          select 1 from workflow_instances i join reporting_lines rl on rl.employee_id = i.started_by and rl.valid_to is null
           where i.id = t.instance_id and rl.manager_id = auth.uid()))
    or is_super_admin())
$$;

-- ---------------------------------------------------------------------
-- Immutable audit trail
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id             bigserial primary key,
  org_id         uuid,
  actor_id       uuid,
  actor_email    text,
  action         text not null,           -- insert | update | delete | login | export | publish | approve | ...
  entity_type    text not null,
  entity_id      text,
  summary        text,
  old_data       jsonb,
  new_data       jsonb,
  changed_fields text[],
  ip             text,
  user_agent     text,
  created_at     timestamptz not null default now()
);
create index on public.audit_logs (org_id, created_at desc);
create index on public.audit_logs (org_id, entity_type, entity_id);
create index on public.audit_logs (org_id, actor_id);

create or replace function public.tg_audit_immutable() returns trigger
language plpgsql as $$
begin
  if current_setting('elevate.audit_retention', true) = 'on' and tg_op = 'DELETE' then return old; end if;
  raise exception 'Audit logs are immutable';
end $$;
create trigger audit_logs_immutable before update or delete on public.audit_logs for each row execute function public.tg_audit_immutable();

create or replace function public.request_header(p_name text) returns text
language sql stable as $$
  select nullif(current_setting('request.headers', true), '')::json->>p_name
$$;

create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb; v_changed text[]; v_org uuid; v_id text; v_actor uuid := auth.uid(); k text;
begin
  v_old := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  -- never store secrets or large blobs in the audit trail
  v_old := v_old - 'suspend_data'; v_new := v_new - 'suspend_data';
  if tg_op = 'UPDATE' then
    select array_agg(key) into v_changed from jsonb_each(v_new) n
     where n.value is distinct from v_old->n.key and key not in ('updated_at');
    if v_changed is null then return new; end if;
    -- gamification counters are recorded in xp_ledger; don't flood the audit trail
    if tg_table_name = 'profiles' and v_changed <@ array['xp','level','streak_days','best_streak','last_active_on','preferences'] then return new; end if;
    if tg_table_name = 'enrollments' and v_changed <@ array['status'] and v_new->>'status' = 'in_progress' then return new; end if;
  end if;
  v_org := coalesce((v_new->>'org_id')::uuid, (v_old->>'org_id')::uuid, case when tg_table_name = 'organizations' then coalesce((v_new->>'id')::uuid,(v_old->>'id')::uuid) end);
  v_id := coalesce(v_new->>'id', v_old->>'id', v_new->>'user_id', v_old->>'user_id', v_new->>'role_id', v_old->>'role_id');
  insert into audit_logs (org_id, actor_id, actor_email, action, entity_type, entity_id, old_data, new_data, changed_fields, ip, user_agent, summary)
  values (v_org, v_actor, (select email from profiles where id = v_actor), lower(tg_op), tg_table_name, v_id,
          v_old, v_new, v_changed,
          split_part(coalesce(request_header('x-forwarded-for'), request_header('x-real-ip'), ''), ',', 1),
          left(request_header('user-agent'), 300),
          case tg_table_name
            when 'profiles' then coalesce(v_new->>'email', v_old->>'email')
            when 'modules' then coalesce(v_new->>'title', v_old->>'title')
            when 'roles' then coalesce(v_new->>'name', v_old->>'name')
            else coalesce(v_new->>'name', v_new->>'title', v_old->>'name', v_old->>'title') end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations','org_branding','profiles','org_units','hierarchy_levels','unit_memberships','reporting_lines',
    'roles','role_permissions','user_roles','modules','module_versions','catalogues','catalogue_modules','learning_paths','path_catalogues',
    'assets','asset_versions','assignments','enrollment_rules','enrollments','gamification_settings','badges','gamification_templates',
    'competitions','teams','team_members','comments','comment_reports','posting_suspensions','workflow_definitions','workflow_tasks',
    'certifications','skills','announcements','job_aids','live_sessions','reminder_policies','user_badges','user_certifications']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.tg_audit()', t);
  end loop;
end $$;

-- Explicit business audit events from the app (login, export, AI generation, manager views of individual data).
create or replace function public.log_event(p_action text, p_entity_type text, p_entity_id text, p_summary text, p_detail jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into audit_logs (org_id, actor_id, actor_email, action, entity_type, entity_id, summary, new_data, ip, user_agent)
  select current_org_id(), auth.uid(), (select email from profiles where id = auth.uid()), p_action, p_entity_type, p_entity_id, p_summary, p_detail,
         split_part(coalesce(request_header('x-forwarded-for'),''), ',', 1), left(request_header('user-agent'),300)
  where auth.uid() is not null
$$;

-- ---------------------------------------------------------------------
-- Connectors & event outbox
-- ---------------------------------------------------------------------
create table public.connectors (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  type          text not null,      -- see src/lib/connectors/registry.ts
  name          text not null,
  config        jsonb not null default '{}'::jsonb,   -- non-secret settings only
  events        text[] not null default '{}',         -- subscribed domain events
  is_enabled    boolean not null default true,
  last_status   text,
  last_run_at   timestamptz,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Secrets live in a table with NO client policies: only the service role can read it.
create table public.connector_secrets (
  connector_id uuid primary key references public.connectors(id) on delete cascade,
  secrets      jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

create table public.connector_runs (
  id           bigserial primary key,
  org_id       uuid not null references public.organizations(id) on delete cascade,
  connector_id uuid not null references public.connectors(id) on delete cascade,
  event        text not null,
  status       text not null check (status in ('success','error','skipped')),
  duration_ms  int,
  detail       jsonb,
  created_at   timestamptz not null default now()
);
create index on public.connector_runs (connector_id, created_at desc);

create table public.event_outbox (
  id           bigserial primary key,
  org_id       uuid not null references public.organizations(id) on delete cascade,
  event        text not null,
  payload      jsonb not null,
  status       text not null default 'pending' check (status in ('pending','done','error')),
  attempts     int not null default 0,
  last_error   text,
  created_at   timestamptz not null default now(),
  processed_at timestamptz
);
create index on public.event_outbox (status, id) where status = 'pending';

create or replace function public.emit_event(p_org uuid, p_event text, p_payload jsonb) returns void
language sql security definer set search_path = public as $$
  insert into event_outbox (org_id, event, payload) select p_org, p_event, p_payload
   where exists (select 1 from connectors where org_id = p_org and is_enabled and p_event = any(events))
$$;

create or replace function public.tg_emit_domain_events() returns trigger
language plpgsql security definer set search_path = public as $$
-- PL/pgSQL prepares each expression lazily, so record fields are only referenced inside the branch for their table.
declare n jsonb := to_jsonb(new); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
begin
  if tg_table_name = 'module_attempts' then
    if n->>'success_status' <> 'unknown' and o->>'success_status' = 'unknown' then
      perform emit_event((n->>'org_id')::uuid, 'attempt.completed', jsonb_build_object('attempt_id', n->>'id', 'user_id', n->>'user_id',
        'user_email', (select email from profiles where id = (n->>'user_id')::uuid), 'module_id', n->>'module_id',
        'module_title', (select title from modules where id = (n->>'module_id')::uuid), 'success', n->>'success_status',
        'score_scaled', n->'score_scaled', 'duration_sec', n->'total_time_sec', 'completed_at', n->>'completed_at'));
    end if;
  elsif tg_table_name = 'enrollments' then
    if n->>'status' = 'completed' and o->>'status' <> 'completed' then
      perform emit_event((n->>'org_id')::uuid, 'enrollment.completed', n || jsonb_build_object('user_email', (select email from profiles where id = (n->>'user_id')::uuid)));
    end if;
  elsif tg_table_name = 'modules' then
    if n->>'status' = 'published' and o->>'status' <> 'published' then
      perform emit_event((n->>'org_id')::uuid, 'module.published', jsonb_build_object('module_id', n->>'id', 'title', n->>'title', 'topic', n->>'topic'));
    end if;
  elsif tg_table_name = 'user_certifications' then
    perform emit_event((n->>'org_id')::uuid, 'certification.issued', n || jsonb_build_object('user_email', (select email from profiles where id = (n->>'user_id')::uuid),
      'certification', (select name from certifications where id = (n->>'certification_id')::uuid)));
  elsif tg_table_name = 'profiles' then
    perform emit_event((n->>'org_id')::uuid, 'user.created', jsonb_build_object('user_id', n->>'id', 'email', n->>'email', 'full_name', n->>'full_name'));
  elsif tg_table_name = 'competitions' then
    if n->>'status' = 'ended' and o->>'status' <> 'ended' then
      perform emit_event((n->>'org_id')::uuid, 'competition.ended', jsonb_build_object('competition_id', n->>'id', 'name', n->>'name'));
    end if;
  end if;
  return new;
end $$;
create trigger ev_attempts after update on public.module_attempts for each row execute function public.tg_emit_domain_events();
create trigger ev_enrollments after update on public.enrollments for each row execute function public.tg_emit_domain_events();
create trigger ev_modules after update on public.modules for each row execute function public.tg_emit_domain_events();
create trigger ev_certs after insert on public.user_certifications for each row execute function public.tg_emit_domain_events();
create trigger ev_profiles after insert on public.profiles for each row execute function public.tg_emit_domain_events();
create trigger ev_competitions after update on public.competitions for each row execute function public.tg_emit_domain_events();

-- ---------------------------------------------------------------------
-- AI generation jobs (run in the background by /api/ai/jobs)
-- ---------------------------------------------------------------------
create table public.ai_jobs (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  kind          text not null default 'doc_to_course' check (kind in ('doc_to_course','regenerate_scene','regenerate_question','more_questions')),
  status        text not null default 'queued' check (status in ('queued','extracting','generating','packaging','done','error')),
  progress      int not null default 0,
  source_asset_id uuid references public.assets(id) on delete set null,
  source_name   text,
  options       jsonb not null default '{}'::jsonb,
  result_module_id uuid references public.modules(id) on delete set null,
  error         text,
  provider      text,
  timings       jsonb not null default '{}'::jsonb,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  finished_at   timestamptz
);
