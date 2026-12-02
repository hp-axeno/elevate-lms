-- Elevate LMS — 0010 Workflow editor: a change note on each saved version (additive; the saved graph JSON is unchanged).
alter table public.workflow_definition_versions add column if not exists change_note text;
alter table public.workflow_definition_versions drop constraint if exists workflow_definition_versions_note_len_chk;
alter table public.workflow_definition_versions add constraint workflow_definition_versions_note_len_chk check (char_length(coalesce(change_note, '')) <= 500);
