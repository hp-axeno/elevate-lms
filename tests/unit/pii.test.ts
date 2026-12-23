import { describe, expect, it } from 'vitest';
import { scanPii, scanPiiIn, summarisePii } from '@/lib/ai/pii';

const kinds = (t: string, allowed: string[] = []) => scanPii(t, allowed).map((f) => f.kind);

describe('personal data: what is found', () => {
  it('finds an email address and ignores plain text', () => {
    expect(kinds('Write to jane.doe@example.com for details')).toEqual(['email']);
    expect(kinds('Nothing personal here, just a course about brakes.')).toEqual([]);
  });
  it('finds phone numbers in common layouts', () => {
    expect(kinds('Call +44 20 7946 0958 now')).toEqual(['phone']);
    expect(kinds('Ring 98765 43210 today')).toEqual(['phone']);
    expect(kinds('Phone (020) 7946 0958')).toEqual(['phone']);
    expect(kinds('Short +1 555 1234 works')).toEqual(['phone']);
  });
  it('finds a valid card number but not a number that fails the check digit', () => {
    expect(kinds('Card 4111 1111 1111 1111 expires soon')).toEqual(['card']);
    expect(kinds('Card 4111 1111 1111 1112 expires soon')).not.toContain('card');
    expect(kinds('0000000000000')).not.toContain('card');
  });
  it('finds national IDs and passport numbers', () => {
    expect(kinds('SSN 123-45-6789')).toEqual(['national_id']);
    expect(kinds('NI number AB 12 34 56 C')).toContain('national_id');
    expect(kinds('Aadhaar 2345 6789 0123')).toEqual(['national_id']);
    expect(kinds('PAN ABCDE1234F')).toEqual(['national_id']);
    expect(kinds('Passport number X1234567 was shown')).toEqual(['national_id']);
    expect(kinds('number 000-12-3456 and 666-12-3456')).toEqual([]);
  });
  it('finds a date of birth only when a name is next to it', () => {
    expect(kinds('Priya Shah, date of birth 12/03/1990')).toEqual(['date_of_birth']);
    expect(kinds('DOB: 4 March 1988 for Arjun Mehta')).toEqual(['date_of_birth']);
    expect(kinds('the form asks for a date of birth 12/03/1990')).toEqual([]);
  });
});

describe('personal data: what is NOT flagged', () => {
  it('leaves dates, years, prices, decimals and small numbers alone', () => {
    for (const t of ['Due 2026-12-22 at noon', 'Due 22/12/2026 at noon', 'From 2019 2020 2021 2022', 'Costs £1,234,567,890 in total', 'Pi is 3.14159265358979', 'Call within 30 days, step 3 of 5', 'Order 12345 shipped']) expect(kinds(t)).toEqual([]);
  });
  it('handles empty input', () => { expect(scanPii('')).toEqual([]); expect(scanPiiIn([], [])).toEqual([]); expect(summarisePii([])).toBe(''); });
});

describe('allowed contact details', () => {
  it('lets a listed email, a listed domain (with subdomains) and a listed phone through', () => {
    expect(kinds('help@acme.com', ['help@acme.com'])).toEqual([]);
    expect(kinds('anyone@acme.com', ['acme.com'])).toEqual([]);
    expect(kinds('anyone@acme.com', ['@acme.com'])).toEqual([]);
    expect(kinds('anyone@eu.acme.com', ['acme.com'])).toEqual([]);
    expect(kinds('Helpline +44 20 7946 0958', ['020 7946 0958'])).toEqual([]);
  });
  it('still flags everything else', () => {
    expect(kinds('jane@other.com', ['acme.com'])).toEqual(['email']);
    expect(kinds('notacme.com is not ok: x@notacme.com', ['acme.com'])).toEqual(['email']);
    expect(kinds('+44 20 7946 0999', ['020 7946 0958'])).toEqual(['phone']);
  });
});

describe('findings never carry the value', () => {
  it('reports the kind and the line only', () => {
    const f = scanPii('line one\nmail me at jane.doe@example.com please');
    expect(f).toEqual([{ kind: 'email', line: 2 }]);
    expect(JSON.stringify(f)).not.toContain('jane');
  });
  it('builds a message that names the kind and the place but not the data', () => {
    const msg = summarisePii(scanPiiIn([{ where: 'Page 3', text: 'jane.doe@example.com and joe@example.com' }, { where: 'Page 4', text: 'call +44 20 7946 0958' }]));
    expect(msg).toMatch(/2 email addresses in Page 3/); expect(msg).toMatch(/1 phone number in Page 4/);
    expect(msg).not.toMatch(/example\.com|7946/);
  });
  it('shortens a long list of places', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ where: `Page ${i + 1}`, text: `a${i}@example.com` }));
    expect(summarisePii(scanPiiIn(many))).toMatch(/and 3 more places/);
  });
});
