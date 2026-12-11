'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FileArchive, Layers, Plus, Route, Search, Sparkles } from 'lucide-react';
import { ScormImport } from '@/components/scorm-import';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Modal, StatusPill, Tabs, toast, Select } from '@/components/ui';
import { relTime } from '@/lib/utils';
import { CourseCard, CoverChip } from '@/components/course-card';
import { FilterChips, useListView, ViewToggle } from '@/components/list-controls';
import { activeChips } from '@/lib/list-view';

type M = { id: string; title: string; status: string; topic: string | null; source: string; updated_at: string; module_type: string; module_versions: { count: number }[] };
type C = { id: string; code: string | null; title: string; description: string; status: string; catalogue_modules: { module_id: string; position: number }[] };
type P = { id: string; code: string | null; title: string; description: string; status: string; path_catalogues: { catalogue_id: string; position: number }[] };

export function StudioHome({ modules, catalogues, paths, me, canAi }: { modules: M[]; catalogues: C[]; paths: P[]; me: { id: string; orgId: string }; canAi: boolean }) {
  const router = useRouter(); const sb = supabaseBrowser();
  const [tab, setTab] = useState<'modules' | 'catalogues' | 'paths'>('modules');
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [view, setView] = useListView();
  const [newOpen, setNewOpen] = useState(false); const [title, setTitle] = useState('');
  const [edit, setEdit] = useState<{ kind: 'catalogue' | 'path'; title: string; code: string; description: string } | null>(null);
  const [scormOpen, setScormOpen] = useState(useSearchParams().get('import') === 'scorm');
  const list = useMemo(() => modules.filter((m) => (!q || m.title.toLowerCase().includes(q.toLowerCase())) && (!status || m.status === status)), [modules, q, status]);

  async function createModule() {
    const { data: m, error } = await sb.from('modules').insert({ org_id: me.orgId, title, author_id: me.id, status: 'draft' }).select('id').single();
    if (error) return toast.error(error.message);
    const { data: v, error: e2 } = await sb.from('module_versions').insert({ org_id: me.orgId, module_id: m.id, version_no: 1, created_by: me.id, change_note: 'Created',
      content: { scenes: [{ id: 's1', type: 'title', title, body: 'Introduce the module here.', animation: 'zoom' }], quiz: { pass_mark: 70, shuffle: true, questions: [] } } }).select('id').single();
    if (e2) return toast.error(e2.message);
    await sb.from('modules').update({ draft_version_id: v.id }).eq('id', m.id);
    router.push(`/studio/modules/${m.id}`);
  }
  async function createGroup() {
    if (!edit) return;
    const table = edit.kind === 'catalogue' ? 'catalogues' : 'learning_paths';
    const { data, error } = await sb.from(table).insert({ org_id: me.orgId, title: edit.title.trim(), code: edit.code || null, description: edit.description, created_by: me.id, status: 'draft' }).select('id').single();
    if (error) return toast.error(error.message);
    router.push(`/studio/${edit.kind === 'catalogue' ? 'catalogues' : 'paths'}/${data.id}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => setNewOpen(true)}><Plus className="h-4 w-4" />New course</button>
        {canAi && <Link href="/studio/ai" className="btn-accent"><Sparkles className="h-4 w-4" />Generate from a document</Link>}
        <button className="btn-outline" onClick={() => setScormOpen(true)}><FileArchive className="h-4 w-4" />Import SCORM package</button>
        <button className="btn-outline" onClick={() => setEdit({ kind: 'catalogue', title: '', code: '', description: '' })}><Layers className="h-4 w-4" />New catalogue</button>
        <button className="btn-outline" onClick={() => setEdit({ kind: 'path', title: '', code: '', description: '' })}><Route className="h-4 w-4" />New learning path</button>
      </div>
      <Tabs tabs={[{ id: 'modules', label: `Courses (${modules.length})` }, { id: 'catalogues', label: `Catalogues (${catalogues.length})` }, { id: 'paths', label: `Learning paths (${paths.length})` }]} value={tab} onChange={setTab} />
      {tab === 'modules' && (
        <>
          <div className="flex gap-2"><div className="relative flex-1"><Search className="h-4 w-4 absolute left-3 top-3 text-muted" /><input className="input pl-9" placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Select className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['draft', 'in_review', 'published', 'archived'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</Select></div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0"><p className="text-sm text-muted">{list.length} course{list.length === 1 ? '' : 's'}</p>
              <FilterChips chips={activeChips({ status: status.replace('_', ' '), search: q }, { status: 'Status', search: 'Search' }).map((c) => ({ ...c, onRemove: () => (c.key === 'status' ? setStatus('') : setQ('')) }))} onReset={() => { setQ(''); setStatus(''); }} /></div>
            <ViewToggle value={view} onChange={setView} />
          </div>
          {view === 'grid' && (!list.length
            ? <div className="card p-8 text-center text-sm text-muted">No courses match.</div>
            : <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{list.map((m, i) => (
                <CourseCard key={m.id} href={`/studio/modules/${m.id}`} title={m.title} topic={m.topic} kicker={m.topic ?? m.module_type.replace('_', ' ')} delay={Math.min(i, 8) * 30}
                  badges={<><CoverChip>{m.status.replace('_', ' ')}</CoverChip>{m.source === 'ai' && <CoverChip>AI</CoverChip>}</>}
                  meta={<>Edited {relTime(m.updated_at)} · v{m.module_versions[0]?.count ?? 0}</>} />))}</div>)}
          {view === 'list' && <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Course</th><th>Status</th><th>Source</th><th>Versions</th><th>Updated</th></tr></thead>
            <tbody>{list.map((m) => (
              <tr key={m.id} className="cursor-pointer" onClick={() => router.push(`/studio/modules/${m.id}`)}><td><p className="font-medium">{m.title}</p><p className="text-xs text-muted">{m.topic} · {m.module_type.replace('_', ' ')}</p></td>
                <td><StatusPill status={m.status} /></td><td>{m.source === 'ai' ? <span className="chip bg-accent/10 text-accent"><Sparkles className="h-3 w-3" />AI</span> : m.source === 'scorm_import' ? <span className="chip bg-ink/5"><FileArchive className="h-3 w-3" />SCORM</span> : <span className="text-xs text-muted">Manual</span>}</td>
                <td>{m.module_versions[0]?.count ?? 0}</td><td className="text-xs text-muted">{relTime(m.updated_at)}</td></tr>))}</tbody></table></div>}
        </>
      )}
      {tab === 'catalogues' && <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{catalogues.map((c) => (
        <Link key={c.id} href={`/studio/catalogues/${c.id}`} className="card p-4 text-left hover:shadow-lift">
          <div className="flex items-center justify-between"><p className="eyebrow">{c.code}</p><StatusPill status={c.status} /></div><p className="font-medium">{c.title}</p><p className="text-xs text-muted mt-1">{c.catalogue_modules.length} courses</p></Link>))}</div>}
      {tab === 'paths' && <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{paths.map((p) => (
        <Link key={p.id} href={`/studio/paths/${p.id}`} className="card p-4 text-left hover:shadow-lift">
          <div className="flex items-center justify-between"><p className="eyebrow">{p.code}</p><StatusPill status={p.status} /></div><p className="font-medium">{p.title}</p><p className="text-xs text-muted mt-1">{p.path_catalogues.length} catalogues</p></Link>))}</div>}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New course" size="sm" footer={<button className="btn-primary" disabled={title.trim().length < 2} onClick={createModule}>Create</button>}>
        <Field label="Title"><input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} size="sm" title={edit?.kind === 'path' ? 'New learning path' : 'New course catalogue'} footer={<button className="btn-primary" disabled={!edit?.title.trim()} onClick={createGroup}>Create</button>}>
        {edit && <div className="space-y-4">
          <div className="grid grid-cols-[120px_1fr] gap-3"><Field label="Code"><input className="input" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field><Field label="Title"><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field></div>
          <Field label="Description"><textarea className="input" rows={2} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <p className="text-xs text-muted">You add {edit.kind === 'catalogue' ? 'courses' : 'catalogues'} and send it for review on the next screen.</p>
        </div>}
      </Modal>
      <ScormImport open={scormOpen} onClose={() => setScormOpen(false)} />
    </div>
  );
}
