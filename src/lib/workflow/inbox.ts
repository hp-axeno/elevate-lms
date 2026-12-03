// Which approval tasks belong in "My inbox". Pure, so it can be unit-tested.
export type InboxTaskLike = {
  id: string; status: string; assignee_type: string; assignee_role_key: string | null; assignee_user_id: string | null;
  workflow_instances: { status: string };
};

/** Open tasks of running workflows that this person can act on. `hidden` holds tasks the person has just decided in this page, so they disappear at once, before the refreshed list arrives. */
export function myOpenTasks<T extends InboxTaskLike>(tasks: T[], me: string, myRoles: readonly string[], hidden: ReadonlySet<string> = new Set()): T[] {
  return tasks.filter((t) => t.status === 'open' && t.workflow_instances.status === 'running' && !hidden.has(t.id)
    && (t.assignee_user_id === me || (!!t.assignee_role_key && myRoles.includes(t.assignee_role_key)) || t.assignee_type === 'submitter_manager'));
}
