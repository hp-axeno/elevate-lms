import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { EVENTS } from '@/lib/notifications/templates';

const read = (p: string) => readFileSync(p, 'utf8');
const sql = read('supabase/migrations/20261201000014_ai_guardrails_engine.sql');

describe('migration 0014', () => {
  it('adds the report columns as nullable, so existing jobs are untouched', () => {
    expect(sql).toMatch(/add column if not exists guardrails_version int;/); expect(sql).toMatch(/add column if not exists guardrail_report\s+jsonb;/);
    expect(sql).not.toMatch(/not null default[^\n]*--[^\n]*guardrail_report/);
  });
  it('keeps author prompts admin-only and writable by the server only', () => {
    expect(sql).toMatch(/alter table public\.ai_job_prompts enable row level security/);
    expect(sql).toMatch(/ai_job_prompts_read[\s\S]*has_perm\('ai\.guardrails\.manage'\)/);
    expect(sql).not.toMatch(/create policy ai_job_prompts_(insert|update|delete)/);
    expect(sql).toMatch(/job_id\s+uuid primary key references public\.ai_jobs\(id\) on delete cascade/);
    expect(sql).toMatch(/before delete on public\.modules/);
  });
  it('logs breaches for admins to read and the server to write', () => {
    expect(sql).toMatch(/alter table public\.ai_guardrail_events enable row level security/);
    expect(sql).toMatch(/ai_guardrail_events_read[\s\S]*has_perm\('ai\.guardrails\.manage'\)/);
    expect(sql).not.toMatch(/create policy ai_guardrail_events_(insert|update|delete)/);
    expect(sql).toMatch(/check \(kind in \('personal_data', 'author_prompt_rule'\)\)/);
  });
  it('keeps the admin lookup away from signed-in users', () => {
    expect(sql).toMatch(/revoke execute on function public\.guardrail_admins\(uuid\) from public, anon, authenticated/);
  });
  it('never drops tables or deletes data apart from its own prompt clean-up', () => {
    expect(sql).not.toMatch(/drop table|truncate/i); expect(sql.match(/delete from/gi)).toHaveLength(1);
  });
});

describe('the AI routes use the brand rules', () => {
  it('generate checks the author instructions before storing anything, and stores the prompt for audit', () => {
    const r = read('src/app/api/ai/generate/route.ts');
    expect(r).toMatch(/loadAiSettings/); expect(r).toMatch(/scanAuthorPrompt/); expect(r).toMatch(/authorPromptsAllowed/); expect(r).toMatch(/maxPromptChars/);
    expect(r.indexOf('scanAuthorPrompt')).toBeLessThan(r.indexOf("storage.from('sources')"));
    expect(r).toMatch(/ai_job_prompts/); expect(r).toMatch(/s\.perms\.has\('ai\.guardrails\.manage'\)/);
    expect(r).not.toMatch(/options: \{[^}]*authorPrompt/);
  });
  it('touch-up and more-questions pass the brand system prompt and check the output', () => {
    for (const f of ['touchup', 'questions']) { const r = read(`src/app/api/ai/${f}/route.ts`); expect(r).toMatch(/buildSystem\(settings\)/); expect(r).toMatch(/scanPiiIn/); expect(r).toMatch(/HttpError\(422/); }
  });
  it('the job checks the document before any AI call and the output before saving', () => {
    const j = read('src/lib/ai/job.ts');
    expect(j.indexOf('scanPiiIn')).toBeLessThan(j.indexOf('generateCourse('));
    expect(j.indexOf('hasPersonalData(report)')).toBeLessThan(j.indexOf("from('modules').insert"));
    expect(j).not.toMatch(/confident, warm, forward-looking/);
  });
  it('the settings loader fails closed on a read error but tolerates a missing table', () => {
    const g = read('src/lib/ai/guardrail-server.ts');
    expect(g).toMatch(/42P01/); expect(g).toMatch(/HttpError\(503/);
  });
});

describe('the breach notification', () => {
  it('is a known notification event and never says the banned word', () => {
    const e = EVENTS.find((x) => x.key === 'ai_guardrail');
    expect(e).toBeTruthy(); expect(JSON.stringify(e)).not.toMatch(/explainer/i);
  });
});
