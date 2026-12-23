// Finds business figures (money, percentages, quantities with a unit, dates, large numbers) in generated text that do not appear in the
// uploaded source, so an author can check them. Pure logic. Flag only: it never blocks.
// Deliberately ignored to keep the noise down: step and list numbers, small bare numbers, course timings in minutes, and bare years.

const UNITS = 'days?|weeks?|months?|years?|hours?|km|kg|miles?|metres?|meters?|litres?|liters?|mph|kph';
const MONTHS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';
const ONES: Record<string, number> = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const WORDS = [...Object.keys(ONES), ...Object.keys(TENS), 'hundred'].join('|');
const SCALE: Record<string, number> = { k: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9, lakh: 1e5, crore: 1e7 };

export type Figure = { display: string; key: string; kind: 'money' | 'percent' | 'quantity' | 'date' | 'number'; pos?: number };

const clean = (n: number) => String(Math.round(n * 1e6) / 1e6);
const numberOf = (raw: string, scale?: string) => Number(raw.replace(/,/g, '')) * (scale ? (SCALE[scale.toLowerCase()] ?? 1) : 1);

/** "twenty five", "twenty-five", "ninety" and "hundred" to a number; undefined if it is not a number word. */
export function wordsToNumber(words: string): number | undefined {
  const parts = words.toLowerCase().split(/[-\s]+/).filter(Boolean);
  if (!parts.length || parts.length > 2) return undefined;
  if (parts.length === 1) return parts[0] === 'hundred' ? 100 : (ONES[parts[0]!] ?? TENS[parts[0]!]);
  const t = TENS[parts[0]!]; const o = ONES[parts[1]!];
  return t !== undefined && o !== undefined && o >= 1 && o <= 9 ? t + o : undefined;
}
const NUMBER_WORD = String.raw`(?:(?:${Object.keys(TENS).join('|')})[-\s](?:one|two|three|four|five|six|seven|eight|nine)|${WORDS})`;

/** Every business figure in a piece of text, normalised so "20%", "20 per cent" and "twenty percent" compare equal. */
export function figuresIn(text: string): Figure[] {
  const out: Figure[] = []; const seen = new Set<string>();
  const taken: [number, number][] = [];
  const push = (f: Figure, s: number, e: number) => { const id = `${f.kind}:${f.key}:${f.display}`; if (!seen.has(id)) { seen.add(id); out.push({ ...f, pos: s }); } taken.push([s, e]); };
  const free = (s: number, e: number) => !taken.some(([a, b]) => s < b && e > a);

  for (const m of text.matchAll(/(?:[£$€₹]|\b(?:USD|GBP|EUR|INR|Rs\.?)\s?)\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(k|m|bn|million|billion|lakh|crore)\b)?/gi))
    push({ display: m[0].trim(), key: clean(numberOf(m[1]!, m[2])), kind: 'money' }, m.index!, m.index! + m[0].length);
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(?:%|per\s?cent\b|percent\b)/gi)) if (free(m.index!, m.index! + m[0].length))
    push({ display: m[0].trim(), key: clean(numberOf(m[1]!)), kind: 'percent' }, m.index!, m.index! + m[0].length);
  for (const m of text.matchAll(new RegExp(String.raw`\b(${NUMBER_WORD})\s+(?:per\s?cent|percent)\b`, 'gi'))) {
    const n = wordsToNumber(m[1]!); if (n !== undefined && free(m.index!, m.index! + m[0].length)) push({ display: m[0], key: clean(n), kind: 'percent' }, m.index!, m.index! + m[0].length);
  }
  // dates: 12 Dec 2026, Dec 12, 2026, 2026-12-12
  for (const m of text.matchAll(new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTHS})[a-z]*\.?,?\s+(\d{4})\b`, 'gi')))
    push({ display: m[0], key: `${+m[1]!} ${m[2]!.slice(0, 3).toLowerCase()} ${m[3]}`, kind: 'date' }, m.index!, m.index! + m[0].length);
  for (const m of text.matchAll(new RegExp(String.raw`\b(${MONTHS})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b`, 'gi')))
    if (free(m.index!, m.index! + m[0].length)) push({ display: m[0], key: `${+m[2]!} ${m[1]!.slice(0, 3).toLowerCase()} ${m[3]}`, kind: 'date' }, m.index!, m.index! + m[0].length);
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const mon = MONTHS.split('|')[+m[2]! - 1]; if (mon && free(m.index!, m.index! + m[0].length)) push({ display: m[0], key: `${+m[3]!} ${mon.toLowerCase()} ${m[1]}`, kind: 'date' }, m.index!, m.index! + m[0].length);
  }
  // quantities with a unit (digits, then number words)
  for (const m of text.matchAll(new RegExp(String.raw`(\d[\d,]*(?:\.\d+)?)[-\s]?(?:${UNITS})\b`, 'gi'))) if (free(m.index!, m.index! + m[0].length))
    push({ display: m[0], key: clean(numberOf(m[1]!)), kind: 'quantity' }, m.index!, m.index! + m[0].length);
  for (const m of text.matchAll(new RegExp(String.raw`\b(${NUMBER_WORD})[-\s](?:${UNITS})\b`, 'gi'))) {
    const n = wordsToNumber(m[1]!); if (n !== undefined && free(m.index!, m.index! + m[0].length)) push({ display: m[0], key: clean(n), kind: 'quantity' }, m.index!, m.index! + m[0].length);
  }
  // bare large numbers (1,000 and up), but not years
  for (const m of text.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{4,})(?![\d,]|\.\d)/g)) {
    const n = numberOf(m[1]!); const isYear = !m[1]!.includes(',') && n >= 1900 && n <= 2100;
    if (!isYear && free(m.index!, m.index! + m[0].length)) push({ display: m[0], key: clean(n), kind: 'number' }, m.index!, m.index! + m[0].length);
  }
  return out.sort((a, b) => a.pos! - b.pos!);
}

/** All plain numbers in the source (digits and number words), normalised. A figure counts as found when its number appears anywhere in the source. */
export function numbersIn(text: string): Set<string> {
  const set = new Set<string>();
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|bn|million|billion|lakh|crore)\b)?/gi)) {
    const t = m[0].trim(); const sc = /(k|m|bn|million|billion|lakh|crore)$/i.exec(t)?.[1];
    const raw = sc ? t.slice(0, t.length - sc.length).trim() : t;
    const n = numberOf(raw, sc); if (Number.isFinite(n)) { set.add(clean(n)); if (sc) set.add(clean(numberOf(raw))); }
  }
  for (const m of text.matchAll(new RegExp(String.raw`\b${NUMBER_WORD}\b`, 'gi'))) { const n = wordsToNumber(m[0]); if (n !== undefined) set.add(clean(n)); }
  return set;
}

/** The figures in `items` that cannot be found in `sourceText`, one entry per place and figure. */
export function findUnmatchedFigures(items: readonly { where: string; text: string }[], sourceText: string, max = 25): { where: string; figure: string }[] {
  const srcNums = numbersIn(sourceText);
  const srcDates = new Set(figuresIn(sourceText).filter((f) => f.kind === 'date').map((f) => f.key));
  const out: { where: string; figure: string }[] = [];
  for (const it of items) {
    for (const f of figuresIn(it.text)) {
      const found = f.kind === 'date' ? srcDates.has(f.key) : srcNums.has(f.key);
      if (!found) { out.push({ where: it.where, figure: f.display }); if (out.length >= max) return out; }
    }
  }
  return out;
}
