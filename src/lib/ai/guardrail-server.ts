import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultAiSettings, parseAiSettings, type AiSettings } from './guardrail-config';
import { breachMessageForAdmins, decideBreach, BREACH_WINDOW_DAYS } from './breach';
import { HttpError } from '../session';

/** Postgres "undefined table" and PostgREST "not in schema cache": the settings table does not exist yet (migration 0013 not applied). */
const TABLE_MISSING = new Set(['42P01', 'PGRST205']);

/** The brand's AI settings and their version. Before the migration is applied (no table) or before an admin ever saves, the built-in defaults apply (version 0).
 *  Any other read error stops the request: guardrails must never be skipped because of a hiccup. */
export async function loadAiSettings(db: SupabaseClient, orgId: string): Promise<{ settings: AiSettings; version: number }> {
  const { data, error } = await db.from('org_ai_settings').select('brand_voice,guardrails,version').eq('org_id', orgId).maybeSingle();
  if (error) {
    if (TABLE_MISSING.has(error.code ?? '')) return { settings: defaultAiSettings(), version: 0 };
    console.error('[ai] could not read the AI settings:', error.message);
    throw new HttpError(503, 'The AI rules could not be loaded, so nothing was generated. Please try again.');
  }
  return { settings: parseAiSettings(data), version: data?.version ?? 0 };
}

export type BreachKind = 'personal_data' | 'author_prompt_rule';

/** Records a breach by an author and, from the second one inside 30 days, tells the admins who hold ai.guardrails.manage.
 *  Never throws: a problem here must not hide the block or the warning the author is about to see. Returns the author's count in the window. */
export async function recordBreach(db: SupabaseClient, a: { orgId: string; userId: string; jobId?: string | null; kind: BreachKind; detail: Record<string, unknown>; what: string }): Promise<number> {
  try {
    const since = new Date(Date.now() - BREACH_WINDOW_DAYS * 86_400_000).toISOString();
    const { data: prior, error: e1 } = await db.from('ai_guardrail_events').select('created_at').eq('org_id', a.orgId).eq('user_id', a.userId).gte('created_at', since);
    if (e1) throw e1;
    const { countInWindow, notifyAdmins } = decideBreach((prior ?? []).map((r) => r.created_at as string));
    const { error: e2 } = await db.from('ai_guardrail_events').insert({ org_id: a.orgId, user_id: a.userId, job_id: a.jobId ?? null, kind: a.kind, detail: a.detail });
    if (e2) throw e2;
    if (notifyAdmins) {
      const { data: me } = await db.from('profiles').select('full_name').eq('id', a.userId).maybeSingle();
      const { data: admins, error: e3 } = await db.rpc('guardrail_admins', { p_org: a.orgId });
      if (e3) throw e3;
      const name = (me?.full_name as string | undefined) || 'An author';
      for (const adminId of (admins ?? []) as string[]) {
        if (adminId === a.userId) continue;
        await db.rpc('notify', { p_user: adminId, p_kind: 'ai_guardrail', p_title: 'AI rules breached again', p_body: breachMessageForAdmins(name, countInWindow, a.what), p_link: '/admin/ai', p_channels: ['in_app'], p_mandatory: false });
      }
    }
    return countInWindow;
  } catch (e) {
    console.error('[ai] could not record the guardrail breach:', (e as Error).message);
    return 1;
  }
}
