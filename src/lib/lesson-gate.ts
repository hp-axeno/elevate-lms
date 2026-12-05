// Required checks: a knowledge_check or scenario scene with `required: true` keeps Next locked until the learner has answered it.
// Any answer unlocks it (right or wrong); the scene's feedback then explains why.
import type { Scene } from './types';

const GATED = new Set(['knowledge_check', 'scenario']);

/** True while the learner still has to answer this scene before moving on. */
export function isLocked(scene: Pick<Scene, 'id' | 'type' | 'required'> | undefined, answered: ReadonlySet<string>): boolean {
  return !!scene && !!scene.required && GATED.has(scene.type) && !answered.has(scene.id);
}

/** What to show for a required check after the learner has picked an option: why the pick is right or wrong. */
export function whyText(opts: { text: string; correct?: boolean; feedback?: string }[], pickedId: string, ids: string[]): { verdict: 'right' | 'wrong' | 'info'; lines: string[] } {
  const i = ids.indexOf(pickedId); const picked = opts[i];
  if (!picked) return { verdict: 'wrong', lines: [] };
  // A confidence check or poll has no right answer: just show the note for what was picked.
  if (!opts.some((o) => o.correct)) return { verdict: 'info', lines: [picked.feedback || 'Thanks for answering.'] };
  if (picked.correct) return { verdict: 'right', lines: [picked.feedback || 'That is the best answer.'] };
  const best = opts.find((o) => o.correct);
  const lines = [picked.feedback || 'That is not the best answer.'];
  if (best) lines.push(`The best answer: ${best.text}${best.feedback ? ` ${best.feedback}` : ''}`);
  return { verdict: 'wrong', lines };
}
