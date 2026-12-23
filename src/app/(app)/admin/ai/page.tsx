import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { parseAiSettings } from '@/lib/ai/guardrail-config';
import { PageHeader } from '@/components/ui';
import { AiSettingsStudio, type PromptLog } from './ai-settings-studio';

export const metadata = { title: 'AI settings' };
export default async function AiSettingsPage() {
  const s = await requirePerm('ai.guardrails.manage');
  const { data, error } = await (await supabaseServer()).from('org_ai_settings').select('brand_voice,guardrails,version').eq('org_id', s.profile.org_id).maybeSingle();
  if (error) console.error('[admin/ai] could not read the AI settings:', error.message);
  const log = await loadPromptLog(s.profile.org_id);
  return (
    <div>
      <PageHeader eyebrow="AI course builder" title="AI settings" subtitle="The voice your courses are written in, and the rules the AI must follow. Authors can see these rules but cannot change or override them." />
      <AiSettingsStudio initial={parseAiSettings(data)} orgId={s.profile.org_id} version={data?.version ?? 0} loadFailed={!!error} log={log} />
    </div>
  );
}

/** Authors' own instructions (kept until the course or job is deleted) and who broke the rules in the last 30 days. Admin-only: the tables enforce it too. */
async function loadPromptLog(orgId: string): Promise<PromptLog> {
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ data: prompts, error: pe }, { data: events, error: ee }] = await Promise.all([
    sb.from('ai_job_prompts').select('job_id,author_id,prompt,created_at').eq('org_id', orgId).order('created_at', { ascending: false }).limit(50),
    sb.from('ai_guardrail_events').select('user_id,kind,created_at').eq('org_id', orgId).gte('created_at', since),
  ]);
  if (pe || ee) { console.error('[admin/ai] could not read the prompt log:', (pe ?? ee)!.message); return { ok: false, prompts: [], breaches: [] }; }
  const people = [...new Set([...(prompts ?? []).map((p) => p.author_id), ...(events ?? []).map((e) => e.user_id)].filter(Boolean) as string[])];
  const jobIds = (prompts ?? []).map((p) => p.job_id as string);
  const [{ data: profiles }, { data: jobs }] = await Promise.all([
    people.length ? sb.from('profiles').select('id,full_name').in('id', people) : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
    jobIds.length ? sb.from('ai_jobs').select('id,source_name').in('id', jobIds) : Promise.resolve({ data: [] as { id: string; source_name: string | null }[] }),
  ]);
  const name = new Map((profiles ?? []).map((p) => [p.id, p.full_name || 'Unknown']));
  const doc = new Map((jobs ?? []).map((j) => [j.id, j.source_name || 'a document']));
  const counts = new Map<string, number>();
  for (const e of events ?? []) counts.set(e.user_id as string, (counts.get(e.user_id as string) ?? 0) + 1);
  return {
    ok: true,
    prompts: (prompts ?? []).map((p) => ({ jobId: p.job_id as string, author: name.get(p.author_id as string) ?? 'Unknown', document: doc.get(p.job_id as string) ?? 'a document', prompt: p.prompt as string, at: p.created_at as string })),
    breaches: [...counts.entries()].map(([id, n]) => ({ author: name.get(id) ?? 'Unknown', count: n })).sort((a, b) => b.count - a.count),
  };
}
