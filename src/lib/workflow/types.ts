export type NodeType = 'start' | 'approval' | 'condition' | 'notify' | 'action' | 'parallel' | 'join' | 'end';
export type Assignee =
  | { type: 'role'; role_key: string }
  | { type: 'users'; user_ids: string[]; mode: 'any' | 'all' }
  | { type: 'submitter_manager' };
export type NodeData = {
  label?: string;
  assignee?: Assignee; due_days?: number; allow_self?: boolean; allow_changes?: boolean;          // approval
  field?: string; op?: 'eq' | 'neq' | 'contains' | 'gt' | 'lt' | 'in'; value?: string;           // condition
  to?: 'submitter' | 'role'; role_key?: string; message?: string;                                 // notify
  action?: 'publish' | 'archive' | 'set_status'; status?: string;                                 // action
  outcome?: 'approved' | 'rejected';                                                              // end
};
export type WfNode = { id: string; type: NodeType; position: { x: number; y: number }; data: NodeData };
export type WfEdge = { id: string; source: string; target: string; sourceHandle?: string | null; label?: string };
export type WfGraph = { nodes: WfNode[]; edges: WfEdge[] };

export type Effect =
  | { kind: 'task'; node: WfNode }
  | { kind: 'notify'; node: WfNode }
  | { kind: 'action'; node: WfNode }
  | { kind: 'finish'; outcome: 'approved' | 'rejected'; node: WfNode };

export type RunState = { active: string[]; joins: Record<string, string[]>; finished?: 'approved' | 'rejected' };
