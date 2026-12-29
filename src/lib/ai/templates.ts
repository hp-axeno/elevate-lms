// Course templates: a template is an ordered list of scene "slots" plus a few defaults. The author picks one before generating.
// Pure logic, no I/O. The built-in starters live here in code, so they are read-only and every organisation has them.
// "Standard course" has no slots: it is the original recipe, so nothing changes for anyone who does not pick a template.
import type { SceneType } from '../types';
import { isCaseStudyScene } from './case-study';
import type { Outline, OutlineItem } from './outline';

export const SLOT_TYPES = ['title', 'text', 'bullets', 'callout', 'stat', 'scenario', 'comparison', 'flipcards', 'accordion', 'steps', 'timeline', 'knowledge_check'] as const satisfies readonly SceneType[];
export type SlotType = (typeof SLOT_TYPES)[number];
export const SLOT_LABEL: Record<SlotType, string> = {
  title: 'Opening', text: 'Text', bullets: 'Key points', callout: 'Callout', stat: 'Key number', scenario: 'Scenario', comparison: 'Comparison',
  flipcards: 'Flip cards', accordion: 'Expandable list', steps: 'Step by step', timeline: 'Timeline', knowledge_check: 'Knowledge check',
};

/** One scene the course must contain. `role` marks the opening and the closing recap so the built-in generator can place them. */
export type Slot = { type: SlotType; purpose: string; required: boolean; role?: 'opening' | 'recap' };
export type TemplateDefaults = { length: 'short' | 'standard' | 'long'; questionCount: number; courseType: string; interactive: boolean; caseStudy: boolean; buildOverview: boolean; formats?: string[] };
export type CourseTemplate = {
  key: string; name: string; bestFor: string; description: string;
  /** extra guidance for the AI, separate from the author's own instructions */
  guidance: string;
  /** null for the Standard course: the original recipe */
  slots: Slot[] | null;
  defaults: TemplateDefaults;
};

export const MAX_SLOTS = 30;
export const MAX_PURPOSE = 200;

const S = (type: SlotType, purpose: string, extra: Partial<Slot> = {}): Slot => ({ type, purpose, required: true, ...extra });

export const STANDARD_TEMPLATE: CourseTemplate = {
  key: 'standard', name: 'Standard course', bestFor: 'Any document', slots: null,
  description: 'The original recipe: an opening, a varied mix of scenes, a scenario and a recap. The length setting decides how many scenes.',
  guidance: '', defaults: { length: 'standard', questionCount: 12, courseType: 'general', interactive: true, caseStudy: true, buildOverview: true },
};

export const BUILTIN_TEMPLATES: CourseTemplate[] = [
  STANDARD_TEMPLATE,
  {
    key: 'story', name: 'Story and scenario', bestFor: 'Compliance and soft skills',
    description: 'Learners meet a realistic situation, make decisions, and see good and poor responses side by side.',
    guidance: 'Tell this as a story from the learner\'s point of view. Keep each scene to one idea. Refer to people generically; never use real names.',
    slots: [
      S('title', 'Set the scene: a short, human opening that names the situation the learner will face.', { role: 'opening' }),
      S('callout', 'The situation: describe a realistic moment in the learner\'s work where this matters.'),
      S('bullets', 'What is at stake: the key facts the learner needs to handle it.'),
      S('scenario', 'First decision: three choices, exactly one best, with feedback on each.'),
      S('comparison', 'A strong response next to a weak one, so the difference is clear.'),
      S('scenario', 'Second decision: a harder variation of the situation.'),
      S('knowledge_check', 'A quick check on the most important rule.'),
      S('bullets', 'Lessons: three or four points to remember.', { role: 'recap' }),
    ],
    defaults: { length: 'standard', questionCount: 10, courseType: 'general', interactive: true, caseStudy: false, buildOverview: true },
  },
  {
    key: 'quick_reference', name: 'Quick reference', bestFor: 'Process and safety',
    description: 'Short checklists, a step-by-step flow and a "what to do when..." list that people can come back to.',
    guidance: 'Be brief and direct. Put things in the order they happen. Use the source wording for rules and numbers.',
    slots: [
      S('title', 'Name the task and when this guide is used.', { role: 'opening' }),
      S('bullets', 'Checklist: the must-do points, in the order they happen.'),
      S('steps', 'What to do, step by step.'),
      S('accordion', 'What to do when...: common situations, each with the response.'),
      S('comparison', 'Do and do not.'),
      { ...S('stat', 'The one number worth remembering (only if the source gives a real one).'), required: false },
      S('flipcards', 'Key terms and figures to test yourself on.'),
      S('bullets', 'Pocket summary: the points to keep.', { role: 'recap' }),
    ],
    defaults: { length: 'standard', questionCount: 6, courseType: 'process', interactive: true, caseStudy: false, buildOverview: true },
  },
  {
    key: 'microlearning', name: 'Microlearning', bestFor: 'Onboarding and refreshers',
    description: 'Seven short scenes with one idea each and a knowledge check after each idea. About five minutes.',
    guidance: 'Each scene teaches exactly one idea in very few words. Every knowledge check tests the idea just taught.',
    slots: [
      S('title', 'One sentence on what the learner will be able to do.', { role: 'opening' }),
      S('bullets', 'First idea.'),
      S('knowledge_check', 'Check the first idea.'),
      S('bullets', 'Second idea.'),
      S('knowledge_check', 'Check the second idea.'),
      S('bullets', 'Third idea.'),
      S('callout', 'The one takeaway to remember.', { role: 'recap' }),
    ],
    defaults: { length: 'short', questionCount: 5, courseType: 'onboarding', interactive: true, caseStudy: false, buildOverview: true },
  },
  {
    key: 'policy_walkthrough', name: 'Policy walkthrough', bestFor: 'Policy documents',
    description: 'For each topic: the rule, why it exists, an example and a common mistake. It ends with a scenario.',
    guidance: 'Keep the policy wording close to the source. Say what is required and what is forbidden. Use two different topics from the source.',
    slots: [
      S('title', 'Name the policy and who it applies to.', { role: 'opening' }),
      S('callout', 'Topic one, the rule: what is required or forbidden.'),
      S('callout', 'Topic one, why it exists.'),
      S('bullets', 'Topic one, an example of following it.'),
      S('callout', 'Topic one, a common mistake.'),
      S('callout', 'Topic two, the rule: what is required or forbidden.'),
      S('callout', 'Topic two, why it exists.'),
      S('bullets', 'Topic two, an example of following it.'),
      S('callout', 'Topic two, a common mistake.'),
      S('scenario', 'Apply it: a situation that needs a judgement, three choices, exactly one best.'),
      S('knowledge_check', 'A quick check on the main rule.'),
      S('bullets', 'Recap: the points to remember.', { role: 'recap' }),
    ],
    defaults: { length: 'standard', questionCount: 10, courseType: 'compliance', interactive: true, caseStudy: false, buildOverview: true, formats: ['scenario', 'mcq', 'true_false', 'multi'] },
  },
];

export const getTemplate = (key: unknown): CourseTemplate | undefined => BUILTIN_TEMPLATES.find((t) => t.key === key);
/** Resolves a key from a form to a template; anything unknown falls back to the Standard course. */
export const resolveTemplate = (key: unknown): CourseTemplate => getTemplate(key) ?? STANDARD_TEMPLATE;

/** Problems with a list of slots, in plain words. An empty list means the slots are valid. */
export function validateSlots(slots: unknown): string[] {
  if (!Array.isArray(slots)) return ['The slots must be a list.'];
  const errors: string[] = [];
  if (slots.length < 2) errors.push('A template needs at least 2 slots.');
  if (slots.length > MAX_SLOTS) errors.push(`A template can have at most ${MAX_SLOTS} slots.`);
  slots.slice(0, MAX_SLOTS).forEach((s, i) => {
    const n = i + 1; const slot = s as Partial<Slot> | null;
    if (!slot || typeof slot !== 'object') return void errors.push(`Slot ${n} is not valid.`);
    if (!(SLOT_TYPES as readonly string[]).includes(String(slot.type))) errors.push(`Slot ${n} has an unknown scene type.`);
    if (typeof slot.purpose !== 'string' || !slot.purpose.trim()) errors.push(`Slot ${n} needs a purpose.`);
    else if (slot.purpose.length > MAX_PURPOSE) errors.push(`Slot ${n}: the purpose is longer than ${MAX_PURPOSE} characters.`);
    if (typeof slot.required !== 'boolean') errors.push(`Slot ${n} must say whether it is required.`);
  });
  return errors;
}

/** The part of the AI prompt that replaces the open-ended "a varied mix of scenes" wording. */
export function slotPrompt(t: CourseTemplate, caseStudy: boolean): string {
  const slots = t.slots ?? [];
  const lines = slots.map((s, i) => `${i + 1}. "${s.type}"${s.required ? '' : ' (optional)'}: ${s.purpose}`);
  const optional = slots.some((s) => !s.required);
  return `Follow the course template "${t.name}". Produce exactly ${slots.length} scenes${optional ? ' (leave out an optional one only if the source has nothing real for it)' : ''}, in this order, one scene for each line. Do not add, merge, drop or reorder them, and give each scene the type shown in quotes.
${lines.join('\n')}${t.guidance ? `\nTemplate guidance: ${t.guidance}` : ''}${caseStudy ? '\nThe case study scenes described below are extra: they are not slots.' : ''}`;
}

export type SlotStatus = 'built' | 'not_built';
export type SlotResult = { n: number; type: SlotType; purpose: string; required: boolean; status: SlotStatus; sceneTitle?: string };
export type SlotReport = { template: { key: string; name: string }; results: SlotResult[]; built: number; total: number; requiredMissing: number };

/**
 * Checks the finished scenes against the slots, in order. A scene can fill a slot only if it has the slot's type and comes after the scene that
 * filled the previous slot. Case study scenes are extra, so they are skipped. This is what the author is shown, so it is checked by the code, not reported by the AI.
 */
export function matchSlots(t: CourseTemplate, scenes: { type: string; title?: string }[]): SlotReport | null {
  if (!t.slots) return null;
  const list = scenes.filter((s) => !isCaseStudyScene(s));
  let at = 0; const results: SlotResult[] = [];
  t.slots.forEach((slot, i) => {
    let found = -1;
    for (let j = at; j < list.length; j++) if (list[j]!.type === slot.type) { found = j; break; }
    if (found >= 0) at = found + 1;
    results.push({ n: i + 1, type: slot.type, purpose: slot.purpose, required: slot.required, status: found >= 0 ? 'built' : 'not_built', ...(found >= 0 && list[found]!.title ? { sceneTitle: list[found]!.title } : {}) });
  });
  const built = results.filter((r) => r.status === 'built').length;
  return { template: { key: t.key, name: t.name }, results, built, total: results.length, requiredMissing: results.filter((r) => r.required && r.status === 'not_built').length };
}

/** A short line for the picker and the sidebar: the purpose up to its first colon or full stop. */
export const purposeLabel = (purpose: string): string => purpose.split(/[:.]/)[0]!.trim().slice(0, 60);

/** The outline shown beside the form for a template: one line per slot, then the quiz and the bonus. */
export function templateOutline(t: CourseTemplate, o: { questionCount: number; bonusXp: number; caseStudy?: boolean; caseScenes?: number }): Outline {
  const slots = t.slots ?? [];
  const items: OutlineItem[] = slots.map((s) => ({ label: `${SLOT_LABEL[s.type]} · ${purposeLabel(s.purpose)}${s.required ? '' : ' (optional)'}`, scenes: 1, minutes: 1 }));
  if (o.caseStudy && o.caseScenes) items.splice(Math.max(0, items.length - 1), 0, { label: `Case study · ${o.caseScenes} scenes`, scenes: o.caseScenes, minutes: Math.max(1, Math.round(o.caseScenes * 0.8)) });
  const q = Math.min(Math.max(Math.round(o.questionCount), 0), 30);
  if (q) items.push({ label: `Quiz · ${q} ${q === 1 ? 'question' : 'questions'}`, scenes: 0, minutes: Math.max(1, Math.round(q * 0.25)) });
  if (o.bonusXp > 0) items.push({ label: `Completion + ${Math.min(o.bonusXp, 1000)} XP`, scenes: 0, minutes: 0 });
  return { items, scenes: items.reduce((a, i) => a + i.scenes, 0), minutes: items.reduce((a, i) => a + i.minutes, 0) };
}
