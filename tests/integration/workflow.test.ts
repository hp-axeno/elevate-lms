import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { startWorkflow, decideTask } from '@/lib/workflow/runtime';

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
// The shared password of the seeded accounts. There is no built-in default: set DEMO_PASSWORD (the seed password) before running this test.
const DEMO_PASSWORD = process.env.DEMO_PASSWORD;
if (!DEMO_PASSWORD) throw new Error('Set DEMO_PASSWORD to the password of the seeded demo accounts before running the integration tests.');
const id = async (email: string) => (await db.from('profiles').select('id').eq('email', email).single()).data!.id as string;

describe('workflow runtime against the database', () => {
  it('runs the default module flow: SoD enforced, peer review → brand approval → published and locked', async () => {
    const org = (await db.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
    const priya = await id('priya@elevatelms.com'); const neha = await id('neha@elevatelms.com'); const anita = await id('anita@elevatelms.com'); const arjun = await id('arjun@elevatelms.com');
    const { data: m } = await db.from('modules').insert({ org_id: org, title: 'WF test ' + Date.now(), status: 'draft', source: 'ai', author_id: priya }).select('id').single();
    const { data: v } = await db.from('module_versions').insert({ org_id: org, module_id: m!.id, version_no: 1, content: { scenes: [{ id: 's1', type: 'title' }], quiz: { questions: [] } } }).select('id').single();
    await db.from('modules').update({ draft_version_id: v!.id }).eq('id', m!.id);
    const inst = await startWorkflow(db, { orgId: org, entityType: 'module', entityId: m!.id, startedBy: priya });
    await expect(startWorkflow(db, { orgId: org, entityType: 'module', entityId: m!.id, startedBy: priya })).rejects.toThrow(/already in review/);
    expect((await db.from('modules').select('status').eq('id', m!.id).single()).data!.status).toBe('in_review');
    expect((await db.from('module_versions').select('is_locked').eq('id', v!.id).single()).data!.is_locked).toBe(true);
    const peer = (await db.from('workflow_tasks').select('*').eq('instance_id', inst).eq('status', 'open').single()).data!;
    expect(peer.assignee_role_key).toBe('author');
    await expect(decideTask(db, { taskId: peer.id, userId: priya, decision: 'approved' })).rejects.toThrow(/segregation/);
    await expect(decideTask(db, { taskId: peer.id, userId: arjun, decision: 'approved' })).rejects.toThrow(/not an approver/);
    await expect(decideTask(db, { taskId: peer.id, userId: neha, decision: 'rejected' })).rejects.toThrow(/comment/);
    await decideTask(db, { taskId: peer.id, userId: neha, decision: 'approved' });
    const brand = (await db.from('workflow_tasks').select('*').eq('instance_id', inst).eq('status', 'open').single()).data!;
    expect(brand.assignee_role_key).toBe('approver');
    expect((await decideTask(db, { taskId: brand.id, userId: anita, decision: 'approved', comment: 'On brand' })).status).toBe('approved');
    const after = (await db.from('modules').select('status,published_version_id').eq('id', m!.id).single()).data!;
    expect(after).toEqual({ status: 'published', published_version_id: v!.id });
    // journey defect D-009: Anita decided the final step, so she must still be able to read that task (her Decided tab) after the workflow finished
    const anitaClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await anitaClient.auth.signInWithPassword({ email: 'anita@elevatelms.com', password: DEMO_PASSWORD })).error).toBeNull();
    const mineAfter = await anitaClient.from('workflow_tasks').select('id,status,decided_by').eq('id', brand.id);
    expect(mineAfter.error).toBeNull(); expect(mineAfter.data).toEqual([{ id: brand.id, status: 'approved', decided_by: anita }]);
    // ...and the new rule does not widen access: Arjun (a learner) still sees none of these tasks
    const arjunClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    expect((await arjunClient.auth.signInWithPassword({ email: 'arjun@elevatelms.com', password: DEMO_PASSWORD })).error).toBeNull();
    expect((await arjunClient.from('workflow_tasks').select('id').eq('id', brand.id)).data).toEqual([]);
    const { data: notes } = await db.from('notifications').select('title').eq('user_id', priya).ilike('title', '%WF test%');
    expect((notes ?? []).length).toBeGreaterThan(0);
  });

  it('never deadlocks: a step with no eligible approver escalates to administrators', async () => {
    const org = (await db.from('organizations').select('id').eq('slug', 'jlr-india').single()).data!.id;
    const sanjay = await id('sanjay@elevatelms.com'); const priya = await id('priya@elevatelms.com');
    const graph = { nodes: [
      { id: 's', type: 'start', position: { x: 0, y: 0 }, data: {} },
      { id: 'a', type: 'approval', position: { x: 0, y: 0 }, data: { label: 'Ghost review', assignee: { type: 'role', role_key: 'ghost_role' } } },
      { id: 'p', type: 'action', position: { x: 0, y: 0 }, data: { action: 'publish' } },
      { id: 'e', type: 'end', position: { x: 0, y: 0 }, data: { outcome: 'approved' } }],
      edges: [{ id: '1', source: 's', target: 'a' }, { id: '2', source: 'a', target: 'p', sourceHandle: 'approved' }, { id: '3', source: 'p', target: 'e' }] };
    const { data: def } = await db.from('workflow_definitions').insert({ org_id: org, name: 'Ghost', entity_type: 'catalogue', graph, is_active: true }).select('id').single();
    const { data: cat } = await db.from('catalogues').insert({ org_id: org, title: 'Esc test ' + Date.now(), status: 'draft' }).select('id').single();
    const inst = await startWorkflow(db, { orgId: org, entityType: 'catalogue', entityId: cat!.id, startedBy: priya, definitionId: def!.id });
    const t = (await db.from('workflow_tasks').select('*').eq('instance_id', inst).eq('status', 'open').single()).data!;
    expect(t.assignee_role_key).toBe('admin'); expect(t.title).toMatch(/escalated/);
    await decideTask(db, { taskId: t.id, userId: sanjay, decision: 'approved' });
    expect((await db.from('catalogues').select('status').eq('id', cat!.id).single()).data!.status).toBe('published');
    await db.from('workflow_definitions').delete().eq('id', def!.id);
    await db.from('catalogues').delete().eq('id', cat!.id);
  });
});
