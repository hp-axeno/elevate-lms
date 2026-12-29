-- Elevate LMS — 0015 Course templates: each organisation's own AI course layouts (additive; nothing existing changes).
-- The five built-in starters live in code and are not stored here. An admin copies one (or starts blank) and saves it here.
-- Drafts are visible to admins only; published templates are offered to every author who can use the AI course builder.

create table if not exists public.course_templates (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  best_for    text not null default '',
  description text not null default '',
  guidance    text not null default '',
  slots       jsonb not null,
  defaults    jsonb not null default '{}'::jsonb,
  published   boolean not null default false,
  created_by  uuid references public.profiles(id),
  updated_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint course_templates_name check (char_length(btrim(name)) between 1 and 80),
  constraint course_templates_text check (char_length(best_for) <= 80 and char_length(description) <= 400 and char_length(guidance) <= 600),
  constraint course_templates_slots check (jsonb_typeof(slots) = 'array' and jsonb_array_length(slots) between 2 and 30 and pg_column_size(slots) < 20000),
  constraint course_templates_defaults check (jsonb_typeof(defaults) = 'object' and pg_column_size(defaults) < 4000)
);

-- A name can be used once per organisation, ignoring capital letters and spaces at the ends.
create unique index if not exists course_templates_org_name on public.course_templates (org_id, lower(btrim(name)));

alter table public.course_templates enable row level security;

-- Read: admins see everything (drafts too); authors who use the AI builder see published templates only.
drop policy if exists course_templates_read on public.course_templates;
create policy course_templates_read on public.course_templates for select to authenticated
  using (org_id = public.current_org_id() and (public.has_perm('ai.guardrails.manage') or (published and public.has_perm('ai.generate'))));

-- Write: only people with ai.guardrails.manage.
drop policy if exists course_templates_insert on public.course_templates;
create policy course_templates_insert on public.course_templates for insert to authenticated
  with check (org_id = public.current_org_id() and public.has_perm('ai.guardrails.manage'));
drop policy if exists course_templates_update on public.course_templates;
create policy course_templates_update on public.course_templates for update to authenticated
  using (org_id = public.current_org_id() and public.has_perm('ai.guardrails.manage'))
  with check (org_id = public.current_org_id());
drop policy if exists course_templates_delete on public.course_templates;
create policy course_templates_delete on public.course_templates for delete to authenticated
  using (org_id = public.current_org_id() and public.has_perm('ai.guardrails.manage'));

-- The database (not the browser) sets who saved and when, and stops an organisation going over 30 templates.
create or replace function public.tg_course_templates_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if (select count(*) from public.course_templates where org_id = new.org_id) >= 30 then
      raise exception 'An organisation can have at most 30 templates' using errcode = 'check_violation';
    end if;
  else
    new.org_id := old.org_id; new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists course_templates_touch on public.course_templates;
create trigger course_templates_touch before insert or update on public.course_templates for each row execute function public.tg_course_templates_touch();
