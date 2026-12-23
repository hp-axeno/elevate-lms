'use client';
import { CheckCircle2, CircleDashed, Info, ShieldAlert, XCircle } from 'lucide-react';
import { STATUS_LABEL, type InstructionReport, type InstructionStatus } from '@/lib/ai/instruction-report';

const ICON: Record<InstructionStatus, typeof Info> = { applied: CheckCircle2, partly: CircleDashed, not_done: XCircle, not_possible: Info, blocked: ShieldAlert };
const TONE: Record<InstructionStatus, string> = { applied: 'text-success', partly: 'text-warning', not_done: 'text-danger', not_possible: 'text-muted', blocked: 'text-danger' };

/** "How your instructions were used": the settings that shaped the course and what happened to each instruction, with the reason when something was not done. */
export function InstructionReportCard({ report }: { report: InstructionReport }) {
  const { overview } = report;
  return (
    <section className="card p-4 space-y-3" aria-label="How your instructions were used">
      <div><h3 className="font-medium">How your instructions were used</h3>
        <p className="text-xs text-muted">What this course was built with, and what happened to each thing you asked for.</p></div>
      <ul className="flex flex-wrap gap-1.5">{report.settings.map((s) => (
        <li key={s.label} className="chip"><span className="text-muted">{s.label}:</span> <span className="font-medium">{s.value}</span></li>))}</ul>
      <div className="text-sm" role="status"><span className="font-medium">Quick overview: </span>
        {overview.built ? <span className="text-success">built{overview.scenes ? ` (${overview.scenes} screens)` : ''}. Open the Overview tab to watch it.</span>
          : <span className="text-muted">not built. {overview.reason}</span>}</div>
      {report.notes.length > 0 && (
        <ul className="divide-y divide-line">{report.notes.map((n, i) => { const Icon = ICON[n.status]; return (
          <li key={i} className="py-2 flex gap-2 text-sm"><Icon className={`h-4 w-4 mt-0.5 shrink-0 ${TONE[n.status]}`} aria-hidden />
            <div className="min-w-0"><p><span className="font-medium">“{n.instruction}”</span> <span className={`text-xs ${TONE[n.status]}`}>· {STATUS_LABEL[n.status]}</span></p>
              <p className="text-muted">{n.how}{n.source === 'ai' ? ' (Reported by the AI, not checked.)' : ''}</p></div></li>); })}</ul>)}
    </section>
  );
}
