'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Modal, Tabs, toast } from '@/components/ui';
import { fmtDate } from '@/lib/utils';

type A = { id: string; title: string; body: string; link: string | null; audience: { role_keys?: string[]; unit_ids?: string[] }; starts_at: string; ends_at: string | null };
type J = { id: string; title: string; description: string; url: string | null; module_ids: string[] };
export function AnnouncementsAdmin({ ann, aids, units, roles, modules, me }: { ann: A[]; aids: J[]; units: { id: string; name: string; depth: number }[]; roles: { key: string; name: string }[]; modules: { id: string; title: string }[]; me: { id: string; orgId: string } }) {
  const router = useRouter(); const sb = supabaseBrowser();
  const [tab, setTab] = useState<'ann' | 'aids'>('ann'); const [a, setA] = useState<Partial<A> | null>(null); const [j, setJ] = useState<Partial<J> | null>(null);
  const done = (error: { message: string } | null, ok: string) => { if (error) toast.error(error.message); else { toast.success(ok); setA(null); setJ(null); router.refresh(); } };
  return (
    <div className="space-y-4">
      <Tabs tabs={[{ id: 'ann', label: 'Announcements' }, { id: 'aids', label: 'Job aids' }]} value={tab} onChange={setTab} />
      {tab === 'ann' ? (<>
        <button className="btn-primary" onClick={() => setA({ audience: {}, starts_at: new Date().toISOString() })}><Plus className="h-4 w-4" />New announcement</button>
        <div className="card divide-y divide-line">{ann.map((x) => <div key={x.id} className="p-4 flex gap-3 items-start cursor-pointer hover:bg-ink/[.02]" onClick={() => setA(x)}>
          <div className="flex-1"><p className="font-medium">{x.title}</p><p className="text-sm text-muted line-clamp-1">{x.body}</p><p className="text-xs text-muted mt-1">{fmtDate(x.starts_at)} → {x.ends_at ? fmtDate(x.ends_at) : 'no end'} · {x.audience?.unit_ids?.length ? `${x.audience.unit_ids.length} unit(s)` : 'everyone'}</p></div>
          <button className="btn-ghost btn-sm text-danger" onClick={async (e) => { e.stopPropagation(); const { error } = await sb.from('announcements').delete().eq('id', x.id); done(error, 'Deleted'); }} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div></>) : (<>
        <button className="btn-primary" onClick={() => setJ({ module_ids: [] })}><Plus className="h-4 w-4" />New job aid</button>
        <div className="grid md:grid-cols-2 gap-3">{aids.map((x) => <button key={x.id} className="card p-4 text-left" onClick={() => setJ(x)}><p className="font-medium">{x.title}</p><p className="text-sm text-muted">{x.description}</p><p className="text-xs text-muted mt-1">{x.module_ids.length} linked module(s)</p></button>)}</div></>)}
      <Modal open={!!a} onClose={() => setA(null)} title="Announcement" footer={<button className="btn-primary" disabled={!a?.title || !a?.body} onClick={async () => {
        const row = { org_id: me.orgId, title: a!.title, body: a!.body, link: a!.link || null, audience: a!.audience ?? {}, starts_at: a!.starts_at, ends_at: a!.ends_at || null, created_by: me.id };
        const { error } = a!.id ? await sb.from('announcements').update(row).eq('id', a!.id) : await sb.from('announcements').insert(row); done(error, 'Saved'); }}>Save</button>}>
        {a && <div className="space-y-3">
          <Field label="Title"><input className="input" value={a.title ?? ''} onChange={(e) => setA({ ...a, title: e.target.value })} /></Field>
          <Field label="Message"><textarea className="input" rows={3} value={a.body ?? ''} onChange={(e) => setA({ ...a, body: e.target.value })} /></Field>
          <Field label="Link (optional)"><input className="input" value={a.link ?? ''} onChange={(e) => setA({ ...a, link: e.target.value })} placeholder="/learn/paths/…" /></Field>
          <div className="grid grid-cols-2 gap-2"><Field label="Starts"><input type="date" className="input" value={a.starts_at?.slice(0, 10) ?? ''} onChange={(e) => setA({ ...a, starts_at: new Date(e.target.value).toISOString() })} /></Field>
            <Field label="Ends"><input type="date" className="input" value={a.ends_at?.slice(0, 10) ?? ''} onChange={(e) => setA({ ...a, ends_at: e.target.value ? new Date(e.target.value + 'T23:59:00').toISOString() : null })} /></Field></div>
          <Field label="Audience: units (empty = everyone)"><select multiple className="input !h-24" value={a.audience?.unit_ids ?? []} onChange={(e) => setA({ ...a, audience: { ...a.audience, unit_ids: [...e.target.selectedOptions].map((o) => o.value) } })}>{units.map((u) => <option key={u.id} value={u.id}>{'— '.repeat(u.depth)}{u.name}</option>)}</select></Field>
          <Field label="Audience: roles"><div className="flex flex-wrap gap-2">{roles.map((r) => <label key={r.key} className="chip border border-line"><input type="checkbox" checked={a.audience?.role_keys?.includes(r.key) ?? false} onChange={(e) => setA({ ...a, audience: { ...a.audience, role_keys: e.target.checked ? [...(a.audience?.role_keys ?? []), r.key] : (a.audience?.role_keys ?? []).filter((k) => k !== r.key) } })} />{r.name}</label>)}</div></Field>
        </div>}
      </Modal>
      <Modal open={!!j} onClose={() => setJ(null)} title="Job aid" footer={<button className="btn-primary" disabled={!j?.title} onClick={async () => {
        const row = { org_id: me.orgId, title: j!.title, description: j!.description ?? '', url: j!.url || null, module_ids: j!.module_ids ?? [], created_by: me.id };
        const { error } = j!.id ? await sb.from('job_aids').update(row).eq('id', j!.id) : await sb.from('job_aids').insert(row); done(error, 'Saved'); }}>Save</button>}>
        {j && <div className="space-y-3">
          <Field label="Title"><input className="input" value={j.title ?? ''} onChange={(e) => setJ({ ...j, title: e.target.value })} /></Field>
          <Field label="Description"><input className="input" value={j.description ?? ''} onChange={(e) => setJ({ ...j, description: e.target.value })} /></Field>
          <Field label="File or page URL"><input className="input" value={j.url ?? ''} onChange={(e) => setJ({ ...j, url: e.target.value })} /></Field>
          <Field label="Show on modules"><select multiple className="input !h-32" value={j.module_ids ?? []} onChange={(e) => setJ({ ...j, module_ids: [...e.target.selectedOptions].map((o) => o.value) })}>{modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select></Field>
        </div>}
      </Modal>
    </div>
  );
}
