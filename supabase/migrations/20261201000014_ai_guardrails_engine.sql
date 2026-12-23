-- Elevate LMS — 0014 AI guardrails, part 2: the enforcement engine (database side).
-- Adds: the guardrail report on each AI job, the admin-only store for authors' prompts, the breach log used for the 30-day rule,
-- and a lookup of the admins to notify. Nothing here changes existing behaviour; the app starts using it with this release.
-- Additive and safe to run more than once. Needs migration 0013 first. Paste into the Supabase SQL editor.

-- 1. What each job used and what was found. Readable by whoever can already read the job.
alter table public.ai_jobs add column if not exists guardrails_version int;      -- the version of the brand's rules the job ran under (0 = built-in defaults)
alter table public.ai_jobs add column if not exists guardrail_report  jsonb;     -- findings: kinds and places only, never personal data

-- 2. The author's own prompt, kept for audit until the job or its course is deleted. Admins only: authors cannot read it back.
create table if not exists public.ai_job_prompts (
  job_id     uuid primary key references public.ai_jobs(id) on delete cascade,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null,
  prompt     text not null check (char_length(prompt) <= 4000),
  created_at timestamptz not null default now()
);
alter table public.ai_job_prompts enable row level security;
drop policy if exists ai_job_prompts_read on public.ai_job_prompts;
create policy ai_job_prompts_read on public.ai_job_prompts for select to authenticated
  using (org_id = public.current_org_id() and public.has_perm('ai.guardrails.manage'));
-- No insert, update or delete policy: only the server (service role) writes, and rows go away with the job.

-- When a course is deleted, the prompts of the jobs that made it are deleted too.
create or replace function public.tg_modules_drop_ai_prompts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.ai_job_prompts where job_id in (select id from public.ai_jobs where result_module_id = old.id);
  return old;
end $$;
drop trigger if exists modules_drop_ai_prompts on public.modules;
create trigger modules_drop_ai_prompts before delete on public.modules for each row execute function public.tg_modules_drop_ai_prompts();

-- 3. The breach log. One row per breach by an author; the app counts the last 30 days per author (first = warning, second onwards = admins are told).
create table if not exists public.ai_guardrail_events (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  job_id     uuid references public.ai_jobs(id) on delete set null,
  kind       text not null check (kind in ('personal_data', 'author_prompt_rule')),
  detail     jsonb not null default '{}'::jsonb,                 -- kinds and places only, never the data itself
  created_at timestamptz not null default now()
);
create index if not exists ai_guardrail_events_author_idx on public.ai_guardrail_events (org_id, user_id, created_at desc);
alter table public.ai_guardrail_events enable row level security;
drop policy if exists ai_guardrail_events_read on public.ai_guardrail_events;
create policy ai_guardrail_events_read on public.ai_guardrail_events for select to authenticated
  using (org_id = public.current_org_id() and public.has_perm('ai.guardrails.manage'));
-- No insert, update or delete policy: only the server writes.

-- 4. Who to notify: active people in the organisation whose role holds ai.guardrails.manage. Server use only, so authors cannot list the admins.
create or replace function public.guardrail_admins(p_org uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct ur.user_id
    from user_roles ur
    join roles r on r.id = ur.role_id and r.is_active
    join role_permissions rp on rp.role_id = r.id and rp.permission_code = 'ai.guardrails.manage'
    join profiles p on p.id = ur.user_id and p.status = 'active'
   where ur.org_id = p_org and (ur.expires_at is null or ur.expires_at > now())
$$;
revoke execute on function public.guardrail_admins(uuid) from public, anon, authenticated;
