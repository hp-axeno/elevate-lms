'use client';
import { useRef, useState } from 'react';
import type { JSZipObject } from 'jszip';
import { useRouter } from 'next/navigation';
import { FileArchive, Upload } from 'lucide-react';
import { Bar, Field, Modal, Spinner, toast } from './ui';
import { ScormCheckReport } from './scorm-check-report';
import { ScormConvert, type WebZip } from './scorm-convert';
import { noManifestReport, validatePackage, type ValidationReport } from '@/lib/scorm/validate';
import { analyseWebZip, CONVERT_LIMITS, detectSource, type SourceKind } from '@/lib/scorm/convert';

const CHUNK = 2_400_000; // base64 chars per request: stays under serverless body limits

type Entry = JSZipObject;
type Opened = { file: File; man: Entry; prefix: string; files: { entry: Entry; path: string }[]; sizes: { path: string; size: number }[] };

type NoManifest = { entries: Entry[] };
const isOpened = (r: Opened | NoManifest): r is Opened => 'man' in r;

/** Unzips a package in the browser and finds its manifest (at the top of the zip, or one folder down). When there is none, the zip's files are returned so the screen can offer to convert it. */
async function openPackage(file: File): Promise<Opened | NoManifest> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(file);
  const entries = Object.values(zip.files).filter((f) => !f.dir && !/(^|\/)(__MACOSX|\.DS_Store)/.test(f.name));
  const man = entries.find((f) => /(^|\/)imsmanifest\.xml$/i.test(f.name) && f.name.split('/').length <= 2);
  if (!man) return { entries };
  const prefix = man.name.slice(0, man.name.length - 'imsmanifest.xml'.length);
  const files = entries.filter((f) => f.name.startsWith(prefix)).map((f) => ({ entry: f, path: f.name.slice(prefix.length) }));
  const sizes = await Promise.all(files.map(async (f) => ({ path: f.path, size: (await f.entry.async('uint8array')).byteLength })));
  return { file, man: man, prefix, files, sizes };
}

/** Imports a SCORM 1.2 / 2004 zip: unzips in the browser, validates the manifest on the server, uploads files in chunks. */
export function ScormImport({ moduleId, open, onClose }: { moduleId?: string; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null); const [title, setTitle] = useState(''); const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0); const [stage, setStage] = useState('');
  const [report, setReport] = useState<ValidationReport | null>(null); const [checking, setChecking] = useState(false);
  const [conv, setConv] = useState<{ kind: SourceKind; zip?: WebZip } | null>(null); const [note, setNote] = useState<string | null>(null); const [madeFrom, setMadeFrom] = useState<string | null>(null);
  const opened = useRef<Opened | null>(null); const latest = useRef<File | null>(null);

  /** Checks the chosen package as soon as it is picked, so problems are explained before anything is uploaded. */
  async function choose(f: File | null) {
    setFile(f); setReport(null); setConv(null); setNote(null); setMadeFrom(null); opened.current = null; latest.current = f;
    if (!f) return;
    const kind = detectSource(f.name);
    if (!kind.ok) { setNote(kind.reason); return; }                    // a file type that cannot be converted: say why
    if (kind.kind !== 'zip') { setConv({ kind: kind.kind }); return; }   // a video or a PDF can be made into SCORM
    setChecking(true);
    try {
      const pkg = await openPackage(f);
      if (latest.current !== f) return;                       // a newer file was chosen while this one was being read
      if (!isOpened(pkg)) {                                    // a zip with no manifest: web content can be converted
        const analysis = analyseWebZip(pkg.entries.map((e) => e.name));
        if (!analysis.ok) { setNote(analysis.reason); setReport(noManifestReport()); return; }
        const byName = new Map(pkg.entries.map((e) => [e.name, e] as const));
        setConv({ kind: 'zip', zip: { analysis, read: async (path) => { const hit = byName.get(path); if (!hit) throw new Error(`${path} is missing from the zip.`); return hit.async('uint8array'); } } });
        return;
      }
      opened.current = pkg;
      const rep = await validatePackage({ manifestXml: await pkg.man.async('string'), manifestDir: pkg.prefix, files: pkg.sizes,
        readText: async (path) => { const hit = pkg.files.find((x) => x.path === path); return hit ? (await hit.entry.async('string')) : undefined; } });
      if (latest.current === f) setReport(rep);
    } catch (e) { if (latest.current === f) { setReport(null); toast.error(`This file could not be read as a zip: ${(e as Error).message}`); } }
    finally { if (latest.current === f) setChecking(false); }
  }

  /** The converted zip is checked exactly like an uploaded package, so a conversion that did not work is caught before import. */
  async function made(zipFile: File, courseTitle: string) {
    const from = file?.name ?? null;
    if (!moduleId) setTitle(courseTitle);
    await choose(zipFile);
    setMadeFrom(from);
  }

  async function run() {
    if (!file) return;
    setBusy(true); setProgress(0);
    try {
      setStage('Reading package…');
      const found = opened.current?.file === file ? opened.current : await openPackage(file);
      if (!isOpened(found)) throw new Error('This zip has no imsmanifest.xml, so it is not a SCORM package.');
      const pkg = found;
      const { man, files, sizes } = pkg;
      setStage('Checking the manifest…');
      const r = await fetch('/api/scorm/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ manifest: await man.async('string'), title: title || undefined, moduleId, files: sizes }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const packageId: string = j.packageId;
      setStage(`Uploading ${files.length} files (SCORM ${j.version})…`);
      const total = sizes.reduce((a, f) => a + f.size, 0) || 1; let sent = 0;
      let batch: { path: string; data: string; first: boolean }[] = []; let batchLen = 0;
      const flush = async () => {
        if (!batch.length) return;
        const res = await fetch(`/api/scorm/packages/${packageId}/files`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chunks: batch }) });
        if (!res.ok) throw new Error((await res.json()).error ?? 'Upload failed');
        batch = []; batchLen = 0;
      };
      for (const f of files) {
        const b64 = await f.entry.async('base64');
        if (!b64.length) { batch.push({ path: f.path, data: '', first: true }); continue; }
        for (let off = 0; off < b64.length; off += CHUNK) {
          const part = b64.slice(off, off + CHUNK); // CHUNK is a multiple of 4, so each part decodes on its own
          if (batchLen + part.length > CHUNK) await flush();
          batch.push({ path: f.path, data: part, first: off === 0 }); batchLen += part.length;
          if (off > 0) await flush(); // appends must arrive in order
        }
        sent += sizes.find((s) => s.path === f.path)!.size; setProgress(Math.round((sent / total) * 100));
      }
      await flush();
      setStage('Finishing…');
      const fin = await fetch(`/api/scorm/packages/${packageId}/finalize`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const fj = await fin.json(); if (!fin.ok) throw new Error(fj.error);
      toast.success('SCORM package imported'); onClose(); setFile(null); setReport(null); setConv(null); setNote(null); setMadeFrom(null); opened.current = null;
      router.push(`/studio/modules/${fj.moduleId}`); router.refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); setStage(''); }
  }

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={moduleId ? 'Replace SCORM package' : 'Import a SCORM package'}
      footer={<><button className="btn-outline" onClick={onClose} disabled={busy}>Cancel</button><button className="btn-primary" onClick={run} disabled={!file || busy || checking || !report || report.verdict === 'fail'}>{busy ? <Spinner /> : <Upload className="h-4 w-4" />}Import</button></>}>
      <div className="space-y-4">
        <p className="text-sm text-muted">Upload a SCORM 1.2 or SCORM 2004 (2nd–4th edition) zip from any authoring tool (Articulate Storyline / Rise, Adobe Captivate, iSpring, Lectora, Elucidat…). It plays in the built-in SCORM player, and scores, completion, time and answers are tracked. Not SCORM yet? Choose a zip of web content, an MP4 or WebM video, or a PDF, and it can be made into SCORM.</p>
        <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-line rounded-brand p-8 cursor-pointer hover:bg-ink/[.02]">
          <FileArchive className="h-8 w-8 text-muted" />
          <span className="text-sm font-medium">{file ? file.name : 'Choose a SCORM zip, web content zip, video or PDF'}</span>
          {file && <span className="text-xs text-muted">{(file.size / 1048576).toFixed(1)} MB</span>}
          <input type="file" accept=".zip,.mp4,.webm,.pdf,application/zip,video/mp4,video/webm,application/pdf" className="sr-only" onChange={(e) => choose(e.target.files?.[0] ?? null)} />
        </label>
        {!moduleId && <Field label="Course title (optional)" hint="Defaults to the title in the package manifest."><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>}
        {note && (
          <div className="rounded-brand border border-danger/40 p-3 text-sm space-y-1" role="alert">
            <p className="font-medium text-danger">This file cannot be imported or converted</p>
            <p>{note}</p>
            <details className="text-muted"><summary className="cursor-pointer text-accent">What can be converted</summary><ul className="mt-1 list-disc pl-5">{CONVERT_LIMITS.map((l) => <li key={l}>{l}</li>)}</ul></details>
          </div>)}
        {file && conv && !busy && <ScormConvert key={`${file.name}-${file.size}`} source={file} kind={conv.kind} zip={conv.zip} onMade={made} />}
        {madeFrom && report && !checking && <p className="text-sm text-muted">Made from <b className="text-ink">{madeFrom}</b>. Check the result below, then import it.</p>}
        {checking && <p className="text-sm text-muted flex items-center gap-2" role="status"><Spinner />Checking the package…</p>}
        {report && !checking && <ScormCheckReport report={report} />}
        {busy && <div><p className="text-sm mb-1">{stage}</p><Bar value={progress} /></div>}
      </div>
    </Modal>
  );
}
