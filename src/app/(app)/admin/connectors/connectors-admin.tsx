'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bot, CheckCircle2, Mail, MessageSquare, Plug, RefreshCw, Smartphone, Trash2, Users, Webhook, XCircle, Zap, BookOpenCheck, Copy, MessageCircle, MessageSquareText } from 'lucide-react';
import { Field, Modal, Spinner, StatusPill, Switch, Tabs, toast, useConfirm } from '@/components/ui';
import { fmtDateTime } from '@/lib/utils';
import type { FieldDef } from '@/lib/connectors/registry';

type Def = { type: string; name: string; category: string; description: string; config: FieldDef[]; secrets: FieldDef[]; events: string[]; inbound?: boolean; canDispatch: boolean };
type Conn = { id: string; type: string; name: string; config: Record<string, string>; events: string[]; is_enabled: boolean; last_status: string | null; last_run_at: string | null };
type Run = { id: number; connector_id: string; event: string; status: string; duration_ms: number; detail: Record<string, unknown>; created_at: string };
const ICON: Record<string, typeof Plug> = { Email: Mail, Messaging: MessageSquare, AI: Bot, 'Learning records': BookOpenCheck, 'Identity & HR': Users, Push: Smartphone, Automation: Webhook, SMS: MessageSquareText, WhatsApp: MessageCircle };

export function ConnectorsAdmin({ catalog, connectors, runs, eventLabels, site }: { catalog: Def[]; connectors: Conn[]; runs: Run[]; eventLabels: Record<string, string>; site: string }) {
  const router = useRouter(); const { confirm, node } = useConfirm();
  const [tab, setTab] = useState<'installed' | 'catalog' | 'activity'>(connectors.length ? 'installed' : 'catalog');
  const [edit, setEdit] = useState<{ def: Def; conn?: Conn } | null>(null);
  const [form, setForm] = useState<{ name: string; config: Record<string, string>; secrets: Record<string, string>; events: string[]; is_enabled: boolean }>({ name: '', config: {}, secrets: {}, events: [], is_enabled: true });
  const [busy, setBusy] = useState<string | null>(null); const [token, setToken] = useState<string | null>(null);
  const def = (t: string) => catalog.find((d) => d.type === t)!;
  const open = (d: Def, c?: Conn) => { setEdit({ def: d, conn: c }); setForm({ name: c?.name ?? d.name, config: { ...(c?.config ?? {}) }, secrets: {}, events: c?.events ?? d.events.slice(0, 3), is_enabled: c?.is_enabled ?? true }); setToken(null); };
  async function call(body: object) { const r = await fetch('/api/admin/connectors', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }
  async function save() {
    if (!edit) return; setBusy('save');
    try { const j = await call({ action: 'save', id: edit.conn?.id, type: edit.def.type, ...form }); toast.success('Connector saved'); if (j.token) setToken(j.token); else setEdit(null); router.refresh(); setTab('installed'); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  }
  async function act(action: 'test' | 'sync' | 'delete' | 'rotate', c: Conn) {
    if (action === 'delete' && !(await confirm(`Remove ${c.name}? Its secrets are deleted.`, true))) return;
    setBusy(action + c.id);
    try { const j = await call({ action, id: c.id });
      if (action === 'test') toast.success(j.message ?? 'Connection OK'); else if (action === 'sync') toast.success(`Sync: ${j.created} created, ${j.updated} updated, ${j.errors.length} errors`);
      else if (action === 'rotate') { setToken(j.token); setEdit({ def: def(c.type), conn: c }); } else toast.success('Removed');
      router.refresh();
    } catch (e) { toast.error((e as Error).message); router.refresh(); } finally { setBusy(null); }
  }
  const cats = [...new Set(catalog.map((d) => d.category))];
  return (
    <div className="space-y-4">
      {node}
      <Tabs tabs={[{ id: 'installed', label: `Configured (${connectors.length})` }, { id: 'catalog', label: `Catalogue (${catalog.length})` }, { id: 'activity', label: 'Activity' }]} value={tab} onChange={setTab} />
      {tab === 'installed' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {connectors.length === 0 && <p className="text-sm text-muted">No connectors yet. Add one from the catalogue.</p>}
          {connectors.map((c) => { const d = def(c.type); const I = ICON[d?.category] ?? Plug; const ok = c.last_status === 'ok'; return (
            <div key={c.id} className="card p-4 flex flex-col gap-3">
              <div className="flex items-start gap-3"><span className="h-10 w-10 rounded-brand bg-surface-alt flex items-center justify-center"><I className="h-5 w-5" /></span>
                <div className="flex-1 min-w-0"><p className="font-medium truncate">{c.name}</p><p className="text-xs text-muted">{d?.name}</p></div><StatusPill status={c.is_enabled ? 'active' : 'archived'} /></div>
              {c.events.length > 0 && <div className="flex flex-wrap gap-1">{c.events.map((e) => <span key={e} className="chip bg-surface-alt text-[10px]">{eventLabels[e] ?? e}</span>)}</div>}
              <p className="text-xs flex items-center gap-1">{c.last_status ? (ok ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <XCircle className="h-3.5 w-3.5 text-danger" />) : null}
                <span className={ok ? 'text-success' : c.last_status ? 'text-danger' : 'text-muted'}>{c.last_status ?? 'Not tested yet'}</span>{c.last_run_at && <span className="text-muted"> · {fmtDateTime(c.last_run_at)}</span>}</p>
              <div className="flex gap-1 mt-auto flex-wrap">
                <button className="btn-outline btn-sm" onClick={() => act('test', c)} disabled={!!busy}>{busy === 'test' + c.id ? <Spinner /> : <Zap className="h-3.5 w-3.5" />}Test</button>
                {c.type === 'rest_user_sync' && <button className="btn-outline btn-sm" onClick={() => act('sync', c)} disabled={!!busy}>{busy === 'sync' + c.id ? <Spinner /> : <RefreshCw className="h-3.5 w-3.5" />}Sync now</button>}
                {c.type === 'scim' && <button className="btn-outline btn-sm" onClick={() => act('rotate', c)} disabled={!!busy}>Rotate token</button>}
                <button className="btn-ghost btn-sm" onClick={() => open(d, c)}>Configure</button>
                <button className="btn-ghost btn-sm text-danger ml-auto" onClick={() => act('delete', c)} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>); })}
        </div>
      )}
      {tab === 'catalog' && cats.map((cat) => (
        <section key={cat}><p className="eyebrow mb-2">{cat}</p>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3 mb-6">{catalog.filter((d) => d.category === cat).map((d) => { const I = ICON[d.category] ?? Plug; return (
            <button key={d.type} onClick={() => open(d)} className="card p-4 text-left hover:shadow-lift transition flex gap-3"><span className="h-10 w-10 rounded-brand bg-surface-alt flex items-center justify-center shrink-0"><I className="h-5 w-5" /></span>
              <span><span className="block font-medium">{d.name}</span><span className="block text-xs text-muted mt-0.5">{d.description}</span>{d.canDispatch && <span className="chip bg-accent/10 text-accent text-[10px] mt-2">Event-driven</span>}{d.inbound && <span className="chip bg-accent/10 text-accent text-[10px] mt-2">Inbound</span>}</span></button>); })}</div>
        </section>))}
      {tab === 'activity' && (
        <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>When</th><th>Connector</th><th>Event</th><th>Result</th><th>Time</th><th>Detail</th></tr></thead>
          <tbody>{runs.map((r) => <tr key={r.id}><td className="text-xs">{fmtDateTime(r.created_at)}</td><td>{connectors.find((c) => c.id === r.connector_id)?.name}</td><td className="text-xs">{r.event}</td>
            <td><StatusPill status={r.status} /></td><td className="text-xs">{r.duration_ms}ms</td><td className="text-xs text-muted max-w-xs truncate">{JSON.stringify(r.detail)}</td></tr>)}</tbody></table></div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.def.name ?? ''} size="lg" footer={!token && <button className="btn-primary" disabled={busy === 'save'} onClick={save}>{busy === 'save' && <Spinner />}Save</button>}>
        {edit && (token ? (
          <div className="space-y-3"><p className="text-sm">Copy this SCIM token now. It will not be shown again.</p>
            <div className="flex gap-2"><input readOnly className="input font-mono text-xs" value={token} /><button className="btn-outline" onClick={() => { navigator.clipboard.writeText(token); toast.success('Copied'); }}><Copy className="h-4 w-4" /></button></div>
            <p className="text-sm">SCIM base URL: <code className="text-xs bg-surface-alt px-1">{site || window.location.origin}/api/scim/v2</code></p></div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted">{edit.def.description}</p>
            <Field label="Display name"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            {edit.def.config.length > 0 && <div className="grid md:grid-cols-2 gap-3">{edit.def.config.map((f) => (
              <Field key={f.key} label={f.label + (f.required ? ' *' : '')} hint={f.help}><input className="input" type={f.type === 'number' ? 'number' : 'text'} placeholder={f.placeholder} value={form.config[f.key] ?? ''} onChange={(e) => setForm({ ...form, config: { ...form.config, [f.key]: e.target.value } })} /></Field>))}</div>}
            {edit.def.secrets.length > 0 && <div className="border border-line rounded-brand p-3 space-y-3"><p className="label">Secrets (write-only{edit.conn ? '; leave blank to keep the current value' : ''})</p>
              {edit.def.secrets.map((f) => (
                <Field key={f.key} label={f.label + (f.required && !edit.conn ? ' *' : '')} hint={f.help}>{f.type === 'textarea'
                  ? <textarea className="input font-mono text-xs" rows={5} value={form.secrets[f.key] ?? ''} placeholder={edit.conn ? '••••••• (unchanged)' : f.placeholder} onChange={(e) => setForm({ ...form, secrets: { ...form.secrets, [f.key]: e.target.value } })} />
                  : <input className="input" type="password" autoComplete="off" value={form.secrets[f.key] ?? ''} placeholder={edit.conn ? '••••••• (unchanged)' : f.placeholder} onChange={(e) => setForm({ ...form, secrets: { ...form.secrets, [f.key]: e.target.value } })} />}</Field>))}
              {edit.def.type === 'scim' && !edit.conn && <p className="text-xs text-muted">Leave the token blank to generate a strong random token.</p>}</div>}
            {edit.def.events.length > 0 && <Field label="Send these events"><div className="grid md:grid-cols-2 gap-1">{edit.def.events.map((e) => (
              <label key={e} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.events.includes(e)} onChange={(x) => setForm({ ...form, events: x.target.checked ? [...form.events, e] : form.events.filter((y) => y !== e) })} />{eventLabels[e] ?? e}</label>))}</div></Field>}
            <Switch checked={form.is_enabled} onChange={(v) => setForm({ ...form, is_enabled: v })} label="Enabled" />
          </div>
        ))}
      </Modal>
    </div>
  );
}
