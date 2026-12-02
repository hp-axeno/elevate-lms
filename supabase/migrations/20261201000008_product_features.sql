-- =====================================================================
-- Elevate LMS — 0008 Product features: SEO slugs, per-course gamification,
-- review workflows for every item type, notification templates (email, SMS,
-- WhatsApp, push), certificate templates, native SCORM player, global search.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Per-course gamification: bonus XP and a completion badge
-- ---------------------------------------------------------------------
alter table public.modules add column if not exists gamification jsonb not null default '{}'::jsonb;
-- {"bonus_xp": 50, "completion_badge_id": "uuid", "timer": true, "combos": true}

create or replace function public.course_completion_bonus(p_user uuid, p_module uuid) returns int
language plpgsql security definer set search_path = public as $$
declare g jsonb; v_xp int := 0; b badges; v_org uuid;
begin
  select gamification, org_id into g, v_org from modules where id = p_module;
  if coalesce((g->>'bonus_xp')::int, 0) > 0 then
    v_xp := award_xp(p_user, (g->>'bonus_xp')::int, 'Course bonus', 'module', p_module);
  end if;
  if nullif(g->>'completion_badge_id', '') is not null then
    select * into b from badges where id = (g->>'completion_badge_id')::uuid and org_id = v_org and is_active;
    if b.id is not null and not exists (select 1 from user_badges where user_id = p_user and badge_id = b.id) then
      insert into user_badges (user_id, badge_id, org_id) values (p_user, b.id, v_org);
      perform notify(p_user, 'badge', 'Badge unlocked: ' || b.name, b.description, '/me', '{in_app,push}');
      if b.xp_reward > 0 then v_xp := v_xp + award_xp(p_user, b.xp_reward, 'Badge: ' || b.name, 'badge', b.id); end if;
    end if;
  end if;
  return v_xp;
end $$;

-- ---------------------------------------------------------------------
-- Catalogues and paths start as drafts and go through review like courses
-- ---------------------------------------------------------------------
alter table public.catalogues drop constraint if exists catalogues_status_check;
alter table public.catalogues add constraint catalogues_status_check check (status in ('draft','in_review','approved','published','archived'));
alter table public.learning_paths drop constraint if exists learning_paths_status_check;
alter table public.learning_paths add constraint learning_paths_status_check check (status in ('draft','in_review','approved','published','archived'));
alter table public.catalogues alter column status set default 'draft';
alter table public.learning_paths alter column status set default 'draft';

create or replace function public.tg_publish_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated','anon') then return new; end if;   -- workflow engine / service
  if new.status is distinct from old.status and new.status in ('approved','published') and not public.has_perm('content.publish') then
    raise exception 'Publishing requires approval through a workflow';
  end if;
  return new;
end $$;
create trigger catalogues_publish_guard before update on public.catalogues for each row execute function public.tg_publish_guard();
create trigger paths_publish_guard before update on public.learning_paths for each row execute function public.tg_publish_guard();

-- ---------------------------------------------------------------------
-- Workflows: several per item type, one default; more item types
-- ---------------------------------------------------------------------
drop index if exists public.workflow_one_active_uq;
alter table public.workflow_definitions add column if not exists is_default boolean not null default false;
create unique index if not exists workflow_default_uq on public.workflow_definitions (org_id, entity_type) where is_default;
alter table public.workflow_definitions drop constraint if exists workflow_definitions_entity_type_check;
alter table public.workflow_definitions add constraint workflow_definitions_entity_type_check check (entity_type in
  ('module','catalogue','path','competition','announcement','role_grant','certificate_template','notification_template','gamification_template','any'));

insert into public.permissions (code, category, label, description, admin_only) values
  ('templates.manage', 'Administration', 'Manage templates', 'Notification and certificate templates', false)
on conflict (code) do nothing;
insert into public.role_permissions (role_id, permission_code)
  select id, 'templates.manage' from public.roles where key = 'admin' on conflict do nothing;

-- ---------------------------------------------------------------------
-- Notification channels: SMS & WhatsApp, templates per event and channel
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists whatsapp_opt_in boolean not null default false;
alter table public.notifications add column if not exists sms_status text check (sms_status in ('pending','sent','failed','skipped'));
alter table public.notifications add column if not exists whatsapp_status text check (whatsapp_status in ('pending','sent','failed','skipped'));
alter table public.notification_prefs add column if not exists sms boolean not null default true;
alter table public.notification_prefs add column if not exists whatsapp boolean not null default true;
create index if not exists notifications_sms_pending on public.notifications (sms_status) where sms_status = 'pending';
create index if not exists notifications_wa_pending on public.notifications (whatsapp_status) where whatsapp_status = 'pending';

create table public.notification_templates (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references public.organizations(id) on delete cascade,
  kind               text not null,                    -- event key, e.g. mandatory_reminder
  channel            text not null check (channel in ('email','sms','whatsapp','push','in_app')),
  name               text not null,
  subject            text not null default '',
  body               text not null default '',
  provider_template  text,                              -- WhatsApp: approved template name
  language           text not null default 'en',
  is_enabled         boolean not null default true,
  status             text not null default 'draft' check (status in ('draft','in_review','approved','published','archived')),
  published_subject  text,
  published_body     text,
  published_provider_template text,
  published_at       timestamptz,
  created_by         uuid references public.profiles(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (org_id, kind, channel)
);

create or replace function public.tg_template_versioning() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_table_name = 'notification_templates' then
    if tg_op = 'UPDATE' and old.status = 'published' and new.status = old.status
       and (new.body <> old.body or new.subject <> old.subject or coalesce(new.provider_template,'') <> coalesce(old.provider_template,'')) then
      new.status := 'draft';   -- edits to a live template need review again; the published copy stays in use
    end if;
    if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
      if current_user in ('authenticated','anon') and not (public.has_perm('content.publish')) then raise exception 'Publishing requires approval through a workflow'; end if;
      new.published_subject := new.subject; new.published_body := new.body; new.published_provider_template := new.provider_template; new.published_at := now();
    end if;
  else
    if tg_op = 'UPDATE' and old.status = 'published' and new.status = old.status
       and (new.config::text <> old.config::text or new.fields::text <> old.fields::text) then
      new.status := 'draft';
    end if;
    if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
      if current_user in ('authenticated','anon') and not (public.has_perm('content.publish')) then raise exception 'Publishing requires approval through a workflow'; end if;
      new.published_config := new.config; new.published_fields := new.fields; new.published_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger notification_templates_versioning before insert or update on public.notification_templates for each row execute function public.tg_template_versioning();

-- notify(): org templates can switch on extra channels (SMS, WhatsApp, email, push) per event.
create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text,
                                         p_channels text[] default '{in_app}', p_mandatory boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_pref notification_prefs; v_ch text[] := p_channels; v_org uuid; v_extra text[];
begin
  select org_id into v_org from profiles where id = p_user and status = 'active';
  if v_org is null then return null; end if;
  select coalesce(array_agg(channel), '{}') into v_extra from notification_templates
   where org_id = v_org and kind = p_kind and is_enabled and published_body is not null and channel <> 'in_app';
  v_ch := array(select distinct unnest(v_ch || v_extra));
  if not p_mandatory then
    select * into v_pref from notification_prefs where user_id = p_user and kind = p_kind;
    if found then
      if not v_pref.email then v_ch := array_remove(v_ch, 'email'); end if;
      if not v_pref.push  then v_ch := array_remove(v_ch, 'push');  end if;
      if not v_pref.sms   then v_ch := array_remove(v_ch, 'sms');   end if;
      if not v_pref.whatsapp then v_ch := array_remove(v_ch, 'whatsapp'); end if;
      if not v_pref.in_app then v_ch := array_remove(v_ch, 'in_app'); end if;
    end if;
  end if;
  if coalesce(array_length(v_ch,1),0) = 0 then return null; end if;
  insert into notifications (org_id, user_id, kind, title, body, link, channels, is_mandatory, email_status, push_status, sms_status, whatsapp_status)
  values (v_org, p_user, p_kind, p_title, coalesce(p_body,''), p_link, v_ch, p_mandatory,
          case when 'email' = any(v_ch) then 'pending' end, case when 'push' = any(v_ch) then 'pending' end,
          case when 'sms' = any(v_ch) then 'pending' end, case when 'whatsapp' = any(v_ch) then 'pending' end)
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Certificate templates (designed or uploaded PDF / image background)
-- ---------------------------------------------------------------------
create table public.certificate_templates (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations(id) on delete cascade,
  name             text not null,
  kind             text not null default 'designed' check (kind in ('designed','background')),
  page_size        text not null default 'A4_landscape' check (page_size in ('A4_landscape','A4_portrait','Letter_landscape','Letter_portrait')),
  config           jsonb not null default '{}'::jsonb,   -- designed layout: colours, texts, signatory, logo
  fields           jsonb not null default '[]'::jsonb,   -- background layout: [{key,x,y,size,color,align,font}]
  background_mime  text,
  status           text not null default 'draft' check (status in ('draft','in_review','approved','published','archived')),
  published_config jsonb,
  published_fields jsonb,
  published_at     timestamptz,
  is_default       boolean not null default false,
  created_by       uuid references public.profiles(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index certificate_templates_default_uq on public.certificate_templates (org_id) where is_default;
create trigger certificate_templates_versioning before insert or update on public.certificate_templates for each row execute function public.tg_template_versioning();

create table public.certificate_template_files (
  template_id uuid primary key references public.certificate_templates(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  mime        text not null,
  data_base64 text not null,
  size_bytes  int not null,
  published_mime text,
  published_data_base64 text,          -- copy taken when the template is approved; issued certificates use it
  updated_at  timestamptz not null default now()
);
create or replace function public.tg_certificate_file_snapshot() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    update certificate_template_files set published_mime = mime, published_data_base64 = data_base64 where template_id = new.id;
  end if;
  return new;
end $$;
create trigger certificate_templates_file_snapshot after insert or update of status on public.certificate_templates for each row execute function public.tg_certificate_file_snapshot();

alter table public.certifications add column if not exists template_id uuid references public.certificate_templates(id) on delete set null;
alter table public.gamification_templates add column if not exists status text not null default 'published' check (status in ('draft','in_review','approved','published','archived'));

-- ---------------------------------------------------------------------
-- Native SCORM 1.2 / 2004 player
-- ---------------------------------------------------------------------
create table public.scorm_packages (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  module_id     uuid references public.modules(id) on delete cascade,
  version       text not null check (version in ('1.2','2004')),
  title         text not null,
  launch_href   text not null,
  launch_params text,
  scos          jsonb not null default '[]'::jsonb,   -- [{identifier,title,href}]
  mastery_score numeric,
  storage       text not null default 'database' check (storage in ('supabase','database')),
  file_count    int not null default 0,
  size_bytes    bigint not null default 0,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now()
);
create table public.scorm_files (
  package_id uuid not null references public.scorm_packages(id) on delete cascade,
  path       text not null,
  mime       text not null,
  data       bytea,               -- null when stored in Supabase Storage
  primary key (package_id, path)
);
alter table public.module_attempts add column if not exists cmi jsonb;
alter table public.modules drop constraint if exists modules_module_type_check;
alter table public.modules add constraint modules_module_type_check check (module_type in ('lesson','scenario','case_study','quiz_only','ai_generated','live','scorm'));

-- Chunked upload target (service role only): appends base64 data to a package file.
create or replace function public.scorm_append_file(p_package uuid, p_path text, p_mime text, p_chunk text, p_first boolean)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_first then
    insert into scorm_files (package_id, path, mime, data) values (p_package, p_path, p_mime, decode(p_chunk, 'base64'))
    on conflict (package_id, path) do update set data = excluded.data, mime = excluded.mime;
  else
    update scorm_files set data = data || decode(p_chunk, 'base64') where package_id = p_package and path = p_path;
  end if;
  select octet_length(data) into n from scorm_files where package_id = p_package and path = p_path;
  return n;
end $$;

create or replace function public.can_access_scorm_package(p_package uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from scorm_packages p where p.id = p_package and p.org_id = current_org_id()
     and (p.module_id is null and (has_perm('content.create') or has_perm('content.approve')) or can_access_module(p.module_id)))
$$;

create or replace function public.scorm_launch(p_module uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a module_attempts; m modules; pkg scorm_packages; v module_versions; p profiles;
begin
  if not can_access_module(p_module) then raise exception 'You do not have access to this course' using errcode = '42501'; end if;
  select * into m from modules where id = p_module;
  select * into v from module_versions where id = coalesce(m.published_version_id, m.draft_version_id);
  select * into pkg from scorm_packages where id = (v.content->'scorm'->>'package_id')::uuid;
  if pkg.id is null then raise exception 'This course has no SCORM package'; end if;
  a := start_attempt(p_module);
  select * into p from profiles where id = auth.uid();
  return jsonb_build_object('attempt_id', a.id, 'attempt_no', a.attempt_no, 'version', pkg.version, 'package_id', pkg.id,
    'launch', pkg.launch_href || coalesce(pkg.launch_params, ''), 'scos', pkg.scos, 'title', pkg.title,
    'mastery_score', coalesce(pkg.mastery_score, m.pass_mark), 'entry', case when a.suspend_data is not null or a.location is not null then 'resume' else 'ab-initio' end,
    'location', a.location, 'suspend_data', a.suspend_data, 'cmi', coalesce(a.cmi, '{}'::jsonb),
    'learner_id', p.id, 'learner_name', p.full_name, 'passed', module_passed(auth.uid(), p_module));
end $$;

-- Persists runtime data sent by the player. Completion/success follow the SCO, as in any SCORM LMS.
create or replace function public.scorm_commit(p_attempt uuid, p_data jsonb, p_session_sec int default 0, p_finish boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a module_attempts; m modules; pkg scorm_packages; v_completion text; v_success text; v_raw numeric; v_min numeric; v_max numeric;
        v_scaled numeric; v_passed boolean := false; v_was_passed boolean; v_xp int := 0; i jsonb; v_mastery numeric;
begin
  select * into a from module_attempts where id = p_attempt and user_id = auth.uid() for update;
  if a.id is null then raise exception 'Attempt not found'; end if;
  select * into m from modules where id = a.module_id;
  select p.* into pkg from scorm_packages p join module_versions v on (v.content->'scorm'->>'package_id')::uuid = p.id where v.id = a.version_id;
  v_was_passed := a.success_status = 'passed';
  v_completion := case lower(coalesce(p_data->>'completion','')) when 'completed' then 'completed' else 'incomplete' end;
  v_success := case lower(coalesce(p_data->>'success','')) when 'passed' then 'passed' when 'failed' then 'failed' else 'unknown' end;
  v_raw := nullif(p_data->>'score_raw','')::numeric; v_min := nullif(p_data->>'score_min','')::numeric;
  v_max := nullif(p_data->>'score_max','')::numeric; v_scaled := nullif(p_data->>'score_scaled','')::numeric;
  if v_scaled is null and v_raw is not null then v_scaled := round(v_raw / nullif(coalesce(v_max, 100), 0), 4); end if;
  v_mastery := coalesce(pkg.mastery_score, null);
  if v_success = 'unknown' and v_mastery is not null and v_raw is not null and v_completion = 'completed' then
    v_success := case when v_raw >= v_mastery then 'passed' else 'failed' end;
  end if;
  v_passed := v_success = 'passed' or (v_success = 'unknown' and v_completion = 'completed' and v_mastery is null);
  update module_attempts set
     completion_status = case when v_passed then 'completed' else v_completion end,
     success_status = case when v_was_passed or v_passed then 'passed' else v_success end,
     score_raw = coalesce(v_raw, score_raw), score_min = coalesce(v_min, score_min), score_max = coalesce(v_max, score_max), score_scaled = coalesce(v_scaled, score_scaled),
     location = left(coalesce(p_data->>'location', location), 1000), suspend_data = left(coalesce(p_data->>'suspend_data', suspend_data), 64000),
     cmi = coalesce(p_data->'raw', cmi),
     total_time_sec = total_time_sec + greatest(least(coalesce(p_session_sec,0), 14400), 0),
     completed_at = case when v_passed or v_completion = 'completed' then coalesce(completed_at, now()) else completed_at end,
     updated_at = now()
   where id = a.id;
  for i in select * from jsonb_array_elements(coalesce(p_data->'interactions','[]'::jsonb)) loop
    if not exists (select 1 from quiz_responses where attempt_id = a.id and question_id = i->>'id') and i->>'id' is not null then
      insert into quiz_responses (org_id, attempt_id, user_id, module_id, question_id, topic, response, is_correct)
      values (a.org_id, a.id, a.user_id, a.module_id, left(i->>'id', 200), m.topic, i->'response', lower(coalesce(i->>'result','')) = 'correct');
    end if;
  end loop;
  if v_passed and not v_was_passed then
    if not exists (select 1 from module_attempts where user_id = a.user_id and module_id = m.id and success_status = 'passed' and id <> a.id) then
      v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'module_complete'), 'Completed: ' || m.title, 'module', m.id);
      if v_scaled >= 1 then v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'perfect_score'), 'Perfect score', 'module', m.id); end if;
      v_xp := v_xp + course_completion_bonus(a.user_id, m.id);
      if exists (select 1 from enrollments where user_id = a.user_id and is_mandatory and item_type='module' and item_id = m.id and (due_at is null or due_at >= now())) then
        v_xp := v_xp + award_xp(a.user_id, points_for(a.org_id,'mandatory_on_time'), 'Mandatory on time', 'module', m.id);
      end if;
    end if;
    perform refresh_completions(a.user_id);
    perform notify(a.user_id, 'quiz_result', 'Completed: ' || m.title, 'Great work. Your result has been recorded.', content_url('module', m.id), '{in_app}');
    perform evaluate_badges(a.user_id);
  end if;
  if p_finish then perform touch_streak(a.user_id); end if;
  return jsonb_build_object('passed', v_passed or v_was_passed, 'completion', v_completion, 'success', v_success, 'xp_earned', v_xp,
    'profile', (select jsonb_build_object('xp', xp, 'level', level) from profiles where id = a.user_id));
end $$;

-- ---------------------------------------------------------------------
-- Global search (security invoker: every result passes the caller's RLS)
-- ---------------------------------------------------------------------
create or replace function public.global_search(p_q text, p_limit int default 6)
returns table (kind text, id uuid, title text, subtitle text, url text)
language plpgsql stable security invoker set search_path = public as $$
declare q text := '%' || replace(replace(trim(coalesce(p_q,'')), '%', ''), '_', '') || '%'; author boolean := has_perm('content.create');
begin
  if length(trim(coalesce(p_q,''))) < 2 then return; end if;
  return query select 'course'::text, m.id, m.title, coalesce(m.topic,'') || ' · ' || m.duration_min || ' min' || case when m.status <> 'published' then ' · ' || m.status else '' end,
      case when m.status = 'published' then '/learn/courses/' || m.slug else '/studio/modules/' || m.id end
    from modules m where (m.title ilike q or m.description ilike q or m.topic ilike q or array_to_string(m.tags, ' ') ilike q)
      and (m.status = 'published' or author) and m.status <> 'archived' order by (m.title ilike q) desc, m.title limit p_limit;
  return query select 'catalogue'::text, c.id, c.title, trim(coalesce(c.code,'') || ' catalogue' || case when c.status <> 'published' then ' · ' || c.status else '' end),
      case when c.status = 'published' then '/learn/catalogues/' || c.slug else '/studio/catalogues/' || c.id end
    from catalogues c where (c.title ilike q or c.description ilike q or c.code ilike q) and (c.status = 'published' or author) and c.status <> 'archived' order by c.title limit p_limit;
  return query select 'path'::text, p.id, p.title, trim(coalesce(p.code,'') || ' learning path' || case when p.status <> 'published' then ' · ' || p.status else '' end),
      case when p.status = 'published' then '/learn/paths/' || p.slug else '/studio/paths/' || p.id end
    from learning_paths p where (p.title ilike q or p.description ilike q or p.code ilike q) and (p.status = 'published' or author) and p.status <> 'archived' order by p.title limit p_limit;
  return query select 'session'::text, s.id, s.title, 'Live session · ' || to_char(s.starts_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'), '/sessions'
    from live_sessions s where s.title ilike q and s.ends_at > now() order by s.starts_at limit p_limit;
  return query select 'competition'::text, c.id, c.name, initcap(c.status) || ' competition', '/compete/competition/' || c.id
    from competitions c where c.name ilike q and c.status <> 'void' order by c.starts_at desc limit p_limit;
  return query select 'job_aid'::text, j.id, j.title, 'Job aid', coalesce(j.url, '/learn')
    from job_aids j where j.title ilike q or j.description ilike q limit p_limit;
  return query select 'person'::text, d.id, d.full_name, coalesce(d.job_title,'') || coalesce(' · ' || d.unit_name, ''),
      case when has_perm('reports.view') and d.id in (select visible_user_ids()) then '/team/' || d.id else '/compete' end
    from people_directory d where d.full_name ilike q order by d.full_name limit p_limit;
end $$;

-- ---------------------------------------------------------------------
-- RLS for new tables & function privileges
-- ---------------------------------------------------------------------
alter table public.notification_templates enable row level security;
alter table public.certificate_templates enable row level security;
alter table public.certificate_template_files enable row level security;
alter table public.scorm_packages enable row level security;
alter table public.scorm_files enable row level security;

create policy notification_templates_read on public.notification_templates for select to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('templates.manage') or public.has_perm('settings.manage') or public.has_perm('content.approve')));
create policy notification_templates_write on public.notification_templates for all to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('templates.manage') or public.has_perm('settings.manage')))
  with check (org_id = public.current_org_id() and (public.has_perm('templates.manage') or public.has_perm('settings.manage')));

create policy certificate_templates_read on public.certificate_templates for select to authenticated using (org_id = public.current_org_id());
create policy certificate_templates_write on public.certificate_templates for all to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('templates.manage') or public.has_perm('content.create')))
  with check (org_id = public.current_org_id() and (public.has_perm('templates.manage') or public.has_perm('content.create')));
create policy certificate_template_files_rw on public.certificate_template_files for all to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('templates.manage') or public.has_perm('content.create')))
  with check (org_id = public.current_org_id() and (public.has_perm('templates.manage') or public.has_perm('content.create')));

create policy scorm_packages_read on public.scorm_packages for select to authenticated using (org_id = public.current_org_id());
-- scorm_files: service role only (served through the authenticated /scorm route)

do $$
declare t text;
begin
  foreach t in array array['notification_templates','certificate_templates','scorm_packages'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.tg_audit()', t);
  end loop;
end $$;

revoke execute on function public.scorm_append_file(uuid, text, text, text, boolean), public.course_completion_bonus(uuid, uuid), public.tg_set_slug(), public.tg_publish_guard(), public.tg_template_versioning(), public.tg_certificate_file_snapshot() from public, anon, authenticated;
grant execute on function public.slugify(text), public.content_url(text, uuid), public.can_access_scorm_package(uuid), public.scorm_launch(uuid),
  public.scorm_commit(uuid, jsonb, int, boolean), public.global_search(text, int) to authenticated;
revoke execute on function public.notify(uuid, text, text, text, text, text[], boolean) from public, anon, authenticated;

-- Public certificate verification (anyone with the certificate number can confirm it is genuine)
create or replace function public.verify_certificate(p_no text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('certificate_no', uc.certificate_no, 'learner', p.full_name, 'certification', c.name, 'issued_at', uc.issued_at,
         'expires_at', uc.expires_at, 'valid', uc.expires_at is null or uc.expires_at > now(), 'organisation', o.name)
    from user_certifications uc join certifications c on c.id = uc.certification_id join profiles p on p.id = uc.user_id join organizations o on o.id = uc.org_id
   where uc.certificate_no = upper(trim(p_no))
$$;
grant execute on function public.verify_certificate(text) to anon, authenticated;
