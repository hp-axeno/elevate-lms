'use client';
import { useEffect, useState } from 'react';
import { Crown, Medal, Trophy } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Avatar, Spinner, Tabs, Select } from '@/components/ui';
import { cn } from '@/lib/utils';

type Row = { rank: number; id: string; name: string; avatar_url: string | null; subtitle: string; points: number; members: number; is_me: boolean };

export function Leaderboard({ unitId, compact }: { unitId?: string; compact?: boolean }) {
  const [scope, setScope] = useState<'individual' | 'unit'>('individual');
  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'all'>('week');
  const [brand, setBrand] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    setRows(null);
    supabaseBrowser().rpc('leaderboard', { p_scope: scope, p_period: period, p_unit: unitId ?? null, p_depth: scope === 'unit' ? 2 : null, p_brand: brand || null, p_limit: compact ? 10 : 500 })
      .then(({ data }) => setRows((data ?? []) as Row[]));
  }, [scope, period, brand, unitId, compact]);
  const top = rows?.slice(0, 3) ?? [];
  const podium = [top[1], top[0], top[2]];
  return (
    <section>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
        <h2 className="text-xl caps flex items-center gap-2"><Trophy className="h-5 w-5" />Leaderboard</h2>
        <div className="flex gap-2 flex-wrap">
          <Select className="input !h-8 !w-auto text-xs" value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Brand filter">
            <option value="">All brands</option>{['Range Rover', 'Defender', 'Discovery', 'Jaguar'].map((b) => <option key={b}>{b}</option>)}
          </Select>
          <Select className="input !h-8 !w-auto text-xs" value={period} onChange={(e) => setPeriod(e.target.value as typeof period)} aria-label="Period">
            <option value="day">Today</option><option value="week">This week</option><option value="month">This month</option><option value="all">All time</option>
          </Select>
        </div>
      </div>
      <Tabs tabs={[{ id: 'individual', label: 'Individuals' }, { id: 'unit', label: 'Dealerships' }]} value={scope} onChange={setScope} className="mb-4" />
      {!rows ? <div className="p-10 flex justify-center"><Spinner /></div> : rows.length === 0 ? <p className="text-sm text-muted p-6">No activity in this period yet.</p> : (
        <>
          <div className="grid grid-cols-3 gap-2 items-end mb-4 max-w-lg mx-auto">
            {podium.map((r, i) => r ? (
              <div key={r.id} className="text-center animate-rise" style={{ animationDelay: `${i * 120}ms` }}>
                <div className="relative inline-block">
                  {scope === 'individual' ? <Avatar name={r.name} url={r.avatar_url} size={i === 1 ? 64 : 52} className={cn('ring-4', r.rank === 1 ? 'ring-gold' : r.rank === 2 ? 'ring-silver' : 'ring-bronze')} />
                    : <span className={cn('inline-flex items-center justify-center rounded-full text-white font-heading', r.rank === 1 ? 'bg-gold h-16 w-16' : r.rank === 2 ? 'bg-silver h-14 w-14' : 'bg-bronze h-14 w-14')}>{r.rank}</span>}
                  {r.rank === 1 && <Crown className="h-5 w-5 text-gold absolute -top-4 left-1/2 -translate-x-1/2 animate-float" />}
                </div>
                <p className="text-sm font-medium mt-2 truncate">{r.name}</p><p className="text-xs text-muted">{Math.round(r.points).toLocaleString()} {scope === 'unit' ? 'XP / head' : 'XP'}</p>
                <div className={cn('mt-2 rounded-t-brand', r.rank === 1 ? 'h-20 bg-gold/30' : r.rank === 2 ? 'h-14 bg-silver/30' : 'h-10 bg-bronze/30')} />
              </div>
            ) : <div key={i} />)}
          </div>
          <ol className="card divide-y divide-line">
            {rows.slice(3).filter((r, i) => i < 22 || r.is_me).map((r) => (
              <li key={r.id} className={cn('flex items-center gap-3 px-4 py-2.5 transition', r.is_me && 'bg-accent/5')}>
                <span className="w-8 text-sm text-muted tabular-nums">#{r.rank}</span>
                {scope === 'individual' ? <Avatar name={r.name} url={r.avatar_url} size={30} /> : <Medal className="h-5 w-5 text-muted" />}
                <div className="flex-1 min-w-0"><p className="text-sm truncate">{r.name}{r.is_me && <span className="text-accent"> · you</span>}</p><p className="text-[11px] text-muted truncate">{r.subtitle}</p></div>
                <span className="text-sm tabular-nums">{Math.round(r.points).toLocaleString()}</span>
              </li>
            ))}
          </ol>
          {scope === 'unit' && <p className="text-[11px] text-muted mt-2">Dealership scores are normalised by headcount so every size of team can win.</p>}
        </>
      )}
    </section>
  );
}
