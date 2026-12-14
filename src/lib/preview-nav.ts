// Pure helpers for the studio preview: stepping through scenes (then the quiz) and checking quiz answers on the author's screen.
// The answer check mirrors public.grade_answer in the database, so authors see what learners will see.
import type { Question } from './types';

export type PreviewPos = { sel: number; quizView: boolean };

/** Move one step forward (+1) or back (-1): scene 1, 2, … then the quiz (only when there are questions). Stays put at either end. */
export function stepPreview(pos: PreviewPos, d: 1 | -1, sceneCount: number, hasQuiz: boolean): PreviewPos {
  if (sceneCount <= 0) return pos;
  const last = sceneCount - 1;
  if (pos.quizView) return d < 0 ? { sel: last, quizView: false } : pos;
  if (d < 0) return { sel: Math.max(0, pos.sel - 1), quizView: false };
  if (pos.sel < last) return { sel: pos.sel + 1, quizView: false };
  return hasQuiz ? { sel: last, quizView: true } : pos;
}

/** True when a response matches the question's key, using the same rules as the database. */
export function gradeLocal(q: Pick<Question, 'type' | 'correct'>, response: unknown): boolean {
  if (response === null || response === undefined) return false;
  const key = q.correct;
  if (q.type === 'multi') {
    const a = Array.isArray(key) ? key.map(String).sort() : [];
    const b = Array.isArray(response) ? (response as unknown[]).map(String).sort() : [];
    return a.length === b.length && a.every((x, i) => x === b[i]);
  }
  if (q.type === 'match') return !!response && typeof response === 'object' && !Array.isArray(response) && JSON.stringify(sortKeys(key)) === JSON.stringify(sortKeys(response));
  if (q.type === 'ordering') return JSON.stringify(key) === JSON.stringify(response);
  const given = Array.isArray(response) ? response[0] : response;
  const want = Array.isArray(key) ? key[0] : key;
  return given !== undefined && want !== undefined && String(given) === String(want);
}
const sortKeys = (o: unknown) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : o);

/** The scene list starts collapsed. It is shown only when the author opened it and that choice was saved ('0' = expanded). */
export const SCENE_LIST_KEY = 'studio.sceneList.collapsed';
export const readCollapsed = (raw: string | null | undefined): boolean => raw !== '0';
