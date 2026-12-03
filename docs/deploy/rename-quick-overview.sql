-- One-time update for an EXISTING database (for example elevate-staging).
-- Renames the badge and the job aid that were created with the old "explainer" wording, so learners see "Quick overview" / "Overview Watcher".
-- Safe to run more than once. Paste it into the Supabase SQL editor. A fresh database does not need it.
update public.badges set name = 'Overview Watcher', description = 'Watched a course quick overview' where key = 'explainer_watcher';
update public.job_aids set title = 'Powertrain quick-reference card' where title = 'Powertrain explainer card';
select key, name, description from public.badges where key = 'explainer_watcher';
