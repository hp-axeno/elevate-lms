/* Seeds the JLR India tenant with sample content, people and activity. Idempotent for the org (re-running resets it).
   Usage: NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run db:seed */
import { createClient } from '@supabase/supabase-js';
import { buildContent, CATALOGUES, MODULES, PATHS } from './seed-content';
import { DEFAULT_WORKFLOW_GRAPH, FALLBACK_GRAPH, TWO_STEP_GRAPH } from '../src/lib/workflow/defaults';
import { FLAGSHIP } from './seed-flagship';
import { JLR_BADGES, JLR_BADGE_FOR } from './seed-jlr';
import { DEFAULT_DESIGN } from '../src/lib/certificates/render';
import { DEFAULT_QUIZ_TEMPLATE, DEFAULT_CELEBRATION_TEMPLATE } from '../src/lib/gamification/templates';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!; const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!url || !key) { console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const PASSWORD = process.env.SEED_PASSWORD;
if (!PASSWORD) { console.error('Set SEED_PASSWORD to the password the sample accounts should use (there is no built-in default).'); process.exit(1); }
const SLUG = process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG || 'jlr-india';

let seed = 42; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<NonNullable<T>> {
  const { data, error } = await p; if (error) throw new Error(`${what}: ${error.message}`); return data as NonNullable<T>;
}
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
const daysAhead = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

async function main() {
  console.log('▶ Organisation');
  await sb.from('organizations').delete().eq('slug', SLUG);
  const org = await ok(sb.from('organizations').insert({ name: 'JLR India', slug: SLUG, settings: {
    timezone: 'Asia/Kolkata', quiet_hours: { start: '21:00', end: '08:00' }, banned_words: ['idiot', 'stupid'],
    max_daily_pair_challenges: 5, leaderboard_cross_unit: 'names' } }).select().single(), 'org');
  const O = org.id as string;
  // Safety: the seed RESETS this organisation. Refuse if it already holds real people (anyone outside the sample @elevatelms.com accounts),
  // so it can never wipe a production tenant by accident. Set FORCE_SEED=1 only if you are certain.
  { const { count: real } = await sb.from('profiles').select('id', { count: 'exact', head: true }).eq('org_id', O).not('email', 'ilike', '%@elevatelms.com');
    if ((real ?? 0) > 0 && process.env.FORCE_SEED !== '1') { console.error(`\nStopped: "${SLUG}" already has ${real} real user(s). Seeding would reset this organisation and erase their data.\nIf this is a throwaway project and you really want to continue, set FORCE_SEED=1.`); process.exit(1); } }
  await ok(sb.from('org_branding').update({ product_name: 'JLR Excellence', logo_url: '/brand/logo.svg', logo_dark_url: '/brand/logo-white.svg',
    colors: {}, dark_colors: {}, font_heading: "'Jost', system-ui, 'Segoe UI', Roboto, sans-serif", font_body: "'Hanken Grotesk', system-ui, 'Segoe UI', Roboto, sans-serif",
    font_css_url: 'https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=Jost:wght@300;400;500&display=swap',
    terminology: { customer: 'client' }, email_from_name: 'JLR Excellence' }).eq('org_id', O), 'branding');
  await ok(sb.from('hierarchy_levels').upsert([{ org_id: O, depth: 0, name: 'National' }, { org_id: O, depth: 1, name: 'Region' }, { org_id: O, depth: 2, name: 'Dealership' }, { org_id: O, depth: 3, name: 'Team' }], { onConflict: 'org_id,depth' }), 'levels');

  console.log('▶ Hierarchy');
  const unit = async (name: string, code: string, parent: string | null, brand: string[] = []) =>
    (await ok(sb.from('org_units').insert({ org_id: O, name, code, parent_id: parent, brand_tags: brand }).select('id').single(), 'unit ' + name)).id as string;
  const NAT = await unit('JLR India', 'IN', null);
  const regions = { north: await unit('North Region', 'IN-N', NAT), west: await unit('West Region', 'IN-W', NAT), south: await unit('South Region', 'IN-S', NAT) };
  const dealers: Record<string, string> = {
    del: await unit('Delhi – Gurugram', 'DL-GGN', regions.north, ['Range Rover', 'Defender', 'Discovery']),
    chd: await unit('Chandigarh', 'PB-CHD', regions.north, ['Range Rover', 'Discovery']),
    mum: await unit('Mumbai – Worli', 'MH-WRL', regions.west, ['Range Rover', 'Defender', 'Discovery', 'Jaguar']),
    pun: await unit('Pune', 'MH-PUN', regions.west, ['Defender', 'Discovery']),
    blr: await unit('Bengaluru', 'KA-BLR', regions.south, ['Range Rover', 'Defender']),
    chn: await unit('Chennai', 'TN-CHN', regions.south, ['Range Rover', 'Discovery']),
  };
  const teams: Record<string, string> = {};
  for (const [k, d] of Object.entries(dealers)) {
    teams[k + '_sales'] = await unit('Sales', `${k.toUpperCase()}-S`, d);
    teams[k + '_service'] = await unit('Service', `${k.toUpperCase()}-V`, d);
    teams[k + '_cx'] = await unit('Client Experience', `${k.toUpperCase()}-X`, d);
  }

  console.log('▶ Custom roles');
  const roles = Object.fromEntries((await ok(sb.from('roles').select('id,key').eq('org_id', O), 'roles')).map((r: { id: string; key: string }) => [r.key, r.id])) as Record<string, string>;
  for (const [key, name, desc] of [['sales_consultant', 'Sales Consultant', 'Showroom sales learner'], ['service_advisor', 'Service Advisor / Technician', 'Workshop reception and technicians'], ['client_experience', 'Client Experience Specialist', 'Handover and ownership journey']]) {
    const r = await ok(sb.from('roles').insert({ org_id: O, key, name, description: desc, data_scope: 'self', is_system: false, level_depth: 3 }).select('id').single(), 'role ' + key);
    roles[key] = r.id; await ok(sb.from('role_permissions').insert({ role_id: r.id, permission_code: 'learning.self' }), 'perm');
  }

  console.log('▶ Gamification, policies, workflow');
  await ok(sb.from('gamification_settings').upsert({ org_id: O }), 'gsettings');
  const badgeDefs = [
    ['first_steps', 'First Steps', 'Completed your first module', 'footprints', '#27455C', { type: 'modules_completed', threshold: 1 }, 20],
    ['knowledge_builder', 'Knowledge Builder', 'Completed 5 modules', 'book-open', '#2E7D4F', { type: 'modules_completed', threshold: 5 }, 50],
    ['scholar', 'Scholar', 'Completed 15 modules', 'graduation-cap', '#6B4FA0', { type: 'modules_completed', threshold: 15 }, 150],
    ['perfectionist', 'Perfectionist', 'Scored 100% on a quiz', 'target', '#C9A227', { type: 'perfect_scores', threshold: 1 }, 30],
    ['on_fire', 'On Fire', 'A 7-day learning streak', 'flame', '#D9480F', { type: 'streak_days', threshold: 7 }, 70],
    ['duelist', 'Duelist', 'Won your first challenge', 'swords', '#B42318', { type: 'challenges_won', threshold: 1 }, 25],
    ['always_on_time', 'Always On Time', 'Finished 3 mandatory items before the due date', 'clock', '#2E7D4F', { type: 'mandatory_on_time', threshold: 3 }, 40],
    ['top_contributor', 'Top Contributor', '5 of your answers were marked helpful', 'message-circle-heart', '#4F8FBF', { type: 'helpful_replies', threshold: 5 }, 60],
    ['catalogue_finisher', 'Catalogue Finisher', 'Completed a full catalogue', 'library', '#A0643B', { type: 'catalogues_completed', threshold: 1 }, 80],
    ['champion', 'Champion', 'Won a competition', 'crown', '#C9A227', { type: 'competitions_won', threshold: 1 }, 100],
    ['handover_hero', 'Handover Hero', 'Completed The Art of the Luxury Handover', 'star', '#C9A227', { type: 'course' }, 40],
    ['ev_expert', 'EV Expert', 'Completed Electrified Powertrains Explained', 'zap', '#2E7D4F', { type: 'course' }, 40],
    ['privacy_guardian', 'Privacy Guardian', 'Completed Data Privacy and Information Security', 'target', '#27455C', { type: 'course' }, 30],
  ] as const;
  const badgeRows = await ok(sb.from('badges').insert([...badgeDefs, ...JLR_BADGES].map(([k, n, d, i, c, cr, xp]) => ({ org_id: O, key: k, name: n, description: d, icon: i, color: c, criteria: cr, xp_reward: xp }))).select('id,key'), 'badges');
  const badgeId = Object.fromEntries(badgeRows.map((b: { id: string; key: string }) => [b.key, b.id])) as Record<string, string>;
  await ok(sb.from('gamification_templates').insert([
    { org_id: O, name: 'JLR Night Drive', kind: 'quiz_player', config: DEFAULT_QUIZ_TEMPLATE, is_default: true },
    { org_id: O, name: 'Podium Celebration', kind: 'celebration', config: DEFAULT_CELEBRATION_TEMPLATE, is_default: true },
  ]), 'templates');
  await ok(sb.from('reminder_policies').insert({ org_id: O, name: 'Standard mandatory escalation (BRD §7.1)', is_default: true }), 'policy');
  const workflows: [string, string, string, typeof FALLBACK_GRAPH, boolean][] = [
    ['Course approval', 'Peer fact-check for AI-generated courses, then Brand & Training approval before publishing.', 'module', DEFAULT_WORKFLOW_GRAPH, true],
    ['Fast-track course update', 'One approval by the Brand & Training Lead for small corrections to live courses.', 'module', FALLBACK_GRAPH, false],
    ['Catalogue approval', 'A course author reviews the structure, then Brand & Training approves.', 'catalogue', TWO_STEP_GRAPH, true],
    ['Learning path approval', 'A course author reviews the sequence, then Brand & Training approves.', 'path', TWO_STEP_GRAPH, true],
    ['Certificate template approval', 'Brand & Training Lead approves the design before certificates use it.', 'certificate_template', FALLBACK_GRAPH, true],
    ['Notification template approval', 'Brand & Training Lead approves wording before messages go to learners.', 'notification_template', FALLBACK_GRAPH, true],
    ['Gamification template approval', 'Brand & Training Lead approves the quiz look and feel.', 'gamification_template', FALLBACK_GRAPH, true],
    ['General two-step review', 'Peer review then final approval. Available for any item.', 'any', TWO_STEP_GRAPH, false],
  ];
  for (const [name, description, entity_type, graph, isDefault] of workflows) {
    const wf = await ok(sb.from('workflow_definitions').insert({ org_id: O, name, description, entity_type, graph, is_active: true, is_default: isDefault }).select('id').single(), 'workflow ' + name);
    await ok(sb.from('workflow_definition_versions').insert({ definition_id: wf.id, org_id: O, version_no: 1, graph }), 'wf version');
  }

  console.log('▶ Users');
  const people: { key: string; name: string; email: string; title: string; unit: string; roles: string[]; scope?: string }[] = [
    { key: 'vikram', name: 'Vikram Malhotra', email: 'vikram@elevatelms.com', title: 'National Head – Sales', unit: NAT, roles: ['senior_manager'] },
    { key: 'sunita', name: 'Sunita Rao', email: 'sunita@elevatelms.com', title: 'Regional Manager – North', unit: regions.north, roles: ['regional_manager'] },
    { key: 'anand', name: 'Anand Kapoor', email: 'anand@elevatelms.com', title: 'Dealer Principal', unit: dealers.del!, roles: ['unit_head'] },
    { key: 'rohit', name: 'Rohit Verma', email: 'rohit@elevatelms.com', title: 'Sales Manager', unit: teams.del_sales!, roles: ['team_leader'] },
    { key: 'karan', name: 'Karan Singh', email: 'karan@elevatelms.com', title: 'Service Manager', unit: teams.del_service!, roles: ['team_leader'] },
    { key: 'arjun', name: 'Arjun Mehta', email: 'arjun@elevatelms.com', title: 'Sales Consultant', unit: teams.del_sales!, roles: ['sales_consultant'] },
    { key: 'meera', name: 'Meera Iyer', email: 'meera@elevatelms.com', title: 'Service Advisor', unit: teams.del_service!, roles: ['service_advisor'] },
    { key: 'kavya', name: 'Kavya Nair', email: 'kavya@elevatelms.com', title: 'Client Experience Specialist', unit: teams.del_cx!, roles: ['client_experience'] },
    { key: 'priya', name: 'Priya Sharma', email: 'priya@elevatelms.com', title: 'Course Author', unit: NAT, roles: ['author'] },
    { key: 'neha_author', name: 'Neha Kulkarni', email: 'neha@elevatelms.com', title: 'Product Trainer', unit: NAT, roles: ['author'] },
    { key: 'anita', name: 'Anita Desai', email: 'anita@elevatelms.com', title: 'Brand & Training Lead', unit: NAT, roles: ['approver'] },
    { key: 'sanjay', name: 'Sanjay Gupta', email: 'sanjay@elevatelms.com', title: 'Platform Admin', unit: NAT, roles: ['admin'] },
  ];
  const first = ['Aarav', 'Ishaan', 'Diya', 'Ananya', 'Vivaan', 'Saanvi', 'Aditya', 'Riya', 'Kabir', 'Myra', 'Reyansh', 'Aditi', 'Arnav', 'Neha', 'Dhruv', 'Pooja', 'Yash', 'Tanvi', 'Rahul', 'Sneha', 'Varun', 'Kriti', 'Nikhil', 'Isha', 'Siddharth', 'Lavanya', 'Manav', 'Zoya', 'Harsh', 'Nisha'];
  const last = ['Sharma', 'Patel', 'Reddy', 'Menon', 'Joshi', 'Bose', 'Khan', 'Pillai', 'Chopra', 'Das', 'Kulkarni', 'Agarwal'];
  const dkeys = Object.keys(dealers);
  first.forEach((f, i) => {
    const d = dkeys[i % dkeys.length]!; const kind = ['sales', 'service', 'cx'][i % 3]!;
    people.push({ key: `u${i}`, name: `${f} ${pick(last)}`, email: `${f.toLowerCase()}${i}@elevatelms.com`, title: kind === 'sales' ? 'Sales Consultant' : kind === 'service' ? 'Service Advisor' : 'Client Experience Specialist',
      unit: teams[`${d}_${kind}`]!, roles: [kind === 'sales' ? 'sales_consultant' : kind === 'service' ? 'service_advisor' : 'client_experience'] });
  });
  // extra managers per dealership for realism
  for (const d of dkeys.filter((k) => k !== 'del')) people.push({ key: `gm_${d}`, name: `GM ${d.toUpperCase()}`, email: `gm.${d}@elevatelms.com`, title: 'General Manager', unit: dealers[d]!, roles: ['unit_head'] });

  const existing = new Map<string, string>();
  for (let page = 1; page < 10; page++) {
    const { data } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    data?.users.forEach((u) => existing.set(u.email!, u.id)); if (!data || data.users.length < 200) break;
  }
  const ids: Record<string, string> = {};
  for (const p of people) {
    if (existing.has(p.email)) await sb.auth.admin.deleteUser(existing.get(p.email)!);
    const { data, error } = await sb.auth.admin.createUser({ email: p.email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: p.name, org_slug: SLUG } });
    if (error) throw new Error(`user ${p.email}: ${error.message}`);
    ids[p.key] = data.user.id;
    const phone = `+9198${String(10000000 + people.indexOf(p) * 7919).slice(0, 8)}`;
    await ok(sb.from('profiles').update({ job_title: p.title, full_name: p.name, phone, whatsapp_opt_in: people.indexOf(p) % 3 !== 2 }).eq('id', data.user.id), 'profile');
    await ok(sb.from('unit_memberships').insert({ org_id: O, user_id: data.user.id, unit_id: p.unit, is_primary: true, valid_from: daysAgo(400).slice(0, 10) }), 'membership');
    for (const r of p.roles) await ok(sb.from('user_roles').insert({ org_id: O, user_id: data.user.id, role_id: roles[r] }), 'user role ' + r);
  }
  // Rohit and Sunita are also learners on their paths (roles are additive)
  await ok(sb.from('user_roles').insert({ org_id: O, user_id: ids.rohit, role_id: roles.sales_consultant }), 'extra role');

  console.log('▶ Reporting lines (multi-manager)');
  const line = (e: string, m: string, t = 'solid') => ({ org_id: O, employee_id: ids[e], manager_id: ids[m], relation_type: t, valid_from: daysAgo(300).slice(0, 10) });
  const lines = [line('sunita', 'vikram'), line('anand', 'sunita'), line('rohit', 'anand'), line('rohit', 'sunita', 'dotted'), line('karan', 'anand'),
    line('arjun', 'rohit'), line('kavya', 'rohit'), line('meera', 'karan'), line('priya', 'vikram'), line('anita', 'vikram'), line('neha_author', 'vikram')];
  people.filter((p) => p.key.startsWith('u')).forEach((p) => {
    if (p.unit === teams.del_sales || p.unit === teams.del_cx) lines.push(line(p.key, 'rohit'));
    else if (p.unit === teams.del_service) lines.push(line(p.key, 'karan'));
    else { const d = dkeys.find((k) => Object.entries(teams).some(([tk, tv]) => tk.startsWith(k + '_') && tv === p.unit))!; lines.push(line(p.key, `gm_${d}`)); }
  });
  for (const d of dkeys.filter((k) => k !== 'del')) lines.push(line(`gm_${d}`, d === 'chd' ? 'sunita' : 'vikram'));
  await ok(sb.from('reporting_lines').insert(lines), 'lines');

  console.log('▶ Content');
  const modIds: Record<string, string> = {};
  for (const m of MODULES) {
    const mod = await ok(sb.from('modules').insert({ org_id: O, title: m.title, description: m.intro, topic: m.topic, module_type: m.type ?? 'lesson', tags: m.tags,
      brand_tags: m.brand ?? [], target_role_keys: m.roles ?? [], duration_min: m.minutes, author_id: ids.priya, status: 'draft', pass_mark: 70, max_attempts: 3 }).select('id').single(), 'module ' + m.code);
    const v = await ok(sb.from('module_versions').insert({ org_id: O, module_id: mod.id, version_no: 1, content: buildContent(m), change_note: 'Initial version', created_by: ids.priya, is_locked: true }).select('id').single(), 'version');
    await ok(sb.from('modules').update({ draft_version_id: v.id, published_version_id: v.id, status: 'published' }).eq('id', mod.id), 'publish');
    modIds[m.code] = mod.id;
  }
  for (const f of FLAGSHIP) {
    const mod = await ok(sb.from('modules').insert({ org_id: O, title: f.title, description: f.description, topic: f.topic, module_type: 'lesson', tags: f.tags, brand_tags: f.brand ?? [], target_role_keys: f.roles ?? [],
      duration_min: f.minutes, author_id: ids.priya, status: 'draft', pass_mark: f.content.quiz.pass_mark ?? 75, max_attempts: 0, rec_pinned: true,
      gamification: { bonus_xp: f.bonusXp, completion_badge_id: badgeId[{ 'F-HND': 'handover_hero', 'F-EV': 'ev_expert', 'F-DPS': 'privacy_guardian', ...JLR_BADGE_FOR }[f.code]!] ?? null, leaderboard: true } }).select('id').single(), 'flagship ' + f.code);
    const v = await ok(sb.from('module_versions').insert({ org_id: O, module_id: mod.id, version_no: 1, content: f.content, change_note: 'Initial version', created_by: ids.priya, is_locked: true }).select('id').single(), 'flagship version');
    await ok(sb.from('modules').update({ draft_version_id: v.id, published_version_id: v.id, status: 'published' }).eq('id', mod.id), 'flagship publish');
    modIds[f.code] = mod.id;
  }
  const catIds: Record<string, string> = {};
  for (const c of CATALOGUES) {
    const cat = await ok(sb.from('catalogues').insert({ org_id: O, code: c.code, title: c.title, description: c.description, created_by: ids.priya, tags: [], status: 'published' }).select('id').single(), 'catalogue');
    catIds[c.code] = cat.id;
    const featured = FLAGSHIP.filter((f) => f.catalogue === c.code).map((f) => modIds[f.code]!);
    await ok(sb.from('catalogue_modules').insert([...featured, ...c.modules.map((code) => modIds[code]!)].map((m, i) => ({ catalogue_id: cat.id, module_id: m, position: i }))), 'cat modules');
  }
  const pathIds: Record<string, string> = {};
  for (const p of PATHS) {
    const lp = await ok(sb.from('learning_paths').insert({ org_id: O, code: p.code, title: p.title, description: p.description, created_by: ids.priya, status: 'published' }).select('id').single(), 'path');
    pathIds[p.code] = lp.id;
    await ok(sb.from('path_catalogues').insert(p.catalogues.map((c, i) => ({ path_id: lp.id, catalogue_id: catIds[c], position: i }))), 'path cats');
  }

  console.log('▶ Skills & certifications');
  const skills = await ok(sb.from('skills').insert([{ org_id: O, name: 'Product expertise' }, { org_id: O, name: 'Client conversations' }, { org_id: O, name: 'Compliance' }, { org_id: O, name: 'Leadership' }]).select('id,name'), 'skills');
  const sk = Object.fromEntries(skills.map((s: { id: string; name: string }) => [s.name, s.id]));
  const skillFor = (m: (typeof MODULES)[number]) => m.topic === 'Compliance' ? 'Compliance' : m.topic === 'Leadership' ? 'Leadership' : ['Client Experience', 'Sales', 'Service'].includes(m.topic) ? 'Client conversations' : 'Product expertise';
  await ok(sb.from('module_skills').insert(MODULES.map((m) => ({ module_id: modIds[m.code], skill_id: sk[skillFor(m)], level: 1, credits: Math.ceil(m.minutes / 5) }))), 'module skills');
  console.log('▶ Certificate and notification templates');
  const ctpl = await ok(sb.from('certificate_templates').insert([
    { org_id: O, name: 'Classic certificate', kind: 'designed', page_size: 'A4_landscape', config: { ...DEFAULT_DESIGN, signatory_name: 'Anita Desai', signatory_title: 'Brand & Training Lead', signatory2_name: 'Vikram Malhotra', signatory2_title: 'National Head – Sales' }, status: 'published', is_default: true, created_by: ids.sanjay },
    { org_id: O, name: 'Academy certificate (modern)', kind: 'designed', page_size: 'A4_landscape', config: { ...DEFAULT_DESIGN, heading: 'Certificate of Completion', font: 'sans', border_style: 'single', primary: '#27455C', accent: '#4F8FBF', signatory_name: 'Anita Desai', signatory_title: 'Brand & Training Lead' }, status: 'draft', is_default: false, created_by: ids.sanjay },
  ]).select('id,name'), 'certificate templates');
  const N = (kind: string, channel: string, name: string, subject: string, body: string, status: 'published' | 'draft', provider_template?: string) => ({ org_id: O, kind, channel, name, subject, body, status, provider_template: provider_template ?? null, created_by: ids.sanjay });
  await ok(sb.from('notification_templates').insert([
    N('mandatory_reminder', 'email', 'Mandatory reminder · email', 'Reminder: {{title}}', 'Hi {{first_name}},\n\n{{title}}.\n{{message}}\n\nComplete it here: {{link}}\n\nThank you,\n{{product_name}}', 'published'),
    N('mandatory_reminder', 'sms', 'Mandatory reminder · SMS', '', '{{product_name}}: {{title}}. Complete it at {{link}}', 'published'),
    N('mandatory_reminder', 'whatsapp', 'Mandatory reminder · WhatsApp', '', 'Hi {{first_name}}, a reminder from {{product_name}}: {{title}}. Open: {{link}}', 'published', 'learning_reminder'),
    N('assigned', 'email', 'New assignment · email', 'New learning for you: {{title}}', 'Hi {{first_name}},\n\n{{title}}\n{{message}}\n\nStart here: {{link}}', 'published'),
    N('certification', 'email', 'Certificate issued · email', 'Congratulations, {{first_name}}! {{title}}', 'Hi {{first_name}},\n\nWell done: {{title}}.\nDownload your certificate: {{link}}\n\n{{product_name}}', 'published'),
    N('team_overdue', 'email', 'Team overdue · email', '{{title}}', 'Hi {{first_name}},\n\n{{title}}. {{message}}\n\nSee your team: {{link}}', 'published'),
    N('quiz_result', 'push', 'Quiz result · push', '{{title}}', '{{message}}', 'draft'),
    N('challenge', 'whatsapp', 'Challenge · WhatsApp', '', '{{first_name}}, {{title}}! Accept here: {{link}}', 'draft', 'challenge_invite'),
  ]), 'notification templates');
  await ok(sb.from('certifications').insert([
    { org_id: O, name: 'Certified Compliance 2026', description: 'Annual mandatory compliance certification.', catalogue_id: catIds.C7, validity_months: 12, badge_color: '#2E7D4F' },
    { org_id: O, name: 'Product Genius', description: 'Complete the full Product Knowledge catalogue.', catalogue_id: catIds.C2, validity_months: 24, badge_color: '#27455C' },
    { org_id: O, name: 'Sales Consultant Essentials', description: 'Complete learning path LP-1.', path_id: pathIds['LP-1'], badge_color: '#C9A227', template_id: ctpl[0].id },
  ]), 'certs');

  console.log('▶ Default paths & enrolment rules');
  for (const p of PATHS) if (p.role) await ok(sb.from('roles').update({ default_path_id: pathIds[p.code] }).eq('id', roles[p.role]), 'default path');
  // re-apply rules now that default paths exist
  for (const id of Object.values(ids)) await ok(sb.rpc('apply_enrollment_rules', { p_user: id }), 'apply rules');
  await ok(sb.from('enrollment_rules').insert({ org_id: O, name: 'LP-6 Mandatory and Compliance for everyone', item_type: 'path', item_id: pathIds['LP-6'], criteria: {}, is_mandatory: true, due_in_days: 14, created_by: ids.sanjay }), 'rule');
  // also module-level mandatory items with staggered due dates, to show overdue/due-soon/escalation
  const mandatory = ['J-COC1', 'J-COC2', 'J-COC3', 'M-DPB', 'M-WSF', 'J-GNH', 'J-ABC', 'J-HRT'];
  const assignDue = [-6, -2, 3, 5, 7, 9, 14, 20];
  for (const [i, code] of mandatory.entries()) {
    await ok(sb.from('assignments').insert({ org_id: O, item_type: 'module', item_id: modIds[code], target_type: 'org', is_mandatory: true, due_at: daysAhead(assignDue[i]!), reason: 'Annual compliance', assigned_by: ids.sanjay }), 'assignment');
  }
  // manager assignment example
  await ok(sb.from('assignments').insert({ org_id: O, item_type: 'module', item_id: modIds['M-PWR'], target_type: 'user', target_id: ids.arjun, is_mandatory: false, due_at: daysAhead(10), reason: 'New electrified range launch', assigned_by: ids.rohit }), 'assignment 2');

  console.log('▶ Activity history');
  const learners = people.filter((p) => !['priya', 'anita', 'sanjay', 'neha_author'].includes(p.key));
  const { data: allQ } = await sb.from('module_versions').select('id,module_id,content').eq('org_id', O);
  const versionByModule = new Map((allQ ?? []).map((v: { id: string; module_id: string; content: { quiz: { questions: { id: string; topic?: string; correct: unknown }[] } } }) => [v.module_id, v]));
  for (const p of learners) {
    const uid = ids[p.key]!;
    const { data: enr } = await sb.from('enrollments').select('item_type,item_id').eq('user_id', uid);
    const pathModuleCodes = new Set<string>();
    for (const e of enr ?? []) if (e.item_type === 'path') {
      const lp = PATHS.find((x) => pathIds[x.code] === e.item_id); lp?.catalogues.forEach((c) => CATALOGUES.find((x) => x.code === c)!.modules.forEach((m) => pathModuleCodes.add(m)));
    }
    const pool = [...pathModuleCodes];
    const engagement = p.key === 'arjun' ? 0.55 : p.key === 'meera' ? 0.15 : p.key === 'kavya' ? 0.45 : rnd() * 0.8;
    const n = Math.floor(pool.length * engagement);
    for (let i = 0; i < n; i++) {
      const code = pool[i]!; const mid = modIds[code]!; const v = versionByModule.get(mid)!; const when = daysAgo(Math.floor(rnd() * 40) + 1);
      const qs = v.content.quiz.questions; const correctN = Math.max(Math.ceil(qs.length * (0.67 + rnd() * 0.33)), 1);
      const failed = rnd() < 0.12;
      const raw = (failed ? Math.floor(qs.length * 0.34) : Math.min(correctN, qs.length)) * 10; const max = qs.length * 10;
      const att = await ok(sb.from('module_attempts').insert({ org_id: O, user_id: uid, module_id: mid, version_id: v.id, attempt_no: 1, completion_status: 'completed',
        success_status: failed ? 'failed' : 'passed', score_raw: raw, score_min: 0, score_max: max, score_scaled: +(raw / max).toFixed(4), total_time_sec: 240 + Math.floor(rnd() * 600),
        started_at: when, updated_at: when, completed_at: when, quiz_started_at: when }).select('id').single(), 'attempt');
      await ok(sb.from('quiz_responses').insert(qs.map((q, qi) => ({ org_id: O, attempt_id: att.id, user_id: uid, module_id: mid, question_id: q.id, topic: q.topic, response: q.correct, is_correct: qi < raw / 10, created_at: when }))), 'responses');
      if (!failed) {
        await ok(sb.from('xp_ledger').insert({ org_id: O, user_id: uid, points: 150 + (raw === max ? 50 : 0), reason: 'Completed module', ref_type: 'module', ref_id: mid, created_at: when }), 'xp');
      }
    }
    const { data: tot } = await sb.from('xp_ledger').select('points').eq('user_id', uid);
    const xp = (tot ?? []).reduce((a: number, r: { points: number }) => a + r.points, 0);
    const { data: lvl } = await sb.rpc('level_for_xp', { p_org: O, p_xp: xp });
    const streak = p.key === 'arjun' ? 6 : Math.floor(rnd() * 9);
    await ok(sb.from('profiles').update({ xp, level: lvl ?? 1, streak_days: streak, best_streak: streak + Math.floor(rnd() * 5), last_active_on: daysAgo(p.key === 'arjun' ? 1 : 0).slice(0, 10) }).eq('id', uid), 'xp profile');
    await sb.rpc('refresh_completions', { p_user: uid });
    await sb.rpc('evaluate_badges', { p_user: uid });
  }

  // certificates already earned before go-live (historic records)
  const certRows = await ok(sb.from('certifications').select('id,name,validity_months').eq('org_id', O), 'cert list');
  const certBy = (n: string) => certRows.find((c: { name: string }) => c.name === n)!;
  for (const [who, cert, ago] of [['arjun', 'Certified Compliance 2026', 20], ['kavya', 'Certified Compliance 2026', 35], ['u0', 'Sales Consultant Essentials', 12], ['u3', 'Product Genius', 50]] as const) {
    const c = certBy(cert);
    await ok(sb.from('user_certifications').insert({ org_id: O, user_id: ids[who], certification_id: c.id, issued_at: daysAgo(ago), expires_at: c.validity_months ? daysAhead(c.validity_months * 30 - ago) : null }), 'user cert');
  }

  console.log('▶ Competitions, challenges, community');
  await ok(sb.from('competitions').insert({ org_id: O, name: 'North Region Defender Knowledge Cup', description: 'Dealership vs dealership on Defender and powertrains. Scores are averaged per participant so every size of dealership can win.',
    kind: 'unit', scope_unit_id: regions.north, unit_depth: 2, source_module_ids: [modIds['M-DEF'], modIds['M-DFM'], modIds['M-PWR']], question_count: 8, time_limit_sec: 180,
    starts_at: daysAgo(1), ends_at: daysAhead(6), status: 'live', recognition: 'Winning dealership earns the Regional Cup and a feature in the national newsletter (subject to JLR approval).', created_by: ids.sunita }), 'competition');
  await ok(sb.from('competitions').insert({ org_id: O, name: 'Weekly National Quiz', description: 'Open to everyone. 10 quick questions across the range.', kind: 'open', question_count: 10, time_limit_sec: 150,
    starts_at: daysAhead(2), ends_at: daysAhead(9), status: 'scheduled', recognition: 'Weekly champion badge.', created_by: ids.sanjay }), 'competition 2');
  const ch = await ok(sb.from('challenges').insert({ org_id: O, challenger_id: ids.u0, opponent_id: ids.arjun, module_id: modIds['M-RRS'], topic_label: 'Range Rover and Range Rover Sport', question_count: 3, status: 'pending' }).select('id').single(), 'challenge');
  const { data: chq } = await sb.rpc('draw_questions', { p_org: O, p_module_ids: [modIds['M-RRS']], p_catalogue: null, p_n: 5 });
  await ok(sb.from('challenge_keys').insert({ challenge_id: ch.id, questions: chq }), 'challenge keys');
  await ok(sb.from('challenges').update({ question_count: (chq as unknown[]).length, challenger_score: 340, challenger_time_ms: 41000, challenger_done_at: daysAgo(0) }).eq('id', ch.id), 'challenge played');
  await sb.rpc('notify', { p_user: ids.arjun, p_kind: 'challenge', p_title: `${people.find((x) => x.key === 'u0')!.name} challenged you!`, p_body: 'Range Rover and Range Rover Sport · 5 questions', p_link: `/compete/challenge/${ch.id}`, p_channels: ['in_app'], p_mandatory: false });

  const c1 = await ok(sb.from('comments').insert({ org_id: O, module_id: modIds['M-OBJ'], author_id: ids.kavya, body: 'Tip: when a client compares prices, I ask "what matters most to you in that comparison?" It usually opens up a conversation about value rather than price.' }).select('id').single(), 'comment');
  await ok(sb.from('comments').insert({ org_id: O, module_id: modIds['M-OBJ'], parent_id: c1.id, author_id: ids.arjun, body: 'Tried this today with a Defender client. Worked really well, thank you!' }), 'reply');
  await ok(sb.from('comments').insert({ org_id: O, module_id: modIds['M-PWR'], author_id: ids.meera, body: 'Question: how do we explain regenerative braking simply to a first-time hybrid owner?' }), 'comment 2');

  console.log('▶ Announcements, job aids, sessions');
  await ok(sb.from('announcements').insert([
    { org_id: O, title: 'Compliance season is open', body: 'Mandatory and Compliance modules are due over the next three weeks. Complete them early to earn the Always On Time badge.', link: `/learn/paths/${pathIds["LP-6"]}`, audience: {}, created_by: ids.sanjay },
    { org_id: O, title: 'Defender Knowledge Cup is live in the North', body: 'Represent your dealership. Every participant counts and scores are normalised by team size.', link: '/compete', audience: { unit_ids: [regions.north] }, created_by: ids.sunita },
  ]), 'announcements');
  await ok(sb.from('job_aids').insert([
    { org_id: O, title: 'Powertrain quick-reference card', description: 'One-page MHEV / PHEV / BEV comparison for the showroom floor.', url: 'https://example.com/powertrains.pdf', tags: ['electrification'], module_ids: [modIds['M-PWR']], created_by: ids.priya },
    { org_id: O, title: 'Handover checklist', description: 'The 12-point handover checklist.', url: 'https://example.com/handover.pdf', tags: ['client experience'], module_ids: [modIds['M-HND']], created_by: ids.priya },
  ]), 'job aids');
  const sess = await ok(sb.from('live_sessions').insert([
    { org_id: O, module_id: modIds['M-PWR'], title: 'Electrified range: live Q&A with the product team', description: 'Bring your client questions.', starts_at: daysAhead(4), ends_at: new Date(Date.now() + 4 * 86400000 + 3600000).toISOString(), delivery_mode: 'VIRTUAL', capacity: 50, instructor_id: ids.priya, created_by: ids.priya },
    { org_id: O, module_id: modIds['M-HND'], title: 'Handover masterclass – Gurugram', description: 'In-person session at the Delhi – Gurugram showroom.', starts_at: daysAhead(8), ends_at: new Date(Date.now() + 8 * 86400000 + 7200000).toISOString(), delivery_mode: 'CLASSROOM', location: 'Delhi – Gurugram showroom', capacity: 12, instructor_id: ids.anita, created_by: ids.anita },
  ]).select('id,delivery_mode'), 'sessions');
  // virtual sessions keep their meeting link in live_session_links (released only to registered attendees inside the join window)
  await ok(sb.from('live_session_links').insert((sess as { id: string; delivery_mode: string }[]).filter((x) => x.delivery_mode === 'VIRTUAL').map((x) => ({ session_id: x.id, org_id: O, meeting_url: 'https://teams.microsoft.com/' }))), 'session links');

  console.log('▶ Draft content in the approval workflow');
  const draft = await ok(sb.from('modules').insert({ org_id: O, title: 'Range Rover Electric: Client FAQs', description: 'Answers to the questions clients ask most about going electric.', topic: 'Electrification', tags: ['electrification', 'product'], brand_tags: ['Range Rover'], duration_min: 8, author_id: ids.priya, status: 'draft', source: 'ai', module_type: 'ai_generated' }).select('id').single(), 'draft');
  const dv = await ok(sb.from('module_versions').insert({ org_id: O, module_id: draft.id, version_no: 1, created_by: ids.priya, content: buildContent({ ...MODULES.find((m) => m.code === 'M-ELR')!, title: 'Range Rover Electric: Client FAQs' }) }).select('id').single(), 'draft v');
  await ok(sb.from('modules').update({ draft_version_id: dv.id }).eq('id', draft.id), 'draft link');
  const dc = await ok(sb.from('catalogues').insert({ org_id: O, code: 'C10', title: 'New Model Launch 2027', description: 'Launch readiness for the 2027 model year: product, competitors and client conversations.', created_by: ids.priya, status: 'draft' }).select('id').single(), 'draft catalogue');
  await ok(sb.from('catalogue_modules').insert([modIds['M-NMH'], modIds['F-EV'], draft.id].map((m, i) => ({ catalogue_id: dc.id, module_id: m, position: i }))), 'draft catalogue modules');

  await sb.rpc('run_reminders', {});
  console.log(`\n✔ Seeded ${people.length} users, ${MODULES.length + FLAGSHIP.length} courses (${FLAGSHIP.length} long interactive), ${CATALOGUES.length} catalogues, ${PATHS.length} paths.\n  Sign in with any sample account, password ${PASSWORD}`);
}

main().catch((e) => { console.error('✖', e.message); process.exit(1); });
