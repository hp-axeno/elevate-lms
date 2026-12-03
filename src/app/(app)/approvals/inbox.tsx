'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Eye, MessageSquareWarning, XCircle } from 'lucide-react';
import { Field, Modal, Spinner, StatusPill, Tabs, toast } from '@/components/ui';
import { fmtDateTime, relTime } from '@/lib/utils';
import { entityEditUrl, entityLabel, entityPreviewUrl } from '@/lib/workflow/entities';
import { myOpenTasks } from '@/lib/workflow/inbox';

type Inst = { id: string; entity_type: string; entity_id: string; entity_label: string; started_by: string; started_at: string; status: string; context?: { source?: string } };
type Task = { id: string; title: string; status: string; node_id: string; assignee_type: string; assignee_role_key: string | null; assignee_user_id: string | null; due_at: string | null; created_at: string; comment: string | null; decided_at: string | null; workflow_instances: Inst };

export function Inbox({ tasks, instances, people, me, myRoles }: { tasks: Task[]; instances: Inst[]; people: Record<string, string>; me: string; myRoles: string[] }) {
  const router = useRouter();
  const [decidedHere, setDecidedHere] = useState<ReadonlySet<string>>(new Set());   // tasks decided in this page: hidden at once, before the refreshed list arrives
  const mine = myOpenTasks(tasks, me, myRoles, decidedHere);
  const focus = useSearchParams().get('instance');
  const [tab, setTab] = useState<'inbox' | 'done' | 'all'>(focus && !mine.some((t) => t.workflow_instances.id === focus) ? 'all' : 'inbox');
  const [sel, setSel] = useState<Task | null>(null); const [decision, setDecision] = useState<'approved' | 'rejected' | 'changes'>('approved'); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false);
  async function decide() {
    if (!sel) return; setBusy(true);
    try {
      const r = await fetch('/api/workflow/decide', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ taskId: sel.id, decision, comment }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast.error(j.error ?? 'Could not save your decision. Please try again.');
      toast.success(decision === 'approved' ? 'Approved' : 'Sent back to the author'); setDecidedHere((p) => new Set(p).add(sel.id)); setSel(null); setComment(''); router.refresh();
    } catch { toast.error('Could not reach the server. Check your connection and try again.'); }   // a dropped connection must not leave the button stuck
    finally { setBusy(false); }
  }
  const link = (i: Inst) => entityEditUrl(i.entity_type, i.entity_id) ?? '/approvals';

  return (
    <div className="space-y-4">
      <Tabs tabs={[{ id: 'inbox', label: `My inbox (${mine.length})` }, { id: 'done', label: 'Decided' }, { id: 'all', label: 'All workflows' }]} value={tab} onChange={setTab} />
      {tab === 'inbox' && (
        <div className="card divide-y divide-line">
          {mine.length === 0 && <p className="p-8 text-center text-sm text-muted">Nothing waiting for you.</p>}
          {mine.map((t) => {
            const self = t.workflow_instances.started_by === me;
            return (
              <div key={t.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex-1"><p className="font-medium"><span className="chip bg-ink/5 mr-2 text-[11px]">{entityLabel(t.workflow_instances.entity_type)}</span>{t.title}</p>
                  <p className="text-xs text-muted">Submitted by {people[t.workflow_instances.started_by] ?? 'author'} · {relTime(t.workflow_instances.started_at)}{t.due_at ? ` · due ${fmtDateTime(t.due_at)}` : ''}{t.workflow_instances.context?.source === 'ai' && ' · AI-generated: check facts against the linked sources'}</p></div>
                <div className="flex gap-2">
                  {entityPreviewUrl(t.workflow_instances.entity_type, t.workflow_instances.entity_id) && <Link href={entityPreviewUrl(t.workflow_instances.entity_type, t.workflow_instances.entity_id)!} target="_blank" className="btn-outline btn-sm"><Eye className="h-3.5 w-3.5" />Preview</Link>}
                  <Link href={link(t.workflow_instances)} className="btn-outline btn-sm">Open</Link>
                  {self ? <span className="chip bg-ink/10" title="Segregation of duties">Your own submission</span> : <button className="btn-primary btn-sm" onClick={() => { setSel(t); setDecision('approved'); }}>Review</button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {tab === 'done' && (
        <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Step</th><th>Decision</th><th>Comment</th><th>When</th></tr></thead>
          <tbody>{tasks.filter((t) => t.decided_at).map((t) => <tr key={t.id}><td>{t.title}</td><td><StatusPill status={t.status} /></td><td className="text-sm text-muted">{t.comment ?? '—'}</td><td className="text-xs">{fmtDateTime(t.decided_at)}</td></tr>)}</tbody></table></div>
      )}
      {tab === 'all' && (
        <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>Item</th><th>Type</th><th>Submitted by</th><th>Status</th><th>Started</th></tr></thead>
          <tbody>{instances.map((i) => <tr key={i.id} className={focus === i.id ? 'bg-accent/5' : undefined}><td><Link className="hover:underline" href={link(i)}>{i.entity_label}</Link></td><td>{entityLabel(i.entity_type)}</td><td>{people[i.started_by] ?? '—'}</td><td><StatusPill status={i.status} /></td><td className="text-xs">{fmtDateTime(i.started_at)}</td></tr>)}</tbody></table></div>
      )}
      <Modal open={!!sel} onClose={() => setSel(null)} title="Decision" footer={<><button className="btn-outline" onClick={() => setSel(null)}>Cancel</button><button className={decision === 'approved' ? 'btn-primary' : 'btn-danger'} disabled={busy || (decision !== 'approved' && !comment.trim())} onClick={decide}>{busy && <Spinner />}Confirm</button></>}>
        <p className="font-medium mb-4">{sel?.title}</p>
        <div className="grid grid-cols-3 gap-2 mb-4">
          <button className={decision === 'approved' ? 'btn-primary' : 'btn-outline'} onClick={() => setDecision('approved')}><CheckCircle2 className="h-4 w-4" />Approve</button>
          <button className={decision === 'changes' ? 'btn-primary' : 'btn-outline'} onClick={() => setDecision('changes')}><MessageSquareWarning className="h-4 w-4" />Changes</button>
          <button className={decision === 'rejected' ? 'btn-danger' : 'btn-outline'} onClick={() => setDecision('rejected')}><XCircle className="h-4 w-4" />Reject</button>
        </div>
        <Field label={decision === 'approved' ? 'Comment (optional)' : 'What needs to change? (required)'}><textarea className="input" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}
