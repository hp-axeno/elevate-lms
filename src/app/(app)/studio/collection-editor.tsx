'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowUp, Eye, GripVertical, Save, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { ReviewPanel } from '@/components/review-panel';
import { Field, PageHeader, Spinner, StatusPill, toast, useConfirm, Select } from '@/components/ui';

type Item = { id: string; title: string; status: string; prerequisite?: string | null };
type Coll = { id: string; title: string; code: string | null; description: string; status: string; slug: string | null; audience: { role_keys?: string[]; brand_tags?: string[] } };

/** Editor for a course catalogue (ordered courses + prerequisites) or a learning path (ordered catalogues). */
export function CollectionEditor({ kind, coll, items: initial, options, roles }: {
  kind: 'catalogue' | 'path'; coll: Coll; items: Item[]; options: Item[]; roles: { key: string; name: string }[];
}) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [c, setC] = useState(coll); const [items, setItems] = useState<Item[]>(initial); const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false);
  const locked = c.status === 'in_review';
  const table = kind === 'catalogue' ? 'catalogues' : 'learning_paths';
  const set = (p: Partial<Coll>) => { setC((x) => ({ ...x, ...p })); setDirty(true); };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= items.length) return; const l = [...items]; [l[i], l[j]] = [l[j]!, l[i]!]; setItems(l); setDirty(true); };
  const available = useMemo(() => options.filter((o) => !items.some((i) => i.id === o.id)), [options, items]);
  const issues = () => [...(!c.title.trim() ? ['Add a title'] : []), ...(!items.length ? [`Add at least one ${kind === 'catalogue' ? 'course' : 'catalogue'}`] : [])];

  async function save(): Promise<boolean> {
    setBusy(true);
    try {
      const { error } = await sb.from(table).update({ title: c.title, code: c.code || null, description: c.description, slug: c.slug || null, audience: c.audience,
        ...(c.status === 'published' ? {} : { status: c.status === 'archived' ? 'archived' : 'draft' }) }).eq('id', c.id);
      if (error) throw error;
      if (kind === 'catalogue') {
        const { error: e1 } = await sb.from('catalogue_modules').delete().eq('catalogue_id', c.id); if (e1) throw e1;
        if (items.length) { const { error: e2 } = await sb.from('catalogue_modules').insert(items.map((m, i) => ({ catalogue_id: c.id, module_id: m.id, position: i, prerequisite_module_id: m.prerequisite || null }))); if (e2) throw e2; }
      } else {
        const { error: e1 } = await sb.from('path_catalogues').delete().eq('path_id', c.id); if (e1) throw e1;
        if (items.length) { const { error: e2 } = await sb.from('path_catalogues').insert(items.map((x, i) => ({ path_id: c.id, catalogue_id: x.id, position: i }))); if (e2) throw e2; }
      }
      setDirty(false); toast.success('Saved'); router.refresh(); return true;
    } catch (e) { toast.error((e as Error).message); return false; } finally { setBusy(false); }
  }
  async function archive() {
    if (!(await confirm(`${c.status === 'archived' ? 'Restore' : 'Archive'} this ${kind === 'catalogue' ? 'catalogue' : 'learning path'}?`, c.status !== 'archived'))) return;
    const { error } = await sb.from(table).update({ status: c.status === 'archived' ? 'draft' : 'archived' }).eq('id', c.id);
    if (error) toast.error(error.message); else router.refresh();
  }
  const noun = kind === 'catalogue' ? 'Course catalogue' : 'Learning path';
  return (
    <div className="space-y-5">
      {node}
      <Link href="/studio" className="text-sm text-muted">← Studio</Link>
      <PageHeader eyebrow={noun} title={c.title || 'Untitled'} subtitle={<span className="flex items-center gap-2"><StatusPill status={c.status} />{c.status === 'published' && 'Live for learners.'}</span>}
        actions={<>
          <Link href={`/learn/${kind === 'catalogue' ? 'catalogues' : 'paths'}/${c.slug ?? c.id}`} target="_blank" className="btn-outline"><Eye className="h-4 w-4" />Preview</Link>
          <button className="btn-ghost" onClick={archive}>{c.status === 'archived' ? 'Restore' : 'Archive'}</button>
          <button className="btn-outline" disabled={busy || locked} onClick={save}>{busy ? <Spinner /> : <Save className="h-4 w-4" />}Save{dirty ? '*' : ''}</button>
        </>} />
      <ReviewPanel entityType={kind} entityId={c.id} status={c.status} validate={issues} beforeSubmit={async () => (dirty ? save() : true)} />
      {locked && <p className="text-sm text-warning">In review: editing is locked until reviewers finish or you withdraw it.</p>}
      <fieldset disabled={locked} className="grid lg:grid-cols-[1fr_1fr] gap-6">
        <div className="card p-5 space-y-4">
          <div className="grid grid-cols-[140px_1fr] gap-3"><Field label="Code"><input className="input" value={c.code ?? ''} onChange={(e) => set({ code: e.target.value })} /></Field>
            <Field label="Title"><input className="input" value={c.title} onChange={(e) => set({ title: e.target.value })} /></Field></div>
          <Field label="Description"><textarea className="input" rows={3} value={c.description} onChange={(e) => set({ description: e.target.value })} /></Field>
          <Field label="Web address" hint={`/learn/${kind === 'catalogue' ? 'catalogues' : 'paths'}/${c.slug ?? ''}`}><input className="input" value={c.slug ?? ''} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') })} /></Field>
          <Field label="Audience: roles (none = everyone)"><div className="flex flex-wrap gap-2">{roles.map((r) => (
            <label key={r.key} className="chip border border-line cursor-pointer"><input type="checkbox" checked={(c.audience.role_keys ?? []).includes(r.key)}
              onChange={(e) => set({ audience: { ...c.audience, role_keys: e.target.checked ? [...(c.audience.role_keys ?? []), r.key] : (c.audience.role_keys ?? []).filter((x) => x !== r.key) } })} />{r.name}</label>))}</div></Field>
        </div>
        <div className="card p-5 space-y-3">
          <Field label={kind === 'catalogue' ? 'Courses, in order (a course can sit in many catalogues)' : 'Catalogues, in order'}>
            <Select className="input" value="" onChange={(e) => { const o = options.find((x) => x.id === e.target.value); if (o) { setItems([...items, { ...o, prerequisite: null }]); setDirty(true); } }}>
              <option value="">Add…</option>{available.map((o) => <option key={o.id} value={o.id}>{o.title}{o.status !== 'published' ? ` (${o.status.replace('_', ' ')})` : ''}</option>)}</Select></Field>
          <ol className="space-y-1">{items.map((it, i) => (
            <li key={it.id} className="card px-3 py-2 text-sm">
              <div className="flex items-center gap-2"><GripVertical className="h-4 w-4 text-muted" /><span className="w-5 text-muted">{i + 1}</span><span className="flex-1">{it.title}</span>
                {it.status !== 'published' && <StatusPill status={it.status} />}
                <button type="button" className="btn-ghost btn-sm" onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
                <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => { setItems(items.filter((x) => x.id !== it.id)); setDirty(true); }} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></button></div>
              {kind === 'catalogue' && i > 0 && <label className="flex items-center gap-2 mt-1 ml-11 text-xs text-muted">Prerequisite
                <Select className="input !h-7 text-xs" value={it.prerequisite ?? ''} onChange={(e) => { setItems(items.map((x) => (x.id === it.id ? { ...x, prerequisite: e.target.value || null } : x))); setDirty(true); }}>
                  <option value="">None</option>{items.slice(0, i).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></label>}
            </li>))}</ol>
          {!items.length && <p className="text-sm text-muted">Nothing added yet.</p>}
          {items.some((i) => i.status !== 'published') && <p className="text-xs text-warning">Unpublished items stay hidden from learners until they are approved.</p>}
        </div>
      </fieldset>
    </div>
  );
}
