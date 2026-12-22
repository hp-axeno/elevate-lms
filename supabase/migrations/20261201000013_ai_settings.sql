-- Elevate LMS — 0013 AI settings, part 1: each brand's AI voice and guardrails (settings only).
-- Adds: the permission "ai.guardrails.manage" and the table org_ai_settings (one row per organisation).
-- Nothing reads these settings yet: the AI course engine starts using them in the next step (0014 and the enforcement change).
-- Additive and safe to run more than once. Apply to staging first (paste into the Supabase SQL editor).

-- 1. The permission. Admin-only (it can never be granted to a non-system role), like branding.manage.
insert into public.permissions (code, category, label, description, admin_only) values
  ('ai.guardrails.manage', 'Administration', 'Manage AI guardrails', 'Brand voice and the rules the AI course engine must follow', true)
on conflict (code) do nothing;

-- Give it to every role that already holds branding.manage (today: Platform Admin).
-- New organisations get it automatically: the Platform Admin role is created with every permission.
insert into public.role_permissions (role_id, permission_code)
  select role_id, 'ai.guardrails.manage' from public.role_permissions where permission_code = 'branding.manage'
on conflict do nothing;

-- 2. The settings. One row per organisation, created the first time an admin saves.
create table if not exists public.org_ai_settings (
  org_id      uuid primary key references public.organizations(id) on delete cascade,
  version     int  not null default 1,                       -- goes up by one on every save, so a generation job can record which rules it used
  brand_voice jsonb not null default '{}'::jsonb,
  guardrails  jsonb not null default '{}'::jsonb,
  updated_by  uuid references public.profiles(id),
  updated_at  timestamptz not null default now(),
  constraint org_ai_settings_objects check (jsonb_typeof(brand_voice) = 'object' and jsonb_typeof(guardrails) = 'object'),
  constraint org_ai_settings_size check (pg_column_size(brand_voice) < 60000 and pg_column_size(guardrails) < 60000)
);

alter table public.org_ai_settings enable row level security;

-- Read: people who create content or use the AI engine (they see the rules read-only), and the admins who manage them.
drop policy if exists org_ai_settings_read on public.org_ai_settings;
create policy org_ai_settings_read on public.org_ai_settings for select to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('ai.guardrails.manage') or public.has_perm('ai.generate') or public.has_perm('content.create')));

-- Write: only people with ai.guardrails.manage (authors cannot change or override the rules).
drop policy if exists org_ai_settings_insert on public.org_ai_settings;
create policy org_ai_settings_insert on public.org_ai_settings for insert to authenticated
  with check (org_id = public.current_org_id() and public.has_perm('ai.guardrails.manage'));
drop policy if exists org_ai_settings_update on public.org_ai_settings;
create policy org_ai_settings_update on public.org_ai_settings for update to authenticated
  using (org_id = public.current_org_id() and public.has_perm('ai.guardrails.manage'))
  with check (org_id = public.current_org_id());

-- 3. On every save the database (not the browser) sets the version, the time and who saved,
--    so nobody can fake them and a job can trust the version number.
create or replace function public.tg_org_ai_settings_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.version := old.version + 1; else new.version := 1; end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists org_ai_settings_touch on public.org_ai_settings;
create trigger org_ai_settings_touch before insert or update on public.org_ai_settings for each row execute function public.tg_org_ai_settings_touch();
