/** Part 3 of the Learning Content prototype: the wizard shell and its step rules. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { canContinue, clampStep, direction, emptyDraft, isDirty, LAST_STEP, nextStepName, segmentFill, stepAnnouncement, WIZARD_STEPS } from '@/lib/library/wizard';
const src = (f: string) => readFileSync(f, 'utf8');

describe('wizard steps', () => {
  it('has the four steps in order', () => { expect(WIZARD_STEPS.map((s) => s.name)).toEqual(['Learning Path Overview', 'Add Content', 'Assign Learners', 'Review and Publish']); expect(LAST_STEP).toBe(3); });
  it('clampStep keeps a step inside the list and treats bad values as the first step', () => {
    expect(clampStep(2)).toBe(2); expect(clampStep(-4)).toBe(0); expect(clampStep(99)).toBe(3);
    for (const v of [NaN, 1.5, Infinity]) expect(clampStep(v)).toBe(0);
  });
  it('names the next step, and none after the last', () => { expect(nextStepName(0)).toBe('Add Content'); expect(nextStepName(2)).toBe('Review and Publish'); expect(nextStepName(3)).toBeNull(); });
  it('announces "Step N of 4: name"', () => { expect(stepAnnouncement(0)).toBe('Step 1 of 4: Learning Path Overview'); expect(stepAnnouncement(3)).toBe('Step 4 of 4: Review and Publish'); });
  it('progress segments: finished full, current half, later empty', () => {
    expect(segmentFill(0)).toEqual([0.5, 0, 0, 0]); expect(segmentFill(2)).toEqual([1, 1, 0.5, 0]); expect(segmentFill(3)).toEqual([1, 1, 1, 0.5]);
  });
  it('slide direction follows forward and back', () => { expect(direction(0, 1)).toBe(1); expect(direction(2, 1)).toBe(-1); expect(direction(1, 1)).toBe(1); });
  it('dirty only when something was entered; Continue on step 1 needs a title', () => {
    expect(isDirty(emptyDraft())).toBe(false); expect(isDirty({ title: '   ' })).toBe(false); expect(isDirty({ title: 'Safety' })).toBe(true);
    expect(canContinue(0, emptyDraft())).toBe(false); expect(canContinue(0, { title: 'x' })).toBe(true); expect(canContinue(1, emptyDraft())).toBe(true);
  });
});

describe('wizard screen', () => {
  const w = src('src/components/path-wizard/wizard-shell.tsx'); const page = src('src/app/(app)/studio/paths/new/page.tsx'); const shell = src('src/components/library/library-shell.tsx');
  it('needs content.create and saves nothing', () => { expect(page).toContain("requirePerm('content.create')"); expect(w).not.toContain('supabase'); expect(w).not.toContain('fetch('); });
  it('has the top bar: close, title, step name, Next label, Back and Continue or Publish', () => {
    for (const t of ['aria-label="Close"', 'Create Learning Path', 'Step {step + 1}:', 'Next: {next}', 'aria-label="Back"', "last ? 'Publish' : 'Continue'"]) expect(w).toContain(t);
  });
  it('has a four-part progress bar with an accessible name', () => { expect(w).toContain('role="progressbar"'); expect(w).toContain('grid-cols-4'); expect(w).toContain('stepAnnouncement(step)'); });
  it('asks before discarding a draft, with Esc as well', () => { expect(w).toMatch(/isDirty\(draft\) && !\(await confirm\(/); expect(w).toContain("e.key === 'Escape'"); });
  it('animates with a fade only when the person prefers reduced motion', () => { expect(w).toContain('useReducedMotion'); expect(w).toContain('AnimatePresence'); });
  it('is opened from the Learning Path card in the Create new content chooser', () => { expect(shell).toContain("router.push('/studio/paths/new')"); });
  it('uses the shared confirm dialog and no native select', () => { expect(w).toContain('useConfirm'); expect(w).not.toMatch(/<select\b/); });
});
