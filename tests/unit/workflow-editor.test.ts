import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKFLOW_GRAPH, FALLBACK_GRAPH, REVIEW_NOTIFY_GRAPH, TWO_STEP_GRAPH, WORKFLOW_TEMPLATES } from '@/lib/workflow/defaults';
import { autoLayout, cloneSelection, describeFlow, diffGraphs, errorsOf, lint, runScenario, summarize, SUBMITTED_ITEMS } from '@/lib/workflow/graph-utils';
import { validate } from '@/lib/workflow/engine';
import type { WfGraph } from '@/lib/workflow/types';

const names = { roles: { author: 'Author', approver: 'Approver' }, people: {} };
const ai = SUBMITTED_ITEMS[0].ctx; const manual = SUBMITTED_ITEMS[1].ctx;

describe('every starter template is valid', () => {
  for (const t of WORKFLOW_TEMPLATES) it(`${t.label}`, () => { expect(validate(t.graph)).toEqual([]); expect(errorsOf(lint(t.graph))).toEqual([]); });
  it('the AI starter is valid too', () => { expect(errorsOf(lint(DEFAULT_WORKFLOW_GRAPH))).toEqual([]); });
});

describe('lint checklist', () => {
  it('warns that a Changes path is missing when the approval allows changes', () => {
    const w = lint(TWO_STEP_GRAPH).filter((i) => i.severity === 'warning'); expect(w.some((i) => /Peer review.*no Changes path/.test(i.message))).toBe(true);
  });
  it('reports "No End node is reachable from …"', () => {
    const g: WfGraph = { nodes: [{ id: 's', type: 'start', position: { x: 0, y: 0 }, data: {} }, { id: 'a', type: 'notify', position: { x: 0, y: 0 }, data: { label: 'Publish', message: 'x' } }, { id: 'b', type: 'notify', position: { x: 0, y: 0 }, data: { label: 'Loop', message: 'x' } }, { id: 'e', type: 'end', position: { x: 0, y: 0 }, data: { outcome: 'approved' } }],
      edges: [{ id: '1', source: 's', target: 'a' }, { id: '2', source: 'a', target: 'b' }, { id: '3', source: 'b', target: 'a' }] };
    const errs = errorsOf(lint(g)).map((i) => i.message); expect(errs.some((m) => m === 'No End node is reachable from “Publish”')).toBe(true);
  });
  it('flags a notification without a message and ties issues to nodes', () => {
    const g = structuredClone(FALLBACK_GRAPH); g.nodes.push({ id: 'n', type: 'notify', position: { x: 0, y: 0 }, data: { label: 'Tell' } }); g.edges.push({ id: 'z', source: 'approve', target: 'n', sourceHandle: 'changes' }, { id: 'y', source: 'n', target: 'end_no' });
    const w = lint(g).find((i) => /no message/.test(i.message)); expect(w?.nodeId).toBe('n'); expect(w?.severity).toBe('warning');
  });
});

describe('auto-layout', () => {
  it('places nodes left-to-right in order of the flow, without overlaps', () => {
    const p = autoLayout(TWO_STEP_GRAPH);
    expect(p.start!.x < p.review!.x && p.review!.x < p.approve!.x && p.approve!.x < p.publish!.x && p.publish!.x < p.tell_ok!.x && p.tell_ok!.x < p.end_ok!.x).toBe(true);
    const keys = Object.values(p).map((v) => `${v.x},${v.y}`); expect(new Set(keys).size).toBe(keys.length);
  });
  it('handles loops and orphans without hanging', () => {
    const g = structuredClone(FALLBACK_GRAPH); g.edges.push({ id: 'loop', source: 'publish', target: 'approve' }); g.nodes.push({ id: 'orphan', type: 'notify', position: { x: 5, y: 5 }, data: {} });
    const p = autoLayout(g); expect(Object.keys(p).length).toBe(g.nodes.length);
  });
});

describe('plain-language overview', () => {
  it('describes who decides and where each outcome goes', () => {
    const text = describeFlow(REVIEW_NOTIFY_GRAPH, names).join('\n');
    expect(text).toMatch(/anyone with the Approver role decides within 3 days/); expect(text).toMatch(/Approved → “Tell the submitter: approved”/); expect(text).toMatch(/rejected → “Tell the submitter: returned”/);
  });
  it('counts steps and approvers', () => { const s = summarize(TWO_STEP_GRAPH, names); expect(s.approvals).toBe(2); expect(s.approvers.length).toBe(2); expect(s.steps).toBe(5); });
});

describe('test run scenarios', () => {
  it('happy path ends approved and visits both approvals', () => {
    const r = runScenario(TWO_STEP_GRAPH, 'happy', manual); expect(r.result).toBe('approved'); expect(r.steps.filter((s) => s.kind === 'decision').length).toBe(2);
  });
  it('rejected at final approval ends rejected after approving the first', () => {
    const r = runScenario(TWO_STEP_GRAPH, 'reject_final', manual); expect(r.result).toBe('rejected');
    expect(r.steps.filter((s) => s.kind === 'decision').map((s) => s.outcome)).toEqual(['approved', 'rejected']);
  });
  it('changes requested falls back to the Rejected path when there is no Changes path', () => { expect(runScenario(TWO_STEP_GRAPH, 'changes', manual).result).toBe('rejected'); });
  it('records condition outcomes for the chosen submitted item', () => {
    const a = runScenario(DEFAULT_WORKFLOW_GRAPH, 'happy', ai); const m = runScenario(DEFAULT_WORKFLOW_GRAPH, 'happy', manual);
    expect(a.steps.find((s) => s.kind === 'condition')?.outcome).toBe('yes'); expect(m.steps.find((s) => s.kind === 'condition')?.outcome).toBe('no');
    expect(a.steps.filter((s) => s.kind === 'decision').length).toBe(2); expect(m.steps.filter((s) => s.kind === 'decision').length).toBe(1);
  });
});

describe('version compare and copy/paste', () => {
  it('reports added, removed and changed nodes', () => {
    const b = structuredClone(TWO_STEP_GRAPH); b.nodes = b.nodes.filter((n) => n.id !== 'tell_no'); b.edges = b.edges.filter((e) => e.source !== 'tell_no' && e.target !== 'tell_no');
    b.nodes.find((n) => n.id === 'review')!.data.due_days = 9; b.nodes.push({ id: 'x', type: 'notify', position: { x: 0, y: 0 }, data: { label: 'New note', message: 'hi' } });
    const d = diffGraphs(TWO_STEP_GRAPH, b); expect(d.added).toEqual(['New note']); expect(d.removed).toEqual(['Return to submitter']); expect(d.changed).toEqual([{ label: 'Peer review', fields: ['due_days'] }]); expect(d.same).toBe(false);
    expect(diffGraphs(TWO_STEP_GRAPH, TWO_STEP_GRAPH).same).toBe(true);
  });
  it('cloning keeps internal connections only, never the Start node, and uses fresh ids', () => {
    let n = 0; const c = cloneSelection(TWO_STEP_GRAPH.nodes, TWO_STEP_GRAPH.edges, new Set(['start', 'review', 'approve']), { x: 40, y: 40 }, (t) => `${t}${++n}`);
    expect(c.nodes.length).toBe(2); expect(c.edges.length).toBe(1); expect(c.nodes.some((x) => x.id === 'review' || x.id === 'approve')).toBe(false); expect(c.nodes[0]!.position.x).toBe(TWO_STEP_GRAPH.nodes.find((x) => x.id === 'review')!.position.x + 40);
  });
});

describe('Test run wording', () => {
  it('a condition label that already ends in "?" is not given a second one', () => {
    const r = runScenario(DEFAULT_WORKFLOW_GRAPH, 'happy', manual);
    const texts = r.steps.map((s) => s.text);
    expect(texts.some((t) => t === 'AI-generated? No')).toBe(true);
    expect(texts.some((t) => t.includes('??'))).toBe(false);
  });
});
