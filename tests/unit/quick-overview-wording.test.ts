/** Guard: the animated course piece is called "Quick overview" wherever a person can see or hear it.
 *  Internal names (tables, routes, functions, the badge key) still say "explainer" on purpose; see BACKLOG.md item B13. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The files whose text a person can see (toast, iframe title, screen-reader labels, menu items, error text, audit summary, download name).
const VISIBLE_TEXT_FILES = [
  'src/components/explainer-host.tsx',
  'src/components/instruction-report.tsx',
  'src/lib/explainer/runtime.ts',
  'src/app/(app)/studio/modules/[id]/editor.tsx',
  'src/app/api/scorm/explainer/[moduleId]/route.ts',
  'src/app/api/explainer/[moduleId]/progress/route.ts',
];

/** Remove what is allowed to keep the old word: comments, import lines, the regex that recognises the database's own error message, and the internal `explainer: 'height'` and `explainer: 'warm'` and `explainer: 'fullscreen'` and `explainer: 'fit'` and `explainer: 'speak...'` message keys. */
function visibleCode(src: string): string {
  return src.split('\n')
    .filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l) && !/^\s*import\s/.test(l))
    .map((l) => l.replace(/\s\/\/.*$/, '').replace(/\/no explainer\/i/g, '').replace(/explainer: '(height|warm|fullscreen|fit|speak|speak-started|speak-stop)'/g, ''))
    .join('\n');
}

/** Every remaining standalone use of the word "explainer" (any case). Identifiers and paths do not count: module_explainers, explainer_save,
 *  explainer_progress, explainer_watcher, ExplainerHost, /api/explainer/..., @/lib/explainer/..., the `.explainer` property. */
function standaloneUses(code: string): string[] {
  const out: string[] = [];
  const re = /explainer/gi;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    const before = code[m.index - 1] ?? ' '; const after = code[m.index + m[0].length] ?? ' ';
    const glued = /[\w$/.@-]/.test(before) || /[\w$/-]/.test(after);
    if (!glued) out.push(code.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, ' '));
  }
  return out;
}

describe('Quick overview wording', () => {
  for (const file of VISIBLE_TEXT_FILES) {
    it(`${file} has no visible "explainer" text`, () => {
      expect(standaloneUses(visibleCode(readFileSync(file, 'utf8')))).toEqual([]);
    });
  }

  it('the checker itself catches visible text and ignores identifiers', () => {
    expect(standaloneUses("toast.success('Explainer watched')").length).toBe(1);
    expect(standaloneUses("aria-label='Play the explainer, about '").length).toBe(1);
    expect(standaloneUses('x = `Animated explainer: ${t}`').length).toBe(1);
    expect(standaloneUses("sb.from('module_explainers'); rpc('explainer_save'); /api/explainer/1; hasExplainer; e.data?.explainer")).toEqual([]);
  });
});
