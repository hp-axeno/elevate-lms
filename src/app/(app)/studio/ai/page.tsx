import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { AiBuilder } from './ai-builder';

export const metadata = { title: 'AI course builder' };
export default async function AiPage() {
  await requirePerm('ai.generate');
  const sb = await supabaseServer();
  const [{ data: jobs }, { data: cats }, { data: conn }] = await Promise.all([
    sb.from('ai_jobs').select('id,status,progress,source_name,provider,timings,result_module_id,error,created_at').order('created_at', { ascending: false }).limit(10),
    sb.from('catalogues').select('id,code,title').order('code'),
    sb.from('connectors').select('type,name').in('type', ['anthropic', 'openai', 'gemini', 'azure_openai']).eq('is_enabled', true),
  ]);
  return (
    <div>
      <PageHeader eyebrow="Create with AI" title="Document to course" subtitle="Upload a PDF, Word, PowerPoint or text file. You get an animated, gamified module with a quiz in minutes; every fact links back to its source for review." />
      <AiBuilder jobs={(jobs ?? []) as never} catalogues={cats ?? []} provider={conn?.[0]?.name ?? null} />
    </div>
  );
}
