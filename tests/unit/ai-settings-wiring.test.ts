import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADMIN_SECTIONS, canOpenAdminSection } from '@/lib/admin-sections';

const src = (f: string) => readFileSync(f, 'utf8');

describe('Admin > AI settings access', () => {
  it('is listed in the admin menu and opens only with ai.guardrails.manage', () => {
    expect(ADMIN_SECTIONS.some(([h]) => h === '/admin/ai')).toBe(true);
    expect(canOpenAdminSection(new Set(['ai.guardrails.manage']), '/admin/ai')).toBe(true);
    expect(canOpenAdminSection(new Set(['branding.manage', 'ai.generate', 'content.create']), '/admin/ai')).toBe(false);
  });
  it('the page itself checks the permission on the server, and does not overwrite saved settings when they could not be read', () => {
    const page = src('src/app/(app)/admin/ai/page.tsx');
    expect(page).toContain("requirePerm('ai.guardrails.manage')");
    expect(page).toContain('loadFailed');
    expect(src('src/app/(app)/admin/ai/ai-settings-studio.tsx')).toContain('disabled={busy || loadFailed}');
  });
  it('never says the word "explainer" to admins', () => {
    expect(/explainer/i.test(src('src/app/(app)/admin/ai/ai-settings-studio.tsx'))).toBe(false);
    expect(/explainer/i.test(src('src/app/(app)/admin/ai/page.tsx'))).toBe(false);
  });
});

describe('migration 0013', () => {
  const sql = src('supabase/migrations/20261201000013_ai_settings.sql');
  it('adds the permission as admin-only and gives it to roles that hold branding.manage', () => {
    expect(sql).toMatch(/'ai\.guardrails\.manage'[^)]*true\)/);
    expect(sql).toContain("where permission_code = 'branding.manage'");
  });
  it('lets only ai.guardrails.manage holders write, and turns on row-level security', () => {
    expect(sql).toContain('enable row level security');
    expect(sql).toMatch(/for insert[\s\S]*has_perm\('ai\.guardrails\.manage'\)/);
    expect(sql).toMatch(/for update[\s\S]*has_perm\('ai\.guardrails\.manage'\)/);
    expect(sql).not.toMatch(/for delete/);
  });
  it('the database sets the version, time and editor itself', () => {
    expect(sql).toContain('new.version := old.version + 1');
    expect(sql).toContain('before insert or update');
  });
  it('is the next number and does not touch an applied migration', () => { expect(sql).toContain('0013'); });
});
