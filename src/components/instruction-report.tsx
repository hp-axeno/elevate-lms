'use client';
import { useState, type ReactNode } from 'react';
import { CheckCircle2, CircleDashed, HelpCircle, Info, ShieldAlert, XCircle } from 'lucide-react';
import { STATUS_LABEL, type InstructionNote, type InstructionReport, type InstructionStatus } from '@/lib/ai/instruction-report';
import { Tabs } from '@/components/ui';

const ICON: Record<InstructionStatus, typeof Info> = { applied: CheckCircle2, partly: CircleDashed, not_done: XCircle, not_possible: Info, blocked: ShieldAlert };
const TONE: Record<InstructionStatus, string> = { applied: 'text-success', partly: 'text-warning', not_done: 'text-danger', not_possible: 'text-info', blocked: 'text-danger' };

type Tab = 'instructions' | 'rules' | 'settings';

function Row({ n }: { n: InstructionNote }) {
  const unchecked = n.source === 'ai';
  const Icon = unchecked ? HelpCircle : ICON[n.status];
  const tone = unchecked ? 'text-muted' : TONE[n.status];
  return (
    <li className="py-3 flex gap-3 text-sm">
      <Icon className={`h-5 w-5 mt-0.5 shrink-0 ${tone}`} aria-hidden />
      <div className="min-w-0">
        <p><span className="font-medium">{n.title ?? n.instruction}</span>{' '}
          <span className={`inline-block border border-current rounded-brand px-1.5 text-[11px] uppercase tracking-wide font-semibold ${tone}`}>{unchecked ? 'Reported by the AI' : STATUS_LABEL[n.status]}</span></p>
        <p className="text-muted">{n.how}{unchecked ? ' The app cannot check this.' : ''}</p>
      </div>
    </li>
  );
}

/** "How your instructions were used", below the course: instructions, the AI rules check (when given) and the settings, in tabs.
 *  Each thing the author asked for appears once, and what they wrote is quoted once at the top. */
export function InstructionReportCard({ report, rules }: { report: InstructionReport; rules?: { open: number; node: ReactNode } }) {
  const [tab, setTab] = useState<Tab>('instructions');
  const { overview } = report;
  const rows = report.notes.filter((n) => !(n.source === 'checked' && n.status === 'blocked' && !n.title));
  const quotes = [...new Set(rows.filter((n) => n.source === 'checked' && n.title && n.status !== 'blocked').map((n) => n.instruction))];
  // The Quick overview is always reported, even when the author did not ask for it.
  const hasOverviewRow = rows.some((n) => n.title === 'Animated Quick overview');
  const overviewRow: InstructionNote | null = hasOverviewRow ? null : { title: 'Quick overview', instruction: '', source: 'checked',
    status: overview.built ? 'applied' : 'not_done', how: overview.built ? `Built from the course, ${overview.scenes ?? 'several'} screens. Open the Overview tab to watch it.` : `Not built. ${overview.reason ?? ''}`.trim() };
  const list = overviewRow ? [overviewRow, ...rows] : rows;
  return (
    <section className="card mt-4" aria-label="How your instructions were used">
      <Tabs<Tab> className="px-2" value={tab} onChange={setTab} tabs={[
        { id: 'instructions', label: <>Your instructions <span className="chip border border-line ml-1">{list.length}</span></> },
        ...(rules ? [{ id: 'rules' as const, label: <>Rules check <span className={`chip border border-current ml-1 ${rules.open ? 'text-warning' : 'text-success'}`}>{rules.open ? `${rules.open} to review` : 'all checked'}</span></> }] : []),
        { id: 'settings', label: 'Settings used' }]} />
      <div className="p-5">
        {tab === 'instructions' && (
          <>
            {quotes.length > 0 && <p className="text-sm text-muted mb-1">You wrote: {quotes.map((q, i) => <i key={i}>{i ? ' · ' : ''}“{q}”</i>)}</p>}
            <ul className="divide-y divide-line">{list.map((n, i) => <Row key={i} n={n} />)}</ul>
          </>
        )}
        {tab === 'rules' && rules?.node}
        {tab === 'settings' && (
          <div><p className="text-sm text-muted mb-3">What this course was built with.</p>
            <ul className="flex flex-wrap gap-2">{report.settings.map((s) => (
              <li key={s.label} className="inline-flex gap-1.5 items-center border border-line rounded-full px-3 py-1 text-sm"><span className="text-muted">{s.label}</span><span className="font-medium">{s.value}</span></li>))}</ul></div>
        )}
      </div>
    </section>
  );
}
