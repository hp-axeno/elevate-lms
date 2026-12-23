// Builds a quick overview (the animated, voiced "watch first" player) from the scenes of a course, with no AI call and no invented facts:
// every headline, caption and card is taken from the course text, only shortened to fit the screen.
// Returns null when the course has too little to say (fewer than 4 usable scenes). The result is always checked against the same rules as the
// hand-written overviews: schema, and an on-screen layout audit. Text that does not fit is shortened first, and a scene is dropped only as a last resort.
import type { ModuleContent, Scene } from '../types';
import { ExplainerSchema, type ExplainerDef, type ExplainerScene } from './types';
import { auditLayout } from './visuals';

export const MIN_CONTENT_SCENES = 4;
const MAX_CONTENT_SCENES = 6;
const MAX_LEVEL = 2;                                                        // 0 = full text, 1 = shorter, 2 = shortest
// Quiz-style scenes are skipped: they are questions, not something to watch.
const SKIP = new Set(['title', 'scenario', 'knowledge_check', 'image', 'video', 'hotspot']);

const squash = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const trimEnd = (s: string) => s.replace(/[\s,;:–—-]+$/, '');
/** Shorten to at most n characters at a word boundary, with an ellipsis when something was cut. */
export function clip(s: string | undefined, n: number): string {
  const t = squash(s); if (t.length <= n) return t;
  const cut = t.slice(0, n - 1); const sp = cut.lastIndexOf(' ');
  return trimEnd(sp > n * 0.5 ? cut.slice(0, sp) : cut) + '…';
}
/** The first words that fit in n characters, no ellipsis (for short labels such as flow step names). */
const label = (s: string | undefined, n: number) => { const w = squash(s).split(' '); let out = ''; for (const x of w) { const next = out ? `${out} ${x}` : x; if (next.length > n) break; out = next; } return trimEnd(out || squash(s).slice(0, n)); };
export const sentences = (s: string | undefined) => squash(s).split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 1);
/** A caption read aloud: at most 25 words, no ellipsis, ending with a single full stop. */
export function caption(s: string | undefined): string {
  const w = squash(s).replace(/…+/g, '').split(' ').filter(Boolean); const t = trimEnd(w.slice(0, 25).join(' ')).replace(/([.!?])[.!?]+$/, '$1');
  return /[.!?]$/.test(t) ? t : t + '.';
}
const ok = (s: string | undefined) => squash(s).length > 1;
const pick3 = <T,>(lvl: number, a: T, b: T, c: T): T => [a, b, c][Math.min(lvl, MAX_LEVEL)]!;

type Built = Omit<ExplainerScene, 'id'> & { full: string };

export function convert(sc: Scene, n: number, lvl = 0): Built | null {
  const full = squash(sc.title) || 'Key idea'; const title = clip(full, 28); const source = clip(`Scene ${n}: ${full}`, 60);
  const base = { title, full, source, idea: '', animation: '' };
  const cl = pick3(lvl, 44, 36, 28);
  if (sc.type === 'bullets') {
    const items = (sc.bullets ?? []).filter(ok).slice(0, 4); if (items.length < 2) return null;
    return { ...base, captions: items.map(caption), visual: { kind: 'checklist', items: items.map((t, i) => ({ text: clip(t, cl), line: i })) } };
  }
  if (sc.type === 'text' || sc.type === 'callout' || sc.type === 'quote') {
    const ss = sentences(sc.body).slice(0, 3); if (ss.length < 2) return null;
    return { ...base, captions: ss.map(caption), visual: { kind: 'checklist', items: ss.map((t, i) => ({ text: clip(t, cl), line: i })) } };
  }
  if (sc.type === 'steps' || sc.type === 'timeline') {
    const st = (sc.cards ?? []).filter((c) => ok(c.front)).slice(0, 5); if (st.length < 3) return null;
    const tl = pick3(lvl, 70, 40, 0);
    return { ...base, captions: st.slice(0, 4).map((c) => caption(`${squash(c.front)}: ${squash(c.back)}`)), visual: { kind: 'flow', steps: st.map((c, i) => ({ title: label(c.front, 11), ...(tl && ok(c.back) ? { text: clip(c.back, tl) } : {}), line: Math.min(i, 3) })) } };
  }
  if (sc.type === 'flipcards' || sc.type === 'accordion') {
    const cs = (sc.cards ?? []).filter((c) => ok(c.front) && ok(c.back)).slice(0, 4); if (cs.length < 2) return null;
    const tl = pick3(lvl, 100, 60, 0);
    return { ...base, captions: cs.map((c) => caption(`${squash(c.front)}: ${sentences(c.back)[0] ?? squash(c.back)}`)), visual: { kind: 'cards', cards: cs.map((c, i) => ({ title: clip(c.front, 24), ...(tl ? { text: clip(c.back, tl) } : {}), line: i })) } };
  }
  if (sc.type === 'comparison') {
    const [a, b] = sc.columns ?? []; const il = pick3(lvl, 56, 40, 28); const cnt = pick3(lvl, 3, 2, 1);
    const pa = (a?.points ?? []).filter(ok).slice(0, cnt), pb = (b?.points ?? []).filter(ok).slice(0, cnt);
    if (!a || !b || !pa.length || !pb.length || !ok(a.heading) || !ok(b.heading)) return null;
    return { ...base, captions: [caption(`${squash(a.heading)}: ${pa[0]}`), caption(`${squash(b.heading)}: ${pb[0]}`)],
      visual: { kind: 'compare', left: { label: clip(a.heading, 14), items: pa.map((t) => ({ text: clip(t, il), line: 0 })) }, right: { label: clip(b.heading, 14), items: pb.map((t) => ({ text: clip(t, il), line: 1 })) } } };
  }
  if (sc.type === 'stat') {
    if (!sc.stat || !ok(sc.stat.label)) return null;
    // "24 hours" -> value "24", unit "hours"; a value that still does not fit is left out rather than guessed
    const raw = squash(sc.stat.value); const m = /^(\S+)\s+(.+)$/.exec(raw); const value = raw.length <= 6 ? raw : m?.[1] ?? ''; const unit = raw.length <= 6 ? '' : squash(m?.[2]);
    if (!value || value.length > 6 || unit.length > 18) return null;
    return { ...base, captions: [caption(full), caption(`${raw} ${squash(sc.stat.label)}`)], visual: { kind: 'big', value, ...(unit ? { unit } : {}), label: clip(sc.stat.label, 110) } };
  }
  return null;
}

/** Evenly spread picks when there are more candidates than room. */
const spread = <T,>(list: T[], max: number): T[] => (list.length <= max ? list : Array.from({ length: max }, (_, i) => list[Math.round((i * (list.length - 1)) / (max - 1))]!));

/** One-sentence callouts and notes cannot make a scene alone: gather them into one "Worth remembering" list, in course order. */
function gatherLone(scenes: Scene[]): Scene[] {
  const lone: string[] = []; const rest: Scene[] = [];
  scenes.forEach((sc) => { if ((sc.type === 'callout' || sc.type === 'text' || sc.type === 'quote') && sentences(sc.body).length === 1) lone.push(sentences(sc.body)[0]!); else rest.push(sc); });
  return lone.length >= 2 ? [...rest, { id: 'lone', type: 'bullets', title: 'Worth remembering', bullets: lone.slice(0, 4) }] : scenes;
}

/** How many scenes of a course can be turned into overview screens (a quick overview needs MIN_CONTENT_SCENES). */
export function suitableSceneCount(content: Pick<ModuleContent, 'scenes'>): number {
  return gatherLone(content.scenes).filter((sc, i) => !SKIP.has(sc.type) && convert(sc, i + 1)).length;
}

export function buildOverviewFromCourse(courseTitle: string, content: Pick<ModuleContent, 'scenes'>): ExplainerDef | null {
  const src = gatherLone(content.scenes);
  const cands = src.map((sc, i) => ({ sc, n: i + 1, lvl: 0 })).filter(({ sc, n }) => !SKIP.has(sc.type) && convert(sc, n));
  if (cands.length < MIN_CONTENT_SCENES) return null;
  let picked = spread(cands, MAX_CONTENT_SCENES);
  for (let attempt = 0; attempt < 12; attempt++) {
    const built = picked.map((p) => convert(p.sc, p.n, p.lvl)!);
    const def = assemble(courseTitle, built); if (!def) return null;
    const bad = new Set(auditLayout(def).map((p) => Number(/^scene (\d+):/.exec(p)?.[1] ?? 0)).filter(Boolean).map((n) => n - 2).filter((i) => i >= 0 && i < picked.length));   // scene 1 is the intro, so content scene i is scene i + 2
    if (!bad.size) return def;
    // the intro and the closing list are ours and short; anything wrong there cannot be fixed by shortening course text
    if (auditLayout(def).some((p) => /^scene (1|\d+):/.test(p) && (Number(/^scene (\d+):/.exec(p)![1]) === 1 || Number(/^scene (\d+):/.exec(p)![1]) === def.scenes.length))) return null;
    picked = picked.flatMap((p, i) => (!bad.has(i) ? [p] : p.lvl < MAX_LEVEL ? [{ ...p, lvl: p.lvl + 1 }] : []));
    if (picked.length < MIN_CONTENT_SCENES) return null;
  }
  return null;
}

function assemble(courseTitle: string, picked: Built[]): ExplainerDef | null {
  const course = squash(courseTitle); const named = picked.map((p) => p.full);
  const intro: Built = { title: 'What this covers', full: '', source: clip(`Course: ${course}`, 60), idea: '', animation: '',
    captions: [caption(`A quick overview of ${course}`), caption(`It covers ${named.slice(0, 3).join(', ')}`)],
    visual: { kind: 'cards', cards: picked.slice(0, 3).map((p, i) => ({ title: clip(p.full, 24), line: Math.min(i, 1) })) } };
  const recap: Built = { title: 'Key ideas', full: '', source: clip(`Course: ${course}`, 60), idea: '', animation: '',
    captions: [caption('That is the overview'), caption(`Remember ${named.slice(0, 3).join(', ')}`)],
    visual: { kind: 'checklist', items: named.slice(0, 5).map((t) => ({ text: clip(t, 44), line: 1 })) } };
  const def = { version: 1 as const, language: 'en' as const, title: clip(`${course}: quick overview`, 120), scenes: [intro, ...picked, recap].map(({ full: _f, ...s }, i) => ({ ...s, id: `ov${i + 1}` })) };
  const parsed = ExplainerSchema.safeParse(def);
  return parsed.success ? parsed.data : null;
}
