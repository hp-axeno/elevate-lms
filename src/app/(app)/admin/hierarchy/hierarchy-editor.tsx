'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight, FolderTree, Pencil, Plus, Users } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Modal, toast, Select } from '@/components/ui';
import { cn } from '@/lib/utils';

type Unit = { id: string; name: string; code: string | null; parent_id: string | null; depth: number; status: string; brand_tags: string[] };
type Level = { id: string; depth: number; name: string };

export function HierarchyEditor({ units, levels, counts, orgId }: { units: Unit[]; levels: Level[]; counts: Record<string, number>; orgId: string }) {
  const router = useRouter(); const sb = supabaseBrowser();
  const [open, setOpen] = useState<Set<string>>(new Set(units.filter((u) => u.depth < 2).map((u) => u.id)));
  const [edit, setEdit] = useState<(Partial<Unit> & { mode: 'new' | 'edit' }) | null>(null);
  const [lv, setLv] = useState(levels);
  const kids = useMemo(() => { const m = new Map<string | null, Unit[]>(); units.forEach((u) => m.set(u.parent_id, [...(m.get(u.parent_id) ?? []), u])); return m; }, [units]);
  const descendants = (id: string): Set<string> => { const s = new Set<string>([id]); const walk = (x: string) => (kids.get(x) ?? []).forEach((k) => { s.add(k.id); walk(k.id); }); walk(id); return s; };
  const total = (id: string): number => (counts[id] ?? 0) + (kids.get(id) ?? []).reduce((a, k) => a + total(k.id), 0);
  const levelName = (d: number) => lv.find((l) => l.depth === d)?.name ?? `Level ${d}`;

  async function save() {
    if (!edit?.name?.trim()) return;
    const payload = { name: edit.name.trim(), code: edit.code?.trim() || null, brand_tags: edit.brand_tags ?? [], status: edit.status ?? 'active', closed_at: edit.status === 'closed' ? new Date().toISOString() : null };
    const { error } = edit.mode === 'new' ? await sb.from('org_units').insert({ ...payload, org_id: orgId, parent_id: edit.parent_id ?? null })
      : await sb.from('org_units').update({ ...payload, parent_id: edit.parent_id ?? null }).eq('id', edit.id!);
    if (error) return toast.error(error.message.includes('descendant') ? 'A unit cannot be moved beneath itself' : error.message);
    toast.success('Saved'); setEdit(null); router.refresh();
  }
  async function saveLevels() {
    for (const l of lv) { const { error } = await sb.from('hierarchy_levels').upsert({ id: l.id, org_id: orgId, depth: l.depth, name: l.name }); if (error) return toast.error(error.message); }
    toast.success('Level names saved'); router.refresh();
  }
  // a plain render function (not a nested component) so the tree is not remounted on every keystroke
  const renderNode = (u: Unit): React.ReactNode => {
    const ch = kids.get(u.id) ?? []; const isOpen = open.has(u.id);
    return (
      <li key={u.id}>
        <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 pr-2 py-1.5 rounded-brand hover:bg-ink/5 group pl-[calc(8px+var(--d)*12px)] md:pl-[calc(8px+var(--d)*22px)]', u.status === 'closed' && 'opacity-50')} style={{ '--d': u.depth } as React.CSSProperties}>
          <button className="h-5 w-5 shrink-0 flex items-center justify-center text-muted" onClick={() => setOpen((s) => { const n = new Set(s); n.has(u.id) ? n.delete(u.id) : n.add(u.id); return n; })} aria-label={isOpen ? 'Collapse' : 'Expand'} disabled={!ch.length}>
            {ch.length ? (isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) : <span className="h-1 w-1 rounded-full bg-muted" />}</button>
          <span className="font-medium text-sm">{u.name}</span>{u.code && <span className="text-[11px] text-muted font-mono">{u.code}</span>}
          <span className="chip bg-surface-alt text-[10px]">{levelName(u.depth)}</span>{u.brand_tags.map((t) => <span key={t} className="chip bg-accent/10 text-accent text-[10px]">{t}</span>)}
          <span className="text-xs text-muted flex items-center gap-1 ml-auto"><Users className="h-3 w-3" />{total(u.id)}</span>
          <span className="md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 flex gap-1">
            <button className="btn-ghost btn-sm" onClick={() => setEdit({ mode: 'new', parent_id: u.id, brand_tags: [] })} aria-label={`Add unit under ${u.name}`}><Plus className="h-3.5 w-3.5" /></button>
            <button className="btn-ghost btn-sm" onClick={() => setEdit({ ...u, mode: 'edit' })} aria-label={`Edit ${u.name}`}><Pencil className="h-3.5 w-3.5" /></button></span>
        </div>
        {isOpen && ch.length > 0 && <ul>{ch.map((c) => renderNode(c))}</ul>}
      </li>
    );
  };
  const blocked = edit?.mode === 'edit' && edit.id ? descendants(edit.id) : new Set<string>();
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6">
      <div className="card p-3 min-w-0">
        <div className="flex justify-between items-center px-2 pb-2 border-b border-line mb-2"><p className="eyebrow flex items-center gap-2"><FolderTree className="h-4 w-4" />{units.length} units</p>
          <button className="btn-outline btn-sm" onClick={() => setEdit({ mode: 'new', parent_id: null, brand_tags: [] })}><Plus className="h-3.5 w-3.5" />Top-level unit</button></div>
        <ul>{(kids.get(null) ?? []).map((u) => renderNode(u))}</ul>
      </div>
      <aside className="card p-4 h-fit space-y-3 min-w-0">
        <p className="eyebrow">Level names</p>
        {lv.map((l, i) => <Field key={l.id} label={`Depth ${l.depth}`}><input className="input" value={l.name} onChange={(e) => setLv(lv.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} /></Field>)}
        <div className="flex flex-wrap gap-2"><button className="btn-ghost btn-sm" onClick={() => setLv([...lv, { id: crypto.randomUUID(), depth: lv.length, name: `Level ${lv.length}` }])}><Plus className="h-3.5 w-3.5" />Level</button><button className="btn-primary btn-sm" onClick={saveLevels}>Save names</button></div>
      </aside>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.mode === 'new' ? 'New unit' : 'Edit unit'} footer={<button className="btn-primary" onClick={save}>Save</button>}>
        {edit && <div className="space-y-3">
          <div className="grid grid-cols-[1fr_140px] gap-3"><Field label="Name"><input className="input" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field><Field label="Code"><input className="input font-mono" value={edit.code ?? ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field></div>
          <Field label="Parent" hint="Moving a unit re-parents its whole subtree; visibility updates immediately."><Select className="input" value={edit.parent_id ?? ''} onChange={(e) => setEdit({ ...edit, parent_id: e.target.value || null })}><option value="">(Top level)</option>{units.filter((u) => !blocked.has(u.id)).map((u) => <option key={u.id} value={u.id}>{'— '.repeat(u.depth)}{u.name}</option>)}</Select></Field>
          <Field label="Brand tags"><div className="flex flex-wrap gap-2">{['Range Rover', 'Defender', 'Discovery', 'Jaguar'].map((b) => <label key={b} className="chip border border-line cursor-pointer"><input type="checkbox" checked={(edit.brand_tags ?? []).includes(b)} onChange={(e) => setEdit({ ...edit, brand_tags: e.target.checked ? [...(edit.brand_tags ?? []), b] : (edit.brand_tags ?? []).filter((x) => x !== b) })} />{b}</label>)}</div></Field>
          {edit.mode === 'edit' && <Field label="Status"><Select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="active">Active</option><option value="closed">Closed (kept for history)</option></Select></Field>}
        </div>}
      </Modal>
    </div>
  );
}
