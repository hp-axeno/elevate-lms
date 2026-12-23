'use client';
import { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { RULE_LABELS, openFindings, type GuardrailReport } from '@/lib/ai/guardrails';
import { Spinner, toast } from '@/components/ui';
import { relTime } from '@/lib/utils';

/** The AI rules check for a generated draft: what was flagged and where. Each finding can be marked as checked once the author has looked at it or fixed it in the editor. */
export function GuardrailPanel({ jobId, report: initial }: { jobId: string; report: GuardrailReport }) {
  const [report, setReport] = useState(initial); const [busy, setBusy] = useState<number | null>(null);
  const open = openFindings(report);

  async function confirm(index: number) {
    setBusy(index);
    try {
      const r = await fetch('/api/ai/report/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jobId, index }) });
      const j = await r.json();
      if (!r.ok) return toast.error(j.error ?? 'Could not confirm this finding');
      setReport(j.report as GuardrailReport);
    } catch (e) { toast.error((e as Error).message || 'Could not confirm this finding'); }
    finally { setBusy(null); }
  }

  if (!report.findings.length) return null;
  return (
    <section className="card p-4 border-warning/40" aria-label="AI rules check">
      <div className="flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-warning mt-0.5 shrink-0" />
        <div className="flex-1">
          <p className="font-medium">{open ? `${open} thing${open > 1 ? 's' : ''} to check before you submit` : 'Everything flagged has been checked'}</p>
          <p className="text-sm text-muted">The AI rules check found the points below. Fix a scene or question in the editor, or confirm the point is fine. Nothing here stops you submitting.</p>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {report.findings.map((f, i) => (
          <li key={i} className="py-2 flex items-start gap-3 text-sm">
            <div className="flex-1 min-w-0">
              <p><span className="font-medium">{RULE_LABELS[f.rule]}</span> <span className="text-muted">· {f.where}</span></p>
              <p className="text-muted break-words">{f.detail}</p>
            </div>
            {f.confirmed
              ? <span className="chip border border-success/40 text-success shrink-0"><CheckCircle2 className="h-3.5 w-3.5" />Checked {relTime(f.confirmed.at)}</span>
              : <button className="btn-outline btn-sm shrink-0" disabled={busy !== null} onClick={() => confirm(i)}>{busy === i ? <Spinner /> : null}Confirm it&apos;s fine</button>}
          </li>
        ))}
      </ul>
      {report.truncated && <p className="text-xs text-muted mt-2">Only the first {report.findings.length} points are shown.</p>}
    </section>
  );
}
