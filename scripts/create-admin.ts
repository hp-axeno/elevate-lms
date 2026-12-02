/* Creates the first Platform Admin for a REAL deployment (no demo data).
   - creates the organisation if it does not exist (built-in roles, levels and branding are provisioned by a database trigger)
   - creates the admin user (email already confirmed) or, if they exist, just grants the admin role
   Safe to re-run. It never prints the password.

   Windows (Command Prompt), run in the project folder. Use set "NAME=value" so special characters are kept:
     set "NEXT_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co"
     set "SUPABASE_SERVICE_ROLE_KEY=..."
     set "CONFIRM_HOST=abcd1234.supabase.co"
     set "ORG_NAME=JLR India"
     set "ORG_SLUG=jlr-india"
     set "ADMIN_EMAIL=you@yourcompany.com"
     set "ADMIN_NAME=Your Name"
     set "ADMIN_PASSWORD=a-long-password-of-10-or-more-characters"
     npm run db:admin
   ORG_SLUG must equal NEXT_PUBLIC_DEFAULT_ORG_SLUG in Vercel. CONFIRM_HOST must match the Supabase host so the wrong project can never be changed by accident. */
import { createClient } from '@supabase/supabase-js';

const env = (k: string) => (process.env[k] ?? '').trim();
function fail(msg: string): never { console.error(`\n✗ ${msg}\n`); process.exit(1); }

const url = env('NEXT_PUBLIC_SUPABASE_URL'); const key = env('SUPABASE_SERVICE_ROLE_KEY');
const orgName = env('ORG_NAME') || 'JLR India'; const slug = (env('ORG_SLUG') || env('NEXT_PUBLIC_DEFAULT_ORG_SLUG') || 'jlr-india').toLowerCase();
const email = env('ADMIN_EMAIL').toLowerCase(); const fullName = env('ADMIN_NAME') || email.split('@')[0] || 'Admin'; const password = process.env.ADMIN_PASSWORD ?? '';

if (!url || !key) fail('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (from Supabase > Project Settings > API) for the project you want to change.');
let host = ''; try { host = new URL(url).host; } catch { fail(`NEXT_PUBLIC_SUPABASE_URL is not a valid address: ${url}`); }
if (env('CONFIRM_HOST') !== host) fail(`This will change the Supabase project at ${host}.\n  To confirm that is the right project, set "CONFIRM_HOST=${host}" and run again.`);
if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) fail(`ORG_SLUG "${slug}" must be lowercase letters, numbers and hyphens (for example jlr-india).`);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail('Set ADMIN_EMAIL to a valid email address.');
if (password.length < 10) fail('Set ADMIN_PASSWORD to at least 10 characters. Change it after your first sign-in.');

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function main() {
  console.log(`Project: ${host}\nOrganisation: ${orgName} (${slug})\nAdmin: ${email}\n`);
  let { data: org, error } = await sb.from('organizations').select('id,name').eq('slug', slug).maybeSingle();
  if (error) fail(`Could not read organisations: ${error.message}\n  Have the migrations been applied to this project?`);
  if (!org) {
    const ins = await sb.from('organizations').insert({ name: orgName, slug }).select('id,name').single();
    if (ins.error) fail(`Could not create the organisation: ${ins.error.message}`); org = ins.data; console.log(`✓ Created organisation "${org.name}"`);
  } else console.log(`• Organisation "${org.name}" already exists`);

  let { data: profile } = await sb.from('profiles').select('id,org_id').eq('email', email).maybeSingle();
  if (profile && profile.org_id !== org.id) fail(`${email} already belongs to a different organisation.`);
  if (!profile) {
    const c = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName, org_id: org.id, org_slug: slug } });
    if (c.error) fail(`Could not create the user: ${c.error.message}`); console.log('✓ Created the user');
    const p = await sb.from('profiles').select('id,org_id').eq('id', c.data.user.id).maybeSingle(); profile = p.data;
    if (!profile) fail('The user was created but no profile appeared. The database trigger may be missing: check that all migrations were applied.');
    await sb.from('profiles').update({ job_title: 'Platform Admin' }).eq('id', profile.id);
  } else console.log('• The user already exists');

  const role = await sb.from('roles').select('id').eq('org_id', org.id).eq('key', 'admin').maybeSingle();
  if (!role.data) fail('The built-in "admin" role was not found for this organisation. Check that all migrations were applied.');
  const has = await sb.from('user_roles').select('id').eq('user_id', profile.id).eq('role_id', role.data.id).is('scope_unit_id', null).maybeSingle();
  if (!has.data) { const g = await sb.from('user_roles').insert({ org_id: org.id, user_id: profile.id, role_id: role.data.id }); if (g.error) fail(`Could not grant the admin role: ${g.error.message}`); console.log('✓ Granted the Platform Admin role'); }
  else console.log('• The user already has the Platform Admin role');
  console.log(`\nDone. Sign in at your site with ${email}.\nNext: change the password, then set up Branding, Hierarchy, Roles and Users in the Admin console.\n`);
}
main().catch((e) => fail((e as Error).message));
