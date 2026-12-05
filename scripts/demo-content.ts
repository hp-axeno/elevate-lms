/* Demo content kit for the JLR India tenant. Adds courses, quizzes, badges, catalogues, paths, workflows, certificates, competitions, sessions,
   announcements and the animated quick overview WITHOUT touching users, and (optionally) clearly-labelled sample activity.

   npm run db:demo -- plan        show what is missing; changes nothing (default)
   npm run db:demo -- add         add what is missing (safe to re-run; also moves old sessions/competitions to the future)
   npm run db:demo -- activity    add sample activity for the @elevatelms.com demo accounts (only if there is none yet)
   npm run db:demo -- reset       remove ALL activity of the demo accounts (rehearsal clean-up) and refresh dates

   Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and, for anything except plan, CONFIRM_HOST=<the Supabase host>. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { buildContent, CATALOGUES, MODULES, PATHS } from './seed-content';
import { JLR_BADGES, JLR_BADGE_FOR } from './seed-jlr';
import { FLAGSHIP } from './seed-flagship';
import { DPS_EXPLAINER } from './explainer-dps';
import { JLR_EXPLAINERS } from './jlr/explainers';
import { DEFAULT_WORKFLOW_GRAPH, FALLBACK_GRAPH, TWO_STEP_GRAPH } from '../src/lib/workflow/defaults';
import { DEFAULT_DESIGN } from '../src/lib/certificates/render';
import { DEFAULT_QUIZ_TEMPLATE, DEFAULT_CELEBRATION_TEMPLATE } from '../src/lib/gamification/templates';
import { totalSeconds, type ExplainerDef } from '../src/lib/explainer/types';

export type Cmd = 'plan' | 'add' | 'activity' | 'reset';
export type Report = { added: string[]; existing: number; notes: string[] };
const DEMO_DOMAIN = '@elevatelms.com';
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
const daysAhead = (d: number) => new Date(Date.now() + d * 86400000).toISOString();

export async function runDemo(sb: SupabaseClient, cmd: Cmd, opts: { slug?: string; log?: (m: string) => void; force?: boolean } = {}): Promise<Report> {
  const log = opts.log ?? (() => undefined); const SLUG = opts.slug ?? 'jlr-india'; const DRY = cmd === 'plan';
  const rep: Report = { added: [], existing: 0, notes: [] }; let dryN = 0;
  const isDry = (id: string | undefined) => !id || id.startsWith('dry:');
  const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };

  const { data: org, error: oe } = await sb.from('organizations').select('id').eq('slug', SLUG).maybeSingle(); fail('organisation', oe);
  if (!org) throw new Error(`Organisation "${SLUG}" was not found. Create the admin account first (npm run db:admin).`);
  const O = org.id as string;
  const { data: profs } = await sb.from('profiles').select('id,email').eq('org_id', O);
  const byEmail = new Map<string, string>((profs ?? []).map((p: { id: string; email: string }) => [p.email.toLowerCase(), p.id]));
  const demoIds = (profs ?? []).filter((p: { email: string }) => p.email.toLowerCase().endsWith(DEMO_DOMAIN)).map((p: { id: string }) => p.id);
  const U = (k: string) => byEmail.get(`${k}${DEMO_DOMAIN}`);
  const { data: adminRows } = await sb.from('user_roles').select('user_id,roles!inner(key)').eq('org_id', O).eq('roles.key', 'admin').limit(1);
  const admin = (adminRows as { user_id: string }[] | null)?.[0]?.user_id ?? U('sanjay') ?? [...byEmail.values()][0]!;
  const author = U('priya') ?? admin, approver = U('anita') ?? admin, regional = U('sunita') ?? admin, rohit = U('rohit') ?? admin;

  /** ensure one row by natural key; returns its id */
  async function ens(table: string, match: Record<string, unknown>, row: Record<string, unknown>, label: string): Promise<string> {
    const { data, error } = await sb.from(table).select('id').match({ org_id: O, ...match }).limit(1); fail(`${table} lookup`, error);
    const id = (data as { id: string }[] | null)?.[0]?.id; if (id) { rep.existing++; return id; }
    rep.added.push(`${table}: ${label}`); log(`  + ${table}: ${label}`); if (DRY) return `dry:${++dryN}`;
    const ins = await sb.from(table).insert({ org_id: O, ...row }).select('id').single(); fail(`${table}: ${label}`, ins.error); return (ins.data as { id: string }).id;
  }
  /** insert link rows only when the parent has none yet (so a half-finished earlier run is completed, never duplicated) */
  async function links(table: string, parentCol: string, parentId: string, rows: Record<string, unknown>[], label: string) {
    if (isDry(parentId)) { rep.added.push(`${table}: ${label} (${rows.length})`); return; }
    const { count, error } = await sb.from(table).select('*', { count: 'exact', head: true }).eq(parentCol, parentId); fail(`${table} lookup`, error);
    if ((count ?? 0) > 0 || !rows.length) { rep.existing++; return; }
    rep.added.push(`${table}: ${label} (${rows.length})`); log(`  + ${table}: ${label}`); if (!DRY) fail(`${table}: ${label}`, (await sb.from(table).insert(rows)).error);
  }

  if (cmd === 'reset') return reset();
  if (cmd === 'activity') return activity();

  // ---------------------------------------------------------------- content
  log('▶ Badges, gamification, policies');
  const badgeDefs = [
    ['first_steps', 'First Steps', 'Completed your first module', 'footprints', '#27455C', { type: 'modules_completed', threshold: 1 }, 20],
    ['knowledge_builder', 'Knowledge Builder', 'Completed 5 modules', 'book-open', '#2A7F52', { type: 'modules_completed', threshold: 5 }, 50],
    ['scholar', 'Scholar', 'Completed 15 modules', 'graduation-cap', '#6B4FA0', { type: 'modules_completed', threshold: 15 }, 150],
    ['perfectionist', 'Perfectionist', 'Scored 100% on a quiz', 'target', '#D9A520', { type: 'perfect_scores', threshold: 1 }, 30],
    ['on_fire', 'On Fire', 'A 7-day learning streak', 'flame', '#D9480F', { type: 'streak_days', threshold: 7 }, 70],
    ['duelist', 'Duelist', 'Won your first challenge', 'swords', '#B8362B', { type: 'challenges_won', threshold: 1 }, 25],
    ['always_on_time', 'Always On Time', 'Finished 3 mandatory items before the due date', 'clock', '#2A7F52', { type: 'mandatory_on_time', threshold: 3 }, 40],
    ['top_contributor', 'Top Contributor', '5 of your answers were marked helpful', 'message-circle-heart', '#4F8FBF', { type: 'helpful_replies', threshold: 5 }, 60],
    ['catalogue_finisher', 'Catalogue Finisher', 'Completed a full catalogue', 'library', '#B0763C', { type: 'catalogues_completed', threshold: 1 }, 80],
    ['champion', 'Champion', 'Won a competition', 'crown', '#D9A520', { type: 'competitions_won', threshold: 1 }, 100],
    ['handover_hero', 'Handover Hero', 'Completed The Art of the Luxury Handover', 'star', '#D9A520', { type: 'course' }, 40],
    ['ev_expert', 'EV Expert', 'Completed Electrified Powertrains Explained', 'zap', '#2A7F52', { type: 'course' }, 40],
    ['privacy_guardian', 'Privacy Guardian', 'Completed Data Privacy and Information Security', 'target', '#27455C', { type: 'course' }, 30],
    ['explainer_watcher', 'Overview Watcher', 'Watched a course quick overview', 'sparkles', '#4F8FBF', { type: 'course' }, 0],
  ] as const;
  const badgeId: Record<string, string> = {};
  for (const [k, n, d, i, c, cr, xp] of [...badgeDefs, ...JLR_BADGES]) badgeId[k] = await ens('badges', { key: k }, { key: k, name: n, description: d, icon: i, color: c, criteria: cr, xp_reward: xp }, n);
  // One-time rename-in-place for databases that already hold the old names (safe to repeat; skipped for 'plan').
  if (!DRY) {
    fail('rename badge', (await sb.from('badges').update({ name: 'Overview Watcher', description: 'Watched a course quick overview' }).eq('org_id', O).eq('key', 'explainer_watcher')).error);
    fail('rename job aid', (await sb.from('job_aids').update({ title: 'Powertrain quick-reference card' }).eq('org_id', O).eq('title', 'Powertrain explainer card')).error);
  }
  if (!DRY) await sb.from('gamification_settings').upsert({ org_id: O }, { onConflict: 'org_id', ignoreDuplicates: true });
  await ens('gamification_templates', { name: 'JLR Night Drive' }, { name: 'JLR Night Drive', kind: 'quiz_player', config: DEFAULT_QUIZ_TEMPLATE, is_default: true }, 'JLR Night Drive');
  await ens('gamification_templates', { name: 'Podium Celebration' }, { name: 'Podium Celebration', kind: 'celebration', config: DEFAULT_CELEBRATION_TEMPLATE, is_default: true }, 'Podium Celebration');
  await ens('reminder_policies', { name: 'Standard mandatory escalation (BRD §7.1)' }, { name: 'Standard mandatory escalation (BRD §7.1)', is_default: true }, 'Standard mandatory escalation');
  const skillId: Record<string, string> = {};
  for (const n of ['Product expertise', 'Client conversations', 'Compliance', 'Leadership']) skillId[n] = await ens('skills', { name: n }, { name: n }, n);

  log('▶ Approval workflows');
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
    const before = rep.added.length; const id = await ens('workflow_definitions', { name }, { name, description, entity_type, graph, is_active: true, is_default: isDefault }, name);
    if (rep.added.length > before && !DRY) fail('workflow version', (await sb.from('workflow_definition_versions').insert({ definition_id: id, org_id: O, version_no: 1, graph, created_by: admin })).error);
  }

  log('▶ Courses and quizzes');
  const modId: Record<string, string> = {};
  async function course(code: string, row: Record<string, unknown>, content: unknown) {
    const id = await ens('modules', { title: row.title as string }, { ...row, author_id: author, status: 'draft' }, row.title as string); modId[code] = id; if (isDry(id)) return;
    const { data: cur } = await sb.from('modules').select('published_version_id').eq('id', id).maybeSingle();
    if ((cur as { published_version_id: string | null } | null)?.published_version_id) return;
    const v = await sb.from('module_versions').insert({ org_id: O, module_id: id, version_no: 1, content, change_note: 'Initial version', created_by: author, is_locked: true }).select('id').single(); fail('module version', v.error);
    fail('publish', (await sb.from('modules').update({ draft_version_id: (v.data as { id: string }).id, published_version_id: (v.data as { id: string }).id, status: 'published' }).eq('id', id)).error);
    log(`  + published: ${row.title}`);
  }
  for (const m of MODULES) await course(m.code, { title: m.title, description: m.intro, topic: m.topic, module_type: m.type ?? 'lesson', tags: m.tags, brand_tags: m.brand ?? [], target_role_keys: m.roles ?? [], duration_min: m.minutes, pass_mark: 70, max_attempts: 3 }, buildContent(m));
  for (const f of FLAGSHIP) await course(f.code, { title: f.title, description: f.description, topic: f.topic, module_type: 'lesson', tags: f.tags, brand_tags: f.brand ?? [], target_role_keys: f.roles ?? [],
    duration_min: f.minutes, pass_mark: f.content.quiz.pass_mark ?? 75, max_attempts: 0, rec_pinned: true,
    gamification: { bonus_xp: f.bonusXp, completion_badge_id: badgeId[{ 'F-HND': 'handover_hero', 'F-EV': 'ev_expert', 'F-DPS': 'privacy_guardian', ...JLR_BADGE_FOR }[f.code] ?? ''] ?? null, leaderboard: true } }, f.content);
  const skillFor = (m: (typeof MODULES)[number]) => (m.topic === 'Compliance' ? 'Compliance' : m.topic === 'Leadership' ? 'Leadership' : ['Client Experience', 'Sales', 'Service'].includes(m.topic) ? 'Client conversations' : 'Product expertise');
  for (const m of MODULES) await links('module_skills', 'module_id', modId[m.code]!, [{ module_id: modId[m.code], skill_id: skillId[skillFor(m)], level: 1, credits: Math.ceil(m.minutes / 5) }], `${m.code} skill`);

  log('▶ Catalogues and learning paths');
  const catId: Record<string, string> = {}, pathId: Record<string, string> = {};
  for (const c of CATALOGUES) {
    catId[c.code] = await ens('catalogues', { code: c.code }, { code: c.code, title: c.title, description: c.description, created_by: author, tags: [], status: 'published' }, c.title);
    const featured = FLAGSHIP.filter((f) => f.catalogue === c.code).map((f) => modId[f.code]!);
    await links('catalogue_modules', 'catalogue_id', catId[c.code]!, [...featured, ...c.modules.map((m) => modId[m]!)].map((m, i) => ({ catalogue_id: catId[c.code], module_id: m, position: i })), `${c.code} modules`);
  }
  for (const p of PATHS) {
    pathId[p.code] = await ens('learning_paths', { code: p.code }, { code: p.code, title: p.title, description: p.description, created_by: author, status: 'published' }, p.title);
    await links('path_catalogues', 'path_id', pathId[p.code]!, p.catalogues.map((c, i) => ({ path_id: pathId[p.code], catalogue_id: catId[c], position: i })), `${p.code} catalogues`);
  }

  log('▶ Certificates and templates');
  const tpl = await ens('certificate_templates', { name: 'Classic certificate' }, { name: 'Classic certificate', kind: 'designed', page_size: 'A4_landscape', config: { ...DEFAULT_DESIGN, signatory_name: 'Anita Desai', signatory_title: 'Brand & Training Lead', signatory2_name: 'Vikram Malhotra', signatory2_title: 'National Head – Sales' }, status: 'published', is_default: true, created_by: admin }, 'Classic certificate');
  await ens('certificate_templates', { name: 'Academy certificate (modern)' }, { name: 'Academy certificate (modern)', kind: 'designed', page_size: 'A4_landscape', config: { ...DEFAULT_DESIGN, heading: 'Certificate of Completion', font: 'sans', border_style: 'single', primary: '#27455C', accent: '#4F8FBF', signatory_name: 'Anita Desai', signatory_title: 'Brand & Training Lead' }, status: 'draft', is_default: false, created_by: admin }, 'Academy certificate');
  const NT = (kind: string, channel: string, name: string, subject: string, body: string, status: 'published' | 'draft', pt?: string) => ens('notification_templates', { name }, { kind, channel, name, subject, body, status, provider_template: pt ?? null, created_by: admin }, name);
  await NT('mandatory_reminder', 'email', 'Mandatory reminder · email', 'Reminder: {{title}}', 'Hi {{first_name}},\n\n{{title}}.\n{{message}}\n\nComplete it here: {{link}}\n\nThank you,\n{{product_name}}', 'published');
  await NT('mandatory_reminder', 'sms', 'Mandatory reminder · SMS', '', '{{product_name}}: {{title}}. Complete it at {{link}}', 'published');
  await NT('mandatory_reminder', 'whatsapp', 'Mandatory reminder · WhatsApp', '', 'Hi {{first_name}}, a reminder from {{product_name}}: {{title}}. Open: {{link}}', 'published', 'learning_reminder');
  await NT('assigned', 'email', 'New assignment · email', 'New learning for you: {{title}}', 'Hi {{first_name}},\n\n{{title}}\n{{message}}\n\nStart here: {{link}}', 'published');
  await NT('certification', 'email', 'Certificate issued · email', 'Congratulations, {{first_name}}! {{title}}', 'Hi {{first_name}},\n\nWell done: {{title}}.\nDownload your certificate: {{link}}\n\n{{product_name}}', 'published');
  await NT('team_overdue', 'email', 'Team overdue · email', '{{title}}', 'Hi {{first_name}},\n\n{{title}}. {{message}}\n\nSee your team: {{link}}', 'published');
  await NT('quiz_result', 'push', 'Quiz result · push', '{{title}}', '{{message}}', 'draft');
  await NT('challenge', 'whatsapp', 'Challenge · WhatsApp', '', '{{first_name}}, {{title}}! Accept here: {{link}}', 'draft', 'challenge_invite');
  await ens('certifications', { name: 'Certified Compliance 2026' }, { name: 'Certified Compliance 2026', description: 'Annual mandatory compliance certification.', catalogue_id: isDry(catId.C7) ? null : catId.C7, validity_months: 12, badge_color: '#2A7F52' }, 'Certified Compliance 2026');
  await ens('certifications', { name: 'Product Genius' }, { name: 'Product Genius', description: 'Complete the full Product Knowledge catalogue.', catalogue_id: isDry(catId.C2) ? null : catId.C2, validity_months: 24, badge_color: '#27455C' }, 'Product Genius');
  await ens('certifications', { name: 'Sales Consultant Essentials' }, { name: 'Sales Consultant Essentials', description: 'Complete learning path LP-1.', path_id: isDry(pathId['LP-1']) ? null : pathId['LP-1'], badge_color: '#D9A520', template_id: isDry(tpl) ? null : tpl }, 'Sales Consultant Essentials');

  log('▶ Enrolment, assignments and the quick overview');
  if (!DRY) {
    for (const p of PATHS) if (p.role && pathId[p.code] && !isDry(pathId[p.code])) await sb.from('roles').update({ default_path_id: pathId[p.code] }).eq('org_id', O).eq('key', p.role).is('default_path_id', null);
  }
  await ens('enrollment_rules', { name: 'LP-6 Mandatory and Compliance for everyone' }, { name: 'LP-6 Mandatory and Compliance for everyone', item_type: 'path', item_id: isDry(pathId['LP-6']) ? null : pathId['LP-6'], criteria: {}, is_mandatory: true, due_in_days: 14, created_by: admin }, 'LP-6 rule');
  const mandatory = ['J-COC1', 'J-COC2', 'J-COC3', 'M-DPB', 'M-WSF', 'J-GNH', 'J-ABC', 'J-HRT']; const due = [-6, -2, 3, 5, 7, 9, 14, 20];
  for (const [i, code] of mandatory.entries()) await ens('assignments', { item_id: isDry(modId[code]) ? '00000000-0000-0000-0000-000000000000' : modId[code]!, reason: 'Annual compliance' }, { item_type: 'module', item_id: modId[code], target_type: 'org', is_mandatory: true, due_at: daysAhead(due[i]!), reason: 'Annual compliance', assigned_by: admin }, `mandatory ${code}`);
  if (U('arjun')) await ens('assignments', { reason: 'New electrified range launch' }, { item_type: 'module', item_id: modId['M-PWR'], target_type: 'user', target_id: U('arjun'), is_mandatory: false, due_at: daysAhead(10), reason: 'New electrified range launch', assigned_by: rohit }, 'Arjun: electrified range');
  // The animated quick overview ("Watch first") for each course that has one: Data Privacy, and the JLR documents' courses.
  async function overview(code: string, def: ExplainerDef, courseTitle: string) {
    const id = modId[code];
    if (id && !isDry(id)) {
      const { data: e, error } = await sb.from('module_explainers').select('module_id').eq('module_id', id).maybeSingle(); fail('explainer lookup', error);
      if (!e) { rep.added.push(`module_explainers: ${def.title}`); log(`  + overview for ${courseTitle}`); if (!DRY) fail('explainer', (await sb.from('module_explainers').insert({ module_id: id, org_id: O, definition: def, seconds: totalSeconds(def), reward_xp: 25, badge_key: 'explainer_watcher', enabled: true })).error); } else rep.existing++;
    } else if (DRY) rep.added.push(`module_explainers: ${def.title}`);
  }
  await overview('F-DPS', DPS_EXPLAINER, FLAGSHIP.find((f) => f.code === 'F-DPS')!.title);
  for (const [code, def] of Object.entries(JLR_EXPLAINERS)) await overview(code, def, FLAGSHIP.find((f) => f.code === code)!.title);

  log('▶ Competitions, sessions, announcements, job aids, drafts');
  const unitId = async (code: string) => ((await sb.from('org_units').select('id').eq('org_id', O).eq('code', code).maybeSingle()).data as { id: string } | null)?.id;
  const north = await unitId('IN-N'); if (!north) rep.notes.push('Unit IN-N (North Region) is missing: run elevate-units-and-roles.sql first. The regional competition was skipped.');
  const refresh = async (table: string, id: string, patch: Record<string, unknown>, endCol: string) => {      // keep the demo in the future whenever it is re-run
    if (isDry(id) || DRY) return; const { data } = await sb.from(table).select(endCol).eq('id', id).maybeSingle();
    if (data && new Date((data as unknown as Record<string, string>)[endCol]!) < new Date()) { await sb.from(table).update(patch).eq('id', id); rep.notes.push(`${table}: dates moved to the future`); }
  };
  if (north) {
    const cid = await ens('competitions', { name: 'North Region Defender Knowledge Cup' }, { name: 'North Region Defender Knowledge Cup', description: 'Dealership vs dealership on Defender and powertrains. Scores are averaged per participant so every size of dealership can win.', kind: 'unit', scope_unit_id: north, unit_depth: 2, source_module_ids: [modId['M-DEF'], modId['M-DFM'], modId['M-PWR']], question_count: 8, time_limit_sec: 180, starts_at: daysAgo(1), ends_at: daysAhead(6), status: 'live', recognition: 'Winning dealership earns the Regional Cup and a feature in the national newsletter (subject to JLR approval).', created_by: regional }, 'North Region Defender Knowledge Cup');
    await refresh('competitions', cid, { starts_at: daysAgo(1), ends_at: daysAhead(6), status: 'live' }, 'ends_at');
  }
  const c2 = await ens('competitions', { name: 'Weekly National Quiz' }, { name: 'Weekly National Quiz', description: 'Open to everyone. 10 quick questions across the range.', kind: 'open', question_count: 10, time_limit_sec: 150, starts_at: daysAhead(2), ends_at: daysAhead(9), status: 'scheduled', recognition: 'Weekly champion badge.', created_by: admin }, 'Weekly National Quiz');
  await refresh('competitions', c2, { starts_at: daysAhead(2), ends_at: daysAhead(9), status: 'scheduled' }, 'ends_at');
  await ens('announcements', { title: 'Compliance season is open' }, { title: 'Compliance season is open', body: 'Mandatory and Compliance modules are due over the next three weeks. Complete them early to earn the Always On Time badge.', link: isDry(pathId['LP-6']) ? '/learn' : `/learn/paths/${pathId['LP-6']}`, audience: {}, created_by: admin }, 'Compliance season is open');
  if (north) await ens('announcements', { title: 'Defender Knowledge Cup is live in the North' }, { title: 'Defender Knowledge Cup is live in the North', body: 'Represent your dealership. Every participant counts and scores are normalised by team size.', link: '/compete', audience: { unit_ids: [north] }, created_by: regional }, 'Defender Knowledge Cup');
  await ens('announcements', { title: 'Demo environment' }, { title: 'Demo environment', body: 'This is a demonstration site. The activity, scores and leaderboards you see are sample data created for the demo.', link: null, audience: {}, created_by: admin }, 'Demo environment notice');
  await ens('job_aids', { title: 'Powertrain quick-reference card' }, { title: 'Powertrain quick-reference card', description: 'One-page MHEV / PHEV / BEV comparison for the showroom floor.', url: 'https://example.com/powertrains.pdf', tags: ['electrification'], module_ids: [modId['M-PWR']], created_by: author }, 'Powertrain explainer card');
  await ens('job_aids', { title: 'Handover checklist' }, { title: 'Handover checklist', description: 'The 12-point handover checklist.', url: 'https://example.com/handover.pdf', tags: ['client experience'], module_ids: [modId['M-HND']], created_by: author }, 'Handover checklist');
  const sess: [string, Record<string, unknown>, boolean][] = [
    ['Electrified range: live Q&A with the product team', { module_id: modId['M-PWR'], description: 'Bring your client questions.', starts_at: daysAhead(4), ends_at: new Date(Date.now() + 4 * 86400000 + 3600000).toISOString(), delivery_mode: 'VIRTUAL', capacity: 50, instructor_id: author, created_by: author }, true],
    ['Handover masterclass – Gurugram', { module_id: modId['M-HND'], description: 'In-person session at the Delhi – Gurugram showroom.', starts_at: daysAhead(8), ends_at: new Date(Date.now() + 8 * 86400000 + 7200000).toISOString(), delivery_mode: 'CLASSROOM', location: 'Delhi – Gurugram showroom', capacity: 12, instructor_id: approver, created_by: approver }, false],
  ];
  for (const [title, row, virtual] of sess) {
    const sid = await ens('live_sessions', { title }, { title, ...row }, title);
    if (virtual && !isDry(sid)) { const { data: l } = await sb.from('live_session_links').select('session_id').eq('session_id', sid).maybeSingle(); if (!l && !DRY) await sb.from('live_session_links').insert({ session_id: sid, org_id: O, meeting_url: 'https://teams.microsoft.com/' }); }
    await refresh('live_sessions', sid, { starts_at: row.starts_at, ends_at: row.ends_at, status: 'scheduled' }, 'ends_at');
  }
  const draftTitle = 'Range Rover Electric: Client FAQs'; const before = rep.added.length;
  const dr = await ens('modules', { title: draftTitle }, { title: draftTitle, description: 'Answers to the questions clients ask most about going electric.', topic: 'Electrification', tags: ['electrification', 'product'], brand_tags: ['Range Rover'], duration_min: 8, author_id: author, status: 'draft', source: 'ai', module_type: 'ai_generated' }, draftTitle);
  if (rep.added.length > before && !DRY) { const base = MODULES.find((m) => m.code === 'M-ELR')!; const v = await sb.from('module_versions').insert({ org_id: O, module_id: dr, version_no: 1, created_by: author, content: buildContent({ ...base, title: draftTitle }) }).select('id').single(); fail('draft version', v.error); await sb.from('modules').update({ draft_version_id: (v.data as { id: string }).id }).eq('id', dr); }
  const dc = await ens('catalogues', { code: 'C10' }, { code: 'C10', title: 'New Model Launch 2027', description: 'Launch readiness for the 2027 model year: product, competitors and client conversations.', created_by: author, status: 'draft' }, 'New Model Launch 2027');
  await links('catalogue_modules', 'catalogue_id', dc, [modId['M-NMH'], modId['F-EV'], dr].map((m, i) => ({ catalogue_id: dc, module_id: m, position: i })), 'C10 modules');
  if (!DRY) { for (const id of demoIds) await sb.rpc('apply_enrollment_rules', { p_user: id }); await sb.rpc('run_reminders', {}); }

  // ---------------------------------------------------------------- sample activity
  async function activity(): Promise<Report> {
    if (!demoIds.length) throw new Error('No @elevatelms.com demo users found. Import them first (see the user setup).');
    const { count } = await sb.from('module_attempts').select('*', { count: 'exact', head: true }).eq('org_id', O).in('user_id', demoIds);
    if ((count ?? 0) > 0 && !opts.force) throw new Error(`The demo users already have ${count} quiz attempts. Run "reset" first, or set FORCE=1 to add more.`);
    let seed = 42; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const { data: mods } = await sb.from('modules').select('id,title').eq('org_id', O); const idByTitle = new Map((mods ?? []).map((m: { id: string; title: string }) => [m.title, m.id]));
    const idOf = (code: string) => idByTitle.get(MODULES.find((m) => m.code === code)?.title ?? FLAGSHIP.find((f) => f.code === code)?.title ?? '')!;
    const { data: paths } = await sb.from('learning_paths').select('id,code').eq('org_id', O); const { data: vers } = await sb.from('module_versions').select('id,module_id,content').eq('org_id', O);
    const pathByCode = new Map((paths ?? []).map((p: { id: string; code: string }) => [p.code, p.id])); const verBy = new Map((vers ?? []).map((v: { id: string; module_id: string; content: { quiz: { questions: { id: string; topic?: string; correct: unknown }[] } } }) => [v.module_id, v]));
    const authors = new Set(['priya', 'anita', 'neha', 'sanjay']);
    const learners = (profs ?? []).filter((p: { email: string }) => p.email.toLowerCase().endsWith(DEMO_DOMAIN) && !authors.has(p.email.split('@')[0]!));
    log(`▶ Sample activity for ${learners.length} demo learners`);
    for (const p of learners as { id: string; email: string }[]) {
      const key = p.email.split('@')[0]!; const { data: enr } = await sb.from('enrollments').select('item_type,item_id').eq('user_id', p.id); const pool: string[] = [];
      for (const e of enr ?? []) if (e.item_type === 'path') { const lp = PATHS.find((x) => pathByCode.get(x.code) === e.item_id); lp?.catalogues.forEach((c) => CATALOGUES.find((x) => x.code === c)!.modules.forEach((m) => pool.push(m))); }
      const uniq = [...new Set(pool)]; const eng = key === 'arjun' ? 0.55 : key === 'meera' ? 0.15 : key === 'kavya' ? 0.45 : rnd() * 0.8; const n = Math.floor(uniq.length * eng);
      for (let i = 0; i < n; i++) {
        const mid = idOf(uniq[i]!); const v = mid ? verBy.get(mid) : undefined; if (!v) continue; const when = daysAgo(Math.floor(rnd() * 40) + 1); const qs = v.content.quiz.questions;
        const correctN = Math.max(Math.ceil(qs.length * (0.67 + rnd() * 0.33)), 1); const failed = rnd() < 0.12; const raw = (failed ? Math.floor(qs.length * 0.34) : Math.min(correctN, qs.length)) * 10; const max = qs.length * 10;
        const att = await sb.from('module_attempts').insert({ org_id: O, user_id: p.id, module_id: mid, version_id: v.id, attempt_no: 1, completion_status: 'completed', success_status: failed ? 'failed' : 'passed', score_raw: raw, score_min: 0, score_max: max, score_scaled: +(raw / max).toFixed(4), total_time_sec: 240 + Math.floor(rnd() * 600), started_at: when, updated_at: when, completed_at: when, quiz_started_at: when }).select('id').single(); fail('attempt', att.error);
        fail('responses', (await sb.from('quiz_responses').insert(qs.map((q, qi) => ({ org_id: O, attempt_id: (att.data as { id: string }).id, user_id: p.id, module_id: mid, question_id: q.id, topic: q.topic, response: q.correct, is_correct: qi < raw / 10, created_at: when })))).error);
        if (!failed) fail('xp', (await sb.from('xp_ledger').insert({ org_id: O, user_id: p.id, points: 150 + (raw === max ? 50 : 0), reason: 'Completed module', ref_type: 'module', ref_id: mid, created_at: when })).error);
      }
      const { data: tot } = await sb.from('xp_ledger').select('points').eq('user_id', p.id); const xp = (tot ?? []).reduce((a: number, r: { points: number }) => a + r.points, 0);
      const { data: lvl } = await sb.rpc('level_for_xp', { p_org: O, p_xp: xp }); const streak = key === 'arjun' ? 6 : Math.floor(rnd() * 9);
      await sb.from('profiles').update({ xp, level: lvl ?? 1, streak_days: streak, best_streak: streak + Math.floor(rnd() * 5), last_active_on: daysAgo(key === 'arjun' ? 1 : 0).slice(0, 10) }).eq('id', p.id);
      await sb.rpc('refresh_completions', { p_user: p.id }); await sb.rpc('evaluate_badges', { p_user: p.id }); rep.added.push(`activity: ${p.email}`);
    }
    const { data: certs } = await sb.from('certifications').select('id,name,validity_months').eq('org_id', O);
    for (const [who, cert, ago] of [['arjun', 'Certified Compliance 2026', 20], ['kavya', 'Certified Compliance 2026', 35], ['aarav0', 'Sales Consultant Essentials', 12], ['ananya3', 'Product Genius', 50]] as const) {
      const c = (certs ?? []).find((x: { name: string }) => x.name === cert) as { id: string; validity_months: number | null } | undefined; const uid = U(who); if (!c || !uid) continue;
      await sb.from('user_certifications').insert({ org_id: O, user_id: uid, certification_id: c.id, issued_at: daysAgo(ago), expires_at: c.validity_months ? daysAhead(c.validity_months * 30 - ago) : null });
    }
    const a0 = U('aarav0'), arjun = U('arjun');
    if (a0 && arjun) {
      const ch = await sb.from('challenges').insert({ org_id: O, challenger_id: a0, opponent_id: arjun, module_id: idOf('M-RRS'), topic_label: 'Range Rover and Range Rover Sport', question_count: 3, status: 'pending' }).select('id').single(); fail('challenge', ch.error);
      const cid = (ch.data as { id: string }).id; const { data: q } = await sb.rpc('draw_questions', { p_org: O, p_module_ids: [idOf('M-RRS')], p_catalogue: null, p_n: 5 });
      await sb.from('challenge_keys').insert({ challenge_id: cid, questions: q }); await sb.from('challenges').update({ question_count: (q as unknown[]).length, challenger_score: 340, challenger_time_ms: 41000, challenger_done_at: daysAgo(0) }).eq('id', cid);
      await sb.rpc('notify', { p_user: arjun, p_kind: 'challenge', p_title: 'Aarav challenged you!', p_body: 'Range Rover and Range Rover Sport · 5 questions', p_link: `/compete/challenge/${cid}`, p_channels: ['in_app'], p_mandatory: false });
    }
    const kavya = U('kavya'), meera = U('meera');
    if (kavya && arjun && idOf('M-OBJ')) { const c1 = await sb.from('comments').insert({ org_id: O, module_id: idOf('M-OBJ'), author_id: kavya, body: 'Tip: when a client compares prices, I ask "what matters most to you in that comparison?" It usually opens up a conversation about value rather than price.' }).select('id').single(); if (c1.data) await sb.from('comments').insert({ org_id: O, module_id: idOf('M-OBJ'), parent_id: (c1.data as { id: string }).id, author_id: arjun, body: 'Tried this today with a Defender client. Worked really well, thank you!' }); }
    if (meera && idOf('M-PWR')) await sb.from('comments').insert({ org_id: O, module_id: idOf('M-PWR'), author_id: meera, body: 'Question: how do we explain regenerative braking simply to a first-time hybrid owner?' });
    await sb.rpc('run_reminders', {}); return rep;
  }

  // ---------------------------------------------------------------- reset (between rehearsals)
  async function reset(): Promise<Report> {
    if (!demoIds.length) throw new Error('No @elevatelms.com demo users found.');
    log(`▶ Removing the activity of ${demoIds.length} demo accounts (content, units and users are kept)`);
    const del = async (table: string, col: string) => { const r = await sb.from(table).delete({ count: 'exact' }).in(col, demoIds); fail(`${table}`, r.error); rep.added.push(`${table}: ${r.count ?? 0} removed`); log(`  - ${table}: ${r.count ?? 0}`); };
    const { data: myCh } = await sb.from('challenges').select('id').eq('org_id', O).or(`challenger_id.in.(${demoIds.join(',')}),opponent_id.in.(${demoIds.join(',')})`);
    const chIds = (myCh ?? []).map((c: { id: string }) => c.id); if (chIds.length) { await sb.from('challenge_keys').delete().in('challenge_id', chIds); fail('challenges', (await sb.from('challenges').delete().in('id', chIds)).error); rep.added.push(`challenges: ${chIds.length} removed`); }
    await sb.from('comments').delete().in('author_id', demoIds).not('parent_id', 'is', null); await del('comments', 'author_id');
    for (const [t, c] of [['quiz_responses', 'user_id'], ['module_attempts', 'user_id'], ['xp_ledger', 'user_id'], ['user_badges', 'user_id'], ['user_certifications', 'user_id'], ['explainer_progress', 'user_id'], ['session_registrations', 'user_id'], ['competition_participants', 'user_id'], ['notifications', 'user_id']] as const) await del(t, c);
    // enrolments: assigned and rule-based ones stay (they come from the assignments and rules); only their progress is cleared. Self-enrolments and rehearsal assignments go.
    fail('enrolments', (await sb.from('enrollments').update({ status: 'enrolled', completed_at: null }).in('user_id', demoIds).in('status', ['in_progress', 'completed'])).error);
    await sb.from('enrollments').delete().in('user_id', demoIds).eq('source', 'self');
    await sb.from('assignments').delete().eq('org_id', O).in('assigned_by', demoIds).not('reason', 'in', '("Annual compliance","New electrified range launch")');
    await sb.from('enrollments').delete().in('user_id', demoIds).eq('source', 'assignment').is('assignment_id', null);
    fail('profiles', (await sb.from('profiles').update({ xp: 0, level: 1, streak_days: 0, best_streak: 0, last_active_on: null }).in('id', demoIds)).error);
    const r = await runDemo(sb, 'add', opts); rep.notes.push(...r.notes); return rep;
  }
  return rep;
}

// ---------------------------------------------------------------- command line
async function cli() {
  const cmd = (process.argv[2] ?? 'plan') as Cmd; if (!['plan', 'add', 'activity', 'reset'].includes(cmd)) { console.error('Use: plan | add | activity | reset'); process.exit(1); }
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim(); const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !key) { console.error('\n✗ Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.\n'); process.exit(1); }
  const host = new URL(url).host;
  if (cmd !== 'plan' && process.env.CONFIRM_HOST !== host) { console.error(`\n✗ This changes the Supabase project at ${host}.\n  To confirm it is the right one, set "CONFIRM_HOST=${host}" and run again.\n`); process.exit(1); }
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  console.log(`Project: ${host}   Command: ${cmd}${cmd === 'plan' ? ' (nothing is changed)' : ''}\n`);
  try {
    const r = await runDemo(sb, cmd, { slug: process.env.ORG_SLUG ?? process.env.NEXT_PUBLIC_DEFAULT_ORG_SLUG ?? 'jlr-india', log: console.log, force: process.env.FORCE === '1' });
    console.log(`\n${cmd === 'plan' ? 'Would add' : 'Added'}: ${r.added.length} item(s). Already present: ${r.existing}.`); if (cmd === 'plan' && r.added.length) console.log('Run "npm run db:demo -- add" to add them.');
    r.notes.forEach((n) => console.log(`Note: ${n}`)); console.log('');
  } catch (e) { console.error(`\n✗ ${(e as Error).message}\n`); process.exit(1); }
}
if (/demo-content\.(ts|js)$/.test(process.argv[1] ?? '')) void cli();
