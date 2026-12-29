'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { Field, Modal, Select, Spinner, Switch, toast, useConfirm } from '@/components/ui';
import { BUILTIN_TEMPLATES, MAX_CUSTOM_TEMPLATES, MAX_PURPOSE, MAX_SLOTS, SLOT_LABEL, SLOT_TYPES, TEMPLATE_LIMITS, cleanTemplateInput, templateOutline, type Slot, type SlotType, type TemplateDefaults } from '@/lib/ai/templates';
import { COURSE_TYPES } from '@/lib/ai/course-types';
import { fmtDateTime } from '@/lib/utils';

export type SavedTemplate = { id: string; name: string; best_for: string; description: string; guidance: string; slots: Slot[]; defaults: TemplateDefaults; published: boolean; updated_at: string };
type Draft = { id: string | null; name: string; bestFor: string; description: string; guidance: string; slots: Slot[]; defaults: TemplateDefaults; published: boolean };
const BLANK_DEFAULTS: TemplateDefaults = { length: 'standard', questionCount: 10, courseType: 'general', interactive: true, caseStudy: false, buildOverview: true };
const blank = (): Draft => ({ id: null, name: '', bestFor: '', description: '', guidance: '', slots: [{ type: 'title', purpose: 'Open the course.', required: true, role: 'opening' }, { type: 'bullets', purpose: 'The key points.', required: true }], defaults: BLANK_DEFAULTS, published: false });

export function TemplatesAdmin({ saved, loadFailed }: { saved: SavedTemplate[]; loadFailed: boolean }) {
  const router = useRouter(); const { confirm, node: confirmNode } = useConfirm();
  const [draft, setDraft] = useState<Draft | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);

  const edit = (t: SavedTemplate) => { setError(null); setDraft({ id: t.id, name: t.name, bestFor: t.best_for, description: t.description, guidance: t.guidance, slots: t.slots.map((s) => ({ ...s })), defaults: { ...BLANK_DEFAULTS, ...t.defaults }, published: t.published }); };
  const copy = (name: string, bestFor: string, description: string, guidance: string, slots: Slot[] | null, defaults: TemplateDefaults) => {
    setError(null); setDraft({ id: null, name: `${name} (copy)`.slice(0, TEMPLATE_LIMITS.name), bestFor, description, guidance, slots: (slots ?? blank().slots).map((s) => ({ ...s })), defaults: { ...defaults }, published: false });
  };

  async function send(url: string, method: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      const j = await res.json().catch(() => ({} as { error?: string }));
      if (!res.ok) { const m = (j as { error?: string }).error || 'Something went wrong. Please try again.'; setError(m); toast.error(m); return false; }
      router.refresh(); return true;
    } catch { const m = 'Could not reach the server. Check your connection and try again.'; setError(m); toast.error(m); return false; }
    finally { setBusy(false); }
  }

  async function save() {
    if (!draft) return;
    const checked = cleanTemplateInput(draft);
    if (!checked.ok) { setError(checked.errors[0]!); return; }
    setError(null);
    if (await send(draft.id ? `/api/ai/templates/${draft.id}` : '/api/ai/templates', draft.id ? 'PUT' : 'POST', checked.value)) { toast.success(draft.published ? 'Template saved and published' : 'Template saved as a draft'); setDraft(null); }
  }
  async function toggle(t: SavedTemplate) { if (await send(`/api/ai/templates/${t.id}`, 'PUT', { published: !t.published })) toast.success(t.published ? 'Unpublished. Authors no longer see it.' : 'Published. Authors can pick it now.'); }
  async function remove(t: SavedTemplate) {
    if (!(await confirm(`Delete "${t.name}"? Courses already built from it do not change.`, true))) return;
    if (await send(`/api/ai/templates/${t.id}`, 'DELETE')) toast.success('Template deleted');
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {loadFailed && <p role="alert" className="flex items-start gap-2 rounded-brand border border-warning/50 px-4 py-3 text-sm text-warning"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />Your templates could not be read. If this keeps happening, ask your administrator to check that the latest database update has been applied.</p>}

      <section aria-labelledby="own">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="own" className="text-lg font-light caps">Your organisation&apos;s templates <span className="text-sm text-muted">({saved.length} of {MAX_CUSTOM_TEMPLATES})</span></h2>
          <button className="btn-primary" disabled={saved.length >= MAX_CUSTOM_TEMPLATES} onClick={() => { setError(null); setDraft(blank()); }}><Plus className="h-4 w-4" />New template</button>
        </div>
        {saved.length === 0 ? <p className="card p-5 text-sm text-muted">No templates of your own yet. Make a copy of a built-in layout below, or start a new one.</p> : (
          <ul className="space-y-2">
            {saved.map((t) => (
              <li key={t.id} className="card p-4 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{t.name} <span className={`chip border text-[11px] ml-1 ${t.published ? 'border-success text-success' : 'border-line text-muted'}`}>{t.published ? 'Published' : 'Draft'}</span></p>
                  <p className="text-xs text-muted">{t.slots.length} scenes · saved {fmtDateTime(t.updated_at)}</p>
                </div>
                <button className="btn-outline" disabled={busy} onClick={() => edit(t)}>Edit</button>
                <button className="btn-outline" disabled={busy} onClick={() => toggle(t)}>{t.published ? 'Unpublish' : 'Publish'}</button>
                <button className="btn-outline" disabled={busy} aria-label={`Delete ${t.name}`} onClick={() => remove(t)}><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="built">
        <h2 id="built" className="text-lg font-light caps mb-1">Built-in layouts</h2>
        <p className="text-sm text-muted mb-3">These are the same for every organisation and cannot be changed. Make a copy to adapt one.</p>
        <ul className="grid sm:grid-cols-2 gap-3">
          {BUILTIN_TEMPLATES.map((t) => (
            <li key={t.key} className="card p-4 flex flex-col gap-2">
              <p className="font-medium">{t.name} <span className="text-xs text-muted">· {t.slots ? `${t.slots.length} scenes` : 'flexible'}</span></p>
              <p className="text-sm text-muted flex-1">{t.description}</p>
              {t.slots ? <button className="btn-outline self-start" onClick={() => copy(t.name, t.bestFor, t.description, t.guidance, t.slots, t.defaults)}><Copy className="h-4 w-4" />Make a copy</button> : <p className="text-xs text-muted">Has no fixed scenes, so there is nothing to copy.</p>}
            </li>
          ))}
        </ul>
      </section>

      {draft && <Editor draft={draft} setDraft={setDraft} busy={busy} error={error} onSave={save} onClose={() => setDraft(null)} />}
      {confirmNode}
    </div>
  );
}

function Editor({ draft, setDraft, busy, error, onSave, onClose }: { draft: Draft; setDraft: (d: Draft) => void; busy: boolean; error: string | null; onSave: () => void; onClose: () => void }) {
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const setSlot = (i: number, p: Partial<Slot>) => set({ slots: draft.slots.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const move = (i: number, d: -1 | 1) => { const a = [...draft.slots]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j]!, a[i]!]; set({ slots: a }); };
  const outline = templateOutline({ key: 'x', name: draft.name, bestFor: '', description: '', guidance: '', slots: draft.slots, defaults: draft.defaults }, { questionCount: draft.defaults.questionCount, bonusXp: 0 });
  const dset = (p: Partial<TemplateDefaults>) => set({ defaults: { ...draft.defaults, ...p } });
  return (
    <Modal open onClose={onClose} size="xl" title={draft.id ? 'Edit template' : 'New template'}
      footer={<><button className="btn-outline" onClick={onClose} disabled={busy}>Cancel</button><button className="btn-primary" onClick={onSave} disabled={busy}>{busy && <Spinner />}Save{draft.published ? ' and publish' : ' as draft'}</button></>}>
      <div className="grid md:grid-cols-[1fr_16rem] gap-5">
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-brand border border-danger/50 px-3 py-2 text-sm text-danger">{error}</p>}
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Name" required><input className="input" maxLength={TEMPLATE_LIMITS.name} value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Best for" hint="A few words, shown on the card."><input className="input" maxLength={TEMPLATE_LIMITS.bestFor} value={draft.bestFor} onChange={(e) => set({ bestFor: e.target.value })} /></Field>
            <Field label="Description" className="sm:col-span-2" hint="What the learner gets, in one or two sentences."><textarea className="input" rows={2} maxLength={TEMPLATE_LIMITS.description} value={draft.description} onChange={(e) => set({ description: e.target.value })} /></Field>
            <Field label="Extra guidance for the AI" className="sm:col-span-2" hint="Optional. For example: keep each scene to one idea."><textarea className="input" rows={2} maxLength={TEMPLATE_LIMITS.guidance} value={draft.guidance} onChange={(e) => set({ guidance: e.target.value })} /></Field>
          </div>

          <fieldset>
            <legend className="label">Scenes, in order <span className="text-muted font-normal">({draft.slots.length} of {MAX_SLOTS})</span></legend>
            <ol className="space-y-2">
              {draft.slots.map((s, i) => (
                <li key={i} className="rounded-brand border border-line p-3 grid sm:grid-cols-[9rem_1fr_auto] gap-2 items-start">
                  <Select aria-label={`Scene ${i + 1} type`} className="input" value={s.type} onChange={(e) => setSlot(i, { type: e.target.value as SlotType })}>{SLOT_TYPES.map((t) => <option key={t} value={t}>{SLOT_LABEL[t]}</option>)}</Select>
                  <input className="input" aria-label={`Scene ${i + 1} purpose`} placeholder="What this scene should do" maxLength={MAX_PURPOSE} value={s.purpose} onChange={(e) => setSlot(i, { purpose: e.target.value })} />
                  <div className="flex items-center gap-1">
                    <button type="button" className="btn-outline px-2" aria-label={`Move scene ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" className="btn-outline px-2" aria-label={`Move scene ${i + 1} down`} disabled={i === draft.slots.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" className="btn-outline px-2" aria-label={`Remove scene ${i + 1}`} disabled={draft.slots.length <= 2} onClick={() => set({ slots: draft.slots.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="sm:col-span-3"><Switch checked={s.required} onChange={(v) => setSlot(i, { required: v })} label={s.required ? 'Required: the report flags it if it is not built' : 'Optional: left out if the document has nothing real for it'} /></div>
                </li>
              ))}
            </ol>
            <button type="button" className="btn-outline mt-2" disabled={draft.slots.length >= MAX_SLOTS} onClick={() => set({ slots: [...draft.slots, { type: 'text', purpose: '', required: true }] })}><Plus className="h-4 w-4" />Add a scene</button>
          </fieldset>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Course type"><Select className="input" value={draft.defaults.courseType} onChange={(e) => dset({ courseType: e.target.value })}>{COURSE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</Select></Field>
            <Field label="Length"><Select className="input" value={draft.defaults.length} onChange={(e) => dset({ length: e.target.value as TemplateDefaults['length'] })}><option value="short">Short</option><option value="standard">Standard</option><option value="long">Long</option></Select></Field>
            <Field label="Quiz questions" hint="3 to 30."><input className="input" type="number" min={3} max={30} value={draft.defaults.questionCount} onChange={(e) => dset({ questionCount: Number(e.target.value) })} /></Field>
            <div className="space-y-2 pt-6"><Switch checked={draft.defaults.buildOverview} onChange={(v) => dset({ buildOverview: v })} label="Build a Quick overview" /><Switch checked={draft.defaults.interactive} onChange={(v) => dset({ interactive: v })} label="Interactive scenes" /></div>
          </div>
          <Switch checked={draft.published} onChange={(v) => set({ published: v })} label={draft.published ? 'Published: authors can pick it' : 'Draft: only admins see it'} />
        </div>

        <aside aria-label="Preview" className="rounded-brand bg-surface p-3 text-sm h-fit">
          <p className="eyebrow mb-2">What authors will see</p>
          <ol className="space-y-1">{outline.items.map((it, i) => <li key={i} className="text-xs">{it.label}</li>)}</ol>
          <p className="text-xs text-muted mt-2">About {outline.minutes} min</p>
        </aside>
      </div>
    </Modal>
  );
}
