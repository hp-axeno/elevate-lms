import Link from 'next/link';
import { requirePerm } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { Avatar, Empty, PageHeader, StatusPill } from '@/components/ui';
import { BadgeIcon } from '@/components/badge-icon';
import { daysUntil, fmtDate } from '@/lib/utils';

type O = { profile: { full_name: string; job_title: string; email: string; xp: number; level: number; streak_days: number; avatar_url: string | null }; units: string[]; managers: { name: string; type: string }[];
  enrollments: { item_type: string; item_id: string; status: string; is_mandatory: boolean; due_at: string | null; completed_at: string | null; source: string; title: string }[];
  attempts: { module: string; attempt_no: number; success: string; score: number | null; time_sec: number; at: string }[]; badges: { name: string; icon: string; color: string; at: string }[]; weak_topics: { topic: string; missed: number; total: number }[] };

export default async function Learner({ params }: { params: Promise<{ userId: string }> }) {
  await requirePerm('reports.view');
  const { userId } = await params;
  const { data, error } = await (await supabaseServer()).rpc('learner_overview', { p_user: userId });
  if (error || !data) return <Empty title="Not available" text="This person is outside your hierarchy." action={<Link href="/team" className="btn-outline">Back</Link>} />;
  const o = data as O;
  return (
    <div className="space-y-6">
      <Link href="/team" className="text-sm text-muted">← My team</Link>
      <PageHeader title={<span className="flex items-center gap-4"><Avatar name={o.profile.full_name} url={o.profile.avatar_url} size={56} />{o.profile.full_name}</span>}
        subtitle={`${o.profile.job_title ?? ''} · ${o.units.join(', ')} · Managers: ${o.managers.map((m) => `${m.name}${m.type !== 'solid' ? ` (${m.type})` : ''}`).join(', ') || '—'}`} />
      <div className="grid grid-cols-3 gap-3"><div className="card p-4"><p className="eyebrow">XP</p><p className="text-2xl font-light">{o.profile.xp}</p></div><div className="card p-4"><p className="eyebrow">Level</p><p className="text-2xl font-light">{o.profile.level}</p></div><div className="card p-4"><p className="eyebrow">Streak</p><p className="text-2xl font-light">{o.profile.streak_days}</p></div></div>
      <div className="grid lg:grid-cols-[1fr_340px] gap-6">
        <section className="card overflow-x-auto"><p className="p-4 eyebrow">Assigned & enrolled</p>
          <table className="tbl"><thead><tr><th>Item</th><th>Type</th><th>Due</th><th>Status</th><th>Source</th></tr></thead>
            <tbody>{o.enrollments.map((e) => { const d = daysUntil(e.due_at); const st = e.status !== 'completed' && d !== null && d < 0 ? 'overdue' : e.status; return (
              <tr key={e.item_type + e.item_id}><td>{e.title}{e.is_mandatory && <span className="chip bg-ink/10 ml-2">Mandatory</span>}</td><td className="capitalize">{e.item_type}</td><td>{fmtDate(e.due_at)}</td><td><StatusPill status={st} /></td><td className="text-xs text-muted capitalize">{e.source.replace('_', ' ')}</td></tr>); })}</tbody></table></section>
        <aside className="space-y-4">
          <div className="card p-4"><p className="eyebrow mb-2">Knowledge gaps</p>{o.weak_topics.length === 0 ? <p className="text-sm text-muted">No recurring misses.</p> : o.weak_topics.map((w) => <p key={w.topic} className="text-sm flex justify-between"><span>{w.topic}</span><span className="text-danger">{w.missed}/{w.total} missed</span></p>)}</div>
          <div className="card p-4"><p className="eyebrow mb-2">Badges</p><div className="flex flex-wrap gap-2">{o.badges.map((b) => <span key={b.name} title={b.name} className="h-9 w-9 rounded-full flex items-center justify-center text-white" style={{ background: b.color }}><BadgeIcon name={b.icon} className="h-4 w-4" /></span>)}{o.badges.length === 0 && <p className="text-sm text-muted">None yet.</p>}</div></div>
        </aside>
      </div>
      <section className="card overflow-x-auto"><p className="p-4 eyebrow">Attempt history (SCORM data)</p>
        <table className="tbl"><thead><tr><th>Module</th><th>Attempt</th><th>Result</th><th>Score</th><th>Time</th><th>Date</th></tr></thead>
          <tbody>{o.attempts.map((a, i) => <tr key={i}><td>{a.module}</td><td>#{a.attempt_no}</td><td><StatusPill status={a.success === 'unknown' ? 'in_progress' : a.success} /></td><td>{a.score != null ? `${a.score}%` : '—'}</td><td>{Math.round(a.time_sec / 60)} min</td><td>{fmtDate(a.at)}</td></tr>)}</tbody></table></section>
      <p className="text-[11px] text-muted">Your access to this record has been logged in the audit trail.</p>
    </div>
  );
}
