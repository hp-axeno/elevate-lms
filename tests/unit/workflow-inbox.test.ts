import { describe, expect, it } from 'vitest';
import { myOpenTasks, type InboxTaskLike } from '@/lib/workflow/inbox';

const t = (o: Partial<InboxTaskLike> & { id: string }): InboxTaskLike => ({ status: 'open', assignee_type: 'role', assignee_role_key: 'reviewer', assignee_user_id: null, workflow_instances: { status: 'running' }, ...o });

describe('My inbox', () => {
  const tasks = [t({ id: 'a' }), t({ id: 'b', assignee_role_key: 'approver' }), t({ id: 'c', assignee_type: 'user', assignee_role_key: null, assignee_user_id: 'me' }),
    t({ id: 'd', status: 'approved' }), t({ id: 'e', workflow_instances: { status: 'approved' } }), t({ id: 'f', assignee_type: 'submitter_manager', assignee_role_key: null })];
  it('lists open tasks of running workflows for my roles, for me by name, and for me as the submitter\'s manager', () => {
    expect(myOpenTasks(tasks, 'me', ['reviewer']).map((x) => x.id)).toEqual(['a', 'c', 'f']);
  });
  it('a task I just decided leaves the inbox at once and the count drops', () => {
    const before = myOpenTasks(tasks, 'me', ['reviewer']);
    const after = myOpenTasks(tasks, 'me', ['reviewer'], new Set(['a']));
    expect(before.length).toBe(3); expect(after.map((x) => x.id)).toEqual(['c', 'f']);
  });
  it('decided, cancelled and finished-workflow tasks never show', () => { expect(myOpenTasks(tasks, 'me', ['reviewer', 'approver']).some((x) => ['d', 'e'].includes(x.id))).toBe(false); });
});
