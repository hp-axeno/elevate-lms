// Course generation: an LLM provider when configured (Admin > Connectors), otherwise a
// deterministic offline generator so the platform always works (and generation never fails).
import { buildOfflineCaseStudy, caseStudyPlan, caseStudyPrompt, caseStudySceneCount, isCaseStudyScene, markCaseDecisions } from './case-study';
import { z } from 'zod';
import type { ModuleContent, Question, Scene } from '../types';
import type { Section } from './extract';
import { isGenericHeading, polishScenes, tidyText } from './polish';
import { wrapAuthorPrompt } from './guardrails';
import { notesPrompt, type AiNote } from './instruction-report';
import { courseTypeHint } from './course-types';
import { matchSlots, slotPrompt, type CourseTemplate, type Slot, type SlotReport } from './templates';

export type ProviderConfig =
  | { kind: 'anthropic'; apiKey: string; model?: string }
  | { kind: 'openai'; apiKey: string; model?: string; baseUrl?: string }
  | { kind: 'gemini'; apiKey: string; model?: string }
  | { kind: 'azure_openai'; apiKey: string; endpoint: string; deployment: string; apiVersion?: string }
  | { kind: 'offline' };

export type GenOptions = {
  questionCount: number; passMark: number; tone: string; audience?: string; courseType?: string; formats?: string[]; brandVoice?: string;
  /** short ≈ 7 scenes, standard ≈ 14, long ≈ 22 */
  length?: 'short' | 'standard' | 'long';
  /** include flip cards, accordions, process steps and knowledge checks */
  interactive?: boolean;
  /** add one illustrative case study (situation, decisions, outcome, lessons) built from the source */
  caseStudy?: boolean;
  /** the brand's full system prompt (voice and guardrails); the built-in SYSTEM text is used when absent */
  system?: string;
  /** the course template to follow; the Standard course (no slots) keeps the original recipe */
  template?: CourseTemplate;
  /** the author's own free-text instructions (already length-checked); fenced as untrusted data in the prompt */
  authorPrompt?: string;
  /** the largest author prompt accepted, from the brand's guardrails */
  maxPromptChars?: number;
};
export const SCENE_TARGET = { short: 7, standard: 14, long: 22 } as const;
export const ALL_FORMATS = ['mcq', 'true_false', 'multi', 'scenario', 'match', 'ordering'] as const;

// ------------------------------------------------------------------ schema
const CardZ = z.object({ id: z.string().optional(), front: z.string(), back: z.string() });
const SceneZ = z.object({
  id: z.string(), type: z.enum(['title', 'text', 'bullets', 'callout', 'stat', 'quote', 'scenario', 'comparison', 'flipcards', 'accordion', 'steps', 'timeline', 'knowledge_check']),
  title: z.string().optional(), body: z.string().optional(), bullets: z.array(z.string()).optional(),
  stat: z.object({ value: z.string(), label: z.string() }).optional(),
  columns: z.array(z.object({ heading: z.string(), points: z.array(z.string()) })).optional(),
  choices: z.array(z.object({ id: z.string(), text: z.string(), feedback: z.string(), best: z.boolean().optional() })).optional(),
  cards: z.array(CardZ).optional(),
  check: z.object({ prompt: z.string(), options: z.array(z.object({ id: z.string(), text: z.string(), correct: z.boolean().optional(), feedback: z.string().optional() })).min(2) }).optional(),
  source_ref: z.string().optional(), animation: z.enum(['fade', 'rise', 'zoom', 'slide']).optional(),
});
const QuestionZ = z.object({
  id: z.string(), type: z.enum(['mcq', 'multi', 'true_false', 'scenario', 'match', 'ordering']), prompt: z.string().min(5),
  options: z.array(z.object({ id: z.string(), text: z.string() })).optional(),
  left_options: z.array(z.object({ id: z.string(), text: z.string() })).optional(), right_options: z.array(z.object({ id: z.string(), text: z.string() })).optional(),
  correct: z.union([z.array(z.string()).min(1), z.record(z.string())]),
  explanation: z.string().optional(), source_ref: z.string().optional(), topic: z.string().optional(),
});
const CourseZ = z.object({ title: z.string(), description: z.string(), topic: z.string().optional(), tags: z.array(z.string()).optional(), scenes: z.array(SceneZ).min(2), questions: z.array(QuestionZ).min(1),
  // The AI's own report on the author's instructions. Optional and forgiving: anything malformed is dropped so it can never break a course.
  instruction_notes: z.array(z.object({ instruction: z.string(), status: z.enum(['applied', 'partly', 'not_done']), how: z.string() })).optional().catch(undefined) });
export type GeneratedCourse = { instructionNotes?: AiNote[]; slotReport?: SlotReport | null; title: string; description: string; topic: string; tags: string[]; duration: number; content: ModuleContent; provider: string; refIssues: { where: string; ref: string }[] };

// ------------------------------------------------------------------ LLM
const SYSTEM = `You are an expert instructional designer creating gamified, interactive e-learning courses for frontline staff.
Return ONLY valid JSON. Ground every fact in the provided source sections and set "source_ref" to the section ref you used.
Never invent figures, prices, dates or policies that are not in the sources. Write in clear UK English.`;

/** The original, open-ended scene recipe, used by the Standard course (no template). */
function standardScenes(n: number, interactive?: boolean): string {
  return `Produce ${n - 1}-${n + 1} scenes that tell a story: a "title" scene first, then a varied mix of "bullets", "callout", "comparison", "stat" (only with a real number from the source)${interactive === false ? '' : `, and interactive scenes: "flipcards" (3-6 cards, front = term/question, back = explanation), "accordion" (3-6 cards, front = heading, back = detail), "steps" (ordered process, cards front = step, back = detail) and "knowledge_check" (one ungraded question: check.prompt and check.options with exactly one correct:true and feedback on each). Use at least one of each interactive type when the content allows`}. Include at least one "scenario" scene with 3 choices (exactly one best:true, each with feedback). End with a short "bullets" recap.`;
}

function prompt(title: string, sections: Section[], o: GenOptions) {
  const src = sections.slice(0, 60).map((s) => `[${s.ref}] (${s.location}) ${s.heading}\n${s.text.slice(0, 1500)}`).join('\n\n');
  const n = SCENE_TARGET[o.length ?? 'standard'];
  const formats = o.formats?.length ? o.formats : [...ALL_FORMATS];
  return `Create a course from the document "${title}".
Audience: ${o.audience || 'frontline retail and service staff'}. Tone: ${o.tone}.${o.brandVoice ? ` Brand voice: ${o.brandVoice}.` : ''}${courseTypeHint(o.courseType) ? `\nCourse type: ${courseTypeHint(o.courseType)}` : ''}
${o.authorPrompt ? wrapAuthorPrompt(o.authorPrompt, o.maxPromptChars ?? 1500) + '\n' : ''}${o.template?.slots ? slotPrompt(o.template, !!o.caseStudy) : standardScenes(n, o.interactive)}${o.caseStudy ? `\n${caseStudyPrompt(o.length ?? 'standard')}` : ''}
Then produce exactly ${o.questionCount} quiz questions using these formats: ${formats.join(', ')}.
mcq/scenario: 4 options, one correct. true_false: options [{"id":"o0","text":"True"},{"id":"o1","text":"False"}]. multi: 4-5 options, 2-3 correct.
match: "left_options" and "right_options" (3-4 each, ids l1.. and r1..), "correct" is an object {"l1":"r1",...}. ordering: 3-5 "options" in random order, "correct" is the array of option ids in the right order.
Every question needs a one-sentence explanation and a source_ref. Distractors must be plausible.
${notesPrompt(!!o.authorPrompt)}
JSON shape: {"title":"","description":"","topic":"","tags":[""],${o.authorPrompt ? '"instruction_notes":[{"instruction":"","status":"applied","how":""}],' : ''}"scenes":[{"id":"s1","type":"title","title":"","body":"","source_ref":"S1","animation":"zoom"},{"id":"s2","type":"flipcards","title":"","cards":[{"front":"","back":""}],"source_ref":"S2"}],"questions":[{"id":"q1","type":"mcq","prompt":"","options":[{"id":"o0","text":""}],"correct":["o0"],"explanation":"","source_ref":"S1","topic":""}]}

SOURCE SECTIONS:
${src}`;
}

/** Default Gemini model: Google's alias that always points at the newest Flash model. Admins can type any model name instead. */
export const GEMINI_DEFAULT_MODEL = 'gemini-flash-latest';
export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
/** Accepts "gemini-2.5-flash" or "models/gemini-2.5-flash"; blank falls back to the default. Returns a URL-safe path segment. */
export function geminiModelPath(model?: string): string {
  const m = (model ?? '').trim().replace(/^models\//, '');
  return `models/${encodeURIComponent(m || GEMINI_DEFAULT_MODEL)}`;
}
export function geminiRequest(p: { apiKey: string; model?: string }, system: string, user: string, maxTokens: number) {
  return {
    url: `${GEMINI_BASE}/${geminiModelPath(p.model)}:generateContent`,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': p.apiKey },
    body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: maxTokens } },
  };
}
/** Pull the reply text out of a Gemini response, or throw a plain-language reason when there is none. */
export function geminiText(j: any): string {
  const text = (j?.candidates?.[0]?.content?.parts ?? []).map((x: { text?: string }) => x.text ?? '').join('');
  if (text) return text;
  const block = j?.promptFeedback?.blockReason; const fin = j?.candidates?.[0]?.finishReason;
  throw new Error(`Gemini returned no text${block ? ` (blocked: ${block})` : fin ? ` (finish reason: ${fin})` : ''}`);
}

export async function callLLM(p: ProviderConfig, system: string, user: string, maxTokens = 6000): Promise<string> {
  const ctrl = AbortSignal.timeout(120_000);
  if (p.kind === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: ctrl,
      headers: { 'x-api-key': p.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: p.model || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }) });
    if (!r.ok) throw new Error(`Anthropic API ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json(); return j.content?.map((c: { text?: string }) => c.text ?? '').join('') ?? '';
  }
  if (p.kind === 'gemini') {
    const q = geminiRequest(p, system, user, maxTokens);
    const r = await fetch(q.url, { method: 'POST', signal: ctrl, headers: q.headers, body: JSON.stringify(q.body) });
    if (!r.ok) throw new Error(`Gemini API ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return geminiText(await r.json());
  }
  if (p.kind === 'openai' || p.kind === 'azure_openai') {
    const url = p.kind === 'openai' ? `${p.baseUrl || 'https://api.openai.com/v1'}/chat/completions`
      : `${p.endpoint.replace(/\/$/, '')}/openai/deployments/${p.deployment}/chat/completions?api-version=${p.apiVersion || '2024-06-01'}`;
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(p.kind === 'openai' ? { authorization: `Bearer ${p.apiKey}` } : { 'api-key': p.apiKey }) };
    const r = await fetch(url, { method: 'POST', signal: ctrl, headers, body: JSON.stringify({ ...(p.kind === 'openai' ? { model: p.model || 'gpt-4o-mini' } : {}), response_format: { type: 'json_object' }, max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    if (!r.ok) throw new Error(`OpenAI API ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json(); return j.choices?.[0]?.message?.content ?? '';
  }
  throw new Error('No AI provider');
}

export function parseJsonLoose(s: string): unknown {
  const start = s.indexOf('{'); const end = s.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('AI response contained no JSON');
  return JSON.parse(s.slice(start, end + 1));
}

// ------------------------------------------------------------------ offline generator
const STOP = new Set('a an the and or but if then of to in on for with at by from as is are was were be been being this that these those it its into over under about your you we our they their can will should must may not no yes more most less very also than such which who whom what when where how all any each other some only own same so too just'.split(' '));
const sentencesOf = (t: string) => t.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/).map((s) => s.trim()).filter((s) => s.length > 25 && s.length < 260);
const words = (s: string) => s.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? [];

function keySentences(sections: Section[], n: number) {
  const freq = new Map<string, number>();
  sections.forEach((s) => words(s.text).forEach((w) => !STOP.has(w) && freq.set(w, (freq.get(w) ?? 0) + 1)));
  const scored = sections.flatMap((s) => sentencesOf(s.text).map((t, i) => ({ t, ref: s.ref, heading: s.heading,
    score: words(t).filter((w) => !STOP.has(w)).reduce((a, w) => a + (freq.get(w) ?? 0), 0) / Math.sqrt(words(t).length + 1) + (i === 0 ? 1 : 0) })));
  return { ranked: scored.sort((a, b) => b.score - a.score).slice(0, n), freq };
}

function seeded(seed: number) { let s = seed || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const short = (t: string, n = 150) => (t.length > n ? t.slice(0, t.lastIndexOf(' ', n) > 40 ? t.lastIndexOf(' ', n) : n).replace(/[,;:]$/, '') + '…' : t);
const listItems = (t: string) => t.split('\n').map((l) => l.trim()).filter((l) => /^([•\-*–]|\d+[.)])\s+/.test(l)).map((l) => l.replace(/^([•\-*–]|\d+[.)])\s+/, '').trim()).filter((l) => l.length > 6);
const DEFINITION = /^(?:The |A |An )?([A-Z][\w’'&/-]*(?:\s+[\w’'&/-]+){0,4}?)\s+(?:is|are|means|refers to|describes|covers)\s+(.{20,220})$/;
const SCENARIO_WRONG = [
  ['Handle it however seems fastest and explain later.', 'Speed without following the guidance creates risk.'],
  ['Escalate every case without trying to resolve it first.', 'Escalation has its place, but the guidance gives you a clear first step.'],
  ['Wait until someone else raises it.', 'Waiting rarely helps: the guidance expects you to act.'],
  ['Make an exception this once to keep the customer happy.', 'Exceptions undermine consistency and can breach policy.'],
  ['Ask the customer what they would prefer you to do.', 'Listening matters, but you still need to follow the agreed process.'],
  ['Skip the step if you are short of time.', 'Every step exists for a reason; skipping one is how mistakes happen.'],
] as const;

type OScene = z.infer<typeof SceneZ>; type OQ = z.infer<typeof QuestionZ>;

/** Makes a plausible but wrong version of a true statement: change a number, flip a rule, or swap a key term. */
function distort(t: string, terms: string[], key?: string): { text: string; why: string } | null {
  const num = t.match(/\b(\d+)(?=\s*(%|per cent|days?|hours?|minutes?|months?|years?|km|kg|weeks?)\b)/);
  if (num) { const n = Number(num[1]); const m = n === 1 ? 2 : n * 2; return { text: t.replace(num[0], String(m)), why: `The source says ${num[0]}${num[2] ? ' ' + num[2] : ''}, not ${m}.` }; }
  const flips: [RegExp, string, string][] = [[/\bshould never\b/i, 'should always', 'should never'], [/\bnever\b/i, 'always', 'never'], [/\balways\b/i, 'never', 'always'],
    [/\bshould not\b/i, 'should', 'should not'], [/\bmust not\b/i, 'may', 'must not'], [/\bshould\b/i, 'need not', 'should'], [/\bmust\b/i, 'may choose to', 'must'], [/\bonly\b/i, 'all', 'only']];
  for (const [re, to, from] of flips) if (re.test(t)) return { text: t.replace(re, to), why: `The source says “${from}”.` };
  const k = key ?? words(t).find((w) => terms.includes(w) && w.length > 4);
  const sw = k && pickLike(k, terms.filter((x) => x !== k && !t.toLowerCase().includes(x)));
  return k && sw ? { text: t.replace(new RegExp(`\\b${k}\\b`, 'i'), sw), why: `The source says “${k}”, not “${sw}”.` } : null;
}
/** Prefers distractors that look like the answer (same ending, similar length) so the right one does not stand out. */
function pickLike(key: string, pool: string[]): string | undefined {
  const end = key.slice(-2); const same = pool.filter((w) => w.endsWith(end) && Math.abs(w.length - key.length) <= 4);
  return (same.length ? same : pool)[0];
}
function likeTerms(key: string, pool: string[], n: number, rnd: () => number): string[] {
  const end = key.slice(-2); const sorted = [...pool].sort(() => rnd() - 0.5).sort((a, b) => Number(b.endsWith(end)) - Number(a.endsWith(end)) || Math.abs(a.length - key.length) - Math.abs(b.length - key.length));
  return sorted.slice(0, n);
}

/** Deterministic course builder used when no AI provider is configured (and as a fallback). Every line comes from the source. */
function offline(title: string, sections: Section[], o: GenOptions): z.infer<typeof CourseZ> {
  const rnd = seeded(title.length * 7919 + sections.length);
  const shuffle = <T,>(l: T[]) => [...l].sort(() => rnd() - 0.5);
  const { ranked, freq } = keySentences(sections, 120);
  const terms = [...freq.entries()].filter(([w]) => w.length > 4 && !STOP.has(w)).sort((a, b) => b[1] - a[1]).map(([w]) => w);
  const target = SCENE_TARGET[o.length ?? 'standard']; const interactive = o.interactive !== false;
  const coreTarget = o.caseStudy ? target - 1 - caseStudySceneCount(o.length ?? 'standard') : target - 2; // a case study replaces the generic scenarios
  const secs = sections.map((s) => ({ ...s, sents: sentencesOf(s.text).map((t) => t.replace(/\s*\([^)]*\)/g, '')), items: listItems(s.text) })).filter((s) => s.sents.length || s.items.length);
  const defs = sections.flatMap((s) => sentencesOf(s.text).map((t) => ({ m: DEFINITION.exec(t), ref: s.ref, t }))).filter((x) => x.m && x.m[1]!.split(' ').length <= 5)
    .map((x) => ({ term: cap(x.m![1]!.trim()), def: cap(x.m![2]!.replace(/\.$/, '')), ref: x.ref, t: x.t }));
  const sequences = secs.filter((s) => s.items.length >= 3 && s.items.length <= 9);
  const usedSent = new Set<string>();
  const take = (s: (typeof secs)[number], n: number) => { const out = s.sents.filter((t) => !usedSent.has(t)).slice(0, n); out.forEach((t) => usedSent.add(t)); return out; };

  const scenes: OScene[] = [];
  const opening = secs.find((s) => s.sents[0]);
  scenes.push({ id: 's1', type: 'title', title, body: short(opening?.sents[0] ?? ranked[0]?.t ?? `An introduction to ${title}.`, 220), source_ref: opening?.ref, animation: 'zoom' });
  if (ranked[0]) { scenes.push({ id: 'why', type: 'callout', title: 'Why this matters', body: short(ranked[0].t, 220), source_ref: ranked[0].ref, animation: 'rise' }); usedSent.add(ranked[0].t); }
  const statMatch = sections.map((s) => ({ s, m: s.text.match(/(\d[\d,.]*\s?(%|per cent|percent|km|kg|days?|hours?|years?|minutes?|months?|₹|INR|£|\$)+)[^.\n]{10,80}/) })).find((x) => x.m);
  if (statMatch?.m) scenes.push({ id: 'stat', type: 'stat', title: 'By the numbers', stat: { value: statMatch.m[1]!.trim(), label: cap(statMatch.m[0].replace(statMatch.m[1]!, '').trim().slice(0, 90)) }, source_ref: statMatch.s.ref, animation: 'zoom' });
  if (interactive && secs.length >= 3) scenes.push({ id: 'map', type: 'accordion', title: 'What this course covers', source_ref: secs[0]!.ref, animation: 'rise',
    cards: secs.slice(0, 6).map((s, i) => ({ id: `k${i}`, front: s.heading || `Part ${i + 1}`, back: short(s.sents[0] ?? s.items[0] ?? '', 200) })) });

  // one or more scenes per section, rotating formats so the course stays varied
  const rotation: OScene['type'][] = interactive ? ['bullets', 'flipcards', 'knowledge_check', 'callout', 'accordion', 'bullets', 'steps', 'comparison'] : ['bullets', 'callout', 'bullets', 'comparison'];
  let r = 0; let pass = 0; let defsUsed = 0; let seqUsed = 0;
  while (scenes.length < coreTarget && pass < 4) {
    for (let si = 0; si < secs.length && scenes.length < coreTarget; si++) {
      const sec = secs[si]!; const kind = rotation[r++ % rotation.length]!; const anim = (['rise', 'slide', 'fade'] as const)[r % 3];
      if (kind === 'steps' && sequences[seqUsed]) { const q = sequences[seqUsed++]!; scenes.push({ id: '', type: 'steps', title: q.heading || 'Step by step', source_ref: q.ref, animation: anim, cards: q.items.slice(0, 7).map((it, i) => { const [h, ...rest] = it.split(/[:–—-]\s+/); return { id: `k${i}`, front: short(h!, 70), back: rest.join(' ') || '' }; }) }); continue; }
      if (kind === 'flipcards' && defs.length - defsUsed >= 3) { const d = defs.slice(defsUsed, defsUsed + 4); defsUsed += d.length; d.forEach((x) => usedSent.add(x.t)); scenes.push({ id: '', type: 'flipcards', title: 'Key terms', source_ref: d[0]!.ref, animation: anim, cards: d.map((x, i) => ({ id: `k${i}`, front: x.term, back: x.def })) }); continue; }
      if (kind === 'flipcards' && sec.sents.filter((x) => !usedSent.has(x)).length >= 3) { const ss = take(sec, 4); if (ss.length >= 3) { scenes.push({ id: '', type: 'flipcards', title: sec.heading ? `${sec.heading}: test yourself` : 'Test yourself', source_ref: sec.ref, animation: anim,
        cards: ss.map((t, i) => { const k = words(t).filter((w) => terms.includes(w) && w.length > 4)[0]; return { id: `k${i}`, front: k ? `What should you know about “${k}”?` : `Point ${i + 1}`, back: t }; }) }); continue; } }
      if (kind === 'knowledge_check') {
        const t = sec.sents.find((x) => !usedSent.has(x)); const key = t && words(t).filter((w) => terms.includes(w) && w.length > 4)[0];
        const distract = key ? likeTerms(key, terms.filter((x) => x !== key && !t!.toLowerCase().includes(x)), 3, rnd) : [];
        if (t && key && distract.length === 3) { usedSent.add(t);
          scenes.push({ id: '', type: 'knowledge_check', title: 'Quick check', source_ref: sec.ref, animation: anim, check: { prompt: `Fill the gap: “${short(t.replace(new RegExp(`\\b${key}\\b`, 'i'), '_____'), 220)}”`,
            options: shuffle([{ id: 'a', text: cap(key), correct: true, feedback: `Right: “${short(t, 180)}”` }, ...distract.map((d, i) => ({ id: `d${i}`, text: cap(d), feedback: `Not quite. The source says: “${short(t, 160)}”` }))]) } }); continue; }
      }
      if (kind === 'accordion' && sec.sents.filter((x) => !usedSent.has(x)).length >= 2) { const ss = take(sec, 4); scenes.push({ id: '', type: 'accordion', title: sec.heading || 'In detail', source_ref: sec.ref, animation: anim, cards: ss.map((t, i) => ({ id: `k${i}`, front: short(t.split(/[,;:]/)[0]!, 70), back: t })) }); continue; }
      if (kind === 'comparison' && secs[si + 1] && pass === 0) { const b = secs[si + 1]!; scenes.push({ id: '', type: 'comparison', title: `${sec.heading || 'Part A'} and ${b.heading || 'Part B'}`, source_ref: sec.ref, animation: anim,
        columns: [{ heading: sec.heading || 'Part A', points: sec.sents.slice(0, 3).map((t) => short(t, 110)) }, { heading: b.heading || 'Part B', points: b.sents.slice(0, 3).map((t) => short(t, 110)) }] }); continue; }
      if (kind === 'callout' && sec.sents.length) { const [t] = take(sec, 1); if (t) { scenes.push({ id: '', type: 'callout', title: sec.heading || 'Remember', body: short(t, 220), source_ref: sec.ref, animation: anim }); continue; } }
      const pts = sec.items.length >= 3 && pass === 0 ? sec.items.slice(0, 5) : take(sec, 4);
      if (pts.length) scenes.push({ id: '', type: 'bullets', title: sec.heading || `Key points ${si + 1}`, bullets: pts.map((t) => short(t, 170)), source_ref: sec.ref, animation: anim });
    }
    pass++;
  }
  // scenarios: one, or two for long courses
  const rules = ranked.filter((x) => /should|must|always|never|ensure|avoid|required|do not/i.test(x.t));
  for (let k = 0; !o.caseStudy && k < (o.length === 'long' ? 2 : 1); k++) {
    const sc = rules[k] ?? ranked[k + 1]; if (!sc) break;
    const wrong = shuffle([...SCENARIO_WRONG]).slice(0, 2);
    scenes.push({ id: '', type: 'scenario', title: 'Apply it', body: `A colleague asks you what to do in a situation covered by “${sc.heading || title}”. Which response is best?`, source_ref: sc.ref, animation: 'rise',
      choices: shuffle([{ id: 'c0', text: short(sc.t, 180), feedback: 'Correct: this follows the guidance in the source.', best: true }, ...wrong.map(([t, f], i) => ({ id: `c${i + 1}`, text: t, feedback: f }))]) });
  }
  if (o.caseStudy) {
    const len = o.length ?? 'standard'; const decisions = caseStudyPlan(len).filter((x) => x.kind === 'decision').length;
    const pool = rules.length ? rules : ranked.slice(1); const anchor = pool[0] ?? ranked[0];
    if (anchor) scenes.push(...(buildOfflineCaseStudy({ heading: anchor.heading || title, situation: short(anchor.t, 200), ref: anchor.ref, length: len, order: shuffle,
      decisions: Array.from({ length: decisions }, (_, k) => { const r = pool[k] ?? anchor; return { best: short(r.t, 180), ref: r.ref, wrong: shuffle([...SCENARIO_WRONG]).slice(0, 2) as [string, string][] }; }),
      lessons: ranked.slice(0, 3).map((x) => short(x.t, 140)) }) as OScene[]));
  }
  scenes.push({ id: '', type: 'bullets', title: 'Recap', bullets: ranked.slice(0, 4).map((x) => short(x.t, 160)), animation: 'fade' });
  scenes.forEach((x, i) => (x.id = `s${i + 1}`));
  return { title, description: short(ranked[0]?.t ?? `Key learning from ${title}.`, 240), topic: sections[0]?.heading?.slice(0, 40) || 'General', tags: terms.slice(0, 5), scenes, questions: offlineQuestions(title, sections, o, ranked, terms, freq, defs, sequences, rnd) };
}

/**
 * Builds the course for a template when no AI engine is configured: the usual scenes are made first, then one is picked for each slot, in order.
 * A callout, text or key-points slot that the usual scenes cannot fill is made from sentences of the source that are not used yet.
 * A slot that still cannot be filled (a step-by-step scene needs a numbered list in the source) is left out, and the report says so.
 */
function arrangeSlots(pool: OScene[], slots: Slot[], sections: Section[], withCase: boolean): OScene[] {
  const caseScenes = pool.filter((s) => isCaseStudyScene(s));
  const rest = pool.filter((s) => !isCaseStudyScene(s));
  const used = new Set<OScene>();
  const seen = new Set(pool.flatMap((s) => [s.body, ...(s.bullets ?? []), ...(s.cards ?? []).map((c) => c.back)]).filter((x): x is string => !!x));
  const spare = sections.flatMap((x) => sentencesOf(x.text).map((t) => ({ t: t.replace(/\s*\([^)]*\)/g, ''), ref: x.ref, heading: x.heading }))).filter((x) => !seen.has(x.t));
  let next = 0; let cmp = 0;
  const pick = (slot: Slot): OScene | undefined => {
    const hit = slot.role === 'opening' ? rest.find((s) => s.type === 'title')
      : slot.role === 'recap' ? rest.find((s) => s.type === slot.type && s.title === 'Recap') ?? rest.find((s) => s.type === slot.type && !used.has(s) && s.title !== 'Recap')
      : rest.find((s) => s.type === slot.type && !used.has(s) && s.title !== 'Recap');
    if (hit && !used.has(hit)) return hit;
    if (slot.type === 'callout' || slot.type === 'text') { const x = spare[next++]; return x && { id: '', type: slot.type, title: x.heading || 'Remember', body: short(x.t, 220), source_ref: x.ref, animation: 'rise' }; }
    if (slot.type === 'comparison') {
      const two = sections.filter((x) => sentencesOf(x.text).length >= 2).slice(cmp, cmp + 2); cmp += 1;
      return two.length === 2 ? { id: '', type: 'comparison', title: `${two[0]!.heading || 'Part A'} and ${two[1]!.heading || 'Part B'}`, source_ref: two[0]!.ref, animation: 'slide',
        columns: two.map((x, i) => ({ heading: x.heading || `Part ${i ? 'B' : 'A'}`, points: sentencesOf(x.text).slice(0, 3).map((t) => short(t, 110)) })) } : undefined;
    }
    if (slot.type === 'bullets') { const xs = spare.slice(next, next + 3); next += xs.length; return xs.length >= 2 ? { id: '', type: 'bullets', title: xs[0]!.heading || 'Key points', bullets: xs.map((x) => short(x.t, 170)), source_ref: xs[0]!.ref, animation: 'rise' } : undefined; }
    return undefined;
  };
  const out: OScene[] = [];
  for (const slot of slots) { const sc = pick(slot); if (sc) { used.add(sc); out.push(sc); } }
  if (withCase && caseScenes.length && out.length > 1) out.splice(out.length - 1, 0, ...caseScenes);
  return out;
}
/** The built-in generator, following the template when there is one. Templates draw from a longer pool of scenes so each slot has something to choose from. */
function offlineFor(title: string, sections: Section[], o: GenOptions): z.infer<typeof CourseZ> {
  const slots = o.template?.slots;
  if (!slots) return offline(title, sections, o);
  const pool = offline(title, sections, { ...o, length: 'long', interactive: true });
  return { ...pool, scenes: arrangeSlots(pool.scenes, slots, sections, !!o.caseStudy) };
}

function offlineQuestions(title: string, sections: Section[], o: GenOptions, ranked: { t: string; ref: string; heading: string }[], terms: string[], freq: Map<string, number>,
  defs: { term: string; def: string; ref: string }[], sequences: { heading: string; ref: string; items: string[] }[], rnd: () => number): OQ[] {
  const shuffle = <T,>(l: T[]) => [...l].sort(() => rnd() - 0.5);
  const formats = (o.formats?.length ? o.formats : ['mcq', 'true_false', 'multi', 'scenario']).filter((f) => (ALL_FORMATS as readonly string[]).includes(f));
  const qs: OQ[] = []; const usedKey = new Set<string>(); const usedSent = new Set<string>(); let seqUsed = 0; let matchUsed = 0; let wrongIdx = 0;
  const id = () => `q${qs.length + 1}`;
  const keyOf = (t: string) => words(t).filter((w) => !STOP.has(w) && w.length > 4 && terms.includes(w) && !usedKey.has(w)).sort((a, b) => freq.get(a)! - freq.get(b)!)[0];
  const make: Record<string, () => boolean> = {
    mcq: () => { for (const r of ranked) { if (usedSent.has(r.t)) continue; const key = keyOf(r.t); if (!key) continue; const re = new RegExp(`\\b${key}\\b`, 'i'); const orig = r.t.match(re)?.[0] ?? key;
      const distract = likeTerms(key, terms.filter((t) => t !== key && !r.t.toLowerCase().includes(t)), 3, rnd); if (distract.length < 3) continue;
      const opts = shuffle([orig, ...distract].map(cap)); usedKey.add(key); usedSent.add(r.t);
      qs.push({ id: id(), type: 'mcq', prompt: `Complete the statement: “${short(r.t.replace(re, '_____'), 240)}”`, options: opts.map((t, i) => ({ id: `o${i}`, text: t })), correct: [`o${opts.findIndex((t) => t.toLowerCase() === orig.toLowerCase())}`], explanation: `From the source: “${short(r.t, 200)}”`, source_ref: r.ref, topic: r.heading || title }); return true; } return false; },
    true_false: () => { for (const r of ranked) { if (usedSent.has(r.t)) continue; const d = distort(r.t, terms); const isTrue = rnd() > 0.5 || !d; usedSent.add(r.t);
      qs.push({ id: id(), type: 'true_false', prompt: short(isTrue ? r.t : d!.text, 260), options: [{ id: 'o0', text: 'True' }, { id: 'o1', text: 'False' }], correct: [isTrue ? 'o0' : 'o1'],
        explanation: isTrue ? `True: “${short(r.t, 200)}”` : `False. ${d!.why}`, source_ref: r.ref, topic: r.heading || title }); return true; } return false; },
    multi: () => { const pool = ranked.filter((r) => !usedSent.has(r.t) && r.t.length < 200); if (pool.length < 4) return false;
      const truths = pool.slice(0, 2); const fakes = pool.slice(2, 6).map((r) => distort(r.t, terms)?.text ?? null).filter(Boolean).slice(0, 2) as string[];
      if (fakes.length < 2) return false; [...truths, ...pool.slice(2, 5)].forEach((r) => usedSent.add(r.t));
      const opts = shuffle([...truths.map((r) => ({ t: r.t, ok: true })), ...fakes.map((t) => ({ t, ok: false }))]);
      qs.push({ id: id(), type: 'multi', prompt: 'Which of these statements are correct? Select all that apply.', options: opts.map((x, i) => ({ id: `o${i}`, text: short(x.t, 200) })), correct: opts.map((x, i) => (x.ok ? `o${i}` : '')).filter(Boolean),
        explanation: 'The correct statements match the source; the others change a number, a rule or a key term.', source_ref: truths[0]!.ref, topic: truths[0]!.heading || title }); return true; },
    scenario: () => { const r = ranked.find((x) => !usedSent.has(x.t) && /should|must|always|never|ensure|avoid|required|do not/i.test(x.t)) ?? ranked.find((x) => !usedSent.has(x.t)); if (!r) return false; usedSent.add(r.t);
      const wrong = [0, 1, 2].map((k) => SCENARIO_WRONG[(wrongIdx + k) % SCENARIO_WRONG.length]![0]); wrongIdx += 3;
      const opts = shuffle([{ t: short(r.t, 200), ok: true }, ...wrong.map((t) => ({ t, ok: false }))]);
      qs.push({ id: id(), type: 'scenario', prompt: `You are dealing with a situation covered by “${r.heading || title}”. What is the right thing to do?`, options: opts.map((x, i) => ({ id: `o${i}`, text: x.t })), correct: [`o${opts.findIndex((x) => x.ok)}`],
        explanation: `The guidance says: “${short(r.t, 200)}”`, source_ref: r.ref, topic: r.heading || title }); return true; },
    match: () => { let pairs: { l: string; r: string; ref: string }[] = [];
      if (defs.length - matchUsed >= 3) { pairs = defs.slice(matchUsed, matchUsed + 4).map((d) => ({ l: d.term, r: short(d.def, 90), ref: d.ref })); matchUsed += pairs.length; }
      else { const secs = sections.filter((s) => s.heading && sentencesOf(s.text)[0]).slice(matchUsed, matchUsed + 4); matchUsed += secs.length; pairs = secs.map((s) => ({ l: s.heading, r: short(sentencesOf(s.text)[0]!, 90), ref: s.ref })); }
      if (pairs.length < 3) return false;
      const right = shuffle(pairs.map((p, i) => ({ id: `r${i + 1}`, text: p.r })));
      qs.push({ id: id(), type: 'match', prompt: 'Match each item with its description', left_options: pairs.map((p, i) => ({ id: `l${i + 1}`, text: p.l })), right_options: right,
        correct: Object.fromEntries(pairs.map((_, i) => [`l${i + 1}`, `r${i + 1}`])), explanation: 'Each description is taken from the matching part of the source.', source_ref: pairs[0]!.ref, topic: title }); return true; },
    ordering: () => { const sq = sequences[seqUsed++]; if (!sq) return false; const items = sq.items.slice(0, 5).map((t, i) => ({ id: `o${i + 1}`, text: short(t.split(/[:–—]\s+/)[0]!, 90) }));
      qs.push({ id: id(), type: 'ordering', prompt: `Put the steps of “${sq.heading || 'the process'}” in the right order`, options: shuffle(items), correct: items.map((x) => x.id), explanation: 'This is the order given in the source.', source_ref: sq.ref, topic: sq.heading || title }); return true; },
  };
  let guard = 0; const dead = new Set<string>();
  while (qs.length < o.questionCount && guard++ < o.questionCount * 6 && dead.size < formats.length) {
    const f = formats[guard % formats.length]!; if (dead.has(f)) continue;
    if (!make[f]!()) dead.add(f);
  }
  // top up with true/false from any remaining sentence so the requested count is met when the source allows it
  while (qs.length < o.questionCount && make.true_false!()) { /* keep going */ }
  // small documents: ask about the same facts again in a different way (never the same prompt twice)
  if (qs.length < o.questionCount) {
    usedSent.clear(); usedKey.clear(); const seen = new Set(qs.map((q) => q.prompt)); let g = 0;
    while (qs.length < o.questionCount && g++ < o.questionCount * 4) {
      const before = qs.length; const ok = (g % 2 ? make.mcq! : make.true_false!)();
      if (!ok && !(g % 2 ? make.true_false! : make.mcq!)()) break;
      if (qs.length > before && seen.has(qs[qs.length - 1]!.prompt)) qs.pop(); else if (qs.length > before) seen.add(qs[qs.length - 1]!.prompt);
    }
  }
  return qs.map((q, i) => ({ ...q, id: `q${i + 1}` }));
}

// ------------------------------------------------------------------ public API
export async function generateCourse(title: string, sections: Section[], o: GenOptions, provider: ProviderConfig): Promise<GeneratedCourse> {
  let course: z.infer<typeof CourseZ> | null = null; let used = 'offline';
  if (provider.kind !== 'offline') {
    try {
      const raw = await callLLM(provider, o.system ?? SYSTEM, prompt(title, sections, o));
      const parsed = CourseZ.safeParse(parseJsonLoose(raw));
      if (parsed.success) { course = parsed.data; used = provider.kind; }
      else throw new Error('AI returned an invalid course structure: ' + parsed.error.issues.slice(0, 2).map((i) => i.path.join('.') + ' ' + i.message).join('; '));
    } catch (e) {
      console.error('[ai] provider failed, falling back to offline generator:', (e as Error).message);
    }
  }
  course ??= offlineFor(title, sections, o);
  const refs = new Set(sections.map((s) => s.ref));
  const refIssues: { where: string; ref: string }[] = [];
  const fixRef = (r?: string, where?: string) => { if (r && !refs.has(r) && where) refIssues.push({ where, ref: r.slice(0, 40) }); return r && refs.has(r) ? r : sections[0]?.ref; };
  const badRef = (r?: string) => (r && !refs.has(r) ? r.slice(0, 40) : undefined);
  // normalise ids, ensure valid answers
  const questions: Question[] = course.questions.slice(0, Math.max(o.questionCount, 1)).flatMap((q, i): Question[] => {
    const base = { ...q, id: `q${i + 1}`, points: 10, source_ref: fixRef(q.source_ref), __bad: badRef(q.source_ref) };
    if (q.type === 'match') {
      const l = q.left_options ?? []; const r = q.right_options ?? []; const c = Array.isArray(q.correct) ? {} : q.correct;
      const ok = l.length >= 2 && l.every((x) => r.some((y) => y.id === c[x.id]));
      return ok ? [{ ...base, correct: c, time_sec: 60 }] : [];
    }
    const opts = q.options ?? []; if (opts.length < 2) return [];
    const ids = new Set(opts.map((x) => x.id)); const list = Array.isArray(q.correct) ? q.correct.filter((c) => ids.has(c)) : [];
    if (q.type === 'ordering') return list.length === opts.length ? [{ ...base, options: opts, correct: list, time_sec: 60 }] : [];
    return [{ ...base, options: opts, correct: list.length ? (q.type === 'multi' ? list : [list[0]!]) : [opts[0]!.id], time_sec: q.type === 'multi' ? 45 : 30 }];
  }).map((q, i) => { const { __bad, ...rest } = q as Question & { __bad?: string }; if (__bad) refIssues.push({ where: `Question ${i + 1}`, ref: __bad }); return { ...rest, id: `q${i + 1}` }; });
  const rawScenes = course.scenes.map((s, i) => ({ ...s, id: `s${i + 1}`, source_ref: s.source_ref ? fixRef(s.source_ref, `Scene ${i + 1}`) : undefined,
    ...(s.cards ? { cards: s.cards.map((c, k) => ({ id: c.id ?? `k${k}`, front: c.front, back: c.back })) } : {}) })) as Scene[];
  const scenes = markCaseDecisions(polishScenes(rawScenes, { keepStructure: !!o.template?.slots }));           // clean text, meaningful unique titles, varied types, one idea per slide
  const words = scenes.reduce((a, s) => a + [s.body, ...(s.bullets ?? []), ...(s.cards ?? []).flatMap((c) => [c.front, c.back]), s.check?.prompt].join(' ').split(/\s+/).length, 0);
  return {
    instructionNotes: course.instruction_notes, slotReport: o.template ? matchSlots(o.template, scenes) : null,
    title: tidyText(course.title).slice(0, 200) || title, description: tidyText(course.description), topic: course.topic || 'General', tags: (course.tags ?? []).slice(0, 8), provider: used, refIssues,
    duration: Math.max(5, Math.round(words / 140 + scenes.length * 0.4 + questions.length * 0.6)),
    content: { ...(o.template?.key === 'animated_lesson' ? { format: 'animated' as const } : {}), scenes, quiz: { pass_mark: o.passMark, shuffle: true, time_limit_sec: questions.length * 35, questions }, sources: sections.map((s) => ({ ref: s.ref, excerpt: s.text.slice(0, 600), location: s.location })) },
  };
}

export async function touchUpScene(scene: Scene, instruction: string, provider: ProviderConfig, system: string = SYSTEM): Promise<Partial<Scene>> {
  if (provider.kind !== 'offline') {
    const raw = await callLLM(provider, system, `Rewrite this learning scene. Instruction: ${instruction}. Keep the same JSON keys and type, keep facts unchanged. Return only the JSON object.\n${JSON.stringify(scene)}`, 1500);
    const r = SceneZ.partial().safeParse(parseJsonLoose(raw));
    if (r.success) { const { cards, ...rest } = r.data; return { ...rest, id: scene.id, type: scene.type, ...(cards ? { cards: cards.map((c, k) => ({ id: c.id ?? scene.cards?.[k]?.id ?? `k${k}`, front: c.front, back: c.back })) } : {}) }; }
  }
  // offline: deterministic, honest transformations
  if (scene.cards?.length) {
    if (/shorter|concise/i.test(instruction)) return { cards: scene.cards.map((c) => ({ ...c, back: sentencesOf(c.back.includes('.') ? c.back : c.back + '.')[0] ?? c.back })) };
    if (/key points|bullets/i.test(instruction)) return { type: 'bullets', bullets: scene.cards.map((c) => `${c.front}: ${c.back}`) };
  }
  const text = [scene.body, ...(scene.bullets ?? [])].filter(Boolean).join(' ');
  const sents = sentencesOf(text.includes('.') ? text : text + '.');
  if (/shorter|concise/i.test(instruction)) return { body: sents.slice(0, 1).join(' ') || scene.body, bullets: scene.bullets?.slice(0, 3).map((b) => b.split(/[,;—-]/)[0]!.trim()) };
  if (/key points|bullets/i.test(instruction)) return { type: 'bullets', bullets: (sents.length ? sents : [text]).slice(0, 5) };
  if (/simpl/i.test(instruction)) return { body: scene.body?.replace(/\b(utilise|utilize)\b/gi, 'use').replace(/\b(in order to)\b/gi, 'to').replace(/\b(approximately)\b/gi, 'about').replace(/\b(commence)\b/gi, 'start') };
  if (/engag/i.test(instruction)) return { title: scene.title?.endsWith('?') ? scene.title : `${scene.title ?? 'Did you know'}?`, animation: 'zoom' };
  if (/example/i.test(instruction)) return { body: `${scene.body ?? ''}\n\nFor example: think of the last client conversation where this applied, and what you would do differently.` };
  return {};
}

export async function moreQuestions(content: ModuleContent, count: number, provider: ProviderConfig, system: string = SYSTEM): Promise<Question[]> {
  const sections: Section[] = (content.sources?.length ? content.sources.map((s) => ({ ref: s.ref, heading: s.location ?? '', text: s.excerpt, location: s.location ?? '' }))
    : content.scenes.map((s, i) => ({ ref: `SC${i + 1}`, heading: s.title ?? '', text: [s.body, ...(s.bullets ?? [])].filter(Boolean).join('. ') + '.', location: `Scene ${i + 1}` })));
  const existing = new Set(content.quiz.questions.map((q) => q.prompt));
  if (provider.kind !== 'offline') {
    try {
      const raw = await callLLM(provider, system, `Write ${count} NEW quiz questions (mix of scenario, mcq, multi) different from these existing prompts: ${JSON.stringify([...existing])}. Use the JSON shape {"questions":[{"id":"","type":"mcq","prompt":"","options":[{"id":"o0","text":""}],"correct":["o0"],"explanation":"","source_ref":""}]}.\nSOURCES:\n${sections.map((s) => `[${s.ref}] ${s.text}`).join('\n')}`, 3000);
      const r = z.object({ questions: z.array(QuestionZ) }).safeParse(parseJsonLoose(raw));
      if (r.success) return r.data.questions.slice(0, count).map((q, i) => ({ ...q, id: `q${Date.now().toString(36)}${i}`, points: 10, time_sec: 30 }));
    } catch (e) { console.error('[ai] more questions failed', (e as Error).message); }
  }
  const gen = offline('Additional questions', sections, { questionCount: count + content.quiz.questions.length + 3, passMark: 70, tone: 'professional' }).questions
    .filter((q) => !existing.has(q.prompt)).slice(0, count);
  return gen.map((q, i) => ({ ...q, id: `q${Date.now().toString(36)}${i}`, points: 10, time_sec: 30 }));
}
