import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { discardVerdict, type DiscardModule } from '@/lib/ai/discard';

const mod: DiscardModule = { status: 'draft', source: 'ai', published_version_id: null, author_id: 'u1', org_id: 'o1' };
const me = (perms: string[], userId = 'u1', orgId = 'o1') => ({ userId, orgId, perms: new Set(perms) });

describe('discardVerdict', () => {
  it('lets the author discard their own AI draft', () => { expect(discardVerdict(mod, me(['content.create']))).toEqual({ ok: true }); });
  it('lets a reviewer or content manager discard someone else’s draft', () => {
    expect(discardVerdict(mod, me(['content.approve'], 'u2')).ok).toBe(true); expect(discardVerdict(mod, me(['content.archive'], 'u2')).ok).toBe(true);
  });
  it('refuses another author with only the create permission', () => { expect(discardVerdict(mod, me(['content.create'], 'u2'))).toMatchObject({ ok: false, status: 403 }); });
  it('hides courses from other organisations and missing ones', () => {
    expect(discardVerdict(mod, me(['content.approve'], 'u1', 'other'))).toMatchObject({ ok: false, status: 404 }); expect(discardVerdict(null, me(['content.approve']))).toMatchObject({ ok: false, status: 404 });
  });
  it('only ever discards drafts that were never published, and only AI ones', () => {
    for (const status of ['published', 'in_review', 'archived']) expect(discardVerdict({ ...mod, status }, me(['content.approve']))).toMatchObject({ ok: false, status: 400 });
    expect(discardVerdict({ ...mod, published_version_id: 'v1' }, me(['content.approve']))).toMatchObject({ ok: false, status: 400 });
    expect(discardVerdict({ ...mod, source: 'manual' }, me(['content.approve']))).toMatchObject({ ok: false, status: 400 });
  });
});

describe('the discard route and button', () => {
  const route = readFileSync('src/app/api/ai/discard/route.ts', 'utf8');
  const builder = readFileSync('src/app/(app)/studio/ai/ai-builder.tsx', 'utf8');
  const editor = readFileSync('src/app/(app)/studio/modules/[id]/editor.tsx', 'utf8');
  it('checks the rules on the server, records the discard first, and scopes the delete', () => {
    expect(route).toMatch(/discardVerdict\(/); expect(route.indexOf('log_event_as')).toBeLessThan(route.indexOf(".delete()"));
    expect(route).toMatch(/\.eq\('status', 'draft'\)\.is\('published_version_id', null\)/); expect(route.match(/HttpError\(503/g)!.length).toBeGreaterThanOrEqual(3); expect(route).toMatch(/HttpError\(409/);
  });
  it('asks before deleting, in the builder and in the draft menu, and survives a network failure', () => {
    for (const src of [builder, editor]) { expect(src).toMatch(/Discard this draft\?/); expect(src).toMatch(/catch \(e\)/); expect(src).toMatch(/\/api\/ai\/discard/); }
    expect(editor).toMatch(/me\.canDiscard/);
  });
});

describe('several documents', () => {
  const route = readFileSync('src/app/api/ai/generate/route.ts', 'utf8');
  const job = readFileSync('src/lib/ai/job.ts', 'utf8');
  const builder = readFileSync('src/app/(app)/studio/ai/ai-builder.tsx', 'utf8');
  it('the form sends every file and shows a list you can remove from', () => {
    expect(builder).toMatch(/fd\.append\('files', f\)/); expect(builder).toMatch(/<input ref=\{input\} type="file" hidden multiple/); expect(builder).toMatch(/aria-label=\{`Remove \$\{f\.name\}`\}/); expect(builder).toMatch(/checkUploads\(next\)/);
  });
  it('the server checks every file (count, size, type, real format) before storing anything', () => {
    expect(route).toMatch(/checkUploads\(files\)/); expect(route).toMatch(/detectKind\(file\.name, bytes\)/); expect(route.indexOf('checkUploads(files)')).toBeLessThan(route.indexOf('await loadAiSettings'));
  });
  it('reads each file separately, names the file that failed, and merges before the personal-data check', () => {
    expect(job).toMatch(/for \(const f of files\)/); expect(job).toMatch(/\$\{f\.name\}: /); expect(job.indexOf('mergeDocs(docs)')).toBeLessThan(job.indexOf('scanPiiIn('));
  });
  it('the toggle never lets its track be squeezed', () => { expect(readFileSync('src/components/ui.tsx', 'utf8')).toMatch(/h-5 w-9 shrink-0 rounded-full/); });
});
