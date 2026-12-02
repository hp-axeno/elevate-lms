import crypto from 'node:crypto';
import { z } from 'zod';
import { assertPerm, jsonError, HttpError } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { byType, EVENTS } from '@/lib/connectors/registry';
import { loadCtx, runUserSync } from '@/lib/connectors/dispatch';

const Save = z.object({ action: z.literal('save'), id: z.string().uuid().optional(), type: z.string(), name: z.string().min(2).max(80), config: z.record(z.any()), secrets: z.record(z.string()), events: z.array(z.enum(EVENTS)), is_enabled: z.boolean() });
const Act = z.object({ action: z.enum(['test', 'sync', 'delete', 'rotate']), id: z.string().uuid() });
const Body = z.union([Save, Act]);

export async function POST(req: Request) {
  try {
    const s = await assertPerm('connectors.manage');
    const b = Body.parse(await req.json());
    const db = supabaseAdmin();
    if (b.action === 'save') {
      const def = byType(b.type); if (!def) throw new Error('Unknown connector type');
      for (const f of def.config) if (f.required && !String(b.config[f.key] ?? '').trim()) throw new Error(`${f.label} is required`);
      const events = b.events.filter((e) => def.events.includes(e));
      const row = { org_id: s.profile.org_id, type: b.type, name: b.name, config: Object.fromEntries(def.config.map((f) => [f.key, b.config[f.key] ?? ''])), events, is_enabled: b.is_enabled, created_by: s.userId, updated_at: new Date().toISOString() };
      let id = b.id;
      if (id) {
        const { data: ex } = await db.from('connectors').select('org_id').eq('id', id).single();
        if (ex?.org_id !== s.profile.org_id) throw new HttpError(404, 'Connector not found');
        await db.from('connectors').update(row).eq('id', id);
      } else {
        const { data, error } = await db.from('connectors').insert(row).select('id').single(); if (error) throw error; id = data.id;
      }
      // merge secrets: blank fields keep the stored value
      const { data: cur } = await db.from('connector_secrets').select('secrets').eq('connector_id', id).maybeSingle();
      const merged: Record<string, string> = { ...(cur?.secrets ?? {}) };
      for (const f of def.secrets) if (b.secrets[f.key]?.trim()) merged[f.key] = b.secrets[f.key]!.trim();
      if (b.type === 'scim' && !merged.token) merged.token = crypto.randomBytes(32).toString('base64url');
      for (const f of def.secrets) if (f.required && !merged[f.key]) throw new Error(`${f.label} is required`);
      await db.from('connector_secrets').upsert({ connector_id: id, secrets: merged, updated_at: new Date().toISOString() });
      await db.rpc('log_event_as', { p_actor: s.userId, p_org: s.profile.org_id, p_action: b.id ? 'update' : 'insert', p_entity_type: 'connectors', p_entity_id: id, p_summary: `${def.name}: ${b.name} (secrets ${Object.keys(b.secrets).filter((k) => b.secrets[k]).length ? 'changed' : 'unchanged'})` });
      return Response.json({ id, token: b.type === 'scim' && !cur?.secrets?.token ? merged.token : undefined });
    }
    const { data: c } = await db.from('connectors').select('*').eq('id', b.id).single();
    if (!c || c.org_id !== s.profile.org_id) throw new HttpError(404, 'Connector not found');
    if (b.action === 'delete') { await db.from('connectors').delete().eq('id', b.id); return Response.json({ ok: true }); }
    if (b.action === 'rotate') {
      if (c.type !== 'scim') throw new Error('Only SCIM tokens can be rotated here');
      const token = crypto.randomBytes(32).toString('base64url');
      const { data: cur } = await db.from('connector_secrets').select('secrets').eq('connector_id', b.id).maybeSingle();
      await db.from('connector_secrets').upsert({ connector_id: b.id, secrets: { ...(cur?.secrets ?? {}), token } });
      return Response.json({ token });
    }
    if (b.action === 'sync') return Response.json(await runUserSync(db, b.id));
    const def = byType(c.type)!; const t = Date.now();
    try {
      const msg = await def.test(await loadCtx(db, c));
      await db.from('connector_runs').insert({ org_id: c.org_id, connector_id: c.id, event: 'test', status: 'success', duration_ms: Date.now() - t, detail: { result: msg } });
      await db.from('connectors').update({ last_status: 'ok', last_run_at: new Date().toISOString() }).eq('id', c.id);
      return Response.json({ ok: true, message: msg });
    } catch (e) {
      await db.from('connector_runs').insert({ org_id: c.org_id, connector_id: c.id, event: 'test', status: 'error', duration_ms: Date.now() - t, detail: { error: (e as Error).message } });
      await db.from('connectors').update({ last_status: `error: ${(e as Error).message.slice(0, 120)}`, last_run_at: new Date().toISOString() }).eq('id', c.id);
      throw e;
    }
  } catch (e) { return jsonError(e); }
}
