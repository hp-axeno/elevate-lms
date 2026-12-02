'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Users, Ban } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Avatar, Field, Modal, StatusPill, Spinner, toast, useConfirm, Select } from '@/components/ui';
import { fmtDateTime } from '@/lib/utils';

type U = { id: string; name: string; depth: number };
type Team = { id: string; name: string; color: string; team_members: { user_id: string }[] };
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function CompetitionAdmin({ comps, units, modules, catalogues, teams, isAdmin, me }: { comps: Record<string, any>[]; units: U[]; modules: { id: string; title: string }[]; catalogues: { id: string; title: string }[]; teams: Team[]; isAdmin: boolean; me: { id: string; orgId: string } }) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [open, setOpen] = useState(false); const [teamOpen, setTeamOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', description: '', kind: 'unit', scope_unit_id: units[0]?.id ?? '', unit_depth: 2, source: '', question_count: 10, time_limit_sec: 180,
    starts_at: local(new Date(Date.now() + 3600000)), ends_at: local(new Date(Date.now() + 7 * 864e5)), visibility: 'names', recognition: '', team_aggregate: 'average', team_ids: [] as string[] });
  const [team, setTeam] = useState({ name: '', color: '#27455C', q: '', members: [] as { id: string; full_name: string }[] });
  const [found, setFound] = useState<{ id: string; full_name: string }[]>([]);

  async function create() {
    setBusy(true);
    const [k, id] = f.source.split(':');
    const { data, error } = await sb.from('competitions').insert({
      org_id: me.orgId, name: f.name, description: f.description, kind: f.kind, scope_unit_id: f.kind === 'team' && !f.scope_unit_id ? null : f.scope_unit_id || null, unit_depth: f.kind === 'unit' ? f.unit_depth : null,
      source_module_ids: k === 'm' ? [id] : null, source_catalogue_id: k === 'c' ? id : null, question_count: f.question_count, time_limit_sec: f.time_limit_sec,
      starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString(), status: new Date(f.starts_at) <= new Date() ? 'live' : 'scheduled',
      visibility: f.visibility, recognition: f.recognition || null, scoring: { speed_bonus: true, team_aggregate: f.team_aggregate }, created_by: me.id,
    }).select('id').single();
    if (!error && f.kind === 'team' && f.team_ids.length) await sb.from('competition_teams').insert(f.team_ids.map((t) => ({ competition_id: data!.id, team_id: t })));
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Competition created'); setOpen(false); router.refresh();
  }
  async function searchPeople(q: string) {
    setTeam((t) => ({ ...t, q }));
    if (q.length < 2) return setFound([]);
    const { data } = await sb.from('people_directory').select('id,full_name').ilike('full_name', `%${q}%`).limit(6); setFound(data ?? []);
  }
  async function createTeam() {
    setBusy(true);
    const { data, error } = await sb.from('teams').insert({ org_id: me.orgId, name: team.name, color: team.color, kind: 'custom', created_by: me.id, captain_id: team.members[0]?.id ?? me.id }).select('id').single();
    if (!error && team.members.length) {
      const { error: e2 } = await sb.from('team_members').insert(team.members.map((m) => ({ team_id: data!.id, user_id: m.id, org_id: me.orgId })));
      if (e2) toast.error(e2.message);
    }
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Team created'); setTeamOpen(false); setTeam({ name: '', color: '#27455C', q: '', members: [] }); router.refresh();
  }
  async function voidComp(id: string) {
    if (!(await confirm('Void this competition? Results will not count.', true))) return;
    const { error } = await sb.from('competitions').update({ status: 'void' }).eq('id', id);
    if (error) toast.error(error.message); else router.refresh();
  }
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));

  return (
    <div className="space-y-6">
      {node}
      <div className="flex gap-2"><button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New competition</button><button className="btn-outline" onClick={() => setTeamOpen(true)}><Users className="h-4 w-4" />New team</button></div>
      <div className="card overflow-x-auto">
        <table className="tbl"><thead><tr><th>Name</th><th>Type</th><th>Status</th><th>Window</th><th /></tr></thead>
          <tbody>{comps.map((c) => (
            <tr key={c.id}><td><Link href={`/compete/competition/${c.id}`} className="font-medium hover:underline">{c.name}</Link></td><td className="capitalize">{c.kind}</td><td><StatusPill status={c.status} /></td>
              <td className="text-xs text-muted">{fmtDateTime(c.starts_at)} → {fmtDateTime(c.ends_at)}</td>
              <td className="text-right">{['scheduled', 'live'].includes(c.status) && (isAdmin || c.created_by === me.id) && <button className="btn-ghost btn-sm text-danger" onClick={() => voidComp(c.id)}><Ban className="h-3.5 w-3.5" />Void</button>}</td></tr>
          ))}{comps.length === 0 && <tr><td colSpan={5} className="text-center text-muted py-8">No competitions yet.</td></tr>}</tbody></table>
      </div>
      {teams.length > 0 && <div><p className="eyebrow mb-2">Teams</p><div className="flex flex-wrap gap-2">{teams.map((t) => <span key={t.id} className="chip border border-line"><span className="h-2 w-2 rounded-full" style={{ background: t.color }} />{t.name} · {t.team_members.length}</span>)}</div></div>}

      <Modal open={open} onClose={() => setOpen(false)} title="New competition" size="lg" footer={<><button className="btn-outline" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={busy || !f.name || (f.kind !== 'team' && !f.scope_unit_id && !isAdmin)} onClick={create}>{busy && <Spinner />}Create</button></>}>
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Name" className="md:col-span-2"><input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Monthly Defender Cup" /></Field>
          <Field label="Description" className="md:col-span-2"><textarea className="input" rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
          <Field label="Format"><Select className="input" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
            <option value="unit">Dealership vs dealership</option><option value="team">Team vs team</option><option value="individual">Individual</option>{isAdmin && <option value="open">Open to everyone</option>}</Select></Field>
          <Field label="Eligible scope"><Select className="input" value={f.scope_unit_id} onChange={(e) => set('scope_unit_id', e.target.value)}>
            {isAdmin && <option value="">Whole organisation</option>}{units.map((u) => <option key={u.id} value={u.id}>{'— '.repeat(u.depth)}{u.name}</option>)}</Select></Field>
          {f.kind === 'unit' && <Field label="Compare units at level"><Select className="input" value={f.unit_depth} onChange={(e) => set('unit_depth', +e.target.value)}><option value={1}>Region</option><option value={2}>Dealership</option><option value={3}>Team</option></Select></Field>}
          {f.kind === 'team' && <Field label="Competing teams" className="md:col-span-2"><div className="flex flex-wrap gap-2">{teams.map((t) => (
            <label key={t.id} className="chip border border-line cursor-pointer"><input type="checkbox" checked={f.team_ids.includes(t.id)} onChange={(e) => set('team_ids', e.target.checked ? [...f.team_ids, t.id] : f.team_ids.filter((x) => x !== t.id))} />{t.name}</label>))}
            {teams.length === 0 && <span className="text-xs text-muted">Create teams first.</span>}</div></Field>}
          <Field label="Question source" className="md:col-span-2"><Select className="input" value={f.source} onChange={(e) => set('source', e.target.value)}>
            <option value="">All published content</option><optgroup label="Catalogues">{catalogues.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.title}</option>)}</optgroup><optgroup label="Modules">{modules.map((m) => <option key={m.id} value={`m:${m.id}`}>{m.title}</option>)}</optgroup></Select></Field>
          <Field label="Questions"><input type="number" min={3} max={30} className="input" value={f.question_count} onChange={(e) => set('question_count', +e.target.value)} /></Field>
          <Field label="Time limit (seconds)"><input type="number" min={30} max={3600} className="input" value={f.time_limit_sec} onChange={(e) => set('time_limit_sec', +e.target.value)} /></Field>
          <Field label="Starts"><input type="datetime-local" className="input" value={f.starts_at} onChange={(e) => set('starts_at', e.target.value)} /></Field>
          <Field label="Ends"><input type="datetime-local" className="input" value={f.ends_at} onChange={(e) => set('ends_at', e.target.value)} /></Field>
          <Field label="Team score"><Select className="input" value={f.team_aggregate} onChange={(e) => set('team_aggregate', e.target.value)}><option value="average">Average per participant (fair)</option><option value="sum">Total points</option></Select></Field>
          <Field label="Name visibility" hint="Open question Q-4: choose per competition."><Select className="input" value={f.visibility} onChange={(e) => set('visibility', e.target.value)}><option value="names">Show names</option><option value="anonymous_cross_unit">Anonymise other dealerships</option><option value="anonymous">Anonymise everyone</option></Select></Field>
          <Field label="Recognition text" className="md:col-span-2" hint="Rewards are subject to JLR approval."><input className="input" value={f.recognition} onChange={(e) => set('recognition', e.target.value)} /></Field>
        </div>
      </Modal>

      <Modal open={teamOpen} onClose={() => setTeamOpen(false)} title="New team" footer={<><button className="btn-outline" onClick={() => setTeamOpen(false)}>Cancel</button><button className="btn-primary" disabled={busy || !team.name || !team.members.length} onClick={createTeam}>Create team</button></>}>
        <div className="space-y-4">
          <div className="grid grid-cols-[1fr_80px] gap-3"><Field label="Team name"><input className="input" value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} /></Field><Field label="Colour"><input type="color" className="input !p-1" value={team.color} onChange={(e) => setTeam({ ...team, color: e.target.value })} /></Field></div>
          <Field label="Members" hint="Teams can cross dealerships. The first member becomes captain."><input className="input" placeholder="Search people…" value={team.q} onChange={(e) => searchPeople(e.target.value)} /></Field>
          {found.length > 0 && <ul className="border border-line rounded-brand divide-y divide-line">{found.map((p) => <li key={p.id}><button className="w-full text-left p-2 text-sm hover:bg-ink/5" onClick={() => { setTeam((t) => ({ ...t, members: [...t.members.filter((m) => m.id !== p.id), p], q: '' })); setFound([]); }}>{p.full_name}</button></li>)}</ul>}
          <div className="flex flex-wrap gap-2">{team.members.map((m, i) => <span key={m.id} className="chip bg-surface-alt"><Avatar name={m.full_name} size={18} />{m.full_name}{i === 0 && ' (captain)'}<button aria-label="Remove" onClick={() => setTeam((t) => ({ ...t, members: t.members.filter((x) => x.id !== m.id) }))}>×</button></span>)}</div>
        </div>
      </Modal>
    </div>
  );
}
