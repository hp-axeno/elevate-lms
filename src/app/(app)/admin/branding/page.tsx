import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { mergeBranding } from '@/lib/branding';
import { PageHeader } from '@/components/ui';
import { BrandingStudio } from './branding-studio';

export const metadata = { title: 'Branding' };
export default async function BrandingPage() {
  const s = await requirePerm('branding.manage');
  const { data } = await (await supabaseServer()).from('org_branding').select('*').eq('org_id', s.profile.org_id).single();
  return (
    <div>
      <PageHeader eyebrow="White-label" title="Branding" subtitle="Colours, logos, typography, shape, motion and terminology. Changes apply instantly to web, Android and SCORM exports." />
      <BrandingStudio initial={mergeBranding(data)} orgId={s.profile.org_id} />
    </div>
  );
}
