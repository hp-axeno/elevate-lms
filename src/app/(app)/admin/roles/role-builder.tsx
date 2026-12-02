'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Spinner, Switch, toast, useConfirm, Select } from '@/components/ui';
import { cn } from '@/lib/utils';

type Role = { id: string; key: string; name: string; description: string; data_scope: string; is_system: boolean; is_active: boolean; default_path_id: string | null; level_depth: number | null };
type Perm = { code: string; category: string; label: string; description: string; admin_only: boolean };
const SCOPES: [string, string][] = [['self', 'Own data only'], ['reports', 'Everyone reporting to them (direct + indirect, any manager link)'], ['unit', 'Everyone in their unit subtree (or a scoped unit)'], ['org', 'Whole organisation (built-in only)']];

export function RoleBuilder({ roles, perms, rp, holders, paths, levels, orgId }: { roles: Role[]; perms: Perm[]; rp: { role_id: string; permission_code: string }[]; holders: Record<string, number>; paths: { id: string; title: string }[]; levels: { depth: number; name: string }[]; orgId: string }) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [selId, setSelId] = useState<string | 'new'>(roles[0]?.id ?? 'new');
  const base = selId === 'new' ? null : roles.find((r) => r.id === selId) ?? null;
  const [draft, setDraft] = useState<Partial<Role>>(base ?? { name: '', key: '', description: '', data_scope: 'self', is_active: true });
  const [codes, setCodes] = useState<Set<string>>(new Set(rp.filter((x) => x.role_id === base?.id).map((x) => x.permission_code)));
  const [busy, setBusy] = useState(false);
  const pick = (id: string | 'new', from?: Role, permSet?: string[]) => {
    setSelId(id); const r = id === 'new' ? null : roles.find((x) => x.id === id)!;
    setDraft(from ? { ...from, name: `${from.name} (copy)`, key: '', is_system: false, data_scope: from.data_scope === 'org' ? 'unit' : from.data_scope } : r ?? { name: '', key: '', description: '', data_scope: 'self', is_active: true });
    setCodes(new Set(permSet ?? rp.filter((x) => x.role_id === r?.id).map((x) => x.permission_code)));
  };
  const locked = !!base?.is_system;
  const cats = [...new Set(perms.map((p) => p.category))];

  async function save() {
    setBusy(true);
    try {
      const key = (draft.key || draft.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      const payload = { name: draft.name, description: draft.description ?? '', data_scope: draft.data_scope, is_active: draft.is_active, default_path_id: draft.default_path_id || null, level_depth: draft.level_depth ?? null };
      let id = base?.id;
      if (!id) { const { data, error } = await sb.from('roles').insert({ ...payload, org_id: orgId, key }).select('id').single(); if (error) throw error; id = data.id; }
      else { const { error } = await sb.from('roles').update(locked ? { description: payload.description, default_path_id: payload.default_path_id, level_depth: payload.level_depth, name: payload.name } : payload).eq('id', id); if (error) throw error; }
      if (!locked) {
        const cur = new Set(rp.filter((x) => x.role_id === id).map((x) => x.permission_code));
        const add = [...codes].filter((c) => !cur.has(c)); const rem = [...cur].filter((c) => !codes.has(c));
        if (rem.length) { const { error } = await sb.from('role_permissions').delete().eq('role_id', id).in('permission_code', rem); if (error) throw error; }
        if (add.length) { const { error } = await sb.from('role_permissions').insert(add.map((c) => ({ role_id: id, permission_code: c }))); if (error) throw error; }
      }
      toast.success('Role saved'); router.refresh(); setSelId(id!);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function del() {
    if (!base) return;
    if (holders[base.id]) return toast.error(`Role is held by ${holders[base.id]} user(s). Deactivate it instead.`);
    if (!(await confirm(`Delete role "${base.name}"?`, true))) return;
    await sb.from('role_permissions').delete().eq('role_id', base.id);
    const { error } = await sb.from('roles').delete().eq('id', base.id);
    if (error) toast.error(error.message); else { toast.success('Deleted'); router.refresh(); pick('new'); }
  }
  return (
    <div className="grid lg:grid-cols-[300px_1fr] gap-6">
      {node}
      <div className="card p-2 h-fit">
        <button className="btn-primary w-full mb-2" onClick={() => pick('new')}><Plus className="h-4 w-4" />New custom role</button>
        <ul className="space-y-0.5">{roles.map((r) => (
          <li key={r.id}><button onClick={() => pick(r.id)} className={cn('w-full text-left px-3 py-2 rounded-brand text-sm flex items-center gap-2', selId === r.id ? 'bg-primary text-primary-fg' : 'hover:bg-ink/5', !r.is_active && 'opacity-50')}>
            {r.is_system ? <Lock className="h-3.5 w-3.5 opacity-60" /> : <ShieldCheck className="h-3.5 w-3.5 opacity-60" />}<span className="flex-1 truncate">{r.name}</span><span className="text-[11px] opacity-70">{holders[r.id] ?? 0}</span></button></li>))}</ul>
      </div>
      <div className="card p-5 space-y-5">
        <div className="flex flex-wrap gap-2 items-center">
          <h2 className="text-xl caps flex-1">{base ? base.name : 'New role'}{locked && <span className="chip bg-ink/10 ml-2 text-xs normal-case tracking-normal"><Lock className="h-3 w-3" />Built-in: permissions locked</span>}</h2>
          {base && <button className="btn-outline btn-sm" onClick={() => pick('new', base, [...codes].filter((c) => !perms.find((p) => p.code === c)?.admin_only))}><Copy className="h-3.5 w-3.5" />Clone</button>}
          {base && !base.is_system && <button className="btn-ghost btn-sm text-danger" onClick={del}><Trash2 className="h-3.5 w-3.5" />Delete</button>}
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          <Field label="Name"><input className="input" value={draft.name ?? ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
          <Field label="Key"><input className="input font-mono" value={base ? base.key : (draft.key ?? '')} disabled={!!base} placeholder="auto from name" onChange={(e) => setDraft({ ...draft, key: e.target.value })} /></Field>
          <Field label="Description" className="md:col-span-2"><input className="input" value={draft.description ?? ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
          <Field label="Default learning path" hint="New people in this role are enrolled automatically (HA-15)."><Select className="input" value={draft.default_path_id ?? ''} onChange={(e) => setDraft({ ...draft, default_path_id: e.target.value || null })}><option value="">None</option>{paths.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field>
          <Field label="Hierarchy level"><Select className="input" value={draft.level_depth ?? ''} onChange={(e) => setDraft({ ...draft, level_depth: e.target.value === '' ? null : +e.target.value })}><option value="">Any</option>{levels.map((l) => <option key={l.depth} value={l.depth}>{l.name}</option>)}</Select></Field>
        </div>
        <div><p className="label">Data visibility</p>
          <div className="grid md:grid-cols-2 gap-2">{SCOPES.map(([v, l]) => (
            <label key={v} className={cn('card p-3 flex gap-2 text-sm cursor-pointer', draft.data_scope === v && 'border-accent ring-1 ring-accent', (locked || (v === 'org' && !base?.is_system)) && 'opacity-50 cursor-not-allowed')}>
              <input type="radio" disabled={locked || (v === 'org' && !base?.is_system)} checked={draft.data_scope === v} onChange={() => setDraft({ ...draft, data_scope: v })} /><span><b className="capitalize">{v}</b><span className="block text-xs text-muted">{l}</span></span></label>))}</div></div>
        <div><p className="label">Permissions</p>
          <div className="grid md:grid-cols-2 gap-4">{cats.map((c) => (
            <div key={c}><p className="text-xs font-medium mb-1">{c}</p>{perms.filter((p) => p.category === c).map((p) => {
              const disabled = locked || (p.admin_only && !base?.is_system);
              return <label key={p.code} className={cn('flex gap-2 py-1 text-sm', disabled && 'opacity-50')} title={p.admin_only ? 'Reserved for the built-in administrator role' : p.description}>
                <input type="checkbox" disabled={disabled} checked={codes.has(p.code)} onChange={(e) => setCodes((s) => { const n = new Set(s); e.target.checked ? n.add(p.code) : n.delete(p.code); return n; })} />
                <span>{p.label}<span className="block text-[11px] text-muted">{p.description}{p.admin_only && ' · admin only'}</span></span></label>; })}</div>))}</div></div>
        <div className="flex items-center gap-4 pt-3 border-t border-line">
          <Switch checked={!!draft.is_active} onChange={(v) => setDraft({ ...draft, is_active: v })} label="Active" disabled={locked} />
          <div className="flex-1" /><button className="btn-primary" disabled={busy || !draft.name} onClick={save}>{busy && <Spinner />}Save role</button>
        </div>
      </div>
    </div>
  );
}
