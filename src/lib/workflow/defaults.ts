import type { WfGraph } from './types';

export const DEFAULT_WORKFLOW_GRAPH: WfGraph = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 40, y: 200 }, data: { label: 'Submitted for review' } },
    { id: 'is_ai', type: 'condition', position: { x: 260, y: 190 }, data: { label: 'AI-generated?', field: 'source', op: 'eq', value: 'ai' } },
    { id: 'peer', type: 'approval', position: { x: 520, y: 60 }, data: { label: 'Fact-check & peer review', assignee: { type: 'role', role_key: 'author' }, due_days: 3, allow_self: false, allow_changes: true } },
    { id: 'brand', type: 'approval', position: { x: 800, y: 190 }, data: { label: 'Brand & Training approval', assignee: { type: 'role', role_key: 'approver' }, due_days: 5, allow_self: false, allow_changes: true } },
    { id: 'publish', type: 'action', position: { x: 1080, y: 110 }, data: { label: 'Publish to learners', action: 'publish' } },
    { id: 'tell_ok', type: 'notify', position: { x: 1320, y: 110 }, data: { label: 'Tell the author', to: 'submitter', message: 'Your module was approved and is now live.' } },
    { id: 'end_ok', type: 'end', position: { x: 1560, y: 120 }, data: { label: 'Approved', outcome: 'approved' } },
    { id: 'tell_no', type: 'notify', position: { x: 1080, y: 340 }, data: { label: 'Return to author', to: 'submitter', message: 'Changes were requested. See the reviewer comments.' } },
    { id: 'end_no', type: 'end', position: { x: 1320, y: 350 }, data: { label: 'Changes requested', outcome: 'rejected' } },
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'is_ai' },
    { id: 'e2', source: 'is_ai', target: 'peer', sourceHandle: 'true', label: 'Yes' },
    { id: 'e3', source: 'is_ai', target: 'brand', sourceHandle: 'false', label: 'No' },
    { id: 'e4', source: 'peer', target: 'brand', sourceHandle: 'approved', label: 'Approved' },
    { id: 'e5', source: 'peer', target: 'tell_no', sourceHandle: 'rejected', label: 'Rejected' },
    { id: 'e6', source: 'brand', target: 'publish', sourceHandle: 'approved', label: 'Approved' },
    { id: 'e7', source: 'brand', target: 'tell_no', sourceHandle: 'rejected', label: 'Rejected' },
    { id: 'e8', source: 'publish', target: 'tell_ok' },
    { id: 'e9', source: 'tell_ok', target: 'end_ok' },
    { id: 'e10', source: 'tell_no', target: 'end_no' },
  ],
};

export const FALLBACK_GRAPH: WfGraph = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 0, y: 0 }, data: { label: 'Submitted' } },
    { id: 'approve', type: 'approval', position: { x: 200, y: 0 }, data: { label: 'Approval', assignee: { type: 'role', role_key: 'approver' }, allow_self: false } },
    { id: 'publish', type: 'action', position: { x: 400, y: 0 }, data: { label: 'Publish', action: 'publish' } },
    { id: 'end_ok', type: 'end', position: { x: 600, y: 0 }, data: { label: 'Approved', outcome: 'approved' } },
    { id: 'end_no', type: 'end', position: { x: 400, y: 120 }, data: { label: 'Rejected', outcome: 'rejected' } },
  ],
  edges: [
    { id: 'a', source: 'start', target: 'approve' },
    { id: 'b', source: 'approve', target: 'publish', sourceHandle: 'approved' },
    { id: 'c', source: 'publish', target: 'end_ok' },
    { id: 'd', source: 'approve', target: 'end_no', sourceHandle: 'rejected' },
  ],
};

export const TWO_STEP_GRAPH: WfGraph = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 0, y: 120 }, data: { label: 'Submitted' } },
    { id: 'review', type: 'approval', position: { x: 220, y: 100 }, data: { label: 'Peer review', assignee: { type: 'role', role_key: 'author' }, due_days: 3, allow_self: false, allow_changes: true } },
    { id: 'approve', type: 'approval', position: { x: 480, y: 100 }, data: { label: 'Final approval', assignee: { type: 'role', role_key: 'approver' }, due_days: 3, allow_self: false, allow_changes: true } },
    { id: 'publish', type: 'action', position: { x: 740, y: 60 }, data: { label: 'Publish', action: 'publish' } },
    { id: 'tell_ok', type: 'notify', position: { x: 960, y: 60 }, data: { label: 'Tell the submitter', to: 'submitter', message: 'Approved and published.' } },
    { id: 'end_ok', type: 'end', position: { x: 1180, y: 70 }, data: { label: 'Approved', outcome: 'approved' } },
    { id: 'tell_no', type: 'notify', position: { x: 740, y: 260 }, data: { label: 'Return to submitter', to: 'submitter', message: 'Changes were requested. See the reviewer comments.' } },
    { id: 'end_no', type: 'end', position: { x: 960, y: 270 }, data: { label: 'Returned', outcome: 'rejected' } },
  ],
  edges: [
    { id: 'a', source: 'start', target: 'review' },
    { id: 'b', source: 'review', target: 'approve', sourceHandle: 'approved', label: 'Approved' },
    { id: 'c', source: 'review', target: 'tell_no', sourceHandle: 'rejected', label: 'Rejected' },
    { id: 'd', source: 'approve', target: 'publish', sourceHandle: 'approved', label: 'Approved' },
    { id: 'e', source: 'approve', target: 'tell_no', sourceHandle: 'rejected', label: 'Rejected' },
    { id: 'f', source: 'publish', target: 'tell_ok' },
    { id: 'g', source: 'tell_ok', target: 'end_ok' },
    { id: 'h', source: 'tell_no', target: 'end_no' },
  ],
};

/** Review, then tell the submitter either way (used by the editor's first-run template picker). */
export const REVIEW_NOTIFY_GRAPH: WfGraph = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 0, y: 120 }, data: { label: 'Submitted' } },
    { id: 'review', type: 'approval', position: { x: 240, y: 100 }, data: { label: 'Review', assignee: { type: 'role', role_key: 'approver' }, due_days: 3, allow_self: false, allow_changes: true } },
    { id: 'tell_ok', type: 'notify', position: { x: 520, y: 20 }, data: { label: 'Tell the submitter: approved', to: 'submitter', message: 'Approved.' } },
    { id: 'end_ok', type: 'end', position: { x: 780, y: 30 }, data: { label: 'Approved', outcome: 'approved' } },
    { id: 'tell_no', type: 'notify', position: { x: 520, y: 220 }, data: { label: 'Tell the submitter: returned', to: 'submitter', message: 'Changes were requested. See the reviewer comments.' } },
    { id: 'end_no', type: 'end', position: { x: 780, y: 230 }, data: { label: 'Returned', outcome: 'rejected' } },
  ],
  edges: [
    { id: 'a', source: 'start', target: 'review' },
    { id: 'b', source: 'review', target: 'tell_ok', sourceHandle: 'approved', label: 'Approved' },
    { id: 'c', source: 'review', target: 'tell_no', sourceHandle: 'rejected', label: 'Rejected' },
    { id: 'd', source: 'tell_ok', target: 'end_ok' },
    { id: 'e', source: 'tell_no', target: 'end_no' },
  ],
};
export const WORKFLOW_TEMPLATES = [
  { id: 'simple', label: 'Simple approval', text: 'One approver decides, then it is published.', graph: FALLBACK_GRAPH },
  { id: 'two', label: 'Two-step review', text: 'A reviewer, then a final approver.', graph: TWO_STEP_GRAPH },
  { id: 'notify', label: 'Review with notification', text: 'One review; the submitter is told the outcome.', graph: REVIEW_NOTIFY_GRAPH },
] as const;
