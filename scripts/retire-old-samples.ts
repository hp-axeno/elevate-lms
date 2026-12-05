/* Retire the three older sample courses that the JLR courses replace ("Code of Conduct", "Anti-Bribery and Corruption", "Human Rights").
   Nothing is deleted from the course history: the old courses are set to "archived" so learners no longer see them, and their past results stay.

   npm run db:retire              show exactly what would change; changes nothing (default)
   npm run db:retire -- apply     do it (needs CONFIRM_HOST=<the Supabase host>)

   Run `npm run db:demo -- add` first so the new JLR courses exist.
   Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { JLR, RETIRED_TITLES } from './seed-jlr';

export type RetireReport = { lines: string[]; changed: boolean };
type IdRow = { id: string; title?: string };

export async function retireOld(sb: SupabaseClient, mode: 'plan' | 'apply', opts: { slug?: string } = {}): Promise<RetireReport> {
  const APPLY = mode === 'apply'; const lines: string[] = []; const say = (m: string) => lines.push(m);
  const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };
  const { data: org, error: oe } = await sb.from('organizations').select('id').eq('slug', opts.slug ?? 'jlr-india').maybeSingle(); fail('organisation', oe);
  if (!org) throw new Error('Organisation was not found.');
  const O = (org as IdRow).id;

  const { data: oldRows, error: e1 } = await sb.from('modules').select('id,title,status').eq('org_id', O).in('title', RETIRED_TITLES); fail('old courses', e1);
  const old = ((oldRows ?? []) as { id: string; title: string; status: string }[]).filter((m) => m.status !== 'archived');
  if (!old.length) { say('Nothing to retire: the older sample courses are already archived or were never added.'); return { lines, changed: false }; }

  const wantTitles = JLR.map((j) => j.title);
  const { data: newRows, error: e2 } = await sb.from('modules').select('id,title').eq('org_id', O).in('title', wantTitles); fail('new courses', e2);
  const have = new Map(((newRows ?? []) as { id: string; title: string }[]).map((m) => [m.title, m.id]));
  const missing = wantTitles.filter((t) => !have.has(t));
  if (missing.length) throw new Error(`These JLR courses are not in the database yet: ${missing.join('; ')}. Run "npm run db:demo -- add" first.`);

  const oldIds = old.map((m) => m.id);
  // read everyone up front, so a failure here stops the run before anything is changed
  const { data: people, error: e7 } = await sb.from('profiles').select('id').eq('org_id', O); fail('profiles', e7);
  say(`Courses to archive (hidden from learners, history kept): ${old.map((m) => m.title).join('; ')}`);

  // 1. catalogue C7: new courses in, old courses out
  const { data: cat, error: e3 } = await sb.from('catalogues').select('id').eq('org_id', O).eq('code', 'C7').maybeSingle(); fail('catalogue C7', e3);
  const c7 = (cat as IdRow | null)?.id;
  if (c7) {
    const { data: links, error: e4 } = await sb.from('catalogue_modules').select('module_id,position').eq('catalogue_id', c7); fail('catalogue links', e4);
    const linked = (links ?? []) as { module_id: string; position: number }[];
    const toAdd = JLR.filter((j) => j.catalogue === 'C7' || ['J-COC1', 'J-COC2', 'J-COC3'].includes(j.code)).map((j) => have.get(j.title)!).filter((id) => !linked.some((l) => l.module_id === id));
    const toRemove = linked.filter((l) => oldIds.includes(l.module_id));
    say(`Mandatory and Compliance catalogue (C7): add ${toAdd.length} new course(s), remove ${toRemove.length} old link(s).`);
    if (APPLY) {
      let pos = linked.reduce((a, l) => Math.max(a, l.position), -1) + 1;
      if (toAdd.length) fail('add to C7', (await sb.from('catalogue_modules').insert(toAdd.map((id) => ({ catalogue_id: c7, module_id: id, position: pos++ })))).error);
      if (toRemove.length) fail('remove from C7', (await sb.from('catalogue_modules').delete().eq('catalogue_id', c7).in('module_id', oldIds)).error);
    }
  } else say('Catalogue C7 was not found, so no catalogue links change.');

  // 2. assignments of the old courses (the new courses already have their own from "db:demo -- add")
  const { data: asg, error: e5 } = await sb.from('assignments').select('id').eq('org_id', O).eq('item_type', 'module').in('item_id', oldIds); fail('assignments', e5);
  const asgN = (asg ?? []).length; say(`Assignments of the old courses to remove: ${asgN} (the new courses carry their own assignments).`);
  if (APPLY && asgN) fail('remove assignments', (await sb.from('assignments').delete().eq('org_id', O).eq('item_type', 'module').in('item_id', oldIds)).error);

  // 3. learners who started or were enrolled in the old courses but did not finish
  const { data: enr, error: e6 } = await sb.from('enrollments').select('id,status').eq('org_id', O).eq('item_type', 'module').in('item_id', oldIds); fail('enrolments', e6);
  const open = ((enr ?? []) as { id: string; status: string }[]).filter((e) => e.status === 'enrolled' || e.status === 'in_progress');
  say(`Unfinished enrolments to withdraw: ${open.length}. Finished ones are kept as history.`);
  if (APPLY && open.length) fail('withdraw enrolments', (await sb.from('enrollments').update({ status: 'withdrawn' }).eq('org_id', O).eq('item_type', 'module').in('item_id', oldIds).in('status', ['enrolled', 'in_progress'])).error);

  // 4. archive the old courses
  if (APPLY) fail('archive', (await sb.from('modules').update({ status: 'archived' }).in('id', oldIds)).error);

  // 5. give everyone their new enrolments
  if (APPLY) {
    for (const p of (people ?? []) as IdRow[]) fail('apply enrolment rules (the old courses are already archived; run "npm run db:demo -- add" to retry)', (await sb.rpc('apply_enrollment_rules', { p_user: p.id })).error);
    say('Enrolment rules re-applied so learners receive the new courses.');
  }
  say(APPLY ? 'Done.' : 'This was only a preview. Nothing was changed. To do it, run again with "apply" and CONFIRM_HOST.');
  return { lines, changed: APPLY };
}

async function cli() {
  const mode = (process.argv[2] ?? 'plan') as 'plan' | 'apply';
  if (!['plan', 'apply'].includes(mode)) { console.error('Use: plan | apply'); process.exit(1); }
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim(); const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !key) { console.error('\n✗ Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.\n'); process.exit(1); }
  const host = new URL(url).host;
  if (mode === 'apply' && process.env.CONFIRM_HOST !== host) { console.error(`\n✗ This changes the Supabase project at ${host}.\n  To confirm it is the right one, set "CONFIRM_HOST=${host}" and run again.\n`); process.exit(1); }
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  console.log(`Project: ${host}   Mode: ${mode}${mode === 'plan' ? ' (nothing is changed)' : ''}\n`);
  try { const r = await retireOld(sb, mode, { slug: process.env.ORG_SLUG ?? process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG ?? 'jlr-india' }); r.lines.forEach((l) => console.log(`• ${l}`)); console.log(''); }
  catch (e) { console.error(`\n✗ ${(e as Error).message}\n`); process.exit(1); }
}
if (/retire-old-samples\.(ts|js)$/.test(process.argv[1] ?? '')) void cli();
