// Post-processing for generated courses (offline generator AND AI provider output):
//  • clean extraction artefacts ("Page 3", a stray leading "Description", missing spaces after full stops)
//  • meaningful, unique scene titles derived from the content (never "Key points 4")
//  • variety: at most two scenes of the same type in a row
//  • one idea per slide: ≤ 5 bullets of ≤ 12 words, body ≤ 60 words
import type { Scene } from '../types';
import { isCaseStudyScene } from './case-study';

const GENERIC_HEADING = /^(description|details|page\s*[|:.\-–—/]?\s*\d+(?:\s*(?:of|\/)\s*\d+)?|section\s*[|:.\-–—/]?\s*\d+|part\s*[|:.\-–—/]?\s*\d+|untitled|contents|table of contents|slide\s*\d+)$/i;
export const isGenericHeading = (h?: string | null) => !h || !h.trim() || GENERIC_HEADING.test(h.trim());
/** Titles that carry no meaning: "Key points 4", "Part 2", empty. Intentional labels such as "Recap" or "Quick check" are fine. */
/** 'Page | 8 and Page | 9' is two generic headings joined, so it is as empty as one. */
const allGeneric = (t: string) => t.split(/\s+(?:and|&)\s+/i).every((p) => GENERIC_HEADING.test(p.trim()));
export const isMeaninglessTitle = (t?: string | null) => !t || !t.trim() || allGeneric(t.trim()) || /^key points?\s*\d*$/i.test(t.trim()) || /^(part|section|point|slide|scene)\s*\d+$/i.test(t.trim()) || GENERIC_HEADING.test(t.trim());

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Repairs the usual text-extraction damage without changing any facts. */
export function tidyText(input: string | undefined | null): string {
  if (!input) return '';
  let s = input.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ');
  s = s.replace(/^[ \t]*Page\s*[|:.\-–—]?\s*\d+(?:\s*(?:of|\/)\s*\d+)?[ \t]*$/gim, '');           // a line that is only a page marker
  s = s.replace(/\s*\bPage\s*\|\s*\d+\b[ \t]*/gi, ' ').replace(/^\s+/, '').replace(/^[a-z]/, (c) => c.toUpperCase());   // 'Page | 4' is always a page marker, wherever it sits
  s = s.replace(/^\s*Page\s+\d+(?:\s*(?:of|\/)\s*\d+)?\s+(?=[A-Z])/, '');            // "Page 3 Our values…" at the start
  s = s.replace(/\s+Page\s+\d+(?:\s*(?:of|\/)\s*\d+)?\s*$/i, '');                     // trailing "… Page 3"
  s = s.replace(/^\s*(?:Description|Details|Header|Footer)\s+(?=[A-Z])/, '');          // stray label glued to the first sentence
  s = s.replace(/([a-z0-9)])([.!?])(?=[A-Z][a-z])/g, '$1$2 ');                         // "…policy.Gifts must…" -> "…policy. Gifts must…"
  s = s.replace(/([a-z])([,;:])(?=[A-Za-z])/g, '$1$2 ');                               // "gifts,hospitality" -> "gifts, hospitality"
  return s.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

const STOPEND = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'to', 'in', 'on', 'for', 'with', 'by', 'at', 'is', 'are', 'that', 'which', 'as', 'within', 'over', 'above', 'below', 'before', 'after', 'than', 'under', 'from', 'into', 'per', 'during', 'about', 'between']);
const trimTail = (w: string[]) => { const a = [...w]; while (a.length > 2 && STOPEND.has(a[a.length - 1]!.toLowerCase().replace(/[^a-z]/g, ''))) a.pop(); return a; };
const PEOPLE = /^(employees?|staff|colleagues?|everyone|associates?|managers?|people|team members?|users?|anyone|directors?|suppliers?|partners?|contractors?|you|we|dealers?|advisers?|advisors?)$/i;
const MODAL = /^(?:all |every |any |each |the )?([A-Za-z’' -]{2,40}?)\s+(must not|should not|cannot|must|should|shall|needs? to|are required to|is required to|are expected to|can|may)\s+(.+)$/i;
const DEFN = /^((?:the |a |an )?[A-Za-z0-9’'/ -]{3,40}?)\s+(is|are|means|refers to)\s+\S/i;

/** A short, meaningful title from a sentence: "All employees must declare gifts over ₹5,000" -> "Who must declare gifts over ₹5,000?" */
export function deriveTitle(text: string, max = 56): string {
  const t = tidyText(text).replace(/^[•\-*–\d.)\s]+/, '');
  const first = (t.split(/(?<=[.!?])\s+/)[0] ?? t).replace(/[.!?]+$/, '').trim();
  if (!first) return '';
  const m = MODAL.exec(first);
  if (m && PEOPLE.test(m[1]!.trim())) {
    const rest = trimTail(m[3]!.split(/\s+/).slice(0, 5)).join(' ').replace(/[,;:]$/, '');
    const q = cap(`who ${m[2]!.toLowerCase().replace(/^needs? to$/, 'must').replace(/^(are|is) (required|expected) to$/, 'must')} ${rest}?`);
    if (q.length <= max + 6) return q;
  }
  const d = DEFN.exec(first);
  if (d) {
    const term = /[A-Z].*[A-Z]/.test(d[1]!) ? d[1]!.trim() : d[1]!.trim().toLowerCase();
    const q = cap(`what ${d[2]!.toLowerCase() === 'are' ? 'are' : 'is'} ${term}?`);
    if (q.length <= max + 6) return q;
  }
  let out = trimTail(first.split(/\s+/).slice(0, 7)).join(' ').replace(/[,;:–-]+$/, '');
  if (out.length > max) out = out.slice(0, out.lastIndexOf(' ', max) > 10 ? out.lastIndexOf(' ', max) : max).trim();
  return cap(out);
}

/** ≤ n words. Prefers a clause boundary so the cut reads naturally; otherwise cuts at n words with an ellipsis. */
export function limitWords(t: string, n: number): string {
  const w = t.trim().split(/\s+/); if (w.length <= n) return t.trim();
  const head = w.slice(0, n).join(' ');
  const cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '), head.lastIndexOf(' – '), head.lastIndexOf(' — '));
  if (cut > 0 && head.slice(0, cut).split(/\s+/).length >= 5) return head.slice(0, cut).replace(/[,;:–—\s]+$/, '');
  return head.replace(/[,;:–—\s]+$/, '') + '…';
}
const limitBody = (t: string, n = 60) => {
  if (t.split(/\s+/).length <= n) return t;
  const out: string[] = []; let count = 0;
  for (const s of t.split(/(?<=[.!?])\s+/)) { const c = s.split(/\s+/).length; if (count + c > n && out.length) break; out.push(s); count += c; }
  const joined = out.join(' '); return joined.split(/\s+/).length > n ? limitWords(joined, n) : joined;
};
const words = (t?: string) => (t ?? '').trim().split(/\s+/).filter(Boolean).length;
const textOfScene = (s: Scene) => s.body || s.bullets?.[0] || s.cards?.[0]?.back || s.cards?.[0]?.front || s.check?.prompt || s.columns?.[0]?.points?.[0] || s.stat?.label || '';

function tidyScene(s: Scene): Scene {
  const o: Scene = { ...s };
  if (o.title !== undefined) o.title = tidyText(o.title);
  if (o.body !== undefined) o.body = tidyText(o.body);
  if (o.bullets) o.bullets = o.bullets.map(tidyText).filter(Boolean);
  if (o.cards) o.cards = o.cards.map((c) => ({ ...c, front: tidyText(c.front), back: tidyText(c.back) }));
  if (o.stat) o.stat = { value: tidyText(o.stat.value), label: tidyText(o.stat.label) };
  if (o.columns) o.columns = o.columns.map((c) => ({ heading: tidyText(c.heading), points: c.points.map(tidyText).filter(Boolean) }));
  if (o.check) o.check = { ...o.check, prompt: tidyText(o.check.prompt), options: o.check.options.map((x) => ({ ...x, text: tidyText(x.text), feedback: x.feedback ? tidyText(x.feedback) : x.feedback })) };
  if (o.choices) o.choices = o.choices.map((c) => ({ ...c, text: tidyText(c.text), feedback: tidyText(c.feedback) }));
  return o;
}

let seq = 0; const nid = (p: string) => `${p}${++seq}`;
const looksSequential = (s: Scene) => /\b(step|process|procedure|how to|stages?|checklist)\b/i.test(s.title ?? '');
/** Re-express a run of bullets as another scene type, keeping every point. */
function convertBullets(s: Scene, to: 'accordion' | 'flipcards' | 'steps'): Scene {
  const items = s.bullets ?? [];
  const seen = new Set<string>();
  const cards = items.map((b) => {
    let f = deriveTitle(b, 46) || limitWords(b, 5); if (seen.has(f.toLowerCase())) f = limitWords(b, 6); seen.add(f.toLowerCase());
    return { id: nid('k'), front: to === 'steps' ? limitWords(b, 12) : f, back: to === 'steps' ? '' : b };
  });
  const { bullets: _b, ...rest } = s; void _b;
  return { ...rest, type: to, cards };
}
/** Break up runs of 3+ identical scene types (max two in a row). */
function varyTypes(list: Scene[]): Scene[] {
  const out = [...list]; const rot: ('accordion' | 'flipcards' | 'steps')[] = ['accordion', 'flipcards', 'accordion']; let r = 0;
  for (let i = 2; i < out.length; i++) {
    if (out[i]!.type !== out[i - 1]!.type || out[i]!.type !== out[i - 2]!.type) continue;
    if (isCaseStudyScene(out[i]!)) continue;                                                 // a case study keeps its order
    const s = out[i]!;
    if (s.type === 'bullets' && (s.bullets?.length ?? 0) >= 2) { out[i] = convertBullets(s, looksSequential(s) ? 'steps' : rot[r++ % rot.length]!); continue; }
    if (s.type === 'text' && s.body && words(s.body) <= 45) { out[i] = { ...s, type: 'callout' }; continue; }
    const j = out.findIndex((x, k) => k > i && x.type !== s.type && k <= i + 3 && !isCaseStudyScene(x));                 // otherwise swap with a nearby different scene
    if (j > 0) [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
/** One idea per slide: ≤ 5 bullets of ≤ 12 words; body ≤ 60 words. Over-long bullet lists continue on a new slide. */
function oneIdea(list: Scene[]): Scene[] {
  const out: Scene[] = [];
  for (const s of list) {
    if (s.type === 'bullets' && s.bullets) {
      const b = s.bullets.map((x) => limitWords(x, 12));
      if (b.length <= 5) { out.push({ ...s, bullets: b }); continue; }
      for (let i = 0; i < b.length; i += 5) out.push({ ...s, id: i ? nid('s') : s.id, bullets: b.slice(i, i + 5), title: i ? '' : s.title });  // title re-derived later
      continue;
    }
    out.push(s.body && ['text', 'callout', 'title', 'quote'].includes(s.type) ? { ...s, body: limitBody(s.body, s.type === 'title' ? 40 : 60) } : s);
  }
  return out;
}
/** Meaningful, unique titles. Types whose title is a label (title, quote, stat) are left alone. */
function retitle(list: Scene[]): Scene[] {
  const used = new Set<string>(); const NO_RETITLE = new Set(['title', 'quote', 'stat', 'image', 'video']);
  return list.map((s) => {
    let t = s.title?.trim() ?? '';
    if (!NO_RETITLE.has(s.type) && (isMeaninglessTitle(t) || used.has(t.toLowerCase()))) {
      const cands = [deriveTitle(textOfScene(s)), deriveTitle(s.bullets?.[1] ?? ''), deriveTitle(s.cards?.[1]?.back ?? ''), deriveTitle(s.body ?? '')].filter(Boolean);
      t = cands.find((c) => !used.has(c.toLowerCase())) ?? t;
    }
    if (t && used.has(t.toLowerCase())) { let n = 2; while (used.has(`${t} (part ${n})`.toLowerCase())) n++; t = `${t} (part ${n})`; }
    if (t) used.add(t.toLowerCase());
    return { ...s, title: t || s.title };
  });
}

/** With keepStructure (a course built from a template) the order and the scene types are never changed: text is tidied, long lists are cut to 5 points, titles are made unique. */
export function polishScenes(scenes: Scene[], opts: { keepStructure?: boolean } = {}): Scene[] {
  seq = 0;
  const tidy = scenes.map(tidyScene);
  if (opts.keepStructure) {
    const fixed = tidy.map((s) => (s.type === 'bullets' && s.bullets ? { ...s, bullets: s.bullets.slice(0, 5).map((b) => limitWords(b, 12)) } : s.body && ['text', 'callout', 'title', 'quote'].includes(s.type) ? { ...s, body: limitBody(s.body, s.type === 'title' ? 40 : 60) } : s));
    return retitle(fixed).map((s, i) => ({ ...s, id: `s${i + 1}` }));
  }
  const varied = varyTypes(tidy);
  const slim = oneIdea(varied);
  const titled = retitle(varyTypes(slim));
  return titled.map((s, i) => ({ ...s, id: `s${i + 1}` }));
}

/** Longest run of one scene type (used by tests and by the editor warning). */
export function maxRun(scenes: Pick<Scene, 'type'>[]): number { let best = 0, run = 0; scenes.forEach((s, i) => { run = i && s.type === scenes[i - 1]!.type ? run + 1 : 1; best = Math.max(best, run); }); return best; }
