-- =====================================================================
-- Elevate LMS — 0002 Content: modules → catalogues → learning paths,
-- immutable versions, versioned assets, skills, certifications.
-- =====================================================================

create table public.modules (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references public.organizations(id) on delete cascade,
  title                 text not null check (length(title) between 2 and 200),
  description           text not null default '',
  topic                 text,
  module_type           text not null default 'lesson' check (module_type in ('lesson','scenario','case_study','quiz_only','ai_generated','scorm','live')),
  tags                  text[] not null default '{}',
  brand_tags            text[] not null default '{}',
  target_role_keys      text[] not null default '{}',
  duration_min          int not null default 10 check (duration_min between 1 and 600),
  language              text not null default 'en',
  thumbnail_url         text,
  status                text not null default 'draft' check (status in ('draft','in_review','approved','published','archived')),
  pass_mark             int not null default 70 check (pass_mark between 0 and 100),
  max_attempts          int not null default 3 check (max_attempts between 0 and 50), -- 0 = unlimited
  source                text not null default 'manual' check (source in ('manual','ai','scorm_import')),
  author_id             uuid references public.profiles(id),
  draft_version_id      uuid,
  published_version_id  uuid,
  gamification_template_id uuid,
  publish_at            timestamptz,
  expire_at             timestamptz,
  rec_pinned            boolean not null default false,
  rec_excluded          boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index on public.modules (org_id, status);
create index on public.modules using gin (tags);

-- Immutable snapshots. Editing creates a new version; published version is frozen.
create table public.module_versions (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  module_id   uuid not null references public.modules(id) on delete cascade,
  version_no  int  not null,
  content     jsonb not null default '{"scenes":[],"quiz":{"questions":[]}}'::jsonb,
  change_note text not null default '',
  is_locked   boolean not null default false,       -- locked once submitted/published
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  unique (module_id, version_no)
);
alter table public.modules add constraint modules_draft_fk foreign key (draft_version_id) references public.module_versions(id) on delete set null;
alter table public.modules add constraint modules_pub_fk   foreign key (published_version_id) references public.module_versions(id) on delete set null;

create or replace function public.tg_module_versions_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.is_locked then
    raise exception 'Version % is locked. Create a new version to make changes.', old.version_no;
  end if;
  if tg_op = 'DELETE' and old.is_locked then
    raise exception 'Locked versions are part of the audit history and cannot be deleted';
  end if;
  return coalesce(new, old);
end $$;
create trigger module_versions_guard before update or delete on public.module_versions for each row execute function public.tg_module_versions_guard();

create table public.catalogues (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  code        text,
  title       text not null,
  description text not null default '',
  cover_url   text,
  tags        text[] not null default '{}',
  status      text not null default 'published' check (status in ('draft','in_review','published','archived')),
  audience    jsonb not null default '{}'::jsonb, -- {"role_keys":[],"unit_ids":[],"brand_tags":[]} empty = everyone
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.catalogue_modules (
  catalogue_id   uuid not null references public.catalogues(id) on delete cascade,
  module_id      uuid not null references public.modules(id) on delete cascade,
  position       int not null default 0,
  prerequisite_module_id uuid references public.modules(id) on delete set null,
  primary key (catalogue_id, module_id)
);

create table public.learning_paths (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  code        text,
  title       text not null,
  description text not null default '',
  cover_url   text,
  status      text not null default 'published' check (status in ('draft','in_review','published','archived')),
  audience    jsonb not null default '{}'::jsonb,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.path_catalogues (
  path_id      uuid not null references public.learning_paths(id) on delete cascade,
  catalogue_id uuid not null references public.catalogues(id) on delete cascade,
  position     int not null default 0,
  primary key (path_id, catalogue_id)
);

alter table public.roles add constraint roles_default_path_fk foreign key (default_path_id) references public.learning_paths(id) on delete set null;

-- ---------------------------------------------------------------------
-- Versioned assets (images, source documents, SCORM exports, media)
-- ---------------------------------------------------------------------
create table public.assets (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  name            text not null,
  kind            text not null check (kind in ('image','video','audio','document','scorm','brand','other')),
  tags            text[] not null default '{}',
  current_version int not null default 1,
  created_by      uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  is_archived     boolean not null default false
);

create table public.asset_versions (
  id           uuid primary key default gen_random_uuid(),
  asset_id     uuid not null references public.assets(id) on delete cascade,
  org_id       uuid not null references public.organizations(id) on delete cascade,
  version_no   int not null,
  storage_path text not null,
  mime_type    text not null,
  size_bytes   bigint not null default 0,
  checksum     text,
  change_note  text not null default '',
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  unique (asset_id, version_no)
);

-- ---------------------------------------------------------------------
-- Skills & certifications (competency framework)
-- ---------------------------------------------------------------------
create table public.skills (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  description text not null default '',
  levels      jsonb not null default '["Foundation","Practitioner","Expert"]'::jsonb,
  unique (org_id, name)
);

create table public.module_skills (
  module_id uuid not null references public.modules(id) on delete cascade,
  skill_id  uuid not null references public.skills(id) on delete cascade,
  level     int not null default 1,
  credits   int not null default 1,
  primary key (module_id, skill_id)
);

create table public.certifications (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  name            text not null,
  description     text not null default '',
  path_id         uuid references public.learning_paths(id) on delete set null,
  catalogue_id    uuid references public.catalogues(id) on delete set null,
  validity_months int,                    -- null = perpetual; else recertification required
  badge_color     text not null default '#27455C',
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  check (path_id is not null or catalogue_id is not null)
);

create table public.user_certifications (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations(id) on delete cascade,
  user_id          uuid not null references public.profiles(id) on delete cascade,
  certification_id uuid not null references public.certifications(id) on delete cascade,
  certificate_no   text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
  issued_at        timestamptz not null default now(),
  expires_at       timestamptz,
  unique (user_id, certification_id, issued_at)
);

-- Job aids & announcements
create table public.job_aids (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  title       text not null,
  description text not null default '',
  url         text,
  asset_id    uuid references public.assets(id) on delete set null,
  tags        text[] not null default '{}',
  module_ids  uuid[] not null default '{}',
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  title       text not null,
  body        text not null,
  link        text,
  audience    jsonb not null default '{}'::jsonb,   -- {"role_keys":[],"unit_ids":[]}
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);

-- Instructor-led / virtual sessions
create table public.live_sessions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  module_id    uuid references public.modules(id) on delete set null,
  title        text not null,
  description  text not null default '',
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  location     text,
  meeting_url  text,
  capacity     int not null default 30 check (capacity > 0),
  instructor_id uuid references public.profiles(id),
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.session_registrations (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  status     text not null default 'registered' check (status in ('registered','waitlisted','cancelled','attended','no_show')),
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

-- Audience check used for catalogues, paths, announcements.
create or replace function public.audience_matches(p_audience jsonb, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select
    (coalesce(jsonb_array_length(p_audience->'role_keys'),0) = 0 or exists (
       select 1 from user_roles ur join roles r on r.id = ur.role_id
        where ur.user_id = p_user and r.key in (select jsonb_array_elements_text(p_audience->'role_keys'))))
    and
    (coalesce(jsonb_array_length(p_audience->'unit_ids'),0) = 0 or exists (
       select 1 from unit_memberships m join org_unit_closure c on c.descendant_id = m.unit_id
        where m.user_id = p_user and m.valid_to is null
          and c.ancestor_id::text in (select jsonb_array_elements_text(p_audience->'unit_ids'))))
    and
    (coalesce(jsonb_array_length(p_audience->'brand_tags'),0) = 0 or exists (
       select 1 from unit_memberships m join org_units u on u.id = m.unit_id
        where m.user_id = p_user and m.valid_to is null
          and u.brand_tags && array(select jsonb_array_elements_text(p_audience->'brand_tags'))))
$$;

-- Learner-visible module test (published, within window).
create or replace function public.module_is_live(m public.modules) returns boolean
language sql stable as $$
  select m.status = 'published' and m.published_version_id is not null
     and (m.publish_at is null or m.publish_at <= now())
     and (m.expire_at  is null or m.expire_at  >  now())
$$;

-- ---------------------------------------------------------------------
-- SEO-friendly slugs
-- ---------------------------------------------------------------------
create or replace function public.slugify(p text) returns text
language sql immutable as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(lower(translate(coalesce(p,''),
    'áàâäãåçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy')), '[^a-z0-9]+', '-', 'g')), ''), 'item')
$$;

alter table public.modules        add column if not exists slug text;
alter table public.catalogues     add column if not exists slug text;
alter table public.learning_paths add column if not exists slug text;

create or replace function public.tg_set_slug() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; candidate text; n int := 1; taken boolean;
begin
  if tg_op = 'UPDATE' and new.slug is not distinct from old.slug and new.title = old.title then return new; end if;
  if tg_op = 'UPDATE' and new.slug is not distinct from old.slug and old.slug is not null then return new; end if; -- keep stable URLs after renames
  base := left(slugify(coalesce(nullif(new.slug, ''), new.title)), 80);
  candidate := base;
  loop
    execute format('select exists (select 1 from public.%I where org_id = $1 and slug = $2 and id <> $3)', tg_table_name)
      into taken using new.org_id, candidate, new.id;
    exit when not taken;
    n := n + 1; candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end $$;
create trigger modules_slug before insert or update of slug, title on public.modules for each row execute function public.tg_set_slug();
create trigger catalogues_slug before insert or update of slug, title on public.catalogues for each row execute function public.tg_set_slug();
create trigger paths_slug before insert or update of slug, title on public.learning_paths for each row execute function public.tg_set_slug();
create unique index if not exists modules_slug_uq on public.modules (org_id, slug);
create unique index if not exists catalogues_slug_uq on public.catalogues (org_id, slug);
create unique index if not exists paths_slug_uq on public.learning_paths (org_id, slug);

create or replace function public.content_url(p_type text, p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select case p_type
    when 'module' then '/learn/courses/' || coalesce((select slug from modules where id = p_id), p_id::text)
    when 'catalogue' then '/learn/catalogues/' || coalesce((select slug from catalogues where id = p_id), p_id::text)
    when 'path' then '/learn/paths/' || coalesce((select slug from learning_paths where id = p_id), p_id::text)
    else '/home' end
$$;

