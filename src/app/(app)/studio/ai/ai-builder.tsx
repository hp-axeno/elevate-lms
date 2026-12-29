'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ChevronDown, FileText, FileUp, Loader2, Minus, Plus, ShieldCheck, Sparkles, Timer, Trash2, X, XCircle } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { InstructionReportCard } from '@/components/instruction-report';
import { readReport } from '@/lib/ai/instruction-report';
import { Bar, Field, StatusPill, Switch, Tabs, toast, Select, useConfirm } from '@/components/ui';
import { COURSE_TYPES, TONE_MAX, TONE_PRESETS } from '@/lib/ai/course-types';
import { LENGTHS, estimateOutline, type LengthKey } from '@/lib/ai/outline';
import { OutlineBox, type PlanResponse } from './outline-box';
import { ANIMATED_KEY, DEFAULT_CHAPTERS, MIN_CHAPTERS, MAX_CHAPTERS, withChapters, FREE_KEY, freeTemplate, parseOutline, BUILTIN_TEMPLATES, STANDARD_TEMPLATE, SLOT_LABEL, getTemplate, templateOutline, type CourseTemplate } from '@/lib/ai/templates';
import { caseStudySceneCount } from '@/lib/ai/case-study';
import { checkUploads, MAX_FILES, sourceLabel } from '@/lib/ai/merge';
import { cn, relTime } from '@/lib/utils';

type Job = { id: string; status: string; progress: number; source_name: string; provider: string | null; timings: { total_ms?: number }; result_module_id: string | null; error: string | null; created_at: string; options?: unknown };
const STEPS = [['queued', 'Queued'], ['extracting', 'Reading the document'], ['generating', 'Writing scenes & quiz'], ['packaging', 'Applying gamification & branding'], ['done', 'Draft ready']] as const;

export type AiRules = { lines: string[]; promptsAllowed: boolean; maxPromptChars: number; canOverride: boolean };


function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5" aria-labelledby={`ai-sec-${n}`}>
      <h2 id={`ai-sec-${n}`} className="text-sm font-medium flex items-baseline gap-2"><span className="text-muted tabular-nums">{n}</span>{title}{hint && <span className="text-xs font-normal text-muted">{hint}</span>}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Stepper({ label, value, min, max, step = 1, suffix = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Number.isFinite(v) ? v : min)));
  return (
    <div>
      <span className="label">{label}</span>
      <div className="inline-flex items-stretch rounded-brand border border-line bg-card">
        <button type="button" className="px-2.5 text-accent disabled:opacity-40" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => set(value - step)}><Minus className="h-4 w-4" /></button>
        <span className="flex items-center border-x border-line px-1"><input type="number" aria-label={label} min={min} max={max} className="w-12 h-9 bg-transparent text-center text-sm font-medium tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" value={value} onChange={(e) => set(+e.target.value)} />{suffix && <span className="text-sm text-muted pr-1">{suffix}</span>}</span>
        <button type="button" className="px-2.5 text-accent disabled:opacity-40" aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => set(value + step)}><Plus className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export function AiBuilder({ jobs: initial, catalogues, provider, rules, customTemplates = [] }: { customTemplates?: CourseTemplate[]; jobs: Job[]; catalogues: { id: string; code: string | null; title: string }[]; provider: string | null; rules: AiRules }) {
  const router = useRouter(); const { confirm, node: confirmNode } = useConfirm();
  const [courseType, setCourseType] = useState('general'); const [instructions, setInstructions] = useState(''); const [customTone, setCustomTone] = useState(false);
  const [override, setOverride] = useState(false); const [blocked, setBlocked] = useState<string | null>(null); const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]); const [drag, setDrag] = useState(false);
  const [opts, setOpts] = useState({ questionCount: 12, passMark: 70, tone: 'professional', audience: '', formats: ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'], catalogues: [] as string[], length: 'standard', interactive: true, caseStudy: true, buildOverview: true, bonusXp: 50 });
  const [job, setJob] = useState<Job | null>(null); const [elapsed, setElapsed] = useState(0); const started = useRef(0);
  const [jobs, setJobs] = useState(initial); const [showRules, setShowRules] = useState(false);
  const [templateKey, setTemplateKey] = useState('standard');
  const [chapters, setChapters] = useState(DEFAULT_CHAPTERS);
  const [outlineText, setOutlineText] = useState(''); const [outlineOk, setOutlineOk] = useState(false);
  const [planText, setPlanText] = useState(''); const [plannedFrom, setPlannedFrom] = useState('');   // what the author typed, and what the current plan was made from
  /** A plan from "Create my course plan": its lines fill the outline (still to be confirmed) and the settings it picked up are applied to the form. */
  function applyPlan(p: PlanResponse) {
    setOutlineText(p.lines.join('\n')); setOutlineOk(false); setPlannedFrom(planText.trim());
    const st = p.settings;
    if (st.courseType) setCourseType(st.courseType);
    if (st.tone) { const preset = (TONE_PRESETS as readonly string[]).includes(st.tone); setCustomTone(!preset); }
    setOpts((o) => ({ ...o, ...(st.questionCount ? { questionCount: st.questionCount } : {}), ...(st.tone ? { tone: st.tone } : {}), ...(st.audience ? { audience: st.audience } : {}) }));
  }
  const isFree = templateKey === FREE_KEY;
  const allTemplates = [...BUILTIN_TEMPLATES, ...customTemplates];
  const template: CourseTemplate = isFree ? freeTemplate(parseOutline(outlineText).slots) : withChapters(allTemplates.find((t) => t.key === templateKey) ?? getTemplate(templateKey) ?? STANDARD_TEMPLATE, chapters); const isAnimated = template.key === ANIMATED_KEY; const withSlots = isFree || !!template.slots;
  const outline = withSlots ? templateOutline(template, { questionCount: opts.questionCount, bonusXp: opts.bonusXp, caseStudy: opts.caseStudy, caseScenes: caseStudySceneCount(template.defaults.length) })
    : estimateOutline({ length: opts.length as LengthKey, questionCount: opts.questionCount, interactive: opts.interactive, caseStudy: opts.caseStudy, bonusXp: opts.bonusXp });
  /** Picking a template fills the form with that template's defaults; the author can still change every one of them. */
  function chooseTemplate(t: CourseTemplate) {
    setTemplateKey(t.key); setCourseType(t.defaults.courseType);
    setOpts((o) => ({ ...o, length: t.defaults.length, questionCount: t.defaults.questionCount, interactive: t.defaults.interactive, caseStudy: t.defaults.caseStudy, buildOverview: t.defaults.buildOverview, formats: t.defaults.formats ?? ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'] }));
  }

  useEffect(() => {
    if (!job || ['done', 'error'].includes(job.status)) return;
    const t = setInterval(async () => {
      setElapsed(Date.now() - started.current);
      const { data } = await supabaseBrowser().from('ai_jobs').select('*').eq('id', job.id).single();
      if (data) { setJob(data as Job); if (['done', 'error'].includes(data.status)) { setJobs((j) => [data as Job, ...j.filter((x) => x.id !== data.id)]); router.refresh(); } }
    }, 800);
    return () => clearInterval(t);
  }, [job, router]);

  function addFiles(list: FileList | File[] | null) {
    if (!list) return;
    const next = [...files]; for (const f of Array.from(list)) if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
    const problem = checkUploads(next);
    if (problem && next.length > 0) return toast.error(problem);
    setFiles(next);
  }
  async function discardDraft(moduleId: string) {
    if (!(await confirm('Discard this draft? The course and its versions are deleted for good. This cannot be undone.', true))) return;
    try {
      const r = await fetch('/api/ai/discard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ moduleId }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast.error(j.error ?? 'The draft could not be discarded.');
      toast.success('Draft discarded');
      setJob(null); setJobs((js) => js.map((x) => (x.result_module_id === moduleId ? { ...x, result_module_id: null } : x))); router.refresh();
    } catch (e) { toast.error((e as Error).message || 'Could not reach the server. Check your connection and try again.'); }
  }

  async function go() {
    if (!files.length) return;
    const fd = new FormData(); for (const f of files) fd.append('files', f); fd.append('questionCount', String(opts.questionCount)); fd.append('passMark', String(opts.passMark));
    fd.append('tone', opts.tone); fd.append('audience', opts.audience); fd.append('formats', opts.formats.join(',')); fd.append('catalogues', opts.catalogues.join(','));
    fd.append('length', opts.length); fd.append('interactive', String(opts.interactive)); fd.append('caseStudy', String(opts.caseStudy)); fd.append('buildOverview', String(opts.buildOverview)); fd.append('bonusXp', String(opts.bonusXp));
    fd.append('courseType', courseType); fd.append('template', templateKey); if (isAnimated) fd.append('chapters', String(chapters)); if (isFree) { fd.append('customOutline', outlineText); if (plannedFrom) fd.append('planRequest', plannedFrom); } if (rules.promptsAllowed && instructions.trim()) fd.append('instructions', instructions.trim()); if (rules.canOverride && override) fd.append('overridePii', 'true');
    setBlocked(null);
    started.current = Date.now(); setElapsed(0);
    setJob({ id: '', status: 'queued', progress: 2, source_name: sourceLabel(files.map((f) => f.name)), provider: null, timings: {}, result_module_id: null, error: null, created_at: new Date().toISOString() });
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

  const editing = !job || ['done', 'error'].includes(job.status);

  return (
    <div className="grid xl:grid-cols-[1fr_400px] gap-6 items-start">
      <div className="space-y-4">
        {editing ? (
          <>
            {blocked && <div className="card p-4 border-danger/40 text-sm text-danger flex gap-2" role="alert"><XCircle className="h-5 w-5 shrink-0" /><span>{blocked}{rules.canOverride ? ' You can use the admin switch under “View rules” to allow it.' : ''}</span></div>}
            {job?.status === 'error' && <div className="card p-4 border-danger/40 text-sm text-danger flex gap-2"><XCircle className="h-5 w-5" />{job.error}</div>}
            {job?.status === 'done' && job.result_module_id && (
              <div className="card p-6 border-success/40 animate-pop flex items-center gap-4"><CheckCircle2 className="h-10 w-10 text-success" />
                <div className="flex-1"><p className="font-medium">Draft ready in {((job.timings.total_ms ?? elapsed) / 1000).toFixed(1)} seconds</p><p className="text-sm text-muted">Review the scenes, interactions and questions, then submit for approval with the workflow of your choice. Nothing is visible to learners until it is approved.</p></div>
                <div className="flex flex-wrap gap-2 justify-end"><button type="button" className="btn-ghost text-danger" onClick={() => discardDraft(job.result_module_id!)}><Trash2 className="h-4 w-4" />Discard draft</button>
                  <Link href={`/studio/modules/${job.result_module_id}`} className="btn-primary">Review draft</Link></div></div>
            )}
            {job?.status === 'done' && readReport(job.options) && <InstructionReportCard report={readReport(job.options)!} />}

            <Section n={1} title="Template" hint="(how the course is laid out)">
              <div role="radiogroup" aria-label="Course template" className="grid sm:grid-cols-2 gap-3">
                {allTemplates.map((t) => {
                  const on = t.key === templateKey;
                  return (
                    <button key={t.key} type="button" role="radio" aria-checked={on} onClick={() => chooseTemplate(t)}
                      className={cn('text-left rounded-brand border p-3 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent', on ? 'border-accent bg-accent/5' : 'border-line hover:border-accent/50')}>
                      <span className="flex items-baseline justify-between gap-2"><span className="font-medium">{t.name}</span><span className="text-xs text-muted shrink-0">{t.slots ? `${t.slots.length} scenes` : 'flexible'}</span></span>
                      <span className="block text-xs text-muted mt-0.5">{t.bestFor}{t.key.startsWith('custom:') && ' · Your organisation'}</span>
                      <span className="block text-sm mt-2">{t.description}</span>
                      {t.slots && <span className="mt-2 flex flex-wrap gap-1" aria-label="Scenes in this template">{t.slots.map((sl, i) => <span key={i} className="chip border border-line text-[11px]">{SLOT_LABEL[sl.type]}</span>)}</span>}
                    </button>
                  );
                })}
                <button type="button" role="radio" aria-checked={isFree} onClick={() => chooseTemplate(freeTemplate([]))}
                  className={cn('text-left rounded-brand border p-3 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent', isFree ? 'border-accent bg-accent/5' : 'border-line border-dashed hover:border-accent/50')}>
                  <span className="flex items-baseline justify-between gap-2"><span className="font-medium">Describe your own course</span><span className="text-xs text-muted shrink-0">you decide</span></span>
                  <span className="block text-xs text-muted mt-0.5">Any plan you have</span>
                  <span className="block text-sm mt-2">Say what you want in your own words, or write the scenes yourself. You review the plan, then the course follows it and the report checks each line.</span>
                </button>
              </div>
              {isFree && <OutlineBox text={outlineText} onText={(t) => { setOutlineText(t); setOutlineOk(false); }} confirmed={outlineOk} onConfirm={setOutlineOk} files={files} request={planText} onRequest={setPlanText} onPlan={applyPlan} />}
              <p className="text-xs text-muted mt-2">{withSlots ? 'The template decides which scenes the course has, and the report afterwards shows which were built. Length and interactive scenes follow the template.' : 'The standard course picks a varied mix of scenes for you.'}</p>
            </Section>

            <Section n={2} title={files.length > 1 ? `Documents (${files.length})` : 'Document'} hint={`(up to ${MAX_FILES})`}>
              {files.length > 0 && (
                <ul className="space-y-2" aria-label="Chosen documents">{files.map((f) => (
                  <li key={`${f.name}-${f.size}`} className="flex items-center gap-3 rounded-brand border border-accent bg-card p-3">
                    <FileText className="h-6 w-6 text-accent shrink-0" />
                    <div className="min-w-0 flex-1"><p className="font-medium truncate">{f.name}</p><p className="text-xs text-muted">{(f.size / 1024).toFixed(0)} KB</p></div>
                    <button type="button" className="btn-ghost btn-sm" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((x) => x !== f))}><X className="h-4 w-4" /></button>
                  </li>))}</ul>
              )}
              {files.length === 0 ? (
                <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
                  onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
                  className={cn('rounded-brand border-2 border-dashed p-8 text-center cursor-pointer transition', drag ? 'border-accent bg-accent/5' : 'border-line hover:border-accent/50')}>
                  <FileUp className="h-8 w-8 mx-auto text-muted animate-float" /><p className="font-medium mt-2">Drop documents here or click to browse</p><p className="text-sm text-muted">PDF, Word (.docx), PowerPoint (.pptx) or text · up to {MAX_FILES} files, 25 MB each</p>
                </div>
              ) : files.length < MAX_FILES && (
                <button type="button" className="mt-3 text-sm text-accent flex items-center gap-1" onClick={() => input.current?.click()}><Plus className="h-4 w-4" />Add another document</button>
              )}
              <input ref={input} type="file" hidden multiple accept=".pdf,.docx,.pptx,.txt,.md" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              {catalogues.length > 0 && (
                <details className="mt-3 group">
                  <summary className="text-sm text-accent cursor-pointer list-none flex items-center gap-1"><ChevronDown className="h-4 w-4 transition group-open:rotate-180" />Add to catalogues (optional){opts.catalogues.length > 0 && <span className="text-muted">· {opts.catalogues.length} chosen</span>}</summary>
                  <select multiple aria-label="Add to catalogues" className="input !h-28 mt-2" value={opts.catalogues} onChange={(e) => setOpts({ ...opts, catalogues: [...e.target.selectedOptions].map((o) => o.value) })}>{catalogues.map((c) => <option key={c.id} value={c.id}>{c.code} {c.title}</option>)}</select>
                </details>
              )}
            </Section>

            <Section n={3} title="Shape">
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Course type"><Select className="input" value={courseType} onChange={(e) => setCourseType(e.target.value)}>{COURSE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</Select></Field>
                <Field label="Tone" hint={customTone ? `Describe it in a few words (up to ${TONE_MAX} characters).` : undefined}>
                  {customTone
                    ? <div className="flex gap-2"><input className="input" maxLength={TONE_MAX} placeholder="e.g. warm and reassuring" value={opts.tone} onChange={(e) => setOpts({ ...opts, tone: e.target.value })} /><button type="button" className="btn-ghost btn-sm" onClick={() => { setCustomTone(false); setOpts({ ...opts, tone: 'professional' }); }}>Presets</button></div>
                    : <Select className="input" value={opts.tone} onChange={(e) => { if (e.target.value === '__custom') { setCustomTone(true); setOpts({ ...opts, tone: '' }); } else setOpts({ ...opts, tone: e.target.value }); }}>
                        {TONE_PRESETS.map((t) => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}<option value="__custom">Write my own…</option></Select>}
                </Field>
                <div className="sm:col-span-2"><Switch checked={opts.caseStudy} onChange={(v) => setOpts({ ...opts, caseStudy: v })} label="Include a case study" /><p className="text-xs text-muted mt-1 pl-11">A short illustrative case with decisions, built only from your documents. Short courses get a compact one.</p></div>
                {isAnimated && <div className="sm:col-span-2"><Stepper label="Chapters" value={chapters} min={MIN_CHAPTERS} max={MAX_CHAPTERS} onChange={setChapters} /><p className="text-xs text-muted mt-1">Each chapter becomes one animated scene with read-aloud voice. The animated lesson is always built.</p></div>}
                <div className="sm:col-span-2"><Switch disabled={isAnimated} checked={opts.buildOverview || isAnimated} onChange={(v) => setOpts({ ...opts, buildOverview: v })} label="Also build a Quick overview" /><p className="text-xs text-muted mt-1 pl-11">A short animated, read-aloud summary built from the course scenes. It needs at least 4 suitable scenes, and the report after generating tells you if it could not be built.</p></div>
                <Field label="Audience (optional)" className="sm:col-span-2"><input className="input" placeholder="e.g. Sales Consultants" value={opts.audience} onChange={(e) => setOpts({ ...opts, audience: e.target.value })} /></Field>
              </div>
            </Section>

            <Section n={4} title="Length">
              {withSlots ? <p className="text-sm text-muted">Set by the template: {template.slots!.length} scenes{opts.caseStudy ? ' plus the case study' : ''}.</p> : <>
              <Tabs<LengthKey> variant="segmented" className="w-full [&>button]:flex-1" value={opts.length as LengthKey}
                tabs={LENGTHS.map((l) => ({ id: l.key, label: `${l.label} · ${l.minutes} min` }))}
                onChange={(k) => setOpts({ ...opts, length: k, questionCount: LENGTHS.find((l) => l.key === k)!.questions })} />
              <p className="text-xs text-muted mt-2">About {LENGTHS.find((l) => l.key === opts.length)?.scenes} scenes. Picking a length also suggests a quiz size, which you can change below.</p></>}
            </Section>

            <Section n={5} title="Quiz">
              <div className="flex flex-wrap items-end gap-6">
                <Stepper label="Questions" value={opts.questionCount} min={3} max={30} onChange={(v) => setOpts({ ...opts, questionCount: v })} />
                <Stepper label="Pass mark" value={opts.passMark} min={0} max={100} step={5} suffix="%" onChange={(v) => setOpts({ ...opts, passMark: v })} />
              </div>
              <div className="mt-4"><span className="label">Question formats</span><div className="flex flex-wrap gap-2">{[['mcq', 'Multiple choice'], ['true_false', 'True/false'], ['multi', 'Multiple answers'], ['scenario', 'Scenario'], ['match', 'Match the following'], ['ordering', 'Put in order']].map(([k, l]) => (
                <label key={k} className="chip border border-line cursor-pointer"><input type="checkbox" checked={opts.formats.includes(k!)} onChange={(e) => setOpts({ ...opts, formats: e.target.checked ? [...opts.formats, k!] : opts.formats.filter((x) => x !== k) })} />{l}</label>))}</div></div>
              <details className="mt-4 group">
                <summary className="text-sm text-accent cursor-pointer list-none flex items-center gap-1"><ChevronDown className="h-4 w-4 transition group-open:rotate-180" />More options</summary>
                <div className="mt-3 grid sm:grid-cols-2 gap-4 items-end">
                  <Field label="Completion bonus XP"><input type="number" min={0} max={1000} className="input" value={opts.bonusXp} onChange={(e) => setOpts({ ...opts, bonusXp: +e.target.value })} /></Field>
                  {!withSlots && <div className="pb-1"><Switch checked={opts.interactive} onChange={(v) => setOpts({ ...opts, interactive: v })} label="Interactive scenes" /><p className="text-xs text-muted mt-1 pl-11">Flip cards, steps and knowledge checks.</p></div>}
                </div>
              </details>
            </Section>

            {rules.promptsAllowed && (
              <Section n={6} title="Your instructions" hint="(optional)">
                <textarea className="input" rows={5} aria-label="Your instructions" maxLength={rules.maxPromptChars} placeholder="e.g. Focus on the refund steps. Use short scenarios from a showroom." value={instructions} onChange={(e) => setInstructions(e.target.value)} />
                <p className="flex justify-between gap-3 text-xs text-muted mt-1.5"><span>Tell the AI what to focus on or how to shape the course. Organisation rules always win.</span><span className="tabular-nums shrink-0">{instructions.length} / {rules.maxPromptChars}</span></p>
              </Section>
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

      <div className="space-y-4 xl:sticky xl:top-4">
        {editing && (
          <div className="card p-5 bg-ink/[.03]">
            <h2 className="text-lg font-light caps">What you&apos;ll get</h2>
            <p className="text-xs text-muted mt-1">An estimate from your choices. Real titles come from your document.</p>
            <ol className="mt-3 space-y-1.5" aria-label="Estimated course outline">{outline.items.map((it, i) => (
              <li key={it.label} className="flex justify-between gap-3 rounded-brand border border-line bg-card px-3 py-2 text-sm"><span>{i + 1}. {it.label}</span>{it.minutes > 0 && <span className="text-muted shrink-0">~{it.minutes} min</span>}</li>))}</ol>
            <p className="flex justify-between text-sm mt-3 pt-3 border-t border-line"><span className="text-muted">Total</span><b>≈ {outline.scenes} scenes · {outline.minutes} min</b></p>

            <div className="mt-3 text-sm" role="note" aria-label="Organisation AI rules">
              <button type="button" className="flex w-full items-center gap-2 text-left" aria-expanded={showRules} onClick={() => setShowRules((v) => !v)}>
                <ShieldCheck className="h-4 w-4 text-success shrink-0" /><span className="flex-1">{rules.lines.length} organisation rules apply</span><span className="text-accent font-medium">{showRules ? 'Hide' : 'View rules'}</span></button>
              {showRules && (
                <div className="mt-2 rounded-brand border border-line bg-card p-3">
                  <p className="font-medium">Your organisation&apos;s AI rules apply</p>
                  <ul className="mt-2 text-muted list-disc pl-5 space-y-0.5">{rules.lines.map((l) => <li key={l}>{l}</li>)}</ul>
                  {rules.canOverride && (
                    <div className="mt-3 pt-3 border-t border-line">
                      <Switch checked={override} onChange={async (v) => { if (!v) return setOverride(false); if (await confirm('Allow this generation to continue even if personal data is found? Use this only for a false alarm. Your choice is recorded in the audit log.', true)) setOverride(true); }}
                        label="Admin: allow this document even if personal data is flagged" />
                    </div>
                  )}
                </div>
              )}
            </div>

            <button className="btn-accent h-12 w-full mt-4" disabled={!files.length || !opts.formats.length || (isFree && !outlineOk)} onClick={go}><Sparkles className="h-4 w-4" />Generate course</button>
            {!files.length && <p className="text-xs text-muted mt-2 text-center">Add a document to continue.</p>}
            {files.length > 0 && !opts.formats.length && <p className="text-xs text-danger mt-2 text-center" role="alert">Choose at least one question format.</p>}
            <p className="text-xs text-muted mt-3">AI engine: {provider ?? 'built-in offline generator (configure Anthropic, Gemini or OpenAI in Admin › Connectors for richer output)'}</p>
          </div>
        )}
        <aside className="card h-fit"><p className="p-4 eyebrow border-b border-line">Recent generations <span className="normal-case text-muted">· last 7 days</span></p>
          <ul className="divide-y divide-line">{jobs.map((j) => (
            <li key={j.id} className="p-4 text-sm"><div className="flex justify-between gap-2"><span className="truncate font-medium">{j.source_name}</span><StatusPill status={j.status === 'done' ? 'completed' : j.status} /></div>
              <p className="text-xs text-muted mt-1">{relTime(j.created_at)}{j.timings?.total_ms ? ` · ${(j.timings.total_ms / 1000).toFixed(1)}s` : ''}{j.provider ? ` · ${j.provider}` : ''}</p>
              {j.result_module_id && <Link className="text-xs text-accent" href={`/studio/modules/${j.result_module_id}`}>Open draft →</Link>}{j.error && <p className="text-xs text-danger mt-1">{j.error}</p>}</li>))}
            {jobs.length === 0 && <li className="p-4 text-sm text-muted">Nothing generated in the last 7 days.</li>}</ul></aside>
      </div>
      {confirmNode}
    </div>
  );
}
