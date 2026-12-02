'use client';
import { Handle, MarkerType, Position, type Edge, type Node, type NodeProps } from '@xyflow/react';
import { Bell, Flag, GitBranch, Merge, Play, Split, UserCheck, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NodeData, NodeType, WfEdge, WfGraph, WfNode } from '@/lib/workflow/types';
import { labelOf } from '@/lib/workflow/graph-utils';

export const TONE = { good: '#2A7F52', bad: '#B8362B', warn: '#B87A12', neutral: '#5B6470', ink: '#1E1E1E' } as const;
export type Out = { id: string | null; label: string; tone: string };
export type Meta = { label: string; icon: typeof Play; color: string; group: 'Steps' | 'Logic' | 'Finish' | 'Start'; text: string; outs: Out[] };
const single: Out[] = [{ id: null, label: '', tone: TONE.ink }];
export const META: Record<NodeType, Meta> = {
  start: { label: 'Start', icon: Play, color: '#2A7F52', group: 'Start', text: 'Where every submission begins.', outs: single },
  approval: { label: 'Approval', icon: UserCheck, color: '#27455C', group: 'Steps', text: 'A person or role approves, rejects, or asks for changes.', outs: [{ id: 'approved', label: 'Approved', tone: TONE.good }, { id: 'rejected', label: 'Rejected', tone: TONE.bad }, { id: 'changes', label: 'Changes', tone: TONE.warn }] },
  notify: { label: 'Notify', icon: Bell, color: '#3F7FB5', group: 'Steps', text: 'Send a message to the submitter or a role.', outs: single },
  action: { label: 'Action', icon: Zap, color: '#6B4FA0', group: 'Steps', text: 'Publish, archive or set a status automatically.', outs: single },
  condition: { label: 'Condition', icon: GitBranch, color: '#B87A12', group: 'Logic', text: 'Choose a path with a yes/no test on the item.', outs: [{ id: 'true', label: 'Yes', tone: TONE.good }, { id: 'false', label: 'No', tone: TONE.neutral }] },
  parallel: { label: 'Parallel split', icon: Split, color: '#1F7A74', group: 'Logic', text: 'Run several paths at the same time.', outs: single },
  join: { label: 'Join (wait for all)', icon: Merge, color: '#6A5A8E', group: 'Logic', text: 'Wait until every incoming path has finished.', outs: single },
  end: { label: 'End', icon: Flag, color: '#374151', group: 'Finish', text: 'Finish the workflow as approved or rejected.', outs: [] },
};
export const PALETTE_GROUPS: { name: 'Steps' | 'Logic' | 'Finish'; types: NodeType[] }[] = [
  { name: 'Steps', types: ['approval', 'notify', 'action'] }, { name: 'Logic', types: ['condition', 'parallel', 'join'] }, { name: 'Finish', types: ['end'] },
];
export const toneOfHandle = (h?: string | null) => (h === 'approved' || h === 'true' ? TONE.good : h === 'rejected' ? TONE.bad : h === 'changes' ? TONE.warn : h === 'false' ? TONE.neutral : TONE.ink);
export const labelFor = (h?: string | null) => (h === 'approved' ? 'Approved' : h === 'rejected' ? 'Rejected' : h === 'changes' ? 'Changes' : h === 'true' ? 'Yes' : h === 'false' ? 'No' : undefined);

export function defaultData(type: NodeType): NodeData {
  return { label: META[type].label.replace(' (wait for all)', ''),
    ...(type === 'approval' ? { assignee: { type: 'role', role_key: 'approver' }, due_days: 3, allow_self: false, allow_changes: true } : {}), ...(type === 'end' ? { outcome: 'approved' } : {}),
    ...(type === 'condition' ? { field: 'source', op: 'eq', value: 'ai' } : {}), ...(type === 'action' ? { action: 'publish' } : {}), ...(type === 'notify' ? { to: 'submitter', message: '' } : {}) } as NodeData;
}

type Extra = NodeData & { __issues?: number; __sim?: 'active' | 'done' };
function subtitle(type: NodeType, d: NodeData, roles: Record<string, string>): string {
  if (type === 'approval') { const a = d.assignee; return a?.type === 'role' ? `Role: ${roles[a.role_key] ?? a.role_key}` : a?.type === 'users' ? `${a.user_ids.length} person${a.user_ids.length === 1 ? '' : 's'} · ${a.mode === 'all' ? 'all approve' : 'any one'}` : 'Submitter’s manager'; }
  if (type === 'condition') return `${d.field ?? '?'} ${({ eq: '=', neq: '≠', contains: 'contains', gt: '>', lt: '<', in: 'is one of' } as Record<string, string>)[d.op ?? 'eq']} ${d.value ?? ''}`;
  if (type === 'action') return d.action === 'set_status' ? `Set status: ${d.status ?? '?'}` : d.action === 'archive' ? 'Archive' : 'Publish';
  if (type === 'end') return d.outcome === 'rejected' ? 'Finishes as rejected' : 'Finishes as approved';
  if (type === 'notify') return d.to === 'role' ? `To role: ${d.role_key ?? '?'}` : 'To the submitter';
  return '';
}
export const RolesContext = { current: {} as Record<string, string> };

export function WfNodeView({ type, data, selected }: NodeProps) {
  const t = type as NodeType; const m = META[t]; const I = m.icon; const d = data as Extra;
  return (
    <div className={cn('relative w-[250px] rounded-brand bg-surface border border-line shadow-card text-ink', selected && 'ring-2 ring-accent', d.__sim === 'active' && 'ring-4 ring-success/60', d.__sim === 'done' && 'ring-2 ring-success/40')} style={{ borderLeft: `6px solid ${m.color}` }}>
      {!!d.__issues && <span role="img" aria-label={`${d.__issues} problem${d.__issues > 1 ? 's' : ''} with this step`} title="This step has problems. See the Checks tab." className="absolute -top-2.5 -right-2.5 z-10 h-6 min-w-6 px-1.5 rounded-full bg-danger text-white text-xs font-semibold flex items-center justify-center shadow">{d.__issues}</span>}
      {t !== 'start' && <Handle type="target" position={Position.Left} aria-label="Input" className="!h-4 !w-4 !border-2 !border-white !bg-ink" style={{ left: -11 }} />}
      <div className="px-3 pt-2.5 pb-2">
        <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted"><I className="h-3.5 w-3.5" style={{ color: m.color }} aria-hidden />{m.label}</p>
        <p className="text-[15px] font-medium leading-snug mt-0.5 break-words">{d.label || m.label}</p>
        {subtitle(t, d, RolesContext.current) && <p className="text-xs text-muted mt-0.5 break-words">{subtitle(t, d, RolesContext.current)}</p>}
      </div>
      {m.outs.length === 1 && <Handle type="source" position={Position.Right} aria-label="Output" className="!h-4 !w-4 !border-2 !border-white" style={{ background: TONE.ink, right: -11 }} />}
      {m.outs.length > 1 && (
        <div className="border-t border-line py-1">
          {m.outs.map((o) => (
            <div key={String(o.id)} className="relative h-7 flex items-center justify-end pr-5 text-xs font-medium" style={{ color: o.tone }}>
              <span>{o.label}</span>
              <Handle type="source" id={o.id ?? undefined} position={Position.Right} aria-label={`${o.label} output`} className="!h-4 !w-4 !border-2 !border-white" style={{ background: o.tone, right: -11, top: '50%' }} />
            </div>))}
        </div>)}
    </div>
  );
}
export const nodeTypes = Object.fromEntries((Object.keys(META) as NodeType[]).map((k) => [k, WfNodeView]));

export const edgeStyle = (handle?: string | null) => { const c = toneOfHandle(handle); return { type: 'smoothstep' as const, markerEnd: { type: MarkerType.ArrowClosed, color: c, width: 18, height: 18 }, style: { stroke: c, strokeWidth: 2 }, labelStyle: { fill: c, fontWeight: 600, fontSize: 12 }, labelBgStyle: { fill: '#fff', fillOpacity: 0.95 }, labelBgPadding: [6, 3] as [number, number], labelBgBorderRadius: 4 }; };
export const toRfNode = (n: WfNode): Node => ({ id: n.id, type: n.type, position: n.position, data: n.data as Record<string, unknown>, deletable: n.type !== 'start', ariaLabel: `${META[n.type].label}: ${labelOf(n)}` });
export const toRfEdge = (e: WfEdge): Edge => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null, label: e.label ?? labelFor(e.sourceHandle), ...edgeStyle(e.sourceHandle) });
const strip = (d: Record<string, unknown>) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith('__'))) as NodeData;
export const fromRf = (nodes: Node[], edges: Edge[]): WfGraph => ({
  nodes: nodes.map((n) => ({ id: n.id, type: n.type as NodeType, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) }, data: strip(n.data as Record<string, unknown>) })),
  edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null, label: typeof e.label === 'string' ? e.label : undefined })),
});
