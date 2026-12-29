// Course templates: a template is an ordered list of scene "slots" plus a few defaults. The author picks one before generating.
// Pure logic, no I/O. The built-in starters live here in code, so they are read-only and every organisation has them.
// "Standard course" has no slots: it is the original recipe, so nothing changes for anyone who does not pick a template.
import type { SceneType } from '../types';
import { isCaseStudyScene } from './case-study';
import { isCourseType } from './course-types';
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

// ---------------------------------------------------------------- Animated lesson: the course plays as an animated, narrated lesson of N chapters
export const ANIMATED_KEY = 'animated_lesson';
export const MIN_CHAPTERS = 4;      // the animated player needs at least 4 content scenes, and fits at most 6 (it adds its own intro and recap)
export const MAX_CHAPTERS = 6;
export const DEFAULT_CHAPTERS = 5;
/** Scene types that turn into clean animated screens (see explainer/from-course.ts). A chapter is one idea in a few short points. */
const CHAPTER_TYPES: SlotType[] = ['bullets', 'comparison', 'flipcards', 'bullets', 'steps', 'bullets'];
const CHAPTER_PURPOSE: Record<string, string> = {
  bullets: 'one idea in 3 or 4 short points, each under 20 words',
  steps: 'a short process in 3 to 5 stages, each stage a few words',
  comparison: 'two things side by side, 2 or 3 short points on each side',
  flipcards: '2 to 4 key terms or questions with a short answer on the back',
};
export const clampChapters = (n: unknown): number => { const v = n === null || n === undefined || n === '' ? NaN : Math.round(Number(n)); return Number.isFinite(v) ? Math.min(Math.max(v, MIN_CHAPTERS), MAX_CHAPTERS) : DEFAULT_CHAPTERS; };

/** The Animated lesson template for a number of chapters. The course is built normally, then the animated player is built from its chapters. */
export function animatedTemplate(chapters: number = DEFAULT_CHAPTERS): CourseTemplate {
  const n = clampChapters(chapters);
  const slots: Slot[] = [
    S('title', 'Open the lesson: say in one sentence what the learner will be able to do.', { role: 'opening' }),
    ...Array.from({ length: n }, (_, i): Slot => { const type = CHAPTER_TYPES[i]!; return S(type, `Chapter ${i + 1}: ${CHAPTER_PURPOSE[type]}.`); }),
    S('knowledge_check', 'A quick check on the most important point of the lesson.'),
  ];
  return {
    key: ANIMATED_KEY, name: 'Animated lesson', bestFor: 'Short, watchable lessons',
    description: `The course plays as an animated, narrated lesson of ${n} chapters with captions and a transcript, then the written lesson and the quiz.`,
    guidance: 'This course will be shown as an animated, narrated lesson, so write for the ear and the screen. One idea per chapter. Short sentences. Never more than 4 points per chapter. Use the source wording for rules and numbers and never add facts.',
    slots, defaults: { length: 'standard', questionCount: 6, courseType: 'general', interactive: true, caseStudy: false, buildOverview: true },
  };
}
/** A template for a chosen number of chapters; any other template is returned unchanged. */
export const withChapters = (t: CourseTemplate, chapters: unknown): CourseTemplate => (t.key === ANIMATED_KEY ? animatedTemplate(clampChapters(chapters)) : t);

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
  animatedTemplate(),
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

// ---------------------------------------------------------------- an organisation's own templates (saved by admins, stored in course_templates)
export const MAX_CUSTOM_TEMPLATES = 30;
export const CUSTOM_PREFIX = 'custom:';
export const TEMPLATE_LIMITS = { name: 80, bestFor: 80, description: 400, guidance: 600 } as const;

/** What an admin sends when saving. Everything is checked again on the server, and again by the database. */
export type TemplateInput = { name: string; bestFor: string; description: string; guidance: string; slots: Slot[]; defaults: TemplateDefaults; published: boolean };

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '');

/** Cleans and checks an admin's template. Returns the clean value, or the problems in plain words. Built-in names cannot be reused. */
export function cleanTemplateInput(raw: unknown): { ok: true; value: TemplateInput } | { ok: false; errors: string[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const errors: string[] = [];
  const name = clip(r.name, TEMPLATE_LIMITS.name);
  if (!name) errors.push('Give the template a name.');
  else if (BUILTIN_TEMPLATES.some((t) => t.name.toLowerCase() === name.toLowerCase())) errors.push('That name is used by a built-in template. Choose a different name.');
  errors.push(...validateSlots(r.slots));
  if (errors.length) return { ok: false, errors };
  const slots = (r.slots as Slot[]).map((s) => ({ type: s.type, purpose: s.purpose.trim(), required: s.required, ...(s.role === 'opening' || s.role === 'recap' ? { role: s.role } : {}) }));
  const d = (r.defaults && typeof r.defaults === 'object' ? r.defaults : {}) as Record<string, unknown>;
  const len = ['short', 'standard', 'long'].includes(String(d.length)) ? (d.length as TemplateDefaults['length']) : 'standard';
  const formats = Array.isArray(d.formats) ? d.formats.filter((f): f is string => ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'].includes(String(f))) : [];
  const defaults: TemplateDefaults = {
    length: len, questionCount: Math.min(Math.max(Math.round(Number(d.questionCount) || 10), 3), 30),
    courseType: isCourseType(d.courseType) ? d.courseType : 'general',
    interactive: d.interactive !== false, caseStudy: d.caseStudy === true, buildOverview: d.buildOverview !== false, ...(formats.length ? { formats } : {}),
  };
  return { ok: true, value: { name, bestFor: clip(r.bestFor, TEMPLATE_LIMITS.bestFor), description: clip(r.description, TEMPLATE_LIMITS.description), guidance: clip(r.guidance, TEMPLATE_LIMITS.guidance), slots, defaults, published: r.published === true } };
}

/** A saved row from the database, as a template the builder and the generator can use. A damaged row gives undefined instead of a broken template. */
export function rowToTemplate(row: { id: string; name: string; best_for?: string | null; description?: string | null; guidance?: string | null; slots: unknown; defaults?: unknown } | null | undefined): CourseTemplate | undefined {
  if (!row || typeof row.id !== 'string' || validateSlots(row.slots).length) return undefined;
  const c = cleanTemplateInput({ name: 'x', slots: row.slots, defaults: row.defaults });
  if (!c.ok) return undefined;
  return { key: `${CUSTOM_PREFIX}${row.id}`, name: clip(row.name, TEMPLATE_LIMITS.name) || 'Custom template', bestFor: clip(row.best_for, TEMPLATE_LIMITS.bestFor) || 'Your organisation', description: clip(row.description, TEMPLATE_LIMITS.description), guidance: clip(row.guidance, TEMPLATE_LIMITS.guidance), slots: c.value.slots, defaults: c.value.defaults };
}

/** The id inside a "custom:<id>" key, or null for anything else (including built-in keys). */
export const customTemplateId = (key: unknown): string | null => {
  if (typeof key !== 'string' || !key.startsWith(CUSTOM_PREFIX)) return null;
  const id = key.slice(CUSTOM_PREFIX.length);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
};

// ---------------------------------------------------------------- "Your own outline": the author types one scene per line
export const FREE_KEY = 'free';
export const MAX_OUTLINE_LINES = 60;

/** Plain words an author might type, and the scene each means. The names shown in the builder (SLOT_LABEL) work too. */
const ALIASES: Record<string, SlotType> = {
  opening: 'title', intro: 'title', introduction: 'title', title: 'title', welcome: 'title',
  text: 'text', paragraph: 'text', explanation: 'text',
  'key points': 'bullets', 'key point': 'bullets', bullets: 'bullets', points: 'bullets', list: 'bullets', checklist: 'bullets', recap: 'bullets', summary: 'bullets', conclusion: 'bullets', 'wrap up': 'bullets', chapter: 'bullets', lesson: 'bullets', episode: 'bullets', section: 'bullets', part: 'bullets',
  callout: 'callout', highlight: 'callout', note: 'callout', tip: 'callout', 'key message': 'callout',
  'key number': 'stat', stat: 'stat', statistic: 'stat', number: 'stat', figure: 'stat',
  scenario: 'scenario', decision: 'scenario', case: 'scenario', story: 'scenario', situation: 'scenario',
  comparison: 'comparison', compare: 'comparison', versus: 'comparison', vs: 'comparison', 'do and do not': 'comparison',
  'flip cards': 'flipcards', flipcards: 'flipcards', flashcards: 'flipcards', cards: 'flipcards', terms: 'flipcards',
  'expandable list': 'accordion', accordion: 'accordion', faq: 'accordion', expandable: 'accordion',
  'step by step': 'steps', steps: 'steps', process: 'steps', 'how to': 'steps',
  timeline: 'timeline', history: 'timeline',
  'knowledge check': 'knowledge_check', check: 'knowledge_check', checkpoint: 'knowledge_check', 'check point': 'knowledge_check', quiz: 'knowledge_check', quizzes: 'knowledge_check', question: 'knowledge_check', 'test yourself': 'knowledge_check',
};
/** Things authors ask for that are not a scene type yet. They get a plain explanation instead of a guess. */
const NOT_YET = new Set(['video', 'videos', 'animation', 'animations', 'animated', 'animated video']);
const RECAP_WORDS = new Set(['recap', 'summary', 'conclusion', 'wrap up']);
const OPENING_WORDS = new Set(['opening', 'intro', 'introduction', 'welcome']);

const normWord = (s: string) => s.toLowerCase().replace(/[-_]+/g, ' ').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(the|a|an) /, '');
const lookup = (word: string): string | null => { const w = normWord(word); if (!w) return null; if (w in ALIASES) return w; if (w.endsWith('s') && w.slice(0, -1) in ALIASES) return w.slice(0, -1); if (w.endsWith('es') && w.slice(0, -2) in ALIASES) return w.slice(0, -2); return null; };

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}
/** The closest known scene word, when the author's word is only a small typo or a near miss. */
export function suggestSceneWord(word: string): string | null {
  const w = normWord(word); if (w.length < 3) return null;
  let best: string | null = null; let bestD = 3;
  for (const k of Object.keys(ALIASES)) { const d = distance(w, k); if (d < bestD || (d === bestD && best && k.length > best.length)) { bestD = d; best = k; } }
  return best && bestD <= (w.length <= 5 ? 1 : 2) ? best : null;
}
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type ParsedLine = { n: number; raw: string; ok: boolean; type?: SlotType; purpose?: string; required?: boolean; problem?: string; suggestion?: string };
export type ParsedOutline = { lines: ParsedLine[]; slots: Slot[]; errors: string[]; ok: boolean };

/**
 * Turns "Scene: what it should do" lines into slots. The words before the first colon choose the scene (see ALIASES); the rest is its purpose.
 * A line with no colon is a scene on its own. "(optional)" at the end makes it optional. A leading number or bullet is ignored. Blank lines are skipped.
 * Nothing is guessed: a line that is not understood is reported, with a suggestion when it looks like a typo, and the outline is not ok until it is fixed.
 */
export function parseOutline(text: unknown): ParsedOutline {
  const raw = typeof text === 'string' ? text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '') : '';
  const src = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines: ParsedLine[] = []; const errors: string[] = [];
  if (src.length > MAX_OUTLINE_LINES) { errors.push(`The outline has ${src.length} lines. The most a course can have is ${MAX_SLOTS} scenes.`); }
  src.slice(0, MAX_OUTLINE_LINES).forEach((rawLine, i) => {
    const n = i + 1;
    let line = rawLine.replace(/^(?:\d{1,2}[.)]|[-*•–])\s+/, '').trim();
    const optional = /\(\s*optional\s*\)\s*$/i.test(line); if (optional) line = line.replace(/\(\s*optional\s*\)\s*$/i, '').trim();
    const colon = line.indexOf(':');
    const head = colon >= 0 ? line.slice(0, colon) : line; const rest = colon >= 0 ? line.slice(colon + 1).trim() : '';
    const key = lookup(head);
    if (!key && NOT_YET.has(normWord(head))) {
      lines.push({ n, raw: rawLine, ok: false, problem: `"${head.trim().slice(0, 40)}" scenes are not available yet. An animated video-style format is planned. For now, pick one of the scene types below.` });
      return;
    }
    if (!key) {
      const sug = suggestSceneWord(head); const word = head.trim().slice(0, 40);
      lines.push({ n, raw: rawLine, ok: false, problem: colon >= 0 || head.trim().split(' ').length <= 3 ? `"${word}" is not a scene type I know.` : 'Start the line with a scene type, then a colon, then what it should do.', ...(sug ? { suggestion: titleCase(sug) } : {}) });
      return;
    }
    const purpose = rest || `${titleCase(normWord(head))}.`;
    if (purpose.length > MAX_PURPOSE) { lines.push({ n, raw: rawLine, ok: false, problem: `The description is ${purpose.length} characters long; the limit is ${MAX_PURPOSE}.` }); return; }
    lines.push({ n, raw: rawLine, ok: true, type: ALIASES[key]!, purpose, required: !optional });
  });
  const bad = lines.filter((l) => !l.ok);
  if (bad.length) errors.push(bad.length === 1 ? `Line ${bad[0]!.n} needs fixing.` : `${bad.length} lines need fixing.`);
  const slots: Slot[] = lines.filter((l) => l.ok).map((l, i, all) => {
    const slot: Slot = { type: l.type!, purpose: l.purpose!, required: l.required! };
    const w = lookup(l.raw.replace(/^(?:\d{1,2}[.)]|[-*•–])\s+/, '').split(':')[0]!.replace(/\(\s*optional\s*\)\s*$/i, ''));
    if (i === 0 && slot.type === 'title' && w && OPENING_WORDS.has(w)) slot.role = 'opening';
    if (i === all.length - 1 && slot.type === 'bullets' && w && RECAP_WORDS.has(w)) slot.role = 'recap';
    return slot;
  });
  if (!bad.length && lines.length <= MAX_OUTLINE_LINES) errors.push(...validateSlots(slots));
  return { lines, slots, errors, ok: errors.length === 0 && lines.length > 0 };
}

/** The template for one course made from an author's own outline. It is used once and not saved. */
export const freeTemplate = (slots: Slot[]): CourseTemplate => ({
  key: FREE_KEY, name: 'Your own outline', bestFor: 'Any plan you have', slots,
  description: 'You write the scenes, one per line, and the course follows your outline.',
  guidance: 'Follow the author\'s outline exactly; the purpose of each scene is the author\'s own wording.',
  defaults: { length: 'standard', questionCount: 10, courseType: 'general', interactive: true, caseStudy: false, buildOverview: true },
});

/** A worked example shown on screen so authors can see the shape of an outline and change it. */
export const OUTLINE_EXAMPLE = `Opening: why handling customer complaints well matters
Key points: the three rules for the first conversation
Scenario: a customer arrives angry about a late delivery
Comparison: a calm reply next to a defensive reply
Step by step: how to log the complaint (optional)
Knowledge check: the three rules
Recap: what to remember`;

/** The scene words to list under the box, with a few plain alternatives. */
export const OUTLINE_WORDS: { scene: string; also: string }[] = [
  { scene: 'Opening', also: 'intro, welcome' }, { scene: 'Text', also: 'paragraph, explanation' }, { scene: 'Key points', also: 'bullets, checklist, recap, summary, chapter, lesson' },
  { scene: 'Callout', also: 'highlight, note, tip' }, { scene: 'Key number', also: 'stat, figure' }, { scene: 'Scenario', also: 'decision, case, story' },
  { scene: 'Comparison', also: 'versus, do and do not' }, { scene: 'Flip cards', also: 'flashcards, terms' }, { scene: 'Expandable list', also: 'faq' },
  { scene: 'Step by step', also: 'steps, process, how to' }, { scene: 'Timeline', also: 'history' }, { scene: 'Knowledge check', also: 'quiz, question, checkpoint' },
];
