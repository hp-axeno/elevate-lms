import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { GamificationAdmin } from './gamification-admin';

export const metadata = { title: 'Gamification' };
export default async function Gamification() {
  const s = await requirePerm('gamification.manage');
  const sb = await supabaseServer();
  const [{ data: settings }, { data: badges }, { data: templates }] = await Promise.all([
    sb.from('gamification_settings').select('*').single(), sb.from('badges').select('*').order('xp_reward'), sb.from('gamification_templates').select('*').order('kind').order('name'),
  ]);
  return (
    <div>
      <PageHeader eyebrow="Engagement" title="Gamification" subtitle="Points, levels, badges and the look and feel of every quiz — all without code. Changes apply to new activity immediately." />
      <GamificationAdmin settings={settings} badges={badges ?? []} templates={templates ?? []} orgId={s.profile.org_id} />
    </div>
  );
}
