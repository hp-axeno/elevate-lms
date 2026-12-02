import { describe, expect, it } from 'vitest';
import { decide, start, validate } from '@/lib/workflow/engine';
import { DEFAULT_WORKFLOW_GRAPH as G, FALLBACK_GRAPH } from '@/lib/workflow/defaults';
import type { WfGraph } from '@/lib/workflow/types';

describe('workflow engine', () => {
  it('default graph is valid', () => { expect(validate(G)).toEqual([]); expect(validate(FALLBACK_GRAPH)).toEqual([]); });
  it('AI content goes to peer review first, then brand approval, then publishes', () => {
    let r = start(G, { source: 'ai' });
    expect(r.state.active).toEqual(['peer']);
    r = decide(G, 'peer', 'approved', { source: 'ai' }, r.state);
    expect(r.state.active).toEqual(['brand']);
    r = decide(G, 'brand', 'approved', { source: 'ai' }, r.state);
    expect(r.effects.map((e) => e.kind)).toEqual(['action', 'notify', 'finish']);
    expect(r.state.finished).toBe('approved');
  });
  it('manual content skips peer review', () => { expect(start(G, { source: 'manual' }).state.active).toEqual(['brand']); });
  it('rejection returns to the author and ends rejected', () => {
    const r = decide(G, 'brand', 'rejected', {}, start(G, { source: 'manual' }).state);
    expect(r.state.finished).toBe('rejected'); expect(r.effects.some((e) => e.kind === 'action')).toBe(false);
  });
  it('"changes" falls back to the rejected path when no changes edge exists', () => {
    expect(decide(G, 'brand', 'changes', {}, start(G, {}).state).state.finished).toBe('rejected');
  });
  it('cannot decide a step that is not active', () => { expect(() => decide(G, 'peer', 'approved', {}, start(G, { source: 'manual' }).state)).toThrow(); });
  it('parallel split and join waits for all branches', () => {
    const g: WfGraph = { nodes: [
      { id: 's', type: 'start', position: { x: 0, y: 0 }, data: {} }, { id: 'p', type: 'parallel', position: { x: 0, y: 0 }, data: {} },
      { id: 'a', type: 'approval', position: { x: 0, y: 0 }, data: { assignee: { type: 'role', role_key: 'legal' } } },
      { id: 'b', type: 'approval', position: { x: 0, y: 0 }, data: { assignee: { type: 'role', role_key: 'brand' } } },
      { id: 'j', type: 'join', position: { x: 0, y: 0 }, data: {} }, { id: 'e', type: 'end', position: { x: 0, y: 0 }, data: { outcome: 'approved' } }],
      edges: [{ id: '1', source: 's', target: 'p' }, { id: '2', source: 'p', target: 'a' }, { id: '3', source: 'p', target: 'b' },
        { id: '4', source: 'a', target: 'j', sourceHandle: 'approved' }, { id: '5', source: 'b', target: 'j', sourceHandle: 'approved' }, { id: '6', source: 'j', target: 'e' }] };
    expect(validate(g)).toEqual([]);
    let r = start(g, {}); expect(r.state.active.sort()).toEqual(['a', 'b']);
    r = decide(g, 'a', 'approved', {}, r.state); expect(r.state.finished).toBeUndefined(); expect(r.state.active).toEqual(['b']);
    r = decide(g, 'b', 'approved', {}, r.state); expect(r.state.finished).toBe('approved');
  });
  it('validation catches broken designs', () => {
    const issues = validate({ nodes: [{ id: 's', type: 'start', position: { x: 0, y: 0 }, data: {} }, { id: 'c', type: 'condition', position: { x: 0, y: 0 }, data: {} }, { id: 'x', type: 'approval', position: { x: 0, y: 0 }, data: {} }],
      edges: [{ id: '1', source: 's', target: 'c' }, { id: '2', source: 'c', target: 's', sourceHandle: 'true' }] });
    const msgs = issues.map((i) => i.message).join('|');
    expect(msgs).toMatch(/End node/); expect(msgs).toMatch(/needs a field/); expect(msgs).toMatch(/Yes and No/); expect(msgs).toMatch(/needs an approver/); expect(msgs).toMatch(/loop/);
  });
  it('conditions support eq, contains, in, gt, lt', () => {
    const mk = (op: string, value: string, field = 'x'): WfGraph => ({ nodes: [
      { id: 's', type: 'start', position: { x: 0, y: 0 }, data: {} }, { id: 'c', type: 'condition', position: { x: 0, y: 0 }, data: { field, op: op as never, value } },
      { id: 'y', type: 'end', position: { x: 0, y: 0 }, data: { outcome: 'approved' } }, { id: 'n', type: 'end', position: { x: 0, y: 0 }, data: { outcome: 'rejected' } }],
      edges: [{ id: '1', source: 's', target: 'c' }, { id: '2', source: 'c', target: 'y', sourceHandle: 'true' }, { id: '3', source: 'c', target: 'n', sourceHandle: 'false' }] });
    expect(start(mk('contains', 'defender'), { x: ['Defender', 'Discovery'] }).state.finished).toBe('approved');
    expect(start(mk('in', 'a,b,c'), { x: 'b' }).state.finished).toBe('approved');
    expect(start(mk('gt', '10'), { x: 12 }).state.finished).toBe('approved');
    expect(start(mk('lt', '10'), { x: 12 }).state.finished).toBe('rejected');
  });
});
