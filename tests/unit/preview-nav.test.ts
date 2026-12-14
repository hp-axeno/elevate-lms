import { describe, expect, it } from 'vitest';
import { gradeLocal, readCollapsed, stepPreview } from '@/lib/preview-nav';

describe('stepPreview', () => {
  it('walks through the scenes then the quiz, and stays put at both ends', () => {
    let p = { sel: 0, quizView: false };
    expect(stepPreview(p, -1, 3, true)).toEqual({ sel: 0, quizView: false });
    p = stepPreview(p, 1, 3, true); expect(p).toEqual({ sel: 1, quizView: false });
    p = stepPreview(p, 1, 3, true); expect(p).toEqual({ sel: 2, quizView: false });
    p = stepPreview(p, 1, 3, true); expect(p).toEqual({ sel: 2, quizView: true });
    expect(stepPreview(p, 1, 3, true)).toEqual(p);
    expect(stepPreview(p, -1, 3, true)).toEqual({ sel: 2, quizView: false });
  });
  it('has no quiz step when there are no questions', () => {
    expect(stepPreview({ sel: 2, quizView: false }, 1, 3, false)).toEqual({ sel: 2, quizView: false });
  });
  it('does nothing with no scenes', () => {
    expect(stepPreview({ sel: 0, quizView: false }, 1, 0, true)).toEqual({ sel: 0, quizView: false });
  });
});

describe('gradeLocal (same rules as grade_answer)', () => {
  it('single answer', () => {
    expect(gradeLocal({ type: 'mcq', correct: ['o1'] }, 'o1')).toBe(true);
    expect(gradeLocal({ type: 'mcq', correct: ['o1'] }, ['o1'])).toBe(true);
    expect(gradeLocal({ type: 'true_false', correct: ['o2'] }, 'o1')).toBe(false);
    expect(gradeLocal({ type: 'mcq', correct: ['o1'] }, null)).toBe(false);
  });
  it('multi ignores order', () => {
    expect(gradeLocal({ type: 'multi', correct: ['a', 'b'] }, ['b', 'a'])).toBe(true);
    expect(gradeLocal({ type: 'multi', correct: ['a', 'b'] }, ['a'])).toBe(false);
  });
  it('match ignores key order; ordering does not', () => {
    expect(gradeLocal({ type: 'match', correct: { l1: 'r1', l2: 'r2' } }, { l2: 'r2', l1: 'r1' })).toBe(true);
    expect(gradeLocal({ type: 'match', correct: { l1: 'r1' } }, { l1: 'r2' })).toBe(false);
    expect(gradeLocal({ type: 'ordering', correct: ['a', 'b'] }, ['a', 'b'])).toBe(true);
    expect(gradeLocal({ type: 'ordering', correct: ['a', 'b'] }, ['b', 'a'])).toBe(false);
  });
});

describe('readCollapsed', () => {
  it('is collapsed unless the author saved "expanded"', () => {
    expect(readCollapsed(null)).toBe(true); expect(readCollapsed(undefined)).toBe(true); expect(readCollapsed('1')).toBe(true); expect(readCollapsed('junk')).toBe(true);
    expect(readCollapsed('0')).toBe(false);
  });
});
