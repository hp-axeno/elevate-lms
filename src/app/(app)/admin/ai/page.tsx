import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { parseAiSettings } from '@/lib/ai/guardrail-config';
import { PageHeader } from '@/components/ui';
import { AiSettingsStudio } from './ai-settings-studio';

export const metadata = { title: 'AI settings' };
export default async function AiSettingsPage() {
  const s = await requirePerm('ai.guardrails.manage');
  const { data, error } = await (await supabaseServer()).from('org_ai_settings').select('brand_voice,guardrails,version').eq('org_id', s.profile.org_id).maybeSingle();
  if (error) console.error('[admin/ai] could not read the AI settings:', error.message);
  return (
    <div>
      <PageHeader eyebrow="AI course builder" title="AI settings" subtitle="The voice your courses are written in, and the rules the AI must follow. Authors can see these rules but cannot change or override them." />
      <AiSettingsStudio initial={parseAiSettings(data)} orgId={s.profile.org_id} version={data?.version ?? 0} loadFailed={!!error} />
    </div>
  );
}
