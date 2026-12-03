// Pure helpers behind the workflow editor: auto-layout, plain-language summary, lint checklist, version diff and test-run builder.
import { decide, start, validate, type TraceEvent } from './engine';
import type { NodeData, NodeType, WfEdge, WfGraph, WfNode } from './types';

export const labelOf = (n: WfNode) => n.data.label?.trim() || ({ start: 'Start', approval: 'Approval', condition: 'Condition', notify: 'Notify', action: 'Action', parallel: 'Parallel split', join: 'Join', end: 'End' } as Record<NodeType, string>)[n.type];
const out = (g: WfGraph, id: string, handle?: string) => g.edges.filter((e) => e.source === id && (handle === undefined || (e.sourceHandle ?? null) === handle));

// ---------------------------------------------------------------- layout
/** Left-to-right tidy: layers by longest path from Start, ordered by the average position of their parents. */
export function autoLayout(g: WfGraph, xGap = 300, yGap = 130): Record<string, { x: number; y: number }> {
  const startNode = g.nodes.find((n) => n.type === 'start') ?? g.nodes[0]; const layer: Record<string, number> = {};
  if (startNode) {
    layer[startNode.id] = 0;
    for (let pass = 0; pass < g.nodes.length; pass++) {
      let moved = false;
      for (const e of g.edges) {
        if (layer[e.source] === undefined) continue; const want = layer[e.source]! + 1;
        if (want > g.nodes.length) continue;                      // cycle guard
        if (layer[e.target] === undefined || layer[e.target]! < want) { layer[e.target] = want; moved = true; }
      }
      if (!moved) break;
    }
  }
  const orphans = g.nodes.filter((n) => layer[n.id] === undefined); orphans.forEach((n) => { layer[n.id] = 0; });
  const cols = new Map<number, WfNode[]>(); g.nodes.forEach((n) => cols.set(layer[n.id]!, [...(cols.get(layer[n.id]!) ?? []), n]));
  const pos: Record<string, { x: number; y: number }> = {};
  for (const l of [...cols.keys()].sort((a, b) => a - b)) {
    const list = cols.get(l)!;
    const bary = (n: WfNode) => { const ps = g.edges.filter((e) => e.target === n.id && pos[e.source]).map((e) => pos[e.source]!.y); return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : n.position.y; };
    list.sort((a, b) => bary(a) - bary(b) || a.position.y - b.position.y);
    const top = -((list.length - 1) * yGap) / 2;
    list.forEach((n, i) => { pos[n.id] = { x: l * xGap, y: top + i * yGap }; });
  }
  return pos;
}

// ---------------------------------------------------------------- lint
export type LintIssue = { severity: 'error' | 'warning'; nodeId?: string; message: string };
/** Errors come from the engine's validate(); warnings are things that work but are probably not intended. */
export function lint(g: WfGraph): LintIssue[] {
  const issues: LintIssue[] = validate(g).map((i) => ({ severity: 'error' as const, ...i }));
  const reachEnd = new Set(g.nodes.filter((n) => n.type === 'end').map((n) => n.id));
  for (let pass = 0; pass < g.nodes.length; pass++) { let grew = false; for (const e of g.edges) if (reachEnd.has(e.target) && !reachEnd.has(e.source)) { reachEnd.add(e.source); grew = true; } if (!grew) break; }
  for (const n of g.nodes) {
    const name = `“${labelOf(n)}”`; const outs = out(g, n.id);
    if (n.type !== 'end' && outs.length > 0 && !reachEnd.has(n.id)) issues.push({ severity: 'error', nodeId: n.id, message: `No End node is reachable from ${name}` });
    if (n.type === 'approval') {
      if (!outs.some((e) => e.sourceHandle === 'rejected')) issues.push({ severity: 'warning', nodeId: n.id, message: `${name} has no Rejected path, so a rejection ends the workflow as Rejected` });
      if (n.data.allow_changes && !outs.some((e) => e.sourceHandle === 'changes')) issues.push({ severity: 'warning', nodeId: n.id, message: `${name} has no Changes path, so a request for changes follows the Rejected path` });
    }
    if (n.type === 'notify' && !n.data.message?.trim()) issues.push({ severity: 'warning', nodeId: n.id, message: `${name} has no message` });
    if (n.type === 'parallel' && outs.length < 2) issues.push({ severity: 'warning', nodeId: n.id, message: `${name} needs at least two branches` });
    if (n.type === 'join' && g.edges.filter((e) => e.target === n.id).length < 2) issues.push({ severity: 'warning', nodeId: n.id, message: `${name} waits for branches but fewer than two arrive` });
  }
  const seen = new Set<string>(); return issues.filter((i) => { const k = `${i.severity}|${i.nodeId}|${i.message}`; if (seen.has(k)) return false; seen.add(k); return true; });
}
export const errorsOf = (l: LintIssue[]) => l.filter((i) => i.severity === 'error');

// ---------------------------------------------------------------- plain-language summary
export type Names = { roles: Record<string, string>; people: Record<string, string> };
export function whoApproves(d: NodeData, n: Names): string {
  const a = d.assignee; if (!a) return 'nobody yet';
  if (a.type === 'role') return `anyone with the ${n.roles[a.role_key] ?? a.role_key.replace(/_/g, ' ')} role`;
  if (a.type === 'users') { const names = a.user_ids.map((id) => n.people[id] ?? 'someone'); return names.length ? `${names.join(', ')} (${a.mode === 'all' ? 'all must approve' : 'any one'})` : 'nobody yet'; }
  return 'the submitter’s manager';
}
export function describeFlow(g: WfGraph, n: Names): string[] {
  const lines: string[] = []; const seen = new Set<string>(); const q: string[] = []; const s = g.nodes.find((x) => x.type === 'start'); if (!s) return ['Add a Start node.'];
  q.push(s.id); const nm = (id: string) => { const t = g.nodes.find((x) => x.id === id); return t ? `“${labelOf(t)}”` : '?'; };
  while (q.length) {
    const id = q.shift()!; if (seen.has(id)) continue; seen.add(id); const node = g.nodes.find((x) => x.id === id); if (!node) continue; const d = node.data; const outs = out(g, id);
    const to = (h: string) => outs.filter((e) => e.sourceHandle === h).map((e) => nm(e.target)).join(' and ');
    switch (node.type) {
      case 'start': lines.push(`When an item is submitted, it goes to ${outs.map((e) => nm(e.target)).join(' and ') || 'nowhere yet'}.`); break;
      case 'approval': lines.push(`${nm(id)}: ${whoApproves(d, n)} decides${d.due_days ? ` within ${d.due_days} day${d.due_days === 1 ? '' : 's'}` : ''}. Approved → ${to('approved') || 'not connected'}${to('rejected') ? `; rejected → ${to('rejected')}` : ''}${to('changes') ? `; changes requested → ${to('changes')}` : ''}.`); break;
      case 'condition': lines.push(`${nm(id)}: checks ${d.field ?? '?'} ${d.op ?? 'eq'} “${d.value ?? ''}”. Yes → ${to('true') || 'not connected'}; no → ${to('false') || 'not connected'}.`); break;
      case 'notify': lines.push(`${nm(id)}: notifies ${d.to === 'role' ? `everyone with the ${n.roles[d.role_key ?? ''] ?? d.role_key ?? 'chosen'} role` : 'the submitter'}.`); break;
      case 'action': lines.push(`${nm(id)}: ${d.action === 'set_status' ? `sets the status to ${d.status ?? '?'}` : d.action ?? 'runs an action'}.`); break;
      case 'parallel': lines.push(`${nm(id)}: these run at the same time: ${outs.map((e) => nm(e.target)).join(', ') || 'none yet'}.`); break;
      case 'join': lines.push(`${nm(id)}: waits until every incoming branch has finished.`); break;
      case 'end': lines.push(`${nm(id)}: the workflow finishes as ${d.outcome ?? 'approved'}.`); break;
    }
    outs.forEach((e) => q.push(e.target));
  }
  return lines;
}
export function summarize(g: WfGraph, n: Names) {
  const approvers = new Set<string>(); g.nodes.filter((x) => x.type === 'approval').forEach((x) => approvers.add(whoApproves(x.data, n)));
  return { steps: g.nodes.filter((x) => ['approval', 'notify', 'action'].includes(x.type)).length, approvals: g.nodes.filter((x) => x.type === 'approval').length, approvers: [...approvers] };
}

// ---------------------------------------------------------------- compare versions
export type GraphDiff = { added: string[]; removed: string[]; changed: { label: string; fields: string[] }[]; edgesAdded: number; edgesRemoved: number; same: boolean };
export function diffGraphs(from: WfGraph, to: WfGraph): GraphDiff {
  const a = new Map(from.nodes.map((x) => [x.id, x])); const b = new Map(to.nodes.map((x) => [x.id, x]));
  const added = to.nodes.filter((x) => !a.has(x.id)).map(labelOf); const removed = from.nodes.filter((x) => !b.has(x.id)).map(labelOf);
  const changed = to.nodes.filter((x) => a.has(x.id)).flatMap((x) => {
    const o = a.get(x.id)!; const keys = [...new Set([...Object.keys(o.data), ...Object.keys(x.data)])].filter((k) => JSON.stringify((o.data as Record<string, unknown>)[k]) !== JSON.stringify((x.data as Record<string, unknown>)[k]));
    return keys.length ? [{ label: labelOf(x), fields: keys }] : [];
  });
  const ek = (e: WfEdge) => `${e.source}>${e.sourceHandle ?? ''}>${e.target}`; const ea = new Set(from.edges.map(ek)); const eb = new Set(to.edges.map(ek));
  const edgesAdded = [...eb].filter((k) => !ea.has(k)).length; const edgesRemoved = [...ea].filter((k) => !eb.has(k)).length;
  return { added, removed, changed, edgesAdded, edgesRemoved, same: !added.length && !removed.length && !changed.length && !edgesAdded && !edgesRemoved };
}

// ---------------------------------------------------------------- test run
export type ScenarioId = 'happy' | 'reject_final' | 'changes' | 'reject_first';
export const SCENARIOS: { id: ScenarioId; label: string; text: string }[] = [
  { id: 'happy', label: 'Happy path: everyone approves', text: 'Every approver says yes.' },
  { id: 'reject_final', label: 'Rejected at final approval', text: 'Everyone approves except the last approver.' },
  { id: 'changes', label: 'Changes requested', text: 'The first approver asks for changes, then everyone approves.' },
  { id: 'reject_first', label: 'Rejected at first review', text: 'The first approver rejects.' },
];
export const SUBMITTED_ITEMS = [
  { id: 'ai', label: 'AI-generated item', ctx: { source: 'ai', module_type: 'ai_generated', duration_min: 10 } },
  { id: 'manual', label: 'Manually written item', ctx: { source: 'manual', module_type: 'lesson', duration_min: 10 } },
] as const;
export type SimStep = { nodeId: string; kind: NodeType | 'decision'; label: string; text: string; outcome?: 'approved' | 'rejected' | 'changes' | 'yes' | 'no' | 'info' };
export type SimResult = { steps: SimStep[]; result: 'approved' | 'rejected' | 'waiting'; error?: string };

export function runScenario(g: WfGraph, scenario: ScenarioId, ctx: Record<string, unknown>): SimResult {
  const steps: SimStep[] = [];
  const trace = (e: TraceEvent) => {
    const label = labelOf(e.node); const t = e.node.type;
    const text = t === 'start' ? 'Submitted for review' : t === 'condition' ? `${label.endsWith('?') ? label : `${label}?`} ${e.note === 'yes' ? 'Yes' : 'No'}` : t === 'approval' ? `${label}: waiting for a decision` : t === 'notify' ? `${label}: notification sent`
      : t === 'action' ? `${label}: ${e.node.data.action === 'set_status' ? `status set to ${e.node.data.status}` : e.node.data.action ?? 'action'} done` : t === 'end' ? `${label}: finished as ${e.note}` : `${label}: ${e.note ?? ''}`.trim();
    steps.push({ nodeId: e.node.id, kind: t, label, text, outcome: t === 'condition' ? (e.note as 'yes' | 'no') : t === 'end' ? (e.note as 'approved' | 'rejected') : 'info' });
  };
  try {
    // learn the order approvals are reached on the happy path so "final" and "first" mean something
    const order: string[] = []; { let r = start(g, ctx); let guard = 0; while (!r.state.finished && r.state.active.length && guard++ < 50) { const id = r.state.active[0]!; order.push(id); r = decide(g, id, 'approved', ctx, r.state); } }
    let i = 0; let r = start(g, ctx, trace); let guard = 0;
    while (!r.state.finished && r.state.active.length && guard++ < 50) {
      const id = r.state.active[0]!; const node = g.nodes.find((x) => x.id === id)!; const isFinal = id === order[order.length - 1] && order.length > 0;
      const dec = scenario === 'reject_final' ? (isFinal ? 'rejected' : 'approved') : scenario === 'reject_first' ? (i === 0 ? 'rejected' : 'approved') : scenario === 'changes' ? (i === 0 ? 'changes' : 'approved') : 'approved';
      i++; steps.push({ nodeId: id, kind: 'decision', label: labelOf(node), text: `${labelOf(node)}: ${dec === 'approved' ? 'approved' : dec === 'rejected' ? 'rejected' : 'changes requested'}`, outcome: dec });
      r = decide(g, id, dec, ctx, r.state, trace);
    }
    return { steps, result: r.state.finished ?? 'waiting' };
  } catch (e) { return { steps, result: 'waiting', error: (e as Error).message }; }
}

// ---------------------------------------------------------------- copy / paste
export function cloneSelection(nodes: WfNode[], edges: WfEdge[], ids: Set<string>, offset: { x: number; y: number }, newId: (t: string) => string) {
  const map = new Map<string, string>(); const picked = nodes.filter((n) => ids.has(n.id) && n.type !== 'start');
  picked.forEach((n) => map.set(n.id, newId(n.type.slice(0, 3))));
  return {
    nodes: picked.map((n) => ({ ...n, id: map.get(n.id)!, position: { x: n.position.x + offset.x, y: n.position.y + offset.y }, data: structuredClone(n.data) })),
    edges: edges.filter((e) => map.has(e.source) && map.has(e.target)).map((e) => ({ ...e, id: newId('e'), source: map.get(e.source)!, target: map.get(e.target)! })),
  };
}
