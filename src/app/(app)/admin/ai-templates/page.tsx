import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { TemplatesAdmin, type SavedTemplate } from './templates-admin';

export const metadata = { title: 'AI templates' };
export default async function AiTemplatesPage() {
  const s = await requirePerm('ai.guardrails.manage');
  const { data, error } = await (await supabaseServer()).from('course_templates').select('id,name,best_for,description,guidance,slots,defaults,published,updated_at').eq('org_id', s.profile.org_id).order('name');
  if (error) console.error('[admin/ai-templates] could not read the templates:', error.message);
  return (
    <div>
      <PageHeader eyebrow="AI course builder" title="AI templates" subtitle="Course layouts your authors can pick in the AI course builder. Start from a built-in layout or from scratch. Authors only see templates you publish." />
      <TemplatesAdmin saved={(data ?? []) as SavedTemplate[]} loadFailed={!!error} />
    </div>
  );
}
