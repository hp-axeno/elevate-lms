'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Award, FileUp, Palette, Pencil, Plus, Star } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { DEFAULT_DESIGN } from '@/lib/certificates/design';
import { Field, Modal, Spinner, StatusPill, Switch, Tabs, toast, Select } from '@/components/ui';
import { CertFileDrop } from '@/components/cert-upload';
import { validateCertFile } from '@/lib/certificates/upload';
import { fmtDate } from '@/lib/utils';

type Tpl = { id: string; name: string; kind: string; page_size: string; status: string; is_default: boolean; published_at: string | null; updated_at: string };
type Cert = { id: string; name: string; description: string; path_id: string | null; catalogue_id: string | null; validity_months: number | null; badge_color: string; is_active: boolean; template_id: string | null };

export function CertificatesAdmin({ templates, certs, paths, cats, counts, orgId, canManage }: {
  templates: Tpl[]; certs: Cert[]; paths: { id: string; code: string | null; title: string }[]; cats: { id: string; code: string | null; title: string }[]; counts: Record<string, number>; orgId: string; canManage: boolean;
}) {
  const router = useRouter(); const sb = supabaseBrowser();
  const [tab, setTab] = useState<'templates' | 'certifications'>('templates');
  const [create, setCreate] = useState<null | 'designed' | 'background'>(null); const [name, setName] = useState(''); const [size, setSize] = useState('A4_landscape');
  const [edit, setEdit] = useState<Partial<Cert> | null>(null);
  const [file, setFile] = useState<File | null>(null); const [fileErr, setFileErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  function chooseFile(f: File | null) { setFile(f); setFileErr(f ? validateCertFile(f) : null); }
  function closeCreate() { if (busy) return; setCreate(null); setFile(null); setFileErr(null); }
  /** Uploaded-background templates are created together with their file in one request (no orphan drafts). */
  async function createWithFile() {
    const err = validateCertFile(file); if (err || !file) { setFileErr(err); return; }
    setBusy(true);
    const fd = new FormData(); fd.append('name', name.trim()); fd.append('page_size', size); fd.append('file', file);
    const r = await fetch('/api/admin/certificates', { method: 'POST', body: fd }); const j = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) { setFileErr(j.error ?? 'Upload failed. Check the file and try again.'); return toast.error(j.error ?? 'Could not create the template'); }   // modal stays open, file kept: retry
    toast.success('Template created'); setCreate(null); setFile(null); router.push(`/admin/certificates/${j.id}`);
  }
  async function createTemplate() {
    if (create === 'background') return createWithFile();
    const { data, error } = await sb.from('certificate_templates').insert({ org_id: orgId, name: name.trim(), kind: 'designed', page_size: size, config: DEFAULT_DESIGN, fields: [] }).select('id').single();
    if (error) return toast.error(error.message);
    router.push(`/admin/certificates/${data.id}`);
  }
  async function saveCert() {
    if (!edit?.name?.trim()) return toast.error('Name the certification');
    if (!edit.path_id && !edit.catalogue_id) return toast.error('Link a learning path or a catalogue');
    const row = { org_id: orgId, name: edit.name.trim(), description: edit.description ?? '', path_id: edit.path_id || null, catalogue_id: edit.path_id ? null : edit.catalogue_id || null,
      validity_months: edit.validity_months || null, badge_color: edit.badge_color ?? '#27455C', is_active: edit.is_active ?? true, template_id: edit.template_id || null };
    const { error } = edit.id ? await sb.from('certifications').update(row).eq('id', edit.id) : await sb.from('certifications').insert(row);
    if (error) return toast.error(error.message); toast.success('Saved'); setEdit(null); router.refresh();
  }
  const usable = templates.filter((t) => t.published_at);
  return (
    <div className="space-y-4">
      <Tabs tabs={[{ id: 'templates', label: `Templates (${templates.length})` }, { id: 'certifications', label: `Certifications (${certs.length})` }]} value={tab} onChange={setTab} />
      {tab === 'templates' && <>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => { setCreate('designed'); setName(''); setFile(null); setFileErr(null); }}><Palette className="h-4 w-4" />Design a template</button>
          <button className="btn-outline" onClick={() => { setCreate('background'); setName(''); setFile(null); setFileErr(null); }}><FileUp className="h-4 w-4" />Upload a PDF or image</button>
        </div>
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">{templates.map((t) => (
          <Link key={t.id} href={`/admin/certificates/${t.id}`} className="card p-4 hover:shadow-lift transition">
            <div className="flex items-center justify-between gap-2"><p className="font-medium">{t.name}</p>{t.is_default && <span className="chip bg-gold/20"><Star className="h-3 w-3" />Default</span>}</div>
            <p className="text-xs text-muted mt-1">{t.kind === 'designed' ? 'Designed' : 'Uploaded background'} · {t.page_size.replace('_', ' ')} · updated {fmtDate(t.updated_at)}</p>
            <div className="mt-3 flex gap-2 items-center"><StatusPill status={t.status} />{t.published_at && t.status !== 'published' && <span className="text-[11px] text-success">approved version live</span>}</div>
          </Link>))}
          {!templates.length && <p className="text-sm text-muted">No templates yet. Certificates use the built-in design until you publish one.</p>}</div>
      </>}
      {tab === 'certifications' && <>
        {canManage && <button className="btn-primary" onClick={() => setEdit({ is_active: true, badge_color: '#27455C' })}><Plus className="h-4 w-4" />New certification</button>}
        <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Certification</th><th>Awarded for</th><th>Validity</th><th>Template</th><th>Issued</th><th /></tr></thead>
          <tbody>{certs.map((c) => (
            <tr key={c.id}><td><p className="font-medium flex items-center gap-2"><Award className="h-4 w-4" style={{ color: c.badge_color }} />{c.name}</p><p className="text-xs text-muted">{c.description}</p></td>
              <td className="text-sm">{c.path_id ? `Path: ${paths.find((p) => p.id === c.path_id)?.title ?? '—'}` : `Catalogue: ${cats.find((x) => x.id === c.catalogue_id)?.title ?? '—'}`}</td>
              <td className="text-sm">{c.validity_months ? `${c.validity_months} months` : 'No expiry'}</td>
              <td className="text-sm">{templates.find((t) => t.id === c.template_id)?.name ?? 'Organisation default'}</td><td>{counts[c.id] ?? 0}</td>
              <td>{canManage && <button className="btn-ghost btn-sm" onClick={() => setEdit(c)} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></button>}</td></tr>))}</tbody></table></div>
      </>}
      <Modal open={!!create} onClose={closeCreate} title={create === 'designed' ? 'Design a certificate template' : 'Upload a certificate template'} size="sm"
        footer={<><button className="btn-outline" onClick={closeCreate} disabled={busy}>Cancel</button>
          <button className="btn-primary" disabled={busy || name.trim().length < 2 || (create === 'background' && (!file || !!validateCertFile(file)))} onClick={createTemplate}>{busy && <Spinner />}{busy ? 'Uploading…' : 'Create'}</button></>}>
        <div className="space-y-3"><Field label="Name" required><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sales Academy certificate" required aria-required disabled={busy} /></Field>
          <Field label="Page size"><Select value={size} disabled={busy} onChange={(e) => setSize(e.target.value)}>{['A4_landscape', 'A4_portrait', 'Letter_landscape', 'Letter_portrait'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</Select></Field>
          {create === 'background' && <CertFileDrop file={file} onChange={chooseFile} error={fileErr} disabled={busy} />}
          {create === 'background' && <p className="text-xs text-muted">A PDF keeps its own page size; the page size above applies to images.</p>}</div>
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit certification' : 'New certification'} footer={<button className="btn-primary" onClick={saveCert}>Save</button>}>
        {edit && <div className="space-y-3">
          <Field label="Name"><input className="input" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Description"><textarea className="input" rows={2} value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Learning path"><Select className="input" value={edit.path_id ?? ''} onChange={(e) => setEdit({ ...edit, path_id: e.target.value || null })}><option value="">—</option>{paths.map((p) => <option key={p.id} value={p.id}>{p.code} {p.title}</option>)}</Select></Field>
            <Field label="…or catalogue"><Select className="input" value={edit.catalogue_id ?? ''} disabled={!!edit.path_id} onChange={(e) => setEdit({ ...edit, catalogue_id: e.target.value || null })}><option value="">—</option>{cats.map((p) => <option key={p.id} value={p.id}>{p.code} {p.title}</option>)}</Select></Field>
            <Field label="Valid for (months, empty = no expiry)"><input type="number" min={1} max={120} className="input" value={edit.validity_months ?? ''} onChange={(e) => setEdit({ ...edit, validity_months: e.target.value ? +e.target.value : null })} /></Field>
            <Field label="Badge colour"><input type="color" className="input !p-1 h-10" value={edit.badge_color ?? '#27455C'} onChange={(e) => setEdit({ ...edit, badge_color: e.target.value })} /></Field>
          </div>
          <Field label="Certificate template" hint="Only approved templates are listed."><Select className="input" value={edit.template_id ?? ''} onChange={(e) => setEdit({ ...edit, template_id: e.target.value || null })}><option value="">Organisation default</option>{usable.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
          <Switch checked={edit.is_active ?? true} onChange={(v) => setEdit({ ...edit, is_active: v })} label="Active (awarded on completion)" />
        </div>}
      </Modal>
    </div>
  );
}
