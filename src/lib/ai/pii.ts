// Personal-data detection for AI guardrails. Pure logic, no database. It looks for the kinds of data the owner chose to block:
// email addresses, phone numbers, payment card numbers, national ID / passport numbers, and a date of birth next to a name.
// It is a pattern check, not understanding: it can miss unusual formats and can occasionally flag a harmless number,
// which is why an admin with the guardrails permission can override a block.
// Findings never contain the matched value, only the kind and the line, so a message built from them cannot leak the data.

export type PiiKind = 'email' | 'phone' | 'card' | 'national_id' | 'date_of_birth';
export type PiiFinding = { kind: PiiKind; line: number };
export type PiiWhere = PiiFinding & { where: string };

export const PII_LABELS: Record<PiiKind, string> = {
  email: 'email address', phone: 'phone number', card: 'payment card number', national_id: 'national ID or passport number', date_of_birth: 'date of birth next to a name',
};
const PII_PLURALS: Record<PiiKind, string> = { email: 'email addresses', phone: 'phone numbers', card: 'payment card numbers', national_id: 'national ID or passport numbers', date_of_birth: 'dates of birth next to a name' };
const MAX_FINDINGS = 100;
const MONTHS = 'Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';

type Hit = { kind: PiiKind; start: number; end: number };

const norm = (s: string) => s.trim().toLowerCase();
const digitsOf = (s: string) => s.replace(/\D/g, '');

/** An allowed entry can be a full email, a domain ("acme.com" or "@acme.com", subdomains included) or a phone number. */
function emailAllowed(email: string, allowed: readonly string[]): boolean {
  const e = norm(email); const domain = e.split('@')[1] ?? '';
  return allowed.some((a) => {
    const x = norm(a); if (!x) return false;
    if (x === e) return true;
    const d = x.startsWith('@') ? x.slice(1) : x;
    return !d.includes('@') && (d === domain || domain.endsWith(`.${d}`));
  });
}
function phoneAllowed(raw: string, allowed: readonly string[]): boolean {
  const d = digitsOf(raw).replace(/^0+/, '');
  return allowed.some((a) => { if (a.includes('@')) return false; const ad = digitsOf(a).replace(/^0+/, ''); return ad.length >= 6 && (ad === d || d.endsWith(ad) || ad.endsWith(d)); });
}

function luhnOk(digits: string): boolean {
  let sum = 0; let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) { let n = digits.charCodeAt(i) - 48; if (dbl) { n *= 2; if (n > 9) n -= 9; } sum += n; dbl = !dbl; }
  return sum % 10 === 0;
}

const allYears = (raw: string) => { const g = raw.split(/\D+/).filter(Boolean); return g.length > 1 && g.every((x) => x.length === 4 && +x >= 1900 && +x <= 2100); };
const overlaps = (taken: Hit[], s: number, e: number) => taken.some((t) => s < t.end && e > t.start);

function lineStarts(text: string): number[] { const out = [0]; for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) out.push(i + 1); return out; }
function lineAt(starts: number[], idx: number): number { let lo = 0; let hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid]! <= idx) lo = mid; else hi = mid - 1; } return lo + 1; }

const DATE = String.raw`(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:${MONTHS})[a-z]*\.?,?\s+\d{4}|(?:${MONTHS})[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})`;

/** Finds personal data in a piece of text. `allowed` is the brand's list of contact details that are fine to appear (a company domain, a helpline). */
export function scanPii(text: string, allowed: readonly string[] = []): PiiFinding[] {
  if (!text) return [];
  const hits: Hit[] = [];
  const add = (kind: PiiKind, s: number, e: number) => { if (hits.length < MAX_FINDINGS) hits.push({ kind, start: s, end: e }); };

  // 1. Emails (unless allowed).
  for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)) {
    if (!emailAllowed(m[0], allowed)) add('email', m.index!, m.index! + m[0].length);
  }
  // 2. Payment cards: 13 to 19 digits that pass the Luhn check, not one repeated digit.
  for (const m of text.matchAll(/(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g)) {
    const d = digitsOf(m[0]);
    if (d.length >= 13 && d.length <= 19 && luhnOk(d) && !/^(\d)\1+$/.test(d) && !overlaps(hits, m.index!, m.index! + m[0].length)) add('card', m.index!, m.index! + m[0].length);
  }
  // 3. National IDs: US SSN, UK National Insurance, India Aadhaar and PAN.
  for (const m of text.matchAll(/(?<!\d)(\d{3})-(\d{2})-(\d{4})(?!\d)/g)) {
    const [, a, g, s] = m; if (a !== '000' && a !== '666' && !a!.startsWith('9') && g !== '00' && s !== '0000') add('national_id', m.index!, m.index! + m[0].length);
  }
  for (const m of text.matchAll(/\b[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z]\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-D]\b/g)) add('national_id', m.index!, m.index! + m[0].length);
  for (const m of text.matchAll(/(?<!\d)[2-9]\d{3}\s\d{4}\s\d{4}(?!\d)/g)) if (!allYears(m[0]) && !overlaps(hits, m.index!, m.index! + m[0].length)) add('national_id', m.index!, m.index! + m[0].length);
  for (const m of text.matchAll(/\b[A-Z]{5}\d{4}[A-Z]\b/g)) add('national_id', m.index!, m.index! + m[0].length);
  // 3b. Passport and ID numbers named in words: "passport number X1234567", "national ID 123456789".
  for (const m of text.matchAll(/\bpassport(?:\s+(?:no\.?|number|#))?\s*[:#-]?\s*([A-Z0-9]{6,9})\b/gi)) {
    const t = m[1]!; if (/\d/.test(t) && (/[A-Za-z]/.test(t) || t.length >= 8)) add('national_id', m.index!, m.index! + m[0].length);
  }
  for (const m of text.matchAll(/\b(?:national\s+id(?:entity)?(?:\s+(?:no\.?|number))?|id\s+number|social\s+security(?:\s+number)?|ssn|aadhaar|aadhar|tax\s+id|nino)\b\s*[:#-]?\s*((?:[A-Z0-9][ -]?){6,16}[A-Z0-9])/gi)) {
    if (digitsOf(m[1]!).length >= 6 && !overlaps(hits, m.index!, m.index! + m[0].length)) add('national_id', m.index!, m.index! + m[0].length);
  }
  // 4. Phone numbers: 10 to 15 digits in any layout, or 8 to 9 digits when they start with + or use brackets. Dates, years and decimals are not phones.
  for (const m of text.matchAll(/(?<![\w.,])(\+?\(?\d[\d\s()-]{6,18}\d)(?![\w]|[.,]\d)/g)) {
    const raw = m[1]!; const s = m.index!; const e = s + m[0].length; const d = digitsOf(raw);
    if (overlaps(hits, s, e)) continue;
    const marked = raw.startsWith('+') || raw.includes('(');
    if (!((d.length >= 10 && d.length <= 15) || (d.length >= 8 && d.length <= 9 && marked))) continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw) || /^\d{1,2}[-/ ]\d{1,2}[-/ ]\d{2,4}$/.test(raw)) continue;
    if (allYears(raw)) continue;
    if (!phoneAllowed(raw, allowed)) add('phone', s, e);
  }
  // 5. A date of birth next to a name.
  const dob = new RegExp(String.raw`\b(?:date\s+of\s+birth|d\.?o\.?b\.?|birth\s*date|birthday)\b[^\n]{0,30}?(${DATE})`, 'gi');
  for (const m of text.matchAll(dob)) {
    const s = m.index!; const e = s + m[0].length;
    const kw = /^(?:date\s+of\s+birth|d\.?o\.?b\.?|birth\s*date|birthday)/i.exec(m[0])?.[0] ?? '';
    const middle = m[0].slice(kw.length, m[0].length - m[1]!.length);
    const around = `${text.slice(Math.max(0, s - 80), s)} ${middle} ${text.slice(e, e + 80)}`;
    if (/\b[A-Z][a-z]{1,}\s+[A-Z][a-z]{1,}\b/.test(around)) add('date_of_birth', s, e);
  }

  const starts = lineStarts(text);
  return hits.sort((a, b) => a.start - b.start).map((h) => ({ kind: h.kind, line: lineAt(starts, h.start) }));
}

/** Scans several named pieces of text (for example each section of a document). */
export function scanPiiIn(items: readonly { where: string; text: string }[], allowed: readonly string[] = []): PiiWhere[] {
  const out: PiiWhere[] = [];
  for (const it of items) for (const f of scanPii(it.text, allowed)) { if (out.length < MAX_FINDINGS) out.push({ ...f, where: it.where }); }
  return out;
}

/** A plain-language sentence that names the kind and the place, never the value. */
export function summarisePii(findings: readonly PiiWhere[]): string {
  if (!findings.length) return '';
  const groups = new Map<string, number>();
  for (const f of findings) { const k = `${f.kind}\u0001${f.where}`; groups.set(k, (groups.get(k) ?? 0) + 1); }
  const parts = [...groups.entries()].slice(0, 5).map(([k, n]) => { const [kind, where] = k.split('\u0001') as [PiiKind, string]; return `${n} ${n > 1 ? PII_PLURALS[kind] : PII_LABELS[kind]} in ${where}`; });
  const more = groups.size > 5 ? ` and ${groups.size - 5} more place${groups.size - 5 > 1 ? 's' : ''}` : '';
  return `Personal data found: ${parts.join('; ')}${more}. Remove it and try again. An admin can override this if it is a false alarm.`;
}
