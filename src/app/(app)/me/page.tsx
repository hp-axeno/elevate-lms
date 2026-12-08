import Link from 'next/link';
import { Award, BadgeCheck, Download, Flame, Lock } from 'lucide-react';
import { requireSession } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { Avatar, Bar, PageHeader, StatCard } from '@/components/ui';
import { fmtDate } from '@/lib/utils';
import { Preferences } from './preferences';
import { BadgeIcon } from '@/components/badge-icon';

export const metadata = { title: 'My profile' };
export default async function Me() {
  const s = await requireSession();
  const sb = await supabaseServer();
  const [{ data: badges }, { data: earned }, { data: certs }, { data: attempts }, { data: settings }, { data: prefs }, { data: skills }] = await Promise.all([
    sb.from('badges').select('*').eq('is_active', true).order('xp_reward'),
    sb.from('user_badges').select('badge_id,awarded_at').eq('user_id', s.userId),
    sb.from('user_certifications').select('*, certifications(name,description,badge_color)').eq('user_id', s.userId).order('issued_at', { ascending: false }),
    sb.from('module_attempts').select('id,attempt_no,success_status,completion_status,score_scaled,total_time_sec,updated_at,modules(title)').eq('user_id', s.userId).order('updated_at', { ascending: false }).limit(50),
    sb.from('gamification_settings').select('levels').single(),
    sb.from('notification_prefs').select('*').eq('user_id', s.userId),
    sb.from('module_skills').select('credits, skills(name), modules!inner(id)').in('module_id', (await sb.from('module_attempts').select('module_id').eq('user_id', s.userId).eq('success_status', 'passed')).data?.map((x) => x.module_id) ?? ['00000000-0000-0000-0000-000000000000']),
  ]);
  const got = new Map((earned ?? []).map((e) => [e.badge_id, e.awarded_at]));
  const levels = (settings?.levels ?? []) as { level: number; title: string; xp: number }[];
  const cur = levels.find((l) => l.level === s.profile.level); const next = levels.find((l) => l.level === s.profile.level + 1);
  const pct = next ? ((s.profile.xp - (cur?.xp ?? 0)) / (next.xp - (cur?.xp ?? 0))) * 100 : 100;
  const skillTotals = Object.entries((skills ?? []).reduce<Record<string, number>>((a, r) => { const n = (r.skills as unknown as { name: string }).name; a[n] = (a[n] ?? 0) + r.credits; return a; }, {}));
  const passed = (attempts ?? []).filter((a) => a.success_status === 'passed').length;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Profile" title="My progress" />
      <div className="card p-6 flex flex-col md:flex-row gap-6 md:items-center">
        <Avatar name={s.profile.full_name} url={s.profile.avatar_url} size={88} />
        <div className="flex-1 min-w-0">
          <p className="text-2xl font-light caps">{s.profile.full_name}</p>
          <p className="text-sm text-muted">{s.profile.job_title} · {s.roles.map((r) => r.name).join(', ')}</p>
          <div className="mt-4 max-w-md">
            <div className="flex justify-between text-sm mb-1"><span>Level {s.profile.level} · {cur?.title}</span><span className="text-muted">{next ? `${next.xp - s.profile.xp} XP to ${next.title}` : 'Max level'}</span></div>
            <Bar value={pct} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><p className="text-3xl font-light">{s.profile.xp.toLocaleString()}</p><p className="eyebrow">XP</p></div>
          <div><p className="text-3xl font-light flex items-center justify-center gap-1"><Flame className="h-6 w-6 text-warning" />{s.profile.streak_days}</p><p className="eyebrow">Streak</p></div>
          <div><p className="text-3xl font-light">{passed}</p><p className="eyebrow">Passed</p></div>
        </div>
      </div>

      <section>
        <h2 className="text-xl caps mb-3 flex items-center gap-2"><Award className="h-5 w-5" />Badges</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {(badges ?? []).map((b, i) => {
            const at = got.get(b.id);
            return (
              <div key={b.id} className={`card p-4 text-center animate-rise ${at ? '' : 'opacity-50'}`} style={{ animationDelay: `${i * 40}ms` }} title={b.description}>
                <span className="relative mx-auto h-14 w-14 rounded-full flex items-center justify-center text-white" style={{ background: at ? b.color : 'rgb(var(--c-muted))' }}>
                  {at ? <BadgeIcon name={b.icon} className="h-7 w-7" /> : <Lock className="h-6 w-6" />}
                </span>
                <p className="text-sm font-medium mt-2">{b.name}</p><p className="text-[11px] text-muted mt-0.5">{at ? `Earned ${fmtDate(at)}` : b.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="min-w-0">
          <h2 className="text-xl caps mb-3 flex items-center gap-2"><BadgeCheck className="h-5 w-5" />Certifications</h2>
          <div className="card divide-y divide-line">
            {(certs ?? []).length === 0 && <p className="p-5 text-sm text-muted">Complete a certification catalogue or path to earn your first certificate.</p>}
            {(certs ?? []).map((c) => { const cert = c.certifications as unknown as { name: string; badge_color: string }; const expired = c.expires_at && new Date(c.expires_at) < new Date(); return (
              <div key={c.id} className="p-4 flex items-center gap-3"><span className="h-10 w-10 rounded-full flex items-center justify-center text-white" style={{ background: cert.badge_color }}><BadgeCheck className="h-5 w-5" /></span>
                <div className="flex-1 min-w-0"><p className="font-medium">{cert.name}</p><p className="text-xs text-muted">Issued {fmtDate(c.issued_at)}{c.expires_at ? ` · ${expired ? 'expired' : 'valid until'} ${fmtDate(c.expires_at)}` : ''} · #{c.certificate_no}</p></div>
                <a href={`/api/certificates/${c.id}/pdf`} className="btn-outline btn-sm"><Download className="h-3.5 w-3.5" />PDF</a></div>); })}
          </div>
        </section>
        <section className="min-w-0">
          <h2 className="text-xl caps mb-3">Skills</h2>
          <div className="card p-5 space-y-3">
            {skillTotals.length === 0 && <p className="text-sm text-muted">Skills grow as you pass modules.</p>}
            {skillTotals.map(([n, c]) => <div key={n}><div className="flex justify-between text-sm mb-1"><span>{n}</span><span className="text-muted">{c} credits</span></div><Bar value={Math.min(100, c * 5)} /></div>)}
          </div>
        </section>
      </div>

      <section>
        <h2 className="text-xl caps mb-3">Transcript</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
          <StatCard label="Attempts" value={(attempts ?? []).length} /><StatCard label="Passed" value={passed} tone="success" />
          <StatCard label="Avg score" value={`${Math.round(((attempts ?? []).filter((a) => a.score_scaled != null).reduce((x, a) => x + Number(a.score_scaled), 0) / Math.max(1, (attempts ?? []).filter((a) => a.score_scaled != null).length)) * 100)}%`} />
          <StatCard label="Time learning" value={`${Math.round((attempts ?? []).reduce((x, a) => x + a.total_time_sec, 0) / 60)} min`} />
        </div>
        <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Module</th><th>Attempt</th><th>Result</th><th>Score</th><th>Time</th><th>Date</th></tr></thead>
          <tbody>{(attempts ?? []).map((a) => (
            <tr key={a.id}><td>{(a.modules as unknown as { title: string }).title}</td><td>#{a.attempt_no}</td>
              <td className={a.success_status === 'passed' ? 'text-success' : a.success_status === 'failed' ? 'text-danger' : 'text-muted'}>{a.success_status === 'unknown' ? a.completion_status : a.success_status}</td>
              <td>{a.score_scaled != null ? `${Math.round(Number(a.score_scaled) * 100)}%` : '—'}</td><td>{Math.round(a.total_time_sec / 60)} min</td><td>{fmtDate(a.updated_at)}</td></tr>))}</tbody></table></div>
      </section>

      <Preferences profile={{ id: s.profile.id, preferences: s.profile.preferences, phone: s.profile.phone, whatsapp_opt_in: s.profile.whatsapp_opt_in }} prefs={prefs ?? []} />
    </div>
  );
}
