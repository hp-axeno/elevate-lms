'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { DEFAULT_WORKFLOW_GRAPH, FALLBACK_GRAPH, TWO_STEP_GRAPH } from '@/lib/workflow/defaults';
import { ENTITY_TYPES } from '@/lib/workflow/entities';
import type { WfGraph } from '@/lib/workflow/types';
import { Field, Modal, toast, useConfirm, Select } from '@/components/ui';

const STARTERS: { id: string; label: string; graph: WfGraph }[] = [
  { id: 'single', label: 'Single approval', graph: FALLBACK_GRAPH },
  { id: 'two', label: 'Two-step: reviewer then approver', graph: TWO_STEP_GRAPH },
  { id: 'ai', label: 'AI fact-check, then brand approval', graph: DEFAULT_WORKFLOW_GRAPH },
];

export function NewWorkflow({ orgId }: { orgId: string }) {
  const router = useRouter(); const [open, setOpen] = useState(false); const [name, setName] = useState(''); const [type, setType] = useState('module'); const [start, setStart] = useState('single');
  async function create() {
    const graph = STARTERS.find((s) => s.id === start)!.graph;
    const { data, error } = await supabaseBrowser().from('workflow_definitions').insert({ org_id: orgId, name: name.trim(), entity_type: type, graph, is_active: false }).select('id').single();
    if (error) return toast.error(error.message);
    await supabaseBrowser().from('workflow_definition_versions').insert({ definition_id: data.id, org_id: orgId, version_no: 1, graph });
    router.push(`/admin/workflows/${data.id}`);
  }
  return (<>
    <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />New workflow</button>
    <Modal open={open} onClose={() => setOpen(false)} title="New workflow" size="sm" footer={<button className="btn-primary" disabled={name.trim().length < 2} onClick={create}>Create and open designer</button>}>
      <div className="space-y-3"><Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Legal review for compliance courses" /></Field>
        <Field label="Applies to"><Select className="input" value={type} onChange={(e) => setType(e.target.value)}>{ENTITY_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}<option value="any">Any item</option></Select></Field>
        <Field label="Start from"><Select className="input" value={start} onChange={(e) => setStart(e.target.value)}>{STARTERS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field></div>
    </Modal></>);
}

export function WorkflowRowActions({ def, running }: { def: { id: string; name: string; org_id: string; entity_type: string; graph: WfGraph; description: string }; running: number }) {
  const router = useRouter(); const { confirm, node } = useConfirm(); const sb = supabaseBrowser();
  async function duplicate() {
    const { data, error } = await sb.from('workflow_definitions').insert({ org_id: def.org_id, name: `${def.name} (copy)`, description: def.description, entity_type: def.entity_type, graph: def.graph, is_active: false }).select('id').single();
    if (error) return toast.error(error.message);
    await sb.from('workflow_definition_versions').insert({ definition_id: data.id, org_id: def.org_id, version_no: 1, graph: def.graph });
    router.push(`/admin/workflows/${data.id}`);
  }
  async function remove() {
    if (running) return toast.error('This workflow has items in review. Wait for them to finish or make it unavailable instead.');
    if (!(await confirm(`Delete "${def.name}"? Finished reviews keep their history.`, true))) return;
    const { error } = await sb.from('workflow_definitions').delete().eq('id', def.id);
    if (error) toast.error(error.message); else { toast.success('Deleted'); router.refresh(); }
  }
  return (<div className="flex gap-1 justify-end">{node}
    <Link className="btn-ghost btn-sm" href={`/admin/workflows/${def.id}`} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></Link>
    <button className="btn-ghost btn-sm" onClick={duplicate} aria-label="Duplicate"><Copy className="h-3.5 w-3.5" /></button>
    <button className="btn-ghost btn-sm text-danger" onClick={remove} aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button></div>);
}
