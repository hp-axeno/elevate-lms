'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileText, FileUp, Loader2, ShieldCheck, Sparkles, Timer, XCircle } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Bar, Field, StatusPill, Switch, toast, Select, useConfirm } from '@/components/ui';
import { COURSE_TYPES, TONE_MAX, TONE_PRESETS } from '@/lib/ai/course-types';
import { cn, relTime } from '@/lib/utils';

type Job = { id: string; status: string; progress: number; source_name: string; provider: string | null; timings: { total_ms?: number }; result_module_id: string | null; error: string | null; created_at: string };
const STEPS = [['queued', 'Queued'], ['extracting', 'Reading the document'], ['generating', 'Writing scenes & quiz'], ['packaging', 'Applying gamification & branding'], ['done', 'Draft ready']] as const;

export type AiRules = { lines: string[]; promptsAllowed: boolean; maxPromptChars: number; canOverride: boolean };

export function AiBuilder({ jobs: initial, catalogues, provider, rules }: { jobs: Job[]; catalogues: { id: string; code: string | null; title: string }[]; provider: string | null; rules: AiRules }) {
  const router = useRouter(); const { confirm, node: confirmNode } = useConfirm();
  const [courseType, setCourseType] = useState('general'); const [instructions, setInstructions] = useState(''); const [customTone, setCustomTone] = useState(false);
  const [override, setOverride] = useState(false); const [blocked, setBlocked] = useState<string | null>(null); const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null); const [drag, setDrag] = useState(false);
  const [opts, setOpts] = useState({ questionCount: 12, passMark: 70, tone: 'professional', audience: '', formats: ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'], catalogues: [] as string[], length: 'standard', interactive: true, bonusXp: 50 });
  const [job, setJob] = useState<Job | null>(null); const [elapsed, setElapsed] = useState(0); const started = useRef(0);
  const [jobs, setJobs] = useState(initial);

  useEffect(() => {
    if (!job || ['done', 'error'].includes(job.status)) return;
    const t = setInterval(async () => {
      setElapsed(Date.now() - started.current);
      const { data } = await supabaseBrowser().from('ai_jobs').select('*').eq('id', job.id).single();
      if (data) { setJob(data as Job); if (['done', 'error'].includes(data.status)) { setJobs((j) => [data as Job, ...j.filter((x) => x.id !== data.id)]); router.refresh(); } }
    }, 800);
    return () => clearInterval(t);
  }, [job, router]);

  async function go() {
    if (!file) return;
    const fd = new FormData(); fd.append('file', file); fd.append('questionCount', String(opts.questionCount)); fd.append('passMark', String(opts.passMark));
    fd.append('tone', opts.tone); fd.append('audience', opts.audience); fd.append('formats', opts.formats.join(',')); fd.append('catalogues', opts.catalogues.join(','));
    fd.append('length', opts.length); fd.append('interactive', String(opts.interactive)); fd.append('bonusXp', String(opts.bonusXp));
    fd.append('courseType', courseType); if (rules.promptsAllowed && instructions.trim()) fd.append('instructions', instructions.trim()); if (rules.canOverride && override) fd.append('overridePii', 'true');
    setBlocked(null);
    started.current = Date.now(); setElapsed(0);
    setJob({ id: '', status: 'queued', progress: 2, source_name: file.name, provider: null, timings: {}, result_module_id: null, error: null, created_at: new Date().toISOString() });
    try {
      const r = await fetch('/api/ai/generate', { method: 'POST', body: fd }); const j = await r.json();
      if (!r.ok) { setJob(null); if (r.status === 422) return setBlocked(j.error); return toast.error(j.error); }
      for (const w of (j.warnings ?? []) as string[]) toast.info(w);
      setJob((x) => x && { ...x, id: j.jobId });
    } catch (e) {
      setJob(null); toast.error((e as Error).message || 'Could not reach the server. Check your connection and try again.');
    }
  }
  const idx = job ? STEPS.findIndex(([s]) => s === job.status) : -1;

  return (
    <div className="grid xl:grid-cols-[1fr_380px] gap-6">
      <div className="space-y-4">
        {!job || ['done', 'error'].includes(job.status) ? (
          <>
            <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) setFile(f); }}
              onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
              className={cn('card border-2 border-dashed p-10 text-center cursor-pointer transition', drag ? 'border-accent bg-accent/5' : 'border-line hover:border-accent/50')}>
              <input ref={input} type="file" hidden accept=".pdf,.docx,.pptx,.txt,.md" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
              {file ? <><FileText className="h-10 w-10 mx-auto text-accent" /><p className="font-medium mt-3">{file.name}</p><p className="text-sm text-muted">{(file.size / 1024).toFixed(0)} KB · click to change</p></>
                : <><FileUp className="h-10 w-10 mx-auto text-muted animate-float" /><p className="font-medium mt-3">Drop a document here or click to browse</p><p className="text-sm text-muted">PDF, Word (.docx), PowerPoint (.pptx) or text · up to 25 MB</p></>}
            </div>
            <div className="card p-5 grid md:grid-cols-2 gap-4">
              <Field label="Course length" className="md:col-span-2"><div className="grid grid-cols-3 gap-2">{([['short', 'Short', '≈ 7 scenes · 5 min'], ['standard', 'Standard', '≈ 14 scenes · 15 min'], ['long', 'In depth', '≈ 22 scenes · 25 min']] as const).map(([k, l, d]) => (
                <button key={k} type="button" onClick={() => setOpts({ ...opts, length: k, questionCount: k === 'short' ? 6 : k === 'standard' ? 12 : 15 })} className={cn('card p-3 text-left transition', opts.length === k ? 'border-accent ring-2 ring-accent/30' : 'hover:shadow-card')}>
                  <span className="block font-medium text-sm">{l}</span><span className="block text-xs text-muted">{d}</span></button>))}</div></Field>
              <Field label="Number of quiz questions"><input type="number" min={3} max={30} className="input" value={opts.questionCount} onChange={(e) => setOpts({ ...opts, questionCount: +e.target.value })} /></Field>
              <Field label="Pass mark %"><input type="number" min={0} max={100} className="input" value={opts.passMark} onChange={(e) => setOpts({ ...opts, passMark: +e.target.value })} /></Field>
              <Field label="Tone" hint={customTone ? `Describe it in a few words (up to ${TONE_MAX} characters).` : undefined}>
                {customTone
                  ? <div className="flex gap-2"><input className="input" maxLength={TONE_MAX} placeholder="e.g. warm and reassuring" value={opts.tone} onChange={(e) => setOpts({ ...opts, tone: e.target.value })} /><button type="button" className="btn-ghost btn-sm" onClick={() => { setCustomTone(false); setOpts({ ...opts, tone: 'professional' }); }}>Presets</button></div>
                  : <Select className="input" value={opts.tone} onChange={(e) => { if (e.target.value === '__custom') { setCustomTone(true); setOpts({ ...opts, tone: '' }); } else setOpts({ ...opts, tone: e.target.value }); }}>
                      {TONE_PRESETS.map((t) => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}<option value="__custom">Write my own…</option></Select>}
              </Field>
              <Field label="Course type"><Select className="input" value={courseType} onChange={(e) => setCourseType(e.target.value)}>{COURSE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</Select></Field>
              <Field label="Audience"><input className="input" placeholder="e.g. Sales Consultants" value={opts.audience} onChange={(e) => setOpts({ ...opts, audience: e.target.value })} /></Field>
              <Field label="Completion bonus XP"><input type="number" min={0} max={1000} className="input" value={opts.bonusXp} onChange={(e) => setOpts({ ...opts, bonusXp: +e.target.value })} /></Field>
              <div className="flex items-end pb-2"><Switch checked={opts.interactive} onChange={(v) => setOpts({ ...opts, interactive: v })} label="Interactive scenes (flip cards, accordions, steps, knowledge checks)" /></div>
              {rules.promptsAllowed && (
                <Field label="Your instructions (optional)" className="md:col-span-2" hint={`Tell the AI what to focus on or how to shape the course. Organisation rules always win. ${instructions.length} / ${rules.maxPromptChars}`}>
                  <textarea className="input" rows={4} maxLength={rules.maxPromptChars} placeholder="e.g. Focus on the refund steps. Use short scenarios from a showroom." value={instructions} onChange={(e) => setInstructions(e.target.value)} />
                </Field>
              )}
              <div className="md:col-span-2 rounded-brand border border-line bg-ink/[.03] p-4" role="note" aria-label="Organisation AI rules">
                <p className="text-sm font-medium flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-accent" />Your organisation&apos;s AI rules apply</p>
                <ul className="mt-2 text-sm text-muted list-disc pl-5 space-y-0.5">{rules.lines.map((l) => <li key={l}>{l}</li>)}</ul>
                {rules.canOverride && (
                  <div className="mt-3 pt-3 border-t border-line">
                    <Switch checked={override} onChange={async (v) => { if (!v) return setOverride(false); if (await confirm('Allow this generation to continue even if personal data is found? Use this only for a false alarm. Your choice is recorded in the audit log.', true)) setOverride(true); }}
                      label="Admin: allow this document even if personal data is flagged" />
                  </div>
                )}
              </div>
              <Field label="Question formats" className="md:col-span-2"><div className="flex flex-wrap gap-2">{[['mcq', 'Multiple choice'], ['true_false', 'True/false'], ['multi', 'Multiple answers'], ['scenario', 'Scenario'], ['match', 'Match the following'], ['ordering', 'Put in order']].map(([k, l]) => (
                <label key={k} className="chip border border-line cursor-pointer"><input type="checkbox" checked={opts.formats.includes(k!)} onChange={(e) => setOpts({ ...opts, formats: e.target.checked ? [...opts.formats, k!] : opts.formats.filter((x) => x !== k) })} />{l}</label>))}</div></Field>
              <Field label="Add to catalogues (optional)" className="md:col-span-2"><select multiple className="input !h-28" value={opts.catalogues} onChange={(e) => setOpts({ ...opts, catalogues: [...e.target.selectedOptions].map((o) => o.value) })}>{catalogues.map((c) => <option key={c.id} value={c.id}>{c.code} {c.title}</option>)}</select></Field>
            </div>
            <div className="flex items-center gap-3">
              <button className="btn-accent h-12 px-8" disabled={!file || !opts.formats.length} onClick={go}><Sparkles className="h-4 w-4" />Generate course</button>
              <p className="text-xs text-muted">AI engine: {provider ?? 'built-in offline generator (configure Anthropic, Gemini or OpenAI in Admin › Connectors for richer output)'}</p>
            </div>
            {blocked && <div className="card p-4 border-danger/40 text-sm text-danger flex gap-2" role="alert"><XCircle className="h-5 w-5 shrink-0" /><span>{blocked}{rules.canOverride ? ' You can use the admin switch above to allow it.' : ''}</span></div>}
            {job?.status === 'error' && <div className="card p-4 border-danger/40 text-sm text-danger flex gap-2"><XCircle className="h-5 w-5" />{job.error}</div>}
            {job?.status === 'done' && job.result_module_id && (
              <div className="card p-6 border-success/40 animate-pop flex items-center gap-4"><CheckCircle2 className="h-10 w-10 text-success" />
                <div className="flex-1"><p className="font-medium">Draft ready in {((job.timings.total_ms ?? elapsed) / 1000).toFixed(1)} seconds</p><p className="text-sm text-muted">Review the scenes, interactions and questions, then submit for approval with the workflow of your choice. Nothing is visible to learners until it is approved.</p></div>
                <Link href={`/studio/modules/${job.result_module_id}`} className="btn-primary">Review draft</Link></div>
            )}
          </>
        ) : (
          <div className="card p-8 md:p-12 text-center overflow-hidden relative">
            <div className="absolute inset-0 game-gradient opacity-[.06]" />
            <div className="relative">
              <Sparkles className="h-10 w-10 mx-auto text-accent animate-float" />
              <p className="text-2xl caps font-light mt-4">Building your course</p>
              <p className="text-sm text-muted mt-1">{job.source_name}</p>
              <p className="text-5xl font-light tabular-nums mt-6 flex items-center justify-center gap-2"><Timer className="h-8 w-8 text-muted" />{(elapsed / 1000).toFixed(1)}s</p>
              <Bar value={job.progress} className="max-w-md mx-auto mt-6 h-2" />
              <ol className="mt-8 space-y-2 max-w-sm mx-auto text-left">{STEPS.slice(1).map(([s, l], i) => (
                <li key={s} className={cn('flex items-center gap-3 text-sm transition', i + 1 <= idx ? 'text-ink' : 'text-muted')}>
                  {i + 1 < idx ? <CheckCircle2 className="h-4 w-4 text-success" /> : i + 1 === idx ? <Loader2 className="h-4 w-4 animate-spin text-accent" /> : <span className="h-4 w-4 rounded-full border border-line" />}{l}</li>))}</ol>
            </div>
          </div>
        )}
      </div>
      <aside className="card h-fit"><p className="p-4 eyebrow border-b border-line">Recent generations</p>
        <ul className="divide-y divide-line">{jobs.map((j) => (
          <li key={j.id} className="p-4 text-sm"><div className="flex justify-between gap-2"><span className="truncate font-medium">{j.source_name}</span><StatusPill status={j.status === 'done' ? 'completed' : j.status} /></div>
            <p className="text-xs text-muted mt-1">{relTime(j.created_at)}{j.timings?.total_ms ? ` · ${(j.timings.total_ms / 1000).toFixed(1)}s` : ''}{j.provider ? ` · ${j.provider}` : ''}</p>
            {j.result_module_id && <Link className="text-xs text-accent" href={`/studio/modules/${j.result_module_id}`}>Open draft →</Link>}{j.error && <p className="text-xs text-danger mt-1">{j.error}</p>}</li>))}
          {jobs.length === 0 && <li className="p-4 text-sm text-muted">No jobs yet.</li>}</ul></aside>
      {confirmNode}
    </div>
  );
}
