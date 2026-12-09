'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Modal, Switch, Tabs, toast, useConfirm, Select } from '@/components/ui';

type Step = { key: string; offset_days: number; audience: 'learner' | 'managers' | 'managers_up'; channels: string[]; repeat_every_days?: number };
type Policy = { id: string; name: string; is_default: boolean; steps: Step[] };
type Rule = { id: string; name: string; item_type: string; item_id: string; criteria: { role_keys?: string[]; unit_ids?: string[]; brand_tags?: string[] }; is_mandatory: boolean; due_in_days: number | null; is_active: boolean };
type Items = Record<'module' | 'catalogue' | 'path', { id: string; title: string }[]>;

export function SettingsAdmin({ org, policies, rules, roles, units, items, orgId }: { org: Record<string, any>; policies: Policy[]; rules: Rule[]; roles: { key: string; name: string }[]; units: { id: string; name: string; depth: number }[]; items: Items; orgId: string }) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [tab, setTab] = useState<'reminders' | 'rules' | 'community' | 'data'>('reminders');
  const [pol, setPol] = useState<Policy | null>(policies.find((p) => p.is_default) ?? policies[0] ?? null);
  const [st, setSt] = useState(org?.settings ?? {}); const [rule, setRule] = useState<Partial<Rule> | null>(null); const [days, setDays] = useState(730);
  async function savePolicy() {
    if (!pol) return;
    const { error } = await sb.from('reminder_policies').update({ name: pol.name, steps: pol.steps }).eq('id', pol.id);
    if (error) toast.error(error.message); else { toast.success('Policy saved'); router.refresh(); }
  }
  async function saveOrg() { const { error } = await sb.from('organizations').update({ settings: st }).eq('id', orgId); if (error) toast.error(error.message); else { toast.success('Saved'); router.refresh(); } }
  async function saveRule() {
    if (!rule?.name || !rule.item_id) return;
    const row = { org_id: orgId, name: rule.name, item_type: rule.item_type, item_id: rule.item_id, criteria: rule.criteria ?? {}, is_mandatory: !!rule.is_mandatory, due_in_days: rule.due_in_days ?? null, is_active: rule.is_active ?? true };
    const { error } = rule.id ? await sb.from('enrollment_rules').update(row).eq('id', rule.id) : await sb.from('enrollment_rules').insert(row);
    if (error) toast.error(error.message); else { toast.success('Rule saved and applied to matching people'); setRule(null); router.refresh(); }
  }
  const setStep = (i: number, p: Partial<Step>) => pol && setPol({ ...pol, steps: pol.steps.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  const title = (r: Rule) => items[r.item_type as keyof Items]?.find((x) => x.id === r.item_id)?.title ?? '—';
  return (
    <div className="space-y-4">
      {node}
      <Tabs tabs={[{ id: 'reminders', label: 'Reminders & escalation' }, { id: 'rules', label: `Auto-enrolment (${rules.length})` }, { id: 'community', label: 'Community & engagement' }, { id: 'data', label: 'Data & retention' }]} value={tab} onChange={setTab} />
      {tab === 'reminders' && pol && (
        <div className="card p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-end"><Field label="Policy" className="flex-1 min-w-0"><Select className="input" value={pol.id} onChange={(e) => setPol(policies.find((p) => p.id === e.target.value)!)}>{policies.map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_default ? ' (default)' : ''}</option>)}</Select></Field>
            <Field label="Name" className="flex-1 min-w-0"><input className="input" value={pol.name} onChange={(e) => setPol({ ...pol, name: e.target.value })} /></Field></div>
          <p className="text-xs text-muted">Offsets are days relative to the due date (negative = before). Reminders stop automatically when the learner completes the item. Mandatory reminders cannot be muted by learners.</p>
          {/* Phones: one small card per step. Larger screens: the table. */}
          <div className="md:hidden space-y-3">
            {pol.steps.map((s, i) => (
              <div key={i} className="border border-line rounded-brand p-3 space-y-3">
                <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
                  <Field label="Day"><input type="number" className="input !h-9" value={s.offset_days} onChange={(e) => setStep(i, { offset_days: +e.target.value })} /></Field>
                  <Field label="Recipient"><Select className="input !h-9" value={s.audience} onChange={(e) => setStep(i, { audience: e.target.value as Step['audience'] })}><option value="learner">Learner</option><option value="managers">All linked managers</option><option value="managers_up">Managers + next level up</option></Select></Field>
                </div>
                <div><span className="label">Channels</span><div className="flex flex-wrap gap-x-4 gap-y-2">{['in_app', 'email', 'push'].map((c) => <label key={c} className="text-sm flex items-center gap-1.5"><input type="checkbox" checked={s.channels.includes(c)} onChange={(e) => setStep(i, { channels: e.target.checked ? [...s.channels, c] : s.channels.filter((x) => x !== c) })} />{c}</label>)}</div></div>
                <div className="flex items-end justify-between gap-2">
                  <Field label="Repeat every (days)"><input type="number" min={0} className="input !h-9 w-28" value={s.repeat_every_days ?? ''} placeholder="—" onChange={(e) => setStep(i, { repeat_every_days: e.target.value ? +e.target.value : undefined })} /></Field>
                  <button className="btn-ghost btn-sm" onClick={() => setPol({ ...pol, steps: pol.steps.filter((_, k) => k !== i) })} aria-label="Remove step"><Trash2 className="h-3.5 w-3.5" />Remove</button>
                </div>
              </div>))}
          </div>
          <div className="hidden md:block overflow-x-auto">
          <table className="tbl"><thead><tr><th>Day</th><th>Recipient</th><th>Channels</th><th>Repeat every</th><th /></tr></thead><tbody>
            {pol.steps.map((s, i) => (
              <tr key={i}><td><input type="number" className="input !h-8 w-20" value={s.offset_days} onChange={(e) => setStep(i, { offset_days: +e.target.value })} /></td>
                <td><Select className="input !h-8" value={s.audience} onChange={(e) => setStep(i, { audience: e.target.value as Step['audience'] })}><option value="learner">Learner</option><option value="managers">All linked managers</option><option value="managers_up">Managers + next level up</option></Select></td>
                <td><div className="flex gap-2">{['in_app', 'email', 'push'].map((c) => <label key={c} className="text-xs flex items-center gap-1"><input type="checkbox" checked={s.channels.includes(c)} onChange={(e) => setStep(i, { channels: e.target.checked ? [...s.channels, c] : s.channels.filter((x) => x !== c) })} />{c}</label>)}</div></td>
                <td><input type="number" min={0} className="input !h-8 w-20" value={s.repeat_every_days ?? ''} placeholder="—" onChange={(e) => setStep(i, { repeat_every_days: e.target.value ? +e.target.value : undefined })} /></td>
                <td><button className="btn-ghost btn-sm" onClick={() => setPol({ ...pol, steps: pol.steps.filter((_, k) => k !== i) })} aria-label="Remove step"><Trash2 className="h-3.5 w-3.5" /></button></td></tr>))}
          </tbody></table>
          </div>
          <div className="flex gap-2"><button className="btn-outline btn-sm" onClick={() => setPol({ ...pol, steps: [...pol.steps, { key: `s${Date.now()}`, offset_days: 0, audience: 'learner', channels: ['in_app', 'email'] }] })}><Plus className="h-3.5 w-3.5" />Step</button><button className="btn-primary btn-sm" onClick={savePolicy}>Save policy</button></div>
        </div>
      )}
      {tab === 'rules' && (
        <div className="space-y-3">
          <button className="btn-primary" onClick={() => setRule({ item_type: 'path', criteria: {}, is_mandatory: false, is_active: true })}><Plus className="h-4 w-4" />New rule</button>
          <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Rule</th><th>Learning</th><th>Who</th><th>Mandatory</th><th>Due</th><th>Active</th></tr></thead>
            <tbody>{rules.map((r) => <tr key={r.id} className="cursor-pointer" onClick={() => setRule(r)}><td className="font-medium">{r.name}</td><td>{title(r)} <span className="text-xs text-muted">({r.item_type})</span></td>
              <td className="text-xs">{[r.criteria.role_keys?.length && `roles: ${r.criteria.role_keys.join(', ')}`, r.criteria.unit_ids?.length && `${r.criteria.unit_ids.length} unit(s)`, r.criteria.brand_tags?.length && r.criteria.brand_tags.join(', ')].filter(Boolean).join(' · ') || 'Everyone'}</td>
              <td>{r.is_mandatory ? 'Yes' : 'No'}</td><td>{r.due_in_days ? `${r.due_in_days} days after enrolment` : '—'}</td><td>{r.is_active ? 'Yes' : 'No'}</td></tr>)}</tbody></table></div>
        </div>
      )}
      {tab === 'community' && (
        <div className="card p-5 space-y-4 max-w-2xl">
          <Field label="Banned words (comma separated)" hint="Comments containing these words are blocked with a code-of-conduct reminder (CM-7)."><textarea className="input" rows={3} value={(st.banned_words ?? []).join(', ')} onChange={(e) => setSt({ ...st, banned_words: e.target.value.split(',').map((x: string) => x.trim()).filter(Boolean) })} /></Field>
          <Field label="Max challenges between the same two people per day (anti-abuse)"><input type="number" min={1} className="input w-32" value={st.max_daily_pair_challenges ?? 5} onChange={(e) => setSt({ ...st, max_daily_pair_challenges: +e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Quiet hours start"><input type="time" className="input" value={st.quiet_hours?.start ?? '21:00'} onChange={(e) => setSt({ ...st, quiet_hours: { ...(st.quiet_hours ?? {}), start: e.target.value } })} /></Field>
            <Field label="Quiet hours end"><input type="time" className="input" value={st.quiet_hours?.end ?? '08:00'} onChange={(e) => setSt({ ...st, quiet_hours: { ...(st.quiet_hours ?? {}), end: e.target.value } })} /></Field></div>
          <button className="btn-primary" onClick={saveOrg}>Save</button>
        </div>
      )}
      {tab === 'data' && (
        <div className="card p-5 space-y-4 max-w-2xl">
          <p className="text-sm">Audit logs are immutable. A retention purge is the only way to delete old entries, and the purge itself is logged. Minimum retention is 365 days.</p>
          <div className="flex gap-2 items-end"><Field label="Delete audit events older than (days)"><input type="number" min={365} className="input w-40" value={days} onChange={(e) => setDays(+e.target.value)} /></Field>
            <button className="btn-danger" onClick={async () => { if (!(await confirm(`Permanently delete audit events older than ${days} days?`, true))) return;
              const r = await fetch('/api/admin/audit-purge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ days }) }); const j = await r.json(); r.ok ? toast.success(`${j.purged} events purged`) : toast.error(j.error); }}>Run purge</button></div>
          <p className="text-xs text-muted">Users who leave are deactivated, never deleted, so historical reports stay intact (HA-9, NF-13).</p>
        </div>
      )}
      <Modal open={!!rule} onClose={() => setRule(null)} title={rule?.id ? 'Edit rule' : 'New auto-enrolment rule'} footer={<button className="btn-primary" onClick={saveRule}>Save & apply</button>}>
        {rule && <div className="space-y-3">
          <Field label="Name"><input className="input" value={rule.name ?? ''} onChange={(e) => setRule({ ...rule, name: e.target.value })} /></Field>
          <div className="grid grid-cols-[140px_1fr] gap-2"><Field label="Type"><Select className="input" value={rule.item_type} onChange={(e) => setRule({ ...rule, item_type: e.target.value, item_id: '' })}><option value="path">Learning path</option><option value="catalogue">Catalogue</option><option value="module">Module</option></Select></Field>
            <Field label="Learning"><Select className="input" value={rule.item_id ?? ''} onChange={(e) => setRule({ ...rule, item_id: e.target.value })}><option value="">Choose…</option>{items[(rule.item_type ?? 'path') as keyof Items].map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</Select></Field></div>
          <Field label="Roles (empty = any)"><div className="flex flex-wrap gap-2">{roles.map((r) => <label key={r.key} className="chip border border-line cursor-pointer"><input type="checkbox" checked={rule.criteria?.role_keys?.includes(r.key) ?? false} onChange={(e) => setRule({ ...rule, criteria: { ...rule.criteria, role_keys: e.target.checked ? [...(rule.criteria?.role_keys ?? []), r.key] : (rule.criteria?.role_keys ?? []).filter((x) => x !== r.key) } })} />{r.name}</label>)}</div></Field>
          <Field label="Units incl. everyone beneath (empty = any)"><select multiple className="input !h-28" value={rule.criteria?.unit_ids ?? []} onChange={(e) => setRule({ ...rule, criteria: { ...rule.criteria, unit_ids: [...e.target.selectedOptions].map((o) => o.value) } })}>{units.map((u) => <option key={u.id} value={u.id}>{'— '.repeat(u.depth)}{u.name}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-3 items-end"><Field label="Due (days after enrolment)"><input type="number" min={1} className="input" value={rule.due_in_days ?? ''} onChange={(e) => setRule({ ...rule, due_in_days: e.target.value ? +e.target.value : null })} /></Field>
            <div className="space-y-2"><Switch checked={!!rule.is_mandatory} onChange={(v) => setRule({ ...rule, is_mandatory: v })} label="Mandatory" /><Switch checked={rule.is_active ?? true} onChange={(v) => setRule({ ...rule, is_active: v })} label="Active" /></div></div>
        </div>}
      </Modal>
    </div>
  );
}
