import { assertPerm, jsonError } from '@/lib/session';
import { supabaseServer, supabaseAdmin } from '@/lib/supabase/server';

const RUNS = 5;

/** Times a step a few times and reports milliseconds (median, fastest, slowest). */
async function time(name: string, step: () => PromiseLike<unknown>) {
  const ms: number[] = [];
  for (let i = 0; i < RUNS; i++) { const t = performance.now(); await step(); ms.push(performance.now() - t); }
  ms.sort((a, b) => a - b);
  const r = (n: number) => Math.round(n * 10) / 10;
  return { step: name, median_ms: r(ms[Math.floor(ms.length / 2)]), fastest_ms: r(ms[0]), slowest_ms: r(ms[ms.length - 1]) };
}

/**
 * Admin-only speed check: how long the server takes for each step every page waits on.
 * Reads only the signed-in user's own rows and returns timings, nothing else.
 */
export async function GET() {
  try {
    const s = await assertPerm('audit.view');
    const sb = await supabaseServer();
    const admin = supabaseAdmin();
    const steps = [
      await time('token check on the server (no network)', () => sb.auth.getClaims()),
      await time('token check with Supabase Auth (network)', () => sb.auth.getUser()),
      await time('profile lookup', () => sb.from('profiles').select('id').eq('id', s.userId).single()),
      await time('permissions lookup', () => sb.rpc('my_permissions')),
      await time('roles lookup', () => sb.from('user_roles').select('roles(key,name)').eq('user_id', s.userId)),
      await time('branding lookup (service role)', () => admin.from('org_branding').select('id').eq('org_id', s.profile.org_id).maybeSingle()),
      await time('profile + permissions + roles together', () => Promise.all([
        sb.from('profiles').select('*').eq('id', s.userId).single(), sb.rpc('my_permissions'), sb.from('user_roles').select('roles(key,name)').eq('user_id', s.userId)])),
    ];
    return Response.json({ server_region: process.env.VERCEL_REGION ?? 'unknown', runs_per_step: RUNS, steps });
  } catch (e) { return jsonError(e); }
}
