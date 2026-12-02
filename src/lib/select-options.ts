import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';

// Option parsing for the shared <Select>: turns <option>/<optgroup>/<Fragment> children into a flat list. Pure, so it is unit-tested.
export type SelItem = { kind: 'option'; value: string; label: string; disabled?: boolean } | { kind: 'group'; label: string };

export function textOf(n: ReactNode): string {
  if (n == null || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (isValidElement(n)) return textOf((n.props as { children?: ReactNode }).children);
  return '';
}

export function flattenOptions(children: ReactNode): SelItem[] {
  const out: SelItem[] = [];
  const walk = (nodes: ReactNode) => Children.toArray(nodes).forEach((c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: unknown; disabled?: boolean; label?: string; children?: ReactNode }>;
    if (el.type === 'option') { const label = textOf(el.props.children); out.push({ kind: 'option', value: el.props.value !== undefined ? String(el.props.value) : label, label, disabled: el.props.disabled }); }
    else if (el.type === 'optgroup') { out.push({ kind: 'group', label: el.props.label ?? '' }); walk(el.props.children); }
    else if (el.type === Fragment) walk(el.props.children);
  });
  walk(children);
  return out;
}

/** "— — Pune" -> { level: 2, text: "Pune" } so hierarchy dashes become real indentation. */
export function splitDashes(label: string): { level: number; text: string } {
  const m = /^((?:—\s*)+)(.*)$/.exec(label);
  return m ? { level: (m[1]!.match(/—/g) ?? []).length, text: m[2]! } : { level: 0, text: label };
}
