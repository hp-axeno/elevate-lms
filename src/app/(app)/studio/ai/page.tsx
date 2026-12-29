import { requirePerm } from '@/lib/session';
import { parseAiSettings } from '@/lib/ai/guardrail-config';
import { summariseRules } from '@/lib/ai/guardrails';
import { supabaseServer } from '@/lib/supabase/server';
import { loadPublishedTemplates } from '@/lib/ai/template-server';
import { PageHeader } from '@/components/ui';
import { AiBuilder } from './ai-builder';

export const metadata = { title: 'AI course builder' };
export default async function AiPage() {
  const s = await requirePerm('ai.generate');
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(); // Recent generations shows the last 7 days only
  const [{ data: jobs }, { data: cats }, { data: conn }, { data: rulesRow, error: rulesErr }] = await Promise.all([
    sb.from('ai_jobs').select('id,status,progress,source_name,provider,timings,result_module_id,error,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(50),
    sb.from('catalogues').select('id,code,title').order('code'),
    sb.from('connectors').select('type,name').in('type', ['anthropic', 'openai', 'gemini', 'azure_openai']).eq('is_enabled', true),
    sb.from('org_ai_settings').select('brand_voice,guardrails').eq('org_id', s.profile.org_id).maybeSingle(),
  ]);
  const customTemplates = await loadPublishedTemplates(sb, s.profile.org_id);
  if (rulesErr) console.error('[studio/ai] could not read the AI rules:', rulesErr.message);
  const settings = parseAiSettings(rulesErr ? null : rulesRow);
  return (
    <div>
      <PageHeader eyebrow="Create with AI" title="Document to course" subtitle="Upload a PDF, Word, PowerPoint or text file. You get an animated, gamified module with a quiz in minutes; every fact links back to its source for review." />
      <AiBuilder customTemplates={customTemplates} jobs={(jobs ?? []) as never} catalogues={cats ?? []} provider={conn?.[0]?.name ?? null}
        rules={{ lines: summariseRules(settings), promptsAllowed: settings.guardrails.authorPromptsAllowed, maxPromptChars: settings.guardrails.maxPromptChars, canOverride: s.perms.has('ai.guardrails.manage') }} />
    </div>
  );
}
