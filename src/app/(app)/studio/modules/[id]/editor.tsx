'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Download, Eye, History, Save, Sparkles, Trash2 } from 'lucide-react';
import type { ModuleContent } from '@/lib/types';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Field, Menu, Spinner, StatusPill, Tabs, toast, useConfirm, Select, type MenuItem } from '@/components/ui';
import { fmtDateTime } from '@/lib/utils';
import { SceneEditor } from './scene-editor';
import { GamificationTab } from './gamification-tab';
import { ScormTab } from './scorm-tab';
import { ReviewPanel } from '@/components/review-panel';
import { QuizEditor } from './quiz-editor';
import { OverviewTab } from './overview-tab';
import type { ExplainerDef } from '@/lib/explainer/types';
import type { GuardrailReport } from '@/lib/ai/guardrails';
import { GuardrailPanel } from './guardrail-panel';
import { InstructionReportCard } from '@/components/instruction-report';
import type { InstructionReport } from '@/lib/ai/instruction-report';

type Version = { id: string; version_no: number; change_note: string; is_locked: boolean; created_at: string; content: ModuleContent };

export function ModuleEditor({ module: m0, versions, draft, catalogues, mapped, templates, roles, badges, me, hasExplainer, overview, aiReport }: {
  aiReport?: { jobId: string; report: GuardrailReport | null; instructionReport?: InstructionReport | null } | null; hasExplainer?: boolean; overview?: ExplainerDef | null;
  module: Record<string, any>; versions: Version[]; draft: Version; catalogues: { id: string; code: string | null; title: string }[]; mapped: string[];
  templates: { id: string; name: string }[]; roles: { key: string; name: string }[]; badges: { id: string; name: string; icon: string; color: string }[]; me: { id: string; orgId: string; canPublish: boolean; canArchive: boolean; canAi: boolean; canDiscard?: boolean };
}) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [tab, setTab] = useState<'content' | 'quiz' | 'overview' | 'settings' | 'gamification' | 'versions'>('content');
  const [m, setM] = useState(m0);
  const [content, setContent] = useState<ModuleContent>(draft?.content ?? { scenes: [], quiz: { questions: [] } });
  const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false); const [note, setNote] = useState('');
  const [cats, setCats] = useState<string[]>(mapped);
  const locked = draft?.is_locked ?? false;
  const inReview = m.status === 'in_review';
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  const issues = useMemo(() => {
    const out: string[] = [];
    if (content.scorm) return out;
    if (!content.scenes.length) out.push('Add at least one scene');
    if (!content.quiz.questions.length) out.push('Every module ends with a quiz: add questions (CT-3)');
    content.quiz.questions.forEach((q, i) => {
      if (!q.prompt?.trim()) out.push(`Question ${i + 1} has no prompt`);
      const c = q.correct as unknown;
      if (c == null || (Array.isArray(c) && !c.length) || (typeof c === 'object' && !Array.isArray(c) && !Object.keys(c as object).length)) out.push(`Question ${i + 1} has no correct answer`);
    });
    return out;
  }, [content]);

  const update = (c: ModuleContent) => { setContent(c); setDirty(true); };

  async function save(): Promise<boolean> {
    setBusy(true);
    try {
      // module metadata
      const { error: me1 } = await sb.from('modules').update({ title: m.title, description: m.description, topic: m.topic, tags: m.tags, brand_tags: m.brand_tags, target_role_keys: m.target_role_keys,
        duration_min: m.duration_min, pass_mark: m.pass_mark, max_attempts: m.max_attempts, publish_at: m.publish_at || null, expire_at: m.expire_at || null, gamification_template_id: m.gamification_template_id || null,
        module_type: m.module_type, rec_pinned: m.rec_pinned, rec_excluded: m.rec_excluded, gamification: m.gamification ?? {}, slug: m.slug }).eq('id', m.id);
      if (me1) throw me1;
      // content → new version when the draft is locked (submitted/published history is immutable)
      if (dirty) {
        if (locked) {
          const next = Math.max(...versions.map((v) => v.version_no)) + 1;
          const { data: v, error } = await sb.from('module_versions').insert({ org_id: me.orgId, module_id: m.id, version_no: next, content, change_note: note || `Edits after v${draft.version_no}`, created_by: me.id }).select('id').single();
          if (error) throw error;
          const { error: e2 } = await sb.from('modules').update({ draft_version_id: v.id, ...(m.status === 'published' ? {} : { status: 'draft' }) }).eq('id', m.id);
          if (e2) throw e2;
        } else {
          const { error } = await sb.from('module_versions').update({ content, change_note: note || draft.change_note }).eq('id', draft.id);
          if (error) throw error;
        }
      }
      // catalogue mapping
      const add = cats.filter((c) => !mapped.includes(c)); const rem = mapped.filter((c) => !cats.includes(c));
      if (rem.length) { const { error } = await sb.from('catalogue_modules').delete().eq('module_id', m.id).in('catalogue_id', rem); if (error) throw error; }
      if (add.length) { const { error } = await sb.from('catalogue_modules').insert(add.map((c) => ({ catalogue_id: c, module_id: m.id, position: 999 }))); if (error) throw error; }
      setDirty(false); setNote(''); toast.success('Saved'); router.refresh(); return true;
    } catch (e) { toast.error((e as { message: string }).message); return false; } finally { setBusy(false); }
  }
  async function restore(v: Version) {
    if (!(await confirm(`Restore version ${v.version_no} as a new draft? Current history is kept.`))) return;
    update(v.content); setNote(`Restored from v${v.version_no}`); toast.info('Loaded. Save to create a new version.');
  }
  async function archive() {
    const { count } = await sb.from('catalogue_modules').select('*', { count: 'exact', head: true }).eq('module_id', m.id);
    if (!(await confirm(`Archive this module? It is used in ${count ?? 0} catalogue(s) and will disappear for learners (CT-12). Results are kept.`, true))) return;
    const { error } = await sb.from('modules').update({ status: m.status === 'archived' ? 'draft' : 'archived' }).eq('id', m.id);
    if (error) toast.error(error.message); else router.refresh();
  }
  async function discard() {
    if (!(await confirm('Discard this draft? The course and its versions are deleted for good. This cannot be undone.', true))) return;
    try {
      const r = await fetch('/api/ai/discard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ moduleId: m.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast.error(j.error ?? 'The draft could not be discarded.');
      toast.success('Draft discarded');
      router.push('/studio/ai');
    } catch (e) { toast.error((e as Error).message || 'Could not reach the server. Check your connection and try again.'); }
  }
  const moreItems: MenuItem[] = [
    { key: 'preview', label: 'Preview as learner', icon: <Eye className="h-4 w-4" />, href: `/learn/courses/${m.slug ?? m.id}?preview=1`, newTab: true },
    { key: 'scorm12', label: 'Download SCORM 1.2', icon: <Download className="h-4 w-4" />, href: `/api/scorm/${m.id}?standard=1.2` },
    { key: 'scorm2004', label: 'Download SCORM 2004', icon: <Download className="h-4 w-4" />, href: `/api/scorm/${m.id}?standard=2004` },
    ...(hasExplainer ? [{ key: 'ex12', label: 'Quick overview SCORM 1.2', icon: <Download className="h-4 w-4" />, href: `/api/scorm/explainer/${m.id}?standard=1.2` }, { key: 'ex2004', label: 'Quick overview SCORM 2004', icon: <Download className="h-4 w-4" />, href: `/api/scorm/explainer/${m.id}?standard=2004` }] : []),
    ...(me.canDiscard ? [{ key: 'discard', label: 'Discard draft…', icon: <Trash2 className="h-4 w-4" />, danger: true, dividerBefore: true, onClick: discard }] : []),
    ...(me.canArchive ? [{ key: 'archive', label: m.status === 'archived' ? 'Restore from archive' : 'Archive…', icon: m.status === 'archived' ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />, danger: m.status !== 'archived', dividerBefore: true, onClick: archive }] : []),
  ];
  const set = (k: string, v: unknown) => { setM((x: Record<string, unknown>) => ({ ...x, [k]: v })); setDirty(true); };

  return (
    <div className="pb-16 md:pb-0">
      {node}
      <Link href="/studio" className="text-sm text-muted">← Studio</Link>
      <div className="mt-1 mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 flex-1 basis-[320px]">
          <h1 className="text-xl md:text-2xl font-light min-w-0 line-clamp-2 break-words" title={m.title}>{m.title}</h1>
          <div className="flex items-center gap-1.5 shrink-0">
            <StatusPill status={m.status} />
            <span className="chip bg-ink/5 text-muted" title={locked ? `Locked. Saving creates v${Math.max(...versions.map((v) => v.version_no)) + 1}` : `Editing version ${draft.version_no}`}>v{draft.version_no}{locked ? ' · locked' : ''}</span>
            {m.source === 'ai' && <span className="chip bg-accent/10 text-accent"><Sparkles className="h-3 w-3" />AI-generated</span>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button className="btn-outline hidden md:inline-flex" onClick={save} disabled={busy || inReview}>{busy ? <Spinner /> : <Save className="h-4 w-4" />}Save{dirty ? '*' : ''}</button>
          <ReviewPanel compact entityType="module" entityId={m.id} status={m.status} validate={() => issues} beforeSubmit={async () => (dirty ? save() : true)} />
          <Menu items={moreItems} label="More actions" className="!h-10 !px-3" />
        </div>
      </div>
      {inReview && <div className="card p-4 mb-4 border-warning/40 bg-warning/5"><p className="text-sm">This version is in review and locked while reviewers work on it. Withdraw it to make changes.</p></div>}
      {issues.length > 0 && <div className="card p-3 mb-4 text-sm text-warning border-warning/30">{issues.length} item{issues.length > 1 ? 's' : ''} to fix before submitting: {issues.slice(0, 3).join(' · ')}</div>}
      <Tabs tabs={[{ id: 'content', label: `Scenes (${content.scenes.length})` }, { id: 'quiz', label: `Quiz (${content.quiz.questions.length})` }, ...(content.scorm ? [] : [{ id: 'overview' as const, label: 'Quick overview' }]), { id: 'settings', label: 'Settings' }, { id: 'gamification', label: 'Gamification' }, { id: 'versions', label: `Versions (${versions.length})` }]} value={tab} onChange={setTab} variant="segmented" className="mb-5" />
      {tab === 'content' && aiReport?.instructionReport && <InstructionReportCard report={aiReport.instructionReport} />}
      {tab === 'content' && aiReport?.report && aiReport.report.findings.length > 0 && <GuardrailPanel jobId={aiReport.jobId} report={aiReport.report} />}
      <fieldset disabled={inReview} className="contents">
        {tab === 'content' && (content.scorm ? <ScormTab content={content} onChange={update} moduleId={m.id} /> : <SceneEditor content={content} onChange={update} sources={content.sources} />)}
        {tab === 'overview' && <OverviewTab moduleId={m.id} overview={overview ?? null} dirty={dirty} locked={inReview} />}
        {tab === 'quiz' && <QuizEditor content={content} onChange={update} />}
        {tab === 'gamification' && <GamificationTab module={m} set={set} templates={templates} badges={badges} quiz={content.quiz} onQuiz={(q) => update({ ...content, quiz: q })} />}
        {tab === 'settings' && (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="card p-5 space-y-4">
              <Field label="Title"><input className="input" value={m.title} onChange={(e) => set('title', e.target.value)} /></Field>
              <Field label="Web address" hint={`${process.env.NEXT_PUBLIC_SITE_URL ?? ''}/learn/courses/${m.slug ?? ''}`}><input className="input" value={m.slug ?? ''} onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'))} /></Field>
              <Field label="Description"><textarea className="input" rows={3} value={m.description} onChange={(e) => set('description', e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Topic"><input className="input" value={m.topic ?? ''} onChange={(e) => set('topic', e.target.value)} /></Field>
                <Field label="Type"><Select className="input" value={m.module_type} onChange={(e) => set('module_type', e.target.value)}>{['lesson', 'scenario', 'case_study', 'quiz_only', 'ai_generated', 'live'].map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}</Select></Field>
                <Field label="Duration (min)"><input type="number" min={1} className="input" value={m.duration_min} onChange={(e) => set('duration_min', +e.target.value)} /></Field>
                <Field label="Language"><input className="input" value={m.language} disabled /></Field>
              </div>
              <Field label="Tags (comma separated)"><input className="input" value={(m.tags ?? []).join(', ')} onChange={(e) => set('tags', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} /></Field>
              <Field label="Brand tags"><div className="flex flex-wrap gap-2">{['Range Rover', 'Defender', 'Discovery', 'Jaguar'].map((b) => <label key={b} className="chip border border-line cursor-pointer"><input type="checkbox" checked={(m.brand_tags ?? []).includes(b)} onChange={(e) => set('brand_tags', e.target.checked ? [...m.brand_tags, b] : m.brand_tags.filter((x: string) => x !== b))} />{b}</label>)}</div></Field>
              <Field label="Target roles"><div className="flex flex-wrap gap-2">{roles.map((r) => <label key={r.key} className="chip border border-line cursor-pointer"><input type="checkbox" checked={(m.target_role_keys ?? []).includes(r.key)} onChange={(e) => set('target_role_keys', e.target.checked ? [...m.target_role_keys, r.key] : m.target_role_keys.filter((x: string) => x !== r.key))} />{r.name}</label>)}</div></Field>
            </div>
            <div className="space-y-6">
              <div className="card p-5 space-y-4">
                <p className="eyebrow">Assessment</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Pass mark %"><input type="number" min={0} max={100} className="input" value={m.pass_mark} onChange={(e) => set('pass_mark', +e.target.value)} /></Field>
                  <Field label="Attempts (0 = unlimited)"><input type="number" min={0} max={50} className="input" value={m.max_attempts} onChange={(e) => set('max_attempts', +e.target.value)} /></Field>
                </div>
              </div>
              <div className="card p-5 space-y-4">
                <p className="eyebrow">Scheduling & recommendations</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Publish from"><input type="datetime-local" className="input" value={m.publish_at?.slice(0, 16) ?? ''} onChange={(e) => set('publish_at', e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>
                  <Field label="Expire at"><input type="datetime-local" className="input" value={m.expire_at?.slice(0, 16) ?? ''} onChange={(e) => set('expire_at', e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={m.rec_pinned} onChange={(e) => set('rec_pinned', e.target.checked)} />Feature in recommendations</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={m.rec_excluded} onChange={(e) => set('rec_excluded', e.target.checked)} />Exclude from recommendations</label>
              </div>
              <div className="card p-5"><p className="eyebrow mb-2">Catalogues (one module, many catalogues)</p>
                <div className="grid sm:grid-cols-2 gap-1">{catalogues.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm py-1"><input type="checkbox" checked={cats.includes(c.id)} onChange={(e) => { setCats(e.target.checked ? [...cats, c.id] : cats.filter((x) => x !== c.id)); setDirty(true); }} />{c.code} {c.title}</label>)}</div></div>
            </div>
          </div>
        )}
      </fieldset>
      {tab === 'versions' && (
        <div className="card divide-y divide-line">
          {versions.map((v) => (
            <div key={v.id} className="p-4 flex items-center gap-4">
              <History className="h-5 w-5 text-muted" />
              <div className="flex-1"><p className="font-medium">Version {v.version_no}{v.id === m.published_version_id && <span className="chip bg-success/10 text-success ml-2">Published</span>}{v.id === m.draft_version_id && <span className="chip bg-ink/10 ml-2">Draft</span>}{v.is_locked && <span className="chip bg-ink/5 ml-2">Locked</span>}</p>
                <p className="text-xs text-muted">{v.change_note || '—'} · {v.content.scenes?.length ?? 0} scenes · {v.content.quiz?.questions?.length ?? 0} questions · {fmtDateTime(v.created_at)}</p></div>
              <a className="btn-ghost btn-sm" href={`/api/scorm/${m.id}?standard=2004&version=${v.id}`}><Download className="h-3.5 w-3.5" />SCORM</a>
              <button className="btn-outline btn-sm" disabled={inReview} onClick={() => restore(v)}>Restore</button>
            </div>
          ))}
          <div className="p-4"><Field label="Change note for the next save"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed and why" /></Field></div>
        </div>
      )}
      <div className="md:hidden fixed inset-x-0 z-30 px-4 py-2 bg-card border-t border-line flex gap-2" style={{ bottom: 'calc(3.5rem + env(safe-area-inset-bottom))' }}>
        <button className="btn-primary flex-1" onClick={save} disabled={busy || inReview}>{busy ? <Spinner /> : <Save className="h-4 w-4" />}Save{dirty ? '*' : ''}</button>
        <Link href={`/learn/courses/${m.slug ?? m.id}?preview=1`} target="_blank" className="btn-outline flex-1"><Eye className="h-4 w-4" />Preview</Link>
      </div>
    </div>
  );
}
