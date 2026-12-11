import { describe, expect, it } from 'vitest';
import { deriveTitle, isGenericHeading, isMeaninglessTitle, limitWords, maxRun, polishScenes, tidyText } from '@/lib/ai/polish';
import type { Scene } from '@/lib/types';

const b = (id: string, title: string, bullets: string[]): Scene => ({ id, type: 'bullets', title, bullets });

describe('extraction clean-up', () => {
  it('removes a stray leading "Description" and page markers', () => {
    expect(tidyText('Description JLR is committed to undertake business fairly.')).toBe('JLR is committed to undertake business fairly.');
    expect(isGenericHeading('Page | 1')).toBe(true); expect(isGenericHeading('Page: 5')).toBe(true); expect(isGenericHeading('Page 3 of 9')).toBe(true); expect(isGenericHeading('Page of record')).toBe(false);
    expect(isMeaninglessTitle('Page | 8 and Page | 9')).toBe(true); expect(isMeaninglessTitle('Gifts and hospitality')).toBe(false);
    expect(tidyText('Page | 4 control reporting under IFRS16 is also already used.')).toBe('Control reporting under IFRS16 is also already used.');
    expect(isMeaninglessTitle('PAGE | 5')).toBe(true);
    expect(tidyText('Gifts must be declared.\nPage | 7\nHospitality is allowed.')).toBe('Gifts must be declared.\n\nHospitality is allowed.');
    expect(tidyText('Page 4 Our values guide every decision.')).toBe('Our values guide every decision.');
    expect(tidyText('Gifts must be declared.\nPage 7\nHospitality is allowed.')).toBe('Gifts must be declared.\n\nHospitality is allowed.');
    expect(tidyText('Gifts must be declared. Page 12 of 20')).toBe('Gifts must be declared.');
  });
  it('adds missing spaces after full stops and commas without breaking numbers, URLs or abbreviations', () => {
    expect(tidyText('See the policy.Gifts above ₹5,000 must be declared,even small ones.')).toBe('See the policy. Gifts above ₹5,000 must be declared, even small ones.');
    expect(tidyText('Visit https://example.com/a.b now, e.g. today. 10:30 is fine.')).toBe('Visit https://example.com/a.b now, e.g. today. 10:30 is fine.');
  });
  it('keeps a legitimate reference to a page', () => { expect(tidyText('Read page 12 of the manual first.')).toBe('Read page 12 of the manual first.'); });
});

describe('meaningful titles', () => {
  it('derives a question from a rule about people', () => { expect(deriveTitle('All employees must declare gifts over ₹5,000 within seven days.')).toBe('Who must declare gifts over ₹5,000?'); });
  it('derives "what is" from a definition', () => { expect(deriveTitle('A gift is anything of value given to or received from a business partner.')).toBe('What is a gift?'); });
  it('falls back to the first words, without a trailing connector', () => { expect(deriveTitle('Records of hospitality offered to suppliers and the approvals that were given.')).toBe('Records of hospitality offered to suppliers'); });
});

describe('polishScenes: the "Gifts & Hospitality" symptoms', () => {
  const messy: Scene[] = [
    { id: 's1', type: 'title', title: 'Gifts & Hospitality Corporate Policy', body: 'Description JLR is committed to undertake business fairly with honesty and transparency.' },
    b('s2', 'Key points 5', ['All employees must declare gifts above the threshold.', 'Hospitality must be proportionate and reasonable.', 'Records must be kept for audit purposes.']),
    b('s3', 'Key points 1', ['Never offer gifts during an active tender process.', 'Seek approval from your line manager first.']),
    b('s4', 'Key points 3', ['Managers review declarations every quarter.', 'Breaches are reported to the compliance team.', 'Repeated breaches lead to disciplinary action.']),
    b('s5', 'Key points 4', ['Suppliers must be told about the policy.', 'Gifts to public officials are prohibited.']),
    b('s6', 'Key points 4', ['Cash or cash equivalents are never acceptable.', 'Personal benefit must never influence a decision.']),
  ];
  const out = polishScenes(messy);
  it('never leaves "Key points N" titles', () => { expect(out.some((s) => /^key points\s*\d*$/i.test(s.title ?? ''))).toBe(false); });
  it('gives every scene a unique title', () => { const t = out.map((s) => s.title!.toLowerCase()); expect(new Set(t).size).toBe(t.length); });
  it('breaks runs of the same type (max two in a row)', () => { expect(maxRun(messy)).toBe(5); expect(maxRun(out) <= 2).toBe(true); });
  it('cleans the stray word from the cover text', () => { expect(out[0]!.body).toBe('JLR is committed to undertake business fairly with honesty and transparency.'); });
  it('keeps every point when converting bullets to another type', () => {
    const text = JSON.stringify(out); for (const phrase of ['declare gifts above the threshold', 'Records must be kept for audit', 'Gifts to public officials are prohibited', 'Cash or cash equivalents']) expect(text).toContain(phrase);
  });
  it('ids are renumbered in order', () => { expect(out.map((s) => s.id)).toEqual(out.map((_, i) => `s${i + 1}`)); });
});

describe('one idea per slide', () => {
  it('splits more than five bullets and shortens long ones to 12 words', () => {
    const long = 'Every colleague who receives an unsolicited gift of any kind from a supplier must tell their manager in writing within two working days.';
    const out = polishScenes([b('a', 'Rules', ['One thing here.', 'Two things here.', 'Three things here.', 'Four things here.', 'Five things here.', long, 'Seven things here.'])]);
    expect(out.length).toBe(2);
    for (const s of out) { expect(s.bullets!.length <= 5).toBe(true); for (const x of s.bullets!) expect(x.split(/\s+/).length <= 12).toBe(true); }
    expect(new Set(out.map((s) => s.title)).size).toBe(2);
  });
  it('limitWords prefers a clause boundary', () => { expect(limitWords('Gifts above five thousand rupees must be declared, even if they were refused politely afterwards by anyone', 12)).toBe('Gifts above five thousand rupees must be declared'); });
  it('trims a body to about 60 words at a sentence boundary', () => {
    const sentence = 'This sentence has exactly eight words in it.'; const body = Array.from({ length: 12 }, () => sentence).join(' ');
    const out = polishScenes([{ id: 'x', type: 'text', title: 'Intro to the policy', body }]);
    expect(out[0]!.body!.split(/\s+/).length <= 60).toBe(true); expect(out[0]!.body!.endsWith('.')).toBe(true);
  });
});
