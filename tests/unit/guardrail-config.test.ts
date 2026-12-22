import { describe, expect, it } from 'vitest';
import { defaultAiSettings, linesToList, listToLines, LIMITS, parseAiSettings, parseWording, validateAiSettings, wordingToLines } from '@/lib/ai/guardrail-config';

describe('defaults', () => {
  it('start in guided mode, UK English, with authors allowed to write prompts and no rule switched on', () => {
    const d = defaultAiSettings();
    expect(d.guardrails.sourceMode).toBe('guided');
    expect(d.brandVoice.language).toBe('en-GB');
    expect(d.guardrails.authorPromptsAllowed).toBe(true);
    expect(d.guardrails.maxPromptChars).toBe(1500);
    expect([d.guardrails.noPricing, d.guardrails.noGuarantees, d.guardrails.noLegalOrMedicalAdvice]).toEqual([false, false, false]);
    expect(d.guardrails.bannedPhrases).toEqual([]);
  });
});

describe('reading what the database holds', () => {
  it('a missing row gives the defaults', () => { expect(parseAiSettings(null)).toEqual(defaultAiSettings()); });
  it('keeps good values and fills the rest with defaults', () => {
    const s = parseAiSettings({ brand_voice: { description: 'Warm and plain' }, guardrails: { sourceMode: 'strict', bannedPhrases: ['cheap'] } });
    expect(s.brandVoice.description).toBe('Warm and plain'); expect(s.brandVoice.language).toBe('en-GB');
    expect(s.guardrails.sourceMode).toBe('strict'); expect(s.guardrails.bannedPhrases).toEqual(['cheap']);
  });
  it('an unreadable half falls back to its defaults without hiding the other half', () => {
    const s = parseAiSettings({ brand_voice: { language: 'klingon' }, guardrails: { sourceMode: 'strict' } });
    expect(s.brandVoice).toEqual(defaultAiSettings().brandVoice); expect(s.guardrails.sourceMode).toBe('strict');
  });
  it('garbage values never throw', () => {
    expect(() => parseAiSettings({ brand_voice: 5 as unknown, guardrails: 'x' as unknown })).not.toThrow();
    expect(parseAiSettings({ brand_voice: 5, guardrails: 'x' })).toEqual(defaultAiSettings());
  });
});

describe('one-item-per-line lists', () => {
  it('trims, drops blanks and repeats (ignoring capitals) and keeps the first spelling', () => {
    expect(linesToList('  Cheap \n\nCHEAP\nfree gift\r\nFree Gift ')).toEqual(['Cheap', 'free gift']);
  });
  it('is capped', () => { expect(linesToList(Array.from({ length: 500 }, (_, i) => `w${i}`).join('\n')).length).toBe(LIMITS.listItems); });
  it('round-trips', () => { expect(linesToList(listToLines(['a', 'b']))).toEqual(['a', 'b']); });
});

describe('edges and empty input', () => {
  it('empty text gives an empty list and no wording pairs', () => {
    expect(linesToList('')).toEqual([]); expect(linesToList('  \n \r\n')).toEqual([]);
    expect(parseWording('')).toEqual({ pairs: [], badLines: [] });
  });
  it('exactly the list limit is kept whole, one more is cut', () => {
    const n = (c: number) => Array.from({ length: c }, (_, i) => `w${i}`).join('\n');
    expect(linesToList(n(LIMITS.listItems)).length).toBe(LIMITS.listItems);
    expect(linesToList(n(LIMITS.listItems + 1)).length).toBe(LIMITS.listItems);
  });
  it('the prompt limit accepts both ends and rejects one step outside', () => {
    const at = (n: number) => { const s = defaultAiSettings(); s.guardrails.maxPromptChars = n; return validateAiSettings(s).ok; };
    expect(at(LIMITS.promptMin)).toBe(true); expect(at(LIMITS.promptMax)).toBe(true);
    expect(at(LIMITS.promptMin - 1)).toBe(false); expect(at(LIMITS.promptMax + 1)).toBe(false);
  });
  it('the brand voice description accepts exactly the limit and rejects one more', () => {
    const at = (n: number) => { const s = defaultAiSettings(); s.brandVoice.description = 'x'.repeat(n); return validateAiSettings(s).ok; };
    expect(at(LIMITS.voiceChars)).toBe(true); expect(at(LIMITS.voiceChars + 1)).toBe(false);
  });
  it('a non-whole prompt limit is rejected', () => {
    const s = defaultAiSettings(); s.guardrails.maxPromptChars = 1500.5; expect(validateAiSettings(s).ok).toBe(false);
  });
});

describe('preferred wording', () => {
  it('reads "avoid => use" lines and reports lines it cannot read', () => {
    const r = parseWording('customer => client\nno arrow here\n => nothing\nbuy => purchase => order');
    expect(r.pairs).toEqual([{ avoid: 'customer', use: 'client' }, { avoid: 'buy', use: 'purchase => order' }]);
    expect(r.badLines).toEqual(['no arrow here', '=> nothing']);
  });
  it('round-trips', () => { const p = [{ avoid: 'customer', use: 'client' }]; expect(parseWording(wordingToLines(p)).pairs).toEqual(p); });
});

describe('validating before saving', () => {
  it('accepts the defaults', () => { expect(validateAiSettings(defaultAiSettings()).ok).toBe(true); });
  it('rejects a prompt limit that is too small or too large', () => {
    const lo = defaultAiSettings(); lo.guardrails.maxPromptChars = 50; expect(validateAiSettings(lo).ok).toBe(false);
    const hi = defaultAiSettings(); hi.guardrails.maxPromptChars = 99999; expect(validateAiSettings(hi).ok).toBe(false);
  });
  it('rejects an over-long brand voice description with a readable reason', () => {
    const s = defaultAiSettings(); s.brandVoice.description = 'x'.repeat(LIMITS.voiceChars + 1);
    const r = validateAiSettings(s); expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/description/);
  });
});
