'use client';
import { useRef, useState } from 'react';
import { Info, Wand2 } from 'lucide-react';
import { Bar, Field, Select, Spinner, toast } from './ui';
import {
  CONVERT_LIMITS, MAX_MIN_SECONDS, MAX_PAGES_MODE, MAX_PDF_PAGES, MAX_VIDEO_BYTES, VIDEO_THRESHOLD, WEB_MODES,
  buildConvertedPackage, cleanRule, convertedFileName, type SourceKind, type WebMode, type ZipAnalysis,
} from '@/lib/scorm/convert';
import type { ScormStandard } from '@/lib/scorm/package';

/** What the screen has already read from a zip that has no manifest: the file list, and a way to read one file's bytes. */
export type WebZip = { analysis: Extract<ZipAnalysis, { ok: true }>; read: (path: string) => Promise<Uint8Array> };

const KIND_TEXT: Record<SourceKind, string> = {
  zip: 'This zip has no imsmanifest.xml, so it is not a SCORM package yet. You can make it one.',
  video: 'A video can be made into a SCORM package with a player that reports when it has been watched.',
  pdf: 'A PDF can be made into a SCORM package with a page viewer that reports when the last page is reached.',
};

/** The "Make it SCORM" panel: asks the few questions, builds the package in the browser and hands the finished zip back to be checked like any other. */
export function ScormConvert({ source, kind, zip, onMade }: { source: File; kind: SourceKind; zip?: WebZip; onMade: (zip: File, title: string) => void }) {
  const [title, setTitle] = useState(() => source.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
  const [std, setStd] = useState<ScormStandard>('1.2');
  const [mode, setMode] = useState<WebMode>('end'); const [minSeconds, setMinSeconds] = useState(0);
  const [launch, setLaunch] = useState(zip?.analysis.launch ?? '');
  const [busy, setBusy] = useState(false); const [progress, setProgress] = useState(0); const [stage, setStage] = useState('');
  const stop = useRef(false);

  const a = zip?.analysis;
  const tooBigVideo = kind === 'video' && source.size > MAX_VIDEO_BYTES;
  const pagesOk = !a || a.pages.length <= MAX_PAGES_MODE;
  const ready = !busy && !tooBigVideo && (kind !== 'zip' || !!launch);

  async function make() {
    setBusy(true); setProgress(0); stop.current = false;
    try {
      let bytes: Uint8Array;
      if (kind === 'zip' && a && zip) {
        setStage(`Reading ${a.files.length} files…`);
        const files: { path: string; data: Uint8Array }[] = [];
        for (const [i, p] of a.files.entries()) { files.push({ path: p, data: await zip.read(a.root + p) }); setProgress(Math.round(((i + 1) / a.files.length) * 80)); }
        setStage('Building the package…');
        bytes = await buildConvertedPackage({ kind: 'web', title, std, files, launch, rule: cleanRule({ mode, minSeconds }) });
      } else if (kind === 'video') {
        setStage('Reading the video…'); const data = new Uint8Array(await source.arrayBuffer()); setProgress(50);
        setStage('Building the package…');
        bytes = await buildConvertedPackage({ kind: 'video', title, std, fileName: source.name, data, threshold: VIDEO_THRESHOLD });
      } else {
        setStage('Drawing the pages…');
        const { renderPdfPages } = await import('@/lib/scorm/pdf-pages');
        const pages = await renderPdfPages(source, (done, total) => { setProgress(Math.round((done / total) * 85)); setStage(`Drawing page ${done} of ${total}…`); }, () => stop.current);
        setStage('Building the package…');
        bytes = await buildConvertedPackage({ kind: 'pdf', title, std, pages });
      }
      setProgress(100);
      onMade(new File([bytes as BlobPart], convertedFileName(title), { type: 'application/zip' }), title);
    } catch (e) { toast.error((e as Error).message || 'The file could not be converted.'); }
    finally { setBusy(false); setStage(''); }
  }

  return (
    <section className="rounded-brand border border-accent/40 bg-accent/[.04] p-4 space-y-4" aria-label="Make it SCORM">
      <div className="flex gap-2 items-start"><Wand2 className="h-5 w-5 text-accent shrink-0 mt-0.5" aria-hidden />
        <div><p className="font-medium">Make it SCORM</p><p className="text-sm text-muted">{KIND_TEXT[kind]} The result is checked like any other package before it can be imported.</p></div></div>

      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Course title"><input className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="SCORM version" hint="1.2 works in the most LMSs."><Select className="input" value={std} onChange={(e) => setStd(e.target.value as ScormStandard)}><option value="1.2">SCORM 1.2</option><option value="2004">SCORM 2004</option></Select></Field>
      </div>

      {kind === 'zip' && a && (
        <div className="space-y-4">
          {a.pages.length > 1 && !a.launch && (
            <Field label="Start page" hint="No index page was found. Choose the page that opens the content.">
              <Select className="input" value={launch} placeholder="Choose a page" onChange={(e) => setLaunch(e.target.value)}>{a.candidates.map((p) => <option key={p} value={p}>{p}</option>)}</Select>
            </Field>
          )}
          {a.launch && <p className="text-sm text-muted">Start page: <b className="text-ink">{a.launch}</b> · {a.files.length} files · {a.pages.length} {a.pages.length === 1 ? 'page' : 'pages'}</p>}
          <fieldset>
            <legend className="label">When is it complete?</legend>
            <div className="space-y-2">{WEB_MODES.map((m) => {
              const off = m.key === 'pages' && !pagesOk;
              return (
                <label key={m.key} className={`flex gap-2 items-start text-sm ${off ? 'opacity-50' : 'cursor-pointer'}`}>
                  <input type="radio" name="web-rule" className="mt-1" checked={mode === m.key} disabled={off} onChange={() => setMode(m.key)} />
                  <span><b>{m.label}</b><span className="block text-muted">{off ? `This content has ${a.pages.length} pages; the limit for this rule is ${MAX_PAGES_MODE}.` : m.hint}</span></span>
                </label>);
            })}</div>
          </fieldset>
          <Field label="Minimum time on the content (seconds)" hint={`Optional. The learner must stay at least this long before it can complete. 0 means no minimum, up to ${MAX_MIN_SECONDS}.`}>
            <input type="number" min={0} max={MAX_MIN_SECONDS} className="input !w-32" value={minSeconds} onChange={(e) => setMinSeconds(cleanRule({ mode, minSeconds: +e.target.value }).minSeconds)} />
          </Field>
        </div>
      )}
      {kind === 'video' && <p className="text-sm text-muted">Complete when {Math.round(VIDEO_THRESHOLD * 100)}% of the video has really been played. Skipping ahead does not count.{tooBigVideo ? '' : ` Videos up to ${MAX_VIDEO_BYTES / 1048576} MB.`}</p>}
      {tooBigVideo && <p className="text-sm text-danger" role="alert">This video is {(source.size / 1048576).toFixed(0)} MB. Videos over {MAX_VIDEO_BYTES / 1048576} MB are too large to convert in the browser. Compress it and try again.</p>}
      {kind === 'pdf' && <p className="text-sm text-muted">Each page becomes a picture (up to {MAX_PDF_PAGES} pages), so the text in the converted course cannot be selected or searched. Complete on reaching the last page.</p>}

      <details className="text-sm group">
        <summary className="cursor-pointer text-accent list-none flex items-center gap-1"><Info className="h-4 w-4" aria-hidden />What this can and cannot do</summary>
        <ul className="mt-2 list-disc pl-5 text-muted space-y-1">{CONVERT_LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
      </details>

      {busy && <div><p className="text-sm mb-1 flex items-center gap-2" role="status"><Spinner />{stage}</p><Bar value={progress} /></div>}
      <div className="flex justify-end gap-2">
        {busy && kind === 'pdf' && <button type="button" className="btn-outline" onClick={() => { stop.current = true; }}>Stop</button>}
        <button type="button" className="btn-accent" onClick={make} disabled={!ready}>{busy ? <Spinner /> : <Wand2 className="h-4 w-4" />}Make it SCORM</button>
      </div>
    </section>
  );
}
