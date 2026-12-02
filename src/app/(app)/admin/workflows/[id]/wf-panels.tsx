'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Eye, GitCompare, History, Info, Play, RotateCcw, Search, Trash2, X } from 'lucide-react';
import type { Edge, Node } from '@xyflow/react';
import { Field, Modal, Select, Spinner, Switch } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { NodeData, NodeType, WfGraph } from '@/lib/workflow/types';
import { SCENARIOS, SUBMITTED_ITEMS, describeFlow, diffGraphs, runScenario, summarize, whoApproves, type LintIssue, type Names, type ScenarioId, type SimStep } from '@/lib/workflow/graph-utils';
import { WORKFLOW_TEMPLATES } from '@/lib/workflow/defaults';
import { META, PALETTE_GROUPS, TONE, toneOfHandle } from './wf-nodes';

export const CONDITION_FIELDS = [
  { key: 'source', label: 'Source (ai / manual / scorm_import)' }, { key: 'module_type', label: 'Course type' }, { key: 'duration_min', label: 'Duration (min)' },
  { key: 'topic', label: 'Topic' }, { key: 'tags', label: 'Tags' }, { key: 'brand_tags', label: 'Brand tags' }, { key: 'pass_mark', label: 'Pass mark' },
  { key: 'channel', label: 'Notification channel' }, { key: 'kind', label: 'Kind / event' }, { key: 'page_size', label: 'Certificate page size' },
  { key: 'code', label: 'Code' }, { key: 'status', label: 'Current status' }, { key: 'submit_note', label: 'Submitter note' },
];

// ---------------------------------------------------------------- palette
export function Palette({ open, onToggle, onAdd }: { open: boolean; onToggle: () => void; onAdd: (t: NodeType) => void }) {
  return (
    <aside className={cn('card overflow-y-auto shrink-0 transition-[width] duration-200', open ? 'w-[208px]' : 'w-12')} aria-label="Step palette">
      <div className="flex items-center justify-between p-2 border-b border-line">
        {open && <p className="eyebrow pl-1">Add a step</p>}
        <button className="btn-ghost btn-sm !px-1.5 ml-auto" onClick={onToggle} aria-label={open ? 'Collapse palette' : 'Expand palette'} aria-expanded={open}>{open ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</button>
      </div>
      <div className="p-2 space-y-3">
        {PALETTE_GROUPS.map((g) => (
          <div key={g.name}>
            {open && <p className="text-[11px] font-medium uppercase tracking-wider text-muted px-1 mb-1">{g.name}</p>}
            <div className="space-y-1">
              {g.types.map((t) => { const m = META[t]; const I = m.icon; return (
                <button key={t} type="button" draggable onDragStart={(e) => { e.dataTransfer.setData('application/wf', t); e.dataTransfer.effectAllowed = 'move'; }} onClick={() => onAdd(t)}
                  title={`${m.label}: ${m.text} Click to add, or drag onto the canvas.`} aria-label={`Add ${m.label}. ${m.text}`}
                  className={cn('w-full flex items-center gap-2 rounded-brand border border-line bg-surface text-sm hover:shadow-card hover:border-ink/30 cursor-grab active:cursor-grabbing text-left', open ? 'px-2.5 py-2' : 'justify-center py-2')} style={{ borderLeft: `4px solid ${m.color}` }}>
                  <I className="h-4 w-4 shrink-0" style={{ color: m.color }} aria-hidden />{open && <span className="truncate">{m.label.replace(' (wait for all)', '')}</span>}
                </button>); })}
            </div>
          </div>))}
        {open && <p className="text-[11px] text-muted px-1">Click to add, drag onto the canvas, or press <kbd className="border border-line rounded px-1">/</kbd> to search.</p>}
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------- quick add, shortcuts, templates
export function QuickAdd({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (t: NodeType) => void }) {
  const [q, setQ] = useState(''); useEffect(() => { if (open) setQ(''); }, [open]);
  const items = (Object.keys(META) as NodeType[]).filter((t) => t !== 'start' && `${META[t].label} ${META[t].text}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal open={open} onClose={onClose} title="Add a step" size="sm">
      <div className="space-y-2">
        <div className="relative"><Search className="h-4 w-4 absolute left-3 top-3 text-muted" aria-hidden /><input data-autofocus className="input pl-9" placeholder="Search steps…" aria-label="Search steps" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && items[0]) { onAdd(items[0]); onClose(); } }} /></div>
        <ul className="divide-y divide-line border border-line rounded-brand">{items.map((t) => { const m = META[t]; const I = m.icon; return (
          <li key={t}><button className="w-full flex items-start gap-3 p-3 text-left hover:bg-ink/5" onClick={() => { onAdd(t); onClose(); }}><I className="h-5 w-5 mt-0.5 shrink-0" style={{ color: m.color }} aria-hidden /><span><span className="block text-sm font-medium">{m.label}</span><span className="block text-xs text-muted">{m.text}</span></span></button></li>); })}
          {!items.length && <li className="p-3 text-sm text-muted">No step matches “{q}”.</li>}</ul>
      </div>
    </Modal>
  );
}
const KEYS: [string, string][] = [['Ctrl/⌘ + Z', 'Undo'], ['Ctrl/⌘ + Shift + Z  or  Ctrl + Y', 'Redo'], ['Ctrl/⌘ + C / V', 'Copy and paste selected steps'], ['Ctrl/⌘ + D', 'Duplicate selected steps'], ['Ctrl/⌘ + S', 'Save as a new version'],
  ['/', 'Quick-add a step'], ['Shift + drag', 'Select several steps'], ['Tab, then Enter', 'Focus a step, then select it'], ['Arrow keys', 'Move the selected step (hold Shift for bigger steps)'], ['Delete / Backspace', 'Remove the selected step or connection'], ['?', 'Show this help'], ['Esc', 'Close a panel, or leave focus mode']];
export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Modal open={open} onClose={onClose} title="Keyboard shortcuts" size="sm"><dl className="divide-y divide-line text-sm">{KEYS.map(([k, d]) => <div key={k} className="flex justify-between gap-4 py-2"><dt><kbd className="border border-line rounded px-1.5 py-0.5 text-xs bg-surface-alt">{k}</kbd></dt><dd className="text-muted text-right">{d}</dd></div>)}</dl></Modal>;
}
export function TemplatePicker({ onPick, onDismiss }: { onPick: (g: WfGraph) => void; onDismiss: () => void }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center p-4 bg-bg/70 backdrop-blur-[2px]">
      <div className="card p-5 max-w-2xl w-full shadow-lift">
        <p className="font-medium text-lg">Start from a template</p><p className="text-sm text-muted mt-1">Pick a starting point. You can change everything afterwards.</p>
        <div className="grid sm:grid-cols-3 gap-3 mt-4">{WORKFLOW_TEMPLATES.map((t) => (
          <button key={t.id} className="text-left card p-3 hover:shadow-lift transition" onClick={() => onPick(structuredClone(t.graph))}><p className="font-medium text-sm">{t.label}</p><p className="text-xs text-muted mt-1">{t.text}</p></button>))}</div>
        <button className="btn-ghost btn-sm mt-3" onClick={onDismiss}>Start from a blank canvas</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- checks
export function ValidationPanel({ issues, onFocus }: { issues: LintIssue[]; onFocus: (id?: string) => void }) {
  const errors = issues.filter((i) => i.severity === 'error'); const warns = issues.filter((i) => i.severity === 'warning');
  if (!issues.length) return <p className="text-sm text-success flex items-center gap-2" role="status"><CheckCircle2 className="h-4 w-4" />All checks passed. This workflow is ready.</p>;
  const List = ({ list, tone }: { list: LintIssue[]; tone: 'error' | 'warning' }) => (
    <ul className="space-y-1.5">{list.map((i, k) => (
      <li key={k}><button className="w-full text-left flex gap-2 items-start rounded-brand border border-line p-2 text-sm hover:bg-ink/5 focus-visible:bg-ink/5" onClick={() => onFocus(i.nodeId)} disabled={!i.nodeId && false}>
        {tone === 'error' ? <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-danger" aria-hidden /> : <Info className="h-4 w-4 mt-0.5 shrink-0 text-warning" aria-hidden />}<span><span className="sr-only">{tone === 'error' ? 'Problem: ' : 'Suggestion: '}</span>{i.message}{i.nodeId && <span className="block text-xs text-muted mt-0.5">Click to show the step</span>}</span></button></li>))}</ul>);
  return <div className="space-y-4">
    {errors.length > 0 && <div><p className="label !text-danger">{errors.length} problem{errors.length > 1 ? 's' : ''} to fix</p><List list={errors} tone="error" /></div>}
    {warns.length > 0 && <div><p className="label !text-warning">{warns.length} suggestion{warns.length > 1 ? 's' : ''}</p><List list={warns} tone="warning" /></div>}</div>;
}

// ---------------------------------------------------------------- inspector
type Pick = { id: string; full_name: string };
function PeoplePicker({ ids, people, onChange }: { ids: string[]; people: Pick[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="space-y-2">
      <Select value="" onChange={(e) => { if (e.target.value && !ids.includes(e.target.value)) onChange([...ids, e.target.value]); }} aria-label="Add a person" searchable>
        <option value="">Add a person…</option>{people.filter((p) => !ids.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</Select>
      <ul className="flex flex-wrap gap-1.5">{ids.map((id) => <li key={id} className="chip border border-line bg-surface">{people.find((p) => p.id === id)?.full_name ?? 'Unknown'}<button type="button" className="ml-1 text-muted hover:text-ink" aria-label={`Remove ${people.find((p) => p.id === id)?.full_name ?? 'person'}`} onClick={() => onChange(ids.filter((x) => x !== id))}><X className="h-3 w-3" /></button></li>)}
        {!ids.length && <li className="text-xs text-muted">Nobody added yet.</li>}</ul>
    </div>
  );
}
function NodeForm({ type, d, roles, people, patch }: { type: NodeType; d: NodeData; roles: { key: string; name: string }[]; people: Pick[]; patch: (p: Partial<NodeData>) => void }) {
  const a = d.assignee ?? { type: 'role' as const, role_key: 'approver' };
  return (<>
    <Field label="Step name" hint="Shown on the canvas and in review history.">
      <input className="input" value={d.label ?? ''} onChange={(e) => patch({ label: e.target.value })} maxLength={80} />
    </Field>
    {type === 'approval' && <>
      <Field label="Who approves"><Select value={a.type} onChange={(e) => patch({ assignee: e.target.value === 'role' ? { type: 'role', role_key: roles[0]?.key ?? 'approver' } : e.target.value === 'users' ? { type: 'users', user_ids: [], mode: 'any' } : { type: 'submitter_manager' } })}>
        <option value="role">Anyone with a role</option><option value="users">Specific people</option><option value="submitter_manager">Submitter’s manager(s)</option></Select></Field>
      {a.type === 'role' && <Field label="Role"><Select value={a.role_key} searchable onChange={(e) => patch({ assignee: { type: 'role', role_key: e.target.value } })}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</Select></Field>}
      {a.type === 'users' && <><Field label="People" hint="Search by name."><span className="block"><PeoplePicker ids={a.user_ids} people={people} onChange={(user_ids) => patch({ assignee: { ...a, user_ids } })} /></span></Field>
        <Field label="Rule"><Select value={a.mode} onChange={(e) => patch({ assignee: { ...a, mode: e.target.value as 'any' | 'all' } })}><option value="any">Any one approves</option><option value="all">All must approve</option></Select></Field></>}
      <Field label="Due in (days)" hint="Target time for a decision. 0 means no due date."><input type="number" min={0} className="input" value={d.due_days ?? 0} onChange={(e) => patch({ due_days: Math.max(0, +e.target.value || 0) })} /></Field>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!d.allow_changes} onChange={(e) => patch({ allow_changes: e.target.checked })} /><span>Reviewer can ask for changes<span className="block text-xs text-muted">Add a Changes connection to send it back. Without one, it follows Rejected.</span></span></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!d.allow_self} onChange={(e) => patch({ allow_self: e.target.checked })} /><span>Submitter can approve their own item<span className="block text-xs text-muted">Usually off, so reviews stay independent.</span></span></label></>}
    {type === 'condition' && <>
      <Field label="Field to test"><Select value={d.field} searchable onChange={(e) => patch({ field: e.target.value })}>{CONDITION_FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</Select></Field>
      <Field label="Operator"><Select value={d.op} onChange={(e) => patch({ op: e.target.value as NodeData['op'] })}>{[['eq', 'equals'], ['neq', 'does not equal'], ['contains', 'contains'], ['in', 'is one of (comma list)'], ['gt', 'is greater than'], ['lt', 'is less than']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
      <Field label="Value" hint="Yes follows the Yes connection, otherwise No."><input className="input" value={d.value ?? ''} onChange={(e) => patch({ value: e.target.value })} /></Field></>}
    {type === 'notify' && <>
      <Field label="Send to"><Select value={d.to ?? 'submitter'} onChange={(e) => patch({ to: e.target.value as 'submitter' | 'role' })}><option value="submitter">The submitter</option><option value="role">Everyone with a role</option></Select></Field>
      {d.to === 'role' && <Field label="Role"><Select value={d.role_key ?? ''} searchable onChange={(e) => patch({ role_key: e.target.value })}><option value="">Choose a role…</option>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</Select></Field>}
      <Field label="Message" hint="Plain text sent with the notification."><textarea className="input" rows={3} value={d.message ?? ''} onChange={(e) => patch({ message: e.target.value })} maxLength={500} /></Field></>}
    {type === 'action' && <>
      <Field label="Action"><Select value={d.action} onChange={(e) => patch({ action: e.target.value as NodeData['action'] })}><option value="publish">Publish</option><option value="archive">Archive</option><option value="set_status">Set status</option></Select></Field>
      {d.action === 'set_status' && <Field label="Status"><Select value={d.status} onChange={(e) => patch({ status: e.target.value })}>{['draft', 'in_review', 'approved', 'published', 'archived'].map((s) => <option key={s}>{s}</option>)}</Select></Field>}</>}
    {type === 'end' && <Field label="Outcome" hint="What the submitter sees when the workflow finishes here."><Select value={d.outcome} onChange={(e) => patch({ outcome: e.target.value as 'approved' | 'rejected' })}><option value="approved">Approved</option><option value="rejected">Rejected / returned</option></Select></Field>}
  </>);
}
export function Inspector({ node, edge, graph, names, roles, people, issues, onPatch, onDeleteNode, onEdgeLabel, onDeleteEdge, onDuplicate }: {
  node?: Node; edge?: Edge; graph: WfGraph; names: Names; roles: { key: string; name: string }[]; people: Pick[]; issues: LintIssue[];
  onPatch: (p: Partial<NodeData>) => void; onDeleteNode: () => void; onEdgeLabel: (l: string) => void; onDeleteEdge: () => void; onDuplicate: () => void;
}) {
  const sum = useMemo(() => summarize(graph, names), [graph, names]); const flow = useMemo(() => describeFlow(graph, names), [graph, names]);
  const errs = issues.filter((i) => i.severity === 'error').length;
  if (node) {
    const t = node.type as NodeType; const m = META[t]; const I = m.icon;
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 font-medium"><I className="h-4 w-4" style={{ color: m.color }} aria-hidden />{m.label}</p>
          {t !== 'start' && <div className="flex gap-1"><button className="btn-ghost btn-sm" onClick={onDuplicate} aria-label="Duplicate this step">Duplicate</button><button className="btn-ghost btn-sm text-danger" onClick={onDeleteNode} aria-label="Delete this step"><Trash2 className="h-3.5 w-3.5" />Delete</button></div>}</div>
        <p className="text-xs text-muted">{m.text}</p>
        <NodeForm type={t} d={node.data as NodeData} roles={roles} people={people} patch={onPatch} />
      </div>);
  }
  if (edge) {
    const s = graph.nodes.find((n) => n.id === edge.source); const tg = graph.nodes.find((n) => n.id === edge.target);
    return (
      <div className="space-y-3"><p className="font-medium">Connection</p>
        <p className="text-sm text-muted"><span style={{ color: toneOfHandle(edge.sourceHandle) }} className="font-medium">{s?.data.label ?? s?.type}</span> → {tg?.data.label ?? tg?.type}</p>
        <Field label="Label" hint="Shown on the line. Approved, Rejected and Changes are set by the connector you drag from."><input className="input" value={typeof edge.label === 'string' ? edge.label : ''} onChange={(e) => onEdgeLabel(e.target.value)} maxLength={40} /></Field>
        <button className="btn-ghost btn-sm text-danger" onClick={onDeleteEdge}><Trash2 className="h-3.5 w-3.5" />Delete connection</button></div>);
  }
  return (
    <div className="space-y-4">
      <div><p className="font-medium">Workflow summary</p>
        <div className="flex flex-wrap gap-1.5 mt-2"><span className="chip border border-line">{sum.steps} step{sum.steps === 1 ? '' : 's'}</span><span className="chip border border-line">{sum.approvals} approval{sum.approvals === 1 ? '' : 's'}</span>
          <span className={cn('chip border', errs ? 'border-danger/40 text-danger' : 'border-success/40 text-success')}>{errs ? `${errs} problem${errs > 1 ? 's' : ''}` : 'Valid'}</span></div></div>
      <div><p className="label">Approvers involved</p>{sum.approvers.length ? <ul className="text-sm space-y-0.5 list-disc pl-5">{sum.approvers.map((a) => <li key={a}>{a}</li>)}</ul> : <p className="text-sm text-muted">No approval steps yet.</p>}</div>
      <div><p className="label">How it works</p><ol className="text-sm space-y-1.5 list-decimal pl-5 text-ink/90">{flow.map((l, i) => <li key={i}>{l}</li>)}</ol></div>
      <p className="text-xs text-muted border-t border-line pt-3">Select a step to edit it. Drag from a coloured dot to connect steps.</p>
    </div>);
}

// ---------------------------------------------------------------- versions
export type Version = { version_no: number; created_at: string; created_by?: string | null; change_note?: string | null; graph: WfGraph };
export function VersionPanel({ versions, liveNo, active, authors, viewing, onView, onRestore, onCompare }: {
  versions: Version[]; liveNo: number; active: boolean; authors: Record<string, string>; viewing: number | null; onView: (v: Version) => void; onRestore: (v: Version) => void; onCompare: (v: Version) => void;
}) {
  if (!versions.length) return <p className="text-sm text-muted">No saved versions yet.</p>;
  return (
    <ul className="space-y-2">{versions.map((v) => (
      <li key={v.version_no} className={cn('rounded-brand border p-3', viewing === v.version_no ? 'border-accent bg-accent/5' : 'border-line')}>
        <div className="flex items-center gap-2 flex-wrap"><p className="font-medium text-sm">Version {v.version_no}</p>
          {v.version_no === liveNo && <span className={cn('chip border', active ? 'border-success/40 text-success' : 'border-line text-muted')}>{active ? 'Live' : 'Latest'}</span>}
          {viewing === v.version_no && <span className="chip border border-accent/40 text-accent">Viewing</span>}</div>
        <p className="text-xs text-muted mt-0.5">{v.created_by ? authors[v.created_by] ?? 'Unknown author' : 'Unknown author'} · {new Date(v.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p>
        {v.change_note && <p className="text-sm mt-1">“{v.change_note}”</p>}
        <div className="flex gap-1 mt-2"><button className="btn-ghost btn-sm" onClick={() => onView(v)} aria-label={`View version ${v.version_no}`}><Eye className="h-3.5 w-3.5" />View</button>
          <button className="btn-ghost btn-sm" onClick={() => onCompare(v)} aria-label={`Compare version ${v.version_no} with the current design`}><GitCompare className="h-3.5 w-3.5" />Compare</button>
          <button className="btn-ghost btn-sm" onClick={() => onRestore(v)} aria-label={`Restore version ${v.version_no}`}><RotateCcw className="h-3.5 w-3.5" />Restore</button></div></li>))}</ul>);
}
export function CompareDialog({ from, to, fromLabel, onClose }: { from: WfGraph | null; to: WfGraph; fromLabel: string; onClose: () => void }) {
  const d = from ? diffGraphs(from, to) : null;
  return (
    <Modal open={!!from} onClose={onClose} title={`${fromLabel} compared with the current design`} size="sm">
      {d && (d.same ? <p className="text-sm">No differences. The current design matches {fromLabel}.</p> : (
        <div className="space-y-3 text-sm">
          <p className="text-muted">What changed going from {fromLabel} to the current design:</p>
          {d.added.length > 0 && <div><p className="label !text-success">Added steps</p><ul className="list-disc pl-5">{d.added.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {d.removed.length > 0 && <div><p className="label !text-danger">Removed steps</p><ul className="list-disc pl-5">{d.removed.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {d.changed.length > 0 && <div><p className="label">Edited steps</p><ul className="list-disc pl-5">{d.changed.map((x) => <li key={x.label}>{x.label}: {x.fields.join(', ')}</li>)}</ul></div>}
          {(d.edgesAdded > 0 || d.edgesRemoved > 0) && <p>Connections: {d.edgesAdded} added, {d.edgesRemoved} removed.</p>}
        </div>))}
    </Modal>
  );
}

// ---------------------------------------------------------------- test run
export function SimulationDrawer({ open, onClose, graph, onHighlight }: { open: boolean; onClose: () => void; graph: WfGraph; onHighlight: (h: { active: string | null; done: string[] } | null) => void }) {
  const [scenario, setScenario] = useState<ScenarioId>('happy'); const [item, setItem] = useState<'ai' | 'manual'>('manual');
  const [steps, setSteps] = useState<SimStep[]>([]); const [shown, setShown] = useState(0); const [result, setResult] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null); const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; setRunning(false); };
  useEffect(() => { if (!open) { stop(); onHighlight(null); } return stop; }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  function run() {
    stop(); const r = runScenario(graph, scenario, SUBMITTED_ITEMS.find((i) => i.id === item)!.ctx as Record<string, unknown>);
    setSteps(r.steps); setResult(r.result); setErr(r.error ?? null); setShown(0);
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const paint = (n: number) => { setShown(n); onHighlight({ active: r.steps[n - 1]?.nodeId ?? null, done: [...new Set(r.steps.slice(0, n - 1).map((s) => s.nodeId))] }); };
    if (reduce || !r.steps.length) { paint(r.steps.length); onHighlight({ active: null, done: [...new Set(r.steps.map((s) => s.nodeId))] }); return; }
    setRunning(true); let n = 0; timer.current = setInterval(() => { n++; paint(n); if (n >= r.steps.length) { stop(); onHighlight({ active: null, done: [...new Set(r.steps.map((s) => s.nodeId))] }); } }, 800);
  }
  if (!open) return null;
  return (
    <section className="card shadow-lift w-[min(380px,100%)] max-h-full flex flex-col" aria-label="Test run">
      <div className="flex items-center justify-between px-4 py-3 border-b border-line"><p className="font-medium flex items-center gap-2"><Play className="h-4 w-4" aria-hidden />Test run</p><button className="btn-ghost btn-sm" onClick={onClose} aria-label="Close test run"><X className="h-4 w-4" /></button></div>
      <div className="p-4 space-y-3 overflow-y-auto">
        <Field label="Scenario"><Select value={scenario} onChange={(e) => setScenario(e.target.value as ScenarioId)}>{SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
        <p className="text-xs text-muted -mt-1">{SCENARIOS.find((s) => s.id === scenario)!.text}</p>
        <Field label="Submitted item" hint="Conditions are tested against this."><Select value={item} onChange={(e) => setItem(e.target.value as 'ai' | 'manual')}>{SUBMITTED_ITEMS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</Select></Field>
        <button className="btn-primary w-full" onClick={run} disabled={running}>{running ? <Spinner /> : <Play className="h-4 w-4" />}{steps.length ? 'Run again' : 'Run test'}</button>
        {err && <p className="text-sm text-danger" role="alert">{err}</p>}
        {steps.length > 0 && <ol className="space-y-1.5" aria-live="polite" aria-label="Step-by-step log">{steps.slice(0, shown).map((s, i) => (
          <li key={i} className={cn('rounded-brand border p-2 text-sm flex gap-2', i === shown - 1 && running ? 'border-success bg-success/5' : 'border-line')}>
            <span className="text-xs text-muted tabular-nums w-5 shrink-0 pt-0.5">{i + 1}</span><span className="flex-1">{s.text}</span>
            {s.outcome && s.outcome !== 'info' && <span className="chip border text-[11px] self-start capitalize" style={{ color: s.outcome === 'approved' || s.outcome === 'yes' ? TONE.good : s.outcome === 'rejected' ? TONE.bad : s.outcome === 'changes' ? TONE.warn : TONE.neutral, borderColor: 'currentColor' }}>{s.outcome}</span>}</li>))}</ol>}
        {shown >= steps.length && result && steps.length > 0 && <p className="text-sm font-medium border-t border-line pt-3">Result: {result === 'approved' ? 'Approved' : result === 'rejected' ? 'Rejected' : 'Still waiting for a decision'}</p>}
      </div>
    </section>
  );
}
export { Switch, History };
