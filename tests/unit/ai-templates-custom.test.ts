import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { BUILTIN_TEMPLATES, CUSTOM_PREFIX, MAX_CUSTOM_TEMPLATES, MAX_SLOTS, STANDARD_TEMPLATE, cleanTemplateInput, customTemplateId, matchSlots, rowToTemplate, slotPrompt, type Slot } from '@/lib/ai/templates';
import { loadPublishedTemplates, resolveOrgTemplate } from '@/lib/ai/template-server';
import { saveError } from '@/lib/ai/template-save';
import { ADMIN_SECTIONS, canOpenAdminSection } from '@/lib/admin-sections';

const read = (p: string) => readFileSync(p, 'utf8');
const ID = '3f2b8c1e-9a4d-4e6b-8f10-2c7d5a9e1b34';
const slots: Slot[] = [{ type: 'title', purpose: 'Open.', required: true, role: 'opening' }, { type: 'bullets', purpose: 'Points.', required: true }];
const good = { name: 'Safety onboarding', bestFor: 'New joiners', description: 'A short one.', guidance: 'Keep it brief.', slots, defaults: { length: 'short', questionCount: 6 }, published: true };
const errs = (v: unknown) => { const r = cleanTemplateInput(v); return r.ok ? [] : r.errors; };

describe('cleanTemplateInput', () => {
  it('accepts a good template and fills the defaults', () => {
    const r = cleanTemplateInput(good); expect(r.ok).toBe(true);
    if (r.ok) { expect(r.value.published).toBe(true); expect(r.value.defaults).toMatchObject({ length: 'short', questionCount: 6, courseType: 'general', interactive: true, caseStudy: false, buildOverview: true }); }
  });
  it('needs a name, and a name a built-in template does not use (any letter case)', () => {
    expect(errs({ ...good, name: '   ' })[0]).toMatch(/name/i);
    for (const t of BUILTIN_TEMPLATES) expect(errs({ ...good, name: t.name.toUpperCase() })[0]).toMatch(/built-in/);
  });
  it('checks the slots: a list of 2 to 30, known types, a purpose, and required true or false', () => {
    expect(errs({ ...good, slots: [slots[0]] })[0]).toMatch(/at least 2/);
    expect(errs({ ...good, slots: Array.from({ length: MAX_SLOTS + 1 }, () => slots[0]) })[0]).toMatch(/at most/);
    expect(errs({ ...good, slots: [slots[0], { type: 'video', purpose: 'x', required: true }] }).join()).toMatch(/unknown scene type/);
    expect(errs({ ...good, slots: [slots[0], { type: 'text', purpose: ' ', required: true }] }).join()).toMatch(/needs a purpose/);
    expect(errs({ ...good, slots: [slots[0], { type: 'text', purpose: 'x', required: 'yes' }] }).join()).toMatch(/required/);
    expect(errs({ ...good, slots: 'nope' })[0]).toMatch(/list/);
    expect(errs(null)[0]).toMatch(/name/i); expect(errs(undefined).length).toBeGreaterThan(0);
  });
  it('repairs the numbers and text, and drops what it does not know', () => {
    const r = cleanTemplateInput({ ...good, name: ` ${'x'.repeat(200)} `, defaults: { length: 'huge', questionCount: 999, courseType: 'Bad Type!', formats: ['mcq', 'evil'], caseStudy: true, extra: 1 }, slots: [{ ...slots[0], role: 'weird', extra: 1 }, slots[1]] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.name).toHaveLength(80); expect(r.value.defaults).toMatchObject({ length: 'standard', questionCount: 30, courseType: 'general', caseStudy: true, formats: ['mcq'] });
      expect(r.value.slots[0]).toEqual({ type: 'title', purpose: 'Open.', required: true }); expect(r.value.published).toBe(true);
    }
    const lo = cleanTemplateInput({ ...good, defaults: { questionCount: 0 } }); expect(lo.ok && lo.value.defaults.questionCount).toBe(10);
  });
  it('treats published as false unless it is exactly true', () => { const r = cleanTemplateInput({ ...good, published: 'true' }); expect(r.ok && r.value.published).toBe(false); });
  it('removes control characters from the text', () => { const r = cleanTemplateInput({ ...good, name: 'A\u0000B', guidance: 'x\u0007y' }); expect(r.ok && r.value.name).toBe('AB'); expect(r.ok && r.value.guidance).toBe('xy'); });
});

describe('rowToTemplate and customTemplateId', () => {
  const row = { id: ID, name: 'Safety onboarding', best_for: '', description: 'd', guidance: 'g', slots, defaults: { length: 'short' } };
  it('turns a saved row into a template the generator can use, with a custom: key', () => {
    const t = rowToTemplate(row)!; expect(t.key).toBe(`${CUSTOM_PREFIX}${ID}`); expect(t.bestFor).toBe('Your organisation'); expect(t.slots).toHaveLength(2); expect(slotPrompt(t, false)).toContain('Follow the course template "Safety onboarding"');
    expect(matchSlots(t, [{ type: 'title' }, { type: 'bullets' }])!.requiredMissing).toBe(0);
  });
  it('gives nothing for a damaged row instead of a broken template', () => {
    expect(rowToTemplate(null)).toBeUndefined(); expect(rowToTemplate({ ...row, slots: [] })).toBeUndefined(); expect(rowToTemplate({ ...row, slots: 'x' })).toBeUndefined(); expect(rowToTemplate({ ...row, slots: [{ type: 'video' }, { type: 'text' }] })).toBeUndefined();
  });
  it('only reads a well-formed id', () => {
    expect(customTemplateId(`custom:${ID}`)).toBe(ID); expect(customTemplateId('story')).toBeNull(); expect(customTemplateId('custom:../../x')).toBeNull(); expect(customTemplateId('custom:')).toBeNull(); expect(customTemplateId(42)).toBeNull(); expect(customTemplateId(undefined)).toBeNull();
  });
});

/** A fake database that records what was asked and answers with the given result. */
function fakeDb(result: { data?: unknown; error?: { code?: string; message: string } | null }) {
  const calls: [string, ...unknown[]][] = [];
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order']) q[m] = (...a: unknown[]) => { calls.push([m, ...a]); return q; };
  q.maybeSingle = () => Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
  q.then = (f: (v: unknown) => unknown) => Promise.resolve({ data: result.data ?? [], error: result.error ?? null }).then(f);
  return { db: { from: (t: string) => { calls.push(['from', t]); return q; } } as never, calls };
}
const row = { id: ID, name: 'Mine', slots, defaults: {} };

describe('resolveOrgTemplate', () => {
  it('resolves built-in keys in code without asking the database', async () => {
    const f = fakeDb({}); expect((await resolveOrgTemplate(f.db, 'o1', 'story')).key).toBe('story'); expect((await resolveOrgTemplate(f.db, 'o1', 'nope')).key).toBe('standard'); expect(f.calls).toEqual([]);
  });
  it('looks a custom key up for this organisation only, and only if published', async () => {
    const f = fakeDb({ data: row }); const t = await resolveOrgTemplate(f.db, 'org-1', `custom:${ID}`);
    expect(t.key).toBe(`custom:${ID}`); expect(f.calls).toEqual(expect.arrayContaining([['from', 'course_templates'], ['eq', 'org_id', 'org-1'], ['eq', 'published', true], ['eq', 'id', ID]]));
  });
  it('falls back to the Standard course when it was deleted, unpublished or damaged', async () => {
    expect(await resolveOrgTemplate(fakeDb({ data: null }).db, 'o', `custom:${ID}`)).toBe(STANDARD_TEMPLATE);
    expect(await resolveOrgTemplate(fakeDb({ data: { ...row, slots: [] } }).db, 'o', `custom:${ID}`)).toBe(STANDARD_TEMPLATE);
  });
  it('falls back when migration 0015 is not applied, but stops the job on any other read error', async () => {
    expect(await resolveOrgTemplate(fakeDb({ error: { code: '42P01', message: 'x' } }).db, 'o', `custom:${ID}`)).toBe(STANDARD_TEMPLATE);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(resolveOrgTemplate(fakeDb({ error: { code: '57014', message: 'boom' } }).db, 'o', `custom:${ID}`)).rejects.toThrow(/could not be loaded/); spy.mockRestore();
  });
  it('a key for another kind of thing never reaches the database', async () => { const f = fakeDb({ data: row }); await resolveOrgTemplate(f.db, 'o', 'custom:not-a-uuid'); expect(f.calls).toEqual([]); });
});

describe('loadPublishedTemplates', () => {
  it('lists published templates and leaves out damaged rows', async () => {
    const f = fakeDb({ data: [row, { ...row, id: 'b', slots: 'bad' }] }); const list = await loadPublishedTemplates(f.db, 'org-1'); expect(list.map((t) => t.name)).toEqual(['Mine']); expect(f.calls).toEqual(expect.arrayContaining([['eq', 'published', true], ['eq', 'org_id', 'org-1']]));
  });
  it('gives an empty list when the table is missing or the read fails, never an error', async () => {
    expect(await loadPublishedTemplates(fakeDb({ error: { code: 'PGRST205', message: 'x' } }).db, 'o')).toEqual([]);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined); expect(await loadPublishedTemplates(fakeDb({ error: { code: '1', message: 'x' } }).db, 'o')).toEqual([]); spy.mockRestore();
  });
});

describe('saveError', () => {
  it('turns database errors into plain messages and hides the rest', () => {
    expect(saveError({ code: '23505' }).message).toMatch(/already have a template with that name/); expect(saveError({ code: '23514', message: 'An organisation can have at most 30 templates' }).message).toMatch(/at most 30/);
    expect(saveError({ code: '23514', message: 'x' }).message).toMatch(/not valid/); expect(saveError({ code: '42501' }).status).toBe(403); expect(saveError({ code: '42P01' }).status).toBe(503);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined); const e = saveError({ code: 'XX', message: 'secret detail' }); spy.mockRestore(); expect(e.message).not.toMatch(/secret/); expect(e.status).toBe(500);
  });
});

describe('wiring', () => {
  const route = read('src/app/api/ai/templates/route.ts'); const byId = read('src/app/api/ai/templates/[id]/route.ts'); const gen = read('src/app/api/ai/generate/route.ts'); const job = read('src/lib/ai/job.ts');
  const page = read('src/app/(app)/admin/ai-templates/page.tsx'); const admin = read('src/app/(app)/admin/ai-templates/templates-admin.tsx'); const sql = read('supabase/migrations/20261201000015_course_templates.sql');
  it('every write route needs ai.guardrails.manage and checks the template on the server', () => {
    for (const f of [route, byId]) { expect(f).toMatch(/assertPerm\('ai\.guardrails\.manage'\)/); expect(f).toMatch(/\.eq\('org_id', s\.profile\.org_id\)|org_id: s\.profile\.org_id/); }
    expect(route).toMatch(/cleanTemplateInput/); expect(byId).toMatch(/cleanTemplateInput/); expect(byId).toMatch(/ID\.test\(id\)/);
  });
  it('the admin page needs the permission and is in the admin menu and search', () => {
    expect(page).toMatch(/requirePerm\('ai\.guardrails\.manage'\)/); expect(ADMIN_SECTIONS.some(([h]) => h === '/admin/ai-templates')).toBe(true);
    expect(canOpenAdminSection(new Set(['ai.guardrails.manage']), '/admin/ai-templates')).toBe(true); expect(canOpenAdminSection(new Set(['content.create']), '/admin/ai-templates')).toBe(false);
    expect(read('src/lib/search-index.ts')).toMatch(/\/admin\/ai-templates/);
  });
  it('generation looks the template up for the organisation, in the route and in the job', () => { expect(gen).toMatch(/resolveOrgTemplate\(guard, s\.profile\.org_id/); expect(job).toMatch(/resolveOrgTemplate\(db, job\.org_id/); });
  it('the builder offers published custom templates and the studio page loads them', () => {
    expect(read('src/app/(app)/studio/ai/ai-builder.tsx')).toMatch(/\[\.\.\.BUILTIN_TEMPLATES, \.\.\.customTemplates\]/); expect(read('src/app/(app)/studio/ai/page.tsx')).toMatch(/loadPublishedTemplates\(sb, s\.profile\.org_id\)/);
  });
  it('the editor uses the shared components, no native select, and confirms before deleting', () => { expect(admin).toMatch(/from '@\/components\/ui'/); expect(admin).not.toMatch(/<select/); expect(admin).toMatch(/confirm\(`Delete/); expect(admin).toMatch(/aria-label=\{`Move scene/); });
  it('the migration is additive, with row-level security, the 30 limit and unique names', () => {
    expect(sql).toMatch(/enable row level security/); expect(sql).toMatch(/has_perm\('ai\.guardrails\.manage'\)/); expect(sql).toMatch(/>= 30/); expect(sql).toMatch(/unique index[^;]*lower\(btrim\(name\)\)/); expect(sql).not.toMatch(/drop table|alter table public\.(?!course_templates)/i);
    expect(MAX_CUSTOM_TEMPLATES).toBe(30);
  });
  it('never says the banned word on screen', () => { for (const f of [page, admin]) expect(f.replace(/\/\/.*$/gm, '')).not.toMatch(/explainer/i); });
});
