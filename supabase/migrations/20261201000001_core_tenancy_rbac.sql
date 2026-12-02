-- =====================================================================
-- Elevate LMS — 0001 Core: tenancy, branding, flexible hierarchy, RBAC
-- Every table is tenant-scoped (org_id) and protected by RLS (see 0006).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tenancy & white-label branding
-- ---------------------------------------------------------------------
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,48}$'),
  status      text not null default 'active' check (status in ('active','suspended')),
  settings    jsonb not null default '{}'::jsonb,   -- locale, timezone, quiet hours, feature flags
  created_at  timestamptz not null default now()
);

-- Every visual decision is data, editable from Admin > Branding.
create table public.org_branding (
  org_id          uuid primary key references public.organizations(id) on delete cascade,
  product_name    text not null default 'Elevate',
  logo_url        text,
  logo_dark_url   text,
  favicon_url     text,
  login_image_url text,
  colors          jsonb not null default '{}'::jsonb,
  dark_colors     jsonb not null default '{}'::jsonb,
  font_heading    text not null default 'system-ui',
  font_body       text not null default 'system-ui',
  font_css_url    text,                -- e.g. a Google Fonts or self-hosted @font-face stylesheet
  heading_case    text not null default 'uppercase' check (heading_case in ('uppercase','none')),
  radius_px       int  not null default 3 check (radius_px between 0 and 24),
  motion          text not null default 'expressive' check (motion in ('expressive','subtle','none')),
  dark_mode       text not null default 'user' check (dark_mode in ('user','light','dark')),
  terminology     jsonb not null default '{}'::jsonb,  -- {"customer":"client","module":"module",...}
  custom_css      text,
  email_from_name text,
  updated_at      timestamptz not null default now(),
  updated_by      uuid
);

-- ---------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  org_id          uuid not null references public.organizations(id) on delete cascade,
  email           text not null,
  full_name       text not null default '',
  avatar_url      text,
  job_title       text,
  employee_code   text,
  external_id     text,                -- id in HRIS / SCIM
  locale          text not null default 'en',
  status          text not null default 'active' check (status in ('active','deactivated','invited')),
  is_super_admin  boolean not null default false,  -- platform operator across tenants
  xp              int not null default 0,
  level           int not null default 1,
  streak_days     int not null default 0,
  best_streak     int not null default 0,
  last_active_on  date,
  preferences     jsonb not null default '{"celebrations":true,"sound":false,"haptics":false,"reduce_motion":false,"theme":"system"}'::jsonb,
  deactivated_at  timestamptz,
  created_at      timestamptz not null default now(),
  unique (org_id, email)
);
create index on public.profiles (org_id);

-- ---------------------------------------------------------------------
-- Flexible hierarchy: any depth, configurable level names.
-- org_unit_closure is maintained by triggers for O(1) subtree checks.
-- ---------------------------------------------------------------------
create table public.hierarchy_levels (
  id      uuid primary key default gen_random_uuid(),
  org_id  uuid not null references public.organizations(id) on delete cascade,
  depth   int  not null check (depth >= 0),
  name    text not null,
  unique (org_id, depth)
);

create table public.org_units (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  parent_id   uuid references public.org_units(id) on delete restrict,
  name        text not null,
  code        text,
  depth       int not null default 0,
  brand_tags  text[] not null default '{}',
  status      text not null default 'active' check (status in ('active','closed')),
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz,
  unique (org_id, code)
);
create index on public.org_units (org_id, parent_id);

create table public.org_unit_closure (
  ancestor_id   uuid not null references public.org_units(id) on delete cascade,
  descendant_id uuid not null references public.org_units(id) on delete cascade,
  distance      int  not null,
  primary key (ancestor_id, descendant_id)
);
create index on public.org_unit_closure (descendant_id);

create or replace function public.tg_org_unit_closure() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_parent_org uuid;
begin
  if tg_op = 'INSERT' then
    if new.parent_id is not null then
      select org_id into v_parent_org from org_units where id = new.parent_id;
      if v_parent_org is distinct from new.org_id then
        raise exception 'Parent unit belongs to another organisation';
      end if;
    end if;
    insert into org_unit_closure values (new.id, new.id, 0);
    insert into org_unit_closure (ancestor_id, descendant_id, distance)
      select c.ancestor_id, new.id, c.distance + 1 from org_unit_closure c where c.descendant_id = new.parent_id;
    update org_units set depth = coalesce((select max(distance) from org_unit_closure where descendant_id = new.id),0) where id = new.id;
    return new;
  elsif tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id then
    -- prevent cycles
    if new.parent_id is not null and exists (select 1 from org_unit_closure where ancestor_id = new.id and descendant_id = new.parent_id) then
      raise exception 'Cannot move a unit beneath its own descendant';
    end if;
    -- detach subtree
    delete from org_unit_closure c
     where c.descendant_id in (select descendant_id from org_unit_closure where ancestor_id = new.id)
       and c.ancestor_id not in (select descendant_id from org_unit_closure where ancestor_id = new.id);
    -- re-attach
    insert into org_unit_closure (ancestor_id, descendant_id, distance)
      select p.ancestor_id, s.descendant_id, p.distance + s.distance + 1
        from org_unit_closure p, org_unit_closure s
       where p.descendant_id = new.parent_id and s.ancestor_id = new.id;
    update org_units u set depth = (select max(distance) from org_unit_closure where descendant_id = u.id)
     where u.id in (select descendant_id from org_unit_closure where ancestor_id = new.id);
  end if;
  return new;
end $$;
create trigger org_units_closure_ins after insert on public.org_units for each row execute function public.tg_org_unit_closure();
create trigger org_units_closure_upd after update of parent_id on public.org_units for each row execute function public.tg_org_unit_closure();

-- Position(s) of a person in the structure; effective-dated so history survives moves.
create table public.unit_memberships (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  unit_id     uuid not null references public.org_units(id) on delete cascade,
  is_primary  boolean not null default true,
  valid_from  date not null default current_date,
  valid_to    date,
  created_at  timestamptz not null default now()
);
create index on public.unit_memberships (user_id) where valid_to is null;
create index on public.unit_memberships (unit_id) where valid_to is null;

-- Multi-manager linkage (solid, dotted, functional ...). Effective-dated.
create table public.reporting_lines (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  employee_id   uuid not null references public.profiles(id) on delete cascade,
  manager_id    uuid not null references public.profiles(id) on delete cascade,
  relation_type text not null default 'solid' check (relation_type in ('solid','dotted','functional','project')),
  valid_from    date not null default current_date,
  valid_to      date,
  created_at    timestamptz not null default now(),
  check (employee_id <> manager_id)
);
create unique index reporting_lines_active_uq on public.reporting_lines (employee_id, manager_id) where valid_to is null;
create index on public.reporting_lines (manager_id) where valid_to is null;

-- ---------------------------------------------------------------------
-- RBAC: a fixed permission catalogue, custom roles, scoped assignments.
-- ---------------------------------------------------------------------
create table public.permissions (
  code        text primary key,
  category    text not null,
  label       text not null,
  description text not null default '',
  admin_only  boolean not null default false   -- can never be granted to a non-system role
);

insert into public.permissions (code, category, label, description, admin_only) values
 ('learning.self',          'Learning',     'Learn',                    'Take assigned and self-selected learning', false),
 ('content.create',         'Content',      'Create content',           'Create and edit modules, catalogues and paths', false),
 ('content.approve',        'Content',      'Approve content',          'Act on review and approval tasks', false),
 ('content.publish',        'Content',      'Publish content',          'Publish or recall approved content', false),
 ('content.archive',        'Content',      'Archive content',          'Archive and restore content', false),
 ('ai.generate',            'Content',      'Use AI course engine',     'Generate modules and quizzes from documents', false),
 ('assign.content',         'Assignments',  'Assign learning',          'Assign learning within data scope', false),
 ('competitions.create',    'Engagement',   'Create competitions',      'Create team / unit competitions within scope', false),
 ('competitions.manage',    'Engagement',   'Manage all competitions',  'Create, void and close any competition', false),
 ('community.moderate',     'Engagement',   'Moderate community',       'Hide, restore and pin comments', false),
 ('reports.view',           'Insights',     'View reports',             'View dashboards for people within data scope', false),
 ('reports.aggregate',      'Insights',     'View aggregate analytics', 'Content-level analytics without individual data', false),
 ('reports.export',         'Insights',     'Export reports',           'Download CSV / PDF', false),
 ('gamification.manage',    'Engagement',   'Manage gamification',      'Points, badges, levels and templates', false),
 ('announcements.manage',   'Engagement',   'Manage announcements',     'Publish announcements and job aids', false),
 ('sessions.manage',        'Learning',     'Manage live sessions',     'Schedule instructor-led sessions and mark attendance', false),
 ('users.manage',           'Administration','Manage users',            'Create, import, deactivate users', true),
 ('hierarchy.manage',       'Administration','Manage hierarchy',        'Units, levels, manager links', true),
 ('roles.manage',           'Administration','Manage roles',            'Create roles and assign them', true),
 ('branding.manage',        'Administration','Manage branding',         'Colours, logos, fonts, terminology', true),
 ('connectors.manage',      'Administration','Manage connectors',       'Configure integrations and secrets', true),
 ('workflows.manage',       'Administration','Manage workflows',        'Design approval workflows', true),
 ('audit.view',             'Administration','View audit logs',         'Search the immutable audit trail', false),
 ('settings.manage',        'Administration','Manage settings',         'Reminder policies, enrolment rules, org settings', true);

create table public.roles (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  key             text not null,
  name            text not null,
  description     text not null default '',
  -- self: only own data; reports: recursive reporting lines; unit: assigned unit subtree; org: whole tenant
  data_scope      text not null default 'self' check (data_scope in ('self','reports','unit','org')),
  is_system       boolean not null default false,
  is_active       boolean not null default true,
  level_depth     int,           -- optional link to hierarchy level
  default_path_id uuid,          -- FK added in 0002
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (org_id, key)
);

create table public.role_permissions (
  role_id         uuid not null references public.roles(id) on delete cascade,
  permission_code text not null references public.permissions(code),
  primary key (role_id, permission_code)
);

create table public.user_roles (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  role_id       uuid not null references public.roles(id) on delete restrict,
  scope_unit_id uuid references public.org_units(id) on delete cascade, -- null = user's own unit(s)
  granted_by    uuid references public.profiles(id),
  granted_at    timestamptz not null default now(),
  expires_at    timestamptz
);
create unique index user_roles_uq on public.user_roles (user_id, role_id, coalesce(scope_unit_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ---------------------------------------------------------------------
-- Security helper functions (SECURITY DEFINER, used by RLS policies).
-- ---------------------------------------------------------------------
create or replace function public.current_org_id() returns uuid
language sql stable security definer set search_path = public as $$
  select org_id from profiles where id = auth.uid() and status = 'active'
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from profiles where id = auth.uid() and status = 'active'), false)
$$;

create or replace function public.user_has_perm(p_user uuid, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur
      join roles r on r.id = ur.role_id and r.is_active
      join role_permissions rp on rp.role_id = r.id
      join profiles p on p.id = ur.user_id and p.status = 'active'
     where ur.user_id = p_user and rp.permission_code = p_code
       and (ur.expires_at is null or ur.expires_at > now())
  ) or coalesce((select is_super_admin from profiles where id = p_user and status='active'), false)
$$;

create or replace function public.has_perm(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.user_has_perm(auth.uid(), p_code)
$$;

create or replace function public.my_permissions() returns setof text
language sql stable security definer set search_path = public as $$
  select distinct rp.permission_code from user_roles ur
    join roles r on r.id = ur.role_id and r.is_active
    join role_permissions rp on rp.role_id = r.id
   where ur.user_id = auth.uid() and (ur.expires_at is null or ur.expires_at > now())
  union
  select code from permissions where public.is_super_admin()
$$;

-- All units a user currently belongs to.
create or replace function public.user_unit_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select unit_id from unit_memberships where user_id = p_user and valid_to is null
$$;

-- People reporting to p_manager, directly or indirectly, through any manager link.
create or replace function public.report_ids(p_manager uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with recursive chain(id, path) as (
    select employee_id, array[p_manager, employee_id] from reporting_lines
     where manager_id = p_manager and valid_to is null
    union
    select rl.employee_id, c.path || rl.employee_id from reporting_lines rl
      join chain c on rl.manager_id = c.id
     where rl.valid_to is null and not rl.employee_id = any(c.path)   -- cycle-safe
  )
  select distinct id from chain
$$;

-- Units whose subtree p_user may see through 'unit'-scoped roles.
create or replace function public.user_scope_unit_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct c.descendant_id
    from user_roles ur
    join roles r on r.id = ur.role_id and r.is_active and r.data_scope = 'unit'
    join lateral (
         select ur.scope_unit_id as unit_id where ur.scope_unit_id is not null
         union all
         select m.unit_id from unit_memberships m
          where ur.scope_unit_id is null and m.user_id = p_user and m.valid_to is null
    ) s on true
    join org_unit_closure c on c.ancestor_id = s.unit_id
   where ur.user_id = p_user and (ur.expires_at is null or ur.expires_at > now())
$$;

-- THE single source of truth for "whose people-data may p_viewer read".
-- Never exceeds: self ∪ recursive reports ∪ assigned unit subtrees ∪ (org, system roles only).
create or replace function public.visible_user_ids_for(p_viewer uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with v as (select org_id, is_super_admin, status from profiles where id = p_viewer)
  select p_viewer where exists (select 1 from v where status = 'active')
  union
  select p.id from profiles p, v
   where v.status = 'active' and p.org_id = v.org_id and (
         v.is_super_admin
      or exists (select 1 from user_roles ur join roles r on r.id = ur.role_id and r.is_active
                  where ur.user_id = p_viewer and r.data_scope = 'org' and r.is_system
                    and (ur.expires_at is null or ur.expires_at > now())))
  union
  select rid from v, public.report_ids(p_viewer) rid
   where v.status = 'active' and exists (
     select 1 from user_roles ur join roles r on r.id = ur.role_id and r.is_active
      where ur.user_id = p_viewer and r.data_scope in ('reports','unit','org')
        and (ur.expires_at is null or ur.expires_at > now()))
  union
  select m.user_id from v, unit_memberships m
   where v.status = 'active' and m.valid_to is null
     and m.unit_id in (select public.user_scope_unit_ids(p_viewer))
$$;

create or replace function public.visible_user_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select public.visible_user_ids_for(auth.uid())
$$;

create or replace function public.can_view_user(p_target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.visible_user_ids() v where v = p_target)
$$;

-- Units a user can manage (assign to / build competitions for).
create or replace function public.manageable_unit_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from org_units where org_id = public.current_org_id() and (public.is_super_admin() or exists (
     select 1 from user_roles ur join roles r on r.id = ur.role_id and r.is_active and r.is_system and r.data_scope='org'
      where ur.user_id = auth.uid()))
  union
  select public.user_scope_unit_ids(auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Guard rails that make RBAC fool-proof regardless of the client.
-- ---------------------------------------------------------------------
-- (1) Custom roles can never use 'org' scope or admin-only permissions.
create or replace function public.tg_roles_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.is_system then raise exception 'Built-in roles cannot be deleted'; end if;
    if exists (select 1 from user_roles where role_id = old.id) then
      raise exception 'Role is assigned to % user(s); deactivate it instead', (select count(*) from user_roles where role_id = old.id);
    end if;
    return old;
  end if;
  if not new.is_system and new.data_scope = 'org' then
    raise exception 'Custom roles cannot have organisation-wide data scope (permission ceiling)';
  end if;
  if tg_op = 'UPDATE' and old.is_system and (new.key <> old.key or new.data_scope <> old.data_scope or not new.is_system) then
    raise exception 'Built-in role key, scope and type are locked';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger roles_guard before insert or update or delete on public.roles for each row execute function public.tg_roles_guard();

-- Guards run as SECURITY INVOKER so current_user tells a direct client write ('authenticated')
-- apart from trusted platform code (SECURITY DEFINER functions / service role). Cross-row reads are
-- delegated to validation-only DEFINER helpers that can raise but never modify anything.
create or replace function public.check_role_permission_grant(p_role uuid, p_code text) returns void
language plpgsql stable security definer set search_path = public as $$
declare r roles; p permissions;
begin
  select * into r from roles where id = p_role;
  select * into p from permissions where code = p_code;
  if p.code is null then raise exception 'Unknown permission %', p_code; end if;
  if p.admin_only and not r.is_system then
    raise exception 'Permission % is reserved for built-in administrator roles', p_code;
  end if;
  if not public.has_perm(p_code) then
    raise exception 'You cannot grant a permission you do not hold: %', p_code;
  end if;
end $$;

create or replace function public.tg_role_permissions_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' and current_user in ('authenticated','anon') then
    perform public.check_role_permission_grant(new.role_id, new.permission_code);
  end if;
  return coalesce(new, old);
end $$;
create trigger role_permissions_guard before insert or delete on public.role_permissions for each row execute function public.tg_role_permissions_guard();

-- (2) Role assignment: same tenant, no escalation, last admin protected.
create or replace function public.check_user_role_change(p_op text, p_is_client boolean, p_id uuid, p_org uuid, p_user uuid, p_role uuid, p_scope uuid)
returns void language plpgsql stable security definer set search_path = public as $$
declare v_role roles; v_admins int;
begin
  if p_op in ('INSERT','UPDATE') then
    select * into v_role from roles where id = p_role;
    if v_role.org_id <> p_org or (select org_id from profiles where id = p_user) <> p_org then
      raise exception 'Role and user must belong to the same organisation';
    end if;
    if not v_role.is_active then raise exception 'Role % is inactive', v_role.name; end if;
    if p_scope is not null and (select org_id from org_units where id = p_scope) <> p_org then
      raise exception 'Scope unit belongs to another organisation';
    end if;
    if p_is_client and not public.is_super_admin() then
      if exists (select 1 from role_permissions rp where rp.role_id = p_role and not public.has_perm(rp.permission_code)) then
        raise exception 'You cannot assign a role with permissions you do not hold';
      end if;
      if p_scope is not null and p_scope not in (select public.manageable_unit_ids()) then
        raise exception 'You cannot scope a role to a unit outside your own scope';
      end if;
    end if;
  elsif p_op = 'DELETE' then
    if exists (select 1 from role_permissions where role_id = p_role and permission_code = 'roles.manage')
       and exists (select 1 from organizations where id = p_org) then
      select count(distinct ur.user_id) into v_admins from user_roles ur
        join role_permissions rp on rp.role_id = ur.role_id and rp.permission_code = 'roles.manage'
        join profiles p on p.id = ur.user_id and p.status = 'active'
       where ur.org_id = p_org and ur.id <> p_id;
      if v_admins = 0 then raise exception 'Cannot remove the last administrator of the organisation'; end if;
    end if;
  end if;
end $$;

create or replace function public.tg_user_roles_guard() returns trigger
language plpgsql set search_path = public as $$
declare v_client boolean := current_user in ('authenticated','anon');
begin
  if tg_op = 'DELETE' then
    perform public.check_user_role_change('DELETE', v_client, old.id, old.org_id, old.user_id, old.role_id, old.scope_unit_id);
    return old;
  end if;
  perform public.check_user_role_change(tg_op, v_client, new.id, new.org_id, new.user_id, new.role_id, new.scope_unit_id);
  if v_client then new.granted_by := auth.uid(); end if;
  return new;
end $$;
create trigger user_roles_guard before insert or update or delete on public.user_roles for each row execute function public.tg_user_roles_guard();

-- (3) Users can never change their own org, super-admin flag, xp or status from the client.
create or replace function public.tg_profiles_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  -- trusted platform code (definer functions, service role) and platform operators pass
  if current_user not in ('authenticated','anon') or public.is_super_admin() then return new; end if;
  if new.org_id <> old.org_id or new.is_super_admin <> old.is_super_admin then
    raise exception 'Not allowed to change organisation or platform flags';
  end if;
  if not public.has_perm('users.manage') then
    if new.id <> auth.uid() then raise exception 'Not allowed'; end if;
    if new.status <> old.status or new.email <> old.email or new.xp <> old.xp or new.level <> old.level
       or new.streak_days <> old.streak_days or new.best_streak <> old.best_streak
       or coalesce(new.employee_code,'') <> coalesce(old.employee_code,'') or coalesce(new.external_id,'') <> coalesce(old.external_id,'') then
      raise exception 'Only administrators can change these profile fields';
    end if;
  else
    if new.xp <> old.xp or new.level <> old.level or new.streak_days <> old.streak_days then
      raise exception 'Gamification values are system-managed';
    end if;
    if new.id = auth.uid() and new.status <> 'active' then raise exception 'You cannot deactivate yourself'; end if;
  end if;
  if new.status = 'deactivated' and old.status <> 'deactivated' then new.deactivated_at := now(); end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.tg_profiles_guard();

-- Auto-provision profile on sign-up: org resolved from invitation metadata, else the only/default org.
create or replace function public.tg_handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_learner uuid;
begin
  v_org := nullif(new.raw_user_meta_data->>'org_id','')::uuid;
  if v_org is null then
    select id into v_org from organizations where slug = coalesce(new.raw_user_meta_data->>'org_slug', '') limit 1;
  end if;
  if v_org is null then
    select id into v_org from organizations order by created_at limit 1;
  end if;
  if v_org is null then return new; end if;
  insert into profiles (id, org_id, email, full_name, status)
  values (new.id, v_org, lower(new.email), coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), 'active')
  on conflict (id) do nothing;
  select id into v_learner from roles where org_id = v_org and key = 'learner';
  if v_learner is not null then
    insert into user_roles (org_id, user_id, role_id) values (v_org, new.id, v_learner) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.tg_handle_new_user();

-- Seed built-in roles for a new org (also used by the tenant-provisioning API).
create or replace function public.provision_org_defaults(p_org uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  insert into org_branding (org_id) values (p_org) on conflict do nothing;
  insert into hierarchy_levels (org_id, depth, name) values
    (p_org,0,'National'),(p_org,1,'Region'),(p_org,2,'Dealership'),(p_org,3,'Team')
  on conflict do nothing;
  for r in select * from (values
    ('learner','Learner','Takes learning, competes and contributes','self',
       array['learning.self']),
    ('team_leader','Team Leader','Assigns and tracks learning for their reportees','reports',
       array['learning.self','assign.content','reports.view','competitions.create','reports.export']),
    ('unit_head','Unit Head','Dealer Principal / GM: everyone in their unit subtree','unit',
       array['learning.self','assign.content','reports.view','reports.export','competitions.create','community.moderate']),
    ('regional_manager','Regional Manager','Compares units and runs regional competitions','unit',
       array['learning.self','assign.content','reports.view','reports.export','competitions.create','community.moderate']),
    ('senior_manager','Senior Manager','National view of everyone beneath','unit',
       array['learning.self','assign.content','reports.view','reports.export']),
    ('author','Course Author','Creates content, uses the AI engine, sees aggregate analytics','self',
       array['learning.self','content.create','ai.generate','reports.aggregate']),
    ('approver','Brand & Training Lead','Approves content and recognition; aggregate reporting','self',
       array['learning.self','content.approve','content.publish','reports.aggregate','audit.view']),
    ('admin','Platform Admin','Full administration of this organisation','org',
       array(select code from permissions))
  ) as t(key,name,descr,scope,perms) loop
    insert into roles (org_id, key, name, description, data_scope, is_system)
      values (p_org, r.key, r.name, r.descr, r.scope, true)
      on conflict (org_id, key) do nothing;
    insert into role_permissions (role_id, permission_code)
      select (select id from roles where org_id = p_org and key = r.key), unnest(r.perms)
      on conflict do nothing;
  end loop;
end $$;

create or replace function public.tg_org_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.provision_org_defaults(new.id); return new; end $$;
create trigger org_created after insert on public.organizations for each row execute function public.tg_org_created();
