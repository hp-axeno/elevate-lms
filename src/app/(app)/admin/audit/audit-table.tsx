'use client';
import { useState } from 'react';
import { Modal } from '@/components/ui';
import { cn, fmtDateTime } from '@/lib/utils';

type Row = { id: number; actor_email: string | null; action: string; entity_type: string; entity_id: string | null; summary: string | null; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; changed_fields: string[] | null; ip: string | null; user_agent: string | null; created_at: string };
const tone: Record<string, string> = { insert: 'bg-success/10 text-success', delete: 'bg-danger/10 text-danger', update: 'bg-info/10 text-info', approve: 'bg-success/10 text-success', reject: 'bg-danger/10 text-danger', deactivate: 'bg-danger/10 text-danger', login: 'bg-ink/10' };
const show = (v: unknown) => (v == null ? '∅' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function AuditTable({ rows }: { rows: Row[] }) {
  const [sel, setSel] = useState<Row | null>(null);
  const keys = sel ? (sel.changed_fields?.length ? sel.changed_fields : [...new Set([...Object.keys(sel.old_data ?? {}), ...Object.keys(sel.new_data ?? {})])]) : [];
  return (
    <>
      <div className="card overflow-x-auto"><table className="tbl min-w-[900px]"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Summary</th><th>Changed</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className="cursor-pointer" onClick={() => setSel(r)}><td className="text-xs whitespace-nowrap">{fmtDateTime(r.created_at)}</td><td className="text-xs">{r.actor_email ?? 'system'}</td>
            <td><span className={cn('chip', tone[r.action] ?? 'bg-ink/10')}>{r.action}</span></td><td className="text-xs font-mono">{r.entity_type}</td>
            <td className="text-sm max-w-xs truncate">{r.summary ?? '—'}</td><td className="text-xs text-muted max-w-[200px] truncate">{r.changed_fields?.join(', ')}</td></tr>))}
          {rows.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-muted">No events match.</td></tr>}</tbody></table></div>
      <Modal open={!!sel} onClose={() => setSel(null)} title={`Event #${sel?.id}`} size="lg">
        {sel && <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-2 text-xs"><p><span className="text-muted">When:</span> {fmtDateTime(sel.created_at)}</p><p><span className="text-muted">Actor:</span> {sel.actor_email ?? 'system'}</p>
            <p><span className="text-muted">Entity:</span> {sel.entity_type} · <span className="font-mono">{sel.entity_id}</span></p><p><span className="text-muted">IP:</span> {sel.ip || '—'}</p>
            <p className="col-span-2 truncate"><span className="text-muted">Client:</span> {sel.user_agent || '—'}</p></div>
          {sel.summary && <p>{sel.summary}</p>}
          {(sel.old_data || sel.new_data) && <table className="tbl"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
            <tbody>{keys.map((k) => <tr key={k}><td className="font-mono text-xs">{k}</td><td className="text-xs text-danger break-all">{show(sel.old_data?.[k])}</td><td className="text-xs text-success break-all">{show(sel.new_data?.[k])}</td></tr>)}</tbody></table>}
        </div>}
      </Modal>
    </>
  );
}
