import Link from 'next/link';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { Empty } from '@/components/ui';
import { lookupOutcome } from '@/lib/challenges';
import { Battle } from './battle';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const back = <Link href="/compete" className="btn-outline">Back to Compete</Link>;
  if (!UUID.test(id)) return <Empty title="Challenge not found" text="This link is not a valid challenge." action={back} />;

  const sb = await supabaseServer();
  const { data, error } = await sb.rpc('get_challenge', { p_id: id });
  if (data && !error) return <Battle data={data} me={s.userId} sound={!!s.profile.preferences?.sound} />;

  // get_challenge is participant-only. Work out *why* it returned nothing instead of always saying "not found".
  const { data: row, error: rowErr } = await sb.from('challenges').select('id,challenger_id,opponent_id').eq('id', id).maybeSingle();
  const outcome = lookupOutcome({ hasData: false, existsForViewer: !!row, row, userId: s.userId });
  console.error('[compete] get_challenge returned nothing', { id, userId: s.userId, outcome, rpcError: error?.message, lookupError: rowErr?.message });
  if (outcome === 'not_participant')
    return <Empty title="This challenge is between other colleagues" text="Only the two people in a duel can open it. Your own challenges are listed on the Compete page." action={back} />;
  return <Empty title="Challenge not found" text="It may have been removed, or the link is incorrect." action={back} />;
}
