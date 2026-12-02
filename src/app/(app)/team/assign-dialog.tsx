'use client';
import { useState } from 'react';
import { Field, Modal, Spinner, Switch, toast, Select } from '@/components/ui';
import { assignDialogState, type AssignTarget } from '@/lib/assignments';

type Items = { module: { id: string; title: string }[]; catalogue: { id: string; title: string }[]; path: { id: string; title: string }[] };
type Props = { open: boolean; onClose: () => void; people: { user_id: string; full_name: string }[]; units: { id: string; name: string; depth: number }[]; items: Items; me: { id: string; orgId: string }; onDone: () => void };

/** Mounted only while open, so every open starts from a clean state (no stale selection, item or unit). */
export function AssignDialog(props: Props) { return props.open ? <AssignForm {...props} /> : null; }

function AssignForm({ onClose, people, units, items, onDone }: Props) {
  const [type, setType] = useState<'module' | 'catalogue' | 'path'>('module'); const [item, setItem] = useState('');
  // Never default to "Whole unit": the safe default is the people the manager actually ticked.
  const [target, setTarget] = useState<AssignTarget>('selected'); const [unit, setUnit] = useState('');
  const [due, setDue] = useState(''); const [mandatory, setMandatory] = useState(false); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const st = assignDialogState({ item, target, selectedCount: people.length, unit });
  async function submit() {
    if (!st.canSubmit || busy) return; setBusy(true);
    const res = await fetch('/api/team/assign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      item_type: type, item_id: item, is_mandatory: mandatory, due_date: due || null, reason: reason || null,
      target: target === 'unit' ? { type: 'unit', unit_id: unit } : { type: 'users', user_ids: people.map((p) => p.user_id) } }) });
    const j = await res.json().catch(() => ({})); setBusy(false);
    if (!res.ok) return toast.error(j.error ?? 'Could not assign. Please try again.');
    toast.success('Assigned. Learners have been notified.'); onClose(); onDone();
  }
  return (
    <Modal open onClose={onClose} title="Assign learning"
      footer={<>
        {st.helper && <p className="text-xs text-muted mr-auto self-center" role="status">{st.helper}</p>}
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy || !st.canSubmit} aria-disabled={busy || !st.canSubmit} onClick={submit}>{busy && <Spinner />}Assign</button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">{(['module', 'catalogue', 'path'] as const).map((t) => <button key={t} type="button" aria-pressed={type === t} className={type === t ? 'btn-primary btn-sm' : 'btn-outline btn-sm'} onClick={() => { setType(t); setItem(''); }}>{t === 'path' ? 'Learning path' : t[0]!.toUpperCase() + t.slice(1)}</button>)}</div>
        <Field label="What"><Select value={item} onChange={(e) => setItem(e.target.value)}><option value="">Choose…</option>{items[type].map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</Select></Field>
        <div>
          <span className="label">Who</span>
          <div className="flex gap-2 mb-2"><button type="button" aria-pressed={target === 'selected'} className={target === 'selected' ? 'btn-primary btn-sm' : 'btn-outline btn-sm'} onClick={() => setTarget('selected')}>Selected people ({people.length})</button><button type="button" aria-pressed={target === 'unit'} className={target === 'unit' ? 'btn-primary btn-sm' : 'btn-outline btn-sm'} onClick={() => setTarget('unit')}>Whole unit</button></div>
          {target === 'unit' ? <Select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unit"><option value="">Choose a unit…</option>{units.map((u) => <option key={u.id} value={u.id}>{'— '.repeat(u.depth)}{u.name}</option>)}</Select>
            : <p className="text-sm text-muted">{people.map((p) => p.full_name).join(', ') || 'Select people in the table first.'}</p>}
          {target === 'unit' && unit && <p className="text-xs text-muted mt-1">Everyone in this unit and below will be assigned.</p>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Field label="Due date"><input type="date" className="input" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} /></Field>
          <div className="sm:pt-6"><Switch checked={mandatory} onChange={setMandatory} label="Mandatory (reminders & escalation)" /></div></div>
        <Field label="Message to learners (optional)"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Ahead of the new model launch" /></Field>
      </div>
    </Modal>
  );
}
