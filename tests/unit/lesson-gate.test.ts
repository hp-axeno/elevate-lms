import { describe, expect, it } from 'vitest';
import { isLocked, whyText } from '../../src/lib/lesson-gate';
import { RUNTIME_JS } from '../../src/lib/explainer/runtime';

describe('isLocked', () => {
  const kc = { id: 's1', type: 'knowledge_check' as const, required: true };
  it('locks a required check until it is answered, then opens for any answer', () => {
    expect(isLocked(kc, new Set())).toBe(true);
    expect(isLocked(kc, new Set(['s1']))).toBe(false);
  });
  it('locks required scenarios too', () => { expect(isLocked({ id: 's2', type: 'scenario', required: true }, new Set())).toBe(true); });
  it('never locks scenes that are not required or not a question', () => {
    expect(isLocked({ id: 's3', type: 'knowledge_check' }, new Set())).toBe(false);
    expect(isLocked({ id: 's4', type: 'bullets', required: true }, new Set())).toBe(false);
    expect(isLocked(undefined, new Set())).toBe(false);
  });
  it('remembers answers per scene', () => { expect(isLocked(kc, new Set(['other']))).toBe(true); });
});

describe('whyText', () => {
  const opts = [{ text: 'A', correct: true, feedback: 'Because A.' }, { text: 'B', feedback: 'B is wrong.' }, { text: 'C' }];
  const ids = ['a', 'b', 'c'];
  it('explains a right answer', () => { expect(whyText(opts, 'a', ids)).toEqual({ verdict: 'right', lines: ['Because A.'] }); });
  it('explains a wrong answer and names the best one', () => {
    const w = whyText(opts, 'b', ids); expect(w.verdict).toBe('wrong'); expect(w.lines[0]).toBe('B is wrong.'); expect(w.lines[1]).toContain('The best answer: A'); expect(w.lines[1]).toContain('Because A.');
  });
  it('has a fallback when an option has no feedback, and survives an unknown id', () => {
    expect(whyText(opts, 'c', ids).lines[0]).toBe('That is not the best answer.');
    expect(whyText(opts, 'zzz', ids)).toEqual({ verdict: 'wrong', lines: [] });
  });
});

describe('quick overview voice-over', () => {
  it('starts with voice-over on (the speaker button is a mute), when the browser can speak', () => {
    expect(RUNTIME_JS).toContain('voiceOn = true');
    expect(RUNTIME_JS).toContain("'aria-label': 'Voice-over (on)'");
  });
});
