// A case study inside a generated course: a short run of ordinary scenes (situation, decisions, outcome, lessons).
// Nothing new is needed in the player or editor: it uses text, scenario, callout and bullets scenes.
// The case is illustrative and built only from the course's own source documents.
import type { Scene } from '../types';

export type CaseLength = 'short' | 'standard' | 'long';
export type CaseStep = { kind: 'situation' | 'decision' | 'outcome' | 'lessons'; type: 'text' | 'scenario' | 'callout' | 'bullets'; title: string };

const SITUATION = 'Case study: the situation';
const LESSONS = 'Case study: lessons';

/** The scenes of the case study, in order. A Short course gets a compact three-scene version. */
export function caseStudyPlan(length: CaseLength): CaseStep[] {
  const decisions = length === 'short' ? 1 : length === 'standard' ? 2 : 3;
  const steps: CaseStep[] = [{ kind: 'situation', type: 'text', title: SITUATION }];
  for (let i = 1; i <= decisions; i++) steps.push({ kind: 'decision', type: 'scenario', title: `Case study: decision ${i}` });
  if (length === 'short') steps.push({ kind: 'outcome', type: 'callout', title: 'Case study: what happened and what to learn' });
  else steps.push({ kind: 'outcome', type: 'callout', title: 'Case study: what happened' }, { kind: 'lessons', type: 'bullets', title: LESSONS });
  return steps;
}
export const caseStudySceneCount = (length: CaseLength) => caseStudyPlan(length).length;
export const isCaseStudyScene = (s: { title?: string }) => /^case study\b/i.test(s.title?.trim() ?? '');

/** The instruction added to the AI prompt when the author wants a case study. */
export function caseStudyPrompt(length: CaseLength): string {
  const plan = caseStudyPlan(length);
  const lines = plan.map((s, i) => {
    const t = `${i + 1}. "${s.type}" scene titled "${s.title}"`;
    if (s.kind === 'situation') return `${t}: start the body with "Illustrative case." then describe a realistic situation in at most 60 words.`;
    if (s.kind === 'decision') return `${t}: a decision the person faces, with exactly 3 choices, exactly one best:true, and feedback on every choice.`;
    if (s.kind === 'outcome') return `${t}: explain what happens after the best choices${length === 'short' ? ', and give the one lesson to take away' : ''}.`;
    return `${t}: exactly 3 short points on what to take from this case.`;
  });
  return `Case study: include exactly one case study as ${plan.length} consecutive scenes placed just before the final recap. They count towards the scene total above.
${lines.join('\n')}
Build the case only from facts in the source sections. Refer to people generically ("a customer", "a colleague"); never use real names, companies or contact details, and never use a number that is not in the source.`;
}

/** Decisions in a case study must be answered before the learner can move on. */
export function markCaseDecisions<T extends Pick<Scene, 'type' | 'title'> & { required?: boolean }>(scenes: T[]): T[] {
  return scenes.map((s) => (s.type === 'scenario' && isCaseStudyScene(s) ? { ...s, required: true } : s));
}

export type OfflineCaseInput = {
  heading: string; situation: string; ref?: string; length: CaseLength;
  decisions: { best: string; wrong: [string, string][]; ref?: string }[];
  lessons: string[];
  /** shuffles the order of the choices; the default keeps the best answer first */
  order?: <T>(list: T[]) => T[];
};

/** A modest case study for when no AI engine is configured: built from sentences in the source. */
export function buildOfflineCaseStudy(i: OfflineCaseInput): Scene[] {
  const order = i.order ?? (<T,>(l: T[]) => l);
  const out: Scene[] = [];
  let d = 0;
  for (const step of caseStudyPlan(i.length)) {
    const base = { id: '', type: step.type, title: step.title, source_ref: i.ref, animation: 'rise' as const } satisfies Partial<Scene>;
    if (step.kind === 'situation') out.push({ ...base, body: `Illustrative case. A colleague is dealing with a situation covered by “${i.heading}”: ${i.situation}` });
    else if (step.kind === 'decision') {
      const dec = i.decisions[d++] ?? i.decisions[0]; if (!dec) continue;
      out.push({ ...base, source_ref: dec.ref ?? i.ref, body: 'What should they do?', required: true,
        choices: order([{ id: 'c0', text: dec.best, feedback: 'Correct: this follows the guidance in the source.', best: true }, ...dec.wrong.map(([text, feedback], k) => ({ id: `c${k + 1}`, text, feedback }))]) });
    } else if (step.kind === 'outcome') {
      const last = i.decisions[i.decisions.length - 1];
      out.push({ ...base, body: `Following the guidance leads to the right outcome: ${last?.best ?? i.situation}${i.length === 'short' && i.lessons[0] ? ` Lesson: ${i.lessons[0]}` : ''}` });
    } else out.push({ ...base, bullets: i.lessons.slice(0, 3) });
  }
  return out;
}
