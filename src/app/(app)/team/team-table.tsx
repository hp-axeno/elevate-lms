'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, Flame, Search, Send } from 'lucide-react';
import { Avatar, Bar, Select, toast } from '@/components/ui';
import { saveFile } from '@/lib/save-file';
import { cn, fmtDate, toCsv } from '@/lib/utils';
import { AssignDialog } from './assign-dialog';
import { allSelected, assignButtonState } from '@/lib/assignments';

export type Row = { user_id: string; full_name: string; job_title: string | null; unit_name: string | null; xp: number; level: number; streak_days: number; mandatory_total: number; mandatory_done: number; overdue: number; due_soon: number; avg_score: number | null; modules_passed: number; last_active: string | null };
type Items = { module: { id: string; title: string }[]; catalogue: { id: string; title: string }[]; path: { id: string; title: string }[] };

export function TeamTable({ rows, units, unit, initialFilter, canExport, items, me }: { rows: Row[]; units: { id: string; name: string; depth: number }[]; unit: string; initialFilter: string; canExport: boolean; items: Items; me: { id: string; orgId: string } }) {
  const router = useRouter();
  const [q, setQ] = useState(''); const [filter, setFilter] = useState(initialFilter); const [sel, setSel] = useState<string[]>([]); const [assign, setAssign] = useState(false);
  const [sort, setSort] = useState<keyof Row>('overdue');
  const list = useMemo(() => rows.filter((r) => (!q || r.full_name.toLowerCase().includes(q.toLowerCase())) && (filter !== 'overdue' || r.overdue > 0) && (filter !== 'risk' || (r.avg_score ?? 100) < 70 || r.overdue > 0))
    .sort((a, b) => (typeof a[sort] === 'string' ? String(a[sort]).localeCompare(String(b[sort])) : Number(b[sort] ?? -1) - Number(a[sort] ?? -1))), [rows, q, filter, sort]);
  const selectedPeople = useMemo(() => rows.filter((r) => sel.includes(r.user_id)), [rows, sel]);
  const assignState = assignButtonState(selectedPeople.length);
  function exportCsv() {
    saveFile({ filename: 'team-progress.csv', mime: 'text/csv', text: toCsv(list.map(({ user_id, ...r }) => r)) }).catch((e: Error) => toast.error(e.message || 'The file could not be saved.'));
    fetch('/api/audit', { method: 'POST', body: JSON.stringify({ action: 'export', entity: 'team_report', summary: `Exported ${list.length} rows` }) });
  }
  const Th = ({ k, children }: { k: keyof Row; children: React.ReactNode }) => <th><button className={cn('uppercase', sort === k && 'text-ink')} onClick={() => setSort(k)}>{children}</button></th>;
  return (
    <div className="space-y-3">
      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1"><Search className="h-4 w-4 absolute left-3 top-3 text-muted" /><input className="input pl-9" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select className="input md:w-56" value={unit} onChange={(e) => router.push(`/team?unit=${e.target.value}`)} aria-label="Unit"><option value="">Everyone in my scope</option>{units.map((u) => <option key={u.id} value={u.id}>{'— '.repeat(u.depth)}{u.name}</option>)}</Select>
        <Select className="input md:w-44" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter"><option value="">All</option><option value="overdue">Overdue only</option><option value="risk">At risk</option></Select>
        <span title={assignState.title} className={cn('inline-flex', assignState.disabled && 'cursor-not-allowed')}>
          <button type="button" className={cn('btn-primary w-full', assignState.disabled && 'opacity-50 cursor-not-allowed')} disabled={assignState.disabled} aria-disabled={assignState.disabled} aria-describedby={assignState.disabled ? 'assign-hint' : undefined}
            onClick={() => { if (!assignState.disabled) setAssign(true); }}><Send className="h-4 w-4" />Assign{selectedPeople.length ? ` (${selectedPeople.length})` : ''}</button>
        </span>
        <span id="assign-hint" className="sr-only">{assignState.disabled ? assignState.title : ''}</span>
        {canExport && <button className="btn-outline" onClick={exportCsv}><Download className="h-4 w-4" />CSV</button>}
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl min-w-[900px]">
          <thead><tr><th className="w-8"><input type="checkbox" aria-label="Select all" checked={allSelected(list.map((r) => r.user_id), sel)} onChange={(e) => setSel(e.target.checked ? list.map((r) => r.user_id) : [])} /></th>
            <Th k="full_name">Person</Th><Th k="mandatory_done">Mandatory</Th><Th k="overdue">Overdue</Th><Th k="avg_score">Avg score</Th><Th k="modules_passed">Passed</Th><Th k="xp">XP</Th><Th k="last_active">Last active</Th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.user_id}>
                <td><input type="checkbox" aria-label={`Select ${r.full_name}`} checked={sel.includes(r.user_id)} onChange={(e) => setSel((s) => e.target.checked ? [...s, r.user_id] : s.filter((x) => x !== r.user_id))} /></td>
                <td><Link href={`/team/${r.user_id}`} className="flex items-center gap-3 hover:underline"><Avatar name={r.full_name} size={32} /><span><span className="block font-medium">{r.full_name}</span><span className="block text-xs text-muted">{[r.job_title, r.unit_name].filter(Boolean).join(' · ')}</span></span></Link></td>
                <td className="w-40"><div className="flex items-center gap-2"><Bar value={r.mandatory_total ? (r.mandatory_done / r.mandatory_total) * 100 : 100} tone={r.overdue ? 'danger' : 'success'} /><span className="text-xs tabular-nums">{r.mandatory_done}/{r.mandatory_total}</span></div></td>
                <td>{r.overdue ? <span className="chip bg-danger/10 text-danger">{r.overdue}</span> : r.due_soon ? <span className="chip bg-warning/15 text-warning">{r.due_soon} due soon</span> : <span className="text-muted">—</span>}</td>
                <td className={cn('tabular-nums', (r.avg_score ?? 100) < 70 && 'text-danger')}>{r.avg_score != null ? `${r.avg_score}%` : '—'}</td>
                <td className="tabular-nums">{r.modules_passed}</td>
                <td className="tabular-nums"><span className="flex items-center gap-1">{r.xp.toLocaleString()}{r.streak_days > 2 && <Flame className="h-3.5 w-3.5 text-warning" />}</span></td>
                <td className="text-xs text-muted">{fmtDate(r.last_active)}</td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={8} className="text-center text-muted py-10">No one matches.</td></tr>}
          </tbody>
        </table>
      </div>
      <AssignDialog open={assign} onClose={() => setAssign(false)} people={selectedPeople} units={units} items={items} me={me} onDone={() => { setSel([]); router.refresh(); }} />
    </div>
  );
}
