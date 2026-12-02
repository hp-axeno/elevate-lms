import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

export type ImportRow = { email: string; full_name: string; job_title?: string; unit_code?: string; manager_email?: string; second_manager_email?: string; roles?: string; employee_code?: string; active?: boolean };
export type ImportResult = { created: number; updated: number; deactivated: number; errors: { row: number; email: string; error: string }[] };
const Email = z.string().email();

/** Validates every row first; applies only rows that are valid. Idempotent: re-running updates instead of duplicating (HA-7). */
export async function importUsers(db: SupabaseClient, orgId: string, rows: ImportRow[], opts: { actor: string | null; deactivateMissing?: boolean; dryRun?: boolean; password?: string }): Promise<ImportResult> {
  const res: ImportResult = { created: 0, updated: 0, deactivated: 0, errors: [] };
  const [{ data: units }, { data: roles }, { data: profiles }] = await Promise.all([
    db.from('org_units').select('id,code,name').eq('org_id', orgId),
    db.from('roles').select('id,key,name,is_active').eq('org_id', orgId),
    db.from('profiles').select('id,email,status').eq('org_id', orgId),
  ]);
  const unitBy = new Map<string, string>(); (units ?? []).forEach((u) => { if (u.code) unitBy.set(u.code.toLowerCase(), u.id); unitBy.set(u.name.toLowerCase(), u.id); });
  const roleBy = new Map((roles ?? []).filter((r) => r.is_active).flatMap((r) => [[r.key.toLowerCase(), r.id], [r.name.toLowerCase(), r.id]] as [string, string][]));
  const byEmail = new Map((profiles ?? []).map((p) => [p.email.toLowerCase(), p]));
  const seen = new Set<string>();
  // validation pass
  const valid: (ImportRow & { _row: number; _unit?: string; _roles: string[] })[] = [];
  rows.forEach((r, i) => {
    const email = (r.email ?? '').trim().toLowerCase(); const row = i + 2;
    const err = (m: string) => res.errors.push({ row, email, error: m });
    if (!Email.safeParse(email).success) return err('Invalid email');
    if (seen.has(email)) return err('Duplicate email in file'); seen.add(email);
    if (!r.full_name?.trim() && !byEmail.has(email)) return err('Full name is required for new users');
    const unit = r.unit_code ? unitBy.get(r.unit_code.trim().toLowerCase()) : undefined;
    if (r.unit_code && !unit) return err(`Unknown unit "${r.unit_code}"`);
    const rk = (r.roles ?? '').split(/[;|]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    const bad = rk.find((k) => !roleBy.has(k)); if (bad) return err(`Unknown role "${bad}"`);
    valid.push({ ...r, email, _row: row, _unit: unit, _roles: rk.map((k) => roleBy.get(k)!) });
  });
  if (opts.dryRun) return { ...res, created: valid.filter((v) => !byEmail.has(v.email)).length, updated: valid.filter((v) => byEmail.has(v.email)).length };
  const { data: org } = await db.from('organizations').select('slug').eq('id', orgId).single();
  const ids = new Map<string, string>();
  for (const r of valid) {
    try {
      let id = byEmail.get(r.email)?.id;
      if (!id) {
        const { data, error } = await db.auth.admin.createUser({ email: r.email, password: opts.password, email_confirm: !!opts.password, user_metadata: { full_name: r.full_name, org_id: orgId, org_slug: org?.slug } });
        if (error) throw error; id = data.user.id; res.created++;
        if (!opts.password) await db.auth.admin.generateLink({ type: 'recovery', email: r.email }).catch(() => undefined);
      } else res.updated++;
      ids.set(r.email, id);
      const patch: Record<string, unknown> = {};
      if (r.full_name?.trim()) patch.full_name = r.full_name.trim();
      if (r.job_title) patch.job_title = r.job_title; if (r.employee_code) patch.employee_code = r.employee_code;
      if (r.active === false) patch.status = 'deactivated'; else if (byEmail.get(r.email)?.status === 'deactivated') patch.status = 'active';
      if (Object.keys(patch).length) { const { error } = await db.from('profiles').update(patch).eq('id', id); if (error) throw error; }
      if (r._unit) {
        const { data: cur } = await db.from('unit_memberships').select('id,unit_id').eq('user_id', id).is('valid_to', null).eq('is_primary', true).maybeSingle();
        if (cur?.unit_id !== r._unit) {
          if (cur) await db.from('unit_memberships').update({ valid_to: new Date().toISOString().slice(0, 10) }).eq('id', cur.id);   // history preserved (HA-6)
          await db.from('unit_memberships').insert({ org_id: orgId, user_id: id, unit_id: r._unit, is_primary: true });
        }
      }
      for (const role of r._roles) {
        const { data: has } = await db.from('user_roles').select('id').eq('user_id', id).eq('role_id', role).is('scope_unit_id', null).maybeSingle();
        if (!has) { const { error } = await db.from('user_roles').insert({ org_id: orgId, user_id: id, role_id: role, granted_by: opts.actor }); if (error) throw error; }
      }
    } catch (e) { res.errors.push({ row: r._row, email: r.email, error: (e as Error).message }); }
  }
  // manager links after everyone exists (supports multi-manager)
  const all = new Map([...byEmail.entries()].map(([e, p]) => [e, p.id])); ids.forEach((v, k) => all.set(k, v));
  for (const r of valid) {
    const emp = ids.get(r.email); if (!emp) continue;
    for (const [m, type] of [[r.manager_email, 'solid'], [r.second_manager_email, 'dotted']] as const) {
      if (!m) continue;
      const mgr = all.get(m.trim().toLowerCase());
      if (!mgr) { res.errors.push({ row: r._row, email: r.email, error: `Manager ${m} not found` }); continue; }
      if (mgr === emp) continue;
      const { data: has } = await db.from('reporting_lines').select('id').eq('employee_id', emp).eq('manager_id', mgr).is('valid_to', null).maybeSingle();
      if (!has) await db.from('reporting_lines').insert({ org_id: orgId, employee_id: emp, manager_id: mgr, relation_type: type });
    }
  }
  if (opts.deactivateMissing) {
    for (const [email, p] of byEmail) if (!seen.has(email) && p.status === 'active') { await db.from('profiles').update({ status: 'deactivated' }).eq('id', p.id); res.deactivated++; }
  }
  return res;
}
