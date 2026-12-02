import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { decide as engineDecide, start as engineStart } from './engine';
import { FALLBACK_GRAPH } from './defaults';
import type { Effect, RunState, WfGraph, WfNode } from './types';

type Instance = { id: string; org_id: string; graph: WfGraph; entity_type: string; entity_id: string; entity_label: string | null; status: string;
  active_nodes: string[]; context: Record<string, unknown> & { __joins?: Record<string, string[]> }; started_by: string };

import { ENTITY_TABLE as TABLE, entityEditUrl } from './entities';

/** Item types with a draft → in_review → published lifecycle. */
const DRAFTABLE = new Set(['module', 'catalogue', 'path', 'certificate_template', 'notification_template', 'gamification_template']);

async function notify(db: SupabaseClient, user: string, title: string, body: string, link: string, channels = ['in_app', 'email']) {
  await db.rpc('notify', { p_user: user, p_kind: 'workflow', p_title: title, p_body: body, p_link: link, p_channels: channels, p_mandatory: false });
}

async function roleMembers(db: SupabaseClient, org: string, roleKey: string): Promise<string[]> {
  const { data } = await db.from('user_roles').select('user_id, roles!inner(key, org_id)').eq('roles.key', roleKey).eq('roles.org_id', org);
  return [...new Set((data ?? []).map((r: { user_id: string }) => r.user_id))];
}

async function applyEffects(db: SupabaseClient, inst: Instance, effects: Effect[], actor: string | null) {
  const link = `/approvals?instance=${inst.id}`;
  for (const ef of effects) {
    const n = ef.node;
    if (ef.kind === 'task') {
      const a = n.data.assignee ?? { type: 'role', role_key: 'approver' };
      const due = n.data.due_days ? new Date(Date.now() + n.data.due_days * 86400000).toISOString() : null;
      const base = { org_id: inst.org_id, instance_id: inst.id, node_id: n.id, title: `${n.data.label || 'Review'}: ${inst.entity_label ?? inst.entity_type}`, due_at: due };
      let recipients: string[] = [];
      if (a.type === 'role') {
        await db.from('workflow_tasks').insert({ ...base, assignee_type: 'role', assignee_role_key: a.role_key });
        recipients = await roleMembers(db, inst.org_id, a.role_key);
      } else if (a.type === 'users') {
        await db.from('workflow_tasks').insert(a.user_ids.map((u) => ({ ...base, assignee_type: 'user', assignee_user_id: u })));
        recipients = a.user_ids;
      } else {
        await db.from('workflow_tasks').insert({ ...base, assignee_type: 'submitter_manager' });
        const { data } = await db.from('reporting_lines').select('manager_id').eq('employee_id', inst.started_by).is('valid_to', null);
        recipients = (data ?? []).map((r: { manager_id: string }) => r.manager_id);
      }
      let eligible = recipients.filter((r) => n.data.allow_self || r !== inst.started_by);
      if (eligible.length === 0) {
        // Nobody else can act (e.g. the submitter is the only author): never deadlock — escalate to administrators.
        await db.from('workflow_tasks').update({ status: 'cancelled' }).eq('instance_id', inst.id).eq('node_id', n.id).eq('status', 'open');
        await db.from('workflow_tasks').insert({ ...base, title: `${base.title} (escalated: no eligible approver)`, assignee_type: 'role', assignee_role_key: 'admin' });
        await db.from('workflow_events').insert({ org_id: inst.org_id, instance_id: inst.id, node_id: n.id, event: 'escalated_no_approver', detail: { label: n.data.label } });
        eligible = (await roleMembers(db, inst.org_id, 'admin')).filter((r) => r !== inst.started_by);
      }
      for (const u of eligible) await notify(db, u, 'Approval needed', base.title, link);
    } else if (ef.kind === 'notify') {
      const msg = n.data.message || n.data.label || 'Workflow update';
      const targets = n.data.to === 'role' && n.data.role_key ? await roleMembers(db, inst.org_id, n.data.role_key) : [inst.started_by];
      for (const u of targets) await notify(db, u, `${inst.entity_label ?? 'Item'}: ${n.data.label ?? 'update'}`, msg, entityEditUrl(inst.entity_type, inst.entity_id) ?? link);
    } else if (ef.kind === 'action') {
      await performAction(db, inst, n);
    } else if (ef.kind === 'finish') {
      await db.from('workflow_tasks').update({ status: 'cancelled' }).eq('instance_id', inst.id).eq('status', 'open');
      await db.from('workflow_instances').update({ status: ef.outcome, active_nodes: [], ended_at: new Date().toISOString() }).eq('id', inst.id);
      if (ef.outcome === 'rejected' && DRAFTABLE.has(inst.entity_type)) {
        await db.from(TABLE[inst.entity_type]!).update({ status: 'draft' }).eq('id', inst.entity_id).in('status', ['in_review', 'approved']);
      }
    }
    await db.from('workflow_events').insert({ org_id: inst.org_id, instance_id: inst.id, node_id: n.id, event: ef.kind, actor_id: actor, detail: { label: n.data.label } });
  }
}

async function performAction(db: SupabaseClient, inst: Instance, n: WfNode) {
  const table = TABLE[inst.entity_type];
  if (!table) return;
  if (n.data.action === 'publish' && inst.entity_type === 'announcement') return; // announcements go live on their schedule
  if (n.data.action === 'publish') {
    if (inst.entity_type === 'module') {
      const { data: m } = await db.from('modules').select('draft_version_id').eq('id', inst.entity_id).single();
      if (!m?.draft_version_id) throw new Error('Module has no version to publish');
      await db.from('module_versions').update({ is_locked: true }).eq('id', m.draft_version_id).eq('is_locked', false);
      await db.from('modules').update({ status: 'published', published_version_id: m.draft_version_id }).eq('id', inst.entity_id);
    } else if (inst.entity_type === 'competition') {
      await db.from(table).update({ status: 'scheduled' }).eq('id', inst.entity_id);
    } else {
      await db.from(table).update({ status: 'published' }).eq('id', inst.entity_id);
    }
  } else if (n.data.action === 'archive') {
    await db.from(table).update({ status: 'archived' }).eq('id', inst.entity_id);
  } else if (n.data.action === 'set_status' && n.data.status) {
    await db.from(table).update({ status: n.data.status }).eq('id', inst.entity_id);
  }
}

/** Chosen workflow → the default for the item type → the default for "any" item → the built-in single approval. */
export async function pickDefinition(db: SupabaseClient, orgId: string, entityType: string, definitionId: string | null) {
  if (definitionId) {
    const { data } = await db.from('workflow_definitions').select('*').eq('id', definitionId).eq('org_id', orgId).eq('is_active', true).maybeSingle();
    if (!data) throw new Error('That workflow is not available');
    if (data.entity_type !== entityType && data.entity_type !== 'any') throw new Error('That workflow is for a different kind of item');
    return data;
  }
  for (const t of [entityType, 'any']) {
    const { data } = await db.from('workflow_definitions').select('*').eq('org_id', orgId).eq('entity_type', t).eq('is_active', true).order('is_default', { ascending: false }).order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (data) return data;
  }
  return null;
}

/** Submit an entity for review. Caller must have verified the submitter may do this. */
export async function startWorkflow(db: SupabaseClient, args: { orgId: string; entityType: string; entityId: string; startedBy: string; definitionId?: string | null; note?: string | null }) {
  const { orgId, entityType, entityId, startedBy, definitionId, note } = args;
  const { data: running } = await db.from('workflow_instances').select('id').eq('entity_type', entityType).eq('entity_id', entityId).eq('status', 'running').maybeSingle();
  if (running) throw new Error('This item is already in review');
  const def = await pickDefinition(db, orgId, entityType, definitionId ?? null);
  const graph: WfGraph = def?.graph ?? FALLBACK_GRAPH;
  const table = TABLE[entityType];
  const { data: entity } = table ? await db.from(table).select('*').eq('id', entityId).single() : { data: null };
  if (!entity) throw new Error('Item not found');
  const { content: _c, config: _cfg, fields: _f, graph: _g, ...flat } = entity as Record<string, unknown>; // eslint-disable-line @typescript-eslint/no-unused-vars
  const ctx = { ...flat, submitter_id: startedBy, submit_note: note ?? null };
  const { data: inst, error } = await db.from('workflow_instances').insert({
    org_id: orgId, definition_id: def?.id ?? null, definition_version: def?.version_no ?? 0, graph, entity_type: entityType, entity_id: entityId,
    entity_label: entity.title ?? entity.name ?? null, started_by: startedBy, context: ctx,
  }).select().single();
  if (error) throw new Error(error.message);
  if (entityType === 'module' && entity.draft_version_id) {
    await db.from('module_versions').update({ is_locked: true }).eq('id', entity.draft_version_id);
  }
  if (DRAFTABLE.has(entityType)) await db.from(table).update({ status: 'in_review' }).eq('id', entityId);
  await db.from('workflow_events').insert({ org_id: orgId, instance_id: inst.id, event: 'started', actor_id: startedBy, detail: { definition: def?.name ?? 'Standard approval', comment: note || undefined } });
  const { effects, state } = engineStart(graph, ctx);
  await db.from('workflow_instances').update({ active_nodes: state.active, context: { ...ctx, __joins: state.joins } }).eq('id', inst.id);
  await applyEffects(db, { ...(inst as Instance), active_nodes: state.active }, effects, startedBy);
  return inst.id as string;
}

/** Record a decision. Enforces assignee eligibility and segregation of duties. */
export async function decideTask(db: SupabaseClient, args: { taskId: string; userId: string; decision: 'approved' | 'rejected' | 'changes'; comment?: string }) {
  const { taskId, userId, decision, comment } = args;
  const { data: task } = await db.from('workflow_tasks').select('*').eq('id', taskId).single();
  if (!task) throw new Error('Task not found');
  if (task.status !== 'open') throw new Error('This task has already been decided');
  const { data: inst } = await db.from('workflow_instances').select('*').eq('id', task.instance_id).single();
  if (!inst || inst.status !== 'running') throw new Error('Workflow is no longer running');
  const node = (inst.graph as WfGraph).nodes.find((n) => n.id === task.node_id);
  const { data: me } = await db.from('profiles').select('org_id,is_super_admin,status').eq('id', userId).single();
  if (!me || me.status !== 'active' || me.org_id !== inst.org_id) throw new Error('Not allowed');
  // eligibility
  let eligible = me.is_super_admin;
  if (task.assignee_type === 'user') eligible ||= task.assignee_user_id === userId;
  if (task.assignee_type === 'role') eligible ||= (await roleMembers(db, inst.org_id, task.assignee_role_key)).includes(userId);
  if (task.assignee_type === 'submitter_manager') {
    const { data } = await db.from('reporting_lines').select('manager_id').eq('employee_id', inst.started_by).is('valid_to', null);
    eligible ||= (data ?? []).some((r: { manager_id: string }) => r.manager_id === userId);
  }
  if (!eligible) throw new Error('You are not an approver for this step');
  if (!node?.data.allow_self && inst.started_by === userId && !me.is_super_admin) throw new Error('You cannot approve your own submission (segregation of duties)');
  if (decision !== 'approved' && !comment?.trim()) throw new Error('Please add a comment explaining the decision');

  await db.from('workflow_tasks').update({ status: decision === 'changes' ? 'changes_requested' : decision, decided_by: userId, decided_at: new Date().toISOString(), comment: comment ?? null }).eq('id', taskId);
  await db.from('workflow_events').insert({ org_id: inst.org_id, instance_id: inst.id, node_id: task.node_id, event: `decision:${decision}`, actor_id: userId, detail: { comment } });
  await db.rpc('log_event_as', { p_actor: userId, p_org: inst.org_id, p_action: decision === 'approved' ? 'approve' : 'reject', p_entity_type: inst.entity_type, p_entity_id: inst.entity_id, p_summary: `${node?.data.label ?? 'Step'}: ${decision}${comment ? ` — ${comment}` : ''}` });

  // multi-user "all must approve": wait for siblings
  const a = node?.data.assignee;
  if (decision === 'approved' && a?.type === 'users' && a.mode === 'all') {
    const { data: open } = await db.from('workflow_tasks').select('id').eq('instance_id', inst.id).eq('node_id', task.node_id).eq('status', 'open');
    if (open && open.length) return { waiting: open.length };
  }
  await db.from('workflow_tasks').update({ status: 'cancelled' }).eq('instance_id', inst.id).eq('node_id', task.node_id).eq('status', 'open');

  const ctx = inst.context as Instance['context'];
  const state: RunState = { active: inst.active_nodes, joins: ctx.__joins ?? {} };
  const { effects, state: next } = engineDecide(inst.graph as WfGraph, task.node_id, decision, ctx, state);
  await db.from('workflow_instances').update({ active_nodes: next.active, context: { ...ctx, __joins: next.joins } }).eq('id', inst.id);
  await applyEffects(db, { ...(inst as Instance), active_nodes: next.active }, effects, userId);
  return { status: next.finished ?? 'running' };
}

export async function cancelWorkflow(db: SupabaseClient, instanceId: string, userId: string) {
  const { data: inst } = await db.from('workflow_instances').select('*').eq('id', instanceId).single();
  if (!inst || inst.status !== 'running') throw new Error('Workflow is not running');
  await db.from('workflow_tasks').update({ status: 'cancelled' }).eq('instance_id', instanceId).eq('status', 'open');
  await db.from('workflow_instances').update({ status: 'cancelled', active_nodes: [], ended_at: new Date().toISOString() }).eq('id', instanceId);
  if (DRAFTABLE.has(inst.entity_type)) await db.from(TABLE[inst.entity_type]!).update({ status: 'draft' }).eq('id', inst.entity_id).eq('status', 'in_review');
  await db.from('workflow_events').insert({ org_id: inst.org_id, instance_id: instanceId, event: 'cancelled', actor_id: userId });
}
