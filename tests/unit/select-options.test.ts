import { describe, expect, it } from 'vitest';
import { Fragment, createElement as h } from 'react';
import { flattenOptions, splitDashes } from '@/lib/select-options';

describe('Select option parsing', () => {
  it('reads options, falling back to the text when there is no value attribute', () => {
    const items = flattenOptions([h('option', { key: 1, value: '' }, 'Choose…'), h('option', { key: 2 }, 5), h('option', { key: 3, value: 'x', disabled: true }, 'X')]);
    expect(items).toEqual([{ kind: 'option', value: '', label: 'Choose…', disabled: undefined }, { kind: 'option', value: '5', label: '5', disabled: undefined }, { kind: 'option', value: 'x', label: 'X', disabled: true }]);
  });
  it('handles optgroups, fragments, nested arrays and falsy children', () => {
    const items = flattenOptions([false, null, h('optgroup', { key: 'g', label: 'Modules' }, [h('option', { key: 'a', value: 'a' }, 'A'), h('option', { key: 'b', value: 'b' }, 'B')]), h(Fragment, { key: 'f' }, h('option', { value: 'c' }, 'C'))]);
    expect(items.map((i) => (i.kind === 'group' ? `#${i.label}` : i.value))).toEqual(['#Modules', 'a', 'b', 'c']);
  });
  it('joins mixed text children (e.g. "— " repeated + a name)', () => {
    const items = flattenOptions(h('option', { value: 'u1' }, '— — ', 'Pune'));
    expect(items[0]).toMatchObject({ value: 'u1', label: '— — Pune' });
  });
  it('turns hierarchy dashes into indentation levels', () => {
    expect(splitDashes('— — Pune')).toEqual({ level: 2, text: 'Pune' });
    expect(splitDashes('— North Region')).toEqual({ level: 1, text: 'North Region' });
    expect(splitDashes('JLR India')).toEqual({ level: 0, text: 'JLR India' });
    expect(splitDashes('—— — Sales')).toEqual({ level: 3, text: 'Sales' });
  });
});
