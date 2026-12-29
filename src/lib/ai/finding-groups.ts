// Groups the findings of an AI rules check so the same point is shown once, with every place it appears.
// Pure logic. A finding is grouped with another when the rule and the detail text are identical (for example the same preferred-wording note in three scenes).
import type { Finding, FindingRule } from './guardrails';

export type FindingGroup = { rule: FindingRule; detail: string; indexes: number[]; wheres: string[]; open: number };

export function groupFindings(findings: Finding[]): FindingGroup[] {
  const map = new Map<string, FindingGroup>();
  findings.forEach((f, i) => {
    const key = `${f.rule}|${f.detail}`;
    const g = map.get(key) ?? { rule: f.rule, detail: f.detail, indexes: [], wheres: [], open: 0 };
    g.indexes.push(i); if (!g.wheres.includes(f.where)) g.wheres.push(f.where); if (!f.confirmed) g.open += 1;
    map.set(key, g);
  });
  return [...map.values()];
}
