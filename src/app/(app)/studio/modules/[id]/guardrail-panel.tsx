'use client';
import { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { RULE_LABELS, openFindings, type GuardrailReport } from '@/lib/ai/guardrails';
import { groupFindings } from '@/lib/ai/finding-groups';
import type { InstructionReport } from '@/lib/ai/instruction-report';
import { InstructionReportCard } from '@/components/instruction-report';
import { Spinner, toast } from '@/components/ui';
import { relTime } from '@/lib/utils';

/** The list of AI rules check points. The same point found in several places is shown once, with every place, and can be confirmed in one click. */
function RulesList({ jobId, report, onReport }: { jobId: string; report: GuardrailReport; onReport: (r: GuardrailReport) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const groups = groupFindings(report.findings);

  /** Confirms the given findings one after another; stops at the first failure and keeps what was saved. */
  async function confirm(key: string, indexes: number[]) {
    setBusy(key);
    try {
      for (const index of indexes) {
        const r = await fetch('/api/ai/report/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jobId, index }) });
        const j = await r.json();
        if (!r.ok) return toast.error(j.error ?? 'Could not confirm this finding');
        onReport(j.report as GuardrailReport);
      }
    } catch (e) { toast.error((e as Error).message || 'Could not confirm this finding'); }
    finally { setBusy(null); }
  }

  return (
    <div>
      <p className="text-sm text-muted mb-1">The AI rules check found the points below. Fix a scene or question in the editor, or confirm the point is fine. Nothing here stops you submitting.</p>
      <ul className="divide-y divide-line">
        {groups.map((g) => {
          const key = `${g.rule}|${g.detail}`; const pending = g.indexes.filter((i) => !report.findings[i]!.confirmed);
          const done = report.findings[g.indexes[0]!]!.confirmed;
          return (
            <li key={key} className="py-3 flex items-start gap-3 text-sm">
              <div className="flex-1 min-w-0">
                <p><span className="font-medium">{RULE_LABELS[g.rule]}</span>{g.indexes.length > 1 && <span className="ml-2 inline-block border border-current rounded-brand px-1.5 text-[11px] uppercase tracking-wide font-semibold text-warning">{g.indexes.length} places</span>}</p>
                <p className="text-muted break-words">{g.detail}</p>
                <p className="mt-2 flex flex-wrap gap-1.5">{g.wheres.map((w) => <span key={w} className="border border-line rounded-full px-2.5 py-0.5 text-xs">{w}</span>)}</p>
              </div>
              {pending.length === 0
                ? <span className="chip border border-success/40 text-success shrink-0"><CheckCircle2 className="h-3.5 w-3.5" />Checked{done ? ` ${relTime(done.at)}` : ''}</span>
                : <button className="btn-outline btn-sm shrink-0" disabled={busy !== null} onClick={() => confirm(key, pending)}>{busy === key ? <Spinner /> : null}{pending.length > 1 ? `Confirm all ${pending.length}` : 'Confirm it\u2019s fine'}</button>}
            </li>
          );
        })}
      </ul>
      {report.truncated && <p className="text-xs text-muted mt-2">Only the first {report.findings.length} points are shown.</p>}
    </div>
  );
}

/** The AI rules check for a generated draft, as a card of its own (used when the draft has no instruction report, such as courses made before it existed). */
export function GuardrailPanel({ jobId, report, onReport }: { jobId: string; report: GuardrailReport; onReport: (r: GuardrailReport) => void }) {
  const open = openFindings(report);
  if (!report.findings.length) return null;
  return (
    <section className="card p-4 mt-4 border-warning/40" aria-label="AI rules check">
      <div className="flex items-start gap-3 mb-2"><ShieldAlert className="h-5 w-5 text-warning mt-0.5 shrink-0" />
        <p className="font-medium">{open ? `${open} thing${open > 1 ? 's' : ''} to check before you submit` : 'Everything flagged has been checked'}</p></div>
      <RulesList jobId={jobId} report={report} onReport={onReport} />
    </section>
  );
}

/** Everything the AI builder tells the author about a draft, placed below the course: the instruction report with the rules check as its second tab. */
export function DraftChecks({ jobId, report: initial, instructionReport }: { jobId: string; report: GuardrailReport | null; instructionReport: InstructionReport | null }) {
  const [report, setReport] = useState(initial);
  const hasFindings = !!report && report.findings.length > 0;
  if (!instructionReport) return report && hasFindings ? <GuardrailPanel jobId={jobId} report={report} onReport={setReport} /> : null;
  return <InstructionReportCard report={instructionReport} rules={hasFindings ? { open: openFindings(report!), node: <RulesList jobId={jobId} report={report!} onReport={setReport} /> } : undefined} />;
}
