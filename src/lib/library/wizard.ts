// The Create Learning Path wizard: the steps and the small rules around them (pure, unit-tested).

export const WIZARD_STEPS = [
  { id: 'overview', name: 'Learning Path Overview', short: 'Overview' },
  { id: 'content', name: 'Add Content', short: 'Content' },
  { id: 'assign', name: 'Assign Learners', short: 'Assign' },
  { id: 'review', name: 'Review and Publish', short: 'Review' },
] as const;
export type WizardStepId = (typeof WIZARD_STEPS)[number]['id'];
export const LAST_STEP = WIZARD_STEPS.length - 1;

/** Keeps a step number inside the list (a bad value means the first step). */
export const clampStep = (n: number): number => (Number.isInteger(n) ? Math.max(0, Math.min(LAST_STEP, n)) : 0);
/** Name of the step after this one, or null on the last step. */
export const nextStepName = (step: number): string | null => (step >= LAST_STEP ? null : WIZARD_STEPS[clampStep(step) + 1]!.name);
/** "Step 2 of 4" for screen readers. */
export const stepAnnouncement = (step: number): string => `Step ${clampStep(step) + 1} of ${WIZARD_STEPS.length}: ${WIZARD_STEPS[clampStep(step)]!.name}`;
/** How full each segment of the progress bar is (0 to 1): finished steps are full, the current step is half full, later steps are empty. */
export function segmentFill(step: number): number[] {
  const s = clampStep(step);
  return WIZARD_STEPS.map((_, i) => (i < s ? 1 : i === s ? 0.5 : 0));
}
/** +1 when moving forward and -1 when moving back; used for the slide direction. */
export const direction = (from: number, to: number): 1 | -1 => (to >= from ? 1 : -1);

/** What the user has entered so far. Only used to decide whether closing needs a confirmation. */
export type WizardDraft = { title: string };
export const emptyDraft = (): WizardDraft => ({ title: '' });
export const isDirty = (d: WizardDraft): boolean => d.title.trim().length > 0;
/** Whether Continue is allowed on a step. Later parts add rules (a title, at least one item...). */
export const canContinue = (step: number, d: WizardDraft): boolean => (clampStep(step) === 0 ? d.title.trim().length > 0 : true);
