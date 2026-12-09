'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, KeyRound, Plus, Search, Trash2, Upload, UserCheck, UserX } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { saveFile } from '@/lib/save-file';
import { Avatar, Field, Modal, Spinner, StatusPill, toast, useConfirm, Select } from '@/components/ui';
import { fmtDate, parseCsv, toCsv } from '@/lib/utils';
import { firstInvalid, validateNewUser, type NewUserErrors, type NewUserForm } from '@/lib/users/validation';

type U = { id: string; email: string; full_name: string; job_title: string | null; status: string; xp: number; level: number; last_active_on: string | null; employee_code: string | null };
type Unit = { id: string; name: string; code: string | null; depth: number; status: string };
type Role = { id: string; key: string; name: string; is_system: boolean; is_active: boolean; data_scope: string };
type Mem = { id: string; user_id: string; unit_id: string; is_primary: boolean };
type UR = { id: string; user_id: string; role_id: string; scope_unit_id: string | null; expires_at: string | null };
type Line = { id: string; employee_id: string; manager_id: string; relation_type: string };

export function UsersAdmin({ users, units, roles, memberships, userRoles, lines, me }: { users: U[]; units: Unit[]; roles: Role[]; memberships: Mem[]; userRoles: UR[]; lines: Line[]; me: { id: string; orgId: string; canRoles: boolean; canHierarchy: boolean } }) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [q, setQ] = useState(''); const [roleF, setRoleF] = useState(''); const [unitF, setUnitF] = useState(''); const [statusF, setStatusF] = useState('active');
  const [sel, setSel] = useState<U | null>(null); const [create, setCreate] = useState(false); const [imp, setImp] = useState(false);
  const unitName = (id: string) => units.find((u) => u.id === id)?.name ?? '—';
  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? '—';
  const userName = (id: string) => users.find((u) => u.id === id)?.full_name ?? '—';
  const list = useMemo(() => users.filter((u) => (!q || `${u.full_name} ${u.email} ${u.employee_code ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    && (!statusF || u.status === statusF) && (!roleF || userRoles.some((r) => r.user_id === u.id && r.role_id === roleF)) && (!unitF || memberships.some((m) => m.user_id === u.id && m.unit_id === unitF))), [users, q, statusF, roleF, unitF, userRoles, memberships]);

  async function api(body: object) {
    const r = await fetch('/api/admin/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error); return j;
  }
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast.success(ok); router.refresh(); } catch (e) { toast.error((e as Error).message); } };

  return (
    <div className="space-y-3">
      {node}
      <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1"><Search className="h-4 w-4 absolute left-3 top-3 text-muted" /><input className="input pl-9" placeholder="Search name, email or employee code" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select className="input lg:w-44" value={roleF} onChange={(e) => setRoleF(e.target.value)} aria-label="Role"><option value="">All roles</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
        <Select className="input lg:w-48" value={unitF} onChange={(e) => setUnitF(e.target.value)} aria-label="Unit"><option value="">All units</option>{units.map((u) => <option key={u.id} value={u.id}>{'— '.repeat(u.depth)}{u.name}</option>)}</Select>
        <Select className="input lg:w-36" value={statusF} onChange={(e) => setStatusF(e.target.value)} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="deactivated">Deactivated</option></Select>
        <button className="btn-primary" onClick={() => setCreate(true)}><Plus className="h-4 w-4" />Add user</button>
        <button className="btn-outline" onClick={() => setImp(true)}><Upload className="h-4 w-4" />Import</button>
      </div>
      <p className="text-xs text-muted">{list.length} of {users.length} users</p>
      <div className="card overflow-x-auto"><table className="tbl min-w-[860px]"><thead><tr><th>User</th><th>Units</th><th>Roles</th><th>Managers</th><th>Status</th><th>Last active</th></tr></thead>
        <tbody>{list.map((u) => (
          <tr key={u.id} className="cursor-pointer" onClick={() => setSel(u)}>
            <td><div className="flex items-center gap-3"><Avatar name={u.full_name} size={30} /><div><p className="font-medium">{u.full_name}</p><p className="text-xs text-muted">{u.email}</p></div></div></td>
            <td className="text-sm">{memberships.filter((m) => m.user_id === u.id).map((m) => unitName(m.unit_id)).join(', ') || '—'}</td>
            <td><div className="flex flex-wrap gap-1">{userRoles.filter((r) => r.user_id === u.id).map((r) => <span key={r.id} className="chip bg-surface-alt text-[11px]">{roleName(r.role_id)}{r.scope_unit_id ? ` @ ${unitName(r.scope_unit_id)}` : ''}</span>)}</div></td>
            <td className="text-xs">{lines.filter((l) => l.employee_id === u.id).map((l) => `${userName(l.manager_id)}${l.relation_type !== 'solid' ? ` (${l.relation_type})` : ''}`).join(', ') || '—'}</td>
            <td><StatusPill status={u.status} /></td><td className="text-xs text-muted">{fmtDate(u.last_active_on)}</td></tr>))}</tbody></table></div>

      {/* user drawer */}
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.full_name ?? ''} size="lg" footer={sel && <>
        <button className="btn-ghost" onClick={() => run(() => api({ action: 'reset', user_id: sel.id }), 'Password reset email sent')}><KeyRound className="h-4 w-4" />Send password reset</button>
        {sel.status === 'active' ? <button className="btn-danger" disabled={sel.id === me.id} onClick={async () => { if (await confirm(`Deactivate ${sel.full_name}? They are signed out everywhere. History and reports are kept.`, true)) run(() => api({ action: 'status', user_id: sel.id, status: 'deactivated' }), 'Deactivated').then(() => setSel(null)); }}><UserX className="h-4 w-4" />Deactivate</button>
          : <button className="btn-primary" onClick={() => run(() => api({ action: 'status', user_id: sel.id, status: 'active' }), 'Reactivated').then(() => setSel(null))}><UserCheck className="h-4 w-4" />Reactivate</button>}</>}>
        {sel && <UserDetail u={sel} units={units} roles={roles} users={users} mems={memberships.filter((m) => m.user_id === sel.id)} urs={userRoles.filter((r) => r.user_id === sel.id)} lines={lines.filter((l) => l.employee_id === sel.id)} me={me} onChange={() => router.refresh()} />}
      </Modal>
      <CreateUser open={create} onClose={() => setCreate(false)} units={units} roles={roles} existingEmails={users.map((u) => u.email)} onDone={() => router.refresh()} api={api} />
      <ImportUsers open={imp} onClose={() => setImp(false)} onDone={() => router.refresh()} />
    </div>
  );
}

function UserDetail({ u, units, roles, users, mems, urs, lines, me, onChange }: { u: U; units: Unit[]; roles: Role[]; users: U[]; mems: Mem[]; urs: UR[]; lines: Line[]; me: { id: string; orgId: string; canRoles: boolean; canHierarchy: boolean }; onChange: () => void }) {
  const sb = supabaseBrowser();
  const [name, setName] = useState(u.full_name); const [title, setTitle] = useState(u.job_title ?? ''); const [code, setCode] = useState(u.employee_code ?? '');
  const [newUnit, setNewUnit] = useState(''); const [newRole, setNewRole] = useState(''); const [roleScope, setRoleScope] = useState(''); const [newMgr, setNewMgr] = useState(''); const [mgrType, setMgrType] = useState('solid');
  const go = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => { const { error } = await p; if (error) toast.error(error.message); else { toast.success(ok); onChange(); } };
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-3 gap-3">
        <Field label="Full name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Job title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Employee code"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
      </div>
      <button className="btn-outline btn-sm" onClick={() => go(sb.from('profiles').update({ full_name: name, job_title: title, employee_code: code || null }).eq('id', u.id), 'Profile saved')}>Save profile</button>

      <section><p className="label">Position in hierarchy</p>
        <ul className="space-y-1 mb-2">{mems.map((m) => <li key={m.id} className="flex items-center gap-2 text-sm card px-3 py-2"><span className="flex-1">{units.find((x) => x.id === m.unit_id)?.name}{m.is_primary && <span className="chip bg-ink/10 ml-2">Primary</span>}</span>
          {me.canHierarchy && <button className="btn-ghost btn-sm text-danger" onClick={() => go(sb.from('unit_memberships').update({ valid_to: today }).eq('id', m.id), 'Moved out (history kept)')}>End</button>}</li>)}</ul>
        {me.canHierarchy && <div className="flex gap-2"><Select className="input" value={newUnit} onChange={(e) => setNewUnit(e.target.value)}><option value="">Add to unit…</option>{units.filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{'— '.repeat(x.depth)}{x.name}</option>)}</Select>
          <button className="btn-outline" disabled={!newUnit} onClick={async () => {
            const prim = mems.find((m) => m.is_primary); if (prim) await sb.from('unit_memberships').update({ valid_to: today }).eq('id', prim.id);
            await go(sb.from('unit_memberships').insert({ org_id: me.orgId, user_id: u.id, unit_id: newUnit, is_primary: true }), 'Moved'); setNewUnit(''); }}>Move here</button>
          <button className="btn-ghost" disabled={!newUnit} onClick={() => go(sb.from('unit_memberships').insert({ org_id: me.orgId, user_id: u.id, unit_id: newUnit, is_primary: false }), 'Added as secondary')}>Add secondary</button></div>}
      </section>

      <section><p className="label">Managers (multi-manager linkage)</p>
        <ul className="space-y-1 mb-2">{lines.map((l) => <li key={l.id} className="flex items-center gap-2 text-sm card px-3 py-2"><span className="flex-1">{users.find((x) => x.id === l.manager_id)?.full_name}<span className="chip bg-ink/10 ml-2">{l.relation_type}</span></span>
          {me.canHierarchy && <button className="btn-ghost btn-sm text-danger" onClick={() => go(sb.from('reporting_lines').update({ valid_to: today }).eq('id', l.id), 'Link ended')}><Trash2 className="h-3.5 w-3.5" /></button>}</li>)}</ul>
        {me.canHierarchy && <div className="flex gap-2"><Select className="input" value={newMgr} onChange={(e) => setNewMgr(e.target.value)}><option value="">Add manager…</option>{users.filter((x) => x.id !== u.id && x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select>
          <Select className="input w-36" value={mgrType} onChange={(e) => setMgrType(e.target.value)}>{['solid', 'dotted', 'functional', 'project'].map((t) => <option key={t}>{t}</option>)}</Select>
          <button className="btn-outline" disabled={!newMgr} onClick={async () => { await go(sb.from('reporting_lines').insert({ org_id: me.orgId, employee_id: u.id, manager_id: newMgr, relation_type: mgrType }), 'Manager linked'); setNewMgr(''); }}>Link</button></div>}
      </section>

      <section><p className="label">Roles</p>
        <ul className="space-y-1 mb-2">{urs.map((r) => { const role = roles.find((x) => x.id === r.role_id); return (
          <li key={r.id} className="flex items-center gap-2 text-sm card px-3 py-2"><span className="flex-1">{role?.name}<span className="text-xs text-muted ml-2">scope: {role?.data_scope}{r.scope_unit_id ? ` @ ${units.find((x) => x.id === r.scope_unit_id)?.name}` : ''}</span></span>
            {me.canRoles && <button className="btn-ghost btn-sm text-danger" onClick={() => go(sb.from('user_roles').delete().eq('id', r.id), 'Role removed')}><Trash2 className="h-3.5 w-3.5" /></button>}</li>); })}</ul>
        {me.canRoles && <div className="flex gap-2"><Select className="input" value={newRole} onChange={(e) => setNewRole(e.target.value)}><option value="">Assign role…</option>{roles.filter((r) => r.is_active).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
          <Select className="input" value={roleScope} onChange={(e) => setRoleScope(e.target.value)} aria-label="Scope"><option value="">Scope: own unit(s)</option>{units.map((x) => <option key={x.id} value={x.id}>Scope: {x.name}</option>)}</Select>
          <button className="btn-outline" disabled={!newRole} onClick={async () => { await go(sb.from('user_roles').insert({ org_id: me.orgId, user_id: u.id, role_id: newRole, scope_unit_id: roleScope || null }), 'Role assigned'); setNewRole(''); }}>Assign</button></div>}
      </section>
    </div>
  );
}

const EMPTY_USER: NewUserForm = { email: '', full_name: '', job_title: '', unit_code: '', roles: '', manager_email: '', password: '' };
function CreateUser({ open, onClose, units, roles, existingEmails, onDone, api }: { open: boolean; onClose: () => void; units: Unit[]; roles: Role[]; existingEmails: string[]; onDone: () => void; api: (b: object) => Promise<unknown> }) {
  const [f, setF] = useState<NewUserForm>(EMPTY_USER); const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<keyof NewUserForm, boolean>>>({}); const [submitted, setSubmitted] = useState(false);
  const errors: NewUserErrors = validateNewUser(f, { existingEmails });
  const show = (k: keyof NewUserForm) => (submitted || touched[k]) ? errors[k] : undefined;
  const set = (k: keyof NewUserForm, v: string) => setF((x) => ({ ...x, [k]: v }));
  const blur = (k: keyof NewUserForm) => setTouched((t) => ({ ...t, [k]: true }));
  const close = () => { setF(EMPTY_USER); setTouched({}); setSubmitted(false); onClose(); };
  const count = Object.keys(errors).length;
  async function go(e?: React.FormEvent) {
    e?.preventDefault(); if (busy) return;
    setSubmitted(true);
    const bad = firstInvalid(errors);
    if (bad) { document.getElementById(`nu-${bad}`)?.focus(); return; }
    setBusy(true);
    try { await api({ action: 'create', ...f, email: f.email.trim().toLowerCase(), full_name: f.full_name.trim(), manager_email: f.manager_email.trim() || undefined, password: f.password || undefined });
      toast.success(f.password ? 'User created' : 'User invited by email'); close(); onDone(); }
    catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={close} title="Add user" footer={<><p className="text-xs text-muted mr-auto self-center" role="status">{submitted && count ? `Fix ${count} ${count === 1 ? 'field' : 'fields'} to continue.` : <><span className="text-danger">*</span> Required</>}</p>
      <button type="button" className="btn-outline" onClick={close}>Cancel</button>
      <button type="submit" form="add-user-form" className="btn-primary" disabled={busy}>{busy && <Spinner />}Create</button></>}>
      <form id="add-user-form" noValidate onSubmit={go} className="grid sm:grid-cols-2 gap-3">
        <Field label="Email" required error={show('email')}><input id="nu-email" className="input" type="email" inputMode="email" autoComplete="off" required aria-required aria-invalid={!!show('email')} value={f.email} onChange={(e) => set('email', e.target.value)} onBlur={() => blur('email')} /></Field>
        <Field label="Full name" required error={show('full_name')}><input id="nu-full_name" className="input" required aria-required aria-invalid={!!show('full_name')} value={f.full_name} onChange={(e) => set('full_name', e.target.value)} onBlur={() => blur('full_name')} /></Field>
        <Field label="Job title" error={show('job_title')}><input id="nu-job_title" className="input" aria-invalid={!!show('job_title')} value={f.job_title} onChange={(e) => set('job_title', e.target.value)} onBlur={() => blur('job_title')} /></Field>
        <Field label="Unit" required error={show('unit_code')}><Select id="nu-unit_code" aria-invalid={!!show('unit_code')} value={f.unit_code} onChange={(e) => { set('unit_code', e.target.value); blur('unit_code'); }}><option value="">Choose a unit…</option>{units.filter((u) => u.code && u.status === 'active').map((u) => <option key={u.id} value={u.code!}>{'— '.repeat(u.depth)}{u.name}</option>)}</Select></Field>
        <Field label="Role" required error={show('roles')}><Select id="nu-roles" aria-invalid={!!show('roles')} value={f.roles} onChange={(e) => { set('roles', e.target.value); blur('roles'); }}><option value="">Choose a role…</option>{roles.filter((r) => r.is_active).map((r) => <option key={r.id} value={r.key}>{r.name}</option>)}</Select></Field>
        <Field label="Manager email" error={show('manager_email')} hint="Optional. Must be an existing user."><input id="nu-manager_email" className="input" type="email" inputMode="email" aria-invalid={!!show('manager_email')} value={f.manager_email} onChange={(e) => set('manager_email', e.target.value)} onBlur={() => blur('manager_email')} /></Field>
        <Field label="Temporary password (optional)" hint="At least 10 characters. Leave blank to email an invitation link instead." error={show('password')} className="sm:col-span-2"><input id="nu-password" className="input" type="password" autoComplete="new-password" aria-invalid={!!show('password')} value={f.password} onChange={(e) => set('password', e.target.value)} onBlur={() => blur('password')} /></Field>
      </form>
    </Modal>
  );
}

const TEMPLATE = [{ email: 'jane.doe@dealer.in', full_name: 'Jane Doe', job_title: 'Sales Consultant', unit_code: 'DL-S', roles: 'sales_consultant', manager_email: 'rohit@elevatelms.com', second_manager_email: '', employee_code: 'E1001', active: 'true' }];
function ImportUsers({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<Record<string, string>[]>([]); const [res, setRes] = useState<{ created: number; updated: number; deactivated: number; errors: { row: number; email: string; error: string }[] } | null>(null);
  const [busy, setBusy] = useState(false); const [deact, setDeact] = useState(false); const [applied, setApplied] = useState(false); const [pw, setPw] = useState('');
  const pwErr = pw && pw.length < 10 ? 'At least 10 characters.' : pw.length > 72 ? 'At most 72 characters.' : null;
  async function run(dryRun: boolean) {
    if (pwErr) return;
    setBusy(true);
    const r = await fetch('/api/admin/users/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rows, dryRun, deactivateMissing: deact, password: pw || undefined }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) return toast.error(j.error); setRes(j); if (!dryRun) { setApplied(true); toast.success('Import complete'); onDone(); }
  }
  return (
    <Modal open={open} onClose={() => { onClose(); setRows([]); setRes(null); setApplied(false); setPw(''); }} title="Bulk import users & hierarchy" size="lg"
      footer={<><button className="btn-outline" disabled={!rows.length || busy || !!pwErr} onClick={() => run(true)}>Validate</button><button className="btn-primary" disabled={!res || busy || applied || !!pwErr || res.errors.length === rows.length} onClick={() => run(false)}>{busy && <Spinner />}Import valid rows</button></>}>
      <div className="space-y-4">
        <p className="text-sm text-muted">Columns: email, full_name, job_title, unit_code, roles (separate several with ;), manager_email, second_manager_email, employee_code, active. Existing users are updated, not duplicated. Moves keep history.</p>
        <div className="flex gap-2 flex-wrap">
          <button className="btn-outline btn-sm" onClick={() => { saveFile({ filename: 'user-import-template.csv', mime: 'text/csv', text: toCsv(TEMPLATE) }).catch((e: Error) => toast.error(e.message || 'The file could not be saved.')); }}><Download className="h-3.5 w-3.5" />Template</button>
          <label className="btn-primary btn-sm cursor-pointer"><Upload className="h-3.5 w-3.5" />Choose CSV<input type="file" accept=".csv,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setRows(parseCsv(await f.text())); setRes(null); setApplied(false); }} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deact} onChange={(e) => setDeact(e.target.checked)} />Deactivate users missing from this file</label>
        </div>
        <Field label="Temporary password for new users (optional)" hint="Everyone CREATED by this import gets this password (10+ characters) and can sign in straight away. Leave blank to email invitation links instead. Existing users are never changed." error={pwErr}>
          <input id="imp-password" className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => { setPw(e.target.value); setRes(null); setApplied(false); }} aria-invalid={!!pwErr} />
        </Field>
        {rows.length > 0 && <p className="text-sm">{rows.length} rows loaded.</p>}
        {res && (
          <div className="card p-4 space-y-2">
            <p className="text-sm">{applied ? 'Applied' : 'Validation'}: <b>{res.created}</b> to create · <b>{res.updated}</b> to update{deact ? ` · ${res.deactivated} deactivated` : ''} · <b className={res.errors.length ? 'text-danger' : ''}>{res.errors.length}</b> errors</p>
            {res.errors.length > 0 && <div className="max-h-48 overflow-auto"><table className="tbl"><thead><tr><th>Row</th><th>Email</th><th>Error</th></tr></thead><tbody>{res.errors.map((e, i) => <tr key={i}><td>{e.row}</td><td>{e.email}</td><td className="text-danger">{e.error}</td></tr>)}</tbody></table></div>}
          </div>
        )}
      </div>
    </Modal>
  );
}
