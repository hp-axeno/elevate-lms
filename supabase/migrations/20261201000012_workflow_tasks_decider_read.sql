-- Elevate LMS — 0012 Approvals: people can always read the approval tasks they decided themselves.
-- Before: a task was readable only while it was open (can_act_on_task requires status = 'open') or by people with workflows.manage / content.create,
-- so a role approver such as the Brand & Training lead lost sight of their own decision the moment they made it (the "Decided" tab stayed empty).
-- After: add "decided_by = me". Nothing else changes: no one gains access to other people's tasks.
-- Safe to run more than once. Apply to staging first (paste into the Supabase SQL editor).
drop policy if exists workflow_tasks_read on public.workflow_tasks;
create policy workflow_tasks_read on public.workflow_tasks for select to authenticated
  using (org_id = public.current_org_id() and (public.can_act_on_task(workflow_tasks) or decided_by = auth.uid() or public.has_perm('workflows.manage') or public.has_perm('content.create')));
