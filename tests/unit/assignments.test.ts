import { describe, expect, it } from 'vitest';
import { ASSIGN_EMPTY_MESSAGE, AssignBody, allSelected, assignButtonState, assignDialogState, firstIssue } from '@/lib/assignments';

const ID = '3f2b8c1e-4d5a-4e6f-8a7b-9c0d1e2f3a4b'; const ID2 = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const base = { item_type: 'module', item_id: ID, is_mandatory: false };

describe('team Assign button', () => {
  it('is disabled with 0 selected, with an explanation', () => {
    const s = assignButtonState(0); expect(s.disabled).toBe(true); expect(s.title).toBe('Select at least one person to assign');
  });
  it('becomes enabled after ticking one row, and disabled again after unticking', () => {
    let sel: string[] = []; expect(assignButtonState(sel.length).disabled).toBe(true);
    sel = [...sel, ID]; expect(assignButtonState(sel.length).disabled).toBe(false);
    sel = sel.filter((x) => x !== ID); expect(assignButtonState(sel.length).disabled).toBe(true);
  });
  it('"Select all" enables it and reflects in the header checkbox', () => {
    const visible = [ID, ID2]; expect(allSelected(visible, [])).toBe(false);
    expect(allSelected(visible, [ID])).toBe(false); expect(allSelected(visible, visible)).toBe(true);
    expect(assignButtonState(visible.length).disabled).toBe(false); expect(allSelected([], [])).toBe(false);
  });
});

describe('Assign dialog', () => {
  it('Assign is disabled with 0 recipients and says why', () => {
    const st = assignDialogState({ item: ID, target: 'selected', selectedCount: 0, unit: '' });
    expect(st.canSubmit).toBe(false); expect(st.helper).toBe('Select at least one person');
  });
  it('needs a course AND a recipient', () => {
    expect(assignDialogState({ item: '', target: 'selected', selectedCount: 2, unit: '' }).canSubmit).toBe(false);
    expect(assignDialogState({ item: ID, target: 'selected', selectedCount: 2, unit: '' }).canSubmit).toBe(true);
  });
  it('whole unit only counts once a unit is deliberately chosen', () => {
    expect(assignDialogState({ item: ID, target: 'unit', selectedCount: 0, unit: '' }).canSubmit).toBe(false);
    expect(assignDialogState({ item: ID, target: 'unit', selectedCount: 0, unit: ID2 }).canSubmit).toBe(true);
  });
});

describe('assign API validation (server-side guard)', () => {
  it('rejects an empty recipient list with a clear message', () => {
    const p = AssignBody.safeParse({ ...base, target: { type: 'users', user_ids: [] } });
    expect(p.success).toBe(false); if (!p.success) expect(firstIssue(p.error)).toBe(ASSIGN_EMPTY_MESSAGE);
  });
  it('rejects a missing target and malformed ids', () => {
    expect(AssignBody.safeParse({ ...base }).success).toBe(false);
    expect(AssignBody.safeParse({ ...base, target: { type: 'users', user_ids: ['nope'] } }).success).toBe(false);
    expect(AssignBody.safeParse({ ...base, item_id: 'x', target: { type: 'users', user_ids: [ID] } }).success).toBe(false);
  });
  it('accepts people or a unit', () => {
    expect(AssignBody.safeParse({ ...base, target: { type: 'users', user_ids: [ID, ID2] } }).success).toBe(true);
    expect(AssignBody.safeParse({ ...base, target: { type: 'unit', unit_id: ID } }).success).toBe(true);
  });
});
