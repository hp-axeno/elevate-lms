import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const builder = read('src/app/(app)/studio/ai/ai-builder.tsx');
const studioPage = read('src/app/(app)/studio/ai/page.tsx');
const panel = read('src/app/(app)/studio/modules/[id]/guardrail-panel.tsx');
const modulePage = read('src/app/(app)/studio/modules/[id]/page.tsx');
const adminPage = read('src/app/(app)/admin/ai/page.tsx');
const adminForm = read('src/app/(app)/admin/ai/ai-settings-studio.tsx');
const confirmRoute = read('src/app/api/ai/report/confirm/route.ts');
const generate = read('src/app/api/ai/generate/route.ts');

describe('the generation form', () => {
  it('shows the instructions box only when the brand allows it, with a length limit', () => {
    expect(builder).toMatch(/rules\.promptsAllowed && \(/); expect(builder).toMatch(/maxLength=\{rules\.maxPromptChars\}/);
    expect(builder).toMatch(/rules\.promptsAllowed && instructions\.trim\(\)/);
  });
  it('tells the author which organisation rules apply', () => { expect(builder).toMatch(/Your organisation&apos;s AI rules apply/); expect(builder).toMatch(/rules\.lines\.map/); });
  it('offers the override only to people who may use it, and asks them to confirm first', () => {
    expect(builder).toMatch(/rules\.canOverride && override/); expect(builder).toMatch(/\{rules\.canOverride && \(/); expect(builder).toMatch(/await confirm\(/); expect(builder).toMatch(/recorded in the audit log/);
  });
  it('sends the course type, and shows a stopped request as a message, not just a toast', () => {
    expect(builder).toMatch(/fd\.append\('courseType'/); expect(builder).toMatch(/r\.status === 422/); expect(builder).toMatch(/role="alert"/);
  });
  it('recovers if the request cannot reach the server, instead of staying on "Queued"', () => { expect(builder).toMatch(/\} catch \(e\) \{\n\s+setJob\(null\)/); });
  it('supports a free-form tone and shows the warnings the server returns', () => { expect(builder).toMatch(/Write my own/); expect(builder).toMatch(/j\.warnings/); });
  it('the server still checks the override permission itself', () => { expect(generate).toMatch(/overridePii = .*s\.perms\.has\('ai\.guardrails\.manage'\)/); });
  it('the page loads the rules and falls back to defaults if they cannot be read', () => {
    expect(studioPage).toMatch(/org_ai_settings/); expect(studioPage).toMatch(/summariseRules/); expect(studioPage).toMatch(/rulesErr \? null : rulesRow/); expect(studioPage).toMatch(/canOverride: s\.perms\.has\('ai\.guardrails\.manage'\)/);
  });
});

describe('the guardrail report panel', () => {
  it('only appears on the content tab for a draft that has findings', () => {
    expect(read('src/app/(app)/studio/modules/[id]/editor.tsx')).toMatch(/tab === 'content' && aiReport && <DraftChecks/);
    expect(panel).toMatch(/hasFindings = !!report && report\.findings\.length > 0/);
  });
  it('handles a failed confirm, resets its busy state, and says nothing blocks submitting', () => {
    expect(panel).toMatch(/catch \(e\)/); expect(panel).toMatch(/finally \{ setBusy\(null\)/); expect(panel).toMatch(/Nothing here stops you submitting/);
  });
  it('the draft page tolerates a missing report or an unapplied migration', () => { expect(modulePage).toMatch(/aiErr \? null/); expect(modulePage).toMatch(/console\.error\('\[studio\/module\]/); });
});

describe('the confirm route', () => {
  it('needs a signed-in author or reviewer, the same organisation, and the job owner or a reviewer', () => {
    expect(confirmRoute).toMatch(/assertPerm\('content\.create', 'content\.approve'\)/); expect(confirmRoute).toMatch(/job\.org_id !== s\.profile\.org_id/);
    expect(confirmRoute).toMatch(/job\.created_by !== s\.userId && !s\.perms\.has\('content\.approve'\) && !s\.perms\.has\('ai\.guardrails\.manage'\)/);
  });
  it('reports read and write failures instead of pretending', () => { expect(confirmRoute.match(/HttpError\(503/g)).toHaveLength(2); });
});

describe('the prompt log', () => {
  it('is on the admin AI settings page, which needs the guardrails permission', () => { expect(adminPage).toMatch(/requirePerm\('ai\.guardrails\.manage'\)/); expect(adminPage).toMatch(/ai_job_prompts/); expect(adminPage).toMatch(/ai_guardrail_events/); });
  it('shows a warning if the log cannot be read, and no save bar on that tab', () => {
    expect(adminPage).toMatch(/ok: false/); expect(adminForm).toMatch(/The prompt log could not be read/); expect(adminForm).toMatch(/tab !== 'log' && \(/);
  });
  it('says who can see the prompts and how long they are kept', () => { expect(adminForm).toMatch(/Kept until the course or job is deleted/); expect(adminForm).toMatch(/Only admins with this permission/); });
});

describe('the generation form layout', () => {
  it('has the five numbered sections and the live outline beside them', () => {
    for (const n of [1, 2, 3, 4, 5]) expect(builder).toMatch(new RegExp(`<Section n=\\{${n}\\}`));
    expect(builder).toMatch(/estimateOutline\(/); expect(builder).toMatch(/aria-label="Estimated course outline"/);
  });
  it('keeps every option the old form had', () => {
    for (const k of ['questionCount', 'passMark', 'audience', 'bonusXp', 'interactive', 'formats', 'catalogues', 'length']) expect(builder).toMatch(new RegExp(`opts\\.${k}`));
  });
  it('explains why Generate is off instead of leaving it greyed out', () => { expect(builder).toMatch(/Add a document to continue/); expect(builder).toMatch(/Choose at least one question format/); });
  it('uses the shared components, not a native single select', () => { expect(builder).toMatch(/<Tabs<LengthKey>/); expect(builder).not.toMatch(/<select(?![^>]*multiple)/); });
});

describe('recent generations', () => {
  it('only lists the last 7 days, newest first', () => {
    expect(studioPage).toMatch(/7 \* 24 \* 60 \* 60 \* 1000/); expect(studioPage).toMatch(/\.gte\('created_at', since\)\.order\('created_at', \{ ascending: false \}\)/);
    expect(builder).toMatch(/Nothing generated in the last 7 days/);
  });
});

describe('wording', () => {
  it('none of the new screens uses the banned word', () => {
    for (const f of [builder, panel, adminForm, studioPage]) expect(f.replace(/explainer-host/g, '')).not.toMatch(/explainer/i);
  });
});
