// Pure workflow engine: no I/O. Given a graph, the current state and an event,
// it returns the effects to perform and the next state. Fully unit-tested.
import type { Effect, RunState, WfEdge, WfGraph, WfNode } from './types';

const MAX_STEPS = 500;

/** Optional observer used by the editor's Test run to explain what happened at each node. It never changes behaviour. */
export type TraceEvent = { node: WfNode; note?: string };
export type Trace = (e: TraceEvent) => void;

export function evaluateCondition(node: WfNode, ctx: Record<string, unknown>): boolean {
  const { field = '', op = 'eq', value = '' } = node.data;
  const actual = field.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), ctx);
  const norm = (v: unknown) => (v == null ? '' : String(v).toLowerCase().trim());
  switch (op) {
    case 'eq': return norm(actual) === norm(value);
    case 'neq': return norm(actual) !== norm(value);
    case 'contains': return Array.isArray(actual) ? actual.map(norm).includes(norm(value)) : norm(actual).includes(norm(value));
    case 'in': return value.split(',').map(norm).includes(norm(actual));
    case 'gt': return Number(actual) > Number(value);
    case 'lt': return Number(actual) < Number(value);
    default: return false;
  }
}

const outEdges = (g: WfGraph, id: string, handle?: string | null) =>
  g.edges.filter((e) => e.source === id && (handle === undefined || (e.sourceHandle ?? null) === handle || (handle === null && !e.sourceHandle)));
const inEdges = (g: WfGraph, id: string) => g.edges.filter((e) => e.target === id);

/** Walk the graph from the given edges until every branch is waiting (approval/join) or finished. */
export function traverse(g: WfGraph, startEdges: WfEdge[], ctx: Record<string, unknown>, state: RunState, trace?: Trace): { effects: Effect[]; state: RunState } {
  const effects: Effect[] = [];
  const next: RunState = { active: [...state.active], joins: structuredClone(state.joins), finished: state.finished };
  const queue: WfEdge[] = [...startEdges];
  let steps = 0;
  while (queue.length && !next.finished) {
    if (++steps > MAX_STEPS) throw new Error('Workflow exceeded the step limit; check for loops without approvals');
    const edge = queue.shift()!;
    const node = g.nodes.find((n) => n.id === edge.target);
    if (!node) throw new Error(`Edge ${edge.id} points to a missing node`);
    switch (node.type) {
      case 'start': trace?.({ node }); queue.push(...outEdges(g, node.id)); break;
      case 'parallel': trace?.({ node, note: `${outEdges(g, node.id).length} branches start` }); queue.push(...outEdges(g, node.id)); break;
      case 'condition': { const yes = evaluateCondition(node, ctx); trace?.({ node, note: yes ? 'yes' : 'no' }); queue.push(...outEdges(g, node.id, yes ? 'true' : 'false')); break; }
      case 'notify': trace?.({ node }); effects.push({ kind: 'notify', node }); queue.push(...outEdges(g, node.id)); break;
      case 'action': trace?.({ node }); effects.push({ kind: 'action', node }); queue.push(...outEdges(g, node.id)); break;
      case 'join': {
        const arrived = new Set([...(next.joins[node.id] ?? []), edge.id]);
        next.joins[node.id] = [...arrived];
        const done = inEdges(g, node.id).every((e) => arrived.has(e.id));
        trace?.({ node, note: done ? 'all branches arrived' : `waiting (${arrived.size}/${inEdges(g, node.id).length})` });
        if (done) { delete next.joins[node.id]; queue.push(...outEdges(g, node.id)); }
        break;
      }
      case 'approval':
        if (!next.active.includes(node.id)) { next.active.push(node.id); effects.push({ kind: 'task', node }); trace?.({ node, note: 'waiting for a decision' }); }
        break;
      case 'end':
        next.finished = node.data.outcome ?? 'approved'; trace?.({ node, note: next.finished });
        next.active = [];
        effects.push({ kind: 'finish', outcome: next.finished, node });
        break;
    }
  }
  return { effects, state: next };
}

export function start(g: WfGraph, ctx: Record<string, unknown>, trace?: Trace) {
  const s = g.nodes.find((n) => n.type === 'start');
  if (!s) throw new Error('Workflow has no start node');
  trace?.({ node: s });
  return traverse(g, outEdges(g, s.id), ctx, { active: [], joins: {} }, trace);
}

/** Resolve an approval node with a decision; returns effects of the continuation. */
export function decide(g: WfGraph, nodeId: string, decision: 'approved' | 'rejected' | 'changes', ctx: Record<string, unknown>, state: RunState, trace?: Trace) {
  if (!state.active.includes(nodeId)) throw new Error('This step is no longer awaiting a decision');
  const st: RunState = { ...state, active: state.active.filter((a) => a !== nodeId) };
  const handle = decision === 'changes' ? (outEdges(g, nodeId, 'changes').length ? 'changes' : 'rejected') : decision;
  const edges = outEdges(g, nodeId, handle);
  if (!edges.length) {
    // no explicit path: rejection ends the workflow, approval with no edge is a design error
    if (decision !== 'approved') return { effects: [{ kind: 'finish', outcome: 'rejected', node: g.nodes.find((n) => n.id === nodeId)! } as Effect], state: { active: [], joins: {}, finished: 'rejected' as const } };
    throw new Error('Approved path is not connected in the workflow design');
  }
  return traverse(g, edges, ctx, st, trace);
}

export type ValidationIssue = { nodeId?: string; message: string };
export function validate(g: WfGraph): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const starts = g.nodes.filter((n) => n.type === 'start');
  if (starts.length !== 1) issues.push({ message: 'A workflow needs exactly one Start node' });
  if (!g.nodes.some((n) => n.type === 'end')) issues.push({ message: 'Add at least one End node' });
  const ids = new Set(g.nodes.map((n) => n.id));
  for (const e of g.edges) if (!ids.has(e.source) || !ids.has(e.target)) issues.push({ message: `Connection ${e.id} is dangling` });
  for (const n of g.nodes) {
    const outs = outEdges(g, n.id);
    const label = n.data.label || n.type;
    if (n.type !== 'end' && outs.length === 0) issues.push({ nodeId: n.id, message: `"${label}" has no outgoing connection` });
    if (n.type === 'end' && outs.length) issues.push({ nodeId: n.id, message: `End node "${label}" cannot have outgoing connections` });
    if (n.type !== 'start' && inEdges(g, n.id).length === 0) issues.push({ nodeId: n.id, message: `"${label}" is not reachable` });
    if (n.type === 'approval') {
      const a = n.data.assignee;
      if (!a) issues.push({ nodeId: n.id, message: `"${label}" needs an approver` });
      else if (a.type === 'role' && !a.role_key) issues.push({ nodeId: n.id, message: `"${label}" needs a role` });
      else if (a.type === 'users' && !a.user_ids?.length) issues.push({ nodeId: n.id, message: `"${label}" needs at least one user` });
      if (!outs.some((e) => e.sourceHandle === 'approved')) issues.push({ nodeId: n.id, message: `"${label}" needs an "approved" path` });
    }
    if (n.type === 'condition') {
      if (!n.data.field) issues.push({ nodeId: n.id, message: `"${label}" needs a field to test` });
      if (!outs.some((e) => e.sourceHandle === 'true') || !outs.some((e) => e.sourceHandle === 'false')) issues.push({ nodeId: n.id, message: `"${label}" needs both Yes and No paths` });
    }
  }
  // cycles without an approval would spin forever
  const s = starts[0];
  if (s) {
    const visit = (id: string, stack: Set<string>): boolean => {
      const node = g.nodes.find((n) => n.id === id); if (!node || node.type === 'approval') return false;
      if (stack.has(id)) return true;
      stack.add(id);
      const r = outEdges(g, id).some((e) => visit(e.target, stack));
      stack.delete(id); return r;
    };
    if (visit(s.id, new Set())) issues.push({ message: 'The workflow contains a loop with no approval step' });
    const seen = new Set<string>(); const q = [s.id];
    while (q.length) { const id = q.shift()!; if (seen.has(id)) continue; seen.add(id); outEdges(g, id).forEach((e) => q.push(e.target)); }
    for (const n of g.nodes) if (!seen.has(n.id)) issues.push({ nodeId: n.id, message: `"${n.data.label || n.type}" cannot be reached from Start` });
  }
  return issues;
}
