'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Clock, GitBranch, History, Send, Undo2, UserCheck } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { entityLabel } from '@/lib/workflow/entities';
import type { WfGraph } from '@/lib/workflow/types';
import { Field, Modal, Spinner, StatusPill, toast, useConfirm } from './ui';
import { fmtDateTime, relTime } from '@/lib/utils';
import { Select } from '@/components/ui';

type Def = { id: string; name: string; description: string; entity_type: string; is_default: boolean; graph: WfGraph };
type Inst = { id: string; status: string; started_at: string; ended_at: string | null; active_nodes: string[]; graph: WfGraph; started_by: string;
  workflow_events: { event: string; node_id: string | null; created_at: string; detail: { label?: string; comment?: string; definition?: string } | null }[] };

/** Steps a reviewer will see, in order, for the workflow picker. */
function stepsOf(g: WfGraph) {
  return g.nodes.filter((n) => n.type === 'approval').map((n) => ({ label: n.data.label || 'Approval', who: n.data.assignee?.type === 'role' ? n.data.assignee.role_key.replace(/_/g, ' ') : n.data.assignee?.type === 'users' ? `${n.data.assignee.user_ids.length} named reviewer(s)` : 'submitter’s manager' }));
}

/**
 * Submit any item (course, catalogue, path, template…) for review with a choice of workflow,
 * follow its progress, withdraw it, and see the full review history.
 */
export function ReviewPanel({ entityType, entityId, status, beforeSubmit, validate, compact, onChange }: {
  entityType: string; entityId: string; status: string;
  /** Save pending edits first; return false to stop. */
  beforeSubmit?: () => Promise<boolean>;
  /** Blocking issues that must be fixed before submitting. */
  validate?: () => string[];
  compact?: boolean; onChange?: () => void;
}) {
  const router = useRouter(); const sb = supabaseBrowser(); const { confirm, node } = useConfirm();
  const [defs, setDefs] = useState<Def[]>([]); const [inst, setInst] = useState<Inst[]>([]);
  const [open, setOpen] = useState(false); const [hist, setHist] = useState(false); const [pick, setPick] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [{ data: d }, { data: i }] = await Promise.all([
      sb.from('workflow_definitions').select('id,name,description,entity_type,is_default,graph').eq('is_active', true).in('entity_type', [entityType, 'any']).order('is_default', { ascending: false }).order('name'),
      sb.from('workflow_instances').select('id,status,started_at,ended_at,active_nodes,graph,started_by,workflow_events(event,node_id,created_at,detail)').eq('entity_type', entityType).eq('entity_id', entityId).order('started_at', { ascending: false }).limit(10),
    ]);
    const list = ((d ?? []) as Def[]).sort((a, b) => Number(b.entity_type === entityType) - Number(a.entity_type === entityType) || Number(b.is_default) - Number(a.is_default));
    setDefs(list); setInst((i ?? []) as Inst[]); setPick((p) => p || list[0]?.id || '');
  }, [sb, entityType, entityId]);
  useEffect(() => { load(); }, [load, status]);
  const running = inst.find((i) => i.status === 'running');
  const chosen = defs.find((d) => d.id === pick);
  const steps = useMemo(() => (chosen ? stepsOf(chosen.graph) : [{ label: 'Approval', who: 'approver' }]), [chosen]);

  async function openSubmit() {
    const issues = validate?.() ?? [];
    if (issues.length) return toast.error(issues[0]!);
    if (beforeSubmit && !(await beforeSubmit())) return;
    setOpen(true);
  }
  async function submit() {
    setBusy(true);
    const r = await fetch('/api/workflow/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entityType, entityId, definitionId: pick || null, note: note || null }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) return toast.error(j.error);
    toast.success(`Sent for review${chosen ? ` · ${chosen.name}` : ''}`); setOpen(false); setNote(''); await load(); onChange?.(); router.refresh();
  }
  async function withdraw() {
    if (!running || !(await confirm('Withdraw this submission? It returns to draft and reviewers are released.'))) return;
    const r = await fetch('/api/workflow/cancel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ instanceId: running.id }) });
    if (!r.ok) return toast.error((await r.json()).error);
    toast.info('Withdrawn'); await load(); onChange?.(); router.refresh();
  }
  const currentStep = running ? running.active_nodes.map((n) => running.graph.nodes.find((x) => x.id === n)?.data.label).filter(Boolean).join(', ') : '';

  return (
    <>
      {node}
      <div className={compact ? 'flex items-center gap-2 flex-wrap' : 'card p-4 flex flex-col sm:flex-row sm:items-center gap-3'}>
        {!compact && <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap"><StatusPill status={status} />
            {running ? <span className="text-sm text-muted flex items-center gap-1"><Clock className="h-3.5 w-3.5" />In review{currentStep ? ` · ${currentStep}` : ''} · {relTime(running.started_at)}</span>
              : inst[0] ? <span className="text-sm text-muted">Last review: {inst[0].status} · {relTime(inst[0].ended_at ?? inst[0].started_at)}</span>
              : <span className="text-sm text-muted">Not yet reviewed</span>}</div>
        </div>}
        <div className="flex gap-2 flex-wrap">
          {inst.length > 0 && <button className="btn-ghost btn-sm" onClick={() => setHist(true)}><History className="h-3.5 w-3.5" />History ({inst.length})</button>}
          {running ? <button className="btn-outline btn-sm" onClick={withdraw}><Undo2 className="h-3.5 w-3.5" />Withdraw</button>
            : <button className={compact ? 'btn-primary' : 'btn-primary btn-sm'} onClick={openSubmit}><Send className="h-3.5 w-3.5" />{status === 'published' ? 'Submit changes for review' : 'Submit for review'}</button>}
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={`Send ${entityLabel(entityType).toLowerCase()} for review`}
        footer={<><button className="btn-outline" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit} disabled={busy}>{busy ? <Spinner /> : <Send className="h-4 w-4" />}Submit</button></>}>
        <div className="space-y-4">
          <Field label="Review workflow" hint={defs.length ? 'Admins design workflows in Admin › Workflows.' : 'No custom workflow is set up for this item type, so the standard single approval is used.'}>
            <Select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
              {defs.map((d) => <option key={d.id} value={d.id}>{d.name}{d.is_default && d.entity_type === entityType ? ' (default)' : ''}{d.entity_type === 'any' ? ' · any item' : ''}</option>)}
              {!defs.length && <option value="">Standard approval</option>}
            </Select>
          </Field>
          {chosen?.description && <p className="text-sm text-muted">{chosen.description}</p>}
          <div><p className="label flex items-center gap-1"><GitBranch className="h-3.5 w-3.5" />Review steps</p>
            <ol className="space-y-1.5">{steps.map((s, i) => <li key={i} className="flex items-center gap-2 text-sm"><span className="h-6 w-6 rounded-full bg-ink/10 flex items-center justify-center text-xs">{i + 1}</span><UserCheck className="h-4 w-4 text-muted" /><span className="font-medium">{s.label}</span><span className="text-muted capitalize">· {s.who}</span></li>)}
              <li className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4 ml-1" />Published when approved</li></ol></div>
          <Field label="Note for reviewers (optional)"><textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed, what to focus on" /></Field>
        </div>
      </Modal>

      <Modal open={hist} onClose={() => setHist(false)} title="Review history" size="lg">
        <div className="space-y-4">{inst.map((w) => (
          <div key={w.id} className="card p-4">
            <div className="flex items-center gap-2 mb-3"><StatusPill status={w.status} /><span className="text-sm text-muted">Started {fmtDateTime(w.started_at)}</span>
              <Link href={`/approvals?instance=${w.id}`} className="ml-auto text-xs text-accent">Open in approvals</Link></div>
            <ol className="relative border-l border-line ml-2 space-y-3">
              {[...w.workflow_events].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)).map((e, k) => (
                <li key={k} className="ml-4"><span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-accent" />
                  <p className="text-sm"><span className="font-medium capitalize">{e.event.replace('decision:', '').replace(/_/g, ' ')}</span>{e.detail?.label && ` · ${e.detail.label}`}{e.detail?.definition && ` · ${e.detail.definition}`}</p>
                  {e.detail?.comment && <p className="text-sm text-muted">“{e.detail.comment}”</p>}<p className="text-[11px] text-muted">{fmtDateTime(e.created_at)}</p></li>))}
            </ol>
          </div>))}</div>
      </Modal>
    </>
  );
}
