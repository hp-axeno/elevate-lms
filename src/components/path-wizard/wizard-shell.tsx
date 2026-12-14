'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X, ChevronLeft } from 'lucide-react';
import { toast, useConfirm } from '@/components/ui';
import { WIZARD_STEPS, LAST_STEP, canContinue, clampStep, direction, emptyDraft, isDirty, nextStepName, segmentFill, stepAnnouncement } from '@/lib/library/wizard';

/** Full-screen Create Learning Path wizard (prototype: nothing is saved). The step contents arrive in the next parts. */
export function WizardShell() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { confirm, node } = useConfirm();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(emptyDraft());
  const dir = useRef<1 | -1>(1);
  const go = (to: number) => { const t = clampStep(to); dir.current = direction(step, t); setStep(t); };
  const next = nextStepName(step);
  const last = step === LAST_STEP;

  async function close() {
    if (isDirty(draft) && !(await confirm('Discard this draft? What you entered so far will be lost.', true))) return;
    router.push('/studio/library');
  }
  const closeRef = useRef(close); closeRef.current = close;
  // Esc closes, with the same unsaved-changes question. The confirm dialog handles its own Esc first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role=dialog],[role=listbox],[role=menu]')) closeRef.current(); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);
  // The step name is announced when it changes.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); }, [step]);

  function onContinue() {
    if (!canContinue(step, draft)) { toast.error('Give your learning path a title to continue.'); return; }
    if (last) { toast.info('This is a design prototype, so nothing was published or saved.'); return; }
    go(step + 1);
  }
  const fill = segmentFill(step);
  const slide = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : {
    initial: { opacity: 0, x: 40 * dir.current }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -40 * dir.current },
  };

  return (
    <div className="fixed inset-0 z-[900] flex flex-col bg-page text-ink">
      <header className="relative shrink-0 border-b border-line bg-card" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="flex h-14 items-center justify-between gap-3 px-3 sm:grid sm:grid-cols-[1fr_auto_1fr] md:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={close} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-brand bg-ink/5 hover:bg-ink/10"><X className="h-4 w-4" /></button>
            <span className="truncate text-sm font-medium">Create Learning Path</span>
          </div>
          <p className="hidden sm:block truncate text-sm" aria-hidden><span className="text-muted">Step {step + 1}:</span> <span className="font-medium">{WIZARD_STEPS[step]!.name}</span></p>
          <div className="flex items-center justify-end gap-2">
            {next && <span className="hidden lg:block truncate text-[13px] text-muted">Next: {next}</span>}
            {step > 0 && <button type="button" onClick={() => go(step - 1)} aria-label="Back" title="Back" className="grid h-8 w-8 place-items-center rounded-brand border border-line hover:bg-ink/5"><ChevronLeft className="h-4 w-4" /></button>}
            <button type="button" onClick={onContinue} className="btn-primary btn-sm">{last ? 'Publish' : 'Continue'}</button>
          </div>
        </div>
        <p className="px-3 pb-2 text-xs text-muted sm:hidden" aria-hidden>Step {step + 1}: {WIZARD_STEPS[step]!.name}</p>
        <div className="grid grid-cols-4 gap-1 px-0" role="progressbar" aria-label={stepAnnouncement(step)} aria-valuemin={1} aria-valuemax={WIZARD_STEPS.length} aria-valuenow={step + 1}>
          {fill.map((f, i) => <span key={WIZARD_STEPS[i]!.id} className="h-1 bg-ink/10"><span className="block h-full bg-accent transition-[width] duration-300" style={{ width: `${f * 100}%` }} /></span>)}
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          <motion.section key={step} {...slide} transition={{ duration: reduce ? 0.01 : 0.25, ease: 'easeOut' }} className="mx-auto w-full max-w-[640px] px-4 py-8 md:py-12" aria-labelledby="wizard-step-title">
            <h1 id="wizard-step-title" ref={headingRef} tabIndex={-1} className="sr-only outline-none">{stepAnnouncement(step)}</h1>
            {step === 0 && (
              <div className="space-y-4">
                <label className="block"><span className="sr-only">Learning path title</span>
                  <input value={draft.title} onChange={(e) => setDraft({ title: e.target.value })} placeholder="What is this learning path?" className="w-full border-0 bg-transparent p-0 font-heading text-2xl font-medium md:text-3xl outline-none placeholder:text-muted/60 focus:ring-0" /></label>
                <p className="text-sm text-muted">The thumbnail, category, duration, trainer, language and description arrive in the next part of the prototype.</p>
              </div>
            )}
            {step > 0 && <p className="text-sm text-muted">{WIZARD_STEPS[step]!.name}: this step arrives in a later part of the prototype.</p>}
          </motion.section>
        </AnimatePresence>
      </main>
      {node}
    </div>
  );
}
