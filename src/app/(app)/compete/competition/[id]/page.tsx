import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { Empty } from '@/components/ui';
import { Arena } from './arena';

export default async function CompetitionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc('competition_standings', { p_id: id });
  if (error || !data) return <Empty title="Competition not found" />;
  const { data: mine } = await sb.from('competition_participants').select('submitted_at,score,rank').eq('competition_id', id).eq('user_id', s.userId).maybeSingle();
  const canManage = s.perms.has('competitions.manage') || data.competition.created_by === s.userId;
  return <Arena initial={data} mine={mine} sound={!!s.profile.preferences?.sound} canManage={canManage} />;
}
