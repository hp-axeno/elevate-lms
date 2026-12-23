import { describe, expect, it } from 'vitest';
import { figuresIn, findUnmatchedFigures, numbersIn, wordsToNumber } from '@/lib/ai/figures';

const SRC = 'Returns are accepted within 30 days. The fee is £1,500 and the discount is 20 per cent. Delivery takes five days. Launch on 12 December 2026. Fleet of 10,000 cars.';
const unmatched = (text: string, src = SRC) => findUnmatchedFigures([{ where: 'Scene 1', text }], src).map((f) => f.figure);

describe('number words', () => {
  it('reads words as numbers', () => {
    expect(wordsToNumber('twenty five')).toBe(25); expect(wordsToNumber('twenty-five')).toBe(25); expect(wordsToNumber('ninety')).toBe(90); expect(wordsToNumber('hundred')).toBe(100); expect(wordsToNumber('seven')).toBe(7);
    expect(wordsToNumber('banana')).toBeUndefined(); expect(wordsToNumber('')).toBeUndefined(); expect(wordsToNumber('twenty twenty')).toBeUndefined();
  });
});

describe('figures found in text', () => {
  it('finds money, percentages, quantities, dates and large numbers', () => {
    const f = figuresIn('Pay £1,500 (20%), within 30 days, on 12 Dec 2026, for 10,000 cars');
    expect(f.map((x) => x.kind).sort()).toEqual(['date', 'money', 'number', 'percent', 'quantity']);
  });
  it('treats 20%, 20 per cent and twenty percent as the same figure', () => {
    for (const t of ['20%', '20 per cent', 'twenty percent']) expect(figuresIn(t)[0]!.key).toBe('20');
  });
  it('ignores step numbers, small bare numbers, minutes and years', () => {
    expect(figuresIn('Step 3 of 5. Takes 10 minutes. Updated for 2026. Question 7.')).toEqual([]);
  });
  it('reads scale words', () => { expect(figuresIn('₹5 lakh')[0]!.key).toBe('500000'); expect(numbersIn('5k and 5,000')).toContain('5000'); });
  it('handles empty text', () => { expect(figuresIn('')).toEqual([]); expect(numbersIn('')).toEqual(new Set()); });
});

describe('figures not in the source', () => {
  it('stays quiet when every figure is in the source, however it is written', () => {
    expect(unmatched('Returns within 30 days. Fee £1,500. Discount 20%. Delivery in five days. Launch 12 Dec 2026. 10,000 cars.')).toEqual([]);
  });
  it('flags a figure that is not in the source', () => {
    expect(unmatched('Returns within 60 days and a 35% discount, fee £2,000')).toEqual(['60 days', '35%', '£2,000']);
  });
  it('flags a date that is not in the source even if its numbers are', () => {
    expect(unmatched('Launch on 13 December 2026')).toEqual(['13 December 2026']);
  });
  it('reports each place once, names the place, and caps the list', () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ where: `Scene ${i + 1}`, text: `${i + 101} days` }));
    expect(findUnmatchedFigures(items, SRC)).toHaveLength(25);
    expect(findUnmatchedFigures([{ where: 'Scene 2', text: '99 days and 99 days' }], SRC)).toEqual([{ where: 'Scene 2', figure: '99 days' }]);
  });
  it('handles empty input', () => { expect(findUnmatchedFigures([], SRC)).toEqual([]); expect(findUnmatchedFigures([{ where: 'x', text: '60 days' }], '')).toHaveLength(1); });
});
