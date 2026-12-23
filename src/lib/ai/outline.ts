// A quick estimate of what a generated course will contain, shown beside the AI form.
// It only uses the author's choices (length, quiz size, interactive scenes, bonus XP): it never calls the AI,
// and real scene titles come from the document. Keep LENGTHS in step with SCENE_TARGET in generate.ts (a test checks this).

export type LengthKey = 'short' | 'standard' | 'long';
export const LENGTHS: { key: LengthKey; label: string; scenes: number; minutes: number; questions: number }[] = [
  { key: 'short', label: 'Short', scenes: 7, minutes: 5, questions: 6 },
  { key: 'standard', label: 'Standard', scenes: 14, minutes: 15, questions: 12 },
  { key: 'long', label: 'In depth', scenes: 22, minutes: 25, questions: 15 },
];

export type OutlineInput = { length: LengthKey; questionCount: number; interactive: boolean; bonusXp: number };
export type OutlineItem = { label: string; scenes: number; minutes: number };
export type Outline = { items: OutlineItem[]; scenes: number; minutes: number };

const clampInt = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? Math.round(n) : lo));

export function estimateOutline(input: OutlineInput): Outline {
  const spec = LENGTHS.find((l) => l.key === input.length) ?? LENGTHS[1]!;
  const questions = clampInt(input.questionCount, 0, 30);
  const quizMin = questions ? Math.max(1, Math.round(questions * 0.25)) : 0;
  const interactiveScenes = input.interactive ? 3 : 0; // flip cards, step-by-step, knowledge check
  const core = Math.max(1, spec.scenes - 3 - interactiveScenes); // 3 = welcome, scenario, recap
  const perScene = Math.max(0.5, (spec.minutes - quizMin) / spec.scenes);
  const block = (label: string, scenes: number): OutlineItem => ({ label, scenes, minutes: Math.max(1, Math.round(scenes * perScene)) });

  const items: OutlineItem[] = [block('Welcome and why it matters', 1), block(`Core concepts · ${core} ${core === 1 ? 'scene' : 'scenes'}`, core)];
  if (input.interactive) items.push(block('Flip cards for key terms', 1), block('Step-by-step process', 1), block('Knowledge check', 1));
  items.push(block('Scenario: a realistic situation', 1), block('Recap', 1));
  if (questions) items.push({ label: `Quiz · ${questions} ${questions === 1 ? 'question' : 'questions'}`, scenes: 0, minutes: quizMin });
  if (input.bonusXp > 0) items.push({ label: `Completion + ${clampInt(input.bonusXp, 0, 1000)} XP`, scenes: 0, minutes: 0 });
  return { items, scenes: items.reduce((a, i) => a + i.scenes, 0), minutes: items.reduce((a, i) => a + i.minutes, 0) };
}
