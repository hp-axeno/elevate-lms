'use client';
import { PdfPreview } from '@/components/pdf-preview';
import { uploadTemplateFile } from '@/components/cert-upload';
import { validateCertFile } from '@/lib/certificates/upload';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, Plus, RefreshCw, Save, Star, Trash2, Upload } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { DEFAULT_DESIGN, MERGE_FIELDS, type DesignedConfig, type FieldPos } from '@/lib/certificates/design';
import { ReviewPanel } from '@/components/review-panel';
import { SaveLink } from '@/components/save-link';
import { Field, PageHeader, Spinner, StatusPill, Switch, toast, useConfirm, Select } from '@/components/ui';

type T = { id: string; name: string; kind: 'designed' | 'background'; page_size: string; config: Partial<DesignedConfig>; fields: FieldPos[]; status: string; is_default: boolean; published_at: string | null; background_mime: string | null };

export function CertificateDesigner({ t, file, canPublish }: { t: T; file: { mime: string; size_bytes: number } | null; canPublish: boolean }) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [name, setName] = useState(t.name); const [size, setSize] = useState(t.page_size);
  const [cfg, setCfg] = useState<DesignedConfig>({ ...DEFAULT_DESIGN, ...t.config }); const [fields, setFields] = useState<FieldPos[]>(t.fields ?? []);
  const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false); const [stamp, setStamp] = useState(Date.now()); const [upl, setUpl] = useState(false);
  const locked = t.status === 'in_review';
  const c = (p: Partial<DesignedConfig>) => { setCfg((x) => ({ ...x, ...p })); setDirty(true); };
  const f = (i: number, p: Partial<FieldPos>) => { setFields((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x))); setDirty(true); };

  async function save(): Promise<boolean> {
    setBusy(true);
    const { error } = await sb.from('certificate_templates').update({ name, page_size: size, config: t.kind === 'designed' ? cfg : t.config, fields: t.kind === 'background' ? fields : t.fields }).eq('id', t.id);
    setBusy(false);
    if (error) { toast.error(error.message); return false; }
    setDirty(false); setStamp(Date.now()); toast.success('Saved'); router.refresh(); return true;
  }
  async function upload(file: File) {
    const bad = validateCertFile(file); if (bad) return toast.error(bad);
    setUpl(true); const r = await uploadTemplateFile(t.id, file); setUpl(false);
    if (!r.ok) return toast.error(r.error); toast.success('Uploaded'); setStamp(Date.now()); router.refresh();
  }
  async function makeDefault() {
    if (!t.published_at) return toast.error('Only an approved template can be the default');
    await sb.from('certificate_templates').update({ is_default: false }).eq('is_default', true).neq('id', t.id);
    const { error } = await sb.from('certificate_templates').update({ is_default: true }).eq('id', t.id);
    if (error) toast.error(error.message); else { toast.success('Default template for all certifications without their own'); router.refresh(); }
  }
  async function publishNow() {
    if (dirty && !(await save())) return;
    const { error } = await sb.from('certificate_templates').update({ status: 'published' }).eq('id', t.id);
    if (error) toast.error(error.message); else { toast.success('Approved version updated'); router.refresh(); }
  }
  async function remove() {
    if (!(await confirm('Delete this template? Certifications using it fall back to the default.', true))) return;
    const { error } = await sb.from('certificate_templates').delete().eq('id', t.id);
    if (error) toast.error(error.message); else router.push('/admin/certificates');
  }
  return (
    <div className="space-y-4">
      {node}
      <Link href="/admin/certificates" className="text-sm text-muted">← Certificates</Link>
      <PageHeader eyebrow={t.kind === 'designed' ? 'Designed template' : 'Uploaded template'} title={name} subtitle={<span className="flex gap-2 items-center"><StatusPill status={t.status} />{t.is_default && <span className="chip bg-gold/20"><Star className="h-3 w-3" />Default</span>}{t.published_at && t.status !== 'published' && 'An approved version is in use until these changes are approved.'}</span>}
        actions={<>
          <button className="btn-ghost text-danger" onClick={remove}><Trash2 className="h-4 w-4" />Delete</button>
          {!t.is_default && <button className="btn-ghost" onClick={makeDefault}><Star className="h-4 w-4" />Make default</button>}
          {canPublish && <button className="btn-ghost" onClick={publishNow}>Publish now (skip review)</button>}
          <button className="btn-outline" onClick={save} disabled={busy || locked || !dirty}>{busy ? <Spinner /> : <Save className="h-4 w-4" />}Save{dirty ? '*' : ''}</button>
        </>} />
      <ReviewPanel entityType="certificate_template" entityId={t.id} status={t.status} beforeSubmit={async () => (dirty ? save() : true)} validate={() => (t.kind === 'background' && !file ? ['Upload the certificate background first'] : [])} />
      <div className="grid xl:grid-cols-[420px_1fr] gap-5">
        <fieldset disabled={locked} className="card p-5 space-y-4 h-fit">
          <div className="grid grid-cols-2 gap-3"><Field label="Template name"><input className="input" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} /></Field>
            <Field label="Page size"><Select className="input" value={size} disabled={t.kind === 'background' && file?.mime === 'application/pdf'} onChange={(e) => { setSize(e.target.value); setDirty(true); }}>{['A4_landscape', 'A4_portrait', 'Letter_landscape', 'Letter_portrait'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}</Select></Field></div>
          <div className="border border-dashed border-line rounded-brand p-3 flex items-center gap-3">
            <div className="flex-1 text-sm">{file ? <><p className="font-medium">{t.kind === 'designed' ? 'Logo' : 'Background'}: {file.mime.split('/')[1]?.toUpperCase()}</p><p className="text-xs text-muted">{(file.size_bytes / 1024).toFixed(0)} KB</p></>
              : <p className="text-muted">{t.kind === 'designed' ? 'Optional logo (PNG or JPG)' : 'Upload your certificate design: PDF (first page) or PNG/JPG'}</p>}</div>
            <label className="btn-outline btn-sm cursor-pointer">{upl ? <Spinner /> : <Upload className="h-3.5 w-3.5" />}{file ? 'Replace' : 'Upload'}<input type="file" className="sr-only" accept={t.kind === 'designed' ? 'image/png,image/jpeg' : 'application/pdf,image/png,image/jpeg'} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
          </div>
          {t.kind === 'designed' ? <>
            <Field label="Heading"><input className="input" value={cfg.heading} onChange={(e) => c({ heading: e.target.value })} /></Field>
            <Field label="Introduction"><input className="input" value={cfg.intro} onChange={(e) => c({ intro: e.target.value })} /></Field>
            <Field label="Body" hint="Use merge fields like {{certification_name}}"><textarea className="input" rows={2} value={cfg.body} onChange={(e) => c({ body: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Signatory"><input className="input" value={cfg.signatory_name} onChange={(e) => c({ signatory_name: e.target.value })} /></Field>
              <Field label="Signatory title"><input className="input" value={cfg.signatory_title} onChange={(e) => c({ signatory_title: e.target.value })} /></Field>
              <Field label="Second signatory (optional)"><input className="input" value={cfg.signatory2_name ?? ''} onChange={(e) => c({ signatory2_name: e.target.value })} /></Field>
              <Field label="Second signatory title"><input className="input" value={cfg.signatory2_title ?? ''} onChange={(e) => c({ signatory2_title: e.target.value })} /></Field>
            </div>
            <Field label="Footer"><input className="input" value={cfg.footer} onChange={(e) => c({ footer: e.target.value })} /></Field>
            <div className="grid grid-cols-4 gap-2">{(['primary', 'accent', 'text', 'background'] as const).map((k) => <Field key={k} label={k}><input type="color" className="input !p-1 h-10" value={cfg[k]} onChange={(e) => c({ [k]: e.target.value })} /></Field>)}</div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Border"><Select className="input" value={cfg.border_style} onChange={(e) => c({ border_style: e.target.value as DesignedConfig['border_style'] })}><option value="double">Double</option><option value="single">Single</option><option value="none">None</option></Select></Field>
              <Field label="Typeface"><Select className="input" value={cfg.font} onChange={(e) => c({ font: e.target.value as DesignedConfig['font'] })}><option value="serif">Serif (classic)</option><option value="sans">Sans-serif (modern)</option></Select></Field>
            </div>
            <Switch checked={cfg.show_seal} onChange={(v) => c({ show_seal: v })} label="Show seal" />
          </> : <>
            <p className="label">Merge fields (position in % of the page from the top-left)</p>
            <div className="space-y-2">{fields.map((x, i) => (
              <div key={i} className="border border-line rounded-brand p-2 space-y-2">
                <div className="flex gap-2"><Select className="input !h-8 text-xs flex-1" value={x.key} onChange={(e) => f(i, { key: e.target.value })}>{MERGE_FIELDS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}<option value="custom">Custom text</option></Select>
                  <button type="button" className="btn-ghost btn-sm text-danger" onClick={() => { setFields(fields.filter((_, k) => k !== i)); setDirty(true); }} aria-label="Remove field"><Trash2 className="h-3.5 w-3.5" /></button></div>
                {x.key === 'custom' && <input className="input !h-8 text-xs" value={x.text ?? ''} onChange={(e) => f(i, { text: e.target.value })} placeholder="Awarded on {{issued_date}}" />}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label>X % <input type="range" min={0} max={100} step={0.5} value={x.x} onChange={(e) => f(i, { x: +e.target.value })} className="w-full" /></label>
                  <label>Y % <input type="range" min={0} max={100} step={0.5} value={x.y} onChange={(e) => f(i, { y: +e.target.value })} className="w-full" /></label>
                  <label>Size <input type="number" min={6} max={72} className="input !h-7" value={x.size} onChange={(e) => f(i, { size: +e.target.value })} /></label>
                  <label>Align <Select className="input !h-7" value={x.align} onChange={(e) => f(i, { align: e.target.value as FieldPos['align'] })}><option>left</option><option>center</option><option>right</option></Select></label>
                  <label>Font <Select className="input !h-7" value={x.font} onChange={(e) => f(i, { font: e.target.value as FieldPos['font'] })}><option value="sans">Sans</option><option value="sans-bold">Sans bold</option><option value="serif">Serif</option><option value="serif-bold">Serif bold</option></Select></label>
                  <label>Colour <input type="color" className="input !h-7 !p-0.5" value={x.color} onChange={(e) => f(i, { color: e.target.value })} /></label>
                </div>
              </div>))}</div>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setFields([...fields, { key: 'job_title', x: 50, y: 66, size: 12, color: '#1E1E1E', align: 'center', font: 'sans' }]); setDirty(true); }}><Plus className="h-3.5 w-3.5" />Add field</button>
          </>}
        </fieldset>
        <div className="card p-3 space-y-2">
          <div className="flex items-center justify-between px-1"><p className="eyebrow">Preview with sample data{dirty ? ' · save to refresh' : ''}</p>
            <div className="flex gap-1"><button className="btn-ghost btn-sm" onClick={() => setStamp(Date.now())}><RefreshCw className="h-3.5 w-3.5" />Refresh</button>
              <SaveLink className="btn-ghost btn-sm" href={`/api/certificates/preview/${t.id}?draft=1`} filename="certificate-preview.pdf" mime="application/pdf" newTab><Download className="h-3.5 w-3.5" />Open PDF</SaveLink></div></div>
          <PdfPreview key={stamp} title="Certificate preview" src={`/api/certificates/preview/${t.id}?draft=1&t=${stamp}`} className="w-full min-h-[40vh] md:h-[70vh] overflow-auto rounded-brand border border-line bg-surface-alt" />
        </div>
      </div>
    </div>
  );
}
