// Small helpers for writing the JLR courses. Content is hand-written from the JLR documents the owner supplied (see each course's `sources`).
import type { Question, Scene } from '../../src/lib/types';

export const LOGO = '/brand/jlr-logo.png';
export const cards = (list: [string, string][]) => list.map(([front, back], i) => ({ id: `k${i + 1}`, front, back }));
/** A required question that has no right answer (a confidence check). Any answer unlocks Next and shows a short note. */
export const poll = (id: string, title: string, prompt: string, options: [text: string, note: string][]): Scene => ({
  id, type: 'knowledge_check', title, required: true, animation: 'rise',
  check: { prompt, options: options.map(([text, feedback], i) => ({ id: `o${i}`, text, feedback })) },
});
/** A required quick check: any answer unlocks Next, and the panel explains why the answer is right or wrong. */
export const check = (id: string, title: string, ref: string, prompt: string, options: [text: string, why: string, correct?: boolean][]): Scene => ({
  id, type: 'knowledge_check', title, required: true, animation: 'rise', source_ref: ref,
  check: { prompt, options: options.map(([text, feedback, correct], i) => ({ id: `o${i}`, text, feedback, ...(correct ? { correct: true } : {}) })) },
});
/** A required "What would you do?" scene with consequences. */
export const scenario = (id: string, title: string, ref: string, situation: string, choices: [text: string, consequence: string, best?: boolean][]): Scene => ({
  id, type: 'scenario', title, required: true, animation: 'rise', source_ref: ref, body: situation,
  choices: choices.map(([text, feedback, best], i) => ({ id: `c${i}`, text, feedback, ...(best ? { best: true } : {}) })),
});

export const mcq = (id: string, prompt: string, ref: string, opts: string[], correct: number, explanation: string): Question =>
  ({ id, type: 'mcq', prompt, options: opts.map((text, i) => ({ id: `o${i}`, text })), correct: [`o${correct}`], explanation, points: 10, time_sec: 30, source_ref: ref });
export const multi = (id: string, prompt: string, ref: string, opts: string[], correct: number[], explanation: string): Question =>
  ({ id, type: 'multi', prompt, options: opts.map((text, i) => ({ id: `o${i}`, text })), correct: correct.map((c) => `o${c}`), explanation, points: 15, time_sec: 45, source_ref: ref });
export const tf = (id: string, prompt: string, ref: string, isTrue: boolean, explanation: string): Question =>
  ({ id, type: 'true_false', prompt, options: [{ id: 'o0', text: 'True' }, { id: 'o1', text: 'False' }], correct: [isTrue ? 'o0' : 'o1'], explanation, points: 10, time_sec: 20, source_ref: ref });
export const scen = (id: string, prompt: string, ref: string, opts: string[], correct: number, explanation: string): Question => ({ ...mcq(id, prompt, ref, opts, correct, explanation), type: 'scenario', points: 15, time_sec: 45 });
export const match = (id: string, prompt: string, ref: string, pairs: [string, string][], explanation: string): Question =>
  ({ id, type: 'match', prompt, left_options: pairs.map(([l], i) => ({ id: `l${i + 1}`, text: l })), right_options: pairs.map(([, r], i) => ({ id: `r${i + 1}`, text: r })),
    correct: Object.fromEntries(pairs.map((_, i) => [`l${i + 1}`, `r${i + 1}`])), explanation, points: 20, time_sec: 60, source_ref: ref });
export const order = (id: string, prompt: string, ref: string, steps: string[], explanation: string): Question =>
  ({ id, type: 'ordering', prompt, options: steps.map((text, i) => ({ id: `o${i + 1}`, text })), correct: steps.map((_, i) => `o${i + 1}`), explanation, points: 20, time_sec: 60, source_ref: ref });
export const withTopic = (qs: Question[], topic: string) => qs.map((q) => ({ ...q, topic }));
