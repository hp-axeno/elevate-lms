'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { FileText, ImageIcon, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CERT_ACCEPT, CERT_HELP, fmtBytes, validateCertFile } from '@/lib/certificates/upload';

/** Upload (or replace) the file of an existing template — the same call the editor's Upload button makes. */
export async function uploadTemplateFile(templateId: string, file: File): Promise<{ ok: true } | { ok: false; error: string }> {
  const fd = new FormData(); fd.append('file', file);
  const r = await fetch(`/api/admin/certificates/${templateId}/file`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true } : { ok: false, error: j.error ?? 'Upload failed' };
}

/** Drag-and-drop zone + keyboard-accessible file input with name, size, remove/replace and a small preview. */
export function CertFileDrop({ file, onChange, error, disabled }: { file: File | null; onChange: (f: File | null) => void; error?: string | null; disabled?: boolean }) {
  const id = useId(); const input = useRef<HTMLInputElement>(null); const [drag, setDrag] = useState(false); const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { if (!file) { setUrl(null); return; } const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  const pick = (f?: File | null) => { if (f) onChange(f); };
  const isPdf = file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
  return (
    <div>
      <span className="label" id={`${id}-l`}>Template file <span className="text-danger" aria-hidden>*</span><span className="sr-only"> (required)</span></span>
      {!file ? (
        <label htmlFor={id} onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (!disabled) pick(e.dataTransfer.files?.[0]); }}
          className={cn('flex flex-col items-center justify-center gap-1 text-center rounded-brand border-2 border-dashed p-6 cursor-pointer transition focus-within:ring-2 focus-within:ring-accent/40',
            drag ? 'border-accent bg-accent/10' : error ? 'border-danger/60' : 'border-line hover:bg-ink/5', disabled && 'opacity-50 cursor-not-allowed')}>
          <Upload className="h-6 w-6 text-muted" aria-hidden />
          <span className="text-sm font-medium">Drag a file here, or <span className="text-accent underline underline-offset-2">browse</span></span>
          <span className="text-xs text-muted">PDF, PNG or JPG · up to 4 MB</span>
          <input id={id} ref={input} type="file" className="sr-only" accept={CERT_ACCEPT} disabled={disabled} aria-describedby={`${id}-e`} aria-labelledby={`${id}-l`}
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      ) : (
        <div className="flex items-center gap-3 rounded-brand border border-line p-3 bg-surface">
          <div className="h-16 w-16 shrink-0 rounded-brand border border-line bg-surface-alt overflow-hidden flex items-center justify-center">
            {url && !isPdf ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={url} alt="Preview of the selected file" className="h-full w-full object-cover" />
              : url ? <object data={`${url}#page=1&toolbar=0&navpanes=0&scrollbar=0`} type="application/pdf" aria-label="Preview of the first page" className="h-full w-full pointer-events-none"><FileText className="h-6 w-6 text-muted" aria-hidden /></object>
              : <ImageIcon className="h-6 w-6 text-muted" aria-hidden />}
          </div>
          <div className="min-w-0 flex-1"><p className="text-sm font-medium truncate" title={file.name}>{file.name}</p><p className="text-xs text-muted">{fmtBytes(file.size)}{isPdf ? ' · first page is used' : ''}</p></div>
          <label className="btn-outline btn-sm cursor-pointer focus-within:ring-2 focus-within:ring-accent/40">Replace
            <input type="file" className="sr-only" accept={CERT_ACCEPT} disabled={disabled} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
          <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(null)} disabled={disabled} aria-label={`Remove ${file.name}`}><X className="h-4 w-4" /></button>
        </div>
      )}
      <p id={`${id}-e`} role="alert" aria-live="assertive" className={cn('text-xs mt-1', error ? 'text-danger' : 'text-muted')}>{error ?? CERT_HELP}</p>
    </div>
  );
}
export { validateCertFile };
