import { z } from 'zod';

export const ASSIGN_EMPTY_MESSAGE = 'Select at least one person to assign.';

export const AssignBody = z.object({
  item_type: z.enum(['module', 'catalogue', 'path'], { errorMap: () => ({ message: 'Choose what to assign.' }) }),
  item_id: z.string().uuid('Choose what to assign.'),
  is_mandatory: z.boolean().default(false),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be a valid date.').nullish(),
  reason: z.string().max(500).nullish(),
  target: z.discriminatedUnion('type', [
    z.object({ type: z.literal('users'), user_ids: z.array(z.string().uuid()).min(1, ASSIGN_EMPTY_MESSAGE).max(500, 'Assign to at most 500 people at a time.') }),
    z.object({ type: z.literal('unit'), unit_id: z.string().uuid('Choose a unit.') }),
  ]),
});
export type AssignInput = z.infer<typeof AssignBody>;

/** First human-readable validation message, for a 400 response. */
export function firstIssue(err: z.ZodError): string { return err.issues[0]?.message ?? 'Invalid request.'; }

export const ASSIGN_BUTTON_HINT = 'Select at least one person to assign';
/** Toolbar "Assign" button state — derived from the same selection that drives the row checkboxes. */
export function assignButtonState(selectedCount: number) {
  const disabled = selectedCount === 0;
  return { disabled, title: disabled ? ASSIGN_BUTTON_HINT : `Assign learning to ${selectedCount} ${selectedCount === 1 ? 'person' : 'people'}` };
}

export type AssignTarget = 'selected' | 'unit';
/** Can the dialog's Assign button be pressed? Needs an item and at least one recipient (or a deliberately chosen unit). */
export function assignDialogState(o: { item: string; target: AssignTarget; selectedCount: number; unit: string }) {
  const hasRecipient = o.target === 'selected' ? o.selectedCount > 0 : !!o.unit;
  const helper = !hasRecipient ? (o.target === 'selected' ? 'Select at least one person' : 'Choose a unit') : !o.item ? 'Choose what to assign' : null;
  return { canSubmit: hasRecipient && !!o.item, helper };
}

/** "Select all" is on only when every visible row is selected. */
export function allSelected(visibleIds: string[], selected: string[]) { return visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id)); }
