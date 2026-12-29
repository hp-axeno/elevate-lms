'use client';
import { AlertTriangle, CheckCircle2, ChevronDown, Info, XCircle } from 'lucide-react';
import { LIMITS_NOTE, type Check, type ValidationReport } from '@/lib/scorm/validate';

const std = (r: ValidationReport) => (r.version ? ` (SCORM ${r.version === '2004' ? '2004' : '1.2'})` : '');

function Banner({ report }: { report: ValidationReport }) {
  const { verdict, counts } = report;
  const [Icon, tone, head, sub] = verdict === 'pass'
    ? [CheckCircle2, 'text-success border-success/40', `No problems found${std(report)}`, `${counts.passed} checks passed. This package can be imported.`]
    : verdict === 'warnings'
      ? [AlertTriangle, 'text-warning border-warning/40', `Can be imported, with ${counts.warnings} warning${counts.warnings > 1 ? 's' : ''}${std(report)}`, 'Read the warnings below. They may affect how the course behaves in an LMS.']
      : [XCircle, 'text-danger border-danger/40', `Cannot be imported: ${counts.errors} problem${counts.errors > 1 ? 's' : ''}${std(report)}`, 'Fix the problems below and choose the package again.'];
  return <div className={`flex gap-3 border rounded-brand p-3 ${tone}`} role="status"><Icon className="h-5 w-5 shrink-0 mt-0.5" aria-hidden /><div><p className="font-medium">{head}</p><p className="text-sm text-muted">{sub}</p></div></div>;
}

function Item({ c }: { c: Check }) {
  const Icon = c.level === 'error' ? XCircle : c.level === 'warning' ? AlertTriangle : Info;
  const tone = c.level === 'error' ? 'text-danger' : c.level === 'warning' ? 'text-warning' : 'text-muted';
  return (
    <li className="py-3 flex gap-3 text-sm"><Icon className={`h-5 w-5 shrink-0 mt-0.5 ${tone}`} aria-hidden />
      <div className="min-w-0"><p className="font-medium">{c.title}</p><p className="text-muted">{c.detail}</p>{c.fix && <p className="mt-1"><span className="font-medium">How to fix: </span>{c.fix}</p>}</div></li>
  );
}

/** The result of checking a SCORM zip: a one-line verdict, then problems and warnings with plain-language fixes, and the checks that passed. */
export function ScormCheckReport({ report }: { report: ValidationReport }) {
  const problems = report.checks.filter((c) => c.level === 'error'); const warnings = report.checks.filter((c) => c.level === 'warning');
  const notes = report.checks.filter((c) => c.level === 'info'); const passed = report.checks.filter((c) => c.level === 'ok');
  return (
    <section className="space-y-3" aria-label="Package check">
      <Banner report={report} />
      {(problems.length > 0 || warnings.length > 0 || notes.length > 0) && <ul className="divide-y divide-line">{[...problems, ...warnings, ...notes].map((c) => <Item key={c.id + c.title} c={c} />)}</ul>}
      {passed.length > 0 && (
        <details className="text-sm"><summary className="cursor-pointer text-muted inline-flex items-center gap-1"><ChevronDown className="h-4 w-4" />{passed.length} checks passed</summary>
          <ul className="mt-2 space-y-1.5">{passed.map((c) => <li key={c.id} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-success" aria-hidden /><span><span className="font-medium">{c.title}.</span> <span className="text-muted">{c.detail}</span></span></li>)}</ul></details>
      )}
      <p className="text-xs text-muted">{LIMITS_NOTE}</p>
    </section>
  );
}
