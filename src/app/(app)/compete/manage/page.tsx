import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui';
import { CompetitionAdmin } from './competition-admin';

export const metadata = { title: 'Competitions' };
export default async function ManageCompetitions() {
  const s = await requirePerm('competitions.create', 'competitions.manage');
  const sb = await supabaseServer();
  const [{ data: comps }, { data: units }, { data: modules }, { data: cats }, { data: teams }, { data: manageable }] = await Promise.all([
    sb.from('competitions').select('*').order('created_at', { ascending: false }),
    sb.from('org_units').select('id,name,depth,parent_id').eq('status', 'active').order('depth').order('name'),
    sb.from('modules').select('id,title').eq('status', 'published').order('title'),
    sb.from('catalogues').select('id,title').eq('status', 'published').order('title'),
    sb.from('teams').select('id,name,color,team_members(user_id)').order('name'),
    sb.rpc('manageable_unit_ids'),
  ]);
  const allowed = new Set(((manageable ?? []) as unknown as string[]).map((x) => (typeof x === 'string' ? x : (x as { manageable_unit_ids: string }).manageable_unit_ids)));
  return (
    <div>
      <PageHeader eyebrow="Engagement" title="Competitions" subtitle="Create team, dealership and regional contests. Questions are drawn from published content and graded on the server." />
      <CompetitionAdmin comps={comps ?? []} units={(units ?? []).filter((u) => s.perms.has('competitions.manage') || allowed.has(u.id))} modules={modules ?? []} catalogues={cats ?? []}
        teams={(teams ?? []) as never} isAdmin={s.perms.has('competitions.manage')} me={{ id: s.userId, orgId: s.profile.org_id }} />
    </div>
  );
}
